//! Agent auto-resume support: capture native agent session IDs and verify their existence before resuming.
//!
//! - **Claude** IDs arrive directly in hook bodies (see `server.rs`).
//! - **Codex** callback IDs are verified against rollout metadata before persistence. Legacy versions
//!   also scan rollouts while waiting for the first durable conversation.
//! - **Pi** normally reports through an extension, with a disk fallback scanning session headers under
//!   `~/.pi/agent/sessions` and matching cwd plus launch time.
//! - **OMP** works the same way against `~/.omp/agent/sessions`; its files carry the header on the second line
//!   rather than the first, so the parser scans the opening lines instead of reading exactly one.
//! - **Existence checks** verify conversation files before resume. Missing Codex history fails explicitly;
//!   other agents retain their existing fallback policy.

pub(crate) mod compressed;

use std::collections::{HashMap, HashSet};
use std::io::BufRead;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use crate::db::repo;
use crate::host::AppCtx;
use crate::models::SessionKind;

// Home-directory resolution.

/// Cross-platform user home resolved through `crate::host::home_dir`.
fn home_dir() -> Option<PathBuf> {
    crate::host::home_dir()
}

/// Codex root: `CODEX_HOME` when set, otherwise `~/.codex`.
pub(crate) fn codex_home() -> Option<PathBuf> {
    if let Some(h) = std::env::var_os("CODEX_HOME") {
        return Some(PathBuf::from(h));
    }
    home_dir().map(|h| h.join(".codex"))
}

/// Claude root: `CLAUDE_CONFIG_DIR` when set, otherwise `~/.claude`.
pub(crate) fn claude_home() -> Option<PathBuf> {
    if let Some(h) = std::env::var_os("CLAUDE_CONFIG_DIR") {
        return Some(PathBuf::from(h));
    }
    home_dir().map(|h| h.join(".claude"))
}

/// Cursor root at `~/.cursor`.
fn cursor_home() -> Option<PathBuf> {
    home_dir().map(|h| h.join(".cursor"))
}

/// Pi root at `~/.pi/agent`, with sessions beneath `sessions/`.
fn pi_home() -> Option<PathBuf> {
    home_dir().map(|h| h.join(".pi").join("agent"))
}

/// OMP root at `~/.omp/agent`, with sessions beneath `sessions/`, mirroring the Pi layout it forked from.
fn omp_home() -> Option<PathBuf> {
    home_dir().map(|h| h.join(".omp").join("agent"))
}

// Shared utilities.

/// Whether two directories identify the same location. Canonicalize both to resolve symlinks, falling back to raw
/// path equality if either cannot be canonicalized.
fn same_dir(a: &str, b: &str) -> bool {
    match (std::fs::canonicalize(a).ok(), std::fs::canonicalize(b).ok()) {
        (Some(x), Some(y)) => x == y,
        _ => a == b,
    }
}

/// Collects every `*.jsonl` below `root` using an explicit stack, skipping unreadable directories.
fn walk_jsonl(root: &Path) -> Vec<PathBuf> {
    walk_recordings(root, false)
}

fn walk_recordings(root: &Path, codex: bool) -> Vec<PathBuf> {
    let mut out = Vec::new();
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for e in entries.flatten() {
            let p = e.path();
            if p.is_dir() {
                stack.push(p);
            } else if p.extension().and_then(|s| s.to_str()) == Some("jsonl") || (codex && compressed::is_archive(&p)) {
                out.push(p);
            }
        }
    }
    out
}

// Codex capture.

/// Identity of a rollout's first `session_meta` line.
struct RolloutMeta {
    id: String,
    cwd: Option<String>,
    /// Whether the rollout belongs to a foreground user conversation. Internal helper threads
    /// (title generation, subagent review) share both the sessions directory and the cwd; binding
    /// one of them to a VelaTerm session would make resume, export, and fork target the wrong history.
    user_thread: bool,
}

/// Parses a rollout's first `session_meta` line; returns None for another type or missing ID.
fn parse_rollout_meta(line: &str) -> Option<RolloutMeta> {
    let v: serde_json::Value = serde_json::from_str(line).ok()?;
    if v.get("type").and_then(|t| t.as_str()) != Some("session_meta") {
        return None;
    }
    let payload = v.get("payload")?;
    let id = payload.get("id")?.as_str()?.to_string();
    let cwd = payload
        .get("cwd")
        .and_then(|c| c.as_str())
        .map(|s| s.to_string());
    Some(RolloutMeta {
        id,
        cwd,
        user_thread: is_user_thread_payload(payload),
    })
}

/// Whether a Codex `session_meta` payload describes a foreground conversation.
///
/// Newer rollouts carry `thread_source` (`user`, `subagent`, or a structured feature tag); older ones
/// only carry `source`, either a provider string (`cli`, `vscode`) or an object such as
/// `{"subagent": {...}}`. Only the user kind may own a VelaTerm session. Missing metadata keeps the
/// permissive legacy behavior so rollouts written before either field appeared still resume.
pub(super) fn is_user_thread_payload(payload: &serde_json::Value) -> bool {
    match payload.get("thread_source") {
        Some(serde_json::Value::String(source)) => return source == "user",
        // Any structured value is a feature or helper source, never the foreground conversation.
        Some(_) => return false,
        None => {}
    }
    match payload.get("source") {
        Some(serde_json::Value::String(source)) => source != "subagent",
        Some(serde_json::Value::Object(map)) => !map.contains_key("subagent"),
        _ => true,
    }
}

/// Reads and parses the first line of a rollout file.
fn read_rollout_meta(path: &Path) -> Option<RolloutMeta> {
    let file = std::io::Read::take(compressed::open(path, 0).ok()?, 4 * 1024 * 1024);
    let mut reader = std::io::BufReader::new(file);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    parse_rollout_meta(&line)
}

/// Parses a Pi session-file header into `(session_id, cwd?)`.
///
/// Current Pi files have this shape:
/// `{"type":"session","version":3,"id":"<uuid>","timestamp":"...","cwd":"..."}`
fn parse_pi_meta(line: &str) -> Option<(String, Option<String>)> {
    let v: serde_json::Value = serde_json::from_str(line).ok()?;
    if v.get("type").and_then(|t| t.as_str()) != Some("session") {
        return None;
    }
    let id = v.get("id")?.as_str()?.trim();
    if id.is_empty() {
        return None;
    }
    let cwd = v.get("cwd").and_then(|c| c.as_str()).map(|s| s.to_string());
    Some((id.to_string(), cwd))
}

/// Reads and parses the first line of a Pi session file.
fn read_pi_meta(path: &Path) -> Option<(String, Option<String>)> {
    let file = std::fs::File::open(path).ok()?;
    let mut reader = std::io::BufReader::new(file);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    parse_pi_meta(&line)
}

/// How many opening lines of an OMP session file may precede its `session` header.
///
/// OMP writes a padded `title` record first so the title can later be rewritten in place, which puts the header
/// on the second line. A small window absorbs any further preamble a future version adds without reading whole
/// files during a scan.
const OMP_META_SCAN_LINES: usize = 8;

/// Reads and parses an OMP session file's header, which the same shape as Pi's but not necessarily on line one.
fn read_omp_meta(path: &Path) -> Option<(String, Option<String>)> {
    let file = std::fs::File::open(path).ok()?;
    let reader = std::io::BufReader::new(file);
    reader
        .lines()
        .take(OMP_META_SCAN_LINES)
        .map_while(Result::ok)
        .find_map(|line| parse_pi_meta(&line))
}

/// Extracts the first genuine user message from a Codex rollout.
///
/// Accepts only `event_msg.payload.type == "user_message"`; the first user-role response_item is usually injected
/// environment context and cannot be a title. Codex writes user_message at submission, making this earlier and more
/// reliable than waiting for agent-turn-complete notification.
#[cfg(test)]
fn read_first_codex_user_prompt(path: &Path) -> Option<String> {
    let file = compressed::open(path, 0).ok()?;
    for line in std::io::BufReader::new(file).lines().map_while(Result::ok) {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(&line) else {
            continue;
        };
        if v.get("type").and_then(|t| t.as_str()) != Some("event_msg")
            || v.pointer("/payload/type").and_then(|t| t.as_str()) != Some("user_message")
        {
            continue;
        }
        let Some(message) = v
            .pointer("/payload/message")
            .and_then(|message| message.as_str())
            .map(str::trim)
        else {
            continue;
        };
        if !message.is_empty() {
            return Some(message.to_string());
        }
    }
    None
}

