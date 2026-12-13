#!/usr/bin/env bash
# Entrypoint for the VelaTerm Server container.
#
# Supported environment variables:
#   VELA_MODE             Serving mode: relay (default), web, or both
#   VELA_PORT             HTTPS Web port when VELA_MODE is web or both (default: 8799)
#   VELA_BIND             IPv4 Web bind address inside container (default: 0.0.0.0)
#   VELA_PAIRING_HOST     External host/IP advertised in browser pairing links
#   VELA_REGION           Download/update mirror region: global (default) or cn
#   VELA_DEVICE_NAME      Display name registered when linking to a VelaTerm account
#   VELA_AUTH_CODE        One-time authorization code for non-interactive account linking
#   VELA_AUTH_CODE_FILE   Path to a file containing a one-time authorization code
#   VELA_PASSWORD_FILE    Path to a 0600 file containing the Web access password
#   VELA_SERVE_PASSWORD   Web access password (prefer VELA_PASSWORD_FILE or Docker secrets)
set -euo pipefail

DATA_DIR="${VELA_DATA_DIR:-${VELA_HOME:-$HOME/.velaterm/server}}"
mkdir -p "$DATA_DIR"
chmod 700 "$DATA_DIR" 2>/dev/null || true

# Allow callers to run arbitrary commands (`docker run ... vela-server doctor` or `bash`).
if [ $# -gt 0 ]; then
  case "$1" in
    -*)
      exec vela-server --data-dir "$DATA_DIR" daemon run "$@"
      ;;
    *)
      exec "$@"
      ;;
  esac
fi

MODE="${VELA_MODE:-relay}"
PORT="${VELA_PORT:-8799}"
BIND="${VELA_BIND:-0.0.0.0}"

GLOBAL_ARGS=(--data-dir "$DATA_DIR")
if [ -n "${VELA_REGION:-}" ]; then
  GLOBAL_ARGS+=(--region "$VELA_REGION")
fi

if [ -n "${VELA_PAIRING_HOST:-}" ]; then
  vela-server "${GLOBAL_ARGS[@]}" config set web.pairing_host "$VELA_PAIRING_HOST" >/dev/null
fi

# Perform non-interactive account linking on first boot if an authorization code was supplied
# and this container volume is not yet linked to a VelaTerm account.
AUTH_CODE=""
if [ -n "${VELA_AUTH_CODE_FILE:-}" ] && [ -f "${VELA_AUTH_CODE_FILE}" ]; then
  AUTH_CODE="$(tr -d '\r\n ' < "${VELA_AUTH_CODE_FILE}")"
elif [ -n "${VELA_AUTH_CODE:-}" ]; then
  AUTH_CODE="$(printf '%s' "${VELA_AUTH_CODE}" | tr -d '\r\n ')"
fi
unset VELA_AUTH_CODE

if [ -n "$AUTH_CODE" ]; then
  ALREADY_LINKED=0
  if STATUS_JSON="$(vela-server "${GLOBAL_ARGS[@]}" status --json 2>/dev/null)"; then
    case "$STATUS_JSON" in
      *'"linked":true'*|*'"linked": true'*) ALREADY_LINKED=1 ;;
    esac
  fi
  if [ "$ALREADY_LINKED" -eq 0 ]; then
    LINK_ARGS=("${GLOBAL_ARGS[@]}" --code-stdin)
    if [ -n "${VELA_DEVICE_NAME:-}" ]; then
      LINK_ARGS+=(--name "$VELA_DEVICE_NAME")
    fi
    printf '%s\n' "$AUTH_CODE" | vela-server "${LINK_ARGS[@]}" link
  fi
  AUTH_CODE=""
fi

RUN_ARGS=(
  "${GLOBAL_ARGS[@]}"
  daemon run
  --mode "$MODE"
  --port "$PORT"
  --bind "$BIND"
)

if [ -n "${VELA_PASSWORD_FILE:-}" ]; then
  RUN_ARGS+=(--password-file "$VELA_PASSWORD_FILE")
fi

if [ "$MODE" = "web" ] || [ "$MODE" = "both" ]; then
  RUN_ARGS+=(--print-pairing)
else
  # Remind operators how to link interactively when starting unlinked in relay mode.
  if STATUS_JSON="$(vela-server "${GLOBAL_ARGS[@]}" status --json 2>/dev/null)"; then
    case "$STATUS_JSON" in
      *'"linked":true'*|*'"linked": true'*) ;;
      *)
        printf '%s\n' "[entrypoint] Account relay is not linked yet. Run: docker exec -it vela-server vela-server link"
        ;;
    esac
  fi
fi

exec vela-server "${RUN_ARGS[@]}"
