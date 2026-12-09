// Plataforma — o que torna a OPERAÇÃO (bot, assinatura) vendável para várias contas
// (base: docs/modulos/plataforma.ts).
// Regra: roteiros e configurações são DADOS por conta; regras de cálculo são CÓDIGO versionado.
// O plano 'interno' (conta mestre) já está em planoEnum, no core.
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  jsonb,
  timestamp,
  integer,
  boolean,
  uniqueIndex,
  date,
} from 'drizzle-orm/pg-core'
import { conta } from '../conta'
import { servico } from '../servico'
import { usuario } from '../usuario'

export const moduloEnum = pgEnum('modulo', ['atendimento', 'assinatura'])

export const conectorWhatsappEnum = pgEnum('conector_whatsapp', [
  'evolution_baileys', // não oficial — só conta mestre / testes internos
  'evolution_cloud', // API oficial da Meta via Evolution — padrão para clientes
])

// Módulos contratados por conta (o core funciona sem nenhum).
export const contaModulo = pgTable(
  'conta_modulo',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    modulo: moduloEnum('modulo').notNull(),
    ativo: boolean('ativo').notNull().default(true),
    ativadoEm: timestamp('ativado_em', { withTimezone: true }).notNull().defaultNow(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('unico_conta_modulo').on(table.contaId, table.modulo)],
)

// Número de WhatsApp de cada conta. O n8n descobre a conta pela instância que recebeu a mensagem.
export const canalWhatsapp = pgTable(
  'canal_whatsapp',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    instancia: text('instancia').notNull(), // nome único da instância na Evolution
    numero: text('numero').notNull(), // E.164 sem '+'
    conector: conectorWhatsappEnum('conector').notNull(),
    botAtivo: boolean('bot_ativo').notNull().default(false),
    // Nome do escritório com que o bot se apresenta neste número (vazio = nome da conta).
    nomeEscritorio: text('nome_escritorio'),
    ativo: boolean('ativo').notNull().default(true),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('unico_canal_instancia').on(table.instancia)],
)

// Roteiro de triagem por conta, versionado. `definicao` descreve etapas, perguntas,
// campos e quais regras (funções do motor) chamar com quais parâmetros.
// Ex.: { "etapas": [...], "regra": { "nome": "periodo_de_graca", "versao": 1, "parametros": {...} } }
// Versão publicada não se edita: muda-se criando outra versão.
export const roteiroVersao = pgTable(
  'roteiro_versao',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    chave: text('chave').notNull(), // 'salario_maternidade'
    servicoId: uuid('servico_id').references(() => servico.id, { onDelete: 'set null' }),
    versao: integer('versao').notNull(),
    definicao: jsonb('definicao').notNull(),
    publicado: boolean('publicado').notNull().default(false),
    aprovadoPor: uuid('aprovado_por').references(() => usuario.id), // advogado responsável
    aprovadoEm: timestamp('aprovado_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('unico_roteiro_versao').on(table.contaId, table.chave, table.versao)],
)

// Provedor de IA por conta. Conta sem configuração usa o padrão da plataforma.
// A chave do cliente (se ele trouxer a própria) fica cifrada.
export const configIa = pgTable('config_ia', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .unique()
    .references(() => conta.id, { onDelete: 'cascade' }),
  provedor: text('provedor').notNull().default('groq'),
  modelo: text('modelo').notNull(),
  modeloReserva: text('modelo_reserva'),
  chaveCifrada: text('chave_cifrada'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})

// Medição de uso para cobrar os clientes (e vigiar o limite gratuito da IA).
// A conta só lê; quem grava é a integração (service_role).
export const usoDiario = pgTable(
  'uso_diario',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    dia: date('dia').notNull(),
    triagens: integer('triagens').notNull().default(0),
    mensagensRecebidas: integer('mensagens_recebidas').notNull().default(0),
    tokensIa: integer('tokens_ia').notNull().default(0),
    envelopesAssinados: integer('envelopes_assinados').notNull().default(0),
  },
  (table) => [uniqueIndex('unico_uso_conta_dia').on(table.contaId, table.dia)],
)
