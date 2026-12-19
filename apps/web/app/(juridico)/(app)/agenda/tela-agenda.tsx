'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, MessageCircle, Plus, Video, X } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import {
  AGENDA_PADRAO,
  descreverHorario,
  horariosLivres,
  paraUtc,
  type ConfigAgenda,
} from '@crmcore/juridico'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { BuscaCliente } from '../../_componentes/busca-cliente'
import { Campo, Selecao, Texto } from '../../_componentes/campos'
import { Carregando, LinkTexto, SeloBeneficio, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro, type Pagina } from '../../_lib/api'
import { useEu } from '../../_lib/consultas'
import { chaveDia, hora } from '../../_lib/formato'
import type { Atendimento } from '../../_lib/tipos'

// Aba Agenda (E12; prancha Agenda do canvas de 18/12): mês com as reuniões do CRM (Deyzi ou
// equipe) e, para quem conectou a agenda do Google, os outros compromissos; ao lado, o dia
// escolhido e os próximos horários que a Deyzi oferece.

interface Reuniao {
  id: string
  titulo: string
  descricao: string | null
  dataVencimento: string
  concluida: boolean
  contato: { id: string; nome: string } | null
  negocio: { id: string; servico: { id: string; nome: string; cor: string } | null } | null
  autor: { id: string; nome: string } | null
}

interface EventoGoogle {
  id: string
  titulo: string
  inicio: string
  fim: string
  diaInteiro: boolean
  link: string | null
}

interface Semana {
  reunioes: Reuniao[]
  google: EventoGoogle[]
  googleConectado: boolean
  googleErro: boolean
}

type Item =
  | { origem: 'crm'; quando: string; r: Reuniao }
  | { origem: 'google'; quando: string; e: EventoGoogle }

const NOMES_DIA = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
const RE_MEET = /https:\/\/meet\.google\.com\/[\w-]+/

/** "YYYY-MM-DD" + n dias (meio-dia UTC: sem virada de dia por fuso). */
function somarDias(data: string, n: number): string {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(a, m - 1, d + n, 12)).toISOString().slice(0, 10)
}

/** Segunda-feira da semana de `data`. */
function segundaDe(data: string): string {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number]
  const dow = (new Date(Date.UTC(a, m - 1, d, 12)).getUTCDay() + 6) % 7
  return somarDias(data, -dow)
}

