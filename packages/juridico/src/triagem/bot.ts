/**
 * Conversa do bot do WhatsApp por cima do motor de diálogo: o que muda em relação à demo.
 *
 * - A pessoa manda a primeira mensagem. Se ela já diz o assunto ("tô grávida"), o bot
 *   cumprimenta, avisa sobre a LGPD e já faz a primeira pergunta do fluxo.
 * - Se o nome do perfil do WhatsApp não serve, o bot pergunta o nome antes de tudo.
 * - Depois do desfecho, a primeira mensagem recebe um aviso e a conversa passa para a
 *   equipe (o bot se cala).
 *
 * Funções puras: o app (apps/web/lib/bot) guarda o estado, chama a IA quando
 * `entendeu = false` e grava no CRM a partir dos `eventos`.
 */
import {
  iniciarDialogo,
  responderDialogo,
  type ConfigTriagem,
  type EstadoDialogo,
  type Leitura,
  type PerguntaAberta,
  type TextosFim,
} from './dialogo'
import { descreverHorario, type Intervalo } from '../agenda/horarios'
import {
  AGENDA,
  balaoDeAbertura,
  BOAS_VINDAS,
  DESFECHO_PLANEJAMENTO,
  INTRO_FLUXO,
  PERGUNTA_ASSUNTO,
  REUNIAO,
  saudacao,
  WHATSAPP,
} from './mensagens'
import { interpretarEscolha, type Interpretacao, type OpcaoTexto } from './interpretar'
import { detectarFluxo, normalizar, type Fluxo } from './palavras-chave'

type Baloes = readonly string[]

/** O que o bot diz depois do desfecho e quando o motor falha. */
export const FIM_WHATSAPP: TextosFim = {
  encerrada: WHATSAPP.depoisDoDesfecho,
  erro: WHATSAPP.erroInterno,
}

export interface EstadoBot {
  versao: 1
  /**
   * - `nome`: esperando a pessoa dizer o nome;
   * - `triagem`: motor de diálogo conduzindo (inclusive já com desfecho);
   * - `agenda`: triagem com desfecho "marcar reunião", esperando a pessoa escolher o horário;
   * - `equipe`: a conversa passou para a equipe; o bot não fala mais.
   */
  etapa: 'nome' | 'triagem' | 'agenda' | 'equipe'
  nome: string | null
  tentativasNome: number
  /** Primeira mensagem, guardada enquanto o bot pergunta o nome (se ela já disse o assunto). */
  pendente: string | null
  dialogo: EstadoDialogo | null
  /** Horários oferecidos (etapa `agenda`). Ausente em estados de antes de 16/12. */
  agenda?: EstadoAgenda | null
  /** A Deyzi já marcou a reunião pela agenda (depois do desfecho não pede o horário). */
  reuniaoMarcada?: boolean
}

export interface EstadoAgenda {
  horarios: Intervalo[]
  /** Fuso da conta, para escrever os horários. */
  fuso: string
  falhas: number
  /** Horário já escolhido; esperando o e-mail para o convite. */
  escolhido?: Intervalo | null
  /** E-mail já informado (reoferta depois de horário ocupado: não pergunta de novo). */
  email?: string
}

/** O que mudou neste passo e o app precisa gravar no CRM. */
export interface EventosBot {
  /** A pessoa disse o nome agora. */
  nome?: string
  /** O assunto foi escolhido agora: o app abre a triagem e o atendimento. */
  fluxo?: Fluxo
  /** A triagem acabou agora (desfecho do motor ou erro). */
  concluiu?: true
  /** A conversa passa para a equipe agora. */
  passouParaEquipe?: true
  /** A pessoa escolheu um horário: o app confere no Google e cria o evento. */
  horarioEscolhido?: Intervalo
  /** E-mail para o convite (ausente: "não tenho" ou não entendido duas vezes). */
  email?: string
  /** Nenhum horário serviu: o app cria a tarefa para a equipe combinar outro. */
  semHorario?: true
}

