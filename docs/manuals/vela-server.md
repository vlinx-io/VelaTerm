# VelaTerm Server (CLI & Headless)

Created: 2026-12-10 13:55

Updated: 2026-12-20 13:29

> `vela-server` is the standalone headless daemon and CLI for running VelaTerm terminal and AI coding agent sessions on remote Linux, macOS, Windows, and Docker hosts without a desktop environment.

## 1. When to use `vela-server`

VelaTerm supports two complementary ways to work with a remote machine:

- **Automatic SSH provisioning from the desktop app**: When you connect to `user@host` from the VelaTerm desktop app, VelaTerm uploads and manages a host server automatically under `~/.velaterm/data` (`%USERPROFILE%\.velaterm\data` on Windows). You do not need to install anything beforehand.
- **Standalone `vela-server` deployment**: Install `vela-server` directly when the host has no inbound SSH from your client (for example behind NAT or inside a container), when you want permanent access from mobile and browser clients through your VelaTerm account or an HTTPS pairing link, or when you manage the host through `systemd`, `launchd`, Windows Task Scheduler, Homebrew, or Docker.

By default, standalone `vela-server` stores its SQLite database, credentials, and rolling logs in an isolated directory (`~/.velaterm/server` on Linux and macOS, `%APPDATA%\VelaTerm\server` on Windows) so it never collides with a desktop installation or an SSH-managed `~/.velaterm/data` directory. Pass `--data-dir <DIR>` (or set `VELA_DATA_DIR`) to use a custom location, or point `--data-dir ~/.velaterm/data` when you explicitly want to share state with SSH sessions.

## 2. Installation

All official packages are signed with VelaTerm's release key and listed on the [Download page](/download#server).

### 2.1 npm (Linux, macOS, and Windows)

Install globally with npm (Node.js 18+) and start in one command:

```sh
npm install -g @velaterm/server && vela-server
```

For hosts in Mainland China, prefer the `dl.velaterm.cn` CDN mirror:

```sh
VELA_MIRROR=cn npm install -g @velaterm/server && vela-server
```

`@velaterm/server` downloads the signed native `vela-server` release archive for your OS and CPU from `dl.velaterm.com` (with automatic fallback to `dl.velaterm.cn`), verifies both the SHA-256 digest and the Ed25519 minisign signature using Node.js built-in crypto, and unpacks it locally. If install scripts are disabled (such as with `--ignore-scripts`, `pnpm` default script policy, or `npx`), the same verified download runs automatically on first launch. It installs only the `vela-server` command (never `vela`), so it coexists cleanly with desktop VelaTerm.

To upgrade or uninstall an npm-managed installation:

```sh
npm install -g @velaterm/server@latest && vela-server restart
```

```sh
vela-server uninstall          # Stops daemon and removes OS background service
npm uninstall -g @velaterm/server
```

### 2.2 Linux and macOS (one-line script)

The POSIX `sh` installer verifies the `.zip` archive's SHA-256 digest and minisign signature, unpacks `vela-server` into `~/.velaterm/bin` without requiring `root`, and adds the directory to your shell `PATH`:

```sh
curl -fsSL https://dl.velaterm.com/server/install.sh | sh
```

For hosts in Mainland China, switch to the `dl.velaterm.cn` download mirror and persist the `cn` update region:

```sh
curl -fsSL https://dl.velaterm.cn/server/install.sh | sh -s -- --mirror cn
```

Supported flags via `sh -s --`: `--version <v>`, `--dir <path>`, `--mirror <global or cn>`, and `--no-modify-path`.

### 2.3 Windows (PowerShell)

Run in PowerShell 5.1+ or PowerShell 7+ (no Administrator privileges required):

```powershell
irm https://dl.velaterm.com/server/install.ps1 | iex
```

To use the Mainland China download mirror on Windows:

```powershell
$env:VELA_MIRROR='cn'; irm https://dl.velaterm.cn/server/install.ps1 | iex
```

The script verifies the SHA-256 checksum, installs `vela-server.exe` into `%USERPROFILE%\.velaterm\bin`, and updates your user-level `PATH`.

### 2.4 Homebrew (macOS and Linuxbrew)

```sh
brew install vlinx-io/tap/vela-server
brew services start vela-server
```

The `vlinx-io/tap/vela-server` formula installs only `vela-server` and its shell completions (`bash`, `zsh`, and `fish`). It never installs a `vela` binary, so it coexists cleanly on the same Mac with `brew install --cask velaterm`.

