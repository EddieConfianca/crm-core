import { pgTable, uuid, text, boolean, timestamp, jsonb, uniqueIndex } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'

// Google Agenda de cada usuário (E12). O refresh token só cifrado (pgcrypto, mesma chave dos
// dados sensíveis); leitura e gravação do token só pelas funções agenda_google_* (service_role).
// `usada_pelo_bot`: a agenda onde a Deyzi marca as reuniões (no máximo uma por conta, índice
// parcial na migration de SQL). `horarios_bot`: dias, faixas e duração que a Deyzi oferece.
export const integracaoGoogleAgenda = pgTable(
  'integracao_google_agenda',
  {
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
    email: text('email'),
    usadaPeloBot: boolean('usada_pelo_bot').notNull().default(false),
    horariosBot: jsonb('horarios_bot'),
    canalNotificacaoId: text('canal_notificacao_id'),
    canalExpiraEm: timestamp('canal_expira_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('unico_integracao_google_conta_usuario').on(table.contaId, table.usuarioId),
  ],
)
