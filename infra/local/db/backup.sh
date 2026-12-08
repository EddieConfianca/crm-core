#!/usr/bin/env bash
# Gera os dumps dentro do contêiner db, em /tmp/crm-backup (backup.ps1 copia para o Windows).
#   docker compose exec -T db bash /crm/db/backup.sh
set -euo pipefail
export PGPASSWORD="$POSTGRES_PASSWORD"
destino=/tmp/crm-backup
rm -rf "$destino"
mkdir -p "$destino"

# Papéis e senhas (hash) do servidor inteiro.
pg_dumpall -h localhost -U supabase_admin --globals-only -f "$destino/papeis.sql"

for banco in postgres n8n evolution; do
  if psql -h localhost -U supabase_admin -d postgres -tAc \
    "select 1 from pg_database where datname = '$banco'" | grep -q 1; then
    pg_dump -h localhost -U supabase_admin -Fc -d "$banco" -f "$destino/$banco.dump"
    echo "dump $banco ok"
  fi
done
