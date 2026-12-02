import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { empresa } from './empresa'
import { usuario } from './usuario'
import { origemContatoEnum } from './enums'

export const contato = pgTable('contato', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  email: text('email'),
  empresaId: uuid('empresa_id').references(() => empresa.id, { onDelete: 'set null' }),
  cargo: text('cargo'),
  origem: origemContatoEnum('origem').notNull().default('manual'),
  origemDetalhe: text('origem_detalhe'),
  observacoes: text('observacoes'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
  deletadoEm: timestamp('deletado_em', { withTimezone: true }),
})
