import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { campoPersonalizado } from './campo-personalizado'

export const valorCampoPersonalizado = pgTable(
  'valor_campo_personalizado',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    campoId: uuid('campo_id')
      .notNull()
      .references(() => campoPersonalizado.id, { onDelete: 'cascade' }),
    entidadeId: uuid('entidade_id').notNull(),
    valor: text('valor'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_campo_entidade').on(table.campoId, table.entidadeId)],
)
