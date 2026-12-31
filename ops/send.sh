#!/usr/bin/env bash
# The server pulls verified artifacts. Do not send an archive over SSH.
echo 'SSH deployment retired. Run bash ops/enable-cd.sh on the VPS.' >&2
exit 1
