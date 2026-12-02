import { defineConfig } from 'drizzle-kit'

// Desvio da doc (docs/core/migrations-e-seed.md): `out` aponta para supabase/migrations
// com prefixo de timestamp, para o `supabase db reset` aplicar o schema gerado pelo Drizzle
// na mesma sequência das migrations SQL de funções e policies.
export default defineConfig({
  schema: ['./schema/index.ts', './schema/modulos/index.ts'],
  out: '../../supabase/migrations',
  migrations: {
    prefix: 'supabase',
  },
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  verbose: true,
  strict: true,
  casing: 'snake_case',
})
