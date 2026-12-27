// API pública do DataJud (CNJ): metadados e movimentos do processo pelo número CNJ.
// Endpoint por tribunal: https://api-publica.datajud.cnj.jus.br/api_publica_<alias>/_search
// Chave pública (APIKey) divulgada pelo CNJ em https://datajud-wiki.cnj.jus.br/api-publica/acesso;
// fica no .env (DATAJUD_CHAVE) porque o CNJ troca de tempos em tempos. Puro, exceto `buscarDatajud`.
import { createHash } from 'node:crypto'

export const DATAJUD_URL = 'https://api-publica.datajud.cnj.jus.br'

// Código TR (2 dígitos) → UF, para a Justiça Estadual (J = 8), Resolução CNJ 65/2008.
const UF_ESTADUAL: Record<string, string> = {
  '01': 'ac', '02': 'al', '03': 'ap', '04': 'am', '05': 'ba', '06': 'ce', '07': 'dft',
  '08': 'es', '09': 'go', '10': 'ma', '11': 'mt', '12': 'ms', '13': 'mg', '14': 'pa',
  '15': 'pb', '16': 'pr', '17': 'pe', '18': 'pi', '19': 'rj', '20': 'rn', '21': 'rs',
  '22': 'ro', '23': 'rr', '24': 'sc', '25': 'se', '26': 'sp', '27': 'to',
} // prettier-ignore

/**
 * Alias do tribunal na API a partir do número (NNNNNNN DD AAAA J TR OOOO):
 * J=8 estadual (tjam...), J=4 federal (trf1...), J=5 trabalho (trt11...), J=6 eleitoral (tre-am),
 * J=3 STJ, J=1 STF não está na API. `null` quando não dá para saber.
 */
export function aliasDoTribunal(numero: string): string | null {
  const d = numero.replace(/\D/g, '')
  if (d.length !== 20) return null
  const j = d.slice(13, 14)
  const tr = d.slice(14, 16)
  if (j === '8') return UF_ESTADUAL[tr] ? `tj${UF_ESTADUAL[tr]}` : null
  if (j === '4') return Number(tr) >= 1 && Number(tr) <= 6 ? `trf${Number(tr)}` : null
  if (j === '5') return Number(tr) >= 1 && Number(tr) <= 24 ? `trt${Number(tr)}` : null
  if (j === '6')
    return UF_ESTADUAL[tr] ? `tre-${UF_ESTADUAL[tr] === 'dft' ? 'df' : UF_ESTADUAL[tr]}` : null
  if (j === '3') return 'stj'
  return null
}

/** Sigla para mostrar: TJAM, TRF1, TRT11... */
export function siglaDoTribunal(numero: string): string | null {
  const a = aliasDoTribunal(numero)
  return a ? a.replace('dft', 'DFT').toUpperCase() : null
}

export interface MovimentoLido {
  chave: string
  dataHora: string
  codigo: string | null
  nome: string
  complemento: string | null
}

export interface ProcessoLido {
  classe: string | null
  orgao: string | null
  assunto: string | null
  dataAjuizamento: string | null
  atualizadoNaFonteEm: string | null
  movimentos: MovimentoLido[]
}

type Obj = Record<string, unknown>

function nomeDe(v: unknown): string | null {
  if (v && typeof v === 'object' && typeof (v as Obj).nome === 'string')
    return ((v as Obj).nome as string).trim() || null
  return null
}

/** "20260904000000" ou ISO → ISO; `null` se não der. */
export function dataDatajud(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const c = v.match(/^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?$/)
  if (c) return `${c[1]}-${c[2]}-${c[3]}T${c[4] ?? '00'}:${c[5] ?? '00'}:${c[6] ?? '00'}Z`
  const t = Date.parse(v)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

function complementos(m: Obj): string | null {
  const lista = Array.isArray(m.complementosTabelados) ? (m.complementosTabelados as Obj[]) : []
  const partes = lista
    .map((c) => [c.descricao, c.nome].filter((x) => typeof x === 'string' && x).join(': '))
    .filter(Boolean)
  return partes.length ? partes.join('; ').slice(0, 1000) : null
}

/** Resposta da busca (Elasticsearch) → processo. `null` quando não achou. */
export function lerRespostaDatajud(corpo: unknown): ProcessoLido | null {
  const hits = ((corpo as Obj)?.hits as Obj)?.hits
  if (!Array.isArray(hits) || hits.length === 0) return null
  // O mesmo processo pode vir em mais de um grau: junta os movimentos de todos.
  const fontes = hits.map((h) => ((h as Obj)._source ?? {}) as Obj)
  const principal = fontes[0]!
  const movs = new Map<string, MovimentoLido>()
  for (const f of fontes) {
    for (const m of Array.isArray(f.movimentos) ? (f.movimentos as Obj[]) : []) {
      const nome = typeof m.nome === 'string' ? m.nome.trim() : ''
      const dataHora = dataDatajud(m.dataHora)
      if (!nome || !dataHora) continue
      const codigo = m.codigo === undefined || m.codigo === null ? null : String(m.codigo)
      const complemento = complementos(m)
      const chave = createHash('sha1')
        .update(`${dataHora}|${codigo ?? ''}|${nome}|${complemento ?? ''}`)
        .digest('hex')
      movs.set(chave, { chave, dataHora, codigo, nome: nome.slice(0, 500), complemento })
    }
  }
  const assuntos = Array.isArray(principal.assuntos) ? (principal.assuntos as unknown[]) : []
  const ultimas = fontes.map((f) => dataDatajud(f.dataHoraUltimaAtualizacao)).filter(Boolean)
  return {
    classe: nomeDe(principal.classe),
    orgao: nomeDe(principal.orgaoJulgador),
    assunto: assuntos.map(nomeDe).find(Boolean) ?? null,
    dataAjuizamento: dataDatajud(principal.dataAjuizamento)?.slice(0, 10) ?? null,
    atualizadoNaFonteEm: (ultimas.sort().at(-1) as string | undefined) ?? null,
    movimentos: [...movs.values()].sort((a, b) => a.dataHora.localeCompare(b.dataHora)),
  }
}

/** Consulta um processo. `null` quando não está na base pública (sigilo ou ainda não enviado). */
export async function buscarDatajud(
  numero: string,
  chave: string,
  buscar: typeof fetch = fetch,
): Promise<ProcessoLido | null> {
  const alias = aliasDoTribunal(numero)
  if (!alias) throw new Error('Tribunal não reconhecido pelo número do processo')
  const r = await buscar(`${DATAJUD_URL}/api_publica_${alias}/_search`, {
    method: 'POST',
    headers: { authorization: `APIKey ${chave}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      query: { match: { numeroProcesso: numero.replace(/\D/g, '') } },
      size: 10,
    }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!r.ok) throw new Error(`DataJud respondeu ${r.status}`)
  return lerRespostaDatajud(await r.json())
}
