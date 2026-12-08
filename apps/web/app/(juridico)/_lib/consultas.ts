'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, mensagemDeErro, type Pagina } from './api'
import type { Eu, Tarefa } from './tipos'

// Consultas compartilhadas entre as telas (chaves estáveis para invalidar depois de gravar).

export const chaves = {
  eu: ['eu'] as const,
  clientes: ['clientes'] as const,
  atendimentos: ['atendimentos'] as const,
  tarefas: ['tarefas'] as const,
}

export function useEu() {
  return useQuery({ queryKey: chaves.eu, queryFn: () => api<Eu>('/auth/me'), staleTime: 300_000 })
}

export function useTarefas(query: Record<string, string | number | boolean | undefined>) {
  return useQuery({
    queryKey: [...chaves.tarefas, query],
    queryFn: () => api<Pagina<Tarefa>>('/atividades', { query }),
  })
}

/** Marca ou desmarca a tarefa (concluir / reabrir) e atualiza as listas. */
export function useAlternarTarefa() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (t: { id: string; concluida: boolean }) =>
      api<Tarefa>(`/atividades/${t.id}/${t.concluida ? 'reabrir' : 'concluir'}`, {
        method: 'POST',
        body: t.concluida ? undefined : {},
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: chaves.tarefas }),
    onError: (e) => toast.error(mensagemDeErro(e)),
  })
}
