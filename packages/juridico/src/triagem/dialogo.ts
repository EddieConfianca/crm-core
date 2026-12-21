/**
 * Motor de diálogo da triagem, o mesmo na demo (apps/demo-triagem) e no bot do WhatsApp
 * (apps/web, lib/bot): lê cada mensagem pelos interpretadores de texto e pelo motor de
 * regras real.
 *
 * Quem decide qual campo perguntar e o desfecho é sempre `desfechoMaternidade` /
 * `desfechoBpc` (CLAUDE.md, regra 5). Aqui só se decide COMO perguntar (texto, subperguntas
 * de B1 e B2a) e como ler a resposta digitada.
 *
 * Funções puras. O estado (`EstadoDialogo`) é JSON simples: o bot guarda no banco entre uma
 * mensagem e outra; a demo refaz a conversa inteira a cada mensagem (`conversar`).
 */
import {
  desfechoBpc,
  desfechoMaternidade,
  desfechoPlanejamento,
  type CampoMaternidade,
  type DataISO,
  type MembroFamilia,
  type ParcelaRenda,
  type RendaPorPartes,
  type ResultadoBpc,
  type ResultadoMaternidade,
  type ResultadoPlanejamento,
  type RespostasBpc,
  type RespostasMaternidade,
  type RespostasPlanejamento,
  type CampoPlanejamento,
  IDADE_MAXIMA,
  IDADE_MINIMA,
  IDADE_MINIMA_TRABALHO,
} from '@crmcore/regras'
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
  DESFECHO_PLANEJAMENTO,
  ESCOLHA_FLUXO,
  LISTA,
  OPCOES_FLUXO,
  inicio,
  MATERNIDADE,
  NAO_ENTENDI,
  PLANEJAMENTO,
} from './mensagens'
import { detectarFluxo, type Fluxo } from './palavras-chave'
import { passoBpc, passoMaternidade, passoPlanejamento } from './passos'

type Baloes = readonly string[]

/**
 * Parâmetros da triagem. O motor de regras nunca lê o relógio nem a configuração:
 * tudo chega por argumento a partir daqui.
 */
export interface ConfigTriagem {
  /** Nome com que o bot se apresenta. */
  nomeEscritorio: string
  /** Salário mínimo vigente, em centavos (2026: R$ 1.621,00). Atualizar todo janeiro. */
  salarioMinimo: number
  /** Data de hoje (YYYY-MM-DD) usada no M2a (estimativa do parto) e como limite das datas. */
  hoje: DataISO
}

/** O que o bot diz quando chega mensagem depois do desfecho e quando o motor falha. */
export interface TextosFim {
  encerrada: Baloes
  erro: Baloes
}

/**
 * O tipo de resposta que a pergunta em aberto espera. Serve para a IA (bot do WhatsApp)
 * extrair o valor de um texto livre que as palavras-chave não resolveram; o valor extraído
 * volta como texto e passa pelos mesmos interpretadores.
 */
export type Esperado =
  | { tipo: 'simNao' }
  | { tipo: 'data' }
  | { tipo: 'valor' }
  | { tipo: 'inteiro'; min: number; max: number }
  | { tipo: 'escolha'; lista: string }
  | { tipo: 'dataOuEscolha'; lista: string }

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
  | {
      fluxo: 'planejamento'
      respostas: RespostasPlanejamento
      resultado: ResultadoPlanejamento | Erro
    }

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

/** Estado da conversa entre uma mensagem e outra. JSON simples (sem funções nem datas). */
export interface EstadoDialogo {
  fluxo: Fluxo | null
  pediuEscolha: boolean
  mat: RespostasMaternidade
  m2Repetida: boolean
  bpc: RespostasBpc
  b1: EstadoB1
  b2a: { etapa: EtapaB2a; parcelas: ParcelaRenda[] }
  /** Planejamento previdenciário. Ausente em estados salvos antes de 16/12. */
  plan?: RespostasPlanejamento
  anotacoes: Anotacao[]
  /** Quantas vezes seguidas o bot não entendeu a pergunta em aberto. */
  falhas: number
  /** Passo do roteiro da pergunta em aberto (ou da última respondida, no desfecho). */
  passo: string
  /** Há desfecho (ou erro do motor): a triagem acabou. */
  encerrada: boolean
}

interface Sessao {
  config: ConfigTriagem
  fluxo: Fluxo | null
  pediuEscolha: boolean
  mat: RespostasMaternidade
  m2Repetida: boolean
  bpc: RespostasBpc
  b1: EstadoB1
  b2a: { etapa: EtapaB2a; parcelas: ParcelaRenda[] }
  plan: RespostasPlanejamento
  anotacoes: Anotacao[]
}

