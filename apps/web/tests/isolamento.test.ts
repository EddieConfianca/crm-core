import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as contatos from '@/app/api/v1/contatos/route'
import * as contato from '@/app/api/v1/contatos/[id]/route'
import * as telefones from '@/app/api/v1/contatos/[id]/telefones/route'
import * as telefone from '@/app/api/v1/contatos/[id]/telefones/[telefoneId]/route'
import * as telPrincipal from '@/app/api/v1/contatos/[id]/telefones/[telefoneId]/principal/route'
import * as servicos from '@/app/api/v1/servicos/route'
import * as servico from '@/app/api/v1/servicos/[id]/route'
import * as reordenarServicos from '@/app/api/v1/servicos/reordenar/route'
import * as pipelines from '@/app/api/v1/pipelines/route'
import * as pipeline from '@/app/api/v1/pipelines/[id]/route'
import * as padrao from '@/app/api/v1/pipelines/[id]/padrao/route'
import * as etapas from '@/app/api/v1/pipelines/[id]/etapas/route'
import * as reordenarEtapas from '@/app/api/v1/pipelines/[id]/etapas/reordenar/route'
import * as etapa from '@/app/api/v1/etapas/[id]/route'
import * as negocios from '@/app/api/v1/negocios/route'
import * as negocio from '@/app/api/v1/negocios/[id]/route'
import * as mover from '@/app/api/v1/negocios/[id]/mover/route'
import * as ganhar from '@/app/api/v1/negocios/[id]/ganhar/route'
import * as perder from '@/app/api/v1/negocios/[id]/perder/route'
import * as atividades from '@/app/api/v1/atividades/route'
import * as atividade from '@/app/api/v1/atividades/[id]/route'
import * as concluir from '@/app/api/v1/atividades/[id]/concluir/route'
import * as reabrir from '@/app/api/v1/atividades/[id]/reabrir/route'
import * as notas from '@/app/api/v1/notas/route'
import * as nota from '@/app/api/v1/notas/[id]/route'
import { cadastrar, chamar, limpar, pipelinePadrao, sql, type Usuario } from './apoio'

// Usuário da conta B tenta ler, alterar, apagar e referenciar dados da conta A pela API.
let a: Usuario
let b: Usuario
const A = {} as Record<
  'contato' | 'telefone' | 'servico' | 'pipeline' | 'etapa' | 'negocio' | 'atividade' | 'nota',
  string
>
const TELEFONE_A = '5511912345678'

beforeAll(async () => {
  a = await cadastrar('conta-a')
  b = await cadastrar('conta-b')
  const t = a.token
  const c = await chamar(contatos.POST, {
    token: t,
    body: { nome: 'Segredo de A', email: 'segredo@a.com', telefones: [{ numero: TELEFONE_A }] },
  })
  A.contato = c.body.id
  A.telefone = c.body.telefonePrincipal.id
  A.servico = (await chamar(servicos.POST, { token: t, body: { nome: 'Serviço A' } })).body.id
  const p = await pipelinePadrao(a)
  A.pipeline = p.id
  A.etapa = p.etapas[1]!.id
  A.negocio = (
    await chamar(negocios.POST, { token: t, body: { contatoId: A.contato, servicoId: A.servico } })
  ).body.id
  A.atividade = (
    await chamar(atividades.POST, {
      token: t,
      body: { tipo: 'tarefa', titulo: 'Tarefa A', contatoId: A.contato },
    })
  ).body.id
  A.nota = (
    await chamar(notas.POST, { token: t, body: { conteudo: 'Nota A', contatoId: A.contato } })
  ).body.id
})
afterAll(limpar)

/** Estado de A no banco (fora da RLS), para provar que nada mudou. */
async function retratoDeA() {
  return sql`
    select
      (select row_to_json(c) from contato c where id = ${A.contato}) as contato,
      (select row_to_json(t) from telefone_contato t where id = ${A.telefone}) as telefone,
      (select row_to_json(s) from servico s where id = ${A.servico}) as servico,
      (select row_to_json(p) from pipeline p where id = ${A.pipeline}) as pipeline,
      (select json_agg(e order by e.ordem) from etapa e where pipeline_id = ${A.pipeline}) as etapas,
      (select row_to_json(n) from negocio n where id = ${A.negocio}) as negocio,
      (select row_to_json(x) from atividade x where id = ${A.atividade}) as atividade,
      (select row_to_json(x) from nota x where id = ${A.nota}) as nota,
      (select count(*) from telefone_contato where conta_id = ${a.contaId}) as telefones,
      (select count(*) from negocio where conta_id = ${a.contaId}) as negocios,
      (select count(*) from atividade where conta_id = ${a.contaId}) as atividades,
      (select count(*) from nota where conta_id = ${a.contaId}) as notas,
      (select count(*) from etapa e join pipeline p on p.id = e.pipeline_id
        where p.conta_id = ${a.contaId}) as total_etapas,
      (select count(*) from evento where conta_id = ${a.contaId}) as eventos
  `
}

