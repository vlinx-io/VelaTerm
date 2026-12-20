//! Account usage for Claude, Grok Build, ZCode and Antigravity subscription plans.
//!
//! - **Claude**: Anthropic `oauth/usage` (five-hour / weekly windows). Credentials come from the Claude
//!   Code keychain item or `~/.claude/.credentials.json`.
//! - **Grok**: `cli-chat-proxy.grok.com/v1/billing?format=credits` SuperGrok weekly usage pool
//!   (same source as Grok Build `/usage`). Tokens come from `~/.grok/auth.json` (OIDC); expired
//!   access tokens are refreshed via `auth.x.ai/oauth2/token`.
//! - **ZCode**: the GLM Coding Plan quota at `<platform>/api/monitor/usage/quota/limit` (five-hour and weekly
//!   windows), authorized by the plan's API key that `zcode login` saved; see `agent::zcode_account`.
//! - **Antigravity**: the installed `agy` CLI's own `-p /usage --output-format json` answer, quota buckets
//!   grouped by model family (window, remaining fraction, reset time). The CLI handles sign-in, token
//!   refresh and project lookup itself, so nothing here touches its OAuth token.
//!
//! The Claude and Grok endpoints are rate-limited or network-bound, so process-wide TTL caches sit under the poller's
//! interval to absorb repeated manual clicks. A failed request is reported as `FetchError`; keeping the
//! last good reading is `usage_store`'s job, so nothing here hides a failure behind cached data.

use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// One usage window, such as five hours or seven days.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UsageWindow {
    /// Utilization percentage from 0 to 100.
    pub utilization: f64,
    /// Optional ISO 8601 reset timestamp.
    pub resets_at: Option<String>,
}

/// Account-wide Claude usage snapshot, independent of a session.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeUsage {
    /// Five-hour rolling window.
    pub five_hour: Option<UsageWindow>,
    /// Seven-day total rolling window.
    pub seven_day: Option<UsageWindow>,
    /// Optional seven-day Opus-specific quota available on some plans.
    pub seven_day_opus: Option<UsageWindow>,
    /// Per-model weekly quotas from the `limits` array (for example Fable). Defaults to empty so
    /// snapshots persisted before this field existed still deserialize.
    #[serde(default)]
    pub model_weekly: Vec<ModelWindow>,
}

/// A weekly quota scoped to one model, taken from a `limits[]` entry with `kind: "weekly_scoped"`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ModelWindow {
    /// Model display name as the API reports it, such as "Fable 5".
    pub model: String,
    /// Utilization percentage from 0 to 100.
    pub utilization: f64,
    /// Optional ISO 8601 reset timestamp.
    pub resets_at: Option<String>,
}

/// Why a provider request failed, with the server's retry hint when it sent one.
#[derive(Debug, Clone, PartialEq)]
pub struct FetchError {
    /// Human-readable reason; surfaces in the Info panel tooltip.
    pub message: String,
    /// Seconds the server asked us to wait (`Retry-After` on HTTP 429), when present.
    pub retry_after_secs: Option<u64>,
}

impl From<String> for FetchError {
    fn from(message: String) -> Self {
        Self { message, retry_after_secs: None }
    }
}

/// Map a ureq failure to `FetchError`, reading `Retry-After` off a 429 so the poller can honor it.
fn http_error(what: &str, e: ureq::Error) -> FetchError {
    match e {
        ureq::Error::Status(code, resp) => {
            let retry_after_secs = resp
                .header("retry-after")
                .and_then(|v| v.trim().parse::<u64>().ok());
            let message = match (code, retry_after_secs) {
                (429, Some(s)) => format!("{what} rate limited (HTTP 429), retry after {s}s"),
                (429, None) => format!("{what} rate limited (HTTP 429)"),
                (401 | 403, _) => format!("{what} rejected the credentials (HTTP {code})"),
                _ => format!("{what} returned HTTP {code}"),
            };
            FetchError { message, retry_after_secs }
        }
        other => FetchError::from(format!("{what} request failed: {other}")),
    }
}

const USAGE_URL: &str = "https://api.anthropic.com/api/oauth/usage";
const OAUTH_BETA: &str = "oauth-2025-04-20";
/// Cache TTL deduplicates concurrent session requests and repeated clicks. The frontend's usage-refresh
/// interval (five minutes by default) controls normal frequency; both layers protect the endpoint.
const CACHE_TTL: Duration = Duration::from_secs(15);

/// Process-wide last successful result and timestamp, shared by all Claude sessions.
static CACHE: Mutex<Option<(Instant, ClaudeUsage)>> = Mutex::new(None);

/// Fetch Claude account usage.
///
/// With `force=false`, return a fresh cache entry without contacting the endpoint. Expiration or
/// `force=true` makes a real request. A failure is returned as is: the caller keeps its own last good
/// reading, and returning cached data here would make a 429 look like a fresh success.
pub fn claude_usage(force: bool) -> Result<ClaudeUsage, FetchError> {
    if !force {
        if let Some((t, cached)) = CACHE.lock().unwrap().as_ref() {
            if t.elapsed() < CACHE_TTL {
                return Ok(cached.clone());
            }
        }
    }
    let u = fetch()?;
    *CACHE.lock().unwrap() = Some((Instant::now(), u.clone()));
    Ok(u)
}

/// Read the token, call the endpoint, and parse the response.
fn fetch() -> Result<ClaudeUsage, FetchError> {
    let token = read_oauth_token()?;
    let body = crate::net_proxy::ureq_get(USAGE_URL)
        .set("Authorization", &format!("Bearer {token}"))
        .set("anthropic-beta", OAUTH_BETA)
        .set("Content-Type", "application/json")
        .timeout(Duration::from_secs(8))
        .call()
        .map_err(|e| http_error("usage endpoint", e))?
        .into_string()
        .map_err(|e| format!("failed to read usage response: {e}"))?;
    let v: Value =
        serde_json::from_str(&body).map_err(|e| format!("failed to parse usage JSON: {e}"))?;
    Ok(parse_claude_usage(&v))
}

/// Build the snapshot from the `oauth/usage` JSON body.
fn parse_claude_usage(v: &Value) -> ClaudeUsage {
    ClaudeUsage {
        five_hour: parse_window(v.get("five_hour")),
        seven_day: parse_window(v.get("seven_day")),
        seven_day_opus: parse_window(v.get("seven_day_opus")),
        model_weekly: parse_model_weekly(v.get("limits")),
    }
}

/// Collect per-model weekly quotas from `limits[]`.
///
/// Claude Code's own `/usage` screen reads the same array: entries shaped like
/// `{kind: "weekly_scoped", scope: {model: {display_name}}, percent, resets_at}` become
/// "Current week (<model>)" rows. Entries of other kinds or without a model scope are skipped.
fn parse_model_weekly(v: Option<&Value>) -> Vec<ModelWindow> {
    let Some(items) = v.and_then(Value::as_array) else {
        return Vec::new();
    };
    items
        .iter()
        .filter_map(|item| {
            if item.get("kind").and_then(Value::as_str) != Some("weekly_scoped") {
                return None;
            }
            let model = item
                .get("scope")?
                .get("model")?
                .get("display_name")?
                .as_str()?
                .trim();
            if model.is_empty() {
                return None;
            }
            let utilization = item
                .get("percent")
                .or_else(|| item.get("utilization"))
                .and_then(Value::as_f64)?;
            let resets_at = parse_reset_time(item.get("resets_at"));
            Some(ModelWindow {
                model: model.to_string(),
                utilization,
                resets_at,
            })
        })
        .collect()
}

