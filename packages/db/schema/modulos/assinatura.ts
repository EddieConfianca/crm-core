// Módulo Assinatura — assinatura própria por link no WhatsApp, com evidências
// (base: docs/modulos/assinatura.ts).
// Regras: documento é congelado (hash); eventos só recebem INSERT (cadeia de hash);
// evidência final é imutável. Bloqueios de UPDATE/DELETE estão na migration SQL dos módulos.
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  jsonb,
  timestamp,
  integer,
  bigserial,
  boolean,
  primaryKey,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core'
import { conta } from '../conta'
import { contato } from '../contato'
import { negocio } from '../negocio'
import { usuario } from '../usuario'

export const tipoDocumentoEnum = pgEnum('tipo_documento', ['contrato', 'procuracao', 'declaracao'])

export const statusEnvelopeEnum = pgEnum('status_envelope', [
  'enviado',
  'aberto',
  'assinado',
  'expirado',
  'aguardando_escritorio', // cliente assinou; falta o escritório (contrato de honorários)
  'cancelado',
])

export const tipoEventoAssinaturaEnum = pgEnum('tipo_evento_assinatura', [
  'enviado',
  'aberto',
  'codigo_enviado',
  'codigo_validado',
  'codigo_invalido',
  'aceite',
  'concluido',
  'expirado',
  // E22 (assinatura no modelo LinkLei):
  'selfie',
  'nome',
  'localizacao',
  'escritorio_assinou',
  'cancelado',
  'reenviado',
  'govbr_enviado',
  'govbr_conferido',
])

/** Opções escolhidas no envio (o que o cliente precisa fazer). */
export interface OpcoesEnvelope {
  whatsapp: boolean
  email: boolean
  selfie: boolean
  localizacao: boolean
  govbr: boolean
}

// Modelos editáveis em Configurações › Assinatura (regra 13). Sem linha: vale o modelo padrão do
// código (lib/assinatura/modelos.ts). Campos no texto: {nome}, {cpf}, {endereco}, {beneficio}...
export const modeloDocumento = pgTable(
  'modelo_documento',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    tipo: tipoDocumentoEnum('tipo').notNull(),
    nome: text('nome').notNull(),
    conteudo: text('conteudo').notNull(),
    exigeEscritorio: boolean('exige_escritorio').notNull().default(false),
    versao: integer('versao').notNull().default(1),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('unico_modelo_documento_tipo').on(table.contaId, table.tipo)],
)

// PDFs (original, assinado), selfie e desenho da assinatura, sempre cifrados (pgcrypto, chave
// DADOS_SENSIVEIS_CHAVE): o PDF tem CPF e a selfie é dado biométrico (regra 6). Fica no Postgres
// para ir junto no backup.ps1 e na migração de PC. Somente inserção.
export const arquivoAssinatura = pgTable(
  'arquivo_assinatura',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    envelopeId: uuid('envelope_id'),
    tipo: text('tipo').notNull(), // 'original' | 'assinado' | 'selfie' | 'desenho' | 'govbr'
    mime: text('mime').notNull(),
    sha256: text('sha256').notNull(),
    tamanho: integer('tamanho').notNull(),
    conteudoCifrado: text('conteudo_cifrado').notNull(),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_arquivo_assinatura_envelope').on(table.envelopeId, table.tipo)],
)

export const documentoAssinavel = pgTable('documento_assinavel', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  negocioId: uuid('negocio_id')
    .notNull()
    .references(() => negocio.id, { onDelete: 'restrict' }),
  contatoId: uuid('contato_id')
    .notNull()
    .references(() => contato.id, { onDelete: 'restrict' }),
  tipo: tipoDocumentoEnum('tipo').notNull(),
  titulo: text('titulo'),
  versaoModelo: text('versao_modelo').notNull(),
  caminhoPdf: text('caminho_pdf').notNull(), // armazenamento de objetos, bucket com retenção
  sha256: text('sha256').notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
})

