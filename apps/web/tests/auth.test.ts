import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as me } from '@/app/api/v1/auth/me/route'
import { GET as listarContatos, POST as criarContato } from '@/app/api/v1/contatos/route'
import { cadastrar, chamar, limpar, membroDe, type Usuario } from './apoio'

let dono: Usuario
let membro: Usuario

beforeAll(async () => {
  dono = await cadastrar('dono')
  membro = await membroDe(dono, 'membro')
})
afterAll(limpar)

describe('GET /auth/me', () => {
  it('devolve usuário, conta e permissões do dono', async () => {
    const r = await chamar(me, { token: dono.token })
    expect(r.status).toBe(200)
    expect(r.body.usuario).toMatchObject({ id: dono.id, nome: 'dono', papel: 'dono' })
    expect(r.body.conta).toMatchObject({
      id: dono.contaId,
      plano: 'free',
      fusoHorario: 'America/Sao_Paulo',
    })
    expect(r.body.permissoes).toEqual({
      podeImportar: true,
      podeExportar: true,
      podeConvidar: true,
      podeAutomatizar: true,
      podeVerAuditoria: true,
    })
  })

  it('membro não importa, não exporta, não convida', async () => {
    const r = await chamar(me, { token: membro.token })
    expect(r.body.usuario.papel).toBe('membro')
    expect(Object.values(r.body.permissoes)).toEqual([false, false, false, false, false])
  })
})

describe('autenticação e formato de erro', () => {
  it('sem token: 401 NAO_AUTENTICADO no formato único', async () => {
    const r = await chamar(listarContatos)
    expect(r.status).toBe(401)
    expect(r.body).toEqual({
      error: { code: 'NAO_AUTENTICADO', message: expect.any(String), details: [] },
    })
  })

  it('token inválido: 401', async () => {
    const r = await chamar(me, { token: 'invalido.jwt.token' })
    expect(r.status).toBe(401)
    expect(r.body.error.code).toBe('NAO_AUTENTICADO')
  })

  it('JSON malformado: 400 VALIDACAO', async () => {
    const r = await chamar(criarContato, { token: dono.token, rawBody: '{nome:' })
    expect(r.status).toBe(400)
    expect(r.body.error.code).toBe('VALIDACAO')
  })

  it('erro de validação lista os campos em details', async () => {
    const r = await chamar(criarContato, { token: dono.token, body: { email: 'x' } })
    expect(r.status).toBe(400)
    expect(r.body.error.code).toBe('VALIDACAO')
    const campos = r.body.error.details.map((d: { field: string }) => d.field)
    expect(campos).toEqual(expect.arrayContaining(['nome', 'email']))
  })

  it('campo desconhecido é rejeitado', async () => {
    const r = await chamar(criarContato, {
      token: dono.token,
      body: { nome: 'X', contaId: dono.contaId },
    })
    expect(r.status).toBe(400)
  })

  it('usuário desativado: 403', async () => {
    const u = await membroDe(dono, 'inativo')
    const { sql } = await import('./apoio')
    await sql`update usuario set ativo = false where id = ${u.id}`
    const r = await chamar(me, { token: u.token })
    expect(r.status).toBe(403)
    expect(r.body.error.code).toBe('SEM_PERMISSAO')
  })
})