/// Read a `resets_at` field that the server sends either as an ISO string or as Unix seconds.
///
/// Claude Code's own usage screen accepts both shapes for `limits[]` entries, so keep the number
/// path here too; a numeric value would otherwise silently drop the reset time from the row.
fn parse_reset_time(v: Option<&Value>) -> Option<String> {
    let v = v?;
    if let Some(s) = v.as_str() {
        return Some(s.to_string());
    }
    v.as_u64().map(unix_to_rfc3339_utc)
}

/// Parse `{utilization: f64, resets_at: "ISO"}`, returning None for missing/null fields.
fn parse_window(v: Option<&Value>) -> Option<UsageWindow> {
    let v = v?;
    if v.is_null() {
        return None;
    }
    let utilization = v.get("utilization").and_then(Value::as_f64)?;
    let resets_at = v
        .get("resets_at")
        .and_then(Value::as_str)
        .map(str::to_string);
    Some(UsageWindow {
        utilization,
        resets_at,
    })
}

/// On macOS, use `security` to read Claude Code's JSON OAuth item from Keychain and extract accessToken.
/// Because vlx-term is a different application, first access may prompt for Keychain permission. Common
/// failures are API-key login, no login, or denied access.
#[cfg(target_os = "macos")]
fn read_oauth_token() -> Result<String, String> {
    let out = std::process::Command::new("/usr/bin/security")
        .args([
            "find-generic-password",
            "-s",
            "Claude Code-credentials",
            "-w",
        ])
        .output()
        .map_err(|e| format!("failed to run security to read Keychain: {e}"))?;
    if !out.status.success() {
        let code = out.status.code().unwrap_or(-1);
        let stderr = String::from_utf8_lossy(&out.stderr);
        let stderr = stderr.trim();
        // Exit 44 is errSecItemNotFound, usually API-key login or no subscription installation. Other
        // failures commonly indicate denied Keychain access.
        return Err(if stderr.is_empty() {
            format!("cannot read claude subscription credentials (security exit {code})")
        } else {
            format!("cannot read claude subscription credentials (security exit {code}): {stderr}")
        });
    }
    let raw = String::from_utf8_lossy(&out.stdout);
    extract_access_token(raw.trim())
}

/// Outside macOS, currently read ~/.claude/.credentials.json, common on Linux. Windows DPAPI credentials
/// are unreadable through this path, producing Err until dedicated support is added.
#[cfg(not(target_os = "macos"))]
fn read_oauth_token() -> Result<String, String> {
    let home = crate::host::home_dir().ok_or("home directory not found")?;
    let p = home.join(".claude").join(".credentials.json");
    let raw = std::fs::read_to_string(&p).map_err(|_| {
        "claude credentials file not found (non-macOS only supports ~/.claude/.credentials.json)"
            .to_string()
    })?;
    extract_access_token(&raw)
}

/// Extract accessToken from either `{accessToken,...}` or `{claudeAiOauth:{accessToken,...}}`.
fn extract_access_token(raw: &str) -> Result<String, String> {
    let v: Value =
        serde_json::from_str(raw).map_err(|e| format!("failed to parse credentials JSON: {e}"))?;
    let obj = v.get("claudeAiOauth").unwrap_or(&v);
    obj.get("accessToken")
        .and_then(Value::as_str)
        .map(str::to_string)
        .ok_or_else(|| "no accessToken in credentials JSON".to_string())
}

// ─── Grok Build monthly credits ───────────────────────────────────────────────

/// Grok SuperGrok shared usage pool for the Info panel USAGE section.
///
/// Prefer the unified weekly credits view (`/v1/billing?format=credits`), which matches Grok Build's
/// own `/usage` screen. Fall back to the legacy monthly dollars payload when credits format is absent.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct GrokUsage {
    /// Used percentage of the current pool, 0–100.
    pub used_percent: f64,
    /// Window label for the frontend row, such as `7d` or `mo`.
    pub window_label: String,
    /// ISO 8601 period end (when the pool resets).
    pub period_end: Option<String>,
    /// ISO 8601 period start.
    pub period_start: Option<String>,
    /// Optional product split: Grok Build share of the same weekly pool, 0–100.
    pub build_percent: Option<f64>,
    /// Optional pay-as-you-go cap when configured (0 means disabled).
    pub on_demand_cap: Option<f64>,
}

/// Credits format returns SuperGrok's shared weekly pool (same source as the in-TUI `/usage` screen).
const GROK_BILLING_URL: &str = "https://cli-chat-proxy.grok.com/v1/billing?format=credits";
const GROK_TOKEN_URL: &str = "https://auth.x.ai/oauth2/token";
const GROK_CACHE_TTL: Duration = Duration::from_secs(30);

static GROK_CACHE: Mutex<Option<(Instant, GrokUsage)>> = Mutex::new(None);

/// Fetch Grok Build account credit usage.
///
/// Cached like Claude: `force` bypasses TTL for manual refresh. A failure is returned as is so the store
/// can mark the reading stale instead of mistaking cached data for a fresh success.
pub fn grok_usage(force: bool) -> Result<GrokUsage, FetchError> {
    if !force {
        if let Some((t, cached)) = GROK_CACHE.lock().unwrap().as_ref() {
            if t.elapsed() < GROK_CACHE_TTL {
                return Ok(cached.clone());
            }
        }
    }
    let u = fetch_grok_billing()?;
    *GROK_CACHE.lock().unwrap() = Some((Instant::now(), u.clone()));
    Ok(u)
}

fn fetch_grok_billing() -> Result<GrokUsage, String> {
    let token = grok_access_token(false)?;
    match request_grok_billing(&token) {
        Ok(body) => parse_billing_body(&body),
        Err(status) if status == 401 => {
            // Access token expired: force refresh, then retry once.
            let token = grok_access_token(true)?;
            let body = request_grok_billing(&token).map_err(|s| {
                format!("Grok billing request failed after token refresh (HTTP {s})")
            })?;
            parse_billing_body(&body)
        }
        Err(status) => Err(format!("Grok billing request failed (HTTP {status})")),
    }
}

fn request_grok_billing(token: &str) -> Result<String, u16> {
    match crate::net_proxy::ureq_get(GROK_BILLING_URL)
        .set("Authorization", &format!("Bearer {token}"))
        .set("Accept", "application/json")
        .timeout(Duration::from_secs(10))
        .call()
    {
        Ok(resp) => resp.into_string().map_err(|_| 502u16),
        Err(ureq::Error::Status(code, _)) => Err(code),
        Err(_) => Err(0),
    }
}

fn parse_billing_body(body: &str) -> Result<GrokUsage, String> {
    let v: Value = serde_json::from_str(body)
        .map_err(|e| format!("failed to parse Grok billing JSON: {e}"))?;
    parse_grok_billing(&v).ok_or_else(|| "Grok billing response has no usage pool".to_string())
}

