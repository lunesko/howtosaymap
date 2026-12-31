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
)
