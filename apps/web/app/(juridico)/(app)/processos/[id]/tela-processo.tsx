'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { linhaDeFases } from '@/lib/processos/fases'
import { dataBr, numeroCnj } from '@/lib/processos/formato'
import { cn } from '@/lib/utils'
import { AbasVidro } from '../../../_componentes/abas-vidro'
import { ProcessosDoCliente } from '../../../_componentes/processos-do-cliente'
import { Avatar, Carregando, Vazio } from '../../../_componentes/ui'
import { api, mensagemDeErro } from '../../../_lib/api'
import { chaves, useConta } from '../../../_lib/consultas'
import { chaveDia, diaMes, diaRelativo, quando } from '../../../_lib/formato'
import type { ProcessoDetalhe } from '../../../_lib/tipos'

// Página do processo (E13, prancha "Ficha do cliente · processo" do canvas de 27/12): fases,
// andamento (publicações do DJEN + movimentações do DataJud) e processos do cliente.

type Filtro = 'tudo' | 'publicacoes' | 'movimentacoes'

interface Evento {
  id: string
  quando: string // ISO ou AAAA-MM-DD
  titulo: string
  texto: string | null
  fonte: 'DJEN' | 'DataJud'
  nova: boolean
  link?: string | null
}

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function Fonte({ fonte }: { fonte: Evento['fonte'] }) {
  return (
    <span
      className={cn(
        'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        fonte === 'DJEN' ? 'bg-indigo-50 text-indigo-800' : 'bg-secondary text-muted-foreground',
      )}
    >
      {fonte}
    </span>
  )
}

function Meta({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
        {rotulo}
      </span>
      <span className="text-[13px] font-medium break-words">{valor}</span>
    </div>
  )
}

