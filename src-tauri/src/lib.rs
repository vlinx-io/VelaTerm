// The minimal --no-default-features server excludes desktop paths, leaving desktop-only helpers unused.
// Suppress dead_code noise only for that build; GUI builds retain normal warnings.
#![cfg_attr(not(feature = "gui"), allow(dead_code))]

mod agent;
mod artifact;
mod media;
// `vapp`: validates and records app actions a session's agent asks the user to confirm.
mod assist;
// Undoes the AppImage launcher's environment rewrite for child processes on Linux.
pub mod appimage;
// Built-in browser tabs require desktop Tauri child windows and are absent from the minimal server.
#[cfg(feature = "gui")]
mod browser;
mod command_core;
pub mod plugins;
// GUI-only Windows fix returning keyboard focus to the webview when a window is reactivated.
#[cfg(all(feature = "gui", target_os = "windows"))]
mod focus_win;
// macOS App Nap opt-out so backgrounded/headless hosts never get starved behind child workloads.
#[cfg(target_os = "macos")]
mod macos_activity;
// Tauri command registry is compiled only for GUI builds.
#[cfg(feature = "gui")]
mod commands;
// Cooperative cancellation for the SSH/WSL connect flows; server_supply polls it in the headless build too.
#[cfg_attr(not(feature = "gui"), allow(dead_code))]
mod connect_cancel;
#[cfg(feature = "gui")]
mod window_badge;
#[cfg(feature = "gui")]
mod window_layout;
mod db;
mod file_clipboard;
mod files;
mod fonts;
mod fs_watch;
#[cfg(any(feature = "gui", feature = "sidecar"))]
pub use fonts::print_font_catalog;
mod git;
mod gitea;
mod host;
use vlx_core::models;
mod memory;
mod kb;
mod knowledge;
// GUI-only: remote windows download files through the local host, with a save dialog and progress.
#[cfg(feature = "gui")]
mod local_download;
// Load current platform/shell environments for new sessions without mutating the running application.
pub mod login_env;
mod security;
pub use security::run_draft_verifier;
mod procstat;
mod pty;
mod scheduler;
mod search;
mod session_state;
mod mobile_push;
mod split_trace;
pub use vlx_core::{diagnostic_warn, diagnostics};
#[cfg(feature = "gui")]
mod native_menu;
#[cfg(feature = "gui")]
mod native_drop;
#[cfg(feature = "gui")]
mod clipboard_gate;
// GUI-only watchdog reporting stalls of the platform event loop, which are what a frozen window actually is.
#[cfg(feature = "gui")]
mod stall;
#[cfg(feature = "gui")]
mod screenshot;
// vela-server provisioning: R2 download, minisign verification, and cache. The GUI provisions remote hosts with
// it; the headless build only uses the manifest and signature checks for `vela-server update`.
#[cfg_attr(not(feature = "gui"), allow(dead_code))]
mod server_supply;
pub use server_supply::run_verify_update;
// International (velaterm.com) or China mirror (velaterm.cn) for updates, downloads and website links.
mod server_region;
// Configurable outbound HTTP/HTTPS proxy with loopback bypass, no_proxy rules, and OS system-proxy fallback.
mod net_proxy;
// vela-server daemon and host subcommands: lifecycle, cross-platform service, pairing, config, doctor, update.
#[cfg_attr(feature = "gui", allow(dead_code))]
mod server_cli;
// Minimal ~/.ssh/config parser shared by the SSH transports. Consulted by the russh path so a user's
// existing publickey configuration is honoured instead of falling through to a password prompt.
mod ssh_config;
// Desktop and Electron-sidecar client-side SSH orchestration, provisioning, serve, forwarding, and auto-login.
#[cfg(any(feature = "gui", feature = "sidecar"))]
mod ssh_remote;
// Pure-Rust russh transport for GUI and Electron sidecar builds.
#[cfg(any(feature = "gui", feature = "sidecar"))]
mod ssh_russh;
// User port forwarding for SSH remote windows: detection, registry and request handling.
#[cfg(any(feature = "gui", feature = "sidecar"))]
mod ssh_ports;
mod web;
mod wsl_remote;
// GUI-only macOS native notifications with session-aware click navigation.
#[cfg(all(feature = "gui", target_os = "macos"))]
mod notify_native;
// GUI-only Windows WinRT toasts with foreground session-aware click navigation.
#[cfg(all(feature = "gui", target_os = "windows"))]
mod notify_win;
// GUI-only Linux freedesktop notifications with session-aware click navigation.
#[cfg(all(feature = "gui", target_os = "linux"))]
mod notify_linux;
// Windows self-update installed from VelaTerm's own data folder instead of the updater plugin's Temp folder.
#[cfg(feature = "gui")]
mod updater_win;
// Update check against the selected server region; the plugin's own check only knows tauri.conf.json.
#[cfg(feature = "gui")]
mod updater_check;

use agent::server::HookServer;
use db::Db;
use host::{AppCtx, HeadlessHost};
// lib.rs names PtyManager only in GUI run(); HeadlessHost constructs its own manager.
#[cfg(feature = "gui")]
use pty::manager::PtyManager;
#[cfg(feature = "gui")]
use tauri::{Listener, Manager};
use web::WebServer;

use std::path::{Path, PathBuf};

/// Pending `vela <path>` request shared by first/second instances and taken after frontend listeners exist.
#[cfg(feature = "gui")]
pub(crate) struct PendingOpenProject(pub std::sync::Mutex<Option<String>>);

/// Quit-confirmation handshake state shared by the run-loop and the `confirm_quit`/`cancel_quit` commands.
///
/// The frontend owns the confirmation dialog so it can offer the "save workspace" checkbox and localized copy,
/// neither of which a native message dialog supports. `pending` guards against duplicate prompts, and
/// `confirmed` lets the run-loop distinguish an approved exit from a fresh user request.
#[cfg(feature = "gui")]
#[derive(Default)]
pub(crate) struct QuitState {
    pub confirmed: std::sync::atomic::AtomicBool,
    pub pending: std::sync::atomic::AtomicBool,
    /// Set once the frontend reports that it displayed the dialog. A frozen or crashed webview never acknowledges,
    /// so the watchdog falls back to the native dialog and the application stays quittable.
    pub acked: std::sync::atomic::AtomicBool,
    /// Incremented by every quit request. A watchdog fires only while its own epoch is still current, so a
    /// request that was cancelled and re-issued within the grace period cannot stack a second dialog.
    pub epoch: std::sync::atomic::AtomicU64,
    /// The pending request closes only the main window, leaving the application running; see
    /// `main_close_keeps_app`.
    pub close_window: std::sync::atomic::AtomicBool,
}

/// Light/dark preference for native window chrome, mirroring the frontend's theme mode (Windows and macOS).
///
/// The app keeps the system title bar: Windows DWM paints it light until told otherwise, and macOS composites
/// a light-appearance title bar material over a dark frame color when the OS is in light mode. `None` means
/// "follow the OS", which is what the frontend's `system` mode wants — pinning a value there would freeze the
/// title bar the next time the OS scheme changed. Windows created after the user picks a mode (main window
/// reopened from Dock, remote/SSH windows) read this so they open already correct instead of flashing the
/// wrong chrome. `set_native_theme` never writes this on Linux, so it stays `None` there.
#[cfg(feature = "gui")]
#[derive(Default)]
pub(crate) struct NativeTheme(pub std::sync::Mutex<Option<tauri::Theme>>);

/// Map the frontend's persisted theme mode to a pinned native window theme, or `None` to follow the OS.
#[cfg(feature = "gui")]
pub(crate) fn theme_from_mode(mode: &str) -> Option<tauri::Theme> {
    match mode {
        "dark" => Some(tauri::Theme::Dark),
        "light" => Some(tauri::Theme::Light),
        _ => None,
    }
}

/// Read the pinned native chrome preference, or `None` while the frontend is still following the OS.
#[cfg(feature = "gui")]
pub(crate) fn native_theme(app: &tauri::AppHandle) -> Option<tauri::Theme> {
    use tauri::Manager;
    app.try_state::<NativeTheme>()
        .and_then(|s| *s.0.lock().unwrap())
}

/// Detect whether the current Linux session runs under a tiling window manager that manages frames without
/// title-bar buttons (Hyprland, Sway, i3, bspwm, Awesome). Pure environment lookup with no I/O.
#[cfg(all(feature = "gui", target_os = "linux"))]
fn is_linux_tiling_wm() -> bool {
    const TILING_ENV_VARS: [&str; 5] = [
        "HYPRLAND_INSTANCE_SIGNATURE",
        "SWAYSOCK",
        "I3SOCK",
        "BSPWM_SOCKET",
        "AWESOME_SOCKET",
    ];
    TILING_ENV_VARS
        .iter()
        .any(|key| std::env::var_os(key).is_some_and(|v| !v.is_empty()))
}

/// Integrated title-bar chrome mode for desktop windows created by Tauri.
/// macOS overlays web content beneath native traffic lights; Windows and Linux use borderless frames with
/// platform-appropriate in-page window controls (omitted under Linux tiling WMs).
#[cfg(feature = "gui")]
pub(crate) fn titlebar_chrome_mode() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "macos"
    }
    #[cfg(windows)]
    {
        "windows-custom"
    }
    #[cfg(target_os = "linux")]
    {
        if is_linux_tiling_wm() { "linux-tiling" } else { "linux-csd" }
    }
    #[cfg(not(any(target_os = "macos", windows, target_os = "linux")))]
    {
        "none"
    }
}

/// Initialization script snippet exposing the host window's integrated title-bar chrome before first paint.
#[cfg(feature = "gui")]
pub(crate) fn titlebar_init_script() -> String {
    format!(
        "window.__VLX_TITLEBAR__={{chrome:{}}};",
        serde_json::to_string(titlebar_chrome_mode()).unwrap_or_else(|_| "\"none\"".into())
    )
}

/// Apply integrated title-bar styling to a newly built desktop window across macOS, Windows, and Linux.
#[cfg(feature = "gui")]
pub(crate) fn configure_integrated_window_builder<'a, R: tauri::Runtime, M: tauri::Manager<R>>(
    builder: tauri::WebviewWindowBuilder<'a, R, M>,
) -> tauri::WebviewWindowBuilder<'a, R, M> {
    #[cfg(target_os = "macos")]
    {
        builder
            .title_bar_style(tauri::TitleBarStyle::Overlay)
            .hidden_title(true)
    }
    #[cfg(not(target_os = "macos"))]
    {
        builder.decorations(false)
    }
}

/// app_settings key holding the persisted theme mode, mirroring the frontend's `vlx-theme`.
#[cfg(all(feature = "gui", target_os = "macos"))]
const THEME_SETTING_KEY: &str = "vlx-theme";

/// Window frame color for each scheme, matching --bg-0 in vlinx.css. It fills the strip macOS reserves above
/// the web content for the title bar, and the window background behind it.
#[cfg(all(feature = "gui", target_os = "macos"))]
const FRAME_COLOR_DARK: (u8, u8, u8, u8) = (0x23, 0x26, 0x2b, 0xff);
#[cfg(all(feature = "gui", target_os = "macos"))]
const FRAME_COLOR_LIGHT: (u8, u8, u8, u8) = (0xff, 0xff, 0xff, 0xff);

/// Resolve whether the macOS window frame strip should be painted dark.
///
/// Explicit modes pin the color directly. Under `system`, when unpinning from an explicit appearance
/// (`prev_theme.is_some()`), the frontend's `frontend_dark` was measured while the window still carried the
/// old pinned `NSAppearance`, so fall back directly to the OS preference (`os_dark`) instead of painting the
/// stale scheme. Once already following the OS (`prev_theme.is_none()`), prefer `frontend_dark` because it
/// came from the page's live `prefers-color-scheme` resolution.
#[cfg(all(feature = "gui", target_os = "macos"))]
pub(crate) fn resolve_macos_frame_dark(
    theme: Option<tauri::Theme>,
    prev_theme: Option<tauri::Theme>,
    frontend_dark: Option<bool>,
    os_dark: impl FnOnce() -> bool,
) -> bool {
    match theme {
        Some(tauri::Theme::Dark) => true,
        Some(tauri::Theme::Light) => false,
        None => {
            if prev_theme.is_some() {
                os_dark()
            } else {
                frontend_dark.unwrap_or_else(os_dark)
            }
        }
        _ => os_dark(),
    }
}

/// Give the window the native appearance and frame color of the resolved scheme.
///
/// Setting `win.set_theme(theme)` aligns `NSWindow.appearance` (`DarkAqua` / `Aqua` / `nil` to follow the OS)
/// so an explicit dark UI on a light macOS desktop does not get a light-appearance frosted title bar overlay
/// composited on top of its dark frame color.
///
/// macOS 26 insets a window's web content below the title bar and paints that strip with the WKWebView's
/// under-page background color. wry writes that color once at creation from `windows[].backgroundColor` and
/// its runtime setter exists only behind the private-API transparency feature, so a pinned dark background
/// keeps a dark strip above a light interface. Rewriting it through AppKit is what actually repaints the
/// strip; the window background is given the same color so any surface without web content agrees.
#[cfg(all(feature = "gui", target_os = "macos"))]
pub(crate) fn apply_window_frame(win: &tauri::WebviewWindow, theme: Option<tauri::Theme>, dark: bool) {
    let _ = win.set_theme(theme);
    let (red, green, blue, alpha) = if dark { FRAME_COLOR_DARK } else { FRAME_COLOR_LIGHT };
    let _ = win.set_background_color(Some(tauri::window::Color(red, green, blue, alpha)));
    let Ok(ns_window) = win.ns_window() else {
        return;
    };
    // Runs on the main thread: all call sites are the setup hook, `open_main_window`'s main-thread callback,
    // and the synchronous `set_native_theme` command.
    unsafe {
        use objc2::msg_send;
        use objc2::runtime::{AnyObject, Bool};
        let content: *mut AnyObject = msg_send![ns_window as *mut AnyObject, contentView];
        if content.is_null() {
            return;
        }
        let subviews: *mut AnyObject = msg_send![content, subviews];
        if subviews.is_null() {
            return;
        }
        let color: *mut AnyObject = msg_send![
            objc2::class!(NSColor),
            colorWithSRGBRed: red as f64 / 255.0,
            green: green as f64 / 255.0,
            blue: blue as f64 / 255.0,
            alpha: alpha as f64 / 255.0
        ];
        let count: usize = msg_send![subviews, count];
        for index in 0..count {
            let view: *mut AnyObject = msg_send![subviews, objectAtIndex: index];
            // Only WKWebView implements the setter, which keeps the walk away from unrelated subviews.
            let responds: Bool = msg_send![view, respondsToSelector: objc2::sel!(setUnderPageBackgroundColor:)];
            if responds.as_bool() {
                let _: () = msg_send![view, setUnderPageBackgroundColor: &*color];
            }
        }
    }
}

/// Read the persisted theme mode from `app_settings` for the first painted frame, returning `None` when
/// following the OS. Read before the window is shown so the strip never opens in the wrong appearance or color.
#[cfg(all(feature = "gui", target_os = "macos"))]
fn startup_theme_mode(db: &Db) -> Option<tauri::Theme> {
    db.conn
        .lock()
        .ok()
        .and_then(|conn| db::repo::get_app_settings(&conn).ok())
        .and_then(|settings| settings.get(THEME_SETTING_KEY).cloned())
        .and_then(|mode| theme_from_mode(&mode))
}

/// Whether macOS is set to dark mode, read from the user's global `AppleInterfaceStyle` preference (also kept
/// current by the Auto appearance). Neither `WebviewWindow::theme()` nor `NSApp.effectiveAppearance` can be
/// trusted here: windows are built before the application finishes launching, when the appearance is still
/// the default Aqua, and tao caches that value, so a dark system reported Light and the strip stayed white.
#[cfg(all(feature = "gui", target_os = "macos"))]
pub(crate) fn os_prefers_dark() -> bool {
    use objc2::msg_send;
    use objc2::rc::Retained;
    use objc2::runtime::AnyObject;
    use objc2_foundation::NSString;
    unsafe {
        let defaults: Option<Retained<AnyObject>> =
            msg_send![objc2::class!(NSUserDefaults), standardUserDefaults];
        let Some(defaults) = defaults else {
            return false;
        };
        let key = NSString::from_str("AppleInterfaceStyle");
        let style: Option<Retained<NSString>> = msg_send![&*defaults, stringForKey: &*key];
        style.is_some_and(|style| style.to_string() == "Dark")
    }
}

