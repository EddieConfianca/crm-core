// Publicações dos diários (E13) e advogados monitorados. Tudo pela RLS do usuário; a gravação
// das publicações é do agendador (lib/processos/sincronizar.ts).
import { camelizar } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { exigirRegistro } from '../referencias'
import { checar, criado, json } from '../resposta'
import { rota } from '../rota'
import type { Contexto } from '../contexto'
import {
  booleano,
  exigirAlgumCampo,
  idDaRota,
  lerCorpo,
  lerQuery,
  textoObrigatorio,
  z,
} from '../validacao'

const COLUNAS_PUB =
  'id, fontes, disponibilizada_em, numero_processo, tribunal, orgao, tipo_comunicacao, tipo_documento, classe, meio, link, texto, lida_em, criado_em, advogado:advogado_monitorado_id(id, nome, oab, uf), lida_por_usuario:lida_por(id, nome), processo:processo_id(id, numero, negocio:negocio_id(id, contato:contato_id(id, nome), servico:servico_id(id, nome)))'

const listaSchema = paginacao(
  { disponibilizadaEm: 'disponibilizada_em', criadoEm: 'criado_em' },
  { orderBy: 'disponibilizadaEm', order: 'desc' },
).extend({
  lida: booleano.optional(),
  semProcesso: booleano.optional(),
  q: z.string().trim().max(100).optional(),
})

/** GET /publicacoes?lida=false&semProcesso=true&q= */
export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('publicacao').select(COLUNAS_PUB, { count: 'exact' })
  if (p.lida === true) q = q.not('lida_em', 'is', null)
  if (p.lida === false) q = q.is('lida_em', null)
  if (p.semProcesso) q = q.is('processo_id', null)
  if (p.q) {
    const digitos = p.q.replace(/\D/g, '')
    q =
      digitos.length >= 7
        ? q.like('numero_processo', `%${digitos}%`)
        : q.ilike('texto', `%${p.q.replace(/[%_]/g, '')}%`)
  }
  const r = await q
    .order(p.orderBy, { ascending: p.order === 'asc' })
    .order('criado_em', { ascending: false })
    .range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

/** GET /publicacoes/contagem: quantas ainda não foram lidas (contador do menu). */
export const contagem = rota(async ({ ctx }) => {
  const r = await ctx.supabase
    .from('publicacao')
    .select('id', { count: 'exact', head: true })
    .is('lida_em', null)
  checar(r)
  return json({ novas: r.count ?? 0 })
})

/** PATCH /publicacoes/:id { lida } */
export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, 'Publicação')
  const b = await lerCorpo(req, z.strictObject({ lida: z.boolean() }))
  const linha = checar(
    await ctx.supabase
      .from('publicacao')
      .update(
        b.lida
          ? { lida_em: new Date().toISOString(), lida_por: ctx.usuario.id }
          : { lida_em: null, lida_por: null },
      )
      .eq('id', id)
      .select(COLUNAS_PUB)
      .maybeSingle(),
  )
  if (!linha) throw naoEncontrado('Publicação')
  return json(camelizar(linha))
})

/** POST /publicacoes/lidas { ids } — marca várias de uma vez. */
export const marcarLidas = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, z.strictObject({ ids: z.array(z.uuid()).min(1).max(200) }))
  const r = checar(
    await ctx.supabase
      .from('publicacao')
      .update({ lida_em: new Date().toISOString(), lida_por: ctx.usuario.id })
      .in('id', b.ids)
      .is('lida_em', null)
      .select('id'),
  )
  return json({ marcadas: r?.length ?? 0 })
})

/**
 * POST /publicacoes/:id/vincular { negocioId }: liga a publicação (e as outras do mesmo número)
 * ao atendimento, criando o processo se ainda não existe.
 */
