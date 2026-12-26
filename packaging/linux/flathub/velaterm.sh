#!/usr/bin/env bash
set -euo pipefail
export TMPDIR="${XDG_RUNTIME_DIR:-/tmp}/app/${FLATPAK_ID:-com.velaterm.VelaTerm}"
mkdir -p "$TMPDIR"
exec zypak-wrapper /app/velaterm/velaterm "$@"