export interface PassoBot {
  estado: EstadoBot
  baloes: Baloes
  /** `false` quando o bot não entendeu e vai perguntar de novo (vale tentar a IA). */
  entendeu: boolean
  /** Pergunta do motor em aberto; `null` fora da triagem ou depois do desfecho. */
  pergunta: PerguntaAberta | null
  leitura: Leitura | null
  eventos: EventosBot
}

/* ---------------------------------- Nome ---------------------------------- */

const NAO_E_NOME = new Set([
  'oi',
  'ola',
  'oie',
  'bom',
  'boa',
  'dia',
  'tarde',
  'noite',
  'sim',
  'nao',
  'ok',
  'eu',
  'cliente',
  'usuario',
  'whatsapp',
  'teste',
  'quero',
  'preciso',
  'gravida',
  'maternidade',
  'autismo',
  'bpc',
  'loas',
  'planejamento',
  'aposentadoria',
])

const PREFIXOS_NOME =
  /^(?:(?:oi|ola|bom dia|boa tarde|boa noite)[,!. ]+)?(?:meu nome (?:e|eh)|me chamo|eu me chamo|eu sou (?:a|o)?|sou (?:a|o)?|aqui (?:e|eh) (?:a|o)?|pode me chamar de|e|eh)\s+/

/**
 * Nome aproveitável do perfil do WhatsApp ou da resposta da pessoa: só letras, de 1 a 4
 * palavras, sem número. Devolve o nome limpo (iniciais maiúsculas) ou `null`.
 */