export const vincular = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, 'Publicação')
  const b = await lerCorpo(req, z.strictObject({ negocioId: z.uuid() }))
  const sb = ctx.supabase
  const pub = checar(
    await sb
      .from('publicacao')
      .select('id, numero_processo, tribunal, orgao, classe')
      .eq('id', id)
      .maybeSingle(),
  ) as {
    id: string
    numero_processo: string | null
    tribunal: string | null
    orgao: string | null
    classe: string | null
  } | null
  if (!pub) throw naoEncontrado('Publicação')
  if (!pub.numero_processo)
    throw new ApiError('REGRA_NEGOCIO', 'Publicação sem número de processo: não dá para vincular.')
  const neg = await exigirRegistro<{ id: string; contato_id: string | null }>(
    sb,
    'negocio',
    b.negocioId,
    'Atendimento',
    'id, contato_id',
    { semDeletados: true },
  )

  const existente = checar(
    await sb.from('processo').select('id').eq('numero', pub.numero_processo).maybeSingle(),
  ) as { id: string } | null
  let processoId: string
  if (existente) {
    checar(
      await sb
        .from('processo')
        .update({ negocio_id: neg.id, contato_id: neg.contato_id })
        .eq('id', existente.id),
    )
    processoId = existente.id
  } else {
    const novo = checar(
      await sb
        .from('processo')
        .insert({
          conta_id: ctx.conta.id,
          numero: pub.numero_processo,
          tribunal: pub.tribunal,
          orgao: pub.orgao,
          classe: pub.classe,
          negocio_id: neg.id,
          contato_id: neg.contato_id,
          criado_por: ctx.usuario.id,
        })
        .select('id')
        .single(),
    ) as { id: string }
    processoId = novo.id
  }
  checar(
    await sb
      .from('publicacao')
      .update({ processo_id: processoId })
      .eq('numero_processo', pub.numero_processo)
      .is('processo_id', null),
  )
  const linha = checar(await sb.from('publicacao').select(COLUNAS_PUB).eq('id', id).single())
  return json(camelizar(linha))
})

// ── Advogados monitorados (Configurações) ──────────────────────────────────────────────────

const COLUNAS_ADV =
  'id, nome, oab, uf, ativo, sincronizar_agora, ultima_sincronizacao_em, ultimo_erro, criado_em'

function exigirAdmin(ctx: Contexto) {
  if (ctx.usuario.papel !== 'dono' && ctx.usuario.papel !== 'admin')
    throw new ApiError('SEM_PERMISSAO', 'Só administradores configuram o acompanhamento.')
}

const oab = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, ''))
  .pipe(z.string().regex(/^[0-9]{1,8}$/, 'OAB deve ter só números (até 8).'))
const uf = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{2}$/, 'UF deve ter 2 letras.'))

/** GET /processos/advogados */
export const listarAdvogados = rota(async ({ ctx }) => {
  const r = await ctx.supabase.from('advogado_monitorado').select(COLUNAS_ADV).order('criado_em')
  return json({ data: camelizar<unknown[]>(checar(r)) })
})

/** POST /processos/advogados { nome, oab, uf } — a primeira busca sai em até 1 minuto. */
export const criarAdvogado = rota(async ({ req, ctx }) => {
  exigirAdmin(ctx)
  const b = await lerCorpo(req, z.strictObject({ nome: textoObrigatorio(200), oab, uf }))
  const linha = checar(
    await ctx.supabase
      .from('advogado_monitorado')
      .insert({ conta_id: ctx.conta.id, nome: b.nome, oab: b.oab, uf: b.uf })
      .select(COLUNAS_ADV)
      .single(),
  )
  return criado(camelizar(linha))
})

/** PATCH /processos/advogados/:id { nome?, ativo?, sincronizarAgora? } */
export const atualizarAdvogado = rota<{ id: string }>(async ({ req, params, ctx }) => {
  exigirAdmin(ctx)
  const id = idDaRota(params.id, 'Advogado')
  const b = await lerCorpo(
    req,
    z.strictObject({
      nome: textoObrigatorio(200).optional(),
      ativo: z.boolean().optional(),
      sincronizarAgora: z.literal(true).optional(),
    }),
  )
  exigirAlgumCampo(b)
  const linha = checar(
    await ctx.supabase
      .from('advogado_monitorado')
      .update({
        ...(b.nome !== undefined ? { nome: b.nome } : {}),
        ...(b.ativo !== undefined ? { ativo: b.ativo } : {}),
        ...(b.sincronizarAgora ? { sincronizar_agora: true } : {}),
      })
      .eq('id', id)
      .select(COLUNAS_ADV)
      .maybeSingle(),
  )
  if (!linha) throw naoEncontrado('Advogado')
  return json(camelizar(linha))
})
