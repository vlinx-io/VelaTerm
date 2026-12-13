#!/bin/sh
# VelaTerm Server installer for Linux and macOS.
#
#   curl -fsSL https://dl.velaterm.com/server/install.sh | sh
#   curl -fsSL https://dl.velaterm.cn/server/install.sh | sh -s -- --mirror cn
#
# Downloads the signed vela-server release for this machine, verifies its SHA-256 checksum and minisign
# signature, installs it under ~/.velaterm/bin (no root required), and configures PATH idempotently.
# Never reads from stdin, so piping directly into `sh` is always non-interactive and safe for automation.
#
# Written for strict POSIX sh (dash, busybox ash, zsh/bash in sh mode).
#
# Options:
#   --version <v>         Install a specific version instead of the latest release.
#   --dir <path>          Installation directory (default: ~/.velaterm/bin).
#   --mirror <global|cn>  Select download mirror (dl.velaterm.com or dl.velaterm.cn).
#   --no-modify-path      Do not edit shell profile files or create ~/.local/bin symlinks.
#   -h, --help            Show this help message.
#
# Environment:
#   VELA_VERSION          Same as --version.
#   VELA_INSTALL_DIR      Same as --dir.
#   VELA_MIRROR           Same as --mirror (global or cn).
#   VELA_DL_BASE          Explicit download origin override.
set -eu

MIRROR="${VELA_MIRROR:-}"
ARG_VERSION="${VELA_VERSION:-}"
ARG_DIR="${VELA_INSTALL_DIR:-}"
MODIFY_PATH=1

usage() {
  sed -n '2,23p' "$0" | sed 's/^# \{0,1\}//'
}

say() { printf '%s\n' "$*"; }
die() { printf 'vela-server install: %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --version)
      [ $# -ge 2 ] || die "--version requires a value"
      ARG_VERSION="$2"
      shift
      ;;
    --version=*)
      ARG_VERSION="${1#--version=}"
      ;;
    --dir)
      [ $# -ge 2 ] || die "--dir requires a value"
      ARG_DIR="$2"
      shift
      ;;
    --dir=*)
      ARG_DIR="${1#--dir=}"
      ;;
    --mirror)
      [ $# -ge 2 ] || die "--mirror requires a value (global or cn)"
      MIRROR="$2"
      shift
      ;;
    --mirror=*)
      MIRROR="${1#--mirror=}"
      ;;
    --no-modify-path)
      MODIFY_PATH=0
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      die "unknown option: $1 (pass --help for usage)"
      ;;
  esac
  shift
done

if [ -n "${VELA_DL_BASE:-}" ]; then
  DL_BASE="${VELA_DL_BASE%/}"
elif [ -n "$MIRROR" ]; then
  case "$MIRROR" in
    cn|CN) DL_BASE="https://dl.velaterm.cn"; MIRROR="cn" ;;
    global|GLOBAL) DL_BASE="https://dl.velaterm.com"; MIRROR="global" ;;
    *) die "invalid --mirror '$MIRROR' (expected 'global' or 'cn')" ;;
  esac
else
  DL_BASE="https://dl.velaterm.com"
fi

case "$DL_BASE" in
  https://dl.velaterm.cn|https://dl.velaterm.cn/*) IS_CN_MIRROR=1 ;;
  *) IS_CN_MIRROR=0 ;;
esac

ROOT="$HOME/.velaterm"
INSTALL_DIR="${ARG_DIR:-$ROOT/bin}"
# Embedded minisign public key shared with VelaTerm's updater (src-tauri/src/server_supply.rs).
PUBKEY_B64="dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDg3QkY3RjE5NjU5NEIzN0YKUldSL3M1UmxHWCsvaDF4bkdReURmL2FLV2ZRbDU1V0xyRGV0dHZwQnBibWxPU3pGdXRjc2x4eCsK"
case "$DL_BASE" in
  file://*)
    # Offline self-tests over file:// may supply an ephemeral test public key; network origins always pin PUBKEY_B64.
    PUBKEY_B64="${VELA_TEST_PUBKEY_B64:-$PUBKEY_B64}"
    ;;
esac

fetch() {   # <url> <output file>
  case "$1" in
    https://*)
      if have curl; then
        curl -fsSL --proto '=https' --tlsv1.2 "$1" -o "$2"
      elif have wget; then
        wget -q -O "$2" "$1"
      else
        die "curl or wget is required"
      fi
      ;;
    file://*)
      # Local file:// transport for offline self-tests.
      cp "${1#file://}" "$2"
      ;;
    *)
      if have curl; then
        curl -fsSL "$1" -o "$2"
      elif have wget; then
        wget -q -O "$2" "$1"
      else
        die "curl or wget is required"
      fi
      ;;
  esac
}

