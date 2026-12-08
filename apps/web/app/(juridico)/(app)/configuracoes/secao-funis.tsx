'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, GripVertical, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CampoEmLinha, useArrastar } from '../../_componentes/campo-em-linha'
import { Selecao, Texto } from '../../_componentes/campos'
import { Carregando, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro, type Pagina } from '../../_lib/api'
import { chaves, useFunis } from '../../_lib/consultas'
import { TIPOS_ETAPA } from '../../_lib/rotulos'
import type { Atendimento, Etapa, Funil, TipoEtapa } from '../../_lib/tipos'
import { TituloSecao } from './titulo-secao'

const LIMITE = 9
const COR_ETAPA = { aberta: 'bg-primary', ganha: 'bg-emerald-600', perdida: 'bg-slate-400' }

export function SecaoFunis() {
  const qc = useQueryClient()
  const funis = useFunis()
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)
  const [nomeNovo, setNomeNovo] = useState('')
  const funil = funis.data?.find((f) => f.id === escolhido) ?? funis.data?.find((f) => f.padrao)
  const etapas = funil?.etapas ?? []

  // Quantos atendimentos há em cada etapa (para travar a exclusão).
  const atendimentos = useQuery({
    queryKey: [...chaves.atendimentos, 'funil', funil?.id],
    queryFn: () =>
      api<Pagina<Atendimento>>('/negocios', {
        query: { pipelineId: funil!.id, limit: 200, orderBy: 'atualizadoEm', order: 'desc' },
      }),
    enabled: !!funil,
  })
  const porEtapa = new Map<string, number>()
  for (const a of atendimentos.data?.data ?? [])
    if (a.etapa) porEtapa.set(a.etapa.id, (porEtapa.get(a.etapa.id) ?? 0) + 1)

  const atualizarCache = (f: (lista: Funil[]) => Funil[]) =>
    qc.setQueryData<Funil[]>(chaves.funis, (l) => (l ? f(l) : l))

  const gravar = useMutation({
    mutationFn: (a: { caminho: string; method?: string; body?: unknown }) =>
      api(a.caminho, { method: a.method ?? 'POST', body: a.body }),
    onError: (e) => toast.error(mensagemDeErro(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: chaves.funis }),
  })

  const reordenar = (ids: string[]) => {
    if (!funil) return
    atualizarCache((l) =>
      l.map((f) =>
        f.id === funil.id
          ? {
              ...f,
              etapas: ids.map((id, ordem) => ({ ...etapas.find((e) => e.id === id)!, ordem })),
            }
          : f,
      ),
    )
    gravar.mutate({ caminho: `/pipelines/${funil.id}/etapas/reordenar`, body: { ids } })
  }
  const arrastar = useArrastar(
    etapas.map((e) => e.id),
    reordenar,
  )

  const mudarEtapa = (e: Etapa, body: { nome?: string; tipo?: TipoEtapa }) => {
    atualizarCache((l) =>
      l.map((f) => ({
        ...f,
        etapas: f.etapas?.map((x) => (x.id === e.id ? { ...x, ...body } : x)),
      })),
    )
    gravar.mutate(
      { caminho: `/etapas/${e.id}`, method: 'PATCH', body },
      // Etapa ganha/perdida muda o status dos atendimentos dela (trigger): recarregar o kanban.
      { onSuccess: () => body.tipo && qc.invalidateQueries({ queryKey: chaves.atendimentos }) },
    )
  }

  const criarFunil = () => {
    const nome = nomeNovo.trim()
    if (!nome) return
    gravar.mutate(
      { caminho: '/pipelines', body: { nome } },
      {
        onSuccess: (f) => {
          setEscolhido((f as Funil).id)
          setCriando(false)
          setNomeNovo('')
          toast.success('Funil criado. Agora crie as etapas.')
        },
      },
    )
  }

  if (funis.isPending) return <Carregando linhas={5} />
  if (!funil) return <Vazio>Nenhum funil.</Vazio>

  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Funis e etapas"
        sub="Até 9 etapas por funil. Clique no nome para renomear; arraste para reordenar."
      />

      <div className="flex flex-wrap items-center gap-1.5">
        {funis.data?.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.id === funil.id}
            onClick={() => setEscolhido(f.id)}
            className={cn(
              'h-8 rounded-lg border px-3 text-[13px] font-medium',
              f.id === funil.id
                ? 'border-primary/30 bg-accent text-accent-foreground'
                : 'border-slate-900/10 bg-white/70 text-slate-700 hover:bg-white',
            )}
          >
            {f.nome}
            {f.padrao && ' · padrão'}
          </button>
        ))}
        {criando ? (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              criarFunil()
            }}
          >
            <Texto
              autoFocus
              aria-label="Nome do novo funil"
              placeholder="Nome do funil"
              value={nomeNovo}
              maxLength={80}
              onChange={(e) => setNomeNovo(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setCriando(false)}
              className="h-8 w-44"
            />
            <Button type="submit" size="sm" disabled={!nomeNovo.trim() || gravar.isPending}>
              Criar
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCriando(false)}>
              Cancelar
            </Button>
          </form>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="border-dashed text-primary"
            onClick={() => setCriando(true)}
          >
            + Criar funil
          </Button>
        )}
        <span className="ml-auto flex gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={funil.padrao || gravar.isPending}
            onClick={() =>
              gravar.mutate(
                { caminho: `/pipelines/${funil.id}/padrao` },
                { onSuccess: () => toast.success(`${funil.nome} agora é o funil padrão.`) },
              )
            }
          >
            Definir como padrão
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={funil.padrao || gravar.isPending}
            title={funil.padrao ? 'O funil padrão não pode ser arquivado.' : undefined}
            onClick={() => {
              if (
                !window.confirm(`Arquivar o funil ${funil.nome}? Ele sai do kanban e do cadastro.`)
              )
                return
              gravar.mutate(
                { caminho: `/pipelines/${funil.id}`, method: 'PATCH', body: { arquivado: true } },
                {
                  onSuccess: () => {
                    setEscolhido(null)
                    toast.success('Funil arquivado.')
                  },
                },
              )
            }}
          >
            Arquivar
          </Button>
        </span>
      </div>

      <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
        Nome do funil
        <CampoEmLinha
          key={funil.id}
          rotulo="Nome do funil"
          valor={funil.nome}
          className="max-w-xs text-foreground"
          aoSalvar={(nome) => {
            atualizarCache((l) => l.map((f) => (f.id === funil.id ? { ...f, nome } : f)))
            gravar.mutate({ caminho: `/pipelines/${funil.id}`, method: 'PATCH', body: { nome } })
          }}
        />
      </label>

      {!etapas.length ? (
        <Vazio>Este funil ainda não tem etapas.</Vazio>
      ) : (
        <ol className="flex flex-col gap-1.5" aria-label={`Etapas de ${funil.nome}`}>
          {etapas.map((e, i) => {
            const qtd = porEtapa.get(e.id) ?? 0
            return (
              <li
                key={e.id}
                {...arrastar.props(e.id)}
                className="flex flex-wrap items-center gap-2 rounded-[10px] border border-slate-900/[0.06] bg-field px-2 py-1.5 data-[arrastando]:opacity-40 data-[sobre]:border-primary"
              >
                <span className="cursor-grab text-slate-400" aria-hidden="true">
                  <GripVertical className="size-4" />
                </span>
                <span className="flex flex-col">
                  <button
                    type="button"
                    aria-label={`Subir ${e.nome}`}
                    disabled={i === 0}
                    onClick={() => arrastar.mover(e.id, -1)}
                    className="text-slate-400 hover:text-foreground disabled:opacity-30"
                  >
                    <ChevronUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Descer ${e.nome}`}
                    disabled={i === etapas.length - 1}
                    onClick={() => arrastar.mover(e.id, 1)}
                    className="text-slate-400 hover:text-foreground disabled:opacity-30"
                  >
                    <ChevronDown className="size-3.5" />
                  </button>
                </span>
                <span
                  aria-hidden="true"
                  className={cn('size-2.5 shrink-0 rounded-full', COR_ETAPA[e.tipo])}
                />
                <CampoEmLinha
                  rotulo="Nome da etapa"
                  valor={e.nome}
                  maximo={60}
                  className="min-w-[160px] flex-[1_1_200px]"
                  aoSalvar={(nome) => mudarEtapa(e, { nome })}
                />
                <Selecao
                  aria-label={`Tipo da etapa ${e.nome}`}
                  value={e.tipo}
                  onChange={(ev) => mudarEtapa(e, { tipo: ev.target.value as TipoEtapa })}
                  className="w-[120px]"
                >
                  {Object.entries(TIPOS_ETAPA).map(([v, r]) => (
                    <option key={v} value={v}>
                      {r}
                    </option>
                  ))}
                </Selecao>
                <span className="w-24 text-[13px] text-muted-foreground">
                  {atendimentos.isPending ? '…' : `${qtd} atend.`}
                </span>
                <button
                  type="button"
                  aria-label={`Excluir etapa ${e.nome}`}
                  title={qtd ? 'Tem atendimentos nesta etapa' : 'Excluir etapa'}
                  disabled={qtd > 0 || atendimentos.isPending || gravar.isPending}
                  onClick={() => {
                    if (!window.confirm(`Excluir a etapa ${e.nome}?`)) return
                    gravar.mutate({ caminho: `/etapas/${e.id}`, method: 'DELETE' })
                  }}
                  className="flex size-8 items-center justify-center rounded-lg text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            )
          })}
        </ol>
      )}

      <div className="flex items-center gap-2.5">
        <Button
          variant="outline"
          className="border-dashed text-primary"
          disabled={etapas.length >= LIMITE || gravar.isPending}
          onClick={() =>
            gravar.mutate({
              caminho: `/pipelines/${funil.id}/etapas`,
              body: { nome: 'Nova etapa', tipo: 'aberta' },
            })
          }
        >
          + Nova etapa
        </Button>
        <span className="text-[13px] text-muted-foreground">
          {etapas.length} de {LIMITE} etapas
        </span>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Etapa com atendimentos não pode ser excluída. Mova os atendimentos antes.
      </p>
    </div>
  )
}