/// Finds a rollout created after launch with a matching cwd under `codex_home/sessions` and returns its session ID.
///
/// `since` allows a two-second mtime margin because Codex writes session_meta at startup. A provided cwd must
/// match through `same_dir`; without it, choose the newest candidate. Candidates are searched newest-first.
fn capture_codex_candidates(
    codex_home: &Path,
    cwd: Option<&str>,
    since: SystemTime,
) -> Vec<String> {
    let sessions = codex_home.join("sessions");
    let threshold = since.checked_sub(Duration::from_secs(2)).unwrap_or(since);

    // Collect (mtime, path) candidates named rollout-* at or after the threshold.
    let mut cands: Vec<(SystemTime, PathBuf)> = walk_jsonl(&sessions)
        .into_iter()
        .filter(|p| {
            p.file_name()
                .and_then(|s| s.to_str())
                .is_some_and(|n| n.starts_with("rollout-"))
        })
        .filter_map(|p| {
            let mtime = std::fs::metadata(&p).ok()?.modified().ok()?;
            (mtime >= threshold).then_some((mtime, p))
        })
        .collect();
    cands.sort_by_key(|c| std::cmp::Reverse(c.0)); // Newest mtime first.

    let mut matches = Vec::new();
    for (_, path) in cands {
        let Some(meta) = read_rollout_meta(&path) else {
            continue;
        };
        // Internal helper threads (title generation, subagent review) share the cwd and are written
        // more recently than the foreground conversation; without this filter a scan could bind one.
        if !meta.user_thread {
            continue;
        }
        match cwd {
            Some(want) => {
                if meta.cwd.as_deref().is_some_and(|c| same_dir(want, c)) {
                    matches.push(meta.id);
                }
                // Skip a candidate whose cwd does not match the requested directory.
            }
            None => matches.push(meta.id),
        }
    }
    matches
}

/// Newest matching Codex session captured since `since`, or None. Test-only: production capture goes
/// through `spawn_codex_capture`, which polls candidates while the agent starts up.
#[cfg(test)]
fn capture_codex_session(
    codex_home: &Path,
    cwd: Option<&str>,
    since: SystemTime,
) -> Option<String> {
    capture_codex_candidates(codex_home, cwd, since)
        .into_iter()
        .next()
}

// Pi capture.

fn capture_pi_candidates(
    pi_home: &Path,
    cwd: Option<&str>,
    since: SystemTime,
    newest_first: bool,
) -> Vec<String> {
    capture_pi_family_candidates(pi_home, cwd, since, newest_first, read_pi_meta)
}

/// Shared scan for the Pi session layout, which OMP inherited: `<root>/sessions/<cwd-dir>/<ts>_<uuid>.jsonl`
/// with a JSON header naming the session ID and cwd. `read_meta` is the only difference between the two, since
/// OMP does not keep its header on the first line.
fn capture_pi_family_candidates(
    pi_home: &Path,
    cwd: Option<&str>,
    since: SystemTime,
    newest_first: bool,
    read_meta: fn(&Path) -> Option<(String, Option<String>)>,
) -> Vec<String> {
    let sessions = pi_home.join("sessions");
    let threshold = since.checked_sub(Duration::from_secs(2)).unwrap_or(since);

    let mut cands: Vec<(SystemTime, PathBuf)> = walk_jsonl(&sessions)
        .into_iter()
        .filter_map(|p| {
            let mtime = std::fs::metadata(&p).ok()?.modified().ok()?;
            (mtime >= threshold).then_some((mtime, p))
        })
        .collect();
    if newest_first {
        cands.sort_by_key(|c| std::cmp::Reverse(c.0));
    } else {
        cands.sort_by_key(|c| c.0);
    }

    let mut matches = Vec::new();
    for (_, path) in cands {
        let Some((id, meta_cwd)) = read_meta(&path) else {
            continue;
        };
        match cwd {
            Some(want) => {
                if meta_cwd.as_deref().is_some_and(|c| same_dir(want, c)) {
                    matches.push(id);
                }
            }
            None => matches.push(id),
        }
    }
    matches
}

/// Repairs legacy Pi sessions before launch by preferring the oldest candidate, avoiding a newer empty reopen.
pub fn capture_pi_session_candidates_oldest_first_since(
    cwd: Option<&str>,
    since: SystemTime,
) -> Vec<String> {
    let Some(home) = pi_home() else {
        return Vec::new();
    };
    capture_pi_candidates(&home, cwd, since, false)
}

/// Lists Codex rollouts newest-first for account usage fallback when a session ID is missing or invalid.
pub fn codex_rollout_paths_newest_first() -> Vec<PathBuf> {
    let Some(sessions) = codex_home().map(|h| h.join("sessions")) else {
        return Vec::new();
    };
    let mut files: Vec<(SystemTime, PathBuf)> = walk_jsonl(&sessions)
        .into_iter()
        .filter(|p| {
            p.file_name()
                .and_then(|s| s.to_str())
                .is_some_and(|n| n.starts_with("rollout-"))
        })
        .filter_map(|p| {
            let mtime = std::fs::metadata(&p).ok()?.modified().ok()?;
            Some((mtime, p))
        })
        .collect();
    files.sort_by_key(|c| std::cmp::Reverse(c.0));
    files.into_iter().map(|(_, p)| p).collect()
}

/// Waits for a Codex rollout, returning its ID on match or None when the PTY ends.
///
/// Codex creates sessions lazily only when the first message is submitted, so a short fixed timeout would miss users
/// who pause at the prompt. Tie polling to PTY lifetime instead. Each pass offers matching new candidates newest-first
/// to atomic `try_claim`, which succeeds only if the target remains unbound and another session has not claimed the ID.
/// If the newest is taken, older candidates are tried to prevent cross-wiring. Polling ends with the PTY.
fn wait_for_codex_session(
    codex_home: &Path,
    cwd: Option<&str>,
    since: SystemTime,
    mut is_running: impl FnMut() -> bool,
    mut sleep: impl FnMut(Duration),
    mut try_claim: impl FnMut(&str) -> bool,
) -> bool {
    loop {
        // Scan before checking liveness so an ID written just before PTY shutdown can still be captured.
        for id in capture_codex_candidates(codex_home, cwd, since) {
            if try_claim(&id) {
                return true;
            }
        }
        if !is_running() {
            return false;
        }
        sleep(Duration::from_millis(300));
    }
}

/// Waits for a Pi or OMP session file, returning its ID on match or None when the PTY ends.
fn wait_for_pi_session(
    pi_home: &Path,
    cwd: Option<&str>,
    since: SystemTime,
    read_meta: fn(&Path) -> Option<(String, Option<String>)>,
    mut is_running: impl FnMut() -> bool,
    mut sleep: impl FnMut(Duration),
    mut try_claim: impl FnMut(&str) -> bool,
) -> bool {
    loop {
        for id in capture_pi_family_candidates(pi_home, cwd, since, true, read_meta) {
            if try_claim(&id) {
                return true;
            }
        }
        if !is_running() {
            return false;
        }
        sleep(Duration::from_millis(300));
    }
}

/// Captures and stores an ID in the background for legacy Codex without lifecycle hooks, enabling later as-is resume.
///
/// This compatibility path captures IDs only and **never renames from a scanned rollout**. With concurrent Codex
/// sessions in one cwd, mtime/cwd cannot prove ownership; the old rename path could assign a neighboring title even
/// after hooks later corrected the ID. Modern Codex reports ID and prompt with an exact VelaTerm SID and skips this scan.
pub fn spawn_codex_capture(app: AppCtx, vlx_sid: String, cwd: Option<String>, pid: u32) {
    let since = SystemTime::now();
    std::thread::spawn(move || {
        // Normal resume retains its thread ID and must not be overwritten by cwd scanning. Capture only first launch
        // or fork_pending, where the current ID is merely a source anchor.
        let should_capture = app
            .db()
            .conn
            .lock()
            .ok()
            .and_then(|conn| {
                let existing = repo::get_agent_session_id(&conn, &vlx_sid).ok()?;
                let fork_pending = repo::get_fork_pending(&conn, &vlx_sid).ok()?;
                Some(existing.is_none() || fork_pending)
            })
            .unwrap_or(false);
        if !should_capture {
            return;
        }
        let Some(home) = codex_home() else {
            return;
        };
        // Without an explicit cwd, use the shell process's actual cwd where Codex launched.
        let effective_cwd = cwd.or_else(|| crate::pty::manager::process_cwd(pid));

        let claimed = wait_for_codex_session(
            &home,
            effective_cwd.as_deref(),
            since,
            || app.pty().is_running(&vlx_sid),
            std::thread::sleep,
            |id| {
                let db = app.db();
                let did_claim = match db.conn.lock() {
                    Ok(conn) => repo::claim_codex_session_id(&conn, &vlx_sid, id).unwrap_or(false),
                    Err(_) => false,
                };
                did_claim
            },
        );
        // Broadcast tree reload only after atomic claim because frontend Fork/Export availability depends on
        // agentSessionId. Newest-first claiming falls back to older candidates already not owned by another session.
        if claimed {
            app.emit(crate::host::TREE_CHANGED, ());
        }
    });
}

