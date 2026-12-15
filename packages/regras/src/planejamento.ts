import type { ResultadoTriagem } from './triagem'

/**
 * Planejamento previdenciário (decisão do dono, 15/12): o bot não faz perguntas. Quem escolhe
 * este assunto já é lead qualificado; a equipe entra em contato manualmente no mesmo dia
 * (`retornoEmDias: 0` vira a tarefa de contato).
 */
export type MotivoPlanejamento = 'planejamento_previdenciario'

export type ResultadoPlanejamento = ResultadoTriagem<never, MotivoPlanejamento>

export function desfechoPlanejamento(): ResultadoPlanejamento {
  return {
    tipo: 'desfecho',
    desfecho: 'marcar_reuniao',
    motivo: 'planejamento_previdenciario',
    tags: [],
    retornoEmDias: 0,
  }
}
