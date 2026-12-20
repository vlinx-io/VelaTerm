//! Self-update command (`vela-server update [<version>] [--check] [--json]`).
//!
//! Prioritizes downloading the signed `.zip` artifact (`zip_url`, `zip_sha256`, `zip_signature`), verifying
//! the archive SHA-256, minisign signature, and unpacked binary SHA-256 before falling back to raw binaries
//! on older manifests. Supports Windows in-place updates by renaming the running executable to
//! `.vela-server.old.exe` (swept on next startup), and automatically restarts an active systemd, launchd,
//! Windows scheduled-task, or standalone background daemon.

use std::path::Path;
use std::time::Duration;

use serde_json::json;

use crate::server_region::{self, Region};
use crate::server_supply;

use super::config;
use super::daemon::{self, DaemonProbe};
use super::output::{print_json, OutputMode};
use super::service;

const WINDOWS_OLD_EXE: &str = ".vela-server.old.exe";
pub const DEFAULT_NPM_PACKAGE: &str = "@velaterm/server";

/// Detect whether `exe` resides inside a `@velaterm/server` npm package directory
/// (`node_modules/@velaterm/server/...`) or its user-level npm cache (`npm-cache`).
pub fn detect_npm_package_from_path(exe: &Path) -> Option<String> {
    let parts: Vec<String> = exe
        .components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect();
    for window in parts.windows(3) {
        if window[0].eq_ignore_ascii_case("node_modules")
            && window[1].eq_ignore_ascii_case("@velaterm")
            && (window[2].eq_ignore_ascii_case("server")
                || window[2].to_ascii_lowercase().starts_with("server-"))
        {
            return Some(DEFAULT_NPM_PACKAGE.to_string());
        }
    }
    for window in parts.windows(2) {
        if (window[0].eq_ignore_ascii_case(".velaterm")
            || window[0].eq_ignore_ascii_case("velaterm"))
            && window[1].eq_ignore_ascii_case("npm-cache")
        {
            return Some(DEFAULT_NPM_PACKAGE.to_string());
        }
    }
    None
}

/// Return the owning npm package name when running from an npm-managed installation.
/// Checks both launcher-injected environment variables and the resolved binary path so
/// direct service invocations (`systemd` / `launchd` / Task Scheduler) are recognized too.
pub fn detect_npm_package(exe: &Path) -> Option<String> {
    if std::env::var("VELA_SERVER_INSTALL_METHOD")
        .ok()
        .is_some_and(|v| v.eq_ignore_ascii_case("npm"))
    {
        let pkg = std::env::var("VELA_SERVER_NPM_PACKAGE")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| DEFAULT_NPM_PACKAGE.to_string());
        return Some(pkg);
    }
    detect_npm_package_from_path(exe)
}

/// Return the owning npm package name for the currently running `vela-server` executable.
pub fn current_npm_package() -> Option<String> {
    let exe = std::env::current_exe()
        .ok()
        .map(|p| p.canonicalize().unwrap_or(p));
    match exe {
        Some(path) => detect_npm_package(&path),
        None => detect_npm_package(Path::new("")),
    }
}

/// Build the user-facing npm global upgrade command for `pkg` and an optional version.
pub fn npm_upgrade_command(pkg: &str, requested: Option<&str>) -> String {
    let tag = requested
        .map(|v| v.trim().trim_start_matches('v'))
        .filter(|v| !v.is_empty())
        .unwrap_or("latest");
    format!("npm install -g {pkg}@{tag}")
}

/// Best-effort cleanup of `.vela-server.old.exe` left behind by a previous Windows self-update.
pub fn cleanup_old_exe() {
    if let Ok(exe) = std::env::current_exe() {
        let old = exe.with_file_name(WINDOWS_OLD_EXE);
        if old.is_file() {
            let _ = std::fs::remove_file(old);
        }
    }
}

/// Numeric comparison of dotted release versions; non-numeric parts compare as zero.
pub fn is_newer(candidate: &str, current: &str) -> bool {
    let parts = |v: &str| {
        v.trim_start_matches('v')
            .split(['.', '-', '+'])
            .map(|p| p.parse::<u64>().unwrap_or(0))
            .collect::<Vec<_>>()
    };
    parts(candidate) > parts(current)
}

/// Bounded latest-version lookup used by `vela-server doctor` so offline machines do not block for 30s.
pub fn fetch_latest_version_fast(timeout: Duration) -> Option<String> {
    let base = server_region::current().dl_base();
    let agent = crate::net_proxy::ureq_builder_for(base).timeout(timeout).build();
    for path in ["server/latest.json", "latest.json"] {
        if let Ok(resp) = agent.get(&format!("{base}/{path}")).call() {
            if let Ok(body) = resp.into_string() {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&body) {
                    if let Some(v) = val["version"].as_str() {
                        return Some(v.to_string());
                    }
                }
            }
        }
    }
    None
}

