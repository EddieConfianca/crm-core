import { describe, expect, it } from 'vitest'
import { desfechoPlanejamento } from '../src/index'

describe('planejamento previdenciário (decisão do dono, 15/12)', () => {
  it('é sempre qualificado, sem perguntas, com contato da equipe no mesmo dia', () => {
    expect(desfechoPlanejamento()).toEqual({
      tipo: 'desfecho',
      desfecho: 'marcar_reuniao',
      motivo: 'planejamento_previdenciario',
      tags: [],
      retornoEmDias: 0,
    })
  })
})
