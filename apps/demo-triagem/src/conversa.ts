/**
 * Motor de diálogo da simulação: repassa as mensagens digitadas, uma a uma, pelos
 * interpretadores de texto e pelo motor de regras real.
 *
 * Quem decide qual campo perguntar e o desfecho é sempre `desfechoMaternidade` /
 * `desfechoBpc`. Aqui só se decide COMO perguntar (texto, subperguntas de B1 e B2a)
 * e como ler a resposta digitada.
 */
import {
  desfechoBpc,
  desfechoMaternidade,
  type CampoMaternidade,
  type MembroFamilia,
  type ParcelaRenda,
  type RendaPorPartes,
  type ResultadoBpc,
  type ResultadoMaternidade,
  type RespostasBpc,
  type RespostasMaternidade,
} from '@crmcore/regras'
import type { ConfigDemo } from './config'
import {
  ehNaoSei,
  formatarMesAno,
  interpretarData,
  interpretarEscolha,
  interpretarInteiro,
  interpretarSimNao,
  interpretarValor,
  RE_NINGUEM_MAIS,
  RE_PESSOAS,
  type ContextoSimNao,
  type OpcaoTexto,
} from './interpretar'
import {
  avisoDia1,
  BOAS_VINDAS,
  BPC,
  DESFECHO_BPC,
  DESFECHO_MATERNIDADE,
  ERRO,
  ESCOLHA_FLUXO,
  ENCERRADA,
  LISTA,
  OPCOES_FLUXO,
  inicio,
  MATERNIDADE,
  NAO_ENTENDI,
} from './mensagens'
import { detectarFluxo, type Fluxo } from './palavras-chave'
import { passoBpc, passoMaternidade } from './passos'

type Baloes = readonly string[]

export interface MensagemDigitada {
  texto: string
  /** Hora mostrada no balão (HH:MM). */
  hora: string
}

export interface Balao {
  id: number
  autor: 'bot' | 'pessoa'
  texto: string
  hora: string
}

type Erro = { tipo: 'erro'; mensagem: string }

export type Leitura =
  | {
      fluxo: 'maternidade'
      respostas: RespostasMaternidade
      resultado: ResultadoMaternidade | Erro
    }
  | { fluxo: 'bpc'; respostas: RespostasBpc; resultado: ResultadoBpc | Erro }

/** Texto livre que o bot guarda para a equipe ler (não vai para o motor). */
export interface Anotacao {
  passo: string
  pergunta: string
  texto: string
}

export interface Conversa {
  baloes: Balao[]
  /** Passo do roteiro da pergunta em aberto (ou da última respondida, no desfecho). */
  passo: string
  /** `null` enquanto o fluxo não foi escolhido. */
  leitura: Leitura | null
  anotacoes: Anotacao[]
  encerrada: boolean
}

/* ------------------------------ Sessão interna ------------------------------ */

interface EstadoB1 {
  mae?: boolean
  pai?: boolean
  padrasto?: boolean
  irmaos?: number
}

type EtapaB2a =
  'trabalho' | 'trabalhoValor' | 'maisTrabalho' | 'beneficio' | 'beneficioValor' | 'maisBeneficio'

interface Sessao {
  config: ConfigDemo
  fluxo: Fluxo | null
  pediuEscolha: boolean
  mat: RespostasMaternidade
  m2Repetida: boolean
  bpc: RespostasBpc
  b1: EstadoB1
  b2a: { etapa: EtapaB2a; parcelas: ParcelaRenda[] }
  anotacoes: Anotacao[]
}

type Resposta = { tipo: 'avancar'; baloes?: Baloes } | { tipo: 'repetir'; baloes: Baloes }

interface Pergunta {
  passo: string
  baloes: Baloes
  /** `falhas`: quantas vezes seguidas o bot já não entendeu esta pergunta. */
  responder: (texto: string, falhas: number) => Resposta
}

const avancar = (baloes?: Baloes): Resposta => ({ tipo: 'avancar', baloes })
const repetir = (baloes: Baloes): Resposta => ({ tipo: 'repetir', baloes })

/**
 * Variante da mensagem de "não entendi": a 1ª na primeira falha, depois as outras
 * se alternam, para o bot nunca mandar a mesma frase duas vezes seguidas.
 */
