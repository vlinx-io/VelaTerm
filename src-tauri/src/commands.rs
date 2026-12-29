//! Slim Tauri command entry points.
//!
//! Most desktop data commands converge on `desktop_call`: transport.ts routes frontend invoke calls
//! into the same `web::dispatch::dispatch` used by browser/remote clients and runs the entire call in
//! `spawn_blocking`, keeping the main thread responsive. Only commands requiring a direct native or
//! specialized channel remain here: hot-path PTY writes/resizes, PTY spawn/kill, binary replay and
//! image persistence, native windows/views, and host management. Other data logic lives in
//! `command_core`, `web/dispatch.rs`, or lower modules and is reached through `desktop_call`.

use std::io::Read;
use std::time::{Duration, UNIX_EPOCH};

use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::agent::server::HookServer;
use crate::db::{repo, Db};
use crate::files;
use crate::host::AppCtx;
use crate::models::SessionKind;
use crate::pty::manager::{PtyManager, SpawnResult};
use crate::web::{DeviceEntry, PairingInfo};

/// Take and clear an unconsumed `vela <path>` request. The frontend checks after installing its
/// listener; second-instance events use the same wake-only event plus queued payload to avoid races.
#[tauri::command]
pub fn take_open_project_request(pending: State<crate::PendingOpenProject>) -> Option<String> {
    pending.0.lock().unwrap().take()
}

/// Quit-confirmation handshake. The run-loop emits `app://quit-requested` instead of showing a native dialog;
/// the frontend acknowledges immediately, then reports the user's decision. These are pure in-memory flag
/// updates plus the exit call, so a synchronous command is correct here.
///
/// Acknowledge that the frontend dialog is on screen, cancelling the native-dialog watchdog.
#[tauri::command]
pub fn quit_prompt_ack(state: State<crate::QuitState>) {
    state
        .acked
        .store(true, std::sync::atomic::Ordering::SeqCst);
}

/// The user approved the exit, or closing just the main window. Any workspace snapshot has already been
/// written by the frontend. Closing the window hands the blocking session teardown to a background thread.
#[tauri::command]
pub fn confirm_quit(app: AppHandle, state: State<crate::QuitState>) {
    use std::sync::atomic::Ordering;
    state.pending.store(false, Ordering::SeqCst);
    if state.close_window.load(Ordering::SeqCst) {
        crate::close_main_window(&app);
        return;
    }
    state.confirmed.store(true, Ordering::SeqCst);
    app.exit(0);
}

/// The user dismissed the dialog. Clearing `pending` lets a later quit request prompt again.
#[tauri::command]
pub fn cancel_quit(state: State<crate::QuitState>) {
    use std::sync::atomic::Ordering;
    state.pending.store(false, Ordering::SeqCst);
    state.acked.store(false, Ordering::SeqCst);
}

/// VS Code-style shell command management. Native macOS settings/menu actions query, install, or
/// uninstall `vela` directly so browser/remote clients cannot modify the host PATH.
/// All three touch the filesystem — walking PATH directories, writing or removing the launcher — so they
/// run on the blocking pool even though each is normally quick.
#[tauri::command]
pub async fn vela_command_status() -> crate::agent::spawn_cli::UserCliStatus {
    tauri::async_runtime::spawn_blocking(crate::agent::spawn_cli::user_cli_status)
        .await
        // A join failure means the probe never ran; report "not installed" rather than a stale claim.
        .unwrap_or(crate::agent::spawn_cli::UserCliStatus {
            installed: false,
            path: None,
            conflict: None,
        })
}

#[tauri::command]
pub async fn install_vela_command() -> Result<crate::agent::spawn_cli::UserCliStatus, String> {
    tauri::async_runtime::spawn_blocking(crate::agent::spawn_cli::install_user_cli)
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn uninstall_vela_command() -> Result<crate::agent::spawn_cli::UserCliStatus, String> {
    tauri::async_runtime::spawn_blocking(crate::agent::spawn_cli::uninstall_user_cli)
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())
}

// ─────────────────────────── Unified desktop dispatch ───────────────────────────

