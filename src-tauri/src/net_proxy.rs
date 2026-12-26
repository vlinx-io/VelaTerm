//! Configurable outbound HTTP/HTTPS proxy with loopback safety, `no_proxy` rules, and OS system-proxy fallback.
//!
//! Stored in `app_settings` under `vlx-network-proxy` as compact JSON (`{"url":"...","noProxy":"..."}`, or
//! empty string when unset) so desktop, Electron, and web shells share one preference. The active setting is
//! mirrored in a process-wide `RwLock` loaded once at startup and updated live by `set_app_settings`.
//!
//! Resolution order for a target URL:
//! 1. Loopback hosts (`localhost`, `127.0.0.0/8`, `::1`, `0.0.0.0`, `*.localhost`) ALWAYS bypass any proxy.
//! 2. Explicit app setting (`ProxySettings.url`), unless the target matches `ProxySettings.no_proxy`.
//! 3. Process environment (`HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY`), unless matched by `NO_PROXY` or
//!    `ProxySettings.no_proxy`.
//! 4. OS system proxy (macOS `scutil --proxy` / Windows `Internet Settings`), cached briefly, unless matched
//!    by OS bypass rules or `ProxySettings.no_proxy`.

use serde::{Deserialize, Serialize};
use std::sync::{Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant};

use crate::db::{repo, Db};

/// app_settings / localStorage key storing JSON `{"url":"...","noProxy":"..."}` (or empty string when unset).
pub const SETTING_KEY: &str = "vlx-network-proxy";

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProxySettings {
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub no_proxy: String,
}

impl ProxySettings {
    /// Parse and validate a stored or user-submitted JSON setting string.
    /// Empty input resets to defaults (no explicit proxy).
    pub fn parse(raw: &str) -> Result<Self, String> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Ok(Self::default());
        }
        let parsed: ProxySettings =
            serde_json::from_str(trimmed).map_err(|_| "Invalid network proxy settings".to_string())?;
        let url = validate_proxy_url(&parsed.url)?;
        let no_proxy = validate_no_proxy(&parsed.no_proxy)?;
        Ok(Self { url, no_proxy })
    }

    /// Canonical string written to `app_settings`; empty when both fields are blank.
    pub fn to_setting(&self) -> String {
        if self.url.is_empty() && self.no_proxy.is_empty() {
            String::new()
        } else {
            serde_json::to_string(self).unwrap_or_default()
        }
    }
}

fn validate_proxy_url(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    if trimmed.chars().any(|c| c.is_control()) {
        return Err("Invalid proxy URL".into());
    }
    let parsed = url::Url::parse(trimmed).map_err(|_| "Invalid proxy URL".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Proxy URL must start with http:// or https://".into());
    }
    if parsed.host_str().is_none_or(str::is_empty) {
        return Err("Proxy URL must include a host".into());
    }
    Ok(trimmed.to_string())
}

fn validate_no_proxy(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    if trimmed.chars().any(|c| c.is_control() && c != '\n' && c != '\r' && c != '\t') {
        return Err("Invalid no-proxy list".into());
    }
    let items: Vec<&str> = trimmed
        .split(|c| matches!(c, ',' | '\n' | '\r' | ';'))
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .collect();
    Ok(items.join(", "))
}

static CURRENT: OnceLock<RwLock<ProxySettings>> = OnceLock::new();

fn store() -> &'static RwLock<ProxySettings> {
    CURRENT.get_or_init(|| RwLock::new(ProxySettings::default()))
}

/// Active proxy settings snapshot. Pure memory read; safe on any thread.
pub fn current() -> ProxySettings {
    store().read().map(|g| g.clone()).unwrap_or_default()
}

pub fn set(settings: ProxySettings) {
    if let Ok(mut g) = store().write() {
        *g = settings;
    }
}

/// Load the saved proxy preference after SQLite opens. Missing or invalid rows fall back to default.
pub fn load(db: &Db) {
    let Ok(conn) = db.conn.lock() else { return };
    if let Some(raw) = repo::get_app_settings(&conn)
        .ok()
        .and_then(|map| map.get(SETTING_KEY).cloned())
    {
        if let Ok(parsed) = ProxySettings::parse(&raw) {
            set(parsed);
        }
    }
}

