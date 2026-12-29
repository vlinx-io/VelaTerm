//! Daemon lifecycle management, single-instance lock (`daemon.lock`), authenticated loopback control channel
//! (`daemon.json` + `control_web` on `127.0.0.1:0`), rolling log writer (`logs/daemon.log`), and Unified
//! WebServer (`ctx.remote_web()`) + Account Relay orchestration.

use std::fs::{File, OpenOptions};
use std::io::{IsTerminal, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use argon2::password_hash::rand_core::{OsRng, RngCore};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::agent::server::HookServer;
use crate::command_core as core;
use crate::db::Db;
use crate::host::{AppCtx, HeadlessHost};
use crate::server_region::{self, Region};
use crate::web::{full_access, public_relay, BindChoice, DaemonControl, ServeMode, StartAuth, WebServer};

use super::config::{self, ServerMode};
use super::output::{format_duration, format_utc, now_secs, print_json, prompt_yes_no, OutputMode};
use super::qr;
use super::service;

pub const DAEMON_JSON_FILE: &str = "daemon.json";
pub const DAEMON_LOCK_FILE: &str = "daemon.lock";
pub const LOG_REL_DIR: &str = "logs";
pub const LOG_FILE_NAME: &str = "daemon.log";

/// Maximum size of a single rolling log segment (10 MiB) and number of rotated backups (`daemon.log.1`..`.5`).
const LOG_MAX_BYTES: u64 = 10 * 1024 * 1024;
const LOG_MAX_BACKUPS: usize = 5;

/// Internal marker passed to detached `daemon run` children whose stdout/stderr are already redirected to
/// `logs/daemon.log`. Removed from the environment immediately at startup so session children never see it.
const LOG_REDIRECTED_ENV: &str = "VELA_DAEMON_LOG_REDIRECTED";

/// Owner-only runtime descriptor persisted at `<data_dir>/daemon.json` (`0600`).
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DaemonDescriptor {
    pub pid: u32,
    pub version: String,
    pub commit: String,
    pub started_at: u64,
    pub mode: String,
    pub control_port: u16,
    pub control_password: String,
    pub log_file: String,
}

/// Per-process CLI overrides supplied to `daemon start`, `daemon run`, or `daemon restart`.
/// Never written back to `app_settings`.
#[derive(Debug, Clone, Default)]
pub struct DaemonRunOverrides {
    pub mode: Option<ServerMode>,
    pub port: Option<u16>,
    pub bind: Option<BindChoice>,
    pub password_file: Option<String>,
    pub env_password: Option<String>,
    /// One-time display of an auto-generated Web access password during zero-arg first run.
    pub generated_password: Option<String>,
    pub print_pairing: bool,
    pub qr: bool,
    pub region_override: Option<Region>,
}

/// Exclusive OS-level single-instance file lock on `<data_dir>/daemon.lock`.
pub struct DaemonLock {
    _file: File,
}

impl DaemonLock {
    pub fn acquire(data_dir: &Path) -> Result<Self, String> {
        std::fs::create_dir_all(data_dir)
            .map_err(|e| format!("cannot create data directory {}: {e}", data_dir.display()))?;
        let lock_path = data_dir.join(DAEMON_LOCK_FILE);

        #[cfg(unix)]
        let mut file = {
            use std::os::fd::AsRawFd;
            use std::os::unix::fs::OpenOptionsExt;
            let f = OpenOptions::new()
                .read(true)
                .write(true)
                .create(true)
                .mode(0o600)
                .open(&lock_path)
                .map_err(|e| format!("cannot open lock file {}: {e}", lock_path.display()))?;
            let rc = unsafe { libc::flock(f.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) };
            if rc != 0 {
                let holder = existing_holder_hint(data_dir, &lock_path);
                return Err(format!(
                    "vela-server daemon is already running for {}{}",
                    data_dir.display(),
                    holder
                ));
            }
            f
        };

        #[cfg(windows)]
        let mut file = {
            use std::os::windows::fs::OpenOptionsExt;
            match OpenOptions::new()
                .read(true)
                .write(true)
                .create(true)
                .share_mode(0)
                .open(&lock_path)
            {
                Ok(f) => f,
                Err(e)
                    if e.raw_os_error() == Some(32)
                        || e.kind() == std::io::ErrorKind::PermissionDenied =>
                {
                    let holder = existing_holder_hint(data_dir, &lock_path);
                    return Err(format!(
                        "vela-server daemon is already running for {}{}",
                        data_dir.display(),
                        holder
                    ));
                }
                Err(e) => {
                    return Err(format!(
                        "cannot open lock file {}: {e}",
                        lock_path.display()
                    ));
                }
            }
        };

        let _ = file.set_len(0);
        let _ = file.seek(SeekFrom::Start(0));
        let _ = writeln!(file, "{}", std::process::id());
        let _ = file.flush();
        Ok(Self { _file: file })
    }
}

fn existing_holder_hint(data_dir: &Path, lock_path: &Path) -> String {
    if let Some(desc) = read_descriptor(data_dir) {
        return format!(" (PID {})", desc.pid);
    }
    if let Ok(text) = std::fs::read_to_string(lock_path) {
        if let Ok(pid) = text.trim().parse::<u32>() {
            return format!(" (PID {pid})");
        }
    }
    String::new()
}

/// Generate a 64-character random ASCII alphanumeric secret from the OS CSPRNG.
pub fn generate_control_password() -> String {
    const ALPHABET: &[u8; 62] = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    let mut out = String::with_capacity(64);
    let mut bytes = [0u8; 128];
    while out.len() < 64 {
        OsRng.fill_bytes(&mut bytes);
        for &b in &bytes {
            // 248 is the largest multiple of 62 <= 255, avoiding modulo bias.
            if b < 248 {
                out.push(ALPHABET[(b % 62) as usize] as char);
                if out.len() == 64 {
                    break;
                }
            }
        }
    }
    out
}

/// Generate a strong, human-typable Web access password (`XXXX-XXXX-XXXX-XXXX`, ~92 bits entropy)
/// using an unambiguous alphanumeric alphabet (omitting `0/O/1/I/l`) from the OS CSPRNG.
pub fn generate_web_access_password() -> String {
    const ALPHABET: &[u8; 56] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
    let mut raw = Vec::with_capacity(16);
    let mut bytes = [0u8; 64];
    while raw.len() < 16 {
        OsRng.fill_bytes(&mut bytes);
        for &b in &bytes {
            // 224 is the largest multiple of 56 <= 255, avoiding modulo bias.
            if b < 224 {
                raw.push(ALPHABET[(b % 56) as usize] as char);
                if raw.len() == 16 {
                    break;
                }
            }
        }
    }
    let mut out = String::with_capacity(19);
    for (i, ch) in raw.into_iter().enumerate() {
        if i > 0 && i % 4 == 0 {
            out.push('-');
        }
        out.push(ch);
    }
    out
}

pub fn descriptor_path(data_dir: &Path) -> PathBuf {
    data_dir.join(DAEMON_JSON_FILE)
}

pub fn log_file_path(data_dir: &Path) -> PathBuf {
    data_dir.join(LOG_REL_DIR).join(LOG_FILE_NAME)
}

fn write_descriptor(data_dir: &Path, desc: &DaemonDescriptor) -> Result<(), String> {
    let target = descriptor_path(data_dir);
    let tmp = data_dir.join(format!("{DAEMON_JSON_FILE}.tmp"));
    let bytes = serde_json::to_vec_pretty(desc)
        .map_err(|e| format!("failed to serialize daemon descriptor: {e}"))?;
    crate::web::write_owner_only(&tmp, &bytes)
        .map_err(|e| format!("failed to write {}: {e}", tmp.display()))?;
    std::fs::rename(&tmp, &target)
        .map_err(|e| format!("failed to install {}: {e}", target.display()))
}

/// Read and validate `<data_dir>/daemon.json`, rejecting symlinks, non-owner files on Unix, or malformed
/// control credentials.
pub fn read_descriptor(data_dir: &Path) -> Option<DaemonDescriptor> {
    let path = descriptor_path(data_dir);
    let meta = std::fs::symlink_metadata(&path).ok()?;
    if !meta.is_file() {
        return None;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::{MetadataExt, PermissionsExt};
        let euid = unsafe { libc::geteuid() };
        if meta.uid() != euid && euid != 0 {
            return None;
        }
        if meta.permissions().mode() & 0o077 != 0 {
            return None;
        }
    }
    let text = std::fs::read_to_string(&path).ok()?;
    let desc: DaemonDescriptor = serde_json::from_str(&text).ok()?;
    if desc.control_port == 0
        || desc.control_password.len() < 32
        || !desc
            .control_password
            .chars()
            .all(|c| c.is_ascii_alphanumeric())
    {
        return None;
    }
    Some(desc)
}

fn remove_descriptor_if_self(data_dir: &Path) {
    let my_pid = std::process::id();
    if read_descriptor(data_dir).is_some_and(|d| d.pid == my_pid) {
        let _ = std::fs::remove_file(descriptor_path(data_dir));
    }
}

/// Rotate `<data_dir>/logs/daemon.log` when it reaches 10 MiB (`daemon.log.1` .. `daemon.log.5`).
pub fn rotate_log_if_needed(log_path: &Path) {
    let Some(parent) = log_path.parent() else { return };
    let _ = std::fs::create_dir_all(parent);
    let size = std::fs::metadata(log_path).map(|m| m.len()).unwrap_or(0);
    if size < LOG_MAX_BYTES {
        return;
    }
    let oldest = parent.join(format!("{LOG_FILE_NAME}.{LOG_MAX_BACKUPS}"));
    let _ = std::fs::remove_file(oldest);
    for idx in (1..LOG_MAX_BACKUPS).rev() {
        let from = parent.join(format!("{LOG_FILE_NAME}.{idx}"));
        let to = parent.join(format!("{LOG_FILE_NAME}.{}", idx + 1));
        if from.exists() {
            let _ = std::fs::rename(from, to);
        }
    }
    let first = parent.join(format!("{LOG_FILE_NAME}.1"));
    let _ = std::fs::rename(log_path, first);
}

struct RollingLogger {
    path: PathBuf,
    redirected_stdio: bool,
    lock: Mutex<()>,
}

impl RollingLogger {
    fn new(path: PathBuf, redirected_stdio: bool) -> Self {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        Self {
            path,
            redirected_stdio,
            lock: Mutex::new(()),
        }
    }

    fn log(&self, level: &str, msg: &str) {
        let ts = time::OffsetDateTime::now_utc();
        let line = format!(
            "[{:04}-{:02}-{:02} {:02}:{:02}:{:02}Z {level}] {msg}",
            ts.year(),
            ts.month() as u8,
            ts.day(),
            ts.hour(),
            ts.minute(),
            ts.second()
        );
        if self.redirected_stdio {
            // Stdout is already redirected to `logs/daemon.log`; rotate and re-point stdout/stderr on Unix
            // when the file crosses 10 MiB so a long-lived background daemon stays bounded.
            let _guard = self.lock.lock().unwrap();
            #[cfg(unix)]
            if std::fs::metadata(&self.path)
                .map(|m| m.len() >= LOG_MAX_BYTES)
                .unwrap_or(false)
            {
                rotate_log_if_needed(&self.path);
                if let Ok(fresh) = OpenOptions::new().create(true).append(true).open(&self.path) {
                    use std::os::fd::AsRawFd;
                    unsafe {
                        let _ = libc::dup2(fresh.as_raw_fd(), libc::STDOUT_FILENO);
                        let _ = libc::dup2(fresh.as_raw_fd(), libc::STDERR_FILENO);
                    }
                }
            }
            println!("{line}");
            return;
        }

        println!("{line}");
        let _guard = self.lock.lock().unwrap();
        rotate_log_if_needed(&self.path);
        if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(&self.path) {
            let _ = writeln!(f, "{line}");
        }
    }
}

/// Live probe result for `<data_dir>/daemon.json`.
pub enum DaemonProbe {
    Running {
        descriptor: DaemonDescriptor,
        health: Value,
    },
    Stale {
        descriptor: DaemonDescriptor,
        pid_alive: bool,
    },
    Stopped,
}

/// Check whether a process with `pid` currently exists on this OS.
pub fn is_pid_alive(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    #[cfg(unix)]
    {
        let rc = unsafe { libc::kill(pid as i32, 0) };
        if rc == 0 {
            return true;
        }
        std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM)
    }
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            GetExitCodeProcess, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
        };
        const STILL_ACTIVE: u32 = 259;
        unsafe {
            let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return false;
            };
            let mut code: u32 = 0;
            let ok = GetExitCodeProcess(handle, &mut code).is_ok();
            let _ = CloseHandle(handle);
            ok && code == STILL_ACTIVE
        }
    }
}

