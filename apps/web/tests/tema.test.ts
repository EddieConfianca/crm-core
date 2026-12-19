import { describe, expect, it } from 'vitest'
import { contraste, CORES_PRONTAS, COR_PADRAO, misturar, tema, variaveisDoTema } from '@/lib/tema'

// Kit de Marca: tons e contraste calculados a partir da cor da conta (funções puras).
describe('tema da conta', () => {
  it('sem cor ou cor inválida usa a padrão', () => {
    expect(tema(null).marca).toBe(COR_PADRAO)
    expect(tema('azul').marca).toBe(COR_PADRAO)
    expect(tema('#2563EB').marca).toBe('#2563eb')
  })

  it('mistura cores', () => {
    expect(misturar('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(misturar('#7c3aed', '#ffffff', 0)).toBe('#7c3aed')
  })

  it('contraste segue a WCAG', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contraste('#777777', '#777777')).toBe(1)
  })

  it('todas as cores prontas e cores claras mantêm texto legível (4,5:1)', () => {
    const cores = [...CORES_PRONTAS.map(([, c]) => c), '#facc15', '#a3e635', '#ffffff', '#000000']
    for (const c of cores) {
      const t = tema(c)
      expect(contraste(t.sobreMarca, t.escura), `${c} botão`).toBeGreaterThanOrEqual(4.5)
      expect(contraste(t.tinta, t.suave), `${c} selo`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('cor clara ganha texto escuro no botão', () => {
    expect(tema('#facc15').sobreMarca).toBe('#121216')
    expect(tema('#7c3aed').sobreMarca).toBe('#ffffff')
  })

  it('gera as variáveis CSS da interface', () => {
    const v = variaveisDoTema(tema('#047857'))
    expect(v['--primary']).toBe('#047857')
    expect(v['--marca-shadow']).toMatch(/^0 6px 16px rgb\(4 120 87 \/ 0\.28\)$/)
    expect(Object.values(v).every((x) => !/[;{}<>]/.test(x))).toBe(true)
  })
})
