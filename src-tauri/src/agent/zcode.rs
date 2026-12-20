//! Z.ai ZCode (`zcode`): starting its agent, listing its models, and reading its session store.
//!
//! ZCode publishes no command-line package. Its agent is the `glm/zcode.cjs` bundle inside the desktop
//! release, which the desktop app starts with its own Electron acting as Node (`ELECTRON_RUN_AS_NODE=1`) and
//! the provider config and search tools of the release passed by environment. VelaTerm starts it the same
//! way when the executable it resolved is the desktop app's own binary. A `zcode` command, such as the shim
//! VelaTerm's one-click install writes to `~/.local/bin` or ZCode's source-built installer, starts directly.
//!
//! VelaTerm drives only the agent's protocol server (`app-server --stdio`), from the conversation view; ZCode
//! has no terminal session, hooks, or plugin of VelaTerm's.

use std::collections::{HashMap, HashSet};
use std::io::Read as _;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant, SystemTime};

use sha2::{Digest, Sha256};

const DEFAULT_ENDPOINT_ORIGIN: &str = "https://zcode.z.ai";
/// Matches ZCode's bundled CLI version when run outside the desktop shell.
const CLIENT_VERSION: &str = "0.0.0-dev";
const REFRESH_TTL: Duration = Duration::from_secs(30 * 60);
const RETRY_BACKOFF: Duration = Duration::from_secs(5 * 60);
const HTTP_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_CONFIG_BYTES: usize = 10 * 1024 * 1024;
const MODELS_CACHE_TTL: Duration = Duration::from_secs(5 * 60);

type FileStamp = (u64, SystemTime);

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
struct ModelsCacheKey {
    bin: PathBuf,
    bin_stamp: Option<FileStamp>,
    builtin: Option<(PathBuf, Option<u64>, Option<FileStamp>)>,
    credentials: Option<FileStamp>,
    personal: Option<FileStamp>,
}

struct CachedModels {
    models: Vec<serde_json::Value>,
    expires_at: Instant,
}

struct ModelsInFlight {
    result: Mutex<Option<Result<Vec<serde_json::Value>, String>>>,
    ready: Condvar,
}

#[derive(Default)]
struct ModelsCache {
    epoch: u64,
    entries: HashMap<ModelsCacheKey, CachedModels>,
    in_flight: HashMap<ModelsCacheKey, Arc<ModelsInFlight>>,
}

static MODELS_CACHE: Mutex<Option<ModelsCache>> = Mutex::new(None);

#[derive(Default)]
struct RefreshEntry {
    in_flight: bool,
    next_check: Option<Instant>,
    last_url: Option<String>,
}

static REFRESH_STATE: Mutex<Option<HashMap<PathBuf, RefreshEntry>>> = Mutex::new(None);

#[derive(Clone, Debug, PartialEq, Eq, Hash)]
struct IncompatibleBuiltinKey {
    bin: PathBuf,
    bin_stamp: Option<FileStamp>,
    builtin: PathBuf,
    builtin_stamp: Option<FileStamp>,
}

static INCOMPATIBLE_BUILTINS: Mutex<Option<HashSet<IncompatibleBuiltinKey>>> = Mutex::new(None);

/// The desktop release's resource directory beside its main binary: `Contents/Resources` in a macOS app
/// bundle, `resources` in a Windows install. Only one that carries the agent bundle counts.
pub(crate) fn desktop_resources(bin: &Path) -> Option<PathBuf> {
    let dir = bin.parent()?;
    let mac = dir.parent().map(|contents| contents.join("Resources"));
    mac.into_iter()
        .chain([dir.join("resources")])
        .find(|resources| resources.join("glm").join("zcode.cjs").is_file())
}

/// The environment the desktop app gives its agent besides `ELECTRON_RUN_AS_NODE`: the provider config the
/// release ships, which the agent otherwise looks for beside its bundle, and the search tools when present.
fn desktop_env(resources: &Path, win: bool) -> Vec<(&'static str, PathBuf)> {
    let mut env = vec![(
        "ZCODE_BUILTIN_PROVIDER_CONFIG_FILE",
        resources.join("config").join("provider").join("zcode-builtin.json"),
    )];
    let exe = |name: &str| if win { format!("{name}.exe") } else { name.to_string() };
    for (key, dir, name) in [
        ("ZCODE_RG_BINARY", "ripgrep", "rg"),
        ("ZCODE_BFS_BINARY", "bfs", "bfs"),
        ("ZCODE_UGREP_BINARY", "ugrep", "ugrep"),
    ] {
        let tool = resources.join("tools").join(dir).join(exe(name));
        if tool.is_file() {
            env.push((key, tool));
        }
    }
    env
}

/// Parse the `root='...'` directory from a VelaTerm-generated `~/.local/bin/zcode` shim script.
pub(crate) fn velaterm_shim_root(bin: &Path) -> Option<PathBuf> {
    let shim = std::fs::read(bin).ok().filter(|bytes| bytes.len() < 4096)?;
    let text = String::from_utf8_lossy(&shim);
    if !text.contains("Installed by VelaTerm") {
        return None;
    }
    for line in text.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("root='").and_then(|s| s.strip_suffix('\'')) {
            if !rest.is_empty() {
                return Some(PathBuf::from(rest));
            }
        }
    }
    zcode_home().map(|home| home.join("vlx-term").join("agent"))
}

/// Whether `bin` is a ZCode launcher shim installed by VelaTerm.
pub(crate) fn is_velaterm_shim(bin: &Path) -> bool {
    velaterm_shim_root(bin).is_some()
}

/// Whether `bin` is a VelaTerm-managed ZCode shim installed before `release-tag` tracking existed.
/// Offering a one-click update lets legacy shims upgrade to the latest desktop release and write
/// `release-tag` so future checks compare desktop versions on the same scale.
pub(crate) fn is_legacy_velaterm_shim(bin: &Path) -> bool {
    is_velaterm_shim(bin) && installed_release_version(bin).is_none()
}

/// The underlying agent bundle (`glm/zcode.cjs`) that determines the version of a desktop binary or
/// VelaTerm-managed ZCode shim, so version caches invalidate whenever the bundle is upgraded in place.
pub(crate) fn version_stamp_target(bin: &Path) -> Option<PathBuf> {
    if let Some(resources) = desktop_resources(bin) {
        let entry = resources.join("glm").join("zcode.cjs");
        if entry.is_file() {
            return Some(entry);
        }
    }
    if let Some(root) = velaterm_shim_root(bin) {
        let entry = root.join("glm").join("zcode.cjs");
        if entry.is_file() {
            return Some(entry);
        }
    }
    None
}

/// Normalize a desktop release tag or Info.plist version string (e.g. `v3.15.3` or `4.0.0`) into semver.
fn parse_release_version(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_start_matches('v');
    let parsed = semver::Version::parse(trimmed).ok()?;
    Some(parsed.to_string())
}

/// Extract `CFBundleShortVersionString` from a macOS `Info.plist` XML file.
fn plist_short_version(plist: &str) -> Option<String> {
    let key_idx = plist.find("<key>CFBundleShortVersionString</key>")?;
    let after_key = &plist[key_idx + "<key>CFBundleShortVersionString</key>".len()..];
    let open = after_key.find("<string>")?;
    let after_open = &after_key[open + "<string>".len()..];
    let close = after_open.find("</string>")?;
    parse_release_version(&after_open[..close])
}

/// The desktop release version (same scale as `zai-org/ZCode` GitHub release tags like `3.15.3` or `4.0.0`)
/// behind `bin`, when known.
///
/// `zcode --version` reports the bundled CLI version (e.g. `0.17.1`), which is on a separate scale from
/// GitHub desktop release tags. Returning `None` for source-built CLIs or shims without a recorded release
/// tag prevents false update notifications from cross-scale comparison.
pub(crate) fn installed_release_version(bin: &Path) -> Option<String> {
    if let Some(resources) = desktop_resources(bin) {
        if let Some(contents) = resources.parent() {
            let plist = contents.join("Info.plist");
            if let Ok(text) = std::fs::read_to_string(&plist) {
                if let Some(ver) = plist_short_version(&text) {
                    return Some(ver);
                }
            }
        }
        if let Ok(tag) = std::fs::read_to_string(resources.join("release-tag")) {
            if let Some(ver) = parse_release_version(&tag) {
                return Some(ver);
            }
        }
        for pkg in [resources.join("package.json"), resources.parent().map(|p| p.join("package.json")).unwrap_or_default()] {
            if let Ok(bytes) = std::fs::read(&pkg) {
                if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                    if let Some(ver) = val.get("version").and_then(serde_json::Value::as_str).and_then(parse_release_version) {
                        return Some(ver);
                    }
                }
            }
        }
        return None;
    }
    if let Some(root) = velaterm_shim_root(bin) {
        if let Ok(tag) = std::fs::read_to_string(root.join("release-tag")) {
            return parse_release_version(&tag);
        }
    }
    None
}

/// The built-in provider config the agent at `bin` ships with: the desktop release's, or the copy VelaTerm's
/// one-click install keeps beside the `zcode` shim it writes. Unknown for any other `zcode` command.
fn shipped_config(bin: &Path, resources: Option<&Path>) -> Option<PathBuf> {
    if let Some(resources) = resources {
        return Some(resources.join("config").join("provider").join("zcode-builtin.json"));
    }
    let root = velaterm_shim_root(bin)?;
    let config = root.join("config").join("provider").join("zcode-builtin.json");
    config.is_file().then_some(config)
}

fn exported(key: &str) -> Option<std::ffi::OsString> {
    std::env::var_os(key).filter(|v| !v.is_empty())
}

fn exported_str(key: &str) -> Option<String> {
    exported(key)
        .map(|v| v.to_string_lossy().trim().to_string())
        .filter(|v| !v.is_empty())
}

