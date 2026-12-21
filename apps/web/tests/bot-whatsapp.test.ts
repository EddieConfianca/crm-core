import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  BPC,
  DESFECHO_BPC,
  VERSAO_AVISO_LGPD,
  WHATSAPP,
  type PerguntaAberta,
} from '@crmcore/juridico'
import { Bot } from '@/lib/bot/bot'
import { lerConfigBot, type ConfigBot } from '@/lib/bot/config'
import { lerWebhook, type Evolution } from '@/lib/bot/evolution'
import { Fila } from '@/lib/bot/fila'
import type { Ia } from '@/lib/bot/groq'
import { segredoConfere } from '@/lib/bot/segredo'
import { veioDoTunel } from '@/lib/bot/tunel'
import { clienteServico } from '@/lib/api/supabase-servico'
import { cadastrar, integracaoDe, limpar, sql, type Integracao, type Usuario } from './apoio'

/* ------------------------------ Evolution e Groq falsos ------------------------------ */

class EvolutionFalsa implements Evolution {
  enviadas: { numero: string; texto: string }[] = []
  falhar = false
  aoEnviar: (() => Promise<void>) | null = null
  audio: { base64: string; mimetype: string } | null = null
  async enviarTexto(numero: string, texto: string) {
    if (this.falhar) throw new Error('Evolution fora do ar')
    this.enviadas.push({ numero, texto })
    await this.aoEnviar?.()
    return `ENVIADA-${randomUUID()}`
  }
  async baixarMidia() {
    return this.audio
  }
}

class IaFalsa implements Ia {
  extracoes: { pergunta: PerguntaAberta; resposta: string }[] = []
  constructor(
    private readonly respostas: Record<string, string | null> = {},
    private readonly transcricao: string | null = null,
  ) {}
  async extrair(pergunta: PerguntaAberta, resposta: string) {
    this.extracoes.push({ pergunta, resposta })
    return this.respostas[resposta] ?? null
  }
  async transcrever() {
    return this.transcricao
  }
}

/* ------------------------------------- Apoio ------------------------------------- */

let dono: Usuario
let integ: Integracao
let nomeEscritorio: string
const db = clienteServico()
const silencioso = { info: () => {}, warn: () => {}, error: () => {} }

function config(extra: Partial<ConfigBot> = {}): ConfigBot {
  return {
    ...lerConfigBot({}),
    botAtivo: true,
    segredo: 'segredo-de-teste',
    instancia: integ.instancia,
    chaveCifra: 'chave-de-teste-do-bot',
    esperaMs: 0,
    ...extra,
  }
}

function novoBot(extra: Partial<ConfigBot> = {}, ia: Ia | null = null) {
  const evolution = new EvolutionFalsa()
  const bot = new Bot({ db, evolution, ia, config: config(extra), log: silencioso })
  return { bot, evolution }
}

let seq = 0
const novoNumero = () =>
  `55969${String(Date.now()).slice(-4)}${String(seq++ % 10000).padStart(4, '0')}`

function webhook(
  numero: string,
  message: Record<string, unknown>,
  extra: { id?: string; nome?: string; fromMe?: boolean; jid?: string; instancia?: string } = {},
) {
  return {
    event: 'messages.upsert',
    instance: extra.instancia ?? integ.instancia,
    data: {
      key: {
        remoteJid: extra.jid ?? `${numero}@s.whatsapp.net`,
        fromMe: extra.fromMe ?? false,
        id: extra.id ?? `MSG-${randomUUID()}`,
      },
      pushName: extra.nome ?? 'Maria',
      message,
    },
  }
}
const texto = (numero: string, t: string, extra?: Parameters<typeof webhook>[2]) =>
  webhook(numero, { conversation: t }, extra)

/** Manda as mensagens uma a uma e responde depois de cada uma (como se a espera acabasse). */
async function conversar(bot: Bot, numero: string, ...textos: string[]) {
  let conversaId = ''
  for (const t of textos) {
    const r = await bot.receber(texto(numero, t))
    if (r) {
      conversaId = r.conversaId
      await bot.processar(r.conversaId)
    }
  }
  return conversaId
}

async function conversaDe(numero: string) {
  const [c] = await sql<{ id: string; status: string; contato_id: string }[]>`
    select id, status, contato_id from conversa
    where conta_id = ${dono.contaId} and numero_whatsapp = ${numero}
  `
  return c
}

