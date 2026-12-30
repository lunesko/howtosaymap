#!/usr/bin/env bash
set -euo pipefail
for file in ops/*.sh; do bash -n "$file"; done
docker run --rm -v "$PWD/ops/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.10.2-alpine caddy validate --config /etc/caddy/Caddyfile
bash ops/package.sh "$GITHUB_SHA"
docker compose down
docker network create howtosaymaps-edge
# Rehearse the server side in a disposable home on the runner.
archive=$PWD/release.tar
(
  unset ADMIN_TOKEN
  export HOME="$(mktemp -d)"
  mkdir -p "$HOME/howtosaymaps/releases/test"
  cd "$HOME/howtosaymaps/releases/test"
  tar xf "$archive"
  trap 'COMPOSE_FILE=compose.prod.yml docker compose down' EXIT
  bash ops/deploy.sh "$GITHUB_SHA"
  test -L "$HOME/howtosaymaps/current"
  docker run --rm --network howtosaymaps-edge busybox wget -qO- http://atlas-web/api/phrases/hello/details > response.json
  grep -q hasAudio response.json
)
