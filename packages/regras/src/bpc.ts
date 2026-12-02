import { rendaPorPessoa } from './renda'
import type { ResultadoTriagem } from './triagem'

/** Respostas coletadas até agora. Campo ausente = ainda não perguntado. */
export interface RespostasBpc {
  /** B1: pessoas que moram na casa (ponto 12: hoje conta todos, não só a família do art. 4º) */
  pessoas?: number
  /** B2: renda mensal da casa, em centavos (ponto 11: hoje inclui o Bolsa Família) */
  rendaFamiliar?: number
  /** B3: não muda o desfecho no roteiro atual */
  recebeBolsaFamilia?: boolean
  /** B4 */
  temLaudo?: boolean
}

export interface ParametrosBpc {
  /** Salário mínimo vigente, em centavos. */
  salarioMinimo: number
}

export type CampoBpc = keyof RespostasBpc

export type MotivoBpc = 'renda_acima_do_limite' | 'sem_laudo' | 'renda_dentro_do_limite_com_laudo'

export type ResultadoBpc = ResultadoTriagem<CampoBpc, MotivoBpc>

/**
 * Fluxo 2 de docs/roteiros.md: BPC/LOAS criança autista (B1 a B4).
 * B0 (identificar o assunto) fica fora: é leitura da mensagem, não regra.
 */
export function desfechoBpc(r: RespostasBpc, { salarioMinimo }: ParametrosBpc): ResultadoBpc {
  if (r.pessoas === undefined) return { tipo: 'pergunta', campo: 'pessoas' }
  if (r.rendaFamiliar === undefined) return { tipo: 'pergunta', campo: 'rendaFamiliar' }

  if (!rendaPorPessoa(r.rendaFamiliar, r.pessoas, salarioMinimo).dentroDoLimite) {
    return { tipo: 'desfecho', desfecho: 'desqualificado', motivo: 'renda_acima_do_limite' }
  }

  if (r.recebeBolsaFamilia === undefined) return { tipo: 'pergunta', campo: 'recebeBolsaFamilia' }
  if (r.temLaudo === undefined) return { tipo: 'pergunta', campo: 'temLaudo' }

  return r.temLaudo
    ? { tipo: 'desfecho', desfecho: 'marcar_reuniao', motivo: 'renda_dentro_do_limite_com_laudo' }
    : { tipo: 'desfecho', desfecho: 'desqualificado', motivo: 'sem_laudo' }
}