/// Parse Grok billing JSON into a usage snapshot.
///
/// Primary shape (`?format=credits`):
/// `{config:{currentPeriod:{type,start,end}, creditUsagePercent, productUsage:[{product,usagePercent}]}}`
///
/// Fallback (legacy dollars):
/// `{config:{monthlyLimit:{val}, used:{val}, billingPeriodStart, billingPeriodEnd}}`
fn parse_grok_billing(v: &Value) -> Option<GrokUsage> {
    let config = v.get("config").unwrap_or(v);

    // Preferred: SuperGrok shared weekly/monthly credits pool.
    if let Some(pct) = config
        .get("creditUsagePercent")
        .and_then(|n| n.as_f64().or_else(|| n.as_i64().map(|i| i as f64)))
    {
        let period = config.get("currentPeriod");
        let period_type = period
            .and_then(|p| p.get("type"))
            .and_then(Value::as_str)
            .unwrap_or("");
        let period_start = period
            .and_then(|p| p.get("start"))
            .and_then(Value::as_str)
            .or_else(|| config.get("billingPeriodStart").and_then(Value::as_str))
            .map(str::to_string);
        let period_end = period
            .and_then(|p| p.get("end"))
            .and_then(Value::as_str)
            .or_else(|| config.get("billingPeriodEnd").and_then(Value::as_str))
            .map(str::to_string);
        let build_percent = config
            .get("productUsage")
            .and_then(Value::as_array)
            .and_then(|products| {
                products.iter().find_map(|p| {
                    let name = p.get("product").and_then(Value::as_str)?;
                    if name.eq_ignore_ascii_case("GrokBuild") || name.eq_ignore_ascii_case("Build")
                    {
                        p.get("usagePercent")
                            .and_then(|n| n.as_f64().or_else(|| n.as_i64().map(|i| i as f64)))
                    } else {
                        None
                    }
                })
            });
        return Some(GrokUsage {
            used_percent: pct.clamp(0.0, 100.0),
            window_label: period_window_label(
                period_type,
                period_start.as_deref(),
                period_end.as_deref(),
            ),
            period_end,
            period_start,
            build_percent,
            on_demand_cap: money_val(config.get("onDemandCap")),
        });
    }

    // Legacy monthly dollar pool.
    let limit = money_val(config.get("monthlyLimit"))?;
    if limit <= 0.0 {
        return None;
    }
    let used = money_val(config.get("used")).unwrap_or(0.0).max(0.0);
    let used_percent = ((used / limit) * 100.0).clamp(0.0, 100.0);
    let period_start = config
        .get("billingPeriodStart")
        .and_then(Value::as_str)
        .map(str::to_string);
    let period_end = config
        .get("billingPeriodEnd")
        .and_then(Value::as_str)
        .map(str::to_string);
    Some(GrokUsage {
        used_percent,
        window_label: period_window_label(
            "USAGE_PERIOD_TYPE_MONTHLY",
            period_start.as_deref(),
            period_end.as_deref(),
        ),
        period_end,
        period_start,
        build_percent: None,
        on_demand_cap: money_val(config.get("onDemandCap")),
    })
}

/// Map server period type / dates into a compact Codex-style label (`7d`, `mo`, …).
fn period_window_label(period_type: &str, start: Option<&str>, end: Option<&str>) -> String {
    let upper = period_type.to_ascii_uppercase();
    if upper.contains("WEEK") {
        return "7d".into();
    }
    if upper.contains("MONTH") {
        return "mo".into();
    }
    if upper.contains("DAY") || upper.contains("DAILY") {
        return "1d".into();
    }
    // Infer from period length when the type string is missing or unknown.
    if let (Some(s), Some(e)) = (start, end) {
        if let (Some(su), Some(eu)) = (parse_rfc3339_unix(s), parse_rfc3339_unix(e)) {
            let days = eu.saturating_sub(su) as f64 / 86400.0;
            if days <= 1.5 {
                return "1d".into();
            }
            if days <= 8.0 {
                return "7d".into();
            }
            if days <= 35.0 {
                return "mo".into();
            }
            return format!("{}d", days.round() as u64);
        }
    }
    "7d".into()
}

/// Credits are nested as `{val: number}` in the billing payload.
fn money_val(v: Option<&Value>) -> Option<f64> {
    let v = v?;
    if v.is_null() {
        return None;
    }
    v.get("val")
        .and_then(|n| n.as_f64().or_else(|| n.as_i64().map(|i| i as f64)))
        .or_else(|| v.as_f64())
}

fn grok_auth_path() -> Result<PathBuf, String> {
    if let Some(home) = std::env::var_os("GROK_HOME") {
        return Ok(PathBuf::from(home).join("auth.json"));
    }
    let home = crate::host::home_dir().ok_or("home directory not found")?;
    Ok(home.join(".grok").join("auth.json"))
}

/// Load a usable OIDC access token from `~/.grok/auth.json`.
///
/// When `force_refresh` is true, always exchange the refresh token. Otherwise return the stored
/// access token when it is not near expiry (one-minute skew).
fn grok_access_token(force_refresh: bool) -> Result<String, String> {
    let path = grok_auth_path()?;
    let raw = std::fs::read_to_string(&path)
        .map_err(|_| "Grok auth not found (run `grok login`)".to_string())?;
    let mut root: Value =
        serde_json::from_str(&raw).map_err(|e| format!("failed to parse Grok auth.json: {e}"))?;
    let entry = first_auth_entry_mut(&mut root)
        .ok_or_else(|| "Grok auth.json has no OIDC credentials".to_string())?;

    let access = entry
        .get("key")
        .or_else(|| entry.get("access_token"))
        .and_then(Value::as_str)
        .map(str::to_string)
        .ok_or_else(|| "Grok auth.json missing access token".to_string())?;

    if !force_refresh && !token_expiring_soon(entry.get("expires_at").and_then(Value::as_str), 60) {
        return Ok(access);
    }

    let refresh = entry
        .get("refresh_token")
        .and_then(Value::as_str)
        .ok_or_else(|| "Grok access token expired and no refresh_token is available".to_string())?
        .to_string();
    let client_id = entry
        .get("oidc_client_id")
        .and_then(Value::as_str)
        .ok_or_else(|| "Grok auth.json missing oidc_client_id".to_string())?
        .to_string();

    let refreshed = refresh_grok_token(&refresh, &client_id)?;
    // Persist so subsequent Grok CLI/VelaTerm processes reuse the fresh token.
    if let Some(obj) = entry.as_object_mut() {
        obj.insert("key".into(), Value::String(refreshed.access_token.clone()));
        if let Some(exp) = refreshed.expires_at {
            obj.insert("expires_at".into(), Value::String(exp));
        }
        if let Some(rt) = refreshed.refresh_token {
            obj.insert("refresh_token".into(), Value::String(rt));
        }
    }
    if let Ok(serialized) = serde_json::to_string_pretty(&root) {
        let _ = std::fs::write(&path, serialized);
    }
    Ok(refreshed.access_token)
}

fn first_auth_entry_mut(root: &mut Value) -> Option<&mut Value> {
    let obj = root.as_object_mut()?;
    // Prefer entries that look like OIDC (issuer::client).
    let key = obj
        .keys()
        .find(|k| k.contains("auth.x.ai") || k.contains("::"))
        .cloned()
        .or_else(|| obj.keys().next().cloned())?;
    let entry = obj.get_mut(&key)?;
    entry.is_object().then_some(entry)
}

