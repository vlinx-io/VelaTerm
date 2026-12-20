//! Cross-platform user-level background service management (`vela-server service install|uninstall|start|stop|restart|status`):
//! - **Linux**: `~/.config/systemd/user/vela-server.service` (`systemd --user`)
//! - **macOS**: `~/Library/LaunchAgents/io.vlinx.velaterm.server.plist` (`launchctl`)
//! - **Windows**: User-level Scheduled Task `VelaTermServer` (`schtasks /SC ONLOGON`, no Administrator elevation required)

use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

use serde::Serialize;
use serde_json::json;

use super::daemon;
use super::output::{print_json, OutputMode};

pub const SYSTEMD_UNIT_NAME: &str = "vela-server";
pub const LAUNCHD_LABEL: &str = "io.vlinx.velaterm.server";
pub const WINDOWS_TASK_NAME: &str = "VelaTermServer";

/// Summary of the platform service manager state for `vela-server`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceInspection {
    pub manager: &'static str,
    pub available: bool,
    pub installed: bool,
    pub active: bool,
    pub unit_path: Option<String>,
}

/// Inspect the current OS service registration without modifying state.
pub fn inspect(data_dir: &Path) -> ServiceInspection {
    let _ = data_dir;
    #[cfg(target_os = "linux")]
    {
        let unit = linux_unit_path();
        let available = systemctl(&["show-environment"]);
        let installed = unit.as_ref().is_some_and(|p| p.is_file());
        let active = available && installed && systemctl(&["is-active", "--quiet", SYSTEMD_UNIT_NAME]);
        ServiceInspection {
            manager: "systemd",
            available,
            installed,
            active,
            unit_path: unit.map(|p| p.to_string_lossy().into_owned()),
        }
    }
    #[cfg(target_os = "macos")]
    {
        let plist = macos_plist_path();
        let installed = plist.as_ref().is_some_and(|p| p.is_file());
        let domain_target = format!("{}/{LAUNCHD_LABEL}", macos_gui_domain());
        let active = installed && run_quiet("launchctl", &["print", &domain_target]);
        ServiceInspection {
            manager: "launchd",
            available: Path::new("/bin/launchctl").exists(),
            installed,
            active,
            unit_path: plist.map(|p| p.to_string_lossy().into_owned()),
        }
    }
    #[cfg(windows)]
    {
        let installed = run_quiet("schtasks", &["/Query", "/TN", WINDOWS_TASK_NAME]);
        let active = installed && matches!(daemon::probe_daemon(data_dir), daemon::DaemonProbe::Running { .. });
        ServiceInspection {
            manager: "schtasks",
            available: true,
            installed,
            active,
            unit_path: Some(WINDOWS_TASK_NAME.to_string()),
        }
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
    {
        ServiceInspection {
            manager: "unsupported",
            available: false,
            installed: false,
            active: false,
            unit_path: None,
        }
    }
}

/// Render the Linux `systemd --user` unit file content (`ExecStart="<exe>" daemon run ...`).
pub fn render_systemd_unit(exe: &Path, explicit_data_dir: Option<&Path>) -> String {
    let mut exec = format!("\"{}\" daemon run", exe.display());
    if let Some(dir) = explicit_data_dir {
        exec.push_str(&format!(" --data-dir \"{}\"", dir.display()));
    }
    format!(
        "[Unit]\n\
         Description=VelaTerm Server\n\
         Wants=network-online.target\n\
         After=network-online.target\n\n\
         [Service]\n\
         Type=simple\n\
         ExecStart={exec}\n\
         Restart=on-failure\n\
         RestartSec=5\n\n\
         [Install]\n\
         WantedBy=default.target\n"
    )
}

/// Render the macOS `LaunchAgent` plist redirecting output to `<data_dir>/logs/daemon.log`.
pub fn render_launchd_plist(
    exe: &Path,
    data_dir: &Path,
    explicit_data_dir: Option<&Path>,
) -> String {
    let log_file = daemon::log_file_path(data_dir);
    let mut args_xml = format!(
        "    <string>{}</string>\n    <string>daemon</string>\n    <string>run</string>\n",
        xml_escape(&exe.to_string_lossy())
    );
    if let Some(dir) = explicit_data_dir {
        args_xml.push_str(&format!(
            "    <string>--data-dir</string>\n    <string>{}</string>\n",
            xml_escape(&dir.to_string_lossy())
        ));
    }
    let log_escaped = xml_escape(&log_file.to_string_lossy());
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
         <!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n\
         <plist version=\"1.0\">\n\
         <dict>\n\
           <key>Label</key>\n\
           <string>{LAUNCHD_LABEL}</string>\n\
           <key>ProgramArguments</key>\n\
           <array>\n\
         {args_xml}  </array>\n\
           <key>RunAtLoad</key>\n\
           <true/>\n\
           <key>KeepAlive</key>\n\
           <true/>\n\
           <key>ProcessType</key>\n\
           <string>Interactive</string>\n\
           <key>EnvironmentVariables</key>\n\
           <dict>\n\
             <key>VELA_DAEMON_LOG_REDIRECTED</key>\n\
             <string>1</string>\n\
           </dict>\n\
           <key>StandardOutPath</key>\n\
           <string>{log_escaped}</string>\n\
           <key>StandardErrorPath</key>\n\
           <string>{log_escaped}</string>\n\
         </dict>\n\
         </plist>\n"
    )
}

