import * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * Barra lateral do app. Variante `glass` (padrão) usa o utilitário `.glass`;
 * `solid` usa o fundo de cartão, para telas sem fundo decorativo.
 */
function BarraLateral({
  className,
  variant = 'glass',
  ...props
}: React.ComponentProps<'aside'> & { variant?: 'glass' | 'solid' }) {
  return (
    <aside
      data-slot="barra-lateral"
      data-variant={variant}
      className={cn(
        'flex w-60 shrink-0 flex-col gap-1 rounded-2xl border p-3 text-sidebar-foreground',
        variant === 'glass' ? 'glass' : 'bg-card shadow-sm',
        className,
      )}
      {...props}
    />
  )
}

function BarraLateralItem({
  className,
  ativo = false,
  ...props
}: React.ComponentProps<'a'> & { ativo?: boolean }) {
  return (
    <a
      data-slot="barra-lateral-item"
      data-ativo={ativo || undefined}
      aria-current={ativo ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0',
        ativo
          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
          : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
        className,
      )}
      {...props}
    />
  )
}

export { BarraLateral, BarraLateralItem }
