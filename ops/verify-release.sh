#!/usr/bin/env bash
set -euo pipefail
for file in ops/*.sh; do bash -n "$file"; done
docker run --rm -v "$PWD/ops/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.10.2-alpine caddy validate --config /etc/caddy/Caddyfile
bash ops/package.sh "$GITHUB_SHA"
docker compose down
docker network create howtosaymaps-edge
export COMPOSE_FILE=compose.prod.yml RELEASE="$GITHUB_SHA"
trap 'docker compose down' EXIT
docker compose up -d
for i in {1..36}; do
  if bash ops/health.sh 2>/dev/null; then
    docker run --rm --network howtosaymaps-edge busybox wget -qO- http://atlas-web/api/phrases/hello/details | grep -q hasAudio
    exit 0
  fi
  sleep 3
done
docker compose logs --tail 40
exit 1
