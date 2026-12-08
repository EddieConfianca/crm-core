'use client'

import { useQuery } from '@tanstack/react-query'
import { api } from './api'
import type { Eu } from './tipos'

// Consultas compartilhadas entre as telas (chaves estáveis para invalidar depois de gravar).

export const chaves = {
  eu: ['eu'] as const,
}

export function useEu() {
  return useQuery({ queryKey: chaves.eu, queryFn: () => api<Eu>('/auth/me'), staleTime: 300_000 })
}
