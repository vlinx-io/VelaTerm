//! Session-scoped CLI versions and bounded checks against official release metadata.

use std::collections::HashMap;
use std::io::Read;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use crate::{host::AppCtx, models::SessionKind};

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentVersion {
    pub version: Option<String>,
    pub running: bool,
    pub latest_version: Option<String>,
    pub update_available: bool,
    pub check_status: &'static str,
    pub docs_url: Option<String>,
    /// The self-update command the badge offers to run, present only while an update is available.
    pub update_command: Option<String>,
}

#[derive(Default)]
struct Latest {
    checked_at: Option<Instant>,
    version: Option<String>,
}

type ReleaseCache = Mutex<HashMap<String, Arc<Mutex<Latest>>>>;
static RELEASES: OnceLock<ReleaseCache> = OnceLock::new();

/// Called by the blocking dispatch worker. No executable path or command comes from the client.
pub fn for_session(app: &AppCtx, id: &str, check_updates: bool) -> Result<AgentVersion, String> {
    let session = {
        let conn = app.db().conn.lock().map_err(|_| "Database unavailable")?;
        crate::db::repo::get_session(&conn, id)?.ok_or("Session not found")?
    };
    if !session.kind.supports_chat() { return Err("This agent does not support conversation view".into()); }
    let bin = super::executable::for_session(app, &session);
    let live = app.chat().agent_version(id);
    let running = live.is_some();
    let cli_version = live.unwrap_or_else(|| installed(&bin));
    let opencode_v2 = session.kind.uses_opencode() && super::opencode::is_v2_version(cli_version.as_deref());
    // ZCode's GitHub releases use desktop version tags (e.g. 3.15.x / 4.0.x), while `zcode --version` reports
    // the bundled CLI version (e.g. 0.17.1). Compare desktop releases directly when known, offer an update for
    // legacy VelaTerm shims created before `release-tag` existed (upgrading writes `release-tag`), and never
    // compare cross-scale versions for external source-built CLIs.
    let (version, latest, update_available) = if session.kind == SessionKind::Zcode {
        let bin_path = std::path::Path::new(&bin);
        if let Some(release_ver) = super::zcode::installed_release_version(bin_path) {
            let latest = latest(SessionKind::Zcode, check_updates);
            let update = newer(Some(&release_ver), latest.version.as_deref());
            (Some(release_ver), latest, update)
        } else if super::zcode::is_legacy_velaterm_shim(bin_path) {
            let latest = latest(SessionKind::Zcode, check_updates);
            let update = latest.version.is_some();
            (cli_version, latest, update)
        } else {
            (cli_version, Latest::default(), false)
        }
    } else {
        let latest = if opencode_v2 { latest_opencode_v2(check_updates) } else { latest(session.kind, check_updates) };
        let update = if opencode_v2 { newer_opencode_v2(cli_version.as_deref(), latest.version.as_deref()) }
            else { newer(cli_version.as_deref(), latest.version.as_deref()) };
        (cli_version, latest, update)
    };
    let check_status = if latest.checked_at.is_none() { "unchecked" }
        else if latest.version.is_some() { "checked" } else { "failed" };
    let update_command = if update_available { super::update::command_for(app, &session, version.as_deref()) } else { None };
    Ok(AgentVersion {
        version, running, latest_version: latest.version, update_available, check_status,
        docs_url: super::install::install_recipe(session.kind.as_str()).map(|r| r.docs_url), update_command,
    })
}

type InstalledCache = Mutex<HashMap<String, ((u64, std::time::SystemTime), Option<String>)>>;
static INSTALLED_CACHE: OnceLock<InstalledCache> = OnceLock::new();

fn installed_cache() -> &'static InstalledCache {
    INSTALLED_CACHE.get_or_init(Default::default)
}

