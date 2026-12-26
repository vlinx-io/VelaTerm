//! Optional cleanup of native agent conversations when deleting VelaTerm sessions.
//!
//! Supported agents:
//! - Codex: archives the thread via `codex app-server` (`thread/archive`) so it leaves the active
//!   Codex conversation list cleanly while staying consistent with Codex's own index.
//! - Claude: deletes `~/.claude/projects/*/<id>.jsonl`, any sibling `<id>/` data directory, and
//!   prunes matching entries from `sessions-index.json` when present.
//! - Antigravity: invokes `agy conversations clean --yes <id>` when available and falls back to
//!   removing local `~/.gemini/antigravity-cli` conversation files.

use std::io::ErrorKind;
use std::path::Path;
use std::process::Stdio;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::host::AppCtx;
use crate::models::SessionKind;

const AGY_CLEAN_TIMEOUT: Duration = Duration::from_secs(15);

/// A deduplicated native conversation targeted for cleanup after its VelaTerm session is deleted.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NativeSessionTarget {
    pub kind: SessionKind,
    pub native_id: String,
    pub agent_path: Option<String>,
}

/// Whether VelaTerm supports deleting or archiving native conversations for this agent kind.
pub fn supports_native_delete(kind: SessionKind) -> bool {
    matches!(
        kind,
        SessionKind::Codex | SessionKind::Claude | SessionKind::Antigravity
    )
}

/// Reject empty or path-traversal identifiers before touching disk or invoking a CLI.
pub fn is_valid_native_id(kind: SessionKind, id: &str) -> bool {
    let trimmed = id.trim();
    if trimmed.is_empty() || trimmed.len() > 256 || trimmed.contains("..") {
        return false;
    }
    match kind {
        SessionKind::Antigravity => crate::agent::antigravity::native_id(trimmed),
        SessionKind::Claude | SessionKind::Codex => trimmed
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.')),
        _ => false,
    }
}

/// Delete or archive one native conversation for a supported agent.
pub fn delete_native_session(ctx: &AppCtx, target: &NativeSessionTarget) -> Result<(), String> {
    let native_id = target.native_id.trim();
    if !supports_native_delete(target.kind) {
        return Ok(());
    }
    if !is_valid_native_id(target.kind, native_id) {
        return Err("Invalid native session identifier".to_string());
    }
    match target.kind {
        SessionKind::Codex => delete_codex_session(ctx, native_id, target.agent_path.as_deref()),
        SessionKind::Claude => delete_claude_session(native_id),
        SessionKind::Antigravity => {
            delete_antigravity_session(ctx, native_id, target.agent_path.as_deref())
        }
        _ => Ok(()),
    }
}

/// Archive a Codex thread through `codex app-server` (`thread/archive`).
fn delete_codex_session(
    ctx: &AppCtx,
    native_id: &str,
    agent_path: Option<&str>,
) -> Result<(), String> {
    let bin = crate::agent::executable::resolve(ctx, SessionKind::Codex, agent_path);
    match crate::agent::transcript::codex_request(
        bin.as_deref(),
        "thread/archive",
        json!({ "threadId": native_id }),
    ) {
        Ok(_) => Ok(()),
        Err(err) if is_benign_codex_archive_error(&err) => Ok(()),
        Err(err) => Err(format!("Codex: {err}")),
    }
}

fn is_benign_codex_archive_error(err: &str) -> bool {
    let lower = err.to_ascii_lowercase();
    lower.contains("not found")
        || lower.contains("does not exist")
        || lower.contains("no such thread")
        || lower.contains("already archived")
}

/// Remove a Claude Code transcript and sibling session directory under `~/.claude/projects`.
fn delete_claude_session(native_id: &str) -> Result<(), String> {
    let Some(projects) = super::resume::claude_home().map(|h| h.join("projects")) else {
        return Ok(());
    };
    delete_claude_session_in(&projects, native_id).map_err(|e| format!("Claude: {e}"))
}

