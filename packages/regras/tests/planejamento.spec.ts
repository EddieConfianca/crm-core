import { describe, expect, it } from 'vitest'
import {
  desfechoPlanejamento,
  IDADE_MAXIMA,
  IDADE_MINIMA,
  IDADE_MINIMA_TRABALHO,
} from '../src/index'

const QUALIFICADO = {
  tipo: 'desfecho',
  desfecho: 'marcar_reuniao',
  motivo: 'planejamento_previdenciario',
  tags: [],
  retornoEmDias: 0,
} as const

describe('planejamento previdenciário (roteiro de 16/12)', () => {
  it('P1: pergunta a idade primeiro', () => {
    expect(desfechoPlanejamento({})).toEqual({ tipo: 'pergunta', campo: 'idade' })
  })

  it('P2: depois o tempo de contribuição estimado', () => {
    expect(desfechoPlanejamento({ idade: 54 })).toEqual({
      tipo: 'pergunta',
      campo: 'tempoContribuicao',
    })
  })

  it('P3: depois se já foi servidor público', () => {
    expect(desfechoPlanejamento({ idade: 54, tempoContribuicao: 28 })).toEqual({
      tipo: 'pergunta',
      campo: 'servidorPublico',
    })
  })

  it('com as três respostas: sempre qualificado, contato da equipe no mesmo dia', () => {
    expect(
      desfechoPlanejamento({ idade: 54, tempoContribuicao: 28, servidorPublico: false }),
    ).toEqual(QUALIFICADO)
  })

  it('não descarta ninguém: longe de aposentar também é qualificado', () => {
    expect(
      desfechoPlanejamento({ idade: 25, tempoContribuicao: 2, servidorPublico: 'nao_sabe' }),
    ).toEqual(QUALIFICADO)
  })

  it('"não sei" no tempo de contribuição não trava a triagem', () => {
    expect(
      desfechoPlanejamento({ idade: 58, tempoContribuicao: 'nao_sabe', servidorPublico: true }),
    ).toEqual(QUALIFICADO)
  })

  it('idade fora da faixa é erro de quem chamou (o diálogo pergunta de novo antes)', () => {
    expect(() => desfechoPlanejamento({ idade: IDADE_MINIMA - 1 })).toThrow(RangeError)
    expect(() => desfechoPlanejamento({ idade: IDADE_MAXIMA + 1 })).toThrow(RangeError)
    expect(() => desfechoPlanejamento({ idade: 40.5 })).toThrow(RangeError)
  })

  it('tempo de contribuição maior que a idade menos a idade mínima de trabalho é erro', () => {
    const idade = 30
    expect(() =>
      desfechoPlanejamento({ idade, tempoContribuicao: idade - IDADE_MINIMA_TRABALHO + 1 }),
    ).toThrow(RangeError)
    expect(
      desfechoPlanejamento({ idade, tempoContribuicao: idade - IDADE_MINIMA_TRABALHO }),
    ).toEqual({ tipo: 'pergunta', campo: 'servidorPublico' })
    expect(() => desfechoPlanejamento({ idade, tempoContribuicao: -1 })).toThrow(RangeError)
  })
})
