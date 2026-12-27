// Processos (E13): cadastro pelo número, vínculo com o atendimento, andamento (movimentações do
// DataJud + publicações do DJEN). Tudo pela RLS do usuário; quem grava andamento é o agendador.
import { camelizar } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { exigirRegistro, exigirSeInformado } from '../referencias'
import { checar, criado, json } from '../resposta'
import { rota } from '../rota'
import { exigirAlgumCampo, idDaRota, lerCorpo, lerQuery, z } from '../validacao'
import { siglaDoTribunal } from '../../processos/datajud'

const COLUNAS =
  'id, numero, tribunal, orgao, classe, assunto, data_ajuizamento, consultar_agora, consultado_em, atualizado_na_fonte_em, ultimo_erro_consulta, criado_em, negocio:negocio_id(id, status, servico:servico_id(id, nome), etapa:etapa_id(id, nome, tipo)), contato:contato_id(id, nome)'

const numero = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^[0-9]{20}$/, 'Número do processo deve ter 20 dígitos (padrão CNJ).'))

const datajudConfigurado = () => !!process.env.DATAJUD_CHAVE?.trim()

/** GET /processos?contatoId=&negocioId= */
export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(
    req,
    z.object({ contatoId: z.uuid().optional(), negocioId: z.uuid().optional() }),
  )
  let q = ctx.supabase.from('processo').select(COLUNAS)
  if (p.contatoId) q = q.eq('contato_id', p.contatoId)
  if (p.negocioId) q = q.eq('negocio_id', p.negocioId)
  const linhas = camelizar<{ id: string }[]>(
    checar(await q.order('criado_em', { ascending: false })),
  )
  // Última movimentação de cada um, para o cartão da ficha.
  const ids = linhas.map((l) => l.id)
  const ultimas = new Map<string, unknown>()
  if (ids.length) {
    const movs = checar(
      await ctx.supabase
        .from('movimentacao')
        .select('processo_id, nome, data_hora')
        .in('processo_id', ids)
        .order('data_hora', { ascending: false })
        .limit(ids.length * 5),
    ) as { processo_id: string; nome: string; data_hora: string }[]
    for (const m of movs)
      if (!ultimas.has(m.processo_id))
        ultimas.set(m.processo_id, { nome: m.nome, dataHora: m.data_hora })
  }
  return json({
    data: linhas.map((l) => ({ ...l, ultimaMovimentacao: ultimas.get(l.id) ?? null })),
    datajudConfigurado: datajudConfigurado(),
  })
})

/** GET /processos/:id — processo, movimentações e publicações. */
export const obter = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, 'Processo')
  const sb = ctx.supabase
  const proc = checar(await sb.from('processo').select(COLUNAS).eq('id', id).maybeSingle())
  if (!proc) throw naoEncontrado('Processo')
  const [movs, pubs] = await Promise.all([
    sb
      .from('movimentacao')
      .select('id, data_hora, codigo, nome, complemento')
      .eq('processo_id', id)
      .order('data_hora', { ascending: false })
      .limit(500),
    sb
      .from('publicacao')
      .select(
        'id, fontes, disponibilizada_em, tribunal, orgao, tipo_comunicacao, tipo_documento, texto, link, lida_em',
      )
      .eq('processo_id', id)
      .order('disponibilizada_em', { ascending: false })
      .limit(200),
  ])
  return json({
    ...camelizar<Record<string, unknown>>(proc),
    movimentacoes: camelizar(checar(movs)),
    publicacoes: camelizar(checar(pubs)),
    datajudConfigurado: datajudConfigurado(),
  })
})

/** POST /processos { numero, negocioId? , contatoId? } — a primeira consulta sai em até 1 min. */
export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(
    req,
    z.strictObject({ numero, negocioId: z.uuid().optional(), contatoId: z.uuid().optional() }),
  )
  const sb = ctx.supabase
  let contatoId = b.contatoId ?? null
  if (b.negocioId) {
    const n = await exigirRegistro<{ id: string; contato_id: string | null }>(
      sb,
      'negocio',
      b.negocioId,
      'Atendimento',
      'id, contato_id',
      { semDeletados: true },
    )
    contatoId = contatoId ?? n.contato_id
  }
  await exigirSeInformado(sb, 'contato', contatoId, 'Contato', { semDeletados: true })
  const existe = checar(await sb.from('processo').select('id').eq('numero', b.numero).maybeSingle())
  if (existe) throw new ApiError('CONFLITO', 'Este processo já está cadastrado.')
  const linha = checar(
    await sb
      .from('processo')
      .insert({
        conta_id: ctx.conta.id,
        numero: b.numero,
        tribunal: siglaDoTribunal(b.numero),
        negocio_id: b.negocioId ?? null,
        contato_id: contatoId,
        criado_por: ctx.usuario.id,
      })
      .select(COLUNAS)
      .single(),
  )
  return criado(camelizar(linha))
})

/** PATCH /processos/:id { consultarAgora?, negocioId? } */
export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, 'Processo')
  const b = await lerCorpo(
    req,
    z.strictObject({
      consultarAgora: z.literal(true).optional(),
      negocioId: z.uuid().nullable().optional(),
    }),
  )
  exigirAlgumCampo(b)
  const sb = ctx.supabase
  const mudar: Record<string, unknown> = {}
  if (b.consultarAgora) mudar.consultar_agora = true
  if (b.negocioId !== undefined) {
    mudar.negocio_id = b.negocioId
    if (b.negocioId) {
      const n = await exigirRegistro<{ contato_id: string | null }>(
        sb,
        'negocio',
        b.negocioId,
        'Atendimento',
        'contato_id',
        { semDeletados: true },
      )
      mudar.contato_id = n.contato_id
    }
  }
  const linha = checar(
    await sb.from('processo').update(mudar).eq('id', id).select(COLUNAS).maybeSingle(),
  )
  if (!linha) throw naoEncontrado('Processo')
  return json(camelizar(linha))
})