async function mensagensDe(conversaId: string) {
  return sql<{ autor: string; conteudo: string | null; autor_usuario_id: string | null }[]>`
    select autor, conteudo, autor_usuario_id from mensagem
    where conversa_id = ${conversaId} order by criado_em
  `
}

beforeAll(async () => {
  dono = await cadastrar('bot')
  integ = await integracaoDe(dono)
  // Nome com que o bot se apresenta: o do canal da conta (o seed da conta mestre preenche).
  nomeEscritorio = 'Colares Assessoria Jurídica'
  await sql`update canal_whatsapp set nome_escritorio = ${nomeEscritorio} where instancia = ${integ.instancia}`
  await sql`
    insert into servico (conta_id, nome) values
      (${dono.contaId}, 'BPC/LOAS'), (${dono.contaId}, 'Salário-maternidade')
  `
  // Etapas do funil da conta mestre que o bot usa (o signup só cria o funil genérico).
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

/* ------------------------------------- Webhook ------------------------------------- */

describe('lerWebhook', () => {
  const n = '5596991234567'

  it('texto simples e texto estendido', () => {
    expect(lerWebhook(texto(n, 'Oi'))).toMatchObject({
      mensagem: { numero: n, nome: 'Maria', tipo: 'texto', texto: 'Oi' },
    })
    expect(lerWebhook(webhook(n, { extendedTextMessage: { text: 'Olá' } }))).toMatchObject({
      mensagem: { tipo: 'texto', texto: 'Olá' },
    })
  })

  it('anúncio do Meta (Click-to-WhatsApp): marca a mensagem como vinda de anúncio', () => {
    const anuncio = webhook(n, {
      extendedTextMessage: {
        text: 'Olá! Quero saber mais',
        contextInfo: {
          externalAdReply: { title: 'Salário-maternidade', sourceType: 'ad', sourceId: '1' },
          conversionSource: 'FB_Ads',
        },
      },
    })
    expect(lerWebhook(anuncio)).toMatchObject({ mensagem: { anuncio: true } })
    expect(lerWebhook(texto(n, 'Oi'))).toMatchObject({ mensagem: { anuncio: false } })
  })

  it('áudio, imagem com legenda e documento', () => {
    expect(lerWebhook(webhook(n, { audioMessage: { seconds: 3 } }))).toMatchObject({
      mensagem: { tipo: 'audio', texto: null },
    })
    expect(lerWebhook(webhook(n, { imageMessage: { caption: 'meu laudo' } }))).toMatchObject({
      mensagem: { tipo: 'imagem', texto: 'meu laudo' },
    })
    expect(lerWebhook(webhook(n, { documentMessage: { fileName: 'a.pdf' } }))).toMatchObject({
      mensagem: { tipo: 'documento' },
    })
  })

  it('ignora grupos, status, mensagens do próprio número, reações e outros eventos', () => {
    expect(lerWebhook(texto(n, 'oi', { jid: '1203630@g.us' }))).toHaveProperty('ignorar')
    expect(lerWebhook(texto(n, 'oi', { jid: 'status@broadcast' }))).toHaveProperty('ignorar')
    expect(lerWebhook(texto(n, 'oi', { fromMe: true }))).toHaveProperty('ignorar')
    expect(lerWebhook(webhook(n, { reactionMessage: { text: '👍' } }))).toHaveProperty('ignorar')
    expect(lerWebhook({ event: 'connection.update', data: {} })).toHaveProperty('ignorar')
    expect(lerWebhook(null)).toHaveProperty('ignorar')
  })
})

describe('proteção da rota interna', () => {
  it('pedido pelo túnel da Cloudflare', () => {
    expect(veioDoTunel(new Headers({ 'cf-connecting-ip': '1.2.3.4' }))).toBe(true)
    expect(veioDoTunel(new Headers({ 'cf-ray': 'abc' }))).toBe(true)
    expect(veioDoTunel(new Headers({ 'content-type': 'application/json' }))).toBe(false)
  })

  it('segredo', () => {
    expect(segredoConfere('abc', 'abc')).toBe(true)
    expect(segredoConfere('abd', 'abc')).toBe(false)
    expect(segredoConfere('abcd', 'abc')).toBe(false)
    expect(segredoConfere(null, 'abc')).toBe(false)
    expect(segredoConfere('', '')).toBe(false)
  })
})

describe('middleware', () => {
  it('/api/interno pelo túnel: 404; pela rede interna: segue para a rota', async () => {
    const { NextRequest } = await import('next/server')
    const { middleware } = await import('@/middleware')
    const url = 'http://app:3000/api/interno/whatsapp?segredo=x'
    const pelaCloudflare = new NextRequest(url, { method: 'POST', headers: { 'cf-ray': '1' } })
    expect((await middleware(pelaCloudflare)).status).toBe(404)
    const interno = await middleware(new NextRequest(url, { method: 'POST' }))
    expect(interno.headers.get('x-middleware-next')).toBe('1')
  })
})

describe('rota POST /api/interno/whatsapp', () => {
  let POST: (req: Request) => Promise<Response>
  beforeAll(async () => {
    process.env.BOT_WEBHOOK_SEGREDO = 'segredo-da-rota'
    process.env.BOT_ATIVO = 'false'
    process.env.EVOLUTION_INSTANCIA = integ.instancia
    ;({ POST } = await import('@/app/api/interno/whatsapp/route'))
  })
  const pedir = (segredo: string | null, headers: Record<string, string> = {}, corpo?: unknown) =>
    POST(
      new Request(`http://app:3000/api/interno/whatsapp${segredo ? `?segredo=${segredo}` : ''}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(corpo ?? texto('5596990000001', 'oi')),
      }),
    )

  it('pelo túnel: 404', async () => {
    const r = await pedir('segredo-da-rota', { 'cf-connecting-ip': '1.2.3.4' })
    expect(r.status).toBe(404)
  })

  it('sem segredo ou segredo errado: 401 no formato da API', async () => {
    expect((await pedir(null)).status).toBe(401)
    const r = await pedir('errado')
    expect(r.status).toBe(401)
    expect((await r.json()).error.code).toBe('NAO_AUTENTICADO')
  })

  it('com o segredo (na URL ou no cabeçalho): registra; bot desligado não responde', async () => {
    const numero = novoNumero()
    const r = await pedir('segredo-da-rota', {}, texto(numero, 'Oi'))
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true, responder: false })
    const r2 = await pedir(null, { authorization: 'Bearer segredo-da-rota' }, texto(numero, 'Oi 2'))
    expect(r2.status).toBe(200)
    const c = await conversaDe(numero)
    expect(c?.status).toBe('humano')
    expect((await mensagensDe(c!.id)).map((m) => m.conteudo)).toEqual(['Oi', 'Oi 2'])
  })
})

/* ------------------------------------- Fila ------------------------------------- */

describe('Fila', () => {
  it('junta mensagens seguidas e não roda a mesma conversa duas vezes ao mesmo tempo', async () => {
    const chamadas: string[] = []
    let rodando = 0
    let maximo = 0
    const fila = new Fila(30, async (c) => {
      rodando++
      maximo = Math.max(maximo, rodando)
      chamadas.push(c)
      await new Promise((r) => setTimeout(r, 20))
      rodando--
    })
    fila.agendar('a')
    fila.agendar('a')
    fila.agendar('b')
    await new Promise((r) => setTimeout(r, 10))
    fila.agendar('a')
    await fila.ociosa()
    expect(chamadas.sort()).toEqual(['a', 'b'])
    void fila.rodar('c')
    void fila.rodar('c')
    await fila.ociosa()
    expect(maximo).toBeLessThanOrEqual(2)
    expect(chamadas.filter((c) => c === 'c')).toHaveLength(2)
  })
})

/* ------------------------------------- Bot ------------------------------------- */

describe('bot de triagem', () => {
  let bot: Bot
  let evolution: EvolutionFalsa
  beforeEach(() => {
    ;({ bot, evolution } = novoBot())
  })

  it('conversa inteira do BPC sem laudo: CRM, tarefa de retorno, consentimento e laudo cifrado', async () => {
    const numero = novoNumero()
    const conversaId = await conversar(
      bot,
      numero,
      'Oi, bom dia',
      'autismo',
      'sim',
      'não',
      'não',
      '1',
      'não',
      '800',
      'sim',
      'não',
    )
    const textos = evolution.enviadas.map((e) => e.texto)
    // Recepção de 21/12: um balão só com o cumprimento, a pergunta e o aviso LGPD.
    expect(textos[0]).toMatch(new RegExp(`^Oi.*Sou a Deyzi, da ${nomeEscritorio}`))
    expect(textos[0]).toContain('(LGPD).')
    expect(textos.some((t) => t.includes(BPC.b1Mae[0]!))).toBe(true)
    expect(textos.slice(-DESFECHO_BPC.sem_laudo.length)).toEqual([...DESFECHO_BPC.sem_laudo])
    expect(new Set(evolution.enviadas.map((e) => e.numero))).toEqual(new Set([numero]))

    // Tudo que o bot mandou ficou gravado como mensagem do Bot.
    const msgs = await mensagensDe(conversaId)
    expect(msgs.filter((m) => m.autor === 'bot').map((m) => m.conteudo)).toEqual(textos)
    expect(new Set(msgs.filter((m) => m.autor === 'bot').map((m) => m.autor_usuario_id))).toEqual(
      new Set([integ.botId]),
    )

    const [t] = await sql<
      { desfecho: string; motivo_desfecho: string; negocio_id: string; roteiro: string }[]
    >`select desfecho, motivo_desfecho, negocio_id, roteiro from triagem where conversa_id = ${conversaId}`
    expect(t).toMatchObject({ desfecho: 'desqualificado', roteiro: 'bpc_loas' })
    expect(t!.motivo_desfecho).toContain('sem_laudo')

    const [n] = await sql<
      {
        etapa: string
        servico: string | null
        origem: string | null
        motivo_perda: string | null
        status: string
      }[]
    >`
      select e.nome as etapa, s.nome as servico, ct.origem_detalhe as origem, n.motivo_perda,
        n.status
      from negocio n join etapa e on e.id = n.etapa_id left join servico s on s.id = n.servico_id
      join contato ct on ct.id = n.contato_id
      where n.id = ${t!.negocio_id}
    `
    // Perdido na etapa Desqualificado, com o motivo do desfecho como motivo da perda.
    expect(n).toMatchObject({
      etapa: 'Desqualificado',
      status: 'perdido',
      servico: 'BPC/LOAS',
      origem: 'WhatsApp (orgânico)',
    })
    expect(n!.motivo_perda).toBe(t!.motivo_desfecho)
    const [nota] = await sql<{ conteudo: string }[]>`
      select conteudo from nota where negocio_id = ${t!.negocio_id}
    `
    expect(nota?.conteudo).toContain('Resultado: Desqualificado')

    const tarefas = await sql<{ titulo: string; criado_por: string; data_vencimento: Date }[]>`
      select titulo, criado_por, data_vencimento from atividade where negocio_id = ${t!.negocio_id}
    `
    expect(tarefas).toHaveLength(1)
    expect(tarefas[0]!.titulo).toMatch(/retorno/i)
    expect(tarefas[0]!.criado_por).toBe(integ.botId)
    const dias = (tarefas[0]!.data_vencimento.getTime() - Date.now()) / 86_400_000
    expect(dias).toBeGreaterThan(58)
    expect(dias).toBeLessThan(61)

    const [cons] = await sql<{ versao_texto: string }[]>`
      select versao_texto from consentimento where conversa_id = ${conversaId}
    `
    expect(cons?.versao_texto).toBe(VERSAO_AVISO_LGPD)

    // Laudo só cifrado; nunca no estado do bot nem nos campos da triagem.
    const c = await conversaDe(numero)
    const sens = await sql<{ tipo: string; valor_cifrado: string }[]>`
      select tipo, valor_cifrado from dado_sensivel where contato_id = ${c!.contato_id}
    `
    expect(sens.map((s) => s.tipo)).toEqual(['laudo'])
    expect(sens[0]!.valor_cifrado).not.toMatch(/autismo/)
    const [aberto] = await sql<{ v: string }[]>`
      select extensions.pgp_sym_decrypt(extensions.dearmor(${sens[0]!.valor_cifrado}),
        'chave-de-teste-do-bot') as v
    `
    expect(aberto!.v).toBe('autismo: não')
    const [e] = await sql<{ estado: string }[]>`
      select estado::text from estado_bot where conversa_id = ${conversaId}
    `
    expect(e!.estado).not.toMatch(/temLaudo/)

    // Mensagem depois do desfecho: avisa e passa para a equipe; depois, silêncio.
    evolution.enviadas = []
    await conversar(bot, numero, 'obrigada!', 'mais uma coisa')
    expect(evolution.enviadas.map((x) => x.texto)).toEqual([...WHATSAPP.depoisDoDesfecho])
    expect((await conversaDe(numero))!.status).toBe('humano')
  })

  it('sem nome no WhatsApp: pede o nome e dá nome ao contato', async () => {
    const numero = novoNumero()
    const r = await bot.receber(texto(numero, 'oi', { nome: '🌸' }))
    await bot.processar(r!.conversaId)
    expect(evolution.enviadas.map((e) => e.texto)).toEqual([...WHATSAPP.pedirNome(nomeEscritorio)])
    const r2 = await bot.receber(texto(numero, 'meu nome é joana silva', { nome: '🌸' }))
    await bot.processar(r2!.conversaId)
    expect(
      evolution.enviadas.some((e) => e.texto.startsWith(WHATSAPP.agradecerNome('Joana Silva'))),
    ).toBe(true)
    const [ct] = await sql<{ nome: string }[]>`
      select ct.nome from contato ct join conversa c on c.contato_id = ct.id
      where c.id = ${r!.conversaId}
    `
    expect(ct!.nome).toBe('Joana Silva')
  })

  it('mensagens seguidas: uma resposta só, com tudo junto', async () => {
    const numero = novoNumero()
    const r = await bot.receber(texto(numero, 'Oi'))
    await bot.receber(texto(numero, 'é sobre autismo do meu filho'))
    await bot.processar(r!.conversaId)
    const textos = evolution.enviadas.map((e) => e.texto)
    expect(textos.some((t) => t.includes(BPC.b1Mae[0]!))).toBe(true)
    expect(textos.some((t) => t.includes('Como posso te chamar'))).toBe(false)
    evolution.enviadas = []
    await bot.processar(r!.conversaId)
    expect(evolution.enviadas).toEqual([])
  })

  it('idempotência: a mesma mensagem duas vezes é gravada e respondida uma vez', async () => {
    const numero = novoNumero()
    const id = `MSG-${randomUUID()}`
    const r = await bot.receber(texto(numero, 'Oi', { id }))
    expect(await bot.receber(texto(numero, 'Oi', { id }))).toBeNull()
    // Outro processo (app reiniciado): quem barra é o banco.
    expect(await novoBot().bot.receber(texto(numero, 'Oi', { id }))).toBeNull()
    await bot.processar(r!.conversaId)
    const msgs = await mensagensDe(r!.conversaId)
    expect(msgs.filter((m) => m.autor === 'cliente')).toHaveLength(1)
  })

  it('quem já é cliente: registra, conversa com a equipe e bot calado', async () => {
    const numero = novoNumero()
    const [ct] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome, criado_por) values (${dono.contaId}, 'Cliente Antigo', ${dono.id})
      returning id
    `
    await sql`
      insert into telefone_contato (conta_id, contato_id, ddd, telefone_normalizado, telefone_original, principal)
      values (${dono.contaId}, ${ct!.id}, ${numero.slice(2, 4)}, ${numero.slice(4)}, ${numero}, true)
    `
    expect(await bot.receber(texto(numero, 'Oi, sou eu de novo'))).toBeNull()
    const c = await conversaDe(numero)
    expect(c).toMatchObject({ status: 'humano', contato_id: ct!.id })
    expect(evolution.enviadas).toEqual([])
  })

  it('resultado "humano": atendimento vai para Com a equipe, com resumo e motivo', async () => {
    const numero = novoNumero()
    const conversaId = await conversar(
      bot,
      numero,
      'Oi',
      'maternidade',
      'grávida',
      '20/05/2027',
      's',
      'não lembro',
    )
    const [n] = await sql<{ etapa: string; status: string; servico: string; motivo: string }[]>`
      select e.nome as etapa, n.status, s.nome as servico, t.motivo_desfecho as motivo
      from triagem t join negocio n on n.id = t.negocio_id join etapa e on e.id = n.etapa_id
      join servico s on s.id = n.servico_id
      where t.conversa_id = ${conversaId}
    `
    expect(n).toMatchObject({
      etapa: 'Com a equipe',
      status: 'aberto',
      servico: 'Salário-maternidade',
    })
    expect(n!.motivo).toContain('gestante_sem_data_demissao')
    const notas = await sql`
      select 1 from nota no join triagem t on t.negocio_id = no.negocio_id
      where t.conversa_id = ${conversaId}
    `
    expect(notas).toHaveLength(1)
  })

  it('planejamento previdenciário (opção 3): 3 perguntas, qualificado e tarefa de contato hoje', async () => {
    const numero = novoNumero()
    const conversaId = await conversar(bot, numero, 'Oi', '3', '54', '28', 'não')
    const [n] = await sql<
      {
        etapa: string
        status: string
        servico: string | null
        negocio_id: string
        campos: Record<string, unknown>
      }[]
    >`
      select e.nome as etapa, n.status, s.nome as servico, n.id as negocio_id, t.campos
      from triagem t join negocio n on n.id = t.negocio_id join etapa e on e.id = n.etapa_id
      left join servico s on s.id = n.servico_id
      where t.conversa_id = ${conversaId}
    `
    expect(n).toMatchObject({ etapa: 'Qualificado', status: 'aberto' })
    expect(n!.campos).toMatchObject({
      idade: '54 anos',
      tempoContribuicaoEstimado: '28 anos',
      servidorPublico: false,
    })
    const tarefas = await sql<{ titulo: string; data_vencimento: Date }[]>`
      select titulo, data_vencimento from atividade where negocio_id = ${n!.negocio_id}
    `
    expect(tarefas.map((t) => t.titulo)).toEqual(['Entrar em contato: planejamento previdenciário'])
    const horas = Math.abs(tarefas[0]!.data_vencimento.getTime() - Date.now()) / 3_600_000
    expect(horas).toBeLessThan(24)
    expect(evolution.enviadas.at(-1)?.texto).toContain('Qual o melhor dia e horário pra você?')
  })

  it('abandono no meio: lead em triagem com as respostas que deu', async () => {
    const numero = novoNumero()
    const conversaId = await conversar(bot, numero, 'Oi', 'autismo', 'sim', 'não')
    const [n] = await sql<{ etapa: string; status: string; desfecho: string; campos: unknown }[]>`
      select e.nome as etapa, n.status, t.desfecho, t.campos
      from triagem t join negocio n on n.id = t.negocio_id join etapa e on e.id = n.etapa_id
      where t.conversa_id = ${conversaId}
    `
    expect(n).toMatchObject({ etapa: 'Novo', status: 'aberto', desfecho: 'em_andamento' })
    expect(Object.keys(n!.campos as object).length).toBeGreaterThan(0)
  })

  it('bot desligado (BOT_ATIVO=false): registra e não responde', async () => {
    const { bot: desligado, evolution: ev } = novoBot({ botAtivo: false })
    const numero = novoNumero()
    expect(await desligado.receber(texto(numero, 'Oi', { nome: 'Ana Souza' }))).toBeNull()
    const c = await conversaDe(numero)
    expect(c?.status).toBe('humano')
    // Mesmo com o bot desligado, o contato novo já vira lead: nome do perfil, telefone e origem.
    const [ct] = await sql<{ nome: string; origem: string; origem_detalhe: string; tel: string }[]>`
      select ct.nome, ct.origem, ct.origem_detalhe, t.telefone_normalizado as tel
      from contato ct join telefone_contato t on t.contato_id = ct.id where ct.id = ${c!.contato_id}
    `
    expect(ct).toEqual({
      nome: 'Ana Souza',
      origem: 'whatsapp',
      origem_detalhe: 'WhatsApp (orgânico)',
      tel: numero.slice(4),
    })
    await desligado.processar(c!.id)
    expect(ev.enviadas).toEqual([])
  })

  it('Assumir cala o bot, mesmo no meio das respostas', async () => {
    const numero = novoNumero()
    const r = await bot.receber(texto(numero, 'Oi'))
    let enviadas = 0
    evolution.aoEnviar = async () => {
      if (++enviadas === 1)
        await sql`update conversa set status = 'humano' where id = ${r!.conversaId}`
    }
    await bot.processar(r!.conversaId)
    expect(evolution.enviadas).toHaveLength(1)
    evolution.aoEnviar = null
    const r2 = await bot.receber(texto(numero, 'autismo'))
    expect(r2).toBeNull()
    await bot.processar(r!.conversaId)
    expect(evolution.enviadas).toHaveLength(1)
  })

  it('outra instância, grupo e mensagem própria: ignorados', async () => {
    const numero = novoNumero()
    expect(await bot.receber(texto(numero, 'Oi', { instancia: 'outra' }))).toBeNull()
    expect(await bot.receber(texto(numero, 'Oi', { jid: '120363@g.us' }))).toBeNull()
    expect(await bot.receber(texto(numero, 'Oi', { fromMe: true }))).toBeNull()
    expect(await conversaDe(numero)).toBeUndefined()
  })

  it('limite por número: passou de 20 por minuto, ignora', async () => {
    const numero = novoNumero()
    let aceitas = 0
    for (let i = 0; i < 22; i++) if (await bot.receber(texto(numero, `oi ${i}`))) aceitas++
    expect(aceitas).toBe(20)
  })

  it('CPF na mensagem: mascarado na conversa e guardado cifrado', async () => {
    const numero = novoNumero()
    const r = await bot.receber(texto(numero, 'meu cpf é 529.982.247-25'))
    const msgs = await mensagensDe(r!.conversaId)
    expect(msgs[0]!.conteudo).toBe('meu cpf é [CPF]')
    const c = await conversaDe(numero)
    const sens = await sql<{ tipo: string; valor_cifrado: string }[]>`
      select tipo, valor_cifrado from dado_sensivel where contato_id = ${c!.contato_id}
    `
    expect(sens.map((s) => s.tipo)).toEqual(['cpf'])
    expect(sens[0]!.valor_cifrado).not.toContain('529')
  })

  it('áudio sem chave do Groq: pede para escrever', async () => {
    const numero = novoNumero()
    const r = await bot.receber(texto(numero, 'Oi'))
    await bot.processar(r!.conversaId)
    evolution.enviadas = []
    await bot.receber(webhook(numero, { audioMessage: { seconds: 4 } }))
    await bot.processar(r!.conversaId)
    expect(evolution.enviadas.map((e) => e.texto)).toEqual([...WHATSAPP.audioSemTranscricao])
  })

  it('áudio com Groq: transcreve e segue a conversa', async () => {
    const ia = new IaFalsa({}, 'é sobre o autismo do meu filho')
    const { bot: comIa, evolution: ev } = novoBot({}, ia)
    ev.audio = { base64: 'AAAA', mimetype: 'audio/ogg' }
    const numero = novoNumero()
    const r = await comIa.receber(texto(numero, 'Oi'))
    await comIa.processar(r!.conversaId)
    ev.enviadas = []
    await comIa.receber(webhook(numero, { audioMessage: { seconds: 4 } }))
    await comIa.processar(r!.conversaId)
    expect(ev.enviadas.some((e) => e.texto.includes(BPC.b1Mae[0]!))).toBe(true)
    const msgs = await mensagensDe(r!.conversaId)
    expect(msgs.find((m) => m.conteudo === 'é sobre o autismo do meu filho')).toBeTruthy()
  })

  it('texto livre que as palavras-chave não entendem: a IA extrai e o motor decide', async () => {
    const ia = new IaFalsa({ 'pode crer, moço': 'sim' })
    const { bot: comIa, evolution: ev } = novoBot({}, ia)
    const numero = novoNumero()
    await conversar(comIa, numero, 'Oi', 'autismo')
    const antes = ev.enviadas.length
    await conversar(comIa, numero, 'pode crer, moço')
    expect(ia.extracoes).toHaveLength(1)
    expect(ia.extracoes[0]!.pergunta.esperado).toEqual({ tipo: 'simNao' })
    expect(ev.enviadas.slice(antes).map((e) => e.texto)).not.toContain(
      expect.stringMatching(/não entendi/i),
    )
  })

  it('erro na Evolution: tenta avisar, passa para a equipe e não responde mais', async () => {
    const numero = novoNumero()
    const r = await bot.receber(texto(numero, 'Oi'))
    evolution.falhar = true
    await bot.processar(r!.conversaId)
    expect((await conversaDe(numero))!.status).toBe('humano')
    evolution.falhar = false
    expect(await bot.receber(texto(numero, 'alô?'))).toBeNull()
    await bot.processar(r!.conversaId)
    expect(evolution.enviadas).toEqual([])
  })
})
