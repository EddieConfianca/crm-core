import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as listar, POST as criar } from '@/app/api/v1/contatos/route'
import {
  DELETE as remover,
  GET as detalhe,
  PATCH as atualizar,
} from '@/app/api/v1/contatos/[id]/route'
import { POST as addTelefone } from '@/app/api/v1/contatos/[id]/telefones/route'
import {
  DELETE as removerTelefone,
  PATCH as atualizarTelefone,
} from '@/app/api/v1/contatos/[id]/telefones/[telefoneId]/route'
import { POST as principal } from '@/app/api/v1/contatos/[id]/telefones/[telefoneId]/principal/route'
import { POST as criarServico } from '@/app/api/v1/servicos/route'
import { POST as criarNegocio } from '@/app/api/v1/negocios/route'
import { auditoriaDe, cadastrar, chamar, limpar, membroDe, sql, type Usuario } from './apoio'

let dono: Usuario
let membro: Usuario

beforeAll(async () => {
  dono = await cadastrar('dono')
  membro = await membroDe(dono, 'membro')
})
afterAll(limpar)

const novo = (body: Record<string, unknown>, token = dono.token) => chamar(criar, { token, body })

describe('POST /contatos', () => {
  it('cria com telefones normalizados, principal e responsável padrão', async () => {
    const r = await novo({
      nome: 'João Pereira',
      email: 'joao@email.com',
      cargo: 'Diretor',
      telefones: [
        { ddd: '11', telefone: '3333-4444', label: 'comercial' },
        { ddd: '(11)', telefone: '98765-4321', principal: true },
      ],
    })
    expect(r.status, JSON.stringify(r.body)).toBe(201)
    expect(r.body).toMatchObject({
      nome: 'João Pereira',
      email: 'joao@email.com',
      origem: 'manual',
      responsavelId: dono.id,
      criadoPor: dono.id,
      telefonePrincipal: { ddd: '11', telefone: '987654321', formatado: '(11) 98765-4321' },
      servicos: [],
      ultimaAtividade: null,
    })
    expect(r.body.telefones).toHaveLength(2)
    expect(r.body.telefones.filter((t: { principal: boolean }) => t.principal)).toHaveLength(1)
  })

  it('aceita o formato do WhatsApp (55 + DDD + número)', async () => {
    const r = await novo({ nome: 'Maria', telefones: [{ numero: '+55 (96) 99123-4567' }] })
    expect(r.status).toBe(201)
    expect(r.body.telefonePrincipal).toMatchObject({
      ddd: '96',
      telefone: '991234567',
      formatado: '(96) 99123-4567',
      principal: true,
    })
  })

  it('409 se o número já existe, inclusive sem o 9º dígito', async () => {
    await novo({ nome: 'Antigo', telefones: [{ numero: '559681234567' }] }) // 8 dígitos, sem o 9
    const mesmo = await novo({ nome: 'Dup', telefones: [{ ddd: '96', telefone: '81234567' }] })
    expect(mesmo.status).toBe(409)
    expect(mesmo.body.error.code).toBe('CONFLITO')
    const com9 = await novo({ nome: 'Dup', telefones: [{ numero: '5596981234567' }] })
    expect(com9.status).toBe(409)
  })

  it('409 com telefone repetido na própria requisição', async () => {
    const r = await novo({
      nome: 'Rep',
      telefones: [{ numero: '5521965432109' }, { numero: '552165432109' }],
    })
    expect(r.status).toBe(409)
  })

  it('400 para telefone sem DDD ou inválido', async () => {
    const semDdd = await novo({ nome: 'X', telefones: [{ telefone: '98765-4321' }] })
    expect(semDdd.status).toBe(400)
    expect(semDdd.body.error).toMatchObject({
      code: 'VALIDACAO',
      message: 'Telefone inválido',
      details: [{ field: 'telefones.0', message: 'DDD obrigatório' }],
    })
    const curto = await novo({ nome: 'X', telefones: [{ ddd: '11', telefone: '123' }] })
    expect(curto.status).toBe(400)
  })

  it('empresa e responsável precisam existir na conta', async () => {
    const r = await novo({ nome: 'X', responsavelId: '00000000-0000-4000-8000-000000000000' })
    expect(r.status).toBe(404)
    const ok = await novo({ nome: 'Do membro', responsavelId: membro.id })
    expect(ok.body.responsavelId).toBe(membro.id)
  })

  it('gera auditoria de criação com o usuário', async () => {
    const r = await novo(
      { nome: 'Auditado', telefones: [{ numero: '5511955554444' }] },
      membro.token,
    )
    const linhas = await auditoriaDe(r.body.id)
    expect(linhas).toEqual([
      { acao: 'criar', campo: null, usuario_id: membro.id, entidade: 'contato' },
    ])
    const [tel] = await auditoriaDe(r.body.telefonePrincipal.id)
    expect(tel).toMatchObject({
      acao: 'criar',
      entidade: 'telefone_contato',
      usuario_id: membro.id,
    })
  })
})

