import { createClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { POST as esqueci } from '@/app/api/v1/auth/esqueci-senha/route'
import { POST as login } from '@/app/api/v1/auth/login/route'
import { GET as me } from '@/app/api/v1/auth/me/route'
import { POST as redefinir } from '@/app/api/v1/auth/redefinir-senha/route'
import { POST as trocar } from '@/app/api/v1/auth/trocar-senha/route'
import { zerarLimites } from '@/lib/api/limite'
import { formNovaSenha, formTrocarSenha, senhaNova } from '@/lib/senha'
import { cadastrar, limpar, sql, type Usuario } from './apoio'

// Recuperação (esqueci / redefinir pelo link) e troca de senha logado.
const SENHA_CADASTRO = 'senha123456'

let ip = 0
/** POST com IP próprio por padrão (cada teste tem seu limite por IP). */
async function post(
  handler: (req: Request, ctx: { params: Promise<never> }) => Promise<Response>,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const res = await handler(
    new Request('http://localhost/api/v1/auth/x', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cf-connecting-ip': `10.0.0.${++ip % 250}`,
        ...headers,
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({}) as Promise<never> },
  )
  const texto = await res.text()
  return { res, status: res.status, body: texto ? JSON.parse(texto) : null }
}

function admin() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** O que o link do e-mail leva: o `token_hash` de recuperação (uso único). */
async function tokenRecuperacao(email: string): Promise<string> {
  const { data, error } = await admin().auth.admin.generateLink({ type: 'recovery', email })
  if (error) throw error
  return data.properties.hashed_token
}

/** Entra direto no Auth e devolve o token de acesso, ou null se a senha não vale. */
async function entrar(email: string, senha: string): Promise<string | null> {
  const c = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data } = await c.auth.signInWithPassword({ email, password: senha })
  return data.session?.access_token ?? null
}

async function statusMe(token: string) {
  const r = await me(
    new Request('http://localhost/api/v1/auth/me', {
      headers: { authorization: `Bearer ${token}` },
    }),
    { params: Promise.resolve({}) },
  )
  return r.status
}

async function auditoriaSenha(usuarioId: string) {
  return sql<
    { acao: string; campo: string; valor_anterior: string | null; valor_novo: string | null }[]
  >`
    select acao, campo, valor_anterior, valor_novo from registro_auditoria
    where entidade = 'usuario' and entidade_id = ${usuarioId} and campo = 'senha'
  `
}

beforeEach(() => zerarLimites())
afterAll(limpar)

