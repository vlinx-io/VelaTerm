//! On-demand pinned Node.js LTS runtime materializer for npm-based agents.
//!
//! When a user installs an npm-packaged agent (such as Pi, Cline, Crush, or Zoo) on a host without a
//! system Node.js installation, VelaTerm automatically downloads a pinned official Node LTS archive
//! into `<data_dir>/agent-runtimes/node/<version>/`, enforces the exact official SHA-256 digest
//! (even when fetched through a user-configured mirror), validates `node --version` inside staging,
//! writes an atomic `.install-complete.json` receipt, and publishes via directory rename.
//!
//! The managed Node installation stays private to VelaTerm's runtime directory and never modifies the
//! user's system `PATH` or global npm prefix.

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::{Duration, Instant};

use crate::host::AppCtx;

use super::managed::{
    self, ActiveJob, ArchiveFormat, JobFailure, MANUAL_FREE_SPACE_MARGIN_BYTES,
};

/// Pinned Node.js LTS release version aligned with Orca's audited official distribution table.
pub const PINNED_NODE_VERSION: &str = "24.22.3";

const OFFICIAL_DIST_BASE: &str = "https://nodejs.org/dist";
const UNOFFICIAL_DIST_BASE: &str = "https://unofficial-builds.nodejs.org/download/release";
const NODE_RECEIPT_FILE: &str = ".install-complete.json";
const MAX_NODE_ARCHIVE_BYTES: u64 = 250 * 1024 * 1024;
const PROGRESS_EMIT_INTERVAL: Duration = Duration::from_millis(200);
const NODE_ESTIMATED_BYTES: u64 = 48 * 1024 * 1024;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct PinnedNodeAsset {
    pub version: String,
    pub archive: String,
    pub archive_sha256: String,
    pub official: bool,
    pub format: ArchiveFormat,
    pub node_rel_path: String,
    pub npm_rel_path: String,
    pub primary_url: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
#[serde(rename_all = "camelCase")]
struct NodeReceipt {
    version: String,
    archive_sha256: String,
    platform: String,
    arch: String,
    node_rel_path: String,
    npm_rel_path: String,
    node_bytes: u64,
}

/// Resolve the pinned Node.js LTS distribution asset for the current host platform and CPU.
pub fn current_host_asset() -> Option<PinnedNodeAsset> {
    host_asset_for(std::env::consts::OS, std::env::consts::ARCH, managed::is_musl_host())
}

pub(crate) fn host_asset_for(os: &str, arch: &str, musl: bool) -> Option<PinnedNodeAsset> {
    let (archive, sha256, official, format, node_rel, npm_rel) = match (os, arch, musl) {
        ("macos", "aarch64", _) => (
            "node-v24.22.3-darwin-arm64.tar.gz",
            "ff6e17d4874b76d272212b908cc020d6e815fba5a6c7eaaa06add725840307fd",
            true,
            ArchiveFormat::TarGz,
            "bin/node",
            "bin/npm",
        ),
        ("macos", "x86_64", _) => (
            "node-v24.22.3-darwin-x64.tar.gz",
            "977614af0504c81045e7fd85596dbca0e5f951b96681516dadafedcca8c447f7",
            true,
            ArchiveFormat::TarGz,
            "bin/node",
            "bin/npm",
        ),
        ("linux", "aarch64", false) => (
            "node-v24.22.3-linux-arm64.tar.gz",
            "261af2af250dfd7e9f25cf151d1b2713a0adf8f10a9ad116c4947f68627affe8",
            true,
            ArchiveFormat::TarGz,
            "bin/node",
            "bin/npm",
        ),
        ("linux", "x86_64", false) => (
            "node-v24.22.3-linux-x64.tar.gz",
            "061ec3e3062115705b56b51fa9cc330ab50d34b6969387d4e4b1a50c6809acc2",
            true,
            ArchiveFormat::TarGz,
            "bin/node",
            "bin/npm",
        ),
        ("linux", "aarch64", true) => (
            "node-v24.22.3-linux-arm64-musl.tar.gz",
            "248c96a84f6c8338646b9fd73bf125124678f8fb08db5f23023f462055e0eedc",
            false,
            ArchiveFormat::TarGz,
            "bin/node",
            "bin/npm",
        ),
        ("linux", "x86_64", true) => (
            "node-v24.22.3-linux-x64-musl.tar.gz",
            "5499b663f62c72093715da98f4aea6f83427ad8bab9cf9c75f0924e0e456ce14",
            true,
            ArchiveFormat::TarGz,
            "bin/node",
            "bin/npm",
        ),
        ("windows", "aarch64", _) => (
            "node-v24.22.3-win-arm64.zip",
            "b3cc74a295b39d4f273271e96f58c06dd2b35757ca12abec64c7d0598b434f14",
            true,
            ArchiveFormat::Zip,
            "node.exe",
            "npm.cmd",
        ),
        ("windows", "x86_64", _) => (
            "node-v24.22.3-win-x64.zip",
            "e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f",
            true,
            ArchiveFormat::Zip,
            "node.exe",
            "npm.cmd",
        ),
        _ => return None,
    };
    let base = if official { OFFICIAL_DIST_BASE } else { UNOFFICIAL_DIST_BASE };
    Some(PinnedNodeAsset {
        version: PINNED_NODE_VERSION.to_string(),
        archive: archive.to_string(),
        archive_sha256: sha256.to_string(),
        official,
        format,
        node_rel_path: node_rel.to_string(),
        npm_rel_path: npm_rel.to_string(),
        primary_url: format!("{base}/v{PINNED_NODE_VERSION}/{archive}"),
    })
}

/// Whether this host supports on-demand pinned Node.js LTS provisioning.
pub fn supports_managed_node_on_host() -> bool {
    current_host_asset().is_some()
}

pub fn node_runtimes_root(data_dir: &Path) -> PathBuf {
    managed::runtimes_root(data_dir).join("node")
}

/// Build a mirror download URL for an official Node.js archive. Mirrors must preserve the
/// standard `v<version>/<archive>` layout and are always verified against the official SHA-256.
pub fn mirror_archive_url(mirror_base: &str, version: &str, archive: &str) -> Option<String> {
    let trimmed = mirror_base.trim().trim_end_matches('/');
    if trimmed.is_empty() {
        return None;
    }
    let parsed = url::Url::parse(trimmed).ok()?;
    if !matches!(parsed.scheme(), "https" | "http") {
        return None;
    }
    Some(format!("{trimmed}/v{version}/{archive}"))
}

fn configured_mirror(app: &AppCtx) -> Option<String> {
    if let Ok(settings) = super::executable::load_settings_value(app) {
        if let Some(raw) = settings.get("nodeDistMirror").and_then(|v| v.as_str()) {
            let trimmed = raw.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
    }
    std::env::var("VLX_NODE_DIST_MIRROR")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

#[derive(Clone, Debug)]
pub struct InstalledNodeRuntime {
    pub version: String,
    pub root_dir: PathBuf,
    pub bin_dir: PathBuf,
    pub node_exe: PathBuf,
    pub npm_exe: PathBuf,
}

/// Locate an intact managed Node.js runtime already materialized under `<data_dir>/agent-runtimes/node/`.
pub fn installed(data_dir: &Path) -> Option<InstalledNodeRuntime> {
    let root = node_runtimes_root(data_dir);
    let entries = std::fs::read_dir(&root).ok()?;
    let mut found: Vec<InstalledNodeRuntime> = Vec::new();
    for entry in entries.flatten() {
        let name = entry.file_name();
        let Some(name_str) = name.to_str() else { continue };
        if name_str.starts_with('.') {
            continue;
        }
        if let Some(rt) = verify_node_folder(&entry.path(), name_str) {
            found.push(rt);
        }
    }
    found.sort_by(|a, b| managed::compare_version_names(&b.version, &a.version));
    found.into_iter().next()
}

/// Directory containing the managed `node` and `npm` executables (`<root>/bin` on Unix, `<root>` on Windows).
pub fn installed_bin_dir(data_dir: &Path) -> Option<PathBuf> {
    installed(data_dir).map(|rt| rt.bin_dir)
}

/// Clean up leftover `.staging-*` directories under `agent-runtimes/node/`.
pub fn reclaim_staging(data_dir: &Path) {
    let root = node_runtimes_root(data_dir);
    let Ok(entries) = std::fs::read_dir(&root) else { return };
    for entry in entries.flatten() {
        let name = entry.file_name();
        if name.to_string_lossy().starts_with(".staging-") {
            let _ = std::fs::remove_dir_all(entry.path());
        }
    }
}

fn verify_node_folder(folder: &Path, expected_version: &str) -> Option<InstalledNodeRuntime> {
    if !folder.is_dir() {
        return None;
    }
    let receipt_path = folder.join(NODE_RECEIPT_FILE);
    let meta = std::fs::symlink_metadata(&receipt_path).ok()?;
    if !meta.is_file() || meta.len() > 16 * 1024 {
        return None;
    }
    let raw = std::fs::read_to_string(&receipt_path).ok()?;
    let receipt: NodeReceipt = serde_json::from_str(&raw).ok()?;
    if receipt.version != expected_version
        || receipt.platform != std::env::consts::OS
        || receipt.arch != std::env::consts::ARCH
    {
        return None;
    }
    let node_rel = managed::normalize_rel_member(&receipt.node_rel_path)?;
    let npm_rel = managed::normalize_rel_member(&receipt.npm_rel_path)?;
    let node_exe = node_rel.split('/').fold(folder.to_path_buf(), |acc, p| acc.join(p));
    let npm_exe = npm_rel.split('/').fold(folder.to_path_buf(), |acc, p| acc.join(p));
    let node_meta = std::fs::metadata(&node_exe).ok()?;
    if !node_meta.is_file() || node_meta.len() != receipt.node_bytes || !npm_exe.exists() {
        return None;
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if node_meta.permissions().mode() & 0o111 == 0 {
            return None;
        }
    }
    let bin_dir = node_exe.parent()?.to_path_buf();
    Some(InstalledNodeRuntime {
        version: receipt.version,
        root_dir: folder.to_path_buf(),
        bin_dir,
        node_exe,
        npm_exe,
    })
}

/// Ensure VelaTerm's pinned Node.js LTS runtime is installed and verified on disk.
/// Progress is reported through `job` so callers display seamless download/extract/verify feedback.
pub fn ensure_installed(
    app: &AppCtx,
    data_dir: &Path,
    job: &Arc<ActiveJob>,
) -> Result<InstalledNodeRuntime, JobFailure> {
    let asset = current_host_asset().ok_or(JobFailure::Code("agent_install_unsupported"))?;
    let mirror = if asset.official {
        configured_mirror(app)
            .and_then(|base| mirror_archive_url(&base, &asset.version, &asset.archive))
    } else {
        None
    };
    ensure_installed_with_asset(app, data_dir, &asset, mirror.as_deref(), job)
}

pub(crate) fn ensure_installed_with_asset(
    app: &AppCtx,
    data_dir: &Path,
    asset: &PinnedNodeAsset,
    mirror_url: Option<&str>,
    job: &Arc<ActiveJob>,
) -> Result<InstalledNodeRuntime, JobFailure> {
    if job.is_cancelled() {
        return Err(JobFailure::Cancelled);
    }
    let root = node_runtimes_root(data_dir);
    let final_dir = root.join(&asset.version);
    if let Some(existing) = verify_node_folder(&final_dir, &asset.version) {
        if validate_node_executable(&existing.node_exe).is_ok() {
            return Ok(existing);
        }
    }

    managed::assert_free_space(
        data_dir,
        NODE_ESTIMATED_BYTES,
        asset.format,
        MANUAL_FREE_SPACE_MARGIN_BYTES,
    )?;

    std::fs::create_dir_all(&root).map_err(|_| JobFailure::Code("agent_install_io"))?;
    let staging = root.join(format!(".staging-{}", uuid::Uuid::new_v4().simple()));
    let release_dir = staging.join("release");
    std::fs::create_dir_all(&release_dir).map_err(|_| JobFailure::Code("agent_install_io"))?;

    let outcome = (|| -> Result<InstalledNodeRuntime, JobFailure> {
        let archive_path = staging.join(&asset.archive);
        download_node_with_mirror(app, data_dir, asset, mirror_url, &archive_path, job)?;
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }

        job.update(app, |op| op.phase = "extracting");
        managed::unpack_archive_format(asset.format, &archive_path, &release_dir)?;
        let _ = std::fs::remove_file(&archive_path);
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }

        let node_rel = managed::normalize_rel_member(&asset.node_rel_path)
            .ok_or(JobFailure::Code("agent_install_corrupt"))?;
        let npm_rel = managed::normalize_rel_member(&asset.npm_rel_path)
            .ok_or(JobFailure::Code("agent_install_corrupt"))?;
        managed::hoist_single_subdir_if_needed(&release_dir, &node_rel)?;

        let node_exe = node_rel.split('/').fold(release_dir.clone(), |acc, p| acc.join(p));
        let npm_exe = npm_rel.split('/').fold(release_dir.clone(), |acc, p| acc.join(p));
        ensure_node_bins_runnable(&release_dir, &node_exe, &npm_exe)?;

        let node_meta = std::fs::metadata(&node_exe).map_err(|_| JobFailure::Code("agent_install_corrupt"))?;
        if !node_meta.is_file() || node_meta.len() == 0 || !npm_exe.exists() {
            return Err(JobFailure::Code("agent_install_corrupt"));
        }

        job.update(app, |op| op.phase = "verifying");
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        validate_node_executable(&node_exe)?;

        let receipt = NodeReceipt {
            version: asset.version.clone(),
            archive_sha256: asset.archive_sha256.clone(),
            platform: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            node_rel_path: node_rel.clone(),
            npm_rel_path: npm_rel.clone(),
            node_bytes: node_meta.len(),
        };
        let receipt_json = serde_json::to_vec(&receipt).map_err(|_| JobFailure::Code("agent_install_io"))?;
        std::fs::write(release_dir.join(NODE_RECEIPT_FILE), receipt_json)
            .map_err(|_| JobFailure::Code("agent_install_io"))?;

        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }

        if final_dir.exists() {
            let replaced = staging.join("replaced");
            std::fs::rename(&final_dir, &replaced).map_err(|_| JobFailure::Code("agent_install_io"))?;
        }
        std::fs::rename(&release_dir, &final_dir).map_err(|_| JobFailure::Code("agent_install_io"))?;

        verify_node_folder(&final_dir, &asset.version)
            .ok_or(JobFailure::Code("agent_install_corrupt"))
    })();

    let _ = std::fs::remove_dir_all(&staging);
    outcome
}