describe('GET /contatos', () => {
  let alvo: string

  beforeAll(async () => {
    const r = await novo({
      nome: 'Zélia Busca',
      email: 'zelia@busca.com',
      telefones: [{ numero: '5531977776666' }],
    })
    alvo = r.body.id
  })

  it('pagina com meta', async () => {
    const r = await chamar(listar, { token: dono.token, query: { limit: 2, page: 1 } })
    expect(r.status).toBe(200)
    expect(r.body.data).toHaveLength(2)
    expect(r.body.meta).toMatchObject({ page: 1, limit: 2 })
    expect(r.body.meta.total).toBeGreaterThan(2)
    expect(r.body.meta.totalPages).toBe(Math.ceil(r.body.meta.total / 2))
  })

  it('limit acima de 200 é rejeitado', async () => {
    const r = await chamar(listar, { token: dono.token, query: { limit: 500 } })
    expect(r.status).toBe(400)
  })

  it.each([['Zélia'], ['busca.com'], ['77776666'], ['(31) 97777']])('busca q=%s', async (q) => {
    const r = await chamar(listar, { token: dono.token, query: { q } })
    expect(r.body.data.map((c: { id: string }) => c.id)).toContain(alvo)
  })

  it('ordena por nome', async () => {
    const r = await chamar(listar, {
      token: dono.token,
      query: { orderBy: 'nome', order: 'asc', limit: 200 },
    })
    const nomes = r.body.data.map((c: { nome: string }) => c.nome)
    expect(nomes).toEqual([...nomes].sort((a: string, b: string) => a.localeCompare(b, 'en')))
  })

  it('filtra por responsavelId', async () => {
    const r = await chamar(listar, { token: dono.token, query: { responsavelId: membro.id } })
    expect(r.body.data.length).toBeGreaterThan(0)
    expect(r.body.data.every((c: { responsavelId: string }) => c.responsavelId === membro.id)).toBe(
      true,
    )
  })

  it('filtra por servicoId e mostra os chips de serviço', async () => {
    const s = await chamar(criarServico, { token: dono.token, body: { nome: 'Previdenciário' } })
    await chamar(criarNegocio, {
      token: dono.token,
      body: { contatoId: alvo, servicoId: s.body.id },
    })
    const r = await chamar(listar, { token: dono.token, query: { servicoId: s.body.id } })
    expect(r.body.data.map((c: { id: string }) => c.id)).toEqual([alvo])
    expect(r.body.data[0].servicos).toEqual([
      { id: s.body.id, nome: 'Previdenciário', cor: '#2563EB' },
    ])
  })
})

