import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as criarContato } from '@/app/api/v1/contatos/route'
import { POST as criarNegocio } from '@/app/api/v1/negocios/route'
import { PATCH as atualizarAdvogado } from '@/app/api/v1/processos/advogados/[id]/route'
import {
  GET as listarAdvogados,
  POST as criarAdvogado,
} from '@/app/api/v1/processos/advogados/route'
import { GET as contagem } from '@/app/api/v1/publicacoes/contagem/route'
import { POST as marcarLidas } from '@/app/api/v1/publicacoes/lidas/route'
import { PATCH as atualizarPub } from '@/app/api/v1/publicacoes/[id]/route'
import { POST as vincular } from '@/app/api/v1/publicacoes/[id]/vincular/route'
import { GET as listarPub } from '@/app/api/v1/publicacoes/route'
import { clienteServico } from '@/lib/api/supabase-servico'
import { sincronizarDjen } from '@/lib/processos/sincronizar'
import { cadastrar, chamar, limpar, membroDe, sql, type Usuario } from './apoio'

// Publicações do DJEN (E13): cadastro do advogado, busca pelo agendador (DJEN falso), caixa
// de entrada, marcar como lida e vincular ao atendimento.

let dono: Usuario
let membro: Usuario
let outro: Usuario
let advogadoId: string
let negocioId: string
const db = clienteServico()
const silencioso = { info: () => {}, error: () => {} }
const PROC = '00012345620268040001'

function item(n: number, extra: Record<string, unknown> = {}) {
  return {
    id: n,
    data_disponibilizacao: '2026-12-22',
    siglaTribunal: 'TJAM',
    tipoComunicacao: 'Intimação',
    nomeOrgao: '1ª Vara de Exemplo',
    texto: `<p>Publicação de teste ${n}</p>`,
    numero_processo: PROC,
    meio: 'D',
    tipoDocumento: 'Despacho',
    nomeClasse: 'Procedimento Comum',
    ativo: true,
    hash: `h${n}`,
    ...extra,
  }
}

/** DJEN falso: só responde para a OAB do teste. */
function djen(itens: unknown[]): typeof fetch {
  return (async (url: string | URL | Request) => {
    const u = new URL(String(url))
    const nosso = u.searchParams.get('numeroOab') === '10728'
    return new Response(
      JSON.stringify({ count: nosso ? itens.length : 0, items: nosso ? itens : [] }),
      {
        status: 200,
      },
    )
  }) as typeof fetch
}

beforeAll(async () => {
  dono = await cadastrar('dono-pub')
  membro = await membroDe(dono, 'membro-pub')
  outro = await cadastrar('outro-pub')
  await sql`
    insert into usuario (id, conta_id, nome, email, papel)
    values (${randomUUID()}, ${dono.contaId}, 'Bot', ${`bot-pub-${randomUUID().slice(0, 6)}@sistema.local`}, 'membro')
  `
  const contato = await chamar(criarContato, { token: dono.token, body: { nome: 'Cliente Pub' } })
  negocioId = (
    await chamar(criarNegocio, { token: dono.token, body: { contatoId: contato.body.id } })
  ).body.id
})
afterAll(limpar)

describe('advogados monitorados', () => {
  it('membro não cadastra; admin cadastra com OAB e UF limpas', async () => {
    const r1 = await chamar(criarAdvogado, {
      token: membro.token,
      body: { nome: 'Dr. Teste', oab: '10728', uf: 'AM' },
    })
    expect(r1.status).toBe(403)
    const r2 = await chamar(criarAdvogado, {
      token: dono.token,
      body: { nome: 'Dr. Teste', oab: '10.728', uf: 'am' },
    })
    expect(r2.status).toBe(201)
    expect(r2.body).toMatchObject({ oab: '10728', uf: 'AM', ativo: true })
    advogadoId = r2.body.id
    const lista = await chamar(listarAdvogados, { token: membro.token })
    expect(lista.body.data).toHaveLength(1)
  })

  it('OAB com letra é 400', async () => {
    const r = await chamar(criarAdvogado, {
      token: dono.token,
      body: { nome: 'X', oab: 'ABC', uf: 'AM' },
    })
    expect(r.status).toBe(400)
  })
})

describe('busca pelo agendador', () => {
  it('primeira busca importa o histórico; a seguinte avisa só as novas', async () => {
    await sincronizarDjen(db, { buscar: djen([item(1), item(2)]), log: silencioso })
    let c = await chamar(contagem, { token: dono.token })
    expect(c.body).toEqual({ novas: 2 })
    const [t0] = await sql<{ n: number }[]>`
      select count(*)::int as n from atividade where conta_id = ${dono.contaId} and titulo like 'Ler %'
    `
    expect(t0!.n).toBe(0)

    // Pede "Buscar agora" (senão o agendador só volta em 6 h).
    const r = await chamar(atualizarAdvogado, {
      token: dono.token,
      method: 'PATCH',
      params: { id: advogadoId },
      body: { sincronizarAgora: true },
    })
    expect(r.status).toBe(200)
    await sincronizarDjen(db, { buscar: djen([item(1), item(2), item(3)]), log: silencioso })
    c = await chamar(contagem, { token: dono.token })
    expect(c.body).toEqual({ novas: 3 })
    const tarefas = await sql<{ titulo: string }[]>`
      select titulo from atividade where conta_id = ${dono.contaId} and titulo like 'Ler %'
    `
    expect(tarefas.map((t) => t.titulo)).toEqual(['Ler 1 publicação nova'])
  })

  it('outra conta não vê as publicações', async () => {
    const r = await chamar(listarPub, { token: outro.token })
    expect(r.body.data).toEqual([])
    expect((await chamar(contagem, { token: outro.token })).body).toEqual({ novas: 0 })
  })
})

