// Instagram e Facebook (Messenger) pela plataforma de mensagens da Meta (E8, 16/12).
// O app da Meta fica no portfólio do próprio cliente (sem Tech Provider): o webhook chega
// direto no CRM dele (/api/webhooks/meta, publicado pelo túnel) e é conferido pela assinatura
// HMAC com o segredo do app. Envio pela Página (o Instagram ligado a ela usa o mesmo token).
// Logs só com ids: nunca o texto.

import { createHmac, timingSafeEqual } from 'node:crypto'
import type { ConfigMeta } from './config'
import type { TipoMensagem } from './evolution'

export type CanalRede = 'instagram' | 'facebook'

export interface MensagemRede {
  canal: CanalRede
  /** Id da Página ou da conta do Instagram que recebeu. */
  contaRede: string
  /** Id da pessoa (PSID no Messenger, IGSID no Instagram). */
  idRede: string
  /** Id da mensagem na Meta (mid). */
  id: string
  tipo: TipoMensagem
  texto: string | null
  /** Endereço do anexo (áudio, imagem, arquivo), quando houver. */
  urlMidia: string | null
  /** Veio de anúncio ("enviar mensagem" no Instagram ou no Facebook). */
  anuncio: boolean
}

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null)
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Confere `X-Hub-Signature-256: sha256=<hmac do corpo bruto>` com o segredo do app. */
export function assinaturaMetaConfere(
  corpoBruto: string,
  cabecalho: string | null,
  segredoApp: string,
): boolean {
  if (!segredoApp || !cabecalho?.startsWith('sha256=')) return false
  const esperado = createHmac('sha256', segredoApp).update(corpoBruto, 'utf8').digest()
  const recebido = Buffer.from(cabecalho.slice(7), 'hex')
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado)
}

const TIPO_ANEXO: Record<string, TipoMensagem> = {
  audio: 'audio',
  image: 'imagem',
  video: 'outro',
  file: 'documento',
}

/** Anúncio: `referral` com source ADS ou com dados do anúncio (ads_context_data). */
function veioDeAnuncio(...refs: unknown[]): boolean {
  return refs.some((r) => {
    const o = obj(r)
    return Boolean(o && (o.source === 'ADS' || obj(o.ads_context_data) || str(o.ad_id)))
  })
}

/**
 * Lê o webhook da Meta (object `page` = Facebook, `instagram` = Instagram). Devolve só as
 * mensagens que chegaram de clientes para a Página ou o Instagram configurados; ignora eco
 * (mensagem da própria conta), leitura, reação e contas de fora.
 */
export function lerWebhookMeta(
  corpo: unknown,
  ids: Pick<ConfigMeta, 'paginaId' | 'instagramId'>,
): MensagemRede[] {
  const raiz = obj(corpo)
  const canal: CanalRede | null =
    raiz?.object === 'page' ? 'facebook' : raiz?.object === 'instagram' ? 'instagram' : null
  if (!raiz || !canal) return []
  const contaEsperada = canal === 'facebook' ? ids.paginaId : ids.instagramId
  if (!contaEsperada) return []

  const saida: MensagemRede[] = []
  for (const e of lista(raiz.entry)) {
    const entrada = obj(e)
    if (!entrada || String(entrada.id ?? '') !== contaEsperada) continue
    for (const ev of lista(entrada.messaging)) {
      const m = obj(ev)
      const de = str(obj(m?.sender)?.id)
      if (!m || !de || de === contaEsperada) continue
      const msg = obj(m.message)
      const postback = obj(m.postback)
      if (msg?.is_echo === true) continue

      let tipo: TipoMensagem = 'texto'
      let texto: string | null = null
      let urlMidia: string | null = null
      let id: string | null = null
      if (msg) {
        id = str(msg.mid)
        texto = str(msg.text)
        const anexo = obj(lista(msg.attachments)[0])
        if (!texto && anexo) {
          tipo = TIPO_ANEXO[String(anexo.type)] ?? 'outro'
          urlMidia = str(obj(anexo.payload)?.url)
        }
        // Resposta rápida: vale o texto do botão.
        texto = texto ?? str(obj(msg.quick_reply)?.payload)
      } else if (postback) {
        id = str(postback.mid) ?? `postback-${de}-${String(m.timestamp ?? '')}`
        texto = str(postback.title) ?? str(postback.payload)
      } else continue
      if (!id || (!texto && !urlMidia)) continue

      saida.push({
        canal,
        contaRede: contaEsperada,
        idRede: de,
        id,
        tipo,
        texto: texto?.trim() ? texto.trim().slice(0, 4000) : null,
        urlMidia,
        anuncio: veioDeAnuncio(m.referral, msg?.referral, postback?.referral),
      })
    }
  }
  return saida
}

