//! Public account sharing: device linking, share records, and the tunnel that serves shared apps over URLs.

use super::{e2ee::ServerKeys, share_policy::ShareScope};
use crate::host::AppCtx;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::{Mutex, OnceLock},
    time::Duration,
};

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocalShare {
    #[serde(flatten)]
    scope: ShareScope,
    secret: String,
    password_hash: Option<String>,
    #[serde(default)]
    allowed_accounts: Vec<String>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Config {
    origin: String,
    device_id: String,
    token: String,
    shares: HashMap<String, LocalShare>,
}
struct Linking {
    origin: String,
    code: String,
    poll_token: String,
}
static LINKING: OnceLock<Mutex<HashMap<PathBuf, Linking>>> = OnceLock::new();
static RUNNING: OnceLock<Mutex<HashSet<PathBuf>>> = OnceLock::new();
static FILE_LOCK: Mutex<()> = Mutex::new(());
const CONFIG: &str = "vlx-public-sharing.json";
// 30 unambiguous uppercase alphanumeric characters (excludes 0, 1, I, L, O, U).
const AUTH_CODE_ALPHABET: &str = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const AUTH_CODE_LEN: usize = 12;

fn current_origin() -> String {
    crate::server_region::current().site_origin().to_string()
}

/// Resolves the active account service origin. Official VelaTerm origins always follow the
/// currently selected server region so switching between global and China takes effect immediately
/// for already-linked hosts; non-official origins (local test servers) are preserved verbatim.
fn effective_origin(saved: Option<&str>) -> String {
    match saved {
        Some(origin) if !crate::server_region::is_official_origin(origin) => origin.to_string(),
        _ => current_origin(),
    }
}

/// Notifies active relay tunnels that the server region preference changed.
pub fn on_region_changed() {
    super::share_tunnel::notify_region_changed();
}

fn safe_endpoint_label(path: &str) -> &'static str {
    let base = path.split('?').next().unwrap_or(path);
    if base == "/api/device-link" {
        return "/api/device-link";
    }
    if base == "/api/device-link/redeem-code" {
        return "/api/device-link/redeem-code";
    }
    if base == "/api/device-link/host/status" {
        return "/api/device-link/host/status";
    }
    if base == "/api/device-link/host/logout" {
        return "/api/device-link/host/logout";
    }
    if base == "/api/device-link/host/remote" {
        return "/api/device-link/host/remote";
    }
    if base.starts_with("/api/device-link/host/remote/") {
        return "/api/device-link/host/remote/:id";
    }
    if base == "/api/device-link/host/auth-code" {
        return "/api/device-link/host/auth-code";
    }
    if base.starts_with("/api/device-link/host/auth-code/") {
        return "/api/device-link/host/auth-code/:id";
    }
    if base == "/api/device-link/host/grants" {
        return "/api/device-link/host/grants";
    }
    if base == "/api/device-link/host/shared-scopes" {
        return "/api/device-link/host/shared-scopes";
    }
    if base == "/api/device-link/host/share-ready" {
        return "/api/device-link/host/share-ready";
    }
    if base == "/api/device-link/host/browser-ticket" {
        return "/api/device-link/host/browser-ticket";
    }
    if base.ends_with("/poll") && base.starts_with("/api/device-link/") {
        return "/api/device-link/:code/poll";
    }
    "/api/device-link/other"
}

fn log_request_failure(method: &str, origin: &str, path: &str, kind: &str, status: Option<u16>) {
    let host = url::Url::parse(origin)
        .ok()
        .and_then(|u| u.host_str().map(str::to_string))
        .unwrap_or_else(|| "unknown".into());
    crate::diagnostics::record(
        "WARN",
        "public_account_http_failure",
        json!({
            "method": method,
            "host": host,
            "endpoint": safe_endpoint_label(path),
            "kind": kind,
            "status": status,
        }),
    );
}

fn random() -> String {
    format!(
        "{}{}",
        uuid::Uuid::new_v4().simple(),
        uuid::Uuid::new_v4().simple()
    )
}
fn load(app: &AppCtx) -> Result<Config, String> {
    let bytes = std::fs::read(app.data_dir()?.join(CONFIG))
        .map_err(|_| "Link this device to your account first")?;
    serde_json::from_slice(&bytes).map_err(|_| "Invalid public sharing configuration".into())
}
fn save(app: &AppCtx, config: &Config) -> Result<(), String> {
    let path = app.data_dir()?.join(CONFIG);
    let pending = path.with_extension("new");
    super::write_owner_only(
        &pending,
        &serde_json::to_vec(config).map_err(|_| "Cannot encode sharing configuration")?,
    )
    .map_err(|_| "Cannot save sharing configuration")?;
    std::fs::rename(pending, path).map_err(|_| "Cannot save sharing configuration".into())
}
fn request(
    origin: &str,
    path: &str,
    token: Option<&str>,
    body: Option<&Value>,
) -> Result<Value, String> {
    request_method(
        origin,
        path,
        token,
        body,
        if body.is_some() { "POST" } else { "GET" },
    )
}
fn request_method(
    origin: &str,
    path: &str,
    token: Option<&str>,
    body: Option<&Value>,
    method: &str,
) -> Result<Value, String> {
    let agent = crate::net_proxy::ureq_builder_for(origin)
        .timeout(Duration::from_secs(40))
        .redirects(0)
        .build();
    let mut req = agent
        .request(method, &format!("{origin}{path}"))
        .set("Origin", origin);
    if let Some(token) = token {
        req = req.set("Authorization", &format!("Bearer {token}"));
    }
    let response = match if let Some(body) = body {
        req.set("Content-Type", "application/json")
            .send_string(&body.to_string())
    } else {
        req.call()
    } {
        Ok(resp) => resp,
        Err(ureq::Error::Status(status, _)) => {
            log_request_failure(method, origin, path, "http_status", Some(status));
            return Err("Public account service is unavailable or rejected the request".into());
        }
        Err(ureq::Error::Transport(err)) => {
            log_request_failure(method, origin, path, &format!("{:?}", err.kind()), None);
            return Err("Public account service is unavailable or rejected the request".into());
        }
    };
    use std::io::Read;
    let mut bytes = Vec::new();
    response
        .into_reader()
        .take(3 * 1024 * 1024)
        .read_to_end(&mut bytes)
        .map_err(|_| "Cannot read relay response")?;
    if bytes.is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_slice(&bytes).map_err(|_| "Invalid public account service response".into())
}

