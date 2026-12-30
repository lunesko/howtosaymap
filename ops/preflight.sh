#!/usr/bin/env bash
set -euo pipefail
free -h
df -h / "$(docker info -f '{{.DockerRootDir}}')"
uptime
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}'
docker ps --format '{{.Names}} {{.Ports}}'
docker compose version
docker network inspect howtosaymaps-edge >/dev/null
if ! docker compose -p howtosaymaps -f compose.prod.yml ps --status running --services | grep -qx backend; then
  awk '/MemAvailable:/ {exit ($2 < 4*1024*1024)}' /proc/meminfo || { echo 'Need 4 GiB available for initial deployment'; exit 1; }
  if ss -ltnH 'sport = :8088' | grep -q .; then echo 'Port 8088 is busy'; exit 1; fi
fi
df -Pk "$(docker info -f '{{.DockerRootDir}}')" | awk 'NR==2 {exit ($4 < 8*1024*1024)}' || { echo 'Low disk space'; exit 1; }
