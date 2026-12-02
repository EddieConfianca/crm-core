import { pgTable, uuid, boolean, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { pipeline } from './pipeline'
import { etapa } from './etapa'

export const configuracaoCaptura = pgTable('configuracao_captura', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .unique()
    .references(() => conta.id, { onDelete: 'cascade' }),
  pipelineId: uuid('pipeline_id').references(() => pipeline.id, { onDelete: 'set null' }),
  etapaId: uuid('etapa_id').references(() => etapa.id, { onDelete: 'set null' }),
  ativo: boolean('ativo').notNull().default(true),
  mensagemConfirmacao: text('mensagem_confirmacao').default('Cadastro feito. Obrigado!'),
  camposVisiveis: text('campos_visiveis').array(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