pub(crate) fn delete_claude_session_in(projects: &Path, native_id: &str) -> Result<(), String> {
    if !is_valid_native_id(SessionKind::Claude, native_id) {
        return Err("Invalid Claude session identifier".to_string());
    }
    let entries = match std::fs::read_dir(projects) {
        Ok(entries) => entries,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(format!("Failed to read Claude projects directory: {e}")),
    };
    let jsonl_name = format!("{native_id}.jsonl");
    for entry in entries.flatten() {
        let project_dir = entry.path();
        if !project_dir.is_dir() {
            continue;
        }
        let jsonl = project_dir.join(&jsonl_name);
        let mut touched = false;
        if jsonl.is_file() {
            std::fs::remove_file(&jsonl)
                .map_err(|e| format!("Failed to remove Claude transcript: {e}"))?;
            touched = true;
        }
        let sibling_dir = project_dir.join(native_id);
        if sibling_dir.is_dir() {
            std::fs::remove_dir_all(&sibling_dir)
                .map_err(|e| format!("Failed to remove Claude session directory: {e}"))?;
            touched = true;
        }
        let index_path = project_dir.join("sessions-index.json");
        if index_path.is_file() && (touched || index_contains_session(&index_path, native_id)) {
            prune_claude_sessions_index(&index_path, native_id)?;
        }
    }
    Ok(())
}

fn index_contains_session(index_path: &Path, native_id: &str) -> bool {
    std::fs::read_to_string(index_path)
        .ok()
        .is_some_and(|raw| raw.contains(native_id))
}

fn prune_claude_sessions_index(index_path: &Path, native_id: &str) -> Result<(), String> {
    let raw = match std::fs::read_to_string(index_path) {
        Ok(raw) => raw,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(format!("Failed to read Claude sessions index: {e}")),
    };
    let Ok(mut doc) = serde_json::from_str::<Value>(&raw) else {
        return Ok(());
    };
    let changed = match &mut doc {
        Value::Array(items) => retain_non_matching_index_entries(items, native_id),
        Value::Object(map) => match map.get_mut("entries") {
            Some(Value::Array(items)) => retain_non_matching_index_entries(items, native_id),
            _ => false,
        },
        _ => false,
    };
    if !changed {
        return Ok(());
    }
    let serialized = serde_json::to_string_pretty(&doc)
        .map_err(|e| format!("Failed to serialize Claude sessions index: {e}"))?;
    let tmp = index_path.with_extension("json.vlx-tmp");
    std::fs::write(&tmp, serialized)
        .map_err(|e| format!("Failed to write Claude sessions index: {e}"))?;
    if let Err(e) = std::fs::rename(&tmp, index_path) {
        let _ = std::fs::remove_file(&tmp);
        return Err(format!("Failed to update Claude sessions index: {e}"));
    }
    Ok(())
}

fn retain_non_matching_index_entries(items: &mut Vec<Value>, native_id: &str) -> bool {
    let before = items.len();
    items.retain(|entry| {
        let sid = entry
            .get("sessionId")
            .or_else(|| entry.get("session_id"))
            .or_else(|| entry.get("id"))
            .and_then(Value::as_str);
        sid != Some(native_id)
    });
    items.len() != before
}

/// Remove an Antigravity conversation via `agy conversations clean --yes <id>`, falling back to
/// local `~/.gemini/antigravity-cli` file cleanup when the CLI cannot run.
fn delete_antigravity_session(
    ctx: &AppCtx,
    native_id: &str,
    agent_path: Option<&str>,
) -> Result<(), String> {
    let bin = crate::agent::executable::resolve(ctx, SessionKind::Antigravity, agent_path);
    let cli_err = match bin.as_deref() {
        Some(program) => match run_antigravity_clean(program, native_id) {
            Ok(()) => return Ok(()),
            Err(err) => Some(err),
        },
        None => None,
    };
    if let Some(cli_home) = crate::host::home_dir().map(|h| h.join(".gemini/antigravity-cli")) {
        let removed = delete_antigravity_files_in(&cli_home, native_id)
            .map_err(|e| format!("Antigravity: {e}"))?;
        if removed || cli_err.is_none() {
            return Ok(());
        }
    }
    if let Some(err) = cli_err {
        if is_benign_antigravity_clean_error(&err) {
            return Ok(());
        }
        return Err(format!("Antigravity: {err}"));
    }
    Ok(())
}