describe('caixa de entrada', () => {
  it('lista as novas com o texto limpo e filtra por número do processo', async () => {
    const r = await chamar(listarPub, { token: membro.token, query: { lida: false } })
    expect(r.status).toBe(200)
    expect(r.body.meta.total).toBe(3)
    expect(r.body.data[0]).toMatchObject({
      fontes: ['djen'],
      tribunal: 'TJAM',
      numeroProcesso: PROC,
      lidaEm: null,
      processo: null,
      advogado: { nome: 'Dr. Teste' },
    })
    expect(r.body.data[0].texto).toMatch(/^Publicação de teste \d$/)
    const busca = await chamar(listarPub, { token: membro.token, query: { q: '0001234-56' } })
    expect(busca.body.meta.total).toBe(3)
  })

  it('marca como lida e desfaz; marca várias de uma vez', async () => {
    const lista = (await chamar(listarPub, { token: membro.token, query: { lida: false } })).body
      .data as { id: string }[]
    const r = await chamar(atualizarPub, {
      token: membro.token,
      method: 'PATCH',
      params: { id: lista[0]!.id },
      body: { lida: true },
    })
    expect(r.body.lidaEm).not.toBeNull()
    expect(r.body.lidaPorUsuario).toMatchObject({ id: membro.id })
    const d = await chamar(atualizarPub, {
      token: membro.token,
      method: 'PATCH',
      params: { id: lista[0]!.id },
      body: { lida: false },
    })
    expect(d.body.lidaEm).toBeNull()
    const v = await chamar(marcarLidas, {
      token: membro.token,
      body: { ids: lista.slice(0, 2).map((p) => p.id) },
    })
    expect(v.body).toEqual({ marcadas: 2 })
    expect((await chamar(contagem, { token: dono.token })).body).toEqual({ novas: 1 })
  })

  it('outra conta não marca nem vincula (404)', async () => {
    const lista = (await chamar(listarPub, { token: dono.token })).body.data as { id: string }[]
    const r = await chamar(atualizarPub, {
      token: outro.token,
      method: 'PATCH',
      params: { id: lista[0]!.id },
      body: { lida: true },
    })
    expect(r.status).toBe(404)
    const v = await chamar(vincular, {
      token: outro.token,
      params: { id: lista[0]!.id },
      body: { negocioId },
    })
    expect(v.status).toBe(404)
  })

  it('vincular cria o processo e liga todas as publicações do mesmo número', async () => {
    const lista = (await chamar(listarPub, { token: membro.token })).body.data as { id: string }[]
    const r = await chamar(vincular, {
      token: membro.token,
      params: { id: lista[0]!.id },
      body: { negocioId },
    })
    expect(r.status).toBe(200)
    expect(r.body.processo).toMatchObject({
      numero: PROC,
      negocio: { id: negocioId, contato: { nome: 'Cliente Pub' } },
    })
    const sem = await chamar(listarPub, { token: membro.token, query: { semProcesso: true } })
    expect(sem.body.meta.total).toBe(0)
    const [p] = await sql<{ n: number }[]>`
      select count(*)::int as n from processo where conta_id = ${dono.contaId}
    `
    expect(p!.n).toBe(1)
  })

  it('publicação nova de um processo já vinculado já chega ligada', async () => {
    await chamar(atualizarAdvogado, {
      token: dono.token,
      method: 'PATCH',
      params: { id: advogadoId },
      body: { sincronizarAgora: true },
    })
    await sincronizarDjen(db, { buscar: djen([item(4)]), log: silencioso })
    const r = await chamar(listarPub, { token: membro.token, query: { lida: false } })
    const nova = (r.body.data as { texto: string; processo: unknown }[]).find((p) =>
      p.texto.endsWith('4'),
    )
    expect(nova?.processo).toMatchObject({ numero: PROC })
  })

  it('o usuário não muda o texto da publicação nem pelo banco', async () => {
    const lista = (await chamar(listarPub, { token: dono.token })).body.data as { id: string }[]
    const r = await chamar(atualizarPub, {
      token: dono.token,
      method: 'PATCH',
      params: { id: lista[0]!.id },
      body: { lida: true, texto: 'x' },
    })
    expect(r.status).toBe(400)
  })
})

describe('erro na busca', () => {
  it('fica registrado no advogado e não para o agendador', async () => {
    await chamar(atualizarAdvogado, {
      token: dono.token,
      method: 'PATCH',
      params: { id: advogadoId },
      body: { sincronizarAgora: true },
    })
    const falha = (async () => new Response('{}', { status: 503 })) as unknown as typeof fetch
    await sincronizarDjen(db, { buscar: falha, log: silencioso })
    const lista = await chamar(listarAdvogados, { token: dono.token })
    expect(lista.body.data[0]).toMatchObject({
      ultimoErro: 'DJEN respondeu 503',
      sincronizarAgora: false,
    })
  })
})
