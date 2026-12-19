import { pgTable, uuid, text, timestamp, boolean } from 'drizzle-orm/pg-core'
import { planoEnum } from './enums'

export const conta = pgTable('conta', {
  id: uuid('id').primaryKey().defaultRandom(),
  nome: text('nome').notNull(),
  slug: text('slug').notNull().unique(),
  plano: planoEnum('plano').notNull().default('free'),
  fusoHorario: text('fuso_horario').notNull().default('America/Sao_Paulo'),
  // Logo em data URL (PNG/JPEG/WebP, até 256 px); formato checado no SQL (conta_logo_formato).
  logo: text('logo'),
  // Cor principal do Kit de Marca (#rrggbb, minúsculas); formato checado no SQL
  // (conta_cor_marca_formato). Null = cor padrão do CRM.
  corMarca: text('cor_marca'),
  ativo: boolean('ativo').notNull().default(true),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  deletadoEm: timestamp('deletado_em', { withTimezone: true }),
})
