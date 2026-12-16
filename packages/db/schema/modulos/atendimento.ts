// Módulo Atendimento — bot de triagem no WhatsApp (base: docs/modulos/atendimento.ts).
// Fica fora do core: o core não conhece o bot. Mesmas convenções do CRM Core:
// tabela no singular, snake_case, conta_id em tudo, timestamps com timezone.
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  jsonb,
  timestamp,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { conta } from '../conta'
import { contato } from '../contato'
import { negocio } from '../negocio'
import { servico } from '../servico'
import { usuario } from '../usuario'

export const statusConversaEnum = pgEnum('status_conversa', [
  'bot', // bot atendendo
  'humano', // alguém assumiu; bot não responde mais
  'encerrada',
])

// Rede de onde a conversa veio (E8, 16/12): WhatsApp (Evolution), Instagram e Facebook (Messenger).
export const canalConversaEnum = pgEnum('canal_conversa', ['whatsapp', 'instagram', 'facebook'])

export const autorMensagemEnum = pgEnum('autor_mensagem', ['cliente', 'bot', 'humano'])

export const tipoMensagemEnum = pgEnum('tipo_mensagem', [
  'texto',
  'audio',
  'imagem',
  'documento',
  'outro',
])

export const desfechoTriagemEnum = pgEnum('desfecho_triagem', [
  'em_andamento',
  'reuniao',
  'desqualificado',
  'humano',
])

// Uma conversa por número de WhatsApp, ou por pessoa no Instagram/Facebook (id_rede). O bot só
// atende conversa criada para contato novo.
export const conversa = pgTable(
  'conversa',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    contatoId: uuid('contato_id')
      .notNull()
      .references(() => contato.id, { onDelete: 'cascade' }),
    canal: canalConversaEnum('canal').notNull().default('whatsapp'),
    // Número como chegou do WhatsApp (E.164 sem "+"), ex.: 5596991234567. Só no canal whatsapp.
    numeroWhatsapp: text('numero_whatsapp'),
    // Id da pessoa na rede (PSID do Messenger ou IGSID do Instagram). Só nos canais da Meta.
    idRede: text('id_rede'),
    // Instância da Evolution (whatsapp) ou id da Página / conta do Instagram que recebeu.
    instancia: text('instancia').notNull(),
    status: statusConversaEnum('status').notNull().default('bot'),
    assumidaPor: uuid('assumida_por').references(() => usuario.id),
    assumidaEm: timestamp('assumida_em', { withTimezone: true }),
    encerradaEm: timestamp('encerrada_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('unico_conversa_conta_numero').on(table.contaId, table.numeroWhatsapp),
    uniqueIndex('unico_conversa_conta_canal_rede').on(table.contaId, table.canal, table.idRede),
    index('idx_conversa_conta_status').on(table.contaId, table.status),
  ],
)

export const mensagem = pgTable(
  'mensagem',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    conversaId: uuid('conversa_id')
      .notNull()
      .references(() => conversa.id, { onDelete: 'cascade' }),
    autor: autorMensagemEnum('autor').notNull(),
    tipo: tipoMensagemEnum('tipo').notNull().default('texto'),
    conteudo: text('conteudo'), // texto ou transcrição
    midiaCaminho: text('midia_caminho'), // caminho no armazenamento de objetos
    idExterno: text('id_externo'), // id da mensagem na Evolution (idempotência)
    autorUsuarioId: uuid('autor_usuario_id').references(() => usuario.id),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_mensagem_conversa').on(table.conversaId, table.criadoEm),
    uniqueIndex('unico_mensagem_id_externo').on(table.contaId, table.idExterno),
  ],
)

// Estado da triagem. `campos` guarda o que a IA extraiu e o motor de regras validou.
// Dados sensíveis (CPF, saúde) NÃO vão em `campos`: vão em `dado_sensivel`.
export const triagem = pgTable(
  'triagem',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    conversaId: uuid('conversa_id')
      .notNull()
      .references(() => conversa.id, { onDelete: 'cascade' }),
    contatoId: uuid('contato_id')
      .notNull()
      .references(() => contato.id, { onDelete: 'cascade' }),
    negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'set null' }),
    servicoId: uuid('servico_id').references(() => servico.id, { onDelete: 'set null' }),
    roteiro: text('roteiro').notNull(), // ex.: 'salario_maternidade'
    versaoRegras: text('versao_regras').notNull(), // ex.: '2026-12-01' — auditoria do desfecho
    etapaAtual: text('etapa_atual').notNull(), // ex.: 'M4'
    campos: jsonb('campos').$type<Record<string, unknown>>().notNull().default({}),
    tentativasInvalidas: integer('tentativas_invalidas').notNull().default(0),
    desfecho: desfechoTriagemEnum('desfecho').notNull().default('em_andamento'),
    motivoDesfecho: text('motivo_desfecho'),
    concluidaEm: timestamp('concluida_em', { withTimezone: true }),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_triagem_conta_desfecho').on(table.contaId, table.desfecho)],
)

// CPF, diagnóstico, CID etc. Valor cifrado com pgcrypto (pgp_sym_encrypt) usando
// chave fora do banco (variável de ambiente do servidor). Nunca em texto aberto.
export const dadoSensivel = pgTable('dado_sensivel', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  contatoId: uuid('contato_id')
    .notNull()
    .references(() => contato.id, { onDelete: 'cascade' }),
  tipo: text('tipo').notNull(), // 'cpf' | 'laudo' | 'diagnostico' ...
  valorCifrado: text('valor_cifrado').notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
})

// Consentimento LGPD dado no início da conversa. É prova: a conta só insere e lê;
// revogação é gravada pela integração (service_role) em revogado_em ou em linha nova.
export const consentimento = pgTable('consentimento', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  contatoId: uuid('contato_id')
    .notNull()
    .references(() => contato.id, { onDelete: 'cascade' }),
  conversaId: uuid('conversa_id').references(() => conversa.id, { onDelete: 'set null' }),
  finalidade: text('finalidade').notNull(), // 'triagem_e_contato'
  versaoTexto: text('versao_texto').notNull(), // versão do aviso de privacidade mostrado
  aceitoEm: timestamp('aceito_em', { withTimezone: true }).notNull(),
  revogadoEm: timestamp('revogado_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
})

// Estado do bot do WhatsApp em cada conversa (motor de diálogo de @crmcore/juridico, em JSON),
// entre uma mensagem e outra. Técnico: só a integração (service_role) grava; admin/dono leem.
// Sem dado sensível: o laudo (B4) é a última pergunta e sai do estado antes de gravar.
// `processado_ate`: criado_em da última mensagem do cliente que o bot já leu.
export const estadoBot = pgTable('estado_bot', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  conversaId: uuid('conversa_id')
    .notNull()
    .unique()
    .references(() => conversa.id, { onDelete: 'cascade' }),
  estado: jsonb('estado').$type<Record<string, unknown>>().notNull(),
  processadoAte: timestamp('processado_ate', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
