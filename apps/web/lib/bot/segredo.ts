import { timingSafeEqual } from 'node:crypto'

export { veioDoTunel } from './tunel'

/** Compara o segredo do webhook em tempo constante. Segredo vazio no servidor: nunca passa. */
export function segredoConfere(recebido: string | null, esperado: string): boolean {
  if (!esperado || !recebido) return false
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}
