//! PTY manager for all running sessions, keyed by session ID.

use std::collections::{HashMap, HashSet};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use portable_pty::{native_pty_system, CommandBuilder, PtySize};

use super::monitor::{OutputScanner, ScanEvent};
use super::session::{
    KillInfo, KillReason, OutputCoalescer, OutputSink, OutputStream, PtyMaster, PtySession,
    Recorder, INPUT_QUEUE_CAP,
};
use super::{AgentState, StatusSignal};
use crate::agent::inject;
use crate::agent::server::HookEndpoint;
use crate::diagnostics::TrackedMutex;
use crate::host::AppCtx;
use crate::models::SessionKind;

/// Result of `pty_spawn`: the child PID and an optional automatic launch command. The backend generates
/// injected commands for typed agent sessions, and the frontend writes them to the PTY using `initCmd`
/// timing. Plain Terminal sessions return no launch command and use the user's custom `initCmd`.
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SpawnResult {
    pub pid: u32,
    pub launch: Option<String>,
    /// Subscriber ID registered by this call, used by WebSocket clients to detach their own output stream.
    pub sub_id: u64,
    /// Whether this call attached to a running session rather than starting one. Attached clients must skip
    /// the `initCmd` fallback, which would otherwise execute again in an already-running shell.
    pub attached: bool,
    /// Current PTY columns: requested on launch, or the session's current value on attach. This is the only
    /// reliable initial size for mirror mode because it is independent of event/replay ordering.
    pub cols: u16,
    /// Current PTY rows, with the same launch/attach semantics as `cols`.
    pub rows: u16,
    /// Current size owner: the caller on launch, or the existing owner on attach. Clients enter mirror mode
    /// when this does not match their source ID.
    pub owner: Option<String>,
    /// Monotonic total bytes ingested by the PTY stream at the moment this subscriber attached.
    pub stream_offset: u64,
    /// Bytes emitted in the initial attach/reattach replay chunk before live output resumed.
    pub replay_bytes: u64,
    /// Whether reattach replayed only missed bytes since `since_offset` rather than a full screen snapshot.
    pub incremental: bool,
}

/// Monitor-thread polling interval.
const POLL_INTERVAL: Duration = Duration::from_millis(200);
/// Window used to classify a poll cycle as active, slightly longer than the interval to avoid edge misses.
const ACTIVE_WINDOW: Duration = Duration::from_millis(260);
/// Consecutive active cycles required to enter the working state (about 600 ms).
///
/// This hysteresis threshold accepts the sustained spinner redraws produced while agents work, but rejects
/// isolated idle redraws such as cursor blinking or status-bar refreshes, preventing state oscillation.
const WORK_ENTER_TICKS: u32 = 3;
/// Consecutive inactive cycles required to leave the working state (about 800 ms of silence).
const IDLE_LEAVE_TICKS: u32 = 4;

/// Polling interval of the silence heal.
const HEAL_POLL: Duration = Duration::from_millis(500);
/// Silence required before a hook-driven session still displaying working is healed to waiting.
///
/// While a turn runs, the Claude and Codex TUIs repaint their elapsed-time line about once per second, so
/// six seconds of complete silence means no turn is running. The margin is wide enough that a slow model
/// response cannot be mistaken for an ended turn.
const QUIET_HEAL: Duration = Duration::from_secs(6);

/// Output replay limit. Roughly 512 KB covers several full TUI redraws and recent history for new subscribers.
pub(crate) const SCROLLBACK_CAP: usize = 512 * 1024;
/// Report waiting for the session map at least this long. `pty_write` takes that lock on the UI thread for
/// every keystroke, so a holder that runs long freezes the whole application rather than one session, and
/// 50 ms is roughly where the delay stops being invisible.
const SESSION_LOCK_REPORT_THRESHOLD: Duration = Duration::from_millis(50);
/// Report a master resize that takes at least this long. A resize is a handful of syscalls and should never
/// approach one frame, so anything at this scale is already visible to the user.
const RESIZE_REPORT_THRESHOLD: Duration = Duration::from_millis(50);

/// Per-session recording limit. At 50 MB, recording stops and marks the output as truncated. Only unusually
/// long, redraw-heavy agent sessions should reach this safety cap.
const RECORDING_CAP: u64 = 50 * 1024 * 1024;

/// Shared `app_settings` key for session recording. Recording is off unless the user explicitly stores `"1"`.
const RECORD_SESSIONS_KEY: &str = "vlx-record-sessions";

/// Desktop source ID. Browser clients use their WebSocket connection IDs; spawn and resize use it to track ownership.
pub const DESKTOP_SOURCE: &str = "desktop";

/// Poll interval and timeout while another client is spawning the same session. PTY creation normally takes
/// milliseconds; timeout returns an error so the frontend can retry.
const SPAWN_WAIT_POLL: Duration = Duration::from_millis(50);
const SPAWN_WAIT_TIMEOUT: Duration = Duration::from_secs(3);
const INITIAL_WRITE_TIMEOUT: Duration = Duration::from_secs(10);

/// An uncertain first delivery may be inspected, but neither the ledger nor a stale client may replay it.
fn initial_task_for_open(
    result: Result<Option<crate::agent::spawn_requests::PtyInitial>, String>,
    client_prompt: Option<String>,
) -> Result<(Option<crate::agent::spawn_requests::PtyInitial>, Option<String>), String> {
    match result {
        Ok(initial) => {
            let prompt = initial.as_ref().map(|task| task.prompt.clone()).or(client_prompt);
            Ok((initial, prompt))
        }
        Err(error) if error == "spawn_initial_delivery_uncertain" => Ok((None, None)),
        Err(error) => Err(error),
    }
}

/// Claim durably before touching the writer. Once write_all starts, every failure is uncertain.
fn write_initial_task(
    writer: &mut impl Write, command: &[u8],
    claim: impl FnOnce() -> Result<(), String>,
    finish: impl FnOnce(Result<(), String>) -> Result<(), String>,
) -> Result<(), String> {
    claim()?;
    let result = writer.write_all(command).and_then(|_| writer.flush())
        .map_err(|_| "spawn_initial_delivery_uncertain".to_string());
    finish(result.clone())?;
    result
}

/// Global subscriber ID used to detach one browser output stream without affecting others or killing the session.
static NEXT_SUB_ID: AtomicU64 = AtomicU64::new(1);

/// The session map, wrapped so that contention on it is reported. See `SESSION_LOCK_REPORT_THRESHOLD`.
pub type SessionMap = TrackedMutex<HashMap<String, PtySession>>;

fn new_session_map() -> SessionMap {
    TrackedMutex::new(HashMap::new(), "pty_lock", SESSION_LOCK_REPORT_THRESHOLD)
}

/// Global PTY manager injected as Tauri managed state.
///
/// `sessions` is shared with background readers so they can remove sessions at EOF and promptly release
/// master PTY handles, preventing descriptor leaks.
pub struct PtyManager {
    sessions: Arc<SessionMap>,
    /// Session state snapshots: session ID → signal kind → latest JSON payload.
    ///
    /// Status events are ephemeral broadcasts, so late attachments and hot reloads can miss earlier agent
    /// markers. `AppCtx::emit` caches the latest `pty://status/*` payload by kind and attach replays it in
    /// `SNAPSHOT_KINDS` order.
    status_cache: Arc<Mutex<HashMap<String, HashMap<String, serde_json::Value>>>>,
    /// Reservation set for sessions that passed the absence check but have not yet entered `sessions`.
    ///
    /// PTY creation separates the absence check from insertion, so concurrent clients could launch duplicate
    /// processes. The reservation winner launches; others wait and attach once insertion completes.
    /// `SpawnSlot` releases reservations on every return path.
    spawning: Mutex<HashSet<String>>,
}

/// RAII guard that releases a concurrent-spawn reservation on every exit path.
struct SpawnSlot<'a> {
    set: &'a Mutex<HashSet<String>>,
    id: String,
}

impl Drop for SpawnSlot<'_> {
    fn drop(&mut self) {
        self.set.lock().unwrap().remove(&self.id);
    }
}

/// Snapshot signal kinds in attach replay order. `agent` must precede `state` and `busy`, while `resized`
/// comes last. Transient `bell` events are not cached; prompt-based renaming now belongs to the backend hook service.
const SNAPSHOT_KINDS: [&str; 7] = [
    "agent",
    "hook_ready",
    "title",
    "tool",
    "state",
    "busy",
    "resized",
];

impl PtyManager {
    pub fn new() -> Self {
        Self {
            sessions: Arc::new(new_session_map()),
            status_cache: Arc::new(Mutex::new(HashMap::new())),
            spawning: Mutex::new(HashSet::new()),
        }
    }

    /// Caches the latest status signal for a session when `AppCtx::emit` sends it.
    pub fn cache_status(&self, sid: &str, payload: &serde_json::Value) {
        let Some(kind) = payload.get("kind").and_then(serde_json::Value::as_str) else {
            return;
        };
        if !SNAPSHOT_KINDS.contains(&kind) {
            return;
        }
        self.status_cache
            .lock()
            .unwrap()
            .entry(sid.to_string())
            .or_default()
            .insert(kind.to_string(), payload.clone());
    }

    /// Returns a session's cached status snapshot in replay order.
    pub fn status_snapshot(&self, sid: &str) -> Vec<serde_json::Value> {
        let cache = self.status_cache.lock().unwrap();
        let Some(kinds) = cache.get(sid) else {
            return Vec::new();
        };
        SNAPSHOT_KINDS
            .iter()
            .filter_map(|k| kinds.get(*k).cloned())
            .collect()
    }

    /// Returns the whole cached `state` payload for a session, or None when it has never emitted one.
    ///
    /// Read this **before** `cache_status` overwrites it when a decision depends on what changed —
    /// raising the unread marker only on a real transition, for one.
    pub fn cached_state_signal(&self, sid: &str) -> Option<serde_json::Value> {
        self.status_cache.lock().unwrap().get(sid)?.get("state").cloned()
    }

    /// Returns the agent state last emitted for a session, read from the status snapshot cache.
    ///
    /// The cache holds exactly what clients last received, so background helpers can decide whether a
    /// correction is needed without keeping their own copy of the state machine.
    pub fn cached_agent_state(&self, sid: &str) -> Option<String> {
        let cache = self.status_cache.lock().unwrap();
        Some(
            cache
                .get(sid)?
                .get("state")?
                .get("state")?
                .as_str()?
                .to_string(),
        )
    }

    /// Returns the client currently controlling this session's grid, or None when nobody does.
    ///
    /// Only the owner may resize, so the owner is the one client whose rendered screen matches the PTY's
    /// real dimensions. That makes it the only client whose reading of that screen is worth trusting.
    pub fn size_owner(&self, id: &str) -> Option<String> {
        self.sessions.lock().unwrap().get(id)?.size_owner.lock().unwrap().clone()
    }

    /// Returns whether the manager still owns a PTY session.
    ///
    /// Background helpers use this as their lifecycle condition and stop once tab closure or process exit
    /// removes the session.
    pub fn is_running(&self, sid: &str) -> bool {
        self.sessions.lock().unwrap().contains_key(sid)
    }

    /// Number of currently live PTY sessions owned by this manager.
    pub fn active_count(&self) -> usize {
        self.sessions.lock().unwrap().len()
    }

    pub fn launch_permission_mode(&self, sid: &str) -> Option<Option<String>> {
        self.sessions.lock().unwrap().get(sid).map(|session| session.launch_permission_mode.clone())
    }

    /// Starts or attaches to a PTY session and returns its PID and optional typed-session launch command.
    ///
    /// A background reader forwards raw PTY bytes through the binary `on_output` channel without encoding,
    /// then emits `pty://exit/{id}` at EOF.
    ///
    /// `kind` controls injection. Agent sessions receive in-memory environment values and an automatic
    /// launch command, relying on authoritative hook events. Terminal sessions retain heuristic monitoring.
    ///
    /// `source` identifies the caller. It becomes size owner for a new session; attaching never changes ownership.
    ///
    /// `attach_only` supports browser reconnection without launching. It errors if the session is absent,
    /// but still waits when another client is currently starting it.
    #[allow(clippy::too_many_arguments)]
    pub fn spawn(
        &self,
        app: AppCtx,
        id: String,
        kind: SessionKind,
        shell: Option<String>,
        cwd: Option<String>,
        // UI brightness sets `COLORFGBG` for TUIs that do not query OSC 11. `None` leaves detection unchanged.
        dark: Option<bool>,
        cols: u16,
        rows: u16,
        hook: HookEndpoint,
        resume_id: Option<String>,
        fork: bool,
        init_prompt: Option<String>,
        // Custom agent launch arguments, read from session configuration and appended verbatim.
        extra_args: Option<String>,
        // Permission mode. OpenCode uses `OPENCODE_CONFIG_CONTENT`; other agents already merge their CLI flag upstream.
        permission_mode: Option<String>,
        // Resolved `light`/`dark` theme for Claude settings, bypassing unreliable OSC 11 replies through ConPTY.
        theme: Option<String>,
        source: &str,
        attach_only: bool,
        first_sink: OutputSink,
    ) -> Result<SpawnResult, String> {
        self.spawn_with_offset(
            app,
            id,
            kind,
            shell,
            cwd,
            dark,
            cols,
            rows,
            hook,
            resume_id,
            fork,
            init_prompt,
            extra_args,
            permission_mode,
            theme,
            source,
            attach_only,
            None,
            first_sink,
        )
    }

    #[allow(clippy::too_many_arguments)]
    pub fn spawn_with_offset(
        &self,
        app: AppCtx,
        id: String,
        kind: SessionKind,
        shell: Option<String>,
        cwd: Option<String>,
        dark: Option<bool>,
        cols: u16,
        rows: u16,
        hook: HookEndpoint,
        resume_id: Option<String>,
        fork: bool,
        init_prompt: Option<String>,
        extra_args: Option<String>,
        permission_mode: Option<String>,
        theme: Option<String>,
        source: &str,
        attach_only: bool,
        since_offset: Option<u64>,
        first_sink: OutputSink,
    ) -> Result<SpawnResult, String> {
        if !kind.has_terminal_interface() {
            return Err(format!("{} has no terminal interface. Open this conversation in the conversation view.",
                crate::agent::launch_options::label(kind)));
        }
        // A delayed terminal launch must not cross a completed Chat handoff.
        let transition_app=app.clone();
        let _transition=kind.supports_chat().then(||transition_app.chat().engine_guard(&id));
        if kind.supports_chat() {
            let session=crate::db::repo::get_session(&app.db().conn.lock().unwrap(),&id)?
                .ok_or("Session not found")?;
            if session.engine!="tui" || session.archived_at.is_some() {
                return Err("Open this conversation in the terminal view before starting its agent.".into());
            }
        }
        let mut diagnostic = crate::diagnostics::Span::new("pty_spawn", serde_json::json!({"sessionId":id,"cols":cols,"rows":rows}));
        diagnostic.step("slot");
        // Spawn-or-attach: attach subscribers to an existing session, replay its screen, and return no launch
        // command so a second client cannot restart the agent.
        //
        // Serialize concurrent launches with a reservation. The winner creates the PTY; other clients poll
        // until they can attach. A timeout indicates that the competing launch failed and lets the frontend retry.
        let mut first_sink = Some(first_sink);
        let wait_start = Instant::now();
        let _spawn_slot = loop {
            if !self.spawning.lock().unwrap().contains(&id) {
                let map = self.sessions.lock().unwrap();
                if let Some(session) = map.get(&id) {
                    let pid = session.pid;
                    let (sub_id, attach_meta) =
                        attach_sink_since(session, since_offset, first_sink.take().unwrap());
                    // Return current dimensions and ownership before replay so mirrored full-screen TUIs use the right width.
                    let (cur_cols, cur_rows) = *session.size.lock().unwrap();
                    let owner = session.size_owner.lock().unwrap().clone();
                    drop(map);
                    // Nudge the row count to trigger SIGWINCH and force a complete redraw only on full snapshot
                    // attaches. Incremental reconnects keep the client's existing terminal buffer intact and
                    // avoid forcing full-screen TUIs to emit tens of KiB of redraw escape sequences over VPN.
                    if !attach_meta.incremental {
                        nudge_winch(&self.sessions, &id);
                    }
                    // Replay the status snapshot for late clients. Existing clients receive identical idempotent
                    // values. Mark cached state as silent because replay is not a new transition and must not notify.
                    let event = StatusSignal::event_name(&id);
                    for mut payload in self.status_snapshot(&id) {
                        if payload.get("kind").and_then(serde_json::Value::as_str) == Some("state")
                        {
                            if let Some(obj) = payload.as_object_mut() {
                                obj.insert("silent".to_string(), serde_json::Value::Bool(true));
                            }
                        }
                        app.emit(&event, payload);
                    }
                    diagnostic.step("attach");
                    diagnostic.success();
                    return Ok(SpawnResult {
                        pid,
                        launch: None,
                        sub_id,
                        attached: true,
                        cols: cur_cols,
                        rows: cur_rows,
                        owner,
                        stream_offset: attach_meta.stream_offset,
                        replay_bytes: attach_meta.replay_bytes,
                        incremental: attach_meta.incremental,
                    });
                }
            }
            {
                let mut spawning = self.spawning.lock().unwrap();
                if attach_only {
                    // Attach-only mode never reserves or launches. Error if absent, unless another client is starting it.
                    if !spawning.contains(&id) {
                        return Err(format!("Session {id} is not running"));
                    }
                } else if spawning.insert(id.clone()) {
                    break SpawnSlot {
                        set: &self.spawning,
                        id: id.clone(),
                    };
                }
            }
            if wait_start.elapsed() >= SPAWN_WAIT_TIMEOUT {
                return Err(format!(
                    "Session {id} is being started by another client; please retry shortly"
                ));
            }
            std::thread::sleep(SPAWN_WAIT_POLL);
        };
        let first_sink = first_sink.take().expect("the sink has not been consumed since the slot was reserved");
        // A confirmed ordinary spawn owns its launch settings. Screen dimensions and source remain local.
        let (kind, shell, cwd, resume_id, fork, extra_args, permission_mode, init_prompt) =
            if let Some(session) = crate::agent::spawn_requests::pty_session(&app, &id)? {
                let conn = app.db().conn.lock().unwrap();
                let permission = crate::agent::permission_catalog::effective(&conn, session.kind, session.permission_mode.as_deref())?;
                let args = inject::merge_permission_flag(session.kind, permission.as_deref(), session.agent_args.as_deref());
                let pending = crate::db::repo::get_fork_pending(&conn, &id)?;
                (session.kind, session.shell, session.cwd, session.agent_session_id, pending, args, permission, None)
            } else { (kind, shell, cwd, resume_id, fork, extra_args, permission_mode, init_prompt) };
        // Only the actual spawn owner may recover the durable first task. Clients cannot replace it.
        let (initial_task, init_prompt) = initial_task_for_open(
            crate::agent::spawn_requests::pty_initial(&app, &id), init_prompt,
        )?;

        // Validate only a real launch, under its reservation. Reattaching to a live PTY
        // must remain possible even when its persisted history is temporarily unavailable.
        let resume_id = if kind == SessionKind::Codex {
            crate::agent::resume::checked_resume_id(kind, resume_id)?
        } else {
            resume_id
        };

        // Virtual `<scheme>://<target>` shells delegate to an enabled plugin declaring that PTY scheme.
        if let Some((scheme, target)) = shell.as_deref().and_then(|s| s.split_once("://")) {
            if let Some((plugin_id, proc_ref)) = app.plugins().find_pty_provider(scheme)? {
                return self.spawn_plugin_session(
                    app,
                    id,
                    &plugin_id,
                    proc_ref,
                    scheme,
                    target,
                    cols,
                    rows,
                    permission_mode,
                    source,
                    first_sink,
                    &mut diagnostic,
                );
            }
        }

        diagnostic.step("openpty");
        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| format!("Failed to open PTY: {e}"))?;

