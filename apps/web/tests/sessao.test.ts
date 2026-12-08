import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as login } from '@/app/api/v1/auth/login/route'
import { POST as logout } from '@/app/api/v1/auth/logout/route'
import { GET as me } from '@/app/api/v1/auth/me/route'
import { cadastrar, limpar, type Usuario } from './apoio'

// Login e logout do app web: sessão em cookie httpOnly, sem token no corpo.
let dono: Usuario

beforeAll(async () => {
  dono = await cadastrar('sessao')
})
afterAll(limpar)

function post(handler: (req: Request) => Promise<Response>, body: unknown, headers = {}) {
  return handler(
    new Request('http://localhost/api/v1/auth/x', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  )
}

/** "nome=valor" de cada Set-Cookie, para reenviar como Cookie. */
function cookiesDe(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
}

describe('POST /auth/login', () => {
  it('senha errada: 401 sem cookie', async () => {
    const r = await post(login, { email: dono.email, senha: 'errada123' })
    expect(r.status).toBe(401)
    expect((await r.json()).error.code).toBe('NAO_AUTENTICADO')
    expect(r.headers.getSetCookie()).toEqual([])
  })

  it('corpo inválido ou com campo a mais: 400', async () => {
    expect((await post(login, { email: 'nao-e-email', senha: 'x' })).status).toBe(400)
    const extra = await post(login, { email: dono.email, senha: 'x', contaId: 'x' })
    expect(extra.status).toBe(400)
  })

  it('certo: 200, cookie httpOnly que vale para a API; sem token no corpo', async () => {
    const r = await post(login, { email: dono.email, senha: 'senha123456' })
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo).toEqual({ ok: true })
    const set = r.headers.getSetCookie()
    expect(set.length).toBeGreaterThan(0)
    for (const c of set) {
      expect(c).toMatch(/HttpOnly/i)
      expect(c).toMatch(/SameSite=Lax/i)
      expect(c).not.toMatch(/Secure/i) // http local
    }

    const eu = await me(
      new Request('http://localhost/api/v1/auth/me', { headers: { cookie: cookiesDe(r) } }),
      { params: Promise.resolve({}) },
    )
    expect(eu.status).toBe(200)
    expect((await eu.json()).usuario.id).toBe(dono.id)
  })

  it('por HTTPS (Cloudflare Tunnel) o cookie sai com Secure', async () => {
    const r = await post(
      login,
      { email: dono.email, senha: 'senha123456' },
      { 'x-forwarded-proto': 'https' },
    )
    expect(r.status).toBe(200)
    for (const c of r.headers.getSetCookie()) expect(c).toMatch(/Secure/i)
  })
})

describe('POST /auth/logout', () => {
  it('apaga o cookie e encerra a sessão', async () => {
    const entrada = await post(login, { email: dono.email, senha: 'senha123456' })
    const cookie = cookiesDe(entrada)
    const r = await post(logout, undefined, { cookie })
    expect(r.status).toBe(204)
    const set = r.headers.getSetCookie()
    expect(set.length).toBeGreaterThan(0)
    for (const c of set) expect(c).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/i)

    // O token antigo foi revogado no Auth (logout global da sessão).
    const depois = await me(
      new Request('http://localhost/api/v1/auth/me', { headers: { cookie } }),
      {
        params: Promise.resolve({}),
      },
    )
    expect(depois.status).toBe(401)
  })

  it('sem sessão: 204 mesmo assim', async () => {
    expect((await post(logout, undefined)).status).toBe(204)
  })
})
