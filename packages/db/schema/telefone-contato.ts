import { pgTable, uuid, text, boolean, timestamp, uniqueIndex, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { labelTelefoneEnum } from './enums'

export const telefoneContato = pgTable(
  'telefone_contato',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    contatoId: uuid('contato_id')
      .notNull()
      .references(() => contato.id, { onDelete: 'cascade' }),
    telefoneNormalizado: text('telefone_normalizado').notNull(),
    ddd: text('ddd'),
    telefoneOriginal: text('telefone_original'),
    label: labelTelefoneEnum('label').notNull().default('celular'),
    principal: boolean('principal').notNull().default(false),
    telefoneInvalido: boolean('telefone_invalido').notNull().default(false),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('unico_ddd_telefone').on(table.contaId, table.ddd, table.telefoneNormalizado),
    index('idx_telefone_conta').on(table.contaId),
    index('idx_telefone_contato').on(table.contatoId),
  ],
)
