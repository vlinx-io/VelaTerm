//! `vela-server` CLI entry point and Phase 1 command orchestration (`daemon`, `service`, `init`, `link`,
//! `unlink`, `access`, `devices`, `pairing`, `password`, `config`, `doctor`, `update`, `completions`,
//! `uninstall`, plus 1-step zero-argument startup).

pub mod args;
pub mod config;
pub mod daemon;
pub mod doctor;
pub mod output;
pub mod pairing;
pub mod plugin;
pub mod qr;
pub mod service;
pub mod update;

use std::collections::HashMap;
use std::io::{IsTerminal, Write};
use std::path::Path;
use std::time::{Duration, Instant};

use clap::Parser;
use serde_json::json;

use crate::command_core as core;
use crate::host::AppCtx;
use crate::server_region::{self, Region};
use crate::web::{full_access, public_relay, BindChoice};

use args::{
    AccessModeArg, AuthCodeInput, Cli, Commands, ConfigAction, DaemonAction, DaemonLogsArgs,
    DaemonRestartArgs, DaemonRunArgs, DaemonStartArgs, DaemonStopArgs, DevicesAction,
    PairingAction, PasswordAction, ServiceAction,
};
use config::ServerMode;
use daemon::{DaemonProbe, DaemonRunOverrides};
use output::{
    format_utc, print_json, prompt_hidden_password, prompt_line, prompt_yes_no, OutputMode,
};

/// How long a pending account device link stays valid on velaterm.com.
const LINK_TIMEOUT: Duration = Duration::from_secs(10 * 60);
const LINK_POLL: Duration = Duration::from_secs(2);

/// Execute the `vela-server` CLI (`args` is `std::env::args().collect()`, and `env_password` is any
/// `VELA_SERVE_PASSWORD` scrubbed from the process environment at startup before `login_env::hydrate`).
pub fn run(raw_args: &[String], env_password: Option<String>) -> bool {
    update::cleanup_old_exe();

    // Support legacy `vela-server help` spelling before clap subcommand parsing.
    if raw_args.len() == 2 && raw_args[1] == "help" {
        use clap::CommandFactory;
        let mut cmd = Cli::command();
        let mut out = std::io::stdout().lock();
        let _ = cmd.write_help(&mut out);
        let _ = writeln!(out);
        return true;
    }

    let cli = match Cli::try_parse_from(raw_args.iter()) {
        Ok(c) => c,
        Err(err) => {
            let code = err.exit_code();
            let rendered = err.render().to_string();
            if err.use_stderr() {
                let _ = write!(std::io::stderr().lock(), "{rendered}");
            } else {
                let _ = write!(std::io::stdout().lock(), "{rendered}");
            }
            std::process::exit(code);
        }
    };

    if let Err(e) = execute(cli, env_password) {
        eprintln!("vela-server: {e}");
        std::process::exit(1);
    }
    true
}