/// Brief `vela` CLI help invoked through a hidden shim argument so normal GUI startup stays quiet.
pub fn print_vela_help() {
    println!("usage: vela <project-path>\n\nOpen a project in VelaTerm, or switch to it if it is already open.");
}

/// Parse `--open-project <path>` or a development-friendly positional project path while ignoring
/// unrelated GUI/platform arguments to preserve prior startup behavior.
pub fn open_project_from_args(args: &[String], cwd: &Path) -> Result<Option<PathBuf>, String> {
    let raw = match args.get(1).map(String::as_str) {
        Some("--open-project") => {
            if args.len() != 3 {
                return Err(
                    "expected exactly one project path\nusage: vela <project-path>".to_string(),
                );
            }
            &args[2]
        }
        Some(first) if !first.starts_with('-') && args.len() == 2 => &args[1],
        _ => return Ok(None),
    };
    let input = PathBuf::from(raw);
    let joined = if input.is_absolute() {
        input
    } else {
        cwd.join(input)
    };
    if !joined.is_dir() {
        return Err(format!("directory does not exist: {}", joined.display()));
    }
    joined
        .canonicalize()
        .map(Some)
        .map_err(|e| format!("cannot resolve project path {}: {e}", joined.display()))
}

#[cfg(all(feature = "gui", not(debug_assertions)))]
fn queue_open_project(app: &tauri::AppHandle, args: &[String], cwd: &str) {
    use tauri::Emitter;
    let Ok(Some(path)) = open_project_from_args(args, Path::new(cwd)) else {
        return;
    };
    if let Some(pending) = app.try_state::<PendingOpenProject>() {
        *pending.0.lock().unwrap() = Some(path.to_string_lossy().into_owned());
    }
    let _ = app.emit("open-project://request", ());
}

/// Request from a remote-context window for the local backend to relay a native notification.
#[cfg(feature = "gui")]
#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
#[allow(dead_code)] // window_label/session_id are used only by the native notification channels.
struct RemoteNotify {
    window_label: String,
    session_id: String,
    title: String,
    body: String,
    /// Whether to play the system alert sound. Absent in older frontends, which default to silent.
    #[serde(default)]
    sound: bool,
}

/// Hidden Codex notify entry point that forwards event JSON to the local hook service and exits.
/// `--notify` accepts an explicit URL; `--notify-env` reads VLX_CODEX_NOTIFY_URL so static config can
/// use a runtime port/token.
pub fn run_notify(args: &[String]) {
    let mode = args.get(1).map(String::as_str).unwrap_or("");
    let (url, body) = match mode {
        "--notify" => (
            args.get(2).cloned().unwrap_or_default(),
            args.get(3).cloned().unwrap_or_default(),
        ),
        "--notify-env" => {
            if agent::hook_bridge::is_chat_session() {
                return;
            }
            (
                std::env::var(agent::inject::CODEX_NOTIFY_URL_ENV).unwrap_or_default(),
                args.get(2).cloned().unwrap_or_default(),
            )
        }
        _ => return,
    };
    if !url.is_empty() {
        agent::server::forward_notify(&url, &body);
    }
}

/// Hidden Codex lifecycle-hook entry that forwards stdin JSON to this session's local hook service:
/// `vlx-term --codex-hook <ready|working|tool|asking|waiting>`.
///
/// `working` marks the start of a turn (UserPromptSubmit) and always applies, while `tool` marks
/// mid-turn activity (PreToolUse) that the hook service may drop when it arrives after the turn ended.
///
/// Build the URL from PTY-injected environment variables rather than hook configuration, avoiding
/// per-session definitions/token leakage. Missing variables or invalid states are silent no-ops;
/// forwarding never emits output or affects Codex.
pub fn run_codex_hook(args: &[String]) -> ! {
    let event = args.get(2).and_then(|state| match state.as_str() {
        "ready" => Some("codex_ready"),
        "working" => Some("codex_working"),
        "tool" => Some("codex_tool"),
        "asking" => Some("codex_asking"),
        "waiting" => Some("codex_waiting"),
        _ => None,
    });
    agent::hook_bridge::run_allowing_empty_eof(
        event,
        &["codex_ready", "codex_working", "codex_tool", "codex_asking", "codex_waiting"],
        b"",
    )
}

/// Hidden Cursor status hook. Completes before GUI, database, or service initialization.
pub fn run_cursor_hook(args: &[String]) -> ! {
    agent::cursor::run(args)
}

/// Hidden `--agent-hook <agent> <event>` status bridge for Crush, Kiro, Antigravity, Copilot, Kimi, and ZCode. Their hook
/// configurations call this executable directly instead of a shell or PowerShell script.
pub fn run_agent_hook(args: &[String]) -> ! {
    agent::hook_bridge::run_agent(args)
}

/// Hidden Grok lifecycle-hook entry. Static `~/.grok/hooks/vlx-term.json` commands call this
/// executable, while all dynamic callback values remain scoped to the managed Grok process.
pub fn run_grok_hook(args: &[String]) -> ! {
    agent::hook_bridge::run_allowing_empty_eof(
        args.get(2).map(String::as_str),
        &["boot", "working", "asking", "waiting", "idle"],
        b"",
    )
}

/// Hidden `--spawn` entry used by the PATH `vspawn` shim. POST injected session data to `/spawn`,
/// return its exit code, and never launch the GUI.
pub fn run_spawn(args: &[String]) -> ! {
    agent::cli_client::run_spawn(args)
}

pub fn run_tell(args: &[String]) -> ! {
    agent::tell::run_cli(args)
}

/// `vapp`: lets a session's agent operate VelaTerm, with each action confirmed by the user.
pub fn run_app(args: &[String]) -> ! {
    agent::app_cli::run_cli(args)
}

/// `vcron`: manage built-in scheduled tasks (shell commands and native Chat agent runs).
pub fn run_cron(args: &[String]) -> ! {
    scheduler::cli::run_cli(args)
}

pub fn run_flow(args: &[String]) -> ! {
    agent::plan_execute::run_cli(args)
}

/// Hidden `--view <file|URL>` entry used by `vopen`; POST `/view` to open a center-pane tab, then exit.
pub fn run_view(args: &[String]) -> ! {
    agent::cli_client::run_view(args)
}

/// Hidden `--refer` entry used by the PATH `vrefer` shim. POST `/refer` to read another session's
/// conversation, print the window it returns, and exit without launching the GUI.
pub fn run_refer(args: &[String]) -> ! {
    agent::cli_client::run_refer(args)
}

/// Hidden `--search` entry used by the PATH `vsearch` shim. POST `/search` to run the cross-session
/// full-text search, print its hits, and exit without launching the GUI.
pub fn run_search(args: &[String]) -> ! {
    agent::cli_client::run_search(args)
}

/// Retired `--orch` entry: explain the replacement to older command wrappers.
pub fn run_orch(args: &[String]) -> ! {
    agent::cli_client::run_orch(args)
}

/// Hidden `--stat` entry used by the PATH `vstat` shim. POST `/stat` for session status, optionally
/// blocking until it changes, print it, and exit.
pub fn run_stat(args: &[String]) -> ! {
    agent::cli_client::run_stat(args)
}

/// Hidden `--self` entry used by the PATH `vself` shim. POST `/whoami` to report this session's own
/// identity and the chain of sessions that spawned it, then exit without launching the GUI.
pub fn run_self(args: &[String]) -> ! {
    agent::cli_client::run_self(args)
}

/// Hidden `--run` entry used by the PATH `vrun` shim. Start a long-running command, wait for it, and
/// exit when it does, so the caller is woken by its own command returning.
pub fn run_wait(args: &[String]) -> ! {
    agent::run_wait::run(args)
}

pub fn run_knowledge(args: &[String]) -> ! {
    knowledge::agent::run(args)
}

pub fn run_plugin_cli(args: &[String]) -> ! {
    plugins::cli_bridge::run_cli(args)
}

/// Build-time Git commit, or unknown, used by --version and SSH remote version pinning.
pub const GIT_COMMIT: &str = match option_env!("VLX_GIT_COMMIT") {
    Some(c) => c,
    None => "unknown",
};

/// Binary semver from Cargo.toml.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");

/// Hidden helper process for the paste gate: reads the clipboard and exits. See `clipboard_gate`.
#[cfg(all(feature = "gui", target_os = "macos"))]
pub fn run_clipboard_probe() {
    clipboard_gate::run_probe();
}

/// Print stable version/commit output for --version/-V and exit without windows or services.
///
/// SSH provisioning parses line one as `velaterm <semver>` and line two as `commit: <hash>` to decide
/// binary reuse. Keep this format stable unless the remote parser changes with it.
pub fn print_version() {
    use std::io::Write;
    let mut out = std::io::stdout().lock();
    let _ = writeln!(out, "velaterm {VERSION}");
    let _ = writeln!(out, "commit: {GIT_COMMIT}");
}

/// Send a session-aware native notification and return whether the platform handled it. macOS uses
/// UNUserNotificationCenter, Windows uses WinRT toast, Linux uses the freedesktop service, and
/// other/unsupported builds return false for frontend plugin fallback.
#[cfg(feature = "gui")]
#[tauri::command]
fn native_notify(
    window: tauri::WebviewWindow,
    session_id: String,
    title: String,
    body: String,
    sound: bool,
) -> bool {
    // macOS posts this straight to UNUserNotificationCenter from the UI thread; Windows hands the toast to
    // the main thread itself. Either way a delay here is a delay for the whole window.
    let _slow = crate::diagnostics::Slow::new(
        "ui_thread_slow",
        crate::commands::UI_THREAD_REPORT_THRESHOLD,
        serde_json::json!({"command":"native_notify"}),
    );
    #[cfg(target_os = "macos")]
    {
        let _ = sound; // macOS uses the system default notification sound.
        notify_native::send(window.label(), &session_id, &title, &body)
    }
    #[cfg(target_os = "windows")]
    {
        notify_win::send(
            window.app_handle().clone(),
            window.label().to_string(),
            session_id,
            title,
            body,
            sound,
        )
    }
    #[cfg(target_os = "linux")]
    {
        notify_linux::send(
            window.app_handle(),
            window.label().to_string(),
            session_id,
            title,
            body,
            sound,
        )
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        let _ = (window, session_id, title, body, sound);
        false
    }
}

/// Return actual macOS notification authorization status, or unsupported outside a bundled macOS app.
#[cfg(feature = "gui")]
#[tauri::command]
fn native_notify_auth_status() -> String {
    #[cfg(target_os = "macos")]
    {
        notify_native::authorization_status()
    }
    #[cfg(not(target_os = "macos"))]
    {
        "unsupported".to_string()
    }
}

/// Request macOS notification permission and return authorization; non-macOS returns false.
#[cfg(feature = "gui")]
///
/// Runs on the blocking pool: the macOS call waits for the user to answer the permission dialog, up to
/// a minute. On the main thread that freezes every window until they click.
#[tauri::command]
async fn native_notify_request_auth() -> bool {
    #[cfg(target_os = "macos")]
    {
        tauri::async_runtime::spawn_blocking(notify_native::request_authorization)
            .await
            .unwrap_or(false)
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

/// Disable macOS smart quotes/dashes for this app before any WebView exists. Otherwise `--model`
/// can become an em-dash option that the CLI cannot recognize. App-level defaults do not affect the system.
#[cfg(all(feature = "gui", target_os = "macos"))]
fn disable_smart_substitutions() {
    use objc2::runtime::AnyObject;
    use objc2::{class, msg_send};
    use objc2_foundation::NSString;
    unsafe {
        let defaults: *mut AnyObject = msg_send![class!(NSUserDefaults), standardUserDefaults];
        for key in [
            "NSAutomaticDashSubstitutionEnabled",
            "NSAutomaticQuoteSubstitutionEnabled",
        ] {
            let ns_key = NSString::from_str(key);
            let _: () = msg_send![defaults, setBool: false, forKey: &*ns_key];
        }
    }
}

/// Register the Windows AppUserModelId under HKCU so release builds can display toasts.
///
/// Windows requires registered AppUserModelID identity, normally supplied by an installer shortcut.
/// The no-bundle release copies only a bare executable, so its unregistered toasts were silently dropped;
/// development worked only because an older installer left a registered shortcut.
///
/// A DisplayName under the per-identifier AppUserModelId registry key provides minimal identity without
/// an installer. Registration is idempotent and failure is nonfatal, affecting notifications only.
#[cfg(all(feature = "gui", windows))]
fn register_aumid_for_notifications(identifier: &str, display_name: &str) {
    let path = format!(r"Software\Classes\AppUserModelId\{identifier}");
    let result = windows_registry::CURRENT_USER
        .create(&path)
        .and_then(|key| key.set_string("DisplayName", display_name));
    if let Err(e) = result {
        crate::diagnostic_warn!(
            "failed to register AppUserModelId (Windows toast notifications may not show): {e}"
        );
    }
}

/// app_settings/localStorage key for cross-shell automatic pasted-image cleanup, enabled by default.
const CLEAN_PASTED_IMAGES_KEY: &str = "vlx-clean-images";

/// Read pasted-image cleanup: only explicit `0` disables it; missing/unreadable values default enabled.
fn pasted_image_cleanup_enabled(db: &Db) -> bool {
    let Ok(conn) = db.conn.lock() else {
        return true;
    };
    match db::repo::get_app_settings(&conn) {
        Ok(map) => map.get(CLEAN_PASTED_IMAGES_KEY).map(String::as_str) != Some("0"),
        Err(_) => true,
    }
}

pub(crate) fn pasted_image_cleanup_for_cli(db: &Db) -> bool {
    pasted_image_cleanup_enabled(db)
}

/// Desktop GUI entry that builds the Tauri app; absent from the minimal server.
#[cfg(feature = "gui")]
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run(initial_open_project: Option<PathBuf>) {
    // Disable macOS smart punctuation before creating any WebView.
    #[cfg(target_os = "macos")]
    disable_smart_substitutions();

    #[cfg(debug_assertions)]
    let builder = tauri::Builder::default();
    #[cfg(not(debug_assertions))]
    let builder =
        tauri::Builder::default().plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            queue_open_project(app, &args, &cwd);
            // Launching again brings up the main window, opening a new one after the user closed it.
            open_main_window(app);
        }));
    // Release builds use one GUI instance; development permits parallel worktree instances. Register
    // the single-instance plugin first so argv/cwd forwarding is reliable.
    run_with_builder(builder, initial_open_project)
}

