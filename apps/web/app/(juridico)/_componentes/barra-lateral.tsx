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
  'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-4 [&_svg]:shrink-0'

// Item do menu como na prancha "Proposta Liquid Glass": ícone numa caixinha saltada (soft UI);
// no item ativo, a caixinha fica translúcida sobre o vidro azul.
function ItemMenu({ item, ativo }: { item: Item; ativo: boolean }) {
  const Icone = item.icone
  return (
    <Link
      href={item.href}
      aria-current={ativo ? 'page' : undefined}
      className={cn(
        'flex h-11 items-center gap-3 rounded-[14px] px-2.5 text-sm font-medium whitespace-nowrap outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        ativo
          ? 'vidro-marca rounded-[16px]'
          : 'text-slate-600 hover:text-foreground dark:text-slate-300',
      )}
    >
      <span
        className={cn(
          'grid size-7 shrink-0 place-items-center rounded-[9px] [&_svg]:size-[15px]',
          ativo
            ? 'bg-white/[0.22]'
            : 'bg-[var(--glass-bg)] text-slate-700 shadow-[var(--saltado-pequeno)]',
        )}
      >
        <Icone />
      </span>
      <span className="truncate">{item.rotulo}</span>
      {item.contador}
    </Link>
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

  const itens: Item[] = [
    { href: '/inicio', rotulo: 'Início', icone: House },
    {
      href: '/conversas',
      rotulo: 'Conversas',
      icone: MessageCircle,
      contador: contadores?.conversas ? (
        <span className="ml-auto rounded-full bg-amber-500 px-2 py-0.5 text-[11px] leading-none font-semibold text-white">
          {contadores.conversas}
        </span>
      ) : null,
    },
    { href: '/atendimentos', rotulo: 'Jornada', icone: SquareKanban },
    { href: '/clientes', rotulo: 'Clientes', icone: Users },
    {
      href: '/tarefas',
      rotulo: 'Tarefas',
      icone: SquareCheck,
      contador: contadores?.tarefas ? (
        <span className="ml-auto text-[11px] text-muted-foreground">{contadores.tarefas}</span>
      ) : null,
    },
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

  return (
    <nav
      aria-label="Menu principal"
      className="glass flex h-full flex-col gap-0.5 rounded-[22px] px-2.5 py-3.5 text-sidebar-foreground"
    >
      <div className="flex items-center gap-2.5 px-2 pb-3.5">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- data URL do banco, sem otimização
          <img
            src={logo}
            alt=""
            className="size-9 shrink-0 rounded-[10px] bg-white object-contain p-0.5 shadow-[var(--glass-shadow)]"
          />
        ) : (
          <div className="gradiente-marca flex size-8 items-center justify-center rounded-[10px] text-sm font-bold">
            {(conta?.nome ?? 'C').charAt(0).toUpperCase()}
          </div>
        )}
        <div className="flex min-w-0 flex-col">
          <span className="text-[15px] font-semibold">CRM Jurídico</span>
          <span className="truncate text-xs text-muted-foreground">{conta?.nome ?? ' '}</span>
        </div>
      </div>

      {itens.map((item) => (
        <ItemMenu key={item.href} item={item} ativo={caminho.startsWith(item.href)} />
      ))}
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            aria-disabled="true"
            className={cn(base, 'cursor-not-allowed text-slate-500 dark:text-slate-400')}
          >
            <Calendar />
            Agenda
            <span className="ml-auto text-[11px]">F2</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="right">Em breve, com o Google Agenda (F2)</TooltipContent>
      </Tooltip>

      <div className="px-2.5 pt-3.5 pb-1 text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
        Em breve
      </div>
      {EM_BREVE.map(({ rotulo, icone: Icone, fase }) => (
        <span
          key={rotulo}
          aria-disabled="true"
          className={cn(base, 'h-[34px] cursor-not-allowed text-slate-500 dark:text-slate-400')}
        >
          <Icone />
          <span className="truncate">{rotulo}</span>
          <span className="ml-auto text-[11px]">{fase}</span>
        </span>
      ))}

      <div className="mx-1.5 my-2 h-px bg-border" />
      <ItemMenu
        item={{ href: '/configuracoes', rotulo: 'Configurações', icone: SlidersHorizontal }}
        ativo={caminho.startsWith('/configuracoes')}
      />

      <div className="mt-auto flex items-center gap-2.5 border-t px-2 pt-3 pb-1">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
          {usuario ? iniciais(usuario.nome) : ''}
        </div>
        <div className="min-w-0 flex-1 text-[13px]">
          <div className="truncate font-semibold">{usuario ? primeiroNome(usuario.nome) : ' '}</div>
          <div className="truncate text-muted-foreground">
            {usuario ? `${PAPEIS[usuario.papel]} · ${conta?.nome ?? ''}` : ' '}
          </div>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={sair}
              disabled={saindo}
              aria-label="Sair"
              className="flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none hover:bg-white/70 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 [&_svg]:size-4"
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
