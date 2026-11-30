// Ajustes no CRM Core pedidos pela automação.
//
// 1) chave_api — credencial de integração (n8n), por conta, revogável e com escopos.
//    O valor da chave só é mostrado uma vez; o banco guarda prefixo + hash.
//
// 2) responsavel_id em negocio e contato — já usado pela API (filtro responsavelId)
//    e pela ação de automação 'atribuir_usuario', mas ausente no schema.
//    Adicionar em negocio.ts e contato.ts:
//
//      responsavelId: uuid('responsavel_id').references(() => usuario.id, { onDelete: 'set null' }),
//
//    e o índice:  CREATE INDEX idx_negocio_responsavel ON negocio (conta_id, responsavel_id);
//
// 3) Usuário de sistema "Bot" — criar no seed da conta ColaresJur um registro em `usuario`
//    (papel 'membro', ativo) para preencher criado_por e auditoria das ações do bot.

import { pgTable, uuid, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'

export const chaveApi = pgTable('chave_api', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),                         // ex.: 'n8n produção'
  prefixo: text('prefixo').notNull(),                   // primeiros 8 caracteres, para identificar
  hash: text('hash').notNull(),                         // sha256 da chave completa
  escopos: text('escopos').array().notNull(),           // ex.: ['atendimento:escrever', 'contatos:ler']
  usuarioSistemaId: uuid('usuario_sistema_id').references(() => usuario.id), // autoria das ações
  ultimoUsoEm: timestamp('ultimo_uso_em', { withTimezone: true }),
  revogadaEm: timestamp('revogada_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
}, (t) => ({
  unicoHash: uniqueIndex('unico_chave_api_hash').on(t.hash),
}))
