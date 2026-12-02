import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { negocio } from './negocio'
import { atividade } from './atividade'
import { usuario } from './usuario'

export const anexo = pgTable('anexo', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  url: text('url').notNull(),
  tipoMime: text('tipo_mime').notNull(),
  tamanhoBytes: integer('tamanho_bytes').notNull(),
  contatoId: uuid('contato_id').references(() => contato.id, { onDelete: 'cascade' }),
  negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'cascade' }),
  atividadeId: uuid('atividade_id').references(() => atividade.id, { onDelete: 'cascade' }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
})
