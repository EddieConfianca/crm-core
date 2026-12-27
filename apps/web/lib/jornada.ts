// Texto do cartão da Jornada: rede, "quando" e a linha de situação do lead.
// Puro: sem React, sem I/O. Datas no fuso da conta.

export type CanalJornada = 'whatsapp' | 'instagram' | 'facebook'

export interface AtendimentoJornada {
  status: 'aberto' | 'ganho' | 'perdido'
  valor: number | null
  motivoPerda: string | null
  criadoEm: string
  atualizadoEm: string
}

export interface ConversaJornada {
  contatoId: string
  canal: CanalJornada
  status: 'bot' | 'humano' | 'encerrada'
  ultimaEm: string
  ultimaAutor: 'cliente' | 'bot' | 'humano' | 'sistema' | null
  ultimaDoClienteEm: string | null
  reuniaoEm: string | null
}

export interface CartaoJornada {
  canal: CanalJornada | null
  /** Tempo desde a última mensagem do cliente (ou da última atividade), ex.: "12 min", "ontem". */
  quando: string
  /** Situação do lead, ex.: "Com a Deyzi · respondeu há 1 h". */
  nota: string
  /** Reunião hoje: o cartão aparece em destaque. */
  destaque: boolean
}

const MIN = 60_000
const HORA = 60 * MIN
const DIA = 24 * HORA

function partes(d: Date, fuso: string) {
  const p = new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(d)
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return {
    dia: `${v('year')}-${v('month')}-${v('day')}`,
    dm: `${v('day')}/${v('month')}`,
    hora: Number(v('hour')),
    hm: `${v('hour')}:${v('minute')}`,
    min: v('minute'),
    semana: v('weekday').replace('.', '').toLowerCase(),
  }
}

/** Dias de calendário entre a data e hoje, no fuso (0 = hoje, 1 = ontem, -1 = amanhã). */
function diasAtras(d: Date, agora: Date, fuso: string): number {
  const a = Date.parse(partes(agora, fuso).dia)
  const b = Date.parse(partes(d, fuso).dia)
  return Math.round((a - b) / DIA)
}

/** Duração curta: "agora", "12 min", "3 h", "2 d". */
export function duracao(desde: string, agora: Date): string {
  const ms = Math.max(0, agora.getTime() - Date.parse(desde))
  if (ms < MIN) return 'agora'
  if (ms < HORA) return `${Math.floor(ms / MIN)} min`
  if (ms < DIA) return `${Math.floor(ms / HORA)} h`
  return `${Math.floor(ms / DIA)} d`
}

/** "agora", "12 min", "3 h" (até 6 h), "9:12" (hoje), "ontem", "qua" (até 6 dias), "16/12". */
export function quandoCurto(iso: string, agora: Date, fuso: string): string {
  const d = new Date(iso)
  const ms = agora.getTime() - d.getTime()
  if (ms >= 0 && ms < 6 * HORA) return duracao(iso, agora)
  const dias = diasAtras(d, agora, fuso)
  const p = partes(d, fuso)
  if (dias === 0) return p.hm
  if (dias === 1) return 'ontem'
  if (dias > 1 && dias < 7) return p.semana
  return p.dm
}

/** Dia e hora de uma reunião: "hoje 9h", "amanhã 14h30", "seg 14h", "16/01 10h". */
export function quandoReuniao(iso: string, agora: Date, fuso: string): string {
  const d = new Date(iso)
  const p = partes(d, fuso)
  const h = p.min === '00' ? `${p.hora}h` : `${p.hora}h${p.min}`
  const dias = diasAtras(d, agora, fuso)
  if (dias === 0) return `hoje ${h}`
  if (dias === -1) return `amanhã ${h}`
  if (dias < -1 && dias > -7) return `${p.semana} ${h}`
  return `${p.dm} ${h}`
}

function reais(v: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: v % 1 ? 2 : 0,
  })
    .format(v)
    .replace(/\s/g, ' ')
}

/**
 * Monta o cartão. Ordem da situação: ganho, perdido, reunião marcada (de 1 h atrás em diante),
 * sem conversa, conversa encerrada, cliente ainda sem responder, com o bot, com a equipe.
 */
export function montarCartao(
  a: AtendimentoJornada,
  c: ConversaJornada | null,
  agora: Date,
  fuso: string,
  nomeBot = 'Deyzi',
): CartaoJornada {
  const base = c?.ultimaDoClienteEm ?? c?.ultimaEm ?? a.atualizadoEm
  const cartao = (nota: string, destaque = false): CartaoJornada => ({
    canal: c?.canal ?? null,
    quando: quandoCurto(base, agora, fuso),
    nota,
    destaque,
  })

  if (a.status === 'ganho') return cartao(a.valor ? `Assinado · ${reais(a.valor)}` : 'Assinado')
  if (a.status === 'perdido') return cartao(a.motivoPerda?.trim() || 'Fora do funil')

  if (c?.reuniaoEm && Date.parse(c.reuniaoEm) >= agora.getTime() - HORA) {
    const hoje = diasAtras(new Date(c.reuniaoEm), agora, fuso) === 0
    return cartao(`Reunião ${quandoReuniao(c.reuniaoEm, agora, fuso)}`, hoje)
  }
  if (!c) return cartao('Sem conversa ainda')
  if (c.status === 'encerrada') return cartao('Conversa encerrada')
  if (!c.ultimaDoClienteEm) return cartao('Ainda sem resposta')
  if (c.status === 'bot')
    return cartao(`Com a ${nomeBot} · respondeu há ${duracao(c.ultimaDoClienteEm, agora)}`)
  if (c.ultimaAutor === 'cliente') return cartao(`Espera a equipe · ${duracao(c.ultimaEm, agora)}`)
  return cartao('Com a equipe')
}

/** Conversa de cada cliente: a aberta mais recente; sem aberta, a mais recente. */
export function conversaPorCliente<C extends ConversaJornada>(
  conversas: readonly C[],
): Map<string, C> {
  const m = new Map<string, C>()
  for (const c of conversas) {
    const atual = m.get(c.contatoId)
    if (!atual) {
      m.set(c.contatoId, c)
      continue
    }
    const abertaAtual = atual.status !== 'encerrada'
    const aberta = c.status !== 'encerrada'
    if (
      (aberta && !abertaAtual) ||
      (aberta === abertaAtual && Date.parse(c.ultimaEm) > Date.parse(atual.ultimaEm))
    )
      m.set(c.contatoId, c)
  }
  return m
}

/** Atendimentos abertos nos últimos 7 dias (o "nesta semana" do cabeçalho). */
export function leadsDaSemana(lista: readonly { criadoEm: string }[], agora: Date): number {
  const desde = agora.getTime() - 7 * DIA
  return lista.filter((a) => Date.parse(a.criadoEm) >= desde).length
}