#[cfg(feature = "gui")]
fn run_with_builder(builder: tauri::Builder<tauri::Wry>, initial_open_project: Option<PathBuf>) {
    builder
        // The default click script also runs in external child WebViews: it cancels target=_blank
        // before their native popup handler runs, then fails the remote page's opener permission check.
        // Application pages install their own link handler in main.tsx; browser tabs use on_new_window.
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .plugin(fonts::plugin())
        // Dropping a file where the page does not take it must never navigate a window to that file.
        .plugin(native_drop::nav_guard())
        .plugin(local_download::plugin())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        // Desktop updater checks latest.json and installs signed packages; process supports relaunch.
        // Endpoint/key live in tauri.conf.json, and release.sh enables artifacts only with a signing key.
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        // System-wide screenshot hotkey; the accelerator is registered in setup from app_settings.
        .plugin(screenshot::plugin())
        // Artifact previews: a sandboxed iframe loads vlxart://localhost/<grant>/<path>, which Windows exposes as
        // http(s)://vlxart.localhost. Files are read on the blocking pool, never on the main thread.
        .register_asynchronous_uri_scheme_protocol("vlxart", |_ctx, request, responder| {
            let path = request.uri().path().trim_start_matches('/').to_string();
            tauri::async_runtime::spawn_blocking(move || {
                let served = artifact::serve(&path);
                let mut response = tauri::http::Response::builder().status(served.status);
                for (name, value) in served.headers {
                    response = response.header(name, value);
                }
                match response.body(served.body) {
                    Ok(response) => responder.respond(response),
                    Err(_) => responder.respond(tauri::http::Response::builder().status(500).body(Vec::new()).unwrap()),
                }
            });
        })
        // Media playback: `<video>` / `<audio>` elements load vlxmedia://localhost/<grant>/<name> with byte-range
        // support so seeking works and large files never materialize in memory.
        .register_asynchronous_uri_scheme_protocol("vlxmedia", |_ctx, request, responder| {
            let path = request.uri().path().trim_start_matches('/').to_string();
            let head_only = request.method() == tauri::http::Method::HEAD;
            let range = request
                .headers()
                .get("range")
                .and_then(|v| v.to_str().ok())
                .map(str::to_string);
            tauri::async_runtime::spawn_blocking(move || {
                let served = media::serve_scheme(&path, head_only, range.as_deref());
                let mut response = tauri::http::Response::builder().status(served.status);
                for (name, value) in served.headers {
                    response = response.header(name, value);
                }
                match response.body(served.body) {
                    Ok(response) => responder.respond(response),
                    Err(_) => responder.respond(tauri::http::Response::builder().status(500).body(Vec::new()).unwrap()),
                }
            });
        })
        .manage(screenshot::ScreenshotState::default())
        .manage(PtyManager::new())
        .manage(agent::chat::engine::ChatManager::new())
        .manage(plugins::PluginManager::new())
        .manage(WebServer::new())
        .manage(web::local_link::LocalLinkServer::new())
        .manage(browser::BrowserManager::new())
        .manage(QuitState::default())
        .manage(NativeTheme::default())
        .manage(window_badge::WindowBadgeState::default())
        .manage(PendingOpenProject(std::sync::Mutex::new(
            initial_open_project.map(|p| p.to_string_lossy().into_owned()),
        )))
        .setup(|app| {
            // Main and connection windows share a work-area-aware native startup frame on every platform.
            if let Some(win) = app.get_webview_window("main") {
                window_layout::apply(&win);
            }

            // DevTools open on demand from the development title-bar action, or at startup when
            // VLX_DEV_DEVTOOLS=1 is set for a development build (used for profiling sessions).
            #[cfg(debug_assertions)]
            if std::env::var("VLX_DEV_DEVTOOLS").is_ok_and(|v| v == "1") {
                if let Some(win) = app.get_webview_window("main") {
                    win.open_devtools();
                }
            }

            // Replace the macOS default menu without native close_window so Cmd+W reaches the WebView's
            // split/tab close handler. Preserve essential copy/paste/quit/minimize/fullscreen actions.
            #[cfg(target_os = "macos")]
            {
                use tauri::menu::{
                    AboutMetadataBuilder, MenuBuilder, MenuItemBuilder, SubmenuBuilder,
                };
                let app_name = app.package_info().name.clone();
                // Custom update/settings items emit menu://action. Native About displays icon/version and
                // attribution; explicitly supply package version so metadata cannot suppress it.
                let about_meta = AboutMetadataBuilder::new()
                    .version(Some(app.package_info().version.to_string()))
                    .copyright(Some("A product by VLINX"))
                    .build();
                let check_update_item =
                    MenuItemBuilder::with_id("check-update", "Check for Updates…").build(app)?;
                let settings_item = MenuItemBuilder::with_id("settings", "Settings…")
                    .accelerator("CmdOrCtrl+,")
                    .build(app)?;
                // Manual way out of a Dock badge that outlived what raised it: an unread marker for a
                // session that is gone, or a spawn card whose window closed before anyone answered it.
                let clear_badges_item =
                    MenuItemBuilder::with_id("clear-badges", "Clear Notification Badges")
                        .build(app)?;
                let install_vela_item = MenuItemBuilder::with_id(
                    "install-vela-command",
                    "Install 'vela' Command in PATH…",
                )
                .enabled(!cfg!(debug_assertions))
                .build(app)?;
                let uninstall_vela_item = MenuItemBuilder::with_id(
                    "uninstall-vela-command",
                    "Uninstall 'vela' Command from PATH…",
                )
                .enabled(!cfg!(debug_assertions))
                .build(app)?;
                // VS Code's New Window: the way back to the main window while remote windows hold the screen,
                // when a Dock click only activates them.
                let main_window_item =
                    MenuItemBuilder::with_id("open-main-window", "Open Main Window").build(app)?;
                let quit_item = MenuItemBuilder::with_id("quit", format!("Quit {app_name}"))
                    .accelerator("CmdOrCtrl+Q")
                    .build(app)?;
                let app_menu = SubmenuBuilder::new(app, &app_name)
                    .about(Some(about_meta))
                    .item(&check_update_item)
                    .separator()
                    .item(&main_window_item)
                    .item(&settings_item)
                    .item(&clear_badges_item)
                    .separator()
                    .item(&install_vela_item)
                    .item(&uninstall_vela_item)
                    .separator()
                    // Omit the rarely useful macOS Services submenu to reduce terminal-menu noise.
                    .hide()
                    .hide_others()
                    .separator()
                    // A custom Quit item instead of the predefined one: the predefined item sends AppKit's
                    // `terminate:`, which kills the process without producing a Tauri `ExitRequested` event, so
                    // Cmd+Q used to bypass the confirmation dialog entirely.
                    .item(&quit_item)
                    .build()?;
                // Omit native undo/redo so Cmd+Z/Cmd+Shift+Z reach CodeMirror/ProseMirror's JS histories;
                // NSApplication would otherwise consume them while native WebView undo cannot control those
                // editors. Keep cut/copy/paste/select-all because WebKit translates them into DOM events.
                // Paste is a custom item so a stalled clipboard source cannot freeze the main thread; see
                // clipboard_gate.
                let paste_item = MenuItemBuilder::with_id("paste", "Paste")
                    .accelerator("CmdOrCtrl+V")
                    .build(app)?;
                let edit_menu = SubmenuBuilder::new(app, "Edit")
                    .cut()
                    .copy()
                    .item(&paste_item)
                    .select_all()
                    .build()?;
                // Register terminal split accelerators with AppKit as well as the frontend keydown
                // listener. WKWebView can consume browser-reserved key equivalents such as Cmd+Shift+D
                // before JavaScript sees them; native menu actions make both split directions reliable.
                let split_right_item = MenuItemBuilder::with_id("split-right", "Split Right")
                    .accelerator("CmdOrCtrl+D")
                    .build(app)?;
                let split_down_item = MenuItemBuilder::with_id("split-down", "Split Down")
                    .accelerator("CmdOrCtrl+Shift+D")
                    .build(app)?;
                let terminal_menu = SubmenuBuilder::new(app, "Terminal")
                    .item(&split_right_item)
                    .item(&split_down_item)
                    .build()?;
                // Omit redundant View/Window menus; title-bar controls remain. Help items open the website,
                // feedback page, or emit the shared frontend share action.
                let visit_website_item =
                    MenuItemBuilder::with_id("visit-website", "Visit Website").build(app)?;
                let send_feedback_item =
                    MenuItemBuilder::with_id("send-feedback", "Send Feedback…").build(app)?;
                let share_item =
                    MenuItemBuilder::with_id("share", "❤️ Share us…").build(app)?;
                let help_menu = SubmenuBuilder::new(app, "Help")
                    .item(&visit_website_item)
                    .item(&send_feedback_item)
                    .separator()
                    .item(&share_item)
                    .build()?;
                let menu = MenuBuilder::new(app)
                    .items(&[&app_menu, &edit_menu, &terminal_menu, &help_menu])
                    .build()?;
                app.set_menu(menu)?;
                // Emit custom item IDs to frontend onMenuAction; the system handles predefined items.
                app.on_menu_event(move |app_handle, event| {
                    use tauri_plugin_opener::OpenerExt;
                    let id = event.id().0.as_str();
                    match id {
                        "paste" => {
                            let window = app_handle
                                .get_focused_window()
                                .map(|window| window.label().to_string());
                            clipboard_gate::request_paste(app_handle, window);
                        }
                        // Forward custom application and terminal commands to the frontend.
                        "settings"
                        | "check-update"
                        | "share"
                        | "clear-badges"
                        | "split-right"
                        | "split-down" => {
                            let focused = app_handle.get_focused_window();
                            let _ = native_menu::dispatch(
                                app_handle,
                                focused.as_ref().map(|window| window.label()),
                                id,
                            );
                        }
                        // Like VS Code, install/remove the PATH shim only on explicit user action and
                        // report its exact destination or conflict in a native dialog. macOS waits on
                        // the administrator authorization prompt here, so keep the work off the main
                        // thread; the dialog plugin dispatches its own UI back to the main thread.
                        "install-vela-command" | "uninstall-vela-command" => {
                            use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
                            let installing = id == "install-vela-command";
                            let handle = app_handle.clone();
                            tauri::async_runtime::spawn_blocking(move || {
                                let result = if installing {
                                    agent::spawn_cli::install_user_cli()
                                } else {
                                    agent::spawn_cli::uninstall_user_cli()
                                };
                                let (message, kind) = match result {
                                    Ok(status) if status.installed && installing => (
                                        format!(
                                            "The 'vela' command is ready at:\n{}\n\nRun: vela <project-path>",
                                            status.path.as_deref().unwrap_or("PATH")
                                        ),
                                        MessageDialogKind::Info,
                                    ),
                                    Ok(status) if status.installed => (
                                        "Uninstall was cancelled.".to_string(),
                                        MessageDialogKind::Info,
                                    ),
                                    Ok(status) if status.conflict.is_some() => (
                                        format!(
                                            "A different 'vela' command remains at:\n{}\n\nVelaTerm did not modify it.",
                                            status.conflict.as_deref().unwrap_or("PATH")
                                        ),
                                        MessageDialogKind::Warning,
                                    ),
                                    Ok(_) if installing => (
                                        "Install was cancelled.".to_string(),
                                        MessageDialogKind::Info,
                                    ),
                                    Ok(_) => (
                                        "The VelaTerm-managed 'vela' command was removed from PATH."
                                            .to_string(),
                                        MessageDialogKind::Info,
                                    ),
                                    Err(e) => (e.to_string(), MessageDialogKind::Error),
                                };
                                handle
                                    .dialog()
                                    .message(message)
                                    .title(if installing {
                                        "Install 'vela' Command"
                                    } else {
                                        "Uninstall 'vela' Command"
                                    })
                                    .kind(kind)
                                    .show(|_| {});
                            });
                        }
                        // Route Cmd+Q through the same confirmation as a window close.
                        "quit" => {
                            request_quit_confirmation(app_handle);
                        }
                        "open-main-window" => open_main_window(app_handle),
                        // Open help URLs directly through the Rust-side opener.
                        "visit-website" => {
                            let _ = app_handle
                                .opener()
                                .open_url(server_region::current().site_origin(), None::<&str>);
                        }
                        "send-feedback" => {
                            let _ = app_handle
                                .opener()
                                .open_url(format!("{}/feedback", server_region::current().site_origin()), None::<&str>);
                        }
                        _ => {}
                    }
                });
                install_macos_dock_menu(app.handle());
                macos_activity::disable_app_nap();
            }

            // Register the Windows AppUserModelId so bare no-bundle releases can display toasts.
            #[cfg(windows)]
            register_aumid_for_notifications(&app.config().identifier, &app.package_info().name);
            // Remove installers left by earlier updates (background thread; Windows only).
            updater_win::cleanup_leftovers(app.handle());

            // Store the database under the application data directory.
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("failed to get app data dir: {e}"))?;
            std::fs::create_dir_all(&data_dir)
                .map_err(|e| format!("failed to create data dir: {e}"))?;
            // Record data_dir so Windows SSH connections and Git Bash lookups resolve full installations.
            ssh_remote::set_data_dir(data_dir.clone());
            agent::gitbash::set_data_dir(data_dir.clone());
            diagnostics::init(&data_dir, VERSION);
            let db = Db::open(&data_dir.join("vlx-term.db"))?;
            db::system_collections::ensure(&db.conn.lock().unwrap())?;
            server_region::load(&db);
            net_proxy::load(&db);

            // When cleanup is enabled, remove pasted images older than 24h left by crashes. Normal exit
            // removes this process's files precisely; disabling the setting skips both paths.
            if pasted_image_cleanup_enabled(&db) {
                let swept =
                    files::sweep_stale_pasted_images(std::time::Duration::from_secs(24 * 60 * 60));
                if swept > 0 {
                    crate::diagnostic_warn!("startup sweep: removed {swept} stale pasted temp image(s)");
                }
            }
            // The main window is created hidden so it can be sized, centered, and given the appearance and
            // frame color of the persisted scheme before its first painted frame. Showing it here also covers
            // the other platforms, which previously appeared before setup ran.
            #[cfg(target_os = "macos")]
            let (startup_theme, frame_is_dark) = {
                let theme = startup_theme_mode(&db);
                if let Some(state) = app.try_state::<NativeTheme>() {
                    *state.0.lock().unwrap() = theme;
                }
                let dark = resolve_macos_frame_dark(theme, None, None, os_prefers_dark);
                (theme, dark)
            };
            app.manage(db);
            screenshot::init(app.handle());

            if let Some(win) = app.get_webview_window("main") {
                #[cfg(target_os = "macos")]
                apply_window_frame(&win, startup_theme, frame_is_dark);
                #[cfg(not(target_os = "macos"))]
                let _ = win.set_decorations(false);
                let _ = win.show();
            }

            // Extract bundled terminal commands into data_dir/bin, which PTY sessions prepend to PATH.
            // Failure is nonfatal and only disables those commands.
            if let Err(e) = agent::spawn_cli::install(&data_dir) {
                crate::diagnostic_warn!("failed to install built-in command shims (vspawn / vopen etc. will be unavailable): {e}");
            }
            // Release builds auto-install the shell command on Windows/Linux; macOS requires explicit action.
            #[cfg(all(not(debug_assertions), not(target_os = "macos")))]
            match agent::spawn_cli::install_user_cli() {
                Ok(status) => println!(
                    "vela command ready: {}",
                    status.path.as_deref().unwrap_or("PATH")
                ),
                Err(e) => crate::diagnostic_warn!("failed to install vela command in PATH: {e}"),
            }
            // Refresh bundled skills in both Claude/Codex user directories on every version.
            agent::spawn_cli::refresh_installed_skills();

            // On Windows, register the bundled minimal Git Bash tree beside the executable and use it
            // in place. Avoid the former ~326 MB copy into data_dir and Defender scan on every variant
            // switch. Failure falls back to PowerShell/system Git Bash.
            #[cfg(windows)]
            {
                match app
                    .path()
                    .resolve("resources/gitbash", tauri::path::BaseDirectory::Resource)
                {
                    Ok(dir) => agent::gitbash::set_bundled_dir(dir),
                    Err(e) => crate::diagnostic_warn!("failed to resolve Git Bash resource path (falling back to PowerShell): {e}"),
                }
                // Load the bundled ConPTY before the first PTY so TUI mouse modes reach the terminal.
                match app
                    .path()
                    .resolve("resources/conpty", tauri::path::BaseDirectory::Resource)
                {
                    Ok(dir) => pty::conpty_win::preload(&dir),
                    Err(e) => crate::diagnostic_warn!("failed to resolve ConPTY resource path (using the system console host): {e}"),
                }
                // Best-effort background cleanup removes obsolete gitbash-min and staging trees only;
                // never touch the still-used on-demand gitbash-full cache.
                let stale = data_dir.join("gitbash-min");
                let stale_staging = data_dir.join("gitbash-min.staging");
                if stale.exists() || stale_staging.exists() {
                    std::thread::spawn(move || {
                        if stale.exists() {
                            if let Err(e) = std::fs::remove_dir_all(&stale) {
                                crate::diagnostic_warn!(
                                    "failed to remove legacy gitbash-min copy ({}): {e}",
                                    stale.display()
                                );
                            }
                        }
                        let _ = std::fs::remove_dir_all(&stale_staging);
                    });
                }
            }

            // Extract the OpenCode status bridge and inject its path at launch. Failure merely falls
            // back to screen-based status detection.
            if let Err(e) = agent::opencode::install(&data_dir) {
                crate::diagnostic_warn!("failed to install opencode plugin (opencode status will degrade to screen detection): {e}");
            }

            let app_ctx = AppCtx::Tauri(std::sync::Arc::new(app.handle().clone()));
            app.manage(app_ctx.clone());

            // Start the random-port/token loopback hook service for agent status callbacks.
            let hooks = HookServer::start(app_ctx.clone())?;
            app.manage(hooks);
            // Track `vrun` commands by session, including ones that outlived the previous run of the app.
            agent::runs::start(app_ctx.clone());
            session_state::sync_muted_from_db(&app_ctx);
            agent::plan_execute::sync_session_states(&app_ctx);
            let _ = mobile_push::start(&app_ctx);
            let _ = web::public_relay::start(&app_ctx);

            // Auto-start LAN remote access when the persisted enabled flag is set, restoring the state
            // from before the last quit (GitHub issue #15). On a thread because start() synchronously
            // preflights the port bind. Failures (e.g. port in use) are recorded on the WebServer and
            // shown in the remote-access panel — never fatal for app startup.
            {
                let ctx = app_ctx.clone();
                std::thread::spawn(move || {
                    match command_core::web_server_autostart(&ctx) {
                        Ok(Some(status)) => println!(
                            "remote access auto-started on port {}",
                            status.port.unwrap_or(0)
                        ),
                        Ok(None) => {}
                        Err(e) => crate::diagnostic_warn!("remote access auto-start failed: {e}"),
                    }
                });
            }

            // Start the local link: a loopback web service on a random port whose port and password are
            // recorded in the data directory, so an SSH mirror connection can attach to this very
            // process instead of a separate headless server (see `web::local_link`). On a thread because
            // start() preflights the port bind. Failure only loses SSH mirror attachment, never startup.
            {
                let handle = app.handle().clone();
                let ctx = app_ctx.clone();
                std::thread::spawn(move || {
                    let server = handle.state::<web::local_link::LocalLinkServer>();
                    match web::local_link::start(ctx, &server.0) {
                        Ok(port) => println!("local link listening on 127.0.0.1:{port}"),
                        Err(e) => crate::diagnostic_warn!("local link failed to start: {e}"),
                    }
                });
            }

            // Register bundled default plugins (e.g. slim vlx-audit) when packaged in Resources.
            if let Ok(dir) = app
                .path()
                .resolve("resources/bundled-plugins", tauri::path::BaseDirectory::Resource)
            {
                if dir.is_dir() {
                    plugins::set_bundled_plugins_dir(dir);
                }
            }

            // One background poller keeps the account-usage snapshot fresh for every session, window,
            // and browser client. It only touches providers whose account material exists on this
            // machine, and honours the usage settings live.
            agent::usage_store::start(app_ctx.clone());
            agent::managed::reclaim_on_startup(app_ctx.clone());
            app_ctx.plugins().start(app_ctx.clone());
            // Sends the continuation prompt to conversations waiting for a usage limit to reset.
            agent::chat::auto_continue::start(app_ctx.clone());
            scheduler::start(app_ctx.clone());
            agent::remote_model_catalog::start(app_ctx.clone());

            // Refresh the search index in the background so the first search only pays for what changed
            // since startup.
            search::warm_index(app_ctx.clone());
            memory::resume(&app_ctx);

            // Watch the event loop for stalls. Start it last so the one-off cost of the setup above is not
            // reported as a freeze, and keep it running for the process lifetime.
            stall::start(app.handle().clone());

            // Install macOS session-aware notification click handling; unsupported builds skip it.
            #[cfg(target_os = "macos")]
            notify_native::install(app.handle().clone());

            // Relay per-window pending counts to update each window's title and the summed Dock badge.
            window_badge::install_listener(app.handle());

            // Remote contexts cannot call native_notify directly, so relay vlx://remote-notify through
            // the backend with its window/session identity. Native channels target that window on click;
            // unsupported/failed delivery falls back to the official plugin.
            {
                let handle = app.handle().clone();
                app.listen_any("vlx://remote-notify", move |event| {
                    let Ok(p) = serde_json::from_str::<RemoteNotify>(event.payload()) else {
                        return;
                    };
                    #[cfg(target_os = "macos")]
                    let shown =
                        notify_native::send(&p.window_label, &p.session_id, &p.title, &p.body);
                    // Windows launch data encodes window/session so click handling targets the remote window.
                    #[cfg(target_os = "windows")]
                    let shown = notify_win::send(
                        handle.clone(),
                        p.window_label.clone(),
                        p.session_id.clone(),
                        p.title.clone(),
                        p.body.clone(),
                        p.sound,
                    );
                    #[cfg(target_os = "linux")]
                    let shown = notify_linux::send(
                        &handle,
                        p.window_label.clone(),
                        p.session_id.clone(),
                        p.title.clone(),
                        p.body.clone(),
                        p.sound,
                    );
                    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
                    let shown = false;
                    if !shown {
                        use tauri_plugin_notification::NotificationExt;
                        let _ = handle
                            .notification()
                            .builder()
                            .title(&p.title)
                            .body(&p.body)
                            .show();
                    }
                });
            }

            // Relay remote-window reconnect requests into a manual tunnel-monitor kick. It cuts the
            // automatic backoff short, retries after automatic recovery gives up, and ignores kicks while
            // the tunnel is healthy.
            app.listen_any("vlx://ssh-reconnect", move |event| {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) else {
                    return;
                };
                if let Some(session) = v.get("session").and_then(|s| s.as_str()) {
                    ssh_remote::kick_tunnel(session);
                }
            });

            // Restart a stopped remote headless vela-server in place for an open SSH window and deliver
            // the fresh auto-login password so the window silently re-authenticates without reopening.
            let restart_app = app.handle().clone();
            let restart_id = app.config().identifier.clone();
            app.listen_any("vlx://ssh-restart-server", move |event| {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) else {
                    return;
                };
                let Some(session) = v.get("session").and_then(|s| s.as_str()).map(str::to_owned) else {
                    return;
                };
                let app = restart_app.clone();
                let identifier = restart_id.clone();
                std::thread::spawn(move || {
                    use tauri::Emitter;
                    let _ = app.emit(
                        "ssh://tunnel-state",
                        serde_json::json!({ "session": session, "state": "reconnecting" }),
                    );
                    match ssh_remote::restart_remote_server(&session, &identifier) {
                        Ok((password, ports_snap)) => {
                            if let Some(ref snap) = ports_snap {
                                let _ = app.emit("ssh://ports-state", snap);
                            }
                            let _ = app.emit(
                                "ssh://tunnel-state",
                                serde_json::json!({
                                    "session": session,
                                    "state": "up",
                                    "password": password,
                                }),
                            );
                        }
                        Err(e) => {
                            crate::diagnostic_warn!("[ssh] remote server restart failed: {e}");
                            let _ = app.emit(
                                "ssh://tunnel-state",
                                serde_json::json!({ "session": session, "state": "server-stopped" }),
                            );
                        }
                    }
                });
            });

            // Remote windows cannot invoke local commands, so port forwarding requests arrive as events and
            // every request is answered with a full snapshot. Handling runs on a plain thread because it
            // performs blocking SSH I/O and may drop the last transport, which must not happen in async code.
            let ports_app = app.handle().clone();
            app.listen_any("vlx://ports-request", move |event| {
                let Ok(req) = serde_json::from_str::<ssh_ports::PortsRequest>(event.payload()) else {
                    return;
                };
                let app = ports_app.clone();
                std::thread::spawn(move || {
                    let Some(out) = ssh_ports::handle(req) else { return };
                    if let Some(lport) = out.open_lport {
                        use tauri_plugin_opener::OpenerExt;
                        let _ = app
                            .opener()
                            .open_url(format!("http://localhost:{lport}"), None::<&str>);
                    }
                    use tauri::Emitter;
                    let _ = app.emit("ssh://ports-state", &out.snapshot);
                });
            });

            let wsl_app = app.handle().clone();
            app.listen_any("vlx://wsl-reconnect", move |event| {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) else { return; };
                let Some(session) = v.get("session").and_then(|s| s.as_str()).map(str::to_owned) else { return; };
                let app = wsl_app.clone();
                std::thread::spawn(move || {
                    use tauri::Emitter;
                    let _ = app.emit("wsl://connection-state", serde_json::json!({"session":session,"state":"reconnecting"}));
                    let mut span = diagnostics::Span::new("wsl_reconnect", serde_json::json!({"sessionId":session}));
                    let result = wsl_remote::reconnect(&session);
                    span.finish(&result);
                    let _ = app.emit("wsl://connection-state", serde_json::json!({"session":session,"state":if result.is_ok() {"up"} else {"down"}}));
                });
            });

            // Handshake for localized SSH/WSL remote-window close confirmation (with 5 s native fallback).
            app.listen_any("vlx://remote-close-ack", move |event| {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) else { return; };
                if let Some(label) = v.get("windowLabel").and_then(|s| s.as_str()) {
                    commands::remote_close_ack(label);
                }
            });
            app.listen_any("vlx://remote-close-reply", move |event| {
                let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) else { return; };
                let Some(label) = v.get("windowLabel").and_then(|s| s.as_str()) else { return; };
                let action = v.get("action").and_then(|s| s.as_str()).unwrap_or("cancel");
                commands::remote_close_reply(label, action);
            });

            // DevTools are opened on demand rather than automatically in development.

            install_main_window_hooks(app.handle());

            // Neutralize the single-instance plugin's hidden message window. tauri-plugin-single-instance
            // 2.4.3 creates it 0x0 with WS_EX_LAYERED, then switches the style to WS_VISIBLE | WS_POPUP,
            // its comment claiming the LAYERED style keeps it off screen. It never calls
            // SetLayeredWindowAttributes or UpdateLayeredWindow, though, so the window carries no layer
            // attributes and is not actually transparent: Windows grows the zero-sized popup to its
            // minimum and it occasionally paints as a small square during cold start (issue #26 section 7).
            // Supplying the missing alpha finishes what upstream intended and leaves WS_VISIBLE in place,
            // which upstream wants for message delivery. The plugin is registered only in release builds,
            // matching a defect never seen during development. Upstream 2.4.3 is the newest release, so
            // there is nothing to upgrade to; revisit if a later version sets the attributes itself.
            #[cfg(all(target_os = "windows", not(debug_assertions)))]
            {
                use std::os::windows::ffi::OsStrExt;
                use windows::core::PCWSTR;
                use windows::Win32::Foundation::COLORREF;
                use windows::Win32::UI::WindowsAndMessaging::{
                    FindWindowW, SetLayeredWindowAttributes, LWA_ALPHA,
                };
                // The plugin derives both names from the bundle identifier: `{id}-sic` for the window class
                // and `{id}-siw` for the window (platform_impl/windows.rs). The `semver` feature would add a
                // version suffix; it is not enabled here.
                let id = app.config().identifier.clone();
                let wide = |s: String| -> Vec<u16> {
                    std::ffi::OsStr::new(&s)
                        .encode_wide()
                        .chain(std::iter::once(0))
                        .collect()
                };
                let class = wide(format!("{id}-sic"));
                let name = wide(format!("{id}-siw"));
                // SAFETY: this setup hook runs on the main thread once the event loop is ready, so the
                // plugin has already created its window; both names are NUL-terminated and outlive the
                // call, and a missing window surfaces as an Err rather than a null handle.
                unsafe {
                    match FindWindowW(PCWSTR(class.as_ptr()), PCWSTR(name.as_ptr())) {
                        Ok(hwnd) => {
                            let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 0, LWA_ALPHA);
                        }
                        Err(e) => crate::diagnostic_warn!("single-instance helper window not found: {e}"),
                    }
                }
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // Most desktop data commands use this single spawn_blocking dispatch entry; adding a web
            // dispatch command automatically covers desktop too.
            commands::desktop_call,
            // Windows final update step: download through the plugin, install from VelaTerm's own folder.
            updater_win::updater_install_windows,
            // Windows: a portable copy (no uninstall.exe beside the exe) is updated from the download page.
            updater_win::updater_windows_portable,
            // Update check that honors the selected server region (velaterm.com or velaterm.cn).
            updater_check::updater_check,
            commands::record_split_trace,
            commands::take_open_project_request,
            commands::quit_prompt_ack,
            commands::confirm_quit,
            commands::cancel_quit,
            commands::vela_command_status,
            commands::install_vela_command,
            commands::uninstall_vela_command,
            // Commands below require direct native/specialized channels and bypass desktop_call:
            // 1) PTY spawn Channel, hot-path write/resize, and direct teardown kill.
            commands::pty_spawn,
            commands::pty_write,
            commands::pty_resize,
            commands::pty_kill,
            // 2) Binary/persistence channels, Git Bash, and shell detection.
            commands::get_session_cwd,
            commands::list_shells,
            commands::agent_install_recipe,
            commands::gitbash_status,
            commands::download_full_gitbash,
            commands::read_recording,
            commands::clipboard_read_image,
            commands::save_pasted_image,
            commands::save_doc_image,
            // 3) Remote-access host management that owns live WebServer state.
            commands::web_pairing_create,
            commands::web_devices_list,
            commands::web_device_revoke,
            // 4) Main-thread windows and developer tools.
            commands::open_remote_window,
            commands::open_account_remote_window,
            commands::probe_remote_fingerprint,
            commands::url_trust_fingerprint,
            commands::open_devtools,
            commands::set_native_theme,
            commands::get_titlebar_chrome,
            // Desktop-only SSH connection, provisioning, serve, forwarding, and auto-login.
            commands::ssh_probe_host,
            commands::ssh_trust_host,
            commands::ssh_connect,
            commands::wsl_connect,
            commands::connect_cancel,
            commands::ssh_disconnect,
            // 5) Desktop-only built-in browser tabs.
            browser::browser_open,
            browser::browser_navigate,
            browser::browser_back,
            browser::browser_forward,
            browser::browser_reload,
            browser::browser_stop,
            browser::browser_set_bounds,
            browser::browser_set_visible,
            browser::browser_close,
            // 6) Paths of files dropped from the OS file manager, read from the platform drag channel.
            native_drop::take_dropped_paths,
            clipboard_gate::clipboard_wait_ready,
            // Desktop-only screenshots: global hotkey settings and the annotation overlay window.
            screenshot::screenshot_shortcut_get,
            screenshot::screenshot_shortcut_set,
            screenshot::screenshot_start,
            screenshot::screenshot_frame,
            screenshot::screenshot_pending,
            screenshot::screenshot_ready,
            screenshot::screenshot_close,
            screenshot::screenshot_copy,
            screenshot::screenshot_save,
            // 7) macOS native notifications invoked directly from notify.ts.
            native_notify,
            native_notify_auth_status,
            native_notify_request_auth,
        ])
        .build(tauri_context())
        .expect("error while building tauri application")
        .run({
            use std::sync::atomic::Ordering;
            move |app, event| {
                // Drop destroyed windows from the per-window badge table on every platform so closed
                // windows immediately stop contributing to the summed Dock/taskbar badge.
                if let tauri::RunEvent::WindowEvent {
                    label,
                    event: tauri::WindowEvent::Destroyed,
                    ..
                } = &event
                {
                    window_badge::remove(app, label);
                }

                match &event {
                    tauri::RunEvent::ExitRequested { code: None, api, .. }
                        if !app.state::<QuitState>().confirmed.load(Ordering::SeqCst) =>
                    {
                        if app.get_webview_window("main").is_some() {
                            api.prevent_exit();
                            request_quit_confirmation(app);
                        } else if cfg!(target_os = "macos") {
                            // The last window closed: macOS keeps the application in the Dock, as VS Code does.
                            api.prevent_exit();
                        }
                    }
                    // Intercept main-window closure before destruction on every platform. Letting the window die
                    // first would tear down the webview that owns the confirmation dialog, so the prompt would
                    // arrive after the window is gone and could only be the degraded native fallback -- no
                    // "save workspace" checkbox, no translated copy. Canceling would also leave a windowless
                    // background process behind.
                    tauri::RunEvent::WindowEvent {
                        label,
                        event: tauri::WindowEvent::CloseRequested { api, .. },
                        ..
                    } if label == "main"
                        && !app.state::<QuitState>().confirmed.load(Ordering::SeqCst) =>
                    {
                        api.prevent_close();
                        request_confirmation(app, main_close_keeps_app(app));
                    }
                    // VS Code-style lifetime on Windows and Linux: the application quits once its last window
                    // is gone. The hidden screenshot overlay keeps Tauri from noticing, so check here. Local
                    // sessions stopped when the main window closed, so there is nothing left to confirm.
                    #[cfg(not(target_os = "macos"))]
                    tauri::RunEvent::WindowEvent {
                        label,
                        event: tauri::WindowEvent::Destroyed,
                        ..
                    } if (label == "main" || commands::is_remote_window_label(label))
                        && app.get_webview_window("main").is_none()
                        && commands::remote_window_count(app) == 0
                        && !app.state::<QuitState>().confirmed.load(Ordering::SeqCst) =>
                    {
                        app.state::<QuitState>().confirmed.store(true, Ordering::SeqCst);
                        app.exit(0);
                    }
                    // Dock icon click or relaunching the .app opens a main window when no window is on screen, as in
                    // VS Code. When remote windows remain open after the main window closed, clicking the Dock icon
                    // activates them instead of reopening the main window; the user can reopen it from the Dock's
                    // "New Window" menu item or the app menu.
                    #[cfg(target_os = "macos")]
                    tauri::RunEvent::Reopen { has_visible_windows, .. } if !*has_visible_windows => {
                        open_main_window(app)
                    }
                    // Window activation leaves keyboard focus on the top-level HWND under the `unstable`
                    // child-webview path; hand it back to the webview the user was typing in.
                    #[cfg(target_os = "windows")]
                    tauri::RunEvent::WindowEvent {
                        label,
                        event: tauri::WindowEvent::Focused(true),
                        ..
                    } => focus_win::restore(app, label),
                    _ => {}
                }

                // When enabled, remove only this process's pasted-image temp files on exit, preserving
                // images used by other instances.
                if let tauri::RunEvent::Exit = event {
                    let ctx = host::AppCtx::from_tauri(app);
                    ctx.plugins().shutdown_all();
                    ctx.chat().shutdown(&ctx);
                    diagnostics::record("INFO","runtime_stopping",serde_json::json!({}));
                    diagnostics::flush();
                    // Retire the local-link record so an SSH mirror connection does not even try this
                    // process; a crash leaves it behind, which the reader's PID check covers.
                    if let Ok(dir) = app.path().app_data_dir() {
                        web::local_link::remove(&dir);
                    }
                    let enabled = app
                        .try_state::<Db>()
                        .map(|db| pasted_image_cleanup_enabled(db.inner()))
                        .unwrap_or(true);
                    if enabled {
                        let n = files::cleanup_pasted_images();
                        if n > 0 {
                            crate::diagnostic_warn!("exit cleanup: removed {n} temp image(s) pasted this session");
                        }
                    }
                }
            }
        });
}