/// Perform an authenticated loopback HTTP request against `control_web`.
pub fn control_request(
    desc: &DaemonDescriptor,
    method: &str,
    path: &str,
    body: Option<&Value>,
    timeout: Duration,
) -> Result<Value, String> {
    let url = format!("http://127.0.0.1:{}{path}", desc.control_port);
    let agent = ureq::AgentBuilder::new()
        .timeout(timeout)
        .redirects(0)
        .build();
    let req = agent
        .request(method, &url)
        .set("Authorization", &format!("Bearer {}", desc.control_password));
    let response = match body {
        Some(b) => req
            .set("Content-Type", "application/json")
            .send_string(&b.to_string()),
        None => req.call(),
    };
    match response {
        Ok(resp) => {
            let mut text = String::new();
            resp.into_reader()
                .take(2 * 1024 * 1024)
                .read_to_string(&mut text)
                .map_err(|e| format!("failed to read daemon response: {e}"))?;
            if text.trim().is_empty() {
                Ok(Value::Null)
            } else {
                serde_json::from_str(&text)
                    .map_err(|e| format!("invalid JSON from daemon control channel: {e}"))
            }
        }
        Err(ureq::Error::Status(code, resp)) => {
            let mut text = String::new();
            let _ = resp.into_reader().take(64 * 1024).read_to_string(&mut text);
            if let Ok(v) = serde_json::from_str::<Value>(&text) {
                if let Some(err) = v.get("error").and_then(Value::as_str) {
                    return Err(err.to_string());
                }
            }
            if code == 401 || code == 403 {
                Err("daemon control authentication failed".into())
            } else {
                Err(format!("daemon control request failed ({code})"))
            }
        }
        Err(e) => Err(format!("cannot reach running daemon on 127.0.0.1:{}: {e}", desc.control_port)),
    }
}

/// Probe whether a healthy daemon currently serves `data_dir`.
pub fn probe_daemon(data_dir: &Path) -> DaemonProbe {
    let Some(descriptor) = read_descriptor(data_dir) else {
        return DaemonProbe::Stopped;
    };
    let alive = is_pid_alive(descriptor.pid);
    if !alive {
        return DaemonProbe::Stale {
            descriptor,
            pid_alive: false,
        };
    }
    match control_request(&descriptor, "GET", "/api/daemon/health", None, Duration::from_secs(2)) {
        Ok(health) => DaemonProbe::Running { descriptor, health },
        Err(_) => DaemonProbe::Stale {
            descriptor,
            pid_alive: true,
        },
    }
}

/// Best-effort hot reload when a daemon is currently running on `data_dir`. Returns `None` when stopped.
pub fn try_reload_running(data_dir: &Path) -> Option<Result<Value, String>> {
    match probe_daemon(data_dir) {
        DaemonProbe::Running { descriptor, .. } => Some(control_request(
            &descriptor,
            "POST",
            "/api/daemon/reload",
            None,
            Duration::from_secs(10),
        )),
        _ => None,
    }
}

/// Best-effort fetch of the live `#pair=` browser URL from a running daemon's Web listener.
pub fn fetch_live_pairing_url(data_dir: &Path) -> Option<String> {
    let DaemonProbe::Running { descriptor, health } = probe_daemon(data_dir) else {
        return None;
    };
    if health["web"]["running"] != true {
        return None;
    }
    let res = control_request(
        &descriptor,
        "POST",
        "/api/daemon/pairing",
        Some(&json!({ "action": "show" })),
        Duration::from_secs(3),
    )
    .ok()?;
    res["url"].as_str().map(str::to_string)
}