fn download_node_with_mirror(
    app: &AppCtx,
    data_dir: &Path,
    asset: &PinnedNodeAsset,
    mirror_url: Option<&str>,
    dest: &Path,
    job: &Arc<ActiveJob>,
) -> Result<(), JobFailure> {
    // Always enforce the exact same hardcoded official SHA-256 regardless of whether the archive
    // arrived from a user-configured mirror or the official nodejs.org distribution host.
    if let Some(mirror) = mirror_url {
        match download_node_archive_once(app, data_dir, mirror, asset, dest, job) {
            Ok(()) => return Ok(()),
            Err(JobFailure::Cancelled) => return Err(JobFailure::Cancelled),
            Err(JobFailure::DiskFull(mb)) => return Err(JobFailure::DiskFull(mb)),
            Err(_) => {
                // Mirror failed or returned a mismatched digest; fall back immediately to official.
                let _ = std::fs::remove_file(dest);
            }
        }
    }

    let retry_delays_ms = [500u64, 1500, 3500];
    let mut attempt = 0usize;
    loop {
        if job.is_cancelled() {
            return Err(JobFailure::Cancelled);
        }
        match download_node_archive_once(app, data_dir, &asset.primary_url, asset, dest, job) {
            Ok(()) => return Ok(()),
            Err(err) if managed::is_retryable_failure(&err) && attempt < retry_delays_ms.len() => {
                let _ = std::fs::remove_file(dest);
                if !managed::sleep_cancellable(Duration::from_millis(retry_delays_ms[attempt]), job) {
                    return Err(JobFailure::Cancelled);
                }
                attempt += 1;
            }
            Err(err) => return Err(err),
        }
    }
}