### 2.5 Docker and persistent agent logins

Mount `/home/vela` as a named volume so the SQLite database, managed agent runtimes, SSH keys, and AI coding agent credentials and hooks — including **Claude Code (`~/.claude`)**, **Codex (`~/.codex`)**, and **Antigravity (`~/.gemini/config/hooks.json` and login state)** — survive container image upgrades:

```sh
docker run -d \
  --name vela-server \
  --restart unless-stopped \
  -v vela-home:/home/vela \
  -v "$(pwd)":/workspace \
  ghcr.io/vlinx-io/vela-server:latest

docker exec -it vela-server vela-server link
```

To expose direct browser HTTPS access from Docker as well, set `-e VELA_MODE=both -p 8799:8799` and supply `-e VELA_PASSWORD_FILE=/run/secrets/vela-password` (pointing to a `0600` file).

## 3. Quick start and serving modes

Run `vela-server` with no arguments for a single-step start:

```sh
vela-server
```

On first run, `vela-server` automatically enables local/LAN HTTPS access (`both` mode), starts the daemon in the background with zero prompts, and displays a one-click end-to-end encrypted `#pair=` URL so you can connect immediately (pass `vela-server --qr` to also display a terminal QR code). Run `vela-server` again anytime to view the pairing link, run `vela-server link` whenever you want remote/mobile relay access from anywhere, add an optional second-factor password with `vela-server password set`, or run `vela-server init` for a guided multi-step wizard.

| Mode | Inbound firewall ports | How clients connect | Typical scenario |
|------|------------------------|---------------------|------------------|
| `relay` | None (outbound WebSocket only) | Sign in to your VelaTerm account on desktop, mobile, or web | Home labs, NAT/CGNAT hosts, cloud VMs, and containers |
| `web` | TCP `8799` (configurable) | Open the `#pair=` HTTPS link or scan the QR code (plus password if configured) | Private LANs, VPN/Tailscale networks, or air-gapped teams |
| `both` | TCP `8799` for LAN plus outbound relay | Both account devices and browser `#pair=` links work simultaneously | Workstation or devbox accessed locally on LAN and remotely on mobile |

For details on browser pairing, certificate fingerprints, and mobile layout behavior, see [Remote Development & Management](/docs/remote-development).

To start browser HTTPS mode directly in the background:

```sh
vela-server password set
vela-server start --mode web --port 8799 --qr
vela-server pairing show --qr
```

## 4. Daemon lifecycle and background services

`vela-server` enforces single-instance safety per data directory via `<data_dir>/daemon.lock` and coordinates lifecycle commands over an authenticated `127.0.0.1` loopback control socket (`<data_dir>/daemon.json`, mode `0600`).

### 4.1 Standalone background daemon

```sh
vela-server start                 # Detach into background and wait until healthy
vela-server status                # Human-readable status (add --json for scripts)
vela-server logs -n 100 -f        # Tail <data_dir>/logs/daemon.log
vela-server reload                # Hot-reload config and device lists without dropping sessions
vela-server restart               # Gracefully restart daemon (delegates to OS service if active)
vela-server stop                  # Graceful shutdown
```

### 4.2 OS user-level service (`systemd`, `launchd`, Windows Task Scheduler)

Register `vela-server` with your operating system so it starts automatically at login or boot:

```sh
vela-server service install       # Install and start the user-level background service
vela-server service status        # Inspect service manager state
vela-server service logs -f       # Follow service logs (journalctl / LaunchAgent / daemon.log)
vela-server service uninstall     # Stop and remove the service definition
```

- **Linux (`systemd --user`)**: Writes `~/.config/systemd/user/vela-server.service`. To keep the service running after you log out of SSH, run `sudo loginctl enable-linger $USER`.
- **macOS (`launchd`)**: Writes `~/Library/LaunchAgents/io.vlinx.velaterm.server.plist` with `KeepAlive` enabled.
- **Windows (Task Scheduler)**: Registers a `VelaTermServer` logon task under the current user account without requiring elevation.

## 5. CLI command reference

Global options accepted by every command: `--data-dir <DIR>` (alias `--home`), `--region <global or cn>`, `--json`, `--quiet`, and `--verbose`.

