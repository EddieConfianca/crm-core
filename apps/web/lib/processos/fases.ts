// Fases do processo judicial a partir das movimentações (nomes da Tabela Processual Unificada do
// CNJ). Puro. A linha é a mesma para todo processo; a fase atual é a mais avançada reconhecida.

export type Fase =
  'ajuizado' | 'citacao' | 'pericia' | 'sentenca' | 'transito' | 'pagamento' | 'arquivado'

export const FASES: { id: Fase; nome: string }[] = [
  { id: 'ajuizado', nome: 'Ação na Justiça' },
  { id: 'citacao', nome: 'Citação' },
  { id: 'pericia', nome: 'Perícia' },
  { id: 'sentenca', nome: 'Sentença' },
  { id: 'transito', nome: 'Trânsito em julgado' },
  { id: 'pagamento', nome: 'Pagamento' },
  { id: 'arquivado', nome: 'Arquivado' },
]

// Ordem importa: a primeira regra que casar define a fase do movimento.
const REGRAS: [Fase, RegExp][] = [
  ['arquivado', /arquivad|baixa definitiva/i],
  ['pagamento', /requisi[çc][ãa]o de pequeno valor|\brpv\b|precat[óo]rio|alvar[áa]|pagamento|levantamento/i],
  ['transito', /tr[âa]nsit(o|ado) em julgado/i],
  ['sentenca', /senten[çc]a|julgad[oa]|proced[êe]ncia|improced[êe]ncia|resolu[çc][ãa]o do m[ée]rito|homologa[çc][ãa]o de acordo/i],
  ['pericia', /per[íi]cia|laudo|perito/i],
  ['citacao', /cita[çc][ãa]o|citad[oa]|contesta[çc][ãa]o/i],
  ['ajuizado', /distribu[íi]d|distribui[çc][ãa]o|autuad|recebid[oa]s? os autos|peti[çc][ãa]o inicial/i],
] // prettier-ignore

/** Fase de uma movimentação pelo nome (e complemento), ou `null`. */
export function faseDoMovimento(nome: string, complemento?: string | null): Fase | null {
  const t = `${nome} ${complemento ?? ''}`
  return REGRAS.find(([, re]) => re.test(t))?.[0] ?? null
}

export interface LinhaDeFases {
  atual: Fase | null
  fases: { id: Fase; nome: string; estado: 'feita' | 'atual' | 'futura'; data: string | null }[]
}

/**
 * Linha de fases para a tela. `data` é a primeira movimentação de cada fase (AAAA-MM-DD).
 * "Arquivado" só aparece quando aconteceu; "Pagamento" e "Perícia" ficam como futuras se não
 * houve (nem todo processo tem perícia).
 */
export function linhaDeFases(
  movimentos: { dataHora: string; nome: string; complemento?: string | null }[],
): LinhaDeFases {
  const primeira = new Map<Fase, string>()
  let atualIdx = -1
  for (const m of [...movimentos].sort((a, b) => a.dataHora.localeCompare(b.dataHora))) {
    const f = faseDoMovimento(m.nome, m.complemento)
    if (!f) continue
    if (!primeira.has(f)) primeira.set(f, m.dataHora.slice(0, 10))
    atualIdx = Math.max(
      atualIdx,
      FASES.findIndex((x) => x.id === f),
    )
  }
  const atual = atualIdx >= 0 ? FASES[atualIdx]!.id : null
  const fases = FASES.filter((x) => x.id !== 'arquivado' || primeira.has('arquivado')).map((x) => {
    const i = FASES.findIndex((y) => y.id === x.id)
    return {
      ...x,
      estado: (i < atualIdx ? 'feita' : i === atualIdx ? 'atual' : 'futura') as
        'feita' | 'atual' | 'futura',
      data: primeira.get(x.id) ?? null,
    }
  })
  return { atual, fases }
}
