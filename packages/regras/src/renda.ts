/**
 * Lei 8.742/93 (LOAS), art. 20, § 3º: renda por pessoa igual ou inferior a 1/4 do salário mínimo.
 * O salário mínimo vem por parâmetro (ponto 13: atualizar todo janeiro na configuração).
 */
export const DIVISOR_SALARIO_MINIMO_BPC = 4

export interface ResultadoRendaPorPessoa {
  /** Centavos por pessoa, sem arredondar (pode ser fracionário). */
  porPessoa: number
  /** Limite por pessoa em centavos: salário mínimo ÷ 4, sem arredondar. */
  limite: number
  /** Comparação exata em inteiros: renda × 4 ≤ salário mínimo × pessoas. */
  dentroDoLimite: boolean
}

function exigirInteiro(nome: string, valor: number, minimo: number): void {
  if (!Number.isSafeInteger(valor) || valor < minimo) {
    throw new RangeError(`${nome} deve ser inteiro ≥ ${minimo}: ${valor}`)
  }
}

/**
 * Renda familiar por pessoa para o BPC (B2 ÷ B1).
 * @param rendaFamiliar centavos por mês
 * @param pessoas pessoas no grupo familiar (≥ 1)
 * @param salarioMinimo centavos
 */
export function rendaPorPessoa(
  rendaFamiliar: number,
  pessoas: number,
  salarioMinimo: number,
): ResultadoRendaPorPessoa {
  exigirInteiro('rendaFamiliar', rendaFamiliar, 0)
  exigirInteiro('pessoas', pessoas, 1)
  exigirInteiro('salarioMinimo', salarioMinimo, 1)

  return {
    porPessoa: rendaFamiliar / pessoas,
    limite: salarioMinimo / DIVISOR_SALARIO_MINIMO_BPC,
    dentroDoLimite:
      BigInt(rendaFamiliar) * BigInt(DIVISOR_SALARIO_MINIMO_BPC) <=
      BigInt(salarioMinimo) * BigInt(pessoas),
  }
}