fn execute(cli: Cli, env_password: Option<String>) -> Result<(), String> {
    let auth_code = cli.auth_code_input()?;
    if (auth_code.is_some() || cli.name.is_some())
        && !matches!(
            cli.command,
            None | Some(Commands::Link { .. }) | Some(Commands::Init)
        )
    {
        return Err(
            "`--code`, `--code-stdin`, and `--name` can only be used with `vela-server`, `vela-server link`, or `vela-server init`."
                .into(),
        );
    }

    // `completions` needs neither a data directory nor SQLite initialization. Buffer in memory first
    // so early reader closure (`vela-server completions zsh | head`) exits cleanly instead of panicking
    // on BrokenPipe inside clap_complete.
    if let Some(Commands::Completions { shell }) = cli.command {
        let mut buf = Vec::new();
        args::write_completions(shell, &mut buf);
        let mut stdout = std::io::stdout().lock();
        if let Err(e) = stdout.write_all(&buf).and_then(|_| stdout.flush()) {
            if e.kind() != std::io::ErrorKind::BrokenPipe {
                return Err(format!("failed to write completion script: {e}"));
            }
        }
        return Ok(());
    }

    let out = OutputMode {
        json: cli.json,
        quiet: cli.quiet,
        verbose: cli.verbose,
    };
    let region_override = cli.region.map(|r| r.into_region());
    let explicit_dir = cli.data_dir.clone();
    let data_dir = config::resolve_server_data_dir(explicit_dir.as_deref())?;

    match cli.command {
        None => first_run(
            &data_dir,
            region_override,
            cli.name.as_deref(),
            auth_code.as_ref(),
            env_password,
            cli.qr,
            out,
        ),
        Some(Commands::Init) => run_init_wizard(
            &data_dir,
            explicit_dir.as_deref(),
            region_override,
            cli.name.as_deref(),
            out,
        ),
        Some(Commands::Start(a)) => {
            let ov = build_start_overrides(&a, region_override, env_password)?;
            daemon::start_background(&data_dir, ov, out)
        }
        Some(Commands::Run(a)) => {
            let ov = build_run_overrides(&a, region_override, env_password)?;
            daemon::run_foreground(&data_dir, ov)
        }
        Some(Commands::Stop(a)) => stop_cmd(&data_dir, &a, out),
        Some(Commands::Restart(a)) => {
            let ov = build_restart_overrides(&a, region_override, env_password)?;
            daemon::restart_daemon(&data_dir, a.yes, a.force, ov, out)
        }
        Some(Commands::Status) => daemon::status_daemon(&data_dir, region_override, out),
        Some(Commands::Logs(a)) => logs_cmd(&data_dir, &a),
        Some(Commands::Reload) => daemon::reload_daemon(&data_dir, out),
        Some(Commands::Daemon { action }) => match action {
            DaemonAction::Start(a) => {
                let ov = build_start_overrides(&a, region_override, env_password)?;
                daemon::start_background(&data_dir, ov, out)
            }
            DaemonAction::Run(a) => {
                let ov = build_run_overrides(&a, region_override, env_password)?;
                daemon::run_foreground(&data_dir, ov)
            }
            DaemonAction::Stop(a) => stop_cmd(&data_dir, &a, out),
            DaemonAction::Restart(a) => {
                let ov = build_restart_overrides(&a, region_override, env_password)?;
                daemon::restart_daemon(&data_dir, a.yes, a.force, ov, out)
            }
            DaemonAction::Status => daemon::status_daemon(&data_dir, region_override, out),
            DaemonAction::Logs(a) => logs_cmd(&data_dir, &a),
            DaemonAction::Reload => daemon::reload_daemon(&data_dir, out),
        },
        Some(Commands::InstallService) => {
            service::install(&data_dir, explicit_dir.as_deref(), out)
        }
        Some(Commands::Service { action }) => match action {
            ServiceAction::Install => service::install(&data_dir, explicit_dir.as_deref(), out),
            ServiceAction::Uninstall => service::uninstall(&data_dir, out),
            ServiceAction::Start => service::start(&data_dir, out),
            ServiceAction::Stop => service::stop(&data_dir, out),
            ServiceAction::Restart => service::restart(&data_dir, out),
            ServiceAction::Status => service::status(&data_dir, out),
        },
        Some(Commands::Link { qr }) => {
            let ctx = config::open_headless_ctx(&data_dir, region_override)?;
            persist_region_if_unset(&ctx, region_override);
            if let Some(code_input) = auth_code.as_ref() {
                link_with_code(&ctx, cli.name.as_deref(), code_input, out)?;
            } else {
                link_interactive(&ctx, cli.name.as_deref(), qr, out)?;
            }
            drop(ctx);
            if daemon::try_reload_running(&data_dir).is_some_and(|r| r.is_ok()) {
                out.say("Reloaded running daemon; account relay tunnel is active.");
            } else {
                out.say(
                    "Start serving in the background with `vela-server start` or `vela-server service install`.",
                );
            }
            Ok(())
        }
        Some(Commands::Unlink) => {
            let ctx = config::open_headless_ctx(&data_dir, region_override)?;
            if public_relay::link_status(&ctx)?.is_none() {
                if out.json {
                    return print_json(&json!({ "ok": true, "wasLinked": false }));
                }
                out.say("This machine is not linked to an account.");
                return Ok(());
            }
            public_relay::unlink(&ctx)?;
            drop(ctx);
            let reloaded = daemon::try_reload_running(&data_dir).is_some_and(|r| r.is_ok());
            if out.json {
                return print_json(&json!({
                    "ok": true,
                    "wasLinked": true,
                    "reloaded": reloaded,
                }));
            }
            if reloaded {
                out.say("Signed out and disconnected the running daemon from the account relay.");
            } else {
                out.say("Signed out from your VelaTerm account.");
            }
            Ok(())
        }
        Some(Commands::Access { mode }) => access_cmd(&data_dir, mode, out),
        Some(Commands::Devices { action }) => devices_cmd(&data_dir, action, out),
        Some(Commands::Pairing { action }) => match action {
            PairingAction::Show { address, qr } => {
                pairing::show(&data_dir, region_override, address.as_deref(), qr, out)
            }
            PairingAction::Rotate { address, qr } => {
                pairing::rotate(&data_dir, region_override, address.as_deref(), qr, out)
            }
            PairingAction::Devices => pairing::devices(&data_dir, out),
            PairingAction::Revoke { id } => pairing::revoke(&data_dir, &id, out),
        },
        Some(Commands::Password { action }) => match action {
            PasswordAction::Set {
                stdin,
                password_file,
            } => password_set_cmd(
                &data_dir,
                region_override,
                stdin,
                password_file.as_deref(),
                out,
            ),
        },
        Some(Commands::Config { action }) => match action {
            ConfigAction::Show => config::show(&data_dir, region_override, out),
            ConfigAction::Get { key } => config::get(&data_dir, region_override, &key, out),
            ConfigAction::Set { key, value } => {
                config::set(&data_dir, region_override, &key, &value, out)
            }
            ConfigAction::Reset { key } => config::reset(&data_dir, region_override, &key, out),
        },
        Some(Commands::Plugin { action }) => plugin::run(&data_dir, region_override, action, out),
        Some(Commands::Doctor) => doctor::run(&data_dir, region_override, out),
        Some(Commands::Update { version, check }) => {
            update::run(&data_dir, region_override, version.as_deref(), check, out)
        }
        Some(Commands::Uninstall { purge, yes }) => uninstall_cmd(&data_dir, purge, yes, out),
        Some(Commands::Completions { .. }) => unreachable!("handled above"),
    }
}

