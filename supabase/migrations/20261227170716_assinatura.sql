ALTER TYPE "public"."status_envelope" ADD VALUE 'aguardando_escritorio' BEFORE 'cancelado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'selfie';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'nome';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'localizacao';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'escritorio_assinou';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'cancelado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'reenviado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'govbr_enviado';--> statement-breakpoint
ALTER TYPE "public"."tipo_evento_assinatura" ADD VALUE 'govbr_conferido';--> statement-breakpoint
CREATE TABLE "arquivo_assinatura" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"envelope_id" uuid,
	"tipo" text NOT NULL,
	"mime" text NOT NULL,
	"sha256" text NOT NULL,
	"tamanho" integer NOT NULL,
	"conteudo_cifrado" text NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "modelo_documento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conta_id" uuid NOT NULL,
	"tipo" "tipo_documento" NOT NULL,
	"nome" text NOT NULL,
	"conteudo" text NOT NULL,
	"exige_escritorio" boolean DEFAULT false NOT NULL,
	"versao" integer DEFAULT 1 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "envelope" ALTER COLUMN "numero_whatsapp" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "documento_assinavel" ADD COLUMN "titulo" text;--> statement-breakpoint
ALTER TABLE "envelope" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "envelope" ADD COLUMN "opcoes" jsonb DEFAULT '{"whatsapp":true,"email":true,"selfie":true,"localizacao":true,"govbr":false}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "envelope" ADD COLUMN "exige_escritorio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "envelope" ADD COLUMN "codigo_verificacao" text;--> statement-breakpoint
ALTER TABLE "envelope" ADD COLUMN "codigo_enviado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "envelope" ADD COLUMN "escritorio_assinou_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "envelope" ADD COLUMN "escritorio_assinou_por" uuid;--> statement-breakpoint
ALTER TABLE "arquivo_assinatura" ADD CONSTRAINT "arquivo_assinatura_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modelo_documento" ADD CONSTRAINT "modelo_documento_conta_id_conta_id_fk" FOREIGN KEY ("conta_id") REFERENCES "public"."conta"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_arquivo_assinatura_envelope" ON "arquivo_assinatura" USING btree ("envelope_id","tipo");--> statement-breakpoint
CREATE UNIQUE INDEX "unico_modelo_documento_tipo" ON "modelo_documento" USING btree ("conta_id","tipo");--> statement-breakpoint
ALTER TABLE "envelope" ADD CONSTRAINT "envelope_escritorio_assinou_por_usuario_id_fk" FOREIGN KEY ("escritorio_assinou_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "unico_envelope_codigo_verificacao" ON "envelope" USING btree ("codigo_verificacao");--> statement-breakpoint
CREATE INDEX "idx_envelope_contato" ON "envelope" USING btree ("conta_id","contato_id");