/// Shared runtime state owned by a running foreground daemon and mutated during `/api/daemon/reload`.
struct LiveDaemonState {
    started_at: u64,
    log_file: String,
    mode_override: Option<ServerMode>,
    port_override: Option<u16>,
    bind_override: Option<BindChoice>,
    password_hash_override: Option<String>,
    active_mode: Mutex<ServerMode>,
    logger: Arc<RollingLogger>,
}

impl LiveDaemonState {
    fn health_snapshot(&self, app: &AppCtx) -> Value {
        let now = now_secs();
        let mode = *self.active_mode.lock().unwrap();
        let web_status = app.remote_web().status();
        let relay_local = public_relay::local_summary(app);
        let tunnel_online = public_relay::is_tunnel_online(app);
        let data_dir = app.data_dir().unwrap_or_default();
        let fa = full_access::load(&data_dir);
        let fa_pending = full_access::pending(&data_dir).len();
        json!({
            "ok": true,
            "state": "running",
            "pid": std::process::id(),
            "version": crate::VERSION,
            "commit": crate::GIT_COMMIT,
            "startedAt": self.started_at,
            "uptimeSec": now.saturating_sub(self.started_at),
            "mode": mode.as_str(),
            "region": match server_region::current() {
                Region::Global => "global",
                Region::China => "cn",
            },
            "web": {
                "running": web_status.running,
                "port": web_status.port,
                "url": web_status.url,
                "urls": web_status.urls,
                "bind": web_status.bind,
                "fingerprint": web_status.fingerprint,
            },
            "relay": {
                "linked": relay_local.is_some(),
                "tunnelOnline": tunnel_online,
                "deviceId": relay_local.as_ref().map(|r| r.device_id.clone()),
                "shares": relay_local.map(|r| r.shares).unwrap_or_default(),
            },
            "fullAccess": {
                "enabled": fa.enabled,
                "approvedCount": fa.devices.len(),
                "pendingCount": fa_pending,
            },
            "sessions": {
                "pty": app.pty().active_count(),
                "chat": app.chat().active_count(),
            },
            "dataDir": data_dir.to_string_lossy(),
            "logFile": self.log_file,
        })
    }

    fn apply_services(&self, app: &AppCtx, initial_start: bool) -> Result<ServerMode, String> {
        server_region::load(app.db());
        crate::net_proxy::load(app.db());
        let settings = core::get_app_settings(app)?;
        let mode = self
            .mode_override
            .unwrap_or_else(|| config::effective_mode(app, &settings));

        // 1. Reconcile external Web listener on `ctx.remote_web()` (single WebServer, zero 8799 conflict).
        if mode.includes_web() {
            let port = self
                .port_override
                .unwrap_or_else(|| config::effective_web_port(&settings));
            let listen = core::remote_listen_config(app, self.bind_override.clone())
                .map_err(|e| crate::describe_listen_error_for_cli(&e))?;
            let phc_opt = self
                .password_hash_override
                .clone()
                .or_else(|| {
                    settings
                        .get(core::REMOTE_PASSWORD_HASH_KEY)
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty())
                });

            let lan_http = settings.get(core::REMOTE_LAN_HTTP_KEY).map(String::as_str) == Some("1");
            if lan_http && crate::web::is_production_identifier(&crate::serve_identifier()) {
                return Err(
                    "LAN plaintext mode is not allowed in release builds; clear remoteAccess.lanHttp to use HTTPS."
                        .into(),
                );
            }
            let serve_mode = if lan_http {
                ServeMode::LanHttp
            } else {
                ServeMode::LanTls
            };
            if serve_mode == ServeMode::LanHttp && phc_opt.is_none() {
                return Err(
                    "Plaintext LAN mode requires an access password. Run `vela-server password set`, pass `--password-file <path>`, or set VELA_SERVE_PASSWORD.".to_string(),
                );
            }

            let cur = app.remote_web().status();
            let auth_matches = match phc_opt.as_deref() {
                Some(phc) => {
                    !app.remote_web().is_pairing_token_only()
                        && app.remote_web().verifier_phc().as_deref() == Some(phc)
                }
                None => app.remote_web().is_pairing_token_only(),
            };
            let same_running = cur.running
                && cur.port == Some(port)
                && app.remote_web().listen_config().as_ref() == Some(&listen)
                && auth_matches;

            if !same_running {
                let start_auth = match phc_opt {
                    Some(phc) => StartAuth::PasswordHash(phc),
                    None => StartAuth::PairingTokenOnly,
                };
                let status = app
                    .remote_web()
                    .start_with_listen(
                        app.clone(),
                        start_auth,
                        Some(port),
                        serve_mode,
                        listen.clone(),
                    )
                    .map_err(|e| crate::describe_listen_error_for_cli(&e))?;
                self.logger.log(
                    "INFO",
                    &format!(
                        "web listener active on {} (bind={})",
                        status.url.as_deref().unwrap_or("https://127.0.0.1"),
                        listen.bind.as_setting()
                    ),
                );
            }
        } else if app.remote_web().status().running {
            app.remote_web().stop();
            self.logger
                .log("INFO", "web listener stopped after mode switch to relay");
        }

        // 2. Reconcile Account Relay tunnel.
        public_relay::stop_if_unlinked(app);
        if public_relay::local_summary(app).is_some() {
            if mode.includes_relay() {
                if let Err(e) = public_relay::ensure_workspace_share(app) {
                    self.logger.log(
                        "WARN",
                        &format!("could not verify workspace share right now (will retry on tunnel connect): {e}"),
                    );
                }
            }
            if let Err(e) = public_relay::start(app) {
                if initial_start && mode == ServerMode::Relay {
                    self.logger
                        .log("WARN", &format!("account relay failed to start initially: {e}"));
                }
            } else if initial_start {
                self.logger.log(
                    "INFO",
                    "account relay active (reachable from VelaTerm via Connect -> Remote)",
                );
            }
        } else if mode.includes_relay() && initial_start {
            self.logger.log(
                "INFO",
                "account not linked yet; run `vela-server link` to connect this machine",
            );
        }

        *self.active_mode.lock().unwrap() = mode;
        Ok(mode)
    }
}