fn build_start_overrides(
    a: &DaemonStartArgs,
    region_override: Option<Region>,
    env_password: Option<String>,
) -> Result<DaemonRunOverrides, String> {
    let bind = parse_optional_bind(a.bind.as_deref())?;
    Ok(DaemonRunOverrides {
        mode: a.mode.map(|m| m.into_mode()),
        port: a.port,
        bind,
        password_file: a.password_file.clone(),
        env_password,
        generated_password: None,
        print_pairing: a.print_pairing,
        qr: a.qr,
        region_override,
    })
}

fn build_run_overrides(
    a: &DaemonRunArgs,
    region_override: Option<Region>,
    env_password: Option<String>,
) -> Result<DaemonRunOverrides, String> {
    let bind = parse_optional_bind(a.bind.as_deref())?;
    Ok(DaemonRunOverrides {
        mode: a.mode.map(|m| m.into_mode()),
        port: a.port,
        bind,
        password_file: a.password_file.clone(),
        env_password,
        generated_password: None,
        print_pairing: a.print_pairing,
        qr: a.qr,
        region_override,
    })
}

fn build_restart_overrides(
    a: &DaemonRestartArgs,
    region_override: Option<Region>,
    env_password: Option<String>,
) -> Result<DaemonRunOverrides, String> {
    let bind = parse_optional_bind(a.bind.as_deref())?;
    Ok(DaemonRunOverrides {
        mode: a.mode.map(|m| m.into_mode()),
        port: a.port,
        bind,
        password_file: a.password_file.clone(),
        env_password,
        generated_password: None,
        print_pairing: a.print_pairing,
        qr: a.qr,
        region_override,
    })
}

fn parse_optional_bind(raw: Option<&str>) -> Result<Option<BindChoice>, String> {
    let Some(v) = raw else { return Ok(None) };
    if v.trim().is_empty() {
        return Err("--bind requires a value".into());
    }
    BindChoice::parse(v)
        .map(Some)
        .map_err(|_| format!("invalid --bind value `{v}`: use `all`, `loopback`, or a local IPv4 address"))
}

fn stop_cmd(data_dir: &Path, a: &DaemonStopArgs, out: OutputMode) -> Result<(), String> {
    let secs = a.timeout.max(1);
    daemon::stop_daemon(data_dir, a.force, Duration::from_secs(secs), out)
}

fn logs_cmd(data_dir: &Path, a: &DaemonLogsArgs) -> Result<(), String> {
    daemon::logs_daemon(data_dir, a.lines, a.follow)
}

fn persist_region_if_unset(ctx: &AppCtx, region_override: Option<Region>) {
    let Some(region) = region_override else { return };
    if let Ok(settings) = core::get_app_settings(ctx) {
        if !settings.contains_key(server_region::SETTING_KEY) {
            let val = match region {
                Region::Global => "global",
                Region::China => "cn",
            };
            let _ = core::set_app_settings(
                ctx,
                HashMap::from([(server_region::SETTING_KEY.to_string(), val.to_string())]),
            );
        }
    }
}

fn linked(app: &AppCtx) -> Result<bool, String> {
    Ok(public_relay::link_status(app)?.is_some_and(|status| status["linked"] == true))
}

/// Ensure first-run defaults are persisted in SQLite before starting the background server.
/// On an unconfigured host, enables `both` (passwordless E2EE HTTPS pairing + optional account relay)
/// without prompting or requiring a password up front.
pub(crate) fn ensure_first_run_ready(ctx: &AppCtx) -> Result<ServerMode, String> {
    let settings = core::get_app_settings(ctx)?;
    let mode = if settings.contains_key(core::SERVER_MODE_KEY) {
        config::effective_mode(ctx, &settings)
    } else {
        core::set_app_settings(
            ctx,
            HashMap::from([(core::SERVER_MODE_KEY.to_string(), ServerMode::Both.as_str().to_string())]),
        )?;
        ServerMode::Both
    };
    Ok(mode)
}

/// Render the minimal Paseo-style card for zero-argument `vela-server`: status line, direct browser
/// URL, one-line hints, and an optional compact QR code below when `--qr` is requested (leaving full
/// ops telemetry to `vela-server status`).
fn render_paseo_card(data_dir: &Path, show_qr: bool, out: OutputMode) -> Result<(), String> {
    let DaemonProbe::Running { descriptor, health } = daemon::probe_daemon(data_dir) else {
        return Err("vela-server daemon is not running".into());
    };
    let pairing_url = daemon::fetch_live_pairing_url(data_dir);
    let relay_linked = health["relay"]["linked"] == true;
    let mode_str = health["mode"].as_str().unwrap_or(&descriptor.mode);

    if out.json {
        let mut payload = json!({
            "running": true,
            "pid": descriptor.pid,
            "version": descriptor.version,
            "mode": mode_str,
            "relayLinked": relay_linked,
        });
        if std::io::stdout().is_terminal() {
            if let Some(ref url) = pairing_url {
                payload["pairingUrl"] = json!(url);
            }
        }
        return print_json(&payload);
    }
    if out.quiet {
        return Ok(());
    }

    println!("VelaTerm Server {} is running", descriptor.version);
    println!();
    if let Some(ref url) = pairing_url {
        println!("  Open:    {url}");
    }
    if relay_linked {
        println!("  Remote:  linked (open in VelaTerm: Connect -> Remote)");
    } else {
        println!("  Remote:  vela-server link  (optional, for access outside LAN)");
    }
    println!("  Manage:  vela-server --qr · vela-server status · vela-server stop");
    if show_qr {
        if let Some(ref url) = pairing_url {
            if let Ok(art) = qr::render_utf8(url) {
                println!("\n{art}");
            }
        }
    }
    Ok(())
}

