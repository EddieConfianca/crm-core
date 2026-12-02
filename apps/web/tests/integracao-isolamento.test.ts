import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { GET as buscarContato } from '@/app/api/v1/integracoes/atendimento/contato/route'
import { POST as criarConversa } from '@/app/api/v1/integracoes/atendimento/conversas/route'
import { POST as gravarMensagem } from '@/app/api/v1/integracoes/atendimento/conversas/[id]/mensagens/route'
import { PATCH as atualizarTriagem } from '@/app/api/v1/integracoes/atendimento/triagens/[id]/route'
import { POST as concluirTriagem } from '@/app/api/v1/integracoes/atendimento/triagens/[id]/concluir/route'
import { POST as registrarConsentimento } from '@/app/api/v1/integracoes/atendimento/consentimentos/route'
import {
  cadastrar,
  chamar,
  integracaoDe,
  limpar,
  pipelinePadrao,
  sql,
  type Integracao,
  type Usuario,
} from './apoio'

// A chave da conta A recebe ids, números, instâncias, etapas e campos da conta B.
// Nada de B pode ser lido, criado ou alterado, e B não pode ser revelado (404, não 403).
let a: Usuario
let b: Usuario
let chaveA: Integracao
let chaveB: Integracao
const NUMERO_B = '5596987650001'
const B = {} as Record<'contato' | 'negocio' | 'conversa' | 'triagem' | 'etapa' | 'servico', string>

const conversa = (int: Integracao, numero: string, extra: Record<string, unknown> = {}) => ({
  numero,
  instancia: int.instancia,
  roteiro: 'bpc_loas',
  versaoRegras: '2026-12-01',
  etapaAtual: 'B1',
  ...extra,
})

beforeAll(async () => {
  a = await cadastrar('int-a')
  b = await cadastrar('int-b')
  chaveA = await integracaoDe(a)
  chaveB = await integracaoDe(b)
  const r = await chamar(criarConversa, { token: chaveB.chave, body: conversa(chaveB, NUMERO_B) })
  expect(r.status).toBe(201)
  B.contato = r.body.contatoId
  B.negocio = r.body.negocioId
  B.conversa = r.body.conversaId
  B.triagem = r.body.triagemId
  B.etapa = (await pipelinePadrao(b)).etapas[2]!.id
  const [s] = await sql<{ id: string }[]>`
    insert into servico (conta_id, nome) values (${b.contaId}, 'BPC de B') returning id
  `
  B.servico = s!.id
  await sql`
    insert into campo_personalizado (conta_id, entidade, nome_interno, label, tipo)
    values (${b.contaId}, 'negocio', 'campo_so_de_b', 'Campo de B', 'texto')
  `
  await chamar(gravarMensagem, {
    token: chaveB.chave,
    params: { id: B.conversa },
    body: { autor: 'cliente', conteudo: 'Mensagem de B', idExterno: 'wamid.b1' },
  })
})
afterAll(limpar)

/** Estado de B no banco (fora da RLS), para provar que nada mudou. */
async function retratoDeB() {
  return sql`
    select
      (select json_agg(c order by c.id) from contato c where conta_id = ${b.contaId}) as contatos,
      (select json_agg(n order by n.id) from negocio n where conta_id = ${b.contaId}) as negocios,
      (select json_agg(c order by c.id) from conversa c where conta_id = ${b.contaId}) as conversas,
      (select json_agg(t order by t.id) from triagem t where conta_id = ${b.contaId}) as triagens,
      (select json_agg(m order by m.id) from mensagem m where conta_id = ${b.contaId}) as mensagens,
      (select json_agg(x order by x.id) from consentimento x where conta_id = ${b.contaId}) as consentimentos,
      (select json_agg(x order by x.id) from nota x where conta_id = ${b.contaId}) as notas,
      (select json_agg(x order by x.id) from valor_campo_personalizado x where conta_id = ${b.contaId}) as valores,
      (select json_agg(x order by x.id) from uso_diario x where conta_id = ${b.contaId}) as uso,
      (select count(*) from evento where conta_id = ${b.contaId}) as eventos,
      (select count(*) from registro_auditoria where conta_id = ${b.contaId}) as auditoria
  `
}

