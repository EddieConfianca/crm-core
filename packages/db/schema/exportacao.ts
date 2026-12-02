import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'
import { formatoExportacaoEnum, entidadeExportacaoEnum, statusExportacaoEnum } from './enums'

export const exportacao = pgTable('exportacao', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  usuarioId: uuid('usuario_id')
    .notNull()
    .references(() => usuario.id),
  entidade: entidadeExportacaoEnum('entidade').notNull(),
  formato: formatoExportacaoEnum('formato').notNull(),
  status: statusExportacaoEnum('status').notNull().default('pendente'),
  url: text('url'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  concluidaEm: timestamp('concluida_em', { withTimezone: true }),
})
