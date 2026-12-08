'use client'

import { cn } from '@/lib/utils'
import type { Beneficio } from '../_lib/tipos'

/** Botões de alternar, um por benefício (cor do protótipo: cobalto quando marcado). */
export function EscolhaBeneficios({
  beneficios,
  marcados,
  aoMudar,
}: {
  beneficios: Beneficio[]
  marcados: string[]
  aoMudar: (ids: string[]) => void
}) {
  if (!beneficios.length) {
    return (
      <span className="text-xs text-muted-foreground">
        Nenhum benefício cadastrado. Crie em Configurações.
      </span>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {beneficios.map((b) => {
        const ativo = marcados.includes(b.id)
        return (
          <button
            key={b.id}
            type="button"
            aria-pressed={ativo}
            onClick={() =>
              aoMudar(ativo ? marcados.filter((x) => x !== b.id) : [...marcados, b.id])
            }
            className={cn(
              'h-8 rounded-full border px-3 text-[13px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              ativo
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-slate-900/15 bg-white text-slate-700 hover:bg-accent',
            )}
          >
            {b.nome}
          </button>
        )
      })}
    </div>
  )
}
