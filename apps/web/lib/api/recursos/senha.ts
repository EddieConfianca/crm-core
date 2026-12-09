import { NextResponse } from 'next/server'
import { corpoRedefinirSenha, corpoTrocarSenha, emailAcesso } from '@/lib/senha'
import { ApiError, respostaErro } from '../erros'
import { ipDe, limitar, MINUTO } from '../limite'
import { json } from '../resposta'
import { rota } from '../rota'
import {
  clienteAnon,
  clienteComCookies,
  clienteComToken,
  configSupabase,
  tokenBearer,
  type Supabase,
} from '../supabase'
import { lerCorpo, z } from '../validacao'

// Recuperação e troca de senha do app web, tudo pelo servidor (mesmo padrão do login, #22):
// o navegador não fala com o Auth nem recebe a chave anon. A senha nunca vai para log nem
// para a auditoria (só o fato de ter sido trocada).

type Cookie = { name: string; value: string; options: Record<string, unknown> }

/** Resposta de /auth/esqueci-senha: sempre a mesma, exista ou não o e-mail. */
export const RESPOSTA_ESQUECI =
  'Se este e-mail tiver acesso ao CRM, enviamos um link para criar uma senha nova. O link vale por 1 hora.'

const LINK_INVALIDO = 'Este link não vale mais (já foi usado ou passou de 1 hora). Peça um novo.'

// ------------------------------------------------------------------ esqueci minha senha

/**
 * POST /auth/esqueci-senha { email }. Pede ao Auth o e-mail de recuperação e responde na hora,
 * sem esperar o envio: o tempo de resposta não revela se o e-mail existe (o Auth só tenta
 * mandar para quem existe). Limite: 10 pedidos por IP a cada 15 min e 3 por e-mail por hora.
 */
export async function esqueciSenha(req: Request): Promise<Response> {
  try {
    limitar(`esqueci:ip:${ipDe(req)}`, 10, 15 * MINUTO)
    const { email } = await lerCorpo(req, z.strictObject({ email: emailAcesso }))
    limitar(`esqueci:email:${email}`, 3, 60 * MINUTO)
    void pedirEmailRecuperacao(email)
    return json({ ok: true, mensagem: RESPOSTA_ESQUECI })
  } catch (e) {
    return respostaErro(e)
  }
}

async function pedirEmailRecuperacao(email: string): Promise<void> {
  try {
    const { error } = await clienteAnon().auth.resetPasswordForEmail(email)
    // Sem o e-mail no log (CLAUDE.md, regra 6). Ex.: SMTP não configurado, limite do Auth.
    if (error) console.error('Recuperação de senha: o Auth recusou', error.status, error.code)
  } catch (e) {
    console.error('Recuperação de senha: falha ao chamar o Auth', e instanceof Error ? e.name : '')
  }
}

// ------------------------------------------------------------------ redefinir pelo link

/**
 * POST /auth/redefinir-senha { token, senha, confirmacao }. O token vem do link do e-mail
 * (`token_hash` do Auth, uso único, 1 hora). Troca a senha, encerra as outras sessões e já deixa
 * a pessoa logada (cookie httpOnly). Limite: 10 tentativas por IP a cada 15 min.
 */
export async function redefinirSenha(req: Request): Promise<Response> {
  try {
    limitar(`redefinir:ip:${ipDe(req)}`, 10, 15 * MINUTO)
    const b = await lerCorpo(req, corpoRedefinirSenha)
    const pendentes: Cookie[] = []
    const sb = clienteComCookies(req, (lista) => pendentes.push(...lista))
    const { data, error } = await sb.auth.verifyOtp({ token_hash: b.token, type: 'recovery' })
    if (error || !data.session || !data.user) {
      if (error?.status === 429) {
        throw new ApiError('RATE_LIMIT', 'Muitas tentativas. Espere alguns minutos.')
      }
      throw new ApiError('VALIDACAO', LINK_INVALIDO, [{ field: 'token', message: LINK_INVALIDO }])
    }
    const acesso = data.session.access_token
    try {
      await atualizarSenha(acesso, b.senha, 'Essa já é a sua senha. Use-a para entrar.')
    } catch (e) {
      // O link já foi gasto: a sessão aberta por ele não fica valendo.
      await encerrarSessao(acesso)
      throw e
    }
    await auditarTrocaDeSenha(clienteComToken(acesso), data.user.id)
    const res = NextResponse.json({ ok: true })
    for (const c of pendentes) res.cookies.set(c.name, c.value, c.options)
    return res
  } catch (e) {
    return respostaErro(e)
  }
}

// ------------------------------------------------------------------ trocar (logado)

/**
 * POST /auth/trocar-senha { senhaAtual, senha, confirmacao }. Confere a senha atual, troca e
 * encerra as outras sessões (a atual continua). Limite: 5 tentativas por usuário a cada 15 min.
 */