fn binary_stamp(bin: &str) -> Option<(u64, std::time::SystemTime)> {
    let target = super::zcode::version_stamp_target(std::path::Path::new(bin))
        .unwrap_or_else(|| std::path::PathBuf::from(bin));
    let resolved = std::fs::canonicalize(&target).ok()?;
    let meta = std::fs::metadata(resolved).ok()?;
    Some((meta.len(), meta.modified().ok()?))
}

/// Forget the cached version for `bin` after an install or self-update, whose launcher script may stay
/// unchanged while the package behind it is replaced.
pub fn forget(bin: &str) {
    installed_cache().lock().unwrap().remove(bin);
}

/// Clear all cached installed versions and failed remote release checks on manual environment refresh.
pub fn forget_all() {
    installed_cache().lock().unwrap().clear();
    if let Some(cache) = RELEASES.get() {
        let entries: Vec<Arc<Mutex<Latest>>> = cache.lock().unwrap().values().cloned().collect();
        for entry in entries {
            let mut guard = entry.lock().unwrap();
            if guard.version.is_none() {
                guard.checked_at = None;
            }
        }
    }
}

/// Minimum CLI version required for VelaTerm's conversation protocol to operate cleanly.
/// Older external installations are flagged so users receive an actionable upgrade prompt instead
/// of opaque JSON-RPC or CLI flag failures at startup.
pub fn minimum_chat_version(kind: SessionKind) -> Option<&'static str> {
    match kind {
        SessionKind::Claude => Some("1.0.0"),
        SessionKind::Codex => Some("0.98.0"),
        SessionKind::Antigravity => Some("1.0.0"),
        SessionKind::Opencode | SessionKind::Deepseek => Some("0.1.0"),
        SessionKind::Copilot => Some("0.0.350"),
        SessionKind::Cursor => Some("2026.01.01"),
        SessionKind::Grok => Some("1.0.0"),
        SessionKind::Kimi => Some("1.0.0"),
        SessionKind::Pi => Some("0.50.0"),
        SessionKind::Omp => Some("10.0.0"),
        SessionKind::Cline => Some("1.0.0"),
        SessionKind::Zcode => Some("0.16.0"),
        _ => None,
    }
}

/// Whether `installed` is definitely older than `kind`'s minimum compatible conversation protocol version.
pub fn is_below_minimum(kind: SessionKind, installed: Option<&str>) -> bool {
    let Some(min_raw) = minimum_chat_version(kind) else { return false };
    let Some(cur_raw) = installed else { return false };
    // OpenCode v2 preview builds use `0.0.0-beta-<build>`, which is newer than the v1 line.
    if kind.uses_opencode() && super::opencode::is_v2_version(Some(cur_raw)) {
        return false;
    }
    match (parse_loose_semver(cur_raw), parse_loose_semver(min_raw)) {
        (Some(cur), Some(min)) => cur.cmp_precedence(&min).is_lt(),
        _ => false,
    }
}

/// Return the last cached upstream latest version for `kind` without performing any network request.
pub fn cached_latest(kind: SessionKind) -> Option<String> {
    let cache = RELEASES.get()?;
    let entry = cache.lock().unwrap().get(kind.as_str())?.clone();
    let version = entry.lock().unwrap().version.clone();
    version
}

/// Compare two version strings using the same loose semver logic as `for_session`.
pub fn is_newer_than(current: Option<&str>, latest: Option<&str>) -> bool {
    newer(current, latest)
}

/// Read a previously cached version for `bin` without spawning `--version`.
pub fn cached_installed(bin: &str) -> Option<String> {
    let stamp = binary_stamp(bin)?;
    let guard = installed_cache().lock().unwrap();
    let (seen, cached) = guard.get(bin)?;
    (*seen == stamp).then(|| cached.clone()).flatten()
}