/// Sends an HTTP request to the account service and maps failures to stable machine-readable error
/// codes so callers never expose raw HTTP status codes or upstream text to users.
fn request_classified(
    origin: &str,
    path: &str,
    token: Option<&str>,
    body: Option<&Value>,
    method: &str,
) -> Result<Value, String> {
    use std::io::Read;
    let agent = crate::net_proxy::ureq_builder_for(origin)
        .timeout(Duration::from_secs(40))
        .redirects(0)
        .build();
    let mut req = agent
        .request(method, &format!("{origin}{path}"))
        .set("Origin", origin);
    if let Some(token) = token {
        req = req.set("Authorization", &format!("Bearer {token}"));
    }
    let response = match if let Some(body) = body {
        req.set("Content-Type", "application/json")
            .send_string(&body.to_string())
    } else {
        req.call()
    } {
        Ok(resp) => resp,
        Err(ureq::Error::Status(status, response)) => {
            if status == 429 {
                return Err("account_auth_code_rate_limited".into());
            }
            if status == 401 {
                return Err("account_auth_required".into());
            }
            if status == 400 {
                let mut err_bytes = Vec::new();
                let _ = response
                    .into_reader()
                    .take(64 * 1024)
                    .read_to_end(&mut err_bytes);
                if let Ok(parsed) = serde_json::from_slice::<Value>(&err_bytes) {
                    match parsed["code"].as_str() {
                        Some("invalid_or_expired_code") => {
                            return Err("account_auth_code_invalid".into());
                        }
                        Some("invalid_request") => {
                            return Err("account_auth_code_invalid_request".into());
                        }
                        _ => {}
                    }
                }
            }
            log_request_failure(method, origin, path, "http_status", Some(status));
            return Err("account_service_unavailable".into());
        }
        Err(ureq::Error::Transport(err)) => {
            log_request_failure(method, origin, path, &format!("{:?}", err.kind()), None);
            return Err("account_service_unavailable".into());
        }
    };
    let mut bytes = Vec::new();
    response
        .into_reader()
        .take(3 * 1024 * 1024)
        .read_to_end(&mut bytes)
        .map_err(|_| "account_service_unavailable")?;
    if bytes.is_empty() {
        return Ok(Value::Null);
    }
    serde_json::from_slice(&bytes).map_err(|_| "account_service_unavailable".into())
}

/// Queries `/api/device-link/host/status`, treating HTTP 401 as unlinked and retrying once on
/// transient transport failures to absorb brief connection jitter right after login.
fn fetch_host_status(origin: &str, token: &str) -> Result<Value, String> {
    use std::io::Read;
    let path = "/api/device-link/host/status";
    for attempt in 0..2 {
        let agent = crate::net_proxy::ureq_builder_for(origin)
            .timeout(Duration::from_secs(20))
            .redirects(0)
            .build();
        let res = agent
            .get(&format!("{origin}{path}"))
            .set("Origin", origin)
            .set("Authorization", &format!("Bearer {token}"))
            .call();
        match res {
            Ok(response) => {
                let mut bytes = Vec::new();
                response
                    .into_reader()
                    .take(3 * 1024 * 1024)
                    .read_to_end(&mut bytes)
                    .map_err(|_| "account_service_unavailable")?;
                return serde_json::from_slice(&bytes)
                    .map_err(|_| "account_service_unavailable".into());
            }
            Err(ureq::Error::Status(401, _)) => {
                return Ok(json!({ "linked": false }));
            }
            Err(ureq::Error::Status(status, _)) => {
                log_request_failure("GET", origin, path, "http_status", Some(status));
                return Err("account_service_unavailable".into());
            }
            Err(ureq::Error::Transport(err)) => {
                if attempt == 0 {
                    std::thread::sleep(Duration::from_millis(300));
                    continue;
                }
                log_request_failure("GET", origin, path, &format!("{:?}", err.kind()), None);
                return Err("account_service_unavailable".into());
            }
        }
    }
    Err("account_service_unavailable".into())
}

/// Normalizes a user-supplied one-time authorization code by removing whitespace and hyphens,
/// uppercasing ASCII letters, and validating its 12-character unambiguous alphabet.
pub fn normalize_auth_code(raw: &str) -> Result<String, String> {
    let mut cleaned = String::with_capacity(AUTH_CODE_LEN);
    for ch in raw.chars() {
        if ch.is_whitespace() || ch == '-' {
            continue;
        }
        let upper = ch.to_ascii_uppercase();
        if !AUTH_CODE_ALPHABET.contains(upper) || cleaned.len() >= AUTH_CODE_LEN {
            return Err("account_auth_code_invalid".into());
        }
        cleaned.push(upper);
    }
    if cleaned.len() != AUTH_CODE_LEN {
        return Err("account_auth_code_invalid".into());
    }
    Ok(cleaned)
}

/// Generates a one-time short-lived authorization code for the currently linked account.
pub fn create_auth_code(app: &AppCtx) -> Result<Value, String> {
    let config = load(app).map_err(|_| "account_auth_required")?;
    let origin = effective_origin(Some(&config.origin));
    request_classified(
        &origin,
        "/api/device-link/host/auth-code",
        Some(&config.token),
        Some(&json!({})),
        "POST",
    )
}

/// Revokes a previously generated authorization code owned by the currently linked account.
pub fn revoke_auth_code(app: &AppCtx, id: &str) -> Result<(), String> {
    if uuid::Uuid::parse_str(id).is_err() {
        return Err("account_auth_code_invalid_request".into());
    }
    let config = load(app).map_err(|_| "account_auth_required")?;
    let origin = effective_origin(Some(&config.origin));
    request_classified(
        &origin,
        &format!("/api/device-link/host/auth-code/{id}"),
        Some(&config.token),
        None,
        "DELETE",
    )?;
    Ok(())
}

/// Redeems a one-time authorization code against the selected VelaTerm account service and persists
/// the newly issued independent device credential.
pub fn redeem_auth_code(app: &AppCtx, raw_code: &str, name: Option<&str>) -> Result<Value, String> {
    redeem_auth_code_with_origin(app, &current_origin(), raw_code, name)
}

