import {
  desfechoBpc,
  desfechoMaternidade,
  type CampoBpc,
  type CampoMaternidade,
  type ResultadoBpc,
  type ResultadoMaternidade,
  type RespostasBpc,
  type RespostasMaternidade,
} from '@crmcore/regras'
import type { ConfigDemo } from './config'
import { detectarFluxo, type Fluxo } from './palavras-chave'
import { passoBpc, passoMaternidade } from './passos'

/** Uma resposta para um campo do motor, com o tipo exato daquele campo. */
type EntradaDe<R> = { [K in keyof R]-?: { campo: K; valor: Exclude<R[K], undefined> } }[keyof R]

export type EntradaMaternidade =
  | EntradaDe<RespostasMaternidade>
  /** M2 sem resposta na 1ª vez: o bot repete a pergunta antes de aceitar "não sei". */
  | { campo: 'dataPrevistaParto'; repetir: true }
export type EntradaBpc = EntradaDe<RespostasBpc>

export type Estado =
  | {
      tela: 'inicio'
      /** Mensagens livres que não levaram a nenhum fluxo. */
      naoEntendidas: string[]
    }
  | {
      tela: 'conversa'
      fluxo: 'maternidade'
      mensagemInicial: string | null
      entradas: EntradaMaternidade[]
    }
  | {
      tela: 'conversa'
      fluxo: 'bpc'
      mensagemInicial: string | null
      entradas: EntradaBpc[]
    }

export type Acao =
  | { tipo: 'escolherFluxo'; fluxo: Fluxo }
  | { tipo: 'mensagemLivre'; texto: string }
  | { tipo: 'responderMaternidade'; entrada: EntradaDe<RespostasMaternidade> }
  | { tipo: 'responderBpc'; entrada: EntradaBpc }
  /** M2 "não sei": repete a pergunta na 1ª vez, grava `'nao_sabe'` na 2ª. */
  | { tipo: 'naoSabeDataParto' }
  | { tipo: 'voltar' }
  | { tipo: 'recomecar' }

export const ESTADO_INICIAL: Estado = { tela: 'inicio', naoEntendidas: [] }

function abrir(fluxo: Fluxo, mensagemInicial: string | null): Estado {
  return fluxo === 'maternidade'
    ? { tela: 'conversa', fluxo, mensagemInicial, entradas: [] }
    : { tela: 'conversa', fluxo, mensagemInicial, entradas: [] }
}

export function reduzir(estado: Estado, acao: Acao): Estado {
  switch (acao.tipo) {
    case 'recomecar':
      return ESTADO_INICIAL
    case 'escolherFluxo':
      return abrir(acao.fluxo, null)
    case 'mensagemLivre': {
      const texto = acao.texto.trim()
      if (!texto || estado.tela !== 'inicio') return estado
      const fluxo = detectarFluxo(texto)
      return fluxo
        ? abrir(fluxo, texto)
        : { tela: 'inicio', naoEntendidas: [...estado.naoEntendidas, texto] }
    }
    case 'responderMaternidade':
      if (estado.tela !== 'conversa' || estado.fluxo !== 'maternidade') return estado
      return { ...estado, entradas: [...estado.entradas, acao.entrada] }
    case 'naoSabeDataParto': {
      if (estado.tela !== 'conversa' || estado.fluxo !== 'maternidade') return estado
      const ultima = estado.entradas.at(-1)
      const jaRepetiu = ultima !== undefined && 'repetir' in ultima
      const entrada: EntradaMaternidade = jaRepetiu
        ? { campo: 'dataPrevistaParto', valor: 'nao_sabe' }
        : { campo: 'dataPrevistaParto', repetir: true }
      return { ...estado, entradas: [...estado.entradas, entrada] }
    }
    case 'responderBpc':
      if (estado.tela !== 'conversa' || estado.fluxo !== 'bpc') return estado
      return { ...estado, entradas: [...estado.entradas, acao.entrada] }
    case 'voltar':
      if (estado.tela === 'inicio') {
        return { tela: 'inicio', naoEntendidas: estado.naoEntendidas.slice(0, -1) }
      }
      if (estado.entradas.length === 0) return ESTADO_INICIAL
      return estado.fluxo === 'maternidade'
        ? { ...estado, entradas: estado.entradas.slice(0, -1) }
        : { ...estado, entradas: estado.entradas.slice(0, -1) }
  }
}

