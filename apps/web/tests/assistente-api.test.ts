import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as criarAtividade } from '@/app/api/v1/atividades/route'
import { POST as criarContato } from '@/app/api/v1/contatos/route'
import { cadastrar, chamar, limpar, sql, type Usuario } from './apoio'

// Assistente (E21): a origem "assistente" chega à auditoria pelo header, e a tarefa pode ser de
// dia inteiro.

let u: Usuario
let contatoId: string

beforeAll(async () => {
  u = await cadastrar('dono-assist')
  contatoId = (await chamar(criarContato, { token: u.token, body: { nome: 'Cliente Assist' } }))
    .body.id
})
afterAll(limpar)

async function origemDe(id: string) {
  const [l] = await sql<{ origem: string | null }[]>`
    select origem from registro_auditoria where entidade_id = ${id} and acao = 'criar'
  `
  return l?.origem ?? null
}

describe('origem na auditoria', () => {
  it('com x-crm-origem: assistente, a auditoria marca "assistente"', async () => {
    const r = await chamar(criarAtividade, {
      token: u.token,
      headers: { 'x-crm-origem': 'assistente' },
      body: { tipo: 'tarefa', titulo: 'Reabordar', contatoId },
    })
    expect(r.status).toBe(201)
    expect(await origemDe(r.body.id)).toBe('assistente')
  })

  it('sem o header ou com outro valor, fica vazia', async () => {
    const a = await chamar(criarAtividade, {
      token: u.token,
      body: { tipo: 'tarefa', titulo: 'A', contatoId },
    })
    const b = await chamar(criarAtividade, {
      token: u.token,
      headers: { 'x-crm-origem': 'outro' },
      body: { tipo: 'tarefa', titulo: 'B', contatoId },
    })
    expect(await origemDe(a.body.id)).toBeNull()
    expect(await origemDe(b.body.id)).toBeNull()
  })
})

describe('tarefa de dia inteiro', () => {
  it('guarda diaInteiro e vence no fim do dia', async () => {
    const r = await chamar(criarAtividade, {
      token: u.token,
      body: {
        tipo: 'tarefa',
        titulo: 'Reabordar',
        contatoId,
        dataVencimento: '2027-01-03T16:00:00.000Z',
        diaInteiro: true,
      },
    })
    expect(r.status).toBe(201)
    expect(r.body.diaInteiro).toBe(true)
    // Fuso padrão da conta: 23:59 do dia 03 nesse fuso, depois do meio-dia UTC.
    expect(r.body.dataVencimento > '2027-01-03T23:00:00').toBe(true)
  })
})
