import type { ResultadoTriagem } from './triagem'

/**
 * Planejamento previdenciário (roteiro de 16/12, docs/roteiros.md, fluxo 3).
 *
 * Conversa informal antes de qualquer venda: idade, tempo de contribuição estimado pela
 * própria pessoa e se já foi servidor público. Nada de extrato nem de ocupação atual.
 * Ninguém é descartado (o escritório atende também quem aposenta daqui a décadas): com as
 * três respostas, sempre qualificado, e a equipe entra em contato no mesmo dia
 * (`retornoEmDias: 0`). Quem vende o relatório é a equipe, não o bot.
 */
export type MotivoPlanejamento = 'planejamento_previdenciario'

/** Faixa de idade aceita (anos completos). */
export const IDADE_MINIMA = 16
export const IDADE_MAXIMA = 100
/** Idade mínima para começar a contribuir (aprendiz): limita o tempo de contribuição. */
export const IDADE_MINIMA_TRABALHO = 14

/** Respostas coletadas até agora. Campo ausente = ainda não perguntado. */
export interface RespostasPlanejamento {
  /** P1: idade em anos */
  idade?: number
  /** P2: tempo de contribuição estimado pela pessoa, em anos */
  tempoContribuicao?: number | 'nao_sabe'
  /** P3: já trabalhou como servidor público (regime próprio: a equipe avalia) */
  servidorPublico?: boolean | 'nao_sabe'
}

export type CampoPlanejamento = keyof RespostasPlanejamento

export type ResultadoPlanejamento = ResultadoTriagem<CampoPlanejamento, MotivoPlanejamento>

function inteiroNaFaixa(v: number, min: number, max: number, nome: string): void {
  if (!Number.isInteger(v) || v < min || v > max) {
    throw new RangeError(`${nome} inválido: ${v}`)
  }
}

export function desfechoPlanejamento(r: RespostasPlanejamento): ResultadoPlanejamento {
  // P1
  if (r.idade === undefined) return { tipo: 'pergunta', campo: 'idade' }
  inteiroNaFaixa(r.idade, IDADE_MINIMA, IDADE_MAXIMA, 'Idade')

  // P2
  if (r.tempoContribuicao === undefined) return { tipo: 'pergunta', campo: 'tempoContribuicao' }
  if (r.tempoContribuicao !== 'nao_sabe') {
    inteiroNaFaixa(r.tempoContribuicao, 0, r.idade - IDADE_MINIMA_TRABALHO, 'Tempo de contribuição')
  }

  // P3
  if (r.servidorPublico === undefined) return { tipo: 'pergunta', campo: 'servidorPublico' }

  return {
    tipo: 'desfecho',
    desfecho: 'marcar_reuniao',
    motivo: 'planejamento_previdenciario',
    tags: [],
    retornoEmDias: 0,
  }
}
