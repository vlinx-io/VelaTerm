//! Typed CLI configuration view over SQLite `app_settings` (`vela-server config show|get|set|reset`).
//!
//! No `server-config.toml` is created: all persistent daemon and remote-access settings live in the single
//! SQLite `app_settings` table shared with the browser Remote Access panel, eliminating split-brain state.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use serde::Serialize;

use crate::command_core as core;
use crate::db::{repo, Db};
use crate::host::{AppCtx, HeadlessHost};
use crate::server_region::{self, Region};
use crate::web::{validate_pairing_host, BindChoice};

use super::daemon;
use super::output::{print_json, OutputMode};

/// Daemon serving modes stored under `server.mode` in `app_settings`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ServerMode {
    Relay,
    Web,
    Both,
}

impl ServerMode {
    pub fn parse(raw: &str) -> Result<Self, String> {
        match raw.trim().to_ascii_lowercase().as_str() {
            "relay" => Ok(Self::Relay),
            "web" => Ok(Self::Web),
            "both" => Ok(Self::Both),
            other => Err(format!(
                "invalid mode `{other}`: expected `relay`, `web`, or `both`"
            )),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Relay => "relay",
            Self::Web => "web",
            Self::Both => "both",
        }
    }

    pub fn includes_relay(self) -> bool {
        matches!(self, Self::Relay | Self::Both)
    }

    pub fn includes_web(self) -> bool {
        matches!(self, Self::Web | Self::Both)
    }
}

/// Resolve the server data directory according to the Phase 1 precedence order:
/// 1. Explicit `--data-dir` / `--home` CLI flag
/// 2. `VELA_DATA_DIR` environment variable
/// 3. `VELA_HOME` environment variable
/// 4. Platform data directory + `serve_identifier()` (`io.vlinx.vlxterm.server`)
pub fn resolve_server_data_dir(explicit: Option<&str>) -> Result<PathBuf, String> {
    if let Some(dir) = explicit.map(str::trim).filter(|s| !s.is_empty()) {
        return Ok(PathBuf::from(dir));
    }
    if let Ok(env_dir) = std::env::var("VELA_DATA_DIR") {
        let trimmed = env_dir.trim();
        if !trimmed.is_empty() {
            return Ok(PathBuf::from(trimmed));
        }
    }
    if let Ok(env_home) = std::env::var("VELA_HOME") {
        let trimmed = env_home.trim();
        if !trimmed.is_empty() {
            return Ok(PathBuf::from(trimmed));
        }
    }
    crate::resolve_data_dir(None, &crate::serve_identifier())
}

/// Ensure `data_dir` exists, open SQLite `vlx-term.db`, apply the saved or overridden region, and wrap in
/// an `AppCtx::Headless` without starting background listeners.
pub fn open_headless_ctx(data_dir: &Path, region_override: Option<Region>) -> Result<AppCtx, String> {
    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("cannot create data directory {}: {e}", data_dir.display()))?;
    let db = Db::open(&data_dir.join("vlx-term.db"))?;
    server_region::load(&db);
    crate::net_proxy::load(&db);
    if let Some(region) = region_override {
        server_region::set(region);
    }
    Ok(AppCtx::Headless(Arc::new(HeadlessHost::new(
        data_dir.to_path_buf(),
        db,
    ))))
}

/// Supported typed configuration keys exposed by `vela-server config`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConfigKey {
    Mode,
    Region,
    WebPort,
    WebBind,
    WebPairingHost,
    WebMirror,
    LogLevel,
}

impl ConfigKey {
    pub const ALL: [ConfigKey; 7] = [
        Self::Mode,
        Self::Region,
        Self::WebPort,
        Self::WebBind,
        Self::WebPairingHost,
        Self::WebMirror,
        Self::LogLevel,
    ];

    pub fn parse(raw: &str) -> Result<Self, String> {
        match raw.trim() {
            "mode" | "server.mode" => Ok(Self::Mode),
            "region" | "vlx-server-region" => Ok(Self::Region),
            "web.port" | "remoteAccess.port" => Ok(Self::WebPort),
            "web.bind" | "remoteAccess.bind" => Ok(Self::WebBind),
            "web.pairing_host" | "web.pairingHost" | "remoteAccess.pairingHost" => {
                Ok(Self::WebPairingHost)
            }
            "web.mirror" | "remoteAccess.mirror" => Ok(Self::WebMirror),
            "log.level" | "server.logLevel" => Ok(Self::LogLevel),
            other => Err(format!(
                "unknown configuration key `{other}` (valid keys: mode, region, web.port, web.bind, web.pairing_host, web.mirror, log.level)"
            )),
        }
    }

