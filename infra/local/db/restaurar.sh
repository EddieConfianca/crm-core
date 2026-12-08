#!/usr/bin/env bash
# Restaura um backup gerado por backup.sh. Roda dentro do contêiner db, com os arquivos
# copiados para /tmp/crm-restaurar (passo a passo no README, seção "Restaurar um backup").
#   docker compose exec -T db bash /crm/db/restaurar.sh
set -euo pipefail
export PGPASSWORD="$POSTGRES_PASSWORD"
export PGOPTIONS="-c client_min_messages=warning"
origem=/tmp/crm-restaurar

if [ ! -f "$origem/postgres.dump" ]; then
  echo "Não achei $origem/postgres.dump." >&2
  exit 1
fi

# Papéis e bancos do n8n e da Evolution (com as senhas do .env atual).
bash /crm/db/preparar-bancos.sh

restaurar() {
  local banco="$1"
  [ -f "$origem/$banco.dump" ] || return 0
  echo "restaurando $banco"
  # --clean --if-exists troca o que já existe. Avisos sobre objetos internos do Supabase
  # (já criados pela imagem) são esperados; o resumo no fim diz quantos houve.
  pg_restore -h localhost -U supabase_admin -d "$banco" --clean --if-exists --no-comments \
    "$origem/$banco.dump" || echo "  $banco: pg_restore terminou com avisos (ver acima)"
}

restaurar postgres
restaurar n8n
restaurar evolution
rm -rf "$origem"
echo "restauração concluída"
