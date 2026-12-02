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

export function clienteDaRequisicao(req: Request): Supabase {
  const { url, anonKey } = config()
  const token = tokenBearer(req)
  if (token) {
    return createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
  }
  // Sessão por cookie httpOnly (app web). A renovação do cookie fica com o middleware.
  return createServerClient(url, anonKey, {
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