/// Zero-subcommand `vela-server`: Paseo-style one-command startup.
/// - Starts the background daemon silently if stopped (zero questions, passwordless E2EE pairing by default).
/// - Prints the direct browser link + 2-line hints (and an optional compact QR code with `--qr`), returning immediately.
/// - Explicit `--code` / `--code-stdin` preserves non-interactive relay link & foreground run for automation.
fn first_run(
    data_dir: &Path,
    region_override: Option<Region>,
    name: Option<&str>,
    auth_code: Option<&AuthCodeInput>,
    env_password: Option<String>,
    show_qr: bool,
    out: OutputMode,
) -> Result<(), String> {
    let is_tty = std::io::stdin().is_terminal() && std::io::stdout().is_terminal();

    if matches!(daemon::probe_daemon(data_dir), DaemonProbe::Running { .. }) {
        if let Some(code_input) = auth_code {
            let ctx = config::open_headless_ctx(data_dir, region_override)?;
            persist_region_if_unset(&ctx, region_override);
            if !linked(&ctx)? {
                link_with_code(&ctx, name, code_input, out)?;
                drop(ctx);
                let _ = daemon::try_reload_running(data_dir);
            }
        }
        return render_paseo_card(data_dir, show_qr, out);
    }

    // Preserve zero-interaction `--code` / `--code-stdin` link + foreground flow for automation scripts.
    if let Some(code_input) = auth_code {
        let ctx = config::open_headless_ctx(data_dir, region_override)?;
        persist_region_if_unset(&ctx, region_override);
        let settings = core::get_app_settings(&ctx)?;
        let mode = config::effective_mode(&ctx, &settings);
        if mode.includes_relay() && !linked(&ctx)? {
            link_with_code(&ctx, name, code_input, out)?;
        }
        if mode.includes_relay() && linked(&ctx)? {
            public_relay::ensure_workspace_share(&ctx)?;
        }
        drop(ctx);
        out.say("Tip: run `vela-server service install` (or `vela-server start`) to keep vela-server running in the background.");
        return daemon::run_foreground(
            data_dir,
            DaemonRunOverrides {
                env_password,
                region_override,
                ..DaemonRunOverrides::default()
            },
        );
    }

    let ctx = config::open_headless_ctx(data_dir, region_override)?;
    persist_region_if_unset(&ctx, region_override);
    let mode = ensure_first_run_ready(&ctx)?;
    let mut is_linked = linked(&ctx)?;

    // If the user explicitly configured relay-only mode, complete account linking before starting.
    if mode == ServerMode::Relay && !is_linked {
        if !is_tty {
            return Err(
                "this machine is not linked yet. Run `vela-server link` in a terminal first, or pass `--code-stdin`."
                    .into(),
            );
        }
        link_interactive(&ctx, name, true, out)?;
        is_linked = linked(&ctx)?;
    }
    if mode.includes_relay() && is_linked {
        public_relay::ensure_workspace_share(&ctx)?;
    }
    drop(ctx);

    let quiet_start = OutputMode {
        json: false,
        quiet: true,
        verbose: out.verbose,
    };
    daemon::start_background(
        data_dir,
        DaemonRunOverrides {
            mode: Some(mode),
            env_password,
            region_override,
            ..DaemonRunOverrides::default()
        },
        quiet_start,
    )?;

    render_paseo_card(data_dir, show_qr, out)
}

