'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Plus, Video, X } from 'lucide-react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { paraUtc } from '@crmcore/juridico'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AbasVidro } from '../../_componentes/abas-vidro'
import { BuscaCliente } from '../../_componentes/busca-cliente'
import { Campo, Selecao, Texto } from '../../_componentes/campos'
import { Carregando, LinkTexto, SeloBeneficio, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro, type Pagina } from '../../_lib/api'
import { useEu } from '../../_lib/consultas'
import { chaveDia, hora } from '../../_lib/formato'
import type { Atendimento } from '../../_lib/tipos'

// Aba Agenda (E12, 16/12): semana com as reuniões do CRM (marcadas pela Deyzi ou pela equipe) e,
// para quem conectou a própria agenda do Google, os outros compromissos dela.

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
  const [diaAberto, setDiaAberto] = useState<string | null>(null)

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
    setDiaAberto(null)
    router.replace(p.size ? `${caminho}?${p}` : caminho, { scroll: false })
  }

  const passo = (n: number) =>
    vista === 'mes' ? somarMeses(primeiro, n) : somarDias(segundaDe(referencia), 7 * n)
  const titulo =
    vista === 'mes'
      ? `${MESES[Number(primeiro.slice(5, 7)) - 1]!.replace(/^./, (c) => c.toUpperCase())} de ${primeiro.slice(0, 4)}`
      : `${ddmm(dias[0]!)} a ${ddmm(dias[6]!)}`

  return (
    <>
      <header className="glass flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4">
        <h1 className="text-[22px] font-semibold">Agenda</h1>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={vista === 'mes' ? 'Mês anterior' : 'Semana anterior'}
            onClick={() => ir({ data: passo(-1) })}
          >
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="sm" onClick={() => ir({ data: null })}>
            Hoje
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={vista === 'mes' ? 'Próximo mês' : 'Próxima semana'}
            onClick={() => ir({ data: passo(1) })}
          >
            <ChevronRight />
          </Button>
          <span className="ml-1 text-sm font-medium">{titulo}</span>
        </div>
        <AbasVidro
          rotulo="Visualização"
          compacta
          ativa={vista}
          aoEscolher={(v) => ir({ vista: v as Vista })}
          abas={[
            { id: 'mes', conteudo: 'Mês' },
            { id: 'semana', conteudo: 'Semana' },
          ]}
        />
        <Button className="ml-auto" size="sm" onClick={() => setNova({ data: null })}>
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

      {consulta.data && !consulta.data.googleConectado && (
        <p className="px-1 text-[13px] text-muted-foreground">
          Mostrando as reuniões do CRM. Para ver também os compromissos da sua agenda do Google,{' '}
          <LinkTexto href="/configuracoes?secao=agenda">conecte a agenda</LinkTexto>.
        </p>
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
        <GradeMes
          dias={dias}
          mes={primeiro.slice(0, 7)}
          hoje={hoje}
          fuso={fuso}
          porDia={porDia}
          diaAberto={diaAberto}
          aoAbrirDia={setDiaAberto}
          aoNovaNoDia={(d) => {
            setDiaAberto(null)
            setNova({ data: d })
          }}
        />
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
                  'glass flex min-h-32 flex-col gap-2 rounded-2xl p-3.5',
                  d === hoje && 'ring-2 ring-primary/40',
                )}
              >
                <h2 className="flex items-baseline gap-1.5 text-sm font-semibold">
                  {NOMES_DIA[i]}
                  <span className="font-normal text-muted-foreground">{ddmm(d)}</span>
                  {d === hoje && <span className="ml-auto text-[11px] text-primary">hoje</span>}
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

/**
 * Calendário do mês. Clique no espaço vazio do dia: abre o card do dia (todos os compromissos e
 * "Nova reunião" com a data). Mouse (ou foco) num compromisso: card com os detalhes.
 */
function GradeMes({
  dias,
  mes,
  hoje,
  fuso,
  porDia,
  diaAberto,
  aoAbrirDia,
  aoNovaNoDia,
}: {
  dias: string[]
  mes: string
  hoje: string
  fuso: string
  porDia: Map<string, Item[]>
  diaAberto: string | null
  aoAbrirDia: (d: string | null) => void
  aoNovaNoDia: (d: string) => void
}) {
  return (
    <div className="glass overflow-visible rounded-2xl p-2">
      <div className="grid grid-cols-7 gap-1 px-1 pb-1" aria-hidden>
        {SIGLAS_DIA.map((d) => (
          <div key={d} className="px-1.5 text-[11px] font-semibold text-muted-foreground uppercase">
            {d}
          </div>
        ))}
      </div>
      <div role="grid" aria-label="Calendário do mês" className="flex flex-col gap-1">
        {Array.from({ length: dias.length / 7 }, (_, s) => (
          <div key={s} role="row" className="grid grid-cols-7 gap-1">
            {dias.slice(s * 7, s * 7 + 7).map((d, j) => {
              const i = s * 7 + j
              const itens = porDia.get(d) ?? []
              const doMes = d.startsWith(mes)
              const aberto = diaAberto === d
              return (
                <div
                  key={d}
                  role="gridcell"
                  aria-label={`${NOMES_DIA[i % 7]}, ${ddmm(d)}: ${itens.length || 'nenhum'} compromisso${itens.length === 1 ? '' : 's'}`}
                  tabIndex={0}
                  onClick={(e) => {
                    // Só o espaço vazio do dia abre o card (não um compromisso).
                    if ((e.target as HTMLElement).closest('[data-compromisso]')) return
                    aoAbrirDia(aberto ? null : d)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      aoAbrirDia(aberto ? null : d)
                    }
                    if (e.key === 'Escape') aoAbrirDia(null)
                  }}
                  className={cn(
                    'relative flex min-h-24 cursor-pointer flex-col gap-1 rounded-xl p-1.5 text-left outline-none hover:bg-white/50 focus-visible:ring-2 focus-visible:ring-primary/50',
                    doMes ? 'bg-white/35' : 'bg-transparent opacity-55',
                    aberto && 'bg-white/80',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-6 place-items-center rounded-full text-[12px] font-semibold',
                      d === hoje ? 'bg-primary text-primary-foreground' : 'text-slate-700',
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
                  {aberto && (
                    <CardDoDia
                      dia={d}
                      rotulo={`${NOMES_DIA[i % 7]}, ${ddmm(d)}`}
                      itens={itens}
                      fuso={fuso}
                      ladoDireito={i % 7 >= 4}
                      aoFechar={() => aoAbrirDia(null)}
                      aoNova={() => aoNovaNoDia(d)}
                    />
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Linha curta do compromisso no calendário; o card de detalhes aparece no mouse ou no foco. */
function Compromisso({ item, fuso }: { item: Item; fuso: string }) {
  const [aberto, setAberto] = useState(false)
  const crm = item.origem === 'crm'
  const horaTxt = item.origem === 'google' && item.e.diaInteiro ? 'dia' : hora(item.quando, fuso)
  const nome = crm ? (item.r.contato?.nome ?? item.r.titulo) : item.e.titulo
  return (
    <div
      data-compromisso
      className="relative"
      onMouseEnter={() => setAberto(true)}
      onMouseLeave={() => setAberto(false)}
      onFocus={() => setAberto(true)}
      onBlur={() => setAberto(false)}
    >
      <button
        type="button"
        className={cn(
          'flex w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-left text-[11px]',
          crm
            ? 'bg-accent text-accent-foreground'
            : 'border border-dashed border-slate-900/[0.15] text-slate-700',
          crm && item.r.concluida && 'opacity-60',
        )}
      >
        <span className="font-semibold tabular-nums">{horaTxt}</span>
        <span className="truncate">{nome}</span>
      </button>
      {aberto && (
        <div role="tooltip" className="absolute top-full left-0 z-30 w-64 pt-1">
          <div className="vidro-forte rounded-2xl p-2.5">
            {crm ? (
              <CartaoReuniao r={item.r} fuso={fuso} variante="plano" />
            ) : (
              <CartaoGoogle e={item.e} fuso={fuso} variante="plano" />
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function CardDoDia({
  dia,
  rotulo,
  itens,
  fuso,
  ladoDireito,
  aoFechar,
  aoNova,
}: {
  dia: string
  rotulo: string
  itens: Item[]
  fuso: string
  ladoDireito: boolean
  aoFechar: () => void
  aoNova: () => void
}) {
  return (
    <div
      role="dialog"
      aria-label={rotulo}
      data-compromisso
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'vidro-forte absolute animate-[entrada-mola_.35s_var(--mola)] top-0 z-20 flex w-72 cursor-default flex-col gap-2 rounded-2xl p-3',
        ladoDireito ? 'right-0' : 'left-0',
      )}
    >
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold">{rotulo}</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          aria-label="Fechar"
          onClick={aoFechar}
        >
          <X />
        </Button>
      </div>
      {itens.length ? (
        <div className="flex max-h-72 flex-col gap-2 overflow-y-auto">
          {itens.map((it) =>
            it.origem === 'crm' ? (
              <CartaoReuniao key={it.r.id} r={it.r} fuso={fuso} variante="lista" />
            ) : (
              <CartaoGoogle key={it.e.id} e={it.e} fuso={fuso} variante="lista" />
            ),
          )}
        </div>
      ) : (
        <p className="text-[13px] text-muted-foreground">Nenhum compromisso neste dia.</p>
      )}
      <Button size="sm" onClick={aoNova} aria-label={`Nova reunião em ${ddmm(dia)}`}>
        <Plus /> Nova reunião neste dia
      </Button>
    </div>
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

/**
 * Como o cartão aparece: `cartao` solto na semana (fundo e sombra próprios); `lista` dentro de
 * um painel de vidro (só fundo, sem sombra: evita sombra dentro de sombra); `plano` sozinho num
 * painel (sem fundo nem sombra: o painel já é o cartão).
 */
type Variante = 'cartao' | 'lista' | 'plano'

const ESTILO_VARIANTE: Record<Variante, string> = {
  cartao: 'rounded-xl bg-white/50 p-2.5 shadow-[var(--saltado-pequeno)]',
  lista: 'rounded-xl bg-white/55 p-2.5',
  plano: 'p-0.5',
}

function CartaoReuniao({
  r,
  fuso,
  variante = 'cartao',
}: {
  r: Reuniao
  fuso: string
  variante?: Variante
}) {
  const link = r.descricao?.match(RE_MEET)?.[0]
  return (
    <article
      className={cn('flex flex-col gap-1', ESTILO_VARIANTE[variante], r.concluida && 'opacity-60')}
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

function CartaoGoogle({
  e,
  fuso,
  variante = 'cartao',
}: {
  e: EventoGoogle
  fuso: string
  variante?: Variante
}) {
  return (
    <article
      className={cn(
        'flex flex-col gap-1',
        variante === 'plano'
          ? 'p-0.5'
          : 'rounded-xl border border-dashed border-slate-900/[0.12] p-2.5',
      )}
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
    <section aria-labelledby="t-nova-reuniao" className="glass flex flex-col gap-3 rounded-2xl p-4">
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
