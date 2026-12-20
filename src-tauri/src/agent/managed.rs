//! Application-managed agent runtimes and unified background installation jobs.
//!
//! Supported agents with official checksummed release distributions (Claude, Codex, Antigravity, OpenCode,
//! DeepSeek via OpenCode, Copilot, Cursor, Grok, Kimi, and OMP) download directly into
//! `<data_dir>/agent-runtimes/<runtime>/<version>/`, verify SHA-256 or SHA-512 digests before unpacking,
//! validate `--version` startup in staging, write an atomic `.install-complete.json` receipt, and publish by
//! directory rename—requiring neither Node.js/npm nor shell scripts.
//!
//! Agents without a standalone checksummed archive fall back to running their official `install_recipe`
//! command inside an isolated, cancellable background process group under the same state and event contract.
//!
//! Precedence invariant: explicit user paths (`custom`) and user-owned system installations (`external`)
//! always win over VelaTerm's managed copies (`managed`). Managed directories are appended last on terminal
//! `PATH` so interactive shells reach them without shadowing user-installed binaries.

use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256, Sha512};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Arc, Mutex, OnceLock, RwLock};
use std::time::{Duration, Instant};

use crate::host::AppCtx;
use crate::models::SessionKind;

/// Global event emitted whenever an agent install or removal job advances or settles.
pub const CHANGED_EVENT: &str = "agent-install://changed";

const RUNTIMES_DIR: &str = "agent-runtimes";
const NPM_PACKAGES_DIR: &str = "npm-packages";
const RECEIPT_FILE: &str = ".install-complete.json";
const MAX_ARCHIVE_BYTES: u64 = 450 * 1024 * 1024;
const MAX_META_BYTES: u64 = 4 * 1024 * 1024;
const LOG_TAIL_LIMIT: usize = 16 * 1024;
const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(200);
const RECIPE_TIMEOUT: Duration = Duration::from_secs(30 * 60);
const RETRY_DELAYS_MS: [u64; 3] = [500, 1500, 3500];
const AUTO_UPDATE_DEBOUNCE: Duration = Duration::from_secs(60 * 60);

/// Required free disk space buffer for user-initiated installations (256 MiB).
pub(crate) const MANUAL_FREE_SPACE_MARGIN_BYTES: u64 = 256 * 1024 * 1024;
/// Required free disk space buffer for silent background auto-updates (2 GiB, aligned with Orca).
pub(crate) const AUTOMATIC_FREE_SPACE_MARGIN_BYTES: u64 = 2 * 1024 * 1024 * 1024;

#[derive(Clone, Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeOperation {
    pub id: String,
    /// `"install"` or `"remove"`.
    pub kind: &'static str,
    /// `"downloading"`, `"extracting"`, `"verifying"`, `"removing"`, `"succeeded"`, `"failed"`, or `"cancelled"`.
    pub phase: &'static str,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub log_tail: Option<String>,
}

#[derive(Clone, Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AgentRuntimeStatus {
    pub agent: String,
    pub label: String,
    /// `"managed"` (direct verified archive or isolated npm runtime), `"recipe"` (background script), or `"manual"`.
    pub method: &'static str,
    pub available: bool,
    pub needs_node: bool,
    /// `"custom"`, `"external"`, `"managed"`, or `None` when not installed.
    pub source: Option<&'static str>,
    pub executable_path: Option<String>,
    pub installed_version: Option<String>,
    pub managed_version: Option<String>,
    pub latest_version: Option<String>,
    pub update_available: bool,
    pub outdated: bool,
    pub minimum_version: Option<&'static str>,
    pub can_remove: bool,
    pub broken: bool,
    pub docs_url: String,
    pub command: String,
    pub auth_hint: String,
    pub operation: Option<AgentRuntimeOperation>,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
struct ReleaseReceipt {
    version: String,
    digest: String,
    platform: String,
    arch: String,
    executable: String,
    bytes: u64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum ExpectedDigest {
    Sha256(String),
    Sha512(String),
}

impl ExpectedDigest {
    fn as_str(&self) -> &str {
        match self {
            Self::Sha256(s) | Self::Sha512(s) => s,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum ArchiveFormat {
    SingleFile,
    TarGz,
    Zip,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum PrepareStep {
    None,
    RenameAntigravity,
    UnpackGrokBrotli,
    OmpManagerJson,
}

#[derive(Clone, Debug)]
pub(crate) struct ReleasePin {
    pub version: String,
    pub url: String,
    pub digest: ExpectedDigest,
    pub expected_bytes: Option<u64>,
    pub format: ArchiveFormat,
    pub executable: String,
    pub prepare: PrepareStep,
}

#[derive(Clone, Copy, Debug)]
struct NpmPackageSpec {
    package: &'static str,
    bin: &'static str,
    extra_args: &'static [&'static str],
}

#[derive(Debug)]
pub(crate) enum JobFailure {
    Cancelled,
    TransientNetwork,
    DiskFull(u64),
    Code(&'static str),
}

impl JobFailure {
    fn error_string(&self) -> String {
        match self {
            Self::Cancelled => "agent_install_cancelled".into(),
            Self::TransientNetwork => "agent_install_network".into(),
            Self::DiskFull(needed_mb) => format!("agent_install_disk_full:{needed_mb}"),
            Self::Code(code) => (*code).into(),
        }
    }
}

pub(crate) struct ActiveJob {
    id: String,
    op: Mutex<AgentRuntimeOperation>,
    cancelled: AtomicBool,
    committed: AtomicBool,
    child_pid: AtomicU32,
    running: AtomicBool,
}

impl ActiveJob {
    pub(crate) fn new(id: String, kind: &'static str, phase: &'static str) -> Arc<Self> {
        Arc::new(Self {
            op: Mutex::new(AgentRuntimeOperation {
                id: id.clone(),
                kind,
                phase,
                downloaded_bytes: 0,
                total_bytes: None,
                error: None,
                log_tail: None,
            }),
            id,
            cancelled: AtomicBool::new(false),
            committed: AtomicBool::new(false),
            child_pid: AtomicU32::new(0),
            running: AtomicBool::new(true),
        })
    }

    pub(crate) fn snapshot(&self) -> AgentRuntimeOperation {
        self.op.lock().unwrap().clone()
    }

    pub(crate) fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::Acquire)
    }

    #[cfg(test)]
    pub(crate) fn cancel_for_test(&self) {
        self.cancelled.store(true, Ordering::Release);
    }

    pub(crate) fn update(&self, app: &AppCtx, f: impl FnOnce(&mut AgentRuntimeOperation)) {
        {
            let mut guard = self.op.lock().unwrap();
            f(&mut guard);
        }
        app.emit(CHANGED_EVENT, ());
    }

    pub(crate) fn append_log(&self, bytes: &[u8]) {
        let chunk = String::from_utf8_lossy(bytes);
        let mut guard = self.op.lock().unwrap();
        let mut text = guard.log_tail.take().unwrap_or_default();
        text.push_str(&chunk);
        if text.len() > LOG_TAIL_LIMIT {
            let mut cut = text.len() - LOG_TAIL_LIMIT;
            while !text.is_char_boundary(cut) {
                cut += 1;
            }
            text.drain(..cut);
        }
        guard.log_tail = Some(text);
    }
}

fn jobs() -> &'static Mutex<HashMap<String, Arc<ActiveJob>>> {
    static JOBS: OnceLock<Mutex<HashMap<String, Arc<ActiveJob>>>> = OnceLock::new();
    JOBS.get_or_init(Default::default)
}

type InstalledIndex = RwLock<HashMap<(PathBuf, &'static str), Option<InstalledManagedRelease>>>;

fn installed_index() -> &'static InstalledIndex {
    static INDEX: OnceLock<InstalledIndex> = OnceLock::new();
    INDEX.get_or_init(Default::default)
}

fn auto_update_last_check() -> &'static Mutex<HashMap<&'static str, Instant>> {
    static LAST: OnceLock<Mutex<HashMap<&'static str, Instant>>> = OnceLock::new();
    LAST.get_or_init(Default::default)
}

fn cache_key(kind: SessionKind) -> Option<&'static str> {
    if let Some(rt) = runtime_id(kind) {
        return Some(rt);
    }
    npm_package_spec(kind).map(|_| kind.as_str())
}

pub(crate) fn invalidate_cache_for(data_dir: &Path, kind: SessionKind) {
    if let Some(key) = cache_key(kind) {
        installed_index().write().unwrap().remove(&(data_dir.to_path_buf(), key));
    }
}

pub(crate) fn invalidate_cache_for_dir(data_dir: &Path) {
    installed_index()
        .write()
        .unwrap()
        .retain(|(dir, _), _| dir != data_dir);
}

fn npm_package_spec(kind: SessionKind) -> Option<NpmPackageSpec> {
    match kind {
        SessionKind::Pi => Some(NpmPackageSpec {
            package: "@earendil-works/pi-coding-agent",
            bin: "pi",
            extra_args: &["--ignore-scripts"],
        }),
        SessionKind::Cline => Some(NpmPackageSpec {
            package: "cline",
            bin: "cline",
            extra_args: &[],
        }),
        SessionKind::Crush => Some(NpmPackageSpec {
            package: "@charmland/crush",
            bin: "crush",
            extra_args: &[],
        }),
        _ => None,
    }
}

fn uses_isolated_npm(kind: SessionKind) -> bool {
    match kind {
        SessionKind::Pi | SessionKind::Cline => true,
        SessionKind::Crush => !cfg!(target_os = "macos") || !brew_available(),
        _ => false,
    }
}

fn brew_available() -> bool {
    #[cfg(target_os = "macos")]
    {
        super::executable::find_on_path("brew").is_some()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

pub(crate) fn is_retryable_failure(err: &JobFailure) -> bool {
    matches!(err, JobFailure::TransientNetwork)
}

/// Sleep up to `duration` in 50ms slices, returning `false` immediately if `job` is cancelled.
pub(crate) fn sleep_cancellable(duration: Duration, job: &ActiveJob) -> bool {
    let deadline = Instant::now() + duration;
    while Instant::now() < deadline {
        if job.is_cancelled() {
            return false;
        }
        let remain = deadline.saturating_duration_since(Instant::now());
        std::thread::sleep(remain.min(Duration::from_millis(50)));
    }
    !job.is_cancelled()
}

/// Calculate required free disk bytes for an artifact of `expected_bytes` and `format` plus `margin_bytes`.
pub(crate) fn required_free_space(expected_bytes: u64, format: ArchiveFormat, margin_bytes: u64) -> u64 {
    let payload_need = match format {
        ArchiveFormat::SingleFile => expected_bytes,
        ArchiveFormat::TarGz | ArchiveFormat::Zip => expected_bytes.saturating_mul(4),
    };
    payload_need.saturating_add(margin_bytes)
}

/// Verify sufficient free space exists on the filesystem hosting `path`, failing fast with
/// `JobFailure::DiskFull(needed_mb)` before downloading or unpacking.
pub(crate) fn assert_free_space(
    path: &Path,
    expected_bytes: u64,
    format: ArchiveFormat,
    margin_bytes: u64,
) -> Result<(), JobFailure> {
    let required = required_free_space(expected_bytes, format, margin_bytes);
    if let Some(available) = available_disk_space(path) {
        if available < required {
            let needed_mb = required.div_ceil(1024 * 1024).max(1);
            return Err(JobFailure::DiskFull(needed_mb));
        }
    }
    Ok(())
}

/// Available disk space in bytes on the partition containing `path` (or its nearest existing ancestor).
pub(crate) fn available_disk_space(path: &Path) -> Option<u64> {
    let mut probe = path;
    while !probe.exists() {
        probe = probe.parent()?;
    }
    #[cfg(unix)]
    {
        use std::ffi::CString;
        use std::os::unix::ffi::OsStrExt;
        let c_path = CString::new(probe.as_os_str().as_bytes()).ok()?;
        let mut stat: libc::statvfs = unsafe { std::mem::zeroed() };
        let rc = unsafe { libc::statvfs(c_path.as_ptr(), &mut stat) };
        if rc != 0 {
            return None;
        }
        let block_size = if stat.f_frsize > 0 { stat.f_frsize as u64 } else { stat.f_bsize as u64 };
        Some((stat.f_bavail as u64).saturating_mul(block_size))
    }
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        use windows::core::PCWSTR;
        use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
        let wide: Vec<u16> = probe
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let mut free_bytes_available = 0u64;
        unsafe {
            GetDiskFreeSpaceExW(
                PCWSTR(wide.as_ptr()),
                Some(&mut free_bytes_available),
                None,
                None,
            )
            .ok()?;
        }
        Some(free_bytes_available)
    }
    #[cfg(not(any(unix, windows)))]
    {
        let _ = probe;
        None
    }
}

/// Shared runtime directory identifier for agents backed by VelaTerm's direct-download installer.
pub fn runtime_id(kind: SessionKind) -> Option<&'static str> {
    match kind {
        SessionKind::Claude => Some("claude"),
        SessionKind::Codex => Some("codex"),
        SessionKind::Antigravity => Some("agy"),
        SessionKind::Opencode | SessionKind::Deepseek => Some("opencode"),
        SessionKind::Cursor => Some("cursor"),
        SessionKind::Copilot => Some("copilot"),
        SessionKind::Grok => Some("grok"),
        SessionKind::Kimi => Some("kimi"),
        SessionKind::Omp => Some("omp"),
        _ => None,
    }
}

fn job_key(kind: SessionKind) -> Option<&'static str> {
    if matches!(kind, SessionKind::Terminal | SessionKind::Browser) {
        return None;
    }
    Some(runtime_id(kind).unwrap_or_else(|| kind.as_str()))
}

/// Whether this host OS and CPU architecture have a direct checksum-verified build for `kind`.
pub fn supports_managed_on_host(kind: SessionKind) -> bool {
    let arch_ok = matches!(std::env::consts::ARCH, "aarch64" | "x86_64");
    let os_ok = matches!(std::env::consts::OS, "macos" | "linux" | "windows");
    if !arch_ok || !os_ok || runtime_id(kind).is_none() {
        return false;
    }
    if kind == SessionKind::Kimi && std::env::consts::OS == "linux" && is_musl_host() {
        return false;
    }
    true
}

