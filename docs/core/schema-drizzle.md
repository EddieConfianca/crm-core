# CRM Core - Schema Drizzle

# Schema Drizzle — CRM Core

> **Estado em 13/12/2026.** O banco tem **41 tabelas**: as 25 do core descritas aqui e 16 em
> módulos (`schema/modulos/`): Atendimento (`conversa`, `mensagem`, `triagem`, `estado_bot`,
> `consentimento`, `dado_sensivel`), Assinatura (`documento_assinavel`, `envelope`,
> `envelope_documento`, `evento_assinatura`, `evidencia_final`) e Plataforma (`conta_modulo`,
> `canal_whatsapp`, `uso_diario`, `config_ia`, `roteiro_versao`). Mudanças no core depois desta
> especificação: `negocio.motivo_perda`, `conta.logo` (data URL PNG/JPEG/WebP até 256 px, formato
> checado por constraint), `canal_whatsapp.nome_escritorio`. Há ainda a view `conversa_resumo`.
> A fonte da verdade é o código em `packages/db/schema/` e o snapshot em
> `supabase/migrations/meta/`; a lista de tabelas com o que cada uma faz está no doc
> "CRM Jurídico ColaresJur — documentação técnica".


Convenções:

- Nomes de tabela em **singular, snake_case**.
- Nomes de coluna em **snake_case**.
- Nomes de campo no TypeScript em **camelCase**.
- Toda tabela tem `conta_id` (exceto `conta` e `usuario`).
- Timestamps com `timestamp with time zone`.

---

## Estrutura de pastas

```
packages/db/
  schema/
    index.ts
    enums.ts
    conta.ts
    usuario.ts
    convite.ts
    contato.ts
    telefone-contato.ts
    empresa.ts
    servico.ts
    pipeline.ts
    etapa.ts
    negocio.ts
    atividade.ts
    nota.ts
    anexo.ts
    campo-personalizado.ts
    valor-campo-personalizado.ts
    automacao.ts
    execucao-automacao.ts
    evento.ts
    importacao.ts
    exportacao.ts
    registro-auditoria.ts
    configuracao-label.ts
    configuracao-captura.ts
    integracao-google-agenda.ts
  policies/
    (arquivos SQL, próximos)
  functions/
    (auth_conta_id.sql, próximo)
  migrations/
    (geradas pelo drizzle-kit)
```

---

## `enums.ts`

```tsx
import { pgEnum } from 'drizzle-orm/pg-core'

export const papelUsuarioEnum = pgEnum('papel_usuario', [
  'dono', 'admin', 'membro',
])

export const planoEnum = pgEnum('plano', [
  'free', 'pro', 'business',
])

export const origemContatoEnum = pgEnum('origem_contato', [
  'manual', 'link', 'whatsapp', 'importacao',
])

export const tipoEtapaEnum = pgEnum('tipo_etapa', [
  'aberta', 'ganha', 'perdida',
])

export const statusNegocioEnum = pgEnum('status_negocio', [
  'aberto', 'ganho', 'perdido',
])

export const tipoAtividadeEnum = pgEnum('tipo_atividade', [
  'tarefa', 'lembrete', 'ligacao', 'whatsapp', 'email', 'reuniao', 'outro',
])

export const resultadoAtividadeEnum = pgEnum('resultado_atividade', [
  'respondeu', 'agendou', 'pediu_preco', 'sem_interesse', 'outro',
])

export const tipoCampoEnum = pgEnum('tipo_campo', [
  'texto', 'numero', 'data', 'booleano', 'selecao',
])

export const entidadeCampoEnum = pgEnum('entidade_campo', [
  'contato', 'empresa', 'negocio',
])

export const statusImportacaoEnum = pgEnum('status_importacao', [
  'pendente', 'processando', 'concluida', 'erro',
])

export const formatoExportacaoEnum = pgEnum('formato_exportacao', [
  'csv', 'json',
])

export const entidadeExportacaoEnum = pgEnum('entidade_exportacao', [
  'contato', 'empresa', 'negocio', 'atividade', 'nota', 'anexo', 'tudo',
])

export const statusExportacaoEnum = pgEnum('status_exportacao', [
  'pendente', 'processando', 'concluida', 'erro',
])

export const acaoAuditoriaEnum = pgEnum('acao_auditoria', [
  'criar', 'atualizar', 'remover',
])

export const gatilhoAutomacaoEnum = pgEnum('gatilho_automacao', [
  'contato.criado',
  'negocio.criado',
  'negocio.etapa_alterada',
  'negocio.ganho',
  'negocio.perdido',
  'atividade.concluida',
])

export const statusExecucaoEnum = pgEnum('status_execucao', [
  'pendente', 'executando', 'sucesso', 'erro',
])

export const labelTelefoneEnum = pgEnum('label_telefone', [
  'celular', 'comercial', 'residencial', 'whatsapp', 'outro',
])
```

