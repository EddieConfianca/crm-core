import { camelizar } from '../caso'
import { ApiError, naoEncontrado } from '../erros'
import { checar, criado, json, semConteudo } from '../resposta'
import { rota } from '../rota'
import type { Contexto } from '../contexto'
import { idDaRota, lerCorpo, textoObrigatorio, z } from '../validacao'
import { exigirModulo, modoDe } from './conversas'

// Textos padrão e modo Autônomo/Manual do Atendimento (18/12). Usuário logado, sob RLS:
// cada um vê os textos da equipe e os seus; os da equipe só admin cria ou muda.

const RECURSO = 'Texto padrão'
const COLUNAS = 'id, usuario_id, titulo, texto, saudacao, criado_em, atualizado_em'

const ehAdmin = (ctx: Contexto) => ctx.usuario.papel === 'dono' || ctx.usuario.papel === 'admin'

/** GET /atendimento/textos: da equipe e os meus, a saudação primeiro. */
export const listar = rota(async ({ ctx }) => {
  await exigirModulo(ctx)
  const linhas = checar(
    await ctx.supabase
      .from('texto_padrao')
      .select(COLUNAS)
      .order('saudacao', { ascending: false })
      .order('titulo'),
  ) as { usuario_id: string | null }[]
  return json({
    data: camelizar<Record<string, unknown>[]>(linhas).map((l, i) => ({
      ...l,
      daEquipe: linhas[i]!.usuario_id === null,
    })),
  })
})

const criarSchema = z.strictObject({
  titulo: textoObrigatorio(80),
  texto: textoObrigatorio(4000),
  /** Da equipe toda (só admin) ou só meu. */
  daEquipe: z.boolean().default(false),
  /** Minha saudação ao assumir uma conversa (só texto pessoal). */
  saudacao: z.boolean().default(false),
})

/** A saudação é uma só por pessoa: marcar uma nova desmarca a anterior. */
async function desmarcarSaudacao(ctx: Contexto, exceto?: string) {
  let q = ctx.supabase
    .from('texto_padrao')
    .update({ saudacao: false })
    .eq('usuario_id', ctx.usuario.id)
    .eq('saudacao', true)
  if (exceto) q = q.neq('id', exceto)
  checar(await q)
}

export const criar = rota(async ({ req, ctx }) => {
  await exigirModulo(ctx)
  const b = await lerCorpo(req, criarSchema)
  if (b.daEquipe && !ehAdmin(ctx)) {
    throw new ApiError('SEM_PERMISSAO', 'Só administradores criam textos da equipe.')
  }
  if (b.daEquipe && b.saudacao) {
    throw new ApiError('VALIDACAO', 'A saudação ao assumir é pessoal, não da equipe.')
  }
  if (b.saudacao) await desmarcarSaudacao(ctx)
  const linha = checar(
    await ctx.supabase
      .from('texto_padrao')
      .insert({
        conta_id: ctx.conta.id,
        usuario_id: b.daEquipe ? null : ctx.usuario.id,
        titulo: b.titulo,
        texto: b.texto,
        saudacao: b.saudacao,
      })
      .select(COLUNAS)
      .single(),
  )
  return criado({ ...camelizar<Record<string, unknown>>(linha), daEquipe: b.daEquipe })
})

const atualizarSchema = z.strictObject({
  titulo: textoObrigatorio(80).optional(),
  texto: textoObrigatorio(4000).optional(),
  saudacao: z.boolean().optional(),
})

export const atualizar = rota<{ id: string }>(async ({ req, params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const b = await lerCorpo(req, atualizarSchema)
  const atual = checar(
    await ctx.supabase.from('texto_padrao').select('usuario_id').eq('id', id).maybeSingle(),
  ) as { usuario_id: string | null } | null
  if (!atual) throw naoEncontrado(RECURSO)
  if (atual.usuario_id === null && !ehAdmin(ctx)) {
    throw new ApiError('SEM_PERMISSAO', 'Só administradores mudam textos da equipe.')
  }
  if (b.saudacao && atual.usuario_id === null) {
    throw new ApiError('VALIDACAO', 'A saudação ao assumir é pessoal, não da equipe.')
  }
  if (b.saudacao) await desmarcarSaudacao(ctx, id)
  const linha = checar(
    await ctx.supabase.from('texto_padrao').update(b).eq('id', id).select(COLUNAS).maybeSingle(),
  )
  if (!linha) throw naoEncontrado(RECURSO)
  return json({ ...camelizar<Record<string, unknown>>(linha), daEquipe: atual.usuario_id === null })
})

export const remover = rota<{ id: string }>(async ({ params, ctx }) => {
  await exigirModulo(ctx)
  const id = idDaRota(params.id, RECURSO)
  const r = checar(
    await ctx.supabase.from('texto_padrao').delete().eq('id', id).select('id'),
  ) as unknown[]
  if (!r.length) throw naoEncontrado(RECURSO)
  return semConteudo()
})

/** GET /atendimento/modo: modo da pessoa logada. */
export const obterModo = rota(async ({ ctx }) => {
  await exigirModulo(ctx)
  return json({ modo: await modoDe(ctx) })
})

const modoSchema = z.strictObject({ modo: z.enum(['manual', 'autonomo']) })

/** PUT /atendimento/modo: Manual (o CRM prepara, eu envio) ou Autônomo (o CRM faz sozinho). */
export const definirModo = rota(async ({ req, ctx }) => {
  await exigirModulo(ctx)
  const { modo } = await lerCorpo(req, modoSchema)
  checar(
    await ctx.supabase
      .from('preferencia_atendimento')
      .upsert(
        { usuario_id: ctx.usuario.id, conta_id: ctx.conta.id, modo },
        { onConflict: 'usuario_id' },
      ),
  )
  return json({ modo })
})
