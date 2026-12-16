-- Instagram e Facebook (Messenger) no Atendimento (E8, 16/12). Gerado pelo Drizzle.
ALTER TYPE "public"."origem_contato" ADD VALUE 'instagram';--> statement-breakpoint
ALTER TYPE "public"."origem_contato" ADD VALUE 'facebook';--> statement-breakpoint
CREATE TYPE "public"."canal_conversa" AS ENUM('whatsapp', 'instagram', 'facebook');--> statement-breakpoint
ALTER TABLE "conversa" ALTER COLUMN "numero_whatsapp" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "conversa" ADD COLUMN "canal" "canal_conversa" DEFAULT 'whatsapp' NOT NULL;--> statement-breakpoint
ALTER TABLE "conversa" ADD COLUMN "id_rede" text;--> statement-breakpoint
CREATE UNIQUE INDEX "unico_conversa_conta_canal_rede" ON "conversa" USING btree ("conta_id","canal","id_rede");