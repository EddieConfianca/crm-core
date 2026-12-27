'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Ellipsis, Plus, Search, SlidersHorizontal, Star } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { intensidadeDaEtapa } from '@/lib/funil'
import { conversaPorCliente, leadsDaSemana, montarCartao, type CartaoJornada } from '@/lib/jornada'
import { cn } from '@/lib/utils'
import { AbasVidro } from '../../_componentes/abas-vidro'
import { Selecao } from '../../_componentes/campos'
import { NovoAtendimento } from '../../_componentes/novo-atendimento'
import { Carregando, SeloBeneficio, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro, type Pagina } from '../../_lib/api'
import {
  chaves,
  useBeneficios,
  useEu,
  useFunis,
  useNomeDoUsuario,
  useResponsaveis,
} from '../../_lib/consultas'
import { diaMes, moeda, primeiroNome } from '../../_lib/formato'
import type { Atendimento, ConversaResumo, Etapa, Funil } from '../../_lib/tipos'

const NOME_REDE = { whatsapp: 'WhatsApp', instagram: 'Instagram', facebook: 'Facebook' }

/** Bolinha da coluna: a mesma régua do seletor de etapa da conversa. */
function PontoEtapa({ e, indice, total }: { e: Etapa; indice: number; total: number }) {
  if (e.tipo !== 'aberta')
    return (
      <span
        aria-hidden="true"
        className={cn(
          'size-2.5 rounded-full',
          e.tipo === 'ganha' ? 'bg-emerald-600' : 'bg-red-600',
        )}
      />
    )
  return (
    <span
      aria-hidden="true"
      className={cn('size-2.5 rounded-full', !e.cor && 'bg-primary')}
      style={e.cor ? { background: e.cor } : { opacity: intensidadeDaEtapa(indice, total) }}
    />
  )
}

interface PropsCartao {
  a: Atendimento
  k: CartaoJornada
  etapas: Etapa[]
  arrastando: boolean
  aoArrastar: (id: string | null) => void
  aoMover: (etapaId: string) => void
}

