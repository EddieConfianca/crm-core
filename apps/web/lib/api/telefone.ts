// Normalização de telefone (docs/core/tese-de-produto.md, "Telefone — normalização") com o
// ajuste de docs/alinhamento.md: aceita o formato do WhatsApp (55 + DDD + número).
// Mesma regra de buscar_contato_por_numero (supabase/migrations/*_modulos_policies.sql).

export interface TelefoneNormalizado {
  ddd: string | null
  telefone: string
  valido: boolean
  motivo?: string
}

const soDigitos = (s: string) => s.replace(/\D/g, '')

const DDD_VALIDO = /^[1-9][1-9]$/

function resto(numero: string): string | null {
  if (numero.length === 9) return numero.startsWith('9') ? numero : null // celular
  if (numero.length === 8) return numero // fixo ou celular antigo sem o 9
  return null
}

/**
 * Remove não-dígitos → tira o 55 (se 12+ dígitos) → separa DDD e número →
 * fallback: últimos 9 dígitos sem DDD → inválido se nada servir.
 */
export function normalizarTelefone(entrada: string, ddd?: string | null): TelefoneNormalizado {
  let d = soDigitos((ddd ?? '') + entrada)
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2)

  if (d.length === 10 || d.length === 11) {
    const dd = d.slice(0, 2)
    const numero = resto(d.slice(2))
    if (DDD_VALIDO.test(dd) && numero) return { ddd: dd, telefone: numero, valido: true }
    return { ddd: null, telefone: d, valido: false, motivo: 'Telefone inválido' }
  }
  if (d.length === 8 || d.length === 9) {
    const numero = resto(d)
    if (numero) return { ddd: null, telefone: numero, valido: false, motivo: 'DDD obrigatório' }
    return { ddd: null, telefone: d, valido: false, motivo: 'Telefone inválido' }
  }
  if (d.length > 11) {
    return { ddd: null, telefone: d.slice(-9), valido: false, motivo: 'Telefone inválido' }
  }
  return { ddd: null, telefone: d, valido: false, motivo: 'Telefone inválido' }
}

/** Formas do mesmo número com e sem o 9º dígito (WhatsApp às vezes omite). */
export function candidatos(telefone: string): string[] {
  if (telefone.length === 9 && telefone.startsWith('9')) return [telefone, telefone.slice(1)]
  if (telefone.length === 8 && /^[6-9]/.test(telefone)) return [telefone, '9' + telefone]
  return [telefone]
}

export function formatarTelefone(ddd: string | null, telefone: string): string {
  const meio = telefone.length - 4
  const corpo = `${telefone.slice(0, meio)}-${telefone.slice(meio)}`
  return ddd ? `(${ddd}) ${corpo}` : corpo
}