/// ZCode's platform tag for `/api/v1/client/configs`, matching `resolveZCodeBuiltinClientPlatform`.
fn client_platform() -> String {
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        "windows" => "windows",
        other => other,
    };
    let arch = match std::env::consts::ARCH {
        "aarch64" => "aarch64",
        "x86_64" => "x86_64",
        other => other,
    };
    format!("{os}-{arch}")
}

/// Normalize a URL string to its HTTP(S) origin (`scheme://host[:port]`) without embedded credentials.
fn normalize_origin(raw: &str) -> Option<String> {
    let url = url::Url::parse(raw.trim()).ok()?;
    if !matches!(url.scheme(), "https" | "http") || !url.username().is_empty() || url.password().is_some() {
        return None;
    }
    let host = url.host_str()?;
    Some(match url.port() {
        Some(port) => format!("{}://{host}:{port}", url.scheme()),
        None => format!("{}://{host}", url.scheme()),
    })
}

/// The ZCode control-plane origin, honoring the same environment overrides ZCode reads.
fn endpoint_origin() -> String {
    let is_test = exported_str("ZCODE_ENV").is_some_and(|v| v.eq_ignore_ascii_case("test"));
    let env_specific = if is_test { "ZCODE_TEST_BASE_URL" } else { "ZCODE_PRODUCTION_BASE_URL" };
    for key in ["ZCODE_BASE_URL", "ZCODE_ENDPOINT_ORIGIN", env_specific] {
        if let Some(origin) = exported_str(key).and_then(|v| normalize_origin(&v)) {
            return origin;
        }
    }
    DEFAULT_ENDPOINT_ORIGIN.to_string()
}

/// Endpoint cache key matching ZCode's `createZCodeBuiltinEndpointKey`.
fn endpoint_key(origin: &str) -> String {
    let digest = Sha256::digest(origin.as_bytes());
    let hex: String = digest.iter().take(16).map(|b| format!("{b:02x}")).collect();
    format!("endpoint-{hex}")
}

fn velaterm_builtin_cache_path(base: &Path, platform: &str, origin: &str) -> PathBuf {
    base.join(".zcode")
        .join("vlx-term")
        .join("provider")
        .join(platform)
        .join(endpoint_key(origin))
        .join("zcode-builtin.json")
}

/// Read-only discovery of ZCode's own refreshed caches for `platform` and `origin`, so an offline session
/// can still pick up a newer release ZCode Desktop already fetched.
fn zcode_runtime_builtin_candidates(base: &Path, platform: &str, origin: &str) -> Vec<PathBuf> {
    let root = base.join(".zcode").join("v2").join("runtime").join("provider").join(platform);
    let key = endpoint_key(origin);
    let Ok(entries) = std::fs::read_dir(&root) else { return Vec::new() };
    entries
        .filter_map(Result::ok)
        .map(|entry| entry.path().join(&key).join("zcode-builtin.json"))
        .filter(|path| path.is_file())
        .collect()
}

/// Validate a built-in provider config payload and return its positive `revision`.
fn validate_builtin_bytes(bytes: &[u8]) -> Option<u64> {
    let value: serde_json::Value = serde_json::from_slice(bytes).ok()?;
    validate_builtin_value(&value)
}

fn validate_builtin_value(value: &serde_json::Value) -> Option<u64> {
    if value.get("schemaVersion").and_then(serde_json::Value::as_u64) != Some(1) {
        return None;
    }
    let revision = value.get("revision").and_then(serde_json::Value::as_u64).filter(|r| *r > 0)?;
    let rules = value
        .pointer("/config/providerConfigRules/providerRules")
        .and_then(serde_json::Value::as_array)?;
    if rules.is_empty() || !value.pointer("/config/modelConfigRules").is_some_and(serde_json::Value::is_object) {
        return None;
    }
    Some(revision)
}

/// Extract `(access.type, access.mode)` pairs declared across provider and template rules so older ZCode
/// binaries do not load a newer cloud config containing access modes their schema rejects.
fn builtin_access_pairs(value: &serde_json::Value) -> HashSet<(String, String)> {
    let mut pairs = HashSet::new();
    for ptr in [
        "/config/providerConfigRules/providerRules",
        "/config/providerConfigRules/templateRules",
    ] {
        let Some(rules) = value.pointer(ptr).and_then(serde_json::Value::as_array) else {
            continue;
        };
        for rule in rules {
            let Some(access) = rule.pointer("/config/access") else { continue };
            let kind = access.get("type").and_then(serde_json::Value::as_str).unwrap_or("").trim();
            let mode = access.get("mode").and_then(serde_json::Value::as_str).unwrap_or("").trim();
            if !kind.is_empty() || !mode.is_empty() {
                pairs.insert((kind.to_string(), mode.to_string()));
            }
        }
    }
    pairs
}

fn parse_valid_builtin(path: &Path) -> Option<(u64, serde_json::Value)> {
    let bytes = std::fs::read(path).ok()?;
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    let rev = validate_builtin_value(&value)?;
    Some((rev, value))
}

fn builtin_revision(path: &Path) -> Option<u64> {
    let bytes = std::fs::read(path).ok()?;
    validate_builtin_bytes(&bytes)
}

fn incompatible_builtin_key(bin: &Path, builtin: &Path) -> IncompatibleBuiltinKey {
    let stamp_target = version_stamp_target(bin).unwrap_or_else(|| bin.to_path_buf());
    let resolved_bin = std::fs::canonicalize(bin).unwrap_or_else(|_| bin.to_path_buf());
    let resolved_builtin = std::fs::canonicalize(builtin).unwrap_or_else(|_| builtin.to_path_buf());
    IncompatibleBuiltinKey {
        bin: resolved_bin,
        bin_stamp: file_stamp(&stamp_target),
        builtin: resolved_builtin,
        builtin_stamp: file_stamp(builtin),
    }
}

/// Whether `stderr` indicates ZCode rejected the pinned built-in provider config during startup.
pub(crate) fn is_builtin_release_error(stderr: &str) -> bool {
    let lower = stderr.to_lowercase();
    lower.contains("zcode built-in release")
        || (lower.contains("built-in release") && (lower.contains("bundled") || lower.contains("active")))
}

/// Record that the installed `bin` rejected `builtin` so subsequent launches fall back to a compatible copy
/// (typically the release's shipped `zcode-builtin.json`) until either the binary or the config changes.
pub(crate) fn mark_builtin_incompatible(bin: &str, builtin: &Path) {
    let key = incompatible_builtin_key(Path::new(bin), builtin);
    let inserted = {
        let mut guard = INCOMPATIBLE_BUILTINS.lock().unwrap();
        guard.get_or_insert_with(HashSet::new).insert(key)
    };
    if inserted {
        invalidate_models_cache();
        crate::diagnostics::record("WARN", "zcode_builtin_config_incompatible", serde_json::json!({
            "bin": bin,
            "path": builtin.to_string_lossy(),
        }));
    }
}

pub(crate) fn is_builtin_incompatible(bin: &str, builtin: &Path) -> bool {
    let key = incompatible_builtin_key(Path::new(bin), builtin);
    let guard = INCOMPATIBLE_BUILTINS.lock().unwrap();
    guard.as_ref().is_some_and(|set| set.contains(&key))
}

/// If `cmd` is using a non-shipped cached/runtime `zcode-builtin.json` selected by VelaTerm (not an explicit
/// user environment override), return that path so callers can fall back to the shipped file on rejection.
pub(crate) fn active_remote_builtin(bin: &str, cmd: &std::process::Command) -> Option<PathBuf> {
    use crate::agent::zcode_account::{env_of, BUILTIN_CONFIG};
    if exported(BUILTIN_CONFIG).is_some() {
        return None;
    }
    let active = PathBuf::from(env_of(cmd, BUILTIN_CONFIG)?);
    let bin_path = Path::new(bin);
    let resources = desktop_resources(bin_path);
    let shipped = shipped_config(bin_path, resources.as_deref())?;
    let active_canon = std::fs::canonicalize(&active).unwrap_or_else(|_| active.clone());
    let shipped_canon = std::fs::canonicalize(&shipped).unwrap_or(shipped);
    (active_canon != shipped_canon).then_some(active)
}

/// Pick the built-in provider config with the highest valid revision among the shipped copy, VelaTerm's
/// cached remote copy, and any ZCode runtime cache. Never downgrades below `shipped`, skips candidates that
/// introduce access modes absent from `shipped` or were previously rejected by `bin`, and returns `shipped`
/// untouched when `shipped` is absent (e.g. synthetic test paths).
fn best_builtin_config(bin: &Path, shipped: PathBuf, base: &Path, platform: &str, origin: &str) -> PathBuf {
    let Some((shipped_rev, shipped_val)) = parse_valid_builtin(&shipped) else {
        return shipped;
    };
    let shipped_access = builtin_access_pairs(&shipped_val);
    let bin_str = bin.to_string_lossy();
    let mut best_rev = shipped_rev;
    let mut best_path = shipped;
    let mut candidates = vec![velaterm_builtin_cache_path(base, platform, origin)];
    candidates.extend(zcode_runtime_builtin_candidates(base, platform, origin));
    for candidate in candidates {
        if is_builtin_incompatible(&bin_str, &candidate) {
            continue;
        }
        if let Some((rev, val)) = parse_valid_builtin(&candidate) {
            let candidate_access = builtin_access_pairs(&val);
            if !shipped_access.is_empty() && !candidate_access.is_subset(&shipped_access) {
                continue;
            }
            if rev > best_rev {
                best_rev = rev;
                best_path = candidate;
            }
        }
    }
    best_path
}