/// Confirm user-triggered exits in the frontend so the dialog can carry localized copy and the "save workspace"
/// checkbox. Programmatic exit/restart with a code already belongs to a confirmed workflow and must not prompt
/// again. Shared by the run-loop (window close, dock quit) and the macOS Quit menu item.
#[cfg(feature = "gui")]
fn request_quit_confirmation(app: &tauri::AppHandle) {
    request_confirmation(app, false);
}

/// Closing the main window closes only that window, as in VS Code, when the application has a reason to stay:
/// macOS keeps applications in the Dock, and elsewhere remote windows are still open. Otherwise it quits.
#[cfg(feature = "gui")]
fn main_close_keeps_app(app: &tauri::AppHandle) -> bool {
    cfg!(target_os = "macos") || commands::remote_window_count(app) > 0
}

/// Ask before quitting, or before closing just the main window when `close_window` is set. Both stop the
/// local sessions, so both use the frontend dialog.
#[cfg(feature = "gui")]
fn request_confirmation(app: &tauri::AppHandle, close_window: bool) {
    use std::sync::atomic::Ordering;
    let st = app.state::<QuitState>();
    if st.confirmed.load(Ordering::SeqCst) {
        return;
    }
    // Without a main window there are no local sessions left, and no dialog to show the question in.
    if app.get_webview_window("main").is_none() {
        if commands::remote_window_count(app) > 0 {
            st.close_window.store(false, Ordering::SeqCst);
            st.pending.store(true, Ordering::SeqCst);
            native_quit_confirmation(app);
        } else {
            st.confirmed.store(true, Ordering::SeqCst);
            app.exit(0);
        }
        return;
    }
    st.close_window.store(close_window, Ordering::SeqCst);
    // A request arriving while one is already pending is not a duplicate to drop: the frontend that
    // acknowledged the first one may since have reloaded or crashed, taking its dialog with it. Dropping
    // it would latch `pending` forever and leave the application unquittable, because only the frontend
    // or a native dialog ever clears that flag. Ask again instead, on a short grace period.
    let repeat = st.pending.swap(true, Ordering::SeqCst);
    let epoch = st.epoch.fetch_add(1, Ordering::SeqCst) + 1;
    st.acked.store(false, Ordering::SeqCst);
    use tauri::Emitter;
    let payload = serde_json::json!({
        "remoteWindows": commands::remote_window_count(app),
        "closeWindow": close_window,
    });
    if app.emit_to("main", "app://quit-requested", payload).is_err() {
        native_quit_confirmation(app);
        return;
    }
    // A webview that never acknowledges within the grace period would leave the application
    // unquittable, so fall back to the native dialog. A live frontend acknowledges every request it
    // receives, so a repeat press needs only a short wait before the native dialog takes over.
    let grace = if repeat {
        std::time::Duration::from_millis(1200)
    } else {
        std::time::Duration::from_secs(5)
    };
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(grace);
        let st = app.state::<QuitState>();
        if st.epoch.load(Ordering::SeqCst) == epoch
            && st.pending.load(Ordering::SeqCst)
            && !st.acked.load(Ordering::SeqCst)
            && !st.confirmed.load(Ordering::SeqCst)
        {
            native_quit_confirmation(&app);
        }
    });
}

