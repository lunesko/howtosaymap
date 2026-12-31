#!/usr/bin/env bash
# Install and enable systemd timers for daily backup/retention and external health+TLS monitoring.
set -euo pipefail
umask 077
[[ $EUID == 0 && $HOME == /root ]] || { echo "Run as root on the existing Contabo host"; exit 1; }
root=/root/howtosaymaps
test -f "$root/current/compose.prod.yml"
for cmd in systemctl bash curl openssl python3 flock; do command -v "$cmd" >/dev/null; done

cat >/etc/systemd/system/howtosaymaps-maintenance.service <<'UNIT'
[Unit]
Description=Daily backup, restore check, and retention for HowToSayMaps
After=docker.service network-online.target
Requires=docker.service

[Service]
Type=oneshot
Environment=HOME=/root
Environment=HOWTOSAYMAPS_ROOT=/root/howtosaymaps
WorkingDirectory=/root/howtosaymaps
UMask=0077
TimeoutStartSec=30min
ExecStart=/usr/bin/env bash /root/howtosaymaps/current/ops/maintenance.sh
UNIT

cat >/etc/systemd/system/howtosaymaps-maintenance.timer <<'UNIT'
[Unit]
Description=Run HowToSayMaps maintenance daily

[Timer]
OnCalendar=*-*-* 03:15:00 UTC
RandomizedDelaySec=15m
Persistent=true

[Install]
WantedBy=timers.target
UNIT

cat >/etc/systemd/system/howtosaymaps-monitor.service <<'UNIT'
[Unit]
Description=Health and TLS expiry check for HowToSayMaps
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
Environment=HOME=/root
Environment=HOWTOSAYMAPS_ROOT=/root/howtosaymaps
WorkingDirectory=/root/howtosaymaps
UMask=0077
TimeoutStartSec=2min
ExecStart=/usr/bin/env bash /root/howtosaymaps/current/ops/monitor.sh https://howtosaymaps.com
UNIT

cat >/etc/systemd/system/howtosaymaps-monitor.timer <<'UNIT'
[Unit]
Description=Run HowToSayMaps monitor every 10 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=10min
AccuracySec=30s

[Install]
WantedBy=timers.target
UNIT

systemctl daemon-reload
systemctl enable --now howtosaymaps-maintenance.timer howtosaymaps-monitor.timer
systemctl start howtosaymaps-monitor.service || { journalctl -u howtosaymaps-monitor.service -n 20 --no-pager; exit 1; }
systemctl list-timers howtosaymaps-maintenance.timer howtosaymaps-monitor.timer --no-pager