    pub fn cli_name(self) -> &'static str {
        match self {
            Self::Mode => "mode",
            Self::Region => "region",
            Self::WebPort => "web.port",
            Self::WebBind => "web.bind",
            Self::WebPairingHost => "web.pairing_host",
            Self::WebMirror => "web.mirror",
            Self::LogLevel => "log.level",
        }
    }

    pub fn db_key(self) -> &'static str {
        match self {
            Self::Mode => core::SERVER_MODE_KEY,
            Self::Region => server_region::SETTING_KEY,
            Self::WebPort => core::REMOTE_PORT_KEY,
            Self::WebBind => core::REMOTE_BIND_KEY,
            Self::WebPairingHost => core::REMOTE_PAIRING_HOST_KEY,
            Self::WebMirror => core::MIRROR_ENABLED_KEY,
            Self::LogLevel => core::SERVER_LOG_LEVEL_KEY,
        }
    }

    pub fn default_display(self) -> &'static str {
        match self {
            Self::Mode => "relay",
            Self::Region => "global",
            Self::WebPort => "8799",
            Self::WebBind => "all",
            Self::WebPairingHost => "",
            Self::WebMirror => "true",
            Self::LogLevel => "info",
        }
    }

    /// Normalize and validate a user-supplied string into the canonical value stored in `app_settings`.
    pub fn validate_for_db(self, raw: &str) -> Result<String, String> {
        let trimmed = raw.trim();
        match self {
            Self::Mode => Ok(ServerMode::parse(trimmed)?.as_str().to_string()),
            Self::Region => {
                let r = Region::parse(trimmed)
                    .ok_or_else(|| format!("invalid region `{trimmed}`: expected `global` or `cn`"))?;
                Ok(match r {
                    Region::Global => "global".to_string(),
                    Region::China => "cn".to_string(),
                })
            }
            Self::WebPort => {
                let port: u16 = trimmed
                    .parse()
                    .ok()
                    .filter(|&p| p > 0)
                    .ok_or_else(|| format!("invalid port `{trimmed}`: expected an integer between 1 and 65535"))?;
                Ok(port.to_string())
            }
            Self::WebBind => BindChoice::parse(trimmed)
                .map(|b| b.as_setting())
                .map_err(|_| {
                    format!("invalid bind value `{trimmed}`: use `all`, `loopback`, or a local IPv4 address")
                }),
            Self::WebPairingHost => validate_pairing_host(trimmed)
                .map(|opt| opt.unwrap_or_default())
                .map_err(|_| {
                    format!("invalid pairing host `{trimmed}`: use a host name, IPv4 address, or empty string")
                }),
            Self::WebMirror => match trimmed.to_ascii_lowercase().as_str() {
                "1" | "true" | "on" | "yes" => Ok("1".to_string()),
                "0" | "false" | "off" | "no" => Ok("0".to_string()),
                _ => Err(format!(
                    "invalid boolean `{trimmed}` for web.mirror: expected `true` or `false`"
                )),
            },
            Self::LogLevel => {
                let lower = trimmed.to_ascii_lowercase();
                if matches!(lower.as_str(), "error" | "warn" | "info" | "debug") {
                    Ok(lower)
                } else {
                    Err(format!(
                        "invalid log level `{trimmed}`: expected `error`, `warn`, `info`, or `debug`"
                    ))
                }
            }
        }
    }

    /// Format the effective value from raw `app_settings`.
    pub fn display_value(self, settings: &HashMap<String, String>) -> String {
        match (self, settings.get(self.db_key()).map(String::as_str)) {
            (Self::Mode, Some(v)) if matches!(v, "relay" | "web" | "both") => v.to_string(),
            (Self::Mode, _) => {
                // Backward compatibility: if `server.mode` was never explicitly stored, honor an existing
                // `remoteAccess.enabled == "1"` database by reporting `web` (or `both` when also linked).
                self.default_display().to_string()
            }
            (Self::Region, Some(v)) if Region::parse(v).is_some() => v.to_string(),
            (Self::WebPort, Some(v)) if v.trim().parse::<u16>().ok().is_some_and(|p| p > 0) => {
                v.trim().to_string()
            }
            (Self::WebBind, Some(v)) if !v.trim().is_empty() => BindChoice::parse(v)
                .map(|b| b.as_setting())
                .unwrap_or_else(|_| self.default_display().to_string()),
            (Self::WebPairingHost, Some(v)) => v.trim().to_string(),
            (Self::WebMirror, Some(v)) => {
                if v == "0" {
                    "false".to_string()
                } else {
                    "true".to_string()
                }
            }
            (Self::LogLevel, Some(v)) if matches!(v, "error" | "warn" | "info" | "debug") => {
                v.to_string()
            }
            _ => self.default_display().to_string(),
        }
    }
}

