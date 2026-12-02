import { describe, expect, it } from 'vitest'
import { lerReais } from '../src/dinheiro'

describe('lerReais', () => {
  it.each([
    ['1.621', 162_100],
    ['405,25', 40_525],
    ['R$ 1.234,5', 123_450],
    ['0', 0],
    ['2500', 250_000],
  ])('%s → %d centavos', (texto, centavos) => {
    expect(lerReais(texto)).toBe(centavos)
  })

  it.each(['', 'abc', '1,234', '12.34', '-5'])('%s → inválido', (texto) => {
    expect(lerReais(texto)).toBeNull()
  })
})
