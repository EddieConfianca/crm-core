import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { negocio } from './negocio'
import { usuario } from './usuario'

export const nota = pgTable('nota', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  conteudo: text('conteudo').notNull(),
  contatoId: uuid('contato_id').references(() => contato.id, { onDelete: 'cascade' }),
  negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'cascade' }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
})
