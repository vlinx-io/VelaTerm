# @velaterm/server

Headless daemon and CLI (`vela-server`) for running VelaTerm terminal and AI coding agent sessions on Linux, macOS, and Windows hosts without a desktop environment.

## Install & Run

```sh
npm install -g @velaterm/server && vela-server
```

For hosts in Mainland China, use the China CDN mirror (`dl.velaterm.cn`):

```sh
VELA_MIRROR=cn npm install -g @velaterm/server && vela-server
```

On first run, `vela-server` starts the background HTTPS workspace server automatically with zero prompts and displays a one-click end-to-end encrypted pairing URL so you can connect immediately (pass `--qr` to also display a terminal QR code). Link your VelaTerm account anytime with `vela-server link` for remote/mobile relay access, add an optional second-factor password with `vela-server password set`, or run a full step-by-step setup wizard:

```sh
vela-server init
```

## How Installation Works

During `npm install -g @velaterm/server`, the installer downloads the signed native `vela-server` release archive for your OS and CPU from VelaTerm's CDN (`dl.velaterm.com` with automatic fallback to `dl.velaterm.cn`), verifies both the **SHA-256 checksum** and the **Ed25519 minisign signature** using Node.js built-in crypto, and unpacks the executable locally.

If install scripts are disabled (for example with `--ignore-scripts`, `pnpm` default script policy, or `npx`), the same verified download runs automatically on first launch.

## Common Commands

```sh
vela-server start                 # Start as a background daemon
vela-server status                # Check daemon, relay, and session status
vela-server logs -f               # Follow rolling daemon logs
vela-server service install       # Install as a systemd / launchd / Windows Task Scheduler service
vela-server pairing show --qr     # Show LAN HTTPS pairing link and terminal QR code
vela-server doctor                # Inspect environment and installed AI coding agents
```

## Upgrade & Uninstall

```sh
npm install -g @velaterm/server@latest && vela-server restart
```

```sh
vela-server uninstall             # Stops daemon and removes OS background service
npm uninstall -g @velaterm/server
```

## Supported Platforms

- macOS Apple Silicon (`darwin-aarch64`)
- macOS Intel (`darwin-x86_64`)
- Linux x64 (`linux-x86_64`, glibc 2.17+)
- Linux ARM64 (`linux-aarch64`, glibc 2.17+)
- Windows x64 and ARM64 (`windows-x86_64`)

## Documentation

- Full CLI & Deployment Manual: https://velaterm.com/docs/vela-server
- Downloads (Standalone scripts, Homebrew, Docker, Desktop): https://velaterm.com/download#server
