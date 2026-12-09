'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Avatar, Carregando, LinkTexto, SeloBeneficio, Vazio } from '../../_componentes/ui'
import { CamposTriagem, SeloDesfecho } from '../../_componentes/triagem'
import { api, ErroApi, mensagemDeErro, type Pagina } from '../../_lib/api'
import { chaves, useEu } from '../../_lib/consultas'
import {
  chaveDia,
  diaRelativo,
  hora,
  linkWhatsapp,
  primeiroNome,
  quando,
  separarTelefone,
} from '../../_lib/formato'
import {
  DESFECHOS,
  motivoLegivel,
  nomeRoteiro,
  STATUS_CONVERSA,
  triagemConcluida,
} from '../../_lib/rotulos'
import type { Conversa, ConversaResumo, Mensagem, StatusConversa } from '../../_lib/tipos'

// Caixa de conversas do bot (protótipo Conversas.dc.html): lista à esquerda, mensagens no
// meio e a triagem à direita. Assumir faz o bot parar de responder naquela conversa.
// Responder pelo CRM ainda não existe: depois de assumir, a resposta vai pelo WhatsApp.

const ABAS: { valor: StatusConversa | 'todas'; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'bot', rotulo: 'Bot' },
  { valor: 'humano', rotulo: 'Humano' },
  { valor: 'encerrada', rotulo: 'Encerradas' },
]

const ATUALIZAR_MS = 10_000

const TIPOS_MIDIA = { audio: 'Áudio', imagem: 'Imagem', documento: 'Documento', outro: 'Anexo' }

function textoMensagem(tipo: Mensagem['tipo'] | null, conteudo: string | null): string {
  if (!tipo || tipo === 'texto') return conteudo ?? ''
  const rotulo = TIPOS_MIDIA[tipo]
  return conteudo ? `[${rotulo}] ${conteudo}` : `[${rotulo}]`
}

/** "(96) 9••••-4567": a tela mostra só o fim do número. */
function numeroMascarado(numero: string): string {
  const t = separarTelefone(numero)
  if (!t) return numero
  return `(${t.ddd}) ${t.telefone.slice(0, 1)}••••-${t.telefone.slice(-4)}`
}

const COR_TEXTO = {
  reuniao: 'font-semibold text-emerald-800',
  desqualificado: 'text-red-800',
  humano: 'font-semibold text-orange-800',
} as const

/** Linha de situação da lista: quem conduz ou, se a triagem acabou, o resultado. */
function situacao(c: ConversaResumo): { texto: string; cor: string } {
  if (c.status === 'encerrada') return { texto: 'Encerrada', cor: 'text-slate-500' }
  if (c.status === 'humano' && !c.assumidaPor)
    return { texto: 'Precisa de humano', cor: 'font-semibold text-orange-800' }
  if (c.status === 'humano') {
    const reuniao = c.triagemDesfecho === 'reuniao' ? ' · reunião marcada' : ''
    return {
      texto: `Com ${primeiroNome(c.assumidaPorNome ?? 'a equipe')}${reuniao}`,
      cor: 'text-emerald-800',
    }
  }
  const roteiro = c.triagemRoteiro ? ` · ${nomeRoteiro(c.triagemRoteiro, true)}` : ''
  if (triagemConcluida(c.triagemDesfecho)) {
    return {
      texto: `${DESFECHOS[c.triagemDesfecho]}${roteiro}`,
      cor: COR_TEXTO[c.triagemDesfecho],
    }
  }
  return { texto: `Bot${roteiro}`, cor: 'text-accent-foreground' }
}