/// Interactive multi-step setup wizard (`vela-server init`).
fn run_init_wizard(
    data_dir: &Path,
    explicit_dir: Option<&str>,
    region_override: Option<Region>,
    name: Option<&str>,
    out: OutputMode,
) -> Result<(), String> {
    if !std::io::stdin().is_terminal() || !std::io::stdout().is_terminal() {
        return Err("`vela-server init` requires an interactive terminal.".into());
    }

    println!("VelaTerm Server Setup Wizard");
    println!("Data directory: {}", data_dir.display());
    println!();
    println!("Choose how you want to connect to this machine:");
    println!("  1) relay — Connect from VelaTerm anywhere via your VelaTerm account (no inbound port needed)");
    println!("  2) web   — Direct browser / LAN HTTPS access with an access password and E2EE pairing link");
    println!("  3) both  — Enable both Account Relay and LAN Web HTTPS");
    let choice = prompt_line("Select mode (1/2/3)", Some("1"))?;
    let chosen_mode = match choice.as_str() {
        "1" | "relay" => ServerMode::Relay,
        "2" | "web" => ServerMode::Web,
        "3" | "both" => ServerMode::Both,
        other => return Err(format!("invalid selection `{other}`: enter 1, 2, or 3")),
    };

    let quiet = OutputMode {
        json: false,
        quiet: true,
        verbose: out.verbose,
    };
    config::set(data_dir, region_override, "mode", chosen_mode.as_str(), quiet)?;

    if chosen_mode.includes_relay() {
        let ctx = config::open_headless_ctx(data_dir, region_override)?;
        persist_region_if_unset(&ctx, region_override);
        if linked(&ctx)? {
            println!("Account relay: already linked.");
        } else {
            println!();
            println!("Account linking method:");
            println!("  1) Device link URL (open in browser / scan QR code)");
            println!("  2) One-time authorization code");
            let method = prompt_line("Select method (1/2)", Some("1"))?;
            match method.as_str() {
                "2" | "code" => {
                    link_with_code(&ctx, name, &AuthCodeInput::Prompt, out)?;
                }
                _ => {
                    let show_qr = prompt_yes_no("Display a terminal QR code for the link?", true)?;
                    link_interactive(&ctx, name, show_qr, out)?;
                }
            }
        }
        drop(ctx);
    }

    let mut show_web_qr = false;
    if chosen_mode.includes_web() {
        println!();
        let port_str = prompt_line("HTTPS Web port", Some("8799"))?;
        config::set(data_dir, region_override, "web.port", &port_str, quiet)?;
        password_set_cmd(data_dir, region_override, false, None, out)?;
        show_web_qr = prompt_yes_no("Display a terminal QR code for browser pairing?", true)?;
    }

    println!();
    if prompt_yes_no(
        "Install and start vela-server as a background login service?",
        true,
    )? {
        service::install(data_dir, explicit_dir, out)?;
        if chosen_mode.includes_web() {
            println!();
            pairing::show(data_dir, region_override, None, show_web_qr, out)?;
        }
    } else if prompt_yes_no("Start vela-server in the background right now?", true)? {
        daemon::start_background(
            data_dir,
            DaemonRunOverrides {
                qr: show_web_qr,
                region_override,
                ..DaemonRunOverrides::default()
            },
            out,
        )?;
    } else if chosen_mode.includes_web() {
        println!();
        pairing::show(data_dir, region_override, None, show_web_qr, out)?;
    }

    Ok(())
}

fn default_name() -> String {
    let host = sysinfo::System::host_name().unwrap_or_else(|| "VelaTerm".into());
    match environment_tag() {
        Some(kind) => format!("{host} ({kind})"),
        None => host,
    }
}

fn environment_tag() -> Option<&'static str> {
    let read = |path: &str| std::fs::read_to_string(path).unwrap_or_default().to_lowercase();
    if std::env::var_os("WSL_DISTRO_NAME").is_some()
        || read("/proc/sys/kernel/osrelease").contains("microsoft")
    {
        return Some("WSL");
    }
    let cgroup = read("/proc/1/cgroup");
    if Path::new("/.dockerenv").exists()
        || cgroup.contains("docker")
        || cgroup.contains("containerd")
    {
        return Some("Docker");
    }
    None
}

fn link_interactive(
    app: &AppCtx,
    name: Option<&str>,
    show_qr: bool,
    out: OutputMode,
) -> Result<(), String> {
    if linked(app)? {
        if out.json {
            return print_json(&json!({ "linked": true, "alreadyLinked": true }));
        }
        out.say("This machine is already linked to your account.");
        return Ok(());
    }
    if public_relay::link_status(app)?.is_some() {
        public_relay::unlink(app)?;
    }
    let device_name: String = name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(default_name)
        .chars()
        .take(120)
        .collect();
    let (url, _) = public_relay::begin_link(app, Some(&device_name))?;
    println!();
    println!("Link this machine to your VelaTerm account:");
    println!();
    println!("  {url}");
    if show_qr {
        if let Ok(art) = qr::render_utf8(&url) {
            println!("\n{art}");
        }
    } else {
        println!();
    }
    println!(
        "Open the link on any device, sign in and confirm \"{device_name}\". Waiting for confirmation…"
    );
    println!("Tip: you can also sign in with a one-time code using `vela-server link --code`.");
    let deadline = Instant::now() + LINK_TIMEOUT;
    loop {
        std::thread::sleep(LINK_POLL);
        if let Ok(true) = public_relay::finish_link(app) {
            break;
        }
        if Instant::now() >= deadline {
            return Err(
                "the link was not confirmed within 10 minutes. Run `vela-server link` to try again."
                    .into(),
            );
        }
    }
    public_relay::ensure_workspace_share(app)?;
    let status = public_relay::link_status(app)?;
    let account = status
        .as_ref()
        .and_then(|s| s["account"]["displayName"].as_str().map(str::to_string))
        .unwrap_or_else(|| "your account".into());
    if out.json {
        return print_json(&json!({
            "linked": true,
            "account": account,
            "deviceName": device_name,
        }));
    }
    out.say(&format!(
        "Linked to {account} as \"{device_name}\". Open it from VelaTerm on another computer: Connect -> Remote."
    ));
    Ok(())
}

