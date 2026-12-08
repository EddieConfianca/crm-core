'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro, type Pagina } from '../_lib/api'
import { chaves } from '../_lib/consultas'
import { primeiroNome, quando } from '../_lib/formato'
import { TIPOS_TAREFA } from '../_lib/rotulos'
import type { Nota, Tarefa } from '../_lib/tipos'
import { estiloCampo } from './campos'
import { Carregando, Painel, Vazio } from './ui'

interface Item {
  id: string
  tipo: 'tarefa' | 'nota'
  autor: string
  texto: string
  detalhe?: string
  em: string
}

const COR = { tarefa: 'bg-primary', nota: 'bg-[#c2851e]' }
const ABAS = [
  { nome: 'Tudo', tipos: ['tarefa', 'nota'] },
  { nome: 'Tarefas', tipos: ['tarefa'] },
  { nome: 'Notas', tipos: ['nota'] },
] as const

/**
 * Histórico da ficha: notas e tarefas (criadas e concluídas), mais recentes primeiro,
 * com campo para escrever nota. `filtro` é contatoId ou negocioId.
 */
export function Historico({
  filtro,
  gravarCom,
  fuso,
  abas = true,
}: {
  filtro: { contatoId?: string; negocioId?: string }
  /** Vínculos da nota nova (padrão: o filtro). No atendimento, também o cliente. */
  gravarCom?: { contatoId?: string; negocioId?: string }
  fuso?: string
  abas?: boolean
}) {
  const qc = useQueryClient()
  const [aba, setAba] = useState(0)
  const [texto, setTexto] = useState('')
  const [salvando, setSalvando] = useState(false)

  const notas = useQuery({
    queryKey: [...chaves.notas, filtro],
    queryFn: () => api<Pagina<Nota>>('/notas', { query: { ...filtro, limit: 100 } }),
  })
  const tarefas = useQuery({
    queryKey: [...chaves.tarefas, 'historico', filtro],
    queryFn: () =>
      api<Pagina<Tarefa>>('/atividades', {
        query: { ...filtro, limit: 100, orderBy: 'criadoEm', order: 'desc' },
      }),
  })

  const itens: Item[] = []
  for (const n of notas.data?.data ?? []) {
    itens.push({
      id: `n${n.id}`,
      tipo: 'nota',
      autor: primeiroNome(n.autor?.nome ?? 'Alguém'),
      texto: 'escreveu uma nota',
      detalhe: n.conteudo,
      em: n.criadoEm,
    })
  }
  for (const t of tarefas.data?.data ?? []) {
    const autor = primeiroNome(t.autor?.nome ?? 'Alguém')
    itens.push({
      id: `t${t.id}`,
      tipo: 'tarefa',
      autor,
      texto: `criou a tarefa (${TIPOS_TAREFA[t.tipo].toLowerCase()})`,
      detalhe: t.titulo,
      em: t.criadoEm,
    })
    if (t.concluida && t.concluidaEm) {
      itens.push({
        id: `c${t.id}`,
        tipo: 'tarefa',
        autor: '',
        texto: 'Tarefa concluída',
        detalhe: t.titulo,
        em: t.concluidaEm,
      })
    }
  }
  const tipos: readonly string[] = ABAS[aba]!.tipos
  const visiveis = itens
    .filter((i) => tipos.includes(i.tipo))
    .sort((a, b) => b.em.localeCompare(a.em))

  async function salvarNota() {
    if (!texto.trim()) return
    setSalvando(true)
    try {
      await api('/notas', { body: { conteudo: texto.trim(), ...(gravarCom ?? filtro) } })
      setTexto('')
      qc.invalidateQueries({ queryKey: chaves.notas })
    } catch (e) {
      toast.error(mensagemDeErro(e))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Painel
      id="historico"
      titulo="Histórico"
      acoes={
        abas && (
          <div
            role="tablist"
            aria-label="Filtrar histórico"
            className="flex gap-0.5 rounded-lg bg-slate-900/[0.04] p-0.5"
          >
            {ABAS.map((a, i) => (
              <button
                key={a.nome}
                role="tab"
                aria-selected={i === aba}
                onClick={() => setAba(i)}
                className={cn(
                  'h-7 rounded-md px-2.5 text-[13px] font-medium',
                  i === aba ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground',
                )}
              >
                {a.nome}
              </button>
            ))}
          </div>
        )
      }
    >
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          salvarNota()
        }}
      >
        <input
          aria-label="Nova nota"
          placeholder="Escrever nota…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          className={estiloCampo}
        />
        <Button type="submit" disabled={salvando || !texto.trim()}>
          Salvar
        </Button>
      </form>
      {notas.isPending || tarefas.isPending ? (
        <Carregando linhas={3} />
      ) : visiveis.length === 0 ? (
        <Vazio>Nada registrado ainda.</Vazio>
      ) : (
        <ol className="flex flex-col gap-3 px-1 pt-1">
          {visiveis.map((i) => (
            <li key={i.id} className="flex gap-3">
              <span className={cn('mt-[5px] size-2.5 shrink-0 rounded-full', COR[i.tipo])} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm">
                  {i.autor && <strong className="font-semibold">{i.autor} </strong>}
                  {i.texto}
                </span>
                {i.detalhe && (
                  <span className="text-[13px] whitespace-pre-line text-muted-foreground">
                    {i.detalhe}
                  </span>
                )}
              </span>
              <span className="text-xs whitespace-nowrap text-muted-foreground">
                {quando(i.em, fuso)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Painel>
  )
}
