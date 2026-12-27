// Leitura da API pública do DJEN (comunicaapi.pje.jus.br), busca por OAB. Puro, exceto `buscarDjen`,
// que recebe o fetch por parâmetro (teste sem rede). Campos conferidos com a resposta real em
// 27/12/2026 (OAB/AM): count, items[] com id, data_disponibilizacao, siglaTribunal,
// tipoComunicacao, nomeOrgao, texto, numero_processo, meio, link, tipoDocumento, nomeClasse,
// numeroComunicacao, ativo, hash, data_cancelamento, numeroprocessocommascara...
import { createHash } from 'node:crypto'

export const DJEN_URL = 'https://comunicaapi.pje.jus.br/api/v1/comunicacao'
const POR_PAGINA = 100
const MAX_PAGINAS = 30

/** Publicação no formato único do CRM (o mesmo para qualquer diário). */
export interface PublicacaoLida {
  chave: string
  fonte: 'djen' | 'dje_am' | 'manual'
  idExterno: string | null
  disponibilizadaEm: string // AAAA-MM-DD
  numeroProcesso: string | null // 20 dígitos
  tribunal: string | null
  orgao: string | null
  tipoComunicacao: string | null
  tipoDocumento: string | null
  classe: string | null
  meio: string | null
  link: string | null
  texto: string
}

type Item = Record<string, unknown>

const ENTIDADES: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
}

/** Tira as tags HTML e junta espaços; mantém quebras de parágrafo. */
export function textoLimpo(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|tr|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|apos|#39);/gi, (m) => ENTIDADES[m.toLowerCase()] ?? m)
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/[ \t\f\v\u00a0]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function soDigitos(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\D/g, '') : ''
}

/**
 * Chave que junta a mesma publicação de fontes diferentes: processo + data + texto sem
 * pontuação, espaço nem caixa. Independe da fonte.
 */
export function chaveDaPublicacao(
  numeroProcesso: string | null,
  data: string,
  texto: string,
): string {
  const t = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  return createHash('sha256')
    .update(`${numeroProcesso ?? ''}|${data}|${t}`)
    .digest('hex')
    .slice(0, 40)
}

function texto(v: unknown, max = 300): string | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null
  const s = String(v).trim()
  return s ? s.slice(0, max) : null
}

/** "2026-12-22", "2026-12-22T00:00:00" ou "22/12/2026" → "2026-12-22". */
export function dataIso(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  if (br) return `${br[3]}-${br[2]}-${br[1]}`
  return null
}

/** Um item da API → publicação. `null` quando cancelada, inativa ou sem data/texto. */
export function lerItemDjen(i: Item): PublicacaoLida | null {
  if (i.ativo === false || i.data_cancelamento || i.motivo_cancelamento) return null
  const data = dataIso(i.data_disponibilizacao) ?? dataIso(i.datadisponibilizacao)
  const corpo = typeof i.texto === 'string' ? textoLimpo(i.texto) : ''
  if (!data || !corpo) return null
  const num = soDigitos(i.numero_processo) || soDigitos(i.numeroprocessocommascara)
  const numeroProcesso = num.length === 20 ? num : null
  const link = texto(i.link, 1000)
  return {
    chave: chaveDaPublicacao(numeroProcesso, data, corpo),
    fonte: 'djen',
    idExterno: texto(i.hash, 100) ?? texto(i.id, 100),
    disponibilizadaEm: data,
    numeroProcesso,
    tribunal: texto(i.siglaTribunal, 40),
    orgao: texto(i.nomeOrgao),
    tipoComunicacao: texto(i.tipoComunicacao, 100),
    tipoDocumento: texto(i.tipoDocumento, 100),
    classe: texto(i.nomeClasse),
    meio: texto(i.meiocompleto, 100) ?? texto(i.meio, 100),
    link: link && /^https?:\/\//i.test(link) ? link : null,
    texto: corpo.slice(0, 200_000),
  }
}

/** Resposta da API → publicações (sem repetidas pela chave). */
export function lerRespostaDjen(corpo: unknown): { total: number; itens: PublicacaoLida[] } {
  const c = (corpo ?? {}) as { count?: unknown; items?: unknown }
  const lista = Array.isArray(c.items) ? (c.items as Item[]) : []
  const vistos = new Set<string>()
  const itens: PublicacaoLida[] = []
  for (const i of lista) {
    const p = i && typeof i === 'object' ? lerItemDjen(i) : null
    if (!p || vistos.has(p.chave)) continue
    vistos.add(p.chave)
    itens.push(p)
  }
  return { total: typeof c.count === 'number' ? c.count : lista.length, itens }
}

export function urlDjen(p: {
  oab: string
  uf: string
  inicio: string
  fim: string
  pagina: number
}): string {
  const q = new URLSearchParams({
    numeroOab: p.oab,
    ufOab: p.uf,
    dataDisponibilizacaoInicio: p.inicio,
    dataDisponibilizacaoFim: p.fim,
    pagina: String(p.pagina),
    itensPorPagina: String(POR_PAGINA),
  })
  return `${DJEN_URL}?${q}`
}

/** Período da busca: desde 3 dias antes da última (folga para atraso), ou 30 dias na primeira. */
export function periodoDaBusca(
  ultima: string | null,
  hoje: string,
): { inicio: string; fim: string } {
  const base = ultima ? Date.parse(ultima) - 3 * 86_400_000 : Date.parse(hoje) - 30 * 86_400_000
  const inicio = new Date(base).toISOString().slice(0, 10)
  return { inicio: inicio < hoje ? inicio : hoje, fim: hoje }
}

/** Busca todas as páginas do período. Erro HTTP vira exceção com mensagem curta. */
export async function buscarDjen(
  p: { oab: string; uf: string; inicio: string; fim: string },
  buscar: typeof fetch = fetch,
): Promise<PublicacaoLida[]> {
  const todas = new Map<string, PublicacaoLida>()
  let vistos = 0
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const r = await buscar(urlDjen({ ...p, pagina }), {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    })
    if (!r.ok) throw new Error(`DJEN respondeu ${r.status}`)
    const corpo = (await r.json()) as { items?: unknown[] }
    const { total, itens } = lerRespostaDjen(corpo)
    const brutos = Array.isArray(corpo.items) ? corpo.items.length : 0
    for (const i of itens) todas.set(i.chave, i)
    vistos += brutos
    if (brutos === 0 || brutos < POR_PAGINA || vistos >= total) break
  }
  return [...todas.values()]
}
