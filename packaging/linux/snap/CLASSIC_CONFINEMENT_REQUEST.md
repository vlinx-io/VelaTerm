# Canonical Snapcraft Forum Classic Confinement Request

Post to: https://forum.snapcraft.io/c/store-requests

- Title: `Classic confinement request for velaterm and vela-server`

## Request Body

Hello Snap Store team,

We are requesting `classic` confinement approval for two snaps published by VLINX Software (`https://velaterm.com`, MIT-licensed source at `https://github.com/vlinx-io/VelaTerm`):

1. **`velaterm`** — A desktop terminal multiplexer and developer workspace for managing parallel local/SSH terminal sessions, Git worktrees, and AI coding CLI agents.
2. **`vela-server`** — The headless CLI daemon counterpart for running and multiplexing host terminal sessions and coding agents on Linux servers.

### Why classic confinement is required

Both `velaterm` and `vela-server` fall squarely under the supported **"terminal emulators / terminal multiplexers / IDEs"** category for classic confinement (comparable to `code`, `ghostty`, `wezterm`, `alacritty`, `tmux`, and JetBrains IDEs):

- Users run arbitrary interactive login shells (`bash`, `zsh`, `fish`, etc.) and host-installed compilers, SDKs, package managers, `git`, `ssh`, `docker`, and AI coding CLIs (`claude`, `codex`, `gemini`, `opencode`, etc.) across arbitrary directories on the host filesystem.
- Strict confinement prevents spawned PTY shells from accessing host toolchains, user dotfiles, SSH agent sockets, and arbitrary workspace paths, breaking core terminal functionality.

### Repository & packaging links

- Homepage: https://velaterm.com
- Source repository (MIT): https://github.com/vlinx-io/VelaTerm
- Snapcraft manifests:
  - `packaging/linux/snap/velaterm/snapcraft.yaml`
  - `packaging/linux/snap/vela-server/snapcraft.yaml`

Thank you for reviewing this request!
