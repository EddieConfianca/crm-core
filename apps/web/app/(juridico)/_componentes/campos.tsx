import { cn } from '@/lib/utils'

// Campos de formulário no estilo dos protótipos: rótulo acima, controle quase opaco.

export const estiloCampo =
  'h-9 w-full min-w-0 rounded-md border border-input bg-field px-3 py-1 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive'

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
  return <select className={cn(estiloCampo, 'pr-8', className)} {...props} />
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
