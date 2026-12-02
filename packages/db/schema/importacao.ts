import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'
import { statusImportacaoEnum } from './enums'

export const importacao = pgTable('importacao', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  usuarioId: uuid('usuario_id')
    .notNull()
    .references(() => usuario.id),
  nomeArquivo: text('nome_arquivo').notNull(),
  encodingDetectado: text('encoding_detectado'),
  delimitadorDetectado: text('delimitador_detectado'),
  status: statusImportacaoEnum('status').notNull().default('pendente'),
  linhasLidas: integer('linhas_lidas').notNull().default(0),
  contatosCriados: integer('contatos_criados').notNull().default(0),
  contatosAtualizados: integer('contatos_atualizados').notNull().default(0),
  empresasCriadas: integer('empresas_criadas').notNull().default(0),
  duplicadosIgnorados: integer('duplicados_ignorados').notNull().default(0),
  erros: integer('erros').notNull().default(0),
  urlRelatorio: text('url_relatorio'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  concluidaEm: timestamp('concluida_em', { withTimezone: true }),
})