fn read_auth_code(input: &AuthCodeInput) -> Result<String, String> {
    match input {
        AuthCodeInput::Value(code) => Ok(code.clone()),
        AuthCodeInput::Stdin => {
            let mut line = String::new();
            std::io::stdin()
                .read_line(&mut line)
                .map_err(|_| "cannot read authorization code from stdin.".to_string())?;
            let trimmed = line.trim();
            if trimmed.is_empty() {
                return Err("no authorization code provided on stdin.".into());
            }
            Ok(trimmed.to_string())
        }
        AuthCodeInput::Prompt => {
            if !std::io::stdin().is_terminal() {
                return Err(
                    "cannot prompt for authorization code without a terminal; pass `--code-stdin` or `--code <code>`."
                        .into(),
                );
            }
            print!("Enter authorization code: ");
            std::io::stdout()
                .flush()
                .map_err(|_| "cannot write prompt to terminal.".to_string())?;
            let mut line = String::new();
            std::io::stdin()
                .read_line(&mut line)
                .map_err(|_| "cannot read authorization code from terminal.".to_string())?;
            let trimmed = line.trim();
            if trimmed.is_empty() {
                return Err("authorization code cannot be empty.".into());
            }
            Ok(trimmed.to_string())
        }
    }
}

pub(crate) fn format_auth_code_error(code: String) -> String {
    match code.as_str() {
        "account_auth_code_invalid" => {
            "invalid or expired authorization code. Check the code or generate a new one.".into()
        }
        "account_auth_code_rate_limited" => {
            "too many attempts. Please wait a minute and try again.".into()
        }
        "account_auth_code_invalid_request" => {
            "invalid device registration request. Check the device name and try again.".into()
        }
        "account_already_linked" => "this machine is already linked to your account.".into(),
        "account_service_unavailable" => {
            "account service is temporarily unavailable. Please try again later.".into()
        }
        _ => "unable to complete authorization code sign-in. Please try again.".into(),
    }
}

fn link_with_code(
    app: &AppCtx,
    name: Option<&str>,
    input: &AuthCodeInput,
    out: OutputMode,
) -> Result<(), String> {
    if linked(app)? {
        if out.json {
            return print_json(&json!({ "linked": true, "alreadyLinked": true }));
        }
        out.say("This machine is already linked to your account.");
        return Ok(());
    }
    let raw_code = read_auth_code(input)?;
    let device_name: String = name
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(str::to_string)
        .unwrap_or_else(default_name)
        .chars()
        .take(120)
        .collect();
    let result = public_relay::redeem_auth_code(app, &raw_code, Some(&device_name))
        .map_err(format_auth_code_error)?;
    public_relay::ensure_workspace_share(app)?;
    let account = result["account"]["displayName"]
        .as_str()
        .map(str::to_string)
        .unwrap_or_else(|| "your account".into());
    if out.json {
        return print_json(&json!({
            "linked": true,
            "account": account,
            "deviceName": device_name,
            "deviceId": result["deviceId"],
        }));
    }
    out.say(&format!(
        "Linked to {account} as \"{device_name}\". Open it from VelaTerm on another computer: Connect -> Remote."
    ));
    Ok(())
}

fn access_cmd(data_dir: &Path, mode: AccessModeArg, out: OutputMode) -> Result<(), String> {
    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("cannot create data directory {}: {e}", data_dir.display()))?;
    match mode {
        AccessModeArg::Full => {
            full_access::set_enabled(data_dir, true)?;
            let approved = full_access::load(data_dir).devices.len();
            if out.json {
                return print_json(&json!({
                    "ok": true,
                    "fullAccess": true,
                    "approvedCount": approved,
                }));
            }
            out.say(
                "Full access is on: approved devices can use terminals and files on this machine.",
            );
            if approved == 0 {
                out.say(
                    "No device is approved yet. Open this machine from VelaTerm on your computer, then run `vela-server devices`.",
                );
            }
        }
        AccessModeArg::Chat => {
            full_access::set_enabled(data_dir, false)?;
            if out.json {
                return print_json(&json!({
                    "ok": true,
                    "fullAccess": false,
                }));
            }
            out.say(
                "Full access is off: devices can use AI conversations only. Open full sessions end within a minute.",
            );
        }
    }
    Ok(())
}

