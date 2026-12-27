'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ArrowUp, Check, Sparkles, X } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EXEMPLOS, interpretar, normalizar, type Comando } from '@/lib/assistente/interpretar'
import { numeroCnj } from '@/lib/processos/formato'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro, type Pagina } from '../_lib/api'
import { chaves, useBeneficios, useConta, useFunis } from '../_lib/consultas'
import { chaveDia, diaRelativo, hora, localParaIso } from '../_lib/formato'
import { MOTIVOS_PERDA } from '../_lib/rotulos'
import type { Atendimento, Cliente, ConversaResumo, Etapa, Processo, Tarefa } from '../_lib/tipos'

// Assistente, camada 1 (E21, prancha "Assistente" do canvas de 27/12): botão flutuante no canto
// inferior direito, painel de conversa, comandos sem IA. Toda ação que muda dado passa por um
// cartão de confirmação e vai para a auditoria como "via Assistente".

type Acao =
  | {
      tipo: 'tarefa'
      titulo: string
      cliente: Cliente | null
      data: string | null
      hora: string | null
    }
  | { tipo: 'mover'; cliente: Cliente; atendimento: Atendimento | null; etapa: Etapa }
  | { tipo: 'desqualificar'; cliente: Cliente; atendimento: Atendimento; motivo: string }
  | { tipo: 'nota'; cliente: Cliente; texto: string }

type Conteudo =
  | { tipo: 'texto'; texto: string; link?: { href: string; rotulo: string } }
  | { tipo: 'lista'; titulo: string; itens: { texto: string; detalhe?: string; href?: string }[] }
  | {
      tipo: 'confirmar'
      acao: Acao
      estado: 'aberto' | 'feito' | 'cancelado' | 'erro'
      erro?: string
    }
  | { tipo: 'escolher'; texto: string; opcoes: Cliente[]; comando: Comando }

interface Mensagem {
  id: number
  de: 'eu' | 'bot'
  conteudo: Conteudo
}

const ROTULO_ACAO: Record<Acao['tipo'], string> = {
  tarefa: 'Criar tarefa',
  mover: 'Mover de etapa',
  desqualificar: 'Desqualificar',
  nota: 'Anotar na ficha',
}

function dataBr(d: string) {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
}

function linhasDaAcao(a: Acao): [string, string][] {
  if (a.tipo === 'tarefa')
    return [
      ['Tarefa', a.titulo],
      ['Cliente', a.cliente?.nome ?? '—'],
      ['Quando', a.data ? `${dataBr(a.data)} · ${a.hora ?? 'dia inteiro'}` : 'sem data'],
    ]
  if (a.tipo === 'mover')
    return [
      ['Cliente', a.cliente.nome],
      ['De', a.atendimento?.etapa?.nome ?? 'sem atendimento (cria um)'],
      ['Para', a.etapa.nome],
    ]
  if (a.tipo === 'desqualificar')
    return [
      ['Cliente', a.cliente.nome],
      [
        'Atendimento',
        [a.atendimento.servico?.nome, a.atendimento.etapa?.nome].filter(Boolean).join(' · '),
      ],
      ['Motivo', a.motivo],
    ]
  return [
    ['Cliente', a.cliente.nome],
    ['Nota', a.texto],
  ]
}