        diagnostic.step("shell");
        // Default-shell resolution needs the data directory to locate bundled Git Bash on Windows.
        let data_dir_for_shell = app.data_dir().ok();
        let (shell, fell_back) = resolve_shell(kind, shell, data_dir_for_shell.as_deref());
        if fell_back {
            crate::diagnostics::record("WARN","pty_shell_fallback",serde_json::json!({"sessionId":id,"step":"fallback"}));
        }
        // WSL is persisted as `wsl://<distribution>`, not an executable path. Convert it to
        // `wsl.exe --distribution <name>` and let WSL start the distribution's default interactive shell.
        let wsl_distro = wsl_distro_from_shell(&shell);
        let shell_family = if wsl_distro.is_some() {
            "wsl"
        } else {
            match inject::shell_kind(&shell) {
                inject::ShellKind::Posix => "posix",
                inject::ShellKind::PowerShell => "powershell",
                inject::ShellKind::Pwsh => "pwsh",
                inject::ShellKind::Cmd => "cmd",
                inject::ShellKind::Fish => "fish",
            }
        };
        crate::diagnostics::record("INFO","pty_shell",serde_json::json!({"sessionId":id,"shell":shell_family}));
        if wsl_distro.is_some() && !cfg!(windows) {
            return Err("WSL shells are only available on Windows".to_string());
        }
        if wsl_distro.is_some() && kind != SessionKind::Terminal {
            return Err(
                "WSL shells are supported for terminal sessions only; agent sessions use the Windows host shell"
                    .to_string(),
            );
        }
        let mut cmd = if let Some(distro) = wsl_distro {
            let mut command = CommandBuilder::new("wsl.exe");
            command.arg("--distribution");
            command.arg(distro);
            command
        } else {
            CommandBuilder::new(&shell)
        };
        // Unix shells start as login shells so profiles and `path_helper` populate `PATH`, matching common
        // terminals. The argument is appended after the completion integration is installed below, because
        // Bash loads that integration from an `--rcfile` a login shell would ignore.
        // Add Windows launch arguments by shell family.
        #[cfg(windows)]
        {
            // WSL starts the distribution shell itself; never append a shell `-l` option to `wsl.exe`.
            if wsl_distro.is_none() {
                match inject::shell_kind(&shell) {
                    // Start Git Bash as a login shell so `/etc/profile` configures utilities and UTF-8 locale.
                    inject::ShellKind::Posix => {
                        cmd.arg("-l");
                        // That profile also keys PATH on MSYSTEM, which `git-bash.exe` normally sets and a
                        // direct `usr/bin/bash.exe` launch does not. Without it `/etc/msystem` falls back to
                        // MSYS, whose branch never prepends `<mingw64|clangarm64>/bin` — exactly where a full
                        // tree keeps git.exe and curl.exe — so `git` reported command-not-found even on the
                        // full build. Derive the value from the tree owning this bash; minimal trees keep
                        // every tool in `usr/bin` and stay on the MSYS default.
                        if let Some(msystem) =
                            crate::agent::gitbash::msystem_for_bash(std::path::Path::new(&shell))
                        {
                            cmd.env("MSYSTEM", msystem);
                        }
                    }
                    // Agent sessions start PowerShell with a process-local execution-policy bypass so npm `.ps1`
                    // shims and interactive profiles can load. Plain terminals preserve the native policy.
                    // Group Policy can still override the command-line setting.
                    inject::ShellKind::PowerShell | inject::ShellKind::Pwsh
                        if kind != SessionKind::Terminal =>
                    {
                        cmd.arg("-ExecutionPolicy");
                        cmd.arg("Bypass");
                    }
                    // cmd.exe, fish, and user-selected plain PowerShell terminals need no extra arguments.
                    _ => {}
                }
            }
        }
        // Normalize the working directory: unset or stale means home, as in the chat view (`host::spawn_dir`).
        // Codex rollout capture also uses the result for cwd matching.
        let spawn_cwd = crate::host::spawn_dir(cwd.as_deref());
        if cwd.as_deref().is_some_and(|d| !d.trim().is_empty()) && spawn_cwd != cwd {
            crate::diagnostics::record("WARN","pty_cwd_fallback",serde_json::json!({"sessionId":id,"step":"fallback"}));
        }
        if let Some(dir) = &spawn_cwd {
            cmd.cwd(dir);
        }
        // Load configuration in the actual session directory, before applying terminal/session variables.
        let (mut agent_binaries, environment) = crate::agent::executable::terminal_environment(
            &app, &shell, spawn_cwd.as_deref().map(std::path::Path::new), kind != SessionKind::Terminal,
        );
        if let Some(environment) = environment { environment.apply_pty(&mut cmd); }
        // A PTY inherits this process's environment, which on Linux still carries the AppImage launcher's
        // rewrite of `PYTHONHOME`, `LD_LIBRARY_PATH`, `PATH`, and friends. Undo it before anything else so
        // the user's shell sees the system environment and later overrides here still win. No-op elsewhere.
        crate::appimage::scrub_pty(&mut cmd);
        // Drop inherited color suppressors before advertising color, so an instance launched from an IDE
        // or an agent harness does not hand every session a monochrome TUI.
        scrub_color_suppressors(&mut cmd);
        // Drop the markers an agent harness leaves in its environment, so a session we launch is a session of
        // its own rather than a continuation of whatever launched VelaTerm.
        scrub_agent_harness_markers(&mut cmd);
        // Advertise a color-capable terminal.
        cmd.env("TERM", "xterm-256color");
        // Explicitly advertise true color so applications do not conservatively fall back to 256 colors.
        cmd.env("COLORTERM", "truecolor");
        // Route notifications through `TERM_PROGRAM`. Managed agent sessions identify as `vlx-term`, which
        // agents treat as unknown, suppressing OSC notifications in favor of authoritative hooks/plugins.
        // Plain terminals identify as `ghostty`, enabling OSC 9 for agents launched manually, including over SSH.
        // Ghostty is recognized while emitting fewer private sequences than iTerm2, reducing xterm.js interference.
        // Browser sessions should not spawn PTYs; their non-agent classification is defensive.
        let is_agent_session = matches!(
            kind,
            SessionKind::Claude
                | SessionKind::Codex
                | SessionKind::Opencode
                | SessionKind::Copilot
                | SessionKind::Cursor
                | SessionKind::Antigravity
                | SessionKind::Cline
                | SessionKind::Pi
                | SessionKind::Omp
                | SessionKind::Crush
                | SessionKind::Kimi
                | SessionKind::Kiro
                | SessionKind::Grok
                | SessionKind::Zoo
                | SessionKind::Droid
                | SessionKind::Amp
        );
        if is_agent_session {
            cmd.env("TERM_PROGRAM", "vlx-term");
            cmd.env("TERM_PROGRAM_VERSION", env!("CARGO_PKG_VERSION"));
        } else {
            cmd.env("TERM_PROGRAM", "ghostty");
            cmd.env("TERM_PROGRAM_VERSION", "1.2.0");
        }
        // `COLORFGBG` communicates foreground/background brightness to programs that do not query OSC 11.
        // Background 0 is dark and 15 is light; leave it unset when unknown.
        match dark {
            Some(true) => {
                cmd.env("COLORFGBG", "15;0");
            }
            Some(false) => {
                cmd.env("COLORFGBG", "0;15");
            }
            None => {}
        }
        // Configure UTF-8 locale by platform. Locale-dependent shells and tools corrupt multibyte text when
        // encoding falls back to C/ASCII. Values must be recognized by the platform, and an invalid `LC_CTYPE`
        // overrides a valid `LANG`; bare `UTF-8` works on macOS/BSD but not glibc or Git for Windows.
        #[cfg(target_os = "macos")]
        {
            // Finder/Spotlight launches may provide an empty or C locale. Match Terminal.app with UTF-8 defaults.
            let lang = std::env::var("LANG").unwrap_or_default();
            if !lang.to_ascii_uppercase().contains("UTF-8")
                && !lang.to_ascii_uppercase().contains("UTF8")
            {
                cmd.env("LANG", "en_US.UTF-8");
            }
            cmd.env("LC_CTYPE", "UTF-8");
        }
        // Windows intentionally receives no locale override. Git Bash's login profile derives a valid locale,
        // while cmd.exe and PowerShell tools already use UTF-8 when locale variables are absent. Invalid MSYS
        // overrides would force the C locale and prevent the profile from repairing it.
        #[cfg(target_os = "linux")]
        {
            // GUI launches on Linux may also receive C locale. Use glibc's built-in `C.UTF-8` only when no
            // locale variable advertises UTF-8, and do not override the user's `LC_CTYPE`.
            let has_utf8 = ["LC_ALL", "LC_CTYPE", "LANG"].iter().any(|k| {
                std::env::var(k)
                    .map(|v| {
                        let u = v.to_ascii_uppercase();
                        u.contains("UTF-8") || u.contains("UTF8")
                    })
                    .unwrap_or(false)
            });
            if !has_utf8 {
                cmd.env("LANG", "C.UTF-8");
            }
        }

        // Inject variables used by `vspawn` to create a child under the current session through the local
        // `/spawn` endpoint. All sessions receive them, including terminals where users launch agents manually.
        cmd.env("VLX_SESSION_ID", &id);
        cmd.env("VLX_TOKEN", &hook.token);
        // Some harnesses drop inherited names that look like credentials, `VLX_TOKEN` included, from the
        // shell their tools run in. Mirror the token under `VLX_AUTH` so `vspawn` and the other commands
        // still reach this instance; see agent/session_env.rs.
        cmd.env("VLX_AUTH", &hook.token);
        cmd.env("VLX_SPAWN_URL", format!("http://127.0.0.1:{}", hook.port));
        // Clear any inherited chat-engine marker so a PTY session launched from a chat shell keeps reporting hooks.
        cmd.env_remove(crate::agent::hook_bridge::CHAT_ENGINE_ENV);
        // A spawned session also learns who spawned it, so an agent can reach its parent with
        // `vrefer`/`vtell` without guessing. Absent for top-level sessions. `vself` resolves the full
        // chain from the id; this env var is the cheap, always-present shortcut to the immediate parent.
        if let Ok(conn) = app.db().conn.lock() {
            if let Ok(Some(parent)) =
                crate::db::repo::get_session(&conn, &id).map(|s| s.and_then(|s| s.parent_session_id))
            {
                cmd.env("VLX_PARENT_SESSION_ID", parent);
            }
        }

        // The executable path is shared by Codex notify configuration and built-in command shims.
        let exe_path = std::env::current_exe()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        // Prepend `<data_dir>/bin` so bundled `vspawn`, `vopen`, and related commands work without installation.
        // Cross-platform shims call hidden executable subcommands through `VLX_EXE`. Their `v`-prefixed names
        // avoid system-command collisions, so no shell startup wrapper is needed.
        if let Ok(data_dir) = app.data_dir() {
            let bin = crate::agent::spawn_cli::bin_dir(&data_dir);
            // Read the scrubbed `PATH`; the raw one still leads with the AppImage's bundle directories.
            let existing = cmd.get_env("PATH").map(|path| path.to_string_lossy().into_owned())
                .or_else(|| crate::appimage::clean_var("PATH")).unwrap_or_default();
            // Use the platform-specific `PATH` separator.
            let sep = if cfg!(windows) { ';' } else { ':' };
            cmd.env("PATH", format!("{}{sep}{existing}", bin.display()));
            cmd.env("VLX_BIN_DIR", bin.as_os_str());
        }
        // Hooks and shims call this absolute path. Keep it outside data-directory handling so Codex lifecycle
        // hooks remain available even if the data directory cannot be resolved.
        cmd.env("VLX_EXE", &exe_path);

        // On Windows, point Claude Code at VelaTerm's bundled/full Git Bash (or system Git Bash) when the
        // user has not configured CLAUDE_CODE_GIT_BASH_PATH, so clean Windows installs work out of the box.
        #[cfg(windows)]
        if wsl_distro.is_none() {
            let env_key = crate::agent::gitbash::CLAUDE_GIT_BASH_ENV;
            let already_set = cmd.get_env(env_key).is_some_and(|v| !v.is_empty())
                || std::env::vars_os().any(|(k, v)| k.eq_ignore_ascii_case(env_key) && !v.is_empty());
            if !already_set {
                if let Some(bash) = crate::agent::gitbash::claude_git_bash(app.data_dir().ok().as_deref()) {
                    cmd.env(env_key, bash.as_os_str());
                }
            }
        }