/// Remote windows log to their local desktop host, retaining the native window identity.
#[tauri::command]
pub async fn record_split_trace(
    ctx: State<'_, AppCtx>,
    window: tauri::WebviewWindow,
    entry: crate::split_trace::Entry,
) -> Result<bool, String> {
    let ctx = ctx.inner().clone();
    let label = window.label().to_owned();
    tauri::async_runtime::spawn_blocking(move || {
        crate::split_trace::record(&ctx, &label, entry)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Unified desktop entry point for frontend `invoke(cmd, args)`. It shares browser/remote dispatch
/// and moves the full call to the blocking pool, keeping data commands off the UI thread. Hot-path
/// typing, native windows/views, and host management remain direct allowlisted commands; see
/// `DIRECT_DESKTOP_CMDS` in transport.ts.
///
/// Details: the shared `State<AppCtx>` clones only its `Arc<AppHandle>` rather than `AppHandle` itself,
/// avoiding cross-thread runtime-context clones/drops on every RPC. The source
/// is `DESKTOP_SOURCE` (`"desktop"`). Dispatch returns serialized JSON as `Result<Value, String>`,
/// preserving the browser shape and camelCase argument keys.
#[tauri::command]
pub async fn desktop_call(
    ctx: State<'_, AppCtx>,
    cmd: String,
    args: serde_json::Value,
    diagnostic_request_id: Option<String>,
    diagnostic_operation_id: Option<String>,
) -> Result<serde_json::Value, String> {
    let ctx = ctx.inner().clone();
    let queued = std::time::Instant::now();
    tauri::async_runtime::spawn_blocking(move || {
        let _context=crate::diagnostics::Context::enter(diagnostic_request_id.as_deref());
        let _operation=crate::diagnostics::Operation::enter(diagnostic_operation_id.as_deref());
        // Queue time is how long this call waited for a thread in the blocking pool. It climbs when the pool
        // is saturated, and the frontend cannot tell that apart from a frozen application even though the UI
        // thread is free — so past the threshold it is reported at WARN, which survives the default log level.
        let queue_ms = queued.elapsed().as_millis() as u64;
        let level = if queue_ms >= RPC_QUEUE_REPORT_MS { "WARN" } else { "DEBUG" };
        crate::diagnostics::record(level, "rpc_queue", serde_json::json!({"command":cmd,"requestId":diagnostic_request_id,"queueMs":queue_ms}));
        crate::web::dispatch::dispatch(
            &ctx,
            &cmd,
            &args,
            crate::pty::manager::DESKTOP_SOURCE,
            // The desktop shell is the machine owner's own UI: always a local, fully trusted origin.
            crate::web::dispatch::CallOrigin::Local,
        )
    })
    .await
    .map_err(|e| format!("desktop_call background task failed: {e}"))?
}

// ─────────────────────────── PTY ───────────────────────────

/// Start a PTY session and return its child PID plus any typed-session launch command.
///
/// Restore remembered agent conversations. Missing Codex history fails explicitly instead of
/// starting an empty conversation; other agents retain their existing fallback policy.
///
/// This async command moves SQLite queries, resume validation, openpty/fork, and spawn-slot polling
/// off the main thread. The frontend already awaits it, and per-session spawn serialization preserves
/// ordering. pty_write/resize/kill deliberately remain synchronous because IPC arrival order protects
/// keystroke ordering and prevents a delayed kill from terminating a replacement session.
#[allow(clippy::too_many_arguments)]
#[tauri::command(async)]
pub fn pty_spawn(
    ctx: State<AppCtx>,
    state: State<PtyManager>,
    hooks: State<HookServer>,
    db: State<Db>,
    session_id: String,
    kind: SessionKind,
    shell: Option<String>,
    cwd: Option<String>,
    // Current UI brightness sets COLORFGBG for TUIs that do not query OSC 11.
    dark: Option<bool>,
    cols: u16,
    rows: u16,
    // Initial child-task prompt, supplied only on first launch as a positional agent argument.
    initial_prompt: Option<String>,
    // Inject the light/dark theme into Claude settings because ConPTY cannot detect the real background.
    theme: Option<String>,
    on_output: Channel<InvokeResponseBody>,
    diagnostic_request_id: Option<String>,
    diagnostic_operation_id: Option<String>,
) -> Result<SpawnResult, String> {
    let _diagnostic_context = crate::diagnostics::Context::enter(diagnostic_request_id.as_deref());
    let _operation=crate::diagnostics::Operation::enter(diagnostic_operation_id.as_deref());
    let mut diagnostic = crate::diagnostics::Span::new("pty_prepare", serde_json::json!({"sessionId":session_id}));
    // Read the resume ID and pending-fork flag under a short lock, then verify the transcript exists.
    let (in_db, mut resume_id, fork, agent_args, perm, created_at) = {
        let conn = db.conn.lock().unwrap();
        let session = repo::get_session(&conn, &session_id)?;
        let in_db = session.is_some();
        let resume = session.as_ref().and_then(|s| s.agent_session_id.clone());
        let created_at = session.as_ref().map(|s| s.created_at).unwrap_or(0);
        let fork = repo::get_fork_pending(&conn, &session_id)?;
        // Append configured custom arguments unchanged on every launch and resume.
        let args = repo::get_agent_args(&conn, &session_id)?;
        // Map permission mode to agent-specific flags and prepend them to custom arguments.
        let perm = repo::get_permission_mode(&conn, &session_id)?;
        let perm = crate::agent::permission_catalog::effective(&conn, kind, perm.as_deref())?;
        let args =
            crate::agent::inject::merge_permission_flag(kind, perm.as_deref(), args.as_deref());
        (in_db, resume, fork, args, perm, created_at)
    };
    // Reject stale sessions deleted by another client to avoid orphan shells. Ephemeral split-pane
    // sessions with the eph- prefix are intentionally absent from the database and remain allowed.
    if !in_db && !session_id.starts_with("eph-") {
        return Err("Session has been deleted".to_string());
    }
    // Codex validation runs in PtyManager after the existing-process attach path.
    if kind != SessionKind::Codex {
        resume_id = crate::agent::resume::checked_resume_id(kind, resume_id)?;
    }
    if kind == SessionKind::Pi && resume_id.is_none() && !fork && in_db {
        if let Some(cwd_for_repair) = cwd.as_deref() {
            let created = created_at.max(0) as u64;
            let since = UNIX_EPOCH + Duration::from_secs(created.saturating_sub(10));
            for agent_id in crate::agent::resume::capture_pi_session_candidates_oldest_first_since(
                Some(cwd_for_repair),
                since,
            ) {
                let changed = {
                    let conn = db.conn.lock().unwrap();
                    repo::claim_agent_session_id(&conn, &session_id, &agent_id, SessionKind::Pi)?
                };
                if changed {
                    ctx.emit(crate::host::TREE_CHANGED, ());
                    resume_id = Some(agent_id);
                    break;
                }
            }
        }
    }

    diagnostic.success();
    drop(diagnostic);
    // Wrap the Tauri binary Channel as a transport-neutral OutputSink so desktop and WebSocket clients
    // share subscription fan-out/replay. A failed send returns false and removes the stale subscriber.
    let sink: crate::pty::session::OutputSink = Box::new(move |bytes: &[u8]| {
        on_output
            .send(InvokeResponseBody::Raw(bytes.to_vec()))
            .is_ok()
    });

    state.spawn(
        ctx.inner().clone(),
        session_id,
        kind,
        shell,
        cwd,
        dark,
        cols,
        rows,
        hooks.endpoint(),
        resume_id,
        fork,
        initial_prompt,
        agent_args,
        perm,
        theme,
        crate::pty::manager::DESKTOP_SOURCE,
        false, // Desktop has no reconnect reattach mode; always perform normal spawn-or-attach.
        sink,
    )
}

/// Queue delay at which a backend call is reported. Well below it the frontend still feels immediate; at a
/// quarter second a click already appears to have been ignored.
const RPC_QUEUE_REPORT_MS: u64 = 250;

/// How long a command that runs on the UI thread may take before it is reported.
///
/// These commands are deliberately synchronous (see the command discipline in CLAUDE.md), which means they
/// execute on the thread that also drives drawing and input for every window. The average is uninteresting;
/// what matters is the occasional call that blocks the event loop long enough to be felt, and 50 ms is
/// roughly where that begins.
pub(crate) const UI_THREAD_REPORT_THRESHOLD: std::time::Duration = std::time::Duration::from_millis(50);

/// Write keystroke data to a session. Input does not participate in size ownership.
#[tauri::command]
pub fn pty_write(state: State<PtyManager>, session_id: String, data: String) -> Result<(), String> {
    // Timed by hand rather than with a `Slow` guard: this runs on every keystroke, so the fast path must
    // not build a diagnostic payload that is thrown away.
    let started = std::time::Instant::now();
    let outcome = state.write(&session_id, &data, false);
    let elapsed = started.elapsed();
    if elapsed >= UI_THREAD_REPORT_THRESHOLD {
        crate::diagnostics::record(
            "WARN",
            "ui_thread_slow",
            serde_json::json!({"command":"pty_write","sessionId":session_id,"durationMs":elapsed.as_millis() as u64}),
        );
    }
    outcome
}

/// Resize a PTY only for takeover, no owner, or the current owner; otherwise ignore it. Successful
/// changes broadcast `Resized`. `takeover` is an explicit “fit this window” action and defaults false.
#[tauri::command]
pub fn pty_resize(
    ctx: State<AppCtx>,
    state: State<PtyManager>,
    session_id: String,
    cols: u16,
    rows: u16,
    takeover: Option<bool>,
) -> Result<(), String> {
    let _slow = crate::diagnostics::Slow::new(
        "ui_thread_slow",
        UI_THREAD_REPORT_THRESHOLD,
        serde_json::json!({"command":"pty_resize","sessionId":session_id}),
    );
    state.resize(
        &ctx,
        &session_id,
        cols,
        rows,
        crate::pty::manager::DESKTOP_SOURCE,
        takeover.unwrap_or(false),
    )
}

/// Terminate a session.
///
/// `reason` says whether a new process for this same session follows (`restart`) or the session is going
/// away (`close`); it travels out on `pty://killed/{id}` so other clients keep or close their pane. An
/// absent reason reads as `close`.
#[tauri::command]
pub fn pty_kill(
    state: State<PtyManager>,
    session_id: String,
    reason: Option<String>,
) -> Result<(), String> {
    let _slow = crate::diagnostics::Slow::new(
        "ui_thread_slow",
        UI_THREAD_REPORT_THRESHOLD,
        serde_json::json!({"command":"pty_kill","sessionId":session_id}),
    );
    state.kill(
        &session_id,
        crate::pty::manager::DESKTOP_SOURCE,
        crate::pty::session::KillReason::parse(reason.as_deref()),
    )
}

// ─────────────────────────── Replay, Git Bash, and tree management ───────────────────────────
/// Return a session's runtime working directory for split-pane inheritance.
///
/// Runs on the blocking pool because reading a process cwd performs OS/filesystem checks (`proc_pidinfo`
/// on macOS, `/proc` on Linux, plus directory existence validation).
#[tauri::command]
pub async fn get_session_cwd(
    state: State<'_, PtyManager>,
    session_id: String,
) -> Result<Option<String>, String> {
    // Look the PID up here — an in-memory map read — so no State borrow has to cross into the closure.
    let pid = state.cwd_pid(&session_id);
    tauri::async_runtime::spawn_blocking(move || pid.and_then(crate::pty::manager::process_cwd))
        .await
        .map_err(|e| format!("Failed to read working directory: {e}"))
}

/// List shells available for terminal sessions (cmd, PowerShell, Git Bash, WSL, etc. on Windows).
#[tauri::command]
pub async fn list_shells(app: AppHandle) -> Vec<crate::pty::manager::ShellOption> {
    // The data directory locates bundled Git Bash; failure merely omits that optional entry.
    let data_dir = app.path().app_data_dir().ok();
    // WSL detection launches `wsl.exe --list --quiet`, so run it in the blocking pool. Other systems
    // immediately return an empty list.
    tauri::async_runtime::spawn_blocking(move || {
        crate::pty::manager::available_shells(data_dir.as_deref())
    })
    .await
    .unwrap_or_default()
}

/// Return host-specific installation guidance for a missing agent, or None when unsupported.
#[tauri::command]
pub fn agent_install_recipe(agent: String) -> Option<crate::agent::install::InstallRecipe> {
    crate::agent::install::install_recipe(&agent)
}

/// Full Git Bash installation state used by the shell menu.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitbashStatus {
    /// Whether any bundled-minimal or downloaded-full Git Bash is available.
    pub available: bool,
    /// Whether the full edition with commands such as git/ssh is installed.
    pub full_installed: bool,
}

/// Query Git Bash state; non-Windows platforms always return false. Probing means stat-ing files under
/// the app data directory, so it runs on the blocking pool.
#[tauri::command]
pub async fn gitbash_status(app: AppHandle) -> GitbashStatus {
    tauri::async_runtime::spawn_blocking(move || gitbash_status_blocking(app))
        .await
        .unwrap_or(GitbashStatus {
            available: false,
            full_installed: false,
        })
}

fn gitbash_status_blocking(app: AppHandle) -> GitbashStatus {
    #[cfg(windows)]
    {
        let dd = app.path().app_data_dir().ok();
        let available = dd
            .as_deref()
            .map(|d| crate::agent::gitbash::default_bash(d).is_some())
            .unwrap_or(false);
        let full_installed = dd
            .as_deref()
            .map(crate::agent::gitbash::full_installed)
            .unwrap_or(false);
        GitbashStatus {
            available,
            full_installed,
        }
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        GitbashStatus {
            available: false,
            full_installed: false,
        }
    }
}

/// Download/install full Git Bash in the background and report progress through events:
/// `gitbash://download`（{phase:"download",received,total} / {phase:"extract"}）、
/// `gitbash://download-done` and `gitbash://download-error`. Only Windows downloads anything.
#[tauri::command]
pub async fn download_full_gitbash(app: AppHandle) -> Result<(), String> {
    // The download itself already runs on its own thread; this hop keeps the preceding data-directory
    // lookup and installed-state probe — both filesystem work — off the main thread as well.
    tauri::async_runtime::spawn_blocking(move || download_full_gitbash_blocking(app))
        .await
        .map_err(|e| format!("failed to start the Git Bash download: {e}"))?
}

fn download_full_gitbash_blocking(app: AppHandle) -> Result<(), String> {
    #[cfg(windows)]
    {
        use tauri::Emitter;
        let dd = app
            .path()
            .app_data_dir()
            .map_err(|e| format!("data dir unavailable: {e}"))?;
        // Report completion immediately when already installed, preserving idempotence.
        if crate::agent::gitbash::full_installed(&dd) {
            let _ = app.emit("gitbash://download-done", ());
            return Ok(());
        }
        let app2 = app.clone();
        std::thread::spawn(move || {
            use crate::agent::gitbash::FullProgress;
            // Emit progress about every 512 KB rather than flooding IPC with 64 KB chunks.
            let last = std::cell::Cell::new(0u64);
            let cb = |p: FullProgress| match p {
                FullProgress::Downloading { received, total } => {
                    let step = received.saturating_sub(last.get()) >= 512 * 1024;
                    if step || (total != 0 && received >= total) {
                        last.set(received);
                        let _ = app2.emit(
                            "gitbash://download",
                            serde_json::json!({"phase":"download","received":received,"total":total}),
                        );
                    }
                }
                FullProgress::Extracting => {
                    let _ = app2.emit("gitbash://download", serde_json::json!({"phase":"extract"}));
                }
            };
            match crate::agent::gitbash::download_full(&dd, &cb) {
                Ok(()) => {
                    let _ = app2.emit("gitbash://download-done", ());
                }
                Err(e) => {
                    let _ = app2.emit("gitbash://download-error", e);
                }
            }
        });
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = app;
        Err("downloading Git Bash is only supported on Windows".to_string())
    }
}

// ─────────────────────────── Recording replay (binary Channel) ───────────────────────────

/// Stream a terminal recording in chunks to a read-only xterm. Return an empty replay, not an error,
/// when the session has never produced a recording.
///
/// Reading runs on the blocking pool: a recording is a whole session's output and can reach tens of
/// megabytes, so looping over it on the main thread would freeze the window for the entire replay.
#[tauri::command]
pub async fn read_recording(
    app: AppHandle,
    session_id: String,
    on_chunk: Channel<InvokeResponseBody>,
) -> Result<(), String> {
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to get data directory: {e}"))?;
    tauri::async_runtime::spawn_blocking(move || {
        let path = data_dir
            .join("recordings")
            .join(format!("{session_id}.log"));
        if !path.exists() {
            return Ok(());
        }
        let mut file =
            std::fs::File::open(&path).map_err(|e| format!("Failed to open recording: {e}"))?;
        let mut buf = [0u8; 65536];
        loop {
            match file.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    on_chunk
                        .send(InvokeResponseBody::Raw(buf[..n].to_vec()))
                        .map_err(|e| format!("Failed to send replay chunk: {e}"))?;
                }
                Err(e) => return Err(format!("Failed to read recording: {e}")),
            }
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("Failed to read recording: {e}"))?
}

// ─────────────────────────── Image persistence & clipboard image (raw binary IPC) ──────────────

fn percent_decode_utf8(input: &str) -> Result<String, String> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return Err("Invalid percent-encoded header".to_string());
            }
            let hi = (bytes[i + 1] as char).to_digit(16);
            let lo = (bytes[i + 2] as char).to_digit(16);
            let (Some(hi), Some(lo)) = (hi, lo) else {
                return Err("Invalid percent-encoded header".to_string());
            };
            out.push(((hi << 4) | lo) as u8);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "Header value is not valid UTF-8".to_string())
}

