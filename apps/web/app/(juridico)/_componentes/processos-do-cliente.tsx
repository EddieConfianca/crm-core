'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { numeroCnj } from '@/lib/processos/formato'
import { cn } from '@/lib/utils'
import { api, mensagemDeErro } from '../_lib/api'
import { chaves } from '../_lib/consultas'
import { diaRelativo } from '../_lib/formato'
import type { Processo } from '../_lib/tipos'
import { estiloCampo } from './campos'
import { Carregando, Painel, Vazio } from './ui'

/** Cartão "Processos" da ficha: lista os processos do cliente e liga um novo pelo número. */
export function ProcessosDoCliente({
  contatoId,
  atualId,
  fuso,
}: {
  contatoId: string
  atualId?: string
  fuso?: string
}) {
  const qc = useQueryClient()
  const [abrindo, setAbrindo] = useState(false)
  const [numero, setNumero] = useState('')
  const lista = useQuery({
    queryKey: [...chaves.processos, 'do-contato', contatoId],
    queryFn: () => api<{ data: Processo[] }>('/processos', { query: { contatoId } }),
  })
  const criar = useMutation({
    mutationFn: () => api<Processo>('/processos', { body: { numero, contatoId } }),
    onSuccess: () => {
      toast.success('Processo ligado. O andamento aparece em até 1 minuto.')
      setNumero('')
      setAbrindo(false)
      qc.invalidateQueries({ queryKey: chaves.processos })
    },
    onError: (e) => toast.error(mensagemDeErro(e)),
  })

  return (
    <Painel id="processos" titulo={atualId ? 'Processos do cliente' : 'Processos'}>
      {lista.isPending ? (
        <Carregando linhas={1} />
      ) : !lista.data?.data.length ? (
        <Vazio>Nenhum processo ligado.</Vazio>
      ) : (
        lista.data.data.map((p) => (
          <Link
            key={p.id}
            href={`/processos/${p.id}`}
            aria-current={p.id === atualId ? 'page' : undefined}
            className={cn(
              'flex flex-col gap-1 rounded-[16px] border px-3.5 py-3 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              p.id === atualId
                ? 'border-2 border-foreground px-[13px] py-[11px]'
                : 'hover:border-foreground/30',
            )}
          >
            <span className="text-[13px] font-semibold tabular-nums">{numeroCnj(p.numero)}</span>
            <span className="text-xs text-muted-foreground">
              {[p.tribunal, p.orgao].filter(Boolean).join(' · ') ||
                'Aguardando a primeira consulta'}
            </span>
            {p.ultimaMovimentacao && (
              <span className="self-start rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                {p.ultimaMovimentacao.nome} · {diaRelativo(p.ultimaMovimentacao.dataHora, fuso)}
              </span>
            )}
          </Link>
        ))
      )}
      {abrindo ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            criar.mutate()
          }}
        >
          <input
            autoFocus
            aria-label="Número do processo"
            placeholder="0000000-00.0000.0.00.0000"
            inputMode="numeric"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
            className={estiloCampo}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setAbrindo(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={numero.replace(/\D/g, '').length !== 20 || criar.isPending}
            >
              Ligar
            </Button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAbrindo(true)}
          className="self-start px-1 text-xs font-semibold text-accent-foreground hover:underline"
        >
          + Ligar processo
        </button>
      )}
    </Painel>
  )
}
