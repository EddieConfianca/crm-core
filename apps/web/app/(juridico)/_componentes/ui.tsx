import Link from 'next/link'
import { cn } from '@/lib/utils'
import { iniciais } from '../_lib/formato'

// Peças visuais do visual grafite + violeta (18/12): cabeçalho solto sobre o fundo, painéis
// brancos de cantos grandes, linhas, selos de benefício e avatares com iniciais.

export function Cabecalho({
  titulo,
  subtitulo,
  children,
  className,
  antes,
}: {
  titulo: React.ReactNode
  subtitulo?: React.ReactNode
  children?: React.ReactNode
  className?: string
  antes?: React.ReactNode
}) {
  return (
    <header className={cn('flex flex-wrap items-center gap-3 px-1 pt-1', className)}>
      {antes}
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="font-display text-[30px] leading-tight font-medium tracking-[-0.02em]">
          {titulo}
        </h1>
        {subtitulo && <span className="text-sm text-muted-foreground">{subtitulo}</span>}
      </div>
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}

export function Painel({
  titulo,
  acoes,
  children,
  className,
  id,
}: {
  titulo?: React.ReactNode
  acoes?: React.ReactNode
  children: React.ReactNode
  className?: string
  id?: string
}) {
  const idTitulo = id ? `t-${id}` : undefined
  return (
    <section
      id={id}
      aria-labelledby={idTitulo}
      className={cn('glass flex flex-col gap-2 rounded-[24px] p-5', className)}
    >
      {(titulo || acoes) && (
        <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
          {titulo && (
            <h2 id={idTitulo} className="text-[15px] font-semibold">
              {titulo}
            </h2>
          )}
          {acoes && <div className="ml-auto flex items-center gap-2">{acoes}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

/** Linha interna de lista (separada por filete). */
export const linha =
  'flex items-center gap-3 rounded-[14px] border-b border-border px-3 py-2.5 transition-colors last-of-type:border-b-0'

export function Selo({
  children,
  className,
  style,
}: {
  children: React.ReactNode
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-secondary-foreground',
        className,
      )}
      style={style}
    >
      {children}
    </span>
  )
}

/** Selo do benefício na cor cadastrada (fundo claro, texto escuro na mesma cor). */
export function SeloBeneficio({ nome, cor }: { nome: string; cor?: string | null }) {
  const c = cor && /^#[0-9a-f]{6}$/i.test(cor) ? cor : '#5f5e69'
  return (
    <Selo
      style={{
        backgroundColor: `color-mix(in srgb, ${c} 12%, white)`,
        color: `color-mix(in srgb, ${c} 75%, black)`,
      }}
    >
      {nome}
    </Selo>
  )
}

export function Avatar({ nome, className }: { nome: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-[34px] shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground',
        className,
      )}
    >
      {iniciais(nome)}
    </span>
  )
}

export function LinkTexto({
  href,
  children,
  className,
}: {
  href: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Link
      href={href}
      className={cn('text-[13px] font-medium text-accent-foreground hover:underline', className)}
    >
      {children}
    </Link>
  )
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="px-1 py-6 text-center text-sm text-muted-foreground">{children}</p>
}

export function Carregando({ linhas = 3 }: { linhas?: number }) {
  return (
    <div className="flex flex-col gap-2" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="h-12 animate-pulse rounded-[14px] bg-secondary" />
      ))}
    </div>
  )
}
