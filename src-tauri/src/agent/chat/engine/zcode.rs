//! ZCode inside the chat engine: one `zcode app-server` process, its V4 conversation subscription, and the
//! timeline it produces.
//!
//! The server owns the conversation and projects it into rows; this module subscribes to them and mirrors
//! each into the view. A new conversation is created lazily by the first message (`createSession`), a resumed
//! one is opened by subscribing to it, which also restores it from ZCode's own store. Every user turn carries
//! the session's model, reasoning level and permission mode, so a change made in the composer needs no
//! separate request: the next message applies it.
//!
//! A turn is the engine's from the moment it sends a message until the `turnHeader` row that message opened
//! reaches a terminal state. Approvals and questions appear as the snapshot's pending interactions; they
//! become permission cards and are answered with `resolveInteraction`. The legacy reverse requests the server
//! raises for the same prompts in parallel are left unanswered: the first answer to arrive wins, and ours
//! travels the V4 path.
//!
//! A fork opens on its source conversation only to learn which reply to branch from. None of the source's rows
//! are drawn; the server copies the conversation, `forkAssistant` names the copy, and the process then follows
//! it as an ordinary resumed conversation. The workspace is left alone: ZCode's `session/fork` would restore
//! files to a checkpoint, in the directory the source is still using.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::Ordering;
use std::sync::Arc;

use base64::Engine as _;
use serde_json::{json, Value};

use super::{emit, emit_state, handle_turn_end, reset_event, start_waiting_message, ChatProcess, ChatRow};
use crate::agent::chat::protocol::ChatImage;
use crate::agent::chat::zcode_protocol::{self as wire, Incoming};
use crate::host::AppCtx;
use crate::pty::AgentState;

/// Rows older than the subscription's tail are paged in after it, at most this many.
const HISTORY_ROW_LIMIT: usize = 5000;

/// How far a forked session's process has come in branching off its source.
#[derive(Clone, Copy, Default, PartialEq)]
enum Fork {
    /// Not a fork, or the branch exists and the process follows it.
    #[default]
    None,
    /// Subscribed to the source; its snapshot names the reply to branch from.
    AwaitingSource,
    /// The command has gone out. Whatever else the source sends is not this conversation's.
    Requested,
}

/// First user turn accepted onto the timeline while the ZCode handshake or subscription is still running.
#[derive(Clone)]
pub(in crate::agent::chat::engine) struct StartupPrompt {
    pub id: String,
    pub text: String,
    pub images: Vec<ChatImage>,
    pub sent_at: u64,
}

/// Everything the engine keeps about the ZCode side of one session.
#[derive(Default)]
pub(super) struct ZcodeState {
    /// The subscription's connection identity; ZCode scopes deltas and resyncs to it.
    connection_id: String,
    subscription_id: Option<String>,
    subscribed: bool,
    /// The last frame sequence applied, so a gap can ask for a fresh snapshot.
    last_seq: Option<u64>,
    /// Raw projected rows by server row id, kept so streaming deltas can be applied to them.
    rows: HashMap<i64, Value>,
    /// Commands this engine sent with a user message, mapped to the view row that message already drew.
    own_inputs: HashMap<String, String>,
    /// The command whose turn the engine is waiting on, and the turn header it opened once seen.
    awaiting: Option<String>,
    awaited_turn: Option<i64>,
    /// A turn that started without this engine, such as a queued input ZCode drained itself.
    foreign_turn: Option<i64>,
    /// Interaction ids currently shown as cards.
    interactions: HashSet<String>,
    /// The latest error the server reported for the session, drawn when a turn fails.
    last_error: Option<String>,
    /// Error row id written with the generic fallback when `turnHeader` failed before `control.lastError` arrived.
    fallback_error_row: Option<String>,
    /// The model catalogue in the composer's shape.
    pub(super) models: Vec<Value>,
    /// Large frames arrive as fragments sharing a logical id.
    fragments: HashMap<String, Vec<Option<String>>>,
    history_requested: bool,
    /// Whether the draft session used to fetch the model and command catalogues has been requested.
    catalog_requested: bool,
    /// Deferred until the parked opening turn finishes sending so the draft session never runs ahead of it.
    catalog_deferred: bool,
    /// User input rows whose image attachments have already been scheduled for async hydration.
    fetched_attachment_rows: HashSet<i64>,
    /// Hydrated image attachments by server row id so subsequent row upserts keep loaded images.
    hydrated_images: HashMap<i64, Vec<ChatImage>>,
    /// Hydrated child rows for ZCode `subagent` rows by server row id.
    hydrated_subagents: HashMap<i64, Vec<ChatRow>>,
    /// Last subagent status fetched per server row id so completion triggers a final refresh.
    subagent_fetch_states: HashMap<i64, String>,
    /// A resumed conversation becomes ready with its first snapshot, not with the subscription's answer:
    /// the answer arrives before the history it opens, and a message drawn in between would sit above it.
    ready_on_snapshot: bool,
    /// Row ids inserted from ZCode's local SQLite store before the first V4 snapshot arrives.
    prefilled_ids: HashSet<String>,
    /// First message accepted onto the timeline before the process becomes ready.
    pub(in crate::agent::chat::engine) startup_prompt: Option<StartupPrompt>,
    /// Set once startup fails so a concurrent or later send never parks a prompt on a dead handshake.
    pub(in crate::agent::chat::engine) startup_failed: bool,
    /// Set once `mark_ready` consumes any `startup_prompt` and marks the process ready.
    pub(in crate::agent::chat::engine) startup_finished: bool,
    fork: Fork,
    /// A `zcode login` the account panel started and is waiting on.
    pub(in crate::agent::chat::engine) login: Option<Arc<std::sync::Mutex<std::process::Child>>>,
    /// The saved account, which the server hears from this client; see `agent::zcode_account`.
    account: Option<Arc<crate::agent::zcode_account::Account>>,
    /// The conversation state the last frame left it in. Row actions are compare-and-set against both.
    revision: Option<u64>,
    log_epoch: Option<String>,
    /// A rewind the view has shown and ZCode has not yet applied; see `rewind`.
    pending_edit: Option<PendingEdit>,
    /// The permission mode the session last reported. An edit carries no mode of its own.
    mode: Option<String>,
    /// Non-shipped cached/runtime `zcode-builtin.json` pinned for this process, so a schema rejection on exit
    /// can mark it incompatible and let the next start fall back to the release's shipped config.
    pub(in crate::agent::chat::engine) remote_builtin: Option<std::path::PathBuf>,
}

impl ZcodeState {
    pub(super) fn with_remote_builtin(remote_builtin: Option<std::path::PathBuf>) -> Self {
        Self { remote_builtin, ..Self::default() }
    }
}

/// A rewind of the latest message, waiting for the message that replaces it. ZCode moves a conversation back
/// only by editing its latest query (`editUserQuery`), which removes that turn and runs the new text in one
/// command; there is no rewind on its own. The view drops the turn at once and puts the text back in the
/// composer, and the next message sent becomes the edit.
#[derive(Clone)]
struct PendingEdit {
    /// The query row, as `editUserQuery` names it.
    target: Value,
    /// The first server row the edit removes (the turn header). Rows from here on stay out of the view.
    from: i64,
    /// Restore the turn's file changes as well.
    files: bool,
    /// The view rows the rewind dropped. ZCode still holds the turn, so a refused edit puts them back.
    rows: Vec<ChatRow>,
}

/// The view's code for a signed-in account the platform says has no usable plan (1113):
/// `zcode_plan_unavailable:<platform>:<the provider's own words>`.
const PLAN_UNAVAILABLE: &str = "zcode_plan_unavailable";
/// The view's code for a signed-in account ZCode lists no model for: `zcode_no_models:<platform>`. No plan
/// of that platform was found in the sign-in, which is not the same as the platform refusing one.
const NO_MODELS: &str = "zcode_no_models";

/// Z.ai and BigModel answer 1113 when the account has no plan package or its quota is spent. Said as it
/// is, it reads like a billing fault; the view names the platform signed in to and how to switch instead.
fn plan_error(proc: &ChatProcess, message: String) -> String {
    if !message.contains("[1113]") {
        return message;
    }
    let account = proc.zcode.lock().unwrap().account.clone();
    match account.and_then(|account| account.signed_in()) {
        Some(platform) => format!("{PLAN_UNAVAILABLE}:{platform}:{message}"),
        None => message,
    }
}

/// Extract the most informative error text from a ZCode `control` object.
fn control_error(control: &Value) -> Option<String> {
    let last = control.get("lastError")?;
    for key in ["message", "underlyingErrorMessage", "detail", "underlyingErrorDetail"] {
        if let Some(message) = last
            .get(key)
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|m| !m.is_empty())
        {
            return Some(message.to_string());
        }
    }
    None
}

fn workspace(proc: &ChatProcess) -> Result<String, String> {
    proc.cwd
        .clone()
        .filter(|cwd| !cwd.trim().is_empty())
        .ok_or_else(|| "ZCode needs a working directory for this conversation".to_string())
}

fn apply_prefill(proc: &ChatProcess, rows: Vec<ChatRow>) {
    if rows.is_empty() {
        return;
    }
    let ids: HashSet<String> = rows.iter().map(|row| row.id().to_string()).collect();
    proc.zcode.lock().unwrap().prefilled_ids = ids;
    proc.timeline.lock().unwrap().replace_all(rows);
}

/// Show the recorded conversation while `zcode app-server` boots and subscribes, so a resumed view does
/// not go blank or show only a parked opening message before the first V4 snapshot arrives.
pub(super) fn prefill(proc: &Arc<ChatProcess>, native: &str) {
    if let Ok(rows) = super::super::history::replay(crate::models::SessionKind::Zcode, native) {
        apply_prefill(proc, rows);
    }
}

/// Send the opening requests: the saved account, without which the server holds no plan and lists no model,
/// and a capability probe that also waits out ZCode's storage start. The draft session that fetches the
/// model catalogue and slash commands is deferred until the conversation is ready (and after any parked
/// first message is dispatched) so its workspace/MCP initialization never delays `v4/conversation/subscribe`
/// or the opening turn.
pub(super) fn bootstrap(proc: &Arc<ChatProcess>, account: Option<crate::agent::zcode_account::Account>, fork: bool) {
    let account = account.map(Arc::new);
    {
        let mut state = proc.zcode.lock().unwrap();
        state.connection_id = format!("velaterm-{}", uuid::Uuid::new_v4());
        state.account = account.clone();
        state.fork = if fork { Fork::AwaitingSource } else { Fork::None };
    }
    if let Some(params) = account.and_then(|account| account.config()) {
        let id = proc.request_id("zcode_account");
        let _ = proc.write(&wire::request(&id, "provider/updateAccountConfig", params));
    }
    let id = proc.request_id("zcode_capabilities");
    let _ = proc.write(&wire::request(&id, "runtime/capabilities", json!({})));
}