---

## `conta.ts`

```tsx
import { pgTable, uuid, text, timestamp, boolean } from 'drizzle-orm/pg-core'
import { planoEnum } from './enums'

export const conta = pgTable('conta', {
  id: uuid('id').primaryKey().defaultRandom(),
  nome: text('nome').notNull(),
  slug: text('slug').notNull().unique(),
  plano: planoEnum('plano').notNull().default('free'),
  fusoHorario: text('fuso_horario').notNull().default('America/Sao_Paulo'),
  ativo: boolean('ativo').notNull().default(true),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  deletadoEm: timestamp('deletado_em', { withTimezone: true }),
})
```

---

## `usuario.ts`

```tsx
import { pgTable, uuid, text, timestamp, boolean } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { papelUsuarioEnum } from './enums'

export const usuario = pgTable('usuario', {
  // id = auth.users.id do Supabase
  id: uuid('id').primaryKey(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  email: text('email').notNull(),
  papel: papelUsuarioEnum('papel').notNull().default('membro'),
  ativo: boolean('ativo').notNull().default(true),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `convite.ts`

```tsx
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { papelUsuarioEnum } from './enums'

export const convite = pgTable('convite', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  papel: papelUsuarioEnum('papel').notNull().default('membro'),
  token: text('token').notNull().unique(),
  expiraEm: timestamp('expira_em', { withTimezone: true }).notNull(),
  aceitoEm: timestamp('aceito_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `empresa.ts`

```tsx
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'

export const empresa = pgTable('empresa', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  telefone: text('telefone'),
  email: text('email'),
  site: text('site'),
  endereco: text('endereco'),
  cidade: text('cidade'),
  estado: text('estado'),
  observacoes: text('observacoes'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
  deletadoEm: timestamp('deletado_em', { withTimezone: true }),
})
```

---

## `contato.ts`

```tsx
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { empresa } from './empresa'
import { usuario } from './usuario'
import { origemContatoEnum } from './enums'

export const contato = pgTable('contato', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  email: text('email'),
  empresaId: uuid('empresa_id').references(() => empresa.id, { onDelete: 'set null' }),
  cargo: text('cargo'),
  origem: origemContatoEnum('origem').notNull().default('manual'),
  origemDetalhe: text('origem_detalhe'),
  observacoes: text('observacoes'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
  deletadoEm: timestamp('deletado_em', { withTimezone: true }),
})
```

---

## `telefone-contato.ts`

```tsx
import { pgTable, uuid, text, boolean, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { labelTelefoneEnum } from './enums'

export const telefoneContato = pgTable('telefone_contato', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  contatoId: uuid('contato_id').notNull().references(() => contato.id, { onDelete: 'cascade' }),
  telefoneNormalizado: text('telefone_normalizado').notNull(),
  ddd: text('ddd'),
  telefoneOriginal: text('telefone_original'),
  label: labelTelefoneEnum('label').notNull().default('celular'),
  principal: boolean('principal').notNull().default(false),
  telefoneInvalido: boolean('telefone_invalido').notNull().default(false),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  unicoDddTelefone: uniqueIndex('unico_ddd_telefone')
    .on(table.contaId, table.ddd, table.telefoneNormalizado),
}))
```

---

## `servico.ts`

```tsx
import { pgTable, uuid, text, integer, boolean, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'

export const servico = pgTable('servico', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  cor: text('cor').notNull().default('#2563EB'),
  ativo: boolean('ativo').notNull().default(true),
  ordem: integer('ordem').notNull().default(0),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `pipeline.ts`

```tsx
import { pgTable, uuid, text, integer, boolean, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'

export const pipeline = pgTable('pipeline', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  padrao: boolean('padrao').notNull().default(false),
  ordem: integer('ordem').notNull().default(0),
  arquivado: boolean('arquivado').notNull().default(false),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `etapa.ts`

```tsx
import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core'
import { pipeline } from './pipeline'
import { tipoEtapaEnum } from './enums'

export const etapa = pgTable('etapa', {
  id: uuid('id').primaryKey().defaultRandom(),
  pipelineId: uuid('pipeline_id').notNull().references(() => pipeline.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  ordem: integer('ordem').notNull(),
  tipo: tipoEtapaEnum('tipo').notNull().default('aberta'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

**Nota:** o hard cap de 9 etapas é validado na aplicação, não no banco. Constraint condicional no Postgres é possível, mas complica. Deixamos no backend.

---

## `negocio.ts`

```tsx
import { pgTable, uuid, text, decimal, date, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { empresa } from './empresa'
import { servico } from './servico'
import { pipeline } from './pipeline'
import { etapa } from './etapa'
import { usuario } from './usuario'
import { statusNegocioEnum } from './enums'

export const negocio = pgTable('negocio', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  contatoId: uuid('contato_id').notNull().references(() => contato.id, { onDelete: 'cascade' }),
  empresaId: uuid('empresa_id').references(() => empresa.id, { onDelete: 'set null' }),
  servicoId: uuid('servico_id').references(() => servico.id, { onDelete: 'set null' }),
  pipelineId: uuid('pipeline_id').notNull().references(() => pipeline.id),
  etapaId: uuid('etapa_id').notNull().references(() => etapa.id),
  valor: decimal('valor', { precision: 12, scale: 2 }),
  moeda: text('moeda').notNull().default('BRL'),
  dataFechamentoPrevista: date('data_fechamento_prevista'),
  status: statusNegocioEnum('status').notNull().default('aberto'),
  observacoes: text('observacoes'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
  deletadoEm: timestamp('deletado_em', { withTimezone: true }),
})
```

**Nota:** sem campo `titulo`. O título visual é o nome do contato + chip do serviço.

---

## `atividade.ts`

```tsx
import { pgTable, uuid, text, boolean, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { negocio } from './negocio'
import { usuario } from './usuario'
import { tipoAtividadeEnum, resultadoAtividadeEnum } from './enums'

export const atividade = pgTable('atividade', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  tipo: tipoAtividadeEnum('tipo').notNull(),
  titulo: text('titulo').notNull(),
  descricao: text('descricao'),
  contatoId: uuid('contato_id').references(() => contato.id, { onDelete: 'cascade' }),
  negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'cascade' }),
  dataVencimento: timestamp('data_vencimento', { withTimezone: true }),
  concluida: boolean('concluida').notNull().default(false),
  concluidaEm: timestamp('concluida_em', { withTimezone: true }),
  resultado: resultadoAtividadeEnum('resultado'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
})
```

---

## `nota.ts`

```tsx
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { negocio } from './negocio'
import { usuario } from './usuario'

export const nota = pgTable('nota', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  conteudo: text('conteudo').notNull(),
  contatoId: uuid('contato_id').references(() => contato.id, { onDelete: 'cascade' }),
  negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'cascade' }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
})
```

---

## `anexo.ts`

```tsx
import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { contato } from './contato'
import { negocio } from './negocio'
import { atividade } from './atividade'
import { usuario } from './usuario'

export const anexo = pgTable('anexo', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  url: text('url').notNull(),
  tipoMime: text('tipo_mime').notNull(),
  tamanhoBytes: integer('tamanho_bytes').notNull(),
  contatoId: uuid('contato_id').references(() => contato.id, { onDelete: 'cascade' }),
  negocioId: uuid('negocio_id').references(() => negocio.id, { onDelete: 'cascade' }),
  atividadeId: uuid('atividade_id').references(() => atividade.id, { onDelete: 'cascade' }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  criadoPor: uuid('criado_por').references(() => usuario.id),
})
```

---

## `campo-personalizado.ts`

```tsx
import { pgTable, uuid, text, integer, boolean, jsonb, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { tipoCampoEnum, entidadeCampoEnum } from './enums'

export const campoPersonalizado = pgTable('campo_personalizado', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  entidade: entidadeCampoEnum('entidade').notNull(),
  nomeInterno: text('nome_interno').notNull(),
  label: text('label').notNull(),
  tipo: tipoCampoEnum('tipo').notNull(),
  opcoes: jsonb('opcoes').$type<string[]>(),
  obrigatorio: boolean('obrigatorio').notNull().default(false),
  ordem: integer('ordem').notNull().default(0),
  ativo: boolean('ativo').notNull().default(true),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `valor-campo-personalizado.ts`

```tsx
import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { campoPersonalizado } from './campo-personalizado'

export const valorCampoPersonalizado = pgTable('valor_campo_personalizado', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  campoId: uuid('campo_id').notNull().references(() => campoPersonalizado.id, { onDelete: 'cascade' }),
  entidadeId: uuid('entidade_id').notNull(),
  valor: text('valor'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  idxCampoEntidade: index('idx_campo_entidade').on(table.campoId, table.entidadeId),
}))
```

**Nota:** `entidadeId` é polimórfico (aponta para contato, empresa ou negócio). Sem FK, porque Postgres não suporta FK polimórfica. A integridade é garantida na aplicação.

---

## `automacao.ts`

```tsx
import { pgTable, uuid, text, boolean, jsonb, integer, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { gatilhoAutomacaoEnum } from './enums'

export type CondicaoAutomacao = {
  campo: string
  operador: 'igual' | 'diferente' | 'maior' | 'menor' | 'contem' | 'vazio' | 'preenchido'
  valor: string | number | boolean | null
}

export type AcaoAutomacao = {
  tipo: 'criar_tarefa' | 'criar_nota' | 'mover_etapa' | 'atribuir_usuario' | 'webhook'
  parametros: Record<string, unknown>
}

export const automacao = pgTable('automacao', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  ativo: boolean('ativo').notNull().default(false),
  gatilho: gatilhoAutomacaoEnum('gatilho').notNull(),
  condicoes: jsonb('condicoes').$type<CondicaoAutomacao[]>().notNull().default([]),
  acoes: jsonb('acoes').$type<AcaoAutomacao[]>().notNull().default([]),
  ordem: integer('ordem').notNull().default(0),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `execucao-automacao.ts`

```tsx
import { pgTable, uuid, text, jsonb, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { automacao } from './automacao'
import { statusExecucaoEnum } from './enums'

export const execucaoAutomacao = pgTable('execucao_automacao', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  automacaoId: uuid('automacao_id').notNull().references(() => automacao.id, { onDelete: 'cascade' }),
  evento: jsonb('evento').notNull(),
  status: statusExecucaoEnum('status').notNull().default('pendente'),
  erro: text('erro'),
  iniciadoEm: timestamp('iniciado_em', { withTimezone: true }),
  concluidoEm: timestamp('concluido_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `evento.ts`

```tsx
import { pgTable, uuid, text, jsonb, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'

export const evento = pgTable('evento', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  tipo: text('tipo').notNull(),
  payload: jsonb('payload').notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `importacao.ts`

```tsx
import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'
import { statusImportacaoEnum } from './enums'

export const importacao = pgTable('importacao', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  usuarioId: uuid('usuario_id').notNull().references(() => usuario.id),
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
```

---

## `exportacao.ts`

```tsx
import { pgTable, uuid, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'
import { formatoExportacaoEnum, entidadeExportacaoEnum, statusExportacaoEnum } from './enums'

export const exportacao = pgTable('exportacao', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  usuarioId: uuid('usuario_id').notNull().references(() => usuario.id),
  entidade: entidadeExportacaoEnum('entidade').notNull(),
  formato: formatoExportacaoEnum('formato').notNull(),
  status: statusExportacaoEnum('status').notNull().default('pendente'),
  url: text('url'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  concluidaEm: timestamp('concluida_em', { withTimezone: true }),
})
```

---

## `registro-auditoria.ts`

```tsx
import { pgTable, uuid, text, timestamp, index } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'
import { acaoAuditoriaEnum } from './enums'

export const registroAuditoria = pgTable('registro_auditoria', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  usuarioId: uuid('usuario_id').references(() => usuario.id, { onDelete: 'set null' }),
  entidade: text('entidade').notNull(),
  entidadeId: uuid('entidade_id').notNull(),
  acao: acaoAuditoriaEnum('acao').notNull(),
  campo: text('campo'),
  valorAnterior: text('valor_anterior'),
  valorNovo: text('valor_novo'),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  idxEntidade: index('idx_auditoria_entidade').on(table.entidade, table.entidadeId),
  idxContaCriado: index('idx_auditoria_conta_criado').on(table.contaId, table.criadoEm),
}))
```

---

## `configuracao-label.ts`

```tsx
import { pgTable, uuid, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'
import { conta } from './conta'

export const configuracaoLabel = pgTable('configuracao_label', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  chave: text('chave').notNull(),
  valor: text('valor').notNull(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
}, (table) => ({
  unicoContaChave: uniqueIndex('unico_conta_chave').on(table.contaId, table.chave),
}))
```

---

## `configuracao-captura.ts`

```tsx
import { pgTable, uuid, boolean, text, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { pipeline } from './pipeline'
import { etapa } from './etapa'

export const configuracaoCaptura = pgTable('configuracao_captura', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().unique().references(() => conta.id, { onDelete: 'cascade' }),
  pipelineId: uuid('pipeline_id').references(() => pipeline.id, { onDelete: 'set null' }),
  etapaId: uuid('etapa_id').references(() => etapa.id, { onDelete: 'set null' }),
  ativo: boolean('ativo').notNull().default(true),
  mensagemConfirmacao: text('mensagem_confirmacao').default('Cadastro feito. Obrigado!'),
  camposVisiveis: text('campos_visiveis').array(),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `integracao-google-agenda.ts`

```tsx
import { pgTable, uuid, text, boolean, timestamp } from 'drizzle-orm/pg-core'
import { conta } from './conta'
import { usuario } from './usuario'

export const integracaoGoogleAgenda = pgTable('integracao_google_agenda', {
  id: uuid('id').primaryKey().defaultRandom(),
  contaId: uuid('conta_id').notNull().references(() => conta.id, { onDelete: 'cascade' }),
  usuarioId: uuid('usuario_id').notNull().references(() => usuario.id, { onDelete: 'cascade' }),
  refreshTokenCriptografado: text('refresh_token_criptografado').notNull(),
  calendarId: text('calendar_id').default('primary'),
  ativo: boolean('ativo').notNull().default(true),
  canalNotificacaoId: text('canal_notificacao_id'),
  canalExpiraEm: timestamp('canal_expira_em', { withTimezone: true }),
  criadoEm: timestamp('criado_em', { withTimezone: true }).notNull().defaultNow(),
  atualizadoEm: timestamp('atualizado_em', { withTimezone: true }).notNull().defaultNow(),
})
```

---

## `index.ts`

```tsx
export * from './enums'
export * from './conta'
export * from './usuario'
export * from './convite'
export * from './empresa'
export * from './contato'
export * from './telefone-contato'
export * from './servico'
export * from './pipeline'
export * from './etapa'
export * from './negocio'
export * from './atividade'
export * from './nota'
export * from './anexo'
export * from './campo-personalizado'
export * from './valor-campo-personalizado'
export * from './automacao'
export * from './execucao-automacao'
export * from './evento'
export * from './importacao'
export * from './exportacao'
export * from './registro-auditoria'
export * from './configuracao-label'
export * from './configuracao-captura'
export * from './integracao-google-agenda'
```

---

## Índices recomendados (além dos já declarados)

Adicionar nas migrations:

```sql
-- Busca de contatos
CREATE INDEX idx_contato_conta_nome ON contato (conta_id, nome);
CREATE INDEX idx_contato_conta_email ON contato (conta_id, email);
CREATE INDEX idx_contato_conta_deletado ON contato (conta_id, deletado_em);

-- Telefones
CREATE INDEX idx_telefone_conta ON telefone_contato (conta_id);
CREATE INDEX idx_telefone_contato ON telefone_contato (contato_id);

-- Negócios
CREATE INDEX idx_negocio_conta_status ON negocio (conta_id, status);
CREATE INDEX idx_negocio_pipeline_etapa ON negocio (pipeline_id, etapa_id);
CREATE INDEX idx_negocio_contato ON negocio (contato_id);

-- Atividades
CREATE INDEX idx_atividade_conta_vencimento ON atividade (conta_id, data_vencimento);
CREATE INDEX idx_atividade_conta_concluida ON atividade (conta_id, concluida);
CREATE INDEX idx_atividade_contato ON atividade (contato_id);
CREATE INDEX idx_atividade_negocio ON atividade (negocio_id);

-- Auditoria (já tem)
-- Eventos (para replay de automação)
CREATE INDEX idx_evento_conta_tipo ON evento (conta_id, tipo, criado_em);

-- Execuções
CREATE INDEX idx_execucao_conta_status ON execucao_automacao (conta_id, status);
```

---

## Decisões que ficam registradas

| # | Decisão | Motivo |
| --- | --- | --- |
| 1 | `usuario.id` = `auth.users.id` | Simplifica RLS com `auth.uid()` |
| 2 | `conta_id` em todas as tabelas | Base do multi-tenancy |
| 3 | Soft delete só em `conta`, `empresa`, `contato`, `negocio` | Permite recuperação e mantém histórico |
| 4 | `valor_campo_personalizado` polimórfico | Sem FK, integridade na aplicação |
| 5 | Hard cap de 9 etapas na aplicação | Constraint condicional é complexa no Postgres |
| 6 | `automacao.condicoes` e `.acoes` em JSONB | Flexível, tipado no TypeScript |
| 7 | `refresh_token` do Google criptografado | Segurança |
| 8 | `configuracao_captura.camposVisiveis` como array | Simples, sem tabela extra |
| 9 | `RegistroAuditoria` sem soft delete | Auditoria não se apaga |
| 10 | `Evento` separado de `ExecucaoAutomacao` | Permite replay e debug |

---

Próximos passos:

1. **Policies RLS** em SQL para todas as tabelas.
2. **Função `auth_conta_id()`**.
3. **Migrations** geradas pelo `drizzle-kit`.
4. **Seed** de dados para desenvolvimento.

Quer que eu escreva as **policies RLS + função `auth_conta_id()`** agora?