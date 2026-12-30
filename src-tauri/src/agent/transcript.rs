//! Parses Claude transcripts and Codex rollouts (JSONL) into user/assistant messages for archive chat viewing.
//! This replaces terminal-byte replay, which is unreadable for full-screen TUIs because of alternate screens and
//! coordinate-based redraws.
//!
//! Verified formats:
//! - **Claude** stores one JSON object per line. User content may be text or blocks; all-tool_result lines are tool
//!   responses, not user speech. Assistant blocks include text/tool_use/thinking. Skip metadata, sidechains, and meta.
//! - **Codex** uses response_item message rows with user/assistant roles and input_text/output_text blocks; function_call
//!   records tools. Filter injected environment_context/user_instructions from user messages.

use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::Stdio;
use std::sync::mpsc::{self, Receiver};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::models::SessionKind;

use super::resume;

/// One conversation message after merging adjacent rows of the same role.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptMessage {
    /// "user" | "assistant"
    pub role: String,
    pub text: String,
    /// ISO timestamp from the message's first fragment, possibly empty.
    pub timestamp: Option<String>,
    /// Tool names used in this assistant turn, ordered and deduplicated when adjacent.
    pub tools: Vec<String>,
}

/// Info-panel snapshot of model, context usage, and current tool.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct AgentContextInfo {
    /// Actual model ID from the latest assistant transcript row.
    pub model: Option<String>,
    /// Current context tokens: latest input + cache creation + cache read, representing all context sent.
    pub context_tokens: Option<u64>,
    /// Context limit. A `[1m]` settings suffix explicitly selects 1M; otherwise look up the transcript model ID in
    /// the model catalogue, falling back conservatively to 200k and widening to 1M once usage exceeds the limit.
    pub context_limit: u64,
    /// Current tool inferred for Codex from the latest call without output. Claude uses live hook state instead.
    pub current_tool: Option<String>,
}

/// Default Claude context window and explicit `[1m]` window.
const CONTEXT_LIMIT_DEFAULT: u64 = 200_000;
const CONTEXT_LIMIT_1M: u64 = 1_000_000;

/// Bytes read from a transcript tail. 512 KB reliably covers a recent usage-bearing assistant row without rereading
/// multi-megabyte histories on every refresh.
const CONTEXT_TAIL_BYTES: u64 = 512 * 1024;

/// Default Grok Build context window when session signals omit an explicit limit.
const GROK_CONTEXT_LIMIT_DEFAULT: u64 = 500_000;

/// Metadata written to a Claude JSONL recording by `/rename` (`custom-title` / `agent-name`)
/// and `/color` (`agent-color`).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ClaudeSessionMeta {
    pub custom_title: Option<String>,
    /// `Some(Some("blue"))` when set to a color, `Some(None)` when explicitly reset to default,
    /// `None` when no `/color` entry appears in the scanned transcript tail.
    pub tab_color: Option<Option<String>>,
}

/// Extract the latest `/rename` and `/color` records from Claude JSONL text.
pub fn parse_claude_session_meta(text: &str) -> ClaudeSessionMeta {
    let mut meta = ClaudeSessionMeta::default();
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || !trimmed.starts_with('{') {
            continue;
        }
        // Fast pre-filter before full JSON parsing on large transcripts.
        if !trimmed.contains("custom-title")
            && !trimmed.contains("agent-name")
            && !trimmed.contains("agent-color")
        {
            continue;
        }
        let Ok(v) = serde_json::from_str::<Value>(trimmed) else { continue };
        match v.get("type").and_then(Value::as_str).unwrap_or("") {
            "custom-title" => {
                if let Some(title) = v.get("customTitle").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty()) {
                    meta.custom_title = Some(title.to_string());
                }
            }
            "agent-name" => {
                if let Some(title) = v.get("agentName").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty()) {
                    meta.custom_title = Some(title.to_string());
                }
            }
            "agent-color" => {
                if let Some(raw) = v.get("agentColor").and_then(Value::as_str) {
                    if let Ok(normalized) = super::server::normalize_tab_color(raw) {
                        meta.tab_color = Some(normalized);
                    }
                }
            }
            _ => {}
        }
    }
    meta
}

/// Read the latest `/rename` and `/color` entries from a Claude session's JSONL transcript on disk.
pub fn claude_session_meta(agent_session_id: &str) -> Option<ClaudeSessionMeta> {
    let path = resume::find_claude_transcript(agent_session_id)?;
    let tail = read_tail(&path, CONTEXT_TAIL_BYTES).ok()?;
    Some(parse_claude_session_meta(&tail))
}

/// Queries model, context usage, and current tool for the Info panel.
pub fn context_info(kind: SessionKind, agent_session_id: &str) -> Result<AgentContextInfo, String> {
    if kind == SessionKind::Kiro { return super::kiro_info::context_info(agent_session_id); }
    if matches!(kind, SessionKind::Codex) {
        let path =
            resume::find_codex_rollout(agent_session_id).ok_or("Codex rollout file not found")?;
        let tail = read_tail(&path, CONTEXT_TAIL_BYTES)?;
        return Ok(last_codex_context_info(&tail));
    }
    if matches!(kind, SessionKind::Grok) {
        return grok_context_info(agent_session_id);
    }
    if kind.uses_opencode() {
        if kind == SessionKind::Deepseek
            && crate::agent::history_store::deepseek_legacy::is_legacy(agent_session_id)
        {
            return crate::agent::chat::deepseek_stats::context_info(agent_session_id);
        }
        return opencode_context_info(agent_session_id);
    }
    if matches!(kind, SessionKind::Pi | SessionKind::Omp) {
        return pi_context_info(kind, agent_session_id);
    }
    if matches!(kind, SessionKind::Antigravity) {
        return crate::agent::antigravity_stats::context_info(agent_session_id);
    }
    if !matches!(kind, SessionKind::Claude) {
        return Err("This session kind does not record model context information".to_string());
    }
    let path = resume::find_claude_transcript(agent_session_id)
        .ok_or("Claude transcript file not found")?;
    let tail = read_tail(&path, CONTEXT_TAIL_BYTES)?;
    let (model, context_tokens) = last_claude_usage(&tail);
    // Respect explicit `[1m]` first, then look up the real model ID, then fall back to 200k.
    let settings = claude_settings();
    let force_1m = settings
        .as_ref()
        .and_then(|s| s.get("model"))
        .and_then(Value::as_str)
        .is_some_and(|m| m.contains("[1m]"));
    let context_limit = if force_1m {
        CONTEXT_LIMIT_1M
    } else {
        model
            .as_deref()
            .and_then(super::claude_models::context_window)
            .unwrap_or(CONTEXT_LIMIT_DEFAULT)
    };
    let context_limit = widen_to_usage(context_limit, context_tokens);
    Ok(AgentContextInfo {
        model,
        context_tokens,
        context_limit,
        current_tool: None,
    })
}