/// Validate a CDN download URL returned by `/api/v1/client/configs`. Requires HTTPS whenever the control
/// plane itself uses HTTPS, and rejects embedded credentials.
fn validate_cdn_url(origin: &str, raw: &str) -> Option<String> {
    let parsed = url::Url::parse(raw.trim()).ok()?;
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return None;
    }
    let allow_http = origin.starts_with("http://");
    let scheme_ok = parsed.scheme() == "https" || (allow_http && parsed.scheme() == "http");
    scheme_ok.then(|| parsed.to_string())
}

enum RemoteFetch {
    Updated { bytes: Vec<u8>, revision: u64, url: String },
    NotModified,
    Missing,
}

fn read_bounded(resp: ureq::Response, max_bytes: usize) -> Result<Vec<u8>, String> {
    let mut buf = Vec::new();
    let limit = (max_bytes as u64).saturating_add(1);
    resp.into_reader()
        .take(limit)
        .read_to_end(&mut buf)
        .map_err(|e| format!("read failed: {e}"))?;
    if buf.len() > max_bytes {
        return Err("body limit exceeded".to_string());
    }
    Ok(buf)
}

fn fetch_remote_builtin(origin: &str, platform: &str, reuse_url: Option<&str>) -> Result<RemoteFetch, String> {
    let agent = crate::net_proxy::ureq_builder_for(origin).redirects(0).timeout(HTTP_TIMEOUT).build();
    let mut config_url = url::Url::parse(origin)
        .and_then(|base| base.join("/api/v1/client/configs"))
        .map_err(|_| "invalid endpoint origin".to_string())?;
    config_url
        .query_pairs_mut()
        .append_pair("app_version", CLIENT_VERSION)
        .append_pair("platform", platform);
    let resp = agent
        .get(config_url.as_str())
        .set("Accept", "application/json")
        .call()
        .map_err(|e| format!("client-config request failed: {e}"))?;
    let body = read_bounded(resp, 1024 * 1024)?;
    let payload: serde_json::Value =
        serde_json::from_slice(&body).map_err(|_| "client-config response is not JSON".to_string())?;
    if payload.get("code").and_then(serde_json::Value::as_u64) != Some(0) {
        return Err("client-config returned non-zero code".to_string());
    }
    let Some(raw_url) = payload
        .pointer("/data/configs/builtin_provider_config_json")
        .and_then(serde_json::Value::as_str)
    else {
        return Ok(RemoteFetch::Missing);
    };
    let cdn_url = validate_cdn_url(origin, raw_url)
        .ok_or_else(|| "client-config returned an invalid CDN URL".to_string())?;
    if reuse_url == Some(cdn_url.as_str()) {
        return Ok(RemoteFetch::NotModified);
    }
    let cdn_resp = agent
        .get(&cdn_url)
        .set("Accept", "application/json")
        .call()
        .map_err(|e| format!("cdn request failed: {e}"))?;
    let bytes = read_bounded(cdn_resp, MAX_CONFIG_BYTES)?;
    let revision = validate_builtin_bytes(&bytes)
        .ok_or_else(|| "cdn payload failed built-in provider config validation".to_string())?;
    Ok(RemoteFetch::Updated { bytes, revision, url: cdn_url })
}

fn write_atomic_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension(format!("json.{}.tmp", std::process::id()));
    std::fs::write(&tmp, bytes)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
    }
    if let Err(err) = std::fs::rename(&tmp, path) {
        let _ = std::fs::remove_file(&tmp);
        return Err(err);
    }
    Ok(())
}

/// Refresh VelaTerm's cached copy of ZCode's built-in provider config from ZCode's CDN when stale.
///
/// VelaTerm pins `ZCODE_BUILTIN_PROVIDER_CONFIG_FILE` and `ZCODE_PERSONAL_PROVIDER_CONFIG_FILE` so the
/// account payload can name the exact revision `app-server` loaded, which causes ZCode's own CLI wrapper to
/// skip remote refresh. Running this before `command(bin)` on background model/session startup keeps new
/// cloud-published models (such as GLM-5.4) available without waiting for a new desktop release.
///
/// Best-effort: never blocks longer than `HTTP_TIMEOUT`, rate-limited by `REFRESH_TTL` / `RETRY_BACKOFF`,
/// single-flight per cache path, and silently falls back to the best local copy on any failure.
pub fn refresh_builtin_config(bin: &str) {
    use crate::agent::zcode_account::BUILTIN_CONFIG;
    if exported(BUILTIN_CONFIG).is_some() {
        return;
    }
    let resources = desktop_resources(Path::new(bin));
    let Some(shipped) = shipped_config(Path::new(bin), resources.as_deref()) else { return };
    let Some(shipped_rev) = builtin_revision(&shipped) else { return };
    let Some(base) = exported("ZCODE_DATA_BASE_DIR").map(PathBuf::from).or_else(crate::host::home_dir) else {
        return;
    };
    let platform = client_platform();
    let origin = endpoint_origin();
    let cache_path = velaterm_builtin_cache_path(&base, &platform, &origin);
    let current_cached_rev = builtin_revision(&cache_path);
    let now = Instant::now();
    let reuse_url = {
        let mut guard = REFRESH_STATE.lock().unwrap();
        let map = guard.get_or_insert_with(HashMap::new);
        let entry = map.entry(cache_path.clone()).or_default();
        if entry.in_flight || entry.next_check.is_some_and(|next| now < next) {
            return;
        }
        entry.in_flight = true;
        current_cached_rev.and_then(|_| entry.last_url.clone())
    };

    let outcome = fetch_remote_builtin(&origin, &platform, reuse_url.as_deref());
    let mut new_url = reuse_url;
    let backoff = match outcome {
        Ok(RemoteFetch::Updated { bytes, revision, url }) => {
            let floor = current_cached_rev.unwrap_or(0).max(shipped_rev);
            if revision > floor {
                match write_atomic_private(&cache_path, &bytes) {
                    Ok(()) => {
                        new_url = Some(url);
                        invalidate_models_cache();
                        crate::diagnostics::record("INFO", "zcode_builtin_config_updated", serde_json::json!({
                            "revision": revision, "previousRevision": floor,
                        }));
                    }
                    Err(err) => {
                        crate::diagnostics::record("WARN", "zcode_builtin_config_refresh_failed", serde_json::json!({
                            "reason": format!("write failed: {err}"),
                        }));
                    }
                }
            } else {
                new_url = Some(url);
            }
            REFRESH_TTL
        }
        Ok(RemoteFetch::NotModified | RemoteFetch::Missing) => REFRESH_TTL,
        Err(reason) => {
            crate::diagnostics::record("WARN", "zcode_builtin_config_refresh_failed", serde_json::json!({
                "reason": reason,
            }));
            RETRY_BACKOFF
        }
    };

    let mut guard = REFRESH_STATE.lock().unwrap();
    if let Some(entry) = guard.as_mut().and_then(|m| m.get_mut(&cache_path)) {
        entry.in_flight = false;
        entry.next_check = Some(Instant::now() + backoff);
        entry.last_url = new_url;
    }
}

/// Non-blocking variant of `refresh_builtin_config` for startup hot paths (`chat_start`, `list_models`).
///
/// Whenever a valid local shipped or cached `zcode-builtin.json` is already available, this returns
/// immediately with zero network wait and schedules the single-flight remote refresh on a detached worker
/// thread when the TTL has expired. Returns `true` if a background refresh thread was spawned.
pub fn refresh_builtin_config_async(bin: &str) -> bool {
    use crate::agent::zcode_account::BUILTIN_CONFIG;
    if exported(BUILTIN_CONFIG).is_some() {
        return false;
    }
    let resources = desktop_resources(Path::new(bin));
    let Some(shipped) = shipped_config(Path::new(bin), resources.as_deref()) else { return false };
    if builtin_revision(&shipped).is_none() {
        return false;
    }
    let Some(base) = exported("ZCODE_DATA_BASE_DIR").map(PathBuf::from).or_else(crate::host::home_dir) else {
        return false;
    };
    let platform = client_platform();
    let origin = endpoint_origin();
    let cache_path = velaterm_builtin_cache_path(&base, &platform, &origin);
    let now = Instant::now();
    {
        let guard = REFRESH_STATE.lock().unwrap();
        if let Some(entry) = guard.as_ref().and_then(|m| m.get(&cache_path)) {
            if entry.in_flight || entry.next_check.is_some_and(|next| now < next) {
                return false;
            }
        }
    }
    let bin = bin.to_string();
    std::thread::Builder::new()
        .name("zcode-builtin-refresh".into())
        .spawn(move || refresh_builtin_config(&bin))
        .is_ok()
}

/// A command that runs ZCode from `bin`, before its subcommand. The desktop app's binary runs the bundled
/// agent as Node; anything else is the `zcode` command itself. A variable the user exported already wins.
///
/// Both provider config files are pinned when the shipped one is known. Given both, ZCode reads them as they
/// are instead of a copy it refreshes on its own, so the account VelaTerm reports can name the revision the
/// server loaded (see `zcode_account`). When VelaTerm's remote cache or ZCode's runtime cache holds a newer
/// revision than the shipped file, that file is pinned instead.
pub fn command(bin: &str) -> std::process::Command {
    use crate::agent::zcode_account::{BUILTIN_CONFIG, PERSONAL_CONFIG};
    let mut cmd = crate::host::command(bin);
    let resources = desktop_resources(Path::new(bin));
    if let Some(resources) = &resources {
        cmd.arg(resources.join("glm").join("zcode.cjs"));
        cmd.env("ELECTRON_RUN_AS_NODE", "1");
        for (key, value) in desktop_env(resources, cfg!(windows)) {
            if exported(key).is_none() {
                cmd.env(key, value);
            }
        }
    }
    let base = exported("ZCODE_DATA_BASE_DIR").map(PathBuf::from).or_else(crate::host::home_dir);
    let builtin = exported(BUILTIN_CONFIG).map(PathBuf::from).or_else(|| {
        let bin_path = Path::new(bin);
        let shipped = shipped_config(bin_path, resources.as_deref())?;
        Some(match base.as_deref() {
            Some(base) => best_builtin_config(bin_path, shipped, base, &client_platform(), &endpoint_origin()),
            None => shipped,
        })
    });
    if let (Some(builtin), None, Some(base)) = (builtin, exported(PERSONAL_CONFIG), base) {
        cmd.env(BUILTIN_CONFIG, builtin);
        cmd.env(PERSONAL_CONFIG, base.join(".zcode").join("v2").join("provider_config.json"));
    }
    cmd
}