fn redeem_auth_code_with_origin(
    app: &AppCtx,
    origin: &str,
    raw_code: &str,
    name: Option<&str>,
) -> Result<Value, String> {
    let normalized = normalize_auth_code(raw_code)?;
    // Avoid consuming a valid one-time code when this host is already actively linked.
    if let Ok(existing) = load(app) {
        let existing_origin = effective_origin(Some(&existing.origin));
        let status = fetch_host_status(&existing_origin, &existing.token)?;
        if status["linked"] == true {
            return Err("account_already_linked".into());
        }
    }
    let dir = app.data_dir()?;
    let keys = ServerKeys::load_or_create(&dir)?;
    let device_name: String = name
        .map(str::trim)
        .filter(|v| !v.is_empty())
        .map(str::to_string)
        .or_else(|| {
            sysinfo::System::host_name()
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty())
        })
        .unwrap_or_else(|| "VelaTerm".into())
        .chars()
        .take(120)
        .collect();
    let result = request_classified(
        origin,
        "/api/device-link/redeem-code",
        None,
        Some(&json!({
            "code": normalized,
            "name": device_name,
            "publicKey": keys.public_key_b64(),
        })),
        "POST",
    )?;
    let device_id = result["device"]["id"]
        .as_str()
        .ok_or("account_service_unavailable")?
        .to_string();
    let token = result["token"]
        .as_str()
        .ok_or("account_service_unavailable")?
        .to_string();
    let config = Config {
        origin: origin.to_string(),
        device_id: device_id.clone(),
        token,
        shares: HashMap::new(),
    };
    let _lock = FILE_LOCK
        .lock()
        .map_err(|_| "account_service_unavailable")?;
    save(app, &config).map_err(|_| "account_service_unavailable")?;
    if let Ok(mut attempts) = LINKING.get_or_init(Default::default).lock() {
        attempts.remove(&dir);
    }
    Ok(json!({
        "linked": true,
        "deviceId": device_id,
        "account": result["account"],
    }))
}

/// Device token of the current account link. The tunnel uses it to notice that the account was unlinked or
/// relinked and stop dialing with stale credentials.
pub fn config_token(app: &AppCtx) -> Option<String> {
    load(app).ok().map(|config| config.token)
}

/// Account service origin of the current link, when this device is linked.
pub fn account_origin(app: &AppCtx) -> Option<String> {
    load(app)
        .ok()
        .map(|config| effective_origin(Some(&config.origin)))
}

/// Resolves a tunnel-injected grant and account against the host's local share records. Returns the scope
/// only when the host still has that share and the account is allowed to use it.
pub fn share_scope_for(app: &AppCtx, share_id: &str, account_id: &str) -> Option<ShareScope> {
    let config = load(app).ok()?;
    let share = config.shares.get(share_id)?;
    // An empty allow-list means the share was created for the owning account only and no grant sync has
    // filled the owner in yet; treat it as not yet authorized rather than open to everyone.
    if !share
        .allowed_accounts
        .iter()
        .any(|allowed| allowed == account_id)
    {
        return None;
    }
    let mut scope = share.scope.clone();
    scope.push_authority = Some((share_id.to_string(), account_id.to_string()));
    Some(scope)
}

/// Whether a share connection belongs to the account that owns this host. The owner is always the first
/// allowed account: `enable` records it alone and `sync_grants` puts the grant owner ahead of invitees.
pub fn visitor_is_owner(app: &AppCtx, scope: &ShareScope) -> bool {
    let Some((share_id, account_id)) = &scope.push_authority else {
        return false;
    };
    load(app)
        .ok()
        .and_then(|config| config.shares.get(share_id)?.allowed_accounts.first().cloned())
        .is_some_and(|owner| &owner == account_id)
}

/// Mints a one-time browser session on the relay and returns the URL a desktop window should load. The
/// destination is the selected device's remote page, or the specific grant when one is given.
pub fn browser_ticket_url(
    app: &AppCtx,
    device_id: &str,
    grant_id: Option<&str>,
) -> Result<String, String> {
    let config = load(app)?;
    let mut body = json!({"deviceId": device_id});
    if let Some(grant) = grant_id {
        body["grantId"] = json!(grant);
    }
    let origin = effective_origin(Some(&config.origin));
    let result = request(
        &origin,
        "/api/device-link/host/browser-ticket",
        Some(&config.token),
        Some(&body),
    )?;
    result["url"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| "Invalid browser ticket response".into())
}

