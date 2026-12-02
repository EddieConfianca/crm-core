import { pgTable, uuid, text, integer, boolean, jsonb, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { tipoCampoEnum, entidadeCampoEnum } from './enums'

export const campoPersonalizado = pgTable('campo_personalizado', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  entidade: entidadeCampoEnum('entidade').notNull(),
  nomeInterno: text('nome_interno').notNull(),
  label: text('label').notNull(),
  tipo: tipoCampoEnum('tipo').notNull(),
  opcoes: jsonb('opcoes').$type<string[]>(),
  obrigatorio: boolean('obrigatorio').notNull().default(false),
  ordem: integer('ordem').notNull().default(0),
  ativo: boolean('ativo').notNull().default(true),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
