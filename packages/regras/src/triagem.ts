import type { ResultadoPeriodoDeGraca } from './periodo-de-graca'

/**
 * - `marcar_reuniao`: oferece horários e registra o lead como qualificado.
 * - `desqualificado`: encerra com mensagem educada e registra o motivo.
 * - `orientar_empresa`: o benefício é pago pela empresa; orienta voltar se ela não pagar.
 * - `encaminhar_humano`: o bot não decide; a conversa vai para uma pessoa do escritório.
 */
export type Desfecho =
  'marcar_reuniao' | 'desqualificado' | 'orientar_empresa' | 'encaminhar_humano'

/** Tags que o motor devolve; o CRM aplica depois. */
export const TAGS = {
  reabordarDataEstimada: 'reabordar_data_estimada',
  m6aNenhuma: 'm6a_nenhuma',
  demissaoAposFatoGerador: 'demissao_apos_fato_gerador',
  bpcBolsaFamilia: 'bpc_bolsa_familia',
  rendaDesconhecida: 'renda_desconhecida',
} as const

export type Tag = (typeof TAGS)[keyof typeof TAGS]

/** Próximo passo da triagem: ou falta uma resposta (`pergunta`), ou há desfecho. */
export type ResultadoTriagem<Campo extends string, Motivo extends string> =
  | { tipo: 'pergunta'; campo: Campo }
  | {
      tipo: 'desfecho'
      desfecho: Desfecho
      motivo: Motivo
      tags: Tag[]
      /** Retorno a agendar, em dias, quando o desfecho prevê um. */
      retornoEmDias?: number
      periodoDeGraca?: ResultadoPeriodoDeGraca
    }
