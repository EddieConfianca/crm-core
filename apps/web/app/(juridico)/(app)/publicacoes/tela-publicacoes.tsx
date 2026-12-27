'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Check, Search } from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { dataBr, diaDaPublicacao, numeroCnj, trecho } from '@/lib/processos/formato'
import { cn } from '@/lib/utils'
import { AbasVidro } from '../../_componentes/abas-vidro'
import { BuscaCliente } from '../../_componentes/busca-cliente'
import { Carregando, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro, type Pagina } from '../../_lib/api'
import { chaves, useConta, useEu } from '../../_lib/consultas'
import { chaveDia, quando } from '../../_lib/formato'
import type { AdvogadoMonitorado, Atendimento, Publicacao } from '../../_lib/tipos'

// Publicações dos diários (E13, prancha "Publicações (DJEN)" do canvas de 27/12): caixa de
// entrada à esquerda, publicação aberta à direita, vínculo com o caso.

type Filtro = 'novas' | 'sem-caso' | 'lidas' | 'todas'

const QUERY: Record<Filtro, Record<string, string | boolean>> = {
  novas: { lida: false },
  'sem-caso': { semProcesso: true },
  lidas: { lida: true },
  todas: {},
}

function Meta({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
        {rotulo}
      </span>
      <span className="text-sm font-medium break-words">{valor}</span>
    </div>
  )
}

function Tribunal({ sigla }: { sigla: string | null }) {
  if (!sigla) return null
  return (
    <span className="inline-flex h-[22px] items-center rounded-full bg-secondary px-2.5 text-[11px] font-semibold">
      {sigla}
    </span>
  )
}

function titulo(p: Publicacao): string {
  return [p.tipoComunicacao, p.tipoDocumento].filter(Boolean).join(' · ') || 'Publicação'
}

function CasoLigado({ p }: { p: Publicacao }) {
  const n = p.processo?.negocio
  if (!n) return null
  const nome = n.contato?.nome ?? 'Atendimento'
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span aria-hidden className="size-1.5 rounded-full bg-emerald-600" />
      {nome}
      {n.servico && <span className="text-muted-foreground">· {n.servico.nome}</span>}
    </span>
  )
}

function Cartao({
  p,
  hoje,
  selecionada,
  aoAbrir,
}: {
  p: Publicacao
  hoje: string
  selecionada: boolean
  aoAbrir: () => void
}) {
  return (
    <button
      type="button"
      onClick={aoAbrir}
      aria-current={selecionada ? 'true' : undefined}
      className={cn(
        'flex w-full flex-col items-start gap-2 rounded-[20px] border bg-card p-4 text-left outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
        selecionada ? 'border-2 border-foreground p-[15px]' : 'hover:border-foreground/30',
      )}
    >
      <div className="flex w-full items-center gap-2">
        {!p.lidaEm && (
          <span aria-label="Nova" className="size-2 shrink-0 rounded-full bg-primary" />
        )}
        <Tribunal sigla={p.tribunal} />
        <span className="min-w-0 truncate text-[13px] font-semibold">{titulo(p)}</span>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">
          {diaDaPublicacao(p.disponibilizadaEm, hoje)}
        </span>
      </div>
      <span className="w-full truncate text-xs text-muted-foreground tabular-nums">
        {[numeroCnj(p.numeroProcesso), p.orgao].filter(Boolean).join(' · ')}
      </span>
      <p className="line-clamp-2 text-[13px] leading-[1.45] text-foreground/85">
        {trecho(p.texto)}
      </p>
      {p.processo?.negocio ? (
        <CasoLigado p={p} />
      ) : (
        p.numeroProcesso && (
          <span className="text-xs font-semibold text-accent-foreground">Vincular ao caso →</span>
        )
      )}
    </button>
  )
}

