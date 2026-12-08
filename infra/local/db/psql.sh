#!/usr/bin/env bash
# psql como postgres dentro do contêiner db, sem expor a senha na linha de comando.
#   docker compose exec -T db bash /crm/db/psql.sh -tA -c "select 1"
export PGPASSWORD="$POSTGRES_PASSWORD"
export PGOPTIONS="-c client_min_messages=warning"
exec psql -v ON_ERROR_STOP=1 --no-psqlrc -h localhost -U postgres -d postgres "$@"
