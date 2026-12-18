import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { POST as assumir } from '@/app/api/v1/atendimento/conversas/[id]/assumir/route'
import { POST as devolver } from '@/app/api/v1/atendimento/conversas/[id]/devolver/route'
import { GET as obterConversa } from '@/app/api/v1/atendimento/conversas/[id]/route'
import { PUT as definirLembretes } from '@/app/api/v1/atendimento/follow-up/[pipelineId]/route'
import { GET as listarLembretes } from '@/app/api/v1/atendimento/follow-up/route'
import { LEMBRETES_PADRAO } from '@/lib/atendimento/follow-up'
import { Bot } from '@/lib/bot/bot'
import { lerConfigBot } from '@/lib/bot/config'
import type { Evolution } from '@/lib/bot/evolution'
import { clienteServico } from '@/lib/api/supabase-servico'
import {
  cadastrar,
  chamar,
  integracaoDe,
  limpar,
  membroDe,
  sql,
  type Integracao,
  type Usuario,
} from './apoio'

// Follow-up (18/12): devolver ao bot, lembretes da Deyzi, retomada e encerramento.

class EvolutionFalsa implements Evolution {
  enviadas: { numero: string; texto: string }[] = []
  async enviarTexto(numero: string, texto: string) {
    this.enviadas.push({ numero, texto })
    return `ENVIADA-${randomUUID()}`
  }
  async baixarMidia() {
    return null
  }
}

let dono: Usuario
let integ: Integracao
const db = clienteServico()
const silencioso = { info: () => {}, warn: () => {}, error: () => {} }
const HORA = 3_600_000

function novoBot(desloca = 0) {
  const evolution = new EvolutionFalsa()
  const bot = new Bot({
    db,
    evolution,
    ia: null,
    agenda: null,
    agora: () => new Date(Date.now() + desloca),
    config: {
      ...lerConfigBot({}),
      botAtivo: true,
      instancia: integ.instancia,
      esperaMs: 0,
    },
    log: silencioso,
  })
  return { bot, evolution }
}

let seq = 0
const novoNumero = () =>
  `55969${String(Date.now()).slice(-3)}8${String(seq++ % 10000).padStart(4, '0')}`

async function conversar(bot: Bot, numero: string, ...textos: string[]) {
  let conversaId = ''
  for (const t of textos) {
    const r = await bot.receber({
      event: 'messages.upsert',
      instance: integ.instancia,
      data: {
        key: { remoteJid: `${numero}@s.whatsapp.net`, fromMe: false, id: `MSG-${randomUUID()}` },
        pushName: 'Maria Souza',
        message: { conversation: t },
      },
    })
    if (r) {
      conversaId = r.conversaId
      await bot.processar(r.conversaId)
    }
  }
  return conversaId
}

const PLANEJAMENTO = ['quero planejar minha aposentadoria', '54', '28', 'não']

/** Só o que foi para este número (outros testes deixam lembretes vencendo também). */
const para = (e: EvolutionFalsa, numero: string) =>
  e.enviadas.filter((m) => m.numero.endsWith(numero.slice(-8))).map((m) => m.texto)

/** Lead qualificado pela Deyzi, assumido pelo dono: pronto para devolver ao bot. */
async function conversaAssumida(numero = novoNumero()) {
  const { bot } = novoBot()
  const id = await conversar(bot, numero, ...PLANEJAMENTO)
  const r = await chamar(assumir, { token: dono.token, params: { id } })
  expect(r.status).toBe(200)
  return { id, numero }
}

async function followUpDe(conversaId: string) {
  const [f] = await sql<{ id: string; status: string; enviados: number; proximo_em: Date }[]>`
    select id, status, enviados, proximo_em from follow_up
    where conversa_id = ${conversaId} order by criado_em desc limit 1
  `
  return f
}

beforeAll(async () => {
  dono = await cadastrar('follow-up')
  integ = await integracaoDe(dono)
  await sql`update canal_whatsapp set nome_escritorio = 'Colares' where instancia = ${integ.instancia}`
  await sql`insert into servico (conta_id, nome) values (${dono.contaId}, 'Planejamento previdenciário')`
  const [p] = await sql<{ id: string }[]>`
    select id from pipeline where conta_id = ${dono.contaId} and padrao
  `
  await sql`
    insert into etapa (pipeline_id, nome, ordem, tipo) values
      (${p!.id}, 'Com a equipe', 100, 'aberta'),
      (${p!.id}, 'Qualificado', 101, 'aberta'),
      (${p!.id}, 'Desqualificado', 102, 'perdida')
  `
})

afterAll(limpar)

