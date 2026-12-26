#!/usr/bin/env bash
# Container entrypoint for packaging vela-server (.deb/.rpm), signing RPMs, and generating
# signed APT (with Acquire-By-Hash) and YUM/DNF repository metadata.
set -euo pipefail

die() { printf 'repo-builder error: %s\n' "$*" >&2; exit 1; }
info() { printf '[repo-builder] %s\n' "$*"; }

# Set up an isolated temporary GNUPGHOME and import the private signing key.
setup_gpg() {
  local key_file="$1"
  [ -f "$key_file" ] || die "GPG private key not found: $key_file"
  export GNUPGHOME
  GNUPGHOME="$(mktemp -d)"
  chmod 700 "$GNUPGHOME"
  local pass_args=()
  if [ -n "${VELA_GPG_PASSPHRASE:-}" ]; then
    pass_args=(--pinentry-mode loopback --passphrase "$VELA_GPG_PASSPHRASE")
  else
    pass_args=(--pinentry-mode loopback --passphrase "")
  fi
  gpg --batch --quiet "${pass_args[@]}" --import "$key_file"
  GPG_FPR="$(gpg --batch --with-colons --list-secret-keys | awk -F: '$1 == "fpr" { print $10; exit }')"
  [ -n "$GPG_FPR" ] || die "No secret key fingerprint found after importing $key_file"
}

gpg_sign_args() {
  if [ -n "${VELA_GPG_PASSPHRASE:-}" ]; then
    printf '%s\0' --batch --yes --digest-algo SHA256 --pinentry-mode loopback --passphrase "$VELA_GPG_PASSPHRASE" -u "$GPG_FPR"
  else
    printf '%s\0' --batch --yes --digest-algo SHA256 --pinentry-mode loopback --passphrase "" -u "$GPG_FPR"
  fi
}

cmd_init_gpg() {
  local priv_out="" pub_out="" uid_name="VelaTerm Release Signing" uid_email="release@velaterm.com"
  while [ $# -gt 0 ]; do
    case "$1" in
      --priv-out) priv_out="$2"; shift 2 ;;
      --pub-out)  pub_out="$2"; shift 2 ;;
      --name)     uid_name="$2"; shift 2 ;;
      --email)    uid_email="$2"; shift 2 ;;
      *) die "Unknown init-gpg option: $1" ;;
    esac
  done
  [ -n "$priv_out" ] && [ -n "$pub_out" ] || die "init-gpg requires --priv-out and --pub-out"
  [ ! -e "$priv_out" ] || die "Refusing to overwrite existing private key: $priv_out"

  export GNUPGHOME
  GNUPGHOME="$(mktemp -d)"
  chmod 700 "$GNUPGHOME"
  trap 'rm -rf "$GNUPGHOME"' EXIT

  local batch="$GNUPGHOME/key.batch"
  cat > "$batch" <<EOF
%echo Generating RSA-4096 VelaTerm Linux repository signing key
Key-Type: RSA
Key-Length: 4096
Key-Usage: cert,sign
Name-Real: ${uid_name}
Name-Email: ${uid_email}
Expire-Date: 0
Preferences: SHA512 SHA384 SHA256 AES256 ZLIB BZIP2 ZIP Uncompressed
EOF
  if [ -n "${VELA_GPG_PASSPHRASE:-}" ]; then
    printf 'Passphrase: %s\n' "$VELA_GPG_PASSPHRASE" >> "$batch"
  else
    printf '%%no-protection\n' >> "$batch"
  fi
  printf '%%commit\n' >> "$batch"

  gpg --batch --pinentry-mode loopback --generate-key "$batch"
  local fpr
  fpr="$(gpg --batch --with-colons --list-secret-keys | awk -F: '$1 == "fpr" { print $10; exit }')"
  [ -n "$fpr" ] || die "Failed to determine generated GPG fingerprint"

  mkdir -p "$(dirname "$priv_out")" "$(dirname "$pub_out")"
  if [ -n "${VELA_GPG_PASSPHRASE:-}" ]; then
    gpg --batch --yes --pinentry-mode loopback --passphrase "$VELA_GPG_PASSPHRASE" \
      --armor --export-secret-keys "$fpr" > "$priv_out"
  else
    gpg --batch --yes --pinentry-mode loopback --passphrase "" \
      --armor --export-secret-keys "$fpr" > "$priv_out"
  fi
  chmod 600 "$priv_out"
  gpg --batch --yes --armor --export "$fpr" > "$pub_out"
  chmod 644 "$pub_out"
  info "Generated RSA-4096 key: ${uid_name} <${uid_email}> (fingerprint: ${fpr})"
}