        // Build in-memory injection and the launch command for typed sessions. Read the configured executable
        // path at spawn time so settings changes apply to the next launch. A generated wrapper whose payload is
        // gone resolves to `Broken`: the launch then reports the agent as missing instead of letting the shell
        // find the same dead wrapper by name.
        let (bin_path, bin_broken) =
            match crate::agent::executable::resolve_launch_binary(&app, &id, kind)? {
                crate::agent::executable::LaunchBinary::Path(path) => {
                    crate::agent::managed::notify_managed_use(&app, kind, &path);
                    if kind == SessionKind::Claude && crate::agent::managed::is_managed_binary(&app, &path) {
                        cmd.env("DISABLE_AUTOUPDATER", "1");
                    }
                    (Some(path), false)
                }
                crate::agent::executable::LaunchBinary::Broken => (None, true),
                crate::agent::executable::LaunchBinary::Unresolved => (None, false),
            };
        // Refresh all supported installations at spawn time. Configured defaults and presets share the same
        // validation, and shared npm-prefix probes serve all npm agents. Never cache a pre-install absence.
        if let Some(path) = &bin_path { agent_binaries.insert(0, path.clone()); }
        let agent_bin_dirs = crate::agent::executable::binary_dirs(&agent_binaries);
        crate::agent::executable::prepare_pty(&mut cmd, &agent_bin_dirs);
        // Lazily install the state-bridge extension of whichever agent loads one through `-e`: Pi's under
        // `<data_dir>/pi/`, OMP's under `<data_dir>/omp/`. The static extension reads the session's injected
        // `VLX_*` values and reports without persisting the port or token. If installation fails, log it and let
        // the agent launch without authoritative state, matching OpenCode's screen-detection fallback.
        // Droid's terminal has no model flag: a model chosen for a new conversation reaches it through the
        // per-launch settings file instead. A resumed or forked conversation keeps the model it already has.
        let droid_model: Option<String> = (kind == SessionKind::Droid && resume_id.is_none())
            .then(|| {
                let session = crate::agent::session_settings::session(&app, &id).ok()?;
                crate::agent::session_settings::resolve(&app, &session).ok()?.model
            })
            .flatten();
        let agent_ext_path: Option<String> = match kind {
            SessionKind::Pi | SessionKind::Omp => {
                let (label, install): (&str, fn(&std::path::Path) -> std::io::Result<std::path::PathBuf>) =
                    if kind == SessionKind::Pi {
                        ("pi", crate::agent::pi::install)
                    } else {
                        ("omp", crate::agent::omp::install)
                    };
                match app.data_dir() {
                    Ok(data_dir) => match install(&data_dir) {
                        Ok(p) => Some(p.to_string_lossy().to_string()),
                        Err(e) => {
                            crate::diagnostic_warn!("failed to install {label} extension ({label} status reporting unavailable): {e}");
                            None
                        }
                    },
                    Err(_) => None,
                }
            }
            // Droid takes its hooks from a settings file for this launch only (`--settings`), written under VelaTerm's
            // own data directory. A failed install lets Droid launch with the activity fallback.
            SessionKind::Droid => match app.data_dir() {
                Ok(data_dir) => match crate::agent::droid::install(&data_dir, std::path::Path::new(&exe_path), droid_model.as_deref()) {
                    Ok(p) => Some(p.to_string_lossy().to_string()),
                    Err(e) => {
                        crate::diagnostic_warn!("failed to install droid hook settings (droid status reporting unavailable): {e}");
                        None
                    }
                },
                Err(_) => None,
            },
            _ => None,
        };
        // Refresh the Kiro shadow agent before building the launch command. It re-clones the user's default
        // agent every time so their settings stay current, and a failure simply omits `--agent`.
        let kiro_agent: Option<String> = if kind == SessionKind::Kiro {
            let started = std::time::Instant::now();
            crate::agent::kiro::audit_install("started", 0);
            match crate::agent::kiro::install(std::path::Path::new(&exe_path)) {
                Ok(name) => {
                    crate::agent::kiro::audit_install("success", started.elapsed().as_millis());
                    Some(name)
                }
                Err(e) => {
                    crate::agent::kiro::audit_install("failed", started.elapsed().as_millis());
                    crate::diagnostic_warn!(
                        "failed to install kiro shadow agent (kiro status reporting unavailable): {e}"
                    );
                    None
                }
            }
        } else {
            None
        };
        // Lifecycle hooks need a Codex that accepts the trust flag and a hooks table this platform can pass
        // intact; otherwise the session keeps notify plus the rollout scan.
        let codex_hooks_supported = kind != SessionKind::Codex
            || (codex_lifecycle_hooks_supported(bin_path.as_deref())
                && crate::agent::inject::build_codex_hooks(&exe_path).is_some());
        let opencode_v2 = kind == SessionKind::Opencode && crate::agent::opencode::is_v2(bin_path.as_deref().unwrap_or("opencode"));
        let opencode_new_terminal = opencode_v2 && resume_id.is_none();
        let mut resume_id = resume_id;
        if opencode_v2 {
            let session=crate::agent::session_settings::session(&app,&id)?;
            let choice=crate::agent::session_settings::resolve(&app,&session)?;
            resume_id=Some(crate::agent::opencode::prepare_v2_terminal(&app,&id,bin_path.as_deref().unwrap_or("opencode"),
                spawn_cwd.as_deref(),resume_id.as_deref(),&choice)?);
        }
        let should_capture_agent_id = resume_id.is_none() || fork;
        let mut terminal_thinking_off = false;
        let extra_args = if matches!(kind, SessionKind::Claude | SessionKind::Codex | SessionKind::Opencode | SessionKind::Antigravity) {
            let stored = {
                let conn = app.db().conn.lock().unwrap();
                crate::agent::session_settings::stored(&conn, &id)?
            };
            if let Some((selection, _)) = stored {
                terminal_thinking_off = kind == SessionKind::Claude && selection.effort.as_deref() == Some("off");
                let (args, values) = crate::agent::session_settings::terminal_args(
                    kind, inject::shell_kind(&shell), extra_args.as_deref(), &selection,
                );
                for (key, value) in values { cmd.env(key, value); }
                Some(if opencode_v2 {crate::agent::session_settings::without_selection_args(kind,Some(&args))}else{args})
            } else { extra_args }
        } else { extra_args };
        // The `--model` marker the dialog stored is Droid-only bookkeeping: its terminal would reject the flag.
        let extra_args = if kind == SessionKind::Droid {
            Some(crate::agent::session_settings::without_selection_args(kind, extra_args.as_deref())).filter(|a| !a.trim().is_empty())
        } else { extra_args };
        let extra_args = if opencode_v2 {
            let mut args=crate::agent::session_settings::without_selection_args(kind,extra_args.as_deref());
            args.push_str(" --standalone");
            if matches!(permission_mode.as_deref(),Some("skip"|"bypassPermissions")){args.push_str(" --auto");}
            if opencode_new_terminal {
                if let Some(prompt)=init_prompt.as_deref().filter(|p|!p.trim().is_empty()) {
                    cmd.env(inject::INIT_PROMPT_ENV,prompt);
                    args.push_str(&format!(" --prompt {}",inject::value_ref(inject::shell_kind(&shell),inject::INIT_PROMPT_ENV)));
                }
            }
            Some(args.trim().to_string())
        } else {extra_args};
        // Only the Windows theme-injection branch mutates this value.
        #[cfg_attr(not(windows), allow(unused_mut))]
        let mut agent_spawn = inject::prepare_with_args_capabilities(
            kind,
            &shell,
            &exe_path,
            &hook,
            &id,
            resume_id.as_deref(),
            fork,
            init_prompt.as_deref(),
            extra_args.as_deref(),
            bin_path.as_deref(),
            agent_ext_path.as_deref(),
            kiro_agent.as_deref(),
            codex_hooks_supported,
            bin_broken,
        );
        // Windows only: set Claude's theme explicitly in `--settings`. ConPTY answers OSC 11 with its own
        // always-dark background, making automatic detection incorrect. Unix PTYs handle OSC 11 and live
        // theme changes correctly, so they retain automatic behavior. `CLAUDE_SETTINGS_ENV` carries the setting.
        #[cfg(windows)]
        if let Some(theme) = theme.as_deref() {
            if kind == SessionKind::Claude {
                for (k, v) in agent_spawn.env.iter_mut() {
                    if k == inject::CLAUDE_SETTINGS_ENV {
                        if let Ok(mut j) = serde_json::from_str::<serde_json::Value>(v) {
                            j["theme"] = serde_json::Value::String(theme.to_string());
                            *v = j.to_string();
                        }
                    }
                }
            }
        }
        // Non-Windows platforms preserve automatic live theme switching.
        #[cfg(not(windows))]
        let _ = &theme;
        if terminal_thinking_off {
            for (key, value) in &mut agent_spawn.env {
                if key == inject::CLAUDE_SETTINGS_ENV {
                    let mut settings: serde_json::Value = serde_json::from_str(value)
                        .map_err(|e| format!("Failed to prepare Claude thinking settings: {e}"))?;
                    settings["alwaysThinkingEnabled"] = serde_json::json!(false);
                    *value = settings.to_string();
                }
            }
        }
        for (k, v) in &agent_spawn.env {
            cmd.env(k, v);
        }
        // Apply per-kind and per-session user environment variables after agent injection so gateway
        // overrides (e.g. ANTHROPIC_BASE_URL, OPENAI_BASE_URL) take effect while protected keys stay safe.
        let user_env = crate::agent::env_vars::resolve_for_session(&app, &id, kind);
        crate::agent::env_vars::apply_to_pty_command(&mut cmd, &user_env);

        // OpenCode receives inline configuration pointing to the installed state-bridge plugin. It reads
        // injected `VLX_*` values and reports session, idle, and permission events. Installation failure
        // leaves OpenCode functional with screen detection as a fallback.
        if kind == SessionKind::Opencode && !opencode_v2 {
            if let Ok(data_dir) = app.data_dir() {
                let plugin = crate::agent::opencode::plugin_path(&data_dir);
                if plugin.exists() {
                    cmd.env(
                        inject::OPENCODE_CONFIG_ENV,
                        inject::build_opencode_config_content(
                            &plugin.to_string_lossy(),
                            permission_mode.as_deref(),
                        ),
                    );
                }
            }
        }

        // Lazily install Copilot's static state-bridge hooks under `~/.copilot/hooks/vlx-term.json`.
        // Installation is idempotent and dynamic values remain in `VLX_*`; failures only disable authoritative state.
        if kind == SessionKind::Copilot {
            if let Err(e) = crate::agent::copilot::install(std::path::Path::new(&exe_path)) {
                crate::diagnostic_warn!(
                    "failed to install copilot hooks (copilot status reporting unavailable): {e}"
                );
            }
        }

        // Lazily install Cursor's static hook script and merge it into `~/.cursor/hooks.json`, preserving
        // user entries and refusing malformed structures. Dynamic values stay in `VLX_*`; failures only
        // disable authoritative state reporting.
        if kind == SessionKind::Cursor {
            if let Err(e) = crate::agent::cursor::install(std::path::Path::new(&exe_path)) {
                crate::diagnostic_warn!(
                    "failed to install cursor hooks (cursor status reporting unavailable): {e}"
                );
            }
        }

        // Install Cline's hook scripts under `<data_dir>/cline/hooks/` and expose them only to this process
        // through `CLINE_HOOKS_DIR`. Scripts read dynamic `VLX_*` values; failures fall back to screen detection.
        if kind == SessionKind::Cline {
            match app.data_dir() {
                Ok(data_dir) => match crate::agent::cline::install(&data_dir) {
                    Ok(hooks_dir) => {
                        cmd.env("CLINE_HOOKS_DIR", &hooks_dir);
                    }
                    Err(e) => {
                        crate::diagnostic_warn!("failed to install cline hooks (cline status reporting unavailable): {e}");
                    }
                },
                Err(e) => {
                    crate::diagnostic_warn!("failed to resolve data dir for cline hooks (cline status reporting unavailable): {e}");
                }
            }
        }

        // Install Antigravity's Unix script or Windows native bridge and merge the dedicated
        // `vlx-term-status` group into global hooks, preserving all user groups. Failures retain normal launch.
        if kind == SessionKind::Antigravity {
            if let Err(e) = crate::agent::antigravity::install(std::path::Path::new(&exe_path)) {
                crate::diagnostic_warn!("failed to install antigravity hooks (antigravity status reporting unavailable): {e}");
            }
        }

        // Build an idempotent Crush shadow configuration under `<data_dir>/crush/` by cloning user settings
        // and adding the `PreToolUse` bridge. `CRUSH_GLOBAL_CONFIG` applies it only to this session without
        // touching user configuration or data. Failures retain Crush's own configuration and screen fallback.
        if kind == SessionKind::Crush {
            match app.data_dir() {
                Ok(data_dir) => match crate::agent::crush::install(&data_dir, std::path::Path::new(&exe_path)) {
                    Ok(config_dir) => {
                        cmd.env("CRUSH_GLOBAL_CONFIG", &config_dir);
                    }
                    Err(e) => {
                        crate::diagnostic_warn!("failed to install crush shadow config (crush status reporting unavailable): {e}");
                    }
                },
                Err(e) => {
                    crate::diagnostic_warn!("failed to resolve data dir for crush shadow config (crush status reporting unavailable): {e}");
                }
            }
        }

        // Lazily install Kimi Code lifecycle hooks. Static configuration contains no credentials and reports
        // only when the managed process inherits `VLX_*`; installation failure does not block Kimi.
        if kind == SessionKind::Kimi {
            let started = std::time::Instant::now();
            crate::agent::kimi::audit_install("started", 0);
            if crate::agent::kimi::install(std::path::Path::new(&exe_path)).is_err() {
                crate::agent::kimi::audit_install("failed", started.elapsed().as_millis());
            } else {
                crate::agent::kimi::audit_install("success", started.elapsed().as_millis());
            }
        }

        // Grok loads hooks only from fixed user-level files. Install one namespaced JSON file that invokes
        // VelaTerm's hidden bridge; it reads dynamic VLX_* values and no-ops outside managed sessions.
        // PTY activity remains enabled below as a pre-hook/failure fallback and is ignored after an authoritative event.
        if kind == SessionKind::Grok {
            let started = std::time::Instant::now();
            crate::agent::grok::audit_install("started", 0);
            if crate::agent::grok::install(std::path::Path::new(&exe_path)).is_err() {
                crate::agent::grok::audit_install("failed", started.elapsed().as_millis());
            } else {
                crate::agent::grok::audit_install("success", started.elapsed().as_millis());
            }
        }

        // Windows never loads the integration below, so both bindings stay at their initial values there.
        #[cfg_attr(windows, allow(unused_mut))]
        let mut launch = agent_spawn.launch.clone();
        #[cfg_attr(windows, allow(unused_mut))]
        let mut completion_state = super::completion::State::default();
        // Set once the Bash integration is installed, replacing `-l` with `--rcfile` for that session.
        #[cfg(not(windows))]
        let mut bash_rcfile: Option<std::path::PathBuf> = None;
        // Native completion stays off on Windows whatever the stored setting says: no Bash-family shell offers a
        // startup-file hook, so the integration could only be loaded by typing a command into the terminal, and
        // every request forks MSYS helper processes there, which stalls typing. `completion::AVAILABLE` mirrors
        // this gate for the settings UI, and `install_wsl` remains for a later re-enable.
        #[cfg(not(windows))]
        if kind == SessionKind::Terminal {
            // Shells read the mode at each prompt; refresh it here in case the data directory was reset.
            let _ = super::completion::write_mode(&app.data_dir()?, &completion_mode(&app));
            if let Some((state, command)) = super::completion::install(&app.data_dir()?, &shell)? {
                let stem = std::path::Path::new(&shell)
                    .file_stem()
                    .map(|name| name.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                match stem.as_str() {
                    // Both shells load the integration from a startup file, leaving nothing on screen. Every
                    // other shell has no such hook and receives the bootstrap command as terminal input.
                    "zsh" => super::completion::configure_zsh_startup(&state, &mut cmd, &agent_binaries)?,
                    "bash" => bash_rcfile = Some(super::completion::configure_bash_startup(&state, &agent_binaries)?),
                    _ => launch = Some(command),
                }
                completion_state = state;
            }
        }
        // Long options must precede short ones, so this is the shell's first argument either way.
        #[cfg(unix)]
        match bash_rcfile {
            Some(path) => {
                cmd.arg("--rcfile");
                cmd.arg(path);
            }
            None => cmd.arg("-l"),
        }
        let completion = Arc::new(Mutex::new(completion_state));

        // Typed POSIX sessions keep native login-shell startup. Reapply validated paths before their guard
        // runs so profile PATH resets cannot hide an adjacent Node runtime or a newly installed command.
        if kind != SessionKind::Terminal && inject::shell_kind(&shell) == inject::ShellKind::Posix {
            if let Some(command) = launch.as_mut() {
                let paths = crate::agent::executable::path_append_value(&agent_bin_dirs);
                if !paths.is_empty() {
                    cmd.env(crate::agent::executable::PATH_APPEND_VAR, paths);
                    command.insert_str(0, &format!("{} ", crate::agent::executable::PATH_APPEND_COMMAND));
                }
            }
        }

        let initial_launch = match initial_task.as_ref() {
            Some(_) => Some(launch.take().ok_or("The initial task has no agent launch command")?),
            None => None,
        };
        let initial_app = app.clone();
        let initial_app_for_ack = app.clone();
        let initial_receipt = initial_task.clone();
        diagnostic.step("spawn");
        let child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| format!("Failed to start shell: {e}"))?;
        let pid = child.process_id().unwrap_or(0);
        // Clone a termination handle into the session, then move the child into a dedicated waiter. This
        // permits termination elsewhere while one thread exclusively waits for exit.
        let killer = child.clone_killer();

        let mut reader = pair
            .master
            .try_clone_reader()
            .map_err(|e| format!("Failed to get PTY reader: {e}"))?;
        let writer = pair
            .master
            .take_writer()
            .map_err(|e| format!("Failed to get PTY writer: {e}"))?;

        // Drop the slave handle after the child takes ownership to avoid descriptor leaks.
        diagnostic.step("prepare");
        drop(pair.slave);

        // A dedicated per-session writer keeps PTY I/O off the global session lock and UI/IPC thread. A
        // bounded FIFO queue makes writes return quickly and confines blocking to one session. Keep `pty_write`
        // synchronous so IPC arrival order preserves keystroke order. Dropping the session sender ends the thread.
        let (input_tx, input_rx) = std::sync::mpsc::sync_channel::<Vec<u8>>(INPUT_QUEUE_CAP);
        let (initial_start, initial_ready) = std::sync::mpsc::sync_channel::<()>(1);
        let (initial_result, initial_ack) = std::sync::mpsc::sync_channel(1);
        std::thread::spawn(move || {
            let mut writer = writer;
            if let Some(task) = initial_receipt {
                // Wait until the reader and lifecycle tracking are installed. This write precedes all
                // keyboard input and is acknowledged only after both the write and receipt are durable.
                if initial_ready.recv().is_err() { return; }
                let command = format!("{}\r", initial_launch.expect("a durable task has a launch command"));
                let result = write_initial_task(&mut writer, command.as_bytes(),
                    || crate::agent::spawn_requests::pty_dispatching(&initial_app, &task),
                    |result| crate::agent::spawn_requests::pty_finished(&initial_app, &task, result));
                let failed = result.is_err();
                let _ = initial_result.send(result);
                if failed { return; }
            }
            while let Ok(data) = input_rx.recv() {
                if writer.write_all(&data).is_err() {
                    break; // The PTY is closed; discard meaningless residual input and exit quietly.
                }
                let _ = writer.flush();
            }
        });

        // Intentional-termination flag shared with the reader to suppress natural-exit events after `kill()`.
        let intentional = Arc::new(AtomicBool::new(false));
        let terminated = Arc::new((Mutex::new(0u8), std::sync::Condvar::new()));
        let intentional_reader = Arc::clone(&intentional);
        // Who killed the session and why, filled in by `kill` and read by the reader when it announces it.
        let kill_info: Arc<Mutex<Option<KillInfo>>> = Arc::new(Mutex::new(None));
        let kill_info_reader = Arc::clone(&kill_info);

        // Shared output state combines replay, mode tracking, and subscribers under one lock. The spawning
        // caller is the first subscriber, and the reader ingests through the same shared object.
        let first_sub_id = NEXT_SUB_ID.fetch_add(1, Ordering::SeqCst);
        let stream = Arc::new(Mutex::new(OutputStream::new(SCROLLBACK_CAP)));
        stream.lock().unwrap().attach(first_sub_id, first_sink);

        self.sessions.lock().unwrap().insert(
            id.clone(),
            PtySession {
                launch_permission_mode: permission_mode.clone(),
                completion: Arc::clone(&completion),
                terminated: terminated.clone(),
                master: PtyMaster::Portable(pair.master),
                input: input_tx,
                killer,
                pid,
                intentional,
                kill_info,
                stream: Arc::clone(&stream),
                size: Mutex::new((cols, rows)),
                size_owner: Mutex::new(Some(source.to_string())),
            },
        );

        // Announce the running process here, before the first status signal of this launch. Any signal
        // creates the session's record on demand, and a record created before this would carry
        // `alive: false` — long enough for another client to put a placeholder in front of a session
        // that is in fact already running.
        crate::session_state::set_alive(&app, &id, true);

        // Monitor state tracks the last output for hysteretic busy/idle detection and an `alive` flag that
        // stops monitoring after EOF or termination.
        let last_activity = Arc::new(Mutex::new(Instant::now()));
        let alive = Arc::new(AtomicBool::new(true));
        let status_event = StatusSignal::event_name(&id);

        // Clone application handles before moving the original into the reader.
        let app_extra = app.clone();
        let status_event_extra = status_event.clone();

        // Record only non-Terminal sessions when explicitly enabled. Failure to resolve or open the recording
        // path silently disables recording without affecting the session.
        let mut recorder = if kind != SessionKind::Terminal && recording_enabled(&app) {
            open_recorder(&app, &id)
        } else {
            None
        };

