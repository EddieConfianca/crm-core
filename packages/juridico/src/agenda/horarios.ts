/**
 * Horários livres para a Deyzi oferecer (E12, 16/12). Função pura: o app busca no Google
 * Agenda os períodos ocupados (freeBusy) e passa aqui com a hora atual; nada de relógio,
 * rede ou fuso do servidor. A IA nunca escolhe horário.
 *
 * Datas sempre em ISO UTC; as faixas de atendimento ("09:00") são hora local do fuso da conta.
 */

export interface Faixa {
  /** "HH:MM", hora local */
  inicio: string
  fim: string
}

export interface ConfigAgenda {
  /** Dias da semana atendidos: 1 = segunda … 7 = domingo. */
  dias: number[]
  faixas: Faixa[]
  /** Duração da reunião, em minutos. */
  duracaoMin: number
  /** Antecedência mínima entre agora e o início, em minutos. */
  antecedenciaMin: number
  /** Quantos dias de atendimento olhar para a frente (contando hoje, se for dia atendido). */
  diasUteis: number
  /** Quantos horários oferecer. */
  quantos: number
}

/** Padrão aprovado pelo dono em 16/12; muda em Configurações > Agenda. */
export const AGENDA_PADRAO: ConfigAgenda = {
  dias: [1, 2, 3, 4, 5],
  faixas: [
    { inicio: '09:00', fim: '12:00' },
    { inicio: '14:00', fim: '17:00' },
  ],
  duracaoMin: 30,
  antecedenciaMin: 120,
  diasUteis: 5,
  quantos: 3,
}

export interface Intervalo {
  /** ISO UTC */
  inicio: string
  fim: string
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/

function minutos(hhmm: string): number {
  const m = HHMM.exec(hhmm)
  if (!m) throw new RangeError(`Hora inválida: ${hhmm}`)
  return Number(m[1]) * 60 + Number(m[2])
}

/** Confere a configuração; lança RangeError se algo não faz sentido. */
export function validarConfigAgenda(c: ConfigAgenda): void {
  if (!c.dias.length || c.dias.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
    throw new RangeError('Dias da semana inválidos.')
  }
  if (!c.faixas.length) throw new RangeError('Informe ao menos uma faixa de horário.')
  for (const f of c.faixas) {
    if (minutos(f.inicio) >= minutos(f.fim)) {
      throw new RangeError(`Faixa inválida: ${f.inicio}–${f.fim}.`)
    }
  }
  const inteiro = (v: number, min: number, max: number) =>
    Number.isInteger(v) && v >= min && v <= max
  if (!inteiro(c.duracaoMin, 10, 240)) throw new RangeError('Duração inválida.')
  if (!inteiro(c.antecedenciaMin, 0, 10_080)) throw new RangeError('Antecedência inválida.')
  if (!inteiro(c.diasUteis, 1, 30)) throw new RangeError('Número de dias inválido.')
  if (!inteiro(c.quantos, 1, 9)) throw new RangeError('Número de horários inválido.')
}

/* ------------------------------- Fuso horário ------------------------------- */

function partes(fuso: string, instante: Date) {
  const p = new Intl.DateTimeFormat('en-US', {
    timeZone: fuso,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
  }).formatToParts(instante)
  const v = (t: string) => p.find((x) => x.type === t)!.value
  return {
    ano: Number(v('year')),
    mes: Number(v('month')),
    dia: Number(v('day')),
    hora: Number(v('hour')),
    minuto: Number(v('minute')),
    segundo: Number(v('second')),
    semana: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(v('weekday')) + 1,
  }
}

/** Diferença do fuso para o UTC naquele instante, em minutos (Manaus: −240). */
function deslocamento(fuso: string, instante: Date): number {
  const p = partes(fuso, instante)
  const comoUtc = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo)
  return Math.round((comoUtc - Math.floor(instante.getTime() / 1000) * 1000) / 60_000)
}

/** Data local ("YYYY-MM-DD") e hora local ("HH:MM") no fuso → instante UTC. */
export function paraUtc(fuso: string, data: string, hhmm: string): Date {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number]
  const min = minutos(hhmm)
  const ingenuo = Date.UTC(a, m - 1, d, Math.floor(min / 60), min % 60)
  const d1 = deslocamento(fuso, new Date(ingenuo))
  let t = ingenuo - d1 * 60_000
  const d2 = deslocamento(fuso, new Date(t))
  if (d2 !== d1) t = ingenuo - d2 * 60_000
  return new Date(t)
}