pub(crate) fn is_musl_host() -> bool {
    if cfg!(target_env = "musl") {
        return true;
    }
    #[cfg(target_os = "linux")]
    {
        let has_glibc = [
            "/lib/libc.so.6",
            "/lib64/libc.so.6",
            "/lib/x86_64-linux-gnu/libc.so.6",
            "/lib/aarch64-linux-gnu/libc.so.6",
        ]
        .iter()
        .any(|p| Path::new(p).exists());
        if has_glibc {
            return false;
        }
        ["/lib/ld-musl-x86_64.so.1", "/lib/ld-musl-aarch64.so.1"]
            .iter()
            .any(|p| Path::new(p).exists())
    }
    #[cfg(not(target_os = "linux"))]
    {
        false
    }
}

pub fn runtimes_root(data_dir: &Path) -> PathBuf {
    data_dir.join(RUNTIMES_DIR)
}

fn agent_runtime_root(data_dir: &Path, kind: SessionKind) -> Option<PathBuf> {
    Some(runtimes_root(data_dir).join(runtime_id(kind)?))
}

pub fn npm_packages_root(data_dir: &Path) -> PathBuf {
    runtimes_root(data_dir).join(NPM_PACKAGES_DIR)
}

fn npm_package_dir(data_dir: &Path, kind: SessionKind) -> Option<PathBuf> {
    npm_package_spec(kind)?;
    Some(npm_packages_root(data_dir).join(kind.as_str()))
}

/// If `bin` resides inside VelaTerm's isolated `agent-runtimes/npm-packages/` directory and a managed
/// Node.js runtime exists under the same `agent-runtimes/` root, return that managed Node's bin directory
/// so `executable::prepare_command` pairs it on the child `PATH`.
pub(crate) fn managed_node_bin_dir_for(bin: &Path) -> Option<PathBuf> {
    let mut cur = bin.parent()?;
    while let Some(name) = cur.file_name().and_then(|n| n.to_str()) {
        if name == NPM_PACKAGES_DIR {
            let rt_root = cur.parent()?;
            if rt_root.file_name().and_then(|n| n.to_str()) == Some(RUNTIMES_DIR) {
                let data_dir = rt_root.parent()?;
                return super::node_runtime::installed_bin_dir(data_dir);
            }
        }
        cur = cur.parent()?;
    }
    None
}

/// Whether `path` resides inside VelaTerm's managed `agent-runtimes` directory.
pub fn is_managed_path(data_dir: &Path, path: &str) -> bool {
    let candidate = Path::new(path);
    if !candidate.is_absolute() {
        return false;
    }
    let root = runtimes_root(data_dir);
    if candidate.starts_with(&root) {
        return true;
    }
    match (candidate.canonicalize(), root.canonicalize()) {
        (Ok(real_bin), Ok(real_root)) => real_bin.starts_with(&real_root),
        _ => false,
    }
}

#[derive(Clone, Debug)]
pub struct InstalledManagedRelease {
    pub version: String,
    pub executable: PathBuf,
}

/// Resolve the newest intact managed release of `kind` using the in-memory index first, falling back
/// to disk inspection on cache miss. Covers both direct checksummed releases and isolated npm packages.
pub fn installed_release(data_dir: &Path, kind: SessionKind) -> Option<InstalledManagedRelease> {
    let key = cache_key(kind)?;
    let map_key = (data_dir.to_path_buf(), key);
    if let Some(cached) = installed_index().read().unwrap().get(&map_key) {
        return cached.clone();
    }
    let scanned = scan_installed_release(data_dir, kind);
    installed_index().write().unwrap().insert(map_key, scanned.clone());
    scanned
}

fn scan_installed_release(data_dir: &Path, kind: SessionKind) -> Option<InstalledManagedRelease> {
    if let Some(root) = agent_runtime_root(data_dir, kind) {
        return installed_release_in(&root);
    }
    if let Some(pkg_dir) = npm_package_dir(data_dir, kind) {
        return verify_npm_package_folder(&pkg_dir);
    }
    None
}

fn verify_npm_package_folder(folder: &Path) -> Option<InstalledManagedRelease> {
    if !folder.is_dir() {
        return None;
    }
    let receipt_path = folder.join(RECEIPT_FILE);
    let meta = std::fs::symlink_metadata(&receipt_path).ok()?;
    if !meta.is_file() || meta.len() > 16 * 1024 {
        return None;
    }
    let raw = std::fs::read_to_string(&receipt_path).ok()?;
    let receipt: ReleaseReceipt = serde_json::from_str(&raw).ok()?;
    if receipt.platform != std::env::consts::OS || receipt.arch != std::env::consts::ARCH {
        return None;
    }
    let rel = normalize_rel_member(&receipt.executable)?;
    let exe = rel.split('/').fold(folder.to_path_buf(), |acc, part| acc.join(part));
    let exe_meta = std::fs::metadata(&exe).ok()?;
    if !exe_meta.is_file() || exe_meta.len() == 0 {
        return None;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if exe_meta.permissions().mode() & 0o111 == 0 {
            return None;
        }
    }
    Some(InstalledManagedRelease { version: receipt.version, executable: exe })
}

fn installed_release_in(root: &Path) -> Option<InstalledManagedRelease> {
    let entries = std::fs::read_dir(root).ok()?;
    let mut valid: Vec<InstalledManagedRelease> = Vec::new();
    for entry in entries.flatten() {
        let file_name = entry.file_name();
        let Some(name) = file_name.to_str() else { continue };
        if name.starts_with('.') {
            continue;
        }
        let folder = entry.path();
        if let Some(exe) = verify_receipt_folder(&folder, name) {
            valid.push(InstalledManagedRelease { version: name.to_string(), executable: exe });
        }
    }
    valid.sort_by(|a, b| compare_version_names(&b.version, &a.version));
    valid.into_iter().next()
}

/// Executable path for `kind`'s managed runtime if a verified release is present on disk.
pub fn executable_path(data_dir: &Path, kind: SessionKind) -> Option<String> {
    installed_release(data_dir, kind).map(|r| r.executable.to_string_lossy().into_owned())
}

/// All currently installed managed executables across supported agents, for appending their parent
/// directories to the end of interactive terminal `PATH` without shadowing user-installed copies.
pub fn installed_managed_binaries(data_dir: &Path) -> Vec<String> {
    let mut seen = Vec::new();
    for kind in [
        SessionKind::Claude,
        SessionKind::Codex,
        SessionKind::Antigravity,
        SessionKind::Opencode,
        SessionKind::Cursor,
        SessionKind::Copilot,
        SessionKind::Grok,
        SessionKind::Kimi,
        SessionKind::Omp,
        SessionKind::Pi,
        SessionKind::Cline,
        SessionKind::Crush,
    ] {
        if let Some(bin) = executable_path(data_dir, kind) {
            if !seen.contains(&bin) {
                seen.push(bin);
            }
        }
    }
    if let Some(node_rt) = super::node_runtime::installed(data_dir) {
        let node_str = node_rt.node_exe.to_string_lossy().into_owned();
        if !seen.contains(&node_str) {
            seen.push(node_str);
        }
    }
    seen
}

/// Asynchronously reclaim orphaned `.staging-*` directories and stale older releases on startup
/// while warming the in-memory `INSTALLED_RELEASES` index so subsequent lookups incur zero disk IO.
pub fn reclaim_on_startup(app: AppCtx) {
    std::thread::spawn(move || {
        let Ok(data_dir) = app.data_dir() else { return };
        reclaim_directory_now(&data_dir);
    });
}

pub(crate) fn reclaim_directory_now(data_dir: &Path) {
    let root = runtimes_root(data_dir);
    if !root.is_dir() {
        return;
    }
    // Reclaim any top-level staging folders plus node and npm-packages staging leftovers.
    remove_staging_children(&root);
    super::node_runtime::reclaim_staging(data_dir);
    remove_staging_children(&npm_packages_root(data_dir));

    for kind in [
        SessionKind::Claude,
        SessionKind::Codex,
        SessionKind::Antigravity,
        SessionKind::Opencode,
        SessionKind::Cursor,
        SessionKind::Copilot,
        SessionKind::Grok,
        SessionKind::Kimi,
        SessionKind::Omp,
    ] {
        let Some(rt_dir) = agent_runtime_root(data_dir, kind) else { continue };
        remove_staging_children(&rt_dir);
        let newest = installed_release_in(&rt_dir);
        if let Some(rel) = &newest {
            reclaim_stale_releases(&rt_dir, &rel.version, None);
        }
        if let Some(key) = cache_key(kind) {
            installed_index().write().unwrap().insert((data_dir.to_path_buf(), key), newest);
        }
    }
    for kind in [SessionKind::Pi, SessionKind::Cline, SessionKind::Crush] {
        let scanned = scan_installed_release(data_dir, kind);
        if let Some(key) = cache_key(kind) {
            installed_index().write().unwrap().insert((data_dir.to_path_buf(), key), scanned);
        }
    }
}