/* ---------- Leitura do estado: tudo que a tela mostra sai daqui, com o motor real ---------- */

/** Um turno da conversa: a pergunta que o motor pediu e a resposta dada (se já houver). */
export interface Turno<Campo, Entrada> {
  campo: Campo
  passo: string
  /** M2 repetida: a pergunta foi feita de novo. */
  repetida: boolean
  entrada: Entrada | null
}

type Resultado<R> = R | { tipo: 'erro'; mensagem: string }

export interface LeituraMaternidade {
  fluxo: 'maternidade'
  respostas: RespostasMaternidade
  turnos: Turno<CampoMaternidade, EntradaMaternidade>[]
  resultado: Resultado<ResultadoMaternidade>
  /** Passo do roteiro da pergunta pendente, ou do último respondido se houver desfecho. */
  passo: string
}

export interface LeituraBpc {
  fluxo: 'bpc'
  respostas: RespostasBpc
  turnos: Turno<CampoBpc, EntradaBpc>[]
  resultado: Resultado<ResultadoBpc>
  passo: string
}

export type Leitura = LeituraMaternidade | LeituraBpc

function chamar<R>(f: () => R): Resultado<R> {
  try {
    return f()
  } catch (e) {
    return { tipo: 'erro', mensagem: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * Reaplica as respostas uma a uma no motor. Cada resposta precisa ser a do campo que o motor
 * pediu naquele momento; se não for (não deveria acontecer pela UI), a leitura para ali com erro.
 */
export function lerMaternidade(
  entradas: readonly EntradaMaternidade[],
  { hoje }: ConfigDemo,
): LeituraMaternidade {
  const respostas: RespostasMaternidade = {}
  const turnos: Turno<CampoMaternidade, EntradaMaternidade>[] = []
  let repetida = false
  let passo = ''
  const avaliar = () => chamar(() => desfechoMaternidade(respostas, { hoje }))
  let resultado = avaliar()

  for (const entrada of entradas) {
    if (resultado.tipo !== 'pergunta' || resultado.campo !== entrada.campo) {
      resultado = { tipo: 'erro', mensagem: `Resposta fora de ordem: ${entrada.campo}` }
      break
    }
    passo = passoMaternidade(entrada.campo, respostas)
    turnos.push({ campo: entrada.campo, passo, repetida, entrada })
    if ('repetir' in entrada) {
      repetida = true
      continue
    }
    repetida = false
    Object.assign(respostas, { [entrada.campo]: entrada.valor })
    resultado = avaliar()
  }

  if (resultado.tipo === 'pergunta') {
    passo = passoMaternidade(resultado.campo, respostas)
    turnos.push({ campo: resultado.campo, passo, repetida, entrada: null })
  }
  return { fluxo: 'maternidade', respostas, turnos, resultado, passo }
}

export function lerBpc(entradas: readonly EntradaBpc[], { salarioMinimo }: ConfigDemo): LeituraBpc {
  const respostas: RespostasBpc = {}
  const turnos: Turno<CampoBpc, EntradaBpc>[] = []
  let passo = ''
  const avaliar = () => chamar(() => desfechoBpc(respostas, { salarioMinimo }))
  let resultado = avaliar()

  for (const entrada of entradas) {
    if (resultado.tipo !== 'pergunta' || resultado.campo !== entrada.campo) {
      resultado = { tipo: 'erro', mensagem: `Resposta fora de ordem: ${entrada.campo}` }
      break
    }
    passo = passoBpc(entrada.campo)
    turnos.push({ campo: entrada.campo, passo, repetida: false, entrada })
    Object.assign(respostas, { [entrada.campo]: entrada.valor })
    resultado = avaliar()
  }

  if (resultado.tipo === 'pergunta') {
    passo = passoBpc(resultado.campo)
    turnos.push({ campo: resultado.campo, passo, repetida: false, entrada: null })
  }
  return { fluxo: 'bpc', respostas, turnos, resultado, passo }
}

export function ler(estado: Extract<Estado, { tela: 'conversa' }>, config: ConfigDemo): Leitura {
  return estado.fluxo === 'maternidade'
    ? lerMaternidade(estado.entradas, config)
    : lerBpc(estado.entradas, config)
}