/// Whether `host` refers to the local machine (always kept on a direct connection).
pub fn is_loopback_host(host: &str) -> bool {
    let h = host.trim().trim_start_matches('[').trim_end_matches(']').to_ascii_lowercase();
    h == "localhost"
        || h.ends_with(".localhost")
        || h == "::1"
        || h == "0.0.0.0"
        || h == "127.0.0.1"
        || h.starts_with("127.")
}

/// Whether `(host, port)` matches any rule in a comma/whitespace-separated `no_proxy` list.
pub fn matches_no_proxy(host: &str, port: Option<u16>, rules: &str) -> bool {
    let h = host.trim().trim_start_matches('[').trim_end_matches(']').to_ascii_lowercase();
    if h.is_empty() || rules.trim().is_empty() {
        return false;
    }
    for raw_rule in rules.split(|c| matches!(c, ',' | '\n' | '\r' | ';' | ' ' | '\t')) {
        let rule = raw_rule.trim().to_ascii_lowercase();
        if rule.is_empty() {
            continue;
        }
        if rule == "*" {
            return true;
        }
        // Split optional `:port` suffix when not a bare IPv6 literal.
        let (pattern, rule_port) = split_rule_host_port(&rule);
        if let Some(rp) = rule_port {
            if port != Some(rp) {
                continue;
            }
        }
        let pat = pattern.trim_start_matches('[').trim_end_matches(']');
        if pat.is_empty() {
            continue;
        }
        if let Some(suffix) = pat.strip_prefix("*.") {
            if h == suffix || h.ends_with(&format!(".{suffix}")) {
                return true;
            }
        } else if let Some(suffix) = pat.strip_prefix('.') {
            if h == suffix || h.ends_with(pat) {
                return true;
            }
        } else if h == pat || h.ends_with(&format!(".{pat}")) {
            return true;
        }
    }
    false
}

fn split_rule_host_port(rule: &str) -> (&str, Option<u16>) {
    if let Some(rest) = rule.strip_prefix('[') {
        if let Some((host, after)) = rest.split_once(']') {
            let port = after.strip_prefix(':').and_then(|p| p.parse::<u16>().ok());
            return (host, port);
        }
        return (rule, None);
    }
    // Only split on `:` when there is a single colon (otherwise it is a bare IPv6 literal).
    if rule.matches(':').count() == 1 {
        if let Some((host, port_s)) = rule.split_once(':') {
            if let Ok(p) = port_s.parse::<u16>() {
                return (host, Some(p));
            }
        }
    }
    (rule, None)
}

#[derive(Clone, Debug, Default)]
struct SystemProxy {
    http: Option<String>,
    https: Option<String>,
    exceptions: String,
}

const SYSTEM_PROXY_TTL: Duration = Duration::from_secs(30);

fn cached_system_proxy() -> Option<SystemProxy> {
    static CACHE: OnceLock<Mutex<(Instant, Option<SystemProxy>)>> = OnceLock::new();
    let lock = CACHE.get_or_init(|| {
        Mutex::new((Instant::now() - SYSTEM_PROXY_TTL - Duration::from_secs(1), None))
    });
    let Ok(mut guard) = lock.lock() else { return None };
    if guard.0.elapsed() < SYSTEM_PROXY_TTL {
        return guard.1.clone();
    }
    let fresh = probe_system_proxy();
    *guard = (Instant::now(), fresh.clone());
    fresh
}

#[cfg(target_os = "macos")]
fn probe_system_proxy() -> Option<SystemProxy> {
    let out = crate::host::command("/usr/sbin/scutil")
        .arg("--proxy")
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    parse_macos_scutil_proxy(&text)
}