cmd_export_pubkey() {
  local key_file="" pub_out=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --key)     key_file="$2"; shift 2 ;;
      --pub-out) pub_out="$2"; shift 2 ;;
      *) die "Unknown export-pubkey option: $1" ;;
    esac
  done
  [ -n "$key_file" ] && [ -n "$pub_out" ] || die "export-pubkey requires --key and --pub-out"
  setup_gpg "$key_file"
  trap 'rm -rf "$GNUPGHOME"' EXIT
  mkdir -p "$(dirname "$pub_out")"
  gpg --batch --yes --armor --export "$GPG_FPR" > "$pub_out"
  chmod 644 "$pub_out"
  info "Exported public key (${GPG_FPR}) to ${pub_out}"
}

pack_server_deb() {
  local version="$1" deb_arch="$2" bin_path="$3" svc_path="$4" comp_dir="$5" out_dir="$6"
  local stage; stage="$(mktemp -d)"
  install -D -m 0755 "$bin_path" "$stage/usr/bin/vela-server"
  install -D -m 0644 "$svc_path" "$stage/usr/lib/systemd/user/vela-server.service"
  install -D -m 0644 "$comp_dir/vela-server.bash" "$stage/usr/share/bash-completion/completions/vela-server"
  install -D -m 0644 "$comp_dir/_vela-server" "$stage/usr/share/zsh/vendor-completions/_vela-server"
  install -D -m 0644 "$comp_dir/vela-server.fish" "$stage/usr/share/fish/vendor_completions.d/vela-server.fish"

  local installed_kb
  installed_kb="$(du -sk "$stage/usr" | awk '{print $1}')"
  mkdir -p "$stage/DEBIAN"
  cat > "$stage/DEBIAN/control" <<EOF
Package: vela-server
Version: ${version}
Architecture: ${deb_arch}
Maintainer: VLINX Software <release@velaterm.com>
Section: utils
Priority: optional
Depends: ca-certificates
Installed-Size: ${installed_kb}
Homepage: https://velaterm.com/docs/vela-server
Description: Headless server and CLI daemon for VelaTerm
 Headless server and CLI daemon for VelaTerm remote sessions, terminal
 multiplexing, and AI coding agents.
EOF
  local out_deb="${out_dir}/vela-server_${version}_${deb_arch}.deb"
  dpkg-deb --root-owner-group --build "$stage" "$out_deb" >/dev/null
  rm -rf "$stage"
  info "Built DEB: $(basename "$out_deb")"
}

pack_server_rpm() {
  local version="$1" rpm_arch="$2" bin_path="$3" svc_path="$4" spec_in="$5" comp_dir="$6" out_dir="$7"
  local topdir; topdir="$(mktemp -d)"
  mkdir -p "$topdir"/{BUILD,BUILDROOT,RPMS,SOURCES,SPECS,SRPMS}
  local spec="$topdir/SPECS/vela-server.spec"
  sed \
    -e "s|@VERSION@|${version}|g" \
    -e "s|@BIN_PATH@|${bin_path}|g" \
    -e "s|@SERVICE_PATH@|${svc_path}|g" \
    -e "s|@BASH_COMP@|${comp_dir}/vela-server.bash|g" \
    -e "s|@ZSH_COMP@|${comp_dir}/_vela-server|g" \
    -e "s|@FISH_COMP@|${comp_dir}/vela-server.fish|g" \
    "$spec_in" > "$spec"
  rpmbuild --quiet -bb \
    --target "${rpm_arch}-linux" \
    --define "_topdir ${topdir}" \
    "$spec"
  local built
  built="$(find "$topdir/RPMS" -name '*.rpm' -type f | head -n 1)"
  [ -n "$built" ] || die "rpmbuild produced no .rpm for ${rpm_arch}"
  local out_rpm="${out_dir}/vela-server-${version}-1.${rpm_arch}.rpm"
  cp -f "$built" "$out_rpm"
  rm -rf "$topdir"
  info "Built RPM: $(basename "$out_rpm")"
}

