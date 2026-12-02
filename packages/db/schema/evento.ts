import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'

export const evento = pgTable(
  'evento',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    tipo: text('tipo').notNull(),
    payload: jsonb('payload').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_evento_conta_tipo').on(table.contaId, table.tipo, table.criadoEm)],
)