fn apply_catalog_result(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, result: &Value) {
    let available = result
        .pointer("/settings/model/available")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let models = wire::to_chat_models(&available);
    if !models.is_empty() {
        proc.zcode.lock().unwrap().models = models;
        emit(app, session_id, json!({"type":"models"}));
    }
    if let Some(commands) = result.get("slashCommands").and_then(Value::as_array) {
        update_commands(app, session_id, proc, commands);
    }
    // The draft only existed to answer this; release it.
    if let Some(draft) = result.pointer("/session/sessionId").and_then(Value::as_str) {
        let id = proc.request_id("zcode_close_draft");
        let _ = proc.write(&wire::request(&id, "session/close", json!({"sessionId": draft})));
    }
}

fn fetch_presentation(proc: &Arc<ChatProcess>, cwd: &str) {
    let ws = json!({"workspacePath": cwd, "workspaceKey": cwd});
    let pres_id = proc.request_id("zcode_presentation");
    let _ = proc.write(&wire::request(
        &pres_id,
        "workspace/readPresentation",
        json!({"workspace": ws}),
    ));
}

/// Request a throwaway draft session and workspace presentation once per process to populate the model and
/// slash-command catalogues (including workspace custom commands and plugin skills).
fn fetch_catalog(proc: &Arc<ChatProcess>) {
    let should_request = {
        let mut state = proc.zcode.lock().unwrap();
        !std::mem::replace(&mut state.catalog_requested, true)
    };
    if !should_request {
        return;
    }
    if let Ok(cwd) = workspace(proc) {
        let ws = json!({"workspacePath": cwd, "workspaceKey": cwd});
        let id = proc.request_id("zcode_catalog");
        let _ = proc.write(&wire::request(
            &id,
            "session/create",
            json!({"workspace": ws}),
        ));
        fetch_presentation(proc, &cwd);
    }
}

/// Whether `send_turn` needs the model catalogue before building `modelSelection` so it can supply a
/// model's required default reasoning level when the user picked a model without an explicit effort.
fn needs_catalog_for_selection(proc: &ChatProcess) -> bool {
    let has_model = proc.model.lock().unwrap().is_some();
    let has_effort = proc
        .effort
        .lock()
        .unwrap()
        .as_deref()
        .is_some_and(|e| !e.trim().is_empty());
    has_model && !has_effort && proc.zcode.lock().unwrap().models.is_empty()
}

/// Synchronously load the model catalogue on the sending worker thread before dispatching a turn that
/// carries a model without an explicit reasoning level.
fn fetch_catalog_sync(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, cwd: &str) {
    let ws = json!({"workspacePath": cwd, "workspaceKey": cwd});
    if let Ok(result) = proc.request_and_wait("zcode_catalog_sync", |id| {
        wire::request(id, "session/create", json!({"workspace": ws}))
    }) {
        apply_catalog_result(app, session_id, proc, &result);
        let should_fetch_presentation = {
            let mut state = proc.zcode.lock().unwrap();
            state.catalog_deferred = false;
            !std::mem::replace(&mut state.catalog_requested, true)
        };
        if should_fetch_presentation {
            fetch_presentation(proc, cwd);
        }
    }
}

fn update_commands(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, raw_commands: &[Value]) {
    let normalized = wire::slash_commands(raw_commands);
    if normalized.is_empty() {
        return;
    }
    let merged = {
        let mut guard = proc.commands.lock().unwrap();
        let next = wire::merge_slash_commands(&guard, &normalized);
        if next == *guard {
            return;
        }
        *guard = next.clone();
        next
    };
    emit(app, session_id, json!({"type":"commands","commands":merged}));
}

// ─────────────────────────── Incoming ───────────────────────────

pub(super) fn handle_line(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, line: &str) {
    let Some(incoming) = wire::parse_line(line) else { return };
    match incoming {
        Incoming::Response { id, result, error } => handle_response(app, session_id, proc, &id, result, error),
        Incoming::Request { id, method, params } => match method.as_str() {
            "session/requestRuntimePreferences" => {
                let _ = proc.write(&wire::reply(&id, json!({"nativeSearchEnhancementsEnabled": false})));
            }
            // Before each model call on a plan: the plan's API key, which the desktop app supplies too.
            "interaction/requestProviderRuntimeHeaders" => {
                let account = proc.zcode.lock().unwrap().account.clone();
                match account {
                    // An OAuth sign-in exchanges its token with the platform first; this thread reads the
                    // agent's output and must not wait on the network.
                    Some(account) if account.runtime_headers_need_network(&params) => {
                        let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
                        std::thread::spawn(move || {
                            let outcome = account.runtime_headers_outcome(&params);
                            if outcome.signed_out {
                                super::auth::zcode::require(&app, &session_id, &proc);
                            }
                            let _ = proc.write(&wire::reply(&id, outcome.reply));
                        });
                    }
                    Some(account) => {
                        let outcome = account.runtime_headers_outcome(&params);
                        if outcome.signed_out {
                            super::auth::zcode::require(app, session_id, proc);
                        }
                        let _ = proc.write(&wire::reply(&id, outcome.reply));
                    }
                    None => {
                        super::auth::zcode::require(app, session_id, proc);
                        let refusal = json!({"headersApplied": false, "errorMessage": "Sign in to ZCode to use this plan."});
                        let _ = proc.write(&wire::reply(&id, refusal));
                    }
                }
            }
            // Official built-in MCP servers and plugin commands request platform auth headers from the host.
            "interaction/requestOfficialMcpAuthHeaders" => {
                let account = proc.zcode.lock().unwrap().account.clone();
                match account {
                    // An OAuth sign-in may exchange a project token over the network; keep the stdout reader
                    // thread non-blocking by resolving it on a worker thread.
                    Some(account) if account.official_mcp_auth_headers_need_network(&params) => {
                        let proc = proc.clone();
                        std::thread::spawn(move || {
                            let _ = proc.write(&wire::reply(&id, account.official_mcp_auth_headers(&params)));
                        });
                    }
                    Some(account) => {
                        let _ = proc.write(&wire::reply(&id, account.official_mcp_auth_headers(&params)));
                    }
                    None => {
                        let _ = proc.write(&wire::reply(&id, json!({"ok": false, "reason": "official_auth_unavailable"})));
                    }
                }
            }
            // Answered through the V4 interaction instead; see the module documentation.
            "interaction/requestPermission" | "interaction/requestUserInput" => {}
            _ => {
                let _ = proc.write(&wire::reply_unsupported(&id));
            }
        },
        Incoming::Notification { method, params } => match method.as_str() {
            "v4/conversation/frame" => {
                let frame = {
                    let mut state = proc.zcode.lock().unwrap();
                    wire::decode_frame(&params, &mut state.fragments)
                };
                if let Some(frame) = frame {
                    handle_frame(app, session_id, proc, &frame);
                }
            }
            "startup/storageState" if params.get("phase").and_then(Value::as_str) == Some("failed") => {
                let code = params.get("errorCode").and_then(Value::as_str).unwrap_or("unknown");
                emit(app, session_id, json!({"type":"error","message":format!("ZCode could not open its session store ({code})")}));
            }
            _ => {}
        },
    }
}

fn handle_response(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    id: &str,
    result: Value,
    error: Option<String>,
) {
    let kind = proc.pending.lock().unwrap().remove(id);
    if let Some(waiter) = proc.waiters.lock().unwrap().remove(id) {
        let _ = waiter.send(match error {
            Some(message) => Err(message),
            None => Ok(result),
        });
        return;
    }
    match kind {
        Some("zcode_capabilities") => {
            if let Some(message) = error {
                fail_start(app, session_id, proc, Some(&format!("ZCode could not start: {message}")));
                return;
            }
            let resume = proc.agent_session_id.lock().unwrap().clone();
            match resume {
                Some(native) => subscribe(proc, &native),
                // A new conversation is created by its first message; nothing else has to happen first.
                None => mark_ready(app, session_id, proc),
            }
        }
        // A refusal leaves every plan unentitled, which the first message then reports as signed out.
        Some("zcode_account") => {
            crate::diagnostics::record(if error.is_some() { "WARN" } else { "INFO" }, "zcode_account_config", json!({
                "sessionId": session_id, "status": result.get("status"), "providerCount": result.get("providerCount"), "error": error,
            }));
        }
        Some("zcode_subscribe") => {
            if let Some(message) = error {
                fail_start(app, session_id, proc, Some(&format!("ZCode could not open this conversation: {message}")));
                return;
            }
            on_subscribed(proc, &result);
        }
        Some("zcode_catalog") => {
            apply_catalog_result(app, session_id, proc, &result);
        }
        Some("zcode_presentation") => {
            if error.is_none() {
                if let Some(commands) = result.get("slashCommands").and_then(Value::as_array) {
                    update_commands(app, session_id, proc, commands);
                }
            }
        }
        Some("zcode_command") => {
            if let Some(message) = error.or_else(|| (!wire::ack_ok(&result)).then(|| wire::ack_error(&result))) {
                emit(app, session_id, json!({"type":"error","message":message}));
            }
        }
        _ => {}
    }
}

fn mark_ready(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let (startup_prompt, opening) = {
        let mut state = proc.zcode.lock().unwrap();
        state.startup_finished = true;
        let prompt = state.startup_prompt.take();
        let opening = !proc.ready.swap(true, Ordering::Relaxed);
        if opening && prompt.is_some() {
            state.catalog_deferred = true;
        }
        (prompt, opening)
    };
    if let Some(prompt) = startup_prompt {
        let outcome = super::claim_native_writer(app, proc)
            .and_then(|()| dispatch(app, session_id, proc, &prompt.id, &prompt.text, &prompt.images));
        match outcome {
            Ok(()) => {
                emit_state(app, session_id, AgentState::Working);
                return;
            }
            Err(message) => {
                if proc.timeline.lock().unwrap().remove_row(&prompt.id) {
                    super::flush_timeline_now(app, session_id, proc);
                }
                {
                    let mut turn = proc.turn.lock().unwrap();
                    turn.running = false;
                    turn.started_at = None;
                }
                emit(app, session_id, json!({"type":"unsent","id":prompt.id,"text":prompt.text,"images":prompt.images}));
                emit(app, session_id, json!({"type":"error","message":message}));
                emit(app, session_id, json!({"type":"turnCompleted"}));
                emit_state(app, session_id, AgentState::Waiting);
                if std::mem::take(&mut proc.zcode.lock().unwrap().catalog_deferred) {
                    fetch_catalog(proc);
                }
                start_waiting_message(app, session_id, proc);
                return;
            }
        }
    }
    if opening {
        fetch_catalog(proc);
        emit_state(app, session_id, AgentState::Waiting);
        start_waiting_message(app, session_id, proc);
    }
}

