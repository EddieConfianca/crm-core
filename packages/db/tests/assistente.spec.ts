import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { conectar, criarFixture, removerFixture, type Fixture, type Tx } from './helpers'

// Assistente (supabase/migrations/*_assistente_regras.sql): origem na auditoria e tarefa de dia
// inteiro.
const sql = conectar()
let f: Fixture

beforeAll(async () => {
  f = await criarFixture(sql)
})

afterAll(async () => {
  if (f) await removerFixture(sql, f)
  await sql.end()
})

class Rollback extends Error {}

async function comoDono<T>(headers: Record<string, string> | null, fn: (tx: Tx) => Promise<T>) {
  let r: T | undefined
  try {
    await sql.begin(async (tx) => {
      await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: f.donoA, role: 'authenticated' })}, true)`
      if (headers) await tx`select set_config('request.headers', ${JSON.stringify(headers)}, true)`
      await tx.unsafe('set local role authenticated')
      r = await fn(tx)
      throw new Rollback()
    })
  } catch (e) {
    if (!(e instanceof Rollback)) throw e
  }
  return r as T
}

async function criarTarefa(tx: Tx, extra: Record<string, unknown> = {}) {
  const [a] = await tx<{ id: string; data_vencimento: Date }[]>`
    insert into atividade ${tx({ conta_id: f.contaA, tipo: 'tarefa', titulo: 'Reabordar', criado_por: f.donoA, ...extra })}
    returning id, data_vencimento
  `
  return a!
}

describe('auditoria com origem', () => {
  it('header x-crm-origem: assistente vira origem na auditoria', async () => {
    const origem = await comoDono({ 'x-crm-origem': 'assistente' }, async (tx) => {
      const a = await criarTarefa(tx)
      const [l] = await tx<{ origem: string | null }[]>`
        select origem from registro_auditoria where entidade_id = ${a.id} and acao = 'criar'
      `
      return l!.origem
    })
    expect(origem).toBe('assistente')
  })

  it('sem header, ou com outro valor, a origem fica vazia', async () => {
    for (const h of [null, { 'x-crm-origem': 'hacker' }]) {
      const origem = await comoDono(h, async (tx) => {
        const a = await criarTarefa(tx)
        const [l] = await tx<{ origem: string | null }[]>`
          select origem from registro_auditoria where entidade_id = ${a.id} and acao = 'criar'
        `
        return l!.origem
      })
      expect(origem).toBeNull()
    }
  })
})

describe('tarefa de dia inteiro', () => {
  it('vence às 23:59 do dia no fuso da conta', async () => {
    const r = await comoDono(null, async (tx) => {
      await tx.unsafe('reset role')
      await tx`update conta set fuso_horario = 'America/Manaus' where id = ${f.contaA}`
      await tx.unsafe('set local role authenticated')
      // Meio-dia em Manaus (16:00 UTC) de 03/01/2027.
      const a = await criarTarefa(tx, {
        data_vencimento: '2027-01-03T16:00:00Z',
        dia_inteiro: true,
      })
      const b = await criarTarefa(tx, { data_vencimento: '2027-01-03T16:00:00Z' })
      return { a: a.data_vencimento.toISOString(), b: b.data_vencimento.toISOString() }
    })
    // 23:59 em Manaus (UTC-4) = 03:59 UTC do dia 04.
    expect(r.a).toBe('2027-01-04T03:59:00.000Z')
    expect(r.b).toBe('2027-01-03T16:00:00.000Z')
  })
})