fn remove_staging_children(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        if entry.file_name().to_string_lossy().starts_with(".staging-") {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

/// Usage-triggered background updater (aligned with Orca's `onManagedAgentUse`):
/// When a session launches using VelaTerm's managed binary, check once per hour in the background
/// whether a newer official release exists. Honors `autoUpdateManagedAgents` (default `true`),
/// enforces a 2 GiB free-space floor, and retains the currently executing old version directory
/// on disk so live sessions suffer zero disruption.
/// Whether `resolved_bin` points inside VelaTerm's managed runtime store.
pub fn is_managed_binary(app: &AppCtx, resolved_bin: &str) -> bool {
    app.data_dir().ok().is_some_and(|dir| is_managed_path(&dir, resolved_bin))
}

pub fn notify_managed_use(app: &AppCtx, kind: SessionKind, resolved_bin: &str) {
    if !supports_managed_on_host(kind) {
        return;
    }
    let Some(key) = runtime_id(kind) else { return };
    let Ok(data_dir) = app.data_dir() else { return };
    if !is_managed_path(&data_dir, resolved_bin) {
        return;
    }
    {
        let mut guard = auto_update_last_check().lock().unwrap();
        if guard.get(key).is_some_and(|at| at.elapsed() < AUTO_UPDATE_DEBOUNCE) {
            return;
        }
        guard.insert(key, Instant::now());
    }
    let ctx = app.clone();
    std::thread::spawn(move || {
        maybe_background_update(&ctx, &data_dir, kind, key);
    });
}

fn auto_update_enabled(app: &AppCtx) -> bool {
    super::executable::load_settings_value(app)
        .ok()
        .and_then(|s| s.get("autoUpdateManagedAgents").and_then(Value::as_bool))
        .unwrap_or(true)
}

fn maybe_background_update(app: &AppCtx, data_dir: &Path, kind: SessionKind, key: &'static str) {
    if !auto_update_enabled(app) {
        return;
    }
    if jobs().lock().unwrap().get(key).is_some_and(|j| j.running.load(Ordering::Acquire)) {
        return;
    }
    if available_disk_space(data_dir).is_some_and(|avail| avail < AUTOMATIC_FREE_SPACE_MARGIN_BYTES) {
        return;
    }
    let Some(current) = installed_release(data_dir, kind) else { return };
    let silent_job = ActiveJob::new(uuid::Uuid::new_v4().to_string(), "install", "downloading");
    let Ok(pin) = fetch_release_pin(kind, &silent_job) else { return };
    if compare_version_names(&pin.version, &current.version) != std::cmp::Ordering::Greater {
        return;
    }
    // Re-check job concurrency right before downloading.
    if jobs().lock().unwrap().get(key).is_some_and(|j| j.running.load(Ordering::Acquire)) {
        return;
    }
    if run_managed_install_with_pin(app, data_dir, kind, pin, &silent_job, true).is_ok() {
        app.emit(CHANGED_EVENT, ());
    }
}

/// Clear all cached shell discovery, health, version, readiness, and managed release indices,
/// re-capture the login shell `PATH`, and return a fresh runtime catalog across all local agents.
pub fn refresh(app: &AppCtx) -> Result<Vec<AgentRuntimeStatus>, String> {
    super::install::forget_shell_discovery();
    super::health::forget_all();
    super::version::forget_all();
    super::antigravity::invalidate_readiness_cache();
    if let Ok(data_dir) = app.data_dir() {
        invalidate_cache_for_dir(&data_dir);
    }
    crate::login_env::refresh_process_path();
    catalog(app)
}

fn verify_receipt_folder(folder: &Path, expected_version: &str) -> Option<PathBuf> {
    if !folder.is_dir() {
        return None;
    }
    let receipt_path = folder.join(RECEIPT_FILE);
    let meta = std::fs::symlink_metadata(&receipt_path).ok()?;
    if !meta.is_file() || meta.len() > 16 * 1024 {
        return None;
    }
    let raw = std::fs::read_to_string(&receipt_path).ok()?;
    let receipt: ReleaseReceipt = serde_json::from_str(&raw).ok()?;
    if receipt.version != expected_version
        || receipt.platform != std::env::consts::OS
        || receipt.arch != std::env::consts::ARCH
    {
        return None;
    }
    let rel = normalize_rel_member(&receipt.executable)?;
    let exe = rel.split('/').fold(folder.to_path_buf(), |acc, part| acc.join(part));
    let exe_meta = std::fs::metadata(&exe).ok()?;
    if !exe_meta.is_file() || exe_meta.len() != receipt.bytes {
        return None;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if exe_meta.permissions().mode() & 0o111 == 0 {
            return None;
        }
    }
    Some(exe)
}

pub(crate) fn compare_version_names(a: &str, b: &str) -> std::cmp::Ordering {
    match (semver::Version::parse(a.trim_start_matches('v')), semver::Version::parse(b.trim_start_matches('v'))) {
        (Ok(va), Ok(vb)) => va.cmp(&vb),
        _ => natord_cmp(a, b),
    }
}

fn natord_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    let mut ca = a.chars().peekable();
    let mut cb = b.chars().peekable();
    loop {
        match (ca.peek(), cb.peek()) {
            (None, None) => return std::cmp::Ordering::Equal,
            (None, Some(_)) => return std::cmp::Ordering::Less,
            (Some(_), None) => return std::cmp::Ordering::Greater,
            (Some(xa), Some(xb)) if xa.is_ascii_digit() && xb.is_ascii_digit() => {
                let mut na = 0u64;
                while let Some(d) = ca.peek().and_then(|c| c.to_digit(10)) {
                    na = na.saturating_mul(10).saturating_add(d as u64);
                    ca.next();
                }
                let mut nb = 0u64;
                while let Some(d) = cb.peek().and_then(|c| c.to_digit(10)) {
                    nb = nb.saturating_mul(10).saturating_add(d as u64);
                    cb.next();
                }
                if na != nb {
                    return na.cmp(&nb);
                }
            }
            _ => {
                let xa = ca.next().unwrap();
                let xb = cb.next().unwrap();
                if xa != xb {
                    return xa.cmp(&xb);
                }
            }
        }
    }
}

/// Normalize a relative path inside an extracted release, rejecting traversal or drive prefixes.
pub(crate) fn normalize_rel_member(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_start_matches("./").trim_start_matches(".\\");
    if trimmed.is_empty() || trimmed.starts_with('/') || trimmed.starts_with('\\') {
        return None;
    }
    let mut parts = Vec::new();
    for seg in trimmed.split(['/', '\\']) {
        if seg.is_empty() || seg == "." || seg == ".." || seg.contains(':') {
            return None;
        }
        parts.push(seg);
    }
    (!parts.is_empty()).then(|| parts.join("/"))
}

/// Fast non-blocking catalog across all local agents for Settings > Agents.
pub fn catalog(app: &AppCtx) -> Result<Vec<AgentRuntimeStatus>, String> {
    let settings = super::executable::load_settings_value(app)?;
    let data_dir = app.data_dir().ok();
    let mut out = Vec::new();
    for option in super::launch_options::catalog() {
        if !option.accepts_task {
            continue;
        }
        out.push(status_with_settings(app, data_dir.as_deref(), option.id, &settings, false));
    }
    Ok(out)
}

/// Detailed status for one agent. When `probe_version` is true and an executable is present, reads its
/// version (using `version::installed`'s file-stamp cache so repeated opens cost zero extra spawns).
pub fn status(app: &AppCtx, agent: &str, probe_version: bool) -> Result<Option<AgentRuntimeStatus>, String> {
    let kind = SessionKind::from_db(agent);
    if matches!(kind, SessionKind::Terminal | SessionKind::Browser) || kind.as_str() != agent {
        return Ok(None);
    }
    let settings = super::executable::load_settings_value(app)?;
    let data_dir = app.data_dir().ok();
    Ok(Some(status_with_settings(app, data_dir.as_deref(), kind, &settings, probe_version)))
}

fn status_with_settings(
    _app: &AppCtx,
    data_dir: Option<&Path>,
    kind: SessionKind,
    settings: &Value,
    probe_version: bool,
) -> AgentRuntimeStatus {
    let recipe = super::install::install_recipe(kind.as_str());
    let label = recipe
        .as_ref()
        .map(|r| r.label.clone())
        .unwrap_or_else(|| super::launch_options::label(kind));
    let managed_supported = supports_managed_on_host(kind);
    let isolated_npm = uses_isolated_npm(kind);
    let has_recipe = recipe.as_ref().is_some_and(|r| !r.command.trim().is_empty());
    let method = if managed_supported || isolated_npm {
        "managed"
    } else if has_recipe {
        "recipe"
    } else {
        "manual"
    };
    let available = managed_supported || isolated_npm || has_recipe;
    let needs_node = method == "recipe"
        && !super::node_runtime::supports_managed_node_on_host()
        && recipe.as_ref().is_some_and(|r| r.needs_node);

    let managed_rel = data_dir.and_then(|d| installed_release(d, kind));
    let managed_version = managed_rel.as_ref().map(|r| r.version.clone());
    let can_remove = data_dir.is_some_and(|d| {
        let has_direct = agent_runtime_root(d, kind).is_some_and(|root| {
            std::fs::read_dir(root)
                .ok()
                .is_some_and(|mut it| it.any(|e| e.ok().is_some_and(|e| !e.file_name().to_string_lossy().starts_with('.'))))
        });
        let has_npm = npm_package_dir(d, kind).is_some_and(|dir| dir.is_dir());
        has_direct || has_npm
    });

    let resolution = super::executable::classify_agent_binary(kind, settings, data_dir);
    let (source, executable_path, broken) = match resolution {
        super::executable::ClassifiedBinary::Found { source, path } => (Some(source), Some(path), false),
        super::executable::ClassifiedBinary::Broken { source, path } => (source, path, true),
        super::executable::ClassifiedBinary::Missing => (None, None, false),
    };

    let installed_version = match (&executable_path, source, probe_version) {
        (Some(_), Some("managed"), false) => managed_version.clone(),
        (Some(path), _, true) if !broken => super::version::installed(path).or_else(|| {
            (source == Some("managed")).then(|| managed_version.clone()).flatten()
        }),
        (Some(path), _, false) if !broken => super::version::cached_installed(path),
        _ => None,
    };

    let minimum_version = super::version::minimum_chat_version(kind);
    let outdated = !broken && super::version::is_below_minimum(kind, installed_version.as_deref());
    // ZCode release tags follow desktop semver rather than CLI semver; compare desktop tags when known, offer
    // an update for legacy VelaTerm shims installed before `release-tag` existed, and skip cross-scale
    // comparison for external source-built CLIs.
    let zcode_path = (kind == SessionKind::Zcode)
        .then(|| executable_path.as_deref().map(std::path::Path::new))
        .flatten();
    let zcode_release = zcode_path.and_then(super::zcode::installed_release_version);
    let zcode_legacy_shim = zcode_path.is_some_and(super::zcode::is_legacy_velaterm_shim);
    let latest_version = if kind == SessionKind::Zcode && zcode_release.is_none() && !zcode_legacy_shim {
        None
    } else {
        super::version::cached_latest(kind)
    };
    let compare_version = if kind == SessionKind::Zcode {
        zcode_release.as_deref()
    } else {
        installed_version.as_deref()
    };
    let update_available = !broken
        && (outdated
            || (zcode_legacy_shim && latest_version.is_some())
            || super::version::is_newer_than(compare_version, latest_version.as_deref()));

    let operation = job_key(kind).and_then(|key| jobs().lock().unwrap().get(key).map(|j| j.snapshot()));

    AgentRuntimeStatus {
        agent: kind.as_str().to_string(),
        label,
        method,
        available,
        needs_node,
        source,
        executable_path,
        installed_version,
        managed_version,
        latest_version,
        update_available,
        outdated,
        minimum_version,
        can_remove,
        broken,
        docs_url: recipe.as_ref().map(|r| r.docs_url.clone()).unwrap_or_default(),
        command: recipe.as_ref().map(|r| r.command.clone()).unwrap_or_default(),
        auth_hint: recipe.as_ref().map(|r| r.auth_hint.clone()).unwrap_or_default(),
        operation,
    }
}

/// Start or join an asynchronous installation for `agent`, returning the current status immediately.
pub fn start_install(app: &AppCtx, agent: &str) -> Result<AgentRuntimeStatus, String> {
    let kind = SessionKind::from_db(agent);
    if matches!(kind, SessionKind::Terminal | SessionKind::Browser) || kind.as_str() != agent {
        return Err("agent_install_unsupported".into());
    }
    let key = job_key(kind).ok_or("agent_install_unsupported")?;
    let managed_ok = supports_managed_on_host(kind);
    let npm_spec = uses_isolated_npm(kind).then(|| npm_package_spec(kind)).flatten();
    let recipe_cmd = super::install::install_recipe(agent)
        .map(|r| (r.command.trim().to_string(), r.needs_node))
        .unwrap_or_default();
    if !managed_ok && npm_spec.is_none() && recipe_cmd.0.is_empty() {
        return Err("agent_install_unsupported".into());
    }
    let data_dir = app.data_dir()?;

    let job = {
        let mut guard = jobs().lock().unwrap();
        if let Some(existing) = guard.get(key) {
            if existing.running.load(Ordering::Acquire) {
                if existing.snapshot().kind == "remove" {
                    return Err("agent_runtime_busy".into());
                }
                if !existing.is_cancelled() {
                    drop(guard);
                    return status(app, agent, false)?.ok_or_else(|| "agent_install_unsupported".into());
                }
                return Err("agent_runtime_busy".into());
            }
        }
        let next = ActiveJob::new(uuid::Uuid::new_v4().to_string(), "install", "downloading");
        guard.insert(key.to_string(), next.clone());
        next
    };
    app.emit(CHANGED_EVENT, ());

    let ctx = app.clone();
    let key_owned = key.to_string();
    std::thread::spawn(move || {
        let outcome = if managed_ok {
            run_managed_install(&ctx, &data_dir, kind, &job).map(|_| ())
        } else if let Some(spec) = npm_spec {
            run_isolated_npm_install(&ctx, &data_dir, kind, spec, &job).map(|_| ())
        } else {
            run_recipe_install(&ctx, &data_dir, kind, &recipe_cmd.0, recipe_cmd.1, &job)
        };
        finish_job(&ctx, &key_owned, &job, outcome);
    });

    status(app, agent, false)?.ok_or_else(|| "agent_install_unsupported".into())
}

/// Blocking installation entry point for legacy callers (`agent_install_run` and managed self-updates).
pub fn install_blocking(app: &AppCtx, kind: SessionKind) -> Result<Option<String>, String> {
    let data_dir = app.data_dir()?;
    let job = ActiveJob::new(uuid::Uuid::new_v4().to_string(), "install", "downloading");
    if supports_managed_on_host(kind) {
        run_managed_install(app, &data_dir, kind, &job).map(Some).map_err(|e| e.error_string())
    } else if let Some(spec) = uses_isolated_npm(kind).then(|| npm_package_spec(kind)).flatten() {
        run_isolated_npm_install(app, &data_dir, kind, spec, &job)
            .map(Some)
            .map_err(|e| e.error_string())
    } else {
        let recipe = super::install::install_recipe(kind.as_str()).ok_or("agent_install_unsupported")?;
        if recipe.command.trim().is_empty() {
            return Err("agent_install_unsupported".into());
        }
        run_recipe_install(app, &data_dir, kind, recipe.command.trim(), recipe.needs_node, &job)
            .map(|()| None)
            .map_err(|e| e.error_string())
    }
}

/// Cancel an in-flight installation job by operation ID.
pub fn cancel(app: &AppCtx, agent: &str, operation_id: &str) -> Result<AgentRuntimeStatus, String> {
    let kind = SessionKind::from_db(agent);
    let key = job_key(kind).ok_or("agent_install_unsupported")?;
    let maybe_job = jobs().lock().unwrap().get(key).cloned();
    if let Some(job) = maybe_job {
        if job.id == operation_id && job.running.load(Ordering::Acquire) && !job.committed.load(Ordering::Acquire) {
            job.cancelled.store(true, Ordering::Release);
            let pid = job.child_pid.load(Ordering::Acquire);
            if pid != 0 {
                kill_process_tree(pid);
            }
            let deadline = Instant::now() + Duration::from_secs(3);
            while job.running.load(Ordering::Acquire) && Instant::now() < deadline {
                std::thread::sleep(Duration::from_millis(30));
            }
        }
    }
    status(app, agent, false)?.ok_or_else(|| "agent_install_unsupported".into())
}

/// Remove VelaTerm's managed runtime directory (direct or isolated npm) for `agent` when idle.
pub fn remove(app: &AppCtx, agent: &str) -> Result<AgentRuntimeStatus, String> {
    let kind = SessionKind::from_db(agent);
    let key = job_key(kind).ok_or("agent_install_unsupported")?;
    let data_dir = app.data_dir()?;
    let direct_root = agent_runtime_root(&data_dir, kind);
    let npm_dir = npm_package_dir(&data_dir, kind);
    if direct_root.is_none() && npm_dir.is_none() {
        return Err("agent_install_unsupported".into());
    }

    {
        let guard = jobs().lock().unwrap();
        if guard.get(key).is_some_and(|j| j.running.load(Ordering::Acquire)) {
            return Err("agent_runtime_busy".into());
        }
    }
    ensure_managed_runtime_idle(app, &data_dir, kind)?;

    let job = {
        let mut guard = jobs().lock().unwrap();
        let next = ActiveJob::new(uuid::Uuid::new_v4().to_string(), "remove", "removing");
        guard.insert(key.to_string(), next.clone());
        next
    };
    app.emit(CHANGED_EVENT, ());

    let prev_bins = installed_managed_binaries(&data_dir);
    let mut res = Ok(());
    for target in [direct_root, npm_dir].into_iter().flatten() {
        if target.exists() {
            if let Err(_) = std::fs::remove_dir_all(&target) {
                res = Err(JobFailure::Code("agent_remove_failed"));
            }
        }
    }
    invalidate_cache_for(&data_dir, kind);
    for bin in prev_bins {
        super::version::forget(&bin);
        super::health::forget(&bin);
    }
    super::install::forget_shell_discovery();
    finish_job(app, key, &job, res);

    status(app, agent, true)?.ok_or_else(|| "agent_install_unsupported".into())
}

fn ensure_managed_runtime_idle(app: &AppCtx, data_dir: &Path, kind: SessionKind) -> Result<(), String> {
    let Some(target_key) = cache_key(kind) else { return Ok(()) };
    let sessions = {
        let conn = app.db().conn.lock().map_err(|_| "Database unavailable")?;
        crate::db::repo::list_all_sessions(&conn)?
    };
    for session in sessions {
        if cache_key(session.kind) != Some(target_key) {
            continue;
        }
        let alive = app.pty().is_running(&session.id) || app.chat().is_alive(&session.id);
        if !alive {
            continue;
        }
        let resolved = super::executable::for_session(app, &session);
        if is_managed_path(data_dir, &resolved) {
            return Err(format!("agent_runtime_in_use:{}", super::launch_options::label(session.kind)));
        }
    }
    Ok(())
}

fn finish_job(app: &AppCtx, _key: &str, job: &Arc<ActiveJob>, outcome: Result<(), JobFailure>) {
    let committed = job.committed.load(Ordering::Acquire);
    job.running.store(false, Ordering::Release);
    job.update(app, |op| match outcome {
        Ok(()) => {
            op.phase = "succeeded";
            op.error = None;
        }
        Err(_) if committed => {
            op.phase = "succeeded";
            op.error = None;
        }
        Err(JobFailure::Cancelled) => {
            op.phase = "cancelled";
            op.error = None;
        }
        Err(err) => {
            op.phase = "failed";
            op.error = Some(err.error_string());
        }
    });
}

fn run_managed_install(
    app: &AppCtx,
    data_dir: &Path,
    kind: SessionKind,
    job: &Arc<ActiveJob>,
) -> Result<String, JobFailure> {
    if job.is_cancelled() {
        return Err(JobFailure::Cancelled);
    }
    let pin = fetch_release_pin(kind, job)?;
    run_managed_install_with_pin(app, data_dir, kind, pin, job, false)
}

pub(crate) fn run_managed_install_with_pin(
    app: &AppCtx,
    data_dir: &Path,
    kind: SessionKind,
    pin: ReleasePin,
    job: &Arc<ActiveJob>,
    automatic: bool,
) -> Result<String, JobFailure> {
    let root = agent_runtime_root(data_dir, kind).ok_or(JobFailure::Code("agent_install_unsupported"))?;
    let previous = installed_release_in(&root).map(|r| r.version);
    if job.is_cancelled() {
        return Err(JobFailure::Cancelled);
    }

    let final_dir = root.join(&pin.version);
    if let Some(existing_exe) = verify_receipt_folder(&final_dir, &pin.version) {
        if !automatic {
            job.update(app, |op| op.phase = "verifying");
        }
        if validate_staged_executable(kind, &existing_exe).is_ok() {
            job.committed.store(true, Ordering::Release);
            invalidate_cache_for(data_dir, kind);
            super::install::forget_shell_discovery();
            return Ok(pin.version);
        }
    }

    let margin = if automatic {
        AUTOMATIC_FREE_SPACE_MARGIN_BYTES
    } else {
        MANUAL_FREE_SPACE_MARGIN_BYTES
    };
    let initial_expected = pin.expected_bytes.unwrap_or(32 * 1024 * 1024);
    assert_free_space(data_dir, initial_expected, pin.format, margin)?;

    if !automatic {
        job.update(app, |op| {
            op.phase = "downloading";
            op.downloaded_bytes = 0;
            op.total_bytes = pin.expected_bytes;
        });
    }

    std::fs::create_dir_all(&root).map_err(|_| JobFailure::Code("agent_install_io"))?;
    let staging = root.join(format!(".staging-{}", uuid::Uuid::new_v4().simple()));
    let release_dir = staging.join("release");
    std::fs::create_dir_all(&release_dir).map_err(|_| JobFailure::Code("agent_install_io"))?;

    let result = (|| -> Result<String, JobFailure> {
        let archive_path = staging.join("payload.bin");
        download_and_verify_with_retry(app, data_dir, &pin, &archive_path, job, margin, automatic)?;
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }

        if !automatic {
            job.update(app, |op| op.phase = "extracting");
        }
        unpack_payload(&pin, &archive_path, &release_dir)?;
        let _ = std::fs::remove_file(&archive_path);
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }

        apply_prepare_step(pin.prepare, &release_dir)?;
        let rel_exe = normalize_rel_member(&pin.executable).ok_or(JobFailure::Code("agent_install_corrupt"))?;
        hoist_single_subdir_if_needed(&release_dir, &rel_exe)?;
        ensure_executables_runnable(&release_dir, &rel_exe)?;

        let exe_path = rel_exe.split('/').fold(release_dir.clone(), |acc, p| acc.join(p));
        let exe_meta = std::fs::metadata(&exe_path).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
        if !exe_meta.is_file() || exe_meta.len() == 0 {
            return Err(JobFailure::Code("agent_install_corrupt"));
        }

        if !automatic {
            job.update(app, |op| op.phase = "verifying");
        }
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        validate_staged_executable(kind, &exe_path)?;

        let receipt = ReleaseReceipt {
            version: pin.version.clone(),
            digest: pin.digest.as_str().to_string(),
            platform: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            executable: rel_exe,
            bytes: exe_meta.len(),
        };
        let receipt_json = serde_json::to_vec(&receipt).map_err(|_| JobFailure::Code("agent_install_io"))?;
        std::fs::write(release_dir.join(RECEIPT_FILE), receipt_json)
            .map_err(|_| JobFailure::Code("agent_install_io"))?;

        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }

        if final_dir.exists() {
            let replaced = staging.join("replaced");
            std::fs::rename(&final_dir, &replaced).map_err(|_| JobFailure::Code("agent_install_io"))?;
        }
        std::fs::rename(&release_dir, &final_dir).map_err(|_| JobFailure::Code("agent_install_io"))?;
        job.committed.store(true, Ordering::Release);

        let final_exe_path = receipt
            .executable
            .split('/')
            .fold(final_dir.clone(), |acc, p| acc.join(p));
        let final_exe = final_exe_path.to_string_lossy().into_owned();
        if let Some(key) = cache_key(kind) {
            installed_index().write().unwrap().insert(
                (data_dir.to_path_buf(), key),
                Some(InstalledManagedRelease {
                    version: pin.version.clone(),
                    executable: final_exe_path,
                }),
            );
        }
        super::version::forget(&final_exe);
        super::health::forget(&final_exe);
        super::install::forget_shell_discovery();

        // Silent background updates preserve the previous version directory so live sessions
        // executing it continue uninterrupted; next startup reclamation sweeps older folders.
        if !automatic {
            reclaim_stale_releases(&root, &pin.version, previous.as_deref());
        }
        Ok(pin.version)
    })();

    let _ = std::fs::remove_dir_all(&staging);
    result
}