/// Render the Windows `schtasks /TR` command string.
pub fn render_windows_task_command(exe: &Path, explicit_data_dir: Option<&Path>) -> String {
    match explicit_data_dir {
        Some(dir) => format!("\"{}\" daemon run --data-dir \"{}\"", exe.display(), dir.display()),
        None => format!("\"{}\" daemon run", exe.display()),
    }
}

fn xml_escape(raw: &str) -> String {
    raw.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

fn resolve_explicit_dir(data_dir: &Path, explicit_flag: Option<&str>) -> Result<Option<PathBuf>, String> {
    if explicit_flag.is_none()
        && std::env::var_os("VELA_DATA_DIR").is_none()
        && std::env::var_os("VELA_HOME").is_none()
    {
        return Ok(None);
    }
    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("cannot create data directory {}: {e}", data_dir.display()))?;
    data_dir
        .canonicalize()
        .map(Some)
        .map_err(|e| format!("cannot resolve data directory {}: {e}", data_dir.display()))
}

/// Detect whether `exe` lives inside an ephemeral `npx` cache directory.
pub(crate) fn is_ephemeral_npx_path(exe: &Path) -> bool {
    exe.components()
        .any(|c| c.as_os_str().to_string_lossy().eq_ignore_ascii_case("_npx"))
}

