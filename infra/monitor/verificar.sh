#!/usr/bin/env bash
# Monitor de disponibilidade do CRM (roda no GitHub Actions, fora do PC do escritório).
#
# Abre MONITOR_URL até 3 vezes (20 s entre as tentativas). Guarda o último estado em
# $ESTADO_ARQUIVO ("no_ar" ou "fora") e manda e-mail pelo Resend só quando o estado muda:
# "CRM fora do ar" na queda e "CRM voltou" na volta. Assim não chega um e-mail a cada rodada.
#
# Variáveis: MONITOR_URL, ESTADO_ARQUIVO, RESEND_API_KEY, ALERTA_EMAIL (vários: separe por
# vírgula), EMAIL_REMETENTE, EMAIL_NOME.
set -euo pipefail

url="${MONITOR_URL:?MONITOR_URL vazio}"
arquivo="${ESTADO_ARQUIVO:-estado/estado.txt}"
mkdir -p "$(dirname "$arquivo")"

anterior="no_ar"
[ -f "$arquivo" ] && anterior="$(cat "$arquivo")"

codigo="000"
for tentativa in 1 2 3; do
  codigo="$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 "$url" || true)"
  [ "$codigo" = "200" ] && break
  echo "tentativa $tentativa: HTTP $codigo"
  [ "$tentativa" -lt 3 ] && sleep 20
done

if [ "$codigo" = "200" ]; then atual="no_ar"; else atual="fora"; fi
echo "$atual" > "$arquivo"
echo "estado: $anterior -> $atual (HTTP $codigo)"

[ "$atual" = "$anterior" ] && exit 0

if [ -z "${RESEND_API_KEY:-}" ] || [ -z "${ALERTA_EMAIL:-}" ]; then
  echo "::warning::Estado mudou, mas faltam os segredos RESEND_API_KEY ou ALERTA_EMAIL."
  exit 0
fi

agora="$(TZ=America/Sao_Paulo date '+%d/%m/%Y %H:%M')"
if [ "$atual" = "fora" ]; then
  assunto="CRM fora do ar"
  texto="O endereço $url não respondeu em 3 tentativas (último código HTTP: $codigo) às $agora (Brasília).

O que conferir no PC do escritório: o PC está ligado e com internet? O Docker Desktop está aberto? Se precisar, rode infra\\local\\iniciar.ps1."
else
  assunto="CRM voltou"
  texto="O endereço $url voltou a responder às $agora (Brasília)."
fi

para="$(printf '%s' "$ALERTA_EMAIL" | jq -R 'split(",") | map(gsub("^\\s+|\\s+$"; "")) | map(select(length > 0))')"
corpo="$(jq -n --arg de "${EMAIL_NOME:-ColaresJur} <${EMAIL_REMETENTE:-naoresponda@colaresjur.com.br}>" \
  --argjson para "$para" --arg assunto "$assunto" --arg texto "$texto" \
  '{from: $de, to: $para, subject: $assunto, text: $texto}')"

curl -sS --fail-with-body -X POST https://api.resend.com/emails \
  -H "Authorization: Bearer $RESEND_API_KEY" \
  -H 'Content-Type: application/json' \
  -d "$corpo" > /dev/null
echo "e-mail enviado: $assunto"
