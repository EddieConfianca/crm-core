// Evolution API (WhatsApp não oficial, só na conta mestre): leitura do webhook
// MESSAGES_UPSERT e o cliente para responder (texto com "digitando...") e baixar áudio.

import type { ConfigBot } from './config'

export type TipoMensagem = 'texto' | 'audio' | 'imagem' | 'documento' | 'outro'

export interface MensagemRecebida {
  /** Id da mensagem no WhatsApp (idempotência). */
  id: string
  instancia: string
  /** Só dígitos, com DDI (ex.: 5596991234567). */
  numero: string
  /** Nome do perfil do WhatsApp (pushName). */
  nome: string | null
  tipo: TipoMensagem
  /** Texto, ou a legenda da foto/documento. */
  texto: string | null
  /** Veio de anúncio do Meta (Click-to-WhatsApp): a mensagem traz os dados do anúncio. */
  anuncio: boolean
}

export type LeituraWebhook = { ignorar: string } | { mensagem: MensagemRecebida }

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)

/** Tira as embalagens (mensagem temporária, visualização única, documento com legenda). */
function desembrulhar(m: Obj | null): Obj | null {
  for (let i = 0; m && i < 4; i++) {
    const dentro =
      obj(obj(m.ephemeralMessage)?.message) ??
      obj(obj(m.viewOnceMessage)?.message) ??
      obj(obj(m.viewOnceMessageV2)?.message) ??
      obj(obj(m.documentWithCaptionMessage)?.message)
    if (!dentro) return m
    m = dentro
  }
  return m
}

const IGNORADAS = [
  'reactionMessage',
  'protocolMessage',
  'pollUpdateMessage',
  'editedMessage',
  'senderKeyDistributionMessage',
  'messageContextInfo',
]

function conteudo(m: Obj): { tipo: TipoMensagem; texto: string | null } | null {
  if (str(m.conversation)) return { tipo: 'texto', texto: str(m.conversation) }
  const ext = obj(m.extendedTextMessage)
  if (ext) return { tipo: 'texto', texto: str(ext.text) }
  const botao =
    str(obj(m.buttonsResponseMessage)?.selectedDisplayText) ??
    str(obj(m.templateButtonReplyMessage)?.selectedDisplayText) ??
    str(obj(m.listResponseMessage)?.title)
  if (botao) return { tipo: 'texto', texto: botao }
  if (obj(m.audioMessage)) return { tipo: 'audio', texto: null }
  const imagem = obj(m.imageMessage)
  if (imagem) return { tipo: 'imagem', texto: str(imagem.caption) }
  const doc = obj(m.documentMessage)
  if (doc) return { tipo: 'documento', texto: str(doc.caption) }
  const video = obj(m.videoMessage)
  if (video) return { tipo: 'outro', texto: str(video.caption) }
  const chaves = Object.keys(m)
  if (chaves.length && chaves.every((k) => IGNORADAS.includes(k))) return null
  // Figurinha, contato, localização...: chega para a equipe como anexo.
  return { tipo: 'outro', texto: null }
}

/**
 * Mensagem que chega de um anúncio do Meta (Click-to-WhatsApp) traz, no contextInfo, o
 * externalAdReply (título, link e id do anúncio) e/ou conversionSource/entryPointConversionSource
 * com "ad"/"ads". Procura em qualquer nível (a Evolution muda o lugar entre versões).
 */
export function veioDeAnuncio(dados: unknown, nivel = 0): boolean {
  if (nivel > 6 || !dados || typeof dados !== 'object') return false
  for (const [k, v] of Object.entries(dados as Obj)) {
    if (k === 'externalAdReply' && v && typeof v === 'object') return true
    if (
      (k === 'conversionSource' || k === 'entryPointConversionSource') &&
      typeof v === 'string' &&
      /(^|_)ads?($|_)|ctwa/i.test(v)
    ) {
      return true
    }
    if (v && typeof v === 'object' && veioDeAnuncio(v, nivel + 1)) return true
  }
  return false
}

/** Número a partir do JID. Contatos com LID (@lid) trazem o número em outro campo. */
function numeroDe(chave: Obj, dados: Obj): string | null {
  const candidatos = [
    chave.remoteJid,
    chave.remoteJidAlt,
    chave.senderPn,
    dados.senderPn,
    chave.participantAlt,
  ]
  for (const c of candidatos) {
    const jid = str(c)
    if (jid && /@s\.whatsapp\.net$/.test(jid)) {
      const digitos = jid.split('@')[0]!.split(':')[0]!.replace(/\D/g, '')
      if (digitos.length >= 10 && digitos.length <= 15) return digitos
    }
  }
  return null
}