fn download_node_archive_once(
    app: &AppCtx,
    data_dir: &Path,
    url: &str,
    asset: &PinnedNodeAsset,
    dest: &Path,
    job: &Arc<ActiveJob>,
) -> Result<(), JobFailure> {
    job.update(app, |op| {
        op.phase = "downloading";
        op.downloaded_bytes = 0;
        op.total_bytes = None;
    });
    let client = crate::net_proxy::ureq_builder_for(url)
        .timeout_connect(Duration::from_secs(20))
        .timeout_read(Duration::from_secs(120))
        .build();
    let response = match client.get(url).set("User-Agent", "VelaTerm").call() {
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
    if let Some(len) = content_length {
        if len > MAX_NODE_ARCHIVE_BYTES {
            return Err(JobFailure::Code("agent_install_corrupt"));
        }
        managed::assert_free_space(data_dir, len, asset.format, MANUAL_FREE_SPACE_MARGIN_BYTES)?;
        job.update(app, |op| op.total_bytes = Some(len));
    }

    let mut reader = response.into_reader();
    let mut file = std::fs::File::create(dest).map_err(|_| JobFailure::Code("agent_install_io"))?;
    let mut sha256 = Sha256::new();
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
        if downloaded > MAX_NODE_ARCHIVE_BYTES {
            return Err(JobFailure::Code("agent_install_corrupt"));
        }
        sha256.update(&buf[..n]);
        file.write_all(&buf[..n]).map_err(|_| JobFailure::Code("agent_install_io"))?;
        if last_emit.elapsed() >= PROGRESS_EMIT_INTERVAL {
            last_emit = Instant::now();
            job.update(app, |op| op.downloaded_bytes = downloaded);
        }
    }
    file.flush().map_err(|_| JobFailure::Code("agent_install_io"))?;
    job.update(app, |op| op.downloaded_bytes = downloaded);

    if downloaded == 0 || content_length.is_some_and(|expected| downloaded < expected) {
        return Err(JobFailure::TransientNetwork);
    }

    let actual = format!("{:x}", sha256.finalize());
    if !actual.eq_ignore_ascii_case(&asset.archive_sha256) {
        return Err(JobFailure::Code("agent_install_checksum"));
    }
    Ok(())
}

