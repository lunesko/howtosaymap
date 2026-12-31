#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $EUID == 0 && $HOME == /root ]] || { echo "Run as root on the existing Contabo host"; exit 1; }
cd "$(dirname "$0")/.."
root=/root/howtosaymaps
test -f "$root/current/compose.prod.yml"
test -s "$root/.env"
docker network inspect howtosaymaps-edge >/dev/null
for cmd in systemctl git python3 docker flock; do command -v "$cmd" >/dev/null; done
python3 tests/delivery.py
if [[ ! -s "$root/.actions-read" || ${1:-} == --rotate ]]; then
  read -rsp "GitHub token (only Actions: Read for lunesko/howtosaymap): " token
  echo
  test -n "$token"
  tmp=$(mktemp "$root/.token.XXXXXX")
  trap 'rm -f "$tmp"' EXIT
  printf '%s\n' "$token" > "$tmp"
  unset token
  python3 - "$tmp" <<'PY'
import runpy, sys
from pathlib import Path
m=runpy.run_path("ops/pull-release.py")
with m["request"]("/actions/workflows/verify.yml/runs?per_page=1",Path(sys.argv[1])) as r:
    assert r.status == 200
PY
  mv "$tmp" "$root/.actions-read"
fi
install -m 0700 ops/pull-release.py "$root/pull-release.py"
cat >/etc/systemd/system/howtosaymaps-cd.service <<'UNIT'
[Unit]
Description=Deploy verified HowToSayMaps release
After=docker.service network-online.target
Requires=docker.service

[Service]
Type=oneshot
Environment=HOME=/root GIT_TERMINAL_PROMPT=0
WorkingDirectory=/root/howtosaymaps
UMask=0077
TimeoutStartSec=20min
ExecStart=/usr/bin/python3 /root/howtosaymaps/pull-release.py
UNIT
cat >/etc/systemd/system/howtosaymaps-cd.timer <<'UNIT'
[Unit]
Description=Check for new HowToSayMaps releases
[Timer]
OnBootSec=90s
OnUnitInactiveSec=3min
AccuracySec=15s
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now howtosaymaps-cd.timer
systemctl start howtosaymaps-cd.service || { journalctl -u howtosaymaps-cd.service -n 20 --no-pager; exit 1; }
journalctl -u howtosaymaps-cd.service -n 10 --no-pager