/// Capture the selected executable before launch, retaining that version throughout the process lifetime.
/// Cached by executable path and target file metadata so cold session starts do not re-spawn `<bin> --version`.
pub fn installed(bin: &str) -> Option<String> {
    let stamp = binary_stamp(bin);
    if let Some(stamp) = stamp {
        if let Some((seen, cached)) = installed_cache().lock().unwrap().get(bin) {
            if *seen == stamp {
                return cached.clone();
            }
        }
    }
    let parsed = match super::health::run_version(bin, Duration::from_secs(3)) {
        super::health::Outcome::Exited { success: true, stdout } => parse(&stdout),
        _ => None,
    };
    if let Some(stamp) = stamp {
        let mut guard = installed_cache().lock().unwrap();
        if guard.len() >= 128 {
            guard.clear();
        }
        guard.insert(bin.to_string(), (stamp, parsed.clone()));
    }
    parsed
}

fn parse(text: &str) -> Option<String> {
    text.split(|c: char| c.is_whitespace() || matches!(c, '(' | ')' | ',' | '"' | '/'))
        .filter_map(|token| {
            // Copilot ends its sentence with the version ("1.0.63."), and Cursor numbers releases by date
            // with zero-padded parts ("2026.07.01-41b2de7"), which semver rejects; the date is kept as written.
            let token = token.trim_start_matches('v').trim_end_matches('.');
            if let Ok(version) = semver::Version::parse(token) { return Some(version.to_string()); }
            let (core, rest) = token.split_at(token.find(['-', '+']).unwrap_or(token.len()));
            let parts: Vec<&str> = core.split('.').collect();
            let numeric = parts.len() == 3 && parts.iter().all(|part| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit()));
            if !numeric { return None; }
            let unpadded = parts.iter().map(|part| part.trim_start_matches('0').to_string()).map(|part| if part.is_empty() { "0".into() } else { part })
                .collect::<Vec<_>>().join(".");
            semver::Version::parse(&format!("{unpadded}{rest}")).ok().map(|_| token.to_string())
        })
        .next()
}

fn parse_loose_semver(raw: &str) -> Option<semver::Version> {
    let token = raw.trim().trim_start_matches('v').trim_end_matches('.');
    // Cursor numbers releases by calendar date with a git commit hash ("2026.07.01-41b2de7" or
    // "2026.11.17-f532c45"). Unpad numeric parts and strip pure hex commit suffixes on 4-digit calendar
    // versions so stable releases in Oct–Dec are not mistaken for semver prereleases.
    let (core, rest) = token.split_at(token.find(['-', '+']).unwrap_or(token.len()));
    let parts: Vec<&str> = core.split('.').collect();
    if parts.len() == 3 && parts.iter().all(|p| !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit())) {
        let is_calendar = parts[0].len() == 4;
        let commit_suffix = rest
            .strip_prefix('-')
            .map(|s| s.split('+').next().unwrap_or(s))
            .is_some_and(|s| s.len() >= 6 && s.bytes().all(|b| b.is_ascii_hexdigit()));
        if is_calendar || parts.iter().any(|p| p.len() > 1 && p.starts_with('0')) {
            let unpadded = parts
                .iter()
                .map(|p| {
                    let trimmed = p.trim_start_matches('0');
                    if trimmed.is_empty() { "0" } else { trimmed }
                })
                .collect::<Vec<_>>()
                .join(".");
            let normalized = if is_calendar && commit_suffix {
                unpadded
            } else {
                format!("{unpadded}{rest}")
            };
            return semver::Version::parse(&normalized).ok();
        }
    }
    semver::Version::parse(token).ok()
}

fn newer(current: Option<&str>, latest: Option<&str>) -> bool {
    match (current.and_then(parse_loose_semver), latest.and_then(parse_loose_semver)) {
        (Some(current), Some(latest)) => latest.pre.is_empty() && latest.cmp_precedence(&current).is_gt(),
        _ => false,
    }
}

