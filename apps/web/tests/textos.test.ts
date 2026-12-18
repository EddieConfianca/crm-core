import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as assumir } from '@/app/api/v1/atendimento/conversas/[id]/assumir/route'
import { GET as obterModo, PUT as definirModo } from '@/app/api/v1/atendimento/modo/route'
import {
  DELETE as apagarTexto,
  PATCH as editarTexto,
} from '@/app/api/v1/atendimento/textos/[id]/route'
import { GET as listarTextos, POST as criarTexto } from '@/app/api/v1/atendimento/textos/route'
import { preencherTexto } from '@/lib/atendimento/textos'
import { cadastrar, chamar, limpar, membroDe, sql, type Usuario } from './apoio'

// Textos padrão e modo Autônomo/Manual (18/12).
let dono: Usuario
let membro: Usuario
let outroMembro: Usuario

async function novaConversa(u: Usuario, nome: string, numero: string) {
  const [c] = await sql<{ id: string }[]>`
    insert into contato (conta_id, nome, origem) values (${u.contaId}, ${nome}, 'whatsapp') returning id
  `
  const [cv] = await sql<{ id: string }[]>`
    insert into conversa (conta_id, contato_id, numero_whatsapp, instancia, status)
    values (${u.contaId}, ${c!.id}, ${numero}, 'teste', 'humano') returning id
  `
  return cv!.id
}

beforeAll(async () => {
  dono = await cadastrar('dona-textos')
  membro = await membroDe(dono, 'membro-textos')
  outroMembro = await membroDe(dono, 'outro-textos')
  await sql`
    insert into conta_modulo (conta_id, modulo) values (${dono.contaId}, 'atendimento')
    on conflict (conta_id, modulo) do update set ativo = true
  `
  await sql`update usuario set nome = 'Ana Paula Lima' where id = ${membro.id}`
})
afterAll(limpar)

describe('preencherTexto', () => {
  it('troca os marcadores e limpa espaço sobrando', () => {
    expect(
      preencherTexto('Oi, {primeiro_nome}! Aqui é {meu_nome}, do {escritorio}.', {
        nome: 'Maria Souza',
        meuNome: 'Ana Paula Lima',
        escritorio: 'Colares',
      }),
    ).toBe('Oi, Maria! Aqui é Ana, do Colares.')
    expect(
      preencherTexto('Oi {primeiro_nome}, tudo bem?', { nome: '', meuNome: '', escritorio: '' }),
    ).toBe('Oi, tudo bem?')
  })
})

describe('textos padrão', () => {
  it('cada um vê os da equipe e os seus; só admin cria da equipe', async () => {
    const meu = await chamar(criarTexto, {
      token: membro.token,
      body: { titulo: 'Pedir documentos', texto: 'Me manda o RG, {primeiro_nome}?' },
    })
    expect(meu.status).toBe(201)
    expect(meu.body).toMatchObject({ daEquipe: false, saudacao: false })

    const equipeDoMembro = await chamar(criarTexto, {
      token: membro.token,
      body: { titulo: 'X', texto: 'Y', daEquipe: true },
    })
    expect(equipeDoMembro.status).toBe(403)

    const daEquipe = await chamar(criarTexto, {
      token: dono.token,
      body: { titulo: 'Horário', texto: 'Atendemos de 8h às 17h.', daEquipe: true },
    })
    expect(daEquipe.status).toBe(201)

    const doOutro = await chamar(listarTextos, { token: outroMembro.token })
    expect(doOutro.body.data.map((t: { titulo: string }) => t.titulo)).toEqual(['Horário'])

    // Texto da equipe: membro não muda nem apaga.
    const muda = await chamar(editarTexto, {
      token: membro.token,
      method: 'PATCH',
      params: { id: daEquipe.body.id },
      body: { texto: 'outro' },
    })
    expect(muda.status).toBe(403)
    const apaga = await chamar(apagarTexto, {
      token: outroMembro.token,
      method: 'DELETE',
      params: { id: meu.body.id },
    })
    expect(apaga.status).toBe(404)
  })

  it('uma saudação por pessoa: marcar outra desmarca a anterior; saudação da equipe não vale', async () => {
    const a = await chamar(criarTexto, {
      token: membro.token,
      body: { titulo: 'Saudação 1', texto: 'Oi {primeiro_nome}', saudacao: true },
    })
    const b = await chamar(criarTexto, {
      token: membro.token,
      body: {
        titulo: 'Saudação',
        texto: 'Oi, {primeiro_nome}! Aqui é {meu_nome}, vou seguir seu atendimento.',
        saudacao: true,
      },
    })
    expect(b.status).toBe(201)
    const lista = await chamar(listarTextos, { token: membro.token })
    const saudacoes = lista.body.data.filter((t: { saudacao: boolean }) => t.saudacao)
    expect(saudacoes.map((t: { id: string }) => t.id)).toEqual([b.body.id])
    expect(a.status).toBe(201)

    const daEquipe = await chamar(criarTexto, {
      token: dono.token,
      body: { titulo: 'S', texto: 'S', saudacao: true, daEquipe: true },
    })
    expect(daEquipe.status).toBe(400)
  })
})

describe('modo e saudação ao assumir', () => {
  it('padrão manual: ao assumir, a saudação volta preenchida para o campo', async () => {
    expect((await chamar(obterModo, { token: membro.token })).body).toEqual({ modo: 'manual' })
    const conversa = await novaConversa(dono, 'Maria Souza', '5596991117001')
    const r = await chamar(assumir, { token: membro.token, params: { id: conversa } })
    expect(r.status).toBe(200)
    expect(r.body.saudacao).toEqual({
      modo: 'manual',
      texto: 'Oi, Maria! Aqui é Ana, vou seguir seu atendimento.',
      enviada: false,
    })
  })

  it('autônomo: tenta enviar na hora; sem envio possível, avisa e devolve o texto', async () => {
    const m = await chamar(definirModo, {
      token: membro.token,
      method: 'PUT',
      body: { modo: 'autonomo' },
    })
    expect(m.body).toEqual({ modo: 'autonomo' })
    const conversa = await novaConversa(dono, 'João Lima', '5596991117002')
    const r = await chamar(assumir, { token: membro.token, params: { id: conversa } })
    expect(r.status).toBe(200)
    expect(r.body.saudacao.modo).toBe('autonomo')
    expect(r.body.saudacao.texto).toContain('Oi, João!')
    // Nos testes a Evolution não está configurada: o CRM não esconde a falha.
    if (!r.body.saudacao.enviada) expect(r.body.saudacao.erro).toBeTruthy()
  })

  it('sem saudação: assume como antes', async () => {
    const conversa = await novaConversa(dono, 'Pedro', '5596991117003')
    const r = await chamar(assumir, { token: outroMembro.token, params: { id: conversa } })
    expect(r.status).toBe(200)
    expect(r.body.saudacao).toBeNull()
  })

  it('modo de cada um é só seu', async () => {
    expect((await chamar(obterModo, { token: outroMembro.token })).body).toEqual({ modo: 'manual' })
    const [l] = await sql<{ n: number }[]>`
      select count(*)::int as n from preferencia_atendimento where usuario_id = ${membro.id}
    `
    expect(l!.n).toBe(1)
  })
})
