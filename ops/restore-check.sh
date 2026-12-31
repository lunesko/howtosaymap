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
# Pending deletions may still own files, but those files are never publicly served.
docker exec "$db" mongosh --quiet howtosaymap --eval 'db.recordings.find({cleanupKey:{$type:"string"}}).forEach(r=>print(r.cleanupKey))' > "$work/deleting"
sed 's|^incoming/||' "$work/keys" "$work/deleting" | LC_ALL=C sort -u > "$work/known"
find "$work/incoming" -type f -printf '%P\n' | LC_ALL=C sort > "$work/files"
LC_ALL=C comm -23 "$work/files" "$work/known" > "$work/unreferenced"
test ! -s "$work/unreferenced" || { echo "Unreferenced audio in backup" >&2; exit 1; }
echo "Restored MongoDB and verified $(wc -l < "$work/keys") audio references"
docker exec "$db" mongosh --quiet howtosaymap --eval 'print("Status counts: " + JSON.stringify(db.recordings.aggregate([{$group:{_id:"$status",count:{$sum:1}}}]).toArray()))'
