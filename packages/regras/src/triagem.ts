import type { ResultadoPeriodoDeGraca } from './periodo-de-graca'

/**
 * Número da linha na tabela "Pontos para validar" de docs/roteiros.md,
 * ou o nome de uma lacuna nova ainda fora da tabela.
 */
export type PontoEmAberto =
  1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 'demissao_apos_fato_gerador'

/**
 * Próximo passo da triagem: ou falta uma resposta (`pergunta`), ou há desfecho.
 *
 * `indefinido` significa que o roteiro não define o caminho: a conversa vai para um humano.
 * O motor não inventa regra jurídica onde o escritório ainda não decidiu.
 */
export type ResultadoTriagem<Campo extends string, Motivo extends string> =
  | { tipo: 'pergunta'; campo: Campo }
  | {
      tipo: 'desfecho'
      desfecho: 'marcar_reuniao' | 'desqualificado'
      motivo: Motivo
      periodoDeGraca?: ResultadoPeriodoDeGraca
    }
  | { tipo: 'desfecho'; desfecho: 'indefinido'; motivo: Motivo; pontoEmAberto: PontoEmAberto }

export type Desfecho = Extract<ResultadoTriagem<string, string>, { tipo: 'desfecho' }>['desfecho']