/// Install the user-level background service and start it immediately.
pub fn install(data_dir: &Path, explicit_flag: Option<&str>, out: OutputMode) -> Result<(), String> {
    let exe = std::env::current_exe()
        .and_then(|p| p.canonicalize())
        .map_err(|e| format!("cannot locate vela-server executable: {e}"))?;
    if is_ephemeral_npx_path(&exe) {
        out.say(
            "Warning: vela-server is running from a temporary npx cache; install globally with `npm install -g @velaterm/server` so the service path remains valid.",
        );
    }
    let explicit_dir = resolve_explicit_dir(data_dir, explicit_flag)?;

    // Stop any standalone foreground/background daemon holding `daemon.lock` so the service manager can
    // take ownership cleanly without hitting a single-instance lock conflict.
    if !inspect(data_dir).active {
        if matches!(daemon::probe_daemon(data_dir), daemon::DaemonProbe::Running { .. }) {
            let quiet = OutputMode {
                json: false,
                quiet: true,
                verbose: out.verbose,
            };
            let _ = daemon::stop_daemon(data_dir, false, Duration::from_secs(10), quiet);
        }
    }

    #[cfg(target_os = "linux")]
    {
        if !systemctl(&["show-environment"]) {
            let fallback_cmd = match &explicit_dir {
                Some(d) => format!("\"{}\" start --data-dir \"{}\"", exe.display(), d.display()),
                None => format!("\"{}\" start", exe.display()),
            };
            if out.json {
                return print_json(&json!({
                    "ok": false,
                    "manager": "systemd",
                    "available": false,
                    "fallbackCommand": fallback_cmd,
                }));
            }
            println!("systemd user manager is not available in this environment.");
            println!("Start vela-server as a detached background daemon instead:");
            println!();
            println!("  {fallback_cmd}");
            return Ok(());
        }
        let path = linux_unit_path().ok_or("cannot resolve home directory for systemd user unit")?;
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("cannot create {}: {e}", parent.display()))?;
        }
        let unit = render_systemd_unit(&exe, explicit_dir.as_deref());
        std::fs::write(&path, unit)
            .map_err(|e| format!("cannot write {}: {e}", path.display()))?;
        if !systemctl(&["daemon-reload"]) || !systemctl(&["enable", "--now", SYSTEMD_UNIT_NAME]) {
            return Err(format!(
                "wrote {} but systemd could not start it; check `systemctl --user status {SYSTEMD_UNIT_NAME}`",
                path.display()
            ));
        }
        let _ = systemctl(&["restart", SYSTEMD_UNIT_NAME]);
        let linger = linux_linger_enabled();
        if out.json {
            return print_json(&json!({
                "ok": true,
                "manager": "systemd",
                "unitPath": path.to_string_lossy(),
                "lingerEnabled": linger,
            }));
        }
        out.say("Installed and started vela-server systemd user service.");
        out.say(&format!("  Unit:  {}", path.display()));
        out.say("  Logs:  vela-server logs -f (or `journalctl --user -u vela-server -f`)");
        if !linger {
            out.say("  Tip:   run `loginctl enable-linger \"$USER\"` once to keep it running after logout.");
        }
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        let plist_path = macos_plist_path().ok_or("cannot resolve ~/Library/LaunchAgents")?;
        if let Some(parent) = plist_path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("cannot create {}: {e}", parent.display()))?;
        }
        if let Some(log_dir) = daemon::log_file_path(data_dir).parent() {
            let _ = std::fs::create_dir_all(log_dir);
        }
        let plist = render_launchd_plist(&exe, data_dir, explicit_dir.as_deref());
        std::fs::write(&plist_path, plist)
            .map_err(|e| format!("cannot write {}: {e}", plist_path.display()))?;

        let domain = macos_gui_domain();
        let target = format!("{domain}/{LAUNCHD_LABEL}");
        let plist_str = plist_path.to_string_lossy().into_owned();
        let _ = run_quiet("launchctl", &["bootout", &domain, &plist_str]);
        let _ = run_quiet("launchctl", &["enable", &target]);
        if !run_quiet("launchctl", &["bootstrap", &domain, &plist_str])
            && !run_quiet("launchctl", &["load", "-w", &plist_str])
        {
            return Err(format!(
                "wrote {} but launchctl could not load it; check `launchctl print {target}`",
                plist_path.display()
            ));
        }
        let _ = run_quiet("launchctl", &["kickstart", "-k", &target]);

        if out.json {
            return print_json(&json!({
                "ok": true,
                "manager": "launchd",
                "unitPath": plist_str,
            }));
        }
        out.say("Installed and started vela-server LaunchAgent (starts automatically at login).");
        out.say(&format!("  Plist: {}", plist_path.display()));
        out.say("  Logs:  vela-server logs -f");
        return Ok(());
    }

    #[cfg(windows)]
    {
        let tr = render_windows_task_command(&exe, explicit_dir.as_deref());
        run_checked(
            "schtasks",
            &[
                "/Create",
                "/TN",
                WINDOWS_TASK_NAME,
                "/SC",
                "ONLOGON",
                "/TR",
                &tr,
                "/RL",
                "LIMITED",
                "/F",
            ],
            "failed to register Windows scheduled task",
        )?;
        // Start a detached daemon immediately so the user does not have to log out and back in first.
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: out.verbose,
        };
        daemon::start_background(data_dir, daemon::DaemonRunOverrides::default(), quiet)?;
        if out.json {
            return print_json(&json!({
                "ok": true,
                "manager": "schtasks",
                "taskName": WINDOWS_TASK_NAME,
            }));
        }
        out.say("Installed and started vela-server scheduled task (starts automatically at logon).");
        out.say(&format!("  Task:  {WINDOWS_TASK_NAME}"));
        out.say("  Logs:  vela-server logs -f");
        return Ok(());
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
    {
        let _ = (exe, explicit_dir, out);
        Err("service management is not supported on this platform; use `vela-server start`.".into())
    }
}

