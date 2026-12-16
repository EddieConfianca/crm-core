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

export function TelaAgenda() {
  const router = useRouter()
  const caminho = usePathname()
  const busca = useSearchParams()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario ?? 'America/Manaus'
  const hoje = chaveDia(new Date(), fuso)
  const segunda = segundaDe(busca.get('semana') ?? hoje)
  const [nova, setNova] = useState(false)

  const de = paraUtc(fuso, segunda, '00:00').toISOString()
  const ate = paraUtc(fuso, somarDias(segunda, 7), '00:00').toISOString()
  const semana = useQuery({
    queryKey: ['agenda-semana', de, ate],
    queryFn: () => api<Semana>('/agenda/eventos', { query: { de, ate } }),
    enabled: !!eu.data,
  })

  function irPara(s: string | null) {
    router.replace(s ? `${caminho}?semana=${s}` : caminho, { scroll: false })
  }

  const dias = Array.from({ length: 7 }, (_, i) => somarDias(segunda, i))
  const porDia = new Map<string, Item[]>(dias.map((d) => [d, []]))
  for (const r of semana.data?.reunioes ?? []) {
    porDia.get(chaveDia(new Date(r.dataVencimento), fuso))?.push({
      origem: 'crm',
      quando: r.dataVencimento,
      r,
    })
  }
  for (const e of semana.data?.google ?? []) {
    const dia = e.diaInteiro ? e.inicio.slice(0, 10) : chaveDia(new Date(e.inicio), fuso)
    porDia
      .get(dia)
      ?.push({ origem: 'google', quando: e.diaInteiro ? `${dia}T00:00:00Z` : e.inicio, e })
  }
  for (const lista of porDia.values()) lista.sort((a, b) => a.quando.localeCompare(b.quando))

  return (
    <>
      <header className="glass flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4">
        <h1 className="text-[22px] font-semibold">Agenda</h1>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Semana anterior"
            onClick={() => irPara(somarDias(segunda, -7))}
          >
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="sm" onClick={() => irPara(null)}>
            Hoje
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Próxima semana"
            onClick={() => irPara(somarDias(segunda, 7))}
          >
            <ChevronRight />
          </Button>
          <span className="ml-1 text-sm text-muted-foreground">
            {ddmm(segunda)} a {ddmm(somarDias(segunda, 6))}
          </span>
        </div>
        <Button className="ml-auto" size="sm" onClick={() => setNova(true)}>
          <Plus /> Nova reunião
        </Button>
      </header>

      {nova && (
        <NovaReuniao
          fuso={fuso}
          googleConectado={!!semana.data?.googleConectado}
          aoFechar={() => setNova(false)}
        />
      )}

      {semana.data && !semana.data.googleConectado && (
        <p className="px-1 text-[13px] text-muted-foreground">
          Mostrando as reuniões do CRM. Para ver também os compromissos da sua agenda do Google,{' '}
          <LinkTexto href="/configuracoes?secao=agenda">conecte a agenda</LinkTexto>.
        </p>
      )}
      {semana.data?.googleErro && (
        <p className="px-1 text-[13px] text-amber-700">
          O Google Agenda não respondeu agora; aparecem só as reuniões do CRM.
        </p>
      )}

      {semana.isPending ? (
        <Carregando linhas={5} />
      ) : semana.isError ? (
        <Vazio>{mensagemDeErro(semana.error)}</Vazio>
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

function CartaoReuniao({ r, fuso }: { r: Reuniao; fuso: string }) {
  const link = r.descricao?.match(RE_MEET)?.[0]
  return (
    <article
      className={cn(
        'flex flex-col gap-1 rounded-xl bg-white/50 p-2.5 shadow-[var(--saltado-pequeno)]',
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

function CartaoGoogle({ e, fuso }: { e: EventoGoogle; fuso: string }) {
  return (
    <article className="flex flex-col gap-1 rounded-xl border border-dashed border-slate-900/[0.12] p-2.5">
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
  googleConectado,
  aoFechar,
}: {
  fuso: string
  googleConectado: boolean
  aoFechar: () => void
}) {
  const qc = useQueryClient()
  const form = useForm<ValoresReuniao>({
    defaultValues: {
      titulo: '',
      inicio: '',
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