#[cfg(any(target_os = "macos", test))]
fn parse_macos_scutil_proxy(text: &str) -> Option<SystemProxy> {
    let mut http_enable = false;
    let mut http_host = None::<String>;
    let mut http_port = None::<u16>;
    let mut https_enable = false;
    let mut https_host = None::<String>;
    let mut https_port = None::<u16>;
    let mut in_exceptions = false;
    let mut exceptions = Vec::new();

    for raw in text.lines() {
        let line = raw.trim();
        if in_exceptions {
            if line == "}" {
                in_exceptions = false;
                continue;
            }
            if let Some((_, val)) = line.split_once(':') {
                let entry = val.trim();
                if !entry.is_empty() {
                    exceptions.push(entry.to_string());
                }
            }
            continue;
        }
        if line.starts_with("ExceptionsList") && line.contains('{') {
            in_exceptions = true;
            continue;
        }
        let Some((k, v)) = line.split_once(':') else { continue };
        let key = k.trim();
        let val = v.trim();
        match key {
            "HTTPEnable" => http_enable = val == "1",
            "HTTPProxy" if !val.is_empty() => http_host = Some(val.to_string()),
            "HTTPPort" => http_port = val.parse::<u16>().ok(),
            "HTTPSEnable" => https_enable = val == "1",
            "HTTPSProxy" if !val.is_empty() => https_host = Some(val.to_string()),
            "HTTPSPort" => https_port = val.parse::<u16>().ok(),
            _ => {}
        }
    }

    let format_url = |enabled: bool, host: Option<String>, port: Option<u16>| -> Option<String> {
        if !enabled {
            return None;
        }
        let h = host?;
        let raw = if h.starts_with("http://") || h.starts_with("https://") {
            h
        } else if let Some(p) = port {
            format!("http://{h}:{p}")
        } else {
            format!("http://{h}")
        };
        validate_proxy_url(&raw).ok().filter(|s| !s.is_empty())
    };

    let http = format_url(http_enable, http_host, http_port);
    let https = format_url(https_enable, https_host, https_port);
    if http.is_none() && https.is_none() {
        return None;
    }
    Some(SystemProxy {
        http,
        https,
        exceptions: exceptions.join(", "),
    })
}

#[cfg(target_os = "windows")]
fn probe_system_proxy() -> Option<SystemProxy> {
    let out = crate::host::command("reg")
        .args([
            "query",
            r"HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings",
        ])
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    parse_windows_reg_proxy(&text)
}

#[cfg(any(target_os = "windows", test))]
fn parse_windows_reg_proxy(text: &str) -> Option<SystemProxy> {
    let mut enabled = false;
    let mut server = None::<String>;
    let mut overrides = String::new();
    for raw in text.lines() {
        let parts: Vec<&str> = raw.split_whitespace().collect();
        if parts.len() < 3 {
            continue;
        }
        match parts[0] {
            "ProxyEnable" => enabled = parts[2] == "0x1" || parts[2] == "1",
            "ProxyServer" => server = Some(parts[2..].join(" ")),
            "ProxyOverride" => overrides = parts[2..].join(" ").replace("<local>", "localhost"),
            _ => {}
        }
    }
    if !enabled {
        return None;
    }
    let server = server?;
    let mut http = None;
    let mut https = None;
    if server.contains('=') {
        for item in server.split(';') {
            let Some((scheme, addr)) = item.split_once('=') else { continue };
            let url = if addr.contains("://") { addr.to_string() } else { format!("http://{addr}") };
            if let Ok(valid) = validate_proxy_url(&url) {
                if !valid.is_empty() {
                    if scheme.eq_ignore_ascii_case("http") {
                        http = Some(valid);
                    } else if scheme.eq_ignore_ascii_case("https") {
                        https = Some(valid);
                    }
                }
            }
        }
    } else {
        let url = if server.contains("://") { server } else { format!("http://{server}") };
        if let Ok(valid) = validate_proxy_url(&url) {
            if !valid.is_empty() {
                http = Some(valid.clone());
                https = Some(valid);
            }
        }
    }
    if http.is_none() && https.is_none() {
        return None;
    }
    Some(SystemProxy { http, https, exceptions: overrides })
}

#[cfg(not(any(target_os = "macos", target_os = "windows")))]
fn probe_system_proxy() -> Option<SystemProxy> {
    None
}

fn env_proxy_for(scheme: &str) -> Option<String> {
    let keys: &[&str] = if scheme.eq_ignore_ascii_case("https") {
        &["HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"]
    } else {
        &["HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy"]
    };
    for key in keys {
        if let Ok(val) = std::env::var(key) {
            if let Ok(valid) = validate_proxy_url(&val) {
                if !valid.is_empty() {
                    return Some(valid);
                }
            }
        }
    }
    None
}

fn env_no_proxy() -> String {
    std::env::var("NO_PROXY")
        .or_else(|_| std::env::var("no_proxy"))
        .unwrap_or_default()
}

