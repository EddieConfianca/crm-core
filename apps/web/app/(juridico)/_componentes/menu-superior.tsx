'use client'

import { Bell, LogOut, Search, SlidersHorizontal } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro } from '../_lib/api'
import { useConta, useEu } from '../_lib/consultas'
import { iniciais } from '../_lib/formato'
import { PAPEIS } from '../_lib/rotulos'

// Menu no topo (canvas "nova proposta visual", 18/12): logo à esquerda, páginas numa pílula
// cinza no centro (a ativa em grafite), busca, avisos, configurações e usuário à direita.
// A pílula grafite desliza até a página escolhida com mola (passa um pouco e assenta) e estica
// como uma gota no caminho, no estilo das abas do iOS. Sem animação com "reduzir movimento".

type Contador = 'conversas' | 'tarefas' | 'publicacoes'

const PAGINAS: { href: string; rotulo: string; contador?: Contador }[] = [
  { href: '/inicio', rotulo: 'Início' },
  { href: '/conversas', rotulo: 'Conversas', contador: 'conversas' },
  { href: '/atendimentos', rotulo: 'Jornada' },
  { href: '/clientes', rotulo: 'Clientes' },
  { href: '/tarefas', rotulo: 'Tarefas', contador: 'tarefas' },
  { href: '/agenda', rotulo: 'Agenda' },
  { href: '/publicacoes', rotulo: 'Publicações', contador: 'publicacoes' },
]

const botaoRedondo =
  'relative flex size-11 shrink-0 items-center justify-center rounded-full border bg-card outline-none hover:bg-secondary focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-[18px]'

export function MenuSuperior({ contadores }: { contadores: Partial<Record<Contador, number>> }) {
  const caminho = usePathname()
  const router = useRouter()
  const eu = useEu()
  const logo = useConta().data?.logo
  const [saindo, setSaindo] = useState(false)
  const usuario = eu.data?.usuario
  const conta = eu.data?.conta
  const esperando = contadores.conversas ?? 0

  // Página escolhida: muda no clique (a pílula sai na hora) e volta a seguir a URL depois.
  const [alvo, setAlvo] = useState<string | null>(null)
  useLayoutEffect(() => setAlvo(null), [caminho])
  const ativaHref = alvo ?? PAGINAS.find((p) => caminho.startsWith(p.href))?.href ?? null
  const trilho = useRef<HTMLElement>(null)
  const itens = useRef(new Map<string, HTMLAnchorElement>())
  const [lente, setLente] = useState<{ x: number; w: number; gota: number } | null>(null)
  useLayoutEffect(() => {
    const medir = () => {
      const el = ativaHref ? itens.current.get(ativaHref) : undefined
      if (!el) return setLente(null)
      setLente((l) => ({
        x: el.offsetLeft,
        w: el.offsetWidth,
        // Só estica quando a pílula muda de lugar (não no primeiro desenho nem no redimensionar).
        gota: l && l.x !== el.offsetLeft ? l.gota + 1 : (l?.gota ?? 0),
      }))
    }
    medir()
    const ro = new ResizeObserver(medir)
    if (trilho.current) ro.observe(trilho.current)
    return () => ro.disconnect()
  }, [ativaHref])

  async function sair() {
    setSaindo(true)
    try {
      await api('/auth/logout', { method: 'POST', semRedirecionar: true })
      router.replace('/entrar')
      router.refresh()
    } catch (e) {
      toast.error(mensagemDeErro(e))
      setSaindo(false)
    }
  }

  return (
    <header className="flex flex-wrap items-center gap-4 rounded-[28px] border bg-card py-2 pr-2 pl-3 md:rounded-full">
      <Link
        href="/inicio"
        aria-label={conta ? `${conta.nome}: início` : 'Início'}
        className="shrink-0 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL do banco, sem otimização
          <img
            src={logo}
            alt=""
            className="size-10 rounded-xl border bg-white object-contain p-0.5"
          />
        ) : (
          <span className="flex size-10 items-center justify-center rounded-xl bg-foreground text-sm font-bold text-background">
            {(conta?.nome ?? 'C').charAt(0).toUpperCase()}
          </span>
        )}
      </Link>

      <nav
        ref={trilho}
        aria-label="Principal"
        className="relative order-last flex w-full gap-1 overflow-x-auto rounded-full bg-secondary p-1 md:order-none md:mx-auto md:w-auto md:overflow-visible"
      >
        {lente && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-1 bottom-1 left-0 transition-[translate,width] duration-[600ms] ease-[var(--mola-ios)] motion-reduce:transition-none"
            style={{ translate: `${lente.x}px 0`, width: lente.w }}
          >
            <span
              key={lente.gota}
              className={cn(
                'block size-full rounded-full bg-foreground',
                lente.gota > 0 &&
                  'animate-[gota_520ms_cubic-bezier(0.3,0.7,0.4,1)] motion-reduce:animate-none',
              )}
            />
          </span>
        )}
        {PAGINAS.map((p) => {
          const ativa = p.href === ativaHref
          const n = p.contador ? (contadores[p.contador] ?? 0) : 0
          return (
            <Link
              key={p.href}
              href={p.href}
              ref={(el) => {
                if (el) itens.current.set(p.href, el)
                else itens.current.delete(p.href)
              }}
              onClick={() => setAlvo(p.href)}
              aria-current={caminho.startsWith(p.href) ? 'page' : undefined}
              className={cn(
                'relative z-10 flex shrink-0 items-center gap-1.5 rounded-full px-5 py-[9px] text-sm whitespace-nowrap outline-none transition-[color,scale] duration-300 focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.94] motion-reduce:transition-none',
                ativa ? 'font-medium text-background' : 'text-foreground/75 hover:text-foreground',
                // Sem medida ainda (primeiro desenho): a ativa pinta o próprio fundo.
                ativa && !lente && 'bg-foreground',
              )}
            >
              {p.rotulo}
              {n > 0 && (
                <span
                  className={cn(
                    'rounded-full px-[7px] py-px text-[11px] font-semibold',
                    p.contador === 'conversas' || p.contador === 'publicacoes'
                      ? 'bg-primary text-primary-foreground'
                      : ativa
                        ? 'bg-white/15'
                        : 'bg-card text-muted-foreground',
                  )}
                >
                  {n}
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      <div className="ml-auto flex items-center gap-2 md:ml-0">
        <Link href="/clientes" aria-label="Buscar clientes" className={botaoRedondo}>
          <Search />
        </Link>
        <Link
          href="/conversas?status=humano"
          aria-label={
            esperando
              ? `Avisos: ${esperando} ${esperando === 1 ? 'conversa espera' : 'conversas esperam'} a equipe`
              : 'Avisos: nada novo'
          }
          className={botaoRedondo}
        >
          <Bell />
          {esperando > 0 && (
            <span className="absolute top-2.5 right-[11px] size-2 rounded-full border-2 border-card bg-primary box-content" />
          )}
        </Link>
        <Link
          href="/configuracoes"
          aria-label="Configurações"
          aria-current={caminho.startsWith('/configuracoes') ? 'page' : undefined}
          className={cn(
            botaoRedondo,
            caminho.startsWith('/configuracoes') &&
              'border-foreground bg-foreground text-background hover:bg-foreground',
          )}
        >
          <SlidersHorizontal />
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Sua conta"
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {usuario ? iniciais(usuario.nome) : ''}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 rounded-2xl">
            <DropdownMenuLabel className="flex flex-col">
              <span className="truncate">{usuario?.nome}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {usuario ? PAPEIS[usuario.papel] : ''} · {conta?.nome}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={sair} disabled={saindo}>
              <LogOut /> Sair
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