/** `juntar`: os balões de `baloes` vão no mesmo balão da próxima pergunta ("Certo, BPC! A mãe…"). */
type Resposta =
  { tipo: 'avancar'; baloes?: Baloes; juntar?: boolean } | { tipo: 'repetir'; baloes: Baloes }

interface Pergunta {
  passo: string
  baloes: Baloes
  esperado: Esperado
  /** `falhas`: quantas vezes seguidas o bot já não entendeu esta pergunta. */
  responder: (texto: string, falhas: number) => Resposta
}

const avancar = (baloes?: Baloes, juntar = false): Resposta => ({ tipo: 'avancar', baloes, juntar })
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
    esperado: { tipo: 'simNao' },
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
    esperado: { tipo: 'data' },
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
    esperado: { tipo: 'valor' },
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
    esperado: { tipo: 'inteiro', ...faixa },
    responder: (t, falhas) => {
      const r = interpretarInteiro(t, faixa)
      if (r.tipo === 'naoSei') return repetirVariante(NAO_ENTENDI.naoSeiNumero, falhas)
      if (r.tipo === 'invalido') return repetirVariante(seInvalido, falhas)
      aplicar(r.valor)
      return avancar()
    },
  }
}

/** Na falha, as duas primeiras variantes mostram a lista numerada (a pergunta foi aberta). */
function naoEntendiEscolha(listaNumerada: string, falhas: number): Resposta {
  const v = variante(NAO_ENTENDI.escolha, falhas)
  return repetir(v === NAO_ENTENDI.escolha[2] ? v : [`${v.join(' ')}\n${listaNumerada}`])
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
    esperado: { tipo: 'escolha', lista: listaNumerada },
    responder: (t, falhas) => {
      const r = interpretarEscolha(t, opcoes)
      if (r.tipo !== 'ok') return naoEntendiEscolha(listaNumerada, falhas)
      return aplicar(r.valor) ?? avancar()
    },
  }
}

/* --------------------------------- Início --------------------------------- */

const OPCOES_DE_FLUXO: OpcaoTexto<Fluxo>[] = [
  { valor: 'maternidade', palavras: /maternidade|gravida|gestante|bebe|nenem|parto|nasceu/ },
  { valor: 'bpc', palavras: /autis|\bbpc\b|\bloas\b|\btea\b|espectro|crianca|deficien/ },
  {
    valor: 'planejamento',
    palavras: /planejamento|planejar|aposent|contribuicao|tempo de servico/,
  },
]

const FLUXO_DO_NUMERO: Record<string, Fluxo> = {
  '1': 'maternidade',
  '2': 'bpc',
  '3': 'planejamento',
}

function perguntaInicio(s: Sessao): Pergunta {
  if (!s.pediuEscolha) {
    return {
      passo: 'B0',
      baloes: inicio(s.config.nomeEscritorio),
      esperado: { tipo: 'escolha', lista: OPCOES_FLUXO },
      responder: (t) => {
        // A pergunta é aberta, mas "1", "2" ou "3" continuam valendo.
        const numero = /^\s*([123])\s*$/.exec(t)
        const f = numero ? FLUXO_DO_NUMERO[numero[1]!] : detectarFluxo(t)
        if (!f) {
          s.pediuEscolha = true
          return avancar()
        }
        s.fluxo = f
        return avancar(BOAS_VINDAS[f], true)
      },
    }
  }
  return escolha('B0', ESCOLHA_FLUXO, OPCOES_FLUXO, OPCOES_DE_FLUXO, (f) => {
    s.fluxo = f
    return avancar(BOAS_VINDAS[f], true)
  })
}

/* ---------------------------- Salário-maternidade ---------------------------- */

