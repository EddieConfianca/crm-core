import { pgTable, uuid, text, timestamp, boolean } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { papelUsuarioEnum } from './enums'

export const usuario = pgTable('usuario', {
  // id = auth.users.id do Supabase
  id: uuid('id').primaryKey(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  email: text('email').notNull(),
  papel: papelUsuarioEnum('papel').notNull().default('membro'),
  ativo: boolean('ativo').notNull().default(true),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
