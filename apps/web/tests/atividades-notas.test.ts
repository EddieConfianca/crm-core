import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as listar, POST as criar } from '@/app/api/v1/atividades/route'
import {
  DELETE as remover,
  GET as detalhe,
  PATCH as atualizar,
} from '@/app/api/v1/atividades/[id]/route'
import { POST as concluir } from '@/app/api/v1/atividades/[id]/concluir/route'
import { POST as reabrir } from '@/app/api/v1/atividades/[id]/reabrir/route'
import { GET as listarNotas, POST as criarNota } from '@/app/api/v1/notas/route'
import { DELETE as removerNota, PATCH as atualizarNota } from '@/app/api/v1/notas/[id]/route'
import { GET as detalheContato } from '@/app/api/v1/contatos/[id]/route'
import { POST as criarContato } from '@/app/api/v1/contatos/route'
import { POST as criarNegocio } from '@/app/api/v1/negocios/route'
import { auditoriaDe, cadastrar, chamar, limpar, type Usuario } from './apoio'

let u: Usuario
let contatoId: string
let negocioId: string

beforeAll(async () => {
  u = await cadastrar('ativ')
  contatoId = (await chamar(criarContato, { token: u.token, body: { nome: 'Cliente' } })).body.id
  negocioId = (await chamar(criarNegocio, { token: u.token, body: { contatoId } })).body.id
})
afterAll(limpar)

const horas = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString()

describe('atividades', () => {
  it('cria, conclui, reabre, edita e exclui', async () => {
    const c = await chamar(criar, {
      token: u.token,
      body: {
        tipo: 'ligacao',
        titulo: 'Ligar para João sobre proposta',
        contatoId,
        negocioId,
        dataVencimento: horas(1),
      },
    })
    expect(c.status).toBe(201)
    expect(c.body).toMatchObject({
      tipo: 'ligacao',
      concluida: false,
      concluidaEm: null,
      criadoPor: u.id,
      contatoId,
      negocioId,
    })
    // Vínculos embutidos para as telas (nome do cliente, benefício, autor).
    expect(c.body.contato).toEqual({ id: contatoId, nome: 'Cliente' })
    expect(c.body.negocio).toEqual({ id: negocioId, servico: null })
    expect(c.body.autor).toEqual({ id: u.id, nome: 'ativ' })
    const id = c.body.id

    const ok = await chamar(concluir, {
      token: u.token,
      params: { id },
      body: { resultado: 'respondeu', observacao: 'Pediu retorno amanhã' },
    })
    expect(ok.body).toMatchObject({ concluida: true, resultado: 'respondeu' })
    expect(ok.body.concluidaEm).not.toBeNull()
    expect(ok.body.descricao).toBe('Observação: Pediu retorno amanhã')
    expect((await chamar(concluir, { token: u.token, params: { id }, body: {} })).status).toBe(409)

    const re = await chamar(reabrir, { token: u.token, params: { id } })
    expect(re.body).toMatchObject({ concluida: false, concluidaEm: null, resultado: null })

    const ed = await chamar(atualizar, {
      token: u.token,
      method: 'PATCH',
      params: { id },
      body: { titulo: 'Novo título', dataVencimento: null },
    })
    expect(ed.body).toMatchObject({ titulo: 'Novo título', dataVencimento: null })

    const del = await chamar(remover, { token: u.token, method: 'DELETE', params: { id } })
    expect(del.status).toBe(204)
    expect((await chamar(detalhe, { token: u.token, params: { id } })).status).toBe(404)
    const acoes = (await auditoriaDe(id)).map((l) => l.acao)
    expect(acoes[0]).toBe('criar')
    expect(acoes.at(-1)).toBe('remover')
  })

  it('tipo inválido é 400', async () => {
    const r = await chamar(criar, { token: u.token, body: { tipo: 'fax', titulo: 'X' } })
    expect(r.status).toBe(400)
  })

  it('filtros de vencimento: hoje, atrasadas, próximas', async () => {
    const mk = async (titulo: string, quando: string, concluida = false) => {
      const r = await chamar(criar, {
        token: u.token,
        body: { tipo: 'tarefa', titulo, dataVencimento: quando },
      })
      if (concluida) await chamar(concluir, { token: u.token, params: { id: r.body.id }, body: {} })
      return r.body.id as string
    }
    const atrasada = await mk('Atrasada', horas(-24 * 3))
    const atrasadaFeita = await mk('Atrasada feita', horas(-24 * 3), true)
    const proxima = await mk('Próxima', horas(24 * 3))
    const agora = await mk('Agora', new Date().toISOString())

    const ids = async (vencimento: string) =>
      (await chamar(listar, { token: u.token, query: { vencimento } })).body.data.map(
        (a: { id: string }) => a.id,
      )
    expect(await ids('atrasadas')).toEqual(expect.arrayContaining([atrasada]))
    expect(await ids('atrasadas')).not.toContain(atrasadaFeita)
    expect(await ids('atrasadas')).not.toContain(proxima)
    expect(await ids('proximas')).toEqual([proxima])
    expect(await ids('hoje')).toContain(agora)
    expect(await ids('hoje')).not.toContain(proxima)

    const pendentes = await chamar(listar, { token: u.token, query: { concluida: false } })
    expect(pendentes.body.data.every((a: { concluida: boolean }) => !a.concluida)).toBe(true)
  })

  it('ultimaAtividade aparece no contato', async () => {
    await chamar(criar, { token: u.token, body: { tipo: 'whatsapp', titulo: 'Msg', contatoId } })
    const c = await chamar(detalheContato, { token: u.token, params: { id: contatoId } })
    expect(c.body.ultimaAtividade).not.toBeNull()
  })
})

describe('notas', () => {
  it('exige contatoId ou negocioId', async () => {
    const r = await chamar(criarNota, { token: u.token, body: { conteudo: 'Solta' } })
    expect(r.status).toBe(400)
    expect(r.body.error.details[0]).toMatchObject({ field: 'contatoId' })
  })

  it('cria, lista por negócio, edita e exclui com auditoria', async () => {
    const n = await chamar(criarNota, {
      token: u.token,
      body: { conteudo: 'Cliente prefere contato após 18h', negocioId },
    })
    expect(n.status).toBe(201)
    expect(n.body).toMatchObject({ negocioId, contatoId: null, criadoPor: u.id })

    const lista = await chamar(listarNotas, { token: u.token, query: { negocioId } })
    expect(lista.body.data.map((x: { id: string }) => x.id)).toEqual([n.body.id])

    const ed = await chamar(atualizarNota, {
      token: u.token,
      method: 'PATCH',
      params: { id: n.body.id },
      body: { conteudo: 'Após 19h' },
    })
    expect(ed.body.conteudo).toBe('Após 19h')
    const del = await chamar(removerNota, {
      token: u.token,
      method: 'DELETE',
      params: { id: n.body.id },
    })
    expect(del.status).toBe(204)
    expect((await auditoriaDe(n.body.id)).map((l) => [l.acao, l.campo])).toEqual([
      ['criar', null],
      ['atualizar', 'conteudo'],
      ['remover', null],
    ])
  })
})