cmd_pack_server() {
  local version="" bin_x64="" bin_arm64="" svc_path="" spec_in="" comp_dir="" out_dir=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --version)         version="$2"; shift 2 ;;
      --bin-x64)         bin_x64="$2"; shift 2 ;;
      --bin-arm64)       bin_arm64="$2"; shift 2 ;;
      --service)         svc_path="$2"; shift 2 ;;
      --spec)            spec_in="$2"; shift 2 ;;
      --completions-dir) comp_dir="$2"; shift 2 ;;
      --out-dir)         out_dir="$2"; shift 2 ;;
      *) die "Unknown pack-server option: $1" ;;
    esac
  done
  [ -n "$version" ] && [ -f "$bin_x64" ] && [ -f "$bin_arm64" ] && [ -f "$svc_path" ] && [ -f "$spec_in" ] && [ -n "$out_dir" ] \
    || die "pack-server requires --version, --bin-x64, --bin-arm64, --service, --spec, and --out-dir"

  mkdir -p "$out_dir"
  local own_comp=""
  if [ -z "$comp_dir" ]; then
    own_comp="$(mktemp -d)"
    comp_dir="$own_comp"
    local native_bin=""
    case "$(uname -m)" in
      x86_64|amd64)  native_bin="$bin_x64" ;;
      aarch64|arm64) native_bin="$bin_arm64" ;;
      *) die "Unsupported container host arch: $(uname -m)" ;;
    esac
    local run_bin="$own_comp/vela-server-native"
    install -m 0755 "$native_bin" "$run_bin"
    "$run_bin" completions bash > "$comp_dir/vela-server.bash"
    "$run_bin" completions zsh  > "$comp_dir/_vela-server"
    "$run_bin" completions fish > "$comp_dir/vela-server.fish"
    rm -f "$run_bin"
    info "Generated shell completions from native $(uname -m) vela-server binary"
  fi

  pack_server_deb "$version" amd64 "$bin_x64" "$svc_path" "$comp_dir" "$out_dir"
  pack_server_deb "$version" arm64 "$bin_arm64" "$svc_path" "$comp_dir" "$out_dir"
  pack_server_rpm "$version" x86_64 "$bin_x64" "$svc_path" "$spec_in" "$comp_dir" "$out_dir"
  pack_server_rpm "$version" aarch64 "$bin_arm64" "$svc_path" "$spec_in" "$comp_dir" "$out_dir"

  [ -n "$own_comp" ] && rm -rf "$own_comp"
  return 0
}

cmd_sign_rpms() {
  local key_file=""
  local files=()
  while [ $# -gt 0 ]; do
    case "$1" in
      --key) key_file="$2"; shift 2 ;;
      *) files+=("$1"); shift ;;
    esac
  done
  [ -n "$key_file" ] && [ "${#files[@]}" -gt 0 ] || die "sign-rpms requires --key <file> and one or more .rpm files"

  setup_gpg "$key_file"
  TMP_VERIFY="$(mktemp -d)"
  trap 'rm -rf "${GNUPGHOME:-}" "${TMP_VERIFY:-}"' EXIT

  local pub="$TMP_VERIFY/gpg.key"
  gpg --batch --yes --armor --export "$GPG_FPR" > "$pub"

  # Write a thin wrapper so rpmsign works identically with or without a passphrase.
  local gpg_wrap="$TMP_VERIFY/gpg-rpm-sign.sh"
  cat > "$gpg_wrap" <<'WRAP'
#!/usr/bin/env bash
set -euo pipefail
if [ -n "${VELA_GPG_PASSPHRASE:-}" ]; then
  exec /usr/bin/gpg --batch --yes --no-tty --pinentry-mode loopback \
    --passphrase "$VELA_GPG_PASSPHRASE" "$@"
else
  exec /usr/bin/gpg --batch --yes --no-tty --pinentry-mode loopback \
    --passphrase "" "$@"
fi
WRAP
  chmod 0755 "$gpg_wrap"

  cat > "$HOME/.rpmmacros" <<EOF
%_signature gpg
%_gpg_name ${GPG_FPR}
%_gpg_digest_algo sha256
%__gpg ${gpg_wrap}
EOF

  rpm --dbpath "$TMP_VERIFY/rpmdb" --initdb
  rpm --dbpath "$TMP_VERIFY/rpmdb" --import "$pub"

  local f
  for f in "${files[@]}"; do
    [ -f "$f" ] || die "RPM not found: $f"
    rpmsign --addsign "$f" >/dev/null
    local check
    check="$(rpm --dbpath "$TMP_VERIFY/rpmdb" --checksig "$f")"
    printf '%s\n' "$check" | grep -q "digests signatures OK" \
      || die "RPM signature verification failed for ${f}: ${check}"
    info "Signed & verified RPM: $(basename "$f")"
  done
}

write_by_hash() {
  local dir="$1" file="$2"
  local sum
  sum="$(sha256sum "${dir}/${file}" | awk '{print $1}')"
  mkdir -p "${dir}/by-hash/SHA256"
  cp -f "${dir}/${file}" "${dir}/by-hash/SHA256/${sum}"
}