fn header_decoded(request: &tauri::ipc::Request<'_>, name: &str) -> Result<Option<String>, String> {
    let Some(value) = request.headers().get(name) else {
        return Ok(None);
    };
    let raw = value
        .to_str()
        .map_err(|_| format!("Header `{name}` is not valid ASCII"))?;
    percent_decode_utf8(raw).map(Some)
}

fn encode_rgba_png_fast(rgba: &[u8], width: u32, height: u32) -> Result<Vec<u8>, String> {
    use image::codecs::png::{CompressionType, FilterType, PngEncoder};
    use image::{ExtendedColorType, ImageEncoder};
    let mut out = Vec::with_capacity((rgba.len() / 4).max(1024));
    let encoder = PngEncoder::new_with_quality(&mut out, CompressionType::Fast, FilterType::Sub);
    encoder
        .write_image(rgba, width, height, ExtendedColorType::Rgba8)
        .map_err(|e| format!("Failed to encode clipboard image: {e}"))?;
    Ok(out)
}

/// Read an encoded image (PNG/JPEG/GIF/WebP) from the native clipboard and return raw binary bytes.
///
/// On macOS this reads already-encoded pasteboard representations (`public.png`, `public.jpeg`, etc.)
/// directly, avoiding a full-resolution RGBA decode, multi-megabyte IPC copy, and main-thread canvas
/// PNG re-encode. Returns an empty binary response when the clipboard contains no image.
#[tauri::command]
pub async fn clipboard_read_image(app: AppHandle) -> Result<tauri::ipc::Response, String> {
    let bytes = tauri::async_runtime::spawn_blocking(move || -> Result<Vec<u8>, String> {
        #[cfg(target_os = "macos")]
        {
            if let Some(native) = crate::file_clipboard::read_native_image() {
                match native {
                    crate::file_clipboard::NativeClipboardImage::Encoded(bytes) => {
                        return Ok(bytes);
                    }
                    crate::file_clipboard::NativeClipboardImage::Tiff(tiff_bytes) => {
                        if let Ok(img) = image::load_from_memory_with_format(
                            &tiff_bytes,
                            image::ImageFormat::Tiff,
                        ) {
                            let rgba = img.to_rgba8();
                            return encode_rgba_png_fast(
                                rgba.as_raw(),
                                rgba.width(),
                                rgba.height(),
                            );
                        }
                    }
                }
            }
        }
        use tauri_plugin_clipboard_manager::ClipboardExt;
        match app.clipboard().read_image() {
            Ok(img) => encode_rgba_png_fast(img.rgba(), img.width(), img.height()),
            Err(_) => Ok(Vec::new()),
        }
    })
    .await
    .map_err(|e| format!("Failed to read clipboard image: {e}"))??;
    Ok(tauri::ipc::Response::new(bytes))
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacySavePastedImageArgs {
    bytes: Vec<u8>,
    ext: String,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct LegacySaveDocImageArgs {
    doc_path: String,
    bytes: Vec<u8>,
    ext: String,
}

/// Save a pasted/dropped image to a temporary file and return its absolute path for an agent. Desktop
/// calls this directly with a raw binary body (`x-vlx-ext` header) to avoid serializing multi-megabyte
/// JSON number arrays; legacy JSON callers remain supported. Browser/remote invokes the same files
/// implementation over WebSocket.
#[tauri::command]
pub async fn save_pasted_image(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let (bytes, ext) = match request.body() {
        tauri::ipc::InvokeBody::Raw(raw) => {
            let ext = header_decoded(&request, "x-vlx-ext")?.unwrap_or_else(|| "png".to_string());
            (raw.clone(), ext)
        }
        tauri::ipc::InvokeBody::Json(val) => {
            let args: LegacySavePastedImageArgs = serde_json::from_value(val.clone())
                .map_err(|e| format!("Invalid image payload: {e}"))?;
            (args.bytes, args.ext)
        }
    };
    tauri::async_runtime::spawn_blocking(move || files::save_pasted_image(&bytes, &ext))
        .await
        .map_err(|e| format!("Failed to save image: {e}"))?
}

/// Persist a Markdown image under a sibling `assets/` directory and return its document-relative path,
/// unlike temporary absolute-path agent images. Accepts either a raw binary body (`x-vlx-doc-path` and
/// `x-vlx-ext` headers) or the legacy JSON payload.
#[tauri::command]
pub async fn save_doc_image(request: tauri::ipc::Request<'_>) -> Result<String, String> {
    let (doc_path, bytes, ext) = match request.body() {
        tauri::ipc::InvokeBody::Raw(raw) => {
            let doc_path = header_decoded(&request, "x-vlx-doc-path")?
                .filter(|p| !p.is_empty())
                .ok_or_else(|| "Missing document path header".to_string())?;
            let ext = header_decoded(&request, "x-vlx-ext")?.unwrap_or_else(|| "png".to_string());
            (doc_path, raw.clone(), ext)
        }
        tauri::ipc::InvokeBody::Json(val) => {
            let args: LegacySaveDocImageArgs = serde_json::from_value(val.clone())
                .map_err(|e| format!("Invalid document image payload: {e}"))?;
            (args.doc_path, args.bytes, args.ext)
        }
    };
    tauri::async_runtime::spawn_blocking(move || files::save_doc_image(&doc_path, &bytes, &ext))
        .await
        .map_err(|e| format!("Failed to save image: {e}"))?
}

// ─────────────────────────── Browser remote-access host management ───────────────────────────

/// Generate a browser pairing link with shared token and server public key in the URL fragment.
/// `address` chooses the interface IP; rotate replaces the token, invalidates old links, and clears devices.
#[tauri::command]
pub async fn web_pairing_create(
    ctx: State<'_, AppCtx>,
    address: Option<String>,
    rotate: Option<bool>,
) -> Result<PairingInfo, String> {
    let ctx = ctx.inner().clone();
    // Rotation persists the new token to SQLite, so this is a disk write, not just a string build.
    tauri::async_runtime::spawn_blocking(move || {
        crate::command_core::web_pairing_create(
            &ctx,
            address,
            rotate.unwrap_or(false),
        )
    })
    .await
    .map_err(|e| format!("failed to create the pairing link: {e}"))?
}

/// List paired devices that have actually connected for the management panel.
#[tauri::command]
pub async fn web_devices_list(app: AppHandle) -> Vec<DeviceEntry> {
    let ctx = AppCtx::from_tauri(&app);
    tauri::async_runtime::spawn_blocking(move || {
        crate::command_core::web_devices_list(&ctx)
    })
    .await
    .unwrap_or_default()
}

/// Remove a device registration display entry. Shared links can still reconnect; rotate to revoke all.
/// Errors when the revocation cannot be persisted (it would silently return after the next restart).
#[tauri::command]
pub async fn web_device_revoke(ctx: State<'_, AppCtx>, device_id: String) -> Result<bool, String> {
    let ctx = ctx.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        crate::command_core::web_device_revoke(&ctx, &device_id)
    })
    .await
    .map_err(|e| format!("failed to revoke the device: {e}"))?
}

// ─────────────────────────── Remote connection window ───────────────────────────

/// Let a remote window save the files its page downloads.
///
/// URL and SSH windows download through `local_download`, which asks where to save and reports progress. Account
/// remote windows load an external origin with no IPC permissions and cannot reach it, so their Download action
/// still ends here, as does any other attachment link a page opens. Without a download handler wry lets WKWebView
/// try to display an attachment, which it cannot, so the request ended with no file and no error. Files go to the
/// OS Downloads folder under the name the webview already made unique. The outcome is reported to the page as a
/// DOM event through `eval`, which needs no IPC permission. macOS reports no path on completion, so the
/// destination is remembered from the request.
fn with_download_handler<'a, R: tauri::Runtime, M: Manager<R>>(
    builder: tauri::WebviewWindowBuilder<'a, R, M>,
) -> tauri::WebviewWindowBuilder<'a, R, M> {
    let pending: std::sync::Arc<std::sync::Mutex<std::collections::HashMap<String, std::path::PathBuf>>> = Default::default();
    builder.on_download(move |webview, event| {
        match event {
            tauri::webview::DownloadEvent::Requested { url, destination } => {
                if let Ok(mut map) = pending.lock() {
                    map.insert(url.to_string(), destination.clone());
                }
            }
            tauri::webview::DownloadEvent::Finished { url, path, success } => {
                let recorded = pending.lock().ok().and_then(|mut map| map.remove(url.as_str()));
                let detail = serde_json::json!({
                    "url": url.as_str(),
                    "path": path.or(recorded).map(|p| p.to_string_lossy().into_owned()),
                    "success": success,
                });
                let _ = webview.eval(&format!(
                    "window.dispatchEvent(new CustomEvent('vlx:download-finished',{{detail:{detail}}}))"
                ));
            }
            _ => {}
        }
        true
    })
}

