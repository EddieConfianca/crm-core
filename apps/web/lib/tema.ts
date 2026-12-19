// Kit de Marca: a partir de uma cor (#rrggbb), monta os tons que o CRM usa na interface e
// escolhe a cor do texto para manter o contraste AA (4,5:1). Funções puras, testadas em
// tests/tema.test.ts.

export const COR_PADRAO = '#7c3aed'

/** Cores prontas do Kit de Marca (nome, hex). */
export const CORES_PRONTAS: readonly (readonly [string, string])[] = [
  ['Violeta', '#7c3aed'],
  ['Azul', '#2563eb'],
  ['Verde', '#047857'],
  ['Terracota', '#c2410c'],
  ['Rosa', '#be185d'],
  ['Grafite', '#3f3f46'],
]

const HEX = /^#[0-9a-f]{6}$/i

export function corValida(cor: string | null | undefined): cor is string {
  return !!cor && HEX.test(cor)
}

type Rgb = [number, number, number]

function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function hex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
}

/** Mistura `cor` com `com` (peso de 0 a 1 para `com`). */
export function misturar(cor: string, com: string, peso: number): string {
  const a = rgb(cor)
  const b = rgb(com)
  return hex([0, 1, 2].map((i) => a[i]! * (1 - peso) + b[i]! * peso) as Rgb)
}

function luminancia(cor: string): number {
  const k = [0.2126, 0.7152, 0.0722]
  return rgb(cor).reduce((s, v, i) => {
    const c = v / 255
    return s + k[i]! * (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  }, 0)
}

/** Razão de contraste WCAG entre duas cores (1 a 21). */
export function contraste(a: string, b: string): number {
  const la = luminancia(a)
  const lb = luminancia(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export interface Tema {
  /** Cor principal */
  marca: string
  /** Ponta clara do degradê */
  clara: string
  /** Ponta escura do degradê (hover) */
  escura: string
  /** Texto sobre a cor (branco ou grafite) */
  sobreMarca: string
  /** Fundo claro (selos, balão da Deyzi, item escolhido) */
  suave: string
  /** Fundo claro um pouco mais forte */
  suave2: string
  /** Texto na cor da marca sobre o fundo claro */
  tinta: string
  /** Rótulo na cor da marca sobre fundo grafite */
  tintaClara: string
  /** r, g, b para sombras com transparência */
  rgb: string
}

export function tema(cor: string | null | undefined): Tema {
  const marca = corValida(cor) ? cor.toLowerCase() : COR_PADRAO
  const suave = misturar(marca, '#ffffff', 0.9)
  // Escurece o texto até passar de 4,5:1 sobre o fundo claro (cores claras como amarelo).
  let peso = 0.4
  let tinta = misturar(marca, '#000000', peso)
  while (contraste(tinta, suave) < 4.8 && peso < 0.9) {
    peso += 0.05
    tinta = misturar(marca, '#000000', peso)
  }
  const escura = misturar(marca, '#000000', 0.14)
  return {
    marca,
    clara: misturar(marca, '#ffffff', 0.12),
    escura,
    sobreMarca: contraste('#ffffff', escura) >= 4.5 ? '#ffffff' : '#121216',
    suave,
    suave2: misturar(marca, '#ffffff', 0.8),
    tinta,
    tintaClara: misturar(marca, '#ffffff', 0.55),
    rgb: rgb(marca).join(' '),
  }
}

/** Variáveis CSS do tema claro (as do escuro ficam no globals.css). */
export function variaveisDoTema(t: Tema): Record<string, string> {
  return {
    '--primary': t.marca,
    '--primary-2': t.clara,
    '--primary-hover': t.escura,
    '--primary-foreground': t.sobreMarca,
    '--ring': t.marca,
    '--sidebar-ring': t.marca,
    '--chart-1': t.marca,
    '--accent': t.suave,
    '--accent-2': t.suave2,
    '--accent-foreground': t.tinta,
    '--tinta-clara': t.tintaClara,
    '--marca-shadow': `0 6px 16px rgb(${t.rgb} / 0.28)`,
    '--marca-brilho': `rgb(${t.rgb} / 0.38)`,
  }
}
