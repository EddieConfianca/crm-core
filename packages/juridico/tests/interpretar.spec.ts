import { describe, expect, it } from 'vitest'
import {
  interpretarData,
  interpretarEscolha,
  interpretarInteiro,
  interpretarSimNao,
  interpretarValor,
  RE_NINGUEM_MAIS,
  RE_PESSOAS,
} from '../src/triagem/interpretar'

const HOJE = '2026-12-02'

describe('interpretarSimNao', () => {
  it.each([
    ['sim', true],
    ['S', true],
    ['Sim, trabalhei', true],
    ['tenho sim', true],
    ['já trabalhei', true],
    ['isso', true],
    ['sou eu', true],
    ['claro!', true],
    ['não', false],
    ['nao', false],
    ['N', false],
    ['Não, nunca trabalhei', false],
    ['nunca', false],
    ['não tenho', false],
    ['ninguém', false],
  ])('%s → %s', (texto, valor) => {
    expect(interpretarSimNao(texto)).toEqual({ tipo: 'ok', valor })
  })

  it.each(['não sei', 'Nao lembro', 'sei lá'])('%s → não sei', (texto) => {
    expect(interpretarSimNao(texto)).toEqual({ tipo: 'naoSei' })
  })

  it.each(['talvez', '1', 'banana', ''])('%s → inválido', (texto) => {
    expect(interpretarSimNao(texto)).toEqual({ tipo: 'invalido' })
  })
})

describe('interpretarSimNao, respostas naturais', () => {
  it.each([
    ['recebo sim', true],
    ['tem laudo', true],
    ['mora sim', true],
    ['tem não', false],
    ['moro sozinha com ele', false],
    ['mais ninguém', false],
    ['só nós', false],
    ['ele faleceu', false],
    ['é separado', false],
    ['mora em outra casa', false],
  ])('%s → %s', (texto, valor) => {
    expect(interpretarSimNao(texto)).toEqual({ tipo: 'ok', valor })
  })

  it.each(['ele tem 7 anos', 'trabalhei 3 anos'])('%s → inválido (número no texto)', (texto) => {
    expect(interpretarSimNao(texto)).toEqual({ tipo: 'invalido' })
  })

  it.each([
    ['minha mãe', true],
    ['a avó', true],
    ['meu tio e minha tia', true],
    ['não, só a avó', true],
    ['nenhum parente', false],
    ['só eu e as crianças', false],
  ])('com contexto de pessoas: %s → %s', (texto, valor) => {
    expect(interpretarSimNao(texto, { nao: RE_NINGUEM_MAIS, sim: RE_PESSOAS })).toEqual({
      tipo: 'ok',
      valor,
    })
  })
})

describe('interpretarEscolha', () => {
  const opcoes = [
    { valor: 'gestante', palavras: /gravida|gestante|gravidez|nao nasceu/ },
    { valor: 'nascido', palavras: /(?<!nao )(nasceu|nascido)/ },
  ] as const

  it.each([
    ['1', 'gestante'],
    ['2', 'nascido'],
    ['opção 2', 'nascido'],
    ['2 - meu filho já nasceu', 'nascido'],
    ['Estou grávida', 'gestante'],
    ['já nasceu', 'nascido'],
  ])('%s → %s', (texto, valor) => {
    expect(interpretarEscolha(texto, opcoes)).toEqual({ tipo: 'ok', valor })
  })

  it.each(['3', '7', 'oi', 'ainda não nasceu e já nasceu'])('%s → inválido', (texto) => {
    expect(interpretarEscolha(texto, opcoes).tipo).toBe('invalido')
  })
})

describe('interpretarData', () => {
  it.each([
    ['15/03/2025', '2025-03-15'],
    ['15/3/25', '2025-03-15'],
    ['5-1-2026', '2026-01-05'],
    ['15.03.2025', '2025-03-15'],
    ['foi dia 15/03/2025', '2025-03-15'],
    ['15 de março de 2025', '2025-03-15'],
    ['15 de marco 2025', '2025-03-15'],
    ['2 fev 2026', '2026-02-02'],
    ['15/03/99', '1999-03-15'],
  ])('%s → %s', (texto, valor) => {
    expect(interpretarData(texto, HOJE)).toEqual({ tipo: 'ok', valor })
  })

  it.each([
    ['março de 2025', '2025-03-01'],
    ['Março/2025', '2025-03-01'],
    ['03/2025', '2025-03-01'],
    ['em dezembro de 2024', '2024-12-01'],
  ])('%s → %s (só mês, vira dia 1)', (texto, valor) => {
    expect(interpretarData(texto, HOJE)).toEqual({ tipo: 'ok', valor, soMes: true })
  })

  it.each(['31/02/2025', '15/13/2025', 'ontem', '2025', 'abc', '0/3/2025'])(
    '%s → inválido',
    (texto) => {
      expect(interpretarData(texto, HOJE)).toEqual({ tipo: 'invalido' })
    },
  )

  it('não sei', () => {
    expect(interpretarData('não sei a data', HOJE)).toEqual({ tipo: 'naoSei' })
  })
})

describe('interpretarValor', () => {
  it.each([
    ['1200', 120_000],
    ['R$ 1.200,00', 120_000],
    ['1.200', 120_000],
    ['r$1200,5', 120_050],
    ['1200.50', 120_050],
    ['uns 1500 reais', 150_000],
    ['2 mil', 200_000],
    ['1,5 mil', 150_000],
    ['nada', 0],
    ['zero', 0],
    ['0', 0],
  ])('%s → %d centavos', (texto, valor) => {
    expect(interpretarValor(texto)).toEqual({ tipo: 'ok', valor })
  })

  it.each(['abc', '1,234', 'muito', '', 'R$'])('%s → inválido', (texto) => {
    expect(interpretarValor(texto)).toEqual({ tipo: 'invalido' })
  })

  it('não sei', () => {
    expect(interpretarValor('Não sei dizer')).toEqual({ tipo: 'naoSei' })
  })
})

describe('interpretarInteiro', () => {
  it.each([
    ['4', 4],
    ['4 meses', 4],
    ['quatro', 4],
    ['Quatro meses', 4],
    ['dez anos', 10],
    ['mais de 10', 10],
    ['nenhum', 0],
    ['não', 0],
    ['menos de um mês', 0],
    ['dois irmãos', 2],
  ])('%s → %d', (texto, valor) => {
    expect(interpretarInteiro(texto, { min: 0, max: 60 })).toEqual({ tipo: 'ok', valor })
  })

  it.each(['abc', '12', 'muitos'])('%s → inválido (máximo 9)', (texto) => {
    expect(interpretarInteiro(texto, { min: 0, max: 9 })).toEqual({ tipo: 'invalido' })
  })

  it('não sei', () => {
    expect(interpretarInteiro('nao sei', { min: 0, max: 9 })).toEqual({ tipo: 'naoSei' })
  })
})