/// Open a window connected to a remote vlx-term server, with initialization for auto-login/identity.
///
/// Do **not** load remote HTTPS directly: wry 0.55 WKWebView cannot handle the self-signed certificate
/// challenge and renders blank. Use the local TLS-terminating tunnel and load its loopback HTTP URL,
/// forwarding HTTP/WebSocket bytes to the remote endpoint.
///
/// This **must remain async**. A synchronous Tauri command blocks Windows' main event loop while
/// WebView2 controller creation itself needs that loop, deadlocking the entire app with a blank window.
/// Async execution leaves the loop free to complete `build()`. Do not convert it back to synchronous.
#[tauri::command]
pub async fn open_remote_window(
    app: AppHandle,
    pairing_url: String,
    password: Option<String>,
) -> Result<(), String> {
    // Parse host/port from the pairing URL for the tunnel and preserve #pair=... so wsClient performs
    // the same end-to-end encrypted handshake as a browser.
    let remote: url::Url = pairing_url
        .trim()
        .parse()
        .map_err(|e| format!("Invalid pairing link: {e}"))?;
    let host = remote
        .host_str()
        .ok_or("Pairing link is missing a hostname")?
        .to_string();
    let port = remote
        .port_or_known_default()
        .ok_or("Pairing link is missing a port")?;
    let fragment = remote.fragment().unwrap_or("");
    if !fragment.starts_with("pair=") {
        return Err("Pairing link is missing the #pair=… part".to_string());
    }
    let display_addr = format!("{host}:{port}");

    // Reuse a local tunnel for the remote endpoint and load its loopback URL with the pairing fragment.
    let local_port = crate::web::tunnel::ensure(host, port)?;
    let parsed: url::Url = format!("http://127.0.0.1:{local_port}/#{fragment}")
        .parse()
        .map_err(|e| format!("Failed to build tunnel address: {e}"))?;

    let label = format!("remote-{}", &uuid::Uuid::new_v4().to_string()[..8]);

    let addr_js = serde_json::to_string(&display_addr).unwrap_or_else(|_| "\"\"".into());

    // Optionally inject the panel password as __VLX_AUTOLOGIN__ for LoginGate/E2EE. If absent, show
    // the normal password page. It appears only in this window's initialization script, never argv/logs.
    let autologin_js = match password.as_deref().map(str::trim).filter(|p| !p.is_empty()) {
        Some(pw) => format!(
            "window.__VLX_AUTOLOGIN__={{password:{}}};",
            serde_json::to_string(pw).unwrap_or_else(|_| "\"\"".into())
        ),
        None => String::new(),
    };

    // Preserve __TAURI_INTERNALS__; __VLX_FORCE_BROWSER__ alone selects WebSocket transport, while
    // internals are needed to write OSC 52 selection copies to the local clipboard through the plugin.
    let titlebar_js = crate::titlebar_init_script();
    let defaults_js = remote_host_defaults_init_script(&app);
    let init_script = format!(
        r#"(function(){{
  window.__VLX_FORCE_BROWSER__=true;
  if(typeof window.OffscreenCanvas!=='undefined')window.OffscreenCanvas=undefined;
  {titlebar_js}
  {defaults_js}
  window.__VLX_REMOTE__={{address:{addr_js}}};
  {autologin_js}
}})();"#
    );

    // Runtime-created loopback remote contexts are not covered by configured capabilities. Grant the
    // minimal remote capability before building the window so startup zoom restoration cannot race load.
    grant_remote_window_capability(&app, &format!("remote-caps-{label}"), &label)
        .map_err(|e| format!("Failed to grant remote window capability: {e}"))?;

    let layout = crate::window_layout::policy();
    let base_title = format!("VelaTerm · Remote: {display_addr}");
    let win = crate::configure_integrated_window_builder(with_download_handler(
        tauri::WebviewWindowBuilder::new(&app, &label, tauri::WebviewUrl::External(parsed)),
    ))
        .title(&base_title)
        .inner_size(layout.fallback_width, layout.fallback_height)
        .min_inner_size(layout.min_width, layout.min_height)
        .visible(false)
        // Open with the chrome the user already chose instead of the OS default; see `set_native_theme`.
        .theme(crate::native_theme(&app))
        .initialization_script(&init_script)
        // Disable native drag/drop interception so macOS WKWebView delivers HTML5 image drops.
        .disable_drag_drop_handler()
        .build()
        .map_err(|e| format!("Failed to create remote window: {e}"))?;

    crate::window_badge::register(&app, &label, base_title);
    crate::window_layout::apply(&win);
    win.show().map_err(|e| format!("Failed to show remote window: {e}"))?;
    let _ = win.set_focus();
    Ok(())
}

/// Account Remote opens the relay's authorized URL in a browser-mode window. The page is the real app served
/// by this host through the account tunnel, not a bundled client. A one-time browser session minted with the
/// local device credential lets the window start without a separate web login; `grant_id` optionally opens
/// one shared range directly, otherwise the account page lists the ranges.
///
/// When `full_grant_id` names the device's workspace grant, the desktop first asks the host whether this
/// device has full access. If it does and both sides run the same version, the window instead loads this
/// desktop's bundled app from a loopback proxy that proves the device key to the host (see
/// `web::remote_proxy`). The result reports which access was opened and, when full access is waiting for the
/// owner's approval, the fingerprint to approve on the host.
#[tauri::command]
pub async fn open_account_remote_window(
    app: AppHandle,
    device_id: String,
    device_name: Option<String>,
    grant_id: Option<String>,
    full_grant_id: Option<String>,
) -> Result<serde_json::Value, String> {
    use crate::web::{e2ee::ServerKeys, remote_proxy};
    let id = uuid::Uuid::parse_str(&device_id).map_err(|_| "Invalid device ID")?;
    let mut outcome = serde_json::json!({"access": "chat"});
    if let Some(full) = full_grant_id.filter(|g| uuid::Uuid::parse_str(g).is_ok()) {
        let ctx = crate::host::AppCtx::from_tauri(&app);
        let device = id.to_string();
        let attempt = tauri::async_runtime::spawn_blocking(move || -> Result<_, String> {
            let relay = remote_proxy::RelaySession::open(&ctx, &device, &full)?;
            let keys = std::sync::Arc::new(ServerKeys::load_or_create(&ctx.data_dir()?)?);
            let probe = relay.probe(keys.public_key_b64())?;
            Ok((relay, keys, probe))
        })
        .await;
        // Full access is an upgrade; any failure here falls back to the regular window below.
        if let Ok(Ok((relay, keys, probe))) = attempt {
            let host_version = probe["version"].as_str().unwrap_or_default().to_string();
            let same_version = host_version == env!("CARGO_PKG_VERSION");
            if probe["access"] == "full" && same_version {
                if let Some(host_key) = probe["e2eeKey"].as_str() {
                    let proxy = std::sync::Arc::new(remote_proxy::start(relay, keys, host_key.to_string())?);
                    let url: url::Url = proxy.entry_url.parse().map_err(|e| format!("Invalid remote URL: {e}"))?;
                    let window = build_full_access_remote_window(&app, url, device_name.as_deref())?;
                    let keep = proxy.clone();
                    window.on_window_event(move |event| {
                        if matches!(event, tauri::WindowEvent::Destroyed) {
                            keep.stop();
                        }
                    });
                    return Ok(serde_json::json!({"access": "full"}));
                }
            }
            outcome["approval"] = probe["approval"].clone();
            outcome["fingerprint"] = probe["fingerprint"].clone();
            if probe["access"] == "full" && !same_version {
                outcome["hostVersion"] = serde_json::json!(host_version);
            }
        }
    }
    let ctx = crate::host::AppCtx::from_tauri(&app);
    let url = tauri::async_runtime::spawn_blocking(move || {
        crate::web::public_relay::browser_ticket_url(&ctx, &id.to_string(), grant_id.as_deref())
    })
    .await
    .map_err(|e| format!("Remote window task failed: {e}"))??;
    let parsed: url::Url = url.parse().map_err(|e| format!("Invalid remote URL: {e}"))?;
    build_account_remote_window(&app, parsed, device_name.as_deref())?;
    Ok(outcome)
}

/// Count open windows connected to another machine or workspace (URL, SSH, WSL and account Remote). They live
/// in this process, so quitting closes them too and the quit confirmation says so.
pub(crate) fn remote_window_count(app: &AppHandle) -> usize {
    app.webview_windows()
        .keys()
        .filter(|label| is_remote_window_label(label))
        .count()
}

pub(crate) fn is_remote_window_label(label: &str) -> bool {
    const PREFIXES: [&str; 4] = ["remote-", "ssh-", "wsl-", "account-remote-"];
    PREFIXES.iter().any(|p| label.starts_with(p))
}

