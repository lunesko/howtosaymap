#!/usr/bin/env bash
# Run in an unpacked release under ~/howtosaymaps/releases/.
set -euo pipefail
umask 077
root="$HOME/howtosaymaps"
exec 9>"$root/deploy.lock"
flock -n 9
[[ $PWD == "$root/releases/"* ]]
[[ $1 =~ ^[0-9a-f]{40}$ ]]
if [[ ! -f "$root/.env" ]]; then
  token=$(openssl rand -hex 32)
  printf 'ADMIN_TOKEN=%s\n' "$token" > "$root/.env"
fi
grep -Eq '^ADMIN_TOKEN=[a-f0-9]{64}$' "$root/.env"
printf 'RELEASE=%s\n' "$1" > .env
cat "$root/.env" >> .env
export COMPOSE_FILE=compose.prod.yml
docker compose config -q
bash ops/preflight.sh
docker load -i images.tar.gz
rm images.tar.gz
old=$(readlink -f "$root/current" || true)
if [[ -f "$old/compose.prod.yml" ]]; then
  mkdir -p "$root/backups"
  (cd "$old"; bash ops/backup.sh "$root/backups/$(basename "$PWD")-$(date +%s)")
fi
activate() {
  docker compose up -d --no-recreate mongo || return 1
  docker compose up -d --no-deps --force-recreate backend nginx || return 1
  for attempt in {1..36}; do
    if bash ops/health.sh 2>/dev/null; then return 0; fi
    sleep 3
  done
  return 1
}
if ! activate; then
  echo 'Deployment failed' >&2
  if [[ -f "$old/compose.prod.yml" ]]; then (cd "$old"; activate); fi
  exit 1
fi
printf '%s\n' "$1" > .deployed-sha
ln -sfn "$PWD" "$root/current"