export function nomeUtilizavel(texto: string | null | undefined): string | null {
  if (!texto) return null
  if (/\d/.test(texto)) return null
  const original = texto
    .normalize('NFC')
    .replace(/[^\p{L}\s'-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  // Tira "meu nome é", "sou a"... comparando sem acento, mas devolve o texto com acento.
  const semAcento = normalizar(original)
  const prefixo = PREFIXOS_NOME.exec(semAcento)
  const limpo = (prefixo ? original.slice(prefixo[0].length) : original).trim()
  const palavras = limpo.split(' ').filter(Boolean)
  if (!palavras.length || palavras.length > 4) return null
  if (palavras.some((p) => NAO_E_NOME.has(normalizar(p)))) return null
  if (limpo.replace(/[^\p{L}]/gu, '').length < 2) return null
  return palavras
    .map((p) =>
      palavras.length > 1 && /^(da|das|de|do|dos|e)$/i.test(p)
        ? p.toLowerCase()
        : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase(),
    )
    .join(' ')
    .slice(0, 60)
}

/* ------------------------------- Passo a passo ------------------------------- */

function semPergunta(estado: EstadoBot, baloes: Baloes, eventos: EventosBot = {}): PassoBot {
  return { estado, baloes, entendeu: true, pergunta: null, leitura: null, eventos }
}

/**
 * Abre a triagem num balão só (recepção de 21/12): cumprimento, o assunto (ou a 1ª pergunta,
 * se a mensagem já diz o assunto) e o aviso LGPD na última linha.
 */
function abrir(
  base: EstadoBot,
  texto: string | null,
  config: ConfigTriagem,
  primeiroBalao: string | null,
  eventos: EventosBot,
): PassoBot {
  const inicio = iniciarDialogo(config)
  // primeiroBalao: null = início normal (saudação com o nome); texto = no lugar da saudação
  // ("Prazer, Maria!"); '' = sem cumprimento (o bot já cumprimentou ao pedir o nome).
  const cumprimento =
    primeiroBalao === null ? saudacao(config.nomeEscritorio, base.nome) : primeiroBalao
  const fluxo = texto ? detectarFluxo(texto) : null
  if (texto && fluxo) {
    const p = responderDialogo(inicio.estado, texto, config, FIM_WHATSAPP)
    // O motor devolve "Certo, salário-maternidade! <1ª pergunta>"; aqui a pessoa já disse o
    // assunto, então troca pelo "Vou te ajudar com…".
    const [primeiro = '', ...resto] = p.baloes
    const corpo = primeiro.replace(BOAS_VINDAS[fluxo][0]!, INTRO_FLUXO[fluxo])
    return {
      estado: { ...base, etapa: 'triagem', pendente: null, dialogo: p.estado },
      baloes: [balaoDeAbertura(cumprimento, corpo), ...resto],
      entendeu: true,
      pergunta: p.pergunta,
      leitura: p.leitura,
      eventos: { ...eventos, fluxo: p.estado.fluxo ?? undefined },
    }
  }
  return {
    estado: { ...base, etapa: 'triagem', pendente: null, dialogo: inicio.estado },
    baloes: [balaoDeAbertura(cumprimento, PERGUNTA_ASSUNTO)],
    entendeu: true,
    pergunta: inicio.pergunta,
    leitura: null,
    eventos,
  }
}

/**
 * Primeira mensagem de um contato novo. `nomeWhatsapp` é o nome do perfil (pushName).
 * `texto` pode ser `null` (a primeira mensagem foi um áudio ou uma foto).
 */
export function comecarBot(
  texto: string | null,
  nomeWhatsapp: string | null,
  config: ConfigTriagem,
): PassoBot {
  const nome = nomeUtilizavel(nomeWhatsapp)
  const base: EstadoBot = {
    versao: 1,
    etapa: 'nome',
    nome,
    tentativasNome: 0,
    pendente: null,
    dialogo: null,
  }
  if (!nome) {
    return semPergunta(
      { ...base, pendente: texto && detectarFluxo(texto) ? texto : null },
      WHATSAPP.pedirNome(config.nomeEscritorio),
    )
  }
  return abrir(base, texto, config, null, {})
}

/** Uma mensagem (ou várias juntas) da pessoa, depois da primeira. */
export function responderBot(estado: EstadoBot, texto: string, config: ConfigTriagem): PassoBot {
  if (estado.etapa === 'equipe') return semPergunta(estado, [])
  if (estado.etapa === 'agenda' && estado.agenda)
    return responderAgenda(estado, estado.agenda, texto)

  if (estado.etapa === 'nome' || !estado.dialogo) {
    const nome = nomeUtilizavel(texto)
    if (nome) {
      return abrir({ ...estado, nome }, estado.pendente, config, WHATSAPP.agradecerNome(nome), {
        nome,
      })
    }
    if (estado.tentativasNome < 1) {
      return {
        ...semPergunta({ ...estado, tentativasNome: estado.tentativasNome + 1 }, []),
        baloes: WHATSAPP.pedirNomeDeNovo,
        entendeu: false,
      }
    }
    // Segunda resposta que não parece nome: segue sem o nome (a equipe pergunta depois).
    // Se a resposta já diz o assunto, vale como a primeira mensagem.
    return abrir(estado, estado.pendente ?? texto, config, '', {})
  }

  const antes = estado.dialogo
  if (antes.encerrada) {
    // Primeira mensagem depois do desfecho: avisa e passa para a equipe. No planejamento a
    // pessoa acabou de dizer o dia e o horário que prefere.
    const aviso =
      antes.fluxo === 'planejamento' && !estado.reuniaoMarcada
        ? WHATSAPP.depoisDoPlanejamento
        : FIM_WHATSAPP.encerrada
    return semPergunta({ ...estado, etapa: 'equipe' }, aviso, {
      passouParaEquipe: true,
    })
  }

  const p = responderDialogo(antes, texto, config, FIM_WHATSAPP)
  const eventos: EventosBot = {}
  if (!antes.fluxo && p.estado.fluxo) eventos.fluxo = p.estado.fluxo
  if (p.estado.encerrada) eventos.concluiu = true
  return {
    estado: { ...estado, dialogo: p.estado },
    baloes: p.estado.encerrada ? comNome(p.baloes, estado.nome) : p.baloes,
    entendeu: p.entendeu,
    pergunta: p.pergunta,
    leitura: p.leitura,
    eventos,
  }
}

/** Mídia sem texto que dê para ler (áudio sem transcrição, foto, documento). */
export type MidiaSemTexto = 'audio_sem_transcricao' | 'audio_nao_entendido' | 'arquivo'

/** O que o bot responde quando o lote só tem mídia sem texto. */
export function baloesDeMidia(midias: readonly MidiaSemTexto[]): Baloes {
  if (midias.includes('audio_sem_transcricao')) return WHATSAPP.audioSemTranscricao
  if (midias.includes('audio_nao_entendido')) return WHATSAPP.audioNaoEntendido
  return WHATSAPP.midiaRecebida
}

/** Passa a conversa para a equipe (erro do sistema ou falha ao gravar). */
export function passarParaEquipe(estado: EstadoBot | null): EstadoBot {
  return {
    versao: 1,
    nome: null,
    tentativasNome: 0,
    pendente: null,
    dialogo: null,
    ...estado,
    etapa: 'equipe',
  }
}

/* ---------------------------------- Agenda ---------------------------------- */

/** Avisos de "a equipe vai te chamar" que saem quando a Deyzi já oferece horários. */
const AVISOS_DE_CONTATO = new Set<string>([
  REUNIAO,
  ...DESFECHO_PLANEJAMENTO.planejamento_previdenciario.slice(-1),
])

/** O aviso pode ter ganhado o nome da pessoa ("Obrigada, Maria!"). */
function ehAvisoDeContato(b: string): boolean {
  return (
    AVISOS_DE_CONTATO.has(b) || AVISOS_DE_CONTATO.has(b.replace(/^Obrigada, [^!]+!/, 'Obrigada!'))
  )
}

/** Põe o primeiro nome no "Obrigada!" do fechamento do planejamento. */
function comNome(baloes: Baloes, nome: string | null): Baloes {
  const primeiro = nome?.trim().split(/\s+/)[0]
  if (!primeiro) return baloes
  const aviso = DESFECHO_PLANEJAMENTO.planejamento_previdenciario.at(-1)
  return baloes.map((b) => (b === aviso ? b.replace(/^Obrigada!/, `Obrigada, ${primeiro}!`) : b))
}

function listaDeHorarios(horarios: readonly Intervalo[], fuso: string): string {
  return [
    ...horarios.map((h, i) => `${i + 1} - ${descreverHorario(h.inicio, fuso)}`),
    `${horarios.length + 1} - ${AGENDA.nenhum}`,
  ].join('\n')
}

function perguntaAgenda(a: EstadoAgenda): PerguntaAberta {
  const lista = listaDeHorarios(a.horarios, a.fuso)
  return { passo: 'AG', baloes: [lista], esperado: { tipo: 'escolha', lista } }
}

export interface OfertaAgenda {
  horarios: readonly Intervalo[]
  fuso: string
  /** Como a Deyzi chama o advogado ("o Dr. Antonio"). */
  nomeAdvogado: string
}

/**
 * Desfecho "marcar reunião" com a agenda conectada: troca o aviso de contato pela frase
 * chamativa e pelos horários livres. Sem horário livre, o passo segue como está.
 */
export function oferecerAgenda(passo: PassoBot, fluxo: Fluxo, oferta: OfertaAgenda): PassoBot {
  if (!oferta.horarios.length) return passo
  const agenda: EstadoAgenda = { horarios: [...oferta.horarios], fuso: oferta.fuso, falhas: 0 }
  return {
    ...passo,
    estado: { ...passo.estado, etapa: 'agenda', agenda },
    baloes: [
      ...passo.baloes.filter((b) => !ehAvisoDeContato(b)),
      AGENDA.chamativa[fluxo],
      AGENDA.oferta(oferta.nomeAdvogado),
      listaDeHorarios(agenda.horarios, agenda.fuso),
    ],
    pergunta: perguntaAgenda(agenda),
  }
}

const RE_NENHUM =
  /\b(nenhum|nenhuma|nao (da|posso|consigo|serve|tenho)|outro (dia|horario)|outra (data|hora))\b/

/** Número do horário, ou o dia da semana quando só um horário oferecido cai nele ("quinta"). */
function opcoesDeHorario(a: EstadoAgenda): OpcaoTexto<number | 'nenhum'>[] {
  const opcoes: OpcaoTexto<number | 'nenhum'>[] = a.horarios.map((h, i) => {
    const dia = normalizar(descreverHorario(h.inicio, a.fuso).split(',')[0]!)
    return { valor: i, palavras: new RegExp(`\\b${dia}\\b`) }
  })
  return [...opcoes, { valor: 'nenhum', palavras: RE_NENHUM }]
}

const RE_EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}/i
const RE_SEM_EMAIL = /\b(nao (tenho|uso|possuo|sei)|sem e-?mail|nenhum)\b|^\s*nao\s*$/

/** E-mail para o convite. Sem e-mail ("não tenho" ou 2 tentativas): marca do mesmo jeito. */
function responderEmail(
  estado: EstadoBot,
  a: EstadoAgenda,
  horario: Intervalo,
  texto: string,
): PassoBot {
  const email = RE_EMAIL.exec(texto.trim())?.[0]?.toLowerCase()
  if (email && email.length <= 254) {
    return semPergunta(estado, [], { horarioEscolhido: horario, email })
  }
  if (RE_SEM_EMAIL.test(normalizar(texto)) || a.falhas >= 1) {
    return semPergunta(estado, [], { horarioEscolhido: horario })
  }
  // Sem IA aqui (pergunta nula): e-mail se copia, não se interpreta.
  return {
    estado: { ...estado, agenda: { ...a, falhas: a.falhas + 1 } },
    baloes: AGENDA.emailNaoEntendi,
    entendeu: false,
    pergunta: null,
    leitura: null,
    eventos: {},
  }
}

const DIA_DA_SEMANA: [RegExp, string][] = [
  [/\bseg(unda)?\b/, 'segunda'],
  [/\bter(ca)?\b/, 'terca'],
  [/\bqua(rta)?\b/, 'quarta'],
  [/\bqui(nta)?\b/, 'quinta'],
  [/\bsex(ta)?\b/, 'sexta'],
  [/\bsab(ado)?\b/, 'sabado'],
  [/\bdom(ingo)?\b/, 'domingo'],
]

/**
 * Horário dito do jeito da pessoa (21/12): "terça às 10", "quinta 14h30", "dia 17 às 9".
 * Filtra os horários oferecidos pelo dia da semana, pela data e pela hora; vale só se sobrar um.
 */
function horarioPorTexto(texto: string, a: EstadoAgenda): number | null {
  const t = normalizar(texto)
  if (/^\s*\d{1,2}\s*$/.test(t)) return null // só o número da opção: fica com a lista
  const descritos = a.horarios.map((h) => {
    const d = normalizar(descreverHorario(h.inicio, a.fuso)) // "terca, 15/12, as 14h30"
    const m = /^(\S+), (\d{2})\/(\d{2}), as (\d{1,2})h(\d{2})?$/.exec(d)
    return m
      ? { dia: m[1]!, data: Number(m[2]), hora: Number(m[4]), minuto: Number(m[5] ?? 0) }
      : null
  })
  let candidatos = descritos.map((_, i) => i).filter((i) => descritos[i])
  let filtrou = false
  const semana = DIA_DA_SEMANA.find(([re]) => re.test(t))?.[1]
  if (semana) {
    candidatos = candidatos.filter((i) => descritos[i]!.dia === semana)
    filtrou = true
  }
  const data = /\b(?:dia\s+)?(\d{1,2})\/(\d{1,2})\b|\bdia\s+(\d{1,2})\b/.exec(t)
  if (data) {
    const dia = Number(data[1] ?? data[3])
    candidatos = candidatos.filter((i) => descritos[i]!.data === dia)
    filtrou = true
  }
  const hora =
    /\b(?:as|a)\s+(\d{1,2})(?:\s*h|:)?\s*(\d{2})?\b/.exec(t) ??
    /\b(\d{1,2})\s*(?:h|:|horas?)\s*(\d{2})?\b/.exec(t)
  if (hora) {
    const h = Number(hora[1])
    const min = Number(hora[2] ?? 0)
    candidatos = candidatos.filter(
      (i) => descritos[i]!.hora === h && (!hora[2] || descritos[i]!.minuto === min),
    )
    filtrou = true
  }
  return filtrou && candidatos.length === 1 ? candidatos[0]! : null
}

function responderAgenda(estado: EstadoBot, a: EstadoAgenda, texto: string): PassoBot {
  if (a.escolhido) return responderEmail(estado, a, a.escolhido, texto)
  const porTexto = horarioPorTexto(texto, a)
  const r: Interpretacao<number | 'nenhum'> =
    porTexto !== null
      ? { tipo: 'ok', valor: porTexto }
      : interpretarEscolha(texto, opcoesDeHorario(a))
  if (r.tipo === 'ok' && r.valor !== 'nenhum' && a.email) {
    return semPergunta(estado, [], { horarioEscolhido: a.horarios[r.valor]!, email: a.email })
  }
  if (r.tipo === 'ok' && r.valor !== 'nenhum') {
    const agenda: EstadoAgenda = { ...a, escolhido: a.horarios[r.valor]!, falhas: 0 }
    return {
      estado: { ...estado, agenda },
      baloes: AGENDA.pedirEmail,
      entendeu: true,
      pergunta: null,
      leitura: null,
      eventos: {},
    }
  }
  if (
    (r.tipo === 'ok' && r.valor === 'nenhum') ||
    RE_NENHUM.test(normalizar(texto)) ||
    a.falhas >= 2
  ) {
    return semPergunta({ ...estado, etapa: 'triagem', agenda: null }, AGENDA.semHorario, {
      semHorario: true,
    })
  }
  const agenda = { ...a, falhas: a.falhas + 1 }
  return {
    estado: { ...estado, agenda },
    baloes: [AGENDA.naoEntendi, listaDeHorarios(a.horarios, a.fuso)],
    entendeu: false,
    pergunta: perguntaAgenda(agenda),
    leitura: null,
    eventos: {},
  }
}

/** O evento foi criado no Google: confirma e volta à etapa de triagem encerrada. */
export function confirmarReuniao(
  estado: EstadoBot,
  horario: Intervalo,
  link: string | null,
  comEmail = false,
): { estado: EstadoBot; baloes: Baloes } {
  const fuso = estado.agenda?.fuso ?? 'America/Manaus'
  return {
    estado: { ...estado, etapa: 'triagem', agenda: null, reuniaoMarcada: true },
    baloes: AGENDA.confirmada(descreverHorario(horario.inicio, fuso), link, comEmail),
  }
}

/**
 * O horário escolhido foi ocupado entre a oferta e a escolha: oferece os livres de novo.
 * Sem nenhum livre, a equipe combina outro horário (`semHorario`).
 */
export function reoferecerAgenda(
  estado: EstadoBot,
  horarios: readonly Intervalo[],
  email?: string,
): PassoBot {
  const fuso = estado.agenda?.fuso ?? 'America/Manaus'
  if (!horarios.length) {
    return semPergunta(
      { ...estado, etapa: 'triagem', agenda: null },
      [...AGENDA.ocupadoSemOutros, ...AGENDA.semHorario],
      { semHorario: true },
    )
  }
  const agenda: EstadoAgenda = {
    horarios: [...horarios],
    fuso,
    falhas: 0,
    ...(email ? { email } : {}),
  }
  return {
    estado: { ...estado, etapa: 'agenda', agenda },
    baloes: [...AGENDA.ocupado, listaDeHorarios(agenda.horarios, fuso)],
    entendeu: true,
    pergunta: perguntaAgenda(agenda),
    leitura: null,
    eventos: {},
  }
}
