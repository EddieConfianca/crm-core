import { describe, expect, it } from 'vitest'
import { desfechoBpc, tamanhoGrupoFamiliar, type RespostasBpc } from '../src/index'

// Dado de teste, em centavos. Em produção o salário mínimo vem da configuração.
const PARAMS = { salarioMinimo: 162_100 } // limite R$ 405,25 por pessoa

/** Criança + pai + mãe + 1 irmão = 4 pessoas. */
const FAMILIA_4 = ['pai_mae', 'pai_mae', 'irmao_solteiro'] as const

const completo = (r: Partial<RespostasBpc> = {}): RespostasBpc => ({
  familia: [...FAMILIA_4],
  rendaFamiliar: 120_000,
  recebeBolsaFamilia: false,
  temLaudo: true,
  ...r,
})

const b = (r: RespostasBpc) => desfechoBpc(r, PARAMS)

describe('tamanhoGrupoFamiliar — art. 20, § 1º, Lei 8.742 (ponto 12)', () => {
  it('criança sozinha conta 1', () => {
    expect(tamanhoGrupoFamiliar([])).toBe(1)
  })

  it('conta a criança e cada membro do grupo familiar', () => {
    expect(
      tamanhoGrupoFamiliar([
        'pai_mae',
        'pai_mae',
        'irmao_solteiro',
        'irmao_solteiro',
        'filho_solteiro',
        'enteado_solteiro',
        'menor_tutelado',
        'conjuge',
      ]),
    ).toBe(9)
  })

  it('quem não é do grupo familiar (avó, tio, irmão casado) não conta', () => {
    expect(tamanhoGrupoFamiliar(['pai_mae', 'outro', 'outro'])).toBe(2)
  })

  it('padrasto/madrasta conta na ausência de um dos pais', () => {
    expect(tamanhoGrupoFamiliar(['pai_mae', 'padrasto_madrasta'])).toBe(3)
    expect(tamanhoGrupoFamiliar(['padrasto_madrasta'])).toBe(2)
  })

  it('pai, mãe e padrasto: só 2 contam como pais', () => {
    expect(tamanhoGrupoFamiliar(['pai_mae', 'pai_mae', 'padrasto_madrasta'])).toBe(3)
  })

  it('dois padrastos/madrastas e nenhum pai: contam 2', () => {
    expect(tamanhoGrupoFamiliar(['padrasto_madrasta', 'padrasto_madrasta'])).toBe(3)
  })
})

describe('desfechoBpc — ordem das perguntas', () => {
  it('B1: pergunta guiada pela família', () => {
    expect(b({})).toEqual({ tipo: 'pergunta', campo: 'familia' })
  })

  it('B2: pergunta a renda familiar', () => {
    expect(b({ familia: [...FAMILIA_4] })).toEqual({ tipo: 'pergunta', campo: 'rendaFamiliar' })
  })

  it('B3: pergunta Bolsa Família antes do desfecho de renda, mesmo acima do limite', () => {
    expect(b({ familia: [], rendaFamiliar: 999_999 })).toEqual({
      tipo: 'pergunta',
      campo: 'recebeBolsaFamilia',
    })
  })

  it('B4: pergunta o laudo quando a renda está dentro do limite', () => {
    expect(
      b({ familia: [...FAMILIA_4], rendaFamiliar: 120_000, recebeBolsaFamilia: true }),
    ).toEqual({ tipo: 'pergunta', campo: 'temLaudo' })
  })
})

describe('desfechoBpc — B2 renda por pessoa', () => {
  it('acima do limite: desqualificado, sem perguntar B4', () => {
    expect(b({ familia: ['pai_mae'], rendaFamiliar: 100_000, recebeBolsaFamilia: false })).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
      tags: [],
    })
  })

  it('exatamente no limite: segue', () => {
    expect(b(completo({ rendaFamiliar: 162_100 }))).toMatchObject({ desfecho: 'marcar_reuniao' })
  })

  it('um centavo acima do limite: desqualificado', () => {
    expect(b(completo({ rendaFamiliar: 162_101 }))).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
    })
  })

  it('R$ 405,10 por pessoa: segue (ponto 13, 1/4 exato = R$ 405,25)', () => {
    expect(b(completo({ familia: [], rendaFamiliar: 40_510 }))).toMatchObject({
      desfecho: 'marcar_reuniao',
    })
  })

  it('salário mínimo diferente muda o limite (vem por parâmetro)', () => {
    const r = completo({ familia: [], rendaFamiliar: 40_000 })
    expect(desfechoBpc(r, { salarioMinimo: 162_100 })).toMatchObject({ desfecho: 'marcar_reuniao' })
    expect(desfechoBpc(r, { salarioMinimo: 151_800 })).toMatchObject({ desfecho: 'desqualificado' })
  })

  it('renda zero: segue', () => {
    expect(b(completo({ rendaFamiliar: 0 }))).toMatchObject({ desfecho: 'marcar_reuniao' })
  })

  it('membros fora do grupo familiar não diluem a renda (ponto 12)', () => {
    // Criança + mãe = 2 pessoas → R$ 500 por pessoa; a avó ("outro") não entra na divisão.
    expect(b(completo({ familia: ['pai_mae', 'outro'], rendaFamiliar: 100_000 }))).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
    })
  })

  it('renda inválida lança RangeError', () => {
    expect(() => b(completo({ rendaFamiliar: -1 }))).toThrow(RangeError)
  })
})

