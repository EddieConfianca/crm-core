import { ApiError } from './erros'

// Limite de tentativas em memória (janela deslizante). O piloto roda um único processo do app
// (PC do escritório); com mais de uma instância, trocar por um contador no banco ou no Redis.

const tentativas = new Map<string, number[]>()

/**
 * Conta uma tentativa para `chave`. Passou de `max` dentro de `janelaMs`: 429 RATE_LIMIT.
 * A mensagem não diz qual limite estourou (IP ou e-mail).
 */
export function limitar(chave: string, max: number, janelaMs: number): void {
  const agora = Date.now()
  const recentes = (tentativas.get(chave) ?? []).filter((t) => agora - t < janelaMs)
  if (recentes.length >= max) {
    tentativas.set(chave, recentes)
    throw new ApiError('RATE_LIMIT', 'Muitas tentativas. Espere alguns minutos e tente de novo.')
  }
  recentes.push(agora)
  tentativas.set(chave, recentes)
  if (tentativas.size > 10_000) limparVencidas(agora)
}

function limparVencidas(agora: number) {
  // Janela máxima usada nas rotas: 1 hora.
  for (const [k, ts] of tentativas) {
    if (ts.every((t) => agora - t > 3_600_000)) tentativas.delete(k)
  }
}

/** Só para testes. */
export function zerarLimites(): void {
  tentativas.clear()
}

/**
 * IP de quem chamou. Atrás do Cloudflare Tunnel vale `cf-connecting-ip` (a Cloudflare
 * sobrescreve); as portas do app só escutam em 127.0.0.1, então não dá para forjar de fora.
 */
export function ipDe(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim()
  if (cf) return cf
  const xff = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return xff || 'desconhecido'
}

export const MINUTO = 60_000
