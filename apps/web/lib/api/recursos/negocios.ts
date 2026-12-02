import { camelizar, campos, type Json } from '../caso'
import { ApiError, naoEncontrado, validacao } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { exigirRegistro, exigirSeInformado } from '../referencias'
import { checar, criado, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import type { Supabase } from '../supabase'
import { exigirAlgumCampo, idDaRota, lerCorpo, lerQuery, texto, z } from '../validacao'

const RECURSO = 'Negócio'

const COLUNAS = `id, pipeline_id, valor, moeda, data_fechamento_prevista, status, motivo_perda,
  observacoes, responsavel_id, criado_por, criado_em, atualizado_em,
  contato:contato_id(id, nome),
  empresa:empresa_id(id, nome),
  servico:servico_id(id, nome, cor),
  etapa:etapa_id(id, nome, tipo, ordem)`

interface LinhaNegocio {
  id: string
  pipeline_id: string
  valor: number | string | null
  status: 'aberto' | 'ganho' | 'perdido'
  [k: string]: unknown
}

function serializar(l: LinhaNegocio) {
  const n = camelizar<Json>(l)
  return { ...n, valor: l.valor === null ? null : Number(l.valor) }
}

interface NegocioAtual {
  id: string
  pipeline_id: string
  etapa_id: string
  contato_id: string
  status: 'aberto' | 'ganho' | 'perdido'
}

async function negocioAtual(supabase: Supabase, id: string): Promise<NegocioAtual> {
  return exigirRegistro<NegocioAtual>(
    supabase,
    'negocio',
    id,
    RECURSO,
    'id, pipeline_id, etapa_id, contato_id, status',
    { semDeletados: true },
  )
}

async function buscar(supabase: Supabase, id: string) {
  const linha = checar(
    await supabase
      .from('negocio')
      .select(COLUNAS)
      .eq('id', id)
      .is('deletado_em', null)
      .maybeSingle(),
  ) as LinhaNegocio | null
  if (!linha) throw naoEncontrado(RECURSO)
  return serializar(linha)
}

/** Responsável precisa ser usuário ativo da mesma conta. */
async function exigirResponsavel(supabase: Supabase, id: string | null | undefined) {
  if (!id) return
  const u = checar(
    await supabase.from('usuario').select('id').eq('id', id).eq('ativo', true).maybeSingle(),
  )
  if (!u) throw naoEncontrado('Responsável')
}

// ---------------------------------------------------------------- listar

const uuidOpcional = z.uuid().optional()

const listaSchema = paginacao(
  {
    criadoEm: 'criado_em',
    atualizadoEm: 'atualizado_em',
    valor: 'valor',
    dataFechamentoPrevista: 'data_fechamento_prevista',
  },
  { orderBy: 'criadoEm', order: 'desc' },
).extend({
  pipelineId: uuidOpcional,
  etapaId: uuidOpcional,
  servicoId: uuidOpcional,
  contatoId: uuidOpcional,
  empresaId: uuidOpcional,
  responsavelId: uuidOpcional,
  status: z.enum(['aberto', 'ganho', 'perdido']).optional(),
  valorMin: z.coerce.number().optional(),
  valorMax: z.coerce.number().optional(),
})

export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('negocio').select(COLUNAS, { count: 'exact' }).is('deletado_em', null)
  const filtros: [string | undefined, string][] = [
    [p.pipelineId, 'pipeline_id'],
    [p.etapaId, 'etapa_id'],
    [p.servicoId, 'servico_id'],
    [p.contatoId, 'contato_id'],
    [p.empresaId, 'empresa_id'],
    [p.responsavelId, 'responsavel_id'],
    [p.status, 'status'],
  ]
  for (const [valor, coluna] of filtros) if (valor) q = q.eq(coluna, valor)
  if (p.valorMin !== undefined) q = q.gte('valor', p.valorMin)
  if (p.valorMax !== undefined) q = q.lte('valor', p.valorMax)
  const r = await q.order(p.orderBy, { ascending: p.order === 'asc' }).range(...faixa(p))
  const linhas = checar(r) as LinhaNegocio[]
  return json(pagina(p, linhas.map(serializar), r.count))
})

