'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Bot, ExternalLink, MessageSquareText, Search, Send } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { preencherTexto } from '@/lib/atendimento/textos'
import { Carregando, LinkTexto, SeloBeneficio, Vazio } from '../../_componentes/ui'
import { CamposTriagem, SeloDesfecho } from '../../_componentes/triagem'
import { api, ErroApi, mensagemDeErro, type Pagina } from '../../_lib/api'
import { chaves, useEu } from '../../_lib/consultas'
import {
  chaveDia,
  diaRelativo,
  hora,
  iniciais,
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
import { SeletorEtapa } from './seletor-etapa'
import type {
  CanalConversa,
  Conversa,
  ConversaResumo,
  Mensagem,
  StatusConversa,
} from '../../_lib/tipos'

// Caixa de conversas (prancha Conversas do canvas de 18/12): lista à esquerda, mensagens no
// meio e a triagem à direita (telas largas). WhatsApp, Instagram e Facebook na mesma caixa, com seletor de
// rede. Assumir faz o bot parar de responder; a equipe responde pelo CRM, pela rede da conversa.

const ABAS: { valor: StatusConversa | 'todas'; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'bot', rotulo: 'Bot' },
  { valor: 'humano', rotulo: 'Equipe' },
  { valor: 'encerrada', rotulo: 'Encerradas' },
]

const CANAIS: CanalConversa[] = ['whatsapp', 'instagram', 'facebook']

const NOME_CANAL: Record<CanalConversa, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Facebook',
}

/** Ícone oficial da rede (arquivos de marca enviados pelo dono, em public/redes). */
function IconeRede({ canal, tamanho = 16 }: { canal: CanalConversa; tamanho?: number }) {
  return (
    <Image
      src={`/redes/${canal}.png`}
      alt={NOME_CANAL[canal]}
      width={tamanho}
      height={tamanho}
      className="shrink-0"
      unoptimized
    />
  )
}

/**
 * Seletor de rede: "Todas" e um botão redondo por rede, só com o ícone (nome ao passar o mouse),
 * anel azul no ativo e, embaixo, quantas conversas da rede esperam resposta. Diferente do
 * seletor de quem atende (lente de vidro), para não confundir os dois.
 */
function SeletorRede({
  ativa,
  aguardando,
  aoEscolher,
}: {
  ativa: CanalConversa | 'todos'
  aguardando: Partial<Record<CanalConversa, number>>
  aoEscolher: (v: CanalConversa | 'todos') => void
}) {
  return (
    <div role="radiogroup" aria-label="Rede" className="flex items-start gap-2.5">
      <button
        type="button"
        role="radio"
        aria-checked={ativa === 'todos'}
        onClick={() => aoEscolher('todos')}
        className={cn(
          'mola h-10 rounded-full px-4 text-[13px] font-medium',
          ativa === 'todos'
            ? 'bg-foreground text-background'
            : 'border bg-card text-foreground/80 hover:bg-secondary',
        )}
      >
        Todas
      </button>
      {CANAIS.map((c) => {
        const n = aguardando[c] ?? 0
        return (
          <div key={c} className="flex flex-col items-center gap-[3px]">
            <button
              type="button"
              role="radio"
              aria-checked={ativa === c}
              aria-label={n ? `${NOME_CANAL[c]}: ${n} esperando resposta` : NOME_CANAL[c]}
              title={NOME_CANAL[c]}
              onClick={() => aoEscolher(c)}
              className={cn(
                'mola grid size-10 place-items-center rounded-full border bg-card',
                ativa === c ? 'border-foreground ring-1 ring-foreground' : 'hover:bg-secondary',
              )}
            >
              <IconeRede canal={c} tamanho={20} />
            </button>
            <span
              aria-hidden
              className={cn(
                'rounded-full px-1.5 text-center text-[11px] leading-4 font-semibold',
                n ? 'bg-accent text-accent-foreground' : 'hidden',
              )}
            >
              {n || 0}
            </span>
          </div>
        )
      })}
    </div>
  )
}

const HORA_MS = 3_600_000

const ATUALIZAR_MS = 10_000

