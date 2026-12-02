import { camelizar, campos } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { exigirRegistro } from '../referencias'
import { checar, criado, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import {
  booleano,
  cor,
  exigirAlgumCampo,
  idDaRota,
  lerCorpo,
  lerQuery,
  textoObrigatorio,
  z,
} from '../validacao'
import { contarVinculos, proximaOrdem, reordenar, reordenarSchema } from './comum'

const COLUNAS = 'id, nome, cor, ativo, ordem, criado_em, atualizado_em'
const RECURSO = 'Serviço'

const listaSchema = paginacao(
  { ordem: 'ordem', nome: 'nome', criadoEm: 'criado_em' },
  { orderBy: 'ordem', order: 'asc' },
).extend({ ativo: booleano.optional(), q: z.string().trim().optional() })

const criarSchema = z.strictObject({ nome: textoObrigatorio(80), cor: cor.optional() })

const atualizarSchema = z.strictObject({
  nome: textoObrigatorio(80).optional(),
  cor: cor.optional(),
  ativo: z.boolean().optional(),
  ordem: z.number().int().min(0).optional(),
})

export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('servico').select(COLUNAS, { count: 'exact' })
  if (p.ativo !== undefined) q = q.eq('ativo', p.ativo)
  if (p.q) q = q.ilike('nome', `%${p.q}%`)
  const r = await q.order(p.orderBy, { ascending: p.order === 'asc' }).range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, criarSchema)
  const ordem = await proximaOrdem(ctx.supabase, 'servico')
  const linha = checar(
    await ctx.supabase
      .from('servico')
      .insert({ conta_id: ctx.conta.id, nome: b.nome, cor: b.cor, ordem })
      .select(COLUNAS)
      .single(),
  )
  return criado(camelizar(linha))
})

export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, atualizarSchema)
  exigirAlgumCampo(b)
  const linha = checar(
    await ctx.supabase
      .from('servico')
      .update(campos({ nome: 'nome', cor: 'cor', ativo: 'ativo', ordem: 'ordem' }, b))
      .eq('id', id)
      .select(COLUNAS)
      .maybeSingle(),
  )
  if (!linha) throw naoEncontrado(RECURSO)
  return json(camelizar(linha))
})

export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  await exigirRegistro(ctx.supabase, 'servico', id, RECURSO)
  if (await contarVinculos(ctx.supabase, 'negocio', 'servico_id', id)) {
    throw new ApiError(
      'CONFLITO',
      'Serviço tem negócios vinculados. Desative-o em vez de excluir (ativo: false).',
    )
  }
  checar(await ctx.supabase.from('servico').delete().eq('id', id))
  return semConteudo()
})

export const reordenarServicos = rota(async ({ req, ctx }) => {
  const { ids } = await lerCorpo(req, reordenarSchema)
  const existentes = checar(await ctx.supabase.from('servico').select('id')) as { id: string }[]
  await reordenar(
    ctx.supabase,
    'servico',
    ids,
    existentes.map((s) => s.id),
  )
  return semConteudo()
})