export function variante<T>(variantes: readonly T[], falhas: number): T {
  if (variantes.length < 2 || falhas === 0) return variantes[0]!
  return variantes[1 + ((falhas - 1) % (variantes.length - 1))]!
}

const repetirVariante = (variantes: readonly Baloes[], falhas: number) =>
  repetir(variante(variantes, falhas))

/* ---------------------------- Tipos de pergunta ---------------------------- */

interface OpcoesSimNao {
  aoNaoSei?: () => Resposta
  contexto?: ContextoSimNao
}

function simNao(
  passo: string,
  baloes: Baloes,
  aplicar: (v: boolean, texto: string) => Resposta | void,
  { aoNaoSei, contexto }: OpcoesSimNao = {},
): Pergunta {
  return {
    passo,
    baloes,
    responder: (t, falhas) => {
      // Depois da 1ª falha o bot oferece "1 - sim, 2 - não"; aceita o número.
      const numero = falhas > 0 ? /^\s*([12])\s*$/.exec(t) : null
      const r = numero
        ? { tipo: 'ok' as const, valor: numero[1] === '1' }
        : interpretarSimNao(t, contexto)
      if (r.tipo === 'ok') return aplicar(r.valor, t) ?? avancar()
      if (r.tipo === 'naoSei') {
        return aoNaoSei ? aoNaoSei() : repetirVariante(NAO_ENTENDI.naoSeiSimNao, falhas)
      }
      return repetirVariante(NAO_ENTENDI.simNao, falhas)
    },
  }
}

type LimiteData = 'ate_hoje' | 'de_hoje_em_diante'

/** Lê a data; devolve o ISO e os balões de aviso, ou a resposta de repetir. */
function lerData(
  texto: string,
  hoje: string,
  limite: LimiteData,
  falhas: number,
): { iso: string; aviso?: Baloes } | Resposta | 'naoSei' | 'invalido' {
  const r = interpretarData(texto, hoje)
  if (r.tipo === 'naoSei') return 'naoSei'
  if (r.tipo === 'invalido') return 'invalido'
  if (limite === 'ate_hoje' && r.valor > hoje) {
    return repetirVariante(NAO_ENTENDI.dataFutura, falhas)
  }
  if (limite === 'de_hoje_em_diante' && r.valor < hoje) {
    return repetirVariante(NAO_ENTENDI.partoPassado, falhas)
  }
  return { iso: r.valor, aviso: 'soMes' in r ? [avisoDia1(formatarMesAno(r.valor))] : undefined }
}

function data(
  passo: string,
  baloes: Baloes,
  hoje: string,
  limite: LimiteData,
  aplicar: (iso: string) => void,
  aoNaoSei?: () => Resposta,
): Pergunta {
  return {
    passo,
    baloes,
    responder: (t, falhas) => {
      const r = lerData(t, hoje, limite, falhas)
      if (r === 'naoSei' && aoNaoSei) return aoNaoSei()
      if (r === 'naoSei' || r === 'invalido') return repetirVariante(NAO_ENTENDI.data, falhas)
      if ('tipo' in r) return r
      aplicar(r.iso)
      return avancar(r.aviso)
    },
  }
}

function valor(
  passo: string,
  baloes: Baloes,
  aplicar: (centavos: number) => void,
  aoNaoSei: () => Resposta,
): Pergunta {
  return {
    passo,
    baloes,
    responder: (t, falhas) => {
      const r = interpretarValor(t)
      if (r.tipo === 'naoSei') return aoNaoSei()
      if (r.tipo === 'invalido') return repetirVariante(NAO_ENTENDI.valor, falhas)
      aplicar(r.valor)
      return avancar()
    },
  }
}

function inteiro(
  passo: string,
  baloes: Baloes,
  faixa: { min: number; max: number },
  seInvalido: readonly Baloes[],
  aplicar: (n: number) => void,
): Pergunta {
  return {
    passo,
    baloes,
    responder: (t, falhas) => {
      const r = interpretarInteiro(t, faixa)
      if (r.tipo === 'naoSei') return repetirVariante(NAO_ENTENDI.naoSeiNumero, falhas)
      if (r.tipo === 'invalido') return repetirVariante(seInvalido, falhas)
      aplicar(r.valor)
      return avancar()
    },
  }
}