b64decode() {   # stdin -> stdout
  if printf 'dGVzdA==' | base64 -d >/dev/null 2>&1; then
    base64 -d
  elif printf 'dGVzdA==' | base64 -D >/dev/null 2>&1; then
    base64 -D
  elif have openssl; then
    openssl base64 -d -A
  else
    die "base64 or openssl is required"
  fi
}

sha256_of() {   # <file>
  if have sha256sum; then
    sha256sum "$1" | cut -d' ' -f1 | tr 'A-F' 'a-f'
  elif have shasum; then
    shasum -a 256 "$1" | cut -d' ' -f1 | tr 'A-F' 'a-f'
  elif have openssl; then
    openssl dgst -sha256 "$1" | sed 's/.*= *//' | tr 'A-F' 'a-f'
  else
    die "sha256sum, shasum or openssl is required"
  fi
}

hex_of() {   # <file> <skip> <count>: bytes as lowercase hex
  dd if="$1" bs=1 skip="$2" count="$3" 2>/dev/null | od -An -v -tx1 | tr -d ' \n'
}

validate_url() {   # <url>
  case "$1" in
    https://dl.velaterm.com/*|https://dl.velaterm.cn/*|"$DL_BASE"/*) ;;
    *) die "unexpected download location: $1" ;;
  esac
}

localize_url() {   # <url>
  case "$1" in
    https://dl.velaterm.com/*)
      if [ "$DL_BASE" != "https://dl.velaterm.com" ]; then
        printf '%s/%s' "$DL_BASE" "${1#https://dl.velaterm.com/}"
      else
        printf '%s' "$1"
      fi
      ;;
    *) printf '%s' "$1" ;;
  esac
}

verify_minisig() {   # <artifact file> <base64 signature> <work dir> -> sets VERIFIED_BY
  artifact="$1"
  sig_b64="$2"
  wdir="$3"
  VERIFIED_BY=""
  printf '%s' "$PUBKEY_B64" | b64decode > "$wdir/key.pub"
  printf '%s' "$sig_b64" | b64decode > "$wdir/artifact.minisig"
  if have minisign; then
    minisign -Vq -m "$artifact" -p "$wdir/key.pub" -x "$wdir/artifact.minisig" \
      || die "signature verification failed; nothing was installed"
    VERIFIED_BY="minisign"
  elif have openssl && openssl dgst -blake2b512 </dev/null >/dev/null 2>&1 \
      && openssl list -public-key-algorithms 2>/dev/null | grep -qi ed25519; then
    sed -n 2p "$wdir/key.pub" | b64decode > "$wdir/key.bin"
    sed -n 2p "$wdir/artifact.minisig" | b64decode > "$wdir/sig.bin"
    [ "$(wc -c < "$wdir/key.bin" | tr -d ' ')" = 42 ] && [ "$(wc -c < "$wdir/sig.bin" | tr -d ' ')" = 74 ] \
      || die "invalid signature format"
    [ "$(hex_of "$wdir/key.bin" 2 8)" = "$(hex_of "$wdir/sig.bin" 2 8)" ] \
      || die "the release was signed with a different key; nothing was installed"
    case "$(hex_of "$wdir/sig.bin" 0 2)" in
      4544) openssl dgst -blake2b512 -binary "$artifact" > "$wdir/message" ;;   # "ED": prehashed
      4564) cp "$artifact" "$wdir/message" ;;                                   # "Ed": legacy
      *) die "unsupported signature algorithm" ;;
    esac
    # Ed25519 SubjectPublicKeyInfo (RFC 8410) prefix, followed by the 32-byte public key.
    printf '\060\052\060\005\006\003\053\145\160\003\041\000' > "$wdir/key.der"
    dd if="$wdir/key.bin" bs=1 skip=10 count=32 2>/dev/null >> "$wdir/key.der"
    dd if="$wdir/sig.bin" bs=1 skip=10 count=64 2>/dev/null > "$wdir/sig.raw"
    openssl pkeyutl -verify -pubin -keyform DER -inkey "$wdir/key.der" -rawin \
      -in "$wdir/message" -sigfile "$wdir/sig.raw" >/dev/null 2>&1 \
      || die "signature verification failed; nothing was installed"
    VERIFIED_BY="OpenSSL"
  fi
}