const dataIso = (a: number, m: number, d: number) =>
  `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** Próximos dias atendidos, a partir de hoje no fuso: [{ data, semana }]. */
function diasAtendidos(agora: Date, fuso: string, c: ConfigAgenda) {
  const hoje = partes(fuso, agora)
  const lista: string[] = []
  // Meio-dia UTC de cada data local: longe de qualquer virada de dia por fuso.
  for (let i = 0; lista.length < c.diasUteis && i < 400; i++) {
    const x = new Date(Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia + i, 12))
    const semana = ((x.getUTCDay() + 6) % 7) + 1
    if (c.dias.includes(semana)) {
      lista.push(dataIso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()))
    }
  }
  return lista
}

function diaSeguinte(data: string): string {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number]
  const x = new Date(Date.UTC(a, m - 1, d + 1, 12))
  return dataIso(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate())
}

/** Período para perguntar ao Google (freeBusy): de agora ao fim do último dia considerado. */
export function janelaDaAgenda(p: { agora: Date; fuso: string; config: ConfigAgenda }): Intervalo {
  validarConfigAgenda(p.config)
  const dias = diasAtendidos(p.agora, p.fuso, p.config)
  return {
    inicio: p.agora.toISOString(),
    fim: paraUtc(p.fuso, diaSeguinte(dias[dias.length - 1]!), '00:00').toISOString(),
  }
}

/**
 * Horários livres: todos os encaixes de `duracaoMin` dentro das faixas, a partir de
 * agora + antecedência, sem sobrepor nada ocupado. Escolhe espalhando: o primeiro livre de
 * cada dia; se faltar, o segundo de cada dia, e assim por diante. Em ordem de data.
 */
export function horariosLivres(p: {
  agora: Date
  fuso: string
  ocupados: readonly Intervalo[]
  config: ConfigAgenda
}): Intervalo[] {
  const c = p.config
  validarConfigAgenda(c)
  const minimo = p.agora.getTime() + c.antecedenciaMin * 60_000
  const ocupados = p.ocupados.map((o) => [Date.parse(o.inicio), Date.parse(o.fim)] as const)
  const livre = (i: number, f: number) => !ocupados.some(([oi, of]) => i < of && oi < f)

  const porDia: Intervalo[][] = []
  for (const data of diasAtendidos(p.agora, p.fuso, c)) {
    const doDia: Intervalo[] = []
    for (const faixa of [...c.faixas].sort((a, b) => minutos(a.inicio) - minutos(b.inicio))) {
      const fimFaixa = paraUtc(p.fuso, data, faixa.fim).getTime()
      let t = paraUtc(p.fuso, data, faixa.inicio).getTime()
      for (; t + c.duracaoMin * 60_000 <= fimFaixa; t += c.duracaoMin * 60_000) {
        const f = t + c.duracaoMin * 60_000
        if (t >= minimo && livre(t, f)) {
          doDia.push({ inicio: new Date(t).toISOString(), fim: new Date(f).toISOString() })
        }
      }
    }
    if (doDia.length) porDia.push(doDia)
  }

  const escolhidos: Intervalo[] = []
  for (let rodada = 0; escolhidos.length < c.quantos; rodada++) {
    const desta = porDia.map((d) => d[rodada]).filter((x): x is Intervalo => !!x)
    if (!desta.length) break
    escolhidos.push(...desta.slice(0, c.quantos - escolhidos.length))
  }
  return escolhidos.sort((a, b) => a.inicio.localeCompare(b.inicio))
}

const DIAS_DA_SEMANA = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']

/** "quinta, 17/12, às 9h" / "terça, 15/12, às 14h30", no fuso da conta. */
export function descreverHorario(iso: string, fuso: string): string {
  const p = partes(fuso, new Date(iso))
  const dd = String(p.dia).padStart(2, '0')
  const mm = String(p.mes).padStart(2, '0')
  const hora = p.minuto ? `${p.hora}h${String(p.minuto).padStart(2, '0')}` : `${p.hora}h`
  return `${DIAS_DA_SEMANA[p.semana - 1]}, ${dd}/${mm}, às ${hora}`
}