function Cartao({ a, k, etapas, arrastando, aoArrastar, aoMover }: PropsCartao) {
  const nome = a.contato?.nome ?? 'Sem cliente'
  return (
    <article
      draggable
      onDragStart={(ev) => {
        aoArrastar(a.id)
        ev.dataTransfer.effectAllowed = 'move'
        ev.dataTransfer.setData('text/plain', a.id)
      }}
      onDragEnd={() => aoArrastar(null)}
      className={cn(
        'group/cartao relative flex cursor-grab flex-col items-start gap-2 rounded-[18px] p-3.5 active:cursor-grabbing',
        k.destaque
          ? 'bg-foreground text-background shadow-[0_14px_28px_-16px_rgba(18,18,22,.6)]'
          : 'border bg-card',
        arrastando && 'opacity-50',
      )}
    >
      <div className="flex w-full items-center gap-2">
        {k.canal && (
          <Image
            src={`/redes/${k.canal}.png`}
            alt={NOME_REDE[k.canal]}
            width={16}
            height={16}
            className="shrink-0"
            unoptimized
          />
        )}
        <Link
          href={`/atendimentos/${a.id}`}
          className="min-w-0 truncate text-sm font-semibold after:absolute after:inset-0 after:rounded-[18px] hover:underline"
        >
          {nome}
        </Link>
        <span className="ml-auto shrink-0 text-[11px] opacity-70">{k.quando}</span>
      </div>
      {a.servico && (
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[11px] font-semibold',
            k.destaque ? 'bg-primary text-primary-foreground' : 'bg-accent text-accent-foreground',
          )}
        >
          {a.servico.nome}
        </span>
      )}
      <span className="text-xs opacity-75">{k.nota}</span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Mover ${nome}`}
          className={cn(
            'absolute top-2.5 right-2.5 z-10 flex size-6 items-center justify-center rounded-full opacity-0 transition-opacity group-hover/cartao:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100',
            k.destaque ? 'bg-foreground hover:bg-background/15' : 'bg-card hover:bg-accent',
          )}
        >
          <Ellipsis className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>Mover para</DropdownMenuLabel>
          {etapas.map((e) => (
            <DropdownMenuItem
              key={e.id}
              disabled={e.id === a.etapa?.id}
              onSelect={() => aoMover(e.id)}
            >
              {e.id === a.etapa?.id ? <Check /> : <span className="size-4" />}
              {e.nome}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </article>
  )
}

export function TelaAtendimentos() {
  const router = useRouter()
  const caminho = usePathname()
  const busca = useSearchParams()
  const qc = useQueryClient()
  const eu = useEu()
  const fuso = eu.data?.conta.fusoHorario
  const funis = useFunis()
  const beneficios = useBeneficios()
  const responsaveis = useResponsaveis()
  const nomeDe = useNomeDoUsuario()

  const [vista, setVista] = useState<'kanban' | 'lista'>('kanban')
  const [texto, setTexto] = useState('')
  const [servicoId, setServicoId] = useState('')
  const [responsavelId, setResponsavelId] = useState('')
  const [abertas, setAbertas] = useState<string[]>([]) // colunas perdidas expandidas
  const [arrastando, setArrastando] = useState<string | null>(null)
  const [sobre, setSobre] = useState<string | null>(null)
  const [novo, setNovo] = useState<{ etapaId?: string } | null>(null)
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  const lista = funis.data ?? []
  const funil: Funil | undefined =
    lista.find((f) => f.id === busca.get('funil')) ?? lista.find((f) => f.padrao) ?? lista[0]
  const etapas: Etapa[] = funil?.etapas ?? []

  const chave = [...chaves.atendimentos, 'funil', funil?.id]
  const atendimentos = useQuery({
    queryKey: chave,
    queryFn: () =>
      api<Pagina<Atendimento>>('/negocios', {
        query: { pipelineId: funil!.id, limit: 200, orderBy: 'atualizadoEm', order: 'desc' },
      }),
    enabled: !!funil,
  })

  // Rede, situação e reunião de cada lead vêm da conversa do cliente.
  const conversas = useQuery({
    queryKey: [...chaves.conversas, 'jornada'],
    queryFn: () =>
      api<Pagina<ConversaResumo>>('/atendimento/conversas', {
        query: { limit: 200, orderBy: 'ultimaEm', order: 'desc' },
      }),
    retry: false,
  })
  const porCliente = useMemo(() => conversaPorCliente(conversas.data?.data ?? []), [conversas.data])
  const cartaoDe = (a: Atendimento) =>
    montarCartao(
      a,
      (a.contato && porCliente.get(a.contato.id)) || null,
      agora,
      fuso ?? 'America/Manaus',
    )

  const mover = useMutation({
    mutationFn: (m: { id: string; etapaId: string }) =>
      api<Atendimento>(`/negocios/${m.id}/mover`, { body: { etapaId: m.etapaId } }),
    onMutate: async (m) => {
      await qc.cancelQueries({ queryKey: chave })
      const antes = qc.getQueryData<Pagina<Atendimento>>(chave)
      const etapa = etapas.find((e) => e.id === m.etapaId)
      if (antes && etapa) {
        qc.setQueryData<Pagina<Atendimento>>(chave, {
          ...antes,
          data: antes.data.map((a) =>
            a.id === m.id
              ? {
                  ...a,
                  etapa: { id: etapa.id, nome: etapa.nome, tipo: etapa.tipo, ordem: etapa.ordem },
                  status:
                    etapa.tipo === 'ganha'
                      ? 'ganho'
                      : etapa.tipo === 'perdida'
                        ? 'perdido'
                        : 'aberto',
                }
              : a,
          ),
        })
      }
      return { antes }
    },
    onError: (e, _m, ctx) => {
      if (ctx?.antes) qc.setQueryData(chave, ctx.antes)
      toast.error(mensagemDeErro(e))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chaves.atendimentos }),
  })

  const padrao = useMutation({
    mutationFn: (id: string) => api(`/pipelines/${id}/padrao`, { method: 'POST' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: chaves.funis })
      toast.success('Funil padrão alterado.')
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  const filtrados = useMemo(() => {
    const t = texto.trim().toLowerCase()
    return (atendimentos.data?.data ?? []).filter(
      (a) =>
        (!t || a.contato?.nome.toLowerCase().includes(t)) &&
        (!servicoId || a.servico?.id === servicoId) &&
        (!responsavelId || a.responsavelId === responsavelId),
    )
  }, [atendimentos.data, texto, servicoId, responsavelId])

  const porEtapa = (id: string) => filtrados.filter((a) => a.etapa?.id === id)
  const daSemana = leadsDaSemana(atendimentos.data?.data ?? [], agora)
  const abertasDoFunil = etapas.filter((e) => e.tipo === 'aberta')
  const ativos = (beneficios.data ?? []).filter((b) => b.ativo)

  function escolherFunil(id: string) {
    router.replace(`${caminho}?funil=${id}`, { scroll: false })
  }

  function soltar(etapaId: string) {
    const id = arrastando
    setArrastando(null)
    setSobre(null)
    if (!id) return
    const a = filtrados.find((x) => x.id === id)
    if (a && a.etapa?.id !== etapaId) mover.mutate({ id, etapaId })
  }

  const visiveis = etapas.filter((e) => e.tipo !== 'perdida' || abertas.includes(e.id))
  const recolhidas = etapas.filter((e) => e.tipo === 'perdida' && !abertas.includes(e.id))
  const destino = (e: Etapa) => ({
    onDragOver: (ev: React.DragEvent) => {
      if (!arrastando) return
      ev.preventDefault()
      setSobre(e.id)
    },
    onDragLeave: () => setSobre((s) => (s === e.id ? null : s)),
    onDrop: (ev: React.DragEvent) => {
      ev.preventDefault()
      soltar(e.id)
    },
  })

  return (
    <>
      <header className="flex flex-col gap-3 px-1 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-[260px] flex-1">
            <h1 className="font-display text-[32px] leading-tight font-medium tracking-[-0.02em]">
              Jornada
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {daSemana === 1 ? '1 lead nesta semana' : `${daSemana} leads nesta semana`}, do
              primeiro “oi” ao contrato.
            </p>
          </div>
          {ativos.length > 0 && (
            <div
              role="group"
              aria-label="Assunto"
              className="flex flex-wrap gap-0.5 rounded-full border bg-card p-1 text-[13px]"
            >
              {[{ id: '', nome: 'Todas' }, ...ativos].map((b) => (
                <button
                  key={b.id || 'todas'}
                  type="button"
                  aria-pressed={servicoId === b.id}
                  onClick={() => setServicoId(b.id)}
                  className={cn(
                    'rounded-full px-3 py-[7px] transition-colors',
                    servicoId === b.id
                      ? 'bg-foreground font-medium text-background'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {b.nome}
                </button>
              ))}
            </div>
          )}
          <Button size="lg" className="h-11 px-5" onClick={() => setNovo({})}>
            <Plus />
            Novo lead
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Escolher funil" className="h-9">
                {funil?.nome ?? 'Funil'}
                <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-64">
              <DropdownMenuLabel>Funis</DropdownMenuLabel>
              {lista.map((f) => (
                <DropdownMenuItem key={f.id} onSelect={() => escolherFunil(f.id)}>
                  {f.id === funil?.id ? <Check /> : <span className="size-4" />}
                  {f.nome}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {f.padrao ? 'padrão · ' : ''}
                    {f.etapas?.length ?? 0} etapas
                  </span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              {funil && !funil.padrao && (
                <DropdownMenuItem onSelect={() => padrao.mutate(funil.id)}>
                  <Star />
                  Definir como padrão
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link href="/configuracoes">
                  <SlidersHorizontal />
                  Criar, renomear e arquivar funis
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <AbasVidro
            rotulo="Visualização"
            ativa={vista}
            aoEscolher={setVista}
            abas={[
              { id: 'kanban' as const, conteudo: 'Kanban' },
              { id: 'lista' as const, conteudo: 'Lista' },
            ]}
          />
          <label className="flex h-9 min-w-[200px] flex-1 items-center gap-2 rounded-full border bg-card px-3.5 focus-within:ring-[3px] focus-within:ring-ring/50 sm:max-w-[320px]">
            <Search className="size-4 text-muted-foreground" />
            <input
              aria-label="Buscar cliente"
              placeholder="Buscar cliente"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              className="h-full flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
          <Selecao
            aria-label="Responsável"
            value={responsavelId}
            onChange={(e) => setResponsavelId(e.target.value)}
            className="h-9 w-auto rounded-full border-border bg-card"
          >
            <option value="">Responsável</option>
            {responsaveis.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </Selecao>
        </div>
      </header>

      {funis.isPending || atendimentos.isPending ? (
        <Carregando linhas={4} />
      ) : !funil ? (
        <Vazio>Nenhum funil. Crie um em Configurações.</Vazio>
      ) : vista === 'lista' ? (
        <section aria-label="Lista de atendimentos" className="overflow-x-auto pb-2">
          {filtrados.length === 0 ? (
            <Vazio>Nenhum atendimento neste funil.</Vazio>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-muted-foreground">
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Benefício</th>
                  <th className="px-3 py-2">Etapa</th>
                  <th className="px-3 py-2">Valor</th>
                  <th className="px-3 py-2">Responsável</th>
                  <th className="px-3 py-2">Aberto em</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((a) => (
                  <tr key={a.id} className="border-t border-border">
                    <td className="px-3 py-2">
                      <Link href={`/atendimentos/${a.id}`} className="font-medium text-primary">
                        {a.contato?.nome ?? '—'}
                      </Link>
                    </td>
                    <td className="px-3 py-2">
                      {a.servico && <SeloBeneficio nome={a.servico.nome} cor={a.servico.cor} />}
                    </td>
                    <td className="px-3 py-2">{a.etapa?.nome}</td>
                    <td className="px-3 py-2">{moeda(a.valor)}</td>
                    <td className="px-3 py-2">{primeiroNome(nomeDe(a.responsavelId) ?? '—')}</td>
                    <td className="px-3 py-2">{diaMes(a.criadoEm, fuso)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : (
        <section
          aria-label="Etapas do funil"
          className="flex items-start gap-3.5 overflow-x-auto pb-2"
        >
          {visiveis.map((e) => {
            const itens = porEtapa(e.id)
            return (
              <div
                key={e.id}
                {...destino(e)}
                className={cn(
                  'flex min-w-[196px] flex-1 basis-0 flex-col gap-2.5 rounded-[24px] p-1 transition-shadow',
                  sobre === e.id && 'ring-2 ring-primary',
                )}
              >
                <div className="flex items-center gap-2 px-1">
                  <PontoEtapa
                    e={e}
                    indice={abertasDoFunil.findIndex((x) => x.id === e.id)}
                    total={abertasDoFunil.length}
                  />
                  <h2 className="min-w-0 truncate text-sm font-semibold">{e.nome}</h2>
                  <span className="rounded-full border bg-card px-2 py-px text-xs font-semibold text-muted-foreground">
                    {itens.length}
                  </span>
                  <span className="flex-1" />
                  {e.tipo === 'perdida' && (
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setAbertas((x) => x.filter((id) => id !== e.id))}
                    >
                      recolher
                    </button>
                  )}
                </div>
                {itens.map((a) => (
                  <Cartao
                    key={a.id}
                    a={a}
                    k={cartaoDe(a)}
                    etapas={etapas}
                    arrastando={arrastando === a.id}
                    aoArrastar={(id) => {
                      setArrastando(id)
                      if (!id) setSobre(null)
                    }}
                    aoMover={(etapaId) => mover.mutate({ id: a.id, etapaId })}
                  />
                ))}
                {e.tipo === 'aberta' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    onClick={() => setNovo({ etapaId: e.id })}
                  >
                    + Adicionar
                  </Button>
                )}
              </div>
            )
          })}
          {recolhidas.length > 0 && (
            <div className="flex shrink-0 flex-col gap-2">
              {recolhidas.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  {...destino(e)}
                  onClick={() => setAbertas((x) => [...x, e.id])}
                  aria-label={`${e.nome}, ${porEtapa(e.id).length} atendimentos, coluna recolhida`}
                  className={cn(
                    'rounded-[18px] border bg-card px-3 py-2.5 text-left text-[13px] font-medium text-muted-foreground hover:text-foreground',
                    sobre === e.id && 'ring-2 ring-red-600',
                  )}
                >
                  {e.nome} · {porEtapa(e.id).length}
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <NovoAtendimento
        cliente={null}
        aberto={!!novo}
        aoFechar={() => setNovo(null)}
        funilInicial={funil?.id}
        etapaInicial={novo?.etapaId}
      />
    </>
  )
}