/// Reads Grok model/context from the session directory beside `updates.jsonl`.
///
/// Prefer `signals.json` (`contextTokensUsed` / `contextWindowTokens` / `primaryModelId`); fall back to
/// `summary.json` for `current_model_id` when signals are missing. Tool name still comes from live hooks.
fn grok_context_info(agent_session_id: &str) -> Result<AgentContextInfo, String> {
    let updates =
        resume::find_grok_updates(agent_session_id).ok_or("Grok session directory not found")?;
    let dir = updates.parent().ok_or("Grok session directory not found")?;
    let signals = read_json_file(&dir.join("signals.json"));
    let summary = read_json_file(&dir.join("summary.json"));

    let model = signals
        .as_ref()
        .and_then(|v| {
            v.get("primaryModelId")
                .or_else(|| v.get("primary_model_id"))
                .and_then(Value::as_str)
                .map(str::to_string)
        })
        .or_else(|| {
            summary.as_ref().and_then(|v| {
                v.get("current_model_id")
                    .or_else(|| v.get("currentModelId"))
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
        });

    let context_tokens = signals.as_ref().and_then(|v| {
        v.get("contextTokensUsed")
            .or_else(|| v.get("context_tokens_used"))
            .and_then(json_u64)
    });
    let context_limit = signals
        .as_ref()
        .and_then(|v| {
            v.get("contextWindowTokens")
                .or_else(|| v.get("context_window_tokens"))
                .and_then(json_u64)
        })
        .filter(|&n| n > 0)
        .unwrap_or(GROK_CONTEXT_LIMIT_DEFAULT);

    if model.is_none() && context_tokens.is_none() {
        return Err("Grok session has no model/context signals yet".to_string());
    }
    Ok(AgentContextInfo {
        model,
        context_tokens,
        context_limit,
        current_tool: None,
    })
}

/// Grok's own conversation title, read from the `summary.json` beside its `updates.jsonl`.
///
/// Grok refreshes this as the conversation develops: `generated_title` is the current title and
/// `session_summary` the fallback for partial or older recordings. None means Grok has not written a
/// title yet, so the caller keeps the session's provisional name rather than clearing it.
pub fn grok_generated_title(agent_session_id: &str) -> Option<String> {
    let updates = resume::find_grok_updates(agent_session_id)?;
    grok_title_in(updates.parent()?)
}

/// The title `summary.json` in one Grok session directory carries, capped to the AI title length.
fn grok_title_in(dir: &Path) -> Option<String> {
    let summary = read_json_file(&dir.join("summary.json"))?;
    let field = |name: &str| {
        summary
            .get(name)
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|text| !text.is_empty())
    };
    let title = field("generated_title").or_else(|| field("session_summary"))?;
    Some(title.chars().take(80).collect())
}

/// Reads the model and current context from OpenCode's own store.
///
/// OpenCode does not record the model's context window, so the limit comes from the catalogue the CLI
/// cached on disk. A model missing from it keeps `context_limit` at zero: the panel shows the used count
/// and leaves the overflow meter off rather than guessing a capacity.
fn opencode_context_info(session_id: &str) -> Result<AgentContextInfo, String> {
    let path=crate::agent::opencode_store::db_path().ok_or("OpenCode's data directory could not be located")?;
    let conn=crate::agent::history_store::sqlite_source::open(&path)?;
    // The bounded reader covers OpenCode's original tables; a session kept in its v2 store is read
    // through the store module, which enforces the same aggregate byte budget.
    let last=match crate::agent::history_store::sqlite_source::last_open_code_usage(&conn,session_id) {
        Err(error) if error=="OpenCode has no recorded session" => crate::agent::opencode_store::messages(session_id)?.into_iter().rev()
            .find(|m|m.info["role"]=="assistant" && m.info.pointer("/tokens/total").and_then(Value::as_u64).is_some_and(|n|n>0))
            .map(|m|m.info).ok_or("OpenCode session has no recorded usage yet")?,
        result=>result?,
    };
    let context_tokens = last.get("tokens").and_then(|tokens| {
        let input = tokens.get("input").and_then(Value::as_u64).unwrap_or(0);
        let read = tokens.pointer("/cache/read").and_then(Value::as_u64).unwrap_or(0);
        let write = tokens.pointer("/cache/write").and_then(Value::as_u64).unwrap_or(0);
        (input + read + write > 0).then_some(input + read + write)
    });
    let model = last
        .get("modelID")
        .and_then(Value::as_str)
        .filter(|m| !m.is_empty())
        .map(str::to_string);
    let provider = last.get("providerID").and_then(Value::as_str).filter(|p| !p.is_empty());
    let context_limit = model
        .as_deref()
        .and_then(|id| crate::agent::opencode_models::cached_context_window(provider, id))
        .unwrap_or(0);
    Ok(AgentContextInfo {
        model,
        context_tokens,
        context_limit,
        current_tool: None,
    })
}

/// Reads the model and current context from a Pi or OMP session recording.
///
/// Each assistant message carries the usage of one model request, and the prompt it was sent is the
/// uncached input plus the cache read/write pair — the same widening the panel already applies to Claude.
/// Neither agent records a context window, so the limit comes from the catalogue the CLI cached on disk;
/// when the model is not listed there the limit stays zero and the meter is left off rather than guessed.
fn pi_context_info(kind: SessionKind, agent_session_id: &str) -> Result<AgentContextInfo, String> {
    let path = resume::find_pi_session(kind, agent_session_id)
        .ok_or("The agent's session recording could not be found")?;
    let tail = read_tail(&path, CONTEXT_TAIL_BYTES)?;
    let PiTailContext { model, provider, context_tokens } = pi_tail_context(&tail);
    if model.is_none() && context_tokens.is_none() {
        return Err("The agent has not recorded any usage yet".to_string());
    }
    let context_limit = model
        .as_deref()
        .and_then(|id| crate::agent::pi_models::stored_context_window(kind, provider.as_deref(), id))
        .unwrap_or(0);
    Ok(AgentContextInfo {
        model,
        context_tokens,
        context_limit,
        current_tool: None,
    })
}

/// The latest model and prompt size on a Pi or OMP recording tail.
struct PiTailContext {
    model: Option<String>,
    provider: Option<String>,
    context_tokens: Option<u64>,
}

fn pi_tail_context(tail: &str) -> PiTailContext {
    let mut latest = PiTailContext {
        model: None,
        provider: None,
        context_tokens: None,
    };
    for line in tail.lines() {
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if v.get("type").and_then(Value::as_str) == Some("model_change") {
            if let Some(model) = v.get("modelId").and_then(Value::as_str).filter(|m| !m.is_empty()) {
                latest.model = Some(model.to_string());
                latest.provider = v.get("provider").and_then(Value::as_str).map(str::to_string);
            }
            continue;
        }
        let Some(message) = v.get("message") else {
            continue;
        };
        if message.get("role").and_then(Value::as_str) != Some("assistant") {
            continue;
        }
        if let Some(model) = message.get("model").and_then(Value::as_str).filter(|m| !m.is_empty()) {
            latest.model = Some(model.to_string());
            latest.provider = message.get("provider").and_then(Value::as_str).map(str::to_string);
        }
        if let Some(usage) = message.get("usage") {
            let input = usage.get("input").and_then(Value::as_u64).unwrap_or(0);
            let read = usage.get("cacheRead").and_then(Value::as_u64).unwrap_or(0);
            let write = usage.get("cacheWrite").and_then(Value::as_u64).unwrap_or(0);
            if input.saturating_add(read).saturating_add(write) > 0 {
                latest.context_tokens = Some(input.saturating_add(read).saturating_add(write));
            }
        }
    }
    latest
}

fn read_json_file(path: &Path) -> Option<Value> {
    let raw = std::fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

fn json_u64(v: &Value) -> Option<u64> {
    v.as_u64()
        .or_else(|| v.as_f64().map(|n| n as u64))
        .or_else(|| v.as_i64().map(|n| n.max(0) as u64))
}

/// Extracts Codex model, latest-request input tokens, context window, and current tool from the rollout tail.
/// Use the latest input and retained output, excluding reasoning, as the live chat engine does.
/// `total_token_usage` is cumulative consumption, not context size.
fn last_codex_context_info(text: &str) -> AgentContextInfo {
    let mut model = None;
    let mut context_tokens = None;
    let mut context_limit = 0;
    let mut current_tool = None;

    for line in text.lines() {
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        match v.get("type").and_then(Value::as_str) {
            Some("session_meta") => {
                if let Some(limit) = v
                    .get("payload")
                    .and_then(|p| p.get("context_window"))
                    .and_then(Value::as_u64)
                {
                    context_limit = limit;
                }
            }
            Some("turn_context") => {
                if let Some(m) = v
                    .get("payload")
                    .and_then(|p| p.get("model"))
                    .and_then(Value::as_str)
                {
                    model = Some(m.to_string());
                }
            }
            Some("event_msg") => {
                let Some(payload) = v.get("payload") else {
                    continue;
                };
                match payload.get("type").and_then(Value::as_str) {
                    Some("token_count") => {
                        if let Some(info) = payload.get("info") {
                            context_tokens = info
                                .get("last_token_usage")
                                .and_then(|usage| {
                                    let input = usage.get("input_tokens")?.as_u64()?;
                                    let output = usage.get("output_tokens").and_then(Value::as_u64).unwrap_or(0);
                                    let reasoning = usage.get("reasoning_output_tokens").and_then(Value::as_u64).unwrap_or(0);
                                    Some(input.saturating_add(output).saturating_sub(reasoning))
                                })
                                .or(context_tokens);
                            context_limit = info
                                .get("model_context_window")
                                .and_then(Value::as_u64)
                                .unwrap_or(context_limit);
                        }
                    }
                    Some("task_complete") => current_tool = None,
                    _ => {}
                }
            }
            Some("response_item") => {
                let Some(payload) = v.get("payload") else {
                    continue;
                };
                match payload.get("type").and_then(Value::as_str) {
                    Some("custom_tool_call") | Some("function_call") => {
                        current_tool = payload
                            .get("name")
                            .and_then(Value::as_str)
                            .map(str::to_string);
                    }
                    Some("local_shell_call") => current_tool = Some("shell".to_string()),
                    Some("web_search_call") => current_tool = Some("web_search".to_string()),
                    Some("custom_tool_call_output")
                    | Some("function_call_output")
                    | Some("local_shell_call_output")
                    | Some("web_search_call_output") => {
                        current_tool = None;
                    }
                    _ => {}
                }
            }
            _ => {}
        }
    }

    AgentContextInfo {
        model,
        context_tokens,
        context_limit,
        current_tool,
    }
}

/// A model never holds more context than its window, so usage above the looked-up limit means the lookup is
/// stale for this model. Show the 1M window instead of a meter past 100%.
fn widen_to_usage(limit: u64, tokens: Option<u64>) -> u64 {
    if tokens.is_some_and(|t| t > limit) {
        limit.max(CONTEXT_LIMIT_1M)
    } else {
        limit
    }
}

mod turn_stats;
pub use turn_stats::{current_turn_stats, session_edited_files, session_touched_files, ChangedFile, TurnStats};
#[cfg(test)]
use turn_stats::turn_stats_from_text;

/// File-writing tools counted toward changed files.
fn is_edit_tool(name: &str) -> bool {
    matches!(
        name,
        "Edit" | "Write" | "MultiEdit" | "NotebookEdit" | "Update"
    )
}

/// Extracts the changed file path from a file-writing tool_use input.
fn tool_file_path(input: &Value) -> Option<String> {
    for key in ["file_path", "notebook_path", "path"] {
        if let Some(p) = input.get(key).and_then(Value::as_str) {
            let p = p.trim();
            if !p.is_empty() {
                return Some(p.to_string());
            }
        }
    }
    None
}

/// Reads at most `cap` bytes from a file tail, discarding the leading partial line when starting mid-file.
fn read_tail(path: &Path, cap: u64) -> Result<String, String> {
    use std::io::{Read, Seek, SeekFrom};
    let mut buf = Vec::new();
    let start = if resume::compressed::is_archive(path) {
        let mut stream = resume::compressed::open(path, 0).map_err(|e| e.to_string())?;
        let mut block = [0; 65536];
        let mut total = 0u64;
        loop {
            let count = stream.read(&mut block).map_err(|e| e.to_string())?;
            if count == 0 { break; }
            total += count as u64;
            buf.extend_from_slice(&block[..count]);
            if buf.len() as u64 > cap { buf.drain(..buf.len() - cap as usize); }
        }
        total.saturating_sub(cap)
    } else {
        let mut f = std::fs::File::open(path).map_err(|e| format!("Failed to open transcript: {e}"))?;
        let start = f.metadata().map_err(|e| e.to_string())?.len().saturating_sub(cap);
        f.seek(SeekFrom::Start(start)).map_err(|e| e.to_string())?;
        f.read_to_end(&mut buf).map_err(|e| e.to_string())?;
        start
    };
    let mut s = String::from_utf8_lossy(&buf).into_owned();
    if start > 0 {
        match s.find('\n') {
            Some(i) => {
                s.drain(..=i);
            }
            None => s.clear(),
        }
    }
    Ok(s)
}

/// Extracts model and context tokens from the **last** main-chain assistant row, skipping sidechain usage and
/// synthetic API-error rows without real usage.
fn last_claude_usage(text: &str) -> (Option<String>, Option<u64>) {
    let mut model = None;
    let mut tokens = None;
    for line in text.lines() {
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if v.get("type").and_then(Value::as_str) != Some("assistant") {
            continue;
        }
        if v.get("isSidechain")
            .and_then(Value::as_bool)
            .unwrap_or(false)
        {
            continue;
        }
        let Some(msg) = v.get("message") else {
            continue;
        };
        let m = msg.get("model").and_then(Value::as_str);
        if m == Some("<synthetic>") {
            continue;
        }
        let Some(usage) = msg.get("usage") else {
            continue;
        };
        let sum: u64 = [
            "input_tokens",
            "cache_creation_input_tokens",
            "cache_read_input_tokens",
        ]
        .iter()
        .filter_map(|k| usage.get(k).and_then(Value::as_u64))
        .sum();
        if let Some(m) = m {
            model = Some(m.to_string());
        }
        tokens = Some(sum);
    }
    (model, tokens)
}

/// Reads the model name from `~/.claude/settings.json` for context limits; returns None when unreadable.
fn claude_settings() -> Option<Value> {
    let home = crate::host::home_dir()?;
    let p = home.join(".claude").join("settings.json");
    serde_json::from_str(&std::fs::read_to_string(p).ok()?).ok()
}

/// One Codex account rate-limit window for Info. `window_minutes` identifies duration for labels; `resets_at` is a
/// Unix timestamp, unlike Claude's ISO strings, and is formatted separately by the frontend.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CodexRateWindow {
    /// Used percentage from 0 to 100.
    pub used_percent: f64,
    /// Window duration in minutes.
    pub window_minutes: u64,
    /// Reset time in Unix seconds, or None.
    pub resets_at: Option<i64>,
}

/// Codex account rate-limit snapshot read from the latest token_count event in the rollout tail.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CodexUsage {
    /// Primary short window, usually five hours.
    pub primary: Option<CodexRateWindow>,
    /// Secondary long window, usually weekly and absent for some plans.
    pub secondary: Option<CodexRateWindow>,
    /// Plan type such as free/plus/pro, passed through for optional display.
    pub plan_type: Option<String>,
    /// Authoritative available reset count; absent for offline snapshots and unsupported services.
    #[serde(default)]
    pub reset_credits: Option<u64>,
}