/** Na falha, a 2ª variante repete a lista numerada (`listaNumerada`). */
function naoEntendiEscolha(listaNumerada: string, falhas: number): Resposta {
  const v = variante(NAO_ENTENDI.escolha, falhas)
  return repetir(v === NAO_ENTENDI.escolha[1] ? [...v, listaNumerada] : v)
}

function escolha<T>(
  passo: string,
  baloes: Baloes,
  listaNumerada: string,
  opcoes: readonly OpcaoTexto<T>[],
  aplicar: (v: T) => Resposta | void,
): Pergunta {
  return {
    passo,
    baloes,
    responder: (t, falhas) => {
      const r = interpretarEscolha(t, opcoes)
      if (r.tipo !== 'ok') return naoEntendiEscolha(listaNumerada, falhas)
      return aplicar(r.valor) ?? avancar()
    },
  }
}

/* --------------------------------- Início --------------------------------- */

const OPCOES_DE_FLUXO: OpcaoTexto<Fluxo>[] = [
  { valor: 'maternidade', palavras: /maternidade|gravida|gestante|bebe|parto|nasceu/ },
  { valor: 'bpc', palavras: /autis|\bbpc\b|\bloas\b|\btea\b|espectro|crianca/ },
]

function perguntaInicio(s: Sessao): Pergunta {
  if (!s.pediuEscolha) {
    return {
      passo: 'B0',
      baloes: inicio(s.config.nomeEscritorio),
      responder: (t) => {
        const f = detectarFluxo(t)
        if (!f) {
          s.pediuEscolha = true
          return avancar()
        }
        s.fluxo = f
        return avancar(BOAS_VINDAS[f])
      },
    }
  }
  return escolha('B0', ESCOLHA_FLUXO, OPCOES_FLUXO, OPCOES_DE_FLUXO, (f) => {
    s.fluxo = f
    return avancar(BOAS_VINDAS[f])
  })
}

/* ---------------------------- Salário-maternidade ---------------------------- */

const OPCOES_SITUACAO: OpcaoTexto<'gestante' | 'nascido'>[] = [
  { valor: 'gestante', palavras: /gravida|gestante|gravidez|esperando|nao nasceu/ },
  { valor: 'nascido', palavras: /(?<!nao )(nasceu|nascido|nascida)/ },
]

const OPCOES_ATIVIDADE: OpcaoTexto<'mei' | 'autonoma' | 'rural' | 'nenhuma'>[] = [
  { valor: 'mei', palavras: /\bmei\b/ },
  { valor: 'autonoma', palavras: /autonom|conta propria|diarista|vendia|costur|faxina/ },
  { valor: 'rural', palavras: /rural|roca|lavoura|agricult|plantava|campo/ },
  { valor: 'nenhuma', palavras: /nenhum|nao trabalhava|^nao$|^n$/ },
]

const OPCOES_DEMISSAO: OpcaoTexto<'nao_demitida' | 'avulso'>[] = [
  {
    valor: 'nao_demitida',
    palavras: /ainda trabalho|trabalhando|nao fui demitida|nao sai|ainda estou|continuo|empregada/,
  },
  { valor: 'avulso', palavras: /sem registro|sem carteira|informal|bico|nao era registrad/ },
]

