import { describe, expect, it } from 'vitest'
import { periodoDeGraca } from '../src/index'

const SEM_EXTRAS = { recebeuSeguroDesemprego: false, anosCarteira: 0 }
const COM_SEGURO = { recebeuSeguroDesemprego: true, anosCarteira: 0 }
const COM_10_ANOS = { recebeuSeguroDesemprego: false, anosCarteira: 10 }
const COM_AMBOS = { recebeuSeguroDesemprego: true, anosCarteira: 10 }

describe('periodoDeGraca — faixas do roteiro (Lei 8.213, art. 15)', () => {
  it('12 meses sem seguro-desemprego e com menos de 10 anos de carteira', () => {
    const r = periodoDeGraca('2024-03-10', '2025-03-10', SEM_EXTRAS)
    expect(r.meses).toBe(12)
    expect(r.fimDoPrazo).toBe('2025-03')
    expect(r.dataPerda).toBe('2025-05-16')
    expect(r.mantemQualidade).toBe(true)
  })

  it('24 meses com seguro-desemprego', () => {
    const r = periodoDeGraca('2024-03-10', '2026-03-10', COM_SEGURO)
    expect(r.meses).toBe(24)
    expect(r.fimDoPrazo).toBe('2026-03')
    expect(r.dataPerda).toBe('2026-05-16')
    expect(r.mantemQualidade).toBe(true)
  })

  it('24 meses com 10 anos ou mais de carteira, sem seguro-desemprego', () => {
    const r = periodoDeGraca('2024-03-10', '2026-03-10', COM_10_ANOS)
    expect(r.meses).toBe(24)
    expect(r.dataPerda).toBe('2026-05-16')
    expect(r.mantemQualidade).toBe(true)
  })

  it('36 meses com seguro-desemprego e 10 anos ou mais de carteira', () => {
    const r = periodoDeGraca('2024-03-10', '2027-03-10', COM_AMBOS)
    expect(r.meses).toBe(36)
    expect(r.fimDoPrazo).toBe('2027-03')
    expect(r.dataPerda).toBe('2027-05-16')
    expect(r.mantemQualidade).toBe(true)
  })

  it('9 anos de carteira não acrescenta prazo', () => {
    expect(
      periodoDeGraca('2024-03-10', '2025-03-10', { ...SEM_EXTRAS, anosCarteira: 9 }).meses,
    ).toBe(12)
  })

  it('9,9 anos de carteira não acrescenta prazo (precisa de 10 completos)', () => {
    expect(
      periodoDeGraca('2024-03-10', '2025-03-10', { ...SEM_EXTRAS, anosCarteira: 9.9 }).meses,
    ).toBe(12)
  })

  it('mais de 10 anos de carteira conta como 10', () => {
    expect(
      periodoDeGraca('2024-03-10', '2025-03-10', { ...SEM_EXTRAS, anosCarteira: 25 }).meses,
    ).toBe(24)
  })
})

describe('periodoDeGraca — perda no 16º dia do 2º mês após o fim do prazo (ponto 8)', () => {
  it('12 meses: fato gerador no dia 15 ainda mantém a qualidade', () => {
    expect(periodoDeGraca('2024-03-10', '2025-05-15', SEM_EXTRAS).mantemQualidade).toBe(true)
  })

  it('12 meses: fato gerador no dia 16 já perdeu a qualidade', () => {
    expect(periodoDeGraca('2024-03-10', '2025-05-16', SEM_EXTRAS).mantemQualidade).toBe(false)
  })

  it('24 meses: dia 15 mantém, dia 16 perde', () => {
    expect(periodoDeGraca('2024-03-10', '2026-05-15', COM_SEGURO).mantemQualidade).toBe(true)
    expect(periodoDeGraca('2024-03-10', '2026-05-16', COM_SEGURO).mantemQualidade).toBe(false)
  })

  it('36 meses: dia 15 mantém, dia 16 perde', () => {
    expect(periodoDeGraca('2024-03-10', '2027-05-15', COM_AMBOS).mantemQualidade).toBe(true)
    expect(periodoDeGraca('2024-03-10', '2027-05-16', COM_AMBOS).mantemQualidade).toBe(false)
  })

  it('fato gerador 13 meses após a demissão ainda está no período de graça de 12 meses', () => {
    expect(periodoDeGraca('2024-03-10', '2025-04-20', SEM_EXTRAS).mantemQualidade).toBe(true)
  })

  it('o dia da demissão não muda a data de perda: só o mês conta', () => {
    expect(periodoDeGraca('2024-03-01', '2025-03-01', SEM_EXTRAS).dataPerda).toBe('2025-05-16')
    expect(periodoDeGraca('2024-03-31', '2025-03-31', SEM_EXTRAS).dataPerda).toBe('2025-05-16')
  })
})

describe('periodoDeGraca — calendário', () => {
  it('virada de ano: demissão em novembro perde em janeiro do ano seguinte ao fim do prazo', () => {
    const r = periodoDeGraca('2024-11-20', '2025-11-20', SEM_EXTRAS)
    expect(r.fimDoPrazo).toBe('2025-11')
    expect(r.dataPerda).toBe('2026-01-16')
  })

  it('virada de ano: demissão em 31 de dezembro', () => {
    const r = periodoDeGraca('2024-12-31', '2025-12-31', SEM_EXTRAS)
    expect(r.fimDoPrazo).toBe('2025-12')
    expect(r.dataPerda).toBe('2026-02-16')
  })

  it('demissão em 31 de janeiro: fim do prazo em janeiro, perda em 16 de março', () => {
    const r = periodoDeGraca('2024-01-31', '2025-01-31', SEM_EXTRAS)
    expect(r.fimDoPrazo).toBe('2025-01')
    expect(r.dataPerda).toBe('2025-03-16')
  })

  it('demissão em 29 de fevereiro de ano bissexto', () => {
    const r = periodoDeGraca('2024-02-29', '2025-02-28', SEM_EXTRAS)
    expect(r.fimDoPrazo).toBe('2025-02')
    expect(r.dataPerda).toBe('2025-04-16')
    expect(r.mantemQualidade).toBe(true)
  })
})

describe('periodoDeGraca — fato gerador antes ou no dia da demissão', () => {
  it('fato gerador antes da demissão: estava empregada, mantém a qualidade', () => {
    expect(periodoDeGraca('2024-03-10', '2024-01-05', SEM_EXTRAS).mantemQualidade).toBe(true)
  })

  it('fato gerador no dia da demissão mantém a qualidade', () => {
    expect(periodoDeGraca('2024-03-10', '2024-03-10', SEM_EXTRAS).mantemQualidade).toBe(true)
  })
})

describe('periodoDeGraca — entradas inválidas', () => {
  it.each(['2024-02-30', '2025-02-29', '2024-13-01', '2024-00-10', '10/03/2024', '2024-3-10', ''])(
    'rejeita data %j',
    (data) => {
      expect(() => periodoDeGraca(data, '2025-03-10', SEM_EXTRAS)).toThrow(RangeError)
      expect(() => periodoDeGraca('2024-03-10', data, SEM_EXTRAS)).toThrow(RangeError)
    },
  )

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])('rejeita anosCarteira %j', (anos) => {
    expect(() =>
      periodoDeGraca('2024-03-10', '2025-03-10', { ...SEM_EXTRAS, anosCarteira: anos }),
    ).toThrow(RangeError)
  })
})
