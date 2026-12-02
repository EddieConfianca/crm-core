import { describe, expect, it } from 'vitest'
import { VERSAO_REGRAS } from '../src/index'

describe('@crmcore/regras', () => {
  it('expõe a versão das regras', () => {
    expect(VERSAO_REGRAS).toMatch(/^\d+\.\d+\.\d+$/)
  })
})
