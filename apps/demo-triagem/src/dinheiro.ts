/** Converte texto em reais ("1.621", "405,25", "R$ 1.234,50") para centavos. `null` se inválido. */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/gi, '')
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(limpo)) return null
  const [inteiro = '0', fracao = ''] = limpo.replace(/\./g, '').split(',')
  const centavos = Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'))
  return Number.isSafeInteger(centavos) ? centavos : null
}

const FORMATO = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatarReais(centavos: number): string {
  return FORMATO.format(centavos / 100)
}

/** 'YYYY-MM-DD' → 'DD/MM/YYYY' */
export function formatarDataBr(data: string): string {
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}
