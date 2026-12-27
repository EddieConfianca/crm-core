// Token do link, código de 6 números e código de verificação (E22). Só o hash vai para o banco.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

export const VALIDADE_LINK_DIAS = 7
export const VALIDADE_CODIGO_MIN = 10
export const MAX_TENTATIVAS_CODIGO = 5
export const ESPERA_REENVIO_S = 45

export function sha256(dados: string | Uint8Array): string {
  return createHash('sha256').update(dados).digest('hex')
}

/** Token do link (/a/:token): 32 bytes aleatórios em base64url. */
export function novoToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashToken(token) }
}

export function hashToken(token: string): string {
  return sha256(`link:${token}`)
}

/** Token com formato válido (evita consulta ao banco com lixo). */
export function tokenValido(token: string): boolean {
  return /^[A-Za-z0-9_-]{40,60}$/.test(token)
}

export function novoCodigo(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0')
}

/** O hash do código depende do envelope: o mesmo código em outro envelope não confere. */
export function hashCodigo(envelopeId: string, codigo: string): string {
  return sha256(`codigo:${envelopeId}:${codigo}`)
}

export function codigoConfere(envelopeId: string, codigo: string, hash: string | null): boolean {
  if (!hash || !/^\d{6}$/.test(codigo)) return false
  const a = Buffer.from(hashCodigo(envelopeId, codigo))
  const b = Buffer.from(hash)
  return a.length === b.length && timingSafeEqual(a, b)
}

// Sem letras que confundem (0/O, 1/I/L).
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'

/** Sigla da conta para o código de verificação: "ColaresJur Advocacia" → "CJ". */
export function siglaDaConta(nome: string): string {
  const palavras = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .match(/[A-Za-z]+/g)
  if (!palavras?.length) return 'AS'
  const maiusculas = palavras[0]!.match(/[A-Z]/g)
  if (maiusculas && maiusculas.length >= 2) return maiusculas.slice(0, 2).join('')
  const iniciais = palavras.map((p) => p[0]!.toUpperCase()).join('')
  return (iniciais + palavras[0]!.slice(1, 2).toUpperCase()).slice(0, 2)
}

/** CJ-7K4Q-92XM */
export function novoCodigoVerificacao(sigla: string): string {
  const parte = () =>
    Array.from({ length: 4 }, () => ALFABETO[randomInt(0, ALFABETO.length)]).join('')
  return `${sigla}-${parte()}-${parte()}`
}

export function normalizarCodigoVerificacao(texto: string): string | null {
  const t = texto.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!/^[A-Z]{2}[A-Z0-9]{8}$/.test(t)) return null
  return `${t.slice(0, 2)}-${t.slice(2, 6)}-${t.slice(6)}`
}

/** IP de quem chamou, pelo túnel da Cloudflare ou pelo proxy. */
export function ipDaRequisicao(req: Request): string | null {
  const h = req.headers
  return (
    h.get('cf-connecting-ip') ??
    h.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    h.get('x-real-ip') ??
    null
  )
}

/** "Android 14 · Chrome 131" a partir do user agent (para o certificado e a tela). */
export function aparelhoDoUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null
  const so =
    ua.match(/Android [\d.]+/)?.[0]?.replace(/\.\d+$/, '') ??
    (ua.match(/iPhone OS ([\d_]+)/)?.[1] ? `iOS ${ua.match(/iPhone OS (\d+)/)![1]}` : null) ??
    (/(Windows NT 10)/.test(ua) ? 'Windows' : null) ??
    (/Mac OS X/.test(ua) ? 'macOS' : null) ??
    (/Linux/.test(ua) ? 'Linux' : null)
  const nav =
    (ua.match(/Edg\/(\d+)/) && `Edge ${ua.match(/Edg\/(\d+)/)![1]}`) ||
    (ua.match(/SamsungBrowser\/(\d+)/) &&
      `Samsung Internet ${ua.match(/SamsungBrowser\/(\d+)/)![1]}`) ||
    (ua.match(/Chrome\/(\d+)/) && `Chrome ${ua.match(/Chrome\/(\d+)/)![1]}`) ||
    (ua.match(/Firefox\/(\d+)/) && `Firefox ${ua.match(/Firefox\/(\d+)/)![1]}`) ||
    (ua.match(/Version\/(\d+).*Safari/) && `Safari ${ua.match(/Version\/(\d+)/)![1]}`) ||
    null
  return [so, nav].filter(Boolean).join(' · ') || null
}