export function Assistente() {
  const qc = useQueryClient()
  const router = useRouter()
  const fuso = useConta().data?.fusoHorario
  const funis = useFunis()
  const beneficios = useBeneficios(true)
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [msgs, setMsgs] = useState<Mensagem[]>([])
  const seq = useRef(0)
  const fim = useRef<HTMLDivElement>(null)
  const campo = useRef<HTMLInputElement>(null)

  // Ctrl+K / Cmd+K abre e fecha; Esc fecha.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setAberto((a) => !a)
      } else if (e.key === 'Escape') setAberto(false)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [])
  useEffect(() => {
    if (aberto) setTimeout(() => campo.current?.focus(), 50)
  }, [aberto])
  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' })
  }, [msgs])

  const dizer = useCallback((de: Mensagem['de'], conteudo: Conteudo) => {
    const id = ++seq.current
    setMsgs((m) => [...m, { id, de, conteudo }])
    return id
  }, [])
  const mudar = (id: number, conteudo: Conteudo) =>
    setMsgs((m) => m.map((x) => (x.id === id ? { ...x, conteudo } : x)))
  const responder = (t: string, link?: { href: string; rotulo: string }) =>
    dizer('bot', { tipo: 'texto', texto: t, link })

  const funil = funis.data?.find((f) => f.padrao) ?? funis.data?.[0]
  const etapasDe = (pipelineId?: string | null) =>
    (funis.data?.find((f) => f.id === pipelineId) ?? funil)?.etapas ?? []

  /** Procura o cliente; com mais de um parecido, pergunta qual. */
  async function acharCliente(
    nome: string,
    comando: Comando,
  ): Promise<Cliente | null | 'perguntou'> {
    const r = await api<Pagina<Cliente>>('/contatos', { query: { q: nome, limit: 6 } })
    let lista = r.data
    if (!lista.length && nome.includes(' ')) {
      lista = (
        await api<Pagina<Cliente>>('/contatos', { query: { q: nome.split(' ')[0], limit: 6 } })
      ).data
    }
    if (!lista.length) {
      responder(`Não achei nenhum cliente com "${nome}".`)
      return null
    }
    const igual = lista.filter((c) => normalizar(c.nome) === normalizar(nome))
    if (igual.length === 1) return igual[0]!
    if (lista.length === 1) return lista[0]!
    dizer('bot', { tipo: 'escolher', texto: `Qual ${nome}?`, opcoes: lista, comando })
    return 'perguntou'
  }

  async function atendimentoDe(c: Cliente): Promise<Atendimento | null> {
    const r = await api<Pagina<Atendimento>>('/negocios', { query: { contatoId: c.id, limit: 10 } })
    return r.data.find((a) => a.status === 'aberto') ?? r.data[0] ?? null
  }

  /** Executa um comando já com o cliente resolvido (ou sem cliente). */
  async function seguir(cmd: Comando, cliente: Cliente | null) {
    const hoje = chaveDia(new Date(), fuso)
    switch (cmd.tipo) {
      case 'tarefa':
        dizer('bot', {
          tipo: 'confirmar',
          estado: 'aberto',
          acao: { tipo: 'tarefa', titulo: cmd.titulo, cliente, data: cmd.data, hora: cmd.hora },
        })
        return
      case 'nota':
        dizer('bot', {
          tipo: 'confirmar',
          estado: 'aberto',
          acao: { tipo: 'nota', cliente: cliente!, texto: cmd.texto },
        })
        return
      case 'mover': {
        const at = await atendimentoDe(cliente!)
        const etapa = etapasDe(at?.pipelineId).find(
          (e) => normalizar(e.nome) === normalizar(cmd.etapa),
        )
        if (!etapa) return responder(`Não achei a etapa "${cmd.etapa}" no funil desse atendimento.`)
        if (at?.etapa?.id === etapa.id)
          return responder(`${cliente!.nome} já está em ${etapa.nome}.`)
        dizer('bot', {
          tipo: 'confirmar',
          estado: 'aberto',
          acao: { tipo: 'mover', cliente: cliente!, atendimento: at, etapa },
        })
        return
      }
      case 'desqualificar': {
        const at = await atendimentoDe(cliente!)
        if (!at || at.status !== 'aberto')
          return responder(`${cliente!.nome} não tem atendimento aberto para desqualificar.`)
        dizer('bot', {
          tipo: 'confirmar',
          estado: 'aberto',
          acao: { tipo: 'desqualificar', cliente: cliente!, atendimento: at, motivo: cmd.motivo },
        })
        return
      }
      case 'abrir':
        router.push(`/clientes/${cliente!.id}`)
        return responder(`Abri a ficha de ${cliente!.nome}.`)
      case 'processo': {
        const r = await api<{ data: Processo[] }>('/processos', {
          query: { contatoId: cliente!.id },
        })
        const p = r.data[0]
        if (!p)
          return responder(`${cliente!.nome} não tem processo ligado.`, {
            href: `/clientes/${cliente!.id}`,
            rotulo: 'ligar na ficha',
          })
        const ult = p.ultimaMovimentacao
        return responder(
          `${numeroCnj(p.numero)}${p.tribunal ? ` (${p.tribunal})` : ''}: ${ult ? `${ult.nome}, ${diaRelativo(ult.dataHora, fuso)}` : 'ainda sem andamento'}.`,
          { href: `/processos/${p.id}`, rotulo: 'ver processo' },
        )
      }
      case 'agenda': {
        const r = await api<Pagina<Tarefa>>('/atividades', {
          query: {
            tipo: 'reuniao',
            concluida: false,
            limit: 200,
            orderBy: 'dataVencimento',
            order: 'asc',
          },
        })
        const doDia = r.data.filter(
          (t) => t.dataVencimento && chaveDia(new Date(t.dataVencimento), fuso) === cmd.data,
        )
        const quando =
          cmd.data === hoje
            ? 'Hoje'
            : cmd.data === chaveDia(new Date(Date.now() + 864e5), fuso)
              ? 'Amanhã'
              : `Em ${dataBr(cmd.data)}`
        if (!doDia.length)
          return responder(`${quando} não tem reunião.`, {
            href: '/agenda',
            rotulo: 'abrir agenda',
          })
        return dizer('bot', {
          tipo: 'lista',
          titulo: `${quando}: ${doDia.length === 1 ? '1 reunião' : `${doDia.length} reuniões`}`,
          itens: doDia.map((t) => ({
            texto: t.titulo,
            detalhe: hora(t.dataVencimento!, fuso),
            href: t.contatoId ? `/clientes/${t.contatoId}` : '/agenda',
          })),
        })
      }
      case 'tarefas': {
        const r = await api<Pagina<Tarefa>>('/atividades', {
          query: { vencimento: cmd.filtro, concluida: false, limit: 10 },
        })
        const nome = { hoje: 'para hoje', atrasadas: 'atrasadas', proximas: 'próximas' }[cmd.filtro]
        if (!r.data.length) return responder(`Nenhuma tarefa ${nome}.`)
        return dizer('bot', {
          tipo: 'lista',
          titulo: `${r.meta.total} ${r.meta.total === 1 ? 'tarefa' : 'tarefas'} ${nome}`,
          itens: r.data.map((t) => ({
            texto: t.titulo,
            detalhe: t.dataVencimento
              ? t.diaInteiro
                ? diaRelativo(t.dataVencimento, fuso)
                : `${diaRelativo(t.dataVencimento, fuso)} ${hora(t.dataVencimento, fuso)}`
              : undefined,
            href: t.contatoId ? `/clientes/${t.contatoId}` : '/tarefas',
          })),
        })
      }
      case 'leads': {
        const serv = cmd.beneficio ? beneficios.data?.find((b) => b.nome === cmd.beneficio) : null
        const r = await api<Pagina<Atendimento>>('/negocios', {
          query: { limit: 200, ...(serv ? { servicoId: serv.id } : {}) },
        })
        const desde =
          cmd.periodo === 'hoje'
            ? hoje
            : cmd.periodo === 'mes'
              ? `${hoje.slice(0, 8)}01`
              : chaveDia(new Date(Date.now() - 6 * 864e5), fuso)
        const n = r.data.filter((a) => chaveDia(new Date(a.criadoEm), fuso) >= desde).length
        const per = { hoje: 'hoje', semana: 'nos últimos 7 dias', mes: 'neste mês' }[cmd.periodo]
        return responder(
          `${n === 1 ? '1 lead novo' : `${n} leads novos`}${serv ? ` de ${serv.nome}` : ''} ${per}.`,
          { href: '/atendimentos', rotulo: 'abrir a Jornada' },
        )
      }
      case 'conversas': {
        const r = await api<Pagina<ConversaResumo>>('/atendimento/conversas', {
          query: { status: 'humano', assumida: false, limit: 8 },
        })
        if (!r.data.length) return responder('Ninguém esperando a equipe agora.')
        return dizer('bot', {
          tipo: 'lista',
          titulo: `${r.meta.total} ${r.meta.total === 1 ? 'pessoa esperando' : 'pessoas esperando'} a equipe`,
          itens: r.data.map((c) => ({ texto: c.contatoNome, href: `/conversas?id=${c.id}` })),
        })
      }
      case 'publicacoes': {
        const r = await api<{ novas: number }>('/publicacoes/contagem')
        return responder(
          r.novas
            ? `${r.novas === 1 ? '1 publicação nova' : `${r.novas} publicações novas`} para ler.`
            : 'Nenhuma publicação nova.',
          { href: '/publicacoes', rotulo: 'abrir Publicações' },
        )
      }
      default:
        return
    }
  }

  async function enviar(frase: string) {
    const t = frase.trim()
    if (!t || ocupado) return
    setTexto('')
    dizer('eu', { tipo: 'texto', texto: t })
    const cmd = interpretar(t, {
      hoje: chaveDia(new Date(), fuso),
      etapas: (funil?.etapas ?? []).map((e) => e.nome),
      beneficios: (beneficios.data ?? []).map((b) => b.nome),
      motivos: MOTIVOS_PERDA,
    })
    if (cmd.tipo === 'desconhecido')
      return responder(
        'Não entendi. Tente assim: "Minhas tarefas de hoje", "Mova a Ana para Qualificado" ou "Anota na Carla: mandou o laudo". Digite "ajuda" para ver tudo.',
      )
    if (cmd.tipo === 'ajuda')
      return dizer('bot', {
        tipo: 'lista',
        titulo: 'Posso fazer isto (clique para tentar):',
        itens: EXEMPLOS.map((e) => ({ texto: e })),
      })
    setOcupado(true)
    try {
      const nome = 'cliente' in cmd ? cmd.cliente : null
      if (nome) {
        const c = await acharCliente(nome, cmd)
        if (c === 'perguntou' || c === null) {
          // Tarefa sem cliente achado: oferece criar sem cliente.
          if (c === null && cmd.tipo === 'tarefa') await seguir({ ...cmd, cliente: null }, null)
          return
        }
        await seguir(cmd, c)
      } else if (cmd.tipo === 'processo') {
        responder('De qual cliente? Ex.: "processo da Ana Ribeiro".')
      } else await seguir(cmd, null)
    } catch (e) {
      responder(mensagemDeErro(e))
    } finally {
      setOcupado(false)
    }
  }

  async function confirmar(id: number, a: Acao) {
    const o = { origem: 'assistente' as const }
    try {
      if (a.tipo === 'tarefa') {
        const quando = a.data ? localParaIso(`${a.data}T${a.hora ?? '12:00'}`) : null
        const at = a.cliente ? await atendimentoDe(a.cliente) : null
        await api('/atividades', {
          ...o,
          body: {
            tipo: 'tarefa',
            titulo: a.titulo,
            contatoId: a.cliente?.id ?? null,
            negocioId: at?.status === 'aberto' ? at.id : null,
            dataVencimento: quando,
            diaInteiro: !!a.data && !a.hora,
          },
        })
        qc.invalidateQueries({ queryKey: chaves.tarefas })
      } else if (a.tipo === 'nota') {
        await api('/notas', { ...o, body: { conteudo: a.texto, contatoId: a.cliente.id } })
        qc.invalidateQueries({ queryKey: chaves.notas })
      } else if (a.tipo === 'mover') {
        const negId = a.atendimento?.id
        if (!negId) {
          await api('/negocios', {
            ...o,
            body: { contatoId: a.cliente.id, pipelineId: funil?.id, etapaId: a.etapa.id },
          })
        } else if (a.etapa.tipo === 'ganha') {
          await api(`/negocios/${negId}/ganhar`, { ...o, body: {} })
        } else if (a.etapa.tipo === 'perdida') {
          await api(`/negocios/${negId}/perder`, { ...o, body: { motivo: 'Outro' } })
        } else {
          await api(`/negocios/${negId}/mover`, { ...o, body: { etapaId: a.etapa.id } })
        }
        qc.invalidateQueries({ queryKey: chaves.atendimentos })
      } else {
        await api(`/negocios/${a.atendimento.id}/perder`, { ...o, body: { motivo: a.motivo } })
        qc.invalidateQueries({ queryKey: chaves.atendimentos })
      }
      mudar(id, { tipo: 'confirmar', acao: a, estado: 'feito' })
    } catch (e) {
      mudar(id, { tipo: 'confirmar', acao: a, estado: 'erro', erro: mensagemDeErro(e) })
    }
  }

  return (
    <>
      {aberto && (
        <section
          role="dialog"
          aria-label="Assistente"
          className="fixed right-4 bottom-[104px] z-50 flex h-[min(600px,calc(100dvh-140px))] w-[min(420px,calc(100vw-32px))] flex-col overflow-hidden rounded-[28px] border bg-card shadow-[0_30px_70px_-24px_rgba(18,18,22,.45)] md:right-7"
        >
          <header className="flex items-center gap-2.5 border-b border-[#EFEEF3] px-[18px] py-4">
            <span className="gradiente-marca flex size-[34px] items-center justify-center rounded-full text-white">
              <Sparkles className="size-[18px]" />
            </span>
            <div className="flex-1">
              <strong className="block text-[15px]">Assistente</strong>
              <span className="text-xs text-muted-foreground">Comandos rápidos do escritório</span>
            </div>
            <button
              type="button"
              aria-label="Fechar"
              onClick={() => setAberto(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </header>

          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
            {msgs.length === 0 && (
              <div className="rounded-[18px] bg-secondary px-3.5 py-2.5 text-sm leading-[1.45]">
                Oi! Peça em poucas palavras, como você falaria com alguém do escritório. Eu confirmo
                antes de mudar qualquer coisa.
              </div>
            )}
            {msgs.map((m) =>
              m.de === 'eu' ? (
                <div
                  key={m.id}
                  className="max-w-[80%] self-end rounded-[18px_18px_6px_18px] bg-foreground px-3.5 py-2.5 text-sm leading-[1.45] text-background"
                >
                  {(m.conteudo as { texto: string }).texto}
                </div>
              ) : (
                <Resposta
                  key={m.id}
                  c={m.conteudo}
                  aoConfirmar={(a) => confirmar(m.id, a)}
                  aoCancelar={(a) =>
                    mudar(m.id, { tipo: 'confirmar', acao: a, estado: 'cancelado' })
                  }
                  aoEditar={(a) => {
                    mudar(m.id, { tipo: 'confirmar', acao: a, estado: 'cancelado' })
                    setTexto(
                      a.tipo === 'tarefa'
                        ? `tarefa ${a.titulo}${a.cliente ? ` da ${a.cliente.nome}` : ''}${a.data ? ` dia ${dataBr(a.data)}` : ''}${a.hora ? ` às ${a.hora}` : ''}`
                        : '',
                    )
                    campo.current?.focus()
                  }}
                  aoEscolher={async (cmd, c) => {
                    setOcupado(true)
                    try {
                      await seguir(cmd, c)
                    } catch (e) {
                      responder(mensagemDeErro(e))
                    } finally {
                      setOcupado(false)
                    }
                  }}
                  aoExemplo={enviar}
                />
              ),
            )}
            {ocupado && (
              <span className="self-start text-xs text-muted-foreground">Procurando…</span>
            )}
            <div ref={fim} />
          </div>

          {msgs.length < 2 && (
            <div className="flex gap-1.5 overflow-x-auto px-4 pb-2.5">
              {EXEMPLOS.slice(0, 4).map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => enviar(e)}
                  className="shrink-0 rounded-full border bg-card px-3 py-[7px] text-xs text-muted-foreground hover:text-foreground"
                >
                  {e}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              enviar(texto)
            }}
            className="mx-3.5 mb-3.5 flex items-center gap-2 rounded-full bg-secondary py-1.5 pr-1.5 pl-4"
          >
            <input
              ref={campo}
              aria-label="Pedido para o assistente"
              placeholder="Peça algo, ex.: mova a Ana para Qualificado"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              className="h-[38px] flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <button
              type="submit"
              aria-label="Enviar"
              disabled={!texto.trim() || ocupado}
              className="flex size-[38px] items-center justify-center rounded-full bg-foreground text-background disabled:opacity-40"
            >
              <ArrowUp className="size-4" />
            </button>
          </form>
        </section>
      )}

      <div className="group fixed right-4 bottom-4 z-50 md:right-7 md:bottom-7">
        {!aberto && (
          <span
            role="tooltip"
            className="pointer-events-none absolute top-1/2 right-[72px] -translate-y-1/2 translate-x-1 rounded-xl bg-foreground px-3 py-[9px] text-[13px] whitespace-nowrap text-background opacity-0 shadow-[0_10px_24px_-10px_rgba(18,18,22,.5)] transition-[opacity,translate] duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100"
          >
            Assistente
            <kbd className="ml-1.5 rounded-md bg-white/15 px-1.5 py-0.5 font-sans text-[11px]">
              Ctrl K
            </kbd>
            <span
              aria-hidden
              className="absolute top-1/2 -right-[5px] size-2.5 -translate-y-1/2 rotate-45 bg-foreground"
            />
          </span>
        )}
        <button
          type="button"
          aria-label={aberto ? 'Fechar assistente' : 'Abrir assistente'}
          aria-expanded={aberto}
          onClick={() => setAberto(!aberto)}
          className="mola flex size-[60px] items-center justify-center rounded-full bg-foreground text-white shadow-[0_18px_40px_-12px_rgba(18,18,22,.55)] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.94]"
        >
          <span className="gradiente-marca flex size-11 items-center justify-center rounded-full">
            {aberto ? <X className="size-[22px]" /> : <Sparkles className="size-6" />}
          </span>
        </button>
      </div>
    </>
  )
}

function Resposta({
  c,
  aoConfirmar,
  aoCancelar,
  aoEditar,
  aoEscolher,
  aoExemplo,
}: {
  c: Conteudo
  aoConfirmar: (a: Acao) => void
  aoCancelar: (a: Acao) => void
  aoEditar: (a: Acao) => void
  aoEscolher: (cmd: Comando, c: Cliente) => void
  aoExemplo: (t: string) => void
}) {
  const [enviando, setEnviando] = useState(false)
  if (c.tipo === 'texto')
    return (
      <div className="max-w-[85%] self-start rounded-[18px_18px_18px_6px] bg-secondary px-3.5 py-2.5 text-sm leading-[1.45]">
        {c.texto}
        {c.link && (
          <>
            {' '}
            <Link
              href={c.link.href}
              className="font-semibold text-accent-foreground underline-offset-2 hover:underline"
            >
              {c.link.rotulo} →
            </Link>
          </>
        )}
      </div>
    )
  if (c.tipo === 'lista')
    return (
      <div className="flex flex-col gap-1.5 self-stretch">
        <span className="self-start rounded-[18px_18px_18px_6px] bg-secondary px-3.5 py-2.5 text-sm">
          {c.titulo}
        </span>
        <ul className="rounded-[20px] border bg-card p-1.5">
          {c.itens.map((it, i) => (
            <li key={i} className={cn(i > 0 && 'border-t border-[#EFEEF3]')}>
              {it.href ? (
                <Link
                  href={it.href}
                  className="flex gap-3 rounded-[14px] px-2.5 py-2.5 text-[13px] hover:bg-secondary"
                >
                  {it.detalhe && (
                    <span className="w-[72px] shrink-0 font-semibold">{it.detalhe}</span>
                  )}
                  <span className="min-w-0 truncate">{it.texto}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => aoExemplo(it.texto)}
                  className="w-full rounded-[14px] px-2.5 py-2.5 text-left text-[13px] hover:bg-secondary"
                >
                  {it.texto}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    )
  if (c.tipo === 'escolher')
    return (
      <div className="flex flex-col gap-1.5 self-stretch">
        <span className="self-start rounded-[18px_18px_18px_6px] bg-secondary px-3.5 py-2.5 text-sm">
          {c.texto}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {c.opcoes.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => aoEscolher(c.comando, o)}
              className="rounded-full border bg-card px-3 py-[7px] text-[13px] hover:border-foreground/40"
            >
              {o.nome}
              {o.telefonePrincipal && (
                <span className="ml-1.5 text-xs text-muted-foreground">
                  {o.telefonePrincipal.formatado}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    )
  const a = c.acao
  return (
    <div className="flex flex-col gap-2.5 self-stretch rounded-[20px] border bg-card p-3.5 shadow-[0_8px_20px_-14px_rgba(18,18,22,.3)]">
      <div className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-[10px] bg-accent text-accent-foreground">
          <Check className="size-3.5" />
        </span>
        <strong className="text-sm">{ROTULO_ACAO[a.tipo]}</strong>
      </div>
      {linhasDaAcao(a).map(([k, v]) => (
        <div key={k} className="flex gap-2.5 text-[13px]">
          <span className="w-[76px] shrink-0 text-muted-foreground">{k}</span>
          <span className="min-w-0 font-medium break-words">{v}</span>
        </div>
      ))}
      {c.estado === 'aberto' ? (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => aoCancelar(a)}
            className="h-9 rounded-full px-3 text-[13px] text-muted-foreground hover:text-foreground"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => aoEditar(a)}
            className="h-9 rounded-full border bg-card px-3.5 text-[13px] font-medium"
          >
            Editar
          </button>
          <button
            type="button"
            disabled={enviando}
            onClick={async () => {
              setEnviando(true)
              await aoConfirmar(a)
              setEnviando(false)
            }}
            className="h-9 rounded-full bg-foreground px-4 text-[13px] font-medium text-background disabled:opacity-60"
          >
            {enviando ? 'Salvando…' : 'Confirmar'}
          </button>
        </div>
      ) : (
        <span
          className={cn(
            'flex items-center gap-2 text-[13px]',
            c.estado === 'feito'
              ? 'text-emerald-700'
              : c.estado === 'erro'
                ? 'text-destructive'
                : 'text-muted-foreground',
          )}
        >
          {c.estado === 'feito' && (
            <>
              <Check className="size-4" /> Feito
              {'cliente' in a && a.cliente && (
                <Link href={`/clientes/${a.cliente.id}`} className="underline underline-offset-2">
                  ver na ficha
                </Link>
              )}
            </>
          )}
          {c.estado === 'cancelado' && 'Cancelado'}
          {c.estado === 'erro' && `Não deu certo: ${c.erro}`}
        </span>
      )}
    </div>
  )
}