const TIPOS_MIDIA = { audio: 'Áudio', imagem: 'Imagem', documento: 'Documento', outro: 'Anexo' }

function textoMensagem(tipo: Mensagem['tipo'] | null, conteudo: string | null): string {
  if (!tipo || tipo === 'texto') return conteudo ?? ''
  const rotulo = TIPOS_MIDIA[tipo]
  return conteudo ? `[${rotulo}] ${conteudo}` : `[${rotulo}]`
}

/** "(96) 9••••-4567": a tela mostra só o fim do número. */
function numeroMascarado(numero: string | null): string {
  if (!numero) return ''
  const t = separarTelefone(numero)
  if (!t) return numero
  return `(${t.ddd}) ${t.telefone.slice(0, 1)}••••-${t.telefone.slice(-4)}`
}

type Tom = 'marca' | 'alerta' | 'neutro' | 'equipe'

const TOM: Record<Tom, string> = {
  marca: 'bg-accent text-accent-foreground',
  alerta: 'bg-amber-100 text-amber-900',
  neutro: 'bg-secondary text-foreground/75',
  equipe: 'bg-emerald-50 text-emerald-800',
}

/** Etiqueta da lista: quem conduz ou, se a triagem acabou, o resultado. */
function situacao(c: ConversaResumo, fuso?: string): { texto: string; tom: Tom } {
  if (c.status === 'encerrada') return { texto: 'Encerrada', tom: 'neutro' }
  if (c.status === 'humano' && !c.assumidaPor) {
    const h = Math.max(1, Math.round((Date.now() - new Date(c.ultimaEm).getTime()) / HORA_MS))
    return {
      texto: `Espera a equipe · ${h < 24 ? `${h} h` : diaRelativo(c.ultimaEm, fuso)}`,
      tom: 'alerta',
    }
  }
  // "Reunião marcada" só com reunião de verdade no atendimento (Deyzi ou equipe).
  if (c.reuniaoEm)
    return {
      texto: `Reunião marcada · ${diaRelativo(c.reuniaoEm, fuso)} ${hora(c.reuniaoEm, fuso)}`,
      tom: 'marca',
    }
  if (c.status === 'humano')
    return {
      texto: `Com ${primeiroNome(c.assumidaPorNome ?? 'a equipe')}${c.triagemDesfecho === 'reuniao' ? ' · qualificado' : ''}`,
      tom: 'equipe',
    }
  const roteiro = c.triagemRoteiro ? ` · ${nomeRoteiro(c.triagemRoteiro, true)}` : ''
  if (triagemConcluida(c.triagemDesfecho))
    return {
      texto: `${DESFECHOS[c.triagemDesfecho]}${roteiro}`,
      tom:
        c.triagemDesfecho === 'desqualificado'
          ? 'neutro'
          : c.triagemDesfecho === 'humano'
            ? 'alerta'
            : 'marca',
    }
  return { texto: `Com a Deyzi${roteiro}`, tom: 'neutro' }
}