/// Actively reads current account limits through the installed Codex CLI app-server.
///
/// Rollout rate limits are historical snapshots written only during model turns and cannot refresh by rereading.
/// Start a short-lived stdio app-server, initialize, query account/rateLimits/read, then close. Unsupported old CLIs,
/// logged-out state, or network failure return Err for fallback to rollout.
pub fn live_codex_rate_limits(bin_path: Option<&str>) -> Result<CodexUsage, String> {
    let response = codex_request(bin_path, "account/rateLimits/read", Value::Null)?;
    parse_live_codex_rate_limits(&response)
        .ok_or_else(|| "Codex app-server returned no account usage data".to_string())
}

/// One redemption attempt. The caller must retain its UUID across ambiguous transport failures.
pub fn consume_codex_reset_credit(
    bin_path: Option<&str>,
    idempotency_key: &str,
) -> Result<CodexResetOutcome, String> {
    uuid::Uuid::parse_str(idempotency_key).map_err(|_| "Invalid reset request UUID".to_string())?;
    let response = codex_request(
        bin_path,
        "account/rateLimitResetCredit/consume",
        serde_json::json!({ "idempotencyKey": idempotency_key }),
    )?;
    serde_json::from_value(response.get("outcome").cloned().unwrap_or(Value::Null))
        .map_err(|_| "Codex returned an unknown reset outcome; retry the same request".to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum CodexResetOutcome {
    Reset,
    AlreadyRedeemed,
    NothingToReset,
    NoCredit,
}

pub(crate) fn codex_request(
    bin_path: Option<&str>,
    method: &str,
    params: Value,
) -> Result<Value, String> {
    let program = bin_path.filter(|p| !p.trim().is_empty()).unwrap_or("codex");

    #[cfg(windows)]
    let mut command = {
        let lower = program.to_ascii_lowercase();
        if lower.ends_with(".cmd") || lower.ends_with(".bat") {
            let mut cmd = crate::host::command("cmd.exe");
            cmd.args(["/D", "/C", program, "app-server", "--listen", "stdio://"]);
            cmd
        } else {
            let mut cmd = crate::host::command(program);
            cmd.args(["app-server", "--listen", "stdio://"]);
            cmd
        }
    };
    #[cfg(not(windows))]
    let mut command = {
        let mut cmd = crate::host::command(program);
        cmd.args(["app-server", "--listen", "stdio://"]);
        cmd
    };

    super::executable::prepare_command(&mut command, program);
    let mut child = command
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        // Protocol uses stdout only; discard inherited GUI stderr so older CLI diagnostics cannot block a pipe.
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("failed to start Codex app-server: {e}"))?;
    let mut input = child
        .stdin
        .take()
        .ok_or("Codex app-server stdin unavailable")?;
    let output = child
        .stdout
        .take()
        .ok_or("Codex app-server stdout unavailable")?;

    let (tx, rx) = mpsc::channel();
    let reader = std::thread::spawn(move || {
        for line in BufReader::new(output).lines() {
            let parsed = line
                .map_err(|e| format!("failed to read Codex app-server response: {e}"))
                .and_then(|line| {
                    serde_json::from_str::<Value>(&line)
                        .map_err(|e| format!("invalid Codex app-server JSON: {e}"))
                });
            if tx.send(parsed).is_err() {
                break;
            }
        }
    });

    let result = (|| {
        writeln!(
            input,
            r#"{{"method":"initialize","id":0,"params":{{"clientInfo":{{"name":"vlx_term","title":"VelaTerm","version":"{}"}},"capabilities":{{"experimentalApi":true}}}}}}"#,
            env!("CARGO_PKG_VERSION")
        )
        .and_then(|_| input.flush())
        .map_err(|e| format!("failed to initialize Codex app-server: {e}"))?;
        wait_app_server_response(&rx, 0, Duration::from_secs(4))?;

        writeln!(input, r#"{{"method":"initialized","params":{{}}}}"#)
            .and_then(|_| {
                writeln!(
                    input,
                    "{}",
                    serde_json::json!({ "method": method, "id": 1, "params": params }),
                )
            })
            .and_then(|_| input.flush())
            .map_err(|e| format!("failed to send Codex request: {e}"))?;
        wait_app_server_response(&rx, 1, Duration::from_secs(12))
    })();

    drop(input);
    let _ = child.kill();
    let _ = child.wait();
    let _ = reader.join();
    result
}

/// Waits for a JSON-RPC ID while ignoring preceding app-server notifications.
fn wait_app_server_response(
    rx: &Receiver<Result<Value, String>>,
    id: i64,
    timeout: Duration,
) -> Result<Value, String> {
    let deadline = Instant::now() + timeout;
    loop {
        let left = deadline.saturating_duration_since(Instant::now());
        if left.is_zero() {
            return Err(format!(
                "timed out waiting for Codex app-server response {id}"
            ));
        }
        let msg = rx
            .recv_timeout(left)
            .map_err(|e| format!("Codex app-server closed before response {id}: {e}"))??;
        if msg.get("id").and_then(Value::as_i64) != Some(id) {
            continue;
        }
        if let Some(error) = msg.get("error") {
            return Err(format!("Codex app-server request failed: {error}"));
        }
        return msg
            .get("result")
            .cloned()
            .ok_or_else(|| format!("Codex app-server response {id} has no result"));
    }
}

/// Maps app-server camelCase and rollout snake_case into the existing Info shape. Selects the `codex` bucket from
/// multi-bucket responses to avoid displaying separate products such as Spark.
fn parse_live_codex_rate_limits(result: &Value) -> Option<CodexUsage> {
    let snapshot = result
        .get("rateLimitsByLimitId")
        .and_then(|buckets| buckets.get("codex"))
        .or_else(|| result.get("rateLimits"))
        .unwrap_or(&Value::Null);
    let parse_window = |key: &str| {
        let w = snapshot.get(key)?;
        if w.is_null() {
            return None;
        }
        Some(CodexRateWindow {
            used_percent: w.get("usedPercent")?.as_f64()?,
            window_minutes: w
                .get("windowDurationMins")
                .and_then(Value::as_u64)
                .unwrap_or(0),
            resets_at: w.get("resetsAt").and_then(Value::as_i64),
        })
    };
    let usage = CodexUsage {
        reset_credits: result
            .get("rateLimitResetCredits")
            .and_then(|v| v.get("availableCount"))
            .and_then(Value::as_u64),
        primary: parse_window("primary"),
        secondary: parse_window("secondary"),
        plan_type: snapshot
            .get("planType")
            .and_then(Value::as_str)
            .map(str::to_string),
    };
    (usage.primary.is_some() || usage.secondary.is_some() || usage.reset_credits.is_some())
        .then_some(usage)
}

/// Reads the newest Codex rollout containing rate limits. Because usage is account-level, this keeps Info available
/// before a VelaTerm session captures its own Codex ID.
pub fn latest_codex_rate_limits() -> Result<CodexUsage, String> {
    for path in resume::codex_rollout_paths_newest_first() {
        let Ok(tail) = read_tail(&path, CONTEXT_TAIL_BYTES) else {
            continue;
        };
        if let Some(usage) = last_codex_rate_limits(&tail) {
            return Ok(usage);
        }
    }
    Err("No rate_limits snapshot in recent codex rollouts".to_string())
}

/// Parses one primary/secondary rate-limit window, returning None when null or missing required fields.
fn parse_codex_window(w: &Value) -> Option<CodexRateWindow> {
    if w.is_null() {
        return None;
    }
    Some(CodexRateWindow {
        used_percent: w.get("used_percent").and_then(Value::as_f64)?,
        window_minutes: w.get("window_minutes").and_then(Value::as_u64).unwrap_or(0),
        resets_at: w.get("resets_at").and_then(Value::as_i64),
    })
}

/// Extracts rate limits from the **last token_count event containing actual window data**.
///
/// Do not blindly take the last event: after primary quota is exhausted, Codex may write a `premium` snapshot with
/// both windows null, hiding the preceding real 100% snapshot. Update only when at least one window is non-null.
fn last_codex_rate_limits(text: &str) -> Option<CodexUsage> {
    let mut found = None;
    for line in text.lines() {
        let Ok(v) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if v.get("type").and_then(Value::as_str) != Some("event_msg") {
            continue;
        }
        let Some(payload) = v.get("payload") else {
            continue;
        };
        if payload.get("type").and_then(Value::as_str) != Some("token_count") {
            continue;
        }
        let Some(rl) = payload
            .get("rate_limits")
            .or_else(|| payload.get("info").and_then(|i| i.get("rate_limits")))
        else {
            continue;
        };
        if rl.is_null() {
            continue;
        }
        let usage = CodexUsage {
            reset_credits: None,
            primary: rl.get("primary").and_then(parse_codex_window),
            secondary: rl.get("secondary").and_then(parse_codex_window),
            plan_type: rl
                .get("plan_type")
                .and_then(Value::as_str)
                .map(str::to_string),
        };
        // Accept only snapshots with window data; skip the post-exhaustion empty premium snapshot.
        if usage.primary.is_some() || usage.secondary.is_some() {
            found = Some(usage);
        }
    }
    found
}

/// One parsed row, the smallest unit before merging.
pub(crate) struct Piece {
    pub(crate) role: &'static str,
    pub(crate) text: String,
    pub(crate) timestamp: Option<String>,
    pub(crate) tools: Vec<String>,
}

/// Locates a session's Claude transcript or Codex rollout. Returns None when absent or unsupported. Global search
/// stats this source path by mtime/length to detect changes.
pub fn source_path(kind: SessionKind, agent_session_id: &str) -> Option<std::path::PathBuf> {
    match kind {
        SessionKind::Claude => resume::find_claude_transcript(agent_session_id),
        SessionKind::Codex => resume::find_codex_rollout(agent_session_id),
        SessionKind::Grok => resume::find_grok_updates(agent_session_id),
        SessionKind::Antigravity => crate::agent::antigravity::transcript_path(agent_session_id),
        SessionKind::Pi | SessionKind::Omp => resume::find_pi_session(kind, agent_session_id),
        // A DeepSeek conversation recorded before OpenCode took over lives only in its dsh log, which
        // search stats like any other recording.
        SessionKind::Deepseek if crate::agent::history_store::deepseek_legacy::is_legacy(agent_session_id) =>
            crate::agent::chat::deepseek_history::find(agent_session_id),
        SessionKind::Zcode => crate::agent::zcode::session_db_path().filter(|path| path.is_file()),
        // Kiro uses identity-aware multi-source reads; other non-file stores and plain terminals have no path.
        _ => None,
    }
}

/// Parses a transcript whose path is already known, avoiding the per-kind directory lookup that `read`
/// performs. Callers that cache the resolved path (the search index) use this on refresh.
pub fn read_at(kind: SessionKind, path: &Path) -> Result<Vec<TranscriptMessage>, String> {
    match kind {
        SessionKind::Claude => parse_file(path, parse_claude_line),
        SessionKind::Codex => parse_file(path, parse_codex_line),
        SessionKind::Grok => parse_grok_file(path),
        SessionKind::Pi | SessionKind::Omp => parse_pi_file(path),
        SessionKind::Antigravity => {
            let content = crate::agent::history_store::compat::read_path(path)?;
            Ok(merge(antigravity_pieces(&content).into_iter()))
        }
        _ => Err("Transcript parsing is not supported for this session kind".to_string()),
    }
}

/// Parse a Pi or OMP recording for the archive view. The shared parser keeps only the active branch of the
/// tree; thinking, tool results and local commands are not part of the prose the archive shows.
fn parse_pi_file(path: &Path) -> Result<Vec<TranscriptMessage>, String> {
    let content =
        crate::agent::history_store::compat::read_path(path)?;
    Ok(merge(pi_pieces(&content).into_iter()))
}

pub(crate) fn pi_pieces(content: &str) -> Vec<Piece> {
    event_pieces(crate::agent::export::pi_events(content))
}

pub(crate) fn antigravity_pieces(content: &str) -> Vec<Piece> {
    event_pieces(crate::agent::chat::antigravity_protocol::events(content))
}

fn event_pieces(events: Vec<crate::agent::export::Event>) -> Vec<Piece> {
    use crate::agent::export::Event;
    events
        .into_iter()
        .filter_map(|event| match event {
            Event::User { text, ts } => Some(Piece {
                role: "user",
                text,
                timestamp: ts,
                tools: Vec::new(),
            }),
            // Keep native shell commands at their existing prose/search position.
            Event::Shell { command, ts, .. } => Some(Piece {
                role: "user",
                text: format!("!{command}"),
                timestamp: ts,
                tools: Vec::new(),
            }),
            Event::AssistantText { text, ts } => Some(Piece {
                role: "assistant",
                text,
                timestamp: ts,
                tools: Vec::new(),
            }),
            Event::ToolUse { name, ts, .. } => Some(Piece {
                role: "assistant",
                text: String::new(),
                timestamp: ts,
                tools: vec![name],
            }),
            Event::Thinking { .. } | Event::ToolResult { .. } | Event::Command { .. } | Event::Wake { .. } => None,
        })
        .collect()
}

/// Parses an entire JSONL file line-by-line and merges adjacent fragments of the same role. Used by the
/// path-based `read_at`; `read` resolves each kind's own reader instead, because Codex spans a rollout chain.
fn parse_file(
    path: &Path,
    parse_line: impl Fn(&str) -> Option<Piece>,
) -> Result<Vec<TranscriptMessage>, String> {
    let content =
        crate::agent::history_store::compat::read_path(path)?;
    let pieces = content.lines().filter_map(|l| parse_line(l));
    Ok(merge(pieces))
}

/// Reads and parses an agent transcript by kind. Missing/deleted/unsupported sources return Err so the frontend can
/// fall back to raw recording playback.
pub fn read(kind: SessionKind, agent_session_id: &str) -> Result<Vec<TranscriptMessage>, String> {
    match kind {
        SessionKind::Claude => {
            let content = resume::read_claude_transcript(agent_session_id)?;
            Ok(merge(content.lines().filter_map(parse_claude_line)))
        }
        SessionKind::Codex => {
            let (_, content) = resume::read_codex_rollout_chain(agent_session_id)?;
            Ok(merge(content.lines().filter_map(parse_codex_line)))
        }
        SessionKind::Opencode | SessionKind::Deepseek => {
            if kind == SessionKind::Deepseek && crate::agent::history_store::deepseek_legacy::is_legacy(agent_session_id) {
                return crate::agent::chat::deepseek_history::transcript(agent_session_id);
            }
            let messages = crate::agent::opencode_store::messages(agent_session_id)?;
            Ok(merge(opencode_pieces(&messages).into_iter()))
        }
        // Copilot stores internal state under ~/.copilot rather than a flat parseable transcript.
        SessionKind::Copilot => {
            Err("Transcript view is not supported for copilot sessions yet".to_string())
        }
        // Cursor stores chats in SQLite blobs at ~/.cursor/chats/*/<id>/store.db, not flat JSONL.
        SessionKind::Cursor => {
            Err("Transcript view is not supported for cursor sessions yet".to_string())
        }
        SessionKind::Antigravity => {
            let content = crate::agent::antigravity::read_transcript(agent_session_id)?;
            Ok(merge(antigravity_pieces(&content).into_iter()))
        }
        // Cline stores session data in internal SQLite under ~/.cline/data/sessions.
        SessionKind::Cline => {
            Err("Transcript view is not supported for cline sessions yet".to_string())
        }
        // Pi and OMP record an append-only entry tree; the shared parser keeps the active branch.
        SessionKind::Pi | SessionKind::Omp => {
            let content = resume::read_pi_transcript(kind, agent_session_id)?;
            Ok(merge(pi_pieces(&content).into_iter()))
        }
        // Crush uses an internal database under ~/.local/share/crush; archives fall back to recording playback.
        SessionKind::Crush => {
            Err("Transcript view is not supported for crush sessions yet".to_string())
        }
        SessionKind::Kimi => {
            Err("Transcript view is not supported for kimi sessions yet".to_string())
        }
        SessionKind::Droid => {
            Err("Transcript view is not supported for droid sessions yet".to_string())
        }
        // Amp threads live on Amp's servers; archives fall back to recording playback.
        SessionKind::Amp => {
            Err("Transcript view is not supported for amp sessions yet".to_string())
        }
        SessionKind::Kiro => {
            Ok(super::kiro_store::read(agent_session_id)?.messages?.into_iter().map(|message| TranscriptMessage {
                role: message.role.into(), text: message.text, timestamp: message.timestamp, tools: Vec::new(),
            }).collect())
        }
        SessionKind::Grok => {
            let path = resume::find_grok_updates(agent_session_id)
                .ok_or("Grok transcript file not found")?;
            parse_grok_file(&path)
        }
        SessionKind::Zoo => {
            Err("Transcript view is not supported for Zoo Code sessions yet".to_string())
        }
        // ZCode keeps messages and parts in its SQLite session store; the shared event reader serves here too.
        SessionKind::Zcode => {
            let events = crate::agent::zcode::history_events(agent_session_id)?;
            Ok(merge(events_pieces(events).into_iter()))
        }
        SessionKind::Terminal => Err("Terminal sessions have no agent transcript".to_string()),
        SessionKind::Browser => Err("Browser pages have no agent transcript".to_string()),
    }
}

/// Parse Grok's authoritative ACP `updates.jsonl` stream.
///
/// Message rows are streaming chunks, so concatenate them directly instead of using the blank-line
/// fragment merging used by Claude/Codex. Tool results and internal thought chunks are intentionally
/// omitted; tool-call names are attached to the surrounding assistant turn.
fn parse_grok_file(path: &Path) -> Result<Vec<TranscriptMessage>, String> {
    let content =
        crate::agent::history_store::compat::read_path(path)?;
    Ok(parse_grok_updates(&content))
}

fn parse_grok_updates(content: &str) -> Vec<TranscriptMessage> {
    let mut out: Vec<TranscriptMessage> = Vec::new();
    for line in content.lines() {
        let Ok(value) = serde_json::from_str::<Value>(line) else {
            continue;
        };
        if value.get("method").and_then(Value::as_str) != Some("session/update") {
            continue;
        }
        let Some(update) = value.get("params").and_then(|p| p.get("update")) else {
            continue;
        };
        let timestamp = grok_timestamp(&value);
        match update.get("sessionUpdate").and_then(Value::as_str) {
            Some("user_message_chunk") => {
                let Some(text) = update
                    .get("content")
                    .and_then(|c| c.get("text"))
                    .and_then(Value::as_str)
                else {
                    continue;
                };
                append_grok_text(&mut out, "user", text, timestamp);
            }
            Some("agent_message_chunk") => {
                let Some(text) = update
                    .get("content")
                    .and_then(|c| c.get("text"))
                    .and_then(Value::as_str)
                else {
                    continue;
                };
                append_grok_text(&mut out, "assistant", text, timestamp);
            }
            Some("tool_call") => {
                let name = update
                    .get("_meta")
                    .and_then(|m| m.get("x.ai/tool"))
                    .and_then(|t| t.get("name"))
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|name| !name.is_empty())
                    .unwrap_or("tool")
                    .to_string();
                if out.last().is_none_or(|message| message.role != "assistant") {
                    out.push(TranscriptMessage {
                        role: "assistant".to_string(),
                        text: String::new(),
                        timestamp,
                        tools: Vec::new(),
                    });
                }
                let message = out.last_mut().expect("assistant row was just ensured");
                if message.tools.last() != Some(&name) {
                    message.tools.push(name);
                }
            }
            // agent_thought_chunk is private reasoning; tool_call_update is tool output/status.
            _ => {}
        }
    }
    out.retain(|message| !message.text.trim().is_empty() || !message.tools.is_empty());
    out
}

/// One bounded projection, preserving the ACP stream's role and chunk concatenation.
pub(crate) fn grok_pieces(value:&Value) -> Vec<Piece> {
    if value["method"]!="session/update" {return Vec::new();}
    let update=&value["params"]["update"];let timestamp=grok_timestamp(value);
    let role=match update["sessionUpdate"].as_str() {
        Some("user_message_chunk")=>"user",Some("agent_message_chunk"|"tool_call")=>"assistant",_=>return Vec::new(),
    };
    if update["sessionUpdate"]=="tool_call" {
        let name=update.pointer("/_meta/x.ai~1tool/name").and_then(Value::as_str).map(str::trim).filter(|name|!name.is_empty()).unwrap_or("tool");
        return vec![Piece {role,text:String::new(),timestamp,tools:vec![name.into()]}];
    }
    update["content"]["text"].as_str().filter(|text|!text.is_empty()).map(|text|Piece {role,text:text.into(),timestamp,tools:Vec::new()}).into_iter().collect()
}

fn append_grok_text(
    out: &mut Vec<TranscriptMessage>,
    role: &str,
    text: &str,
    timestamp: Option<String>,
) {
    if text.is_empty() {
        return;
    }
    if let Some(message) = out.last_mut().filter(|message| message.role == role) {
        message.text.push_str(text);
        return;
    }
    out.push(TranscriptMessage {
        role: role.to_string(),
        text: text.to_string(),
        timestamp,
        tools: Vec::new(),
    });
}

/// OpenCode's messages as transcript pieces: one per user message, one per assistant message with the
/// tools it called, read through the same converter the export uses.
/// Pieces from the shared export events, for stores that already decode into them.
pub(crate) fn events_pieces(events: Vec<crate::agent::export::Event>) -> Vec<Piece> {
    use crate::agent::export::Event;
    events
        .into_iter()
        .filter_map(|event| match event {
            Event::User { text, ts } => Some(Piece { role: "user", text, timestamp: ts, tools: Vec::new() }),
            Event::AssistantText { text, ts } => Some(Piece { role: "assistant", text, timestamp: ts, tools: Vec::new() }),
            Event::ToolUse { name, ts, .. } => Some(Piece { role: "assistant", text: String::new(), timestamp: ts, tools: vec![name] }),
            _ => None,
        })
        .collect()
}

pub(crate) fn opencode_pieces(messages: &[crate::agent::opencode_store::OpencodeMessage]) -> Vec<Piece> {
    let mut pieces: Vec<Piece> = Vec::new();
    for event in crate::agent::chat::opencode_timeline::events(messages) {
        match event {
            crate::agent::export::Event::User { text, ts } => pieces.push(Piece {
                role: "user",
                text,
                timestamp: ts,
                tools: Vec::new(),
            }),
            crate::agent::export::Event::AssistantText { text, ts } => pieces.push(Piece {
                role: "assistant",
                text,
                timestamp: ts,
                tools: Vec::new(),
            }),
            crate::agent::export::Event::ToolUse { name, ts, .. } => pieces.push(Piece {
                role: "assistant",
                text: String::new(),
                timestamp: ts,
                tools: vec![name],
            }),
            _ => {}
        }
    }
    pieces
}

/// Grok writes Unix seconds at the row root. Convert it to the ISO shape consumed by the viewer.
fn grok_timestamp(value: &Value) -> Option<String> {
    let seconds = value.get("timestamp")?.as_i64()?;
    let dt = time::OffsetDateTime::from_unix_timestamp(seconds).ok()?;
    Some(format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        dt.year(),
        u8::from(dt.month()),
        dt.day(),
        dt.hour(),
        dt.minute(),
        dt.second()
    ))
}

