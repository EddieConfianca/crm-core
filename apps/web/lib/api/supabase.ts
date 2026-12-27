import { createServerClient, parseCookieHeader } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Cliente por requisição, sempre com a chave anon + sessão do usuário: tudo passa pela RLS.
// Nunca usar service_role nestas rotas (CLAUDE.md, regra 4 vale só para integração).
export type Supabase = SupabaseClient

function config() {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) throw new Error('SUPABASE_URL e SUPABASE_ANON_KEY não configuradas')
  return { url, anonKey }
}

/** Token do header Authorization: Bearer (server-to-server), ou null. */
export function tokenBearer(req: Request): string | null {
  const h = req.headers.get('authorization')
  const m = h?.match(/^Bearer\s+(.+)$/i)
  return m?.[1]?.trim() || null
}

/**
 * Origem da ação para a auditoria: só o valor conhecido 'assistente' passa adiante (header
 * x-crm-origem); o banco grava em registro_auditoria.origem.
 */
export function origemDaRequisicao(req: Request): Record<string, string> {
  return req.headers.get('x-crm-origem') === 'assistente' ? { 'x-crm-origem': 'assistente' } : {}
}

/** Cliente anon que fala com o banco como o dono do token (sob RLS). */
export function clienteComToken(token: string, extra: Record<string, string> = {}): Supabase {
  const { url, anonKey } = config()
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}`, ...extra } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export function clienteDaRequisicao(req: Request): Supabase {
  const { url, anonKey } = config()
  const token = tokenBearer(req)
  const origem = origemDaRequisicao(req)
  if (token) return clienteComToken(token, origem)
  // Sessão por cookie httpOnly (app web). A renovação do cookie fica com o middleware.
  return createServerClient(url, anonKey, {
    global: { headers: origem },
    cookies: {
      getAll: () =>
        parseCookieHeader(req.headers.get('cookie') ?? '').map((c) => ({
          name: c.name,
          value: c.value ?? '',
        })),
      setAll: () => {},
    },
  })
}

/**
 * Cliente anon sem sessão guardada nem cookie: pedir e-mail de recuperação e conferir a senha
 * atual sem mexer na sessão de quem está logado.
 */
export function clienteAnon(): Supabase {
  const { url, anonKey } = config()
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'implicit',
    },
  })
}

/** URL e chave anon, ou null quando o servidor não está configurado. */
export function configSupabase(): { url: string; anonKey: string } | null {
  try {
    return config()
  } catch {
    return null
  }
}

/**
 * Opções do cookie de sessão do app web: httpOnly (o navegador nunca lê o token),
 * `secure` quando a requisição chegou por HTTPS (Cloudflare Tunnel manda x-forwarded-proto).
 */
export function opcoesCookie(req: Request) {
  const proto = req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '')
  return { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: proto === 'https' }
}

/** Cliente com cookie que grava a sessão nova (login, logout) na resposta. */
export function clienteComCookies(
  req: Request,
  gravar: (cookies: { name: string; value: string; options: Record<string, unknown> }[]) => void,
): Supabase {
  const { url, anonKey } = config()
  return createServerClient(url, anonKey, {
    cookieOptions: opcoesCookie(req),
    cookies: {
      getAll: () =>
        parseCookieHeader(req.headers.get('cookie') ?? '').map((c) => ({
          name: c.name,
          value: c.value ?? '',
        })),
      setAll: (lista) => gravar(lista),
    },
  })
}