/// Recovers a Pi or OMP session ID from disk when the extension fails to report it.
///
/// `kind` must be `SessionKind::Pi` or `SessionKind::Omp`; anything else returns without scanning, because only
/// those two use this on-disk layout.
pub fn spawn_pi_capture(
    app: AppCtx,
    vlx_sid: String,
    cwd: Option<String>,
    pid: u32,
    should_capture: bool,
    kind: SessionKind,
) {
    let since = SystemTime::now();
    std::thread::spawn(move || {
        if !should_capture {
            return;
        }
        let (root, read_meta): (Option<PathBuf>, fn(&Path) -> Option<(String, Option<String>)>) =
            match kind {
                SessionKind::Pi => (pi_home(), read_pi_meta),
                SessionKind::Omp => (omp_home(), read_omp_meta),
                _ => return,
            };
        let Some(home) = root else {
            return;
        };
        let effective_cwd = cwd.or_else(|| crate::pty::manager::process_cwd(pid));

        let claimed = wait_for_pi_session(
            &home,
            effective_cwd.as_deref(),
            since,
            read_meta,
            || app.pty().is_running(&vlx_sid),
            std::thread::sleep,
            |id| {
                let db = app.db();
                match db.conn.lock() {
                    Ok(conn) => {
                        repo::claim_agent_session_id(&conn, &vlx_sid, id, kind).unwrap_or(false)
                    }
                    Err(_) => false,
                }
            },
        );
        if claimed {
            app.emit(crate::host::TREE_CHANGED, ());
        }
    });
}

/// Outcome of a Codex notify `thread-id` callback.
pub struct CodexCallback {
    /// The ID resolves to a foreground conversation rollout and may own this session. An internal
    /// helper thread's rollout fails this check even though the file itself exists.
    pub verified: bool,
    /// The stored value changed; callers broadcast a tree reload only then.
    pub changed: bool,
}

/// Persist a Codex callback only after its ID is confirmed by the rollout metadata.
/// Notify payload IDs are not necessarily durable thread IDs. An unverified callback must
/// neither overwrite a captured anchor nor finish a pending fork. A later hook can retry
/// after Codex has flushed the rollout.
pub fn store_codex_callback_id(
    conn: &rusqlite::Connection,
    sid: &str,
    id: &str,
) -> Result<CodexCallback, String> {
    let Some(home) = codex_home() else {
        return Ok(CodexCallback {
            verified: false,
            changed: false,
        });
    };
    store_codex_callback_id_in(conn, sid, id, &home.join("sessions"))
}

fn store_codex_callback_id_in(
    conn: &rusqlite::Connection,
    sid: &str,
    id: &str,
    sessions: &Path,
) -> Result<CodexCallback, String> {
    let unverified = || CodexCallback {
        verified: false,
        changed: false,
    };
    let Some(path) = find_codex_rollout_in(sessions, id) else {
        return Ok(unverified());
    };
    let Some(meta) = read_rollout_meta(&path) else {
        return Ok(unverified());
    };
    if meta.id != id || !meta.user_thread {
        return Ok(unverified());
    }
    if repo::get_fork_pending(conn, sid)?
        && repo::get_agent_session_id(conn, sid)?.as_deref() == Some(id)
    {
        return Ok(CodexCallback {
            verified: true,
            changed: false,
        });
    }
    let changed = repo::set_agent_session_id(conn, sid, id, SessionKind::Codex)?;
    Ok(CodexCallback {
        verified: true,
        changed,
    })
}

/// Both desktop and remote PTYs must preserve a failed Codex resume instead of
/// silently launching an empty conversation. Other agents retain their existing policy.
pub fn checked_resume_id(kind: SessionKind, id: Option<String>) -> Result<Option<String>, String> {
    let missing = id.as_deref().is_some_and(|id| confirmed_missing(kind, id));
    resume_id_after_check(kind, id, missing)
}

fn resume_id_after_check(
    kind: SessionKind,
    id: Option<String>,
    missing: bool,
) -> Result<Option<String>, String> {
    if missing {
        if kind == SessionKind::Codex {
            return Err("Cannot restore the saved Codex conversation: its history file was not found. The saved session ID has been preserved. Restore the original history or explicitly create a new session.".to_string());
        }
        return Ok(None);
    }
    Ok(id)
}

// Pre-resume existence verification.

/// Droid's sessions root: `~/.factory/sessions`.
fn droid_sessions_root() -> Option<std::path::PathBuf> {
    crate::host::home_dir().map(|h| h.join(".factory").join("sessions"))
}

/// Whether no folder under Droid's sessions root holds `<id>.jsonl`. An unreadable root cannot prove absence.
pub(crate) fn droid_session_missing(id: &str) -> bool {
    droid_session_missing_in(droid_sessions_root().as_deref(), id)
}

fn droid_session_missing_in(root: Option<&std::path::Path>, id: &str) -> bool {
    let Some(root) = root.filter(|r| r.is_dir()) else { return false };
    let Ok(entries) = std::fs::read_dir(root) else { return false };
    !entries.flatten().any(|folder| folder.path().join(format!("{id}.jsonl")).is_file())
}

/// Whether a conversation is **confirmed absent**. Only true triggers fallback to a fresh launch.
///
/// Best-effort semantics: absence requires an accessible root with no matching file. An inaccessible root cannot be
/// verified and returns false so resume is still attempted.
pub fn confirmed_missing(kind: SessionKind, id: &str) -> bool {
    match kind {
        SessionKind::Claude => {
            let Some(projects) = claude_home().map(|h| h.join("projects")) else {
                return false;
            };
            if !projects.is_dir() {
                return false; // Cannot verify; do not claim absence.
            }
            !claude_transcript_exists(&projects, id)
        }
        SessionKind::Codex => {
            let Some(sessions) = codex_home().map(|h| h.join("sessions")) else {
                return false;
            };
            if !sessions.is_dir() {
                return false;
            }
            !codex_rollout_exists(&sessions, id)
        }
        // OpenCode stores sessions internally, so probe the ID directly with `opencode export <id>`.
        // Absence is claimed only on the explicit "Session not found" signal; anything else attempts resume.
        SessionKind::Opencode => opencode_session_missing(id),
        // Copilot never needs absence fallback: an unknown resume UUID starts a new session under that UUID.
        SessionKind::Copilot => false,
        // Cline stores sessions in internal SQLite. Do not verify or downgrade initially; if invalid IDs prove to
        // hang or loop, add `cline history` verification analogous to OpenCode.
        // Antigravity storage is undocumented, so do not verify or downgrade until invalid-ID behavior is tested.
        SessionKind::Antigravity => false,
        SessionKind::Cline => false,
        // Crush uses an internal database. Do not verify initially; if invalid IDs hang or repeatedly error, add
        // session-list verification analogous to OpenCode.
        SessionKind::Crush => false,
        SessionKind::Deepseek => opencode_session_missing(id),
        // Kimi Code manages internal storage; let `--session` handle IDs when reliable verification is unavailable.
        SessionKind::Kimi => false,
        // Droid writes `<id>.jsonl` under `~/.factory/sessions/<folder>/`, so a readable sessions root with no
        // such file means the conversation is gone and a fresh session starts instead of a failing `-r`.
        SessionKind::Droid => droid_session_missing(id),
        // Amp keeps threads on its server, so there is no local file to verify; never downgrade a resume.
        SessionKind::Amp => false,
        // ZCode keeps sessions in SQLite under ~/.zcode/cli/db. An unknown or soft-deleted ID fails only once its
        // server is asked to open it, so confirm absence from a readable database and start a new session instead.
        SessionKind::Zcode => crate::agent::zcode::session_missing(id),
        // Kiro keeps sessions in a SQLite database under ~/.kiro with no flat files to scan. Never downgrade;
        // whether a stale `--resume-id` hangs is still unverified on a real machine.
        SessionKind::Kiro => false,
        // Grok stores one session tree under ~/.grok/sessions. Confirm absence only when the root is readable;
        // a missing seeded UUID then launches with --session-id instead of attempting --resume.
        SessionKind::Grok => {
            let Some(home) = grok_home() else {
                return false;
            };
            let sessions = home.join("sessions");
            if !sessions.is_dir() {
                return true;
            }
            find_grok_updates_in(&sessions, id).is_none()
        }
        // Zoo creates one task directory per UUID and VelaTerm uses its own session UUID as task ID. Confirm absence
        // only when the tasks directory is readable and target missing, so launch uses --create-with-session-id.
        SessionKind::Zoo => {
            let Some(home) = crate::host::home_dir() else {
                return false;
            };
            let tasks = home
                .join(".vscode-mock")
                .join("global-storage")
                .join("tasks");
            if !tasks.is_dir() {
                return true;
            }
            !tasks.join(id).is_dir()
        }
        // Cursor stores chats at `~/.cursor/chats/<md5(cwd)>/<chatId>/`. Avoid depending on its cwd hash by scanning
        // one level for `chats/*/<id>`.
        SessionKind::Cursor => {
            let Some(chats) = cursor_home().map(|h| h.join("chats")) else {
                return false;
            };
            if !chats.is_dir() {
                return false; // Cannot verify; do not claim absence.
            }
            !cursor_chat_exists(&chats, id)
        }
        // Pi session filenames end with the resume UUID under cwd-specific directories. As with Codex, claim absence
        // only when the sessions root is readable and no JSONL filename contains the ID.
        SessionKind::Pi => {
            let Some(sessions) = pi_home().map(|h| h.join("sessions")) else {
                return false;
            };
            if !sessions.is_dir() {
                return false;
            }
            !pi_session_exists(&sessions, id)
        }
        // OMP inherited Pi's filename layout, so the same UUID-in-filename check applies under `~/.omp/agent`.
        SessionKind::Omp => {
            let Some(sessions) = omp_home().map(|h| h.join("sessions")) else {
                return false;
            };
            if !sessions.is_dir() {
                return false;
            }
            !pi_session_exists(&sessions, id)
        }
        SessionKind::Terminal => false,
        // Browser nodes have no agent conversation or resume semantics.
        SessionKind::Browser => false,
    }
}