export function TelaConversas() {
  const busca = useSearchParams()
  const router = useRouter()
  const caminho = usePathname()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const aba = (ABAS.find((a) => a.valor === busca.get('status'))?.valor ?? 'todas') as
    StatusConversa | 'todas'
  const canal: CanalConversa | 'todos' = CANAIS.find((c) => c === busca.get('canal')) ?? 'todos'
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
    queryKey: [...chaves.conversas, 'lista', aba, canal],
    queryFn: () =>
      api<Pagina<ConversaResumo>>('/atendimento/conversas', {
        query: {
          status: aba === 'todas' ? undefined : aba,
          canal: canal === 'todos' ? undefined : canal,
          limit: 100,
        },
      }),
    refetchInterval: ATUALIZAR_MS,
  })

  const contagem = useQuery({
    queryKey: ['conversas', 'contagem'],
    queryFn: () =>
      api<{ aguardando: Partial<Record<CanalConversa, number>> }>(
        '/atendimento/conversas/contagem',
      ),
    refetchInterval: ATUALIZAR_MS,
  })

  const semModulo = lista.error instanceof ErroApi && lista.error.status === 403
  const [filtro, setFiltro] = useState('')
  const termo = filtro.trim().toLowerCase()
  const digitos = termo.replace(/\D/g, '')
  const itens = (lista.data?.data ?? []).filter(
    (c) =>
      !termo ||
      c.contatoNome.toLowerCase().includes(termo) ||
      (digitos.length >= 3 && (c.numeroWhatsapp ?? '').includes(digitos)),
  )

  return (
    <div className="flex flex-col gap-5 md:h-[calc(100vh-9.5rem)] md:min-h-[600px] md:flex-row">
      <section
        aria-label="Lista de conversas"
        className={cn(
          'glass flex min-h-0 flex-col gap-3.5 rounded-[24px] p-[18px] md:w-[360px] md:shrink-0',
          id && 'hidden md:flex',
        )}
      >
        <div className="flex items-center gap-2">
          <h1 className="font-display text-2xl font-medium">Conversas</h1>
          <SeletorModo />
        </div>
        <label className="flex h-[42px] items-center gap-2 rounded-[14px] bg-secondary px-3 focus-within:ring-[3px] focus-within:ring-ring/50">
          <Search className="size-4 text-muted-foreground" />
          <span className="sr-only">Buscar</span>
          <input
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Buscar nome ou número"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <SeletorRede
          ativa={canal}
          aguardando={contagem.data?.aguardando ?? {}}
          aoEscolher={(v) => ir({ canal: v === 'todos' ? null : v })}
        />
        <div role="tablist" aria-label="Filtro" className="flex gap-4 border-b text-[13px]">
          {ABAS.map((a) => (
            <button
              key={a.valor}
              type="button"
              role="tab"
              aria-selected={aba === a.valor}
              onClick={() => ir({ status: a.valor === 'todas' ? null : a.valor })}
              className={cn(
                '-mb-px border-b-2 py-1.5 outline-none focus-visible:text-foreground',
                aba === a.valor
                  ? 'border-primary font-semibold text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
        <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-1">
          {lista.isPending ? (
            <Carregando linhas={4} />
          ) : semModulo ? (
            <Vazio>O módulo Atendimento não está ativo nesta conta.</Vazio>
          ) : lista.isError ? (
            <Vazio>{mensagemDeErro(lista.error)}</Vazio>
          ) : !itens.length ? (
            <Vazio>
              {termo
                ? 'Ninguém com esse nome ou número.'
                : `Nenhuma conversa ${aba === 'todas' && canal === 'todos' ? 'ainda' : 'neste filtro'}.`}
            </Vazio>
          ) : (
            itens.map((c) => {
              const s = situacao(c, fuso)
              const hojeOuNao = diaRelativo(c.ultimaEm, fuso)
              const aberta = c.id === id
              return (
                <li key={c.id}>
                  <Link
                    href={`/conversas?${new URLSearchParams({
                      ...(aba !== 'todas' && { status: aba }),
                      ...(canal !== 'todos' && { canal }),
                      id: c.id,
                    })}`}
                    scroll={false}
                    aria-current={aberta ? 'true' : undefined}
                    className={cn(
                      'flex gap-3 rounded-2xl p-3 text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                      aberta ? 'bg-accent' : 'hover:bg-secondary',
                    )}
                  >
                    <span className="relative block size-10 shrink-0">
                      <span
                        className={cn(
                          'flex size-10 items-center justify-center rounded-full text-[13px] font-semibold',
                          aberta ? 'bg-foreground text-background' : 'bg-secondary',
                        )}
                      >
                        {iniciais(c.contatoNome)}
                      </span>
                      <span className="absolute -right-1 -bottom-1 flex rounded-full bg-card p-0.5">
                        <IconeRede canal={c.canal} tamanho={13} />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex gap-1.5">
                        <strong className="truncate text-sm font-semibold">{c.contatoNome}</strong>
                        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                          {hojeOuNao === 'hoje' ? hora(c.ultimaEm, fuso) : hojeOuNao}
                        </span>
                      </span>
                      <span className="block truncate text-[13px] text-foreground/70">
                        {c.ultimaAutor === 'bot'
                          ? 'Deyzi: '
                          : c.ultimaAutor === 'humano'
                            ? 'Você: '
                            : ''}
                        {textoMensagem(c.ultimaTipo, c.ultimaConteudo) || 'Sem mensagens'}
                      </span>
                      <span
                        className={cn(
                          'mt-1.5 inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-semibold',
                          aberta && s.tom === 'marca'
                            ? 'bg-card text-accent-foreground'
                            : TOM[s.tom],
                        )}
                      >
                        {s.texto}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })
          )}
        </ul>
      </section>

      {id ? (
        <DetalheConversa id={id} fuso={fuso} aoVoltar={() => ir({ id: null })} />
      ) : (
        <section className="glass hidden flex-1 flex-col items-center justify-center gap-2 rounded-[24px] md:flex">
          <MessageSquareText className="size-8 text-muted-foreground/60" />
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
  const [rascunho, setRascunho] = useState('')
  const [verTriagem, setVerTriagem] = useState(false)
  const enviar = useMutation({
    mutationFn: (texto: string) =>
      api<Mensagem>(`/atendimento/conversas/${id}/mensagens`, { method: 'POST', body: { texto } }),
    onSuccess: () => setRascunho(''),
    onError: (e) => toast.error(mensagemDeErro(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: chaves.conversas }),
  })
  const devolver = useMutation({
    mutationFn: () =>
      api<ConversaResumo & { followUp: { proximoEm: string } | null }>(
        `/atendimento/conversas/${id}/devolver`,
        { method: 'POST' },
      ),
    onSuccess: (r) => {
      toast.success(
        r.followUp
          ? `Conversa com a Deyzi. Sem resposta, o 1º lembrete sai ${diaRelativo(r.followUp.proximoEm, fuso)} às ${hora(r.followUp.proximoEm, fuso)}.`
          : 'Conversa com a Deyzi (lembretes desligados neste funil).',
      )
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: chaves.conversas }),
  })
  const assumir = useMutation({
    mutationFn: () =>
      api<ConversaResumo & { saudacao: Saudacao | null }>(`/atendimento/conversas/${id}/assumir`, {
        method: 'POST',
      }),
    onSuccess: ({ saudacao, ...r }) => {
      qc.setQueryData<Conversa>([...chaves.conversas, id], (c) => (c ? { ...c, ...r } : c))
      if (saudacao?.enviada) {
        toast.success('Conversa assumida. Sua saudação já foi enviada.')
      } else if (saudacao) {
        // Modo manual (ou falha no envio): a saudação fica no campo para revisar e enviar.
        setRascunho(saudacao.texto)
        if (saudacao.erro) toast.error(`Saudação não enviada: ${saudacao.erro}`)
        else toast.success('Conversa assumida. Sua saudação está no campo, pronta para enviar.')
      } else {
        toast.success('Conversa assumida. O bot parou de responder.')
      }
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
      <section className="glass flex-1 rounded-[24px] p-4">
        <Carregando linhas={5} />
      </section>
    )
  if (conversa.isError)
    return (
      <section className="glass flex flex-1 flex-col items-center justify-center gap-2 rounded-[24px] p-4">
        <Vazio>{mensagemDeErro(conversa.error)}</Vazio>
        <Button variant="outline" size="sm" onClick={aoVoltar}>
          Voltar à lista
        </Button>
      </section>
    )

  const c = conversa.data
  const meu = c.assumidaPor === eu.data?.usuario.id
  const admin = eu.data?.usuario.papel === 'dono' || eu.data?.usuario.papel === 'admin'
  const deOutro = c.status === 'humano' && !!c.assumidaPor && !meu
  const podeAssumir = c.status !== 'encerrada' && !meu && !deOutro
  const whatsapp =
    c.canal === 'whatsapp' && c.numeroWhatsapp
      ? linkWhatsapp(separarTelefone(c.numeroWhatsapp))
      : null
  // Instagram e Facebook: a Meta só deixa responder até 24 h da última mensagem do cliente
  // (até 7 dias como atendimento humano).
  const idade = c.ultimaDoClienteEm ? Date.now() - new Date(c.ultimaDoClienteEm).getTime() : 0
  const janelaFechada = c.canal !== 'whatsapp' && idade > 7 * 24 * HORA_MS
  const foraDe24h = c.canal !== 'whatsapp' && idade > 24 * HORA_MS && !janelaFechada
  const podeResponder = c.status === 'humano' && (!c.assumidaPor || meu) && !janelaFechada
  const mandar = () => {
    const t = rascunho.trim()
    if (t && !enviar.isPending) enviar.mutate(t)
  }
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
          : 'bg-secondary text-muted-foreground'

  return (
    <>
      <section
        aria-label="Conversa"
        className="glass flex min-h-[60vh] min-w-0 flex-1 flex-col overflow-hidden rounded-[24px] md:min-h-0"
      >
        <header className="flex flex-wrap items-center gap-3 border-b px-5 py-4">
          <button
            type="button"
            onClick={aoVoltar}
            aria-label="Voltar à lista"
            className="flex size-8 items-center justify-center rounded-lg hover:bg-secondary md:hidden"
          >
            <ArrowLeft className="size-4" />
          </button>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background">
            {iniciais(c.contatoNome)}
          </span>
          <div className="min-w-0">
            <div className="truncate text-base font-semibold">{c.contatoNome}</div>
            <div className="text-xs text-muted-foreground">
              {c.canal === 'whatsapp' ? numeroMascarado(c.numeroWhatsapp) : NOME_CANAL[c.canal]} ·
              desde {quando(c.criadoEm, fuso)}
            </div>
          </div>
          <span
            className={cn(
              'flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
              corChip,
            )}
          >
            <span aria-hidden="true" className="size-[7px] rounded-full bg-current" />
            {chip}
          </span>
          <SeletorEtapa conversa={c} />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="h-10 text-[13px] 2xl:hidden"
              aria-expanded={verTriagem}
              onClick={() => setVerTriagem((v) => !v)}
            >
              Triagem
            </Button>
            {podeAssumir && (
              <Button
                onClick={() => assumir.mutate()}
                disabled={assumir.isPending}
                className="h-10 text-[13px]"
              >
                {assumir.isPending ? 'Assumindo…' : 'Assumir conversa'}
              </Button>
            )}
            {c.status === 'humano' && (meu || (!c.assumidaPor && admin)) && (
              <Button
                variant="outline"
                className="h-10 text-[13px]"
                onClick={() => devolver.mutate()}
                disabled={devolver.isPending}
                title="A Deyzi volta a atender; sem resposta, ela manda os lembretes do funil"
              >
                <Bot /> {devolver.isPending ? 'Devolvendo…' : 'Devolver ao bot'}
              </Button>
            )}
            {meu && whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className={cn(buttonVariants({ variant: 'outline' }), 'h-10 text-[13px]')}
              >
                WhatsApp <ExternalLink className="size-3.5" />
              </a>
            )}
            {c.triagem?.negocioId && (
              <Link
                href={`/atendimentos/${c.triagem.negocioId}`}
                className={cn(buttonVariants({ variant: 'secondary' }), 'h-10 text-[13px]')}
              >
                Abrir atendimento
              </Link>
            )}
          </div>
        </header>

        <div
          className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto bg-[#fbfbfd] p-5 dark:bg-background"
          aria-live="polite"
        >
          {mensagens.isPending ? (
            <Carregando linhas={4} />
          ) : !total ? (
            <Vazio>Nenhuma mensagem.</Vazio>
          ) : (
            blocos.map((b) => (
              <div key={b.dia} className="flex flex-col gap-2.5">
                <div className="mb-1.5 self-center rounded-full bg-[#f1f0f5] px-2.5 py-1 text-[11px] text-muted-foreground dark:bg-secondary">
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

        <div className="border-t px-4 py-3.5">
          {foraDe24h && podeResponder && (
            <p className="mb-2 text-xs text-orange-800">
              Passou de 24 h da última mensagem: a resposta vai como atendimento humano (vale até 7
              dias).
            </p>
          )}
          <form
            className="flex items-end gap-2.5"
            onSubmit={(e) => {
              e.preventDefault()
              mandar()
            }}
          >
            <MenuTextos
              desativado={!podeResponder || enviar.isPending}
              variaveis={{
                nome: c.contatoNome,
                meuNome: eu.data?.usuario.nome ?? '',
                escritorio: eu.data?.conta.nome ?? '',
              }}
              aoEscolher={(t) => setRascunho((atual) => (atual.trim() ? `${atual}\n${t}` : t))}
            />
            <label className="flex min-h-11 flex-1 items-center rounded-[22px] bg-secondary px-[18px] py-2.5 focus-within:ring-[3px] focus-within:ring-ring/50">
              <span className="sr-only">Mensagem</span>
              <textarea
                rows={1}
                value={rascunho}
                onChange={(e) => setRascunho(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    mandar()
                  }
                }}
                disabled={!podeResponder || enviar.isPending}
                maxLength={4000}
                className="max-h-32 flex-1 resize-none bg-transparent text-sm outline-none disabled:text-muted-foreground"
                placeholder={
                  c.status === 'encerrada'
                    ? 'Conversa encerrada.'
                    : janelaFechada
                      ? 'Passaram 7 dias da última mensagem: a Meta só libera quando a pessoa escrever de novo.'
                      : podeResponder
                        ? `Responder pelo ${NOME_CANAL[c.canal]}…`
                        : deOutro
                          ? `${primeiroNome(c.assumidaPorNome ?? 'Outra pessoa')} está atendendo esta conversa.`
                          : c.status === 'bot'
                            ? triagemConcluida(desfecho)
                              ? 'Triagem concluída. Assuma a conversa para responder.'
                              : 'O bot está conduzindo. Assuma a conversa para responder.'
                            : 'Assuma a conversa para responder.'
                }
              />
            </label>
            <Button
              type="submit"
              size="lg"
              disabled={!podeResponder || !rascunho.trim() || enviar.isPending}
            >
              <Send />
              {enviar.isPending ? 'Enviando…' : 'Enviar'}
            </Button>
          </form>
        </div>
      </section>

      <aside
        aria-label="Triagem"
        className={cn(
          'glass flex-col gap-3 rounded-[24px] p-5 md:w-[300px] md:shrink-0 md:overflow-y-auto 2xl:flex',
          verTriagem ? 'flex' : 'hidden',
        )}
      >
        {c.followUp && (
          <div className="rounded-xl bg-accent/60 px-3 py-2 text-[13px] text-accent-foreground">
            <div className="font-semibold">Com a Deyzi: lembretes</div>
            <div>
              {c.followUp.enviados} de {c.followUp.total} enviados ·{' '}
              {c.followUp.enviados < c.followUp.total ? 'próximo' : 'encerra'}{' '}
              {diaRelativo(c.followUp.proximoEm, fuso)} às {hora(c.followUp.proximoEm, fuso)}
            </div>
          </div>
        )}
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
        <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-card px-3 py-2.5 text-[13px]">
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
        'flex max-w-[70%] flex-col gap-0.5 px-3.5 py-2.5 text-sm leading-[1.45]',
        // Lead à esquerda; Deyzi (tom claro da marca) e equipe (grafite) à direita.
        doCliente
          ? 'self-start rounded-[18px_18px_18px_6px] border border-[#ecebf1] bg-card'
          : m.autor === 'humano'
            ? 'self-end rounded-[18px_18px_6px_18px] bg-[#121216] text-white'
            : 'self-end rounded-[18px_18px_6px_18px] bg-accent',
      )}
    >
      {m.autor === 'humano' && (
        <span className="text-[11px] font-semibold text-[var(--tinta-clara,#c4b5fd)]">Equipe</span>
      )}
      {m.autor === 'bot' && (
        <span className="text-[11px] font-semibold text-accent-foreground">Deyzi</span>
      )}
      <span className="break-words whitespace-pre-wrap">{textoMensagem(m.tipo, m.conteudo)}</span>
      <span
        className={cn(
          'self-end text-[10px]',
          m.autor === 'humano' ? 'text-white/60' : 'text-muted-foreground',
        )}
      >
        {hora(m.criadoEm, fuso)}
      </span>
    </div>
  )
}

interface Saudacao {
  modo: 'manual' | 'autonomo'
  texto: string
  enviada: boolean
  erro?: string
}

interface TextoPadrao {
  id: string
  titulo: string
  texto: string
  saudacao: boolean
  daEquipe: boolean
}

/** Manual: o CRM prepara (saudação no campo). Autônomo: o CRM faz sozinho (envia a saudação). */
function SeletorModo() {
  const qc = useQueryClient()
  const modo = useQuery({
    queryKey: ['atendimento', 'modo'],
    queryFn: () => api<{ modo: 'manual' | 'autonomo' }>('/atendimento/modo'),
  })
  const mudar = useMutation({
    mutationFn: (m: 'manual' | 'autonomo') =>
      api('/atendimento/modo', { method: 'PUT', body: { modo: m } }),
    onSuccess: (_, m) => {
      qc.setQueryData(['atendimento', 'modo'], { modo: m })
      toast.success(
        m === 'autonomo'
          ? 'Modo autônomo: ao assumir, sua saudação sai sozinha.'
          : 'Modo manual: ao assumir, sua saudação fica no campo para você enviar.',
      )
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })
  if (!modo.data) return null
  return (
    <div
      role="radiogroup"
      aria-label="Modo de atendimento"
      className="ml-auto flex rounded-full bg-secondary p-[3px]"
    >
      {(['manual', 'autonomo'] as const).map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={modo.data.modo === m}
          disabled={mudar.isPending}
          onClick={() => modo.data.modo !== m && mudar.mutate(m)}
          title={
            m === 'manual'
              ? 'O CRM prepara (ex.: saudação no campo) e você envia'
              : 'O CRM faz sozinho (ex.: envia sua saudação ao assumir)'
          }
          className={cn(
            'rounded-full px-2.5 py-[5px] text-xs',
            modo.data.modo === m
              ? 'bg-card font-semibold text-foreground shadow-[0_1px_2px_rgb(16_16_24/0.08)]'
              : 'text-muted-foreground',
          )}
        >
          {m === 'manual' ? 'Manual' : 'Autônomo'}
        </button>
      ))}
    </div>
  )
}

/** Botão "Textos": escolhe um texto padrão, já com o nome do lead, e põe no campo. */
function MenuTextos({
  desativado,
  variaveis,
  aoEscolher,
}: {
  desativado: boolean
  variaveis: { nome: string; meuNome: string; escritorio: string }
  aoEscolher: (texto: string) => void
}) {
  const [aberto, setAberto] = useState(false)
  const textos = useQuery({
    queryKey: ['atendimento', 'textos'],
    queryFn: () => api<{ data: TextoPadrao[] }>('/atendimento/textos'),
    enabled: aberto,
  })
  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-11"
        aria-label="Textos padrão"
        title="Textos padrão"
        aria-expanded={aberto}
        disabled={desativado}
        onClick={() => setAberto((a) => !a)}
      >
        <MessageSquareText />
      </Button>
      {aberto && (
        <div
          role="menu"
          aria-label="Textos padrão"
          className="vidro-forte absolute bottom-12 left-0 z-20 flex max-h-80 w-80 flex-col gap-1 overflow-y-auto rounded-[24px] p-2"
          onKeyDown={(e) => e.key === 'Escape' && setAberto(false)}
        >
          {textos.isPending ? (
            <Carregando linhas={2} />
          ) : !textos.data?.data.length ? (
            <p className="p-2 text-[13px] text-muted-foreground">
              Nenhum texto ainda. Crie em{' '}
              <LinkTexto href="/configuracoes?secao=textos">
                Configurações › Textos padrão
              </LinkTexto>
              .
            </p>
          ) : (
            textos.data.data.map((t) => (
              <button
                key={t.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  aoEscolher(preencherTexto(t.texto, variaveis))
                  setAberto(false)
                }}
                className="flex flex-col gap-0.5 rounded-xl px-2.5 py-2 text-left hover:bg-secondary"
              >
                <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                  {t.titulo}
                  {t.saudacao && (
                    <span className="text-[10px] font-medium text-emerald-800">saudação</span>
                  )}
                  {t.daEquipe && (
                    <span className="text-[10px] font-medium text-muted-foreground">equipe</span>
                  )}
                </span>
                <span className="line-clamp-2 text-[12px] text-muted-foreground">
                  {preencherTexto(t.texto, variaveis)}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
