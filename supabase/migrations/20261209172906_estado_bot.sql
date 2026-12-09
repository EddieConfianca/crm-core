CREATE TABLE "estado_bot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"conversa_id" uuid NOT NULL,
	"estado" jsonb NOT NULL,
	"processado_ate" timestamp with time zone,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "estado_bot_conversa_id_unique" UNIQUE("conversa_id")
);
--> statement-breakpoint
ALTER TABLE "estado_bot" ADD CONSTRAINT "estado_bot_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "estado_bot" ADD CONSTRAINT "estado_bot_conversa_id_conversa_id_fk" FOREIGN KEY ("conversa_id") REFERENCES "public"."conversa"("id") ON DELETE cascade ON UPDATE no action;