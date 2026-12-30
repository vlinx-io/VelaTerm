//! Read native histories without changing their files or starting an agent.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::BufRead;
use std::path::{Path, PathBuf};
use rusqlite::{Connection, OpenFlags, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use crate::db::repo;
use crate::host::{AppCtx, TREE_CHANGED};
use crate::models::{Project, Session, SessionKind};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoricalSession {
    pub kind: SessionKind,
    pub agent_session_id: String,
    pub title: String,
    pub cwd: String,
    pub updated_at: i64,
    pub imported: bool,
}

/// Earlier Claude conversation available to resume in Conversation View (`/resume`, #105).
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResumableConversation {
    pub agent_session_id: String,
    pub title: String,
    pub cwd: String,
    pub updated_at: i64,
    pub size_bytes: u64,
    pub current: bool,
}

/// List earlier Claude conversations belonging to `session_id`'s working directory, newest first.
pub fn list_claude_resumable(ctx: &AppCtx, session_id: &str) -> Result<Vec<ResumableConversation>, String> {
    let (target_dir, current_agent_id) = {
        let conn = ctx.db().conn.lock().unwrap();
        let session = repo::get_session(&conn, session_id)?
            .ok_or_else(|| format!("Session not found: {session_id}"))?;
        if session.kind != SessionKind::Claude {
            return Err("Resuming an earlier conversation is only supported for Claude sessions".into());
        }
        let dir = session
            .cwd
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string)
            .or_else(|| repo::get_project_root(&conn, &session.project_id).ok().flatten())
            .ok_or_else(|| "Session working directory is unavailable".to_string())?;
        (dir, session.agent_session_id)
    };
    let claude = super::resume::claude_home().ok_or("Claude home is unavailable")?;
    list_claude_resumable_in(&claude.join("projects"), Path::new(&target_dir), current_agent_id.as_deref())
}