fn ensure_node_bins_runnable(release_dir: &Path, node_exe: &Path, npm_exe: &Path) -> Result<(), JobFailure> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        for bin in [node_exe, npm_exe] {
            if bin.is_file() {
                let _ = std::fs::set_permissions(bin, std::fs::Permissions::from_mode(0o755));
            }
        }
        if let Ok(entries) = std::fs::read_dir(release_dir.join("bin")) {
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
        let _ = (release_dir, node_exe, npm_exe);
    }
    Ok(())
}

fn validate_node_executable(node_exe: &Path) -> Result<(), JobFailure> {
    let mut cmd = crate::host::command(node_exe);
    cmd.arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut child = cmd.spawn().map_err(|_| JobFailure::Code("agent_install_broken"))?;
    let deadline = Instant::now() + Duration::from_secs(10);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() => return Ok(()),
            Ok(Some(_)) => return Err(JobFailure::Code("agent_install_broken")),
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(25)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(JobFailure::Code("agent_install_broken"));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn host_asset_table_covers_all_six_primary_platforms_plus_linux_musl() {
        let cases = [
            ("macos", "aarch64", false, "node-v24.22.3-darwin-arm64.tar.gz", true),
            ("macos", "x86_64", false, "node-v24.22.3-darwin-x64.tar.gz", true),
            ("linux", "aarch64", false, "node-v24.22.3-linux-arm64.tar.gz", true),
            ("linux", "x86_64", false, "node-v24.22.3-linux-x64.tar.gz", true),
            ("linux", "aarch64", true, "node-v24.22.3-linux-arm64-musl.tar.gz", false),
            ("linux", "x86_64", true, "node-v24.22.3-linux-x64-musl.tar.gz", true),
            ("windows", "aarch64", false, "node-v24.22.3-win-arm64.zip", true),
            ("windows", "x86_64", false, "node-v24.22.3-win-x64.zip", true),
        ];
        for (os, arch, musl, expected_archive, expected_official) in cases {
            let asset = host_asset_for(os, arch, musl).expect("platform must be pinned");
            assert_eq!(asset.archive, expected_archive);
            assert_eq!(asset.official, expected_official);
            assert_eq!(asset.archive_sha256.len(), 64);
            assert!(asset.archive_sha256.bytes().all(|b| b.is_ascii_hexdigit()));
        }
    }

    #[test]
    fn mirror_url_rejects_non_http_schemes_and_preserves_version_layout() {
        assert_eq!(
            mirror_archive_url("https://npmmirror.com/mirrors/node/", "24.22.3", "node-v24.22.3-darwin-arm64.tar.gz").as_deref(),
            Some("https://npmmirror.com/mirrors/node/v24.22.3/node-v24.22.3-darwin-arm64.tar.gz")
        );
        assert!(mirror_archive_url("file:///etc/passwd", "24.22.3", "node.tar.gz").is_none());
        assert!(mirror_archive_url("   ", "24.22.3", "node.tar.gz").is_none());
    }

    #[cfg(unix)]
    #[test]
    fn mock_server_materializes_pinned_node_with_mirror_fallback_and_official_sha256() {
        use flate2::write::GzEncoder;
        use flate2::Compression;
        use std::os::unix::fs::PermissionsExt;

        let dir = std::env::temp_dir().join(format!("vlx-node-mock-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(Arc::new(crate::host::HeadlessHost::new(dir.clone(), db)));

        // Build a minimal valid .tar.gz archive shaped like an official Node.js tarball.
        let mut tar_gz = Vec::new();
        {
            let enc = GzEncoder::new(&mut tar_gz, Compression::default());
            let mut builder = tar::Builder::new(enc);
            let node_script = b"#!/bin/sh\necho v24.22.3\n";
            let mut hdr = tar::Header::new_gnu();
            hdr.set_size(node_script.len() as u64);
            hdr.set_mode(0o755);
            hdr.set_cksum();
            builder.append_data(&mut hdr, "node-v24.22.3-test/bin/node", &node_script[..]).unwrap();

            let npm_script = b"#!/bin/sh\necho 11.0.0\n";
            let mut hdr2 = tar::Header::new_gnu();
            hdr2.set_size(npm_script.len() as u64);
            hdr2.set_mode(0o755);
            hdr2.set_cksum();
            builder.append_data(&mut hdr2, "node-v24.22.3-test/bin/npm", &npm_script[..]).unwrap();
            builder.into_inner().unwrap().finish().unwrap();
        }
        let official_sha256 = format!("{:x}", Sha256::digest(&tar_gz));

        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let addr = server.server_addr().to_ip().unwrap();
        let payload = tar_gz.clone();
        let server_thread = std::thread::spawn(move || {
            for _ in 0..2 {
                let Ok(req) = server.recv() else { break };
                if req.url().starts_with("/mirror/") {
                    // Simulate a poisoned/tampered mirror returning wrong bytes; must be rejected!
                    let resp = tiny_http::Response::from_data(b"tampered-mirror-payload".to_vec());
                    let _ = req.respond(resp);
                } else {
                    let resp = tiny_http::Response::from_data(payload.clone());
                    let _ = req.respond(resp);
                }
            }
        });

        let asset = PinnedNodeAsset {
            version: "24.22.3".into(),
            archive: "node-v24.22.3-test.tar.gz".into(),
            archive_sha256: official_sha256,
            official: true,
            format: ArchiveFormat::TarGz,
            node_rel_path: "bin/node".into(),
            npm_rel_path: "bin/npm".into(),
            primary_url: format!("http://{addr}/official/v24.22.3/node-v24.22.3-test.tar.gz"),
        };
        let mirror = format!("http://{addr}/mirror/v24.22.3/node-v24.22.3-test.tar.gz");
        let job = ActiveJob::new("node-test".into(), "install", "downloading");

        let rt = ensure_installed_with_asset(&app, &dir, &asset, Some(&mirror), &job).unwrap();
        server_thread.join().unwrap();
        assert_eq!(rt.version, "24.22.3");
        assert!(rt.root_dir.is_dir());
        assert!(rt.node_exe.is_file());
        assert!(rt.npm_exe.is_file());
        assert_eq!(installed_bin_dir(&dir), Some(rt.bin_dir.clone()));

        // Verify managed npm-packages binaries automatically pair with this managed Node bin dir.
        let fake_pi = managed::npm_packages_root(&dir)
            .join("pi")
            .join("node_modules")
            .join(".bin")
            .join("pi");
        std::fs::create_dir_all(fake_pi.parent().unwrap()).unwrap();
        std::fs::write(&fake_pi, "#!/usr/bin/env node\n").unwrap();
        std::fs::set_permissions(&fake_pi, std::fs::Permissions::from_mode(0o755)).unwrap();
        assert_eq!(managed::managed_node_bin_dir_for(&fake_pi), Some(rt.bin_dir.clone()));

        drop(app);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