export function TelaConversas() {
  const busca = useSearchParams()
  const router = useRouter()
  const caminho = usePathname()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const aba = (ABAS.find((a) => a.valor === busca.get('status'))?.valor ?? 'todas') as
    StatusConversa | 'todas'
  const id = busca.get('id')

  const ir = (mudar: Record<string, string | null>) => {
    const p = new URLSearchParams(busca.toString())
    for (const [k, v] of Object.entries(mudar)) {
      if (v) p.set(k, v)
      else p.delete(k)
    }
    const s = p.toString()
    router.replace(s ? `${caminho}?${s}` : caminho, { scroll: false })
  }

  const lista = useQuery({
    queryKey: [...chaves.conversas, 'lista', aba],
    queryFn: () =>
      api<Pagina<ConversaResumo>>('/atendimento/conversas', {
        query: { status: aba === 'todas' ? undefined : aba, limit: 100 },
      }),
    refetchInterval: ATUALIZAR_MS,
  })

  const semModulo = lista.error instanceof ErroApi && lista.error.status === 403

  return (
    <div className="flex flex-col gap-4 md:h-[calc(100vh-2rem)] md:flex-row">
      <section
        aria-label="Lista de conversas"
        className={cn(
          'glass flex min-h-0 flex-col gap-2.5 rounded-2xl p-3.5 md:w-80 md:shrink-0',
          id && 'hidden md:flex',
        )}
      >
        <h1 className="px-1 pt-0.5 text-lg font-semibold">Conversas</h1>
        <div
          role="tablist"
          aria-label="Filtro"
          className="flex gap-1 rounded-[10px] bg-slate-900/5 p-[3px]"
        >
          {ABAS.map((a) => (
            <button
              key={a.valor}
              type="button"
              role="tab"
              aria-selected={aba === a.valor}
              onClick={() => ir({ status: a.valor === 'todas' ? null : a.valor })}
              className={cn(
                'flex-1 rounded-lg py-1.5 text-xs font-medium text-slate-600',
                aba === a.valor && 'bg-white font-semibold text-foreground shadow-sm',
              )}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
        <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1">
          {lista.isPending ? (
            <Carregando linhas={4} />
          ) : semModulo ? (
            <Vazio>O módulo Atendimento não está ativo nesta conta.</Vazio>
          ) : lista.isError ? (
            <Vazio>{mensagemDeErro(lista.error)}</Vazio>
          ) : !lista.data.data.length ? (
            <Vazio>Nenhuma conversa {aba === 'todas' ? 'ainda' : 'nesta aba'}.</Vazio>
          ) : (
            lista.data.data.map((c) => {
              const s = situacao(c)
              const hojeOuNao = diaRelativo(c.ultimaEm, fuso)
              return (
                <Link
                  key={c.id}
                  href={`/conversas?${new URLSearchParams({ ...(aba !== 'todas' && { status: aba }), id: c.id })}`}
                  scroll={false}
                  aria-current={c.id === id ? 'true' : undefined}
                  className={cn(
                    'flex flex-col gap-1 rounded-xl border border-transparent p-3 text-foreground hover:bg-white/70',
                    c.id === id && 'border-primary/35 bg-white/95',
                  )}
                >
                  <span className="flex justify-between gap-2">
                    <strong className="truncate text-sm">{c.contatoNome}</strong>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {hojeOuNao === 'hoje' ? hora(c.ultimaEm, fuso) : hojeOuNao}
                    </span>
                  </span>
                  <span className="truncate text-[13px] text-muted-foreground">
                    {textoMensagem(c.ultimaTipo, c.ultimaConteudo) || 'Sem mensagens'}
                  </span>
                  <span className={cn('text-[11px] font-medium', s.cor)}>{s.texto}</span>
                </Link>
              )
            })
          )}
        </div>
      </section>

      {id ? (
        <DetalheConversa id={id} fuso={fuso} aoVoltar={() => ir({ id: null })} />
      ) : (
        <section className="glass hidden flex-1 items-center justify-center rounded-2xl md:flex">
          <Vazio>Escolha uma conversa na lista.</Vazio>
        </section>
      )}
    </div>
  )
}

function DetalheConversa({
  id,
  fuso,
  aoVoltar,
}: {
  id: string
  fuso?: string
  aoVoltar: () => void
}) {
  const qc = useQueryClient()
  const eu = useEu()
  const conversa = useQuery({
    queryKey: [...chaves.conversas, id],
    queryFn: () => api<Conversa>(`/atendimento/conversas/${id}`),
    refetchInterval: ATUALIZAR_MS,
  })
  const mensagens = useQuery({
    queryKey: [...chaves.conversas, id, 'mensagens'],
    queryFn: () =>
      api<Pagina<Mensagem>>(`/atendimento/conversas/${id}/mensagens`, { query: { limit: 200 } }),
    refetchInterval: ATUALIZAR_MS,
  })
  const assumir = useMutation({
    mutationFn: () =>
      api<ConversaResumo>(`/atendimento/conversas/${id}/assumir`, { method: 'POST' }),
    onSuccess: (r) => {
      qc.setQueryData<Conversa>([...chaves.conversas, id], (c) => (c ? { ...c, ...r } : c))
      toast.success('Conversa assumida. O bot parou de responder.')
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: chaves.conversas }),
  })

  // Da mais antiga para a mais nova, separadas por dia.
  const blocos = useMemo(() => {
    const ordem = [...(mensagens.data?.data ?? [])].reverse()
    const dias: { dia: string; rotulo: string; itens: Mensagem[] }[] = []
    for (const m of ordem) {
      const dia = chaveDia(new Date(m.criadoEm), fuso)
      const ultimo = dias.at(-1)
      if (ultimo?.dia === dia) ultimo.itens.push(m)
      else {
        const r = diaRelativo(m.criadoEm, fuso)
        dias.push({ dia, rotulo: r.charAt(0).toUpperCase() + r.slice(1), itens: [m] })
      }
    }
    return dias
  }, [mensagens.data, fuso])

  const fim = useRef<HTMLDivElement>(null)
  const total = mensagens.data?.data.length ?? 0
  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' })
  }, [total, id])

  if (conversa.isPending)
    return (
      <section className="glass flex-1 rounded-2xl p-4">
        <Carregando linhas={5} />
      </section>
    )
  if (conversa.isError)
    return (
      <section className="glass flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl p-4">
        <Vazio>{mensagemDeErro(conversa.error)}</Vazio>
        <Button variant="outline" size="sm" onClick={aoVoltar}>
          Voltar à lista
        </Button>
      </section>
    )

  const c = conversa.data
  const meu = c.assumidaPor === eu.data?.usuario.id
  const deOutro = c.status === 'humano' && !!c.assumidaPor && !meu
  const podeAssumir = c.status !== 'encerrada' && !meu && !deOutro
  const whatsapp = linkWhatsapp(separarTelefone(c.numeroWhatsapp))
  const desfecho = c.triagem?.desfecho ?? null
  const chip =
    c.status === 'humano'
      ? c.assumidaPor
        ? `Com ${meu ? 'você' : primeiroNome(c.assumidaPorNome ?? 'a equipe')}`
        : 'Aguardando humano'
      : c.status === 'bot' && triagemConcluida(desfecho)
        ? DESFECHOS[desfecho]
        : STATUS_CONVERSA[c.status]
  const corChip =
    c.status === 'bot'
      ? 'bg-accent text-accent-foreground'
      : c.status === 'humano' && !c.assumidaPor
        ? 'bg-orange-50 text-orange-800'
        : c.status === 'humano'
          ? 'bg-emerald-50 text-emerald-800'
          : 'bg-slate-100 text-slate-600'

  return (
    <>
      <section
        aria-label="Conversa"
        className="glass flex min-h-[60vh] min-w-0 flex-1 flex-col overflow-hidden rounded-2xl md:min-h-0"
      >
        <header className="flex flex-wrap items-center gap-3 border-b border-slate-900/[0.06] px-4 py-3.5">
          <button
            type="button"
            onClick={aoVoltar}
            aria-label="Voltar à lista"
            className="flex size-8 items-center justify-center rounded-lg hover:bg-white/70 md:hidden"
          >
            <ArrowLeft className="size-4" />
          </button>
          <Avatar nome={c.contatoNome} className="size-10 text-sm" />
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold">{c.contatoNome}</div>
            <div className="text-xs text-muted-foreground">
              {numeroMascarado(c.numeroWhatsapp)} · desde {quando(c.criadoEm, fuso)}
            </div>
          </div>
          <span
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold',
              corChip,
            )}
          >
            <span aria-hidden="true" className="size-[7px] rounded-full bg-current" />
            {chip}
          </span>
          <div className="ml-auto flex items-center gap-2">
            {podeAssumir && (
              <Button onClick={() => assumir.mutate()} disabled={assumir.isPending}>
                {assumir.isPending ? 'Assumindo…' : 'Assumir conversa'}
              </Button>
            )}
            {meu && whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: 'outline' })}
              >
                Abrir no WhatsApp <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        </header>

        <div
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-slate-50/60 p-4"
          aria-live="polite"
        >
          {mensagens.isPending ? (
            <Carregando linhas={4} />
          ) : !total ? (
            <Vazio>Nenhuma mensagem.</Vazio>
          ) : (
            blocos.map((b) => (
              <div key={b.dia} className="flex flex-col gap-2">
                <div className="self-center rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] text-muted-foreground">
                  {b.rotulo}
                </div>
                {b.itens.map((m) => (
                  <Balao key={m.id} m={m} fuso={fuso} />
                ))}
              </div>
            ))
          )}
          <div ref={fim} />
        </div>

        <div className="border-t border-slate-900/[0.06] px-4 py-3">
          <label className="flex rounded-xl border border-slate-900/[0.08] bg-white/70 px-3.5 py-2.5">
            <span className="sr-only">Mensagem</span>
            <input
              disabled
              className="flex-1 bg-transparent text-sm text-muted-foreground outline-none"
              placeholder={
                c.status === 'encerrada'
                  ? 'Conversa encerrada.'
                  : meu
                    ? 'Responda pelo WhatsApp do escritório (envio pelo CRM vem depois).'
                    : deOutro
                      ? `${primeiroNome(c.assumidaPorNome ?? 'Outra pessoa')} está atendendo esta conversa.`
                      : c.status === 'bot'
                        ? triagemConcluida(desfecho)
                          ? 'Triagem concluída. Assuma a conversa para responder.'
                          : 'O bot está conduzindo. Assuma a conversa para responder.'
                        : 'O bot encaminhou para a equipe. Assuma a conversa para responder.'
              }
            />
          </label>
        </div>
      </section>

      <aside
        aria-label="Triagem"
        className="glass flex flex-col gap-3 rounded-2xl p-4 md:w-[300px] md:shrink-0 md:overflow-y-auto"
      >
        {c.triagem ? (
          <>
            <div>
              <div className="text-xs text-muted-foreground">Triagem</div>
              <h2 className="mt-0.5 text-base font-semibold">{nomeRoteiro(c.triagem.roteiro)}</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-md bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
                Passo {c.triagem.etapaAtual}
              </span>
              {c.triagem.desfecho !== 'em_andamento' && (
                <SeloDesfecho desfecho={c.triagem.desfecho} />
              )}
            </div>
            {c.triagem.motivoDesfecho && (
              <p className="text-[13px]">
                <span className="text-muted-foreground">Motivo: </span>
                {motivoLegivel(c.triagem.motivoDesfecho)}
              </p>
            )}
            <CamposTriagem campos={c.triagem.campos} />
          </>
        ) : (
          <Vazio>Sem triagem nesta conversa.</Vazio>
        )}
        <div className="flex flex-col gap-1.5 rounded-xl border border-slate-900/[0.06] bg-white/80 px-3 py-2.5 text-[13px]">
          {c.triagem?.servico && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Benefício</span>
              <SeloBeneficio nome={c.triagem.servico.nome} cor={c.triagem.servico.cor} />
            </div>
          )}
          {c.triagem?.negocioId && (
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">Atendimento</span>
              <LinkTexto href={`/atendimentos/${c.triagem.negocioId}`}>Abrir</LinkTexto>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">Aviso LGPD</span>
            {c.consentimento ? (
              c.consentimento.revogadoEm ? (
                <span className="font-medium text-red-700">revogado</span>
              ) : (
                <span className="font-medium text-emerald-800">
                  aceito {quando(c.consentimento.aceitoEm, fuso)}
                </span>
              )
            ) : (
              <span className="text-muted-foreground">não registrado</span>
            )}
          </div>
        </div>
        <LinkTexto href={`/clientes/${c.contatoId}`} className="font-semibold">
          Abrir ficha do cliente →
        </LinkTexto>
      </aside>
    </>
  )
}

function Balao({ m, fuso }: { m: Mensagem; fuso?: string }) {
  const doCliente = m.autor === 'cliente'
  return (
    <div
      className={cn(
        'flex max-w-[70%] flex-col gap-0.5 px-3 py-2 text-sm leading-snug',
        doCliente
          ? 'self-end rounded-[14px_14px_4px_14px] bg-accent'
          : 'self-start rounded-[14px_14px_14px_4px] border border-slate-900/[0.06] bg-white',
      )}
    >
      {m.autor === 'humano' && (
        <span className="text-[11px] font-semibold text-emerald-800">Equipe</span>
      )}
      <span className="break-words whitespace-pre-wrap">{textoMensagem(m.tipo, m.conteudo)}</span>
      <span className="self-end text-[10px] text-muted-foreground">{hora(m.criadoEm, fuso)}</span>
    </div>
  )
}