fn current_platform_key() -> Result<String, String> {
    let os = if cfg!(target_os = "macos") {
        "macos"
    } else if cfg!(target_os = "linux") {
        "linux"
    } else if cfg!(windows) {
        "windows"
    } else {
        return Err("self-update is not supported on this operating system".into());
    };
    let arch = std::env::consts::ARCH;
    Ok(server_supply::platform_key(os, arch))
}

/// Download and verify the binary bytes for `entry` and `platkey`, preferring the signed `.zip` archive
/// and verifying both the archive signature/checksum and the unpacked executable's SHA-256.
pub fn fetch_and_verify_release_binary(
    entry: &server_supply::PlatformEntry,
    platkey: &str,
) -> Result<Vec<u8>, String> {
    let region = server_region::current();
    match (
        entry.zip_url.as_deref(),
        entry.zip_sha256.as_deref(),
        entry.zip_signature.as_deref(),
    ) {
        (Some(zu), Some(zh), Some(zs)) if !zu.is_empty() && !zh.is_empty() && !zs.is_empty() => {
            let localized = region.localize_download_url(zu);
            let zip_bytes = server_supply::download(&localized, &|_| {})?;
            if !server_supply::sha256_hex(&zip_bytes).eq_ignore_ascii_case(zh) {
                return Err(
                    "downloaded archive does not match the release SHA-256; nothing was changed"
                        .into(),
                );
            }
            server_supply::verify_signature(&zip_bytes, zs)
                .map_err(|e| format!("{e}; nothing was changed"))?;
            let bin_bytes =
                server_supply::unpack_zip(&zip_bytes, server_supply::binary_name(platkey))?;
            if !entry.sha256.is_empty()
                && !server_supply::sha256_hex(&bin_bytes).eq_ignore_ascii_case(&entry.sha256)
            {
                return Err(
                    "unpacked binary does not match the release SHA-256; nothing was changed"
                        .into(),
                );
            }
            Ok(bin_bytes)
        }
        _ => {
            let localized = region.localize_download_url(&entry.url);
            let bin_bytes = server_supply::download(&localized, &|_| {})?;
            if !server_supply::sha256_hex(&bin_bytes).eq_ignore_ascii_case(&entry.sha256) {
                return Err(
                    "downloaded binary does not match the release SHA-256; nothing was changed"
                        .into(),
                );
            }
            server_supply::verify_signature(&bin_bytes, &entry.signature)
                .map_err(|e| format!("{e}; nothing was changed"))?;
            Ok(bin_bytes)
        }
    }
}

pub fn run(
    data_dir: &Path,
    region_override: Option<Region>,
    requested: Option<&str>,
    check_only: bool,
    out: OutputMode,
) -> Result<(), String> {
    // Load persisted region from SQLite if present, allowing `--region` to override it.
    let _ = config::open_headless_ctx(data_dir, region_override);
    let region = server_region::current();
    let region_str = match region {
        Region::Global => "global",
        Region::China => "cn",
    };

    let current = crate::VERSION;
    let npm_pkg = current_npm_package();
    let target = match requested {
        Some(v) => v.trim().trim_start_matches('v').to_string(),
        None => server_supply::fetch_latest_version()?,
    };
    let update_available = requested.is_some() || is_newer(&target, current);

    if check_only {
        if out.json {
            let mut payload = json!({
                "currentVersion": current,
                "latestVersion": target,
                "updateAvailable": is_newer(&target, current),
                "region": region_str,
            });
            if let Some(ref pkg) = npm_pkg {
                payload["managedBy"] = json!("npm");
                payload["upgradeCommand"] = json!(npm_upgrade_command(pkg, None));
            }
            return print_json(&payload);
        }
        if is_newer(&target, current) {
            if let Some(ref pkg) = npm_pkg {
                out.say(&format!(
                    "Update available: vela-server {current} -> {target} (run `{}` to upgrade).",
                    npm_upgrade_command(pkg, None)
                ));
            } else {
                out.say(&format!(
                    "Update available: vela-server {current} -> {target} (run `vela-server update` to install)."
                ));
            }
        } else {
            out.say(&format!("vela-server {current} is up to date."));
        }
        return Ok(());
    }

    if let Some(pkg) = npm_pkg {
        let cmd = npm_upgrade_command(&pkg, requested);
        return Err(format!(
            "this vela-server installation is managed by npm ({pkg}). Upgrade it with:\n  {cmd}\nAfter upgrading, run `vela-server restart` if a background daemon or service is running."
        ));
    }

    if !update_available {
        if out.json {
            return print_json(&json!({
                "updated": false,
                "currentVersion": current,
                "latestVersion": target,
                "region": region_str,
            }));
        }
        out.say(&format!("vela-server {current} is up to date."));
        return Ok(());
    }

    let platkey = current_platform_key()?;
    let manifest = server_supply::fetch_manifest(&target)?;
    if manifest.version != target {
        return Err("the release manifest version does not match the requested version".into());
    }
    let entry = manifest
        .platforms
        .get(&platkey)
        .ok_or_else(|| format!("release {target} has no build for {platkey}"))?;

    out.say(&format!("Downloading vela-server {target} for {platkey}…"));
    let bin_bytes = fetch_and_verify_release_binary(entry, &platkey)?;

    let exe = std::env::current_exe()
        .and_then(|p| p.canonicalize().or_else(|_| Ok(p)))
        .map_err(|e| format!("cannot locate running vela-server executable: {e}"))?;
    replace_executable(&exe, &bin_bytes, region)?;

    let restarted = restart_active_runtime(data_dir, out.verbose);

    if out.json {
        return print_json(&json!({
            "updated": true,
            "previousVersion": current,
            "version": target,
            "path": exe.to_string_lossy(),
            "restarted": restarted,
            "region": region_str,
        }));
    }

    out.say(&format!(
        "Installed vela-server {target} at {}.",
        exe.display()
    ));
    match restarted {
        Some(kind) => out.say(&format!(
            "Restarted running {kind}; active clients reconnect automatically."
        )),
        None => out.say("Start or restart vela-server when ready (`vela-server restart`)."),
    }
    Ok(())
}

