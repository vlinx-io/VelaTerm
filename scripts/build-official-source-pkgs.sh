#!/usr/bin/env bash
# ============================================================================
# Build and lint official distro submission artifacts for VelaTerm:
#   - Flathub:  validate com.velaterm.VelaTerm.metainfo.xml & .desktop
#   - Fedora:   assemble offline vendored SRPM + run rpmlint in fedora:41
#   - Debian:   assemble debian source package (.dsc) + run lintian in debian:bookworm
#
# Usage:
#   ./scripts/build-official-source-pkgs.sh [version] [--out-dir <dir>] [--skip-vendor]
# ============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

step() { printf '\n\033[1;36m==> %s\033[0m\n' "$1"; }
info() { printf '    %s\n' "$1"; }
ok()   { printf '\033[1;32m    ✓ %s\n\033[0m' "$1"; }
die()  { printf '\033[1;31m    ✗ %s\n\033[0m' "$1" >&2; exit 1; }

VERSION=""
OUT_DIR="$ROOT/dist-official-linux"
SKIP_VENDOR=0

while [ $# -gt 0 ]; do
  case "$1" in
    --out-dir) OUT_DIR="$2"; shift ;;
    --out-dir=*) OUT_DIR="${1#--out-dir=}" ;;
    --skip-vendor) SKIP_VENDOR=1 ;;
    -h|--help) sed -n '2,/^set -euo pipefail/{/^set -euo pipefail/!p;}' "$0"; exit 0 ;;
    -*) die "Unknown option: $1" ;;
    *) VERSION="$1" ;;
  esac
  shift
done

[ -n "$VERSION" ] || VERSION="$(node -p "require('./package.json').version")"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Invalid version: ${VERSION}"

command -v docker >/dev/null 2>&1 || die "docker is required"
command -v curl >/dev/null 2>&1 || die "curl is required"

mkdir -p "$OUT_DIR/fedora" "$OUT_DIR/debian" "$OUT_DIR/flathub"

# ---- 1. Flathub AppStream & Desktop validation -----------------------------
step "Validate Flathub AppStream metainfo and desktop entry"
docker run --rm \
  -v "$ROOT/packaging/linux/flathub:/flathub:ro" \
  debian:bookworm-slim bash -euo pipefail -c '
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq >/dev/null
    apt-get install -y -qq appstream desktop-file-utils >/dev/null
    desktop-file-validate /flathub/com.velaterm.VelaTerm.desktop
    appstreamcli validate --pedantic --no-net /flathub/com.velaterm.VelaTerm.metainfo.xml
  '
cp -a "$ROOT/packaging/linux/flathub/." "$OUT_DIR/flathub/"
ok "Flathub metainfo.xml and .desktop passed strict validation"

# ---- 2. Fetch upstream GitHub source tarball & build vendor archive --------
SRC_TAR="$OUT_DIR/VelaTerm-${VERSION}.tar.gz"
if [ ! -f "$SRC_TAR" ]; then
  step "Download public source tarball v${VERSION} from GitHub"
  curl -fsSL "https://github.com/vlinx-io/VelaTerm/archive/refs/tags/v${VERSION}.tar.gz" -o "$SRC_TAR"
  ok "Downloaded $(basename "$SRC_TAR")"
fi

VENDOR_TAR="$OUT_DIR/vela-server-${VERSION}-vendor.tar.xz"
if [ "$SKIP_VENDOR" -eq 0 ] && [ ! -f "$VENDOR_TAR" ]; then
  step "Generate offline Cargo vendor archive (${VENDOR_TAR##*/})"
  VWORK="$(mktemp -d)"
  trap 'rm -rf "$VWORK"' EXIT
  tar -xzf "$SRC_TAR" -C "$VWORK"
  (
    cd "$VWORK/VelaTerm-${VERSION}/src-tauri"
    cargo vendor --locked vendor >/dev/null
  )
  tar -cJf "$VENDOR_TAR" -C "$VWORK/VelaTerm-${VERSION}/src-tauri" vendor
  rm -rf "$VWORK"
  trap - EXIT
  ok "Created $(basename "$VENDOR_TAR") ($(du -h "$VENDOR_TAR" | awk '{print $1}'))"