export const detalhe = rota<{ id: string }>(async ({ params, ctx }) => {
  return json(await buscar(ctx.supabase, idDaRota(params.id, RECURSO)))
})

// ---------------------------------------------------------------- criar / editar

const valor = z.number().nonnegative().max(9_999_999_999.99)
const data = z.iso.date()

const criarSchema = z.strictObject({
  contatoId: z.uuid(),
  empresaId: z.uuid().nullish(),
  servicoId: z.uuid().nullish(),
  pipelineId: z.uuid().optional(),
  etapaId: z.uuid().optional(),
  valor: valor.nullish(),
  moeda: z.string().length(3).toUpperCase().optional(),
  dataFechamentoPrevista: data.nullish(),
  observacoes: texto().nullish(),
  responsavelId: z.uuid().nullish(),
})

/** Pipeline e etapa iniciais: informados, ou o pipeline padrão e sua primeira etapa. */
async function resolverPipelineEtapa(
  supabase: Supabase,
  pipelineId: string | undefined,
  etapaId: string | undefined,
): Promise<{ pipelineId: string; etapaId: string }> {
  if (etapaId) {
    const etapa = await exigirRegistro<{ pipeline_id: string }>(
      supabase,
      'etapa',
      etapaId,
      'Etapa',
      'id, pipeline_id',
    )
    if (pipelineId && pipelineId !== etapa.pipeline_id) {
      throw validacao('Etapa não pertence ao pipeline informado.', 'etapaId')
    }
    return { pipelineId: etapa.pipeline_id, etapaId }
  }
  let pid = pipelineId
  if (pid) {
    await exigirRegistro(supabase, 'pipeline', pid, 'Pipeline')
  } else {
    const padrao = checar(
      await supabase.from('pipeline').select('id').eq('padrao', true).limit(1).maybeSingle(),
    ) as { id: string } | null
    if (!padrao) throw validacao('Informe o pipeline.', 'pipelineId')
    pid = padrao.id
  }
  const primeira = checar(
    await supabase
      .from('etapa')
      .select('id')
      .eq('pipeline_id', pid)
      .order('ordem', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ) as { id: string } | null
  if (!primeira) throw new ApiError('REGRA_NEGOCIO', 'Pipeline sem etapas.')
  return { pipelineId: pid, etapaId: primeira.id }
}

export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, criarSchema)
  const sb = ctx.supabase
  await exigirRegistro(sb, 'contato', b.contatoId, 'Contato', 'id', { semDeletados: true })
  await exigirSeInformado(sb, 'empresa', b.empresaId, 'Empresa')
  await exigirSeInformado(sb, 'servico', b.servicoId, 'Serviço')
  await exigirResponsavel(sb, b.responsavelId)
  const { pipelineId, etapaId } = await resolverPipelineEtapa(sb, b.pipelineId, b.etapaId)

  const { id } = checar(
    await sb
      .from('negocio')
      .insert({
        conta_id: ctx.conta.id,
        contato_id: b.contatoId,
        empresa_id: b.empresaId ?? null,
        servico_id: b.servicoId ?? null,
        pipeline_id: pipelineId,
        etapa_id: etapaId,
        valor: b.valor ?? null,
        moeda: b.moeda,
        data_fechamento_prevista: b.dataFechamentoPrevista ?? null,
        observacoes: b.observacoes ?? null,
        responsavel_id: b.responsavelId === undefined ? ctx.usuario.id : b.responsavelId,
        criado_por: ctx.usuario.id,
      })
      .select('id')
      .single(),
  ) as { id: string }
  return criado(await buscar(sb, id))
})

// Etapa e status só mudam por mover / ganhar / perder (eventos de domínio).
const atualizarSchema = criarSchema
  .omit({ pipelineId: true, etapaId: true })
  .extend({ contatoId: z.uuid().optional() })

