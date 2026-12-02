import { randomUUID } from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { conectar } from './helpers'

// Ponta a ponta pela API (Auth + PostgREST), como o app vai usar: signup real, JWT real e grants.
// Padrões = Supabase local (chave anon de demonstração, pública). No CI vêm de `supabase status`.
const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321'
const anonKey =
  process.env.SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0'

const sql = conectar()
const s = randomUUID().slice(0, 8)
const ids: string[] = []

async function cadastrar(nome: string) {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.signUp({
    email: `${nome}-${s}@teste.local`,
    password: 'senha123456',
    options: { data: { nome, nome_empresa: `API ${nome} ${s}` } },
  })
  if (error) throw error
  expect(data.session, 'signup sem confirmação de email deve devolver sessão').not.toBeNull()
  ids.push(data.user!.id)
  const { data: usuario, error: e2 } = await client.from('usuario').select('conta_id').single()
  if (e2) throw e2
  return { client, contaId: usuario.conta_id as string }
}

let a: { client: SupabaseClient; contaId: string }
let b: { client: SupabaseClient; contaId: string }
let contatoA: string

beforeAll(async () => {
  a = await cadastrar('a')
  b = await cadastrar('b')
  const { data, error } = await a.client
    .from('contato')
    .insert({ conta_id: a.contaId, nome: 'Contato da A' })
    .select('id')
    .single()
  if (error) throw error
  contatoA = data.id
})

afterAll(async () => {
  if (ids.length) {
    await sql`delete from conta where id in (select conta_id from usuario where id in ${sql(ids)})`
    await sql`delete from auth.users where id in ${sql(ids)}`
  }
  await sql.end()
})

describe('RLS pela API', () => {
  it('A vê seus contatos', async () => {
    const { data } = await a.client.from('contato').select('nome')
    expect(data).toEqual([{ nome: 'Contato da A' }])
  })

  it('B não vê contatos de A', async () => {
    const { data } = await b.client.from('contato').select()
    expect(data).toEqual([])
  })

  it('B não insere contato na conta de A', async () => {
    const { error } = await b.client
      .from('contato')
      .insert({ conta_id: a.contaId, nome: 'Invasão' })
    expect(error?.code).toBe('42501')
  })

  it('B não atualiza nem apaga contato de A', async () => {
    const upd = await b.client
      .from('contato')
      .update({ nome: 'Hackeado' })
      .eq('id', contatoA)
      .select()
    expect(upd.data).toEqual([])
    await b.client.from('contato').delete().eq('id', contatoA)
    const { data } = await a.client.from('contato').select('nome').eq('id', contatoA).single()
    expect(data).toEqual({ nome: 'Contato da A' })
  })

  it('B não vê conta nem usuários de A', async () => {
    expect((await b.client.from('conta').select().eq('id', a.contaId)).data).toEqual([])
    expect((await b.client.from('usuario').select().eq('conta_id', a.contaId)).data).toEqual([])
  })

  it('A não altera papel de usuários de B', async () => {
    const { data } = await a.client
      .from('usuario')
      .update({ papel: 'membro' })
      .eq('conta_id', b.contaId)
      .select()
    expect(data).toEqual([])
  })

  it('anônimo não lê nada', async () => {
    const anon = createClient(url, anonKey, { auth: { persistSession: false } })
    expect((await anon.from('contato').select()).data).toEqual([])
    expect((await anon.from('conta').select()).data).toEqual([])
  })
})
