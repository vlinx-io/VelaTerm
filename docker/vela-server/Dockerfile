# Multi-arch runtime image for VelaTerm Server (linux/amd64 and linux/arm64).
#
# Persist /home/vela across container upgrades so SQLite session history, managed AI agent
# runtimes, and agent credentials/hooks (~/.claude, ~/.codex, ~/.gemini/config/hooks.json,
# ~/.agents/skills, and ~/.ssh) survive container recreation without signing in again.

FROM debian:bookworm-slim

ARG TARGETARCH
ARG VELA_VERSION=""
ARG VELA_DL_BASE="https://dl.velaterm.com"
ARG VELA_ALLOW_PREBUILT="0"

RUN apt-get update && apt-get install -y --no-install-recommends \
      bash \
      ca-certificates \
      curl \
      git \
      openssh-client \
      openssl \
      tini \
      unzip \
    && rm -rf /var/lib/apt/lists/*

RUN groupadd --gid 1000 vela \
    && useradd --uid 1000 --gid 1000 --create-home --home-dir /home/vela --shell /bin/bash vela \
    && mkdir -p /home/vela/.velaterm/server /home/vela/.velaterm/bin /workspace \
    && chmod 700 /home/vela/.velaterm/server \
    && chown -R vela:vela /home/vela /workspace

COPY entrypoint.sh prebuilt-vela-server* /tmp/vela-stage/

RUN set -eux; \
    install -m 0755 /tmp/vela-stage/entrypoint.sh /usr/local/bin/entrypoint.sh; \
    case "${TARGETARCH:-}" in \
      amd64) PLAT="linux-x86_64" ;; \
      arm64) PLAT="linux-aarch64" ;; \
      "") \
        case "$(uname -m)" in \
          x86_64|amd64) PLAT="linux-x86_64"; TARGETARCH="amd64" ;; \
          aarch64|arm64) PLAT="linux-aarch64"; TARGETARCH="arm64" ;; \
          *) echo "Unsupported CPU architecture: $(uname -m)" >&2; exit 1 ;; \
        esac ;; \
      *) echo "Unsupported TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    if [ "${VELA_ALLOW_PREBUILT}" = "1" ] && [ -f "/tmp/vela-stage/prebuilt-vela-server-${TARGETARCH}" ]; then \
      install -m 0755 "/tmp/vela-stage/prebuilt-vela-server-${TARGETARCH}" /usr/local/bin/vela-server; \
    else \
      WDIR="$(mktemp -d)"; \
      PUBKEY_B64="dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDg3QkY3RjE5NjU5NEIzN0YKUldSL3M1UmxHWCsvaDF4bkdReURmL2FLV2ZRbDU1V0xyRGV0dHZwQnBibWxPU3pGdXRjc2x4eCsK"; \
      VER="${VELA_VERSION}"; \
      if [ -z "${VER}" ]; then \
        curl -fsSL --proto '=https' --tlsv1.2 "${VELA_DL_BASE%/}/server/latest.json" -o "${WDIR}/latest.json"; \
        VER="$(tr -d '\r\n\t ' < "${WDIR}/latest.json" | sed -n 's/.*"version":"\([0-9A-Za-z._-]*\)".*/\1/p')"; \
      fi; \
      [ -n "${VER}" ]; \
      curl -fsSL --proto '=https' --tlsv1.2 "${VELA_DL_BASE%/}/server/${VER}/server-manifest.json" -o "${WDIR}/manifest.json"; \
      ENTRY="$(tr -d '\r\n\t ' < "${WDIR}/manifest.json" | sed -n "s/.*\"${PLAT}\":{\([^}]*\)}.*/\1/p")"; \
      [ -n "${ENTRY}" ]; \
      jfield() { printf '%s' "${ENTRY}" | sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p"; }; \
      ZIP_URL="$(jfield zip_url)"; \
      ZIP_SHA="$(jfield zip_sha256 | tr 'A-F' 'a-f')"; \
      ZIP_SIG="$(jfield zip_signature)"; \
      BIN_SHA="$(jfield sha256 | tr 'A-F' 'a-f')"; \
      case "${ZIP_URL}" in \
        https://dl.velaterm.com/*) \
          if [ "${VELA_DL_BASE%/}" != "https://dl.velaterm.com" ]; then \
            ZIP_URL="${VELA_DL_BASE%/}/${ZIP_URL#https://dl.velaterm.com/}"; \
          fi ;; \
      esac; \
      curl -fsSL --proto '=https' --tlsv1.2 "${ZIP_URL}" -o "${WDIR}/vela-server.zip"; \
      ACTUAL_ZIP_SHA="$(sha256sum "${WDIR}/vela-server.zip" | awk '{print tolower($1)}')"; \
      [ "${ACTUAL_ZIP_SHA}" = "${ZIP_SHA}" ]; \
      printf '%s' "${PUBKEY_B64}" | base64 -d > "${WDIR}/key.pub"; \
      printf '%s' "${ZIP_SIG}" | base64 -d > "${WDIR}/artifact.minisig"; \
      sed -n 2p "${WDIR}/key.pub" | base64 -d > "${WDIR}/key.bin"; \
      sed -n 2p "${WDIR}/artifact.minisig" | base64 -d > "${WDIR}/sig.bin"; \
      [ "$(wc -c < "${WDIR}/key.bin" | tr -d ' ')" = "42" ]; \
      [ "$(wc -c < "${WDIR}/sig.bin" | tr -d ' ')" = "74" ]; \
      hex_of() { dd if="$1" bs=1 skip="$2" count="$3" 2>/dev/null | od -An -v -tx1 | tr -d ' \n'; }; \
      [ "$(hex_of "${WDIR}/key.bin" 2 8)" = "$(hex_of "${WDIR}/sig.bin" 2 8)" ]; \
      case "$(hex_of "${WDIR}/sig.bin" 0 2)" in \
        4544) openssl dgst -blake2b512 -binary "${WDIR}/vela-server.zip" > "${WDIR}/message" ;; \
        4564) cp "${WDIR}/vela-server.zip" "${WDIR}/message" ;; \
        *) echo "Unsupported minisign signature algorithm" >&2; exit 1 ;; \
      esac; \
      printf '\060\052\060\005\006\003\053\145\160\003\041\000' > "${WDIR}/key.der"; \
      dd if="${WDIR}/key.bin" bs=1 skip=10 count=32 2>/dev/null >> "${WDIR}/key.der"; \
      dd if="${WDIR}/sig.bin" bs=1 skip=10 count=64 2>/dev/null > "${WDIR}/sig.raw"; \
      openssl pkeyutl -verify -pubin -keyform DER -inkey "${WDIR}/key.der" -rawin \
        -in "${WDIR}/message" -sigfile "${WDIR}/sig.raw" >/dev/null; \
      unzip -q "${WDIR}/vela-server.zip" -d "${WDIR}/unpacked"; \
      ACTUAL_BIN_SHA="$(sha256sum "${WDIR}/unpacked/vela-server" | awk '{print tolower($1)}')"; \
      [ "${ACTUAL_BIN_SHA}" = "${BIN_SHA}" ]; \
      install -m 0755 "${WDIR}/unpacked/vela-server" /usr/local/bin/vela-server; \
      rm -rf "${WDIR}"; \
    fi; \
    rm -rf /tmp/vela-stage; \
    /usr/local/bin/vela-server --version

ENV HOME=/home/vela \
    VELA_HOME=/home/vela/.velaterm/server \
    PATH="/home/vela/.velaterm/bin:/home/vela/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

EXPOSE 8799
VOLUME ["/home/vela", "/workspace"]

USER vela
WORKDIR /workspace

ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/entrypoint.sh"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD vela-server daemon status --json | grep -Eq '"state":[[:space:]]*"running"' || exit 1