/// Return any parked opening message to the composer when the process exits before becoming ready.
pub(super) fn finish(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let startup_prompt = {
        let mut state = proc.zcode.lock().unwrap();
        state.startup_failed = true;
        state.startup_prompt.take()
    };
    if let Some(prompt) = startup_prompt {
        if proc.timeline.lock().unwrap().remove_row(&prompt.id) {
            super::flush_timeline_now(app, session_id, proc);
        }
        emit(app, session_id, json!({"type":"turnCompleted"}));
        emit(app, session_id, json!({"type":"unsent","id":prompt.id,"text":prompt.text,"images":prompt.images}));
    }
}

/// Abort a failed startup handshake: return any parked opening message to the composer and close the process
/// so the next send starts a fresh process instead of stalling on a dead one.
fn fail_start(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, message: Option<&str>) {
    let startup_prompt = {
        let mut state = proc.zcode.lock().unwrap();
        state.startup_failed = true;
        state.startup_prompt.take()
    };
    if let Some(ref prompt) = startup_prompt {
        if proc.timeline.lock().unwrap().remove_row(&prompt.id) {
            super::flush_timeline_now(app, session_id, proc);
        }
    }
    let had_running_turn = {
        let mut turn = proc.turn.lock().unwrap();
        let was = turn.running || turn.started_at.is_some();
        turn.running = false;
        turn.started_at = None;
        was
    };
    if startup_prompt.is_some() || had_running_turn {
        emit(app, session_id, json!({"type":"turnCompleted"}));
    }
    if let Some(prompt) = startup_prompt {
        emit(app, session_id, json!({"type":"unsent","id":prompt.id,"text":prompt.text,"images":prompt.images}));
    }
    if let Some(message) = message {
        emit(app, session_id, json!({"type":"error","message":message}));
    }
    super::fail_codex_start(app, session_id, proc);
}

fn subscribe(proc: &Arc<ChatProcess>, native: &str) {
    let Ok(cwd) = workspace(proc) else { return };
    let connection = proc.zcode.lock().unwrap().connection_id.clone();
    let id = proc.request_id("zcode_subscribe");
    let _ = proc.write(&wire::request(&id, "v4/conversation/subscribe", wire::subscribe_params(native, &connection, &cwd)));
}

fn on_subscribed(proc: &Arc<ChatProcess>, result: &Value) {
    let mut state = proc.zcode.lock().unwrap();
    state.subscribed = true;
    state.subscription_id = result
        .pointer("/ack/subscriptionId")
        .and_then(Value::as_str)
        .map(str::to_string);
    if let Some(epoch) = result.pointer("/ack/logEpoch").and_then(Value::as_str) {
        state.log_epoch = Some(epoch.to_string());
    }
    if proc.ready.load(Ordering::Relaxed) {
        return;
    }
    // The snapshot frame follows this answer; readiness waits for it. See `ready_on_snapshot`.
    state.ready_on_snapshot = true;
}

/// Record the native conversation id, the way every other driver does once the agent names it.
fn adopt_session(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, id: &str) -> bool {
    if !super::verify_native_identity(app, session_id, proc, id) {
        return false;
    }
    let previous = proc.agent_session_id.lock().unwrap().clone();
    if previous.as_deref() != Some(id) {
        *proc.agent_session_id.lock().unwrap() = Some(id.to_string());
        let changed = {
            let conn = app.db().conn.lock().unwrap();
            crate::db::repo::set_agent_session_id(&conn, session_id, id, proc.kind).unwrap_or(false)
        };
        if changed {
            app.emit(crate::host::TREE_CHANGED, ());
        }
    }
    let model = proc.model.lock().unwrap().clone();
    emit(app, session_id, json!({"type":"session","agentSessionId":id,"model":model}));
    true
}

// ─────────────────────────── Fork ───────────────────────────

/// The source's snapshot arrived: branch from its latest reply. The command waits on the reader thread that
/// delivers its answer, so it runs on its own.
fn begin_fork(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, snapshot: &Value) {
    {
        let mut state = proc.zcode.lock().unwrap();
        if state.fork != Fork::AwaitingSource {
            return;
        }
        state.fork = Fork::Requested;
    }
    let Some(target) = wire::fork_target(snapshot) else {
        fail_fork(app, session_id, proc, wire::FORK_NOT_READY, "noForkableReply");
        return;
    };
    let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
    std::thread::spawn(move || {
        if let Err((message, reason)) = run_fork(&app, &session_id, &proc, target) {
            fail_fork(&app, &session_id, &proc, message, &reason);
        }
    });
}

fn request_fork(proc: &Arc<ChatProcess>, source: &str, target: &wire::ForkTarget) -> Result<Value, (&'static str, String)> {
    let command_id = uuid::Uuid::new_v4().to_string();
    proc.request_and_wait("zcode_send", |id| wire::fork_command(id, &command_id, source, target, super::now_ms()))
        .map_err(|error| (wire::FORK_FAILED, error))
}

/// Create the branch and move this process onto it. An `Err` carries the user's message and the logged reason.
fn run_fork(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    mut target: wire::ForkTarget,
) -> Result<(), (&'static str, String)> {
    let source = proc.agent_session_id.lock().unwrap().clone()
        .ok_or((wire::FORK_FAILED, "noSource".to_string()))?;
    let mut answer = request_fork(proc, &source, &target)?;
    // Opening the source can move its revision after the snapshot was taken; the reply is still the same one.
    if let Some(revision) = wire::stale_revision(&answer) {
        target.revision = revision;
        answer = request_fork(proc, &source, &target)?;
    }
    if !wire::ack_ok(&answer) {
        return Err((wire::fork_refusal(&answer), wire::ack_error(&answer)));
    }
    let child = answer
        .pointer("/result/sessionId")
        .and_then(Value::as_str)
        .ok_or((wire::FORK_FAILED, "noChildSession".to_string()))?
        .to_string();
    // Adopting also clears the pending fork, so the next launch resumes the branch. A refusal has already
    // been reported and the process stopped.
    if !adopt_session(app, session_id, proc, &child) {
        return Ok(());
    }
    {
        let mut state = proc.zcode.lock().unwrap();
        state.fork = Fork::None;
        state.last_seq = None;
        state.subscription_id = None;
        state.subscribed = false;
    }
    let id = proc.request_id("zcode_close_source");
    let _ = proc.write(&wire::request(&id, "session/close", json!({"sessionId": source})));
    subscribe(proc, &child);
    Ok(())
}

/// Stop rather than become ready. This process still points at the source, and a message sent now would land
/// in it. The session stays a pending fork, so opening it again tries again.
fn fail_fork(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, message: &str, reason: &str) {
    crate::diagnostics::record("WARN", "zcode_fork_failed", json!({"sessionId": session_id, "reason": reason}));
    fail_start(app, session_id, proc, Some(message));
}

/// Whether this process is in the middle of a turn, its own or one ZCode started from its queue.
pub(super) fn busy(proc: &ChatProcess) -> bool {
    let running = proc.turn.lock().unwrap().running;
    running || proc.zcode.lock().unwrap().foreign_turn.is_some()
}

// ─────────────────────────── Frames ───────────────────────────

fn handle_frame(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, frame: &Value) {
    let native = proc.agent_session_id.lock().unwrap().clone();
    let topic = frame.get("topic").and_then(Value::as_str).unwrap_or("");
    if native.as_deref().map(|id| format!("conversation/{id}")).as_deref() != Some(topic) {
        return;
    }
    let Some(payload) = frame.get("payload") else { return };
    if proc.zcode.lock().unwrap().fork != Fork::None {
        if let Some(snapshot) = payload.get("snapshot").filter(|_| payload.get("kind").and_then(Value::as_str) == Some("snapshot")) {
            begin_fork(app, session_id, proc, snapshot);
        }
        return;
    }
    let from = frame.get("fromSeq").and_then(Value::as_u64);
    let to = frame.get("toSeq").and_then(Value::as_u64);
    let snapshot = payload.get("kind").and_then(Value::as_str) == Some("snapshot");
    {
        let mut state = proc.zcode.lock().unwrap();
        if !snapshot && state.last_seq.is_some() && from.is_some() && state.last_seq != from {
            // A delta frame that does not continue the last one cannot be applied safely; ask for a snapshot.
            state.last_seq = None;
            let subscription = state.subscription_id.clone();
            let connection = state.connection_id.clone();
            drop(state);
            let id = proc.request_id("zcode_resync");
            let _ = proc.write(&wire::request(&id, "v4/conversation/resync", json!({
                "topic": topic, "connectionId": connection, "subscriptionId": subscription,
                "base": Value::Null, "forceSnapshot": true,
            })));
            return;
        }
        state.last_seq = to.or(state.last_seq);
    }
    if snapshot {
        if let Some(snapshot) = payload.get("snapshot") {
            apply_snapshot(app, session_id, proc, snapshot);
        }
        return;
    }
    if let Some(deltas) = payload.get("deltas").and_then(Value::as_array) {
        // ZCode's `onTurnError` emits `row.upserted` (`turnHeader`, `state: "failed"`) before
        // `state.updated` (`control.lastError`) in the same frame; capture any non-empty error first so
        // `turn_header` draws the actual cause instead of the generic fallback.
        for delta in deltas {
            if delta.get("op").and_then(Value::as_str) == Some("state.updated") {
                if let Some(message) = delta.pointer("/patch/control").and_then(control_error) {
                    proc.zcode.lock().unwrap().last_error = Some(message);
                }
            }
        }
        for delta in deltas {
            apply_delta(app, session_id, proc, delta);
        }
    }
}

