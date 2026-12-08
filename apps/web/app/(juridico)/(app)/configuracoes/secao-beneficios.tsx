'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, GripVertical } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CampoEmLinha, useArrastar } from '../../_componentes/campo-em-linha'
import { Texto } from '../../_componentes/campos'
import { Carregando, Vazio } from '../../_componentes/ui'
import { api, mensagemDeErro } from '../../_lib/api'
import { chaves, useBeneficios } from '../../_lib/consultas'
import type { Beneficio } from '../../_lib/tipos'
import { TituloSecao } from './titulo-secao'

const COR_PADRAO = '#0047ab'

export function SecaoBeneficios() {
  const qc = useQueryClient()
  const beneficios = useBeneficios()
  const lista = beneficios.data ?? []
  const [novo, setNovo] = useState<{ nome: string; cor: string } | null>(null)
  const chave = [...chaves.beneficios, { apenasAtivos: false }]

  const gravar = useMutation({
    mutationFn: (a: { caminho: string; method?: string; body?: unknown }) =>
      api(a.caminho, { method: a.method ?? 'POST', body: a.body }),
    onError: (e) => toast.error(mensagemDeErro(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: chaves.beneficios }),
  })

  const mudar = (b: Beneficio, body: Partial<Pick<Beneficio, 'nome' | 'cor' | 'ativo'>>) => {
    qc.setQueryData<Beneficio[]>(chave, (l) =>
      l?.map((x) => (x.id === b.id ? { ...x, ...body } : x)),
    )
    gravar.mutate({ caminho: `/servicos/${b.id}`, method: 'PATCH', body })
  }

  const arrastar = useArrastar(
    lista.map((b) => b.id),
    (ids) => {
      qc.setQueryData<Beneficio[]>(chave, (l) =>
        l ? ids.map((id, ordem) => ({ ...l.find((b) => b.id === id)!, ordem })) : l,
      )
      gravar.mutate({ caminho: '/servicos/reordenar', body: { ids } })
    },
  )

  if (beneficios.isPending) return <Carregando linhas={5} />

  return (
    <div className="flex flex-col gap-3.5">
      <TituloSecao
        titulo="Benefícios"
        sub="O que o escritório atende. Aparece nas etiquetas dos cards e no cadastro."
      >
        <Button onClick={() => setNovo({ nome: '', cor: COR_PADRAO })} disabled={!!novo}>
          + Novo benefício
        </Button>
      </TituloSecao>

      {novo && (
        <form
          className="flex flex-wrap items-center gap-2 rounded-[10px] border border-primary/30 bg-field px-3 py-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!novo.nome.trim()) return
            gravar.mutate(
              { caminho: '/servicos', body: { nome: novo.nome.trim(), cor: novo.cor } },
              {
                onSuccess: () => {
                  setNovo(null)
                  toast.success('Benefício criado.')
                },
              },
            )
          }}
        >
          <input
            type="color"
            aria-label="Cor do novo benefício"
            value={novo.cor}
            onChange={(e) => setNovo({ ...novo, cor: e.target.value })}
            className="size-8 cursor-pointer rounded border-0 bg-transparent"
          />
          <Texto
            autoFocus
            aria-label="Nome do novo benefício"
            placeholder="Ex.: Pensão por morte"
            maxLength={80}
            value={novo.nome}
            onChange={(e) => setNovo({ ...novo, nome: e.target.value })}
            onKeyDown={(e) => e.key === 'Escape' && setNovo(null)}
            className="flex-[1_1_200px]"
          />
          <Button type="submit" size="sm" disabled={!novo.nome.trim() || gravar.isPending}>
            Criar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setNovo(null)}>
            Cancelar
          </Button>
        </form>
      )}

      {!lista.length ? (
        <Vazio>Nenhum benefício cadastrado.</Vazio>
      ) : (
        <ol className="flex flex-col gap-1.5" aria-label="Benefícios">
          {lista.map((b, i) => (
            <li
              key={b.id}
              {...arrastar.props(b.id)}
              className="flex flex-wrap items-center gap-2 rounded-[10px] border border-slate-900/[0.06] bg-field px-2 py-1.5 data-[arrastando]:opacity-40 data-[sobre]:border-primary"
            >
              <span className="cursor-grab text-slate-400" aria-hidden="true">
                <GripVertical className="size-4" />
              </span>
              <span className="flex flex-col">
                <button
                  type="button"
                  aria-label={`Subir ${b.nome}`}
                  disabled={i === 0}
                  onClick={() => arrastar.mover(b.id, -1)}
                  className="text-slate-400 hover:text-foreground disabled:opacity-30"
                >
                  <ChevronUp className="size-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Descer ${b.nome}`}
                  disabled={i === lista.length - 1}
                  onClick={() => arrastar.mover(b.id, 1)}
                  className="text-slate-400 hover:text-foreground disabled:opacity-30"
                >
                  <ChevronDown className="size-3.5" />
                </button>
              </span>
              <input
                type="color"
                aria-label={`Cor de ${b.nome}`}
                value={b.cor}
                onChange={(e) =>
                  qc.setQueryData<Beneficio[]>(chave, (l) =>
                    l?.map((x) => (x.id === b.id ? { ...x, cor: e.target.value } : x)),
                  )
                }
                onBlur={(e) => e.target.value !== b.cor || mudar(b, { cor: e.target.value })}
                className="size-6 cursor-pointer rounded border-0 bg-transparent"
              />
              <CampoEmLinha
                rotulo={`Nome do benefício ${b.nome}`}
                valor={b.nome}
                className="min-w-[160px] flex-1"
                aoSalvar={(nome) => mudar(b, { nome })}
              />
              <label className="flex items-center gap-1.5 pr-2 text-[13px]">
                <input
                  type="checkbox"
                  checked={b.ativo ?? true}
                  onChange={(e) => mudar(b, { ativo: e.target.checked })}
                  className="size-4 accent-primary"
                />
                Ativo
              </label>
            </li>
          ))}
        </ol>
      )}
      <p className="text-[13px] text-muted-foreground">
        Desativado não aparece no cadastro de clientes e atendimentos; os atendimentos que já têm o
        benefício ficam como estão.
      </p>
    </div>
  )
}
