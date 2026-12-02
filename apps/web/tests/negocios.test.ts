import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as listar, POST as criar } from '@/app/api/v1/negocios/route'
import {
  DELETE as remover,
  GET as detalhe,
  PATCH as atualizar,
} from '@/app/api/v1/negocios/[id]/route'
import { POST as mover } from '@/app/api/v1/negocios/[id]/mover/route'
import { POST as ganhar } from '@/app/api/v1/negocios/[id]/ganhar/route'
import { POST as perder } from '@/app/api/v1/negocios/[id]/perder/route'
import { POST as criarContato } from '@/app/api/v1/contatos/route'
import { POST as criarServico } from '@/app/api/v1/servicos/route'
import { POST as criarPipeline } from '@/app/api/v1/pipelines/route'
import { POST as criarEtapa } from '@/app/api/v1/pipelines/[id]/etapas/route'
import {
  auditoriaDe,
  cadastrar,
  chamar,
  eventosDe,
  limpar,
  membroDe,
  pipelinePadrao,
  sql,
  type Usuario,
} from './apoio'

let dono: Usuario
let membro: Usuario
let contatoId: string
let servicoId: string
let funil: Awaited<ReturnType<typeof pipelinePadrao>>

const etapa = (nome: string) => funil.etapas.find((e) => e.nome === nome)!.id

beforeAll(async () => {
  dono = await cadastrar('dono')
  membro = await membroDe(dono, 'membro')
  funil = await pipelinePadrao(dono)
  const c = await chamar(criarContato, { token: dono.token, body: { nome: 'Cliente' } })
  contatoId = c.body.id
  const s = await chamar(criarServico, { token: dono.token, body: { nome: 'Salário-maternidade' } })
  servicoId = s.body.id
})
afterAll(limpar)

const novo = (body: Record<string, unknown> = {}, token = dono.token) =>
  chamar(criar, { token, body: { contatoId, servicoId, ...body } })

describe('POST /negocios', () => {
  it('sem pipeline/etapa usa o pipeline padrão e a primeira etapa; responsável = quem criou', async () => {
    const r = await novo({ valor: 3500, dataFechamentoPrevista: '2026-12-20' }, membro.token)
    expect(r.status).toBe(201)
    expect(r.body).toMatchObject({
      contato: { id: contatoId, nome: 'Cliente' },
      servico: { id: servicoId, nome: 'Salário-maternidade', cor: '#2563EB' },
      pipelineId: funil.id,
      etapa: { id: etapa('Novo'), nome: 'Novo', tipo: 'aberta' },
      valor: 3500,
      moeda: 'BRL',
      dataFechamentoPrevista: '2026-12-20',
      status: 'aberto',
      responsavelId: membro.id,
      criadoPor: membro.id,
    })
    const [ev] = await eventosDe(r.body.id)
    expect(ev).toEqual({
      tipo: 'negocio.criado',
      payload: {
        negocioId: r.body.id,
        pipelineId: funil.id,
        etapaId: etapa('Novo'),
        etapaAnteriorId: null,
        servicoId,
        status: 'aberto',
        responsavelId: membro.id,
      },
    })
    expect((await auditoriaDe(r.body.id))[0]).toMatchObject({
      acao: 'criar',
      usuario_id: membro.id,
    })
  })

  it('etapa de outro pipeline que o informado é 400; contato inexistente é 404', async () => {
    const p = await chamar(criarPipeline, { token: dono.token, body: { nome: 'Outro' } })
    const r = await novo({ pipelineId: p.body.id, etapaId: etapa('Novo') })
    expect(r.status).toBe(400)
    const semContato = await novo({ contatoId: '00000000-0000-4000-8000-000000000000' })
    expect(semContato.status).toBe(404)
  })

  it('PATCH não aceita etapa nem status (só por mover/ganhar/perder)', async () => {
    const n = await novo()
    for (const body of [{ etapaId: etapa('Proposta') }, { status: 'ganho' }]) {
      const r = await chamar(atualizar, {
        token: dono.token,
        method: 'PATCH',
        params: { id: n.body.id },
        body,
      })
      expect(r.status).toBe(400)
    }
    const ok = await chamar(atualizar, {
      token: dono.token,
      method: 'PATCH',
      params: { id: n.body.id },
      body: { valor: 1200.5, responsavelId: membro.id },
    })
    expect(ok.body).toMatchObject({ valor: 1200.5, responsavelId: membro.id })
    const campos = (await auditoriaDe(n.body.id)).filter((l) => l.acao === 'atualizar')
    expect(campos.map((l) => l.campo)).toEqual(['responsavel_id', 'valor'])
  })
})

