#!/usr/bin/env bash
# External health and TLS certificate expiry monitor with optional webhook alert.
set -euo pipefail

origin=${1:-https://howtosaymaps.com}
min_tls_days=${MIN_TLS_DAYS:-14}
root=${HOWTOSAYMAPS_ROOT:-$HOME/howtosaymaps}
script_dir=$(cd "$(dirname "$0")" && pwd)

alert() {
  local message="[HowToSayMaps Monitor] $1"
  echo "$message" >&2
  local webhook=${ALERT_WEBHOOK_URL:-}
  if [[ -z "$webhook" && -f "$root/.alert-webhook" ]]; then
    webhook=$(cat "$root/.alert-webhook")
  fi
  if [[ -n "$webhook" ]]; then
    curl --max-time 10 -fsS -X POST -H "Content-Type: application/json" \
      -d "$(python3 -c 'import json,sys; print(json.dumps({"text": sys.argv[1]}))' "$message")" \
      "$webhook" >/dev/null 2>&1 || true
  fi
}

if ! bash "$script_dir/health.sh" "$origin"; then
  alert "Health check failed for $origin"
  exit 1
fi

if [[ "$origin" == https://* ]]; then
  host=${origin#https://}
  host=${host%%/*}
  host=${host%%:*}
  end_date=$(echo | openssl s_client -servername "$host" -connect "$host:443" 2>/dev/null \
    | openssl x509 -noout -enddate 2>/dev/null | cut -d= -f2 || true)
  if [[ -z "$end_date" ]]; then
    alert "Could not read TLS certificate for $host"
    exit 1
  fi
  end_epoch=$(date -d "$end_date" +%s)
  now_epoch=$(date +%s)
  days_left=$(( (end_epoch - now_epoch) / 86400 ))
  if (( days_left < min_tls_days )); then
    alert "TLS certificate for $host expires in ${days_left} days"
    exit 1
  fi
  echo "Monitor passed for $origin (TLS valid for ${days_left} days)"
else
  echo "Monitor passed for $origin"
fi