const OPCOES_SITUACAO: OpcaoTexto<'gestante' | 'nascido'>[] = [
  // Pergunta aberta (21/12): mais jeitos de responder; se bater nos dois, a Deyzi mostra a lista.
  {
    valor: 'gestante',
    palavras:
      /gravida|gestante|gravidez|esperando|nao nasceu|vai nascer|ainda nao|barrig|semanas|(meses|mes) de (gravidez|gestacao)/,
  },
  {
    valor: 'nascido',
    palavras:
      /(?<!nao )(nasceu|nascido|nascida)|\b(tive|ganhei)\b|recem|\b\d+ (dias?|mes|meses|anos?)\b(?! de (gravidez|gestacao))/,
  },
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
        esperado: { tipo: 'data' },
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
        esperado: { tipo: 'dataOuEscolha', lista: LISTA.demissao },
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
      BPC.b1Mae,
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

/* ------------------------- Planejamento previdenciário ------------------------- */

const OPCOES_SERVIDOR: OpcaoTexto<boolean>[] = [
  { valor: true, palavras: /\b(servidor|servidora|concursad|prefeitura|estado|federal|municipal)/ },
  { valor: false, palavras: /\b(nunca|so (de )?carteira|so iniciativa privada|empresa privada)\b/ },
]

/** "sou CLT", "carteira assinada", "em empresa": não é servidor público (conversa de 18/12). */
const RE_NAO_SERVIDOR =
  /\b(clt|celetista|carteira assinada|de carteira|iniciativa privada|empresa|empresas)\b/

/** P2 aceita "não sei": a equipe confere depois pelo extrato. */
function perguntaTempo(s: Sessao, idade: number, passo: string): Pergunta {
  const faixa = { min: 0, max: idade - IDADE_MINIMA_TRABALHO }
  return {
    passo,
    baloes: PLANEJAMENTO.tempoContribuicao,
    esperado: { tipo: 'inteiro', ...faixa },
    responder: (t, falhas) => {
      if (ehNaoSei(t)) {
        s.plan.tempoContribuicao = 'nao_sabe'
        return avancar(PLANEJAMENTO.tempoNaoSabe)
      }
      const r = interpretarInteiro(t, faixa)
      if (r.tipo !== 'ok') return repetirVariante(NAO_ENTENDI.tempoContribuicao, falhas)
      s.plan.tempoContribuicao = r.valor
      return avancar()
    },
  }
}

function perguntaPlanejamento(s: Sessao, campo: CampoPlanejamento): Pergunta {
  const r = s.plan
  const passo = passoPlanejamento(campo)
  switch (campo) {
    case 'idade':
      return inteiro(
        passo,
        PLANEJAMENTO.idade,
        { min: IDADE_MINIMA, max: IDADE_MAXIMA },
        NAO_ENTENDI.idade,
        (v) => {
          r.idade = v
        },
      )
    case 'tempoContribuicao':
      return perguntaTempo(s, r.idade!, passo)
    case 'servidorPublico':
      return {
        passo,
        baloes: PLANEJAMENTO.servidorPublico,
        esperado: { tipo: 'simNao' },
        responder: (t, falhas) => {
          const numero = falhas > 0 ? /^\s*([12])\s*$/.exec(t) : null
          if (numero) {
            r.servidorPublico = numero[1] === '1'
            return avancar()
          }
          // "trabalhei em empresa" não é sim: trabalho de carteira vale como não.
          const sn = interpretarSimNao(t, { nao: RE_NAO_SERVIDOR })
          if (sn.tipo === 'ok') {
            r.servidorPublico = sn.valor
            return avancar()
          }
          if (sn.tipo === 'naoSei') {
            r.servidorPublico = 'nao_sabe'
            return avancar()
          }
          const e = interpretarEscolha(t, OPCOES_SERVIDOR)
          if (e.tipo === 'ok') {
            r.servidorPublico = e.valor
            return avancar()
          }
          return repetirVariante(NAO_ENTENDI.simNao, falhas)
        },
      }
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
  if (s.fluxo === 'planejamento') {
    return {
      fluxo: 'planejamento',
      respostas: s.plan,
      resultado: chamar(() => desfechoPlanejamento(s.plan)),
    }
  }
  return null
}

/** Próxima pergunta, pedida pelo motor; `null` quando há desfecho (ou erro). */
function proxima(s: Sessao, l: Leitura | null): Pergunta | null {
  if (l === null) return perguntaInicio(s)
  if (l.resultado.tipo !== 'pergunta') return null
  if (l.fluxo === 'maternidade') return perguntaMaternidade(s, l.resultado.campo)
  if (l.fluxo === 'planejamento') return perguntaPlanejamento(s, l.resultado.campo)
  return perguntaBpc(s, l.resultado.campo)
}

function baloesFinais(l: Leitura, fim: TextosFim): Baloes {
  if (l.fluxo === 'maternidade') {
    const r = l.resultado
    return r.tipo === 'desfecho'
      ? DESFECHO_MATERNIDADE[r.motivo]
      : r.tipo === 'erro'
        ? fim.erro
        : []
  }
  if (l.fluxo === 'planejamento') {
    const r = l.resultado
    return r.tipo === 'desfecho'
      ? DESFECHO_PLANEJAMENTO[r.motivo]
      : r.tipo === 'erro'
        ? fim.erro
        : []
  }
  const r = l.resultado
  return r.tipo === 'desfecho' ? DESFECHO_BPC[r.motivo] : r.tipo === 'erro' ? fim.erro : []
}

/** Pergunta em aberto, como a IA do bot precisa: passo, texto e o que se espera. */
export interface PerguntaAberta {
  passo: string
  baloes: Baloes
  esperado: Esperado
}

/** Resultado de um passo da conversa. */
export interface PassoDialogo {
  /** Estado novo (o recebido nunca é alterado). */
  estado: EstadoDialogo
  /** Balões que o bot manda agora, na ordem. */
  baloes: Baloes
  /** `false` quando o bot não entendeu a resposta e vai perguntar de novo. */
  entendeu: boolean
  /** Pergunta em aberto depois deste passo; `null` com a triagem encerrada. */
  pergunta: PerguntaAberta | null
  /** `null` enquanto o fluxo não foi escolhido. */
  leitura: Leitura | null
}

function sessao(estado: EstadoDialogo, config: ConfigTriagem): Sessao {
  const { falhas: _f, passo: _p, encerrada: _e, plan, ...resto } = structuredClone(estado)
  return { ...resto, plan: plan ?? {}, config }
}

function fechar(
  s: Sessao,
  extra: Pick<EstadoDialogo, 'falhas' | 'passo' | 'encerrada'>,
): EstadoDialogo {
  const { config: _c, ...resto } = s
  return { ...resto, ...extra }
}

const aberta = (p: Pergunta | null): PerguntaAberta | null =>
  p && { passo: p.passo, baloes: p.baloes, esperado: p.esperado }

/** Começa a conversa: o bot cumprimenta, avisa sobre a LGPD e pergunta o assunto (B0). */
export function iniciarDialogo(config: ConfigTriagem): PassoDialogo {
  const s: Sessao = {
    config,
    fluxo: null,
    pediuEscolha: false,
    mat: {},
    m2Repetida: false,
    bpc: {},
    b1: {},
    b2a: { etapa: 'trabalho', parcelas: [] },
    plan: {},
    anotacoes: [],
  }
  const pergunta = proxima(s, null)!
  return {
    estado: fechar(s, { falhas: 0, passo: pergunta.passo, encerrada: false }),
    baloes: pergunta.baloes,
    entendeu: true,
    pergunta: aberta(pergunta),
    leitura: null,
  }
}

/** Uma mensagem da pessoa: lê a resposta, pergunta o próximo campo ou dá o desfecho. */
export function responderDialogo(
  estado: EstadoDialogo,
  texto: string,
  config: ConfigTriagem,
  fim: TextosFim,
): PassoDialogo {
  const s = sessao(estado, config)
  const antes = ler(s)
  if (estado.encerrada) {
    return { estado, baloes: fim.encerrada, entendeu: true, pergunta: null, leitura: antes }
  }
  const pergunta = proxima(s, antes)
  if (!pergunta) {
    // Estado salvo antes de uma mudança de regra: já não há pergunta em aberto.
    const passo = { falhas: 0, passo: estado.passo, encerrada: true }
    return {
      estado: fechar(s, passo),
      baloes: antes ? baloesFinais(antes, fim) : fim.erro,
      entendeu: true,
      pergunta: null,
      leitura: antes,
    }
  }

  const r = pergunta.responder(texto, estado.falhas)
  const baloes: string[] = [...(r.baloes ?? [])]
  if (r.tipo === 'repetir') {
    return {
      estado: fechar(s, { falhas: estado.falhas + 1, passo: pergunta.passo, encerrada: false }),
      baloes,
      entendeu: false,
      pergunta: aberta(pergunta),
      leitura: ler(s),
    }
  }

  const leitura = ler(s)
  const seguinte = proxima(s, leitura)
  if (seguinte && r.juntar && baloes.length && seguinte.baloes.length) {
    // Um balão só: "Certo, salário-maternidade! Você está grávida ou o bebê já nasceu?"
    baloes.push(`${baloes.pop()} ${seguinte.baloes[0]}`, ...seguinte.baloes.slice(1))
  } else if (seguinte) baloes.push(...seguinte.baloes)
  else if (leitura) baloes.push(...baloesFinais(leitura, fim))
  return {
    estado: fechar(s, {
      falhas: 0,
      passo: seguinte?.passo ?? pergunta.passo,
      encerrada: seguinte === null,
    }),
    baloes,
    entendeu: true,
    pergunta: aberta(seguinte),
    leitura,
  }
}

/**
 * Repassa a conversa inteira a partir das mensagens digitadas (demo). Função pura: a mesma
 * lista de mensagens sempre gera a mesma conversa.
 */
export function conversar(
  digitadas: readonly MensagemDigitada[],
  config: ConfigTriagem,
  horaInicio: string,
  fim: TextosFim,
): Conversa {
  const baloes: Balao[] = []
  const falar = (autor: Balao['autor'], textos: Baloes, hora: string) => {
    for (const texto of textos) baloes.push({ id: baloes.length, autor, texto, hora })
  }

  let passo = iniciarDialogo(config)
  falar('bot', passo.baloes, horaInicio)
  for (const { texto, hora } of digitadas) {
    falar('pessoa', [texto], hora)
    passo = responderDialogo(passo.estado, texto, config, fim)
    falar('bot', passo.baloes, hora)
  }

  const { estado, leitura } = passo
  return {
    baloes,
    passo: estado.passo,
    leitura,
    anotacoes: estado.anotacoes,
    encerrada: estado.encerrada,
  }
}
