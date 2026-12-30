#!/usr/bin/env bash
set -euo pipefail
umask 077
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
printf '%s\n' "$DEPLOY_KEY" > "$dir/key"
printf '%s\n' "$KNOWN_HOSTS" > "$dir/hosts"
[[ $GITHUB_SHA =~ ^[0-9a-f]{40}$ ]]
ssh -i "$dir/key" -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$dir/hosts" \
  -p "${VPS_PORT:-22}" -- "$VPS_USER@$VPS_HOST" \
  "set -eu; umask 077; mkdir -p ~/howtosaymaps/releases; cd ~/howtosaymaps/releases; cd \$(mktemp -d $GITHUB_SHA.XXXXXXXX); tar xf -; bash ops/deploy.sh $GITHUB_SHA" < release.tar
