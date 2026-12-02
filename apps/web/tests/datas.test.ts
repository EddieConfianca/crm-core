import { describe, expect, it } from 'vitest'
import { limitesDoDia } from '../lib/api/datas'

describe('limitesDoDia', () => {
  it('São Paulo (UTC-3): dia local vira 03:00Z a 03:00Z', () => {
    const agora = Date.parse('2026-12-02T01:30:00Z') // 22:30 de 01/12 em SP
    expect(limitesDoDia('America/Sao_Paulo', agora)).toEqual({
      inicio: '2026-12-01T03:00:00.000Z',
      fim: '2026-12-02T03:00:00.000Z',
    })
  })

  it('UTC', () => {
    expect(limitesDoDia('UTC', Date.parse('2026-12-02T12:00:00Z'))).toEqual({
      inicio: '2026-12-02T00:00:00.000Z',
      fim: '2026-12-03T00:00:00.000Z',
    })
  })
})
