// Assistente, camada 1 (E21, 27/12): entende os comandos do escritório sem IA. Puro: devolve o
// comando com os pedaços (cliente, data, etapa...); quem procura o cliente e executa é a tela.

export type Comando =
  | {
      tipo: 'tarefa'
      titulo: string
      cliente: string | null
      data: string | null
      hora: string | null
    }
  | { tipo: 'mover'; cliente: string; etapa: string }
  | { tipo: 'desqualificar'; cliente: string; motivo: string }
  | { tipo: 'nota'; cliente: string; texto: string }
  | { tipo: 'abrir'; cliente: string }
  | { tipo: 'processo'; cliente: string | null }
  | { tipo: 'agenda'; data: string }
  | { tipo: 'tarefas'; filtro: 'hoje' | 'atrasadas' | 'proximas' }
  | { tipo: 'leads'; periodo: 'hoje' | 'semana' | 'mes'; beneficio: string | null }
  | { tipo: 'conversas' }
  | { tipo: 'publicacoes' }
  | { tipo: 'ajuda' }
  | { tipo: 'desconhecido' }

export interface Contexto {
  /** Hoje no fuso da conta, AAAA-MM-DD. */
  hoje: string
  /** Nomes das etapas do funil (para "mova ... para Qualificado"). */
  etapas: readonly string[]
  /** Nomes dos benefícios (para "leads de BPC"). */
  beneficios: readonly string[]
  /** Motivos de perda (para "desqualificar ..., não respondeu"). */
  motivos: readonly string[]
}

