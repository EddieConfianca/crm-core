// Formatação de datas, valores e iniciais para as telas (pt-BR).

const FUSO_PADRAO = 'America/Manaus'

/** Dia AAAA-MM-DD no fuso (para comparar dias). */
export function chaveDia(d: Date, fuso = FUSO_PADRAO): string {
  return partes(d, fuso)
}

function partes(d: Date, fuso: string) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return f.format(d) // AAAA-MM-DD
}

export function hora(iso: string, fuso = FUSO_PADRAO): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function diaMes(iso: string, fuso = FUSO_PADRAO): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso,
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(iso))
}

/** "hoje", "ontem" ou "dd/mm". */
export function diaRelativo(iso: string | null, fuso = FUSO_PADRAO, agora = new Date()): string {
  if (!iso) return '—'
  const d = new Date(iso)
  const hoje = partes(agora, fuso)
  const ontem = partes(new Date(agora.getTime() - 86_400_000), fuso)
  const dia = partes(d, fuso)
  if (dia === hoje) return 'hoje'
  if (dia === ontem) return 'ontem'
  return diaMes(iso, fuso)
}

/** "hoje 14:00", "ontem 09:10" ou "05/12 10:00". */
export function quando(iso: string | null, fuso = FUSO_PADRAO, agora = new Date()): string {
  if (!iso) return '—'
  return `${diaRelativo(iso, fuso, agora)} ${hora(iso, fuso)}`
}

export function dataExtenso(agora = new Date(), fuso = FUSO_PADRAO): string {
  const s = new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(agora)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function saudacao(agora = new Date(), fuso = FUSO_PADRAO): string {
  const h = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: fuso, hour: 'numeric', hourCycle: 'h23' }).format(
      agora,
    ),
  )
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function moeda(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return '—'
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor)
}

export function iniciais(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean)
  if (!p.length) return '?'
  const a = p[0]!.charAt(0)
  const b = p.length > 1 ? p[p.length - 1]!.charAt(0) : (p[0]!.charAt(1) ?? '')
  return (a + b).toUpperCase()
}

/** Valor de <input type="datetime-local"> para ISO com fuso do navegador. */
export function localParaIso(valor: string): string | null {
  if (!valor) return null
  const d = new Date(valor)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/** Primeiro nome. */
export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome
}

/**
 * "(92) 99123-4567", "92991234567" ou "5592991234567" → { ddd, telefone }.
 * DDD obrigatório (2 dígitos); a API normaliza e valida o resto.
 */
export function separarTelefone(entrada: string): { ddd: string; telefone: string } | null {
  let d = entrada.replace(/\D/g, '')
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2)
  if (d.length < 10 || d.length > 11) return null
  return { ddd: d.slice(0, 2), telefone: d.slice(2) }
}

/** Link do WhatsApp (wa.me) para o telefone. */
export function linkWhatsapp(t: { ddd: string | null; telefone: string } | null | undefined) {
  if (!t) return null
  return `https://wa.me/55${t.ddd ?? ''}${t.telefone}`
}
