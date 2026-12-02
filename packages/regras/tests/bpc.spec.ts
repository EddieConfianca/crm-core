import { describe, expect, it } from 'vitest'
import { desfechoBpc, type RespostasBpc } from '../src/index'

// Dado de teste, em centavos. Em produção o salário mínimo vem da configuração.
const PARAMS = { salarioMinimo: 162_100 } // limite R$ 405,25 por pessoa

const completo = (r: Partial<RespostasBpc> = {}): RespostasBpc => ({
  pessoas: 4,
  rendaFamiliar: 120_000,
  recebeBolsaFamilia: false,
  temLaudo: true,
  ...r,
})

describe('desfechoBpc — ordem das perguntas', () => {
  it('B1: pergunta quantas pessoas moram na casa', () => {
    expect(desfechoBpc({}, PARAMS)).toEqual({ tipo: 'pergunta', campo: 'pessoas' })
  })

  it('B2: pergunta a renda familiar', () => {
    expect(desfechoBpc({ pessoas: 4 }, PARAMS)).toEqual({
      tipo: 'pergunta',
      campo: 'rendaFamiliar',
    })
  })

  it('B3: pergunta Bolsa Família quando a renda está dentro do limite', () => {
    expect(desfechoBpc({ pessoas: 4, rendaFamiliar: 120_000 }, PARAMS)).toEqual({
      tipo: 'pergunta',
      campo: 'recebeBolsaFamilia',
    })
  })

  it('B4: pergunta o laudo depois do Bolsa Família', () => {
    expect(
      desfechoBpc({ pessoas: 4, rendaFamiliar: 120_000, recebeBolsaFamilia: true }, PARAMS),
    ).toEqual({ tipo: 'pergunta', campo: 'temLaudo' })
  })
})

describe('desfechoBpc — B2 renda por pessoa', () => {
  it('acima do limite: desqualificado, sem perguntar B3 e B4', () => {
    expect(desfechoBpc({ pessoas: 2, rendaFamiliar: 100_000 }, PARAMS)).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
    })
  })

  it('exatamente no limite: segue', () => {
    expect(desfechoBpc(completo({ pessoas: 4, rendaFamiliar: 162_100 }), PARAMS)).toMatchObject({
      desfecho: 'marcar_reuniao',
    })
  })

  it('um centavo acima do limite: desqualificado', () => {
    expect(desfechoBpc(completo({ pessoas: 4, rendaFamiliar: 162_101 }), PARAMS)).toMatchObject({
      desfecho: 'desqualificado',
      motivo: 'renda_acima_do_limite',
    })
  })

  it('R$ 405,10 por pessoa: segue (limite 1/4 exato = R$ 405,25)', () => {
    // TODO(ponto 13): o roteiro fala em R$ 405 redondo; decisão do PO é 1/4 exato.
    expect(desfechoBpc(completo({ pessoas: 1, rendaFamiliar: 40_510 }), PARAMS)).toMatchObject({
      desfecho: 'marcar_reuniao',
    })
  })

  it('salário mínimo diferente muda o limite (vem por parâmetro)', () => {
    const r = completo({ pessoas: 1, rendaFamiliar: 40_000 })
    expect(desfechoBpc(r, { salarioMinimo: 162_100 })).toMatchObject({ desfecho: 'marcar_reuniao' })
    expect(desfechoBpc(r, { salarioMinimo: 151_800 })).toMatchObject({ desfecho: 'desqualificado' })
  })

  it('renda zero: segue', () => {
    expect(desfechoBpc(completo({ rendaFamiliar: 0 }), PARAMS)).toMatchObject({
      desfecho: 'marcar_reuniao',
    })
  })

  it('pessoas inválido (0) lança RangeError', () => {
    expect(() => desfechoBpc(completo({ pessoas: 0 }), PARAMS)).toThrow(RangeError)
  })

  it('renda acima por causa do Bolsa Família ainda desqualifica (roteiro atual)', () => {
    // TODO(ponto 11): sugestão é perguntar a renda sem o Bolsa Família e o valor dele em separado;
    // se só passar do limite por causa dele, marcar reunião (tese judicial contra o Decreto 12.534/2025).
    expect(desfechoBpc(completo({ pessoas: 2, rendaFamiliar: 100_000 }), PARAMS)).toMatchObject({
      desfecho: 'desqualificado',
    })
  })

  it.todo('ponto 11: renda acima só por causa do Bolsa Família marca reunião')
  it.todo('ponto 12: B1 conta só a família do art. 4º do Decreto 6.214 (pergunta guiada)')
  it.todo('ponto 13: advogado confirma limite 1/4 exato do salário mínimo')
})

describe('desfechoBpc — B3 e B4', () => {
  it.each([true, false])('Bolsa Família = %j não muda o desfecho', (recebeBolsaFamilia) => {
    expect(desfechoBpc(completo({ recebeBolsaFamilia }), PARAMS)).toMatchObject({
      desfecho: 'marcar_reuniao',
    })
  })

  it('B4 = sim: marcar reunião', () => {
    expect(desfechoBpc(completo({ temLaudo: true }), PARAMS)).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'renda_dentro_do_limite_com_laudo',
    })
  })

  it('B4 = não: desqualificado', () => {
    // TODO(ponto 14): sugestão é orientar a buscar avaliação e agendar retorno em 60 dias.
    expect(desfechoBpc(completo({ temLaudo: false }), PARAMS)).toEqual({
      tipo: 'desfecho',
      desfecho: 'desqualificado',
      motivo: 'sem_laudo',
    })
  })

  it.todo('ponto 14: sem laudo encerra com orientação e retorno agendado em 60 dias')
})