        // Coalesce bursty output into 12 ms or 64 KB frames while forwarding sparse echoes immediately.
        // This caps bridge/WebSocket message volume without delaying recording or Bell/Title scanning.
        // The coalescer lock preserves total ingest order across reader and flush threads.
        let coalescer = Arc::new(Mutex::new(OutputCoalescer::new()));
        // The timed flush thread ingests expired pending data, parks while idle, and flushes before session exit.
        let flusher_thread = {
            let coalescer = Arc::clone(&coalescer);
            let stream = Arc::clone(&stream);
            let alive = Arc::clone(&alive);
            std::thread::spawn(move || loop {
                if !alive.load(Ordering::SeqCst) {
                    // Final safeguard for a race between the reader's last chunk and clearing `alive`.
                    let mut co = coalescer.lock().unwrap();
                    let bytes = co.take(Instant::now());
                    if !bytes.is_empty() {
                        stream.lock().unwrap().ingest(&bytes);
                    }
                    break;
                }
                let wait = {
                    let mut co = coalescer.lock().unwrap();
                    match co.deadline() {
                        None => None,
                        Some(deadline) => {
                            let now = Instant::now();
                            if now >= deadline {
                                let bytes = co.take(now);
                                if !bytes.is_empty() {
                                    stream.lock().unwrap().ingest(&bytes);
                                }
                                None
                            } else {
                                Some(deadline - now)
                            }
                        }
                    }
                };
                match wait {
                    Some(d) => std::thread::park_timeout(d),
                    None => std::thread::park_timeout(Duration::from_millis(500)),
                }
            })
            .thread()
            .clone()
        };

        // Detached background reader; keep the original handle available for optional Terminal monitoring.
        let last_for_read = Arc::clone(&last_activity);
        let alive_for_read = Arc::clone(&alive);
        let coalescer_for_read = Arc::clone(&coalescer);
        let flusher_for_read = flusher_thread.clone();
        // The reader removes its session at EOF to release the master handle.
        let sessions_for_read = Arc::clone(&self.sessions);
        // Clear cached state at session end so a reused ID cannot receive stale values.
        let status_cache_for_read = Arc::clone(&self.status_cache);
        // The reader shares output state for replay buffering, mode tracking, and fan-out.
        let stream_for_read = Arc::clone(&stream);
        let id_for_read = id.clone();
        let exit_event = format!("pty://exit/{id}");
        let killed_event = format!("pty://killed/{id}");
        let terminated_reader = terminated.clone();
        let diagnostic_context=crate::diagnostics::current_context();
        std::thread::spawn(move || {
            let _context=crate::diagnostics::Context::enter(Some(&diagnostic_context.0));
            let _operation=crate::diagnostics::Operation::enter(Some(&diagnostic_context.1));
            let mut scanner = OutputScanner::default();
            let mut completion_filter = super::completion::Filter::default();
            let mut buf = [0u8; 8192];
            // Deduplicate repeated OSC titles before they trigger main-thread evaluation and frontend updates.
            let mut last_title: Option<String> = None;
            let output_started=Instant::now();
            let mut first_output=true;
            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break, // EOF: the child process exited.
                    Ok(n) => {
                        if first_output {
                            first_output=false;
                            crate::diagnostics::record("INFO","pty_first_output",serde_json::json!({"sessionId":id_for_read,"bytes":n,"durationMs":output_started.elapsed().as_millis() as u64}));
                        }
                        let filtered = completion_filter.feed(&buf[..n], &mut completion.lock().unwrap());
                        let chunk = filtered.as_slice();
                        // Append this chunk to the session recording used for archival replay.
                        if let Some(rec) = recorder.as_mut() {
                            rec.write(chunk);
                        }
                        // Coalesced ingest still updates replay, mode tracking, and subscribers atomically
                        // against attach, so new subscribers receive each chunk exactly once.
                        {
                            let mut co = coalescer_for_read.lock().unwrap();
                            let was_armed = co.deadline().is_some();
                            if co.push(chunk, Instant::now()) {
                                let bytes = co.take(Instant::now());
                                stream_for_read.lock().unwrap().ingest(&bytes);
                            } else if !was_armed {
                                flusher_for_read.unpark();
                            }
                        }

                        // Update activity time; the monitor applies busy/idle hysteresis.
                        *last_for_read.lock().unwrap() = Instant::now();

                        // Scan for bells, terminal titles, and OSC notifications.
                        scanner.feed(&buf[..n], |ev| match ev {
                            ScanEvent::Bell => {
                                app.emit(&status_event, StatusSignal::Bell);
                            }
                            ScanEvent::Title(title) => {
                                // Do not resend a title identical to the previous one.
                                if last_title.as_deref() != Some(title.as_str()) {
                                    last_title = Some(title.clone());
                                    app.emit(&status_event, StatusSignal::Title { title });
                                }
                            }
                            // Forward OSC 9/777 notifications and let the frontend suppress them for sessions
                            // with authoritative sources.
                            ScanEvent::Notify { title, body } => {
                                app.emit(&status_event, StatusSignal::Notify { title, body });
                            }
                        });
                    }
                    Err(_) => break,
                }
            }
            // Flush pending coalesced bytes so final exit output is not lost.
            {
                let mut co = coalescer_for_read.lock().unwrap();
                let bytes = co.take(Instant::now());
                if !bytes.is_empty() {
                    stream_for_read.lock().unwrap().ingest(&bytes);
                }
            }
            // Reader exit ends the session and stops monitor and flush threads.
            alive_for_read.store(false, Ordering::SeqCst);
            flusher_for_read.unpark();
            // Remove the session and drop master, writer, and child handles. `kill` may have removed it first;
            // natural exit requires this path to prevent backend handle leaks.
            sessions_for_read.lock().unwrap().remove(&id_for_read);
            status_cache_for_read.lock().unwrap().remove(&id_for_read);
            // Emit `pty://exit` for natural exit and `pty://killed` for intentional termination. Other attached
            // clients use the latter to close their views instead of leaving a frozen terminal.
            // An agent that exits mid-turn never sends Stop; settle it so `vstat` and anything waiting on
            // the run see it as no longer busy rather than working forever.
            crate::diagnostics::record("INFO","pty_reader_exit",serde_json::json!({"sessionId":id_for_read}));
            crate::agent::status_watch::settle(&id_for_read);
            if !intentional_reader.load(Ordering::SeqCst) {
                app.emit(&exit_event, ());
            } else {
                // Say who asked and whether the session is coming back. A bare announcement forced every
                // other client to guess, and guessing "gone" made restarting a session close its tab
                // everywhere; the requester had to filter its own echo by a three-second timing window.
                let info = kill_info_reader.lock().unwrap().clone().unwrap_or(KillInfo {
                    source: String::new(),
                    reason: KillReason::Close,
                });
                app.emit(&killed_event, info);
            }
            // No process behind this session any more. Clients render a placeholder for it instead of
            // mounting a terminal, which is what stops a client from starting every restored session it
            // sees the moment it connects.
            crate::session_state::set_alive(&app, &id_for_read, false);
            // Rebuild the stopped session's search index in the background. This is best-effort; stale refresh
            // before search preserves correctness.
            {
                let app_for_index = app.clone();
                let sid_for_index = id_for_read.clone();
                std::thread::spawn(move || {
                    crate::search::reindex_session_quiet(&app_for_index, &sid_for_index);
                });
            }
            *terminated_reader.0.lock().unwrap() += 1;
            terminated_reader.1.notify_all();
        });

        // A dedicated exit waiter fixes ConPTY retaining its output pipe after the child exits. `wait()` then
        // removes the session, drops the master, calls ClosePseudoConsole, and unblocks the reader with EOF.
        // On Unix the reader usually removes first; the waiter still reaps the child and avoids zombies.
        {
            let sessions_for_wait = Arc::clone(&self.sessions);
            let id_for_wait = id.clone();
            std::thread::spawn(move || {
                let mut child = child;
                let _ = child.wait();
                // Removing a dead process drops the master and forces ConPTY's reader to EOF; prior removal is harmless.
                sessions_for_wait.lock().unwrap().remove(&id_for_wait);
                *terminated.0.lock().unwrap() += 1;
                terminated.1.notify_all();
            });
        }

        match kind {
            // Browser nodes should never spawn PTYs, and DeepSeek and ZCode are refused above; attach no monitor or
            // marker.
            SessionKind::Browser | SessionKind::Deepseek | SessionKind::Zcode => {}
            // Terminal keeps activity-based busy/idle and also watches its foreground process group, so an
            // agent the user starts by hand is reported (see `agent_probe`).
            SessionKind::Terminal => {
                spawn_status_monitor(
                    app_extra,
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                    Some(AgentProbe { sessions: Arc::clone(&self.sessions), id: id.clone(), shell_pid: pid }),
                );
            }
            // Claude is marked immediately and relies entirely on precise HTTP-hook state. An interrupted
            // turn sends no Stop, and screen detection stops once the first hook establishes authority, so
            // the silence heal replaces the roughly one-minute wait for Claude's idle_prompt notification.
            SessionKind::Claude => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("claude".to_string()),
                        state_source: None,
                    },
                );
                spawn_idle_heal(
                    app_extra,
                    id.clone(),
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                );
            }
            // v1 reports authoritative plugin events. v2 persists its identity before launch and uses
            // the existing terminal activity monitor because its preview has no v1 event hook API.
            SessionKind::Opencode => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("opencode".to_string()),
                        state_source: None,
                    },
                );
                if opencode_v2 {
                    spawn_status_monitor(app_extra,status_event_extra,Arc::clone(&last_activity),Arc::clone(&alive),None);
                }
            }
            // Copilot is marked immediately and relies on command-hook lifecycle events. The forwarded hook
            // body persists its session ID for later `--resume=<id>` without file scanning.
            SessionKind::Copilot => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("copilot".to_string()),
                        state_source: None,
                    },
                );
            }
            // Cursor is marked immediately and relies on merged command hooks. The forwarded `session_id`
            // is persisted for later `--resume=<id>` without file scanning.
            SessionKind::Cursor => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("cursor".to_string()),
                        state_source: None,
                    },
                );
            }
            // Antigravity is marked immediately and relies on Pre/PostInvocation hooks. Its forwarded session
            // ID is persisted for later `--conversation=<id>` without file scanning.
            SessionKind::Antigravity => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("antigravity".to_string()),
                        state_source: None,
                    },
                );
            }
            // Cline is marked immediately and relies on installed hook scripts for lifecycle state. Its
            // forwarded `taskId` is persisted for later `--id <id>` resume without file scanning.
            SessionKind::Cline => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("cline".to_string()),
                        state_source: None,
                    },
                );
            }
            // Pi is marked immediately and relies on extension lifecycle events. The extension extracts and
            // reports its session ID for later `--session <id>` resume without file scanning.
            SessionKind::Pi => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("pi".to_string()),
                        state_source: None,
                    },
                );
                crate::agent::resume::spawn_pi_capture(
                    app_extra.clone(),
                    id.clone(),
                    spawn_cwd.clone(),
                    pid,
                    should_capture_agent_id,
                    SessionKind::Pi,
                );
            }
            // OMP behaves like Pi here: the extension reports lifecycle state and its own session ID for later
            // `--resume <id>`, with the same disk scan standing by if the extension never reports.
            SessionKind::Omp => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("omp".to_string()),
                        state_source: None,
                    },
                );
                crate::agent::resume::spawn_pi_capture(
                    app_extra.clone(),
                    id.clone(),
                    spawn_cwd.clone(),
                    pid,
                    should_capture_agent_id,
                    SessionKind::Omp,
                );
            }
            // Crush is marked immediately. Its sole PreToolUse hook reports working and persists `session_id`,
            // but provides no authoritative waiting state. Screen detection and activity hysteresis therefore
            // supply ready/idle fallback without file scanning.
            SessionKind::Crush => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("crush".to_string()),
                        state_source: None,
                    },
                );
                spawn_status_monitor(
                    app_extra,
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                    None,
                );
            }
            // Kimi Code receives complete lifecycle state from official hooks and persists `session_id` from payloads.
            SessionKind::Kimi => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("kimi".to_string()),
                        state_source: None,
                    },
                );
            }
            // Kiro is marked immediately and relies on its global hooks file for lifecycle state, persisting
            // `session_id` from the payload for later `--resume-id <id>`. It emits Stop only when a turn ends
            // normally, so an interrupt leaves no event; the silence heal corrects that stuck working state.
            SessionKind::Kiro => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("kiro".to_string()),
                        state_source: None,
                    },
                );
                spawn_idle_heal(
                    app_extra,
                    id.clone(),
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                );
            }
            // Grok's official lifecycle hooks provide authoritative state after their first callback. Retain
            // PTY activity until then (and when hook installation/loading fails); the frontend permanently
            // ignores fallback signals once a structured lifecycle event establishes authority.
            SessionKind::Grok => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("grok".to_string()),
                        state_source: None,
                    },
                );
                spawn_status_monitor(
                    app_extra,
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                    None,
                );
            }
            // Zoo Code has no injectable lifecycle hooks yet; mark its type and combine TUI detection with
            // PTY activity monitoring for long-running tools.
            // Droid is marked immediately and relies on the lifecycle hooks injected through `--settings`; the
            // activity monitor is only a fallback until the first hook arrives.
            SessionKind::Droid => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("droid".to_string()),
                        state_source: None,
                    },
                );
                spawn_status_monitor(
                    app_extra,
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                    None,
                );
            }
            SessionKind::Zoo => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("zoo".to_string()),
                        state_source: None,
                    },
                );
                spawn_status_monitor(
                    app_extra,
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                    None,
                );
            }
            // Amp has no lifecycle hooks VelaTerm can inject, so it is marked immediately and relies on
            // activity-based busy/idle plus the frontend's screen detection.
            SessionKind::Amp => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("amp".to_string()),
                        state_source: None,
                    },
                );
                spawn_status_monitor(
                    app_extra,
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                    None,
                );
            }
            // Codex reports its state source immediately, before the first lifecycle event. Modern versions are
            // hook-only from this point onward; legacy versions may still report turn completion through notify,
            // but neither version uses PTY activity or screen content to invent work state.
            SessionKind::Codex => {
                app_extra.emit(
                    &status_event_extra,
                    StatusSignal::Agent {
                        agent: Some("codex".to_string()),
                        state_source: Some(
                            if codex_hooks_supported {
                                "hooks"
                            } else {
                                "legacy"
                            }
                            .to_string(),
                        ),
                    },
                );
                // Lifecycle hooks report the exact Codex session ID. Do not concurrently guess rollouts by
                // cwd/mtime, which is unsafe for parallel sessions in one directory. Only older Codex versions
                // retain scanning as an ID fallback; notify later corrects the ID and title precisely.
                if should_scan_codex_rollout(codex_hooks_supported) {
                    crate::agent::resume::spawn_codex_capture(
                        app_extra.clone(),
                        id.clone(),
                        spawn_cwd.clone(),
                        pid,
                    );
                }
                spawn_idle_heal(
                    app_extra,
                    id.clone(),
                    status_event_extra,
                    Arc::clone(&last_activity),
                    Arc::clone(&alive),
                );
            }
        }

        if let Some(task) = initial_task {
            let _ = initial_start.send(());
            let result = match initial_ack.recv_timeout(INITIAL_WRITE_TIMEOUT) {
                Ok(result) => result,
                Err(_) => {
                    // A timed-out or lost writer may have written any prefix. Preserve uncertainty;
                    // neither a reconnect nor another client may automatically dispatch it again.
                    let error = "spawn_initial_delivery_uncertain".to_string();
                    let _ = crate::agent::spawn_requests::pty_finished(&initial_app_for_ack, &task, Err(error.clone()));
                    Err(error)
                }
            };
            if let Err(error) = result {
                let _ = self.kill(&id, source, KillReason::Restart);
                return Err(error);
            }
        }
        diagnostic.success();
        Ok(SpawnResult {
            pid,
            launch,
            sub_id: first_sub_id,
            attached: false,
            cols,
            rows,
            owner: Some(source.to_string()),
            stream_offset: 0,
            replay_bytes: 0,
            incremental: false,
        })
    }

    #[allow(clippy::too_many_arguments)]
    fn spawn_plugin_session(
        &self,
        app: AppCtx,
        id: String,
        plugin_id: &str,
        proc_ref: Arc<crate::plugins::process::PluginProcess>,
        scheme: &str,
        target: &str,
        cols: u16,
        rows: u16,
        permission_mode: Option<String>,
        source: &str,
        first_sink: OutputSink,
        diagnostic: &mut crate::diagnostics::Span,
    ) -> Result<SpawnResult, String> {
        diagnostic.step("plugin_pty_open");
        let (input_tx, input_rx) = std::sync::mpsc::sync_channel::<Vec<u8>>(INPUT_QUEUE_CAP);

        let first_sub_id = NEXT_SUB_ID.fetch_add(1, Ordering::SeqCst);
        let stream = Arc::new(Mutex::new(OutputStream::new(SCROLLBACK_CAP)));
        stream.lock().unwrap().attach(first_sub_id, first_sink);

        let completion = Arc::new(Mutex::new(super::completion::State::default()));
        let terminated = Arc::new((Mutex::new(0u8), std::sync::Condvar::new()));
        let intentional = Arc::new(AtomicBool::new(false));
        let kill_info: Arc<Mutex<Option<KillInfo>>> = Arc::new(Mutex::new(None));

        let killer = Box::new(PluginPtyKiller {
            process: Arc::clone(&proc_ref),
            pty_id: id.clone(),
        });

        let last_activity = Arc::new(Mutex::new(Instant::now()));
        let alive = Arc::new(AtomicBool::new(true));
        let status_event = StatusSignal::event_name(&id);
        let exit_event = format!("pty://exit/{id}");
        let killed_event = format!("pty://killed/{id}");

        let sessions_ref = Arc::clone(&self.sessions);
        let status_cache_ref = Arc::clone(&self.status_cache);
        let stream_ref = Arc::clone(&stream);
        let id_ref = id.clone();
        let app_ref = app.clone();
        let last_ref = Arc::clone(&last_activity);
        let alive_ref = Arc::clone(&alive);
        let intentional_ref = Arc::clone(&intentional);
        let kill_info_ref = Arc::clone(&kill_info);
        let terminated_ref = Arc::clone(&terminated);
        let completion_ref = Arc::clone(&completion);

        let mut scanner = OutputScanner::default();
        let mut completion_filter = super::completion::Filter::default();
        let mut last_title: Option<String> = None;
        let app_out = app.clone();
        let status_event_out = status_event.clone();

        let sink = crate::plugins::process::PluginPtySink {
            on_output: Box::new(move |bytes| {
                let filtered = completion_filter.feed(bytes, &mut completion_ref.lock().unwrap());
                stream_ref.lock().unwrap().ingest(&filtered);
                *last_ref.lock().unwrap() = Instant::now();
                scanner.feed(bytes, |ev| match ev {
                    ScanEvent::Bell => {
                        app_out.emit(&status_event_out, StatusSignal::Bell);
                    }
                    ScanEvent::Title(title) => {
                        if last_title.as_deref() != Some(title.as_str()) {
                            last_title = Some(title.clone());
                            app_out.emit(&status_event_out, StatusSignal::Title { title });
                        }
                    }
                    ScanEvent::Notify { title, body } => {
                        app_out.emit(&status_event_out, StatusSignal::Notify { title, body });
                    }
                });
            }),
            on_exit: Box::new(move |_code, _reason| {
                alive_ref.store(false, Ordering::SeqCst);
                sessions_ref.lock().unwrap().remove(&id_ref);
                status_cache_ref.lock().unwrap().remove(&id_ref);
                if !intentional_ref.load(Ordering::SeqCst) {
                    app_ref.emit(&exit_event, ());
                } else {
                    let info = kill_info_ref.lock().unwrap().clone().unwrap_or(KillInfo {
                        source: String::new(),
                        reason: KillReason::Close,
                    });
                    app_ref.emit(&killed_event, info);
                }
                crate::session_state::set_alive(&app_ref, &id_ref, false);
                *terminated_ref.0.lock().unwrap() += 2;
                terminated_ref.1.notify_all();
            }),
        };

        proc_ref.open_pty(&id, scheme, target, cols, rows, sink)?;

        // Forward non-blocking PTY input channel to the plugin sidecar's NDJSON stream.
        {
            let proc_in = Arc::clone(&proc_ref);
            let pty_id_in = id.clone();
            let pname = plugin_id.to_string();
            std::thread::Builder::new()
                .name(format!("plugin-pty-in-{pname}-{id}"))
                .spawn(move || {
                    while let Ok(bytes) = input_rx.recv() {
                        if proc_in.write_pty(&pty_id_in, &bytes).is_err() {
                            break;
                        }
                    }
                })
                .map_err(|e| format!("Failed starting plugin PTY input forwarder: {e}"))?;
        }

        self.sessions.lock().unwrap().insert(
            id.clone(),
            PtySession {
                launch_permission_mode: permission_mode,
                completion,
                terminated,
                master: PtyMaster::Plugin {
                    process: proc_ref,
                    pty_id: id.clone(),
                },
                input: input_tx,
                killer,
                pid: 0,
                intentional,
                kill_info,
                stream,
                size: Mutex::new((cols, rows)),
                size_owner: Mutex::new(Some(source.to_string())),
            },
        );
        crate::session_state::set_alive(&app, &id, true);
        spawn_status_monitor(
            app,
            status_event,
            last_activity,
            alive,
            None,
        );
        diagnostic.success();
        Ok(SpawnResult {
            pid: 0,
            launch: None,
            sub_id: first_sub_id,
            attached: false,
            cols,
            rows,
            owner: Some(source.to_string()),
            stream_offset: 0,
            replay_bytes: 0,
            incremental: false,
        })
    }

    /// Writes keyboard data to a session's PTY. Input is global across viewers and does not participate in
    /// size ownership, so no source ID is required. `remote` says whether the typist is on another device,
    /// which decides whether the shell may draw its inline hint for this keystroke.
    ///
    /// Briefly lock to clone the sender, then enqueue and return. A dedicated FIFO writer touches the PTY
    /// descriptor without holding the global session lock. A full queue returns an error instead of blocking.
    pub fn write(&self, id: &str, data: &str, remote: bool) -> Result<(), String> {
        let map = self.sessions.lock().unwrap();
        let session = map.get(id).ok_or_else(|| format!("Session {id} not found"))?;
        {
            let mut completion = session.completion.lock().unwrap();
            completion.input_origin(remote);
            completion.input(data);
        }
        session.input.try_send(data.as_bytes().to_vec()).map_err(|e| match e {
            std::sync::mpsc::TrySendError::Full(_) => {
                format!("Session {id} input backlogged (PTY not consuming stdin)")
            }
            std::sync::mpsc::TrySendError::Disconnected(_) => {
                format!("Session {id} is shutting down")
            }
        })
    }

    /// Runs a completion action. A query waits here for the shell's answer instead of leaving the client to poll for
    /// it, and with `apply` it also inserts a single match or the shared text, as native Tab does. Over a remote
    /// connection each client request is a network round trip; this turns Tab from three or more into one.
    pub fn completion(
        &self, id: &str, action: &str, source: &str, revision: Option<u64>, index: Option<usize>, apply: bool,
    ) -> Result<super::completion::Snapshot, String> {
        let snapshot = self.completion_step(id, action, source, revision, index)?;
        if !matches!(action, "query" | "tab") || !snapshot.pending { return Ok(snapshot); }
        let state = {
            let map = self.sessions.lock().unwrap();
            let session = map.get(id).ok_or("Terminal session is not running")?;
            Arc::clone(&session.completion)
        };
        // The shell answers within milliseconds; the client keeps polling past this bound if it does not.
        let deadline = Instant::now() + std::time::Duration::from_millis(1500);
        while state.lock().unwrap().snapshot.pending && Instant::now() < deadline {
            std::thread::sleep(std::time::Duration::from_millis(2));
        }
        let snapshot = self.completion_step(id, "state", source, None, None)?;
        if !apply || snapshot.pending || !snapshot.ready || snapshot.hint_accepted { return Ok(snapshot); }
        let step = if snapshot.items.len() == 1 { "accept" } else if snapshot.extendable { "extend" } else { return Ok(snapshot) };
        // The step rechecks the revision and the items under the lock, so a key typed meanwhile cancels it.
        let mut applied = self.completion_step(id, step, source, Some(snapshot.revision), Some(0))?;
        applied.applied = true;
        Ok(applied)
    }

    fn completion_step(
        &self, id: &str, action: &str, source: &str, revision: Option<u64>, index: Option<usize>,
    ) -> Result<super::completion::Snapshot, String> {
        let map = self.sessions.lock().unwrap();
        let session = map.get(id).ok_or("Terminal session is not running")?;
        let mut state = session.completion.lock().unwrap();
        match action {
            "state" => {}
            "query" | "tab" => {
                if !state.snapshot.ready || !state.snapshot.supported { return Ok(state.snapshot.clone()); }
                if state.requested.is_some() { return Err("Native completion is still running".into()); }
                #[cfg(unix)]
                if session.master.process_group_leader().is_some_and(|pid| pid as u32 != session.pid) {
                    state.snapshot.ready = false;
                    state.snapshot.items.clear();
                    return Ok(state.snapshot.clone());
                }
                state.snapshot.items.clear();
                state.snapshot.hint_accepted = false;
                state.requested = Some((state.snapshot.input_version, Instant::now()));
                state.snapshot.pending = true;
                state.owner = Some(source.to_string());
                let key = if action == "tab" && state.hint_capable { super::completion::QUERY_HINT_KEY } else { super::completion::QUERY_KEY };
                if session.input.try_send(key.to_vec()).is_err() {
                    state.requested = None;
                    state.snapshot.pending = false;
                    return Err("Terminal input queue is unavailable".into());
                }
            }
            "accept" => {
                #[cfg(unix)]
                if session.master.process_group_leader().is_some_and(|pid| pid as u32 != session.pid) {
                    return Err("The shell is not editing a command".into());
                }
                let index = index.ok_or("Missing completion index")?;
                if !state.snapshot.ready || state.snapshot.pending || state.owner.as_deref() != Some(source)
                    || revision != Some(state.snapshot.revision) || index >= state.snapshot.items.len() {
                    return Err("Completion is no longer current".into());
                }
                std::fs::write(&state.selection_file, format!("{} {index}\n", state.snapshot.revision))
                    .map_err(|e| e.to_string())?;
                session.input.try_send(super::completion::ACCEPT_KEY.to_vec())
                    .map_err(|_| "Terminal input queue is unavailable")?;
                state.input("");
            }
            // Insert the text every candidate shares, which the shell computed while collecting them.
            "extend" => {
                #[cfg(unix)]
                if session.master.process_group_leader().is_some_and(|pid| pid as u32 != session.pid) {
                    return Err("The shell is not editing a command".into());
                }
                if !state.snapshot.ready || state.snapshot.pending || state.owner.as_deref() != Some(source)
                    || revision != Some(state.snapshot.revision) || !state.snapshot.extendable {
                    return Err("Completion is no longer current".into());
                }
                std::fs::write(&state.selection_file, format!("{} p\n", state.snapshot.revision))
                    .map_err(|e| e.to_string())?;
                session.input.try_send(super::completion::ACCEPT_KEY.to_vec())
                    .map_err(|_| "Terminal input queue is unavailable")?;
                state.input("");
            }
            // Put back what was typed before Tab accepted the inline hint; the shell kept that text.
            "undo" => {
                #[cfg(unix)]
                if session.master.process_group_leader().is_some_and(|pid| pid as u32 != session.pid) {
                    return Err("The shell is not editing a command".into());
                }
                if !state.snapshot.ready || state.snapshot.pending || state.owner.as_deref() != Some(source)
                    || revision != Some(state.snapshot.revision) || !state.snapshot.hint_accepted {
                    return Err("Completion is no longer current".into());
                }
                std::fs::write(&state.selection_file, format!("{} u\n", state.snapshot.revision))
                    .map_err(|e| e.to_string())?;
                session.input.try_send(super::completion::ACCEPT_KEY.to_vec())
                    .map_err(|_| "Terminal input queue is unavailable")?;
                state.input("");
            }
            _ => return Err("Unknown completion action".into()),
        }
        let mut snapshot = state.snapshot.clone();
        if state.owner.as_deref() != Some(source) { snapshot.items.clear(); }
        Ok(snapshot)
    }

    /// Resizes a PTY under a single-owner model; all other clients mirror that size.
    ///
    /// PTY size is session-wide. Without arbitration, clients with different viewport widths would continually
    /// overwrite one another. Resize is allowed for explicit takeover, an unowned session, or the current owner;
    /// all other requests are ignored successfully as a race-safe fallback.
    ///
    /// Broadcasts `StatusSignal::Resized` only when size or ownership changes, allowing clients to switch fit/mirror mode.
    ///
    /// A rejected request also broadcasts the current size and owner. A client only sends a resize while it believes
    /// it may size the PTY, so a rejection means that client missed an ownership change (a broadcast that arrived
    /// while its terminal was not listening, for one). Left alone it keeps fitting its own grid to a PTY of another
    /// width, and every TUI redraw that relies on line wrapping lands on the wrong rows. The broadcast carries the
    /// real owner, which sends that client into mirror mode; clients already in step receive what they already have.
    ///
    /// A resize after session closure is also a successful no-op, matching the normal ResizeObserver teardown race.
    pub fn resize(
        &self,
        app: &AppCtx,
        id: &str,
        cols: u16,
        rows: u16,
        source: &str,
        takeover: bool,
    ) -> Result<(), String> {
        let changed = {
            let map = self.sessions.lock().unwrap();
            // Resize after closure is a normal teardown race; treat it as a quiet successful no-op.
            let Some(session) = map.get(id) else {
                return Ok(());
            };
            let mut owner = session.size_owner.lock().unwrap();
            if !resize_allowed(owner.as_deref(), source, takeover) {
                let current_owner = owner.clone();
                let (cur_cols, cur_rows) = *session.size.lock().unwrap();
                drop(owner);
                drop(map);
                // The requested size is what the out-of-step client was drawing; the broadcast below carries the real one.
                crate::diagnostics::record(
                    "WARN",
                    "pty_resize_rejected",
                    serde_json::json!({
                        "sessionId": id,
                        "clientId": source,
                        "ownerClientId": current_owner,
                        "cols": cols,
                        "rows": rows,
                    }),
                );
                app.emit(
                    &StatusSignal::event_name(id),
                    StatusSignal::Resized {
                        cols: cur_cols,
                        rows: cur_rows,
                        owner: current_owner,
                    },
                );
                return Ok(());
            }
            timed_resize(
            &session.master,
                id,
                PtySize { rows, cols, pixel_width: 0, pixel_height: 0 },
                "resize",
            )
            .map_err(|e| format!("Failed to resize PTY: {e}"))?;
            let mut size = session.size.lock().unwrap();
            let changed = *size != (cols, rows) || owner.as_deref() != Some(source);
            *size = (cols, rows);
            *owner = Some(source.to_string());
            changed
        };
        // Broadcast outside the lock and only for real size or ownership changes.
        if changed {
            app.emit(
                &StatusSignal::event_name(id),
                StatusSignal::Resized {
                    cols,
                    rows,
                    owner: Some(source.to_string()),
                },
            );
        }
        Ok(())
    }

    /// Forces a full-screen TUI redraw by nudging SIGWINCH through `nudge_winch`. Local xterm refresh only
    /// repaints its existing buffer and cannot repair content rendered at the wrong dimensions. This simulates
    /// a temporary resize without changing authoritative size or ownership. Missing sessions are ignored.
    pub fn nudge_redraw(&self, id: &str) {
        nudge_winch(&self.sessions, id);
    }

    /// Queries a session's current working directory from its shell PID so split panes can inherit it.
    pub fn cwd(&self, id: &str) -> Option<String> {
        process_cwd(self.cwd_pid(id)?)
    }

    /// Look up only the PID, leaving the actual cwd read to the caller. Callers on the main thread use
    /// this to hand `process_cwd` to the blocking pool.
    pub fn cwd_pid(&self, id: &str) -> Option<u32> {
        let map = self.sessions.lock().unwrap();
        let pid = map.get(id)?.pid;
        if pid == 0 {
            None
        } else {
            Some(pid)
        }
    }

    /// Terminates and removes a session. Marks it intentional before EOF so the reader suppresses natural-exit events.
    ///
    /// `source` is the requesting client's connection ID and `reason` says whether a new process for this
    /// same session follows. Both travel out on `pty://killed/{id}` so other clients can tell a restart
    /// from a close, and the requester can recognise its own echo.
    pub fn kill(&self, id: &str, source: &str, reason: KillReason) -> Result<(), String> {
        let mut diagnostic=crate::diagnostics::Span::new("pty_kill",serde_json::json!({"sessionId":id}));
        diagnostic.step("lock");
        let mut killed=true;
        if let Some(mut session) = self.sessions.lock().unwrap().remove(id) {
            *session.kill_info.lock().unwrap() = Some(KillInfo {
                source: source.to_string(),
                reason,
            });
            session.intentional.store(true, Ordering::SeqCst);
            diagnostic.step("kill");
            if session.killer.kill().is_err() { killed=false; crate::diagnostics::record("WARN","pty_kill_failed",serde_json::json!({"sessionId":id})); }
            diagnostic.step("finish");
        }
        self.status_cache.lock().unwrap().remove(id);
        if killed {diagnostic.success();}
        Ok(())
    }

    /// Stop and drain the terminal before reading native settings or starting its replacement.
    pub fn kill_for_handoff(&self, id: &str) -> Result<(), String> {
        let terminated = self.sessions.lock().unwrap().get(id).map(|s| s.terminated.clone());
        self.kill(id, DESKTOP_SOURCE, KillReason::Restart)?;
        if let Some(terminated) = terminated {
            let (done, _) = terminated.1.wait_timeout_while(
                terminated.0.lock().unwrap(), Duration::from_secs(5), |count| *count < 2,
            ).map_err(|e| e.to_string())?;
            if *done < 2 { return Err("The terminal is still stopping; retry the view switch shortly".into()); }
        }
        Ok(())
    }

    /// Terminates all sessions during headless shutdown, marking each intentional before killing its child.
    pub fn kill_all(&self) {
        let mut map = self.sessions.lock().unwrap();
        for (_, mut session) in map.drain() {
            *session.kill_info.lock().unwrap() = Some(KillInfo {
                source: DESKTOP_SOURCE.to_string(),
                reason: KillReason::Close,
            });
            session.intentional.store(true, Ordering::SeqCst);
            let _ = session.killer.kill();
        }
        self.status_cache.lock().unwrap().clear();
    }

    /// Detaches one output subscriber without killing the session. Spawn-or-attach is unified in `spawn`.
    ///
    /// If the departing subscriber owns size, release ownership and broadcast the current size with no owner.
    /// Remaining clients can then claim it instead of mirroring a vanished client. Desktop teardown kills instead.
    pub fn detach(&self, app: &AppCtx, id: &str, sub_id: u64, source: &str) {
        let released = {
            let map = self.sessions.lock().unwrap();
            let Some(session) = map.get(id) else { return };
            session.stream.lock().unwrap().detach(sub_id);
            let mut owner = session.size_owner.lock().unwrap();
            if owner.as_deref() == Some(source) {
                *owner = None;
                Some(*session.size.lock().unwrap())
            } else {
                None
            }
        };
        if let Some((cols, rows)) = released {
            app.emit(
                &StatusSignal::event_name(id),
                StatusSignal::Resized {
                    cols,
                    rows,
                    owner: None,
                },
            );
        }
    }
}