fn apply_snapshot(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, snapshot: &Value) {
    {
        let mut state = proc.zcode.lock().unwrap();
        state.revision = snapshot.get("revision").and_then(Value::as_u64).or(state.revision);
        if let Some(epoch) = snapshot.get("logEpoch").and_then(Value::as_str) {
            state.log_epoch = Some(epoch.to_string());
        }
    }
    for key in ["config", "control", "usage", "pendingInteractions"] {
        if let Some(value) = snapshot.get(key) {
            apply_state(app, session_id, proc, key, value);
        }
    }
    let window: Vec<Value> = snapshot
        .pointer("/rows/window")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let mut converted: Vec<ChatRow> = Vec::with_capacity(window.len());
    let mut converted_at: HashMap<String, usize> = HashMap::with_capacity(window.len());
    let mut hydrate_targets: Vec<(i64, &Value)> = Vec::new();
    for row in &window {
        let Some(raw_id) = row.get("rowId").and_then(Value::as_i64) else { continue };
        proc.zcode.lock().unwrap().rows.insert(raw_id, row.clone());
        if row.get("kind").and_then(Value::as_str) == Some("turnHeader") {
            turn_header(app, session_id, proc, raw_id, row);
            continue;
        }
        if let Some(view) = convert_visible_row(proc, raw_id, row) {
            let id = view.id().to_string();
            match converted_at.get(&id) {
                Some(&idx) => converted[idx] = view,
                None => {
                    converted_at.insert(id, converted.len());
                    converted.push(view);
                }
            }
            hydrate_targets.push((raw_id, row));
        }
    }
    // Atomically swap any offline prefilled rows for the authoritative V4 snapshot while keeping any
    // optimistically parked opening message at the tail of the timeline.
    let (prefilled_ids, parked) = {
        let mut state = proc.zcode.lock().unwrap();
        (std::mem::take(&mut state.prefilled_ids), state.startup_prompt.clone())
    };
    let replaced = if !prefilled_ids.is_empty() || parked.is_some() {
        let mut timeline = proc.timeline.lock().unwrap();
        let parked_id = parked.as_ref().map(|prompt| prompt.id.as_str());
        let mut parked_row = None;
        let mut extras = Vec::new();
        for existing in timeline.rows.drain(..) {
            let id = existing.id();
            if Some(id) == parked_id {
                parked_row = Some(existing);
            } else if !prefilled_ids.contains(id) && !converted_at.contains_key(id) {
                extras.push(existing);
            }
        }
        let mut next = converted;
        next.extend(extras);
        if let Some(prompt) = parked {
            next.push(parked_row.unwrap_or_else(|| {
                super::user_row(prompt.id.clone(), &prompt.text, prompt.images.clone(), Some(prompt.sent_at as i64))
            }));
        }
        timeline.replace_all(next);
        true
    } else {
        let mut timeline = proc.timeline.lock().unwrap();
        for view in converted {
            timeline.upsert(view);
        }
        false
    };
    if replaced {
        super::flush_timeline_now(app, session_id, proc);
    }
    for (raw_id, row) in hydrate_targets {
        maybe_hydrate_user_images(app, session_id, proc, raw_id, row);
        maybe_hydrate_subagent(app, session_id, proc, raw_id, row);
    }
    let total = snapshot.pointer("/rows/totalCount").and_then(Value::as_u64).unwrap_or(0) as usize;
    let first = window.first().and_then(|row| row.get("rowId")).and_then(Value::as_i64);
    if total > window.len() {
        if let Some(first) = first {
            let start = {
                let mut state = proc.zcode.lock().unwrap();
                !std::mem::replace(&mut state.history_requested, true)
            };
            if start {
                spawn_history(app.clone(), session_id.to_string(), proc.clone(), first);
            }
        }
    }
    if std::mem::take(&mut proc.zcode.lock().unwrap().ready_on_snapshot) {
        mark_ready(app, session_id, proc);
    }
}

fn apply_delta(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, delta: &Value) {
    match delta.get("op").and_then(Value::as_str).unwrap_or("") {
        "row.appended" | "row.upserted" => {
            if let Some(row) = delta.get("row") {
                upsert_raw(app, session_id, proc, row.clone());
            }
        }
        "row.delta" => {
            let Some(row_id) = delta.get("rowId").and_then(Value::as_i64) else { return };
            let path = delta.get("path").and_then(Value::as_str).unwrap_or("text");
            let append = delta.get("append").and_then(Value::as_str).unwrap_or("");
            let row = {
                let mut state = proc.zcode.lock().unwrap();
                let Some(row) = state.rows.get_mut(&row_id) else { return };
                wire::apply_delta(row, path, append);
                row.clone()
            };
            render(app, session_id, proc, &row);
        }
        "row.removed" => {
            if let Some(from) = delta.get("fromRowId").and_then(Value::as_i64) {
                remove_from(proc, from);
            }
        }
        "state.updated" => {
            if let Some(patch) = delta.get("patch").and_then(Value::as_object) {
                for (key, value) in patch {
                    apply_state(app, session_id, proc, key, value);
                }
            }
        }
        _ => {}
    }
}

fn apply_state(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, key: &str, value: &Value) {
    match key {
        "config" => apply_config(app, session_id, proc, value),
        "control" => {
            if value.get("lastError").is_some() {
                let error = control_error(value);
                let backfill = {
                    let mut state = proc.zcode.lock().unwrap();
                    state.last_error = error.clone();
                    if error.is_some() { state.fallback_error_row.take() } else { None }
                };
                if let (Some(err_id), Some(message)) = (backfill, error) {
                    proc.timeline.lock().unwrap().upsert(ChatRow::Error {
                        id: err_id,
                        message: plan_error(proc, message),
                    });
                    super::flush_timeline_now(app, session_id, proc);
                }
            }
        }
        "pendingInteractions" => sync_interactions(app, session_id, proc, value),
        "usage" => apply_usage(app, session_id, proc, value),
        "revision" => {
            if let Some(revision) = value.as_u64() {
                proc.zcode.lock().unwrap().revision = Some(revision);
            }
        }
        _ => {}
    }
}

/// The context window the server measures after each request, for the composer's meter and the Info panel.
/// A null window means the session has not reached the model yet and leaves the last reading in place.
fn apply_usage(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, usage: &Value) {
    let Some(window) = usage.get("contextWindow").filter(|w| w.is_object()) else { return };
    let used = window.get("usedTokens").and_then(Value::as_f64).filter(|n| *n >= 0.0);
    let max = window.get("maxTokens").and_then(Value::as_f64).filter(|n| *n > 0.0);
    let (Some(used), Some(max)) = (used, max) else { return };
    {
        let mut extras = proc.extras.lock().unwrap();
        extras.context_tokens = Some(used as u64);
        extras.context_window = Some(max as u64);
    }
    super::emit_extras(app, session_id, proc);
}

/// Adopt the model, reasoning level and mode the session reports, when the view has not chosen its own.
fn apply_config(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, config: &Value) {
    let reported = wire::model_id(
        config.get("provider").and_then(Value::as_str),
        config.get("model").and_then(Value::as_str),
    );
    let mut changed = false;
    if let Some(model) = reported {
        let mut current = proc.model.lock().unwrap();
        if current.is_none() {
            *current = Some(model);
            changed = true;
        }
    }
    if let Some(thought) = config.get("thought").and_then(Value::as_str).filter(|t| !t.is_empty()) {
        let mut current = proc.effort.lock().unwrap();
        if current.is_none() {
            *current = Some(thought.to_string());
            changed = true;
        }
    }
    if let Some(mode) = config.get("mode").and_then(Value::as_str).filter(|m| !m.is_empty()) {
        proc.zcode.lock().unwrap().mode = Some(mode.to_string());
    }
    if changed {
        let model = proc.model.lock().unwrap().clone();
        let effort = proc.effort.lock().unwrap().clone();
        emit(app, session_id, json!({"type":"settingsChanged","model":model,"effort":effort}));
    }
}

/// Mirror one projected row: turn headers drive the turn bookkeeping, every other row is drawn.
fn upsert_raw(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, row: Value) {
    let Some(raw_id) = row.get("rowId").and_then(Value::as_i64) else { return };
    proc.zcode.lock().unwrap().rows.insert(raw_id, row.clone());
    if row.get("kind").and_then(Value::as_str) == Some("turnHeader") {
        turn_header(app, session_id, proc, raw_id, &row);
        return;
    }
    render(app, session_id, proc, &row);
}

fn attach_hydrated_state(proc: &ChatProcess, raw_id: i64, view: &mut ChatRow) {
    let state = proc.zcode.lock().unwrap();
    match view {
        ChatRow::User { images, .. } => {
            if images.is_empty() {
                if let Some(loaded) = state.hydrated_images.get(&raw_id) {
                    *images = loaded.clone();
                }
            }
        }
        ChatRow::Tool { subagent, children, .. } => {
            if let Some(loaded) = state.hydrated_subagents.get(&raw_id) {
                *children = loaded.clone();
                if let Some(info) = subagent.as_mut() {
                    let tool_count = loaded.iter().filter(|r| matches!(r, ChatRow::Tool { .. })).count() as u64;
                    if tool_count > 0 {
                        info.tool_uses = Some(tool_count);
                    }
                }
            }
        }
        _ => {}
    }
}

fn convert_visible_row(proc: &ChatProcess, raw_id: i64, row: &Value) -> Option<ChatRow> {
    {
        let state = proc.zcode.lock().unwrap();
        // The view already dropped the turn a pending rewind replaces; ZCode still holds it until the edit.
        if state.pending_edit.as_ref().is_some_and(|edit| raw_id >= edit.from) {
            return None;
        }
        if row.get("kind").and_then(Value::as_str) == Some("userInput") {
            let source = row.get("sourceCommandId").and_then(Value::as_str).unwrap_or("");
            // The bubble the engine drew when it sent this message is the one to keep: it holds the images.
            if state.own_inputs.contains_key(source) {
                return None;
            }
        }
    }
    let mut view = wire::convert_row(row, wire::row_id(raw_id))?;
    attach_hydrated_state(proc, raw_id, &mut view);
    Some(view)
}

fn render(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, row: &Value) {
    let Some(raw_id) = row.get("rowId").and_then(Value::as_i64) else { return };
    if let Some(view) = convert_visible_row(proc, raw_id, row) {
        proc.timeline.lock().unwrap().upsert(view);
        maybe_hydrate_user_images(app, session_id, proc, raw_id, row);
        maybe_hydrate_subagent(app, session_id, proc, raw_id, row);
    }
}

