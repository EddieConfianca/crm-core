import Link from 'next/link'
import { cn } from '@/lib/utils'
import { iniciais } from '../_lib/formato'

// Peças visuais dos protótipos de 06/12: cabeçalho e painéis de vidro, linhas quase opacas,
// selos de benefício e avatares com iniciais.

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
    <header
      className={cn('glass flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4', className)}
    >
      {antes}
      <div className="flex min-w-0 flex-col gap-0.5">
        <h1 className="text-[22px] font-semibold">{titulo}</h1>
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
      className={cn('glass flex flex-col gap-2 rounded-2xl p-4', className)}
    >
      {(titulo || acoes) && (
        <div className="flex flex-wrap items-center gap-2 px-1 pb-1">
          {titulo && (
            <h2 id={idTitulo} className="text-base font-semibold">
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

/** Linha interna sobre o vidro (fundo quase opaco para leitura). */
export const linha =
  'flex items-center gap-3 rounded-[10px] border-b border-slate-900/[0.07] px-3 py-2.5 transition-colors last-of-type:border-b-0'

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
        'inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-700 dark:bg-slate-800 dark:text-slate-200',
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
  const c = cor && /^#[0-9a-f]{6}$/i.test(cor) ? cor : '#0047ab'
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
      className={cn('text-[13px] font-medium text-primary hover:text-primary-hover', className)}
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
        <div key={i} className="h-12 animate-pulse rounded-[10px] bg-white/60 dark:bg-white/5" />
      ))}
    </div>
  )
}
