import { describe, expect, it } from 'vitest'
import {
  AGENDA_PADRAO,
  descreverHorario,
  horariosLivres,
  janelaDaAgenda,
  paraUtc,
  type ConfigAgenda,
} from '../src/agenda/horarios'

const FUSO = 'America/Manaus' // UTC-4, sem horário de verão

// Terça, 15/12/2026, 10h em Manaus.
const TERCA_10H = new Date('2026-12-15T14:00:00Z')

const h = (iso: string) => new Date(iso).toISOString()

describe('paraUtc', () => {
  it('hora local de Manaus vira UTC (+4 h)', () => {
    expect(paraUtc(FUSO, '2026-12-17', '09:00').toISOString()).toBe('2026-12-17T13:00:00.000Z')
  })

  it('respeita horário de verão de outros fusos', () => {
    expect(paraUtc('America/New_York', '2026-07-01', '09:00').toISOString()).toBe(
      '2026-07-01T13:00:00.000Z',
    )
    expect(paraUtc('America/New_York', '2026-12-01', '09:00').toISOString()).toBe(
      '2026-12-01T14:00:00.000Z',
    )
  })
})

describe('horariosLivres (padrão: seg–sex, 9–12 e 14–17, 30 min, 2 h de antecedência)', () => {
  it('agenda vazia: 3 horários, o primeiro de cada dia, respeitando a antecedência (ter 10h + 2 h → 14h)', () => {
    const r = horariosLivres({ agora: TERCA_10H, fuso: FUSO, ocupados: [], config: AGENDA_PADRAO })
    expect(r).toHaveLength(3)
    expect(r[0]!.inicio).toBe(h('2026-12-15T18:00:00Z')) // ter 14h
    expect(r[1]!.inicio).toBe(h('2026-12-16T13:00:00Z')) // qua 9h
    expect(r[2]!.inicio).toBe(h('2026-12-17T13:00:00Z')) // qui 9h
    expect(r[0]!.fim).toBe(h('2026-12-15T18:30:00Z'))
  })

  it('pula horários ocupados no Google Agenda', () => {
    const r = horariosLivres({
      agora: TERCA_10H,
      fuso: FUSO,
      ocupados: [
        { inicio: h('2026-12-15T18:00:00Z'), fim: h('2026-12-15T21:00:00Z') }, // ter tarde toda
        { inicio: h('2026-12-16T13:15:00Z'), fim: h('2026-12-16T13:45:00Z') }, // qua 9h15–9h45
      ],
      config: AGENDA_PADRAO,
    })
    expect(r.map((x) => x.inicio)).toEqual([
      h('2026-12-16T14:00:00Z'), // qua 10h
      h('2026-12-17T13:00:00Z'), // qui 9h
      h('2026-12-18T13:00:00Z'), // sex 9h
    ])
  })

  it('não oferece sábado nem domingo e para nos dias úteis configurados', () => {
    const sexta18h = new Date('2026-12-18T22:00:00Z')
    const r = horariosLivres({ agora: sexta18h, fuso: FUSO, ocupados: [], config: AGENDA_PADRAO })
    expect(r[0]!.inicio).toBe(h('2026-12-21T13:00:00Z')) // seg 9h
    for (const x of r) expect([0, 6]).not.toContain(new Date(x.inicio).getUTCDay())
  })

  it('com poucos dias livres, completa com outros horários do mesmo dia', () => {
    const config: ConfigAgenda = { ...AGENDA_PADRAO, diasUteis: 1 }
    const r = horariosLivres({ agora: TERCA_10H, fuso: FUSO, ocupados: [], config })
    expect(r.map((x) => x.inicio)).toEqual([
      h('2026-12-15T18:00:00Z'),
      h('2026-12-15T18:30:00Z'),
      h('2026-12-15T19:00:00Z'),
    ])
  })

  it('agenda cheia: lista vazia', () => {
    const r = horariosLivres({
      agora: TERCA_10H,
      fuso: FUSO,
      ocupados: [{ inicio: h('2026-12-15T00:00:00Z'), fim: h('2027-01-15T00:00:00Z') }],
      config: AGENDA_PADRAO,
    })
    expect(r).toEqual([])
  })

  it('configuração inválida é erro', () => {
    expect(() =>
      horariosLivres({
        agora: TERCA_10H,
        fuso: FUSO,
        ocupados: [],
        config: { ...AGENDA_PADRAO, duracaoMin: 0 },
      }),
    ).toThrow(RangeError)
    expect(() =>
      horariosLivres({
        agora: TERCA_10H,
        fuso: FUSO,
        ocupados: [],
        config: { ...AGENDA_PADRAO, faixas: [{ inicio: '12:00', fim: '09:00' }] },
      }),
    ).toThrow(RangeError)
  })
})

describe('janelaDaAgenda', () => {
  it('vai de agora até o fim do último dia útil considerado', () => {
    const j = janelaDaAgenda({ agora: TERCA_10H, fuso: FUSO, config: AGENDA_PADRAO })
    expect(j.inicio).toBe(TERCA_10H.toISOString())
    expect(j.fim).toBe(h('2026-12-22T04:00:00Z')) // seg 21/12 inteira (5º dia útil) em Manaus
  })
})

describe('descreverHorario', () => {
  it('dia da semana, data e hora no fuso da conta', () => {
    expect(descreverHorario('2026-12-17T13:00:00Z', FUSO)).toBe('quinta, 17/12, às 9h')
    expect(descreverHorario('2026-12-15T18:30:00Z', FUSO)).toBe('terça, 15/12, às 14h30')
  })
})
