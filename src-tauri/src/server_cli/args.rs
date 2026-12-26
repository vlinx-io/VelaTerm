//! `clap` v4 command-line definition and shell completion generator for `vela-server`.

use clap::{Args, CommandFactory, Parser, Subcommand, ValueEnum};
use clap_complete::Shell;

/// Sentinel value distinguishing bare `--code` (interactive prompt) from `--code=` (rejected empty value).
pub const PROMPT_CODE_SENTINEL: &str = "__VELA_PROMPT_CODE__";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AuthCodeInput {
    Prompt,
    Value(String),
    Stdin,
}

/// VelaTerm headless server and daemon CLI.
#[derive(Debug, Parser)]
#[command(
    name = "vela-server",
    version = crate::VERSION,
    about = "VelaTerm headless server and daemon CLI",
    long_about = "Run `vela-server` with no arguments to start the background HTTPS workspace server immediately with a direct browser pairing link (pass `--qr` to also display a terminal QR code), with optional VelaTerm account relay."
)]
pub struct Cli {
    /// Server data directory (overrides VELA_DATA_DIR / VELA_HOME)
    #[arg(
        long = "data-dir",
        visible_alias = "home",
        global = true,
        value_name = "DIR"
    )]
    pub data_dir: Option<String>,

    /// Download and update mirror region (`global` or `cn`; account relay always uses velaterm.com)
    #[arg(long, global = true, env = "VELA_REGION", value_enum)]
    pub region: Option<RegionArg>,

    /// Output machine-readable JSON
    #[arg(long, global = true)]
    pub json: bool,

    /// Suppress non-essential informational messages
    #[arg(short, long, global = true)]
    pub quiet: bool,

    /// Print verbose diagnostic details
    #[arg(short, long, global = true)]
    pub verbose: bool,

    /// Device display name when linking this machine to a VelaTerm account
    #[arg(long, global = true, value_name = "NAME")]
    pub name: Option<String>,

    /// Link using a one-time authorization code (omit value to enter interactively)
    #[arg(
        long = "code",
        global = true,
        num_args = 0..=1,
        default_missing_value = PROMPT_CODE_SENTINEL,
        conflicts_with = "code_stdin",
        value_name = "CODE"
    )]
    pub code: Option<String>,

    /// Read a one-time authorization code from standard input
    #[arg(long = "code-stdin", global = true)]
    pub code_stdin: bool,

    /// Display a terminal QR code for the pairing link below the startup summary
    #[arg(long)]
    pub qr: bool,

    #[command(subcommand)]
    pub command: Option<Commands>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum RegionArg {
    Global,
    Cn,
}

