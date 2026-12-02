import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as listarServicos, POST as criarServico } from '@/app/api/v1/servicos/route'
import {
  DELETE as removerServico,
  PATCH as atualizarServico,
} from '@/app/api/v1/servicos/[id]/route'
import { POST as reordenarServicos } from '@/app/api/v1/servicos/reordenar/route'
import { GET as listarPipelines, POST as criarPipeline } from '@/app/api/v1/pipelines/route'
import {
  DELETE as removerPipeline,
  GET as detalhePipeline,
  PATCH as atualizarPipeline,
} from '@/app/api/v1/pipelines/[id]/route'
import { POST as definirPadrao } from '@/app/api/v1/pipelines/[id]/padrao/route'
import { GET as listarEtapas, POST as criarEtapa } from '@/app/api/v1/pipelines/[id]/etapas/route'
import { POST as reordenarEtapas } from '@/app/api/v1/pipelines/[id]/etapas/reordenar/route'
import { DELETE as removerEtapa, PATCH as atualizarEtapa } from '@/app/api/v1/etapas/[id]/route'
import { POST as criarContato } from '@/app/api/v1/contatos/route'
import { POST as criarNegocio } from '@/app/api/v1/negocios/route'
import { auditoriaDe, cadastrar, chamar, limpar, pipelinePadrao, type Usuario } from './apoio'

let u: Usuario
let contatoId: string

beforeAll(async () => {
  u = await cadastrar('catalogo')
  const c = await chamar(criarContato, { token: u.token, body: { nome: 'Cliente' } })
  contatoId = c.body.id
})
afterAll(limpar)

describe('serviços', () => {
  it('cria, lista em ordem, edita, reordena e desativa', async () => {
    const a = await chamar(criarServico, { token: u.token, body: { nome: 'BPC/LOAS' } })
    const b = await chamar(criarServico, {
      token: u.token,
      body: { nome: 'Aposentadoria', cor: '#16A34A' },
    })
    expect(a.status).toBe(201)
    expect(a.body).toMatchObject({ nome: 'BPC/LOAS', cor: '#2563EB', ativo: true, ordem: 0 })
    expect(b.body.ordem).toBe(1)

    const r = await chamar(reordenarServicos, {
      token: u.token,
      body: { ids: [b.body.id, a.body.id] },
    })
    expect(r.status).toBe(204)
    const lista = await chamar(listarServicos, { token: u.token })
    expect(lista.body.data.map((s: { nome: string }) => s.nome)).toEqual([
      'Aposentadoria',
      'BPC/LOAS',
    ])
    expect(lista.body.meta).toEqual({ page: 1, limit: 50, total: 2, totalPages: 1 })

    const off = await chamar(atualizarServico, {
      token: u.token,
      method: 'PATCH',
      params: { id: a.body.id },
      body: { ativo: false },
    })
    expect(off.body.ativo).toBe(false)
    const ativos = await chamar(listarServicos, { token: u.token, query: { ativo: true } })
    expect(ativos.body.data).toHaveLength(1)
    expect((await auditoriaDe(a.body.id)).map((l) => l.acao)).toEqual([
      'criar',
      'atualizar',
      'atualizar',
    ])
  })

  it('reordenar com lista incompleta é 400', async () => {
    const lista = await chamar(listarServicos, { token: u.token })
    const r = await chamar(reordenarServicos, {
      token: u.token,
      body: { ids: [lista.body.data[0].id] },
    })
    expect(r.status).toBe(400)
  })

  it('cor inválida é 400', async () => {
    const r = await chamar(criarServico, { token: u.token, body: { nome: 'X', cor: 'azul' } })
    expect(r.status).toBe(400)
  })

  it('DELETE com negócio vinculado é 409; sem vínculo é 204', async () => {
    const s = await chamar(criarServico, { token: u.token, body: { nome: 'Vinculado' } })
    await chamar(criarNegocio, { token: u.token, body: { contatoId, servicoId: s.body.id } })
    const r = await chamar(removerServico, {
      token: u.token,
      method: 'DELETE',
      params: { id: s.body.id },
    })
    expect(r.status).toBe(409)
    expect(r.body.error.code).toBe('CONFLITO')

    const livre = await chamar(criarServico, { token: u.token, body: { nome: 'Livre' } })
    const ok = await chamar(removerServico, {
      token: u.token,
      method: 'DELETE',
      params: { id: livre.body.id },
    })
    expect(ok.status).toBe(204)
  })
})

