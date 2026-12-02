import { pgTable, uuid, text, integer, boolean, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'

export const pipeline = pgTable('pipeline', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  padrao: boolean('padrao').notNull().default(false),
  ordem: integer('ordem').notNull().default(0),
  arquivado: boolean('arquivado').notNull().default(false),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
