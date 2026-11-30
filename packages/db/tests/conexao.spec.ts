import postgres from 'postgres'
import { afterAll, describe, expect, it } from 'vitest'

const url = process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
const sql = postgres(url, { max: 1 })

afterAll(async () => {
  await sql.end()
})

describe('banco local', () => {
  it('conecta no Postgres do Supabase', async () => {
    const [linha] = await sql<{ ok: number }[]>`select 1 as ok`
    expect(linha?.ok).toBe(1)
  })

  it('tem o schema auth do Supabase', async () => {
    const [linha] = await sql<{ existe: boolean }[]>`
      select exists (select 1 from information_schema.schemata where schema_name = 'auth') as existe
    `
    expect(linha?.existe).toBe(true)
  })
})