fn is_benign_antigravity_clean_error(err: &str) -> bool {
    let lower = err.to_ascii_lowercase();
    lower.contains("not found")
        || lower.contains("no matching")
        || lower.contains("no conversations")
        || lower.contains("does not exist")
}

fn run_antigravity_clean(program: &str, native_id: &str) -> Result<(), String> {
    let mut command = crate::host::command(program);
    command
        .args(["conversations", "clean", "--yes", native_id])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = command
        .spawn()
        .map_err(|e| format!("Failed to launch Antigravity CLI: {e}"))?;
    let deadline = Instant::now() + AGY_CLEAN_TIMEOUT;
    loop {
        match child.try_wait() {
            Ok(Some(_)) => {
                let output = child
                    .wait_with_output()
                    .map_err(|e| format!("Failed to read Antigravity CLI output: {e}"))?;
                if output.status.success() {
                    return Ok(());
                }
                let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
                let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
                let detail = if !stderr.is_empty() { stderr } else { stdout };
                return Err(if detail.is_empty() {
                    format!("CLI exited with status {}", output.status)
                } else {
                    detail
                });
            }
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err("Timed out while removing Antigravity conversation".to_string());
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(e) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("Failed while waiting for Antigravity CLI: {e}"));
            }
        }
    }
}