/** Escolhe cliente e atendimento; sem atendimento, cria um e vincula. */
function Vincular({ p, aoVincular }: { p: Publicacao; aoVincular: () => void }) {
  const qc = useQueryClient()
  const [cliente, setCliente] = useState<{ id: string; nome: string } | null>(null)
  const [negocioId, setNegocioId] = useState<string | null>(null)
  const atendimentos = useQuery({
    queryKey: [...chaves.atendimentos, 'do-contato', cliente?.id, 'todos'],
    enabled: !!cliente,
    queryFn: () =>
      api<Pagina<Atendimento>>('/negocios', { query: { contatoId: cliente!.id, limit: 20 } }),
  })
  const lista = atendimentos.data?.data ?? []
  useEffect(() => {
    setNegocioId(lista.length === 1 ? lista[0]!.id : null)
  }, [atendimentos.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const vincular = useMutation({
    mutationFn: async () => {
      let id = negocioId
      if (!id) id = (await api<Atendimento>('/negocios', { body: { contatoId: cliente!.id } })).id
      return api<Publicacao>(`/publicacoes/${p.id}/vincular`, { body: { negocioId: id } })
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: chaves.publicacoes })
      qc.invalidateQueries({ queryKey: chaves.atendimentos })
      toast.success(`Processo ligado ao caso de ${cliente!.nome}.`)
      setCliente(null)
      aoVincular()
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  return (
    <div className="flex flex-col gap-3 rounded-[18px] border border-dashed border-[#D9D8E0] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="min-w-[180px] flex-1 text-[13px] text-muted-foreground">
          Este processo ainda não está ligado a um caso.
        </span>
        <div className="w-full sm:w-[280px]">
          <BuscaCliente id="vincular-cliente" valor={cliente} aoMudar={setCliente} />
        </div>
        <Button
          className="h-10"
          disabled={!cliente || vincular.isPending || (lista.length > 1 && !negocioId)}
          onClick={() => vincular.mutate()}
        >
          {vincular.isPending
            ? 'Vinculando…'
            : lista.length === 0 && cliente
              ? 'Criar caso e vincular'
              : 'Vincular'}
        </Button>
      </div>
      {cliente && lista.length > 1 && (
        <div role="radiogroup" aria-label="Atendimento" className="flex flex-wrap gap-2">
          {lista.map((a) => (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={negocioId === a.id}
              onClick={() => setNegocioId(a.id)}
              className={cn(
                'h-9 rounded-full px-3.5 text-[13px] font-medium',
                negocioId === a.id ? 'bg-foreground text-background' : 'border bg-card',
              )}
            >
              {[a.servico?.nome ?? 'Sem benefício', a.etapa?.nome].filter(Boolean).join(' · ')}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Detalhe({ p, aoMudar }: { p: Publicacao; aoMudar: () => void }) {
  const qc = useQueryClient()
  const lida = useMutation({
    mutationFn: (v: boolean) =>
      api<Publicacao>(`/publicacoes/${p.id}`, { method: 'PATCH', body: { lida: v } }),
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: chaves.publicacoes })
      if (v) aoMudar()
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })
  const fontes = p.fontes.map((f) => (f === 'djen' ? 'DJEN' : f === 'dje_am' ? 'DJE-AM' : 'Manual'))
  const caso = p.processo?.negocio
  return (
    <section
      aria-label="Publicação aberta"
      className="flex min-w-0 flex-1 flex-col gap-[18px] rounded-[28px] border bg-card p-6"
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-[220px] flex-1">
          <span className="text-[13px] text-muted-foreground">
            {[p.tribunal, p.orgao].filter(Boolean).join(' · ')}
          </span>
          <h2 className="mt-1 font-display text-2xl font-medium tracking-[-0.01em]">{titulo(p)}</h2>
        </div>
        {p.link && (
          <Button asChild variant="outline" className="h-10">
            <a href={p.link} target="_blank" rel="noreferrer">
              Ver no DJEN
              <ArrowUpRight />
            </a>
          </Button>
        )}
        <Button
          className="h-10"
          variant={p.lidaEm ? 'outline' : 'secondary'}
          disabled={lida.isPending}
          onClick={() => lida.mutate(!p.lidaEm)}
        >
          {p.lidaEm ? 'Marcar como nova' : 'Marcar como lida'}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-4 rounded-[18px] bg-secondary p-4 lg:grid-cols-4">
        <Meta rotulo="Processo" valor={numeroCnj(p.numeroProcesso) || '—'} />
        <Meta rotulo="Classe" valor={p.classe ?? '—'} />
        <Meta rotulo="Disponibilizada" valor={dataBr(p.disponibilizadaEm)} />
        <Meta rotulo="Fonte" valor={fontes.join(' e ')} />
      </div>
      {caso ? (
        <div className="flex flex-wrap items-center gap-3 rounded-[18px] border p-4">
          <span className="text-[13px] text-muted-foreground">Caso:</span>
          <CasoLigado p={p} />
          <Link
            href={`/processos/${p.processo!.id}`}
            className="ml-auto text-[13px] font-semibold text-accent-foreground hover:underline"
          >
            Abrir processo →
          </Link>
        </div>
      ) : (
        p.numeroProcesso && <Vincular key={p.id} p={p} aoVincular={() => undefined} />
      )}
      <div className="flex flex-col gap-2">
        <span className="text-[11px] font-semibold tracking-[0.04em] text-muted-foreground uppercase">
          Texto da publicação
        </span>
        <div className="max-h-[420px] overflow-auto rounded-[18px] border border-[#EFEEF3] p-[18px] text-sm leading-[1.6] whitespace-pre-line text-foreground/90">
          {p.texto}
        </div>
      </div>
      <span className="text-xs text-muted-foreground">
        {p.advogado && `Em nome de ${p.advogado.nome} · OAB/${p.advogado.uf} ${p.advogado.oab}`}
        {p.lidaEm && p.lidaPorUsuario && ` · lida por ${p.lidaPorUsuario.nome}`}
      </span>
    </section>
  )
}

export function TelaPublicacoes() {
  const qc = useQueryClient()
  const busca = useSearchParams()
  const router = useRouter()
  const caminho = usePathname()
  const fuso = useConta().data?.fusoHorario
  const eu = useEu()
  const admin = eu.data?.usuario.papel === 'dono' || eu.data?.usuario.papel === 'admin'
  const [filtro, setFiltro] = useState<Filtro>('novas')
  const [texto, setTexto] = useState('')
  const [termo, setTermo] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setTermo(texto.trim()), 300)
    return () => clearTimeout(t)
  }, [texto])

  const advogados = useQuery({
    queryKey: [...chaves.publicacoes, 'advogados'],
    queryFn: () => api<{ data: AdvogadoMonitorado[] }>('/processos/advogados'),
    refetchInterval: (q) => (q.state.data?.data.some((a) => a.sincronizarAgora) ? 10_000 : false),
  })
  const novas = useQuery({
    queryKey: [...chaves.publicacoes, 'contagem'],
    queryFn: () => api<{ novas: number }>('/publicacoes/contagem'),
  })
  const lista = useQuery({
    queryKey: [...chaves.publicacoes, 'lista', filtro, termo],
    queryFn: () =>
      api<Pagina<Publicacao>>('/publicacoes', {
        query: { ...QUERY[filtro], ...(termo ? { q: termo } : {}), limit: 100 },
      }),
  })
  const itens = lista.data?.data ?? []
  const idAberta = busca.get('id')
  const aberta = itens.find((p) => p.id === idAberta) ?? itens[0] ?? null
  const abrir = (id: string | null) =>
    router.replace(id ? `${caminho}?id=${id}` : caminho, { scroll: false })
  const proxima = () => {
    const i = itens.findIndex((p) => p.id === aberta?.id)
    abrir(itens[i + 1]?.id ?? itens[i - 1]?.id ?? null)
  }

  const ativos = (advogados.data?.data ?? []).filter((a) => a.ativo)
  const ultima = ativos
    .map((a) => a.ultimaSincronizacaoEm)
    .filter(Boolean)
    .sort()
    .at(-1)
  const erro = ativos.find((a) => a.ultimoErro)
  const buscando = ativos.some((a) => a.sincronizarAgora)

  const buscarAgora = useMutation({
    mutationFn: () =>
      Promise.all(
        ativos.map((a) =>
          api(`/processos/advogados/${a.id}`, {
            method: 'PATCH',
            body: { sincronizarAgora: true },
          }),
        ),
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...chaves.publicacoes, 'advogados'] })
      toast.success('Buscando no DJEN. As novas aparecem em até 1 minuto.')
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })
  const todasLidas = useMutation({
    mutationFn: () =>
      api<{ marcadas: number }>('/publicacoes/lidas', {
        body: { ids: itens.filter((p) => !p.lidaEm).map((p) => p.id) },
      }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: chaves.publicacoes })
      toast.success(
        r.marcadas === 1
          ? '1 publicação marcada como lida.'
          : `${r.marcadas} publicações marcadas como lidas.`,
      )
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  // Quando os advogados terminam a busca, recarrega a lista.
  useEffect(() => {
    if (!buscando) qc.invalidateQueries({ queryKey: [...chaves.publicacoes, 'lista'] })
  }, [buscando, qc])

  const hoje = chaveDia(new Date(), fuso)
  const nomes = ativos.map((a) => a.nome).join(', ')
  const n = novas.data?.novas ?? 0

  return (
    <>
      <header className="flex flex-wrap items-center gap-3 px-1 pt-1">
        <div className="min-w-[280px] flex-1">
          <h1 className="font-display text-[32px] leading-tight font-medium tracking-[-0.02em]">
            Publicações
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {advogados.isLoading
              ? ' '
              : ativos.length === 0
                ? 'Nenhum advogado acompanhado ainda.'
                : `Do DJEN, em nome de ${nomes} · ${
                    buscando
                      ? 'buscando agora…'
                      : ultima
                        ? `última busca ${quando(ultima, fuso)}`
                        : 'primeira busca em instantes'
                  }`}
          </p>
        </div>
        <AbasVidro
          rotulo="Filtro"
          ativa={filtro}
          aoEscolher={(f) => {
            setFiltro(f)
            abrir(null)
          }}
          abas={[
            { id: 'novas' as const, conteudo: n > 0 ? `Novas · ${n}` : 'Novas' },
            { id: 'sem-caso' as const, conteudo: 'Sem caso' },
            { id: 'lidas' as const, conteudo: 'Lidas' },
            { id: 'todas' as const, conteudo: 'Todas' },
          ]}
        />
        {admin && ativos.length > 0 && (
          <Button
            variant="outline"
            size="lg"
            className="h-11 px-5"
            disabled={buscando || buscarAgora.isPending}
            onClick={() => buscarAgora.mutate()}
          >
            {buscando ? 'Buscando…' : 'Buscar agora'}
          </Button>
        )}
        <Button
          variant="secondary"
          size="lg"
          className="h-11 px-5"
          disabled={!itens.some((p) => !p.lidaEm) || todasLidas.isPending}
          onClick={() => todasLidas.mutate()}
        >
          <Check />
          Marcar todas como lidas
        </Button>
      </header>

      {erro && (
        <p
          role="alert"
          className="rounded-[18px] border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm"
        >
          A última busca de {erro.nome} falhou ({erro.ultimoErro}). O sistema tenta de novo sozinho.
        </p>
      )}

      {!advogados.isLoading && ativos.length === 0 ? (
        <Vazio>
          Para receber as publicações, cadastre o advogado em{' '}
          <Link href="/configuracoes?secao=publicacoes" className="font-semibold underline">
            Configurações › Publicações
          </Link>
          .
        </Vazio>
      ) : (
        <div className="flex flex-col items-start gap-4 lg:flex-row">
          <div className="flex w-full flex-col gap-2.5 lg:w-[470px] lg:shrink-0">
            <label className="flex h-11 items-center gap-2 rounded-full border bg-card px-4 focus-within:ring-[3px] focus-within:ring-ring/50">
              <Search className="size-4 text-muted-foreground" />
              <input
                aria-label="Buscar publicação"
                placeholder="Buscar por número do processo ou texto"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </label>
            {lista.isLoading ? (
              <Carregando linhas={4} />
            ) : itens.length === 0 ? (
              <Vazio>
                {filtro === 'novas'
                  ? 'Nenhuma publicação nova. Tudo lido.'
                  : 'Nenhuma publicação aqui.'}
              </Vazio>
            ) : (
              itens.map((p) => (
                <Cartao
                  key={p.id}
                  p={p}
                  hoje={hoje}
                  selecionada={p.id === aberta?.id}
                  aoAbrir={() => abrir(p.id)}
                />
              ))
            )}
          </div>
          {aberta && (
            <Detalhe
              key={aberta.id}
              p={aberta}
              aoMudar={filtro === 'novas' ? proxima : () => undefined}
            />
          )}
        </div>
      )}
    </>
  )
}
