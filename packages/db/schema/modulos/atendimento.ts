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
  boolean,
} from 'drizzle-orm/pg-core'
import { conta } from '../conta'
import { contato } from '../contato'
import { negocio } from '../negocio'
import { pipeline } from '../pipeline'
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

// Textos padrão da equipe (18/12): respostas prontas para a conversa. `usuario_id` nulo = da
// equipe toda (só admin cria); preenchido = só da pessoa. Uma "saudação ao assumir" por pessoa
// (índice parcial na migration de SQL). Marcadores {primeiro_nome}, {nome}, {meu_nome},
// {escritorio} são trocados na hora de usar (apps/web/lib/atendimento/textos.ts).
export const textoPadrao = pgTable(
  'texto_padrao',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    usuarioId: uuid('usuario_id').references(() => usuario.id, { onDelete: 'cascade' }),
    titulo: text('titulo').notNull(),
    texto: text('texto').notNull(),
    saudacao: boolean('saudacao').notNull().default(false),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_texto_padrao_conta').on(table.contaId)],
)

// Modo de cada pessoa no Atendimento (18/12): manual (o CRM prepara, a pessoa envia) ou
// autônomo (o CRM faz sozinho; hoje: manda a saudação ao assumir uma conversa).
export const modoAtendimentoEnum = pgEnum('modo_atendimento', ['manual', 'autonomo'])

export const preferenciaAtendimento = pgTable('preferencia_atendimento', {
  id: uuid('id').primaryKey().defaultRandom(),
  usuarioId: uuid('usuario_id')
    .notNull()
    .unique()
    .references(() => usuario.id, { onDelete: 'cascade' }),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  modo: modoAtendimentoEnum('modo').notNull().default('manual'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})

// Lembretes (follow-up) quando a equipe devolve a conversa ao bot (18/12). Um por funil; sem
// linha, vale o padrão do app (3 lembretes, 24 h entre eles). `lembretes`: [{ horas, texto }].
export const followUpFunil = pgTable('follow_up_funil', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id')
    .notNull()
    .references(() => conta.id, { onDelete: 'cascade' }),
  pipelineId: uuid('pipeline_id')
    .notNull()
    .unique()
    .references(() => pipeline.id, { onDelete: 'cascade' }),
  ativo: boolean('ativo').notNull().default(true),
  lembretes: jsonb('lembretes').$type<{ horas: number; texto: string }[]>().notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})

export const statusFollowUpEnum = pgEnum('status_follow_up', [
  'ativo',
  'respondido',
  'esgotado',
  'cancelado',
])

// Conversa devolvida ao bot: lembretes copiados do funil na hora de devolver, quantos já foram
// e quando sai o próximo. Uma ativa por conversa (índice parcial na migration de SQL).
export const followUp = pgTable(
  'follow_up',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    contaId: uuid('conta_id')
      .notNull()
      .references(() => conta.id, { onDelete: 'cascade' }),
    conversaId: uuid('conversa_id')
      .notNull()
      .references(() => conversa.id, { onDelete: 'cascade' }),
    devolvidoPor: uuid('devolvido_por').references(() => usuario.id, { onDelete: 'set null' }),
    lembretes: jsonb('lembretes').$type<{ horas: number; texto: string }[]>().notNull(),
    enviados: integer('enviados').notNull().default(0),
    proximoEm: timestamp('proximo_em', { withTimezone: true }).notNull(),
    status: statusFollowUpEnum('status').notNull().default('ativo'),
    criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_follow_up_vencidos').on(table.contaId, table.status, table.proximoEm)],
)