/// Build an inline init snippet that seeds a fresh remote window's `localStorage` with this desktop
/// host's language, theme, and client-local UI preferences when those keys are absent, so opening a
/// new remote host matches the operator's local appearance without flashing or overwriting existing
/// per-origin choices.
fn remote_host_defaults_init_script(app: &AppHandle) -> String {
    let db = app.state::<Db>();
    let settings = db
        .conn
        .lock()
        .ok()
        .and_then(|conn| repo::get_app_settings(&conn).ok())
        .unwrap_or_default();
    let mut seed = serde_json::Map::new();
    for key in ["vlx-lang", "vlx-theme", "vlx-sound", "vlx-notify", "vlx-ui-zoom"] {
        if let Some(val) = settings.get(key) {
            seed.insert(key.to_string(), serde_json::Value::String(val.clone()));
        }
    }
    // Extract only client-local UI fields from the host's vlx-settings JSON so remote workspace
    // settings (like agentDefaults or defaultShell) are never pre-seeded from the local machine.
    if let Some(raw) = settings.get("vlx-settings") {
        if let Ok(serde_json::Value::Object(obj)) = serde_json::from_str::<serde_json::Value>(raw) {
            const LOCAL_FIELDS: &[&str] = &[
                "darkStyle", "lightStyle", "darkAccent", "lightAccent", "accent",
                "density", "paneStyle", "dividerStyle", "navLayout",
                "uiFontSize", "uiFontFamily", "uiMonoFontFamily",
                "termFontFamily", "termFontSize", "termLineHeight",
                "leftOptionAsMeta", "rightOptionAsMeta",
                "chatFontFamily", "chatCodeFontFamily", "chatFontSize",
                "chatLineHeight", "chatLetterSpacing", "shortcutOverrides",
            ];
            let mut filtered = serde_json::Map::new();
            for field in LOCAL_FIELDS {
                if let Some(val) = obj.get(*field) {
                    filtered.insert((*field).to_string(), val.clone());
                }
            }
            if !filtered.is_empty() {
                if let Ok(serialized) = serde_json::to_string(&filtered) {
                    seed.insert("vlx-settings".to_string(), serde_json::Value::String(serialized));
                }
            }
        }
    }
    if seed.is_empty() {
        return String::new();
    }
    let json = serde_json::to_string(&seed).unwrap_or_else(|_| "{}".into());
    format!(
        "try{{var _vlxSeed={json};for(var _k in _vlxSeed){{if(localStorage.getItem(_k)===null)localStorage.setItem(_k,_vlxSeed[_k]);}}}}catch(_e){{}}"
    )
}

/// Build a full-access account Remote window backed by the local `remote_proxy` loopback listener.
/// Mirrors `open_remote_window`: integrated titlebar chrome, host identity pill (`__VLX_REMOTE__`),
/// host UI defaults, and loopback runtime capabilities (local fonts, downloads, clipboard, zoom).
fn build_full_access_remote_window(
    app: &AppHandle,
    url: url::Url,
    device_name: Option<&str>,
) -> Result<tauri::WebviewWindow, String> {
    let label = format!("account-remote-{}", uuid::Uuid::new_v4().simple());
    let display_name = device_name
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Remote");
    let addr_js = serde_json::to_string(display_name).unwrap_or_else(|_| "\"Remote\"".into());
    let titlebar_js = crate::titlebar_init_script();
    let defaults_js = remote_host_defaults_init_script(app);
    let init_script = format!(
        r#"(function(){{
  window.__VLX_FORCE_BROWSER__=true;
  if(typeof window.OffscreenCanvas!=='undefined')window.OffscreenCanvas=undefined;
  {titlebar_js}
  {defaults_js}
  window.__VLX_REMOTE__={{address:{addr_js},transport:"remote"}};
}})();"#
    );

    grant_remote_window_capability(app, &format!("remote-caps-{label}"), &label)
        .map_err(|e| format!("Failed to grant remote window capability: {e}"))?;

    let layout = crate::window_layout::policy();
    let base_title = if device_name.map(str::trim).is_some_and(|s| !s.is_empty()) {
        format!("VelaTerm · Remote: {display_name}")
    } else {
        "VelaTerm · Remote".to_string()
    };
    let win = crate::configure_integrated_window_builder(with_download_handler(
        tauri::WebviewWindowBuilder::new(app, &label, tauri::WebviewUrl::External(url)),
    ))
        .title(&base_title)
        .inner_size(layout.fallback_width, layout.fallback_height)
        .min_inner_size(layout.min_width, layout.min_height)
        .visible(false)
        .theme(crate::native_theme(app))
        .initialization_script(&init_script)
        .disable_drag_drop_handler()
        .build()
        .map_err(|e| format!("Cannot open Remote window: {e}"))?;
    crate::window_badge::register(app, &label, base_title);
    crate::window_layout::apply(&win);
    win.show().map_err(|e| format!("Cannot show Remote window: {e}"))?;
    let _ = win.set_focus();
    Ok(win)
}

fn build_account_remote_window(
    app: &AppHandle,
    url: url::Url,
    device_name: Option<&str>,
) -> Result<tauri::WebviewWindow, String> {
    let label = format!("account-remote-{}", uuid::Uuid::new_v4().simple());
    // Force the browser transport: the external page has no Tauri IPC capability, and the app talks to the
    // host over the WebSocket tunnel instead. Keep __TAURI_INTERNALS__ for clipboard and notification APIs.
    let init_script = r#"(function(){
  window.__VLX_FORCE_BROWSER__=true;
  if(typeof window.OffscreenCanvas!=='undefined')window.OffscreenCanvas=undefined;
})();"#;
    let layout = crate::window_layout::policy();
    let base_title = match device_name.map(str::trim).filter(|s| !s.is_empty()) {
        Some(name) => format!("VelaTerm · Remote: {name}"),
        None => "VelaTerm · Remote".to_string(),
    };
    let win = with_download_handler(tauri::WebviewWindowBuilder::new(app, &label, tauri::WebviewUrl::External(url)))
        .title(&base_title)
        .inner_size(layout.fallback_width, layout.fallback_height)
        .min_inner_size(layout.min_width, layout.min_height)
        .visible(false)
        .theme(crate::native_theme(app))
        .initialization_script(init_script)
        .disable_drag_drop_handler()
        .build()
        .map_err(|e| format!("Cannot open Remote window: {e}"))?;
    crate::window_badge::register(app, &label, base_title);
    crate::window_layout::apply(&win);
    win.show().map_err(|e| format!("Cannot show Remote window: {e}"))?;
    let _ = win.set_focus();
    Ok(win)
}

/// Parse `(host, port)` from a pairing link; fingerprint trust is keyed by endpoint, not rotating token.
fn pairing_host_port(pairing_url: &str) -> Result<(String, u16), String> {
    let remote: url::Url = pairing_url
        .trim()
        .parse()
        .map_err(|e| format!("Invalid pairing link: {e}"))?;
    let host = remote
        .host_str()
        .ok_or("Pairing link is missing a hostname")?
        .to_string();
    let port = remote
        .port_or_known_default()
        .ok_or("Pairing link is missing a port")?;
    Ok((host, port))
}

/// Remote URL fingerprint probe result, shaped like SSH `HostKeyProbe` for frontend review.
#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UrlKeyProbe {
    /// Comparison state: known connects silently, new prompts once, and changed warns.
    pub status: crate::ssh_remote::HostKeyStatus,
    /// Uppercase colon-separated SHA-256 certificate fingerprint for user verification.
    pub fingerprint: String,
}

/// Probe the remote TLS fingerprint and compare it with host:port trust state, returning
/// known/new/changed. The pairing-link public key remains the primary MITM trust anchor; this is an
/// additional change warning that avoids repeated prompts.
///
/// TLS handshake is blocking network I/O up to eight seconds, so run it entirely in spawn_blocking.
/// The in-memory SQLite comparison is a quick read outside that task.
#[tauri::command]
pub async fn probe_remote_fingerprint(
    db: State<'_, Db>,
    pairing_url: String,
) -> Result<UrlKeyProbe, String> {
    let (host, port) = pairing_host_port(&pairing_url)?;
    let host_bg = host.clone();
    let fingerprint = tauri::async_runtime::spawn_blocking(move || {
        crate::web::tunnel::probe_fingerprint(&host_bg, port)
    })
    .await
    .map_err(|e| format!("fingerprint probe task failed: {e}"))??;
    let host_port = format!("{host}:{port}");
    let status = {
        let conn = db.conn.lock().unwrap();
        match repo::get_url_host_key(&conn, &host_port)? {
            None => crate::ssh_remote::HostKeyStatus::New,
            Some(fp) if fp == fingerprint => crate::ssh_remote::HostKeyStatus::Known,
            Some(_) => crate::ssh_remote::HostKeyStatus::Changed,
        }
    };
    Ok(UrlKeyProbe {
        status,
        fingerprint,
    })
}

/// After user confirmation, store this host:port fingerprint as TOFU trust. Unchanged fingerprints
/// become known; only changes warn. No network I/O, but the row lands in the on-disk SQLite database,
/// so the write runs on the blocking pool. The handle is taken as `AppHandle` rather than `State<Db>`
/// because a `State` borrow cannot cross into `spawn_blocking`.
#[tauri::command]
pub async fn url_trust_fingerprint(
    app: AppHandle,
    pairing_url: String,
    fingerprint: String,
) -> Result<(), String> {
    let (host, port) = pairing_host_port(&pairing_url)?;
    let host_port = format!("{host}:{port}");
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    tauri::async_runtime::spawn_blocking(move || {
        let db = app.state::<Db>();
        let conn = db.conn.lock().unwrap();
        repo::upsert_url_host_key(&conn, &host_port, &fingerprint, now)
    })
    .await
    .map_err(|e| format!("failed to store the fingerprint: {e}"))?
}

// ─────────────────────────── Developer tools ───────────────────────────

/// Open DevTools for the current window from the development-only frontend action.
///
/// Tauri compiles open_devtools only for debug/devtools builds, so cfg guards it and release builds
/// perform no action. The frontend likewise shows the button only under import.meta.env.DEV.
#[tauri::command]
pub fn open_devtools(window: tauri::WebviewWindow) {
    #[cfg(debug_assertions)]
    {
        window.open_devtools();
    }
    // open_devtools does not exist in release builds; intentionally consume the parameter.
    #[cfg(not(debug_assertions))]
    {
        let _ = window;
    }
}

