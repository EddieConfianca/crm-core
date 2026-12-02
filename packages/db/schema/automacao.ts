import { pgTable, uuid, text, boolean, jsonb, integer, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { gatilhoAutomacaoEnum } from './enums'

export type CondicaoAutomacao = {
  campo: string
  operador: 'igual' | 'diferente' | 'maior' | 'menor' | 'contem' | 'vazio' | 'preenchido'
  valor: string | number | boolean | null
}

export type AcaoAutomacao = {
  tipo: 'criar_tarefa' | 'criar_nota' | 'mover_etapa' | 'atribuir_usuario' | 'webhook'
  parametros: Record<string, unknown>
}

export const automacao = pgTable('automacao', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  ativo: boolean('ativo').notNull().default(false),
  gatilho: gatilhoAutomacaoEnum('gatilho').notNull(),
  condicoes: jsonb('condicoes').$type<CondicaoAutomacao[]>().notNull().default([]),
  acoes: jsonb('acoes').$type<AcaoAutomacao[]>().notNull().default([]),
  ordem: integer('ordem').notNull().default(0),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