fn read_attachment_image(
    proc: &Arc<ChatProcess>,
    native: &str,
    attachment: &wire::UserImageAttachment,
    target: Option<&Value>,
) -> Option<ChatImage> {
    let mut bytes = Vec::new();
    let mut offset = 0usize;
    let mut media_type = attachment.mime.clone();
    loop {
        if !proc.alive.load(Ordering::Relaxed) {
            return None;
        }
        let reply = proc
            .request_and_wait("zcode_attachment_read", |id| {
                wire::attachment_read_request(id, native, attachment, target, offset, wire::ATTACHMENT_CHUNK)
            })
            .or_else(|_| {
                if target.is_some() {
                    proc.request_and_wait("zcode_attachment_read", |id| {
                        wire::attachment_read_request(id, native, attachment, None, offset, wire::ATTACHMENT_CHUNK)
                    })
                } else {
                    Err("fallback unavailable".to_string())
                }
            })
            .ok()?;
        let chunk_b64 = reply.get("dataBase64").and_then(Value::as_str)?;
        let chunk = base64::engine::general_purpose::STANDARD.decode(chunk_b64.as_bytes()).ok()?;
        if let Some(mt) = reply.get("mediaType").and_then(Value::as_str).map(str::trim).filter(|s| !s.is_empty()) {
            media_type = mt.split(';').next().unwrap_or(mt).trim().to_ascii_lowercase();
        }
        if bytes.len().saturating_add(chunk.len()) > crate::command_core::MAX_IMAGE_BYTES {
            return None;
        }
        bytes.extend_from_slice(&chunk);
        let next = reply.get("nextOffset").and_then(Value::as_u64).map(|n| n as usize);
        match next {
            Some(next_offset) if next_offset > offset => offset = next_offset,
            _ => break,
        }
    }
    if bytes.is_empty() || !media_type.starts_with("image/") {
        return None;
    }
    Some(ChatImage {
        mime_type: media_type,
        data: base64::engine::general_purpose::STANDARD.encode(&bytes),
    })
}

/// Hydrate image attachments on a resumed/replayed `userInput` row in the background so snapshot first paint
/// is never blocked by attachment reads.
fn maybe_hydrate_user_images(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, raw_id: i64, row: &Value) {
    let attachments = wire::user_image_attachments(row);
    if attachments.is_empty() {
        return;
    }
    let Some(native) = proc.agent_session_id.lock().unwrap().clone() else { return };
    {
        let mut state = proc.zcode.lock().unwrap();
        if !state.fetched_attachment_rows.insert(raw_id) {
            return;
        }
    }
    let target = wire::row_target(row);
    let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
    std::thread::spawn(move || {
        let mut loaded = Vec::new();
        for attachment in attachments.into_iter().take(crate::command_core::MAX_IMAGES_PER_MESSAGE) {
            if let Some(image) = read_attachment_image(&proc, &native, &attachment, target.as_ref()) {
                loaded.push(image);
            }
        }
        if loaded.is_empty() || !proc.alive.load(Ordering::Relaxed) {
            return;
        }
        {
            let mut state = proc.zcode.lock().unwrap();
            if state.pending_edit.as_ref().is_some_and(|edit| raw_id >= edit.from) {
                return;
            }
            state.hydrated_images.insert(raw_id, loaded.clone());
        }
        let view_id = wire::row_id(raw_id);
        let updated = {
            let mut timeline = proc.timeline.lock().unwrap();
            if let Some(&idx) = timeline.at.get(&view_id) {
                if let Some(ChatRow::User { images, .. }) = timeline.rows.get_mut(idx) {
                    if *images != loaded {
                        *images = loaded;
                        if !timeline.dirty.contains(&view_id) {
                            timeline.dirty.push(view_id);
                        }
                        true
                    } else {
                        false
                    }
                } else {
                    false
                }
            } else {
                false
            }
        };
        if updated {
            super::flush_timeline_now(&app, &session_id, &proc);
        }
    });
}

/// Hydrate child conversation rows for a V4 `subagent` row from ZCode's SQLite store on a background thread.
fn maybe_hydrate_subagent(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, raw_id: i64, row: &Value) {
    if row.get("kind").and_then(Value::as_str) != Some("subagent") {
        return;
    }
    let Some(child_id) = row
        .get("childSessionId")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
    else {
        return;
    };
    let Some(native) = proc.agent_session_id.lock().unwrap().clone() else { return };
    let status = row.get("status").and_then(Value::as_str).unwrap_or("running").to_string();
    {
        let mut state = proc.zcode.lock().unwrap();
        if state.subagent_fetch_states.get(&raw_id) == Some(&status) {
            return;
        }
        state.subagent_fetch_states.insert(raw_id, status);
    }
    let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
    std::thread::spawn(move || {
        let Ok(children) = crate::agent::zcode::subagent_rows(&native, &child_id) else { return };
        if children.is_empty() || !proc.alive.load(Ordering::Relaxed) {
            return;
        }
        let tool_count = children.iter().filter(|r| matches!(r, ChatRow::Tool { .. })).count() as u64;
        {
            let mut state = proc.zcode.lock().unwrap();
            if state.pending_edit.as_ref().is_some_and(|edit| raw_id >= edit.from) {
                return;
            }
            state.hydrated_subagents.insert(raw_id, children.clone());
        }
        let view_id = wire::row_id(raw_id);
        let updated = {
            let mut timeline = proc.timeline.lock().unwrap();
            if let Some(&idx) = timeline.at.get(&view_id) {
                if let Some(ChatRow::Tool { subagent, children: slot, .. }) = timeline.rows.get_mut(idx) {
                    *slot = children;
                    if let Some(info) = subagent.as_mut() {
                        if tool_count > 0 {
                            info.tool_uses = Some(tool_count);
                        }
                    }
                    if !timeline.dirty.contains(&view_id) {
                        timeline.dirty.push(view_id);
                    }
                    true
                } else {
                    false
                }
            } else {
                false
            }
        };
        if updated {
            super::flush_timeline_now(&app, &session_id, &proc);
        }
    });
}

fn remove_from(proc: &Arc<ChatProcess>, from: i64) {
    let mut state = proc.zcode.lock().unwrap();
    state.rows.retain(|id, _| *id < from);
    state.fetched_attachment_rows.retain(|id| *id < from);
    state.hydrated_images.retain(|id, _| *id < from);
    state.hydrated_subagents.retain(|id, _| *id < from);
    state.subagent_fetch_states.retain(|id, _| *id < from);
    drop(state);
    let mut timeline = proc.timeline.lock().unwrap();
    let kept: Vec<ChatRow> = timeline
        .rows
        .iter()
        .filter(|row| {
            row.id()
                .strip_prefix("z-")
                .and_then(|n| n.parse::<i64>().ok())
                .is_none_or(|n| n < from)
        })
        .cloned()
        .collect();
    if kept.len() != timeline.rows.len() {
        timeline.replace_all(kept);
    }
}