/// Whether a `FORCE_COLOR` value disables color. Anything else (`1`, `2`, `3`, `true`) was set to turn
/// color on and is left alone.
fn force_color_disables(value: &str) -> bool {
    let v = value.trim();
    v.is_empty() || v.eq_ignore_ascii_case("0") || v.eq_ignore_ascii_case("false")
}

/// Remove the inherited environment variables that make color-aware CLIs go monochrome.
///
/// A PTY inherits this process's environment. When the app is started from an IDE, an agent harness or
/// any CI-like shell that exports `NO_COLOR`, `FORCE_COLOR=0` or `CI`, chalk/Ink emit no SGR at all and
/// an agent TUI renders in the default foreground, even though `TERM` and `COLORTERM` advertise color
/// right after this call. Only the launcher's leftovers are dropped: a user who exports these in a shell
/// profile still gets them, because the profile runs inside the PTY. `TERM=dumb` needs no handling here
/// since `TERM` is overwritten unconditionally.
/// Environment markers that say "you are running inside a Claude Code session".
///
/// They identify the *parent* process: its session id, its messaging socket and token, its binary. A child
/// that sees them behaves as a nested run rather than a session in its own right — most visibly, it turns off
/// transcript saving, which leaves the session view with nothing to read and the session unable to resume.
///
/// VelaTerm launched from a desktop icon never carries them. Launched from a terminal that is itself inside an
/// agent session — which is how it is usually run during development — every session it spawns would inherit
/// them. The user's shell profile still sets whatever the user configured; only the inherited markers go.
pub(crate) const AGENT_HARNESS_MARKERS: &[&str] = &[
    "CLAUDECODE",
    "CLAUDE_CODE_CHILD_SESSION",
    "CLAUDE_CODE_ENTRYPOINT",
    "CLAUDE_CODE_EXECPATH",
    "CLAUDE_CODE_MESSAGING_SOCKET",
    "CLAUDE_CODE_MESSAGING_TOKEN",
    "CLAUDE_CODE_SESSION_ID",
    "CLAUDE_PID",
];

