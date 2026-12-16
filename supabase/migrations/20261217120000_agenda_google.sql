-- Google Agenda da Deyzi (E12, 16/12). Gerado pelo Drizzle.
ALTER TABLE "integracao_google_agenda" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "integracao_google_agenda" ADD COLUMN "usada_pelo_bot" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "integracao_google_agenda" ADD COLUMN "horarios_bot" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "unico_integracao_google_conta_usuario" ON "integracao_google_agenda" USING btree ("conta_id","usuario_id");
