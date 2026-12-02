// Banco em snake_case, API em camelCase (CLAUDE.md, regra 10).
const paraCamel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())

export type Json = Record<string, unknown>

export function camelizar<T = Json>(valor: unknown): T {
  if (Array.isArray(valor)) return valor.map((v) => camelizar(v)) as T
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [paraCamel(k), camelizar(v)]),
    ) as T
  }
  return valor as T
}

/** Monta o objeto de update só com os campos informados, já em snake_case. */
export function campos(mapa: Record<string, string>, entrada: Record<string, unknown>): Json {
  const saida: Json = {}
  for (const [api, coluna] of Object.entries(mapa)) {
    if (entrada[api] !== undefined) saida[coluna] = entrada[api]
  }
  return saida
}