/// Resolve the outbound proxy URL (if any) to use for `target_url`.
/// Loopback addresses and hosts matching `no_proxy` always return `None` (direct connection).
pub fn proxy_url_for(target_url: &str) -> Option<String> {
    let parsed = url::Url::parse(target_url).ok();
    let scheme = parsed.as_ref().map(|u| u.scheme()).unwrap_or("https");
    let host = parsed.as_ref().and_then(|u| u.host_str()).unwrap_or("");
    let port = parsed.as_ref().and_then(|u| u.port_or_known_default());

    if is_loopback_host(host) {
        return None;
    }

    let cfg = current();
    if matches_no_proxy(host, port, &cfg.no_proxy) {
        return None;
    }
    if !cfg.url.is_empty() {
        return Some(cfg.url);
    }

    // Fall back to standard environment variables when no app-level proxy is configured.
    let env_bypass = env_no_proxy();
    if matches_no_proxy(host, port, &env_bypass) {
        return None;
    }
    if let Some(env_p) = env_proxy_for(scheme) {
        return Some(env_p);
    }

    // Finally fall back to OS system proxy (important for GUI apps launched without shell proxy env).
    if let Some(sys) = cached_system_proxy() {
        if matches_no_proxy(host, port, &sys.exceptions) {
            return None;
        }
        return if scheme.eq_ignore_ascii_case("https") {
            sys.https.or(sys.http)
        } else {
            sys.http.or(sys.https)
        };
    }

    None
}

/// Construct a `ureq::AgentBuilder` configured with the effective proxy (or direct connection) for `target_url`.
pub fn ureq_builder_for(target_url: &str) -> ureq::AgentBuilder {
    let mut builder = ureq::AgentBuilder::new().try_proxy_from_env(false);
    if let Some(proxy_url) = proxy_url_for(target_url) {
        if let Ok(proxy) = ureq::Proxy::new(&proxy_url) {
            builder = builder.proxy(proxy);
        }
    }
    builder
}

/// Shorthand for a GET request routed through the effective proxy for `url`.
pub fn ureq_get(url: &str) -> ureq::Request {
    ureq_builder_for(url).build().get(url)
}

/// Shorthand for a POST request routed through the effective proxy for `url`.
pub fn ureq_post(url: &str) -> ureq::Request {
    ureq_builder_for(url).build().post(url)
}

/// Shorthand for an arbitrary HTTP request routed through the effective proxy for `url`.
pub fn ureq_request(method: &str, url: &str) -> ureq::Request {
    ureq_builder_for(url).build().request(method, url)
}

/// Dial an outbound WebSocket, tunneling through an HTTP `CONNECT` proxy when `proxy_url_for`
/// resolves one for the target URL. Loopback hosts and `no_proxy` rules always dial directly.
pub async fn connect_websocket(
    request: tokio_tungstenite::tungstenite::handshake::client::Request,
) -> Result<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
    String,
> {
    let raw_url = request.uri().to_string();
    let probe_url = if let Some(rest) = raw_url.strip_prefix("wss://") {
        format!("https://{rest}")
    } else if let Some(rest) = raw_url.strip_prefix("ws://") {
        format!("http://{rest}")
    } else {
        raw_url.clone()
    };
    let Some(proxy_url) = proxy_url_for(&probe_url) else {
        return tokio_tungstenite::connect_async(request)
            .await
            .map(|(socket, _)| socket)
            .map_err(|e| e.to_string());
    };
    connect_websocket_via_proxy(request, &proxy_url).await
}

async fn connect_websocket_via_proxy(
    request: tokio_tungstenite::tungstenite::handshake::client::Request,
    proxy_url: &str,
) -> Result<
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
    String,
