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

/**
 * Corpo do pedido de extração. Modelos que raciocinam (gpt-oss) gastam tokens pensando antes de
 * responder: com o limite curto do llama, a resposta vinha vazia. Para eles, esforço baixo, sem
 * devolver o raciocínio e um limite que cabe o raciocínio e o JSON.
 */
export function corpoExtracao(modelo: string, messages: unknown, maxTokens = 0) {
  const raciocina = /^openai\/gpt-oss/i.test(modelo)
  const limite = maxTokens > 0 ? maxTokens : raciocina ? 1024 : 60
  return {
    model: modelo,
    messages,
    temperature: 0,
    response_format: { type: 'json_object' },
    ...(raciocina
      ? { reasoning_effort: 'low', include_reasoning: false, max_completion_tokens: limite }
      : { max_tokens: limite }),
  }
}

/** JSON da resposta, tolerando texto ou cerca de código em volta. */
export function lerJsonDaResposta(texto: string): unknown {
  try {
    return JSON.parse(texto)
  } catch {
    const i = texto.indexOf('{')
    const f = texto.lastIndexOf('}')
    if (i < 0 || f <= i) throw new Error('sem JSON')
    return JSON.parse(texto.slice(i, f + 1))
  }
}

export function clienteGroq(cfg: ConfigBot): Ia | null {
  if (!cfg.groqChave) return null
  const cabecalho = { authorization: `Bearer ${cfg.groqChave}` }
  return {
    async extrair(pergunta, resposta, hoje) {
      const res = await fetch(`${URL_GROQ}/chat/completions`, {
        method: 'POST',
        headers: { ...cabecalho, 'content-type': 'application/json' },
        body: JSON.stringify(
          corpoExtracao(
            cfg.groqModelo,
            promptExtracao(pergunta, resposta, hoje),
            cfg.groqMaxTokens,
          ),
        ),
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) throw new ErroGroq(`Groq chat: HTTP ${res.status}`)
      const corpo = (await res.json()) as { choices?: { message?: { content?: string } }[] }
      const texto = corpo.choices?.[0]?.message?.content
      if (!texto) return null
      try {
        return textoDaExtracao(pergunta, lerJsonDaResposta(texto))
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
