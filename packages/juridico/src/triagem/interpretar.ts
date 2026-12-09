/**
 * Interpretação do texto livre digitado na conversa. Funções puras.
 * Só traduzem texto em valor; quem decide o que perguntar e o desfecho é o motor de regras.
 */
import { normalizar } from './palavras-chave'

export type Interpretacao<T> = { tipo: 'ok'; valor: T } | { tipo: 'naoSei' } | { tipo: 'invalido' }

const ok = <T>(valor: T): Interpretacao<T> => ({ tipo: 'ok', valor })
const NAO_SEI: Interpretacao<never> = { tipo: 'naoSei' }
const INVALIDO: Interpretacao<never> = { tipo: 'invalido' }

/** Minúsculas, sem acento, espaços simples. Mantém dígitos e . , / - para datas e valores. */
function limpar(texto: string): string {
  return normalizar(texto)
    .replace(/[^a-z0-9.,/\-$ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function palavras(texto: string): string[] {
  return limpar(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

const RE_NAO_SEI =
  /\b(nao sei|nao lembro|sei la|nao faco ideia|nao tenho certeza|nao tenho ideia|nao consigo dizer|nao sei dizer)\b/

export function ehNaoSei(texto: string): boolean {
  return RE_NAO_SEI.test(limpar(texto))
}

/* --------------------------------- Sim/não --------------------------------- */

/** Decidem sozinhas, em qualquer posição: a primeira que aparecer vale. */
const SIM_FORTE = new Set([
  'sim',
  's',
  'ss',
  'isso',
  'claro',
  'aham',
  'uhum',
  'positivo',
  'certo',
  'exato',
  'yes',
  'certeza',
])
const NAO = new Set(['nao', 'n', 'nunca', 'nenhum', 'nenhuma', 'negativo', 'ninguem', 'nem'])

/**
 * Verbos que indicam "sim" numa resposta natural ("recebo", "tem laudo", "mora com a gente").
 * Só valem sem números no texto: "ele tem 7 anos" não é um sim.
 */
const SIM_FRACO = new Set([
  'tenho',
  'tem',
  'temos',
  'recebi',
  'recebe',
  'recebo',
  'recebemos',
  'recebia',
  'trabalhei',
  'trabalho',
  'trabalhava',
  'mora',
  'moram',
  'moramos',
  'ja',
  'possui',
  'tinha',
  'tive',
])

/** Frases que querem dizer "não" mesmo sem a palavra "não". */
const RE_FRASES_NAO =
  /\b(sozinh[ao]|so nos|so a gente|mais ninguem|so eu e (ele|ela)|faleceu|falecid[ao]|morreu|separad[ao]s?|foi embora|abandonou|mora em outra|mora longe|outra casa|preso|presa)\b/

/** "Mora mais alguém?": respostas que dizem que não. */
export const RE_NINGUEM_MAIS =
  /\b(ninguem|nenhum|nenhuma|so nos|so a gente|so eu|sozinh[ao]|mais ninguem|so (os|as) (dois|duas|tres))\b/

/** "Mora mais alguém?": citar uma pessoa já é dizer que sim. */
export const RE_PESSOAS =
  /\b(avo|avos|vo|vovo|vovos|bisavo|mae|pai|tio|tia|tios|tias|primo|prima|primos|primas|cunhad[ao]s?|namorad[ao]|noiv[ao]|madrinha|padrinho|sobrinh[ao]s?|amig[ao]s?|companheir[ao]|marido|esposa|irma|irmao|irmas|irmaos|parentes?|sogr[ao]|net[ao]s?|genro|nora|padrasto|madrasta|filh[ao]s?|entead[ao]s?|pessoas?|alguem)\b/

/** Regras extras da pergunta, testadas antes das gerais (texto sem acento, minúsculas). */
export interface ContextoSimNao {
  sim?: RegExp
  nao?: RegExp
}

export function interpretarSimNao(
  texto: string,
  contexto: ContextoSimNao = {},
): Interpretacao<boolean> {
  if (ehNaoSei(texto)) return NAO_SEI
  const t = limpar(texto)
  if (contexto.nao?.test(t)) return ok(false)
  if (contexto.sim?.test(t)) return ok(true)
  if (/\bsou eu\b/.test(t)) return ok(true)
  if (RE_FRASES_NAO.test(t)) return ok(false)
  const ps = palavras(t)
  for (const p of ps) {
    if (NAO.has(p)) return ok(false)
    if (SIM_FORTE.has(p)) return ok(true)
  }
  if (!/\d/.test(t) && ps.some((p) => SIM_FRACO.has(p))) return ok(true)
  return INVALIDO
}

/* --------------------------------- Escolha --------------------------------- */

export interface OpcaoTexto<T> {
  valor: T
  /** Testado contra o texto sem acento e em minúsculas. */
  palavras: RegExp
}

/** Aceita o número da opção (1, "opção 2", "2 - ...") ou palavras que só uma opção tem. */
export function interpretarEscolha<T>(
  texto: string,
  opcoes: readonly OpcaoTexto<T>[],
): Interpretacao<T> {
  const t = limpar(texto)
  const numero = /^(?:opcao|numero|n)?\s*(\d{1,2})\b/.exec(t)
  if (numero) {
    const opcao = opcoes[Number(numero[1]) - 1]
    return opcao ? ok(opcao.valor) : INVALIDO
  }
  if (ehNaoSei(texto)) return NAO_SEI
  const achadas = opcoes.filter((o) => o.palavras.test(t))
  return achadas.length === 1 && achadas[0] ? ok(achadas[0].valor) : INVALIDO
}

/* ---------------------------------- Datas ---------------------------------- */

const MESES: Record<string, number> = {
  janeiro: 1,
  jan: 1,
  fevereiro: 2,
  fev: 2,
  marco: 3,
  mar: 3,
  abril: 4,
  abr: 4,
  maio: 5,
  mai: 5,
  junho: 6,
  jun: 6,
  julho: 7,
  jul: 7,
  agosto: 8,
  ago: 8,
  setembro: 9,
  set: 9,
  outubro: 10,
  out: 10,
  novembro: 11,
  nov: 11,
  dezembro: 12,
  dez: 12,
}
const NOME_MES = Object.keys(MESES)
  .sort((a, b) => b.length - a.length)
  .join('|')

export type DataInterpretada = Interpretacao<string> | { tipo: 'ok'; valor: string; soMes: true }

const dois = (n: number) => String(n).padStart(2, '0')

/** Ano com 2 dígitos: 20xx se não passar do ano que vem, senão 19xx. */
function anoCompleto(ano: string, hoje: string): number {
  if (ano.length === 4) return Number(ano)
  const anoHoje = Number(hoje.slice(0, 4))
  const n = 2000 + Number(ano)
  return n <= anoHoje + 1 ? n : n - 100
}

function montar(ano: number, mes: number, dia: number): string | null {
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) {
    return null
  }
  if (ano < 1900) return null
  return `${ano}-${dois(mes)}-${dois(dia)}`
}

/**
 * Datas digitadas livres: 15/03/2025, 15/3/25, 15-03-2025, 15 de março de 2025.
 * Só mês e ano (março de 2025, 03/2025) vira dia 1 com `soMes: true`, para o bot avisar.
 */
export function interpretarData(texto: string, hoje: string): DataInterpretada {
  if (ehNaoSei(texto)) return NAO_SEI
  const t = limpar(texto)

  const numerica = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(t)
  if (numerica) {
    const [, d, m, a] = numerica
    const iso = montar(anoCompleto(a!, hoje), Number(m), Number(d))
    return iso ? ok(iso) : INVALIDO
  }

  const porExtenso = new RegExp(
    `\\b(\\d{1,2})\\s*(?:de\\s+)?(${NOME_MES})\\b\\s*(?:de\\s+)?(\\d{4}|\\d{2})\\b`,
  ).exec(t)
  if (porExtenso) {
    const [, d, m, a] = porExtenso
    const iso = montar(anoCompleto(a!, hoje), MESES[m!]!, Number(d))
    return iso ? ok(iso) : INVALIDO
  }

  const mesAno =
    new RegExp(`\\b(${NOME_MES})\\b\\s*(?:de\\s+|/\\s*)?(\\d{4}|\\d{2})\\b`).exec(t) ??
    /\b(\d{1,2})[/-](\d{4})\b/.exec(t)
  if (mesAno) {
    const [, m, a] = mesAno
    const mes = /^\d+$/.test(m!) ? Number(m) : MESES[m!]!
    const iso = montar(anoCompleto(a!, hoje), mes, 1)
    return iso ? { tipo: 'ok', valor: iso, soMes: true } : INVALIDO
  }
  return INVALIDO
}

/* ---------------------------------- Valores --------------------------------- */

const RE_ZERO = /\b(nada|zero|nenhum|nenhuma|ninguem|sem renda)\b/

function lerNumeroBr(token: string): number | null {
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(token) || /^\d+(,\d{1,2})?$/.test(token)) {
    const [inteiro = '0', fracao = ''] = token.replace(/\./g, '').split(',')
    return Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'))
  }
  if (/^\d+\.\d{1,2}$/.test(token)) {
    const [inteiro = '0', fracao = ''] = token.split('.')
    return Number(inteiro) * 100 + Number(fracao.padEnd(2, '0'))
  }
  return null
}

/** Valor em reais digitado livre ("1200", "R$ 1.200,00", "1.200", "2 mil"). Devolve centavos. */
export function interpretarValor(texto: string): Interpretacao<number> {
  if (ehNaoSei(texto)) return NAO_SEI
  const t = limpar(texto)
    .replace(/r\s*\$/g, ' ')
    .replace(/\$/g, ' ')
  const tokens = t.split(' ').filter(Boolean)
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!.replace(/[.,]+$/, '')
    if (!/\d/.test(tok)) continue
    const centavos = lerNumeroBr(tok)
    if (centavos === null) return INVALIDO
    const vezes = tokens[i + 1] === 'mil' ? 1000 : 1
    const total = centavos * vezes
    return Number.isSafeInteger(total) ? ok(total) : INVALIDO
  }
  return RE_ZERO.test(t) ? ok(0) : INVALIDO
}

/* ---------------------------------- Inteiros -------------------------------- */

const NUMEROS: Record<string, number> = {
  zero: 0,
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19,
  vinte: 20,
}

/** Inteiro digitado ("4", "4 meses", "quatro", "nenhum"). Fora de [min, max] é inválido. */
export function interpretarInteiro(
  texto: string,
  { min, max }: { min: number; max: number },
): Interpretacao<number> {
  if (ehNaoSei(texto)) return NAO_SEI
  const t = limpar(texto)
  let n: number | null = null
  if (/\bmenos de (1|um|uma)\b/.test(t)) n = 0
  else {
    const digitos = /\b(\d{1,3})\b/.exec(t)
    if (digitos) n = Number(digitos[1])
    else {
      for (const p of palavras(t)) {
        if (p in NUMEROS) {
          n = NUMEROS[p]!
          break
        }
        if (NAO.has(p)) {
          n = 0
          break
        }
      }
    }
  }
  return n !== null && n >= min && n <= max ? ok(n) : INVALIDO
}

/* --------------------------------- Formatação ------------------------------- */

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatarReais(centavos: number): string {
  return REAIS.format(centavos / 100)
}

/** 'YYYY-MM-DD' → 'DD/MM/YYYY' */
export function formatarDataBr(data: string): string {
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}

const NOMES_MES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** 'YYYY-MM-DD' → 'março de 2025' */
export function formatarMesAno(data: string): string {
  return `${NOMES_MES[Number(data.slice(5, 7)) - 1]} de ${data.slice(0, 4)}`
}
