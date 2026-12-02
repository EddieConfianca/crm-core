import { pgTable, uuid, text, boolean, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'

export const integracaoGoogleAgenda = pgTable('integracao_google_agenda', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  usuarioId: uuid('usuario_id')
    .notNull()
    .references(() => usuario.id, { onDelete: 'cascade' }),
  refreshTokenCriptografado: text('refresh_token_criptografado').notNull(),
  calendarId: text('calendar_id').default('primary'),
  ativo: boolean('ativo').notNull().default(true),
  canalNotificacaoId: text('canal_notificacao_id'),
  canalExpiraEm: timestamp('canal_expira_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