/// Merges adjacent same-role fragments into one message, joining text with blank lines and appending ordered tools
/// with adjacent deduplication. Claude commonly spreads one response across many text/tool_use rows.
fn merge(pieces: impl Iterator<Item = Piece>) -> Vec<TranscriptMessage> {
    let mut out: Vec<TranscriptMessage> = Vec::new();
    for p in pieces {
        if let Some(last) = out.last_mut() {
            // Cross-session submissions are complete messages, even when no assistant text separates them.
            let workflow_boundary=p.role=="user" && (last.text.starts_with("[VelaTerm message ") || p.text.starts_with("[VelaTerm message "));
            if last.role == p.role && !workflow_boundary {
                if !p.text.is_empty() {
                    if !last.text.is_empty() {
                        last.text.push_str("\n\n");
                    }
                    last.text.push_str(&p.text);
                }
                for t in p.tools {
                    if last.tools.last() != Some(&t) {
                        last.tools.push(t);
                    }
                }
                continue;
            }
        }
        out.push(TranscriptMessage {
            role: p.role.to_string(),
            text: p.text,
            timestamp: p.timestamp,
            tools: p.tools,
        });
    }
    // Preserve tool-only messages interrupted after function calls; the tool list remains meaningful.
    out
}

/// Claude-injected inter-turn context begins with a known XML tag or the fixed compaction-continuation
/// sentence, but may lack isMeta. It is not genuine user input and must not establish a turn boundary;
/// export.rs filters it too.
pub(super) fn is_injected_context(text: &str) -> bool {
    const PREFIXES: &[&str] = &[
        "<command-name>",
        "<command-message>",
        "<command-args>",
        "<local-command-stdout>",
        "<local-command-caveat>",
        "<system-reminder>",
        "<user-prompt-submit-hook>",
        "<task-notification>",
        "<environment_details>",
        "<context>",
        "This session is being continued from a previous conversation",
    ];
    PREFIXES.iter().any(|p| text.starts_with(p))
}