fn grok_home() -> Option<std::path::PathBuf> {
    if let Some(home) = std::env::var_os("GROK_HOME") {
        return Some(home.into());
    }
    crate::host::home_dir().map(|home| home.join(".grok"))
}

/// Locate Grok's authoritative ACP update stream at
/// `~/.grok/sessions/<encoded-cwd>/<session-id>/updates.jsonl`.
pub fn find_grok_updates(id: &str) -> Option<std::path::PathBuf> {
    let sessions = grok_home()?.join("sessions");
    find_grok_updates_in(&sessions, id)
}

/// The working directory Grok filed a session under, decoded from its `<encoded-cwd>` directory.
/// Grok looks a session up by the exact cwd text it was created with, so `C:/a` and `C:\a` are different
/// directories; reopening must send that same text rather than whatever spelling VelaTerm stored.
pub fn grok_session_cwd(id: &str) -> Option<String> {
    let updates = find_grok_updates(id)?;
    let group = updates.parent()?.parent()?.file_name()?.to_str()?;
    percent_decode(group).filter(|cwd| !cwd.is_empty())
}

/// Decode `%XX` escapes; `None` for a malformed escape or a result that is not UTF-8.
fn percent_decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).ok()
}

fn find_grok_updates_in(sessions: &std::path::Path, id: &str) -> Option<std::path::PathBuf> {
    if id.is_empty() || id.contains(['/', '\\']) {
        return None;
    }
    for group in std::fs::read_dir(sessions).ok()?.flatten() {
        if !group.path().is_dir() {
            continue;
        }
        let updates = group.path().join(id).join("updates.jsonl");
        if updates.is_file() {
            return Some(updates);
        }
    }
    None
}

/// Whether OpenCode reports the session ID as absent.
///
/// `opencode session list` cannot answer this: it only lists sessions belonging to the current working directory,
/// and the desktop app runs with the launcher's directory (`/` on macOS), so every ID looked absent and every
/// resume silently started an empty session. `opencode export <id>` looks the ID up directly, independent of the
/// working directory: exit 0 when it exists, exit 1 with `Session not found` when it does not.
///
/// Absence is claimed only on that explicit message. A missing binary, an older build without `export`, a locked
/// database, or any other failure leaves the answer unknown and resume proceeds; a genuinely stale ID then fails
/// fast on OpenCode's own side. Stdout is discarded because export writes the whole conversation as JSON.
fn opencode_session_missing(id: &str) -> bool {
    if id.is_empty() {
        return false;
    }
    if let Ok(exists)=crate::agent::opencode_store::session_exists(id) {return !exists;}
    let Ok(output) = crate::host::command("opencode")
        .args(["export", id])
        .env("NO_COLOR", "1")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::piped())
        .stdin(std::process::Stdio::null())
        .output()
    else {
        return false;
    };
    if output.status.success() {
        return false;
    }
    opencode_reports_not_found(&String::from_utf8_lossy(&output.stderr))
}

/// Whether OpenCode's stderr carries its "Session not found" error, ignoring ANSI styling around it.
fn opencode_reports_not_found(stderr: &str) -> bool {
    stderr.to_ascii_lowercase().contains("session not found")
}

/// Whether `projects/*/<id>.jsonl` exists for a Claude transcript named by session ID.
fn claude_transcript_exists(projects: &Path, id: &str) -> bool {
    find_claude_transcript_in(projects, id).is_some()
}

/// Whether sessions contains a rollout filename with `<id>`, such as `rollout-<ts>-<id>.jsonl`.
fn codex_rollout_exists(sessions: &Path, id: &str) -> bool {
    find_codex_rollout_in(sessions, id).is_some()
}

/// Whether sessions contains a Pi JSONL filename with the resume UUID, across cwd-specific subdirectories.
fn pi_session_exists(sessions: &Path, id: &str) -> bool {
    find_pi_in(sessions, id).is_some()
}

/// Whether `chats/*/<id>` exists for Cursor's `<cwd-hash>/<chatId>/` layout.
fn cursor_chat_exists(chats: &Path, id: &str) -> bool {
    let Ok(entries) = std::fs::read_dir(chats) else {
        return false;
    };
    entries.flatten().any(|e| e.path().join(id).is_dir())
}

