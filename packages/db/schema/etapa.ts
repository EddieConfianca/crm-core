import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core'
import { pipeline } from './pipeline'
import { tipoEtapaEnum } from './enums'

export const etapa = pgTable('etapa', {
  id: uuid('id').primaryKey().defaultRandom(),
  pipelineId: uuid('pipeline_id')
    .notNull()
    .references(() => pipeline.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  ordem: integer('ordem').notNull(),
  tipo: tipoEtapaEnum('tipo').notNull().default('aberta'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