/// Match native window chrome to the frontend's light/dark mode.
///
/// Windows keeps the system title bar, and Windows paints it light until `set_theme` turns on DWM's
/// immersive dark mode, leaving a white strip above a dark UI (issue #26 section 5). `mode` mirrors the
/// frontend's `ThemeMode`: `dark`/`light` pin the chrome, anything else (`system`) restores follow-the-OS
/// so a later OS change still reaches the title bar.
///
/// macOS reserves a strip above the web content for the title bar and composites its system chrome over the
/// window's web background using `NSWindow.appearance`. Updating both via `apply_window_frame` (`set_theme`
/// plus window/under-page background colors) keeps an explicit dark UI on a light OS from getting a light
/// frosted title bar over a dark strip, and restores OS tracking when switching back to `system`.
/// `WebviewWindow::theme()` cannot stand in: tao caches it when the window is built, before the application
/// has resolved its appearance, and on a dark system it can report Light for the whole session.
///
/// Remembering the value matters as much as applying it: windows opened later (remote/SSH) read it at build
/// time so they never flash the wrong chrome. `set_theme` only posts a message to the event loop and touches
/// no I/O, so a synchronous command is correct here.
#[tauri::command]
pub fn set_native_theme(app: AppHandle, mode: String, dark: Option<bool>) {
    let _slow = crate::diagnostics::Slow::new(
        "ui_thread_slow",
        UI_THREAD_REPORT_THRESHOLD,
        serde_json::json!({"command":"set_native_theme"}),
    );
    #[cfg(windows)]
    {
        let _ = dark;
        let theme = crate::theme_from_mode(&mode);
        if let Some(state) = app.try_state::<crate::NativeTheme>() {
            *state.0.lock().unwrap() = theme;
        }
        for (_, win) in app.webview_windows() {
            let _ = win.set_theme(theme);
        }
    }
    #[cfg(target_os = "macos")]
    {
        let theme = crate::theme_from_mode(&mode);
        let prev_theme = app
            .try_state::<crate::NativeTheme>()
            .and_then(|state| std::mem::replace(&mut *state.0.lock().unwrap(), theme));
        let dark = crate::resolve_macos_frame_dark(theme, prev_theme, dark, crate::os_prefers_dark);
        for (_, win) in app.webview_windows() {
            crate::apply_window_frame(&win, theme, dark);
        }
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    let _ = (app, mode, dark);
}

/// Report the host window's integrated title-bar chrome mode (`macos`, `windows-custom`, `linux-csd`,
/// `linux-tiling`, or `none`). Synchronous because it only reads compile-time target flags and process
/// environment variables with zero I/O.
#[tauri::command]
pub fn get_titlebar_chrome() -> &'static str {
    crate::titlebar_chrome_mode()
}

// ─────────────────────────── SSH remote connections ───────────────────────────

// SSH commands are async plus spawn_blocking because network/SSH/scp I/O must never occupy the UI thread.

/// Probe a remote host key and compare known_hosts so the frontend can confirm new/changed hosts.
#[tauri::command]
pub async fn ssh_probe_host(host: String) -> Result<crate::ssh_remote::HostKeyProbe, String> {
    tauri::async_runtime::spawn_blocking(move || crate::ssh_remote::probe_host_key(&host))
        .await
        .map_err(|e| format!("fingerprint probe task failed: {e}"))?
}

/// Store a user-confirmed fingerprint in known_hosts, replacing the old entry when changed.
#[tauri::command]
pub async fn ssh_trust_host(host: String, was_changed: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || crate::ssh_remote::trust_host(&host, was_changed))
        .await
        .map_err(|e| format!("trust-write task failed: {e}"))?
}

/// Perform the complete connection flow: detect the system, provision locally, probe/copy remotely,
/// start serve plus `-L` forwarding, and open an auto-login window. Return the disconnect session ID.
///
/// Provisioning may block for tens of seconds, so run it in spawn_blocking. Only the quick window
/// creation is scheduled on the main thread.
///
/// When remember=true and password auth succeeds, store the password in the system keyring; never
/// fall back to plaintext. If key auth fails, retry once with a remembered password before returning
/// AUTH_REQUIRED. Every successful connection upserts the host history.
#[tauri::command]
pub async fn ssh_connect(
    app: AppHandle,
    db: State<'_, Db>,
    host: String,
    password: Option<String>,
    remember: Option<bool>,
    shared_db: Option<bool>,
    mirror: Option<bool>,
    connect_id: Option<String>,
    diagnostic_request_id: Option<String>,
) -> Result<String, String> {
    // Registered before the blocking hop so a Stop click that arrives early is not lost.
    let cancel = crate::connect_cancel::register(connect_id);
    // Data mode defaults to an isolated database; true reuses the remote desktop release database.
    let shared_db = shared_db.unwrap_or(false);
    // Mirror mode defaults off. On, the connection follows the remote desktop app: it attaches to the
    // running app when there is one, else opens the app's database, else an isolated one (the data-mode
    // switch is then decided by the orchestration, see `ssh_remote::connect`).
    let mirror = mirror.unwrap_or(false);
    let data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("failed to get app data dir: {e}"))?;
    // Keyring service identifier matches the data-directory suffix and preserves dev/release isolation.
    let identifier = data_dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "io.vlinx.vlxterm".to_string());
    let remember = remember.unwrap_or(false);
    // Clone the keyring identifier for tunnel monitoring before moving the original into the closure.
    let identifier_watch = identifier.clone();
    let host_bg = host.clone();
    let app_ev = app.clone();
    let cancel_scope = cancel.handle();
    let r = tauri::async_runtime::spawn_blocking(move || {
        let _context=crate::diagnostics::Context::enter(diagnostic_request_id.as_deref());
        let _cancel = cancel_scope.enter();
        // Emit stage code and percentage through ssh://progress for localized frontend display.
        let progress = move |stage: &str, pct: Option<u8>| {
            let _ = app_ev.emit(
                "ssh://progress",
                serde_json::json!({ "stage": stage, "percent": pct }),
            );
        };
        // Use agent/key auth when no password is supplied; otherwise use the user's password.
        let mut used: Option<String> = password.clone();
        let auth = match password.as_deref() {
            Some(pw) => crate::ssh_remote::SshAuth::Password(pw.to_string()),
            None => crate::ssh_remote::SshAuth::Auto,
        };
        let mut res =
            crate::ssh_remote::connect(&data_dir, &host_bg, auth, shared_db, mirror, &progress);
        // If key auth fails without a supplied password, retry once from the keyring. Otherwise
        // preserve AUTH_REQUIRED so the frontend can prompt manually.
        if let Err(e) = &res {
            if password.is_none() && e.starts_with(crate::ssh_remote::AUTH_REQUIRED_TAG) && crate::connect_cancel::check().is_ok() {
                if let Some(pw) = crate::ssh_remote::load_password(&identifier, "ssh", &host_bg) {
                    // Adopt the remembered password only after success. On failure, keep AUTH_REQUIRED
                    // so a newly entered and remembered password can replace the stale one.
                    let retry = crate::ssh_remote::connect(
                        &data_dir,
                        &host_bg,
                        crate::ssh_remote::SshAuth::Password(pw.clone()),
                        shared_db,
                        mirror,
                        &progress,
                    );
                    if let Ok(ok) = retry {
                        used = Some(pw);
                        res = Ok(ok);
                    }
                }
            }
        }
        let result = res?;
        // Store only a password actually used with remember enabled. Keyring failure has no plaintext fallback.
        if remember {
            if let Some(pw) = &used {
                crate::ssh_remote::store_password(&identifier, "ssh", &host_bg, pw);
            }
        }
        Ok::<_, String>(result)
    })
    .await
    .map_err(|e| format!("connect task failed: {e}"))??;

    // Stopped after the remote side was already up: tear it down instead of opening a window. A service
    // this connect just started has no sessions yet, so it is stopped too; a reused one is left running.
    if cancel.is_cancelled() {
        let (host_c, session_c, stop) = (host.clone(), r.session.clone(), !r.reused && !r.desktop_link);
        let _ = tauri::async_runtime::spawn_blocking(move || {
            crate::ssh_remote::disconnect(&host_c, &session_c, stop);
        })
        .await;
        return Err(crate::connect_cancel::CANCELLED_TAG.to_string());
    }

    // Record the successful host in most-recent-first connection history.
    {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        let conn = db.conn.lock().unwrap();
        let _ = repo::upsert_ssh_host(&conn, &host, now, shared_db, mirror);
    }

    let session = r.session.clone();
    // Monitor the `ssh -N -L` child and rebuild on its original port after network/sleep/VPN loss so
    // WebSocket reconnection recovers transparently. After repeated failure, emit down for the banner
    // and wait for a vlx://ssh-reconnect user kick.
    {
        let app_tun = app.clone();
        let app_ports = app.clone();
        let session_tun = session.clone();
        crate::ssh_remote::watch_tunnel(
            host.clone(),
            session.clone(),
            identifier_watch,
            r.local_port,
            move |state, password| {
                let mut payload = serde_json::json!({ "session": session_tun, "state": state });
                if let Some(pw) = password {
                    payload["password"] = serde_json::Value::String(pw.to_string());
                }
                let _ = app_tun.emit("ssh://tunnel-state", payload);
            },
            move |snapshot| {
                let _ = app_ports.emit("ssh://ports-state", snapshot);
            },
        );
    }
    let app2 = app.clone();
    app.run_on_main_thread(move || {
        if let Err(e) = open_login_window(
            &app2,
            &host,
            &r.session,
            r.local_port,
            &r.password,
            r.desktop_link,
            RemoteWindowKind::Ssh,
        ) {
            crate::diagnostic_warn!("open ssh login window failed: {e}");
        }
    })
    .map_err(|e| format!("failed to schedule window open on main thread: {e}"))?;
    Ok(session)
}

/// Stop an in-flight `ssh_connect` / `wsl_connect` started with the same `connect_id`. The flow stops at
/// its next check and cleans up after itself. Synchronous: it only sets an in-memory flag.
#[tauri::command]
pub fn connect_cancel(connect_id: String) {
    crate::connect_cancel::cancel(&connect_id);
}

/// Disconnect SSH. With kill_remote, stop the persistent remote service and all its sessions before
/// closing forwarding/control; otherwise leave it running for reuse.
#[tauri::command]
pub async fn ssh_disconnect(host: String, session: String, kill_remote: bool) {
    let _ = tauri::async_runtime::spawn_blocking(move || {
        crate::ssh_remote::disconnect(&host, &session, kill_remote);
    })
    .await;
}