| Command | Description |
|---------|-------------|
| `vela-server` | Start the background HTTPS server immediately (auto-generating a one-time access password on first run), print its pairing URL + QR code, and optionally link your VelaTerm account |
| `vela-server init` | Interactive wizard for mode, account link or web password, QR code, and service install |
| `vela-server start` / `stop` / `restart` | Start, stop, or restart the background daemon (`--mode`, `--port`, `--bind`, `--password-file`, `--qr`) |
| `vela-server run` | Run the server in the foreground for containers and service supervisors |
| `vela-server status` | Show daemon PID, uptime, OS service state, HTTPS URL, account relay state, and active session counts |
| `vela-server logs` | Print or follow (`-f`, `-n <lines>`) the rolling daemon log |
| `vela-server reload` | Reload SQLite settings and authorized device state without interrupting active PTY or agent turns |
| `vela-server service <action>` | Manage OS background service: `install`, `uninstall`, `start`, `stop`, `restart`, `status`, `logs` |
| `vela-server link` / `unlink` | Link (`--qr`, `--code`, `--code-stdin`, `--name`) or unlink this host from your VelaTerm account |
| `vela-server access <full or chat>` | Allow account devices full terminal and file access (`full`) or AI conversation access only (`chat`) |
| `vela-server devices` | List, `approve <id>`, or `revoke <id>` full-access account devices |
| `vela-server pairing <action>` | `show [--qr]`, `rotate`, `devices`, or `revoke <id>` for browser HTTPS remote access |
| `vela-server password set` | Prompt for (or read via `--stdin`) the browser remote-access password and save its Argon2id verifier |
| `vela-server config <action>` | `show`, `get <key>`, `set <key> <value>`, or `reset <key>` in SQLite `app_settings` |
| `vela-server doctor` | Verify SQLite integrity, disk space, ports, TLS keys, service state, and AI coding agent runtimes |
| `vela-server update [<version>]` | Check (`--check`) or install a signed `.zip` update and automatically restart the active daemon or service (npm-managed installs direct you to `npm install -g @velaterm/server@latest`) |
| `vela-server completions <shell>` | Emit completion scripts for `bash`, `zsh`, `fish`, or `powershell` |
| `vela-server uninstall` | Stop daemon, remove OS service, and delete binary — or keep package files intact when managed by npm (add `--purge` to delete `<data_dir>`) |

## 6. Configuration, regional mirrors, and AI agent diagnostics

### 6.1 Persistent configuration keys

`vela-server config` edits the same SQLite `app_settings` table used by the runtime — there is no separate config file to keep in sync:

| Key | Accepted values | Default | Purpose |
|-----|-----------------|---------|---------|
| `mode` | `relay`, `web`, `both` | `relay` | Default serving mode used by `start`, `run`, and OS services |
| `region` | `global`, `cn` | `global` | Mirror region (`dl.velaterm.com` vs `dl.velaterm.cn`) for binary and runtime downloads |
| `web.port` | `1024..65535` | `8799` | HTTPS listening port for `web` and `both` modes |
| `web.bind` | `all`, `loopback`, or IPv4 address | `all` | IPv4 bind address (`0.0.0.0`, `127.0.0.1`, or a specific local IPv4 interface) |
| `web.pairing_host` | Hostname, IPv4, or `auto` | `auto` | Preferred host placed in generated `#pair=` links (useful behind Tailscale or port forwarding) |
| `web.mirror` | `true`, `false` | `true` | Mirror open tabs and split layout across connected browser devices |
| `log.level` | `error`, `warn`, `info`, `debug` | `info` | Rolling daemon log verbosity |

> **Regional mirror scope**: Setting `--region cn` (or `vela-server config set region cn`) accelerates binary updates and managed runtime downloads via `dl.velaterm.cn`. Account linking and end-to-end encrypted relay tunnels always connect to `https://velaterm.com`.

### 6.2 `vela-server doctor` and AI coding agents

Run `vela-server doctor` (or `vela-server doctor --json`) after provisioning a host to audit environment readiness:

```sh
vela-server doctor
```

In addition to checking data-directory permissions, free disk space, SQLite `PRAGMA quick_check`, TLS certificates, and service registration, `doctor` inspects all 14 supported AI coding agents — including **Antigravity (`agy`, version check, and `~/.gemini/config/hooks.json` hook validity)**, **Claude Code**, **Codex**, **OpenCode**, **GitHub Copilot**, **Cursor**, **Pi**, **OMP**, **Cline**, **Kimi**, **Kiro**, **Grok**, **ZCode**, and **Crush**.