/// Best-effort RFC3339 expiry check. Unparseable values are treated as still valid so the first
/// billing request can decide via HTTP 401.
fn token_expiring_soon(expires_at: Option<&str>, skew_secs: u64) -> bool {
    let Some(raw) = expires_at else {
        return false;
    };
    let Some(exp_unix) = parse_rfc3339_unix(raw) else {
        return false;
    };
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    exp_unix <= now.saturating_add(skew_secs)
}

/// Parse a subset of RFC3339 (`2026-07-28T14:08:44.883383Z` / with offset) into Unix seconds.
fn parse_rfc3339_unix(raw: &str) -> Option<u64> {
    // Strip fractional seconds: 2026-07-28T14:08:44.883383Z → 2026-07-28T14:08:44Z
    let s = raw.trim();
    let (main, tz) = if let Some(i) = s.find('.') {
        let rest = &s[i + 1..];
        let tz_at = rest
            .find(['Z', '+', '-'])
            .map(|j| i + 1 + j)
            .unwrap_or(s.len());
        (&s[..i], &s[tz_at..])
    } else if let Some(i) = s.rfind('Z') {
        (&s[..i], "Z")
    } else if let Some(i) = s.rfind('+') {
        (&s[..i], &s[i..])
    } else if let Some(i) = s[11..].rfind('-') {
        // Offset like -07:00 after the date-time body.
        let abs = 11 + i;
        (&s[..abs], &s[abs..])
    } else {
        (s, "Z")
    };
    let body = main.trim_end_matches('Z');
    let parts: Vec<&str> = body.split('T').collect();
    if parts.len() != 2 {
        return None;
    }
    let mut d = parts[0].split('-');
    let year: i32 = d.next()?.parse().ok()?;
    let month: u32 = d.next()?.parse().ok()?;
    let day: u32 = d.next()?.parse().ok()?;
    let mut t = parts[1].split(':');
    let hour: u32 = t.next()?.parse().ok()?;
    let minute: u32 = t.next()?.parse().ok()?;
    let second: u32 = t.next().unwrap_or("0").parse().ok()?;

    // Days from civil date (Howard Hinnant algorithm) → Unix.
    let mut y = year;
    let m = month as i32;
    if m <= 2 {
        y -= 1;
    }
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = (y - era * 400) as u32;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + day as i32 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy as u32;
    let days = (era * 146097 + doe as i32 - 719468) as i64;
    let mut secs = days * 86400 + (hour as i64) * 3600 + (minute as i64) * 60 + second as i64;

    // Apply timezone offset when present (+08:00 / -07:00). Z means UTC.
    if tz != "Z" && !tz.is_empty() {
        let sign = if tz.starts_with('-') { -1i64 } else { 1i64 };
        let num = tz.trim_start_matches(['+', '-']);
        let mut p = num.split(':');
        let oh: i64 = p.next().unwrap_or("0").parse().unwrap_or(0);
        let om: i64 = p.next().unwrap_or("0").parse().unwrap_or(0);
        secs -= sign * (oh * 3600 + om * 60);
    }
    u64::try_from(secs).ok()
}

struct RefreshedToken {
    access_token: String,
    refresh_token: Option<String>,
    expires_at: Option<String>,
}

fn refresh_grok_token(refresh_token: &str, client_id: &str) -> Result<RefreshedToken, String> {
    let form = format!(
        "grant_type=refresh_token&refresh_token={}&client_id={}",
        urlencoding_form(refresh_token),
        urlencoding_form(client_id)
    );
    let body = crate::net_proxy::ureq_post(GROK_TOKEN_URL)
        .set("Content-Type", "application/x-www-form-urlencoded")
        .set("Accept", "application/json")
        .timeout(Duration::from_secs(10))
        .send_string(&form)
        .map_err(|e| format!("Grok token refresh failed: {e}"))?
        .into_string()
        .map_err(|e| format!("failed to read Grok token response: {e}"))?;
    let v: Value =
        serde_json::from_str(&body).map_err(|e| format!("failed to parse Grok token JSON: {e}"))?;
    let access_token = v
        .get("access_token")
        .and_then(Value::as_str)
        .ok_or_else(|| "Grok token refresh returned no access_token".to_string())?
        .to_string();
    let refresh_token = v
        .get("refresh_token")
        .and_then(Value::as_str)
        .map(str::to_string);
    let expires_at = v.get("expires_in").and_then(Value::as_u64).map(|secs| {
        let exp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
            .saturating_add(secs);
        // Format as basic RFC3339 UTC without pulling in time formatting features.
        unix_to_rfc3339_utc(exp)
    });
    Ok(RefreshedToken {
        access_token,
        refresh_token,
        expires_at,
    })
}

pub(crate) fn unix_to_rfc3339_utc(secs: u64) -> String {
    // Civil date from Unix days (Howard Hinnant).
    let z = (secs / 86400) as i64 + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as i64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let mut y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    if m <= 2 {
        y += 1;
    }
    let rem = secs % 86400;
    let h = rem / 3600;
    let min = (rem % 3600) / 60;
    let s = rem % 60;
    format!("{y:04}-{m:02}-{d:02}T{h:02}:{min:02}:{s:02}Z")
}