fn devices_cmd(
    data_dir: &Path,
    action: Option<DevicesAction>,
    out: OutputMode,
) -> Result<(), String> {
    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("cannot create data directory {}: {e}", data_dir.display()))?;
    match action.unwrap_or(DevicesAction::Ls) {
        DevicesAction::Ls => {
            let cfg = full_access::load(data_dir);
            let pending = full_access::pending(data_dir);
            if out.json {
                let fmt = |d: &full_access::DeviceKey| {
                    json!({
                        "fingerprint": full_access::fingerprint(&d.public_key),
                        "name": d.name,
                        "at": d.at,
                    })
                };
                return print_json(&json!({
                    "fullAccessEnabled": cfg.enabled,
                    "approved": cfg.devices.iter().map(fmt).collect::<Vec<_>>(),
                    "pending": pending.iter().map(fmt).collect::<Vec<_>>(),
                }));
            }
            println!(
                "Full access is {}.",
                if cfg.enabled {
                    "on"
                } else {
                    "off (turn it on with `vela-server access full`)"
                }
            );
            println!();
            println!("Approved devices:");
            if cfg.devices.is_empty() {
                println!("  none");
            }
            for d in &cfg.devices {
                println!(
                    "  {}  {}  approved {}",
                    full_access::fingerprint(&d.public_key).unwrap_or_default(),
                    d.name,
                    format_utc(d.at)
                );
            }
            println!();
            println!("Waiting for approval:");
            if pending.is_empty() {
                println!("  none");
            }
            for d in &pending {
                println!(
                    "  {}  {}  asked {}",
                    full_access::fingerprint(&d.public_key).unwrap_or_default(),
                    d.name,
                    format_utc(d.at)
                );
            }
            if let Some(d) = pending.last() {
                println!();
                println!(
                    "Approve with: vela-server devices approve {}",
                    full_access::fingerprint(&d.public_key).unwrap_or_default()
                );
            }
            Ok(())
        }
        DevicesAction::Approve { id } => {
            let device = full_access::approve(data_dir, &id)?;
            let enabled = full_access::load(data_dir).enabled;
            if out.json {
                return print_json(&json!({
                    "ok": true,
                    "name": device.name,
                    "fingerprint": full_access::fingerprint(&device.public_key),
                    "fullAccessEnabled": enabled,
                }));
            }
            out.say(&format!(
                "Approved \"{}\". It gets full access the next time it opens this machine.",
                device.name
            ));
            if !enabled {
                out.say("Full access is off. Turn it on with `vela-server access full`.");
            }
            Ok(())
        }
        DevicesAction::Revoke { id } => {
            let device = full_access::revoke(data_dir, &id)?;
            if out.json {
                return print_json(&json!({
                    "ok": true,
                    "name": device.name,
                    "fingerprint": full_access::fingerprint(&device.public_key),
                }));
            }
            out.say(&format!(
                "Removed \"{}\". Its open sessions end within a minute.",
                device.name
            ));
            Ok(())
        }
    }
}

fn password_set_cmd(
    data_dir: &Path,
    region_override: Option<Region>,
    from_stdin: bool,
    password_file: Option<&str>,
    out: OutputMode,
) -> Result<(), String> {
    let plain = if let Some(path) = password_file {
        crate::read_password_file_for_cli(path)?
    } else if from_stdin {
        let mut line = String::new();
        std::io::stdin()
            .read_line(&mut line)
            .map_err(|_| "cannot read password from stdin.".to_string())?;
        let trimmed = line.trim_end_matches(['\r', '\n']);
        if trimmed.trim().is_empty() {
            return Err("no password provided on stdin.".into());
        }
        trimmed.to_string()
    } else {
        let first = prompt_hidden_password("Enter new Web access password")?;
        let second = prompt_hidden_password("Confirm Web access password")?;
        if first != second {
            return Err("passwords did not match; nothing was changed.".into());
        }
        first
    };

    let phc = crate::web::hash_password(&plain)?;
    drop(plain);

    let ctx = config::open_headless_ctx(data_dir, region_override)?;
    core::set_app_settings(
        &ctx,
        HashMap::from([(core::REMOTE_PASSWORD_HASH_KEY.to_string(), phc)]),
    )?;
    drop(ctx);

    let reloaded = daemon::try_reload_running(data_dir).is_some_and(|r| r.is_ok());
    if out.json {
        return print_json(&json!({
            "ok": true,
            "reloaded": reloaded,
        }));
    }
    out.say(&format!(
        "Saved Web access password (Argon2id verifier){}.",
        if reloaded {
            " and reloaded running daemon"
        } else {
            ""
        }
    ));
    Ok(())
}

