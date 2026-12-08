'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { estiloCampo } from './campos'

/**
 * Nome editável no lugar (Configurações): Enter ou sair do campo salva, Esc desfaz.
 * Vazio volta ao valor anterior.
 */
export function CampoEmLinha({
  valor,
  aoSalvar,
  rotulo,
  className,
  maximo = 80,
  autoFocus,
  disabled,
}: {
  valor: string
  aoSalvar: (novo: string) => void
  rotulo: string
  className?: string
  maximo?: number
  autoFocus?: boolean
  disabled?: boolean
}) {
  const [texto, setTexto] = useState(valor)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => setTexto(valor), [valor])

  const salvar = () => {
    const t = texto.trim()
    if (!t) return setTexto(valor)
    if (t !== valor) aoSalvar(t)
  }

  return (
    <input
      ref={ref}
      aria-label={rotulo}
      value={texto}
      maxLength={maximo}
      autoFocus={autoFocus}
      disabled={disabled}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={salvar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          ref.current?.blur()
        } else if (e.key === 'Escape') {
          setTexto(valor)
          requestAnimationFrame(() => ref.current?.blur())
        }
      }}
      className={cn(
        estiloCampo,
        'border-transparent bg-transparent font-medium shadow-none hover:border-input focus-visible:bg-field',
        className,
      )}
    />
  )
}

/**
 * Reordenar arrastando (HTML5): devolve as props de cada item e chama `aoSoltar` com os ids
 * na ordem nova. Teclado: o menu de cada item tem "Subir" e "Descer" (fica com quem usa).
 */
export function useArrastar(ids: string[], aoSoltar: (ids: string[]) => void) {
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const props = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
      setArrastando(id)
    },
    onDragOver: (e: React.DragEvent) => {
      if (!arrastando) return
      e.preventDefault()
      setSobre(id)
    },
    onDragEnd: () => {
      setArrastando(null)
      setSobre(null)
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault()
      const de = arrastando
      setArrastando(null)
      setSobre(null)
      if (!de || de === id) return
      aoSoltar(mover(ids, de, ids.indexOf(id)))
    },
    'data-arrastando': arrastando === id || undefined,
    'data-sobre': (sobre === id && arrastando !== id) || undefined,
  })
  return {
    props,
    mover: (id: string, passo: -1 | 1) => {
      const i = ids.indexOf(id)
      const destino = i + passo
      if (destino < 0 || destino >= ids.length) return
      aoSoltar(mover(ids, id, destino))
    },
  }
}

function mover(ids: string[], id: string, destino: number): string[] {
  const resto = ids.filter((x) => x !== id)
  resto.splice(destino, 0, id)
  return resto
}