/// Per-window native wiring for the main window, run at startup and again for every main window opened
/// after the user closed the previous one.
#[cfg(feature = "gui")]
fn install_main_window_hooks(app: &tauri::AppHandle) {
    // Capture the paths of folders dropped from the OS file manager onto the main window.
    if let Some(win) = app.get_webview_window("main") {
        let base_title = win
            .title()
            .ok()
            .filter(|t| !t.is_empty())
            .unwrap_or_else(|| "VelaTerm".to_string());
        window_badge::register(app, "main", base_title);
        native_drop::install(&win);
    }

    // Track the main view's focus so window reactivation can hand the keyboard back to it.
    #[cfg(target_os = "windows")]
    if let Some(webview) = app.get_webview("main") {
        focus_win::track(&webview);
    }

    // Disable WebView2 browser accelerator handling in the main view so Ctrl-based app shortcuts
    // reach frontend keydown. Built-in browser child views retain normal browser accelerators.
    #[cfg(target_os = "windows")]
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.with_webview(|webview| {
            use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings3;
            use windows::core::Interface;
            // SAFETY: with_webview runs the closure on the main thread, and wry owns the live COM pointer.
            unsafe {
                if let Ok(core) = webview.controller().CoreWebView2() {
                    if let Ok(settings) = core.Settings() {
                        if let Ok(s3) = settings.cast::<ICoreWebView2Settings3>() {
                            let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false);
                        }
                    }
                }
            }
        });
    }

    // Set Windows ICON_BIG explicitly. Tauri reliably set only ICON_SMALL, leaving the taskbar
    // with a generic icon. Extract embedded executable icons and apply both through WM_SETICON.
    #[cfg(target_os = "windows")]
    if let Some(win) = app.get_webview_window("main") {
        if let Ok(hwnd) = win.hwnd() {
            use std::os::windows::ffi::OsStrExt;
            use windows::Win32::Foundation::{LPARAM, WPARAM};
            use windows::Win32::UI::Shell::ExtractIconExW;
            use windows::Win32::UI::WindowsAndMessaging::{
                SendMessageW, HICON, ICON_BIG, ICON_SMALL, WM_SETICON,
            };
            use windows::core::PCWSTR;
            if let Ok(exe) = std::env::current_exe() {
                let mut wide: Vec<u16> = exe.as_os_str().encode_wide().collect();
                wide.push(0);
                let mut large = HICON::default();
                let mut small = HICON::default();
                // SAFETY: NUL-terminated path, valid output pointers, and a live hwnd.
                unsafe {
                    let n = ExtractIconExW(
                        PCWSTR(wide.as_ptr()),
                        0,
                        Some(&mut large),
                        Some(&mut small),
                        1,
                    );
                    if n > 0 {
                        if !large.is_invalid() {
                            SendMessageW(
                                hwnd,
                                WM_SETICON,
                                Some(WPARAM(ICON_BIG as usize)),
                                Some(LPARAM(large.0 as isize)),
                            );
                        }
                        if !small.is_invalid() {
                            SendMessageW(
                                hwnd,
                                WM_SETICON,
                                Some(WPARAM(ICON_SMALL as usize)),
                                Some(LPARAM(small.0 as isize)),
                            );
                        }
                    }
                }
            }
        }
    }
}

/// Degraded quit confirmation used when the webview cannot present the frontend dialog. A native message dialog
/// supports neither a checkbox nor translated copy, so it only offers plain quit/cancel and never saves the
/// workspace. Copy stays English to match the other native dialogs.
#[cfg(feature = "gui")]
fn native_quit_confirmation(app: &tauri::AppHandle) {
    use std::sync::atomic::Ordering;
    use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
    let close_window = app.state::<QuitState>().close_window.load(Ordering::SeqCst);
    let has_main = app.get_webview_window("main").is_some();
    let remote = commands::remote_window_count(app) > 0;
    let (title, button) = if close_window {
        ("Close the main window?", "Close")
    } else {
        ("Quit VelaTerm?", "Quit")
    };
    let mut lines = Vec::new();
    if has_main {
        lines.push("Any running terminal and agent sessions will be stopped.");
    }
    if remote && !close_window {
        lines.push(if has_main { "Open remote windows will also be closed." } else { "Open remote windows will be closed." });
    }
    let app = app.clone();
    app.clone()
        .dialog()
        .message(lines.join("\n"))
        .title(title)
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::OkCancelCustom(
            button.to_string(),
            "Cancel".to_string(),
        ))
        .show(move |approved| {
            let st = app.state::<QuitState>();
            st.pending.store(false, Ordering::SeqCst);
            if !approved {
                return;
            }
            if close_window {
                close_main_window(&app);
            } else {
                st.confirmed.store(true, Ordering::SeqCst);
                app.exit(0);
            }
        });
}

/// Close only the main window, the VS Code way: its local terminal and agent sessions stop as they do on quit,
/// while the process carries on for the remote windows (and, on macOS, the Dock). A main window opened later
/// starts from the saved workspace, like a fresh launch.
#[cfg(feature = "gui")]
pub(crate) fn close_main_window(app: &tauri::AppHandle) {
    let app = app.clone();
    // Stopping agents waits for their processes to exit; keep that off the main thread.
    std::thread::spawn(move || {
        let ctx = host::AppCtx::from_tauri(&app);
        ctx.chat().stop_all(&ctx);
        ctx.pty().kill_all();
        // Browser tabs are child views of the main window and go with it.
        app.state::<browser::BrowserManager>().clear();
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.destroy();
        }
    });
}

/// Show and focus the main window.
#[cfg(feature = "gui")]
#[cfg_attr(all(debug_assertions, not(target_os = "macos")), allow(dead_code))]
fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

/// Bring up the main window, creating a new one from the configured definition when the user closed it.
/// Windows and Linux reach it only through the single-instance relaunch, which development builds leave out
/// so that worktree instances can run side by side.
#[cfg(feature = "gui")]
#[cfg_attr(all(debug_assertions, not(target_os = "macos")), allow(dead_code))]
pub(crate) fn open_main_window(app: &tauri::AppHandle) {
    if app.get_webview_window("main").is_some() {
        show_main_window(app);
        return;
    }
    static BUILDING: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let app = app.clone();
    // Building a window from a main-thread callback deadlocks on Windows.
    std::thread::spawn(move || {
        let _building = BUILDING.lock().unwrap();
        if app.get_webview_window("main").is_some() {
            show_main_window(&app);
            return;
        }
        let Some(config) = app.config().app.windows.iter().find(|w| w.label == "main").cloned() else {
            return;
        };
        let built = tauri::WebviewWindowBuilder::from_config(&app, &config)
            .map(|builder| {
                configure_integrated_window_builder(builder)
                    .theme(native_theme(&app))
                    .initialization_script(&titlebar_init_script())
            })
            .and_then(|builder| builder.build());
        let win = match built {
            Ok(win) => win,
            Err(e) => {
                crate::diagnostic_warn!("failed to open the main window: {e}");
                return;
            }
        };
        // Created hidden, like the startup window, so it is sized and given its frame color first.
        window_layout::apply(&win);
        install_main_window_hooks(&app);
        #[cfg(target_os = "macos")]
        {
            let pinned = startup_theme_mode(app.state::<Db>().inner());
            if let Some(state) = app.try_state::<NativeTheme>() {
                *state.0.lock().unwrap() = pinned;
            }
            let dark = resolve_macos_frame_dark(pinned, None, None, os_prefers_dark);
            let handle = app.clone();
            let _ = app.run_on_main_thread(move || {
                if let Some(win) = handle.get_webview_window("main") {
                    apply_window_frame(&win, pinned, dark);
                }
                show_main_window(&handle);
            });
        }
        #[cfg(not(target_os = "macos"))]
        show_main_window(&app);
    });
}

#[cfg(all(feature = "gui", target_os = "macos"))]
fn install_macos_dock_menu(app: &tauri::AppHandle) {
    use std::sync::OnceLock;
    use objc2::rc::Retained;
    use objc2::runtime::{AnyClass, AnyObject, NSObject, Sel};
    use objc2::{define_class, msg_send, AllocAnyThread};
    use objc2_foundation::NSString;

    static DOCK_APP: OnceLock<tauri::AppHandle> = OnceLock::new();
    static DOCK_TARGET: OnceLock<usize> = OnceLock::new();

    define_class!(
        #[unsafe(super(NSObject))]
        #[thread_kind = AllocAnyThread]
        #[name = "VlxDockMenuTarget"]
        struct DockMenuTarget;

        impl DockMenuTarget {
            #[unsafe(method(newWindow:))]
            fn new_window(&self, _sender: *mut AnyObject) {
                if let Some(app) = DOCK_APP.get() {
                    open_main_window(app);
                }
            }
        }
    );

    extern "C-unwind" fn application_dock_menu(
        _this: *mut AnyObject,
        _cmd: Sel,
        _sender: *mut AnyObject,
    ) -> *mut AnyObject {
        unsafe {
            let menu: *mut AnyObject = msg_send![objc2::class!(NSMenu), alloc];
            let empty = NSString::from_str("");
            let menu: *mut AnyObject = msg_send![menu, initWithTitle: &*empty];
            let title = NSString::from_str("New Window");
            let item: *mut AnyObject = msg_send![objc2::class!(NSMenuItem), alloc];
            let item: *mut AnyObject = msg_send![
                item,
                initWithTitle: &*title,
                action: objc2::sel!(newWindow:),
                keyEquivalent: &*empty
            ];
            if let Some(&target_ptr) = DOCK_TARGET.get() {
                let target = target_ptr as *mut AnyObject;
                let _: () = msg_send![item, setTarget: target];
            }
            let _: () = msg_send![menu, addItem: item];
            let _: () = msg_send![item, release];
            let menu: *mut AnyObject = msg_send![menu, autorelease];
            menu
        }
    }

    let _ = DOCK_APP.set(app.clone());
    DOCK_TARGET.get_or_init(|| {
        let target: Retained<DockMenuTarget> = unsafe { msg_send![DockMenuTarget::alloc(), init] };
        Retained::into_raw(target) as usize
    });

    unsafe {
        let ns_app: *mut AnyObject = msg_send![objc2::class!(NSApplication), sharedApplication];
        let delegate: *mut AnyObject = msg_send![ns_app, delegate];
        if !delegate.is_null() {
            let cls: *const AnyClass = msg_send![delegate, class];
            let imp: objc2::runtime::Imp = std::mem::transmute(
                application_dock_menu
                    as extern "C-unwind" fn(*mut AnyObject, Sel, *mut AnyObject) -> *mut AnyObject,
            );
            // Objective-C type encoding for `NSMenu *applicationDockMenu:(NSApplication *)`: "@@:@".
            let _ = objc2::ffi::class_addMethod(
                cls as *mut AnyClass,
                objc2::sel!(applicationDockMenu:),
                imp,
                c"@@:@".as_ptr(),
            );
        }
    }
}

