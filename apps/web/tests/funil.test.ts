import { describe, expect, it } from 'vitest'
import { agruparEtapas, intensidadeDaEtapa, textoDoMotivo } from '@/lib/funil'

const FUNIL = [
  { id: 'e7', nome: 'Desqualificado', tipo: 'perdida', ordem: 7 },
  { id: 'e1', nome: 'Triagem pelo bot', tipo: 'aberta', ordem: 1 },
  { id: 'e6', nome: 'Contrato assinado', tipo: 'ganha', ordem: 6 },
  { id: 'e3', nome: 'Qualificado', tipo: 'aberta', ordem: 3 },
  { id: 'e8', nome: 'Não fechou', tipo: 'perdida', ordem: 8 },
  { id: 'e2', nome: 'Com a equipe', tipo: 'aberta', ordem: 2 },
] as const

describe('agruparEtapas', () => {
  it('separa abertas (em ordem), a etapa de ganho e as de perda', () => {
    const g = agruparEtapas(FUNIL)
    expect(g.abertas.map((e) => e.nome)).toEqual([
      'Triagem pelo bot',
      'Com a equipe',
      'Qualificado',
    ])
    expect(g.ganha?.nome).toBe('Contrato assinado')
    expect(g.perdidas.map((e) => e.nome)).toEqual(['Desqualificado', 'Não fechou'])
  })

  it('funil sem etapa de ganho nem de perda', () => {
    const g = agruparEtapas([{ id: 'a', nome: 'Novo', tipo: 'aberta', ordem: 1 }])
    expect(g.ganha).toBeNull()
    expect(g.perdidas).toEqual([])
  })

  it('não altera a lista recebida', () => {
    const lista = [...FUNIL]
    agruparEtapas(lista)
    expect(lista[0]?.id).toBe('e7')
  })
})

describe('intensidadeDaEtapa', () => {
  it('vai de 0.3 na primeira a 1 na última', () => {
    expect(intensidadeDaEtapa(0, 5)).toBe(0.3)
    expect(intensidadeDaEtapa(4, 5)).toBe(1)
    expect(intensidadeDaEtapa(2, 5)).toBe(0.65)
  })

  it('etapa única fica cheia; índice fora da faixa é limitado', () => {
    expect(intensidadeDaEtapa(0, 1)).toBe(1)
    expect(intensidadeDaEtapa(9, 3)).toBe(1)
    expect(intensidadeDaEtapa(-1, 3)).toBe(0.3)
  })
})

describe('textoDoMotivo', () => {
  it('só o motivo quando não há observação', () => {
    expect(textoDoMotivo('Não respondeu')).toBe('Não respondeu')
    expect(textoDoMotivo('Não respondeu', '   ')).toBe('Não respondeu')
  })

  it('junta motivo e observação, limpando espaços', () => {
    expect(textoDoMotivo('Outro', '  mora fora\n do estado ')).toBe('Outro: mora fora do estado')
  })
})