/// Remove inherited agent-harness markers before spawning a PTY. See `AGENT_HARNESS_MARKERS`.
fn scrub_agent_harness_markers(cmd: &mut portable_pty::CommandBuilder) {
    for key in AGENT_HARNESS_MARKERS {
        cmd.env_remove(key);
    }
}

fn scrub_color_suppressors(cmd: &mut portable_pty::CommandBuilder) {
    cmd.env_remove("NO_COLOR");
    cmd.env_remove("CI");
    let disables = cmd
        .get_env("FORCE_COLOR")
        .and_then(|v| v.to_str())
        .is_some_and(force_color_disables);
    if disables {
        cmd.env_remove("FORCE_COLOR");
    }
}

/// Resizes a PTY master and reports the call when it runs long.
///
/// On Unix this is a single `ioctl` that returns immediately. Under Windows ConPTY it is a synchronous
/// cross-process call into the console host, which relays out the whole screen buffer before returning.
/// Both callers hold the global session lock across it, and `pty_write` waits on that lock from the UI
/// thread, so a slow resize presents as a frozen window rather than as a slow resize.
fn timed_resize(
    master: &PtyMaster,
    id: &str,
    size: PtySize,
    step: &'static str,
) -> Result<(), String> {
    let started = Instant::now();
    let outcome = master.resize(size);
    let elapsed = started.elapsed();
    if elapsed >= RESIZE_REPORT_THRESHOLD {
        crate::diagnostics::record(
            "WARN",
            "pty_resize_slow",
            serde_json::json!({"sessionId":id,"step":step,"cols":size.cols,"rows":size.rows,"durationMs":elapsed.as_millis() as u64}),
        );
    }
    outcome
}

/// Nudges PTY rows to trigger SIGWINCH and force a full-screen TUI redraw. It operates directly on the master
/// without changing authoritative size, ownership, or resize broadcasts. Rows minimize text reflow; failures are ignored.
///
/// Hold the intermediate size for 50 ms because SIGWINCH delivery is asynchronous. Restoring immediately lets
/// Node-based TUIs observe no size change and skip redraw. The delay produces one redraw at the temporary size
/// and another at the authoritative size, like a manual resize and restore.
///
/// Restore on a separate thread without sleeping under the session lock. Re-read authoritative size before
/// restoring so a real resize during the delay is never overwritten. Missing sessions are ignored.
fn nudge_winch(sessions: &Arc<SessionMap>, id: &str) {
    // Step one: briefly lock and apply a one-row nudge.
    {
        let map = sessions.lock().unwrap();
        let Some(session) = map.get(id) else { return };
        let (cols, rows) = *session.size.lock().unwrap();
        let bump = if rows < u16::MAX {
            rows + 1
        } else {
            rows.saturating_sub(1)
        };
        if bump == rows {
            return;
        }
        let _ = timed_resize(
            &session.master,
            id,
            PtySize { rows: bump, cols, pixel_width: 0, pixel_height: 0 },
            "nudge",
        );
    }
    // Step two: restore authoritative size after 50 ms. If a real resize already restored it, this is a harmless no-op.
    let sessions = Arc::clone(sessions);
    let id = id.to_string();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(50));
        let map = sessions.lock().unwrap();
        let Some(session) = map.get(&id) else { return };
        let (cols, rows) = *session.size.lock().unwrap();
        let _ = timed_resize(
            &session.master,
            &id,
            PtySize { rows, cols, pixel_width: 0, pixel_height: 0 },
            "nudge_restore",
        );
    });
}

/// Pure resize-ownership arbitration: allow explicit takeover, an unowned session, or the current owner;
/// reject all other sources as a fallback for mirror-client races.
fn resize_allowed(owner: Option<&str>, source: &str, takeover: bool) -> bool {
    takeover || owner.is_none() || owner == Some(source)
}

/// Attaches a subscriber atomically under the output lock: replay incremental tail when `since_offset` is still
/// retained, or send mode prelude plus current output otherwise, then register it. Mutual exclusion with ingest
/// guarantees the replay plus every later chunk exactly once.
fn attach_sink_since(
    session: &PtySession,
    since_offset: Option<u64>,
    sink: OutputSink,
) -> (u64, super::session::AttachMeta) {
    let sub_id = NEXT_SUB_ID.fetch_add(1, Ordering::SeqCst);
    let meta = session
        .stream
        .lock()
        .unwrap()
        .attach_since(sub_id, since_offset, sink);
    (sub_id, meta)
}

/// Opens or creates a session recording and returns an append-only `Recorder`.
///
/// Recordings live at `<app_data_dir>/recordings/<session-id>.log`, naturally separated by application
/// identifier. Respawn appends a launch separator to the same file. Path or open failures return `None`.
fn open_recorder(app: &AppCtx, id: &str) -> Option<Recorder> {
    let data_dir = app.data_dir().ok()?;
    let dir = data_dir.join("recordings");
    std::fs::create_dir_all(&dir).ok()?;
    let path = dir.join(format!("{id}.log"));
    let existing_len = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
    let mut file = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
        .ok()?;
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let _ = file
        .write_all(format!("\r\n--- [VelaTerm] session started/resumed @ {ts} ---\r\n").as_bytes());
    Some(Recorder::new(file, existing_len, RECORDING_CAP))
}

/// Detects whether the installed Codex supports the trust flag required for lifecycle-hook injection.
///
/// Inspects only public `--help` output without starting a session or using the network. Failure means
/// unsupported and retains notify/screen/busy fallback. Windows `.cmd` wrappers run through cmd.exe; native
/// executables run directly. Probe each launch so an in-place Codex upgrade takes effect immediately.
///
/// Windows once skipped this probe and injected no hooks (issue #53): the inline table's embedded double
/// quotes did not survive npm's `codex.cmd` / `codex.ps1` wrappers. The Windows table now uses only
/// single-quoted TOML literal strings (see `inject::codex_hooks_table`), so the probe applies everywhere.
fn codex_lifecycle_hooks_supported(bin_path: Option<&str>) -> bool {
    let program = bin_path.filter(|p| !p.trim().is_empty()).unwrap_or("codex");
    #[cfg(windows)]
    let output = {
        let lower = program.to_ascii_lowercase();
        if lower.ends_with(".cmd") || lower.ends_with(".bat") {
            crate::host::command("cmd.exe")
                .args(["/D", "/C", program, "--help"])
                .output()
        } else {
            crate::host::command(program).arg("--help").output()
        }
    };
    #[cfg(not(windows))]
    let output = crate::host::command(program).arg("--help").output();

    let Ok(output) = output else {
        return false;
    };
    let mut text = String::from_utf8_lossy(&output.stdout).into_owned();
    text.push_str(&String::from_utf8_lossy(&output.stderr));
    text.contains("--dangerously-bypass-hook-trust")
}

#[cfg(not(windows))]
fn completion_mode(app: &AppCtx) -> String {
    crate::command_core::get_app_settings(app).ok()
        .and_then(|mut map| map.remove(super::completion::MODE_KEY))
        .unwrap_or_else(|| super::completion::DEFAULT_MODE.into())
}

fn recording_enabled(app: &AppCtx) -> bool {
    let Ok(conn) = app.db().conn.lock() else {
        return false;
    };
    match crate::db::repo::get_app_settings(&conn) {
        Ok(map) => map.get(RECORD_SESSIONS_KEY).map(String::as_str) == Some("1"),
        Err(_) => false,
    }
}

impl Default for PtyManager {
    fn default() -> Self {
        Self::new()
    }
}

#[derive(Clone)]
struct PluginPtyKiller {
    process: Arc<crate::plugins::process::PluginProcess>,
    pty_id: String,
}

impl std::fmt::Debug for PluginPtyKiller {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PluginPtyKiller")
            .field("pty_id", &self.pty_id)
            .finish()
    }
}

impl portable_pty::ChildKiller for PluginPtyKiller {
    fn kill(&mut self) -> std::io::Result<()> {
        self.process.close_pty(&self.pty_id);
        Ok(())
    }

    fn clone_killer(&self) -> Box<dyn portable_pty::ChildKiller + Send + Sync> {
        Box::new(self.clone())
    }
}

/// How often a terminal checks its foreground process group: every fifth poll, once a second.
const AGENT_PROBE_EVERY: u32 = 5;

/// What a terminal's status monitor needs to see which process owns the terminal.
struct AgentProbe {
    sessions: Arc<SessionMap>,
    id: String,
    shell_pid: u32,
}

impl AgentProbe {
    /// The foreground process group of the terminal, or None once the session is gone or off Unix.
    fn foreground_group(&self) -> Option<u32> {
        #[cfg(unix)]
        {
            let map = self.sessions.lock().unwrap();
            map.get(&self.id)?.master.process_group_leader().map(|pid| pid as u32)
        }
        #[cfg(not(unix))]
        {
            let _ = (&self.sessions, &self.id);
            None
        }
    }
}

/// Heuristic fallback monitor that reports coarse busy/idle state using output-activity hysteresis.
///
/// Used only when authoritative events are unavailable. With a probe (plain terminals) it also reports the
/// agent the user started by hand, checking the foreground process group once a second rather than
/// scanning the process tree.
fn spawn_status_monitor(
    app: AppCtx,
    status_event: String,
    last_activity: Arc<Mutex<Instant>>,
    alive: Arc<AtomicBool>,
    probe: Option<AgentProbe>,
) {
    std::thread::spawn(move || {
        let mut working = false; // Whether the session is currently classified as working.
        let mut active_streak: u32 = 0; // Consecutive cycles with output.
        let mut idle_streak: u32 = 0; // Consecutive cycles without output.
        let mut tick: u32 = 0;
        // The foreground group last classified and the agent reported for it.
        let mut probed_group: Option<u32> = None;
        let mut reported_agent: Option<&'static str> = None;
        loop {
            std::thread::sleep(POLL_INTERVAL);
            if !alive.load(Ordering::SeqCst) {
                break;
            }

            if let Some(probe) = probe.as_ref().filter(|_| tick.is_multiple_of(AGENT_PROBE_EVERY)) {
                let group = probe.foreground_group();
                if group != probed_group {
                    probed_group = group;
                    let agent = group
                        .filter(|g| *g != probe.shell_pid)
                        .and_then(super::agent_probe::agent_of);
                    if agent != reported_agent {
                        reported_agent = agent;
                        app.emit(&status_event, StatusSignal::Agent { agent: agent.map(str::to_string), state_source: None });
                    }
                }
            }
            tick = tick.wrapping_add(1);

            // A cycle is active when the latest output falls within the activity window.
            let active = last_activity.lock().unwrap().elapsed() < ACTIVE_WINDOW;
            if active {
                active_streak = active_streak.saturating_add(1);
                idle_streak = 0;
            } else {
                idle_streak = idle_streak.saturating_add(1);
                active_streak = 0;
            }

            // Hysteresis requires sustained output to enter working and sustained silence to leave it.
            if !working && active_streak >= WORK_ENTER_TICKS {
                working = true;
                app.emit(&status_event, StatusSignal::Busy { busy: true });
            } else if working && idle_streak >= IDLE_LEAVE_TICKS {
                working = false;
                app.emit(&status_event, StatusSignal::Busy { busy: false });
            }
        }
    });
}

/// One-way self-heal for a hook-driven session whose turn-end event never arrives.
///
/// Claude and Codex both fire `Stop` only when a turn ends normally. Interrupting with Esc, a stream
/// error, or any other aborted turn produces no callback at all. Codex is additionally barred from screen
/// and activity guesses, and Claude disables screen detection as soon as its first hook establishes
/// authority, so either session would keep displaying working until something else happened to it.
/// Claude's idle_prompt notification eventually corrects it, but only after about a minute.
///
/// The heal watches PTY silence instead of terminal content: a running turn repaints the agent's TUI about
/// once per second, so sustained silence means no turn is running. It only ever corrects working into
/// waiting — never the reverse, and never a session waiting on an approval prompt — and stays silent
/// because every situation that reaches here is one the user just caused themselves.
fn spawn_idle_heal(
    app: AppCtx,
    sid: String,
    status_event: String,
    last_activity: Arc<Mutex<Instant>>,
    alive: Arc<AtomicBool>,
) {
    std::thread::spawn(move || {
        // Emit at most one correction per silent stretch; renewed output arms the next one.
        let mut healed = false;
        loop {
            std::thread::sleep(HEAL_POLL);
            if !alive.load(Ordering::SeqCst) {
                break;
            }
            if last_activity.lock().unwrap().elapsed() < QUIET_HEAL {
                healed = false;
                continue;
            }
            if healed {
                continue;
            }
            // Only a session still displaying working may be corrected. Reading the emitted snapshot
            // keeps this decision on the same state clients see, including states set by hooks.
            if app.pty().cached_agent_state(&sid).as_deref() != Some("working") {
                continue;
            }
            // A quiet terminal is expected while the session's `vrun` work runs: that working is held on
            // purpose and ends when the work does.
            if crate::agent::runs::has_live(&sid) {
                continue;
            }
            healed = true;
            // The heal bypasses the hook path that normally feeds the process-wide status view, so
            // record it here too; otherwise `vstat` would keep reporting the interrupted turn as working.
            crate::agent::status_watch::record(&sid, AgentState::Waiting);
            app.emit(
                &status_event,
                StatusSignal::State {
                    state: AgentState::Waiting,
                    silent: true,
                    authoritative: true,
                },
            );
        }
    });
}

/// Queries a process's current working directory across platforms, returning None when the process
/// has exited or its directory no longer exists on disk.
pub fn process_cwd(pid: u32) -> Option<String> {
    #[cfg(target_os = "macos")]
    let raw = {
        // Query the kernel vnode path directly via libproc instead of shelling out to `lsof`, which
        // escapes non-ASCII UTF-8 bytes as `\xNN` under an empty/C locale and backslashes as `\\`.
        let Ok(pid) = libc::c_int::try_from(pid) else {
            return None;
        };
        if pid <= 0 {
            return None;
        }
        let mut info = std::mem::MaybeUninit::<libc::proc_vnodepathinfo>::zeroed();
        let size = std::mem::size_of::<libc::proc_vnodepathinfo>() as libc::c_int;
        let ret = unsafe {
            libc::proc_pidinfo(
                pid,
                libc::PROC_PIDVNODEPATHINFO,
                0,
                info.as_mut_ptr().cast::<libc::c_void>(),
                size,
            )
        };
        if ret != size {
            return None;
        }
        let info = unsafe { info.assume_init() };
        let bytes = unsafe {
            std::slice::from_raw_parts(
                (&raw const info.pvi_cdir.vip_path).cast::<u8>(),
                std::mem::size_of_val(&info.pvi_cdir.vip_path),
            )
        };
        let end = bytes.iter().position(|&b| b == 0).unwrap_or(bytes.len());
        std::str::from_utf8(&bytes[..end]).ok().map(str::to_string)
    };
    #[cfg(target_os = "linux")]
    let raw = {
        std::fs::read_link(format!("/proc/{pid}/cwd"))
            .ok()
            .map(|p| p.to_string_lossy().to_string())
    };
    #[cfg(not(any(target_os = "macos", target_os = "linux")))]
    let raw: Option<String> = {
        let _ = pid;
        None
    };

    raw.filter(|p| !p.is_empty() && std::path::Path::new(p).is_dir())
}

/// Disables rollout scanning when exact lifecycle hooks are available. This protects session identity:
/// mtime cannot map concurrent rollouts in the same directory to PTYs reliably.
fn should_scan_codex_rollout(codex_hooks_supported: bool) -> bool {
    !codex_hooks_supported
}

/// Prefix for persisted WSL launch specifications. A URI-like value stores the distribution name without
/// conflicting with existing executable paths or requiring a separate arguments field.
pub(crate) const WSL_SHELL_PREFIX: &str = "wsl://";

#[cfg(any(windows, test))]
fn wsl_shell_value(distro: &str) -> String {
    format!("{WSL_SHELL_PREFIX}{distro}")
}

fn wsl_distro_from_shell(shell: &str) -> Option<&str> {
    shell
        .strip_prefix(WSL_SHELL_PREFIX)
        .map(str::trim)
        .filter(|distro| !distro.is_empty())
}

/// Decodes `wsl.exe --list --quiet`, which may emit UTF-16LE or UTF-8. Prefer BOM detection, infer UTF-16LE
/// from NUL bytes, and otherwise decode UTF-8 lossily.
#[cfg(any(windows, test))]
fn decode_wsl_list_output(bytes: &[u8]) -> String {
    let (utf16, big_endian) = if bytes.starts_with(&[0xff, 0xfe]) {
        (&bytes[2..], false)
    } else if bytes.starts_with(&[0xfe, 0xff]) {
        (&bytes[2..], true)
    } else if bytes.contains(&0) {
        (bytes, false)
    } else {
        return String::from_utf8_lossy(bytes).into_owned();
    };

    let units = utf16
        .chunks_exact(2)
        .map(|pair| {
            if big_endian {
                u16::from_be_bytes([pair[0], pair[1]])
            } else {
                u16::from_le_bytes([pair[0], pair[1]])
            }
        })
        .collect::<Vec<_>>();
    String::from_utf16_lossy(&units)
}

#[cfg(any(windows, test))]
pub(crate) fn parse_wsl_distros(stdout: &[u8]) -> Vec<String> {
    let mut distros = Vec::<String>::new();
    for line in decode_wsl_list_output(stdout).lines() {
        let name = line.trim_matches(|c: char| c.is_whitespace() || c == '\0' || c == '\u{feff}');
        if name.is_empty() || distros.iter().any(|seen| seen.eq_ignore_ascii_case(name)) {
            continue;
        }
        distros.push(name.to_string());
    }
    distros
}

