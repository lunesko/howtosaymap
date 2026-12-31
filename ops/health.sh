#!/usr/bin/env bash
set -euo pipefail
origin=${1:-http://127.0.0.1:8088}
get() { curl --max-time 12 -fsS "$origin/$1"; }
get '' | grep -F '/atlas.js' >/dev/null
get atlas.js | python3 -c 'import sys; data=sys.stdin.buffer.read(); assert len(data)>10000 and b"/api/phrases" in data'
get atlas.css | grep -F '.atlas' >/dev/null
get geo/world.json | python3 -c 'import sys,json; assert len(json.load(sys.stdin)["countries"]) >= 170'
get api/phrases | python3 -c 'import sys,json; assert any(p["id"]=="hello" for p in json.load(sys.stdin))'
get api/phrases/hello/details | python3 -c 'import sys,json; d=json.load(sys.stdin); assert d["recordings"] and d["translations"]'
get assets/voices/hello-kyiv.mp3 | python3 -c 'import sys; b=sys.stdin.buffer.read(); assert len(b)>100 and (b.startswith(b"ID3") or b[0]==255)'
get admin/ | grep -F 'id="login"' >/dev/null
headers=$(curl --max-time 12 -fsSI "$origin/")
echo "$headers" | grep -iq '^content-security-policy:'
echo "$headers" | grep -iq '^strict-transport-security:'