/// ZCode resolves every default path from the OS home directory; there is no ZCODE_HOME override.
fn zcode_home() -> Option<PathBuf> {
    crate::host::home_dir().map(|home| home.join(".zcode"))
}

/// The session database, honoring the same overrides ZCode reads (`ZCODE_SESSION_DB_PATH`, then
/// `ZCODE_SESSION_DB`) when VelaTerm itself inherits them.
pub fn session_db_path() -> Option<PathBuf> {
    for key in ["ZCODE_SESSION_DB_PATH", "ZCODE_SESSION_DB"] {
        if let Some(path) = std::env::var_os(key).filter(|p| !p.is_empty()) {
            return Some(PathBuf::from(path));
        }
    }
    zcode_home().map(|home| home.join("cli").join("db").join("db.sqlite"))
}

/// Whether a ZCode session is **confirmed** absent: the database opens and holds no live row for `id`.
/// An unreadable or missing database cannot prove anything, so it returns false and resume is attempted.
pub fn session_missing(id: &str) -> bool {
    session_db_path().is_some_and(|db| session_missing_in(&db, id))
}

fn session_missing_in(db: &Path, id: &str) -> bool {
    use rusqlite::{Connection, OpenFlags, OptionalExtension};
    if !db.is_file() {
        return false;
    }
    let Ok(conn) = Connection::open_with_flags(
        db,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    ) else {
        return false;
    };
    // ZCode writes the same WAL database while it runs; wait briefly rather than misread a busy lock.
    let _ = conn.busy_timeout(std::time::Duration::from_secs(2));
    // `time_deleted` marks a soft-deleted session, which `--resume` reports as not found.
    match conn
        .query_row("SELECT time_deleted FROM session WHERE id = ?1", [id], |row| {
            row.get::<_, Option<i64>>(0)
        })
        .optional()
    {
        Ok(None) => true,
        Ok(Some(deleted)) => deleted.is_some(),
        // A schema change or lock error is not evidence of absence.
        Err(_) => false,
    }
}

fn file_stamp(path: &Path) -> Option<FileStamp> {
    let resolved = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let meta = std::fs::metadata(resolved).ok()?;
    Some((meta.len(), meta.modified().ok()?))
}

/// Drop all cached ZCode model catalogues and advance the cache epoch so any in-flight lookup from before
/// an account login/logout or provider config refresh cannot repopulate stale entries.
pub fn invalidate_models_cache() {
    let mut guard = MODELS_CACHE.lock().unwrap();
    let cache = guard.get_or_insert_with(ModelsCache::default);
    cache.epoch = cache.epoch.wrapping_add(1);
    cache.entries.clear();
}

fn models_cache_key(bin: &str, cmd: &std::process::Command) -> ModelsCacheKey {
    use crate::agent::zcode_account::{env_of, BUILTIN_CONFIG, PERSONAL_CONFIG};
    let bin_path = Path::new(bin);
    let stamp_target = version_stamp_target(bin_path).unwrap_or_else(|| bin_path.to_path_buf());
    let resolved_bin = std::fs::canonicalize(bin_path).unwrap_or_else(|_| bin_path.to_path_buf());
    let builtin = env_of(cmd, BUILTIN_CONFIG).map(PathBuf::from).map(|path| {
        let rev = builtin_revision(&path);
        let stamp = file_stamp(&path);
        (path, rev, stamp)
    });
    let base = env_of(cmd, "ZCODE_DATA_BASE_DIR").map(PathBuf::from).or_else(crate::host::home_dir);
    let credentials = base
        .as_deref()
        .map(|b| b.join(".zcode").join("v2").join("credentials.json"))
        .and_then(|p| file_stamp(&p));
    let personal = env_of(cmd, PERSONAL_CONFIG)
        .map(PathBuf::from)
        .or_else(|| base.as_deref().map(|b| b.join(".zcode").join("v2").join("provider_config.json")))
        .and_then(|p| file_stamp(&p));
    ModelsCacheKey {
        bin: resolved_bin,
        bin_stamp: file_stamp(&stamp_target),
        builtin,
        credentials,
        personal,
    }
}

/// Process-level single-flight cache lookup for `list_models`. Concurrent callers for the same cache key
/// share one `zcode app-server` probe instead of spawning competing processes against `db.sqlite`.
fn list_models_cached<F>(key: ModelsCacheKey, fetch: F) -> Result<Vec<serde_json::Value>, String>
where
    F: FnOnce() -> Result<Vec<serde_json::Value>, String>,
{
    let (flight, started_epoch) = {
        let mut guard = MODELS_CACHE.lock().unwrap();
        let cache = guard.get_or_insert_with(ModelsCache::default);
        let now = Instant::now();
        if let Some(entry) = cache.entries.get(&key) {
            if now < entry.expires_at {
                return Ok(entry.models.clone());
            }
        }
        if let Some(existing) = cache.in_flight.get(&key).cloned() {
            drop(guard);
            let mut slot = existing.result.lock().unwrap();
            while slot.is_none() {
                slot = existing.ready.wait(slot).unwrap();
            }
            return slot
                .clone()
                .unwrap_or_else(|| Err("ZCode model catalogue lookup was interrupted".to_string()));
        }
        let flight = Arc::new(ModelsInFlight {
            result: Mutex::new(None),
            ready: Condvar::new(),
        });
        cache.in_flight.insert(key.clone(), flight.clone());
        (flight, cache.epoch)
    };

    struct InFlightGuard {
        key: ModelsCacheKey,
        flight: Arc<ModelsInFlight>,
        completed: bool,
    }
    impl Drop for InFlightGuard {
        fn drop(&mut self) {
            if !self.completed {
                if let Ok(mut guard) = MODELS_CACHE.lock() {
                    if let Some(cache) = guard.as_mut() {
                        cache.in_flight.remove(&self.key);
                    }
                }
                if let Ok(mut slot) = self.flight.result.lock() {
                    if slot.is_none() {
                        *slot = Some(Err("ZCode model catalogue lookup aborted".to_string()));
                    }
                }
                self.flight.ready.notify_all();
            }
        }
    }

    let mut guard = InFlightGuard {
        key: key.clone(),
        flight: flight.clone(),
        completed: false,
    };
    let outcome = fetch();
    {
        let mut cache_guard = MODELS_CACHE.lock().unwrap();
        let cache = cache_guard.get_or_insert_with(ModelsCache::default);
        cache.in_flight.remove(&key);
        if let Ok(models) = &outcome {
            if cache.epoch == started_epoch {
                if cache.entries.len() >= 32 {
                    let now = Instant::now();
                    cache.entries.retain(|_, v| now < v.expires_at);
                    if cache.entries.len() >= 32 {
                        cache.entries.clear();
                    }
                }
                cache.entries.insert(key, CachedModels {
                    models: models.clone(),
                    expires_at: Instant::now() + MODELS_CACHE_TTL,
                });
            }
        }
    }
    {
        let mut slot = flight.result.lock().unwrap();
        *slot = Some(outcome.clone());
    }
    guard.completed = true;
    flight.ready.notify_all();
    outcome
}

/// Return the fresh in-memory cached model catalogue for `bin` and `cmd` without spawning a probe process.
pub(crate) fn peek_cached_models(bin: &str, cmd: &std::process::Command) -> Option<Vec<serde_json::Value>> {
    let key = models_cache_key(bin, cmd);
    let guard = MODELS_CACHE.lock().unwrap();
    let entry = guard.as_ref()?.entries.get(&key)?;
    (Instant::now() < entry.expires_at && !entry.models.is_empty()).then(|| entry.models.clone())
}

fn build_list_models_command(bin: &str, cwd: &str) -> std::process::Command {
    let mut cmd = command(bin);
    cmd.arg("app-server").arg("--stdio").current_dir(cwd);
    crate::login_env::refresh_command(&mut cmd);
    crate::agent::executable::prepare_command(&mut cmd, bin);
    for key in crate::pty::manager::AGENT_HARNESS_MARKERS {
        cmd.env_remove(key);
    }
    cmd
}

/// The model catalogue a short-lived `zcode app-server` reports, for a conversation with no running process.
///
/// Results are cached in-process and deduplicated via single-flight keyed on executable metadata, active
/// built-in config revision, and credential/personal config stamps, so concurrent `chat_models` and readiness
/// probes share one process instead of competing for `~/.zcode/cli/db/db.sqlite`.
pub fn list_models(bin: &str, cwd: &str) -> Result<Vec<serde_json::Value>, String> {
    refresh_builtin_config_async(bin);
    for attempt in 0..2 {
        let cmd = build_list_models_command(bin, cwd);
        let remote_builtin = active_remote_builtin(bin, &cmd);
        let key = models_cache_key(bin, &cmd);
        let bad_candidate = remote_builtin.clone();
        let result = list_models_cached(key, move || {
            match probe_models_via_app_server(bin, cmd, cwd) {
                Ok(models) => Ok(models),
                Err((msg, stderr)) => {
                    if let Some(bad) = bad_candidate.as_deref() {
                        if is_builtin_release_error(&stderr) {
                            mark_builtin_incompatible(bin, bad);
                        }
                    }
                    Err(msg)
                }
            }
        });
        if result.is_ok()
            || attempt > 0
            || !remote_builtin.as_deref().is_some_and(|bad| is_builtin_incompatible(bin, bad))
        {
            return result;
        }
    }
    Err("ZCode did not report its model catalogue".to_string())
}