fn source(kind: SessionKind) -> Option<(String, &'static str)> {
    let package = match kind {
        SessionKind::Claude => Some("@anthropic-ai/claude-code"),
        SessionKind::Codex => Some("@openai/codex"),
        SessionKind::Opencode => Some("opencode-ai"),
        SessionKind::Copilot => Some("@github/copilot"),
        SessionKind::Cline => Some("cline"),
        SessionKind::Grok => Some("@xai-official/grok"),
        SessionKind::Pi => Some("@earendil-works/pi-coding-agent"),
        SessionKind::Deepseek => Some("opencode-ai"),
        _ => None,
    };
    if let Some(package) = package { return Some((format!("https://registry.npmjs.org/{package}/latest"), "version")); }
    if kind == SessionKind::Omp {
        return Some(("https://api.github.com/repos/can1357/oh-my-pi/releases/latest".into(), "tag_name"));
    }
    if kind == SessionKind::Zcode {
        return Some(("https://api.github.com/repos/zai-org/ZCode/releases/latest".into(), "tag_name"));
    }
    if kind == SessionKind::Kimi {
        return Some(("https://code.kimi.com/kimi-code/latest".into(), "_plain_text"));
    }
    if kind == SessionKind::Cursor {
        return Some(("https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json".into(), "_acp_cursor"));
    }
    if kind == SessionKind::Antigravity {
        let os = match std::env::consts::OS { "macos" => "darwin", "windows" => "windows", "linux" => "linux", _ => return None };
        let arch = match std::env::consts::ARCH { "aarch64" => "arm64", "x86_64" => "amd64", _ => return None };
        let suffix = if super::managed::is_musl_host() { "_musl" } else { "" };
        return Some((format!("https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/{os}_{arch}{suffix}.json"), "version"));
    }
    None
}

fn latest(kind: SessionKind, check: bool) -> Latest {
    let cache = RELEASES.get_or_init(||Mutex::new(HashMap::new()));
    let entry = cache.lock().unwrap().entry(kind.as_str().into()).or_default().clone();
    let mut entry = entry.lock().unwrap();
    let ttl = if entry.version.is_some() { Duration::from_secs(6 * 3600) } else { Duration::from_secs(300) };
    if check && entry.checked_at.is_none_or(|at|at.elapsed() >= ttl) {
        entry.version = fetch(kind);
        entry.checked_at = Some(Instant::now());
    }
    Latest { checked_at: entry.checked_at, version: entry.version.clone() }
}

fn fetch(kind: SessionKind) -> Option<String> {
    let (url, field) = source(kind)?;
    let mut req = crate::net_proxy::ureq_builder_for(&url).timeout(Duration::from_secs(8)).build()
        .get(&url).set("User-Agent", "VelaTerm agent version check");
    if field != "_plain_text" {
        req = req.set("Accept", "application/json");
    }
    let response = req.call().ok()?;
    let mut bytes = Vec::new();
    response.into_reader().take(1_048_577).read_to_end(&mut bytes).ok()?;
    if bytes.len() > 1_048_576 { return None; }
    if field == "_plain_text" {
        let raw = std::str::from_utf8(&bytes).ok()?.trim().trim_start_matches('v');
        let version = semver::Version::parse(raw).ok()?;
        return version.pre.is_empty().then(|| version.to_string());
    }
    let value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    if field == "_acp_cursor" {
        let ver = value.get("agents")?.as_array()?
            .iter()
            .find(|item| item.get("id").and_then(serde_json::Value::as_str) == Some("cursor"))?
            .get("version")?.as_str()?;
        parse_loose_semver(ver)?;
        return Some(ver.to_string());
    }
    let version = semver::Version::parse(value.get(field)?.as_str()?.trim_start_matches('v')).ok()?;
    if !version.pre.is_empty() { return None; }
    Some(version.to_string())
}