/// Run the headless daemon in the foreground (`vela-server daemon run` / `vela-server run`).
/// Never prompts for interactive input.
pub fn run_foreground(data_dir: &Path, mut overrides: DaemonRunOverrides) -> Result<(), String> {
    let redirected = std::env::var_os(LOG_REDIRECTED_ENV).is_some();
    std::env::remove_var(LOG_REDIRECTED_ENV);

    // Acquire exclusive per-data-dir lock before opening SQLite or binding ports.
    let _lock = DaemonLock::acquire(data_dir)?;

    #[cfg(target_os = "macos")]
    crate::macos_activity::disable_app_nap();

    // Resolve password override immediately (file > scrubbed env) and hash into Argon2id PHC so plaintext
    // never stays in memory.
    let password_hash_override = match (
        overrides.password_file.take(),
        overrides.env_password.take(),
    ) {
        (Some(path), _) => {
            let pw = crate::read_password_file_for_cli(&path)?;
            Some(crate::web::hash_password(&pw)?)
        }
        (None, Some(pw)) if !pw.trim().is_empty() => Some(crate::web::hash_password(&pw)?),
        _ => None,
    };

    let log_path = log_file_path(data_dir);
    let logger = Arc::new(RollingLogger::new(log_path.clone(), redirected));

    crate::agent::gitbash::set_data_dir(data_dir.to_path_buf());
    crate::diagnostics::init(data_dir, crate::VERSION);
    let db = Db::open(&data_dir.join("vlx-term.db"))?;
    crate::db::system_collections::ensure(&db.conn.lock().unwrap())?;
    server_region::load(&db);
    crate::net_proxy::load(&db);
    if let Some(region) = overrides.region_override {
        server_region::set(region);
    }

    if crate::pasted_image_cleanup_for_cli(&db) {
        let _ = crate::files::sweep_stale_pasted_images(Duration::from_secs(24 * 60 * 60));
    }
    if let Err(e) = crate::agent::spawn_cli::install(data_dir) {
        crate::diagnostic_warn!("failed to install built-in command shims: {e}");
    }
    crate::agent::spawn_cli::refresh_installed_skills();
    if let Err(e) = crate::agent::opencode::install(data_dir) {
        crate::diagnostic_warn!("failed to install opencode status bridge: {e}");
    }

    let host = Arc::new(HeadlessHost::new(data_dir.to_path_buf(), db));
    let ctx = AppCtx::Headless(Arc::clone(&host));
    if let Some(ref phc) = password_hash_override {
        let mut updates = std::collections::HashMap::new();
        updates.insert(core::REMOTE_PASSWORD_HASH_KEY.to_string(), phc.clone());
        core::set_app_settings(&ctx, updates)?;
    }
    host.set_hooks(HookServer::start(ctx.clone())?);
    crate::agent::runs::start(ctx.clone());
    crate::session_state::sync_muted_from_db(&ctx);
    crate::agent::plan_execute::sync_session_states(&ctx);
    ctx.plugins().start(ctx.clone());
    let _ = crate::mobile_push::start(&ctx);

    let started_at = now_secs();
    let live = Arc::new(LiveDaemonState {
        started_at,
        log_file: log_path.to_string_lossy().into_owned(),
        mode_override: overrides.mode,
        port_override: overrides.port,
        bind_override: overrides.bind,
        password_hash_override,
        active_mode: Mutex::new(ServerMode::Relay),
        logger: Arc::clone(&logger),
    });

    let active_mode = live.apply_services(&ctx, true)?;

    // Start dedicated IPv4 loopback control listener (`127.0.0.1:0`) with mandatory Bearer/session authentication.
    let shutdown_notify = Arc::new(tokio::sync::Notify::new());
    let control_password = generate_control_password();

    let live_for_health = Arc::clone(&live);
    let live_for_reload = Arc::clone(&live);
    let notify_for_shutdown = Arc::clone(&shutdown_notify);
    let daemon_control = Arc::new(DaemonControl {
        control_password: control_password.clone(),
        on_health: Box::new(move |app| live_for_health.health_snapshot(app)),
        on_reload: Box::new(move |app| {
            live_for_reload.apply_services(app, false)?;
            live_for_reload
                .logger
                .log("INFO", "reloaded daemon configuration and access state");
            Ok(live_for_reload.health_snapshot(app))
        }),
        on_shutdown: Box::new(move || {
            notify_for_shutdown.notify_waiters();
        }),
        on_pairing: Box::new(move |app, body| handle_live_pairing(app, body)),
    });

    let control_web = WebServer::new();
    let control_status = control_web.start_daemon_control(ctx.clone(), daemon_control)?;
    let control_port = control_status
        .port
        .filter(|&p| p > 0)
        .ok_or_else(|| "failed to determine loopback control port".to_string())?;

    let desc = DaemonDescriptor {
        pid: std::process::id(),
        version: crate::VERSION.to_string(),
        commit: crate::GIT_COMMIT.to_string(),
        started_at,
        mode: active_mode.as_str().to_string(),
        control_port,
        control_password,
        log_file: log_path.to_string_lossy().into_owned(),
    };
    write_descriptor(data_dir, &desc)?;

    logger.log(
        "INFO",
        &format!(
            "vela-server {} ({}) started in {} mode (pid={}, control=127.0.0.1:{control_port})",
            crate::VERSION,
            crate::GIT_COMMIT,
            active_mode.as_str(),
            desc.pid
        ),
    );

    // Print pairing URL on interactive TTY or explicit `--print-pairing` when Web mode is active.
    if active_mode.includes_web() {
        let web_status = ctx.remote_web().status();
        let is_tty = std::io::stdout().is_terminal();
        if overrides.print_pairing || (is_tty && !redirected) {
            if let Ok(pairing) = ctx.remote_web().create_pairing(None, false) {
                println!("  open in browser: {}", pairing.url);
                if overrides.qr {
                    if let Ok(qr_art) = qr::render_utf8(&pairing.url) {
                        println!("\n{qr_art}");
                    }
                }
            }
        } else if let Some(url) = &web_status.url {
            logger.log(
                "INFO",
                &format!(
                    "web UI listening at {url} (run `vela-server pairing show` for the pairing link)"
                ),
            );
        }
        if let Some(fp) = &web_status.fingerprint {
            logger.log("INFO", &format!("TLS certificate SHA-256: {fp}"));
        }
    }

    crate::diagnostics::record("INFO", "database_ready", json!({ "status": "success" }));
    crate::agent::usage_store::start(ctx.clone());
    crate::agent::managed::reclaim_on_startup(ctx.clone());
    crate::agent::chat::auto_continue::start(ctx.clone());
    crate::scheduler::start(ctx.clone());
    crate::agent::remote_model_catalog::start(ctx.clone());
    crate::search::warm_index(ctx.clone());
    crate::memory::resume(&ctx);

    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| format!("failed to start daemon wait runtime: {e}"))?;
    rt.block_on(async {
        #[cfg(unix)]
        {
            match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
                Ok(mut term) => {
                    tokio::select! {
                        _ = tokio::signal::ctrl_c() => {}
                        _ = term.recv() => {}
                        _ = shutdown_notify.notified() => {
                            // Yield briefly so axum flushes the 200 OK shutdown reply before socket teardown.
                            tokio::time::sleep(Duration::from_millis(60)).await;
                        }
                    }
                }
                Err(_) => {
                    tokio::select! {
                        _ = tokio::signal::ctrl_c() => {}
                        _ = shutdown_notify.notified() => {
                            tokio::time::sleep(Duration::from_millis(60)).await;
                        }
                    }
                }
            }
        }
        #[cfg(not(unix))]
        {
            tokio::select! {
                _ = tokio::signal::ctrl_c() => {}
                _ = shutdown_notify.notified() => {
                    tokio::time::sleep(Duration::from_millis(60)).await;
                }
            }
        }
    });

    logger.log("INFO", "shutting down vela-server daemon");
    remove_descriptor_if_self(data_dir);
    crate::diagnostics::record("INFO", "runtime_stopping", json!({}));
    crate::diagnostics::flush();
    control_web.stop();
    ctx.remote_web().stop();
    crate::web::share_server::stop();
    ctx.plugins().shutdown_all();
    ctx.chat().shutdown(&ctx);
    ctx.pty().kill_all();
    if crate::pasted_image_cleanup_for_cli(ctx.db()) {
        let _ = crate::files::cleanup_pasted_images();
    }
    Ok(())
}

fn handle_live_pairing(app: &AppCtx, body: &Value) -> Result<Value, String> {
    let action = body
        .get("action")
        .and_then(Value::as_str)
        .unwrap_or("show");
    match action {
        "show" | "rotate" => {
            if !app.remote_web().status().running {
                return Err("web_not_running".into());
            }
            let address = body
                .get("address")
                .and_then(Value::as_str)
                .map(str::to_string);
            let info = app
                .remote_web()
                .create_pairing(address, action == "rotate")?;
            let status = app.remote_web().status();
            Ok(json!({
                "running": true,
                "url": info.url,
                "deviceToken": info.device_token,
                "urls": status.urls,
                "fingerprint": status.fingerprint,
            }))
        }
        "devices" => {
            if !app.remote_web().status().running {
                return Err("web_not_running".into());
            }
            let list = app.remote_web().list_devices();
            serde_json::to_value(list).map_err(|e| e.to_string())
        }
        "revoke" => {
            if !app.remote_web().status().running {
                return Err("web_not_running".into());
            }
            let id = body
                .get("deviceId")
                .and_then(Value::as_str)
                .filter(|s| !s.trim().is_empty())
                .ok_or_else(|| "deviceId is required".to_string())?;
            let existed = app.remote_web().revoke_device(id)?;
            Ok(json!({ "ok": true, "wasRegistered": existed }))
        }
        other => Err(format!("unknown pairing action `{other}`")),
    }
}

