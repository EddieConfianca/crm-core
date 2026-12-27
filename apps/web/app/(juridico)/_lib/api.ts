// Cliente da API v1 para as telas do jurídico. Sessão por cookie httpOnly (mesma origem).

export interface DetalheErro {
  field?: string
  message: string
}

export class ErroApi extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: DetalheErro[] = [],
  ) {
    super(message)
  }
}

export interface Pagina<T> {
  data: T[]
  meta: { page: number; limit: number; total: number; totalPages: number }
}

type Query = Record<string, string | number | boolean | null | undefined>

export function comQuery(caminho: string, query?: Query): string {
  if (!query) return caminho
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  }
  const s = p.toString()
  return s ? `${caminho}?${s}` : caminho
}

/** Chama /api/v1. Sessão vencida (401) leva de volta para /entrar. */
export async function api<T = unknown>(
  caminho: string,
  opcoes: {
    method?: string
    body?: unknown
    query?: Query
    semRedirecionar?: boolean
    /** Origem para a auditoria ("via Assistente"). */
    origem?: 'assistente'
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (opcoes.body !== undefined) headers['content-type'] = 'application/json'
  if (opcoes.origem) headers['x-crm-origem'] = opcoes.origem
  const res = await fetch(`/api/v1${comQuery(caminho, opcoes.query)}`, {
    method: opcoes.method ?? (opcoes.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: opcoes.body !== undefined ? JSON.stringify(opcoes.body) : undefined,
    credentials: 'same-origin',
  })
  if (res.status === 204) return undefined as T
  const texto = await res.text()
  const dados = texto ? JSON.parse(texto) : null
  if (!res.ok) {
    const e = dados?.error ?? {}
    if (res.status === 401 && !opcoes.semRedirecionar && typeof window !== 'undefined') {
      const para = window.location.pathname
      window.location.href = `/entrar?para=${encodeURIComponent(para)}`
    }
    throw new ErroApi(
      res.status,
      e.code ?? 'ERRO_INTERNO',
      e.message ?? 'Erro inesperado.',
      e.details ?? [],
    )
  }
  return dados as T
}

// A API fala os nomes do core; a tela do jurídico usa os rótulos de 06/12.
const ROTULOS: [RegExp, string][] = [
  [/\bcontatos\b/g, 'clientes'],
  [/\bContatos\b/g, 'Clientes'],
  [/\bcontato\b/g, 'cliente'],
  [/\bContato\b/g, 'Cliente'],
  [/\bnegócios\b/g, 'atendimentos'],
  [/\bnegócio\b/g, 'atendimento'],
  [/\bNegócio\b/g, 'Atendimento'],
  [/\bServiço\b/g, 'Benefício'],
  [/\bserviço\b/g, 'benefício'],
  [/\bAtividade\b/g, 'Tarefa'],
  [/\batividade\b/g, 'tarefa'],
  [/\bPipeline\b/g, 'Funil'],
  [/\bpipeline\b/g, 'funil'],
]

export function rotular(texto: string): string {
  return ROTULOS.reduce((t, [de, para]) => t.replace(de, para), texto)
}

/** Mensagem para toast: a da API, com o primeiro detalhe quando houver. */
export function mensagemDeErro(e: unknown): string {
  if (e instanceof ErroApi) {
    const d = e.details.find((x) => x.message && x.message !== e.message)
    return rotular(d ? `${e.message} ${d.message}` : e.message)
  }
  return 'Não foi possível concluir. Tente de novo.'
}

/** Erros da API que apontam para campos do formulário (`details[].field`). */
export function errosDosCampos<C extends string>(
  e: unknown,
  campos: readonly C[],
): Partial<Record<C, string>> {
  const erros: Partial<Record<C, string>> = {}
  if (!(e instanceof ErroApi)) return erros
  for (const d of e.details) {
    const campo = campos.find((c) => c === d.field)
    if (campo && !erros[campo]) erros[campo] = d.message
  }
  return erros
}
