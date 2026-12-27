'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Check, Plus } from 'lucide-react'
import Link from 'next/link'
import { paraUtc } from '@crmcore/juridico'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Carregando, LinkTexto, Vazio } from '../../_componentes/ui'
import { api } from '../../_lib/api'
import { useAlternarTarefa, useConversasAguardando, useEu, useTarefas } from '../../_lib/consultas'
import type { Tarefa } from '../../_lib/tipos'
import { chaveDia, hora, primeiroNome, saudacao } from '../../_lib/formato'

// Início (visual grafite + violeta, 18/12): leads da semana, triagem da Deyzi, agenda de hoje,
// contratos por mês e tarefas de hoje. Números de GET /inicio/resumo (dados reais da conta);
// sem dado, o card aparece zerado.

interface Resumo {
  leads: {
    total: number
    anterior: number
    porDia: { dia: string; total: number }[]
    etapas: { emTriagem: number; reuniao: number; equipe: number; fora: number }
  }
  triagem: {
    total: number
    concluidas: number
    percentual: number | null
    minutosMedio: number | null
  }
  contratos: { porMes: { mes: string; total: number }[]; mesAtual: number; mesAnterior: number }
}

interface Reuniao {
  id: string
  titulo: string
  dataVencimento: string
  concluida: boolean
  contato: { id: string; nome: string } | null
  negocio: { servico: { nome: string } | null } | null
  autor: { nome: string } | null
}
interface EventoGoogle {
  id: string
  titulo: string
  inicio: string
  diaInteiro: boolean
  link: string | null
}
interface Dia {
  reunioes: Reuniao[]
  google: EventoGoogle[]
  googleConectado: boolean
}

const cartao = 'glass flex min-w-0 flex-col gap-4 rounded-[24px] px-6 py-5'
const numeroGrande = 'font-display text-[44px] leading-none font-medium tracking-[-0.03em]'

function Variacao({
  atual,
  anterior,
  unidade,
}: {
  atual: number
  anterior: number
  unidade: string
}) {
  const d = atual - anterior
  if (d === 0) return <span className="text-xs text-muted-foreground">igual {unidade}</span>
  return (
    <span
      className={cn(
        'rounded-full px-2 py-1 text-xs font-medium',
        d > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-secondary text-foreground/80',
      )}
    >
      {d > 0 ? '+' : ''}
      {d} {unidade}
    </span>
  )
}

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** Curva suave dos leads por dia (SVG de 600×128, esticado na largura do cartão). */
function curva(valores: number[]) {
  const max = Math.max(1, ...valores)
  const p = valores.map((v, i) => [(i * 600) / (valores.length - 1), 120 - (v / max) * 92] as const)
  let d = `M${p[0]![0]} ${p[0]![1]}`
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1]!
    const [bx, by] = p[i]!
    const cx = (ax + bx) / 2
    d += ` C${cx} ${ay} ${cx} ${by} ${bx} ${by}`
  }
  return { linha: d, area: `${d} L600 128 L0 128 Z`, pontos: p }
}

