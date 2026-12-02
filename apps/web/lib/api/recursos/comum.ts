import { ApiError } from '../erros'
import { checar } from '../resposta'
import type { Supabase } from '../supabase'
import { z } from '../validacao'

/** Próxima posição de `ordem` numa lista (serviços, pipelines, etapas). */
export async function proximaOrdem(
  supabase: Supabase,
  tabela: string,
  filtro?: [string, string],
): Promise<number> {
  let q = supabase.from(tabela).select('ordem').order('ordem', { ascending: false }).limit(1)
  if (filtro) q = q.eq(filtro[0], filtro[1])
  const linhas = checar(await q) as { ordem: number }[]
  return (linhas[0]?.ordem ?? -1) + 1
}

export const reordenarSchema = z.strictObject({ ids: z.array(z.uuid()).min(1).max(500) })

/**
 * Grava ordem = posição em `ids`. Os ids precisam ser exatamente os registros
 * visíveis do conjunto (sem faltar nem sobrar).
 */
export async function reordenar(
  supabase: Supabase,
  tabela: string,
  ids: string[],
  existentes: string[],
): Promise<void> {
  const unicos = new Set(ids)
  const iguais =
    unicos.size === ids.length &&
    existentes.length === ids.length &&
    existentes.every((id) => unicos.has(id))
  if (!iguais) {
    throw new ApiError('VALIDACAO', 'A lista deve conter todos os ids, sem repetição.', [
      { field: 'ids', message: 'Lista incompleta ou com ids desconhecidos.' },
    ])
  }
  for (const [ordem, id] of ids.entries()) {
    checar(await supabase.from(tabela).update({ ordem }).eq('id', id))
  }
}

/** Conta linhas que apontam para um registro (para bloquear exclusão). */
export async function contarVinculos(
  supabase: Supabase,
  tabela: string,
  coluna: string,
  id: string,
): Promise<number> {
  const r = await supabase.from(tabela).select('id', { count: 'exact', head: true }).eq(coluna, id)
  checar(r)
  return r.count ?? 0
}