describe('mover, ganhar, perder', () => {
  it('mover gera negocio.etapa_alterada com etapaAnteriorId', async () => {
    const n = await novo()
    const r = await chamar(mover, {
      token: membro.token,
      params: { id: n.body.id },
      body: { etapaId: etapa('Proposta'), ordem: 0 },
    })
    expect(r.status).toBe(200)
    expect(r.body.etapa.id).toBe(etapa('Proposta'))
    const evs = await eventosDe(n.body.id)
    expect(evs.map((e) => e.tipo)).toEqual(['negocio.criado', 'negocio.etapa_alterada'])
    expect(evs[1]!.payload).toEqual({
      negocioId: n.body.id,
      pipelineId: funil.id,
      etapaId: etapa('Proposta'),
      etapaAnteriorId: etapa('Novo'),
      servicoId,
      status: 'aberto',
      responsavelId: dono.id,
    })
  })

  it('mover para etapa de outro pipeline é 422', async () => {
    const n = await novo()
    const p = await chamar(criarPipeline, { token: dono.token, body: { nome: 'P2' } })
    const e = await chamar(criarEtapa, {
      token: dono.token,
      params: { id: p.body.id },
      body: { nome: 'X' },
    })
    const r = await chamar(mover, {
      token: dono.token,
      params: { id: n.body.id },
      body: { etapaId: e.body.id },
    })
    expect(r.status).toBe(422)
  })

  it('mover para etapa ganha marca ganho e dispara negocio.ganho', async () => {
    const n = await novo()
    const r = await chamar(mover, {
      token: dono.token,
      params: { id: n.body.id },
      body: { etapaId: etapa('Ganho') },
    })
    expect(r.body.status).toBe('ganho')
    expect((await eventosDe(n.body.id)).map((e) => e.tipo)).toEqual([
      'negocio.criado',
      'negocio.etapa_alterada',
      'negocio.ganho',
    ])
  })

  it('ganhar vai para a etapa Ganho, guarda o motivo em nota e não repete', async () => {
    const n = await novo()
    const r = await chamar(ganhar, {
      token: dono.token,
      params: { id: n.body.id },
      body: { motivo: 'Cliente assinou contrato' },
    })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ status: 'ganho', etapa: { id: etapa('Ganho') } })
    const ganho = (await eventosDe(n.body.id)).find((e) => e.tipo === 'negocio.ganho')!
    expect(ganho.payload).toMatchObject({
      etapaId: etapa('Ganho'),
      etapaAnteriorId: etapa('Novo'),
      status: 'ganho',
    })
    const notas = await sql<{ conteudo: string }[]>`
      select conteudo from nota where negocio_id = ${n.body.id}
    `
    expect(notas).toEqual([{ conteudo: 'Negócio ganho: Cliente assinou contrato' }])

    const de_novo = await chamar(ganhar, { token: dono.token, params: { id: n.body.id }, body: {} })
    expect(de_novo.status).toBe(409)
  })

  it('perder grava motivo_perda e o evento leva o motivo', async () => {
    const n = await novo()
    const r = await chamar(perder, {
      token: dono.token,
      params: { id: n.body.id },
      body: { motivo: 'Sem qualidade de segurado' },
    })
    expect(r.body).toMatchObject({
      status: 'perdido',
      motivoPerda: 'Sem qualidade de segurado',
      etapa: { id: etapa('Perdido') },
    })
    const perdido = (await eventosDe(n.body.id)).find((e) => e.tipo === 'negocio.perdido')!
    expect(perdido.payload).toMatchObject({
      status: 'perdido',
      motivo: 'Sem qualidade de segurado',
    })

    // Reabrir movendo para etapa aberta limpa o motivo.
    const reaberto = await chamar(mover, {
      token: dono.token,
      params: { id: n.body.id },
      body: { etapaId: etapa('Novo') },
    })
    expect(reaberto.body).toMatchObject({ status: 'aberto', motivoPerda: null })
  })

  it('pipeline sem etapa ganha: ganhar muda só o status', async () => {
    const p = await chamar(criarPipeline, { token: dono.token, body: { nome: 'Sem ganha' } })
    const e = await chamar(criarEtapa, {
      token: dono.token,
      params: { id: p.body.id },
      body: { nome: 'Única' },
    })
    const n = await novo({ pipelineId: p.body.id })
    expect(n.body.etapa.id).toBe(e.body.id)
    const r = await chamar(ganhar, { token: dono.token, params: { id: n.body.id }, body: {} })
    expect(r.body).toMatchObject({ status: 'ganho', etapa: { id: e.body.id } })
    const evs = await eventosDe(n.body.id)
    expect(evs.map((x) => x.tipo)).toEqual(['negocio.criado', 'negocio.ganho'])
    expect(evs[1]!.payload).toMatchObject({ etapaId: e.body.id, etapaAnteriorId: e.body.id })
  })
})