fn reclaim_stale_releases(root: &Path, current: &str, previous: Option<&str>) {
    let Ok(entries) = std::fs::read_dir(root) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name_str) = name.to_str() else { continue };
        if name_str.starts_with('.') {
            continue;
        }
        if name_str == current || previous == Some(name_str) {
            continue;
        }
        let _ = std::fs::remove_dir_all(entry.path());
    }
}

fn download_and_verify_with_retry(
    app: &AppCtx,
    data_dir: &Path,
    pin: &ReleasePin,
    dest: &Path,
    job: &Arc<ActiveJob>,
    margin_bytes: u64,
    automatic: bool,
) -> Result<(), JobFailure> {
    let mut attempt = 0usize;
    loop {
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        match download_and_verify_once(app, data_dir, pin, dest, job, margin_bytes, automatic) {
            Ok(()) => return Ok(()),
            Err(err) if is_retryable_failure(&err) && attempt < RETRY_DELAYS_MS.len() => {
                let _ = std::fs::remove_file(dest);
                if !sleep_cancellable(Duration::from_millis(RETRY_DELAYS_MS[attempt]), job) {
                    return Err(JobFailure::Cancelled);
                }
                attempt += 1;
            }
            Err(err) => return Err(err),
        }
    }
}

fn download_and_verify_once(
    app: &AppCtx,
    data_dir: &Path,
    pin: &ReleasePin,
    dest: &Path,
    job: &Arc<ActiveJob>,
    margin_bytes: u64,
    automatic: bool,
) -> Result<(), JobFailure> {
    if !automatic {
        job.update(app, |op| {
            op.phase = "downloading";
            op.downloaded_bytes = 0;
            op.total_bytes = pin.expected_bytes;
        });
    }
    let client = crate::net_proxy::ureq_builder_for(&pin.url)
        .timeout_connect(Duration::from_secs(20))
        .timeout_read(Duration::from_secs(120))
        .build();
    let response = match client.get(&pin.url).set("User-Agent", "VelaTerm").call() {
        Ok(resp) => resp,
        Err(ureq::Error::Status(code, _)) if matches!(code, 429 | 502 | 503 | 504) => {
            return Err(JobFailure::TransientNetwork);
        }
        Err(ureq::Error::Transport(_)) => return Err(JobFailure::TransientNetwork),
        Err(_) => return Err(JobFailure::Code("agent_install_network")),
    };

    let content_length = response
        .header("Content-Length")
        .and_then(|v| v.parse::<u64>().ok())
        .filter(|&n| n > 0);
    let total_expected = pin.expected_bytes.or(content_length);
    if let Some(len) = total_expected {
        if len > MAX_ARCHIVE_BYTES {
            return Err(JobFailure::Code("agent_install_corrupt"));
        }
        assert_free_space(data_dir, len, pin.format, margin_bytes)?;
        if !automatic {
            job.update(app, |op| op.total_bytes = Some(len));
        }
    }

    let mut reader = response.into_reader();
    let mut file = std::fs::File::create(dest).map_err(|_| JobFailure::Code("agent_install_io"))?;
    let mut sha256 = Sha256::new();
    let mut sha512 = Sha512::new();
    let use_sha512 = matches!(pin.digest, ExpectedDigest::Sha512(_));

    let mut buf = [0u8; 32 * 1024];
    let mut downloaded = 0u64;
    let mut last_emit = Instant::now();

    loop {
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        let n = reader.read(&mut buf).map_err(|_| JobFailure::TransientNetwork)?;
        if n == 0 {
            break;
        }
        downloaded = downloaded.saturating_add(n as u64);
        if downloaded > MAX_ARCHIVE_BYTES {
            return Err(JobFailure::Code("agent_install_corrupt"));
        }
        if use_sha512 {
            sha512.update(&buf[..n]);
        } else {
            sha256.update(&buf[..n]);
        }
        file.write_all(&buf[..n]).map_err(|_| JobFailure::Code("agent_install_io"))?;
        if !automatic && last_emit.elapsed() >= PROGRESS_EMIT_INTERVAL {
            last_emit = Instant::now();
            job.update(app, |op| op.downloaded_bytes = downloaded);
        }
    }
    file.flush().map_err(|_| JobFailure::Code("agent_install_io"))?;
    if !automatic {
        job.update(app, |op| op.downloaded_bytes = downloaded);
    }

    // Distinguish truncated downloads or captive-portal short replies (retryable network failure)
    // from complete transfers whose digest genuinely failed verification.
    if downloaded == 0 || total_expected.is_some_and(|expected| downloaded < expected) {
        return Err(JobFailure::TransientNetwork);
    }
    if let Some(exact) = pin.expected_bytes {
        if downloaded != exact {
            return Err(JobFailure::Code("agent_install_checksum"));
        }
    }

    let actual = if use_sha512 {
        format!("{:x}", sha512.finalize())
    } else {
        format!("{:x}", sha256.finalize())
    };
    if !actual.eq_ignore_ascii_case(pin.digest.as_str()) {
        return Err(JobFailure::Code("agent_install_checksum"));
    }
    Ok(())
}

pub(crate) fn unpack_archive_format(
    format: ArchiveFormat,
    archive_path: &Path,
    release_dir: &Path,
) -> Result<(), JobFailure> {
    match format {
        ArchiveFormat::SingleFile => Err(JobFailure::Code("agent_install_corrupt")),
        ArchiveFormat::TarGz => {
            let file = std::fs::File::open(archive_path).map_err(|_| JobFailure::Code("agent_install_io"))?;
            let mut archive = tar::Archive::new(flate2::read::GzDecoder::new(file));
            archive.set_preserve_permissions(true);
            archive.unpack(release_dir).map_err(|_| JobFailure::Code("agent_install_corrupt"))
        }
        ArchiveFormat::Zip => extract_zip_safely(archive_path, release_dir),
    }
}

fn unpack_payload(pin: &ReleasePin, archive_path: &Path, release_dir: &Path) -> Result<(), JobFailure> {
    match pin.format {
        ArchiveFormat::SingleFile => {
            let rel = normalize_rel_member(&pin.executable).ok_or(JobFailure::Code("agent_install_corrupt"))?;
            let target = rel.split('/').fold(release_dir.to_path_buf(), |acc, p| acc.join(p));
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent).map_err(|_| JobFailure::Code("agent_install_io"))?;
            }
            std::fs::rename(archive_path, &target)
                .or_else(|_| std::fs::copy(archive_path, &target).map(|_| ()))
                .map_err(|_| JobFailure::Code("agent_install_io"))?;
            Ok(())
        }
        ArchiveFormat::TarGz | ArchiveFormat::Zip => unpack_archive_format(pin.format, archive_path, release_dir),
    }
}

fn extract_zip_safely(archive_path: &Path, release_dir: &Path) -> Result<(), JobFailure> {
    let file = std::fs::File::open(archive_path).map_err(|_| JobFailure::Code("agent_install_io"))?;
    let mut zip = zip::ZipArchive::new(file).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
        let Some(enclosed) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
            return Err(JobFailure::Code("agent_install_corrupt"));
        };
        let out_path = release_dir.join(enclosed);
        if entry.is_dir() {
            std::fs::create_dir_all(&out_path).map_err(|_| JobFailure::Code("agent_install_io"))?;
            continue;
        }
        if let Some(parent) = out_path.parent() {
            std::fs::create_dir_all(parent).map_err(|_| JobFailure::Code("agent_install_io"))?;
        }
        let mut out_file = std::fs::File::create(&out_path).map_err(|_| JobFailure::Code("agent_install_io"))?;
        std::io::copy(&mut entry, &mut out_file).map_err(|_| JobFailure::Code("agent_install_io"))?;
        #[cfg(unix)]
        if let Some(mode) = entry.unix_mode() {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&out_path, std::fs::Permissions::from_mode(mode));
        }
    }
    Ok(())
}