describe('GET/PATCH/DELETE /contatos/:id', () => {
  it('atualiza campos e audita cada campo alterado', async () => {
    const c = await novo({ nome: 'Antes', email: 'a@a.com' })
    const r = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      params: { id: c.body.id },
      body: { nome: 'Depois', cargo: 'Gerente' },
    })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ nome: 'Depois', cargo: 'Gerente', email: 'a@a.com' })
    const campos = (await auditoriaDe(c.body.id)).filter((l) => l.acao === 'atualizar')
    expect(campos.map((l) => l.campo)).toEqual(['cargo', 'nome'])
  })

  it('PATCH vazio é 400; id inexistente ou malformado é 404', async () => {
    const c = await novo({ nome: 'X' })
    const vazio = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      params: { id: c.body.id },
      body: {},
    })
    expect(vazio.status).toBe(400)
    const malformado = await chamar(detalhe, { token: dono.token, params: { id: 'abc' } })
    expect(malformado.status).toBe(404)
    expect(malformado.body.error.code).toBe('NAO_ENCONTRADO')
  })

  it('DELETE é soft delete, libera o telefone e some da lista', async () => {
    const c = await novo({ nome: 'Some', telefones: [{ numero: '5541988887777' }] })
    const r = await chamar(remover, {
      token: dono.token,
      method: 'DELETE',
      params: { id: c.body.id },
    })
    expect(r.status).toBe(204)
    const [linha] = await sql<{ deletado_em: Date | null }[]>`
      select deletado_em from contato where id = ${c.body.id}
    `
    expect(linha!.deletado_em).not.toBeNull()
    expect((await chamar(detalhe, { token: dono.token, params: { id: c.body.id } })).status).toBe(
      404,
    )
    expect((await auditoriaDe(c.body.id)).at(-1)!.acao).toBe('remover')
    // O número pode voltar como contato novo.
    const de_novo = await novo({ nome: 'Volta', telefones: [{ numero: '5541988887777' }] })
    expect(de_novo.status).toBe(201)
  })
})

describe('telefones do contato', () => {
  it('adiciona, troca principal, edita e remove (promovendo outro)', async () => {
    const c = await novo({ nome: 'Tel', telefones: [{ numero: '5551991112222' }] })
    const id = c.body.id
    const add = await chamar(addTelefone, {
      token: dono.token,
      params: { id },
      body: { ddd: '51', telefone: '3222-1111', label: 'comercial' },
    })
    expect(add.status).toBe(201)
    expect(add.body).toHaveLength(2)
    const fixo = add.body.find((t: { telefone: string }) => t.telefone === '32221111')

    const p = await chamar(principal, { token: dono.token, params: { id, telefoneId: fixo.id } })
    expect(p.body.find((t: { principal: boolean }) => t.principal).id).toBe(fixo.id)

    const dup = await chamar(addTelefone, {
      token: dono.token,
      params: { id },
      body: { numero: '555191112222' }, // mesmo celular sem o 9
    })
    expect(dup.status).toBe(409)

    const edit = await chamar(atualizarTelefone, {
      token: dono.token,
      method: 'PATCH',
      params: { id, telefoneId: fixo.id },
      body: { telefone: '3222-9999' },
    })
    expect(edit.body).toMatchObject({ ddd: '51', telefone: '32229999', principal: true })

    const del = await chamar(removerTelefone, {
      token: dono.token,
      method: 'DELETE',
      params: { id, telefoneId: fixo.id },
    })
    expect(del.status).toBe(204)
    const depois = await chamar(detalhe, { token: dono.token, params: { id } })
    expect(depois.body.telefones).toHaveLength(1)
    expect(depois.body.telefonePrincipal).toMatchObject({ telefone: '991112222', principal: true })
  })

  it('telefone de outro contato responde 404', async () => {
    const a = await novo({ nome: 'A', telefones: [{ numero: '5561911113333' }] })
    const b = await novo({ nome: 'B' })
    const r = await chamar(removerTelefone, {
      token: dono.token,
      method: 'DELETE',
      params: { id: b.body.id, telefoneId: a.body.telefonePrincipal.id },
    })
    expect(r.status).toBe(404)
  })
})
