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
pub const DEFAULT_LINUX_PACKAGE: &str = "vela-server";

/// Package manager that owns the currently installed `vela-server` binary.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ManagedInstall {
    Npm { package: String },
    Apt { package: String },
    Rpm { package: String },
}

impl ManagedInstall {
    /// Short identifier emitted in JSON output (`"npm"`, `"apt"`, `"rpm"`).
    pub fn manager(&self) -> &'static str {
        match self {
            Self::Npm { .. } => "npm",
            Self::Apt { .. } => "apt",
            Self::Rpm { .. } => "rpm",
        }
    }

    /// Owning package name.
    pub fn package(&self) -> &str {
        match self {
            Self::Npm { package } | Self::Apt { package } | Self::Rpm { package } => package,
        }
    }

    /// User-facing upgrade command for this package manager.
    pub fn upgrade_command(&self, requested: Option<&str>) -> String {
        match self {
            Self::Npm { package } => npm_upgrade_command(package, requested),
            Self::Apt { package } => match requested
                .map(|v| v.trim().trim_start_matches('v'))
                .filter(|v| !v.is_empty())
            {
                Some(ver) => format!("sudo apt update && sudo apt install --only-upgrade {package}={ver}"),
                None => format!("sudo apt update && sudo apt install --only-upgrade {package}"),
            },
            Self::Rpm { package } => match requested
                .map(|v| v.trim().trim_start_matches('v'))
                .filter(|v| !v.is_empty())
            {
                Some(ver) => format!("sudo dnf upgrade {package}-{ver}"),
                None => format!("sudo dnf upgrade {package}"),
            },
        }
    }

    /// User-facing uninstall command for this package manager.
    pub fn uninstall_command(&self) -> String {
        match self {
            Self::Npm { package } => format!("npm uninstall -g {package}"),
            Self::Apt { package } => format!("sudo apt remove {package}"),
            Self::Rpm { package } => format!("sudo dnf remove {package}"),
        }
    }
}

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

/// Parse the package name from `dpkg-query -S <path>` output (e.g. `vela-server:amd64: /usr/bin/vela-server`).
pub fn parse_dpkg_owner(stdout: &str) -> Option<String> {
    let line = stdout.lines().next()?.trim();
    let head = line.split(": ").next()?.trim();
    let pkg = head.split(':').next()?.trim();
    if pkg.is_empty() { None } else { Some(pkg.to_string()) }
}

/// Return true if `exe` sits in a system package-managed prefix (`/usr/bin`, `/usr/sbin`, `/bin`, `/sbin`)
/// rather than a user-local directory such as `~/.velaterm/bin` or `/usr/local/bin`.
pub fn is_system_managed_linux_path(exe: &Path) -> bool {
    let s = exe.to_string_lossy();
    s.starts_with("/usr/bin/")
        || s.starts_with("/usr/sbin/")
        || s.starts_with("/bin/")
        || s.starts_with("/sbin/")
}

#[cfg(target_os = "linux")]
fn probe_linux_package_manager(exe: &Path) -> Option<ManagedInstall> {
    if !is_system_managed_linux_path(exe) {
        return None;
    }
    let path_str = exe.to_string_lossy();
    if let Ok(out) = std::process::Command::new("dpkg-query")
        .args(["-S", path_str.as_ref()])
        .output()
    {
        if out.status.success() {
            if let Some(package) = parse_dpkg_owner(&String::from_utf8_lossy(&out.stdout)) {
                return Some(ManagedInstall::Apt { package });
            }
        }
    }
    if let Ok(out) = std::process::Command::new("rpm")
        .args(["-qf", "--queryformat", "%{NAME}", path_str.as_ref()])
        .output()
    {
        if out.status.success() {
            let pkg = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !pkg.is_empty() && !pkg.contains(' ') {
                return Some(ManagedInstall::Rpm { package: pkg });
            }
        }
    }
    None
}