fn turn_header(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, raw_id: i64, row: &Value) {
    let state_name = row.get("state").and_then(Value::as_str).unwrap_or("");
    let source = row
        .get("rootSourceCommandId")
        .or_else(|| row.get("sourceCommandId"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string();
    let running = state_name == "running";
    let (ours, foreign) = {
        let mut state = proc.zcode.lock().unwrap();
        let ours = state.awaited_turn == Some(raw_id)
            || (!source.is_empty() && state.awaiting.as_deref() == Some(source.as_str()));
        if ours && running {
            state.awaited_turn = Some(raw_id);
        }
        let foreign = !ours && (state.foreign_turn == Some(raw_id) || running);
        if foreign && running {
            state.foreign_turn = Some(raw_id);
        }
        (ours, foreign)
    };
    if running {
        if foreign && !proc.turn.lock().unwrap().running {
            emit_state(app, session_id, AgentState::Working);
        }
        return;
    }
    if ours {
        let error = {
            let mut state = proc.zcode.lock().unwrap();
            state.awaiting = None;
            state.awaited_turn = None;
            state.last_error.clone()
        };
        if state_name == "failed" {
            let err_id = format!("e-{}", wire::row_id(raw_id));
            let message = match error {
                Some(message) => {
                    proc.zcode.lock().unwrap().fallback_error_row = None;
                    message
                }
                None => {
                    proc.zcode.lock().unwrap().fallback_error_row = Some(err_id.clone());
                    "The turn failed".to_string()
                }
            };
            proc.timeline.lock().unwrap().upsert(ChatRow::Error {
                id: err_id,
                message: plan_error(proc, message),
            });
        }
        if state_name != "failed" {
            // A turn the model answered confirms the account, however it was signed in.
            super::auth::turn_succeeded(app, session_id, proc);
        }
        if proc.turn.lock().unwrap().running {
            handle_turn_end(app, session_id, proc, "success", None);
        }
    } else if foreign {
        proc.zcode.lock().unwrap().foreign_turn = None;
        if !proc.turn.lock().unwrap().running {
            emit_state(app, session_id, AgentState::Waiting);
        }
    }
}

/// Page in the rows older than the subscription's tail, newest page first, and put them in front.
fn spawn_history(app: AppCtx, session_id: String, proc: Arc<ChatProcess>, first: i64) {
    std::thread::spawn(move || {
        let Some(native) = proc.agent_session_id.lock().unwrap().clone() else { return };
        let mut before = first;
        let mut pages: Vec<Vec<Value>> = Vec::new();
        let mut count = 0usize;
        while count < HISTORY_ROW_LIMIT {
            let answer = proc.request_and_wait("zcode_rows", |id| {
                wire::request(id, "v4/conversation/rowsRange", json!({
                    "sessionId": native, "beforeRowId": before, "limit": 200,
                }))
            });
            let Ok(answer) = answer else { break };
            let rows: Vec<Value> = answer.get("rows").and_then(Value::as_array).cloned().unwrap_or_default();
            let Some(oldest) = rows.first().and_then(|row| row.get("rowId")).and_then(Value::as_i64) else { break };
            count += rows.len();
            pages.push(rows);
            if answer.get("hasMore").and_then(Value::as_bool) != Some(true) || oldest >= before {
                break;
            }
            before = oldest;
        }
        if pages.is_empty() || !proc.alive.load(Ordering::Relaxed) {
            return;
        }
        let raw_rows: Vec<(i64, Value)> = pages
            .into_iter()
            .rev()
            .flatten()
            .filter_map(|row| Some((row.get("rowId")?.as_i64()?, row)))
            .collect();
        let edit_from = proc.zcode.lock().unwrap().pending_edit.as_ref().map(|edit| edit.from);
        let rows: Vec<ChatRow> = raw_rows
            .iter()
            .filter(|(raw_id, _)| edit_from.is_none_or(|from| *raw_id < from))
            .filter_map(|(raw_id, row)| {
                let mut view = wire::convert_row(row, wire::row_id(*raw_id))?;
                // A replayed row belongs to work that has finished; it cannot still be streaming.
                match &mut view {
                    ChatRow::Assistant { streaming, .. } | ChatRow::Reasoning { streaming, .. } => *streaming = false,
                    ChatRow::Tool { status, .. } if *status == "running" => *status = "canceled",
                    _ => {}
                }
                attach_hydrated_state(&proc, *raw_id, &mut view);
                Some(view)
            })
            .collect();
        if proc.released.load(Ordering::Relaxed)
            || !proc.alive.load(Ordering::Relaxed)
            || !app.chat().owns_process(&session_id, &proc)
            || proc.agent_session_id.lock().unwrap().as_deref() != Some(native.as_str())
        {
            return;
        }
        let prepended = {
            let mut timeline = proc.timeline.lock().unwrap();
            let current: HashSet<String> = timeline.rows.iter().map(|row| row.id().to_owned()).collect();
            let mut prefix = rows;
            prefix.retain(|row| !current.contains(row.id()));
            if prefix.is_empty() {
                false
            } else {
                timeline.prepend_history(prefix);
                true
            }
        };
        if prepended {
            super::flush_timeline_now(&app, &session_id, &proc);
        }
        for (raw_id, row) in raw_rows {
            maybe_hydrate_user_images(&app, &session_id, &proc, raw_id, &row);
            maybe_hydrate_subagent(&app, &session_id, &proc, raw_id, &row);
        }
    });
}

// ─────────────────────────── Interactions ───────────────────────────

fn bypass(proc: &ChatProcess) -> bool {
    proc.mode.lock().unwrap().as_str() == "bypassPermissions"
}

fn sync_interactions(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, list: &Value) {
    let pending: Vec<Value> = list.as_array().cloned().unwrap_or_default();
    let ids: HashSet<String> = pending
        .iter()
        .filter_map(|item| item.get("interactionId").and_then(Value::as_str).map(str::to_string))
        .collect();
    let gone: Vec<String> = {
        let state = proc.zcode.lock().unwrap();
        state.interactions.difference(&ids).cloned().collect()
    };
    for id in &gone {
        proc.zcode.lock().unwrap().interactions.remove(id);
        if proc.permissions.lock().unwrap().remove(id).is_some() {
            super::emit_permission_resolved(app, session_id, id);
        }
    }
    let mut asked = false;
    for item in &pending {
        let Some(card) = wire::interaction_payload(item) else { continue };
        let id = card["id"].as_str().unwrap_or_default().to_string();
        if !proc.zcode.lock().unwrap().interactions.insert(id.clone()) {
            continue;
        }
        if crate::agent::plan_execute::intercepts_user_question(
            app,
            session_id,
            card.get("tool_name").and_then(Value::as_str),
        ) {
            let answer = wire::interaction_answer(
                &card,
                false,
                None,
                Some(crate::agent::plan_execute::ORCHESTRATED_QUESTION_DISABLED_REASON),
                None,
            );
            let _ = resolve(proc, &id, answer);
            continue;
        }
        if app.chat().is_audit_read_only(session_id) {
            let allow = card["_zcodeKind"] == "permission"
                && app.chat().audit_read_only_allows_tool(
                    session_id,
                    card.get("tool_name").and_then(Value::as_str),
                    card.get("input").unwrap_or(&Value::Null),
                );
            let answer = if allow {
                json!({"optionId": "allowOnce"})
            } else {
                wire::interaction_answer(
                    &card,
                    false,
                    None,
                    Some(super::AUDIT_READ_ONLY_DENIED_REASON),
                    None,
                )
            };
            let _ = resolve(proc, &id, answer);
            continue;
        }
        if bypass(proc) && card["_zcodeKind"] == "permission" {
            let _ = resolve(proc, &id, json!({"optionId": "allowOnce"}));
            continue;
        }
        super::record_permission(app, session_id, proc, id, card);
        asked = true;
    }
    if !asked && !gone.is_empty() && proc.permissions.lock().unwrap().is_empty() {
        let running = proc.turn.lock().unwrap().running;
        emit_state(app, session_id, if running { AgentState::Working } else { AgentState::Waiting });
    }
}

fn resolve(proc: &Arc<ChatProcess>, interaction: &str, answer: Value) -> Result<(), String> {
    let native = proc.agent_session_id.lock().unwrap().clone().ok_or("ZCode has not opened this conversation yet")?;
    let id = proc.request_id("zcode_command");
    proc.write(&wire::command(
        &id,
        &uuid::Uuid::new_v4().to_string(),
        Some(&native),
        "resolveInteraction",
        json!({"interactionId": interaction, "answer": answer}),
        super::now_ms(),
    ))
}

/// Answer a card. The card goes away now; the server confirms by dropping the interaction from its list.
#[allow(clippy::too_many_arguments)]
pub(super) fn respond(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    request_id: &str,
    request: &Value,
    allow: bool,
    updated_input: Option<&Value>,
    message: Option<&str>,
    updated_permissions: Option<&Value>,
) -> Result<(), String> {
    if request["_zcodeKind"] == "workspaceHookReview" {
        if allow {
            let native = proc.agent_session_id.lock().unwrap().clone().ok_or("ZCode has not opened this conversation yet")?;
            let payload = wire::workspace_hook_review_payload(request)
                .ok_or("Invalid workspace hook review payload")?;
            let id = proc.request_id("zcode_command");
            proc.write(&wire::command(
                &id,
                &uuid::Uuid::new_v4().to_string(),
                Some(&native),
                "respondWorkspaceHookReview",
                payload,
                super::now_ms(),
            ))?;
        }
    } else {
        let answer = wire::interaction_answer(request, allow, updated_input, message, updated_permissions);
        resolve(proc, request_id, answer)?;
    }
    proc.permissions.lock().unwrap().remove(request_id);
    super::emit_permission_resolved(app, session_id, request_id);
    if proc.permissions.lock().unwrap().is_empty() {
        let running = proc.turn.lock().unwrap().running;
        emit_state(app, session_id, if running { AgentState::Working } else { AgentState::Waiting });
    }
    Ok(())
}

/// Bypass was switched on while approvals waited: allow them. Questions still need a person.
pub(super) fn approve_pending(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>) {
    let pending: Vec<String> = proc
        .permissions
        .lock()
        .unwrap()
        .iter()
        .filter(|(_, card)| card["_zcodeKind"] == "permission")
        .map(|(id, _)| id.clone())
        .collect();
    for id in pending {
        if resolve(proc, &id, json!({"optionId": "allowOnce"})).is_ok() {
            proc.permissions.lock().unwrap().remove(&id);
            super::emit_permission_resolved(app, session_id, &id);
        }
    }
}

// ─────────────────────────── Outgoing ───────────────────────────

/// The selection a message carries: the session's model with its reasoning level, or the model's default
/// level when none was chosen. ZCode refuses a model selection without a level the model accepts.
///
/// A model the catalogue no longer lists, such as one of a plan left behind by signing in to the other
/// platform, is not sent: ZCode's own default for the account takes its place.
fn selection(proc: &ChatProcess) -> Option<Value> {
    let model = proc.model.lock().unwrap().clone()?;
    {
        let state = proc.zcode.lock().unwrap();
        if !state.models.is_empty() && !state.models.iter().any(|m| m["id"].as_str() == Some(model.as_str())) {
            return None;
        }
    }
    let effort = proc.effort.lock().unwrap().clone().filter(|e| !e.is_empty()).or_else(|| {
        let state = proc.zcode.lock().unwrap();
        wire::default_effort(&state.models, &model)
    });
    wire::model_selection(&model, effort.as_deref())
}

fn send_command(proc: &Arc<ChatProcess>, session: Option<&str>, kind: &str, payload: Value, command_id: &str) -> Result<Value, String> {
    let answer = proc.request_and_wait("zcode_send", |id| {
        wire::command(id, command_id, session, kind, payload.clone(), super::now_ms())
    })?;
    if wire::ack_ok(&answer) {
        return Ok(answer);
    }
    // After a stop ZCode may hold its own queue and wants to be told what to do with it. The view keeps its
    // queue itself, so whatever ZCode still holds stays queued.
    if kind == "sendText" && answer.get("reasonCode").and_then(Value::as_str) == Some("heldQueueDispositionRequired") {
        let mut payload = payload;
        payload["heldQueueDisposition"] = json!("keepQueueAndSend");
        let retry_id = uuid::Uuid::new_v4().to_string();
        // Track the replacement command id so the retried turn's echo is deduplicated and its terminal
        // `turnHeader` still ends the turn instead of looking like a foreign turn.
        {
            let mut state = proc.zcode.lock().unwrap();
            if let Some(row_id) = state.own_inputs.get(command_id).cloned() {
                state.own_inputs.insert(retry_id.clone(), row_id);
            }
            if state.awaiting.as_deref() == Some(command_id) {
                state.awaiting = Some(retry_id.clone());
            }
        }
        let retry = proc.request_and_wait("zcode_send", |id| {
            wire::command(id, &retry_id, session, kind, payload.clone(), super::now_ms())
        })?;
        if wire::ack_ok(&retry) {
            return Ok(retry);
        }
        {
            let mut state = proc.zcode.lock().unwrap();
            if state.awaiting.as_deref() == Some(retry_id.as_str()) {
                state.awaiting = None;
            }
        }
        return Err(wire::ack_error(&retry));
    }
    Err(wire::ack_error(&answer))
}

/// Send a compare-and-set command against the state the last frame left the conversation in. A refusal that
/// only names a newer revision is retried once at that revision under the same command id: a stale command
/// is not remembered, and the target is still checked by its entity id.
fn send_cas(proc: &Arc<ChatProcess>, native: &str, kind: &str, payload: Value, command_id: &str) -> Result<Value, String> {
    let (revision, epoch) = {
        let state = proc.zcode.lock().unwrap();
        (state.revision.unwrap_or(0), state.log_epoch.clone())
    };
    let epoch = epoch.ok_or("ZCode has not opened this conversation yet")?;
    let send = |revision: u64| {
        proc.request_and_wait("zcode_send", |id| {
            wire::cas_command(id, command_id, native, kind, payload.clone(), revision, &epoch, super::now_ms())
        })
    };
    let mut answer = send(revision)?;
    if let Some(current) = wire::stale_revision(&answer) {
        answer = send(current)?;
    }
    if wire::ack_ok(&answer) { Ok(answer) } else { Err(wire::ack_error(&answer)) }
}

/// Shown when a rewind names anything but the latest message, which is the only one ZCode can rewind.
const LATEST_ONLY: &str = "ZCode can rewind only its latest message.";
/// Shown for any other refused rewind; the reason itself goes to the diagnostics log.
const REWIND_FAILED: &str = "ZCode could not rewind this message. Please try again.";

fn rewind_failed(session_id: &str, step: &str, reason: String) -> String {
    crate::diagnostics::record("WARN", "zcode_rewind_failed", json!({"sessionId": session_id, "step": step, "reason": reason}));
    // ZCode's own reason codes (`guard.*`, `proto.*`) mean nothing to the user; a sentence from it does.
    if reason.starts_with("guard.") || reason.starts_with("proto.") || reason.starts_with("fault.") || reason.is_empty() {
        REWIND_FAILED.to_string()
    } else {
        reason
    }
}

/// ZCode's latest query and the header of the turn it opened, provided `row_id` is the view's bubble for
/// that query and the view shows no later message.
fn rewind_query(proc: &ChatProcess, row_id: &str) -> Result<(Value, Option<Value>), String> {
    let latest = proc.timeline.lock().unwrap().user_messages().last().map(|(id, _)| id.clone());
    if latest.as_deref() != Some(row_id) {
        return Err(LATEST_ONLY.to_string());
    }
    let state = proc.zcode.lock().unwrap();
    let (query, header) = wire::latest_query(state.rows.values()).ok_or(LATEST_ONLY)?;
    let raw = query.get("rowId").and_then(Value::as_i64).ok_or(LATEST_ONLY)?;
    let source = query.get("sourceCommandId").and_then(Value::as_str).unwrap_or("");
    let drawn = wire::row_id(raw) == row_id || state.own_inputs.get(source).is_some_and(|row| row == row_id);
    if !drawn {
        return Err(LATEST_ONLY.to_string());
    }
    Ok((query.clone(), header.cloned()))
}

/// What restoring the latest turn's files would do. A turn with nothing ZCode can restore previews as a
/// conversation-only rewind.
pub(super) fn rewind_preview(proc: &Arc<ChatProcess>, session_id: &str, row_id: &str) -> Result<Value, String> {
    let (_, header) = rewind_query(proc, row_id)?;
    let Some(header) = header.filter(|header| wire::can_restore_files(Some(header))) else {
        return Ok(json!({"canRewind": true}));
    };
    let native = proc.agent_session_id.lock().unwrap().clone().ok_or("ZCode has not opened this conversation yet")?;
    let target = wire::row_target(&header).ok_or(REWIND_FAILED)?;
    let (revision, epoch) = {
        let state = proc.zcode.lock().unwrap();
        (state.revision, state.log_epoch.clone())
    };
    let preview = proc
        .request_and_wait("zcode_send", |id| {
            wire::request(id, "v4/conversation/fileRewindPreview", json!({
                "sessionId": native, "target": target, "baseRevision": revision, "baseLogEpoch": epoch,
            }))
        })
        .map_err(|reason| rewind_failed(session_id, "fileRewindPreview", reason))?;
    Ok(wire::rewind_preview(&preview, &header, &workspace(proc)?))
}

/// Rewind from the latest message. Files alone are restored at once (`applyFileRewind`). A rewind of the
/// conversation is held as a `PendingEdit` until the next message, because ZCode can only replace that
/// query with another; the caller drops the turn from the view and hands its text back to the composer.
/// Returns the file restore's result, if one ran.
pub(super) fn rewind(proc: &Arc<ChatProcess>, session_id: &str, row_id: &str, scope: &str) -> Result<Option<Value>, String> {
    let (query, header) = rewind_query(proc, row_id)?;
    let files = matches!(scope, "files" | "both") && wire::can_restore_files(header.as_ref());
    if scope == "files" {
        let header = header.filter(|_| files).ok_or(wire::NO_FILE_CHANGES)?;
        let native = proc.agent_session_id.lock().unwrap().clone().ok_or("ZCode has not opened this conversation yet")?;
        let target = wire::row_target(&header).ok_or(REWIND_FAILED)?;
        let answer = send_cas(proc, &native, "applyFileRewind", json!({"target": target}), &uuid::Uuid::new_v4().to_string())
            .map_err(|reason| rewind_failed(session_id, "applyFileRewind", reason))?;
        let result = answer.get("result").cloned().unwrap_or(Value::Null);
        if result.get("applied").and_then(Value::as_bool) != Some(true) {
            let reason = result.get("response").and_then(Value::as_str).unwrap_or("notApplied").to_string();
            crate::diagnostics::record("WARN", "zcode_rewind_failed", json!({"sessionId": session_id, "step": "applyFileRewind", "reason": reason}));
            return Err(wire::NO_FILE_CHANGES.to_string());
        }
        let preview = result.get("preview").cloned().unwrap_or(Value::Null);
        return Ok(Some(wire::rewind_preview(&preview, &header, &workspace(proc)?)));
    }
    // ZCode withholds the edit while the turn cannot be replaced, such as during a compaction.
    if !wire::can_edit(&query) {
        return Err(REWIND_FAILED.to_string());
    }
    let target = wire::row_target(&query).ok_or(REWIND_FAILED)?;
    let from = header.as_ref().unwrap_or(&query).get("rowId").and_then(Value::as_i64).ok_or(REWIND_FAILED)?;
    let rows = {
        let timeline = proc.timeline.lock().unwrap();
        timeline.at.get(row_id).map(|&index| timeline.rows[index..].to_vec()).unwrap_or_default()
    };
    proc.zcode.lock().unwrap().pending_edit = Some(PendingEdit { target, from, files, rows });
    Ok(None)
}

/// Drop a rewind the view could not show after all.
pub(super) fn cancel_rewind(proc: &ChatProcess) {
    proc.zcode.lock().unwrap().pending_edit = None;
}

fn upload(proc: &Arc<ChatProcess>, native: &str, index: usize, image: &ChatImage) -> Result<Value, String> {
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(image.data.as_bytes())
        .map_err(|_| "An attached image could not be read".to_string())?;
    let connection = proc.zcode.lock().unwrap().connection_id.clone();
    let upload = uuid::Uuid::new_v4().to_string();
    let extension = image.mime_type.rsplit('/').next().unwrap_or("png");
    let file_name = format!("image-{}.{extension}", index + 1);
    let chunks: Vec<&[u8]> = bytes.chunks(wire::ATTACHMENT_CHUNK).collect();
    let begun = proc.request_and_wait("zcode_upload", |id| {
        wire::request(id, "v4/attachment/begin", json!({
            "connectionId": connection, "uploadId": upload, "sessionId": native, "fileName": file_name,
            "mime": image.mime_type, "totalBytes": bytes.len(), "totalChunks": chunks.len().max(1),
            "checksum": wire::attachment_checksum(&bytes),
        }))
    })?;
    let reference = if begun.get("state").and_then(Value::as_str) == Some("committed") {
        begun.get("ref").cloned()
    } else {
        for (chunk_index, chunk) in chunks.iter().enumerate() {
            proc.request_and_wait("zcode_upload", |id| {
                wire::request(id, "v4/attachment/chunk", json!({
                    "connectionId": connection, "uploadId": upload, "sessionId": native,
                    "chunkIndex": chunk_index,
                    "dataBase64": base64::engine::general_purpose::STANDARD.encode(chunk),
                }))
            })?;
        }
        let committed = proc.request_and_wait("zcode_upload", |id| {
            wire::request(id, "v4/attachment/commit", json!({
                "connectionId": connection, "uploadId": upload, "sessionId": native,
            }))
        })?;
        committed.get("ref").cloned()
    };
    let reference = reference.filter(|r| r.is_string()).ok_or("ZCode did not accept the attached image")?;
    Ok(json!({"ref": reference, "fileName": file_name, "mime": image.mime_type, "bytes": bytes.len()}))
}

/// Send one user turn. Runs on its own thread: opening a conversation and uploading images take several
/// round trips, and the caller may be the reader thread that delivers their answers.
pub(super) fn dispatch(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    row_id: &str,
    text: &str,
    images: &[ChatImage],
) -> Result<(), String> {
    let cwd = workspace(proc)?;
    let command_id = uuid::Uuid::new_v4().to_string();
    // A rewind waiting for its replacement turns this message into the edit; see `PendingEdit`.
    let edit = {
        let mut state = proc.zcode.lock().unwrap();
        state.own_inputs.insert(command_id.clone(), row_id.to_string());
        state.awaiting = Some(command_id.clone());
        state.awaited_turn = None;
        state.last_error = None;
        state.fallback_error_row = None;
        state.pending_edit.take()
    };
    let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
    let (row_id, text, images) = (row_id.to_string(), text.to_string(), images.to_vec());
    std::thread::spawn(move || {
        let outcome = send_turn(&app, &session_id, &proc, &cwd, &command_id, &text, &images, edit.as_ref());
        // Fetch the draft model/command catalogue once the opening turn is on the wire so it never blocks it.
        if std::mem::take(&mut proc.zcode.lock().unwrap().catalog_deferred) {
            fetch_catalog(&proc);
        }
        if let Err(message) = outcome {
            let no_plan = {
                let mut state = proc.zcode.lock().unwrap();
                if state.awaiting.as_deref() == Some(command_id.as_str()) {
                    state.awaiting = None;
                }
                state.models.is_empty()
            } && selection(&proc).is_none();
            if let Some(edit) = edit {
                // ZCode applies an edit whole or not at all, so its conversation still holds the turn the view
                // dropped. Show it again and return the edited text to the composer; the user can rewind anew.
                {
                    let mut timeline = proc.timeline.lock().unwrap();
                    for row in edit.rows {
                        timeline.upsert(row);
                    }
                }
                hand_back(&app, &session_id, &proc, &row_id, &text, &images);
                // Signed out, the account panel explains the refusal, as it does for an ordinary message.
                let prompted = no_plan && proc.zcode.lock().unwrap().account.as_ref().and_then(|a| a.signed_in()).is_none();
                if prompted {
                    super::auth::zcode::require(&app, &session_id, &proc);
                } else {
                    emit(&app, &session_id, json!({"type":"error","message":rewind_failed(&session_id, "editUserQuery", message)}));
                }
                if proc.turn.lock().unwrap().running {
                    handle_turn_end(&app, &session_id, &proc, if prompted { "success" } else { "request_failed" }, None);
                }
                return;
            }
            // No plan, ZCode lists no models, and its refusal only says the message named none ("Session model
            // must be provider-qualified"). Signed out, the account panel takes its place and signs the user
            // in; signed in, no plan of that platform was found in the sign-in, which a sign-in prompt would
            // misstate and which is not the platform refusing the plan either.
            let platform = no_plan.then(|| proc.zcode.lock().unwrap().account.clone()).flatten()
                .and_then(|account| account.signed_in());
            if let Some(platform) = &platform {
                emit(&app, &session_id, json!({"type":"error","message":format!("{NO_MODELS}:{platform}")}));
            } else if no_plan {
                hand_back(&app, &session_id, &proc, &row_id, &text, &images);
                super::auth::zcode::require(&app, &session_id, &proc);
            } else {
                emit(&app, &session_id, json!({"type":"error","message":message}));
            }
            if proc.turn.lock().unwrap().running {
                let prompted = no_plan && platform.is_none();
                handle_turn_end(&app, &session_id, &proc, if prompted { "success" } else { "request_failed" }, None);
            }
        }
    });
    Ok(())
}

/// ZCode refused the message, so this timeline holds the only copy, and signing in replaces the process that
/// owns it. The message goes back to the composer rather than staying on screen as if it had been delivered.
fn hand_back(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, row_id: &str, text: &str, images: &[ChatImage]) {
    {
        let mut timeline = proc.timeline.lock().unwrap();
        let kept = timeline.rows.iter().filter(|row| row.id() != row_id).cloned().collect();
        timeline.replace_all(kept);
    }
    emit(app, session_id, reset_event(proc));
    super::emit_queue(app, session_id, proc);
    emit(app, session_id, json!({"type":"unsent","text":text,"images":images}));
}

#[allow(clippy::too_many_arguments)]
fn send_turn(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    cwd: &str,
    command_id: &str,
    text: &str,
    images: &[ChatImage],
    edit: Option<&PendingEdit>,
) -> Result<(), String> {
    let mode = wire::native_mode(proc.mode.lock().unwrap().as_str());
    if needs_catalog_for_selection(proc) {
        fetch_catalog_sync(app, session_id, proc, cwd);
    }
    let selection = selection(proc);
    let native = proc.agent_session_id.lock().unwrap().clone();
    let native = match native {
        Some(native) => native,
        None => {
            // Open the conversation. Text alone goes in with it; images need the session first, because an
            // upload belongs to one.
            let mut config = json!({"mode": mode});
            if let Some(selection) = &selection {
                config["modelSelection"] = selection.clone();
            }
            let mut payload = json!({"workspaceId": cwd, "config": config});
            let mcp = wire::to_zcode_mcp_servers(&app.chat().plugin_extra_mcp_servers(session_id));
            if !mcp.is_empty() {
                payload["mcpServers"] = json!(mcp);
            }
            if images.is_empty() {
                payload["firstInput"] = json!({"text": text, "mode": mode});
            }
            let create_id = if images.is_empty() { command_id.to_string() } else { uuid::Uuid::new_v4().to_string() };
            let answer = send_command(proc, None, "createSession", payload, &create_id)?;
            let native = answer
                .pointer("/result/sessionId")
                .and_then(Value::as_str)
                .ok_or("ZCode did not open a conversation")?
                .to_string();
            if !adopt_session(app, session_id, proc, &native) {
                return Err("The conversation identity changed during startup".to_string());
            }
            let connection = proc.zcode.lock().unwrap().connection_id.clone();
            let subscribed = proc.request_and_wait("zcode_subscribe", |id| {
                wire::request(id, "v4/conversation/subscribe", wire::subscribe_params(&native, &connection, cwd))
            })?;
            on_subscribed(proc, &subscribed);
            if images.is_empty() {
                return Ok(());
            }
            native
        }
    };
    let attachments = images
        .iter()
        .enumerate()
        .map(|(index, image)| upload(proc, &native, index, image))
        .collect::<Result<Vec<_>, _>>()?;
    if let Some(edit) = edit {
        // An edit names no permission mode; the rerun takes the session's. Bring it in line with the composer
        // first. A refusal here leaves the session's mode, which is no reason to drop the edit.
        if proc.zcode.lock().unwrap().mode.as_deref() != Some(mode) {
            if let Err(reason) = send_cas(proc, &native, "switchCollaborationMode", json!({"mode": mode}), &uuid::Uuid::new_v4().to_string()) {
                crate::diagnostics::record("WARN", "zcode_mode_switch_failed", json!({"sessionId": session_id, "reason": reason}));
            }
        }
        let mut payload = json!({
            "target": edit.target,
            "newText": text,
            "workspaceMode": if edit.files { "rewind" } else { "preserve" },
        });
        if let Some(selection) = selection {
            payload["modelSelection"] = selection;
        }
        if !attachments.is_empty() {
            payload["attachments"] = json!(attachments);
        }
        send_cas(proc, &native, "editUserQuery", payload, command_id)?;
        return Ok(());
    }
    let mut payload = json!({"text": text, "mode": mode, "requestedDelivery": "startNow"});
    if let Some(selection) = selection {
        payload["modelSelection"] = selection;
    }
    if !attachments.is_empty() {
        payload["attachments"] = json!(attachments);
    }
    send_command(proc, Some(&native), "sendText", payload, command_id)?;
    Ok(())
}

/// Steer one user message into the turn that is already running. `guide` delivery hands it to that turn
/// at its next tool boundary, and ZCode itself queues it when the turn has none left to offer, so a
/// refusal here belongs to this message alone: the turn keeps running either way. Runs on its own thread
/// like `dispatch`, for the same round trips.
pub(super) fn steer(
    app: &AppCtx,
    session_id: &str,
    proc: &Arc<ChatProcess>,
    row_id: &str,
    text: &str,
    images: &[ChatImage],
) -> Result<(), String> {
    let native = proc.agent_session_id.lock().unwrap().clone()
        .ok_or("ZCode has not opened this conversation yet")?;
    let command_id = uuid::Uuid::new_v4().to_string();
    // The steered message comes back as a projected row; claiming the command keeps the bubble the
    // engine drew, which holds the images, instead of drawing both.
    proc.zcode.lock().unwrap().own_inputs.insert(command_id.clone(), row_id.to_string());
    let (app, session_id, proc) = (app.clone(), session_id.to_string(), proc.clone());
    let (text, images) = (text.to_string(), images.to_vec());
    std::thread::spawn(move || {
        let guide = (|| {
            let attachments = images
                .iter()
                .enumerate()
                .map(|(index, image)| upload(&proc, &native, index, image))
                .collect::<Result<Vec<_>, _>>()?;
            let mut payload = json!({"text": text, "requestedDelivery": "guide"});
            if !attachments.is_empty() {
                payload["attachments"] = json!(attachments);
            }
            send_command(&proc, Some(&native), "sendText", payload, &command_id)
        })();
        if let Err(message) = guide {
            emit(&app, &session_id, json!({"type":"error","message":message}));
        }
    });
    Ok(())
}

pub(super) fn stop(proc: &Arc<ChatProcess>) -> Result<(), String> {
    let native = proc.agent_session_id.lock().unwrap().clone().ok_or("ZCode has not opened this conversation yet")?;
    let id = proc.request_id("zcode_command");
    proc.write(&wire::command(&id, &uuid::Uuid::new_v4().to_string(), Some(&native), "stop", json!({}), super::now_ms()))
}

pub(super) fn compact(proc: &Arc<ChatProcess>, instructions: Option<&str>) -> Result<(), String> {
    let native = proc.agent_session_id.lock().unwrap().clone().ok_or("There is no conversation to compact yet")?;
    let id = proc.request_id("zcode_command");
    let selection = selection(proc);
    let instructions = instructions.map(str::trim).filter(|s| !s.is_empty());
    // V4 `compact` accepts only `modelSelection`. When custom compaction instructions are supplied, ZCode
    // parses `/compact <instructions>` on the `sendText` path instead.
    if let Some(instructions) = instructions {
        let mode = wire::native_mode(proc.mode.lock().unwrap().as_str());
        let mut payload = json!({
            "text": format!("/compact {instructions}"),
            "mode": mode,
            "requestedDelivery": "startNow",
        });
        if let Some(selection) = selection {
            payload["modelSelection"] = selection;
        }
        return proc.write(&wire::command(
            &id,
            &uuid::Uuid::new_v4().to_string(),
            Some(&native),
            "sendText",
            payload,
            super::now_ms(),
        ));
    }
    let mut payload = json!({});
    if let Some(selection) = selection {
        payload["modelSelection"] = selection;
    }
    proc.write(&wire::command(&id, &uuid::Uuid::new_v4().to_string(), Some(&native), "compact", payload, super::now_ms()))
}

/// The catalogue as the composer wants it, or an empty list before the agent has answered.
pub(super) fn chat_models(proc: &Arc<ChatProcess>) -> Vec<Value> {
    proc.zcode.lock().unwrap().models.clone()
}

/// Put a process in the state a dispatched message leaves it in, for tests driving frames by hand.
#[cfg(test)]
pub(super) fn test_await(proc: &ChatProcess, command_id: &str, row_id: &str) {
    let mut state = proc.zcode.lock().unwrap();
    state.own_inputs.insert(command_id.to_string(), row_id.to_string());
    state.awaiting = Some(command_id.to_string());
}

/// Put a process in the state a pending fork opens it in, for tests driving frames by hand.
#[cfg(test)]
pub(super) fn test_fork(proc: &ChatProcess) {
    proc.zcode.lock().unwrap().fork = Fork::AwaitingSource;
}

/// Whether any command was claimed for a row, for tests checking sends without waiting for frames.
#[cfg(test)]
pub(super) fn test_claimed(proc: &ChatProcess, row_id: &str) -> bool {
    proc.zcode.lock().unwrap().own_inputs.values().any(|row| row == row_id)
}

/// Seed prefilled offline rows directly, for tests exercising the prefill -> snapshot transition.
#[cfg(test)]
pub(super) fn test_prefill(proc: &ChatProcess, rows: Vec<ChatRow>) {
    apply_prefill(proc, rows);
}
