import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as listar } from '@/app/api/v1/membros/route'
import { POST as criarNota } from '@/app/api/v1/notas/route'
import { cadastrar, chamar, limpar, membroDe, sql, type Usuario } from './apoio'

// GET /membros (só leitura, sob RLS) e autor embutido nas notas.
let dono: Usuario
let membro: Usuario
let outra: Usuario
const botId = randomUUID()

beforeAll(async () => {
  dono = await cadastrar('dona-membros')
  membro = await membroDe(dono, 'membro-membros')
  outra = await cadastrar('outra-membros')
  // Usuário de sistema como o do seed da conta mestre (sem login: sem auth.users).
  await sql`
    insert into usuario (id, conta_id, nome, email, papel)
    values (${botId}, ${dono.contaId}, 'Bot', ${'bot@sistema.teste-' + botId.slice(0, 8) + '.local'}, 'membro')
  `
})
afterAll(async () => {
  await sql`delete from usuario where id = ${botId}`
  await limpar()
})

describe('GET /membros', () => {
  it('lista só a própria conta: dono primeiro, sistema por último', async () => {
    const r = await chamar(listar, { token: membro.token })
    expect(r.status).toBe(200)
    const ids = r.body.data.map((m: { id: string }) => m.id)
    expect(ids).toEqual([dono.id, membro.id, botId])
    expect(r.body.data[0]).toMatchObject({ papel: 'dono', ativo: true, sistema: false })
    expect(r.body.data[2]).toMatchObject({ nome: 'Bot', sistema: true })
    expect(Object.keys(r.body.data[0]).sort()).toEqual(
      ['ativo', 'criadoEm', 'email', 'id', 'nome', 'papel', 'sistema'].sort(),
    )
  })

  it('outra conta não vê ninguém daqui', async () => {
    const r = await chamar(listar, { token: outra.token })
    expect(r.body.data.map((m: { id: string }) => m.id)).toEqual([outra.id])
  })

  it('sem sessão: 401', async () => {
    expect((await chamar(listar)).status).toBe(401)
  })
})

describe('notas com autor', () => {
  it('devolve autor { id, nome }', async () => {
    const [c] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome) values (${dono.contaId}, 'Cliente') returning id
    `
    const n = await chamar(criarNota, {
      token: membro.token,
      body: { conteudo: 'Oi', contatoId: c!.id },
    })
    expect(n.status).toBe(201)
    expect(n.body.autor).toEqual({ id: membro.id, nome: 'membro-membros' })
  })
})