describe('pipelines e etapas', () => {
  it('lista o pipeline padrão do signup com as 6 etapas em ordem', async () => {
    const r = await chamar(listarPipelines, { token: u.token })
    expect(r.body.data).toHaveLength(1)
    expect(r.body.data[0]).toMatchObject({ nome: 'Funil de Vendas', padrao: true })
    expect(r.body.data[0].etapas.map((e: { nome: string }) => e.nome)).toEqual([
      'Novo',
      'Contato feito',
      'Proposta',
      'Negociação',
      'Ganho',
      'Perdido',
    ])
  })

  it('cria pipeline, etapas até 9 e a 10ª é 422 REGRA_NEGOCIO', async () => {
    const p = await chamar(criarPipeline, { token: u.token, body: { nome: 'Operação' } })
    expect(p.status).toBe(201)
    expect(p.body).toMatchObject({ nome: 'Operação', padrao: false, etapas: [] })
    const id = p.body.id
    for (let i = 0; i < 9; i++) {
      const e = await chamar(criarEtapa, {
        token: u.token,
        params: { id },
        body: { nome: `Etapa ${i + 1}`, tipo: i === 7 ? 'ganha' : i === 8 ? 'perdida' : 'aberta' },
      })
      expect(e.status).toBe(201)
      expect(e.body.ordem).toBe(i)
    }
    const decima = await chamar(criarEtapa, {
      token: u.token,
      params: { id },
      body: { nome: 'Etapa 10' },
    })
    expect(decima.status).toBe(422)
    expect(decima.body.error).toEqual({
      code: 'REGRA_NEGOCIO',
      message: 'Você atingiu o limite de 9 etapas.',
      details: [],
    })

    const etapas = await chamar(listarEtapas, { token: u.token, params: { id } })
    expect(etapas.body.data).toHaveLength(9)
    const ids = etapas.body.data.map((e: { id: string }) => e.id).reverse()
    const re = await chamar(reordenarEtapas, { token: u.token, params: { id }, body: { ids } })
    expect(re.body.data.map((e: { id: string }) => e.id)).toEqual(ids)
  })

  it('renomeia etapa; exclui só sem negócio', async () => {
    const { etapas } = await pipelinePadrao(u)
    const novo = etapas[0]!
    const ren = await chamar(atualizarEtapa, {
      token: u.token,
      method: 'PATCH',
      params: { id: novo.id },
      body: { nome: 'Triagem' },
    })
    expect(ren.body.nome).toBe('Triagem')
    // O contato tem negócio na primeira etapa (teste de serviços).
    const r = await chamar(removerEtapa, {
      token: u.token,
      method: 'DELETE',
      params: { id: novo.id },
    })
    expect(r.status).toBe(409)
    const ok = await chamar(removerEtapa, {
      token: u.token,
      method: 'DELETE',
      params: { id: etapas[3]!.id },
    })
    expect(ok.status).toBe(204)
  })

  it('padrão: troca, não arquiva nem exclui o padrão; exclui pipeline sem negócio', async () => {
    const padrao = await pipelinePadrao(u)
    const p = await chamar(criarPipeline, { token: u.token, body: { nome: 'Novo padrão' } })
    const r = await chamar(definirPadrao, { token: u.token, params: { id: p.body.id } })
    expect(r.body.padrao).toBe(true)
    const antigo = await chamar(detalhePipeline, { token: u.token, params: { id: padrao.id } })
    expect(antigo.body.padrao).toBe(false)

    const arquivar = await chamar(atualizarPipeline, {
      token: u.token,
      method: 'PATCH',
      params: { id: p.body.id },
      body: { arquivado: true },
    })
    expect(arquivar.status).toBe(422)
    const excluirPadrao = await chamar(removerPipeline, {
      token: u.token,
      method: 'DELETE',
      params: { id: p.body.id },
    })
    expect(excluirPadrao.status).toBe(422)

    // O antigo tem negócios: 409. Volta o padrão e exclui o novo, vazio.
    const comNegocio = await chamar(removerPipeline, {
      token: u.token,
      method: 'DELETE',
      params: { id: padrao.id },
    })
    expect(comNegocio.status).toBe(409)
    await chamar(definirPadrao, { token: u.token, params: { id: padrao.id } })
    const ok = await chamar(removerPipeline, {
      token: u.token,
      method: 'DELETE',
      params: { id: p.body.id },
    })
    expect(ok.status).toBe(204)
  })
})
