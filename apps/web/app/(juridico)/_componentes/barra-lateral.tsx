'use client'

import {
  Bell,
  Calendar,
  ChartColumn,
  CreditCard,
  FileCheck,
  House,
  LogOut,
  MessageCircle,
  Scale,
  SlidersHorizontal,
  SquareCheck,
  SquareKanban,
  Users,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro } from '../_lib/api'
import { useConta, useEu } from '../_lib/consultas'
import { iniciais, primeiroNome } from '../_lib/formato'
import { PAPEIS } from '../_lib/rotulos'

interface Item {
  href: string
  rotulo: string
  icone: React.ComponentType<{ className?: string }>
  contador?: React.ReactNode
}

const EM_BREVE: { rotulo: string; icone: Item['icone']; fase: string }[] = [
  { rotulo: 'Documentos e assinaturas', icone: FileCheck, fase: 'F2' },
  { rotulo: 'Processos', icone: Scale, fase: 'F3' },
  { rotulo: 'Intimações e prazos', icone: Bell, fase: 'F3' },
  { rotulo: 'Financeiro', icone: CreditCard, fase: 'F4' },
  { rotulo: 'Relatórios', icone: ChartColumn, fase: 'F4' },
]

const base =
  'flex h-10 items-center gap-3 rounded-[14px] px-3 text-sm whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-[18px] [&_svg]:shrink-0'

// Item do menu (visual grafite + violeta, 18/12): ícone de linha e texto; o item ativo vira uma
// pílula grafite. Contador à direita.
function ItemMenu({ item, ativo }: { item: Item; ativo: boolean }) {
  const Icone = item.icone
  return (
    <Link
      href={item.href}
      aria-current={ativo ? 'page' : undefined}
      className={cn(
        base,
        'h-11 font-medium',
        ativo ? 'bg-foreground text-background' : 'text-foreground/80 hover:bg-secondary',
      )}
    >
      <Icone />
      <span className="truncate">{item.rotulo}</span>
      {item.contador}
    </Link>
  )
}

function Contador({
  valor,
  destaque,
  ativo,
}: {
  valor?: number
  destaque?: boolean
  ativo?: boolean
}) {
  if (!valor) return null
  return (
    <span
      className={cn(
        'ml-auto min-w-[22px] rounded-full px-1.5 py-0.5 text-center text-[11px] leading-none font-semibold',
        destaque
          ? 'bg-primary text-primary-foreground'
          : ativo
            ? 'bg-white/15 text-background'
            : 'bg-secondary text-muted-foreground',
      )}
    >
      {valor}
    </span>
  )
}

function Secao({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 pt-3.5 pb-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
      {children}
    </div>
  )
}

export function BarraLateralJuridico({
  contadores,
}: {
  contadores?: { conversas?: number; tarefas?: number }
}) {
  const caminho = usePathname()
  const router = useRouter()
  const eu = useEu()
  const [saindo, setSaindo] = useState(false)
  const ativo = (href: string) => caminho.startsWith(href)

  const atendimento: Item[] = [
    { href: '/inicio', rotulo: 'Início', icone: House },
    {
      href: '/conversas',
      rotulo: 'Conversas',
      icone: MessageCircle,
      contador: <Contador valor={contadores?.conversas} destaque />,
    },
    { href: '/atendimentos', rotulo: 'Jornada', icone: SquareKanban },
  ]
  const escritorio: Item[] = [
    { href: '/clientes', rotulo: 'Clientes', icone: Users },
    {
      href: '/tarefas',
      rotulo: 'Tarefas',
      icone: SquareCheck,
      contador: <Contador valor={contadores?.tarefas} ativo={ativo('/tarefas')} />,
    },
    { href: '/agenda', rotulo: 'Agenda', icone: Calendar },
  ]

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

  const usuario = eu.data?.usuario
  const conta = eu.data?.conta
  const logo = useConta().data?.logo
  const esperando = contadores?.conversas ?? 0

  return (
    <nav
      aria-label="Menu principal"
      className="flex h-full flex-col gap-0.5 overflow-y-auto rounded-[28px] border border-sidebar-border bg-sidebar px-3.5 py-4 text-sidebar-foreground"
    >
      <div className="flex items-center gap-3 px-1.5 pb-3">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL do banco, sem otimização
          <img
            src={logo}
            alt=""
            className="size-10 shrink-0 rounded-xl border bg-white object-contain p-0.5"
          />
        ) : (
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-foreground text-sm font-bold text-background">
            {(conta?.nome ?? 'C').charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-display text-[17px] font-semibold">
            {conta?.nome ?? ' '}
          </span>
          <span className="text-xs text-muted-foreground">CRM Jurídico</span>
        </div>
      </div>

      <Secao>Atendimento</Secao>
      {atendimento.map((item) => (
        <ItemMenu key={item.href} item={item} ativo={ativo(item.href)} />
      ))}
      <Secao>Escritório</Secao>
      {escritorio.map((item) => (
        <ItemMenu key={item.href} item={item} ativo={ativo(item.href)} />
      ))}

      <Secao>Em breve</Secao>
      {EM_BREVE.map(({ rotulo, icone: Icone, fase }) => (
        <span
          key={rotulo}
          aria-disabled="true"
          className={cn(base, 'h-9 cursor-not-allowed text-muted-foreground')}
        >
          <Icone />
          <span className="truncate">{rotulo}</span>
          <span className="ml-auto text-[11px]">{fase}</span>
        </span>
      ))}

      <Link
        href="/conversas"
        className="mt-auto mb-1 flex items-center gap-3 rounded-[20px] bg-gradient-to-br from-accent to-accent-2 p-3.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="gradiente-marca relative flex size-9 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold">
          D
          <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-white bg-emerald-500" />
        </span>
        <span className="min-w-0 text-[13px]">
          <span className="block font-semibold">Deyzi</span>
          <span className="block truncate text-accent-foreground">
            {esperando === 0
              ? 'Triagem no ar'
              : `${esperando} ${esperando === 1 ? 'espera' : 'esperam'} a equipe`}
          </span>
        </span>
      </Link>

      <ItemMenu
        item={{ href: '/configuracoes', rotulo: 'Configurações', icone: SlidersHorizontal }}
        ativo={ativo('/configuracoes')}
      />

      <div className="mt-1.5 flex items-center gap-2.5 border-t px-1.5 pt-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
          {usuario ? iniciais(usuario.nome) : ''}
        </div>
        <div className="min-w-0 flex-1 text-[13px]">
          <div className="truncate font-semibold">{usuario ? primeiroNome(usuario.nome) : ' '}</div>
          <div className="truncate text-muted-foreground">
            {usuario ? PAPEIS[usuario.papel] : ' '}
          </div>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={sair}
              disabled={saindo}
              aria-label="Sair"
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 [&_svg]:size-4"
            >
              <LogOut />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Sair</TooltipContent>
        </Tooltip>
      </div>
    </nav>
  )
}