export const trocarSenha = rota(async ({ req, ctx }) => {
  limitar(`trocar:usuario:${ctx.usuario.id}`, 5, 15 * MINUTO)
  const b = await lerCorpo(req, corpoTrocarSenha)

  const bearer = tokenBearer(req)
  const { data: eu } = bearer
    ? await ctx.supabase.auth.getUser(bearer)
    : await ctx.supabase.auth.getUser()
  const acesso = bearer ?? (await ctx.supabase.auth.getSession()).data.session?.access_token
  if (!eu.user?.email || !acesso) {
    throw new ApiError('NAO_AUTENTICADO', 'Sessão inválida ou expirada.')
  }

  // Confere a senha atual numa sessão à parte. Ela some sozinha na troca (o Auth encerra as
  // outras sessões) ou logo abaixo, se a troca falhar.
  const conferencia = clienteAnon()
  const { data: entrada, error } = await conferencia.auth.signInWithPassword({
    email: eu.user.email,
    password: b.senhaAtual,
  })
  if (error || entrada.user?.id !== ctx.usuario.id || !entrada.session) {
    if (error?.status === 429) {
      throw new ApiError('RATE_LIMIT', 'Muitas tentativas. Espere alguns minutos.')
    }
    // 400, não 401: 401 faria a tela mandar a pessoa para o login.
    throw new ApiError('VALIDACAO', 'Senha atual incorreta.', [
      { field: 'senhaAtual', message: 'Senha atual incorreta.' },
    ])
  }

  try {
    await atualizarSenha(acesso, b.senha, 'A nova senha precisa ser diferente da atual.')
  } catch (e) {
    await encerrarSessao(entrada.session.access_token)
    throw e
  }
  await auditarTrocaDeSenha(ctx.supabase, ctx.usuario.id, ctx.conta.id)
  return json({ ok: true })
})

// ------------------------------------------------------------------ apoio

function urlAuth(): { url: string; anonKey: string } {
  const cfg = configSupabase()
  if (!cfg) throw new ApiError('ERRO_INTERNO', 'Erro inesperado.')
  return { url: `${cfg.url.replace(/\/$/, '')}/auth/v1`, anonKey: cfg.anonKey }
}

/**
 * Troca a senha com a sessão dona do token (PUT /auth/v1/user). O Auth encerra todas as outras
 * sessões do usuário e mantém esta.
 */
async function atualizarSenha(acesso: string, senha: string, msgMesmaSenha: string) {
  const { url, anonKey } = urlAuth()
  const r = await fetch(`${url}/user`, {
    method: 'PUT',
    headers: {
      apikey: anonKey,
      authorization: `Bearer ${acesso}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ password: senha }),
  })
  if (r.ok) return
  const corpo = (await r.json().catch(() => ({}))) as { error_code?: string }
  if (corpo.error_code === 'same_password') {
    throw new ApiError('VALIDACAO', msgMesmaSenha, [{ field: 'senha', message: msgMesmaSenha }])
  }
  if (corpo.error_code === 'weak_password') {
    const msg = 'Senha fraca. Use pelo menos 6 caracteres, com 1 caractere especial.'
    throw new ApiError('VALIDACAO', msg, [{ field: 'senha', message: msg }])
  }
  if (r.status === 429)
    throw new ApiError('RATE_LIMIT', 'Muitas tentativas. Espere alguns minutos.')
  console.error('Troca de senha: o Auth respondeu', r.status, corpo.error_code ?? '')
  throw new ApiError('ERRO_INTERNO', 'Não foi possível trocar a senha. Tente de novo.')
}

/** Encerra só a sessão deste token (falha silenciosa: no pior caso ela vence sozinha). */
async function encerrarSessao(acesso: string) {
  try {
    const { url, anonKey } = urlAuth()
    await fetch(`${url}/logout?scope=local`, {
      method: 'POST',
      headers: { apikey: anonKey, authorization: `Bearer ${acesso}` },
    })
  } catch {
    // ignora
  }
}

/**
 * Registro de auditoria da troca (regra 8), sem a senha: entidade `usuario`, campo `senha`.
 * Grava com a sessão do próprio usuário, sob RLS. Usuário sem conta ativa não tem o que auditar
 * (a RLS esconde a própria linha e ele não entra no CRM).
 */
async function auditarTrocaDeSenha(sb: Supabase, usuarioId: string, contaId?: string) {
  let conta = contaId
  if (!conta) {
    const { data } = await sb.from('usuario').select('conta_id').eq('id', usuarioId).maybeSingle()
    conta = (data as { conta_id: string } | null)?.conta_id
  }
  if (!conta) return
  const { error } = await sb.from('registro_auditoria').insert({
    conta_id: conta,
    usuario_id: usuarioId,
    entidade: 'usuario',
    entidade_id: usuarioId,
    acao: 'atualizar',
    campo: 'senha',
  })
  if (error) console.error('Auditoria da troca de senha falhou', error.code)
}