detect_zip_extractor() {
  if have unzip; then
    printf 'unzip'
  elif have bsdtar; then
    printf 'bsdtar'
  elif have python3; then
    printf 'python3'
  elif have busybox && busybox unzip -h >/dev/null 2>&1; then
    printf 'busybox'
  elif have gzip && gzip --version 2>&1 | head -n 1 | grep -q '^gzip [0-9]'; then
    printf 'gnu-gzip'
  else
    printf ''
  fi
}

extract_single_zip() {   # <extractor> <zip file> <dest dir> <entry name>
  ext="$1"; zf="$2"; ddir="$3"; ename="$4"
  mkdir -p "$ddir"
  case "$ext" in
    unzip)
      unzip -q "$zf" -d "$ddir" || return 1
      ;;
    bsdtar)
      bsdtar -xf "$zf" -C "$ddir" || return 1
      ;;
    python3)
      python3 -c 'import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    names = z.namelist()
    if names != [sys.argv[3]]:
        sys.exit(1)
    z.extract(sys.argv[3], sys.argv[2])
' "$zf" "$ddir" "$ename" || return 1
      ;;
    busybox)
      busybox unzip -q "$zf" -d "$ddir" || return 1
      ;;
    gnu-gzip)
      gzip -dc < "$zf" > "$ddir/$ename" || return 1
      ;;
    *)
      return 1
      ;;
  esac
  [ -f "$ddir/$ename" ]
}

# ---- Platform ---------------------------------------------------------------
case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  *) die "unsupported system: $(uname -s). On Windows, run: irm https://dl.velaterm.com/server/install.ps1 | iex" ;;
esac
case "$(uname -m)" in
  x86_64|amd64) arch=x86_64 ;;
  aarch64|arm64) arch=aarch64 ;;
  *) die "unsupported CPU: $(uname -m)" ;;
esac
if [ "$os" = linux ]; then
  if ldd --version 2>&1 | grep -qi musl || ls /lib/ld-musl-* >/dev/null 2>&1; then
    die "this system uses musl (for example Alpine). vela-server needs glibc 2.17 or later, as on Debian, Ubuntu or CentOS 7+."
  fi
fi
key="$os-$arch"

mkdir -p "$ROOT" "$INSTALL_DIR"
work="$(mktemp -d "$ROOT/.install.XXXXXX")"
trap 'rm -rf "$work"' EXIT INT TERM

# ---- Version ----------------------------------------------------------------
version="${ARG_VERSION#v}"
if [ -z "$version" ]; then
  if fetch "$DL_BASE/server/latest.json" "$work/latest.json" 2>/dev/null; then :; else
    fetch "$DL_BASE/latest.json" "$work/latest.json" || die "cannot reach $DL_BASE"
  fi
  version="$(tr -d '\n' < "$work/latest.json" | sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p')"
  [ -n "$version" ] || die "cannot determine the latest version"
fi
case "$version" in *[!0-9A-Za-z.+-]*) die "invalid version: $version" ;; esac

# ---- Manifest ---------------------------------------------------------------
say "Installing vela-server $version for ${key}…"
fetch "$DL_BASE/server/$version/server-manifest.json" "$work/manifest.json" \
  || die "release $version was not found"
entry="$(tr -d '\n' < "$work/manifest.json" | sed -n "s/.*\"$key\"[[:space:]]*:[[:space:]]*{\([^}]*\)}.*/\1/p")"
[ -n "$entry" ] || die "release $version has no build for $key"

# Anchor on opening delimiter or start of entry so `url` never matches inside `zip_url`.
field() {
  printf ',%s' "$entry" | sed -n "s/.*[,{[:space:]]\"$1\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p"
}

raw_url="$(field url)"
sha256="$(field sha256 | tr 'A-F' 'a-f')"
signature="$(field signature)"
[ -n "$raw_url" ] && [ -n "$sha256" ] && [ -n "$signature" ] || die "the release manifest is incomplete"
validate_url "$raw_url"
url="$(localize_url "$raw_url")"

raw_zip_url="$(field zip_url)"
zip_sha256="$(field zip_sha256 | tr 'A-F' 'a-f')"
zip_signature="$(field zip_signature)"

extractor="$(detect_zip_extractor)"
VERIFIED_BY=""
staged_bin=""