function perguntaMaternidade(s: Sessao, campo: CampoMaternidade): Pergunta {
  const r = s.mat
  const hoje = s.config.hoje
  const passo = passoMaternidade(campo, r)
  switch (campo) {
    case 'situacao':
      return escolha(passo, MATERNIDADE.situacao, LISTA.situacao, OPCOES_SITUACAO, (v) => {
        r.situacao = v
      })
    case 'dataPrevistaParto':
      return data(
        passo,
        s.m2Repetida ? MATERNIDADE.dataPrevistaPartoRepetida : MATERNIDADE.dataPrevistaParto,
        hoje,
        'de_hoje_em_diante',
        (v) => (r.dataPrevistaParto = v),
        () => {
          if (!s.m2Repetida) {
            s.m2Repetida = true
            return avancar()
          }
          r.dataPrevistaParto = 'nao_sabe'
          return avancar()
        },
      )
    case 'mesesGestacao':
      return inteiro(
        passo,
        MATERNIDADE.mesesGestacao,
        { min: 0, max: 9 },
        NAO_ENTENDI.meses,
        (v) => {
          r.mesesGestacao = v
        },
      )
    case 'jaTrabalhouCarteira':
      return simNao(passo, MATERNIDADE.jaTrabalhouCarteira, (v) => {
        r.jaTrabalhouCarteira = v
      })
    case 'filhoAte5Anos':
      return simNao(passo, MATERNIDADE.filhoAte5Anos, (v) => {
        r.filhoAte5Anos = v
      })
    case 'recebeuSeguroDesemprego':
      return simNao(passo, MATERNIDADE.recebeuSeguroDesemprego, (v) => {
        r.recebeuSeguroDesemprego = v
      })
    case 'dataNascimento':
      return data(passo, MATERNIDADE.dataNascimento, hoje, 'ate_hoje', (v) => {
        r.dataNascimento = v
      })
    case 'atividadeSemCarteira':
      return escolha(
        passo,
        MATERNIDADE.atividadeSemCarteira,
        LISTA.atividade,
        OPCOES_ATIVIDADE,
        (v) => {
          r.atividadeSemCarteira = v
        },
      )
    case 'anosCarteira':
      return inteiro(
        passo,
        MATERNIDADE.anosCarteira,
        { min: 0, max: 60 },
        NAO_ENTENDI.anos,
        (v) => {
          r.anosCarteira = v
        },
      )
    case 'trabalhavaNoNascimento':
      return simNao(passo, MATERNIDADE.trabalhavaNoNascimento, (v) => {
        r.trabalhavaNoNascimento = v
      })
    case 'licencaPagaPelaEmpresa':
      return simNao(passo, MATERNIDADE.licencaPagaPelaEmpresa, (v) => {
        r.licencaPagaPelaEmpresa = v
      })
    case 'saidaAntesDoNascimento':
      return {
        passo,
        baloes: MATERNIDADE.saidaAntesDoNascimento,
        responder: (t, falhas) => {
          const d = lerData(t, hoje, 'ate_hoje', falhas)
          if (d === 'naoSei') return repetirVariante(MATERNIDADE.saidaAntesNaoSei, falhas)
          if (d === 'invalido') return repetirVariante(NAO_ENTENDI.data, falhas)
          if ('tipo' in d) return d
          r.saidaAntesDoNascimento = d.iso
          // Quem decide se a data serve é o motor: se ele pedir o M7c de novo, a data não vale.
          const proximo = desfechoMaternidade(r, { hoje })
          if (proximo.tipo === 'pergunta' && proximo.campo === 'saidaAntesDoNascimento') {
            delete r.saidaAntesDoNascimento
            return repetirVariante(MATERNIDADE.saidaAntesDeNovo, falhas)
          }
          return avancar(d.aviso)
        },
      }
    case 'demissao':
      return {
        passo,
        baloes: MATERNIDADE.demissao,
        responder: (t, falhas) => {
          if (ehNaoSei(t)) {
            r.demissao = { tipo: 'nao_informou' }
            return avancar()
          }
          const d = lerData(t, hoje, 'ate_hoje', falhas)
          if (d !== 'invalido' && d !== 'naoSei') {
            if ('tipo' in d) return d
            r.demissao = { tipo: 'data', data: d.iso }
            return avancar(d.aviso)
          }
          const e = interpretarEscolha(t, OPCOES_DEMISSAO)
          if (e.tipo === 'ok') {
            r.demissao = { tipo: e.valor }
            return avancar()
          }
          return repetirVariante(MATERNIDADE.demissaoDeNovo, falhas)
        },
      }
  }
}

/* -------------------------------- BPC/LOAS -------------------------------- */