/**
 * Lê o corpo do webhook MESSAGES_UPSERT da Evolution v2. Ignora o que não é mensagem de uma
 * pessoa para o número do bot: grupos, status, canais, mensagens próprias, reações e edições.
 */
export function lerWebhook(corpo: unknown): LeituraWebhook {
  const c = obj(corpo)
  if (!c) return { ignorar: 'corpo inválido' }
  const evento = str(c.event)?.toLowerCase().replace(/_/g, '.')
  if (evento !== 'messages.upsert') return { ignorar: `evento ${evento ?? '?'}` }
  const instancia = str(c.instance)
  // A Evolution manda um objeto; algumas versões mandam lista com uma mensagem.
  const dados = obj(Array.isArray(c.data) ? c.data[0] : c.data)
  const chave = obj(dados?.key)
  if (!instancia || !dados || !chave) return { ignorar: 'sem dados' }

  if (chave.fromMe === true) return { ignorar: 'mensagem própria' }
  const jid = str(chave.remoteJid) ?? ''
  if (/@g\.us$|@broadcast$|@newsletter$/.test(jid) || jid.startsWith('status@')) {
    return { ignorar: 'grupo, status ou canal' }
  }
  const id = str(chave.id)
  if (!id) return { ignorar: 'sem id' }
  const numero = numeroDe(chave, dados)
  if (!numero) return { ignorar: 'sem número' }

  const m = desembrulhar(obj(dados.message))
  const lido = m && conteudo(m)
  if (!lido) return { ignorar: 'sem conteúdo' }

  return {
    mensagem: {
      id,
      instancia,
      numero,
      nome: str(dados.pushName)?.trim() ?? null,
      tipo: lido.tipo,
      texto: lido.texto?.trim() ? lido.texto.trim().slice(0, 4000) : null,
      anuncio: veioDeAnuncio(dados),
    },
  }
}

/* ------------------------------------ Cliente ------------------------------------ */

export interface Evolution {
  /** Manda um texto mostrando "digitando..." antes; devolve o id da mensagem enviada. */
  enviarTexto(numero: string, texto: string, digitandoMs: number): Promise<string | null>
  /** Manda um arquivo (PDF assinado). Opcional: fakes de teste não precisam implementar. */
  enviarDocumento?(
    numero: string,
    base64: string,
    nomeArquivo: string,
    legenda: string,
  ): Promise<string | null>
  /** Áudio da mensagem recebida, em base64. `null` se não deu para baixar. */
  baixarMidia(mensagemId: string): Promise<{ base64: string; mimetype: string } | null>
}

export class ErroEvolution extends Error {}

export function clienteEvolution(cfg: ConfigBot): Evolution {
  const pedir = async (caminho: string, corpo: unknown, timeoutMs: number) => {
    const res = await fetch(`${cfg.evolutionUrl}${caminho}/${encodeURIComponent(cfg.instancia)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: cfg.evolutionChave },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) throw new ErroEvolution(`Evolution ${caminho}: HTTP ${res.status}`)
    return (await res.json().catch(() => null)) as Obj | null
  }
  return {
    async enviarTexto(numero, texto, digitandoMs) {
      // `delay`: a Evolution mostra "digitando..." por esse tempo antes de mandar.
      const r = await pedir(
        '/message/sendText',
        { number: numero, text: texto, delay: digitandoMs },
        digitandoMs + 20_000,
      )
      return str(obj(r?.key)?.id)
    },
    async enviarDocumento(numero, base64, nomeArquivo, legenda) {
      const r = await pedir(
        '/message/sendMedia',
        {
          number: numero,
          mediatype: 'document',
          mimetype: 'application/pdf',
          media: base64,
          fileName: nomeArquivo,
          caption: legenda,
        },
        60_000,
      )
      return str(obj(r?.key)?.id)
    },
    async baixarMidia(mensagemId) {
      const r = await pedir(
        '/chat/getBase64FromMediaMessage',
        { message: { key: { id: mensagemId } }, convertToMp4: false },
        30_000,
      )
      const base64 = str(r?.base64)
      return base64 ? { base64, mimetype: str(r?.mimetype) ?? 'audio/ogg' } : null
    },
  }
}

/** "Digitando..." proporcional ao tamanho do texto: entre 1,2 s e 4 s. */
export function tempoDigitando(texto: string): number {
  return Math.round(1200 + Math.min(texto.length * 25, 2800))
}

/** Número para log: só os 4 últimos dígitos. */
export const numeroMascarado = (numero: string) => `…${numero.slice(-4)}`
