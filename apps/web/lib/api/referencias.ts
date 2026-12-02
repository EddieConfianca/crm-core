import { naoEncontrado } from './erros'
import { checar } from './resposta'
import type { Supabase } from './supabase'

/**
 * Confere sob RLS que o registro existe e é da conta do usuário.
 * Id de outra conta é invisível pela RLS: responde 404, sem revelar que existe.
 */
export async function exigirRegistro<T = { id: string }>(
  supabase: Supabase,
  tabela: string,
  id: string,
  recurso: string,
  colunas = 'id',
  opcoes: { semDeletados?: boolean } = {},
): Promise<T> {
  let q = supabase.from(tabela).select(colunas).eq('id', id)
  if (opcoes.semDeletados) q = q.is('deletado_em', null)
  const linha = checar(await q.maybeSingle())
  if (!linha) throw naoEncontrado(recurso)
  return linha as T
}

/** Mesma checagem, ignorando ids ausentes (campos opcionais). */
export async function exigirSeInformado(
  supabase: Supabase,
  tabela: string,
  id: string | null | undefined,
  recurso: string,
  opcoes: { semDeletados?: boolean } = {},
): Promise<void> {
  if (id) await exigirRegistro(supabase, tabela, id, recurso, 'id', opcoes)
}
