#!/usr/bin/env bash
# Consistent snapshot. Run from the project root.
set -euo pipefail
umask 077
destination=${1:?Pass a new backup directory outside this repository}
mkdir -- "$destination"
docker compose ps --status running --services | grep -qx backend
trap 'docker compose start backend >&2' EXIT
docker compose stop backend
docker compose exec -T mongo mongodump --db howtosaymap --gzip --archive > "$destination/mongo.archive.gz"
docker compose run --no-deps --rm -T --entrypoint tar backend -C /app/uploads -czf - incoming > "$destination/voices.tar.gz"
(
  cd "$destination"
  gzip -t mongo.archive.gz
  tar -tzf voices.tar.gz > /dev/null
  sha256sum mongo.archive.gz voices.tar.gz > SHA256SUMS
)
