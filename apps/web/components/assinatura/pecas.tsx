import { cn } from '@/lib/utils'

// Peças da assinatura (E9), no desenho das pranchas "Assinatura" do canvas. Usadas nas telas do
// escritório e nas páginas públicas (link do cliente e verificação).

export type Tom = 'marca' | 'ok' | 'alerta' | 'neutro'

const TONS: Record<Tom, string> = {
  marca: 'bg-accent text-accent-foreground',
  ok: 'bg-[#DCFCE7] text-[#166534]',
  alerta: 'bg-[#FFF1E7] text-[#C2410C]',
  neutro: 'bg-[#F4F3F7] text-[#3F3E47]',
}

export function Chip({
  tom = 'neutro',
  children,
  className,
}: {
  tom?: Tom
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
        TONS[tom],
        className,
      )}
    >
      {children}
    </span>
  )
}

export const Gratis = () => <Chip tom="ok">grátis</Chip>
export const Opcional = () => <Chip tom="marca">opcional</Chip>

export function Interruptor({
  ligado,
  aoMudar,
  rotulo,
  desativado,
}: {
  ligado: boolean
  aoMudar: (v: boolean) => void
  rotulo: string
  desativado?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      aria-label={rotulo}
      disabled={desativado}
      onClick={() => aoMudar(!ligado)}
      className={cn(
        'relative h-[22px] w-[38px] shrink-0 rounded-full transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
        ligado ? 'bg-primary' : 'bg-[#D9D7E1]',
      )}
    >
      <span
        className={cn(
          'absolute top-[3px] size-4 rounded-full bg-white transition-[left]',
          ligado ? 'left-[19px]' : 'left-[3px]',
        )}
      />
    </button>
  )
}

const base =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full px-[18px] text-sm font-medium whitespace-nowrap outline-none transition-[transform,filter] focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0'

export const botaoGrafite = cn(base, 'bg-[#121216] text-white hover:brightness-125')
export const botaoContorno = cn(
  base,
  'border border-[#E7E6EC] bg-white text-[#121216] hover:bg-[#F7F6FA]',
)

/** Rótulo de seção: "1. Documento". */
export function RotuloSecao({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 text-xs font-semibold text-[#6B6A75]">{children}</div>
}
