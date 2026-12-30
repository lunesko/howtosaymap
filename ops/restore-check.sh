#!/usr/bin/env bash
# Restore only to temporary containers and verify every stored audio reference.
set -euo pipefail
directory=${1:?Pass a backup directory}
(cd "$directory" && sha256sum --check SHA256SUMS)
db=$(docker run --rm -d --network none mongo:7)
work=$(mktemp -d)
trap 'docker rm -f "$db" >/dev/null; rm -rf -- "$work"' EXIT
for attempt in {1..30}; do
  if docker exec "$db" mongosh --quiet --eval 'db.adminCommand({ping:1})' >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec -i "$db" mongorestore --gzip --archive --stopOnError < "$directory/mongo.archive.gz"
tar -xzf "$directory/voices.tar.gz" -C "$work"
docker exec "$db" mongosh --quiet howtosaymap --eval 'db.recordings.find({audioKey:{$type:"string"}}).forEach(r=>print(r.audioKey))' > "$work/keys"
while IFS= read -r key; do
  test -s "$work/incoming/${key#incoming/}"
done < "$work/keys"
echo "Restored MongoDB and verified $(wc -l < "$work/keys") audio references"