fi

# ---- 3. Fedora SRPM build & rpmlint ----------------------------------------
step "Build and lint Fedora SRPM in fedora:41 container"
cp -f "$ROOT/packaging/linux/fedora/vela-server.spec" "$OUT_DIR/fedora/vela-server.spec"
docker run --rm \
  -v "$OUT_DIR:/work" \
  -v "$ROOT/packaging/linux/vela-server.service:/src/vela-server.service:ro" \
  -e "VERSION=${VERSION}" \
  fedora:41 bash -euo pipefail -c '
    dnf -q -y install rpm-build rpmlint >/dev/null
    mkdir -p /root/rpmbuild/{BUILD,RPMS,SOURCES,SPECS,SRPMS}
    cp /work/VelaTerm-${VERSION}.tar.gz /root/rpmbuild/SOURCES/
    if [ -f /work/vela-server-${VERSION}-vendor.tar.xz ]; then
      cp /work/vela-server-${VERSION}-vendor.tar.xz /root/rpmbuild/SOURCES/
    else
      touch /root/rpmbuild/SOURCES/vela-server-${VERSION}-vendor.tar.xz
    fi
    cp /src/vela-server.service /root/rpmbuild/SOURCES/
    cp /work/fedora/vela-server.spec /root/rpmbuild/SPECS/
    rpmbuild -bs /root/rpmbuild/SPECS/vela-server.spec
    srpm="$(ls -1 /root/rpmbuild/SRPMS/vela-server-*.src.rpm | head -n 1)"
    cp -f "$srpm" /work/fedora/
    echo "Built SRPM: $(basename "$srpm")"
    rpmlint /root/rpmbuild/SPECS/vela-server.spec "$srpm" || true
  '
ok "Fedora SRPM built and checked in ${OUT_DIR}/fedora/"

# ---- 4. Debian source package (.dsc) build & lintian -----------------------
step "Build and lint Debian source package in debian:bookworm container"
docker run --rm \
  -v "$OUT_DIR:/work" \
  -v "$ROOT/packaging/linux/debian:/deb-tpl:ro" \
  -v "$ROOT/packaging/linux/vela-server.service:/src/vela-server.service:ro" \
  -e "VERSION=${VERSION}" \
  debian:bookworm-slim bash -euo pipefail -c '
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq >/dev/null
    apt-get install -y -qq dpkg-dev debhelper lintian xz-utils >/dev/null
    w="/tmp/deb-build"
    rm -rf "$w" && mkdir -p "$w"
    cp /work/VelaTerm-${VERSION}.tar.gz "$w/vela-server_${VERSION}.orig.tar.gz"
    tar -xzf "$w/vela-server_${VERSION}.orig.tar.gz" -C "$w"
    mv "$w/VelaTerm-${VERSION}" "$w/vela-server-${VERSION}"
    mkdir -p "$w/vela-server-${VERSION}/debian/source"
    cp -a /deb-tpl/control /deb-tpl/rules /deb-tpl/copyright /deb-tpl/changelog /deb-tpl/watch "$w/vela-server-${VERSION}/debian/"
    cp -a /deb-tpl/source/format "$w/vela-server-${VERSION}/debian/source/format"
    chmod +x "$w/vela-server-${VERSION}/debian/rules"
    cd "$w/vela-server-${VERSION}"
    dpkg-source -b .
    cp -f "$w"/vela-server_"${VERSION}"*.dsc "$w"/vela-server_"${VERSION}"*.debian.tar.* "$w"/vela-server_"${VERSION}".orig.tar.gz /work/debian/
    echo "Built Debian source package:"
    ls -lh /work/debian/
    lintian --no-tag-display-limit "$w"/vela-server_"${VERSION}"*.dsc || true
  '
ok "Debian source package built and checked in ${OUT_DIR}/debian/"

step "All official Linux submission bundles ready in ${OUT_DIR}"