/** Minúsculas, sem acento, espaços simples. */
export function normalizar(t: string): string {
  return t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

// ── Datas e horas ───────────────────────────────────────────────────────────────────────────

const DIA_MS = 86_400_000
const SEMANA = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado']

function somarDias(hoje: string, n: number): string {
  return new Date(Date.parse(`${hoje}T12:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10)
}

function diaDaSemana(hoje: string): number {
  return new Date(`${hoje}T12:00:00Z`).getUTCDay()
}

function valida(a: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(a, m - 1, d))
  if (dt.getUTCFullYear() !== a || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return dt.toISOString().slice(0, 10)
}

interface Pedaco<T> {
  valor: T
  /** Texto sem o pedaço reconhecido. */
  resto: string
}

/**
 * Data no texto: "hoje", "amanhã", "depois de amanhã", "segunda", "dia 3", "03/01",
 * "03/01/2027", "daqui a 2 semanas", "semana que vem". Datas sem ano vão para a próxima
 * ocorrência (a partir de hoje).
 */
export function lerData(texto: string, hoje: string): Pedaco<string> | null {
  const n = normalizar(texto)
  const tirar = (re: RegExp) => texto.replace(re, ' ').replace(/\s+/g, ' ').trim()
  const regras: [RegExp, (m: RegExpMatchArray) => string | null][] = [
    [
      /\b(?:(?:no|em|para|pra|ate|dia)\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/,
      (m) => {
        const d = Number(m[1])
        const mes = Number(m[2])
        if (m[3]) {
          const a = Number(m[3].length === 2 ? `20${m[3]}` : m[3])
          return valida(a, mes, d)
        }
        const ano = Number(hoje.slice(0, 4))
        const esta = valida(ano, mes, d)
        if (!esta) return null
        return esta >= hoje ? esta : valida(ano + 1, mes, d)
      },
    ],
    [/\bdepois de amanha\b/, () => somarDias(hoje, 2)],
    [/\b(?:para |pra |ate )?amanha\b/, () => somarDias(hoje, 1)],
    [/\b(?:para |pra |ate )?hoje\b/, () => hoje],
    [
      /\bdaqui a (\d{1,2}|uma|um|duas|dois|tres) (dias?|semanas?|mes|meses)\b/,
      (m) => {
        const q = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3 }[m[1]!] ?? Number(m[1])
        const u = m[2]!.startsWith('dia') ? 1 : m[2]!.startsWith('semana') ? 7 : 30
        return somarDias(hoje, q * u)
      },
    ],
    [/\b(?:na )?(?:semana que vem|proxima semana)\b/, () => somarDias(hoje, 7)],
    [
      /\b(?:(?:na|no|para|pra|ate)\s+)?(?:(?:proxima|proximo)\s+)?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?(?:\s+que vem)?\b/,
      (m) => {
        const alvo = SEMANA.indexOf(m[1]!)
        let dif = (alvo - diaDaSemana(hoje) + 7) % 7
        if (dif === 0) dif = 7
        return somarDias(hoje, dif)
      },
    ],
    [
      /\b(?:no |para o |pra |ate o )?dia (\d{1,2})\b(?!\s*\/)/,
      (m) => {
        const d = Number(m[1])
        const a = Number(hoje.slice(0, 4))
        const mes = Number(hoje.slice(5, 7))
        const esta = valida(a, mes, d)
        if (esta && esta >= hoje) return esta
        return mes === 12 ? valida(a + 1, 1, d) : valida(a, mes + 1, d)
      },
    ],
  ]
  for (const [re, f] of regras) {
    const m = n.match(re)
    if (!m) continue
    const valor = f(m)
    if (!valor) continue
    // Tira o mesmo trecho do texto original (mesma posição, já que normalizar não muda tamanho
    // além de espaços): reaplica a regra no texto sem acento por posição.
    const ini = m.index!
    const fim = ini + m[0].length
    const original = mapearTrecho(texto, ini, fim)
    return { valor, resto: original !== null ? cortar(texto, original) : tirar(re) }
  }
  return null
}

/** Posições no texto normalizado → no original (normalizar só tira acento e junta espaço). */
function mapearTrecho(texto: string, ini: number, fim: number): [number, number] | null {
  const mapa: number[] = []
  let anteriorEspaco = true
  const t = texto.trim()
  const desloc = texto.indexOf(t)
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!
    if (/\s/.test(c)) {
      if (anteriorEspaco) continue
      anteriorEspaco = true
    } else anteriorEspaco = false
    // Letras com acento viram 1 letra no normalizado: um índice por caractere do original.
    mapa.push(i + desloc)
  }
  if (ini >= mapa.length) return null
  const a = mapa[ini]!
  const b = fim - 1 < mapa.length ? mapa[fim - 1]! + 1 : texto.length
  return [a, b]
}

function cortar(texto: string, [a, b]: [number, number]): string {
  return `${texto.slice(0, a)} ${texto.slice(b)}`.replace(/\s+/g, ' ').trim()
}

/** Hora no texto: "14h", "14h30", "às 9", "9:30", "14 horas". */
export function lerHora(texto: string): Pedaco<string> | null {
  const n = normalizar(texto)
  const re = /\b(?:as |a |ate as |pelas )?(\d{1,2})(?:(?::|h)(\d{2})|h| horas?)\b|\bas (\d{1,2})\b/
  const m = n.match(re)
  if (!m) return null
  const h = Number(m[1] ?? m[3])
  const min = Number(m[2] ?? 0)
  if (h > 23 || min > 59) return null
  const pos = mapearTrecho(texto, m.index!, m.index! + m[0].length)
  return {
    valor: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`,
    resto: pos ? cortar(texto, pos) : texto,
  }
}

// ── Nomes, etapas, motivos ──────────────────────────────────────────────────────────────────

/** Melhor item da lista para o texto (igual, começa com, contém; ignorando acento e caixa). */
export function escolher(texto: string, lista: readonly string[]): string | null {
  const t = normalizar(texto)
  if (!t) return null
  const itens = lista.map((x) => ({ x, n: normalizar(x) }))
  return (
    itens.find((i) => i.n === t)?.x ??
    itens.find((i) => i.n.startsWith(t) || t.startsWith(i.n))?.x ??
    itens.find((i) => i.n.includes(t) || t.includes(i.n))?.x ??
    null
  )
}

/** Tira artigos e pontuação das pontas de um nome ("a Maria Souza," → "Maria Souza"). */
function limparNome(t: string): string {
  return t
    .replace(/^[\s,.:;-]+|[\s,.:;!?-]+$/g, '')
    .replace(/^(?:(?:o|a|do|da|de|pro|pra|para|ao|à|na|no|cliente|ficha)\s+)+/i, '')
    .replace(/\s+(?:e|,)\s*$/i, '')
    .trim()
}

function maiuscula(t: string): string {
  return t ? t[0]!.toUpperCase() + t.slice(1) : t
}

// ── Interpretação ───────────────────────────────────────────────────────────────────────────

const VERBOS_TAREFA =
  /^(?:(?:por favor|pf|bot|assistente)[,\s]+)?(?:coloque|coloca|cria|crie|criar|adicione|adiciona|agende|marque|marca|poe|ponha|bota|anote uma tarefa|lembrar|lembre|lembra|me lembre|tarefa|lembrete)\b/

/**
 * Comando a partir da frase. Ordem: ações (desqualificar, anotar, mover, tarefa), consultas
 * (processo, agenda, tarefas, leads, conversas, publicações, ajuda) e, por último, um nome
 * sozinho vira "abrir ficha".
 */
export function interpretar(frase: string, ctx: Contexto): Comando {
  const texto = frase.trim().replace(/\s+/g, ' ')
  const n = normalizar(texto)
  if (!n) return { tipo: 'desconhecido' }

  // "pegue o cliente Fulano e ..." / "cliente Fulano, ..." — o nome vem explícito.
  let clienteExplicito: string | null = null
  let corpo = texto
  const mc = texto.match(
    /^(?:(?:bot|assistente|por favor|pf)[,\s]+)?(?:pegue?|pega|abra|abre|para|pra)?\s*(?:o|a)?\s*client[ea]\s+(.+?)(?:\s+e\s+|,\s*)(.+)$/i,
  )
  if (mc) {
    clienteExplicito = limparNome(mc[1]!)
    corpo = mc[2]!
  }
  const nc = normalizar(corpo)

  // Desqualificar
  let m = corpo.match(
    /^(?:desqualifi\w+|descart\w+|desqualificar)\s+(.+?)(?:\s*[,:;-]\s*|\s+(?:porque|pois|motivo:?)\s+)(.+)$/i,
  )
  if (m || /^(?:desqualifi|descart)/.test(nc)) {
    const nome = m ? m[1]! : corpo.replace(/^\S+\s*/, '')
    const motivoTexto = m ? m[2]!.trim() : ''
    const motivo =
      (motivoTexto && escolher(motivoTexto, ctx.motivos)) ||
      (motivoTexto ? `Outro: ${motivoTexto}` : (ctx.motivos.at(-1) ?? 'Outro'))
    const cliente = clienteExplicito ?? limparNome(nome)
    if (cliente) return { tipo: 'desqualificar', cliente, motivo }
  }

  // Anotar: "anota na Carla: mandou o laudo"
  m = corpo.match(
    /^(?:anota|anote|anotar|registra|registre|nota)\s+(?:(?:na|no|para|pra|pro|em|d[aoe])\s+)?(.+?)\s*[:–-]\s*(.+)$/i,
  )
  if (m && !/^(?:anota|anote)\s+uma\s+tarefa/i.test(corpo)) {
    return { tipo: 'nota', cliente: clienteExplicito ?? limparNome(m[1]!), texto: m[2]!.trim() }
  }

  // Mover: "mova a Maria Souza para Qualificado"
  m = corpo.match(
    /^(?:mova|mover|move|passa|passe|passar|leva|leve|levar|coloca|coloque|joga|jogue)\s+(.+?)\s+(?:para|pra|pro|em|na|no|pr[oa] etapa)\s+(.+)$/i,
  )
  if (m) {
    const etapa = escolher(m[2]!.replace(/^(?:a|o|etapa)\s+/i, ''), ctx.etapas)
    if (etapa) return { tipo: 'mover', cliente: clienteExplicito ?? limparNome(m[1]!), etapa }
  }

  // Tarefa
  if (VERBOS_TAREFA.test(nc) || (clienteExplicito && /tarefa|lembr/.test(nc))) {
    let resto = corpo
    const d = lerData(resto, ctx.hoje)
    if (d) resto = d.resto
    const h = lerHora(resto)
    if (h) resto = h.resto
    // Tira o verbo e "uma tarefa/um lembrete para/de"
    resto = resto
      .replace(/^(?:(?:por favor|pf|bot|assistente)[,\s]+)?\S+(?:\s+(?:me|uma?|nova))*\s*/i, '')
      .replace(/^(?:uma?\s+)?(?:tarefa|lembrete)\s*/i, '')
      .replace(/^(?:para|pra|de|que|:)\s+/i, '')
      .trim()
    let cliente = clienteExplicito
    let titulo = resto
    if (!cliente) {
      // "reabordar a Maria", "ligar pro João", "pedir laudo da Carla", "com o Paulo"
      const mn = resto.match(
        /^(.*?\S)\s+(?:a|o|à|ao|pro|pra|para o|para a|com o|com a|com|d[ao]|do cliente|da cliente)\s+([A-ZÀ-Ú][\p{L}'-]*(?:\s+(?:d[aoe]s?\s+)?[A-ZÀ-Ú][\p{L}'-]*)*)\s*$/u,
      )
      // Sem maiúscula ("reabordar a maria"): o último "a/o/pro/pra/com/da/do" antes de 1 a 3 palavras.
      const mm =
        mn ??
        resto.match(
          /^(.*?\S)\s+(?:a|o|pro|pra|para o|para a|com o|com a|d[ao])\s+([\p{L}'-]+(?:\s+[\p{L}'-]+){0,2})\s*$/iu,
        )
      if (mm) {
        titulo = mm[1]!
        cliente = limparNome(mm[2]!)
      }
    }
    titulo = maiuscula(titulo.replace(/[\s,.;:]+$/g, '').trim())
    if (titulo)
      return {
        tipo: 'tarefa',
        titulo,
        cliente: cliente || null,
        data: d?.valor ?? null,
        hora: h?.valor ?? null,
      }
  }

  // Processo
  if (/\bprocesso\b/.test(nc)) {
    const mp = corpo.match(/processo\s+(?:d[aoe]\s+)?(.+?)\??$/i)
    const nome =
      clienteExplicito ??
      (mp ? limparNome(mp[1]!.replace(/\b(?:como|esta|está|anda)\b/gi, '')) : '')
    return { tipo: 'processo', cliente: nome || null }
  }

  // Agenda
  if (/\b(?:agenda|reunio(?:es)?|reuniao|compromissos?)\b/.test(nc)) {
    return { tipo: 'agenda', data: lerData(corpo, ctx.hoje)?.valor ?? ctx.hoje }
  }

  // Tarefas
  if (/\btarefas?\b|\bpendencias?\b/.test(nc)) {
    const filtro = /atrasad|vencid/.test(nc)
      ? 'atrasadas'
      : /amanha|semana|proxim/.test(nc)
        ? 'proximas'
        : 'hoje'
    return { tipo: 'tarefas', filtro }
  }

  // Leads
  if (/\bleads?\b|clientes novos|novos clientes|atendimentos novos/.test(nc)) {
    const periodo = /\bhoje\b/.test(nc) ? 'hoje' : /\bmes\b/.test(nc) ? 'mes' : 'semana'
    const mb = nc.match(
      /\b(?:de|do|da|em)\s+([a-z0-9/ -]+?)(?:\s+(?:essa|esta|nesta|nessa|no|na|do|da|hoje|semana|mes)\b|\?|$)/,
    )
    const beneficio = mb ? escolher(mb[1]!, ctx.beneficios) : null
    return { tipo: 'leads', periodo, beneficio }
  }

  if (/esperando|aguardando|sem resposta|conversas?/.test(nc)) return { tipo: 'conversas' }
  if (/publica[cç]|intima[cç]|\bdjen\b|diario/.test(nc)) return { tipo: 'publicacoes' }
  if (/^(?:ajuda|help|\?|comandos)$|o que (?:voce|vc) (?:faz|sabe)|como (?:te )?uso/.test(nc))
    return { tipo: 'ajuda' }

  // Abrir ficha: "abre a ficha da Ana", "Maria Souza"
  m = corpo.match(
    /^(?:abr\w+|abre|ver|veja|mostra\w*|ficha|cliente)\s+(?:a\s+)?(?:ficha\s+)?(?:d[aoe]\s+)?(?:cliente\s+)?(.+)$/i,
  )
  if (m) return { tipo: 'abrir', cliente: limparNome(m[1]!) }
  if (clienteExplicito) return { tipo: 'abrir', cliente: clienteExplicito }
  if (/^[\p{L}'-]+(?:\s+[\p{L}'-]+){0,4}$/u.test(texto) && texto.length <= 60) {
    return { tipo: 'abrir', cliente: limparNome(texto) }
  }
  return { tipo: 'desconhecido' }
}

/** Exemplos clicáveis da ajuda (e das sugestões do painel). */
export const EXEMPLOS = [
  'Minhas tarefas de hoje',
  'Agenda de amanhã',
  'Quantos leads essa semana?',
  'Tem publicação nova?',
  'Quem está esperando resposta?',
  'Coloque uma tarefa para reabordar a Maria dia 03/01/2027',
  'Mova a Ana para Qualificado',
  'Anota na Carla: mandou o laudo hoje',
] as const