fn list_claude_resumable_in(
    projects_root: &Path,
    target_dir: &Path,
    current_agent_id: Option<&str>,
) -> Result<Vec<ResumableConversation>, String> {
    let mut paths = Vec::new();
    match std::fs::read_dir(projects_root) {
        Ok(entries) => {
            for entry in entries.flatten() {
                if entry.file_type().is_ok_and(|ft| ft.is_dir()) {
                    if let Ok(found) = files(&entry.path(), "jsonl", false) {
                        paths.extend(found);
                    }
                }
            }
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(format!("Failed to read Claude history directory: {e}")),
    }

    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for path in paths {
        let size_bytes = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        if let Ok(Some(mut item)) = jsonl(&path, SessionKind::Claude, Some(target_dir)) {
            // Prefer any `/rename` custom title recorded in the transcript tail.
            if let Ok(raw_tail) = std::fs::read_to_string(&path) {
                if let Some(custom) = super::transcript::parse_claude_session_meta(&raw_tail).custom_title {
                    item.title = title(&custom);
                }
            }
            if seen.insert(item.agent_session_id.clone()) {
                let current = current_agent_id.is_some_and(|cid| cid == item.agent_session_id);
                out.push(ResumableConversation {
                    agent_session_id: item.agent_session_id,
                    title: item.title,
                    cwd: item.cwd,
                    updated_at: item.updated_at,
                    size_bytes,
                    current,
                });
            }
        }
    }
    out.sort_by(|a, b| b.updated_at.cmp(&a.updated_at).then(a.agent_session_id.cmp(&b.agent_session_id)));
    Ok(out)
}

/// Bind `session_id` to an earlier Claude conversation (`agent_session_id`), stopping any live
/// process so the next snapshot shows the chosen history and the next prompt continues it.
pub fn resume_claude_conversation(
    ctx: &AppCtx,
    session_id: &str,
    agent_session_id: &str,
) -> Result<(), String> {
    let target = agent_session_id.trim();
    if !valid_id(target) {
        return Err("Invalid Claude conversation ID".into());
    }
    if super::resume::find_claude_transcript(target).is_none() {
        return Err("Selected Claude conversation transcript was not found".into());
    }
    {
        let conn = ctx.db().conn.lock().unwrap();
        let kind = repo::get_session_kind(&conn, session_id)?;
        if kind != Some(SessionKind::Claude) {
            return Err("Resuming an earlier conversation is only supported for Claude sessions".into());
        }
    }
    // Stop any running chat process cleanly so the session reopens on the selected native ID.
    let _ = crate::command_core::chat_stop(ctx, session_id);
    {
        let conn = ctx.db().conn.lock().unwrap();
        repo::set_agent_session_id(&conn, session_id, target, SessionKind::Claude)?;
    }
    super::server::sync_claude_meta_from_disk(ctx, session_id);
    ctx.emit(TREE_CHANGED, ());
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Selection {
    pub kind: SessionKind,
    pub agent_session_id: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct History {
    directory: String,
    sessions: Vec<HistoricalSession>,
    warnings: Vec<String>,
}

/// One local project directory discovered from native AI agent histories, aggregated across agents.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredAgentProject {
    pub directory: String,
    pub name: String,
    pub agents: Vec<SessionKind>,
    pub session_count: usize,
    pub importable_session_count: usize,
    pub last_updated_at: i64,
    pub imported: bool,
    pub existing_project_id: Option<String>,
    pub recent_sessions: Vec<HistoricalSession>,
    pub sessions: Vec<HistoricalSession>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredProjects {
    pub projects: Vec<DiscoveredAgentProject>,
    pub warnings: Vec<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectImportRequest {
    pub directory: String,
    #[serde(default = "default_import_sessions")]
    pub import_sessions: bool,
    #[serde(default)]
    pub max_sessions: Option<usize>,
    /// Optional agent-kind filter when importing sessions automatically.
    #[serde(default)]
    pub agent_kinds: Option<Vec<SessionKind>>,
    /// Explicit per-session picks; when present, only these verified sessions are imported.
    #[serde(default)]
    pub selected_sessions: Option<Vec<Selection>>,
}

fn default_import_sessions() -> bool { true }

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedProjectSummary {
    pub project: Project,
    pub imported_sessions: Vec<Session>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatchProjectImportResult {
    pub projects: Vec<ImportedProjectSummary>,
    pub total_projects: usize,
    pub total_sessions: usize,
    pub warnings: Vec<String>,
}

fn dir_matches(cwd: &Path, filter: Option<&Path>) -> bool {
    filter.map_or(true, |dir| same_dir(cwd, dir))
}

fn same_dir(a: &Path, b: &Path) -> bool {
    match (a.canonicalize(), b.canonicalize()) {
        (Ok(a), Ok(b)) => a == b,
        _ => a == b,
    }
}

fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 200
        && id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
}

fn title(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(160).collect()
}

/// No symlink traversal: history roots may contain links back to ancestors.
fn files(root: &Path, extension: &str, recursive: bool) -> Result<Vec<PathBuf>, String> {
    let mut stack = vec![root.to_path_buf()];
    let mut out = Vec::new();
    while let Some(dir) = stack.pop() {
        let entries = match std::fs::read_dir(&dir) {
            Ok(entries) => entries,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => continue,
            Err(e) => return Err(format!("Cannot read history directory: {e}")),
        };
        for entry in entries {
            let entry = entry.map_err(|e| format!("Cannot read history entry: {e}"))?;
            let ty = entry.file_type().map_err(|e| e.to_string())?;
            if ty.is_dir() && recursive { stack.push(entry.path()); }
            if ty.is_file() && (entry.path().extension().and_then(|x| x.to_str()) == Some(extension)
                || (recursive && extension == "jsonl" && super::resume::compressed::is_archive(&entry.path())
                    && !entry.path().with_extension("").is_file())) {
                out.push(entry.path());
            }
        }
    }
    Ok(out)
}

/// Last modification of an open history file in milliseconds, or 0 when the platform cannot say.
fn modified_millis(file: &std::fs::File) -> i64 {
    file.metadata().ok().and_then(|m| m.modified().ok())
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64).unwrap_or(0)
}

/// The text blocks of a message's content, which is either a plain string or a list of typed blocks.
fn content_text(content: &Value) -> String {
    content.as_str().map(str::to_string).unwrap_or_else(|| {
        content.as_array().map(|a| a.iter().filter(|b| b["type"] == "text")
            .filter_map(|b| b["text"].as_str()).collect::<Vec<_>>().join(" ")).unwrap_or_default()
    })
}

fn jsonl(path: &Path, kind: SessionKind, directory: Option<&Path>) -> Result<Option<HistoricalSession>, String> {
    let file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let updated_at = modified_millis(&file);
    let file: Box<dyn std::io::Read> = if kind == SessionKind::Codex && super::resume::compressed::is_archive(path) {
        Box::new(std::io::Read::take(super::resume::compressed::decoder(file).map_err(|e| e.to_string())?, 4 * 1024 * 1024))
    } else { Box::new(file) };
    // Only opening metadata and a title are needed. Large initial context can occupy megabytes;
    // missing titles fall back to the native ID and do not make a session unavailable.
    let mut id = String::new();
    let mut cwd = String::new();
    let mut name = String::new();
    let mut bytes_read = 0;
    for line in std::io::BufReader::new(file).lines() {
        if bytes_read >= 4 * 1024 * 1024 && !id.is_empty() && !cwd.is_empty() { break; }
        let line = line.map_err(|e| e.to_string())?;
        bytes_read += line.len();
        let Ok(v) = serde_json::from_str::<Value>(&line) else { continue; };
        if kind == SessionKind::Codex {
            if v["type"] == "session_meta" {
                // Subagent threads are helpers of another conversation, like Claude sidechains.
                if !super::resume::is_user_thread_payload(&v["payload"]) { return Ok(None); }
                id = v["payload"]["id"].as_str().unwrap_or_default().to_string();
                cwd = v["payload"]["cwd"].as_str().unwrap_or_default().to_string();
            }
            if v["type"] == "event_msg" && v["payload"]["type"] == "user_message" {
                name = title(v["payload"]["message"].as_str().unwrap_or_default());
            }
            // Current Codex builds may only persist response_item user messages. Skip the
            // startup instruction message as a whole, including its separate environment block.
            if v["type"] == "response_item" && v["payload"]["role"] == "user" {
                if let Some(content) = v["payload"]["content"].as_array() {
                    let texts = content.iter().filter_map(|c| c["text"].as_str()).collect::<Vec<_>>();
                    let injected = texts.iter().any(|text| {
                        let text = text.trim_start();
                        text.starts_with("<environment_context>") || text.starts_with("<user_instructions>")
                            || text.starts_with("# AGENTS.md instructions")
                            || super::transcript::is_injected_context(text)
                    });
                    if !injected { name = title(&texts.join(" ")); }
                }
            }
        } else {
            if v["isSidechain"] == true { return Ok(None); }
            if id.is_empty() { id = v["sessionId"].as_str().unwrap_or_default().to_string(); }
            if cwd.is_empty() { cwd = v["cwd"].as_str().unwrap_or_default().to_string(); }
            if v["type"] == "user" && v["isMeta"] != true {
                let text = content_text(&v["message"]["content"]);
                if !text.starts_with('<') { name = title(&text); }
            }
        }
        if !cwd.is_empty() && !dir_matches(Path::new(&cwd), directory) { return Ok(None); }
        if !id.is_empty() && !cwd.is_empty() && !name.is_empty() { break; }
    }
    if !valid_id(&id) || cwd.is_empty() { return Ok(None); }
    Ok(Some(HistoricalSession {
        kind, title: if name.is_empty() { id.clone() } else { name },
        agent_session_id: id, cwd, updated_at, imported: false,
    }))
}

/// One Pi or OMP session file: a `session` header with `id` and `cwd`, then an append-only entry tree.
///
/// The name can change at any point (Pi appends `session_info` entries, the latest one wins and an empty name
/// clears it; OMP keeps a `title` line at the top that it rewrites in place), so a matching file is read to
/// the end. Both write `type` as the first key, so lines that cannot name the session are skipped unparsed.
fn pi_jsonl(path: &Path, kind: SessionKind, directory: Option<&Path>) -> Result<Option<HistoricalSession>, String> {
    let file = std::fs::File::open(path).map_err(|e| e.to_string())?;
    let updated_at = modified_millis(&file);
    let mut header: Option<(String, String)> = None;
    let mut named: Option<String> = None;
    let mut titled = String::new();
    let mut prompt = String::new();
    for line in std::io::BufReader::new(file).lines() {
        let line = line.map_err(|e| e.to_string())?;
        let tag = |t: &str| line.strip_prefix(r#"{"type":""#).and_then(|rest| rest.strip_prefix(t))
            .is_some_and(|rest| rest.starts_with('"'));
        let wanted = tag("session") || tag("title") || tag("session_info") || (prompt.is_empty() && tag("message"));
        if line.starts_with(r#"{"type":""#) && !wanted { continue; }
        let Ok(v) = serde_json::from_str::<Value>(&line) else { continue; };
        match v["type"].as_str() {
            Some("session") if header.is_none() => {
                let cwd = v["cwd"].as_str().unwrap_or_default();
                if cwd.is_empty() || !dir_matches(Path::new(cwd), directory) { return Ok(None); }
                header = Some((v["id"].as_str().unwrap_or_default().to_string(), cwd.to_string()));
                if titled.is_empty() { titled = title(v["title"].as_str().unwrap_or_default()); }
            }
            Some("title") => {
                let t = title(v["title"].as_str().unwrap_or_default());
                if !t.is_empty() { titled = t; }
            }
            Some("session_info") => named = Some(title(v["name"].as_str().unwrap_or_default())),
            Some("message") if v["message"]["role"] == "user" => prompt = title(&content_text(&v["message"]["content"])),
            _ => {}
        }
    }
    let Some((id, cwd)) = header else { return Ok(None); };
    if !valid_id(&id) { return Ok(None); }
    let name = [named.unwrap_or_default(), titled, prompt].into_iter().find(|t| !t.is_empty()).unwrap_or_else(|| id.clone());
    Ok(Some(HistoricalSession { kind, agent_session_id: id, title: name, cwd, updated_at, imported: false }))
}

fn scan_jsonl(root: &Path, kind: SessionKind, directory: Option<&Path>, out: &mut Vec<HistoricalSession>) -> Result<(), String> {
    // Claude, Pi and OMP keep one conversation per file directly under a per-directory folder; anything deeper
    // (Claude subagents, OMP's per-session artifacts and subagent logs) is not a resumable root.
    let paths = if matches!(kind, SessionKind::Claude | SessionKind::Pi | SessionKind::Omp) {
        let mut paths = Vec::new();
        match std::fs::read_dir(root) {
            Ok(entries) => for entry in entries {
                let entry = entry.map_err(|e| e.to_string())?;
                if entry.file_type().map_err(|e| e.to_string())?.is_dir() {
                    paths.extend(files(&entry.path(), "jsonl", false)?);
                }
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
            Err(e) => return Err(e.to_string()),
        }
        paths
    } else { files(root, "jsonl", true)? };
    let mut failures = 0;
    for path in paths {
        let found = if matches!(kind, SessionKind::Pi | SessionKind::Omp) { pi_jsonl(&path, kind, directory) }
            else { jsonl(&path, kind, directory) };
        match found {
            Ok(Some(s)) => out.push(s),
            Ok(None) => {},
            Err(_) => failures += 1,
        }
    }
    if failures > 0 { return Err(format!("Could not read {failures} history files")); }
    Ok(())
}

fn scan_opencode(root: &Path, directory: Option<&Path>, out: &mut Vec<HistoricalSession>) -> Result<(), String> {
    let db = std::env::var_os("OPENCODE_DB").filter(|p|!p.is_empty()).map(PathBuf::from).unwrap_or_else(||root.join("opencode.db"));
    if db.exists() {
        let conn = Connection::open_with_flags(db, OpenFlags::SQLITE_OPEN_READ_ONLY).map_err(|e| e.to_string())?;
        conn.busy_timeout(std::time::Duration::from_secs(2)).map_err(|e| e.to_string())?;
        for table in ["session","session_v2"] {
        if !crate::agent::opencode_store::has_table(&conn,table) {continue;}
        let mut stmt = conn.prepare(&format!("SELECT id, COALESCE(title,''), directory, time_updated FROM {table} WHERE parent_id IS NULL"))
            .map_err(|e| e.to_string())?;
        let rows = stmt.query_map([], |r| Ok(HistoricalSession {
            kind: SessionKind::Opencode, agent_session_id: r.get(0)?, title: r.get(1)?,
            cwd: r.get(2)?, updated_at: r.get(3)?, imported: false,
        })).map_err(|e| e.to_string())?;
        for row in rows {
            let mut s = row.map_err(|e| e.to_string())?;
            if valid_id(&s.agent_session_id) && !s.cwd.is_empty() && dir_matches(Path::new(&s.cwd), directory) {
                s.title = title(&s.title);
                if s.title.is_empty() { s.title = s.agent_session_id.clone(); }
                out.push(s);
            }
        }
        }
    }
    // Older OpenCode releases keep one JSON object per session.
    for path in files(&root.join("storage/session"), "json", true)? {
        let v: Value = serde_json::from_reader(std::fs::File::open(path).map_err(|e| e.to_string())?)
            .map_err(|e| e.to_string())?;
        let id = v["id"].as_str().unwrap_or_default();
        let cwd = v["directory"].as_str().unwrap_or_default();
        if !valid_id(id) || cwd.is_empty() || v["parentID"].as_str().is_some() || !dir_matches(Path::new(cwd), directory) { continue; }
        let name = title(v["title"].as_str().unwrap_or(id));
        out.push(HistoricalSession {
            kind: SessionKind::Opencode, agent_session_id: id.to_string(),
            title: if name.is_empty() { id.to_string() } else { name }, cwd: cwd.to_string(),
            updated_at: v["time"]["updated"].as_i64().unwrap_or(0), imported: false,
        });
    }
    Ok(())
}

/// ZCode's session table (`~/.zcode/cli/db/db.sqlite`). Only top-level conversations a person started are listed:
/// soft-deleted rows (`time_deleted`) cannot be resumed, and side chats, workflow children and subagent children
/// (`task_type`) belong to another conversation. Older databases without those columns list every root row.
fn scan_zcode(db: Option<PathBuf>, directory: Option<&Path>, out: &mut Vec<HistoricalSession>) -> Result<(), String> {
    let Some(db) = db.filter(|db| db.is_file()) else { return Ok(()); };
    let conn = Connection::open_with_flags(db, OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX)
        .map_err(|e| e.to_string())?;
    // ZCode writes the same WAL database while it runs.
    conn.busy_timeout(std::time::Duration::from_secs(2)).map_err(|e| e.to_string())?;
    if !crate::agent::opencode_store::has_table(&conn, "session") { return Ok(()); }
    let has_column = |name: &str| conn.query_row("SELECT 1 FROM pragma_table_info('session') WHERE name = ?1", [name], |_| Ok(()))
        .optional().map(|found| found.is_some()).map_err(|e| e.to_string());
    let mut filter = vec!["parent_id IS NULL"];
    if has_column("time_deleted")? { filter.push("time_deleted IS NULL"); }
    if has_column("task_type")? { filter.push("task_type IN ('interactive', 'fork')"); }
    let mut stmt = conn.prepare(&format!("SELECT id, COALESCE(title, ''), directory, time_updated FROM session WHERE {}",
        filter.join(" AND "))).map_err(|e| e.to_string())?;
    let rows = stmt.query_map([], |r| Ok(HistoricalSession {
        kind: SessionKind::Zcode, agent_session_id: r.get(0)?, title: r.get(1)?,
        cwd: r.get(2)?, updated_at: r.get(3)?, imported: false,
    })).map_err(|e| e.to_string())?;
    for row in rows {
        let mut s = row.map_err(|e| e.to_string())?;
        if valid_id(&s.agent_session_id) && !s.cwd.is_empty() && dir_matches(Path::new(&s.cwd), directory) {
            s.title = title(&s.title);
            if s.title.is_empty() { s.title = s.agent_session_id.clone(); }
            out.push(s);
        }
    }
    Ok(())
}

fn scan_deepseek(directory: Option<&Path>, out: &mut Vec<HistoricalSession>) -> Result<(), String> {
    let Some(root) = crate::agent::chat::deepseek_history::home() else { return Ok(()); };
    let (found, failures) = crate::agent::chat::deepseek_history::list_in(&root, |cwd| !cwd.is_empty() && dir_matches(Path::new(cwd), directory))?;
    out.extend(found.into_iter().filter(|s| valid_id(&s.id)).map(|s| HistoricalSession {
        kind: SessionKind::Deepseek, title: if s.title.is_empty() { s.id.clone() } else { title(&s.title) },
        agent_session_id: s.id, cwd: s.cwd, updated_at: s.updated_at, imported: false,
    }));
    if failures > 0 { return Err(format!("Could not read {failures} history files")); }
    Ok(())
}

fn project_directory(conn: &Connection, project_id: &str) -> Result<String, String> {
    let root: String = conn.query_row("SELECT root_path FROM projects WHERE id = ?1", [project_id], |r| r.get(0))
        .optional().map_err(|e| e.to_string())?.ok_or("Project not found")?;
    if root.is_empty() || !Path::new(&root).is_dir() { return Err("Project directory is unavailable".into()); }
    Ok(root)
}

/// Audit counts and timings only; history titles, prompts and paths never enter logs.
fn audit(job_id: &str, step: &str, status: &str, input: usize, output: usize, duration: u128) {
    crate::diagnostics::record(if status=="failed"{"ERROR"}else{"INFO"},"session_import",serde_json::json!({"jobId":job_id,"step":step,"status":status,"inputCount":input,"outputCount":output,"durationMs":duration as u64}));
}

pub fn discover(ctx: &AppCtx, project_id: &str) -> Result<History, String> {
    let job = uuid::Uuid::new_v4().to_string();
    let started = std::time::Instant::now();
    audit(&job, "discover", "started", 1, 0, 0);
    let result = discover_inner(ctx, project_id);
    let status = match &result { Ok(h) if !h.warnings.is_empty() => "partial", Ok(_) => "success", Err(_) => "failed" };
    audit(&job, "discover", status, 1, result.as_ref().map(|h| h.sessions.len()).unwrap_or(0), started.elapsed().as_millis());
    result
}

fn scan_native_sessions(directory: Option<&Path>) -> Result<(Vec<HistoricalSession>, Vec<String>), String> {
    let home = crate::host::home_dir().ok_or("Home directory is unavailable")?;
    let codex = super::resume::codex_home().ok_or("Codex home is unavailable")?;
    let claude = super::resume::claude_home().ok_or("Claude home is unavailable")?;
    let opencode = std::env::var_os("XDG_DATA_HOME").map(PathBuf::from)
        .unwrap_or_else(|| home.join(".local/share")).join("opencode");
    let mut sessions = Vec::new();
    let mut warnings = Vec::new();
    for (label, result) in [
        ("Codex", scan_jsonl(&codex.join("sessions"), SessionKind::Codex, directory, &mut sessions)),
        ("Claude", scan_jsonl(&claude.join("projects"), SessionKind::Claude, directory, &mut sessions)),
        ("OpenCode", scan_opencode(&opencode, directory, &mut sessions)),
        ("Pi", super::resume::pi_agent_home(SessionKind::Pi).map_or(Ok(()), |home|
            scan_jsonl(&home.join("sessions"), SessionKind::Pi, directory, &mut sessions))),
        ("OMP", super::resume::pi_agent_home(SessionKind::Omp).map_or(Ok(()), |home|
            scan_jsonl(&home.join("sessions"), SessionKind::Omp, directory, &mut sessions))),
        ("ZCode", scan_zcode(crate::agent::zcode::session_db_path(), directory, &mut sessions)),
        ("DeepSeek", scan_deepseek(directory, &mut sessions)),
    ] {
        if let Err(e) = result { warnings.push(format!("{label}: {e}")); }
    }
    match super::kiro_store::Roots::native() {
        Ok(roots) => scan_kiro(&roots, directory, &mut sessions, &mut warnings),
        Err(e) => warnings.push(e),
    }
    // Prefer user-assigned Codex names when the optional native title index is available.
    match std::fs::File::open(codex.join("session_index.jsonl")) {
        Ok(file) => for line in std::io::BufReader::new(file).lines() {
            let Ok(line) = line else { warnings.push("Codex: Cannot read the session title index".into()); break; };
            let Ok(v) = serde_json::from_str::<Value>(&line) else { continue; };
            if let (Some(id), Some(name)) = (v["id"].as_str(), v["thread_name"].as_str()) {
                let name = title(name);
                if !name.is_empty() {
                    for s in sessions.iter_mut().filter(|s| s.kind == SessionKind::Codex && s.agent_session_id == id) {
                        s.title = name.clone();
                    }
                }
            }
        },
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {},
        Err(_) => warnings.push("Codex: Cannot read the session title index".into()),
    }
    sessions.sort_by(|a, b| b.updated_at.cmp(&a.updated_at).then(a.agent_session_id.cmp(&b.agent_session_id)));
    let mut seen = HashSet::new();
    sessions.retain(|s| seen.insert((s.kind.as_str(), s.agent_session_id.clone())));
    Ok((sessions, warnings))
}

fn discover_inner(ctx: &AppCtx, project_id: &str) -> Result<History, String> {
    let directory = project_directory(&ctx.db().conn.lock().unwrap(), project_id)?;
    let (mut sessions, warnings) = scan_native_sessions(Some(Path::new(&directory)))?;
    let conn = ctx.db().conn.lock().unwrap();
    let existing = repo::list_all_sessions(&conn)?;
    for s in &mut sessions {
        s.imported = existing.iter().any(|e| e.kind == s.kind && e.agent_session_id.as_deref() == Some(&s.agent_session_id));
    }
    Ok(History { directory, sessions, warnings })
}

fn scan_kiro(roots: &super::kiro_store::Roots, directory: Option<&Path>, sessions: &mut Vec<HistoricalSession>, warnings: &mut Vec<String>) {
    let (found, issues) = super::kiro_store::discover_filtered(roots, directory);
    warnings.extend(issues);
    sessions.extend(found.into_iter().map(|s| HistoricalSession {
        kind: SessionKind::Kiro, agent_session_id: s.id, title: s.title,
        cwd: s.cwd.to_string_lossy().into_owned(), updated_at: s.updated_at, imported: false,
    }));
}

/// Skip filesystem roots, user home, and OS temp directories when suggesting projects from native histories.
fn is_noise_project_dir(canonical: &Path, home: Option<&Path>, temp: Option<&Path>) -> bool {
    if canonical.parent().is_none() { return true; }
    if home.is_some_and(|h| same_dir(canonical, h)) { return true; }
    if temp.is_some_and(|t| same_dir(canonical, t)) { return true; }
    false
}

fn group_discovered_projects(
    sessions: Vec<HistoricalSession>,
    existing_projects: &[Project],
    existing_sessions: &[Session],
    home: Option<&Path>,
    temp: Option<&Path>,
) -> Vec<DiscoveredAgentProject> {
    let existing_by_dir: HashMap<PathBuf, String> = existing_projects.iter()
        .filter(|p| !p.root_path.is_empty())
        .filter_map(|p| Path::new(&p.root_path).canonicalize().ok().map(|c| (c, p.id.clone())))
        .collect();
    let mut grouped: BTreeMap<PathBuf, Vec<HistoricalSession>> = BTreeMap::new();
    for mut s in sessions {
        let p = Path::new(&s.cwd);
        if !p.is_dir() { continue; }
        let Ok(canonical) = p.canonicalize() else { continue; };
        if is_noise_project_dir(&canonical, home, temp) { continue; }
        s.imported = existing_sessions.iter().any(|e| e.kind == s.kind && e.agent_session_id.as_deref() == Some(&s.agent_session_id));
        grouped.entry(canonical).or_default().push(s);
    }
    let mut out = Vec::with_capacity(grouped.len());
    for (canonical, mut group) in grouped {
        group.sort_by(|a, b| b.updated_at.cmp(&a.updated_at).then(a.agent_session_id.cmp(&b.agent_session_id)));
        let mut agent_counts: HashMap<&'static str, (SessionKind, usize, i64)> = HashMap::new();
        for s in &group {
            let entry = agent_counts.entry(s.kind.as_str()).or_insert((s.kind, 0, 0));
            entry.1 += 1;
            if s.updated_at > entry.2 { entry.2 = s.updated_at; }
        }
        let mut agent_entries: Vec<(SessionKind, usize, i64)> = agent_counts.into_values().collect();
        agent_entries.sort_by(|a, b| b.1.cmp(&a.1).then(b.2.cmp(&a.2)).then(a.0.as_str().cmp(b.0.as_str())));
        let agents: Vec<SessionKind> = agent_entries.into_iter().map(|(kind, _, _)| kind).collect();
        let session_count = group.len();
        let importable_session_count = group.iter().filter(|s| !s.imported).count();
        let last_updated_at = group.iter().map(|s| s.updated_at).max().unwrap_or(0);
        let existing_project_id = existing_by_dir.get(&canonical).cloned();
        let imported = existing_project_id.is_some();
        let directory = canonical.to_string_lossy().into_owned();
        let name = canonical.file_name().and_then(|n| n.to_str()).unwrap_or(&directory).to_string();
        let recent_sessions = group.iter().take(3).cloned().collect();
        out.push(DiscoveredAgentProject {
            directory, name, agents, session_count, importable_session_count,
            last_updated_at, imported, existing_project_id, recent_sessions, sessions: group,
        });
    }
    out.sort_by(|a, b| b.last_updated_at.cmp(&a.last_updated_at).then(b.session_count.cmp(&a.session_count)).then(a.name.cmp(&b.name)));
    out
}

/// Discover local project directories from all supported native agent history stores.
pub fn discover_projects(ctx: &AppCtx) -> Result<DiscoveredProjects, String> {
    let job = uuid::Uuid::new_v4().to_string();
    let started = std::time::Instant::now();
    audit(&job, "discover_projects", "started", 1, 0, 0);
    let result = (|| {
        let (sessions, warnings) = scan_native_sessions(None)?;
        let (existing_projects, existing_sessions) = {
            let conn = ctx.db().conn.lock().unwrap();
            let tree = repo::list_tree(&conn)?;
            let sessions = repo::list_all_sessions(&conn)?;
            (tree.projects, sessions)
        };
        let home = crate::host::home_dir();
        let temp = std::env::temp_dir();
        let projects = group_discovered_projects(
            sessions, &existing_projects, &existing_sessions, home.as_deref(), Some(temp.as_path()),
        );
        Ok(DiscoveredProjects { projects, warnings })
    })();
    let status = match &result {
        Ok(r) if !r.warnings.is_empty() => "partial",
        Ok(_) => "success",
        Err(_) => "failed",
    };
    audit(&job, "discover_projects", status, 1,
        result.as_ref().map(|r| r.projects.len()).unwrap_or(0), started.elapsed().as_millis());
    result
}

/// Batch-import selected project directories and optionally their native historical sessions.
pub fn import_projects(ctx: &AppCtx, items: Vec<ProjectImportRequest>) -> Result<BatchProjectImportResult, String> {
    let job = uuid::Uuid::new_v4().to_string();
    let started = std::time::Instant::now();
    let count = items.len();
    audit(&job, "import_projects", "started", count, 0, 0);
    let result = (|| {
        if items.is_empty() { return Err("Select at least one project".into()); }
        let need_sessions = items.iter().any(|i| i.import_sessions);
        let (sessions, warnings) = if need_sessions {
            scan_native_sessions(None)?
        } else {
            (Vec::new(), Vec::new())
        };
        import_discovered_projects(ctx, items, sessions, warnings)
    })();
    audit(&job, "import_projects", if result.is_ok() { "success" } else { "failed" }, count,
        result.as_ref().map(|r| r.total_projects).unwrap_or(0), started.elapsed().as_millis());
    result
}

fn import_discovered_projects(
    ctx: &AppCtx,
    items: Vec<ProjectImportRequest>,
    discovered_sessions: Vec<HistoricalSession>,
    warnings: Vec<String>,
) -> Result<BatchProjectImportResult, String> {
    let mut by_dir: HashMap<PathBuf, Vec<HistoricalSession>> = HashMap::new();
    for s in discovered_sessions {
        if let Ok(canonical) = Path::new(&s.cwd).canonicalize() {
            by_dir.entry(canonical).or_default().push(s);
        }
    }
    for list in by_dir.values_mut() {
        list.sort_by(|a, b| b.updated_at.cmp(&a.updated_at).then(a.agent_session_id.cmp(&b.agent_session_id)));
    }
    let mut summaries = Vec::new();
    let mut total_sessions = 0usize;
    let mut seen_dirs = HashSet::new();
    {
        let mut conn = ctx.db().conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        let settings = repo::get_app_settings(&tx)?;
        let settings: Value = settings.get("vlx-settings").map(|s| serde_json::from_str(s))
            .transpose().map_err(|e| format!("Cannot read agent defaults: {e}"))?.unwrap_or(Value::Null);
        for item in items {
            let path = Path::new(&item.directory);
            if !path.is_dir() { return Err(format!("Directory does not exist: {}", item.directory)); }
            let canonical = path.canonicalize().map_err(|e| format!("Failed to resolve directory {}: {e}", item.directory))?;
            if !seen_dirs.insert(canonical.clone()) { continue; }
            let project = repo::import_project(&tx, &canonical.to_string_lossy())?;
            let mut imported_sessions = Vec::new();
            if item.import_sessions {
                if let Some(candidates) = by_dir.get(&canonical) {
                    let explicit_picks: Option<HashSet<(&'static str, &str)>> = item.selected_sessions.as_ref().map(|picks| {
                        picks.iter().map(|p| (p.kind.as_str(), p.agent_session_id.as_str())).collect()
                    });
                    let allowed_kinds: Option<HashSet<&'static str>> = item.agent_kinds.as_ref().map(|kinds| {
                        kinds.iter().map(|k| k.as_str()).collect()
                    });
                    let limit = if explicit_picks.is_some() { usize::MAX } else { item.max_sessions.unwrap_or(usize::MAX) };
                    for s in candidates {
                        if imported_sessions.len() >= limit { break; }
                        if let Some(picks) = &explicit_picks {
                            if !picks.contains(&(s.kind.as_str(), s.agent_session_id.as_str())) { continue; }
                        } else if let Some(kinds) = &allowed_kinds {
                            if !kinds.contains(s.kind.as_str()) { continue; }
                        }
                        let exists: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM sessions WHERE kind = ?1 AND agent_session_id = ?2)",
                            rusqlite::params![s.kind.as_str(), s.agent_session_id], |r| r.get(0)).map_err(|e| e.to_string())?;
                        if exists { continue; }
                        let defaults = &settings["agentDefaults"][s.kind.as_str()];
                        let engine = defaults["engine"].as_str().filter(|v| !v.is_empty()).or(match s.kind {
                            SessionKind::Claude | SessionKind::Codex | SessionKind::Antigravity
                            | SessionKind::Deepseek | SessionKind::Zcode => Some("chat"),
                            _ => None,
                        });
                        let mut record = repo::create_session_full(&tx, &project.id, None, &s.title, s.kind,
                            None, Some(&s.cwd), None, None, None, defaults["args"].as_str(),
                            defaults["permissionMode"].as_str(), None, None, None, engine)?;
                        repo::set_agent_session_id(&tx, &record.id, &s.agent_session_id, s.kind)?;
                        record.agent_session_id = Some(s.agent_session_id.clone());
                        imported_sessions.push(record);
                    }
                }
            }
            total_sessions += imported_sessions.len();
            summaries.push(ImportedProjectSummary { project, imported_sessions });
        }
        tx.commit().map_err(|e| e.to_string())?;
    }
    let total_projects = summaries.len();
    if total_projects > 0 || total_sessions > 0 { ctx.emit(TREE_CHANGED, ()); }
    Ok(BatchProjectImportResult { projects: summaries, total_projects, total_sessions, warnings })
}

/// Re-discover on submission; titles, cwd, defaults and duplicate checks remain server-owned.
pub fn import(ctx: &AppCtx, project_id: &str, selected: Vec<Selection>) -> Result<Vec<Session>, String> {
    let job = uuid::Uuid::new_v4().to_string();
    let started = std::time::Instant::now();
    let count = selected.len();
    audit(&job, "import", "started", count, 0, 0);
    let result = (|| {
        if selected.is_empty() { return Err("Select at least one session".into()); }
        let history = discover_inner(ctx, project_id)?;
        audit(&job, "discover", if history.warnings.is_empty() { "success" } else { "partial" }, count, history.sessions.len(), started.elapsed().as_millis());
        import_discovered(ctx, project_id, selected, history)
    })();
    audit(&job, "import", if result.is_ok() { "success" } else { "failed" }, count,
        result.as_ref().map(Vec::len).unwrap_or(0), started.elapsed().as_millis());
    result
}

fn import_discovered(ctx: &AppCtx, project_id: &str, selected: Vec<Selection>, history: History) -> Result<Vec<Session>, String> {
    let candidates = selected.iter().map(|pick| history.sessions.iter()
        .find(|s| s.kind == pick.kind && s.agent_session_id == pick.agent_session_id)
        .ok_or_else(|| "A selected session is no longer available in this directory. Refresh and try again.".to_string()))
        .collect::<Result<Vec<_>, _>>()?;
    let imported = {
        let mut conn = ctx.db().conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        if project_directory(&tx, project_id)? != history.directory { return Err("Project directory changed. Refresh and try again.".into()); }
        let settings = repo::get_app_settings(&tx)?;
        let settings: Value = settings.get("vlx-settings").map(|s| serde_json::from_str(s))
            .transpose().map_err(|e| format!("Cannot read agent defaults: {e}"))?.unwrap_or(Value::Null);
        let mut imported = Vec::new();
        for s in candidates {
            let exists: bool = tx.query_row("SELECT EXISTS(SELECT 1 FROM sessions WHERE kind = ?1 AND agent_session_id = ?2)",
                rusqlite::params![s.kind.as_str(), s.agent_session_id], |r| r.get(0)).map_err(|e| e.to_string())?;
            if exists { continue; }
            let defaults = &settings["agentDefaults"][s.kind.as_str()];
            // Imported conversations retain the agent's terminal engine and native resume identity.
            let mut record = repo::create_session_full(&tx, project_id, None, &s.title, s.kind,
                None, Some(&s.cwd), None, None, None, defaults["args"].as_str(),
                defaults["permissionMode"].as_str(), None, None, None, None)?;
            repo::set_agent_session_id(&tx, &record.id, &s.agent_session_id, s.kind)?;
            record.agent_session_id = Some(s.agent_session_id.clone());
            imported.push(record);
        }
        tx.commit().map_err(|e| e.to_string())?;
        imported
    };
    if !imported.is_empty() { ctx.emit(TREE_CHANGED, ()); }
    Ok(imported)
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Temp(PathBuf);
    impl Temp {
        fn new() -> Self {
            let p = std::env::temp_dir().join(format!("vlx-history-{}", uuid::Uuid::new_v4()));
            std::fs::create_dir_all(&p).unwrap();
            Self(p)
        }
    }
    impl Drop for Temp { fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); } }
    fn write(path: &Path, values: &[Value]) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, values.iter().map(Value::to_string).collect::<Vec<_>>().join("\n")).unwrap();
    }

    #[test]
    fn codex_discovery_reads_compressed_headers_without_duplicates() {
        let temp = Temp::new();
        let plain = temp.0.join("rollout-thread.jsonl");
        write(&plain, &[
            serde_json::json!({"type":"session_meta","payload":{"id":"thread","cwd":temp.0}}),
            serde_json::json!({"type":"event_msg","payload":{"type":"user_message","message":"Archived prompt"}}),
        ]);
        let data = std::fs::read(&plain).unwrap();
        std::fs::write(plain.with_extension("jsonl.zst"), zstd::encode_all(&data[..], 1).unwrap()).unwrap();
        for compressed_only in [false, true] {
            if compressed_only { std::fs::remove_file(&plain).unwrap(); }
            let mut found = Vec::new();
            scan_jsonl(&temp.0, SessionKind::Codex, Some(&temp.0), &mut found).unwrap();
            assert_eq!(found.len(), 1);
            assert_eq!(found[0].title, "Archived prompt");
        }
    }

    #[test]
    fn native_jsonl_matches_directory_and_excludes_claude_subagents() {
        let temp = Temp::new();
        let cwd = temp.0.to_string_lossy().to_string();
        let codex = temp.0.join("codex/2026/09/rollout-test.jsonl");
        write(&codex, &[
            serde_json::json!({"type":"session_meta","payload":{"id":"codex-1","cwd":cwd}}),
            serde_json::json!({"type":"response_item","payload":{"role":"user","content":"Injected context"}}),
            serde_json::json!({"type":"event_msg","payload":{"type":"user_message","message":"Repair\n the editor"}}),
        ]);
        let session = jsonl(&codex, SessionKind::Codex, Some(&temp.0)).unwrap().unwrap();
        assert_eq!(session.title, "Repair the editor");
        let current = temp.0.join("codex/current.jsonl");
        write(&current, &[
            serde_json::json!({"type":"session_meta","payload":{"id":"codex-2","cwd":cwd}}),
            serde_json::json!({"type":"response_item","payload":{"role":"user","content":[{"type":"input_text","text":"# AGENTS.md instructions"},{"type":"input_text","text":"<environment_context>context</environment_context>"}]}}),
            serde_json::json!({"type":"response_item","payload":{"role":"user","content":[{"type":"input_text","text":"Fix current history"}]}}),
        ]);
        assert_eq!(jsonl(&current, SessionKind::Codex, Some(&temp.0)).unwrap().unwrap().title, "Fix current history");
        assert!(jsonl(&codex, SessionKind::Codex, Some(&temp.0.join("another"))).unwrap().is_none());
        let subagent = temp.0.join("codex/subagent.jsonl");
        write(&subagent, &[
            serde_json::json!({"type":"session_meta","payload":{"id":"codex-3","cwd":cwd,"thread_source":"subagent",
                "source":{"subagent":{"thread_spawn":{"parent_thread_id":"codex-2","depth":1}}}}}),
            serde_json::json!({"type":"event_msg","payload":{"type":"user_message","message":"Fix current history"}}),
        ]);
        assert!(jsonl(&subagent, SessionKind::Codex, Some(&temp.0)).unwrap().is_none());
        let claude = temp.0.join("claude/project/c1.jsonl");
        write(&claude, &[
            serde_json::json!({"type":"queue-operation","sessionId":"claude-1"}),
            serde_json::json!({"type":"user","sessionId":"claude-1","cwd":cwd,"message":{"content":[{"type":"text","text":"Fix navigation"}]}}),
        ]);
        write(&temp.0.join("claude/project/c1/subagents/agent-1.jsonl"), &[
            serde_json::json!({"type":"user","sessionId":"child-1","cwd":cwd,"message":{"content":"child"}}),
        ]);
        let mut found = Vec::new();
        scan_jsonl(&temp.0.join("claude"), SessionKind::Claude, Some(&temp.0), &mut found).unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].title, "Fix navigation");
        write(&claude, &[serde_json::json!({"type":"user","isSidechain":true,"sessionId":"child","cwd":cwd})]);
        assert!(jsonl(&claude, SessionKind::Claude, Some(&temp.0)).unwrap().is_none());
        assert!(!valid_id("id; command"));
    }

    #[test]
    fn opencode_reads_sqlite_and_legacy_without_writing_source() {
        let temp = Temp::new();
        let conn = Connection::open(temp.0.join("opencode.db")).unwrap();
        conn.execute_batch("CREATE TABLE session(id TEXT,title TEXT,directory TEXT,time_updated INTEGER,parent_id TEXT);").unwrap();
        conn.execute("INSERT INTO session VALUES('ses_main','Main',?1,12,NULL),('ses_child','Child',?1,13,'ses_main'),('ses_other','Other','/elsewhere',14,NULL)",
            [temp.0.to_string_lossy().as_ref()]).unwrap();
        drop(conn);
        let before = std::fs::read(temp.0.join("opencode.db")).unwrap();
        write(&temp.0.join("storage/session/project/legacy.json"), &[
            serde_json::json!({"id":"ses_legacy","directory":temp.0,"title":"Legacy","time":{"updated":11}}),
        ]);
        let mut found = Vec::new();
        scan_opencode(&temp.0, Some(&temp.0), &mut found).unwrap();
        assert_eq!(found.len(), 2);
        assert_eq!(found[0].agent_session_id, "ses_main");
        assert_eq!(found[1].agent_session_id, "ses_legacy");
        assert_eq!(std::fs::read(temp.0.join("opencode.db")).unwrap(), before);
    }

    #[test]
    fn import_is_atomic_deduplicated_and_uses_backend_defaults() {
        let temp = Temp::new();
        let db = crate::db::Db::open(&temp.0.join("app.db")).unwrap();
        let ctx = AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(temp.0.clone(), db)));
        let project = crate::command_core::import_project(&ctx, temp.0.to_str().unwrap()).unwrap();
        let history = || History {
            directory: project.root_path.clone(), warnings: Vec::new(),
            sessions: [SessionKind::Codex, SessionKind::Claude, SessionKind::Opencode].into_iter().map(|kind| HistoricalSession {
                kind, agent_session_id: format!("native-{}", kind.as_str()), title: "Native title".into(),
                cwd: project.root_path.clone(), updated_at: 12, imported: false,
            }).collect(),
        };
        let picks = || history().sessions.iter().map(|s| Selection { kind:s.kind, agent_session_id:s.agent_session_id.clone() }).collect();
        {
            let conn = ctx.db().conn.lock().unwrap();
            repo::set_app_settings(&conn, &std::collections::HashMap::from([("vlx-settings".into(),
                serde_json::json!({"agentDefaults":{"codex":{"args":"--model test", "permissionMode":"skip"}}}).to_string())])).unwrap();
            conn.execute_batch("CREATE TRIGGER reject_claude BEFORE INSERT ON sessions WHEN NEW.kind = 'claude' BEGIN SELECT RAISE(ABORT, 'test failure'); END;").unwrap();
        }
        assert!(import_discovered(&ctx, &project.id, picks(), history()).is_err());
        {
            let conn = ctx.db().conn.lock().unwrap();
            assert!(repo::list_all_sessions(&conn).unwrap().is_empty());
            conn.execute_batch("DROP TRIGGER reject_claude;").unwrap();
        }
        let records = import_discovered(&ctx, &project.id, picks(), history()).unwrap();
        assert_eq!(records.len(), 3);
        assert_eq!(records[0].agent_args.as_deref(), Some("--model test"));
        assert_eq!(records[0].permission_mode.as_deref(), Some("skip"));
        assert_eq!(records[0].cwd.as_deref(), Some(project.root_path.as_str()));
        assert_eq!(records[0].agent_session_id.as_deref(), Some("native-codex"));
        {
            let conn = ctx.db().conn.lock().unwrap();
            conn.execute("UPDATE sessions SET archived_at = 10 WHERE kind = 'codex'", []).unwrap();
        }
        assert!(import_discovered(&ctx, &project.id, picks(), history()).unwrap().is_empty());
        let invalid = vec![Selection { kind: SessionKind::Codex, agent_session_id:"foreign-session".into() }];
        assert!(import_discovered(&ctx, &project.id, invalid, history()).is_err());
    }

    #[test]
    fn kiro_discovery_import_preserves_native_identity_and_is_repeatable() {
        let native = super::super::kiro_store::tests::Fixture::new();
        native.pair("kiro-first", &native.dir, "First native question");
        native.pair("kiro-second", &native.dir, "Second native question");
        native.pair("kiro-other", &native.dir.join("other"), "Another project");
        let db = crate::db::Db::open(&native.dir.join("app.db")).unwrap();
        let ctx = AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(native.dir.clone(), db)));
        let project = crate::command_core::import_project(&ctx, native.dir.to_str().unwrap()).unwrap();
        let history = || {
            let mut sessions=Vec::new(); let mut warnings=Vec::new();
            scan_kiro(&native.roots, Some(&native.dir), &mut sessions, &mut warnings);
            assert!(warnings.is_empty());
            History { directory:project.root_path.clone(),sessions,warnings }
        };
        let picks = || vec![Selection {kind:SessionKind::Kiro,agent_session_id:"kiro-first".into()},
            Selection {kind:SessionKind::Kiro,agent_session_id:"kiro-first".into()},
            Selection {kind:SessionKind::Kiro,agent_session_id:"kiro-second".into()}];
        let records = import_discovered(&ctx, &project.id, picks(), history()).unwrap();
        assert_eq!(records.len(),2);
        assert_eq!(records[0].agent_session_id.as_deref(),Some("kiro-first"));
        assert_eq!(records[0].cwd.as_deref(),native.dir.to_str());
        assert!(same_dir(Path::new(records[0].cwd.as_deref().unwrap()),Path::new(&project.root_path)));
        assert_eq!(records[0].engine,"tui");
        assert!(import_discovered(&ctx, &project.id, picks(), history()).unwrap().is_empty());
        let invalid=vec![Selection {kind:SessionKind::Kiro,agent_session_id:"kiro-other".into()}];
        assert!(import_discovered(&ctx, &project.id, invalid, history()).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn matching_resolves_symlink_without_traversing_history_links() {
        let temp = Temp::new();
        let link = temp.0.join("alias");
        std::os::unix::fs::symlink(&temp.0, &link).unwrap();
        assert!(same_dir(&temp.0, &link));
        assert!(files(&temp.0, "jsonl", true).unwrap().is_empty());
    }

    #[test]
    fn pi_and_omp_files_take_their_latest_name_and_skip_nested_logs() {
        let temp = Temp::new();
        let cwd = temp.0.to_string_lossy().to_string();
        let pi = temp.0.join("pi/--w--/2026-07-16T02-29-48-720Z_pi-1.jsonl");
        write(&pi, &[
            serde_json::json!({"type":"session","version":3,"id":"pi-1","cwd":cwd}),
            serde_json::json!({"type":"message","id":"a","message":{"role":"user","content":[{"type":"text","text":"Fix\n the build"}]}}),
            serde_json::json!({"type":"session_info","id":"b","name":"Old name"}),
            serde_json::json!({"type":"session_info","id":"c","name":"Build fix"}),
        ]);
        let session = pi_jsonl(&pi, SessionKind::Pi, Some(&temp.0)).unwrap().unwrap();
        assert_eq!((session.agent_session_id.as_str(), session.title.as_str()), ("pi-1", "Build fix"));
        // An empty name clears it, so the first prompt names the session again.
        write(&pi, &[
            serde_json::json!({"type":"session","version":3,"id":"pi-1","cwd":cwd}),
            serde_json::json!({"type":"message","id":"a","message":{"role":"user","content":"Fix the build"}}),
            serde_json::json!({"type":"session_info","id":"c","name":""}),
        ]);
        assert_eq!(pi_jsonl(&pi, SessionKind::Pi, Some(&temp.0)).unwrap().unwrap().title, "Fix the build");
        assert!(pi_jsonl(&pi, SessionKind::Pi, Some(&temp.0.join("another"))).unwrap().is_none());
        let omp = temp.0.join("omp/-w/2026-09-12T02-12-18-240Z_omp-1.jsonl");
        write(&omp, &[
            serde_json::json!({"type":"title","v":1,"title":"Default sessions to TUI","source":"auto"}),
            serde_json::json!({"type":"session","version":3,"id":"omp-1","cwd":cwd,"title":"Earlier title"}),
            serde_json::json!({"type":"message","id":"a","message":{"role":"user","content":"Do it"}}),
        ]);
        write(&temp.0.join("omp/-w/2026-09-12T02-12-18-240Z_omp-1/Helper.jsonl"), &[
            serde_json::json!({"type":"session","version":3,"id":"omp-2","cwd":cwd}),
        ]);
        let mut found = Vec::new();
        scan_jsonl(&temp.0.join("omp"), SessionKind::Omp, Some(&temp.0), &mut found).unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].agent_session_id.as_str(), found[0].title.as_str()), ("omp-1", "Default sessions to TUI"));
    }

    #[test]
    fn zcode_lists_live_root_conversations_in_the_directory() {
        let temp = Temp::new();
        let cwd = temp.0.to_string_lossy().to_string();
        let db = temp.0.join("db.sqlite");
        let conn = Connection::open(&db).unwrap();
        conn.execute_batch("CREATE TABLE session (id TEXT PRIMARY KEY, parent_id TEXT, directory TEXT NOT NULL,
            title TEXT NOT NULL, time_updated INTEGER NOT NULL, task_type TEXT NOT NULL DEFAULT 'interactive',
            time_deleted INTEGER);").unwrap();
        for (id, parent, dir, task, deleted) in [
            ("sess_live", None, cwd.as_str(), "interactive", None),
            ("sess_child", Some("sess_live"), cwd.as_str(), "subagent_child", None),
            ("sess_side", None, cwd.as_str(), "selection_side_chat", None),
            ("sess_gone", None, cwd.as_str(), "interactive", Some(5)),
            ("sess_other", None, "/elsewhere", "interactive", None),
        ] {
            conn.execute("INSERT INTO session VALUES (?1, ?2, ?3, 'Fix  the\nlogin', 7, ?4, ?5)",
                rusqlite::params![id, parent, dir, task, deleted]).unwrap();
        }
        drop(conn);
        let mut found = Vec::new();
        scan_zcode(Some(db), Some(&temp.0), &mut found).unwrap();
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].agent_session_id.as_str(), found[0].title.as_str()), ("sess_live", "Fix the login"));
        found.clear();
        scan_zcode(Some(temp.0.join("missing.sqlite")), Some(&temp.0), &mut found).unwrap();
        assert!(found.is_empty());
    }

    #[test]
    fn group_discovered_projects_aggregates_agents_filters_noise_and_batch_imports() {
        let temp = Temp::new();
        let proj_a = temp.0.join("alpha-app");
        let proj_b = temp.0.join("beta-api");
        let home_dir = temp.0.join("fake-home");
        let missing = temp.0.join("deleted-project");
        std::fs::create_dir_all(&proj_a).unwrap();
        std::fs::create_dir_all(&proj_b).unwrap();
        std::fs::create_dir_all(&home_dir).unwrap();

        let sessions = vec![
            HistoricalSession {
                kind: SessionKind::Claude, agent_session_id: "c-1".into(), title: "Add auth".into(),
                cwd: proj_a.to_string_lossy().into_owned(), updated_at: 300, imported: false,
            },
            HistoricalSession {
                kind: SessionKind::Codex, agent_session_id: "x-1".into(), title: "Fix tests".into(),
                cwd: proj_a.to_string_lossy().into_owned(), updated_at: 200, imported: false,
            },
            HistoricalSession {
                kind: SessionKind::Opencode, agent_session_id: "o-1".into(), title: "Refactor API".into(),
                cwd: proj_b.to_string_lossy().into_owned(), updated_at: 500, imported: false,
            },
            HistoricalSession {
                kind: SessionKind::Claude, agent_session_id: "home-1".into(), title: "Noise in home".into(),
                cwd: home_dir.to_string_lossy().into_owned(), updated_at: 999, imported: false,
            },
            HistoricalSession {
                kind: SessionKind::Codex, agent_session_id: "gone-1".into(), title: "Deleted repo".into(),
                cwd: missing.to_string_lossy().into_owned(), updated_at: 999, imported: false,
            },
        ];

        let grouped = group_discovered_projects(
            sessions.clone(), &[], &[], Some(home_dir.as_path()), Some(temp.0.as_path()),
        );
        assert_eq!(grouped.len(), 2);
        // Most recently updated project comes first.
        assert_eq!(grouped[0].name, "beta-api");
        assert_eq!(grouped[0].session_count, 1);
        assert_eq!(grouped[0].agents, vec![SessionKind::Opencode]);
        assert_eq!(grouped[1].name, "alpha-app");
        assert_eq!(grouped[1].session_count, 2);
        assert_eq!(grouped[1].sessions.len(), 2);
        assert_eq!(grouped[1].importable_session_count, 2);
        assert_eq!(grouped[1].agents, vec![SessionKind::Claude, SessionKind::Codex]);
        assert!(!grouped[1].imported);

        // Batch-import alpha-app (filtered to Codex only via selected_sessions) and beta-api (folder only).
        let db = crate::db::Db::open(&temp.0.join("app.db")).unwrap();
        let ctx = AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(temp.0.clone(), db)));
        let imported = import_discovered_projects(&ctx, vec![
            ProjectImportRequest {
                directory: proj_a.to_string_lossy().into_owned(),
                import_sessions: true,
                max_sessions: None,
                agent_kinds: None,
                selected_sessions: Some(vec![Selection { kind: SessionKind::Codex, agent_session_id: "x-1".into() }]),
            },
            ProjectImportRequest {
                directory: proj_b.to_string_lossy().into_owned(),
                import_sessions: false,
                max_sessions: None,
                agent_kinds: None,
                selected_sessions: None,
            },
        ], sessions.clone(), Vec::new()).unwrap();
        assert_eq!(imported.total_projects, 2);
        assert_eq!(imported.total_sessions, 1);
        assert_eq!(imported.projects[0].imported_sessions.len(), 1);
        assert_eq!(imported.projects[0].imported_sessions[0].agent_session_id.as_deref(), Some("x-1"));
        assert_eq!(imported.projects[0].imported_sessions[0].engine, "chat");
        assert!(imported.projects[1].imported_sessions.is_empty());

        // Importing alpha-app again with agent_kinds=[Claude] brings in only the remaining Claude session.
        let second = import_discovered_projects(&ctx, vec![
            ProjectImportRequest {
                directory: proj_a.to_string_lossy().into_owned(),
                import_sessions: true,
                max_sessions: Some(10),
                agent_kinds: Some(vec![SessionKind::Claude]),
                selected_sessions: None,
            },
        ], sessions.clone(), Vec::new()).unwrap();
        assert_eq!(second.total_sessions, 1);
        assert_eq!(second.projects[0].imported_sessions[0].agent_session_id.as_deref(), Some("c-1"));

        // Re-grouping reflects already-imported projects and zero remaining importable sessions on alpha-app.
        let (existing_projects, existing_sessions) = {
            let conn = ctx.db().conn.lock().unwrap();
            (repo::list_tree(&conn).unwrap().projects, repo::list_all_sessions(&conn).unwrap())
        };
        let after = group_discovered_projects(
            sessions, &existing_projects, &existing_sessions, Some(home_dir.as_path()), Some(temp.0.as_path()),
        );
        let alpha = after.iter().find(|p| p.name == "alpha-app").unwrap();
        assert!(alpha.imported);
        assert_eq!(alpha.importable_session_count, 0);
    }

    #[test]
    fn lists_resumable_claude_conversations_in_directory() {
        let temp = Temp::new();
        let work_dir = temp.0.join("repo");
        let other_dir = temp.0.join("other");
        std::fs::create_dir_all(&work_dir).unwrap();
        std::fs::create_dir_all(&other_dir).unwrap();
        let proj = temp.0.join("projects/slug");
        std::fs::create_dir_all(&proj).unwrap();

        let first = proj.join("sess-1.jsonl");
        let second = proj.join("sess-2.jsonl");
        let foreign = proj.join("sess-other.jsonl");
        std::fs::write(
            &first,
            format!(
                "{}\n{}\n",
                serde_json::json!({"sessionId":"sess-1","cwd":work_dir,"type":"user","message":{"content":"Initial prompt"}}),
                serde_json::json!({"type":"custom-title","customTitle":"Renamed Thread","sessionId":"sess-1"}),
            ),
        )
        .unwrap();
        std::fs::write(
            &second,
            format!(
                "{}\n",
                serde_json::json!({"sessionId":"sess-2","cwd":work_dir,"type":"user","message":{"content":"Second thread"}}),
            ),
        )
        .unwrap();
        std::fs::write(
            &foreign,
            format!(
                "{}\n",
                serde_json::json!({"sessionId":"sess-other","cwd":other_dir,"type":"user","message":{"content":"Wrong dir"}}),
            ),
        )
        .unwrap();

        let list = list_claude_resumable_in(&temp.0.join("projects"), &work_dir, Some("sess-1")).unwrap();
        assert_eq!(list.len(), 2);
        let s1 = list.iter().find(|c| c.agent_session_id == "sess-1").unwrap();
        assert_eq!(s1.title, "Renamed Thread");
        assert!(s1.current);
        assert!(s1.size_bytes > 0);
        let s2 = list.iter().find(|c| c.agent_session_id == "sess-2").unwrap();
        assert_eq!(s2.title, "Second thread");
        assert!(!s2.current);
    }
}