/// Stop and remove the background service definition.
pub fn uninstall(data_dir: &Path, out: OutputMode) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    {
        if systemctl(&["show-environment"]) {
            let _ = systemctl(&["disable", "--now", SYSTEMD_UNIT_NAME]);
        }
        if let Some(path) = linux_unit_path() {
            if path.exists() {
                std::fs::remove_file(&path)
                    .map_err(|e| format!("cannot remove {}: {e}", path.display()))?;
            }
        }
        if systemctl(&["show-environment"]) {
            let _ = systemctl(&["daemon-reload"]);
        }
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: false,
        };
        let _ = daemon::stop_daemon(data_dir, true, Duration::from_secs(10), quiet);
        if out.json {
            return print_json(&json!({ "ok": true, "manager": "systemd" }));
        }
        out.say("Uninstalled vela-server systemd user service.");
        return Ok(());
    }

    #[cfg(target_os = "macos")]
    {
        if let Some(plist) = macos_plist_path() {
            let domain = macos_gui_domain();
            let plist_str = plist.to_string_lossy().into_owned();
            let _ = run_quiet("launchctl", &["bootout", &domain, &plist_str]);
            if plist.exists() {
                std::fs::remove_file(&plist)
                    .map_err(|e| format!("cannot remove {}: {e}", plist.display()))?;
            }
        }
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: false,
        };
        let _ = daemon::stop_daemon(data_dir, true, Duration::from_secs(10), quiet);
        if out.json {
            return print_json(&json!({ "ok": true, "manager": "launchd" }));
        }
        out.say("Uninstalled vela-server LaunchAgent.");
        return Ok(());
    }

    #[cfg(windows)]
    {
        let _ = run_quiet("schtasks", &["/End", "/TN", WINDOWS_TASK_NAME]);
        let _ = run_quiet("schtasks", &["/Delete", "/TN", WINDOWS_TASK_NAME, "/F"]);
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: false,
        };
        let _ = daemon::stop_daemon(data_dir, true, Duration::from_secs(10), quiet);
        if out.json {
            return print_json(&json!({ "ok": true, "manager": "schtasks" }));
        }
        out.say("Uninstalled vela-server scheduled task.");
        return Ok(());
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
    {
        let _ = (data_dir, out);
        Err("service management is not supported on this platform.".into())
    }
}

