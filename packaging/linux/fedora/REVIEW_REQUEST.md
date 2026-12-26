# Fedora / EPEL Package Review Submission Guide (`vela-server`)

## Prerequisites (Human Account Required)

1. Create a Fedora Account System (FAS) account at https://accounts.fedoraproject.org/
2. Sign in to Red Hat Bugzilla at https://bugzilla.redhat.com/
3. Upload the generated `.spec` and `.src.rpm` (built via `scripts/build-official-source-pkgs.sh fedora`) to a public HTTPS URL (e.g. `https://dl.velaterm.com/source-review/fedora/` or a Fedora Copr project).
4. Note on Rust vendoring in Fedora:
   - Fedora's default Rust guidelines prefer unbundled `rust-*-devel` packages via `rust2rpm`.
   - For applications with large crate graphs (or EPEL), Fedora allows bundled Rust dependencies when `Source1` is generated reproducibly (`cargo vendor`) and the `License:` tag lists the compound SPDX license expression of all vendored crates (generate via `cargo metadata` / `rust-packaging` / `cargo-license`).

## Bugzilla New Package Review Request Template

- Product: `Fedora`
- Component: `Package Review`
- Summary: `Review Request: vela-server - Headless server and CLI daemon for VelaTerm`

### Description

```text
Spec URL: https://dl.velaterm.com/source-review/fedora/vela-server.spec
SRPM URL: https://dl.velaterm.com/source-review/fedora/vela-server-0.3.11-1.fc41.src.rpm
Description:
VelaTerm Server (vela-server) is the headless server and CLI daemon for
VelaTerm remote terminal sessions, PTY multiplexing, and AI coding agents.

Fedora Account System Username: <your-fas-username>
```

## Optional Fast-Track: Fedora COPR

While waiting for an official Fedora sponsor/reviewer, you can publish the exact same `.src.rpm` to Fedora COPR (`https://copr.fedorainfracloud.org/`) with zero approval delay so Fedora/EPEL users can install via:

```bash
sudo dnf copr enable vlinx/velaterm
sudo dnf install vela-server
```
