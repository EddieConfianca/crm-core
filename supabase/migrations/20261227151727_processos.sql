CREATE TABLE "advogado_monitorado" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"oab" text NOT NULL,
	"uf" text NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"sincronizar_agora" boolean DEFAULT false NOT NULL,
	"ultima_sincronizacao_em" timestamp with time zone,
	"ultimo_erro" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "processo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"numero" text NOT NULL,
	"tribunal" text,
	"orgao" text,
	"classe" text,
	"negocio_id" uuid,
	"contato_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_por" uuid
);
--> statement-breakpoint
CREATE TABLE "publicacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"fontes" text[] NOT NULL,
	"id_externo" text,
	"disponibilizada_em" date NOT NULL,
	"numero_processo" text,
	"tribunal" text,
	"orgao" text,
	"tipo_comunicacao" text,
	"tipo_documento" text,
	"classe" text,
	"meio" text,
	"link" text,
	"texto" text NOT NULL,
	"advogado_monitorado_id" uuid,
	"processo_id" uuid,
	"lida_em" timestamp with time zone,
	"lida_por" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "advogado_monitorado" ADD CONSTRAINT "advogado_monitorado_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processo" ADD CONSTRAINT "processo_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processo" ADD CONSTRAINT "processo_negocio_id_negocio_id_fk" FOREIGN KEY ("negocio_id") REFERENCES "public"."negocio"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processo" ADD CONSTRAINT "processo_contato_id_contato_id_fk" FOREIGN KEY ("contato_id") REFERENCES "public"."contato"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "processo" ADD CONSTRAINT "processo_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicacao" ADD CONSTRAINT "publicacao_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicacao" ADD CONSTRAINT "publicacao_advogado_monitorado_id_advogado_monitorado_id_fk" FOREIGN KEY ("advogado_monitorado_id") REFERENCES "public"."advogado_monitorado"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicacao" ADD CONSTRAINT "publicacao_processo_id_processo_id_fk" FOREIGN KEY ("processo_id") REFERENCES "public"."processo"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publicacao" ADD CONSTRAINT "publicacao_lida_por_usuario_id_fk" FOREIGN KEY ("lida_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unico_advogado_monitorado" ON "advogado_monitorado" USING btree ("conta_id","oab","uf");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_processo_numero" ON "processo" USING btree ("conta_id","numero");--> statement-breakpoint
CREATE INDEX "idx_processo_negocio" ON "processo" USING btree ("negocio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_publicacao_chave" ON "publicacao" USING btree ("conta_id","chave");--> statement-breakpoint
CREATE INDEX "idx_publicacao_conta_lida" ON "publicacao" USING btree ("conta_id","lida_em","disponibilizada_em");--> statement-breakpoint
CREATE INDEX "idx_publicacao_processo" ON "publicacao" USING btree ("conta_id","numero_processo");