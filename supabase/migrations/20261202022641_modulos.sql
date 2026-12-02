CREATE TYPE "public"."autor_mensagem" AS ENUM('cliente', 'bot', 'humano');--> statement-breakpoint
CREATE TYPE "public"."desfecho_triagem" AS ENUM('em_andamento', 'reuniao', 'desqualificado', 'humano');--> statement-breakpoint
CREATE TYPE "public"."status_conversa" AS ENUM('bot', 'humano', 'encerrada');--> statement-breakpoint
CREATE TYPE "public"."tipo_mensagem" AS ENUM('texto', 'audio', 'imagem', 'documento', 'outro');--> statement-breakpoint
CREATE TYPE "public"."status_envelope" AS ENUM('enviado', 'aberto', 'assinado', 'expirado', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."tipo_documento" AS ENUM('contrato', 'procuracao', 'declaracao');--> statement-breakpoint
CREATE TYPE "public"."tipo_evento_assinatura" AS ENUM('enviado', 'aberto', 'codigo_enviado', 'codigo_validado', 'codigo_invalido', 'aceite', 'concluido', 'expirado');--> statement-breakpoint
CREATE TYPE "public"."conector_whatsapp" AS ENUM('evolution_baileys', 'evolution_cloud');--> statement-breakpoint
CREATE TYPE "public"."modulo" AS ENUM('atendimento', 'assinatura');--> statement-breakpoint
CREATE TABLE "consentimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"conversa_id" uuid,
	"finalidade" text NOT NULL,
	"versao_texto" text NOT NULL,
	"aceito_em" timestamp with time zone NOT NULL,
	"revogado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"numero_whatsapp" text NOT NULL,
	"instancia" text NOT NULL,
	"status" "status_conversa" DEFAULT 'bot' NOT NULL,
	"assumida_por" uuid,
	"assumida_em" timestamp with time zone,
	"encerrada_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dado_sensivel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"valor_cifrado" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mensagem" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"conversa_id" uuid NOT NULL,
	"autor" "autor_mensagem" NOT NULL,
	"tipo" "tipo_mensagem" DEFAULT 'texto' NOT NULL,
	"conteudo" text,
	"midia_caminho" text,
	"id_externo" text,
	"autor_usuario_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "triagem" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"conversa_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"negocio_id" uuid,
	"servico_id" uuid,
	"roteiro" text NOT NULL,
	"versao_regras" text NOT NULL,
	"etapa_atual" text NOT NULL,
	"campos" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"tentativas_invalidas" integer DEFAULT 0 NOT NULL,
	"desfecho" "desfecho_triagem" DEFAULT 'em_andamento' NOT NULL,
	"motivo_desfecho" text,
	"concluida_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documento_assinavel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"negocio_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"tipo" "tipo_documento" NOT NULL,
	"versao_modelo" text NOT NULL,
	"caminho_pdf" text NOT NULL,
	"sha256" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid
);
--> statement-breakpoint
CREATE TABLE "envelope" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"negocio_id" uuid NOT NULL,
	"contato_id" uuid NOT NULL,
	"nome_signatario" text NOT NULL,
	"cpf_signatario_cifrado" text,
	"numero_whatsapp" text NOT NULL,
	"token_hash" text NOT NULL,
	"codigo_hash" text,
	"codigo_expira_em" timestamp with time zone,
	"tentativas_codigo" integer DEFAULT 0 NOT NULL,
	"status" "status_envelope" DEFAULT 'enviado' NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"assinado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid
);
--> statement-breakpoint
CREATE TABLE "envelope_documento" (
	"envelope_id" uuid NOT NULL,
	"documento_id" uuid NOT NULL,
	"conta_id" uuid NOT NULL,
	CONSTRAINT "envelope_documento_envelope_id_documento_id_pk" PRIMARY KEY("envelope_id","documento_id")
);
--> statement-breakpoint
CREATE TABLE "evento_assinatura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sequencia" bigserial NOT NULL,
	"conta_id" uuid NOT NULL,
	"envelope_id" uuid NOT NULL,
	"tipo" "tipo_evento_assinatura" NOT NULL,
	"ocorrido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ip" text,
	"user_agent" text,
	"dados" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"hash_anterior" text,
	"hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evidencia_final" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"envelope_id" uuid NOT NULL,
	"caminho_pdf_assinado" text NOT NULL,
	"sha256_final" text NOT NULL,
	"manifesto" jsonb NOT NULL,
	"carimbo_tempo_tipo" text,
	"carimbo_tempo" text,
	"enviado_cliente_em" timestamp with time zone,
	"guardar_ate" timestamp with time zone NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "evidencia_final_envelope_id_unique" UNIQUE("envelope_id")
);
--> statement-breakpoint
CREATE TABLE "canal_whatsapp" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"instancia" text NOT NULL,
	"numero" text NOT NULL,
	"conector" "conector_whatsapp" NOT NULL,
	"bot_ativo" boolean DEFAULT false NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "config_ia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"provedor" text DEFAULT 'groq' NOT NULL,
	"modelo" text NOT NULL,
	"modelo_reserva" text,
	"chave_cifrada" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "config_ia_conta_id_unique" UNIQUE("conta_id")
);
--> statement-breakpoint
CREATE TABLE "conta_modulo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"modulo" "modulo" NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"ativado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roteiro_versao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"servico_id" uuid,
	"versao" integer NOT NULL,
	"definicao" jsonb NOT NULL,
	"publicado" boolean DEFAULT false NOT NULL,
	"aprovado_por" uuid,
	"aprovado_em" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "uso_diario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"dia" date NOT NULL,
	"triagens" integer DEFAULT 0 NOT NULL,
	"mensagens_recebidas" integer DEFAULT 0 NOT NULL,
	"tokens_ia" integer DEFAULT 0 NOT NULL,
	"envelopes_assinados" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "consentimento" ADD CONSTRAINT "consentimento_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimento" ADD CONSTRAINT "consentimento_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consentimento" ADD CONSTRAINT "consentimento_conversa_id_conversa_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversa"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversa" ADD CONSTRAINT "conversa_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversa" ADD CONSTRAINT "conversa_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversa" ADD CONSTRAINT "conversa_assumida_por_usuario_id_fk" FOREIGN KEY ("assumida_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dado_sensivel" ADD CONSTRAINT "dado_sensivel_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dado_sensivel" ADD CONSTRAINT "dado_sensivel_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensagem" ADD CONSTRAINT "mensagem_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensagem" ADD CONSTRAINT "mensagem_conversa_id_conversa_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensagem" ADD CONSTRAINT "mensagem_autor_usuario_id_usuario_id_fk" FOREIGN KEY ("autor_usuario_id") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triagem" ADD CONSTRAINT "triagem_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triagem" ADD CONSTRAINT "triagem_conversa_id_conversa_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triagem" ADD CONSTRAINT "triagem_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triagem" ADD CONSTRAINT "triagem_negocio_id_negocio_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."negocio"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triagem" ADD CONSTRAINT "triagem_servico_id_servico_id_fk" FOREIGN KEY ("servico_id") REFERENCES "public"."servico"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_assinavel" ADD CONSTRAINT "documento_assinavel_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_assinavel" ADD CONSTRAINT "documento_assinavel_negocio_id_negocio_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_assinavel" ADD CONSTRAINT "documento_assinavel_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documento_assinavel" ADD CONSTRAINT "documento_assinavel_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope" ADD CONSTRAINT "envelope_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope" ADD CONSTRAINT "envelope_negocio_id_negocio_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."negocio"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope" ADD CONSTRAINT "envelope_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope" ADD CONSTRAINT "envelope_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope_documento" ADD CONSTRAINT "envelope_documento_envelope_id_envelope_id_fk" FOREIGN KEY ("envelope_id") REFERENCES "public"."envelope"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope_documento" ADD CONSTRAINT "envelope_documento_documento_id_documento_assinavel_id_fk" FOREIGN KEY ("documento_id") REFERENCES "public"."documento_assinavel"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "envelope_documento" ADD CONSTRAINT "envelope_documento_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evento_assinatura" ADD CONSTRAINT "evento_assinatura_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evento_assinatura" ADD CONSTRAINT "evento_assinatura_envelope_id_envelope_id_fk" FOREIGN KEY ("envelope_id") REFERENCES "public"."envelope"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidencia_final" ADD CONSTRAINT "evidencia_final_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidencia_final" ADD CONSTRAINT "evidencia_final_envelope_id_envelope_id_fk" FOREIGN KEY ("envelope_id") REFERENCES "public"."envelope"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "canal_whatsapp" ADD CONSTRAINT "canal_whatsapp_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "config_ia" ADD CONSTRAINT "config_ia_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conta_modulo" ADD CONSTRAINT "conta_modulo_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roteiro_versao" ADD CONSTRAINT "roteiro_versao_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roteiro_versao" ADD CONSTRAINT "roteiro_versao_servico_id_servico_id_fk" FOREIGN KEY ("servico_id") REFERENCES "public"."servico"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roteiro_versao" ADD CONSTRAINT "roteiro_versao_aprovado_por_usuario_id_fk" FOREIGN KEY ("aprovado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uso_diario" ADD CONSTRAINT "uso_diario_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unico_conversa_conta_numero" ON "conversa" USING btree ("conta_id","numero_whatsapp");--> statement-breakpoint
CREATE INDEX "idx_conversa_conta_status" ON "conversa" USING btree ("conta_id","status");--> statement-breakpoint
CREATE INDEX "idx_mensagem_conversa" ON "mensagem" USING btree ("conversa_id","criado_em");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_mensagem_id_externo" ON "mensagem" USING btree ("conta_id","id_externo");--> statement-breakpoint
CREATE INDEX "idx_triagem_conta_desfecho" ON "triagem" USING btree ("conta_id","desfecho");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_envelope_token" ON "envelope" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "idx_envelope_conta_status" ON "envelope" USING btree ("conta_id","status");--> statement-breakpoint
CREATE INDEX "idx_evento_assinatura_envelope" ON "evento_assinatura" USING btree ("envelope_id","sequencia");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_canal_instancia" ON "canal_whatsapp" USING btree ("instancia");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_conta_modulo" ON "conta_modulo" USING btree ("conta_id","modulo");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_roteiro_versao" ON "roteiro_versao" USING btree ("conta_id","chave","versao");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_uso_conta_dia" ON "uso_diario" USING btree ("conta_id","dia");