describe('devolver ao bot e lembretes', () => {
  it('devolver: conversa com a Deyzi e 1º lembrete em 24 h (padrão)', async () => {
    const { id } = await conversaAssumida()
    const antes = Date.now()
    const r = await chamar(devolver, { token: dono.token, params: { id } })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ status: 'bot', assumidaPor: null })
    const f = await followUpDe(id)
    expect(f).toMatchObject({ status: 'ativo', enviados: 0 })
    const em = f!.proximo_em.getTime() - antes
    expect(em).toBeGreaterThan(23.9 * HORA)
    expect(em).toBeLessThan(24.1 * HORA)

    const c = await chamar(obterConversa, { token: dono.token, params: { id } })
    expect(c.body.followUp).toMatchObject({ enviados: 0, total: 3 })
  })

  it('sem resposta: a Deyzi manda o lembrete com o nome; respondeu, retoma (sem agenda: equipe)', async () => {
    const { id, numero } = await conversaAssumida()
    await chamar(devolver, { token: dono.token, params: { id } })

    // Antes do prazo: nada sai.
    const cedo = novoBot(2 * HORA)
    await cedo.bot.followUps()
    expect(para(cedo.evolution, numero)).toHaveLength(0)

    const depois = novoBot(25 * HORA)
    await depois.bot.followUps()
    expect(para(depois.evolution, numero)).toEqual([
      LEMBRETES_PADRAO[0]!.texto.replace('{primeiro_nome}', 'Maria'),
    ])
    expect(await followUpDe(id)).toMatchObject({ status: 'ativo', enviados: 1 })

    const { bot, evolution } = novoBot()
    await conversar(bot, numero, 'oi, voltei')
    expect(para(evolution, numero)).toEqual([
      'Que bom ter você de volta, Maria!',
      'Vou avisar a equipe para continuar seu atendimento por aqui.',
    ])
    expect((await followUpDe(id))!.status).toBe('respondido')
    const [cv] = await sql<{ status: string; assumida_por: string | null }[]>`
      select status, assumida_por from conversa where id = ${id}
    `
    expect(cv).toEqual({ status: 'humano', assumida_por: null })
  })

  it('lembretes esgotados: conversa encerrada e atendimento Perdido ("Sem resposta aos lembretes")', async () => {
    const { id, numero } = await conversaAssumida()
    await chamar(devolver, { token: dono.token, params: { id } })
    await sql`
      update follow_up set enviados = 3, proximo_em = now() - interval '1 minute'
      where conversa_id = ${id} and status = 'ativo'
    `
    const { bot, evolution } = novoBot()
    await bot.followUps()
    expect(para(evolution, numero)).toHaveLength(0)
    expect((await followUpDe(id))!.status).toBe('esgotado')
    const [n] = await sql<{ conversa: string; negocio: string; motivo: string | null }[]>`
      select c.status as conversa, n.status as negocio, n.motivo_perda as motivo
      from conversa c join triagem t on t.conversa_id = c.id join negocio n on n.id = t.negocio_id
      where c.id = ${id}
    `
    expect(n).toEqual({
      conversa: 'encerrada',
      negocio: 'perdido',
      motivo: 'Sem resposta aos lembretes',
    })
  })

  it('assumir de novo cancela os lembretes', async () => {
    const { id, numero } = await conversaAssumida()
    await chamar(devolver, { token: dono.token, params: { id } })
    await chamar(assumir, { token: dono.token, params: { id } })
    expect((await followUpDe(id))!.status).toBe('cancelado')
    const { bot, evolution } = novoBot(25 * HORA)
    await bot.followUps()
    expect(para(evolution, numero)).toHaveLength(0)
  })

  it('só quem assumiu (ou admin) devolve', async () => {
    const { id } = await conversaAssumida()
    const membro = await membroDe(dono, 'membro-follow-up')
    const r = await chamar(devolver, { token: membro.token, params: { id } })
    expect(r.status).toBe(403)
  })
})

describe('lembretes por funil', () => {
  it('admin personaliza; membro não; desligado, devolve sem lembretes', async () => {
    const lista = await chamar(listarLembretes, { token: dono.token })
    expect(lista.status).toBe(200)
    const funil = lista.body.data[0]
    expect(funil).toMatchObject({ personalizado: false, ativo: true })
    expect(funil.lembretes).toHaveLength(3)

    const membro = await membroDe(dono, 'membro-lembretes')
    const negado = await chamar(definirLembretes, {
      token: membro.token,
      method: 'PUT',
      params: { pipelineId: funil.pipelineId },
      body: { ativo: true, lembretes: [{ horas: 2, texto: 'Oi' }] },
    })
    expect(negado.status).toBe(403)

    const ok = await chamar(definirLembretes, {
      token: dono.token,
      method: 'PUT',
      params: { pipelineId: funil.pipelineId },
      body: { ativo: true, lembretes: [{ horas: 2, texto: 'Oi, {primeiro_nome}, ainda por aí?' }] },
    })
    expect(ok.status).toBe(200)
    const { id } = await conversaAssumida()
    const antes = Date.now()
    await chamar(devolver, { token: dono.token, params: { id } })
    const f = await followUpDe(id)
    expect(f!.proximo_em.getTime() - antes).toBeLessThan(2.1 * HORA)

    await chamar(definirLembretes, {
      token: dono.token,
      method: 'PUT',
      params: { pipelineId: funil.pipelineId },
      body: { ativo: false, lembretes: [{ horas: 2, texto: 'Oi' }] },
    })
    const outra = await conversaAssumida()
    const r = await chamar(devolver, { token: dono.token, params: { id: outra.id } })
    expect(r.body.followUp).toBeNull()
    expect(r.body.status).toBe('bot')
  })
})
