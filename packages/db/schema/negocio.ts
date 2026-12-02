import { pgTable, uuid, text, decimal, date, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { empresa } from './empresa'
import { servico } from './servico'
import { pipeline } from './pipeline'
import { etapa } from './etapa'
import { usuario } from './usuario'
import { statusNegocioEnum } from './enums'

export const negocio = pgTable(
  'negocio',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    contatoId: uuid('contato_id')
      .notNull()
      .references(() => contato.id, { onDelete: 'cascade' }),
    empresaId: uuid('empresa_id').references(() => empresa.id, { onDelete: 'set null' }),
    servicoId: uuid('servico_id').references(() => servico.id, { onDelete: 'set null' }),
    pipelineId: uuid('pipeline_id')
      .notNull()
      .references(() => pipeline.id),
    etapaId: uuid('etapa_id')
      .notNull()
      .references(() => etapa.id),
    valor: decimal('valor', { precision: 12, scale: 2 }),
    moeda: text('moeda').notNull().default('BRL'),
    dataFechamentoPrevista: date('data_fechamento_prevista'),
    status: statusNegocioEnum('status').notNull().default('aberto'),
    observacoes: text('observacoes'),
    // Preenchido em POST /negocios/:id/perder; limpo quando o negócio volta a aberto.
    motivoPerda: text('motivo_perda'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
    // Ajuste de docs/alinhamento.md: filtro responsavelId e ação atribuir_usuario.
    responsavelId: uuid('responsavel_id').references(() => usuario.id, { onDelete: 'set null' }),
    criadoPor: uuid('criado_por').references(() => usuario.id),
    deletadoEm: timestamp('deletado_em', { withTimezone: true }),
  },
  (table) => [
    index('idx_negocio_responsavel').on(table.contaId, table.responsavelId),
    index('idx_negocio_conta_status').on(table.contaId, table.status),
    index('idx_negocio_pipeline_etapa').on(table.pipelineId, table.etapaId),
    index('idx_negocio_contato').on(table.contatoId),
  ],
)
