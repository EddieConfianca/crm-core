#!/usr/bin/env bash
# Aplica supabase/migrations em ordem, uma vez cada, como o `supabase db push` faria:
# cada arquivo roda numa transação junto com o registro em supabase_migrations.schema_migrations
# (mesma tabela que o Supabase CLI usa). Migration já aplicada é pulada; nunca é reeditada.
# Roda dentro do contêiner db (setup.ps1):
#   docker compose exec -T db bash /crm/db/aplicar-migrations.sh
set -euo pipefail

DIR=/crm/migrations
export PGPASSWORD="$POSTGRES_PASSWORD"
export PGOPTIONS="-c client_min_messages=warning"
psql_pg() {
  psql -v ON_ERROR_STOP=1 --no-psqlrc -h localhost -U postgres -d postgres "$@"
}

psql_pg -q <<'SQL'
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  statements text[],
  name text
);
SQL

aplicadas=0
for arquivo in "$DIR"/*.sql; do
  base="$(basename "$arquivo" .sql)"
  versao="${base%%_*}"
  nome="${base#*_}"
  ja="$(psql_pg -tA -v v="$versao" <<'SQL'
select count(*) from supabase_migrations.schema_migrations where version = :'v';
SQL
)"
  if [ "$ja" != "0" ]; then
    continue
  fi
  echo "aplicando $base"
  psql_pg -q -1 -v v="$versao" -v n="$nome" -v arquivo="$arquivo" -f - <<'SQL'
\i :arquivo
insert into supabase_migrations.schema_migrations (version, name) values (:'v', :'n');
SQL
  aplicadas=$((aplicadas + 1))
done
echo "migrations: $aplicadas nova(s)"