export const envelope = pgTable(
  'envelope',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    negocioId: uuid('negocio_id')
      .notNull()
      .references(() => negocio.id, { onDelete: 'restrict' }),
    contatoId: uuid('contato_id')
      .notNull()
      .references(() => contato.id, { onDelete: 'restrict' }),
    nomeSignatario: text('nome_signatario').notNull(),
    cpfSignatarioCifrado: text('cpf_signatario_cifrado'), // pgcrypto
    numeroWhatsapp: text('numero_whatsapp'), // mesmo número da triagem; sem número, só e-mail
    email: text('email'),
    opcoes: jsonb('opcoes')
      .$type<OpcoesEnvelope>()
      .notNull()
      .default({ whatsapp: true, email: true, selfie: true, localizacao: true, govbr: false }),
    exigeEscritorio: boolean('exige_escritorio').notNull().default(false),
    codigoVerificacao: text('codigo_verificacao'), // CJ-XXXX-XXXX, impresso no certificado
    codigoEnviadoEm: timestamp('codigo_enviado_em', { withTimezone: true }),
    escritorioAssinouEm: timestamp('escritorio_assinou_em', { withTimezone: true }),
    escritorioAssinouPor: uuid('escritorio_assinou_por').references(() => usuario.id),
    tokenHash: text('token_hash').notNull(), // só o hash do token do link
    codigoHash: text('codigo_hash'), // código de 6 dígitos, só o hash
    codigoExpiraEm: timestamp('codigo_expira_em', { withTimezone: true }),
    tentativasCodigo: integer('tentativas_codigo').notNull().default(0),
    status: statusEnvelopeEnum('status').notNull().default('enviado'),
    expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(), // 7 dias
    assinadoEm: timestamp('assinado_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    criadoPor: uuid('criado_por').references(() => usuario.id),
  },
  (table) => [
    uniqueIndex('unico_envelope_token').on(table.tokenHash),
    uniqueIndex('unico_envelope_codigo_verificacao').on(table.codigoVerificacao),
    index('idx_envelope_contato').on(table.contaId, table.contatoId),
    index('idx_envelope_conta_status').on(table.contaId, table.status),
  ],
)

export const envelopeDocumento = pgTable(
  'envelope_documento',
  {
    envelopeId: uuid('envelope_id')
      .notNull()
      .references(() => envelope.id, { onDelete: 'restrict' }),
    documentoId: uuid('documento_id')
      .notNull()
      .references(() => documentoAssinavel.id, { onDelete: 'restrict' }),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.envelopeId, table.documentoId] })],
)

// Somente inserção. hash = sha256(hashAnterior + tipo + ocorridoEm + ip + userAgent + dados).
export const eventoAssinatura = pgTable(
  'evento_assinatura',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sequencia: bigserial('sequencia', { mode: 'number' }).notNull(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    envelopeId: uuid('envelope_id')
      .notNull()
      .references(() => envelope.id, { onDelete: 'restrict' }),
    tipo: tipoEventoAssinaturaEnum('tipo').notNull(),
    ocorridoEm: timestamp('ocorrido_em', { withTimezone: true }).notNull().defaultNow(), // relógio do servidor
    ip: text('ip'),
    userAgent: text('user_agent'),
    dados: jsonb('dados').$type<Record<string, unknown>>().notNull().default({}),
    hashAnterior: text('hash_anterior'),
    hash: text('hash').notNull(),
  },
  (table) => [index('idx_evento_assinatura_envelope').on(table.envelopeId, table.sequencia)],
)

// evidencia_final.enviado_cliente_em precisa ser gravado no INSERT (enviar antes de registrar):
// a tabela não aceita UPDATE.
export const evidenciaFinal = pgTable('evidencia_final', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  envelopeId: uuid('envelope_id')
    .notNull()
    .unique()
    .references(() => envelope.id, { onDelete: 'restrict' }),
  caminhoPdfAssinado: text('caminho_pdf_assinado').notNull(), // original + página de evidências
  sha256Final: text('sha256_final').notNull(),
  manifesto: jsonb('manifesto').notNull(), // resumo dos eventos
  carimboTempoTipo: text('carimbo_tempo_tipo'), // 'rfc3161' | 'opentimestamps'
  carimboTempo: text('carimbo_tempo'), // token/prova em base64
  enviadoClienteEm: timestamp('enviado_cliente_em', { withTimezone: true }),
  guardarAte: timestamp('guardar_ate', { withTimezone: true }).notNull(), // fim do contrato + 5 anos
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
})