fn apply_prepare_step(step: PrepareStep, release_dir: &Path) -> Result<(), JobFailure> {
    match step {
        PrepareStep::None => Ok(()),
        PrepareStep::RenameAntigravity => {
            #[cfg(not(windows))]
            {
                let agy = release_dir.join("agy");
                if !agy.is_file() {
                    let unpacked = release_dir.join("antigravity");
                    if unpacked.is_file() {
                        std::fs::rename(&unpacked, &agy).map_err(|_| JobFailure::Code("agent_install_io"))?;
                    }
                }
            }
            Ok(())
        }
        PrepareStep::UnpackGrokBrotli => {
            let bin_rel = if cfg!(windows) { "bin/grok.exe" } else { "bin/grok" };
            let compressed = release_dir.join("package").join(format!("{bin_rel}.br"));
            if !compressed.is_file() {
                return Err(JobFailure::Code("agent_install_corrupt"));
            }
            let target = bin_rel.split('/').fold(release_dir.to_path_buf(), |acc, p| acc.join(p));
            if let Some(parent) = target.parent() {
                std::fs::create_dir_all(parent).map_err(|_| JobFailure::Code("agent_install_io"))?;
            }
            let input = std::fs::File::open(&compressed).map_err(|_| JobFailure::Code("agent_install_io"))?;
            let mut decoder = brotli::Decompressor::new(input, 16 * 1024);
            let mut output = std::fs::File::create(&target).map_err(|_| JobFailure::Code("agent_install_io"))?;
            std::io::copy(&mut decoder, &mut output).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
            let _ = std::fs::remove_dir_all(release_dir.join("package"));
            Ok(())
        }
        PrepareStep::OmpManagerJson => {
            std::fs::write(release_dir.join("manager.json"), br#"{"name":"VelaTerm"}"#)
                .map_err(|_| JobFailure::Code("agent_install_io"))
        }
    }
}

/// Some archives wrap their payload inside one top-level release folder. If `rel_exe` is missing at the
/// root yet present inside the sole subdirectory, hoist that directory's contents up.
pub(crate) fn hoist_single_subdir_if_needed(release_dir: &Path, rel_exe: &str) -> Result<(), JobFailure> {
    let expected = rel_exe.split('/').fold(release_dir.to_path_buf(), |acc, p| acc.join(p));
    if expected.is_file() {
        return Ok(());
    }
    let entries: Vec<_> = std::fs::read_dir(release_dir)
        .map_err(|_| JobFailure::Code("agent_install_io"))?
        .flatten()
        .collect();
    if entries.len() != 1 || !entries[0].path().is_dir() {
        return Ok(());
    }
    let nested = entries[0].path();
    let nested_exe = rel_exe.split('/').fold(nested.clone(), |acc, p| acc.join(p));
    if !nested_exe.is_file() {
        return Ok(());
    }
    let hoist_tmp = release_dir.with_file_name("release-hoist");
    std::fs::rename(&nested, &hoist_tmp).map_err(|_| JobFailure::Code("agent_install_io"))?;
    let _ = std::fs::remove_dir_all(release_dir);
    std::fs::rename(&hoist_tmp, release_dir).map_err(|_| JobFailure::Code("agent_install_io"))
}

fn ensure_executables_runnable(release_dir: &Path, rel_exe: &str) -> Result<(), JobFailure> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let exe = rel_exe.split('/').fold(release_dir.to_path_buf(), |acc, p| acc.join(p));
        if exe.is_file() {
            std::fs::set_permissions(&exe, std::fs::Permissions::from_mode(0o755))
                .map_err(|_| JobFailure::Code("agent_install_io"))?;
        }
        for sub in ["bin", "codex-path", "codex-resources", "dist-package"] {
            let dir = release_dir.join(sub);
            let Ok(entries) = std::fs::read_dir(dir) else { continue };
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    let _ = std::fs::set_permissions(&p, std::fs::Permissions::from_mode(0o755));
                }
            }
        }
    }
    #[cfg(not(unix))]
    {
        let _ = (release_dir, rel_exe);
    }
    Ok(())
}

fn validate_staged_executable(kind: SessionKind, exe_path: &Path) -> Result<(), JobFailure> {
    let mut cmd = crate::host::command(exe_path);
    let bin_str = exe_path.to_string_lossy();
    super::executable::prepare_command(&mut cmd, &bin_str);
    cmd.arg("--version")
        .env("NO_COLOR", "1")
        .env("AGY_CLI_DISABLE_AUTO_UPDATE", "true")
        .env("KIMI_CODE_NO_AUTO_UPDATE", "1")
        .env("DISABLE_AUTOUPDATER", "1")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut child = cmd.spawn().map_err(|_| JobFailure::Code("agent_install_broken"))?;
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => return Ok(()),
            Ok(Some(_)) if super::health::version_exits_cleanly(kind) => {
                return Err(JobFailure::Code("agent_install_broken"));
            }
            Ok(Some(_)) => return Ok(()),
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(30)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Ok(());
            }
        }
    }
}

fn prepend_dir_to_command_path(command: &mut std::process::Command, dir: &Path) {
    let existing = command
        .get_envs()
        .find(|(key, _)| {
            if cfg!(windows) {
                key.to_string_lossy().eq_ignore_ascii_case("PATH")
            } else {
                *key == "PATH"
            }
        })
        .and_then(|(_, val)| val.map(|v| v.to_os_string()))
        .or_else(|| crate::appimage::clean_var("PATH").map(Into::into))
        .unwrap_or_default();
    let mut paths: Vec<PathBuf> = std::env::split_paths(&existing).collect();
    paths.retain(|p| p != dir);
    paths.insert(0, dir.to_path_buf());
    if let Ok(joined) = std::env::join_paths(paths) {
        command.env("PATH", joined);
    }
}

fn ensure_node_for_install(
    app: &AppCtx,
    data_dir: &Path,
    job: &Arc<ActiveJob>,
) -> Result<Option<PathBuf>, JobFailure> {
    if node_and_npm_available() {
        return Ok(None);
    }
    if !super::node_runtime::supports_managed_node_on_host() {
        return Err(JobFailure::Code("agent_install_node_missing"));
    }
    let rt = super::node_runtime::ensure_installed(app, data_dir, job)?;
    Ok(Some(rt.bin_dir))
}

fn run_isolated_npm_install(
    app: &AppCtx,
    data_dir: &Path,
    kind: SessionKind,
    spec: NpmPackageSpec,
    job: &Arc<ActiveJob>,
) -> Result<String, JobFailure> {
    if job.is_cancelled() {
        return Err(JobFailure::Cancelled);
    }
    assert_free_space(data_dir, 64 * 1024 * 1024, ArchiveFormat::TarGz, MANUAL_FREE_SPACE_MARGIN_BYTES)?;

    let managed_node_dir = ensure_node_for_install(app, data_dir, job)?;
    if job.is_cancelled() {
        return Err(JobFailure::Cancelled);
    }

    let npm_root = npm_packages_root(data_dir);
    let final_dir = npm_root.join(kind.as_str());
    std::fs::create_dir_all(&npm_root).map_err(|_| JobFailure::Code("agent_install_io"))?;
    let staging = npm_root.join(format!(".staging-{}", uuid::Uuid::new_v4().simple()));
    let release_dir = staging.join("release");
    std::fs::create_dir_all(&release_dir).map_err(|_| JobFailure::Code("agent_install_io"))?;

    let outcome = (|| -> Result<String, JobFailure> {
        // Seed a private package.json so npm never walks up parent directories looking for a workspace root.
        std::fs::write(release_dir.join("package.json"), br#"{"private":true}"#)
            .map_err(|_| JobFailure::Code("agent_install_io"))?;

        job.update(app, |op| {
            op.phase = "downloading";
            op.downloaded_bytes = 0;
            op.total_bytes = None;
        });

        let npm_program = managed_node_dir
            .as_ref()
            .map(|dir| dir.join(if cfg!(windows) { "npm.cmd" } else { "npm" }))
            .unwrap_or_else(|| PathBuf::from(if cfg!(windows) { "npm.cmd" } else { "npm" }));

        let mut cmd = crate::host::command(&npm_program);
        cmd.arg("install")
            .arg("--prefix")
            .arg(&release_dir)
            .arg("--no-fund")
            .arg("--no-audit");
        for extra in spec.extra_args {
            cmd.arg(extra);
        }
        cmd.arg(spec.package);
        #[cfg(unix)]
        {
            use std::os::unix::process::CommandExt;
            cmd.process_group(0);
        }
        cmd.current_dir(&release_dir);
        crate::login_env::refresh_command(&mut cmd);
        super::executable::append_common_cli_dirs_to_command(&mut cmd);
        if let Some(ref node_dir) = managed_node_dir {
            prepend_dir_to_command_path(&mut cmd, node_dir);
        }
        cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());

        let mut child = cmd.spawn().map_err(|_| JobFailure::Code("agent_install_failed"))?;
        job.child_pid.store(child.id(), Ordering::Release);

        let readers: Vec<_> = [
            child.stdout.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
            child.stderr.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
        ]
        .into_iter()
        .flatten()
        .map(|mut stream| {
            let job_ref = job.clone();
            std::thread::spawn(move || {
                let mut buf = [0u8; 4096];
                while let Ok(n) = stream.read(&mut buf) {
                    if n == 0 {
                        break;
                    }
                    job_ref.append_log(&buf[..n]);
                }
            })
        })
        .collect();

        let deadline = Instant::now() + RECIPE_TIMEOUT;
        let exit = loop {
            if job.is_cancelled() {
                kill_process_tree(child.id());
                let _ = child.kill();
                let _ = child.wait();
                job.child_pid.store(0, Ordering::Release);
                return Err(JobFailure::Cancelled);
            }
            match child.try_wait() {
                Ok(Some(status)) => break Some(status.success()),
                Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(120)),
                _ => {
                    kill_process_tree(child.id());
                    let _ = child.kill();
                    let _ = child.wait();
                    break None;
                }
            }
        };
        job.child_pid.store(0, Ordering::Release);
        let drain_until = Instant::now() + Duration::from_secs(1);
        for reader in readers {
            while !reader.is_finished() && Instant::now() < drain_until {
                std::thread::sleep(Duration::from_millis(20));
            }
        }
        if exit != Some(true) {
            return Err(JobFailure::Code("agent_install_failed"));
        }

        let rel_exe = if cfg!(windows) {
            format!("node_modules/.bin/{}.cmd", spec.bin)
        } else {
            format!("node_modules/.bin/{}", spec.bin)
        };
        let exe_path = rel_exe.split('/').fold(release_dir.clone(), |acc, p| acc.join(p));
        let exe_meta = std::fs::metadata(&exe_path).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
        if !exe_meta.is_file() || exe_meta.len() == 0 {
            return Err(JobFailure::Code("agent_install_corrupt"));
        }

        job.update(app, |op| op.phase = "verifying");
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        validate_staged_executable_with_node(kind, &exe_path, managed_node_dir.as_deref())?;

        let installed_ver = read_npm_package_version(&release_dir, spec.package)
            .unwrap_or_else(|| "installed".to_string());
        let receipt = ReleaseReceipt {
            version: installed_ver.clone(),
            digest: "npm-isolated".to_string(),
            platform: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            executable: rel_exe.clone(),
            bytes: exe_meta.len(),
        };
        let receipt_json = serde_json::to_vec(&receipt).map_err(|_| JobFailure::Code("agent_install_io"))?;
        std::fs::write(release_dir.join(RECEIPT_FILE), receipt_json)
            .map_err(|_| JobFailure::Code("agent_install_io"))?;

        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        if final_dir.exists() {
            let replaced = staging.join("replaced");
            std::fs::rename(&final_dir, &replaced).map_err(|_| JobFailure::Code("agent_install_io"))?;
        }
        std::fs::rename(&release_dir, &final_dir).map_err(|_| JobFailure::Code("agent_install_io"))?;
        job.committed.store(true, Ordering::Release);

        let final_exe_path = rel_exe.split('/').fold(final_dir.clone(), |acc, p| acc.join(p));
        let final_exe = final_exe_path.to_string_lossy().into_owned();
        if let Some(key) = cache_key(kind) {
            installed_index().write().unwrap().insert(
                (data_dir.to_path_buf(), key),
                Some(InstalledManagedRelease {
                    version: installed_ver.clone(),
                    executable: final_exe_path,
                }),
            );
        }
        super::version::forget(&final_exe);
        super::health::forget(&final_exe);
        super::install::forget_shell_discovery();
        Ok(installed_ver)
    })();

    let _ = std::fs::remove_dir_all(&staging);
    outcome
}

fn read_npm_package_version(release_dir: &Path, package: &str) -> Option<String> {
    let pkg_json = package
        .split('/')
        .fold(release_dir.join("node_modules"), |acc, seg| acc.join(seg))
        .join("package.json");
    let raw = std::fs::read_to_string(pkg_json).ok()?;
    let val: Value = serde_json::from_str(&raw).ok()?;
    val.get("version").and_then(Value::as_str).map(str::to_string)
}

fn validate_staged_executable_with_node(
    kind: SessionKind,
    exe_path: &Path,
    node_bin_dir: Option<&Path>,
) -> Result<(), JobFailure> {
    let mut cmd = crate::host::command(exe_path);
    let bin_str = exe_path.to_string_lossy();
    super::executable::prepare_command(&mut cmd, &bin_str);
    if let Some(dir) = node_bin_dir {
        prepend_dir_to_command_path(&mut cmd, dir);
    }
    cmd.arg("--version")
        .env("NO_COLOR", "1")
        .env("AGY_CLI_DISABLE_AUTO_UPDATE", "true")
        .env("KIMI_CODE_NO_AUTO_UPDATE", "1")
        .env("DISABLE_AUTOUPDATER", "1")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut child = cmd.spawn().map_err(|_| JobFailure::Code("agent_install_broken"))?;
    let deadline = Instant::now() + Duration::from_secs(15);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => return Ok(()),
            Ok(Some(_)) if super::health::version_exits_cleanly(kind) => {
                return Err(JobFailure::Code("agent_install_broken"));
            }
            Ok(Some(_)) => return Ok(()),
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(30)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Ok(());
            }
        }
    }
}