describe('conta B não enxerga dados de A', () => {
  it.each([
    ['contatos', contatos.GET],
    ['servicos', servicos.GET],
    ['pipelines', pipelines.GET],
    ['negocios', negocios.GET],
    ['atividades', atividades.GET],
    ['notas', notas.GET],
  ] as const)('GET /%s não lista nada de A', async (_, handler) => {
    const r = await chamar(handler, { token: b.token, query: { limit: 200 } })
    expect(r.status).toBe(200)
    const ids = r.body.data.map((x: { id: string }) => x.id)
    expect(ids.filter((id: string) => Object.values(A).includes(id))).toEqual([])
    expect(JSON.stringify(r.body)).not.toContain('Segredo de A')
  })

  it('busca por telefone ou nome de A não encontra nada', async () => {
    for (const q of ['Segredo', '12345678', 'segredo@a.com']) {
      const r = await chamar(contatos.GET, { token: b.token, query: { q } })
      expect(r.body.data).toEqual([])
    }
  })

  it('filtros com ids de A não vazam', async () => {
    const r = await chamar(negocios.GET, {
      token: b.token,
      query: { contatoId: A.contato, pipelineId: A.pipeline },
    })
    expect(r.body.data).toEqual([])
    const n = await chamar(notas.GET, { token: b.token, query: { contatoId: A.contato } })
    expect(n.body.data).toEqual([])
  })

  it.each([
    ['GET /contatos/:id', contato.GET, () => ({ id: A.contato })],
    ['GET /pipelines/:id', pipeline.GET, () => ({ id: A.pipeline })],
    ['GET /pipelines/:id/etapas', etapas.GET, () => ({ id: A.pipeline })],
    ['GET /negocios/:id', negocio.GET, () => ({ id: A.negocio })],
    ['GET /atividades/:id', atividade.GET, () => ({ id: A.atividade })],
  ] as const)('%s de A é 404', async (_, handler, params) => {
    const r = await chamar(handler, { token: b.token, params: params() })
    expect(r.status).toBe(404)
    expect(r.body.error.code).toBe('NAO_ENCONTRADO')
  })
})