describe('GET /negocios', () => {
  it('filtra por responsavelId, status, servicoId e valor', async () => {
    const meu = await novo({ responsavelId: membro.id, valor: 9000 })
    const lista = await chamar(listar, {
      token: dono.token,
      query: { responsavelId: membro.id, limit: 200 },
    })
    expect(lista.body.data.length).toBeGreaterThan(0)
    expect(
      lista.body.data.every((n: { responsavelId: string }) => n.responsavelId === membro.id),
    ).toBe(true)
    expect(lista.body.data.map((n: { id: string }) => n.id)).toContain(meu.body.id)

    const caros = await chamar(listar, { token: dono.token, query: { valorMin: 8000 } })
    expect(caros.body.data.map((n: { id: string }) => n.id)).toEqual([meu.body.id])

    const ganhos = await chamar(listar, { token: dono.token, query: { status: 'ganho' } })
    expect(ganhos.body.data.every((n: { status: string }) => n.status === 'ganho')).toBe(true)
    expect(ganhos.body.meta.total).toBeGreaterThan(0)

    const porServico = await chamar(listar, { token: dono.token, query: { servicoId, limit: 1 } })
    expect(porServico.body.data).toHaveLength(1)
    expect(porServico.body.meta.totalPages).toBe(porServico.body.meta.total)
  })

  it('status inválido é 400', async () => {
    const r = await chamar(listar, { token: dono.token, query: { status: 'talvez' } })
    expect(r.status).toBe(400)
  })

  it('DELETE é soft delete', async () => {
    const n = await novo()
    const r = await chamar(remover, {
      token: dono.token,
      method: 'DELETE',
      params: { id: n.body.id },
    })
    expect(r.status).toBe(204)
    expect((await chamar(detalhe, { token: dono.token, params: { id: n.body.id } })).status).toBe(
      404,
    )
    expect((await auditoriaDe(n.body.id)).at(-1)!.acao).toBe('remover')
    const sobrou = await sql`select 1 from negocio where id = ${n.body.id}`
    expect(sobrou).toHaveLength(1)
  })
})
