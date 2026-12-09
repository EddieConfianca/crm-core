import { describe, expect, it } from 'vitest'
import { detectarFluxo } from '../src/triagem/palavras-chave'

describe('detectarFluxo', () => {
  it.each([
    ['Estou GRÁVIDA de 5 meses', 'maternidade'],
    ['quero saber do salário-maternidade', 'maternidade'],
    ['meu bebê nasceu em maio', 'maternidade'],
    ['Minha filha tem autismo', 'bpc'],
    ['benefício BPC', 'bpc'],
    ['LOAS pro meu filho', 'bpc'],
    ['ele está no espectro', 'bpc'],
  ])('%s → %s', (texto, fluxo) => {
    expect(detectarFluxo(texto)).toBe(fluxo)
  })

  it.each(['bom dia', 'aposentadoria', 'meu bebê é autista'])('%s → nenhum', (texto) => {
    expect(detectarFluxo(texto)).toBeNull()
  })

  it('não casa pedaço de palavra', () => {
    expect(detectarFluxo('teatro')).toBeNull()
  })
})