describe('chave da conta A contra dados da conta B', () => {
  let antes: Awaited<ReturnType<typeof retratoDeB>>
  beforeAll(async () => {
    antes = await retratoDeB()
  })

  it('não acha contato de B pelo número', async () => {
    const r = await chamar(buscarContato, { token: chaveA.chave, query: { numero: NUMERO_B } })
    expect(r.status).toBe(200)
    expect(r.body).toEqual({ existe: false, contato: null, conversa: null })
  })

  it('não cria conversa no canal (instância) de B', async () => {
    const r = await chamar(criarConversa, {
      token: chaveA.chave,
      body: conversa(chaveA, '5596987650002', { instancia: chaveB.instancia }),
    })
    expect(r.status).toBe(404)
  })

  it('não usa serviço de B', async () => {
    const r = await chamar(criarConversa, {
      token: chaveA.chave,
      body: conversa(chaveA, '5596987650003', { servicoId: B.servico }),
    })
    expect(r.status).toBe(404)
  })

  it('não grava mensagem em conversa de B', async () => {
    const r = await chamar(gravarMensagem, {
      token: chaveA.chave,
      params: { id: B.conversa },
      body: { autor: 'cliente', conteudo: 'invasão' },
    })
    expect(r.status).toBe(404)
  })

  it('não lê mensagem de B pela idempotência (mesmo idExterno)', async () => {
    const minha = await chamar(criarConversa, {
      token: chaveA.chave,
      body: conversa(chaveA, '5596987650004'),
    })
    const r = await chamar(gravarMensagem, {
      token: chaveA.chave,
      params: { id: minha.body.conversaId },
      body: { autor: 'cliente', conteudo: 'minha', idExterno: 'wamid.b1' },
    })
    // idExterno é único por conta: em A ele é novo.
    expect(r.status).toBe(201)
    const [m] = await sql`select conta_id from mensagem where id = ${r.body.id}`
    expect(m!.conta_id).toBe(a.contaId)
  })

  it('não altera triagem de B', async () => {
    const r = await chamar(atualizarTriagem, {
      token: chaveA.chave,
      params: { id: B.triagem },
      method: 'PATCH',
      body: { etapaAtual: 'X' },
    })
    expect(r.status).toBe(404)
  })

  it('não conclui triagem de B', async () => {
    const r = await chamar(concluirTriagem, {
      token: chaveA.chave,
      params: { id: B.triagem },
      body: { desfecho: 'desqualificado', resumo: 'invasão' },
    })
    expect(r.status).toBe(404)
  })

  it('não move negócio de A para etapa de B, nem usa campo de B', async () => {
    const minha = await chamar(criarConversa, {
      token: chaveA.chave,
      body: conversa(chaveA, '5596987650005'),
    })
    const comEtapa = await chamar(concluirTriagem, {
      token: chaveA.chave,
      params: { id: minha.body.triagemId },
      body: { desfecho: 'reuniao', etapaId: B.etapa },
    })
    expect(comEtapa.status).toBe(404)
    const comCampo = await chamar(concluirTriagem, {
      token: chaveA.chave,
      params: { id: minha.body.triagemId },
      body: { desfecho: 'reuniao', campos: { campo_so_de_b: 'x' } },
    })
    expect(comCampo.status).toBe(400)
  })

  it('não registra consentimento em conversa de B', async () => {
    const r = await chamar(registrarConsentimento, {
      token: chaveA.chave,
      body: {
        conversaId: B.conversa,
        finalidade: 'triagem_e_contato',
        versaoTexto: 'v1',
        aceitoEm: '2026-12-02T10:00:00Z',
      },
    })
    expect(r.status).toBe(404)
  })

  it('contaId de B no corpo é recusado (400), nunca usado', async () => {
    const r = await chamar(criarConversa, {
      token: chaveA.chave,
      body: conversa(chaveA, '5596987650006', { contaId: b.contaId }),
    })
    expect(r.status).toBe(400)
  })

  it('o mesmo número de B vira contato novo em A, na conta de A', async () => {
    const r = await chamar(criarConversa, { token: chaveA.chave, body: conversa(chaveA, NUMERO_B) })
    expect(r.status).toBe(201)
    expect(r.body.contatoId).not.toBe(B.contato)
    const [c] = await sql`select conta_id from contato where id = ${r.body.contatoId}`
    expect(c!.conta_id).toBe(a.contaId)
  })

  it('nada de B mudou', async () => {
    expect(await retratoDeB()).toEqual(antes)
  })
})

describe('ids e dados de A na chave de B', () => {
  it('B não enxerga o contato que A criou com o mesmo número', async () => {
    const r = await chamar(buscarContato, { token: chaveB.chave, query: { numero: NUMERO_B } })
    expect(r.body.contato.id).toBe(B.contato)
  })

  it('Bot de outra conta na chave não autentica', async () => {
    const [c] = await sql<{ id: string }[]>`
      select id from chave_api where conta_id = ${a.contaId} limit 1
    `
    await sql`update chave_api set usuario_sistema_id = ${chaveB.botId} where id = ${c!.id}`
    const r = await chamar(buscarContato, { token: chaveA.chave, query: { numero: NUMERO_B } })
    expect(r.status).toBe(403)
    await sql`update chave_api set usuario_sistema_id = ${chaveA.botId} where id = ${c!.id}`
  })
})
