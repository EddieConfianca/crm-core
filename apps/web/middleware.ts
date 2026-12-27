import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { configSupabase, opcoesCookie } from '@/lib/api/supabase'
import { veioDoTunel } from '@/lib/bot/tunel'

// Protege as páginas do app e renova a sessão (cookie httpOnly do Supabase).
// Rotas da API não são redirecionadas: respondem 401 no formato da API.
const PUBLICAS = ['/entrar', '/esqueci-senha', '/redefinir-senha', '/verificar']
// Link de assinatura do cliente (/a/:token): público, sem sessão (E22).
const PREFIXOS_PUBLICOS = ['/a/']
// Quem já está logado sai destas para /inicio. /redefinir-senha fica aberta mesmo logado
// (o link do e-mail pode ser aberto num navegador com outra sessão).
const SO_SEM_SESSAO = ['/entrar', '/esqueci-senha']

export async function middleware(req: NextRequest) {
  const caminho = req.nextUrl.pathname
  // /api/interno/*: só a rede interna do Docker (webhook da Evolution). Pelo túnel, 404.
  if (caminho.startsWith('/api/interno/') && veioDoTunel(req.headers))
    return new NextResponse(null, { status: 404 })
  const api = caminho.startsWith('/api/')
  const publica = PUBLICAS.includes(caminho) || PREFIXOS_PUBLICOS.some((p) => caminho.startsWith(p))
  let res = NextResponse.next({ request: req })

  const cfg = configSupabase()
  if (!cfg) return api || publica ? res : redirecionar(req, '/entrar', res)

  // Integrações e chamadas com Bearer não usam cookie.
  const temCookie = req.cookies.getAll().some((c) => c.name.startsWith('sb-'))
  if (api && !temCookie) return res

  const supabase = createServerClient(cfg.url, cfg.anonKey, {
    cookieOptions: opcoesCookie(req),
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (lista) => {
        for (const { name, value } of lista) req.cookies.set(name, value)
        res = NextResponse.next({ request: req })
        for (const { name, value, options } of lista) res.cookies.set(name, value, options)
      },
    },
  })

  if (api) {
    // Só renova o token vencido; a rota valida o usuário de novo.
    await supabase.auth.getSession()
    return res
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user && !publica) {
    const destino = caminho === '/' ? '' : `?para=${encodeURIComponent(caminho)}`
    return redirecionar(req, `/entrar${destino}`, res)
  }
  if (user && (SO_SEM_SESSAO.includes(caminho) || caminho === '/'))
    return redirecionar(req, '/inicio', res)
  return res
}

/**
 * Origem pública da requisição. No standalone o `req.url` pode vir como localhost;
 * atrás do Cloudflare Tunnel valem x-forwarded-host e x-forwarded-proto.
 */
function origem(req: NextRequest): string {
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  if (!host) return new URL(req.url).origin
  const proto = req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '')
  return `${proto}://${host}`
}

function redirecionar(req: NextRequest, destino: string, base: NextResponse) {
  const res = NextResponse.redirect(new URL(destino, origem(req)))
  for (const c of base.cookies.getAll()) res.cookies.set(c)
  return res
}

export const config = {
  matcher: [
    // emails/: modelos de e-mail que o Auth busca (públicos, sem dado nenhum).
    '/((?!_next/static|_next/image|favicon.ico|emails/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