/// Return the build-time Tauri context from one macro expansion shared by GUI/headless, avoiding
/// duplicate embedded resources and preserving release identifier overrides for default data paths.
#[cfg(feature = "gui")]
pub(crate) fn tauri_context() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}

/// Resolve the serve identifier for default data path and production checks. GUI uses embedded config;
/// the minimal server uses the independent `io.vlinx.vlxterm.server` identity, preventing accidental
/// use of desktop databases and retaining production plaintext protections. SSH normally supplies data-dir.
/// The Electron sidecar build is the desktop app's backend, so it keeps the desktop release identity and
/// opens the data directory that the desktop release has always used.
#[cfg(feature = "gui")]
pub(crate) fn serve_identifier() -> String {
    tauri_context().config().identifier.clone()
}
#[cfg(all(not(feature = "gui"), feature = "sidecar"))]
pub(crate) fn serve_identifier() -> String {
    "io.vlinx.vlxterm.release".to_string()
}
#[cfg(all(not(feature = "gui"), not(feature = "sidecar")))]
pub(crate) fn serve_identifier() -> String {
    "io.vlinx.vlxterm.server".to_string()
}

// ─────────────────────────── Headless (--serve) mode ───────────────────────────

/// Parsed `--serve` arguments.
#[derive(Debug, PartialEq)]
struct ServeArgs {
    port: u16,
    password: String,
    data_dir: Option<String>,
    /// `--local-http`: plaintext loopback HTTP/WebSocket for the Electron sidecar, avoiding TLS latency.
    local_http: bool,
    /// `--lan-http`: plaintext 0.0.0.0 mode for native mobile-shell testing where self-signed WebView
    /// certificates cannot work. It is CLI-only, rejected by production identifiers, and loses to
    /// `--local-http` when both are supplied.
    lan_http: bool,
    /// `--print-pairing`: print the full pairing URL including the long-lived `#pair` token fragment even
    /// when stdout is not a terminal. Without it, non-TTY runs (systemd/journald) get only the token-less
    /// base URL so the credential does not persist in service logs.
    print_pairing: bool,
    /// `--mirror <0|1>`: force UI mirror mode on or off for this service instead of reading the database.
    /// SSH connections carry the client's choice here, because the machine running the service is headless
    /// and has no panel to switch it in. None leaves the stored setting in charge.
    mirror: Option<bool>,
    /// Account relay only (`vela-server` / `vela-server run`): no local web listener at all, the host is reached
    /// solely through the outbound share tunnel. Not settable from `--serve` flags.
    relay_only: bool,
    /// `--bind <all|loopback|IPv4>`: where this process's CLI-configured instance listens, overriding the
    /// persisted remote-access setting for this process only (never written back). None follows the setting.
    /// Only `loopback` is accepted together with `--local-http`, which always binds 127.0.0.1.
    bind: Option<crate::web::BindChoice>,
}

/// Recommended headless password environment variable, avoiding exposure in process arguments.
/// The legacy VLX_SERVE_PASSWORD remains a compatibility fallback after the VelaTerm rename.
const SERVE_PASSWORD_ENV: &str = "VELA_SERVE_PASSWORD";
/// Legacy pre-rename password variable for backward compatibility only.
const SERVE_PASSWORD_ENV_LEGACY: &str = "VLX_SERVE_PASSWORD";

/// Usage line for `--serve`, including the password source precedence.
const SERVE_USAGE: &str = "usage: vlx-term --serve [--port 8799] [--password <password> | --password-file <path>] [--data-dir <dir>] [--local-http] [--lan-http] [--print-pairing] [--bind all|loopback|<IPv4>] [--mirror 0|1]\n  \
     password precedence: --password > --password-file > VELA_SERVE_PASSWORD > VLX_SERVE_PASSWORD; \
     the file must not be accessible by group or others (chmod 600), and child processes never see the password";

/// Read both password variables (the new name wins) and remove them from this process's environment,
/// so no PTY session, chat engine, model probe or other helper spawned later inherits the password.
///
/// `serve_startup_env` calls it as the very first step of `--serve`, before `login_env::hydrate` and
/// before any child exists, and once more after hydrate (see there).
/// Rust's `Command` also takes the same environment lock as `remove_var`, so a spawn can never observe a
/// half-updated environment.
fn take_serve_password_env() -> Option<String> {
    let password = std::env::var(SERVE_PASSWORD_ENV)
        .ok()
        .or_else(|| std::env::var(SERVE_PASSWORD_ENV_LEGACY).ok());
    std::env::remove_var(SERVE_PASSWORD_ENV);
    std::env::remove_var(SERVE_PASSWORD_ENV_LEGACY);
    password
}

/// Names of both serve password variables, for spawn paths that must never pass them on.
#[cfg_attr(not(unix), allow(dead_code))]
pub(crate) const SERVE_PASSWORD_ENV_KEYS: [&str; 2] = [SERVE_PASSWORD_ENV, SERVE_PASSWORD_ENV_LEGACY];

/// The environment step of `--serve` startup: take the password variables out of the environment,
/// then run `hydrate` (the login-shell environment recovery, which spawns the first child of the
/// process), then scrub again.
///
/// Why this order: the first take runs before anything spawns a child, so the login-shell probe and
/// everything its startup files launch already start without the password. The only other thread that
/// can exist at that point is main.rs's parent watch (`exit_with_parent`, set up for the Electron sidecar),
/// which only sleeps and checks the parent process and reads no variables. A startup file may export
/// the variable itself and hydrate then copies it back into this process; as before this change, such a
/// value wins over the inherited one, and the second take removes it again. That second take is still
/// safe: besides the parent watch, the only other thread that can exist then is hydrate's probe worker
/// after a timeout, which is blocked waiting on a child whose environment was captured at spawn and reads
/// no variables.
fn serve_startup_env(hydrate: impl FnOnce()) -> Option<String> {
    let inherited = take_serve_password_env();
    hydrate();
    take_serve_password_env().or(inherited)
}

/// How an argument appears in an error message. Flags are shown as typed; a bare value is hidden, because
/// a misaligned command line (for example a value left over after `--password <pw>`) could otherwise
/// print the password to stderr and from there into a service log.
fn shown_arg(arg: &str) -> String {
    if arg.starts_with('-') {
        arg.to_string()
    } else {
        format!("<value hidden, {} characters>", arg.chars().count())
    }
}

/// Read the access password from `--password-file`: the first line with trailing CR/LF removed. On Unix
/// the file must not be readable or writable by group or others. Errors name the path but never the
/// content.
fn read_password_file(path: &str) -> Result<String, String> {
    use std::io::Read;
    // A FIFO or device would block or stream on open; only a regular file is a password file.
    let kind = std::fs::metadata(path).map_err(|e| format!("cannot open --password-file {path}: {e}"))?;
    if !kind.is_file() {
        return Err(format!("--password-file {path} is not a regular file"));
    }
    let mut file = std::fs::File::open(path)
        .map_err(|e| format!("cannot open --password-file {path}: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        // Check the opened handle, not the path, so the file cannot be swapped between check and read.
        let mode = file
            .metadata()
            .map_err(|e| format!("cannot read metadata of --password-file {path}: {e}"))?
            .permissions()
            .mode();
        if mode & 0o077 != 0 {
            return Err(format!(
                "--password-file {path} is accessible by group or others (mode {:03o}); restrict it with: chmod 600 {path}",
                mode & 0o777
            ));
        }
    }
    let mut content = String::new();
    file.read_to_string(&mut content)
        .map_err(|e| format!("cannot read --password-file {path}: {e}"))?;
    let first = content.split('\n').next().unwrap_or("").trim_end_matches(['\r', '\n']);
    if first.trim().is_empty() {
        return Err(format!("--password-file {path} is empty (the password must be on its first line)"));
    }
    Ok(first.to_string())
}

/// Parse arguments after `--serve`. Password precedence: `--password`, then `--password-file`, then
/// env_password (already resolved from VELA_SERVE_PASSWORD, then VLX_SERVE_PASSWORD). Errors are
/// user-facing.
fn parse_serve_args(args: &[String], env_password: Option<String>) -> Result<ServeArgs, String> {
    let mut port: u16 = 8799;
    let mut password: Option<String> = None;
    let mut password_file: Option<String> = None;
    let mut data_dir: Option<String> = None;
    let mut local_http = false;
    let mut lan_http = false;
    let mut print_pairing = false;
    let mut mirror: Option<bool> = None;
    let mut bind: Option<crate::web::BindChoice> = None;

    let mut it = args.iter().skip(2); // Skip executable name and --serve.
    while let Some(arg) = it.next() {
        match arg.as_str() {
            "--port" => {
                let v = it.next().ok_or("--port requires a value")?;
                port = v
                    .parse()
                    .map_err(|_| format!("--port has invalid value: {}", shown_arg(v)))?;
            }
            "--password" => {
                password = Some(it.next().ok_or("--password requires a value")?.clone());
            }
            "--password-file" => {
                password_file = Some(it.next().ok_or("--password-file requires a value")?.clone());
            }
            "--data-dir" => {
                data_dir = Some(it.next().ok_or("--data-dir requires a value")?.clone());
            }
            "--local-http" => {
                local_http = true;
            }
            "--lan-http" => {
                lan_http = true;
            }
            "--print-pairing" => {
                print_pairing = true;
            }
            "--mirror" => {
                let v = it.next().ok_or("--mirror requires a value")?;
                mirror = Some(match v.as_str() {
                    "1" | "on" | "true" => true,
                    "0" | "off" | "false" => false,
                    other => return Err(format!("--mirror has invalid value: {} (use 0 or 1)", shown_arg(other))),
                });
            }
            "--bind" => {
                let v = it.next().ok_or("--bind requires a value")?;
                if v.trim().is_empty() {
                    return Err("--bind requires a value".into());
                }
                bind = Some(crate::web::BindChoice::parse(v).map_err(|_| {
                    format!("--bind has invalid value: {v} (use all, loopback, or an IPv4 address of this machine)")
                })?);
            }
            other => return Err(format!("unknown argument: {}", shown_arg(other))),
        }
    }

    // --local-http classifies every client as local (full management rights), so its listener must never
    // be widened beyond loopback.
    if local_http && bind.as_ref().is_some_and(|b| *b != crate::web::BindChoice::Loopback) {
        return Err("--local-http always listens on 127.0.0.1; it can only be combined with --bind loopback".into());
    }

    // An explicit --password wins without touching the file; otherwise a given file must be usable,
    // and a broken file is an error rather than a silent fallback to the environment.
    let password = match (password, password_file) {
        (Some(p), _) => Some(p),
        (None, Some(path)) => Some(read_password_file(&path)?),
        (None, None) => env_password,
    }
    .filter(|p| !p.trim().is_empty())
    .ok_or(format!(
        "missing access password: use --password-file <path> (a chmod 600 file, recommended for services), set the {SERVE_PASSWORD_ENV} env var, or use --password <password>"
    ))?;

    Ok(ServeArgs {
        port,
        password,
        data_dir,
        local_http,
        lan_http,
        print_pairing,
        mirror,
        relay_only: false,
        bind,
    })
}

/// Turn a listen-address error code from the core into an English terminal sentence. The terminal is not an
/// i18n surface; the panel maps the same codes to localized text. Other errors pass through unchanged.
fn describe_listen_error(e: &str) -> String {
    let (code, detail) = e.split_once(':').unwrap_or((e, ""));
    match code {
        "remote_bind_invalid" => format!(
            "invalid listen address \"{detail}\": use all, loopback, or an IPv4 address of this machine"
        ),
        "remote_bind_unavailable" => format!(
            "listen address {detail} is not present on this machine (is the network or VPN connected?); not falling back to all interfaces"
        ),
        "remote_pairing_host_invalid" => format!(
            "invalid pairing address \"{detail}\" in the remote-access settings: use a host name or an IPv4 address"
        ),
        _ => e.to_string(),
    }
}

/// One terminal line stating where a LAN-mode instance is reachable.
fn describe_listen_scope(bind: &crate::web::BindChoice) -> String {
    match bind {
        crate::web::BindChoice::All => "  listening on: all interfaces".to_string(),
        crate::web::BindChoice::Address(ip) => format!("  listening on: {ip} only"),
        crate::web::BindChoice::Loopback => {
            "  listening on: 127.0.0.1 only (reach it through a tunnel or proxy on this machine)".to_string()
        }
    }
}

/// Whether `--serve` may print the full pairing URL including the long-lived `#pair` token fragment:
/// explicitly requested via `--print-pairing`, or stdout is an interactive terminal (a human who needs
/// the link). Non-TTY stdout without the flag — systemd, pipes — must not receive the credential, since
/// journald and log files would persist it.
fn should_print_pairing(flag: bool, is_tty: bool) -> bool {
    flag || is_tty
}

/// Headless data directory: explicit --data-dir wins; otherwise use platform data directory plus
/// identifier, matching GUI SQLite/recording/certificate layout.
fn serve_data_dir(args: &ServeArgs, identifier: &str) -> Result<std::path::PathBuf, String> {
    resolve_data_dir(args.data_dir.as_deref(), identifier)
}

/// Explicit directory wins; otherwise the platform data directory plus identifier.
pub(crate) fn resolve_data_dir(explicit: Option<&str>, identifier: &str) -> Result<std::path::PathBuf, String> {
    if let Some(dir) = explicit {
        return Ok(std::path::PathBuf::from(dir));
    }
    dirs::data_dir().map(|d| d.join(identifier)).ok_or(
        "cannot resolve platform data dir, specify it explicitly with --data-dir".to_string(),
    )
}

pub(crate) fn read_password_file_for_cli(path: &str) -> Result<String, String> {
    read_password_file(path)
}

pub(crate) fn describe_listen_error_for_cli(e: &str) -> String {
    describe_listen_error(e)
}

/// Scrub `VELA_SERVE_PASSWORD` / `VLX_SERVE_PASSWORD` from the process environment around login-shell
/// hydration so no probe or session child inherits the plaintext password.
pub fn scrub_serve_password_env(hydrate: impl FnOnce()) -> Option<String> {
    serve_startup_env(hydrate)
}

/// Runs a `vela-server` CLI invocation (`daemon`, `service`, `link`, `doctor`, …).
pub fn run_host_cli(args: &[String], env_password: Option<String>) -> bool {
    server_cli::run(args, env_password)
}

pub fn run_serve(args: &[String]) {
    // Take the password variables out of the environment first, before the login-shell probe and
    // before serve_main starts the hook server, web servers, engines or PTY manager, so none of their
    // threads or children can see them. The login-environment recovery runs here, not in main.rs, so
    // that the scrub precedes it.
    let env_password = serve_startup_env(|| {
        #[cfg(unix)]
        crate::login_env::hydrate();
    });
    let parsed = match parse_serve_args(args, env_password) {
        Ok(p) => p,
        Err(e) => {
            // Printed directly, not through diagnostic_warn!: that macro deliberately logs only the
            // template and drops its arguments, so the operator would never see which file failed or
            // the usage text. Argument errors name paths and flags but never the password content.
            eprintln!("{}", serve_args_error_message(&e));
            std::process::exit(1);
        }
    };

    if let Err(e) = serve_main(&parsed) {
        crate::diagnostic_warn!("vlx-term --serve failed to start: {e}");
        // diagnostic_warn! records only its template, so a service manager's log would never say why
        // the start failed (port in use, data directory, certificate). The error names paths and ports,
        // never the password.
        eprintln!("vlx-term --serve failed to start: {e}");
        std::process::exit(1);
    }
}

/// Operator-facing text for a rejected `--serve` command line: the parse error followed by the usage
/// line (with the password precedence). Kept separate from `run_serve` so a test can pin what the
/// operator actually reads on stderr.
fn serve_args_error_message(error: &str) -> String {
    format!("vlx-term --serve failed to start: {error}\n{SERVE_USAGE}")
}

/// Fallible `run_serve` implementation extracted for `?` error propagation.
fn serve_main(args: &ServeArgs) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    macos_activity::disable_app_nap();
    let identifier = serve_identifier();
    let data_dir = serve_data_dir(args, &identifier)?;
    std::fs::create_dir_all(&data_dir).map_err(|e| format!("failed to create data dir: {e}"))?;
    agent::gitbash::set_data_dir(data_dir.clone());
    diagnostics::init(&data_dir, VERSION);
    let db = Db::open(&data_dir.join("vlx-term.db"))?;
    db::system_collections::ensure(&db.conn.lock().unwrap())?;
    server_region::load(&db);
    net_proxy::load(&db);

    // Match GUI cleanup of stale pasted images from abnormal exits when enabled.
    if pasted_image_cleanup_enabled(&db) {
        let swept = files::sweep_stale_pasted_images(std::time::Duration::from_secs(24 * 60 * 60));
        if swept > 0 {
            println!("startup sweep: removed {swept} stale pasted temp image(s)");
        }
    }

    // Match GUI extraction of terminal commands/OpenCode plugin; failures are logged and nonfatal.
    if let Err(e) = agent::spawn_cli::install(&data_dir) {
        crate::diagnostic_warn!("failed to install built-in command shims (terminal commands vspawn / vopen etc. will be unavailable): {e}");
    }
    agent::spawn_cli::refresh_installed_skills();
    if let Err(e) = agent::opencode::install(&data_dir) {
        crate::diagnostic_warn!("failed to install opencode plugin (opencode status will degrade to screen detection): {e}");
    }

    // An explicit --mirror from the SSH client decides mirror mode for this service, ahead of whatever the
    // database holds. Set it before the web service accepts its first client so nobody reads the old value.
    if let Some(m) = args.mirror {
        command_core::set_mirror_override(m);
    }

    // Create the in-process host before starting and attaching the AppCtx-dependent hook service.
    let host = std::sync::Arc::new(HeadlessHost::new(data_dir.clone(), db));
    let ctx = AppCtx::Headless(std::sync::Arc::clone(&host));
    host.set_hooks(HookServer::start(ctx.clone())?);
    agent::runs::start(ctx.clone());
    session_state::sync_muted_from_db(&ctx);
    agent::plan_execute::sync_session_states(&ctx);
    ctx.plugins().start(ctx.clone());
    let _ = mobile_push::start(&ctx);

    let web = WebServer::new();
    if args.relay_only {
        // Relay-only hosts expose nothing locally; the share tunnel is their only way in, so failing to start
        // it (for example because the device was unlinked meanwhile) is fatal rather than a logged warning.
        web::public_relay::start(&ctx)?;
        diagnostics::record("INFO","database_ready",serde_json::json!({"status":"success"}));
        println!("vela-server started: reachable from your VelaTerm account (Connect → Remote)");
    } else {
        // Reuse the GUI web service. local-http is loopback plaintext, lan-http is LAN plaintext, and
        // neither selects self-signed LAN TLS; loopback wins if both plaintext flags are present.
        let mode = if args.local_http {
            crate::web::ServeMode::LoopbackHttp
        } else if args.lan_http {
            crate::web::ServeMode::LanHttp
        } else {
            crate::web::ServeMode::LanTls
        };
        // Production rejects LAN plaintext; mobile production must use HTTPS plus certificate pinning.
        // Loopback plaintext never leaves the host and remains permitted.
        if matches!(mode, crate::web::ServeMode::LanHttp)
            && crate::web::is_production_identifier(&identifier)
        {
            return Err(format!(
                "LAN plaintext (--lan-http, unencrypted on the network) is only available in dev builds; this is a release build (identifier={identifier}). \
                 For production use the default TLS mode, or HTTPS with certificate pinning (see architecture §20)."
            ));
        }
        // The LAN modes follow the persisted listen setting unless --bind overrides it for this process; the
        // loopback mode (--local-http, the Electron sidecar and SSH connect path) always binds 127.0.0.1.
        let lan = matches!(
            mode,
            crate::web::ServeMode::LanTls | crate::web::ServeMode::LanHttp
        );
        let listen = if lan {
            command_core::remote_listen_config(&ctx, args.bind.clone())
                .map_err(|e| describe_listen_error(&e))?
        } else {
            crate::web::ListenConfig::default()
        };
        let loopback_without_host =
            listen.bind == crate::web::BindChoice::Loopback && listen.pairing_host.is_none();
        let status = web
            .start_with_listen(
                ctx.clone(),
                crate::web::StartAuth::Password(args.password.clone()),
                Some(args.port),
                mode,
                listen.clone(),
            )
            .map_err(|e| describe_listen_error(&e))?;

        println!("vlx-term headless server started");
        if lan {
            println!("{}", describe_listen_scope(&listen.bind));
        }
        diagnostics::record("INFO","database_ready",serde_json::json!({"status":"success"}));

        // Print a fully usable preferred URL first. LAN TLS requires the complete #pair fragment with
        // token/public key; plaintext modes can use their bare URL. The fragment carries the long-lived
        // pairing token, so it is only printed to an interactive terminal or on explicit --print-pairing —
        // never into journald/service logs, where it would persist (GitHub issue #24).
        let primary = if matches!(mode, crate::web::ServeMode::LanTls) {
            if should_print_pairing(args.print_pairing, std::io::IsTerminal::is_terminal(&std::io::stdout())) {
                match web.create_pairing(None, false) {
                    Ok(info) => Some(info.url),
                    Err(e) => {
                        crate::diagnostic_warn!("  failed to create pairing link: {e}");
                        None
                    }
                }
            } else {
                println!(
                    "  pairing link withheld (stdout is not a terminal): run with --print-pairing to print it, or create a pairing link from the app"
                );
                status.urls.first().cloned()
            }
        } else {
            status.urls.first().cloned()
        };
        if let Some(url) = &primary {
            println!("  open in browser: {url}");
        }
        if lan && loopback_without_host {
            println!(
                "  links use 127.0.0.1: with ssh -L that is right; behind tailscale serve or another proxy, replace it with the address clients use (or set the pairing address in the app)"
            );
        }
        // Print other interface URLs without repeating the long pairing fragment; users can append it.
        if status.urls.len() > 1 {
            if matches!(mode, crate::web::ServeMode::LanTls)
                && primary.as_deref().is_some_and(|u| u.contains("#pair="))
            {
                println!("  other addresses (swap host, keep the #pair=… part):");
            } else {
                println!("  other addresses:");
            }
            for url in status.urls.iter().skip(1) {
                println!("    {url}");
            }
        }
        // Only LAN TLS has a certificate fingerprint.
        if let Some(fp) = &status.fingerprint {
            println!("  certificate fingerprint (SHA-256): {fp}");
        }
        // Auto-start the secondary LAN remote instance (ctx.remote_web()) when persisted settings enable it,
        // e.g. remote access turned on from the Electron shell before a sidecar restart. Runs after the
        // primary CLI-configured server so a port conflict deterministically hits this secondary instance,
        // where it is logged and nonfatal — the CLI server semantics stay untouched.
        match command_core::web_server_autostart(&ctx) {
            Ok(Some(remote)) => {
                println!(
                    "  remote access auto-started on port {} (from the saved settings; --bind does not apply to it)",
                    remote.port.unwrap_or(0)
                );
                // This instance follows the saved listen setting, not --bind, so say where it listens: an
                // operator who started the command-line instance on loopback must not assume the whole
                // process is loopback-only.
                if let Ok(listen) = command_core::remote_listen_config(&ctx, None) {
                    println!("{}", describe_listen_scope(&listen.bind));
                }
            }
            Ok(None) => {}
            Err(e) => crate::diagnostic_warn!(
                "  remote access auto-start failed: {}",
                describe_listen_error(&e)
            ),
        }
        let _ = web::public_relay::start(&ctx);
    }

    // Same account-usage poller as the desktop entry point: headless serves browser and mobile clients,
    // which read the stored snapshot instead of querying providers themselves.
    agent::usage_store::start(ctx.clone());
    agent::managed::reclaim_on_startup(ctx.clone());
    agent::chat::auto_continue::start(ctx.clone());
    scheduler::start(ctx.clone());
    agent::remote_model_catalog::start(ctx.clone());

    // Same background index warm-up as the desktop entry point.
    search::warm_index(ctx.clone());
    memory::resume(&ctx);

    println!("  press Ctrl+C (or send SIGTERM) to quit");

    // Wait for cross-platform Ctrl+C and Unix SIGTERM used by systemd stop.
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| format!("failed to start signal-wait runtime: {e}"))?;
    rt.block_on(async {
        #[cfg(unix)]
        {
            let mut term =
                match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
                    Ok(s) => s,
                    Err(e) => {
                        crate::diagnostic_warn!(
                            "failed to register SIGTERM handler (only Ctrl+C will work): {e}"
                        );
                        let _ = tokio::signal::ctrl_c().await;
                        return;
                    }
                };
            tokio::select! {
                _ = tokio::signal::ctrl_c() => {}
                _ = term.recv() => {}
            }
        }
        #[cfg(not(unix))]
        {
            let _ = tokio::signal::ctrl_c().await;
        }
    });

    // Gracefully stop local/LAN services and terminate all active PTY sessions.
    diagnostics::record("INFO", "runtime_stopping", serde_json::json!({}));
    diagnostics::flush();
    web.stop();
    ctx.remote_web().stop();
    ctx.plugins().shutdown_all();
    ctx.chat().shutdown(&ctx);
    ctx.pty().kill_all();
    // Match GUI removal of this process's pasted-image files when cleanup is enabled.
    if pasted_image_cleanup_enabled(ctx.db()) {
        let n = files::cleanup_pasted_images();
        if n > 0 {
            println!("exit cleanup: removed {n} temp image(s) pasted this session");
        }
    }
    Ok(())
}

