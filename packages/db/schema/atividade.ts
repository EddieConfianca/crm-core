import { pgTable, uuid, text, boolean, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { negocio } from './negocio'
import { usuario } from './usuario'
import { tipoAtividadeEnum, resultadoAtividadeEnum } from './enums'

export const atividade = pgTable('atividade', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  tipo: tipoAtividadeEnum('tipo').notNull(),
  titulo: text('titulo').notNull(),
  descricao: text('descricao'),
  contatoId: uuid('contato_id').references(() => contato.id, { onDelete: 'cascade' }),
  negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'cascade' }),
  dataVencimento: timestamp('data_vencimento', { withTimezone: true }),
  concluida: boolean('concluida').notNull().default(false),
  concluidaEm: timestamp('concluida_em', { withTimezone: true }),
  resultado: resultadoAtividadeEnum('resultado'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
})