/// Parses one Claude transcript line, returning None for irrelevant rows.
pub(crate) fn parse_claude_line(line: &str) -> Option<Piece> {
    let v: Value = serde_json::from_str(line).ok()?;
    // Sidechain and injected-meta messages are not part of the main conversation.
    if v.get("isSidechain")
        .and_then(Value::as_bool)
        .unwrap_or(false)
        || v.get("isMeta").and_then(Value::as_bool).unwrap_or(false)
    {
        return None;
    }
    let ts = v
        .get("timestamp")
        .and_then(Value::as_str)
        .map(str::to_string);
    let msg = v.get("message")?;
    match v.get("type").and_then(Value::as_str)? {
        "user" => {
            let text = match msg.get("content")? {
                Value::String(s) => s.clone(),
                Value::Array(items) => {
                    let mut parts: Vec<String> = Vec::new();
                    for it in items {
                        match it.get("type").and_then(Value::as_str) {
                            Some("text") => {
                                if let Some(s) = it.get("text").and_then(Value::as_str) {
                                    parts.push(s.to_string());
                                }
                            }
                            Some("image") => parts.push("[image]".to_string()),
                            // A tool-result row is not user speech; skip it entirely.
                            Some("tool_result") => return None,
                            _ => {}
                        }
                    }
                    parts.join("\n")
                }
                _ => return None,
            };
            let text = text.trim().to_string();
            if text.is_empty() {
                return None;
            }
            // Inter-turn context such as local-command output or system reminders may lack isMeta but starts with
            // XML. Treating it as a genuine user message would incorrectly reset current-turn statistics.
            if is_injected_context(&text) {
                return None;
            }
            Some(Piece {
                role: "user",
                text,
                timestamp: ts,
                tools: Vec::new(),
            })
        }
        "assistant" => {
            let items = msg.get("content")?.as_array()?;
            let mut parts: Vec<String> = Vec::new();
            let mut tools: Vec<String> = Vec::new();
            for it in items {
                match it.get("type").and_then(Value::as_str) {
                    Some("text") => {
                        if let Some(s) = it.get("text").and_then(Value::as_str) {
                            parts.push(s.to_string());
                        }
                    }
                    Some("tool_use") => {
                        if let Some(name) = it.get("name").and_then(Value::as_str) {
                            tools.push(name.to_string());
                        }
                    }
                    // Omit internal thinking; the reading view shows only communicated content.
                    _ => {}
                }
            }
            let text = parts.join("\n\n").trim().to_string();
            if text.is_empty() && tools.is_empty() {
                return None;
            }
            Some(Piece {
                role: "assistant",
                text,
                timestamp: ts,
                tools,
            })
        }
        _ => None,
    }
}