/** B1 em perguntas simples; monta o `MembroFamilia[]` do motor na última resposta. */
function perguntaB1(s: Sessao): Pergunta {
  const b = s.b1
  if (b.mae === undefined) {
    return simNao(
      'B1',
      [BPC.b1Intro, ...BPC.b1Mae],
      (v) => {
        b.mae = v
      },
      { contexto: { sim: RE_MAE_RESPONDENDO } },
    )
  }
  if (b.pai === undefined) {
    return simNao('B1', BPC.b1Pai, (v) => {
      b.pai = v
    })
  }
  if ((!b.mae || !b.pai) && b.padrasto === undefined) {
    return simNao('B1', BPC.b1Padrasto, (v) => {
      b.padrasto = v
    })
  }
  if (b.irmaos === undefined) {
    return inteiro('B1', BPC.b1Irmaos, { min: 0, max: 20 }, NAO_ENTENDI.irmaos, (v) => {
      b.irmaos = v
    })
  }
  return simNao(
    'B1',
    BPC.b1Outros,
    (outros, texto) => {
      if (outros) s.anotacoes.push({ passo: 'B1', pergunta: BPC.b1Outros[0]!, texto })
      const familia: MembroFamilia[] = []
      if (b.mae) familia.push('pai_mae')
      if (b.pai) familia.push('pai_mae')
      if (b.padrasto) familia.push('padrasto_madrasta')
      for (let i = 0; i < (b.irmaos ?? 0); i++) familia.push('irmao_solteiro')
      if (outros) familia.push('outro')
      s.bpc.familia = familia
    },
    // Quem cita pessoas ("minha mãe", "o tio") está dizendo que sim.
    { contexto: { nao: RE_NINGUEM_MAIS, sim: RE_PESSOAS } },
  )
}

/** Na pergunta da mãe, quem responde costuma ser a própria mãe ("sou eu", "moro com ele"). */
const RE_MAE_RESPONDENDO =
  /\b(sou eu|eu mesma|a mae sou eu|eu moro|moro com|moro sozinha|so eu e (ele|ela))\b/

/** B2a pessoa por pessoa: primeiro quem trabalha, depois benefícios e pensões. */
function perguntaB2a(s: Sessao): Pergunta {
  const b = s.b2a
  const concluir = (renda: RendaPorPartes): Resposta => {
    s.bpc.rendaPorPartes = renda
    return avancar()
  }
  const naoEstimou = () => concluir({ tipo: 'nao_estimou' })
  const ir = (etapa: EtapaB2a) => {
    b.etapa = etapa
  }
  const tem = (origem: ParcelaRenda['origem']) => b.parcelas.some((p) => p.origem === origem)

  switch (b.etapa) {
    case 'trabalho':
      return simNao('B2a', BPC.b2aTrabalho, (v) => ir(v ? 'trabalhoValor' : 'beneficio'), {
        aoNaoSei: naoEstimou,
      })
    case 'trabalhoValor':
      return valor(
        'B2a',
        tem('trabalho') ? BPC.b2aTrabalhoValorOutro : BPC.b2aTrabalhoValor,
        (v) => {
          b.parcelas.push({ origem: 'trabalho', valor: v })
          ir('maisTrabalho')
        },
        naoEstimou,
      )
    case 'maisTrabalho':
      return simNao('B2a', BPC.b2aMaisTrabalho, (v) => ir(v ? 'trabalhoValor' : 'beneficio'))
    case 'beneficio':
      return simNao(
        'B2a',
        BPC.b2aBeneficio,
        (v) => (v ? ir('beneficioValor') : concluir({ tipo: 'estimada', parcelas: b.parcelas })),
        { aoNaoSei: naoEstimou },
      )
    case 'beneficioValor':
      return valor(
        'B2a',
        tem('beneficio') ? BPC.b2aBeneficioValorOutro : BPC.b2aBeneficioValor,
        (v) => {
          b.parcelas.push({ origem: 'beneficio', valor: v })
          ir('maisBeneficio')
        },
        naoEstimou,
      )
    case 'maisBeneficio':
      return simNao('B2a', BPC.b2aMaisBeneficio, (v) =>
        v ? ir('beneficioValor') : concluir({ tipo: 'estimada', parcelas: b.parcelas }),
      )
  }
}

