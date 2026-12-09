-- Nome do escritório com que o bot se apresenta (vazio = nome da conta). Gerado pelo Drizzle.
ALTER TABLE "canal_whatsapp" ADD COLUMN "nome_escritorio" text;