/// Minimal application/x-www-form-urlencoded encode for OAuth token fields.
fn urlencoding_form(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// The GLM Coding Plan quota of the platform ZCode is signed in to. Windows keep the server's order.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ZcodeUsage {
    /// `zai` or `bigmodel`.
    pub platform: String,
    /// Plan level as the server names it, such as `lite` or `pro`.
    pub level: Option<String>,
    pub windows: Vec<ZcodeWindow>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ZcodeWindow {
    /// Row label such as `5h` or `7d`; tool-call quotas are prefixed `mcp`.
    pub label: String,
    /// Used percentage, 0-100.
    pub used_percent: f64,
    /// Unix seconds of the next reset.
    pub resets_at: Option<u64>,
}

/// Fetch the ZCode plan quota with the key of a plan the signed-in account holds.
pub fn zcode_usage(platform: &str, api_key: &str) -> Result<ZcodeUsage, FetchError> {
    let host = match platform {
        "zai" => "https://api.z.ai",
        "bigmodel" => "https://open.bigmodel.cn",
        other => return Err(FetchError::from(format!("ZCode is signed in to an unknown platform ({other})"))),
    };
    let body = crate::net_proxy::ureq_get(&format!("{host}/api/monitor/usage/quota/limit"))
        .set("Authorization", api_key)
        .set("Accept", "application/json")
        .set("Accept-Language", "en-US,en")
        .timeout(Duration::from_secs(10))
        .call()
        .map_err(|e| http_error("ZCode quota", e))?
        .into_string()
        .map_err(|e| FetchError::from(format!("ZCode quota response could not be read: {e}")))?;
    let v: Value = serde_json::from_str(&body)
        .map_err(|e| FetchError::from(format!("failed to parse ZCode quota JSON: {e}")))?;
    parse_zcode_quota(platform, &v).map_err(FetchError::from)
}

/// Parse `{success, msg, data:{level, limits:[{type, unit, number, usage, currentValue, percentage,
/// nextResetTime}]}}`. A refusal arrives as HTTP 200 with `success:false`, such as an account without a plan.
fn parse_zcode_quota(platform: &str, v: &Value) -> Result<ZcodeUsage, String> {
    if v.get("success").and_then(Value::as_bool) == Some(false) {
        let msg = v.get("msg").and_then(Value::as_str).unwrap_or("request refused");
        return Err(format!("ZCode quota query refused: {msg}"));
    }
    let data = v.get("data").ok_or("ZCode quota response has no data")?;
    let windows: Vec<ZcodeWindow> = data
        .get("limits")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(zcode_window)
        .collect();
    if windows.is_empty() {
        return Err("ZCode quota response lists no limits".to_string());
    }
    Ok(ZcodeUsage {
        platform: platform.to_string(),
        level: data.get("level").and_then(Value::as_str).filter(|l| !l.is_empty()).map(str::to_string),
        windows,
    })
}

fn zcode_window(limit: &Value) -> Option<ZcodeWindow> {
    let number = limit.get("number").and_then(Value::as_u64).filter(|n| *n > 0).unwrap_or(1);
    // Units as the plan's windows use them: 3 counts hours (the five-hour window), 4 days, 5 months and
    // 6 weeks (the weekly window). An unknown unit still shows, under the limit's own type.
    let span = match limit.get("unit").and_then(Value::as_u64) {
        Some(3) => format!("{number}h"),
        Some(4) => format!("{number}d"),
        Some(5) if number == 1 => "mo".to_string(),
        Some(5) => format!("{number}mo"),
        Some(6) => format!("{}d", number * 7),
        _ => limit.get("type").and_then(Value::as_str).unwrap_or("quota").to_ascii_lowercase(),
    };
    // TIME_LIMIT counts tool calls (web search, readers) rather than model usage.
    let label = match limit.get("type").and_then(Value::as_str) {
        Some("TIME_LIMIT") => format!("mcp · {span}"),
        _ => span,
    };
    // The server rounds `percentage` to whole numbers; the counts give the finer reading when present.
    let total = limit.get("usage").and_then(Value::as_f64).filter(|t| *t > 0.0);
    let used = limit.get("currentValue").and_then(Value::as_f64);
    let used_percent = match (used, total) {
        (Some(used), Some(total)) => used * 100.0 / total,
        _ => limit.get("percentage").and_then(Value::as_f64)?,
    };
    Some(ZcodeWindow {
        label,
        used_percent: used_percent.clamp(0.0, 100.0),
        resets_at: limit.get("nextResetTime").and_then(Value::as_u64).map(|ms| ms / 1000),
    })
}

/// The Antigravity plan quota as `agy -p /usage` reports it, in the CLI's group order.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AntigravityUsage {
    pub windows: Vec<AntigravityWindow>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AntigravityWindow {
    /// Row label such as `5h · gemini` or `7d · claude/gpt`.
    pub label: String,
    /// Used percentage, 0-100. The CLI reports what remains; the panel shows what is used, like the others.
    pub used_percent: f64,
    /// RFC 3339 time of the next reset.
    pub resets_at: Option<String>,
}

/// One `agy -p /usage` run starts the CLI's backend and asks the server; about eight seconds in practice.
const AGY_USAGE_TIMEOUT: Duration = Duration::from_secs(45);

/// Ask the installed `agy` for its quota. `log_file` takes the CLI's per-run log: by default every run
/// writes a new file into `~/.gemini/antigravity-cli/log`, which keeps only the latest few dozen, so
/// background polling would push out the logs of the user's real sessions.
pub fn antigravity_usage(bin: &str, cwd: &std::path::Path, log_file: &std::path::Path) -> Result<AntigravityUsage, FetchError> {
    use crate::agent::headless::HeadlessError;
    let mut command = crate::host::command(bin);
    command.arg("--log-file").arg(log_file).args(["-p", "/usage", "--output-format", "json"]).current_dir(cwd);
    crate::login_env::refresh_command(&mut command);
    crate::agent::executable::prepare_command(&mut command, bin);
    // A quota query is not a session: keep it out of VelaTerm's spawn and hook plumbing, and never
    // hold `auth_gate` where an ~8s background poll would stall user-initiated `chat_start`.
    command.env_remove("VLX_SPAWN_URL");
    command.env_remove("VLX_SESSION_ID");
    command.env_remove("VLX_TOKEN");
    command.env_remove("VLX_AUTH");
    command.env_remove(crate::agent::hook_bridge::CHAT_ENGINE_ENV);
    let out = crate::agent::headless::run_command(command, None, AGY_USAGE_TIMEOUT).map_err(|e| {
        FetchError::from(match e {
            HeadlessError::Start(e) => format!("Antigravity could not be started: {e}"),
            HeadlessError::Timeout(d) => format!("Antigravity did not report its quota within {}s", d.as_secs()),
            HeadlessError::Failed { stderr, .. } if !stderr.trim().is_empty() => {
                format!("Antigravity quota query failed: {}", stderr.trim())
            }
            HeadlessError::Empty | HeadlessError::Failed { .. } => {
                "Sign in to Antigravity (agy) to see its quota".to_string()
            }
            other => format!("Antigravity quota query failed: {other}"),
        })
    })?;
    parse_antigravity_usage(&out).map_err(FetchError::from)
}

/// Parse the print-mode JSON payload: `{status, command:{data:{groups:[{name, buckets:[{name, window,
/// remaining_fraction, reset_time, disabled}]}]}}}`. `window` is `5h` / `weekly`; the bucket's display
/// name is the fallback for a window this code does not know yet.
fn parse_antigravity_usage(out: &str) -> Result<AntigravityUsage, String> {
    const SIGN_IN: &str = "Sign in to Antigravity (agy) to see its quota";
    let v: Value = serde_json::from_str(out.trim())
        .map_err(|e| format!("failed to parse Antigravity quota JSON: {e}"))?;
    if let Some(status) = v.get("status").and_then(Value::as_str).filter(|s| *s != "SUCCESS") {
        return Err(format!("Antigravity quota query failed ({status})"));
    }
    let groups = v.pointer("/command/data/groups").and_then(Value::as_array).ok_or(SIGN_IN)?;
    let mut windows = Vec::new();
    for group in groups {
        let scope = agy_scope(group.get("name").and_then(Value::as_str).unwrap_or("quota"));
        let mut rows: Vec<(u8, AntigravityWindow)> = group
            .get("buckets")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter(|b| b.get("disabled").and_then(Value::as_bool) != Some(true))
            .filter_map(|b| {
                let remaining = b.get("remaining_fraction").and_then(Value::as_f64)?;
                let (window, rank) = match b.get("window").and_then(Value::as_str) {
                    Some("5h") => ("5h".to_string(), 0),
                    Some("daily") => ("1d".to_string(), 1),
                    Some("weekly") => ("7d".to_string(), 2),
                    Some("monthly") => ("mo".to_string(), 3),
                    _ => agy_window(b.get("name").and_then(Value::as_str).unwrap_or("")),
                };
                let window = AntigravityWindow {
                    label: format!("{window} · {scope}"),
                    used_percent: ((1.0 - remaining) * 100.0).clamp(0.0, 100.0),
                    resets_at: b.get("reset_time").and_then(Value::as_str).filter(|r| !r.is_empty()).map(str::to_string),
                };
                Some((rank, window))
            })
            .collect();
        // Keep the CLI's group order; inside a group put the short window first, as the other providers do.
        rows.sort_by_key(|(rank, _)| *rank);
        windows.extend(rows.into_iter().map(|(_, w)| w));
    }
    if windows.is_empty() {
        return Err(SIGN_IN.to_string());
    }
    Ok(AntigravityUsage { windows })
}

/// Short window label and its sort rank: "Five Hour Limit Remaining" -> 5h, "... Weekly Limit" -> 7d.
fn agy_window(name: &str) -> (String, u8) {
    let n = name.to_ascii_lowercase();
    if n.contains("five hour") || n.contains("5 hour") || n.contains("5-hour") {
        ("5h".into(), 0)
    } else if n.contains("daily") || n.contains("day limit") {
        ("1d".into(), 1)
    } else if n.contains("weekly") || n.contains("7 day") {
        ("7d".into(), 2)
    } else if n.contains("monthly") {
        ("mo".into(), 3)
    } else {
        let short = n.replace("limit", "").replace("remaining", "");
        (short.split_whitespace().collect::<Vec<_>>().join(" "), 4)
    }
}

/// Short group name: "Gemini Models" -> gemini, "Claude and GPT models" -> claude/gpt.
fn agy_scope(group: &str) -> String {
    let g = group.to_ascii_lowercase();
    let g = g.trim().trim_end_matches("models").trim();
    g.replace(" and ", "/")
}

// Amp.
//
// `amp usage` prints the signed-in account's balance as markdown (no JSON mode exists), and
// `amp threads usage --details <T-id>` prints one thread's recorded cost. Both are the CLI's own answer, so
// sign-in and token refresh stay with Amp. The output also names the signed-in account; the parsers below
// keep only dollar amounts, a tier label and a workspace name, and never the account line.

/// The Amp balance as `amp usage` reports it.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AmpUsage {
    /// The subscription tier's agent-usage pool, when the account has one (`Amp Megawatt Tier`).
    pub tier: Option<AmpTier>,
    /// Workspace credit balances the account can draw on, in the CLI's order.
    pub workspaces: Vec<AmpWorkspace>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AmpTier {
    /// Tier label such as `Amp Megawatt Tier`.
    pub name: String,
    pub remaining_usd: f64,
    pub total_usd: f64,
    /// Remaining percentage as the CLI prints it, 0-100.
    pub remaining_percent: Option<f64>,
    /// `YYYY-MM-DD` the current period ends, which is when the pool renews.
    pub period_end: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AmpWorkspace {
    pub name: String,
    pub remaining_usd: f64,
}

/// One Amp thread's recorded cost, from `amp threads usage --details`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AmpThreadUsage {
    /// Dollars Amp billed for the thread. Inference routed through a linked subscription or API key is not
    /// Amp's charge, so this is often zero while tokens are not.
    pub cost_usd: f64,
    pub total_tokens: u64,
    pub requests: u64,
}

const AMP_USAGE_TIMEOUT: Duration = Duration::from_secs(30);
const AMP_SIGN_IN: &str = "Sign in to Amp (amp login) to see its usage";

/// `$1,234.50` -> 1234.5.
fn amp_money(text: &str) -> Option<f64> {
    text.trim().trim_start_matches('$').replace(',', "").parse().ok()
}

/// The leading dollar amount in `text`, if it starts with one.
fn amp_leading_money(text: &str) -> Option<(f64, &str)> {
    let text = text.trim_start();
    let rest = text.strip_prefix('$')?;
    let end = rest.find(|c: char| !(c.is_ascii_digit() || c == '.' || c == ',')).unwrap_or(rest.len());
    let value = rest[..end].replace(',', "").parse().ok()?;
    Some((value, &rest[end..]))
}

/// Parse `amp usage`. Recognised lines are `**<Tier>:** agent usage $R of $T remaining (P%) ... period
/// YYYY-MM-DD to YYYY-MM-DD` and `**Workspace <name>:** $R remaining`. Anything else is ignored, and output
/// with neither is an error, so a reworded CLI shows "unavailable" instead of wrong numbers.
pub fn parse_amp_usage(out: &str) -> Result<AmpUsage, String> {
    let mut tier = None;
    let mut workspaces = Vec::new();
    for line in out.lines() {
        let Some(rest) = line.trim().strip_prefix("**") else { continue };
        let Some((label, body)) = rest.split_once(":**") else { continue };
        let label = label.trim();
        let body = body.trim();
        if let Some(name) = label.strip_prefix("Workspace ") {
            if let Some((remaining_usd, tail)) = amp_leading_money(body) {
                if tail.trim_start().starts_with("remaining") {
                    workspaces.push(AmpWorkspace { name: name.trim().to_string(), remaining_usd });
                }
            }
            continue;
        }
        let Some(pool) = body.strip_prefix("agent usage ") else { continue };
        let Some((remaining_usd, tail)) = amp_leading_money(pool) else { continue };
        let Some(tail) = tail.trim_start().strip_prefix("of ") else { continue };
        let Some((total_usd, tail)) = amp_leading_money(tail) else { continue };
        let tail = tail.trim_start().strip_prefix("remaining").unwrap_or(tail);
        let remaining_percent = tail
            .split_once('(')
            .and_then(|(_, t)| t.split_once("%)"))
            .and_then(|(p, _)| p.trim().parse::<f64>().ok());
        let period_end = body.split_once("period ").and_then(|(_, t)| t.split_once(" to ")).map(|(_, t)| {
            t.chars().take_while(|c| c.is_ascii_digit() || *c == '-').collect::<String>()
        });
        tier = Some(AmpTier {
            name: label.to_string(),
            remaining_usd,
            total_usd,
            remaining_percent,
            period_end: period_end.filter(|d| d.len() == 10),
        });
    }
    if tier.is_none() && workspaces.is_empty() {
        return Err("Amp usage format not recognised".to_string());
    }
    Ok(AmpUsage { tier, workspaces })
}

/// Parse `amp threads usage --details`: the `Cost:`, `Total tokens:` and `Requests:` lines.
pub fn parse_amp_thread_usage(out: &str) -> Result<AmpThreadUsage, String> {
    let field = |name: &str| out.lines().find_map(|l| l.trim().strip_prefix(name)).map(str::trim);
    let cost_usd = field("Cost:").and_then(amp_money).ok_or("Amp thread cost not available")?;
    let count = |name: &str| field(name).and_then(|v| v.split_whitespace().next()).and_then(|v| v.replace(',', "").parse::<u64>().ok());
    Ok(AmpThreadUsage {
        cost_usd,
        total_tokens: count("Total tokens:").unwrap_or(0),
        requests: count("Requests:").unwrap_or(0),
    })
}

/// A prepared `amp` command that stays out of VelaTerm's spawn and hook plumbing, like the other quota queries.
fn amp_query(bin: &str, cwd: &std::path::Path, args: &[&str]) -> std::process::Command {
    let mut command = crate::host::command(bin);
    command.args(args).current_dir(cwd).env("NO_COLOR", "1");
    crate::login_env::refresh_command(&mut command);
    crate::agent::executable::prepare_command(&mut command, bin);
    for var in ["VLX_SPAWN_URL", "VLX_SESSION_ID", "VLX_TOKEN", "VLX_AUTH"] {
        command.env_remove(var);
    }
    command.env_remove(crate::agent::hook_bridge::CHAT_ENGINE_ENV);
    command
}

fn amp_run(command: std::process::Command) -> Result<String, FetchError> {
    use crate::agent::headless::HeadlessError;
    crate::agent::headless::run_command(command, None, AMP_USAGE_TIMEOUT).map_err(|e| {
        FetchError::from(match e {
            HeadlessError::Start(e) => format!("Amp could not be started: {e}"),
            HeadlessError::Timeout(d) => format!("Amp did not answer within {}s", d.as_secs()),
            HeadlessError::Failed { stderr, .. } if !stderr.trim().is_empty() => format!("Amp query failed: {}", stderr.trim()),
            HeadlessError::Empty | HeadlessError::Failed { .. } => AMP_SIGN_IN.to_string(),
            other => format!("Amp query failed: {other}"),
        })
    })
}

/// Ask the installed `amp` for the account balance.
pub fn amp_usage(bin: &str, cwd: &std::path::Path) -> Result<AmpUsage, FetchError> {
    let out = amp_run(amp_query(bin, cwd, &["usage"]))?;
    parse_amp_usage(&out).map_err(|e| FetchError::from(if out.contains("Signed in") { e } else { AMP_SIGN_IN.to_string() }))
}

/// Whether `id` has the shape of an Amp thread id (`T-` and a UUID), so it is safe as a command argument.
pub fn is_amp_thread_id(id: &str) -> bool {
    id.strip_prefix("T-").is_some_and(|rest| !rest.is_empty() && rest.len() <= 64 && rest.chars().all(|c| c.is_ascii_hexdigit() || c == '-'))
}

/// Ask the installed `amp` what one thread has cost.
pub fn amp_thread_usage(bin: &str, cwd: &std::path::Path, thread_id: &str) -> Result<AmpThreadUsage, FetchError> {
    if !is_amp_thread_id(thread_id) {
        return Err(FetchError::from("Not an Amp thread id".to_string()));
    }
    let out = amp_run(amp_query(bin, cwd, &["threads", "usage", "--details", thread_id]))?;
    parse_amp_thread_usage(&out).map_err(FetchError::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_token_flat_and_nested() {
        // Top-level shape.
        let flat = r#"{"accessToken":"abc","refreshToken":"r"}"#;
        assert_eq!(extract_access_token(flat).unwrap(), "abc");
        // Nested claudeAiOauth shape.
        let nested = r#"{"claudeAiOauth":{"accessToken":"xyz"}}"#;
        assert_eq!(extract_access_token(nested).unwrap(), "xyz");
        // Missing accessToken.
        assert!(extract_access_token(r#"{"foo":1}"#).is_err());
    }

    #[test]
    fn parse_window_handles_null_and_missing() {
        assert!(parse_window(None).is_none());
        assert!(parse_window(Some(&Value::Null)).is_none());
        let v: Value =
            serde_json::from_str(r#"{"utilization":26.0,"resets_at":"2026-06-21T10:00:00+00:00"}"#)
                .unwrap();
        let w = parse_window(Some(&v)).unwrap();
        assert_eq!(w.utilization, 26.0);
        assert_eq!(w.resets_at.as_deref(), Some("2026-06-21T10:00:00+00:00"));
    }

    #[test]
    fn parse_model_weekly_reads_scoped_limits() {
        let v: Value = serde_json::json!({
            "five_hour": {"utilization": 6.0, "resets_at": "2026-09-02T09:39:00+00:00"},
            "seven_day": {"utilization": 8.0, "resets_at": "2026-09-06T10:59:00+00:00"},
            "seven_day_opus": null,
            "limits": [
                {"kind": "weekly_scoped", "scope": {"model": {"display_name": "Fable 5"}},
                 "percent": 42.5, "resets_at": "2026-09-06T10:59:00+00:00"},
                {"kind": "weekly_scoped", "scope": {}, "percent": 1.0},
                {"kind": "session", "percent": 3.0},
                {"kind": "weekly_scoped", "scope": {"model": {"display_name": "  "}}, "percent": 9.0},
                {"kind": "weekly_scoped", "scope": {"model": {"display_name": "Claude Opus 4.8"}},
                 "percent": 12.0, "resets_at": 1_788_000_000}
            ]
        });
        let u = parse_claude_usage(&v);
        assert_eq!(u.five_hour.unwrap().utilization, 6.0);
        assert!(u.seven_day_opus.is_none());
        assert_eq!(u.model_weekly.len(), 2);
        assert_eq!(u.model_weekly[0].model, "Fable 5");
        assert_eq!(u.model_weekly[0].utilization, 42.5);
        assert_eq!(
            u.model_weekly[0].resets_at.as_deref(),
            Some("2026-09-06T10:59:00+00:00")
        );
        // A numeric `resets_at` becomes the same ISO text the string form already carries.
        assert_eq!(u.model_weekly[1].model, "Claude Opus 4.8");
        assert_eq!(
            u.model_weekly[1].resets_at.as_deref(),
            Some("2026-08-29T10:40:00Z")
        );
    }

    #[test]
    fn parse_model_weekly_missing_limits_is_empty_and_old_snapshots_deserialize() {
        let v: Value = serde_json::json!({"five_hour": {"utilization": 1.0}});
        assert!(parse_claude_usage(&v).model_weekly.is_empty());
        // A snapshot persisted before `model_weekly` existed still loads.
        let old = r#"{"fiveHour":{"utilization":1.0,"resetsAt":null},"sevenDay":null,"sevenDayOpus":null}"#;
        let u: ClaudeUsage = serde_json::from_str(old).unwrap();
        assert!(u.model_weekly.is_empty());
    }

    #[test]
    fn parse_grok_billing_weekly_credits_pool() {
        let v: Value = serde_json::from_str(
            r#"{
              "config": {
                "currentPeriod": {
                  "type": "USAGE_PERIOD_TYPE_WEEKLY",
                  "start": "2026-07-22T12:30:19.421585+00:00",
                  "end": "2026-07-29T12:30:19.421585+00:00"
                },
                "creditUsagePercent": 52.0,
                "productUsage": [
                  {"product": "GrokChat", "usagePercent": 48.0},
                  {"product": "GrokBuild", "usagePercent": 3.0}
                ],
                "onDemandCap": {"val": 0},
                "billingPeriodStart": "2026-07-22T12:30:19.421585+00:00",
                "billingPeriodEnd": "2026-07-29T12:30:19.421585+00:00"
              }
            }"#,
        )
        .unwrap();
        let u = parse_grok_billing(&v).unwrap();
        assert_eq!(u.used_percent, 52.0);
        assert_eq!(u.window_label, "7d");
        assert_eq!(u.build_percent, Some(3.0));
        assert_eq!(
            u.period_end.as_deref(),
            Some("2026-07-29T12:30:19.421585+00:00")
        );
    }

    #[test]
    fn parse_grok_billing_monthly_pool_fallback() {
        let v: Value = serde_json::from_str(
            r#"{
              "config": {
                "monthlyLimit": {"val": 15000},
                "used": {"val": 2359},
                "onDemandCap": {"val": 0},
                "billingPeriodStart": "2026-07-01T00:00:00+00:00",
                "billingPeriodEnd": "2026-08-01T00:00:00+00:00"
              }
            }"#,
        )
        .unwrap();
        let u = parse_grok_billing(&v).unwrap();
        assert!((u.used_percent - 15.726).abs() < 0.01);
        assert_eq!(u.window_label, "mo");
        assert_eq!(u.period_end.as_deref(), Some("2026-08-01T00:00:00+00:00"));
        assert_eq!(u.on_demand_cap, Some(0.0));
    }

    #[test]
    fn parse_grok_billing_rejects_zero_limit() {
        let v: Value =
            serde_json::from_str(r#"{"config":{"monthlyLimit":{"val":0},"used":{"val":1}}}"#)
                .unwrap();
        assert!(parse_grok_billing(&v).is_none());
    }

    #[test]
    fn urlencoding_form_encodes_specials() {
        assert_eq!(urlencoding_form("aB9-_.~"), "aB9-_.~");
        assert_eq!(urlencoding_form("a/b c"), "a%2Fb%20c");
    }

    #[test]
    fn parse_rfc3339_unix_basic_z() {
        // 2026-07-28T00:00:00Z
        let u = parse_rfc3339_unix("2026-07-28T00:00:00Z").unwrap();
        assert_eq!(unix_to_rfc3339_utc(u), "2026-07-28T00:00:00Z");
        // Fractional seconds stripped.
        let u2 = parse_rfc3339_unix("2026-07-28T14:08:44.883383Z").unwrap();
        assert_eq!(unix_to_rfc3339_utc(u2), "2026-07-28T14:08:44Z");
    }

    #[test]
    fn antigravity_usage_json() {
        let out = r#"{"conversation_id":"","status":"SUCCESS","response":"...","command":{"name":"usage","data":{"groups":[
            {"name":"Gemini Models","buckets":[
                {"id":"gemini-weekly","name":"Weekly Limit Remaining","window":"weekly","remaining_fraction":0.79,"reset_time":"2026-11-16T13:24:09Z"},
                {"id":"gemini-5h","name":"Five Hour Limit Remaining","window":"5h","remaining_fraction":0.91,"reset_time":"2026-11-10T09:24:09Z"}]},
            {"name":"Claude and GPT models","buckets":[
                {"id":"3p-weekly","name":"Weekly Limit Remaining","window":"weekly","remaining_fraction":1},
                {"id":"3p-5h","name":"Five Hour Limit Remaining","window":"5h","remaining_fraction":1,"disabled":true}]},
            {"name":"Gemini 4 Argon","buckets":[
                {"id":"argon-weekly","name":"Gemini 4 Argon Weekly Limit","remaining_fraction":0.5}]}]}}}"#;
        let u = parse_antigravity_usage(out).unwrap();
        let labels: Vec<&str> = u.windows.iter().map(|w| w.label.as_str()).collect();
        assert_eq!(labels, ["5h · gemini", "7d · gemini", "7d · claude/gpt", "7d · gemini 4 argon"]);
        assert!((u.windows[0].used_percent - 9.0).abs() < 1e-9);
        assert!((u.windows[1].used_percent - 21.0).abs() < 1e-9);
        assert_eq!(u.windows[0].resets_at.as_deref(), Some("2026-11-10T09:24:09Z"));
        assert_eq!(u.windows[2].resets_at, None);
        assert!(parse_antigravity_usage(r#"{"status":"SUCCESS","command":{"data":{"groups":[]}}}"#).is_err());
        assert!(parse_antigravity_usage(r#"{"status":"ERROR"}"#).unwrap_err().contains("ERROR"));
    }

    #[test]
    fn zcode_quota_windows_and_refusal() {
        let body = serde_json::json!({"code":200,"success":true,"data":{"level":"pro","limits":[
            {"type":"CREDIT_LIMIT","unit":3,"number":5,"usage":12000,"currentValue":853,"remaining":11146,"percentage":7,"nextResetTime":1793106121817u64},
            {"type":"CREDIT_LIMIT","unit":6,"number":1,"usage":60000,"currentValue":853,"percentage":1,"nextResetTime":1793673220956u64},
            {"type":"TIME_LIMIT","unit":5,"number":1,"percentage":40}
        ]}});
        let u = parse_zcode_quota("bigmodel", &body).unwrap();
        assert_eq!(u.level.as_deref(), Some("pro"));
        let labels: Vec<&str> = u.windows.iter().map(|w| w.label.as_str()).collect();
        assert_eq!(labels, ["5h", "7d", "mcp · mo"]);
        assert!((u.windows[0].used_percent - 853.0 * 100.0 / 12000.0).abs() < 1e-9);
        assert_eq!(u.windows[0].resets_at, Some(1793106121));
        assert_eq!((u.windows[2].used_percent, u.windows[2].resets_at), (40.0, None));
        let refused = serde_json::json!({"code":500,"msg":"no coding plan","success":false});
        assert!(parse_zcode_quota("zai", &refused).unwrap_err().contains("no coding plan"));
    }

    #[test]
    fn amp_usage_reads_the_tier_pool_and_workspace_credit() {
        let out = "Signed in as someone@example.com (handle)\n**Amp Megawatt Tier:** agent usage $10.00 of $10.00 remaining (100%), orb usage 750h of 750h a1.small orb hours remaining (100%) - period 2026-12-01 to 2027-01-01, resets upon renewal in 1 month\n**Workspace team-a:** $0.00 remaining - https://ampcode.com/workspaces/team-a\n\n## How Usage Is Charged\n";
        let usage = parse_amp_usage(out).unwrap();
        let tier = usage.tier.clone().unwrap();
        assert_eq!(tier.name, "Amp Megawatt Tier");
        assert_eq!((tier.remaining_usd, tier.total_usd, tier.remaining_percent), (10.0, 10.0, Some(100.0)));
        assert_eq!(tier.period_end.as_deref(), Some("2027-01-01"));
        assert_eq!(usage.workspaces, vec![AmpWorkspace { name: "team-a".into(), remaining_usd: 0.0 }]);
        // The account line is never kept.
        assert!(!format!("{usage:?}").contains("example.com"));
    }

    #[test]
    fn amp_usage_handles_partial_balances_and_unknown_output() {
        let partial = "**Amp Tier:** agent usage $1,234.50 of $2,000.00 remaining (62%) - period 2026-01-01 to 2026-02-01\n";
        let tier = parse_amp_usage(partial).unwrap().tier.unwrap();
        assert_eq!((tier.remaining_usd, tier.total_usd), (1234.5, 2000.0));
        let only_workspace = parse_amp_usage("**Workspace w:** $5.25 remaining\n").unwrap();
        assert!(only_workspace.tier.is_none());
        assert_eq!(only_workspace.workspaces[0].remaining_usd, 5.25);
        assert!(parse_amp_usage("Not signed in\n").is_err());
        assert!(parse_amp_usage("").is_err());
    }

    #[test]
    fn amp_thread_usage_reads_cost_tokens_and_requests() {
        let out = "# Thread Usage\n## Title\nScope: Entire lifetime of this thread.\nCost: $0.42\nTotal tokens: 56,099\nInput tokens: 56,073 (1,409 cache reads)\nRequests: 3\n";
        assert_eq!(
            parse_amp_thread_usage(out).unwrap(),
            AmpThreadUsage { cost_usd: 0.42, total_tokens: 56099, requests: 3 }
        );
        assert!(parse_amp_thread_usage("Usage information is currently unavailable for this thread.").is_err());
    }

    #[test]
    fn amp_thread_ids_are_checked_before_reaching_a_command() {
        assert!(is_amp_thread_id("T-01a230ce-3d53-75ad-b31f-15ae4976d4ac"));
        assert!(!is_amp_thread_id("T-; rm -rf /"));
        assert!(!is_amp_thread_id("S-abc"));
        assert!(!is_amp_thread_id("T-"));
    }
}