fn latest_opencode_v2(check: bool) -> Latest {
    let cache=RELEASES.get_or_init(||Mutex::new(HashMap::new()));
    let entry=cache.lock().unwrap().entry("opencode-v2".into()).or_default().clone();
    let mut entry=entry.lock().unwrap();
    let ttl=if entry.version.is_some(){Duration::from_secs(6*3600)}else{Duration::from_secs(300)};
    if check && entry.checked_at.is_none_or(|at|at.elapsed()>=ttl) {
        entry.version=(|| {
            let response=crate::net_proxy::ureq_get("https://registry.npmjs.org/@opencode-ai/cli/beta")
                .set("User-Agent","VelaTerm agent version check").timeout(Duration::from_secs(8)).call().ok()?;
            let mut bytes=Vec::new();response.into_reader().take(262_145).read_to_end(&mut bytes).ok()?;
            if bytes.len()>262_144{return None;}
            let value:serde_json::Value=serde_json::from_slice(&bytes).ok()?;
            Some(semver::Version::parse(value["version"].as_str()?).ok()?.to_string())
        })();
        entry.checked_at=Some(Instant::now());
    }
    Latest{checked_at:entry.checked_at,version:entry.version.clone()}
}

fn newer_opencode_v2(current: Option<&str>, latest: Option<&str>) -> bool {
    let build=|value:&str|value.strip_prefix("0.0.0-beta-").and_then(|v|v.parse::<u64>().ok());
    if let Some((current,latest))=current.and_then(build).zip(latest.and_then(build)){return latest>current;}
    newer(current,latest)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_the_version_lines_of_acp_agents() {
        assert_eq!(parse("GitHub Copilot CLI 1.0.63.\nRun 'copilot update' to check for updates.").as_deref(), Some("1.0.63"));
        assert_eq!(parse("2026.07.01-41b2de7").as_deref(), Some("2026.07.01-41b2de7"));
        assert_eq!(parse("grok 1.0.46 (2765805b9442)").as_deref(), Some("1.0.46"));
        assert_eq!(parse("2.1.1").as_deref(), Some("2.1.1"));
    }

    #[test]
    fn parses_cli_output_and_preserves_prereleases() {
        assert_eq!(parse("codex-cli 0.161.0"), Some("0.161.0".into()));
        assert_eq!(parse("2.1.293 (Claude Code)"), Some("2.1.293".into()));
        assert_eq!(parse("omp v18.8.4-beta.1+build"), Some("18.8.4-beta.1+build".into()));
        assert_eq!(parse("omp/18.1.18"), Some("18.1.18".into()));
        assert_eq!(parse("not installed"), None);
    }

    #[test]
    fn updates_require_a_newer_stable_version() {
        assert!(newer(Some("1.9.0"), Some("1.10.0")));
        assert!(newer(Some("1.10.0-beta.1"), Some("1.10.0")));
        assert!(!newer(Some("1.10.0+local"), Some("1.10.0+official")));
        assert!(!newer(Some("2.0.0"), Some("1.10.0")));
        assert!(!newer(Some("1.0.0"), Some("2.0.0-beta.1")));
        assert!(!newer(None, Some("2.0.0")));
        assert!(!newer(Some("1.0.0"), None));
    }

    #[test]
    fn opencode_previews_compare_their_own_build_sequence() {
        assert!(super::super::opencode::is_v2_version(Some("0.0.0-beta-19271")));
        assert!(super::super::opencode::is_v2_version(Some("2.0.0")));
        assert!(!super::super::opencode::is_v2_version(Some("1.18.31")));
        assert!(newer_opencode_v2(Some("0.0.0-beta-999"),Some("0.0.0-beta-1000")));
        assert!(!newer_opencode_v2(Some("0.0.0-beta-19271"),Some("0.0.0-beta-17823")));
        assert!(!newer_opencode_v2(Some("0.0.0-beta-19271"),Some("0.0.0-beta-19271")));
        assert!(newer_opencode_v2(Some("2.0.0"),Some("2.1.0")));
    }

    #[test]
    fn every_chat_agent_has_an_official_source() {
        for kind in [
            SessionKind::Claude,
            SessionKind::Codex,
            SessionKind::Opencode,
            SessionKind::Deepseek,
            SessionKind::Pi,
            SessionKind::Omp,
            SessionKind::Antigravity,
            SessionKind::Copilot,
            SessionKind::Cline,
            SessionKind::Grok,
            SessionKind::Kimi,
            SessionKind::Cursor,
            SessionKind::Zcode,
        ] {
            assert!(source(kind).is_some(), "{kind:?} should have an official release source");
        }
        assert!(newer(Some("2026.07.01-41b2de7"), Some("2026.11.17-f532c45")));
        assert!(!newer(Some("2026.11.17-f532c45"), Some("2026.07.01-41b2de7")));
        assert!(source(SessionKind::Terminal).is_none());
    }

    #[cfg(unix)]
    #[test]
    fn reads_the_session_override_and_never_substitutes_a_missing_binary() {
        use std::os::unix::fs::PermissionsExt;
        use crate::{db::{Db, repo}, host::HeadlessHost};
        let dir = std::env::temp_dir().join(format!("vlx-agent-version-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let bin = dir.join("custom-agent");
        std::fs::write(&bin, "#!/bin/sh\nprintf 'codex-cli 0.100.0\\n'\n").unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o700)).unwrap();
        let db = Db::open(&dir.join("test.db")).unwrap();
        let session = {
            let conn = db.conn.lock().unwrap();
            let project = repo::import_project(&conn, dir.to_str().unwrap()).unwrap();
            repo::create_session_full(&conn, &project.id, None, "Custom", SessionKind::Codex,
                None, None, None, None, None, None, None, None, None, bin.to_str(), Some("chat")).unwrap()
        };
        let app = AppCtx::Headless(Arc::new(HeadlessHost::new(dir.clone(), db)));
        let result = for_session(&app, &session.id, false).unwrap();
        assert_eq!(result.version.as_deref(), Some("0.100.0"));
        assert!(!result.running);
        std::fs::remove_file(&bin).unwrap();
        assert!(for_session(&app, &session.id, false).unwrap().version.is_none());
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn minimum_chat_version_gate_flags_outdated_clients_and_allows_opencode_v2_previews() {
        assert!(is_below_minimum(SessionKind::Antigravity, Some("0.9.5")));
        assert!(!is_below_minimum(SessionKind::Antigravity, Some("1.5.18")));
        assert!(is_below_minimum(SessionKind::Claude, Some("0.9.0")));
        assert!(!is_below_minimum(SessionKind::Claude, Some("2.1.40")));
        assert!(is_below_minimum(SessionKind::Codex, Some("0.90.0")));
        assert!(!is_below_minimum(SessionKind::Codex, Some("0.100.0")));
        assert!(is_below_minimum(SessionKind::Cursor, Some("2025.12.15-abcdef1")));
        assert!(!is_below_minimum(SessionKind::Cursor, Some("2026.07.01-41b2de7")));
        assert!(is_below_minimum(SessionKind::Zcode, Some("0.15.9")));
        assert!(!is_below_minimum(SessionKind::Zcode, Some("0.17.1")));
        // OpenCode v2 preview builds must never be flagged as outdated.
        assert!(!is_below_minimum(SessionKind::Opencode, Some("0.0.0-beta-19271")));
        assert!(!is_below_minimum(SessionKind::Deepseek, Some("0.0.0-beta-19271")));
        assert!(!is_below_minimum(SessionKind::Terminal, Some("0.0.1")));
    }

    #[cfg(unix)]
    #[test]
    fn zcode_version_stamp_tracks_bundle_and_avoids_cross_scale_updates() {
        use std::os::unix::fs::PermissionsExt;
        use crate::{db::{Db, repo}, host::HeadlessHost};
        let dir = std::env::temp_dir().join(format!("vlx-zcode-version-{}", uuid::Uuid::new_v4()));
        let root = dir.join("agent");
        let cjs = root.join("glm/zcode.cjs");
        std::fs::create_dir_all(cjs.parent().unwrap()).unwrap();
        std::fs::write(&cjs, "// v1").unwrap();
        let shim = dir.join("zcode");
        // The shim prints the CLI version from the bundle content without changing the shim file itself.
        std::fs::write(
            &shim,
            format!(
                "#!/bin/sh\n# Installed by VelaTerm.\nroot='{}'\nif grep -q 'v2' \"$root/glm/zcode.cjs\"; then echo 0.18.0; else echo 0.17.1; fi\n",
                root.display()
            ),
        ).unwrap();
        std::fs::set_permissions(&shim, std::fs::Permissions::from_mode(0o700)).unwrap();

        let shim_str = shim.to_str().unwrap();
        assert_eq!(installed(shim_str).as_deref(), Some("0.17.1"));
        // Updating the underlying `glm/zcode.cjs` changes its stamp (size/mtime) even though the shim is unchanged.
        std::fs::write(&cjs, "// v2 updated bundle payload").unwrap();
        assert_eq!(installed(shim_str).as_deref(), Some("0.18.0"));

        // Seed the GitHub desktop release cache with a desktop tag (4.0.0).
        {
            let cache = RELEASES.get_or_init(|| Mutex::new(HashMap::new()));
            let entry = cache.lock().unwrap().entry(SessionKind::Zcode.as_str().into()).or_default().clone();
            let mut guard = entry.lock().unwrap();
            guard.version = Some("4.0.0".to_string());
            guard.checked_at = Some(Instant::now());
        }

        let db = Db::open(&dir.join("test.db")).unwrap();
        let session = {
            let conn = db.conn.lock().unwrap();
            let project = repo::import_project(&conn, dir.to_str().unwrap()).unwrap();
            repo::create_session_full(&conn, &project.id, None, "ZCode", SessionKind::Zcode,
                None, None, None, None, None, None, None, None, None, Some(shim_str), Some("chat")).unwrap()
        };
        let app = AppCtx::Headless(Arc::new(HeadlessHost::new(dir.clone(), db)));

        // A legacy VelaTerm shim installed before `release-tag` tracking existed must still prompt to update
        // so one-click upgrade installs the latest release and writes `release-tag`.
        let legacy_shim = for_session(&app, &session.id, false).unwrap();
        assert_eq!(legacy_shim.version.as_deref(), Some("0.18.0"));
        assert!(legacy_shim.update_available);
        assert_eq!(legacy_shim.latest_version.as_deref(), Some("4.0.0"));
        if cfg!(target_os = "macos") {
            assert!(legacy_shim.update_command.is_some());
        }

        // An external source-built CLI without `release-tag` must NEVER be compared against desktop release 4.0.0.
        let external = dir.join("external-zcode");
        std::fs::write(&external, "#!/bin/sh\necho 0.18.0\n").unwrap();
        std::fs::set_permissions(&external, std::fs::Permissions::from_mode(0o700)).unwrap();
        let ext_session = {
            let conn = app.db().conn.lock().unwrap();
            repo::create_session_full(&conn, &session.project_id, None, "ZCode Ext", SessionKind::Zcode,
                None, None, None, None, None, None, None, None, None, Some(external.to_str().unwrap()), Some("chat")).unwrap()
        };
        let without_tag = for_session(&app, &ext_session.id, false).unwrap();
        assert_eq!(without_tag.version.as_deref(), Some("0.18.0"));
        assert!(!without_tag.update_available);
        assert_eq!(without_tag.latest_version, None);

        // With `release-tag` at 3.15.3, desktop release 4.0.0 is compared on the same scale and offers update.
        std::fs::write(root.join("release-tag"), "v3.15.3\n").unwrap();
        let with_tag = for_session(&app, &session.id, false).unwrap();
        assert_eq!(with_tag.version.as_deref(), Some("3.15.3"));
        assert_eq!(with_tag.latest_version.as_deref(), Some("4.0.0"));
        assert!(with_tag.update_available);
        if cfg!(target_os = "macos") {
            assert!(with_tag.update_command.is_some());
        }

        // Once upgraded to 4.0.0, update_available clears.
        std::fs::write(root.join("release-tag"), "v4.0.0\n").unwrap();
        let current = for_session(&app, &session.id, false).unwrap();
        assert_eq!(current.version.as_deref(), Some("4.0.0"));
        assert!(!current.update_available);

        drop(app);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
