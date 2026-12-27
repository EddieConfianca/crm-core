// Processos e publicações (E13, 27/12). Publicações dos diários oficiais (DJEN primeiro; outras
// fontes depois) num formato único, deduplicadas pela chave; processos ligados ao atendimento.
// Inserção de publicação só pelo agendador (função djen_registrar, service_role).
import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  date,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core'
import { conta } from '../conta'
import { contato } from '../contato'
import { negocio } from '../negocio'
import { usuario } from '../usuario'

// Advogado cujas publicações o escritório acompanha (busca por OAB).
export const advogadoMonitorado = pgTable(
  'advogado_monitorado',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    oab: text('oab').notNull(), // só dígitos
    uf: text('uf').notNull(), // sigla, ex.: AM
    ativo: boolean('ativo').notNull().default(true),
    // Pedido de "Buscar agora" na tela; o agendador atende em até 1 minuto.
    sincronizarAgora: boolean('sincronizar_agora').notNull().default(false),
    ultimaSincronizacaoEm: timestamp('ultima_sincronizacao_em', { withTimezone: true }),
    ultimoErro: text('ultimo_erro'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('unico_advogado_monitorado').on(table.contaId, table.oab, table.uf)],
)

// Processo judicial (número CNJ, 20 dígitos), opcionalmente ligado a um atendimento.
export const processo = pgTable(
  'processo',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    numero: text('numero').notNull(), // só dígitos
    tribunal: text('tribunal'),
    orgao: text('orgao'),
    classe: text('classe'),
    negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'set null' }),
    contatoId: uuid('contato_id').references(() => contato.id, { onDelete: 'set null' }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
    criadoPor: uuid('criado_por').references(() => usuario.id),
  },
  (table) => [
    uniqueIndex('unico_processo_numero').on(table.contaId, table.numero),
    index('idx_processo_negocio').on(table.negocioId),
  ],
)

// Publicação de diário oficial. `chave` junta a mesma publicação vinda de fontes diferentes
// (processo + data + texto normalizado); `fontes` lista de onde ela veio.
export const publicacao = pgTable(
  'publicacao',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    chave: text('chave').notNull(),
    fontes: text('fontes').array().notNull(),
    idExterno: text('id_externo'),
    disponibilizadaEm: date('disponibilizada_em').notNull(),
    numeroProcesso: text('numero_processo'), // só dígitos
    tribunal: text('tribunal'),
    orgao: text('orgao'),
    tipoComunicacao: text('tipo_comunicacao'),
    tipoDocumento: text('tipo_documento'),
    classe: text('classe'),
    meio: text('meio'),
    link: text('link'),
    texto: text('texto').notNull(),
    advogadoMonitoradoId: uuid('advogado_monitorado_id').references(() => advogadoMonitorado.id, {
      onDelete: 'set null',
    }),
    processoId: uuid('processo_id').references(() => processo.id, { onDelete: 'set null' }),
    lidaEm: timestamp('lida_em', { withTimezone: true }),
    lidaPor: uuid('lida_por').references(() => usuario.id),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('unico_publicacao_chave').on(table.contaId, table.chave),
    index('idx_publicacao_conta_lida').on(table.contaId, table.lidaEm, table.disponibilizadaEm),
    index('idx_publicacao_processo').on(table.contaId, table.numeroProcesso),
  ],
)