fn probe_models_via_app_server(
    bin: &str,
    mut cmd: std::process::Command,
    cwd: &str,
) -> Result<Vec<serde_json::Value>, (String, String)> {
    use crate::agent::chat::zcode_protocol::{self as wire, Incoming};
    use std::io::{BufRead, BufReader, Write};
    use std::process::Stdio;

    cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let account_handle = crate::agent::zcode_account::Account::for_command(&cmd);
    let account = account_handle.as_ref().and_then(|account| account.config());
    let mut child = cmd
        .spawn()
        .map_err(|e| (format!("Failed to start ZCode {bin:?} to read its model catalogue: {e}"), String::new()))?;
    let mut stdin = child.stdin.take().ok_or_else(|| ("ZCode has no input stream".to_string(), String::new()))?;
    let stdout = child.stdout.take().ok_or_else(|| ("ZCode has no output stream".to_string(), String::new()))?;
    let stderr_pipe = child.stderr.take();
    let stderr_handle = stderr_pipe.map(|pipe| {
        std::thread::spawn(move || {
            let mut buf = Vec::new();
            let _ = pipe.take(8 * 1024).read_to_end(&mut buf);
            String::from_utf8_lossy(&buf).into_owned()
        })
    });
    let (tx, rx) = std::sync::mpsc::channel::<String>();
    std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if tx.send(line).is_err() {
                break;
            }
        }
    });
    let send = |stdin: &mut std::process::ChildStdin, value: &serde_json::Value| {
        let _ = stdin.write_all(format!("{value}\n").as_bytes()).and_then(|_| stdin.flush());
    };
    // The catalogue lists only the plans the account holds, and the server learns those from the client.
    // It answers in order, so the account is in place before the draft is created.
    if let Some(params) = account {
        send(&mut stdin, &wire::request("vlx-account", "provider/updateAccountConfig", params));
    }
    send(&mut stdin, &wire::request("vlx-catalog", "session/create",
        serde_json::json!({"workspace": {"workspacePath": cwd, "workspaceKey": cwd}})));
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(20);
    let mut found = None;
    while let Some(left) = deadline.checked_duration_since(std::time::Instant::now()) {
        let Ok(line) = rx.recv_timeout(left) else { break };
        match wire::parse_line(&line) {
            Some(Incoming::Request { id, method, params }) => {
                let answer = match method.as_str() {
                    "session/requestRuntimePreferences" => {
                        wire::reply(&id, serde_json::json!({"nativeSearchEnhancementsEnabled": false}))
                    }
                    // The throwaway catalogue probe closes immediately without running MCP tools; return a
                    // structured schema reply (reusing cached non-network headers when ready) instead of -32601.
                    "interaction/requestOfficialMcpAuthHeaders" => match &account_handle {
                        Some(acc) if !acc.official_mcp_auth_headers_need_network(&params) => {
                            wire::reply(&id, acc.official_mcp_auth_headers(&params))
                        }
                        _ => wire::reply(&id, serde_json::json!({"ok": false, "reason": "official_auth_unavailable"})),
                    },
                    _ => wire::reply_unsupported(&id),
                };
                send(&mut stdin, &answer);
            }
            Some(Incoming::Response { id, result, error }) if id == "vlx-catalog" => {
                if error.is_none() {
                    if let Some(draft) = result.pointer("/session/sessionId").and_then(serde_json::Value::as_str) {
                        send(&mut stdin, &wire::request("vlx-close", "session/close", serde_json::json!({"sessionId": draft})));
                    }
                    found = result.pointer("/settings/model/available").and_then(serde_json::Value::as_array).cloned();
                }
                break;
            }
            _ => {}
        }
    }
    // Closing stdin lets ZCode shut down on its own; the kill is the bound if it does not.
    drop(stdin);
    std::thread::sleep(std::time::Duration::from_millis(200));
    let _ = child.kill();
    let _ = child.wait();
    let stderr = stderr_handle.and_then(|h| h.join().ok()).unwrap_or_default();
    let available = found.ok_or_else(|| ("ZCode did not report its model catalogue".to_string(), stderr))?;
    Ok(wire::to_chat_models(&available))
}

/// A ZCode subagent's own conversation read from ZCode's SQLite store, scoped to descendants of `parent_id`.
pub(crate) fn subagent_rows(parent_id: &str, child_id: &str) -> Result<Vec<crate::agent::chat::engine::ChatRow>, String> {
    let db = session_db_path().ok_or("ZCode's session store could not be located")?;
    subagent_rows_in(&db, parent_id, child_id)
}

fn subagent_rows_in(
    db: &Path,
    parent_id: &str,
    child_id: &str,
) -> Result<Vec<crate::agent::chat::engine::ChatRow>, String> {
    if !session_is_descendant_in(db, parent_id, child_id) {
        return Err("Subagent session does not belong to this conversation".to_string());
    }
    let events = history_events_in(db, child_id)?;
    Ok(crate::agent::chat::history::replay_child_events(events, child_id))
}

/// Verify via `session.parent_id` that `child_id` is a direct or nested descendant of `parent_id`.
fn session_is_descendant_in(db: &Path, parent_id: &str, child_id: &str) -> bool {
    use rusqlite::{Connection, OpenFlags, OptionalExtension};
    if parent_id.is_empty() || child_id.is_empty() || parent_id == child_id || !db.is_file() {
        return false;
    }
    let Ok(conn) = Connection::open_with_flags(
        db,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    ) else {
        return false;
    };
    let _ = conn.busy_timeout(std::time::Duration::from_secs(2));
    let mut current = child_id.to_string();
    for _ in 0..8 {
        let next = conn
            .query_row("SELECT parent_id FROM session WHERE id = ?1", [&current], |row| {
                row.get::<_, Option<String>>(0)
            })
            .optional()
            .ok()
            .flatten()
            .flatten();
        match next {
            Some(ancestor) if ancestor == parent_id => return true,
            Some(ancestor) if !ancestor.is_empty() => current = ancestor,
            _ => return false,
        }
    }
    false
}

/// Format an attachment/file part from ZCode's `part` table for offline replay and Markdown export.
fn attachment_part_label(part: &serde_json::Value) -> Option<String> {
    let kind = part.get("type").and_then(serde_json::Value::as_str)?;
    let hidden = part.get("synthetic").and_then(serde_json::Value::as_bool) == Some(true)
        || part.get("ignored").and_then(serde_json::Value::as_bool) == Some(true);
    if hidden {
        return None;
    }
    match kind {
        "image" => Some("[image]".to_string()),
        "file" => {
            let mime = part
                .get("mime")
                .or_else(|| part.get("mediaType"))
                .and_then(serde_json::Value::as_str)
                .unwrap_or("")
                .trim()
                .to_ascii_lowercase();
            if mime.starts_with("image/") {
                return Some("[image]".to_string());
            }
            let name = part
                .get("filename")
                .or_else(|| part.get("fileName"))
                .and_then(serde_json::Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty());
            Some(match name {
                Some(name) => format!("[file: {name}]"),
                None => "[attachment]".to_string(),
            })
        }
        _ => None,
    }
}

/// A ZCode conversation read back from its session store, oldest first, for replay and export.
///
/// Messages and their parts live in the `message` and `part` tables as JSON. User messages ZCode itself
/// injected (environment reminders, tool listings) are marked as not visible and left out, as ZCode's own
/// views do. Nothing here writes.
pub(crate) fn history_events(id: &str) -> Result<Vec<crate::agent::export::Event>, String> {
    let db = session_db_path().ok_or("ZCode's session store could not be located")?;
    history_events_in(&db, id)
}

