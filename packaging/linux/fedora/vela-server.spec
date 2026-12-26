%global forgeurl https://github.com/vlinx-io/VelaTerm

Name:           vela-server
Version:        0.3.11
Release:        1%{?dist}
Summary:        Headless server and CLI daemon for VelaTerm

# Project code is MIT; vendored crates use permissive/dual OSI licenses.
# Update the compound SPDX tag with `cargo-license` or `licensecheck` prior to final Fedora review.
License:        MIT
URL:            https://velaterm.com/docs/vela-server
Source0:        %{forgeurl}/archive/refs/tags/v%{version}/VelaTerm-%{version}.tar.gz
Source1:        vela-server-%{version}-vendor.tar.xz
Source2:        vela-server.service

ExclusiveArch:  x86_64 aarch64

BuildRequires:  cargo >= 1.80
BuildRequires:  rust >= 1.80
BuildRequires:  gcc
BuildRequires:  pkgconfig
BuildRequires:  systemd-rpm-macros

Requires:       ca-certificates

%description
VelaTerm Server (vela-server) is the headless server and CLI daemon for
VelaTerm remote terminal sessions, PTY multiplexing, and AI coding agents.

%prep
%autosetup -n VelaTerm-%{version} -a 1

if [ -d vendor ] && [ ! -d src-tauri/vendor ]; then
  mv vendor src-tauri/vendor
fi

mkdir -p src-tauri/.cargo
cat > src-tauri/.cargo/config.toml <<'EOF'
[source.crates-io]
replace-with = "vendored-sources"

[source.vendored-sources]
directory = "vendor"
EOF

# Ensure empty dist/ exists for offline headless builds when frontend bundle is not supplied.
mkdir -p dist

%build
export CARGO_HOME="$PWD/.cargo-home"
export RUSTFLAGS="-C opt-level=3 -C debuginfo=2"
cargo build \
  --release \
  --offline \
  --locked \
  --no-default-features \
  --manifest-path src-tauri/Cargo.toml

%install
install -D -m 0755 src-tauri/target/release/velaterm %{buildroot}%{_bindir}/vela-server
install -D -m 0644 %{SOURCE2} %{buildroot}%{_userunitdir}/vela-server.service

%{buildroot}%{_bindir}/vela-server completions bash \
  | install -D -m 0644 /dev/stdin %{buildroot}%{_datadir}/bash-completion/completions/vela-server
%{buildroot}%{_bindir}/vela-server completions zsh \
  | install -D -m 0644 /dev/stdin %{buildroot}%{_datadir}/zsh/site-functions/_vela-server
%{buildroot}%{_bindir}/vela-server completions fish \
  | install -D -m 0644 /dev/stdin %{buildroot}%{_datadir}/fish/vendor_completions.d/vela-server.fish

%check
export CARGO_HOME="$PWD/.cargo-home"
%{buildroot}%{_bindir}/vela-server --version

%files
%license LICENSE
%doc README.md
%{_bindir}/vela-server
%{_userunitdir}/vela-server.service
%{_datadir}/bash-completion/completions/vela-server
%{_datadir}/zsh/site-functions/_vela-server
%{_datadir}/fish/vendor_completions.d/vela-server.fish

%changelog
* Fri Dec 25 2026 VLINX Software <release@velaterm.com> - 0.3.11-1
- Initial Fedora/EPEL source package for vela-server 0.3.11