/// Detach and spawn `vela-server daemon run` in the background, wait for `/api/daemon/health` (up to 15s),
/// and report PID, mode, and listening address or relay status.
pub fn start_background(
    data_dir: &Path,
    overrides: DaemonRunOverrides,
    out: OutputMode,
) -> Result<(), String> {
    if let DaemonProbe::Running { descriptor, health } = probe_daemon(data_dir) {
        if out.json {
            return print_json(&json!({
                "alreadyRunning": true,
                "pid": descriptor.pid,
                "health": health,
            }));
        }
        out.say(&format!(
            "vela-server is already running (PID {}, mode {}).",
            descriptor.pid,
            health["mode"].as_str().unwrap_or(&descriptor.mode)
        ));
        return Ok(());
    }

    // Validate `--password-file` up front so permissions/path mistakes fail immediately with a clear error.
    if let Some(ref pf) = overrides.password_file {
        let _ = crate::read_password_file_for_cli(pf)?;
    }

    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("cannot create data directory {}: {e}", data_dir.display()))?;
    let log_path = log_file_path(data_dir);
    if let Some(parent) = log_path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("cannot create log directory {}: {e}", parent.display()))?;
    }
    rotate_log_if_needed(&log_path);
    let start_offset = std::fs::metadata(&log_path).map(|m| m.len()).unwrap_or(0);

    // Remove any stale `daemon.json` left by an unclean crash before spawning the replacement child.
    let _ = std::fs::remove_file(descriptor_path(data_dir));

    let exe = std::env::current_exe()
        .map_err(|e| format!("cannot locate vela-server executable: {e}"))?;
    let stdout_file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&log_path)
        .map_err(|e| format!("cannot open log file {}: {e}", log_path.display()))?;
    let stderr_file = stdout_file
        .try_clone()
        .map_err(|e| format!("cannot clone log file handle: {e}"))?;

    let mut cmd = std::process::Command::new(&exe);
    crate::appimage::scrub_command(&mut cmd);
    cmd.arg("--data-dir").arg(data_dir);
    if let Some(region) = overrides.region_override {
        cmd.arg("--region").arg(match region {
            Region::Global => "global",
            Region::China => "cn",
        });
    }
    cmd.arg("daemon").arg("run");
    if let Some(mode) = overrides.mode {
        cmd.arg("--mode").arg(mode.as_str());
    }
    if let Some(port) = overrides.port {
        cmd.arg("--port").arg(port.to_string());
    }
    if let Some(ref bind) = overrides.bind {
        cmd.arg("--bind").arg(bind.as_setting());
    }
    if let Some(ref pf) = overrides.password_file {
        cmd.arg("--password-file").arg(pf);
    }
    if overrides.print_pairing {
        cmd.arg("--print-pairing");
    }

    cmd.env(LOG_REDIRECTED_ENV, "1");
    if let Some(ref pw) = overrides.env_password {
        if !pw.trim().is_empty() {
            cmd.env("VELA_SERVE_PASSWORD", pw);
        }
    }
    cmd.stdin(Stdio::null())
        .stdout(Stdio::from(stdout_file))
        .stderr(Stdio::from(stderr_file));

    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        unsafe {
            cmd.pre_exec(|| {
                let _ = libc::setsid();
                Ok(())
            });
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("failed to spawn background daemon: {e}"))?;
    let spawned_pid = child.id();

    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        if let Ok(Some(exit_status)) = child.try_wait() {
            let tail = read_log_since(&log_path, start_offset, 30);
            let detail = if tail.trim().is_empty() {
                format!("daemon exited immediately with status {exit_status}")
            } else {
                format!("daemon failed to start:\n{}", tail.trim_end())
            };
            return Err(detail);
        }
        if let Some(desc) = read_descriptor(data_dir) {
            if desc.pid == spawned_pid {
                if let Ok(health) = control_request(
                    &desc,
                    "GET",
                    "/api/daemon/health",
                    None,
                    Duration::from_millis(800),
                ) {
                    return report_started(&desc, &health, &overrides, out);
                }
            }
        }
        if Instant::now() >= deadline {
            let tail = read_log_since(&log_path, start_offset, 30);
            return Err(format!(
                "timed out after 15s waiting for daemon health check (PID {spawned_pid}). Recent logs:\n{}",
                if tail.trim().is_empty() {
                    "(no log output yet)"
                } else {
                    tail.trim_end()
                }
            ));
        }
        std::thread::sleep(Duration::from_millis(80));
    }
}

fn report_started(
    desc: &DaemonDescriptor,
    health: &Value,
    overrides: &DaemonRunOverrides,
    out: OutputMode,
) -> Result<(), String> {
    let mut pairing_url: Option<String> = None;
    let mode_str = health["mode"].as_str().unwrap_or(&desc.mode);
    let is_tty = std::io::stdout().is_terminal();
    if health["web"]["running"] == true && (overrides.print_pairing || overrides.qr || is_tty) {
        if let Ok(res) = control_request(
            desc,
            "POST",
            "/api/daemon/pairing",
            Some(&json!({ "action": "show" })),
            Duration::from_secs(3),
        ) {
            pairing_url = res["url"].as_str().map(str::to_string);
        }
    }

    if out.json {
        let mut payload = health.clone();
        if !overrides.print_pairing && !is_tty {
            // Never leak `#pair=` credentials to non-TTY JSON unless `--print-pairing` was requested.
        } else if let Some(ref url) = pairing_url {
            payload["pairingUrl"] = json!(url);
        }
        if let Some(ref pw) = overrides.generated_password {
            payload["generatedPassword"] = json!(pw);
        }
        return print_json(&payload);
    }

    out.say(&format!(
        "Started vela-server {} (PID {}, mode {}).",
        desc.version, desc.pid, mode_str
    ));
    if health["web"]["running"] == true {
        if let Some(ref p_url) = pairing_url {
            out.say(&format!("  Browser URL:  {p_url}"));
            if let Some(ref pw) = overrides.generated_password {
                out.say(&format!(
                    "  Password:     {pw}  (shown once; change with `vela-server password set`)"
                ));
            }
            if overrides.qr {
                if let Ok(art) = qr::render_utf8(p_url) {
                    out.say(&format!("\n{art}"));
                }
            }
        } else if let Some(base_url) = health["web"]["url"].as_str() {
            out.say(&format!(
                "  Browser URL:  {base_url} (run `vela-server pairing show` for pairing link)"
            ));
            if let Some(ref pw) = overrides.generated_password {
                out.say(&format!(
                    "  Password:     {pw}  (shown once; change with `vela-server password set`)"
                ));
            }
        }
        if let Some(fp) = health["web"]["fingerprint"].as_str() {
            out.say(&format!("  TLS SHA-256:  {fp}"));
        }
    }
    if mode_str == "relay" || mode_str == "both" {
        if health["relay"]["linked"] == true {
            out.say("  Relay:        linked (open via VelaTerm: Connect -> Remote)");
        } else {
            out.say("  Relay:        not linked yet (run `vela-server link` to connect)");
        }
    }
    out.say(&format!("  Log file:     {}", desc.log_file));
    Ok(())
}

/// Stop the running daemon gracefully over `/api/daemon/shutdown`, optionally force-terminating on timeout.
pub fn stop_daemon(
    data_dir: &Path,
    force: bool,
    timeout: Duration,
    out: OutputMode,
) -> Result<(), String> {
    let probe = probe_daemon(data_dir);
    let (desc, responsive) = match probe {
        DaemonProbe::Stopped => {
            if out.json {
                return print_json(&json!({ "ok": true, "state": "already_stopped" }));
            }
            out.say("vela-server is not running.");
            return Ok(());
        }
        DaemonProbe::Stale {
            descriptor,
            pid_alive: false,
        } => {
            let _ = std::fs::remove_file(descriptor_path(data_dir));
            if out.json {
                return print_json(&json!({
                    "ok": true,
                    "state": "cleaned_stale",
                    "stalePid": descriptor.pid,
                }));
            }
            out.say(&format!(
                "vela-server was not running (removed stale descriptor for PID {}).",
                descriptor.pid
            ));
            return Ok(());
        }
        DaemonProbe::Stale {
            descriptor,
            pid_alive: true,
        } => (descriptor, false),
        DaemonProbe::Running { descriptor, .. } => (descriptor, true),
    };

    if responsive {
        if let Err(e) = control_request(
            &desc,
            "POST",
            "/api/daemon/shutdown",
            None,
            Duration::from_secs(5),
        ) {
            if !force && is_pid_alive(desc.pid) {
                return Err(format!(
                    "{e} (pass `--force` to terminate PID {} forcefully)",
                    desc.pid
                ));
            }
        }
    } else if !force {
        return Err(format!(
            "daemon PID {} is unresponsive on control port {}; pass `--force` to terminate it",
            desc.pid, desc.control_port
        ));
    }

    let deadline = Instant::now() + timeout;
    while is_pid_alive(desc.pid) && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(80));
    }

    let mut forced = false;
    if is_pid_alive(desc.pid) {
        if !force {
            return Err(format!(
                "vela-server (PID {}) did not exit within {}s; re-run with `--force` to terminate it",
                desc.pid,
                timeout.as_secs()
            ));
        }
        force_kill_pid(desc.pid)?;
        forced = true;
        let kill_deadline = Instant::now() + Duration::from_secs(3);
        while is_pid_alive(desc.pid) && Instant::now() < kill_deadline {
            std::thread::sleep(Duration::from_millis(50));
        }
    }
    let _ = std::fs::remove_file(descriptor_path(data_dir));

    if out.json {
        return print_json(&json!({
            "ok": true,
            "stoppedPid": desc.pid,
            "forced": forced,
        }));
    }
    out.say(&format!(
        "Stopped vela-server (PID {}{}).",
        desc.pid,
        if forced { ", forced" } else { "" }
    ));
    Ok(())
}