pub fn start(data_dir: &Path, out: OutputMode) -> Result<(), String> {
    let info = inspect(data_dir);
    if !info.installed {
        return Err("service is not installed; run `vela-server service install` first.".into());
    }
    #[cfg(target_os = "linux")]
    {
        if !systemctl(&["start", SYSTEMD_UNIT_NAME]) {
            return Err(format!(
                "systemd failed to start {SYSTEMD_UNIT_NAME}; check `systemctl --user status {SYSTEMD_UNIT_NAME}`"
            ));
        }
    }
    #[cfg(target_os = "macos")]
    {
        let plist = macos_plist_path().ok_or("cannot resolve LaunchAgent path")?;
        let domain = macos_gui_domain();
        let target = format!("{domain}/{LAUNCHD_LABEL}");
        let plist_str = plist.to_string_lossy().into_owned();
        if !info.active {
            let _ = run_quiet("launchctl", &["bootstrap", &domain, &plist_str]);
        }
        if !run_quiet("launchctl", &["kickstart", &target]) && !inspect(data_dir).active {
            return Err(format!("launchctl could not start {LAUNCHD_LABEL}"));
        }
    }
    #[cfg(windows)]
    {
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: out.verbose,
        };
        daemon::start_background(data_dir, daemon::DaemonRunOverrides::default(), quiet)?;
    }
    if out.json {
        return print_json(&json!({ "ok": true, "action": "start", "manager": info.manager }));
    }
    out.say("Started vela-server service.");
    Ok(())
}

pub fn stop(data_dir: &Path, out: OutputMode) -> Result<(), String> {
    let info = inspect(data_dir);
    if !info.installed {
        return Err("service is not installed.".into());
    }
    #[cfg(target_os = "linux")]
    {
        if !systemctl(&["stop", SYSTEMD_UNIT_NAME]) {
            return Err(format!("systemd failed to stop {SYSTEMD_UNIT_NAME}"));
        }
    }
    #[cfg(target_os = "macos")]
    {
        let plist = macos_plist_path().ok_or("cannot resolve LaunchAgent path")?;
        let domain = macos_gui_domain();
        let plist_str = plist.to_string_lossy().into_owned();
        let _ = run_quiet("launchctl", &["bootout", &domain, &plist_str]);
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: false,
        };
        let _ = daemon::stop_daemon(data_dir, false, Duration::from_secs(10), quiet);
    }
    #[cfg(windows)]
    {
        let _ = run_quiet("schtasks", &["/End", "/TN", WINDOWS_TASK_NAME]);
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: false,
        };
        let _ = daemon::stop_daemon(data_dir, false, Duration::from_secs(10), quiet);
    }
    if out.json {
        return print_json(&json!({ "ok": true, "action": "stop", "manager": info.manager }));
    }
    out.say("Stopped vela-server service.");
    Ok(())
}

pub fn restart(data_dir: &Path, out: OutputMode) -> Result<(), String> {
    let info = inspect(data_dir);
    if !info.installed {
        return Err("service is not installed; run `vela-server service install` first.".into());
    }
    #[cfg(target_os = "linux")]
    {
        if !systemctl(&["restart", SYSTEMD_UNIT_NAME]) {
            return Err(format!("systemd failed to restart {SYSTEMD_UNIT_NAME}"));
        }
    }
    #[cfg(target_os = "macos")]
    {
        let plist = macos_plist_path().ok_or("cannot resolve LaunchAgent path")?;
        let domain = macos_gui_domain();
        let target = format!("{domain}/{LAUNCHD_LABEL}");
        let plist_str = plist.to_string_lossy().into_owned();
        if !info.active {
            let _ = run_quiet("launchctl", &["bootstrap", &domain, &plist_str]);
        }
        if !run_quiet("launchctl", &["kickstart", "-k", &target]) {
            return Err(format!("launchctl failed to restart {LAUNCHD_LABEL}"));
        }
    }
    #[cfg(windows)]
    {
        let quiet = OutputMode {
            json: false,
            quiet: true,
            verbose: out.verbose,
        };
        let _ = daemon::stop_daemon(data_dir, false, Duration::from_secs(10), quiet);
        daemon::start_background(data_dir, daemon::DaemonRunOverrides::default(), quiet)?;
    }
    if out.json {
        return print_json(&json!({ "ok": true, "action": "restart", "manager": info.manager }));
    }
    out.say("Restarted vela-server service.");
    Ok(())
}

