'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, Ellipsis, Plus, Search, SlidersHorizontal, Star } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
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
import { cn } from '@/lib/utils'
import { Selecao } from '../../_componentes/campos'
import { NovoAtendimento } from '../../_componentes/novo-atendimento'
import { Carregando, Selo, SeloBeneficio, Vazio } from '../../_componentes/ui'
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
import type { Atendimento, Etapa, Funil } from '../../_lib/tipos'

const COR_ETAPA = { aberta: 'bg-primary', ganha: 'bg-emerald-600', perdida: 'bg-red-600' }

interface PropsCartao {
  a: Atendimento
  etapas: Etapa[]
  fuso?: string
  arrastando: boolean
  aoArrastar: (id: string | null) => void
  aoMover: (etapaId: string) => void
}

function Cartao({ a, etapas, fuso, arrastando, aoArrastar, aoMover }: PropsCartao) {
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
        'flex cursor-grab flex-col gap-1.5 rounded-[10px] border border-slate-900/[0.06] bg-field p-2.5 shadow-xs active:cursor-grabbing',
        arrastando && 'opacity-50',
      )}
    >
      <div className="flex items-start gap-1">
        <Link
          href={`/atendimentos/${a.id}`}
          className="flex-1 text-sm font-medium text-foreground hover:text-primary"
        >
          {a.contato?.nome ?? 'Sem cliente'}
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Mover ${a.contato?.nome ?? 'atendimento'}`}
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-accent"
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
      </div>
      <div>
        {a.servico ? (
          <SeloBeneficio nome={a.servico.nome} cor={a.servico.cor} />
        ) : (
          <Selo>Sem benefício</Selo>
        )}
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{a.valor !== null ? moeda(a.valor) : '—'}</span>
        <span>{diaMes(a.criadoEm, fuso)}</span>
      </div>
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
      <header className="glass flex flex-wrap items-center gap-3 rounded-2xl px-5 py-4">
        <h1 className="text-[22px] font-semibold">Atendimentos</h1>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" aria-label="Escolher funil">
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
        <div
          role="tablist"
          aria-label="Visualização"
          className="flex gap-0.5 rounded-lg bg-slate-900/[0.04] p-0.5"
        >
          {(['kanban', 'lista'] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={vista === v}
              onClick={() => setVista(v)}
              className={cn(
                'h-8 rounded-md px-3 text-[13px] font-medium',
                vista === v ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground',
              )}
            >
              {v === 'kanban' ? 'Kanban' : 'Lista'}
            </button>
          ))}
        </div>
        <label className="flex h-9 min-w-[200px] flex-1 items-center gap-2 rounded-lg border border-slate-900/10 bg-field px-3 focus-within:ring-[3px] focus-within:ring-ring/50">
          <Search className="size-4 text-muted-foreground" />
          <input
            aria-label="Buscar cliente"
            placeholder="Buscar cliente"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <Button onClick={() => setNovo({})}>
          <Plus />
          Novo atendimento
        </Button>
        <div className="flex w-full flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
          <span>Filtros</span>
          <Selecao
            aria-label="Benefício"
            value={servicoId}
            onChange={(e) => setServicoId(e.target.value)}
            className="h-8 w-auto"
          >
            <option value="">Benefício</option>
            {beneficios.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nome}
              </option>
            ))}
          </Selecao>
          <Selecao
            aria-label="Responsável"
            value={responsavelId}
            onChange={(e) => setResponsavelId(e.target.value)}
            className="h-8 w-auto"
          >
            <option value="">Responsável</option>
            {responsaveis.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </Selecao>
          <span className="ml-auto">{etapas.length} de 9 etapas</span>
        </div>
      </header>

      {funis.isPending || atendimentos.isPending ? (
        <Carregando linhas={4} />
      ) : !funil ? (
        <Vazio>Nenhum funil. Crie um em Configurações.</Vazio>
      ) : vista === 'lista' ? (
        <section
          aria-label="Lista de atendimentos"
          className="glass overflow-x-auto rounded-2xl p-4"
        >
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
                  <tr key={a.id} className="border-t border-slate-900/[0.06]">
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
          className="flex items-start gap-3 overflow-x-auto pb-2"
        >
          {visiveis.map((e) => {
            const itens = porEtapa(e.id)
            return (
              <div
                key={e.id}
                {...destino(e)}
                className={cn(
                  'glass flex w-[260px] shrink-0 flex-col gap-2 rounded-2xl p-3 transition-shadow',
                  sobre === e.id && 'ring-2 ring-primary',
                )}
              >
                <div className="flex items-center gap-2 px-1">
                  <span className={cn('size-2 rounded-full', COR_ETAPA[e.tipo])} />
                  <h2 className="flex-1 truncate text-sm font-semibold">{e.nome}</h2>
                  {e.tipo === 'ganha' && (
                    <Selo className="bg-emerald-50 text-emerald-800">ganha</Selo>
                  )}
                  {e.tipo === 'perdida' && (
                    <button
                      type="button"
                      className="text-xs text-muted-foreground hover:text-foreground"
                      onClick={() => setAbertas((x) => x.filter((id) => id !== e.id))}
                    >
                      recolher
                    </button>
                  )}
                  <Selo>{itens.length}</Selo>
                </div>
                {itens.map((a) => (
                  <Cartao
                    key={a.id}
                    a={a}
                    etapas={etapas}
                    fuso={fuso}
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
                    'glass rounded-2xl px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-white/80',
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
