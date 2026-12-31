#!/usr/bin/env bash
# Daily maintenance: consistent backup, restore verification, optional offsite push, and retention.
set -euo pipefail
umask 077

root=${HOWTOSAYMAPS_ROOT:-$HOME/howtosaymaps}
current="$root/current"
keep_backups=${KEEP_BACKUPS:-14}
keep_releases=${KEEP_RELEASES:-3}

test -f "$current/compose.prod.yml"
mkdir -p "$root/backups"

exec 9>"$root/deploy.lock"
flock -n 9

stamp=$(date -u +%Y%m%dT%H%M%SZ)
backup_dir="$root/backups/daily-$stamp"

(
  cd "$current"
  export COMPOSE_FILE=compose.prod.yml
  bash ops/backup.sh "$backup_dir"
  bash ops/restore-check.sh "$backup_dir"
)

offsite_cmd=${OFFSITE_BACKUP_CMD:-}
if [[ -z "$offsite_cmd" && -f "$root/.offsite-backup-cmd" ]]; then
  offsite_cmd=$(cat "$root/.offsite-backup-cmd")
fi
if [[ -n "$offsite_cmd" ]]; then
  eval "$offsite_cmd" '"$backup_dir"'
fi

# Rotate oldest backup directories beyond keep_backups.
if [[ -d "$root/backups" ]]; then
  mapfile -t all_backups < <(find "$root/backups" -mindepth 1 -maxdepth 1 -type d | LC_ALL=C sort)
  if (( ${#all_backups[@]} > keep_backups )); then
    to_remove=$(( ${#all_backups[@]} - keep_backups ))
    for ((i = 0; i < to_remove; i++)); do
      rm -rf -- "${all_backups[$i]}"
    done
  fi
fi

# Rotate oldest release directories while always preserving current.
if [[ -d "$root/releases" ]]; then
  active_dir=$(readlink -f "$current" || true)
  mapfile -t all_releases < <(find "$root/releases" -mindepth 1 -maxdepth 1 -type d | xargs -r ls -dt)
  kept=0
  for dir in "${all_releases[@]}"; do
    resolved=$(readlink -f "$dir" || true)
    if [[ "$resolved" == "$active_dir" ]]; then
      continue
    fi
    kept=$((kept + 1))
    if (( kept >= keep_releases )); then
      rm -rf -- "$dir"
    fi
  done
fi

docker image prune -af --filter "until=168h" >/dev/null
echo "Maintenance finished: $backup_dir"