fn uninstall_cmd(
    data_dir: &Path,
    purge: bool,
    yes: bool,
    out: OutputMode,
) -> Result<(), String> {
    let exe = std::env::current_exe()
        .and_then(|p| p.canonicalize().or_else(|_| Ok(p)))
        .map_err(|e| format!("cannot locate vela-server executable: {e}"))?;
    let managed = update::detect_managed_install(&exe);

    if !yes {
        let prompt = match (&managed, purge) {
            (Some(mgr), true) => format!(
                "Stop vela-server, remove its OS service, AND permanently delete data directory {}? (Remove the {} package separately with `{}`.)",
                data_dir.display(),
                mgr.manager(),
                mgr.uninstall_command()
            ),
            (Some(mgr), false) => format!(
                "Stop vela-server and remove its OS service? (Data directory {} will be kept; remove the {} package with `{}`.)",
                data_dir.display(),
                mgr.manager(),
                mgr.uninstall_command()
            ),
            (None, true) => format!(
                "Uninstall vela-server ({}) AND permanently delete data directory {}?",
                exe.display(),
                data_dir.display()
            ),
            (None, false) => format!(
                "Uninstall vela-server ({})? (Your data directory {} will be kept.)",
                exe.display(),
                data_dir.display()
            ),
        };
        if !prompt_yes_no(&prompt, false)? {
            out.say("Canceled.");
            return Ok(());
        }
    }

    let quiet = OutputMode {
        json: false,
        quiet: true,
        verbose: out.verbose,
    };
    let _ = service::uninstall(data_dir, quiet);
    let _ = daemon::stop_daemon(data_dir, true, Duration::from_secs(10), quiet);

    let mut removed_binary = false;
    if managed.is_none() {
        // Remove `~/.local/bin/vela-server` only when it is a symlink targeting this executable.
        if let Some(home) = crate::host::home_dir() {
            let link = home.join(".local").join("bin").join("vela-server");
            if let Ok(target) = std::fs::read_link(&link) {
                let resolved = if target.is_absolute() {
                    target
                } else {
                    link.parent().unwrap_or(Path::new(".")).join(target)
                };
                if resolved.canonicalize().ok().as_ref() == Some(&exe) || resolved == exe {
                    let _ = std::fs::remove_file(&link);
                }
            }
        }

        #[cfg(unix)]
        {
            if std::fs::remove_file(&exe).is_ok() {
                removed_binary = true;
            }
        }
        #[cfg(windows)]
        {
            let trash = exe.with_file_name(".vela-server.uninstall.exe");
            let _ = std::fs::remove_file(&trash);
            let _ = std::fs::remove_file(exe.with_file_name(".vela-server.old.exe"));
            if std::fs::rename(&exe, &trash).is_ok() {
                removed_binary = true;
                let _ = crate::host::command("cmd")
                    .args([
                        "/C",
                        &format!(
                            "ping 127.0.0.1 -n 2 > nul & del /F /Q \"{}\"",
                            trash.display()
                        ),
                    ])
                    .stdin(std::process::Stdio::null())
                    .stdout(std::process::Stdio::null())
                    .stderr(std::process::Stdio::null())
                    .spawn();
            }
        }
    }

    let mut purged_data = false;
    if purge && data_dir.exists() {
        std::fs::remove_dir_all(data_dir)
            .map_err(|e| format!("failed to remove data directory {}: {e}", data_dir.display()))?;
        purged_data = true;
    }

    if out.json {
        let mut payload = json!({
            "ok": true,
            "executable": exe.to_string_lossy(),
            "removedBinary": removed_binary,
            "purgedDataDir": purged_data,
            "dataDir": data_dir.to_string_lossy(),
        });
        if let Some(ref mgr) = managed {
            payload["managedBy"] = json!(mgr.manager());
            payload["uninstallCommand"] = json!(mgr.uninstall_command());
        }
        return print_json(&payload);
    }
    if let Some(mgr) = managed {
        out.say(&format!(
            "Stopped daemon and removed service. This installation is managed by {}; remove the package with:\n  {}",
            mgr.manager(),
            mgr.uninstall_command()
        ));
    } else if removed_binary {
        out.say(&format!("Removed vela-server binary at {}.", exe.display()));
    } else {
        out.say(&format!(
            "Stopped daemon and removed service. Remove the binary manually if managed by a package manager: {}",
            exe.display()
        ));
    }
    if purged_data {
        out.say(&format!("Deleted data directory {}.", data_dir.display()));
    } else {
        out.say(&format!("Kept data directory at {}.", data_dir.display()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_auth_code_errors_without_revealing_internal_details() {
        assert!(format_auth_code_error("account_auth_code_invalid".into()).contains("invalid or expired"));
        assert!(format_auth_code_error("account_auth_code_rate_limited".into()).contains("wait"));
        assert!(format_auth_code_error("account_service_unavailable".into()).contains("temporarily unavailable"));
        assert!(!format_auth_code_error("raw internal stack".into()).contains("raw internal stack"));
    }

    #[test]
    fn generated_web_password_uses_unambiguous_grouped_format() {
        let a = daemon::generate_web_access_password();
        let b = daemon::generate_web_access_password();
        assert_eq!(a.len(), 19);
        assert_ne!(a, b);
        let groups: Vec<&str> = a.split('-').collect();
        assert_eq!(groups.len(), 4);
        for g in groups {
            assert_eq!(g.len(), 4);
            assert!(g.chars().all(|c| c.is_ascii_alphanumeric() && !"0O1Il".contains(c)));
        }
    }

    #[test]
    fn first_run_auto_initializes_both_mode_without_forcing_password() {
        let dir = std::env::temp_dir().join(format!(
            "vlx-first-run-test-{}",
            uuid::Uuid::new_v4().simple()
        ));
        let ctx = config::open_headless_ctx(&dir, None).expect("open headless ctx");

        // Fresh DB defaults to `both` with passwordless E2EE pairing (no forced password).
        let mode = ensure_first_run_ready(&ctx).expect("first run ready");
        assert_eq!(mode, ServerMode::Both);
        let settings = core::get_app_settings(&ctx).expect("settings");
        assert_eq!(settings.get(core::SERVER_MODE_KEY).map(String::as_str), Some("both"));
        assert!(!settings.contains_key(core::REMOTE_PASSWORD_HASH_KEY));

        // Second run reuses persisted config.
        let mode2 = ensure_first_run_ready(&ctx).expect("second run ready");
        assert_eq!(mode2, ServerMode::Both);

        // Explicit `relay` mode is preserved.
        let dir_relay = std::env::temp_dir().join(format!(
            "vlx-first-run-relay-{}",
            uuid::Uuid::new_v4().simple()
        ));
        let ctx_relay = config::open_headless_ctx(&dir_relay, None).expect("open relay ctx");
        core::set_app_settings(
            &ctx_relay,
            HashMap::from([(core::SERVER_MODE_KEY.to_string(), "relay".to_string())]),
        )
        .expect("set relay mode");
        let relay_mode = ensure_first_run_ready(&ctx_relay).expect("relay ready");
        assert_eq!(relay_mode, ServerMode::Relay);

        let _ = std::fs::remove_dir_all(&dir);
        let _ = std::fs::remove_dir_all(&dir_relay);
    }
}
