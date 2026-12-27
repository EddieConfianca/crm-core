'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, mensagemDeErro, type Pagina } from './api'
import type { Beneficio, ConversaResumo, Eu, Funil, Membro, Tarefa } from './tipos'

// Consultas compartilhadas entre as telas (chaves estáveis para invalidar depois de gravar).

export const chaves = {
  eu: ['eu'] as const,
  clientes: ['clientes'] as const,
  atendimentos: ['atendimentos'] as const,
  tarefas: ['tarefas'] as const,
  notas: ['notas'] as const,
  membros: ['membros'] as const,
  beneficios: ['beneficios'] as const,
  funis: ['funis'] as const,
  conversas: ['conversas'] as const,
  conta: ['conta'] as const,
  publicacoes: ['publicacoes'] as const,
  processos: ['processos'] as const,
  assinaturas: ['assinaturas'] as const,
}

export interface Conta {
  id: string
  nome: string
  slug: string
  plano: string
  fusoHorario: string
  /** Data URL da logo (PNG/JPEG/WebP, até 256 px) ou null. */
  logo: string | null
  /** Cor do Kit de Marca (#rrggbb) ou null (cor padrão). */
  corMarca: string | null
}

/** Dados da conta (Configurações e logo da barra lateral). */
export function useConta() {
  return useQuery({
    queryKey: chaves.conta,
    queryFn: () => api<Conta>('/conta'),
    staleTime: 300_000,
  })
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
    // Marca na hora em todas as listas; a API confirma (ou desfaz) depois.
    onMutate: async (t) => {
      await qc.cancelQueries({ queryKey: chaves.tarefas })
      const antes = qc.getQueriesData<Pagina<Tarefa>>({ queryKey: chaves.tarefas })
      qc.setQueriesData<Pagina<Tarefa>>({ queryKey: chaves.tarefas }, (p) =>
        p?.data
          ? {
              ...p,
              data: p.data.map((x) =>
                x.id === t.id
                  ? {
                      ...x,
                      concluida: !t.concluida,
                      concluidaEm: t.concluida ? null : new Date().toISOString(),
                    }
                  : x,
              ),
            }
          : p,
      )
      return { antes }
    },
    onError: (e, _t, ctx) => {
      for (const [chave, dados] of ctx?.antes ?? []) qc.setQueryData(chave, dados)
      toast.error(mensagemDeErro(e))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chaves.tarefas }),
  })
}

export function useMembros() {
  return useQuery({
    queryKey: chaves.membros,
    queryFn: () => api<{ data: Membro[] }>('/membros').then((r) => r.data),
    staleTime: 300_000,
  })
}

/** Pessoas que podem ser responsáveis (ativas, sem o usuário de sistema). */
export function useResponsaveis() {
  const m = useMembros()
  return { ...m, data: m.data?.filter((x) => x.ativo && !x.sistema) }
}

/** Nome por id de usuário (responsável, autor). */
export function useNomeDoUsuario() {
  const m = useMembros()
  return (id: string | null | undefined) =>
    id ? m.data?.find((x) => x.id === id)?.nome : undefined
}

export function useBeneficios(apenasAtivos = false) {
  return useQuery({
    queryKey: [...chaves.beneficios, { apenasAtivos }],
    queryFn: () =>
      api<Pagina<Beneficio>>('/servicos', {
        query: { limit: 200, ativo: apenasAtivos ? true : undefined },
      }).then((r) => r.data),
  })
}

/** Funis (pipelines) com as etapas, em ordem; arquivados fora. */
export function useFunis() {
  return useQuery({
    queryKey: chaves.funis,
    queryFn: () =>
      api<Pagina<Funil>>('/pipelines', { query: { limit: 200, arquivado: false } }).then(
        (r) => r.data,
      ),
  })
}

/** Conversas que o bot passou para a equipe e ninguém assumiu (contador do menu). */
export function useConversasAguardando() {
  return useQuery({
    queryKey: [...chaves.conversas, 'aguardando'],
    queryFn: () =>
      api<Pagina<ConversaResumo>>('/atendimento/conversas', {
        query: { status: 'humano', assumida: false, limit: 1 },
      }),
    refetchInterval: 30_000,
    // Sem módulo Atendimento a API responde 403: a barra só não mostra o número.
    retry: false,
  })
}

/** Publicações ainda não lidas (contador do menu). */
export function usePublicacoesNovas() {
  return useQuery({
    queryKey: [...chaves.publicacoes, 'contagem'],
    queryFn: () => api<{ novas: number }>('/publicacoes/contagem'),
    refetchInterval: 60_000,
    retry: false,
  })
}
