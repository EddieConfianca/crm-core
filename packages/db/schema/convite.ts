import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { papelUsuarioEnum } from './enums'

export const convite = pgTable('convite', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  papel: papelUsuarioEnum('papel').notNull().default('membro'),
  token: text('token').notNull().unique(),
  expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
  aceitoEm: timestamp('aceito_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
})
