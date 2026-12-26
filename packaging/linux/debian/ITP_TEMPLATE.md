# Debian / Ubuntu Official Repository Submission Guide (`vela-server`)

## Prerequisites & Debian Policy Notes

1. **Debian ITP (Intent To Package)**:
   File an ITP bug against the `wnpp` pseudo-package via `reportbug wnpp` (or email `submit@bugs.debian.org`) before uploading to mentors.debian.net.
2. **Rust Unbundling Requirement for Debian `main`**:
   - The `debian/` packaging in `packaging/linux/debian/` builds offline from a vendored source tarball (validated with `dpkg-buildpackage` + `lintian`), which is directly usable for Ubuntu Launchpad PPAs and local Debian builds.
   - For acceptance into **Debian `main`** (which then syncs automatically into Ubuntu `universe`), Debian Rust Team policy requires unbundling Cargo crates and Build-Depending on Debian-packaged `librust-*-dev` libraries (using `debcargo` / Debian Salsa `rust-team/debcargo-conf`) and a Debian Developer (DD) sponsor via https://mentors.debian.net/.

## ITP Email Template (`submit@bugs.debian.org`)

```text
To: submit@bugs.debian.org
Subject: ITP: vela-server -- Headless server and CLI daemon for VelaTerm

Package: wnpp
Severity: wishlist
Owner: VLINX Software <release@velaterm.com>

* Package name    : vela-server
  Version         : 0.3.11
  Upstream Contact: VLINX Software <release@velaterm.com>
* URL             : https://velaterm.com/docs/vela-server
* License         : MIT
  Programming Lang: Rust
  Description     : Headless server and CLI daemon for VelaTerm

VelaTerm Server (vela-server) is the headless server and CLI daemon for
VelaTerm remote terminal sessions, PTY multiplexing, and AI coding agents.
```
