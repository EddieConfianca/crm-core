import { createHmac, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { inicio } from '@crmcore/juridico'
import { GET as verificar, POST as webhookMeta } from '@/app/api/webhooks/meta/route'
import { POST as responder } from '@/app/api/v1/atendimento/conversas/[id]/mensagens/route'
import { GET as listar } from '@/app/api/v1/atendimento/conversas/route'
import { Bot } from '@/lib/bot/bot'
import { lerConfigBot, type ConfigBot } from '@/lib/bot/config'
import type { Evolution } from '@/lib/bot/evolution'
import { assinaturaMetaConfere, lerWebhookMeta, type CanalRede, type Meta } from '@/lib/bot/meta'
import { clienteServico } from '@/lib/api/supabase-servico'
import {
  cadastrar,
  chamar,
  integracaoDe,
  limpar,
  sql,
  type Integracao,
  type Usuario,
} from './apoio'

// Instagram e Facebook (Messenger) na caixa de Conversas (E8, 16/12).

const PAGINA = '111000111'
const INSTAGRAM = '178400000'
const ids = { paginaId: PAGINA, instagramId: INSTAGRAM }

class MetaFalsa implements Meta {
  enviadas: { canal: CanalRede; id: string; texto: string }[] = []
  async enviarTexto(canal: CanalRede, id: string, texto: string) {
    this.enviadas.push({ canal, id, texto })
    return `m_${randomUUID()}`
  }
  async digitando() {}
  async nome(canal: CanalRede) {
    return canal === 'instagram' ? 'Ana Insta' : 'Bruna Face'
  }
  async baixarMidia() {
    return null
  }
}

const evolutionParada: Evolution = {
  enviarTexto: async () => {
    throw new Error('não deveria usar o WhatsApp')
  },
  baixarMidia: async () => null,
}

function evento(objeto: 'page' | 'instagram', de: string, extra: Record<string, unknown> = {}) {
  const conta = objeto === 'page' ? PAGINA : INSTAGRAM
  return {
    object: objeto,
    entry: [
      {
        id: conta,
        time: Date.now(),
        messaging: [
          {
            sender: { id: de },
            recipient: { id: conta },
            timestamp: Date.now(),
            message: { mid: `mid.${randomUUID()}`, text: 'Oi', ...extra },
          },
        ],
      },
    ],
  }
}

let dono: Usuario
let integ: Integracao
const db = clienteServico()
const silencioso = { info: () => {}, warn: () => {}, error: () => {} }

function novoBot() {
  const meta = new MetaFalsa()
  const config: ConfigBot = {
    ...lerConfigBot({}),
    botAtivo: true,
    instancia: integ.instancia,
    chaveCifra: 'chave-de-teste-do-bot',
    esperaMs: 0,
    meta: { ...lerConfigBot({}).meta, ...ids },
  }
  const bot = new Bot({ db, evolution: evolutionParada, meta, ia: null, config, log: silencioso })
  return { bot, meta }
}

beforeAll(async () => {
  dono = await cadastrar('bot-redes')
  integ = await integracaoDe(dono)
  await sql`update canal_whatsapp set nome_escritorio = 'Colares' where instancia = ${integ.instancia}`
})
afterAll(limpar)

describe('lerWebhookMeta', () => {
  it('Messenger e Instagram: canal, conta, pessoa e texto', () => {
    const [f] = lerWebhookMeta(evento('page', 'PSID1'), ids)
    expect(f).toMatchObject({ canal: 'facebook', contaRede: PAGINA, idRede: 'PSID1', texto: 'Oi' })
    const [i] = lerWebhookMeta(evento('instagram', 'IGSID1'), ids)
    expect(i).toMatchObject({ canal: 'instagram', contaRede: INSTAGRAM, idRede: 'IGSID1' })
  })

  it('anúncio, áudio e o que ignora (eco, outra conta, Instagram não configurado)', () => {
    const [ad] = lerWebhookMeta(
      evento('page', 'P2', { referral: { source: 'ADS', ad_id: '123' } }),
      ids,
    )
    expect(ad!.anuncio).toBe(true)
    const [audio] = lerWebhookMeta(
      evento('instagram', 'I2', {
        text: undefined,
        attachments: [{ type: 'audio', payload: { url: 'https://x/a.mp4' } }],
      }),
      ids,
    )
    expect(audio).toMatchObject({ tipo: 'audio', texto: null, urlMidia: 'https://x/a.mp4' })
    expect(lerWebhookMeta(evento('page', 'P3', { is_echo: true }), ids)).toEqual([])
    expect(lerWebhookMeta(evento('page', PAGINA), ids)).toEqual([])
    expect(lerWebhookMeta(evento('page', 'P4'), { paginaId: '999', instagramId: '' })).toEqual([])
    expect(
      lerWebhookMeta(evento('instagram', 'I3'), { paginaId: PAGINA, instagramId: '' }),
    ).toEqual([])
  })

  it('assinatura HMAC do app', () => {
    const corpo = JSON.stringify(evento('page', 'P5'))
    const ok = 'sha256=' + createHmac('sha256', 'segredo').update(corpo).digest('hex')
    expect(assinaturaMetaConfere(corpo, ok, 'segredo')).toBe(true)
    expect(assinaturaMetaConfere(corpo, ok, 'outro')).toBe(false)
    expect(assinaturaMetaConfere(corpo, null, 'segredo')).toBe(false)
    expect(assinaturaMetaConfere(corpo + ' ', ok, 'segredo')).toBe(false)
  })
})

describe('bot no Instagram e no Facebook', () => {
  it('Instagram: cria contato sem telefone, conversa no canal e a Deyzi responde pela Meta', async () => {
    const { bot, meta } = novoBot()
    const pessoa = `IG-${randomUUID()}`
    const ids1 = await bot.receberMeta(evento('instagram', pessoa))
    expect(ids1).toHaveLength(1)
    await bot.processar(ids1[0]!)
    expect(meta.enviadas.length).toBeGreaterThan(0)
    expect(meta.enviadas[0]!.texto).toContain(inicio('Colares', 'Ana Insta')[0]!.split('\n')[0]!)
    expect(meta.enviadas.every((e) => e.canal === 'instagram' && e.id === pessoa)).toBe(true)

    const [c] = await sql<
      {
        canal: string
        numero_whatsapp: string | null
        nome: string
        origem: string
        detalhe: string
      }[]
    >`
      select cv.canal, cv.numero_whatsapp, ct.nome, ct.origem, ct.origem_detalhe as detalhe
      from conversa cv join contato ct on ct.id = cv.contato_id
      where cv.conta_id = ${dono.contaId} and cv.id_rede = ${pessoa}
    `
    expect(c).toMatchObject({
      canal: 'instagram',
      numero_whatsapp: null,
      nome: 'Ana Insta',
      origem: 'instagram',
      detalhe: 'Instagram (orgânico)',
    })
  })

  it('Facebook por anúncio: origem Meta Ads; mesma pessoa não abre segunda conversa', async () => {
    const { bot } = novoBot()
    const pessoa = `FB-${randomUUID()}`
    const [id1] = await bot.receberMeta(evento('page', pessoa, { referral: { source: 'ADS' } }))
    await bot.processar(id1!)
    await bot.receberMeta(evento('page', pessoa, { text: '1' }))
    const linhas = await sql<{ detalhe: string }[]>`
      select ct.origem_detalhe as detalhe from conversa cv join contato ct on ct.id = cv.contato_id
      where cv.conta_id = ${dono.contaId} and cv.id_rede = ${pessoa}
    `
    expect(linhas).toEqual([{ detalhe: 'Meta Ads (tráfego pago)' }])
  })

  it('a mesma mensagem duas vezes é gravada uma vez', async () => {
    const { bot } = novoBot()
    const e = evento('page', `FB-${randomUUID()}`)
    expect(await bot.receberMeta(e)).toHaveLength(1)
    expect(await bot.receberMeta(e)).toEqual([])
  })
})

describe('Conversas com rede', () => {
  async function conversaRede(canal: 'instagram' | 'facebook', status: string, horasAtras: number) {
    const [ct] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome, origem) values (${dono.contaId}, 'Rede', ${canal}) returning id
    `
    const [cv] = await sql<{ id: string }[]>`
      insert into conversa (conta_id, contato_id, canal, id_rede, instancia, status)
      values (${dono.contaId}, ${ct!.id}, ${canal}, ${`X-${randomUUID()}`}, ${PAGINA}, ${status}::status_conversa)
      returning id
    `
    await sql`
      insert into mensagem (conta_id, conversa_id, autor, conteudo, criado_em)
      values (${dono.contaId}, ${cv!.id}, 'cliente', 'oi', now() - ${`${horasAtras} hours`}::interval)
    `
    return cv!.id
  }

  it('lista filtra por canal e traz o canal', async () => {
    await sql`insert into conta_modulo (conta_id, modulo) values (${dono.contaId}, 'atendimento') on conflict (conta_id, modulo) do update set ativo = true`
    const r = await chamar(listar, { token: dono.token, query: { canal: 'instagram' } })
    expect(r.status).toBe(200)
    expect(r.body.data.length).toBeGreaterThan(0)
    expect(r.body.data.every((c: { canal: string }) => c.canal === 'instagram')).toBe(true)
  })

  it('responder: com o bot atendendo, 409; depois de 7 dias no Instagram, 422', async () => {
    const comBot = await conversaRede('instagram', 'bot', 1)
    const a = await chamar(responder, {
      token: dono.token,
      params: { id: comBot },
      body: { texto: 'oi' },
    })
    expect(a.status).toBe(409)
    const velha = await conversaRede('instagram', 'humano', 24 * 8)
    const b = await chamar(responder, {
      token: dono.token,
      params: { id: velha },
      body: { texto: 'oi' },
    })
    expect(b.status).toBe(422)
  })

  it('o banco exige o identificador de cada canal', async () => {
    const [ct] = await sql<{ id: string }[]>`
      insert into contato (conta_id, nome, origem) values (${dono.contaId}, 'Sem id', 'instagram') returning id
    `
    await expect(
      sql`insert into conversa (conta_id, contato_id, canal, instancia) values (${dono.contaId}, ${ct!.id}, 'instagram', 'x')`,
    ).rejects.toThrow(/conversa_identificador_por_canal/)
  })
})

describe('rota /api/webhooks/meta', () => {
  it('sem configuração: 404; verificação com token certo devolve o desafio; assinatura errada: 401', async () => {
    const antes = { ...process.env }
    try {
      delete process.env.META_APP_SECRET
      expect((await verificar(new Request('http://x/api/webhooks/meta'))).status).toBe(404)

      Object.assign(process.env, {
        META_APP_SECRET: 'segredo',
        META_VERIFY_TOKEN: 'token-verificacao',
        META_PAGE_ID: PAGINA,
        META_PAGE_TOKEN: 'token-pagina',
      })
      const ok = await verificar(
        new Request(
          'http://x/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=token-verificacao&hub.challenge=42',
        ),
      )
      expect(ok.status).toBe(200)
      expect(await ok.text()).toBe('42')
      const ruim = await verificar(
        new Request(
          'http://x/api/webhooks/meta?hub.mode=subscribe&hub.verify_token=x&hub.challenge=42',
        ),
      )
      expect(ruim.status).toBe(403)

      const corpo = JSON.stringify(evento('page', 'P9'))
      const r = await webhookMeta(
        new Request('http://x/api/webhooks/meta', {
          method: 'POST',
          body: corpo,
          headers: { 'x-hub-signature-256': 'sha256=00' },
        }),
      )
      expect(r.status).toBe(401)
    } finally {
      process.env = antes
    }
  })
})
