ALTER TABLE "atividade" ADD COLUMN "dia_inteiro" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "registro_auditoria" ADD COLUMN "origem" text;