import { camelizar, campos } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { exigirRegistro } from '../referencias'
import { checar, criado, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import type { Supabase } from '../supabase'
import {
  booleano,
  exigirAlgumCampo,
  idDaRota,
  lerCorpo,
  lerQuery,
  textoObrigatorio,
  z,
} from '../validacao'
import { contarVinculos, proximaOrdem, reordenar, reordenarSchema } from './comum'

export const LIMITE_ETAPAS = 9

const COLUNAS_ETAPA = 'id, pipeline_id, nome, ordem, tipo, criado_em, atualizado_em'
const COLUNAS = `id, nome, padrao, ordem, arquivado, criado_em, atualizado_em,
  etapas:etapa(${COLUNAS_ETAPA})`
const PIPELINE = 'Pipeline'
const ETAPA = 'Etapa'

const tipoEtapa = z.enum(['aberta', 'ganha', 'perdida'])

async function buscarPipeline(supabase: Supabase, id: string) {
  const linha = checar(
    await supabase
      .from('pipeline')
      .select(COLUNAS)
      .eq('id', id)
      .order('ordem', { referencedTable: 'etapa', ascending: true })
      .maybeSingle(),
  )
  if (!linha) throw naoEncontrado(PIPELINE)
  return camelizar(linha)
}

// ---------------------------------------------------------------- pipelines

const listaSchema = paginacao(
  { ordem: 'ordem', nome: 'nome', criadoEm: 'criado_em' },
  { orderBy: 'ordem', order: 'asc' },
).extend({ arquivado: booleano.optional() })

export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('pipeline').select(COLUNAS, { count: 'exact' })
  if (p.arquivado !== undefined) q = q.eq('arquivado', p.arquivado)
  const r = await q
    .order(p.orderBy, { ascending: p.order === 'asc' })
    .order('ordem', { referencedTable: 'etapa', ascending: true })
    .range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

export const detalhe = rota<{ id: string }>(async ({ params, ctx }) => {
  return json(await buscarPipeline(ctx.supabase, idDaRota(params.id, PIPELINE)))
})

const criarSchema = z.strictObject({ nome: textoObrigatorio(80) })

export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, criarSchema)
  const ordem = await proximaOrdem(ctx.supabase, 'pipeline')
  const { id } = checar(
    await ctx.supabase
      .from('pipeline')
      .insert({ conta_id: ctx.conta.id, nome: b.nome, ordem })
      .select('id')
      .single(),
  ) as { id: string }
  return criado(await buscarPipeline(ctx.supabase, id))
})

const atualizarSchema = z.strictObject({
  nome: textoObrigatorio(80).optional(),
  arquivado: z.boolean().optional(),
  ordem: z.number().int().min(0).optional(),
})

export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, PIPELINE)
  const b = await lerCorpo(req, atualizarSchema)
  exigirAlgumCampo(b)
  const atual = await exigirRegistro<{ padrao: boolean }>(
    ctx.supabase,
    'pipeline',
    id,
    PIPELINE,
    'id, padrao',
  )
  if (b.arquivado && atual.padrao) {
    throw new ApiError('REGRA_NEGOCIO', 'O pipeline padrão não pode ser arquivado.')
  }
  checar(
    await ctx.supabase
      .from('pipeline')
      .update(campos({ nome: 'nome', arquivado: 'arquivado', ordem: 'ordem' }, b))
      .eq('id', id),
  )
  return json(await buscarPipeline(ctx.supabase, id))
})

export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, PIPELINE)
  const atual = await exigirRegistro<{ padrao: boolean }>(
    ctx.supabase,
    'pipeline',
    id,
    PIPELINE,
    'id, padrao',
  )
  if (atual.padrao) {
    throw new ApiError('REGRA_NEGOCIO', 'O pipeline padrão não pode ser excluído.')
  }
  if (await contarVinculos(ctx.supabase, 'negocio', 'pipeline_id', id)) {
    throw new ApiError('CONFLITO', 'Pipeline tem negócios vinculados. Arquive-o em vez de excluir.')
  }
  checar(await ctx.supabase.from('pipeline').delete().eq('id', id))
  return semConteudo()
})

