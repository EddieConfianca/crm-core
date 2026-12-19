import { cn } from '@/lib/utils'

// Campos de formulário (canvas de 18/12): rótulo acima, campo cinza-claro sem borda e cantos de 14 px.

export const estiloCampo =
  'h-10 w-full min-w-0 rounded-[14px] border border-transparent bg-field px-3.5 py-1 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive'

export function Campo({
  rotulo,
  htmlFor,
  erro,
  obrigatorio,
  ajuda,
  className,
  children,
}: {
  rotulo: React.ReactNode
  htmlFor?: string
  erro?: string
  obrigatorio?: boolean
  ajuda?: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <label
        htmlFor={htmlFor}
        className="text-[13px] font-medium text-foreground/80 dark:text-slate-300"
      >
        {rotulo}
        {obrigatorio && <span className="text-red-700"> *</span>}
      </label>
      {children}
      {ajuda && !erro && <span className="text-xs text-muted-foreground">{ajuda}</span>}
      {erro && (
        <span role="alert" className="text-xs text-destructive">
          {erro}
        </span>
      )}
    </div>
  )
}

export function Selecao({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        estiloCampo,
        'appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%235f5e69%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Cpath d=%27m6 9 6 6 6-6%27/%3E%3C/svg%3E")] bg-[length:16px] bg-[position:right_12px_center] bg-no-repeat pr-9',
        className,
      )}
      {...props}
    />
  )
}

export function Texto({ className, ...props }: React.ComponentProps<'input'>) {
  return <input className={cn(estiloCampo, className)} {...props} />
}

export function AreaTexto({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(estiloCampo, 'h-auto min-h-[72px] resize-y py-2', className)}
      {...props}
    />
  )
}
