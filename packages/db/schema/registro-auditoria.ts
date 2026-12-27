import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'
import { acaoAuditoriaEnum } from './enums'

export const registroAuditoria = pgTable(
  'registro_auditoria',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    usuarioId: uuid('usuario_id').references(() => usuario.id, { onDelete: 'set null' }),
    entidade: text('entidade').notNull(),
    entidadeId: uuid('entidade_id').notNull(),
    acao: acaoAuditoriaEnum('acao').notNull(),
    campo: text('campo'),
    valorAnterior: text('valor_anterior'),
    valorNovo: text('valor_novo'),
    // De onde veio a alteração quando não foi a tela comum (ex.: 'assistente').
    origem: text('origem'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_auditoria_entidade').on(table.entidade, table.entidadeId),
    index('idx_auditoria_conta_criado').on(table.contaId, table.criadoEm),
  ],
)
