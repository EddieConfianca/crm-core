import { camelizar } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { faixa, pagina, paginacao } from '../paginacao'
import { checar, json } from '../resposta'
import { rota } from '../rota'
import type { Contexto } from '../contexto'
import { booleano, idDaRota, lerQuery, texto, z } from '../validacao'

// Caixa de conversas do módulo Atendimento (E10, passo 6), para o usuário logado e sob RLS.
// Rotas próprias do módulo (CLAUDE.md, regra 3): /atendimento/conversas. Lista pela view
// conversa_resumo (security_invoker); mensagens e triagem direto nas tabelas.

const RECURSO = 'Conversa'
const COLUNAS_RESUMO =
  'id, contato_id, numero_whatsapp, status, assumida_por, assumida_em, encerrada_em, criado_em, atualizado_em, contato_nome, assumida_por_nome, ultima_conteudo, ultima_tipo, ultima_autor, ultima_em, triagem_id, triagem_roteiro, triagem_etapa, triagem_desfecho'
const COLUNAS_TRIAGEM =
  'id, roteiro, versao_regras, etapa_atual, campos, desfecho, motivo_desfecho, concluida_em, negocio_id, servico_id, criado_em, atualizado_em, servico:servico_id(id, nome, cor)'

/** O módulo precisa estar ativo na conta (conta_modulo, leitura liberada para a conta). */
async function exigirModulo(ctx: Contexto): Promise<void> {
  const modulo = checar(
    await ctx.supabase
      .from('conta_modulo')
      .select('id')
      .eq('modulo', 'atendimento')
      .eq('ativo', true)
      .maybeSingle(),
  )
  if (!modulo)
    throw new ApiError('SEM_PERMISSAO', 'O módulo Atendimento não está ativo nesta conta.')
}

async function resumo(ctx: Contexto, id: string) {
  const linha = checar(
    await ctx.supabase.from('conversa_resumo').select(COLUNAS_RESUMO).eq('id', id).maybeSingle(),
  )
  if (!linha) throw naoEncontrado(RECURSO)
  return linha as { status: string; assumida_por: string | null; contato_id: string }
}

const listaSchema = paginacao(
  { ultimaEm: 'ultima_em', criadoEm: 'criado_em' },
  { orderBy: 'ultimaEm', order: 'desc' },
).extend({
  status: z.enum(['bot', 'humano', 'encerrada']).optional(),
  contatoId: z.uuid().optional(),
  /** false: ninguém assumiu ainda (o contador "precisa de humano" usa status=humano&assumida=false). */
  assumida: booleano.optional(),
  busca: texto(100).optional(),
})

export const listar = rota(async ({ req, ctx }) => {
  await exigirModulo(ctx)
  const p = lerQuery(req, listaSchema)
  let q = ctx.supabase.from('conversa_resumo').select(COLUNAS_RESUMO, { count: 'exact' })
  if (p.status) q = q.eq('status', p.status)
  if (p.contatoId) q = q.eq('contato_id', p.contatoId)
  if (p.assumida !== undefined)
    q = p.assumida ? q.not('assumida_por', 'is', null) : q.is('assumida_por', null)
  if (p.busca) q = q.ilike('contato_nome', `%${p.busca.replace(/[%_\\]/g, '\\$&')}%`)
  const r = await q.order(p.orderBy, { ascending: p.order === 'asc' }).range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

export const obter = rota<{ id: string }>(async ({ params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const conversa = await resumo(ctx, id)
  const [triagem, consentimento] = await Promise.all([
    ctx.supabase
      .from('triagem')
      .select(COLUNAS_TRIAGEM)
      .eq('conversa_id', id)
      .order('criado_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
    ctx.supabase
      .from('consentimento')
      .select('id, finalidade, versao_texto, aceito_em, revogado_em')
      .eq('conversa_id', id)
      .order('aceito_em', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  return json(
    camelizar({
      ...conversa,
      triagem: checar(triagem),
      consentimento: checar(consentimento),
    }),
  )
})

const mensagensSchema = paginacao({ criadoEm: 'criado_em' }, { orderBy: 'criadoEm', order: 'desc' })

export const mensagens = rota<{ id: string }>(async ({ req, params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const p = lerQuery(req, mensagensSchema)
  await resumo(ctx, id)
  const r = await ctx.supabase
    .from('mensagem')
    .select('id, autor, tipo, conteudo, midia_caminho, autor_usuario_id, criado_em', {
      count: 'exact',
    })
    .eq('conversa_id', id)
    .order(p.orderBy, { ascending: p.order === 'asc' })
    .order('id', { ascending: p.order === 'asc' })
    .range(...faixa(p))
  return json(pagina(p, camelizar<unknown[]>(checar(r)), r.count))
})

/**
 * POST /atendimento/conversas/:id/assumir: a pessoa logada assume; o bot para de responder
 * (status `humano`). Já assumida por ela: 200 sem mudar nada. Assumida por outra pessoa ou
 * encerrada: 409. A troca é condicional no UPDATE, então duas pessoas ao mesmo tempo não
 * assumem as duas. Auditoria pelo trigger de conversa.
 */
export const assumir = rota<{ id: string }>(async ({ params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const atual = await resumo(ctx, id)
  const eu = ctx.usuario.id
  if (atual.status === 'humano' && atual.assumida_por === eu) return json(camelizar(atual))
  if (atual.status === 'encerrada') throw new ApiError('CONFLITO', 'Esta conversa está encerrada.')

  const linha = checar(
    await ctx.supabase
      .from('conversa')
      .update({ status: 'humano', assumida_por: eu, assumida_em: new Date().toISOString() })
      .eq('id', id)
      .neq('status', 'encerrada')
      .or(`assumida_por.is.null,assumida_por.eq.${eu}`)
      .select('id')
      .maybeSingle(),
  )
  if (!linha) throw new ApiError('CONFLITO', 'Outra pessoa já assumiu esta conversa.')
  return json(camelizar(await resumo(ctx, id)))
})