/// Effective configured `ServerMode` from `app_settings`.
pub fn effective_mode(ctx: &AppCtx, settings: &HashMap<String, String>) -> ServerMode {
    if let Some(explicit) = settings
        .get(core::SERVER_MODE_KEY)
        .and_then(|v| ServerMode::parse(v).ok())
    {
        return explicit;
    }
    let remote_enabled = settings.get(core::REMOTE_ENABLED_KEY).map(String::as_str) == Some("1")
        && settings
            .get(core::REMOTE_PASSWORD_HASH_KEY)
            .is_some_and(|h| !h.trim().is_empty());
    let has_link = crate::web::public_relay::local_summary(ctx).is_some();
    match (has_link, remote_enabled) {
        (true, true) => ServerMode::Both,
        (false, true) => ServerMode::Web,
        _ => ServerMode::Relay,
    }
}

/// Effective configured Web port (`remoteAccess.port` or default `8799`).
pub fn effective_web_port(settings: &HashMap<String, String>) -> u16 {
    settings
        .get(core::REMOTE_PORT_KEY)
        .and_then(|v| v.trim().parse::<u16>().ok())
        .filter(|&p| p > 0)
        .unwrap_or(8799)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigView {
    data_dir: String,
    database: String,
    values: serde_json::Map<String, serde_json::Value>,
    password_configured: bool,
}

fn build_view(ctx: &AppCtx, data_dir: &Path) -> Result<ConfigView, String> {
    let settings = core::get_app_settings(ctx)?;
    let mut values = serde_json::Map::new();
    for key in ConfigKey::ALL {
        let val = if key == ConfigKey::Mode && !settings.contains_key(core::SERVER_MODE_KEY) {
            effective_mode(ctx, &settings).as_str().to_string()
        } else {
            key.display_value(&settings)
        };
        values.insert(key.cli_name().to_string(), serde_json::Value::String(val));
    }
    let password_configured = settings
        .get(core::REMOTE_PASSWORD_HASH_KEY)
        .is_some_and(|h| !h.trim().is_empty());
    Ok(ConfigView {
        data_dir: data_dir.to_string_lossy().into_owned(),
        database: data_dir.join("vlx-term.db").to_string_lossy().into_owned(),
        values,
        password_configured,
    })
}

pub fn show(data_dir: &Path, region_override: Option<Region>, out: OutputMode) -> Result<(), String> {
    let ctx = open_headless_ctx(data_dir, region_override)?;
    let view = build_view(&ctx, data_dir)?;
    if out.json {
        return print_json(&view);
    }
    println!("Database:             {}", view.database);
    for key in ConfigKey::ALL {
        let name = key.cli_name();
        let val = view
            .values
            .get(name)
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let display = if val.is_empty() { "(none)" } else { val };
        println!("{:<21} {}", format!("{name}:"), display);
    }
    println!(
        "web.password:         {}",
        if view.password_configured {
            "configured (Argon2id)"
        } else {
            "not set (run `vela-server password set`)"
        }
    );
    Ok(())
}

pub fn get(
    data_dir: &Path,
    region_override: Option<Region>,
    raw_key: &str,
    out: OutputMode,
) -> Result<(), String> {
    let key = ConfigKey::parse(raw_key)?;
    let ctx = open_headless_ctx(data_dir, region_override)?;
    let settings = core::get_app_settings(&ctx)?;
    let value = if key == ConfigKey::Mode && !settings.contains_key(core::SERVER_MODE_KEY) {
        effective_mode(&ctx, &settings).as_str().to_string()
    } else {
        key.display_value(&settings)
    };
    if out.json {
        return print_json(&serde_json::json!({
            "key": key.cli_name(),
            "dbKey": key.db_key(),
            "value": value,
        }));
    }
    println!("{value}");
    Ok(())
}

pub fn set(
    data_dir: &Path,
    region_override: Option<Region>,
    raw_key: &str,
    raw_value: &str,
    out: OutputMode,
) -> Result<(), String> {
    let key = ConfigKey::parse(raw_key)?;
    let normalized = key.validate_for_db(raw_value)?;
    let ctx = open_headless_ctx(data_dir, region_override)?;
    let mut entries = HashMap::from([(key.db_key().to_string(), normalized.clone())]);
    // Keep `remoteAccess.enabled` coherent when switching `server.mode` so the browser Remote Access panel
    // reflects the persisted mode accurately.
    if key == ConfigKey::Mode {
        let mode = ServerMode::parse(&normalized)?;
        entries.insert(
            core::REMOTE_ENABLED_KEY.to_string(),
            if mode.includes_web() { "1" } else { "0" }.to_string(),
        );
    }
    core::set_app_settings(&ctx, entries)?;
    drop(ctx);

    let reloaded = daemon::try_reload_running(data_dir).is_some_and(|r| r.is_ok());
    let shown = key.display_value(&HashMap::from([(key.db_key().to_string(), normalized)]));
    if out.json {
        return print_json(&serde_json::json!({
            "ok": true,
            "key": key.cli_name(),
            "value": shown,
            "reloaded": reloaded,
        }));
    }
    out.say(&format!(
        "Updated {} = {}{}",
        key.cli_name(),
        if shown.is_empty() { "(none)" } else { &shown },
        if reloaded { " (reloaded running daemon)" } else { "" }
    ));
    Ok(())
}

pub fn reset(
    data_dir: &Path,
    region_override: Option<Region>,
    raw_key: &str,
    out: OutputMode,
) -> Result<(), String> {
    let key = ConfigKey::parse(raw_key)?;
    let ctx = open_headless_ctx(data_dir, region_override)?;
    {
        let conn = ctx.db().conn.lock().unwrap();
        conn.execute(
            "DELETE FROM app_settings WHERE key = ?1",
            rusqlite::params![key.db_key()],
        )
        .map_err(|e| format!("failed to reset configuration key: {e}"))?;
        if key == ConfigKey::Mode {
            let _ = repo::set_app_settings(
                &conn,
                &HashMap::from([(core::REMOTE_ENABLED_KEY.to_string(), "0".to_string())]),
            );
        }
    }
    if key == ConfigKey::Region {
        server_region::set(Region::Global);
    }
    drop(ctx);

    let reloaded = daemon::try_reload_running(data_dir).is_some_and(|r| r.is_ok());
    if out.json {
        return print_json(&serde_json::json!({
            "ok": true,
            "key": key.cli_name(),
            "value": key.default_display(),
            "reloaded": reloaded,
        }));
    }
    out.say(&format!(
        "Reset {} to default ({}){}",
        key.cli_name(),
        if key.default_display().is_empty() {
            "none"
        } else {
            key.default_display()
        },
        if reloaded { " (reloaded running daemon)" } else { "" }
    ));
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn config_keys_validate_and_round_trip_through_sqlite() {
        let dir = std::env::temp_dir().join(format!(
            "vlx-server-cfg-{}-{}",
            std::process::id(),
            uuid::Uuid::new_v4().simple()
        ));
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: false,
        };
        set(&dir, None, "mode", "both", quiet).unwrap();
        set(&dir, None, "region", "cn", quiet).unwrap();
        set(&dir, None, "web.port", "18799", quiet).unwrap();
        set(&dir, None, "web.bind", "loopback", quiet).unwrap();
        set(&dir, None, "web.pairing_host", "dev.example.com", quiet).unwrap();
        set(&dir, None, "web.mirror", "false", quiet).unwrap();
        set(&dir, None, "log.level", "debug", quiet).unwrap();

        let ctx = open_headless_ctx(&dir, None).unwrap();
        let settings = core::get_app_settings(&ctx).unwrap();
        assert_eq!(ConfigKey::Mode.display_value(&settings), "both");
        assert_eq!(ConfigKey::Region.display_value(&settings), "cn");
        assert_eq!(ConfigKey::WebPort.display_value(&settings), "18799");
        assert_eq!(ConfigKey::WebBind.display_value(&settings), "loopback");
        assert_eq!(ConfigKey::WebPairingHost.display_value(&settings), "dev.example.com");
        assert_eq!(ConfigKey::WebMirror.display_value(&settings), "false");
        assert_eq!(ConfigKey::LogLevel.display_value(&settings), "debug");
        drop(ctx);

        assert!(set(&dir, None, "mode", "invalid", quiet).is_err());
        assert!(set(&dir, None, "region", "us-west", quiet).is_err());
        assert!(set(&dir, None, "web.port", "0", quiet).is_err());
        assert!(set(&dir, None, "web.bind", "::1", quiet).is_err());

        reset(&dir, None, "web.port", quiet).unwrap();
        let ctx = open_headless_ctx(&dir, None).unwrap();
        let settings = core::get_app_settings(&ctx).unwrap();
        assert_eq!(ConfigKey::WebPort.display_value(&settings), "8799");
        drop(ctx);
        // Reset region back to global so sibling tests in this process see default region.
        server_region::set(Region::Global);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
