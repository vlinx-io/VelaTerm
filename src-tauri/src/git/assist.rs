//! Git workbench helpers that combine repository state with agent sessions: drafting a commit message
//! with a headless coding agent, and attributing changed files to the sessions that edited them.

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::Duration;

use crate::host::AppCtx;
use crate::models::SessionKind;

type Result<T> = std::result::Result<T, String>;

const MAX_PATCH: usize = 100 * 1024;
const MAX_PR_TEMPLATE: usize = 16 * 1024;
const DRAFT_TIMEOUT: Duration = Duration::from_secs(90);

const PR_TEMPLATE_CANDIDATES: &[&str] = &[
    ".github/pull_request_template.md",
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".gitlab/merge_request_templates/Default.md",
    ".gitlab/merge_request_templates/default.md",
    ".gitlab/merge_request_template.md",
    ".gitlab/MERGE_REQUEST_TEMPLATE.md",
    ".gitea/pull_request_template.md",
    ".gitea/PULL_REQUEST_TEMPLATE.md",
    "pull_request_template.md",
    "PULL_REQUEST_TEMPLATE.md",
    "docs/pull_request_template.md",
    "docs/PULL_REQUEST_TEMPLATE.md",
];

fn git_text(cwd: &str, args: &[&str]) -> Result<String> {
    let out = crate::host::command("git")
        .arg("-C")
        .arg(cwd)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_OPTIONAL_LOCKS", "0")
        .args(args)
        .output()
        .map_err(|e| format!("Failed to run git: {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() { "Git command failed".into() } else { err });
    }
    Ok(String::from_utf8_lossy(&out.stdout).into_owned())
}

fn toplevel(cwd: &str) -> Result<String> {
    if cwd.is_empty() { return Err("Missing working directory".into()); }
    Ok(git_text(cwd, &["rev-parse", "--show-toplevel"])?.trim().to_string())
}

fn truncate(text: &mut String, limit: usize) -> bool {
    if text.len() <= limit { return false; }
    let mut end = limit;
    while !text.is_char_boundary(end) { end -= 1; }
    text.truncate(end);
    true
}

fn draft_prompt(stat: &str, patch: &str, subjects: &str) -> String {
    let recent = if subjects.trim().is_empty() { "(no previous commits)".to_string() } else { subjects.trim_end().to_string() };
    format!("Write a Git commit message for the staged changes below.\n\
        Rules:\n\
        - Output only the commit message text. No preamble, explanation, quotes or code fences.\n\
        - First line: a subject of at most 72 characters that follows the style and language of the repository's recent subjects.\n\
        - Optionally add a blank line and a short body wrapped at 72 characters that explains what changed and why.\n\
        - Do not invent changes that are not in the diff.\n\n\
        Recent commit subjects:\n{recent}\n\n\
        Staged change summary:\n{}\n\n\
        Staged diff:\n{}\n", stat.trim_end(), patch.trim_end())
}

/// Strip wrappers some agents add despite instructions: surrounding code fences or matching quotes.
fn clean_message(text: &str) -> String {
    let mut text = text.trim();
    if let Some(rest) = text.strip_prefix("```") {
        text = rest.split_once('\n').map(|(_, body)| body).unwrap_or("");
        text = text.trim_end().strip_suffix("```").unwrap_or(text).trim();
    }
    for quote in ['"', '\'', '`'] {
        if text.len() >= 2 && text.starts_with(quote) && text.ends_with(quote) && !text[1..text.len() - 1].contains(quote) {
            text = text[1..text.len() - 1].trim();
        }
    }
    text.to_string()
}

/// Draft a commit message for the staged changes of the repository containing `cwd`.
pub fn draft_message(
    app: &AppCtx,
    cwd: &str,
    caller: Option<SessionKind>,
    guard: impl Fn(&str) -> Result<()>,
) -> Result<Value> {
    let root = toplevel(cwd)?;
    guard(&root)?;
    let stat = git_text(&root, &["diff", "--cached", "--stat", "--no-color"])?;
    if stat.trim().is_empty() { return Err("Stage changes before drafting a message".into()); }
    let mut patch = git_text(&root, &["diff", "--cached", "--no-color", "--no-ext-diff", "--no-textconv"])?;
    if truncate(&mut patch, MAX_PATCH) { patch.push_str("\n[The diff was truncated here because it is too large.]\n"); }
    let subjects = git_text(&root, &["log", "-n", "10", "--format=%s"]).unwrap_or_default();
    let prompt = draft_prompt(&stat, &patch, &subjects);
    let picked = crate::agent::headless::pick(app, None, caller, prompt.len())
        .ok_or("No coding agent CLI is available to draft a message")?;
    let answer = run_agent(&picked, "git_draft_message", "git-draft-message-v1", "commit_message_text", &prompt, Path::new(&root))?;
    let text = clean_message(&answer);
    if text.is_empty() { return Err("The coding agent returned an empty message".into()); }
    Ok(json!({"text":text}))
}

/// Read the first repository pull/merge request template found in conventional paths.
fn read_pr_template(root: &str) -> String {
    let base = Path::new(root);
    for rel in PR_TEMPLATE_CANDIDATES {
        let Ok(mut text) = std::fs::read_to_string(base.join(rel)) else { continue };
        let trimmed = text.trim();
        if trimmed.is_empty() { continue; }
        text = trimmed.to_string();
        truncate(&mut text, MAX_PR_TEMPLATE);
        return text;
    }
    String::new()
}

fn pr_draft_prompt(
    branch: &str,
    base: &str,
    commits: &str,
    files: &str,
    patch: &str,
    template: &str,
) -> String {
    let template_section = if template.is_empty() {
        "(none)".to_string()
    } else {
        template.to_string()
    };
    format!(
        "You are generating pull request details from a Git branch diff.\n\
        Return ONLY a compact JSON object with this exact shape:\n\
        {{\"title\":\"concise title\",\"body\":\"markdown description\",\"draft\":false}}\n\n\
        Rules:\n\
        - Use the commits and diff below as the source of truth; never invent changes.\n\
        - Match the language and tone of the commit messages (English if mixed or unclear).\n\
        - title: concise, specific, no trailing period.\n\
        - body: clear Markdown summary starting with `## Summary` (or preserving the repository template headings and checklists when a template is provided).\n\
        - draft: true only when changes clearly look unfinished, WIP, or unsafe to review; otherwise false.\n\
        - Output raw JSON only, with no prose, explanation, or code fences.\n\n\
        Head branch: {branch}\n\
        Base branch: {base}\n\n\
        Repository PR template:\n{template_section}\n\n\
        Commits:\n{}\n\n\
        Changed files:\n{}\n\n\
        Diff:\n```diff\n{}\n```\n",
        if commits.trim().is_empty() { "(none)" } else { commits.trim_end() },
        if files.trim().is_empty() { "(none)" } else { files.trim_end() },
        patch.trim_end(),
    )
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ParsedPrDraft {
    title: String,
    body: String,
    draft: bool,
}

/// Extract a JSON object from an agent reply that may wrap it in code fences or brief prose.
fn extract_json_object(raw: &str) -> &str {
    let mut text = raw.trim();
    if let Some(rest) = text.strip_prefix("```") {
        text = rest.split_once('\n').map(|(_, body)| body).unwrap_or(rest);
        text = text.trim_end().strip_suffix("```").unwrap_or(text).trim();
    }
    if let (Some(start), Some(end)) = (text.find('{'), text.rfind('}')) {
        if end > start {
            return &text[start..=end];
        }
    }
    text
}

fn parse_pr_draft_json(raw: &str, fallback_title: &str, fallback_body: &str) -> Result<ParsedPrDraft> {
    let json_text = extract_json_object(raw);
    let value: Value = serde_json::from_str(json_text)
        .map_err(|_| "The coding agent returned an unreadable pull request draft".to_string())?;
    let obj = value
        .as_object()
        .ok_or_else(|| "The coding agent returned an unreadable pull request draft".to_string())?;
    let title = obj
        .get("title")
        .and_then(Value::as_str)
        .map(|s| s.trim().trim_end_matches('.').trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| fallback_title.trim().to_string());
    let body = obj
        .get("body")
        .and_then(Value::as_str)
        .map(|s| s.trim_end().to_string())
        .unwrap_or_else(|| fallback_body.trim_end().to_string());
    let draft = obj.get("draft").and_then(Value::as_bool).unwrap_or(false);
    if title.is_empty() {
        return Err("The coding agent returned an empty pull request title".into());
    }
    Ok(ParsedPrDraft { title, body, draft })
}

/// Draft a pull/merge request title, description, and draft flag for the current branch relative to `base`.
pub fn draft_pull_request(
    app: &AppCtx,
    cwd: &str,
    base: Option<&str>,
    caller: Option<SessionKind>,
    guard: impl Fn(&str) -> Result<()>,
) -> Result<Value> {
    let root = toplevel(cwd)?;
    guard(&root)?;
    let cmp = super::compare::compare(&root, base)?
        .ok_or("No base branch is available to compare against")?;
    if cmp.ahead == 0 {
        return Err("No new commits on this branch to open a pull request".into());
    }
    let branch = git_text(&root, &["symbolic-ref", "--quiet", "--short", "HEAD"])
        .map(|s| s.trim().to_string())
        .unwrap_or_default();
    let range = format!("{}..{}", cmp.merge_base, cmp.head);
    let commits = git_text(&root, &[
        "log", "--no-show-signature", "--no-color", "--pretty=format:- %s", "--max-count=50", &range,
    ]).unwrap_or_default();
    let files = git_text(&root, &[
        "-c", "core.quotePath=false", "diff", "--name-status", "--no-color", &range,
    ]).unwrap_or_default();
    let mut patch = git_text(&root, &[
        "-c", "core.quotePath=false", "diff", "--patch", "--minimal", "--no-color", "--no-ext-diff", "--no-textconv", &range,
    ]).unwrap_or_default();
    if truncate(&mut patch, MAX_PATCH) {
        patch.push_str("\n[The diff was truncated here because it is too large.]\n");
    }
    let template = read_pr_template(&root);
    let prompt = pr_draft_prompt(&branch, &cmp.base, &commits, &files, &patch, &template);
    let picked = crate::agent::headless::pick(app, None, caller, prompt.len())
        .ok_or("No coding agent CLI is available to draft pull request details")?;
    let answer = run_agent(
        &picked,
        "git_draft_pull_request",
        "git-draft-pr-v1",
        "pull_request_draft",
        &prompt,
        Path::new(&root),
    )?;
    let fallback_title = if cmp.suggested_title.is_empty() { branch.as_str() } else { cmp.suggested_title.as_str() };
    let parsed = parse_pr_draft_json(&answer, fallback_title, &cmp.suggested_body)?;
    Ok(json!({
        "base": cmp.base,
        "title": parsed.title,
        "body": parsed.body,
        "draft": parsed.draft,
    }))
}

/// Run the headless agent with audit records that carry a hash, never the diff itself.
fn run_agent(
    picked: &crate::agent::headless::Summarizer,
    goal: &str,
    schema: &str,
    entity_type: &str,
    prompt: &str,
    cwd: &Path,
) -> Result<String> {
    use sha2::{Digest, Sha256};
    let agent = picked.kind.as_str();
    crate::diagnostics::record("INFO", "ai_request", json!({
        "event":"ai_request","step":goal,"method":"AI","agent":agent,"model":"configured_default","effort":"configured_default",
        "interface":format!("{agent} CLI"),"goal":goal,"inputType":"text","originalChars":prompt.chars().count(),
        "sentChars":prompt.chars().count(),"truncated":false,"imageCount":0,"schema":schema,
        "preview":"[git diff redacted]","sha256":format!("{:x}",Sha256::digest(prompt.as_bytes())),
        "inputCount":1,"outputCount":0,"status":"started","durationMs":0
    }));
    let started = std::time::Instant::now();
    match crate::agent::headless::run_selected(picked, prompt, None, Some(cwd), DRAFT_TIMEOUT) {
        Ok(answer) => {
            crate::diagnostics::record("INFO", "ai_response", json!({
                "event":"ai_response","step":goal,"method":"AI","agent":agent,"model":"configured_default","effort":"configured_default",
                "responseBytes":answer.len(),"sha256":format!("{:x}",Sha256::digest(answer.as_bytes())),
                "tokenUsage":Value::Null,"tokenUsageAvailable":false,"inputCount":1,"outputCount":1,
                "entityType":entity_type,"status":"completed","durationMs":started.elapsed().as_millis() as u64
            }));
            Ok(answer)
        }
        Err(error) => {
            crate::diagnostics::record("ERROR", "ai_response", json!({
                "event":"ai_response","step":goal,"method":"AI","agent":agent,"model":"configured_default","effort":"configured_default",
                "inputCount":1,"outputCount":0,"status":"failed","durationMs":started.elapsed().as_millis() as u64
            }));
            Err(error.to_string())
        }
    }
}

/// Canonical form of a path that may no longer exist: resolve its nearest existing ancestor.
fn resolve(path: &Path) -> Option<PathBuf> {
    if let Ok(real) = path.canonicalize() { return Some(real); }
    let mut missing = Vec::new();
    let mut current = path;
    loop {
        missing.push(current.file_name()?.to_os_string());
        current = current.parent()?;
        if let Ok(real) = current.canonicalize() {
            return Some(missing.iter().rev().fold(real, |acc, part| acc.join(part)));
        }
    }
}

/// Repository-relative path with `/` separators, or None when outside the repository or inside `.git`.
fn relative(top: &Path, path: &Path) -> Option<String> {
    let rest = resolve(path)?.strip_prefix(top).ok()?.to_path_buf();
    let parts: Vec<String> = rest.components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
    if parts.is_empty() || parts.iter().any(|p| p.eq_ignore_ascii_case(".git") || p == "..") { return None; }
    Some(parts.join("/"))
}

/// Files each agent session working in this repository has edited, as repository-relative paths.
pub fn session_changes(app: &AppCtx, cwd: &str, guard: impl Fn(&str) -> Result<()>) -> Result<Value> {
    let root = toplevel(cwd)?;
    guard(&root)?;
    let top = Path::new(&root).canonicalize().map_err(|e| e.to_string())?;
    let sessions = {
        let db = app.db();
        let conn = db.conn.lock().map_err(|_| "Database unavailable".to_string())?;
        crate::db::repo::list_all_sessions(&conn)?
    };
    let mut owners: HashMap<PathBuf, Option<PathBuf>> = HashMap::new();
    let mut rows = Vec::new();
    for session in sessions {
        if session.archived_at.is_some() || matches!(session.kind, SessionKind::Terminal | SessionKind::Browser) { continue; }
        let Some(agent_id) = session.agent_session_id.as_deref().filter(|s| !s.trim().is_empty()) else { continue };
        let Some(dir) = session.worktree_path.as_deref().filter(|s| !s.trim().is_empty())
            .or(session.cwd.as_deref().filter(|s| !s.trim().is_empty())) else { continue };
        let Ok(dir) = Path::new(dir).canonicalize() else { continue };
        // Cheap prefilter; nested linked worktrees also sit under the top, so confirm the owning repository.
        if !dir.starts_with(&top) { continue; }
        let owner = owners.entry(dir.clone()).or_insert_with(|| {
            git_text(&dir.to_string_lossy(), &["rev-parse", "--show-toplevel"]).ok()
                .and_then(|t| Path::new(t.trim()).canonicalize().ok())
        });
        if owner.as_deref() != Some(top.as_path()) { continue; }
        // One unreadable recording must not hide every other session's changes.
        let Ok(edits) = crate::agent::transcript::session_edited_files(session.kind, agent_id, &dir) else { continue };
        let mut paths: Vec<String> = edits.paths.iter().filter_map(|p| relative(&top, Path::new(p))).collect();
        paths.sort();
        paths.dedup();
        if paths.is_empty() { continue; }
        let activity = edits.modified.and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|d| d.as_secs());
        rows.push((activity, json!({"sessionId":session.id,"name":session.name,"agent":session.kind.as_str(),"activity":activity,"paths":paths})));
    }
    rows.sort_by(|a, b| b.0.cmp(&a.0));
    Ok(json!({"sessions":rows.into_iter().map(|r| r.1).collect::<Vec<_>>()}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clean_message_strips_fences_and_quotes() {
        assert_eq!(clean_message("```text\nfix: parser\n\nbody\n```\n"), "fix: parser\n\nbody");
        assert_eq!(clean_message("\"feat: add undo\""), "feat: add undo");
        assert_eq!(clean_message("  plain subject  "), "plain subject");
        assert_eq!(clean_message("\"a\" and \"b\""), "\"a\" and \"b\"");
    }

    #[test]
    fn truncation_respects_character_boundaries() {
        let mut text = "é".repeat(10);
        assert!(truncate(&mut text, 5));
        assert_eq!(text, "éé");
        let mut short = "abc".to_string();
        assert!(!truncate(&mut short, 5));
    }

    #[test]
    fn relative_paths_stay_inside_the_repository() {
        let dir = std::env::temp_dir().join(format!("vlx-git-assist-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join("src")).unwrap();
        let top = dir.canonicalize().unwrap();
        assert_eq!(relative(&top, &dir.join("src/new/file.rs")).as_deref(), Some("src/new/file.rs"));
        assert_eq!(relative(&top, &dir.join(".git/config")), None);
        assert_eq!(relative(&top, &std::env::temp_dir().join("elsewhere.txt")), None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn parses_pr_draft_json_plain_and_fenced() {
        let plain = r###"{"title":"Add auto PR flow.","body":"## Summary\n- Wire pipeline\n","draft":true}"###;
        let parsed = parse_pr_draft_json(plain, "Fallback", "").unwrap();
        assert_eq!(parsed.title, "Add auto PR flow");
        assert_eq!(parsed.body, "## Summary\n- Wire pipeline");
        assert!(parsed.draft);

        let fenced = "Here is the JSON:\n```json\n{\"title\":\"\",\"body\":\"Details\",\"draft\":false}\n```\n";
        let fallback = parse_pr_draft_json(fenced, "Fallback title", "Fallback body").unwrap();
        assert_eq!(fallback.title, "Fallback title");
        assert_eq!(fallback.body, "Details");
        assert!(!fallback.draft);

        assert!(parse_pr_draft_json("not json", "Fallback", "").is_err());
    }

    #[test]
    fn reads_repository_pr_template_when_present() {
        let dir = std::env::temp_dir().join(format!("vlx-pr-tpl-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join(".github")).unwrap();
        std::fs::write(dir.join(".github/pull_request_template.md"), "## Summary\n- [ ] Tested\n").unwrap();
        assert_eq!(read_pr_template(dir.to_str().unwrap()), "## Summary\n- [ ] Tested");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