export function TelaProcesso({ id }: { id: string }) {
  const qc = useQueryClient()
  const fuso = useConta().data?.fusoHorario
  const [filtro, setFiltro] = useState<Filtro>('tudo')
  const [todos, setTodos] = useState(false)
  const r = useQuery({
    queryKey: [...chaves.processos, id],
    queryFn: () => api<ProcessoDetalhe>(`/processos/${id}`),
    refetchInterval: (q) => (q.state.data?.consultarAgora ? 8_000 : false),
  })
  const atualizar = useMutation({
    mutationFn: () => api(`/processos/${id}`, { method: 'PATCH', body: { consultarAgora: true } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...chaves.processos, id] })
      toast.success('Consultando o tribunal. O andamento atualiza em até 1 minuto.')
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  if (r.isPending) return <Carregando linhas={6} />
  if (r.isError) return <Vazio>{mensagemDeErro(r.error)}</Vazio>
  const p = r.data
  const linha = linhaDeFases(p.movimentacoes)
  const faseAtual = linha.fases.find((f) => f.estado === 'atual')
  const hoje = chaveDia(new Date(), fuso)

  const eventos: Evento[] = [
    ...p.publicacoes.map((x) => ({
      id: `p-${x.id}`,
      quando: x.disponibilizadaEm,
      titulo: [x.tipoComunicacao, x.tipoDocumento].filter(Boolean).join(' · ') || 'Publicação',
      texto: x.texto,
      fonte: 'DJEN' as const,
      nova: !x.lidaEm,
      link: `/publicacoes?id=${x.id}`,
    })),
    ...p.movimentacoes.map((m) => ({
      id: `m-${m.id}`,
      quando: m.dataHora,
      titulo: m.nome,
      texto: m.complemento,
      fonte: 'DataJud' as const,
      nova: false,
    })),
  ]
    .filter((e) =>
      filtro === 'tudo'
        ? true
        : filtro === 'publicacoes'
          ? e.fonte === 'DJEN'
          : e.fonte === 'DataJud',
    )
    .sort((a, b) => b.quando.localeCompare(a.quando))
  const visiveis = todos ? eventos : eventos.slice(0, 12)
  const dia = (q: string) =>
    q.length === 10
      ? q === hoje
        ? 'hoje'
        : `${q.slice(8, 10)}/${q.slice(5, 7)}`
      : diaRelativo(q, fuso) === 'hoje'
        ? 'hoje'
        : diaMes(q, fuso)
  const ultimo = eventos[0]

  return (
    <>
      <Link
        href={p.contato ? `/clientes/${p.contato.id}` : '/publicacoes'}
        className="flex items-center gap-1.5 self-start px-1 text-[13px] text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-3.5" />
        {p.contato ? p.contato.nome : 'Publicações'}
      </Link>
      <div className="grid items-start gap-5 lg:grid-cols-12">
        {/* Cliente */}
        <section className="glass flex flex-col items-center gap-3 rounded-[24px] px-6 py-6 text-center lg:col-span-3">
          {p.contato ? (
            <>
              <Avatar nome={p.contato.nome} className="size-16 text-xl" />
              <h1 className="font-display text-[22px] leading-tight font-medium">
                {p.contato.nome}
              </h1>
              {p.negocio?.servico && (
                <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
                  {p.negocio.servico.nome}
                </span>
              )}
              <div className="flex w-full gap-2 pt-1">
                <Button asChild variant="secondary" className="h-10 flex-1">
                  <Link href={`/clientes/${p.contato.id}`}>Ficha</Link>
                </Button>
                {p.negocio && (
                  <Button asChild variant="outline" className="h-10 flex-1">
                    <Link href={`/atendimentos/${p.negocio.id}`}>Caso</Link>
                  </Button>
                )}
              </div>
            </>
          ) : (
            <>
              <h1 className="font-display text-[22px] font-medium">Processo sem cliente</h1>
              <p className="text-[13px] text-muted-foreground">
                Ligue a um caso pela caixa de Publicações.
              </p>
            </>
          )}
        </section>

        {/* Processo e andamento */}
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-6">
          <section className="flex flex-col gap-[18px] rounded-[24px] border bg-card px-6 py-[22px]">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <span className="text-xs text-muted-foreground">
                  {['Processo judicial', p.orgao, p.tribunal].filter(Boolean).join(' · ')}
                </span>
                <h2 className="mt-1 font-display text-[22px] font-medium tabular-nums">
                  {numeroCnj(p.numero)}
                </h2>
              </div>
              {faseAtual && (
                <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                  {faseAtual.nome}
                </span>
              )}
            </div>
            <ol aria-label="Fases do processo" className="flex">
              {linha.fases.map((f, i) => (
                <li
                  key={f.id}
                  aria-current={f.estado === 'atual' ? 'step' : undefined}
                  className="relative flex flex-1 flex-col items-center gap-1.5 text-center"
                >
                  {i < linha.fases.length - 1 && (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute top-[13px] right-[calc(-50%+16px)] left-[calc(50%+16px)] h-0.5',
                        f.estado === 'feita' ? 'bg-foreground' : 'bg-border',
                      )}
                    />
                  )}
                  <span
                    className={cn(
                      'flex size-7 items-center justify-center rounded-full',
                      f.estado === 'feita' && 'bg-foreground text-background',
                      f.estado === 'atual' && 'bg-primary shadow-[0_0_0_5px_var(--accent)]',
                      f.estado === 'futura' && 'bg-border',
                    )}
                  >
                    {f.estado === 'feita' && <Check className="size-3" strokeWidth={3.2} />}
                    {f.estado === 'atual' && <span className="size-2 rounded-full bg-white" />}
                  </span>
                  <span
                    className={cn(
                      'text-xs',
                      f.estado === 'atual' ? 'font-semibold' : 'font-medium',
                      f.estado === 'futura' && 'text-muted-foreground',
                    )}
                  >
                    {f.nome}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {f.data ? MES[Number(f.data.slice(5, 7)) - 1] : ' '}
                  </span>
                </li>
              ))}
            </ol>
            <div className="grid grid-cols-2 gap-3.5 rounded-[18px] bg-secondary px-4 py-3.5 md:grid-cols-4">
              <Meta rotulo="Classe" valor={p.classe ?? '—'} />
              <Meta rotulo="Assunto" valor={p.assunto ?? '—'} />
              <Meta
                rotulo="Distribuído"
                valor={p.dataAjuizamento ? dataBr(p.dataAjuizamento) : '—'}
              />
              <Meta
                rotulo="Última atualização"
                valor={p.atualizadoNaFonteEm ? quando(p.atualizadoNaFonteEm, fuso) : '—'}
              />
            </div>
          </section>

          <section className="flex flex-col gap-3.5 rounded-[24px] border bg-card px-6 py-[22px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-semibold">Andamento</h2>
              <div className="ml-auto">
                <AbasVidro
                  rotulo="Mostrar"
                  compacta
                  ativa={filtro}
                  aoEscolher={setFiltro}
                  abas={[
                    { id: 'tudo' as const, conteudo: 'Tudo' },
                    { id: 'publicacoes' as const, conteudo: 'Publicações' },
                    { id: 'movimentacoes' as const, conteudo: 'Movimentações' },
                  ]}
                />
              </div>
            </div>
            {visiveis.length === 0 ? (
              <Vazio>
                {p.consultadoEm || !p.datajudConfigurado
                  ? 'Nada por aqui ainda.'
                  : 'Consultando o tribunal pela primeira vez…'}
              </Vazio>
            ) : (
              <ol className="flex flex-col">
                {visiveis.map((e, i) => (
                  <li key={e.id} className="relative flex gap-3.5 pb-3.5">
                    {i < visiveis.length - 1 && (
                      <span
                        aria-hidden
                        className="absolute top-[18px] -bottom-0 left-[5px] w-0.5 bg-[#EFEEF3]"
                      />
                    )}
                    <span
                      aria-hidden
                      className={cn(
                        'mt-1 size-3 shrink-0 rounded-full',
                        e.nova ? 'bg-primary shadow-[0_0_0_4px_var(--accent)]' : 'bg-[#C9C8D1]',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {e.link ? (
                          <Link
                            href={e.link}
                            className="truncate text-sm font-semibold hover:underline"
                          >
                            {e.titulo}
                          </Link>
                        ) : (
                          <span className="truncate text-sm font-semibold">{e.titulo}</span>
                        )}
                        <Fonte fonte={e.fonte} />
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                          {dia(e.quando)}
                        </span>
                      </div>
                      {e.texto && (
                        <p className="mt-1 line-clamp-3 text-[13px] leading-[1.5] text-muted-foreground">
                          {e.texto}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {eventos.length > 12 && (
              <button
                type="button"
                onClick={() => setTodos(!todos)}
                className="self-start text-xs font-semibold text-accent-foreground hover:underline"
              >
                {todos ? 'Mostrar menos' : `Mostrar tudo (${eventos.length})`}
              </button>
            )}
          </section>
        </div>

        {/* Lateral */}
        <aside className="flex flex-col gap-5 lg:col-span-3">
          <section className="flex flex-col gap-2.5 rounded-[24px] bg-foreground p-5 text-background shadow-[0_20px_40px_-24px_rgb(18_18_22/0.7)]">
            <span className="text-xs text-background/65">Última novidade</span>
            <strong className="font-display text-[22px] leading-tight font-medium">
              {ultimo ? ultimo.titulo : 'Sem novidades'}
            </strong>
            <span className="text-[13px] text-background/80">
              {ultimo ? `${dia(ultimo.quando)} · ${ultimo.fonte}` : 'O andamento aparece aqui.'}
            </span>
            {p.datajudConfigurado ? (
              <button
                type="button"
                disabled={p.consultarAgora || atualizar.isPending}
                onClick={() => atualizar.mutate()}
                className="mt-1 flex h-[38px] items-center justify-center gap-1.5 rounded-full bg-background text-[13px] font-medium text-foreground disabled:opacity-60"
              >
                <RefreshCw className={cn('size-3.5', p.consultarAgora && 'animate-spin')} />
                {p.consultarAgora ? 'Consultando…' : 'Atualizar agora'}
              </button>
            ) : null}
            <span className="text-[11px] text-background/55">
              {!p.datajudConfigurado
                ? 'Movimentações do tribunal desligadas: falta a chave do DataJud (guia do servidor, passo 15).'
                : p.ultimoErroConsulta
                  ? `Última consulta falhou: ${p.ultimoErroConsulta}`
                  : p.consultadoEm
                    ? `Consultado ${quando(p.consultadoEm, fuso)}`
                    : 'Primeira consulta em instantes'}
            </span>
          </section>
          {p.contato && <ProcessosDoCliente contatoId={p.contato.id} atualId={p.id} fuso={fuso} />}
        </aside>
      </div>
    </>
  )
}