/* ------------------------------------ Cliente ------------------------------------ */

export interface OpcoesEnvio {
  /**
   * Fora da janela de 24 h, só atendente humano pode responder (até 7 dias), com a marcação
   * HUMAN_AGENT. O bot sempre responde dentro da janela.
   */
  humanoForaDaJanela?: boolean
}

export interface Meta {
  enviarTexto(
    canal: CanalRede,
    idRede: string,
    texto: string,
    opcoes?: OpcoesEnvio,
  ): Promise<string | null>
  /** Mostra "digitando..." para a pessoa (falha calada). */
  digitando(canal: CanalRede, idRede: string): Promise<void>
  /** Nome da pessoa no Facebook ou no Instagram; `null` se a Meta não informar. */
  nome(canal: CanalRede, idRede: string): Promise<string | null>
  /** Baixa o anexo (áudio) em base64. */
  baixarMidia(url: string): Promise<{ base64: string; mimetype: string } | null>
}

export class ErroMeta extends Error {}

export function clienteMeta(cfg: ConfigMeta): Meta {
  const base = `https://graph.facebook.com/${cfg.versaoGraph}`
  const enviar = async (corpo: Obj) => {
    const res = await fetch(`${base}/${encodeURIComponent(cfg.paginaId)}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.tokenPagina}` },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(20_000),
    })
    const r = obj(await res.json().catch(() => null))
    if (!res.ok) {
      const erro = obj(r?.error)
      throw new ErroMeta(`Meta /messages: HTTP ${res.status} ${String(erro?.code ?? '')}`.trim())
    }
    return r
  }
  return {
    async enviarTexto(_canal, idRede, texto, opcoes) {
      const r = await enviar({
        recipient: { id: idRede },
        message: { text: texto },
        ...(opcoes?.humanoForaDaJanela
          ? { messaging_type: 'MESSAGE_TAG', tag: 'HUMAN_AGENT' }
          : { messaging_type: 'RESPONSE' }),
      })
      return str(r?.message_id)
    },
    async digitando(_canal, idRede) {
      await enviar({ recipient: { id: idRede }, sender_action: 'typing_on' }).catch(() => null)
    },
    async nome(canal, idRede) {
      const campos = canal === 'instagram' ? 'name,username' : 'first_name,last_name,name'
      const res = await fetch(`${base}/${encodeURIComponent(idRede)}?fields=${campos}`, {
        headers: { authorization: `Bearer ${cfg.tokenPagina}` },
        signal: AbortSignal.timeout(10_000),
      }).catch(() => null)
      if (!res?.ok) return null
      const p = obj(await res.json().catch(() => null))
      return (
        str(p?.name)?.trim() ||
        [str(p?.first_name), str(p?.last_name)].filter(Boolean).join(' ').trim() ||
        str(p?.username) ||
        null
      )
    },
    async baixarMidia(url) {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) })
      if (!res.ok) return null
      const bytes = Buffer.from(await res.arrayBuffer())
      return {
        base64: bytes.toString('base64'),
        mimetype: res.headers.get('content-type')?.split(';')[0] || 'audio/mp4',
      }
    },
  }
}

/** Janela de resposta da Meta para quem não é bot: 24 h normal, até 7 dias com HUMAN_AGENT. */
export const JANELA_MS = 24 * 3_600_000
export const JANELA_HUMANO_MS = 7 * 24 * 3_600_000
