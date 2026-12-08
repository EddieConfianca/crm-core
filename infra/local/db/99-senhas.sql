-- Roda só na primeira inicialização do volume do banco (docker-entrypoint-initdb.d).
-- Dá aos papéis internos do Supabase a senha do .env (POSTGRES_PASSWORD).
-- Papel que não existir na imagem é ignorado.
\set pgpass `echo "$POSTGRES_PASSWORD"`

select format('alter role %I with password %L', r, :'pgpass')
from unnest(array[
  'authenticator',
  'pgbouncer',
  'supabase_auth_admin',
  'supabase_functions_admin',
  'supabase_storage_admin'
]) as r
where exists (select 1 from pg_roles where rolname = r)
\gexec