/// Serializes the tests (here and in `login_env`) that mutate the serve password variables. No other
/// test reads them.
#[cfg(test)]
pub(crate) static SERVE_ENV_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

#[cfg(test)]
mod tests {
    use super::*;

    fn argv(rest: &[&str]) -> Vec<String> {
        let mut v = vec!["vlx-term".to_string(), "--serve".to_string()];
        v.extend(rest.iter().map(|s| s.to_string()));
        v
    }

    #[test]
    fn open_project_args_resolve_relative_path_and_reject_bad_arity() {
        // The thread name is the test's full path (`tests::open_project_args_...`). Windows forbids `:`
        // in file names, so using it verbatim failed with InvalidFilename before it could be created.
        let thread = std::thread::current()
            .name()
            .unwrap_or("test")
            .replace(':', "-");
        let base = std::env::temp_dir().join(format!(
            "vela-open-args-{}-{}",
            std::process::id(),
            thread
        ));
        let project = base.join("project");
        std::fs::create_dir_all(&project).unwrap();
        let args = vec![
            "velaterm".to_string(),
            "--open-project".to_string(),
            "project".to_string(),
        ];
        let got = open_project_from_args(&args, &base).unwrap().unwrap();
        assert_eq!(got, project.canonicalize().unwrap());

        let missing = vec!["velaterm".to_string(), "--open-project".to_string()];
        assert!(open_project_from_args(&missing, &base).is_err());
        let extra = vec![
            "velaterm".to_string(),
            "--open-project".to_string(),
            "project".to_string(),
            "extra".to_string(),
        ];
        assert!(open_project_from_args(&extra, &base).is_err());
        let _ = std::fs::remove_dir_all(base);
    }

    #[test]
    fn parse_serve_args_full_flags() {
        let got = parse_serve_args(
            &argv(&["--port", "9001", "--password", "pw", "--data-dir", "/tmp/x"]),
            None,
        )
        .expect("parsing should succeed");
        assert_eq!(
            got,
            ServeArgs {
                port: 9001,
                password: "pw".into(),
                data_dir: Some("/tmp/x".into()),
                local_http: false,
                lan_http: false,
                print_pairing: false,
                mirror: None,
                relay_only: false,
                bind: None,
            }
        );
    }

    #[test]
    fn parse_serve_args_print_pairing_flag() {
        // --print-pairing opts in to printing the full pairing URL on non-TTY stdout.
        let got = parse_serve_args(&argv(&["--print-pairing", "--password", "pw"]), None)
            .expect("parsing should succeed");
        assert!(got.print_pairing);
        // Omitting the flag leaves it false.
        let got = parse_serve_args(&argv(&["--password", "pw"]), None).expect("parsing should succeed");
        assert!(!got.print_pairing);
    }

    #[test]
    fn should_print_pairing_truth_table() {
        // The explicit flag always wins; otherwise only an interactive terminal receives the fragment.
        assert!(should_print_pairing(true, true));
        assert!(should_print_pairing(true, false));
        assert!(should_print_pairing(false, true));
        assert!(!should_print_pairing(false, false));
    }

    #[test]
    fn parse_serve_args_local_http_flag() {
        // --local-http is set; other values stay default.
        let got = parse_serve_args(&argv(&["--local-http", "--password", "pw"]), None)
            .expect("parsing should succeed");
        assert!(got.local_http);
        assert!(!got.lan_http);
        // Omitting the flag leaves it false.
        let got = parse_serve_args(&argv(&["--password", "pw"]), None).expect("parsing should succeed");
        assert!(!got.local_http);
        assert!(!got.lan_http);
    }

    #[test]
    fn parse_serve_args_mirror_flag() {
        // SSH connections state mirror mode explicitly, so both spellings of on and off must parse.
        let on = parse_serve_args(&argv(&["--mirror", "1", "--password", "pw"]), None)
            .expect("parsing should succeed");
        assert_eq!(on.mirror, Some(true));
        let off = parse_serve_args(&argv(&["--mirror", "0", "--password", "pw"]), None)
            .expect("parsing should succeed");
        assert_eq!(off.mirror, Some(false));
        // Omitting the flag leaves the stored setting in charge rather than forcing a value.
        let none = parse_serve_args(&argv(&["--password", "pw"]), None).expect("parsing should succeed");
        assert_eq!(none.mirror, None);
        // A value that is neither 0 nor 1 is an error, not a silent default.
        assert!(parse_serve_args(&argv(&["--mirror", "yes-please", "--password", "pw"]), None).is_err());
        assert!(parse_serve_args(&argv(&["--mirror"]), None).is_err());
    }

    #[test]
    fn parse_serve_args_lan_http_flag() {
        // --lan-http independently enables mobile-shell LAN plaintext.
        let got =
            parse_serve_args(&argv(&["--lan-http", "--password", "pw"]), None).expect("parsing should succeed");
        assert!(got.lan_http);
        assert!(!got.local_http);
    }

    #[test]
    fn parse_serve_args_defaults_and_env_password() {
        // Without --password use the environment; port defaults to 8799 and data_dir to None.
        let got = parse_serve_args(&argv(&[]), Some("env-pw".into())).expect("parsing should succeed");
        assert_eq!(got.port, 8799);
        assert_eq!(got.password, "env-pw");
        assert_eq!(got.data_dir, None);
        assert!(!got.local_http);

        // --password overrides the environment.
        let got = parse_serve_args(&argv(&["--password", "flag-pw"]), Some("env-pw".into()))
            .expect("parsing should succeed");
        assert_eq!(got.password, "flag-pw");
    }

    #[test]
    fn parse_serve_args_rejects_bad_input() {
        // Missing or blank passwords from both sources are errors.
        assert!(parse_serve_args(&argv(&[]), None).is_err());
        assert!(parse_serve_args(&argv(&[]), Some("  ".into())).is_err());
        // Invalid ports, missing values, and unknown arguments are errors.
        assert!(parse_serve_args(&argv(&["--port", "abc", "--password", "x"]), None).is_err());
        assert!(parse_serve_args(&argv(&["--password"]), None).is_err());
        assert!(parse_serve_args(&argv(&["--bogus", "--password", "x"]), None).is_err());
    }

    /// A misaligned command line must not echo a bare value: it could be the password, and the error goes
    /// to stderr and from there into a service log. Flags are still named so the operator can fix it.
    #[test]
    fn parse_serve_args_errors_never_echo_bare_values() {
        let err = parse_serve_args(&argv(&["--password", "pw", "s3cr3t-leftover"]), None).unwrap_err();
        assert!(!err.contains("s3cr3t-leftover"), "{err}");
        assert!(err.contains("value hidden"), "{err}");
        let err = parse_serve_args(&argv(&["--port", "s3cr3t", "--password", "x"]), None).unwrap_err();
        assert!(!err.contains("s3cr3t"), "{err}");
        let err = parse_serve_args(&argv(&["--mirror", "s3cr3t", "--password", "x"]), None).unwrap_err();
        assert!(!err.contains("s3cr3t"), "{err}");
        let err = parse_serve_args(&argv(&["--bogus", "--password", "x"]), None).unwrap_err();
        assert!(err.contains("--bogus"), "flags are still named: {err}");
    }