/// WSL preparation performs process, filesystem, and download I/O entirely off the UI thread.
#[tauri::command]
pub async fn wsl_connect(
    app: AppHandle,
    window: tauri::WebviewWindow,
    distribution: String,
    restart_existing: Option<bool>,
    connect_id: Option<String>,
    diagnostic_request_id: Option<String>,
) -> Result<String, String> {
    if window.label() != "main" { return Err("WSL connections can only be opened from the main window".into()); }
    let cancel = crate::connect_cancel::register(connect_id);
    let cancel_scope = cancel.handle();
    let app_bg = app.clone();
    let connection = tauri::async_runtime::spawn_blocking(move || {
        let _context = crate::diagnostics::Context::enter(diagnostic_request_id.as_deref());
        let _cancel = cancel_scope.enter();
        let mut span = crate::diagnostics::Span::new("wsl_connect", serde_json::json!({"command":"wsl_connect"}));
        let result = crate::wsl_remote::connect(&crate::host::AppCtx::from_tauri(&app_bg), &distribution, restart_existing.unwrap_or(false), &|stage, percent| {
            let _ = app_bg.emit_to("main", "wsl://progress", serde_json::json!({"stage":stage,"percent":percent}));
        });
        span.finish(&result);
        result
    }).await.map_err(|e| format!("WSL connection task failed: {e}"))??;
    // Stopped after the service came up: release it (stopping it only if this connect created it).
    if cancel.is_cancelled() {
        let session = connection.session.clone();
        let _ = tauri::async_runtime::spawn_blocking(move || crate::wsl_remote::connection_failed(&session)).await;
        return Err(crate::connect_cancel::CANCELLED_TAG.to_string());
    }
    let (port, password) = connection.address()?;
    // WebView2 creation must run from this async command, leaving the main event loop free.
    if let Err(error) = open_login_window(&app, &connection.distribution, &connection.session, port, &password, false, RemoteWindowKind::Wsl) {
        let session = connection.session.clone();
        let _ = tauri::async_runtime::spawn_blocking(move || crate::wsl_remote::connection_failed(&session)).await;
        return Err(error);
    }
    Ok(connection.session.clone())
}

#[derive(Clone, Copy, PartialEq)]
enum RemoteWindowKind { Ssh, Wsl }

impl RemoteWindowKind {
    fn name(self) -> &'static str { match self { Self::Ssh => "SSH", Self::Wsl => "WSL" } }
    fn disconnect(self, host: &str, session: &str, stop: bool) -> Result<(), String> {
        match self {
            Self::Ssh => { crate::ssh_remote::disconnect(host, session, stop); Ok(()) }
            Self::Wsl => crate::wsl_remote::disconnect(session, stop),
        }
    }
}

/// Grant a loopback remote window (`remote-*`, `ssh-*`, `wsl-*`) its minimal runtime capability:
/// local fonts and downloads, OSC 52 clipboard writes, native notifications, window/event routing,
/// external link opening (command + URL scope), and native webview page zoom.
fn grant_remote_window_capability<R: tauri::Runtime>(
    app: &AppHandle<R>,
    capability_id: &str,
    label: &str,
) -> tauri::Result<()> {
    app.add_capability(
        tauri::ipc::CapabilityBuilder::new(capability_id)
            .window(label.to_string())
            .remote("http://127.0.0.1:*".to_string())
            .permission("local-fonts:allow-catalog")
            .permission("local-download:allow-start")
            .permission("local-download:allow-cancel")
            .permission("clipboard-manager:allow-write-text")
            .permission("clipboard-manager:allow-write-image")
            .permission("clipboard-manager:allow-read-text")
            .permission("clipboard-manager:allow-read-image")
            .permission("notification:default")
            .permission("opener:allow-open-url")
            .permission("opener:allow-default-urls")
            .permission("core:event:allow-listen")
            .permission("core:event:allow-unlisten")
            .permission("core:event:allow-emit")
            .permission("core:window:allow-set-focus")
            .permission("core:window:allow-start-dragging")
            .permission("core:window:allow-start-resize-dragging")
            .permission("core:window:allow-minimize")
            .permission("core:window:allow-toggle-maximize")
            .permission("core:window:allow-internal-toggle-maximize")
            .permission("core:window:allow-close")
            .permission("core:window:allow-is-maximized")
            .permission("core:window:allow-is-fullscreen")
            .permission("core:webview:allow-set-webview-zoom"),
    )
}

struct PendingRemoteClose {
    epoch: u64,
    acked: std::sync::Arc<std::sync::atomic::AtomicBool>,
    host: String,
    session: String,
    kind: RemoteWindowKind,
    app: AppHandle,
    label: String,
    disconnecting: std::sync::Arc<std::sync::atomic::AtomicBool>,
}

fn remote_close_registry() -> &'static std::sync::Mutex<std::collections::HashMap<String, PendingRemoteClose>> {
    static REG: std::sync::OnceLock<std::sync::Mutex<std::collections::HashMap<String, PendingRemoteClose>>> =
        std::sync::OnceLock::new();
    REG.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
}

/// Remove and return a pending close entry only if it still matches the watchdog's `epoch` and has
/// not been acknowledged by the frontend, ensuring stale timers never supersede a newer close request.
fn take_pending_remote_close(label: &str, epoch: u64) -> Option<PendingRemoteClose> {
    let mut map = remote_close_registry().lock().ok()?;
    let should_take = map.get(label).is_some_and(|e| {
        e.epoch == epoch && !e.acked.load(std::sync::atomic::Ordering::SeqCst)
    });
    if should_take { map.remove(label) } else { None }
}

/// Stand down the native fallback watchdog once the remote window's frontend confirms it took over
/// the close confirmation dialog.
pub(crate) fn remote_close_ack(label: &str) {
    if let Ok(map) = remote_close_registry().lock() {
        if let Some(entry) = map.get(label) {
            entry.acked.store(true, std::sync::atomic::Ordering::SeqCst);
        }
    }
}

/// Execute the user's decision (`"stop"`, `"keep"`, or `"cancel"`) from the localized remote-close modal.
pub(crate) fn remote_close_reply(label: &str, action: &str) {
    let entry = remote_close_registry().lock().ok().and_then(|mut m| m.remove(label));
    let Some(entry) = entry else { return };
    match action {
        "stop" => begin_remote_close(entry, true),
        "keep" => begin_remote_close(entry, false),
        _ => {}
    }
}

/// Claim the per-window disconnect lock once, hide the window immediately so closing never feels
/// frozen while teardown runs, then disconnect and destroy the window on a background thread.
fn begin_remote_close(entry: PendingRemoteClose, close_service: bool) {
    if entry.disconnecting.swap(true, std::sync::atomic::Ordering::SeqCst) {
        return;
    }
    if let Some(w) = entry.app.get_webview_window(&entry.label) {
        let _ = w.hide();
    }
    std::thread::spawn(move || {
        use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
        if let Err(error) = entry.kind.disconnect(&entry.host, &entry.session, close_service) {
            entry.disconnecting.store(false, std::sync::atomic::Ordering::SeqCst);
            if let Some(w) = entry.app.get_webview_window(&entry.label) {
                let _ = w.show();
                let _ = w.set_focus();
            }
            entry
                .app
                .dialog()
                .message(error)
                .title("Cannot disconnect")
                .kind(MessageDialogKind::Error)
                .show(|_| {});
            return;
        }
        if let Some(w) = entry.app.get_webview_window(&entry.label) {
            let _ = w.destroy();
        }
    });
}

/// Native fallback dialog used only when the remote window's frontend fails to acknowledge a close
/// request within the watchdog timeout (for example, a frozen, older, or unauthenticated page).
fn show_native_remote_close_dialog(entry: PendingRemoteClose) {
    use tauri_plugin_dialog::{
        DialogExt, MessageDialogButtons, MessageDialogKind, MessageDialogResult,
    };
    // Native custom button labels also identify the callback result; keep dialog copy in English.
    const BTN_STOP: &str = "Stop server";
    const BTN_KEEP: &str = "Keep running";
    const BTN_CANCEL: &str = "Cancel";
    let app_dialog = entry.app.clone();
    app_dialog
        .dialog()
        .message(
            "\"Stop server\" shuts down the server and ends all active sessions in this workspace.\n\
             \"Keep running\" leaves it running so the next connection reuses it — sessions are preserved.\n\
             \"Cancel\" keeps this window open.",
        )
        .title("Disconnect remote")
        .kind(MessageDialogKind::Info)
        .buttons(MessageDialogButtons::YesNoCancelCustom(
            BTN_STOP.into(),
            BTN_KEEP.into(),
            BTN_CANCEL.into(),
        ))
        .show_with_result(move |result| {
            let close_service = match result {
                MessageDialogResult::Custom(s) if s == BTN_STOP => true,
                MessageDialogResult::Custom(s) if s == BTN_KEEP => false,
                _ => return,
            };
            begin_remote_close(entry, close_service);
        });
}