/// Remove local Antigravity conversation artifacts under `<cli_home>`. Returns `true` if any file
/// or directory existed and was removed.
pub(crate) fn delete_antigravity_files_in(cli_home: &Path, native_id: &str) -> Result<bool, String> {
    if !is_valid_native_id(SessionKind::Antigravity, native_id) {
        return Err("Invalid Antigravity conversation identifier".to_string());
    }
    let mut removed = false;
    let conv_dir = cli_home.join("conversations");
    for ext in ["db", "db-wal", "db-shm", "pb"] {
        let path = conv_dir.join(format!("{native_id}.{ext}"));
        if path.is_file() {
            std::fs::remove_file(&path)
                .map_err(|e| format!("Failed to remove Antigravity conversation file: {e}"))?;
            removed = true;
        }
    }
    let annotation = cli_home
        .join("annotations")
        .join(format!("{native_id}.pbtxt"));
    if annotation.is_file() {
        std::fs::remove_file(&annotation)
            .map_err(|e| format!("Failed to remove Antigravity annotation file: {e}"))?;
        removed = true;
    }
    let brain_dir = cli_home.join("brain").join(native_id);
    if brain_dir.is_dir() {
        std::fs::remove_dir_all(&brain_dir)
            .map_err(|e| format!("Failed to remove Antigravity brain directory: {e}"))?;
        removed = true;
    }
    Ok(removed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicU64, Ordering};

    static SEQ: AtomicU64 = AtomicU64::new(0);

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(label: &str) -> Self {
            let n = SEQ.fetch_add(1, Ordering::Relaxed);
            let dir = std::env::temp_dir().join(format!(
                "vlx-native-delete-{label}-{}-{n}",
                std::process::id()
            ));
            std::fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn supports_codex_claude_and_antigravity_only() {
        assert!(supports_native_delete(SessionKind::Codex));
        assert!(supports_native_delete(SessionKind::Claude));
        assert!(supports_native_delete(SessionKind::Antigravity));
        assert!(!supports_native_delete(SessionKind::Terminal));
        assert!(!supports_native_delete(SessionKind::Opencode));
        assert!(!supports_native_delete(SessionKind::Browser));
    }

    #[test]
    fn rejects_invalid_or_traversal_native_ids() {
        assert!(!is_valid_native_id(SessionKind::Claude, ""));
        assert!(!is_valid_native_id(SessionKind::Claude, "../escape"));
        assert!(!is_valid_native_id(SessionKind::Claude, "a/b"));
        assert!(!is_valid_native_id(SessionKind::Codex, "..\\escape"));
        assert!(!is_valid_native_id(SessionKind::Antigravity, "../bad"));
        assert!(is_valid_native_id(
            SessionKind::Claude,
            "550e8400-e29b-41d4-a716-446655440000"
        ));
        assert!(is_valid_native_id(
            SessionKind::Antigravity,
            "550e8400-e29b-41d4-a716-446655440000"
        ));
    }

    #[test]
    fn claude_delete_removes_jsonl_subdir_and_prunes_sessions_index() {
        let tmp = TempDir::new("claude");
        let project = tmp.0.join("-Users-demo-project");
        let target_id = "claude-sess-1";
        let keep_id = "claude-sess-2";
        std::fs::create_dir_all(project.join(target_id).join("subagents")).unwrap();
        std::fs::write(project.join(format!("{target_id}.jsonl")), "{}\n").unwrap();
        std::fs::write(
            project.join(target_id).join("subagents/agent-1.jsonl"),
            "{}\n",
        )
        .unwrap();
        std::fs::write(project.join(format!("{keep_id}.jsonl")), "{}\n").unwrap();
        std::fs::write(
            project.join("sessions-index.json"),
            serde_json::to_string_pretty(&json!({
                "version": 1,
                "entries": [
                    { "sessionId": target_id, "summary": "gone" },
                    { "sessionId": keep_id, "summary": "kept" }
                ]
            }))
            .unwrap(),
        )
        .unwrap();

        delete_claude_session_in(&tmp.0, target_id).unwrap();

        assert!(!project.join(format!("{target_id}.jsonl")).exists());
        assert!(!project.join(target_id).exists());
        assert!(project.join(format!("{keep_id}.jsonl")).exists());
        let index: Value = serde_json::from_str(
            &std::fs::read_to_string(project.join("sessions-index.json")).unwrap(),
        )
        .unwrap();
        let entries = index["entries"].as_array().unwrap();
        assert_eq!(entries.len(), 1);
        assert_eq!(entries[0]["sessionId"].as_str(), Some(keep_id));

        // Second call is idempotent when files are already gone.
        delete_claude_session_in(&tmp.0, target_id).unwrap();
    }

    #[test]
    fn antigravity_file_cleanup_removes_only_matching_conversation_artifacts() {
        let tmp = TempDir::new("agy");
        let target_id = "2ef94978-325f-4d66-89fd-022a30827479";
        let keep_id = "11111111-2222-3333-4444-555555555555";
        std::fs::create_dir_all(tmp.0.join("conversations")).unwrap();
        std::fs::create_dir_all(tmp.0.join("annotations")).unwrap();
        std::fs::create_dir_all(tmp.0.join("brain").join(target_id).join("logs")).unwrap();
        std::fs::create_dir_all(tmp.0.join("brain").join(keep_id)).unwrap();
        for ext in ["db", "db-wal", "db-shm", "pb"] {
            std::fs::write(tmp.0.join("conversations").join(format!("{target_id}.{ext}")), "x").unwrap();
        }
        std::fs::write(tmp.0.join("conversations").join(format!("{keep_id}.db")), "y").unwrap();
        std::fs::write(tmp.0.join("annotations").join(format!("{target_id}.pbtxt")), "a").unwrap();
        std::fs::write(tmp.0.join("brain").join(target_id).join("logs/transcript.jsonl"), "{}").unwrap();

        assert!(delete_antigravity_files_in(&tmp.0, target_id).unwrap());

        for ext in ["db", "db-wal", "db-shm", "pb"] {
            assert!(!tmp.0.join("conversations").join(format!("{target_id}.{ext}")).exists());
        }
        assert!(!tmp.0.join("annotations").join(format!("{target_id}.pbtxt")).exists());
        assert!(!tmp.0.join("brain").join(target_id).exists());
        assert!(tmp.0.join("conversations").join(format!("{keep_id}.db")).exists());
        assert!(tmp.0.join("brain").join(keep_id).exists());

        // Idempotent when nothing remains.
        assert!(!delete_antigravity_files_in(&tmp.0, target_id).unwrap());
    }
}