export const definirPadrao = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, PIPELINE)
  const atual = await exigirRegistro<{ arquivado: boolean }>(
    ctx.supabase,
    'pipeline',
    id,
    PIPELINE,
    'id, arquivado',
  )
  if (atual.arquivado) {
    throw new ApiError('REGRA_NEGOCIO', 'Pipeline arquivado não pode ser o padrão.')
  }
  checar(
    await ctx.supabase.from('pipeline').update({ padrao: false }).eq('padrao', true).neq('id', id),
  )
  checar(await ctx.supabase.from('pipeline').update({ padrao: true }).eq('id', id))
  return json(await buscarPipeline(ctx.supabase, id))
})

// ---------------------------------------------------------------- etapas

async function etapasDo(supabase: Supabase, pipelineId: string) {
  return checar(
    await supabase
      .from('etapa')
      .select(COLUNAS_ETAPA)
      .eq('pipeline_id', pipelineId)
      .order('ordem', { ascending: true }),
  ) as { id: string }[]
}

export const listarEtapas = rota<{ id: string }>(async ({ params, ctx }) => {
  const pipelineId = idDaRota(params.id, PIPELINE)
  await exigirRegistro(ctx.supabase, 'pipeline', pipelineId, PIPELINE)
  const etapas = await etapasDo(ctx.supabase, pipelineId)
  return json({
    data: camelizar(etapas),
    meta: { page: 1, limit: LIMITE_ETAPAS, total: etapas.length, totalPages: 1 },
  })
})

const criarEtapaSchema = z.strictObject({
  nome: textoObrigatorio(60),
  tipo: tipoEtapa.default('aberta'),
})

export const criarEtapa = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const pipelineId = idDaRota(params.id, PIPELINE)
  const b = await lerCorpo(req, criarEtapaSchema)
  await exigirRegistro(ctx.supabase, 'pipeline', pipelineId, PIPELINE)
  // O trigger etapa_limite garante o limite mesmo em concorrência; esta checagem só
  // evita a ida ao banco no caso comum.
  if ((await etapasDo(ctx.supabase, pipelineId)).length >= LIMITE_ETAPAS) {
    throw new ApiError('REGRA_NEGOCIO', 'Você atingiu o limite de 9 etapas.')
  }
  const ordem = await proximaOrdem(ctx.supabase, 'etapa', ['pipeline_id', pipelineId])
  const linha = checar(
    await ctx.supabase
      .from('etapa')
      .insert({ pipeline_id: pipelineId, nome: b.nome, tipo: b.tipo, ordem })
      .select(COLUNAS_ETAPA)
      .single(),
  )
  return criado(camelizar(linha))
})

export const reordenarEtapas = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const pipelineId = idDaRota(params.id, PIPELINE)
  const { ids } = await lerCorpo(req, reordenarSchema)
  await exigirRegistro(ctx.supabase, 'pipeline', pipelineId, PIPELINE)
  const existentes = await etapasDo(ctx.supabase, pipelineId)
  await reordenar(
    ctx.supabase,
    'etapa',
    ids,
    existentes.map((e) => e.id),
  )
  return json({ data: camelizar(await etapasDo(ctx.supabase, pipelineId)) })
})

const atualizarEtapaSchema = z.strictObject({
  nome: textoObrigatorio(60).optional(),
  tipo: tipoEtapa.optional(),
  ordem: z.number().int().min(0).optional(),
})

export const atualizarEtapa = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, ETAPA)
  const b = await lerCorpo(req, atualizarEtapaSchema)
  exigirAlgumCampo(b)
  const linha = checar(
    await ctx.supabase
      .from('etapa')
      .update(campos({ nome: 'nome', tipo: 'tipo', ordem: 'ordem' }, b))
      .eq('id', id)
      .select(COLUNAS_ETAPA)
      .maybeSingle(),
  )
  if (!linha) throw naoEncontrado(ETAPA)
  return json(camelizar(linha))
})

export const removerEtapa = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, ETAPA)
  await exigirRegistro(ctx.supabase, 'etapa', id, ETAPA)
  if (await contarVinculos(ctx.supabase, 'negocio', 'etapa_id', id)) {
    throw new ApiError('CONFLITO', 'Etapa tem negócios vinculados. Mova-os antes de excluir.')
  }
  checar(await ctx.supabase.from('etapa').delete().eq('id', id))
  return semConteudo()
})
