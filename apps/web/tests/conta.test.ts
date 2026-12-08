import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as obter, PATCH as atualizar } from '@/app/api/v1/conta/route'
import { auditoriaDe, cadastrar, chamar, limpar, membroDe, sql, type Usuario } from './apoio'

// GET/PATCH /conta (Configurações, E10 passo 7).
let dono: Usuario
let membro: Usuario
let outra: Usuario

beforeAll(async () => {
  dono = await cadastrar('dona-conta')
  membro = await membroDe(dono, 'membro-conta')
  outra = await cadastrar('outra-conta')
})
afterAll(limpar)

describe('GET /conta', () => {
  it('devolve a própria conta para qualquer papel', async () => {
    const r = await chamar(obter, { token: membro.token })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ id: dono.contaId, plano: expect.any(String) })
    expect(Object.keys(r.body).sort()).toEqual(
      ['criadoEm', 'fusoHorario', 'id', 'nome', 'plano', 'slug'].sort(),
    )
    const o = await chamar(obter, { token: outra.token })
    expect(o.body.id).toBe(outra.contaId)
  })

  it('sem sessão: 401', async () => {
    expect((await chamar(obter)).status).toBe(401)
  })
})

describe('PATCH /conta', () => {
  it('dono altera nome e fuso, com auditoria', async () => {
    const r = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      body: { nome: 'Escritório Novo', fusoHorario: 'America/Manaus' },
    })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ nome: 'Escritório Novo', fusoHorario: 'America/Manaus' })
    const aud = await auditoriaDe(dono.contaId)
    expect(aud.filter((a) => a.entidade === 'conta').map((a) => a.campo)).toEqual(
      expect.arrayContaining(['nome', 'fuso_horario']),
    )
    expect(aud.every((a) => a.usuario_id === dono.id)).toBe(true)
  })

  it('membro: 403 e nada muda', async () => {
    const r = await chamar(atualizar, {
      token: membro.token,
      method: 'PATCH',
      body: { nome: 'Tentativa' },
    })
    expect(r.status).toBe(403)
    const [c] = await sql<{ nome: string }[]>`select nome from conta where id = ${dono.contaId}`
    expect(c!.nome).toBe('Escritório Novo')
  })

  it('fuso inválido, corpo vazio ou campo extra: 400', async () => {
    for (const body of [
      { fusoHorario: 'Lugar/Nenhum' },
      {},
      { slug: 'x' },
      { contaId: outra.contaId },
    ]) {
      const r = await chamar(atualizar, { token: dono.token, method: 'PATCH', body })
      expect(r.status, JSON.stringify(body)).toBe(400)
    }
  })

  it('dono não alcança outra conta', async () => {
    await chamar(atualizar, { token: dono.token, method: 'PATCH', body: { nome: 'Só a minha' } })
    const [c] = await sql<{ nome: string }[]>`select nome from conta where id = ${outra.contaId}`
    expect(c!.nome).not.toBe('Só a minha')
  })
})
