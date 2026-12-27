// Formatação de processo e data de publicação para as telas. Puro.

/** 20 dígitos → NNNNNNN-DD.AAAA.J.TR.OOOO; outro formato volta como veio. */
export function numeroCnj(numero: string | null | undefined): string {
  const d = (numero ?? '').replace(/\D/g, '')
  if (d.length !== 20) return numero ?? ''
  return `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d.slice(13, 14)}.${d.slice(14, 16)}.${d.slice(16)}`
}

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** Data AAAA-MM-DD → "hoje", "ontem", "qua" (até 6 dias) ou "16/12". `hoje` em AAAA-MM-DD. */
export function diaDaPublicacao(data: string, hoje: string): string {
  const dias = Math.round((Date.parse(hoje) - Date.parse(data)) / 86_400_000)
  if (dias === 0) return 'hoje'
  if (dias === 1) return 'ontem'
  const [a, m, d] = data.split('-')
  if (dias > 1 && dias < 7) return SEMANA[new Date(Date.UTC(+a!, +m! - 1, +d!)).getUTCDay()]!
  return `${d}/${m}`
}

/** AAAA-MM-DD → DD/MM/AAAA. */
export function dataBr(data: string): string {
  const [a, m, d] = data.split('-')
  return a && m && d ? `${d}/${m}/${a}` : data
}

/** Primeiras linhas do texto, sem a linha de cabeçalho "PROCESSO: … CLASSE: …" quando houver. */
export function trecho(texto: string, max = 220): string {
  const linhas = texto.split('\n').filter((l) => l.trim())
  const corpo =
    linhas.length > 1 && /^\s*processo\s*[:nº]/i.test(linhas[0]!) ? linhas.slice(1) : linhas
  const t = corpo.join(' ').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}