pub fn status(data_dir: &Path, out: OutputMode) -> Result<(), String> {
    let info = inspect(data_dir);
    if out.json {
        return print_json(&info);
    }
    println!("Manager:    {}", info.manager);
    println!("Available:  {}", if info.available { "yes" } else { "no" });
    println!("Installed:  {}", if info.installed { "yes" } else { "no" });
    println!("Active:     {}", if info.active { "yes" } else { "no" });
    if let Some(ref p) = info.unit_path {
        println!("Unit:       {p}");
    }
    Ok(())
}

#[cfg(target_os = "linux")]
fn linux_unit_path() -> Option<PathBuf> {
    crate::host::home_dir().map(|h| {
        h.join(".config")
            .join("systemd")
            .join("user")
            .join(format!("{SYSTEMD_UNIT_NAME}.service"))
    })
}

#[cfg(target_os = "linux")]
fn systemctl(args: &[&str]) -> bool {
    run_quiet("systemctl", &std::iter::once("--user").chain(args.iter().copied()).collect::<Vec<_>>())
}

#[cfg(target_os = "linux")]
fn linux_linger_enabled() -> bool {
    let Ok(user) = std::env::var("USER") else {
        return false;
    };
    std::process::Command::new("loginctl")
        .args(["show-user", &user, "-p", "Linger"])
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .is_some_and(|s| s.trim() == "Linger=yes")
}

#[cfg(target_os = "macos")]
fn macos_plist_path() -> Option<PathBuf> {
    crate::host::home_dir().map(|h| {
        h.join("Library")
            .join("LaunchAgents")
            .join(format!("{LAUNCHD_LABEL}.plist"))
    })
}

#[cfg(target_os = "macos")]
fn macos_gui_domain() -> String {
    let uid = unsafe { libc::geteuid() };
    format!("gui/{uid}")
}

fn run_quiet(bin: &str, args: &[&str]) -> bool {
    let mut cmd = crate::host::command(bin);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

#[cfg(windows)]
fn run_checked(bin: &str, args: &[&str], context: &str) -> Result<(), String> {
    let output = crate::host::command(bin)
        .args(args)
        .stdin(Stdio::null())
        .output()
        .map_err(|e| format!("{context}: {e}"))?;
    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr);
        Err(format!("{context}: {}", stderr.trim()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_cross_platform_service_definitions_cleanly() {
        let exe = Path::new("/home/vela/.velaterm/bin/vela-server");
        let dir = Path::new("/home/vela/.local/share/io.vlinx.vlxterm.server");

        let unit = render_systemd_unit(exe, Some(dir));
        assert!(unit.contains("ExecStart=\"/home/vela/.velaterm/bin/vela-server\" daemon run --data-dir \"/home/vela/.local/share/io.vlinx.vlxterm.server\""));
        assert!(unit.contains("WantedBy=default.target"));

        let plist = render_launchd_plist(exe, dir, None);
        assert!(plist.contains("<string>io.vlinx.velaterm.server</string>"));
        assert!(plist.contains("<string>daemon</string>"));
        assert!(plist.contains("<string>run</string>"));
        assert!(plist.contains("logs/daemon.log</string>"));

        let win = render_windows_task_command(Path::new(r"C:\Users\vela\.velaterm\bin\vela-server.exe"), None);
        assert_eq!(win, r#""C:\Users\vela\.velaterm\bin\vela-server.exe" daemon run"#);
    }

    #[test]
    fn detects_ephemeral_npx_cache_paths() {
        assert!(is_ephemeral_npx_path(Path::new(
            "/Users/me/.npm/_npx/1234abcd/node_modules/@velaterm/server-darwin-arm64/bin/vela-server"
        )));
        assert!(!is_ephemeral_npx_path(Path::new(
            "/usr/local/lib/node_modules/@velaterm/server-darwin-arm64/bin/vela-server"
        )));
    }
}