fn run_recipe_install(
    app: &AppCtx,
    data_dir: &Path,
    kind: SessionKind,
    command_text: &str,
    needs_node: bool,
    job: &Arc<ActiveJob>,
) -> Result<(), JobFailure> {
    let managed_node_dir = if needs_node {
        ensure_node_for_install(app, data_dir, job)?
    } else {
        None
    };
    let logs = data_dir.join("install-logs");
    let _ = std::fs::create_dir_all(&logs);

    #[cfg(windows)]
    let mut cmd = {
        let mut cmd = crate::host::command("powershell");
        cmd.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", command_text]);
        cmd
    };
    #[cfg(not(windows))]
    let mut cmd = {
        let mut cmd = crate::host::command("/bin/sh");
        cmd.arg("-c").arg(command_text);
        #[cfg(unix)]
        {
            use std::os::unix::process::CommandExt;
            cmd.process_group(0);
        }
        cmd
    };
    if let Some(home) = crate::host::home_dir() {
        cmd.current_dir(home);
    }
    crate::login_env::refresh_command(&mut cmd);
    super::executable::append_common_cli_dirs_to_command(&mut cmd);
    if let Some(ref node_dir) = managed_node_dir {
        prepend_dir_to_command_path(&mut cmd, node_dir);
    }
    cmd.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|_| JobFailure::Code("agent_install_failed"))?;
    job.child_pid.store(child.id(), Ordering::Release);

    let readers: Vec<_> = [
        child.stdout.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
        child.stderr.take().map(|s| Box::new(s) as Box<dyn Read + Send>),
    ]
    .into_iter()
    .flatten()
    .map(|mut stream| {
        let job_ref = job.clone();
        std::thread::spawn(move || {
            let mut buf = [0u8; 4096];
            while let Ok(n) = stream.read(&mut buf) {
                if n == 0 {
                    break;
                }
                job_ref.append_log(&buf[..n]);
            }
        })
    })
    .collect();

    let deadline = Instant::now() + RECIPE_TIMEOUT;
    let exit = loop {
        if job.is_cancelled() {
            kill_process_tree(child.id());
            let _ = child.kill();
            let _ = child.wait();
            job.child_pid.store(0, Ordering::Release);
            return Err(JobFailure::Cancelled);
        }
        match child.try_wait() {
            Ok(Some(status)) => break Some(status.success()),
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(120)),
            _ => {
                kill_process_tree(child.id());
                let _ = child.kill();
                let _ = child.wait();
                break None;
            }
        }
    };
    job.child_pid.store(0, Ordering::Release);
    let drain_until = Instant::now() + Duration::from_secs(1);
    for reader in readers {
        while !reader.is_finished() && Instant::now() < drain_until {
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    if exit != Some(true) {
        return Err(JobFailure::Code("agent_install_failed"));
    }

    job.update(app, |op| op.phase = "verifying");
    super::install::forget_shell_discovery();
    let usable = match super::executable::discover(kind) {
        super::executable::LaunchBinary::Path(path) => {
            super::version::forget(&path);
            super::health::forget(&path);
            super::health::check(kind, &path) != super::health::Health::Broken
        }
        _ => false,
    };
    let chat_usable = kind != SessionKind::Amp
        || matches!(
            super::executable::discover_amp_acp(Some(data_dir)),
            super::executable::LaunchBinary::Path(_)
        );
    if !usable || !chat_usable {
        return Err(JobFailure::Code("agent_install_broken"));
    }
    job.committed.store(true, Ordering::Release);
    Ok(())
}

fn node_and_npm_available() -> bool {
    let mut cmd = crate::host::command(if cfg!(windows) { "cmd" } else { "/bin/sh" });
    crate::login_env::refresh_command(&mut cmd);
    super::executable::append_common_cli_dirs_to_command(&mut cmd);
    if cfg!(windows) {
        cmd.args(["/C", "node --version && npm --version"]);
    } else {
        cmd.args(["-c", "command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1"]);
    }
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

fn kill_process_tree(pid: u32) {
    #[cfg(unix)]
    unsafe {
        libc::kill(-(pid as i32), libc::SIGKILL);
    }
    #[cfg(windows)]
    {
        let _ = crate::host::command("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
}

// ── Upstream release metadata resolution ──

fn http_get_text_once(url: &str) -> Result<String, JobFailure> {
    let response = match crate::net_proxy::ureq_builder_for(url)
        .timeout(Duration::from_secs(25))
        .build()
        .get(url)
        .set("User-Agent", "VelaTerm")
        .call()
    {
        Ok(resp) => resp,
        Err(ureq::Error::Status(code, _)) if matches!(code, 429 | 502 | 503 | 504) => {
            return Err(JobFailure::TransientNetwork);
        }
        Err(ureq::Error::Transport(_)) => return Err(JobFailure::TransientNetwork),
        Err(_) => return Err(JobFailure::Code("agent_install_network")),
    };
    let mut bytes = Vec::new();
    response
        .into_reader()
        .take(MAX_META_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| JobFailure::TransientNetwork)?;
    if bytes.len() as u64 > MAX_META_BYTES {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    String::from_utf8(bytes).map_err(|_| JobFailure::Code("agent_install_corrupt"))
}

fn http_get_text(url: &str, job: &ActiveJob) -> Result<String, JobFailure> {
    let mut attempt = 0usize;
    loop {
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        match http_get_text_once(url) {
            Ok(text) => return Ok(text),
            Err(err) if is_retryable_failure(&err) && attempt < RETRY_DELAYS_MS.len() => {
                if !sleep_cancellable(Duration::from_millis(RETRY_DELAYS_MS[attempt]), job) {
                    return Err(JobFailure::Cancelled);
                }
                attempt += 1;
            }
            Err(err) => return Err(err),
        }
    }
}

fn http_get_json(url: &str, job: &ActiveJob) -> Result<Value, JobFailure> {
    let text = http_get_text(url, job)?;
    serde_json::from_str(&text).map_err(|_| JobFailure::Code("agent_install_corrupt"))
}

fn fetch_release_pin(kind: SessionKind, job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    match kind {
        SessionKind::Claude => fetch_claude_pin(job),
        SessionKind::Codex => fetch_codex_pin(job),
        SessionKind::Antigravity => fetch_antigravity_pin(job),
        SessionKind::Opencode | SessionKind::Deepseek => fetch_acp_registry_pin("opencode", if cfg!(windows) { "opencode.exe" } else { "opencode" }, job),
        SessionKind::Cursor => fetch_acp_registry_pin("cursor", if cfg!(windows) { "dist-package/cursor-agent.cmd" } else { "dist-package/cursor-agent" }, job),
        SessionKind::Copilot => fetch_copilot_pin(job),
        SessionKind::Grok => fetch_grok_pin(job),
        SessionKind::Kimi => fetch_kimi_pin(job),
        SessionKind::Omp => fetch_omp_pin(job),
        _ => Err(JobFailure::Code("agent_install_unsupported")),
    }
}

fn claude_update_channel() -> &'static str {
    let mut paths = Vec::new();
    let config_dir = std::env::var_os("CLAUDE_CONFIG_DIR")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .or_else(|| crate::host::home_dir().map(|h| h.join(".claude")));
    if let Some(dir) = config_dir {
        paths.push(dir.join("settings.json"));
    }
    #[cfg(target_os = "macos")]
    paths.push(PathBuf::from("/Library/Application Support/ClaudeCode/managed-settings.json"));
    #[cfg(target_os = "linux")]
    paths.push(PathBuf::from("/etc/claude-code/managed-settings.json"));
    #[cfg(target_os = "windows")]
    {
        let pf = std::env::var_os("ProgramFiles")
            .map(PathBuf::from)
            .unwrap_or_else(|| PathBuf::from(r"C:\Program Files"));
        paths.push(pf.join("ClaudeCode").join("managed-settings.json"));
    }
    let mut chosen = "latest";
    for path in paths {
        let Ok(raw) = std::fs::read_to_string(path) else { continue };
        let Ok(val) = serde_json::from_str::<Value>(&raw) else { continue };
        match val.get("autoUpdatesChannel").and_then(Value::as_str) {
            Some("stable") => chosen = "stable",
            Some("latest") => chosen = "latest",
            _ => {}
        }
    }
    chosen
}

fn fetch_claude_pin(job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    let arch = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let target = match std::env::consts::OS {
        "macos" => format!("darwin-{arch}"),
        "windows" => format!("win32-{arch}"),
        "linux" => format!("linux-{arch}{}", if is_musl_host() { "-musl" } else { "" }),
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let base = "https://downloads.claude.ai/claude-code-releases";
    let version = http_get_text(&format!("{base}/{}", claude_update_channel()), job)?.trim().to_string();
    if semver::Version::parse(&version).is_err() {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let manifest = http_get_json(&format!("{base}/{version}/manifest.json"), job)?;
    parse_claude_manifest(&manifest, &version, &target, base)
}

fn parse_claude_manifest(manifest: &Value, version: &str, target: &str, base: &str) -> Result<ReleasePin, JobFailure> {
    if manifest.get("version").and_then(Value::as_str) != Some(version) {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let build = manifest
        .get("platforms")
        .and_then(|p| p.get(target))
        .ok_or(JobFailure::Code("agent_install_unsupported"))?;
    let binary = build.get("binary").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if binary != "claude" && binary != "claude.exe" {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let checksum = valid_hex(build.get("checksum").and_then(Value::as_str), 64)
        .ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let size = build.get("size").and_then(Value::as_u64).filter(|&s| s > 0);
    Ok(ReleasePin {
        version: version.to_string(),
        url: format!("{base}/{version}/{target}/{binary}"),
        digest: ExpectedDigest::Sha256(checksum),
        expected_bytes: size,
        format: ArchiveFormat::SingleFile,
        executable: binary.to_string(),
        prepare: PrepareStep::None,
    })
}

fn fetch_codex_pin(job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    let cpu = match std::env::consts::ARCH {
        "aarch64" => "aarch64",
        "x86_64" => "x86_64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let os = match std::env::consts::OS {
        "macos" => "apple-darwin",
        "linux" => "unknown-linux-musl",
        "windows" => "pc-windows-msvc",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let asset = format!("codex-package-{cpu}-{os}.tar.gz");
    let gh = fetch_github_release_asset("openai/codex", "rust-v", &asset, "codex-package_SHA256SUMS", job)?;
    Ok(ReleasePin {
        version: gh.version,
        url: gh.url,
        digest: ExpectedDigest::Sha256(gh.sha256),
        expected_bytes: gh.bytes,
        format: ArchiveFormat::TarGz,
        executable: if cfg!(windows) { "bin/codex.exe".into() } else { "bin/codex".into() },
        prepare: PrepareStep::None,
    })
}

fn fetch_antigravity_pin(job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    let cpu = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "amd64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let target = match std::env::consts::OS {
        "macos" => format!("darwin_{cpu}"),
        "windows" => format!("windows_{cpu}"),
        "linux" => format!("linux_{cpu}{}", if is_musl_host() { "_musl" } else { "" }),
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let url = format!("https://antigravity-cli-auto-updater-974169037036.us-central1.run.app/manifests/{target}.json");
    let manifest = http_get_json(&url, job)?;
    parse_antigravity_manifest(&manifest, cfg!(windows))
}

fn parse_antigravity_manifest(manifest: &Value, windows: bool) -> Result<ReleasePin, JobFailure> {
    let version = manifest.get("version").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if semver::Version::parse(version).is_err() {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let dl_url = manifest.get("url").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if !dl_url.starts_with("https://storage.googleapis.com/antigravity-public/antigravity-cli/") {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let sha512 = valid_hex(manifest.get("sha512").and_then(Value::as_str), 128)
        .ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let path = url::Url::parse(dl_url).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
    let format = if windows && path.path().ends_with(".exe") {
        ArchiveFormat::SingleFile
    } else if !windows && path.path().ends_with(".tar.gz") {
        ArchiveFormat::TarGz
    } else {
        return Err(JobFailure::Code("agent_install_corrupt"));
    };
    Ok(ReleasePin {
        version: version.to_string(),
        url: dl_url.to_string(),
        digest: ExpectedDigest::Sha512(sha512),
        expected_bytes: None,
        format,
        executable: if windows { "agy.exe".into() } else { "agy".into() },
        prepare: if windows { PrepareStep::None } else { PrepareStep::RenameAntigravity },
    })
}

fn fetch_acp_registry_pin(registry_id: &str, expected_exe: &str, job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    let cpu = match std::env::consts::ARCH {
        "aarch64" => "aarch64",
        "x86_64" => "x86_64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        "linux" => "linux",
        "windows" => "windows",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let target = format!("{os}-{cpu}{}", if os == "linux" && is_musl_host() { "-musl" } else { "" });
    let doc = http_get_json("https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json", job)?;
    let agents = doc.get("agents").and_then(Value::as_array).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let listing = agents
        .iter()
        .find(|item| item.get("id").and_then(Value::as_str) == Some(registry_id))
        .ok_or(JobFailure::Code("agent_install_unsupported"))?;
    let version = listing.get("version").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if version.is_empty() || version.starts_with('.') || version.contains(['/', '\\', ':']) {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let bin_entry = listing
        .get("distribution")
        .and_then(|d| d.get("binary"))
        .and_then(|b| b.get(&target))
        .ok_or(JobFailure::Code("agent_install_unsupported"))?;
    let archive_url = bin_entry.get("archive").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let cmd = bin_entry
        .get("cmd")
        .and_then(Value::as_str)
        .and_then(normalize_rel_member)
        .unwrap_or_else(|| expected_exe.to_string());
    let parsed_url = url::Url::parse(archive_url).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
    let format = if parsed_url.path().ends_with(".tar.gz") {
        ArchiveFormat::TarGz
    } else if parsed_url.path().ends_with(".zip") {
        ArchiveFormat::Zip
    } else {
        return Err(JobFailure::Code("agent_install_corrupt"));
    };
    let sha256 = match valid_hex(bin_entry.get("sha256").and_then(Value::as_str), 64) {
        Some(inline) => inline,
        None => {
            let sidecar = http_get_text(&format!("{archive_url}.sha256"), job)?;
            valid_hex(sidecar.split_whitespace().next(), 64).ok_or(JobFailure::Code("agent_install_checksum"))?
        }
    };
    Ok(ReleasePin {
        version: version.to_string(),
        url: archive_url.to_string(),
        digest: ExpectedDigest::Sha256(sha256),
        expected_bytes: None,
        format,
        executable: cmd,
        prepare: PrepareStep::None,
    })
}

fn fetch_copilot_pin(job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    let arch = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        "windows" => "win32",
        "linux" if is_musl_host() => "linuxmusl",
        "linux" => "linux",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let (ext, format) = if cfg!(windows) {
        ("zip", ArchiveFormat::Zip)
    } else {
        ("tar.gz", ArchiveFormat::TarGz)
    };
    let asset = format!("copilot-{os}-{arch}.{ext}");
    let gh = fetch_github_release_asset("github/copilot-cli", "v", &asset, "SHA256SUMS.txt", job)?;
    Ok(ReleasePin {
        version: gh.version,
        url: gh.url,
        digest: ExpectedDigest::Sha256(gh.sha256),
        expected_bytes: gh.bytes,
        format,
        executable: if cfg!(windows) { "copilot.exe".into() } else { "copilot".into() },
        prepare: PrepareStep::None,
    })
}

fn fetch_grok_pin(job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    let arch = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        "linux" => "linux",
        "windows" => "win32",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let latest = http_get_json("https://registry.npmjs.org/@xai-official/grok/latest", job)?;
    let version = latest.get("version").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if semver::Version::parse(version).is_err() {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let pkg = format!("@xai-official/grok-{os}-{arch}");
    let meta = http_get_json(&format!("https://registry.npmjs.org/{pkg}/{version}"), job)?;
    parse_grok_package(&meta, version, cfg!(windows))
}

fn parse_grok_package(meta: &Value, expected_version: &str, windows: bool) -> Result<ReleasePin, JobFailure> {
    if meta.get("version").and_then(Value::as_str) != Some(expected_version) {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let dist = meta.get("dist").ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let tarball = dist.get("tarball").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if !tarball.starts_with("https://registry.npmjs.org/") {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let sha512 = decode_npm_sha512(dist.get("integrity").and_then(Value::as_str))
        .ok_or(JobFailure::Code("agent_install_corrupt"))?;
    Ok(ReleasePin {
        version: expected_version.to_string(),
        url: tarball.to_string(),
        digest: ExpectedDigest::Sha512(sha512),
        expected_bytes: None,
        format: ArchiveFormat::TarGz,
        executable: if windows { "bin/grok.exe".into() } else { "bin/grok".into() },
        prepare: PrepareStep::UnpackGrokBrotli,
    })
}

fn fetch_kimi_pin(job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    if std::env::consts::OS == "linux" && is_musl_host() {
        return Err(JobFailure::Code("agent_install_unsupported"));
    }
    let arch = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        "linux" => "linux",
        "windows" => "win32",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let target = format!("{os}-{arch}");
    let base = "https://code.kimi.com/kimi-code";
    let version = http_get_text(&format!("{base}/latest"), job)?.trim().to_string();
    if semver::Version::parse(&version).is_err() {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let manifest = http_get_json(&format!("{base}/binaries/{version}/manifest.json"), job)?;
    if manifest.get("version").and_then(Value::as_str) != Some(version.as_str()) {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let build = manifest
        .get("platforms")
        .and_then(|p| p.get(&target))
        .ok_or(JobFailure::Code("agent_install_unsupported"))?;
    let filename = build.get("filename").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if filename.is_empty() || !filename.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_')) {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let checksum = valid_hex(build.get("checksum").and_then(Value::as_str), 64)
        .ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let format = if filename.ends_with(".tar.gz") {
        ArchiveFormat::TarGz
    } else if filename.ends_with(".zip") {
        ArchiveFormat::Zip
    } else {
        ArchiveFormat::SingleFile
    };
    Ok(ReleasePin {
        version: version.clone(),
        url: format!("{base}/binaries/{version}/{filename}"),
        digest: ExpectedDigest::Sha256(checksum),
        expected_bytes: None,
        format,
        executable: if cfg!(windows) { "kimi.exe".into() } else { "kimi".into() },
        prepare: PrepareStep::None,
    })
}

fn fetch_omp_pin(job: &ActiveJob) -> Result<ReleasePin, JobFailure> {
    let arch = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        "windows" => "windows",
        "linux" if is_musl_host() => "linux-musl",
        "linux" => "linux",
        _ => return Err(JobFailure::Code("agent_install_unsupported")),
    };
    let asset = format!("omp-{os}-{arch}{}", if cfg!(windows) { ".exe" } else { "" });
    let gh = fetch_github_release_asset("can1357/oh-my-pi", "v", &asset, "SHA256SUMS.txt", job)?;
    Ok(ReleasePin {
        version: gh.version,
        url: gh.url,
        digest: ExpectedDigest::Sha256(gh.sha256),
        expected_bytes: gh.bytes,
        format: ArchiveFormat::SingleFile,
        executable: if cfg!(windows) { "bin/omp.exe".into() } else { "bin/omp".into() },
        prepare: PrepareStep::OmpManagerJson,
    })
}

struct GithubAsset {
    version: String,
    url: String,
    sha256: String,
    bytes: Option<u64>,
}

fn fetch_github_release_asset(
    repo: &str,
    tag_prefix: &str,
    asset_name: &str,
    checksums_name: &str,
    job: &ActiveJob,
) -> Result<GithubAsset, JobFailure> {
    let release = http_get_json(&format!("https://api.github.com/repos/{repo}/releases/latest"), job)?;
    let tag = release.get("tag_name").and_then(Value::as_str).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let version = tag.strip_prefix(tag_prefix).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    if semver::Version::parse(version).is_err() {
        return Err(JobFailure::Code("agent_install_corrupt"));
    }
    let assets = release.get("assets").and_then(Value::as_array).ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let asset = assets
        .iter()
        .find(|a| a.get("name").and_then(Value::as_str) == Some(asset_name))
        .ok_or(JobFailure::Code("agent_install_unsupported"))?;
    let sums_asset = assets
        .iter()
        .find(|a| a.get("name").and_then(Value::as_str) == Some(checksums_name))
        .ok_or(JobFailure::Code("agent_install_checksum"))?;
    let asset_url = asset
        .get("browser_download_url")
        .and_then(Value::as_str)
        .ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let sums_url = sums_asset
        .get("browser_download_url")
        .and_then(Value::as_str)
        .ok_or(JobFailure::Code("agent_install_corrupt"))?;
    let sums_text = http_get_text(sums_url, job)?;
    let listed = parse_sha256_sums(&sums_text, asset_name).ok_or(JobFailure::Code("agent_install_checksum"))?;
    if let Some(gh_digest) = asset.get("digest").and_then(Value::as_str).and_then(|d| d.strip_prefix("sha256:")) {
        if !gh_digest.eq_ignore_ascii_case(&listed) {
            return Err(JobFailure::Code("agent_install_checksum"));
        }
    }
    Ok(GithubAsset {
        version: version.to_string(),
        url: asset_url.to_string(),
        sha256: listed,
        bytes: asset.get("size").and_then(Value::as_u64).filter(|&b| b > 0),
    })
}

fn parse_sha256_sums(sums_text: &str, asset_name: &str) -> Option<String> {
    for line in sums_text.lines() {
        let mut parts = line.trim().split_whitespace();
        let hash = valid_hex(parts.next(), 64)?;
        let Some(file) = parts.next() else { continue };
        let file = file.trim_start_matches('*').rsplit('/').next().unwrap_or(file);
        if file == asset_name {
            return Some(hash);
        }
    }
    None
}

fn decode_npm_sha512(integrity: Option<&str>) -> Option<String> {
    let b64 = integrity?.strip_prefix("sha512-")?;
    let raw = base64::engine::general_purpose::STANDARD.decode(b64.trim()).ok()?;
    if raw.len() != 64 {
        return None;
    }
    let mut hex = String::with_capacity(128);
    for byte in raw {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{byte:02x}");
    }
    Some(hex)
}

fn valid_hex(raw: Option<&str>, expected_len: usize) -> Option<String> {
    let s = raw?.trim();
    if s.len() != expected_len || !s.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    Some(s.to_ascii_lowercase())
}

#[cfg(test)]
pub(crate) fn write_test_release(data_dir: &Path, kind: SessionKind, version: &str) -> PathBuf {
    let runtime = runtime_id(kind).expect("test agent must support managed runtime");
    let folder = runtimes_root(data_dir).join(runtime).join(version);
    std::fs::create_dir_all(&folder).unwrap();
    let exe_name = if cfg!(windows) {
        format!("{}.exe", super::executable::command_name(kind))
    } else {
        super::executable::command_name(kind).to_string()
    };
    let exe = folder.join(&exe_name);
    let content = format!("#!/bin/sh\necho {version}\n");
    std::fs::write(&exe, content.as_bytes()).unwrap();
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(&exe, std::fs::Permissions::from_mode(0o755)).unwrap();
    }
    let receipt = ReleaseReceipt {
        version: version.into(),
        digest: "a".repeat(64),
        platform: std::env::consts::OS.into(),
        arch: std::env::consts::ARCH.into(),
        executable: exe_name,
        bytes: content.len() as u64,
    };
    std::fs::write(folder.join(RECEIPT_FILE), serde_json::to_vec(&receipt).unwrap()).unwrap();
    invalidate_cache_for(data_dir, kind);
    exe
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn first_class_and_chat_agents_support_managed_runtime_ids() {
        for kind in [
            SessionKind::Claude,
            SessionKind::Codex,
            SessionKind::Antigravity,
            SessionKind::Opencode,
            SessionKind::Deepseek,
            SessionKind::Cursor,
            SessionKind::Copilot,
            SessionKind::Grok,
            SessionKind::Kimi,
            SessionKind::Omp,
        ] {
            assert!(runtime_id(kind).is_some(), "{kind:?} should map to a managed runtime");
        }
        assert_eq!(runtime_id(SessionKind::Opencode), runtime_id(SessionKind::Deepseek));
        assert_eq!(runtime_id(SessionKind::Antigravity), Some("agy"));
        assert!(runtime_id(SessionKind::Pi).is_none());
        assert!(runtime_id(SessionKind::Terminal).is_none());
    }

    #[test]
    fn parses_antigravity_claude_grok_and_sha256sums_manifests() {
        let sha512 = "a".repeat(128);
        let agy = parse_antigravity_manifest(
            &json!({
                "version": "1.5.2",
                "url": "https://storage.googleapis.com/antigravity-public/antigravity-cli/1.5.2/darwin_arm64.tar.gz",
                "sha512": sha512,
            }),
            false,
        )
        .unwrap();
        assert_eq!(agy.version, "1.5.2");
        assert_eq!(agy.executable, "agy");
        assert_eq!(agy.format, ArchiveFormat::TarGz);
        assert_eq!(agy.prepare, PrepareStep::RenameAntigravity);

        assert!(parse_antigravity_manifest(
            &json!({
                "version": "1.5.2",
                "url": "https://evil.example.com/antigravity.tar.gz",
                "sha512": "a".repeat(128),
            }),
            false,
        )
        .is_err());

        let sha256 = "b".repeat(64);
        let claude = parse_claude_manifest(
            &json!({
                "version": "2.1.40",
                "platforms": {
                    "darwin-arm64": { "binary": "claude", "checksum": sha256, "size": 42000 }
                }
            }),
            "2.1.40",
            "darwin-arm64",
            "https://downloads.claude.ai/claude-code-releases",
        )
        .unwrap();
        assert_eq!(claude.expected_bytes, Some(42000));
        assert_eq!(claude.executable, "claude");

        let raw_hash = [0x5au8; 64];
        let b64 = base64::engine::general_purpose::STANDARD.encode(raw_hash);
        let grok = parse_grok_package(
            &json!({
                "version": "1.0.50",
                "dist": {
                    "tarball": "https://registry.npmjs.org/@xai-official/grok-darwin-arm64/-/grok-1.0.50.tgz",
                    "integrity": format!("sha512-{b64}")
                }
            }),
            "1.0.50",
            false,
        )
        .unwrap();
        assert_eq!(grok.prepare, PrepareStep::UnpackGrokBrotli);
        assert_eq!(grok.digest, ExpectedDigest::Sha512("5a".repeat(64)));

        let sums = format!(
            "{}  codex-package-x86_64-apple-darwin.tar.gz\n{} *codex-package-aarch64-apple-darwin.tar.gz\n",
            "1".repeat(64),
            "2".repeat(64)
        );
        assert_eq!(
            parse_sha256_sums(&sums, "codex-package-aarch64-apple-darwin.tar.gz"),
            Some("2".repeat(64))
        );
    }

    #[test]
    fn rejects_traversal_in_release_members() {
        assert_eq!(normalize_rel_member("./dist-package/cursor-agent").as_deref(), Some("dist-package/cursor-agent"));
        assert!(normalize_rel_member("../outside").is_none());
        assert!(normalize_rel_member("/abs/path").is_none());
        assert!(normalize_rel_member("C:\\win\\bin.exe").is_none());
    }

    #[test]
    fn receipt_resolution_picks_newest_intact_release_and_skips_damaged_ones() {
        let dir = std::env::temp_dir().join(format!("vlx-managed-rt-{}", uuid::Uuid::new_v4()));
        let root = dir.join("agent-runtimes").join("agy");
        let write_release = |ver: &str, content: &[u8], record_bytes: u64| {
            let folder = root.join(ver);
            std::fs::create_dir_all(&folder).unwrap();
            let exe_name = if cfg!(windows) { "agy.exe" } else { "agy" };
            let exe = folder.join(exe_name);
            std::fs::write(&exe, content).unwrap();
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&exe, std::fs::Permissions::from_mode(0o755)).unwrap();
            }
            let receipt = ReleaseReceipt {
                version: ver.into(),
                digest: "f".repeat(128),
                platform: std::env::consts::OS.into(),
                arch: std::env::consts::ARCH.into(),
                executable: exe_name.into(),
                bytes: record_bytes,
            };
            std::fs::write(folder.join(RECEIPT_FILE), serde_json::to_vec(&receipt).unwrap()).unwrap();
        };

        write_release("1.4.0", b"#!/bin/sh\necho 1.4.0\n", 21);
        write_release("1.5.1", b"#!/bin/sh\necho 1.5.1\n", 21);
        // Truncated copy of 1.6.0 whose actual size differs from its receipt must be ignored.
        write_release("1.6.0", b"truncated", 999);

        let found = installed_release(&dir, SessionKind::Antigravity).unwrap();
        assert_eq!(found.version, "1.5.1");
        assert!(is_managed_path(&dir, &found.executable.to_string_lossy()));

        reclaim_stale_releases(&root, "1.5.1", None);
        assert!(root.join("1.5.1").exists());
        assert!(!root.join("1.4.0").exists());
        assert!(!root.join("1.6.0").exists());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn grok_brotli_and_antigravity_prepare_steps_produce_runnable_binaries() {
        let dir = std::env::temp_dir().join(format!("vlx-managed-prep-{}", uuid::Uuid::new_v4()));
        let grok_dir = dir.join("grok");
        let bin_rel = if cfg!(windows) { "bin/grok.exe" } else { "bin/grok" };
        let br_path = grok_dir.join("package").join(format!("{bin_rel}.br"));
        std::fs::create_dir_all(br_path.parent().unwrap()).unwrap();
        let mut compressed = Vec::new();
        {
            let mut writer = brotli::CompressorWriter::new(&mut compressed, 4096, 5, 22);
            writer.write_all(b"#!/bin/sh\necho grok 1.0.0\n").unwrap();
        }
        std::fs::write(&br_path, compressed).unwrap();
        apply_prepare_step(PrepareStep::UnpackGrokBrotli, &grok_dir).unwrap();
        ensure_executables_runnable(&grok_dir, bin_rel).unwrap();
        let unpacked = std::fs::read_to_string(grok_dir.join(bin_rel)).unwrap();
        assert_eq!(unpacked, "#!/bin/sh\necho grok 1.0.0\n");
        assert!(!grok_dir.join("package").exists());

        #[cfg(not(windows))]
        {
            let agy_dir = dir.join("agy");
            std::fs::create_dir_all(&agy_dir).unwrap();
            std::fs::write(agy_dir.join("antigravity"), b"#!/bin/sh\necho 1.5.0\n").unwrap();
            apply_prepare_step(PrepareStep::RenameAntigravity, &agy_dir).unwrap();
            ensure_executables_runnable(&agy_dir, "agy").unwrap();
            assert!(agy_dir.join("agy").is_file());
            assert!(!agy_dir.join("antigravity").exists());
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn free_space_calculation_enforces_manual_and_automatic_margins() {
        let single = required_free_space(10 * 1024 * 1024, ArchiveFormat::SingleFile, MANUAL_FREE_SPACE_MARGIN_BYTES);
        assert_eq!(single, 10 * 1024 * 1024 + MANUAL_FREE_SPACE_MARGIN_BYTES);

        let archive = required_free_space(10 * 1024 * 1024, ArchiveFormat::TarGz, MANUAL_FREE_SPACE_MARGIN_BYTES);
        assert_eq!(archive, 40 * 1024 * 1024 + MANUAL_FREE_SPACE_MARGIN_BYTES);

        let auto_archive = required_free_space(10 * 1024 * 1024, ArchiveFormat::TarGz, AUTOMATIC_FREE_SPACE_MARGIN_BYTES);
        assert_eq!(auto_archive, 40 * 1024 * 1024 + AUTOMATIC_FREE_SPACE_MARGIN_BYTES);

        // Requesting an impossibly large space must return DiskFull with exact MB calculation.
        let dir = std::env::temp_dir();
        let err = assert_free_space(&dir, u64::MAX / 8, ArchiveFormat::SingleFile, MANUAL_FREE_SPACE_MARGIN_BYTES)
            .unwrap_err();
        match err {
            JobFailure::DiskFull(mb) => {
                assert!(mb > 0);
                assert!(err.error_string().starts_with("agent_install_disk_full:"));
            }
            other => panic!("expected DiskFull, got {other:?}"),
        }
    }

    #[cfg(unix)]
    #[test]
    fn offline_mock_server_covers_antigravity_claude_grok_retry_checksum_cancel_and_auto_update() {
        use flate2::write::GzEncoder;
        use flate2::Compression;
        use std::sync::atomic::AtomicUsize;

        let dir = std::env::temp_dir().join(format!("vlx-managed-e2e-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(Arc::new(crate::host::HeadlessHost::new(dir.clone(), db)));

        // Build Antigravity 1.5.20 .tar.gz with `antigravity` binary (renamed to `agy` by prepare step).
        let build_agy_tgz = |ver: &str| -> (Vec<u8>, String) {
            let mut out = Vec::new();
            {
                let enc = GzEncoder::new(&mut out, Compression::default());
                let mut builder = tar::Builder::new(enc);
                let script = format!("#!/bin/sh\necho {ver}\n");
                let mut hdr = tar::Header::new_gnu();
                hdr.set_size(script.len() as u64);
                hdr.set_mode(0o755);
                hdr.set_cksum();
                builder.append_data(&mut hdr, "antigravity", script.as_bytes()).unwrap();
                builder.into_inner().unwrap().finish().unwrap();
            }
            let sha512 = format!("{:x}", Sha512::digest(&out));
            (out, sha512)
        };
        let (agy_15_bytes, agy_15_sha512) = build_agy_tgz("1.5.20");
        let (agy_16_bytes, agy_16_sha512) = build_agy_tgz("1.6.0");

        // Build Claude 2.1.50 single-file binary.
        let claude_bytes = b"#!/bin/sh\necho '2.1.50 (Claude Code)'\n".to_vec();
        let claude_sha256 = format!("{:x}", Sha256::digest(&claude_bytes));

        // Build Grok 1.0.50 brotli-compressed .tgz (`package/bin/grok.br`).
        let mut grok_tgz = Vec::new();
        {
            let mut br_data = Vec::new();
            {
                let mut w = brotli::CompressorWriter::new(&mut br_data, 4096, 5, 22);
                w.write_all(b"#!/bin/sh\necho 'grok 1.0.50'\n").unwrap();
            }
            let enc = GzEncoder::new(&mut grok_tgz, Compression::default());
            let mut builder = tar::Builder::new(enc);
            let mut hdr = tar::Header::new_gnu();
            hdr.set_size(br_data.len() as u64);
            hdr.set_mode(0o644);
            hdr.set_cksum();
            builder.append_data(&mut hdr, "package/bin/grok.br", &br_data[..]).unwrap();
            builder.into_inner().unwrap().finish().unwrap();
        }
        let grok_sha512 = format!("{:x}", Sha512::digest(&grok_tgz));

        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let addr = server.server_addr().to_ip().unwrap();
        let agy_hits = Arc::new(AtomicUsize::new(0));
        let stop_server = Arc::new(AtomicBool::new(false));
        let hits_clone = agy_hits.clone();
        let stop_clone = stop_server.clone();
        let a15 = agy_15_bytes.clone();
        let a16 = agy_16_bytes.clone();
        let cb = claude_bytes.clone();
        let gb = grok_tgz.clone();

        let server_thread = std::thread::spawn(move || {
            while !stop_clone.load(Ordering::Acquire) {
                let Ok(Some(req)) = server.recv_timeout(Duration::from_millis(50)) else { continue };
                match req.url() {
                    "/agy-1.5.20.tar.gz" => {
                        // First request returns 503 to verify exponential backoff retry recovery.
                        if hits_clone.fetch_add(1, Ordering::AcqRel) == 0 {
                            let _ = req.respond(tiny_http::Response::from_string("busy").with_status_code(503));
                        } else {
                            let _ = req.respond(tiny_http::Response::from_data(a15.clone()));
                        }
                    }
                    "/agy-1.6.0.tar.gz" => {
                        let _ = req.respond(tiny_http::Response::from_data(a16.clone()));
                    }
                    "/agy-tampered.tar.gz" => {
                        let mut bad = a16.clone();
                        bad[0] ^= 0xff;
                        let _ = req.respond(tiny_http::Response::from_data(bad));
                    }
                    "/agy-truncated.tar.gz" => {
                        let _ = req.respond(tiny_http::Response::from_data(a16[..a16.len() / 2].to_vec()));
                    }
                    "/claude-2.1.50" => {
                        let _ = req.respond(tiny_http::Response::from_data(cb.clone()));
                    }
                    "/grok-1.0.50.tgz" => {
                        let _ = req.respond(tiny_http::Response::from_data(gb.clone()));
                    }
                    _ => {
                        let _ = req.respond(tiny_http::Response::from_string("not found").with_status_code(404));
                    }
                }
            }
        });

        // 1. Antigravity SHA-512 .tar.gz with initial HTTP 503 retry recovery.
        let agy_job = ActiveJob::new("agy-1".into(), "install", "downloading");
        let agy_pin = ReleasePin {
            version: "1.5.20".into(),
            url: format!("http://{addr}/agy-1.5.20.tar.gz"),
            digest: ExpectedDigest::Sha512(agy_15_sha512),
            expected_bytes: Some(agy_15_bytes.len() as u64),
            format: ArchiveFormat::TarGz,
            executable: "agy".into(),
            prepare: PrepareStep::RenameAntigravity,
        };
        let installed_ver = run_managed_install_with_pin(&app, &dir, SessionKind::Antigravity, agy_pin, &agy_job, false).unwrap();
        assert_eq!(installed_ver, "1.5.20");
        assert!(agy_hits.load(Ordering::Acquire) >= 2, "must have retried after 503");
        let agy_rel = installed_release(&dir, SessionKind::Antigravity).unwrap();
        assert_eq!(agy_rel.version, "1.5.20");
        assert!(agy_rel.executable.ends_with("agy"));

        // 2. Claude single-file SHA-256.
        let claude_job = ActiveJob::new("claude-1".into(), "install", "downloading");
        let claude_pin = ReleasePin {
            version: "2.1.50".into(),
            url: format!("http://{addr}/claude-2.1.50"),
            digest: ExpectedDigest::Sha256(claude_sha256),
            expected_bytes: Some(claude_bytes.len() as u64),
            format: ArchiveFormat::SingleFile,
            executable: "claude".into(),
            prepare: PrepareStep::None,
        };
        assert_eq!(
            run_managed_install_with_pin(&app, &dir, SessionKind::Claude, claude_pin, &claude_job, false).unwrap(),
            "2.1.50"
        );
        assert_eq!(installed_release(&dir, SessionKind::Claude).unwrap().version, "2.1.50");

        // 3. Grok Brotli .tgz SHA-512.
        let grok_job = ActiveJob::new("grok-1".into(), "install", "downloading");
        let grok_pin = ReleasePin {
            version: "1.0.50".into(),
            url: format!("http://{addr}/grok-1.0.50.tgz"),
            digest: ExpectedDigest::Sha512(grok_sha512),
            expected_bytes: Some(grok_tgz.len() as u64),
            format: ArchiveFormat::TarGz,
            executable: "bin/grok".into(),
            prepare: PrepareStep::UnpackGrokBrotli,
        };
        assert_eq!(
            run_managed_install_with_pin(&app, &dir, SessionKind::Grok, grok_pin, &grok_job, false).unwrap(),
            "1.0.50"
        );
        assert_eq!(installed_release(&dir, SessionKind::Grok).unwrap().version, "1.0.50");

        // 4. Tampered bytes trigger `agent_install_checksum`, clean staging, and preserve 1.5.20.
        let tamper_job = ActiveJob::new("agy-tamper".into(), "install", "downloading");
        let tamper_pin = ReleasePin {
            version: "1.6.0".into(),
            url: format!("http://{addr}/agy-tampered.tar.gz"),
            digest: ExpectedDigest::Sha512(agy_16_sha512.clone()),
            expected_bytes: Some(agy_16_bytes.len() as u64),
            format: ArchiveFormat::TarGz,
            executable: "agy".into(),
            prepare: PrepareStep::RenameAntigravity,
        };
        let tamper_err = run_managed_install_with_pin(&app, &dir, SessionKind::Antigravity, tamper_pin, &tamper_job, false).unwrap_err();
        assert_eq!(tamper_err.error_string(), "agent_install_checksum");
        assert_eq!(installed_release(&dir, SessionKind::Antigravity).unwrap().version, "1.5.20");
        let agy_root = runtimes_root(&dir).join("agy");
        assert!(
            std::fs::read_dir(&agy_root).unwrap().flatten().all(|e| !e.file_name().to_string_lossy().starts_with(".staging-")),
            "staging directory must be cleaned after checksum failure"
        );

        // 5. Truncated stream classifies as `agent_install_network`, NOT checksum mismatch.
        let trunc_job = ActiveJob::new("agy-trunc".into(), "install", "downloading");
        let trunc_pin = ReleasePin {
            version: "1.6.0".into(),
            url: format!("http://{addr}/agy-truncated.tar.gz"),
            digest: ExpectedDigest::Sha512(agy_16_sha512.clone()),
            expected_bytes: Some(agy_16_bytes.len() as u64),
            format: ArchiveFormat::TarGz,
            executable: "agy".into(),
            prepare: PrepareStep::RenameAntigravity,
        };
        let trunc_err = run_managed_install_with_pin(&app, &dir, SessionKind::Antigravity, trunc_pin, &trunc_job, false).unwrap_err();
        assert_eq!(trunc_err.error_string(), "agent_install_network");

        // 6. Cancellation aborts cleanly and leaves no staging directories.
        let cancel_job = ActiveJob::new("agy-cancel".into(), "install", "downloading");
        cancel_job.cancel_for_test();
        let cancel_pin = ReleasePin {
            version: "1.6.0".into(),
            url: format!("http://{addr}/agy-1.6.0.tar.gz"),
            digest: ExpectedDigest::Sha512(agy_16_sha512.clone()),
            expected_bytes: Some(agy_16_bytes.len() as u64),
            format: ArchiveFormat::TarGz,
            executable: "agy".into(),
            prepare: PrepareStep::RenameAntigravity,
        };
        let cancel_err = run_managed_install_with_pin(&app, &dir, SessionKind::Antigravity, cancel_pin, &cancel_job, false).unwrap_err();
        assert_eq!(cancel_err.error_string(), "agent_install_cancelled");

        // 7. Silent background auto-update (`automatic = true`) publishes 1.6.0 while preserving 1.5.20!
        let auto_job = ActiveJob::new("agy-auto".into(), "install", "downloading");
        let auto_pin = ReleasePin {
            version: "1.6.0".into(),
            url: format!("http://{addr}/agy-1.6.0.tar.gz"),
            digest: ExpectedDigest::Sha512(agy_16_sha512),
            expected_bytes: Some(agy_16_bytes.len() as u64),
            format: ArchiveFormat::TarGz,
            executable: "agy".into(),
            prepare: PrepareStep::RenameAntigravity,
        };
        assert_eq!(
            run_managed_install_with_pin(&app, &dir, SessionKind::Antigravity, auto_pin, &auto_job, true).unwrap(),
            "1.6.0"
        );
        assert_eq!(installed_release(&dir, SessionKind::Antigravity).unwrap().version, "1.6.0");
        assert!(agy_root.join("1.5.20").is_dir(), "old release must stay on disk for live sessions");
        assert!(agy_root.join("1.6.0").is_dir());

        // 8. Startup reclamation sweeps orphaned `.staging-*` and older 1.5.20, keeping 1.6.0.
        std::fs::create_dir_all(agy_root.join(".staging-orphan")).unwrap();
        reclaim_directory_now(&dir);
        assert!(!agy_root.join(".staging-orphan").exists());
        assert!(!agy_root.join("1.5.20").exists());
        assert!(agy_root.join("1.6.0").is_dir());

        stop_server.store(true, Ordering::Release);
        server_thread.join().unwrap();
        drop(app);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
