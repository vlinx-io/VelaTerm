//! Running agents as protocol peers: one child process per session, and the timeline it produces.
//!
//! Each session owns a Claude stream-json or Codex app-server process, or an OpenCode server. Three threads
//! serve it: one reads stdout and turns every line into timeline rows (for OpenCode, a fourth follows the
//! server's event stream instead, see `opencode`), one drains stderr so a failing launch can say why, and a
//! third flushes rows to the frontend on a fixed cadence.
//!
//! **When the process exists.** It is started by the first message sent, not by opening the view, and it is
//! let go when the view closes — at once if it is idle, otherwise when the running turn and the queue
//! behind it are done (`attach` / `detach`). The conversation outlives the process: the timeline stays in
//! the table, and the next message resumes the agent's own recording. Codex cannot share one app-server
//! between sessions the way its desktop app does, because a thread it has loaded keeps a writer lock on
//! its rollout and the protocol has no request to unload one; the terminal engine's `codex resume` would
//! then fail. See `docs/design/chat引擎进程生命周期_20260905_0755.md`.
//!
//! **Why a flush cadence.** Text arrives token by token. Emitting an event per token would put thousands of
//! messages a minute through the same channel that serves every other client, so rows are marked dirty and
//! swept a few times a second. That is fast enough to read as live typing and slow enough to stay cheap.
//!
//! **Why rows are addressed by id.** The agent describes a message twice: first as fragments while it is
//! being written, then once more, complete, when it is done. Both carry the same message id and block index,
//! so both land on the same row and the complete version simply overwrites what the fragments built. Tool
//! calls work the same way: the call creates the row, and the result — which arrives later, in a separate
//! message — finds it again by tool id.

use std::collections::{HashMap, HashSet, VecDeque};
use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Condvar, Mutex, RwLock};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use super::antigravity_protocol;

mod acp;
mod antigravity_tasks;
mod auth;
mod claude_identity;
mod codex;
mod codex_identity;
mod codex_read_state;
mod generation;
mod opencode;
mod outgoing_wire;
mod permission_restart;
mod prompt_suggestions;
mod pi;
mod zcode;

use super::acp_protocol;
use super::codex_protocol;
use super::pi_protocol;
use super::skills;
use super::config_schema::{self, ConfigKey};
use super::deepseek_models;
use super::opencode_protocol;
use super::protocol::{self, ChatImage, Delta, DeltaKind, Incoming};
use crate::host::AppCtx;
use crate::models::SessionKind;
use crate::pty::{AgentState, StatusSignal};

/// Ids of nested Task cards from the root timeline down to the card that owns a child thread.
type RowPath = Vec<String>;

/// How often dirty rows are swept to the frontend. Short enough to read as live typing.
const FLUSH_INTERVAL: Duration = Duration::from_millis(60);
pub(crate) const SNAPSHOT_PAGE_ROWS: usize = 60;
/// The rows' share of one snapshot response; the rest carries the message outline and control fields.
const SNAPSHOT_ROW_BYTES: usize = crate::agent::history_store::limits::PAGE_BYTES / 2;

/// How much of stderr to keep. Enough for a stack trace, bounded so a chatty CLI cannot grow without limit.
const STDERR_LIMIT: usize = 8 * 1024;

/// Milliseconds since the epoch, for the process facts the Info panel reports.
fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Event name carrying everything about one chat session.
pub fn event_name(session_id: &str) -> String {
    format!("chat://event/{session_id}")
}

// ─────────────────────────── Timeline ───────────────────────────

/// One row of the conversation.
///
/// Rows are what the view draws, so the shape is chosen for drawing: a tool call and its result are one row
/// because they are one card, and reasoning is separate from the answer because it is folded away separately.
#[derive(Clone, Debug, serde::Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ChatRow {
    #[serde(rename_all = "camelCase")]
    User {
        id: String,
        text: String,
        /// Images sent with the message, kept so the bubble can show what was handed over. Left out of
        /// the wire when there are none, which is almost every row.
        #[serde(skip_serializing_if = "Vec::is_empty")]
        images: Vec<ChatImage>,
        /// When it was said, in milliseconds since the epoch. Replayed rows carry the time the recording
        /// wrote down; live ones the time they arrived. `None` for a recording that never had one.
        #[serde(skip_serializing_if = "Option::is_none")]
        at: Option<i64>,
    },
    #[serde(rename_all = "camelCase")]
    Assistant {
        id: String,
        text: String,
        streaming: bool,
        /// The model reported for this reply, not the current session selection.
        #[serde(skip_serializing_if = "Option::is_none")]
        model: Option<String>,
        #[serde(skip_serializing_if = "Option::is_none")]
        at: Option<i64>,
        /// Wall-clock time from submitting the turn to its terminal result. Present only after the turn
        /// finishes; the live counter uses `ChatSnapshot::turn_started_at` while work is still running.
        #[serde(skip_serializing_if = "Option::is_none")]
        duration_ms: Option<u64>,
    },
    #[serde(rename_all = "camelCase")]
    Reasoning { id: String, text: String, streaming: bool },
    #[serde(rename_all = "camelCase")]
    Tool {
        id: String,
        name: String,
        input: Value,
        #[serde(skip_serializing_if = "Option::is_none")]
        output: Option<String>,
        is_error: bool,
        /// `running` until its result arrives, then `completed` or `failed`.
        status: &'static str,
        /// Provider-owned facts about a subagent represented by this tool call.
        ///
        /// Claude's task protocol is the only reliable source for background children: they may never
        /// emit a sidechain frame. Keeping the facts separate from the tool's raw input preserves both
        /// the protocol payload and a stable presentation contract for the view.
        #[serde(skip_serializing_if = "Option::is_none")]
        subagent: Option<SubagentInfo>,
        /// What a subagent did inside this call, in the order it did it.
        ///
        /// Only a `Task` call ever has any. The agent reports a subagent's messages and tool calls as
        /// ordinary frames tagged with this call's id, so without somewhere of their own to go they would
        /// land in the main conversation and bury the answer the user is waiting for.
        #[serde(skip_serializing_if = "Vec::is_empty")]
        children: Vec<ChatRow>,
    },
    #[serde(rename_all = "camelCase")]
    Error { id: String, message: String },
    /// What a slash command the agent answered itself printed back, such as `/effort` or `/context`.
    ///
    /// Its own row because it is neither side of the conversation: the agent did not say it, and drawing
    /// it as an answer would credit the model with words it never wrote.
    #[serde(rename_all = "camelCase")]
    Command { id: String, text: String },
    /// A shell command the user ran with `!` from the composer, with what it printed.
    ///
    /// Its own row because it is neither a prompt nor a tool call: the user ran it, the agent only gets
    /// told. `running` while it runs, then `completed` with its `exit_code`, or `cancelled`.
    #[serde(rename_all = "camelCase")]
    Shell {
        id: String,
        command: String,
        stdout: String,
        stderr: String,
        /// Provider text is retained exactly for rewind identity, independently of presentation.
        #[serde(skip)]
        source_text: String,
        /// The head of the stream was cut; only the tail is kept.
        stdout_truncated: bool,
        stderr_truncated: bool,
        output_incomplete: bool,
        status: &'static str,
        #[serde(skip_serializing_if = "Option::is_none")]
        exit_code: Option<i32>,
        #[serde(skip_serializing_if = "Option::is_none")]
        at: Option<i64>,
    },
    /// A remark about the conversation rather than a part of it — currently only that the replayed
    /// recording was cut short. Separate from `Error` because nothing went wrong and it must not read as
    /// a failure.
    #[serde(rename_all = "camelCase")]
    Notice { id: String, message: String },
    /// The conversation was summarized to make room in the context window.
    ///
    /// Worth a row of its own rather than a notice: it explains why the agent may not remember something
    /// said earlier, which is the one thing a reader needs from it. The wording is the view's, so the row
    /// carries only facts — `loading` while it runs, `completed` once the summary is in place.
    #[serde(rename_all = "camelCase")]
    Compaction {
        id: String,
        status: &'static str,
        /// `manual` when someone asked for it, `auto` when the window filled up.
        #[serde(skip_serializing_if = "Option::is_none")]
        trigger: Option<String>,
        /// How large the context was before the summary replaced it.
        #[serde(skip_serializing_if = "Option::is_none")]
        pre_tokens: Option<u64>,
    },
    /// A background task finished while the agent was idle, and the agent answered it in a turn of its own.
    ///
    /// A boundary like a prompt: without it, everything the agent reports on its own reads as the answer
    /// to whatever the person said last. `summary` is the agent's one-line account of the task, empty
    /// when it gave none; the label around it is the view's.
    #[serde(rename_all = "camelCase")]
    Wake {
        id: String,
        summary: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        at: Option<i64>,
    },
}

/// Compact, provider-neutral presentation facts for a subagent card.
#[derive(Clone, Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SubagentInfo {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) description: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) total_tokens: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) tool_uses: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) duration_ms: Option<u64>,
}

impl ChatRow {
    pub fn id(&self) -> &str {
        match self {
            ChatRow::User { id, .. }
            | ChatRow::Assistant { id, .. }
            | ChatRow::Reasoning { id, .. }
            | ChatRow::Tool { id, .. }
            | ChatRow::Error { id, .. }
            | ChatRow::Command { id, .. }
            | ChatRow::Shell { id, .. }
            | ChatRow::Notice { id, .. }
            | ChatRow::Compaction { id, .. }
            | ChatRow::Wake { id, .. } => id,
        }
    }
}

/// Baseline of an actively streaming row as of the previous flush, used to emit `O(delta)` append patches
/// instead of resending the entire accumulated message text every 60 ms.
#[derive(Clone)]
enum FlushedRow {
    Assistant {
        text: String,
        utf16_len: usize,
        model: Option<String>,
        at: Option<i64>,
    },
    Reasoning {
        text: String,
        utf16_len: usize,
    },
    Shell {
        command: String,
        stdout: String,
        stdout_utf16_len: usize,
        stderr: String,
        stderr_utf16_len: usize,
        at: Option<i64>,
    },
}

const MAX_FLUSHED_BASELINES: usize = 8;

impl FlushedRow {
    fn from_row(row: &ChatRow) -> Option<Self> {
        match row {
            ChatRow::Assistant { text, model, at, .. } => Some(Self::Assistant {
                utf16_len: text.encode_utf16().count(),
                text: text.clone(),
                model: model.clone(),
                at: *at,
            }),
            ChatRow::Reasoning { text, .. } => Some(Self::Reasoning {
                utf16_len: text.encode_utf16().count(),
                text: text.clone(),
            }),
            ChatRow::Shell {
                command,
                stdout,
                stderr,
                stdout_truncated,
                stderr_truncated,
                at,
                ..
            } if !stdout_truncated && !stderr_truncated => Some(Self::Shell {
                command: command.clone(),
                stdout_utf16_len: stdout.encode_utf16().count(),
                stdout: stdout.clone(),
                stderr_utf16_len: stderr.encode_utf16().count(),
                stderr: stderr.clone(),
                at: *at,
            }),
            _ => None,
        }
    }

    /// Build an incremental delta when `row` purely extends this baseline; returns None when a full row
    /// snapshot is required instead (e.g. non-prefix replacement or head truncation).
    fn try_delta(&self, row: &ChatRow) -> Option<(Value, Self)> {
        match (self, row) {
            (
                Self::Assistant {
                    text: prev_text,
                    utf16_len: prev_u16,
                    model: prev_model,
                    at: prev_at,
                },
                ChatRow::Assistant {
                    id,
                    text,
                    streaming,
                    model,
                    at,
                    duration_ms,
                },
            ) if *at == *prev_at
                && (model == prev_model || prev_model.is_none())
                && text.len() >= prev_text.len()
                && text.starts_with(prev_text.as_str()) =>
            {
                let append = &text[prev_text.len()..];
                let next_u16 = *prev_u16 + append.encode_utf16().count();
                let mut delta = json!({
                    "kind": "assistant",
                    "id": id,
                    "offset": *prev_u16,
                    "append": append,
                    "streaming": *streaming,
                });
                if model != prev_model {
                    if let Some(m) = model {
                        delta["model"] = json!(m);
                    }
                }
                if let Some(d) = duration_ms {
                    delta["durationMs"] = json!(d);
                }
                Some((
                    delta,
                    Self::Assistant {
                        text: text.clone(),
                        utf16_len: next_u16,
                        model: model.clone(),
                        at: *at,
                    },
                ))
            }
            (
                Self::Reasoning {
                    text: prev_text,
                    utf16_len: prev_u16,
                },
                ChatRow::Reasoning {
                    id,
                    text,
                    streaming,
                },
            ) if text.len() >= prev_text.len() && text.starts_with(prev_text.as_str()) => {
                let append = &text[prev_text.len()..];
                let next_u16 = *prev_u16 + append.encode_utf16().count();
                let delta = json!({
                    "kind": "reasoning",
                    "id": id,
                    "offset": *prev_u16,
                    "append": append,
                    "streaming": *streaming,
                });
                Some((
                    delta,
                    Self::Reasoning {
                        text: text.clone(),
                        utf16_len: next_u16,
                    },
                ))
            }
            (
                Self::Shell {
                    command: prev_cmd,
                    stdout: prev_out,
                    stdout_utf16_len: prev_out_u16,
                    stderr: prev_err,
                    stderr_utf16_len: prev_err_u16,
                    at: prev_at,
                },
                ChatRow::Shell {
                    id,
                    command,
                    stdout,
                    stderr,
                    stdout_truncated,
                    stderr_truncated,
                    output_incomplete,
                    status,
                    exit_code,
                    at,
                    ..
                },
            ) if !stdout_truncated
                && !stderr_truncated
                && command == prev_cmd
                && *at == *prev_at
                && stdout.len() >= prev_out.len()
                && stdout.starts_with(prev_out.as_str())
                && stderr.len() >= prev_err.len()
                && stderr.starts_with(prev_err.as_str()) =>
            {
                let append_out = &stdout[prev_out.len()..];
                let append_err = &stderr[prev_err.len()..];
                let next_out_u16 = *prev_out_u16 + append_out.encode_utf16().count();
                let next_err_u16 = *prev_err_u16 + append_err.encode_utf16().count();
                let mut delta = json!({
                    "kind": "shell",
                    "id": id,
                    "stdoutOffset": *prev_out_u16,
                    "appendStdout": append_out,
                    "stderrOffset": *prev_err_u16,
                    "appendStderr": append_err,
                    "outputIncomplete": *output_incomplete,
                    "status": *status,
                });
                if let Some(code) = exit_code {
                    delta["exitCode"] = json!(*code);
                }
                Some((
                    delta,
                    Self::Shell {
                        command: command.clone(),
                        stdout: stdout.clone(),
                        stdout_utf16_len: next_out_u16,
                        stderr: stderr.clone(),
                        stderr_utf16_len: next_err_u16,
                        at: *at,
                    },
                ))
            }
            _ => None,
        }
    }
}

/// The rows of one conversation, in order, addressable by id.
#[derive(Default)]
struct Timeline {
    revision: u64,
    reset_revision: u64,
    row_versions: HashMap<String, u64>,
    rows: Vec<ChatRow>,
    at: HashMap<String, usize>,
    /// Ids of rows changed since the last flush, in the order they changed.
    dirty: Vec<String>,
    /// A destructive timeline change must replace every client copy instead of being merged as row updates.
    replace_pending: bool,
    /// Bounded LRU of recently flushed streaming rows so consecutive 60 ms ticks emit suffix deltas.
    flushed: HashMap<String, FlushedRow>,
    flushed_order: VecDeque<String>,
}

enum TimelineFlush {
    None,
    Rows(Vec<ChatRow>),
    Replace(Vec<ChatRow>),
}

impl Timeline {
    fn wire_window(&self,rows:&[ChatRow]) -> Vec<Value> {rows.iter().map(snapshot_row).collect()}

    fn reset_flushed(&mut self) {
        self.flushed.clear();
        self.flushed_order.clear();
    }

    fn record_flushed(&mut self, id: &str, state: FlushedRow) {
        if !self.flushed.contains_key(id) {
            if self.flushed_order.len() >= MAX_FLUSHED_BASELINES {
                if let Some(evicted) = self.flushed_order.pop_front() {
                    self.flushed.remove(&evicted);
                }
            }
            self.flushed_order.push_back(id.to_string());
        }
        self.flushed.insert(id.to_string(), state);
    }

    /// Partition dirty rows into full row snapshots (first appearance or non-prefix edit) and compact
    /// UTF-16-indexed suffix deltas for rows already flushed earlier in the turn.
    fn partition_wire_rows(&mut self, rows: &[ChatRow]) -> (Vec<Value>, Vec<Value>) {
        let mut full = Vec::new();
        let mut deltas = Vec::new();
        for row in rows {
            let id = row.id();
            if let Some((delta, next_state)) = self.flushed.get(id).and_then(|prev| prev.try_delta(row)) {
                self.record_flushed(id, next_state);
                deltas.push(delta);
            } else {
                if let Some(state) = FlushedRow::from_row(row) {
                    self.record_flushed(id, state);
                } else if self.flushed.remove(id).is_some() {
                    self.flushed_order.retain(|k| k != id);
                }
                full.push(snapshot_row(row));
            }
        }
        (full, deltas)
    }
    fn restore_prefix(&mut self,mut history:Vec<ChatRow>) -> bool {
        if self.reset_revision!=0 {return false;}
        // Native rows already received in this process take precedence over the earlier snapshot.
        let live=std::mem::take(&mut self.rows);let current=live.iter().map(|row|row.id().to_owned()).collect::<HashSet<_>>();
        history.retain(|row|!current.contains(row.id()));history.extend(live);self.replace_all(history);true
    }
    /// Put rows from a recording this engine cannot resume in front of its own, replacing the reset.
    ///
    /// Unlike [`restore_prefix`](Self::restore_prefix), this also runs after the engine has already
    /// rebuilt its timeline from its own store, so a reopened conversation keeps what was said under the
    /// previous provider for as long as the new process is running.
    fn prepend_history(&mut self,mut history:Vec<ChatRow>) {
        let live=std::mem::take(&mut self.rows);let current=live.iter().map(|row|row.id().to_owned()).collect::<HashSet<_>>();
        history.retain(|row|!current.contains(row.id()));history.extend(live);self.replace_all(history);
    }
    /// Add a row, or replace the one that already carries this id.
    fn upsert(&mut self, row: ChatRow) {
        let id = row.id().to_string();
        match self.at.get(&id) {
            Some(&i) => self.rows[i] = row,
            None => {
                self.at.insert(id.clone(), self.rows.len());
                self.rows.push(row);
            }
        }
        self.revision += 1;
        self.row_versions.insert(id.clone(), self.revision);
        if !self.dirty.contains(&id) {
            self.dirty.push(id);
        }
    }

    /// Attach one turn's total duration to its last top-level answer.
    ///
    /// A turn may contain prose, tools, then more prose. Only the last answer carries the total so a single
    /// duration cannot look like several independent measurements. Child-agent answers stay inside their
    /// Task card and are deliberately excluded.
    fn finish_latest_turn(&mut self, duration_ms: u64) {
        let turn_start = self.rows.iter().rposition(|row| matches!(row, ChatRow::User { .. } | ChatRow::Shell { .. } | ChatRow::Wake { .. }));
        let Some(index) = self
            .rows
            .iter()
            .enumerate()
            .rev()
            .find_map(|(index, row)| {
                (turn_start.is_none_or(|start| index > start)
                    && matches!(row, ChatRow::Assistant { .. }))
                .then_some(index)
            })
        else {
            return;
        };
        let id = self.rows[index].id().to_string();
        if let ChatRow::Assistant { duration_ms: value, .. } = &mut self.rows[index] {
            *value = Some(duration_ms);
        }
        self.revision += 1;
        self.row_versions.insert(id.clone(), self.revision);
        if !self.dirty.contains(&id) {
            self.dirty.push(id);
        }
    }

    /// Add a row inside the tool call it belongs to, or replace the one already there.
    ///
    /// The parent is marked dirty rather than the child: rows travel whole, so a client redraws the card
    /// and everything under it in one go and never has to reassemble a subagent from separate pieces.
    ///
    /// A child can arrive before the call that owns it — the frames are separate lines and nothing
    /// orders them — so a missing parent is created rather than dropped. The name is a placeholder: the
    /// complete message describing the call follows and replaces it, whatever this CLI version calls
    /// its subagent tool.
    fn upsert_child(&mut self, parent_id: &str, child: ChatRow) {
        if self.at.get(parent_id).is_none() {
            self.upsert(ChatRow::Tool {
                id: parent_id.to_string(),
                name: "Task".to_string(),
                input: Value::Null,
                output: None,
                is_error: false,
                status: "running",
                subagent: None,
                children: Vec::new(),
            });
        }
        let Some(&i) = self.at.get(parent_id) else { return };
        if let ChatRow::Tool { children, .. } = &mut self.rows[i] {
            let id = child.id().to_string();
            match children.iter().position(|c| c.id() == id) {
                Some(at) => children[at] = child,
                None => children.push(child),
            }
        }
        let id = parent_id.to_string();
        self.revision += 1;
        self.row_versions.insert(id.clone(), self.revision);
        if !self.dirty.contains(&id) {
            self.dirty.push(id);
        }
    }

    /// Add or replace a row inside an arbitrarily nested Task card.
    ///
    /// Codex agents may themselves spawn agents. The complete path is retained so a grandchild's work is
    /// attached to its immediate parent rather than flattened into the first Task in the conversation.
    fn upsert_at(&mut self, parent_path: &[String], row: ChatRow) {
        if parent_path.is_empty() {
            self.upsert(row);
            return;
        }
        let root_id = parent_path[0].clone();
        let Some(children) = nested_children_mut(&mut self.rows, parent_path) else {
            return;
        };
        let id = row.id().to_string();
        match children.iter().position(|child| child.id() == id) {
            Some(index) => children[index] = row,
            None => children.push(row),
        }
        self.revision += 1;
        self.row_versions.insert(root_id.clone(), self.revision);
        if !self.dirty.contains(&root_id) {
            self.dirty.push(root_id);
        }
    }

    fn get(&self, id: &str) -> Option<&ChatRow> {
        self.at.get(id).map(|&i| &self.rows[i])
    }

    /// Top-level user messages in display order. Child-agent prompts are deliberately excluded.
    fn user_messages(&self) -> Vec<(String, String)> {
        self.rows
            .iter()
            .filter_map(|row| match row {
                ChatRow::User { id, text, .. } => Some((id.clone(), text.clone())),
                ChatRow::Shell { id, source_text, status, .. } if *status != super::shell::STATUS_RUNNING => Some((id.clone(), source_text.clone())),
                _ => None,
            })
            .collect()
    }

    /// Drop one user message and everything after it, then require a full client-side replacement.
    ///
    /// An unknown id is a hard no-op. Treating lookup failure as index zero would make a stale button look
    /// exactly like total conversation loss.
    fn trim_from_user(&mut self, id: &str) -> bool {
        let Some(index) = self.at.get(id).copied() else { return false };
        if !matches!(self.rows.get(index), Some(ChatRow::User { .. } | ChatRow::Shell { .. })) {
            return false;
        }
        self.rows.truncate(index);
        self.at.clear();
        for (index, row) in self.rows.iter().enumerate() {
            self.at.insert(row.id().to_string(), index);
        }
        self.dirty.clear();
        self.reset_flushed();
        self.revision += 1;
        self.reset_revision = self.revision;
        self.row_versions.clear();
        self.replace_pending = true;
        true
    }

    /// Remove a single top-level row by id and force a full client-side replacement.
    pub(super) fn remove_row(&mut self, id: &str) -> bool {
        let Some(index) = self.at.remove(id) else { return false };
        self.rows.remove(index);
        self.at.clear();
        for (idx, row) in self.rows.iter().enumerate() {
            self.at.insert(row.id().to_string(), idx);
        }
        self.dirty.clear();
        self.reset_flushed();
        self.revision += 1;
        self.reset_revision = self.revision;
        self.row_versions.clear();
        self.replace_pending = true;
        true
    }

    /// Replace every row with a fresh reading of the conversation, and require a full client-side
    /// replacement. Used when the agent's own record is the authority — after a restore, or on resume.
    fn replace_all(&mut self, rows: Vec<ChatRow>) {
        self.rows = rows;
        self.at.clear();
        for (index, row) in self.rows.iter().enumerate() {
            self.at.insert(row.id().to_string(), index);
        }
        self.dirty.clear();
        self.reset_flushed();
        self.revision += 1;
        self.reset_revision = self.revision;
        self.row_versions.clear();
        self.replace_pending = true;
    }

    /// Find a row where a frame with this parent would have put it: in the conversation, or inside the
    /// tool call named by `parent`. A subagent's calls carry ids of their own, so looking only at the top
    /// level would miss them and answer the result with an empty card.
    fn find(&self, parent: Option<&str>, id: &str) -> Option<&ChatRow> {
        match parent {
            None => self.get(id),
            Some(parent) => match self.get(parent) {
                Some(ChatRow::Tool { children, .. }) => children.iter().find(|c| c.id() == id),
                _ => None,
            },
        }
    }

    fn find_at(&self, parent_path: &[String], id: &str) -> Option<&ChatRow> {
        if parent_path.is_empty() {
            return self.get(id);
        }
        nested_children(&self.rows, parent_path)?.iter().find(|row| row.id() == id)
    }

    /// Update a top-level subagent card without discarding its tool input, result, or child timeline.
    fn update_subagent(
        &mut self,
        id: &str,
        patch: impl FnOnce(&mut SubagentInfo),
        status: Option<&'static str>,
        output: Option<String>,
    ) {
        if self.at.get(id).is_none() {
            self.upsert(ChatRow::Tool {
                id: id.to_string(),
                name: "Task".to_string(),
                input: Value::Null,
                output: None,
                is_error: false,
                status: "running",
                subagent: Some(SubagentInfo::default()),
                children: Vec::new(),
            });
        }
        let Some(&i) = self.at.get(id) else { return };
        if let ChatRow::Tool {
            output: current_output,
            is_error,
            status: current_status,
            subagent,
            ..
        } = &mut self.rows[i]
        {
            let facts = subagent.get_or_insert_with(SubagentInfo::default);
            patch(facts);
            if let Some(next) = status {
                *current_status = next;
                *is_error = next == "failed";
            }
            if output.is_some() {
                *current_output = output;
            }
        }
        let id = id.to_string();
        self.revision += 1;
        self.row_versions.insert(id.clone(), self.revision);
        if !self.dirty.contains(&id) {
            self.dirty.push(id);
        }
    }

    /// Update a Task addressed by its complete nesting path.
    fn update_subagent_at(
        &mut self,
        path: &[String],
        patch: impl FnOnce(&mut SubagentInfo),
        status: Option<&'static str>,
        output: Option<String>,
    ) {
        let Some((id, parent_path)) = path.split_last() else { return };
        if parent_path.is_empty() {
            self.update_subagent(id, patch, status, output);
            return;
        }
        let root_id = parent_path[0].clone();
        let Some(row) = nested_children_mut(&mut self.rows, parent_path)
            .and_then(|children| children.iter_mut().find(|row| row.id() == id))
        else {
            return;
        };
        if let ChatRow::Tool {
            output: current_output,
            is_error,
            status: current_status,
            subagent,
            ..
        } = row
        {
            let facts = subagent.get_or_insert_with(SubagentInfo::default);
            patch(facts);
            if let Some(next) = status {
                *current_status = next;
                *is_error = next == "failed";
            }
            if output.is_some() {
                *current_output = output;
            }
        }
        self.revision += 1;
        self.row_versions.insert(root_id.clone(), self.revision);
        if !self.dirty.contains(&root_id) {
            self.dirty.push(root_id);
        }
    }

    fn take_dirty(&mut self) -> Vec<ChatRow> {
        let ids = std::mem::take(&mut self.dirty);
        ids.iter()
            .filter_map(|id| self.at.get(id).map(|&i| self.rows[i].clone()))
            .collect()
    }

    fn take_flush(&mut self) -> TimelineFlush {
        if self.replace_pending {
            self.replace_pending = false;
            self.dirty.clear();
            return TimelineFlush::Replace(self.rows.clone());
        }
        let rows = self.take_dirty();
        if rows.is_empty() {
            TimelineFlush::None
        } else {
            TimelineFlush::Rows(rows)
        }
    }
}

fn nested_children<'a>(rows: &'a [ChatRow], path: &[String]) -> Option<&'a [ChatRow]> {
    let (id, tail) = path.split_first()?;
    let row = rows.iter().find(|row| row.id() == id)?;
    let ChatRow::Tool { children, .. } = row else { return None };
    if tail.is_empty() {
        Some(children)
    } else {
        nested_children(children, tail)
    }
}

fn nested_children_mut<'a>(
    rows: &'a mut [ChatRow],
    path: &[String],
) -> Option<&'a mut Vec<ChatRow>> {
    let (id, tail) = path.split_first()?;
    let row = rows.iter_mut().find(|row| row.id() == id)?;
    let ChatRow::Tool { children, .. } = row else { return None };
    if tail.is_empty() {
        Some(children)
    } else {
        nested_children_mut(children, tail)
    }
}

/// A message typed while the agent was busy, waiting for the turn in progress to end.
///
/// It is not a timeline row: nothing has been said yet, and it can still be edited or dropped. It becomes
/// a `User` row at the moment it is actually written to the agent.
#[derive(Clone, Debug)]
pub struct QueuedMessage {
    pub id: String,
    pub text: String,
    /// Images attached to it, waiting along with the text.
    pub images: Vec<ChatImage>,
}

impl serde::Serialize for QueuedMessage {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeMap;
        let mut map = serializer.serialize_map(None)?;
        map.serialize_entry("id", &self.id)?;
        map.serialize_entry("text", &self.text)?;
        if self.images.is_empty() {
            // Events and reconnect snapshots use the same backend interpretation of shell context.
            if let Some(context) = super::shell::parse_context(&self.text) {
                map.serialize_entry("shellCommand", &context.command)?;
            }
        } else {
            map.serialize_entry("images", &self.images)?;
        }
        map.end()
    }
}

/// A saved permission choice that differs from the last policy accepted by Codex.
#[derive(Clone, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingPermissionMode {
    pub current: String,
    pub next: String,
}

#[derive(Default)]
struct CodexPermissionState {
    applied: Option<String>,
    /// Retain each request's policy: the selection may change again before its acknowledgement.
    requests: HashMap<String, String>,
}

/// Optional bounded synchronization request. Missing options preserve the legacy full snapshot.
#[derive(Clone, Default, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatWindow {
    pub before: Option<String>,
    pub from: Option<String>,
    pub since: Option<u64>,
    pub epoch: Option<u64>,
    #[serde(default)]
    pub control_only: bool,
}

/// A conversation's full state, as handed to a client that just connected or reopened the view.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSnapshot {
    pub prompt_suggestion: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub user_messages: Option<Vec<super::user_messages::UserMessage>>,
    pub positions: HashMap<String, usize>,
    pub page_kind: &'static str,
    pub has_more: bool,
    pub total_rows: usize,
    pub submission_receipts: bool,
    pub rows_revision: u64,
    pub queue_revision: u64,
    pub rewind_scopes: Vec<&'static str>,
    pub running: bool,
    /// Timeline rows with image bytes replaced by stable attachment references.
    ///
    /// A pane resolves a reference only when it needs the image. This keeps a snapshot proportional to
    /// the conversation text instead of retransmitting several megabytes of Base64 to every observer.
    #[serde(serialize_with = "serialize_snapshot_rows")]
    pub rows: Vec<ChatRow>,
    /// Messages waiting for the turn in progress to finish, in the order they will be sent.
    #[serde(serialize_with = "serialize_snapshot_queue")]
    pub queue: Vec<QueuedMessage>,
    /// Permission questions still waiting for an answer.
    pub permissions: Vec<Value>,
    /// Runtime tool permissions delegated from active v2 child workers to this planning session.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub delegated_permissions: Vec<Value>,
    /// Slash commands and skills this agent offers, as reported at startup.
    pub commands: Vec<Value>,
    /// Settings `/config` accepts, for completing it.
    pub config_keys: Vec<ConfigKey>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub agent_session_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub effort: Option<String>,
    /// Whether the running agent accepts image prompts; absent until it has said so.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub images: Option<bool>,
    /// A saved pair, including explicit automatic values, for a conversation without a running peer.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub selection: Option<crate::agent::session_settings::Selection>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub mode: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pending_permission_mode: Option<PendingPermissionMode>,
    /// Codex collaboration style, independent of its filesystem/approval mode above.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub collaboration_mode: Option<String>,
    /// Presets reported by the running Codex app-server. Empty for Claude and unsupported Codex versions.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub collaboration_modes: Vec<codex_protocol::CollaborationModePreset>,
    /// Codex service tier and personality chosen for this conversation, when they differ from the defaults.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub service_tier: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub personality: Option<String>,
    /// Claude only: whether Claude in Chrome is attached to this conversation. Filled from the database by
    /// the command layer, which owns the conversation's settings whether or not a process is running.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub chrome: Option<bool>,
    /// A usage limit stopped this conversation and it continues on its own at this time.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto_continue: Option<super::auto_continue::Waiting>,
    /// The agent process behind this conversation, and when it started.
    ///
    /// A chat session has no PTY, so nothing else in the product knows there is a process at all: the
    /// Info panel drew "started", "uptime" and this session's CPU from the PTY's record and had none.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
    /// Milliseconds since the epoch.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub started_at: Option<u64>,
    /// When the current turn began, in milliseconds since the epoch. The client uses this authoritative
    /// instant to redraw only the small elapsed-time label once per second.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub turn_started_at: Option<u64>,
    /// What the Claude process reports about itself beyond the conversation. Empty for other agents.
    #[serde(flatten)]
    pub extras: ClaudeExtras,
}

/// Statuses after which a task reports nothing more. "ended" is synthesized when the inventory drops a task
/// before (or without) a terminal frame naming it.
const FINISHED_TASK_STATUSES: [&str; 8] = ["completed", "failed", "error", "killed", "stopped", "canceled", "cancelled", "ended"];

/// How many finished tasks stay listed until the next turn prunes them.
const FINISHED_TASK_CAP: usize = 20;

/// How long a release waits for the terminal frames of a task the inventory just dropped.
///
/// Claude empties `background_tasks_changed` first and sends `task_updated` and `task_notification` (final
/// status, summary, output file) afterwards. A task tab that outlives its conversation pane shows exactly
/// those, so the process is not killed on the drop itself; a task whose frames never come is let go after
/// this grace so nothing leaks.
const TASK_SETTLE_GRACE: Duration = Duration::from_secs(2);

/// How long a session showing background for its background work waits, once that work is over, for the
/// turn in which Claude answers it.
///
/// Claude begins that turn's request within moments of the last task notification, so a wait this long
/// without one means no turn is coming and the session is idle.
#[cfg(not(test))]
const WAKE_GRACE: Duration = Duration::from_secs(5);
#[cfg(test)]
const WAKE_GRACE: Duration = Duration::from_millis(150);

/// The longest a request Claude started on its own may hold working before its response begins. A slow
/// first token is expected on a large context; a request that never produces one must not pin the state.
const WAKE_LIMIT: Duration = Duration::from_secs(300);

/// One background task as the composer and the task tab see it: Claude's inventory entry merged with every
/// task-protocol frame that named the same task_id, or an OpenCode background job mapped onto the same
/// shape. Wire keys stay Claude's snake_case.
#[derive(Clone, Debug, Default, serde::Serialize)]
pub struct BackgroundTask {
    pub task_id: String,
    /// "local_workflow", "local_agent", "local_bash"; empty until a frame names it.
    pub task_type: String,
    /// Live: `task_progress.description` ("Phase: agent" for workflows) wins over the inventory's static text.
    pub description: String,
    /// The static description from `task_progress.summary`, or the final summary of `task_notification`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    /// "running", one of Claude's terminal values, or the synthesized "ended".
    pub status: String,
    /// Derived by the backend when publishing; unknown provider states are not terminal.
    pub finished: bool,
    pub can_stop: bool,
    pub elapsed_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tool_use_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub workflow_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_tool_name: Option<String>,
    /// Stamped here on the first frame; the protocol carries no task-level start time.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub started_at: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<u64>,
    /// `{total_tokens, tool_uses, duration_ms}` as last reported.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub usage: Option<Value>,
    /// The workflow's phase/agent tree, kept from the last frame that carried one (about every second frame).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub workflow_progress: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output_file: Option<String>,
    /// Seen in a `background_tasks_changed` inventory; only listed tasks are published.
    #[serde(skip)]
    pub listed: bool,
    #[serde(skip)]
    in_inventory: bool,
    #[serde(skip)]
    synthetic_end: bool,
}

impl BackgroundTask {
    fn finished(&self) -> bool {
        FINISHED_TASK_STATUSES.contains(&self.status.as_str())
    }

    fn set_status(&mut self, status: &str, now: u64) {
        if matches!(status, "running" | "pending" | "paused") && self.finished() {
            self.started_at = Some(now);
            self.ended_at = None;
            self.summary = None;
            self.output_file = None;
            self.last_tool_name = None;
            self.usage = None;
            self.workflow_progress = None;
        }
        if self.synthetic_end { self.ended_at = None; }
        self.synthetic_end = false;
        self.status = status.into();
        if self.finished() && self.ended_at.is_none() { self.ended_at = Some(now); }
    }

    fn publish(&mut self, now: u64) {
        self.finished = self.finished();
        self.can_stop = self.in_inventory && !self.finished;
        self.elapsed_ms = self.started_at.map(|start| self.ended_at.unwrap_or(now).saturating_sub(start))
            .or_else(|| self.usage.as_ref()?.get("duration_ms")?.as_u64()).unwrap_or(0);
        if let Some(entries) = self.workflow_progress.as_mut().and_then(Value::as_array_mut) {
            for entry in entries {
                if entry["type"] != "workflow_agent" { continue; }
                let elapsed = entry["durationMs"].as_u64().or_else(|| {
                    entry["startedAt"].as_u64().map(|start| self.ended_at.unwrap_or(now).saturating_sub(start))
                });
                if let Some(elapsed) = elapsed { entry["elapsedMs"] = json!(elapsed); }
                entry["elapsedRunning"] = json!(!self.finished && entry["state"] == "start");
            }
        }
    }
}

/// Live facts the agent reports outside the conversation, shown by the composer.
///
/// Claude fills most of them from its control protocol; OpenCode fills the background-task list from its
/// server. Sent whole on every change under one `extras` event: a client that connects late reads the
/// same object from the snapshot, and nobody has to merge partial updates.
#[derive(Clone, Debug, Default, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClaudeExtras {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auth: Option<auth::AuthState>,
    /// Numeric, provider-reported cumulative token counters for background workflow accounting.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub native_usage: Option<Value>,
    #[serde(skip)]
    generation: generation::GenerationTiming,
    /// Context the last API call carried: input plus cache reads and cache writes.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context_tokens: Option<u64>,
    /// The window that context is counted against, as reported for the model that answered.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context_window: Option<u64>,
    /// Running total for this process, in US dollars, as the agent itself accounts it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total_cost_usd: Option<f64>,
    /// What Amp has recorded for this conversation's thread (cost, tokens, requests). Amp's ACP adapter
    /// reports no cost, so it is read with `amp threads usage` after each turn.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub amp_billing: Option<crate::agent::usage::AmpThreadUsage>,
    /// A billing lookup is running, so a quick second turn does not start another.
    #[serde(skip)]
    amp_billing_busy: bool,
    /// When the last billing poll for this conversation started, successful or not, so a turn only starts
    /// another once `AMP_BILLING_MIN_INTERVAL` has passed. A failing poll therefore backs off like a good one.
    #[serde(skip)]
    amp_billing_polled_at: Option<std::time::Instant>,
    /// The `get_context_usage` answer after the last turn: categories and the compaction-aware maximum.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub context_usage: Option<Value>,
    /// The subscription rate-limit windows as last reported.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rate_limit: Option<Value>,
    /// Background tasks merged per task_id from the agent's own reports; finished ones stay listed with
    /// their final state until the next turn starts. Claude's foreground subagents are held here too but
    /// only published once an inventory names them (see `published`); OpenCode promotes the work that
    /// outlives a turn directly.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub background_tasks: Vec<BackgroundTask>,
    /// Whether fast mode was switched on for this process.
    pub fast_mode: bool,
    /// The Claude CLI answered `list_models` as an unknown request: it predates live model listing, so the
    /// composer falls back to the built-in catalogue and suggests updating.
    pub list_models_unsupported: bool,
    /// A failed API call being retried right now; cleared by the next frame that says the call went through.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub api_retry: Option<Value>,
    /// The model named by the last assistant frame, which is the key into `modelUsage` at turn end.
    #[serde(skip)]
    pub usage_model: Option<String>,
    /// Set when a subscription usage limit refused the running turn; taken when the turn ends.
    #[serde(skip)]
    pub usage_limit_hit: bool,
    /// Codex account rate-limit buckets merged from `account/rateLimits/updated`, keyed by limit id.
    #[serde(skip)]
    pub codex_rate_limits: Value,
}

impl ClaudeExtras {
    /// The view clients receive: every task the inventory has named, finished or not. Tasks known only
    /// from `task_*` frames are foreground work and stay out until `backgroundAll` lists them.
    fn published(&self) -> ClaudeExtras {
        let mut extras = self.clone();
        extras.background_tasks.retain(|task| task.listed);
        let now = now_ms();
        for task in &mut extras.background_tasks { task.publish(now); }
        extras
    }
}

// ─────────────────────────── Sessions ───────────────────────────

/// The environment every process this engine starts for a session gets: the agent itself, and a shell
/// command run from the conversation view, which must see exactly what the agent would.
pub(crate) fn agent_environment(app: &AppCtx, session_id: &str, cmd: &mut std::process::Command) {
    agent_environment_in_shell(app, session_id, cmd, None);
}

pub(crate) fn agent_environment_in_shell(app: &AppCtx, session_id: &str, cmd: &mut std::process::Command, shell: Option<&str>) {
    let session = app.db().conn.lock().ok()
        .and_then(|conn| crate::db::repo::get_session(&conn, session_id).ok().flatten());
    let stored_shell = session.as_ref().map(|session| {
        crate::pty::manager::resolve_shell(session.kind, session.shell.clone(), app.data_dir().ok().as_deref()).0
    });
    if let Some(environment) = crate::login_env::latest_environment_in(shell.or(stored_shell.as_deref()), cmd.get_current_dir()) { environment.apply_command(cmd); }
    // The same reasoning as for PTY sessions: an agent we start is a session of its own, never a
    // continuation of whatever harness happened to launch VelaTerm.
    for key in crate::pty::manager::AGENT_HARNESS_MARKERS {
        cmd.env_remove(key);
    }
    // Give the agent this instance's identity, the same way pty/manager.rs does for a terminal. `vspawn`
    // and `vopen` read these to reach the local `/spawn` and `/view` endpoints, and their PATH shims call
    // `$VLX_EXE`. Without this the child inherits whatever the backend was started with: nothing when
    // it was launched from a plain shell, and another instance's session when it was launched from
    // inside a VelaTerm session: the spawn card then appears in that instance, under that session.
    let hook = app.hooks().endpoint();
    cmd.env("VLX_SESSION_ID", session_id);
    cmd.env("VLX_TOKEN", &hook.token);
    // Some harnesses drop inherited names that look like credentials, `VLX_TOKEN` included, from the
    // shell their tools run in. Mirror the token under `VLX_AUTH` so `vspawn` and the other commands
    // still reach this instance; see agent/session_env.rs.
    cmd.env("VLX_AUTH", &hook.token);
    cmd.env("VLX_SPAWN_URL", format!("http://127.0.0.1:{}", hook.port));
    // Tell global user-level hooks (such as Grok) that this process is driven by the chat protocol,
    // so status hooks can exit immediately without waiting on stdin or posting ignored callbacks.
    cmd.env(
        crate::agent::hook_bridge::CHAT_ENGINE_ENV,
        crate::agent::hook_bridge::CHAT_ENGINE_VALUE,
    );
    // Give a spawned session the id of whoever spawned it, matching pty/manager.rs. Absent for
    // top-level sessions; `vself` expands the id into the full ancestry when more than the parent is
    // needed.
    if let Some(parent) = session.and_then(|session| session.parent_session_id) { cmd.env("VLX_PARENT_SESSION_ID", parent); }
    if let Ok(exe) = std::env::current_exe() {
        cmd.env("VLX_EXE", exe.as_os_str());
    }
    if let Ok(data_dir) = app.data_dir() {
        let bin = crate::agent::spawn_cli::bin_dir(&data_dir);
        let existing = cmd.get_envs().find(|(key, _)| *key == "PATH")
            .and_then(|(_, value)| value.map(|path| path.to_string_lossy().into_owned()))
            .or_else(|| crate::appimage::clean_var("PATH")).unwrap_or_default();
        let sep = if cfg!(windows) { ';' } else { ':' };
        cmd.env("PATH", format!("{}{sep}{existing}", bin.display()));
        cmd.env("VLX_BIN_DIR", bin.as_os_str());
    }
    // On Windows, point Claude Code at VelaTerm's bundled/full Git Bash (or system Git Bash) when
    // CLAUDE_CODE_GIT_BASH_PATH is unset so conversation sessions start cleanly without system Git.
    #[cfg(windows)]
    crate::agent::gitbash::inject_claude_git_bash(cmd, app.data_dir().ok().as_deref());
    // Per-session values a terminal session injects for its own hooks. They belong to whichever session
    // the backend was started from, not to this one, and the chat engine does not use them.
    for key in [
        crate::agent::inject::CLAUDE_SETTINGS_ENV,
        crate::agent::inject::NOTFOUND_URL_ENV,
    ] {
        cmd.env_remove(key);
    }
}

struct ChatProcess {
    callbacks: RwLock<()>,
    /// The native conversation this process is expected to reopen. Cleared when the engine deliberately
    /// abandons the recorded conversation (it turned out to be gone) and opens a fresh one, so the
    /// identity guard accepts the replacement instead of vetoing it.
    expected_native: Mutex<Option<String>>,
    identity_checked: AtomicBool,
    owner: Mutex<Option<super::ownership::Owner>>,
    kind: SessionKind,
    cwd: Option<String>,
    bin: String,
    /// CLI version captured before this process started, even if its installation later updates.
    version: Option<String>,
    auth_settings_args: Vec<String>,
    auth_restart: AtomicBool,
    action: Mutex<()>,
    stdin: Mutex<Option<ChildStdin>>,
    child: Mutex<Child>,
    timeline: Mutex<Timeline>,
    /// Permission questions waiting for an answer, keyed by the agent's request id.
    permissions: Mutex<HashMap<String, Value>>,
    /// Native recording sizes captured before launch; rows past them belong to this process's timeline.
    history_cut:Option<crate::agent::history_store::api::ProcessCut>,
    /// Earlier rows are served as history pages instead of a restored timeline prefix.
    history_paged:AtomicBool,
    codex_client_ids:bool,
    codex_pending_user_ids:Mutex<HashMap<String,String>>,
    commands: Mutex<Vec<Value>>,
    /// Settings the agent accepts, so the composer can complete `/config`. Filled in the background.
    config_keys: Mutex<Vec<ConfigKey>>,
    /// Claude task id to the canonical Task tool-use id announced by `task_started`.
    subagent_ids: Mutex<HashMap<String, String>>,
    /// Codex child thread id to the complete Task path that owns its visible activity.
    codex_subagent_ids: Mutex<HashMap<String, RowPath>>,
    /// Child notifications can race ahead of the collab item that names their parent. Keep a small,
    /// bounded backlog until the route is known instead of leaking them into the main conversation.
    ///
    /// OpenCode's child sessions use the same two tables: its subagents run in sessions of their own, and
    /// their events arrive before the `task` call names them just as Codex's do.
    codex_pending_child_events: Mutex<HashMap<String, Vec<(String, Value)>>>,
    /// The OpenCode server behind this conversation and what the engine has learned from it.
    opencode: Mutex<opencode::OpencodeState>,
    /// The Pi/OMP side of this conversation: its variant, model catalogue, and pending extension dialogs.
    pi: Mutex<pi::PiState>,
    zcode: Mutex<zcode::ZcodeState>,
    /// The ACP side of this conversation: its session catalogue, timeline mapper and pending requests.
    acp: Mutex<acp::AcpState>,
    /// Codex service tier (`fast`, or another id from its model catalogue) for subsequent turns. None
    /// keeps whatever the thread was opened with.
    service_tier: Mutex<Option<String>>,
    /// Codex personality (`none`, `friendly`, `pragmatic`) for subsequent turns; None keeps the configured one.
    personality: Mutex<Option<String>>,
    /// Why the running Codex turn is about to fail: the `error` notification arrives before the
    /// `turn/completed` that ends the turn, and the reason is shown once, when it does.
    codex_turn_error: Mutex<Option<String>>,
    codex_read_state: Mutex<codex_read_state::ReadState>,
    /// See `ClaudeExtras`.
    extras: Mutex<ClaudeExtras>,
    /// The catalogue Claude answered `list_models` with, as sent. Empty until it answers.
    claude_models: Mutex<Vec<Value>>,
    agent_session_id: Mutex<Option<String>>,
    /// Serialize settings requests so acknowledgements cannot commit out of order.
    settings_change: Mutex<()>,
    model: Mutex<Option<String>>,
    effort: Mutex<Option<String>>,
    mode: Mutex<String>,
    permission_confirmed: AtomicBool,
    /// Claude only: whether this process was launched with the capability to switch to `bypassPermissions`
    /// at runtime. A process without it rejects the control request, so the engine offers a restart instead.
    bypass_capable: bool,
    /// Selected permissions are independent of the policy accepted by the active Codex turn.
    codex_permission_state: Mutex<CodexPermissionState>,
    /// `default` or `plan` for Codex. Kept separate from `mode`, which controls approvals and sandboxing.
    collaboration_mode: Mutex<Option<String>>,
    /// Installed app-server's authoritative collaboration preset catalogue.
    collaboration_modes: Mutex<Vec<codex_protocol::CollaborationModePreset>>,
    /// Native Codex turn id. Claude's control protocol does not require one.
    current_turn: Mutex<Option<String>>,
    /// Codex cannot accept turns until initialize and thread start/resume have both answered.
    ready: AtomicBool,
    codex_initialized: AtomicBool,
    /// Text accumulated per streaming block, keyed by row id.
    buffers: Mutex<HashMap<String, String>>,
    /// Id of the message currently being written. Fragments do not carry it, and without it the rows they
    /// build would be addressed differently from the complete message — leaving the answer on screen twice.
    current_message: Mutex<Option<String>>,
    /// How many content blocks each message has delivered in complete frames so far.
    ///
    /// The agent does not send a finished message as one frame. It sends one frame per block, as each
    /// block completes — first `[thinking]`, then `[text]` — every frame carrying the same message id and
    /// a `content` array that starts at zero. Numbering each frame's blocks from zero would give the text
    /// the thinking's row id and overwrite it; the true index is how many blocks came before.
    frame_blocks: Mutex<HashMap<String, usize>>,
    /// Ids of our own outstanding control requests, so their answers can be routed.
    pending: Mutex<HashMap<String, &'static str>>,
    /// Blocking command calls waiting for one control/JSON-RPC response from the stdout reader.
    waiters: Mutex<HashMap<String, mpsc::Sender<Result<Value, String>>>>,
    /// View row id to the provider-native user message/turn it represents.
    user_targets: Mutex<HashMap<String, super::history::RewindTarget>>,
    /// UUID to client row id until Claude acknowledges that exact submitted message.
    claude_user_ids:Mutex<HashMap<String,String>>,
    /// Codex user rows sent before `turn/started` reveals their native turn id.
    pending_user_rows: Mutex<Vec<String>>,
    /// The turn in progress and whatever is waiting behind it.
    turn: Mutex<TurnQueue>,
    stderr: Mutex<String>,
    alive: AtomicBool,
    /// A view let go of this conversation while a turn was running: stop as soon as it is idle.
    shell_running: AtomicBool,
    release_when_idle: Arc<AtomicBool>,
    /// This process was stopped on purpose. The exit that follows is then reported as asked-for, so no
    /// client draws it as the agent failing.
    released: AtomicBool,
    next_request: AtomicU64,
    /// The agent process, so the Info panel can report the same facts it reports for a terminal session.
    pid: u32,
    /// When it started, in milliseconds since the epoch.
    started_at: u64,
    /// How many times this conversation has been compacted, which is what addresses the marker rows.
    ///
    /// The row is drawn twice — once while the summary is being written, once when it is in place — and
    /// both have to land on the same row, so the count only moves when a compaction finishes.
    compactions: AtomicU64,
    /// Whether a background `try_wait` reaper has already been spawned for a child stuck in kernel exit.
    reaper_spawned: AtomicBool,
    #[cfg(test)]
    simulate_unreapable: AtomicBool,
    #[cfg(test)]
    reap_timeout_override: Mutex<Option<Duration>>,
}

/// Whether a turn is running, and the messages typed while it was.
///
/// Both live under one lock on purpose. Deciding what to do with a new message means reading the first and
/// writing the second, and if the turn could end in between, a message meant for the queue would sit there
/// with nothing left to wake it.
#[derive(Default)]
struct TurnQueue {
    suggestion: prompt_suggestions::Suggestion,
    revision: u64,
    /// Tasks announced through Claude's lifecycle stream, including foreground tasks moved to the background.
    active_tasks: HashSet<String>,
    /// The most recent background-task inventory, also covering tasks without a task_started frame.
    background_tasks: HashSet<String>,
    /// Tasks started with `is_backgrounded: false` and not moved to the background since. Such a task
    /// cannot outlive the turn that ran it, so the turn's end drops it from `active_tasks` even when its
    /// final frame never came.
    foreground_tasks: HashSet<String>,
    /// Tasks the inventory dropped whose `task_notification` has not arrived yet, with the instant the
    /// release stops waiting for it (see `TASK_SETTLE_GRACE`).
    settling: HashMap<String, std::time::Instant>,
    /// True from the moment a user turn is written until its `result` line arrives.
    running: bool,
    /// Messages waiting for that turn to end, in the order they will be sent.
    waiting: Vec<QueuedMessage>,
    /// Pause automatic queue draining while native steering acceptance is pending.
    steering: bool,
    /// Whether the running turn was stopped on purpose. The agent reports an interrupted turn as a failed
    /// one, and a failure the user asked for must not be drawn as an error.
    interrupted: bool,
    /// Claude turns stopped locally whose `result` has not arrived yet.
    ///
    /// Stopping a Claude turn ends it here at once instead of waiting for the agent to confirm, so a reader
    /// that falls behind cannot hold the session on working. Each stopped turn still reports exactly one
    /// `result` — the aborted turn's, or the one already in the pipe when the agent had finished — and
    /// that line belongs to the stopped turn, not to whatever started since. Frames before it belong to
    /// the stopped turn too, so none of them may adopt a new turn.
    stale_results: u32,
    /// Start of the running logical turn. Steering adds another user row but does not reset this clock.
    started_at: Option<u64>,
    /// When Claude began a request of its own while no turn was running, typically to answer a finished
    /// background task. Keeps the session on working until that turn's first response adopts it.
    waking: Option<std::time::Instant>,
}

impl ChatProcess {
    /// Version 2 when earlier rows arrive as history pages in front of the live timeline.
    fn protocol_version(&self) -> u8 {if self.history_paged.load(Ordering::Relaxed) {2} else {1}}

    /// Rows before this process remain to be paged in front of its live timeline.
    fn paged_history_exists(&self) -> bool {
        self.history_paged.load(Ordering::Relaxed) && self.history_cut.as_ref().is_some_and(|cut|cut.has_history())
    }

    fn permission_modes(&self) -> (String, Option<PendingPermissionMode>) {
        let selected = self.mode.lock().unwrap();
        if self.kind != SessionKind::Codex {
            return (selected.clone(), None);
        }
        let pending = self.codex_permission_state
            .lock()
            .unwrap()
            .applied
            .as_ref()
            .filter(|current| *current != &*selected)
            .map(|current| PendingPermissionMode { current: current.clone(), next: selected.clone() });
        (selected.clone(), pending)
    }

    /// Record the policy before writing so even an immediate acknowledgement uses the sent value.
    fn write_codex_mode_request(&self, id: &str, mode: &str, request: &Value) -> Result<(), String> {
        self.codex_permission_state.lock().unwrap().requests.insert(id.to_string(), mode.to_string());
        let result = self.write(request);
        if result.is_err() {
            self.codex_permission_state.lock().unwrap().requests.remove(id);
        }
        result
    }

    fn write(&self, value: &Value) -> Result<(), String> {
        self.write_source(|writer|serde_json::to_writer(writer,value).map_err(std::io::Error::other))
    }

    fn write_source(&self,write:impl FnOnce(&mut dyn std::io::Write)->std::io::Result<()>) -> Result<(),String> {
        let mut guard = self.stdin.lock().unwrap();
        let stdin = guard.as_mut().ok_or("The agent is not accepting input")?;
        let mut writer=std::io::BufWriter::with_capacity(32*1024,stdin);
        write(&mut writer).and_then(|_|writer.write_all(b"\n")).and_then(|_|writer.flush())
            .map_err(|e|format!("Failed to send to the agent: {e}"))
    }

    fn write_codex_input(&self,request:&Value,text:&str,images:&[ChatImage],mode:Option<&str>) -> Result<(),String> {
        let id=request["id"].as_str().ok_or("Codex request identity is missing")?;
        if let Some(mode)=mode {self.codex_permission_state.lock().unwrap().requests.insert(id.into(),mode.into());}
        let result=self.write_source(|writer|outgoing_wire::codex(writer,request,text,images));
        if result.is_err() && mode.is_some() {self.codex_permission_state.lock().unwrap().requests.remove(id);}result
    }

    fn request_id(&self, kind: &'static str) -> String {
        let n = self.next_request.fetch_add(1, Ordering::Relaxed);
        let id = format!("vlx-{kind}-{n}");
        self.pending.lock().unwrap().insert(id.clone(), kind);
        id
    }

    fn request_and_wait(
        &self,
        kind: &'static str,
        make_request: impl FnOnce(&str) -> Value,
    ) -> Result<Value, String> {
        self.request_and_write(kind,|id|self.write(&make_request(id)))
    }

    fn request_and_write(&self,kind:&'static str,write:impl FnOnce(&str)->Result<(),String>) -> Result<Value,String> {
        let id = self.request_id(kind);
        let (tx, rx) = mpsc::channel();
        self.waiters.lock().unwrap().insert(id.clone(), tx);
        if let Err(error) = write(&id) {
            self.waiters.lock().unwrap().remove(&id);
            self.pending.lock().unwrap().remove(&id);
            return Err(error);
        }
        match rx.recv_timeout(Duration::from_secs(30)) {
            Ok(answer) => answer,
            Err(error) => {
                self.waiters.lock().unwrap().remove(&id);
                self.pending.lock().unwrap().remove(&id);
                Err(match error {
                    mpsc::RecvTimeoutError::Timeout => {
                        format!("The agent did not answer the {} request", kind.replace('_', " "))
                    }
                    mpsc::RecvTimeoutError::Disconnected => {
                        format!("The agent exited before answering the {} request", kind.replace('_', " "))
                    }
                })
            }
        }
    }
}

fn initial_mode(kind: SessionKind, stored: Option<&str>) -> String {
    match kind {
        SessionKind::Codex => match stored.map(str::trim) {
            Some("read-only") => "read-only",
            Some("full-access") | Some("skip") => "full-access",
            _ => "auto",
        },
        SessionKind::Opencode | SessionKind::Deepseek => opencode::initial_mode(stored),
        SessionKind::Omp => crate::agent::permission_catalog::normalize(SessionKind::Omp, stored)
            .unwrap_or("default"),
        SessionKind::Pi => "default",
        SessionKind::Zcode => crate::agent::permission_catalog::normalize(SessionKind::Zcode, stored)
            .unwrap_or("default"),
        SessionKind::Antigravity => crate::agent::permission_catalog::normalize(SessionKind::Antigravity, stored)
            .unwrap_or("default"),
        _ => protocol::cli_permission_mode(stored).unwrap_or("default"),
    }
    .to_string()
}

/// Maximum consecutive automatic process restarts allowed for HTTP 401 recovery within one turn.
const MAX_ANTIGRAVITY_401_RESTARTS: usize = 2;

/// In-memory runtime overrides configured by an authorized plugin for a specific chat session.
#[derive(Clone, Debug, Default)]
pub struct PluginRuntimeOverrides {
    pub system_preamble: Option<String>,
    pub extra_mcp_servers: Vec<Value>,
    pub read_only_mode: Option<String>,
    pub preamble_sent: bool,
}

/// Per-session start and engine-transition slot so a stalled launch or reaper in one session cannot
/// block unrelated conversations.
#[derive(Default)]
struct SessionStartSlot {
    busy: Mutex<bool>,
    cv: Condvar,
}

/// RAII guard serializing starts and engine switches for a single session while coordinating with
/// application-wide shutdown.
pub struct SessionEngineGuard<'a> {
    _gate: std::sync::RwLockReadGuard<'a, ()>,
    slot: Arc<SessionStartSlot>,
}

impl Drop for SessionEngineGuard<'_> {
    fn drop(&mut self) {
        *self.slot.busy.lock().unwrap() = false;
        self.slot.cv.notify_one();
    }
}

/// All chat-engine sessions, keyed by VelaTerm session id.
#[derive(Default)]
pub struct ChatManager {
    codex_metadata: Mutex<codex_read_state::MetadataQueue>,
    sessions: Mutex<HashMap<String, Arc<ChatProcess>>>,
    permission_restarts: Mutex<HashSet<String>>,
    auth_change: Mutex<()>,
    starts: RwLock<()>,
    session_starts: Mutex<HashMap<String, Arc<SessionStartSlot>>>,
    closing: AtomicBool,
    /// The shell command running for each session, at most one per conversation.
    shell_runs: Mutex<HashMap<String, Arc<super::shell::ShellRun>>>,
    /// Consecutive automatic Antigravity 401 restarts spent on the active turn.
    antigravity_401_attempts: Mutex<HashMap<String, usize>>,
    /// Sessions that have already used their one automatic Antigravity stall restart on the active turn.
    antigravity_stall_attempts: Mutex<HashSet<String>>,
    /// Cancellation flags for in-flight Antigravity 401 or stall process-restart recoveries.
    antigravity_401_cancels: Mutex<HashMap<String, Arc<AtomicBool>>>,
    /// Per-session runtime preamble / extra MCP / read-only overrides configured by plugins.
    plugin_overrides: Mutex<HashMap<String, PluginRuntimeOverrides>>,
    /// Maps `(worker_session_id, request_id) -> planner_session_id` for active delegated permissions.
    delegated_owners: Mutex<HashMap<(String, String), String>>,
}

#[derive(Debug)]
pub enum SubmissionFailure {
    Rejected(String),
    Uncertain(String),
}

impl SubmissionFailure {
    pub fn into_string(self) -> String {
        match self { Self::Rejected(error) | Self::Uncertain(error) => error }
    }
}

impl ChatManager {
    /// Acknowledge only the native revision the client actually displayed.
    pub fn mark_codex_read(&self, app: &AppCtx, session_id: &str, receipt: &crate::session_state::CodexReadReceipt) {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned();
        let bin = if let Some(proc) = proc {
            if proc.kind != SessionKind::Codex { return; }
            if proc.alive.load(Ordering::Relaxed) {
                return codex_read_state::mark_read(app, session_id, &proc, receipt);
            }
            proc.bin.clone()
        } else {
            let session = {
                let conn = app.db().conn.lock().unwrap();
                crate::db::repo::get_session(&conn, session_id).ok().flatten()
            };
            let Some(session) = session.filter(|session| session.kind == SessionKind::Codex
                && session.agent_session_id.as_deref() == Some(&receipt.thread_id)) else { return };
            crate::agent::executable::for_session(app, &session)
        };
        codex_read_state::schedule(app, session_id, &receipt.thread_id, &bin, Some(receipt));
    }

    pub fn refresh_codex_read(&self, app: &AppCtx, session: &str, thread: &str, bin: &str) {
        let proc = self.sessions.lock().unwrap().get(session).cloned();
        if let Some(proc) = proc {
            if proc.alive.load(Ordering::Relaxed) {
                if proc.ready.load(Ordering::Relaxed)
                    && proc.agent_session_id.lock().unwrap().as_deref() == Some(thread)
                {
                    codex_read_state::refresh_live(app, &proc, session, thread);
                }
                return;
            }
        }
        codex_read_state::schedule(app, session, thread, bin, None);
    }

    pub fn rename_codex_thread(&self, app: &AppCtx, session_id: &str, name: &str) {
        codex_read_state::rename_thread(app, session_id, name);
    }

    pub fn codex_thread_ready(&self, app: &AppCtx, session_id: &str, thread: &str) {
        codex_read_state::thread_ready(app, session_id, thread);
    }
    /// Application exit stops every agent this backend owns and releases its conversation lease.
    pub fn shutdown(&self, app: &AppCtx) {
        self.closing.store(true,Ordering::Relaxed);
        let _start=self.starts.write().unwrap();
        let runs: Vec<_> = self.shell_runs.lock().unwrap().drain().map(|(_,run)|run).collect();
        for run in runs { run.abandon(); }
        let processes: Vec<_> = self.sessions.lock().unwrap().iter().map(|(s,p)|(s.clone(),p.clone())).collect();
        for (session,proc) in processes {
            let _action = proc.action.lock().unwrap();
            let _callbacks = proc.callbacks.write().unwrap();
            proc.released.store(true,Ordering::Relaxed);
            proc.alive.store(false,Ordering::Relaxed);
            *proc.stdin.lock().unwrap() = None;
            let _ = reap_terminated_process(&session, &proc);
            if let Some(owner) = proc.owner.lock().unwrap().take() { owner.retire(app,&session); }
        }
    }

    /// Closing the main window stops every agent the way an exit does, but the backend lives on for the
    /// remote windows, so the next main window must be able to start conversations again from scratch.
    pub fn stop_all(&self, app: &AppCtx) {
        self.shutdown(app);
        let _start = self.starts.write().unwrap();
        self.sessions.lock().unwrap().clear();
        self.session_starts.lock().unwrap().clear();
        self.permission_restarts.lock().unwrap().clear();
        self.delegated_owners.lock().unwrap().clear();
        codex_read_state::clear_pending(self);
        self.closing.store(false, Ordering::Relaxed);
    }

    pub fn new() -> Self {
        Self::default()
    }

    /// Return all pending runtime tool permissions delegated from active v2 child workers to `planner_id`.
    pub fn delegated_permissions_for_planner(&self, app: &AppCtx, planner_id: &str) -> Vec<Value> {
        let workers = crate::agent::plan_execute::active_v2_workers_for_planner(app, planner_id);
        if workers.is_empty() {
            return Vec::new();
        }
        let sessions = self.sessions.lock().unwrap();
        let mut out = Vec::new();
        for worker in workers {
            let Some(proc) = sessions.get(&worker.session_id).cloned() else { continue };
            let perms: Vec<Value> = proc.permissions.lock().unwrap().values().cloned().collect();
            for request in perms {
                if request.get("tool_name").and_then(Value::as_str) == Some("AskUserQuestion") {
                    continue;
                }
                out.push(delegated_permission_item(&worker, &request));
            }
        }
        out
    }

    /// Reconcile delegated v2 worker permissions across all live processes, emitting planner-side
    /// delegation/resolution events and updating planner `session_state` Asking/Pending indicators.
    pub fn sync_all_delegated_permissions(&self, app: &AppCtx) {
        let live_with_perms: Vec<(String, Vec<(String, Value)>)> = {
            let sessions = self.sessions.lock().unwrap();
            sessions
                .iter()
                .filter_map(|(sid, proc)| {
                    let guard = proc.permissions.lock().unwrap();
                    if guard.is_empty() {
                        return None;
                    }
                    let items: Vec<(String, Value)> = guard
                        .iter()
                        .filter(|(_, req)| {
                            req.get("tool_name").and_then(Value::as_str) != Some("AskUserQuestion")
                        })
                        .map(|(id, req)| (id.clone(), req.clone()))
                        .collect();
                    (!items.is_empty()).then(|| (sid.clone(), items))
                })
                .collect()
        };

        if live_with_perms.is_empty() && self.delegated_owners.lock().unwrap().is_empty() {
            crate::session_state::sync_delegated_permissions(app, HashMap::new());
            return;
        }

        let mut active_keys: HashSet<(String, String)> = HashSet::new();
        let mut counts: HashMap<String, (usize, Option<String>)> = HashMap::new();
        let mut to_emit_delegated: Vec<(String, Value)> = Vec::new();
        let mut to_emit_resolved: Vec<(String, String, String)> = Vec::new();

        for (worker_id, requests) in live_with_perms {
            if let Some(meta) = crate::agent::plan_execute::active_v2_worker_planner(app, &worker_id) {
                let entry = counts
                    .entry(meta.planner_id.clone())
                    .or_insert_with(|| (0, self.planner_kind_str(app, &meta.planner_id)));
                entry.0 += requests.len();
                let mut owners = self.delegated_owners.lock().unwrap();
                for (req_id, req) in requests {
                    let key = (worker_id.clone(), req_id.clone());
                    active_keys.insert(key.clone());
                    let prev = owners.insert(key, meta.planner_id.clone());
                    if let Some(old_planner) = prev.as_deref() {
                        if old_planner != meta.planner_id {
                            to_emit_resolved.push((
                                old_planner.to_string(),
                                worker_id.clone(),
                                req_id.clone(),
                            ));
                        }
                    }
                    if prev.as_deref() != Some(meta.planner_id.as_str()) {
                        to_emit_delegated.push((
                            meta.planner_id.clone(),
                            delegated_permission_item(&meta, &req),
                        ));
                    }
                }
            }
        }

        {
            let mut owners = self.delegated_owners.lock().unwrap();
            let stale: Vec<((String, String), String)> = owners
                .iter()
                .filter(|(k, _)| !active_keys.contains(*k))
                .map(|(k, p)| (k.clone(), p.clone()))
                .collect();
            for ((worker_id, req_id), old_planner) in stale {
                owners.remove(&(worker_id.clone(), req_id.clone()));
                to_emit_resolved.push((old_planner, worker_id, req_id));
            }
        }

        for (planner_id, worker_id, req_id) in to_emit_resolved {
            emit(
                app,
                &planner_id,
                json!({
                    "type": "delegatedPermissionResolved",
                    "sessionId": worker_id,
                    "id": req_id,
                }),
            );
        }
        for (planner_id, delegated) in to_emit_delegated {
            emit(
                app,
                &planner_id,
                json!({
                    "type": "delegatedPermission",
                    "delegated": delegated,
                }),
            );
        }
        crate::session_state::sync_delegated_permissions(app, counts);
    }

    fn planner_kind_str(&self, app: &AppCtx, planner_id: &str) -> Option<String> {
        if let Some(proc) = self.sessions.lock().unwrap().get(planner_id) {
            return Some(proc.kind.as_str().to_string());
        }
        let conn = app.db().conn.lock().ok()?;
        crate::db::repo::get_session_kind(&conn, planner_id)
            .ok()
            .flatten()
            .map(|k| k.as_str().to_string())
    }

    /// Whether a live process is behind this conversation right now.
    ///
    /// Settings changed while there is none are stored for the next launch instead of being sent, so a
    /// mode picked before the first message, or after the agent stopped, is not an error.
    pub fn is_alive(&self, session_id: &str) -> bool {
        self.sessions
            .lock()
            .unwrap()
            .get(session_id)
            .is_some_and(|proc| proc.alive.load(Ordering::Relaxed))
    }

    /// Number of chat sessions currently backed by a live protocol process.
    pub fn active_count(&self) -> usize {
        self.sessions
            .lock()
            .unwrap()
            .values()
            .filter(|proc| proc.alive.load(Ordering::Relaxed))
            .count()
    }

    /// Whether any process is running behind this conversation right now, including an unattached
    /// previous agent or orphaned process group that still holds conversation ownership.
    pub fn has_process(&self, app: &AppCtx, session_id: &str) -> bool {
        let in_memory = self.sessions.lock().unwrap().get(session_id).cloned();
        if let Some(proc) = in_memory {
            if proc.alive.load(Ordering::Relaxed)
                || proc.owner.lock().unwrap().as_ref().is_some_and(|o| o.has_live_child())
            {
                return true;
            }
        }
        super::ownership::has_live_previous_process(app, session_id)
    }

    pub fn turn_in_progress(&self, session_id: &str) -> bool {
        self.sessions.lock().unwrap().get(session_id).cloned()
            .is_some_and(|proc| proc.turn.lock().unwrap().running)
    }

    /// Configure per-session runtime preamble, private MCP servers, and read-only mode for a plugin-managed session.
    pub fn configure_plugin_runtime(
        &self,
        session_id: &str,
        system_preamble: Option<String>,
        extra_mcp_servers: Vec<Value>,
        read_only_mode: Option<String>,
    ) {
        let mut map = self.plugin_overrides.lock().unwrap();
        let entry = map.entry(session_id.to_string()).or_default();
        if let Some(p) = system_preamble {
            if entry.system_preamble.as_deref() != Some(p.as_str()) {
                entry.system_preamble = Some(p);
                entry.preamble_sent = false;
            }
        }
        entry.extra_mcp_servers = extra_mcp_servers;
        if read_only_mode.is_some() {
            entry.read_only_mode = read_only_mode;
        }
    }

    /// Update the read-only mode flag for a plugin-managed session.
    pub fn set_plugin_read_only_mode(&self, session_id: &str, mode: Option<String>) {
        let mut map = self.plugin_overrides.lock().unwrap();
        let entry = map.entry(session_id.to_string()).or_default();
        entry.read_only_mode = mode;
    }

    /// Clear any in-memory plugin runtime overrides for a finished or stopped session.
    pub fn clear_plugin_runtime(&self, session_id: &str) {
        self.plugin_overrides.lock().unwrap().remove(session_id);
    }

    /// Whether `session_id` is running under the strict read-only security audit policy.
    pub fn is_audit_read_only(&self, session_id: &str) -> bool {
        self.plugin_overrides
            .lock()
            .unwrap()
            .get(session_id)
            .and_then(|o| o.read_only_mode.as_deref())
            == Some("audit_read_only")
    }

    /// Auto-decision gate for hidden `audit_read_only` sessions:
    /// allows read-only code inspection, read-only `git` commands, and injected plugin MCP tools;
    /// denies file mutations, arbitrary shell commands, web access, and interactive questions.
    pub fn audit_read_only_allows_tool(
        &self,
        session_id: &str,
        tool_name: Option<&str>,
        input: &Value,
    ) -> bool {
        let allowed_servers: Vec<String> = self
            .plugin_extra_mcp_servers(session_id)
            .into_iter()
            .filter_map(|s| {
                s.get("name")
                    .and_then(Value::as_str)
                    .map(|n| n.trim().to_ascii_lowercase())
                    .filter(|n| !n.is_empty())
            })
            .collect();
        audit_read_only_tool_allowed(tool_name, input, &allowed_servers)
    }

    /// Return the private MCP servers configured by a plugin for this session (e.g. for ACP `session/new`).
    pub fn plugin_extra_mcp_servers(&self, session_id: &str) -> Vec<Value> {
        self.plugin_overrides
            .lock()
            .unwrap()
            .get(session_id)
            .map(|o| o.extra_mcp_servers.clone())
            .unwrap_or_default()
    }

    /// Return and mark sent any inline preamble for providers that do not take a CLI system-prompt flag
    /// (Antigravity ACP, Copilot, Cursor, Kimi, Grok, Pi, OMP, OpenCode, ZCode).
    pub fn take_inline_preamble_if_needed(&self, session_id: &str) -> Option<String> {
        let mut map = self.plugin_overrides.lock().unwrap();
        let entry = map.get_mut(session_id)?;
        if entry.preamble_sent {
            return None;
        }
        entry.preamble_sent = true;
        entry.system_preamble.clone().filter(|s| !s.trim().is_empty())
    }

    /// Read the most recent top-level assistant text reply from a live chat session timeline.
    pub fn read_last_assistant_reply(&self, session_id: &str) -> Option<String> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        let timeline = proc.timeline.lock().unwrap();
        timeline.rows.iter().rev().find_map(|row| match row {
            ChatRow::Assistant { text, .. } if !text.trim().is_empty() => Some(text.clone()),
            _ => None,
        })
    }

    /// End idle DeepSeek servers so the endpoint or key just saved reaches the next message.
    ///
    /// OpenCode reads its configuration when the server starts, so a running server keeps the old
    /// credentials. A turn already in flight keeps them until it finishes; the next launch uses the
    /// saved values.
    pub fn refresh_deepseek(&self, app: &AppCtx) {
        let running: Vec<(String, Arc<ChatProcess>)> = self
            .sessions
            .lock()
            .unwrap()
            .iter()
            .filter(|(_, proc)| {
                proc.kind == SessionKind::Deepseek && proc.alive.load(Ordering::Relaxed)
            })
            .map(|(id, proc)| (id.clone(), proc.clone()))
            .collect();
        for (session_id, proc) in running {
            // A turn in flight is not interrupted by a settings change.
            if proc.turn.lock().unwrap().running {
                continue;
            }
            if let Err(error) = self.stop(app, &session_id) {
                crate::diagnostic_warn!(
                    "chat: DeepSeek conversation {session_id} kept running after its settings changed: {error}"
                );
            }
        }
    }

    // ── Shell mode ──

    /// Run a `!` command for this conversation: in the agent's directory and environment, its output on
    /// a row of its own, and the result handed to the agent when it ends.
    ///
    /// One command at a time per session; a second one is refused with `chat_shell_running`. The agent
    /// process must be alive: the row lives on its timeline, which is the only thing the views follow.
    pub fn run_shell_checked(&self, app: &AppCtx, session_id: &str, command: &str, message_id: &str) -> Result<(), SubmissionFailure> {
        self.run_shell(app, session_id, command, message_id).map_err(|error| {
            if error.starts_with("chat_shell_start_uncertain") { SubmissionFailure::Uncertain(error) }
            else { SubmissionFailure::Rejected(error) }
        })
    }

    pub fn run_shell(&self, app: &AppCtx, session_id: &str, command: &str, message_id: &str) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let _action = proc.action.lock().unwrap();
        if self.closing.load(Ordering::Relaxed) { return Err("The application is shutting down.".into()); }
        if !proc.alive.load(Ordering::Relaxed) || !self.owns_process(session_id, &proc) {
            return Err("This session has no running agent".into());
        }
        let session = {
            let conn = app.db().conn.lock().unwrap();
            crate::db::repo::get_session(&conn, session_id)?.ok_or("Session not found")?
        };
        let mut runs = self.shell_runs.lock().unwrap();
        if let Some(run) = runs.get(session_id) {
            return if run.id == message_id && run.command == command { Ok(()) } else { Err("chat_shell_running".into()) };
        }
        let update_app = app.clone();
        let update_session = session_id.to_string();
        let update_proc = proc.clone();
        let finish_app = app.clone();
        let finish_session = session_id.to_string();
        let finish_proc = proc.clone();
        {
            // Idle release uses the same lock, so it cannot retire the provider between this check
            // and publishing that a shell command still needs it.
            let _turn = proc.turn.lock().unwrap();
            if !proc.alive.load(Ordering::Relaxed) { return Err("This session has no running agent".into()); }
            proc.shell_running.store(true, Ordering::Relaxed);
        }
        let result = super::shell::spawn_run(
            app, session_id, session.kind, session.shell.as_deref(), proc.cwd.as_deref(), message_id, command,
            move |run| update_app.chat().upsert_shell_row(&update_session, &update_proc, run.running_row()),
            move |run, ctx| finish_app.chat().finish_shell_run(&finish_app, &finish_session, &finish_proc, run, ctx),
        );
        let run = match result {
            Ok(run) => run,
            Err(error) => { proc.shell_running.store(false, Ordering::Relaxed); return Err(error); }
        };
        proc.timeline.lock().unwrap().upsert(run.running_row());
        runs.insert(session_id.to_string(), run);
        Ok(())
    }

    /// Stop the command `message_id` names, taking its whole process group with it.
    pub fn cancel_shell(&self, session_id: &str, message_id: &str) -> Result<(), String> {
        let run = self.shell_runs.lock().unwrap().get(session_id).cloned()
            .filter(|run| run.id == message_id)
            .ok_or("chat_shell_not_found")?;
        run.cancel();
        Ok(())
    }

    fn owns_process(&self, session_id: &str, expected: &Arc<ChatProcess>) -> bool {
        self.sessions.lock().unwrap().get(session_id).is_some_and(|proc| Arc::ptr_eq(proc, expected))
    }

    fn upsert_shell_row(&self, session_id: &str, expected: &Arc<ChatProcess>, row: ChatRow) {
        let sessions = self.sessions.lock().unwrap();
        if sessions.get(session_id).is_some_and(|proc| Arc::ptr_eq(proc, expected)) {
            expected.timeline.lock().unwrap().upsert(row);
        }
    }

    /// Completion belongs only to the process that accepted the command. Never restart or publish into
    /// a replacement process: doing so can attach old output to another provider's conversation.
    fn finish_shell_run(&self, app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, run: &super::shell::ShellRun, ctx: super::shell::ShellContext) {
        let current_run = self.shell_runs.lock().unwrap().get(session_id)
            .is_some_and(|current| std::ptr::eq(current.as_ref(), run));
        if !current_run { return; }
        if run.abandoned() || !self.owns_process(session_id, proc) {
            self.retire_shell_run(session_id, proc, run);
            return;
        }
        self.upsert_shell_row(session_id, proc, super::shell::row(run.id.clone(), Some(run.started_at), &ctx, ctx.status()));
        let result = self.send_on_process(app, session_id, proc, &super::shell::build_context(&ctx), Vec::new(), "queue", Some(&run.id), &mut false);
        self.retire_shell_run(session_id, proc, run);
        if let Err(error) = result {
            if self.owns_process(session_id, proc) {
                crate::diagnostic_warn!("chat: shell result for {session_id} not delivered: {error}");
                emit(app, session_id, json!({"type":"error","message":error}));
            }
        }
        release_if_idle(app, session_id, proc);
    }

    /// Keep the slot until its context has been handed off. A late callback must never clear the
    /// running marker of a newer command, including one using the same provider process.
    fn retire_shell_run(&self, session_id: &str, proc: &Arc<ChatProcess>, run: &super::shell::ShellRun) {
        let mut runs = self.shell_runs.lock().unwrap();
        if runs.get(session_id).is_some_and(|current| std::ptr::eq(current.as_ref(), run)) {
            runs.remove(session_id);
            proc.shell_running.store(false, Ordering::Relaxed);
        }
    }

    /// Read notification prose without cloning the timeline or starting/changing an agent process.
    pub fn notification_excerpt(&self, session_id: &str, asking: bool, at: i64) -> Option<String> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if asking {
            let permissions = proc.permissions.lock().unwrap();
            for request in permissions.values() {
                let text = request.get("description").and_then(Value::as_str)
                    .or_else(|| request.get("message").and_then(Value::as_str))
                    .or_else(|| request.pointer("/input/questions/0/question").and_then(Value::as_str));
                if let Some(text) = text {
                    let text = crate::mobile_push::preview::plain(text, 240);
                    if !text.is_empty() { return Some(text); }
                }
            }
        }
        let timeline = proc.timeline.lock().unwrap();
        Some(crate::mobile_push::preview::latest_reply(timeline.rows.iter().rev().map(|row| match row {
            ChatRow::User { text, at, .. } => ("user", text.as_str(), *at),
            ChatRow::Assistant { text, at, .. } => ("assistant", text.as_str(), *at),
            _ => ("", "", None),
        }), at))
    }

    fn get(&self, session_id: &str) -> Result<Arc<ChatProcess>, String> {
        self.check_permission_restart(session_id)?;
        self.sessions
            .lock()
            .unwrap()
            .get(session_id)
            .cloned()
            .ok_or_else(|| "This session has no running agent".to_string())
    }

    /// Start an agent for this session, or do nothing if one is already running.
    ///
    /// `resume` continues an existing conversation — including one recorded by the same session running as a
    /// TUI, since both engines write the same file.
    #[allow(clippy::too_many_arguments)]
    pub fn start(
        &self,
        app: &AppCtx,
        session_id: &str,
        kind: SessionKind,
        cwd: Option<&str>,
        bin: &str,
        resume: Option<&str>,
        model: Option<&str>,
        effort: Option<&str>,
        permission_mode: Option<&str>,
        collaboration_mode: Option<&str>,
        // The session's own launch arguments, as typed in its settings. Appended last, so a flag written
        // there overrides the one this engine would otherwise pass.
        extra_args: &[String],
        // Claude only: switch fast mode on once the handshake completes.
        fast_mode: bool,
    ) -> Result<(), String> {
        let mut diagnostic=crate::diagnostics::Span::new("agent_start",json!({"sessionId":session_id}));
        self.check_permission_restart(session_id)?;
        let result=self.start_inner(app, session_id, kind, cwd, bin, resume, model, effort,
            permission_mode, collaboration_mode, extra_args, fast_mode);
        diagnostic.finish(&result);
        result
    }

    #[allow(clippy::too_many_arguments)]
    fn start_inner(
        &self,
        app: &AppCtx,
        session_id: &str,
        kind: SessionKind,
        cwd: Option<&str>,
        bin: &str,
        resume: Option<&str>,
        model: Option<&str>,
        effort: Option<&str>,
        permission_mode: Option<&str>,
        collaboration_mode: Option<&str>,
        extra_args: &[String],
        fast_mode: bool,
    ) -> Result<(), String> {
        let _start = self.engine_guard(session_id);
        self.start_inner_locked(app, session_id, kind, cwd, bin, resume, model, effort,
            permission_mode, collaboration_mode, extra_args, fast_mode)
    }

    #[allow(clippy::too_many_arguments)]
    fn start_inner_locked(
        &self,
        app: &AppCtx,
        session_id: &str,
        kind: SessionKind,
        cwd: Option<&str>,
        bin: &str,
        resume: Option<&str>,
        model: Option<&str>,
        effort: Option<&str>,
        permission_mode: Option<&str>,
        collaboration_mode: Option<&str>,
        // The session's own launch arguments, as typed in its settings. Appended last, so a flag written
        // there overrides the one this engine would otherwise pass.
        extra_args: &[String],
        // Claude only: switch fast mode on once the handshake completes.
        fast_mode: bool,
    ) -> Result<(), String> {
        let antigravity_auth_settings = (kind == SessionKind::Antigravity)
            .then(|| auth::antigravity::settings_args(extra_args));
        if self.closing.load(Ordering::Relaxed) { return Err("The application is shutting down.".into()); }
        {
            let session=crate::db::repo::get_session(&app.db().conn.lock().unwrap(),session_id)?
                .ok_or("Session not found")?;
            if session.engine!="chat" || session.archived_at.is_some() {
                return Err("Restore this conversation in the chat view before starting its agent.".into());
            }
            if session.kind!=kind || session.agent_session_id.as_deref()!=resume {
                return Err("The conversation identity changed during startup. Refresh it before continuing.".into());
            }
        }
        {
            let running = self.sessions.lock().unwrap();
            if running.get(session_id).is_some_and(|p| p.alive.load(Ordering::Relaxed)) {
                return Ok(());
            }
        }

        let previous = self.sessions.lock().unwrap().get(session_id).cloned();
        let old_callbacks = previous.as_ref().map(|p|p.callbacks.write().unwrap());
        if let Some(previous) = &previous {
            let reaped = reap_terminated_process(session_id, previous).map_err(|e|e.to_string())?;
            let drained = previous.owner.lock().unwrap().take().is_none_or(|owner| owner.retire(app,session_id));
            if reaped.is_none() {
                let mut sessions = self.sessions.lock().unwrap();
                if sessions.get(session_id).is_some_and(|cur| Arc::ptr_eq(cur, previous)) {
                    sessions.remove(session_id);
                }
                drop(sessions);
                let mut turn = previous.turn.lock().unwrap();
                turn.running = false;
                turn.started_at = None;
                drop(turn);
                crate::session_state::set_stopped(app, session_id);
                crate::session_state::set_alive(app, session_id, true);
                drop(old_callbacks);
                return Err("The previous agent process did not exit after termination. Wait for it to finish exiting before continuing this conversation.".into());
            }
            if !drained {
                crate::session_state::restore_lingering_chat(app, session_id, kind.as_str());
            }
        }

        // Native 1M models such as Opus 5 have no second selectable `[1m]` entry in Paseo, so old saved
        // spellings must follow the same canonical path.
        let model = if kind == SessionKind::Claude {
            model.map(crate::agent::claude_models::normalize_id)
        } else {
            model
        };
        // DeepSeek only ever calls its own provider, and older conversations carry the Harness route pair.
        let deepseek_model = (kind == SessionKind::Deepseek)
            .then(|| deepseek_models::normalize_model(model));
        let model = deepseek_model.as_deref().or(model);
        let deepseek_effort = (kind == SessionKind::Deepseek)
            .then(|| deepseek_models::normalize_effort(effort))
            .flatten();
        let effort = if kind == SessionKind::Deepseek { deepseek_effort.as_deref() } else { effort };

        // The mode the view is told about is the mode the process is launched with: one value, two uses.
        let mode = if kind == SessionKind::Claude {
            protocol::launch_permission_mode(permission_mode, extra_args)
        } else { initial_mode(kind, permission_mode) };
        // A forked session still points at its source conversation until its own id is captured. Resuming
        // that id in place would make both sessions append to one conversation.
        let fork = resume.is_some() && {
            let conn = app.db().conn.lock().unwrap();
            crate::db::repo::get_fork_pending(&conn, session_id)?
        };
        // ZCode's desktop release runs its bundled agent through the app's own binary; see `agent::zcode`.
        // Refresh the cached built-in provider config in the background so cold startup never blocks on HTTP.
        if kind == SessionKind::Zcode {
            crate::agent::zcode::refresh_builtin_config_async(bin);
        }
        let plugin_override = self.plugin_overrides.lock().unwrap().get(session_id).cloned();
        let mut cmd = if kind == SessionKind::Zcode { crate::agent::zcode::command(bin) } else { crate::host::command(bin) };
        // OpenCode is reached over HTTP: the port it listens on and the password that guards it.
        let mut opencode_launch: Option<(u16, String)> = None;
        match kind {
            SessionKind::Claude => {
                cmd.args(protocol::launch_args(resume, fork, model, effort, &mode));
                if prompt_suggestions::claude_supports(bin) {
                    cmd.args(["--prompt-suggestions", if prompt_suggestions::enabled(app) { "true" } else { "false" }]);
                }
                if let Some(ov) = &plugin_override {
                    if let Some(preamble) = ov.system_preamble.as_deref().filter(|s| !s.trim().is_empty()) {
                        cmd.arg("--append-system-prompt").arg(preamble);
                        if let Some(entry) = self.plugin_overrides.lock().unwrap().get_mut(session_id) {
                            entry.preamble_sent = true;
                        }
                    }
                    if !ov.extra_mcp_servers.is_empty() {
                        if let Ok(mcp_path) = write_session_claude_mcp_config(app, session_id, &ov.extra_mcp_servers) {
                            cmd.arg("--mcp-config").arg(mcp_path);
                        }
                    }
                }
                cmd.args(extra_args);
            }
            kind if acp_protocol::supported(kind) => {
                if fork { return Err(format!("{} does not support conversation forks", acp_protocol::label(kind))); }
                cmd.args(acp_protocol::launch_args(kind, model, effort, extra_args)?);
            }
            SessionKind::Codex => {
                cmd.arg("app-server").arg("--stdio");
                if let Some(ov) = &plugin_override {
                    if let Some(preamble) = ov.system_preamble.as_deref().filter(|s| !s.trim().is_empty()) {
                        if let Ok(quoted) = serde_json::to_string(preamble) {
                            cmd.arg("-c").arg(format!("developer_instructions={quoted}"));
                            if let Some(entry) = self.plugin_overrides.lock().unwrap().get_mut(session_id) {
                                entry.preamble_sent = true;
                            }
                        }
                    }
                    for server_cfg in &ov.extra_mcp_servers {
                        if let Some(flag) = format_codex_mcp_config_override(server_cfg) {
                            cmd.arg("-c").arg(flag);
                        }
                    }
                    if ov.read_only_mode.as_deref() == Some("audit_read_only") {
                        cmd.arg("-c").arg("mcp_servers.codex-security.enabled=false");
                    }
                }
                cmd.args(crate::agent::codex_models::app_server_args(extra_args));
            }
            kind if kind.uses_opencode() => {
                // The session's launch arguments belong to its terminal interface (`--agent`, `-m`); the
                // server accepts none of them, and the same choices reach it as fields of each turn.
                let port = opencode_protocol::configured_port(app, session_id)?;
                let password = opencode_protocol::random_password();
                cmd.arg("serve")
                    .arg("--port")
                    .arg(port.to_string())
                    .arg("--hostname")
                    .arg("127.0.0.1");
                cmd.env("OPENCODE_SERVER_PASSWORD", &password);
                cmd.env("OPENCODE_SERVER_USERNAME", "opencode");
                let has_plugin_mcp = plugin_override
                    .as_ref()
                    .is_some_and(|ov| !ov.extra_mcp_servers.is_empty());
                let is_audit_ro = plugin_override
                    .as_ref()
                    .is_some_and(|ov| ov.read_only_mode.as_deref() == Some("audit_read_only"));
                let base_deepseek_cfg = if kind == SessionKind::Deepseek {
                    let (base_url, api_key) = crate::agent::deepseek_config::load(
                        app.db(),
                        &crate::command_core::app_identifier(app),
                    );
                    Some(deepseek_models::config(model, base_url.as_deref(), api_key.as_deref()))
                } else {
                    None
                };
                if has_plugin_mcp || is_audit_ro {
                    let servers = plugin_override
                        .as_ref()
                        .map(|ov| ov.extra_mcp_servers.as_slice())
                        .unwrap_or(&[]);
                    if let Ok((cfg_path, cfg_json)) = write_session_opencode_config(
                        app,
                        session_id,
                        base_deepseek_cfg.as_deref(),
                        servers,
                        is_audit_ro,
                    ) {
                        cmd.env("OPENCODE_CONFIG", cfg_path);
                        cmd.env(crate::agent::inject::OPENCODE_CONFIG_ENV, cfg_json);
                    }
                } else if let Some(ds_cfg) = base_deepseek_cfg {
                    // Pin everything OpenCode does on its own (titles, summaries, subagents) to the
                    // DeepSeek provider; the user's other providers are never part of this conversation.
                    // The endpoint and key entered in Settings ride along as provider options.
                    cmd.env(crate::agent::inject::OPENCODE_CONFIG_ENV, ds_cfg);
                } else {
                    // A terminal session injects its own status plugin through this variable; it would report
                    // that session's identity on top of what this engine reports itself.
                    cmd.env_remove(crate::agent::inject::OPENCODE_CONFIG_ENV);
                }
                opencode_launch = Some((port, password));
            }
            SessionKind::Pi | SessionKind::Omp => {
                let variant = pi_protocol::PiVariant::of(kind)
                    .expect("Pi and OMP have a protocol variant");
                let bypass = initial_mode(kind, permission_mode) == "bypassPermissions"
                    && !extra_args.iter().any(|arg| {
                        arg.contains("yolo") || arg.contains("auto-approve") || arg.contains("approval-mode")
                    });
                cmd.args(pi_protocol::launch_args(variant, resume, fork, model, bypass));
                cmd.args(extra_args);
            }
            SessionKind::Zcode => {
                // Opening a conversation another process is running would load it twice; see `zcode_source_busy`.
                if fork && self.zcode_source_busy(resume) {
                    return Err("The original conversation is still running. Open this fork again once it has finished.".into());
                }
                // The server takes no launch arguments of the session's: model, effort and mode travel with every
                // message instead.
                cmd.arg("app-server").arg("--stdio");
            }
            _ => return Err(format!("The chat engine does not support {} sessions", kind.as_str())),
        }
        if let Some(cwd) = cwd {
            cmd.current_dir(cwd);
        }
        agent_environment(app, session_id, &mut cmd);
        if kind == SessionKind::Claude {
            // Claude disables file checkpoints outside its TUI unless this SDK-compatible switch is set.
            // Its explicit disable switch still wins, so user policy remains authoritative.
            cmd.env("CLAUDE_CODE_ENABLE_SDK_FILE_CHECKPOINTING", "1");
        }
        if kind == SessionKind::Antigravity {
            crate::agent::antigravity::prepare_command_env(&mut cmd);
            // Install Antigravity's Stop/Pre/Post hook script on disk so ACP turns can park/wake
            // reliably across background tasks and schedule timers without manual TUI setup.
            let exe_path = std::env::current_exe().unwrap_or_default();
            if let Err(e) = crate::agent::antigravity::install(&exe_path) {
                crate::diagnostic_warn!("failed to install antigravity hooks (antigravity status reporting unavailable): {e}");
            }
        }
        if kind == SessionKind::Copilot {
            // Scrub inherited COPILOT_ALLOW_ALL so `default` permission mode still asks for approval.
            cmd.env_remove("COPILOT_ALLOW_ALL");
        }
        if kind == SessionKind::Claude && crate::agent::managed::is_managed_binary(app, bin) {
            // Keep Claude Code's own self-updater from racing with VelaTerm's managed runtime.
            cmd.env("DISABLE_AUTOUPDATER", "1");
        }
        if kind == SessionKind::Kimi {
            cmd.env("KIMI_CODE_NO_AUTO_UPDATE", "1");
        }
        if kind == SessionKind::Cline {
            // Run Cline tools in-process so they inherit this session's environment rather than a global hub,
            // and strip terminal-only status hooks so ACP does not double-report lifecycle events.
            cmd.env("CLINE_SESSION_BACKEND_MODE", "local");
            cmd.env_remove("CLINE_HOOKS_DIR");
        }
        if matches!(kind, SessionKind::Pi | SessionKind::Omp) {
            // Prevent headless RPC sessions from hanging on interactive PTY bash overlays.
            cmd.env("PI_NO_PTY", "1");
        }
        // Apply per-kind and per-session user environment variables (local AI gateways, custom API
        // endpoints, empty-value unsets) across all chat-engine agents including Antigravity.
        let user_env = crate::agent::env_vars::resolve_for_session(app, session_id, kind);
        crate::agent::env_vars::apply_to_std_command(&mut cmd, &user_env);
        cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());

        let (service_tier, personality) = {
            let conn = app.db().conn.lock().unwrap();
            crate::db::repo::codex_chat_settings(&conn, session_id)?
        };

        let (initial_turn, release_when_idle) = (TurnQueue::default(), Arc::new(AtomicBool::new(false)));
        crate::agent::managed::notify_managed_use(app, kind, bin);
        crate::agent::executable::prepare_command(&mut cmd, bin);
        // Read with the environment the agent gets, which decides where its account is kept.
        let zcode_account = (kind == SessionKind::Zcode).then(|| crate::agent::zcode_account::Account::for_command(&cmd)).flatten();
        let zcode_remote_builtin = (kind == SessionKind::Zcode)
            .then(|| crate::agent::zcode::active_remote_builtin(bin, &cmd))
            .flatten();
        let zcode_cached_models = (kind == SessionKind::Zcode)
            .then(|| crate::agent::zcode::peek_cached_models(bin, &cmd))
            .flatten()
            .unwrap_or_default();
        let version = crate::agent::version::installed(bin);
        let mut owner = match super::ownership::Owner::acquire(app, session_id,
            resume.filter(|_| !fork).map(|id|format!("{}:{id}",kind.as_str())))
        {
            Ok(owner) => owner,
            Err(error) => {
                if !self.is_alive(session_id) && super::ownership::has_live_previous_process(app, session_id) {
                    crate::session_state::restore_lingering_chat(app, session_id, kind.as_str());
                }
                return Err(error);
            }
        };
        // Read again under the writer lease: another client may have completed a view switch.
        let session=crate::db::repo::get_session(&app.db().conn.lock().unwrap(),session_id)?
            .ok_or("Session not found")?;
        if session.engine!="chat" || session.archived_at.is_some() {
            owner.retire(app,session_id);
            return Err("Restore this conversation in the chat view before starting its agent.".into());
        }
        if session.kind!=kind || session.agent_session_id.as_deref()!=resume {
            owner.retire(app,session_id);
            return Err("The conversation identity changed during startup. Refresh it before continuing.".into());
        }
        #[cfg(unix)] {
            use std::os::unix::process::CommandExt;
            cmd.process_group(0);
        }
        let inherited_paged_cut = self.sessions.lock().unwrap().get(session_id).and_then(|previous| {
            (previous.kind == kind
                && previous.auth_restart.load(Ordering::Relaxed)
                && previous.history_paged.load(Ordering::Relaxed))
                .then(|| previous.history_cut.clone())
                .flatten()
        });
        let inherit_paged = inherited_paged_cut.is_some();
        // Sizes only, taken before the agent can append: everything past them is this process's own.
        // A fork writes a new recording, so it has no earlier offset to cut at.
        // ACP agents other than Antigravity replay their history through `session/load` instead of a
        // recording offset; Antigravity resumes without replay and pages from its cut when its native
        // transcript exceeds the in-memory prefill budget.
        let history_cut = inherited_paged_cut.or_else(|| {
            resume
                .filter(|_| !fork && (!acp_protocol::supported(kind) || kind == SessionKind::Antigravity))
                .and_then(|id| crate::agent::history_store::api::ProcessCut::capture(kind, id))
        });
        let mut child = match cmd.spawn() {
            Ok(child) => child,
            Err(error) => { owner.retire(app,session_id); return Err(spawn_failure(kind,bin,cwd,&error)); }
        };
        let started_at=now_ms();
        let pid = child.id();
        if let Err(error) = owner.launched(app,session_id,pid) {
            terminate_and_reap_raw_child(child, CHILD_REAP_TIMEOUT); owner.retire(app,session_id); return Err(error);
        }
        let stdin = child.stdin.take().ok_or("The agent has no input stream")?;
        let stdout = child.stdout.take().ok_or("The agent has no output stream")?;
        let stderr = child.stderr.take();

        let bypass_capable = kind == SessionKind::Claude
            && permission_restart::claude_bypass_capable(Some(&mode), extra_args);
        let proc = Arc::new(ChatProcess {
            callbacks: RwLock::new(()),
            expected_native: Mutex::new(resume.filter(|_| !fork && kind != SessionKind::Deepseek).map(str::to_owned)),
            identity_checked: AtomicBool::new(false),
            owner: Mutex::new(Some(owner)),
            kind,
            bin: bin.to_string(),
            version,
            auth_settings_args: match kind {
                SessionKind::Claude => auth::claude::settings_args(extra_args),
                SessionKind::Antigravity => antigravity_auth_settings.unwrap_or_default(),
                _ => Vec::new(),
            },
            auth_restart: AtomicBool::new(false),
            action: Mutex::new(()),
            cwd: cwd.map(str::to_string),
            stdin: Mutex::new(Some(stdin)),
            child: Mutex::new(child),
            timeline: Mutex::new(Timeline::default()),
            permissions: Mutex::new(HashMap::new()),
            history_cut,
            history_paged:AtomicBool::new(inherit_paged),
            codex_client_ids:kind==SessionKind::Codex && codex_identity::supported(bin),
            codex_pending_user_ids:Mutex::new(HashMap::new()),
            commands: Mutex::new(Vec::new()),
            config_keys: Mutex::new(Vec::new()),
            subagent_ids: Mutex::new(HashMap::new()),
            codex_subagent_ids: Mutex::new(HashMap::new()),
            codex_pending_child_events: Mutex::new(HashMap::new()),
            opencode: Mutex::new(opencode::OpencodeState::default()),
            pi: Mutex::new(pi::PiState::default()),
            zcode: Mutex::new(zcode::ZcodeState::with_remote_builtin(zcode_remote_builtin)),
            acp: Mutex::new(acp::AcpState::with_antigravity_launch(
                (kind == SessionKind::Antigravity)
                    .then(crate::agent::antigravity::auth_epoch)
                    .unwrap_or(0),
            )),
            service_tier: Mutex::new(service_tier),
            personality: Mutex::new(personality),
            codex_turn_error: Mutex::new(None),
            codex_read_state: Mutex::new(codex_read_state::ReadState::default()),
            extras: Mutex::new(ClaudeExtras { fast_mode, ..ClaudeExtras::default() }),
            claude_models: Mutex::new(Vec::new()),
            // A resumed transcript is already addressable before the provider emits its first user turn.
            // The native session event still replaces this value when the provider confirms its identity.
            agent_session_id: Mutex::new(resume.map(str::to_string)),
            settings_change: Mutex::new(()),
            model: Mutex::new(model.map(str::to_string)),
            effort: Mutex::new(effort.map(str::to_string)),
            mode: Mutex::new(mode.clone()),
            // These engines answer approvals themselves in bypass mode, so the selected mode is the one in force.
            permission_confirmed: AtomicBool::new(kind.uses_opencode() || matches!(kind, SessionKind::Omp | SessionKind::Zcode) || acp_protocol::supported(kind)),
            bypass_capable,
            codex_permission_state: Mutex::new(CodexPermissionState::default()),
            collaboration_mode: Mutex::new(match kind {
                SessionKind::Codex => Some(
                    match collaboration_mode.map(str::trim) {
                        Some("plan") => "plan",
                        _ => "default",
                    }
                    .to_string(),
                ),
                SessionKind::Antigravity => {
                    Some(antigravity_protocol::acp_mode_for_permission(&mode).to_string())
                }
                // An OpenCode agent name or an ACP session mode; checked against the agent's catalogue once
                // it answers.
                kind if kind.uses_opencode() || acp_protocol::supported(kind) => collaboration_mode
                    .map(str::trim)
                    .filter(|name| !name.is_empty())
                    .map(str::to_string),
                _ => None,
            }),
            collaboration_modes: Mutex::new(Vec::new()),
            current_turn: Mutex::new(None),
            ready: AtomicBool::new(kind == SessionKind::Claude),
            codex_initialized: AtomicBool::new(false),
            buffers: Mutex::new(HashMap::new()),
            current_message: Mutex::new(None),
            frame_blocks: Mutex::new(HashMap::new()),
            pending: Mutex::new(HashMap::new()),
            waiters: Mutex::new(HashMap::new()),
            user_targets: Mutex::new(HashMap::new()),
            claude_user_ids:Mutex::new(HashMap::new()),
            pending_user_rows: Mutex::new(Vec::new()),
            turn: Mutex::new(initial_turn),
            stderr: Mutex::new(String::new()),
            alive: AtomicBool::new(true),
            shell_running: AtomicBool::new(false),
            release_when_idle,
            released: AtomicBool::new(false),
            next_request: AtomicU64::new(1),
            pid,
            started_at,
            compactions: AtomicU64::new(0),
            reaper_spawned: AtomicBool::new(false),
            #[cfg(test)]
            simulate_unreapable: AtomicBool::new(false),
            #[cfg(test)]
            reap_timeout_override: Mutex::new(None),
        });

        if !inherit_paged {
            if let Some(native) = resume.filter(|_| acp_protocol::supported(kind)) {
                acp::prefill(app, &proc, native);
            } else if let Some(native) = resume.filter(|_| kind == SessionKind::Zcode && !fork) {
                zcode::prefill(&proc, native);
            }
        }

        let restored_auth = self.sessions.lock().unwrap().get(session_id)
            .is_some_and(|previous| auth::claude::restore(previous, &proc) || auth::antigravity::restore(previous, &proc));

        self.sessions
            .lock()
            .unwrap()
            .insert(session_id.to_string(), proc.clone());

        let mut need_paged_announce = false;
        if let Some(live) = self.paged_history(session_id) {
            match crate::agent::history_store::live_view::startup_head(app, session_id, &live) {
                Ok((Some(head), complete)) => {
                    match paged_timeline_event(&proc, &head, "reset") {
                        Ok(event) => emit(app, session_id, event),
                        Err(message) => {
                            emit(app, session_id, reset_event(&proc));
                            emit(app, session_id, json!({"type":"historyReadError","message":message}));
                        }
                    }
                    need_paged_announce = !complete;
                }
                Ok((None, _)) => {
                    emit(app, session_id, reset_event(&proc));
                    need_paged_announce = true;
                }
                Err(message) => {
                    emit(app, session_id, reset_event(&proc));
                    emit(app, session_id, json!({"type":"historyReadError","message":message}));
                }
            }
        } else {
            emit(app, session_id, reset_event(&proc));
        }
        if restored_auth {
            emit_extras(app, session_id, &proc);
            emit_queue(app, session_id, &proc);
        }

        // Say which process is behind this conversation. The snapshot carries the same two facts, but a
        // pane that opened before the agent started has already read it, and nothing else in the product
        // can see a process that has no PTY.
        emit(
            app,
            session_id,
            json!({"type":"process","pid":proc.pid,"startedAt":proc.started_at,"rewindScopes":rewind_scopes_for_process(&proc)}),
        );

        // Say which agent is running here, the same way a typed PTY spawn does. Nothing else says it for
        // a chat session, and without it the authoritative record holds no agent — so the work state that
        // follows is never read, and the sidebar dot, the tab marker and this pane's own "working" line
        // all stay silent. A session that had first run in a terminal was carrying the PTY's answer.
        // The `chat` source exempts its states from the end-of-turn display hold meant for hook callbacks.
        app.emit(
            &StatusSignal::event_name(session_id),
            StatusSignal::Agent { agent: Some(kind.as_str().to_string()), state_source: Some("chat".to_string()) },
        );

        // Report the session as running, the same way a PTY does. Everything downstream — the sidebar, and
        // in particular whether a client mounts this session at all — follows that one flag, and a session
        // reported dead has its pane replaced by a placeholder.
        crate::session_state::set_alive(app, session_id, true);

        spawn_stdout_reader(app.clone(), session_id.to_string(), proc.clone(), stdout);
        if let Some(stderr) = stderr {
            spawn_stderr_reader(proc.clone(), stderr);
        }
        spawn_flusher(app.clone(), session_id.to_string(), proc.clone());

        let init_id = proc.request_id("initialize");
        match kind {
            SessionKind::Claude => {
                // Ask for the command catalogue straight away; the composer's completions come from the answer.
                let _ = proc.write(&protocol::control_request(&init_id, protocol::initialize()));
                // Ask a throwaway process which settings this agent accepts. It answers locally, at no token
                // cost, and asking on the live conversation would print usage text into the transcript.
                spawn_config_lookup(
                    app.clone(),
                    session_id.to_string(),
                    proc.clone(),
                    bin.to_string(),
                    cwd.map(str::to_string),
                );
            }
            SessionKind::Codex => {
                if let Err(message) = proc.write(&codex_protocol::initialize(&init_id)) {
                    let _ = self.stop(app, session_id);
                    return Err(message);
                }
            }
            kind if kind.uses_opencode() => {
                let (port, password) = opencode_launch.expect("an OpenCode launch reserves its port");
                opencode::bootstrap(
                    app.clone(),
                    session_id.to_string(),
                    proc.clone(),
                    port,
                    password,
                    resume.map(str::to_string),
                );
            }
            SessionKind::Pi | SessionKind::Omp => {
                proc.pi.lock().unwrap().variant = pi_protocol::PiVariant::of(kind);
                pi::bootstrap(&proc);
            }
            SessionKind::Zcode => {
                if !zcode_cached_models.is_empty() {
                    proc.zcode.lock().unwrap().models = zcode_cached_models;
                }
                zcode::bootstrap(&proc, zcode_account, fork);
            }
            kind if acp_protocol::supported(kind) => {
                let initial_collab = proc.collaboration_mode.lock().unwrap().clone();
                acp::bootstrap(app, &proc, resume, cwd, initial_collab.as_deref().or(collaboration_mode));
            }
            _ => unreachable!(),
        }
        // ZCode delivers its own history through its subscription, and ACP through `session/load` (or
        // `acp::prefill` / `startup_head` for Antigravity); replaying the store too would draw it twice.
        if need_paged_announce {
            let (app, sid, proc) = (app.clone(), session_id.to_string(), proc.clone());
            std::thread::spawn(move || announce_paged_history(&app, &sid, &proc));
        } else if !inherit_paged {
            if let Some(native)=resume.filter(|_| kind != SessionKind::Zcode && !acp_protocol::supported(kind)) {
                spawn_history_restore(app.clone(),session_id.into(),proc.clone(),native.into());
            }
        }
        Ok(())
    }

    /// The OpenCode server behind a running session, for callers that need its catalogues.
    pub fn opencode_server(&self, session_id: &str) -> Option<Arc<opencode_protocol::Server>> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if !proc.alive.load(Ordering::Relaxed) {
            return None;
        }
        let state = proc.opencode.lock().unwrap();
        state.server.clone()
    }

    /// Whether a live ZCode process is in the middle of a turn on this conversation. A fork reads its source
    /// through a process of its own, and ZCode's check for a running prompt only sees the process it runs in.
    fn zcode_source_busy(&self, source: Option<&str>) -> bool {
        let Some(source) = source else { return false };
        let procs: Vec<_> = self.sessions.lock().unwrap().values().cloned().collect();
        procs.iter().any(|proc| {
            proc.kind == SessionKind::Zcode
                && proc.alive.load(Ordering::Relaxed)
                && proc.agent_session_id.lock().unwrap().as_deref() == Some(source)
                && zcode::busy(proc)
        })
    }

    /// The model catalogue a running ZCode process reported, or None when none owns the session.
    pub fn zcode_models(&self, session_id: &str) -> Option<Vec<Value>> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if !proc.alive.load(Ordering::Relaxed) || proc.kind != SessionKind::Zcode {
            return None;
        }
        let models = zcode::chat_models(&proc);
        (!models.is_empty()).then_some(models)
    }

    /// The model catalogue a running Pi or OMP process reported, or None when none owns the session.
    pub fn pi_models(&self, session_id: &str) -> Option<Vec<Value>> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if !proc.alive.load(Ordering::Relaxed) {
            return None;
        }
        let models = pi::chat_models(&proc);
        (!models.is_empty()).then_some(models)
    }

    /// The model catalogue an ACP session reported, or None when it reported none.
    pub fn acp_models(&self, app: &AppCtx, session_id: &str) -> Option<Vec<Value>> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if !acp_protocol::supported(proc.kind) {
            return None;
        }
        acp::chat_models(app, &proc)
    }

    /// Persist a live Antigravity ACP catalogue and tell listeners to refresh their model list.
    pub fn sync_antigravity_catalog(&self, app: &AppCtx, session_id: &str) {
        let Some(proc) = self.sessions.lock().unwrap().get(session_id).cloned() else { return };
        if proc.kind != SessionKind::Antigravity {
            return;
        }
        let catalog = proc.acp.lock().unwrap().catalog.clone();
        crate::agent::antigravity_models::remember_acp(app, &catalog);
        if catalog.model_switchable() {
            emit(app, session_id, json!({"type":"models"}));
        }
    }

    /// Tell every running Antigravity conversation to re-read its model catalogue.
    pub fn notify_antigravity_models_changed(&self, app: &AppCtx) {
        let ids: Vec<String> = self
            .sessions
            .lock()
            .unwrap()
            .iter()
            .filter(|(_, proc)| {
                proc.kind == SessionKind::Antigravity && proc.alive.load(Ordering::Relaxed)
            })
            .map(|(id, _)| id.clone())
            .collect();
        for id in ids {
            emit(app, &id, json!({"type":"models"}));
        }
    }

    /// Whether any live Antigravity ACP session is currently running or starting.
    pub(crate) fn has_live_antigravity(&self) -> bool {
        self.sessions.lock().unwrap().values().any(|proc| {
            proc.kind == SessionKind::Antigravity
                && proc.alive.load(Ordering::Relaxed)
                && !proc.released.load(Ordering::Relaxed)
        })
    }

    /// Infer Antigravity sign-in state from an existing live ACP session sharing the same credential
    /// store so multi-pane focus checks do not spawn redundant `agy acp` subprocesses.
    pub(crate) fn antigravity_live_signed_in(&self, bin: &str, settings_args: &[String]) -> Option<bool> {
        let target_scope = crate::agent::antigravity::auth_scope_key(bin, settings_args);
        let current_epoch = crate::agent::antigravity::auth_epoch();
        let procs: Vec<Arc<ChatProcess>> = self
            .sessions
            .lock()
            .unwrap()
            .values()
            .filter(|proc| {
                proc.kind == SessionKind::Antigravity
                    && proc.alive.load(Ordering::Relaxed)
                    && !proc.released.load(Ordering::Relaxed)
                    && crate::agent::antigravity::auth_scope_key(&proc.bin, &proc.auth_settings_args)
                        == target_scope
            })
            .cloned()
            .collect();
        let mut saw_healthy = false;
        for proc in procs {
            let auth_status = proc.extras.lock().unwrap().auth.as_ref().map(|s| s.status);
            if matches!(auth_status, Some("required" | "signedOut")) {
                return Some(false);
            }
            if auth_status.is_none()
                && proc.ready.load(Ordering::Relaxed)
                && proc.acp.lock().unwrap().auth_epoch_at_launch == current_epoch
            {
                saw_healthy = true;
            }
        }
        saw_healthy.then_some(true)
    }

    fn claim_antigravity_401_recovery(&self, session_id: &str) -> Option<Arc<AtomicBool>> {
        {
            let mut attempts = self.antigravity_401_attempts.lock().unwrap();
            let count = attempts.entry(session_id.to_string()).or_insert(0);
            if *count >= MAX_ANTIGRAVITY_401_RESTARTS {
                return None;
            }
            *count += 1;
        }
        let cancel = Arc::new(AtomicBool::new(false));
        if let Some(prev) = self
            .antigravity_401_cancels
            .lock()
            .unwrap()
            .insert(session_id.to_string(), cancel.clone())
        {
            prev.store(true, Ordering::Relaxed);
        }
        Some(cancel)
    }

    fn claim_antigravity_stall_recovery(&self, session_id: &str) -> Option<Arc<AtomicBool>> {
        if !self
            .antigravity_stall_attempts
            .lock()
            .unwrap()
            .insert(session_id.to_string())
        {
            return None;
        }
        let cancel = Arc::new(AtomicBool::new(false));
        if let Some(prev) = self
            .antigravity_401_cancels
            .lock()
            .unwrap()
            .insert(session_id.to_string(), cancel.clone())
        {
            prev.store(true, Ordering::Relaxed);
        }
        Some(cancel)
    }

    fn clear_antigravity_401_recovery(&self, session_id: &str) {
        self.antigravity_401_attempts.lock().unwrap().remove(session_id);
        self.antigravity_stall_attempts.lock().unwrap().remove(session_id);
        self.antigravity_401_cancels.lock().unwrap().remove(session_id);
    }

    fn cancel_antigravity_401_recovery(&self, session_id: &str) {
        if let Some(cancel) = self.antigravity_401_cancels.lock().unwrap().remove(session_id) {
            cancel.store(true, Ordering::Relaxed);
        }
        self.antigravity_stall_attempts.lock().unwrap().remove(session_id);
        if let Some(proc) = self.sessions.lock().unwrap().get(session_id).cloned() {
            if proc.kind == SessionKind::Antigravity {
                proc.acp.lock().unwrap().pending_401_continuation = None;
            }
        }
    }

    fn should_rotate_idle_antigravity(&self, proc: &Arc<ChatProcess>) -> bool {
        if proc.kind != SessionKind::Antigravity
            || !proc.alive.load(Ordering::Relaxed)
            || proc.released.load(Ordering::Relaxed)
            || !proc.ready.load(Ordering::Relaxed)
            || auth::active(proc)
            || auth::blocks_queue(proc)
            || proc.shell_running.load(Ordering::Relaxed)
        {
            return false;
        }
        let (force_error_rotate, needs_rotate) = {
            let acp = proc.acp.lock().unwrap();
            let force = acp.needs_error_rotate;
            let rotate = force
                || acp.auth_epoch_at_launch != crate::agent::antigravity::auth_epoch();
            (force, rotate)
        };
        if !proc.permissions.lock().unwrap().is_empty()
            || (!force_error_rotate && proc.agent_session_id.lock().unwrap().is_none())
        {
            return false;
        }
        {
            let turn = proc.turn.lock().unwrap();
            if turn.running
                || !turn.waiting.is_empty()
                || !turn.active_tasks.is_empty()
                || !turn.background_tasks.is_empty()
            {
                return false;
            }
        }
        needs_rotate && !acp::has_background_activity(proc)
    }

    fn try_rotate_idle_antigravity(
        &self,
        app: &AppCtx,
        session_id: &str,
        proc: &Arc<ChatProcess>,
    ) -> Result<Arc<ChatProcess>, String> {
        let (model, effort) = {
            let _action = proc.action.lock().unwrap();
            let _callbacks = proc.callbacks.read().unwrap();
            if !self.owns_process(session_id, proc)
                || !self.should_rotate_idle_antigravity(proc)
            {
                return Ok(proc.clone());
            }
            let model = proc.model.lock().unwrap().clone();
            let effort = proc.effort.lock().unwrap().clone();
            proc.auth_restart.store(true, Ordering::Relaxed);
            release_process(app, session_id, proc);
            (model, effort)
        };
        crate::diagnostics::record(
            "INFO",
            "agent_chat",
            json!({"sessionId": session_id, "event": "antigravity_idle_token_rotate"}),
        );
        crate::command_core::chat_start(app, session_id, model.as_deref(), effort.as_deref(), false)?;
        self.get(session_id)
    }

    fn should_restart_released_antigravity(&self, session_id: &str, proc: &Arc<ChatProcess>) -> bool {
        proc.kind == SessionKind::Antigravity
            && !self.closing.load(Ordering::Relaxed)
            && proc.released.load(Ordering::Relaxed)
            && !proc.alive.load(Ordering::Relaxed)
            && !auth::active(proc)
            && !auth::blocks_queue(proc)
            && self.owns_process(session_id, proc)
            && proc.acp.lock().unwrap().needs_error_rotate
    }

    fn try_restart_released_antigravity(
        &self,
        app: &AppCtx,
        session_id: &str,
        proc: &Arc<ChatProcess>,
    ) -> Result<Arc<ChatProcess>, String> {
        let (model, effort) = {
            let _action = proc.action.lock().unwrap();
            let _callbacks = proc.callbacks.read().unwrap();
            if !self.should_restart_released_antigravity(session_id, proc) {
                return self.get(session_id);
            }
            (
                proc.model.lock().unwrap().clone(),
                proc.effort.lock().unwrap().clone(),
            )
        };
        crate::diagnostics::record(
            "INFO",
            "agent_chat",
            json!({"sessionId": session_id, "event": "antigravity_released_process_resumed"}),
        );
        crate::command_core::chat_start(app, session_id, model.as_deref(), effort.as_deref(), false)?;
        self.get(session_id)
    }

    /// Whether a running ACP session switches model and reasoning level itself. When it cannot, the choice
    /// is a launch setting that takes effect when the process next starts.
    pub fn acp_switchable(&self, session_id: &str) -> (bool, bool) {
        let Some(proc) = self.sessions.lock().unwrap().get(session_id).cloned() else { return (false, false) };
        if !proc.alive.load(Ordering::Relaxed) || !acp_protocol::supported(proc.kind) || !proc.ready.load(Ordering::Relaxed) {
            return (false, false);
        }
        let catalog = proc.acp.lock().unwrap().catalog.clone();
        (catalog.model_switchable(), catalog.effort_switchable())
    }

    /// Send a user turn, or decide what to do with it when one is already running.
    ///
    /// Nothing is in flight: the message goes straight out, which is what happens whenever the agent is
    /// idle, whatever behavior was asked for. While a turn is running the caller chooses:
    ///
    /// - `queue` (the default) holds it until the running turn reports its result, then sends it. This is
    ///   what someone who types a follow-up while the agent works almost always means.
    /// - `interrupt` stops the running turn first and sends this message as the next one, so the agent
    ///   drops what it was doing and takes the new instruction.
    /// - `steer` writes it into the running turn. The agent reads it at its next step and answers it
    ///   together with the turn already under way — one result for both, verified against claude 2.1.258.
    ///   With no turn to join — idle, still starting, or already being stopped — it is sent as if `queue`
    ///   had been asked for, so an accidental steer gesture is never an error.
    ///
    /// `images` ride along with the text as part of the same turn, and wait with it when it is queued.
    ///
    /// Returns `"sent"` when the message went out, `"steered"` when it joined a turn already running,
    /// `"blocked"` when it joined a turn whose agent is waiting for an answer to a permission question,
    /// and `"queued"` when it is waiting. `"steered"` is the only receipt that proves the message
    /// interrupted work in progress, which is what a caller asking to steer needs to know; `"blocked"`
    /// says it was delivered but will not be read until that question is answered.
    pub fn send(
        &self,
        app: &AppCtx,
        session_id: &str,
        text: &str,
        images: Vec<ChatImage>,
        behavior: &str,
    ) -> Result<&'static str, String> {
        self.send_identified(app, session_id, text, images, behavior, None)
    }

    pub fn send_identified(
        &self, app: &AppCtx, session_id: &str, text: &str,
        images: Vec<ChatImage>, behavior: &str, message_id: Option<&str>,
    ) -> Result<&'static str, String> {
        self.send_identified_checked(app, session_id, text, images, behavior, message_id)
            .map_err(|error| if message_id.is_some() && matches!(&error,SubmissionFailure::Uncertain(_)) {
                "chat_submission_pending".into()
            } else { error.into_string() })
    }

    /// A typed failure distinguishes a proven pre-dispatch rejection from a write or queue insertion
    /// whose effects must never be repeated merely because the acknowledgement was lost.
    pub fn send_identified_checked(
        &self, app: &AppCtx, session_id: &str, text: &str,
        images: Vec<ChatImage>, behavior: &str, message_id: Option<&str>,
    ) -> Result<&'static str, SubmissionFailure> {
        let mut proc = self.get(session_id).map_err(SubmissionFailure::Rejected)?;
        if proc.kind == SessionKind::Antigravity && behavior != "steer" {
            self.clear_antigravity_401_recovery(session_id);
            if self.should_rotate_idle_antigravity(&proc) {
                proc = self
                    .try_rotate_idle_antigravity(app, session_id, &proc)
                    .map_err(SubmissionFailure::Rejected)?;
            } else if self.should_restart_released_antigravity(session_id, &proc) {
                proc = self
                    .try_restart_released_antigravity(app, session_id, &proc)
                    .map_err(SubmissionFailure::Rejected)?;
            }
        }
        let mut attempted = false;
        self.send_on_process(app, session_id, &proc, text, images, behavior, message_id, &mut attempted)
            .map_err(|error| if attempted { SubmissionFailure::Uncertain(error) } else { SubmissionFailure::Rejected(error) })
    }

    #[allow(clippy::too_many_arguments)]
    fn send_on_process(
        &self, app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, text: &str,
        images: Vec<ChatImage>, behavior: &str, message_id: Option<&str>, attempted: &mut bool,
    ) -> Result<&'static str, String> {
        let _action = proc.action.lock().unwrap();
        self.send_locked(app, session_id, proc, text, images, behavior, message_id, attempted)
    }

    /// The caller holds proc.action across the entire send, including any question being answered.
    #[allow(clippy::too_many_arguments)]
    fn send_locked(
        &self, app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, text: &str,
        images: Vec<ChatImage>, behavior: &str, message_id: Option<&str>, attempted: &mut bool,
    ) -> Result<&'static str, String> {
        crate::diagnostics::record("INFO","agent_submission",json!({"sessionId":session_id,"originalChars":text.chars().count(),"imageCount":images.len(),"status":"started"}));
        let _callbacks = proc.callbacks.read().unwrap();
        self.check_permission_restart(session_id)?;
        if self.closing.load(Ordering::Relaxed) { return Err("The application is shutting down.".into()); }
        if !self.owns_process(session_id, proc) || !proc.alive.load(Ordering::Relaxed) {
            return Err("This session has no running agent".into());
        }
        if auth::active(&proc) {
            return Err("Finish or cancel Codex sign-in before sending a message.".into());
        }
        if proc.kind == SessionKind::Antigravity
            && !proc.ready.load(Ordering::Relaxed)
            && (auth::blocks_queue(proc) || proc.acp.lock().unwrap().startup_failed)
        {
            return Err("agent_sign_in_required:antigravity".into());
        }
        if proc.kind == SessionKind::Zcode
            && !proc.ready.load(Ordering::Relaxed)
            && proc.zcode.lock().unwrap().startup_failed
        {
            return Err("This session has no running agent".into());
        }
        if !proc.kind.uses_opencode() && proc.ready.load(Ordering::Relaxed) && proc.stdin.lock().unwrap().is_none() {
            return Err("The agent's input stream has closed. Restart its process before sending a message.".into());
        }
        if acp_protocol::supported(proc.kind) {
            acp::validate(proc, behavior, images.len())?;
            if proc.kind == SessionKind::Antigravity && behavior != "steer" {
                acp::retire_parked_stop_before_send(proc);
            }
        }
        // Steering is a prompt, never a local command or a queued replacement.
        if proc.kind.uses_opencode() && behavior != "steer" && proc.ready.load(Ordering::Relaxed) && opencode::is_local_command(text.trim()) {
            claim_native_writer(app,proc)?;
            if let Some(id) = message_id { super::submissions::begin_dispatch(&app.db().conn.lock().unwrap(), session_id, id)?; }
            *attempted = true;
            if let Some(handled) = opencode::local_command(app, session_id, &proc, text)? {
                if let Some(id) = message_id {
                    super::submissions::finish_dispatch(&app.db().conn.lock().unwrap(),session_id,id,"command")?;
                }
                return Ok(if message_id.is_some() { "command" } else { handled });
            }
        }
        let mut turn = proc.turn.lock().unwrap();
        if behavior == "steer" {
            // Steering only means something against a turn that is actually running. With nothing to
            // steer, the request falls through to the ordinary paths below instead of failing.
            if proc.ready.load(Ordering::Relaxed) && turn.running && !turn.interrupted {
                drop(turn);
                *attempted = true;
                dispatch_steer(app, session_id, &proc, text, &images, message_id)?;
                // A turn stopped on a permission question is still running, so the message is written
                // into it as usual. Its agent, though, is blocked waiting for that answer and reads
                // nothing until someone gives it. The sender is told which of the two happened.
                return Ok(steer_receipt(proc));
            }
        }
        if !proc.ready.load(Ordering::Relaxed) {
            let mut fell_through_to_ready = false;
            if matches!(proc.kind, SessionKind::Antigravity | SessionKind::Zcode) && !turn.running {
                let sent_at = now_ms();
                let commands = proc.commands.lock().unwrap().clone();
                let normalized = skills::native_text(text, &commands);
                let text = normalized.as_ref();
                let row_id = message_id
                    .map(str::to_owned)
                    .unwrap_or_else(|| format!("u-{}", proc.next_request.fetch_add(1, Ordering::Relaxed)));
                drop(turn);
                if let Some(id) = message_id {
                    super::submissions::begin_dispatch(&app.db().conn.lock().unwrap(), session_id, id)?;
                }
                // Insert the optimistic row before exposing `startup_prompt`, so a concurrent
                // `fail_start` or `finish_startup` always finds the row if it rolls back or dispatches.
                proc.timeline
                    .lock()
                    .unwrap()
                    .upsert(user_row(row_id.clone(), text, images.clone(), Some(sent_at as i64)));
                enum StartupPark {
                    Parked,
                    AlreadyReady,
                    AuthBlocked,
                    StartupFailed,
                    TurnBusy,
                }
                let parked = if proc.kind == SessionKind::Antigravity {
                    let mut turn = proc.turn.lock().unwrap();
                    let mut acp = proc.acp.lock().unwrap();
                    if acp.startup_failed || auth::blocks_queue(proc) {
                        StartupPark::AuthBlocked
                    } else if acp.startup_finished || proc.ready.load(Ordering::Relaxed) {
                        StartupPark::AlreadyReady
                    } else if turn.running {
                        StartupPark::TurnBusy
                    } else {
                        turn.running = true;
                        turn.interrupted = false;
                        turn.started_at = Some(sent_at);
                        acp.startup_prompt = Some(acp::StartupPrompt {
                            id: row_id.clone(),
                            text: text.to_string(),
                            images: images.clone(),
                            sent_at,
                        });
                        StartupPark::Parked
                    }
                } else {
                    let mut turn = proc.turn.lock().unwrap();
                    let mut zcode = proc.zcode.lock().unwrap();
                    if zcode.startup_failed {
                        StartupPark::StartupFailed
                    } else if zcode.startup_finished || proc.ready.load(Ordering::Relaxed) {
                        StartupPark::AlreadyReady
                    } else if turn.running {
                        StartupPark::TurnBusy
                    } else {
                        turn.running = true;
                        turn.interrupted = false;
                        turn.started_at = Some(sent_at);
                        zcode.startup_prompt = Some(zcode::StartupPrompt {
                            id: row_id.clone(),
                            text: text.to_string(),
                            images: images.clone(),
                            sent_at,
                        });
                        StartupPark::Parked
                    }
                };
                match parked {
                    StartupPark::AuthBlocked => {
                        proc.timeline.lock().unwrap().remove_row(&row_id);
                        if let Some(id) = message_id {
                            let _ = super::submissions::abort_dispatch(&app.db().conn.lock().unwrap(), session_id, id);
                        }
                        return Err("agent_sign_in_required:antigravity".into());
                    }
                    StartupPark::StartupFailed => {
                        proc.timeline.lock().unwrap().remove_row(&row_id);
                        if let Some(id) = message_id {
                            let _ = super::submissions::abort_dispatch(&app.db().conn.lock().unwrap(), session_id, id);
                        }
                        return Err("This session has no running agent".into());
                    }
                    StartupPark::AlreadyReady => {
                        proc.timeline.lock().unwrap().remove_row(&row_id);
                        if let Some(id) = message_id {
                            let _ = super::submissions::abort_dispatch(&app.db().conn.lock().unwrap(), session_id, id);
                        }
                        fell_through_to_ready = true;
                    }
                    StartupPark::TurnBusy => {
                        proc.timeline.lock().unwrap().remove_row(&row_id);
                        if let Some(id) = message_id {
                            let _ = super::submissions::abort_dispatch(&app.db().conn.lock().unwrap(), session_id, id);
                        }
                    }
                    StartupPark::Parked => {
                        proc.extras.lock().unwrap().generation = generation::GenerationTiming::default();
                        *attempted = true;
                        if prune_finished_tasks(&mut proc.extras.lock().unwrap()) {
                            emit_extras(app, session_id, proc);
                        }
                        let still_live = proc.turn.lock().unwrap().started_at == Some(sent_at);
                        if still_live {
                            flush_timeline_now(app, session_id, proc);
                            emit(app, session_id, json!({"type":"turnStarted","startedAt":sent_at}));
                            emit_state(app, session_id, AgentState::Working);
                        }
                        let receipt = message_id
                            .map(|id| super::submissions::finish_dispatch(&app.db().conn.lock().unwrap(), session_id, id, "sent"))
                            .transpose();
                        if still_live && !super::shell::is_tagged(text) {
                            crate::agent::server::try_auto_rename(app, session_id, text);
                        }
                        receipt?;
                        return Ok("sent");
                    }
                }
                turn = proc.turn.lock().unwrap();
            }
            if !fell_through_to_ready && !proc.ready.load(Ordering::Relaxed) {
                if proc.kind == SessionKind::Antigravity
                    && (auth::blocks_queue(proc) || proc.acp.lock().unwrap().startup_failed)
                {
                    return Err("agent_sign_in_required:antigravity".into());
                }
                if proc.kind == SessionKind::Zcode && proc.zcode.lock().unwrap().startup_failed {
                    return Err("This session has no running agent".into());
                }
                drop(turn);
                let item = QueuedMessage {
                    id: message_id.map(str::to_owned).unwrap_or_else(|| format!("q-{}", proc.next_request.fetch_add(1, Ordering::Relaxed))),
                    text: text.to_string(),
                    images,
                };
                let mut turn=proc.turn.lock().unwrap();
                *attempted = true;
                if behavior == "interrupt" && matches!(proc.kind, SessionKind::Antigravity | SessionKind::Zcode) {
                    turn.waiting.insert(0, item);
                    let took = if proc.kind == SessionKind::Antigravity {
                        proc.acp.lock().unwrap().startup_prompt.take().is_some()
                    } else {
                        proc.zcode.lock().unwrap().startup_prompt.take().is_some()
                    };
                    if took {
                        turn.running = false;
                        turn.started_at = None;
                        drop(turn);
                        emit(app, session_id, json!({"type":"turnInterrupted"}));
                        emit_queue(app, session_id, &proc);
                        return Ok("queued");
                    }
                } else {
                    turn.waiting.push(item);
                }
                drop(turn);
                emit_queue(app, session_id, &proc);
                start_waiting_message(app,session_id,proc);
                return Ok("queued");
            }
        }
        if turn.running {
            drop(turn);
            let item = QueuedMessage {
                id: message_id.map(str::to_owned).unwrap_or_else(|| format!("q-{}", proc.next_request.fetch_add(1, Ordering::Relaxed))),
                text: text.to_string(),
                images,
            };
            let mut turn=proc.turn.lock().unwrap();
            // Interrupting means "do this instead of what you are doing", so this message goes ahead of
            // anything already waiting rather than behind it.
            *attempted = true;
            if behavior == "interrupt" {
                turn.waiting.insert(0, item);
            } else {
                turn.waiting.push(item);
            }
            // Stopping the turn happens under the same lock that queued the message. Letting go first
            // would leave a gap in which the turn ends on its own and sends this very message — and the
            // interrupt, arriving a moment later, would kill the turn it was meant to make room for.
            let stopped = if behavior == "interrupt" {
                interrupt_locked(app, &proc, &mut turn)
            } else {
                Ok(None)
            };
            drop(turn);
            emit_queue(app, session_id, &proc);
            // The prompt is already queued even if stopping the previous turn failed.
            // An identified retry must not enqueue it again under a new identifier.
            // A Claude turn ends as it is stopped, which sends this message now.
            if let Some(end) = stopped? {
                finish_turn_end(app, session_id, proc, "interrupted", None, end);
            }
            start_waiting_message(app,session_id,proc);
            return Ok("queued");
        }
        turn.running = true;
        drop(turn);
        // A new turn retires the finished tasks the composer kept showing since the last one.
        if prune_finished_tasks(&mut proc.extras.lock().unwrap()) {
            emit_extras(app, session_id, &proc);
        }
        *attempted = true;
        if let Err(e) = dispatch(app, session_id, &proc, text, &images, message_id) {
            // A lost receipt cannot end a turn whose provider write completed successfully.
            if e.written { return Err(e.message); }
            // Nothing was written, so nothing will report a result to clear this again.
            let mut turn = proc.turn.lock().unwrap();
            turn.running = false;
            turn.started_at = None;
            drop(turn);
            // A snapshot may have observed the clock in the brief interval before the failed write.
            emit(app, session_id, json!({"type":"turnCompleted"}));
            emit_state(app, session_id, idle_turn_state(&proc));
            return Err(e.message);
        }
        Ok("sent")
    }

    /// Promote a queued message into the current turn, preserving it on native refusal.
    pub fn queue_steer(&self, app: &AppCtx, session_id: &str, id: &str) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let _action = proc.action.lock().unwrap();
        let _callbacks = proc.callbacks.read().unwrap();
        if !self.owns_process(session_id,&proc) || !proc.alive.load(Ordering::Relaxed) {
            return Err("The agent changed. Refresh the conversation before changing its queue.".into());
        }
        let item = {
            let mut turn = proc.turn.lock().unwrap();
            if !proc.ready.load(Ordering::Relaxed) || !turn.running || turn.interrupted {
                return Err("There is no running turn available to steer.".into());
            }
            let item = turn.waiting.iter().find(|item| item.id == id).cloned()
                .ok_or("This message is no longer queued.")?;
            turn.steering = true;
            item
        };
        let result = dispatch_steer(app,session_id,&proc,&item.text,&item.images,Some(&item.id));
        {
            let mut turn = proc.turn.lock().unwrap();
            turn.steering = false;
            if result.is_ok() {
                turn.waiting.retain(|item| item.id != id);
            }
        }
        emit_queue(app, session_id, &proc);
        // A completion received while awaiting acceptance deferred the next queued turn.
        start_waiting_message(app, session_id, &proc);
        release_if_idle(app, session_id, &proc);
        result
    }

    /// Drop a message that is still waiting. Its text is never sent.
    pub fn queue_remove(&self, app: &AppCtx, session_id: &str, id: &str) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let _action = proc.action.lock().unwrap();
        let _callbacks = proc.callbacks.read().unwrap();
        if !self.owns_process(session_id,&proc) || !proc.alive.load(Ordering::Relaxed) {
            return Err("The agent changed. Refresh the conversation before changing its queue.".into());
        }
        {
            let mut turn = proc.turn.lock().unwrap();
            if turn.waiting.iter().any(|item| item.id == id) {
                crate::agent::spawn_requests::cancel_queued(app, session_id, id)?;
                turn.waiting.retain(|item| item.id != id);
            }
        }
        emit_queue(app, session_id, &proc);
        Ok(())
    }

    pub fn queue_read(&self,session:&str,id:&str,revision:Option<&str>,sequence:u64) -> Result<Value,String> {
        let proc=self.get(session)?;
        let item=proc.turn.lock().unwrap().waiting.iter().find(|item|item.id==id).cloned().ok_or("cursor_expired: this message is no longer queued")?;
        let value=queue_piece(&item,revision,sequence)?;
        let queue=proc.turn.lock().unwrap();let current=queue.waiting.iter().find(|item|item.id==id).ok_or("cursor_expired: this message is no longer queued")?;
        if current.text!=item.text {
            return Err("source_changed: queued text was edited during this read".into());
        }Ok(value)
    }

    /// Rewrite a message that is still waiting. A message already sent is past editing, so an id that is
    /// no longer in the queue simply changes nothing.
    pub fn queue_update(
        &self,
        app: &AppCtx,
        session_id: &str,
        id: &str,
        text: &str,
    ) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let _action = proc.action.lock().unwrap();
        let _callbacks = proc.callbacks.read().unwrap();
        if !self.owns_process(session_id,&proc) || !proc.alive.load(Ordering::Relaxed) {
            return Err("The agent changed. Refresh the conversation before changing its queue.".into());
        }
        let previous=proc.turn.lock().unwrap().waiting.iter().find(|item|item.id==id).cloned();
        let Some(previous)=previous else {return Ok(());};
        let input=previous;
        // A delayed editor from another client must not rewrite completed execution facts.
        if input.images.is_empty() && super::shell::parse_context(&input.text).is_some() {return Ok(());}
        let item=QueuedMessage {id:id.into(),text:text.into(),images:input.images};
        let complete=item.clone();
        let mut turn=proc.turn.lock().unwrap();
        let Some(index)=turn.waiting.iter().position(|item|item.id==id) else {return Ok(());};
        crate::agent::spawn_requests::edit_queued(app,session_id,id,text,&complete.images)?;
        crate::agent::translation::forget_queued(app,session_id,id)?;
        turn.waiting[index]=item;drop(turn);
        emit_queue(app, session_id, &proc);
        Ok(())
    }

    /// Stop the turn in progress. The conversation stays open.
    pub fn interrupt(&self, app: &AppCtx, session_id: &str) -> Result<(), String> {
        self.cancel_antigravity_401_recovery(session_id);
        let proc = self.get(session_id)?;
        // Ending the turn can send the next queued message, so this is serialized with sends.
        let _action = proc.action.lock().unwrap();
        let _callbacks = proc.callbacks.read().unwrap();
        let ended = interrupt_locked(app, &proc, &mut proc.turn.lock().unwrap())?;
        if let Some(end) = ended {
            finish_turn_end(app, session_id, &proc, "interrupted", None, end);
        }
        Ok(())
    }

    /// Read the current proposal without copying the conversation timeline or launching any IO.
    pub fn pending_permission(&self,session_id: &str,request_id: &str) -> Result<Value,String> {
        self.get(session_id)?.permissions.lock().unwrap().get(request_id).cloned()
            .ok_or_else(||"That permission request is no longer waiting for an answer".into())
    }

    /// Answer a permission question. Allowing runs the tool as proposed.
    ///
    /// `updated_input` is for the tools whose answer *is* the input: AskUserQuestion carries the user's
    /// picks in its own arguments, so the view sends back an edited copy rather than the proposal. Left
    /// out, the proposal is echoed unchanged, which is how the protocol says "run exactly that".
    ///
    /// `updated_permissions` carries the standing rules the answer adopts — one of the question's own
    /// `permission_suggestions`, handed straight back. It is what turns a one-off yes into "and stop
    /// asking me about this".
    pub fn respond_permission(
        &self,
        app: &AppCtx,
        session_id: &str,
        request_id: &str,
        allow: bool,
        updated_input: Option<Value>,
        message: Option<&str>,
        updated_permissions: Option<Value>,
    ) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let _action=proc.action.lock().unwrap();
        let request = proc
            .permissions
            .lock()
            .unwrap()
            .get(request_id)
            .cloned()
            .ok_or("That permission request is no longer waiting for an answer")?;
        if proc.kind == SessionKind::Codex && request["asyncQuestion"] == true {
            // This is a delivered message, not a server request. Leave the card pending on failure.
            if allow {
                if let Some(text) = codex::async_answer(&request, updated_input.as_ref())? {
                    self.send_locked(app, session_id, &proc, &text, Vec::new(), "steer", None, &mut false)?;
                }
            }
            proc.permissions.lock().unwrap().remove(request_id);
            emit_permission_resolved(app, session_id, request_id);
            let running = proc.turn.lock().unwrap().running;
            emit_state(app, session_id, codex::question_state(&proc, running));
            release_if_idle(app, session_id, &proc);
            return Ok(());
        }
        if proc.kind.uses_opencode() {
            let remember = updated_permissions
                .as_ref()
                .and_then(Value::as_array)
                .is_some_and(|values| {
                    values.iter().any(|value| {
                        value.get("type").and_then(Value::as_str) == Some("opencodeAlways")
                    })
                });
            return opencode::respond(
                app,
                session_id,
                &proc,
                request_id,
                &request,
                allow,
                updated_input.as_ref(),
                remember,
            );
        }
        if proc.kind == SessionKind::Omp {
            return pi::respond_extension_ui(
                app,
                session_id,
                &proc,
                request_id,
                allow,
                updated_input.as_ref(),
            );
        }
        if proc.kind == SessionKind::Zcode {
            return zcode::respond(app, session_id, &proc, request_id, &request, allow,
                updated_input.as_ref(), message, updated_permissions.as_ref());
        }
        if acp_protocol::supported(proc.kind) {
            return acp::respond(
                app,
                session_id,
                &proc,
                request_id,
                allow,
                updated_input.as_ref(),
                message,
                updated_permissions.as_ref(),
            );
        }
        // Claim the request so a late answer from another client is refused, and put it back when this
        // answer could not be delivered, so the person can answer again.
        let claimed=proc.permissions.lock().unwrap().remove(request_id)
            .ok_or("That permission request is no longer waiting for an answer")?;
        let result=(|| -> Result<(),String> {
            if proc.kind == SessionKind::Codex {
                // The rule the card adopted, if any, travels inside `updated_permissions`; the wire module
                // turns it into the matching native decision.
                proc.write(&codex_protocol::permission_response(
                    &request,
                    allow,
                    updated_input.as_ref(),
                    updated_permissions.as_ref(),
                    message,
                ))?;
                proc.permissions.lock().unwrap().remove(request_id);
                if request.get("_codexMethod").and_then(Value::as_str).is_some_and(|m| m.ends_with("requestUserInput")) {
                    let input = updated_input.unwrap_or_else(|| {
                        request.get("input").cloned().unwrap_or(Value::Null)
                    });
                    proc.timeline.lock().unwrap().upsert(ChatRow::Tool {
                        id: request
                            .get("_codexItemId")
                            .and_then(Value::as_str)
                            .unwrap_or(request_id)
                            .to_string(),
                        name: "AskUserQuestion".to_string(),
                        input,
                        output: Some(if allow { "Answered" } else { "Declined" }.to_string()),
                        is_error: !allow,
                        status: if allow { "completed" } else { "failed" },
                        subagent: None,
                        children: Vec::new(),
                    });
                }
                emit_permission_resolved(app, session_id, request_id);
                emit_state(app, session_id, codex::question_state(&proc, true));
                return Ok(());
            }
            if request.get("subtype").and_then(Value::as_str) == Some("elicitation") {
                // An MCP server asked the person something. "cancel" is the third answer the protocol knows:
                // neither the form filled in nor a refusal, just closing the dialog.
                let action = if allow {
                    "accept"
                } else if message == Some("cancel") {
                    "cancel"
                } else {
                    "decline"
                };
                proc.write(&protocol::elicitation_response(request_id, action, updated_input))?;
                proc.permissions.lock().unwrap().remove(request_id);
                emit_permission_resolved(app, session_id, request_id);
                emit_state(app, session_id, AgentState::Working);
                return Ok(());
            }
            let input = updated_input.unwrap_or_else(|| request.get("input").cloned().unwrap_or(Value::Null));
            proc.write(&protocol::permission_response(request_id,allow,input,message,updated_permissions))?;
            proc.permissions.lock().unwrap().remove(request_id);
            emit_permission_resolved(app, session_id, request_id);
            emit_state(app, session_id, AgentState::Working);
            Ok(())
        })();
        if result.is_err() {proc.permissions.lock().unwrap().insert(request_id.to_string(),claimed);}
        result
    }

    /// Save Codex permissions for its next turn; other agents can apply their modes immediately.
    pub fn set_mode(&self, app: &AppCtx, session_id: &str, mode: &str) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let valid = crate::agent::permission_catalog::modes(proc.kind).contains(&mode);
        if !valid {
            return Err(format!("{} does not support chat mode {mode}", proc.kind.as_str()));
        }
        let _change = proc.settings_change.lock().unwrap();
        self.check_permission_restart(session_id)?;
        // A Claude process launched without the bypass capability refuses the control request. That is
        // knowable before asking, so report the restart the UI should offer right away instead of waiting
        // out the request timeout for a rejection that already has an answer.
        if proc.kind == SessionKind::Claude && mode == "bypassPermissions" && !proc.bypass_capable {
            return Err(permission_restart::restart_required(&proc));
        }
        if proc.kind == SessionKind::Claude {
            proc.request_and_wait("set_permission_mode", |id| {
                protocol::control_request(id, protocol::set_permission_mode(mode))
            }).map_err(|error| permission_restart::mode_error(&proc, mode, error))?;
        }
        *proc.mode.lock().unwrap() = mode.to_string();
        proc.permission_confirmed.store(true, Ordering::Relaxed);
        if proc.kind == SessionKind::Codex {
            return Ok(());
        }
        if proc.kind.uses_opencode() {
            // Nothing to tell the server: the engine answers its questions itself in bypass, starting
            // with the ones already waiting.
            if mode == "bypassPermissions" {
                opencode::approve_pending(app, session_id, &proc);
            }
            return Ok(());
        }
        if proc.kind == SessionKind::Omp {
            // OMP's approval policy is fixed at launch, so bypass is honoured by answering the engine's
            // extension dialogs itself from now on, including any already waiting.
            if mode == "bypassPermissions" {
                pi::approve_pending(app, session_id, &proc);
            }
            return Ok(());
        }
        if proc.kind == SessionKind::Zcode {
            // The mode travels with every message; approvals already waiting are let through here.
            if mode == "bypassPermissions" {
                zcode::approve_pending(app, session_id, &proc);
            }
            return Ok(());
        }
        if acp_protocol::supported(proc.kind) {
            if proc.kind == SessionKind::Antigravity {
                if proc.ready.load(Ordering::Relaxed) {
                    acp::sync_antigravity_permission(&proc, mode)?;
                } else {
                    let acp_mode = antigravity_protocol::acp_mode_for_permission(mode);
                    proc.acp.lock().unwrap().desired_mode = Some(acp_mode.to_string());
                    *proc.collaboration_mode.lock().unwrap() = Some(acp_mode.to_string());
                }
            } else if proc.kind == SessionKind::Kimi {
                if proc.ready.load(Ordering::Relaxed) {
                    acp::sync_kimi_permission(&proc, mode)?;
                } else {
                    let acp_mode = acp_protocol::kimi_acp_mode_for_permission(mode);
                    proc.acp.lock().unwrap().desired_mode = Some(acp_mode.to_string());
                    *proc.collaboration_mode.lock().unwrap() = Some(acp_mode.to_string());
                }
            }
            // ACP leaves approvals to the client, which answers them itself in bypass from now on.
            if mode == "bypassPermissions" {
                acp::approve_pending(app, session_id, &proc);
            }
            return Ok(());
        }
        Ok(())
    }

    /// Handle an Antigravity `Stop` hook HTTP callback for an active chat session.
    pub fn handle_antigravity_stop(&self, app: &AppCtx, session_id: &str, body: &str) -> String {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned();
        let Some(proc) = proc else {
            return r#"{"decision":"allow"}"#.to_string();
        };
        if proc.kind != SessionKind::Antigravity || !proc.alive.load(Ordering::Relaxed) {
            return r#"{"decision":"allow"}"#.to_string();
        }
        acp::handle_stop_hook(app, session_id, &proc, body)
    }

    /// Selected policy and independently confirmed runtime policy, without serializing the timeline.
    pub fn permission_state(&self, session_id: &str) -> Option<(String, Option<String>)> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if !proc.alive.load(Ordering::Relaxed) { return None; }
        let selected = proc.mode.lock().unwrap().clone();
        let current = if proc.kind == SessionKind::Codex {
            proc.codex_permission_state.lock().unwrap().applied.clone()
        } else if proc.permission_confirmed.load(Ordering::Relaxed) {
            Some(selected.clone())
        } else { None };
        Some((selected, current))
    }

    pub fn pending_permission_mode(&self, session_id: &str) -> Option<PendingPermissionMode> {
        self.sessions.lock().unwrap().get(session_id).and_then(|proc| proc.permission_modes().1)
    }

    /// Change how Codex collaborates on subsequent turns, or which OpenCode agent answers them, without
    /// changing filesystem permissions.
    pub fn set_collaboration_mode(
        &self,
        app: &AppCtx,
        session_id: &str,
        mode: &str,
    ) -> Result<(), String> {
        let proc = self.get(session_id)?;
        if proc.kind == SessionKind::Antigravity
            || (proc.kind != SessionKind::Codex
                && !proc.kind.uses_opencode()
                && !acp_protocol::supported(proc.kind))
        {
            return Err(format!(
                "{} does not support collaboration modes",
                proc.kind.as_str()
            ));
        }
        let supported = proc.collaboration_modes.lock().unwrap();
        if !supported.iter().any(|preset| preset.mode == mode) {
            return Err(match proc.kind {
                kind if kind.uses_opencode() => format!("OpenCode has no agent named {mode}"),
                SessionKind::Codex => format!("Codex app-server does not support collaboration mode {mode}"),
                kind => format!("{} has no mode named {mode}", acp_protocol::label(kind)),
            });
        }
        drop(supported);
        // An ACP session switches at once once ready, or carries the choice through its handshake.
        if acp_protocol::supported(proc.kind) {
            if proc.ready.load(Ordering::Relaxed) {
                acp::set_mode(&proc, mode)?;
            } else {
                proc.acp.lock().unwrap().desired_mode = Some(mode.to_string());
            }
        }
        *proc.collaboration_mode.lock().unwrap() = Some(mode.to_string());
        emit(
            app,
            session_id,
            json!({"type":"collaborationModeChanged","mode":mode}),
        );
        Ok(())
    }

    /// Persist OpenCode's native settings before its terminal interface resumes the conversation.
    pub fn prepare_terminal(&self, session_id: &str, selection: &crate::agent::session_settings::Selection) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let deadline = std::time::Instant::now() + Duration::from_secs(30);
        while !proc.ready.load(Ordering::Relaxed) {
            if !proc.alive.load(Ordering::Relaxed) || std::time::Instant::now() >= deadline {
                return Err("OpenCode did not become ready to transfer its model settings".into());
            }
            std::thread::sleep(Duration::from_millis(50));
        }
        opencode::prepare_terminal(&proc, selection)
    }

    /// Commit launch-only settings while no submission can race the process release.
    pub fn update_launch_settings<T>(&self, app: &AppCtx, session_id: &str,
        apply: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned();
        let Some(proc) = proc else { return apply(); };
        let _action = proc.action.lock().unwrap();
        if !proc.alive.load(Ordering::Relaxed) { return apply(); }
        let turn = proc.turn.lock().unwrap();
        if turn.running || !turn.waiting.is_empty() || proc.shell_running.load(Ordering::Relaxed)
            || crate::security::session_active(session_id) || crate::agent::plan_execute::active(app, session_id) {
            return Err("Wait for the agent to finish before changing its launch settings".into());
        }
        let value = apply()?;
        release_process(app, session_id, &proc);
        Ok(value)
    }

    /// Change the model of the running conversation. `None` restores the default.
    pub fn set_model(&self, session_id: &str, model: Option<&str>) -> Result<(), String> {
        self.set_model_inner(None, session_id, model)
    }

    /// Change the model of the running conversation, restarting an idle Antigravity process when a
    /// newly discovered model is unknown to the older process.
    pub fn set_model_with_app(
        &self,
        app: &AppCtx,
        session_id: &str,
        model: Option<&str>,
    ) -> Result<(), String> {
        self.set_model_inner(Some(app), session_id, model)
    }

    fn set_model_inner(
        &self,
        app: Option<&AppCtx>,
        session_id: &str,
        model: Option<&str>,
    ) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let model = if proc.kind == SessionKind::Claude {
            model.map(crate::agent::claude_models::normalize_id)
        } else {
            model
        };
        let _change = proc.settings_change.lock().unwrap();
        if proc.kind == SessionKind::Claude {
            proc.request_and_wait("set_model", |id| {
                protocol::control_request(id, protocol::set_model(model))
            })?;
        } else if matches!(proc.kind, SessionKind::Pi | SessionKind::Omp) {
            if let Some(model) = model {
                pi::set_model(&proc, model)?;
            }
        } else if acp_protocol::supported(proc.kind) {
            if let Some(model) = model {
                if proc.ready.load(Ordering::Relaxed) {
                    if let Err(err) = acp::set_model(&proc, model) {
                        if let Some(app) = app.filter(|ctx| {
                            proc.kind == SessionKind::Antigravity
                                && err.contains("Unknown model ID")
                                && crate::agent::antigravity_models::cached(ctx)
                                    .iter()
                                    .any(|entry| entry.id == model)
                        }) {
                            // Keep lock acquisition order consistent with `restart_claude_bypass_inner`:
                            // `action` before `settings_change` before `turn`.
                            drop(_change);
                            let _action = proc.action.lock().unwrap();
                            let _change = proc.settings_change.lock().unwrap();
                            let turn = proc.turn.lock().unwrap();
                            if turn.running
                                || !turn.waiting.is_empty()
                                || proc.shell_running.load(Ordering::Relaxed)
                                || crate::security::session_active(session_id)
                                || crate::agent::plan_execute::active(app, session_id)
                            {
                                return Err(
                                    "Wait for the agent to finish before switching to this newly added model"
                                        .into(),
                                );
                            }
                            *proc.model.lock().unwrap() = Some(model.to_string());
                            release_process(app, session_id, &proc);
                            return Ok(());
                        }
                        return Err(err);
                    }
                }
            }
        }
        *proc.model.lock().unwrap() = model.map(str::to_string);
        Ok(())
    }

    /// Change reasoning effort. Codex applies it to the next turn; Claude exposes it as a slash command.
    pub fn set_effort(
        &self,
        app: &AppCtx,
        session_id: &str,
        effort: Option<&str>,
    ) -> Result<(), String> {
        let proc = self.get(session_id)?;
        // Automatic effort removes the override; an empty string is not a provider effort level.
        let effort = effort.map(str::trim).filter(|value| !value.is_empty());
        let previous = std::mem::replace(
            &mut *proc.effort.lock().unwrap(),
            effort.map(str::to_string),
        );
        let was_off = previous.as_deref() == Some(protocol::THINKING_OFF);
        if proc.kind == SessionKind::Claude {
            // "off" is a cap of zero thinking tokens rather than a level; a level chosen after it lifts
            // the cap first, or the level would apply to thinking the model is still forbidden to do.
            if effort == Some(protocol::THINKING_OFF) {
                let id = proc.request_id("set_max_thinking_tokens");
                proc.write(&protocol::control_request(&id, protocol::set_max_thinking_tokens(Some(0))))?;
                return Ok(());
            }
            if was_off {
                let id = proc.request_id("set_max_thinking_tokens");
                proc.write(&protocol::control_request(&id, protocol::set_max_thinking_tokens(None)))?;
            }
            self.send(app, session_id, &format!("/effort {}", effort.unwrap_or("auto")), Vec::new(), "queue")?;
        } else if matches!(proc.kind, SessionKind::Pi | SessionKind::Omp) {
            // Pi and OMP expose the reasoning level as a first-class command rather than a slash command.
            if let Some(level) = effort {
                pi::set_effort(&proc, level)?;
            }
        } else if acp_protocol::supported(proc.kind) {
            if let Some(level) = effort {
                if proc.ready.load(Ordering::Relaxed) {
                    if let Err(error) = acp::set_effort(&proc, level) {
                        *proc.effort.lock().unwrap() = previous;
                        return Err(error);
                    }
                }
            }
        }
        Ok(())
    }

    /// Choose the Codex service tier — `fast`, or another id its model catalogue lists — for subsequent
    /// turns. None returns to the tier the thread was opened with.
    pub fn set_service_tier(&self, session_id: &str, tier: Option<&str>) -> Result<(), String> {
        let proc = self.codex(session_id)?;
        *proc.service_tier.lock().unwrap() = tier.map(str::trim).filter(|t| !t.is_empty()).map(str::to_string);
        Ok(())
    }

    /// Choose how Codex speaks on subsequent turns: `none`, `friendly` or `pragmatic`.
    pub fn set_personality(&self, session_id: &str, personality: Option<&str>) -> Result<(), String> {
        let proc = self.codex(session_id)?;
        let personality = personality.map(str::trim).filter(|p| !p.is_empty());
        if personality.is_some_and(|p| !matches!(p, "none" | "friendly" | "pragmatic")) {
            return Err(format!("Codex does not know the personality {}", personality.unwrap_or("")));
        }
        *proc.personality.lock().unwrap() = personality.map(str::to_string);
        Ok(())
    }

    fn account_process(&self, session_id: &str) -> Result<Arc<ChatProcess>, String> {
        let proc = self.get(session_id)?;
        if !matches!(proc.kind, SessionKind::Claude | SessionKind::Codex | SessionKind::Zcode | SessionKind::Antigravity) {
            return Err("Account operations require a Claude, Codex, ZCode or Antigravity conversation.".into());
        }
        if proc.kind == SessionKind::Codex {
            for _ in 0..500 {
                if proc.codex_initialized.load(Ordering::Relaxed) || !proc.alive.load(Ordering::Relaxed) { break; }
                std::thread::sleep(Duration::from_millis(20));
            }
        } else if proc.kind == SessionKind::Antigravity {
            for _ in 0..500 {
                if proc.acp.lock().unwrap().initialized || !proc.alive.load(Ordering::Relaxed) { break; }
                std::thread::sleep(Duration::from_millis(20));
            }
        }
        Ok(proc)
    }

    /// Whether the session's agent is installed and signed in. Runs commands, so it stays off the UI thread.
    pub fn agent_readiness(&self, app: &AppCtx, session_id: &str) -> Result<auth::readiness::AgentReadiness, String> {
        auth::readiness::check(app, session_id)
    }

    /// `provider` picks ZCode's account provider (`zai` or `bigmodel`); the other agents have one each.
    pub fn auth_start(&self, app: &AppCtx, session_id: &str, provider: Option<&str>) -> Result<(), String> {
        let _change = self.auth_change.lock().unwrap();
        let proc = self.account_process(session_id)?;
        let _action = proc.action.lock().unwrap();
        if self.sessions.lock().unwrap().iter().any(|(id, other)| id != session_id && other.kind == proc.kind && auth::active(other)) {
            return Err("An account operation for this provider is already in progress in another conversation.".into());
        }
        match proc.kind {
            SessionKind::Antigravity => auth::antigravity::start(app, session_id, &proc),
            SessionKind::Claude => auth::claude::start(app, session_id, &proc),
            SessionKind::Zcode => auth::zcode::start(app, session_id, &proc, provider),
            _ => auth::start(app, session_id, &proc),
        }
    }

    pub fn auth_logout(&self, app: &AppCtx, session_id: &str) -> Result<(), String> {
        let _change = self.auth_change.lock().unwrap();
        let proc = self.account_process(session_id)?;
        let _action = proc.action.lock().unwrap();
        if self.sessions.lock().unwrap().iter().any(|(id, other)| id != session_id && other.kind == proc.kind && auth::active(other)) {
            return Err("An account operation for this provider is already in progress in another conversation.".into());
        }
        match proc.kind {
            SessionKind::Antigravity => auth::antigravity::logout(app, session_id, &proc),
            SessionKind::Claude => auth::claude::logout(app, session_id, &proc),
            SessionKind::Zcode => auth::zcode::logout(app, session_id, &proc),
            _ => auth::logout(app, session_id, &proc),
        }
    }

    pub fn auth_cancel(&self, app: &AppCtx, session_id: &str) -> Result<(), String> {
        let proc = self.account_process(session_id)?;
        let _action = proc.action.lock().unwrap();
        match proc.kind {
            SessionKind::Antigravity => auth::antigravity::cancel(app, session_id, &proc),
            SessionKind::Claude => auth::claude::cancel(app, session_id, &proc),
            SessionKind::Zcode => auth::zcode::cancel(app, session_id, &proc),
            _ => auth::cancel(app, session_id, &proc),
        }
    }

    pub fn auth_submit(&self, app: &AppCtx, session_id: &str, code: &str) -> Result<(), String> {
        let proc = self.account_process(session_id)?;
        let _action = proc.action.lock().unwrap();
        match proc.kind {
            SessionKind::Claude => auth::claude::submit(app, session_id, &proc, code),
            SessionKind::Antigravity => auth::antigravity::submit(app, session_id, &proc, code),
            _ => Err("Authorization code submission is not supported for this agent.".into()),
        }
    }

    /// `/compact`: ask the agent to summarize the conversation now, with optional custom instructions.
    pub fn compact(&self, session_id: &str, instructions: Option<&str>) -> Result<(), String> {
        let proc = self.get(session_id)?;
        let _action = proc.action.lock().unwrap();
        match proc.kind {
            SessionKind::Codex => codex::compact(&proc),
            SessionKind::Pi | SessionKind::Omp => pi::compact(&proc),
            SessionKind::Zcode => zcode::compact(&proc, instructions),
            other => Err(format!(
                "{} does not support manual compaction",
                other.as_str()
            )),
        }
    }

    /// `/review`: run Codex's code review on the working tree, a branch, a commit, or free-form instructions.
    pub fn review(&self, app: &AppCtx, session_id: &str, args: &str) -> Result<(), String> {
        let proc = self.codex(session_id)?;
        codex::review(app, session_id, &proc, args)
    }

    fn codex(&self, session_id: &str) -> Result<Arc<ChatProcess>, String> {
        let proc = self.get(session_id)?;
        if proc.kind != SessionKind::Codex {
            return Err("This action is available only for Codex conversations".to_string());
        }
        Ok(proc)
    }

    /// Switch fast mode for this process (Claude via flag settings, Cursor via ACP `fast` config option).
    pub fn set_fast_mode(&self, app: &AppCtx, session_id: &str, enabled: bool) -> Result<(), String> {
        let proc = self.get(session_id)?;
        if proc.kind == SessionKind::Cursor {
            return acp::set_fast_mode(app, session_id, &proc, enabled);
        }
        if proc.kind != SessionKind::Claude {
            return Err("Fast mode is available only for Claude and Cursor conversations".to_string());
        }
        proc.request_and_wait("apply_flag_settings", |id| {
            protocol::control_request(id, protocol::apply_flag_settings(json!({"fastMode":enabled})))
        })?;
        proc.extras.lock().unwrap().fast_mode = enabled;
        emit_extras(app, session_id, &proc);
        Ok(())
    }

    /// Attach or detach Claude in Chrome on the running Claude process. The conversation continues; the
    /// tools appear or disappear from the next request the agent makes.
    pub fn set_chrome(&self, session_id: &str, enabled: bool) -> Result<(), String> {
        let proc = self.claude(session_id)?;
        let servers = protocol::chrome_servers(&proc.bin, enabled);
        let response = proc.request_and_wait("mcp_set_servers", |id| {
            protocol::control_request(id, protocol::mcp_set_servers(servers))
        })?;
        match mcp_set_servers_error(&response) {
            Some(message) => Err(message),
            None => Ok(()),
        }
    }

    /// The MCP servers this Claude process knows, each with its connection state and tools.
    pub fn mcp_status(&self, session_id: &str) -> Result<Value, String> {
        let proc = self.get(session_id)?;
        if proc.kind == SessionKind::Codex { return codex::mcp_status(&proc); }
        let proc = self.claude(session_id)?;
        proc.request_and_wait("mcp_status", |id| protocol::control_request(id, protocol::mcp_status()))
    }

    pub fn mcp_toggle(&self, session_id: &str, server: &str, enabled: bool) -> Result<Value, String> {
        let proc = self.get(session_id)?;
        if proc.kind == SessionKind::Codex { return codex::mcp_toggle(&proc, server, enabled); }
        let proc = self.claude(session_id)?;
        proc.request_and_wait("mcp_toggle", |id| {
            protocol::control_request(id, protocol::mcp_toggle(server, enabled))
        })?;
        proc.request_and_wait("mcp_status", |id| protocol::control_request(id, protocol::mcp_status()))
    }

    pub fn mcp_reconnect(&self, session_id: &str, server: &str) -> Result<Value, String> {
        let proc = self.get(session_id)?;
        if proc.kind == SessionKind::Codex { return codex::mcp_reconnect(&proc, server); }
        let proc = self.claude(session_id)?;
        proc.request_and_wait("mcp_reconnect", |id| {
            protocol::control_request(id, protocol::mcp_reconnect(server))
        })?;
        proc.request_and_wait("mcp_status", |id| protocol::control_request(id, protocol::mcp_status()))
    }

    /// Stop one background task. The agent reports the new task set on its own afterwards.
    pub fn stop_task(&self, app: &AppCtx, session_id: &str, task_id: &str) -> Result<(), String> {
        let proc = self.get(session_id)?;
        if proc.kind.uses_opencode() {
            return opencode::stop_task(app, session_id, &proc, task_id);
        }
        if proc.kind == SessionKind::Grok {
            return acp::stop_grok_task(app, session_id, &proc, task_id);
        }
        let proc = self.claude(session_id)?;
        proc.request_and_wait("stop_task", |id| protocol::control_request(id, protocol::stop_task(task_id)))?;
        Ok(())
    }

    /// Whether the session's agent still has background work that will wake it when it reports back.
    pub fn background_pending(&self, session_id: &str) -> bool {
        self.get(session_id).is_ok_and(|proc| background_pending(&proc.turn.lock().unwrap()))
    }

    /// Move every foreground task to the background so the turn continues without waiting on them.
    pub fn background_tasks(&self, app: &AppCtx, session_id: &str) -> Result<(), String> {
        let proc = self.get(session_id)?;
        if proc.kind.uses_opencode() {
            return opencode::background(app, session_id, &proc);
        }
        let proc = self.claude(session_id)?;
        proc.request_and_wait("background_tasks", |id| {
            protocol::control_request(id, protocol::background_tasks())
        })?;
        Ok(())
    }

    /// The live provider catalogue, or None when no process owns this session.
    pub fn live_commands(&self, session_id: &str) -> Option<Vec<Value>> {
        let proc = self.get(session_id).ok()?;
        if !proc.alive.load(Ordering::Relaxed) { return None; }
        let commands = proc.commands.lock().unwrap().clone();
        Some(commands)
    }

    /// The catalogue the running Claude process reported, or None before it has answered.
    pub fn live_claude_models(&self, session_id: &str) -> Option<Vec<crate::agent::claude_models::ClaudeModel>> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if proc.kind != SessionKind::Claude {
            return None;
        }
        let list = proc.claude_models.lock().unwrap().clone();
        (!list.is_empty()).then(|| crate::agent::claude_models::with_report(&proc.bin, &list))
    }

    /// Use the session's own provider configuration and account when a Codex process is alive.
    /// A live query failure must remain visible instead of launching a differently configured peer.
    pub fn live_codex_models(&self, session_id: &str) -> Option<Result<Vec<crate::agent::codex_models::CodexModel>, String>> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if proc.kind != SessionKind::Codex || !proc.alive.load(Ordering::Relaxed) { return None; }
        if !proc.codex_initialized.load(Ordering::Relaxed) {
            return Some(Err("Codex is still starting. Please retry when the session is ready.".into()));
        }
        Some(proc.request_and_wait("model_list", |id| {
            json!({"id":id,"method":"model/list","params":{}})
        }).map(|result| crate::agent::codex_models::parse_models(&result)))
    }

    /// Add a measured stream rate when this process observed matching output and usage events.
    pub fn enrich_turn_stats(&self, session_id: &str, stats: &mut crate::agent::transcript::TurnStats) {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned();
        if let Some(proc) = proc {
            // Only a measured live stream overrides the value the recording already produced; an idle
            // process must not clear a rate the store can still provide (OpenCode computes its own).
            if let Some(rate) = proc.extras.lock().unwrap().generation.rate() {
                stats.generation_tokens_per_second = Some(rate);
            }
        }
    }

    /// The context window the running agent reports for a model, for the Pi and OMP Info panel.
    ///
    /// Neither agent records the window in its session file, and the catalogue it caches on disk can lag
    /// behind the one the CLI itself answers with, so a live process is the better source while it lasts.
    pub fn model_context_window(&self, session_id: &str, model: &str) -> Option<u64> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if !matches!(proc.kind, SessionKind::Pi | SessionKind::Omp) {
            return None;
        }
        pi::chat_models(&proc)
            .into_iter()
            .find(|entry| entry.get("id").and_then(Value::as_str) == Some(model))
            .and_then(|entry| entry.get("contextWindow").and_then(Value::as_u64))
            .filter(|window| *window > 0)
    }

    /// Model and context usage from the running Claude, Codex or ZCode process, for the Info panel.
    pub fn context_info(&self, session_id: &str) -> Option<crate::agent::transcript::AgentContextInfo> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        // Codex reports the same two numbers through `thread/tokenUsage/updated`, and ZCode through its
        // conversation's `usage` state, into the same fields. OpenCode-backed kinds read their store instead.
        if !matches!(proc.kind, SessionKind::Claude | SessionKind::Codex | SessionKind::Zcode) {
            return None;
        }
        let extras = proc.extras.lock().unwrap().clone();
        // Codex token-usage notifications omit the model; the session stores it separately. ZCode's model id
        // is `<provider>/<model>`, and the panel names the model alone, as ZCode's own store records it.
        let model = extras.usage_model.clone()
            .or_else(|| proc.model.lock().unwrap().clone())
            .map(|model| match proc.kind {
                SessionKind::Zcode => model.split_once('/').map_or(model.clone(), |(_, name)| name.to_string()),
                _ => model,
            });
        if let Some(usage) = &extras.context_usage {
            let limit = usage.get("maxTokens").and_then(Value::as_u64)?;
            return Some(crate::agent::transcript::AgentContextInfo {
                model: usage
                    .get("model")
                    .and_then(Value::as_str)
                    .filter(|m| !m.is_empty())
                    .map(str::to_string)
                    .or(model),
                context_tokens: usage.get("totalTokens").and_then(Value::as_u64),
                context_limit: limit,
                current_tool: None,
            });
        }
        let limit = extras.context_window?;
        Some(crate::agent::transcript::AgentContextInfo {
            model,
            context_tokens: extras.context_tokens,
            context_limit: limit,
            current_tool: None,
        })
    }

    fn claude(&self, session_id: &str) -> Result<Arc<ChatProcess>, String> {
        let proc = self.get(session_id)?;
        if proc.kind != SessionKind::Claude {
            return Err("This action is available only for Claude conversations".to_string());
        }
        Ok(proc)
    }

    /// Everything a client needs to render the conversation from scratch.
    pub fn row_detail(&self, session_id: &str, row_id: &str, epoch: Option<u64>) -> Result<Value, String> {
        let proc = self.get(session_id)?;
        if epoch.is_some_and(|value| value != proc.started_at) { return Err("Chat history changed; synchronize the conversation again".into()); }
        let timeline = proc.timeline.lock().unwrap();
        let row = find_row(&timeline.rows, row_id).ok_or("Chat row is no longer available")?;
        bounded_detail_row(row)
    }

    /// The launch cut and the count of live rows already dropped from memory, for a running
    /// conversation whose earlier rows are history pages. Pure memory read.
    pub fn paged_history(&self,session:&str) -> Option<crate::agent::history_store::live_view::Live> {
        let proc=self.get(session).ok()?;
        if !proc.history_paged.load(Ordering::Relaxed) {return None;}
        let cut=proc.history_cut.clone()?;
        Some(crate::agent::history_store::live_view::Live {cut,dropped:0,row_protocol:1})
    }

    /// Retained live rows following `after`, or from the first retained row, oldest first within the
    /// page byte budget. Paging forward out of history continues here. Pure memory read.
    pub fn timeline_after(&self,session:&str,after:Option<&str>) -> Option<Value> {
        let proc=self.get(session).ok()?;
        let timeline=proc.timeline.lock().unwrap();
        let start=match after {Some(id)=>*timeline.at.get(id)?+1,None=>0};
        let end=(start+SNAPSHOT_PAGE_ROWS).min(timeline.rows.len());
        let mut rows=Vec::new();let mut positions=serde_json::Map::new();
        for (offset,row) in timeline.rows[start..end].iter().enumerate() {
            positions.insert(row.id().into(),json!(start+offset));
            rows.push(snapshot_row(row));
        }
        let has_newer=start+rows.len()<timeline.rows.len();
        Some(json!({"rows":rows,"positions":positions,"hasNewer":has_newer,"rowsRevision":timeline.revision}))
    }

    pub fn decorate_runtime_snapshot(&self,session:&str,value:&mut Value) {
        let Ok(proc)=self.get(session) else {return;};
        if proc.protocol_version()!=2 {return;}
        value["protocolVersion"]=json!(2);
    }

    /// The command a background shell task runs and the tail of what it has printed so far.
    ///
    /// The output path is never taken from the client: it comes from the task's final frame or from the
    /// launching tool's result, and must name this task's own `tasks/<task_id>.output` file.
    pub fn task_output(&self, session_id: &str, task_id: &str) -> Result<TaskOutput, String> {
        let proc = self.get(session_id)?;
        if proc.kind.uses_opencode() {
            return opencode::task_output(&proc, task_id);
        }
        if proc.kind == SessionKind::Antigravity {
            return antigravity_tasks::task_output(&proc, task_id);
        }
        if proc.kind == SessionKind::Grok {
            return acp::grok_task_output(&proc, task_id);
        }
        let proc = self.claude(session_id)?;
        let (tool_use_id, output_file) = {
            let extras = proc.extras.lock().unwrap();
            let task = extras.background_tasks.iter().find(|task| task.task_id == task_id)
                .ok_or("Background task is no longer available")?;
            (task.tool_use_id.clone(), task.output_file.clone())
        };
        let (command, announced) = match tool_use_id {
            Some(id) => {
                let timeline = proc.timeline.lock().unwrap();
                match find_row(&timeline.rows, &id) {
                    Some(ChatRow::Tool { input, output, .. }) => (
                        input.get("command").and_then(Value::as_str).map(str::to_string),
                        output.as_deref().and_then(announced_output_path),
                    ),
                    _ => (None, None),
                }
            }
            None => (None, None),
        };
        let path = output_file.filter(|path| !path.is_empty()).or(announced)
            .filter(|path| is_task_output_path(path, task_id));
        let (output, truncated) = match path.as_deref().map(read_tail) {
            Some(Ok((text, truncated))) => (Some(text), truncated),
            _ => (None, false),
        };
        Ok(TaskOutput { command, output, truncated })
    }

    /// Whether the running agent accepts images in a prompt. None when no peer is running or it has not
    /// answered its handshake yet.
    pub fn image_support(&self, session_id: &str) -> Option<bool> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        if !acp_protocol::supported(proc.kind) { return None; }
        let state = proc.acp.lock().unwrap();
        state.images_known.then_some(state.images)
    }

    /// A running peer retains its startup version; None means there is no live peer.
    pub fn agent_version(&self, session_id: &str) -> Option<Option<String>> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned()?;
        proc.alive.load(Ordering::Relaxed).then(||proc.version.clone())
    }

    pub fn snapshot(&self, session_id: &str) -> ChatSnapshot {
        self.snapshot_window(session_id, None)
    }

    pub fn snapshot_window(&self, session_id: &str, window: Option<&ChatWindow>) -> ChatSnapshot {
        let Some(proc) = self.sessions.lock().unwrap().get(session_id).cloned() else {
            return ChatSnapshot {
                prompt_suggestion: None,
                user_messages: Some(Vec::new()),
                positions: HashMap::new(), page_kind: if window.is_some_and(|w|w.control_only) {"control"} else {"full"}, has_more: false, total_rows: 0,
                submission_receipts: true,
                rows_revision: 0,
                queue_revision: 0,
                rewind_scopes: Vec::new(),
                running: false,
                rows: Vec::new(),
                queue: Vec::new(),
                permissions: Vec::new(),
                delegated_permissions: Vec::new(),
                commands: Vec::new(),
                config_keys: Vec::new(),
                agent_session_id: None,
                model: None,
                effort: None,
                images: None,
                selection: None,
                mode: None,
                pending_permission_mode: None,
                collaboration_mode: None,
                collaboration_modes: Vec::new(),
                service_tier: None,
                personality: None,
                chrome: None,
                auto_continue: super::auto_continue::waiting(session_id),
                pid: None,
                started_at: None,
                turn_started_at: None,
                extras: ClaudeExtras::default(),
            };
        };
        // Read every field into a local first: building the struct inline would keep the lock guards alive
        // past the point where `proc` itself is dropped.
        let running = proc.alive.load(Ordering::Relaxed);
        let (rows, positions, rows_revision, page_kind, has_more, total_rows, user_messages) = {
            let mut timeline = proc.timeline.lock().unwrap();
            if window.is_some_and(|w|w.control_only) {
                (Vec::new(), HashMap::new(), timeline.revision, "control", false, timeline.rows.len(), None)
            } else {
            timeline.revision += 1;
            let total = timeline.rows.len();
            let mut start = 0;
            let mut end = total;
            let mut kind = "full";
            let mut delta = None;
            if let Some(window) = window {
                kind = "recent";
                if window.epoch == Some(proc.started_at) {
                    if let Some(before) = &window.before {
                        if let Some(index) = timeline.at.get(before) { end = *index; kind = "history"; }
                    } else if let Some(since) = window.since {
                        if since >= timeline.reset_revision && since <= timeline.revision {
                            delta = Some(since); kind = "delta";
                        }
                    }
                }
                start = bounded_window_start(&timeline.rows, end);
            }
            // A client away for a long time can owe more rows than one response carries. It gets the
            // recent window instead, which replaces its stale copy; older rows stay reachable by paging.
            let changed = delta.and_then(|since| {
                let from = window.and_then(|w| w.from.as_ref()).and_then(|id| timeline.at.get(id)).copied().unwrap_or(start);
                let changed: Vec<ChatRow> = timeline.rows[from..].iter()
                    .filter(|row| timeline.row_versions.get(row.id()).copied().unwrap_or(0) > since)
                    .take(SNAPSHOT_PAGE_ROWS + 1).cloned().collect();
                let fits = changed.len() <= SNAPSHOT_PAGE_ROWS && bounded_window_start(&changed, changed.len()) == 0;
                fits.then_some((from, changed))
            });
            if delta.is_some() && changed.is_none() { kind = "recent"; }
            let selected: Vec<ChatRow> = if let Some((from, changed)) = changed {
                start = from;
                changed
            } else { timeline.rows[start..end].to_vec() };
            let positions = selected.iter().filter_map(|row| timeline.at.get(row.id()).map(|index| (row.id().to_owned(), *index))).collect();
            let user_messages = if kind == "history" { None } else { Some(super::user_messages::outline(&timeline.rows)) };
            (selected, positions, timeline.revision, kind, start > 0, total, user_messages)
            }
        };
        let (queue, turn_started_at, queue_revision, prompt_suggestion) = {
            let mut turn = proc.turn.lock().unwrap();
            turn.revision += 1;
            (turn.waiting.clone(), turn.started_at, turn.revision, turn.suggestion.text.clone())
        };
        let permissions: Vec<Value> = proc.permissions.lock().unwrap().values().cloned().collect();
        let commands = proc.commands.lock().unwrap().clone();
        let config_keys = proc.config_keys.lock().unwrap().clone();
        let agent_session_id = proc.agent_session_id.lock().unwrap().clone();
        let model = proc.model.lock().unwrap().clone();
        let effort = proc.effort.lock().unwrap().clone();
        let images = if acp_protocol::supported(proc.kind) {
            let state = proc.acp.lock().unwrap();
            state.images_known.then_some(state.images)
        } else {
            None
        };
        let (mode, pending_permission_mode) = proc.permission_modes();
        let collaboration_mode = proc.collaboration_mode.lock().unwrap().clone();
        let collaboration_modes = proc.collaboration_modes.lock().unwrap().clone();
        let service_tier = proc.service_tier.lock().unwrap().clone();
        let personality = proc.personality.lock().unwrap().clone();
        let extras = proc.extras.lock().unwrap().published();
        ChatSnapshot {
            prompt_suggestion,
            user_messages,
            positions, page_kind, has_more, total_rows,
            submission_receipts: true,
            rows_revision,
            queue_revision,
            rewind_scopes: rewind_scopes_for_process(&proc),
            running,
            rows,
            queue,
            permissions,
            delegated_permissions: Vec::new(),
            commands,
            config_keys,
            agent_session_id,
            model,
            effort,
            images,
            selection: None,
            mode: Some(mode),
            pending_permission_mode,
            collaboration_mode,
            collaboration_modes,
            service_tier,
            personality,
            chrome: None,
            auto_continue: super::auto_continue::waiting(session_id),
            pid: Some(proc.pid),
            started_at: Some(proc.started_at),
            turn_started_at,
            extras,
        }
    }

    /// Resolve one attachment reference from a slim snapshot.
    ///
    /// The reference names only data already owned by this session; it is not a filesystem path and gives
    /// the caller no way to read arbitrary files. A stale reference fails cleanly after its row is gone.
    pub fn attachment(&self, session_id: &str, attachment_id: &str) -> Result<ChatImage, String> {
        let proc = self.get(session_id)?;
        {
            let timeline = proc.timeline.lock().unwrap();
            for row in &timeline.rows {
                if let Some(image) = row_attachment(row, attachment_id) {
                    return Ok(image.clone());
                }
            }
        }
        let turn = proc.turn.lock().unwrap();
        for item in &turn.waiting {
            for (index, image) in item.images.iter().enumerate() {
                if queue_attachment_id(&item.id, index) == attachment_id {
                    return Ok(image.clone());
                }
            }
        }
        Err("That chat attachment is no longer available".to_string())
    }

    /// Preview file checkpoints without changing either files or conversation state.
    pub fn rewind_preview(&self, session_id: &str, row_id: &str) -> Result<Value, String> {
        let proc = self.get(session_id)?;
        let _action = proc.action.lock().unwrap();
        if proc.kind == SessionKind::Codex {
            return Err("Codex does not expose native file restore through app-server".to_string());
        }
        if proc.kind == SessionKind::Antigravity {
            return Err("Antigravity does not expose native file restore through ACP".to_string());
        }
        if proc.kind.uses_opencode() {
            // OpenCode restores the files along with the conversation and has no dry run; the answer is
            // only whether the message can be named.
            ensure_rewind_idle(&proc)?;
            rewind_target(&proc, row_id)?;
            return Ok(json!({"canRewind":true}));
        }
        if proc.kind == SessionKind::Zcode {
            ensure_rewind_idle(&proc)?;
            return zcode::rewind_preview(&proc, session_id, row_id);
        }
        if proc.kind != SessionKind::Claude {
            return Err("File rewind is supported only for Claude conversations".to_string());
        }
        ensure_rewind_idle(&proc)?;
        let target = rewind_target(&proc, row_id)?;
        proc.request_and_wait("rewind_files", |id| {
            protocol::control_request(id, protocol::rewind_files(&target.message_id, true))
        })
    }

    /// Rewind a conversation, file checkpoints, or both from one visible user row.
    pub fn rewind_indexed_preview(&self,app:&AppCtx,session:&str,row:&str,generation:&str) -> Result<Value,String> {
        let proc=self.get(session)?;let _action=proc.action.lock().unwrap();ensure_rewind_idle(&proc)?;
        let selection=crate::agent::history_store::rewind::select(crate::agent::history_store::api::prepare(app,session)?,row,Some(generation))?;
        if proc.agent_session_id.lock().unwrap().as_deref()!=Some(selection.branch.native_id.as_str()) {return Err("source_changed: running conversation branch changed".into());}
        let mut value=match proc.kind {
            SessionKind::Claude=>proc.request_and_wait("rewind_files",|id|protocol::control_request(id,protocol::rewind_files(&selection.target.message_id,true)))?,
            kind if kind.uses_opencode()=>json!({"canRewind":true}),
            SessionKind::Codex=>return Err("Codex does not expose native file restore through app-server".into()),
            SessionKind::Antigravity=>return Err("Antigravity does not expose native file restore through ACP".into()),
            _=>return Err("Conversation rewind is unavailable for this provider".into()),
        };
        value["historyGeneration"]=json!(selection.branch.generation);Ok(value)
    }

    pub fn rewind_indexed(&self,app:&AppCtx,session:&str,row:&str,scope:&str,generation:&str) -> Result<Value,String> {
        let proc=self.get(session)?;let _action=proc.action.lock().unwrap();ensure_rewind_idle(&proc)?;
        let conversation=matches!(scope,"conversation"|"both") || proc.kind.uses_opencode();
        let files=matches!(scope,"files"|"both");
        if !matches!(scope,"conversation"|"files"|"both") {return Err(format!("Unknown rewind scope: {scope}"));}
        if proc.kind==SessionKind::Codex && files {return Err("Codex does not expose native file restore through app-server".into());}
        if proc.kind==SessionKind::Antigravity && files {return Err("Antigravity does not expose native file restore through ACP".into());}
        let selection=crate::agent::history_store::rewind::select(crate::agent::history_store::api::prepare(app,session)?,row,Some(generation))?;
        if proc.agent_session_id.lock().unwrap().as_deref()!=Some(selection.branch.native_id.as_str()) {return Err("source_changed: running conversation branch changed".into());}
        let prefill=if conversation {Some(selection.prefill()?)} else {None};
        let latest=if conversation && proc.kind==SessionKind::Claude {Some(selection.latest()?)} else {None};
        let turns=if conversation && proc.kind==SessionKind::Codex {Some(selection.turn_count()?)} else {None};
        let agy_fork=if conversation && proc.kind==SessionKind::Antigravity {Some(selection.antigravity_fork_point()?)} else {None};
        // Finish all reads and revalidate immediately before the first provider operation.
        crate::agent::history_store::rewind::select(crate::agent::history_store::api::prepare(app,session)?,row,Some(generation))?;
        let file_result=if files && proc.kind==SessionKind::Claude {
            Some(proc.request_and_wait("rewind_files",|id|protocol::control_request(id,protocol::rewind_files(&selection.target.message_id,false)))?)
        } else {None};
        if conversation {
            match proc.kind {
                SessionKind::Claude=>{
                    let latest=latest.unwrap();let last=latest.target.last_message_id.as_deref().unwrap_or(&latest.target.message_id);
                    let response=proc.request_and_wait("rewind_conversation",|id|protocol::control_request(id,protocol::rewind_conversation(&selection.target.message_id,last)))?;
                    if response["rewound"]!=true {return Err(format!("Claude refused the conversation rewind: {}",response["error"].as_str().unwrap_or("No rewind confirmation was returned")));}
                },
                SessionKind::Codex=>{
                    let thread=fork_codex_for_rewind(&proc,&selection.target,&[],turns)?;activate_rewound_codex(app,session,&proc,&thread);
                },
                SessionKind::Antigravity=>{
                    acp::rewind(app,session,&proc,agy_fork.flatten().as_deref(),true)?;
                },
                kind if kind.uses_opencode()=>opencode::rewind(&proc,&selection.target)?,
                _=>return Err("Conversation rewind is unavailable for this provider".into()),
            }
            // The provider owns the branch mutation. Clients locate a fresh bounded page afterwards.
            proc.turn.lock().unwrap().suggestion = Default::default();
            if proc.kind!=SessionKind::Antigravity {
                proc.timeline.lock().unwrap().replace_all(Vec::new());proc.user_targets.lock().unwrap().clear();
            }
            emit_state(app,session,AgentState::Waiting);
        }
        Ok(json!({"prefillText":prefill,"files":file_result}))
    }

    /// Rewind a conversation using the legacy runtime row mapping.
    pub fn rewind(
        &self,
        app: &AppCtx,
        session_id: &str,
        row_id: &str,
        scope: &str,
    ) -> Result<Value, String> {
        let proc = self.get(session_id)?;
        let _action = proc.action.lock().unwrap();
        ensure_rewind_idle(&proc)?;
        let conversation = matches!(scope, "conversation" | "both") || proc.kind.uses_opencode();
        let files = matches!(scope, "files" | "both");
        if !conversation && !files {
            return Err(format!("Unknown rewind scope: {scope}"));
        }
        if proc.kind == SessionKind::Codex && files {
            return Err("Codex does not expose native file restore through app-server".to_string());
        }
        if proc.kind == SessionKind::Antigravity {
            if files {
                return Err("Antigravity does not expose native file restore through ACP".to_string());
            }
            let (users, index, prefill_text) = {
                let timeline = proc.timeline.lock().unwrap();
                let users = timeline.user_messages();
                let Some(index) = users.iter().position(|(id, _)| id == row_id) else {
                    return Err("That user message is no longer in the conversation".to_string());
                };
                let prefill = users[index].1.clone();
                (users, index, prefill)
            };
            let fork_point = if index == 0 {
                None
            } else {
                Some(antigravity_fork_point(&proc, &users, index - 1)?)
            };
            acp::rewind(app, session_id, &proc, fork_point.as_deref(), false)?;
            if !proc.timeline.lock().unwrap().trim_from_user(row_id) {
                return Err("That user message is no longer in the conversation".to_string());
            }
            {
                let mut targets = proc.user_targets.lock().unwrap();
                for (dropped_id, _) in &users[index..] {
                    targets.remove(dropped_id);
                }
            }
            proc.turn.lock().unwrap().suggestion = Default::default();
            emit_state(app, session_id, AgentState::Waiting);
            return Ok(json!({
                "prefillText": Some(prefill_text),
                "files": Value::Null,
            }));
        }
        if proc.kind == SessionKind::Zcode {
            let prefill_text = proc.timeline.lock().unwrap().user_messages().into_iter()
                .find(|(id, _)| id == row_id).map(|(_, text)| text)
                .ok_or("That user message is no longer in the conversation")?;
            // Files are restored at once; the conversation waits for the replacement message.
            let file_result = zcode::rewind(&proc, session_id, row_id, scope)?;
            if conversation {
                if !proc.timeline.lock().unwrap().trim_from_user(row_id) {
                    zcode::cancel_rewind(&proc);
                    return Err("That user message is no longer in the conversation".to_string());
                }
                emit_state(app, session_id, AgentState::Waiting);
            }
            return Ok(json!({"prefillText":conversation.then_some(prefill_text),"files":file_result}));
        }

        let target = rewind_target(&proc, row_id)?;
        let (drop_rows, prefill_text) = {
            let timeline = proc.timeline.lock().unwrap();
            let users = timeline.user_messages();
            let Some(index) = users.iter().position(|(id, _)| id == row_id) else {
                return Err("That user message is no longer in the conversation".to_string());
            };
            (users[index..].to_vec(), users[index].1.clone())
        };

        // The file checkpoint is still addressable before the conversation branch moves. Reversing this
        // order could drop the native message first and leave its edits on disk with no target left to name.
        let file_result = if files && proc.kind == SessionKind::Claude {
            Some(proc.request_and_wait("rewind_files", |id| {
                protocol::control_request(id, protocol::rewind_files(&target.message_id, false))
            })?)
        } else {
            None
        };

        let mut provider_prefill = None;
        // OpenCode has no file-only restore: asking for the files alone still moves the conversation.
        let conversation = conversation || proc.kind.uses_opencode();
        if conversation {
            match proc.kind {
                SessionKind::Claude => {
                    // One request drops the target and everything after it. Naming the latest user
                    // message as well is what lets Claude accept an older target; it also makes a
                    // view that missed a turn fail loudly rather than rewind to the wrong depth.
                    let latest = drop_rows.last().map(|(id, _)| id.as_str()).unwrap_or(row_id);
                    let last_seen = rewind_target(&proc, latest)?;
                    let response = proc.request_and_wait("rewind_conversation", |request_id| {
                        protocol::control_request(
                            request_id,
                            protocol::rewind_conversation(&target.message_id, last_seen.last_message_id.as_deref().unwrap_or(&last_seen.message_id)),
                        )
                    })?;
                    if response.get("rewound").and_then(Value::as_bool) != Some(true) {
                        let message = response
                            .get("error")
                            .and_then(Value::as_str)
                            .unwrap_or("Claude refused the conversation rewind");
                        return Err(format!("Claude refused the conversation rewind: {message}"));
                    }
                    if let Some(text) = response.get("prefillText").and_then(Value::as_str) {
                        provider_prefill = Some(text.to_string());
                    }
                }
                SessionKind::Codex => rewind_codex(app, session_id, &proc, &target, &drop_rows)?,
                // One request restores both the conversation and the files; there is no separate
                // file-only rewind, so any scope that reaches here does both.
                kind if kind.uses_opencode() => opencode::rewind(&proc, &target)?,
                other => {
                    return Err(format!(
                        "Conversation rewind is not supported for {} sessions",
                        other.as_str()
                    ))
                }
            }

            if !proc.timeline.lock().unwrap().trim_from_user(row_id) {
                return Err("That user message is no longer in the conversation".to_string());
            }
            proc.turn.lock().unwrap().suggestion = Default::default();
            emit_state(app, session_id, AgentState::Waiting);
        }

        Ok(json!({
            "prefillText":conversation.then(|| provider_prefill.unwrap_or(prefill_text)),
            "files":file_result,
        }))
    }

    /// Serialize a view switch with both Chat starts and terminal launches for this session.
    pub fn engine_guard(&self, session_id: &str) -> SessionEngineGuard<'_> {
        let gate = self.starts.read().unwrap();
        let slot = self
            .session_starts
            .lock()
            .unwrap()
            .entry(session_id.to_string())
            .or_default()
            .clone();
        let mut busy = slot.busy.lock().unwrap();
        while *busy {
            busy = slot.cv.wait(busy).unwrap();
        }
        *busy = true;
        drop(busy);
        SessionEngineGuard { _gate: gate, slot }
    }

    /// Hold the returned lease until the new engine is committed; descendants must be drained too.
    pub fn stop_for_handoff(&self, app: &AppCtx, session_id: &str) -> Result<Vec<std::fs::File>, String> {
        let proc = self.sessions.lock().unwrap().get(session_id).cloned();
        self.stop(app, session_id)?;
        if let Some(proc) = proc {
            let _ = reap_terminated_process(session_id, &proc).map_err(|e| format!("Failed to stop the conversation engine: {e}"))?;
            if let Some(owner) = proc.owner.lock().unwrap().take() { owner.retire(app,session_id); }
        }
        super::ownership::handoff_guard(app,session_id)
    }

    /// End the conversation and let the process go.
    pub fn stop(&self, app: &AppCtx, session_id: &str) -> Result<(), String> {
        self.check_permission_restart(session_id)?;
        self.cancel_antigravity_401_recovery(session_id);
        self.clear_antigravity_401_recovery(session_id);
        let proc = self.sessions.lock().unwrap().get(session_id).cloned();
        let Some(proc) = proc else {
            let _owner = super::ownership::idle_guard(app,session_id)?;
            if let Some(run) = self.shell_runs.lock().unwrap().remove(session_id) { run.abandon(); }
            return Ok(());
        };
        self.stop_attached_process(app, session_id, proc)
    }

    /// Explicitly terminate any attached or lingering previous process behind this conversation.
    pub fn kill_process(&self, app: &AppCtx, session_id: &str) -> Result<(), String> {
        self.check_permission_restart(session_id)?;
        self.cancel_antigravity_401_recovery(session_id);
        self.clear_antigravity_401_recovery(session_id);
        let proc = self.sessions.lock().unwrap().get(session_id).cloned();
        let had_attached = proc.is_some();
        if let Some(proc) = proc {
            self.stop_attached_process(app, session_id, proc)?;
        } else if let Some(run) = self.shell_runs.lock().unwrap().remove(session_id) {
            run.abandon();
        }
        self.finish_process_stop(app, session_id, had_attached)
    }

    /// A failed submission may outlive the conflict. Never stop an attached replacement.
    pub fn stop_previous_process(&self, app: &AppCtx, session_id: &str) -> Result<(), String> {
        self.check_permission_restart(session_id)?;
        if self.is_alive(session_id) {
            return Err("An agent is already running. Retry the message without stopping it.".into());
        }
        // The ownership lock also protects a concurrent start after the check above.
        self.finish_process_stop(app, session_id, false)
    }

    fn finish_process_stop(&self, app: &AppCtx, session_id: &str, had_attached: bool) -> Result<(), String> {
        let stopped_orphan = match super::ownership::stop_previous(app, session_id, CHILD_REAP_TIMEOUT) {
            Ok(stopped) => stopped,
            Err(error) => {
                if super::ownership::has_live_previous_process(app, session_id) {
                    crate::session_state::set_alive(app, session_id, true);
                }
                return Err(error);
            }
        };
        crate::session_state::set_stopped(app, session_id);
        if !had_attached && stopped_orphan {
            emit(app, session_id, json!({"type":"exited","code":-1,"stderr":"","released":true}));
            emit_state_with(app, session_id, AgentState::Waiting, true);
        }
        Ok(())
    }

    fn stop_attached_process(&self, app: &AppCtx, session_id: &str, proc: Arc<ChatProcess>) -> Result<(), String> {
        let _action = proc.action.lock().unwrap();
        let _callbacks = proc.callbacks.write().unwrap();
        // Keep removal and its terminal notifications ordered before a replacement can be installed.
        // Acquire the process action first, matching permission restart's lock order.
        let mut sessions = self.sessions.lock().unwrap();
        if !sessions.get(session_id).is_some_and(|current| Arc::ptr_eq(current, &proc)) {
            return Ok(());
        }
        if let Some(run) = self.shell_runs.lock().unwrap().remove(session_id) { run.abandon(); }
        {
            let mut turn = proc.turn.lock().unwrap();
            let ids = turn.waiting.iter().map(|item| item.id.clone()).collect::<Vec<_>>();
            crate::agent::spawn_requests::cancel_queued_many(app, session_id, &ids)?;
            turn.running = false;
            turn.started_at = None;
            turn.waiting.clear();
        }
        sessions.remove(session_id);
        crate::session_state::set_stopped(app, session_id);
        proc.alive.store(false, Ordering::Relaxed);
        proc.released.store(true, Ordering::Relaxed);
        if acp_protocol::supported(proc.kind) {
            acp::release_parked_stop(&proc, "allow");
            auth::antigravity::abort_login(&proc);
        }
        emit_queue(app, session_id, &proc);
        end_background_tasks(&mut proc.extras.lock().unwrap());
        emit_extras(app, session_id, &proc);
        // Signal the owned process tree before dropping stdin so a fast EOF exit cannot reap the
        // leader ahead of `terminate_owned` and leave descendants running in the process group.
        let reaped = reap_terminated_process(session_id, &proc).map_err(|e|e.to_string())?;
        *proc.stdin.lock().unwrap() = None;
        let drained = proc.owner.lock().unwrap().take().is_none_or(|owner| owner.retire(app,session_id));
        if reaped.is_none() || !drained {
            crate::session_state::set_alive(app, session_id, true);
        }
        // The stdout reader skips removed processes, so explicit stop owns these notifications.
        emit(app, session_id, json!({"type":"exited","code":-1,"stderr":"","released":true}));
        emit_state_with(app, session_id, AgentState::Waiting, true);
        drop(sessions);
        clear_process_permissions(app, session_id, &proc);
        Ok(())
    }

    /// A view is showing this conversation again, so a release it asked for earlier no longer applies.
    ///
    /// Nothing else happens here: the process, if any, keeps running, and one that already went is started
    /// again only when the next message is sent.
    pub fn attach(&self, session_id: &str) {
        if let Some(proc) = self.sessions.lock().unwrap().get(session_id) {
            let _turn = proc.turn.lock().unwrap();
            proc.release_when_idle.store(false, Ordering::Relaxed);
        }
    }

    /// A view stopped showing this conversation: let the process go once it is idle.
    ///
    /// Idle means no turn running and nothing queued behind it, and then the process ends now. While a
    /// turn is running the release waits for `handle_turn_end`, so an answer that is still being written
    /// is not cut off. Unlike `stop`, the session stays in the table with its timeline, so a pane opened
    /// later — here or on another device — still shows the conversation and restarts the agent lazily.
    pub fn detach(&self, app: &AppCtx, session_id: &str) {
        if self.check_permission_restart(session_id).is_err() { return; }
        let Some(proc) = self.sessions.lock().unwrap().get(session_id).cloned() else {
            return;
        };
        // A replacement may be starting while the previous pipe has already closed.
        proc.release_when_idle.store(true, Ordering::Relaxed);
        if !proc.alive.load(Ordering::Relaxed) {
            return;
        }
        release_if_idle(app, session_id, &proc);
    }
}

/// The turn lock keeps a new send or attach from racing the final idle check and process release.
fn release_if_idle(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    // Background audits retain their protocol peer while the user visits another view.
    if crate::security::session_active(session_id) { return; }
    if crate::agent::plan_execute::active(app, session_id) { return; }
    let mut turn = proc.turn.lock().unwrap();
    let now = std::time::Instant::now();
    turn.settling.retain(|_, deadline| *deadline > now);
    let error_rotate_antigravity = proc.kind == SessionKind::Antigravity
        && app.chat().owns_process(session_id, proc)
        && proc.acp.lock().unwrap().can_idle_error_rotate();
    if (proc.release_when_idle.load(Ordering::Relaxed) || error_rotate_antigravity)
        && proc.alive.load(Ordering::Relaxed)
        && !turn.running
        && !proc.shell_running.load(Ordering::Relaxed)
        && !auth::active(proc)
        && turn.waiting.is_empty()
        && turn.active_tasks.is_empty()
        && turn.background_tasks.is_empty()
        && turn.settling.is_empty()
        && proc.permissions.lock().unwrap().is_empty()
    {
        release_process(app, session_id, proc);
    }
}

/// Whether Claude still has background work that will report back, as opposed to being idle.
///
/// The inventory is the authority on live tasks. A task it just dropped still counts until its final
/// frames arrive or their grace runs out, because the notification that wakes Claude follows them.
fn background_pending(turn: &TurnQueue) -> bool {
    let now = std::time::Instant::now();
    !turn.background_tasks.is_empty() || turn.settling.values().any(|deadline| *deadline > now)
}

/// Return a session showing background for its background work to waiting, once that work is over and no
/// turn has come to answer it.
///
/// Nothing is decided while a turn runs or a task is still live: the turn's own end reports the state,
/// and the next drop of the inventory schedules this again. The state goes out under the turn lock, so a
/// turn adopted at the same moment cannot have its working overwritten.
fn settle_background_state(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
    std::thread::spawn(move || loop {
        std::thread::sleep(WAKE_GRACE);
        let _callback = proc.callbacks.read().unwrap();
        if proc.owner.lock().unwrap().is_some() && !app.chat().owns_process(&session_id,&proc) { return; }
        let turn = proc.turn.lock().unwrap();
        if turn.running || !turn.background_tasks.is_empty() || !proc.alive.load(Ordering::Relaxed) {
            return;
        }
        if background_pending(&turn) || turn.waking.is_some_and(|since| since.elapsed() < WAKE_LIMIT) {
            continue;
        }
        emit_state(&app, &session_id, AgentState::Waiting);
        return;
    });
}

/// Track task liveness independently of Task cards: shell tasks have no subagent card at all.
fn track_claude_task(proc: &Arc<ChatProcess>, subtype: &str, message: &Value) {
    let Some(id) = message.get("task_id").and_then(Value::as_str) else { return };
    let status = message.pointer("/patch/status").or_else(|| message.get("status")).and_then(Value::as_str);
    let finished = status.is_some_and(|status| FINISHED_TASK_STATUSES.contains(&status))
        || (subtype == "task_notification" && status.is_none());
    let backgrounded = message.get("is_backgrounded").or_else(|| message.pointer("/patch/is_backgrounded")).and_then(Value::as_bool);
    let mut turn = proc.turn.lock().unwrap();
    if subtype == "task_notification" {
        turn.settling.remove(id);
    }
    if subtype == "task_started" && backgrounded == Some(false) {
        turn.foreground_tasks.insert(id.to_string());
    } else if subtype == "task_started" || backgrounded == Some(true) {
        turn.foreground_tasks.remove(id);
    }
    if finished {
        turn.active_tasks.remove(id);
        turn.background_tasks.remove(id);
        turn.foreground_tasks.remove(id);
    } else if subtype == "task_started" || matches!(status, Some("pending" | "running" | "paused")) {
        // Progress alone never marks a task live: Claude can report progress after the final frame, and
        // for observer agents that never get a start or final frame at all.
        turn.active_tasks.insert(id.to_string());
    }
}

/// Fold one `task_*` frame into the merged task list the composer and the task tabs read.
///
/// Every frame upserts by task_id, so the list also holds foreground subagents the inventory never named;
/// `ClaudeExtras::published` keeps those out of the client view. Fields missing from a frame leave the
/// merged state alone: older CLIs send no `workflow_progress`, and only about every second frame carries it.
fn fold_task_frame(extras: &mut ClaudeExtras, subtype: &str, message: &Value) {
    let Some(task_id) = message.get("task_id").and_then(Value::as_str).filter(|id| !id.is_empty()) else { return };
    let text = |key: &str| message.get(key).and_then(Value::as_str).filter(|value| !value.trim().is_empty()).map(str::to_string);
    let task = upsert_task(&mut extras.background_tasks, task_id);
    match subtype {
        "task_started" => {
            task.set_status("running", now_ms());
            if let Some(task_type) = text("task_type") { task.task_type = task_type; }
            if let Some(description) = text("description") { task.description = description; }
            if let Some(tool_use_id) = text("tool_use_id") { task.tool_use_id = Some(tool_use_id); }
            if let Some(workflow_name) = text("workflow_name") { task.workflow_name = Some(workflow_name); }
        }
        "task_progress" => {
            if let Some(description) = text("description") { task.description = description; }
            if let Some(last_tool_name) = text("last_tool_name") { task.last_tool_name = Some(last_tool_name); }
            if let Some(summary) = text("summary") { task.summary = Some(summary); }
            if let Some(usage) = message.get("usage").filter(|usage| usage.is_object()) { task.usage = Some(usage.clone()); }
            if let Some(progress) = message.get("workflow_progress").filter(|progress| progress.is_array()) {
                task.workflow_progress = Some(normalize_workflow_progress(progress));
            }
        }
        "task_updated" => {
            if let Some(status) = message.pointer("/patch/status").and_then(Value::as_str).filter(|value| !value.is_empty()) {
                task.set_status(status, now_ms());
            }
            if let Some(end_time) = message.pointer("/patch/end_time").and_then(Value::as_u64) {
                task.ended_at = Some(end_time);
                task.synthetic_end = false;
            }
        }
        "task_notification" => {
            task.set_status(text("status").as_deref().unwrap_or("ended"), now_ms());
            if let Some(summary) = text("summary") { task.summary = Some(summary); }
            if let Some(usage) = message.get("usage").filter(|usage| usage.is_object()) { task.usage = Some(usage.clone()); }
            if let Some(output_file) = text("output_file") { task.output_file = Some(output_file); }
        }
        _ => {}
    }
    cap_finished_tasks(&mut extras.background_tasks);
}

/// Validate the provider's optional workflow tree once, before any client sees it. Provider indexes are
/// optional and not unique; display identities use type, available identity, and occurrence together.
fn normalize_workflow_progress(progress: &Value) -> Value {
    let mut occurrences: HashMap<String, usize> = HashMap::new();
    let entries: Vec<Value> = progress.as_array().into_iter().flatten().filter_map(|entry| {
        let source = entry.as_object()?;
        let kind = source.get("type")?.as_str()?;
        if !matches!(kind, "workflow_phase" | "workflow_agent") { return None; }
        let mut out = serde_json::Map::new();
        out.insert("type".into(), json!(kind));
        for key in ["title", "label", "phaseTitle", "agentId", "model", "state", "promptPreview", "resultPreview", "lastToolName"] {
            if let Some(value) = source.get(key).and_then(Value::as_str) { out.insert(key.into(), json!(value)); }
        }
        for key in ["index", "phaseIndex", "startedAt", "queuedAt", "attempt", "lastProgressAt", "tokens", "toolCalls", "durationMs"] {
            if let Some(value) = source.get(key).and_then(Value::as_u64) { out.insert(key.into(), json!(value)); }
        }
        if let Some(value) = source.get("promptFramed").and_then(Value::as_bool) { out.insert("promptFramed".into(), json!(value)); }
        let identity = source.get("agentId").and_then(Value::as_str).map(str::to_string)
            .or_else(|| source.get("index").and_then(Value::as_u64).map(|index| index.to_string()))
            .unwrap_or_else(|| source.get(if kind == "workflow_phase" { "title" } else { "label" })
                .and_then(Value::as_str).unwrap_or("").to_string());
        let base = format!("{kind}:{identity}");
        let occurrence = occurrences.entry(base.clone()).or_default();
        out.insert("id".into(), json!(format!("{base}:{}", *occurrence)));
        *occurrence += 1;
        Some(Value::Object(out))
    }).collect();
    Value::Array(entries)
}

fn end_background_tasks(extras: &mut ClaudeExtras) {
    let now = now_ms();
    for task in &mut extras.background_tasks {
        if !task.finished() { task.set_status("ended", now); }
        task.in_inventory = false;
    }
    cap_finished_tasks(&mut extras.background_tasks);
}

/// Fold a `background_tasks_changed` inventory into the merged list.
///
/// The inventory is authoritative for membership, not for content: it names the tasks that are in the
/// background right now, with a static description. A listed task it no longer names has finished, and
/// its terminal frames arrive only afterwards (if at all), so it is marked "ended" here rather than dropped.
fn fold_task_inventory(extras: &mut ClaudeExtras, tasks: &[Value]) {
    let mut current: HashSet<&str> = HashSet::new();
    for entry in tasks {
        let Some(task_id) = entry.get("task_id").and_then(Value::as_str).filter(|id| !id.is_empty()) else { continue };
        current.insert(task_id);
        let task = upsert_task(&mut extras.background_tasks, task_id);
        task.listed = true;
        // An inventory without status can revive a synthetic disappearance, but cannot downgrade a
        // provider terminal frame that arrived before a delayed inventory.
        if !task.in_inventory && task.synthetic_end {
            task.set_status("running", now_ms());
        }
        task.in_inventory = true;
        if task.task_type.is_empty() {
            if let Some(task_type) = entry.get("task_type").and_then(Value::as_str) { task.task_type = task_type.into(); }
        }
        if task.description.is_empty() {
            if let Some(description) = entry.get("description").and_then(Value::as_str) { task.description = description.into(); }
        }
        if let Some(status) = entry.get("status").and_then(Value::as_str).filter(|value| !value.is_empty()) {
            if !task.finished() || !matches!(status, "running" | "pending" | "paused") {
                task.set_status(status, now_ms());
            }
        }
    }
    let now = now_ms();
    for task in extras.background_tasks.iter_mut() {
        task.in_inventory = current.contains(task.task_id.as_str());
        if task.listed && !task.finished() && !task.in_inventory {
            task.set_status("ended", now);
            task.synthetic_end = true;
        }
    }
    cap_finished_tasks(&mut extras.background_tasks);
}

/// What a task tab shows for a background shell task beyond its lifecycle.
#[derive(Clone, Debug, Default, serde::Serialize)]
pub struct TaskOutput {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub command: Option<String>,
    /// The last `TASK_OUTPUT_TAIL` bytes of the output file, cut at a line boundary; absent when unreadable.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub output: Option<String>,
    /// Earlier output exists beyond what was returned.
    pub truncated: bool,
}

/// How much of a task's output one request returns; the tab is polled, so this bounds every poll.
const TASK_OUTPUT_TAIL: u64 = 64 * 1024;

/// A row anywhere in the timeline, including a subagent's children.
fn find_row<'a>(rows: &'a [ChatRow], id: &str) -> Option<&'a ChatRow> {
    for row in rows {
        if row.id() == id { return Some(row); }
        if let ChatRow::Tool { children, .. } = row {
            if let Some(child) = find_row(children, id) { return Some(child); }
        }
    }
    None
}

/// The path in "Output is being written to: <path>.output." that Claude puts in a backgrounded shell's result.
fn announced_output_path(result: &str) -> Option<String> {
    const MARKER: &str = "Output is being written to";
    let rest = &result[result.find(MARKER)? + MARKER.len()..];
    let rest = rest.trim_start_matches(':').trim_start();
    let end = rest.find(".output")? + ".output".len();
    Some(rest[..end].to_string())
}

/// Only the task's own output file under a `tasks` directory may be read.
fn is_task_output_path(path: &str, task_id: &str) -> bool {
    let path = std::path::Path::new(path);
    path.is_absolute()
        && path.file_name().and_then(|name| name.to_str()) == Some(&format!("{task_id}.output"))
        && path.parent().and_then(|dir| dir.file_name()).and_then(|name| name.to_str()) == Some("tasks")
}

/// The end of a file, starting at a line boundary when the beginning was cut off.
fn read_tail(path: &str) -> std::io::Result<(String, bool)> {
    use std::io::{Read, Seek, SeekFrom};
    let mut file = std::fs::File::open(path)?;
    let len = file.metadata()?.len();
    let start = len.saturating_sub(TASK_OUTPUT_TAIL);
    file.seek(SeekFrom::Start(start))?;
    let mut bytes = Vec::new();
    file.take(TASK_OUTPUT_TAIL).read_to_end(&mut bytes)?;
    if start > 0 {
        if let Some(newline) = bytes.iter().position(|byte| *byte == b'\n') { bytes.drain(..=newline); }
    }
    Ok((String::from_utf8_lossy(&bytes).into_owned(), start > 0))
}

/// The merged entry for `task_id`, created as a running task on first sight.
fn upsert_task<'a>(tasks: &'a mut Vec<BackgroundTask>, task_id: &str) -> &'a mut BackgroundTask {
    if let Some(index) = tasks.iter().position(|task| task.task_id == task_id) {
        return &mut tasks[index];
    }
    tasks.push(BackgroundTask {
        task_id: task_id.to_string(),
        status: "running".into(),
        started_at: Some(now_ms()),
        ..BackgroundTask::default()
    });
    tasks.last_mut().expect("just pushed")
}

/// Keep at most `FINISHED_TASK_CAP` finished tasks, dropping the oldest first.
fn cap_finished_tasks(tasks: &mut Vec<BackgroundTask>) {
    // Foreground work has its own quota; it must not evict the completed background tasks users see.
    for listed in [true, false] {
        while tasks.iter().filter(|task| task.listed == listed && task.finished()).count() > FINISHED_TASK_CAP {
            let Some(index) = tasks.iter().enumerate()
                .filter(|(_, task)| task.listed == listed && task.finished())
                .min_by_key(|(index, task)| (task.ended_at.unwrap_or(0), *index))
                .map(|(index, _)| index) else { break };
            tasks.remove(index);
        }
    }
}

/// Drop finished tasks when a new turn starts; their final state was on screen until now. Returns
/// whether anything changed so the caller can republish `extras`.
fn prune_finished_tasks(extras: &mut ClaudeExtras) -> bool {
    let before = extras.background_tasks.len();
    extras.background_tasks.retain(|task| !task.finished());
    extras.background_tasks.len() != before
}

/// End an idle process that no view is showing any more.
///
/// The process is killed rather than asked to finish: both agents have written every record they hold by
/// the time they are idle, so there is nothing left to flush. The stdout reader sees the pipe close and
/// reports the exit as released, which is what keeps a client that still shows the pane from drawing an
/// error for it.
fn release_process(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    proc.release_when_idle.store(false, Ordering::Relaxed);
    proc.released.store(true, Ordering::Relaxed);
    proc.alive.store(false, Ordering::Relaxed);
    if acp_protocol::supported(proc.kind) {
        acp::release_parked_stop(proc, "allow");
        auth::antigravity::abort_login(proc);
    }
    crate::session_state::set_alive(app, session_id, false);
    terminate_owned(&mut proc.child.lock().unwrap());
    *proc.stdin.lock().unwrap() = None;
}

/// A large tool input sent without its bulk. Short string fields (paths, commands, descriptions) survive, so
/// a collapsed card can still name the file a big `Write` touched; the full input loads with the details.
fn slim_tool_input(input: &Value, encoded: &str) -> Value {
    match input.as_object() {
        Some(map) => Value::Object(
            map.iter()
                .filter(|(_, v)| v.as_str().is_some_and(|s| s.len() <= 512))
                .map(|(k, v)| (k.clone(), v.clone()))
                .collect(),
        ),
        None => Value::String(encoded.chars().take(1024).collect()),
    }
}

/// Where a window ending at `end` starts: at most one page of rows within the rows' byte share.
/// The row next to `end` always counts, so paging moves forward even past an oversized row.
fn bounded_window_start(rows: &[ChatRow], end: usize) -> usize {
    let mut start = end;
    let mut bytes = 0;
    while start > 0 && end - start < SNAPSHOT_PAGE_ROWS {
        bytes += serde_json::to_vec(&snapshot_row(&rows[start - 1])).map_or(0, |wire| wire.len());
        if bytes > SNAPSHOT_ROW_BYTES && start < end { break; }
        start -= 1;
    }
    start
}

/// Serialize a timeline row for a snapshot without embedding image bytes.
fn snapshot_row(row: &ChatRow) -> Value {
    match row {
        ChatRow::User { id, text, images, at } => json!({
            "kind":"user", "id":id, "text":text, "at":at,
            "images":images.iter().enumerate().map(|(index,image)| json!({"mimeType":image.mime_type,"attachmentId":row_attachment_id(id,index)})).collect::<Vec<_>>()
        }),
        ChatRow::Tool { id, name, input, output, is_error, status, subagent, children } if name != "AskUserQuestion" => {
            let mut encoded=RowBytes {bytes:Vec::new(),limit:4096};
            let fits=serde_json::to_writer(&mut encoded,input).is_ok();
            let deferred = !fits || output.as_ref().is_some_and(|text| text.len() > 4096) || !children.is_empty();
            let mut value = json!({"kind":"tool", "id":id,"name":name,
                "input":if !fits { slim_tool_input(input,&String::from_utf8_lossy(&encoded.bytes)) } else { input.clone() },
                "output":if deferred { None } else { output.as_ref() },
                "isError":is_error,"status":status,"subagent":subagent,
                "detailAvailable":deferred,"childCount":children.len(),"children":[]});
            if deferred || output.is_none() { value.as_object_mut().unwrap().remove("output"); }
            value
        }
        _ => serde_json::to_value(row).unwrap_or(Value::Null),
    }
}

struct RowBytes {bytes:Vec<u8>,limit:usize}
impl std::io::Write for RowBytes {
    fn write(&mut self,bytes:&[u8]) -> std::io::Result<usize> {
        let keep=bytes.len().min(self.limit.saturating_sub(self.bytes.len()));self.bytes.extend_from_slice(&bytes[..keep]);
        if keep!=bytes.len() {return Err(std::io::Error::other(crate::agent::history_store::compat::UPGRADE));}Ok(keep)
    }
    fn flush(&mut self) -> std::io::Result<()> {Ok(())}
}

struct DetailRow<'a>(&'a ChatRow);
impl serde::Serialize for DetailRow<'_> {
    fn serialize<S:serde::Serializer>(&self,serializer:S) -> Result<S::Ok,S::Error> {
        use serde::ser::SerializeMap;
        if let ChatRow::Tool {id,name,input,output,is_error,status,subagent,children}=self.0 {
            let mut map=serializer.serialize_map(None)?;map.serialize_entry("kind","tool")?;map.serialize_entry("id",id)?;map.serialize_entry("name",name)?;
            map.serialize_entry("input",input)?;if let Some(output)=output {map.serialize_entry("output",output)?;}
            map.serialize_entry("isError",is_error)?;map.serialize_entry("status",status)?;if let Some(subagent)=subagent {map.serialize_entry("subagent",subagent)?;}
            map.serialize_entry("children",&DetailChildren(children))?;return map.end();
        }
        if let ChatRow::User {id,text,images,at}=self.0 {
            let mut map=serializer.serialize_map(None)?;map.serialize_entry("kind","user")?;map.serialize_entry("id",id)?;
            map.serialize_entry("text",text)?;map.serialize_entry("at",at)?;map.serialize_entry("images",&DetailImages(id,images))?;return map.end();
        }
        self.0.serialize(serializer)
    }
}
struct DetailChildren<'a>(&'a [ChatRow]);
impl serde::Serialize for DetailChildren<'_> {
    fn serialize<S:serde::Serializer>(&self,serializer:S) -> Result<S::Ok,S::Error> {
        use serde::ser::SerializeSeq;
        let mut sequence=serializer.serialize_seq(Some(self.0.len()))?;
        for row in self.0 {
            // Tool children stay summaries. Other rows serialize directly into the enclosing byte
            // guard so a long child body is rejected before any complete JSON value is allocated.
            if matches!(row,ChatRow::User {..}) || matches!(row,ChatRow::Tool {name,..} if name=="AskUserQuestion") {sequence.serialize_element(&DetailRow(row))?;}
            else if matches!(row,ChatRow::Tool {..}) {sequence.serialize_element(&snapshot_row(row))?;}
            else {sequence.serialize_element(row)?;}
        }
        sequence.end()
    }
}
struct DetailImages<'a>(&'a str,&'a [ChatImage]);
impl serde::Serialize for DetailImages<'_> {
    fn serialize<S:serde::Serializer>(&self,serializer:S) -> Result<S::Ok,S::Error> {
        use serde::ser::SerializeSeq;
        let mut sequence=serializer.serialize_seq(Some(self.1.len()))?;
        for (index,image) in self.1.iter().enumerate() {sequence.serialize_element(&json!({"mimeType":image.mime_type,"attachmentId":row_attachment_id(self.0,index)}))?;}
        sequence.end()
    }
}
fn bounded_detail_row(row:&ChatRow) -> Result<Value,String> {
    let mut writer=RowBytes {bytes:Vec::new(),limit:crate::agent::history_store::limits::PAGE_BYTES};
    serde_json::to_writer(&mut writer,&DetailRow(row)).map_err(|_|crate::agent::history_store::compat::UPGRADE)?;
    serde_json::from_slice(&writer.bytes).map_err(|e|e.to_string())
}

fn detail_row(row: &ChatRow) -> Value {
    let mut value = serde_json::to_value(row).unwrap_or(Value::Null);
    if let ChatRow::Tool { children, .. } = row {
        value["children"] = Value::Array(children.iter().map(snapshot_row).collect());
    }
    value
}

fn serialize_snapshot_rows<S>(rows: &[ChatRow], serializer: S) -> Result<S::Ok, S::Error>
where
    S: serde::Serializer,
{
    let values = rows.iter().map(snapshot_row).collect::<Vec<_>>();
    serde::Serialize::serialize(&values, serializer)
}

fn snapshot_queue_item(item: &QueuedMessage) -> Value {
    let mut value = json!({"id":item.id,"text":item.text});
    if item.images.is_empty() {
        if let Some(context)=super::shell::parse_context(&item.text) {value["shellCommand"]=json!(context.command);}
    }
    if !item.images.is_empty() {
        value["images"] = Value::Array(
            item.images
                .iter()
                .enumerate()
                .map(|(index, image)| {
                    json!({
                        "mimeType": image.mime_type,
                        "attachmentId": queue_attachment_id(&item.id, index),
                    })
                })
                .collect(),
        );
    }
    value
}

fn serialize_snapshot_queue<S>(queue: &[QueuedMessage], serializer: S) -> Result<S::Ok, S::Error>
where
    S: serde::Serializer,
{
    let values = queue.iter().map(snapshot_queue_item).collect::<Vec<_>>();
    serde::Serialize::serialize(&values, serializer)
}

fn row_attachment_id(row_id: &str, index: usize) -> String {
    format!("row:{row_id}:{index}")
}

fn queue_attachment_id(queue_id: &str, index: usize) -> String {
    format!("queue:{queue_id}:{index}")
}

fn row_attachment<'a>(row: &'a ChatRow, attachment_id: &str) -> Option<&'a ChatImage> {
    match row {
        ChatRow::User { id, images, .. } => images.iter().enumerate().find_map(|(index, image)| {
            (row_attachment_id(id, index) == attachment_id).then_some(image)
        }),
        ChatRow::Tool { children, .. } => children
            .iter()
            .find_map(|child| row_attachment(child, attachment_id)),
        _ => None,
    }
}

/// Only expose restoration scopes implemented by the agent's native protocol.
fn rewind_scopes(kind: SessionKind) -> Vec<&'static str> {
    match kind {
        SessionKind::Claude => vec!["conversation", "files", "both"],
        SessionKind::Codex => vec!["conversation"],
        kind if kind.uses_opencode() => vec!["both"],
        // Only from the latest message, and the conversation only by sending a replacement: see `zcode::rewind`.
        SessionKind::Zcode => vec!["conversation", "files", "both"],
        _ => Vec::new(),
    }
}

/// Process-aware restoration scopes. Antigravity enables conversation rewind only when the live
/// `agy acp` server advertises `sessionCapabilities.fork` at version 1.5.28 or newer.
fn rewind_scopes_for_process(proc: &ChatProcess) -> Vec<&'static str> {
    if proc.kind == SessionKind::Antigravity {
        return if proc.acp.lock().unwrap().per_turn_fork {
            vec!["conversation"]
        } else {
            Vec::new()
        };
    }
    rewind_scopes(proc.kind)
}

/// Resolve the `step-<N>` fork point for the Antigravity user turn at `prev_index`.
fn antigravity_fork_point(
    proc: &ChatProcess,
    users: &[(String, String)],
    prev_index: usize,
) -> Result<String, String> {
    let prev_row_id = &users[prev_index].0;
    if let Some(target) = proc.user_targets.lock().unwrap().get(prev_row_id) {
        if !target.message_id.is_empty() {
            return Ok(target.message_id.clone());
        }
    }
    if let Some(native) = proc.agent_session_id.lock().unwrap().clone() {
        if let Ok(content) = crate::agent::antigravity::read_transcript(&native) {
            let targets = super::antigravity_protocol::rewind_targets(&content);
            if let Some(found) = targets.get(prev_index) {
                let prefix_matches = targets.len() == users.len()
                    || users[..=prev_index]
                        .iter()
                        .zip(targets[..=prev_index].iter())
                        .all(|((_, u_text), t)| u_text.trim() == t.text.trim());
                if prefix_matches && !found.message_id.is_empty() {
                    return Ok(found.message_id.clone());
                }
            }
        }
    }
    Err("The native user identity is not confirmed; refresh the conversation before rewinding".into())
}

fn ensure_rewind_idle(proc: &ChatProcess) -> Result<(), String> {
    if !proc.alive.load(Ordering::Relaxed) || !proc.ready.load(Ordering::Relaxed) {
        return Err("Wait for the agent to finish starting before rewinding".to_string());
    }
    let turn = proc.turn.lock().unwrap();
    if turn.running {
        return Err("Wait for the current turn to finish before rewinding".to_string());
    }
    if !turn.waiting.is_empty() {
        return Err("Remove queued messages before rewinding".to_string());
    }
    if proc.shell_running.load(Ordering::Relaxed) || !turn.active_tasks.is_empty() || !turn.background_tasks.is_empty() {
        let blocking = blocking_task_names(proc, &turn);
        return Err(if blocking.is_empty() {
            "Wait for background tasks to finish before rewinding".into()
        } else {
            format!("Wait for background tasks to finish before rewinding: {}", blocking.join(", "))
        });
    }
    drop(turn);
    if !proc.permissions.lock().unwrap().is_empty() {
        return Err("Answer the pending permission request before rewinding".to_string());
    }
    Ok(())
}

/// Name the tasks that keep the session busy, so a refusal says what to wait for or stop.
fn blocking_task_names(proc: &ChatProcess, turn: &TurnQueue) -> Vec<String> {
    let mut ids: Vec<&String> = turn.background_tasks.union(&turn.active_tasks).collect();
    ids.sort();
    let extras = proc.extras.lock().unwrap();
    ids.into_iter().map(|id| {
        extras.background_tasks.iter().find(|task| &task.task_id == id)
            .map(|task| task.description.trim()).filter(|name| !name.is_empty())
            .unwrap_or(id).to_string()
    }).collect()
}

/// Resolve the view's stable row id to the provider identity stored in its native recording.
fn rewind_target(proc: &ChatProcess, row_id: &str) -> Result<super::history::RewindTarget, String> {
    if let Some(target) = proc.user_targets.lock().unwrap().get(row_id).cloned() {
        return Ok(target);
    }
    if proc.kind.uses_opencode() {
        if let Some(message_id) = row_id.strip_prefix("u:") {
            let text = match proc.timeline.lock().unwrap().get(row_id) {
                Some(ChatRow::User { text, .. }) => text.clone(),
                _ => return Err("The native user message is outside the current conversation window".into()),
            };
            return Ok(super::history::RewindTarget {
                message_id: message_id.to_string(),
                last_message_id: None, turn_id: None,
                text,
            });
        }
    }
    Err("The native user identity is not confirmed; refresh the indexed conversation before rewinding".into())
}

fn rewind_codex(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    target: &super::history::RewindTarget,
    drop_rows: &[(String, String)],
) -> Result<(), String> {
    let thread = fork_codex_for_rewind(proc, target, drop_rows,None)?;
    activate_rewound_codex(app, session_id, proc, &thread);
    Ok(())
}

fn activate_rewound_codex(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, thread: &str) {
    proc.current_turn.lock().unwrap().take();
    proc.pending_user_rows.lock().unwrap().clear();
    remember_codex_thread(app, session_id, proc, thread, None, None);
}

fn fork_codex_for_rewind(
    proc: &Arc<ChatProcess>, target: &super::history::RewindTarget, drop_rows: &[(String, String)],indexed_turns:Option<usize>,
) -> Result<String, String> {
    let thread_id = proc
        .agent_session_id
        .lock()
        .unwrap()
        .clone()
        .ok_or("Codex has not opened its thread yet")?;
    let metadata = proc.request_and_wait("thread_read", |id| {
        codex_protocol::thread_read_metadata(id, &thread_id)
    })?;
    let history_mode = metadata
        .pointer("/thread/historyMode")
        .and_then(Value::as_str)
        .unwrap_or("legacy");
    let model = proc.model.lock().unwrap().clone();

    let final_thread_id = match history_mode {
        "paginated" => {
            let turn_id = target
                .turn_id
                .as_deref()
                .ok_or("Codex did not record the turn containing that message")?;
            let forked = proc.request_and_wait("thread_fork", |id| {
                codex_protocol::thread_fork(
                    id,
                    &thread_id,
                    Some(turn_id),
                    proc.cwd.as_deref(),
                    model.as_deref(),
                )
            })?;
            forked
                .pointer("/thread/id")
                .and_then(Value::as_str)
                .map(str::to_string)
                .ok_or("Codex thread/fork did not return a thread id")?
        }
        "legacy" => {
            let forked = proc.request_and_wait("thread_fork", |id| {
                codex_protocol::thread_fork(
                    id,
                    &thread_id,
                    None,
                    proc.cwd.as_deref(),
                    model.as_deref(),
                )
            })?;
            let forked_id = forked
                .pointer("/thread/id")
                .and_then(Value::as_str)
                .ok_or("Codex thread/fork did not return a thread id")?
                .to_string();
            let mut turns = Vec::new();
            for (row_id, _) in drop_rows {
                let turn_id = rewind_target(proc, row_id)?
                    .turn_id
                    .ok_or("Codex did not record the turn containing that message")?;
                if !turns.contains(&turn_id) {
                    turns.push(turn_id);
                }
            }
            let rolled_back = proc.request_and_wait("thread_rollback", |id| {
                codex_protocol::thread_rollback(id, &forked_id, indexed_turns.unwrap_or(turns.len()))
            })?;
            rolled_back
                .pointer("/thread/id")
                .and_then(Value::as_str)
                .unwrap_or(&forked_id)
                .to_string()
        }
        other => return Err(format!("Codex returned an unknown thread history mode: {other}")),
    };

    Ok(final_thread_id)
}

// ─────────────────────────── Threads ───────────────────────────

fn spawn_history_restore(app:AppCtx,session:String,proc:Arc<ChatProcess>,native:String) {
    std::thread::spawn(move|| {
        // Registration, pipe readers, and the provider handshake precede all historical IO.
        {
            match super::history::replay(proc.kind,&native) {
                Ok(rows)=>{
                    let _callback=proc.callbacks.read().unwrap();
                    if proc.released.load(Ordering::Relaxed) || !app.chat().owns_process(&session,&proc)
                        || proc.agent_session_id.lock().unwrap().as_deref()!=Some(native.as_str()) {return;}
                    let restored=proc.timeline.lock().unwrap().restore_prefix(rows);
                    if restored {emit(&app,&session,reset_event(&proc));}
                    return;
                },
                // Too large for the compatibility reader: page it in front of the timeline instead.
                Err(message) if message.starts_with("detail_requires_paging:") && proc.history_cut.is_some() => {},
                Err(message)=>{
                    if app.chat().owns_process(&session,&proc) {emit(&app,&session,json!({"type":"historyReadError","message":message}));}
                    return;
                },
            }
        }
        if proc.history_cut.is_none() {
            if let Err(message)=crate::agent::history_store::api::prepare(&app,&session) {
                if app.chat().owns_process(&session,&proc) {emit(&app,&session,json!({"type":"historyReadError","message":message}));}
            }return;
        }
        proc.history_paged.store(true,Ordering::Relaxed);
        announce_paged_history(&app,&session,&proc);
    });
}

/// Replace the client's rows once the earlier history can be paged, so a conversation resumed with
/// its view open shows what came before instead of an empty timeline. Waits on the index in this
/// background thread; the process and its controls are already running.
fn announce_paged_history(app:&AppCtx,session:&str,proc:&Arc<ChatProcess>) {
    let head=loop {
        if proc.released.load(Ordering::Relaxed) || !app.chat().owns_process(session,proc) {return;}
        let Some(live)=app.chat().paged_history(session) else {return;};
        match crate::agent::history_store::live_view::head(app,session,&live) {
            Ok(Some(head))=>break head,
            Ok(None)=>std::thread::sleep(Duration::from_millis(500)),
            Err(message)=>{
                if app.chat().owns_process(session,proc) {emit(app,session,json!({"type":"historyReadError","message":message}));}
                return;
            },
        }
    };
    let _callback=proc.callbacks.read().unwrap();
    if proc.released.load(Ordering::Relaxed) || !app.chat().owns_process(session,proc) {return;}
    // Emit `replaceRows` rather than `reset` so an already-running turn keeps its active clock,
    // queued follow-ups, permissions, capabilities, and extras while the history page settles in front.
    match paged_timeline_event(proc,&head,"replaceRows") {
        Ok(event)=>emit(app,session,event),
        Err(message)=>emit(app,session,json!({"type":"historyReadError","message":message})),
    }
}

/// Build a `"reset"` or `"replaceRows"` event that places a paged `head` in front of the live timeline
/// while holding the timeline lock so concurrent row updates cannot overtake its revision.
fn paged_timeline_event(proc:&ChatProcess,head:&Value,event_type:&str) -> Result<Value,String> {
    let mut timeline=proc.timeline.lock().unwrap();
    timeline.reset_flushed();
    timeline.revision+=1;
    let start=bounded_window_start(&timeline.rows,timeline.rows.len());
    let rows=&timeline.rows[start..];
    let wire=timeline.wire_window(rows);
    let first=rows.len()-wire.len();
    let positions=wire.iter().enumerate().filter_map(|(offset,row)|row["id"].as_str()
        .map(|id|(id.to_owned(),json!(start+first+offset)))).collect::<serde_json::Map<_,_>>();
    let complete=start+first==0;
    let window_protocol=proc.protocol_version();
    let value=crate::agent::history_store::live_view::compose(head,wire,positions,complete,1)?;
    Ok(json!({
        "type":event_type,
        "epoch":proc.started_at,
        "revision":timeline.revision,
        // Messages recorded before the launch come first on the rail.
        "userMessages":head["userMessages"].as_array().cloned().unwrap_or_default().into_iter()
            .chain(super::user_messages::outline(&timeline.rows).into_iter().filter_map(|message|serde_json::to_value(message).ok())).collect::<Vec<_>>(),
        "rows":value["rows"],
        "protocolVersion":window_protocol,
        "positions":value["positions"],
        "hasMore":value["hasMore"],
    }))
}

/// One bounded piece of a waiting message's text, so a long draft is read without a page-sized frame.
fn queue_piece(item:&QueuedMessage,expected:Option<&str>,sequence:u64) -> Result<Value,String> {
    const PIECE:usize=crate::agent::history_store::limits::CHECKPOINT_BYTES;
    if expected.is_some_and(|expected|expected!=item.id) {return Err("source_changed: queued text was edited".into());}
    let mut start=0usize;let mut index=0u64;
    loop {
        let mut end=(start+PIECE).min(item.text.len());while !item.text.is_char_boundary(end) {end-=1;}
        if index==sequence {
            return Ok(json!({"id":item.id,"text":&item.text[start..end],"contentRevision":item.id,"chunkSequence":sequence,
                "eof":end>=item.text.len(),"sizeBytes":item.text.len()}));
        }
        if end>=item.text.len() {return Err("cursor_expired: queued text cursor is outside this message".into());}
        start=end;index+=1;
    }
}

/// Message for a failed agent spawn. A missing executable becomes a stable code the conversation view
/// turns into installation guidance; the OS text for that case is unreadable and varies by platform.
fn spawn_failure(kind: SessionKind, bin: &str, cwd: Option<&str>, error: &std::io::Error) -> String {
    if error.kind() == std::io::ErrorKind::NotFound {
        crate::diagnostic_warn!("chat: agent executable not found: {bin} ({error})");
        return format!("agent_not_installed:{}", kind.as_str());
    }
    format!(
        "Failed to start the agent {bin:?} in {}: {error}",
        cwd.unwrap_or("the inherited working directory")
    )
}

fn spawn_stdout_reader(
    app: AppCtx,
    session_id: String,
    proc: Arc<ChatProcess>,
    stdout: std::process::ChildStdout,
) {
    std::thread::spawn(move || {
        for line in BufReader::new(stdout).lines() {
            let Ok(line) = line else { break };
            let _callback = proc.callbacks.read().unwrap();
            if !proc.released.load(Ordering::Relaxed) && app.chat().owns_process(&session_id,&proc) {
                handle_line(&app, &session_id, &proc, &line);
            }
        }
        auth::claude::exited(&app, &session_id, &proc);
        let _exit_callback = proc.callbacks.read().unwrap();
        if acp_protocol::supported(proc.kind) { acp::finish(&proc); }
        if proc.kind == SessionKind::Zcode { zcode::finish(&app, &session_id, &proc); }
        if matches!(proc.kind, SessionKind::Pi | SessionKind::Omp) {
            pi::cancel_pending(&app, &session_id, &proc, false);
        }
        clear_process_permissions(&app, &session_id, &proc);
        proc.alive.store(false, Ordering::Relaxed);
        for (_, waiter) in proc.waiters.lock().unwrap().drain() {
            let _ = waiter.send(Err("The agent exited before answering the request".to_string()));
        }
        // Nothing is left to send what was waiting, and leaving it on screen would promise a delivery that
        // can no longer happen.
        {
            let mut turn = proc.turn.lock().unwrap();
            turn.running = false;
            turn.started_at = None;
            if !proc.auth_restart.load(Ordering::Relaxed) { turn.waiting.clear(); }
        }
        let code = wait_exited_process(&session_id, &proc).unwrap_or(-1);
        let drained = proc.owner.lock().unwrap().take().is_none_or(|owner| owner.retire(&app,&session_id));
        // A process that was released or stopped can be replaced before its pipe closes — the pane sends
        // again, and `start` puts a new process in its place. What this one has to say about itself must
        // not then be read as being about the new one: its exit would mark the fresh conversation dead.
        let superseded = app
            .chat()
            .sessions
            .lock()
            .unwrap()
            .get(&session_id)
            .is_none_or(|current| !Arc::ptr_eq(current, &proc));
        if superseded || app.chat().permission_restarts.lock().unwrap().contains(&session_id) {
            return;
        }
        crate::session_state::set_alive(&app, &session_id, !drained);
        end_background_tasks(&mut proc.extras.lock().unwrap());
        emit_extras(&app, &session_id, &proc);
        emit_queue(&app, &session_id, &proc);
        let stderr = proc.stderr.lock().unwrap().clone();
        let released = proc.released.load(Ordering::Relaxed);
        if proc.kind == SessionKind::Zcode && !released && code != 0
            && crate::agent::zcode::is_builtin_release_error(&stderr)
        {
            if let Some(bad) = proc.zcode.lock().unwrap().remote_builtin.take() {
                crate::agent::zcode::mark_builtin_incompatible(&proc.bin, &bad);
            }
        }
        emit(
            &app,
            &session_id,
            json!({"type":"exited","code":code,"stderr":stderr,"released":released}),
        );
        // An intentional release settles lifecycle state without announcing another reply.
        emit_state_with(&app, &session_id, AgentState::Waiting, released);
        crate::search::reindex_session_quiet(&app, &session_id);
        drop(_exit_callback);
    });
}

fn spawn_config_lookup(
    app: AppCtx,
    session_id: String,
    proc: Arc<ChatProcess>,
    bin: String,
    cwd: Option<String>,
) {
    std::thread::spawn(move || {
        let keys = config_schema::lookup(&bin, cwd.as_deref());
        let _callback = proc.callbacks.read().unwrap();
        if keys.is_empty() || !app.chat().owns_process(&session_id,&proc) {
            return;
        }
        *proc.config_keys.lock().unwrap() = keys.clone();
        emit(&app, &session_id, json!({"type":"configKeys","keys":keys}));
    });
}

fn spawn_stderr_reader(proc: Arc<ChatProcess>, stderr: std::process::ChildStderr) {
    std::thread::spawn(move || {
        let _=drain_stderr(stderr,STDERR_LIMIT,|text|*proc.stderr.lock().unwrap()=text);
    });
}

/// Strip ANSI/VT escape sequences from raw agent stderr or RPC error text while preserving UTF-8.
fn strip_ansi_text(input: &str) -> String {
    if !input.as_bytes().contains(&0x1b) { return input.to_string(); }
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] != 0x1b {
            out.push(bytes[i]);
            i += 1;
            continue;
        }
        i += 1;
        if i >= bytes.len() { break; }
        match bytes[i] {
            b'[' => {
                i += 1;
                while i < bytes.len() && !(0x40..=0x7e).contains(&bytes[i]) { i += 1; }
                if i < bytes.len() { i += 1; }
            }
            b']' | b'P' | b'_' | b'^' | b'X' => {
                i += 1;
                while i < bytes.len() {
                    if bytes[i] == 0x07 { i += 1; break; }
                    if bytes[i] == 0x1b && i + 1 < bytes.len() && bytes[i + 1] == b'\\' { i += 2; break; }
                    i += 1;
                }
            }
            b'(' | b')' | b'*' | b'+' | b'-' | b'.' | b'/' | b' ' | b'#' | b'%' => {
                i = (i + 2).min(bytes.len());
            }
            _ => { i += 1; }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn drain_stderr(mut reader:impl std::io::Read,limit:usize,mut publish:impl FnMut(String)) -> std::io::Result<()> {
    let mut retained=Vec::with_capacity(limit);let mut block=[0;16*1024];
    loop {
        let count=match reader.read(&mut block) {Err(error) if error.kind()==std::io::ErrorKind::Interrupted=>continue,result=>result?};
        if count==0 {return Ok(());}
        let keep=count.min(limit.saturating_sub(retained.len()));
        if keep==0 {continue;}
        retained.extend_from_slice(&block[..keep]);
        let mut text=strip_ansi_text(&String::from_utf8_lossy(&retained).replace("\r\n","\n"));
        let mut end=text.len().min(limit.saturating_sub(1));while !text.is_char_boundary(end) {end-=1;}text.truncate(end);
        if !text.is_empty() && !text.ends_with('\n') {text.push('\n');}publish(text);
    }
}

/// Replace the previous process's rows atomically, using the same bounded window as live replacements.
fn reset_event(proc: &ChatProcess) -> Value {
    let mut timeline = proc.timeline.lock().unwrap();
    timeline.reset_flushed();
    let start = bounded_window_start(&timeline.rows, timeline.rows.len());
    let rows = &timeline.rows[start..];
    let mut positions: HashMap<_, _> = rows.iter().enumerate()
        .map(|(index, row)| (row.id(), start + index)).collect();
    let mut wire=timeline.wire_window(rows);positions.retain(|id,_|wire.iter().any(|row|row["id"].as_str()==Some(id)));
    let protocol=proc.protocol_version();
    if protocol==2 {
        for row in &mut wire {if row.get("detailProtocol").is_none() {row["detailProtocol"]=json!(1);}}
    }
    json!({"type":"reset", "epoch":proc.started_at, "revision":timeline.revision,
        "userMessages":super::user_messages::outline(&timeline.rows),
        "rows":wire,"protocolVersion":protocol,
        "positions":positions, "hasMore":start > 0 || proc.paged_history_exists()})
}

/// Emit any pending timeline replacement or dirty rows immediately instead of waiting for the 60 ms tick.
fn flush_timeline_now(app: &AppCtx, session_id: &str, proc: &ChatProcess) {
    let (flush, revision, positions, mut wire_rows, wire_deltas, has_more) = {
        let mut timeline = proc.timeline.lock().unwrap();
        let flush = timeline.take_flush();
        if matches!(flush, TimelineFlush::None) {
            return;
        }
        timeline.revision += 1;
        let rows = match &flush {
            TimelineFlush::Rows(rows) => rows.as_slice(),
            TimelineFlush::Replace(rows) => &rows[bounded_window_start(rows, rows.len())..],
            TimelineFlush::None => &[],
        };
        let mut positions: HashMap<_, _> = rows.iter().filter_map(|row| timeline.at.get(row.id()).map(|index| (row.id().to_owned(), *index))).collect();
        let (wire_rows, wire_deltas) = match &flush {
            TimelineFlush::Rows(_) => timeline.partition_wire_rows(rows),
            TimelineFlush::Replace(_) => {
                timeline.reset_flushed();
                (timeline.wire_window(rows), Vec::new())
            }
            TimelineFlush::None => (Vec::new(), Vec::new()),
        };
        let has_more = rows.len() < timeline.rows.len() || (wire_rows.len() + wire_deltas.len()) < rows.len()
            || proc.paged_history_exists();
        positions.retain(|id, _| {
            wire_rows.iter().any(|row| row["id"].as_str() == Some(id))
                || wire_deltas.iter().any(|delta| delta["id"].as_str() == Some(id))
        });
        (flush, timeline.revision, positions, wire_rows, wire_deltas, has_more)
    };
    let protocol=proc.protocol_version();
    if protocol==2 {
        for row in &mut wire_rows {if row.get("detailProtocol").is_none() {row["detailProtocol"]=json!(1);}}
    }
    match flush {
        TimelineFlush::None => {}
        TimelineFlush::Rows(_) if wire_deltas.is_empty() => {
            emit(app, session_id, json!({"type":"rows","positions":positions,"rows":wire_rows,"protocolVersion":protocol,"revision":revision,"epoch":proc.started_at}));
        }
        TimelineFlush::Rows(_) => {
            emit(app, session_id, json!({"type":"rowDelta","positions":positions,"rows":wire_rows,"deltas":wire_deltas,"protocolVersion":protocol,"revision":revision,"epoch":proc.started_at}));
        }
        TimelineFlush::Replace(rows) => {
            emit(app, session_id, json!({"type":"replaceRows","userMessages":super::user_messages::outline(&rows),"positions":positions,"rows":wire_rows,"hasMore":has_more,"protocolVersion":protocol,"revision":revision,"epoch":proc.started_at}));
        }
    }
}

fn spawn_flusher(app: AppCtx, session_id: String, proc: Arc<ChatProcess>) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(FLUSH_INTERVAL);
            let _callback = proc.callbacks.read().unwrap();
            if proc.released.load(Ordering::Relaxed) || !app.chat().owns_process(&session_id,&proc) { return; }
            flush_timeline_now(&app, &session_id, &proc);
            if !proc.alive.load(Ordering::Relaxed) {
                // One last sweep has just run, so nothing written before exit is lost.
                return;
            }
        }
    });
}

// ─────────────────────────── Line handling ───────────────────────────

fn handle_line(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, line: &str) {
    if proc.kind.uses_opencode() {
        return;
    }
    if matches!(proc.kind, SessionKind::Pi | SessionKind::Omp) {
        pi::handle_line(app, session_id, proc, line);
        return;
    }
    if proc.kind == SessionKind::Zcode {
        zcode::handle_line(app, session_id, proc, line);
        return;
    }
    if acp_protocol::supported(proc.kind) {
        acp::handle_line(app, session_id, proc, line);
        return;
    }
    if proc.kind == SessionKind::Codex {
        handle_codex_line(app, session_id, proc, line);
        return;
    }
    auth::claude::observe(app, session_id, proc, line);
    if let Ok(value) = serde_json::from_str::<Value>(line) {
        claude_identity::observe(proc,&value);
        // Before the generation clock sees the frame: adopting a turn restarts that clock.
        if opens_agent_turn(&value) {
            adopt_agent_turn(app, session_id, proc);
        }
        if let Some(mode) = protocol::reported_permission_mode(&value) {
            adopt_reported_mode(app, session_id, proc, mode);
        }
        let mut extras = proc.extras.lock().unwrap();
        extras.generation.claude(&value, now_ms());
        // Claude marks a turn refused by a quota, or by a short-term rate limit, with this error. Which of
        // the two it was is decided at turn end from the rate-limit event.
        if value["type"] == "assistant" && value["error"] == "rate_limit" && value["parent_tool_use_id"].is_null() {
            extras.usage_limit_hit = true;
        }
    }
    match protocol::parse_line(line) {
        Incoming::Init { session_id: agent_id, model } => {
            if !verify_native_identity(app,session_id,proc,&agent_id) { return; }
            // Claude opens every turn with this frame. Outside a turn it is answering something of its own,
            // such as a finished background task, and the response follows once its request is served.
            // Before a stopped turn's result, the frame still belongs to that turn.
            {
                let mut turn = proc.turn.lock().unwrap();
                if !turn.running && turn.stale_results == 0 {
                    turn.waking = Some(std::time::Instant::now());
                }
            }
            let model = model
                .map(|value| crate::agent::claude_models::normalize_id(&value).to_string());
            *proc.agent_session_id.lock().unwrap() = Some(agent_id.clone());
            if model.is_some() {
                *proc.model.lock().unwrap() = model.clone();
            }
            // Persist the id so the conversation can be resumed later, by either engine.
            let changed = {
                let conn = app.db().conn.lock().unwrap();
                crate::db::repo::set_agent_session_id(
                    &conn,
                    session_id,
                    &agent_id,
                    SessionKind::Claude,
                )
                .unwrap_or(false)
            };
            // Tell the clients, exactly as the hook server does for a terminal-driven session. The id is
            // how the rest of the product finds the recording: without the broadcast the Info panel keeps
            // showing "—" for model and context until something else happens to reload the tree.
            if changed {
                app.emit(crate::host::TREE_CHANGED, ());
            }
            emit(
                app,
                session_id,
                json!({"type":"session","agentSessionId":agent_id,"model":model}),
            );
        }
        // A subagent's fragments are dropped rather than routed: the complete message that follows says
        // the same thing, and streaming a second conversation into a card nobody has opened buys nothing.
        Incoming::Delta(delta) => {
            if delta.parent.is_none() {
                handle_delta(proc, delta)
            }
        }
        Incoming::Assistant { message, parent } => {
            clear_api_retry(app, session_id, proc);
            if parent.is_none() {
                if let Some(tokens) = frame_context_tokens(&message) {
                    let mut extras = proc.extras.lock().unwrap();
                    extras.context_tokens = Some(tokens);
                    if let Some(model) = message.get("model").and_then(Value::as_str) {
                        if model != SYNTHETIC_MODEL {
                            extras.usage_model = Some(model.to_string());
                        }
                    }
                    drop(extras);
                    emit_extras(app, session_id, proc);
                }
            }
            handle_assistant(proc, &message, parent.as_deref())
        }
        Incoming::Notice { id, message } => {
            proc.timeline.lock().unwrap().upsert(ChatRow::Notice { id, message });
        }
        Incoming::ApiRetry { attempt, max_retries, delay_ms, message } => {
            proc.extras.lock().unwrap().api_retry = Some(json!({
                "attempt": attempt,
                "maxRetries": max_retries,
                "delayMs": delay_ms,
                "message": message,
            }));
            emit_extras(app, session_id, proc);
        }
        Incoming::Notification { text, priority, timeout_ms } => {
            emit(
                app,
                session_id,
                json!({"type":"notification","text":text,"priority":priority,"timeoutMs":timeout_ms}),
            );
        }
        Incoming::RateLimit(info) => {
            proc.extras.lock().unwrap().rate_limit = Some(info);
            emit_extras(app, session_id, proc);
        }
        Incoming::BackgroundTasks(tasks) => {
            let drained;
            {
                let mut turn = proc.turn.lock().unwrap();
                let current: HashSet<String> = tasks.iter()
                    .filter(|task| !task.get("status").and_then(Value::as_str).is_some_and(|status| FINISHED_TASK_STATUSES.contains(&status)))
                    .filter_map(|task| task.get("task_id").and_then(Value::as_str).map(str::to_string)).collect();
                let previous = std::mem::replace(&mut turn.background_tasks, current.clone());
                drained = !previous.is_empty() && current.is_empty() && !turn.running;
                let deadline = std::time::Instant::now() + TASK_SETTLE_GRACE;
                for ended in previous.difference(&current) {
                    turn.active_tasks.remove(ended);
                    turn.settling.insert(ended.clone(), deadline);
                }
                fold_task_inventory(&mut proc.extras.lock().unwrap(), &tasks);
                // A dropped task whose terminal frames never come must still let the process go: nothing
                // else would call the idle check again once the grace has passed.
                if !turn.settling.is_empty() {
                    let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
                    std::thread::spawn(move || {
                        std::thread::sleep(TASK_SETTLE_GRACE);
                        release_if_idle(&app, &session_id, &proc);
                    });
                }
            }
            emit_extras(app, session_id, proc);
            if drained {
                settle_background_state(app, session_id, proc);
            }
            release_if_idle(app, session_id, proc);
        }
        Incoming::LocalCommand { id, text } => {
            proc.timeline.lock().unwrap().upsert(ChatRow::Command { id, text });
            crate::agent::server::sync_claude_meta_from_disk(app, session_id);
        }
        Incoming::User { message, parent } => {
            handle_tool_results(proc, &message, parent.as_deref())
        }
        Incoming::CompactionStarted => handle_compaction(proc, false, None, None),
        Incoming::CompactionFinished { trigger, pre_tokens } => {
            handle_compaction(proc, true, trigger, pre_tokens)
        }
        Incoming::Task { subtype, message } => {
            let was_live = !proc.turn.lock().unwrap().background_tasks.is_empty();
            fold_task_frame(&mut proc.extras.lock().unwrap(), &subtype, &message);
            track_claude_task(proc, &subtype, &message);
            handle_claude_task(proc, &subtype, &message);
            emit_extras(app, session_id, proc);
            // A final status can retire the last live task before the inventory says so.
            let drained = {
                let turn = proc.turn.lock().unwrap();
                was_live && turn.background_tasks.is_empty() && !turn.running
            };
            if drained {
                settle_background_state(app, session_id, proc);
            }
            release_if_idle(app, session_id, proc);
        }
        Incoming::Result { subtype, duration_ms, total_cost_usd, model_usage } => {
            if subtype == "success" { auth::turn_succeeded(app, session_id, proc); }
            {
                let mut extras = proc.extras.lock().unwrap();
                extras.api_retry = None;
                if let Some(models) = model_usage.as_object() {
                    let sum = |field: &str| {
                        let values: Vec<_> = models.values().filter_map(|v| v.get(field).and_then(Value::as_u64)).collect();
                        (!values.is_empty()).then(|| values.iter().copied().fold(0u64,u64::saturating_add))
                    };
                    extras.native_usage = Some(json!({"scope":"session","inputTokens":sum("inputTokens"),"outputTokens":sum("outputTokens"),"cacheReadInputTokens":sum("cacheReadInputTokens"),"cacheCreationInputTokens":sum("cacheCreationInputTokens")}));
                }
                if total_cost_usd.is_some() {
                    extras.total_cost_usd = total_cost_usd;
                }
                // The window belongs to the model that answered; a turn that fell back to another model
                // reports both, and the frame's own model name says which one counts.
                let window = extras
                    .usage_model
                    .as_deref()
                    .and_then(|model| model_usage.get(model))
                    .or_else(|| model_usage.as_object().and_then(|map| map.values().next()))
                    .and_then(|entry| entry.get("contextWindow"))
                    .and_then(Value::as_u64);
                if window.is_some() {
                    extras.context_window = window;
                }
                // Only a window reported under the model's own name is kept for other sessions.
                if let Some(model) = extras.usage_model.as_deref() {
                    if let Some(own) = model_usage
                        .get(model)
                        .and_then(|entry| entry.get("contextWindow"))
                        .and_then(Value::as_u64)
                    {
                        crate::agent::claude_models::remember_context_window(model, own);
                    }
                }
            }
            emit_extras(app, session_id, proc);
            // The categorised breakdown is what the meter and the Info panel show; asking after every
            // turn keeps it as fresh as the terminal's own `/context` without a person typing it.
            let id = proc.request_id("context_usage");
            let _ = proc.write(&protocol::control_request(&id, protocol::get_context_usage()));
            handle_turn_end(app, session_id, proc, &subtype, duration_ms)
        }
        Incoming::ControlRequest { request_id, request } => {
            handle_control_request(app, session_id, proc, &request_id, request)
        }
        Incoming::ControlResponse { request_id, response, error } => {
            handle_control_response(app, session_id, proc, &request_id, response, error)
        }
        Incoming::PromptSuggestion(text) => {
            if proc.kind == SessionKind::Claude {
                prompt_suggestions::receive(app, session_id, proc, &text);
            }
        }
        Incoming::Other => {}
    }
}

/// Fold Claude's task-protocol lifecycle into the Task card that owns the subagent.
///
/// Sidechain frames already provide the detailed child timeline for foreground subagents. The task
/// protocol adds the facts those frames cannot provide reliably: identity before the first frame,
/// progress for background children, and a terminal status even when no child frame was emitted.
fn handle_claude_task(proc: &Arc<ChatProcess>, subtype: &str, message: &Value) {
    if subtype == "task_notification" {
        mark_wake(proc, message);
    }
    let task_id = message.get("task_id").and_then(Value::as_str).filter(|id| !id.is_empty());
    if subtype == "task_started" {
        let task_type = message.get("task_type").and_then(Value::as_str);
        let is_subagent = matches!(task_type, Some("local_agent" | "local_workflow"))
            || (task_type.is_none()
                && message.get("subagent_type").and_then(Value::as_str).is_some());
        if !is_subagent || message.get("skip_transcript").and_then(Value::as_bool) == Some(true) {
            return;
        }
        let (Some(task_id), Some(tool_id)) = (
            task_id,
            message.get("tool_use_id").and_then(Value::as_str).filter(|id| !id.is_empty()),
        ) else {
            return;
        };
        let canonical = {
            let mut ids = proc.subagent_ids.lock().unwrap();
            ids.entry(task_id.to_string()).or_insert_with(|| tool_id.to_string()).clone()
        };
        let explicit_name = {
            let timeline = proc.timeline.lock().unwrap();
            match timeline.get(&canonical) {
                Some(ChatRow::Tool { input, .. }) => input
                    .get("name")
                    .and_then(Value::as_str)
                    .filter(|name| !name.trim().is_empty())
                    .map(str::to_string),
                _ => None,
            }
        };
        let title = if task_type == Some("local_workflow") {
            Some("Workflow".to_string())
        } else {
            explicit_name.or_else(|| {
                message
                    .get("subagent_type")
                    .and_then(Value::as_str)
                    .filter(|value| !value.trim().is_empty())
                    .map(str::to_string)
            })
        };
        let description = message
            .get("description")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .map(str::to_string);
        let prompt = if task_type == Some("local_workflow") {
            description.clone()
        } else {
            message
                .get("prompt")
                .and_then(Value::as_str)
                .filter(|value| !value.trim().is_empty())
                .map(str::to_string)
        };
        let mut timeline = proc.timeline.lock().unwrap();
        timeline.update_subagent(
            &canonical,
            |facts| {
                if title.is_some() {
                    facts.title = title;
                }
                if description.is_some() {
                    facts.description = description;
                }
            },
            Some("running"),
            None,
        );
        if let Some(prompt) = prompt {
            timeline.upsert_child(
                &canonical,
                ChatRow::User {
                    id: format!("subagent-{task_id}-prompt"),
                    text: prompt,
                    images: Vec::new(),
                    at: None,
                },
            );
        }
        return;
    }

    let Some(task_id) = task_id else { return };
    let Some(tool_id) = proc.subagent_ids.lock().unwrap().get(task_id).cloned() else { return };
    let usage = message.get("usage");
    let status = match if subtype == "task_updated" {
        message.get("patch").and_then(|patch| patch.get("status"))
    } else {
        message.get("status")
    }
    .and_then(Value::as_str)
    {
        Some("pending" | "running" | "paused") => Some("running"),
        Some("completed") => Some("completed"),
        Some("failed" | "error") => Some("failed"),
        Some("killed" | "stopped" | "canceled") => Some("canceled"),
        _ => None,
    };
    let output = (subtype == "task_notification")
        .then(|| {
            message
                .get("summary")
                .and_then(Value::as_str)
                .filter(|value| !value.trim().is_empty())
                .map(str::to_string)
        })
        .flatten();
    let mut timeline = proc.timeline.lock().unwrap();
    timeline.update_subagent(
        &tool_id,
        |facts| {
            if let Some(usage) = usage {
                if let Some(value) = usage.get("total_tokens").and_then(Value::as_u64) {
                    facts.total_tokens = Some(value);
                }
                if let Some(value) = usage.get("tool_uses").and_then(Value::as_u64) {
                    facts.tool_uses = Some(value);
                }
                if let Some(value) = usage.get("duration_ms").and_then(Value::as_u64) {
                    facts.duration_ms = Some(value);
                }
            }
        },
        status,
        output,
    );
}

fn handle_codex_line(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, line: &str) {
    match codex_protocol::parse_line(line) {
        codex_protocol::Incoming::Response { request_id, result, error } => {
            handle_codex_response(app, session_id, proc, &request_id, result, error)
        }
        codex_protocol::Incoming::Request { request_id, method, params } => {
            handle_codex_request(app, session_id, proc, request_id, &method, params)
        }
        codex_protocol::Incoming::Notification { method, params } => {
            handle_codex_notification(app, session_id, proc, &method, params)
        }
        codex_protocol::Incoming::Other => {}
    }
}

/// Open or resume the thread after the optional capability probes finish.
fn open_codex_thread(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let resume = proc.agent_session_id.lock().unwrap().clone();
    let model = proc.model.lock().unwrap().clone();
    let mode = proc.mode.lock().unwrap().clone();
    // The first open of a forked session forks its source thread instead of resuming it in place.
    let fork = resume.is_some() && {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::get_fork_pending(&conn, session_id).unwrap_or(false)
    };
    let open_kind = match resume {
        Some(_) if fork => "thread_fork_open",
        Some(_) => "thread_resume",
        None => "thread_start",
    };
    let id = proc.request_id(open_kind);
    let service_tier = proc.service_tier.lock().unwrap().clone();
    let personality = proc.personality.lock().unwrap().clone();
    if let Err(message) = proc.write_codex_mode_request(&id, &mode, &codex_protocol::open_thread(
        &id,
        resume.as_deref(),
        fork,
        proc.cwd.as_deref(),
        model.as_deref(),
        &mode,
        service_tier.as_deref(),
        personality.as_deref(),
    )) {
        emit(app, session_id, json!({"type":"error","message":message}));
        fail_codex_start(app, session_id, proc);
    }
}

fn handle_codex_response(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    request_id: &str,
    result: Value,
    error: Option<String>,
) {
    let kind = proc.pending.lock().unwrap().remove(request_id);
    if kind == Some("read_state_read") {
        codex_read_state::loaded(app, session_id, proc, request_id, &result, error.as_deref());
        return;
    }
    if kind == Some("read_state_update") {
        codex_read_state::response(app, session_id, proc, request_id, &result, error.as_deref());
        return;
    }
    if kind == Some("thread_name_set") {
        codex_read_state::name_set_response(app, session_id, proc, request_id, error.as_deref());
        return;
    }
    if auth::response(app, session_id, proc, kind, request_id, &result, error.as_deref()) { return; }
    let sent_mode = proc.codex_permission_state.lock().unwrap().requests.remove(request_id);
    if let Some(waiter) = proc.waiters.lock().unwrap().remove(request_id) {
        let answer = match error {
            Some(message) => Err(message),
            None => Ok(result),
        };
        let _ = waiter.send(answer);
        return;
    }
    if let Some(message) = error {
        // Without account plugins, such as under an API key, the local skills already listed are all there is.
        if kind == Some("plugin_sync") {
            crate::diagnostic_warn!("chat: Codex plugin sync failed for {session_id}: {message}");
            return;
        }
        auth::require(app, session_id, proc, &json!(message));
        // Collaboration modes are experimental. An older app-server may not expose their catalogue; the
        // conversation still works in its native Default mode. Clear the selection as well as the
        // catalogue so later turns do not send an experimental field that this server has just rejected.
        if kind == Some("collaboration_mode_list") {
            *proc.collaboration_mode.lock().unwrap() = None;
            emit(
                app,
                session_id,
                json!({"type":"collaborationModes","modes":[],"mode":"default"}),
            );
            open_codex_thread(app, session_id, proc);
            return;
        }
        // Codex writes a thread's rollout at its first turn, not when the thread is opened. A conversation
        // that was opened and then closed before any message went out therefore left a thread id behind
        // that Codex cannot resume, and without this every later open of that session would die the same
        // way. There was nothing said in that thread, so a fresh one loses nothing. The stored id is
        // replaced when the new thread's start response is remembered.
        if matches!(kind, Some("thread_resume" | "thread_fork_open"))
            && message.to_lowercase().contains("no rollout")
            && app.db().conn.lock().unwrap().query_row("SELECT NOT EXISTS(SELECT 1 FROM chat_submissions WHERE session_id=?1 AND (outcome IS NULL OR (outcome!='{\"Ok\":\"queued\"}' AND json_extract(outcome,'$.rejected') IS NULL)))",[session_id],|r|r.get::<_,bool>(0)).unwrap_or(false)
        {
            let abandoned = proc.agent_session_id.lock().unwrap().take();
            crate::diagnostic_warn!(
                "chat: Codex could not resume thread {}; starting a new one",
                abandoned.as_deref().unwrap_or("?")
            );
            proc.identity_checked.store(true,Ordering::Relaxed);
            open_codex_thread(app, session_id, proc);
            return;
        }
        if kind == Some("interrupt") { proc.turn.lock().unwrap().interrupted = false; }
        if kind == Some("skills_list") {
            proc.commands.lock().unwrap().clear();
            emit(app, session_id, json!({"type":"commands","commands":[]}));
        }
        let clean_message = strip_ansi_text(&message);
        let emitted = if matches!(kind, Some("thread_start" | "thread_resume" | "thread_fork_open"))
            && {
                let lower = clean_message.to_ascii_lowercase();
                lower.contains("already has an active writer") || lower.contains("thread-store conflict")
            }
        {
            match proc.agent_session_id.lock().unwrap().as_deref() {
                Some(thread_id) if !thread_id.is_empty() => format!("codex_thread_active_writer:{thread_id}"),
                _ => "codex_thread_active_writer".to_string(),
            }
        } else {
            clean_message
        };
        emit(app, session_id, json!({"type":"error","message":emitted,"request":kind}));
        if matches!(kind, Some("initialize" | "thread_start" | "thread_resume" | "thread_fork_open")) {
            if matches!(kind, Some("thread_start" | "thread_resume" | "thread_fork_open"))
                && auth::is_auth_error(&json!(message))
            {
                // Keep the initialized peer available for login, but stop automatic prompt delivery.
                let mut turn = proc.turn.lock().unwrap();
                turn.running = false;
                turn.started_at = None;
                drop(turn);
                emit_state(app, session_id, AgentState::Waiting);
            } else {
                fail_codex_start(app, session_id, proc);
            }
        } else if matches!(kind, Some("turn_start" | "review_start")) {
            proc.current_turn.lock().unwrap().take();
            handle_turn_end(app, session_id, proc, "request_failed", None);
        }
        return;
    }
    if let Some(mode) = sent_mode {
        proc.codex_permission_state.lock().unwrap().applied = Some(mode);
        let (mode, pending_permission_mode) = proc.permission_modes();
        emit(
            app,
            session_id,
            json!({
                "type":"settingsChanged",
                "mode":mode,
                "pendingPermissionMode":pending_permission_mode,
            }),
        );
    }
    match kind {
        Some("initialize") => {
            proc.codex_initialized.store(true, Ordering::Relaxed);
            if let Err(message) = proc.write(&codex_protocol::initialized()) {
                emit(app, session_id, json!({"type":"error","message":message}));
                fail_codex_start(app, session_id, proc);
                return;
            }
            request_codex_skills(app, session_id, proc);
            let id = proc.request_id("plugin_sync");
            if let Err(message) = proc.write(&skills::plugin_sync_request(&id)) {
                crate::diagnostic_warn!("chat: Codex plugin sync not requested for {session_id}: {message}");
            }
            // Query first so a restored Plan selection is validated against the installed app-server
            // before the first queued turn can start.
            let id = proc.request_id("collaboration_mode_list");
            if let Err(message) = proc.write(&codex_protocol::collaboration_mode_list(&id)) {
                emit(app, session_id, json!({"type":"error","message":message}));
                fail_codex_start(app, session_id, proc);
            }
        }
        Some("collaboration_mode_list") => {
            let modes = codex_protocol::parse_collaboration_modes(&result);
            if modes.is_empty() {
                *proc.collaboration_mode.lock().unwrap() = None;
                *proc.collaboration_modes.lock().unwrap() = Vec::new();
                emit(
                    app,
                    session_id,
                    json!({"type":"collaborationModes","modes":[],"mode":"default"}),
                );
                open_codex_thread(app, session_id, proc);
                return;
            }
            let mut selected = proc
                .collaboration_mode
                .lock()
                .unwrap()
                .clone()
                .unwrap_or_else(|| "default".to_string());
            if !modes.iter().any(|preset| preset.mode == selected) {
                selected = modes
                    .iter()
                    .find(|preset| preset.mode == "default")
                    .or_else(|| modes.first())
                    .map(|preset| preset.mode.clone())
                    .unwrap_or_else(|| "default".to_string());
                *proc.collaboration_mode.lock().unwrap() = Some(selected.clone());
            }
            *proc.collaboration_modes.lock().unwrap() = modes.clone();
            emit(
                app,
                session_id,
                json!({"type":"collaborationModes","modes":modes,"mode":selected}),
            );
            open_codex_thread(app, session_id, proc);
        }
        Some("plugin_sync") => request_codex_skills(app, session_id, proc),
        Some("skills_list") => {
            match skills::codex_commands(&result) {
                Ok(commands) => {
                    *proc.commands.lock().unwrap() = commands.clone();
                    emit(app, session_id, json!({"type":"commands","commands":commands}));
                }
                Err(message) => {
                    proc.commands.lock().unwrap().clear();
                    emit(app, session_id, json!({"type":"commands","commands":[]}));
                    emit(app, session_id, json!({"type":"error","message":message}));
                }
            }
        }
        Some("thread_start" | "thread_resume" | "thread_fork_open") => {
            let thread = result.get("thread").unwrap_or(&result);
            let thread_id = thread
                .get("id")
                .and_then(Value::as_str)
                .map(str::to_string)
                .or_else(|| proc.agent_session_id.lock().unwrap().clone());
            let Some(thread_id) = thread_id else {
                emit(
                    app,
                    session_id,
                    json!({"type":"error","message":"Codex app-server did not return a thread id"}),
                );
                fail_codex_start(app, session_id, proc);
                return;
            };
            let model = result
                .get("model")
                .or_else(|| thread.get("model"))
                .and_then(Value::as_str)
                .map(str::to_string);
            let effort = result
                .get("reasoningEffort")
                .or_else(|| thread.get("reasoningEffort"))
                .and_then(Value::as_str)
                .map(str::to_string);
            if !verify_native_identity(app,session_id,proc,&thread_id) { return; }
            remember_codex_thread(app, session_id, proc, &thread_id, model, effort);
            if kind != Some("thread_start") {
                codex_read_state::load(app, proc, session_id, &thread_id);
            }
            proc.ready.store(true, Ordering::Relaxed);
            start_waiting_message(app, session_id, proc);
        }
        Some("turn_start" | "turn_steer" | "interrupt") | None => {}
        Some(_) => {}
    }
}

/// A failed initialize/start/resume handshake cannot recover on the same app-server process. Mark it
/// unavailable and close it so the next send can start a fresh process instead of joining a queue that no
/// thread will ever drain. The stdout reader owns the final `exited` event once the child actually ends.
fn fail_codex_start(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    proc.ready.store(false, Ordering::Relaxed);
    proc.alive.store(false, Ordering::Relaxed);
    crate::session_state::set_alive(app, session_id, false);
    {
        let mut turn = proc.turn.lock().unwrap();
        turn.running = false;
        turn.started_at = None;
        turn.waiting.clear();
    }
    emit_queue(app, session_id, &proc);
    terminate_owned(&mut proc.child.lock().unwrap());
    *proc.stdin.lock().unwrap() = None;
    emit_state(app, session_id, AgentState::Waiting);
}

fn remember_codex_thread(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    thread_id: &str,
    model: Option<String>,
    effort: Option<String>,
) {
    if proc.agent_session_id.lock().unwrap().as_deref() != Some(thread_id) {
        *proc.codex_read_state.lock().unwrap() = codex_read_state::ReadState::default();
        crate::session_state::set_codex_read_receipt(app, session_id, None);
    }
    *proc.agent_session_id.lock().unwrap() = Some(thread_id.to_string());
    // A start/resume response describes the thread's stored defaults. Explicit controls supplied by this
    // pane are turn overrides and remain authoritative; otherwise a restarted process would visibly jump
    // back to the old effort even though the next `turn/start` still carries the newly selected value.
    let keep_auto = crate::agent::session_settings::keeps_automatic_effort(app, session_id);
    {
        let mut current = proc.model.lock().unwrap();
        if current.is_none() {
            *current = model;
        }
    }
    {
        let mut current = proc.effort.lock().unwrap();
        if current.is_none() && !keep_auto {
            *current = effort;
        }
    }
    let model = proc.model.lock().unwrap().clone();
    let effort = proc.effort.lock().unwrap().clone();
    let collaboration_mode = proc.collaboration_mode.lock().unwrap().clone();
    let changed = {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::set_agent_session_id(&conn, session_id, thread_id, SessionKind::Codex)
            .unwrap_or(false)
    };
    if changed {
        app.emit(crate::host::TREE_CHANGED, ());
    }
    app.chat().codex_thread_ready(app, session_id, thread_id);
    emit(
        app,
        session_id,
        json!({
            "type":"session",
            "agentSessionId":thread_id,
            "model":model,
            "effort":effort,
            "collaborationMode":collaboration_mode
        }),
    );
}

/// Mark where a finished background task wakes an idle agent, so the turn that follows has a start.
///
/// Claude answers such a notification in a turn of its own, and the recording keeps the notification as
/// the message that opened it; replay draws a wake row from that. A notification that lands while a turn
/// runs is folded into that turn and opens nothing, so it gets no row here either.
fn mark_wake(proc: &Arc<ChatProcess>, message: &Value) {
    if proc.turn.lock().unwrap().running
        || message.get("parent_tool_use_id").is_some_and(|parent| !parent.is_null())
    {
        return;
    }
    let Some(task_id) = message.get("task_id").and_then(Value::as_str).filter(|id| !id.is_empty()) else {
        return;
    };
    let summary = message.get("summary").and_then(Value::as_str).unwrap_or_default().trim().to_string();
    proc.timeline.lock().unwrap().upsert(ChatRow::Wake { id: format!("w-{task_id}"), summary, at: Some(now_ms() as i64) });
}

/// Whether a Claude frame begins a model response in the main conversation.
///
/// Every response opens with `message_start` while partial messages are on, which the engine always
/// asks for. A subagent's frames carry the tool call that runs it and belong to a turn already going.
fn opens_agent_turn(value: &Value) -> bool {
    value.get("type").and_then(Value::as_str) == Some("stream_event")
        && value.pointer("/event/type").and_then(Value::as_str) == Some("message_start")
        && value.get("parent_tool_use_id").map_or(true, Value::is_null)
}

/// Take over a turn Claude started without a message from us.
///
/// When a background task Claude launched finishes, the task notification wakes it and it answers in a
/// turn of its own. Nothing was dispatched, so nothing marked that turn running and the session read as
/// waiting until it ended. Adopting the turn at its first response gives it the bookkeeping a dispatched
/// turn has: the session reports working, and a message sent meanwhile queues behind it.
///
/// A turn stopped locally keeps streaming until its result arrives; those responses are not a new turn.
fn adopt_agent_turn(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let started_at = {
        let mut turn = proc.turn.lock().unwrap();
        if turn.running || turn.stale_results > 0 {
            return;
        }
        let now = now_ms();
        turn.running = true;
        turn.suggestion = Default::default();
        turn.started_at = Some(now);
        turn.waking = None;
        now
    };
    proc.extras.lock().unwrap().generation = generation::GenerationTiming::default();
    emit(app, session_id, json!({"type":"turnStarted","startedAt":started_at}));
    emit_state(app, session_id, AgentState::Working);
}

fn start_waiting_message(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    if app.chat().closing.load(Ordering::Relaxed) || auth::blocks_queue(proc) { return; }
    let next = {
        let mut turn = proc.turn.lock().unwrap();
        if !proc.ready.load(Ordering::Relaxed) || turn.running || turn.steering || turn.waiting.is_empty() {
            return;
        }
        turn.running = true;
        turn.waiting.remove(0)
    };
    if prune_finished_tasks(&mut proc.extras.lock().unwrap()) {
        emit_extras(app, session_id, proc);
    }
    emit_queue(app, session_id, &proc);
    if let Err(message) = dispatch(app,session_id,proc,&next.text,&next.images,Some(&next.id)) {
        if message.written {
            emit(app, session_id, json!({"type":"error","message":message.message}));
            return;
        }
        let mut turn = proc.turn.lock().unwrap();
        turn.running = false;
        turn.started_at = None;
        drop(turn);
        emit_queue(app,session_id,proc);
        // A queued image can be refused only after the handshake has answered the model's capability.
        // The queue entry is gone by now, so hand the message back instead of losing it.
        if !next.images.is_empty() && acp_protocol::supported(proc.kind) {
            emit(app, session_id, json!({"type":"unsent","id":next.id.clone(),"text":next.text.clone(),"images":next.images.clone()}));
        }
        emit(app, session_id, json!({"type":"error","message":message.message}));
        emit(app, session_id, json!({"type":"turnCompleted"}));
        emit_state(app, session_id, idle_turn_state(proc));
    }
}

const MAX_PENDING_CODEX_CHILD_THREADS: usize = 32;
const MAX_PENDING_CODEX_CHILD_EVENTS: usize = 128;

fn codex_notification_thread_id(params: &Value) -> Option<&str> {
    params
        .get("threadId")
        .and_then(Value::as_str)
        .or_else(|| params.pointer("/thread/id").and_then(Value::as_str))
}

fn buffer_codex_child_notification(
    proc: &Arc<ChatProcess>,
    thread_id: &str,
    method: &str,
    params: Value,
) {
    let mut pending = proc.codex_pending_child_events.lock().unwrap();
    if !pending.contains_key(thread_id) && pending.len() >= MAX_PENDING_CODEX_CHILD_THREADS {
        return;
    }
    let events = pending.entry(thread_id.to_string()).or_default();
    if events.len() < MAX_PENDING_CODEX_CHILD_EVENTS {
        events.push((method.to_string(), params));
    }
}

fn codex_child_status(params: &Value) -> &'static str {
    match params.pointer("/turn/status").and_then(Value::as_str) {
        Some("completed" | "success") => "completed",
        Some("interrupted" | "canceled" | "cancelled") => "canceled",
        Some(_) => "failed",
        None => "completed",
    }
}

fn codex_child_total_tokens(params: &Value) -> Option<u64> {
    [
        "/tokenUsage/last/totalTokens",
        "/tokenUsage/last/total_tokens",
        "/tokenUsage/total/totalTokens",
        "/tokenUsage/total/total_tokens",
    ]
    .into_iter()
    .find_map(|pointer| params.pointer(pointer).and_then(Value::as_u64))
}

/// Route one Codex child thread into the Task card that started it.
///
/// Child lifecycle never touches the root turn queue or current turn id. That separation is what lets a
/// child finish, fail, or compact without making the main composer look idle or ending the user's turn.
fn handle_codex_child_notification(
    proc: &Arc<ChatProcess>,
    parent_path: &[String],
    method: &str,
    params: &Value,
) {
    match method {
        "turn/started" => proc.timeline.lock().unwrap().update_subagent_at(
            parent_path,
            |_| {},
            Some("running"),
            None,
        ),
        "turn/completed" => proc.timeline.lock().unwrap().update_subagent_at(
            parent_path,
            |_| {},
            Some(codex_child_status(params)),
            None,
        ),
        "item/started" => {
            if let Some(item) = params.get("item") {
                upsert_codex_item_at(proc, item, true, Some(parent_path));
            }
        }
        "item/completed" => {
            if let Some(item) = params.get("item") {
                upsert_codex_item_at(proc, item, false, Some(parent_path));
            }
        }
        "item/agentMessage/delta" => codex_text_delta_at(proc, params, false, Some(parent_path)),
        "item/reasoning/textDelta" | "item/reasoning/summaryTextDelta" => {
            codex_text_delta_at(proc, params, true, Some(parent_path))
        }
        "item/commandExecution/outputDelta" => {
            codex_tool_delta_at(proc, params, true, Some(parent_path))
        }
        "item/fileChange/outputDelta" => {
            codex_tool_delta_at(proc, params, false, Some(parent_path))
        }
        "turn/plan/updated" => upsert_codex_plan_at(proc, params, Some(parent_path)),
        "thread/tokenUsage/updated" => {
            if let Some(total) = codex_child_total_tokens(params) {
                proc.timeline.lock().unwrap().update_subagent_at(
                    parent_path,
                    |facts| facts.total_tokens = Some(total),
                    None,
                    None,
                );
            }
        }
        _ => {}
    }
}

fn register_codex_subagent_threads(proc: &Arc<ChatProcess>, task_path: RowPath, item: &Value) {
    let root = proc.agent_session_id.lock().unwrap().clone();
    let mut thread_ids = item
        .get("receiverThreadIds")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(Value::as_str)
        .filter(|id| !id.is_empty())
        .map(str::to_string)
        .collect::<Vec<_>>();
    if let Some(id) = item
        .get("agentThreadId")
        .and_then(Value::as_str)
        .filter(|id| !id.is_empty())
    {
        thread_ids.push(id.to_string());
    }
    thread_ids.sort();
    thread_ids.dedup();
    thread_ids.retain(|id| root.as_deref() != Some(id));

    for thread_id in thread_ids {
        proc.codex_subagent_ids
            .lock()
            .unwrap()
            .insert(thread_id.clone(), task_path.clone());
        let events = proc
            .codex_pending_child_events
            .lock()
            .unwrap()
            .remove(&thread_id)
            .unwrap_or_default();
        for (method, params) in events {
            handle_codex_child_notification(proc, &task_path, &method, &params);
        }
    }
}

fn request_codex_skills(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let id = proc.request_id("skills_list");
    if let Err(message) = proc.write(&skills::list_request(&id, proc.cwd.as_deref())) {
        emit(app, session_id, json!({"type":"error","message":message}));
    }
}

fn handle_codex_notification(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    method: &str,
    params: Value,
) {
    if auth::notification(app, session_id, proc, method, &params) { return; }
    if method == "skills/changed" {
        proc.commands.lock().unwrap().clear();
        emit(app, session_id, json!({"type":"commands","commands":[]}));
        request_codex_skills(app, session_id, proc);
        return;
    }
    // Resolution belongs to the request table, not a timeline. Process it even when the request came from
    // a child thread so a permission answered elsewhere cannot leave a stale card behind.
    if method == "serverRequest/resolved" {
        let Some(id) = params.get("requestId") else { return };
        let key = codex_protocol::request_key(id);
        proc.extras.lock().unwrap().generation.codex_request_resolved(&key, now_ms());
        if proc.permissions.lock().unwrap().remove(&key).is_some() {
            emit_permission_resolved(app, session_id, &key);
            emit_state(app, session_id, codex::question_state(proc, true));
        }
        return;
    }

    // App-server multiplexes root and subagent threads over the same pipe. A child has its own recording;
    // route its work into the owning Task card rather than dropping it or spilling it into the root.
    if proc.ready.load(Ordering::Relaxed) {
        let current = proc.agent_session_id.lock().unwrap().clone();
        let incoming = codex_notification_thread_id(&params).map(str::to_string);
        if incoming.as_deref().is_some_and(|id| current.as_deref().is_some_and(|root| id != root)) {
            let thread_id = incoming.unwrap();
            let parent_path = proc.codex_subagent_ids.lock().unwrap().get(&thread_id).cloned();
            if let Some(parent_path) = parent_path {
                handle_codex_child_notification(proc, &parent_path, method, &params);
            } else {
                buffer_codex_child_notification(proc, &thread_id, method, params);
            }
            return;
        }
    }
    proc.extras.lock().unwrap().generation.codex(method, &params, now_ms());
    // What Codex says around its items: failures and warnings, context usage, streamed plan and summary
    // parts, the turn's diff, and typed input to a running command.
    if codex::handle_notification(app, session_id, proc, method, &params) {
        return;
    }
    match method {
        "thread/readState/changed" => {
            if let Some(thread_id) = params["threadId"].as_str() {
                codex_read_state::observe(app, session_id, proc, thread_id, &params["readState"]);
            }
        }
        "thread/started" => {
            let thread = params.get("thread").unwrap_or(&params);
            if let Some(id) = thread.get("id").and_then(Value::as_str) {
                let model = thread.get("model").and_then(Value::as_str).map(str::to_string);
                let effort = thread
                    .get("reasoningEffort")
                    .and_then(Value::as_str)
                    .map(str::to_string);
                remember_codex_thread(app, session_id, proc, id, model, effort);
            }
        }
        "turn/started" => {
            if let Some(id) = params.pointer("/turn/id").and_then(Value::as_str) {
                *proc.current_turn.lock().unwrap() = Some(id.to_string());
                for row_id in proc.pending_user_rows.lock().unwrap().drain(..) {
                    proc.user_targets.lock().unwrap().entry(row_id).or_insert(
                        super::history::RewindTarget {
                            message_id: id.to_string(),
                            last_message_id: None, turn_id: Some(id.to_string()),
                            text: String::new(),
                        },
                    );
                }
                if proc.turn.lock().unwrap().interrupted {
                    let request_id = proc.request_id("interrupt");
                    if let Some(thread_id) = proc.agent_session_id.lock().unwrap().clone() {
                        let _ = proc.write(&codex_protocol::turn_interrupt(&request_id, &thread_id, id));
                    }
                }
            }
            emit_state(app, session_id, codex::question_state(proc, true));
        }
        "turn/completed" => {
            *proc.current_turn.lock().unwrap() = None;
            let status = params
                .pointer("/turn/status")
                .and_then(Value::as_str)
                .unwrap_or("completed");
            let subtype = if matches!(status, "completed" | "success") {
                "success"
            } else {
                status
            };
            if subtype == "success" { auth::turn_succeeded(app, session_id, proc); }
            // Read before the turn ends, which is what clears the interrupt mark.
            let interrupted = proc.turn.lock().unwrap().interrupted;
            if let Some(error) = params.pointer("/turn/error") {
                auth::require(app, session_id, proc, error);
                if codex::is_usage_limit(error) { proc.extras.lock().unwrap().usage_limit_hit = true; }
            }
            let failure = codex::turn_failure(proc, &params);
            handle_turn_end(app, session_id, proc, subtype, None);
            // The generic "ended with: failed" row is replaced in place by Codex's own reason — the
            // usage limit that was hit, the context window that overflowed — when it gave one.
            if subtype == "failed" && !interrupted {
                if let Some(message) = failure {
                    proc.timeline.lock().unwrap().upsert(ChatRow::Error {
                        id: "e-failed".to_string(),
                        message,
                    });
                }
            }
        }
        "item/started" => {
            codex_identity::observe(app,session_id,proc,&params);
            if params["item"]["type"]=="userMessage" {
                if let Some(native)=params["item"]["id"].as_str() {
                    let turn=params["turnId"].as_str();
                    let targets=proc.user_targets.lock().unwrap();
                    let rows=proc.timeline.lock().unwrap().user_messages().into_iter()
                        .filter(|(id,_)|targets.get(id).is_some_and(|target|target.turn_id.as_deref()==turn))
                        .map(|(id,_)|id).collect::<Vec<_>>();
                    drop(targets);
                    super::super::translation::bind_native_message(app,session_id,native,&rows);
                }
            }
            if let Some(item) = params.get("item") {
                upsert_codex_item_at(proc, item, true, None);
            }
        }
        "item/completed" => {
            codex_identity::observe(app,session_id,proc,&params);
            if let Some(item) = params.get("item") {
                upsert_codex_item_at(proc, item, false, None);
                if let Some((key, card)) = codex::async_question(item) {
                    if !crate::agent::plan_execute::intercepts_user_question(app, session_id, Some("AskUserQuestion")) {
                        record_permission(app, session_id, proc, key, card);
                    }
                }
            }
        }
        "item/agentMessage/delta" => codex_text_delta_at(proc, &params, false, None),
        "item/reasoning/textDelta" | "item/reasoning/summaryTextDelta" => {
            codex_text_delta_at(proc, &params, true, None)
        }
        "item/commandExecution/outputDelta" => codex_tool_delta_at(proc, &params, true, None),
        "item/fileChange/outputDelta" => codex_tool_delta_at(proc, &params, false, None),
        "turn/plan/updated" => upsert_codex_plan_at(proc, &params, None),
        // Current Codex emits a canonical `contextCompaction` item as well as aggregate telemetry. The
        // item is used above so one compaction cannot produce two markers.
        "thread/compacted" => {}
        _ => {}
    }
}

#[cfg(test)]
fn codex_text_delta(proc: &Arc<ChatProcess>, params: &Value, reasoning: bool) {
    codex_text_delta_at(proc, params, reasoning, None);
}

fn codex_text_delta_at(
    proc: &Arc<ChatProcess>,
    params: &Value,
    reasoning: bool,
    parent_path: Option<&[String]>,
) {
    let Some(id) = params.get("itemId").and_then(Value::as_str) else { return };
    let delta = params.get("delta").and_then(Value::as_str).unwrap_or("");
    let text = append(proc, id, delta);
    let row = if reasoning {
        ChatRow::Reasoning { id: id.to_string(), text, streaming: true }
    } else {
        ChatRow::Assistant {
            id: id.to_string(),
            text,
            streaming: true,
            at: Some(now_ms() as i64),
            model: None,
            duration_ms: None,
        }
    };
    place_codex(&mut proc.timeline.lock().unwrap(), parent_path, row);
}

#[cfg(test)]
fn codex_tool_delta(proc: &Arc<ChatProcess>, params: &Value, command_output: bool) {
    codex_tool_delta_at(proc, params, command_output, None);
}

fn codex_tool_delta_at(
    proc: &Arc<ChatProcess>,
    params: &Value,
    command_output: bool,
    parent_path: Option<&[String]>,
) {
    let Some(id) = params.get("itemId").and_then(Value::as_str) else { return };
    let raw = params.get("delta").and_then(Value::as_str).unwrap_or("");
    let decoded;
    let delta = if command_output {
        decoded = codex_output_text(raw);
        decoded.as_str()
    } else {
        raw
    };
    let mut timeline = proc.timeline.lock().unwrap();
    let (name, input, output, subagent, children) = match timeline.find_at(parent_path.unwrap_or_default(), id) {
        Some(ChatRow::Tool { name, input, output, subagent, children, .. }) => {
            (name.clone(), input.clone(), output.clone().unwrap_or_default(), subagent.clone(), children.clone())
        }
        _ => ("tool".to_string(), Value::Null, String::new(), None, Vec::new()),
    };
    place_codex(&mut timeline, parent_path, ChatRow::Tool {
        id: id.to_string(),
        name,
        input,
        output: Some(format!("{output}{delta}")),
        is_error: false,
        status: "running",
        subagent,
        children,
    });
}

/// Item output deltas are text. Base64 belongs to command/exec/outputDelta, a different endpoint.
/// Never infer an encoding from the payload: ordinary command output may itself look like Base64.
fn codex_output_text(value: &str) -> String {
    value.to_string()
}

#[cfg(test)]
fn upsert_codex_item(proc: &Arc<ChatProcess>, item: &Value, started: bool) {
    upsert_codex_item_at(proc, item, started, None);
}

fn upsert_codex_item_at(
    proc: &Arc<ChatProcess>,
    item: &Value,
    started: bool,
    parent_path: Option<&[String]>,
) {
    let Some(id) = item.get("id").and_then(Value::as_str) else { return };
    let item_type = item.get("type").and_then(Value::as_str).unwrap_or("");
    if item_type == "collabAgentToolCall" {
        let receiver_ids = item
            .get("receiverThreadIds")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .collect::<Vec<_>>();
        let routes = proc.codex_subagent_ids.lock().unwrap();
        // Wait, status and message operations are collaboration plumbing, not additional agents. A card is
        // needed only when the call introduces a child whose SubAgentActivity frame has not arrived yet.
        if receiver_ids.is_empty() || receiver_ids.iter().all(|thread| routes.contains_key(*thread)) {
            return;
        }
    }
    if item_type == "subAgentActivity" {
        let child_thread = item.get("agentThreadId").and_then(Value::as_str);
        let existing_path = child_thread
            .and_then(|thread| proc.codex_subagent_ids.lock().unwrap().get(thread).cloned());
        if let Some(existing_path) = existing_path {
            let status = match item.get("kind").and_then(Value::as_str) {
                Some("completed") => "completed",
                Some("interrupted" | "canceled" | "cancelled") => "canceled",
                _ => "running",
            };
            let path = item.get("agentPath").and_then(Value::as_str).map(str::to_string);
            proc.timeline.lock().unwrap().update_subagent_at(
                &existing_path,
                |facts| {
                    if facts.description.is_none() {
                        facts.description = path;
                    }
                },
                Some(status),
                None,
            );
            return;
        }
    }
    let (previous_output, previous_subagent, previous_children) = match proc
        .timeline
        .lock()
        .unwrap()
        .find_at(parent_path.unwrap_or_default(), id)
    {
        Some(ChatRow::Tool { output, subagent, children, .. }) => {
            (output.clone(), subagent.clone(), children.clone())
        }
        _ => (None, None, Vec::new()),
    };
    let row = match item_type {
        "agentMessage" => {
            let text = item.get("text").and_then(Value::as_str).unwrap_or("");
            if text.trim().is_empty() {
                return;
            }
            proc.buffers.lock().unwrap().insert(id.to_string(), text.to_string());
            ChatRow::Assistant {
                id: id.to_string(),
                text: text.to_string(),
                streaming: started,
                at: Some(now_ms() as i64),
                model: None,
                duration_ms: None,
            }
        }
        "reasoning" => {
            // Summary is the user-facing form when present; `content` is its fallback, not a second copy
            // to append. Current app-server responses can contain both.
            let parts = ["summary", "content"]
                .into_iter()
                .find_map(|key| {
                    let values = item.get(key).and_then(Value::as_array)?;
                    let parts = values.iter().filter_map(Value::as_str).map(str::to_string).collect::<Vec<_>>();
                    (!parts.is_empty()).then_some(parts)
                })
                .unwrap_or_default();
            let text = if parts.is_empty() {
                proc.buffers.lock().unwrap().get(id).cloned().unwrap_or_default()
            } else {
                parts.join("\n\n")
            };
            if text.trim().is_empty() && !started {
                return;
            }
            proc.buffers.lock().unwrap().insert(id.to_string(), text.clone());
            ChatRow::Reasoning { id: id.to_string(), text, streaming: started }
        }
        "commandExecution" => {
            let status = codex_status(item, started);
            let output = item
                .get("aggregatedOutput")
                .and_then(Value::as_str)
                .map(str::to_string)
                .or(previous_output);
            ChatRow::Tool {
                id: id.to_string(),
                name: "Bash".to_string(),
                input: json!({
                    "command":item.get("command").cloned().unwrap_or(Value::Null),
                    "cwd":item.get("cwd").cloned().unwrap_or(Value::Null)
                }),
                output,
                is_error: status == "failed",
                status,
                subagent: None,
                children: Vec::new(),
            }
        }
        "fileChange" => {
            let status = codex_status(item, started);
            let changes = item.get("changes").cloned().unwrap_or_else(|| json!([]));
            let first_path = changes
                .as_array()
                .and_then(|values| values.first())
                .and_then(|value| value.get("path"))
                .cloned()
                .unwrap_or(Value::Null);
            ChatRow::Tool {
                id: id.to_string(),
                name: "FileChange".to_string(),
                input: json!({"file_path":first_path,"changes":changes}),
                output: previous_output,
                is_error: status == "failed",
                status,
                subagent: None,
                children: Vec::new(),
            }
        }
        "mcpToolCall" => {
            let status = codex_status(item, started);
            let server = item.get("server").and_then(Value::as_str).unwrap_or("MCP");
            let tool = item.get("tool").and_then(Value::as_str).unwrap_or("tool");
            ChatRow::Tool {
                id: id.to_string(),
                name: format!("{server}/{tool}"),
                input: item.get("arguments").cloned().unwrap_or(Value::Null),
                output: codex_result_text(item.get("result").or_else(|| item.get("error"))),
                is_error: status == "failed" || item.get("error").is_some_and(|value| !value.is_null()),
                status,
                subagent: None,
                children: Vec::new(),
            }
        }
        "dynamicToolCall" => {
            let status = codex_status(item, started);
            ChatRow::Tool {
                id: id.to_string(),
                name: item.get("tool").and_then(Value::as_str).unwrap_or("tool").to_string(),
                input: item.get("arguments").cloned().unwrap_or(Value::Null),
                output: codex_result_text(item.get("contentItems")),
                is_error: status == "failed" || item.get("success").and_then(Value::as_bool) == Some(false),
                status,
                subagent: None,
                children: Vec::new(),
            }
        }
        "subAgentActivity" => {
            let status = match item.get("kind").and_then(Value::as_str) {
                Some("completed") => "completed",
                Some("interrupted" | "canceled" | "cancelled") => "canceled",
                _ => "running",
            };
            let path = item.get("agentPath").and_then(Value::as_str);
            ChatRow::Tool {
                id: id.to_string(),
                name: "Task".to_string(),
                input: json!({
                    "description":path,
                    "agentThreadId":item.get("agentThreadId").cloned().unwrap_or(Value::Null)
                }),
                output: previous_output,
                is_error: false,
                status,
                subagent: Some(SubagentInfo {
                    title: Some("Codex subagent".to_string()),
                    description: path.map(str::to_string),
                    ..previous_subagent.unwrap_or_default()
                }),
                children: previous_children,
            }
        }
        "collabAgentToolCall" => {
            let status = codex_status(item, started);
            let mut facts = previous_subagent.unwrap_or_default();
            if let Some(value) = item.get("tool").and_then(Value::as_str) {
                facts.title = Some(value.to_string());
            }
            if let Some(value) = item.get("prompt").and_then(Value::as_str) {
                facts.description = Some(value.to_string());
            }
            if let Some(value) = item.get("model").and_then(Value::as_str) {
                facts.model = Some(value.to_string());
            }
            ChatRow::Tool {
                id: id.to_string(),
                name: "Task".to_string(),
                input: json!({
                    "description":item.get("tool").cloned().unwrap_or(Value::Null),
                    "prompt":item.get("prompt").cloned().unwrap_or(Value::Null),
                    "model":item.get("model").cloned().unwrap_or(Value::Null),
                    "receiverThreadIds":item.get("receiverThreadIds").cloned().unwrap_or_else(|| json!([]))
                }),
                output: None,
                is_error: status == "failed",
                status,
                subagent: Some(facts),
                children: previous_children,
            }
        }
        "webSearch" => {
            let status = if started { "running" } else { "completed" };
            ChatRow::Tool {
                id: id.to_string(),
                name: "WebSearch".to_string(),
                input: json!({"query":item.get("query").cloned().unwrap_or(Value::Null)}),
                output: codex_result_text(item.get("results")),
                is_error: false,
                status,
                subagent: None,
                children: Vec::new(),
            }
        }
        "imageView" => ChatRow::Tool {
            id: id.to_string(),
            name: "Read".to_string(),
            input: json!({"file_path":item.get("path").cloned().unwrap_or(Value::Null)}),
            output: None,
            is_error: false,
            status: if started { "running" } else { "completed" },
            subagent: None,
            children: Vec::new(),
        },
        "imageGeneration" => {
            let status = codex_status(item, started);
            ChatRow::Tool {
                id: id.to_string(),
                name: "ImageGeneration".to_string(),
                input: json!({"revisedPrompt":item.get("revisedPrompt").cloned().unwrap_or(Value::Null)}),
                output: codex_result_text(
                    item.get("savedPath")
                        .filter(|value| !value.is_null())
                        .or_else(|| item.get("result"))
                        .or_else(|| item.get("failure")),
                ),
                is_error: status == "failed",
                status,
                subagent: None,
                children: Vec::new(),
            }
        }
        "plan" => ChatRow::Tool {
            id: id.to_string(),
            name: "ExitPlanMode".to_string(),
            input: json!({"plan":item.get("text").cloned().unwrap_or(Value::Null)}),
            output: None,
            is_error: false,
            status: if started { "running" } else { "completed" },
            subagent: None,
            children: Vec::new(),
        },
        "contextCompaction" => {
            if let Some(parent_path) = parent_path {
                place_codex(
                    &mut proc.timeline.lock().unwrap(),
                    Some(parent_path),
                    ChatRow::Compaction {
                        id: id.to_string(),
                        status: if started { "loading" } else { "completed" },
                        trigger: Some("auto".to_string()),
                        pre_tokens: None,
                    },
                );
            } else {
                handle_compaction(proc, !started, Some("auto".to_string()), None);
            }
            return;
        }
        _ => return,
    };
    place_codex(&mut proc.timeline.lock().unwrap(), parent_path, row);
    if matches!(item_type, "collabAgentToolCall" | "subAgentActivity") {
        let mut task_path = parent_path.unwrap_or_default().to_vec();
        task_path.push(id.to_string());
        register_codex_subagent_threads(proc, task_path, item);
    }
}

fn codex_status(item: &Value, started: bool) -> &'static str {
    if started {
        return "running";
    }
    match item.get("status").and_then(Value::as_str) {
        Some("inProgress") => "running",
        Some("completed") | None => "completed",
        Some(_) => "failed",
    }
}

fn codex_result_text(value: Option<&Value>) -> Option<String> {
    match value {
        None | Some(Value::Null) => None,
        Some(Value::String(text)) => Some(text.clone()),
        Some(value) => serde_json::to_string_pretty(value).ok(),
    }
}

#[cfg(test)]
fn upsert_codex_plan(proc: &Arc<ChatProcess>, params: &Value) {
    upsert_codex_plan_at(proc, params, None);
}

fn upsert_codex_plan_at(
    proc: &Arc<ChatProcess>,
    params: &Value,
    parent_path: Option<&[String]>,
) {
    let Some(turn_id) = params.get("turnId").and_then(Value::as_str) else { return };
    let todos = params
        .get("plan")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .map(|step| {
            let status = match step.get("status").and_then(Value::as_str) {
                Some("inProgress") => "in_progress",
                Some("completed") => "completed",
                _ => "pending",
            };
            json!({"content":step.get("step").cloned().unwrap_or(Value::Null),"status":status})
        })
        .collect::<Vec<_>>();
    place_codex(&mut proc.timeline.lock().unwrap(), parent_path, ChatRow::Tool {
        id: format!("plan-{turn_id}"),
        name: "TodoWrite".to_string(),
        input: json!({"todos":todos}),
        output: params.get("explanation").and_then(Value::as_str).map(str::to_string),
        is_error: false,
        status: "completed",
        subagent: None,
        children: Vec::new(),
    });
}

fn handle_codex_request(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    request_id: Value,
    method: &str,
    params: Value,
) {
    let key = codex_protocol::request_key(&request_id);
    let mut payload = match method {
        // The card offers every standing rule this request allows: for the session, as an execpolicy
        // prefix, or as a network rule for the host the command wants to reach.
        "item/commandExecution/requestApproval" => codex::command_approval_payload(&key, &params),
        "item/fileChange/requestApproval" => {
            let item_id = params.get("itemId").and_then(Value::as_str).unwrap_or("");
            let input = match proc.timeline.lock().unwrap().get(item_id) {
                Some(ChatRow::Tool { input, .. }) => input.clone(),
                _ => json!({"reason":params.get("reason").cloned().unwrap_or(Value::Null)}),
            };
            json!({
                "id":key,
                "tool_name":"FileChange",
                "display_name":"Codex",
                "description":params.get("reason").cloned().unwrap_or(Value::Null),
                "input":input
            })
        }
        "item/tool/requestUserInput" | "tool/requestUserInput" => {
            let raw = params.get("questions").and_then(Value::as_array).cloned().unwrap_or_default();
            let questions = raw
                .iter()
                .filter_map(|question| {
                    let text = question.get("question").and_then(Value::as_str)?;
                    let header = question.get("header").and_then(Value::as_str).unwrap_or(text);
                    Some(json!({
                        "id":question.get("id").cloned().unwrap_or_else(|| json!(text)),
                        "question":text,
                        "header":header,
                        "options":question.get("options").cloned().unwrap_or_else(|| json!([])),
                        "multiSelect":false,
                        "allowOther":question.get("isOther").and_then(Value::as_bool).unwrap_or(true),
                        "allowEmpty":!params.get("isBlocking").and_then(Value::as_bool).unwrap_or(true)
                    }))
                })
                .collect::<Vec<_>>();
            json!({
                "id":key,
                "tool_name":"AskUserQuestion",
                "display_name":"Codex",
                "input":{"questions":questions},
                "_codexQuestions":raw,
                "_codexItemId":params.get("itemId").cloned().unwrap_or(Value::Null)
            })
        }
        "item/permissions/requestApproval" => json!({
            "id":key,
            "tool_name":"Permissions",
            "display_name":"Codex",
            "description":params.get("reason").cloned().unwrap_or(Value::Null),
            "input":{
                "cwd":params.get("cwd").cloned().unwrap_or(Value::Null),
                "permissions":params.get("permissions").cloned().unwrap_or_else(|| json!({}))
            },
            "permission_suggestions":[{
                "type":"codexAcceptForSession",
                "destination":"session",
                "subject":"these permissions"
            }]
        }),
        // The same form card Claude's elicitations use: a schema drawn field by field, or a URL to
        // finish something in the browser, with accept, decline and cancel as its three answers.
        "mcpServer/elicitation/request" => codex::elicitation_payload(&key, &params),
        _ => {
            let _ = proc.write(&json!({
                "id":request_id,
                "error":{"code":-32601,"message":format!("Unsupported Codex request: {method}")}
            }));
            return;
        }
    };
    payload["_codexRequestId"] = request_id;
    payload["_codexMethod"] = json!(method);
    payload["_codexParams"] = params.clone();
    // Only blocking requests for the root turn affect its output throughput estimate.
    let root = proc.agent_session_id.lock().unwrap().clone();
    if codex_notification_thread_id(&params).is_some_and(|id| root.as_deref() == Some(id))
        && params.get("isBlocking").and_then(Value::as_bool) != Some(false)
    {
        proc.extras.lock().unwrap().generation.codex_request(&key, now_ms());
    }
    // File changes may be accepted for the rest of the session; commands carry their own, richer offers.
    if method == "item/fileChange/requestApproval" {
        payload["permission_suggestions"] = json!([{
            "type":"codexAcceptForSession",
            "destination":"session",
            "subject":"file changes"
        }]);
    }
    if crate::agent::plan_execute::intercepts_user_question(
        app,
        session_id,
        payload.get("tool_name").and_then(Value::as_str),
    ) {
        let _ = proc.write(&codex_protocol::permission_response(
            &payload,
            false,
            None,
            None,
            Some(crate::agent::plan_execute::ORCHESTRATED_QUESTION_DISABLED_REASON),
        ));
        let input = payload.get("input").cloned().unwrap_or(Value::Null);
        proc.timeline.lock().unwrap().upsert(ChatRow::Tool {
            id: payload
                .get("_codexItemId")
                .and_then(Value::as_str)
                .unwrap_or(&key)
                .to_string(),
            name: "AskUserQuestion".to_string(),
            input,
            output: Some(crate::agent::plan_execute::ORCHESTRATED_QUESTION_DISABLED_REASON.to_string()),
            is_error: true,
            status: "failed",
            subagent: None,
            children: Vec::new(),
        });
        return;
    }
    record_permission(app, session_id, proc, key, payload);
}

/// A turn finished. Whatever was typed while it ran now goes out, one message per turn.
///
/// The state stays `Working` while the queue drains: from where the user sits the agent never stopped, and
/// flashing the session back to idle between two of their own messages would only look like a stall.
fn handle_turn_end(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    subtype: &str,
    reported_duration_ms: Option<u64>,
) {
    let end = {
        let mut turn = proc.turn.lock().unwrap();
        // The result of a turn already stopped here. That turn was concluded when it was stopped, and
        // ending again now would end whatever was sent since.
        if turn.stale_results > 0 {
            turn.stale_results -= 1;
            return;
        }
        let end = take_turn_end(app, proc, &mut turn);
        turn.suggestion = prompt_suggestions::Suggestion::after_turn(
            proc.kind == SessionKind::Claude && subtype == "success" && !end.interrupted && end.next.is_none() && !end.background,
        );
        end
    };
    finish_turn_end(app, session_id, proc, subtype, reported_duration_ms, end);
}

/// What ending a turn decided under the turn lock, carried out by `finish_turn_end` once it is released.
struct TurnEnd {
    next: Option<QueuedMessage>,
    interrupted: bool,
    started_at: Option<u64>,
    background: bool,
}

fn take_turn_end(app: &AppCtx, proc: &Arc<ChatProcess>, turn: &mut TurnQueue) -> TurnEnd {
    let interrupted = std::mem::take(&mut turn.interrupted);
    let started_at = turn.started_at.take();
    turn.waking = None;
    let TurnQueue { active_tasks, foreground_tasks, .. } = &mut *turn;
    for id in foreground_tasks.drain() {
        active_tasks.remove(&id);
    }
    let next = if app.chat().closing.load(Ordering::Relaxed) || turn.steering || turn.waiting.is_empty() || auth::blocks_queue(proc) {
        turn.running = false;
        None
    } else {
        // Stays running: the message about to go out is the next turn, without an idle gap between.
        Some(turn.waiting.remove(0))
    };
    TurnEnd { next, interrupted, started_at, background: background_pending(turn) }
}

fn finish_turn_end(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    subtype: &str,
    reported_duration_ms: Option<u64>,
    end: TurnEnd,
) {
    let completed_at = now_ms();
    let TurnEnd { next, interrupted, started_at, background } = end;
    if let Some(duration_ms) = reported_duration_ms.or_else(|| {
        started_at.map(|started| completed_at.saturating_sub(started))
    }) {
        proc.timeline.lock().unwrap().finish_latest_turn(duration_ms);
    }
    crate::diagnostics::record("INFO","agent_turn_end",json!({"sessionId":session_id,"status":if interrupted{"cancelled"}else if subtype=="success"{"success"}else{"completed"},"durationMs":reported_duration_ms.or_else(||started_at.map(|started|completed_at.saturating_sub(started)))}));
    report_auto_continue(app, session_id, proc, subtype, interrupted);
    // A turn stopped on purpose reports itself as failed. That is the interrupt working, not a fault.
    if subtype != "success" && !interrupted {
        proc.timeline.lock().unwrap().upsert(ChatRow::Error {
            id: format!("e-{subtype}"),
            message: format!("The turn ended with: {subtype}"),
        });
    }
    if interrupted {
        emit(app, session_id, json!({"type":"turnInterrupted"}));
    }
    let Some(item) = next else {
        // The turn is over, but background work it left running is not. Claude answers that work in a turn
        // of its own when it finishes, and that turn's end is the one that means the work is done.
        if background {
            emit_state(app, session_id, AgentState::Background);
            settle_background_state(app, session_id, proc);
        } else {
            emit_state(app, session_id, idle_turn_state(proc));
        }
        emit(app, session_id, json!({"type":"turnCompleted"}));
        crate::search::reindex_session_quiet(app, session_id);
        // Notify any external plugin watching this session so it can run post-turn memory guards,
        // quiet-reply checks, or IM thread replies without polling.
        {
            let (final_text, wrote_files) = {
                let tl = proc.timeline.lock().unwrap();
                let mut text = String::new();
                let mut files: Vec<String> = Vec::new();
                for row in tl.rows.iter().rev() {
                    match row {
                        ChatRow::User { .. } => break,
                        ChatRow::Assistant { text: t, .. } if text.is_empty() && !t.trim().is_empty() => {
                            text = t.clone();
                        }
                        ChatRow::Tool { name, input, .. } => {
                            let lower = name.to_ascii_lowercase();
                            if lower.contains("write") || lower.contains("edit") || lower.contains("file") {
                                for key in ["file_path", "path", "target_file", "TargetFile"] {
                                    if let Some(p) = input.get(key).and_then(Value::as_str) {
                                        if !files.iter().any(|x| x == p) {
                                            files.push(p.to_string());
                                        }
                                    }
                                }
                            }
                        }
                        _ => {}
                    }
                }
                (text, files)
            };
            let turn_status = if interrupted { "cancelled" } else if subtype == "success" { "success" } else { subtype };
            app.plugins().notify_session_turn_ended(session_id, turn_status, &final_text, wrote_files);
            crate::scheduler::on_session_turn_ended(app, session_id, turn_status, &final_text);
        }
        // The view that asked for this went away while the turn was running; now that the turn is
        // over and nothing waits behind it, the process has nothing left to do.
        release_if_idle(app, session_id, proc);
        return;
    };
    emit_queue(app, session_id, &proc);
    if let Err(e) = dispatch(app,session_id,proc,&item.text,&item.images,Some(&item.id)) {
        if e.written {
            emit(app, session_id, json!({"type":"error","message":e.message}));
            return;
        }
        let mut turn = proc.turn.lock().unwrap();
        turn.running = false;
        turn.started_at = None;
        drop(turn);
        emit_queue(app,session_id,proc);
        emit(app, session_id, json!({"type":"error","message":e.message}));
        emit(app, session_id, json!({"type":"turnCompleted"}));
        emit_state(app, session_id, idle_turn_state(proc));
    }
}

/// Write a temporary 0600 Claude `--mcp-config` JSON file for a plugin-managed session.
fn write_session_claude_mcp_config(
    app: &AppCtx,
    session_id: &str,
    servers: &[Value],
) -> Result<std::path::PathBuf, String> {
    let dir = app.data_dir()?.join("plugins").join("runtime-mcp");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut map = serde_json::Map::new();
    for (idx, srv) in servers.iter().enumerate() {
        let name = srv
            .get("name")
            .and_then(Value::as_str)
            .map(str::to_string)
            .unwrap_or_else(|| format!("plugin_mcp_{idx}"));
        let mut obj = srv.clone();
        if let Some(m) = obj.as_object_mut() {
            m.remove("name");
        }
        map.insert(name, obj);
    }
    let path = dir.join(format!("{session_id}.json"));
    let body = serde_json::to_string_pretty(&json!({ "mcpServers": map }))
        .map_err(|e| e.to_string())?;
    std::fs::write(&path, body).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(path)
}

/// Tell automatic continuation how the turn ended, with the reset time when a usage limit refused it.
fn report_auto_continue(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, subtype: &str, interrupted: bool) {
    use super::auto_continue::{self, TurnOutcome};
    let (hit, claude, codex) = {
        let mut extras = proc.extras.lock().unwrap();
        (std::mem::take(&mut extras.usage_limit_hit), extras.rate_limit.clone(), extras.codex_rate_limits.clone())
    };
    if interrupted {
        return auto_continue::turn_ended(app, session_id, TurnOutcome::Other);
    }
    if !hit {
        let outcome = if subtype == "success" { TurnOutcome::Succeeded } else { TurnOutcome::Other };
        return auto_continue::turn_ended(app, session_id, outcome);
    }
    match proc.kind {
        SessionKind::Claude => {
            // A rate-limit error without a refused quota is a short-term limit the next message can retry.
            let Some(reset) = auto_continue::claude_reset(claude.as_ref()) else {
                return auto_continue::turn_ended(app, session_id, TurnOutcome::Other);
            };
            auto_continue::turn_ended(app, session_id, TurnOutcome::LimitReached(Some(reset)));
        }
        SessionKind::Codex => {
            if let Some(reset) = auto_continue::codex_reset(&auto_continue::codex_windows(&codex), false) {
                return auto_continue::turn_ended(app, session_id, TurnOutcome::LimitReached(Some(reset)));
            }
            if !auto_continue::enabled(app) {
                return auto_continue::turn_ended(app, session_id, TurnOutcome::Other);
            }
            // The app-server did not report the exhausted window; ask the account directly, off this reader.
            let (app, session_id) = (app.clone(), session_id.to_string());
            let expected = Arc::clone(proc);
            std::thread::spawn(move || {
                let usage = crate::agent::usage_store::refresh(&app, Some(crate::agent::usage_store::Provider::Codex), true);
                let reset = usage.codex.data.as_ref().and_then(|data| {
                    auto_continue::codex_reset(data.primary.iter().chain(data.secondary.iter()), true)
                });
                let _callback = expected.callbacks.read().unwrap();
                if app.chat().owns_process(&session_id,&expected) && !expected.released.load(Ordering::Relaxed) {
                    auto_continue::turn_ended(&app, &session_id, TurnOutcome::LimitReached(reset));
                }
            });
        }
        SessionKind::Antigravity => {
            auto_continue::turn_ended(app, session_id, TurnOutcome::LimitReached(acp::take_usage_limit_reset(proc)))
        }
        // OpenCode Go v2 errors carry no reset time; the pane then says the task will not continue on its own.
        kind if kind.uses_opencode() => {
            auto_continue::turn_ended(app, session_id, TurnOutcome::LimitReached(opencode::take_usage_limit_reset(proc)))
        }
        _ => auto_continue::turn_ended(app, session_id, TurnOutcome::Other),
    }
}

/// Ask the agent to stop what it is doing, with the turn's own lock already held.
///
/// The agent ends an interrupted turn by reporting a failure. That failure is the interrupt working, so
/// the turn is marked as asked-for and the timeline grows no error row for it — but only when a turn was
/// actually running, or the mark would sit there and swallow the next real failure.
///
/// A running Claude turn ends here, without waiting for its result: under load the reader can trail the
/// agent by minutes, and the session would keep showing working long after the agent stopped. The caller
/// carries out the returned end with `finish_turn_end` once the lock is released; its result, whenever it
/// arrives, is then passed over (see `stale_results`).
fn interrupt_locked(app: &AppCtx, proc: &Arc<ChatProcess>, turn: &mut TurnQueue) -> Result<Option<TurnEnd>, String> {
    if proc.kind == SessionKind::Zcode && turn.running && proc.zcode.lock().unwrap().startup_prompt.take().is_some() {
        let started_at = turn.started_at.take();
        turn.running = false;
        turn.interrupted = false;
        return Ok(Some(TurnEnd {
            next: None,
            interrupted: true,
            started_at,
            background: false,
        }));
    }
    let previous = turn.interrupted;
    if let Err(error) = send_interrupt_locked(proc, turn) {
        turn.interrupted = previous;
        return Err(error);
    }
    if proc.kind == SessionKind::Antigravity && turn.running && !acp::has_active_prompt(proc) {
        antigravity_tasks::abort_reactive_turn(proc);
        return Ok(Some(take_turn_end(app, proc, turn)));
    }
    if proc.kind != SessionKind::Claude || !turn.running {
        return Ok(None);
    }
    turn.stale_results += 1;
    Ok(Some(take_turn_end(app, proc, turn)))
}

fn send_interrupt_locked(proc: &Arc<ChatProcess>, turn: &mut TurnQueue) -> Result<(), String> {
    turn.interrupted = turn.running;
    if proc.kind.uses_opencode() {
        if !turn.running {
            return Ok(());
        }
        return opencode::abort(proc);
    }
    if matches!(proc.kind, SessionKind::Pi | SessionKind::Omp) {
        if !turn.running {
            return Ok(());
        }
        return pi::abort(proc);
    }
    if proc.kind == SessionKind::Zcode {
        if !turn.running {
            return Ok(());
        }
        return zcode::stop(proc);
    }
    if acp_protocol::supported(proc.kind) {
        if !turn.running {
            return Ok(());
        }
        return acp::cancel(proc);
    }
    if proc.kind == SessionKind::Codex {
        if !turn.running {
            return Ok(());
        }
        let thread_id = proc
            .agent_session_id
            .lock()
            .unwrap()
            .clone()
            .ok_or("Codex has not opened its thread yet")?;
        let Some(turn_id) = proc.current_turn.lock().unwrap().clone() else {
            // `turn/started` sends the interrupt as soon as the native turn id is known.
            return Ok(());
        };
        let id = proc.request_id("interrupt");
        proc.write(&codex_protocol::turn_interrupt(&id, &thread_id, &turn_id))
    } else {
        let id = proc.request_id("interrupt");
        proc.write(&protocol::control_request(&id, protocol::interrupt()))
    }
}

/// The row for a message the user sends: a bubble, or the command row when the text is the context
/// message shell mode hands the agent. The one place that decides, so tags never reach a bubble.
pub(super) fn user_row(id: String, text: &str, images: Vec<ChatImage>, at: Option<i64>) -> ChatRow {
    if images.is_empty() {
        if let Some(ctx) = super::shell::parse_context(text) {
            let mut row = super::shell::row(id, at, &ctx, ctx.status());
            if let ChatRow::Shell { source_text, .. } = &mut row { *source_text = text.to_string(); }
            return row;
        }
    }
    ChatRow::User { id, text: text.to_string(), images, at }
}

const CHILD_REAP_TIMEOUT: Duration = Duration::from_secs(2);

/// Probe under the Child mutex before signalling: an unreaped child cannot have its PID recycled.
fn terminate_owned(child: &mut std::process::Child) {
    if child.try_wait().is_ok_and(|status|status.is_none()) { crate::host::kill_process_tree(child); }
}

fn proc_reap_timeout(proc: &ChatProcess) -> Duration {
    #[cfg(test)]
    if let Some(custom) = *proc.reap_timeout_override.lock().unwrap() {
        return custom;
    }
    let _ = proc;
    CHILD_REAP_TIMEOUT
}

fn spawn_background_reaper(proc: &Arc<ChatProcess>) {
    if proc.reaper_spawned.swap(true, Ordering::Relaxed) {
        return;
    }
    let proc = proc.clone();
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_millis(250));
            #[cfg(test)]
            if proc.simulate_unreapable.load(Ordering::Relaxed) {
                continue;
            }
            match proc.child.lock().unwrap().try_wait() {
                Ok(Some(_)) | Err(_) => break,
                Ok(None) => {}
            }
        }
    });
}

fn poll_child_exit(session_id: &str, proc: &Arc<ChatProcess>, timeout: Duration) -> std::io::Result<Option<std::process::ExitStatus>> {
    let deadline = Instant::now() + timeout;
    loop {
        let simulated_stuck = {
            #[cfg(test)]
            { proc.simulate_unreapable.load(Ordering::Relaxed) }
            #[cfg(not(test))]
            { false }
        };
        if !simulated_stuck {
            if let Some(status) = proc.child.lock().unwrap().try_wait()? {
                return Ok(Some(status));
            }
        }
        if Instant::now() >= deadline {
            crate::diagnostics::record("WARN", "agent_chat", json!({
                "sessionId": session_id,
                "pid": proc.pid,
                "event": "child_reap_timeout",
                "timeoutMs": timeout.as_millis() as u64,
            }));
            spawn_background_reaper(proc);
            return Ok(None);
        }
        std::thread::sleep(Duration::from_millis(10));
    }
}

/// Signal the owned process tree and wait up to a bounded deadline without holding the child mutex
/// across kernel sleeps, so a process wedged in uninterruptible kernel exit (`?E` / `U`) never blocks
/// starts, stops, or callbacks indefinitely.
fn reap_terminated_process(session_id: &str, proc: &Arc<ChatProcess>) -> std::io::Result<Option<std::process::ExitStatus>> {
    {
        let mut child = proc.child.lock().unwrap();
        terminate_owned(&mut child);
    }
    poll_child_exit(session_id, proc, proc_reap_timeout(proc))
}

fn wait_exited_process(session_id: &str, proc: &Arc<ChatProcess>) -> Option<i32> {
    poll_child_exit(session_id, proc, proc_reap_timeout(proc))
        .ok()
        .flatten()
        .and_then(|s| s.code())
}

fn terminate_and_reap_raw_child(mut child: std::process::Child, timeout: Duration) {
    terminate_owned(&mut child);
    let deadline = Instant::now() + timeout;
    loop {
        match child.try_wait() {
            Ok(Some(_)) | Err(_) => return,
            Ok(None) if Instant::now() >= deadline => {
                std::thread::spawn(move || { let _ = child.wait(); });
                return;
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(10)),
        }
    }
}

fn verify_native_identity(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, id: &str) -> bool {
    if proc.identity_checked.load(Ordering::Relaxed) { return true; }
    if proc.expected_native.lock().unwrap().as_ref().is_some_and(|expected|expected!=id) {
        emit(app,session_id,json!({"type":"error","message":"The agent opened a different native conversation. Recovery was stopped to preserve the original history."}));
        fail_codex_start(app,session_id,proc);
        return false;
    }
    if let Some(owner) = proc.owner.lock().unwrap().as_mut() {
        if let Err(error) = owner.native(app,&format!("{}:{id}",proc.kind.as_str())) {
            emit(app,session_id,json!({"type":"error","message":error}));
            fail_codex_start(app,session_id,proc);
            return false;
        }
    }
    proc.identity_checked.store(true,Ordering::Relaxed);
    true
}

fn claim_native_writer(app: &AppCtx, proc: &ChatProcess) -> Result<(), String> {
    if let Some(native) = proc.agent_session_id.lock().unwrap().as_ref() {
        if let Some(owner) = proc.owner.lock().unwrap().as_mut() {
            owner.native(app,&format!("{}:{native}",proc.kind.as_str()))?;
        }
    }
    Ok(())
}

/// A translated Claude message carries the UUID its translation is recorded under; any other message
/// gets one derived from its row. Either is registered so Claude's replay acknowledgement confirms it.
fn write_claude_user_message(app: &AppCtx, session_id: &str, proc: &ChatProcess, row: &str, text: &str, images: &[ChatImage]) -> Result<(),String> {
    let preset=if proc.kind==SessionKind::Claude {super::super::translation::claude_message_uuid(app,session_id,row)?} else {None};
    claude_identity::write(session_id,proc,row,text,images,preset)
}

fn steer_receipt(proc: &ChatProcess) -> &'static str {
    let blocked = proc.permissions.lock().unwrap().values()
        .any(|request| proc.kind != SessionKind::Codex || request["asyncQuestion"] != true);
    if blocked { "blocked" } else { "steered" }
}

fn idle_turn_state(proc: &ChatProcess) -> AgentState {
    if proc.kind == SessionKind::Codex {
        codex::question_state(proc, false)
    } else {
        AgentState::Waiting
    }
}

/// Submit a prompt to the active turn without changing its clock or draining its queue.
fn dispatch_steer(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    text: &str,
    images: &[ChatImage],
    message_id: Option<&str>,
) -> Result<(), String> {
    if app.chat().closing.load(Ordering::Relaxed) { return Err("The application is shutting down.".into()); }
    if acp_protocol::supported(proc.kind) {
        acp::validate(proc, "steer", images.len())?;
    }
    let commands = proc.commands.lock().unwrap().clone();
    let normalized = skills::native_text(text, &commands);
    let text = normalized.as_ref();
    let row_id = message_id.map(str::to_owned).unwrap_or_else(|| format!("u-{}", proc.next_request.fetch_add(1, Ordering::Relaxed)));
    let sent_at = now_ms();
    if proc.kind==SessionKind::Codex {
        if proc.agent_session_id.lock().unwrap().is_none() { return Err("Codex has not opened its thread yet".into()); }
        if proc.current_turn.lock().unwrap().is_none() { return Err("Codex is still starting its turn. Retry steering once the turn has started.".into()); }
    }
    claim_native_writer(app,proc)?;
    if let Some(id) = message_id { super::submissions::begin_dispatch(&app.db().conn.lock().unwrap(), session_id, id)?; }
    match proc.kind {
        SessionKind::Codex => {
            let thread_id = proc.agent_session_id.lock().unwrap().clone()
                .ok_or("Codex has not opened its thread yet")?;
            let turn_id = proc.current_turn.lock().unwrap().clone()
                .ok_or("Codex is still starting its turn. Retry steering once the turn has started.")?;
            let client=codex_identity::client(proc,&row_id,&thread_id)?;
            // A refusal belongs to this submission, not to the running turn.
            proc.request_and_write("turn_steer", |id| {
                let envelope=codex_identity::request(skills::with_inputs(codex_protocol::turn_steer(id, &thread_id, &turn_id, "", &[]), text, &commands),client.as_deref());
                proc.write_codex_input(&envelope,text,images,None)
            })?;
            proc.user_targets.lock().unwrap().entry(row_id.clone()).or_insert(super::history::RewindTarget {
                message_id: turn_id.clone(), last_message_id: None, turn_id: Some(turn_id), text: text.to_string(),
            });
        }
        kind if kind.uses_opencode() => opencode::steer(proc, &row_id, text, images)?,
        SessionKind::Pi | SessionKind::Omp => pi::steer(proc, text, images)?,
        // `guide` delivery joins the running turn at its next tool boundary; ZCode queues the message
        // itself when the turn has no boundary left, so the receipt below stays honest either way.
        SessionKind::Zcode => zcode::steer(app, session_id, proc, &row_id, text, images)?,
        SessionKind::Antigravity => {
            acp::track_user_row(proc, &row_id);
            acp::steer(proc, text, images)?;
            antigravity_tasks::ensure_poller(app, session_id, proc);
            acp::start_prompt_watchdog(app, session_id, proc);
        }
        SessionKind::Claude => write_claude_user_message(app,session_id,proc,&row_id,text,images)?,
        _ => proc.write_source(|writer|outgoing_wire::claude(writer,text,images,None))?,
    }
    if !proc.kind.uses_opencode() && !super::shell::is_tagged(text) {
        crate::agent::server::try_auto_rename(app, session_id, text);
    }
    let row=user_row(row_id,text,images.to_vec(),Some(sent_at as i64));
    proc.timeline.lock().unwrap().upsert(row);
    if let Some(id) = message_id {
        let receipt = steer_receipt(proc);
        super::submissions::finish_dispatch(&app.db().conn.lock().unwrap(), session_id, id, receipt)?;
    }
    emit(app, session_id, json!({"type":"steerAccepted"}));
    Ok(())
}

// A lost receipt does not end a turn that was already written to the provider.
struct DispatchFailure {
    message: String,
    written: bool,
}

impl From<String> for DispatchFailure {
    fn from(message: String) -> Self { Self { message, written:false } }
}

impl From<&str> for DispatchFailure {
    fn from(message: &str) -> Self { message.to_string().into() }
}

/// Write a user turn and show it immediately, without waiting for the agent to echo it back.
///
/// The caller has already marked the turn running; this only puts the message on the wire.
fn dispatch(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    text: &str,
    images: &[ChatImage],
    message_id: Option<&str>,
) -> Result<(), DispatchFailure> {
    if app.chat().closing.load(Ordering::Relaxed) { return Err("The application is shutting down.".into()); }
    // A message queued while the handshake was still running reaches here once it has answered; check the
    // model's image capability before anything is recorded as dispatched.
    if acp_protocol::supported(proc.kind) {
        acp::validate(proc, "queue", images.len())?;
    }
    let commands = proc.commands.lock().unwrap().clone();
    let normalized = skills::native_text(text, &commands);
    let text = normalized.as_ref();
    let sent_at = now_ms();
    claim_native_writer(app,proc)?;
    let (turn_started_at, newly_started) = {
        let mut turn = proc.turn.lock().unwrap();
        turn.suggestion = Default::default();
        match turn.started_at {
            Some(started_at) => (started_at, false),
            None => {
                turn.started_at = Some(sent_at);
                (sent_at, true)
            }
        }
    };
    if newly_started { proc.extras.lock().unwrap().generation = generation::GenerationTiming::default(); }
    let row_id = message_id.map(str::to_owned).unwrap_or_else(|| format!("u-{}", proc.next_request.fetch_add(1, Ordering::Relaxed)));
    if let Some(id) = message_id { super::submissions::begin_dispatch(&app.db().conn.lock().unwrap(), session_id, id)?; }
    let row=user_row(row_id.clone(),text,images.to_vec(),Some(sent_at as i64));
    proc.timeline.lock().unwrap().upsert(row);
    // Publish the clock before a fast provider can complete the turn on its reader thread.
    if newly_started {
        emit(app, session_id, json!({"type":"turnStarted","startedAt":turn_started_at}));
    }
    emit_state(
        app,
        session_id,
        if proc.kind == SessionKind::Codex { codex::question_state(proc, true) } else { AgentState::Working },
    );
    if proc.kind.uses_opencode() {
        opencode::dispatch(app, session_id, proc, &row_id, text, images)?;
    } else if matches!(proc.kind, SessionKind::Pi | SessionKind::Omp) {
        pi::dispatch(proc, text, images)?;
    } else if proc.kind == SessionKind::Zcode {
        zcode::dispatch(app, session_id, proc, &row_id, text, images)?;
    } else if acp_protocol::supported(proc.kind) {
        acp::track_user_row(proc, &row_id);
        acp::dispatch(proc, text, images)?;
        if proc.kind == SessionKind::Antigravity {
            antigravity_tasks::ensure_poller(app, session_id, proc);
            acp::start_prompt_watchdog(app, session_id, proc);
        }
    } else if proc.kind == SessionKind::Codex {
        let thread_id = proc
            .agent_session_id
            .lock()
            .unwrap()
            .clone()
            .ok_or("Codex has not opened its thread yet")?;
        let current_turn = proc.current_turn.lock().unwrap().clone();
        let client=codex_identity::client(proc,&row_id,&thread_id)?;
        let id = proc.request_id(if current_turn.is_some() { "turn_steer" } else { "turn_start" });
        if let Some(turn_id) = current_turn {
            proc.user_targets.lock().unwrap().entry(row_id.clone()).or_insert(
                super::history::RewindTarget {
                    message_id: turn_id.clone(),
                    last_message_id: None, turn_id: Some(turn_id.clone()),
                    text: text.to_string(),
                },
            );
            let envelope=codex_identity::request(skills::with_inputs(codex_protocol::turn_steer(&id, &thread_id, &turn_id, "", &[]), text, &commands),client.as_deref());
            proc.write_codex_input(&envelope,text,images,None)?;
        } else {
            proc.pending_user_rows.lock().unwrap().push(row_id.clone());
            let model = proc.model.lock().unwrap().clone();
            let effort = proc.effort.lock().unwrap().clone();
            let mode = proc.mode.lock().unwrap().clone();
            let collaboration_mode = proc.collaboration_mode.lock().unwrap().clone();
            let collaboration_preset_effort = collaboration_mode.as_deref().and_then(|selected| {
                proc.collaboration_modes
                    .lock()
                    .unwrap()
                    .iter()
                    .find(|preset| preset.mode == selected)
                    .and_then(|preset| preset.reasoning_effort.clone())
            });
            let service_tier = proc.service_tier.lock().unwrap().clone();
            let personality = proc.personality.lock().unwrap().clone();
            let envelope=codex_identity::request(skills::with_inputs(codex_protocol::turn_start(
                &id,
                &thread_id,
                "",
                &[],
                codex_protocol::TurnOptions {
                    model: model.as_deref(),
                    effort: effort.as_deref(),
                    mode: &mode,
                    collaboration_mode: collaboration_mode.as_deref(),
                    collaboration_preset_effort: collaboration_preset_effort.as_deref(),
                    service_tier: service_tier.as_deref(),
                    personality: personality.as_deref(),
                },
            ), text, &commands),client.as_deref());
            proc.write_codex_input(&envelope,text,images,Some(&mode))?;
        }
    } else {
        write_claude_user_message(app,session_id,proc,&row_id,text,images)?;
    }
    let receipt = message_id.map(|id|super::submissions::finish_dispatch(&app.db().conn.lock().unwrap(), session_id, id, "sent"))
        .transpose().map_err(|message|DispatchFailure { message, written:true });
    // Direct sends and dequeued messages share this path. Rename only after a successful write;
    // OpenCode supplies its own title through session.updated and must retain its placeholder until then.
    // A shell-mode context message is not a title either: the next real prompt names the session.
    if !proc.kind.uses_opencode() && !super::shell::is_tagged(text) {
        crate::agent::server::try_auto_rename(app, session_id, text);
    }
    receipt.map(|_|())
}

/// Mark the conversation as summarized, and replace that mark once the summary is in place.
///
/// Both halves address the same row, so the marker turns from "compacting" into the finished note where
/// it already sits rather than leaving a stale one behind. The count only moves when a compaction ends,
/// which is what pairs a boundary with the start that preceded it — and a boundary arriving without one,
/// as an automatic compaction may, simply creates the row itself.
fn handle_compaction(
    proc: &Arc<ChatProcess>,
    done: bool,
    trigger: Option<String>,
    pre_tokens: Option<u64>,
) {
    let n = proc.compactions.load(Ordering::Relaxed);
    proc.timeline.lock().unwrap().upsert(ChatRow::Compaction {
        id: format!("c-{n}"),
        status: if done { "completed" } else { "loading" },
        trigger,
        pre_tokens,
    });
    if done {
        proc.compactions.fetch_add(1, Ordering::Relaxed);
    }
}

/// Row id for one content block of one message. Fragments and the final message share it, so the complete
/// text lands on the row its fragments built.
fn block_id(message_id: Option<&str>, index: usize) -> String {
    format!("{}:{index}", message_id.unwrap_or("msg"))
}

fn handle_delta(proc: &Arc<ChatProcess>, delta: Delta) {
    if matches!(delta.kind, DeltaKind::MessageStart) {
        // A message starts with no blocks delivered; a resumed id must not inherit a stale count.
        if let Some(id) = delta.message_id.as_deref() {
            proc.frame_blocks.lock().unwrap().remove(id);
        }
        *proc.current_message.lock().unwrap() = delta.message_id;
        return;
    }
    // Fragments name no message, so the one opened most recently is the one they belong to.
    let message_id = delta
        .message_id
        .or_else(|| proc.current_message.lock().unwrap().clone());
    let id = block_id(message_id.as_deref(), delta.index);
    match delta.kind {
        DeltaKind::Start { block_type, tool_name, tool_use_id } => {
            proc.buffers.lock().unwrap().insert(id.clone(), String::new());
            // A tool call gets its card as soon as it starts, so the view shows it running rather than
            // appearing only once it has finished.
            if block_type == "tool_use" {
                if let (Some(name), Some(call_id)) = (tool_name, tool_use_id) {
                    proc.timeline.lock().unwrap().upsert(ChatRow::Tool {
                        id: call_id,
                        name,
                        input: Value::Null,
                        output: None,
                        is_error: false,
                        status: "running",
                        subagent: None,
                        children: Vec::new(),
                    });
                }
            }
        }
        DeltaKind::Text(text) => {
            let full = append(proc, &id, &text);
            proc.timeline.lock().unwrap().upsert(ChatRow::Assistant {
                at: Some(now_ms() as i64),
                id,
                text: full,
                streaming: true,
                model: None,
                duration_ms: None,
            });
        }
        DeltaKind::Thinking(text) => {
            let full = append(proc, &id, &text);
            proc.timeline.lock().unwrap().upsert(ChatRow::Reasoning {
                id,
                text: full,
                streaming: true,
            });
        }
        DeltaKind::Stop => {}
        DeltaKind::MessageStop => *proc.current_message.lock().unwrap() = None,
        DeltaKind::MessageStart => {}
    }
}

fn append(proc: &Arc<ChatProcess>, id: &str, text: &str) -> String {
    let mut buffers = proc.buffers.lock().unwrap();
    let buffer=buffers.entry(id.into()).or_default();buffer.push_str(text);buffer.clone()
}

/// Apply a complete assistant message, replacing whatever its fragments built.
/// The model an assistant frame reports when no inference happened behind it.
///
/// The agent answers a refused turn — a model the account cannot run, a context window it has not paid
/// for — with an ordinary-looking assistant message whose text is the API error. Only this model value
/// distinguishes it from a real answer, so without the check the failure reads as the agent calmly
/// reciting an error, and the turn looks like it ran.
const SYNTHETIC_MODEL: &str = "<synthetic>";

fn handle_assistant(proc: &Arc<ChatProcess>, message: &Value, parent: Option<&str>) {
    let message_id = message.get("id").and_then(Value::as_str);
    let Some(blocks) = message.get("content").and_then(Value::as_array) else {
        return;
    };
    let refused = message.get("model").and_then(Value::as_str) == Some(SYNTHETIC_MODEL);
    // Blocks are numbered across the whole message, not within this frame. See `frame_blocks`.
    let offset = {
        let mut counts = proc.frame_blocks.lock().unwrap();
        let seen = counts.entry(message_id.unwrap_or("msg").to_string()).or_insert(0);
        let offset = *seen;
        *seen += blocks.len();
        offset
    };
    let mut timeline = proc.timeline.lock().unwrap();
    if let (Some(parent), Some(model)) = (
        parent,
        message
            .get("model")
            .and_then(Value::as_str)
            .filter(|model| !model.is_empty() && *model != SYNTHETIC_MODEL),
    ) {
        timeline.update_subagent(
            parent,
            |facts| facts.model = Some(model.to_string()),
            None,
            None,
        );
    }
    for (i, block) in blocks.iter().enumerate() {
        let index = offset + i;
        let id = block_id(message_id, index);
        match block.get("type").and_then(Value::as_str) {
            Some("text") => {
                let text = block.get("text").and_then(Value::as_str).unwrap_or("");
                if text.trim().is_empty() {
                    continue;
                }
                // Replace rather than add: the fragments already built an assistant row under this id
                // before the frame revealed that nothing ran behind it.
                if refused {
                    place(&mut timeline, parent, ChatRow::Error { id, message: text.to_string() });
                } else {
                    place(
                        &mut timeline,
                        parent,
                        ChatRow::Assistant {
                            id,
                            text: text.to_string(),
                            streaming: false,
                            at: Some(now_ms() as i64),
                            model: None,
                            duration_ms: None,
                        },
                    );
                }
            }
            Some("thinking") => {
                let text = block.get("thinking").and_then(Value::as_str).unwrap_or("");
                if !text.trim().is_empty() {
                    place(
                        &mut timeline,
                        parent,
                        ChatRow::Reasoning { id, text: text.to_string(), streaming: false },
                    );
                }
            }
            Some("tool_use") => {
                let Some(call_id) = block.get("id").and_then(Value::as_str) else {
                    continue;
                };
                let (subagent, children) = match timeline.find(parent, call_id) {
                    Some(ChatRow::Tool { subagent, children, .. }) => {
                        (subagent.clone(), children.clone())
                    }
                    _ => (None, Vec::new()),
                };
                place(
                    &mut timeline,
                    parent,
                    ChatRow::Tool {
                        id: call_id.to_string(),
                        name: block
                            .get("name")
                            .and_then(Value::as_str)
                            .unwrap_or("tool")
                            .to_string(),
                        input: block.get("input").cloned().unwrap_or(Value::Null),
                        output: None,
                        is_error: false,
                        status: "running",
                        subagent,
                        children,
                    },
                );
            }
            _ => {}
        }
    }
}

/// Put a row where it belongs: in the conversation, or inside the tool call that produced it.
fn place(timeline: &mut Timeline, parent: Option<&str>, row: ChatRow) {
    match parent {
        Some(parent) => timeline.upsert_child(parent, row),
        None => timeline.upsert(row),
    }
}

/// Put a Codex row at the root or inside the complete path of nested Task cards.
fn place_codex(timeline: &mut Timeline, parent_path: Option<&[String]>, row: ChatRow) {
    timeline.upsert_at(parent_path.unwrap_or_default(), row);
}

/// Fill in the results of tool calls. They arrive as a user-role message, separate from the call itself.
fn handle_tool_results(proc: &Arc<ChatProcess>, message: &Value, parent: Option<&str>) {
    let Some(blocks) = message.get("content").and_then(Value::as_array) else {
        return;
    };
    let mut timeline = proc.timeline.lock().unwrap();
    for block in blocks {
        if block.get("type").and_then(Value::as_str) != Some("tool_result") {
            continue;
        }
        let Some(call_id) = block.get("tool_use_id").and_then(Value::as_str) else {
            continue;
        };
        let is_error = block.get("is_error").and_then(Value::as_bool).unwrap_or(false);
        let text = result_text(block);
        // Keep the name and input from the call this answers; a result without a known call still shows.
        let (name, input, subagent, children) = match timeline.find(parent, call_id) {
            Some(ChatRow::Tool { name, input, subagent, children, .. }) => {
                (name.clone(), input.clone(), subagent.clone(), children.clone())
            }
            _ => ("tool".to_string(), Value::Null, None, Vec::new()),
        };
        place(
            &mut timeline,
            parent,
            ChatRow::Tool {
                id: call_id.to_string(),
                name,
                input,
                output: Some(text),
                is_error,
                status: if is_error { "failed" } else { "completed" },
                subagent,
                // A subagent's own steps outlive its result: the card keeps showing what it did.
                children,
            },
        );
    }
}

/// Tool result content is either a string or a list of text and image blocks.
fn result_text(block: &Value) -> String {
    match block.get("content") {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Array(items)) => items
            .iter()
            .filter_map(|it| match it.get("type").and_then(Value::as_str) {
                Some("text") => it.get("text").and_then(Value::as_str).map(str::to_string),
                Some("image") => Some("[image]".to_string()),
                _ => None,
            })
            .collect::<Vec<_>>()
            .join("\n"),
        Some(other) => other.to_string(),
        None => String::new(),
    }
}

/// The agent is asking us something. Only permission questions need a human, and they go to the view.
fn handle_control_request(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    request_id: &str,
    request: Value,
) {
    // Both are questions only a person can answer, and both wait on the same queue: a tool asking for
    // permission, and an MCP server asking for input. Anything else the agent might ask is left unanswered
    // on purpose; nothing here registered hooks or SDK-side MCP servers, so nothing else should arrive.
    if !matches!(
        request.get("subtype").and_then(Value::as_str),
        Some("can_use_tool" | "elicitation")
    ) {
        return;
    }
    let mut payload = request.clone();
    payload["id"] = json!(request_id);
    if crate::agent::plan_execute::intercepts_user_question(
        app,
        session_id,
        payload.get("tool_name").and_then(Value::as_str),
    ) {
        let input = payload.get("input").cloned().unwrap_or(Value::Null);
        let _ = proc.write(&protocol::permission_response(
            request_id,
            false,
            input,
            Some(crate::agent::plan_execute::ORCHESTRATED_QUESTION_DISABLED_REASON),
            None,
        ));
        return;
    }
    if app.chat().is_audit_read_only(session_id) {
        let subtype = request.get("subtype").and_then(Value::as_str).unwrap_or("");
        let input = payload.get("input").cloned().unwrap_or(Value::Null);
        let allow = subtype == "can_use_tool"
            && app.chat().audit_read_only_allows_tool(
                session_id,
                payload.get("tool_name").and_then(Value::as_str),
                &input,
            );
        let reason = (!allow).then_some(AUDIT_READ_ONLY_DENIED_REASON);
        let _ = proc.write(&protocol::permission_response(
            request_id,
            allow,
            input,
            reason,
            None,
        ));
        return;
    }
    record_permission(app, session_id, proc, request_id.to_string(), payload);
}

pub(super) const AUDIT_READ_ONLY_DENIED_REASON: &str =
    "Read-only security audit mode: modifying files, running arbitrary shell commands, or prompting interactively is not permitted.";

fn is_readonly_git_command(cmd_raw: &str) -> bool {
    let trimmed = cmd_raw.trim();
    if trimmed.is_empty() {
        return false;
    }
    // Reject any shell chaining, redirection, piping, subshell, or multiline command.
    if trimmed.contains('\n')
        || trimmed.contains('\r')
        || trimmed.contains(';')
        || trimmed.contains('&')
        || trimmed.contains('|')
        || trimmed.contains('>')
        || trimmed.contains('<')
        || trimmed.contains('`')
        || trimmed.contains("$(")
    {
        return false;
    }
    let parts: Vec<&str> = trimmed.split_whitespace().collect();
    if parts.first().copied() != Some("git") {
        return false;
    }
    let mut idx = 1;
    while idx < parts.len() && parts[idx] == "-C" {
        idx += 2;
    }
    matches!(
        parts.get(idx).copied(),
        Some("status" | "diff" | "log" | "show" | "rev-parse" | "ls-files" | "blame")
    )
}

pub(crate) fn audit_read_only_tool_allowed(
    tool_name: Option<&str>,
    input: &Value,
    allowed_mcp_servers: &[String],
) -> bool {
    let raw_name = tool_name.unwrap_or("").trim();
    if raw_name.is_empty() {
        return false;
    }
    let lower = raw_name.to_ascii_lowercase();

    // 1. Explicitly allow injected plugin MCP server tools.
    if lower == "call_mcp_tool" {
        let server = input
            .get("ServerName")
            .or_else(|| input.get("server_name"))
            .or_else(|| input.get("server"))
            .and_then(Value::as_str)
            .map(|s| s.trim().to_ascii_lowercase())
            .unwrap_or_default();
        if allowed_mcp_servers
            .iter()
            .any(|s| server == *s || server == format!("{s}_{s}"))
        {
            return true;
        }
    }
    for server in allowed_mcp_servers {
        if lower.starts_with(&format!("mcp__{server}__"))
            || lower.starts_with(&format!("{server}_"))
            || lower.starts_with(&format!("{server}."))
            || lower.starts_with(&format!("{server}:"))
            || lower.starts_with(&format!("{server}/"))
        {
            return true;
        }
    }

    // 2. Allow standard read-only inspection/search tools across CLI agents.
    if matches!(
        lower.as_str(),
        "read"
            | "read_file"
            | "readfile"
            | "view_file"
            | "view_file_outline"
            | "view_code_item"
            | "read_many_files"
            | "grep"
            | "grep_search"
            | "ripgrep"
            | "search"
            | "search_files"
            | "codebase_search"
            | "file_search"
            | "glob"
            | "find"
            | "find_by_name"
            | "find_files"
            | "ls"
            | "list_dir"
            | "list_directory"
            | "list_files"
            | "read_resource"
    ) {
        return true;
    }

    // 3. Allow shell tools ONLY for single read-only git inspection commands.
    if matches!(
        lower.as_str(),
        "bash" | "shell" | "run_command" | "execute_command" | "terminal" | "command" | "exec"
    ) {
        let cmd = input
            .get("command")
            .or_else(|| input.get("cmd"))
            .or_else(|| input.get("CommandLine"))
            .and_then(Value::as_str)
            .unwrap_or("");
        return is_readonly_git_command(cmd);
    }

    false
}

fn format_codex_mcp_config_override(server_cfg: &Value) -> Option<String> {
    let name = server_cfg.get("name").and_then(Value::as_str)?.trim();
    let command = server_cfg.get("command").and_then(Value::as_str)?.trim();
    if name.is_empty() || command.is_empty() {
        return None;
    }
    let args: Vec<String> = server_cfg
        .get("args")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .filter_map(|s| serde_json::to_string(s).ok())
                .collect()
        })
        .unwrap_or_default();
    let env_entries: Vec<String> = server_cfg
        .get("env")
        .and_then(Value::as_object)
        .map(|obj| {
            obj.iter()
                .filter_map(|(k, v)| {
                    let vs = v.as_str()?;
                    let qv = serde_json::to_string(vs).ok()?;
                    Some(format!("{k}={qv}"))
                })
                .collect()
        })
        .unwrap_or_default();
    let qcmd = serde_json::to_string(command).ok()?;
    let env_part = if env_entries.is_empty() {
        String::new()
    } else {
        format!(",env={{{}}}", env_entries.join(","))
    };
    Some(format!(
        "mcp_servers.{name}={{command={qcmd},args=[{}]{env_part},startup_timeout_sec=120,tool_timeout_sec=600}}",
        args.join(",")
    ))
}

fn write_session_opencode_config(
    app: &AppCtx,
    session_id: &str,
    base_json: Option<&str>,
    extra_mcp_servers: &[Value],
    audit_read_only: bool,
) -> Result<(std::path::PathBuf, String), String> {
    let mut root: serde_json::Map<String, Value> = base_json
        .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
        .and_then(|v| v.as_object().cloned())
        .unwrap_or_default();
    root.entry("$schema".to_string())
        .or_insert_with(|| json!("https://opencode.ai/config.json"));

    if !extra_mcp_servers.is_empty() {
        let mut mcp_map = root
            .get("mcp")
            .and_then(Value::as_object)
            .cloned()
            .unwrap_or_default();
        for s in extra_mcp_servers {
            let Some(name) = s.get("name").and_then(Value::as_str).map(str::trim).filter(|n| !n.is_empty()) else {
                continue;
            };
            let Some(command) = s.get("command").and_then(Value::as_str).map(str::trim).filter(|c| !c.is_empty()) else {
                continue;
            };
            let mut cmd_vec = vec![Value::String(command.to_string())];
            if let Some(args) = s.get("args").and_then(Value::as_array) {
                for a in args {
                    if let Some(astr) = a.as_str() {
                        cmd_vec.push(Value::String(astr.to_string()));
                    }
                }
            }
            let mut entry = serde_json::Map::new();
            entry.insert("type".to_string(), json!("local"));
            entry.insert("command".to_string(), Value::Array(cmd_vec));
            if let Some(env_obj) = s.get("env").and_then(Value::as_object) {
                entry.insert("environment".to_string(), Value::Object(env_obj.clone()));
            }
            entry.insert("timeout".to_string(), json!(600_000));
            entry.insert("enabled".to_string(), json!(true));
            mcp_map.insert(name.to_string(), Value::Object(entry));
        }
        root.insert("mcp".to_string(), Value::Object(mcp_map));
    }

    if audit_read_only {
        root.insert(
            "permission".to_string(),
            json!({
                "*": "allow",
                "edit": "deny",
                "write": "deny",
                "patch": "deny",
                "multiedit": "deny",
                "webfetch": "deny",
                "websearch": "deny",
                "external_directory": "allow",
                "bash": {
                    "*": "deny",
                    "git status*": "allow",
                    "git diff*": "allow",
                    "git log*": "allow",
                    "git show*": "allow",
                    "git rev-parse*": "allow",
                    "git ls-files*": "allow",
                    "git blame*": "allow",
                    "git -C * status*": "allow",
                    "git -C * diff*": "allow",
                    "git -C * log*": "allow",
                    "git -C * show*": "allow",
                    "git -C * rev-parse*": "allow",
                    "git -C * ls-files*": "allow",
                    "git -C * blame*": "allow"
                }
            }),
        );
    }

    let rendered = serde_json::to_string(&Value::Object(root)).map_err(|e| e.to_string())?;
    let base_dir = app
        .data_dir()
        .unwrap_or_else(|_| std::env::temp_dir())
        .join("plugin-session-configs");
    std::fs::create_dir_all(&base_dir).map_err(|e| e.to_string())?;
    let safe_id: String = session_id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
        .collect();
    let path = base_dir.join(format!("opencode-{safe_id}.json"));
    std::fs::write(&path, &rendered).map_err(|e| e.to_string())?;
    Ok((path, rendered))
}

fn delegated_permission_item(
    meta: &crate::agent::plan_execute::DelegatedWorkerMeta,
    request: &Value,
) -> Value {
    json!({
        "sessionId": meta.session_id,
        "sessionName": meta.session_name,
        "role": meta.role,
        "taskName": meta.task_name,
        "cwd": meta.cwd,
        "request": request,
    })
}

/// Insert a pending permission card, delegating runtime tool permissions on active v2 workers to
/// their planning session while keeping the worker itself in `Working` state without Pending.
fn record_permission(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    id: String,
    payload: Value,
) {
    let delegated = payload.get("tool_name").and_then(Value::as_str) != Some("AskUserQuestion")
        && crate::agent::plan_execute::active_v2_worker_planner(app, session_id).is_some();
    proc.permissions.lock().unwrap().insert(id, payload.clone());
    emit(app, session_id, json!({"type": "permission", "request": payload}));
    if delegated {
        app.chat().sync_all_delegated_permissions(app);
        emit_state(app, session_id, AgentState::Working);
    } else {
        emit_state(app, session_id, AgentState::Asking);
    }
}

/// Emit `permissionResolved` on `session_id` and, when the request was delegated to a v2 planner,
/// synchronize and emit `delegatedPermissionResolved` on that planner.
fn emit_permission_resolved(app: &AppCtx, session_id: &str, request_id: &str) {
    emit(app, session_id, json!({"type": "permissionResolved", "id": request_id}));
    let had_owner = app
        .chat()
        .delegated_owners
        .lock()
        .unwrap()
        .remove(&(session_id.to_string(), request_id.to_string()));
    let planner_id = had_owner.or_else(|| {
        crate::agent::plan_execute::active_v2_worker_planner(app, session_id)
            .map(|m| m.planner_id)
    });
    if let Some(planner_id) = planner_id {
        emit(
            app,
            &planner_id,
            json!({
                "type": "delegatedPermissionResolved",
                "sessionId": session_id,
                "id": request_id,
            }),
        );
        app.chat().sync_all_delegated_permissions(app);
    }
}

/// Clear all pending permissions on a stopping/exiting/restarting process and notify any planner
/// currently holding delegated permission cards for `session_id`.
fn clear_process_permissions(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
) {
    let ids: Vec<String> = proc.permissions.lock().unwrap().drain().map(|(k, _)| k).collect();
    for id in ids {
        emit(app, session_id, json!({"type": "permissionResolved", "id": id}));
    }
    app.chat().sync_all_delegated_permissions(app);
}

/// Follow a mode change the agent reported on its own, so the chip never shows a mode the process has left.
///
/// Claude can leave the mode it was launched or set to without being asked, for instance by entering plan
/// mode. Without this the chip keeps saying Bypass while the agent is back to asking, and every prompt it
/// raises looks like a failure of Bypass itself.
fn adopt_reported_mode(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, mode: &str) {
    let changed = {
        let mut current = proc.mode.lock().unwrap();
        let changed = *current != mode;
        if changed { *current = mode.to_string(); }
        changed
    };
    proc.permission_confirmed.store(true, Ordering::Relaxed);
    if changed {
        emit(app, session_id, json!({"type":"settingsChanged","mode":mode}));
    }
}

/// An answer to something we asked. Only the startup handshake carries data we keep.
fn handle_control_response(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    request_id: &str,
    response: Value,
    error: Option<String>,
) {
    let kind = proc.pending.lock().unwrap().remove(request_id);
    if auth::claude::response(app, session_id, proc, request_id, kind, &response, error.as_deref()) { return; }
    // An older CLI does not know `list_models`. The built-in catalogue still fills the model menu, so the
    // refusal becomes an update hint there instead of an error in the conversation.
    if kind == Some("list_models") && error.is_some() {
        proc.extras.lock().unwrap().list_models_unsupported = true;
        emit_extras(app, session_id, proc);
        return;
    }
    if let Some(waiter) = proc.waiters.lock().unwrap().remove(request_id) {
        let answer = match error {
            Some(message) => Err(message),
            None => Ok(response),
        };
        let _ = waiter.send(answer);
        return;
    }
    if let Some(message) = error {
        // A response can arrive after the waiter timed out. A bypass rejection is still the same answer,
        // so it must reach the UI as a restart request instead of a bare error it cannot act on.
        let message = permission_restart::mode_error(proc, "bypassPermissions", message);
        emit(
            app,
            session_id,
            json!({"type":"error","message":message,"request":kind}),
        );
        return;
    }
    if proc.kind == SessionKind::Claude && matches!(kind, Some("initialize" | "list_models")) {
        if let Some(models) = response.get("models").and_then(Value::as_array).filter(|m| !m.is_empty()) {
            let mut current = proc.claude_models.lock().unwrap();
            if *current != *models {
                current.clone_from(models);
                crate::agent::claude_models::remember_reported(&proc.bin, models);
                drop(current);
                emit(app, session_id, json!({"type":"models"}));
            }
        }
    }
    match kind {
        Some("list_models") => return,
        Some("mcp_set_servers") => {
            // A refused server comes back inside a successful answer, one reason per server name.
            if let Some(message) = mcp_set_servers_error(&response) {
                emit(app, session_id, json!({"type":"error","message":message,"request":kind}));
            }
            return;
        }
        Some("context_usage") => {
            if response.is_object() {
                proc.extras.lock().unwrap().context_usage = Some(response);
                emit_extras(app, session_id, proc);
            }
            return;
        }
        Some("initialize") => {
            if let Some(mode) = response.get("current_permission_mode").and_then(Value::as_str).filter(|mode| !mode.is_empty()) {
                *proc.mode.lock().unwrap() = mode.to_string();
                proc.permission_confirmed.store(true, Ordering::Relaxed);
                emit(app, session_id, json!({"type":"settingsChanged","mode":mode}));
            }
        }
        _ => return,
    }
    let commands = match skills::claude_commands(&response) {
        Ok(commands) => commands,
        Err(message) => {
            emit(app, session_id, json!({"type":"error","message":message}));
            Vec::new()
        }
    };
    *proc.commands.lock().unwrap() = commands.clone();
    emit(app, session_id, json!({"type":"commands","commands":commands}));
    if proc.kind != SessionKind::Claude {
        return;
    }
    // The handshake is done; ask for what the composer shows and apply the switches the launch could not
    // carry. Answers come back through this same function, keyed by request kind.
    let mut requests = vec![("list_models", protocol::list_models())];
    if proc.effort.lock().unwrap().as_deref() == Some(protocol::THINKING_OFF) {
        requests.push(("set_max_thinking_tokens", protocol::set_max_thinking_tokens(Some(0))));
    }
    if proc.extras.lock().unwrap().fast_mode {
        requests.push(("apply_flag_settings", protocol::apply_flag_settings(json!({"fastMode":true}))));
    }
    // Claude in Chrome is attached per process, so every new process for a conversation that wants it
    // attaches it again, however the process came to be started.
    let chrome = crate::agent::session_settings::chrome(&app.db().conn.lock().unwrap(), session_id);
    if chrome.unwrap_or(false) {
        requests.push(("mcp_set_servers", protocol::mcp_set_servers(protocol::chrome_servers(&proc.bin, true))));
    }
    for (kind, request) in requests {
        let id = proc.request_id(kind);
        let _ = proc.write(&protocol::control_request(&id, request));
    }
}

/// The reasons an `mcp_set_servers` answer gives for servers it did not take, or None when it took them all.
fn mcp_set_servers_error(response: &Value) -> Option<String> {
    let errors = response.get("errors").and_then(Value::as_object)?;
    let reasons: Vec<String> = errors
        .iter()
        .map(|(name, reason)| format!("{name}: {}", reason.as_str().map_or_else(|| reason.to_string(), str::to_string)))
        .collect();
    (!reasons.is_empty()).then(|| format!("Claude did not attach the MCP server ({})", reasons.join("; ")))
}

/// Publish the whole `extras` object. See `ClaudeExtras`.
fn emit_extras(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let extras = proc.extras.lock().unwrap().published();
    emit(app, session_id, json!({"type":"extras","extras":extras}));
}

/// A frame that proves the API answered ends any retry banner still showing.
fn clear_api_retry(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let cleared = proc.extras.lock().unwrap().api_retry.take().is_some();
    if cleared {
        emit_extras(app, session_id, proc);
    }
}

/// Context carried by one assistant frame: what the API was sent, cache hits and writes included.
fn frame_context_tokens(message: &Value) -> Option<u64> {
    let usage = message.get("usage")?;
    let field = |key: &str| usage.get(key).and_then(Value::as_u64).unwrap_or(0);
    let total = field("input_tokens") + field("cache_creation_input_tokens") + field("cache_read_input_tokens");
    (total > 0).then_some(total)
}

// ─────────────────────────── Emission ───────────────────────────

fn emit(app: &AppCtx, session_id: &str, mut payload: Value) {
    super::super::translation::observe(app, session_id, &payload);
    super::super::plan_execute::observe(app, session_id, &payload);
    super::super::tell::decorate(app, session_id, &mut payload);
    app.emit(&event_name(session_id), payload);
}

/// Publish the whole queue rather than one change to it. Every client showing this conversation has to
/// agree on what is waiting, and a list is the only description that cannot drift.
fn emit_queue(app: &AppCtx, session_id: &str, proc: &ChatProcess) {
    let (waiting, revision) = {
        let mut turn = proc.turn.lock().unwrap();
        turn.revision += 1;
        (turn.waiting.clone(), turn.revision)
    };
    emit(app, session_id, json!({"type":"queued","items":waiting,"revision":revision,"epoch":proc.started_at}));
}

/// Report work state through the same channel PTY sessions use, so the sidebar, tab dots, and notifications
/// treat a chat session exactly like any other agent session.
///
/// The process-wide status view behind `vstat` and plan-execute health is fed separately: the hook
/// service records into it for terminal sessions, and a chat session has no hooks, so this is its only
/// way in.
fn emit_state(app: &AppCtx, session_id: &str, state: AgentState) {
    emit_state_with(app, session_id, state, false);
}

/// Lifecycle corrections update every client without raising a new unread marker or notification.
fn emit_state_with(app: &AppCtx, session_id: &str, state: AgentState, silent: bool) {
    // The session's `vrun` work keeps it on background past the end of a turn, exactly as for a terminal
    // session.
    let state = crate::agent::runs::hold(session_id, state);
    crate::agent::status_watch::record(session_id, state);
    app.emit(
        &StatusSignal::event_name(session_id),
        StatusSignal::State { state, silent, authoritative: true },
    );
}

#[cfg(test)]
pub(crate) fn attach_inert_peer(app: &AppCtx, id: &str) {
    tests::attach_inert_peer(app, id);
}

#[cfg(test)]
pub(crate) fn stop_all_test_peers(app: &AppCtx) {
    let ids: Vec<String> = app.chat().sessions.lock().unwrap().keys().cloned().collect();
    for id in ids {
        let _ = app.chat().stop(app, &id);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    /// The output path comes from Claude's own wording and must name the task's file, nothing else.
    #[test]
    fn a_background_shell_output_path_is_read_from_its_result() {
        let result = "Command running in background with ID: b1. Output is being written to: /tmp/claude-501/p/s/tasks/b1.output. You will be notified when it completes.";
        let path = announced_output_path(result).unwrap();
        assert_eq!(path, "/tmp/claude-501/p/s/tasks/b1.output");
        assert!(is_task_output_path(&path, "b1"));
        assert!(!is_task_output_path(&path, "b2"));
        assert!(!is_task_output_path("/tmp/claude-501/p/s/other/b1.output", "b1"));
        assert!(!is_task_output_path("tasks/b1.output", "b1"));
        assert_eq!(announced_output_path("exit 0"), None);
    }

    /// A long output returns its end, starting on a whole line.
    #[test]
    fn a_task_output_tail_starts_at_a_line() {
        let dir = std::env::temp_dir().join(format!("vlx-task-tail-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("b1.output");
        std::fs::write(&path, "short\n").unwrap();
        assert_eq!(read_tail(path.to_str().unwrap()).unwrap(), ("short\n".to_string(), false));
        let long: String = (0..20_000).map(|i| format!("line {i}\n")).collect();
        std::fs::write(&path, &long).unwrap();
        let (text, truncated) = read_tail(path.to_str().unwrap()).unwrap();
        assert!(truncated);
        assert!(text.starts_with("line "));
        assert!(text.ends_with("line 19999\n"));
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// A missing executable must come back as the stable code the conversation view recognizes; every
    /// other spawn failure keeps the diagnostic message with the OS detail.
    #[test]
    fn a_missing_binary_reports_the_install_code() {
        let missing = std::io::Error::from(std::io::ErrorKind::NotFound);
        assert_eq!(
            spawn_failure(SessionKind::Codex, "codex", Some("/tmp"), &missing),
            "agent_not_installed:codex"
        );
        let denied = std::io::Error::from(std::io::ErrorKind::PermissionDenied);
        let message = spawn_failure(SessionKind::Codex, "codex", Some("/tmp"), &denied);
        assert!(message.starts_with("Failed to start the agent \"codex\" in /tmp:"));
    }

    /// What the view is told and what the Claude process is launched with is the same word, for every
    /// stored value, so "Default" on screen can never mean an inherited `dontAsk` in the process.
    #[test]
    fn claude_launches_with_the_mode_the_view_reports() {
        for (stored, shown) in [(None, "default"), (Some(""), "default"), (Some("nonsense"), "default"),
            (Some("skip"), "bypassPermissions"), (Some("plan"), "plan"), (Some("acceptEdits"), "acceptEdits"),
            (Some("auto"), "auto"), (Some("default"), "default")] {
            let mode = initial_mode(SessionKind::Claude, stored);
            assert_eq!(mode, shown, "stored {stored:?}");
            let args = protocol::launch_args(None, false, None, None, &mode).join(" ");
            assert!(args.contains(&format!("--permission-mode {shown}")), "{args}");
        }
    }

    #[test]
    fn context_info_falls_back_to_session_model_and_preserves_usage() {
        for kind in [SessionKind::Codex, SessionKind::Claude] {
            let manager = ChatManager::new();
            let proc = inert_process(kind);
            manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
            *proc.model.lock().unwrap() = Some("session-model".into());
            for structured in [false, true] {
                for reported in [None, Some("usage-model")] {
                    {
                        let mut extras = proc.extras.lock().unwrap();
                        extras.context_tokens = Some(154000);
                        extras.context_window = Some(258400);
                        extras.usage_model = reported.map(str::to_string);
                        extras.context_usage = structured.then(|| json!({
                            "totalTokens": 154000, "maxTokens": 258400
                        }));
                    }
                    let info = manager.context_info("s").unwrap();
                    assert_eq!(info.model.as_deref(), Some(reported.unwrap_or("session-model")));
                    assert_eq!(info.context_tokens, Some(154000));
                    assert_eq!(info.context_limit, 258400);
                }
            }
            proc.extras.lock().unwrap().context_usage = Some(json!({
                "model": "reported-model", "totalTokens": 154000, "maxTokens": 258400
            }));
            assert_eq!(manager.context_info("s").unwrap().model.as_deref(), Some("reported-model"));
        }
    }

    #[test]
    fn agent_version_keeps_the_running_peers_startup_version() {
        let manager = ChatManager::new();
        let mut proc = inert_process(SessionKind::Codex);
        Arc::get_mut(&mut proc).unwrap().version = Some("0.100.0".into());
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        assert_eq!(manager.agent_version("s"), Some(Some("0.100.0".into())));
        proc.alive.store(false, Ordering::Relaxed);
        assert_eq!(manager.agent_version("s"), None);
        assert_eq!(manager.agent_version("unknown"), None);
    }

    /// Pi and OMP leave the context limit to the model catalogue: a running process answers with the one
    /// the CLI itself reports, and every other kind has nothing to add.
    #[test]
    fn a_running_pi_process_supplies_the_context_window_for_its_model() {
        let manager = ChatManager::new();
        let proc = inert_process(SessionKind::Pi);
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        proc.pi.lock().unwrap().models = vec![
            json!({"id": "deepseek-v4-flash", "contextWindow": 1_000_000}),
            json!({"id": "no-window"}),
        ];
        assert_eq!(manager.model_context_window("s", "deepseek-v4-flash"), Some(1_000_000));
        assert_eq!(manager.model_context_window("s", "no-window"), None);
        assert_eq!(manager.model_context_window("s", "missing"), None);
        let claude = inert_process(SessionKind::Claude);
        manager.sessions.lock().unwrap().insert("c".into(), claude.clone());
        claude.pi.lock().unwrap().models =
            vec![json!({"id": "deepseek-v4-flash", "contextWindow": 1_000_000})];
        assert_eq!(manager.model_context_window("c", "deepseek-v4-flash"), None);
    }

    pub(super) fn inert_process(kind: SessionKind) -> Arc<ChatProcess> {
        Arc::new(ChatProcess {
            callbacks: RwLock::new(()),
            expected_native: Mutex::new(None),
            identity_checked: AtomicBool::new(false),
            owner: Mutex::new(None),
            kind,
            bin: "true".into(),
            version: None,
            auth_settings_args: Vec::new(),
            auth_restart: AtomicBool::new(false),
            action: Mutex::new(()),
            cwd: None,
            stdin: Mutex::new(None),
            child: Mutex::new(Command::new("true").spawn().unwrap()),
            timeline: Mutex::new(Timeline::default()),
            permissions: Mutex::new(HashMap::new()),
            history_cut:None,
            history_paged:AtomicBool::new(false),
            codex_client_ids:false,
            codex_pending_user_ids:Mutex::new(HashMap::new()),
            commands: Mutex::new(Vec::new()),
            config_keys: Mutex::new(Vec::new()),
            subagent_ids: Mutex::new(HashMap::new()),
            codex_subagent_ids: Mutex::new(HashMap::new()),
            codex_pending_child_events: Mutex::new(HashMap::new()),
            opencode: Mutex::new(opencode::OpencodeState::default()),
            pi: Mutex::new(pi::PiState::default()),
            zcode: Mutex::new(zcode::ZcodeState::default()),
            acp: Mutex::new(acp::AcpState::default()),
            service_tier: Mutex::new(None),
            personality: Mutex::new(None),
            codex_turn_error: Mutex::new(None),
            codex_read_state: Mutex::new(codex_read_state::ReadState::default()),
            extras: Mutex::new(ClaudeExtras::default()),
            claude_models: Mutex::new(Vec::new()),
            agent_session_id: Mutex::new(None),
            settings_change: Mutex::new(()),
            model: Mutex::new(None),
            effort: Mutex::new(None),
            mode: Mutex::new("default".to_string()),
            permission_confirmed: AtomicBool::new(false),
            bypass_capable: false,
            codex_permission_state: Mutex::new(CodexPermissionState::default()),
            collaboration_mode: Mutex::new(None),
            collaboration_modes: Mutex::new(Vec::new()),
            current_turn: Mutex::new(None),
            ready: AtomicBool::new(true),
            codex_initialized: AtomicBool::new(true),
            buffers: Mutex::new(HashMap::new()),
            current_message: Mutex::new(None),
            frame_blocks: Mutex::new(HashMap::new()),
            pending: Mutex::new(HashMap::new()),
            waiters: Mutex::new(HashMap::new()),
            user_targets: Mutex::new(HashMap::new()),
            claude_user_ids:Mutex::new(HashMap::new()),
            pending_user_rows: Mutex::new(Vec::new()),
            turn: Mutex::new(TurnQueue::default()),
            stderr: Mutex::new(String::new()),
            alive: AtomicBool::new(true),
            shell_running: AtomicBool::new(false),
            release_when_idle: Arc::new(AtomicBool::new(false)),
            released: AtomicBool::new(false),
            next_request: AtomicU64::new(1),
            pid: 0,
            started_at: 0,
            compactions: AtomicU64::new(0),
            reaper_spawned: AtomicBool::new(false),
            #[cfg(test)]
            simulate_unreapable: AtomicBool::new(false),
            #[cfg(test)]
            reap_timeout_override: Mutex::new(None),
        })
    }

    fn timeline_of(lines: &[&str]) -> Vec<ChatRow> {
        let proc = inert_process(SessionKind::Claude);
        for line in lines {
            match protocol::parse_line(line) {
                Incoming::Delta(d) => {
                    if d.parent.is_none() {
                        handle_delta(&proc, d)
                    }
                }
                Incoming::Assistant { message, parent } => {
                    handle_assistant(&proc, &message, parent.as_deref())
                }
                Incoming::LocalCommand { id, text } => {
                    proc.timeline.lock().unwrap().upsert(ChatRow::Command { id, text });
                }
                Incoming::User { message, parent } => {
                    handle_tool_results(&proc, &message, parent.as_deref())
                }
                Incoming::CompactionStarted => handle_compaction(&proc, false, None, None),
                Incoming::CompactionFinished { trigger, pre_tokens } => {
                    handle_compaction(&proc, true, trigger, pre_tokens)
                }
                Incoming::Task { subtype, message } => {
                    handle_claude_task(&proc, &subtype, &message)
                }
                _ => {}
            }
        }
        let rows = proc.timeline.lock().unwrap().rows.clone();
        rows
    }

    /// A task that finishes while the agent is idle wakes it into a turn of its own, so the timeline marks
    /// where that turn starts. One that finishes mid-turn is folded into the running turn and marks nothing.
    #[test]
    fn task_notification_marks_a_wake_only_while_idle() {
        const DONE: &str = r#"{"type":"system","subtype":"task_notification","task_id":"b1","status":"completed","summary":"Background command \"Watch CI\" completed (exit code 0)"}"#;
        let rows = timeline_of(&[DONE]);
        assert_eq!(rows.len(), 1);
        assert!(matches!(&rows[0], ChatRow::Wake { id, summary, at: Some(_) }
            if id == "w-b1" && summary == "Background command \"Watch CI\" completed (exit code 0)"));

        let proc = inert_process(SessionKind::Claude);
        proc.turn.lock().unwrap().running = true;
        handle_claude_task(&proc, "task_notification", &serde_json::from_str(DONE).unwrap());
        assert!(proc.timeline.lock().unwrap().rows.is_empty());
    }

    /// Fragments build a row, and the complete message replaces it in place rather than adding a second one.
    ///
    /// This is the regression that matters most: the fragments name no message, so if the reader forgets
    /// which one is open, the finished answer lands on a different row and the reply appears twice.
    #[test]
    fn streamed_text_is_replaced_by_the_final_message() {
        let rows = timeline_of(&[
            r#"{"type":"stream_event","event":{"type":"message_start","message":{"id":"msg"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_start","index":0,"content_block":{"type":"text"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"he"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"llo"}}}"#,
            r#"{"type":"assistant","message":{"id":"msg","content":[{"type":"text","text":"hello"}]}}"#,
        ]);
        assert_eq!(rows.len(), 1);
        match &rows[0] {
            ChatRow::Assistant { text, streaming, .. } => {
                assert_eq!(text, "hello");
                assert!(!streaming, "the final message is not still streaming");
            }
            other => panic!("expected an assistant row, got {other:?}"),
        }
    }

    /// A refused turn must not read as an answer.
    ///
    /// Switching to a model the account cannot run is accepted by the agent and then refused by the server,
    /// which reports the refusal as an assistant message carrying the API error. The `<synthetic>` model is
    /// the only thing distinguishing it, and the fragments have already drawn an assistant row by then, so
    /// the frame has to replace that row rather than leaving the error sitting there as prose.
    #[test]
    fn a_refused_turn_replaces_its_assistant_row_with_an_error() {
        let rows = timeline_of(&[
            r#"{"type":"stream_event","event":{"type":"message_start","message":{"id":"msg"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_start","index":0,"content_block":{"type":"text"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"API Error"}}}"#,
            r#"{"type":"assistant","message":{"id":"msg","model":"<synthetic>","content":[{"type":"text","text":"API Error: Usage credits required for 1M context"}]}}"#,
        ]);
        assert_eq!(rows.len(), 1, "the error replaces the row, it does not add one");
        match &rows[0] {
            ChatRow::Error { message, .. } => {
                assert!(message.contains("Usage credits"), "the agent's own wording is kept: {message}");
            }
            other => panic!("expected an error row, got {other:?}"),
        }
    }

    /// A slash command the agent answered itself gets a row of its own, not an error and not an answer.
    #[test]
    fn a_locally_answered_command_lands_on_its_own_row() {
        let rows = timeline_of(&[
            r#"{"type":"assistant","message":{"id":"m1","model":"<synthetic>","content":[{"type":"text","text":"Set effort level to high"}]},"local_command_source":"<local-command-stdout>Set effort level to high</local-command-stdout>"}"#,
        ]);
        match rows.as_slice() {
            [ChatRow::Command { text, .. }] => assert_eq!(text, "Set effort level to high"),
            other => panic!("expected one command row, got {other:?}"),
        }
    }

    /// A real answer keeps reading as an answer; only the synthetic model turns one into an error.
    #[test]
    fn a_real_model_still_produces_an_assistant_row() {
        let rows = timeline_of(&[
            r#"{"type":"assistant","message":{"id":"msg","model":"claude-opus-4-6","content":[{"type":"text","text":"hello"}]}}"#,
        ]);
        assert!(matches!(rows.as_slice(), [ChatRow::Assistant { .. }]), "got {rows:?}");
    }

    /// A tool call and the result answering it are one row, and the result keeps the call's name and input.
    #[test]
    fn tool_result_lands_on_the_call_it_answers() {
        let rows = timeline_of(&[
            r#"{"type":"assistant","message":{"id":"m","content":[{"type":"tool_use","id":"tu_1","name":"Bash","input":{"command":"ls"}}]}}"#,
            r#"{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"tu_1","content":"a.rs"}]}}"#,
        ]);
        assert_eq!(rows.len(), 1);
        match &rows[0] {
            ChatRow::Tool { name, input, output, status, is_error, .. } => {
                assert_eq!(name, "Bash");
                assert_eq!(input["command"], "ls");
                assert_eq!(output.as_deref(), Some("a.rs"));
                assert_eq!(*status, "completed");
                assert!(!is_error);
            }
            other => panic!("expected a tool row, got {other:?}"),
        }
    }

    /// A failed tool is marked failed, so the card can say so.
    #[test]
    fn failed_tool_result_is_marked() {
        let rows = timeline_of(&[
            r#"{"type":"assistant","message":{"id":"m","content":[{"type":"tool_use","id":"tu_1","name":"Bash","input":{}}]}}"#,
            r#"{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"tu_1","content":"boom","is_error":true}]}}"#,
        ]);
        match &rows[0] {
            ChatRow::Tool { status, is_error, .. } => {
                assert_eq!(*status, "failed");
                assert!(is_error);
            }
            other => panic!("expected a tool row, got {other:?}"),
        }
    }

    /// The agent delivers one frame per block, each numbered from zero. The text frame must land on the
    /// row the text deltas built — not on the thinking row, which is what happened before this was fixed:
    /// the thinking vanished and the answer showed twice.
    #[test]
    fn per_block_frames_keep_their_place_in_the_message() {
        let rows = timeline_of(&[
            r#"{"type":"stream_event","event":{"type":"message_start","message":{"id":"m"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_start","index":0,"content_block":{"type":"thinking"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"hmm"}}}"#,
            r#"{"type":"assistant","message":{"id":"m","content":[{"type":"thinking","thinking":"hmm"}]}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_start","index":1,"content_block":{"type":"text"}}}"#,
            r#"{"type":"stream_event","event":{"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"answer"}}}"#,
            r#"{"type":"assistant","message":{"id":"m","content":[{"type":"text","text":"answer"}]}}"#,
        ]);
        assert_eq!(rows.len(), 2, "one reasoning row and one answer row, got {rows:?}");
        assert!(matches!(&rows[0], ChatRow::Reasoning { text, streaming: false, .. } if text == "hmm"));
        assert!(matches!(&rows[1], ChatRow::Assistant { text, streaming: false, .. } if text == "answer"));
    }

    /// Reasoning stays a separate row from the answer that follows it.
    #[test]
    fn reasoning_and_answer_are_separate_rows() {
        let rows = timeline_of(&[
            r#"{"type":"assistant","message":{"id":"m","content":[{"type":"thinking","thinking":"hmm"},{"type":"text","text":"answer"}]}}"#,
        ]);
        assert_eq!(rows.len(), 2);
        assert!(matches!(rows[0], ChatRow::Reasoning { .. }));
        assert!(matches!(rows[1], ChatRow::Assistant { .. }));
    }

    /// Canonical Codex items reuse the same rows the Claude adapter produces, including final replacement
    /// of streamed text and a readable file-change card.
    #[test]
    fn codex_items_map_to_shared_timeline_rows() {
        for text in ["TWFu", "SGVsbG8=", "  TWFu\n", "中文\n"] {
            assert_eq!(codex_output_text(text), text);
        }

        let proc = inert_process(SessionKind::Codex);
        codex_text_delta(
            &proc,
            &json!({"itemId":"answer-1","delta":"hel"}),
            false,
        );
        codex_text_delta(
            &proc,
            &json!({"itemId":"answer-1","delta":"lo"}),
            false,
        );
        upsert_codex_item(
            &proc,
            &json!({"id":"answer-1","type":"agentMessage","text":"hello"}),
            false,
        );
        upsert_codex_item(
            &proc,
            &json!({
                "id":"cmd-1",
                "type":"commandExecution",
                "command":"cargo check",
                "cwd":"/work",
                "status":"inProgress"
            }),
            true,
        );
        codex_tool_delta(
            &proc,
            &json!({"itemId":"cmd-1","delta":"ok"}),
            true,
        );
        upsert_codex_item(
            &proc,
            &json!({
                "id":"cmd-1",
                "type":"commandExecution",
                "command":"cargo check",
                "cwd":"/work",
                "status":"completed"
            }),
            false,
        );
        upsert_codex_item(
            &proc,
            &json!({
                "id":"edit-1",
                "type":"fileChange",
                "status":"completed",
                "changes":[{"path":"src/main.rs","kind":"update","diff":"+done"}]
            }),
            false,
        );
        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert!(matches!(
            &rows[0],
            ChatRow::Assistant { text, streaming: false, .. } if text == "hello"
        ));
        assert!(matches!(
            &rows[1],
            ChatRow::Tool { name, output: Some(output), status, .. }
                if name == "Bash" && output == "ok" && *status == "completed"
        ));
        assert!(matches!(
            &rows[2],
            ChatRow::Tool { name, input, status, .. }
                if name == "FileChange" && input["file_path"] == "src/main.rs" && *status == "completed"
        ));
    }

    /// Codex plans and reasoning are not flattened into assistant prose: the view can fold reasoning and
    /// render plan progress with its existing structured cards.
    #[test]
    fn codex_reasoning_and_plan_stay_structured() {
        let proc = inert_process(SessionKind::Codex);
        codex_text_delta(
            &proc,
            &json!({"itemId":"reason-1","delta":"checking"}),
            true,
        );
        upsert_codex_item(
            &proc,
            &json!({
                "id":"reason-1",
                "type":"reasoning",
                "summary":["checked"],
                "content":["private duplicate"]
            }),
            false,
        );
        upsert_codex_plan(
            &proc,
            &json!({
                "turnId":"turn-1",
                "plan":[
                    {"step":"Inspect","status":"completed"},
                    {"step":"Implement","status":"inProgress"}
                ]
            }),
        );
        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert!(matches!(&rows[0], ChatRow::Reasoning { text, streaming: false, .. } if text == "checked"));
        assert!(matches!(
            &rows[1],
            ChatRow::Tool { name, input, .. }
                if name == "TodoWrite" && input["todos"][1]["status"] == "in_progress"
        ));
    }

    /// A registered Codex child thread contributes steps to its Task card without changing root turn state.
    #[test]
    fn codex_child_thread_activity_stays_inside_its_task_card() {
        let app = ctx("codex-child");
        let proc = inert_process(SessionKind::Codex);
        *proc.agent_session_id.lock().unwrap() = Some("root-thread".to_string());
        proc.turn.lock().unwrap().running = true;
        *proc.current_turn.lock().unwrap() = Some("root-turn".to_string());

        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/started",
            json!({
                "threadId":"root-thread",
                "item":{
                    "id":"task-1",
                    "type":"collabAgentToolCall",
                    "tool":"explorer",
                    "prompt":"Inspect the parser",
                    "receiverThreadIds":["child-thread"]
                }
            }),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/started",
            json!({
                "threadId":"child-thread",
                "item":{
                    "id":"cmd-1",
                    "type":"commandExecution",
                    "command":"rg parser",
                    "status":"inProgress"
                }
            }),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/commandExecution/outputDelta",
            json!({"threadId":"child-thread","itemId":"cmd-1","delta":"found"}),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "turn/completed",
            json!({"threadId":"child-thread","turn":{"id":"child-turn","status":"completed"}}),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/completed",
            json!({
                "threadId":"root-thread",
                "item":{
                    "id":"task-finished-marker",
                    "type":"subAgentActivity",
                    "kind":"completed",
                    "agentThreadId":"child-thread",
                    "agentPath":"/root/explorer"
                }
            }),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/completed",
            json!({
                "threadId":"root-thread",
                "item":{
                    "id":"wait-control",
                    "type":"collabAgentToolCall",
                    "tool":"wait",
                    "status":"completed",
                    "receiverThreadIds":[]
                }
            }),
        );

        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert_eq!(rows.len(), 1, "child items must not become root rows");
        match &rows[0] {
            ChatRow::Tool { id, status, subagent: Some(facts), children, .. } => {
                assert_eq!(id, "task-1");
                assert_eq!(*status, "completed");
                assert_eq!(facts.title.as_deref(), Some("explorer"));
                assert!(matches!(
                    &children[0],
                    ChatRow::Tool { name, output: Some(output), .. }
                        if name == "Bash" && output == "found"
                ));
            }
            other => panic!("expected a Task card, got {other:?}"),
        }
        assert_eq!(proc.current_turn.lock().unwrap().as_deref(), Some("root-turn"));
        assert!(proc.turn.lock().unwrap().running, "a child completion must not end the root turn");
    }

    /// App-server can announce child output before the root collab item. It is replayed once the route exists.
    #[test]
    fn codex_child_events_wait_for_their_parent_task() {
        let app = ctx("codex-child-early");
        let proc = inert_process(SessionKind::Codex);
        *proc.agent_session_id.lock().unwrap() = Some("root-thread".to_string());

        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/agentMessage/delta",
            json!({"threadId":"child-early","itemId":"answer-1","delta":"early"}),
        );
        assert!(proc.timeline.lock().unwrap().rows.is_empty());
        assert_eq!(
            proc.codex_pending_child_events
                .lock()
                .unwrap()
                .get("child-early")
                .map(Vec::len),
            Some(1)
        );

        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/started",
            json!({
                "threadId":"root-thread",
                "item":{
                    "id":"task-early",
                    "type":"collabAgentToolCall",
                    "prompt":"Work in parallel",
                    "receiverThreadIds":["child-early"]
                }
            }),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/completed",
            json!({
                "threadId":"child-early",
                "item":{"id":"answer-1","type":"agentMessage","text":"early answer"}
            }),
        );

        assert!(proc.codex_pending_child_events.lock().unwrap().is_empty());
        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert_eq!(rows.len(), 1);
        assert!(matches!(
            &rows[0],
            ChatRow::Tool { children, .. }
                if matches!(&children[0], ChatRow::Assistant { text, streaming: false, .. } if text == "early answer")
        ));
    }

    /// A child that delegates again keeps the grandchild under its own Task card.
    #[test]
    fn codex_nested_child_threads_keep_their_real_task_hierarchy() {
        let app = ctx("codex-nested-child");
        let proc = inert_process(SessionKind::Codex);
        *proc.agent_session_id.lock().unwrap() = Some("root-thread".to_string());

        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/started",
            json!({
                "threadId":"root-thread",
                "item":{
                    "id":"task-parent",
                    "type":"subAgentActivity",
                    "kind":"started",
                    "agentThreadId":"child-thread",
                    "agentPath":"/root/parent"
                }
            }),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/started",
            json!({
                "threadId":"child-thread",
                "item":{
                    "id":"task-nested",
                    "type":"subAgentActivity",
                    "kind":"started",
                    "agentThreadId":"grandchild-thread",
                    "agentPath":"/root/parent/nested"
                }
            }),
        );
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "item/completed",
            json!({
                "threadId":"grandchild-thread",
                "item":{
                    "id":"grandchild-command",
                    "type":"commandExecution",
                    "command":"pwd",
                    "aggregatedOutput":"/workspace\n",
                    "status":"completed"
                }
            }),
        );

        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert_eq!(rows.len(), 1, "nested work must not spill into the root timeline");
        match &rows[0] {
            ChatRow::Tool { id, children, .. } => {
                assert_eq!(id, "task-parent");
                assert_eq!(children.len(), 1);
                match &children[0] {
                    ChatRow::Tool { id, children, .. } => {
                        assert_eq!(id, "task-nested");
                        assert!(matches!(
                            &children[0],
                            ChatRow::Tool { id, name, output: Some(output), .. }
                                if id == "grandchild-command" && name == "Bash" && output == "/workspace\n"
                        ));
                    }
                    other => panic!("expected a nested Task card, got {other:?}"),
                }
            }
            other => panic!("expected a root Task card, got {other:?}"),
        }
        assert_eq!(
            proc.codex_subagent_ids.lock().unwrap().get("grandchild-thread"),
            Some(&vec!["task-parent".to_string(), "task-nested".to_string()])
        );
    }

    #[cfg(unix)]
    #[test]
    fn a_pending_fork_launches_claude_with_fork_session() {
        use std::os::unix::fs::PermissionsExt;
        let app = ctx("fork-launch");
        match &app {
          AppCtx::Headless(host) => {
            // The fixture never calls hooks; this endpoint does not open a listener.
            host.set_hooks(crate::agent::server::HookServer { port: 19192, token: "unused-fixture-token".into() });
          }
          #[cfg(feature = "gui")]
          _ => unreachable!(),
        }
        let dir = std::env::temp_dir().join(format!("vlx-fork-launch-{}-{}", std::process::id(), now_ms()));
        std::fs::create_dir_all(&dir).unwrap();
        let argv = dir.join("argv");
        let bin = dir.join("claude-fixture");
        // The engine also runs the binary for side probes; only the launch that carries --resume counts.
        std::fs::write(&bin, format!("#!/bin/sh\necho \"$*\" >> '{}'\ncat > /dev/null\n", argv.display())).unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o700)).unwrap();
        let fork = {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test',?1,0)", [dir.to_str().unwrap()]).unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,engine,agent_session_id,created_at) VALUES ('src','p','source','claude','chat','source-conversation',0)", []).unwrap();
            crate::db::repo::fork_session(&conn, "src").unwrap().id
        };
        let launched = |expect_id: &str| {
            let _ = std::fs::remove_file(&argv);
            app.chat().start(&app, &fork, SessionKind::Claude, dir.to_str(), bin.to_str().unwrap(),
                Some(expect_id), None, None, Some("default"), None, &[], false).unwrap();
            let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
            let args = loop {
                let text = std::fs::read_to_string(&argv).unwrap_or_default();
                if let Some(line) = text.lines().find(|line| line.contains("--resume")) {
                    break line.to_string();
                }
                assert!(std::time::Instant::now() < deadline, "the fixture never started");
                std::thread::sleep(std::time::Duration::from_millis(20));
            };
            app.chat().stop(&app, &fork).unwrap();
            args
        };

        let first = launched("source-conversation");
        assert!(first.contains("--resume source-conversation --fork-session"), "{first}");

        let conn = || app.db().conn.lock().unwrap();
        crate::db::repo::set_agent_session_id(&conn(), &fork, "fork-conversation", SessionKind::Claude).unwrap();
        let later = launched("fork-conversation");
        assert!(later.contains("--resume fork-conversation"), "{later}");
        assert!(!later.contains("--fork-session"), "{later}");
        let _ = std::fs::remove_dir_all(dir);
    }

    // ── The queue ──

    /// A headless context over a throwaway database, matching the helper used elsewhere.
    pub(super) fn ctx(tag: &str) -> AppCtx {
        let dir = std::env::temp_dir().join(format!("vlx-chat-queue-{tag}-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("t.db")).unwrap();
        AppCtx::Headless(Arc::new(crate::host::HeadlessHost::new(dir, db)))
    }

    /// OMP's opening frames, streamed deltas, tool card and final answer all land as the right rows.
    ///
    /// Frame shapes are copied from a real `omp --mode rpc` run, including the `ready` frame and the
    /// pushed `available_commands_update`.
    #[test]
    fn omp_frames_build_the_timeline() {
        let app = ctx("omp-frames");
        let proc = inert_process(SessionKind::Omp);
        proc.pi.lock().unwrap().variant = Some(pi_protocol::PiVariant::Omp);
        for line in [
            r#"{"type":"ready","protocolVersion":1,"supportedProtocolVersions":[1,2]}"#,
            r#"{"type":"available_commands_update","commands":[{"name":"security","description":"Scan the project"}]}"#,
            r#"{"id":"1","type":"response","command":"get_state","success":true,"data":{"sessionId":"sess-1","model":{"id":"deepseek-v4-pro"},"thinkingLevel":"high"}}"#,
            r#"{"type":"agent_start"}"#,
            r#"{"type":"turn_start"}"#,
            r#"{"type":"message_start","message":{"role":"assistant"}}"#,
            r#"{"type":"message_update","assistantMessageEvent":{"type":"thinking_delta","contentIndex":0,"delta":"think"}}"#,
            r#"{"type":"message_update","assistantMessageEvent":{"type":"toolcall_start","contentIndex":1,"id":"call_1","toolName":"bash"}}"#,
            r#"{"type":"message_update","assistantMessageEvent":{"type":"toolcall_delta","contentIndex":1,"delta":"{\"command\":\"echo hi\"}"}}"#,
            r#"{"type":"message_update","assistantMessageEvent":{"type":"toolcall_end","contentIndex":1,"toolCall":{"id":"call_1","name":"bash","arguments":{"command":"echo hi"}}}}"#,
            r#"{"type":"message_end","message":{"role":"assistant","content":[{"type":"thinking","thinking":"think"},{"type":"toolCall","id":"call_1","name":"bash","arguments":{"command":"echo hi"}}]}}"#,
            r#"{"type":"tool_execution_start","toolCallId":"call_1","toolName":"bash","args":{"command":"echo hi"}}"#,
            r#"{"type":"tool_execution_end","toolCallId":"call_1","toolName":"bash","result":{"content":[{"type":"text","text":"hi"}]},"isError":false}"#,
            r#"{"type":"message_start","message":{"role":"assistant"}}"#,
            r#"{"type":"message_update","assistantMessageEvent":{"type":"text_delta","contentIndex":0,"delta":"done"}}"#,
            r#"{"type":"message_end","message":{"role":"assistant","content":[{"type":"text","text":"done"}]}}"#,
        ] {
            pi::handle_line(&app, "s", &proc, line);
        }
        assert!(proc.ready.load(Ordering::Relaxed));
        assert_eq!(proc.agent_session_id.lock().unwrap().as_deref(), Some("sess-1"));
        assert_eq!(proc.model.lock().unwrap().as_deref(), Some("deepseek-v4-pro"));
        assert_eq!(proc.effort.lock().unwrap().as_deref(), Some("high"));
        assert!(proc
            .commands
            .lock()
            .unwrap()
            .iter()
            .any(|command| command["name"] == "security"));
        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert!(rows.iter().any(|row| matches!(row, ChatRow::Reasoning { text, .. } if text == "think")));
        assert!(rows.iter().any(|row| matches!(row, ChatRow::Tool { id, name, output, status, .. }
            if id == "call_1" && name == "bash" && output.as_deref() == Some("hi") && *status == "completed")));
        assert!(rows.iter().any(|row| matches!(row, ChatRow::Assistant { text, .. } if text == "done")));
    }

    /// A ZCode turn followed through its V4 frames, shaped like a live `zcode app-server` 0.17.0 run: the
    /// engine's own input is not drawn twice, deltas stream into rows, an approval becomes a card and leaves
    /// with the server's list, and the turn header's terminal state ends the turn.
    /// A fork opens on its source only to find the reply to branch from. When there is none it stops: drawing
    /// the source or becoming ready would let a message land in the original conversation.
    #[test]
    fn a_zcode_fork_never_draws_its_source_and_stops_without_a_reply_to_branch_from() {
        let app = ctx("zcode-fork");
        let proc = inert_process(SessionKind::Zcode);
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        zcode::test_fork(&proc);
        let line = json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":0,"toSeq":2,"payload":{"kind":"snapshot","snapshot":{"revision":1,"logEpoch":"e1",
                "control":{"phase":"failed","lastError":null},"pendingInteractions":[],
                "rows":{"window":[{"rowId":1,"kind":"assistantText","text":"from the source","state":"complete","visibility":"visible","entityId":"m1"}],"totalCount":1}}}}}}).to_string();
        zcode::handle_line(&app, "s", &proc, &line);
        assert!(proc.timeline.lock().unwrap().rows.is_empty(), "the source's rows are not this conversation's");
        assert!(!proc.ready.load(Ordering::Relaxed), "a process still on its source must not accept messages");
        assert!(!proc.alive.load(Ordering::Relaxed), "the process stops");
    }

    #[test]
    fn zcode_frames_build_the_timeline_and_end_the_turn() {
        let app = ctx("zcode-frames");
        let proc = inert_process(SessionKind::Zcode);
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        proc.turn.lock().unwrap().running = true;
        zcode::test_await(&proc, "cmd-1", "u-1");
        proc.timeline.lock().unwrap().upsert(ChatRow::User { id: "u-1".into(), text: "please use a tool".into(), images: Vec::new(), at: None });
        let frame = |from: u64, to: u64, payload: Value| json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":from,"toSeq":to,"payload":payload}}}).to_string();
        let deltas = |list: Value| json!({"kind":"deltas","deltas":list});
        let lines = [
            frame(0, 2, json!({"kind":"snapshot","snapshot":{"revision":1,"control":{"phase":"draft","lastError":null},
                "config":{"provider":"fake","model":"fake-model","thought":"enabled","mode":"build"},
                "usage":{"contextWindow":null,"cumulative":{"inputTokens":0,"outputTokens":0,"cacheReadTokens":0,"cacheWriteTokens":0}},
                "pendingInteractions":[],"rows":{"window":[],"totalCount":0}}})),
            frame(2, 6, deltas(json!([
                {"op":"row.appended","row":{"rowId":1,"kind":"turnHeader","state":"running","sourceCommandId":"cmd-1","visibility":"visible"}},
                {"op":"row.appended","row":{"rowId":2,"kind":"userInput","text":"please use a tool","sourceCommandId":"cmd-1","visibility":"visible"}},
                {"op":"row.appended","row":{"rowId":3,"kind":"reasoning","text":"","state":"streaming","visibility":"visible"}},
                {"op":"row.delta","rowId":3,"path":"text","append":"Need a tool."},
            ]))),
            frame(6, 9, deltas(json!([
                {"op":"row.appended","row":{"rowId":4,"kind":"toolCall","toolCallId":"call_1","toolName":"Bash","status":"pendingApproval",
                    "inputText":"{\"command\":\"touch made.txt\"}","input":{"command":"touch made.txt"},"visibility":"visible"}},
                {"op":"state.updated","patch":{"pendingInteractions":[{"interactionId":"perm_1","kind":"permission","payload":{"kind":"permission",
                    "toolName":"Bash","summary":"High risk tools require explicit approval","detail":{"command":"touch made.txt"},
                    "options":[{"optionId":"allowOnce","kind":"allowOnce"},{"optionId":"deny","kind":"deny"}]}}]}},
            ]))),
        ];
        for line in &lines {
            zcode::handle_line(&app, "s", &proc, line);
        }
        assert!(proc.permissions.lock().unwrap().contains_key("perm_1"), "the approval waits as a card");
        assert_eq!(proc.extras.lock().unwrap().context_window, None, "no window before the model answers");
        for line in [
            frame(9, 12, deltas(json!([
                {"op":"state.updated","patch":{"pendingInteractions":[]}},
                {"op":"row.upserted","row":{"rowId":4,"kind":"toolCall","toolCallId":"call_1","toolName":"Bash","status":"success",
                    "input":{"command":"touch made.txt"},"output":{"text":"(Bash completed with no output)"},"visibility":"visible"}},
                {"op":"row.appended","row":{"rowId":5,"kind":"assistantText","text":"","state":"streaming","visibility":"visible"}},
                {"op":"row.delta","rowId":5,"path":"text","append":"Done"},
            ]))),
            frame(12, 14, deltas(json!([
                {"op":"row.upserted","row":{"rowId":5,"kind":"assistantText","text":"Done.","state":"complete","visibility":"visible"}},
                {"op":"row.upserted","row":{"rowId":1,"kind":"turnHeader","state":"completedSuccess","sourceCommandId":"cmd-1","visibility":"visible"}},
                {"op":"state.updated","patch":{"usage":{"contextWindow":{"usedTokens":75349,"maxTokens":200000,"autoCompactThresholdTokens":null},
                    "cumulative":{"inputTokens":73009,"outputTokens":2340,"cacheReadTokens":72768,"cacheWriteTokens":0}}}},
            ]))),
        ] {
            zcode::handle_line(&app, "s", &proc, &line);
        }
        assert!(proc.permissions.lock().unwrap().is_empty(), "the card leaves with the server's list");
        assert!(!proc.turn.lock().unwrap().running, "the terminal turn header ends the turn");
        assert_eq!(proc.model.lock().unwrap().as_deref(), Some("fake/fake-model"));
        assert_eq!(proc.effort.lock().unwrap().as_deref(), Some("enabled"));
        let extras = proc.extras.lock().unwrap().clone();
        assert_eq!((extras.context_tokens, extras.context_window), (Some(75349), Some(200000)), "the measured window feeds the meter");
        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert_eq!(rows.iter().filter(|row| matches!(row, ChatRow::User { .. })).count(), 1, "the echo is not drawn twice");
        assert!(rows.iter().any(|row| matches!(row, ChatRow::Reasoning { text, .. } if text == "Need a tool.")));
        assert!(rows.iter().any(|row| matches!(row, ChatRow::Tool { id, name, output, status, .. }
            if id == "z-4" && name == "Bash" && output.as_deref() == Some("(Bash completed with no output)") && *status == "completed")));
        assert!(rows.iter().any(|row| matches!(row, ChatRow::Assistant { text, streaming: false, .. } if text == "Done.")));
        assert!(!rows.iter().any(|row| row.id() == "z-1"), "turn headers are not drawn");
    }

    /// ZCode rewinds a conversation only by editing its latest query. The rewind drops the turn from the view
    /// and waits; the next message becomes a compare-and-set `editUserQuery` naming that query. When ZCode
    /// refuses the edit its conversation is unchanged, so the dropped rows come back and nothing stays pending.
    #[test]
    fn a_zcode_rewind_waits_for_the_edit_and_restores_the_turn_when_refused() {
        use std::io::BufRead as _;
        let app = ctx("zcode-rewind");
        let mut proc = inert_process(SessionKind::Zcode);
        Arc::get_mut(&mut proc).unwrap().cwd = Some("/w".into());
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        // Signed in: a refusal is reported, not turned into a sign-in prompt.
        proc.zcode.lock().unwrap().models = vec![json!({"id":"p/m"})];
        let frame = |from: u64, to: u64, payload: Value| json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":from,"toSeq":to,"payload":payload}}}).to_string();
        zcode::handle_line(&app, "s", &proc, &frame(0, 2, json!({"kind":"snapshot","snapshot":{"revision":27,"logEpoch":"e1",
            "control":{"phase":"idle","lastError":null},"config":{"mode":"build"},"pendingInteractions":[],"rows":{"window":[
                {"rowId":1,"kind":"turnHeader","state":"completedSuccess","turnId":"t1","entityId":"t1"},
                {"rowId":2,"kind":"userInput","origin":"realUser","text":"first","turnId":"t1","entityId":"m1","visibility":"visible"},
                {"rowId":8,"kind":"turnHeader","state":"completedSuccess","turnId":"t2","entityId":"t2","actions":{"canRewindFiles":true},
                    "fileChanges":{"additions":1,"deletions":1,"state":"active"}},
                {"rowId":9,"kind":"userInput","origin":"realUser","text":"second","turnId":"t2","entityId":"m2","visibility":"visible",
                    "actions":{"canEdit":true,"editDisposition":"rewind"}},
                {"rowId":10,"kind":"assistantText","text":"done","state":"complete","turnId":"t2","entityId":"a2","visibility":"visible"},
            ],"totalCount":5}}})));
        assert_eq!(zcode::rewind(&proc, "s", "z-2", "conversation").unwrap_err(), "ZCode can rewind only its latest message.");
        assert_eq!(zcode::rewind(&proc, "s", "z-9", "both").unwrap(), None, "the conversation waits for the edit");
        assert!(proc.timeline.lock().unwrap().trim_from_user("z-9"));
        // ZCode still holds the turn; an update to it must not bring it back into the view.
        zcode::handle_line(&app, "s", &proc, &frame(2, 3, json!({"kind":"deltas","deltas":[
            {"op":"row.upserted","row":{"rowId":10,"kind":"assistantText","text":"done!","state":"complete","turnId":"t2","visibility":"visible"}},
            {"op":"state.updated","patch":{"revision":28}},
        ]})));
        assert!(!proc.timeline.lock().unwrap().rows.iter().any(|row| row.id() == "z-10"));

        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let mut stdout = std::io::BufReader::new(child.stdout.take().unwrap());
        *proc.stdin.lock().unwrap() = Some(child.stdin.take().unwrap());
        *proc.child.lock().unwrap() = child;
        proc.timeline.lock().unwrap().upsert(ChatRow::User { id: "u-1".into(), text: "second, edited".into(), images: Vec::new(), at: None });
        zcode::dispatch(&app, "s", &proc, "u-1", "second, edited", &[]).unwrap();
        let mut written = String::new();
        stdout.read_line(&mut written).unwrap();
        let request: Value = serde_json::from_str(written.trim()).unwrap();
        assert_eq!(request["params"]["type"], "editUserQuery");
        assert_eq!(request["params"]["baseRevision"], 28);
        assert_eq!(request["params"]["baseLogEpoch"], "e1");
        assert_eq!(request["params"]["payload"]["target"], json!({"rowId":9,"entityId":"m2"}));
        assert_eq!(request["params"]["payload"]["newText"], "second, edited");
        assert_eq!(request["params"]["payload"]["workspaceMode"], "rewind");
        zcode::handle_line(&app, "s", &proc, &json!({"id": request["id"], "result": {"status":"rejected","reasonCode":"guard.actionUnavailable"}}).to_string());
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(5);
        let restored = |proc: &ChatProcess| {
            let timeline = proc.timeline.lock().unwrap();
            timeline.rows.iter().any(|row| row.id() == "z-9") && !timeline.rows.iter().any(|row| row.id() == "u-1")
        };
        while !restored(&proc) {
            assert!(std::time::Instant::now() < deadline, "the dropped turn comes back");
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        let ids: Vec<String> = proc.timeline.lock().unwrap().rows.iter().map(|row| row.id().to_string()).collect();
        assert_eq!(ids, ["z-2", "z-9", "z-10"], "the edit's bubble goes back to the composer");

        // Nothing stays pending: the next message is an ordinary one.
        zcode::dispatch(&app, "s", &proc, "u-2", "another", &[]).unwrap();
        let mut written = String::new();
        stdout.read_line(&mut written).unwrap();
        let request: Value = serde_json::from_str(written.trim()).unwrap();
        assert_eq!(request["params"]["type"], "sendText");
        zcode::handle_line(&app, "s", &proc, &json!({"id": request["id"], "result": {"status": "accepted"}}).to_string());
    }

    /// A steered message asks ZCode for `guide` delivery, so it joins the turn in flight rather than
    /// waiting behind it, and the command is claimed so the projected echo is not drawn twice.
    #[test]
    fn a_zcode_steer_requests_guide_delivery() {
        use std::io::BufRead as _;
        let app = ctx("zcode-steer");
        let proc = inert_process(SessionKind::Zcode);
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        // A live pipe stands in for the agent: whatever the engine writes comes back out to be read.
        let mut child = Command::new("cat")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let mut stdout = std::io::BufReader::new(child.stdout.take().unwrap());
        let stdin = child.stdin.take().unwrap();
        *proc.child.lock().unwrap() = child;
        *proc.stdin.lock().unwrap() = Some(stdin);
        zcode::steer(&app, "s", &proc, "u-9", "and this too", &[]).unwrap();
        assert!(zcode::test_claimed(&proc, "u-9"), "the command is claimed before anything is written");
        let mut written = String::new();
        stdout.read_line(&mut written).unwrap();
        let request: Value = serde_json::from_str(written.trim()).unwrap();
        assert_eq!(request["method"], "v4/command");
        assert_eq!(request["params"]["type"], "sendText");
        assert_eq!(request["params"]["sessionId"], "sess_1");
        assert_eq!(request["params"]["payload"]["text"], "and this too");
        assert_eq!(request["params"]["payload"]["requestedDelivery"], "guide");
        // Acknowledge the command so the sending thread ends instead of waiting out its timeout.
        zcode::handle_line(&app, "s", &proc, &json!({"id": request["id"], "result": {"status": "accepted"}}).to_string());
    }

    /// Cold-start ZCode sends park the opening prompt on the timeline instead of the pending queue, defer
    /// the draft catalogue `session/create` so it never blocks `v4/conversation/subscribe` or the opening
    /// turn, and keep the parked message at the tail of replayed snapshot history.
    #[test]
    fn zcode_resumed_startup_parks_first_message_and_defers_catalog() {
        use std::io::BufRead as _;
        let app = ctx("zcode-startup-park");
        let mut proc = inert_process(SessionKind::Zcode);
        Arc::get_mut(&mut proc).unwrap().cwd = Some("/w".into());
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        proc.ready.store(false, Ordering::Relaxed);
        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let mut stdout = std::io::BufReader::new(child.stdout.take().unwrap());
        *proc.stdin.lock().unwrap() = Some(child.stdin.take().unwrap());
        *proc.child.lock().unwrap() = child;
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());

        zcode::bootstrap(&proc, None, false);
        let mut line = String::new();
        stdout.read_line(&mut line).unwrap();
        let cap_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(cap_req["method"], "runtime/capabilities");

        // Sending while still handshaking parks the message on the timeline ("sent"), not in the pending queue.
        let delivery = app.chat().send(&app, "s", "follow up", vec![], "queue").unwrap();
        assert_eq!(delivery, "sent");
        assert!(app.chat().snapshot("s").queue.is_empty());
        assert!(proc.turn.lock().unwrap().running);

        // Answering capabilities immediately subscribes with no draft `session/create` ahead of it.
        zcode::handle_line(&app, "s", &proc, &json!({"id": cap_req["id"], "result": {}}).to_string());
        line.clear();
        stdout.read_line(&mut line).unwrap();
        let sub_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(sub_req["method"], "v4/conversation/subscribe");

        zcode::handle_line(&app, "s", &proc, &json!({"id": sub_req["id"], "result": {"ack": {"subscriptionId": "sub-1", "logEpoch": "e1"}}}).to_string());
        let snapshot = json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":0,"toSeq":2,"payload":{"kind":"snapshot","snapshot":{
                "revision":5,"logEpoch":"e1","control":{"phase":"idle","lastError":null},"pendingInteractions":[],
                "rows":{"window":[
                    {"rowId":1,"kind":"userInput","origin":"realUser","text":"earlier","visibility":"visible"},
                    {"rowId":2,"kind":"assistantText","text":"reply","state":"complete","visibility":"visible"},
                ],"totalCount":2}}}}}}).to_string();
        zcode::handle_line(&app, "s", &proc, &snapshot);

        assert!(proc.ready.load(Ordering::Relaxed));
        let rows = proc.timeline.lock().unwrap().rows.clone();
        assert_eq!(rows.len(), 3);
        assert!(matches!(&rows[0], ChatRow::User { text, .. } if text == "earlier"));
        assert!(matches!(&rows[1], ChatRow::Assistant { text, .. } if text == "reply"));
        assert!(matches!(&rows[2], ChatRow::User { text, .. } if text == "follow up"), "parked prompt stays after replayed history");

        // The opening turn reaches stdin before the deferred draft `session/create`.
        line.clear();
        stdout.read_line(&mut line).unwrap();
        let send_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(send_req["method"], "v4/command");
        assert_eq!(send_req["params"]["type"], "sendText");
        assert_eq!(send_req["params"]["payload"]["text"], "follow up");
        zcode::handle_line(&app, "s", &proc, &json!({"id": send_req["id"], "result": {"status": "accepted"}}).to_string());

        line.clear();
        stdout.read_line(&mut line).unwrap();
        let catalog_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(catalog_req["method"], "session/create");
    }

    /// Reopening a ZCode conversation prefills its recorded history before the startup reset so a message
    /// parked during handshake never blanks the timeline down to just that last message; when the V4
    /// snapshot arrives it swaps out the prefilled rows atomically without duplicates, and paged older
    /// rows from `rowsRange` still prepend in front of the snapshot window.
    #[test]
    fn zcode_resumed_prefill_keeps_history_visible_during_parked_send_and_pages_older_rows() {
        use std::io::BufRead as _;
        let app = ctx("zcode-prefill-parked-history");
        let mut proc = inert_process(SessionKind::Zcode);
        Arc::get_mut(&mut proc).unwrap().cwd = Some("/w".into());
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        proc.ready.store(false, Ordering::Relaxed);
        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let mut stdout = std::io::BufReader::new(child.stdout.take().unwrap());
        *proc.stdin.lock().unwrap() = Some(child.stdin.take().unwrap());
        *proc.child.lock().unwrap() = child;
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());

        zcode::test_prefill(&proc, vec![
            ChatRow::User { id: "h-0".into(), text: "older".into(), images: Vec::new(), at: None },
            ChatRow::Assistant { id: "h-1".into(), text: "old reply".into(), streaming: false, at: None, duration_ms: None, model: None },
            ChatRow::User { id: "h-2".into(), text: "earlier".into(), images: Vec::new(), at: None },
            ChatRow::Assistant { id: "h-3".into(), text: "reply".into(), streaming: false, at: None, duration_ms: None, model: None },
        ]);
        let initial_reset = reset_event(&proc);
        assert_eq!(initial_reset["rows"].as_array().unwrap().len(), 4, "startup reset preserves prefilled history");

        // Sending while still handshaking appends after the prefilled history instead of showing only the new prompt.
        let delivery = app.chat().send(&app, "s", "follow up", vec![], "queue").unwrap();
        assert_eq!(delivery, "sent");
        {
            let rows = &proc.timeline.lock().unwrap().rows;
            assert_eq!(rows.len(), 5, "all prefilled messages stay visible above the parked prompt");
            assert_eq!(rows[0].id(), "h-0");
            assert_eq!(rows[3].id(), "h-3");
            assert!(matches!(&rows[4], ChatRow::User { text, .. } if text == "follow up"));
        }

        // Subscribe and deliver a trailing-window snapshot (`totalCount > window.len()`).
        zcode::bootstrap(&proc, None, false);
        let mut line = String::new();
        stdout.read_line(&mut line).unwrap();
        let cap_req: Value = serde_json::from_str(line.trim()).unwrap();
        zcode::handle_line(&app, "s", &proc, &json!({"id": cap_req["id"], "result": {}}).to_string());
        line.clear();
        stdout.read_line(&mut line).unwrap();
        let sub_req: Value = serde_json::from_str(line.trim()).unwrap();
        zcode::handle_line(&app, "s", &proc, &json!({"id": sub_req["id"], "result": {"ack": {"subscriptionId": "sub-1", "logEpoch": "e1"}}}).to_string());

        let snapshot = json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":0,"toSeq":2,"payload":{"kind":"snapshot","snapshot":{
                "revision":5,"logEpoch":"e1","control":{"phase":"idle","lastError":null},"pendingInteractions":[],
                "rows":{"window":[
                    {"rowId":3,"kind":"userInput","origin":"realUser","text":"earlier","visibility":"visible"},
                    {"rowId":4,"kind":"assistantText","text":"reply","state":"complete","visibility":"visible"},
                ],"totalCount":4}}}}}}).to_string();
        zcode::handle_line(&app, "s", &proc, &snapshot);

        // Immediately after the snapshot, offline `h-*` rows are gone (no duplicates) and the parked prompt is last.
        {
            let rows = &proc.timeline.lock().unwrap().rows;
            assert!(!rows.iter().any(|row| row.id().starts_with("h-")), "prefilled rows must not duplicate V4 rows");
            assert!(rows.iter().any(|row| row.id() == "z-3"));
            assert!(rows.iter().any(|row| row.id() == "z-4"));
            assert!(matches!(rows.last(), Some(ChatRow::User { text, .. }) if text == "follow up"));
        }

        // Answer `v4/conversation/rowsRange` and `v4/command` (`sendText`) in whichever order worker threads write them.
        let mut answered_rows_range = false;
        let mut answered_send = false;
        while !answered_rows_range || !answered_send {
            line.clear();
            stdout.read_line(&mut line).unwrap();
            let req: Value = serde_json::from_str(line.trim()).unwrap();
            match req["method"].as_str() {
                Some("v4/conversation/rowsRange") => {
                    assert_eq!(req["params"]["beforeRowId"], 3);
                    zcode::handle_line(&app, "s", &proc, &json!({
                        "id": req["id"],
                        "result": {
                            "hasMore": false,
                            "rows": [
                                {"rowId":1,"kind":"userInput","origin":"realUser","text":"older","visibility":"visible"},
                                {"rowId":2,"kind":"assistantText","text":"old reply","state":"complete","visibility":"visible"},
                            ]
                        }
                    }).to_string());
                    answered_rows_range = true;
                }
                Some("v4/command") => {
                    zcode::handle_line(&app, "s", &proc, &json!({"id": req["id"], "result": {"status": "accepted"}}).to_string());
                    answered_send = true;
                }
                _ => {}
            }
        }

        // Older paged rows must prepend cleanly in front of the snapshot window even after `replace_all`.
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(3);
        while std::time::Instant::now() < deadline {
            let ids: Vec<String> = proc.timeline.lock().unwrap().rows.iter().map(|row| row.id().to_string()).collect();
            if ids.len() == 5 {
                assert_eq!(&ids[..4], ["z-1", "z-2", "z-3", "z-4"]);
                assert!(matches!(&proc.timeline.lock().unwrap().rows[4], ChatRow::User { text, .. } if text == "follow up"));
                return;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        panic!("older paged rows were not prepended; timeline ids: {:?}", proc.timeline.lock().unwrap().rows.iter().map(|r| r.id().to_string()).collect::<Vec<_>>());
    }

    /// Even when no message was parked during startup, the first V4 snapshot swaps out prefilled offline
    /// rows cleanly instead of duplicating them beside the live `z-*` rows.
    #[test]
    fn zcode_resumed_prefill_replaces_offline_rows_without_parked_prompt() {
        let app = ctx("zcode-prefill-no-parked");
        let proc = inert_process(SessionKind::Zcode);
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        zcode::test_prefill(&proc, vec![
            ChatRow::User { id: "h-0".into(), text: "earlier".into(), images: Vec::new(), at: None },
            ChatRow::Assistant { id: "h-1".into(), text: "reply".into(), streaming: false, at: None, duration_ms: None, model: None },
        ]);
        let snapshot = json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":0,"toSeq":2,"payload":{"kind":"snapshot","snapshot":{
                "revision":5,"logEpoch":"e1","control":{"phase":"idle","lastError":null},"pendingInteractions":[],
                "rows":{"window":[
                    {"rowId":1,"kind":"userInput","origin":"realUser","text":"earlier","visibility":"visible"},
                    {"rowId":2,"kind":"assistantText","text":"reply","state":"complete","visibility":"visible"},
                ],"totalCount":2}}}}}}).to_string();
        zcode::handle_line(&app, "s", &proc, &snapshot);

        let ids: Vec<String> = proc.timeline.lock().unwrap().rows.iter().map(|row| row.id().to_string()).collect();
        assert_eq!(ids, ["z-1", "z-2"], "offline prefilled rows must be replaced cleanly by V4 rows");
    }

    /// A failed `v4/conversation/subscribe` aborts startup, returns the parked prompt, and stops the dead
    /// process instead of leaving `ready == false` and trapping future messages in the queue.
    #[test]
    fn zcode_subscribe_error_clears_parked_prompt_and_stops_process() {
        let app = ctx("zcode-subscribe-error");
        let mut proc = inert_process(SessionKind::Zcode);
        Arc::get_mut(&mut proc).unwrap().cwd = Some("/w".into());
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        proc.ready.store(false, Ordering::Relaxed);
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());

        assert_eq!(app.chat().send(&app, "s", "hello", vec![], "queue").unwrap(), "sent");
        assert_eq!(proc.timeline.lock().unwrap().rows.len(), 1);
        let sub_id = proc.request_id("zcode_subscribe");
        zcode::handle_line(&app, "s", &proc, &json!({"id": sub_id, "error": {"code": -32603, "message": "resume failed"}}).to_string());

        assert!(!proc.ready.load(Ordering::Relaxed));
        assert!(!proc.alive.load(Ordering::Relaxed));
        assert!(!proc.turn.lock().unwrap().running);
        assert!(proc.timeline.lock().unwrap().rows.is_empty(), "the parked row is rolled back to the composer");
    }

    /// When ZCode rejects `sendText` with `heldQueueDispositionRequired` after a stop, retrying with
    /// `keepQueueAndSend` updates `awaiting` and `own_inputs` to the replacement command id so the echoed
    /// input is not duplicated and the terminal `turnHeader` ends the turn instead of leaving `turn.running`
    /// stuck forever.
    #[test]
    fn zcode_held_queue_retry_tracks_replacement_command_and_ends_turn() {
        use std::io::BufRead as _;
        let app = ctx("zcode-held-queue-retry");
        let mut proc = inert_process(SessionKind::Zcode);
        Arc::get_mut(&mut proc).unwrap().cwd = Some("/w".into());
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        proc.ready.store(true, Ordering::Relaxed);
        proc.turn.lock().unwrap().running = true;
        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let mut stdout = std::io::BufReader::new(child.stdout.take().unwrap());
        *proc.stdin.lock().unwrap() = Some(child.stdin.take().unwrap());
        *proc.child.lock().unwrap() = child;
        proc.timeline.lock().unwrap().upsert(ChatRow::User { id: "u-1".into(), text: "continue".into(), images: Vec::new(), at: None });

        zcode::dispatch(&app, "s", &proc, "u-1", "continue", &[]).unwrap();
        let mut line = String::new();
        stdout.read_line(&mut line).unwrap();
        let first_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(first_req["params"]["type"], "sendText");
        let first_cmd = first_req["params"]["commandId"].as_str().unwrap().to_string();

        // Refuse with `heldQueueDispositionRequired`; the engine must retry with `keepQueueAndSend`.
        zcode::handle_line(&app, "s", &proc, &json!({
            "id": first_req["id"],
            "result": {"status": "rejected", "reasonCode": "heldQueueDispositionRequired"}
        }).to_string());

        line.clear();
        stdout.read_line(&mut line).unwrap();
        let retry_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(retry_req["params"]["type"], "sendText");
        assert_eq!(retry_req["params"]["payload"]["heldQueueDisposition"], "keepQueueAndSend");
        let retry_cmd = retry_req["params"]["commandId"].as_str().unwrap().to_string();
        assert_ne!(retry_cmd, first_cmd);
        zcode::handle_line(&app, "s", &proc, &json!({"id": retry_req["id"], "result": {"status": "accepted"}}).to_string());

        // The retried turn's frames carry `retry_cmd`; echo must stay deduplicated and completion must end the turn.
        let frame = |from: u64, to: u64, deltas: Value| json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":from,"toSeq":to,"payload":{"kind":"deltas","deltas":deltas}}}}).to_string();
        zcode::handle_line(&app, "s", &proc, &frame(1, 3, json!([
            {"op":"row.appended","row":{"rowId":10,"kind":"turnHeader","state":"running","sourceCommandId":retry_cmd,"visibility":"visible"}},
            {"op":"row.appended","row":{"rowId":11,"kind":"userInput","text":"continue","sourceCommandId":retry_cmd,"visibility":"visible"}},
            {"op":"row.upserted","row":{"rowId":10,"kind":"turnHeader","state":"completedSuccess","sourceCommandId":retry_cmd,"visibility":"visible"}},
        ])));

        assert!(!proc.turn.lock().unwrap().running, "retried turn must end so later messages do not stay queued");
        let user_rows = proc.timeline.lock().unwrap().rows.iter().filter(|r| matches!(r, ChatRow::User { .. })).count();
        assert_eq!(user_rows, 1, "retried echo must not draw a duplicate user bubble");
    }

    /// Stopping a ZCode session while its opening prompt is still parked cancels the turn cleanly without
    /// requiring a native conversation id.
    #[test]
    fn zcode_interrupt_cancels_parked_startup_prompt() {
        let app = ctx("zcode-interrupt-parked");
        let proc = inert_process(SessionKind::Zcode);
        proc.ready.store(false, Ordering::Relaxed);
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());

        assert_eq!(app.chat().send(&app, "s", "hello", vec![], "queue").unwrap(), "sent");
        assert!(proc.turn.lock().unwrap().running);
        app.chat().interrupt(&app, "s").unwrap();
        assert!(!proc.turn.lock().unwrap().running);
        assert!(proc.zcode.lock().unwrap().startup_prompt.is_none());
    }

    /// Official MCP auth header requests return structured `{ok, headers/reason}` answers rather than `-32601`,
    /// rejecting untrusted origins while authorizing trusted official HTTPS origins.
    #[test]
    fn zcode_official_mcp_auth_headers_and_compact_follow_protocol() {
        use std::io::{BufRead, BufReader};
        let app = ctx("zcode-official-mcp-and-compact");
        let proc = inert_process(SessionKind::Zcode);
        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().unwrap();
        let stdin = child.stdin.take().unwrap();
        let mut stdout = BufReader::new(child.stdout.take().unwrap());
        *proc.child.lock().unwrap() = child;
        *proc.stdin.lock().unwrap() = Some(stdin);
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        *proc.model.lock().unwrap() = Some("account:bigmodel-team-coding-plan/GLM-5.3".into());
        *proc.effort.lock().unwrap() = Some("high".into());

        // Without an account configured, official MCP auth returns structured `official_auth_unavailable`.
        zcode::handle_line(&app, "s", &proc, &json!({
            "id": "mcp-1",
            "method": "interaction/requestOfficialMcpAuthHeaders",
            "params": {"mcpKey": "web-search", "pluginId": "zcode-official", "targetOrigin": "https://zcode.z.ai"}
        }).to_string());
        let mut line = String::new();
        stdout.read_line(&mut line).unwrap();
        let reply: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(reply["id"], "mcp-1");
        assert_eq!(reply["result"], json!({"ok": false, "reason": "official_auth_unavailable"}));
        assert!(reply.get("error").is_none(), "must not fall back to -32601");

        // `/compact` without instructions sends V4 `compact` with `modelSelection`.
        zcode::compact(&proc, None).unwrap();
        line.clear();
        stdout.read_line(&mut line).unwrap();
        let compact_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(compact_req["method"], "v4/command");
        assert_eq!(compact_req["params"]["type"], "compact");
        assert_eq!(compact_req["params"]["payload"]["modelSelection"]["providerId"], "account:bigmodel-team-coding-plan");
        assert_eq!(compact_req["params"]["payload"]["modelSelection"]["modelId"], "GLM-5.3");
        assert_eq!(compact_req["params"]["payload"]["modelSelection"]["options"]["reasoningLevel"], "high");

        // `/compact <instructions>` routes via `sendText` with `/compact ...` and `modelSelection`.
        zcode::compact(&proc, Some("keep API decisions")).unwrap();
        line.clear();
        stdout.read_line(&mut line).unwrap();
        let compact_inst_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(compact_inst_req["params"]["type"], "sendText");
        assert_eq!(compact_inst_req["params"]["payload"]["text"], "/compact keep API decisions");
        assert_eq!(compact_inst_req["params"]["payload"]["modelSelection"]["modelId"], "GLM-5.3");

        // Historical `userInput` with an image attachment hydrates `ChatRow::User.images` asynchronously.
        let frame = json!({
            "method": "v4/conversation/frame",
            "params": {
                "wireVersion": 3, "kind": "complete",
                "frame": {
                    "topic": "conversation/sess_1", "fromSeq": 0, "toSeq": 1,
                    "payload": {
                        "kind": "snapshot",
                        "snapshot": {
                            "revision": 1, "logEpoch": "e1",
                            "rows": {
                                "totalCount": 1,
                                "window": [{
                                    "rowId": 5, "kind": "userInput", "entityId": "msg_5",
                                    "text": "describe this", "origin": "realUser", "visibility": "visible",
                                    "attachments": [{"ref": "zcode-artifact://sess_1/a1", "fileName": "img.png", "mime": "image/png", "bytes": 4}]
                                }]
                            }
                        }
                    }
                }
            }
        }).to_string();
        zcode::handle_line(&app, "s", &proc, &frame);
        line.clear();
        stdout.read_line(&mut line).unwrap();
        let read_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(read_req["method"], "v4/conversation/attachmentRead");
        assert_eq!(read_req["params"]["ref"], "zcode-artifact://sess_1/a1");
        zcode::handle_line(&app, "s", &proc, &json!({
            "id": read_req["id"],
            "result": {"dataBase64": "AQIDBA==", "mediaType": "image/png", "totalBytes": 4, "nextOffset": null}
        }).to_string());
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(3);
        let mut hydrated = false;
        while std::time::Instant::now() < deadline {
            let timeline = proc.timeline.lock().unwrap();
            if let Some(ChatRow::User { images, .. }) = timeline.rows.iter().find(|r| r.id() == "z-5") {
                if images.len() == 1 && images[0].mime_type == "image/png" && images[0].data == "AQIDBA==" {
                    hydrated = true;
                    break;
                }
            }
            drop(timeline);
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        assert!(hydrated, "user image attachment should be hydrated onto the timeline row");
    }

    /// ZCode's `onTurnError` emits `row.upserted` (`turnHeader`, `state: "failed"`) before `state.updated`
    /// (`control.lastError`) in the same frame, and may also deliver `control.lastError` in a later frame.
    /// Both orderings must surface the real error message instead of leaving `"The turn failed"`.
    #[test]
    fn zcode_failed_turn_preserves_last_error_regardless_of_delta_order() {
        let app = ctx("zcode-error-order");
        let proc = inert_process(SessionKind::Zcode);
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        let frame = |from: u64, to: u64, deltas: Value| json!({"method":"v4/conversation/frame","params":{"wireVersion":3,"kind":"complete",
            "frame":{"topic":"conversation/sess_1","fromSeq":from,"toSeq":to,"payload":{"kind":"deltas","deltas":deltas}}}}).to_string();

        // Same-frame: `turnHeader` (`failed`) arrives before `state.updated` (`control.lastError`).
        proc.turn.lock().unwrap().running = true;
        zcode::test_await(&proc, "cmd-1", "u-1");
        zcode::handle_line(&app, "s", &proc, &frame(0, 2, json!([
            {"op":"row.appended","row":{"rowId":1,"kind":"turnHeader","state":"running","sourceCommandId":"cmd-1","visibility":"visible"}},
            {"op":"row.upserted","row":{"rowId":1,"kind":"turnHeader","state":"failed","sourceCommandId":"cmd-1","visibility":"visible"}},
            {"op":"state.updated","patch":{"control":{"phase":"error","lastError":{"code":"model_request_failed","message":"Sign in to ZCode again from the ZCode account menu to use this plan."}}}},
        ])));
        assert!(!proc.turn.lock().unwrap().running);
        assert!(proc.timeline.lock().unwrap().rows.iter().any(|row| matches!(
            row,
            ChatRow::Error { id, message }
                if id == "e-z-1" && message == "Sign in to ZCode again from the ZCode account menu to use this plan."
        )));

        // Cross-frame: `turnHeader` (`failed`) arrives in one frame and `control.lastError` in the next.
        proc.turn.lock().unwrap().running = true;
        zcode::test_await(&proc, "cmd-2", "u-2");
        zcode::handle_line(&app, "s", &proc, &frame(2, 3, json!([
            {"op":"state.updated","patch":{"control":{"phase":"running","lastError":null}}},
            {"op":"row.appended","row":{"rowId":2,"kind":"turnHeader","state":"running","sourceCommandId":"cmd-2","visibility":"visible"}},
            {"op":"row.upserted","row":{"rowId":2,"kind":"turnHeader","state":"failed","sourceCommandId":"cmd-2","visibility":"visible"}},
        ])));
        assert!(proc.timeline.lock().unwrap().rows.iter().any(|row| matches!(
            row,
            ChatRow::Error { id, message } if id == "e-z-2" && message == "The turn failed"
        )));
        zcode::handle_line(&app, "s", &proc, &frame(3, 4, json!([
            {"op":"state.updated","patch":{"control":{"phase":"error","lastError":{"code":"invalid_model_request","message":"Reasoning level is required"}}}},
        ])));
        assert!(proc.timeline.lock().unwrap().rows.iter().any(|row| matches!(
            row,
            ChatRow::Error { id, message } if id == "e-z-2" && message == "Reasoning level is required"
        )));
    }

    /// When a ZCode turn starts with a selected model and no explicit effort before the deferred catalogue
    /// has loaded, `send_turn` loads the catalogue first so `modelSelection` carries the model's required
    /// default reasoning level instead of failing with `invalid_model_request`.
    #[test]
    fn zcode_opening_turn_loads_catalog_for_default_reasoning_level() {
        use std::io::{BufRead, BufReader};
        let app = ctx("zcode-default-reasoning");
        let mut proc = inert_process(SessionKind::Zcode);
        Arc::get_mut(&mut proc).unwrap().cwd = Some("/w".into());
        *proc.model.lock().unwrap() = Some("account:bigmodel-individual-coding-plan/GLM-5.3".into());
        *proc.effort.lock().unwrap() = None;
        proc.ready.store(true, Ordering::Relaxed);
        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let mut stdout = BufReader::new(child.stdout.take().unwrap());
        *proc.stdin.lock().unwrap() = Some(child.stdin.take().unwrap());
        *proc.child.lock().unwrap() = child;

        zcode::dispatch(&app, "s", &proc, "u-1", "hello", &[]).unwrap();

        // First request is the synchronous draft `session/create` to learn default reasoning levels.
        let mut line = String::new();
        stdout.read_line(&mut line).unwrap();
        let catalog_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(catalog_req["method"], "session/create");
        zcode::handle_line(&app, "s", &proc, &json!({
            "id": catalog_req["id"],
            "result": {
                "session": {"sessionId": "draft_1"},
                "settings": {"model": {"available": [{
                    "ref": {"providerId": "account:bigmodel-individual-coding-plan", "modelId": "GLM-5.3"},
                    "label": "GLM-5.3",
                    "reasoning": {"defaultLevel": "enabled", "levels": [{"value": "disabled"}, {"value": "enabled"}]}
                }]}}
            }
        }).to_string());

        // Expect draft close + presentation + `createSession` carrying `options.reasoningLevel: "enabled"`.
        let mut create_req = None;
        for _ in 0..4 {
            line.clear();
            stdout.read_line(&mut line).unwrap();
            let req: Value = serde_json::from_str(line.trim()).unwrap();
            if req["method"] == "v4/command" && req["params"]["type"] == "createSession" {
                create_req = Some(req);
                break;
            }
        }
        let create_req = create_req.expect("createSession request should follow catalog lookup");
        assert_eq!(
            create_req["params"]["payload"]["config"]["modelSelection"],
            json!({
                "providerId": "account:bigmodel-individual-coding-plan",
                "modelId": "GLM-5.3",
                "options": {"reasoningLevel": "enabled"}
            })
        );
        // Reject the command so the worker thread exits cleanly.
        zcode::handle_line(&app, "s", &proc, &json!({
            "id": create_req["id"],
            "result": {"status": "rejected", "message": "done"}
        }).to_string());
    }

    /// When ZCode asks for provider runtime headers with no valid sign-in, VelaTerm opens the inline ZCode
    /// auth panel (`extras.auth.status == "required"`) alongside refusing the header request.
    #[test]
    fn zcode_missing_runtime_headers_triggers_auth_required() {
        use std::io::{BufRead, BufReader};
        let app = ctx("zcode-auth-required");
        let proc = inert_process(SessionKind::Zcode);
        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let mut stdout = BufReader::new(child.stdout.take().unwrap());
        *proc.stdin.lock().unwrap() = Some(child.stdin.take().unwrap());
        *proc.child.lock().unwrap() = child;

        zcode::handle_line(&app, "s", &proc, &json!({
            "id": "hdr-1",
            "method": "interaction/requestProviderRuntimeHeaders",
            "params": {"providerId": "account:bigmodel-individual-coding-plan", "accountAccess": {"mode": "individual-coding-plan", "accountType": "bigmodel"}}
        }).to_string());

        let mut line = String::new();
        stdout.read_line(&mut line).unwrap();
        let reply: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(reply["id"], "hdr-1");
        assert_eq!(reply["result"]["headersApplied"], false);
        assert_eq!(proc.extras.lock().unwrap().auth.as_ref().map(|a| a.status), Some("required"));
    }

    /// Workspace hook trust reviews must never auto-approve even in bypass mode, must send
    /// `respondWorkspaceHookReview` when explicitly approved, and must forward plugin `extra_mcp_servers`
    /// on `createSession`.
    #[test]
    fn zcode_workspace_hook_review_and_plugin_mcp_servers_follow_v4_schema() {
        use std::io::{BufRead, BufReader};
        let app = ctx("zcode-hook-review-mcp");
        let mut proc = inert_process(SessionKind::Zcode);
        Arc::get_mut(&mut proc).unwrap().cwd = Some("/w".into());
        *proc.mode.lock().unwrap() = "bypassPermissions".into();
        proc.ready.store(true, Ordering::Relaxed);
        let mut child = Command::new("cat").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().unwrap();
        let mut stdout = BufReader::new(child.stdout.take().unwrap());
        *proc.stdin.lock().unwrap() = Some(child.stdin.take().unwrap());
        *proc.child.lock().unwrap() = child;
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());
        app.chat().configure_plugin_runtime(
            "s",
            None,
            vec![json!({"name": "bot-mcp", "command": "node", "args": ["mcp.js"], "env": {"K": "V"}})],
            None,
        );

        // Opening `createSession` carries normalized `mcpServers`.
        zcode::dispatch(&app, "s", &proc, "u-1", "hi", &[]).unwrap();
        let mut line = String::new();
        stdout.read_line(&mut line).unwrap();
        let create_req: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(create_req["params"]["type"], "createSession");
        assert_eq!(create_req["params"]["payload"]["mcpServers"][0]["name"], "bot-mcp");
        assert_eq!(create_req["params"]["payload"]["mcpServers"][0]["isolation"], "session");
        zcode::handle_line(&app, "s", &proc, &json!({
            "id": create_req["id"],
            "result": {"status": "rejected", "message": "stop"}
        }).to_string());

        // Under `bypassPermissions`, `workspaceHookReview` still pauses as a card instead of auto-approving.
        *proc.agent_session_id.lock().unwrap() = Some("sess_1".into());
        let digest = "b".repeat(64);
        let frame = json!({
            "method": "v4/conversation/frame",
            "params": {"wireVersion": 3, "kind": "complete", "frame": {
                "topic": "conversation/sess_1", "fromSeq": 0, "toSeq": 1,
                "payload": {"kind": "deltas", "deltas": [{
                    "op": "state.updated",
                    "patch": {"pendingInteractions": [{
                        "interactionId": "whr_9",
                        "kind": "workspaceHookReview",
                        "payload": {
                            "kind": "workspaceHookReview",
                            "interactionId": "whr_9",
                            "reviewFlowId": "flow_9",
                            "generation": 1,
                            "sessionId": "sess_1",
                            "taskId": "t_9",
                            "runId": "r_9",
                            "workspaceIdentity": "/w",
                            "workspaceLabel": "proj",
                            "bundleDigest": digest,
                            "items": [{"reviewItemId": "hk_1", "event": "Stop", "displayName": "hook", "displayCommand": "echo 1", "sourcePath": ".zcode/hooks.json", "configuredEnabled": true}]
                        }
                    }]}
                }]}
            }}
        }).to_string();
        zcode::handle_line(&app, "s", &proc, &frame);
        let card = proc.permissions.lock().unwrap().get("whr_9").cloned().expect("hook review must not auto-approve");

        // Explicit approval sends `respondWorkspaceHookReview`.
        zcode::respond(&app, "s", &proc, "whr_9", &card, true, None, None, None).unwrap();
        line.clear();
        stdout.read_line(&mut line).unwrap();
        let review_cmd: Value = serde_json::from_str(line.trim()).unwrap();
        assert_eq!(review_cmd["params"]["type"], "respondWorkspaceHookReview");
        assert_eq!(review_cmd["params"]["payload"]["decision"]["action"], "trust_selected");
        assert_eq!(review_cmd["params"]["payload"]["decision"]["reviewItemIds"], json!(["hk_1"]));
        assert!(proc.permissions.lock().unwrap().is_empty());
    }

    /// An OMP approval dialog becomes a permission card, and the answer travels back as its response.
    #[test]
    fn omp_extension_dialog_becomes_a_permission_card() {
        let app = ctx("omp-permission");
        let manager = ChatManager::new();
        let proc = inert_process(SessionKind::Omp);
        proc.pi.lock().unwrap().variant = Some(pi_protocol::PiVariant::Omp);
        // Give the process a live stdin so the reply can actually be written.
        let mut child = Command::new("cat")
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        *proc.child.lock().unwrap() = child;
        *proc.stdin.lock().unwrap() = Some(stdin);
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());

        let request = json!({
            "type":"extension_ui_request","id":"req-1","method":"select",
            "title":"Allow tool: bash\nCommand: echo hi","options":["Approve","Deny"],
        });
        pi::handle_line(&app, "s", &proc, &request.to_string());
        let card = proc
            .permissions
            .lock()
            .unwrap()
            .get("req-1")
            .cloned()
            .expect("the dialog is offered as a permission card");
        assert_eq!(card["_piKind"], "select");
        assert_eq!(card["tool_name"], "ToolApproval");

        manager
            .respond_permission(&app, "s", "req-1", true, None, None, None)
            .unwrap();
        assert!(proc.permissions.lock().unwrap().is_empty());
        assert!(proc.pi.lock().unwrap().requests.is_empty());
    }

    #[test]
    fn codex_model_switch_clears_effort_override_for_auto() {
        let app = ctx("codex-auto-effort");
        let manager = ChatManager::new();
        let proc = inert_process(SessionKind::Codex);
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());

        for automatic in [None, Some(""), Some(" \t ")] {
            manager.set_effort(&app, "s", Some("high")).unwrap();
            assert_eq!(manager.snapshot("s").effort.as_deref(), Some("high"));
            manager.set_model("s", Some("gpt-5.6-luna")).unwrap();
            manager.set_effort(&app, "s", automatic).unwrap();
            assert_eq!(manager.snapshot("s").model.as_deref(), Some("gpt-5.6-luna"));
            assert_eq!(manager.snapshot("s").effort, None);
        }
        manager.set_effort(&app, "s", Some("low")).unwrap();
        assert_eq!(manager.snapshot("s").effort.as_deref(), Some("low"));
    }

    /// A subagent's work belongs to the card that started it, not to the conversation.
    ///
    /// The agent runs a subagent inside a `Task` call and reports every line it produces as an ordinary
    /// frame tagged with that call's id. Without routing they land in the main timeline, so a Task that
    /// runs twenty tools buries the answer under twenty cards nobody asked for.
    #[test]
    fn a_subagents_work_lands_inside_its_task_card() {
        let rows = timeline_of(&[
            r#"{"type":"assistant","message":{"id":"m1","content":[{"type":"tool_use","id":"task-1","name":"Task","input":{"description":"List files"}}]}}"#,
            r#"{"type":"assistant","parent_tool_use_id":"task-1","message":{"id":"m2","content":[{"type":"tool_use","id":"bash-1","name":"Bash","input":{"command":"ls"}}]}}"#,
            r#"{"type":"user","parent_tool_use_id":"task-1","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"bash-1","content":"a.txt"}]}}"#,
            r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"task-1","content":"one file"}]}}"#,
        ]);
        assert_eq!(rows.len(), 1, "only the Task card belongs to the conversation");
        match &rows[0] {
            ChatRow::Tool { name, status, output, children, .. } => {
                assert_eq!(name, "Task");
                assert_eq!(*status, "completed");
                assert_eq!(output.as_deref(), Some("one file"));
                assert_eq!(children.len(), 1, "the subagent ran one tool");
                match &children[0] {
                    ChatRow::Tool { name, status, output, .. } => {
                        assert_eq!(name, "Bash");
                        assert_eq!(*status, "completed", "its result reached the child, not a new card");
                        assert_eq!(output.as_deref(), Some("a.txt"));
                    }
                    other => panic!("expected the subagent's tool call, got {other:?}"),
                }
            }
            other => panic!("expected the Task card, got {other:?}"),
        }
    }

    /// A subagent's prose stays in the card too, and the card survives its own result arriving.
    #[test]
    fn a_subagents_prose_stays_in_the_card_and_survives_the_result() {
        let rows = timeline_of(&[
            r#"{"type":"assistant","message":{"id":"m1","content":[{"type":"tool_use","id":"task-1","name":"Task","input":{}}]}}"#,
            r#"{"type":"assistant","parent_tool_use_id":"task-1","message":{"id":"m2","content":[{"type":"text","text":"looking"}]}}"#,
            r#"{"type":"user","message":{"role":"user","content":[{"type":"tool_result","tool_use_id":"task-1","content":"done"}]}}"#,
        ]);
        assert_eq!(rows.len(), 1);
        match &rows[0] {
            ChatRow::Tool { children, output, .. } => {
                assert_eq!(output.as_deref(), Some("done"));
                assert!(matches!(&children[0], ChatRow::Assistant { text, .. } if text == "looking"));
            }
            other => panic!("expected the Task card, got {other:?}"),
        }
    }

    /// Background subagents may emit no sidechain frames. Their task lifecycle must still identify the
    /// card, show the original prompt, report live usage, and settle it when the provider does.
    #[test]
    fn task_protocol_keeps_background_subagent_identity_progress_and_status() {
        let rows = timeline_of(&[
            r#"{"type":"system","subtype":"task_started","task_id":"task-a","tool_use_id":"tool-a","task_type":"local_agent","subagent_type":"Explore","description":"Inspect the parser","prompt":"Find the relevant parser"}"#,
            r#"{"type":"system","subtype":"task_progress","task_id":"task-a","usage":{"total_tokens":1234,"tool_uses":3,"duration_ms":90}}"#,
            r#"{"type":"assistant","parent_tool_use_id":"tool-a","message":{"id":"child-a","model":"claude-sonnet-5","content":[{"type":"text","text":"Found it"}]}}"#,
            r#"{"type":"system","subtype":"task_updated","task_id":"task-a","patch":{"status":"completed"}}"#,
            r#"{"type":"system","subtype":"task_notification","task_id":"task-a","tool_use_id":"tool-a","status":"completed","summary":"Parser inspected","usage":{"total_tokens":1500,"tool_uses":4,"duration_ms":120}}"#,
        ]);
        // No turn runs here, so the finished subagent wakes the agent and the timeline marks it.
        assert_eq!(rows.len(), 2);
        assert!(matches!(&rows[1], ChatRow::Wake { summary, .. } if summary == "Parser inspected"));
        match &rows[0] {
            ChatRow::Tool { status, output, subagent: Some(facts), children, .. } => {
                assert_eq!(*status, "completed");
                assert_eq!(output.as_deref(), Some("Parser inspected"));
                assert_eq!(facts.title.as_deref(), Some("Explore"));
                assert_eq!(facts.description.as_deref(), Some("Inspect the parser"));
                assert_eq!(facts.model.as_deref(), Some("claude-sonnet-5"));
                assert_eq!(facts.total_tokens, Some(1500));
                assert_eq!(facts.tool_uses, Some(4));
                assert_eq!(facts.duration_ms, Some(120));
                assert!(matches!(&children[0], ChatRow::User { text, .. } if text == "Find the relevant parser"));
                assert!(matches!(&children[1], ChatRow::Assistant { text, .. } if text == "Found it"));
            }
            other => panic!("expected a described subagent card, got {other:?}"),
        }
    }

    /// Background shell tasks use the same task protocol but are not subagents and must not appear as
    /// synthetic Task cards in the conversation.
    #[test]
    fn task_protocol_ignores_background_shells() {
        let rows = timeline_of(&[
            r#"{"type":"system","subtype":"task_started","task_id":"shell-a","tool_use_id":"tool-shell","task_type":"local_bash","description":"sleep"}"#,
            r#"{"type":"system","subtype":"task_progress","task_id":"shell-a","usage":{"total_tokens":99}}"#,
        ]);
        assert!(rows.is_empty());
    }

    /// Snapshot payloads carry lightweight references while the owning session can still resolve both
    /// timeline and queued attachments on demand.
    #[test]
    fn snapshots_reference_image_bytes_instead_of_retransmitting_them() {
        let session_id = "snapshot-images";
        let proc = inert_process(SessionKind::Claude);
        let image = ChatImage {
            mime_type: "image/png".to_string(),
            data: "QUJDREVGR0g=".to_string(),
        };
        proc.timeline.lock().unwrap().upsert(ChatRow::User {
            id: "user-image".to_string(),
            text: "look".to_string(),
            images: vec![image.clone()],
            at: None,
        });
        proc.turn.lock().unwrap().waiting.push(QueuedMessage {
            id: "queued-image".to_string(),
            text: "next".to_string(),
            images: vec![image.clone()],
        });
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert(session_id.to_string(), proc);

        let snapshot = manager.snapshot(session_id);
        let wire = serde_json::to_value(&snapshot).unwrap();
        assert!(!wire.to_string().contains(&image.data));
        let row_ref = wire["rows"][0]["images"][0]["attachmentId"].as_str().unwrap();
        let queue_ref = wire["queue"][0]["images"][0]["attachmentId"].as_str().unwrap();
        assert_eq!(manager.attachment(session_id, row_ref).unwrap(), image);
        assert_eq!(manager.attachment(session_id, queue_ref).unwrap().data, "QUJDREVGR0g=");
    }

    #[test]
    fn delayed_history_keeps_new_native_rows_and_cannot_cross_a_clear_or_rewind() {
        let row=|id:&str,text:&str|ChatRow::User {id:id.into(),text:text.into(),images:vec![],at:None};
        let mut timeline=Timeline::default();timeline.upsert(row("same-native","Live confirmation"));timeline.upsert(row("new","New user input"));
        assert!(timeline.restore_prefix(vec![row("old","Older original"),row("same-native","Earlier snapshot")]));
        assert_eq!(timeline.user_messages(),vec![("old".into(),"Older original".into()),("same-native".into(),"Live confirmation".into()),("new".into(),"New user input".into())]);
        assert!(matches!(timeline.take_flush(),TimelineFlush::Replace(rows) if rows.len()==3));
        assert!(!timeline.restore_prefix(vec![row("stale","Stale second restoration")]));
        let mut cleared=Timeline::default();cleared.upsert(row("live","Before clear"));cleared.replace_all(vec![]);
        assert!(!cleared.restore_prefix(vec![row("old","Must stay cleared")]));assert!(cleared.rows.is_empty());
        let mut rewound=Timeline::default();rewound.upsert(row("keep","Keep"));rewound.upsert(row("drop","Rewind boundary"));
        assert!(rewound.trim_from_user("drop"));assert!(!rewound.restore_prefix(vec![row("drop","Must stay removed")]));assert_eq!(rewound.rows.len(),1);
    }

    #[test]
    fn prepended_retired_history_stays_in_front_of_a_rebuilt_timeline() {
        let row=|id:&str,text:&str|ChatRow::User {id:id.into(),text:text.into(),images:vec![],at:None};
        let mut timeline=Timeline::default();timeline.upsert(row("live","New OpenCode turn"));timeline.replace_all(vec![row("live","New OpenCode turn")]);
        // A resumed OpenCode store has already replaced the timeline; the retired recording still leads.
        timeline.prepend_history(vec![row("old","Retired harness turn"),row("live","Stale OpenCode copy")]);
        assert_eq!(timeline.user_messages(),vec![("old".into(),"Retired harness turn".into()),("live".into(),"New OpenCode turn".into())]);
        assert!(matches!(timeline.take_flush(),TimelineFlush::Replace(rows) if rows.len()==2));
    }

    #[test]
    fn codex_reset_includes_restored_history_before_live_rows_arrive() {
        let proc = inert_process(SessionKind::Codex);
        let rows = (0..150).map(|i| ChatRow::User {
            id: format!("r{i}"), text: format!("message {i}"), images: vec![], at: None,
        }).collect();
        proc.timeline.lock().unwrap().replace_all(rows);
        let event = reset_event(&proc);
        assert_eq!(event["type"], "reset");
        assert_eq!(event["epoch"], proc.started_at);
        assert_eq!(event["revision"], 1);
        assert_eq!(event["rows"].as_array().unwrap().len(), SNAPSHOT_PAGE_ROWS);
        assert_eq!(event["rows"][0]["id"], "r90");
        assert_eq!(event["rows"][59]["id"], "r149");
        assert_eq!(event["positions"]["r90"], 90);
        assert_eq!(event["hasMore"], true);
        // The ordinary flusher may repeat this baseline without losing or duplicating history.
        assert!(matches!(proc.timeline.lock().unwrap().take_flush(), TimelineFlush::Replace(rows) if rows.len() == 150));
    }

    #[test]
    fn replayed_history_pages_to_the_beginning_while_live_rows_arrive() {
        let messages: Vec<_> = (0..1003).map(|i| crate::agent::opencode_store::OpencodeMessage {
            info: json!({"id":format!("m{i}"),"role":"user"}),
            parts: vec![json!({"id":format!("p{i}"),"type":"text","text":format!("message {i}")})],
        }).collect();
        let restored = super::super::opencode_timeline::rows(&messages, &|_| None);
        let expected: Vec<_> = restored.iter().map(|row| row.id().to_string()).collect();
        assert_eq!(expected.len(), 1003);
        let proc = inert_process(SessionKind::Opencode);
        proc.timeline.lock().unwrap().replace_all(restored);
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("history".into(), proc.clone());
        let mut page = manager.snapshot_window("history", Some(&ChatWindow::default()));
        assert_eq!(page.user_messages.as_ref().unwrap().len(), 1003);
        assert_eq!(page.user_messages.as_ref().unwrap()[0].id, expected[0]);
        let revision = page.rows_revision;
        let mut ids: Vec<String> = Vec::new();
        loop {
            assert!(page.rows.len() <= SNAPSHOT_PAGE_ROWS);
            let before = page.rows.first().unwrap().id().to_string();
            let mut older: Vec<_> = page.rows.iter().map(|row| row.id().to_string()).collect();
            older.append(&mut ids);
            ids = older;
            if !page.has_more { break; }
            proc.timeline.lock().unwrap().upsert(ChatRow::User {
                id: "live".into(), text: "new message".into(), images: vec![], at: None,
            });
            page = manager.snapshot_window("history", Some(&ChatWindow {
                before: Some(before), epoch: page.started_at, ..Default::default()
            }));
            assert_eq!(page.page_kind, "history");
            assert!(page.user_messages.is_none(), "history pages do not repeat the whole directory");
        }
        assert_eq!(ids, expected, "every restored row appears exactly once and in order");
        let delta = manager.snapshot_window("history", Some(&ChatWindow {
            since: Some(revision), from: ids.first().cloned(), epoch: page.started_at, ..Default::default()
        }));
        assert_eq!(delta.rows.iter().map(ChatRow::id).collect::<Vec<_>>(), ["live"]);
        assert_eq!(delta.user_messages.as_ref().unwrap().last().unwrap().id, "live");
        assert!(!delta.has_more);
    }

    #[test]
    fn stderr_without_line_breaks_is_drained_with_a_fixed_retention_budget() {
        use std::io::Read;
        let mut input=std::io::repeat(b'x').take(3*1024*1024);let mut updates=Vec::new();
        drain_stderr(&mut input,8192,|text|updates.push(text)).unwrap();
        assert_eq!(input.limit(),0);assert_eq!(updates.len(),1);assert_eq!(updates[0],format!("{}\n","x".repeat(8191)));
        let mut updates=Vec::new();drain_stderr("雪😀\r\nsecond line".as_bytes(),8192,|text|updates.push(text)).unwrap();
        assert_eq!(updates.last().unwrap(),"雪😀\nsecond line\n");
    }

    #[test]
    fn drain_stderr_strips_ansi_escape_sequences() {
        let raw = "\x1b[2m2026-11-22T06:13:11Z\x1b[0m \x1b[31mERROR\x1b[0m \x1b[2mcodex_core::session\x1b[0m: thread-store conflict\r\n";
        let mut updates = Vec::new();
        drain_stderr(raw.as_bytes(), 8192, |text| updates.push(text)).unwrap();
        assert_eq!(updates.last().unwrap(), "2026-11-22T06:13:11Z ERROR codex_core::session: thread-store conflict\n");
    }

    #[test]
    fn codex_active_writer_resume_failure_emits_stable_error_code() {
        let app = ctx("codex-active-writer");
        let events = std::sync::Arc::new(std::sync::Mutex::new(Vec::<Value>::new()));
        let seen = events.clone();
        let _un = app.listen("chat://event/s", move |payload| {
            if let Ok(value) = serde_json::from_str::<Value>(payload) { seen.lock().unwrap().push(value); }
        });
        let proc = inert_process(SessionKind::Codex);
        *proc.agent_session_id.lock().unwrap() = Some("01a1d769-830a-75a1-a110-67e01b00387e".into());
        proc.pending.lock().unwrap().insert("resume-1".into(), "thread_resume");
        handle_codex_line(
            &app,
            "s",
            &proc,
            &json!({"id":"resume-1","error":{"message":"\x1b[31mFailed to create session: thread-store conflict: thread 01a1d769-830a-75a1-a110-67e01b00387e already has an active writer\x1b[0m"}}).to_string(),
        );
        let emitted = events.lock().unwrap();
        assert!(emitted.iter().any(|e| e["type"] == "error" && e["message"] == "codex_thread_active_writer:01a1d769-830a-75a1-a110-67e01b00387e"));
        let _ = proc.child.lock().unwrap().wait();
    }

    #[test]
    fn control_snapshot_does_not_copy_rows_or_build_the_message_directory() {
        let proc = inert_process(SessionKind::Claude);
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("control".into(), proc.clone());
        proc.timeline.lock().unwrap().upsert(ChatRow::User {
            id: "large-original".into(), text: "x".repeat(2*1024*1024), images: vec![], at: None,
        });
        let revision = proc.timeline.lock().unwrap().revision;
        let snapshot = manager.snapshot_window("control", Some(&ChatWindow {control_only:true,..Default::default()}));
        assert_eq!(snapshot.page_kind,"control");
        assert_eq!(snapshot.total_rows,1);
        assert!(snapshot.rows.is_empty() && snapshot.positions.is_empty() && snapshot.user_messages.is_none());
        assert_eq!(snapshot.rows_revision,revision);
        assert_eq!(proc.timeline.lock().unwrap().revision,revision);
        assert!(serde_json::to_vec(&snapshot).unwrap().len()<8*1024);
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn legacy_details_are_bounded_before_constructing_a_complete_json_value() {
        let original="雪😀 original input\n".repeat(200_000);
        let row=ChatRow::Tool {id:"large".into(),name:"Write".into(),input:json!({"file_path":"/project/notes.md","content":original,"late":719}),output:None,
            is_error:false,status:"completed",subagent:None,children:vec![]};
        // The preview keeps only short string fields, so the collapsed card still names the file.
        let preview=snapshot_row(&row);assert_eq!(preview["detailAvailable"],true);
        assert_eq!(preview["input"],json!({"file_path":"/project/notes.md"}));
        assert_eq!(bounded_detail_row(&row).unwrap_err(),crate::agent::history_store::compat::UPGRADE);
        let mut writer=RowBytes {bytes:Vec::new(),limit:64*1024};assert!(serde_json::to_writer(&mut writer,&DetailRow(&row)).is_err());assert_eq!(writer.bytes.len(),64*1024);
        let small=ChatRow::Tool {id:"small".into(),name:"Bash".into(),input:json!({"command":"pwd"}),output:Some("/project".into()),
            is_error:false,status:"completed",subagent:None,children:vec![]};assert_eq!(bounded_detail_row(&small).unwrap(),detail_row(&small));
    }

    #[test]
    fn legacy_child_details_keep_image_bytes_out_of_the_wire_and_reject_giant_prose() {
        let child=ChatRow::User {id:"user".into(),text:"Question".into(),images:vec![ChatImage {mime_type:"image/png".into(),data:"Only original attachment bytes".into()}],at:Some(1)};
        let mut row=ChatRow::Tool {id:"task".into(),name:"Task".into(),input:Value::Null,output:None,is_error:false,status:"completed",subagent:None,children:vec![child]};
        let detail=bounded_detail_row(&row).unwrap();assert_eq!(detail["children"][0]["images"][0]["attachmentId"],row_attachment_id("user",0));assert!(!detail.to_string().contains("Only original attachment bytes"));
        if let ChatRow::Tool {children,..}=&mut row {children.push(ChatRow::Assistant {id:"long".into(),text:"x".repeat(3*1024*1024),streaming:false,at:None,model:None,duration_ms:None});}
        assert_eq!(bounded_detail_row(&row).unwrap_err(),crate::agent::history_store::compat::UPGRADE);
    }

    #[test]
    fn remote_windows_page_and_reconnect_without_skipping_history() {
        let proc = inert_process(SessionKind::Claude);
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("window".into(), proc.clone());
        let user = |i: usize| ChatRow::User { id: format!("r{i}"), text: format!("message {i}"), images: vec![], at: None };
        for i in 0..150 { proc.timeline.lock().unwrap().upsert(user(i)); }
        let recent = manager.snapshot_window("window", Some(&ChatWindow::default()));
        assert_eq!(recent.rows.len(), 60);
        assert_eq!(recent.rows[0].id(), "r90");
        assert_eq!(recent.positions["r90"], 90);
        assert!(recent.has_more);
        let history = manager.snapshot_window("window", Some(&ChatWindow { before: Some("r90".into()), epoch: recent.started_at, ..Default::default() }));
        assert_eq!(history.page_kind, "history");
        assert_eq!(history.rows[0].id(), "r30");
        assert_eq!(history.rows.last().unwrap().id(), "r89");
        // An updated row outside the loaded window must not move its history cursor.
        for i in [2, 100, 150] { proc.timeline.lock().unwrap().upsert(user(i)); }
        let delta = manager.snapshot_window("window", Some(&ChatWindow { since: Some(recent.rows_revision), from: Some("r90".into()), epoch: recent.started_at, ..Default::default() }));
        assert_eq!(delta.page_kind, "delta");
        assert_eq!(delta.rows.iter().map(ChatRow::id).collect::<Vec<_>>(), vec!["r100", "r150"]);
        proc.timeline.lock().unwrap().replace_all(vec![user(0)]);
        let reset = manager.snapshot_window("window", Some(&ChatWindow { since: Some(delta.rows_revision), epoch: delta.started_at, ..Default::default() }));
        assert_eq!(reset.page_kind, "recent");
        assert_eq!(reset.rows.len(), 1);
    }

    #[test]
    fn running_acp_process_ignores_stale_v2_snapshot_requests() {
        let app = ctx("dispatch-acp-v2-to-v1-fallback");
        let session = {
            let conn = app.db().conn.lock().unwrap();
            let project = crate::db::repo::create_virtual_project(&conn, "test").unwrap();
            let group = crate::db::repo::create_group(&conn, &project.id, None, "Default").unwrap();
            crate::db::repo::create_session(&conn, &project.id, Some(&group.id), "Antigravity 1", SessionKind::Antigravity, None, None, None, None, None).unwrap()
        };
        let proc = inert_process(SessionKind::Antigravity);
        let user = |i: usize| ChatRow::User { id: format!("acp-u{i}"), text: format!("message {i}"), images: vec![], at: None };
        for i in 0..150 { proc.timeline.lock().unwrap().upsert(user(i)); }
        app.chat().sessions.lock().unwrap().insert(session.id.clone(), proc.clone());

        // Live ACP processes keep their timeline under v1 even if the client still holds an idle v2 generation.
        let recent = crate::web::dispatch::dispatch(
            &app,
            "chat_snapshot",
            &json!({
                "sessionId": session.id,
                "preferBounded": true,
                "protocolVersion": 2,
                "historyGeneration": "stale-gen",
                "window": { "protocolVersion": 2, "historyGeneration": "stale-gen" },
            }),
            crate::pty::manager::DESKTOP_SOURCE,
            crate::web::dispatch::CallOrigin::Local,
        ).unwrap();
        assert_eq!(recent["pageKind"], "recent");
        assert_eq!(recent["rows"].as_array().unwrap().len(), 60);
        assert_eq!(recent["rows"][0]["id"], "acp-u90");
        assert_eq!(recent["hasMore"], true);
        assert_ne!(recent.get("protocolVersion").and_then(|v| v.as_u64()), Some(2));

        let history = crate::web::dispatch::dispatch(
            &app,
            "chat_snapshot",
            &json!({
                "sessionId": session.id,
                "preferBounded": true,
                "protocolVersion": 2,
                "historyGeneration": "stale-gen",
                "window": { "before": "acp-u90", "epoch": proc.started_at },
            }),
            crate::pty::manager::DESKTOP_SOURCE,
            crate::web::dispatch::CallOrigin::Local,
        ).unwrap();
        assert_eq!(history["pageKind"], "history");
        let rows = history["rows"].as_array().unwrap();
        assert_eq!(rows.len(), 60);
        assert_eq!(rows[0]["id"], "acp-u30");
        assert_eq!(rows.last().unwrap()["id"], "acp-u89");
        assert_eq!(history["hasMore"], true);
        assert_ne!(history.get("protocolVersion").and_then(|v| v.as_u64()), Some(2));
    }

    #[test]
    fn antigravity_large_transcript_pages_history_across_prefill_live_turns_and_snapshots() {
        struct BrainCleanup {
            conv_id: String,
            dir: std::path::PathBuf,
        }
        impl Drop for BrainCleanup {
            fn drop(&mut self) {
                crate::agent::antigravity::set_test_system_dir(&self.conv_id, None);
                let _ = std::fs::remove_dir_all(&self.dir);
            }
        }

        let app = ctx("agy-large-paged-history");
        let conv_id = format!("test-agy-large-{}", uuid::Uuid::new_v4());
        let brain_dir = std::env::temp_dir().join(&conv_id);
        let sys_dir = brain_dir.join(".system_generated");
        crate::agent::antigravity::set_test_system_dir(&conv_id, Some(sys_dir.clone()));
        let _cleanup = BrainCleanup { conv_id: conv_id.clone(), dir: brain_dir };
        let logs_dir = sys_dir.join("logs");
        std::fs::create_dir_all(&logs_dir).unwrap();
        let transcript_path = logs_dir.join("transcript_full.jsonl");

        // Exceed `PAGE_BYTES * 64` (32 MiB) so `acp::prefill` hits `detail_requires_paging:`.
        {
            use std::io::{BufWriter, Write};
            let mut writer = BufWriter::new(std::fs::File::create(&transcript_path).unwrap());
            let payload = "x".repeat(1024 * 1024);
            for idx in 0..34 {
                writeln!(
                    writer,
                    "{}",
                    json!({
                        "step_index": idx * 2,
                        "type": "USER_INPUT",
                        "content": format!("<USER_REQUEST>Historical prompt {idx}</USER_REQUEST>\n<ADDITIONAL_METADATA>{payload}</ADDITIONAL_METADATA>")
                    })
                )
                .unwrap();
                writeln!(
                    writer,
                    "{}",
                    json!({
                        "step_index": idx * 2 + 1,
                        "type": "PLANNER_RESPONSE",
                        "status": "DONE",
                        "content": format!("Historical answer {idx}")
                    })
                )
                .unwrap();
            }
            writer.flush().unwrap();
        }
        assert!(
            std::fs::metadata(&transcript_path).unwrap().len()
                > (crate::agent::history_store::limits::PAGE_BYTES as u64) * 64
        );

        let session = {
            let conn = app.db().conn.lock().unwrap();
            let project = crate::db::repo::create_virtual_project(&conn, "test").unwrap();
            let group = crate::db::repo::create_group(&conn, &project.id, None, "Default").unwrap();
            let s = crate::db::repo::create_session(
                &conn,
                &project.id,
                Some(&group.id),
                "Large Antigravity",
                SessionKind::Antigravity,
                None,
                None,
                None,
                None,
                None,
            )
            .unwrap();
            crate::db::repo::set_agent_session_id(&conn, &s.id, &conv_id, SessionKind::Antigravity).unwrap();
            s
        };

        // Warm the idle v2 index the same way opening the pane before sending does.
        loop {
            let idle = crate::web::dispatch::dispatch(
                &app,
                "chat_snapshot",
                &json!({ "sessionId": session.id, "preferBounded": true }),
                crate::pty::manager::DESKTOP_SOURCE,
                crate::web::dispatch::CallOrigin::Local,
            )
            .unwrap();
            assert_eq!(idle["protocolVersion"], 2);
            if idle["indexing"] != true {
                assert!(!idle["rows"].as_array().unwrap().is_empty());
                break;
            }
            std::thread::sleep(Duration::from_millis(25));
        }

        // Capture the launch cut and run `acp::prefill`, which must switch the process to paged v2.
        let mut proc = inert_process(SessionKind::Antigravity);
        Arc::get_mut(&mut proc).unwrap().history_cut =
            crate::agent::history_store::api::ProcessCut::capture(SessionKind::Antigravity, &conv_id);
        *proc.agent_session_id.lock().unwrap() = Some(conv_id.clone());
        acp::prefill(&app, &proc, &conv_id);
        assert!(
            proc.history_paged.load(Ordering::Relaxed),
            "oversized Antigravity transcript must enable paged history instead of silently dropping history"
        );
        app.chat().sessions.lock().unwrap().insert(session.id.clone(), proc.clone());

        // Startup reset immediately carries the pre-launch history rows without a blank gap.
        let live = app.chat().paged_history(&session.id).expect("paged history active");
        let (head, complete) =
            crate::agent::history_store::live_view::startup_head(&app, &session.id, &live).unwrap();
        assert!(complete);
        let reset = paged_timeline_event(&proc, &head.unwrap(), "reset").unwrap();
        assert_eq!(reset["type"], "reset");
        assert_eq!(reset["protocolVersion"], 2);
        let reset_rows = reset["rows"].as_array().unwrap();
        assert!(
            reset_rows.iter().any(|r| r["text"] == "Historical answer 33"),
            "initial startup reset must include pre-launch history"
        );

        // Sending a new prompt appends after the paged history rather than hiding earlier turns.
        proc.timeline.lock().unwrap().upsert(ChatRow::User {
            id: "live-u1".into(),
            text: "Continue pushing forward!".into(),
            images: vec![],
            at: Some(1_700_000_000_000),
        });
        let running_snap = crate::web::dispatch::dispatch(
            &app,
            "chat_snapshot",
            &json!({ "sessionId": session.id, "preferBounded": true, "protocolVersion": 2 }),
            crate::pty::manager::DESKTOP_SOURCE,
            crate::web::dispatch::CallOrigin::Local,
        )
        .unwrap();
        assert_eq!(running_snap["protocolVersion"], 2);
        let snap_rows = running_snap["rows"].as_array().unwrap();
        assert_eq!(snap_rows.last().unwrap()["id"], "live-u1");
        assert!(
            snap_rows.iter().any(|r| r["text"] == "Historical answer 33"),
            "running snapshot must keep pre-launch history above the new prompt"
        );
        assert_eq!(running_snap["hasMore"], true);

        // Paging backwards from the oldest visible row loads earlier pre-launch turns.
        let oldest_visible = snap_rows[0]["id"].as_str().unwrap().to_string();
        let older_page = crate::web::dispatch::dispatch(
            &app,
            "chat_snapshot",
            &json!({
                "sessionId": session.id,
                "preferBounded": true,
                "protocolVersion": 2,
                "window": { "before": oldest_visible, "epoch": proc.started_at },
            }),
            crate::pty::manager::DESKTOP_SOURCE,
            crate::web::dispatch::CallOrigin::Local,
        )
        .unwrap();
        assert_eq!(older_page["protocolVersion"], 2);
        assert_eq!(older_page["pageKind"], "history");
        assert!(
            older_page["rows"].as_array().unwrap().iter().any(|r| r["text"] == "Historical prompt 0"),
            "older pre-launch history must remain pageable while the process is running"
        );
    }

    /// A client away for a long time owes more than one response carries, by row count or by bytes.
    /// Either way it gets a bounded recent window, and the rows before it stay reachable by paging.
    #[test]
    fn a_backlog_too_large_for_one_response_falls_back_to_the_recent_window() {
        let limit = crate::agent::history_store::limits::PAGE_BYTES;
        let proc = inert_process(SessionKind::Claude);
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("away".into(), proc.clone());
        let user = |i: usize, size: usize| ChatRow::User { id: format!("r{i}"), text: "x".repeat(size), images: vec![], at: None };
        proc.timeline.lock().unwrap().upsert(user(0, 1));
        let known = manager.snapshot_window("away", Some(&ChatWindow::default()));
        let missed = |since: u64| ChatWindow { since: Some(since), from: Some("r0".into()), epoch: known.started_at, ..Default::default() };

        for i in 1..=100 { proc.timeline.lock().unwrap().upsert(user(i, 1)); }
        let by_count = manager.snapshot_window("away", Some(&missed(known.rows_revision)));
        assert_eq!(by_count.page_kind, "recent");
        assert_eq!(by_count.rows.len(), SNAPSHOT_PAGE_ROWS);
        assert_eq!(by_count.rows[0].id(), "r41");
        assert!(by_count.has_more);

        for i in 101..=140 { proc.timeline.lock().unwrap().upsert(user(i, 20_000)); }
        let by_bytes = manager.snapshot_window("away", Some(&missed(by_count.rows_revision)));
        assert_eq!(by_bytes.page_kind, "recent");
        assert_eq!(by_bytes.rows.last().unwrap().id(), "r140");
        assert!(by_bytes.rows.len() < 40 && by_bytes.has_more);
        assert!(serde_json::to_vec(&by_bytes).unwrap().len() <= limit);

        let first = by_bytes.positions[by_bytes.rows[0].id()];
        let older = manager.snapshot_window("away", Some(&ChatWindow { before: Some(by_bytes.rows[0].id().into()), epoch: known.started_at, ..Default::default() }));
        assert_eq!(older.page_kind, "history");
        assert_eq!(older.positions[older.rows.last().unwrap().id()], first - 1);
        assert!(serde_json::to_vec(&older).unwrap().len() <= limit);
    }

    #[test]
    fn large_tool_details_are_deferred_and_epoch_checked() {
        let proc = inert_process(SessionKind::Claude);
        let manager = ChatManager::new();
        let row = ChatRow::Tool { id: "tool".into(), name: "Bash".into(), input: json!({"command":"pwd"}), output: Some("x".repeat(100_000)), is_error: false, status: "completed", children: vec![], subagent: None };
        proc.timeline.lock().unwrap().upsert(row);
        manager.sessions.lock().unwrap().insert("detail".into(), proc.clone());
        let wire = serde_json::to_value(manager.snapshot_window("detail", Some(&ChatWindow::default()))).unwrap();
        assert_eq!(wire["rows"][0]["detailAvailable"], true);
        assert!(wire.to_string().len() < 5000);
        assert_eq!(manager.row_detail("detail", "tool", Some(proc.started_at)).unwrap()["output"].as_str().unwrap().len(), 100_000);
        assert!(manager.row_detail("detail", "tool", Some(proc.started_at + 1)).is_err());
    }

    /// A deferred Write keeps its path, so the collapsed card and the artifact card can still name the file.
    #[test]
    fn deferred_tool_input_keeps_short_fields() {
        let row = ChatRow::Tool { id: "w".into(), name: "Write".into(), input: json!({"content":"x".repeat(10_000),"file_path":"/p/page.html"}), output: None, is_error: false, status: "completed", children: vec![], subagent: None };
        let wire = snapshot_row(&row);
        assert_eq!(wire["detailAvailable"], true);
        assert_eq!(wire["input"], json!({"file_path":"/p/page.html"}));
    }

    /// Compaction draws one row that changes, not two rows that repeat each other.
    #[test]
    fn compaction_marks_the_conversation_once() {
        let rows = timeline_of(&[
            r#"{"type":"system","subtype":"status","status":"compacting","session_id":"s"}"#,
            r#"{"type":"system","subtype":"compact_boundary","session_id":"s","compact_metadata":{"trigger":"manual","pre_tokens":31039}}"#,
        ]);
        assert_eq!(rows.len(), 1);
        match &rows[0] {
            ChatRow::Compaction { status, trigger, pre_tokens, .. } => {
                assert_eq!(*status, "completed");
                assert_eq!(trigger.as_deref(), Some("manual"));
                assert_eq!(*pre_tokens, Some(31039));
            }
            other => panic!("expected a compaction row, got {other:?}"),
        }
    }

    /// Compacting twice leaves two marks: the second must not overwrite the first.
    #[test]
    fn a_second_compaction_gets_its_own_mark() {
        let rows = timeline_of(&[
            r#"{"type":"system","subtype":"status","status":"compacting","session_id":"s"}"#,
            r#"{"type":"system","subtype":"compact_boundary","session_id":"s"}"#,
            r#"{"type":"system","subtype":"status","status":"compacting","session_id":"s"}"#,
        ]);
        assert_eq!(rows.len(), 2);
        assert!(matches!(&rows[0], ChatRow::Compaction { status, .. } if *status == "completed"));
        assert!(matches!(&rows[1], ChatRow::Compaction { status, .. } if *status == "loading"));
    }

    /// A manager holding one session whose "agent" is `cat`: it accepts everything written to it and
    /// says nothing back, which is all these tests need — they drive the reader side by hand.
    fn manager_with_session(session_id: &str) -> ChatManager {
        let (proc, stdout) = cat_process();
        // Keep the echo pipe open; otherwise cat can exit before a second submission.
        std::thread::spawn(move || { for line in BufReader::new(stdout).lines() { if line.is_err() { break; } } });
        let manager = ChatManager::new();
        manager
            .sessions
            .lock()
            .unwrap()
            .insert(session_id.to_string(), proc);
        manager
    }

    #[test]
    fn codex_rewind_exposes_only_native_conversation_restore() {
        let app = ctx("codex-native-rewind");
        let manager = ChatManager::new();
        let proc = inert_process(SessionKind::Codex);
        proc.ready.store(true, Ordering::Relaxed);
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        assert_eq!(manager.snapshot("s").rewind_scopes, vec!["conversation"]);
        assert_eq!(rewind_scopes(SessionKind::Claude), vec!["conversation", "files", "both"]);
        assert_eq!(rewind_scopes(SessionKind::Opencode), vec!["both"]);
        assert_eq!(rewind_scopes(SessionKind::Deepseek), vec!["both"],
            "DeepSeek uses OpenCode's rewind: conversation and files together");
        assert!(manager.rewind_preview("s", "missing").unwrap_err().contains("native file restore"));
        for scope in ["files", "both"] {
            assert!(manager.rewind(&app, "s", "missing", scope).unwrap_err().contains("native file restore"));
        }
        assert!(proc.timeline.lock().unwrap().rows.is_empty());
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_turn_without_explicit_directory_needs_no_client_backup() {
        let app = ctx("codex-no-client-backup");
        let (mut proc, stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Codex;
        *proc.agent_session_id.lock().unwrap() = Some("original".into());
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        manager.send(&app, "s", "Continue", vec![], "queue").unwrap();
        let line = BufReader::new(stdout).lines().next().unwrap().unwrap();
        let request: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(request["method"], "turn/start");
        handle_codex_notification(&app, "s", &proc, "turn/started",
            json!({"threadId":"original","turn":{"id":"turn-native"}}));
        handle_codex_notification(&app, "s", &proc, "turn/completed",
            json!({"threadId":"original","turn":{"id":"turn-native","status":"completed"}}));
        assert_eq!(said(&manager, "s"), vec!["Continue"]);
        assert!(!proc.timeline.lock().unwrap().rows.iter().any(|row| matches!(row, ChatRow::Notice { .. })));
        assert!(!proc.turn.lock().unwrap().running);
        let conn = app.db().conn.lock().unwrap();
        let tables: i64 = conn.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE name IN ('chat_checkpoints','chat_checkpoint_objects','chat_restore_journal')",
            [], |row| row.get(0),
        ).unwrap();
        assert_eq!(tables, 0);
        drop(conn);
        manager.stop(&app, "s").unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_model_discovery_uses_the_live_peer_without_changing_its_turn() {
        let app = ctx("codex-live-models");
        let (mut proc, stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Codex;
        *proc.model.lock().unwrap() = Some("current-model".into());
        proc.turn.lock().unwrap().running = true;
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        let responder = proc.clone();
        let worker = std::thread::spawn(move || {
            for (index, line) in BufReader::new(stdout).lines().take(2).enumerate() {
                let request: Value = serde_json::from_str(&line.unwrap()).unwrap();
                assert_eq!(request["method"], "model/list");
                let response = if index == 0 {
                    json!({"id":request["id"],"result":{"data":[{"id":"account-model","displayName":"Account model","supportedReasoningEfforts":[]}]}})
                } else {
                    json!({"id":request["id"],"error":{"code":-1,"message":"Models temporarily unavailable"}})
                };
                handle_codex_line(&app, "s", &responder, &response.to_string());
            }
        });
        let listed = manager.live_codex_models("s").unwrap().unwrap();
        assert_eq!(listed[0].id, "account-model");
        assert_eq!(manager.live_codex_models("s").unwrap().unwrap_err(), "Models temporarily unavailable");
        assert_eq!(proc.model.lock().unwrap().as_deref(), Some("current-model"));
        assert!(proc.turn.lock().unwrap().running);
        assert!(proc.pending.lock().unwrap().is_empty());
        assert!(proc.waiters.lock().unwrap().is_empty());
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
        worker.join().unwrap();
    }

    #[test]
    fn codex_model_discovery_distinguishes_startup_from_an_absent_peer() {
        let manager = ChatManager::new();
        assert!(manager.live_codex_models("s").is_none());
        let proc = inert_process(SessionKind::Codex);
        proc.codex_initialized.store(false, Ordering::Relaxed);
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        assert!(manager.live_codex_models("s").unwrap().unwrap_err().contains("still starting"));
        proc.alive.store(false, Ordering::Relaxed);
        assert!(manager.live_codex_models("s").is_none());
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_mcp_management_uses_native_requests_and_paginates() {
        let app = ctx("codex-mcp-management");
        let (mut proc, stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Codex;
        *proc.agent_session_id.lock().unwrap() = Some("thread-test".into());
        let responder = proc.clone();
        let worker = std::thread::spawn(move || {
            let mut enabled = true;
            let mut methods = Vec::new();
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                let request: Value = serde_json::from_str(&line).unwrap();
                let method = request["method"].as_str().unwrap();
                methods.push(method.to_string());
                let result = match method {
                    "config/read" => json!({"config":{"mcp_servers":{"local":{"enabled":enabled}}}}),
                    "mcpServerStatus/list" => {
                        assert_eq!(request["params"]["threadId"], "thread-test");
                        if request["params"]["cursor"].is_null() {
                            json!({"data":[{"name":"local","runtimeStatus":if enabled {"connected"} else {"disabled"},"tools":{"read":{}}}],"nextCursor":"page2"})
                        } else {
                            json!({"data":[{"name":"plugin","pluginId":"p","runtimeStatus":"connected","tools":{}}],"nextCursor":null})
                        }
                    },
                    "config/value/write" => {
                        assert_eq!(request["params"]["keyPath"], "mcp_servers.local.enabled");
                        assert_eq!(request["params"]["mergeStrategy"], "replace");
                        enabled = request["params"]["value"].as_bool().unwrap();
                        json!({})
                    },
                    "config/mcpServer/reload" => json!({}),
                    other => panic!("Unexpected method: {other}"),
                };
                handle_codex_line(&app, "s", &responder, &json!({"id":request["id"],"result":result}).to_string());
            }
            methods
        });
        let listed = codex::mcp_status(&proc).unwrap();
        assert_eq!(listed["mcpServers"].as_array().unwrap().len(), 2);
        let disabled = codex::mcp_toggle(&proc, "local", false).unwrap();
        assert_eq!(disabled["mcpServers"][0]["status"], "disabled");
        assert!(codex::mcp_toggle(&proc, "plugin", false).is_err());
        codex::mcp_reconnect(&proc, "local").unwrap();
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
        let methods = worker.join().unwrap();
        assert_eq!(methods.iter().filter(|m| *m == "config/value/write").count(), 1);
        assert_eq!(methods.iter().filter(|m| *m == "config/mcpServer/reload").count(), 2);
    }

    /// A session whose "agent" is `cat`, with its stdout handed back so a test can run the real reader.
    pub(super) fn cat_process() -> (Arc<ChatProcess>, std::process::ChildStdout) {
        let mut child = Command::new("cat")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .unwrap();
        let stdin = child.stdin.take().unwrap();
        let stdout = child.stdout.take().unwrap();
        let proc = Arc::new(ChatProcess {
            callbacks: RwLock::new(()),
            expected_native: Mutex::new(None),
            identity_checked: AtomicBool::new(false),
            owner: Mutex::new(None),
            kind: SessionKind::Claude,
            bin: "true".into(),
            version: None,
            auth_settings_args: Vec::new(),
            auth_restart: AtomicBool::new(false),
            action: Mutex::new(()),
            cwd: None,
            stdin: Mutex::new(Some(stdin)),
            child: Mutex::new(child),
            timeline: Mutex::new(Timeline::default()),
            permissions: Mutex::new(HashMap::new()),
            history_cut:None,
            history_paged:AtomicBool::new(false),
            codex_client_ids:false,
            codex_pending_user_ids:Mutex::new(HashMap::new()),
            commands: Mutex::new(Vec::new()),
            config_keys: Mutex::new(Vec::new()),
            subagent_ids: Mutex::new(HashMap::new()),
            codex_subagent_ids: Mutex::new(HashMap::new()),
            codex_pending_child_events: Mutex::new(HashMap::new()),
            opencode: Mutex::new(opencode::OpencodeState::default()),
            pi: Mutex::new(pi::PiState::default()),
            zcode: Mutex::new(zcode::ZcodeState::default()),
            acp: Mutex::new(acp::AcpState::default()),
            service_tier: Mutex::new(None),
            personality: Mutex::new(None),
            codex_turn_error: Mutex::new(None),
            codex_read_state: Mutex::new(codex_read_state::ReadState::default()),
            extras: Mutex::new(ClaudeExtras::default()),
            claude_models: Mutex::new(Vec::new()),
            agent_session_id: Mutex::new(None),
            settings_change: Mutex::new(()),
            model: Mutex::new(None),
            effort: Mutex::new(None),
            mode: Mutex::new("default".to_string()),
            permission_confirmed: AtomicBool::new(false),
            bypass_capable: false,
            codex_permission_state: Mutex::new(CodexPermissionState::default()),
            collaboration_mode: Mutex::new(None),
            collaboration_modes: Mutex::new(Vec::new()),
            current_turn: Mutex::new(None),
            ready: AtomicBool::new(true),
            codex_initialized: AtomicBool::new(true),
            buffers: Mutex::new(HashMap::new()),
            current_message: Mutex::new(None),
            frame_blocks: Mutex::new(HashMap::new()),
            pending: Mutex::new(HashMap::new()),
            waiters: Mutex::new(HashMap::new()),
            user_targets: Mutex::new(HashMap::new()),
            claude_user_ids:Mutex::new(HashMap::new()),
            pending_user_rows: Mutex::new(Vec::new()),
            turn: Mutex::new(TurnQueue::default()),
            stderr: Mutex::new(String::new()),
            alive: AtomicBool::new(true),
            shell_running: AtomicBool::new(false),
            release_when_idle: Arc::new(AtomicBool::new(false)),
            released: AtomicBool::new(false),
            next_request: AtomicU64::new(1),
            pid: 0,
            started_at: 0,
            compactions: AtomicU64::new(0),
            reaper_spawned: AtomicBool::new(false),
            #[cfg(test)]
            simulate_unreapable: AtomicBool::new(false),
            #[cfg(test)]
            reap_timeout_override: Mutex::new(None),
        });
        (proc, stdout)
    }

    // ── Shell mode ──

    /// A conversation whose agent is `cat`, registered on the host's own manager so the runner's
    /// callbacks reach the same timeline the test reads. The session runs `/bin/sh`, whose login profile
    /// is quiet on every Unix.
    #[cfg(unix)]
    fn shell_fixture(tag: &str) -> (AppCtx, Arc<ChatProcess>, Arc<Mutex<Vec<String>>>) {
        let app = ctx(tag);
        if let AppCtx::Headless(host) = &app {
            host.set_hooks(crate::agent::server::HookServer { port: 0, token: "fixture".into() });
        }
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute(
                "INSERT INTO sessions(id,project_id,name,kind,shell,permission_mode,created_at) VALUES ('s','p','Claude 1','claude','/bin/sh','default',0)",
                [],
            ).unwrap();
        }
        let (proc, stdout) = cat_process();
        let wire = Arc::new(Mutex::new(Vec::new()));
        let captured = wire.clone();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                captured.lock().unwrap().push(line);
            }
        });
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());
        (app, proc, wire)
    }

    #[cfg(unix)]
    fn wait_for_shell_row(app: &AppCtx, status: &str) -> ChatRow {
        let deadline = std::time::Instant::now() + Duration::from_secs(20);
        loop {
            let found = app.chat().snapshot("s").rows.into_iter().find(|row| {
                matches!(row, ChatRow::Shell { status: current, .. } if *current == status)
            });
            if let Some(row) = found {
                return row;
            }
            assert!(std::time::Instant::now() < deadline, "no shell row reached status {status}");
            std::thread::sleep(Duration::from_millis(50));
        }
    }

    /// A `!` command shows as its own row, and the agent is told exactly once, as a user message that
    /// the timeline never shows as a bubble. The session keeps its name: tags are no title.
    #[cfg(unix)]
    #[test]
    fn a_shell_command_reports_once_to_the_agent_and_never_as_a_bubble() {
        let (app, proc, wire) = shell_fixture("shell-run");
        app.chat().run_shell(&app, "s", "echo hello; exit 3", "sh-1").unwrap();
        assert!(matches!(wait_for_shell_row(&app, "running"), ChatRow::Shell { id, command, .. } if id == "sh-1" && command == "echo hello; exit 3"));
        // A second command while the first runs is refused with the stable code.
        assert_eq!(app.chat().run_shell(&app, "s", "true", "sh-2").unwrap_err(), "chat_shell_running");
        let row = wait_for_shell_row(&app, "completed");
        match &row {
            ChatRow::Shell { id, stdout, exit_code, .. } => {
                assert_eq!(id, "sh-1");
                assert!(stdout.ends_with("hello\n"), "{stdout:?}");
                assert_eq!(*exit_code, Some(3));
            }
            other => panic!("expected a shell row, got {other:?}"),
        }
        // The context message went out through the ordinary send path, exactly once.
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while wire.lock().unwrap().is_empty() && std::time::Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        std::thread::sleep(Duration::from_millis(200));
        let lines = wire.lock().unwrap().clone();
        assert_eq!(lines.len(), 1, "{lines:?}");
        let frame: Value = serde_json::from_str(&lines[0]).unwrap();
        assert_eq!(frame["type"], "user");
        let text = frame["message"]["content"][0]["text"].as_str().unwrap();
        let context = super::super::shell::parse_context(text).expect("the wire text is the tagged context");
        assert_eq!(context.command, "echo hello; exit 3");
        assert_eq!(context.exit_code, Some(3));
        assert_eq!(context.stderr, "", "execution facts must not be inserted into stderr");
        // The timeline holds the command row under the same id and no user bubble at all.
        let rows = app.chat().snapshot("s").rows;
        assert_eq!(rows.iter().filter(|row| matches!(row, ChatRow::Shell { .. })).count(), 1);
        assert!(said(app.chat(), "s").is_empty(), "the tagged message must not become a bubble");
        assert!(app.chat().shell_runs.lock().unwrap().is_empty());
        let name = crate::db::repo::get_session_name(&app.db().conn.lock().unwrap(), "s").unwrap().unwrap();
        assert_eq!(name, "Claude 1");
        // The second command runs now that the first is done.
        app.chat().run_shell(&app, "s", "true", "sh-2").unwrap();
        wait_for_shell_row(&app, "completed");
        app.chat().stop(&app, "s").unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn shell_completion_keeps_its_slot_until_delivery_and_cannot_clear_a_new_run() {
        let (app, proc, wire) = shell_fixture("shell-finish-slot");
        app.chat().run_shell(&app, "s", "sleep 0.05; printf first", "sh-first").unwrap();
        let old = app.chat().shell_runs.lock().unwrap().get("s").cloned().unwrap();
        let action = proc.action.lock().unwrap();
        wait_for_shell_row(&app, "completed");
        assert!(app.chat().shell_runs.lock().unwrap().get("s").is_some_and(|run| Arc::ptr_eq(run, &old)),
            "a result waiting for provider delivery still owns its slot");
        drop(action);
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while app.chat().shell_runs.lock().unwrap().contains_key("s") || wire.lock().unwrap().is_empty() {
            assert!(std::time::Instant::now() < deadline, "shell delivery never released its slot");
            std::thread::sleep(Duration::from_millis(10));
        }
        assert!(!wire.lock().unwrap().is_empty());
        app.chat().run_shell(&app, "s", "sleep 30", "sh-next").unwrap();
        app.chat().finish_shell_run(&app, "s", &proc, &old, super::super::shell::ShellContext::default());
        assert!(proc.shell_running.load(Ordering::Relaxed), "the stale callback must preserve the new command's marker");
        assert_eq!(app.chat().shell_runs.lock().unwrap().get("s").unwrap().id, "sh-next");
        app.chat().stop(&app, "s").unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    /// Cancel ends the command as cancelled, and the agent hears that instead of an exit code.
    #[cfg(unix)]
    #[test]
    fn a_cancelled_shell_command_tells_the_agent_it_was_cancelled() {
        let (app, proc, wire) = shell_fixture("shell-cancel");
        app.chat().run_shell(&app, "s", "sleep 30", "sh-1").unwrap();
        wait_for_shell_row(&app, "running");
        assert_eq!(app.chat().cancel_shell("s", "sh-other").unwrap_err(), "chat_shell_not_found");
        app.chat().cancel_shell("s", "sh-1").unwrap();
        let row = wait_for_shell_row(&app, "cancelled");
        assert!(matches!(row, ChatRow::Shell { exit_code: None, .. }));
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while wire.lock().unwrap().is_empty() && std::time::Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(20));
        }
        let lines = wire.lock().unwrap().clone();
        assert_eq!(lines.len(), 1, "{lines:?}");
        let frame: Value = serde_json::from_str(&lines[0]).unwrap();
        let context = super::super::shell::parse_context(frame["message"]["content"][0]["text"].as_str().unwrap()).unwrap();
        assert!(context.cancelled);
        assert_eq!(context.exit_code, None);
        assert_eq!(context.stderr, "");
        assert_eq!(app.chat().cancel_shell("s", "sh-1").unwrap_err(), "chat_shell_not_found");
        app.chat().stop(&app, "s").unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    /// Stopping the conversation takes a running command with it and reports nothing to anyone.
    #[cfg(unix)]
    #[test]
    fn stopping_the_conversation_abandons_a_running_shell_command() {
        let (app, proc, wire) = shell_fixture("shell-stop");
        app.chat().run_shell(&app, "s", "sleep 30", "sh-1").unwrap();
        wait_for_shell_row(&app, "running");
        let run = app.chat().shell_runs.lock().unwrap().get("s").cloned().unwrap();
        let pgid = run.pid() as i32;
        app.chat().stop(&app, "s").unwrap();
        assert!(app.chat().shell_runs.lock().unwrap().is_empty());
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while unsafe { libc::kill(-pgid, 0) } == 0 && std::time::Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(50));
        }
        assert_ne!(unsafe { libc::kill(-pgid, 0) }, 0, "the command's process group survived stop");
        std::thread::sleep(Duration::from_millis(200));
        assert!(wire.lock().unwrap().is_empty(), "an abandoned command must not report to the agent");
        proc.child.lock().unwrap().wait().unwrap();
    }

    /// The one place that decides between a bubble and a command row.
    #[test]
    fn user_row_draws_tagged_context_as_a_command_row_and_prose_as_a_bubble() {
        let text = "<bash-input>ls</bash-input>\n<bash-stdout>a\n</bash-stdout><bash-stderr></bash-stderr>";
        match user_row("m-1".into(), text, Vec::new(), Some(7)) {
            ChatRow::Shell { id, command, stdout, status, exit_code, at, .. } => {
                assert_eq!((id.as_str(), command.as_str(), stdout.as_str()), ("m-1", "ls", "a\n"));
                assert_eq!((status, exit_code, at), ("completed", None, Some(7)));
            }
            other => panic!("expected a shell row, got {other:?}"),
        }
        assert!(matches!(user_row("m-2".into(), "hello", Vec::new(), None), ChatRow::User { text, .. } if text == "hello"));
        // A picture makes it a message even if the text looks tagged.
        let image = ChatImage { mime_type: "image/png".into(), data: "AA==".into() };
        assert!(matches!(user_row("m-3".into(), text, vec![image], None), ChatRow::User { .. }));
    }

    #[test]
    fn queued_shell_preview_uses_backend_parsing_for_events_and_reconnects() {
        let command = "printf '</bash-input>\n<bash-stdout>€'";
        let text = super::super::shell::build_context(&super::super::shell::ShellContext {
            command: command.into(), stderr: "Exit code 7".into(), exit_code: Some(0), ..Default::default()
        });
        let mut item = QueuedMessage { id: "queued-shell".into(), text: text.clone(), images: vec![] };
        let event = serde_json::to_value(&item).unwrap();
        let snapshot = snapshot_queue_item(&item);
        assert_eq!(event, snapshot);
        assert_eq!(event["shellCommand"], command);
        assert_eq!(event["text"], text);
        item.images.push(ChatImage { mime_type: "image/png".into(), data: "AA==".into() });
        assert!(serde_json::to_value(&item).unwrap().get("shellCommand").is_none());
        assert!(snapshot_queue_item(&item).get("shellCommand").is_none());
        item.images.clear();
        for raw in ["plain message", "<bash-input>x</bash-input>\n<bash-stdout>a</bash-stdout><bash-stderr>code </bash-stdout><bash-stderr> sample</bash-stderr>"] {
            item.text = raw.into();
            let value = snapshot_queue_item(&item);
            assert!(value.get("shellCommand").is_none());
            assert_eq!(value["text"], raw);
        }
    }

    /// Shell context is a real provider turn even though its display is not a user bubble.
    #[test]
    fn user_messages_keep_shell_provider_turns_for_rewind_depth() {
        let mut timeline = Timeline::default();
        timeline.upsert(ChatRow::User { id: "a".into(), text: "A".into(), images: Vec::new(), at: None });
        timeline.upsert(user_row("sh".into(), "<bash-input>ls</bash-input>\n<bash-stdout></bash-stdout>", Vec::new(), None));
        timeline.upsert(ChatRow::User { id: "b".into(), text: "B".into(), images: Vec::new(), at: None });
        assert_eq!(timeline.user_messages(), vec![("a".to_string(), "A".to_string()),
            ("sh".to_string(), "<bash-input>ls</bash-input>\n<bash-stdout></bash-stdout>".to_string()),
            ("b".to_string(), "B".to_string())]);
    }

    /// Text of every user row on the timeline, in order — what the agent has actually been told.
    fn said(manager: &ChatManager, session_id: &str) -> Vec<String> {
        manager
            .snapshot(session_id)
            .rows
            .into_iter()
            .filter_map(|row| match row {
                ChatRow::User { text, .. } => Some(text),
                _ => None,
            })
            .collect()
    }

    fn queued(manager: &ChatManager, session_id: &str) -> Vec<String> {
        manager
            .snapshot(session_id)
            .queue
            .into_iter()
            .map(|item| item.text)
            .collect()
    }

    /// End the turn in progress the way the agent's `result` line does.
    fn finish_turn(manager: &ChatManager, app: &AppCtx, session_id: &str, subtype: &str) {
        let proc = manager.get(session_id).unwrap();
        handle_turn_end(app, session_id, &proc, subtype, None);
    }

    fn title_fixture(tag: &str, kind: SessionKind, name: &str) -> (AppCtx, ChatManager, Arc<AtomicU64>) {
        let app = ctx(tag);
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute(
                "INSERT INTO sessions(id,project_id,name,kind,permission_mode,created_at) VALUES ('s','p',?1,?2,'default',0)",
                rusqlite::params![name, if kind == SessionKind::Codex { "codex" } else { "claude" }],
            ).unwrap();
        }
        let (mut proc, stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = kind;
        *proc.agent_session_id.lock().unwrap() = Some("thread-test".into());
        std::thread::spawn(move || { for line in BufReader::new(stdout).lines() { if line.is_err() { break; } } });
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("s".into(), proc);
        let events = Arc::new(AtomicU64::new(0));
        let captured = events.clone();
        app.listen(crate::host::TREE_CHANGED, move |_| { captured.fetch_add(1, Ordering::Relaxed); });
        (app, manager, events)
    }

    fn stored_title(app: &AppCtx) -> String {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::get_session_name(&conn, "s").unwrap().unwrap()
    }

    include!("split_workflow_tests.rs");
    include!("review_workflow_tests.rs");

    fn plan_execute_fixture() -> (AppCtx, Vec<Arc<ChatProcess>>, String) {
        let tag=format!("workflow-{}",uuid::Uuid::new_v4());
        let app=ctx(&tag);
        {
            let conn=app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)",[]).unwrap();
            for (id,parent,kind,engine) in [("owner",None,"terminal","tui"),("planner",Some("owner"),"claude","chat"),("executor",Some("planner"),"claude","chat")] {
                conn.execute("INSERT INTO sessions(id,project_id,name,kind,engine,parent_session_id,permission_mode,created_at) VALUES (?1,'p',?1,?2,?3,?4,'default',0)",rusqlite::params![id,kind,engine,parent]).unwrap();
            }
            conn.execute("INSERT INTO plan_execute_runs(id,owner_id,planner_id,executor_id,config,task,state) VALUES ('run','owner','planner','executor',?1,'Task','planning')",[r#"{"plan":{"agent":"claude","model":"planner","effort":"high"},"exec":{"agent":"claude","model":"executor","effort":"medium"}}"#]).unwrap();
        }
        let mut peers=Vec::new();
        for id in ["planner","executor"] {
            let (proc,stdout)=cat_process();
            proc.ready.store(true,Ordering::Relaxed);
            std::thread::spawn(move||{let mut reader=std::io::BufReader::new(stdout);let mut line=String::new();while reader.read_line(&mut line).unwrap_or(0)>0{line.clear();}});
            app.chat().sessions.lock().unwrap().insert(id.into(),proc.clone());peers.push(proc);
        }
        (app,peers,tag)
    }

    fn flow_request(sender:&str,action:&str,round:u32,text:&str)->crate::agent::plan_execute::Request {
        crate::agent::plan_execute::Request{session_id:sender.into(),run_id:"run".into(),action:action.into(),round,text:text.into(),message_id:format!("msg-{}",uuid::Uuid::new_v4())}
    }

    fn tell_report(app: &AppCtx, req: &crate::agent::plan_execute::Request) -> Result<serde_json::Value, String> {
        crate::agent::tell::send(app, &crate::agent::tell::Request {
            session_id:req.session_id.clone(), target:None, report:true, steer:false, round:Some(req.round),
            message_id:req.message_id.clone(), text:req.text.clone(),
        })
    }

    #[test]
    fn plan_execute_rounds_queue_reports_reuse_sessions_and_retain_identity() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::plan_execute as flow;
        let (app,peers,tag)=plan_execute_fixture();
        let request=flow_request;
        let first=request("planner","dispatch",1,"Implement the task\n");
        assert_eq!(flow::action(&app,&first).unwrap()["delivery"],"sent");
        let raw=serde_json::to_value(app.chat().snapshot("executor")).unwrap();
        let mut shown=raw.clone();crate::agent::tell::decorate(&app,"executor",&mut shown);
        assert_eq!(shown["rows"][0]["origin"]["sessionId"],"planner");
        assert_eq!(shown["rows"][0]["origin"]["role"],"plan");
        assert!(!shown["rows"][0]["text"].as_str().unwrap().starts_with("[VelaTerm"));
        // Provider recordings trim text and may contain consecutive user messages after interrupted turns.
        for kind in [SessionKind::Claude,SessionKind::Codex] {
            let frame=|text:&str|if kind==SessionKind::Claude {
                json!({"type":"user","message":{"role":"user","content":text}})
            } else {json!({"type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":text}]}})};
            let path=app.data_dir().unwrap().join("native-workflow.jsonl");
            std::fs::write(&path,format!("{}\n{}\n",frame(raw["rows"][0]["text"].as_str().unwrap()),frame("A separate user message"))).unwrap();
            let parsed=crate::agent::transcript::read_at(kind,&path).unwrap();
            assert_eq!(parsed.len(),2);
            let mut history=serde_json::to_value(parsed).unwrap();crate::agent::tell::decorate(&app,"executor",&mut history);
            assert_eq!(history[0]["origin"]["sessionId"],"planner");
            assert!(history[1].get("origin").is_none());
        }
        let mut forged=raw.clone();forged["rows"][0]["text"]=json!(format!("{} changed",forged["rows"][0]["text"].as_str().unwrap()));
        crate::agent::tell::decorate(&app,"executor",&mut forged);assert!(forged["rows"][0].get("origin").is_none());
        let mut wrong_target=raw.clone();crate::agent::tell::decorate(&app,"planner",&mut wrong_target);assert!(wrong_target["rows"][0].get("origin").is_none());
        peers[0].turn.lock().unwrap().running=true;
        let report=request("executor","report",1,"Ready for review");
        assert_eq!(tell_report(&app,&report).unwrap()["delivery"],"queued");
        tell_report(&app,&report).unwrap();
        assert_eq!(app.chat().snapshot("planner").queue.len(),1);
        finish_turn(app.chat(),&app,"planner","success");
        assert!(app.chat().snapshot("planner").queue.is_empty());
        assert!(flow::action(&app,&request("executor","accept",1,"Pass")).is_err());
        assert!(flow::action(&app,&request("planner","dispatch",3,"Wrong round")).is_err());
        finish_turn(app.chat(),&app,"executor","success");
        let second=flow::action(&app,&request("planner","dispatch",2,"Fix finding F-1")).unwrap();
        assert_eq!(second["targetSessionId"],"executor");
        let result=tell_report(&app,&request("executor","report",2,"F-1 fixed and verified")).unwrap();
        assert_eq!(result["run"]["state"],"reviewing");
        let done=flow::action(&app,&request("planner","accept",2,"All criteria verified")).unwrap();
        assert_eq!(done["run"]["state"],"completed");
        assert!(flow::action(&app,&request("planner","dispatch",3,"More work")).is_err());
        let ids:Vec<String>=app.db().conn.lock().unwrap().prepare("SELECT id FROM sessions ORDER BY id").unwrap().query_map([],|r|r.get(0)).unwrap().map(Result::unwrap).collect();
        assert_eq!(ids,vec!["executor","owner","planner"]);
        for id in ["planner","executor"] {app.chat().stop(&app,id).unwrap();}
        let dir=app.data_dir().unwrap();drop(app);
        let reopened=ctx(&tag);let mut restored=raw;crate::agent::tell::decorate(&reopened,"executor",&mut restored);
        assert_eq!(restored["rows"][0]["origin"]["sessionId"],"planner");
        drop(reopened);std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn plan_execute_missing_report_blocks_and_stop_preserves_unrelated_input() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::plan_execute as flow;
        let (app,_,_)=plan_execute_fixture();
        flow::action(&app,&flow_request("planner","dispatch",1,"Implement")).unwrap();
        crate::agent::tell::send(&app,&crate::agent::tell::Request {
            session_id:"owner".into(),target:Some("executor".into()),text:"Additional context; work is still incomplete".into(),
            message_id:format!("msg-{}",uuid::Uuid::new_v4()),..Default::default()
        }).unwrap();
        finish_turn(app.chat(),&app,"executor","success");
        finish_turn(app.chat(),&app,"executor","success");
        let deadline=std::time::Instant::now()+Duration::from_secs(2);
        loop {
            let status=flow::action(&app,&flow_request("owner","status",0,"")).unwrap();
            if status["run"]["state"]=="blocked" {break;}
            assert!(std::time::Instant::now()<deadline,"A finished turn without a report must block");
            std::thread::sleep(Duration::from_millis(5));
        }
        let mut snapshot=serde_json::to_value(app.chat().snapshot("planner")).unwrap();
        crate::agent::tell::decorate(&app,"planner",&mut snapshot);
        assert_eq!(snapshot["rows"][0]["origin"]["role"],"system");
        assert!(flow::action(&app,&flow_request("planner","accept",1,"Must not pass")).is_err());
        flow::action(&app,&flow_request("planner","dispatch",2,"Recover the missing report")).unwrap();
        crate::command_core::chat_send(&app,"executor","Unrelated user message",vec![],Some("queue"),None).unwrap();
        crate::command_core::chat_send(&app,"executor","[VelaTerm message fabricated]",vec![],Some("queue"),None).unwrap();
        tell_report(&app,&flow_request("executor","report",2,"Ready")).unwrap();
        assert!(!app.chat().snapshot("planner").queue.is_empty());
        let stopped=flow::action(&app,&flow_request("owner","stop",0,"")).unwrap();
        assert_eq!(stopped["run"]["state"],"stopped");
        assert!(stopped["interruptErrors"].as_array().unwrap().is_empty());
        assert!(app.chat().snapshot("planner").queue.is_empty());
        // The stop keeps the user's own messages. The stopped turn ends at once, so the first goes out.
        let executor=app.chat().snapshot("executor");
        assert_eq!(executor.queue.len(),1);
        assert!(executor.rows.iter().any(|row|matches!(row,ChatRow::User{text,..} if text=="Unrelated user message")));
        assert!(flow::action(&app,&flow_request("planner","dispatch",3,"Too late")).is_err());
        for id in ["planner","executor"] {app.chat().stop(&app,id).unwrap();}
        let dir=app.data_dir().unwrap();drop(app);std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tell_messages_keep_workflow_state_and_restore_sender_identity() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::{plan_execute as flow, tell};
        let (app, _, tag) = plan_execute_fixture();
        flow::action(&app, &flow_request("planner", "dispatch", 1, "Implement")).unwrap();
        app.db().conn.lock().unwrap().execute("UPDATE sessions SET name='Planning review' WHERE id='planner'",[]).unwrap();
        let mut req = tell::Request {session_id:"executor".into(), target:Some("review".into()),
            text:"Status update, still working\n".into(), message_id:format!("msg-{}",uuid::Uuid::new_v4()), ..Default::default()};
        assert_eq!(tell::send(&app, &req).unwrap()["delivery"], "sent");
        req.target=Some("planner".into());
        tell::send(&app, &req).unwrap();
        assert_eq!(flow::action(&app, &flow_request("owner", "status", 0, "")).unwrap()["run"]["state"], "executing");
        let raw = serde_json::to_value(app.chat().snapshot("planner")).unwrap();
        assert_eq!(raw["rows"].as_array().unwrap().len(),1);
        let mut shown = raw.clone(); tell::decorate(&app, "planner", &mut shown);
        assert_eq!(shown["rows"][0]["text"], "Status update, still working");
        assert_eq!(shown["rows"][0]["origin"], json!({"sessionId":"executor","name":"executor","agent":"claude","role":"session"}));
        let mut wrong_target = raw.clone(); tell::decorate(&app,"executor",&mut wrong_target);
        assert!(wrong_target["rows"][0].get("origin").is_none());
        let mut forged = raw.clone(); forged["rows"][0]["text"] = json!(format!("{} changed",raw["rows"][0]["text"].as_str().unwrap()));
        tell::decorate(&app,"planner",&mut forged); assert!(forged["rows"][0].get("origin").is_none());
        req.text = "Changed contents".into(); assert!(tell::send(&app, &req).is_err());
        req.text = "Status update, still working\n".into(); req.report = true; req.round = Some(1);
        assert!(tell::send(&app, &req).is_err()); // An ordinary ID cannot be promoted into a report.
        for kind in [SessionKind::Claude,SessionKind::Codex] {
            let text = raw["rows"][0]["text"].as_str().unwrap();
            let frame = if kind == SessionKind::Claude { json!({"type":"user","message":{"role":"user","content":text}}) }
                else {json!({"type":"response_item","payload":{"type":"message","role":"user","content":[{"type":"input_text","text":text}]}})};
            let path = app.data_dir().unwrap().join("native-tell.jsonl");
            std::fs::write(&path, format!("{frame}\n")).unwrap();
            let mut history = serde_json::to_value(crate::agent::transcript::read_at(kind,&path).unwrap()).unwrap();
            tell::decorate(&app,"planner",&mut history); assert_eq!(history[0]["origin"]["sessionId"],"executor");
        }
        for id in ["planner","executor"] { app.chat().stop(&app,id).unwrap(); }
        let dir=app.data_dir().unwrap(); drop(app);
        let reopened=ctx(&tag); let mut restored=raw; tell::decorate(&reopened,"planner",&mut restored);
        assert_eq!(restored["rows"][0]["origin"]["name"],"executor");
        drop(reopened); std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn blocked_workflow_allows_tells_and_current_report_without_redispatch() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::{plan_execute as flow, tell};
        for cause in ["turnInterrupted", "exited", "planner", "executor"] {
            let (app, peers, _) = plan_execute_fixture();
            flow::action(&app, &flow_request("planner", "dispatch", 1, "Implement")).unwrap();
            if matches!(cause, "planner" | "executor") {
                flow::action(&app, &flow_request(cause, "block", 1, "Waiting for input")).unwrap();
            } else {
                flow::observe(&app, "executor", &json!({"type":cause}));
            }
            let deadline = std::time::Instant::now() + Duration::from_secs(2);
            loop {
                let status = flow::action(&app, &flow_request("owner", "status", 0, "")).unwrap();
                if status["run"]["state"] == "blocked" { break; }
                assert!(std::time::Instant::now() < deadline, "{cause} must record the blocker");
                std::thread::sleep(Duration::from_millis(5));
            }
            // Both peers are idle again; ordinary messages must still start a turn in either direction.
            for peer in &peers { peer.turn.lock().unwrap().running = false; }
            for (sender, target) in [("executor", "planner"), ("planner", "executor")] {
                let update = tell::Request {
                    session_id:sender.into(), target:Some(target.into()), text:"Progress after the interruption".into(),
                    message_id:format!("msg-{}", uuid::Uuid::new_v4()), ..Default::default()
                };
                assert_eq!(tell::send(&app, &update).unwrap()["delivery"], "sent");
                tell::send(&app, &update).unwrap();
                assert!(app.chat().snapshot(target).queue.is_empty());
                let mut shown = serde_json::to_value(app.chat().snapshot(target)).unwrap();
                tell::decorate(&app, target, &mut shown);
                let row = shown["rows"].as_array().unwrap().last().unwrap();
                assert_eq!(row["origin"]["sessionId"], sender);
                assert_eq!(row["origin"]["role"], "session");
                assert_eq!(row["text"], update.text);
            }
            let status = flow::action(&app, &flow_request("owner", "status", 0, "")).unwrap();
            assert_eq!(status["run"]["state"], "blocked");
            assert_eq!(status["run"]["round"], 1);

            // The planner is now busy. The same-round report must queue once and enter review directly.
            let report = flow_request("executor", "report", 1, "Ready for review after recovery");
            let result = tell_report(&app, &report).unwrap();
            assert_eq!(result["delivery"], "queued", "{cause}");
            assert_eq!(result["run"]["state"], "reviewing");
            assert_eq!(result["run"]["round"], 1);
            assert_eq!(result["run"]["executorId"], "executor");
            tell_report(&app, &report).unwrap();
            let mut snapshot = serde_json::to_value(app.chat().snapshot("planner")).unwrap();
            tell::decorate(&app, "planner", &mut snapshot);
            assert_eq!(snapshot["queue"].as_array().unwrap().len(), 1);
            assert_eq!(snapshot["queue"][0]["origin"]["sessionId"], "executor");
            assert_eq!(snapshot["queue"][0]["origin"]["role"], "exec");
            finish_turn(app.chat(), &app, "planner", "success");
            assert!(app.chat().snapshot("planner").queue.is_empty());
            let done = flow::action(&app, &flow_request("planner", "accept", 1, "Verified")).unwrap();
            assert_eq!(done["run"]["state"], "completed");
            assert!(tell_report(&app, &flow_request("executor", "report", 1, "A new report after completion")).is_err());
            let conn = app.db().conn.lock().unwrap();
            assert_eq!(conn.query_row("SELECT count(*) FROM plan_execute_messages WHERE action='dispatch'", [], |r| r.get::<_, u32>(0)).unwrap(), 1);
            assert_eq!(conn.query_row("SELECT count(*) FROM sessions", [], |r| r.get::<_, u32>(0)).unwrap(), 3);
            drop(conn);
            for id in ["planner", "executor"] { app.chat().stop(&app, id).unwrap(); }
            let dir = app.data_dir().unwrap(); drop(app); std::fs::remove_dir_all(dir).unwrap();
        }
    }

    #[test]
    fn tell_report_checks_role_target_round_and_replay() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::{plan_execute as flow, tell};
        let (app, _, _) = plan_execute_fixture();
        flow::action(&app,&flow_request("planner","dispatch",1,"Implement")).unwrap();
        flow::action(&app,&flow_request("planner","block",1,"Waiting for the executor's update")).unwrap();
        let mut req = tell::Request {session_id:"executor".into(), target:None, report:true, steer:false, round:Some(1),
            text:"Ready".into(), message_id:format!("msg-{}",uuid::Uuid::new_v4())};
        req.target=Some("owner".into()); assert!(tell::send(&app,&req).unwrap_err().contains("planning session"));
        req.target=None; req.session_id="planner".into(); assert!(tell::send(&app,&req).is_err());
        req.session_id="executor".into(); req.round=None; assert!(tell::send(&app,&req).is_err());
        req.round=Some(0); assert!(tell::send(&app,&req).is_err());
        req.round=Some(2); assert!(tell::send(&app,&req).is_err());
        req.round=Some(1); req.target=Some("planner".into());
        let report=tell::send(&app,&req).unwrap();
        assert_eq!(report["targetSessionId"],"planner"); assert_eq!(report["run"]["state"],"reviewing");
        req.target=None; tell::send(&app,&req).unwrap(); // Same report, planner inferred on retry.
        assert_eq!(app.chat().snapshot("planner").rows.len(),1);
        assert!(flow::action(&app,&flow_request("executor","report",1,"Old command")).unwrap_err().contains("vtell --report"));
        let mut normal=tell::Request{session_id:"executor".into(),target:Some("planner".into()),text:"Ready".into(),message_id:req.message_id.clone(),..Default::default()};
        assert!(tell::send(&app,&normal).is_err());
        flow::action(&app,&flow_request("planner","dispatch",2,"Correction")).unwrap();
        assert!(tell::send(&app,&req).unwrap_err().contains("earlier workflow round"));
        normal.message_id=format!("msg-{}",uuid::Uuid::new_v4()); normal.text="Still working".into();
        assert_eq!(tell::send(&app,&normal).unwrap()["delivery"],"queued");
        tell::send(&app,&normal).unwrap(); assert_eq!(app.chat().snapshot("planner").queue.len(),1);
        flow::action(&app,&flow_request("owner","stop",0,"")).unwrap();
        // A workflow stop preserves ordinary tells; the stopped turn ends at once, so the tell goes out.
        let planner=app.chat().snapshot("planner");
        assert!(planner.queue.is_empty());
        assert!(planner.rows.iter().any(|row|matches!(row,ChatRow::User{text,..} if text.contains("Still working"))));
        req.round=Some(2); req.message_id=format!("msg-{}",uuid::Uuid::new_v4());
        assert!(tell::send(&app,&req).is_err()); // Blocking permits reports; explicitly stopping does not.
        for id in ["planner","executor"] {app.chat().stop(&app,id).unwrap();}
        let dir=app.data_dir().unwrap();drop(app);std::fs::remove_dir_all(dir).unwrap();
    }

    /// Steering is a delivery option on its own; only a report refuses it. The receipt names which of the
    /// three states the recipient was in, so the sender can say whether the message was actually read.
    #[test]
    fn tell_steers_into_a_running_turn_and_names_a_blocked_recipient() {
        use crate::agent::tell;
        let (app,peers,_)=plan_execute_fixture();
        let mut req=tell::Request{session_id:"planner".into(),target:Some("executor".into()),steer:true,
            text:"A correction".into(),message_id:format!("msg-{}",uuid::Uuid::new_v4()),..Default::default()};
        assert_eq!(tell::send(&app,&req).unwrap()["delivery"],"sent"); // Idle: an ordinary send, not an error.
        peers[1].turn.lock().unwrap().running=true;
        req.text="A second correction".into();req.message_id=format!("msg-{}",uuid::Uuid::new_v4());
        assert_eq!(tell::send(&app,&req).unwrap()["delivery"],"steered");
        peers[1].permissions.lock().unwrap().insert("req-1".into(),json!({"toolName":"AskUserQuestion"}));
        req.text="A third correction".into();req.message_id=format!("msg-{}",uuid::Uuid::new_v4());
        assert_eq!(tell::send(&app,&req).unwrap()["delivery"],"blocked");
        let report=tell::Request{session_id:"executor".into(),target:None,report:true,steer:true,round:Some(1),
            text:"Done".into(),message_id:format!("msg-{}",uuid::Uuid::new_v4())};
        assert!(tell::send(&app,&report).unwrap_err().contains("cannot be combined"));
        for id in ["planner","executor"] {app.chat().stop(&app,id).unwrap();}
        let dir=app.data_dir().unwrap();drop(app);std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tell_rejects_invalid_targets_and_retains_failed_delivery() {
        use crate::agent::tell;
        let (app,_,_)=plan_execute_fixture();
        match &app {
            AppCtx::Headless(host)=>host.set_hooks(crate::agent::server::HookServer {port:0,token:"fixture".into()}),
            #[cfg(feature="gui")] _=>unreachable!(),
        }
        let mut req=tell::Request{session_id:"executor".into(),target:Some("missing".into()),text:"Message".into(),message_id:format!("msg-{}",uuid::Uuid::new_v4()),..Default::default()};
        assert!(tell::send(&app,&req).is_err());
        req.target=Some("executor".into());assert!(tell::send(&app,&req).is_err());
        req.target=Some("owner".into());assert!(tell::send(&app,&req).is_err());
        {
            let conn=app.db().conn.lock().unwrap();
            conn.execute("UPDATE sessions SET name='Same' WHERE id IN ('planner','executor')",[]).unwrap();
        }
        req.target=Some("Same".into());assert!(tell::send(&app,&req).unwrap_err().contains("Ambiguous"));
        req.target=Some("planner".into());
        app.db().conn.lock().unwrap().execute("UPDATE sessions SET archived_at=1 WHERE id='planner'",[]).unwrap();
        assert!(tell::send(&app,&req).unwrap_err().contains("archived"));
        assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM session_tells",[],|r|r.get::<_,u32>(0)).unwrap(),0);
        app.chat().stop(&app,"planner").unwrap();
        app.db().conn.lock().unwrap().execute("UPDATE sessions SET archived_at=NULL,agent_path='/missing/vtell-test-agent' WHERE id='planner'",[]).unwrap();
        // An explicit missing executable must not fall back to a real installed model process.
        let error=tell::send(&app,&req).unwrap_err();assert!(error.contains(&req.message_id));
        assert!(tell::send(&app,&req).is_err());
        assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM session_tells",[],|r|r.get::<_,u32>(0)).unwrap(),1);
        app.chat().stop(&app,"executor").unwrap();
        let dir=app.data_dir().unwrap();drop(app);std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn tell_delivers_and_steers_antigravity_and_other_chat_agents() {
        use crate::agent::tell;
        let _epoch_guard = crate::agent::antigravity::test_auth_epoch_lock();
        let tag = format!("tell-chat-kinds-{}", uuid::Uuid::new_v4());
        let app = ctx(&tag);
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            for (id, kind, engine) in [
                ("sender", "claude", "chat"),
                ("agy", "antigravity", "chat"),
                ("agy-tui", "antigravity", "tui"),
                ("zcode", "zcode", "chat"),
                ("deepseek", "deepseek", "chat"),
                ("copilot", "copilot", "chat"),
                ("cursor", "cursor", "chat"),
                ("kimi", "kimi", "chat"),
                ("grok", "grok", "chat"),
                ("droid", "droid", "chat"),
                ("amp", "amp", "chat"),
                ("kiro", "kiro", "chat"),
            ] {
                conn.execute(
                    "INSERT INTO sessions(id,project_id,name,kind,engine,permission_mode,created_at) VALUES (?1,'p',?1,?2,?3,'default',0)",
                    rusqlite::params![id, kind, engine],
                ).unwrap();
            }
        }
        let (mut agy_proc, agy_stdout) = cat_process();
        {
            let proc_mut = Arc::get_mut(&mut agy_proc).unwrap();
            proc_mut.kind = SessionKind::Antigravity;
            proc_mut.started_at = now_ms();
        }
        agy_proc.acp.lock().unwrap().auth_epoch_at_launch = crate::agent::antigravity::auth_epoch();
        *agy_proc.agent_session_id.lock().unwrap() = Some("agy-native-1".into());
        agy_proc.ready.store(true, Ordering::Relaxed);
        std::thread::spawn(move || {
            let mut reader = std::io::BufReader::new(agy_stdout);
            let mut line = String::new();
            while reader.read_line(&mut line).unwrap_or(0) > 0 { line.clear(); }
        });
        app.chat().sessions.lock().unwrap().insert("agy".into(), agy_proc.clone());

        // Ordinary send to an idle Antigravity chat session starts a turn and decorates sender origin.
        let mut req = tell::Request {
            session_id: "sender".into(),
            target: Some("agy".into()),
            text: "Inspect the ACP queue".into(),
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            ..Default::default()
        };
        assert_eq!(tell::send(&app, &req).unwrap()["delivery"], "sent");
        let raw = serde_json::to_value(app.chat().snapshot("agy")).unwrap();
        let mut shown = raw.clone();
        tell::decorate(&app, "agy", &mut shown);
        assert_eq!(shown["rows"][0]["origin"]["sessionId"], "sender");
        assert_eq!(shown["rows"][0]["text"], "Inspect the ACP queue");

        // Steering an active Antigravity turn writes into it and reports blocked when waiting on a prompt.
        req.steer = true;
        req.text = "Include error paths".into();
        req.message_id = format!("msg-{}", uuid::Uuid::new_v4());
        assert_eq!(tell::send(&app, &req).unwrap()["delivery"], "steered");
        agy_proc.permissions.lock().unwrap().insert("perm-1".into(), json!({"toolName": "confirm"}));
        req.text = "Hold until answered".into();
        req.message_id = format!("msg-{}", uuid::Uuid::new_v4());
        assert_eq!(tell::send(&app, &req).unwrap()["delivery"], "blocked");
        agy_proc.permissions.lock().unwrap().clear();

        // Ordinary tell while Antigravity is busy queues instead of steering.
        req.steer = false;
        req.text = "Follow-up after turn".into();
        req.message_id = format!("msg-{}", uuid::Uuid::new_v4());
        assert_eq!(tell::send(&app, &req).unwrap()["delivery"], "queued");

        // All other chat-capable agents accept ordinary tells while handshaking (ZCode parks the first
        // message onto the timeline like Antigravity and queues follow-ups behind it).
        for (id, kind) in [
            ("zcode", SessionKind::Zcode),
            ("deepseek", SessionKind::Deepseek),
            ("copilot", SessionKind::Copilot),
            ("cursor", SessionKind::Cursor),
            ("kimi", SessionKind::Kimi),
            ("grok", SessionKind::Grok),
            ("droid", SessionKind::Droid),
            ("amp", SessionKind::Amp),
        ] {
            let proc = inert_process(kind);
            proc.ready.store(false, Ordering::Relaxed);
            app.chat().sessions.lock().unwrap().insert(id.into(), proc);
            let msg = tell::Request {
                session_id: "sender".into(),
                target: Some(id.into()),
                text: format!("Hello {id}"),
                message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                ..Default::default()
            };
            let expected = if kind == SessionKind::Zcode { "sent" } else { "queued" };
            assert_eq!(tell::send(&app, &msg).unwrap()["delivery"], expected, "{id}");
            if kind == SessionKind::Zcode {
                let follow = tell::Request {
                    session_id: "sender".into(),
                    target: Some(id.into()),
                    text: "Follow-up while starting".into(),
                    message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                    ..Default::default()
                };
                assert_eq!(tell::send(&app, &follow).unwrap()["delivery"], "queued", "{id} follow-up");
            }
        }

        // ACP agents without native steering reject --steer cleanly.
        let bad_steer = tell::Request {
            session_id: "sender".into(),
            target: Some("copilot".into()),
            steer: true,
            text: "Cannot steer".into(),
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            ..Default::default()
        };
        assert!(tell::send(&app, &bad_steer).unwrap_err().contains("does not support steering"));

        // Terminal-view Antigravity and non-chat agents remain rejected.
        for rejected in ["agy-tui", "kiro"] {
            let msg = tell::Request {
                session_id: "sender".into(),
                target: Some(rejected.into()),
                text: "Rejected".into(),
                message_id: format!("msg-{}", uuid::Uuid::new_v4()),
                ..Default::default()
            };
            assert!(tell::send(&app, &msg).unwrap_err().contains("native chat session"), "{rejected}");
        }

        for id in ["agy", "zcode", "deepseek", "copilot", "cursor", "kimi", "grok"] {
            let _ = app.chat().stop(&app, id);
        }
        let dir = app.data_dir().unwrap();
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn plan_execute_start_failure_retains_one_planner_and_exact_choices() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::plan_execute as flow;
        let (app,_,_)=plan_execute_fixture();
        match &app {
            AppCtx::Headless(host)=>host.set_hooks(crate::agent::server::HookServer {port:0,token:"fixture".into()}),
            #[cfg(feature="gui")]
            _=>unreachable!(),
        }
        let defaults=flow::defaults(&app,"owner",&Default::default()).unwrap();
        assert_eq!(defaults["plan"]["agent"],"claude");
        assert_eq!(defaults["exec"]["agent"],"claude");
        let request:crate::agent::server::SpawnRequest=serde_json::from_value(json!({
            "requestId":uuid::Uuid::new_v4().to_string(),"parentSessionId":"owner","prompt":"Task","images":[{"mimeType":"image/png","data":"AQID"}],
            "worktree":false,"planExecute":{"plan":{"agent":"claude","model":"planner","effort":"high"},"exec":{"agent":"pi","model":"executor","effort":"medium"}}
        })).unwrap();
        app.db().conn.lock().unwrap().execute("INSERT INTO app_settings(key,value,updated_at) VALUES ('vlx-settings',?1,0)",[json!({"agentDefaults":{"claude":{"path":"/nonexistent/velaterm-test-agent"}}}).to_string()]).unwrap();
        let first=flow::start(&app,&request).unwrap();
        assert_eq!(first["run"]["state"],"blocked");
        assert!(first["run"]["summary"].as_str().unwrap().contains("failed"));
        let again=flow::start(&app,&request).unwrap();
        assert_eq!(again["planner"]["id"],first["planner"]["id"]);
        let sid=first["planner"]["id"].as_str().unwrap();
        menu_peer(&app,sid);
        flow::start(&app,&request).unwrap();
        let snapshot=serde_json::to_value(app.chat().snapshot(sid)).unwrap();
        assert_eq!(app.chat().attachment(sid, snapshot["rows"][0]["images"][0]["attachmentId"].as_str().unwrap()).unwrap().data,"AQID");
        app.chat().stop(&app,sid).unwrap();
        let stored=crate::agent::session_settings::stored(&app.db().conn.lock().unwrap(),sid).unwrap().unwrap().0;
        assert_eq!(stored.model.as_deref(),Some("planner"));assert_eq!(stored.effort.as_deref(),Some("high"));
        let mut changed=request;changed.plan_execute.as_mut().unwrap().exec.model=Some("different".into());
        assert!(flow::start(&app,&changed).is_err());
        let count:i64=app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions WHERE parent_session_id='owner'",[],|r|r.get(0)).unwrap();
        assert_eq!(count,2); // The fixture planner plus exactly one workflow planner.
        for id in ["planner","executor"] {app.chat().stop(&app,id).unwrap();}
        let dir=app.data_dir().unwrap();drop(app);std::fs::remove_dir_all(dir).unwrap();
    }

    fn menu_fixture() -> AppCtx {
        let app = ctx(&format!("workflow-menu-{}", uuid::Uuid::new_v4()));
        match &app {
            AppCtx::Headless(host) => host.set_hooks(crate::agent::server::HookServer { port: 0, token: "fixture".into() }),
            #[cfg(feature="gui")] _ => unreachable!(),
        }
        let conn = app.db().conn.lock().unwrap();
        conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Project','/tmp',0),('other','Other','/tmp',0)", []).unwrap();
        conn.execute("INSERT INTO groups(id,project_id,name,created_at) VALUES ('g','p','Group',0),('foreign','other','Foreign',0)", []).unwrap();
        conn.execute("INSERT INTO sessions(id,project_id,group_id,name,kind,engine,cwd,created_at) VALUES ('parent','p','g','Parent','terminal','tui','/tmp',0)", []).unwrap();
        conn.execute("INSERT INTO app_settings(key,value,updated_at) VALUES ('vlx-settings',?1,0)", [json!({"agentDefaults":{"claude":{"path":"/nonexistent/velaterm-menu-fixture","args":"--model menu-model --effort high"}}}).to_string()]).unwrap();
        drop(conn);
        app
    }

    pub(crate) fn attach_inert_peer(app: &AppCtx, id: &str) {
        menu_peer(app, id);
    }

    fn menu_peer(app: &AppCtx, id: &str) {
        let (proc, stdout) = cat_process();
        proc.ready.store(true, Ordering::Relaxed);
        std::thread::spawn(move || { let mut reader=std::io::BufReader::new(stdout); let mut line=String::new(); while reader.read_line(&mut line).unwrap_or(0)>0 {line.clear();} });
        app.chat().sessions.lock().unwrap().insert(id.into(), proc);
    }

    #[test]
    fn plan_execute_menu_validates_location_and_retries_without_an_extra_initiator() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::plan_execute::menu;
        let app = menu_fixture();
        for (group, parent) in [(None, None), (Some("g"), None), (Some("g"), Some("parent"))] {
            let context = menu::Context { project_id: "p".into(), group_id: group.map(str::to_owned), parent_session_id: parent.map(str::to_owned) };
            let before: i64 = app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions", [], |r| r.get(0)).unwrap();
            let prepared = menu::prepare(&app, &context).unwrap();
            assert_eq!(prepared["cwd"], "/tmp");
            assert_eq!(prepared["locationNames"].as_array().unwrap().len(), 1 + usize::from(group.is_some()) + usize::from(parent.is_some()));
            assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions", [], |r| r.get::<_,i64>(0)).unwrap(), before);
            let mut req: menu::Request = serde_json::from_value(json!({"requestId":uuid::Uuid::new_v4().to_string(),"context":context,"prompt":"Task","cwd":"/tmp","worktree":false,"config":prepared["config"]})).unwrap();
            let first = menu::start(&app, &req).unwrap();
            assert_eq!(first["run"]["state"], "blocked");
            assert_eq!(first["planner"]["parentSessionId"], json!(parent));
            assert_eq!(first["planner"]["groupId"], json!(group));
            assert_eq!(first["run"]["ownerId"], first["planner"]["id"]);
            assert_eq!(menu::start(&app, &req).unwrap()["planner"]["id"], first["planner"]["id"]);
            req.prompt = "Changed task".into();
            assert!(menu::start(&app, &req).unwrap_err().contains("different creation"));
            assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions", [], |r| r.get::<_,i64>(0)).unwrap(), before + 1);
        }
        let context = |project: &str, group: Option<&str>, parent: Option<&str>| menu::Context { project_id:project.into(), group_id:group.map(str::to_owned), parent_session_id:parent.map(str::to_owned) };
        for invalid in [context("missing",None,None), context("p",Some("foreign"),None), context("p",None,Some("parent")), context("p",Some("g"),Some("missing"))] {
            assert!(menu::prepare(&app,&invalid).is_err());
        }
        let mut req: menu::Request = serde_json::from_value(json!({"requestId":uuid::Uuid::new_v4().to_string(),"context":context("p",None,None),"prompt":"Task","cwd":"relative/path","worktree":false,"config":{"plan":{},"exec":{}}})).unwrap();
        assert!(menu::start(&app,&req).unwrap_err().contains("absolute"));
        req.cwd=Some(app.data_dir().unwrap().to_string_lossy().into_owned()); req.worktree=true;
        assert!(menu::start(&app,&req).is_err());
        assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions", [], |r| r.get::<_,i64>(0)).unwrap(),4);
        let dir=app.data_dir().unwrap(); drop(app); std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn plan_execute_invalid_model_drafts_remain_editable_but_cannot_create_a_worktree() {
        use crate::agent::plan_execute::{self as flow, menu};
        let app = menu_fixture();
        app.db().conn.lock().unwrap().execute("UPDATE sessions SET kind='codex' WHERE id='parent'", []).unwrap();
        let config = json!({"plan":{"model":"6-astrak","effort":"xhigh"},"exec":{"model":"gpt 5.6 sol","effort":"xhigh"}});
        let prepared=flow::defaults(&app,"parent",&serde_json::from_value(config.clone()).unwrap()).unwrap();
        assert_eq!(prepared["exec"]["model"],"gpt 5.6 sol");
        let request:crate::agent::server::SpawnRequest=serde_json::from_value(json!({"parentSessionId":"parent","prompt":"Task","cwd":"/missing-repo","worktree":true,"planExecute":config})).unwrap();
        let error=flow::start(&app,&request).unwrap_err();
        assert!(error.starts_with("Executor: Model and effort must be identifiers"),"{error}");
        let request:menu::Request=serde_json::from_value(json!({"requestId":uuid::Uuid::new_v4().to_string(),"context":{"projectId":"p","groupId":"g","parentSessionId":"parent"},"prompt":"Task","cwd":"/missing-repo","worktree":true,"config":config})).unwrap();
        assert!(menu::start(&app,&request).unwrap_err().starts_with("Executor: Model and effort must be identifiers"));
        assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions",[],|r|r.get::<_,i64>(0)).unwrap(),1);
        let dir=app.data_dir().unwrap();drop(app);std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn plan_execute_single_task_worktree_modes_and_acceptance_without_a_self_prompt() {
        let _state_guard = crate::session_state::test_lock();
        use crate::agent::plan_execute::{self as flow, menu};
        for mode in [None, Some("none"), Some("shared"), Some("each")] {
        let app = menu_fixture();
        let root=app.data_dir().unwrap().join("repo"); std::fs::create_dir(&root).unwrap();
        for args in [vec!["init", "-q"], vec!["-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-q","--allow-empty","-m","Fixture"]] {
            assert!(std::process::Command::new("git").args(args).current_dir(&root).status().unwrap().success());
        }
        std::fs::write(root.join("uncommitted.txt"),"preserve").unwrap();
        let req: menu::Request=serde_json::from_value(json!({"requestId":uuid::Uuid::new_v4().to_string(),"context":{"projectId":"p","groupId":"g","parentSessionId":"parent"},"prompt":"Task","images":[{"mimeType":"image/png","data":"AQID"}],"cwd":root,"worktree":true,
            "config":{"reviewEnabled":false,"worktreeMode":mode,"plan":{"agent":"claude","model":"review-model","effort":"high"},"exec":{"agent":"claude","model":"execute-model","effort":"low"}}})).unwrap();
        let mut too_many:menu::Request=serde_json::from_value(serde_json::to_value(&req).unwrap()).unwrap();
        too_many.images=vec![req.images[0].clone();crate::command_core::MAX_IMAGES_PER_MESSAGE+1];
        assert!(menu::start(&app,&too_many).unwrap_err().contains("At most"));
        assert!(!root.join(".vlx-worktrees").exists());
        let first=menu::start(&app,&req).unwrap();
        let mut changed:menu::Request=serde_json::from_value(serde_json::to_value(&req).unwrap()).unwrap();
        changed.images[0].data="BAUG".into();
        assert!(menu::start(&app,&changed).unwrap_err().contains("different task images"));
        let planner=first["planner"]["id"].as_str().unwrap();
        let cwd=first["planner"]["cwd"].as_str().unwrap();
        assert_eq!(cwd == root.to_str().unwrap(), mode == Some("none"));
        assert_eq!(first["planner"]["worktreePath"].is_null(), mode == Some("none"));
        assert_eq!(std::path::Path::new(cwd).join("uncommitted.txt").exists(), mode == Some("none"));
        menu_peer(&app,planner);
        assert_eq!(menu::start(&app,&req).unwrap()["run"]["state"],"planning");
        let mut snapshot=serde_json::to_value(app.chat().snapshot(planner)).unwrap();
        crate::agent::tell::decorate(&app,planner,&mut snapshot);
        assert_eq!(app.chat().attachment(planner, snapshot["rows"][0]["images"][0]["attachmentId"].as_str().unwrap()).unwrap().data,"AQID");
        assert!(snapshot["rows"][0].get("origin").is_none());
        assert!(!snapshot["rows"][0]["text"].as_str().unwrap().starts_with("[VelaTerm"));
        let action=|sender:&str,command:&str,round:u32| {let mut r=flow_request(sender,command,round,"Evidence");r.run_id=req.request_id.clone();r};
        let dispatch=action(planner,"dispatch",1);
        assert!(flow::action(&app,&dispatch).is_err()); // Missing fixture executable retains the executor.
        let status=flow::action(&app,&action(planner,"status",0)).unwrap();
        let executor=status["run"]["executorId"].as_str().unwrap();
        let session=crate::db::repo::list_tree(&app.db().conn.lock().unwrap()).unwrap().sessions.into_iter().find(|s|s.id==executor).unwrap();
        assert_eq!(session.parent_session_id.as_deref(),Some(planner));
        assert_eq!(session.cwd.as_deref() == Some(cwd), mode != Some("each"));
        assert_eq!(session.group_id.as_deref(),Some("g"));
        assert_eq!(session.worktree_path.is_some(), mode == Some("each"));
        let selection=crate::agent::session_settings::stored(&app.db().conn.lock().unwrap(),executor).unwrap().unwrap().0;
        assert_eq!(selection.model.as_deref(),Some("execute-model")); assert_eq!(selection.effort.as_deref(),Some("low"));
        menu_peer(&app,executor);
        flow::action(&app,&dispatch).unwrap();
        let executor_snapshot=serde_json::to_value(app.chat().snapshot(executor)).unwrap();
        assert_eq!(app.chat().attachment(executor, executor_snapshot["rows"][0]["images"][0]["attachmentId"].as_str().unwrap()).unwrap().data,"AQID");
        flow::action(&app,&dispatch).unwrap();
        assert_eq!(app.chat().snapshot(executor).rows.len(),1);
        finish_turn(app.chat(),&app,planner,"success");
        tell_report(&app,&action(executor,"report",1)).unwrap();
        finish_turn(app.chat(),&app,executor,"success");
        flow::action(&app,&action(planner,"dispatch",2)).unwrap();
        finish_turn(app.chat(),&app,planner,"success");
        tell_report(&app,&action(executor,"report",2)).unwrap();
        finish_turn(app.chat(),&app,executor,"success");
        let before=app.chat().snapshot(planner).rows.len();
        let accepted=flow::action(&app,&action(planner,"finish",2)).unwrap();
        assert_eq!(accepted["delivery"],"recorded"); assert_eq!(accepted["run"]["state"],"completed");
        assert_eq!(accepted["run"]["executorId"],executor);
        let restored = crate::db::repo::get_session(&app.db().conn.lock().unwrap(), executor).unwrap().unwrap();
        assert_eq!(restored.cwd, session.cwd); // Corrections retain the same execution directory.
        assert_eq!(crate::git::worktree_list(root.to_str().unwrap()).unwrap().len(), match mode { Some("none") => 1, Some("each") => 3, _ => 2 });
        assert_eq!(app.chat().snapshot(planner).rows.len(),before); assert!(app.chat().snapshot(planner).queue.is_empty());
        assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions",[],|r|r.get::<_,i64>(0)).unwrap(),3);
        assert_eq!(std::fs::read_to_string(root.join("uncommitted.txt")).unwrap(),"preserve");
        for id in [planner,executor] {app.chat().stop(&app,id).unwrap();}
        let dir=app.data_dir().unwrap(); drop(app); std::fs::remove_dir_all(dir).unwrap();
        }
    }

    #[test]
    fn identified_messages_keep_their_id_from_queue_to_timeline() {
        let (app, manager, _) = title_fixture("submission-identity", SessionKind::Claude, "Test");
        let first = format!("msg-{}", uuid::Uuid::new_v4());
        let second = format!("msg-{}", uuid::Uuid::new_v4());
        assert_eq!(manager.send_identified(&app, "s", "First", vec![], "queue", Some(&first)).unwrap(), "sent");
        assert_eq!(manager.send_identified(&app, "s", "Second", vec![], "queue", Some(&second)).unwrap(), "queued");
        let before = manager.snapshot("s");
        assert_eq!(before.rows[0].id(), first);
        assert_eq!(before.queue[0].id, second);
        finish_turn(&manager, &app, "s", "success");
        let after = manager.snapshot("s");
        assert!(after.queue.is_empty());
        assert!(after.rows.iter().any(|row| row.id() == second));
        assert!(after.rows_revision > before.rows_revision);
        assert!(after.queue_revision > before.queue_revision);
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn replaying_a_submission_returns_its_receipt_without_a_second_prompt() {
        let (app, manager, _) = title_fixture("submission-receipt", SessionKind::Claude, "Test");
        crate::db::repo::set_session_engine(&app.db().conn.lock().unwrap(),"s","chat").unwrap();
        app.chat().sessions.lock().unwrap().insert("s".into(), manager.get("s").unwrap());
        let id = format!("msg-{}", uuid::Uuid::new_v4());
        for _ in 0..2 {
            assert_eq!(crate::command_core::chat_send(&app, "s", "Hello", vec![], Some("queue"), Some(&id)).unwrap(), "sent");
        }
        let snapshot = app.chat().snapshot("s");
        assert_eq!(snapshot.rows.iter().filter(|row| matches!(row, ChatRow::User { .. })).count(), 1);
        assert!(snapshot.queue.is_empty());
        app.chat().stop(&app, "s").unwrap();
    }

    #[test]
    fn chat_title_updates_once_after_dispatch_and_broadcasts_the_persisted_name() {
        for (tag, kind, name) in [
            ("title-claude", SessionKind::Claude, "Claude 1"),
            ("title-codex", SessionKind::Codex, "Codex 1"),
        ] {
            let (app, manager, events) = title_fixture(tag, kind, name);
            manager.send(&app, "s", "\n# 修复会话标题\n补充说明", Vec::new(), "queue").unwrap();
            assert_eq!(stored_title(&app), "修复会话标题");
            assert_eq!(events.load(Ordering::Relaxed), 1);
            manager.send(&app, "s", "后续消息", Vec::new(), "queue").unwrap();
            finish_turn(&manager, &app, "s", "success");
            assert_eq!(stored_title(&app), "修复会话标题");
            assert_eq!(events.load(Ordering::Relaxed), 1);
        }
    }

    #[test]
    fn chat_title_waits_for_startup_or_turn_queue_dispatch() {
        for startup in [true, false] {
            let (app, manager, events) = title_fixture(
                if startup { "title-startup" } else { "title-queue" }, SessionKind::Claude, "Claude 1",
            );
            let proc = manager.get("s").unwrap();
            proc.ready.store(!startup, Ordering::Relaxed);
            proc.turn.lock().unwrap().running = !startup;
            assert_eq!(manager.send(&app, "s", "原始草稿", Vec::new(), "queue").unwrap(), "queued");
            assert_eq!(stored_title(&app), "Claude 1");
            assert_eq!(events.load(Ordering::Relaxed), 0);
            let id = manager.snapshot("s").queue[0].id.clone();
            manager.queue_update(&app, "s", &id, "实际发送的内容").unwrap();
            if startup {
                proc.ready.store(true, Ordering::Relaxed);
                start_waiting_message(&app, "s", &proc);
            } else {
                finish_turn(&manager, &app, "s", "success");
            }
            assert_eq!(stored_title(&app), "实际发送的内容");
            assert_eq!(events.load(Ordering::Relaxed), 1);
        }
    }

    #[test]
    fn chat_title_preserves_custom_names_and_ignores_empty_or_failed_sends() {
        let (app, manager, events) = title_fixture("title-custom", SessionKind::Claude, "自定义标题");
        manager.send(&app, "s", "用户消息", Vec::new(), "queue").unwrap();
        assert_eq!(stored_title(&app), "自定义标题");
        assert_eq!(events.load(Ordering::Relaxed), 0);

        let (app, manager, events) = title_fixture("title-empty-failed", SessionKind::Claude, "Claude 1");
        manager.send(&app, "s", " \n\t", Vec::new(), "queue").unwrap();
        assert_eq!(stored_title(&app), "Claude 1");
        manager.send(&app, "s", "发送失败的消息", Vec::new(), "queue").unwrap();
        *manager.get("s").unwrap().stdin.lock().unwrap() = None;
        finish_turn(&manager, &app, "s", "success");
        assert_eq!(stored_title(&app), "Claude 1");
        assert!(manager.send(&app, "s", "重试仍然失败", Vec::new(), "queue").is_err());
        assert_eq!(stored_title(&app), "Claude 1");
        assert_eq!(events.load(Ordering::Relaxed), 0);
    }

    #[test]
    fn chat_title_can_name_a_placeholder_when_steering_a_resumed_turn() {
        let (app, manager, events) = title_fixture("title-steer", SessionKind::Claude, "Claude 1");
        manager.get("s").unwrap().turn.lock().unwrap().running = true;
        manager.send(&app, "s", "补充任务要求", Vec::new(), "steer").unwrap();
        assert_eq!(stored_title(&app), "补充任务要求");
        assert_eq!(events.load(Ordering::Relaxed), 1);
    }

    /// Nothing running means nothing to wait for: the message goes straight out.
    #[test]
    fn a_message_sent_to_an_idle_agent_goes_out_at_once() {
        let app = ctx("idle");
        let m = manager_with_session("s");
        assert_eq!(m.send(&app, "s", "hello", Vec::new(), "queue").unwrap(), "sent");
        assert_eq!(said(&m, "s"), vec!["hello"]);
        assert!(queued(&m, "s").is_empty());
    }

    /// The whole point of the step: a follow-up typed mid-turn is held, not written into the agent, and
    /// it goes out — in order, one per turn — as the turns it was waiting for end.
    #[test]
    fn messages_typed_during_a_turn_wait_and_then_go_out_in_order() {
        let app = ctx("order");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        assert_eq!(m.send(&app, "s", "second", Vec::new(), "queue").unwrap(), "queued");
        assert_eq!(m.send(&app, "s", "third", Vec::new(), "queue").unwrap(), "queued");
        assert_eq!(said(&m, "s"), vec!["first"], "only the first was actually said");
        assert_eq!(queued(&m, "s"), vec!["second", "third"]);

        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s"), vec!["first", "second"]);
        assert_eq!(queued(&m, "s"), vec!["third"], "one message per turn, not the whole queue");

        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s"), vec!["first", "second", "third"]);
        assert!(queued(&m, "s").is_empty());

        // With the queue empty the conversation really is idle again.
        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s").len(), 3, "an empty queue sends nothing");
        assert_eq!(m.send(&app, "s", "later", Vec::new(), "queue").unwrap(), "sent");
    }

    #[test]
    fn opencode_reply_model_survives_late_metadata_deltas_and_idle() {
        let app = ctx("oc-reply-model");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        *proc.agent_session_id.lock().unwrap() = Some("native".into());
        let send = |event| opencode::handle_event(&app, "s", &proc, event);
        for (id, model, late) in [("a", "deepseek-v4-pro", false), ("b", "glm-5.3", true)] {
            let metadata = json!({"type":"message.updated","properties":{"info":{
                "id":id,"sessionID":"native","role":"assistant","modelID":model
            }}});
            if !late { send(metadata.clone()); }
            send(json!({"type":"message.part.updated","properties":{"part":{
                "id":id,"messageID":id,"sessionID":"native","type":"text","text":"hello"
            }}}));
            if late { send(metadata); }
            send(json!({"type":"message.part.delta","properties":{
                "sessionID":"native","messageID":id,"partID":id,"field":"text","delta":" world"
            }}));
        }
        send(json!({"type":"session.status","properties":{"sessionID":"native","status":{"type":"busy"}}}));
        send(json!({"type":"session.idle","properties":{"sessionID":"native"}}));
        let rows = manager.snapshot("s").rows;
        assert_eq!(rows.len(), 2);
        for (row, expected) in rows.iter().zip(["deepseek-v4-pro", "glm-5.3"]) {
            assert!(matches!(row, ChatRow::Assistant { model: Some(model), text, streaming: false, .. }
                if model == expected && text == "hello world"));
        }
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn opencode_usage_limit_shows_one_error_and_reaches_auto_continue() {
        let app = ctx("oc-usage-limit");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        *proc.agent_session_id.lock().unwrap() = Some("ses_q".into());
        manager.send(&app, "s", "say hi", Vec::new(), "queue").unwrap();
        // The events OpenCode 2.0.32 sent when an exhausted OpenCode Go window refused the turn.
        let error = json!({"type":"provider.quota","message":"Go usage limit exceeded","status":429,"response":{"body":
            "{\"error\":{\"type\":\"GoUsageLimitError\"},\"metadata\":{\"limitName\":\"5 hour\"}}"}});
        for event in [
            json!({"type":"session.execution.started","data":{"sessionID":"ses_q"}}),
            json!({"type":"session.step.started","created":1,"data":{"sessionID":"ses_q","agent":"build",
                "model":{"id":"glm-5.3","providerID":"opencode-go"},"assistantMessageID":"msg_a"}}),
            json!({"type":"session.step.failed","created":2,"data":{"sessionID":"ses_q","assistantMessageID":"msg_a","error":error.clone()}}),
            json!({"type":"session.execution.failed","created":3,"data":{"sessionID":"ses_q","error":error.clone()}}),
        ] {
            opencode::handle_event(&app, "s", &proc, event);
        }
        let errors: Vec<String> = manager.snapshot("s").rows.into_iter().filter_map(|row| match row {
            ChatRow::Error { message, .. } => Some(message),
            _ => None,
        }).collect();
        assert_eq!(errors, vec!["Go usage limit exceeded (5 hour limit)".to_string()]);
        assert!(!proc.turn.lock().unwrap().running, "the failed turn ended");
        assert!(!proc.extras.lock().unwrap().usage_limit_hit, "turn end handed the limit to auto-continue");
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn opencode_duplicate_idle_does_not_complete_the_next_queued_turn() {
        let app = ctx("oc-idle");
        let m = manager_with_session("s");
        let proc = m.get("s").unwrap();
        *proc.agent_session_id.lock().unwrap() = Some("native".into());
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "second", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "third", Vec::new(), "queue").unwrap();
        let status = |kind: &str| json!({"type":"session.status","properties":{
            "sessionID":"native","status":{"type":kind}
        }});
        opencode::handle_event(&app, "s", &proc, status("busy"));
        opencode::handle_event(&app, "s", &proc, status("idle"));
        opencode::handle_event(&app, "s", &proc, json!({"type":"session.idle","properties":{"sessionID":"native"}}));
        assert_eq!(said(&m, "s"), vec!["first", "second"]);
        assert_eq!(queued(&m, "s"), vec!["third"]);
        assert!(proc.turn.lock().unwrap().running);
        opencode::handle_event(&app, "s", &proc, status("busy"));
        opencode::handle_event(&app, "s", &proc, status("idle"));
        assert_eq!(said(&m, "s"), vec!["first", "second", "third"]);
        m.stop(&app, "s").unwrap();
    }

    #[test]
    fn opencode_failed_permission_reply_can_be_retried() {
        let app = ctx("oc-permission-retry");
        let (mut proc, _stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Opencode;
        let request = json!({"id":"request","_opencodeKind":"permission"});
        proc.permissions.lock().unwrap().insert("request".into(), request.clone());
        let m = ChatManager::new();
        m.sessions.lock().unwrap().insert("s".into(), proc.clone());
        for _ in 0..2 {
            let error = m.respond_permission(&app, "s", "request", true, None, None, None).unwrap_err();
            assert_eq!(error, "OpenCode has not started yet");
            assert_eq!(proc.permissions.lock().unwrap().get("request"), Some(&request));
        }
        m.stop(&app, "s").unwrap();
    }

    #[test]
    fn opencode_failed_auto_approval_keeps_the_permission_card() {
        let app = ctx("oc-auto-approval");
        let m = manager_with_session("s");
        let proc = m.get("s").unwrap();
        *proc.mode.lock().unwrap() = "bypassPermissions".into();
        // A closed local port makes the reply fail without contacting a provider.
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        drop(listener);
        proc.opencode.lock().unwrap().server = Some(Arc::new(opencode_protocol::Server::new(port, "test", None)));
        opencode::handle_event(&app, "s", &proc, json!({"type":"permission.asked","properties":{
            "id":"request","permission":"bash","patterns":["pwd"],"always":[]
        }}));
        assert!(proc.permissions.lock().unwrap().contains_key("request"));
        m.stop(&app, "s").unwrap();
    }

    #[test]
    fn opencode_announces_its_session_only_after_it_can_take_a_turn() {
        let app = ctx("oc-announce-ready");
        let (mut proc, _stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Opencode;
        proc.ready.store(false, Ordering::Relaxed);
        // A client waiting for this event sends the first message as soon as it arrives, so a session
        // announced before `ready` would route that message into the startup queue and back out.
        let ready_at_event = Arc::new(AtomicBool::new(false));
        let captured = ready_at_event.clone();
        let watched = proc.clone();
        app.listen(&event_name("s"), move |payload| {
            let event: Value = serde_json::from_str(payload).unwrap();
            if event["type"] == "session" {
                captured.store(watched.ready.load(Ordering::Relaxed), Ordering::Relaxed);
            }
        });
        opencode::finish_startup(&app, "s", &proc, "ses_ready");
        assert!(ready_at_event.load(Ordering::Relaxed));
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn acp_announces_its_session_only_after_it_can_take_a_turn() {
        let app = ctx("acp-announce-ready");
        let (mut proc, _stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Kimi;
        proc.ready.store(false, Ordering::Relaxed);
        let announcements = Arc::new(std::sync::atomic::AtomicUsize::new(0));
        let ready_at_event = Arc::new(AtomicBool::new(false));
        let (counted, captured, watched) = (announcements.clone(), ready_at_event.clone(), proc.clone());
        app.listen(&event_name("s"), move |payload| {
            let event: Value = serde_json::from_str(payload).unwrap();
            if event["type"] == "session" {
                counted.fetch_add(1, Ordering::Relaxed);
                captured.store(watched.ready.load(Ordering::Relaxed), Ordering::Relaxed);
            }
        });
        acp::finish_startup(&app, "s", &proc, "sess_acp");
        assert!(ready_at_event.load(Ordering::Relaxed));
        // Reopening a session on an engine that already takes turns still tells the clients about it.
        acp::finish_startup(&app, "s", &proc, "sess_acp");
        assert_eq!(announcements.load(Ordering::Relaxed), 2);
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    /// Interrupting means "instead of that, this": the message goes ahead of anything already waiting.
    #[test]
    fn an_interrupting_message_goes_ahead_of_the_queue() {
        let app = ctx("interrupt");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "waiting", Vec::new(), "queue").unwrap();
        assert_eq!(m.send(&app, "s", "urgent", Vec::new(), "interrupt").unwrap(), "queued");
        // The stopped Claude turn ends at once, so the interrupting message goes out without waiting.
        assert_eq!(said(&m, "s"), vec!["first", "urgent"]);
        assert_eq!(queued(&m, "s"), vec!["waiting"]);
        // The agent ends an interrupted turn by reporting a failure. That result is the stopped turn's,
        // so it does not end the turn the interrupting message started.
        finish_turn(&m, &app, "s", "error_during_execution");
        assert_eq!(said(&m, "s"), vec!["first", "urgent"]);
        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s"), vec!["first", "urgent", "waiting"]);
    }

    /// A turn stopped on purpose is not a fault, and must not leave an error row behind.
    #[test]
    fn an_interrupted_turn_reports_no_error() {
        let app = ctx("no-error");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "urgent", Vec::new(), "interrupt").unwrap();
        finish_turn(&m, &app, "s", "error_during_execution");
        let rows = m.snapshot("s").rows;
        assert!(
            !rows.iter().any(|r| matches!(r, ChatRow::Error { .. })),
            "the interrupt worked; nothing failed: {rows:?}"
        );

        // A failure nobody asked for still shows.
        finish_turn(&m, &app, "s", "error_max_turns");
        assert!(m
            .snapshot("s")
            .rows
            .iter()
            .any(|r| matches!(r, ChatRow::Error { .. })));
    }

    const MAIN_RESPONSE: &str = r#"{"type":"stream_event","event":{"type":"message_start","message":{"id":"m"}},"parent_tool_use_id":null}"#;

    /// Stopping a Claude turn ends it at once. When the reader falls behind, the agent's result for that
    /// turn can trail by minutes; the late line must neither hold the session nor end the turn after it.
    #[test]
    fn a_stopped_turn_ends_without_waiting_for_its_result() {
        let _state_guard = crate::session_state::test_lock();
        let app = ctx("stop-local");
        let m = manager_with_session("s");
        let proc = m.get("s").unwrap();
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.interrupt(&app, "s").unwrap();
        assert!(!proc.turn.lock().unwrap().running, "stopped here, not when the result comes");
        assert_eq!(m.send(&app, "s", "next", Vec::new(), "queue").unwrap(), "sent");

        // The stopped turn's remaining output and result arrive after the new message went out.
        handle_line(&app, "s", &proc, MAIN_RESPONSE);
        handle_line(&app, "s", &proc, r#"{"type":"result","subtype":"error_during_execution","duration_ms":5}"#);
        assert!(proc.turn.lock().unwrap().running, "that result belongs to the stopped turn");
        assert!(!m.snapshot("s").rows.iter().any(|r| matches!(r, ChatRow::Error { .. })));

        handle_line(&app, "s", &proc, TURN_DONE);
        assert!(!proc.turn.lock().unwrap().running);
        assert_eq!(said(&m, "s"), vec!["first", "next"]);
    }

    /// With nothing sent after the stop, the stopped turn's remaining output does not reopen it, and a
    /// second stop has no second result to wait for.
    #[test]
    fn a_stopped_turns_late_output_does_not_open_a_turn() {
        let _state_guard = crate::session_state::test_lock();
        let app = ctx("stop-late-output");
        let m = manager_with_session("s");
        let proc = m.get("s").unwrap();
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.interrupt(&app, "s").unwrap();
        m.interrupt(&app, "s").unwrap();
        assert_eq!(proc.turn.lock().unwrap().stale_results, 1);

        handle_line(&app, "s", &proc, MAIN_RESPONSE);
        assert!(!proc.turn.lock().unwrap().running);
        handle_line(&app, "s", &proc, TURN_DONE);
        assert_eq!(proc.turn.lock().unwrap().stale_results, 0);

        // A turn Claude opens afterwards, such as an answer to finished background work, is adopted.
        handle_line(&app, "s", &proc, MAIN_RESPONSE);
        assert!(proc.turn.lock().unwrap().running);
    }

    /// Steering is the deliberate exception: the message is written into the turn already running.
    #[test]
    fn steering_writes_into_the_running_turn() {
        let app = ctx("steer");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        assert_eq!(m.send(&app, "s", "and also this", Vec::new(), "steer").unwrap(), "steered");
        assert_eq!(said(&m, "s"), vec!["first", "and also this"]);
        assert!(queued(&m, "s").is_empty(), "nothing is waiting; it was said");
    }

    /// A recipient stopped on a permission question has a turn that is still running, so the message is
    /// written into it. Saying `"steered"` would claim it reached work in progress, and it has not.
    #[test]
    fn steering_a_turn_stopped_on_a_question_reports_a_blocked_delivery() {
        let app = ctx("steer-blocked");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        let proc = m.get("s").unwrap();
        proc.permissions.lock().unwrap().insert("req-1".into(), json!({"toolName":"AskUserQuestion"}));
        assert_eq!(m.send(&app, "s", "a remark", Vec::new(), "steer").unwrap(), "blocked");
        assert_eq!(said(&m, "s"), vec!["first", "a remark"], "the message is delivered either way");
        proc.permissions.lock().unwrap().clear();
        assert_eq!(m.send(&app, "s", "another remark", Vec::new(), "steer").unwrap(), "steered");
    }

    /// An accidental steer with nothing running is an ordinary send, not an error. This is what an
    /// Alt+Enter in an idle composer produces, including the first message of a session.
    #[test]
    fn steering_without_a_running_turn_sends_normally() {
        let app = ctx("steer-idle");
        let m = manager_with_session("s");
        assert_eq!(m.send(&app, "s", "hello", Vec::new(), "steer").unwrap(), "sent");
        assert_eq!(said(&m, "s"), vec!["hello"]);
        assert!(queued(&m, "s").is_empty());
        assert!(m.get("s").unwrap().turn.lock().unwrap().running);
    }

    /// A steer that arrives before the process is ready waits in the queue like any other message.
    #[test]
    fn steering_before_the_process_is_ready_waits_in_the_queue() {
        let app = ctx("steer-not-ready");
        let manager = ChatManager::new();
        let proc = inert_process(SessionKind::Claude);
        proc.ready.store(false, Ordering::Relaxed);
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        assert_eq!(manager.send(&app, "s", "early", Vec::new(), "steer").unwrap(), "queued");
        assert!(said(&manager, "s").is_empty());
        assert_eq!(queued(&manager, "s"), vec!["early"]);
        proc.child.lock().unwrap().wait().unwrap();
    }

    /// The failed-submission retry keeps the original behavior, so an idle retry must send too.
    #[test]
    fn an_idle_steer_retry_sends_under_its_original_id() {
        let app = ctx("steer-retry");
        let m = manager_with_session("s");
        let id = format!("msg-{}", uuid::Uuid::new_v4());
        assert_eq!(m.send_identified(&app, "s", "retry me", Vec::new(), "steer", Some(&id)).unwrap(), "sent");
        assert_eq!(m.snapshot("s").rows[0].id(), id);
    }

    #[test]
    fn steering_rejection_preserves_the_running_turn_and_queue() {
        for kind in [SessionKind::Claude, SessionKind::Codex, SessionKind::Opencode] {
            let app = ctx("steer-rejected");
            let (mut proc, _stdout) = cat_process();
            Arc::get_mut(&mut proc).unwrap().kind = kind;
            proc.stdin.lock().unwrap().take();
            {
                let mut turn = proc.turn.lock().unwrap();
                turn.running = true;
                turn.started_at = Some(123);
            }
            let manager = ChatManager::new();
            manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
            assert!(manager.send(&app, "s", "retry me", Vec::new(), "steer").is_err());
            assert!(said(&manager, "s").is_empty());
            assert!(queued(&manager, "s").is_empty());
            assert!(proc.turn.lock().unwrap().running);
            assert_eq!(proc.turn.lock().unwrap().started_at, Some(123));
            proc.child.lock().unwrap().kill().unwrap();
            proc.child.lock().unwrap().wait().unwrap();
        }
    }

    #[test]
    fn opencode_steering_posts_an_async_prompt_and_preserves_the_turn_on_http_failure() {
        use std::io::Read;
        // Dedicated local mock port, checked against project configuration and listeners when selected.
        const MOCK_PORT: u16 = 28347;
        let listener = std::net::TcpListener::bind(("127.0.0.1", MOCK_PORT)).expect("OpenCode mock port is occupied");
        let worker = std::thread::spawn(move || {
            for index in 0..2 {
                let (mut stream, _) = listener.accept().unwrap();
                stream.set_read_timeout(Some(Duration::from_secs(5))).unwrap();
                let mut reader = BufReader::new(stream.try_clone().unwrap());
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                assert_eq!(line.trim(), "POST /session/native-test/prompt_async HTTP/1.1");
                let mut length = 0;
                loop {
                    line.clear();
                    reader.read_line(&mut line).unwrap();
                    if line == "\r\n" { break; }
                    if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                        length = value.trim().parse::<usize>().unwrap();
                    }
                }
                let mut bytes = vec![0; length];
                reader.read_exact(&mut bytes).unwrap();
                let body: Value = serde_json::from_slice(&bytes).unwrap();
                assert_eq!(body["parts"][0]["text"], "/compact is just prose here");
                let reply = if index == 0 { "HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n" }
                    else { "HTTP/1.1 409 Conflict\r\nContent-Length: 0\r\nConnection: close\r\n\r\n" };
                stream.write_all(reply.as_bytes()).unwrap();
            }
        });
        let app = ctx("opencode-steer-http");
        let (mut proc, _stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Opencode;
        *proc.agent_session_id.lock().unwrap() = Some("native-test".into());
        proc.opencode.lock().unwrap().server = Some(Arc::new(super::super::opencode_protocol::Server::new(MOCK_PORT, "test-only", None)));
        proc.turn.lock().unwrap().running = true;
        proc.turn.lock().unwrap().started_at = Some(123);
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        assert_eq!(manager.send(&app, "s", "/compact is just prose here", Vec::new(), "steer").unwrap(), "steered");
        assert!(manager.send(&app, "s", "/compact is just prose here", Vec::new(), "steer").is_err());
        assert_eq!(said(&manager, "s"), vec!["/compact is just prose here"]);
        assert!(queued(&manager, "s").is_empty());
        assert!(proc.turn.lock().unwrap().running);
        assert_eq!(proc.turn.lock().unwrap().started_at, Some(123));
        assert_eq!(proc.user_targets.lock().unwrap().len(), 1);
        worker.join().unwrap();
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_steering_waits_for_native_acceptance_without_ending_the_turn_on_refusal() {
        let app = ctx("codex-steer");
        let (mut proc, stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Codex;
        *proc.agent_session_id.lock().unwrap() = Some("thread-test".into());
        proc.turn.lock().unwrap().running = true;
        proc.turn.lock().unwrap().started_at = Some(123);
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        assert!(manager.send(&app, "s", "too early", Vec::new(), "steer").is_err());
        assert!(queued(&manager, "s").is_empty());
        *proc.current_turn.lock().unwrap() = Some("turn-test".into());
        let responder = proc.clone();
        let response_app = app.clone();
        let worker = std::thread::spawn(move || {
            for (index, line) in BufReader::new(stdout).lines().take(2).enumerate() {
                let request: Value = serde_json::from_str(&line.unwrap()).unwrap();
                assert_eq!(request["method"], "turn/steer");
                assert_eq!(request["params"]["threadId"], "thread-test");
                assert_eq!(request["params"]["expectedTurnId"], "turn-test");
                let response = if index == 0 {
                    json!({"id":request["id"],"result":{"turnId":"turn-test"}})
                } else {
                    json!({"id":request["id"],"error":{"code":-32600,"message":"steer refused"}})
                };
                handle_codex_line(&response_app, "s", &responder, &response.to_string());
            }
        });
        assert_eq!(manager.send(&app, "s", "accepted", Vec::new(), "steer").unwrap(), "steered");
        assert!(manager.send(&app, "s", "rejected", Vec::new(), "steer").unwrap_err().contains("steer refused"));
        assert_eq!(said(&manager, "s"), vec!["accepted"]);
        assert!(queued(&manager, "s").is_empty());
        assert!(proc.turn.lock().unwrap().running);
        assert_eq!(proc.turn.lock().unwrap().started_at, Some(123));
        assert_eq!(proc.current_turn.lock().unwrap().as_deref(), Some("turn-test"));
        worker.join().unwrap();
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn queued_steering_sends_once_and_preserves_other_messages() {
        let app = ctx("queue-steer");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "correction", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "later", Vec::new(), "queue").unwrap();
        let id = m.snapshot("s").queue[0].id.clone();
        m.queue_steer(&app, "s", &id).unwrap();
        assert_eq!(said(&m, "s"), vec!["first", "correction"]);
        assert_eq!(queued(&m, "s"), vec!["later"]);
        assert!(m.queue_steer(&app, "s", &id).is_err());
        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s"), vec!["first", "correction", "later"]);
    }

    #[test]
    fn queued_steering_defers_queue_drain_until_native_acceptance() {
        let app = ctx("queue-steer-completion");
        let (mut proc, stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Codex;
        *proc.agent_session_id.lock().unwrap() = Some("thread-test".into());
        *proc.current_turn.lock().unwrap() = Some("turn-test".into());
        {
            let mut turn = proc.turn.lock().unwrap();
            turn.running = true;
            turn.waiting.push(QueuedMessage { id: "q-correction".into(), text: "correction".into(), images: Vec::new() });
            turn.waiting.push(QueuedMessage { id: "q-later".into(), text: "later".into(), images: Vec::new() });
        }
        let manager = ChatManager::new();
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        let responder = proc.clone();
        let response_app = app.clone();
        let worker = std::thread::spawn(move || {
            let line = BufReader::new(stdout).lines().next().unwrap().unwrap();
            let request: Value = serde_json::from_str(&line).unwrap();
            assert_eq!(request["method"], "turn/steer");
            handle_turn_end(&response_app, "s", &responder, "success", None);
            assert_eq!(responder.turn.lock().unwrap().waiting.len(), 2);
            assert!(!responder.turn.lock().unwrap().running);
            handle_codex_line(&response_app, "s", &responder,
                &json!({"id":request["id"],"result":{"turnId":"turn-test"}}).to_string());
        });
        manager.queue_steer(&app, "s", "q-correction").unwrap();
        worker.join().unwrap();
        assert_eq!(said(&manager, "s"), vec!["correction", "later"]);
        assert!(queued(&manager, "s").is_empty());
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn queued_steering_refusal_keeps_the_message() {
        let app = ctx("queue-steer-refused");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "correction", Vec::new(), "queue").unwrap();
        let id = m.snapshot("s").queue[0].id.clone();
        let proc = m.get("s").unwrap();
        proc.stdin.lock().unwrap().take();
        assert!(m.queue_steer(&app, "s", &id).is_err());
        assert_eq!(queued(&m, "s"), vec!["correction"]);
        assert_eq!(said(&m, "s"), vec!["first"]);
        assert!(!proc.turn.lock().unwrap().steering);
    }

    #[test]
    fn a_lost_success_receipt_keeps_direct_and_dequeued_turns_running() {
        for entry in ["direct","bootstrap","turn-end"] {
            let app=ctx(&format!("receipt-loss-{entry}"));
            app.db().conn.lock().unwrap().execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0); INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Recovery','claude','chat',0);").unwrap();
            let (proc,mut stdout)=cat_process();
            app.chat().sessions.lock().unwrap().insert("s".into(),proc.clone());
            app.db().conn.lock().unwrap().execute_batch("CREATE TRIGGER deny_success BEFORE UPDATE OF outcome ON chat_submissions WHEN json_extract(NEW.outcome,'$.Ok')='sent' BEGIN SELECT RAISE(ABORT,'fixture lost receipt'); END;").unwrap();
            let first=format!("msg-{}",uuid::Uuid::new_v4());
            let next=format!("msg-{}",uuid::Uuid::new_v4());
            if entry=="bootstrap" { proc.ready.store(false,Ordering::Relaxed); }
            if entry=="turn-end" { proc.turn.lock().unwrap().running=true; }
            let result=crate::command_core::chat_send(&app,"s","first",Vec::new(),Some("queue"),Some(&first));
            if entry=="direct" {
                assert_eq!(result.unwrap_err(),"chat_submission_pending");
            } else {
                assert_eq!(result.unwrap(),"queued");
                if entry=="bootstrap" {
                    proc.ready.store(true,Ordering::Relaxed);
                    start_waiting_message(&app,"s",&proc);
                } else { handle_turn_end(&app,"s",&proc,"success",None); }
            }
            assert!(proc.turn.lock().unwrap().running);
            assert!(proc.turn.lock().unwrap().started_at.is_some());
            let mut line=String::new();
            std::io::BufReader::new(&mut stdout).read_line(&mut line).unwrap();
            assert!(line.contains("first"));
            assert_eq!(crate::command_core::chat_send(&app,"s","first",Vec::new(),Some("queue"),Some(&first)).unwrap_err(),"chat_submission_pending");
            let images=vec![ChatImage { mime_type:"image/png".into(),data:"AQID".into() }];
            assert_eq!(crate::command_core::chat_send(&app,"s","next",images,Some("queue"),Some(&next)).unwrap(),"queued");
            assert_eq!(said(app.chat(),"s"),vec!["first"]);
            assert_eq!(queued(app.chat(),"s"),vec!["next"]);
            app.db().conn.lock().unwrap().execute_batch("DROP TRIGGER deny_success;").unwrap();
            handle_turn_end(&app,"s",&proc,"success",None);
            assert_eq!(said(app.chat(),"s"),vec!["first","next"]);
            assert!(queued(app.chat(),"s").is_empty());
            app.chat().stop(&app,"s").unwrap();
            let dir=app.data_dir().unwrap();drop(app);std::fs::remove_dir_all(dir).unwrap();
        }
    }

    #[test]
    fn an_old_queue_editor_cannot_mutate_a_replacement_process() {
        let app=ctx("queue-editor-replacement");
        app.db().conn.lock().unwrap().execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0); INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Recovery','claude','chat',0);").unwrap();
        let (previous,_previous_stdout)=cat_process();
        // A running turn keeps the message waiting in the queue.
        previous.turn.lock().unwrap().running=true;
        app.chat().sessions.lock().unwrap().insert("s".into(),previous.clone());
        let id=format!("msg-{}",uuid::Uuid::new_v4());
        let payload=serde_json::to_vec(&json!(["saved",[],"queue"])).unwrap();
        super::super::submissions::claim(&app.db().conn.lock().unwrap(),"s",&id,&payload).unwrap();
        app.chat().send_identified(&app,"s","saved",Vec::new(),"queue",Some(&id)).unwrap();
        let action=previous.action.lock().unwrap();
        let baseline_refs=Arc::strong_count(&previous);
        let other=app.clone(); let edit_id=id.clone();
        let (tx,rx)=mpsc::channel();
        let worker=std::thread::spawn(move || { tx.send(other.chat().queue_update(&other,"s",&edit_id,"stale edit")).unwrap(); });
        let deadline=std::time::Instant::now()+Duration::from_secs(5);
        while Arc::strong_count(&previous)==baseline_refs {
            assert!(std::time::Instant::now()<deadline,"the editor never acquired the old process");
            std::thread::sleep(Duration::from_millis(5));
        }
        let (next,_next_stdout)=cat_process();
        next.turn.lock().unwrap().waiting=previous.turn.lock().unwrap().waiting.clone();
        let replacement=previous.callbacks.write().unwrap();
        app.chat().sessions.lock().unwrap().insert("s".into(),next.clone());
        drop(replacement); drop(action);
        assert!(rx.recv_timeout(Duration::from_secs(5)).unwrap().unwrap_err().contains("agent changed"));
        assert_eq!(next.turn.lock().unwrap().waiting[0].text,"saved");
        worker.join().unwrap();
        terminate_owned(&mut previous.child.lock().unwrap());
        app.chat().stop(&app,"s").unwrap();
    }

    #[test]
    fn engine_switch_serializes_a_delayed_chat_start() {
        let app=ctx("handoff-delayed-start");
        app.db().conn.lock().unwrap().execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0); INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Recovery','claude','chat',0);").unwrap();
        let guard=app.chat().engine_guard("s");
        let other=app.clone();
        let (ready_tx,ready_rx)=mpsc::channel();
        let (result_tx,result_rx)=mpsc::channel();
        let worker=std::thread::spawn(move || {
            ready_tx.send(()).unwrap();
            let result=other.chat().start(&other,"s",SessionKind::Claude,None,"missing-fixture",None,None,None,None,None,&[],false);
            result_tx.send(result).unwrap();
        });
        ready_rx.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(result_rx.recv_timeout(Duration::from_millis(100)).is_err());
        let lease=app.chat().stop_for_handoff(&app,"s").unwrap();
        crate::db::repo::set_session_engine(&app.db().conn.lock().unwrap(),"s","tui").unwrap();
        drop(lease); drop(guard);
        assert!(result_rx.recv_timeout(Duration::from_secs(5)).unwrap().unwrap_err().contains("chat view"));
        assert!(crate::command_core::chat_start(&app,"s",None,None,false).unwrap_err().contains("chat view"));
        assert!(crate::command_core::chat_send(&app,"s","stale client",Vec::new(),Some("queue"),None).unwrap_err().contains("chat view"));
        assert!(!app.chat().is_alive("s"));
        worker.join().unwrap();
        {
            let conn=app.db().conn.lock().unwrap();
            crate::db::repo::set_session_engine(&conn,"s","chat").unwrap();
            crate::db::repo::set_agent_session_id(&conn,"s","new-native",SessionKind::Claude).unwrap();
        }
        assert!(app.chat().start(&app,"s",SessionKind::Claude,None,"missing-fixture",None,None,None,None,None,&[],false).unwrap_err().contains("identity changed"));
    }

    #[cfg(unix)]
    #[test]
    fn engine_handoff_refuses_a_descendant_after_its_root_exits() {
        use std::os::unix::process::CommandExt;
        struct Group(u32);
        impl Drop for Group { fn drop(&mut self) { unsafe { libc::kill(-(self.0 as i32),libc::SIGKILL); } } }
        let app=ctx("handoff-reaped-root");
        app.db().conn.lock().unwrap().execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0); INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Recovery','claude','chat',0);").unwrap();
        let mut owner=super::super::ownership::Owner::acquire(&app,"s",None).unwrap();
        let mut command=std::process::Command::new("sh");
        command.args(["-c","sleep 30 & echo ready; read finish"]).process_group(0).stdin(Stdio::piped()).stdout(Stdio::piped());
        let mut child=command.spawn().unwrap(); let _cleanup=Group(child.id());
        owner.launched(&app,"s",child.id()).unwrap();
        let mut ready=String::new(); BufReader::new(child.stdout.take().unwrap()).read_line(&mut ready).unwrap();
        assert_eq!(ready.trim(),"ready");
        child.stdin.take().unwrap().write_all(b"finish\n").unwrap(); child.wait().unwrap();
        let proc=inert_process(SessionKind::Claude);
        *proc.child.lock().unwrap()=child;
        *proc.owner.lock().unwrap()=Some(owner);
        app.chat().sessions.lock().unwrap().insert("s".into(),proc);
        assert!(crate::command_core::set_session_engine(&app,"s","tui").is_err());
        assert_eq!(crate::db::repo::get_session(&app.db().conn.lock().unwrap(),"s").unwrap().unwrap().engine,"chat");
    }

    #[cfg(unix)]
    #[test]
    #[ignore = "helper spawned by detached_background_work_does_not_keep_conversation_ownership_after_agent_exits"]
    fn detached_sleeper_helper() {
        unsafe { libc::setsid(); }
        println!("DETACHED_PID={}", std::process::id());
        let _ = std::io::stdout().flush();
        std::thread::sleep(Duration::from_secs(30));
    }

    #[cfg(unix)]
    #[test]
    fn detached_background_work_does_not_keep_conversation_ownership_after_agent_exits() {
        use std::os::unix::process::CommandExt;
        struct Group(u32);
        impl Drop for Group { fn drop(&mut self) { unsafe { libc::kill(-(self.0 as i32),libc::SIGKILL); } } }
        struct Detached(Option<u32>);
        impl Drop for Detached {
            fn drop(&mut self) {
                if let Some(pid)=self.0 { unsafe { libc::kill(pid as i32,libc::SIGKILL); } }
            }
        }
        let app=ctx("detached-bg-release");
        let native_id=format!("detached-test-{}",uuid::Uuid::new_v4());
        {
            let conn=app.db().conn.lock().unwrap();
            conn.execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0);").unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,engine,agent_session_id,created_at) VALUES ('s','p','Recovery','antigravity','chat',?1,0)",[&native_id]).unwrap();
        }
        let mut owner=super::super::ownership::Owner::acquire(&app,"s",Some(format!("antigravity:{native_id}"))).unwrap();
        let mut command=std::process::Command::new("sh");
        command.args([
            "-c",
            r#""$VLX_TEST_EXE" --exact agent::chat::engine::tests::detached_sleeper_helper --ignored --nocapture </dev/null & read finish"#,
        ])
        .env("VLX_TEST_EXE",std::env::current_exe().unwrap())
        .process_group(0)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped());
        let mut child=command.spawn().unwrap();
        let _group=Group(child.id());
        let mut detached=Detached(None);
        owner.launched(&app,"s",child.id()).unwrap();
        let mut reader=BufReader::new(child.stdout.take().unwrap());
        let mut line=String::new();
        while reader.read_line(&mut line).unwrap()>0 {
            if let Some(pid)=line.trim().strip_prefix("DETACHED_PID=").and_then(|v|v.parse::<u32>().ok()) {
                detached.0=Some(pid);
                break;
            }
            line.clear();
        }
        let detached_pid=detached.0.expect("detached helper did not report its PID");
        child.stdin.take().unwrap().write_all(b"finish\n").unwrap();
        child.wait().unwrap();
        owner.retire(&app,"s");
        drop(owner);
        assert_eq!(unsafe { libc::kill(detached_pid as i32,0) },0,"detached background process should still be running");
        drop(super::super::ownership::idle_guard(&app,"s").unwrap());
        let reacquired=super::super::ownership::Owner::acquire(&app,"s",Some(format!("antigravity:{native_id}"))).unwrap();
        reacquired.retire(&app,"s");
    }

    #[cfg(unix)]
    #[test]
    fn a_reused_child_pid_that_leads_an_unrelated_group_does_not_block_the_conversation() {
        use std::os::unix::process::CommandExt;
        struct Group(u32);
        impl Drop for Group { fn drop(&mut self) { unsafe { libc::kill(-(self.0 as i32),libc::SIGKILL); } } }
        let app=ctx("reused-child-pid");
        app.db().conn.lock().unwrap().execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0); INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Recovery','claude','chat',0);").unwrap();
        // An unrelated process now holds the recorded child PID and leads a group with that ID.
        let mut unrelated=std::process::Command::new("sleep").arg("30").process_group(0).spawn().unwrap();
        let _cleanup=Group(unrelated.id());
        app.db().conn.lock().unwrap().execute("INSERT INTO chat_process_owners(session_id,token,host_pid,host_birth,child_pid,child_birth) VALUES ('s','stale',?1,1,?2,1)",
            rusqlite::params![std::process::id(),unrelated.id()]).unwrap();
        drop(super::super::ownership::idle_guard(&app,"s").unwrap());
        let left: i64=app.db().conn.lock().unwrap().query_row("SELECT COUNT(*) FROM chat_process_owners WHERE session_id='s'",[],|r|r.get(0)).unwrap();
        assert_eq!(left,0);
        app.db().conn.lock().unwrap().execute("INSERT INTO chat_process_owners(session_id,token,host_pid,host_birth,child_pid,child_birth) VALUES ('s','stale',?1,1,?2,1)",
            rusqlite::params![std::process::id(),unrelated.id()]).unwrap();
        assert!(super::super::ownership::Owner::acquire(&app,"s",None).is_ok());
        unrelated.kill().unwrap(); unrelated.wait().unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn lingering_previous_process_reports_alive_and_chat_stop_terminates_it_across_agents() {
        use std::os::unix::process::CommandExt;
        struct Group(u32);
        impl Drop for Group { fn drop(&mut self) { unsafe { libc::kill(-(self.0 as i32),libc::SIGKILL); } } }

        let _state_guard = crate::session_state::test_lock();
        for (kind, mode) in [
            (SessionKind::Claude, "orphan_group"),
            (SessionKind::Codex, "live_leader"),
            (SessionKind::Antigravity, "orphan_group"),
        ] {
            let tag = format!("lingering-{}-{mode}", kind.as_str());
            let sid = format!("sid-{tag}");
            let native_id = format!("native-{tag}-{}", uuid::Uuid::new_v4());
            let app = ctx(&tag);
            #[allow(irrefutable_let_patterns)]
            if let AppCtx::Headless(host) = &app {
                host.set_hooks(crate::agent::server::HookServer { port: 0, token: "fixture".into() });
            }
            {
                let conn = app.db().conn.lock().unwrap();
                conn.execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0);").unwrap();
                conn.execute(
                    "INSERT INTO sessions(id,project_id,name,kind,engine,agent_session_id,created_at) VALUES (?1,'p','Recovery',?2,'chat',?3,0)",
                    rusqlite::params![sid, kind.as_str(), native_id],
                ).unwrap();
            }
            let native_key = format!("{}:{native_id}", kind.as_str());
            let mut owner = super::super::ownership::Owner::acquire(&app, &sid, Some(native_key.clone())).unwrap();
            let mut command = std::process::Command::new("sh");
            command.args(["-c", "sleep 30 & echo ready; read finish"])
                .process_group(0)
                .stdin(Stdio::piped())
                .stdout(Stdio::piped());
            let mut child = command.spawn().unwrap();
            let group_id = child.id();
            let _cleanup = Group(group_id);
            owner.launched(&app, &sid, group_id).unwrap();
            let mut ready = String::new();
            BufReader::new(child.stdout.take().unwrap()).read_line(&mut ready).unwrap();
            assert_eq!(ready.trim(), "ready");

            if mode == "orphan_group" {
                child.stdin.take().unwrap().write_all(b"finish\n").unwrap();
                child.wait().unwrap();
            }
            assert!(!owner.retire(&app, &sid), "unretired process group must keep ownership active");
            assert!(app.chat().stop_previous_process(&app, &sid).is_err());
            assert!(owner.has_live_child());
            drop(owner);

            // Reconnect/startup state discovery reports `alive = true` so `Kill Process` is offered.
            let initial_states = crate::command_core::session_states(&app).unwrap();
            assert!(initial_states[&sid].alive, "lingering {} ({mode}) must report alive", kind.as_str());

            // Starting a new agent while the previous process/group is still running fails and keeps `alive = true`.
            crate::session_state::set_alive(&app, &sid, false);
            let err = app.chat().start(&app, &sid, kind, None, "true", Some(&native_id), None, None, None, None, &[], false)
                .expect_err("lingering previous process must block starting a second writer");
            assert!(err.contains("The previous agent"), "unexpected error: {err}");
            assert!(crate::session_state::snapshot()[&sid].alive, "failed start must restore alive=true");

            // Explicit `chat_stop` (`Kill Process`) terminates the verified process/group and retires ownership.
            // Keep stdin open across `child.wait()` in `live_leader` mode so the leader remains alive until
            // `chat_stop` actually kills it instead of exiting immediately on EOF.
            let _keep_stdin = if mode == "live_leader" { child.stdin.take() } else { None };
            let stop_thread = if mode == "live_leader" {
                Some(std::thread::spawn(move || { let _ = child.wait(); }))
            } else {
                None
            };
            if kind == SessionKind::Claude {
                app.chat().stop_previous_process(&app, &sid).unwrap();
            } else {
                crate::command_core::chat_stop(&app, &sid).unwrap();
            }
            drop(_keep_stdin);
            if let Some(handle) = stop_thread { handle.join().unwrap(); }

            assert!(!crate::session_state::snapshot()[&sid].alive, "chat_stop must clear alive");
            assert!(!app.chat().has_process(&app, &sid));
            let reacquired = super::super::ownership::Owner::acquire(&app, &sid, Some(native_key)).unwrap();
            assert!(reacquired.retire(&app, &sid));
        }
    }

    #[cfg(unix)]
    #[test]
    fn chat_stop_never_kills_an_unrelated_process_that_reused_a_stale_pid() {
        use std::os::unix::process::CommandExt;
        struct Group(u32);
        impl Drop for Group { fn drop(&mut self) { unsafe { libc::kill(-(self.0 as i32),libc::SIGKILL); } } }

        let _state_guard = crate::session_state::test_lock();
        let sid = "sid-reused-pid-safe-stop";
        let app = ctx("reused-pid-safe-stop");
        app.db().conn.lock().unwrap().execute_batch(
            "INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0);
             INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('sid-reused-pid-safe-stop','p','Recovery','antigravity','chat',0);"
        ).unwrap();
        let mut unrelated = std::process::Command::new("sleep").arg("30").process_group(0).spawn().unwrap();
        let _cleanup = Group(unrelated.id());
        app.db().conn.lock().unwrap().execute(
            "INSERT INTO chat_process_owners(session_id,token,host_pid,host_birth,child_pid,child_birth) VALUES (?1,'stale',?2,1,?3,1)",
            rusqlite::params![sid, std::process::id(), unrelated.id()],
        ).unwrap();

        assert!(!app.chat().has_process(&app, sid));
        crate::command_core::chat_stop(&app, sid).unwrap();
        assert!(unrelated.try_wait().unwrap().is_none(), "unrelated process with reused PID must not be killed");
        unrelated.kill().unwrap();
        unrelated.wait().unwrap();
    }

    #[test]
    fn application_shutdown_stops_agents_and_rejects_new_work() {
        let app=ctx("durable-queue-shutdown");
        app.db().conn.lock().unwrap().execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0); INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Recovery','claude','chat',0);").unwrap();
        let (proc,_stdout)=cat_process();
        proc.turn.lock().unwrap().running=true;
        app.chat().sessions.lock().unwrap().insert("s".into(),proc.clone());
        let id=format!("msg-{}",uuid::Uuid::new_v4());
        let images=vec![ChatImage { mime_type:"image/png".into(),data:"AQID".into() }];
        let payload=serde_json::to_vec(&json!(["after restart",images,"queue"])).unwrap();
        super::super::submissions::claim(&app.db().conn.lock().unwrap(),"s",&id,&payload).unwrap();
        app.chat().send_identified(&app,"s","after restart",images,"queue",Some(&id)).unwrap();
        app.chat().shutdown(&app);
        assert!(!app.chat().is_alive("s"));
        assert!(proc.child.lock().unwrap().try_wait().unwrap().is_some());
        assert!(app.chat().start(&app,"s",SessionKind::Claude,None,"missing-fixture",None,None,None,None,None,&[],false).unwrap_err().contains("shutting down"));
        assert!(app.chat().send(&app,"s","too late",Vec::new(),"queue").unwrap_err().contains("shutting down"));
    }

    #[test]
    fn codex_missing_rollout_never_replaces_a_delivered_or_unresolved_thread() {
        for (tag,outcome) in [("legacy-pending",None),("legacy-blocked",Some(Ok("blocked".into()))),("legacy-opaque",Some(Err("chat_submission_pending".into())))] {
            let app=ctx(tag);
            app.db().conn.lock().unwrap().execute_batch("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0); INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Recovery','codex','chat',0);").unwrap();
            let id=format!("msg-{}",uuid::Uuid::new_v4());
            let conn=app.db().conn.lock().unwrap();
            super::super::submissions::claim(&conn,"s",&id,&serde_json::to_vec(&json!(["previous",[],"queue"])).unwrap()).unwrap();
            if let Some(outcome)=outcome { super::super::submissions::finish(&conn,"s",&id,&outcome).unwrap(); }
            drop(conn);
            let proc=inert_process(SessionKind::Codex);
            *proc.agent_session_id.lock().unwrap()=Some("original-thread".into());
            proc.pending.lock().unwrap().insert("resume".into(),"thread_resume");
            app.chat().sessions.lock().unwrap().insert("s".into(),proc.clone());
            handle_codex_line(&app,"s",&proc,&json!({"id":"resume","error":{"message":"no rollout found"}}).to_string());
            assert_eq!(proc.agent_session_id.lock().unwrap().as_deref(),Some("original-thread"),"{tag}");
            assert!(!proc.identity_checked.load(Ordering::Relaxed));
            proc.child.lock().unwrap().wait().unwrap();
        }
    }

    /// A message dropped while it waited is never said.
    #[test]
    fn a_removed_message_is_never_sent() {
        let app = ctx("remove");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "regretted", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "kept", Vec::new(), "queue").unwrap();
        let id = m.snapshot("s").queue[0].id.clone();
        m.queue_remove(&app, "s", &id).unwrap();
        assert_eq!(queued(&m, "s"), vec!["kept"]);
        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s"), vec!["first", "kept"]);
    }

    /// A message rewritten while it waited goes out as rewritten.
    #[test]
    fn an_edited_message_is_sent_as_edited() {
        let app = ctx("edit");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "draft", Vec::new(), "queue").unwrap();
        let id = m.snapshot("s").queue[0].id.clone();
        m.queue_update(&app, "s", &id, "the real question").unwrap();
        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s"), vec!["first", "the real question"]);
    }

    #[test]
    fn delayed_queue_edits_cannot_replace_recorded_shell_facts() {
        let app = ctx("edit-shell-context");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        let text = super::super::shell::build_context(&super::super::shell::ShellContext {
            command: "printf '€'".into(), stderr: "Exit code 7".into(), exit_code: Some(0), ..Default::default()
        });
        m.send(&app, "s", &text, Vec::new(), "queue").unwrap();
        let id = m.snapshot("s").queue[0].id.clone();
        for stale in ["stale client edit", ""] {
            m.queue_update(&app, "s", &id, stale).unwrap();
            assert_eq!(queued(&m, "s"), vec![text.clone()]);
        }
        finish_turn(&m, &app, "s", "success");
        assert!(matches!(&m.snapshot("s").rows[1], ChatRow::Shell { source_text, stderr, exit_code: Some(0), .. }
            if source_text == &text && stderr == "Exit code 7"));
    }

    // ── Attached images ──

    fn png(data: &str) -> ChatImage {
        ChatImage { mime_type: "image/png".into(), data: data.into() }
    }

    /// Images of every user row, in order — what was actually handed over with each message.
    fn shown(manager: &ChatManager, session_id: &str) -> Vec<Vec<String>> {
        manager
            .snapshot(session_id)
            .rows
            .into_iter()
            .filter_map(|row| match row {
                ChatRow::User { images, .. } => {
                    Some(images.into_iter().map(|i| i.data).collect())
                }
                _ => None,
            })
            .collect()
    }

    /// A picture sent with a message stays on its row, so the bubble can show what was handed over.
    #[test]
    fn an_image_sent_now_lands_on_the_message_it_came_with() {
        let app = ctx("image-now");
        let m = manager_with_session("s");
        m.send(&app, "s", "what is this", vec![png("AAAA")], "queue").unwrap();
        assert_eq!(said(&m, "s"), vec!["what is this"]);
        assert_eq!(shown(&m, "s"), vec![vec!["AAAA".to_string()]]);
    }

    /// A picture attached to a message typed mid-turn waits with it and goes out with it, not before.
    #[test]
    fn an_image_waits_with_the_message_it_belongs_to() {
        let app = ctx("image-queue");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "and this one", vec![png("BBBB"), png("CCCC")], "queue").unwrap();
        assert_eq!(shown(&m, "s"), vec![Vec::<String>::new()], "nothing shown yet but the first message");
        assert_eq!(m.snapshot("s").queue[0].images.len(), 2);
        finish_turn(&m, &app, "s", "success");
        assert_eq!(
            shown(&m, "s"),
            vec![Vec::<String>::new(), vec!["BBBB".to_string(), "CCCC".to_string()]]
        );
    }

    /// Rewriting the words of a waiting message keeps its pictures: the edit is of the caption, and
    /// losing the image it was written about would leave a question with nothing to answer.
    #[test]
    fn rewriting_a_waiting_message_keeps_its_images() {
        let app = ctx("image-edit");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "draft", vec![png("DDDD")], "queue").unwrap();
        let id = m.snapshot("s").queue[0].id.clone();
        m.queue_update(&app, "s", &id, "what is in this image").unwrap();
        finish_turn(&m, &app, "s", "success");
        assert_eq!(said(&m, "s"), vec!["first", "what is in this image"]);
        assert_eq!(shown(&m, "s")[1], vec!["DDDD".to_string()]);
    }

    /// Only changed rows are sent, and each is sent once however many times it changed.
    #[test]
    fn flush_reports_each_changed_row_once() {
        let mut timeline = Timeline::default();
        timeline.upsert(ChatRow::Assistant {
            id: "a".into(), text: "1".into(), streaming: true, at: None, model: None, duration_ms: None,
        });
        timeline.upsert(ChatRow::Assistant {
            id: "a".into(), text: "12".into(), streaming: true, at: None, model: None, duration_ms: None,
        });
        timeline.upsert(ChatRow::User { id: "u".into(), text: "hi".into(), images: Vec::new(), at: None });
        let dirty = timeline.take_dirty();
        assert_eq!(dirty.len(), 2);
        assert!(matches!(&dirty[0], ChatRow::Assistant { text, .. } if text == "12"));
        assert!(timeline.take_dirty().is_empty(), "a second flush has nothing to send");
    }

    #[test]
    fn a_turn_duration_belongs_only_to_its_last_answer() {
        let mut timeline = Timeline::default();
        timeline.upsert(ChatRow::User {
            id: "u1".into(), text: "question".into(), images: Vec::new(), at: Some(1_000),
        });
        timeline.upsert(ChatRow::Assistant {
            id: "a1".into(), text: "before the tool".into(), streaming: false, at: Some(2_000), model: None, duration_ms: None,
        });
        timeline.upsert(ChatRow::Assistant {
            id: "a2".into(), text: "final answer".into(), streaming: false, at: Some(3_000), model: None, duration_ms: None,
        });
        timeline.finish_latest_turn(78_123);

        assert!(matches!(&timeline.rows[1], ChatRow::Assistant { duration_ms: None, .. }));
        assert!(matches!(&timeline.rows[2], ChatRow::Assistant { duration_ms: Some(78_123), .. }));
        assert!(timeline.take_dirty().iter().any(|row| row.id() == "a2"));
    }

    #[test]
    fn steering_keeps_the_original_turn_clock() {
        let app = ctx("steer-clock");
        let manager = manager_with_session("s");
        manager.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        let proc = manager.get("s").unwrap();
        proc.turn.lock().unwrap().started_at = Some(123);

        assert_eq!(manager.send(&app, "s", "clarification", Vec::new(), "steer").unwrap(), "steered");
        assert_eq!(manager.snapshot("s").turn_started_at, Some(123));
    }

    #[test]
    fn completed_duration_is_fixed_and_a_queued_turn_gets_a_new_clock() {
        let app = ctx("duration-queue");
        let manager = manager_with_session("s");
        manager.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        let proc = manager.get("s").unwrap();
        assert!(manager.snapshot("s").turn_started_at.is_some());
        proc.timeline.lock().unwrap().upsert(ChatRow::Assistant {
            id: "a1".into(), text: "done".into(), streaming: false, at: Some(2_000), model: None, duration_ms: None,
        });
        manager.send(&app, "s", "second", Vec::new(), "queue").unwrap();

        handle_turn_end(&app, "s", &proc, "success", Some(78_123));
        let snapshot = manager.snapshot("s");
        assert!(snapshot.turn_started_at.is_some(), "the queued turn starts its own live clock");
        assert!(matches!(
            snapshot.rows.iter().find(|row| row.id() == "a1"),
            Some(ChatRow::Assistant { duration_ms: Some(78_123), .. })
        ));

        handle_turn_end(&app, "s", &proc, "success", None);
        assert_eq!(manager.snapshot("s").turn_started_at, None, "an idle session has no live clock");
    }

    #[test]
    fn a_failed_queued_dispatch_stops_the_live_clock() {
        let app = ctx("duration-queue-failure");
        let events = Arc::new(Mutex::new(Vec::<Value>::new()));
        let captured = events.clone();
        app.listen(&event_name("s"), move |payload| {
            captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
        });
        let manager = manager_with_session("s");
        manager.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        manager.send(&app, "s", "second", Vec::new(), "queue").unwrap();
        let proc = manager.get("s").unwrap();
        *proc.stdin.lock().unwrap() = None;

        handle_turn_end(&app, "s", &proc, "success", Some(1_000));

        assert_eq!(manager.snapshot("s").turn_started_at, None);
        assert!(events
            .lock()
            .unwrap()
            .iter()
            .any(|event| event.get("type").and_then(Value::as_str) == Some("turnCompleted")));
    }

    /// Exercise the actual Codex wire path without contacting a model or running its proposed tools.
    fn codex_permission_fixture(tag: &str) -> (AppCtx, Arc<ChatProcess>, BufReader<std::process::ChildStdout>) {
        let app = ctx(tag);
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,engine,permission_mode,created_at) VALUES ('s','p','Permissions','codex','chat','auto',0)", []).unwrap();
        }
        let (mut proc, stdout) = cat_process();
        Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Codex;
        *proc.mode.lock().unwrap() = "auto".into();
        *proc.agent_session_id.lock().unwrap() = Some("thread-permissions".into());
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());
        (app, proc, BufReader::new(stdout))
    }

    fn read_codex_request(reader: &mut BufReader<std::process::ChildStdout>) -> Value {
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        serde_json::from_str(&line).unwrap()
    }

    fn async_question_frame(id: &str, questions: Value) -> Value {
        json!({"method":"item/completed","params":{"threadId":"thread-permissions","turnId":"t1",
            "item":{"type":"agentMessage","id":id,"delivery":"async","phase":"final_answer",
                "text":"Open the version form?\n- Yes\n- Only upload the build","questions":questions}}})
    }

    #[test]
    fn codex_async_question_steers_on_explicit_answer_and_survives_refusal() {
        let (app, proc, mut reader) = codex_permission_fixture("async-steer");
        proc.turn.lock().unwrap().running = true;
        *proc.current_turn.lock().unwrap() = Some("t1".into());
        let frame = async_question_frame(
            "call_1",
            json!([{"title":"Open the version form?","options":["Yes","Only upload the build"]}]),
        );
        handle_codex_line(&app, "s", &proc, &frame.to_string());
        let snapshot = app.chat().snapshot("s");
        assert_eq!(snapshot.permissions.len(), 1);
        let card = &snapshot.permissions[0];
        assert_eq!(card["tool_name"], "AskUserQuestion");
        assert_eq!(card["asyncQuestion"], true);
        assert_eq!(
            card["input"]["questions"][0]["options"][1]["label"],
            "Only upload the build"
        );
        let keyed = json!({"answers":{"Open the version form?":"Only upload the build"}});
        assert_eq!(
            codex::async_answer(card, Some(&keyed)).unwrap().as_deref(),
            Some("Only upload the build")
        );
        let args = json!({"sessionId":"s","requestId":card["id"],"allow":true,"questionAnswers":[{"selected":[1]}]});
        let responder = proc.clone();
        let ctx = app.clone();
        let worker = std::thread::spawn(move || {
            for attempt in 0..2 {
                let request = read_codex_request(&mut reader);
                assert_eq!(request["method"], "turn/steer");
                assert_eq!(request["params"]["expectedTurnId"], "t1");
                assert_eq!(request["params"]["input"][0]["text"], "Only upload the build");
                let reply = if attempt == 0 {
                    json!({"id":request["id"],"error":{"code":-32600,"message":"steer refused"}})
                } else {
                    json!({"id":request["id"],"result":{"turnId":"t1"}})
                };
                handle_codex_line(&ctx, "s", &responder, &reply.to_string());
            }
        });
        let submit = || {
            crate::web::dispatch::dispatch(
                &app,
                "chat_permission",
                &args,
                "test",
                crate::web::dispatch::CallOrigin::Local,
            )
        };
        let error = submit().unwrap_err();
        assert!(error.contains("steer refused"), "{error}");
        assert_eq!(app.chat().snapshot("s").permissions.len(), 1);
        submit().unwrap();
        worker.join().unwrap();
        assert!(submit().is_err());
        assert!(app.chat().snapshot("s").permissions.is_empty());
        assert_eq!(said(app.chat(), "s"), vec!["Only upload the build"]);
        assert!(proc.turn.lock().unwrap().running);
        *proc.stdin.lock().unwrap() = None;
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_async_question_after_completion_starts_a_turn_with_numbered_answers() {
        let (app, proc, mut reader) = codex_permission_fixture("async-idle");
        proc.turn.lock().unwrap().running = true;
        let frame = async_question_frame(
            "call_2",
            json!([
                {"title":"First?","options":null}, {"title":"Second?"}, {"title":"Third?","options":["A","B"]}
            ]),
        );
        handle_codex_line(&app, "s", &proc, &frame.to_string());
        handle_codex_notification(
            &app,
            "s",
            &proc,
            "turn/completed",
            json!({"turn":{"status":"completed"}}),
        );
        assert_eq!(codex::question_state(&proc, false), AgentState::Asking);
        assert_eq!(steer_receipt(&proc), "steered");
        let card = &app.chat().snapshot("s").permissions[0];
        let shared_omitted = json!({"answers":{"First?":"Custom reply","Third?":"A"}});
        assert_eq!(
            codex::async_answer(card, Some(&shared_omitted)).unwrap().as_deref(),
            Some("1. Custom reply\n3. A")
        );
        let shared_null = json!({"answers":{"First?":"Custom reply","Second?":null,"Third?":"A"}});
        assert_eq!(
            codex::async_answer(card, Some(&shared_null)).unwrap().as_deref(),
            Some("1. Custom reply\n3. A")
        );
        let latest_state = Arc::new(Mutex::new(None::<String>));
        let captured_state = latest_state.clone();
        app.listen(&StatusSignal::event_name("s"), move |payload| {
            let value: Value = serde_json::from_str(payload).unwrap();
            if let Some(state) = value.get("state").and_then(Value::as_str) {
                *captured_state.lock().unwrap() = Some(state.to_string());
            }
        });
        let second_frame = async_question_frame("call_2b", json!([{"title":"Keep asking?"}]));
        handle_codex_line(&app, "s", &proc, &second_frame.to_string());
        assert_eq!(latest_state.lock().unwrap().as_deref(), Some("asking"));
        *proc.agent_session_id.lock().unwrap() = None;
        let answer = json!([{"text":"Custom reply"},{"skipped":true},{"selected":[0]}]);
        assert!(crate::agent::translation::answer_question(&app, "s", "codex-async:call_2", &answer, false).is_err());
        assert_eq!(latest_state.lock().unwrap().as_deref(), Some("asking"));
        *proc.agent_session_id.lock().unwrap() = Some("thread-permissions".into());
        crate::agent::translation::answer_question(&app, "s", "codex-async:call_2", &answer, false).unwrap();
        let wire = read_codex_request(&mut reader);
        assert_eq!(wire["method"], "turn/start");
        assert_eq!(wire["params"]["threadId"], "thread-permissions");
        assert_eq!(wire["params"]["input"][0]["text"], "1. Custom reply\n3. A");
        handle_codex_notification(&app, "s", &proc, "turn/started", json!({"turn":{"id":"t2"}}));
        assert_eq!(latest_state.lock().unwrap().as_deref(), Some("asking"));
        app.chat().respond_permission(&app, "s", "codex-async:call_2b", false, None, None, None).unwrap();
        assert_eq!(latest_state.lock().unwrap().as_deref(), Some("working"));
        assert!(app.chat().snapshot("s").permissions.is_empty());
        *proc.stdin.lock().unwrap() = None;
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_async_question_dismissal_sends_nothing_and_ignores_plain_messages() {
        let (app, proc, mut reader) = codex_permission_fixture("async-dismiss");
        for questions in [
            Value::Null,
            json!([]),
            json!([{"title":"  "}]),
            json!([{"title":"A","options":[2]}]),
        ] {
            let frame = async_question_frame("notice", questions);
            handle_codex_line(&app, "s", &proc, &frame.to_string());
        }
        let mut frame = async_question_frame("call_3", json!([{"title":"Confirm?"}]));
        frame["params"]["threadId"] = json!("child");
        handle_codex_line(&app, "s", &proc, &frame.to_string());
        assert!(app.chat().snapshot("s").permissions.is_empty());
        frame["params"]["threadId"] = json!("thread-permissions");
        handle_codex_line(&app, "s", &proc, &frame.to_string());
        app.chat()
            .respond_permission(&app, "s", "codex-async:call_3", false, None, None, None)
            .unwrap();
        assert!(app.chat().snapshot("s").permissions.is_empty());
        assert!(!proc.turn.lock().unwrap().running);
        *proc.stdin.lock().unwrap() = None;
        proc.child.lock().unwrap().wait().unwrap();
        assert_eq!(reader.read_line(&mut String::new()).unwrap(), 0);
    }

    #[test]
    fn prompt_suggestions_claude_frames_are_not_timeline_rows() {
        let (app, proc, _reader) = claude_auth_fixture("native-prediction");
        let line = r#"{"type":"prompt_suggestion","suggestion":"Write the tests","session_id":"claude-original"}"#;
        assert!(matches!(protocol::parse_line(line), Incoming::PromptSuggestion(text) if text == "Write the tests"));
        handle_line(&app, "s", &proc, line);
        assert!(app.chat().snapshot("s").prompt_suggestion.is_none());
        proc.turn.lock().unwrap().running = true;
        handle_turn_end(&app, "s", &proc, "success", None);
        handle_line(&app, "s", &proc, line);
        let snapshot = app.chat().snapshot("s");
        assert_eq!(snapshot.prompt_suggestion.as_deref(), Some("Write the tests"));
        assert_eq!(snapshot.rows.len(), 1);
    }

    #[test]
    fn claude_question_translation_preserves_wire_identity_and_rejects_late_answers() {
        use crate::agent::translation;
        use std::time::Instant;
        let app=ctx("claude-question-translation");
        {
            let conn=app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)",[]).unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s','p','Questions','claude','chat',0)",[]).unwrap();
        }
        let (proc,stdout)=cat_process();app.chat().sessions.lock().unwrap().insert("s".into(),proc.clone());
        let mut reader=BufReader::new(stdout);
        let server=tiny_http::Server::http("127.0.0.1:0").unwrap();
        let url=format!("http://{}/v1",server.server_addr());
        let service=translation::dispatch(&app,"translation_service_save",&json!({"service":{"name":"fixture","baseUrl":url,"model":"fixture"}}),true).unwrap();
        translation::dispatch(&app,"translation_save",&json!({"config":{"engine":"api","serviceId":service}}),true).unwrap();
        translation::dispatch(&app,"translation_enable",&json!({"enabled":true}),true).unwrap();
        let prefs=json!({"outgoing":true,"replies":true,"source":"en","target":"de","replySource":"en","replyTarget":"de","display":"immersive","repliesSince":0});
        translation::dispatch(&app,"translation_session_save",&json!({"sessionId":"s","preferences":prefs}),true).unwrap();
        let worker=std::thread::spawn(move || {
            for index in 0..4 {
                let mut req=server.recv_timeout(Duration::from_secs(10)).unwrap().unwrap();
                let mut body=String::new();req.as_reader().read_to_string(&mut body).unwrap();
                let body:Value=serde_json::from_str(&body).unwrap();
                let prompt=body["messages"][0]["content"].as_str().unwrap();
                let lines:Vec<String>=serde_json::from_str(prompt.split("INPUT JSON:\n").nth(1).unwrap()).unwrap();
                if index>0 {assert_eq!(lines.len(),1);}
                let content=json!({"sourceLanguage":"en","lines":lines.iter().map(|s|s.replace("Hello","Hallo")).collect::<Vec<_>>()});
                req.respond(tiny_http::Response::from_string(json!({"choices":[{"message":{"content":content.to_string()}}]}).to_string())).unwrap();
            }
        });
        let input=json!({"metadata":{"source":"fixture"},"questions":[{"header":"Hello","question":"Hello plan?","options":[{"label":"Original option","description":"Hello install.sh"}],"multiSelect":false}]});
        let request=json!({"id":"ask","tool_name":"AskUserQuestion","input":input});
        proc.permissions.lock().unwrap().insert("ask".into(),request.clone());
        // With automatic reply translation off, only an explicit request from the card translates the question.
        let manual_prefs=json!({"outgoing":true,"replies":false,"source":"en","target":"de","replySource":"en","replyTarget":"de","display":"immersive","repliesSince":0});
        translation::dispatch(&app,"translation_session_save",&json!({"sessionId":"s","preferences":manual_prefs}),true).unwrap();
        assert_eq!(translation::dispatch(&app,"translation_question",&json!({"sessionId":"s","requestId":"ask"}),false).unwrap_err(),"translation:disabled");
        let display=translation::dispatch(&app,"translation_question",&json!({"sessionId":"s","requestId":"ask","manual":true}),false).unwrap();
        translation::dispatch(&app,"translation_session_save",&json!({"sessionId":"s","preferences":prefs}),true).unwrap();
        assert_eq!(display["input"]["questions"][0]["question"],"Hallo plan?");
        assert_eq!(display["originalInput"],input);
        assert_eq!(translation::dispatch(&app,"translation_question",&json!({"sessionId":"s","requestId":"ask"}),false).unwrap()["input"],display["input"]);
        let args=json!({"sessionId":"s","requestId":"ask","allow":true,"questionAnswers":[{"selected":[0],"text":""}]});
        crate::web::dispatch::dispatch(&app,"chat_permission",&args,"test",crate::web::dispatch::CallOrigin::Local).unwrap();
        let wire=read_codex_request(&mut reader);
        assert_eq!(wire["response"]["request_id"],"ask");
        assert_eq!(wire["response"]["response"]["updatedInput"]["questions"],input["questions"]);
        assert_eq!(wire["response"]["response"]["updatedInput"]["answers"],json!({"Hello plan?":"Original option"}));
        assert!(translation::answer_question(&app,"s","ask",&json!([{"text":"late"}]),false).is_err());
        for (index,change) in ["none","language","resolved"].iter().enumerate() {
            proc.permissions.lock().unwrap().insert("ask".into(),request.clone());
            let text=format!("Hello typed {index}");
            if *change=="none" {
                translation::answer_question(&app,"s","ask",&json!([{"text":text}]),false).unwrap();
                assert_eq!(read_codex_request(&mut reader)["response"]["response"]["updatedInput"]["answers"]["Hello plan?"],"Hallo typed 0");
            } else {
                // Change authoritative state before the completion guard, using the shared gate.
                let gate=translation::GATE.lock().unwrap();let app2=app.clone();
                let task=std::thread::spawn(move ||translation::answer_question(&app2,"s","ask",&json!([{"text":text}]),false));
                let deadline=Instant::now()+Duration::from_secs(5);
                while app.db().conn.lock().unwrap().query_row("SELECT COUNT(*) FROM translation_cache",[],|r|r.get::<_,u64>(0)).unwrap()<(index+2) as u64 {
                    assert!(Instant::now()<deadline);std::thread::sleep(Duration::from_millis(10));
                }
                if *change=="language" {
                    let mut changed=prefs.clone();changed["target"]=json!("fr");
                    app.db().conn.lock().unwrap().execute("UPDATE translation_preferences SET value=?1 WHERE session_id='s'",[changed.to_string()]).unwrap();
                } else {proc.permissions.lock().unwrap().remove("ask");}
                drop(gate);assert!(task.join().unwrap().is_err());
                app.db().conn.lock().unwrap().execute("UPDATE translation_preferences SET value=?1 WHERE session_id='s'",[prefs.to_string()]).unwrap();
            }
        }
        worker.join().unwrap();
        proc.permissions.lock().unwrap().insert("ask".into(),request);
        assert!(translation::answer_question(&app,"s","ask",&json!([{"text":"Unavailable service"}]),false).is_err());
        assert!(proc.permissions.lock().unwrap().contains_key("ask"));
        translation::answer_question(&app,"s","ask",&json!([{"text":"Send original"}]),true).unwrap();
        assert_eq!(read_codex_request(&mut reader)["response"]["response"]["updatedInput"]["answers"]["Hello plan?"],"Send original");
        *proc.stdin.lock().unwrap()=None;proc.child.lock().unwrap().wait().unwrap();
    }

    fn accept_codex_permission_turn(app: &AppCtx, proc: &Arc<ChatProcess>, request: &Value, turn_id: &str) {
        handle_codex_line(app, "s", proc, &json!({
            "id":request["id"], "result":{"turn":{"id":turn_id,"status":"inProgress"}}
        }).to_string());
        handle_codex_notification(app, "s", proc, "turn/started", json!({"turn":{"id":turn_id}}));
    }

    fn claude_auth_fixture(tag: &str) -> (AppCtx, Arc<ChatProcess>, BufReader<std::process::ChildStdout>) {
        let app = ctx(tag);
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,created_at) VALUES ('s','p','Auth','claude',0)", []).unwrap();
        }
        let (proc, stdout) = cat_process();
        *proc.agent_session_id.lock().unwrap() = Some("claude-original".into());
        proc.timeline.lock().unwrap().upsert(ChatRow::User { id: "history".into(), text: "Keep this conversation".into(), images: vec![], at: None });
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());
        (app, proc, BufReader::new(stdout))
    }

    fn claude_auth_answer(app: &AppCtx, proc: &Arc<ChatProcess>, request: &Value, response: Value, error: Option<&str>) {
        handle_control_response(app, "s", proc, request["request_id"].as_str().unwrap(), response, error.map(str::to_string));
    }

    fn claude_auth_urls() -> Value {
        json!({
            "manualUrl":"https://claude.ai/oauth/authorize?state=test-state&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback",
            "automaticUrl":"https://claude.ai/oauth/authorize?state=test-state&redirect_uri=http%3A%2F%2F127.0.0.1%3A43217%2Fcallback"
        })
    }

    #[test]
    fn claude_auth_validates_code_and_preserves_the_native_conversation() {
        let (app, proc, mut reader) = claude_auth_fixture("claude-auth-submit");
        let manager = app.chat();
        manager.auth_start(&app, "s", None).unwrap();
        manager.auth_start(&app, "s", None).unwrap();
        let request = read_codex_request(&mut reader);
        assert_eq!(request["request"]["subtype"], "claude_authenticate");
        assert_eq!(request["request"]["loginWithClaudeAi"], true);
        assert!(manager.send(&app, "s", "not yet", vec![], "queue").is_err());
        claude_auth_answer(&app, &proc, &request, claude_auth_urls(), None);
        let wait = read_codex_request(&mut reader);
        assert_eq!(wait["request"]["subtype"], "claude_oauth_wait_for_completion");
        let snapshot = serde_json::to_value(manager.snapshot("s")).unwrap();
        assert_eq!(snapshot["auth"]["status"], "pending");
        assert!(snapshot["auth"].get("callbackUrl").is_none());
        assert!(snapshot["auth"].get("oauthState").is_none());
        assert!(manager.auth_submit(&app, "s", "secret#wrong-state").is_err());
        assert!(manager.auth_submit(&app, "s", "secret").is_err());
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "pending");
        manager.auth_submit(&app, "s", " secret#test-state ").unwrap();
        let submit = read_codex_request(&mut reader);
        assert_eq!(submit["request"]["authorizationCode"], "secret");
        assert_eq!(submit["request"]["state"], "test-state");
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "submitting");
        assert!(manager.auth_cancel(&app, "s").is_err());
        claude_auth_answer(&app, &proc, &wait, json!({"account":{"email":"private@example.test"}}), None);
        claude_auth_answer(&app, &proc, &submit, Value::Null, Some("late error with private data"));
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "success");
        let snapshot = serde_json::to_value(manager.snapshot("s")).unwrap().to_string();
        assert!(!snapshot.contains("secret"));
        assert!(!snapshot.contains("private@example.test"));
        assert_eq!(manager.snapshot("s").agent_session_id.as_deref(), Some("claude-original"));
        assert!(snapshot.contains("Keep this conversation"));
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn claude_initial_models_reach_resting_menus_without_a_view_request() {
        let (app, proc, _reader) = claude_auth_fixture("claude-models-init");
        let id = proc.request_id("initialize");
        let response = json!({"commands":[], "models":[
            {"value":"opus","resolvedModel":"claude-test-future","displayName":"Future"}
        ]});
        handle_control_response(&app, "s", &proc, &id, response, None);
        let models = crate::agent::claude_models::list_for_bin(&proc.bin);
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
        assert!(models.iter().any(|m| m.id == "claude-test-future" && m.label == "Future"));
    }

    #[test]
    fn claude_list_models_refusal_becomes_an_update_hint() {
        let (app, proc, _reader) = claude_auth_fixture("claude-list-models-unsupported");
        let id = proc.request_id("list_models");
        handle_control_response(&app, "s", &proc, &id, Value::Null, Some("Unsupported control request subtype: list_models".into()));
        let snapshot = serde_json::to_value(app.chat().snapshot("s")).unwrap();
        assert_eq!(snapshot["listModelsUnsupported"], true);
        assert!(app.chat().live_claude_models("s").is_none());
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn claude_auth_detects_provider_errors_without_matching_conversation_text() {
        let (app, proc, mut reader) = claude_auth_fixture("claude-auth-errors");
        auth::claude::observe(&app, "s", &proc, &json!({"type":"assistant","message":{"content":[{"type":"text","text":"authentication_failed: please run /login"}]}}).to_string());
        assert!(proc.extras.lock().unwrap().auth.is_none());
        auth::claude::observe(&app, "s", &proc, &json!({"type":"result","is_error":true,"errors":["API Error: 401 authentication_error"]}).to_string());
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "required");
        assert!(auth::blocks_queue(&proc));
        auth::turn_succeeded(&app, "s", &proc);
        assert!(proc.extras.lock().unwrap().auth.is_none());
        // Valid credentials wait for background work, and the refusal names what to wait for.
        proc.turn.lock().unwrap().active_tasks.insert("task".into());
        assert!(app.chat().auth_start(&app, "s", None).unwrap_err().ends_with(": task"));
        assert!(app.chat().auth_logout(&app, "s").is_err());
        proc.turn.lock().unwrap().running = true;
        auth::claude::observe(&app, "s", &proc, &json!({"type":"assistant","error":"authentication_failed"}).to_string());
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "required");
        assert!(app.chat().auth_start(&app, "s", None).is_err());
        // Rejected credentials no longer wait for background work that cannot reach the model anyway.
        proc.turn.lock().unwrap().running = false;
        app.chat().auth_start(&app, "s", None).unwrap();
        assert_eq!(read_codex_request(&mut reader)["request"]["subtype"], "claude_authenticate");
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn claude_auth_unsupported_controls_fail_without_losing_history() {
        let (app, proc, mut reader) = claude_auth_fixture("claude-auth-unsupported");
        app.chat().auth_start(&app, "s", None).unwrap();
        let request = read_codex_request(&mut reader);
        claude_auth_answer(&app, &proc, &request, Value::Null, Some("Unknown request subtype"));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "failed");
        assert!(!proc.alive.load(Ordering::Relaxed));
        let next = inert_process(SessionKind::Claude);
        auth::claude::restore(&proc, &next);
        assert_eq!(next.timeline.lock().unwrap().rows[0].id(), "history");
        assert_eq!(next.agent_session_id.lock().unwrap().as_deref(), Some("claude-original"));
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn claude_auth_logout_releases_cached_credentials_and_restores_queued_messages() {
        let (app, proc, _reader) = claude_auth_fixture("claude-auth-logout");
        proc.turn.lock().unwrap().waiting.push(QueuedMessage { id:"queued".into(), text:"Later".into(), images:vec![] });
        // The fixture executable is `true`; this never touches the user's Claude credentials.
        app.chat().auth_logout(&app, "s").unwrap();
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "signedOut");
        assert!(!proc.alive.load(Ordering::Relaxed));
        let next = inert_process(SessionKind::Claude);
        auth::claude::restore(&proc, &next);
        assert_eq!(next.timeline.lock().unwrap().rows[0].id(), "history");
        assert_eq!(next.turn.lock().unwrap().waiting[0].text, "Later");
        assert_eq!(next.agent_session_id.lock().unwrap().as_deref(), Some("claude-original"));
        assert!(auth::blocks_queue(&next));
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn claude_auth_logout_failure_is_not_reported_as_signed_out() {
        let (app, mut proc, _reader) = claude_auth_fixture("claude-auth-logout-failed");
        app.chat().sessions.lock().unwrap().remove("s");
        Arc::get_mut(&mut proc).unwrap().bin = "false".into();
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());
        assert_eq!(app.chat().auth_logout(&app, "s"), Err("claude_auth_logout_failed".into()));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "logoutFailed");
        assert!(auth::blocks_queue(&proc));
        assert_eq!(proc.timeline.lock().unwrap().rows[0].id(), "history");
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn claude_auth_cancel_waits_for_a_native_outcome_and_success_wins_the_race() {
        for succeeded in [false, true] {
            let (app, proc, mut reader) = claude_auth_fixture(if succeeded { "claude-auth-race" } else { "claude-auth-cancel" });
            app.chat().auth_start(&app, "s", None).unwrap();
            let request = read_codex_request(&mut reader);
            app.chat().auth_cancel(&app, "s").unwrap();
            assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "canceling");
            assert!(auth::active(&proc));
            // Exercise the native completion handler without opening an OAuth listener.
            auth::claude::response(&app, "s", &proc, request["request_id"].as_str().unwrap(), Some("claude_auth_wait"),
                &json!({"account":{}}), if succeeded { None } else { Some("Authorization canceled") });
            assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, if succeeded { "success" } else { "canceled" });
            proc.child.lock().unwrap().kill().unwrap();
            proc.child.lock().unwrap().wait().unwrap();
        }
    }

    fn antigravity_auth_fixture(tag: &str, bin: &str) -> (AppCtx, Arc<ChatProcess>, BufReader<std::process::ChildStdout>) {
        let app = ctx(tag);
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,created_at) VALUES ('s','p','Antigravity','antigravity',0)", []).unwrap();
        }
        let (mut proc, stdout) = cat_process();
        {
            let inner = Arc::get_mut(&mut proc).unwrap();
            inner.kind = SessionKind::Antigravity;
            inner.bin = bin.into();
        }
        {
            let mut acp = proc.acp.lock().unwrap();
            acp.initialized = true;
            acp.auth_logout_supported = true;
        }
        *proc.agent_session_id.lock().unwrap() = Some("agy-original".into());
        proc.timeline.lock().unwrap().upsert(ChatRow::User { id: "history".into(), text: "Keep this Antigravity conversation".into(), images: vec![], at: None });
        app.chat().sessions.lock().unwrap().insert("s".into(), proc.clone());
        (app, proc, BufReader::new(stdout))
    }

    #[test]
    fn antigravity_auth_required_keeps_process_alive_and_hands_back_queued_messages() {
        let (app, proc, mut reader) = antigravity_auth_fixture("agy-auth-required", "true");
        proc.acp.lock().unwrap().initialized = false;
        proc.acp.lock().unwrap().auth_logout_supported = false;
        proc.turn.lock().unwrap().waiting.push(QueuedMessage { id: "q1".into(), text: "Pending turn".into(), images: vec![] });
        let init_id = proc.request_id("acp_initialize");
        acp::handle_line(&app, "s", &proc, &json!({
            "jsonrpc":"2.0",
            "id":init_id,
            "result":{
                "protocolVersion":1,
                "agentCapabilities":{"loadSession":true,"auth":{"logout":{}}}
            }
        }).to_string());
        assert!(proc.acp.lock().unwrap().initialized);
        assert!(proc.acp.lock().unwrap().auth_logout_supported);
        let open_req = read_codex_request(&mut reader);
        assert_eq!(open_req["method"], "session/new");
        acp::handle_line(&app, "s", &proc, &json!({
            "jsonrpc":"2.0",
            "id":open_req["id"],
            "error":{"code":-32000,"message":"Authentication required"}
        }).to_string());
        assert!(proc.alive.load(Ordering::Relaxed));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "required");
        assert!(proc.turn.lock().unwrap().waiting.is_empty());
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn antigravity_send_after_auth_required_start_failure_does_not_stick_working_or_block_auth() {
        let (app, proc, mut reader) = antigravity_auth_fixture("agy-send-after-auth-required", "true");
        proc.ready.store(false, Ordering::Relaxed);
        proc.acp.lock().unwrap().initialized = false;
        let init_id = proc.request_id("acp_initialize");
        acp::handle_line(&app, "s", &proc, &json!({
            "jsonrpc":"2.0",
            "id":init_id,
            "result":{"protocolVersion":1,"agentCapabilities":{"loadSession":true,"auth":{"logout":{}}}}
        }).to_string());
        let open_req = read_codex_request(&mut reader);
        acp::handle_line(&app, "s", &proc, &json!({
            "jsonrpc":"2.0",
            "id":open_req["id"],
            "error":{"code":-32000,"message":"Authentication required"}
        }).to_string());

        assert_eq!(
            app.chat().send(&app, "s", "Fix the gap", vec![], "queue"),
            Err("agent_sign_in_required:antigravity".into())
        );
        let snap = app.chat().snapshot("s");
        assert!(!proc.turn.lock().unwrap().running);
        assert_eq!(snap.turn_started_at, None);
        assert!(proc.acp.lock().unwrap().startup_prompt.is_none());
        assert_eq!(snap.rows.len(), 1);
        assert_eq!(snap.rows[0].id(), "history");
        assert_eq!(snap.extras.auth.unwrap().status, "required");
        // Sign-in must remain available rather than deadlocking behind a stuck startup turn.
        app.chat().auth_start(&app, "s", None).unwrap();
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn antigravity_auth_required_during_startup_prompt_clears_turn_and_unblocks_auth() {
        let (app, proc, mut reader) = antigravity_auth_fixture("agy-auth-required-startup-prompt", "true");
        proc.ready.store(false, Ordering::Relaxed);
        proc.acp.lock().unwrap().initialized = false;
        assert_eq!(app.chat().send(&app, "s", "Fix the gap", vec![], "queue").unwrap(), "sent");
        assert!(proc.turn.lock().unwrap().running);
        assert!(app.chat().snapshot("s").turn_started_at.is_some());
        assert!(proc.acp.lock().unwrap().startup_prompt.is_some());

        let init_id = proc.request_id("acp_initialize");
        acp::handle_line(&app, "s", &proc, &json!({
            "jsonrpc":"2.0",
            "id":init_id,
            "result":{"protocolVersion":1,"agentCapabilities":{"loadSession":true,"auth":{"logout":{}}}}
        }).to_string());
        let open_req = read_codex_request(&mut reader);
        acp::handle_line(&app, "s", &proc, &json!({
            "jsonrpc":"2.0",
            "id":open_req["id"],
            "error":{"code":-32000,"message":"Authentication required"}
        }).to_string());

        let snap = app.chat().snapshot("s");
        assert!(!proc.turn.lock().unwrap().running);
        assert_eq!(snap.turn_started_at, None);
        assert!(proc.acp.lock().unwrap().startup_prompt.is_none());
        assert_eq!(snap.rows.len(), 1);
        assert_eq!(snap.rows[0].id(), "history");
        assert_eq!(snap.extras.auth.unwrap().status, "required");
        app.chat().auth_start(&app, "s", None).unwrap();
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn antigravity_auth_logout_uses_acp_logout_and_restores_history() {
        let (app, proc, mut reader) = antigravity_auth_fixture("agy-auth-logout", "true");
        let app_bg = app.clone();
        let proc_bg = proc.clone();
        let responder = std::thread::spawn(move || {
            let req = read_codex_request(&mut reader);
            assert_eq!(req["method"], "logout");
            acp::handle_line(&app_bg, "s", &proc_bg, &json!({
                "jsonrpc":"2.0","id":req["id"],"result":{}
            }).to_string());
        });
        app.chat().auth_logout(&app, "s").unwrap();
        responder.join().unwrap();
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "signedOut");
        assert!(!proc.alive.load(Ordering::Relaxed));
        let next = inert_process(SessionKind::Antigravity);
        assert!(auth::antigravity::restore(&proc, &next));
        assert_eq!(next.timeline.lock().unwrap().rows[0].id(), "history");
        assert_eq!(next.agent_session_id.lock().unwrap().as_deref(), Some("agy-original"));
        assert!(auth::blocks_queue(&next));
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn antigravity_auth_logout_fails_when_server_does_not_advertise_logout() {
        let (app, proc, _reader) = antigravity_auth_fixture("agy-auth-logout-unsupported", "true");
        proc.acp.lock().unwrap().auth_logout_supported = false;
        assert_eq!(app.chat().auth_logout(&app, "s"), Err("antigravity_auth_logout_failed".into()));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "logoutFailed");
        assert!(auth::blocks_queue(&proc));
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn antigravity_auth_login_helper_handles_submit_and_cancel() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("vlx-agy-auth-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let script = dir.join("fake-agy.sh");
        let oauth_url = "https://accounts.google.com/o/oauth2/auth?client_id=test&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&state=ok";
        std::fs::write(&script, format!(
            "#!/bin/sh\nif [ \"$1\" = \"acp\" ] && [ \"$2\" = \"--login\" ]; then\n  printf '%s\\n\\n  %s\\n\\n%s\\n' 'Open this link in a browser to log in with Google:' '{oauth_url}' 'Then paste the authorization code:'\n  read code\n  if [ \"$code\" = \"valid-code\" ]; then exit 0; else exit 1; fi\nfi\nexit 1\n"
        )).unwrap();
        std::fs::set_permissions(&script, std::fs::Permissions::from_mode(0o755)).unwrap();

        let (app, proc, _reader) = antigravity_auth_fixture("agy-auth-submit", script.to_str().unwrap());
        app.chat().auth_start(&app, "s", None).unwrap();
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while std::time::Instant::now() < deadline {
            if app.chat().snapshot("s").extras.auth.as_ref().is_some_and(|a| a.status == "pending") {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        let pending = app.chat().snapshot("s").extras.auth.unwrap();
        assert_eq!(pending.status, "pending");
        assert_eq!(pending.verification_url.as_deref(), Some(oauth_url));
        assert_eq!(app.chat().auth_submit(&app, "s", "bad code"), Err("antigravity_auth_invalid_code".into()));
        app.chat().auth_submit(&app, "s", " valid-code ").unwrap();
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while std::time::Instant::now() < deadline {
            if app.chat().snapshot("s").extras.auth.as_ref().is_some_and(|a| a.status == "success") {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "success");
        assert!(!proc.alive.load(Ordering::Relaxed));
        let next = inert_process(SessionKind::Antigravity);
        assert!(auth::antigravity::restore(&proc, &next));
        assert_eq!(next.agent_session_id.lock().unwrap().as_deref(), Some("agy-original"));
        proc.child.lock().unwrap().wait().unwrap();

        // Cancel flow kills the login helper and transitions cleanly to canceled.
        let (app2, proc2, _reader2) = antigravity_auth_fixture("agy-auth-cancel", script.to_str().unwrap());
        app2.chat().auth_start(&app2, "s", None).unwrap();
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while std::time::Instant::now() < deadline {
            if app2.chat().snapshot("s").extras.auth.as_ref().is_some_and(|a| a.status == "pending") {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        app2.chat().auth_cancel(&app2, "s").unwrap();
        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        while std::time::Instant::now() < deadline {
            if app2.chat().snapshot("s").extras.auth.as_ref().is_some_and(|a| a.status == "canceled") {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        assert_eq!(app2.chat().snapshot("s").extras.auth.unwrap().status, "canceled");
        proc2.child.lock().unwrap().kill().unwrap();
        proc2.child.lock().unwrap().wait().unwrap();
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn codex_auth_login_preserves_thread_and_resumes_with_the_new_credentials() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-auth-recovery");
        let manager = app.chat();
        let original = manager.snapshot("s").agent_session_id;
        auth::require(&app, "s", &proc, &json!({"codexErrorInfo":"unauthorized","message":"refresh token was revoked"}));
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "required");
        manager.auth_start(&app, "s", None).unwrap();
        manager.auth_start(&app, "s", None).unwrap();
        let request = read_codex_request(&mut reader);
        assert_eq!(request["method"], "account/login/start");
        assert_eq!(request["params"]["type"], "chatgptDeviceCode");
        assert!(manager.send(&app, "s", "not yet", vec![], "queue").is_err());
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"result":{
            "type":"chatgptDeviceCode","loginId":"login-1","verificationUrl":"https://auth.openai.com/codex/device","userCode":"ABCD-1234"
        }}).to_string());
        let snapshot = serde_json::to_value(manager.snapshot("s")).unwrap();
        assert_eq!(snapshot["auth"]["status"], "pending");
        assert_eq!(snapshot["auth"]["userCode"], "ABCD-1234");
        assert!(snapshot["auth"].get("loginId").is_none());
        manager.detach(&app, "s");
        assert!(manager.is_alive("s"));
        manager.attach("s");
        handle_codex_notification(&app, "s", &proc, "account/login/completed", json!({"loginId":"unrelated","success":true}));
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "pending");
        handle_codex_notification(&app, "s", &proc, "account/login/completed", json!({"loginId":"login-1","success":true}));
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "success");
        assert!(manager.snapshot("s").extras.auth.unwrap().user_code.is_none());
        assert_eq!(manager.snapshot("s").agent_session_id, original);
        manager.send(&app, "s", "continue", vec![], "queue").unwrap();
        let next = read_codex_request(&mut reader);
        assert_eq!(next["method"], "turn/start");
        assert_eq!(next["params"]["threadId"], original.unwrap());
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_auth_cancels_late_login_responses_and_rejects_invalid_destinations() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-auth-cancel");
        let manager = app.chat();
        manager.auth_start(&app, "s", None).unwrap();
        let request = read_codex_request(&mut reader);
        manager.auth_cancel(&app, "s").unwrap();
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"result":{
            "type":"chatgptDeviceCode","loginId":"late","verificationUrl":"https://auth.openai.com/codex/device","userCode":"ABCD-1234"
        }}).to_string());
        let cancel = read_codex_request(&mut reader);
        assert_eq!(cancel["method"], "account/login/cancel");
        assert_eq!(cancel["params"]["loginId"], "late");
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "canceled");
        manager.auth_start(&app, "s", None).unwrap();
        let request = read_codex_request(&mut reader);
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"result":{
            "type":"chatgptDeviceCode","loginId":"unsafe","verificationUrl":"javascript:alert(1)","userCode":"ABCD-1234"
        }}).to_string());
        assert_eq!(manager.snapshot("s").extras.auth.unwrap().status, "failed");
        assert!(manager.snapshot("s").extras.auth.unwrap().verification_url.is_none());
        assert_eq!(read_codex_request(&mut reader)["method"], "account/login/cancel");
        assert!(!auth::is_auth_error(&json!({"codexErrorInfo":"usageLimitExceeded","message":"Usage limit exceeded"})));
        assert!(auth::is_auth_error(&json!("Your access token could not be refreshed because your refresh token was revoked.")));
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_auth_cancel_waits_for_native_confirmation_and_pauses_failed_turn_queues() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-auth-cancel-ack");
        {
            let mut turn = proc.turn.lock().unwrap();
            turn.running = true;
            turn.waiting.push(QueuedMessage { id: "queued".into(), text: "keep queued".into(), images: vec![] });
        }
        handle_codex_notification(&app, "s", &proc, "turn/completed", json!({"turn":{"status":"failed","error":{"codexErrorInfo":"unauthorized","message":"refresh token revoked"}}}));
        assert!(!proc.turn.lock().unwrap().running);
        assert_eq!(app.chat().snapshot("s").queue.len(), 1);
        app.chat().auth_start(&app, "s", None).unwrap();
        let request = read_codex_request(&mut reader);
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"result":{
            "type":"chatgptDeviceCode","loginId":"pending","verificationUrl":"https://auth.openai.com/codex/device","userCode":"ABCD-1234"
        }}).to_string());
        let caller = app.clone();
        let cancel = std::thread::spawn(move || caller.chat().auth_cancel(&caller, "s"));
        let request = read_codex_request(&mut reader);
        assert_eq!(request["method"], "account/login/cancel");
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "pending");
        handle_codex_notification(&app, "s", &proc, "account/login/completed", json!({"loginId":"pending","success":false}));
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"result":{"status":"canceled"}}).to_string());
        cancel.join().unwrap().unwrap();
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "canceled");
        assert_eq!(app.chat().snapshot("s").queue.len(), 1);
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_auth_rejected_by_an_older_cli_releases_a_detached_peer() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-auth-unsupported");
        app.chat().auth_start(&app, "s", None).unwrap();
        let request = read_codex_request(&mut reader);
        app.chat().detach(&app, "s");
        assert!(app.chat().is_alive("s"));
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"error":{"code":-32602,"message":"unknown login type"}}).to_string());
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "failed");
        assert!(!app.chat().is_alive("s"));
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_auth_logout_uses_native_account_api_and_retains_history() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-auth-logout");
        proc.timeline.lock().unwrap().upsert(ChatRow::User { id:"original".into(), text:"keep history".into(), images:vec![], at:None });
        proc.turn.lock().unwrap().waiting.push(QueuedMessage { id:"waiting".into(), text:"keep queued".into(), images:vec![] });
        let original_thread = app.chat().snapshot("s").agent_session_id;
        let caller = app.clone();
        let worker = std::thread::spawn(move || caller.chat().auth_logout(&caller, "s"));
        let request = read_codex_request(&mut reader);
        assert_eq!(request["method"], "account/logout");
        assert_eq!(request["params"], json!({}));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "signingOut");
        app.chat().detach(&app, "s");
        assert!(app.chat().is_alive("s"));
        app.chat().attach("s");
        handle_codex_notification(&app, "s", &proc, "account/updated", json!({"authMode":null}));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "signingOut");
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"result":{}}).to_string());
        worker.join().unwrap().unwrap();
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "signedOut");
        assert_eq!(app.chat().snapshot("s").rows[0].id(), "original");
        assert_eq!(app.chat().snapshot("s").agent_session_id, original_thread);
        start_waiting_message(&app, "s", &proc);
        assert_eq!(app.chat().snapshot("s").queue.len(), 1);
        app.chat().auth_logout(&app, "s").unwrap(); // Already signed out; no duplicate provider request.
        app.chat().auth_start(&app, "s", None).unwrap();
        assert_eq!(read_codex_request(&mut reader)["method"], "account/login/start");
        app.chat().auth_cancel(&app, "s").unwrap();
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_auth_logout_rejects_busy_sessions_and_does_not_claim_success_on_failure() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-auth-logout-failure");
        proc.turn.lock().unwrap().running = true;
        assert!(app.chat().auth_logout(&app, "s").is_err());
        proc.turn.lock().unwrap().running = false;
        app.chat().auth_start(&app, "s", None).unwrap();
        assert_eq!(read_codex_request(&mut reader)["method"], "account/login/start");
        assert!(app.chat().auth_logout(&app, "s").is_err());
        app.chat().auth_cancel(&app, "s").unwrap();
        let caller = app.clone();
        let worker = std::thread::spawn(move || caller.chat().auth_logout(&caller, "s"));
        let request = read_codex_request(&mut reader);
        assert_eq!(request["method"], "account/logout");
        handle_codex_line(&app, "s", &proc, &json!({"id":request["id"],"error":{"code":-32603,"message":"Could not clear credentials"}}).to_string());
        assert_eq!(worker.join().unwrap().unwrap_err(), "codex_auth_logout_failed");
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "logoutFailed");
        handle_codex_notification(&app, "s", &proc, "account/updated", json!({"authMode":null}));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "signedOut");
        handle_codex_notification(&app, "s", &proc, "account/updated", json!({"authMode":"chatgpt"}));
        assert_eq!(app.chat().snapshot("s").extras.auth.unwrap().status, "success");
        proc.child.lock().unwrap().kill().unwrap();
        proc.child.lock().unwrap().wait().unwrap();
    }

    #[test]
    fn codex_permissions_wait_for_the_next_turn_without_interrupting_or_approving() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-permission-next-turn");
        let events = Arc::new(Mutex::new(Vec::<Value>::new()));
        let captured = events.clone();
        app.listen(&event_name("s"), move |payload| {
            captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
        });
        let manager = app.chat();
        manager.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        let first = read_codex_request(&mut reader);
        assert_eq!(first["params"]["approvalPolicy"], "on-request");
        accept_codex_permission_turn(&app, &proc, &first, "turn-first");
        let started_at = manager.snapshot("s").turn_started_at;
        handle_codex_request(&app, "s", &proc, json!(77), "item/commandExecution/requestApproval", json!({
            "threadId":"thread-permissions", "turnId":"turn-first", "itemId":"cmd", "command":"test command"
        }));
        let permissions = manager.snapshot("s").permissions;
        assert_eq!(permissions.len(), 1);

        for (selected, pending) in [("full-access", true), ("read-only", true), ("auto", false), ("full-access", true)] {
            crate::command_core::chat_set_mode(&app, "s", selected).unwrap();
            let snapshot = manager.snapshot("s");
            assert_eq!(snapshot.mode.as_deref(), Some(selected));
            assert_eq!(snapshot.pending_permission_mode, pending.then(|| PendingPermissionMode {
                current: "auto".into(), next: selected.into(),
            }));
            assert_eq!(snapshot.permissions, permissions);
            assert_eq!(snapshot.turn_started_at, started_at);
            assert!(!proc.turn.lock().unwrap().interrupted);
            assert_eq!(proc.current_turn.lock().unwrap().as_deref(), Some("turn-first"));
            let event = events.lock().unwrap().last().unwrap().clone();
            assert_eq!(event["type"], "settingsChanged");
            assert_eq!(event["pendingPermissionMode"], serde_json::to_value(snapshot.pending_permission_mode).unwrap());
        }
        let stored: String = app.db().conn.lock().unwrap().query_row(
            "SELECT permission_mode FROM sessions WHERE id = 's'", [], |row| row.get(0),
        ).unwrap();
        assert_eq!(stored, "skip");

        // If changing mode wrote an interrupt or an approval, it would appear before this steer.
        std::thread::scope(|scope| {
            let worker = scope.spawn(|| manager.send(&app, "s", "keep going", Vec::new(), "steer"));
            let request = read_codex_request(&mut reader);
            assert_eq!(request["method"], "turn/steer");
            assert!(request["params"].get("sandboxPolicy").is_none());
            handle_codex_line(&app, "s", &proc, &json!({"id":request["id"], "result":{"turnId":"turn-first"}}).to_string());
            // The approval raised above is still waiting, so the steer lands in a turn that cannot read it.
            assert_eq!(worker.join().unwrap().unwrap(), "blocked");
        });
        assert!(manager.snapshot("s").pending_permission_mode.is_some());
        manager.send(&app, "s", "second", Vec::new(), "queue").unwrap();
        handle_codex_notification(&app, "s", &proc, "turn/completed", json!({"turn":{"id":"turn-first","status":"completed"}}));
        let second = read_codex_request(&mut reader);
        assert_eq!(second["method"], "turn/start");
        assert_eq!(second["params"]["approvalPolicy"], "never");
        assert_eq!(second["params"]["sandboxPolicy"]["type"], "dangerFullAccess");
        assert!(manager.snapshot("s").pending_permission_mode.is_some());
        accept_codex_permission_turn(&app, &proc, &second, "turn-second");
        assert!(manager.snapshot("s").pending_permission_mode.is_none());
        assert!(events.lock().unwrap().iter().any(|event| event["type"] == "settingsChanged"
            && event["mode"] == "full-access" && event.get("pendingPermissionMode") == Some(&Value::Null)));
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn codex_permission_ack_keeps_newer_choices_and_rejections_keep_the_pending_mode() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-permission-ack");
        let manager = app.chat();
        manager.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        let first = read_codex_request(&mut reader);
        accept_codex_permission_turn(&app, &proc, &first, "turn-first");
        crate::command_core::chat_set_mode(&app, "s", "full-access").unwrap();
        manager.send(&app, "s", "second", Vec::new(), "queue").unwrap();
        handle_codex_notification(&app, "s", &proc, "turn/completed", json!({"turn":{"status":"completed"}}));
        let second = read_codex_request(&mut reader);
        handle_codex_line(&app, "s", &proc, &json!({
            "id":second["id"],"error":{"code":-32600,"message":"policy rejected"}
        }).to_string());
        assert_eq!(manager.snapshot("s").pending_permission_mode, Some(PendingPermissionMode {
            current:"auto".into(), next:"full-access".into(),
        }));
        assert!(proc.codex_permission_state.lock().unwrap().requests.is_empty());
        manager.send(&app, "s", "retry", Vec::new(), "queue").unwrap();
        let retry = read_codex_request(&mut reader);
        assert_eq!(retry["params"]["approvalPolicy"], "never");
        crate::command_core::chat_set_mode(&app, "s", "read-only").unwrap();
        accept_codex_permission_turn(&app, &proc, &retry, "turn-retry");
        // The accepted request carried Full Access, even though the control now selects Read Only.
        assert_eq!(manager.snapshot("s").pending_permission_mode, Some(PendingPermissionMode {
            current:"full-access".into(), next:"read-only".into(),
        }));
        crate::command_core::chat_set_mode(&app, "s", "full-access").unwrap();
        assert!(manager.snapshot("s").pending_permission_mode.is_none());
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn codex_permission_handshake_and_write_failure_preserve_the_confirmed_policy() {
        let (app, proc, mut reader) = codex_permission_fixture("codex-permission-handshake");
        open_codex_thread(&app, "s", &proc);
        let request = read_codex_request(&mut reader);
        assert_eq!(request["method"], "thread/resume");
        assert_eq!(request["params"]["excludeTurns"], true);
        crate::command_core::chat_set_mode(&app, "s", "full-access").unwrap();
        handle_codex_line(&app, "s", &proc, &json!({
            "id":request["id"],"result":{"thread":{"id":"thread-permissions"}}
        }).to_string());
        assert_eq!(app.chat().snapshot("s").pending_permission_mode, Some(PendingPermissionMode {
            current:"auto".into(), next:"full-access".into(),
        }));
        *proc.stdin.lock().unwrap() = None;
        assert!(app.chat().send(&app, "s", "cannot write", Vec::new(), "queue").is_err());
        assert!(proc.codex_permission_state.lock().unwrap().requests.is_empty());
        assert_eq!(app.chat().snapshot("s").pending_permission_mode.unwrap().current, "auto");
        app.chat().stop(&app, "s").unwrap();
    }

    #[test]
    fn claude_settings_commit_only_after_success_and_keep_previous_values_on_rejection() {
        let app = ctx("settings-ack");
        let (proc, stdout) = cat_process();
        *proc.model.lock().unwrap() = Some("old-model".into());
        let manager = app.chat();
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,permission_mode,created_at) VALUES ('s','p','test','claude','default',0)", []).unwrap();
        }
        let events = Arc::new(Mutex::new(Vec::<Value>::new()));
        let captured = events.clone();
        app.listen(&event_name("s"), move |payload| {
            captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
        });
        manager.sessions.lock().unwrap().insert("s".into(), proc.clone());
        let mut reader = BufReader::new(stdout);
        for mode_change in [false, true] {
            for accepted in [false, true] {
                std::thread::scope(|scope| {
                    let worker = scope.spawn(|| {
                        if mode_change { crate::command_core::chat_set_mode(&app, "s", "plan") }
                        else { crate::command_core::chat_set_model(&app, "s", Some("new-model")) }
                    });
                    let mut line = String::new();
                    reader.read_line(&mut line).unwrap();
                    let request: Value = serde_json::from_str(&line).unwrap();
                    let before = manager.snapshot("s");
                    if mode_change { assert_eq!(before.mode.as_deref(), Some("default")); }
                    else { assert_eq!(before.model.as_deref(), Some("old-model")); }
                    handle_control_response(&app, "s", &proc, request["request_id"].as_str().unwrap(),
                        json!({}), (!accepted).then(|| "not available".to_string()));
                    assert_eq!(worker.join().unwrap().is_ok(), accepted);
                });
                let emitted = std::mem::take(&mut *events.lock().unwrap());
                assert_eq!(emitted.iter().any(|event| event["type"] == "settingsChanged"), accepted);
                let stored: String = app.db().conn.lock().unwrap().query_row(
                    "SELECT permission_mode FROM sessions WHERE id = 's'", [], |row| row.get(0),
                ).unwrap();
                assert_eq!(stored, if mode_change && accepted { "plan" } else { "default" });
                let after = manager.snapshot("s");
                if mode_change { assert_eq!(after.mode.as_deref(), Some(if accepted { "plan" } else { "default" })); }
                else { assert_eq!(after.model.as_deref(), Some(if accepted { "new-model" } else { "old-model" })); }
            }
        }
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn settings_write_failure_does_not_replace_confirmed_state() {
        let app = ctx("settings-write-failure");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        *proc.stdin.lock().unwrap() = None;
        assert!(manager.set_model("s", Some("unavailable")).is_err());
        assert!(manager.set_mode(&app, "s", "plan").is_err());
        assert_eq!(manager.snapshot("s").model, None);
        assert_eq!(manager.snapshot("s").mode.as_deref(), Some("default"));
        assert!(proc.pending.lock().unwrap().is_empty());
        assert!(proc.waiters.lock().unwrap().is_empty());
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn detached_claude_waits_for_background_shell_and_subagent_before_releasing() {
        let app = ctx("detach-background");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        manager.send(&app, "s", "work", Vec::new(), "queue").unwrap();
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_started","task_id":"agent","task_type":"local_agent","tool_use_id":"tool"}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"shell","task_type":"local_bash"}]}"#);
        manager.detach(&app, "s");
        finish_turn(&manager, &app, "s", "success");
        assert!(running(&manager, "s"));
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#);
        assert!(running(&manager, "s"), "the subagent still owns work");
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"agent","status":"completed","summary":"done"}"#);
        assert!(running(&manager, "s"), "the dropped shell's terminal frame is still expected");
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"shell","status":"completed"}"#);
        assert!(!running(&manager, "s"));
        assert!(manager.snapshot("s").rows.iter().any(|row| matches!(row, ChatRow::Tool { output: Some(output), .. } if output == "done")));
    }

    /// A foreground task is over once its turn ends, whether or not its final frame arrived; one moved to
    /// the background in the meantime still counts.
    #[test]
    fn foreground_tasks_do_not_block_rewinding_after_their_turn() {
        let app = ctx("foreground-task-turn-end");
        let proc = inert_process(SessionKind::Claude);
        proc.turn.lock().unwrap().running = true;
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_started","task_id":"lost","task_type":"local_agent","is_backgrounded":false}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_started","task_id":"moved","task_type":"local_bash","is_backgrounded":false}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_updated","task_id":"moved","patch":{"is_backgrounded":true}}"#);
        handle_turn_end(&app, "s", &proc, "success", None);
        let active = proc.turn.lock().unwrap().active_tasks.clone();
        assert_eq!(active, HashSet::from(["moved".to_string()]));
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"moved","status":"completed"}"#);
        assert_eq!(ensure_rewind_idle(&proc), Ok(()));
    }

    /// Progress reported after the final frame, or for a task that never had a start frame, does not mark
    /// the task live again.
    #[test]
    fn late_task_progress_does_not_block_rewinding() {
        let app = ctx("late-task-progress");
        let proc = inert_process(SessionKind::Claude);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_started","task_id":"agent","task_type":"local_agent","is_backgrounded":true}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"agent","status":"stopped"}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress","task_id":"agent","usage":{"total_tokens":1}}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress","task_id":"observer","usage":{"total_tokens":1}}"#);
        assert!(proc.turn.lock().unwrap().active_tasks.is_empty());
        assert_eq!(ensure_rewind_idle(&proc), Ok(()));
    }

    #[test]
    fn rewind_refusal_names_the_tasks_still_running() {
        let app = ctx("rewind-names-tasks");
        let proc = inert_process(SessionKind::Claude);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"b1","task_type":"local_bash","description":"Build jdk21u"}]}"#);
        assert_eq!(ensure_rewind_idle(&proc).unwrap_err(), "Wait for background tasks to finish before rewinding: Build jdk21u");
    }

    /// A turn Claude opens by itself, answering a finished background task, reports working to the
    /// sidebar and to `vstat` and ends like a dispatched one. Frame order is taken from a real run.
    #[test]
    fn a_turn_the_agent_opens_itself_reports_working() {
        let _state_guard = crate::session_state::test_lock();
        let app = ctx("agent-turn");
        let sid = format!("agent-turn-{}", uuid::Uuid::new_v4());
        let proc = inert_process(SessionKind::Claude);
        app.emit(&StatusSignal::event_name(&sid), StatusSignal::Agent {
            agent: Some("claude".into()), state_source: Some("chat".into()),
        });
        let shown = || crate::session_state::snapshot().get(&sid).and_then(|record| record.agent_state.clone());
        let watched = || {
            crate::agent::status_watch::snapshot().1.into_iter().find(|row| row.session_id == sid).map(|row| row.state)
        };

        handle_line(&app, &sid, &proc, r#"{"type":"system","subtype":"task_notification","task_id":"shell","status":"completed"}"#);
        handle_line(&app, &sid, &proc, r#"{"type":"stream_event","event":{"type":"message_start","message":{"id":"sub"}},"parent_tool_use_id":"tool"}"#);
        assert!(!proc.turn.lock().unwrap().running, "neither a notification nor a subagent's output opens a turn");

        handle_line(&app, &sid, &proc, r#"{"type":"stream_event","event":{"type":"message_start","message":{"id":"m"}},"parent_tool_use_id":null}"#);
        assert!(proc.turn.lock().unwrap().running);
        assert!(proc.turn.lock().unwrap().started_at.is_some());
        assert_eq!(shown().as_deref(), Some("working"));
        assert_eq!(watched(), Some(AgentState::Working));

        handle_line(&app, &sid, &proc, r#"{"type":"result","subtype":"success","duration_ms":5}"#);
        assert!(!proc.turn.lock().unwrap().running);
        assert_eq!(shown().as_deref(), Some("waiting"));
        assert_eq!(watched(), Some(AgentState::Waiting));
    }

    /// A live Claude conversation with a turn running, as the background-work tests below need it.
    fn background_fixture(tag: &str) -> (AppCtx, String, Arc<ChatProcess>) {
        let app = ctx(tag);
        let sid = format!("{tag}-{}", uuid::Uuid::new_v4());
        let proc = inert_process(SessionKind::Claude);
        proc.alive.store(true, Ordering::Relaxed);
        proc.turn.lock().unwrap().running = true;
        app.emit(&StatusSignal::event_name(&sid), StatusSignal::Agent {
            agent: Some("claude".into()), state_source: Some("chat".into()),
        });
        (app, sid, proc)
    }

    const LIVE_SHELL: &str = r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"shell","task_type":"local_bash"}]}"#;
    const NO_TASKS: &str = r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#;
    const SHELL_DONE: &str = r#"{"type":"system","subtype":"task_notification","task_id":"shell","status":"completed"}"#;
    const TURN_DONE: &str = r#"{"type":"result","subtype":"success","duration_ms":5}"#;

    /// A turn that leaves a background task running ends on background: its reply is there to read, but
    /// the work is not over. Claude answers the finished task in a turn of its own, which reports working,
    /// and only that turn's end means waiting.
    #[test]
    fn background_work_holds_background_until_the_turn_that_answers_it() {
        let _state_guard = crate::session_state::test_lock();
        let (app, sid, proc) = background_fixture("bg-hold");
        let record = || crate::session_state::snapshot().get(&sid).cloned().unwrap_or_default();

        handle_line(&app, &sid, &proc, LIVE_SHELL);
        handle_line(&app, &sid, &proc, TURN_DONE);
        assert_eq!(record().agent_state.as_deref(), Some("background"));
        assert!(record().unread, "the turn's reply is the result to read");
        std::thread::sleep(WAKE_GRACE * 3);
        assert_eq!(record().agent_state.as_deref(), Some("background"), "the task is still live");

        // The task ends and Claude begins its answer. A slow first response keeps the hold.
        handle_line(&app, &sid, &proc, NO_TASKS);
        handle_line(&app, &sid, &proc, SHELL_DONE);
        handle_line(&app, &sid, &proc, r#"{"type":"system","subtype":"init","session_id":"agent-1","model":"claude-opus-5"}"#);
        std::thread::sleep(WAKE_GRACE * 3);
        assert_eq!(record().agent_state.as_deref(), Some("background"), "the answering turn is on its way");

        handle_line(&app, &sid, &proc, r#"{"type":"stream_event","event":{"type":"message_start","message":{"id":"m"}},"parent_tool_use_id":null}"#);
        assert_eq!(record().agent_state.as_deref(), Some("working"));
        assert!(!record().unread, "working again clears the earlier reply's marker");
        handle_line(&app, &sid, &proc, TURN_DONE);
        assert_eq!(record().agent_state.as_deref(), Some("waiting"));
        assert!(record().unread, "the answer is the result to read");
    }

    /// Background work that ends with no turn answering it returns the session to waiting on its own.
    #[test]
    fn background_work_that_ends_unanswered_settles_to_waiting() {
        let _state_guard = crate::session_state::test_lock();
        let (app, sid, proc) = background_fixture("bg-settle");
        let shown = || crate::session_state::snapshot().get(&sid).and_then(|record| record.agent_state.clone());

        handle_line(&app, &sid, &proc, LIVE_SHELL);
        handle_line(&app, &sid, &proc, TURN_DONE);
        assert_eq!(shown().as_deref(), Some("background"));

        handle_line(&app, &sid, &proc, NO_TASKS);
        handle_line(&app, &sid, &proc, SHELL_DONE);
        std::thread::sleep(WAKE_GRACE * 4);
        assert_eq!(shown().as_deref(), Some("waiting"));
        let watched = crate::agent::status_watch::snapshot().1.into_iter().find(|row| row.session_id == sid).map(|row| row.state);
        assert_eq!(watched, Some(AgentState::Waiting));
    }

    #[test]
    fn reopening_during_background_work_cancels_release_and_stopping_remains_explicit() {
        for reopen in [false, true] {
            let app = ctx("detach-background-reopen");
            let manager = manager_with_session("s");
            let proc = manager.get("s").unwrap();
            handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"shell","task_type":"local_bash"}]}"#);
            manager.detach(&app, "s");
            assert!(running(&manager, "s"));
            if reopen {
                manager.attach("s");
                handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"shell","status":"failed"}"#);
                assert!(running(&manager, "s"));
            }
            manager.stop(&app, "s").unwrap();
            assert!(!running(&manager, "s"));
        }
    }

    /// The real wire order of a finishing task: the inventory empties FIRST, then `task_updated` and
    /// `task_notification` follow. A detached process must survive the drop until the notification has
    /// landed, or a task tab that outlived its conversation pane never gets status, summary or output file.
    #[test]
    fn a_detached_release_waits_for_the_terminal_frames_of_a_dropped_task() {
        let app = ctx("detach-settle");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"worwyzf75","task_type":"local_workflow","description":"protocol probe"}]}"#);
        manager.detach(&app, "s");
        assert!(running(&manager, "s"));

        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#);
        assert!(running(&manager, "s"), "the drop alone does not release: the terminal frames are still coming");
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_updated","task_id":"worwyzf75","patch":{"status":"completed","end_time":1789036359792}}"#);
        assert!(running(&manager, "s"), "the notification with summary and output file is still coming");
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"worwyzf75","status":"completed","output_file":"/tmp/tasks/worwyzf75.output","summary":"Dynamic workflow \"protocol probe\" completed"}"#);
        assert!(!running(&manager, "s"), "the last terminal frame releases the process");

        let listed = background_tasks(&manager);
        assert_eq!(listed[0].status, "completed");
        assert_eq!(listed[0].ended_at, Some(1789036359792));
        assert_eq!(listed[0].output_file.as_deref(), Some("/tmp/tasks/worwyzf75.output"));
        assert!(listed[0].summary.as_deref().unwrap_or("").starts_with("Dynamic workflow"));
        assert!(proc.released.load(Ordering::Relaxed));
    }

    /// A dropped task whose terminal frames never arrive must not keep the process alive forever.
    #[test]
    fn a_dropped_task_without_terminal_frames_releases_after_the_grace() {
        let app = ctx("detach-settle-grace");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"shell","task_type":"local_bash"}]}"#);
        manager.detach(&app, "s");
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#);
        assert!(running(&manager, "s"));

        let deadline = std::time::Instant::now() + TASK_SETTLE_GRACE + Duration::from_secs(5);
        while running(&manager, "s") {
            assert!(std::time::Instant::now() < deadline, "the process was never released after the grace");
            std::thread::sleep(Duration::from_millis(50));
        }
        assert!(proc.released.load(Ordering::Relaxed));
        assert_eq!(background_tasks(&manager)[0].status, "ended");
    }

    // ── Background tasks as the composer and the task tabs see them ──

    /// The published task list for session `s`.
    fn background_tasks(manager: &ChatManager) -> Vec<BackgroundTask> {
        manager.snapshot("s").extras.background_tasks
    }

    /// The workflow probe (Claude Code 2.1.267) in wire order: the inventory empties BEFORE the terminal
    /// frames arrive, so a list that merely mirrored the inventory could never show a final state.
    #[test]
    fn background_task_extras_merge_the_task_protocol_and_survive_the_inventory_drop() {
        let app = ctx("task-merge");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"worwyzf75","task_type":"local_workflow","description":"protocol probe"}]}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].description, "protocol probe");
        assert_eq!(listed[0].status, "running");
        assert!(listed[0].started_at.is_some());

        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_started","task_id":"worwyzf75","tool_use_id":"toolu_01","description":"protocol probe","task_type":"local_workflow","workflow_name":"probe","prompt":"export const meta = {}"}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress","task_id":"worwyzf75","tool_use_id":"toolu_01","description":"Alpha: alpha-worker","usage":{"total_tokens":0,"tool_uses":0,"duration_ms":20},"last_tool_name":"alpha-worker","summary":"protocol probe"}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), 1, "progress frames update the entry rather than adding one");
        assert_eq!(listed[0].description, "Alpha: alpha-worker");
        assert_eq!(listed[0].last_tool_name.as_deref(), Some("alpha-worker"));
        assert_eq!(listed[0].summary.as_deref(), Some("protocol probe"));
        assert_eq!(listed[0].tool_use_id.as_deref(), Some("toolu_01"));
        assert_eq!(listed[0].workflow_name.as_deref(), Some("probe"));
        assert!(listed[0].workflow_progress.is_none());

        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress","task_id":"worwyzf75","description":"Beta: gamma-worker","usage":{"total_tokens":64131,"tool_uses":0,"duration_ms":5000},"last_tool_name":"gamma-worker","summary":"protocol probe","workflow_progress":[{"type":"workflow_phase","index":1,"title":"Alpha"},{"type":"workflow_phase","index":2,"title":"Beta"},{"type":"workflow_agent","index":1,"label":"alpha-worker","phaseIndex":1,"phaseTitle":"Alpha","model":"haiku","state":"done","startedAt":1789036353475,"attempt":1,"durationMs":1200,"tokens":300,"resultPreview":"ALPHA"},{"type":"workflow_agent","index":2,"label":"beta-worker","phaseIndex":1,"phaseTitle":"Alpha","model":"haiku","state":"done","resultPreview":"BETA"},{"type":"workflow_agent","index":3,"label":"gamma-worker","phaseIndex":2,"phaseTitle":"Beta","model":"haiku","state":"start","startedAt":1789036356000}]}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed[0].description, "Beta: gamma-worker");
        assert_eq!(listed[0].usage.as_ref().and_then(|usage| usage.get("total_tokens")).and_then(Value::as_u64), Some(64131));
        assert_eq!(listed[0].workflow_progress.as_ref().and_then(Value::as_array).map(Vec::len), Some(5));

        // Only about every second frame carries the tree; the last one seen stays.
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress","task_id":"worwyzf75","description":"Beta: gamma-worker","usage":{"total_tokens":64131,"tool_uses":0,"duration_ms":6000},"last_tool_name":"gamma-worker","summary":"protocol probe"}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed[0].workflow_progress.as_ref().and_then(Value::as_array).map(Vec::len), Some(5));

        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), 1, "an emptied inventory keeps the task with a final state");
        assert_eq!(listed[0].status, "ended");
        assert!(listed[0].ended_at.is_some());

        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_updated","task_id":"worwyzf75","patch":{"status":"completed","end_time":1789036359792}}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed[0].status, "completed");
        assert_eq!(listed[0].ended_at, Some(1789036359792));

        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"worwyzf75","tool_use_id":"toolu_01","status":"completed","output_file":"/tmp/tasks/worwyzf75.output","summary":"Dynamic workflow \"protocol probe\" completed","usage":{"total_tokens":64131,"tool_uses":0,"duration_ms":6324}}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].status, "completed");
        assert!(listed[0].summary.as_deref().unwrap_or("").starts_with("Dynamic workflow"));
        assert_eq!(listed[0].output_file.as_deref(), Some("/tmp/tasks/worwyzf75.output"));
        assert_eq!(listed[0].ended_at, Some(1789036359792), "the notification does not overwrite the reported end time");
        assert!(listed[0].started_at.is_some());
        assert_eq!(listed[0].usage.as_ref().and_then(|usage| usage.get("duration_ms")).and_then(Value::as_u64), Some(6324));
        manager.stop(&app, "s").unwrap();
    }

    /// The reverse wire order: a terminal frame lands BEFORE the inventory drops the task. The final status
    /// must not be downgraded to the synthesized "ended", and the client must see it in an `extras` event,
    /// not only in a snapshot it may never request.
    #[test]
    fn a_terminal_frame_before_the_inventory_drop_keeps_its_status_and_is_published_as_an_event() {
        let app = ctx("task-terminal-first");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        let events = Arc::new(Mutex::new(Vec::<Value>::new()));
        let captured = events.clone();
        app.listen(&event_name("s"), move |payload| {
            captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
        });
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"agent-z","task_type":"local_agent","description":"Inspect the parser"}]}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_updated","task_id":"agent-z","patch":{"status":"failed","end_time":1789036359792}}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].status, "failed", "the inventory drop must not overwrite a terminal status");
        assert_eq!(listed[0].ended_at, Some(1789036359792));

        let extras: Vec<Value> = events.lock().unwrap().iter().filter(|event| event["type"] == "extras").cloned().collect();
        assert!(extras.len() >= 3, "every inventory and task frame republishes extras, got {}", extras.len());
        let last = &extras.last().unwrap()["extras"]["backgroundTasks"];
        assert_eq!(last.as_array().map(Vec::len), Some(1), "the final state rides in the event, not only the snapshot");
        assert_eq!(last[0]["task_id"], "agent-z");
        assert_eq!(last[0]["status"], "failed");
        assert_eq!(last[0]["ended_at"], 1789036359792u64);
        assert!(last[0].get("listed").is_none(), "the internal `listed` flag never reaches the wire");
        manager.stop(&app, "s").unwrap();
    }

    /// Finished tasks stay on screen until the user's next turn, and never pile up without bound.
    #[test]
    fn finished_background_tasks_are_pruned_when_the_next_turn_starts() {
        let app = ctx("task-prune");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"shell-a","task_type":"local_bash","description":"npm test"}]}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"shell-a","status":"completed","summary":"ok"}"#);
        assert_eq!(background_tasks(&manager).len(), 1);
        manager.send(&app, "s", "next", Vec::new(), "queue").unwrap();
        assert!(background_tasks(&manager).is_empty(), "a new turn retires the finished tasks");

        // Twenty-one finished shells collapse to the cap, oldest first.
        let inventory: Vec<String> = (0..21).map(|n| format!(r#"{{"task_id":"shell-{n}","task_type":"local_bash","description":"job {n}"}}"#)).collect();
        handle_line(&app, "s", &proc, &format!(r#"{{"type":"system","subtype":"background_tasks_changed","tasks":[{}]}}"#, inventory.join(",")));
        assert_eq!(background_tasks(&manager).len(), 21);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[]}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), FINISHED_TASK_CAP);
        assert_eq!(listed[0].task_id, "shell-1");
        assert!(listed.iter().all(|task| task.status == "ended"));
        manager.stop(&app, "s").unwrap();
    }

    /// A foreground subagent is known from its task frames alone. It is not a background task until the
    /// inventory names it (the user moved the turn's work to the background), but its facts are kept so
    /// that moment shows the whole picture, not just the inventory's static line.
    #[test]
    fn foreground_subagents_stay_unlisted_until_the_inventory_names_them() {
        let app = ctx("task-foreground");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_started","task_id":"agent-a","tool_use_id":"tool-a","task_type":"local_agent","subagent_type":"Explore","description":"Inspect the parser","prompt":"Find it"}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress","task_id":"agent-a","description":"Reading parser.rs","usage":{"total_tokens":1234,"tool_uses":3,"duration_ms":90}}"#);
        assert!(background_tasks(&manager).is_empty(), "foreground work is not a background task");
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"task_id":"agent-a","task_type":"local_agent","description":"Inspect the parser"}]}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].tool_use_id.as_deref(), Some("tool-a"));
        assert_eq!(listed[0].description, "Reading parser.rs", "the inventory's static text does not overwrite the live description");
        assert_eq!(listed[0].usage.as_ref().and_then(|usage| usage.get("tool_uses")).and_then(Value::as_u64), Some(3));
        manager.stop(&app, "s").unwrap();
    }

    /// Frames missing the identity or the fields this list reads must neither panic nor invent entries.
    #[test]
    fn task_frames_without_task_id_or_fields_are_ignored_safely() {
        let app = ctx("task-lenient");
        let manager = manager_with_session("s");
        let proc = manager.get("s").unwrap();
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress"}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_started","task_id":""}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"background_tasks_changed","tasks":[{"description":"no id"},{"task_id":"shell-b"}]}"#);
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_progress","task_id":"shell-b","usage":"not an object","workflow_progress":{"not":"an array"}}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].task_id, "shell-b");
        assert_eq!(listed[0].task_type, "");
        assert!(listed[0].usage.is_none());
        assert!(listed[0].workflow_progress.is_none());
        handle_line(&app, "s", &proc, r#"{"type":"system","subtype":"task_notification","task_id":"shell-b"}"#);
        let listed = background_tasks(&manager);
        assert_eq!(listed[0].status, "ended", "a notification without a status still ends the task");
        assert!(listed[0].ended_at.is_some());
        manager.stop(&app, "s").unwrap();
    }

    #[test]
    fn task_restart_clears_previous_outcome_and_unknown_status_is_not_terminal() {
        let mut extras = ClaudeExtras::default();
        fold_task_inventory(&mut extras, &[json!({"task_id":"one","task_type":"local_agent"})]);
        fold_task_frame(&mut extras, "task_notification", &json!({"task_id":"one","status":"completed","summary":"old","output_file":"old.log","usage":{"duration_ms":100}}));
        fold_task_frame(&mut extras, "task_updated", &json!({"task_id":"one","patch":{"status":"running"}}));
        let task = &extras.published().background_tasks[0];
        assert!(!task.finished);
        assert!(task.can_stop);
        assert!(task.ended_at.is_none() && task.summary.is_none() && task.output_file.is_none() && task.usage.is_none());
        fold_task_frame(&mut extras, "task_updated", &json!({"task_id":"one","patch":{"status":"waiting_for_peer"}}));
        let task = &extras.published().background_tasks[0];
        assert!(!task.finished);
        assert_eq!(task.status, "waiting_for_peer");
        assert!(task.can_stop);
    }

    #[test]
    fn inventory_reappearance_revives_only_a_synthetic_end() {
        let mut extras = ClaudeExtras::default();
        let inventory = [json!({"task_id":"one","task_type":"local_agent"})];
        fold_task_inventory(&mut extras, &inventory);
        fold_task_inventory(&mut extras, &[]);
        assert!(extras.published().background_tasks[0].finished);
        fold_task_inventory(&mut extras, &inventory);
        assert_eq!(extras.background_tasks[0].status, "running");
        assert!(extras.background_tasks[0].ended_at.is_none());
        fold_task_frame(&mut extras, "task_updated", &json!({"task_id":"one","patch":{"status":"completed"}}));
        fold_task_inventory(&mut extras, &[json!({"task_id":"one","status":"running"})]);
        assert!(extras.published().background_tasks[0].finished, "a stale inventory cannot undo a terminal provider frame");
    }

    #[test]
    fn provider_terminal_time_replaces_a_synthetic_inventory_end() {
        let mut extras = ClaudeExtras::default();
        let inventory = [json!({"task_id":"one"})];
        fold_task_inventory(&mut extras, &inventory);
        fold_task_inventory(&mut extras, &[]);
        extras.background_tasks[0].ended_at = Some(1);
        fold_task_frame(&mut extras, "task_notification", &json!({"task_id":"one","status":"completed"}));
        assert!(extras.background_tasks[0].ended_at.unwrap() > 1);
        fold_task_frame(&mut extras, "task_updated", &json!({"task_id":"one","patch":{"end_time":123}}));
        fold_task_frame(&mut extras, "task_notification", &json!({"task_id":"one","status":"completed"}));
        assert_eq!(extras.background_tasks[0].ended_at, Some(123));
        fold_task_frame(&mut extras, "task_started", &json!({"task_id":"one"}));
        fold_task_frame(&mut extras, "task_notification", &json!({"task_id":"one"}));
        fold_task_inventory(&mut extras, &[]);
        fold_task_inventory(&mut extras, &inventory);
        assert_eq!(extras.background_tasks[0].status, "ended", "an explicit terminal notification stays terminal");
    }

    #[test]
    fn foreground_completion_does_not_consume_background_retention() {
        let mut extras = ClaudeExtras::default();
        fold_task_inventory(&mut extras, &[json!({"task_id":"visible"})]);
        fold_task_frame(&mut extras, "task_notification", &json!({"task_id":"visible","status":"completed"}));
        for index in 0..50 {
            fold_task_frame(&mut extras, "task_notification", &json!({"task_id":format!("hidden-{index}"),"status":"completed"}));
        }
        assert_eq!(extras.published().background_tasks[0].task_id, "visible");
        assert_eq!(extras.background_tasks.len(), FINISHED_TASK_CAP + 1);
    }

    #[test]
    fn workflow_progress_validates_entries_and_provides_distinct_stable_ids() {
        let raw = json!([null, 1, {}, {"type":"future"},
            {"type":"workflow_phase","title":"Alpha"},
            {"type":"workflow_agent","label":"A","index":1,"tokens":"bad"},
            {"type":"workflow_agent","label":"B","index":1},
            {"type":"workflow_agent","label":"C","phaseIndex":null}]);
        let normalized = normalize_workflow_progress(&raw);
        let entries = normalized.as_array().unwrap();
        assert_eq!(entries.len(), 4);
        let ids: HashSet<_> = entries.iter().map(|entry| entry["id"].as_str().unwrap()).collect();
        assert_eq!(ids.len(), entries.len());
        assert!(entries[0].get("index").is_none());
        assert!(entries[1].get("tokens").is_none());
        assert_eq!(normalized, normalize_workflow_progress(&raw));
    }

    #[test]
    fn task_elapsed_and_shutdown_are_backend_facts() {
        let mut extras = ClaudeExtras::default();
        fold_task_inventory(&mut extras, &[json!({"task_id":"one"})]);
        extras.background_tasks[0].started_at = Some(1000);
        extras.background_tasks[0].workflow_progress = Some(normalize_workflow_progress(&json!([
            {"type":"workflow_agent","label":"A","state":"start","startedAt":1500}])));
        let mut task = extras.background_tasks[0].clone();
        task.publish(4000);
        assert_eq!(task.elapsed_ms, 3000);
        assert_eq!(task.workflow_progress.as_ref().unwrap()[0]["elapsedMs"], 2500);
        assert_eq!(task.workflow_progress.as_ref().unwrap()[0]["elapsedRunning"], true);
        end_background_tasks(&mut extras);
        let task = &extras.published().background_tasks[0];
        assert!(task.finished && !task.can_stop);
        assert!(task.ended_at.is_some());
        assert_eq!(task.workflow_progress.as_ref().unwrap()[0]["elapsedRunning"], false);
    }

    // ── Releasing the process when its view goes away ──

    /// Whether the session's process is still running, as the snapshot reports it.
    fn running(manager: &ChatManager, session_id: &str) -> bool {
        manager.snapshot(session_id).running
    }

    /// Closing the view of an idle conversation ends its process at once, but keeps the conversation:
    /// a pane opened later still shows what was said.
    #[test]
    fn detaching_an_idle_conversation_releases_its_process_and_keeps_the_timeline() {
        let app = ctx("detach-idle");
        let m = manager_with_session("s");
        m.send(&app, "s", "hello", Vec::new(), "queue").unwrap();
        finish_turn(&m, &app, "s", "success");

        m.detach(&app, "s");

        assert!(!running(&m, "s"));
        assert_eq!(said(&m, "s"), vec!["hello"]);
        let proc = m.get("s").unwrap();
        assert!(proc.released.load(Ordering::Relaxed));
        assert!(proc.stdin.lock().unwrap().is_none());
    }

    /// Closing the view mid-answer must not cut the answer off: the process stays until the turn ends.
    #[test]
    fn detaching_during_a_turn_waits_for_the_turn_to_end() {
        let app = ctx("detach-running");
        let m = manager_with_session("s");
        m.send(&app, "s", "work", Vec::new(), "queue").unwrap();

        m.detach(&app, "s");
        assert!(running(&m, "s"));

        finish_turn(&m, &app, "s", "success");
        assert!(!running(&m, "s"));
        assert!(m.get("s").unwrap().released.load(Ordering::Relaxed));
    }

    /// Messages typed before the view closed are still delivered; the release waits for the queue too.
    #[test]
    fn a_pending_release_waits_for_the_queue_to_drain() {
        let app = ctx("detach-queue");
        let m = manager_with_session("s");
        m.send(&app, "s", "first", Vec::new(), "queue").unwrap();
        m.send(&app, "s", "second", Vec::new(), "queue").unwrap();

        m.detach(&app, "s");
        finish_turn(&m, &app, "s", "success");
        assert!(running(&m, "s"));
        assert_eq!(said(&m, "s"), vec!["first", "second"]);

        finish_turn(&m, &app, "s", "success");
        assert!(!running(&m, "s"));
    }

    /// Opening the view again before the turn ends cancels the release.
    #[test]
    fn attaching_again_cancels_a_pending_release() {
        let app = ctx("detach-attach");
        let m = manager_with_session("s");
        m.send(&app, "s", "work", Vec::new(), "queue").unwrap();

        m.detach(&app, "s");
        m.attach("s");
        finish_turn(&m, &app, "s", "success");

        assert!(running(&m, "s"));
        assert!(!m.get("s").unwrap().released.load(Ordering::Relaxed));
    }

    /// The exit that follows a release is reported as released, so a pane still showing the
    /// conversation elsewhere does not draw it as the agent failing. This runs the real reader thread
    /// against the application's own manager, since that is where the reader looks the session up.
    #[test]
    fn a_released_process_reports_its_exit_as_released() {
        let _state_guard = crate::session_state::test_lock();
        let app = ctx("release-exit");
        let events = Arc::new(Mutex::new(Vec::<Value>::new()));
        let captured = events.clone();
        app.listen(&event_name("s"), move |payload| {
            captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
        });
        let (proc, stdout) = cat_process();
        app.chat().sessions.lock().unwrap().insert("s".to_string(), proc.clone());
        spawn_stdout_reader(app.clone(), "s".to_string(), proc.clone(), stdout);

        app.chat().detach(&app, "s");

        let deadline = std::time::Instant::now() + Duration::from_secs(5);
        let exited = loop {
            let found = events
                .lock()
                .unwrap()
                .iter()
                .find(|event| event.get("type").and_then(Value::as_str) == Some("exited"))
                .cloned();
            if let Some(event) = found {
                break event;
            }
            assert!(std::time::Instant::now() < deadline, "the reader never reported the exit");
            std::thread::sleep(Duration::from_millis(20));
        };
        assert_eq!(exited.get("released"), Some(&Value::Bool(true)));
        assert!(!app.chat().snapshot("s").running);
    }

    #[test]
    fn closing_chat_processes_preserves_unread_even_without_cached_status() {
        let _state_guard = crate::session_state::test_lock();
        for explicit in [false, true] {
            for unread in [false, true] {
                let app = ctx(&format!("close-unread-{explicit}-{unread}"));
                let sid = format!("close-{}", uuid::Uuid::new_v4());
                let (proc, stdout) = cat_process();
                app.chat().sessions.lock().unwrap().insert(sid.clone(), proc.clone());
                app.emit(&StatusSignal::event_name(&sid), StatusSignal::Agent {
                    agent: Some("claude".into()), state_source: Some("chat".into()),
                });
                crate::session_state::set_alive(&app, &sid, true);
                emit_state(&app, &sid, AgentState::Working);
                if !explicit {
                    emit_state(&app, &sid, AgentState::Waiting);
                    assert!(crate::session_state::snapshot()[&sid].unread, "a real reply must notify");
                }
                crate::session_state::set_unread(&app, &sid, unread);
                // Reproduce the old overflow path clearing a chat session's status cache via pty_kill.
                app.pty().kill(&sid, "test", crate::pty::session::KillReason::Close).unwrap();
                let states = Arc::new(Mutex::new(Vec::<Value>::new()));
                let captured = states.clone();
                app.listen(&StatusSignal::event_name(&sid), move |payload| {
                    captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
                });

                if explicit {
                    app.chat().stop(&app, &sid).unwrap();
                } else {
                    app.chat().detach(&app, &sid);
                }
                spawn_stdout_reader(app.clone(), sid.clone(), proc.clone(), stdout);
                let deadline = std::time::Instant::now() + Duration::from_secs(5);
                while states.lock().unwrap().is_empty() {
                    assert!(std::time::Instant::now() < deadline, "the exit never settled its state");
                    std::thread::sleep(Duration::from_millis(10));
                }
                let record = crate::session_state::snapshot()[&sid].clone();
                assert!(!record.alive);
                assert_eq!(record.agent_state.as_deref(), Some("waiting"));
                assert_eq!(record.unread, unread, "closing must preserve the existing marker");
                assert!(states.lock().unwrap().iter().all(|event| event["silent"] == true));
                while Arc::strong_count(&proc) > if explicit { 1 } else { 2 } {
                    assert!(std::time::Instant::now() < deadline, "the closed process reader did not exit");
                    std::thread::sleep(Duration::from_millis(10));
                }
            }
        }
    }

    #[test]
    fn explicit_stop_notifies_clients_and_late_exit_cannot_stop_a_replacement() {
        let _state_guard = crate::session_state::test_lock();
        for replace in [false, true] {
            let app = ctx(if replace { "stop-replaced" } else { "stop-working" });
            let sid = format!("stop-{}", uuid::Uuid::new_v4());
            let events = Arc::new(Mutex::new(Vec::<Value>::new()));
            let captured = events.clone();
            app.listen(&event_name(&sid), move |payload| {
                captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
            });
            let states = Arc::new(Mutex::new(Vec::<Value>::new()));
            let captured = states.clone();
            app.listen(&StatusSignal::event_name(&sid), move |payload| {
                captured.lock().unwrap().push(serde_json::from_str(payload).unwrap());
            });
            let (proc, stdout) = cat_process();
            app.chat().sessions.lock().unwrap().insert(sid.clone(), proc.clone());
            app.emit(&StatusSignal::event_name(&sid), StatusSignal::Agent {
                agent: Some("claude".into()), state_source: None,
            });
            crate::session_state::set_alive(&app, &sid, true);
            app.chat().send(&app, &sid, "first", Vec::new(), "queue").unwrap();
            app.chat().send(&app, &sid, "pending", Vec::new(), "queue").unwrap();
            assert!(app.chat().snapshot(&sid).turn_started_at.is_some());
            events.lock().unwrap().clear();
            states.lock().unwrap().clear();

            app.chat().stop(&app, &sid).unwrap();

            let snapshot = app.chat().snapshot(&sid);
            assert!(!snapshot.running);
            assert!(snapshot.turn_started_at.is_none());
            assert!(snapshot.queue.is_empty());
            assert!(!crate::session_state::snapshot()[&sid].alive);
            assert!(!crate::session_state::snapshot()[&sid].unread, "stopping a turn is not a new reply");
            assert_eq!(crate::session_state::snapshot()[&sid].agent_state.as_deref(), Some("waiting"));
            let stopped = events.lock().unwrap().clone();
            assert_eq!(stopped.iter().filter(|event| event["type"] == "exited").count(), 1);
            let exit = stopped.iter().find(|event| event["type"] == "exited").unwrap();
            assert_eq!(exit["released"], true);
            assert_eq!(exit["stderr"], "");
            assert!(stopped.iter().any(|event| event["type"] == "queued" && event["items"] == json!([])));
            assert!(states.lock().unwrap().iter().any(|event| event["state"] == "waiting"));

            let mut replacement_stdout = None;
            if replace {
                let (next, next_stdout) = cat_process();
                replacement_stdout = Some(next_stdout);
                app.chat().sessions.lock().unwrap().insert(sid.clone(), next);
                crate::session_state::set_alive(&app, &sid, true);
                app.chat().send(&app, &sid, "new turn", Vec::new(), "queue").unwrap();
            }
            let event_count = events.lock().unwrap().len();
            let state_count = states.lock().unwrap().len();
            // Delay the old reader until after removal/replacement to exercise the superseded guard.
            spawn_stdout_reader(app.clone(), sid.clone(), proc.clone(), stdout);
            let deadline = std::time::Instant::now() + Duration::from_secs(5);
            while Arc::strong_count(&proc) > 1 {
                assert!(std::time::Instant::now() < deadline, "the stopped process reader did not exit");
                std::thread::sleep(Duration::from_millis(10));
            }
            assert_eq!(events.lock().unwrap().len(), event_count, "old exit must not notify twice");
            assert_eq!(states.lock().unwrap().len(), state_count, "old exit must not overwrite state");
            assert_eq!(app.chat().snapshot(&sid).running, replace);
            assert_eq!(app.chat().snapshot(&sid).turn_started_at.is_some(), replace);
            assert_eq!(crate::session_state::snapshot()[&sid].alive, replace);
            app.chat().stop(&app, &sid).unwrap();
            drop(replacement_stdout);
        }
    }

    /// A session that has no process, or whose process already went, has nothing to release.
    #[test]
    fn detaching_without_a_running_process_is_a_no_op() {
        let app = ctx("detach-none");
        let m = manager_with_session("s");
        m.detach(&app, "missing");
        let proc = m.get("s").unwrap();
        proc.alive.store(false, Ordering::Relaxed);

        m.detach(&app, "s");

        assert!(!proc.released.load(Ordering::Relaxed));
    }

    #[test]
    fn rewind_trim_drops_the_target_and_everything_after_it() {
        let mut timeline = Timeline::default();
        timeline.upsert(ChatRow::User {
            id: "u1".into(), text: "one".into(), images: Vec::new(), at: None,
        });
        timeline.upsert(ChatRow::Assistant {
            id: "a1".into(), text: "answer one".into(), streaming: false, at: None, model: None, duration_ms: None,
        });
        timeline.upsert(ChatRow::User {
            id: "u2".into(), text: "two".into(), images: Vec::new(), at: None,
        });
        timeline.upsert(ChatRow::Assistant {
            id: "a2".into(), text: "answer two".into(), streaming: false, at: None, model: None, duration_ms: None,
        });

        assert!(timeline.trim_from_user("u2"));
        assert_eq!(timeline.rows.len(), 2);
        assert_eq!(timeline.rows[0].id(), "u1");
        assert_eq!(timeline.rows[1].id(), "a1");
        assert!(matches!(timeline.take_flush(), TimelineFlush::Replace(rows) if rows.len() == 2));
    }

    #[test]
    fn unknown_rewind_target_never_changes_or_replaces_the_timeline() {
        let mut timeline = Timeline::default();
        timeline.upsert(ChatRow::User {
            id: "u1".into(), text: "one".into(), images: Vec::new(), at: None,
        });
        timeline.take_dirty();

        assert!(!timeline.trim_from_user("missing"));
        assert_eq!(timeline.rows.len(), 1);
        assert!(matches!(timeline.take_flush(), TimelineFlush::None));
    }

    #[test]
    fn session_engine_guard_never_blocks_unrelated_sessions() {
        let app = ctx("per-session-engine-guard");
        app.db().conn.lock().unwrap().execute_batch(
            "INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0);
             INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s1','p','One','antigravity','chat',0);
             INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s2','p','Two','codex','chat',0);"
        ).unwrap();

        let guard_s1 = app.chat().engine_guard("s1");
        let other = app.clone();
        let (s1_tx, s1_rx) = mpsc::channel();
        let s1_worker = std::thread::spawn(move || {
            let res = other.chat().start(&other, "s1", SessionKind::Antigravity, None, "missing-fixture", None, None, None, None, None, &[], false);
            s1_tx.send(res).unwrap();
        });
        assert!(s1_rx.recv_timeout(Duration::from_millis(50)).is_err(), "same session must wait on its guard");

        // Unrelated session acquires its guard and runs start without waiting on s1.
        let other_s2 = app.clone();
        let (s2_tx, s2_rx) = mpsc::channel();
        let s2_worker = std::thread::spawn(move || {
            let res = other_s2.chat().start(&other_s2, "s2", SessionKind::Claude, None, "missing-fixture", None, None, None, None, None, &[], false);
            s2_tx.send(res).unwrap();
        });
        assert!(
            s2_rx.recv_timeout(Duration::from_secs(2)).expect("unrelated session must not be blocked by s1").is_err(),
            "s2 should reach spawn failure without waiting on s1"
        );
        s2_worker.join().unwrap();

        crate::db::repo::set_session_engine(&app.db().conn.lock().unwrap(), "s1", "tui").unwrap();
        drop(guard_s1);
        assert!(s1_rx.recv_timeout(Duration::from_secs(5)).unwrap().unwrap_err().contains("chat view"));
        s1_worker.join().unwrap();
    }

    #[test]
    fn unreapable_previous_process_times_out_cleanly_without_wedging_starts_or_stops() {
        let app = ctx("unreapable-prev-child");
        app.db().conn.lock().unwrap().execute_batch(
            "INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','Recovery','/tmp',0);
             INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s1','p','Stuck','antigravity','chat',0);
             INSERT INTO sessions(id,project_id,name,kind,engine,created_at) VALUES ('s2','p','Healthy','claude','chat',0);"
        ).unwrap();

        let stuck = inert_process(SessionKind::Antigravity);
        stuck.alive.store(false, Ordering::Relaxed);
        stuck.turn.lock().unwrap().running = true;
        stuck.simulate_unreapable.store(true, Ordering::Relaxed);
        *stuck.reap_timeout_override.lock().unwrap() = Some(Duration::from_millis(30));
        app.chat().sessions.lock().unwrap().insert("s1".into(), stuck.clone());

        let err = app
            .chat()
            .start(&app, "s1", SessionKind::Antigravity, None, "missing-fixture", None, None, None, None, None, &[], false)
            .expect_err("unreapable previous child should return bounded error");
        assert!(err.contains("did not exit after termination"), "unexpected error: {err}");
        assert!(!stuck.turn.lock().unwrap().running);
        assert!(stuck.reaper_spawned.load(Ordering::Relaxed));
        assert!(!app.chat().sessions.lock().unwrap().contains_key("s1"));

        // Interrupting s1 returns cleanly instead of hanging on callbacks.
        assert!(app.chat().interrupt(&app, "s1").is_err());

        // Stopping another session whose child refuses to reap also returns in bounded time.
        let stuck_stop = inert_process(SessionKind::Claude);
        stuck_stop.simulate_unreapable.store(true, Ordering::Relaxed);
        *stuck_stop.reap_timeout_override.lock().unwrap() = Some(Duration::from_millis(30));
        app.chat().sessions.lock().unwrap().insert("s2".into(), stuck_stop.clone());
        app.chat().stop(&app, "s2").expect("stop should finish even when child reap times out");
        assert!(!app.chat().is_alive("s2"));

        stuck.simulate_unreapable.store(false, Ordering::Relaxed);
        stuck_stop.simulate_unreapable.store(false, Ordering::Relaxed);
    }

    #[test]
    fn streaming_flushes_emit_linear_utf16_row_deltas_instead_of_quadratic_full_rows() {
        let app = ctx("streaming-row-deltas");
        let events = Arc::new(Mutex::new(Vec::<Value>::new()));
        let seen = events.clone();
        let _un = app.listen("chat://event/s", move |payload| {
            if let Ok(value) = serde_json::from_str::<Value>(payload) {
                seen.lock().unwrap().push(value);
            }
        });
        let proc = inert_process(SessionKind::Antigravity);
        let mut built = String::new();
        let paragraph = "Streaming incremental response body over a constrained VPN SSH tunnel without repeating prior paragraphs. ";
        for step in 0..40 {
            built.push_str(&format!("chunk-{step} 🚀 汉字 {paragraph}\n"));
            proc.timeline.lock().unwrap().upsert(ChatRow::Assistant {
                id: "a1".into(),
                text: built.clone(),
                streaming: step < 39,
                model: Some("gemini".into()),
                at: Some(1_700_000_000_000),
                duration_ms: None,
            });
            flush_timeline_now(&app, "s", &proc);
        }
        proc.timeline.lock().unwrap().finish_latest_turn(4321);
        flush_timeline_now(&app, "s", &proc);

        let emitted = events.lock().unwrap().clone();
        assert_eq!(emitted.len(), 41);
        assert_eq!(emitted[0]["type"], "rows");
        let mut reconstructed = emitted[0]["rows"][0]["text"].as_str().unwrap().to_string();
        let mut total_wire_bytes = serde_json::to_vec(&emitted[0]).unwrap().len();
        for frame in &emitted[1..] {
            assert_eq!(frame["type"], "rowDelta");
            assert!(frame["rows"].as_array().unwrap().is_empty());
            let delta = &frame["deltas"][0];
            assert_eq!(delta["id"], "a1");
            assert!(delta.get("model").is_none(), "unchanged model metadata should not repeat on every 60ms delta");
            assert_eq!(delta["offset"].as_u64().unwrap() as usize, reconstructed.encode_utf16().count());
            reconstructed.push_str(delta["append"].as_str().unwrap());
            total_wire_bytes += serde_json::to_vec(frame).unwrap().len();
        }
        assert_eq!(reconstructed, built);
        assert_eq!(emitted[40]["deltas"][0]["streaming"], false);
        assert_eq!(emitted[40]["deltas"][0]["durationMs"], 4321);
        let quadratic_wire_bytes = (1..=40).map(|k| built.len() * k / 40 + 180).sum::<usize>() + built.len() + 180;
        assert!(
            total_wire_bytes <= built.len() + emitted.len() * 220 && total_wire_bytes * 5 < quadratic_wire_bytes,
            "40 incremental flushes should stay linear (<= text + envelope overhead and < 20% of quadratic resend {quadratic_wire_bytes}), got {total_wire_bytes} bytes for {} bytes",
            built.len()
        );
        let _ = proc.child.lock().unwrap().wait();
    }
}
