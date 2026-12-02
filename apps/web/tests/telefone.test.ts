import { describe, expect, it } from 'vitest'
import { candidatos, formatarTelefone, normalizarTelefone } from '../lib/api/telefone'

describe('normalizarTelefone', () => {
  it.each([
    // [entrada, ddd separado, esperado]
    ['(11) 98765-4321', undefined, { ddd: '11', telefone: '987654321' }],
    ['11987654321', undefined, { ddd: '11', telefone: '987654321' }],
    ['987654321', '11', { ddd: '11', telefone: '987654321' }],
    ['3333-4444', '(11)', { ddd: '11', telefone: '33334444' }],
    ['1133334444', undefined, { ddd: '11', telefone: '33334444' }],
    // Formato do WhatsApp: 55 + DDD + número, com e sem o 9º dígito.
    ['5596991234567', undefined, { ddd: '96', telefone: '991234567' }],
    ['+55 (96) 99123-4567', undefined, { ddd: '96', telefone: '991234567' }],
    ['559691234567', undefined, { ddd: '96', telefone: '91234567' }],
    ['551133334444', undefined, { ddd: '11', telefone: '33334444' }],
    // DDD 55 (RS) sem prefixo de país não é confundido com o código do Brasil.
    ['55991234567', undefined, { ddd: '55', telefone: '991234567' }],
  ])('%s (ddd %s)', (entrada, ddd, esperado) => {
    expect(normalizarTelefone(entrada, ddd)).toEqual({ ...esperado, valido: true })
  })

  it('sem DDD: inválido com motivo', () => {
    expect(normalizarTelefone('98765-4321')).toEqual({
      ddd: null,
      telefone: '987654321',
      valido: false,
      motivo: 'DDD obrigatório',
    })
  })

  it.each(['123', '', 'abc', '(00) 98765-4321', '11 1234', '119876543210000'])(
    '%s é inválido',
    (entrada) => {
      expect(normalizarTelefone(entrada).valido).toBe(false)
    },
  )

  it('celular de 9 dígitos precisa começar com 9', () => {
    expect(normalizarTelefone('11887654321').valido).toBe(false)
  })

  it('fallback: número longo sem prefixo 55 usa os últimos 9 dígitos, sem DDD', () => {
    expect(normalizarTelefone('0800987654321')).toMatchObject({
      ddd: null,
      telefone: '987654321',
      valido: false,
    })
  })
})

describe('candidatos (9º dígito)', () => {
  it('celular com 9: com e sem o 9', () => {
    expect(candidatos('991234567')).toEqual(['991234567', '91234567'])
  })
  it('celular antigo sem 9: com e sem o 9', () => {
    expect(candidatos('91234567')).toEqual(['91234567', '991234567'])
    expect(candidatos('81234567')).toEqual(['81234567', '981234567'])
  })
  it('fixo: só ele mesmo', () => {
    expect(candidatos('33334444')).toEqual(['33334444'])
  })
})

describe('formatarTelefone', () => {
  it('formata celular e fixo', () => {
    expect(formatarTelefone('11', '987654321')).toBe('(11) 98765-4321')
    expect(formatarTelefone('11', '33334444')).toBe('(11) 3333-4444')
    expect(formatarTelefone(null, '987654321')).toBe('98765-4321')
  })
})
