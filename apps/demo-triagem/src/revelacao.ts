import { useEffect, useState } from 'react'
import type { Balao } from '@crmcore/juridico'

const reduzMovimento = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Pausa de "digitando..." antes de cada balão do bot, proporcional ao tamanho do texto. */
export function pausa(texto: string): number {
  if (reduzMovimento()) return 150
  return 450 + Math.min(texto.length * 15, 1400)
}

/**
 * Mostra os balões do bot um a um, com "digitando..." entre eles. Só animação:
 * a conversa já está toda calculada; aqui só se controla quantos balões aparecem.
 */
export function useRevelacao(baloes: readonly Balao[]) {
  const [mostrados, setMostrados] = useState(0)
  const total = baloes.length
  // Voltar ou recomeçar encurtam a conversa: nada a animar no que já existia.
  if (mostrados > total) setMostrados(total)
  const n = Math.min(mostrados, total)
  const proximo = baloes[n]

  useEffect(() => {
    if (!proximo) return
    const espera = proximo.autor === 'pessoa' ? 0 : pausa(proximo.texto)
    const t = setTimeout(() => setMostrados(n + 1), espera)
    return () => clearTimeout(t)
  }, [n, proximo])

  return { visiveis: baloes.slice(0, n), digitando: proximo?.autor === 'bot' }
}
