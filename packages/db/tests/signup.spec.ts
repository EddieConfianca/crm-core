import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, it } from 'vitest'
import { conectar, criarUsuarioAuth } from './helpers'

const sql = conectar()
const criados: string[] = []

async function signup(email: string, meta: { nome?: string; nome_empresa?: string } = {}) {
  const id = await criarUsuarioAuth(sql, email, meta)
  criados.push(id)
  const [usuario] = await sql<{ conta_id: string; nome: string; email: string; papel: string }[]>`
    select conta_id, nome, email, papel::text from usuario where id = ${id}
  `
  return { id, usuario: usuario! }
}

afterAll(async () => {
  if (criados.length) {
    await sql`delete from conta where id in (select conta_id from usuario where id in ${sql(criados)})`
    await sql`delete from auth.users where id in ${sql(criados)}`
  }
  await sql.end()
})

describe('trigger de signup', () => {
  const s = randomUUID().slice(0, 8)

  it('cria conta free, usuário dono, pipeline padrão com 6 etapas e captura', async () => {
    const { usuario } = await signup(`ana-${s}@teste.local`, {
      nome: 'Ana',
      nome_empresa: `Escritório ${s}`,
    })

    expect(usuario).toMatchObject({ nome: 'Ana', email: `ana-${s}@teste.local`, papel: 'dono' })

    const [conta] = await sql<{ nome: string; slug: string; plano: string }[]>`
      select nome, slug, plano::text from conta where id = ${usuario.conta_id}
    `
    expect(conta).toEqual({ nome: `Escritório ${s}`, slug: `escritorio-${s}`, plano: 'free' })

    const pipelines = await sql<{ id: string; nome: string; padrao: boolean }[]>`
      select id, nome, padrao from pipeline where conta_id = ${usuario.conta_id}
    `
    expect(pipelines).toHaveLength(1)
    expect(pipelines[0]).toMatchObject({ nome: 'Funil de Vendas', padrao: true })

    const etapas = await sql<{ id: string; nome: string; tipo: string }[]>`
      select id, nome, tipo::text from etapa where pipeline_id = ${pipelines[0]!.id} order by ordem
    `
    expect(etapas.map((e) => [e.nome, e.tipo])).toEqual([
      ['Novo', 'aberta'],
      ['Contato feito', 'aberta'],
      ['Proposta', 'aberta'],
      ['Negociação', 'aberta'],
      ['Ganho', 'ganha'],
      ['Perdido', 'perdida'],
    ])

    const [captura] = await sql<{ pipeline_id: string; etapa_id: string; ativo: boolean }[]>`
      select pipeline_id, etapa_id, ativo from configuracao_captura where conta_id = ${usuario.conta_id}
    `
    expect(captura).toEqual({ pipeline_id: pipelines[0]!.id, etapa_id: etapas[0]!.id, ativo: true })
  })

  it('sem metadata usa a parte local do email para conta e nome', async () => {
    const { usuario } = await signup(`bruno-${s}@teste.local`)
    expect(usuario.nome).toBe(`bruno-${s}`)
    const [conta] = await sql<{ nome: string; slug: string }[]>`
      select nome, slug from conta where id = ${usuario.conta_id}
    `
    expect(conta).toEqual({ nome: `bruno-${s}`, slug: `bruno-${s}` })
  })

  it('slug repetido ganha sufixo sobre a base (x, x-1, x-2)', async () => {
    const nome = `Mesmo Nome ${s}`
    const slugs: string[] = []
    for (const i of [1, 2, 3]) {
      const { usuario } = await signup(`dup${i}-${s}@teste.local`, { nome_empresa: nome })
      const [conta] = await sql<
        { slug: string }[]
      >`select slug from conta where id = ${usuario.conta_id}`
      slugs.push(conta!.slug)
    }
    const base = `mesmo-nome-${s}`
    expect(slugs).toEqual([base, `${base}-1`, `${base}-2`])
  })

  it('nome de empresa só com símbolos vira slug "conta"', async () => {
    const { usuario } = await signup(`simbolos-${s}@teste.local`, { nome_empresa: '!!!' })
    const [conta] = await sql<
      { slug: string }[]
    >`select slug from conta where id = ${usuario.conta_id}`
    expect(conta!.slug).toMatch(/^conta(-\d+)?$/)
  })

  it('usuários autenticados não chamam a função de signup direto', async () => {
    const [l] = await sql<{ pode: boolean }[]>`
      select has_function_privilege('authenticated', 'public.on_auth_user_created()', 'execute') as pode
    `
    expect(l!.pode).toBe(false)
  })
})
