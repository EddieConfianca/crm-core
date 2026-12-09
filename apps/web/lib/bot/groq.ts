// Groq: IA só para extrair um valor de texto livre (nunca decide desfecho, CLAUDE.md regra 5)
// e Whisper para transcrever áudio. Sem GROQ_API_KEY no .env, nada disto é chamado.
// Nada da conversa vai para log.

import { promptExtracao, textoDaExtracao, type PerguntaAberta } from '@crmcore/juridico'
import type { ConfigBot } from './config'

const URL_GROQ = 'https://api.groq.com/openai/v1'

export interface Ia {
  /** Texto que o motor entende ("sim", "15/03/2025"...), ou `null` se a IA não achou. */
  extrair(pergunta: PerguntaAberta, resposta: string, hoje: string): Promise<string | null>
  /** Transcrição do áudio, ou `null` se não deu. */
  transcrever(base64: string, mimetype: string): Promise<string | null>
}

export class ErroGroq extends Error {}

export function clienteGroq(cfg: ConfigBot): Ia | null {
  if (!cfg.groqChave) return null
  const cabecalho = { authorization: `Bearer ${cfg.groqChave}` }
  return {
    async extrair(pergunta, resposta, hoje) {
      const res = await fetch(`${URL_GROQ}/chat/completions`, {
        method: 'POST',
        headers: { ...cabecalho, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: cfg.groqModelo,
          messages: promptExtracao(pergunta, resposta, hoje),
          temperature: 0,
          max_tokens: 60,
          response_format: { type: 'json_object' },
        }),
        signal: AbortSignal.timeout(10_000),
      })
      if (!res.ok) throw new ErroGroq(`Groq chat: HTTP ${res.status}`)
      const corpo = (await res.json()) as { choices?: { message?: { content?: string } }[] }
      const texto = corpo.choices?.[0]?.message?.content
      if (!texto) return null
      try {
        return textoDaExtracao(pergunta, JSON.parse(texto))
      } catch {
        return null
      }
    },
    async transcrever(base64, mimetype) {
      const tipo = mimetype.split(';')[0]!.trim() || 'audio/ogg'
      const extensao = tipo.split('/')[1]?.replace('mpeg', 'mp3') || 'ogg'
      const form = new FormData()
      form.append(
        'file',
        new Blob([Buffer.from(base64, 'base64')], { type: tipo }),
        `audio.${extensao}`,
      )
      form.append('model', cfg.groqModeloAudio)
      form.append('language', 'pt')
      form.append('response_format', 'json')
      form.append('temperature', '0')
      const res = await fetch(`${URL_GROQ}/audio/transcriptions`, {
        method: 'POST',
        headers: cabecalho,
        body: form,
        signal: AbortSignal.timeout(30_000),
      })
      if (!res.ok) throw new ErroGroq(`Groq áudio: HTTP ${res.status}`)
      const corpo = (await res.json()) as { text?: string }
      const texto = corpo.text?.trim()
      return texto ? texto.slice(0, 4000) : null
    },
  }
}