/// Whether the current user has at least one WSL distribution registered. WSL records each distribution as a
/// `{GUID}` subkey of Lxss (also the form of its `DefaultDistribution` value); other subkeys are not distributions.
/// Windows keeps an inbox wsl.exe stub after WSL is uninstalled that answers any invocation, `--list` included,
/// with an install prompt in its own window, so every caller checks this before running wsl.exe.
#[cfg(windows)]
pub(crate) fn wsl_distribution_registered() -> bool {
    windows_registry::CURRENT_USER
        .open(r"Software\Microsoft\Windows\CurrentVersion\Lxss")
        .and_then(|key| key.keys().map(|mut names| names.any(|name| name.starts_with('{'))))
        .unwrap_or(false)
}

#[cfg(windows)]
fn wsl_distros() -> Vec<String> {
    use std::os::windows::process::CommandExt;

    if !wsl_distribution_registered() {
        return Vec::new();
    }
    // Avoid flashing a console window while probing shells during application startup.
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let output = std::process::Command::new("wsl.exe")
        .args(["--list", "--quiet"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    match output {
        Ok(result) if result.status.success() => parse_wsl_distros(&result.stdout),
        _ => Vec::new(),
    }
}

/// One selectable Terminal shell. `path` is persisted in `sessions.shell`: normally an executable path,
/// `wsl://<distribution>` for WSL, or empty for `default_shell`.
#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellOption {
    /// Stable frontend-only identifier such as `cmd`, `pwsh`, `gitbash`, or `wsl:<distribution>`.
    pub id: String,
    /// Display name such as PowerShell, Git Bash, or WSL: Ubuntu.
    pub label: String,
    /// Executable path, command name, or WSL specification persisted in the session's `shell` field.
    pub path: String,
    /// Whether this is the system-default Terminal shell, used to label sessions with an empty `shell` value.
    pub is_default: bool,
}

/// Lists shells available for Terminal sessions. Windows exposes cmd.exe, PowerShell, Git Bash, and installed
/// WSL distributions. macOS and Linux return an empty list and always use `$SHELL`, allowing the frontend to
/// hide shell-selection controls. Agent sessions use their fixed injection paths.
pub fn available_shells(data_dir: Option<&std::path::Path>) -> Vec<ShellOption> {
    #[cfg(windows)]
    {
        windows_shells(data_dir)
    }
    #[cfg(not(windows))]
    {
        let _ = data_dir;
        Vec::new()
    }
}

/// Finds an executable on `PATH` and returns its absolute path. Used only for Windows shell discovery.
#[cfg(windows)]
fn find_on_path(exe: &str) -> Option<String> {
    let path = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path) {
        let cand = dir.join(exe);
        if cand.is_file() {
            return Some(cand.to_string_lossy().into_owned());
        }
    }
    None
}

#[cfg(windows)]
fn windows_shells(data_dir: Option<&std::path::Path>) -> Vec<ShellOption> {
    let mut out = Vec::new();
    // Resolve the default Terminal shell so the matching entry can be marked.
    let default_path = default_shell(SessionKind::Terminal, data_dir);
    let push = |out: &mut Vec<ShellOption>, id: &str, label: &str, path: String| {
        let is_default = path == default_path;
        out.push(ShellOption {
            id: id.to_string(),
            label: label.to_string(),
            is_default,
            path,
        });
    };

    // List bundled or downloaded Git Bash first because it is the preferred Terminal shell.
    if let Some(dd) = data_dir {
        if let Some(bash) = crate::agent::gitbash::default_bash(dd) {
            push(
                &mut out,
                "gitbash",
                "Git Bash",
                bash.to_string_lossy().into_owned(),
            );
        }
    }
    // Windows PowerShell ships with the system and resolves through `PATH`.
    push(
        &mut out,
        "powershell",
        "PowerShell",
        "powershell.exe".into(),
    );
    // List PowerShell 7+ only when `pwsh` is installed.
    if let Some(p) = find_on_path("pwsh.exe") {
        push(&mut out, "pwsh", "PowerShell 7", p);
    }
    // Resolve cmd.exe through `COMSPEC`.
    let cmd = std::env::var("COMSPEC").unwrap_or_else(|_| "cmd.exe".to_string());
    push(&mut out, "cmd", "cmd", cmd);
    // List WSL only when installed distributions are returned, not merely when `wsl.exe` exists. Persist each
    // distribution independently so changing the system default cannot silently alter existing sessions.
    for distro in wsl_distros() {
        push(
            &mut out,
            &format!("wsl:{distro}"),
            &format!("WSL: {distro}"),
            wsl_shell_value(&distro),
        );
    }
    // Offer a separately installed Git Bash when it differs from the bundled path.
    if let Some(p) = git_bash_path() {
        if !out.iter().any(|s| s.path == p) {
            push(&mut out, "gitbash-system", "Git Bash (system)", p);
        }
    }
    out
}

/// Detects Git Bash's `bash.exe`, which is commonly absent from `PATH`.
#[cfg(windows)]
fn git_bash_path() -> Option<String> {
    use std::path::Path;
    // 1. Standard installation directories.
    for c in [
        r"C:\Program Files\Git\bin\bash.exe",
        r"C:\Program Files (x86)\Git\bin\bash.exe",
    ] {
        if Path::new(c).is_file() {
            return Some(c.to_string());
        }
    }
    // 2. Derive the Git root from `<Git>\cmd\git.exe` or `<Git>\bin\git.exe` found on `PATH`.
    if let Some(git) = find_on_path("git.exe") {
        if let Some(root) = Path::new(&git).parent().and_then(Path::parent) {
            let bash = root.join("bin").join("bash.exe");
            if bash.is_file() {
                return Some(bash.to_string_lossy().into_owned());
            }
        }
    }
    // 3. Per-user installation under `LOCALAPPDATA\Programs\Git`.
    if let Ok(la) = std::env::var("LOCALAPPDATA") {
        let bash = Path::new(&la).join(r"Programs\Git\bin\bash.exe");
        if bash.is_file() {
            return Some(bash.to_string_lossy().into_owned());
        }
    }
    None
}

/// The shell a session runs: its persisted choice when it still launches, otherwise a fallback.
///
/// Heals stale persisted absolute shell paths, especially legacy bundled Git Bash locations removed by
/// upgrades, preferring the current Git Bash for Windows terminals. The second value says whether the
/// persisted choice was replaced, so the caller can record it. Shared by the PTY and by the conversation
/// view's shell mode, so both resolve the same shell for the same session.
pub(crate) fn resolve_shell(
    kind: SessionKind,
    persisted: Option<String>,
    data_dir: Option<&std::path::Path>,
) -> (String, bool) {
    match persisted {
        Some(s) if shell_path_usable(&s) => (s, false),
        Some(_stale) => (resolve_fallback_shell(kind, data_dir), true),
        None => (default_shell(kind, data_dir), false),
    }
}

/// Returns the platform's default shell. `data_dir` remains for signature compatibility and shell listing.
///
/// Windows：
/// Agent sessions default to PowerShell because `$env:` injection is safer than cmd.exe `%VAR%` expansion.
/// Terminal sessions default to `COMSPEC`; users can still select Git Bash or PowerShell.
pub(crate) fn default_shell(kind: SessionKind, data_dir: Option<&std::path::Path>) -> String {
    #[cfg(windows)]
    {
        // Default-shell resolution no longer depends on bundled Git Bash.
        let _ = data_dir;
        if kind != SessionKind::Terminal {
            return "powershell.exe".to_string();
        }
        std::env::var("COMSPEC").unwrap_or_else(|_| "cmd.exe".to_string())
    }
    #[cfg(not(windows))]
    {
        let _ = (kind, data_dir);
        std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string())
    }
}

/// Checks whether a persisted shell value can launch directly. Empty values use the default; absolute paths
/// must exist, while bare command names remain eligible for `PATH` resolution.
fn shell_path_usable(s: &str) -> bool {
    if s.trim().is_empty() {
        return false;
    }
    if s.starts_with(WSL_SHELL_PREFIX) {
        return wsl_distro_from_shell(s).is_some();
    }
    let p = std::path::Path::new(s);
    if p.is_absolute() {
        p.is_file()
    } else {
        true
    }
}

/// Chooses a fallback for a stale shell path. Windows terminals prefer the current bundled/downloaded Git Bash
/// to preserve the user's intent, then fall back to the system default.
fn resolve_fallback_shell(kind: SessionKind, data_dir: Option<&std::path::Path>) -> String {
    #[cfg(windows)]
    {
        if kind == SessionKind::Terminal {
            if let Some(bash) = data_dir.and_then(|d| crate::agent::gitbash::default_bash(d)) {
                return bash.to_string_lossy().into_owned();
            }
        }
    }
    default_shell(kind, data_dir)
}

#[cfg(test)]
mod tests {
    use super::{KillReason, DESKTOP_SOURCE};
    use portable_pty::{native_pty_system, CommandBuilder, PtySize};
    use std::io::Read;

    #[test]
    fn uncertain_initial_delivery_opens_without_any_initial_prompt() {
        let (initial, prompt) = super::initial_task_for_open(
            Err("spawn_initial_delivery_uncertain".into()), Some("stale client task".into()),
        ).unwrap();
        assert!(initial.is_none() && prompt.is_none());
        assert!(super::initial_task_for_open(Err("database unavailable".into()), None).is_err());
        let (_, prompt) = super::initial_task_for_open(Ok(None), Some("ordinary first prompt".into())).unwrap();
        assert_eq!(prompt.as_deref(), Some("ordinary first prompt"));
    }

    #[test]
    fn initial_task_never_writes_before_claim_and_records_partial_failures() {
        use std::cell::RefCell;
        use std::io::{self, Write};
        struct Writer { bytes: Vec<u8>, partial: bool, flush_fails: bool }
        impl Write for Writer {
            fn write(&mut self, value: &[u8]) -> io::Result<usize> {
                if self.partial && !self.bytes.is_empty() { return Err(io::ErrorKind::BrokenPipe.into()); }
                let count = if self.partial { 1 } else { value.len() };
                self.bytes.extend_from_slice(&value[..count]); Ok(count)
            }
            fn flush(&mut self) -> io::Result<()> {
                if self.flush_fails { Err(io::ErrorKind::BrokenPipe.into()) } else { Ok(()) }
            }
        }
        let mut writer = Writer { bytes: vec![], partial: false, flush_fails: false };
        assert!(super::write_initial_task(&mut writer, b"launch\r", || Err("database unavailable".into()), |_| panic!("no claimed write")).is_err());
        assert!(writer.bytes.is_empty());
        for (partial, flush_fails) in [(true, false), (false, true), (false, false)] {
            let mut writer = Writer { bytes: vec![], partial, flush_fails };
            let recorded = RefCell::new(None);
            let result = super::write_initial_task(&mut writer, b"launch\r", || Ok(()), |outcome| { *recorded.borrow_mut() = Some(outcome); Ok(()) });
            assert_eq!(result.is_ok(), !partial && !flush_fails);
            assert_eq!(recorded.into_inner().unwrap(), result);
            assert!(!writer.bytes.is_empty());
        }
        assert!(super::write_initial_task(&mut writer, b"launch\r", || Ok(()), |_| Err("receipt unavailable".into())).is_err());
        assert_eq!(writer.bytes, b"launch\r");
    }

    /// Color suppressors inherited from the launcher are dropped, while a `FORCE_COLOR` that was raised
    /// deliberately survives. Values come from the base environment a `CommandBuilder` starts with.
    #[test]
    fn scrub_color_suppressors_drops_only_the_suppressing_values() {
        let mut cmd = CommandBuilder::new("bash");
        cmd.env("NO_COLOR", "1");
        cmd.env("CI", "true");
        cmd.env("FORCE_COLOR", "0");
        super::scrub_color_suppressors(&mut cmd);
        assert!(cmd.get_env("NO_COLOR").is_none());
        assert!(cmd.get_env("CI").is_none());
        assert!(cmd.get_env("FORCE_COLOR").is_none());

        let mut kept = CommandBuilder::new("bash");
        kept.env("FORCE_COLOR", "3");
        super::scrub_color_suppressors(&mut kept);
        assert_eq!(kept.get_env("FORCE_COLOR").unwrap(), "3");
    }

    /// A session we launch must not look like a continuation of the agent session that launched VelaTerm,
    /// while the user's own environment passes through untouched.
    #[test]
    fn scrub_agent_harness_markers_drops_only_inherited_session_markers() {
        let mut cmd = CommandBuilder::new("bash");
        cmd.env("CLAUDE_CODE_CHILD_SESSION", "1");
        cmd.env("CLAUDE_CODE_SESSION_ID", "abc-123");
        cmd.env("CLAUDECODE", "1");
        cmd.env("CLAUDE_CODE_MESSAGING_TOKEN", "secret");
        cmd.env("ANTHROPIC_API_KEY", "user-key");
        cmd.env("EDITOR", "vim");
        super::scrub_agent_harness_markers(&mut cmd);
        for key in super::AGENT_HARNESS_MARKERS {
            assert!(cmd.get_env(key).is_none(), "{key} should have been removed");
        }
        assert_eq!(cmd.get_env("ANTHROPIC_API_KEY").unwrap(), "user-key");
        assert_eq!(cmd.get_env("EDITOR").unwrap(), "vim");
    }

    /// Only `0`, `false` and an empty value mean "no color"; every other value turns color on.
    #[test]
    fn force_color_disables_matches_only_off_values() {
        assert!(super::force_color_disables("0"));
        assert!(super::force_color_disables(" false "));
        assert!(super::force_color_disables("FALSE"));
        assert!(super::force_color_disables(""));
        assert!(!super::force_color_disables("1"));
        assert!(!super::force_color_disables("3"));
        assert!(!super::force_color_disables("true"));
    }

    /// Persisted shell validation: reject empty values, allow bare command names for `PATH`, and require
    /// absolute paths to exist.
    #[test]
    fn shell_path_usable_gates_missing_absolute_paths() {
        assert!(!super::shell_path_usable(""));
        assert!(!super::shell_path_usable("   "));
        // Bare command names remain eligible for `PATH` resolution.
        assert!(super::shell_path_usable("powershell.exe"));
        assert!(super::shell_path_usable("bash"));
        // Absolute paths are usable only while the file exists.
        let tmp = std::env::temp_dir().join(format!("vlx-shelltest-{}", std::process::id()));
        std::fs::write(&tmp, b"x").unwrap();
        assert!(super::shell_path_usable(&tmp.to_string_lossy()));
        std::fs::remove_file(&tmp).unwrap();
        assert!(!super::shell_path_usable(&tmp.to_string_lossy()));
    }

    /// Resize ownership: allow takeover, first claim when unowned, and the current owner; reject other clients.
    /// Keyboard input does not affect ownership.
    #[test]
    fn resize_ownership_arbitration() {
        use super::resize_allowed;

        // Any client can claim an unowned session with a normal resize.
        assert!(resize_allowed(None, "desktop", false));
        assert!(resize_allowed(None, "ws-1", false));

        // When desktop owns size, browser mirror resizes are rejected.
        assert!(resize_allowed(Some("desktop"), "desktop", false));
        assert!(!resize_allowed(Some("desktop"), "ws-1", false));

        // When a browser owns size, only that connection may resize normally.
        assert!(resize_allowed(Some("ws-2"), "ws-2", false));
        assert!(!resize_allowed(Some("ws-2"), "ws-1", false));
        assert!(!resize_allowed(Some("ws-2"), "desktop", false));

        // Explicit "fit this window" takeover always succeeds.
        assert!(resize_allowed(Some("desktop"), "ws-1", true));
        assert!(resize_allowed(None, "ws-1", true));
    }

    #[test]
    fn wsl_list_parses_utf16le_utf8_and_deduplicates() {
        let text = "\u{feff}Ubuntu-24.04\r\nDebian\r\nubuntu-24.04\r\n\r\n";
        let mut utf16 = vec![0xff, 0xfe];
        utf16.extend(
            text.encode_utf16()
                .flat_map(u16::to_le_bytes)
                .collect::<Vec<_>>(),
        );
        assert_eq!(
            super::parse_wsl_distros(&utf16),
            vec!["Ubuntu-24.04".to_string(), "Debian".to_string()]
        );
        assert_eq!(
            super::parse_wsl_distros(b"Ubuntu\nDebian\n"),
            vec!["Ubuntu".to_string(), "Debian".to_string()]
        );
        assert!(super::parse_wsl_distros(&[]).is_empty());
    }

    #[test]
    fn wsl_shell_value_round_trips_distribution_name() {
        let value = super::wsl_shell_value("Ubuntu 24.04");
        assert_eq!(value, "wsl://Ubuntu 24.04");
        assert_eq!(super::wsl_distro_from_shell(&value), Some("Ubuntu 24.04"));
        assert_eq!(super::wsl_distro_from_shell("wsl://"), None);
        assert_eq!(super::wsl_distro_from_shell("powershell.exe"), None);
    }

    #[test]
    fn codex_rollout_scan_is_disabled_when_precise_hooks_are_available() {
        assert!(
            !super::should_scan_codex_rollout(true),
            "with concurrent sessions in the same cwd it must rely on the exact hook and stop guessing at rollouts"
        );
        assert!(
            super::should_scan_codex_rollout(false),
            "older Codex versions keep the compatibility fallback that binds the id only and generates no title"
        );
    }

    /// Status snapshots keep the latest value by kind, replay agent before state, ignore transient kinds,
    /// and clear on kill.
    #[test]
    fn status_cache_snapshot_roundtrip() {
        use serde_json::json;

        let mgr = super::PtyManager::new();

        // Bell and prompt signals are not snapshot state.
        mgr.cache_status("s1", &json!({"kind": "bell"}));
        mgr.cache_status("s1", &json!({"kind": "prompt", "text": "the first message"}));
        assert!(mgr.status_snapshot("s1").is_empty());

        // Overwrite state while preserving replay order: agent first, latest state second.
        mgr.cache_status("s1", &json!({"kind": "state", "state": "working"}));
        mgr.cache_status("s1", &json!({"kind": "agent", "agent": "claude"}));
        mgr.cache_status("s1", &json!({"kind": "state", "state": "waiting"}));
        let snap = mgr.status_snapshot("s1");
        assert_eq!(
            snap,
            vec![
                json!({"kind": "agent", "agent": "claude"}),
                json!({"kind": "state", "state": "waiting"}),
            ]
        );

        // Sessions remain isolated.
        assert!(mgr.status_snapshot("s2").is_empty());

        // Kill clears cached state even when no process exists.
        mgr.kill("s1", DESKTOP_SOURCE, KillReason::Close).unwrap();
        assert!(mgr.status_snapshot("s1").is_empty());
    }

