import { describe, expect, it } from 'vitest'
import { rendaPorPessoa } from '../src/index'

// Valores em centavos. Salário mínimo vem sempre por parâmetro; estes são só dados de teste.
const SM_2026 = 162_100 // R$ 1.621,00 → limite R$ 405,25
const SM_2025 = 151_800 // R$ 1.518,00 → limite R$ 379,50

describe('rendaPorPessoa — cálculo (B2 ÷ B1)', () => {
  it('divide a renda familiar pelo número de pessoas', () => {
    const r = rendaPorPessoa(120_000, 4, SM_2026)
    expect(r.porPessoa).toBe(30_000)
    expect(r.limite).toBe(40_525)
    expect(r.dentroDoLimite).toBe(true)
  })

  it('limite é 1/4 do salário mínimo recebido por parâmetro', () => {
    expect(rendaPorPessoa(0, 1, SM_2026).limite).toBe(40_525)
    expect(rendaPorPessoa(0, 1, SM_2025).limite).toBe(37_950)
  })

  it('uma pessoa só, sem renda', () => {
    const r = rendaPorPessoa(0, 1, SM_2026)
    expect(r.porPessoa).toBe(0)
    expect(r.dentroDoLimite).toBe(true)
  })

  it('renda por pessoa fracionária em centavos é devolvida sem arredondar', () => {
    expect(rendaPorPessoa(100_000, 3, SM_2026).porPessoa).toBeCloseTo(33_333.333, 2)
  })
})

describe('rendaPorPessoa — casos-limite', () => {
  it('igual ao limite fica dentro (roteiro: "igual ou abaixo")', () => {
    expect(rendaPorPessoa(162_100, 4, SM_2026).dentroDoLimite).toBe(true)
    expect(rendaPorPessoa(40_525, 1, SM_2026).dentroDoLimite).toBe(true)
  })

  it('um centavo acima do limite fica fora', () => {
    expect(rendaPorPessoa(40_526, 1, SM_2026).dentroDoLimite).toBe(false)
  })

  it('um centavo acima no total familiar fica fora, mesmo que a divisão arredonde para o limite', () => {
    // 162.101 / 4 = 40.525,25 centavos por pessoa
    expect(rendaPorPessoa(162_101, 4, SM_2026).dentroDoLimite).toBe(false)
  })

  it('comparação exata sem erro de ponto flutuante (3 pessoas)', () => {
    // 3 × 40.525 = 121.575: exatamente no limite
    expect(rendaPorPessoa(121_575, 3, SM_2026).dentroDoLimite).toBe(true)
    expect(rendaPorPessoa(121_576, 3, SM_2026).dentroDoLimite).toBe(false)
  })

  it('R$ 405,10 por pessoa fica dentro do limite exato de R$ 405,25', () => {
    // TODO(ponto 13): o texto do roteiro diz "acima de R$ 405 → desqualificado".
    // Decisão do PO: usar 1/4 exato do salário mínimo. Confirmar com o advogado responsável.
    expect(rendaPorPessoa(40_510, 1, SM_2026).dentroDoLimite).toBe(true)
  })

  it.todo('ponto 13: advogado confirma limite 1/4 exato (R$ 405,25) em vez de R$ 405 redondo')
})

describe('rendaPorPessoa — entradas inválidas', () => {
  it.each([0, -1, 2.5, Number.NaN])('rejeita pessoas = %j', (pessoas) => {
    expect(() => rendaPorPessoa(100_000, pessoas, SM_2026)).toThrow(RangeError)
  })

  it.each([-1, 10.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejeita rendaFamiliar = %j',
    (renda) => {
      expect(() => rendaPorPessoa(renda, 2, SM_2026)).toThrow(RangeError)
    },
  )

  it.each([0, -100, 1621.5, Number.NaN])('rejeita salarioMinimo = %j', (sm) => {
    expect(() => rendaPorPessoa(100_000, 2, sm)).toThrow(RangeError)
  })
})