describe('regra de senha (mesmo schema na tela e na API)', () => {
  it('mínimo 6 e pelo menos 1 caractere especial', () => {
    expect(senhaNova.safeParse('ab#de').success).toBe(false)
    expect(senhaNova.safeParse('abcdef').success).toBe(false)
    expect(senhaNova.safeParse('abc def').success).toBe(false) // espaço não conta
    expect(senhaNova.safeParse('abcde!').success).toBe(true)
    expect(senhaNova.safeParse('sã0@ok').success).toBe(true)
    expect(senhaNova.safeParse('a'.repeat(72) + '!').success).toBe(false) // passa de 72 bytes
  })

  it('confirmação precisa ser igual', () => {
    const r = formNovaSenha.safeParse({ senha: 'abcde!', confirmacao: 'abcde?' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(['confirmacao'])
    expect(
      formTrocarSenha.safeParse({ senhaAtual: 'x', senha: 'abcde!', confirmacao: 'abcde!' })
        .success,
    ).toBe(true)
  })
})

describe('POST /auth/esqueci-senha', () => {
  let u: Usuario
  beforeAll(async () => {
    u = await cadastrar('esqueci')
  })

  it('e-mail inválido ou campo a mais: 400', async () => {
    expect((await post(esqueci, { email: 'nao-e-email' })).status).toBe(400)
    expect((await post(esqueci, { email: u.email, contaId: u.contaId })).status).toBe(400)
    expect((await post(esqueci, {})).status).toBe(400)
  })

  it('resposta igual para e-mail cadastrado e não cadastrado', async () => {
    const existe = await post(esqueci, { email: u.email })
    const naoExiste = await post(esqueci, { email: 'ninguem-aqui@teste.local' })
    expect(existe.status).toBe(200)
    expect(naoExiste.status).toBe(200)
    expect(existe.body).toEqual(naoExiste.body)
    expect(existe.body).toEqual({ ok: true, mensagem: expect.stringContaining('1 hora') })
    expect(existe.res.headers.getSetCookie()).toEqual([])
  })

  it('limite por e-mail: 3 por hora, mesmo vindo de IPs diferentes (e com maiúsculas)', async () => {
    for (let i = 0; i < 3; i++) {
      expect((await post(esqueci, { email: 'limite@teste.local' })).status).toBe(200)
    }
    const r = await post(esqueci, { email: ' LIMITE@teste.local ' })
    expect(r.status).toBe(429)
    expect(r.body.error.code).toBe('RATE_LIMIT')
    // Outro e-mail continua livre.
    expect((await post(esqueci, { email: 'outro@teste.local' })).status).toBe(200)
  })

  it('limite por IP: 10 a cada 15 minutos', async () => {
    const mesmoIp = { 'cf-connecting-ip': '203.0.113.7' }
    for (let i = 0; i < 10; i++) {
      expect((await post(esqueci, { email: `ip${i}@teste.local` }, mesmoIp)).status).toBe(200)
    }
    const r = await post(esqueci, { email: 'ip-extra@teste.local' }, mesmoIp)
    expect(r.status).toBe(429)
    // Pedido malformado também conta para o IP.
    expect((await post(esqueci, { email: 'x' }, mesmoIp)).status).toBe(429)
  })
})

describe('POST /auth/redefinir-senha', () => {
  it('validação: regra da senha, confirmação, campo a mais', async () => {
    const base = { token: 'qualquer', senha: 'nova#123', confirmacao: 'nova#123' }
    const semEspecial = await post(redefinir, {
      ...base,
      senha: 'nova1234',
      confirmacao: 'nova1234',
    })
    expect(semEspecial.status).toBe(400)
    expect(semEspecial.body.error.details[0].field).toBe('senha')
    const curta = await post(redefinir, { ...base, senha: 'a#1', confirmacao: 'a#1' })
    expect(curta.status).toBe(400)
    const diferente = await post(redefinir, { ...base, confirmacao: 'nova#124' })
    expect(diferente.status).toBe(400)
    expect(diferente.body.error.details[0].field).toBe('confirmacao')
    expect((await post(redefinir, { ...base, extra: 1 })).status).toBe(400)
  })

  it('token inválido: 400 sem cookie', async () => {
    const r = await post(redefinir, {
      token: 'pkce_nao-existe',
      senha: 'nova#123',
      confirmacao: 'nova#123',
    })
    expect(r.status).toBe(400)
    expect(r.body.error.details[0].field).toBe('token')
    expect(r.res.headers.getSetCookie()).toEqual([])
  })

  it('link certo: troca a senha, já entra, encerra as outras sessões e audita sem a senha', async () => {
    const u = await cadastrar('redefinir')
    const outraSessao = (await entrar(u.email, SENHA_CADASTRO))!
    const token = await tokenRecuperacao(u.email)

    const r = await post(redefinir, { token, senha: 'nova#123', confirmacao: 'nova#123' })
    expect(r.status).toBe(200)
    expect(r.body).toEqual({ ok: true })
    const set = r.res.headers.getSetCookie()
    expect(set.length).toBeGreaterThan(0)
    for (const c of set) expect(c).toMatch(/HttpOnly/i)

    expect(await entrar(u.email, SENHA_CADASTRO)).toBeNull()
    expect(await entrar(u.email, 'nova#123')).not.toBeNull()
    expect(await statusMe(outraSessao)).toBe(401)

    const aud = await auditoriaSenha(u.id)
    expect(aud).toEqual([
      { acao: 'atualizar', campo: 'senha', valor_anterior: null, valor_novo: null },
    ])

    // Uso único.
    const de_novo = await post(redefinir, { token, senha: 'outra#123', confirmacao: 'outra#123' })
    expect(de_novo.status).toBe(400)
    expect(await entrar(u.email, 'nova#123')).not.toBeNull()
  })

  it('mesma senha de antes: 400 e o link não deixa sessão aberta', async () => {
    const u = await cadastrar('mesma')
    await sql`update auth.users set encrypted_password = extensions.crypt('igual#123', extensions.gen_salt('bf'))
      where id = ${u.id}`
    const token = await tokenRecuperacao(u.email)
    const r = await post(redefinir, { token, senha: 'igual#123', confirmacao: 'igual#123' })
    expect(r.status).toBe(400)
    expect(r.body.error.details[0].field).toBe('senha')
    expect(r.res.headers.getSetCookie()).toEqual([])
  })

  it('limite por IP: 10 a cada 15 minutos', async () => {
    const mesmoIp = { 'cf-connecting-ip': '203.0.113.9' }
    const corpo = { token: 'x', senha: 'nova#123', confirmacao: 'nova#123' }
    for (let i = 0; i < 10; i++) expect((await post(redefinir, corpo, mesmoIp)).status).toBe(400)
    expect((await post(redefinir, corpo, mesmoIp)).status).toBe(429)
  })
})

describe('POST /auth/trocar-senha', () => {
  it('sem sessão: 401', async () => {
    const r = await post(trocar, { senhaAtual: 'x', senha: 'nova#123', confirmacao: 'nova#123' })
    expect(r.status).toBe(401)
  })

  it('senha atual errada: 400 no campo senhaAtual e nada muda', async () => {
    const u = await cadastrar('trocar-errada')
    const r = await post(
      trocar,
      { senhaAtual: 'errada', senha: 'nova#123', confirmacao: 'nova#123' },
      { authorization: `Bearer ${u.token}` },
    )
    expect(r.status).toBe(400)
    expect(r.body.error.details).toEqual([
      { field: 'senhaAtual', message: 'Senha atual incorreta.' },
    ])
    expect(await entrar(u.email, SENHA_CADASTRO)).not.toBeNull()
    expect(await auditoriaSenha(u.id)).toEqual([])
    expect(await statusMe(u.token)).toBe(200)
  })

  it('nova senha fora da regra ou diferente da confirmação: 400', async () => {
    const u = await cadastrar('trocar-regra')
    const auth = { authorization: `Bearer ${u.token}` }
    const fraca = await post(
      trocar,
      { senhaAtual: SENHA_CADASTRO, senha: 'semespecial', confirmacao: 'semespecial' },
      auth,
    )
    expect(fraca.status).toBe(400)
    const diferente = await post(
      trocar,
      { senhaAtual: SENHA_CADASTRO, senha: 'nova#123', confirmacao: 'nova#999' },
      auth,
    )
    expect(diferente.status).toBe(400)
    expect(diferente.body.error.details[0].field).toBe('confirmacao')
    expect(await entrar(u.email, SENHA_CADASTRO)).not.toBeNull()
  })

  it('certa por cookie: troca, a sessão atual continua, as outras caem, auditoria sem a senha', async () => {
    const u = await cadastrar('trocar')
    const outraSessao = (await entrar(u.email, SENHA_CADASTRO))!
    const entrada = await post(login, { email: u.email, senha: SENHA_CADASTRO })
    const cookie = entrada.res.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ')

    const r = await post(
      trocar,
      { senhaAtual: SENHA_CADASTRO, senha: 'troca!123', confirmacao: 'troca!123' },
      { cookie },
    )
    expect(r.status).toBe(200)
    expect(r.body).toEqual({ ok: true })

    expect(await entrar(u.email, SENHA_CADASTRO)).toBeNull()
    expect(await entrar(u.email, 'troca!123')).not.toBeNull()
    const eu = await me(new Request('http://localhost/api/v1/auth/me', { headers: { cookie } }), {
      params: Promise.resolve({}),
    })
    expect(eu.status).toBe(200)
    expect(await statusMe(outraSessao)).toBe(401)

    const aud = await auditoriaSenha(u.id)
    expect(aud).toEqual([
      { acao: 'atualizar', campo: 'senha', valor_anterior: null, valor_novo: null },
    ])
    const [linha] = await sql<{ usuario_id: string; conta_id: string }[]>`
      select usuario_id, conta_id from registro_auditoria
      where entidade = 'usuario' and entidade_id = ${u.id} and campo = 'senha'`
    expect(linha).toEqual({ usuario_id: u.id, conta_id: u.contaId })
  })

  it('nova igual à atual: 400', async () => {
    const u = await cadastrar('trocar-igual')
    await sql`update auth.users set encrypted_password = extensions.crypt('igual#123', extensions.gen_salt('bf'))
      where id = ${u.id}`
    const token = (await entrar(u.email, 'igual#123'))!
    const r = await post(
      trocar,
      { senhaAtual: 'igual#123', senha: 'igual#123', confirmacao: 'igual#123' },
      { authorization: `Bearer ${token}` },
    )
    expect(r.status).toBe(400)
    expect(r.body.error.details[0].field).toBe('senha')
    expect(await statusMe(token)).toBe(200)
  })

  it('limite: 5 tentativas por usuário a cada 15 minutos', async () => {
    const u = await cadastrar('trocar-limite')
    const auth = { authorization: `Bearer ${u.token}` }
    const corpo = { senhaAtual: 'errada', senha: 'nova#123', confirmacao: 'nova#123' }
    for (let i = 0; i < 5; i++) expect((await post(trocar, corpo, auth)).status).toBe(400)
    const r = await post(trocar, corpo, auth)
    expect(r.status).toBe(429)
    // Nem a senha certa passa enquanto o limite vale.
    const certa = await post(
      trocar,
      { senhaAtual: SENHA_CADASTRO, senha: 'nova#123', confirmacao: 'nova#123' },
      auth,
    )
    expect(certa.status).toBe(429)
  })
})
