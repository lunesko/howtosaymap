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
  python3 - "$archive" <<'PY'
import hashlib, runpy, sys, zipfile
from pathlib import Path
src=Path(sys.argv[1])
deploy=runpy.run_path(str(src.parent/"ops/pull-release.py"))
artifact=Path("fixture.zip")
with zipfile.ZipFile(artifact,"w") as z:
    z.write(src,"release.tar")
digest=hashlib.sha256()
with artifact.open("rb") as f:
    for data in iter(lambda:f.read(1024*1024),b""):
        digest.update(data)
deploy["unpack"](artifact,"sha256:"+digest.hexdigest(),Path.cwd())
artifact.unlink()
PY
  trap 'COMPOSE_FILE=compose.prod.yml docker compose down' EXIT
  bash ops/deploy.sh "$GITHUB_SHA"
  test -L "$HOME/howtosaymaps/current"
  grep -Fxq "$GITHUB_SHA" "$HOME/howtosaymaps/current/.deployed-sha"
  docker run --rm --network howtosaymaps-edge busybox wget -qO- http://atlas-web/api/phrases/hello/details > response.json
  grep -q hasAudio response.json
  # Recreate the shared proxy twice with isolated host routing. No public DNS or ACME.
  edge="$PWD/edge-test"
  mkdir "$edge"
  sed 's/^www\.howtosaymaps/http:\/\/www.howtosaymaps/;s/^howtosaymaps/http:\/\/howtosaymaps/' ops/Caddyfile > "$edge/Caddyfile"
  printf '\nhttp://tomatnasprava.com.ua {\n respond "shop-ok"\n}\n' >> "$edge/Caddyfile"
  for n in 1 2; do
    proxy=$(docker run -d --network howtosaymaps-edge -p 127.0.0.1:18080:80 \
      -v "$edge/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.10.2-alpine)
    # Docker publishes the port before Caddy starts accepting connections.
    if ! curl -fsS --max-time 4 --retry 12 --retry-delay 1 --retry-all-errors \
      -H 'Host: howtosaymaps.com' http://127.0.0.1:18080/api/phrases/hello/details \
      -o "$edge/response.json"; then
      docker logs "$proxy" || true
      exit 1
    fi
    grep -q hasAudio "$edge/response.json"
    # QA-13: ensure distinct forwarded client IPs route cleanly through Caddy -> Nginx
    curl -fsS -H 'Host: howtosaymaps.com' -H 'X-Forwarded-For: 203.0.113.10' http://127.0.0.1:18080/api/phrases | grep -q '"id":"hello"'
    curl -fsS -H 'Host: howtosaymaps.com' -H 'X-Forwarded-For: 203.0.113.11' http://127.0.0.1:18080/api/phrases | grep -q '"id":"hello"'
    curl -fsS -H 'Host: tomatnasprava.com.ua' http://127.0.0.1:18080/ | grep -q shop-ok
    test "$(curl -sS -o /dev/null -w '%{redirect_url}' -H 'Host: www.howtosaymaps.com' \
      'http://127.0.0.1:18080/?phrase=hello')" = 'https://howtosaymaps.com/?phrase=hello'
    docker rm -f "$proxy"
    echo "Verified atlas, shop fixture and www redirect on Caddy instance $n"
  done
)
