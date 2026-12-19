'use client'

import { useMemo } from 'react'
import { tema, variaveisDoTema } from '@/lib/tema'
import { useConta } from '../_lib/consultas'

/**
 * Aplica a cor do Kit de Marca da conta em todas as telas: troca as variáveis CSS da marca
 * (--primary, --accent…) no tema claro. Os valores saem de lib/tema (só hexadecimais e rgb
 * calculados), nunca de texto livre.
 */
export function TemaDaConta() {
  const cor = useConta().data?.corMarca
  const css = useMemo(() => {
    const v = variaveisDoTema(tema(cor))
    return `:root:not(.dark){${Object.entries(v)
      .map(([k, x]) => `${k}:${x}`)
      .join(';')}}`
  }, [cor])
  return <style>{css}</style>
}
