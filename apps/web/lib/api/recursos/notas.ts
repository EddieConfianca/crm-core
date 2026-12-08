import { camelizar } from '../caso'
import { naoEncontrado } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { exigirRegistro, exigirSeInformado } from '../referencias'
import { checar, criado, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import { idDaRota, lerCorpo, lerQuery, textoObrigatorio, z } from '../validacao'

const RECURSO = 'Nota'
// Autor embutido para o histórico das fichas.
const COLUNAS =
  'id, conteudo, contato_id, negocio_id, criado_por, criado_em, atualizado_em, autor:criado_por(id, nome)'
const conteudo = textoObrigatorio(10_000)

const listaSchema = paginacao(
  { criadoEm: 'criado_em', atualizadoEm: 'atualizado_em' },
  { orderBy: 'criadoEm', order: 'desc' },
).extend({ contatoId: z.uuid().optional(), negocioId: z.uuid().optional() })

export const listar = rota(async ({ req, ctx }) => {
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('nota').select(COLUNAS, { count: 'exact' })
  if (p.contatoId) q = q.eq('contato_id', p.contatoId)
  if (p.negocioId) q = q.eq('negocio_id', p.negocioId)
  const r = await q.order(p.orderBy, { ascending: p.order === 'asc' }).range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

const criarSchema = z
  .strictObject({
    conteudo,
    contatoId: z.uuid().optional(),
    negocioId: z.uuid().optional(),
  })
  .refine((b) => b.contatoId || b.negocioId, {
    message: 'Informe contatoId ou negocioId.',
    path: ['contatoId'],
  })

export const criar = rota(async ({ req, ctx }) => {
  const b = await lerCorpo(req, criarSchema)
  const sb = ctx.supabase
  await exigirSeInformado(sb, 'contato', b.contatoId, 'Contato', { semDeletados: true })
  await exigirSeInformado(sb, 'negocio', b.negocioId, 'Negócio', { semDeletados: true })
  const linha = checar(
    await sb
      .from('nota')
      .insert({
        conta_id: ctx.conta.id,
        conteudo: b.conteudo,
        contato_id: b.contatoId ?? null,
        negocio_id: b.negocioId ?? null,
        criado_por: ctx.usuario.id,
      })
      .select(COLUNAS)
      .single(),
  )
  return criado(camelizar(linha))
})

export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, z.strictObject({ conteudo }))
  const linha = checar(
    await ctx.supabase
      .from('nota')
      .update({ conteudo: b.conteudo })
      .eq('id', id)
      .select(COLUNAS)
      .maybeSingle(),
  )
  if (!linha) throw naoEncontrado(RECURSO)
  return json(camelizar(linha))
})

export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  const id = idDaRota(params.id, RECURSO)
  await exigirRegistro(ctx.supabase, 'nota', id, RECURSO)
  checar(await ctx.supabase.from('nota').delete().eq('id', id))
  return semConteudo()
})