/// Parses one Codex rollout line, returning None for irrelevant rows.
pub(crate) fn parse_codex_line(line: &str) -> Option<Piece> {
    let v: Value = serde_json::from_str(line).ok()?;
    if v.get("type").and_then(Value::as_str) != Some("response_item") {
        return None;
    }
    let ts = v
        .get("timestamp")
        .and_then(Value::as_str)
        .map(str::to_string);
    let payload = v.get("payload")?;
    match payload.get("type").and_then(Value::as_str)? {
        "message" => {
            let role = match payload.get("role").and_then(Value::as_str)? {
                "user" => "user",
                "assistant" => "assistant",
                _ => return None,
            };
            let items = payload.get("content")?.as_array()?;
            let mut parts: Vec<String> = Vec::new();
            for it in items {
                if matches!(
                    it.get("type").and_then(Value::as_str),
                    Some("input_text") | Some("output_text")
                ) {
                    if let Some(s) = it.get("text").and_then(Value::as_str) {
                        parts.push(s.to_string());
                    }
                }
            }
            let text = parts.join("\n").trim().to_string();
            // Codex-injected environment/instruction blocks are noise, not user speech.
            if text.is_empty()
                || text.starts_with("<environment_context>")
                || text.starts_with("<user_instructions>")
            {
                return None;
            }
            Some(Piece {
                role,
                text,
                timestamp: ts,
                tools: Vec::new(),
            })
        }
        // Record function-call names; message rows supply text content.
        "function_call" | "custom_tool_call" => {
            let name = payload.get("name").and_then(Value::as_str)?.to_string();
            Some(Piece {
                role: "assistant",
                text: String::new(),
                timestamp: ts,
                tools: vec![name],
            })
        }
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reset_credit_count_is_authoritative_and_optional() {
        let value = serde_json::json!({
            "rateLimits": null,
            "rateLimitResetCredits": { "availableCount": 3, "credits": [] }
        });
        assert_eq!(
            parse_live_codex_rate_limits(&value).unwrap().reset_credits,
            Some(3)
        );
        let value = serde_json::json!({ "rateLimitResetCredits": { "availableCount": 0 } });
        assert_eq!(
            parse_live_codex_rate_limits(&value).unwrap().reset_credits,
            Some(0)
        );
        assert!(parse_live_codex_rate_limits(
            &serde_json::json!({ "rateLimitResetCredits": null })
        )
        .is_none());
        let old: CodexUsage = serde_json::from_value(serde_json::json!({
            "primary": null, "secondary": null, "planType": "pro"
        }))
        .unwrap();
        assert_eq!(old.reset_credits, None);
    }

    #[cfg(unix)]
    #[test]
    fn reset_request_roundtrip_preserves_idempotency_key() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("vlx-reset-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let program = dir.join("codex");
        // The mock speaks stdio only and cannot contact Codex or redeem a real credit.
        std::fs::write(
            &program,
            r#"#!/bin/sh
IFS= read -r init
printf '%s\n' "$init" > "$0.request"
printf '%s\n' '{"id":0,"result":{}}'
IFS= read -r initialized
IFS= read -r request
printf '%s\n' "$request" >> "$0.request"
printf '%s\n' '{"id":1,"result":{"outcome":"alreadyRedeemed"}}'
"#,
        )
        .unwrap();
        std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o700)).unwrap();
        let key = uuid::Uuid::new_v4().to_string();
        for _ in 0..2 {
            assert_eq!(
                consume_codex_reset_credit(program.to_str(), &key).unwrap(),
                CodexResetOutcome::AlreadyRedeemed
            );
            let text = std::fs::read_to_string(dir.join("codex.request")).unwrap();
            let messages: Vec<Value> = text
                .lines()
                .map(|line| serde_json::from_str(line).unwrap())
                .collect();
            assert_eq!(
                messages[0]["params"]["capabilities"]["experimentalApi"],
                true
            );
            assert_eq!(
                messages[1]["method"],
                "account/rateLimitResetCredit/consume"
            );
            assert_eq!(messages[1]["params"]["idempotencyKey"], key);
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn reset_outcomes_and_request_validation() {
        for name in ["reset", "alreadyRedeemed", "nothingToReset", "noCredit"] {
            let value = serde_json::Value::String(name.into());
            let outcome: CodexResetOutcome = serde_json::from_value(value.clone()).unwrap();
            assert_eq!(serde_json::to_value(outcome).unwrap(), value);
        }
        assert!(
            serde_json::from_value::<CodexResetOutcome>(serde_json::json!("unexpected")).is_err()
        );
        // Invalid requests must fail before even starting the configured executable.
        assert_eq!(
            consume_codex_reset_credit(Some("/nonexistent-codex"), "").unwrap_err(),
            "Invalid reset request UUID"
        );
    }

    /// Claude merges user strings and multi-row assistant text/tool_use into messages while skipping tool results,
    /// sidechains, and attachments.
    #[test]
    fn claude_session_meta_parses_rename_and_color() {
        let log = r#"{"type":"user","message":{"content":"hi"}}
{"type":"custom-title","customTitle":"Refactor Auth","sessionId":"s1"}
{"type":"agent-color","agentColor":"Purple","sessionId":"s1"}
{"type":"custom-title","customTitle":"Fix OAuth Bug","sessionId":"s1"}
"#;
        let meta = parse_claude_session_meta(log);
        assert_eq!(meta.custom_title.as_deref(), Some("Fix OAuth Bug"));
        assert_eq!(meta.tab_color, Some(Some("purple".to_string())));

        let reset = parse_claude_session_meta(r#"{"type":"agent-color","agentColor":"default"}"#);
        assert_eq!(reset.tab_color, Some(None));
    }

    #[test]
    fn claude_lines_parse_and_merge() {
        let lines = [
            r#"{"type":"mode","mode":"normal"}"#,
            r#"{"type":"user","message":{"role":"user","content":"help me fix a bug"},"timestamp":"2026-06-08T09:01:47.010Z"}"#,
            r#"{"type":"attachment","attachment":{}}"#,
            r#"{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"Let me take a look."}]},"timestamp":"t2"}"#,
            r#"{"type":"assistant","message":{"role":"assistant","content":[{"type":"tool_use","name":"Bash","input":{}}]}}"#,
            r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","content":"ok"}]}}"#,
            r#"{"type":"assistant","message":{"role":"assistant","content":[{"type":"text","text":"Fixed it."},{"type":"tool_use","name":"Edit","input":{}}]}}"#,
            r#"{"type":"user","isSidechain":true,"message":{"role":"user","content":"subagent internals"}}"#,
        ];
        let msgs = merge(lines.iter().filter_map(|l| parse_claude_line(l)));
        assert_eq!(msgs.len(), 2);
        assert_eq!(msgs[0].role, "user");
        assert_eq!(msgs[0].text, "help me fix a bug");
        assert_eq!(
            msgs[0].timestamp.as_deref(),
            Some("2026-06-08T09:01:47.010Z")
        );
        // Merge three assistant rows and skip the intervening tool-result row.
        assert_eq!(msgs[1].role, "assistant");
        assert_eq!(msgs[1].text, "Let me take a look.\n\nFixed it.");
        assert_eq!(msgs[1].tools, vec!["Bash", "Edit"]);
    }

    /// Codex filters environment context and merges function-call tool names into the assistant turn.
    #[test]
    fn codex_lines_parse_and_merge() {
        let lines = [
            r#"{"timestamp":"t0","type":"session_meta","payload":{"id":"x","cwd":"/p"}}"#,
            r#"{"timestamp":"t1","type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"<environment_context>\n  <cwd>/p</cwd>\n</environment_context>"}]}}"#,
            r#"{"timestamp":"t2","type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":"check the database configuration"}]}}"#,
            r#"{"timestamp":"t3","type":"response_item","payload":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"Let me get a feel for the project layout first."}],"phase":"commentary"}}"#,
            r#"{"timestamp":"t4","type":"response_item","payload":{"type":"function_call","name":"shell","arguments":"{}"}}"#,
            r#"{"timestamp":"t5","type":"response_item","payload":{"type":"function_call_output","output":"..."}}"#,
            r#"{"timestamp":"t6","type":"response_item","payload":{"type":"reasoning","summary":[]}}"#,
            r#"{"timestamp":"t7","type":"response_item","payload":{"type":"message","role":"assistant","content":[{"type":"output_text","text":"The configuration lives in application.yml."}]}}"#,
        ];
        let msgs = merge(lines.iter().filter_map(|l| parse_codex_line(l)));
        assert_eq!(msgs.len(), 2);
        assert_eq!(msgs[0].role, "user");
        assert_eq!(msgs[0].text, "check the database configuration");
        assert_eq!(msgs[1].role, "assistant");
        assert_eq!(
            msgs[1].text,
            "Let me get a feel for the project layout first.\n\nThe configuration lives in application.yml."
        );
        assert_eq!(msgs[1].tools, vec!["shell"]);
    }

    #[test]
    fn grok_updates_join_streaming_chunks_and_attach_tools() {
        let lines = [
            r#"{"timestamp":1785204468,"method":"session/update","params":{"sessionId":"g1","update":{"sessionUpdate":"user_message_chunk","content":{"type":"text","text":"fix the login"}}}}"#,
            r#"{"timestamp":1785204469,"method":"session/update","params":{"sessionId":"g1","update":{"sessionUpdate":"agent_thought_chunk","content":{"type":"text","text":"private reasoning"}}}}"#,
            r#"{"timestamp":1785204470,"method":"session/update","params":{"sessionId":"g1","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"Let me "}}}}"#,
            r#"{"timestamp":1785204470,"method":"session/update","params":{"sessionId":"g1","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"check."}}}}"#,
            r#"{"timestamp":1785204471,"method":"session/update","params":{"sessionId":"g1","update":{"sessionUpdate":"tool_call","toolCallId":"t1","_meta":{"x.ai/tool":{"name":"read_file"}}}}}"#,
            r#"{"timestamp":1785204472,"method":"session/update","params":{"sessionId":"g1","update":{"sessionUpdate":"tool_call_update","toolCallId":"t1","content":[]}}}"#,
            r#"{"timestamp":1785204473,"method":"session/update","params":{"sessionId":"g1","update":{"sessionUpdate":"agent_message_chunk","content":{"type":"text","text":"Already fixed."}}}}"#,
        ]
        .join("\n");
        let messages = parse_grok_updates(&lines);
        assert_eq!(messages.len(), 2);
        assert_eq!(messages[0].role, "user");
        assert_eq!(messages[0].text, "fix the login");
        assert_eq!(
            messages[0].timestamp.as_deref(),
            Some("2026-07-28T02:07:48Z")
        );
        assert_eq!(messages[1].role, "assistant");
        assert_eq!(messages[1].text, "Let me check.Already fixed.");
        assert_eq!(messages[1].tools, vec!["read_file"]);
        assert!(!messages
            .iter()
            .any(|m| m.text.contains("private reasoning")));
    }

    #[test]
    fn grok_title_comes_from_summary_json_and_falls_back_to_the_session_summary() {
        let dir = std::env::temp_dir().join(format!("vlx-grok-title-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(grok_title_in(&dir), None, "no summary yet leaves the name alone");
        std::fs::write(dir.join("summary.json"), r#"{"generated_title":"  Fix the login page  "}"#).unwrap();
        assert_eq!(grok_title_in(&dir).as_deref(), Some("Fix the login page"));
        std::fs::write(dir.join("summary.json"), r#"{"session_summary":"Older recording"}"#).unwrap();
        assert_eq!(grok_title_in(&dir).as_deref(), Some("Older recording"));
        std::fs::write(dir.join("summary.json"), r#"{"generated_title":"   "}"#).unwrap();
        assert_eq!(grok_title_in(&dir), None);
        // Grok's titles can run long; the sidebar title is capped like a generated one.
        std::fs::write(dir.join("summary.json"), format!(r#"{{"generated_title":"{}"}}"#, "长".repeat(200))).unwrap();
        assert_eq!(grok_title_in(&dir).map(|title| title.chars().count()), Some(80));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn grok_tool_only_turn_is_preserved() {
        let line = r#"{"timestamp":1785204471,"method":"session/update","params":{"update":{"sessionUpdate":"tool_call","_meta":{"x.ai/tool":{"name":"run_terminal_command"}}}}}"#;
        let messages = parse_grok_updates(line);
        assert_eq!(messages.len(), 1);
        assert_eq!(messages[0].role, "assistant");
        assert!(messages[0].text.is_empty());
        assert_eq!(messages[0].tools, vec!["run_terminal_command"]);
    }

    #[test]
    fn codex_rate_limits_parse_payload_and_legacy_info_locations() {
        let text = [
            r#"{"type":"event_msg","payload":{"type":"token_count","info":{},"rate_limits":{"primary":{"used_percent":12.0,"window_minutes":300,"resets_at":111},"secondary":null,"plan_type":"plus"}}}"#,
            r#"{"type":"event_msg","payload":{"type":"token_count","info":{"rate_limits":{"primary":{"used_percent":34.0,"window_minutes":10080,"resets_at":222},"secondary":{"used_percent":5.0,"window_minutes":43200,"resets_at":333},"plan_type":"pro"}}}}"#,
        ]
        .join("\n");
        let usage = last_codex_rate_limits(&text).unwrap();
        assert_eq!(usage.primary.as_ref().unwrap().used_percent, 34.0);
        assert_eq!(usage.primary.as_ref().unwrap().window_minutes, 10080);
        assert_eq!(usage.primary.as_ref().unwrap().resets_at, Some(222));
        assert_eq!(usage.secondary.as_ref().unwrap().used_percent, 5.0);
        assert_eq!(usage.plan_type.as_deref(), Some("pro"));
    }

    /// Regression: after quota exhaustion Codex writes an empty premium snapshot. Skip it and preserve the preceding
    /// real 100% snapshot so the panel does not show only a dash.
    #[test]
    fn codex_rate_limits_skip_trailing_premium_empty_snapshot() {
        let text = [
            r#"{"type":"event_msg","payload":{"type":"token_count","rate_limits":{"limit_id":"codex","primary":{"used_percent":94.0,"window_minutes":43200,"resets_at":1784444950},"secondary":null,"plan_type":"free"}}}"#,
            r#"{"type":"event_msg","payload":{"type":"token_count","rate_limits":{"limit_id":"codex","primary":{"used_percent":100.0,"window_minutes":43200,"resets_at":1784444950},"secondary":null,"plan_type":"free"}}}"#,
            r#"{"type":"event_msg","payload":{"type":"token_count","rate_limits":{"limit_id":"premium","limit_name":null,"primary":null,"secondary":null,"plan_type":"free"}}}"#,
        ]
        .join("\n");
        let usage = last_codex_rate_limits(&text).expect(
            "the earlier real snapshot should be kept rather than the empty one at the tail",
        );
        let primary = usage
            .primary
            .as_ref()
            .expect("primary must not be cleared by an empty snapshot");
        assert_eq!(primary.used_percent, 100.0);
        assert_eq!(primary.window_minutes, 43200);
        assert_eq!(primary.resets_at, Some(1784444950));
    }

    /// All-empty snapshots return None so higher layers can scan older rollouts through latest_codex_rate_limits.
    #[test]
    fn codex_rate_limits_all_empty_returns_none() {
        let text = r#"{"type":"event_msg","payload":{"type":"token_count","rate_limits":{"limit_id":"premium","primary":null,"secondary":null,"plan_type":"free"}}}"#;
        assert!(last_codex_rate_limits(text).is_none());
    }

    #[test]
    fn codex_context_info_uses_latest_turn_and_last_request_tokens() {
        let text = [
            r#"{"type":"session_meta","payload":{"context_window":200000}}"#,
            r#"{"type":"turn_context","payload":{"model":"gpt-old"}}"#,
            r#"{"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"input_tokens":90000},"last_token_usage":{"input_tokens":12345},"model_context_window":258400}}}"#,
            r#"{"type":"turn_context","payload":{"model":"gpt-5.6"}}"#,
            r#"{"type":"response_item","payload":{"type":"custom_tool_call","name":"exec"}}"#,
        ]
        .join("\n");
        let info = last_codex_context_info(&text);
        assert_eq!(info.model.as_deref(), Some("gpt-5.6"));
        assert_eq!(info.context_tokens, Some(12345));
        assert_eq!(info.context_limit, 258400);
        assert_eq!(info.current_tool.as_deref(), Some("exec"));
    }

    #[test]
    fn codex_context_info_clears_tool_after_output() {
        let text = [
            r#"{"type":"response_item","payload":{"type":"function_call","name":"wait"}}"#,
            r#"{"type":"response_item","payload":{"type":"function_call_output","output":"done"}}"#,
        ]
        .join("\n");
        assert_eq!(last_codex_context_info(&text).current_tool, None);
    }

    /// Ignored read-only smoke test parsing the newest real local Claude transcript and printing sample messages.
    /// `cargo test --lib -- --ignored claude_transcript_real_file_smoke --nocapture`
    #[test]
    #[ignore = "depends on the real ~/.claude/projects history on this machine"]
    fn claude_transcript_real_file_smoke() {
        let projects = std::env::var_os("HOME")
            .map(std::path::PathBuf::from)
            .expect("HOME")
            .join(".claude/projects");
        // Select the most recently modified transcript.
        let mut files: Vec<(std::time::SystemTime, std::path::PathBuf)> = Vec::new();
        for dir in std::fs::read_dir(&projects).expect("reading projects").flatten() {
            let Ok(entries) = std::fs::read_dir(dir.path()) else {
                continue;
            };
            for f in entries.flatten() {
                let p = f.path();
                if p.extension().and_then(|s| s.to_str()) == Some("jsonl") {
                    if let Ok(m) = p.metadata().and_then(|m| m.modified()) {
                        files.push((m, p));
                    }
                }
            }
        }
        files.sort_by_key(|f| std::cmp::Reverse(f.0));
        let path = &files.first().expect("there should be at least one transcript").1;
        eprintln!("parsing: {}", path.display());
        let content = std::fs::read_to_string(path).expect("transcript should be readable");
        let msgs = merge(content.lines().filter_map(parse_claude_line));
        eprintln!("{} messages in total", msgs.len());
        for m in msgs.iter().take(6) {
            let text: String = m.text.chars().take(120).collect();
            eprintln!(
                "[{}] ({:?}) tool {:?}\n  {}",
                m.role, m.timestamp, m.tools, text
            );
        }
        assert!(!msgs.is_empty(), "a real transcript should parse into messages");
        assert!(msgs.iter().any(|m| m.role == "user"));
        assert!(msgs.iter().any(|m| m.role == "assistant"));
    }

    /// Uses the final main-chain assistant model and usage while skipping sidechain and synthetic rows.
    #[test]
    fn last_claude_usage_picks_last_main_chain() {
        let text = [
            r#"{"type":"user","message":{"content":"hi"}}"#,
            r#"{"type":"assistant","message":{"model":"claude-fable-5","usage":{"input_tokens":100,"cache_creation_input_tokens":200,"cache_read_input_tokens":300,"output_tokens":50},"content":[]}}"#,
            // Sidechain usage belongs to the subagent, not the main chain.
            r#"{"type":"assistant","isSidechain":true,"message":{"model":"claude-haiku-4-5","usage":{"input_tokens":9,"cache_read_input_tokens":1},"content":[]}}"#,
            // Skip synthetic API-error rows.
            r#"{"type":"assistant","message":{"model":"<synthetic>","content":[]}}"#,
            r#"{"type":"assistant","message":{"model":"claude-fable-5","usage":{"input_tokens":10,"cache_creation_input_tokens":20,"cache_read_input_tokens":1000},"content":[]}}"#,
            "not json",
        ]
        .join("\n");
        let (model, tokens) = last_claude_usage(&text);
        assert_eq!(model.as_deref(), Some("claude-fable-5"));
        assert_eq!(tokens, Some(1030));

        let (model, tokens) = last_claude_usage("{}\nnot json");
        assert!(model.is_none());
        assert!(tokens.is_none());
    }

    /// A Pi or OMP tail yields the latest model, its provider, and the prompt the model was sent.
    #[test]
    fn pi_tail_context_reads_the_last_assistant_usage() {
        let text = [
            r#"{"type":"model_change","id":"m1","parentId":null,"provider":"deepseek","modelId":"deepseek-flash"}"#,
            r#"{"type":"message","id":"u1","parentId":"m1","message":{"role":"user","content":"go"}}"#,
            r#"{"type":"message","id":"a1","parentId":"u1","message":{"role":"assistant","provider":"deepseek","model":"deepseek-flash","usage":{"input":100,"output":20,"cacheRead":800,"cacheWrite":100}}}"#,
            r#"{"type":"message","id":"a2","parentId":"a1","message":{"role":"assistant","provider":"deepseek","model":"deepseek-v4-pro","usage":{"input":150,"output":10,"cacheRead":900,"cacheWrite":0}}}"#,
            "not json",
        ]
        .join("\n");
        let latest = pi_tail_context(&text);
        assert_eq!(latest.model.as_deref(), Some("deepseek-v4-pro"));
        assert_eq!(latest.provider.as_deref(), Some("deepseek"));
        assert_eq!(latest.context_tokens, Some(1050));
        let empty = pi_tail_context("{}\nnot json");
        assert!(empty.model.is_none());
        assert!(empty.context_tokens.is_none());
    }

    /// Usage beyond the looked-up limit widens it to 1M; usage within it leaves the limit alone.
    #[test]
    fn widen_to_usage_never_reports_more_than_the_window() {
        assert_eq!(widen_to_usage(CONTEXT_LIMIT_DEFAULT, None), CONTEXT_LIMIT_DEFAULT);
        assert_eq!(widen_to_usage(CONTEXT_LIMIT_DEFAULT, Some(150_000)), CONTEXT_LIMIT_DEFAULT);
        assert_eq!(widen_to_usage(CONTEXT_LIMIT_DEFAULT, Some(726_600)), CONTEXT_LIMIT_1M);
        assert_eq!(widen_to_usage(CONTEXT_LIMIT_1M, Some(726_600)), CONTEXT_LIMIT_1M);
    }

    /// Current-turn stats begin after the final real user message; tool results are not boundaries. Sum output tokens,
    /// count tool_use, and deduplicate changed paths.
    #[test]
    fn turn_stats_counts_after_last_user_message() {
        let text = [
            // Previous turn, which must be ignored.
            r#"{"type":"user","message":{"role":"user","content":"old turn"}}"#,
            r#"{"type":"assistant","message":{"model":"claude-x","usage":{"input_tokens":0,"output_tokens":5},"content":[{"type":"tool_use","name":"Read","input":{"file_path":"old.ts"}}]}}"#,
            // Current-turn boundary: the final genuine user message.
            r#"{"type":"user","message":{"role":"user","content":"new turn"}}"#,
            r#"{"type":"assistant","message":{"model":"claude-x","usage":{"input_tokens":0,"output_tokens":100},"content":[{"type":"text","text":"ok"},{"type":"tool_use","id":"edit-a","name":"Edit","input":{"file_path":"a.ts"}}]}}"#,
            // A user-role all-tool_result row is not a new turn boundary.
            r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"edit-a","content":"done"}]}}"#,
            // Read does not change a file; Write repeats Edit's a.ts and is deduplicated.
            r#"{"type":"assistant","message":{"model":"claude-x","usage":{"input_tokens":0,"output_tokens":40},"content":[{"type":"tool_use","name":"Read","input":{"file_path":"x.ts"}},{"type":"tool_use","name":"Write","input":{"file_path":"a.ts"}}]}}"#,
        ]
        .join("\n");
        let stats = turn_stats_from_text(&text);
        assert_eq!(stats.tokens, Some(140)); // 100 + 40; exclude 5 from the previous turn.
        assert_eq!(stats.tools_used, Some(3)); // Edit + Read + Write
        assert_eq!(stats.files_touched, Some(1)); // Deduplicate Edit/Write of a.ts; exclude Read.
    }

    /// Tail reading returns the full text when cap covers it, otherwise discards the first partial line.
    #[test]
    fn read_tail_trims_partial_first_line() {
        let path = std::env::temp_dir().join(format!("vlx-read-tail-{}.jsonl", std::process::id()));
        std::fs::write(&path, "first line\nsecond line\nthird line\n").unwrap();
        // A large enough cap returns the complete text.
        let all = read_tail(&path, 4096).unwrap();
        assert_eq!(all, "first line\nsecond line\nthird line\n");
        // Starting inside the second line drops its fragment and begins at the third.
        let tail = read_tail(&path, "third line\n".len() as u64 + 3).unwrap();
        assert_eq!(tail, "third line\n");
        let archive = path.with_extension("jsonl.zst");
        std::fs::write(&archive, zstd::encode_all(all.as_bytes(), 1).unwrap()).unwrap();
        assert_eq!(read_tail(&archive, 4096).unwrap(), all);
        assert_eq!(read_tail(&archive, tail.len() as u64 + 3).unwrap(), tail);
        std::fs::remove_file(archive).unwrap();
        let _ = std::fs::remove_file(&path);
    }

    /// Ignored read-only smoke test running usage/settings parsing against the newest real local Claude transcript.
    /// `cargo test --lib -- --ignored context_info_real_file_smoke --nocapture`
    #[test]
    #[ignore = "depends on the real ~/.claude history on this machine"]
    fn context_info_real_file_smoke() {
        let projects = std::env::var_os("HOME")
            .map(std::path::PathBuf::from)
            .expect("HOME")
            .join(".claude/projects");
        let mut files: Vec<(std::time::SystemTime, std::path::PathBuf)> = Vec::new();
        for dir in std::fs::read_dir(&projects).expect("reading projects").flatten() {
            let Ok(entries) = std::fs::read_dir(dir.path()) else {
                continue;
            };
            for f in entries.flatten() {
                let p = f.path();
                if p.extension().and_then(|s| s.to_str()) == Some("jsonl") {
                    if let Ok(m) = p.metadata().and_then(|m| m.modified()) {
                        files.push((m, p));
                    }
                }
            }
        }
        files.sort_by_key(|f| std::cmp::Reverse(f.0));
        let path = &files.first().expect("there should be at least one transcript").1;
        eprintln!("parsing: {}", path.display());
        let tail = read_tail(path, CONTEXT_TAIL_BYTES).expect("reading the tail failed");
        let (model, tokens) = last_claude_usage(&tail);
        let settings = claude_settings();
        eprintln!(
            "model={model:?} tokens={tokens:?} settings_model={:?}",
            settings.as_ref().and_then(|s| s.get("model")),
        );
        assert!(model.is_some(), "a real transcript should yield a model");
        assert!(tokens.is_some(), "a real transcript should yield context tokens");
    }

    /// Deduplicates adjacent repeated tool names while preserving order across different tools.
    #[test]
    fn merge_dedups_consecutive_tools() {
        let pieces = vec![
            Piece {
                role: "assistant",
                text: String::new(),
                timestamp: None,
                tools: vec!["shell".into()],
            },
            Piece {
                role: "assistant",
                text: String::new(),
                timestamp: None,
                tools: vec!["shell".into()],
            },
            Piece {
                role: "assistant",
                text: "done".into(),
                timestamp: None,
                tools: vec!["apply_patch".into()],
            },
        ];
        let msgs = merge(pieces.into_iter());
        assert_eq!(msgs.len(), 1);
        assert_eq!(msgs[0].tools, vec!["shell", "apply_patch"]);
        assert_eq!(msgs[0].text, "done");
    }
}