pub(crate) fn history_events_in(db: &Path, id: &str) -> Result<Vec<crate::agent::export::Event>, String> {
    use crate::agent::export::Event;
    use rusqlite::{Connection, OpenFlags};
    use serde_json::Value;

    if !db.is_file() {
        return Err("ZCode has not recorded any conversation on this machine".to_string());
    }
    let conn = Connection::open_with_flags(db, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)
        .map_err(|e| format!("Failed to open ZCode's session store: {e}"))?;
    let _ = conn.busy_timeout(std::time::Duration::from_secs(2));
    let read_rows = |sql: &str| -> Result<Vec<(String, String)>, String> {
        let mut stmt = conn.prepare(sql).map_err(|e| format!("Failed to read ZCode's session store: {e}"))?;
        let rows = stmt
            .query_map([id], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|e| format!("Failed to read ZCode's session store: {e}"))?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|e| format!("Failed to read ZCode's session store: {e}"))
    };
    let messages = read_rows(
        "SELECT id, data FROM message WHERE session_id = ?1 ORDER BY COALESCE(sequence, 0), time_created, id",
    )?;
    if messages.is_empty() {
        return Err(format!("ZCode has no conversation {id}"));
    }
    let parts = read_rows(
        "SELECT message_id, data FROM part WHERE session_id = ?1 ORDER BY COALESCE(sequence, 0), time_created, id",
    )?;
    let mut by_message: std::collections::HashMap<String, Vec<Value>> = std::collections::HashMap::new();
    for (message, data) in parts {
        if let Ok(value) = serde_json::from_str::<Value>(&data) {
            by_message.entry(message).or_default().push(value);
        }
    }
    let ts = |value: &Value| {
        value
            .pointer("/time/created")
            .and_then(Value::as_i64)
            .and_then(crate::agent::chat::opencode_timeline::iso_from_ms)
    };
    let mut events = Vec::new();
    for (message_id, data) in messages {
        let Ok(info) = serde_json::from_str::<Value>(&data) else { continue };
        let parts = by_message.remove(&message_id).unwrap_or_default();
        let text_of = |part: &Value| {
            let hidden = part.get("synthetic").and_then(Value::as_bool) == Some(true)
                || part.get("ignored").and_then(Value::as_bool) == Some(true);
            (!hidden).then(|| part.get("text").and_then(Value::as_str).unwrap_or("").to_string())
        };
        match info.get("role").and_then(Value::as_str) {
            Some("user") => {
                let visible = match info.pointer("/semantics/uiVisibility").and_then(Value::as_str) {
                    Some(visibility) => visibility == "visible",
                    None => {
                        info.get("synthetic").and_then(Value::as_bool) != Some(true)
                            && info.pointer("/metadata/visibility").and_then(Value::as_str) != Some("model-only")
                    }
                };
                if !visible {
                    continue;
                }
                let mut chunks: Vec<String> = Vec::new();
                for part in &parts {
                    if part.get("type").and_then(Value::as_str) == Some("text") {
                        if let Some(text) = text_of(part).filter(|t| !t.is_empty()) {
                            chunks.push(text);
                        }
                    } else if let Some(label) = attachment_part_label(part) {
                        chunks.push(label);
                    }
                }
                if !chunks.is_empty() {
                    events.push(Event::User { text: chunks.join("\n\n"), ts: ts(&info) });
                }
            }
            Some("assistant") => {
                for part in &parts {
                    match part.get("type").and_then(Value::as_str) {
                        Some("text") => {
                            if let Some(text) = text_of(part).filter(|t| !t.is_empty()) {
                                events.push(Event::AssistantText { text, ts: ts(&info) });
                            }
                        }
                        Some("reasoning") => {
                            if let Some(text) = part.get("text").and_then(Value::as_str).filter(|t| !t.is_empty()) {
                                events.push(Event::Thinking { text: text.to_string(), ts: ts(&info) });
                            }
                        }
                        Some("tool") => {
                            let call = part.get("callID").and_then(Value::as_str).map(str::to_string);
                            let name = crate::agent::chat::zcode_protocol::tool_name(
                                part.get("tool").and_then(Value::as_str).unwrap_or("tool"),
                            );
                            let state = part.get("state").cloned().unwrap_or(Value::Null);
                            events.push(Event::ToolUse {
                                id: call.clone(),
                                name: name.clone(),
                                input: state.get("input").cloned().unwrap_or_else(|| serde_json::json!({})),
                                ts: ts(&info),
                            });
                            let status = state.get("status").and_then(Value::as_str).unwrap_or("");
                            if matches!(status, "completed" | "error") {
                                let text = state
                                    .get("output")
                                    .and_then(Value::as_str)
                                    .or_else(|| state.get("error").and_then(Value::as_str))
                                    .unwrap_or("")
                                    .to_string();
                                events.push(Event::ToolResult { id: call, name: Some(name), text, is_error: status == "error" });
                            }
                        }
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }
    Ok(events)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_home(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("vlx-zcode-test-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create temp home");
        dir
    }

    #[test]
    fn desktop_binary_runs_the_bundled_agent_as_node() {
        let home = temp_home("desktop");
        let contents = home.join("ZCode.app").join("Contents");
        let bin = contents.join("MacOS").join("ZCode");
        let resources = contents.join("Resources");
        std::fs::create_dir_all(bin.parent().unwrap()).unwrap();
        std::fs::write(&bin, "").unwrap();
        assert_eq!(desktop_resources(&bin), None, "an app without the agent bundle is not ZCode's desktop release");

        let entry = resources.join("glm").join("zcode.cjs");
        let rg = resources.join("tools").join("ripgrep").join(if cfg!(windows) { "rg.exe" } else { "rg" });
        for file in [&entry, &rg] {
            std::fs::create_dir_all(file.parent().unwrap()).unwrap();
            std::fs::write(file, "").unwrap();
        }
        assert_eq!(desktop_resources(&bin), Some(resources.clone()));
        let cmd = command(bin.to_str().unwrap());
        assert_eq!(cmd.get_args().collect::<Vec<_>>(), [entry.as_os_str()]);
        let env: std::collections::HashMap<_, _> =
            cmd.get_envs().filter_map(|(k, v)| Some((k.to_string_lossy().into_owned(), v?.to_os_string()))).collect();
        assert_eq!(env["ELECTRON_RUN_AS_NODE"], "1");
        assert_eq!(Path::new(&env["ZCODE_BUILTIN_PROVIDER_CONFIG_FILE"]), resources.join("config/provider/zcode-builtin.json"));
        assert_eq!(Path::new(&env["ZCODE_RG_BINARY"]), rg);
        assert!(!env.contains_key("ZCODE_BFS_BINARY"), "only tools the release ships are passed");

        // A Windows install keeps its resources beside the executable.
        let win_bin = home.join("Programs").join("ZCode").join("ZCode.exe");
        let win_entry = win_bin.parent().unwrap().join("resources").join("glm").join("zcode.cjs");
        std::fs::create_dir_all(win_entry.parent().unwrap()).unwrap();
        std::fs::write(&win_entry, "").unwrap();
        assert_eq!(desktop_resources(&win_bin), Some(win_bin.parent().unwrap().join("resources")));

        // Any other executable is the `zcode` command itself.
        let shim = home.join("bin").join("zcode");
        assert_eq!(command(shim.to_str().unwrap()).get_args().count(), 0);
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn history_reads_visible_messages_and_tool_parts_in_order() {
        use crate::agent::export::Event;
        let home = temp_home("history");
        let db = home.join("db.sqlite");
        let conn = rusqlite::Connection::open(&db).unwrap();
        // Rows shaped like ZCode 0.17.0's store: an injected reminder, a real prompt, and a tool turn.
        conn.execute_batch(r#"
            CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT, sequence INTEGER);
            CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT, sequence INTEGER);
            INSERT INTO message VALUES ('m0','s',1,1,'{"role":"user","time":{"created":1792981439350},"semantics":{"uiVisibility":"visible"}}',0);
            INSERT INTO message VALUES ('m1','s',2,2,'{"role":"user","metadata":{"visibility":"model-only"}}',1);
            INSERT INTO message VALUES ('m2','s',3,3,'{"role":"assistant","time":{"created":1792981439356}}',2);
            INSERT INTO part VALUES ('p0','m0','s',1,1,'{"type":"text","text":"please use a tool"}',0);
            INSERT INTO part VALUES ('p1','m1','s',2,2,'{"type":"text","text":"Available agent types"}',0);
            INSERT INTO part VALUES ('p2','m2','s',3,3,'{"type":"step-start"}',0);
            INSERT INTO part VALUES ('p3','m2','s',3,3,'{"type":"reasoning","text":"Need a tool."}',1);
            INSERT INTO part VALUES ('p4','m2','s',3,3,'{"type":"tool","callID":"call_1","tool":"Bash","state":{"status":"completed","input":{"command":"touch made.txt"},"output":"(Bash completed with no output)"}}',2);
        "#).unwrap();
        drop(conn);
        let events = history_events_in(&db, "s").unwrap();
        assert_eq!(events.len(), 4);
        assert!(matches!(&events[0], Event::User { text, ts: Some(_) } if text == "please use a tool"));
        assert!(matches!(&events[1], Event::Thinking { text, .. } if text == "Need a tool."));
        assert!(matches!(&events[2], Event::ToolUse { name, input, .. } if name == "Bash" && input["command"] == "touch made.txt"));
        assert!(matches!(&events[3], Event::ToolResult { is_error: false, text, .. } if text == "(Bash completed with no output)"));
        assert!(history_events_in(&db, "other").is_err());
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn session_missing_only_when_database_proves_it() {
        let home = temp_home("db");
        let db = home.join("db.sqlite");
        assert!(!session_missing_in(&db, "sess_a"), "no database proves nothing");
        let conn = rusqlite::Connection::open(&db).unwrap();
        conn.execute_batch(
            "CREATE TABLE session (id TEXT PRIMARY KEY, time_deleted INTEGER);
             INSERT INTO session VALUES ('sess_live', NULL), ('sess_gone', 42);",
        )
        .unwrap();
        drop(conn);
        assert!(!session_missing_in(&db, "sess_live"));
        assert!(session_missing_in(&db, "sess_gone"));
        assert!(session_missing_in(&db, "sess_unknown"));
        let _ = std::fs::remove_dir_all(&home);
    }

    fn sample_builtin(revision: u64) -> String {
        serde_json::json!({
            "schemaVersion": 1,
            "revision": revision,
            "config": {
                "providerConfigRules": {
                    "providerRules": [{"providerId": "account:zai-individual-coding-plan"}]
                },
                "modelConfigRules": {}
            }
        })
        .to_string()
    }

    #[test]
    fn best_builtin_config_prefers_higher_revision_and_never_downgrades() {
        let home = temp_home("builtin-best");
        let bin = home.join("bin/zcode");
        let shipped = home.join("shipped").join("zcode-builtin.json");
        std::fs::create_dir_all(shipped.parent().unwrap()).unwrap();
        std::fs::write(&shipped, sample_builtin(44)).unwrap();

        let platform = "darwin-aarch64";
        let origin = "https://zcode.z.ai";
        let cached = velaterm_builtin_cache_path(&home, platform, origin);
        std::fs::create_dir_all(cached.parent().unwrap()).unwrap();

        // Older or equal cache keeps the shipped file.
        std::fs::write(&cached, sample_builtin(43)).unwrap();
        assert_eq!(best_builtin_config(&bin, shipped.clone(), &home, platform, origin), shipped);
        std::fs::write(&cached, sample_builtin(44)).unwrap();
        assert_eq!(best_builtin_config(&bin, shipped.clone(), &home, platform, origin), shipped);

        // Corrupt cache is ignored.
        std::fs::write(&cached, "{not json").unwrap();
        assert_eq!(best_builtin_config(&bin, shipped.clone(), &home, platform, origin), shipped);

        // Newer VelaTerm cache wins.
        std::fs::write(&cached, sample_builtin(47)).unwrap();
        assert_eq!(best_builtin_config(&bin, shipped.clone(), &home, platform, origin), cached);

        // Even newer ZCode Desktop runtime cache wins over both.
        let runtime = home
            .join(".zcode/v2/runtime/provider")
            .join(platform)
            .join("4.0.0")
            .join(endpoint_key(origin))
            .join("zcode-builtin.json");
        std::fs::create_dir_all(runtime.parent().unwrap()).unwrap();
        std::fs::write(&runtime, sample_builtin(48)).unwrap();
        assert_eq!(best_builtin_config(&bin, shipped.clone(), &home, platform, origin), runtime);

        // Marking the runtime cache incompatible falls back to the next highest compatible candidate.
        mark_builtin_incompatible(bin.to_str().unwrap(), &runtime);
        assert_eq!(best_builtin_config(&bin, shipped.clone(), &home, platform, origin), cached);

        // Marking the VelaTerm cache incompatible too falls back to the shipped file.
        mark_builtin_incompatible(bin.to_str().unwrap(), &cached);
        assert_eq!(best_builtin_config(&bin, shipped.clone(), &home, platform, origin), shipped);

        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn best_builtin_config_skips_candidates_with_unknown_access_modes_and_recovers_after_upgrade() {
        let home = temp_home("builtin-compat");
        let agent_root = home.join("agent");
        let cjs = agent_root.join("glm/zcode.cjs");
        let shipped = agent_root.join("config/provider/zcode-builtin.json");
        std::fs::create_dir_all(cjs.parent().unwrap()).unwrap();
        std::fs::create_dir_all(shipped.parent().unwrap()).unwrap();
        std::fs::write(&cjs, "// zcode 0.16.9").unwrap();
        let shim = home.join("bin/zcode");
        std::fs::create_dir_all(shim.parent().unwrap()).unwrap();
        std::fs::write(
            &shim,
            format!("#!/bin/sh\n# Installed by VelaTerm.\nroot='{}'\nexec node \"$root/glm/zcode.cjs\" \"$@\"\n", agent_root.display()),
        ).unwrap();

        let make_cfg = |revision: u64, modes: &[&str]| {
            let rules: Vec<serde_json::Value> = modes
                .iter()
                .map(|mode| serde_json::json!({
                    "providerId": format!("account:bigmodel-{mode}"),
                    "config": { "access": { "type": "zhipu-account", "mode": mode } }
                }))
                .collect();
            serde_json::json!({
                "schemaVersion": 1,
                "revision": revision,
                "config": {
                    "providerConfigRules": { "providerRules": rules },
                    "modelConfigRules": {}
                }
            })
            .to_string()
        };

        let platform = "darwin-aarch64";
        let origin = "https://zcode.z.ai";
        let cached = velaterm_builtin_cache_path(&home, platform, origin);
        std::fs::create_dir_all(cached.parent().unwrap()).unwrap();

        // Shipped r30 only knows individual-coding-plan and off-peak; cloud r52 adds highspeed.
        std::fs::write(&shipped, make_cfg(30, &["individual-coding-plan", "off-peak"])).unwrap();
        std::fs::write(&cached, make_cfg(52, &["individual-coding-plan", "off-peak", "highspeed"])).unwrap();
        assert_eq!(best_builtin_config(&shim, shipped.clone(), &home, platform, origin), shipped);

        // Once ZCode upgrades and ships r44 (which includes highspeed), cloud r52 is accepted again.
        std::fs::write(&shipped, make_cfg(44, &["individual-coding-plan", "off-peak", "highspeed"])).unwrap();
        assert_eq!(best_builtin_config(&shim, shipped.clone(), &home, platform, origin), cached);

        // If runtime rejects r52 for the current bundle, it falls back to shipped until zcode.cjs changes.
        assert!(is_builtin_release_error("Error: Bundled 与 Active ZCode Built-in Release 均不可用"));
        assert!(!is_builtin_release_error("Error: Protocol input closed"));
        mark_builtin_incompatible(shim.to_str().unwrap(), &cached);
        assert_eq!(best_builtin_config(&shim, shipped.clone(), &home, platform, origin), shipped);

        // Upgrading zcode.cjs changes the bundle stamp, allowing r52 to be used again.
        std::fs::write(&cjs, "// zcode 0.18.0 upgraded bundle").unwrap();
        assert_eq!(best_builtin_config(&shim, shipped.clone(), &home, platform, origin), cached);

        let _ = std::fs::remove_dir_all(&home);
    }

    #[cfg(unix)]
    #[test]
    fn list_models_retries_with_shipped_builtin_when_remote_config_is_rejected() {
        use std::os::unix::fs::PermissionsExt;
        let home = temp_home("list-models-fallback");
        let agent_root = home.join("agent");
        let cjs = agent_root.join("glm/zcode.cjs");
        let shipped = agent_root.join("config/provider/zcode-builtin.json");
        std::fs::create_dir_all(cjs.parent().unwrap()).unwrap();
        std::fs::create_dir_all(shipped.parent().unwrap()).unwrap();
        std::fs::write(&cjs, "// fake zcode bundle").unwrap();
        std::fs::write(&shipped, sample_builtin(44)).unwrap();

        let platform = client_platform();
        let origin = endpoint_origin();
        let cached = velaterm_builtin_cache_path(&home, &platform, &origin);
        std::fs::create_dir_all(cached.parent().unwrap()).unwrap();
        std::fs::write(&cached, sample_builtin(52)).unwrap();

        let shim = home.join("bin/zcode");
        std::fs::create_dir_all(shim.parent().unwrap()).unwrap();
        // Reject the cached remote config with ZCode's exact error, and serve a model catalogue on shipped.
        let script = format!(
            "#!/bin/sh\n# Installed by VelaTerm.\nroot='{}'\nif [ \"$ZCODE_BUILTIN_PROVIDER_CONFIG_FILE\" = '{}' ]; then\n  echo 'Error: Bundled 与 Active ZCode Built-in Release 均不可用' >&2\n  exit 1\nfi\nwhile IFS= read -r line; do\n  case \"$line\" in\n    *'\"id\":\"vlx-catalog\"'*)\n      printf '%s\\n' '{{\"id\":\"vlx-catalog\",\"result\":{{\"session\":{{\"sessionId\":\"draft-1\"}},\"settings\":{{\"model\":{{\"available\":[{{\"ref\":{{\"providerId\":\"account:bigmodel-individual-coding-plan\",\"modelId\":\"GLM-5.4\"}},\"label\":\"GLM-5.4\"}}]}}}}}}}}'\n      exit 0\n      ;;\n  esac\ndone\n",
            agent_root.display(),
            cached.display()
        );
        std::fs::write(&shim, script).unwrap();
        std::fs::set_permissions(&shim, std::fs::Permissions::from_mode(0o700)).unwrap();

        // Point ZCODE_DATA_BASE_DIR to the temp home via a helper probe so we do not mutate process env.
        let mut cmd = crate::host::command(shim.to_str().unwrap());
        cmd.arg("app-server")
            .arg("--stdio")
            .current_dir(&home)
            .env("ZCODE_DATA_BASE_DIR", &home)
            .env("ZCODE_BUILTIN_PROVIDER_CONFIG_FILE", &cached)
            .env("ZCODE_PERSONAL_PROVIDER_CONFIG_FILE", home.join(".zcode/v2/provider_config.json"));
        assert_eq!(active_remote_builtin(shim.to_str().unwrap(), &cmd).as_deref(), Some(cached.as_path()));
        let err = probe_models_via_app_server(shim.to_str().unwrap(), cmd, home.to_str().unwrap()).unwrap_err();
        assert!(is_builtin_release_error(&err.1), "expected built-in release error, got {:?}", err.1);
        mark_builtin_incompatible(shim.to_str().unwrap(), &cached);
        assert_eq!(best_builtin_config(&shim, shipped.clone(), &home, &platform, &origin), shipped);

        let mut retry_cmd = crate::host::command(shim.to_str().unwrap());
        retry_cmd
            .arg("app-server")
            .arg("--stdio")
            .current_dir(&home)
            .env("ZCODE_DATA_BASE_DIR", &home)
            .env("ZCODE_BUILTIN_PROVIDER_CONFIG_FILE", &shipped)
            .env("ZCODE_PERSONAL_PROVIDER_CONFIG_FILE", home.join(".zcode/v2/provider_config.json"));
        assert_eq!(active_remote_builtin(shim.to_str().unwrap(), &retry_cmd), None);
        let models = probe_models_via_app_server(shim.to_str().unwrap(), retry_cmd, home.to_str().unwrap()).unwrap();
        assert_eq!(models.len(), 1);
        assert_eq!(models[0]["id"], "account:bigmodel-individual-coding-plan/GLM-5.4");

        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn builtin_validation_and_endpoint_helpers_match_zcode() {
        assert_eq!(validate_builtin_bytes(sample_builtin(47).as_bytes()), Some(47));
        assert_eq!(validate_builtin_bytes(sample_builtin(0).as_bytes()), None);
        assert_eq!(validate_builtin_bytes(br#"{"schemaVersion":2,"revision":47,"config":{"providerConfigRules":{"providerRules":[{}]},"modelConfigRules":{}}}"#), None);
        assert_eq!(validate_builtin_bytes(br#"{"schemaVersion":1,"revision":47,"config":{"providerConfigRules":{"providerRules":[]},"modelConfigRules":{}}}"#), None);

        // Matches the endpoint hash ZCode itself computes for https://zcode.z.ai.
        assert_eq!(endpoint_key("https://zcode.z.ai"), "endpoint-78d7c3bef4024722642626fe3669a799");
        assert_eq!(normalize_origin("https://zcode.z.ai/some/path?x=1").as_deref(), Some("https://zcode.z.ai"));
        assert_eq!(normalize_origin("https://user:pass@zcode.z.ai"), None);
        assert_eq!(normalize_origin("ftp://zcode.z.ai"), None);

        assert_eq!(
            validate_cdn_url("https://zcode.z.ai", "https://cdn-zcode.z.ai/zcode/config/r47.json").as_deref(),
            Some("https://cdn-zcode.z.ai/zcode/config/r47.json"),
        );
        assert_eq!(validate_cdn_url("https://zcode.z.ai", "http://cdn-zcode.z.ai/r47.json"), None);
        assert_eq!(validate_cdn_url("http://127.0.0.1:3000", "http://127.0.0.1:3000/r47.json").as_deref(), Some("http://127.0.0.1:3000/r47.json"));
        assert_eq!(validate_cdn_url("https://zcode.z.ai", "https://u:p@cdn-zcode.z.ai/r47.json"), None);
    }

    #[test]
    fn list_models_cache_hits_and_deduplicates_concurrent_callers() {
        use std::sync::atomic::{AtomicUsize, Ordering};
        let key = ModelsCacheKey {
            bin: PathBuf::from(format!("/virtual/zcode-{}", uuid::Uuid::new_v4())),
            bin_stamp: None,
            builtin: None,
            credentials: None,
            personal: None,
        };
        let calls = Arc::new(AtomicUsize::new(0));
        let barrier = Arc::new(std::sync::Barrier::new(4));
        let mut handles = Vec::new();
        for _ in 0..4 {
            let k = key.clone();
            let c = calls.clone();
            let b = barrier.clone();
            handles.push(std::thread::spawn(move || {
                b.wait();
                list_models_cached(k, || {
                    c.fetch_add(1, Ordering::SeqCst);
                    std::thread::sleep(Duration::from_millis(80));
                    Ok(vec![serde_json::json!({"id": "account:bigmodel-team-coding-plan/GLM-5.3"})])
                })
            }));
        }
        for handle in handles {
            let models = handle.join().unwrap().unwrap();
            assert_eq!(models.len(), 1);
            assert_eq!(models[0]["id"], "account:bigmodel-team-coding-plan/GLM-5.3");
        }
        assert_eq!(calls.load(Ordering::SeqCst), 1, "concurrent callers must share one single-flight probe");

        // Subsequent call hits the in-memory cache without re-running `fetch`.
        let cached = list_models_cached(key.clone(), || {
            calls.fetch_add(1, Ordering::SeqCst);
            Ok(vec![])
        }).unwrap();
        assert_eq!(cached.len(), 1);
        assert_eq!(calls.load(Ordering::SeqCst), 1);

        // Active invalidation (e.g. after login/logout) forces a fresh lookup.
        invalidate_models_cache();
        let refreshed = list_models_cached(key, || {
            calls.fetch_add(1, Ordering::SeqCst);
            Ok(vec![serde_json::json!({"id": "account:zai-start-plan/GLM-5.3-Flash"})])
        }).unwrap();
        assert_eq!(refreshed[0]["id"], "account:zai-start-plan/GLM-5.3-Flash");
        assert_eq!(calls.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn refresh_builtin_config_async_returns_immediately_when_local_config_is_valid() {
        let home = temp_home("async-refresh");
        let agent_root = home.join("agent");
        let builtin = agent_root.join("config/provider/zcode-builtin.json");
        std::fs::create_dir_all(builtin.parent().unwrap()).unwrap();
        std::fs::write(&builtin, sample_builtin(52)).unwrap();
        let shim = home.join("zcode");
        std::fs::write(
            &shim,
            format!("#!/bin/sh\n# Installed by VelaTerm.\nroot='{}'\nexec node \"$root/glm/zcode.cjs\" \"$@\"\n", agent_root.display()),
        ).unwrap();

        // Point to an unroutable TEST-NET address or verify call returns non-blocking well under HTTP_TIMEOUT.
        let started = Instant::now();
        let _ = refresh_builtin_config_async(shim.to_str().unwrap());
        assert!(started.elapsed() < Duration::from_secs(1), "async refresh must never block caller");
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn history_preserves_image_only_and_file_attachment_parts() {
        use crate::agent::export::Event;
        let home = temp_home("history-images");
        let db = home.join("db.sqlite");
        let conn = rusqlite::Connection::open(&db).unwrap();
        conn.execute_batch(r#"
            CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT, sequence INTEGER);
            CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT, sequence INTEGER);
            INSERT INTO message VALUES ('m0','s',1,1,'{"role":"user","time":{"created":1792981439350},"semantics":{"uiVisibility":"visible"}}',0);
            INSERT INTO message VALUES ('m1','s',2,2,'{"role":"user","time":{"created":1792981439360},"semantics":{"uiVisibility":"visible"}}',1);
            INSERT INTO part VALUES ('p0','m0','s',1,1,'{"type":"file","mime":"image/png","url":"zcode-artifact://s/a1"}',0);
            INSERT INTO part VALUES ('p1','m1','s',2,2,'{"type":"text","text":"check this"}',0);
            INSERT INTO part VALUES ('p2','m1','s',2,2,'{"type":"file","mime":"application/pdf","filename":"spec.pdf"}',1);
        "#).unwrap();
        drop(conn);
        let events = history_events_in(&db, "s").unwrap();
        assert_eq!(events.len(), 2);
        assert!(matches!(&events[0], Event::User { text, .. } if text == "[image]"));
        assert!(matches!(&events[1], Event::User { text, .. } if text == "check this\n\n[file: spec.pdf]"));
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn subagent_rows_loads_descendant_and_rejects_unrelated_sessions() {
        let home = temp_home("subagent-rows");
        let db = home.join("db.sqlite");
        let conn = rusqlite::Connection::open(&db).unwrap();
        conn.execute_batch(r#"
            CREATE TABLE session (id TEXT PRIMARY KEY, parent_id TEXT);
            CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT, sequence INTEGER);
            CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT, sequence INTEGER);
            INSERT INTO session VALUES ('parent_1', NULL), ('child_1', 'parent_1'), ('other_1', NULL);
            INSERT INTO message VALUES ('m0','child_1',1,1,'{"role":"user","semantics":{"uiVisibility":"visible"}}',0);
            INSERT INTO message VALUES ('m1','child_1',2,2,'{"role":"assistant"}',1);
            INSERT INTO part VALUES ('p0','m0','child_1',1,1,'{"type":"text","text":"find auth"}',0);
            INSERT INTO part VALUES ('p1','m1','child_1',2,2,'{"type":"text","text":"found it"}',0);
            INSERT INTO message VALUES ('m2','other_1',1,1,'{"role":"user","semantics":{"uiVisibility":"visible"}}',0);
            INSERT INTO part VALUES ('p2','m2','other_1',1,1,'{"type":"text","text":"secret"}',0);
        "#).unwrap();
        drop(conn);
        let rows = subagent_rows_in(&db, "parent_1", "child_1").unwrap();
        assert_eq!(rows.len(), 2);
        assert!(subagent_rows_in(&db, "parent_1", "other_1").is_err(), "unrelated session must be rejected");
        let _ = std::fs::remove_dir_all(&home);
    }

    #[test]
    fn version_stamp_target_and_release_version_track_bundle_and_desktop_tags() {
        let home = temp_home("release-ver");
        // macOS ZCode.app layout
        let contents = home.join("ZCode.app/Contents");
        let bin = contents.join("MacOS/ZCode");
        let cjs = contents.join("Resources/glm/zcode.cjs");
        std::fs::create_dir_all(bin.parent().unwrap()).unwrap();
        std::fs::create_dir_all(cjs.parent().unwrap()).unwrap();
        std::fs::write(&bin, "").unwrap();
        std::fs::write(&cjs, "// bundle").unwrap();
        std::fs::write(
            contents.join("Info.plist"),
            "<plist><dict><key>CFBundleShortVersionString</key><string>3.15.3</string></dict></plist>",
        ).unwrap();
        assert_eq!(version_stamp_target(&bin), Some(cjs));
        assert_eq!(installed_release_version(&bin).as_deref(), Some("3.15.3"));

        // VelaTerm shim layout with release-tag
        let root = home.join("managed-agent");
        let shim_cjs = root.join("glm/zcode.cjs");
        std::fs::create_dir_all(shim_cjs.parent().unwrap()).unwrap();
        std::fs::write(&shim_cjs, "// shim bundle").unwrap();
        std::fs::write(root.join("release-tag"), "v4.0.1\n").unwrap();
        let shim = home.join("bin/zcode");
        std::fs::create_dir_all(shim.parent().unwrap()).unwrap();
        std::fs::write(
            &shim,
            format!("#!/bin/sh\n# Installed by VelaTerm.\nroot='{}'\nexec node \"$root/glm/zcode.cjs\" \"$@\"\n", root.display()),
        ).unwrap();
        assert_eq!(version_stamp_target(&shim), Some(shim_cjs));
        assert_eq!(installed_release_version(&shim).as_deref(), Some("4.0.1"));

        // External source-built CLI has no desktop release version.
        let external = home.join("bin/custom-zcode");
        std::fs::write(&external, "#!/bin/sh\necho 0.17.1\n").unwrap();
        assert_eq!(version_stamp_target(&external), None);
        assert_eq!(installed_release_version(&external), None);
        let _ = std::fs::remove_dir_all(&home);
    }
}
