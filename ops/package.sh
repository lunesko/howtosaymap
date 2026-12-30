#!/usr/bin/env bash
set -euo pipefail
[[ $1 =~ ^[0-9a-f]{40}$ ]]
docker tag "$(docker inspect -f '{{.Image}}' "$(docker compose ps -q backend)")" "howtosaymaps-backend:$1"
docker tag "$(docker inspect -f '{{.Image}}' "$(docker compose ps -q nginx)")" "howtosaymaps-nginx:$1"
docker save "howtosaymaps-backend:$1" "howtosaymaps-nginx:$1" | gzip -1 > images.tar.gz
tar cf release.tar compose.prod.yml ops nginx images.tar.gz
