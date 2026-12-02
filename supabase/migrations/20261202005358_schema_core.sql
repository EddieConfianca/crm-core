CREATE TYPE "public"."acao_auditoria" AS ENUM('criar', 'atualizar', 'remover');--> statement-breakpoint
CREATE TYPE "public"."entidade_campo" AS ENUM('contato', 'empresa', 'negocio');--> statement-breakpoint
CREATE TYPE "public"."entidade_exportacao" AS ENUM('contato', 'empresa', 'negocio', 'atividade', 'nota', 'anexo', 'tudo');--> statement-breakpoint
CREATE TYPE "public"."formato_exportacao" AS ENUM('csv', 'json');--> statement-breakpoint
CREATE TYPE "public"."gatilho_automacao" AS ENUM('contato.criado', 'negocio.criado', 'negocio.etapa_alterada', 'negocio.ganho', 'negocio.perdido', 'atividade.concluida');--> statement-breakpoint
CREATE TYPE "public"."label_telefone" AS ENUM('celular', 'comercial', 'residencial', 'whatsapp', 'outro');--> statement-breakpoint
CREATE TYPE "public"."origem_contato" AS ENUM('manual', 'link', 'whatsapp', 'importacao');--> statement-breakpoint
CREATE TYPE "public"."papel_usuario" AS ENUM('dono', 'admin', 'membro');--> statement-breakpoint
CREATE TYPE "public"."plano" AS ENUM('free', 'pro', 'business', 'interno');--> statement-breakpoint
CREATE TYPE "public"."resultado_atividade" AS ENUM('respondeu', 'agendou', 'pediu_preco', 'sem_interesse', 'outro');--> statement-breakpoint
CREATE TYPE "public"."status_execucao" AS ENUM('pendente', 'executando', 'sucesso', 'erro');--> statement-breakpoint
CREATE TYPE "public"."status_exportacao" AS ENUM('pendente', 'processando', 'concluida', 'erro');--> statement-breakpoint
CREATE TYPE "public"."status_importacao" AS ENUM('pendente', 'processando', 'concluida', 'erro');--> statement-breakpoint
CREATE TYPE "public"."status_negocio" AS ENUM('aberto', 'ganho', 'perdido');--> statement-breakpoint
CREATE TYPE "public"."tipo_atividade" AS ENUM('tarefa', 'lembrete', 'ligacao', 'whatsapp', 'email', 'reuniao', 'outro');--> statement-breakpoint
CREATE TYPE "public"."tipo_campo" AS ENUM('texto', 'numero', 'data', 'booleano', 'selecao');--> statement-breakpoint
CREATE TYPE "public"."tipo_etapa" AS ENUM('aberta', 'ganha', 'perdida');--> statement-breakpoint
CREATE TABLE "conta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"slug" text NOT NULL,
	"plano" "plano" DEFAULT 'free' NOT NULL,
	"fuso_horario" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"deletado_em" timestamp with time zone,
	CONSTRAINT "conta_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "usuario" (
	"id" uuid PRIMARY KEY NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"email" text NOT NULL,
	"papel" "papel_usuario" DEFAULT 'membro' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "convite" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"email" text NOT NULL,
	"papel" "papel_usuario" DEFAULT 'membro' NOT NULL,
	"token" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"aceito_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "convite_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "empresa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"telefone" text,
	"email" text,
	"site" text,
	"endereco" text,
	"cidade" text,
	"estado" text,
	"observacoes" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid,
	"deletado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "contato" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"email" text,
	"empresa_id" uuid,
	"cargo" text,
	"origem" "origem_contato" DEFAULT 'manual' NOT NULL,
	"origem_detalhe" text,
	"observacoes" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"responsavel_id" uuid,
	"criado_por" uuid,
	"deletado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "telefone_contato" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"telefone_normalizado" text NOT NULL,
	"ddd" text,
	"telefone_original" text,
	"label" "label_telefone" DEFAULT 'celular' NOT NULL,
	"principal" boolean DEFAULT false NOT NULL,
	"telefone_invalido" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "servico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"cor" text DEFAULT '#2563EB' NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pipeline" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"padrao" boolean DEFAULT false NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"arquivado" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "etapa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pipeline_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"ordem" integer NOT NULL,
	"tipo" "tipo_etapa" DEFAULT 'aberta' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "negocio" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"empresa_id" uuid,
	"servico_id" uuid,
	"pipeline_id" uuid NOT NULL,
	"etapa_id" uuid NOT NULL,
	"valor" numeric(12, 2),
	"moeda" text DEFAULT 'BRL' NOT NULL,
	"data_fechamento_prevista" date,
	"status" "status_negocio" DEFAULT 'aberto' NOT NULL,
	"observacoes" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"responsavel_id" uuid,
	"criado_por" uuid,
	"deletado_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "atividade" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"tipo" "tipo_atividade" NOT NULL,
	"titulo" text NOT NULL,
	"descricao" text,
	"contato_id" uuid,
	"negocio_id" uuid,
	"data_vencimento" timestamp with time zone,
	"concluida" boolean DEFAULT false NOT NULL,
	"concluida_em" timestamp with time zone,
	"resultado" "resultado_atividade",
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid
);
--> statement-breakpoint
CREATE TABLE "nota" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"conteudo" text NOT NULL,
	"contato_id" uuid,
	"negocio_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid
);
--> statement-breakpoint
CREATE TABLE "anexo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"url" text NOT NULL,
	"tipo_mime" text NOT NULL,
	"tamanho_bytes" integer NOT NULL,
	"contato_id" uuid,
	"negocio_id" uuid,
	"atividade_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid
);
--> statement-breakpoint
CREATE TABLE "campo_personalizado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"entidade" "entidade_campo" NOT NULL,
	"nome_interno" text NOT NULL,
	"label" text NOT NULL,
	"tipo" "tipo_campo" NOT NULL,
	"opcoes" jsonb,
	"obrigatorio" boolean DEFAULT false NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "valor_campo_personalizado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"campo_id" uuid NOT NULL,
	"entidade_id" uuid NOT NULL,
	"valor" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "automacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"ativo" boolean DEFAULT false NOT NULL,
	"gatilho" "gatilho_automacao" NOT NULL,
	"condicoes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"acoes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ordem" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "execucao_automacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"automacao_id" uuid NOT NULL,
	"evento" jsonb NOT NULL,
	"status" "status_execucao" DEFAULT 'pendente' NOT NULL,
	"erro" text,
	"iniciado_em" timestamp with time zone,
	"concluido_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"payload" jsonb NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "importacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"nome_arquivo" text NOT NULL,
	"encoding_detectado" text,
	"delimitador_detectado" text,
	"status" "status_importacao" DEFAULT 'pendente' NOT NULL,
	"linhas_lidas" integer DEFAULT 0 NOT NULL,
	"contatos_criados" integer DEFAULT 0 NOT NULL,
	"contatos_atualizados" integer DEFAULT 0 NOT NULL,
	"empresas_criadas" integer DEFAULT 0 NOT NULL,
	"duplicados_ignorados" integer DEFAULT 0 NOT NULL,
	"erros" integer DEFAULT 0 NOT NULL,
	"url_relatorio" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"concluida_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "exportacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"entidade" "entidade_exportacao" NOT NULL,
	"formato" "formato_exportacao" NOT NULL,
	"status" "status_exportacao" DEFAULT 'pendente' NOT NULL,
	"url" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"concluida_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "registro_auditoria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"usuario_id" uuid,
	"entidade" text NOT NULL,
	"entidade_id" uuid NOT NULL,
	"acao" "acao_auditoria" NOT NULL,
	"campo" text,
	"valor_anterior" text,
	"valor_novo" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "configuracao_label" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"valor" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "configuracao_captura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"pipeline_id" uuid,
	"etapa_id" uuid,
	"ativo" boolean DEFAULT true NOT NULL,
	"mensagem_confirmacao" text DEFAULT 'Cadastro feito. Obrigado!',
	"campos_visiveis" text[],
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "configuracao_captura_conta_id_unique" UNIQUE("conta_id")
);
--> statement-breakpoint
CREATE TABLE "integracao_google_agenda" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"usuario_id" uuid NOT NULL,
	"refresh_token_criptografado" text NOT NULL,
	"calendar_id" text DEFAULT 'primary',
	"ativo" boolean DEFAULT true NOT NULL,
	"canal_notificacao_id" text,
	"canal_expira_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chave_api" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"prefixo" text NOT NULL,
	"hash" text NOT NULL,
	"escopos" text[] NOT NULL,
	"usuario_sistema_id" uuid,
	"ultimo_uso_em" timestamp with time zone,
	"revogada_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid
);
--> statement-breakpoint
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "convite" ADD CONSTRAINT "convite_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empresa" ADD CONSTRAINT "empresa_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "empresa" ADD CONSTRAINT "empresa_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato" ADD CONSTRAINT "contato_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato" ADD CONSTRAINT "contato_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato" ADD CONSTRAINT "contato_responsavel_id_usuario_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contato" ADD CONSTRAINT "contato_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telefone_contato" ADD CONSTRAINT "telefone_contato_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telefone_contato" ADD CONSTRAINT "telefone_contato_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "servico" ADD CONSTRAINT "servico_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline" ADD CONSTRAINT "pipeline_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "etapa" ADD CONSTRAINT "etapa_pipeline_id_pipeline_id_fk" FOREIGN KEY ("pipeline_id") REFERENCES "public"."pipeline"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_servico_id_servico_id_fk" FOREIGN KEY ("servico_id") REFERENCES "public"."servico"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_pipeline_id_pipeline_id_fk" FOREIGN KEY ("pipeline_id") REFERENCES "public"."pipeline"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_etapa_id_etapa_id_fk" FOREIGN KEY ("etapa_id") REFERENCES "public"."etapa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_responsavel_id_usuario_id_fk" FOREIGN KEY ("responsavel_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negocio" ADD CONSTRAINT "negocio_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atividade" ADD CONSTRAINT "atividade_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atividade" ADD CONSTRAINT "atividade_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atividade" ADD CONSTRAINT "atividade_negocio_id_negocio_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."negocio"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atividade" ADD CONSTRAINT "atividade_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_negocio_id_negocio_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."negocio"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nota" ADD CONSTRAINT "nota_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anexo" ADD CONSTRAINT "anexo_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anexo" ADD CONSTRAINT "anexo_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anexo" ADD CONSTRAINT "anexo_negocio_id_negocio_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."negocio"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anexo" ADD CONSTRAINT "anexo_atividade_id_atividade_id_fk" FOREIGN KEY ("atividade_id") REFERENCES "public"."atividade"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anexo" ADD CONSTRAINT "anexo_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campo_personalizado" ADD CONSTRAINT "campo_personalizado_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valor_campo_personalizado" ADD CONSTRAINT "valor_campo_personalizado_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "valor_campo_personalizado" ADD CONSTRAINT "valor_campo_personalizado_campo_id_campo_personalizado_id_fk" FOREIGN KEY ("campo_id") REFERENCES "public"."campo_personalizado"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "automacao" ADD CONSTRAINT "automacao_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execucao_automacao" ADD CONSTRAINT "execucao_automacao_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "execucao_automacao" ADD CONSTRAINT "execucao_automacao_automacao_id_automacao_id_fk" FOREIGN KEY ("automacao_id") REFERENCES "public"."automacao"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evento" ADD CONSTRAINT "evento_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacao" ADD CONSTRAINT "importacao_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "importacao" ADD CONSTRAINT "importacao_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exportacao" ADD CONSTRAINT "exportacao_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exportacao" ADD CONSTRAINT "exportacao_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_auditoria" ADD CONSTRAINT "registro_auditoria_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registro_auditoria" ADD CONSTRAINT "registro_auditoria_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracao_label" ADD CONSTRAINT "configuracao_label_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracao_captura" ADD CONSTRAINT "configuracao_captura_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracao_captura" ADD CONSTRAINT "configuracao_captura_pipeline_id_pipeline_id_fk" FOREIGN KEY ("pipeline_id") REFERENCES "public"."pipeline"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "configuracao_captura" ADD CONSTRAINT "configuracao_captura_etapa_id_etapa_id_fk" FOREIGN KEY ("etapa_id") REFERENCES "public"."etapa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integracao_google_agenda" ADD CONSTRAINT "integracao_google_agenda_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integracao_google_agenda" ADD CONSTRAINT "integracao_google_agenda_usuario_id_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuario"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chave_api" ADD CONSTRAINT "chave_api_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chave_api" ADD CONSTRAINT "chave_api_usuario_sistema_id_usuario_id_fk" FOREIGN KEY ("usuario_sistema_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chave_api" ADD CONSTRAINT "chave_api_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_contato_responsavel" ON "contato" USING btree ("conta_id","responsavel_id");--> statement-breakpoint
CREATE INDEX "idx_contato_conta_nome" ON "contato" USING btree ("conta_id","nome");--> statement-breakpoint
CREATE INDEX "idx_contato_conta_email" ON "contato" USING btree ("conta_id","email");--> statement-breakpoint
CREATE INDEX "idx_contato_conta_deletado" ON "contato" USING btree ("conta_id","deletado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_ddd_telefone" ON "telefone_contato" USING btree ("conta_id","ddd","telefone_normalizado");--> statement-breakpoint
CREATE INDEX "idx_telefone_conta" ON "telefone_contato" USING btree ("conta_id");--> statement-breakpoint
CREATE INDEX "idx_telefone_contato" ON "telefone_contato" USING btree ("contato_id");--> statement-breakpoint
CREATE INDEX "idx_negocio_responsavel" ON "negocio" USING btree ("conta_id","responsavel_id");--> statement-breakpoint
CREATE INDEX "idx_negocio_conta_status" ON "negocio" USING btree ("conta_id","status");--> statement-breakpoint
CREATE INDEX "idx_negocio_pipeline_etapa" ON "negocio" USING btree ("pipeline_id","etapa_id");--> statement-breakpoint
CREATE INDEX "idx_negocio_contato" ON "negocio" USING btree ("contato_id");--> statement-breakpoint
CREATE INDEX "idx_atividade_conta_vencimento" ON "atividade" USING btree ("conta_id","data_vencimento");--> statement-breakpoint
CREATE INDEX "idx_atividade_conta_concluida" ON "atividade" USING btree ("conta_id","concluida");--> statement-breakpoint
CREATE INDEX "idx_atividade_contato" ON "atividade" USING btree ("contato_id");--> statement-breakpoint
CREATE INDEX "idx_atividade_negocio" ON "atividade" USING btree ("negocio_id");--> statement-breakpoint
CREATE INDEX "idx_campo_entidade" ON "valor_campo_personalizado" USING btree ("campo_id","entidade_id");--> statement-breakpoint
CREATE INDEX "idx_execucao_conta_status" ON "execucao_automacao" USING btree ("conta_id","status");--> statement-breakpoint
CREATE INDEX "idx_evento_conta_tipo" ON "evento" USING btree ("conta_id","tipo","criado_em");--> statement-breakpoint
CREATE INDEX "idx_auditoria_entidade" ON "registro_auditoria" USING btree ("entidade","entidade_id");--> statement-breakpoint
CREATE INDEX "idx_auditoria_conta_criado" ON "registro_auditoria" USING btree ("conta_id","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_conta_chave" ON "configuracao_label" USING btree ("conta_id","chave");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_chave_api_hash" ON "chave_api" USING btree ("hash");