fn force_kill_pid(pid: u32) -> Result<(), String> {
    #[cfg(unix)]
    {
        let rc = unsafe { libc::kill(pid as i32, libc::SIGKILL) };
        if rc != 0 && std::io::Error::last_os_error().raw_os_error() != Some(libc::ESRCH) {
            return Err(format!(
                "failed to kill PID {pid}: {}",
                std::io::Error::last_os_error()
            ));
        }
        Ok(())
    }
    #[cfg(windows)]
    {
        let status = crate::host::command("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map_err(|e| format!("failed to run taskkill for PID {pid}: {e}"))?;
        if !status.success() && is_pid_alive(pid) {
            return Err(format!("taskkill could not terminate PID {pid}"));
        }
        Ok(())
    }
}

/// Restart the daemon, delegating to the OS service manager when active and warning when invoked from
/// inside a session hosted by VelaTerm (`VLX_SESSION_ID`).
pub fn restart_daemon(
    data_dir: &Path,
    yes: bool,
    force: bool,
    overrides: DaemonRunOverrides,
    out: OutputMode,
) -> Result<(), String> {
    if std::env::var_os("VLX_SESSION_ID").is_some() && !yes {
        if std::io::stdin().is_terminal() && !out.json {
            println!(
                "Warning: `vela-server restart` is running inside an active VelaTerm session and will terminate hosted sessions on this daemon."
            );
            if !prompt_yes_no("Continue restarting vela-server?", false)? {
                out.say("Canceled.");
                return Ok(());
            }
        } else {
            return Err(
                "running inside a VelaTerm session (`VLX_SESSION_ID` is set); pass `--yes` to confirm restarting the daemon."
                    .into(),
            );
        }
    }

    let svc = service::inspect(data_dir);
    let has_cli_overrides = overrides.mode.is_some()
        || overrides.port.is_some()
        || overrides.bind.is_some()
        || overrides.password_file.is_some();
    if svc.installed && svc.active && !has_cli_overrides {
        return service::restart(data_dir, out);
    }

    let quiet = OutputMode {
        json: false,
        quiet: true,
        verbose: out.verbose,
    };
    stop_daemon(data_dir, force, Duration::from_secs(15), quiet)?;
    start_background(data_dir, overrides, out)
}

/// Trigger a hot reload on the running daemon (`POST /api/daemon/reload`).
pub fn reload_daemon(data_dir: &Path, out: OutputMode) -> Result<(), String> {
    let desc = match probe_daemon(data_dir) {
        DaemonProbe::Running { descriptor, .. } => descriptor,
        DaemonProbe::Stale { descriptor, .. } => {
            return Err(format!(
                "vela-server is not responding (stale descriptor for PID {}); start or restart it first",
                descriptor.pid
            ));
        }
        DaemonProbe::Stopped => {
            return Err("vela-server is not running.".into());
        }
    };
    let health = control_request(
        &desc,
        "POST",
        "/api/daemon/reload",
        None,
        Duration::from_secs(10),
    )?;
    if out.json {
        return print_json(&health);
    }
    out.say(&format!(
        "Reloaded vela-server (PID {}, mode {}).",
        desc.pid,
        health["mode"].as_str().unwrap_or(&desc.mode)
    ));
    Ok(())
}

/// Comprehensive daemon, service, web, account-relay, full-access, and session status (`--json` supported).
pub fn status_daemon(
    data_dir: &Path,
    region_override: Option<Region>,
    out: OutputMode,
) -> Result<(), String> {
    let ctx = config::open_headless_ctx(data_dir, region_override)?;
    let settings = core::get_app_settings(&ctx)?;
    let configured_mode = config::effective_mode(&ctx, &settings);
    let configured_port = config::effective_web_port(&settings);
    let svc = service::inspect(data_dir);
    let log_path = log_file_path(data_dir);

    let (state_str, live_desc, live_health) = match probe_daemon(data_dir) {
        DaemonProbe::Running { descriptor, health } => ("running", Some(descriptor), Some(health)),
        DaemonProbe::Stale { descriptor, .. } => ("stale", Some(descriptor), None),
        DaemonProbe::Stopped => ("stopped", None, None),
    };

    let account = public_relay::link_status_fast(&ctx, Duration::from_secs(3))?;
    let fa_cfg = full_access::load(data_dir);
    let fa_pending = full_access::pending(data_dir);

    let cert_fp = live_health
        .as_ref()
        .and_then(|h| h["web"]["fingerprint"].as_str().map(str::to_string))
        .or_else(|| {
            std::fs::read(data_dir.join("tls").join("cert.pem"))
                .ok()
                .and_then(|pem| crate::web::tls::fingerprint_sha256(&pem))
        });

    let region_str = match server_region::current() {
        Region::Global => "global",
        Region::China => "cn",
    };

    let linked_bool = account
        .as_ref()
        .is_some_and(|a| a["linked"] == true);
    let account_name = account
        .as_ref()
        .and_then(|a| a["account"]["displayName"].as_str().map(str::to_string));
    let device_id = account
        .as_ref()
        .and_then(|a| a["deviceId"].as_str().map(str::to_string));
    let shares: Vec<String> = account
        .as_ref()
        .and_then(|a| a["shares"].as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| v.as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();
    let account_offline = account
        .as_ref()
        .is_some_and(|a| a["offline"] == true);
    let tunnel_online = live_health
        .as_ref()
        .and_then(|h| h["relay"]["tunnelOnline"].as_bool())
        .unwrap_or(false);

    if out.json {
        let payload = json!({
            "state": state_str,
            "pid": live_desc.as_ref().map(|d| d.pid),
            "version": live_desc.as_ref().map(|d| d.version.as_str()).unwrap_or(crate::VERSION),
            "commit": live_desc.as_ref().map(|d| d.commit.as_str()).unwrap_or(crate::GIT_COMMIT),
            "startedAt": live_desc.as_ref().map(|d| d.started_at),
            "uptimeSec": live_health.as_ref().and_then(|h| h["uptimeSec"].as_u64()),
            "mode": live_health
                .as_ref()
                .and_then(|h| h["mode"].as_str())
                .unwrap_or_else(|| configured_mode.as_str()),
            "configuredMode": configured_mode.as_str(),
            "region": region_str,
            "service": {
                "manager": svc.manager,
                "installed": svc.installed,
                "active": svc.active,
                "unitPath": svc.unit_path,
            },
            "web": {
                "running": live_health.as_ref().and_then(|h| h["web"]["running"].as_bool()).unwrap_or(false),
                "port": live_health.as_ref().and_then(|h| h["web"]["port"].as_u64()).unwrap_or(configured_port as u64),
                "url": live_health.as_ref().map(|h| h["web"]["url"].clone()).unwrap_or(Value::Null),
                "urls": live_health.as_ref().map(|h| h["web"]["urls"].clone()).unwrap_or_else(|| json!([])),
                "bind": live_health
                    .as_ref()
                    .and_then(|h| h["web"]["bind"].as_str().map(str::to_string))
                    .unwrap_or_else(|| config::ConfigKey::WebBind.display_value(&settings)),
                "fingerprint": cert_fp,
            },
            "account": {
                "linked": linked_bool,
                "displayName": account_name,
                "deviceId": device_id,
                "tunnelOnline": tunnel_online,
                "offline": account_offline,
                "shares": shares,
            },
            "fullAccess": {
                "enabled": fa_cfg.enabled,
                "approvedCount": fa_cfg.devices.len(),
                "pendingCount": fa_pending.len(),
            },
            "sessions": {
                "pty": live_health.as_ref().and_then(|h| h["sessions"]["pty"].as_u64()).unwrap_or(0),
                "chat": live_health.as_ref().and_then(|h| h["sessions"]["chat"].as_u64()).unwrap_or(0),
            },
            "dataDir": data_dir.to_string_lossy(),
            "logFile": live_desc
                .as_ref()
                .map(|d| d.log_file.clone())
                .unwrap_or_else(|| log_path.to_string_lossy().into_owned()),
        });
        return print_json(&payload);
    }

    match (&live_desc, &live_health) {
        (Some(desc), Some(health)) => {
            let uptime = health["uptimeSec"].as_u64().unwrap_or(0);
            println!(
                "Daemon:       running · PID {} · up {} (started {})",
                desc.pid,
                format_duration(uptime),
                format_utc(desc.started_at)
            );
            println!("Version:      {} ({})", desc.version, desc.commit);
            println!(
                "Mode:         {} (region: {})",
                health["mode"].as_str().unwrap_or(&desc.mode),
                region_str
            );
        }
        (Some(desc), None) => {
            println!(
                "Daemon:       stale (last PID {} is not responding; run `vela-server start` or `vela-server stop --force`)",
                desc.pid
            );
            println!("Version:      {} ({})", crate::VERSION, crate::GIT_COMMIT);
            println!(
                "Mode:         {} (configured, region: {})",
                configured_mode.as_str(),
                region_str
            );
        }
        _ => {
            println!("Daemon:       stopped (start with `vela-server start`)");
            println!("Version:      {} ({})", crate::VERSION, crate::GIT_COMMIT);
            println!(
                "Mode:         {} (configured, region: {})",
                configured_mode.as_str(),
                region_str
            );
        }
    }

    println!(
        "Service:      {} ({}{})",
        if svc.installed {
            if svc.active {
                "installed · active"
            } else {
                "installed · inactive"
            }
        } else {
            "not installed"
        },
        svc.manager,
        svc.unit_path
            .as_deref()
            .map(|p| format!(", {p}"))
            .unwrap_or_default()
    );

    if let Some(ref health) = live_health {
        if health["web"]["running"] == true {
            let url = health["web"]["url"].as_str().unwrap_or("-");
            let bind = health["web"]["bind"].as_str().unwrap_or("all");
            println!("Web server:   listening at {url} (bind: {bind})");
        } else {
            println!("Web server:   disabled (configured port {configured_port})");
        }
    } else {
        println!("Web server:   stopped (configured port {configured_port})");
    }
    if let Some(ref fp) = cert_fp {
        println!("TLS SHA-256:  {fp}");
    }

    match &account {
        None => println!("Account:      not linked (run `vela-server link`)"),
        Some(a) if a["linked"] != true => {
            println!("Account:      signed out on velaterm.com (run `vela-server link`)")
        }
        Some(_) => {
            let who = account_name.as_deref().unwrap_or("linked");
            let relay_state = if state_str == "running" {
                if tunnel_online {
                    "tunnel online"
                } else {
                    "connecting"
                }
            } else if account_offline {
                "saved locally (offline)"
            } else {
                "daemon stopped"
            };
            println!("Account:      {who} ({relay_state})");
            println!("Device ID:    {}", device_id.as_deref().unwrap_or("-"));
            println!(
                "Sharing:      {}",
                if shares.is_empty() {
                    "nothing".to_string()
                } else {
                    format!("{} range(s) ({})", shares.len(), shares.join(", "))
                }
            );
        }
    }

    println!(
        "Full access:  {} · {} approved device(s), {} waiting",
        if fa_cfg.enabled { "on" } else { "off" },
        fa_cfg.devices.len(),
        fa_pending.len()
    );
    if let Some(ref health) = live_health {
        let pty = health["sessions"]["pty"].as_u64().unwrap_or(0);
        let chat = health["sessions"]["chat"].as_u64().unwrap_or(0);
        println!("Sessions:     {pty} active PTY, {chat} active chat");
    }
    println!("Data:         {}", data_dir.display());
    println!(
        "Logs:         {}",
        live_desc
            .as_ref()
            .map(|d| d.log_file.as_str())
            .unwrap_or_else(|| log_path.to_str().unwrap_or("-"))
    );
    Ok(())
}

/// View or follow `<data_dir>/logs/daemon.log` (`vela-server logs [-n <N>] [-f]`).
pub fn logs_daemon(data_dir: &Path, lines: usize, follow: bool) -> Result<(), String> {
    let log_path = read_descriptor(data_dir)
        .map(|d| PathBuf::from(d.log_file))
        .unwrap_or_else(|| log_file_path(data_dir));

    let has_content = std::fs::metadata(&log_path)
        .map(|m| m.len() > 0)
        .unwrap_or(false);
    if !has_content {
        #[cfg(target_os = "linux")]
        {
            let svc = service::inspect(data_dir);
            if svc.installed {
                let mut cmd = std::process::Command::new("journalctl");
                cmd.args(["--user", "-u", "vela-server", "-n", &lines.to_string()]);
                if follow {
                    cmd.arg("-f");
                }
                if let Ok(status) = cmd.status() {
                    if status.success() {
                        return Ok(());
                    }
                }
                println!(
                    "Log file {} is empty. View systemd logs with: journalctl --user -u vela-server -n {lines}{}",
                    log_path.display(),
                    if follow { " -f" } else { "" }
                );
                return Ok(());
            }
        }
        if !follow {
            println!("No daemon logs yet at {}.", log_path.display());
            return Ok(());
        }
    }

    if log_path.is_file() {
        let tail = read_tail_lines(&log_path, lines)?;
        if !tail.is_empty() {
            let mut out = std::io::stdout().lock();
            if let Err(e) = out.write_all(tail.as_bytes()) {
                if e.kind() == std::io::ErrorKind::BrokenPipe {
                    return Ok(());
                }
            }
            if !tail.ends_with('\n') {
                let _ = writeln!(out);
            }
            let _ = out.flush();
        }
    }

    if !follow {
        return Ok(());
    }

    let mut pos = std::fs::metadata(&log_path).map(|m| m.len()).unwrap_or(0);
    loop {
        std::thread::sleep(Duration::from_millis(250));
        let Ok(meta) = std::fs::metadata(&log_path) else {
            continue;
        };
        // Follow across log rotation when the file shrinks.
        if meta.len() < pos {
            pos = 0;
        }
        if meta.len() > pos {
            if let Ok(mut f) = File::open(&log_path) {
                if f.seek(SeekFrom::Start(pos)).is_ok() {
                    let mut chunk = Vec::new();
                    if f.read_to_end(&mut chunk).is_ok() && !chunk.is_empty() {
                        pos += chunk.len() as u64;
                        if let Err(e) = std::io::stdout()
                            .write_all(&chunk)
                            .and_then(|_| std::io::stdout().flush())
                        {
                            if e.kind() == std::io::ErrorKind::BrokenPipe {
                                return Ok(());
                            }
                        }
                    }
                }
            }
        }
    }
}

fn read_log_since(path: &Path, offset: u64, max_lines: usize) -> String {
    let Ok(mut f) = File::open(path) else {
        return String::new();
    };
    let _ = f.seek(SeekFrom::Start(offset));
    let mut text = String::new();
    let _ = f.take(256 * 1024).read_to_string(&mut text);
    take_last_lines(&text, max_lines)
}

pub fn read_tail_lines(path: &Path, max_lines: usize) -> Result<String, String> {
    if max_lines == 0 {
        return Ok(String::new());
    }
    let mut f = File::open(path)
        .map_err(|e| format!("cannot open log file {}: {e}", path.display()))?;
    let len = f
        .metadata()
        .map_err(|e| format!("cannot stat log file {}: {e}", path.display()))?
        .len();
    let window = ((max_lines as u64).saturating_mul(512)).clamp(64 * 1024, 4 * 1024 * 1024);
    let start = len.saturating_sub(window);
    f.seek(SeekFrom::Start(start))
        .map_err(|e| format!("cannot seek log file: {e}"))?;
    let mut bytes = Vec::new();
    f.read_to_end(&mut bytes)
        .map_err(|e| format!("cannot read log file: {e}"))?;
    let text = String::from_utf8_lossy(&bytes);
    Ok(take_last_lines(&text, max_lines))
}

fn take_last_lines(text: &str, max_lines: usize) -> String {
    let all: Vec<&str> = text.lines().collect();
    let start = all.len().saturating_sub(max_lines);
    let slice = &all[start..];
    if slice.is_empty() {
        String::new()
    } else {
        format!("{}\n", slice.join("\n"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tempdir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "vlx-daemon-{tag}-{}-{}",
            std::process::id(),
            uuid::Uuid::new_v4().simple()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn control_password_is_64_alphanumeric_chars() {
        let pw1 = generate_control_password();
        let pw2 = generate_control_password();
        assert_eq!(pw1.len(), 64);
        assert!(pw1.chars().all(|c| c.is_ascii_alphanumeric()));
        assert_ne!(pw1, pw2);
    }

    #[test]
    fn daemon_lock_blocks_duplicate_instance_in_same_data_dir() {
        let dir = tempdir("lock");
        let lock1 = DaemonLock::acquire(&dir).expect("first lock should succeed");
        let err = match DaemonLock::acquire(&dir) {
            Ok(_) => panic!("second lock on the same data directory must fail"),
            Err(e) => e,
        };
        assert!(err.contains("already running"));
        drop(lock1);
        let _lock2 = DaemonLock::acquire(&dir).expect("lock should release on drop");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn descriptor_round_trips_owner_only_and_rejects_short_passwords() {
        let dir = tempdir("desc");
        let desc = DaemonDescriptor {
            pid: std::process::id(),
            version: "0.3.9".into(),
            commit: "abc1234".into(),
            started_at: 1765340000,
            mode: "relay".into(),
            control_port: 49152,
            control_password: generate_control_password(),
            log_file: dir.join("logs/daemon.log").to_string_lossy().into_owned(),
        };
        write_descriptor(&dir, &desc).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mode = std::fs::metadata(descriptor_path(&dir))
                .unwrap()
                .permissions()
                .mode();
            assert_eq!(mode & 0o777, 0o600);
        }
        assert_eq!(read_descriptor(&dir), Some(desc));

        // Short or non-alphanumeric passwords must be rejected.
        let mut bad = read_descriptor(&dir).unwrap();
        bad.control_password = "too-short".into();
        write_descriptor(&dir, &bad).unwrap();
        assert!(read_descriptor(&dir).is_none());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn loopback_daemon_endpoints_enforce_control_password_and_login_tokens() {
        let dir = tempdir("auth");
        let db = Db::open(&dir.join("vlx-term.db")).unwrap();
        let host = Arc::new(HeadlessHost::new(dir.clone(), db));
        let ctx = AppCtx::Headless(host);

        let control_pw = generate_control_password();
        let shutdown_called = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let reload_called = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let sc = Arc::clone(&shutdown_called);
        let rc = Arc::clone(&reload_called);

        let ctrl = Arc::new(DaemonControl {
            control_password: control_pw.clone(),
            on_health: Box::new(|_| json!({ "ok": true, "state": "running" })),
            on_reload: Box::new(move |_| {
                rc.store(true, std::sync::atomic::Ordering::SeqCst);
                Ok(json!({ "ok": true, "reloaded": true }))
            }),
            on_shutdown: Box::new(move || {
                sc.store(true, std::sync::atomic::Ordering::SeqCst);
            }),
            on_pairing: Box::new(|_, _| Ok(json!({ "ok": true }))),
        });

        let control_web = WebServer::new();
        let st = control_web
            .start_daemon_control(ctx.clone(), ctrl)
            .expect("control_web should start on 127.0.0.1:0");
        let port = st.port.unwrap();
        assert!(port > 0);

        let base = format!("http://127.0.0.1:{port}");
        // 1. Unauthenticated requests must be rejected with 401.
        for (method, path) in [
            ("GET", "/api/daemon/health"),
            ("POST", "/api/daemon/reload"),
            ("POST", "/api/daemon/shutdown"),
        ] {
            let err = ureq::request(method, &format!("{base}{path}")).call().unwrap_err();
            match err {
                ureq::Error::Status(code, _) => assert_eq!(code, 401, "{method} {path}"),
                other => panic!("expected 401 for {method} {path}, got {other:?}"),
            }
        }

        // 2. Wrong Bearer token must be rejected with 401.
        let wrong = ureq::get(&format!("{base}/api/daemon/health"))
            .set("Authorization", "Bearer wrong-secret")
            .call()
            .unwrap_err();
        match wrong {
            ureq::Error::Status(code, _) => assert_eq!(code, 401),
            other => panic!("expected 401, got {other:?}"),
        }

        // 3. Valid `Bearer <controlPassword>` succeeds on health, reload, and shutdown.
        let desc = DaemonDescriptor {
            pid: std::process::id(),
            version: crate::VERSION.into(),
            commit: crate::GIT_COMMIT.into(),
            started_at: 1,
            mode: "relay".into(),
            control_port: port,
            control_password: control_pw.clone(),
            log_file: String::new(),
        };
        let health = control_request(&desc, "GET", "/api/daemon/health", None, Duration::from_secs(3)).unwrap();
        assert_eq!(health["state"], "running");

        let reloaded = control_request(&desc, "POST", "/api/daemon/reload", None, Duration::from_secs(3)).unwrap();
        assert_eq!(reloaded["reloaded"], true);
        assert!(reload_called.load(std::sync::atomic::Ordering::SeqCst));

        // 4. Exchanging `controlPassword` via `/api/login` for an AuthState session token also authorizes `/api/daemon/health`.
        let login_resp: Value = serde_json::from_str(
            &ureq::post(&format!("{base}/api/login"))
                .set("Content-Type", "application/json")
                .send_string(&json!({ "password": control_pw }).to_string())
                .unwrap()
                .into_string()
                .unwrap(),
        )
        .unwrap();
        let session_tok = login_resp["token"].as_str().unwrap();
        let via_session: Value = serde_json::from_str(
            &ureq::get(&format!("{base}/api/daemon/health"))
                .set("Authorization", &format!("Bearer {session_tok}"))
                .call()
                .unwrap()
                .into_string()
                .unwrap(),
        )
        .unwrap();
        assert_eq!(via_session["ok"], true);

        // 5. Regular non-control `WebServer` instances must NOT expose `/api/daemon/*` (returns 404).
        let regular_web = WebServer::new();
        let reg_st = regular_web
            .start(
                ctx,
                StartAuth::Password("lan-pw".into()),
                Some(0),
                ServeMode::LoopbackHttp,
            )
            .unwrap();
        let reg_port = reg_st.port.unwrap();
        let reg_login: Value = serde_json::from_str(
            &ureq::post(&format!("http://127.0.0.1:{reg_port}/api/login"))
                .set("Content-Type", "application/json")
                .send_string(r#"{"password":"lan-pw"}"#)
                .unwrap()
                .into_string()
                .unwrap(),
        )
        .unwrap();
        let reg_tok = reg_login["token"].as_str().unwrap();
        let reg_err = ureq::post(&format!("http://127.0.0.1:{reg_port}/api/daemon/shutdown"))
            .set("Authorization", &format!("Bearer {reg_tok}"))
            .call()
            .unwrap_err();
        match reg_err {
            ureq::Error::Status(code, _) => assert_eq!(code, 404),
            other => panic!("expected 404 on regular WebServer, got {other:?}"),
        }

        let _ = control_request(&desc, "POST", "/api/daemon/shutdown", None, Duration::from_secs(3)).unwrap();
        assert!(shutdown_called.load(std::sync::atomic::Ordering::SeqCst));

        regular_web.stop();
        control_web.stop();
        let _ = std::fs::remove_dir_all(&dir);
    }
}