pub fn dispatch(app: &AppCtx, cmd: &str, args: &Value) -> Result<Value, String> {
    match cmd {
        "public_account_status" => {
            if let Ok(config) = load(app) {
                let origin = effective_origin(Some(&config.origin));
                match fetch_host_status(&origin, &config.token) {
                    Ok(status) => {
                        if status["linked"] == false {
                            return Ok(json!({"linked":false,"origin":origin}));
                        }
                        start(app)?;
                        Ok(
                            json!({"linked":true,"deviceId":config.device_id,"origin":origin,"account":status["account"]}),
                        )
                    }
                    Err(_) => Ok(
                        json!({"linked":true,"offline":true,"deviceId":config.device_id,"origin":origin}),
                    ),
                }
            } else {
                Ok(json!({"linked":false,"origin":current_origin()}))
            }
        }
        "public_account_logout" => {
            let local_only = args["localOnly"].as_bool().unwrap_or(false);
            unlink_with_options(app, local_only)?;
            Ok(Value::Null)
        }
        "public_account_remote_devices" => {
            let config = load(app)?;
            let origin = effective_origin(Some(&config.origin));
            request(
                &origin,
                "/api/device-link/host/remote",
                Some(&config.token),
                None,
            )
        }
        "public_account_remote_disable" => {
            let _lock = FILE_LOCK.lock().map_err(|_| "Remote access unavailable")?;
            let mut config = load(app)?;
            let origin = effective_origin(Some(&config.origin));
            let id = args["id"]
                .as_str()
                .filter(|v| uuid::Uuid::parse_str(v).is_ok())
                .ok_or("Invalid remote access ID")?;
            request_method(
                &origin,
                &format!("/api/device-link/host/remote/{id}"),
                Some(&config.token),
                None,
                "DELETE",
            )?;
            config.shares.remove(id);
            save(app, &config)?;
            Ok(Value::Null)
        }
        "public_account_link" => {
            let (url, public_key) = begin_link(app, None)?;
            Ok(json!({"url":url,"publicKey":public_key}))
        }
        "public_account_poll" => {
            if !finish_link(app)? {
                return Ok(json!({"linked":false}));
            }
            start(app)?;
            Ok(json!({"linked":true}))
        }
        "public_account_auth_code_create" => create_auth_code(app),
        "public_account_auth_code_revoke" => {
            let id = args["id"]
                .as_str()
                .ok_or_else(|| "account_auth_code_invalid_request".to_string())?;
            revoke_auth_code(app, id)?;
            Ok(Value::Null)
        }
        "public_account_redeem_code" => {
            let code = args["code"]
                .as_str()
                .ok_or_else(|| "account_auth_code_invalid".to_string())?;
            let name = args["name"].as_str();
            let result = redeem_auth_code(app, code, name)?;
            start(app)?;
            Ok(result)
        }
        "public_account_remote_enable" => {
            let scope: ShareScope =
                serde_json::from_value(args.clone()).map_err(|_| "Invalid sharing scope")?;
            let id = enable(app, scope)?;
            start(app)?;
            Ok(json!({"id":id}))
        }
        "public_remote_options" => {
            // Scope picker data for the account Remote panel: projects and AI conversations the host could
            // expose. Only names and opaque IDs leave this call.
            let tree = crate::command_core::list_tree(app)?;
            let sessions = ShareScope {
                scope: "machine".into(),
                target_id: None,
                push_authority: None,
            }
            .dispatch(app, "shared_sessions", &json!({}))?;
            Ok(json!({
                "options": {"scopes": ["machine", "project", "session"]},
                "projects": tree.projects.iter().map(|p| json!({"id":p.id,"name":p.name})).collect::<Vec<_>>(),
                "sessions": sessions,
            }))
        }
        "public_account_remote_url" => {
            // Returns the relay URL for the account Remote window. The browser-ticket endpoint mints a
            // one-time browser session with this device's credential, so the window starts logged in.
            let device_id = args["deviceId"]
                .as_str()
                .filter(|v| uuid::Uuid::parse_str(v).is_ok())
                .ok_or("Invalid device ID")?;
            let grant_id = args["grantId"].as_str();
            let url = browser_ticket_url(app, device_id, grant_id)?;
            Ok(json!({"url": url}))
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "public_account_remote_prepare" => {
            // Sidecar counterpart to Tauri's `open_account_remote_window`: attempts a full-access
            // loopback `remote_proxy` upgrade when `fullGrantId` is provided, falling back to the
            // standard browser-ticket relay URL while reporting approval or version-mismatch state.
            use super::{e2ee::ServerKeys, remote_proxy};
            let device_id = args["deviceId"]
                .as_str()
                .filter(|v| uuid::Uuid::parse_str(v).is_ok())
                .ok_or("Invalid device ID")?;
            let grant_id = args["grantId"].as_str();
            let full_grant_id = args["fullGrantId"]
                .as_str()
                .filter(|v| uuid::Uuid::parse_str(v).is_ok());

            let mut outcome = json!({"access": "chat"});
            if let Some(full) = full_grant_id {
                let attempt = (|| -> Result<_, String> {
                    let relay = remote_proxy::RelaySession::open(app, device_id, full)?;
                    let keys = std::sync::Arc::new(ServerKeys::load_or_create(&app.data_dir()?)?);
                    let probe = relay.probe(keys.public_key_b64())?;
                    Ok((relay, keys, probe))
                })();
                if let Ok((relay, keys, probe)) = attempt {
                    let host_version = probe["version"].as_str().unwrap_or_default().to_string();
                    let same_version = host_version == env!("CARGO_PKG_VERSION");
                    if probe["access"] == "full" && same_version {
                        if let Some(host_key) = probe["e2eeKey"].as_str() {
                            let proxy = remote_proxy::start(relay, keys, host_key.to_string())?;
                            let entry_url = proxy.entry_url.clone();
                            let proxy_id = remote_proxy::register_managed(proxy);
                            let defaults = host_ui_defaults(app);
                            return Ok(json!({
                                "access": "full",
                                "url": entry_url,
                                "proxyId": proxy_id,
                                "defaults": defaults,
                            }));
                        }
                    }
                    outcome["approval"] = probe["approval"].clone();
                    outcome["fingerprint"] = probe["fingerprint"].clone();
                    if probe["access"] == "full" && !same_version {
                        outcome["hostVersion"] = json!(host_version);
                    }
                }
            }
            let url = browser_ticket_url(app, device_id, grant_id)?;
            outcome["url"] = json!(url);
            Ok(outcome)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "public_account_remote_proxy_stop" => {
            let proxy_id = args["proxyId"].as_str().ok_or("Missing proxyId")?;
            let stopped = super::remote_proxy::stop_managed(proxy_id);
            Ok(json!({"stopped": stopped}))
        }
        _ => Err("Unknown public sharing command".into()),
    }
}

/// Collect client-local UI preferences from this host's `app_settings` so freshly opened Electron
/// remote windows inherit the operator's local language, theme, and zoom on first load.
#[cfg(any(feature = "gui", feature = "sidecar"))]
fn host_ui_defaults(app: &AppCtx) -> serde_json::Map<String, Value> {
    let settings = app
        .db()
        .conn
        .lock()
        .ok()
        .and_then(|conn| crate::db::repo::get_app_settings(&conn).ok())
        .unwrap_or_default();
    let mut seed = serde_json::Map::new();
    for key in ["vlx-lang", "vlx-theme", "vlx-sound", "vlx-notify", "vlx-ui-zoom"] {
        if let Some(val) = settings.get(key) {
            seed.insert(key.to_string(), Value::String(val.clone()));
        }
    }
    if let Some(raw) = settings.get("vlx-settings") {
        if let Ok(Value::Object(obj)) = serde_json::from_str::<Value>(raw) {
            const LOCAL_FIELDS: &[&str] = &[
                "darkStyle", "lightStyle", "darkAccent", "lightAccent", "accent",
                "density", "paneStyle", "dividerStyle", "navLayout",
                "uiFontSize", "uiFontFamily", "uiMonoFontFamily",
                "fontSize", "fontFamily", "lineHeight", "termCursorStyle",
                "termCursorBlink", "termScrollback", "termRenderer", "termScrollSpeed",
                "chatFontSize", "chatMonoFontSize", "chatLineHeight", "chatCodeFontFamily",
                "editorFontSize", "editorFontFamily", "editorLineHeight", "editorTabSize",
                "editorWordWrap", "shortcuts", "shortcutPreset",
            ];
            let mut filtered = serde_json::Map::new();
            for field in LOCAL_FIELDS {
                if let Some(val) = obj.get(*field) {
                    filtered.insert((*field).to_string(), val.clone());
                }
            }
            if !filtered.is_empty() {
                if let Ok(serialized) = serde_json::to_string(&Value::Object(filtered)) {
                    seed.insert("vlx-settings".to_string(), Value::String(serialized));
                }
            }
        }
    }
    seed
}

/// Starts device linking: registers this host's name and E2EE key with the account service and returns the
/// confirmation page URL and the public key. The pending code stays in memory until [`finish_link`] succeeds.
pub fn begin_link(app: &AppCtx, name: Option<&str>) -> Result<(String, String), String> {
    let origin = current_origin();
    let keys = ServerKeys::load_or_create(&app.data_dir()?)?;
    let name = name
        .map(str::to_string)
        .or_else(sysinfo::System::host_name)
        .unwrap_or_else(|| "VelaTerm".into());
    let result = request(
        &origin,
        "/api/device-link",
        None,
        Some(&json!({"name":name,"publicKey":keys.public_key_b64()})),
    )?;
    let get = |key: &str| {
        result
            .get(key)
            .and_then(Value::as_str)
            .map(str::to_string)
            .ok_or("Invalid device linking response")
    };
    let url = get("url")?;
    LINKING
        .get_or_init(Default::default)
        .lock()
        .map_err(|_| "Device linking unavailable")?
        .insert(
            app.data_dir()?,
            Linking {
                origin,
                code: get("code")?,
                poll_token: get("pollToken")?,
            },
        );
    Ok((url, keys.public_key_b64().to_string()))
}

/// Polls the pending link once. Returns true after the account confirmed this device and the credential was
/// saved; the caller decides whether to start sharing in this process.
pub fn finish_link(app: &AppCtx) -> Result<bool, String> {
    let mut attempts = LINKING
        .get_or_init(Default::default)
        .lock()
        .map_err(|_| "Device linking unavailable")?;
    let dir = app.data_dir()?;
    let attempt = attempts.get(&dir).ok_or("Start account linking first")?;
    let result = request(
        &attempt.origin,
        &format!("/api/device-link/{}/poll", attempt.code),
        Some(&attempt.poll_token),
        Some(&json!({})),
    )?;
    if result.is_null() {
        return Ok(false);
    }
    let config = Config {
        origin: attempt.origin.clone(),
        device_id: result["device"]["id"]
            .as_str()
            .ok_or("Invalid device ID")?
            .into(),
        token: result["token"]
            .as_str()
            .ok_or("Invalid device credential")?
            .into(),
        shares: HashMap::new(),
    };
    let _lock = FILE_LOCK
        .lock()
        .map_err(|_| "Sharing configuration unavailable")?;
    save(app, &config)?;
    attempts.remove(&dir);
    Ok(true)
}

/// Signs this device out of the account service and deletes the local credential and share records.
pub fn unlink(app: &AppCtx) -> Result<(), String> {
    unlink_with_options(app, false)
}

fn unlink_with_options(app: &AppCtx, local_only: bool) -> Result<(), String> {
    let config = load(app)?;
    let origin = effective_origin(Some(&config.origin));
    if local_only {
        if let Ok(status) = fetch_host_status(&origin, &config.token) {
            if status["linked"] == true {
                let _ = request(
                    &origin,
                    "/api/device-link/host/logout",
                    Some(&config.token),
                    Some(&json!({})),
                );
            }
        }
    } else {
        let status = fetch_host_status(&origin, &config.token)?;
        if status["linked"] == true {
            request(
                &origin,
                "/api/device-link/host/logout",
                Some(&config.token),
                Some(&json!({})),
            )?;
        }
    }
    let _lock = FILE_LOCK
        .lock()
        .map_err(|_| "Sharing configuration unavailable")?;
    let dir = app.data_dir()?;
    std::fs::remove_file(dir.join(CONFIG))
        .map_err(|_| "Cannot remove device credential")?;
    if let Ok(mut running) = RUNNING.get_or_init(Default::default).lock() {
        running.remove(&dir);
    }
    // Wake any active tunnel loop so it observes the removed configuration immediately.
    super::share_tunnel::notify_region_changed();
    // The tunnel notices the missing configuration and stops; the loopback share server is closed here
    // so a logged-out device keeps no share surface listening.
    super::share_server::stop();
    Ok(())
}

/// Local summary read directly from `vlx-public-sharing.json` without network I/O.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalRelaySummary {
    pub origin: String,
    pub device_id: String,
    pub shares: Vec<String>,
}

/// Returns the local account-link summary without contacting the remote account service.
pub fn local_summary(app: &AppCtx) -> Option<LocalRelaySummary> {
    let config = load(app).ok()?;
    Some(LocalRelaySummary {
        origin: effective_origin(Some(&config.origin)),
        device_id: config.device_id,
        shares: config.shares.values().map(|s| s.scope.scope.clone()).collect(),
    })
}

/// Whether the outbound account relay tunnel currently holds a live WebSocket connection.
pub fn is_tunnel_online(app: &AppCtx) -> bool {
    app.data_dir()
        .ok()
        .is_some_and(|dir| super::share_tunnel::is_connected(&dir))
}

/// Stops the local share surface and clears the running guard when `vlx-public-sharing.json` was removed
/// out-of-process (for example by `vela-server unlink` while the daemon is running).
pub fn stop_if_unlinked(app: &AppCtx) {
    if load(app).is_err() {
        if let Ok(dir) = app.data_dir() {
            if let Ok(mut running) = RUNNING.get_or_init(Default::default).lock() {
                running.remove(&dir);
            }
        }
        super::share_server::stop();
    }
}

/// Account link state queried with a bounded timeout so `vela-server status` and container health checks
/// never stall when offline. Falls back to the persisted local credential summary on transient network errors.
pub fn link_status_fast(app: &AppCtx, timeout: Duration) -> Result<Option<Value>, String> {
    let Ok(config) = load(app) else { return Ok(None) };
    let origin = effective_origin(Some(&config.origin));
    let shares: Vec<String> = config.shares.values().map(|s| s.scope.scope.clone()).collect();
    let url = format!("{origin}/api/device-link/host/status");
    let agent = crate::net_proxy::ureq_builder_for(&url)
        .timeout(timeout)
        .redirects(0)
        .build();
    let resp = agent
        .get(&url)
        .set("Origin", &origin)
        .set("Authorization", &format!("Bearer {}", config.token))
        .call();
    match resp {
        Ok(response) => {
            use std::io::Read;
            let mut bytes = Vec::new();
            let _ = response.into_reader().take(3 * 1024 * 1024).read_to_end(&mut bytes);
            if let Ok(mut status) = serde_json::from_slice::<Value>(&bytes) {
                status["origin"] = json!(origin);
                status["deviceId"] = json!(config.device_id);
                status["shares"] = json!(shares);
                return Ok(Some(status));
            }
        }
        Err(ureq::Error::Status(401, _)) => {
            return Ok(Some(json!({
                "linked": false,
                "origin": origin,
                "deviceId": config.device_id,
                "shares": shares,
            })));
        }
        Err(_) => {}
    }
    Ok(Some(json!({
        "linked": true,
        "offline": true,
        "origin": origin,
        "deviceId": config.device_id,
        "shares": shares,
    })))
}

/// Account link state without starting any service: `None` when this device was never linked, otherwise
/// the account service's answer plus the local device ID.
pub fn link_status(app: &AppCtx) -> Result<Option<Value>, String> {
    let Ok(config) = load(app) else { return Ok(None) };
    let origin = effective_origin(Some(&config.origin));
    let mut status = fetch_host_status(&origin, &config.token)?;
    status["origin"] = json!(origin);
    status["deviceId"] = json!(config.device_id);
    status["shares"] = json!(config.shares.values().map(|s| &s.scope.scope).collect::<Vec<_>>());
    Ok(Some(status))
}

/// Makes sure the whole workspace is shared with the account, so a freshly linked headless host shows up
/// in the Remote list without any further step. Returns the grant ID.
pub fn ensure_workspace_share(app: &AppCtx) -> Result<String, String> {
    let existing = load(app)?
        .shares
        .into_iter()
        .find(|(_, share)| share.scope.scope == "machine")
        .map(|(id, _)| id);
    match existing {
        Some(id) => Ok(id),
        None => enable(
            app,
            ShareScope {
                scope: "machine".into(),
                target_id: None,
                push_authority: None,
            },
        ),
    }
}

/// Creates a remote access grant for `scope` on the account service and records it locally.
fn enable(app: &AppCtx, scope: ShareScope) -> Result<String, String> {
    let _lock = FILE_LOCK
        .lock()
        .map_err(|_| "Sharing configuration unavailable")?;
    let mut config = load(app)?;
    // Validate the target against host-owned records before asking the relay to create the grant.
    let tree = crate::command_core::list_tree(app)?;
    let valid = match scope.scope.as_str() {
        "machine" => scope.target_id.is_none(),
        "project" => tree
            .projects
            .iter()
            .any(|p| Some(p.id.as_str()) == scope.target_id.as_deref()),
        "session" => !scope
            .dispatch(app, "shared_sessions", &json!({}))?
            .as_array()
            .ok_or("Invalid sessions")?
            .is_empty(),
        _ => false,
    };
    if !valid {
        return Err("Invalid remote access target".into());
    }
    let origin = effective_origin(Some(&config.origin));
    let owner = request(
        &origin,
        "/api/device-link/host/status",
        Some(&config.token),
        None,
    )?;
    let owner_id = owner["account"]["id"]
        .as_str()
        .ok_or("Account unavailable")?
        .to_string();
    let result = request(
        &origin,
        "/api/device-link/host/remote",
        Some(&config.token),
        Some(&json!({"scope":scope.scope,"targetId":scope.target_id})),
    )?;
    let id = result["id"].as_str().ok_or("Invalid share response")?;
    config.shares.insert(
        id.into(),
        LocalShare {
            scope,
            secret: random(),
            password_hash: None,
            allowed_accounts: vec![owner_id],
        },
    );
    save(app, &config)?;
    let name = scope_name(app, &config.shares[id].scope)?;
    request(
        &origin,
        "/api/device-link/host/share-ready",
        Some(&config.token),
        Some(&json!({"id":id,"name":name})),
    )?;
    Ok(id.to_string())
}

fn scope_name(app: &AppCtx, scope: &ShareScope) -> Result<String, String> {
    if scope.scope == "machine" {
        return Ok("Workspace".into());
    }
    let tree = crate::command_core::list_tree(app)?;
    if scope.scope == "project" {
        return Ok(tree
            .projects
            .iter()
            .find(|p| Some(p.id.as_str()) == scope.target_id.as_deref())
            .map(|p| p.name.clone())
            .ok_or_else(|| "Shared project no longer exists".to_string())?);
    }
    let sessions = scope.dispatch(app, "shared_sessions", &json!({}))?;
    sessions[0]["name"]
        .as_str()
        .map(str::to_string)
        .ok_or_else(|| "Shared conversation no longer exists".to_string())
}

pub(crate) fn sync(app: &AppCtx) -> Result<(), String> {
    sync_grants(app, &load(app)?)
}

fn sync_grants(app: &AppCtx, config: &Config) -> Result<(), String> {
    // Serialize the remote snapshot and its acknowledgement with local grant mutations.
    // A snapshot fetched before an enable must never remove that newly created grant.
    let _lock = FILE_LOCK.lock().map_err(|_| "Sharing unavailable")?;
    let origin = effective_origin(Some(&config.origin));
    let grants = request(
        &origin,
        "/api/device-link/host/grants",
        Some(&config.token),
        None,
    )?;
    let grants = grants.as_array().ok_or("Invalid grants")?;
    let grant_ids: HashSet<&str> = grants.iter()
        .filter_map(|grant| grant["share"]["id"].as_str()).collect();
    let mut confirmed = Vec::new();
    {
        let mut current = load(app)?;
        if current.device_id != config.device_id || current.token != config.token {
            return Err("Account changed".into());
        }
        current.shares.retain(|id, _| grant_ids.contains(id.as_str()));
        for grant in grants {
            let id = grant["share"]["id"].as_str().ok_or("Invalid share")?;
            let Some(local) = current.shares.get_mut(id) else { continue };
            let mut allowed = vec![grant["ownerId"].as_str().ok_or("Invalid owner")?.to_string()];
            if grant["share"]["accessMode"] == "accounts" {
                for account in grant["accountIds"].as_array().ok_or("Invalid accounts")? {
                    allowed.push(account.as_str().ok_or("Invalid account")?.to_string());
                }
            }
            local.allowed_accounts = allowed;
            // A deleted project or conversation is no longer available, even if its grant still exists.
            if let Ok(name) = scope_name(app, &local.scope) {
                confirmed.push(json!({"id":id,"name":name}));
            }
        }
        save(app, &current)?;
    }
    request_method(
        &origin,
        "/api/device-link/host/shared-scopes",
        Some(&config.token),
        Some(&json!(confirmed)),
        "PUT",
    )?;
    Ok(())
}


/// Starts serving public share traffic: the loopback share server plus the outbound tunnel, with a grant
/// sync thread keeping local allow-lists in step with the relay. Idempotent per data directory.
pub fn start(app: &AppCtx) -> Result<(), String> {
    let config = load(app)?;
    let dir = app.data_dir()?;
    let mut running = RUNNING
        .get_or_init(Default::default)
        .lock()
        .map_err(|_| "Relay unavailable")?;
    if !running.insert(dir.clone()) {
        return Ok(());
    }
    let (port, secret) = match super::share_server::ensure(app) {
        Ok(value) => value,
        Err(e) => {
            running.remove(&dir);
            return Err(e);
        }
    };
    let token = config.token.clone();
    // Grant sync thread: pulls the relay's authorization records so local account allow-lists stay current.
    {
        let app = app.clone();
        let dir = dir.clone();
        let token = token.clone();
        std::thread::Builder::new()
            .name("share-grants".into())
            .spawn(move || {
                let Ok(config) = load(&app) else { return };
                let _ = sync_grants(&app, &config);
                loop {
                    std::thread::sleep(Duration::from_secs(60));
                    let Ok(config) = load(&app) else { break };
                    if config.token != token {
                        break;
                    }
                    let _ = sync_grants(&app, &config);
                }
                if let Ok(mut running) = RUNNING.get_or_init(Default::default).lock() {
                    running.remove(&dir);
                }
            })
            .map_err(|_| "Cannot start public share grant sync")?;
    }
    super::share_tunnel::start(
        app.clone(),
        effective_origin(Some(&config.origin)),
        token,
        port,
        secret,
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::host::HeadlessHost;

    /// The tunnel-injected grant and account are the only admission a share WebSocket gets; the local
    /// allow-list must reject both unknown grants and accounts that were not authorized.
    #[test]
    fn scope_lookup_honors_local_share_and_accounts() {
        let dir = std::env::temp_dir().join(format!("vlx-share-api-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let config = json!({
            "origin": "https://velaterm.com",
            "deviceId": "11111111-1111-1111-1111-111111111111",
            "token": "device-token",
            "shares": {
                "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa": {
                    "scope": "machine",
                    "secret": "s",
                    "allowedAccounts": ["acct-1"]
                }
            }
        });
        std::fs::write(dir.join(CONFIG), config.to_string()).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(HeadlessHost::new(dir.clone(), db)));
        assert_eq!(config_token(&app).as_deref(), Some("device-token"));
        assert!(share_scope_for(&app, "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "acct-1").is_some());
        assert!(share_scope_for(&app, "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", "acct-2").is_none());
        assert!(share_scope_for(&app, "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "acct-1").is_none());
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }

    /// Only the grant owner, recorded first, counts as the host's own account; invitees and scopes without
    /// a tunnel identity do not.
    #[test]
    fn owner_is_the_first_allowed_account() {
        let dir = std::env::temp_dir().join(format!("vlx-share-owner-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let share = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
        let config = json!({
            "origin": "https://velaterm.com",
            "deviceId": "11111111-1111-1111-1111-111111111111",
            "token": "device-token",
            "shares": {share: {"scope": "project", "targetId": "p", "secret": "s", "allowedAccounts": ["owner", "guest"]}}
        });
        std::fs::write(dir.join(CONFIG), config.to_string()).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(HeadlessHost::new(dir.clone(), db)));
        let owner = share_scope_for(&app, share, "owner").unwrap();
        let guest = share_scope_for(&app, share, "guest").unwrap();
        assert!(visitor_is_owner(&app, &owner));
        assert!(!visitor_is_owner(&app, &guest));
        let anonymous = ShareScope { scope: "project".into(), target_id: Some("p".into()), push_authority: None };
        assert!(!visitor_is_owner(&app, &anonymous));
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn grant_sync_does_not_erase_a_concurrent_enable() {
        use std::sync::mpsc;
        use std::thread;
        let dir = std::env::temp_dir().join(format!("vlx-grant-race-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let server = loop {
            let port = 10000 + (uuid::Uuid::new_v4().as_u128() % 39152) as u16;
            if let Ok(server) = tiny_http::Server::http(("127.0.0.1", port)) { break server; }
        };
        let config = Config {
            origin: format!("http://{}", server.server_addr()),
            device_id: "11111111-1111-1111-1111-111111111111".into(),
            token: "synthetic-token".into(), shares: HashMap::new(),
        };
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(HeadlessHost::new(dir.clone(), db)));
        save(&app, &config).unwrap();
        let (requested_tx, requested_rx) = mpsc::channel();
        let (release_tx, release_rx) = mpsc::channel();
        let server_thread = thread::spawn(move || {
            let request = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(request.url(), "/api/device-link/host/grants");
            requested_tx.send(()).unwrap();
            release_rx.recv_timeout(Duration::from_secs(5)).unwrap();
            request.respond(tiny_http::Response::from_string("[]")).unwrap();
            let mut request = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(request.method().as_str(), "PUT");
            assert_eq!(request.url(), "/api/device-link/host/shared-scopes");
            let mut body = String::new();
            request.as_reader().read_to_string(&mut body).unwrap();
            assert_eq!(body, "[]");
            request.respond(tiny_http::Response::from_string("null")).unwrap();
        });
        let sync_app = app.clone();
        let sync_thread = thread::spawn(move || sync_grants(&sync_app, &config));
        requested_rx.recv_timeout(Duration::from_secs(5)).unwrap();
        let (writing_tx, writing_rx) = mpsc::channel();
        let (written_tx, written_rx) = mpsc::channel();
        let write_app = app.clone();
        let writer = thread::spawn(move || {
            writing_tx.send(()).unwrap();
            let _lock = FILE_LOCK.lock().unwrap();
            let mut current = load(&write_app).unwrap();
            current.shares.insert("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa".into(), LocalShare {
                scope: ShareScope { scope: "machine".into(), target_id: None, push_authority: None },
                secret: "synthetic-secret".into(), password_hash: None,
                allowed_accounts: vec!["synthetic-owner".into()],
            });
            save(&write_app, &current).unwrap();
            written_tx.send(()).unwrap();
        });
        writing_rx.recv_timeout(Duration::from_secs(5)).unwrap();
        // Let the old implementation commit its new grant while the earlier GET is still pending.
        let write_finished_before_snapshot = written_rx.recv_timeout(Duration::from_millis(100)).is_ok();
        release_tx.send(()).unwrap();
        sync_thread.join().unwrap().unwrap();
        writer.join().unwrap();
        server_thread.join().unwrap();
        let retained = load(&app).unwrap().shares.contains_key("aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa");
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
        assert!(retained, "an older grant snapshot erased the newly enabled grant");
        assert!(!write_finished_before_snapshot, "grant mutations must wait for the complete synchronization");
    }

    #[test]
    fn normalize_auth_code_accepts_flexible_formatting_and_rejects_ambiguous_chars() {
        assert_eq!(normalize_auth_code("k7m9-p2q4 r8t3").unwrap(), "K7M9P2Q4R8T3");
        assert_eq!(normalize_auth_code("  K7M9P2Q4R8T3\n").unwrap(), "K7M9P2Q4R8T3");
        assert_eq!(AUTH_CODE_ALPHABET.len(), 30);
        for bad in [
            "K7M9-P2Q4-R8T0",
            "K7M9-P2Q4-R8T1",
            "K7M9-P2Q4-R8TI",
            "K7M9-P2Q4-R8TL",
            "K7M9-P2Q4-R8TO",
            "K7M9-P2Q4-R8TU",
            "K7M9-P2Q4",
            "K7M9-P2Q4-R8T3-A",
            "",
        ] {
            assert_eq!(normalize_auth_code(bad).unwrap_err(), "account_auth_code_invalid");
        }
    }

    #[test]
    fn auth_code_create_revoke_and_redeem_lifecycle_and_error_mapping() {
        use std::thread;
        let dir = std::env::temp_dir().join(format!("vlx-auth-code-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let server = loop {
            let port = 10000 + (uuid::Uuid::new_v4().as_u128() % 39152) as u16;
            if let Ok(server) = tiny_http::Server::http(("127.0.0.1", port)) { break server; }
        };
        let origin = format!("http://{}", server.server_addr());
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(HeadlessHost::new(dir.clone(), db)));

        let server_thread = thread::spawn(move || {
            // 1. Redeem invalid code -> 400 invalid_or_expired_code
            let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(req.method().as_str(), "POST");
            assert_eq!(req.url(), "/api/device-link/redeem-code");
            req.respond(
                tiny_http::Response::from_string(r#"{"code":"invalid_or_expired_code"}"#)
                    .with_status_code(400),
            )
            .unwrap();

            // 2. Redeem rate limited -> 429 empty body (simulating AccountRequestLimitFilter)
            let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(req.url(), "/api/device-link/redeem-code");
            req.respond(tiny_http::Response::from_string("").with_status_code(429))
                .unwrap();

            // 3. Redeem succeeds
            let mut req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(req.url(), "/api/device-link/redeem-code");
            let mut body = String::new();
            req.as_reader().read_to_string(&mut body).unwrap();
            let parsed: Value = serde_json::from_str(&body).unwrap();
            assert_eq!(parsed["code"], "K7M9P2Q4R8T3");
            assert_eq!(parsed["name"], "Build Box");
            assert_eq!(parsed["publicKey"].as_str().unwrap().len(), 44);
            req.respond(tiny_http::Response::from_string(
                r#"{"device":{"id":"22222222-2222-2222-2222-222222222222","name":"Build Box","publicKey":"key"},"token":"new-device-token","account":{"id":"acct-1","displayName":"Alice"}}"#,
            ))
            .unwrap();

            // 4. Subsequent redeem checks host/status -> linked=true, preventing code burn
            let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(req.url(), "/api/device-link/host/status");
            req.respond(tiny_http::Response::from_string(r#"{"linked":true}"#))
                .unwrap();

            // 5. Create auth code
            let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(req.method().as_str(), "POST");
            assert_eq!(req.url(), "/api/device-link/host/auth-code");
            req.respond(tiny_http::Response::from_string(
                r#"{"id":"33333333-3333-3333-3333-333333333333","code":"A2B3-C4D5-E6F7","expiresAt":"2026-12-10T02:05:00Z","expiresInSec":300}"#,
            ))
            .unwrap();

            // 6. Revoke auth code -> 204 No Content
            let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(req.method().as_str(), "DELETE");
            assert_eq!(
                req.url(),
                "/api/device-link/host/auth-code/33333333-3333-3333-3333-333333333333"
            );
            req.respond(tiny_http::Response::from_string("").with_status_code(204))
                .unwrap();
        });

        assert_eq!(
            redeem_auth_code_with_origin(&app, &origin, "k7m9-p2q4-r8t3", Some("Build Box")).unwrap_err(),
            "account_auth_code_invalid"
        );
        assert_eq!(
            redeem_auth_code_with_origin(&app, &origin, "k7m9-p2q4-r8t3", Some("Build Box")).unwrap_err(),
            "account_auth_code_rate_limited"
        );
        let redeemed =
            redeem_auth_code_with_origin(&app, &origin, "k7m9 p2q4 r8t3", Some(" Build Box ")).unwrap();
        assert_eq!(redeemed["linked"], true);
        assert_eq!(redeemed["deviceId"], "22222222-2222-2222-2222-222222222222");
        assert_eq!(config_token(&app).as_deref(), Some("new-device-token"));

        assert_eq!(
            redeem_auth_code_with_origin(&app, &origin, "a2b3-c4d5-e6f7", None).unwrap_err(),
            "account_already_linked"
        );

        let issued = create_auth_code(&app).unwrap();
        assert_eq!(issued["code"], "A2B3-C4D5-E6F7");
        assert_eq!(revoke_auth_code(&app, "not-a-uuid").unwrap_err(), "account_auth_code_invalid_request");
        revoke_auth_code(&app, "33333333-3333-3333-3333-333333333333").unwrap();

        server_thread.join().unwrap();
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn effective_origin_follows_selected_region_for_official_origins() {
        let dir = std::env::temp_dir().join(format!("vlx-region-origin-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(HeadlessHost::new(dir.clone(), db)));
        let config = Config {
            origin: "https://velaterm.com".into(),
            device_id: "11111111-1111-1111-1111-111111111111".into(),
            token: "synthetic-token".into(),
            shares: HashMap::new(),
        };
        save(&app, &config).unwrap();

        let previous = crate::server_region::current();
        crate::server_region::set(crate::server_region::Region::China);
        assert_eq!(account_origin(&app).as_deref(), Some("https://velaterm.cn"));
        assert_eq!(effective_origin(Some("https://velaterm.com")), "https://velaterm.cn");
        assert_eq!(effective_origin(Some("http://127.0.0.1:18799")), "http://127.0.0.1:18799");
        crate::server_region::set(crate::server_region::Region::Global);
        assert_eq!(account_origin(&app).as_deref(), Some("https://velaterm.com"));
        crate::server_region::set(previous);

        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn status_treats_401_as_unlinked_and_offline_allows_local_logout() {
        use std::thread;
        let dir = std::env::temp_dir().join(format!("vlx-status-offline-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let server = loop {
            let port = 10000 + (uuid::Uuid::new_v4().as_u128() % 39152) as u16;
            if let Ok(server) = tiny_http::Server::http(("127.0.0.1", port)) { break server; }
        };
        let origin = format!("http://{}", server.server_addr());
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(HeadlessHost::new(dir.clone(), db)));
        save(
            &app,
            &Config {
                origin: origin.clone(),
                device_id: "11111111-1111-1111-1111-111111111111".into(),
                token: "bad-token".into(),
                shares: HashMap::new(),
            },
        )
        .unwrap();

        let server_thread = thread::spawn(move || {
            let req = server.recv_timeout(Duration::from_secs(5)).unwrap().unwrap();
            assert_eq!(req.url(), "/api/device-link/host/status");
            req.respond(tiny_http::Response::from_string("").with_status_code(401))
                .unwrap();
        });
        let status = dispatch(&app, "public_account_status", &json!({})).unwrap();
        assert_eq!(status["linked"], false);
        server_thread.join().unwrap();

        // Point to an immediately-refused loopback port to exercise offline degradation and local-only logout.
        let closed_port = {
            let listener = std::net::TcpListener::bind(("127.0.0.1", 0)).unwrap();
            listener.local_addr().unwrap().port()
        };
        save(
            &app,
            &Config {
                origin: format!("http://127.0.0.1:{closed_port}"),
                device_id: "11111111-1111-1111-1111-111111111111".into(),
                token: "offline-token".into(),
                shares: HashMap::new(),
            },
        )
        .unwrap();
        let offline = dispatch(&app, "public_account_status", &json!({})).unwrap();
        assert_eq!(offline["linked"], true);
        assert_eq!(offline["offline"], true);
        assert_eq!(offline["deviceId"], "11111111-1111-1111-1111-111111111111");

        // Regular logout fails while offline, whereas localOnly clears the saved credential cleanly.
        assert!(dispatch(&app, "public_account_logout", &json!({})).is_err());
        dispatch(&app, "public_account_logout", &json!({"localOnly": true})).unwrap();
        assert!(load(&app).is_err());

        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }

}
