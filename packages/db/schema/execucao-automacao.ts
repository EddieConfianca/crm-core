import { pgTable, uuid, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { automacao } from './automacao'
import { statusExecucaoEnum } from './enums'

export const execucaoAutomacao = pgTable(
  'execucao_automacao',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    automacaoId: uuid('automacao_id')
      .notNull()
      .references(() => automacao.id, { onDelete: 'cascade' }),
    evento: jsonb('evento').notNull(),
    status: statusExecucaoEnum('status').notNull().default('pendente'),
    erro: text('erro'),
    iniciadoEm: timestamp('iniciado_em', { withTimezone: true }),
    concluidoEm: timestamp('concluido_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_execucao_conta_status').on(table.contaId, table.status)],
)