    /// Write a password file with the given content and Unix mode into a fresh temp directory.
    fn password_file(name: &str, content: &str, mode: u32) -> (std::path::PathBuf, String) {
        let dir = std::env::temp_dir().join(format!(
            "vela-pwfile-{}-{}-{name}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("password");
        std::fs::write(&path, content).unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(mode)).unwrap();
        }
        #[cfg(not(unix))]
        let _ = mode;
        let s = path.to_string_lossy().into_owned();
        (dir, s)
    }

    #[test]
    fn parse_serve_args_password_file_trims_first_line() {
        let (dir, path) = password_file("trim", "file-pw\r\nsecond line\n", 0o600);
        let got = parse_serve_args(&argv(&["--password-file", &path]), None).expect("0600 file is accepted");
        assert_eq!(got.password, "file-pw");
        let _ = std::fs::remove_dir_all(dir);

        // A single line without a trailing newline and a lone LF both work; inner spaces are kept.
        let (dir, path) = password_file("plain", "a b c", 0o600);
        assert_eq!(parse_serve_args(&argv(&["--password-file", &path]), None).unwrap().password, "a b c");
        let _ = std::fs::remove_dir_all(dir);
        let (dir, path) = password_file("lf", "pw-lf\n", 0o400);
        assert_eq!(parse_serve_args(&argv(&["--password-file", &path]), None).unwrap().password, "pw-lf");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn parse_serve_args_password_precedence() {
        let (dir, path) = password_file("prec", "file-pw\n", 0o600);
        // --password beats --password-file, in either argument order.
        let got = parse_serve_args(&argv(&["--password-file", &path, "--password", "flag-pw"]), Some("env-pw".into()))
            .unwrap();
        assert_eq!(got.password, "flag-pw");
        let got = parse_serve_args(&argv(&["--password", "flag-pw", "--password-file", &path]), None).unwrap();
        assert_eq!(got.password, "flag-pw");
        // --password-file beats the environment.
        let got = parse_serve_args(&argv(&["--password-file", &path]), Some("env-pw".into())).unwrap();
        assert_eq!(got.password, "file-pw");
        let _ = std::fs::remove_dir_all(dir);
        // --password wins without reading the file, so a missing file does not matter then.
        let got = parse_serve_args(
            &argv(&["--password", "flag-pw", "--password-file", "/nonexistent/vela-pw"]),
            None,
        )
        .unwrap();
        assert_eq!(got.password, "flag-pw");
    }

    #[test]
    fn parse_serve_args_password_file_errors() {
        // An empty file or an empty first line is an error, never a fallback to the environment.
        for (name, content) in [("empty", ""), ("newline", "\n"), ("blankfirst", "\r\nsecond\n"), ("spaces", "   \n")] {
            let (dir, path) = password_file(name, content, 0o600);
            let err = parse_serve_args(&argv(&["--password-file", &path]), Some("env-pw".into()))
                .expect_err("empty password file must be rejected");
            assert!(err.contains("empty") && err.contains(&path), "{name}: {err}");
            let _ = std::fs::remove_dir_all(dir);
        }
        // A missing file is an error naming the path.
        let err = parse_serve_args(&argv(&["--password-file", "/nonexistent/vela-pw"]), Some("env-pw".into()))
            .expect_err("missing file must be rejected");
        assert!(err.contains("/nonexistent/vela-pw"), "{err}");
        // The flag needs a value.
        assert!(parse_serve_args(&argv(&["--password-file"]), None).is_err());
        // A directory (like a FIFO or device) is not a regular file and is refused before opening it.
        let dir = std::env::temp_dir();
        let err = parse_serve_args(&argv(&["--password-file", dir.to_str().unwrap()]), None)
            .expect_err("a directory must be rejected");
        assert!(err.contains("not a regular file"), "{err}");
    }

    #[cfg(unix)]
    #[test]
    fn parse_serve_args_password_file_rejects_group_or_other_access() {
        for mode in [0o640, 0o604, 0o620, 0o602, 0o644, 0o666] {
            let (dir, path) = password_file(&format!("mode{mode:o}"), "secret-in-file\n", mode);
            let err = parse_serve_args(&argv(&["--password-file", &path]), None)
                .expect_err("group/other accessible file must be rejected");
            assert!(err.contains(&path) && err.contains("chmod 600"), "mode {mode:o}: {err}");
            // The content never appears in the error.
            assert!(!err.contains("secret-in-file"), "mode {mode:o}: {err}");
            let _ = std::fs::remove_dir_all(dir);
        }
    }

    /// What run_serve prints on stderr for a group/other-readable file: the real error with the path
    /// and the chmod 600 fix, then the usage with the precedence, and never the file content.
    #[cfg(unix)]
    #[test]
    fn serve_args_error_message_shows_path_fix_and_usage() {
        let (dir, path) = password_file("operator-msg", "secret-in-file\n", 0o644);
        let err = parse_serve_args(&argv(&["--password-file", &path]), None)
            .expect_err("group/other accessible file must be rejected");
        let msg = serve_args_error_message(&err);
        assert!(msg.starts_with("vlx-term --serve failed to start: --password-file "), "{msg}");
        assert!(msg.contains(&path) && msg.contains(&format!("chmod 600 {path}")), "{msg}");
        assert!(msg.contains("--password-file <path>"), "{msg}");
        assert!(
            msg.contains("--password > --password-file > VELA_SERVE_PASSWORD > VLX_SERVE_PASSWORD"),
            "{msg}"
        );
        // No unexpanded template placeholders reach the operator.
        assert!(!msg.contains("{e}") && !msg.contains("{SERVE_USAGE}"), "{msg}");
        assert!(!msg.contains("secret-in-file"), "{msg}");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[cfg(unix)]
    #[test]
    fn parse_serve_args_password_file_unreadable() {
        // Owner without read permission: mode 0o200 passes the group/other check but cannot be read
        // (unless the tests run as root, which bypasses file permissions).
        let (dir, path) = password_file("unreadable", "pw\n", 0o200);
        let is_root = std::fs::File::open(&path).is_ok();
        if !is_root {
            let err = parse_serve_args(&argv(&["--password-file", &path]), None)
                .expect_err("unreadable file must be rejected");
            assert!(err.contains(&path), "{err}");
        }
        let _ = std::fs::remove_dir_all(dir);
    }

    use crate::SERVE_ENV_LOCK;

    /// What a child spawned through `crate::host::command` sees for both password variables.
    #[cfg(unix)]
    fn child_sees_password_vars() -> String {
        let out = crate::host::command("sh")
            .arg("-c")
            .arg("printf %s \"${VELA_SERVE_PASSWORD-unset}|${VLX_SERVE_PASSWORD-unset}\"")
            .output()
            .expect("sh must run");
        String::from_utf8_lossy(&out.stdout).into_owned()
    }

    #[test]
    fn take_serve_password_env_scrubs_both_variables() {
        let _guard = SERVE_ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let saved_new = std::env::var_os(SERVE_PASSWORD_ENV);
        let saved_legacy = std::env::var_os(SERVE_PASSWORD_ENV_LEGACY);

        std::env::set_var(SERVE_PASSWORD_ENV, "new-pw");
        std::env::set_var(SERVE_PASSWORD_ENV_LEGACY, "legacy-pw");
        // Control: before the scrub a child inherits both, so the assertion below discriminates.
        #[cfg(unix)]
        assert_eq!(child_sees_password_vars(), "new-pw|legacy-pw");

        // The new name wins, and both are gone from this process and from every child afterwards.
        assert_eq!(take_serve_password_env().as_deref(), Some("new-pw"));
        assert!(std::env::var_os(SERVE_PASSWORD_ENV).is_none());
        assert!(std::env::var_os(SERVE_PASSWORD_ENV_LEGACY).is_none());
        #[cfg(unix)]
        assert_eq!(child_sees_password_vars(), "unset|unset");

        // Only the legacy name set: it is the fallback and is removed too.
        std::env::set_var(SERVE_PASSWORD_ENV_LEGACY, "legacy-pw");
        assert_eq!(take_serve_password_env().as_deref(), Some("legacy-pw"));
        assert!(std::env::var_os(SERVE_PASSWORD_ENV_LEGACY).is_none());
        // Nothing set: nothing returned.
        assert_eq!(take_serve_password_env(), None);

        // Restore whatever the test process started with.
        for (key, saved) in [(SERVE_PASSWORD_ENV, saved_new), (SERVE_PASSWORD_ENV_LEGACY, saved_legacy)] {
            match saved {
                Some(v) => std::env::set_var(key, v),
                None => std::env::remove_var(key),
            }
        }
    }

    #[test]
    fn serve_startup_env_scrubs_before_the_login_shell_probe() {
        let _guard = SERVE_ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let saved_new = std::env::var_os(SERVE_PASSWORD_ENV);
        let saved_legacy = std::env::var_os(SERVE_PASSWORD_ENV_LEGACY);

        // Launcher passes the password (SSH connect mode, Electron sidecar, a service unit). The stand-in
        // for hydrate records what its child, the first one of the process, inherits.
        std::env::set_var(SERVE_PASSWORD_ENV, "launcher-pw");
        std::env::set_var(SERVE_PASSWORD_ENV_LEGACY, "legacy-pw");
        let mut probe_saw = None;
        let got = serve_startup_env(|| {
            #[cfg(unix)]
            {
                probe_saw = Some(child_sees_password_vars());
            }
        });
        assert_eq!(got.as_deref(), Some("launcher-pw"));
        #[cfg(unix)]
        assert_eq!(probe_saw.as_deref(), Some("unset|unset"));
        assert!(std::env::var_os(SERVE_PASSWORD_ENV).is_none());
        assert!(std::env::var_os(SERVE_PASSWORD_ENV_LEGACY).is_none());

        // A startup file exports its own value and hydrate copies it back: it wins, as before, and is
        // scrubbed again so later children do not see it.
        std::env::set_var(SERVE_PASSWORD_ENV, "launcher-pw");
        let got = serve_startup_env(|| std::env::set_var(SERVE_PASSWORD_ENV, "profile-pw"));
        assert_eq!(got.as_deref(), Some("profile-pw"));
        assert!(std::env::var_os(SERVE_PASSWORD_ENV).is_none());
        #[cfg(unix)]
        assert_eq!(child_sees_password_vars(), "unset|unset");

        // Nothing set anywhere: no password.
        assert_eq!(serve_startup_env(|| {}), None);

        for (key, saved) in [(SERVE_PASSWORD_ENV, saved_new), (SERVE_PASSWORD_ENV_LEGACY, saved_legacy)] {
            match saved {
                Some(v) => std::env::set_var(key, v),
                None => std::env::remove_var(key),
            }
        }
    }

    #[test]
    fn parse_serve_args_bind_flag() {
        use crate::web::BindChoice;
        let bind = |v: &str| {
            parse_serve_args(&argv(&["--bind", v, "--password", "pw"]), None)
                .expect("parsing should succeed")
                .bind
        };
        assert_eq!(bind("all"), Some(BindChoice::All));
        assert_eq!(bind("loopback"), Some(BindChoice::Loopback));
        assert_eq!(
            bind("100.100.83.2"),
            Some(BindChoice::Address("100.100.83.2".parse().unwrap()))
        );
        // Without the flag the persisted setting stays in charge.
        let got = parse_serve_args(&argv(&["--password", "pw"]), None).expect("parsing should succeed");
        assert_eq!(got.bind, None);
        // --lan-http may choose its address.
        let got = parse_serve_args(&argv(&["--lan-http", "--bind", "192.168.1.5", "--password", "pw"]), None)
            .expect("parsing should succeed");
        assert_eq!(got.bind, Some(BindChoice::Address("192.168.1.5".parse().unwrap())));
    }

    #[test]
    fn parse_serve_args_rejects_bad_bind() {
        assert!(parse_serve_args(&argv(&["--password", "pw", "--bind"]), None).is_err());
        assert!(parse_serve_args(&argv(&["--bind", "", "--password", "pw"]), None).is_err());
        for bad in ["nonsense", "::1", "224.0.0.1", "10.0.0.1:80"] {
            let err = parse_serve_args(&argv(&["--bind", bad, "--password", "pw"]), None).unwrap_err();
            assert!(err.starts_with("--bind has invalid value"), "{bad}: {err}");
        }
    }

    /// --local-http treats every client as local, so --bind must never widen it beyond loopback.
    #[test]
    fn parse_serve_args_local_http_never_widens() {
        for wide in ["all", "192.168.1.5"] {
            assert!(
                parse_serve_args(&argv(&["--local-http", "--bind", wide, "--password", "pw"]), None).is_err(),
                "--local-http --bind {wide} must be rejected"
            );
        }
        let got = parse_serve_args(&argv(&["--local-http", "--bind", "loopback", "--password", "pw"]), None)
            .expect("--local-http --bind loopback is consistent");
        assert!(got.local_http);
    }

    #[test]
    fn describe_listen_error_is_english_prose() {
        let msg = describe_listen_error("remote_bind_unavailable:192.0.2.10");
        assert!(msg.starts_with("listen address 192.0.2.10 is not present"), "{msg}");
        assert!(!msg.contains("remote_bind"), "{msg}");
        let msg = describe_listen_error("remote_bind_invalid:bogus");
        assert!(msg.contains("\"bogus\"") && !msg.contains("remote_bind"), "{msg}");
        let msg = describe_listen_error("remote_pairing_host_invalid:a/b");
        assert!(msg.contains("\"a/b\"") && !msg.contains("remote_pairing"), "{msg}");
        // Unrelated errors pass through unchanged.
        assert_eq!(describe_listen_error("Port 8799 is already in use: x"), "Port 8799 is already in use: x");
    }

    #[test]
    fn serve_data_dir_prefers_explicit() {
        let args = ServeArgs {
            port: 8799,
            password: "x".into(),
            data_dir: Some("/tmp/custom".into()),
            local_http: false,
            lan_http: false,
            print_pairing: false,
            mirror: None,
            relay_only: false,
            bind: None,
        };
        assert_eq!(
            serve_data_dir(&args, "io.vlinx.vlxterm").unwrap(),
            std::path::PathBuf::from("/tmp/custom")
        );

        // Default to the platform data directory under the identifier.
        let args = ServeArgs {
            data_dir: None,
            ..args
        };
        let got = serve_data_dir(&args, "io.vlinx.vlxterm").unwrap();
        assert!(got.ends_with("io.vlinx.vlxterm"), "got {got:?}");
    }

    #[cfg(feature = "gui")]
    #[test]
    fn theme_from_mode_maps_explicit_and_system() {
        assert_eq!(theme_from_mode("dark"), Some(tauri::Theme::Dark));
        assert_eq!(theme_from_mode("light"), Some(tauri::Theme::Light));
        assert_eq!(theme_from_mode("system"), None);
        assert_eq!(theme_from_mode(""), None);
    }

    #[cfg(all(feature = "gui", target_os = "macos"))]
    #[test]
    fn resolve_macos_frame_dark_ignores_stale_frontend_value_when_unpinning() {
        // Explicit modes pin directly regardless of frontend hint or OS state.
        assert!(resolve_macos_frame_dark(Some(tauri::Theme::Dark), None, Some(false), || false));
        assert!(!resolve_macos_frame_dark(Some(tauri::Theme::Light), None, Some(true), || true));

        // Unpinning from Dark back to system on a light OS: frontend matchMedia still saw DarkAqua before
        // set_theme(None) ran, so OS preference must win.
        assert!(!resolve_macos_frame_dark(None, Some(tauri::Theme::Dark), Some(true), || false));
        assert!(resolve_macos_frame_dark(None, Some(tauri::Theme::Light), Some(false), || true));

        // Already following the OS: prefer the live frontend resolution, falling back to OS when absent.
        assert!(resolve_macos_frame_dark(None, None, Some(true), || false));
        assert!(!resolve_macos_frame_dark(None, None, Some(false), || true));
        assert!(resolve_macos_frame_dark(None, None, None, || true));
        assert!(!resolve_macos_frame_dark(None, None, None, || false));
    }
}