# ---- Download and verify (prefer signed .zip, fall back to raw binary) ------
if [ -n "$raw_zip_url" ] && [ -n "$zip_sha256" ] && [ -n "$zip_signature" ] && [ -n "$extractor" ]; then
  validate_url "$raw_zip_url"
  zip_url="$(localize_url "$raw_zip_url")"
  if fetch "$zip_url" "$work/vela-server.zip"; then
    [ "$(sha256_of "$work/vela-server.zip")" = "$zip_sha256" ] \
      || die "archive checksum mismatch; nothing was installed"
    verify_minisig "$work/vela-server.zip" "$zip_signature" "$work"
    if extract_single_zip "$extractor" "$work/vela-server.zip" "$work/unpacked" "vela-server"; then
      [ "$(sha256_of "$work/unpacked/vela-server")" = "$sha256" ] \
        || die "unpacked binary checksum mismatch; nothing was installed"
      staged_bin="$work/unpacked/vela-server"
    fi
  fi
fi

if [ -z "$staged_bin" ]; then
  fetch "$url" "$work/vela-server" || die "download failed"
  [ "$(sha256_of "$work/vela-server")" = "$sha256" ] \
    || die "checksum mismatch; nothing was installed"
  verify_minisig "$work/vela-server" "$signature" "$work"
  staged_bin="$work/vela-server"
fi

# ---- Install & idempotent PATH configuration --------------------------------
chmod 755 "$staged_bin"
mv -f "$staged_bin" "$INSTALL_DIR/vela-server"
bin="$INSTALL_DIR/vela-server"
path_note=""

case ":$PATH:" in
  *":$INSTALL_DIR:"*)
    bin="vela-server"
    ;;
  *)
    if [ "$MODIFY_PATH" -eq 1 ]; then
      case ":$PATH:" in
        *":$HOME/.local/bin:"*)
          mkdir -p "$HOME/.local/bin"
          if ln -sf "$INSTALL_DIR/vela-server" "$HOME/.local/bin/vela-server" 2>/dev/null; then
            bin="vela-server"
            path_note="Linked $HOME/.local/bin/vela-server -> $INSTALL_DIR/vela-server"
          fi
          ;;
      esac
      if [ "$bin" != "vela-server" ]; then
        shell_name="$(basename "${SHELL:-sh}")"
        profile_file=""
        case "$shell_name" in
          zsh) profile_file="$HOME/.zshrc" ;;
          bash)
            if [ "$os" = darwin ] && [ -f "$HOME/.bash_profile" ] && [ ! -f "$HOME/.bashrc" ]; then
              profile_file="$HOME/.bash_profile"
            else
              profile_file="$HOME/.bashrc"
            fi
            ;;
          fish)
            fish_dir="$HOME/.config/fish/conf.d"
            fish_cfg="$fish_dir/velaterm.fish"
            mkdir -p "$fish_dir"
            if [ ! -f "$fish_cfg" ] || ! grep -Fq "$INSTALL_DIR" "$fish_cfg" 2>/dev/null; then
              printf '# VelaTerm Server\nfish_add_path -g "%s"\n' "$INSTALL_DIR" >> "$fish_cfg"
            fi
            path_note="Added $INSTALL_DIR to $fish_cfg (open a new shell to use \`vela-server\`)."
            ;;
          *) profile_file="$HOME/.profile" ;;
        esac
        if [ -n "$profile_file" ]; then
          if [ ! -f "$profile_file" ] || ! grep -Fq "$INSTALL_DIR" "$profile_file" 2>/dev/null; then
            printf '\n# VelaTerm Server\nexport PATH="%s:$PATH"\n' "$INSTALL_DIR" >> "$profile_file"
          fi
          path_note="Added $INSTALL_DIR to $profile_file (open a new terminal or run: export PATH=\"$INSTALL_DIR:\$PATH\")."
        fi
      fi
    fi
    ;;
esac

say ""
if [ -n "$VERIFIED_BY" ]; then
  say "Installed vela-server $version to $INSTALL_DIR (checksum and signature verified with $VERIFIED_BY)."
else
  say "Installed vela-server $version to $INSTALL_DIR (checksum verified; install minisign or OpenSSL 1.1.1+ to also verify the signature)."
fi
if [ -n "$path_note" ]; then
  say "$path_note"
fi
if [ "$IS_CN_MIRROR" -eq 1 ]; then
  say "Tip: remember the China download mirror for future updates with: $bin config set region cn"
fi
say ""
say "Next, link this machine to your VelaTerm account and start serving:"
say ""
say "  $bin"
say ""
say "Or run the interactive setup wizard (Relay / LAN Web / background service):"
say ""
say "  $bin init"
say ""