export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, atualizarSchema)
  exigirAlgumCampo(b)
  const sb = ctx.supabase
  await negocioAtual(sb, id)
  if (b.contatoId) {
    await exigirRegistro(sb, 'contato', b.contatoId, 'Contato', 'id', { semDeletados: true })
  }
  await exigirSeInformado(sb, 'empresa', b.empresaId, 'Empresa')
  await exigirSeInformado(sb, 'servico', b.servicoId, 'Serviço')
  await exigirResponsavel(sb, b.responsavelId)
  checar(
    await sb
      .from('negocio')
      .update(
        campos(
          {
            contatoId: 'contato_id',
            empresaId: 'empresa_id',
            servicoId: 'servico_id',
            valor: 'valor',
            moeda: 'moeda',
            dataFechamentoPrevista: 'data_fechamento_prevista',
            observacoes: 'observacoes',
            responsavelId: 'responsavel_id',
          },
          b,
        ),
      )
      .eq('id', id),
  )
  return json(await buscar(sb, id))
})

export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  await negocioAtual(ctx.supabase, id)
  checar(
    await ctx.supabase
      .from('negocio')
      .update({ deletado_em: new Date().toISOString() })
      .eq('id', id),
  )
  return semConteudo()
})

// ---------------------------------------------------------------- mover / ganhar / perder

const moverSchema = z.strictObject({
  etapaId: z.uuid(),
  // Aceito pela compatibilidade com a doc; o negócio não tem posição dentro da etapa.
  ordem: z.number().int().min(0).optional(),
})

export const mover = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, moverSchema)
  const atual = await negocioAtual(ctx.supabase, id)
  const etapa = await exigirRegistro<{ pipeline_id: string }>(
    ctx.supabase,
    'etapa',
    b.etapaId,
    'Etapa',
    'id, pipeline_id',
  )
  if (etapa.pipeline_id !== atual.pipeline_id) {
    throw new ApiError('REGRA_NEGOCIO', 'A etapa é de outro pipeline.', [
      { field: 'etapaId', message: 'Escolha uma etapa do mesmo pipeline.' },
    ])
  }
  if (b.etapaId !== atual.etapa_id) {
    // O trigger ajusta o status pelo tipo da etapa e grava negocio.etapa_alterada
    // (e negocio.ganho / negocio.perdido se for o caso).
    checar(await ctx.supabase.from('negocio').update({ etapa_id: b.etapaId }).eq('id', id))
  }
  return json(await buscar(ctx.supabase, id))
})

const motivoSchema = z.strictObject({ motivo: texto(1000).optional() })

async function primeiraEtapaDoTipo(supabase: Supabase, pipelineId: string, tipo: string) {
  const e = checar(
    await supabase
      .from('etapa')
      .select('id')
      .eq('pipeline_id', pipelineId)
      .eq('tipo', tipo)
      .order('ordem', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ) as { id: string } | null
  return e?.id ?? null
}

function fechar(resultado: 'ganho' | 'perdido') {
  const tipoEtapa = resultado === 'ganho' ? 'ganha' : 'perdida'
  return rota<{ id: string }>(async ({ req, params, ctx }) => {
    const id = idDaRota(params.id, RECURSO)
    const { motivo } = await lerCorpo(req, motivoSchema)
    const sb = ctx.supabase
    const atual = await negocioAtual(sb, id)
    if (atual.status === resultado) {
      throw new ApiError('CONFLITO', `Negócio já está ${resultado}.`)
    }
    // Vai para a primeira etapa do tipo, se o pipeline tiver; senão muda só o status.
    const etapaId = await primeiraEtapaDoTipo(sb, atual.pipeline_id, tipoEtapa)
    const mudanca: Json = etapaId ? { etapa_id: etapaId } : { status: resultado }
    if (resultado === 'perdido') mudanca.motivo_perda = motivo || null
    checar(await sb.from('negocio').update(mudanca).eq('id', id))

    if (resultado === 'ganho' && motivo) {
      checar(
        await sb.from('nota').insert({
          conta_id: ctx.conta.id,
          negocio_id: id,
          contato_id: atual.contato_id,
          conteudo: `Negócio ganho: ${motivo}`,
          criado_por: ctx.usuario.id,
        }),
      )
    }
    return json(await buscar(sb, id))
  })
}

export const ganhar = fechar('ganho')
export const perder = fechar('perdido')