cmd_build_apt() {
  local repo_dir="" key_file=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --repo-dir) repo_dir="$2"; shift 2 ;;
      --key)      key_file="$2"; shift 2 ;;
      *) die "Unknown build-apt option: $1" ;;
    esac
  done
  [ -d "$repo_dir/pool" ] && [ -n "$key_file" ] || die "build-apt requires --repo-dir <dir with pool/> and --key <file>"

  setup_gpg "$key_file"
  trap 'rm -rf "$GNUPGHOME"' EXIT

  local dist_dir="$repo_dir/dists/stable"
  rm -rf "$dist_dir"

  local arch
  for arch in amd64 arm64; do
    local bdir="$dist_dir/main/binary-${arch}"
    mkdir -p "$bdir"
    (cd "$repo_dir" && dpkg-scanpackages --multiversion --arch "$arch" pool) > "$bdir/Packages"
    gzip -n -9 -c "$bdir/Packages" > "$bdir/Packages.gz"
    cat > "$bdir/Release" <<EOF
Archive: stable
Component: main
Origin: VelaTerm
Label: VelaTerm
Architecture: ${arch}
EOF
    write_by_hash "$bdir" "Packages"
    write_by_hash "$bdir" "Packages.gz"
    write_by_hash "$bdir" "Release"
    local count
    count="$(grep -c '^Package: ' "$bdir/Packages" || true)"
    info "APT binary-${arch}: ${count} package entries"
  done

  apt-ftparchive \
    -o "APT::FTPArchive::Release::Origin=VelaTerm" \
    -o "APT::FTPArchive::Release::Label=VelaTerm" \
    -o "APT::FTPArchive::Release::Suite=stable" \
    -o "APT::FTPArchive::Release::Codename=stable" \
    -o "APT::FTPArchive::Release::Architectures=amd64 arm64" \
    -o "APT::FTPArchive::Release::Components=main" \
    -o "APT::FTPArchive::Release::Acquire-By-Hash=yes" \
    -o "APT::FTPArchive::Release::Description=VelaTerm official APT repository" \
    release "$dist_dir" > "$dist_dir/Release"

  local sign_args=()
  while IFS= read -r -d '' arg; do sign_args+=("$arg"); done < <(gpg_sign_args)
  gpg "${sign_args[@]}" -abs -o "$dist_dir/Release.gpg" "$dist_dir/Release"
  gpg "${sign_args[@]}" --clearsign -o "$dist_dir/InRelease" "$dist_dir/Release"

  gpg --batch --verify "$dist_dir/Release.gpg" "$dist_dir/Release" 2>/dev/null \
    || die "APT Release.gpg verification failed"
  gpg --batch --verify "$dist_dir/InRelease" 2>/dev/null \
    || die "APT InRelease verification failed"
  info "APT metadata signed and verified (Release, Release.gpg, InRelease)"
}

cmd_build_rpm() {
  local repo_dir="" key_file=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --repo-dir) repo_dir="$2"; shift 2 ;;
      --key)      key_file="$2"; shift 2 ;;
      *) die "Unknown build-rpm option: $1" ;;
    esac
  done
  [ -d "$repo_dir" ] && [ -n "$key_file" ] || die "build-rpm requires --repo-dir <dir> and --key <file>"

  setup_gpg "$key_file"
  trap 'rm -rf "$GNUPGHOME"' EXIT

  local sign_args=()
  while IFS= read -r -d '' arg; do sign_args+=("$arg"); done < <(gpg_sign_args)

  local arch
  for arch in x86_64 aarch64; do
    local adir="$repo_dir/$arch"
    mkdir -p "$adir/packages"
    rm -rf "$adir/repodata"
    # Use gzip compression for repodata so CentOS 7 yum through Fedora 42+ dnf can read it cleanly.
    createrepo_c --quiet --checksum sha256 --general-compress-type=gz "$adir"
    gpg "${sign_args[@]}" --detach-sign --armor -o "$adir/repodata/repomd.xml.asc" "$adir/repodata/repomd.xml"
    gpg --batch --verify "$adir/repodata/repomd.xml.asc" "$adir/repodata/repomd.xml" 2>/dev/null \
      || die "RPM repomd.xml.asc verification failed for ${arch}"
    local count
    count="$(find "$adir/packages" -maxdepth 1 -name '*.rpm' -type f | wc -l | tr -d ' ')"
    info "RPM ${arch}: ${count} package entries; repomd.xml.asc verified"
  done
}

SUBCMD="${1:-}"
shift || true
case "$SUBCMD" in
  init-gpg)      cmd_init_gpg "$@" ;;
  export-pubkey) cmd_export_pubkey "$@" ;;
  pack-server)   cmd_pack_server "$@" ;;
  sign-rpms)     cmd_sign_rpms "$@" ;;
  build-apt)     cmd_build_apt "$@" ;;
  build-rpm)     cmd_build_rpm "$@" ;;
  *) die "Usage: build-repos.sh <init-gpg|export-pubkey|pack-server|sign-rpms|build-apt|build-rpm> ..." ;;
esac
