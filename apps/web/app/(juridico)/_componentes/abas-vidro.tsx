'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

export interface Aba<T extends string | number> {
  id: T
  conteudo: React.ReactNode
}

/**
 * Abas em pílula: a pílula escura desliza até a aba escolhida com mola e estica um pouco
 * durante o trajeto (o nome AbasVidro ficou do visual de vidro de 11/12).
 */
export function AbasVidro<T extends string | number>({
  rotulo,
  abas,
  ativa,
  aoEscolher,
  compacta,
  cheia,
}: {
  rotulo: string
  abas: Aba<T>[]
  ativa: T
  aoEscolher: (id: T) => void
  compacta?: boolean
  /** Ocupa a largura toda, abas do mesmo tamanho (ex.: lista de Conversas). */
  cheia?: boolean
}) {
  const refs = useRef(new Map<T, HTMLButtonElement>())
  const [lente, setLente] = useState<{ x: number; w: number } | null>(null)
  const [esticando, setEsticando] = useState(false)

  // Mede a aba ativa a cada render (contadores mudam a largura), mas só grava se mudou.
  useLayoutEffect(() => {
    const medir = () => {
      const b = refs.current.get(ativa)
      if (!b) return
      const x = b.offsetLeft
      const w = b.offsetWidth
      setLente((l) => (l && l.x === x && l.w === w ? l : { x, w }))
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  })

  return (
    <div
      role="tablist"
      aria-label={rotulo}
      className={cn('relative flex gap-0.5 rounded-full bg-secondary p-[3px]', cheia && 'w-full')}
    >
      {lente && (
        <span
          aria-hidden
          onTransitionEnd={() => setEsticando(false)}
          className={cn(
            'absolute top-[3px] bottom-[3px] left-0 rounded-full bg-foreground transition-[translate,width,scale] duration-[600ms] ease-[var(--mola-ios)] motion-reduce:transition-none',
            esticando && 'scale-x-110 scale-y-90',
          )}
          style={{ translate: `${lente.x}px 0`, width: lente.w }}
        />
      )}
      {abas.map((a) => (
        <button
          key={a.id}
          ref={(el) => {
            if (el) refs.current.set(a.id, el)
            else refs.current.delete(a.id)
          }}
          type="button"
          role="tab"
          aria-selected={a.id === ativa}
          onClick={() => {
            if (a.id !== ativa) setEsticando(true)
            aoEscolher(a.id)
          }}
          className={cn(
            'relative z-10 rounded-full font-medium transition-colors duration-300',
            compacta ? 'h-7 px-2.5 text-[13px]' : 'h-[30px] px-3.5 text-[13px]',
            // Depois do tamanho para o padding menor vencer: com 4 abas o texto não cabia e vazava da trilha.
            // Largura pelo texto (não partes iguais): "Encerradas" não vaza da trilha.
            cheia && 'min-w-0 flex-auto px-1.5 whitespace-nowrap',
            a.id === ativa
              ? 'text-background [&_*]:!text-background/85'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {a.conteudo}
        </button>
      ))}
    </div>
  )
}