describe('conta B não altera nem apaga dados de A', () => {
  it('todas as rotas de escrita sobre ids de A respondem 404 e nada muda', async () => {
    const antes = await retratoDeA()
    const casos: [string, Parameters<typeof chamar>[0], Parameters<typeof chamar>[1]][] = [
      [
        'PATCH contato',
        contato.PATCH,
        { method: 'PATCH', params: { id: A.contato }, body: { nome: 'X' } },
      ],
      ['DELETE contato', contato.DELETE, { method: 'DELETE', params: { id: A.contato } }],
      [
        'POST telefone',
        telefones.POST,
        { params: { id: A.contato }, body: { numero: '5511955556666' } },
      ],
      [
        'PATCH telefone',
        telefone.PATCH,
        {
          method: 'PATCH',
          params: { id: A.contato, telefoneId: A.telefone },
          body: { label: 'outro' },
        },
      ],
      [
        'DELETE telefone',
        telefone.DELETE,
        { method: 'DELETE', params: { id: A.contato, telefoneId: A.telefone } },
      ],
      ['POST principal', telPrincipal.POST, { params: { id: A.contato, telefoneId: A.telefone } }],
      [
        'PATCH servico',
        servico.PATCH,
        { method: 'PATCH', params: { id: A.servico }, body: { nome: 'X' } },
      ],
      ['DELETE servico', servico.DELETE, { method: 'DELETE', params: { id: A.servico } }],
      [
        'PATCH pipeline',
        pipeline.PATCH,
        { method: 'PATCH', params: { id: A.pipeline }, body: { nome: 'X' } },
      ],
      ['DELETE pipeline', pipeline.DELETE, { method: 'DELETE', params: { id: A.pipeline } }],
      ['POST padrao', padrao.POST, { params: { id: A.pipeline } }],
      ['POST etapa', etapas.POST, { params: { id: A.pipeline }, body: { nome: 'Invasora' } }],
      [
        'POST reordenar etapas',
        reordenarEtapas.POST,
        { params: { id: A.pipeline }, body: { ids: [A.etapa] } },
      ],
      [
        'PATCH etapa',
        etapa.PATCH,
        { method: 'PATCH', params: { id: A.etapa }, body: { nome: 'X' } },
      ],
      ['DELETE etapa', etapa.DELETE, { method: 'DELETE', params: { id: A.etapa } }],
      [
        'PATCH negocio',
        negocio.PATCH,
        { method: 'PATCH', params: { id: A.negocio }, body: { valor: 1 } },
      ],
      ['DELETE negocio', negocio.DELETE, { method: 'DELETE', params: { id: A.negocio } }],
      ['POST mover', mover.POST, { params: { id: A.negocio }, body: { etapaId: A.etapa } }],
      ['POST ganhar', ganhar.POST, { params: { id: A.negocio }, body: {} }],
      ['POST perder', perder.POST, { params: { id: A.negocio }, body: { motivo: 'x' } }],
      [
        'PATCH atividade',
        atividade.PATCH,
        { method: 'PATCH', params: { id: A.atividade }, body: { titulo: 'X' } },
      ],
      ['DELETE atividade', atividade.DELETE, { method: 'DELETE', params: { id: A.atividade } }],
      ['POST concluir', concluir.POST, { params: { id: A.atividade }, body: {} }],
      ['POST reabrir', reabrir.POST, { params: { id: A.atividade } }],
      [
        'PATCH nota',
        nota.PATCH,
        { method: 'PATCH', params: { id: A.nota }, body: { conteudo: 'X' } },
      ],
      ['DELETE nota', nota.DELETE, { method: 'DELETE', params: { id: A.nota } }],
    ]
    for (const [nome, handler, opcoes] of casos) {
      const r = await chamar(handler, { ...opcoes, token: b.token })
      expect(r.status, nome).toBe(404)
      expect(r.body.error.code, nome).toBe('NAO_ENCONTRADO')
    }
    // Reordenar serviços de B com id de A: lista não bate com os serviços de B.
    const rs = await chamar(reordenarServicos.POST, { token: b.token, body: { ids: [A.servico] } })
    expect(rs.status).toBe(400)

    expect(await retratoDeA()).toEqual(antes)
  })
})

describe('conta B não referencia dados de A', () => {
  it('criar com ids de A responde 404 e não grava nada', async () => {
    const antes = await retratoDeA()
    const contatoB = (await chamar(contatos.POST, { token: b.token, body: { nome: 'De B' } })).body
      .id
    const casos: [string, Parameters<typeof chamar>[0], unknown][] = [
      ['negócio com contato de A', negocios.POST, { contatoId: A.contato }],
      ['negócio com serviço de A', negocios.POST, { contatoId: contatoB, servicoId: A.servico }],
      ['negócio com pipeline de A', negocios.POST, { contatoId: contatoB, pipelineId: A.pipeline }],
      ['negócio com etapa de A', negocios.POST, { contatoId: contatoB, etapaId: A.etapa }],
      ['negócio com responsável de A', negocios.POST, { contatoId: contatoB, responsavelId: a.id }],
      ['contato com responsável de A', contatos.POST, { nome: 'X', responsavelId: a.id }],
      [
        'atividade no contato de A',
        atividades.POST,
        { tipo: 'tarefa', titulo: 'X', contatoId: A.contato },
      ],
      [
        'atividade no negócio de A',
        atividades.POST,
        { tipo: 'tarefa', titulo: 'X', negocioId: A.negocio },
      ],
      ['nota no contato de A', notas.POST, { conteudo: 'X', contatoId: A.contato }],
      ['nota no negócio de A', notas.POST, { conteudo: 'X', negocioId: A.negocio }],
    ]
    for (const [nome, handler, body] of casos) {
      const r = await chamar(handler, { token: b.token, body })
      expect(r.status, nome).toBe(404)
    }
    expect(await retratoDeA()).toEqual(antes)
  })

  it('o mesmo telefone pode existir em contas diferentes (sem vazar 409)', async () => {
    const r = await chamar(contatos.POST, {
      token: b.token,
      body: { nome: 'Homônimo', telefones: [{ numero: TELEFONE_A }] },
    })
    expect(r.status).toBe(201)
  })

  it('conta_id no corpo é rejeitado (nunca vem do cliente)', async () => {
    const r = await chamar(contatos.POST, {
      token: b.token,
      body: { nome: 'X', conta_id: a.contaId },
    })
    expect(r.status).toBe(400)
  })
})
