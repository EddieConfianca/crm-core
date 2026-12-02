import { z } from './validacao'

/**
 * ?page=1&limit=50 (default 50, máx 200) e ?orderBy=<campo>&order=asc|desc.
 * `colunas` mapeia o orderBy aceito (camelCase) para a coluna do banco.
 */
export function paginacao<K extends string>(
  colunas: Record<K, string>,
  padrao: { orderBy: NoInfer<K>; order: 'asc' | 'desc' },
) {
  return z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    orderBy: z
      .enum(Object.keys(colunas) as [K, ...K[]])
      .default(padrao.orderBy)
      .transform((k) => colunas[k]),
    order: z.enum(['asc', 'desc']).default(padrao.order),
  })
}

export interface Paginacao {
  page: number
  limit: number
  orderBy: string
  order: 'asc' | 'desc'
}

export function faixa(p: Paginacao): [number, number] {
  const de = (p.page - 1) * p.limit
  return [de, de + p.limit - 1]
}

export function meta(p: Paginacao, total: number | null) {
  const t = total ?? 0
  return { page: p.page, limit: p.limit, total: t, totalPages: Math.ceil(t / p.limit) }
}

/** Resposta de lista: { data, meta }. */
export function pagina<T>(p: Paginacao, data: T[], total: number | null) {
  return { data, meta: meta(p, total) }
}