fn replace_executable(exe: &Path, bin_bytes: &[u8], region: Region) -> Result<(), String> {
    #[cfg(unix)]
    {
        let _ = region;
        use std::os::unix::fs::PermissionsExt;
        let staged = exe.with_file_name(".vela-server.update");
        std::fs::write(&staged, bin_bytes)
            .map_err(|e| format!("cannot write {}: {e}", staged.display()))?;
        std::fs::set_permissions(&staged, std::fs::Permissions::from_mode(0o755))
            .map_err(|e| format!("cannot mark updated binary executable: {e}"))?;
        std::fs::rename(&staged, exe).map_err(|e| {
            let _ = std::fs::remove_file(&staged);
            format!("cannot replace {}: {e}", exe.display())
        })
    }
    #[cfg(windows)]
    {
        use std::path::PathBuf;
        let staged: PathBuf = exe.with_file_name(".vela-server.update.exe");
        let old: PathBuf = exe.with_file_name(WINDOWS_OLD_EXE);
        std::fs::write(&staged, bin_bytes)
            .map_err(|e| format!("cannot write {}: {e}", staged.display()))?;
        let _ = std::fs::remove_file(&old);
        if let Err(e) = std::fs::rename(exe, &old) {
            let _ = std::fs::remove_file(&staged);
            let script_url = format!("{}/server/install.ps1", region.dl_base());
            return Err(format!(
                "cannot rename running executable ({e}). Upgrade from PowerShell instead:\n  irm {script_url} | iex"
            ));
        }
        if let Err(e) = std::fs::rename(&staged, exe) {
            let _ = std::fs::rename(&old, exe);
            let _ = std::fs::remove_file(&staged);
            let script_url = format!("{}/server/install.ps1", region.dl_base());
            return Err(format!(
                "cannot place updated executable ({e}). Upgrade from PowerShell instead:\n  irm {script_url} | iex"
            ));
        }
        Ok(())
    }
}

fn restart_active_runtime(data_dir: &Path, verbose: bool) -> Option<&'static str> {
    let quiet = OutputMode {
        json: false,
        quiet: true,
        verbose,
    };
    let svc = service::inspect(data_dir);
    if svc.installed && svc.active {
        if service::restart(data_dir, quiet).is_ok() {
            return Some(svc.manager);
        }
    }
    if matches!(daemon::probe_daemon(data_dir), DaemonProbe::Running { .. }) {
        if daemon::restart_daemon(
            data_dir,
            true,
            false,
            daemon::DaemonRunOverrides::default(),
            quiet,
        )
        .is_ok()
        {
            return Some("background daemon");
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_dotted_versions_numerically() {
        assert!(is_newer("0.2.10", "0.2.9"));
        assert!(is_newer("0.3.10", "0.3.9"));
        assert!(is_newer("0.4.0", "0.3.99"));
        assert!(!is_newer("0.3.9", "0.3.9"));
        assert!(!is_newer("0.3.8", "0.3.9"));
    }

    #[test]
    fn detects_npm_managed_install_paths() {
        assert_eq!(
            detect_npm_package_from_path(Path::new(
                "/usr/local/lib/node_modules/@velaterm/server/vendor/darwin-aarch64/vela-server"
            )),
            Some("@velaterm/server".to_string())
        );
        assert_eq!(
            detect_npm_package_from_path(Path::new(
                "/home/user/.velaterm/npm-cache/0.3.10/linux-x86_64/vela-server"
            )),
            Some("@velaterm/server".to_string())
        );
        assert_eq!(
            detect_npm_package_from_path(Path::new("/Users/me/.velaterm/bin/vela-server")),
            None
        );
        assert_eq!(
            detect_npm_package_from_path(Path::new("/opt/homebrew/bin/vela-server")),
            None
        );
    }

    #[test]
    fn formats_npm_upgrade_command() {
        assert_eq!(
            npm_upgrade_command("@velaterm/server", None),
            "npm install -g @velaterm/server@latest"
        );
        assert_eq!(
            npm_upgrade_command("@velaterm/server", Some("v0.3.11")),
            "npm install -g @velaterm/server@0.3.11"
        );
    }
}