/// Open a window on the local HTTP forwarding port and inject its random password for LoginGate.
/// Unlike URL remote windows, SSH already encrypts transport, so no TLS-stripping tunnel or E2EE
/// pairing fragment is needed.
///
/// `desktop_link` marks a window whose tunnel leads into the remote desktop app itself. That process is
/// not this connection's to stop, so closing the window just leaves, exactly like a URL window; only a
/// headless service started by this client gets the stop-or-keep question.
fn open_login_window(
    app: &AppHandle,
    host: &str,
    session: &str,
    local_port: u16,
    password: &str,
    desktop_link: bool,
    kind: RemoteWindowKind,
) -> Result<(), String> {
    let parsed: url::Url = format!("http://127.0.0.1:{local_port}/")
        .parse()
        .map_err(|e| format!("failed to build local forward address: {e}"))?;
    let label = format!("{}-{}", kind.name().to_lowercase(), &uuid::Uuid::new_v4().to_string()[..8]);
    let addr_js = serde_json::to_string(host).unwrap_or_else(|_| "\"\"".into());
    let pw_js = serde_json::to_string(password).unwrap_or_else(|_| "\"\"".into());
    let session_js = serde_json::to_string(session).unwrap_or_else(|_| "\"\"".into());
    let kind_js = serde_json::to_string(&kind.name().to_lowercase()).unwrap();
    // Force WebSocket mode, provide auto-login, and identify the native connection for recovery events.
    let titlebar_js = crate::titlebar_init_script();
    let defaults_js = remote_host_defaults_init_script(app);
    let init_script = format!(
        r#"(function(){{
  window.__VLX_FORCE_BROWSER__=true;
  if(typeof window.OffscreenCanvas!=='undefined')window.OffscreenCanvas=undefined;
  {titlebar_js}
  {defaults_js}
  window.__VLX_REMOTE__={{address:{addr_js},session:{session_js},transport:{kind_js}}};
  window.__VLX_AUTOLOGIN__={{password:{pw_js}}};
}})();"#
    );

    let title = if desktop_link {
        format!("VelaTerm · SSH mirror: {host}")
    } else {
        format!("VelaTerm · {}: {host}", kind.name())
    };
    // Grant the same minimal runtime capability as open_remote_window, scoped to this loopback window.
    grant_remote_window_capability(app, &format!("connection-caps-{label}"), &label)
        .map_err(|e| format!("Failed to grant connection window capability: {e}"))?;

    let layout = crate::window_layout::policy();
    let win = crate::configure_integrated_window_builder(with_download_handler(
        tauri::WebviewWindowBuilder::new(app, &label, tauri::WebviewUrl::External(parsed)),
    ))
        .title(&title)
        .inner_size(layout.fallback_width, layout.fallback_height)
        .min_inner_size(layout.min_width, layout.min_height)
        .visible(false)
        // Open with the chrome the user already chose instead of the OS default; see `set_native_theme`.
        .theme(crate::native_theme(app))
        .initialization_script(&init_script)
        .disable_drag_drop_handler()
        .build()
        .map_err(|e| format!("Failed to create {} window: {e}", kind.name()))?;

    crate::window_badge::register(app, &label, title);

    // On connection-window close, ask whether to stop or preserve the detached service for reuse.
    // A window attached to the remote desktop app has nothing to stop: drop the tunnel and close.
    let host_owned = host.to_string();
    let session_owned = session.to_string();
    let app_for_close = app.clone();
    let label_for_close = label.clone();
    let disconnecting = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    let close_epoch = std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0));
    win.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::Destroyed) {
            if let Ok(mut map) = remote_close_registry().lock() {
                map.remove(&label_for_close);
            }
            if kind == RemoteWindowKind::Wsl {
                let session = session_owned.clone();
                std::thread::spawn(move || { let _ = crate::wsl_remote::disconnect(&session, false); });
            }
        }
        if let tauri::WindowEvent::CloseRequested { api, .. } = event {
            // Prevent closing until the user's choice has been handled.
            api.prevent_close();
            if disconnecting.load(std::sync::atomic::Ordering::SeqCst) { return; }
            let host = host_owned.clone();
            let session = session_owned.clone();
            let app2 = app_for_close.clone();
            let label2 = label_for_close.clone();
            let disconnecting = disconnecting.clone();
            if desktop_link {
                if disconnecting.swap(true, std::sync::atomic::Ordering::SeqCst) { return; }
                if let Some(w) = app2.get_webview_window(&label2) {
                    let _ = w.hide();
                }
                std::thread::spawn(move || {
                    let _ = kind.disconnect(&host, &session, false);
                    if let Some(w) = app2.get_webview_window(&label2) {
                        let _ = w.destroy();
                    }
                });
                return;
            }
            // Hand close confirmation to the localized, status-aware modal inside the remote window.
            // A repeat click while a previous request is still pending must not be dropped (the first
            // modal could have been lost to a reload, unmount, or older remote frontend); reissue with
            // a bumped epoch and a short grace period before falling back to the native dialog.
            let epoch = close_epoch.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;
            let acked = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
            let entry = PendingRemoteClose {
                epoch,
                acked: acked.clone(),
                host: host.clone(),
                session: session.clone(),
                kind,
                app: app2.clone(),
                label: label2.clone(),
                disconnecting: disconnecting.clone(),
            };
            let repeat = if let Ok(mut map) = remote_close_registry().lock() {
                map.insert(label2.clone(), entry).is_some()
            } else {
                false
            };
            let payload = serde_json::json!({
                "windowLabel": label2,
                "host": host,
                "session": session,
                "transport": kind.name().to_lowercase(),
            });
            let emitted = app2.emit_to(&label2, "vlx://remote-close-requested", payload).is_ok();
            if !emitted {
                if let Some(fallback) = take_pending_remote_close(&label2, epoch) {
                    show_native_remote_close_dialog(fallback);
                }
                return;
            }
            let grace = if repeat {
                std::time::Duration::from_millis(1200)
            } else {
                std::time::Duration::from_secs(5)
            };
            let label_watch = label2.clone();
            std::thread::spawn(move || {
                std::thread::sleep(grace);
                if acked.load(std::sync::atomic::Ordering::SeqCst) {
                    return;
                }
                if let Some(fallback) = take_pending_remote_close(&label_watch, epoch) {
                    show_native_remote_close_dialog(fallback);
                }
            });
        }
    });

    crate::window_layout::apply(&win);
    win.show().map_err(|e| format!("Failed to show {} window: {e}", kind.name()))?;
    let _ = win.set_focus();
    Ok(())
}

#[cfg(all(test, feature = "native-menu-tests"))]
mod tests {
    use super::*;

    #[test]
    fn remote_window_capability_allows_loopback_zoom_only_on_granted_window() {
        let mut context = tauri::test::mock_context(tauri::test::noop_assets());
        let mut native_context = crate::tauri_context();
        std::mem::swap(
            context.runtime_authority_mut(),
            native_context.runtime_authority_mut(),
        );
        let app = tauri::test::mock_builder().build(context).unwrap();
        let loopback: url::Url = "http://127.0.0.1:32718".parse().unwrap();
        let external: url::Url = "https://example.com".parse().unwrap();
        let granted_label = "ssh-zoom-test";
        let remote = tauri::WebviewWindowBuilder::new(
            &app,
            granted_label,
            tauri::WebviewUrl::External(loopback.clone()),
        )
        .build()
        .unwrap();
        let other = tauri::WebviewWindowBuilder::new(
            &app,
            "ssh-zoom-other",
            tauri::WebviewUrl::External(loopback.clone()),
        )
        .build()
        .unwrap();

        let zoom_request = |window: &tauri::WebviewWindow<tauri::test::MockRuntime>, url: &url::Url| {
            tauri::test::get_ipc_response(
                window,
                tauri::webview::InvokeRequest {
                    cmd: "plugin:webview|set_webview_zoom".into(),
                    callback: tauri::ipc::CallbackFn(0),
                    error: tauri::ipc::CallbackFn(1),
                    url: url.clone(),
                    body: serde_json::json!({ "label": window.label(), "value": 1.25 }).into(),
                    headers: Default::default(),
                    invoke_key: tauri::test::INVOKE_KEY.into(),
                },
            )
        };

        // Denied before granting the window capability.
        assert!(zoom_request(&remote, &loopback).is_err());

        grant_remote_window_capability(app.handle(), "connection-caps-ssh-zoom-test", granted_label).unwrap();

        // Allowed on the granted window for loopback URLs, and still denied elsewhere.
        assert!(zoom_request(&remote, &loopback).is_ok());
        assert!(zoom_request(&remote, &external).is_err());
        assert!(zoom_request(&other, &loopback).is_err());
    }

    #[test]
    fn remote_window_capability_allows_internal_toggle_maximize_only_on_granted_loopback_window() {
        let mut context = tauri::test::mock_context(tauri::test::noop_assets());
        let mut native_context = crate::tauri_context();
        std::mem::swap(
            context.runtime_authority_mut(),
            native_context.runtime_authority_mut(),
        );
        let app = tauri::test::mock_builder().build(context).unwrap();
        let loopback: url::Url = "http://127.0.0.1:32719".parse().unwrap();
        let external: url::Url = "https://example.com".parse().unwrap();
        let granted_label = "ssh-drag-max-test";
        let remote = tauri::WebviewWindowBuilder::new(
            &app,
            granted_label,
            tauri::WebviewUrl::External(loopback.clone()),
        )
        .build()
        .unwrap();
        let other = tauri::WebviewWindowBuilder::new(
            &app,
            "ssh-drag-max-other",
            tauri::WebviewUrl::External(loopback.clone()),
        )
        .build()
        .unwrap();

        let toggle_max_request = |window: &tauri::WebviewWindow<tauri::test::MockRuntime>, url: &url::Url| {
            tauri::test::get_ipc_response(
                window,
                tauri::webview::InvokeRequest {
                    cmd: "plugin:window|internal_toggle_maximize".into(),
                    callback: tauri::ipc::CallbackFn(0),
                    error: tauri::ipc::CallbackFn(1),
                    url: url.clone(),
                    body: serde_json::json!({}).into(),
                    headers: Default::default(),
                    invoke_key: tauri::test::INVOKE_KEY.into(),
                },
            )
        };

        // Denied before granting the window capability.
        assert!(toggle_max_request(&remote, &loopback).is_err());

        grant_remote_window_capability(app.handle(), "connection-caps-ssh-drag-max-test", granted_label).unwrap();

        // Allowed on the granted window for loopback URLs, and still denied elsewhere.
        assert!(toggle_max_request(&remote, &loopback).is_ok());
        assert!(toggle_max_request(&remote, &external).is_err());
        assert!(toggle_max_request(&other, &loopback).is_err());
    }
}

#[cfg(test)]
mod image_ipc_tests {
    use super::{encode_rgba_png_fast, percent_decode_utf8};

    #[test]
    fn percent_decode_utf8_handles_unicode_paths_and_rejects_malformed() {
        assert_eq!(
            percent_decode_utf8("/Users/me/%E6%96%87%E6%A1%A3/a%20b.md").unwrap(),
            "/Users/me/文档/a b.md"
        );
        assert_eq!(
            percent_decode_utf8("C%3A%5Cwork%5Cnote.md").unwrap(),
            r"C:\work\note.md"
        );
        assert!(percent_decode_utf8("bad%2").is_err());
        assert!(percent_decode_utf8("bad%ZZ").is_err());
    }

    #[test]
    fn encode_rgba_png_fast_produces_valid_png_with_expected_dimensions() {
        let rgba = [255u8, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255];
        let png = encode_rgba_png_fast(&rgba, 2, 2).expect("encoding should succeed");
        assert!(png.starts_with(b"\x89PNG\r\n\x1a\n"));
        let decoded = image::load_from_memory_with_format(&png, image::ImageFormat::Png)
            .expect("encoded PNG should decode");
        assert_eq!((decoded.width(), decoded.height()), (2, 2));
        assert_eq!(decoded.to_rgba8().as_raw().as_slice(), &rgba);
    }
}
