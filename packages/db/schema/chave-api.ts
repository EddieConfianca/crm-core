// Ajuste de docs/alinhamento.md (base: docs/modulos/ajustes-core.ts).
// Credencial de integração (n8n), por conta, revogável e com escopos.
// O valor da chave só é mostrado uma vez; o banco guarda prefixo + hash.
import { pgTable, uuid, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'

export const chaveApi = pgTable(
  'chave_api',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(), // ex.: 'n8n produção'
    prefixo: text('prefixo').notNull(), // primeiros 8 caracteres, para identificar
    hash: text('hash').notNull(), // sha256 da chave completa
    escopos: text('escopos').array().notNull(), // ex.: ['atendimento:escrever', 'contatos:ler']
    usuarioSistemaId: uuid('usuario_sistema_id').references(() => usuario.id), // autoria das ações
    ultimoUsoEm: timestamp('ultimo_uso_em', { withTimezone: true }),
    revogadaEm: timestamp('revogada_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    criadoPor: uuid('criado_por').references(() => usuario.id),
  },
  (table) => [uniqueIndex('unico_chave_api_hash').on(table.hash)],
)
