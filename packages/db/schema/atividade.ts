import { pgTable, uuid, text, boolean, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { negocio } from './negocio'
import { usuario } from './usuario'
import { tipoAtividadeEnum, resultadoAtividadeEnum } from './enums'

export const atividade = pgTable(
  'atividade',
  {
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
    // Tarefa sem hora: vence no fim do dia (data_vencimento = 23:59 no fuso da conta).
    diaInteiro: boolean('dia_inteiro').notNull().default(false),
    concluida: boolean('concluida').notNull().default(false),
    concluidaEm: timestamp('concluida_em', { withTimezone: true }),
    resultado: resultadoAtividadeEnum('resultado'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
    criadoPor: uuid('criado_por').references(() => usuario.id),
  },
  (table) => [
    index('idx_atividade_conta_vencimento').on(table.contaId, table.dataVencimento),
    index('idx_atividade_conta_concluida').on(table.contaId, table.concluida),
    index('idx_atividade_contato').on(table.contatoId),
    index('idx_atividade_negocio').on(table.negocioId),
  ],
)