#[cfg(not(target_os = "linux"))]
fn probe_linux_package_manager(_exe: &Path) -> Option<ManagedInstall> {
    None
}

/// Detect whether `exe` is managed by npm, APT, or RPM.
pub fn detect_managed_install(exe: &Path) -> Option<ManagedInstall> {
    if let Some(package) = detect_npm_package(exe) {
        return Some(ManagedInstall::Npm { package });
    }
    if let Ok(method) = std::env::var("VELA_SERVER_INSTALL_METHOD") {
        if method.eq_ignore_ascii_case("apt") {
            return Some(ManagedInstall::Apt {
                package: DEFAULT_LINUX_PACKAGE.to_string(),
            });
        }
        if method.eq_ignore_ascii_case("rpm") {
            return Some(ManagedInstall::Rpm {
                package: DEFAULT_LINUX_PACKAGE.to_string(),
            });
        }
    }
    probe_linux_package_manager(exe)
}

/// Return the owning package manager for the currently running `vela-server` executable.
pub fn current_managed_install() -> Option<ManagedInstall> {
    let exe = std::env::current_exe()
        .ok()
        .map(|p| p.canonicalize().unwrap_or(p));
    match exe {
        Some(path) => detect_managed_install(&path),
        None => detect_managed_install(Path::new("")),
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
    let managed = current_managed_install();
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
            if let Some(ref mgr) = managed {
                payload["managedBy"] = json!(mgr.manager());
                payload["upgradeCommand"] = json!(mgr.upgrade_command(None));
            }
            return print_json(&payload);
        }
        if is_newer(&target, current) {
            if let Some(ref mgr) = managed {
                out.say(&format!(
                    "Update available: vela-server {current} -> {target} (run `{}` to upgrade).",
                    mgr.upgrade_command(None)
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

    if let Some(mgr) = managed {
        let cmd = mgr.upgrade_command(requested);
        return Err(format!(
            "this vela-server installation is managed by {} ({}). Upgrade it with:\n  {cmd}\nAfter upgrading, run `vela-server restart` if a background daemon or service is running.",
            mgr.manager(),
            mgr.package()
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

    #[test]
    fn formats_apt_and_rpm_managed_commands() {
        let apt = ManagedInstall::Apt { package: "vela-server".into() };
        assert_eq!(apt.manager(), "apt");
        assert_eq!(
            apt.upgrade_command(None),
            "sudo apt update && sudo apt install --only-upgrade vela-server"
        );
        assert_eq!(
            apt.upgrade_command(Some("v0.3.12")),
            "sudo apt update && sudo apt install --only-upgrade vela-server=0.3.12"
        );
        assert_eq!(apt.uninstall_command(), "sudo apt remove vela-server");

        let rpm = ManagedInstall::Rpm { package: "vela-server".into() };
        assert_eq!(rpm.manager(), "rpm");
        assert_eq!(rpm.upgrade_command(None), "sudo dnf upgrade vela-server");
        assert_eq!(rpm.upgrade_command(Some("0.3.12")), "sudo dnf upgrade vela-server-0.3.12");
        assert_eq!(rpm.uninstall_command(), "sudo dnf remove vela-server");
    }

    #[test]
    fn parses_dpkg_owner_and_system_paths() {
        assert_eq!(
            parse_dpkg_owner("vela-server: /usr/bin/vela-server\n"),
            Some("vela-server".to_string())
        );
        assert_eq!(
            parse_dpkg_owner("vela-server:amd64: /usr/bin/vela-server\n"),
            Some("vela-server".to_string())
        );
        assert_eq!(parse_dpkg_owner(""), None);

        assert!(is_system_managed_linux_path(Path::new("/usr/bin/vela-server")));
        assert!(!is_system_managed_linux_path(Path::new("/usr/local/bin/vela-server")));
        assert!(!is_system_managed_linux_path(Path::new("/home/me/.velaterm/bin/vela-server")));
    }
}