impl RegionArg {
    pub fn into_region(self) -> crate::server_region::Region {
        match self {
            Self::Global => crate::server_region::Region::Global,
            Self::Cn => crate::server_region::Region::China,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum ModeArg {
    Relay,
    Web,
    Both,
}

impl ModeArg {
    pub fn into_mode(self) -> super::config::ServerMode {
        match self {
            Self::Relay => super::config::ServerMode::Relay,
            Self::Web => super::config::ServerMode::Web,
            Self::Both => super::config::ServerMode::Both,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum AccessModeArg {
    Full,
    Chat,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum CompletionShellArg {
    Bash,
    Zsh,
    Fish,
    #[value(alias = "pwsh")]
    Powershell,
}

impl CompletionShellArg {
    pub fn into_clap_shell(self) -> Shell {
        match self {
            Self::Bash => Shell::Bash,
            Self::Zsh => Shell::Zsh,
            Self::Fish => Shell::Fish,
            Self::Powershell => Shell::PowerShell,
        }
    }
}

#[derive(Debug, Subcommand)]
pub enum Commands {
    /// Interactive setup wizard (mode, account link or web password, QR code, and background service)
    Init,

    /// Manage the vela-server daemon lifecycle (start, run, stop, restart, status, logs, reload)
    Daemon {
        #[command(subcommand)]
        action: DaemonAction,
    },

    /// Start vela-server as a background daemon (shortcut for `daemon start`)
    Start(DaemonStartArgs),

    /// Run vela-server in the foreground for service managers and containers (shortcut for `daemon run`)
    Run(DaemonRunArgs),

    /// Stop the running background daemon gracefully (shortcut for `daemon stop`)
    Stop(DaemonStopArgs),

    /// Restart the vela-server daemon or active system service (shortcut for `daemon restart`)
    Restart(DaemonRestartArgs),

    /// Show daemon, service, web, account relay, and session status (shortcut for `daemon status`)
    Status,

    /// View or follow daemon log output (shortcut for `daemon logs`)
    Logs(DaemonLogsArgs),

    /// Hot-reload configuration and device access state without interrupting sessions (shortcut for `daemon reload`)
    Reload,

    /// Manage the OS user-level background service (systemd, LaunchAgent, or Windows Scheduled Task)
    Service {
        #[command(subcommand)]
        action: ServiceAction,
    },

    /// Install and start the user-level background service (alias for `service install`)
    #[command(name = "install-service")]
    InstallService,

    /// Link this machine to your VelaTerm account
    Link {
        /// Render a scannable UTF-8 QR code in the terminal for the device-link URL
        #[arg(long)]
        qr: bool,
    },

    /// Unlink this machine from your VelaTerm account
    Unlink,

    /// Control full terminal/file access vs AI conversation-only access for your account devices
    Access {
        #[arg(value_enum)]
        mode: AccessModeArg,
    },

    /// List, approve, or revoke full-access account devices
    Devices {
        #[command(subcommand)]
        action: Option<DevicesAction>,
    },

    /// Manage browser remote-access pairing links and paired browser devices
    Pairing {
        #[command(subcommand)]
        action: PairingAction,
    },

    /// Configure the browser remote-access password (stored only as an Argon2id verifier)
    Password {
        #[command(subcommand)]
        action: PasswordAction,
    },

    /// View or update persistent server settings in SQLite
    Config {
        #[command(subcommand)]
        action: ConfigAction,
    },

    /// Manage external VelaTerm plugins (list, install, link, enable, disable, uninstall)
    Plugin {
        #[command(subcommand)]
        action: PluginAction,
    },

    /// Run environment, network, database, and AI agent runtime diagnostics
    Doctor,

    /// Check for or install a newer signed vela-server release
    Update {
        /// Specific release version to install (defaults to latest)
        version: Option<String>,

        /// Only check whether a newer version is available without downloading
        #[arg(long)]
        check: bool,
    },

    /// Generate shell completion scripts
    Completions {
        #[arg(value_enum)]
        shell: CompletionShellArg,
    },

    /// Stop the daemon, remove the background service, and delete the vela-server binary
    Uninstall {
        /// Also delete the server data directory, SQLite database, and credentials
        #[arg(long)]
        purge: bool,

        /// Skip interactive confirmation prompts
        #[arg(short = 'y', long)]
        yes: bool,
    },
}

#[derive(Debug, Subcommand)]
pub enum PluginAction {
    /// List installed and linked plugins
    List,

    /// Install a plugin from a local `.vlxplugin`/`.zip` archive path or HTTP(S) URL
    Install {
        /// Local archive file path or `https://` / `http://` download URL
        source: String,
    },

    /// Link a local plugin development directory containing `manifest.json`
    Link {
        /// Directory path on this machine
        path: String,
    },

    /// Enable an installed plugin
    Enable {
        /// Plugin identifier
        id: String,
    },

    /// Disable an installed plugin
    Disable {
        /// Plugin identifier
        id: String,
    },

    /// Uninstall a plugin
    Uninstall {
        /// Plugin identifier
        id: String,

        /// Also delete the plugin's persistent data directory
        #[arg(long = "remove-data")]
        remove_data: bool,
    },
}

#[derive(Debug, Subcommand)]
pub enum DaemonAction {
    /// Start vela-server in the background and wait until healthy
    Start(DaemonStartArgs),
    /// Run vela-server in the foreground (never prompts)
    Run(DaemonRunArgs),
    /// Stop the running vela-server daemon gracefully
    Stop(DaemonStopArgs),
    /// Restart the running vela-server daemon or system service
    Restart(DaemonRestartArgs),
    /// Show daemon, service, web, account relay, and session status
    Status,
    /// View or follow `<data_dir>/logs/daemon.log`
    Logs(DaemonLogsArgs),
    /// Reload configuration and device access lists without dropping sessions
    Reload,
}

#[derive(Debug, Clone, Default, Args)]
pub struct DaemonStartArgs {
    /// Override serving mode for this run (`relay`, `web`, or `both`)
    #[arg(long, value_enum)]
    pub mode: Option<ModeArg>,

    /// Override HTTPS Web listening port for this run (default: 8799)
    #[arg(long)]
    pub port: Option<u16>,

    /// Override Web bind address for this run (`all`, `loopback`, or a local IPv4 address)
    #[arg(long)]
    pub bind: Option<String>,

    /// Read Web access password from a `0600` file for this run
    #[arg(long = "password-file", value_name = "PATH")]
    pub password_file: Option<String>,

    /// Print the full `#pair=` pairing link even when stdout is not a terminal
    #[arg(long = "print-pairing")]
    pub print_pairing: bool,

    /// Render the browser pairing link as a terminal UTF-8 QR code
    #[arg(long)]
    pub qr: bool,
}

#[derive(Debug, Clone, Default, Args)]
pub struct DaemonRunArgs {
    /// Override serving mode for this run (`relay`, `web`, or `both`)
    #[arg(long, value_enum)]
    pub mode: Option<ModeArg>,

    /// Override HTTPS Web listening port for this run (default: 8799)
    #[arg(long)]
    pub port: Option<u16>,

    /// Override Web bind address for this run (`all`, `loopback`, or a local IPv4 address)
    #[arg(long)]
    pub bind: Option<String>,

    /// Read Web access password from a `0600` file for this run
    #[arg(long = "password-file", value_name = "PATH")]
    pub password_file: Option<String>,

    /// Print the full `#pair=` pairing link even when stdout is not a terminal
    #[arg(long = "print-pairing")]
    pub print_pairing: bool,

    /// Render the browser pairing link as a terminal UTF-8 QR code
    #[arg(long)]
    pub qr: bool,
}

#[derive(Debug, Clone, Args)]
pub struct DaemonStopArgs {
    /// Forcefully terminate the daemon if graceful shutdown times out
    #[arg(long)]
    pub force: bool,

    /// Graceful shutdown wait timeout in seconds
    #[arg(long, default_value_t = 15)]
    pub timeout: u64,
}

#[derive(Debug, Clone, Default, Args)]
pub struct DaemonRestartArgs {
    /// Confirm restart without prompting even inside an active VelaTerm session
    #[arg(short = 'y', long)]
    pub yes: bool,

    /// Forcefully terminate the old process if graceful shutdown times out
    #[arg(long)]
    pub force: bool,

    /// Override serving mode for the restarted daemon
    #[arg(long, value_enum)]
    pub mode: Option<ModeArg>,

    /// Override HTTPS Web listening port for the restarted daemon
    #[arg(long)]
    pub port: Option<u16>,

    /// Override Web bind address for the restarted daemon
    #[arg(long)]
    pub bind: Option<String>,

    /// Read Web access password from a `0600` file for the restarted daemon
    #[arg(long = "password-file", value_name = "PATH")]
    pub password_file: Option<String>,

    /// Print the full `#pair=` pairing link even when stdout is not a terminal
    #[arg(long = "print-pairing")]
    pub print_pairing: bool,

    /// Render the browser pairing link as a terminal UTF-8 QR code
    #[arg(long)]
    pub qr: bool,
}

#[derive(Debug, Clone, Args)]
pub struct DaemonLogsArgs {
    /// Number of trailing log lines to print
    #[arg(short = 'n', long, default_value_t = 100)]
    pub lines: usize,

    /// Follow newly appended log lines in real time
    #[arg(short = 'f', long)]
    pub follow: bool,
}

#[derive(Debug, Subcommand)]
pub enum ServiceAction {
    /// Install the user-level service and start it immediately
    Install,
    /// Stop and remove the user-level service
    Uninstall,
    /// Start an installed service
    Start,
    /// Stop a running service
    Stop,
    /// Restart an installed service
    Restart,
    /// Show service installation and active state
    Status,
}

#[derive(Debug, Subcommand)]
pub enum DevicesAction {
    /// List approved and pending full-access devices
    Ls,
    /// Approve a pending device by fingerprint
    Approve { id: String },
    /// Revoke an approved device by fingerprint
    Revoke { id: String },
}

#[derive(Debug, Subcommand)]
pub enum PairingAction {
    /// Display the current browser pairing link
    Show {
        /// Specific advertised host or IPv4 interface to embed in the URL
        #[arg(long)]
        address: Option<String>,

        /// Render a terminal UTF-8 QR code
        #[arg(long)]
        qr: bool,
    },
    /// Rotate the pairing token, invalidating old links and clearing paired browser devices
    Rotate {
        /// Specific advertised host or IPv4 interface to embed in the new URL
        #[arg(long)]
        address: Option<String>,

        /// Render a terminal UTF-8 QR code
        #[arg(long)]
        qr: bool,
    },
    /// List paired browser devices
    Devices,
    /// Revoke and block a paired browser device by ID
    Revoke { id: String },
}

#[derive(Debug, Subcommand)]
pub enum PasswordAction {
    /// Set or update the Web access password (persisted only as an Argon2id PHC verifier)
    Set {
        /// Read the password from standard input (first line)
        #[arg(long, conflicts_with = "password_file")]
        stdin: bool,

        /// Read the password from a `0600` file
        #[arg(long = "password-file", value_name = "PATH", conflicts_with = "stdin")]
        password_file: Option<String>,
    },
}

#[derive(Debug, Subcommand)]
pub enum ConfigAction {
    /// Display all server settings
    Show,
    /// Print the effective value of one setting key
    Get { key: String },
    /// Persist a setting key in SQLite `app_settings`
    Set { key: String, value: String },
    /// Reset a setting key back to its default value
    Reset { key: String },
}

impl Cli {
    /// Extract and validate `--code` / `--code-stdin` options.
    pub fn auth_code_input(&self) -> Result<Option<AuthCodeInput>, String> {
        if self.code_stdin {
            return Ok(Some(AuthCodeInput::Stdin));
        }
        match self.code.as_deref() {
            None => Ok(None),
            Some(PROMPT_CODE_SENTINEL) => Ok(Some(AuthCodeInput::Prompt)),
            Some(v) if v.trim().is_empty() => Err("--code requires a non-empty authorization code".into()),
            Some(v) => Ok(Some(AuthCodeInput::Value(v.to_string()))),
        }
    }
}

/// Write shell completions for `vela-server` to `writer`.
pub fn write_completions(shell: CompletionShellArg, writer: &mut dyn std::io::Write) {
    let mut cmd = Cli::command();
    clap_complete::generate(shell.into_clap_shell(), &mut cmd, "vela-server", writer);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse_argv(items: &[&str]) -> Result<Cli, clap::Error> {
        let iter = std::iter::once("vela-server").chain(items.iter().copied());
        Cli::try_parse_from(iter)
    }

    #[test]
    fn parses_legacy_and_phase1_commands_and_options() {
        let cli = parse_argv(&["devices", "approve", "ab12-cd34", "--data-dir", "/x"]).unwrap();
        assert_eq!(cli.data_dir.as_deref(), Some("/x"));
        assert!(matches!(
            cli.command,
            Some(Commands::Devices {
                action: Some(DevicesAction::Approve { ref id })
            }) if id == "ab12-cd34"
        ));

        let cli = parse_argv(&["--home", "/srv/vela", "status", "--json"]).unwrap();
        assert_eq!(cli.data_dir.as_deref(), Some("/srv/vela"));
        assert!(cli.json);
        assert!(matches!(cli.command, Some(Commands::Status)));

        let cli = parse_argv(&["--name", "build box", "link", "--qr"]).unwrap();
        assert_eq!(cli.name.as_deref(), Some("build box"));
        assert!(matches!(cli.command, Some(Commands::Link { qr: true })));

        let cli = parse_argv(&["install-service"]).unwrap();
        assert!(matches!(cli.command, Some(Commands::InstallService)));

        assert!(parse_argv(&["link", "--bogus"]).is_err());
        assert!(parse_argv(&["--data-dir"]).is_err());
    }

    #[test]
    fn parses_all_auth_code_forms_compatibly() {
        let cli = parse_argv(&["link", "--code"]).unwrap();
        assert_eq!(cli.auth_code_input().unwrap(), Some(AuthCodeInput::Prompt));

        let cli = parse_argv(&["link", "--code", "--name", "box"]).unwrap();
        assert_eq!(cli.name.as_deref(), Some("box"));
        assert_eq!(cli.auth_code_input().unwrap(), Some(AuthCodeInput::Prompt));

        let cli = parse_argv(&["link", "--code", "K7M9-P2Q4-R8T3"]).unwrap();
        assert_eq!(
            cli.auth_code_input().unwrap(),
            Some(AuthCodeInput::Value("K7M9-P2Q4-R8T3".into()))
        );

        let cli = parse_argv(&["link", "--code=K7M9-P2Q4-R8T3"]).unwrap();
        assert_eq!(
            cli.auth_code_input().unwrap(),
            Some(AuthCodeInput::Value("K7M9-P2Q4-R8T3".into()))
        );

        let cli = parse_argv(&["link", "--code-stdin"]).unwrap();
        assert_eq!(cli.auth_code_input().unwrap(), Some(AuthCodeInput::Stdin));

        let cli = parse_argv(&["--code", "K7M9-P2Q4-R8T3"]).unwrap();
        assert!(cli.command.is_none());
        assert_eq!(
            cli.auth_code_input().unwrap(),
            Some(AuthCodeInput::Value("K7M9-P2Q4-R8T3".into()))
        );

        let cli = parse_argv(&["--code-stdin", "--data-dir", "/tmp/d"]).unwrap();
        assert!(cli.command.is_none());
        assert_eq!(cli.auth_code_input().unwrap(), Some(AuthCodeInput::Stdin));
        assert_eq!(cli.data_dir.as_deref(), Some("/tmp/d"));

        // `--code` and `--code-stdin` together must fail.
        assert!(parse_argv(&["link", "--code", "ABCD", "--code-stdin"]).is_err());

        // `--code=` with an empty value must fail validation.
        let empty = parse_argv(&["link", "--code="]).unwrap();
        assert!(empty.auth_code_input().is_err());
    }

    #[test]
    fn parses_top_level_and_subcommand_qr_flags_without_conflict() {
        let bare = parse_argv(&[]).unwrap();
        assert!(!bare.qr);

        let with_qr = parse_argv(&["--qr"]).unwrap();
        assert!(with_qr.qr);
        assert!(with_qr.command.is_none());

        let start_qr = parse_argv(&["start", "--qr"]).unwrap();
        assert!(!start_qr.qr);
        assert!(matches!(start_qr.command, Some(Commands::Start(ref a)) if a.qr));

        let show_qr = parse_argv(&["pairing", "show", "--qr"]).unwrap();
        assert!(matches!(
            show_qr.command,
            Some(Commands::Pairing { action: PairingAction::Show { qr: true, .. } })
        ));
    }

    #[test]
    fn parses_plugin_subcommands() {
        let list = parse_argv(&["plugin", "list"]).unwrap();
        assert!(matches!(
            list.command,
            Some(Commands::Plugin { action: PluginAction::List })
        ));

        let install = parse_argv(&["plugin", "install", "/tmp/explorer.vlxplugin"]).unwrap();
        assert!(matches!(
            install.command,
            Some(Commands::Plugin { action: PluginAction::Install { ref source } })
                if source == "/tmp/explorer.vlxplugin"
        ));

        let enable = parse_argv(&["plugin", "enable", "explorer"]).unwrap();
        assert!(matches!(
            enable.command,
            Some(Commands::Plugin { action: PluginAction::Enable { ref id } }) if id == "explorer"
        ));

        let disable = parse_argv(&["plugin", "disable", "rebased"]).unwrap();
        assert!(matches!(
            disable.command,
            Some(Commands::Plugin { action: PluginAction::Disable { ref id } }) if id == "rebased"
        ));

        let uninstall = parse_argv(&["plugin", "uninstall", "explorer", "--remove-data"]).unwrap();
        assert!(matches!(
            uninstall.command,
            Some(Commands::Plugin { action: PluginAction::Uninstall { ref id, remove_data: true } })
                if id == "explorer"
        ));
    }

    #[test]
    fn generates_non_empty_completions_for_all_shells() {
        for shell in [
            CompletionShellArg::Bash,
            CompletionShellArg::Zsh,
            CompletionShellArg::Fish,
            CompletionShellArg::Powershell,
        ] {
            let mut buf = Vec::new();
            write_completions(shell, &mut buf);
            let text = String::from_utf8(buf).unwrap();
            assert!(text.contains("vela-server"));
        }
    }
}