> {
    use base64::Engine;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    let parsed_proxy = url::Url::parse(proxy_url).map_err(|_| "Invalid proxy URL".to_string())?;
    let proxy_host = parsed_proxy
        .host_str()
        .filter(|h| !h.is_empty())
        .ok_or("Proxy URL is missing a host")?;
    let proxy_port = parsed_proxy
        .port_or_known_default()
        .ok_or("Proxy URL is missing a port")?;

    let target_host = request
        .uri()
        .host()
        .ok_or("WebSocket URL is missing a host")?
        .to_string();
    let target_port = request.uri().port_u16().unwrap_or_else(|| {
        if request.uri().scheme_str() == Some("wss") {
            443
        } else {
            80
        }
    });
    let authority = if target_host.contains(':') && !target_host.starts_with('[') {
        format!("[{target_host}]:{target_port}")
    } else {
        format!("{target_host}:{target_port}")
    };

    let mut stream = tokio::time::timeout(
        Duration::from_secs(15),
        tokio::net::TcpStream::connect((proxy_host, proxy_port)),
    )
    .await
    .map_err(|_| "Timed out connecting to proxy".to_string())?
    .map_err(|e| format!("Failed to connect to proxy: {e}"))?;

    let mut connect_req = format!("CONNECT {authority} HTTP/1.1\r\nHost: {authority}\r\n");
    if !parsed_proxy.username().is_empty() || parsed_proxy.password().is_some() {
        let raw_creds = format!(
            "{}:{}",
            parsed_proxy.username(),
            parsed_proxy.password().unwrap_or("")
        );
        let encoded = base64::engine::general_purpose::STANDARD.encode(raw_creds.as_bytes());
        connect_req.push_str(&format!("Proxy-Authorization: Basic {encoded}\r\n"));
    }
    connect_req.push_str("\r\n");

    tokio::time::timeout(Duration::from_secs(15), stream.write_all(connect_req.as_bytes()))
        .await
        .map_err(|_| "Timed out writing proxy CONNECT request".to_string())?
        .map_err(|e| format!("Failed writing proxy CONNECT request: {e}"))?;

    let mut buf = Vec::with_capacity(512);
    let mut byte = [0u8; 1];
    loop {
        if buf.len() >= 8192 {
            return Err("Proxy response header too large".into());
        }
        let n = tokio::time::timeout(Duration::from_secs(15), stream.read(&mut byte))
            .await
            .map_err(|_| "Timed out reading proxy response".to_string())?
            .map_err(|e| format!("Failed reading proxy response: {e}"))?;
        if n == 0 {
            return Err("Proxy closed connection before completing CONNECT".into());
        }
        buf.push(byte[0]);
        if buf.ends_with(b"\r\n\r\n") {
            break;
        }
    }
    let header_text = String::from_utf8_lossy(&buf);
    let status_line = header_text.lines().next().unwrap_or("");
    let status_ok = status_line
        .split_whitespace()
        .nth(1)
        .is_some_and(|code| code == "200");
    if !status_ok {
        return Err(format!("Proxy rejected CONNECT tunnel: {status_line}"));
    }

    tokio_tungstenite::client_async_tls_with_config(request, stream, None, None)
        .await
        .map(|(socket, _)| socket)
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_validates_proxy_settings() {
        assert_eq!(ProxySettings::parse("").unwrap(), ProxySettings::default());
        let ok = ProxySettings::parse(r#"{"url":" http://127.0.0.1:7890 ","noProxy":"localhost, .corp.local\n10.0.0.1"}"#).unwrap();
        assert_eq!(ok.url, "http://127.0.0.1:7890");
        assert_eq!(ok.no_proxy, "localhost, .corp.local, 10.0.0.1");

        assert!(ProxySettings::parse(r#"{"url":"ftp://bad"}"#).is_err());
        assert!(ProxySettings::parse(r#"{"url":"not-a-url"}"#).is_err());
        assert!(ProxySettings::parse("not json").is_err());
    }

    #[test]
    fn loopback_hosts_always_bypass_proxy() {
        assert!(is_loopback_host("localhost"));
        assert!(is_loopback_host("LOCALHOST"));
        assert!(is_loopback_host("foo.localhost"));
        assert!(is_loopback_host("127.0.0.1"));
        assert!(is_loopback_host("127.0.0.2"));
        assert!(is_loopback_host("::1"));
        assert!(is_loopback_host("[::1]"));
        assert!(!is_loopback_host("velaterm.com"));
        assert!(!is_loopback_host("10.0.0.1"));
    }

    #[test]
    fn no_proxy_matching_handles_wildcards_suffixes_and_ports() {
        let rules = "localhost, .internal.corp, *.example.org, api.test:8443, 192.168.1.10";
        assert!(matches_no_proxy("svc.internal.corp", Some(443), rules));
        assert!(matches_no_proxy("internal.corp", Some(443), rules));
        assert!(matches_no_proxy("sub.example.org", Some(443), rules));
        assert!(matches_no_proxy("api.test", Some(8443), rules));
        assert!(!matches_no_proxy("api.test", Some(443), rules));
        assert!(matches_no_proxy("192.168.1.10", Some(80), rules));
        assert!(!matches_no_proxy("downloads.claude.ai", Some(443), rules));
        assert!(matches_no_proxy("anything.com", Some(443), "*"));
    }

    #[test]
    fn parses_macos_scutil_proxy_output() {
        let sample = "\
<dictionary> {
  ExceptionsList : <array> {
    0 : *.local
    1 : 169.254/16
  }
  HTTPEnable : 1
  HTTPPort : 7890
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 1
  HTTPSPort : 7890
  HTTPSProxy : 127.0.0.1
}
";
        let sys = parse_macos_scutil_proxy(sample).unwrap();
        assert_eq!(sys.http.as_deref(), Some("http://127.0.0.1:7890"));
        assert_eq!(sys.https.as_deref(), Some("http://127.0.0.1:7890"));
        assert!(matches_no_proxy("printer.local", Some(80), &sys.exceptions));
    }

    #[test]
    fn parses_windows_reg_proxy_output() {
        let sample = "\
HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings
    ProxyEnable    REG_DWORD    0x1
    ProxyServer    REG_SZ    127.0.0.1:7890
    ProxyOverride    REG_SZ    localhost;127.*;<local>
";
        let sys = parse_windows_reg_proxy(sample).unwrap();
        assert_eq!(sys.http.as_deref(), Some("http://127.0.0.1:7890"));
        assert_eq!(sys.https.as_deref(), Some("http://127.0.0.1:7890"));
        assert!(matches_no_proxy("localhost", Some(80), &sys.exceptions));
    }

    #[test]
    fn explicit_setting_proxies_outbound_but_skips_loopback_and_no_proxy() {
        let prev = current();
        set(ProxySettings {
            url: "http://127.0.0.1:7890".into(),
            no_proxy: ".corp.local".into(),
        });
        assert_eq!(proxy_url_for("https://downloads.claude.ai/release").as_deref(), Some("http://127.0.0.1:7890"));
        assert_eq!(proxy_url_for("http://127.0.0.1:18110/health"), None);
        assert_eq!(proxy_url_for("http://localhost:8080/hook"), None);
        assert_eq!(proxy_url_for("https://git.corp.local/api"), None);
        set(prev);
    }

    #[test]
    fn connect_websocket_tunnels_through_http_connect_proxy() {
        use futures_util::{SinkExt, StreamExt};
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        use tokio_tungstenite::tungstenite::client::IntoClientRequest;
        use tokio_tungstenite::tungstenite::Message;

        let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
        rt.block_on(async {
            // Start a local echo WebSocket server.
            let ws_listener = tokio::net::TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
            let ws_port = ws_listener.local_addr().unwrap().port();
            tokio::spawn(async move {
                if let Ok((stream, _)) = ws_listener.accept().await {
                    let mut ws = tokio_tungstenite::accept_async(stream).await.unwrap();
                    if let Some(Ok(Message::Text(t))) = ws.next().await {
                        let _ = ws.send(Message::Text(format!("echo:{t}"))).await;
                    }
                }
            });

            // Start a minimal HTTP CONNECT proxy on IPv4 loopback.
            let proxy_listener = tokio::net::TcpListener::bind(("127.0.0.1", 0)).await.unwrap();
            let proxy_port = proxy_listener.local_addr().unwrap().port();
            let saw_connect = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
            let saw_connect_srv = saw_connect.clone();
            tokio::spawn(async move {
                if let Ok((mut client, _)) = proxy_listener.accept().await {
                    let mut buf = Vec::new();
                    let mut byte = [0u8; 1];
                    while !buf.ends_with(b"\r\n\r\n") {
                        if client.read(&mut byte).await.unwrap_or(0) == 0 {
                            return;
                        }
                        buf.push(byte[0]);
                    }
                    let req = String::from_utf8_lossy(&buf);
                    if req.starts_with(&format!("CONNECT 127.0.0.1:{ws_port} HTTP/1.1")) {
                        saw_connect_srv.store(true, std::sync::atomic::Ordering::SeqCst);
                        client
                            .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
                            .await
                            .unwrap();
                        let mut upstream = tokio::net::TcpStream::connect(("127.0.0.1", ws_port))
                            .await
                            .unwrap();
                        let _ = tokio::io::copy_bidirectional(&mut client, &mut upstream).await;
                    }
                }
            });

            let request = format!("ws://127.0.0.1:{ws_port}/ws")
                .into_client_request()
                .unwrap();
            let mut ws = connect_websocket_via_proxy(
                request,
                &format!("http://127.0.0.1:{proxy_port}"),
            )
            .await
            .unwrap();
            ws.send(Message::Text("hello".into())).await.unwrap();
            let reply = ws.next().await.unwrap().unwrap();
            assert_eq!(reply, Message::Text("echo:hello".into()));
            assert!(saw_connect.load(std::sync::atomic::Ordering::SeqCst));
        });
    }
}
