import { createClient } from '@supabase/supabase-js'
import type { Supabase } from './supabase'

// Cliente com service_role: ignora a RLS. Só para as rotas de integração (/integracoes/*),
// que filtram conta_id explicitamente a partir da chave de API (CLAUDE.md, regra 4).
// Nunca usar nas rotas de usuário.
let cliente: Supabase | null = null

export function clienteServico(): Supabase {
  if (cliente) return cliente
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !chave) throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY não configuradas')
  cliente = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return cliente
}
