#!/usr/bin/env bash
set -euo pipefail
origin=${1:-http://127.0.0.1:8088}
curl --max-time 12 -fsS "$origin/api/phrases" | python3 -c 'import sys,json; assert len(json.load(sys.stdin)) > 0'
curl --max-time 12 -fsS "$origin/assets/voices/hello-kyiv.mp3" -o /dev/null
curl --max-time 12 -fsS "$origin/admin/" -o /dev/null
