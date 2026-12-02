import type { PostgrestError } from '@supabase/supabase-js'
import { erroDoBanco } from './erros'

export const json = (data: unknown, status = 200) => Response.json(data, { status })
export const criado = (data: unknown) => Response.json(data, { status: 201 })
export const semConteudo = () => new Response(null, { status: 204 })

/** Desembrulha resposta do supabase-js; erro do banco vira ApiError. */
export function checar<T>(r: { data: T; error: PostgrestError | null }): T {
  if (r.error) throw erroDoBanco(r.error)
  return r.data
}
