CREATE TABLE "movimentacao" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"processo_id" uuid NOT NULL,
	"chave" text NOT NULL,
	"data_hora" timestamp with time zone NOT NULL,
	"codigo" text,
	"nome" text NOT NULL,
	"complemento" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "processo" ADD COLUMN "assunto" text;--> statement-breakpoint
ALTER TABLE "processo" ADD COLUMN "data_ajuizamento" date;--> statement-breakpoint
ALTER TABLE "processo" ADD COLUMN "consultar_agora" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "processo" ADD COLUMN "consultado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "processo" ADD COLUMN "atualizado_na_fonte_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "processo" ADD COLUMN "ultimo_erro_consulta" text;--> statement-breakpoint
ALTER TABLE "movimentacao" ADD CONSTRAINT "movimentacao_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimentacao" ADD CONSTRAINT "movimentacao_processo_id_processo_id_fk" FOREIGN KEY ("processo_id") REFERENCES "public"."processo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unico_movimentacao_chave" ON "movimentacao" USING btree ("processo_id","chave");--> statement-breakpoint
CREATE INDEX "idx_movimentacao_processo" ON "movimentacao" USING btree ("processo_id","data_hora");