/// Finds the first Claude transcript `*/<id>.jsonl` below a projects root.
fn find_claude_transcript_in(projects: &Path, id: &str) -> Option<PathBuf> {
    let target = format!("{id}.jsonl");
    for e in std::fs::read_dir(projects).ok()?.flatten() {
        let p = e.path().join(&target);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

/// Prefer the writable recording during compression or reactivation.
fn find_codex_rollout_in(sessions: &Path, id: &str) -> Option<PathBuf> {
    walk_recordings(sessions, true).into_iter()
        .filter(|p| p.file_name().and_then(|s| s.to_str()).is_some_and(|n| n.contains(id)))
        .min_by_key(|p| compressed::is_archive(p))
}

fn find_pi_in(sessions: &Path, id: &str) -> Option<PathBuf> {
    walk_jsonl(sessions).into_iter().find(|p| {
        p.file_name()
            .and_then(|s| s.to_str())
            .is_some_and(|n| n.contains(id))
    })
}

/// Locates `~/.claude/projects/*/<id>.jsonl` for archive transcript rendering; returns None if deleted or remote.
pub fn find_claude_transcript(id: &str) -> Option<PathBuf> {
    let projects = claude_home()?.join("projects");
    find_claude_transcript_in(&projects, id)
}

/// Read a Claude transcript reduced to the branch the agent itself still follows.
///
/// A rewind removes nothing from the file. It appends a `last-prompt` marker naming the new leaf, and the
/// next message hangs off an earlier parent, so a linear read shows every abandoned turn as if it still
/// counted. `--resume` walks `parentUuid` from the leaf instead; reading the same way keeps the session
/// view, export, search, and rewind targets in step with what the agent remembers.
pub(crate) fn read_claude_transcript(id: &str) -> Result<String, String> {
    let path = find_claude_transcript(id).ok_or("Claude transcript file not found")?;
    let content = crate::agent::history_store::compat::read_path(&path)?;
    Ok(claude_active_branch(&content))
}

/// The state directory Pi or OMP owns: sessions live under `sessions/`, and the model catalogue the CLI
/// caches beside it is what supplies a model's context window. Returns None for any other kind.
pub(crate) fn pi_agent_home(kind: SessionKind) -> Option<PathBuf> {
    match kind {
        SessionKind::Pi => pi_home(),
        SessionKind::Omp => omp_home(),
        _ => None,
    }
}

/// Locates the Pi or OMP session file whose name carries the native session id.
///
/// Both store sessions as `<home>/sessions/<cwd-dir>/<timestamp>_<id>.jsonl`; the cwd directory differs in
/// shape between them but the id in the file name does not, so the same walk works for both.
pub(crate) fn find_pi_session(kind: SessionKind, id: &str) -> Option<PathBuf> {
    let home = pi_agent_home(kind)?;
    find_pi_in(&home.join("sessions"), id)
}

/// The entries on a Pi or OMP recording's active branch, oldest first.
///
/// Both record an append-only tree rather than a log: each entry carries `id` and `parentId`, and a fork or
/// `/tree` jump appends new entries under an earlier parent, so a flat read would count abandoned turns as
/// if they still existed. The active branch is the chain from the last entry carrying an id back to the root.
pub(crate) fn pi_active_branch(content: &str) -> Vec<serde_json::Value> {
    let entries: Vec<serde_json::Value> = content
        .lines()
        .filter_map(|line| serde_json::from_str(line).ok())
        .collect();
    let by_id: HashMap<&str, &serde_json::Value> = entries
        .iter()
        .filter_map(|entry| Some((entry.get("id")?.as_str()?, entry)))
        .collect();
    let mut last_id: Option<&str> = None;
    for entry in &entries {
        if let Some(id) = entry.get("id").and_then(serde_json::Value::as_str) {
            last_id = Some(id);
        }
    }
    let mut branch: Vec<serde_json::Value> = Vec::new();
    let mut cursor = last_id;
    let mut guard = 0usize;
    while let Some(id) = cursor {
        guard += 1;
        if guard > 100_000 {
            break;
        }
        let Some(entry) = by_id.get(id) else {
            break;
        };
        branch.push((*entry).clone());
        cursor = entry.get("parentId").and_then(serde_json::Value::as_str);
    }
    branch.reverse();
    branch
}

/// Read a Pi or OMP session recording. Branch selection happens in the parser, which sees the tree.
pub(crate) fn read_pi_transcript(kind: SessionKind, id: &str) -> Result<String, String> {
    let path = find_pi_session(kind, id)
        .ok_or("The agent's session recording could not be found")?;
    crate::agent::history_store::compat::read_path(&path)
}

/// Keep only the lines on the active branch of a Claude transcript tree.
///
/// Chain nodes are the lines carrying both `uuid` and `parentUuid` (user, assistant, attachment, system).
/// The leaf is the last of them, unless a later `last-prompt` marker with `rewound` moved it: that marker
/// names the message the conversation now ends at, or nothing at all when the rewind removed the first
/// message. A compaction restarts the chain in the file — its `parentUuid` is null and the message the
/// conversation continued from is named by `logicalParentUuid` — and that link is followed, so the turns
/// from before the summary stay on the branch instead of reading the compaction as the conversation start.
/// Every other line — file-history snapshots, mode changes, the markers themselves — stays in place; the
/// parsers already ignore them. Content without chain nodes is returned unchanged.
pub(crate) fn claude_active_branch(content: &str) -> String {
    struct Node {
        uuid: String,
        parent: Option<String>,
    }
    let mut nodes: Vec<Option<Node>> = Vec::new();
    let mut leaf: Option<Option<String>> = None;
    for line in content.lines() {
        let Ok(v) = serde_json::from_str::<serde_json::Value>(line) else {
            nodes.push(None);
            continue;
        };
        let is_marker = v.get("type").and_then(serde_json::Value::as_str) == Some("last-prompt")
            && v.get("rewound").and_then(serde_json::Value::as_bool) == Some(true);
        if is_marker {
            leaf = Some(v.get("leafUuid").and_then(serde_json::Value::as_str).map(str::to_string));
            nodes.push(None);
            continue;
        }
        let node = match (v.get("uuid").and_then(serde_json::Value::as_str), v.get("parentUuid")) {
            (Some(uuid), Some(parent)) => {
                // A compaction boundary carries a null `parentUuid` so the file gets a new root; the
                // message the conversation really continued from is in `logicalParentUuid`. Following
                // that link keeps everything said before the summary on the branch.
                let parent = parent
                    .as_str()
                    .or_else(|| v.get("logicalParentUuid").and_then(serde_json::Value::as_str));
                Some(Node {
                    uuid: uuid.to_string(),
                    parent: parent.map(str::to_string),
                })
            }
            _ => None,
        };
        if let Some(node) = &node {
            leaf = Some(Some(node.uuid.clone()));
        }
        nodes.push(node);
    }
    let Some(leaf) = leaf else {
        return content.to_string();
    };

    let parents: std::collections::HashMap<&str, Option<&str>> = nodes
        .iter()
        .flatten()
        .map(|node| (node.uuid.as_str(), node.parent.as_deref()))
        .collect();
    let mut active: HashSet<&str> = HashSet::new();
    let mut cursor = leaf.as_deref();
    while let Some(uuid) = cursor {
        if !active.insert(uuid) {
            break;
        }
        cursor = parents.get(uuid).copied().flatten();
    }

    content
        .lines()
        .zip(&nodes)
        .filter(|(_, node)| node.as_ref().is_none_or(|node| active.contains(node.uuid.as_str())))
        .map(|(line, _)| line)
        .collect::<Vec<_>>()
        .join("\n")
}

/// Locates a Codex rollout by agent session ID under `~/.codex/sessions`.
pub fn find_codex_rollout(id: &str) -> Option<PathBuf> {
    let sessions = codex_home()?.join("sessions");
    find_codex_rollout_in(&sessions, id)
}

/// Read the logical Codex rollout, following paginated fork ancestry.
///
/// A `thread/fork` rollout stores only its own suffix. The preceding turns remain in the parent file and
/// are referenced by `session_meta.payload.history_base`; reading only the child therefore makes the view,
/// export, and rewind targets lose everything before the fork after a process restart.
pub(crate) fn read_codex_rollout_chain(id: &str) -> Result<(PathBuf, String), String> {
    let sessions = codex_home()
        .ok_or("Codex home directory not found")?
        .join("sessions");
    read_codex_rollout_chain_in(&sessions, id)
}

fn read_codex_rollout_chain_in(sessions: &Path, id: &str) -> Result<(PathBuf, String), String> {
    let path = find_codex_rollout_in(sessions, id).ok_or("Codex rollout file not found")?;
    let resolved=crate::agent::history_store::source::resolve_codex(id,&|id|find_codex_rollout_in(sessions,id))?;
    if let Some(error)=resolved.error {return Err(error);}
    let content=crate::agent::history_store::compat::read_segments(&resolved.segments)?;
    Ok((path,content))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// Newest candidate for a cwd. Only these tests want a single ID; production callers take the
    /// full oldest-first list from `capture_pi_session_candidates_oldest_first_since`.
    fn capture_pi_session(pi_home: &Path, cwd: Option<&str>, since: SystemTime) -> Option<String> {
        capture_pi_candidates(pi_home, cwd, since, true)
            .into_iter()
            .next()
    }

    fn write_file(path: &Path, contents: &str) {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).unwrap();
        }
        let mut f = std::fs::File::create(path).unwrap();
        f.write_all(contents.as_bytes()).unwrap();
    }

    #[test]
    fn codex_callbacks_preserve_durable_anchor_and_pending_fork() {
        let root = std::env::temp_dir().join(format!("vlx-callback-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&root).unwrap();
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        conn.execute_batch(crate::db::schema::SCHEMA).unwrap();
        let project = repo::import_project(&conn, root.to_str().unwrap()).unwrap();
        let session = repo::create_session(
            &conn,
            &project.id,
            None,
            "Codex",
            SessionKind::Codex,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let original = "01a07b86-ce52-76f2-85d5-d1369f8eade5";
        let invalid = "01a07bee-a3a1-7e11-9d5f-3e8cac82c87e";
        let write_rollout = |id: &str, metadata_id: &str| {
            write_file(
                &root.join(format!("rollout-test-{id}.jsonl")),
                &serde_json::json!({"type":"session_meta","payload":{"id":metadata_id}})
                    .to_string(),
            );
        };
        // A callback arriving before the file is flushed cannot establish an invalid anchor.
        let store = |sid: &str, id: &str| store_codex_callback_id_in(&conn, sid, id, &root).unwrap();
        assert!(!store(&session.id, invalid).changed);
        assert_eq!(
            repo::get_agent_session_id(&conn, &session.id).unwrap(),
            None
        );
        write_rollout(original, original);
        assert!(store(&session.id, original).changed);
        assert!(store(&session.id, original).verified);
        assert!(!store(&session.id, invalid).changed);
        // A filename match alone is insufficient; the persisted metadata must agree.
        write_rollout(invalid, original);
        assert!(!store(&session.id, invalid).verified);
        assert!(!store(&session.id, &original[..8]).verified);
        assert_eq!(
            repo::get_agent_session_id(&conn, &session.id)
                .unwrap()
                .as_deref(),
            Some(original)
        );

        let fork = repo::fork_session(&conn, &session.id).unwrap();
        assert!(!store(&fork.id, original).changed);
        assert!(!store(&fork.id, invalid).changed);
        assert!(repo::get_fork_pending(&conn, &fork.id).unwrap());
        let fork_id = "01a07c5f-e50d-7e21-88b0-4029824043eb";
        write_rollout(fork_id, fork_id);
        assert!(store(&fork.id, fork_id).changed);
        assert!(!repo::get_fork_pending(&conn, &fork.id).unwrap());
        assert_eq!(
            repo::get_agent_session_id(&conn, &session.id)
                .unwrap()
                .as_deref(),
            Some(original)
        );
        // An explicit new conversation may replace an anchor when it has real persisted history.
        let new_id = "01a07ad4-20d7-7e31-ba9a-f6abc6e3133a";
        write_rollout(new_id, new_id);
        assert!(store(&session.id, new_id).changed);
        // An internal helper thread (for example a guardian review) has a durable rollout of its own
        // and must never take ownership back from the real conversation.
        let helper = "01a07c9a-1111-7e21-88b0-4029824043eb";
        write_file(
            &root.join(format!("rollout-test-{helper}.jsonl")),
            &serde_json::json!({
                "type": "session_meta",
                "payload": {
                    "id": helper,
                    "cwd": root.to_string_lossy(),
                    "thread_source": "subagent",
                    "source": {"subagent": {"thread_spawn": {}}},
                },
            })
            .to_string(),
        );
        assert!(!store(&session.id, helper).verified);
        assert_eq!(
            repo::get_agent_session_id(&conn, &session.id)
                .unwrap()
                .as_deref(),
            Some(new_id)
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn codex_missing_resume_is_an_error_but_new_and_unverified_launches_are_allowed() {
        assert!(resume_id_after_check(SessionKind::Codex, Some("saved".into()), true).is_err());
        assert_eq!(
            resume_id_after_check(SessionKind::Codex, None, false).unwrap(),
            None
        );
        assert_eq!(
            resume_id_after_check(SessionKind::Codex, Some("saved".into()), false).unwrap(),
            Some("saved".into())
        );
        assert_eq!(
            resume_id_after_check(SessionKind::Pi, Some("saved".into()), true).unwrap(),
            None
        );
    }

    fn branch_texts(content: &str) -> Vec<String> {
        claude_active_branch(content)
            .lines()
            .filter_map(|line| serde_json::from_str::<serde_json::Value>(line).ok())
            .filter_map(|v| v.pointer("/message/content").and_then(|c| c.as_str()).map(str::to_string))
            .collect()
    }

    #[test]
    fn claude_active_branch_drops_turns_abandoned_by_a_rewind() {
        // Two turns, a rewind to the first, then a fresh turn hanging off the conversation start.
        let content = [
            r#"{"type":"file-history-snapshot","messageId":"u1"}"#,
            r#"{"type":"user","uuid":"u1","parentUuid":null,"message":{"role":"user","content":"first"}}"#,
            r#"{"type":"assistant","uuid":"a1","parentUuid":"u1","message":{"role":"assistant","content":"one"}}"#,
            r#"{"type":"user","uuid":"u2","parentUuid":"a1","message":{"role":"user","content":"second"}}"#,
            r#"{"type":"assistant","uuid":"a2","parentUuid":"u2","message":{"role":"assistant","content":"two"}}"#,
            r#"{"type":"last-prompt","leafUuid":null,"rewound":true}"#,
            r#"{"type":"user","uuid":"u3","parentUuid":null,"message":{"role":"user","content":"third"}}"#,
            r#"{"type":"assistant","uuid":"a3","parentUuid":"u3","message":{"role":"assistant","content":"three"}}"#,
        ]
        .join("\n");
        assert_eq!(branch_texts(&content), vec!["third", "three"]);
        assert_eq!(claude_active_branch(&content).lines().count(), 4, "markers and snapshots stay");
    }

    #[test]
    fn claude_active_branch_follows_a_rewind_marker_before_any_new_message() {
        // A rewind to the second turn with nothing sent afterwards: the file still ends on the old branch.
        let content = [
            r#"{"type":"user","uuid":"u1","parentUuid":null,"message":{"role":"user","content":"first"}}"#,
            r#"{"type":"assistant","uuid":"a1","parentUuid":"u1","message":{"role":"assistant","content":"one"}}"#,
            r#"{"type":"user","uuid":"u2","parentUuid":"a1","message":{"role":"user","content":"second"}}"#,
            r#"{"type":"assistant","uuid":"a2","parentUuid":"u2","message":{"role":"assistant","content":"two"}}"#,
            r#"{"type":"last-prompt","leafUuid":"a1","rewound":true}"#,
        ]
        .join("\n");
        assert_eq!(branch_texts(&content), vec!["first", "one"]);
    }

    #[test]
    fn claude_active_branch_keeps_a_linear_transcript_intact() {
        let content = [
            r#"{"type":"user","uuid":"u1","parentUuid":null,"message":{"role":"user","content":"first"}}"#,
            r#"{"type":"last-prompt","leafUuid":"u1"}"#,
            r#"{"type":"assistant","uuid":"a1","parentUuid":"u1","message":{"role":"assistant","content":"one"}}"#,
            r#"{"type":"summary","summary":"title","leafUuid":"a1"}"#,
        ]
        .join("\n");
        assert_eq!(claude_active_branch(&content), content);
        assert_eq!(claude_active_branch(""), "");
        assert_eq!(claude_active_branch("not json"), "not json");
    }

    #[test]
    fn claude_active_branch_keeps_turns_that_predate_a_compaction() {
        // Each compaction restarts the chain on disk; the boundary names the message its conversation
        // continued from, so everything before the summary stays on the branch.
        let content = [
            r#"{"type":"user","uuid":"u1","parentUuid":null,"message":{"role":"user","content":"first"}}"#,
            r#"{"type":"assistant","uuid":"a1","parentUuid":"u1","message":{"role":"assistant","content":"one"}}"#,
            r#"{"type":"system","subtype":"compact_boundary","uuid":"c1","parentUuid":null,"logicalParentUuid":"a1"}"#,
            r#"{"type":"user","uuid":"u2","parentUuid":"c1","message":{"role":"user","content":"summary"}}"#,
            r#"{"type":"assistant","uuid":"a2","parentUuid":"u2","message":{"role":"assistant","content":"two"}}"#,
            r#"{"type":"system","subtype":"compact_boundary","uuid":"c2","parentUuid":null,"logicalParentUuid":"a2"}"#,
            r#"{"type":"user","uuid":"u3","parentUuid":"c2","message":{"role":"user","content":"summary two"}}"#,
            r#"{"type":"assistant","uuid":"a3","parentUuid":"u3","message":{"role":"assistant","content":"three"}}"#,
        ]
        .join("\n");
        assert_eq!(branch_texts(&content), vec!["first", "one", "summary", "two", "summary two", "three"]);
    }

    #[test]
    fn claude_active_branch_still_drops_a_branch_a_compaction_abandoned() {
        // A rewind past the compaction moves the leaf onto the pre-compaction turns; the compacted
        // continuation hanging off the boundary is then the abandoned branch.
        let content = [
            r#"{"type":"user","uuid":"u1","parentUuid":null,"message":{"role":"user","content":"first"}}"#,
            r#"{"type":"assistant","uuid":"a1","parentUuid":"u1","message":{"role":"assistant","content":"one"}}"#,
            r#"{"type":"system","subtype":"compact_boundary","uuid":"c1","parentUuid":null,"logicalParentUuid":"a1"}"#,
            r#"{"type":"user","uuid":"u2","parentUuid":"c1","message":{"role":"user","content":"summary"}}"#,
            r#"{"type":"assistant","uuid":"a2","parentUuid":"u2","message":{"role":"assistant","content":"two"}}"#,
            r#"{"type":"last-prompt","leafUuid":"a1","rewound":true}"#,
            r#"{"type":"user","uuid":"u3","parentUuid":"a1","message":{"role":"user","content":"third"}}"#,
            r#"{"type":"assistant","uuid":"a3","parentUuid":"u3","message":{"role":"assistant","content":"three"}}"#,
        ]
        .join("\n");
        assert_eq!(branch_texts(&content), vec!["first", "one", "third", "three"]);
    }

    #[test]
    fn parse_rollout_meta_extracts_id_and_cwd() {
        let line = r#"{"timestamp":"t","type":"session_meta","payload":{"id":"uuid-1","cwd":"/private/tmp","source":"exec"}}"#;
        let meta = parse_rollout_meta(line).unwrap();
        assert_eq!(meta.id, "uuid-1");
        assert_eq!(meta.cwd.as_deref(), Some("/private/tmp"));
        assert!(meta.user_thread);
        // Older rollouts predate both fields and keep the permissive legacy behavior.
        let legacy =
            parse_rollout_meta(r#"{"type":"session_meta","payload":{"id":"uuid-2"}}"#).unwrap();
        assert!(legacy.user_thread);
        // Newer rollouts carry the authoritative thread kind.
        let subagent = parse_rollout_meta(
            r#"{"type":"session_meta","payload":{"id":"uuid-3","thread_source":"subagent"}}"#,
        )
        .unwrap();
        assert!(!subagent.user_thread);
        let feature = parse_rollout_meta(
            r#"{"type":"session_meta","payload":{"id":"uuid-4","thread_source":{"feature":"system"}}}"#,
        )
        .unwrap();
        assert!(!feature.user_thread);
        // Without thread_source, a structured source still identifies a helper thread.
        let guardian = parse_rollout_meta(
            r#"{"type":"session_meta","payload":{"id":"uuid-5","source":{"subagent":{"thread_spawn":{}}}}}"#,
        )
        .unwrap();
        assert!(!guardian.user_thread);
        // A non-session_meta line, such as a normal message, returns None.
        assert!(parse_rollout_meta(r#"{"type":"message","payload":{}}"#).is_none());
        // Missing ID returns None.
        assert!(parse_rollout_meta(r#"{"type":"session_meta","payload":{"cwd":"/x"}}"#).is_none());
        // Invalid JSON returns None.
        assert!(parse_rollout_meta("garbage").is_none());
    }

    #[test]
    fn codex_fork_rollout_chain_keeps_parent_prefix_and_child_suffix() {
        let tmp = std::env::temp_dir().join(format!("vlx-codex-fork-chain-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let sessions = tmp.join("sessions/2026/09/04");
        let parent_prefix = [
            r#"{"type":"session_meta","ordinal":0,"payload":{"id":"parent"}}"#,
            r#"{"type":"turn_context","ordinal":1,"payload":{"turn_id":"turn-1"}}"#,
            r#"{"type":"response_item","ordinal":2,"payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"kept"}]}}"#,
        ]
        .join("\n")
            + "\n";
        let parent = parent_prefix.clone()
            + r#"{"type":"response_item","ordinal":3,"payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"discarded"}]}}"#
            + "\n";
        write_file(&sessions.join("rollout-parent.jsonl"), &parent);
        let child = format!(
            "{{\"type\":\"session_meta\",\"ordinal\":3,\"payload\":{{\"id\":\"child\",\"history_base\":{{\"thread_id\":\"parent\",\"end_ordinal_exclusive\":3,\"end_byte_offset\":{}}}}}}}\n{{\"type\":\"turn_context\",\"ordinal\":4,\"payload\":{{\"turn_id\":\"turn-2\"}}}}\n{{\"type\":\"response_item\",\"ordinal\":5,\"payload\":{{\"type\":\"message\",\"role\":\"user\",\"content\":[{{\"type\":\"input_text\",\"text\":\"revised\"}}]}}}}\n",
            parent_prefix.len()
        );
        write_file(&sessions.join("rollout-child.jsonl"), &child);

        let (_, logical) = read_codex_rollout_chain_in(&tmp.join("sessions"), "child").unwrap();
        assert!(logical.contains("kept"));
        assert!(logical.contains("revised"));
        assert!(!logical.contains("discarded"));

        for name in ["parent", "child"] {
            let plain = sessions.join(format!("rollout-{name}.jsonl"));
            let bytes = std::fs::read(&plain).unwrap();
            std::fs::write(plain.with_extension("jsonl.zst"), zstd::encode_all(&bytes[..], 1).unwrap()).unwrap();
            std::fs::remove_file(plain).unwrap();
            let (_, restored) = read_codex_rollout_chain_in(&tmp.join("sessions"), "child").unwrap();
            assert_eq!(logical, restored);
        }
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn compressed_rollout_prefers_plain_and_rejects_truncated_replacement() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path();
        let plain = root.join("rollout-thread.jsonl");
        let archive = plain.with_extension("jsonl.zst");
        let mut bytes = zstd::encode_all(&b"first"[..], 1).unwrap();
        bytes.extend(zstd::encode_all(&b"second"[..], 1).unwrap());
        std::fs::write(&archive, &bytes).unwrap();
        assert!(codex_rollout_exists(root, "thread"));
        assert!(!pi_session_exists(root, "thread"));
        let view = find_codex_rollout_in(root, "thread").unwrap();
        assert_eq!(view, archive);
        let stamp = compressed::fingerprint(&view).unwrap();
        assert_eq!(compressed::snapshot(&view, &stamp).unwrap(), b"firstsecond");
        assert_eq!(find_codex_rollout_in(root, "thread").unwrap(), view);
        assert!(!plain.exists());
        std::fs::write(&plain, "active").unwrap();
        assert_eq!(find_codex_rollout_in(root, "thread").unwrap(), plain);
        std::fs::remove_file(plain).unwrap();
        bytes.pop();
        std::fs::write(&archive, &bytes).unwrap();
        assert!(compressed::snapshot(&archive, &compressed::fingerprint(&archive).unwrap()).is_err());
        assert!(codex_rollout_exists(root, "thread"));
        assert!(archive.exists());
    }

    #[test]
    fn pi_capture_reads_header_filters_cwd_and_orders_candidates() {
        let tmp = std::env::temp_dir().join(format!("vlx-pi-cap-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let dir_a = tmp.join("projA");
        let dir_b = tmp.join("projB");
        std::fs::create_dir_all(&dir_a).unwrap();
        std::fs::create_dir_all(&dir_b).unwrap();
        let home = tmp.join("pi");

        // Build with serde_json so the path is escaped: a raw Windows path such as C:\Users\... turns
        // \U into an invalid JSON escape, the line fails to parse, and the candidate is silently skipped.
        let meta = |id: &str, cwd: &Path| {
            serde_json::json!({
                "type": "session",
                "version": 3,
                "id": id,
                "timestamp": "2026-07-21T03:11:37.854Z",
                "cwd": cwd.to_string_lossy(),
            })
            .to_string()
        };
        write_file(
            &home.join("sessions/--projA--/2026-07-21T03-10-00-000Z_pi-old.jsonl"),
            &meta("pi-old", &dir_a),
        );
        std::thread::sleep(Duration::from_millis(10));
        write_file(
            &home.join("sessions/--projA--/2026-07-21T03-11-00-000Z_pi-new.jsonl"),
            &meta("pi-new", &dir_a),
        );
        write_file(
            &home.join("sessions/--projB--/2026-07-21T03-12-00-000Z_pi-b.jsonl"),
            &meta("pi-b", &dir_b),
        );

        let since = SystemTime::now() - Duration::from_secs(3600);
        assert_eq!(
            capture_pi_session(&home, Some(dir_a.to_str().unwrap()), since).as_deref(),
            Some("pi-new")
        );
        assert_eq!(
            capture_pi_candidates(&home, Some(dir_a.to_str().unwrap()), since, false),
            vec!["pi-old".to_string(), "pi-new".to_string()]
        );
        assert_eq!(
            capture_pi_session(&home, Some(dir_b.to_str().unwrap()), since).as_deref(),
            Some("pi-b")
        );

        let future = SystemTime::now() + Duration::from_secs(3600);
        assert!(capture_pi_session(&home, Some(dir_a.to_str().unwrap()), future).is_none());
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn reads_first_real_codex_user_prompt() {
        let tmp = std::env::temp_dir().join(format!("vlx-prompt-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let rollout = tmp.join("rollout.jsonl");
        write_file(
            &rollout,
            concat!(
                r#"{"type":"session_meta","payload":{"id":"x","cwd":"/p"}}"#,
                "\n",
                r#"{"type":"response_item","payload":{"role":"user","content":[{"type":"input_text","text":"<environment_context>injected</environment_context>"}]}}"#,
                "\n",
                r#"{"type":"event_msg","payload":{"type":"user_message","message":"  Fix the Codex automatic title  ","images":[]}}"#,
                "\n",
                r#"{"type":"event_msg","payload":{"type":"user_message","message":"a later message"}}"#,
            ),
        );
        assert_eq!(
            read_first_codex_user_prompt(&rollout).as_deref(),
            Some("Fix the Codex automatic title")
        );
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn codex_prompt_reader_ignores_injected_response_items_and_empty_messages() {
        let tmp = std::env::temp_dir().join(format!("vlx-empty-prompt-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let rollout = tmp.join("rollout.jsonl");
        write_file(
            &rollout,
            concat!(
                r#"{"type":"response_item","payload":{"role":"user","content":[{"type":"input_text","text":"injected"}]}}"#,
                "\n",
                r#"{"type":"event_msg","payload":{"type":"user_message","message":"   "}}"#,
            ),
        );
        assert!(read_first_codex_user_prompt(&rollout).is_none());
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn capture_picks_cwd_matching_newest() {
        let tmp = std::env::temp_dir().join(format!("vlx-cap-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        let dir_a = tmp.join("projA");
        let dir_b = tmp.join("projB");
        std::fs::create_dir_all(&dir_a).unwrap();
        std::fs::create_dir_all(&dir_b).unwrap();
        let home = tmp.join("codex");

        // serde_json escapes the path; see the note in the Pi test above.
        let meta = |id: &str, cwd: &Path| {
            serde_json::json!({
                "type": "session_meta",
                "payload": { "id": id, "cwd": cwd.to_string_lossy() },
            })
            .to_string()
        };
        write_file(
            &home.join("sessions/2026/06/03/rollout-1-id-a.jsonl"),
            &meta("id-a", &dir_a),
        );
        write_file(
            &home.join("sessions/2026/06/03/rollout-2-id-b.jsonl"),
            &meta("id-b", &dir_b),
        );
        // An internal subagent rollout in the same cwd is never a capture candidate, even when newer.
        write_file(
            &home.join("sessions/2026/06/03/rollout-3-helper.jsonl"),
            &serde_json::json!({
                "type": "session_meta",
                "payload": {
                    "id": "helper",
                    "cwd": dir_a.to_string_lossy(),
                    "thread_source": "subagent",
                    "source": {"subagent": {}},
                },
            })
            .to_string(),
        );

        // Use an earlier since value so both files pass the mtime threshold.
        let since = SystemTime::now() - Duration::from_secs(3600);
        // cwd=dir_a selects id-a even when id-b is newer.
        let got = capture_codex_session(&home, Some(dir_a.to_str().unwrap()), since);
        assert_eq!(got.as_deref(), Some("id-a"));
        // cwd=dir_b selects id-b.
        let got_b = capture_codex_session(&home, Some(dir_b.to_str().unwrap()), since);
        assert_eq!(got_b.as_deref(), Some("id-b"));

        // A future since value leaves no eligible candidates.
        let future = SystemTime::now() + Duration::from_secs(3600);
        assert!(capture_codex_session(&home, Some(dir_a.to_str().unwrap()), future).is_none());

        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn wait_capture_does_not_expire_before_late_first_prompt() {
        let tmp = std::env::temp_dir().join(format!(
            "vlx-wait-cap-{}-{:?}",
            std::process::id(),
            SystemTime::now()
                .duration_since(SystemTime::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let home = tmp.join("codex");
        let cwd = tmp.join("project");
        std::fs::create_dir_all(&cwd).unwrap();
        let rollout = home.join("sessions/2026/07/11/rollout-late.jsonl");
        let since = SystemTime::now() - Duration::from_secs(1);
        let mut waits = 0;
        let mut claimed_id: Option<String> = None;

        let got = wait_for_codex_session(
            &home,
            Some(cwd.to_str().unwrap()),
            since,
            || true,
            |_| {
                waits += 1;
                // The old implementation stopped after about eight seconds; simulate a later first message.
                if waits == 30 {
                    // serde_json escapes the path. Written by hand, a Windows path made this line
                    // unparseable, the candidate never matched, and this test span forever.
                    write_file(
                        &rollout,
                        &serde_json::json!({
                            "type": "session_meta",
                            "payload": { "id": "late-id", "cwd": cwd.to_string_lossy() },
                        })
                        .to_string(),
                    );
                }
            },
            |id| {
                claimed_id = Some(id.to_string()); // Always claim and retain the ID for assertion.
                true
            },
        );

        assert_eq!(waits, 30);
        assert!(got, "a candidate that appears and is claimed successfully should return true");
        assert_eq!(claimed_id.as_deref(), Some("late-id"));
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn wait_capture_stops_when_pty_session_ends() {
        let tmp = std::env::temp_dir().join(format!("vlx-wait-stop-{}", std::process::id()));
        let mut slept = false;
        let got = wait_for_codex_session(
            &tmp,
            None,
            SystemTime::now(),
            || false,
            |_| slept = true,
            |_| false,
        );

        assert!(!got, "once the PTY has ended with nothing claimed it should return false");
        assert!(!slept, "polling should stop once the PTY has ended");
    }

    #[test]
    fn existence_checks_detect_presence_and_absence() {
        let tmp = std::env::temp_dir().join(format!("vlx-exist-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);

        // claude：projects/<encoded>/<id>.jsonl
        let projects = tmp.join("claude/projects");
        write_file(&projects.join("-Users-x/sess-1.jsonl"), "{}");
        assert!(claude_transcript_exists(&projects, "sess-1"));
        assert!(!claude_transcript_exists(&projects, "sess-missing"));

        // codex：sessions/.../rollout-<ts>-<id>.jsonl
        let sessions = tmp.join("codex/sessions");
        write_file(&sessions.join("2026/06/03/rollout-1-uuid-9.jsonl"), "{}");
        assert!(codex_rollout_exists(&sessions, "uuid-9"));
        assert!(!codex_rollout_exists(&sessions, "uuid-absent"));

        // Cursor: verify directory existence for chats/<cwd-hash>/<chatId>/store.db.
        let chats = tmp.join("cursor/chats");
        write_file(&chats.join("b83a109e/chat-uuid-1/store.db"), "");
        assert!(cursor_chat_exists(&chats, "chat-uuid-1"));
        assert!(!cursor_chat_exists(&chats, "chat-absent"));

        // Pi: verify the UUID in sessions/--<cwd>--/<timestamp>_<UUID>.jsonl filenames.
        let pi_sessions = tmp.join("pi/sessions");
        write_file(
            &pi_sessions.join("--Users-x--/2026-07-03T10-00-00_pi-uuid-7.jsonl"),
            "{}",
        );
        assert!(pi_session_exists(&pi_sessions, "pi-uuid-7"));
        assert!(!pi_session_exists(&pi_sessions, "pi-uuid-absent"));

        // Grok: sessions/<encoded-cwd>/<session-id>/updates.jsonl.
        let grok_sessions = tmp.join("grok/sessions");
        write_file(
            &grok_sessions.join("%2FUsers%2Fx/grok-uuid-3/updates.jsonl"),
            "{}",
        );
        assert_eq!(
            find_grok_updates_in(&grok_sessions, "grok-uuid-3"),
            Some(grok_sessions.join("%2FUsers%2Fx/grok-uuid-3/updates.jsonl"))
        );
        assert!(find_grok_updates_in(&grok_sessions, "grok-absent").is_none());
        assert!(find_grok_updates_in(&grok_sessions, "../escape").is_none());

        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn grok_cwd_directory_names_decode_to_the_filed_spelling() {
        assert_eq!(percent_decode("%2FUsers%2Fx%2Fwork").as_deref(), Some("/Users/x/work"));
        // Both Windows spellings survive as Grok wrote them; they are distinct sessions to Grok.
        assert_eq!(percent_decode("C%3A%5CUsers%5Ca").as_deref(), Some(r"C:\Users\a"));
        assert_eq!(percent_decode("C%3A%2FUsers%2Fa").as_deref(), Some("C:/Users/a"));
        assert_eq!(percent_decode("%E4%B8%AD").as_deref(), Some("中"));
        assert!(percent_decode("%2").is_none());
        assert!(percent_decode("%zz").is_none());
    }

    #[test]
    fn terminal_never_confirmed_missing() {
        assert!(!confirmed_missing(SessionKind::Terminal, "whatever"));
    }

    /// Only OpenCode's own "Session not found" counts as absence. The real message arrives wrapped in ANSI
    /// styling; every other failure must stay unknown so resume is still attempted.
    #[test]
    fn opencode_absence_needs_the_not_found_message() {
        assert!(opencode_reports_not_found(
            "\u{1b}[91m\u{1b}[1mError: \u{1b}[0mSession not found: ses_abc\r\n"
        ));
        assert!(opencode_reports_not_found("Error: Session not found: ses_abc"));
        assert!(!opencode_reports_not_found(""));
        assert!(!opencode_reports_not_found("Unknown argument: export"));
        assert!(!opencode_reports_not_found("Error: database is locked"));
    }

    /// An empty ID never reaches the CLI, so it is never reported as absent.
    #[test]
    fn opencode_empty_id_is_not_missing() {
        assert!(!opencode_session_missing(""));
        assert!(!confirmed_missing(SessionKind::Opencode, ""));
    }

    /// Read-only check against the OpenCode installed on this machine: a fabricated ID must be reported absent
    /// regardless of the working directory, which is what `session list` got wrong.
    /// `cargo test --lib -- --ignored opencode_absence_real_cli_smoke --nocapture`
    #[test]
    #[ignore = "depends on the opencode CLI installed on this machine"]
    fn opencode_absence_real_cli_smoke() {
        assert!(opencode_session_missing("ses_definitelynotreal1234"));
        // Set VLX_TEST_OPENCODE_SESSION_ID to an ID that exists in any project to cover the other
        // direction: an existing session must survive the check from an unrelated working directory.
        if let Ok(real) = std::env::var("VLX_TEST_OPENCODE_SESSION_ID") {
            assert!(!opencode_session_missing(&real));
        }
    }

    /// Read-only smoke test against real `~/.codex/sessions`, validating nested traversal and first-line session_meta
    /// parsing with full payloads. Reads only ID/cwd and is ignored by default because local history is required.
    /// `cargo test --lib -- --ignored codex_capture_real_dir_smoke --nocapture`
    #[test]
    #[ignore = "depends on the real ~/.codex/sessions history on this machine"]
    fn codex_capture_real_dir_smoke() {
        let home = codex_home().expect("codex_home should resolve");
        // An old since value admits all history; cwd=None selects the newest rollout.
        let since = SystemTime::now() - Duration::from_secs(3650 * 24 * 3600);
        let got = capture_codex_session(&home, None, since);
        eprintln!("latest session id captured from the real ~/.codex/sessions = {got:?}");
        assert!(
            got.is_some(),
            "at least one session id should be parsed out of the real rollout files"
        );
    }

    #[test]
    fn droid_resume_is_missing_only_when_a_readable_root_lacks_the_session() {
        let dir = std::env::temp_dir().join(format!("vlx-droid-resume-{}", uuid::Uuid::new_v4()));
        let folder = dir.join("-some-project");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("abc-123.jsonl"), "{}\n").unwrap();
        assert!(!droid_session_missing_in(Some(&dir), "abc-123"));
        assert!(droid_session_missing_in(Some(&dir), "other-id"));
        // An unreadable or absent root cannot prove the conversation is gone.
        assert!(!droid_session_missing_in(Some(&dir.join("nope")), "abc-123"));
        assert!(!droid_session_missing_in(None, "abc-123"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    #[ignore = "requires local Codex thread IDs in VLX_TEST_CODEX_THREADS"]
    fn compressed_codex_history_smoke() {
        use crate::agent::history_store::{api, source, store::Store};
        let ids = std::env::var("VLX_TEST_CODEX_THREADS").unwrap();
        let mut opened = 0;
        for id in ids.split_whitespace() {
            let temp = tempfile::tempdir().unwrap();
            let kind = SessionKind::Codex;
            let resolved = source::resolve(kind, id).unwrap();
            assert_eq!(resolved.error, None);
            let store = Store::at(temp.path()).unwrap();
            let mut sources = vec![];
            for segment in resolved.segments {
                let registered = store.register(kind, segment).unwrap();
                store.scan(kind, &registered, &std::sync::atomic::AtomicBool::new(false), true).unwrap();
                sources.push(registered);
            }
            let branch = api::bind(store, sources, kind, id.to_owned(), None, "test").unwrap();
            let page = branch.page(None, None, None).unwrap();
            if !page["rows"].as_array().unwrap().is_empty() {opened += 1;}
            drop(branch);
            crate::agent::history_store::store::release_test_directory(temp.path());
        }
        eprintln!("Loaded {opened} nonempty pages for {} threads", ids.split_whitespace().count());
        assert!(opened > 0);
        assert_eq!(opened, ids.split_whitespace().count());
    }
}