    /// Concurrent spawn regression: two clients opening one absent session must share one PID while receiving
    /// independent subscriptions; one launches and the other waits to attach.
    #[cfg(unix)]
    #[test]
    fn concurrent_spawn_same_session_attaches_instead_of_duplicating() {
        use crate::agent::server::HookEndpoint;
        use crate::host::{AppCtx, HeadlessHost};
        use crate::models::SessionKind;
        use std::sync::{Arc, Barrier};

        // Use a temporary data directory and isolated SQLite database for a side-effect-free headless host.
        let data_dir =
            std::env::temp_dir().join(format!("vlx-spawn-race-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&data_dir).expect("failed to create the temporary directory");
        let db = crate::db::Db::open(&data_dir.join("test.db")).expect("failed to open the test database");
        let app = AppCtx::Headless(Arc::new(HeadlessHost::new(data_dir.clone(), db)));

        let mgr = Arc::new(super::PtyManager::new());
        let barrier = Arc::new(Barrier::new(2));
        let mut handles = Vec::new();
        for _ in 0..2 {
            let mgr = Arc::clone(&mgr);
            let app = app.clone();
            let barrier = Arc::clone(&barrier);
            handles.push(std::thread::spawn(move || {
                barrier.wait(); // Enter spawn simultaneously to maximize the race window.
                mgr.spawn(
                    app,
                    "race-1".to_string(),
                    SessionKind::Terminal,
                    Some("/bin/sh".to_string()),
                    None,
                    None,
                    80,
                    24,
                    HookEndpoint {
                        port: 0,
                        token: "test".to_string(),
                    },
                    None,
                    false,
                    None,
                    None, // extra_args
                    None, // permission_mode
                    None, // theme
                    "desktop",
                    false,
                    Box::new(|_| true),
                )
            }));
        }
        let results: Vec<_> = handles
            .into_iter()
            .map(|h| h.join().expect("the spawn thread panicked"))
            .collect();

        // Both calls succeed with one PID and distinct subscriber IDs.
        let oks: Vec<_> = results
            .into_iter()
            .map(|r| r.expect("concurrent spawns should not fail"))
            .collect();
        assert_eq!(oks[0].pid, oks[1].pid, "both clients should share the same process");
        assert_ne!(oks[0].sub_id, oks[1].sub_id, "each client should have its own subscription");

        // The manager contains one session with both subscribers and no overwritten duplicate process.
        {
            let map = mgr.sessions.lock().unwrap();
            assert_eq!(map.len(), 1);
            let session = map.get("race-1").expect("the session should be running");
            assert_eq!(session.stream.lock().unwrap().subscriber_count(), 2);
        }
        // The reservation guard has cleared the spawn set.
        assert!(mgr.spawning.lock().unwrap().is_empty());

        mgr.kill("race-1", DESKTOP_SOURCE, KillReason::Close).unwrap();
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// Attach returns current dimensions and owner so a second client can establish the correct mirror grid before replay.
    #[cfg(unix)]
    #[test]
    fn attach_returns_current_size_and_owner() {
        use crate::agent::server::HookEndpoint;
        use crate::host::{AppCtx, HeadlessHost};
        use crate::models::SessionKind;
        use std::sync::Arc;

        let data_dir =
            std::env::temp_dir().join(format!("vlx-attach-size-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&data_dir).expect("failed to create the temporary directory");
        let db = crate::db::Db::open(&data_dir.join("test.db")).expect("failed to open the test database");
        let app = AppCtx::Headless(Arc::new(HeadlessHost::new(data_dir.clone(), db)));

        let mgr = super::PtyManager::new();
        let hook = HookEndpoint {
            port: 0,
            token: "test".to_string(),
        };

        // Desktop launches at 120×32 and owns that size.
        let first = mgr
            .spawn(
                app.clone(),
                "size-1".to_string(),
                SessionKind::Terminal,
                Some("/bin/sh".to_string()),
                None,
                None,
                120,
                32,
                hook.clone(),
                None,
                false,
                None,
                None, // extra_args
                None, // permission_mode
                None, // theme
                "desktop",
                false,
                Box::new(|_| true),
            )
            .expect("starting the first client failed");
        assert!(!first.attached);
        assert_eq!((first.cols, first.rows), (120, 32));
        assert_eq!(first.owner.as_deref(), Some("desktop"));

        // A browser attaching with a local 80×24 viewport must receive the existing 120×32 desktop-owned size.
        let second = mgr
            .spawn(
                app.clone(),
                "size-1".to_string(),
                SessionKind::Terminal,
                Some("/bin/sh".to_string()),
                None,
                None,
                80,
                24,
                hook,
                None,
                false,
                None,
                None, // extra_args
                None, // permission_mode
                None, // theme
                "ws-1",
                false,
                Box::new(|_| true),
            )
            .expect("attaching failed");
        assert!(second.attached);
        assert_eq!((second.cols, second.rows), (120, 32));
        assert_eq!(second.owner.as_deref(), Some("desktop"));

        mgr.kill("size-1", DESKTOP_SOURCE, KillReason::Close).unwrap();
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// Attach-only reconnection attaches to a running session and errors otherwise; it must never resurrect a
    /// session closed by another client during disconnection.
    #[cfg(unix)]
    #[test]
    fn attach_only_never_resurrects_dead_session() {
        use crate::agent::server::HookEndpoint;
        use crate::host::{AppCtx, HeadlessHost};
        use crate::models::SessionKind;
        use std::sync::Arc;

        let data_dir =
            std::env::temp_dir().join(format!("vlx-attach-only-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&data_dir).expect("failed to create the temporary directory");
        let db = crate::db::Db::open(&data_dir.join("test.db")).expect("failed to open the test database");
        let app = AppCtx::Headless(Arc::new(HeadlessHost::new(data_dir.clone(), db)));

        let mgr = super::PtyManager::new();
        let hook = HookEndpoint {
            port: 0,
            token: "test".to_string(),
        };
        let spawn = |attach_only: bool| {
            mgr.spawn(
                app.clone(),
                "ao-1".to_string(),
                SessionKind::Terminal,
                Some("/bin/sh".to_string()),
                None,
                None,
                80,
                24,
                hook.clone(),
                None,
                false,
                None,
                None, // extra_args
                None, // permission_mode
                None, // theme
                "ws-1",
                attach_only,
                Box::new(|_| true),
            )
        };

        // An absent session must error without leaving a session or reservation.
        assert!(spawn(true).is_err());
        assert!(mgr.sessions.lock().unwrap().is_empty());
        assert!(mgr.spawning.lock().unwrap().is_empty());

        // After normal launch, attach-only reconnects to the same PID.
        let first = spawn(false).expect("starting failed");
        let re = spawn(true).expect("reattaching failed");
        assert!(re.attached);
        assert_eq!(re.pid, first.pid);

        mgr.kill("ao-1", DESKTOP_SOURCE, KillReason::Close).unwrap();
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// Detaching the owner clears ownership and broadcasts `Resized { owner: None }`; detaching a mirror does neither.
    #[cfg(unix)]
    #[test]
    fn detach_releases_size_owner() {
        use crate::agent::server::HookEndpoint;
        use crate::host::{AppCtx, HeadlessHost};
        use crate::models::SessionKind;
        use std::sync::{Arc, Mutex};

        let data_dir =
            std::env::temp_dir().join(format!("vlx-detach-owner-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&data_dir).expect("failed to create the temporary directory");
        let db = crate::db::Db::open(&data_dir.join("test.db")).expect("failed to open the test database");
        let app = AppCtx::Headless(Arc::new(HeadlessHost::new(data_dir.clone(), db)));

        let mgr = super::PtyManager::new();
        let hook = HookEndpoint {
            port: 0,
            token: "test".to_string(),
        };

        // Browser client `ws-1` launches as owner, then `ws-2` attaches.
        let first = mgr
            .spawn(
                app.clone(),
                "own-1".to_string(),
                SessionKind::Terminal,
                Some("/bin/sh".to_string()),
                None,
                None,
                100,
                30,
                hook.clone(),
                None,
                false,
                None,
                None, // extra_args
                None, // permission_mode
                None, // theme
                "ws-1",
                false,
                Box::new(|_| true),
            )
            .expect("starting the first client failed");
        let second = mgr
            .spawn(
                app.clone(),
                "own-1".to_string(),
                SessionKind::Terminal,
                Some("/bin/sh".to_string()),
                None,
                None,
                80,
                24,
                hook,
                None,
                false,
                None,
                None, // extra_args
                None, // permission_mode
                None, // theme
                "ws-2",
                false,
                Box::new(|_| true),
            )
            .expect("attaching failed");

        // Listen for the resize broadcast caused by owner detachment.
        let events: Arc<Mutex<Vec<serde_json::Value>>> = Arc::new(Mutex::new(Vec::new()));
        let events_cb = Arc::clone(&events);
        let listener = app.listen("pty://status/own-1", move |payload| {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(payload) {
                if v.get("kind").and_then(serde_json::Value::as_str) == Some("resized") {
                    events_cb.lock().unwrap().push(v);
                }
            }
        });

        let owner_of = |mgr: &super::PtyManager| {
            mgr.sessions
                .lock()
                .unwrap()
                .get("own-1")
                .and_then(|s| s.size_owner.lock().unwrap().clone())
        };

        // Detaching non-owner `ws-2` leaves ownership unchanged and emits nothing.
        mgr.detach(&app, "own-1", second.sub_id, "ws-2");
        assert_eq!(owner_of(&mgr).as_deref(), Some("ws-1"));
        assert!(events.lock().unwrap().is_empty());

        // Detaching owner `ws-1` clears ownership and broadcasts the current size.
        mgr.detach(&app, "own-1", first.sub_id, "ws-1");
        assert_eq!(owner_of(&mgr), None);
        let got = events.lock().unwrap().clone();
        assert_eq!(got.len(), 1, "the owner leaving should broadcast Resized exactly once");
        assert_eq!(got[0]["cols"], 100);
        assert_eq!(got[0]["rows"], 30);
        assert!(got[0]["owner"].is_null());

        app.unlisten(listener);
        mgr.kill("own-1", DESKTOP_SOURCE, KillReason::Close).unwrap();
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// A resize from a client that does not own the size leaves the PTY alone and re-broadcasts the real size and
    /// owner, so a client that missed an ownership change switches to mirroring instead of fitting its own grid.
    #[cfg(unix)]
    #[test]
    fn rejected_resize_resynchronizes_clients() {
        use crate::agent::server::HookEndpoint;
        use crate::host::{AppCtx, HeadlessHost};
        use crate::models::SessionKind;
        use std::sync::{Arc, Mutex};

        let data_dir =
            std::env::temp_dir().join(format!("vlx-resize-resync-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&data_dir).expect("failed to create the temporary directory");
        let db = crate::db::Db::open(&data_dir.join("test.db")).expect("failed to open the test database");
        let app = AppCtx::Headless(Arc::new(HeadlessHost::new(data_dir.clone(), db)));

        let mgr = super::PtyManager::new();
        let hook = HookEndpoint {
            port: 0,
            token: "test".to_string(),
        };
        let spawn = |source: &str, cols: u16, rows: u16| {
            mgr.spawn(
                app.clone(),
                "resync-1".to_string(),
                SessionKind::Terminal,
                Some("/bin/sh".to_string()),
                None,
                None,
                cols,
                rows,
                hook.clone(),
                None,
                false,
                None,
                None, // extra_args
                None, // permission_mode
                None, // theme
                source,
                false,
                Box::new(|_| true),
            )
        };
        // `ws-1` launches and owns 100x30; `ws-2` attaches and should mirror.
        spawn("ws-1", 100, 30).expect("starting the owner failed");
        spawn("ws-2", 80, 24).expect("attaching failed");

        let events: Arc<Mutex<Vec<serde_json::Value>>> = Arc::new(Mutex::new(Vec::new()));
        let events_cb = Arc::clone(&events);
        let listener = app.listen("pty://status/resync-1", move |payload| {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(payload) {
                if v.get("kind").and_then(serde_json::Value::as_str) == Some("resized") {
                    events_cb.lock().unwrap().push(v);
                }
            }
        });
        let size_and_owner = |mgr: &super::PtyManager| {
            let map = mgr.sessions.lock().unwrap();
            let s = map.get("resync-1").unwrap();
            let size = *s.size.lock().unwrap();
            let owner = s.size_owner.lock().unwrap().clone();
            (size, owner)
        };

        // `ws-2` fits its own 80-column view as if it owned the size: refused, and told who does.
        mgr.resize(&app, "resync-1", 80, 24, "ws-2", false).unwrap();
        assert_eq!(size_and_owner(&mgr), ((100, 30), Some("ws-1".to_string())));
        let got = events.lock().unwrap().clone();
        assert_eq!(got.len(), 1, "a rejected resize should broadcast the real size exactly once");
        assert_eq!(got[0]["cols"], 100);
        assert_eq!(got[0]["rows"], 30);
        assert_eq!(got[0]["owner"], "ws-1");

        // The owner's own resize still applies and broadcasts as before.
        mgr.resize(&app, "resync-1", 120, 40, "ws-1", false).unwrap();
        assert_eq!(size_and_owner(&mgr), ((120, 40), Some("ws-1".to_string())));
        assert_eq!(events.lock().unwrap().len(), 2);

        app.unlisten(listener);
        mgr.kill("resync-1", DESKTOP_SOURCE, KillReason::Close).unwrap();
        let _ = std::fs::remove_dir_all(&data_dir);
    }

    /// Verifies the core PTY round trip: open, spawn, and read child output from the master.
    #[cfg(unix)]
    #[test]
    fn pty_echo_roundtrip() {
        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: 24,
                cols: 80,
                pixel_width: 0,
                pixel_height: 0,
            })
            .expect("openpty failed");

        let mut cmd = CommandBuilder::new("/bin/echo");
        cmd.arg("vlx-pty-ok");
        let mut child = pair.slave.spawn_command(cmd).expect("spawn failed");

        let mut reader = pair.master.try_clone_reader().expect("cloning the reader failed");

        // Start reading before dropping the slave or waiting; on macOS, closing the slave can otherwise make
        // the master reach EOF before buffered data is consumed.
        let reader_handle = std::thread::spawn(move || {
            let mut output = String::new();
            let mut buf = [0u8; 1024];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => output.push_str(&String::from_utf8_lossy(&buf[..n])),
                    Err(_) => break,
                }
            }
            output
        });

        // Release the slave so the reader reaches EOF after `echo` exits.
        drop(pair.slave);
        child.wait().expect("wait failed");

        let output = reader_handle.join().expect("joining the reader thread failed");
        assert!(
            output.contains("vlx-pty-ok"),
            "the expected output was not read from the PTY, got: {output:?}"
        );
    }

    /// Runs a real PTY command that prints, rings the bell, and sets a title, verifying `OutputScanner` against actual bytes.
    #[cfg(unix)]
    #[test]
    fn output_scanner_end_to_end() {
        use crate::pty::monitor::{OutputScanner, ScanEvent};
        use std::sync::{Arc, Mutex};

        let pty_system = native_pty_system();
        let pair = pty_system
            .openpty(PtySize {
                rows: 24,
                cols: 80,
                pixel_width: 0,
                pixel_height: 0,
            })
            .expect("openpty failed");

        // `printf` emits BEL and an OSC title sequence.
        let mut cmd = CommandBuilder::new("bash");
        cmd.arg("-c");
        cmd.arg("printf 'thinking...\\a\\033]0;codex-status\\007 done\\n'");
        cmd.env("TERM", "xterm-256color");

        let mut child = pair.slave.spawn_command(cmd).expect("spawn failed");
        let mut reader = pair.master.try_clone_reader().expect("cloning the reader failed");
        drop(pair.slave);

        // Feed real bytes into `OutputScanner` and record detected bells and titles.
        let bells = Arc::new(Mutex::new(0usize));
        let titles = Arc::new(Mutex::new(Vec::<String>::new()));
        let bells_t = Arc::clone(&bells);
        let titles_t = Arc::clone(&titles);
        let reader_handle = std::thread::spawn(move || {
            let mut scanner = OutputScanner::default();
            let mut buf = [0u8; 1024];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) => break,
                    Ok(n) => scanner.feed(&buf[..n], |ev| match ev {
                        ScanEvent::Bell => *bells_t.lock().unwrap() += 1,
                        ScanEvent::Title(t) => titles_t.lock().unwrap().push(t),
                        // This case verifies only bells and titles; ignore notification signals.
                        ScanEvent::Notify { .. } => {}
                    }),
                    Err(_) => break,
                }
            }
        });

        // The command exits after printing, allowing the reader thread to finish at EOF.
        let _ = child.wait();
        let _ = reader_handle.join();

        let bell_count = *bells.lock().unwrap();
        let title_list = titles.lock().unwrap().clone();

        assert!(bell_count >= 1, "a bell should be picked up from the real PTY, got {bell_count}");
        assert!(
            title_list.iter().any(|t| t == "codex-status"),
            "the OSC title codex-status should be picked up, got {title_list:?}"
        );
    }

    #[cfg(any(target_os = "macos", target_os = "linux"))]
    #[test]
    fn process_cwd_preserves_unicode_under_c_locale_and_rejects_deleted_dirs() {
        use super::process_cwd;
        let base = std::env::temp_dir().join(format!("vlx-cwd-test-{}", uuid::Uuid::new_v4()));
        let nested = base.join("中文项目名").join("dir with spaces");
        std::fs::create_dir_all(&nested).unwrap();
        let expected = std::fs::canonicalize(&nested).unwrap();

        let mut child = std::process::Command::new("sleep")
            .arg("5")
            .current_dir(&expected)
            .env_clear()
            .env("LC_ALL", "C")
            .spawn()
            .expect("failed to spawn sleep");

        let resolved = process_cwd(child.id())
            .and_then(|p| std::fs::canonicalize(p).ok());
        assert_eq!(
            resolved.as_deref(),
            Some(expected.as_path()),
            "process_cwd must return the real UTF-8 path without locale escaping"
        );
        assert!(
            std::fs::read_dir(process_cwd(child.id()).unwrap()).is_ok(),
            "resolved cwd must be readable by std::fs::read_dir"
        );

        // Removing the directory while the process holds it open must return None rather than a dead path.
        std::fs::remove_dir_all(&base).unwrap();
        assert_eq!(process_cwd(child.id()), None);

        let _ = child.kill();
        let _ = child.wait();
        assert_eq!(process_cwd(0), None);
    }
}