function CardLeads({ r }: { r: Resumo['leads'] | undefined }) {
  const dias = r?.porDia ?? []
  const valores = dias.map((d) => d.total)
  const c = valores.length > 1 ? curva(valores) : null
  const pico = valores.length ? valores.indexOf(Math.max(...valores)) : -1
  const e = r?.etapas
  const etapas = [
    { nome: 'Em triagem', v: e?.emTriagem ?? 0, cor: 'bg-chart-3' },
    { nome: 'Reunião marcada', v: e?.reuniao ?? 0, cor: 'bg-primary' },
    { nome: 'Com a equipe', v: e?.equipe ?? 0, cor: 'bg-foreground' },
    { nome: 'Fora do perfil', v: e?.fora ?? 0, cor: 'bg-[#d9d7e1]' },
  ]
  const maxEtapa = Math.max(1, ...etapas.map((x) => x.v))
  return (
    <section aria-labelledby="t-leads" className={cn(cartao, 'lg:col-span-5')}>
      <div className="flex items-center">
        <h2 id="t-leads" className="text-[15px] font-semibold">
          Leads da semana
        </h2>
        <Link
          href="/atendimentos"
          aria-label="Abrir a Jornada"
          className="ml-auto flex size-8 items-center justify-center rounded-full border hover:bg-secondary"
        >
          <ArrowUpRight className="size-4" />
        </Link>
      </div>
      <div className="flex items-center gap-3">
        <span className={numeroGrande}>{r?.total ?? '—'}</span>
        {r && <Variacao atual={r.total} anterior={r.anterior} unidade="que a semana passada" />}
      </div>
      {c && (
        <div>
          <div className="relative h-32">
            <svg
              role="img"
              aria-label={`Leads por dia: ${dias
                .map((d) => `${SEMANA[new Date(`${d.dia}T12:00:00Z`).getUTCDay()]} ${d.total}`)
                .join(', ')}`}
              viewBox="0 0 600 128"
              preserveAspectRatio="none"
              className="absolute inset-0 size-full overflow-visible"
            >
              <defs>
                <linearGradient id="leads-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="var(--primary)" stopOpacity="0.26" />
                  <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0 28H600M0 74H600M0 120H600"
                stroke="var(--border)"
                strokeDasharray="3 5"
                vectorEffect="non-scaling-stroke"
              />
              <path d={c.area} fill="url(#leads-area)" />
              <path
                d={c.linha}
                fill="none"
                stroke="var(--primary)"
                strokeWidth="2.5"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {pico >= 0 && valores[pico]! > 0 && (
              <>
                <span
                  aria-hidden
                  className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-primary bg-white shadow-[0_0_0_6px_var(--accent-2)]"
                  style={{
                    left: `${(c.pontos[pico]![0] / 600) * 100}%`,
                    top: `${(c.pontos[pico]![1] / 128) * 100}%`,
                  }}
                />
                <span
                  aria-hidden
                  className="absolute -translate-x-1/2 -translate-y-[34px] rounded-[10px] bg-foreground px-2 py-1 text-xs font-semibold whitespace-nowrap text-background"
                  style={{
                    left: `clamp(48px, ${(c.pontos[pico]![0] / 600) * 100}%, calc(100% - 48px))`,
                    top: `${(c.pontos[pico]![1] / 128) * 100}%`,
                  }}
                >
                  {valores[pico]} {valores[pico] === 1 ? 'lead' : 'leads'}
                </span>
              </>
            )}
          </div>
          <div className="mt-2 grid grid-cols-7 text-center text-[11px] text-muted-foreground">
            {dias.map((d, i) => (
              <span
                key={d.dia}
                className={cn(i === dias.length - 1 && 'font-semibold text-foreground')}
              >
                {i === dias.length - 1
                  ? 'Hoje'
                  : SEMANA[new Date(`${d.dia}T12:00:00Z`).getUTCDay()]}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-col gap-2.5 border-t pt-3.5">
        {etapas.map((x) => (
          <div
            key={x.nome}
            className="grid grid-cols-[110px_1fr_28px] items-center gap-2.5 text-xs"
          >
            <span className="text-muted-foreground">{x.nome}</span>
            <span className="h-2 rounded-full bg-secondary">
              <span
                className={cn('block h-full rounded-full', x.cor)}
                style={{ width: `${(x.v / maxEtapa) * 100}%` }}
              />
            </span>
            <strong className="text-right text-[13px]">{x.v}</strong>
          </div>
        ))}
      </div>
    </section>
  )
}

function CardTriagem({ r }: { r: Resumo['triagem'] | undefined }) {
  const p = r?.percentual ?? 0
  return (
    <section
      aria-labelledby="t-triagem"
      className={cn(
        cartao,
        'relative overflow-hidden bg-gradient-to-b from-card to-accent shadow-[0_24px_48px_-28px_var(--marca-brilho)] lg:col-span-3',
      )}
    >
      <div className="flex items-center gap-2">
        <h2 id="t-triagem" className="text-[15px] font-semibold">
          Triagem da Deyzi
        </h2>
        <span className="ml-auto text-xs text-muted-foreground">30 dias</span>
      </div>
      <div className="relative flex min-h-[190px] flex-1 items-center justify-center">
        <span
          aria-hidden
          className="absolute size-36 rounded-full bg-primary opacity-35 blur-[36px]"
        />
        <div
          role="img"
          aria-label={
            r?.percentual == null ? 'Ainda sem triagens' : `${r.percentual}% terminam a triagem`
          }
          className="relative flex size-[168px] items-center justify-center rounded-full"
          style={{
            background: `conic-gradient(from -90deg, var(--primary-2) 0, var(--primary-hover) ${p}%, rgb(18 18 22 / 0.07) ${p}% 100%)`,
          }}
        >
          <div className="flex size-[138px] flex-col items-center justify-center rounded-full bg-card shadow-[inset_0_2px_6px_rgb(18_18_22/0.06)]">
            <span className={numeroGrande}>{r?.percentual == null ? '—' : `${r.percentual}%`}</span>
            <span className="mt-1.5 text-xs text-muted-foreground">
              {r?.percentual == null ? 'ainda sem dados' : 'terminam a triagem'}
            </span>
          </div>
        </div>
      </div>
      <div className="flex gap-2 text-xs text-muted-foreground">
        <span className="flex-1 rounded-xl border bg-card/80 px-2.5 py-2">
          Triagens
          <strong className="block text-[15px] text-foreground">{r?.total ?? 0}</strong>
        </span>
        <span className="flex-1 rounded-xl border bg-card/80 px-2.5 py-2">
          Tempo médio
          <strong className="block text-[15px] text-foreground">
            {r?.minutosMedio == null ? '—' : `${r.minutosMedio} min`}
          </strong>
        </span>
      </div>
    </section>
  )
}

function CardAgenda({ fuso }: { fuso?: string }) {
  const hoje = chaveDia(new Date(), fuso)
  const amanha = chaveDia(new Date(Date.now() + 86_400_000), fuso)
  const dia = useQuery({
    queryKey: ['agenda-hoje', hoje],
    queryFn: () =>
      api<Dia>('/agenda/eventos', {
        query: {
          de: paraUtc(fuso!, hoje, '00:00').toISOString(),
          ate: paraUtc(fuso!, amanha, '00:00').toISOString(),
        },
      }),
    enabled: !!fuso,
  })
  const itens = [
    ...(dia.data?.reunioes ?? [])
      .filter((r) => !r.concluida)
      .map((r) => ({
        id: r.id,
        quando: r.dataVencimento,
        nome: r.contato?.nome ?? r.titulo,
        detalhe: [
          r.negocio?.servico?.nome,
          r.autor?.nome === 'Bot' ? 'marcada pela Deyzi' : r.autor?.nome,
        ]
          .filter(Boolean)
          .join(' · '),
        href: r.contato ? `/clientes/${r.contato.id}` : '/agenda',
      })),
    ...(dia.data?.google ?? [])
      .filter((g) => !g.diaInteiro)
      .map((g) => ({
        id: g.id,
        quando: g.inicio,
        nome: g.titulo,
        detalhe: 'Google Agenda',
        href: '/agenda',
      })),
  ].sort((a, b) => a.quando.localeCompare(b.quando))
  const agora = new Date().toISOString()
  const proxima = itens.findIndex((i) => i.quando >= agora)

  return (
    <section aria-labelledby="t-agenda" className={cn(cartao, 'gap-3.5 lg:col-span-4')}>
      <div className="flex items-center">
        <h2 id="t-agenda" className="text-[15px] font-semibold">
          Agenda de hoje
        </h2>
        <LinkTexto href="/agenda" className="ml-auto">
          Ver agenda
        </LinkTexto>
      </div>
      {dia.isPending ? (
        <Carregando linhas={3} />
      ) : itens.length === 0 ? (
        <Vazio>Nenhuma reunião hoje.</Vazio>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {itens.map((i, n) => (
            <li key={i.id}>
              <Link
                href={i.href}
                className={cn(
                  'flex items-center gap-3 rounded-2xl p-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  n === proxima
                    ? 'bg-foreground text-background'
                    : 'bg-secondary/70 hover:bg-secondary',
                  proxima !== -1 && n < proxima && 'opacity-60',
                )}
              >
                <span className="w-11 text-[13px] font-semibold">{hora(i.quando, fuso)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{i.nome}</span>
                  {i.detalhe && (
                    <span
                      className={cn(
                        'block truncate text-xs',
                        n === proxima ? 'text-background/70' : 'text-muted-foreground',
                      )}
                    >
                      {i.detalhe}
                    </span>
                  )}
                </span>
                {n === proxima && (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                    Próxima
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function CardContratos({ r }: { r: Resumo['contratos'] | undefined }) {
  const meses = r?.porMes ?? []
  const max = Math.max(4, ...meses.map((m) => m.total))
  const teto = Math.ceil(max / 4) * 4
  const marcas = [teto, (teto * 3) / 4, teto / 2, teto / 4, 0]
  return (
    <section aria-labelledby="t-contratos" className={cn(cartao, 'lg:col-span-8')}>
      <h2 id="t-contratos" className="text-[15px] font-semibold">
        Contratos fechados
      </h2>
      <div className="flex items-center gap-3">
        <span className={numeroGrande}>{r?.mesAtual ?? '—'}</span>
        <span className="text-sm text-muted-foreground">neste mês</span>
        {r && <Variacao atual={r.mesAtual} anterior={r.mesAnterior} unidade="que o mês passado" />}
      </div>
      <div className="flex gap-3">
        <div className="-mt-1.5 mb-1.5 flex h-[180px] w-6 flex-col justify-between text-right text-[11px] text-muted-foreground">
          {marcas.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
        <div className="relative h-[180px] flex-1">
          <div aria-hidden className="absolute inset-0 flex flex-col justify-between">
            {marcas.map((m) => (
              <span
                key={m}
                className={cn('border-t', m === 0 ? 'border-solid' : 'border-dashed')}
              />
            ))}
          </div>
          <ol
            aria-label="Contratos por mês"
            className="absolute inset-0 grid grid-cols-6 items-end gap-3 px-2 sm:gap-5"
          >
            {meses.map((m, i) => {
              const atual = i === meses.length - 1
              return (
                <li
                  key={m.mes}
                  aria-label={`${MESES[Number(m.mes.slice(5)) - 1]}: ${m.total}`}
                  className={cn(
                    'relative min-h-1.5 rounded-t-xl rounded-b-md',
                    atual
                      ? 'gradiente-marca shadow-[0_10px_24px_-10px_var(--marca-brilho)]'
                      : 'hachura',
                  )}
                  style={{ height: `${(m.total / teto) * 100}%` }}
                >
                  <span
                    className={cn(
                      'absolute left-1/2 -translate-x-1/2 rounded-md px-1.5 text-xs font-semibold whitespace-nowrap',
                      atual
                        ? '-top-7 bg-foreground py-0.5 text-background'
                        : '-top-6 text-foreground/80',
                    )}
                  >
                    {m.total}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>
      </div>
      <div className="grid grid-cols-6 gap-3 pr-2 pl-11 text-center text-xs text-muted-foreground sm:gap-5">
        {meses.map((m, i) => (
          <span
            key={m.mes}
            className={cn(i === meses.length - 1 && 'font-semibold text-foreground')}
          >
            {MESES[Number(m.mes.slice(5)) - 1]}
          </span>
        ))}
      </div>
    </section>
  )
}

function CardTarefas({ fuso }: { fuso?: string }) {
  const hoje = useTarefas({ vencimento: 'hoje', limit: 50 })
  const atrasadas = useTarefas({ vencimento: 'atrasadas', concluida: false, limit: 200 })
  const tarefas = hoje.data?.data ?? []
  const diaDeHoje = chaveDia(new Date(), fuso)
  const nAtrasadas = (atrasadas.data?.data ?? []).filter(
    (t) => t.dataVencimento && chaveDia(new Date(t.dataVencimento), fuso) < diaDeHoje,
  ).length
  const abertas = tarefas.filter((t) => !t.concluida).length
  const agora = new Date().toISOString()
  const ordenadas = [...tarefas].sort(
    (x, y) =>
      Number(x.concluida) - Number(y.concluida) ||
      (x.dataVencimento ?? '').localeCompare(y.dataVencimento ?? ''),
  )
  const primeiraAtrasada = ordenadas.find(
    (t) => !t.concluida && t.dataVencimento && t.dataVencimento < agora,
  )

  return (
    <section aria-labelledby="t-tarefas" className={cn(cartao, 'gap-3 lg:col-span-4')}>
      <div className="flex items-center gap-2">
        <h2 id="t-tarefas" className="text-[15px] font-semibold">
          Tarefas de hoje
        </h2>
        <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
          {abertas} {abertas === 1 ? 'aberta' : 'abertas'}
        </span>
        <LinkTexto href="/tarefas" className="ml-auto">
          Ver tarefas
        </LinkTexto>
      </div>
      {nAtrasadas > 0 && (
        <Link
          href="/tarefas?aba=atrasadas"
          className="flex items-center gap-3 rounded-2xl bg-foreground p-3 text-sm text-background"
        >
          <span className="size-2 rounded-full bg-amber-400 shadow-[0_0_0_4px_rgb(251_191_36/0.25)]" />
          {nAtrasadas === 1 ? '1 tarefa atrasada' : `${nAtrasadas} tarefas atrasadas`}
          <span className="ml-auto rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
            Ver
          </span>
        </Link>
      )}
      {hoje.isPending ? (
        <Carregando linhas={3} />
      ) : tarefas.length === 0 ? (
        <Vazio>Nenhuma tarefa para hoje.</Vazio>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {ordenadas.map((t) => (
            <CartaoTarefa key={t.id} t={t} fuso={fuso} destaque={t.id === primeiraAtrasada?.id} />
          ))}
        </ul>
      )}
      <Link
        href="/tarefas?nova=1"
        className="mt-auto flex items-center gap-2 rounded-2xl border border-dashed px-3 py-2.5 text-[13px] text-muted-foreground hover:bg-secondary"
      >
        <Plus className="size-4" />
        Nova tarefa
      </Link>
    </section>
  )
}

/** Tarefa no estilo da Agenda de hoje: círculo para concluir; a atrasada em grafite. */
function CartaoTarefa({ t, fuso, destaque }: { t: Tarefa; fuso?: string; destaque: boolean }) {
  const alternar = useAlternarTarefa()
  const atrasoH =
    !t.concluida && t.dataVencimento
      ? Math.floor((Date.now() - new Date(t.dataVencimento).getTime()) / 3_600_000)
      : -1
  const meta = [
    t.concluida
      ? `Feita às ${hora(t.concluidaEm ?? t.atualizadoEm, fuso)}`
      : atrasoH >= 1
        ? `Atrasada ${atrasoH} h`
        : t.diaInteiro
          ? 'Dia inteiro'
          : t.dataVencimento
            ? `Até ${hora(t.dataVencimento, fuso)}`
            : 'Sem horário',
    t.contato?.nome,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-2xl p-3',
        destaque ? 'bg-foreground text-background' : t.concluida ? '' : 'bg-secondary/70',
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={t.concluida}
        aria-label={t.concluida ? `Reabrir: ${t.titulo}` : `Concluir: ${t.titulo}`}
        disabled={alternar.isPending}
        onClick={() => alternar.mutate({ id: t.id, concluida: t.concluida })}
        className={cn(
          'flex size-[22px] shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
          t.concluida
            ? 'bg-primary text-primary-foreground'
            : destaque
              ? 'border-2 border-white/50'
              : 'border-2 border-[#c9c7d2] bg-card',
        )}
      >
        {t.concluida && <Check className="size-3" strokeWidth={3.2} />}
      </button>
      <Link
        href={t.contato ? `/clientes/${t.contato.id}` : '/tarefas'}
        className={cn('min-w-0 flex-1', t.concluida && 'text-muted-foreground')}
      >
        <span className={cn('block truncate text-sm font-medium', t.concluida && 'line-through')}>
          {t.titulo}
        </span>
        <span
          className={cn(
            'block truncate text-xs',
            destaque ? 'text-amber-300' : 'text-muted-foreground',
          )}
        >
          {meta}
        </span>
      </Link>
    </li>
  )
}

export function TelaInicio() {
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const agora = new Date()
  const resumo = useQuery({
    queryKey: ['inicio', 'resumo'],
    queryFn: () => api<Resumo>('/inicio/resumo'),
    refetchInterval: 60_000,
  })
  const esperando = useConversasAguardando().data?.meta.total ?? 0
  const dia = Number(chaveDia(agora, fuso).slice(8))
  const semana = new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, weekday: 'long' }).format(agora)
  const mes = new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, month: 'long' }).format(agora)

  return (
    <>
      <header className="flex flex-wrap items-center gap-4 px-1 pt-1">
        <div className="min-w-0 flex-[1_1_320px]">
          <h1 className="font-display text-[34px] leading-tight font-medium tracking-[-0.02em]">
            {eu.data ? `${saudacao(agora, fuso)}, ${primeiroNome(eu.data.usuario.nome)}` : ' '}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {resumo.data
              ? `${resumo.data.leads.total} ${resumo.data.leads.total === 1 ? 'lead chegou' : 'leads chegaram'} nos últimos 7 dias.`
              : ' '}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {esperando > 0 && (
            <Link
              href="/conversas"
              className="flex h-11 items-center gap-2.5 rounded-full bg-foreground pr-1.5 pl-4 text-[13px] text-background"
            >
              <span className="size-2 rounded-full bg-amber-400 shadow-[0_0_0_4px_rgb(251_191_36/0.25)]" />
              {esperando === 1
                ? '1 conversa espera a equipe'
                : `${esperando} conversas esperam a equipe`}
              <span className="rounded-full bg-white/15 px-3 py-1.5 font-medium">Abrir</span>
            </Link>
          )}
          <span className="flex h-11 items-center gap-2.5 rounded-full border bg-card pr-4 pl-1.5 text-[13px]">
            <span className="flex size-8 items-center justify-center rounded-full border font-semibold">
              {dia}
            </span>
            <span className="whitespace-nowrap">
              <strong className="font-semibold capitalize">{semana},</strong>{' '}
              <span className="text-muted-foreground">{mes}</span>
            </span>
          </span>
          <Button asChild size="lg">
            <Link href="/clientes?novo=1">
              <Plus />
              Cadastrar lead
            </Link>
          </Button>
        </div>
      </header>

      <div className="grid gap-5 lg:grid-cols-12">
        <CardLeads r={resumo.data?.leads} />
        <CardTriagem r={resumo.data?.triagem} />
        <CardAgenda fuso={fuso} />
        <CardContratos r={resumo.data?.contratos} />
        <CardTarefas fuso={fuso} />
      </div>
    </>
  )
}