describe('desfechoBpc — B2a: não sabe a renda', () => {
  it('B2 = não sabe: pergunta a renda por partes', () => {
    expect(b({ familia: [...FAMILIA_4], rendaFamiliar: 'nao_sabe' })).toEqual({
      tipo: 'pergunta',
      campo: 'rendaPorPartes',
    })
  })

  it('estimou por partes: soma as parcelas e volta ao cálculo de B2', () => {
    const r = completo({
      rendaFamiliar: 'nao_sabe',
      rendaPorPartes: {
        tipo: 'estimada',
        parcelas: [
          { origem: 'trabalho', valor: 80_000 },
          { origem: 'pensao', valor: 40_000 },
        ],
      },
    })
    expect(b(r)).toMatchObject({ desfecho: 'marcar_reuniao' })
  })

  it('estimou por partes acima do limite: desqualificado', () => {
    const r = completo({
      rendaFamiliar: 'nao_sabe',
      rendaPorPartes: {
        tipo: 'estimada',
        parcelas: [
          { origem: 'trabalho', valor: 162_100 },
          { origem: 'beneficio', valor: 1 },
        ],
      },
    })
    expect(b(r)).toMatchObject({ desfecho: 'desqualificado', motivo: 'renda_acima_do_limite' })
  })

  it('estimou sem nenhuma parcela: renda zero', () => {
    const r = completo({
      rendaFamiliar: 'nao_sabe',
      rendaPorPartes: { tipo: 'estimada', parcelas: [] },
    })
    expect(b(r)).toMatchObject({ desfecho: 'marcar_reuniao' })
  })

  it('pergunta B3 antes de encaminhar renda desconhecida', () => {
    expect(
      b({
        familia: [...FAMILIA_4],
        rendaFamiliar: 'nao_sabe',
        rendaPorPartes: { tipo: 'nao_estimou' },
      }),
    ).toEqual({ tipo: 'pergunta', campo: 'recebeBolsaFamilia' })
  })

  it('não estimou: humano com tag renda_desconhecida', () => {
    const r = completo({ rendaFamiliar: 'nao_sabe', rendaPorPartes: { tipo: 'nao_estimou' } })
    expect(b(r)).toEqual({
      tipo: 'desfecho',
      desfecho: 'encaminhar_humano',
      motivo: 'renda_desconhecida',
      tags: ['renda_desconhecida'],
    })
  })

  it('não estimou e recebe Bolsa Família: as duas tags', () => {
    const r = completo({
      rendaFamiliar: 'nao_sabe',
      rendaPorPartes: { tipo: 'nao_estimou' },
      recebeBolsaFamilia: true,
    })
    expect(b(r)).toMatchObject({
      desfecho: 'encaminhar_humano',
      tags: ['bpc_bolsa_familia', 'renda_desconhecida'],
    })
  })

  it('parcela inválida lança RangeError', () => {
    const r = completo({
      rendaFamiliar: 'nao_sabe',
      rendaPorPartes: { tipo: 'estimada', parcelas: [{ origem: 'trabalho', valor: -5 }] },
    })
    expect(() => b(r)).toThrow(RangeError)
  })
})

describe('desfechoBpc — B3 Bolsa Família (ponto 11)', () => {
  it('Bolsa Família = sim: entra na renda informada e sai a tag bpc_bolsa_familia', () => {
    expect(b(completo({ recebeBolsaFamilia: true }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'renda_dentro_do_limite_com_laudo',
      tags: ['bpc_bolsa_familia'],
    })
  })

  it('Bolsa Família = sim e renda acima do limite: desqualificado com a tag', () => {
    expect(b({ familia: ['pai_mae'], rendaFamiliar: 100_000, recebeBolsaFamilia: true })).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
      tags: ['bpc_bolsa_familia'],
    })
  })

  it('Bolsa Família = não: sem tag', () => {
    expect(b(completo({ recebeBolsaFamilia: false }))).toMatchObject({ tags: [] })
  })
})

describe('desfechoBpc — B4 laudo', () => {
  it('B4 = sim: marcar reunião', () => {
    expect(b(completo({ temLaudo: true }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'renda_dentro_do_limite_com_laudo',
      tags: [],
    })
  })

  it('B4 = não: desqualificado com retorno em 60 dias (ponto 14)', () => {
    expect(b(completo({ temLaudo: false }))).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'sem_laudo',
      tags: [],
      retornoEmDias: 60,
    })
  })
})
