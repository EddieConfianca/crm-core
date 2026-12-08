#!/usr/bin/env bash
# Cria (ou atualiza a senha de) os bancos e papéis do n8n e da Evolution no mesmo Postgres.
# Idempotente. Roda dentro do contêiner db (setup.ps1):
#   docker compose exec -T db bash /crm/db/preparar-bancos.sh
set -euo pipefail

psql_admin() {
  psql -v ON_ERROR_STOP=1 --no-psqlrc -h localhost -U supabase_admin -d postgres "$@"
}
export PGPASSWORD="$POSTGRES_PASSWORD"

for app in n8n evolution; do
  var="$(echo "$app" | tr '[:lower:]' '[:upper:]')_DB_PASSWORD"
  senha="${!var:-}"
  if [ -z "$senha" ]; then
    echo "Faltou $var no .env." >&2
    exit 1
  fi
  psql_admin -q -v papel="$app" -v senha="$senha" <<'SQL'
select format('create role %I login password %L', :'papel', :'senha')
where not exists (select 1 from pg_roles where rolname = :'papel')
\gexec
select format('alter role %I with login password %L', :'papel', :'senha')
\gexec
select format('create database %I owner %I', :'papel', :'papel')
where not exists (select 1 from pg_database where datname = :'papel')
\gexec
SQL
  echo "banco $app pronto"
done
