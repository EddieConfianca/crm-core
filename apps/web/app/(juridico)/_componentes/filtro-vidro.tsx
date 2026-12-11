'use client'

import { useEffect } from 'react'

/**
 * Peças globais do vidro líquido (E10): o filtro SVG de refração usado em backdrop-filter
 * (só Chrome/Edge aplicam) e o brilho que segue o ponteiro, gravando a posição em
 * --vidro-x/--vidro-y da peça de vidro sob o mouse. Um ouvinte só, no documento.
 */
export function FiltroVidro() {
  useEffect(() => {
    const mover = (e: PointerEvent) => {
      const alvo = (e.target as Element | null)?.closest<HTMLElement>('.vidro, .vidro-marca')
      if (!alvo) return
      const r = alvo.getBoundingClientRect()
      alvo.style.setProperty('--vidro-x', `${e.clientX - r.left}px`)
      alvo.style.setProperty('--vidro-y', `${e.clientY - r.top}px`)
    }
    document.addEventListener('pointermove', mover, { passive: true })
    return () => document.removeEventListener('pointermove', mover)
  }, [])

  return (
    <svg aria-hidden width="0" height="0" className="pointer-events-none absolute">
      <filter id="vidro-refracao">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves={2} seed={4} />
        <feDisplacementMap
          in="SourceGraphic"
          scale={18}
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  )
}