function perguntaBpc(s: Sessao, campo: keyof RespostasBpc): Pergunta {
  const r = s.bpc
  const passo = passoBpc(campo)
  switch (campo) {
    case 'familia':
      return perguntaB1(s)
    case 'rendaPorPartes':
      return perguntaB2a(s)
    case 'rendaFamiliar':
      return valor(
        passo,
        BPC.rendaFamiliar,
        (v) => (r.rendaFamiliar = v),
        () => {
          r.rendaFamiliar = 'nao_sabe'
          return avancar()
        },
      )
    case 'recebeBolsaFamilia':
      return simNao(passo, BPC.recebeBolsaFamilia, (v) => {
        r.recebeBolsaFamilia = v
      })
    case 'temLaudo':
      return simNao(passo, BPC.temLaudo, (v) => {
        r.temLaudo = v
      })
  }
}

/* ------------------------------ Passo a passo ------------------------------ */

function chamar<R>(f: () => R): R | Erro {
  try {
    return f()
  } catch (e) {
    return { tipo: 'erro', mensagem: e instanceof Error ? e.message : String(e) }
  }
}

function ler(s: Sessao): Leitura | null {
  if (s.fluxo === 'maternidade') {
    const { hoje } = s.config
    return {
      fluxo: 'maternidade',
      respostas: s.mat,
      resultado: chamar(() => desfechoMaternidade(s.mat, { hoje })),
    }
  }
  if (s.fluxo === 'bpc') {
    const { salarioMinimo } = s.config
    return {
      fluxo: 'bpc',
      respostas: s.bpc,
      resultado: chamar(() => desfechoBpc(s.bpc, { salarioMinimo })),
    }
  }
  return null
}

/** Próxima pergunta, pedida pelo motor; `null` quando há desfecho (ou erro). */
function proxima(s: Sessao, l: Leitura | null): Pergunta | null {
  if (l === null) return perguntaInicio(s)
  if (l.resultado.tipo !== 'pergunta') return null
  return l.fluxo === 'maternidade'
    ? perguntaMaternidade(s, l.resultado.campo)
    : perguntaBpc(s, l.resultado.campo)
}

function baloesFinais(l: Leitura): Baloes {
  if (l.fluxo === 'maternidade') {
    const r = l.resultado
    return r.tipo === 'desfecho' ? DESFECHO_MATERNIDADE[r.motivo] : r.tipo === 'erro' ? ERRO : []
  }
  const r = l.resultado
  return r.tipo === 'desfecho' ? DESFECHO_BPC[r.motivo] : r.tipo === 'erro' ? ERRO : []
}

/**
 * Repassa a conversa inteira a partir das mensagens digitadas. Função pura: a mesma lista
 * de mensagens sempre gera a mesma conversa.
 */
export function conversar(
  digitadas: readonly MensagemDigitada[],
  config: ConfigDemo,
  horaInicio: string,
): Conversa {
  const s: Sessao = {
    config,
    fluxo: null,
    pediuEscolha: false,
    mat: {},
    m2Repetida: false,
    bpc: {},
    b1: {},
    b2a: { etapa: 'trabalho', parcelas: [] },
    anotacoes: [],
  }
  const baloes: Balao[] = []
  const falar = (autor: Balao['autor'], textos: Baloes, hora: string) => {
    for (const texto of textos) baloes.push({ id: baloes.length, autor, texto, hora })
  }

  let leitura = ler(s)
  let pergunta = proxima(s, leitura)
  let passo = pergunta?.passo ?? ''
  let falhas = 0
  if (pergunta) falar('bot', pergunta.baloes, horaInicio)

  for (const { texto, hora } of digitadas) {
    falar('pessoa', [texto], hora)
    if (!pergunta) {
      falar('bot', ENCERRADA, hora)
      continue
    }
    const r = pergunta.responder(texto, falhas)
    if (r.baloes) falar('bot', r.baloes, hora)
    if (r.tipo === 'repetir') {
      falhas++
      continue
    }
    falhas = 0

    leitura = ler(s)
    pergunta = proxima(s, leitura)
    if (pergunta) {
      passo = pergunta.passo
      falar('bot', pergunta.baloes, hora)
    } else if (leitura) {
      falar('bot', baloesFinais(leitura), hora)
    }
  }

  return { baloes, passo, leitura, anotacoes: s.anotacoes, encerrada: pergunta === null }
}
