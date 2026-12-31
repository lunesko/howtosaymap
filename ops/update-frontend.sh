#!/usr/bin/env bash
# Run from the checkout as the account owning the existing atlas release.
set -euo pipefail
umask 077
root="$HOME/howtosaymaps"
exec 9>"$root/deploy.lock"
flock -n 9
live=$(readlink -e "$root/current")
test -f "$live/compose.prod.yml"
test -f "$live/.env"
git diff --quiet HEAD -- frontend
image="howtosaymaps-nginx:$(git rev-parse HEAD)"
docker network inspect howtosaymaps-edge >/dev/null
docker build -t "$image" ./frontend
cd "$live"
export COMPOSE_FILE=compose.prod.yml
docker compose config -q
docker compose ps --status running --services | grep -qx nginx
backup=$(mktemp "$live/compose.before-ui.XXXXXXXX")
cp compose.prod.yml "$backup"
rollback() {
  echo 'Restoring previous frontend' >&2
  cp "$backup" compose.prod.yml
  docker compose up -d --no-deps nginx
}
trap rollback ERR
sed -i "s|^    image: howtosaymaps-nginx:.*|    image: $image|" compose.prod.yml
grep -Fxq "    image: $image" compose.prod.yml
docker compose up -d --no-deps nginx
curl --retry 6 --retry-connrefused --max-time 15 -fsS http://127.0.0.1:8088/geo/world.json | python3 -c 'import sys,json; assert len(json.load(sys.stdin)["countries"])>=170'
bash ops/health.sh
trap - ERR
echo "Atlas frontend installed. Previous configuration: $backup"
curl --retry 3 -fsS https://howtosaymaps.com/geo/world.json | python3 -c 'import sys,json; print("Natural Earth:",len(json.load(sys.stdin)["countries"]))'
bash ops/health.sh https://howtosaymaps.com
echo 'Public checks passed'