const ddmm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`

const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
const SIGLAS_DIA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

type Vista = 'mes' | 'semana'

/** Primeiro dia do mês de `data` ("YYYY-MM-01"). */
const inicioDoMes = (data: string) => `${data.slice(0, 7)}-01`

/** Mesmo dia do mês seguinte/anterior, no dia 1 (para navegar). */
function somarMeses(data: string, n: number): string {
  const [a, m] = data.split('-').map(Number) as [number, number]
  const x = new Date(Date.UTC(a, m - 1 + n, 1, 12))
  return x.toISOString().slice(0, 10)
}

/** Itens (reuniões do CRM e eventos do Google) por dia, em ordem de horário. */
function agruparPorDia(dados: Semana | undefined, fuso: string): Map<string, Item[]> {
  const porDia = new Map<string, Item[]>()
  const por = (d: string) => {
    let lista = porDia.get(d)
    if (!lista) porDia.set(d, (lista = []))
    return lista
  }
  for (const r of dados?.reunioes ?? []) {
    por(chaveDia(new Date(r.dataVencimento), fuso)).push({
      origem: 'crm',
      quando: r.dataVencimento,
      r,
    })
  }
  for (const e of dados?.google ?? []) {
    const dia = e.diaInteiro ? e.inicio.slice(0, 10) : chaveDia(new Date(e.inicio), fuso)
    por(dia).push({ origem: 'google', quando: e.diaInteiro ? `${dia}T00:00:00Z` : e.inicio, e })
  }
  for (const lista of porDia.values()) lista.sort((a, b) => a.quando.localeCompare(b.quando))
  return porDia
}

export function TelaAgenda() {
  const router = useRouter()
  const caminho = usePathname()
  const busca = useSearchParams()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario ?? 'America/Manaus'
  const hoje = chaveDia(new Date(), fuso)
  const vista: Vista = busca.get('vista') === 'semana' ? 'semana' : 'mes'
  const referencia = busca.get('data') ?? busca.get('semana') ?? hoje
  const [nova, setNova] = useState<{ data: string | null } | null>(null)
  const [diaEscolhido, setDiaEscolhido] = useState<string | null>(null)
  const dia =
    diaEscolhido ?? (referencia.startsWith(hoje.slice(0, 7)) ? hoje : inicioDoMes(referencia))

  // Mês: da segunda antes do dia 1 ao domingo depois do último dia (5 ou 6 semanas).
  const primeiro = inicioDoMes(referencia)
  const inicioGrade = vista === 'mes' ? segundaDe(primeiro) : segundaDe(referencia)
  const fimDoMes = somarDias(somarMeses(primeiro, 1), -1)
  const semanas = vista === 'mes' ? Math.ceil((diasEntre(inicioGrade, fimDoMes) + 1) / 7) : 1
  const dias = Array.from({ length: semanas * 7 }, (_, i) => somarDias(inicioGrade, i))

  const de = paraUtc(fuso, dias[0]!, '00:00').toISOString()
  const ate = paraUtc(fuso, somarDias(dias.at(-1)!, 1), '00:00').toISOString()
  const consulta = useQuery({
    queryKey: ['agenda-semana', de, ate],
    queryFn: () => api<Semana>('/agenda/eventos', { query: { de, ate } }),
    enabled: !!eu.data,
  })
  const porDia = agruparPorDia(consulta.data, fuso)

  function ir(mudar: { vista?: Vista; data?: string | null }) {
    const p = new URLSearchParams()
    const v = mudar.vista ?? vista
    if (v === 'semana') p.set('vista', 'semana')
    const d = mudar.data === undefined ? referencia : mudar.data
    if (d && d !== hoje) p.set('data', d)
    setDiaEscolhido(null)
    router.replace(p.size ? `${caminho}?${p}` : caminho, { scroll: false })
  }

  const passo = (n: number) =>
    vista === 'mes' ? somarMeses(primeiro, n) : somarDias(segundaDe(referencia), 7 * n)
  const titulo =
    vista === 'mes'
      ? `${MESES[Number(primeiro.slice(5, 7)) - 1]} de ${primeiro.slice(0, 4)}`
      : `${ddmm(dias[0]!)} a ${ddmm(dias[6]!)}`

  const redondo =
    'flex size-10 items-center justify-center rounded-full border bg-card hover:bg-secondary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-4'
  return (
    <>
      <header className="flex flex-wrap items-center gap-3 px-1 pt-1">
        <div className="min-w-0 flex-[1_1_280px]">
          <h1 className="font-display text-[34px] leading-tight font-medium tracking-[-0.02em] first-letter:uppercase">
            {titulo}
          </h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            {consulta.data?.googleConectado ? (
              <>
                <span className="size-2 rounded-full bg-emerald-500" />
                Ligada ao seu Google Agenda
              </>
            ) : consulta.data ? (
              <>
                <span className="size-2 rounded-full bg-[#b9b8c4]" />
                Só as reuniões do CRM.{' '}
                <LinkTexto href="/configuracoes?secao=agenda">Conectar o Google</LinkTexto>
              </>
            ) : (
              ' '
            )}
          </p>
        </div>
        <button
          type="button"
          className={redondo}
          aria-label={vista === 'mes' ? 'Mês anterior' : 'Semana anterior'}
          onClick={() => ir({ data: passo(-1) })}
        >
          <ChevronLeft />
        </button>
        <button
          type="button"
          onClick={() => ir({ data: null })}
          className="h-10 rounded-full border bg-card px-4 text-[13px] font-medium hover:bg-secondary"
        >
          Hoje
        </button>
        <button
          type="button"
          className={redondo}
          aria-label={vista === 'mes' ? 'Próximo mês' : 'Próxima semana'}
          onClick={() => ir({ data: passo(1) })}
        >
          <ChevronRight />
        </button>
        <div
          role="group"
          aria-label="Vista"
          className="flex gap-0.5 rounded-full border bg-card p-1"
        >
          {(['mes', 'semana'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={vista === v}
              onClick={() => ir({ vista: v })}
              className={cn(
                'rounded-full py-[7px] text-[13px]',
                vista === v
                  ? 'bg-foreground px-3.5 font-medium text-background'
                  : 'px-3 text-muted-foreground hover:text-foreground',
              )}
            >
              {v === 'mes' ? 'Mês' : 'Semana'}
            </button>
          ))}
        </div>
        <Button size="lg" onClick={() => setNova({ data: null })}>
          <Plus /> Nova reunião
        </Button>
      </header>

      {nova && (
        <NovaReuniao
          key={nova.data ?? 'nova'}
          fuso={fuso}
          dataInicial={nova.data}
          googleConectado={!!consulta.data?.googleConectado}
          aoFechar={() => setNova(null)}
        />
      )}

      {consulta.data?.googleErro && (
        <p className="px-1 text-[13px] text-amber-700">
          O Google Agenda não respondeu agora; aparecem só as reuniões do CRM.
        </p>
      )}

      {consulta.isPending ? (
        <Carregando linhas={5} />
      ) : consulta.isError ? (
        <Vazio>{mensagemDeErro(consulta.error)}</Vazio>
      ) : vista === 'mes' ? (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          <GradeMes
            dias={dias}
            mes={primeiro.slice(0, 7)}
            hoje={hoje}
            fuso={fuso}
            porDia={porDia}
            escolhido={dia}
            aoEscolher={setDiaEscolhido}
          />
          <aside className="flex flex-col gap-5 lg:col-span-4">
            <PainelDoDia
              dia={dia}
              hoje={hoje}
              fuso={fuso}
              itens={porDia.get(dia) ?? []}
              aoNova={() => setNova({ data: dia })}
            />
            <HorariosDaDeyzi fuso={fuso} dados={consulta.data} />
          </aside>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {dias.map((d, i) => {
            const itens = porDia.get(d) ?? []
            const fimDeSemana = i >= 5
            if (fimDeSemana && !itens.length) return null
            return (
              <section
                key={d}
                aria-label={`${NOMES_DIA[i]}, ${ddmm(d)}`}
                className={cn(
                  'glass flex min-h-32 flex-col gap-2 rounded-[24px] p-4',
                  d === hoje && 'ring-2 ring-primary ring-inset',
                )}
              >
                <h2 className="flex items-baseline gap-1.5 text-sm font-semibold">
                  {NOMES_DIA[i]}
                  <span className="font-normal text-muted-foreground">{ddmm(d)}</span>
                  {d === hoje && (
                    <span className="ml-auto text-[11px] text-accent-foreground">hoje</span>
                  )}
                </h2>
                {itens.length ? (
                  itens.map((it) =>
                    it.origem === 'crm' ? (
                      <CartaoReuniao key={it.r.id} r={it.r} fuso={fuso} />
                    ) : (
                      <CartaoGoogle key={it.e.id} e={it.e} fuso={fuso} />
                    ),
                  )
                ) : (
                  <p className="text-[13px] text-muted-foreground">Sem reuniões.</p>
                )}
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}

function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)
}

const MAX_NO_DIA = 3

/** De quem é o compromisso: Deyzi (tom da marca), equipe (grafite) ou Google (cinza). */
function tipoDoItem(it: Item): 'deyzi' | 'equipe' | 'google' {
  if (it.origem === 'google') return 'google'
  return it.r.autor?.nome === 'Bot' ? 'deyzi' : 'equipe'
}

const COR_ITEM = {
  deyzi: 'bg-accent text-accent-foreground shadow-[inset_3px_0_0_var(--primary)]',
  equipe: 'bg-foreground text-background',
  google: 'bg-secondary text-foreground/75',
} as const

/**
 * Calendário do mês (segunda a domingo). Clique no dia: o painel ao lado mostra o dia. Mouse
 * (ou foco) num compromisso: card com os detalhes.
 */
function GradeMes({
  dias,
  mes,
  hoje,
  fuso,
  porDia,
  escolhido,
  aoEscolher,
}: {
  dias: string[]
  mes: string
  hoje: string
  fuso: string
  porDia: Map<string, Item[]>
  escolhido: string
  aoEscolher: (d: string) => void
}) {
  return (
    <section
      aria-label="Mês"
      className="glass flex flex-col gap-2 rounded-[24px] p-[18px] lg:col-span-8"
    >
      <div
        className="grid grid-cols-7 gap-1.5 px-2 text-xs font-medium text-muted-foreground"
        aria-hidden
      >
        {SIGLAS_DIA.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div role="grid" aria-label="Calendário do mês" className="flex flex-col gap-1.5">
        {Array.from({ length: dias.length / 7 }, (_, s) => (
          <div key={s} role="row" className="grid grid-cols-7 gap-1.5">
            {dias.slice(s * 7, s * 7 + 7).map((d, j) => {
              const i = s * 7 + j
              const itens = porDia.get(d) ?? []
              const doMes = d.startsWith(mes)
              const eHoje = d === hoje
              const marcado = d === escolhido
              return (
                <div
                  key={d}
                  role="gridcell"
                  aria-selected={marcado}
                  aria-label={`${NOMES_DIA[i % 7]}, ${ddmm(d)}: ${itens.length || 'nenhum'} compromisso${itens.length === 1 ? '' : 's'}`}
                  tabIndex={0}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('[data-compromisso]')) return
                    aoEscolher(d)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      aoEscolher(d)
                    }
                  }}
                  className={cn(
                    'relative flex min-h-[104px] min-w-0 cursor-pointer flex-col gap-1 rounded-[14px] p-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                    !doMes
                      ? 'bg-transparent'
                      : eHoje
                        ? 'bg-card shadow-[inset_0_0_0_2px_var(--primary)]'
                        : i % 7 >= 5
                          ? 'bg-[#f7f6fa] hover:bg-secondary dark:bg-secondary/60'
                          : 'bg-[#fbfbfd] shadow-[inset_0_0_0_1px_#efeef3] hover:bg-secondary dark:bg-secondary/40 dark:shadow-none',
                    marcado && !eHoje && 'shadow-[inset_0_0_0_2px_var(--foreground)]',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-[26px] items-center justify-center rounded-full text-[13px] font-semibold',
                      eHoje
                        ? 'bg-primary text-primary-foreground'
                        : doMes
                          ? 'text-foreground'
                          : 'text-[#7a7985]',
                    )}
                  >
                    {Number(d.slice(8, 10))}
                  </span>
                  {itens.slice(0, MAX_NO_DIA).map((it) => (
                    <Compromisso
                      key={it.origem === 'crm' ? it.r.id : it.e.id}
                      item={it}
                      fuso={fuso}
                    />
                  ))}
                  {itens.length > MAX_NO_DIA && (
                    <span className="px-1 text-[11px] font-medium text-muted-foreground">
                      + {itens.length - MAX_NO_DIA} mais
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 px-1 pt-2 text-xs text-foreground/75">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-primary" />
          Marcada pela Deyzi
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-foreground" />
          Marcada pela equipe
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px] bg-[#d9d7e1]" />
          Google Agenda
        </span>
      </div>
    </section>
  )
}

/** Compromisso no calendário; o card de detalhes aparece no mouse ou no foco. */
function Compromisso({ item, fuso }: { item: Item; fuso: string }) {
  const [aberto, setAberto] = useState(false)
  const crm = item.origem === 'crm'
  const horaTxt = item.origem === 'google' && item.e.diaInteiro ? 'dia' : hora(item.quando, fuso)
  const nome = crm ? (item.r.contato?.nome ?? item.r.titulo) : item.e.titulo
  return (
    <div
      data-compromisso
      className="relative min-w-0"
      onMouseEnter={() => setAberto(true)}
      onMouseLeave={() => setAberto(false)}
      onFocus={() => setAberto(true)}
      onBlur={() => setAberto(false)}
    >
      <button
        type="button"
        className={cn(
          'block w-full truncate rounded-md px-1.5 py-[3px] text-left text-[11px] font-medium',
          COR_ITEM[tipoDoItem(item)],
          crm && item.r.concluida && 'opacity-60',
        )}
      >
        {horaTxt} {nome}
      </button>
      {aberto && (
        <div role="tooltip" className="absolute top-full left-0 z-30 w-64 pt-1">
          <div className="vidro-forte rounded-[20px] p-1.5">
            {crm ? (
              <CartaoReuniao r={item.r} fuso={fuso} plano />
            ) : (
              <CartaoGoogle e={item.e} fuso={fuso} plano />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/** Painel ao lado do mês: compromissos do dia escolhido; o próximo de hoje em destaque. */
function PainelDoDia({
  dia,
  hoje,
  fuso,
  itens,
  aoNova,
}: {
  dia: string
  hoje: string
  fuso: string
  itens: Item[]
  aoNova: () => void
}) {
  const i = (new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7
  const agora = new Date().toISOString()
  const proximo = dia === hoje ? itens.findIndex((it) => it.quando >= agora) : -1
  const n = itens.length
  return (
    <section
      aria-labelledby="t-dia"
      className="glass flex flex-col gap-3.5 rounded-[24px] px-6 py-5"
    >
      <div className="flex items-baseline gap-2">
        <h2 id="t-dia" className="text-[15px] font-semibold">
          {NOMES_DIA[i]}, {Number(dia.slice(8, 10))}
        </h2>
        <span className="text-[13px] text-muted-foreground">
          {n ? `${n} ${n === 1 ? 'compromisso' : 'compromissos'}` : 'livre'}
        </span>
      </div>
      {n === 0 && (
        <p className="text-[13px] text-muted-foreground">Nenhum compromisso neste dia.</p>
      )}
      <ol className="flex flex-col gap-2.5">
        {itens.map((it, k) => {
          const chave = it.origem === 'crm' ? it.r.id : it.e.id
          if (k === proximo && it.origem === 'crm')
            return <Destaque key={chave} r={it.r} fuso={fuso} />
          return (
            <li key={chave} className={cn(proximo !== -1 && k < proximo && 'opacity-60')}>
              {it.origem === 'crm' ? (
                <CartaoReuniao r={it.r} fuso={fuso} />
              ) : (
                <CartaoGoogle e={it.e} fuso={fuso} />
              )}
            </li>
          )
        })}
      </ol>
      <button
        type="button"
        onClick={aoNova}
        className="flex items-center gap-2 rounded-2xl border border-dashed px-3 py-2.5 text-[13px] text-muted-foreground hover:bg-secondary"
      >
        <Plus className="size-4" /> Nova reunião neste dia
      </button>
    </section>
  )
}

/** Próxima reunião de hoje: cartão grafite com Meet e conversa. */
function Destaque({ r, fuso }: { r: Reuniao; fuso: string }) {
  const link = r.descricao?.match(RE_MEET)?.[0]
  const fim = new Date(new Date(r.dataVencimento).getTime() + 30 * 60_000).toISOString()
  return (
    <li className="flex flex-col gap-2.5 rounded-[18px] bg-foreground p-3.5 text-background">
      <span className="flex items-center gap-2.5">
        <span className="text-[13px] font-semibold tabular-nums">
          {hora(r.dataVencimento, fuso)} – {hora(fim, fuso)}
        </span>
        <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
          Próxima
        </span>
      </span>
      <span>
        {r.contato ? (
          <Link
            href={`/clientes/${r.contato.id}`}
            className="block text-[15px] font-medium hover:underline"
          >
            {r.contato.nome}
          </Link>
        ) : (
          <span className="block text-[15px] font-medium">{r.titulo}</span>
        )}
        <span className="text-xs text-background/65">
          {[
            r.negocio?.servico?.nome,
            r.autor?.nome === 'Bot' ? 'marcada pela Deyzi' : r.autor?.nome,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
      <span className="flex gap-2">
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-background py-2 text-[13px] font-medium text-foreground"
          >
            <Video className="size-3.5" /> Entrar no Meet
          </a>
        )}
        {r.contato && (
          <Link
            href={`/clientes/${r.contato.id}`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white/15 py-2 text-[13px] font-medium"
          >
            <MessageCircle className="size-3.5" /> Ficha
          </Link>
        )}
      </span>
    </li>
  )
}

interface AgendasConfig {
  configurado: boolean
  padrao: ConfigAgenda
  data: { id: string; nome: string; daDeyzi: boolean; horarios: ConfigAgenda }[]
}

const NOMES_DIA_CURTO = ['', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']

/** Os próximos horários livres que a Deyzi ofereceria (regra da agenda dela e o que já está ocupado). */
function HorariosDaDeyzi({ fuso, dados }: { fuso: string; dados: Semana | undefined }) {
  const agendas = useQuery({
    queryKey: ['agenda', 'config'],
    queryFn: () => api<AgendasConfig>('/agenda'),
  })
  const daDeyzi = agendas.data?.data.find((a) => a.daDeyzi)
  const config = daDeyzi?.horarios ?? agendas.data?.padrao ?? AGENDA_PADRAO
  const ocupados = [
    ...(dados?.reunioes ?? []).map((r) => ({
      inicio: r.dataVencimento,
      fim: new Date(new Date(r.dataVencimento).getTime() + 30 * 60_000).toISOString(),
    })),
    ...(dados?.google ?? [])
      .filter((g) => !g.diaInteiro)
      .map((g) => ({ inicio: g.inicio, fim: g.fim })),
  ]
  let livres: string[] = []
  try {
    livres = horariosLivres({ agora: new Date(), fuso, ocupados, config }).map((h) =>
      descreverHorario(h.inicio, fuso),
    )
  } catch {
    livres = []
  }
  const dias = config.dias.map((d) => NOMES_DIA_CURTO[d]).join(', ')
  const faixas = config.faixas.map((f) => `${f.inicio}–${f.fim}`).join(' e ')
  return (
    <section
      aria-labelledby="t-deyzi"
      className="glass flex flex-col gap-3 rounded-[24px] bg-gradient-to-br from-accent to-card px-6 py-5"
    >
      <h2 id="t-deyzi" className="text-[15px] font-semibold">
        Horários que a Deyzi oferece
      </h2>
      {agendas.isPending ? (
        <Carregando linhas={1} />
      ) : !daDeyzi ? (
        <p className="text-[13px] text-foreground/75">
          A Deyzi ainda não marca reuniões sozinha. Escolha a agenda dela em{' '}
          <LinkTexto href="/configuracoes?secao=agenda">Configurações › Agenda</LinkTexto>.
        </p>
      ) : (
        <>
          <p className="text-[13px] text-foreground/75">
            Agenda de {daDeyzi.nome}: {dias}, {faixas}, reuniões de {config.duracaoMin} min.
          </p>
          {livres.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {livres.map((h) => (
                <span
                  key={h}
                  className="rounded-full border bg-card px-3 py-1.5 text-[13px] font-medium"
                >
                  {h}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              Sem horário livre nos próximos dias.
            </p>
          )}
          <LinkTexto href="/configuracoes?secao=agenda">Mudar horários em Configurações</LinkTexto>
        </>
      )}
    </section>
  )
}

function BotaoMeet({ link }: { link: string }) {
  return (
    <a
      href={link}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-7 items-center gap-1 self-start rounded-lg bg-accent px-2 text-[12px] font-medium text-accent-foreground hover:brightness-95"
    >
      <Video className="size-3.5" /> Entrar no Meet
    </a>
  )
}

function CartaoReuniao({ r, fuso, plano }: { r: Reuniao; fuso: string; plano?: boolean }) {
  const link = r.descricao?.match(RE_MEET)?.[0]
  return (
    <article
      className={cn(
        'flex flex-col gap-1 rounded-2xl p-3',
        plano ? '' : 'bg-secondary/70',
        r.concluida && 'opacity-60',
      )}
    >
      <div className="flex items-baseline gap-2">
        <span className="text-[13px] font-semibold tabular-nums">
          {hora(r.dataVencimento, fuso)}
        </span>
        <span className="min-w-0 truncate text-[13px]">{r.contato?.nome ?? r.titulo}</span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
        {r.negocio?.servico && (
          <SeloBeneficio nome={r.negocio.servico.nome} cor={r.negocio.servico.cor} />
        )}
        <span>
          {r.autor?.nome === 'Bot' ? 'marcada pela Deyzi' : `por ${r.autor?.nome ?? '—'}`}
        </span>
        {r.negocio && <LinkTexto href={`/atendimentos/${r.negocio.id}`}>Abrir</LinkTexto>}
      </div>
      {link && !r.concluida && <BotaoMeet link={link} />}
    </article>
  )
}

function CartaoGoogle({ e, fuso, plano }: { e: EventoGoogle; fuso: string; plano?: boolean }) {
  return (
    <article
      className={cn('flex flex-col gap-1 rounded-2xl p-3', !plano && 'border border-dashed')}
    >
      <div className="flex items-baseline gap-2">
        <span className="text-[13px] font-semibold tabular-nums">
          {e.diaInteiro ? 'dia todo' : hora(e.inicio, fuso)}
        </span>
        <span className="min-w-0 truncate text-[13px]">{e.titulo}</span>
      </div>
      <span className="text-[12px] text-muted-foreground">Google Agenda</span>
      {e.link && <BotaoMeet link={e.link} />}
    </article>
  )
}

interface ValoresReuniao {
  titulo: string
  inicio: string
  duracaoMin: string
  cliente: { id: string; nome: string } | null
  negocioId: string
  google: boolean
}

function NovaReuniao({
  fuso,
  dataInicial,
  googleConectado,
  aoFechar,
}: {
  fuso: string
  /** Dia clicado no calendário ("YYYY-MM-DD"): já vem às 9h. */
  dataInicial?: string | null
  googleConectado: boolean
  aoFechar: () => void
}) {
  const qc = useQueryClient()
  const form = useForm<ValoresReuniao>({
    defaultValues: {
      titulo: '',
      inicio: dataInicial ? `${dataInicial}T09:00` : '',
      duracaoMin: '30',
      cliente: null,
      negocioId: '',
      google: googleConectado,
    },
  })
  const escolhido = form.watch('cliente')
  const atendimentos = useQuery({
    queryKey: ['atendimentos', 'do-cliente', escolhido?.id],
    queryFn: () =>
      api<Pagina<Atendimento>>('/negocios', { query: { contatoId: escolhido!.id, limit: 50 } }),
    enabled: !!escolhido,
  })
  const { isSubmitting } = form.formState

  async function criar(v: ValoresReuniao) {
    // Hora digitada vale no fuso da conta (o mesmo que a tela mostra), não no do navegador.
    const inicio = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v.inicio)
      ? paraUtc(fuso, v.inicio.slice(0, 10), v.inicio.slice(11, 16)).toISOString()
      : null
    const titulo = v.titulo.trim() || (v.cliente ? `Reunião com ${v.cliente.nome}` : '')
    if (!inicio || !titulo) {
      toast.error('Informe a data, a hora e o cliente ou um título.')
      return
    }
    try {
      await api('/agenda/reunioes', {
        body: {
          titulo,
          inicio,
          duracaoMin: Number(v.duracaoMin),
          contatoId: v.cliente?.id ?? null,
          negocioId: v.negocioId || null,
          google: v.google,
        },
      })
      qc.invalidateQueries({ queryKey: ['agenda-semana'] })
      toast.success(v.google ? 'Reunião marcada, com link do Google Meet.' : 'Reunião marcada.')
      aoFechar()
    } catch (e) {
      toast.error(mensagemDeErro(e))
    }
  }

  return (
    <section
      aria-labelledby="t-nova-reuniao"
      className="glass flex flex-col gap-3 rounded-[24px] p-4"
    >
      <div className="flex items-center">
        <h2 id="t-nova-reuniao" className="text-base font-semibold">
          Nova reunião
        </h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          onClick={aoFechar}
          aria-label="Fechar"
        >
          <X />
        </Button>
      </div>
      <form
        onSubmit={form.handleSubmit(criar)}
        noValidate
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <Campo rotulo="Cliente" htmlFor="nr-cliente">
          <Controller
            control={form.control}
            name="cliente"
            render={({ field }) => (
              <BuscaCliente
                id="nr-cliente"
                valor={field.value}
                aoMudar={(c) => {
                  field.onChange(c)
                  form.setValue('negocioId', '')
                }}
              />
            )}
          />
        </Campo>
        <Campo rotulo="Atendimento" htmlFor="nr-atend">
          <Selecao id="nr-atend" disabled={!escolhido} {...form.register('negocioId')}>
            <option value="">Nenhum</option>
            {atendimentos.data?.data.map((a) => (
              <option key={a.id} value={a.id}>
                {[a.servico?.nome ?? 'Atendimento', a.etapa?.nome].filter(Boolean).join(' · ')}
              </option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo="Título (opcional)" htmlFor="nr-titulo">
          <Texto id="nr-titulo" placeholder="Reunião com o cliente" {...form.register('titulo')} />
        </Campo>
        <Campo
          rotulo={`Data e hora (${fuso.split('/').pop()?.replace('_', ' ')})`}
          htmlFor="nr-inicio"
        >
          <Texto id="nr-inicio" type="datetime-local" {...form.register('inicio')} />
        </Campo>
        <Campo rotulo="Duração" htmlFor="nr-duracao">
          <Selecao id="nr-duracao" {...form.register('duracaoMin')}>
            {[20, 30, 45, 60, 90].map((m) => (
              <option key={m} value={m}>
                {m} minutos
              </option>
            ))}
          </Selecao>
        </Campo>
        <label className="flex items-center gap-2 self-end pb-2 text-[13px]">
          <input type="checkbox" disabled={!googleConectado} {...form.register('google')} />
          {googleConectado
            ? 'Criar no meu Google Agenda, com link do Meet'
            : 'Conecte sua agenda em Configurações para criar no Google'}
        </label>
        <div className="flex items-end justify-end gap-2 lg:col-span-3">
          <Button type="button" variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            Marcar reunião
          </Button>
        </div>
      </form>
    </section>
  )
}
