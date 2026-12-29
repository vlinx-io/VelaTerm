//! Authoritative per-session facts, held by the backend and broadcast to every client.
//!
//! The problem this solves: a session's *facts* — what its agent is doing, whether it holds a result
//! nobody has looked at, whether a process is still alive — used to be inferred separately by each
//! client from raw events. Two clients watching the same session could therefore disagree, and both be
//! right by their own reasoning. Nothing arbitrated between them.
//!
//! The rule is the one the session tree has always followed: the backend decides, the backend
//! broadcasts, clients display. A client reports what it observes (see the `session_report_*` and
//! `session_mark_*` commands); it never concludes.
//!
//! Three access points, mirroring the tree's:
//! - `snapshot()` backs the `session_states` command, so a client that just connected — or reconnected
//!   after missing broadcasts — can ask for everything at once;
//! - `STATE_EVENT` is a **connection-level** global event, registered in `web/ws.rs` when the socket
//!   opens rather than when a session is attached. That is what makes a session the client has never
//!   opened still show its state;
//! - the mutators below are the only way a record changes.
//!
//! Like `web::mirror`, this is a process-wide singleton rather than `AppCtx` state: the desktop GUI and
//! the web service share one process, and headless `--serve` runs a single instance per process, so
//! there is exactly one set of sessions to describe.

use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use crate::host::AppCtx;

/// Broadcast carrying the records that just changed, as `{sessionId: record}`. Registered per
/// connection, never per attached session.
pub const STATE_EVENT: &str = "session://state";

/// How long changes accumulate before one broadcast goes out.
///
/// Agent state changes several times per turn, and a busy tree holds hundreds of sessions; a frame per
/// signal would be pure noise on the socket. Coalescing costs at most this much latency on a marker
/// that a human is about to read anyway.
const COALESCE: Duration = Duration::from_millis(100);

/// One session's authoritative record.
///
/// Fields are added as each part of the model moves to the backend, so that a record never advertises a
/// value nobody maintains: an `alive: false` on a running session would be worse than no field at all.
#[derive(Clone, Debug, Default, PartialEq, serde::Serialize)]
#[cfg_attr(test, derive(serde::Deserialize))]
#[serde(rename_all = "camelCase")]
pub struct SessionState {
    /// Native unread revision displayed by clients and echoed when the user reads a Codex reply.
    pub codex_read_receipt: Option<CodexReadReceipt>,
    /// A result is waiting for someone to look at it.
    ///
    /// This is a property of the session, not of the window it happens to be displayed in. Whether to
    /// pop a *system notification* remains each client's own decision — that one depends on which
    /// window has focus, which is a device fact, not a session fact.
    pub unread: bool,
    /// The unread marker was set by hand from the session menu rather than by a new result.
    ///
    /// Clients still show and count it like any other marker, but none pops a system notification for
    /// it: the person who set it already knows, and marking a batch would otherwise fire one per session
    /// on every other client.
    pub unread_manual: bool,
    /// Which agent is running here: `claude`, `codex`, `opencode`, and so on. None for a plain terminal.
    pub agent: Option<String>,
    /// What that agent is doing: `working`, `asking`, `waiting`, or `background`. Meaningless without an
    /// agent.
    pub agent_state: Option<String>,
    /// Where the activity state comes from, declared at launch: `chat` for a conversation-view session
    /// driven over the agent's own protocol, `hooks` or `legacy` for a Codex terminal session. Other
    /// terminal sessions leave it unset.
    pub state_source: Option<String>,
    /// Whether modern Codex has completed its SessionStart handshake, proving its hooks actually run.
    pub hook_ready: bool,
    /// A source covering the full turn lifecycle has reported. Once true, guesses may not override it.
    pub authoritative: bool,
    /// This session has been working at least once, the threshold screen detection needs before it may
    /// call an idle screen `waiting`.
    pub ever_worked: bool,
    /// A process is running behind this session right now.
    ///
    /// Clients used to decide this for themselves, and a client that had not started a session had no way
    /// to tell "not running" from "running, just not opened here" — so it mounted a terminal, and mounting
    /// starts a process. That is how a browser connecting to a desktop that had merely *restored* a
    /// workspace launched every one of those sessions for real.
    pub alive: bool,
    /// Commands this session started with `vrun` that are still running, oldest first.
    pub runs: Vec<crate::agent::runs::RunBrief>,
    /// Whether this session's idle replies are consumed by another workflow session rather than the
    /// user: `"parent"` for an active executor/reviewer waiting on its parent/peer session, or
    /// `"children"` for a planner waiting on dispatched workers. While set, automatic completion
    /// signals (`waiting`, `background`, `notify`) do not raise `unread` or trigger notifications;
    /// interactive `asking` prompts and manual Pending markers still alert the user.
    pub workflow_wait: Option<String>,
    /// Whether this session is muted by the user and must never enter the Pending state (no `unread`,
    /// no notifications, no Pending indicator or count).
    #[serde(default)]
    pub muted: bool,
    /// Milliseconds since the epoch of the last change, for clients that need to order records.
    pub updated_at: u64,
}

#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CodexReadReceipt {
    pub thread_id: String,
    pub revision: String,
}

pub(crate) fn set_codex_read_receipt(ctx: &AppCtx, session_id: &str, receipt: Option<CodexReadReceipt>) {
    update(ctx, session_id, |s| s.codex_read_receipt = receipt);
}

pub(crate) fn codex_read_receipt(session_id: &str) -> Option<CodexReadReceipt> {
    hub().lock().unwrap().states.get(session_id).and_then(|state| state.codex_read_receipt.clone())
}

pub(crate) fn replace_codex_read_receipt(ctx: &AppCtx, session_id: &str, expected: Option<&CodexReadReceipt>, next: Option<CodexReadReceipt>) {
    update(ctx, session_id, |state| {
        if state.codex_read_receipt.as_ref() == expected {
            state.codex_read_receipt = next;
        }
    });
}

/// How long a `working` result holds the display against a result that ends the turn.
///
/// Agents commonly emit "started" and "finished" within the same instant — a tool call that returns
/// immediately, a turn that produces no output. Showing both would flash green and go straight back, so a
/// finish arriving this soon after a start waits out the remainder before it is applied.
///
/// Conversation-view sessions are exempt. Their states are the protocol's own turn boundaries rather
/// than hook callbacks racing each other, and the pane that shows them already ends the turn at once:
/// holding the dot on `working` would keep its stop button up after the turn is over, and hide a
/// permission question that follows an answered one.
const WORKING_HOLD: Duration = Duration::from_millis(1200);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum UserTurnPhase {
    /// A direct user message is running in the current turn.
    Active,
    /// A direct user message is queued behind an already-running turn.
    Queued,
}

struct Hub {
    states: HashMap<String, SessionState>,
    /// Sessions changed since the last broadcast.
    dirty: HashSet<String>,
    /// When each session last reported that it started working, for the hold above. Kept out of the
    /// record because it changes on every working signal and would make every one of them a broadcast.
    working_since: HashMap<String, Instant>,
    /// Executor/reviewer sessions whose `workflow_wait = "parent"` cleared while a turn was still
    /// running (`working` or `background`), keeping that single finishing worker turn from raising
    /// user-facing Pending after the planner already finished or stopped the workflow.
    draining_workflow_turns: HashSet<String>,
    /// Active workflow sessions (`"children"` or `"parent"`) that received a direct user prompt
    /// via `chat_send`, allowing that user-initiated reply to raise Pending unless a worker hands
    /// the turn back to its workflow peer via `vtell --report` / `vflow`.
    workflow_user_turns: HashMap<String, UserTurnPhase>,
    /// Count of active runtime tool permissions delegated from v2 child workers to each planner.
    delegated_asking_counts: HashMap<String, usize>,
    /// Each session's native `agent_state`, preserved while delegated child permissions temporarily
    /// elevate a planner session to `"asking"`.
    own_agent_states: HashMap<String, Option<String>>,
    /// Planners that already held `unread = true` before their first delegated permission arrived.
    delegated_prior_unread: HashSet<String>,
    /// Sessions muted by the user so they never raise `unread` (Pending) or trigger notifications.
    muted: HashSet<String>,
}

/// Whether `wait` marks a v2 centralized worker (`exec_standby`, `exec_active`, or `reviewer`)
/// whose own Pending / unread / asking indicators must always be suppressed.
pub fn is_v2_worker_wait(wait: Option<&str>) -> bool {
    matches!(wait, Some("exec_standby" | "exec_active" | "reviewer"))
}

fn is_any_worker_wait(wait: Option<&str>) -> bool {
    matches!(wait, Some("parent" | "exec_standby" | "exec_active" | "reviewer"))
}

fn hub() -> &'static Mutex<Hub> {
    static HUB: OnceLock<Mutex<Hub>> = OnceLock::new();
    HUB.get_or_init(|| {
        Mutex::new(Hub {
            states: HashMap::new(),
            dirty: HashSet::new(),
            working_since: HashMap::new(),
            draining_workflow_turns: HashSet::new(),
            workflow_user_turns: HashMap::new(),
            delegated_asking_counts: HashMap::new(),
            own_agent_states: HashMap::new(),
            delegated_prior_unread: HashSet::new(),
            muted: HashSet::new(),
        })
    })
}

/// True while a coalescing flush is already scheduled, so a burst schedules one thread, not one per change.
fn flush_scheduled() -> &'static AtomicBool {
    static SCHEDULED: OnceLock<AtomicBool> = OnceLock::new();
    SCHEDULED.get_or_init(|| AtomicBool::new(false))
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Every record currently known, for the `session_states` batch query.
///
/// Sessions with nothing worth saying are simply absent; a client treats a missing record as "no
/// unread, nothing known", which is what a freshly imported session looks like.
pub fn snapshot() -> HashMap<String, SessionState> {
    hub().lock().unwrap().states.clone()
}

/// Chat owns lifecycle facts until another engine declares its source, even after its process stops.
/// Descendant CLIs inherit the session's command environment; their terminal hooks cannot own it.
pub fn has_chat_source(session_id: &str) -> bool {
    hub().lock().unwrap().states.get(session_id)
        .is_some_and(|record| record.state_source.as_deref() == Some("chat"))
}

/// Drop a session's record, called when the session itself is deleted.
///
/// Records are deliberately kept when a *process* exits — an agent that finished its work and left an
/// unread result behind must stay marked — so only removal from the tree clears one.
pub fn forget(session_id: &str) {
    let mut guard = hub().lock().unwrap();
    guard.states.remove(session_id);
    guard.dirty.remove(session_id);
    guard.working_since.remove(session_id);
    guard.draining_workflow_turns.remove(session_id);
    guard.workflow_user_turns.remove(session_id);
    guard.delegated_asking_counts.remove(session_id);
    guard.own_agent_states.remove(session_id);
    guard.delegated_prior_unread.remove(session_id);
    guard.muted.remove(session_id);
}

/// Whether `session_id` is muted and must never enter Pending or fire notifications.
pub fn is_muted(session_id: &str) -> bool {
    hub().lock().unwrap().muted.contains(session_id)
}

/// Mute or unmute a session. Muting immediately clears any existing `unread` / Pending marker.
pub fn set_muted(ctx: &AppCtx, session_id: &str, muted: bool) -> bool {
    update_hub(ctx, session_id, false, |hub, record| {
        if muted {
            hub.muted.insert(session_id.to_string());
            hub.delegated_prior_unread.remove(session_id);
            record.muted = true;
            record.unread = false;
            record.unread_manual = false;
        } else {
            hub.muted.remove(session_id);
            record.muted = false;
        }
    })
}

/// Seed muted sessions from SQLite at startup so muted sessions stay quiet before any client connects.
pub fn sync_muted_from_db(ctx: &AppCtx) {
    let ids = {
        let conn = ctx.db().conn.lock().unwrap();
        match crate::db::repo::list_muted_session_ids(&conn) {
            Ok(ids) => ids,
            Err(err) => {
                crate::diagnostic_warn!("failed to load muted sessions: {err}");
                return;
            }
        }
    };
    let changed = {
        let mut guard = hub().lock().unwrap();
        let mut any_changed = false;
        for id in ids {
            guard.muted.insert(id.clone());
            let before = guard.states.get(&id).cloned().unwrap_or_default();
            let mut candidate = before.clone();
            candidate.muted = true;
            candidate.unread = false;
            candidate.unread_manual = false;
            let compared = SessionState { updated_at: before.updated_at, ..candidate.clone() };
            if compared != before || !guard.states.contains_key(&id) {
                candidate.updated_at = now_ms();
                guard.states.insert(id.clone(), candidate);
                guard.dirty.insert(id);
                any_changed = true;
            }
        }
        any_changed
    };
    if changed {
        schedule_flush(ctx);
    }
}

/// Apply `edit` to a session's record and broadcast if anything actually changed.
///
/// Returns whether the record changed. Callers may run on every incoming signal, so an unchanged record
/// must cost nothing: no timestamp bump, no dirty flag, no broadcast.
///
/// One move is not applied straight away. When the edit ends a turn that started less than
/// `WORKING_HOLD` ago, everything else in the edit lands now and the visible state stays `working` until
/// the window closes — see `WORKING_HOLD` for why. The delayed move is re-checked when it fires, so a
/// newer result simply supersedes it.
fn update(ctx: &AppCtx, session_id: &str, edit: impl FnOnce(&mut SessionState)) -> bool {
    update_with(ctx, session_id, true, edit)
}

/// `update`, with the option to skip the end-of-turn hold.
///
/// Skipping is for a state the **user** just caused: after pressing Ctrl+C, a further second of stale
/// green reads as the interrupt having failed. The hold exists for automatic transitions, where the flash
/// has no meaning to anyone.
fn update_with(
    ctx: &AppCtx,
    session_id: &str,
    hold: bool,
    edit: impl FnOnce(&mut SessionState),
) -> bool {
    update_hub(ctx, session_id, hold, |_, s| edit(s))
}

fn update_hub(
    ctx: &AppCtx,
    session_id: &str,
    hold: bool,
    edit: impl FnOnce(&mut Hub, &mut SessionState),
) -> bool {
    let mut deferred: Option<(Option<String>, Duration)> = None;
    let changed = {
        let mut guard = hub().lock().unwrap();
        let before = guard.states.get(session_id).cloned().unwrap_or_default();
        let mut candidate = before.clone();
        edit(&mut guard, &mut candidate);

        // Muted sessions never carry an unread/Pending marker regardless of which path updated the record.
        let is_muted = guard.muted.contains(session_id);
        candidate.muted = is_muted;
        if is_muted {
            candidate.unread = false;
            candidate.unread_manual = false;
        }

        let left_working =
            before.agent_state.as_deref() == Some("working") && candidate.agent_state.as_deref() != Some("working");
        if left_working && hold && candidate.state_source.as_deref() != Some("chat") {
            if let Some(remaining) = guard
                .working_since
                .get(session_id)
                .and_then(|since| WORKING_HOLD.checked_sub(since.elapsed()))
            {
                deferred = Some((candidate.agent_state.clone(), remaining));
                // Hold the display on `working`; every other part of this edit still applies now. The
                // unread marker in particular belongs to the result, not to when it is shown.
                candidate.agent_state = before.agent_state.clone();
            }
        }
        if candidate.agent_state.as_deref() == Some("working")
            && before.agent_state.as_deref() != Some("working")
        {
            guard.working_since.insert(session_id.to_string(), Instant::now());
        }

        // Compare every field except the timestamp, which the comparison itself decides whether to move.
        let compared = SessionState { updated_at: before.updated_at, ..candidate.clone() };
        if compared == before {
            false
        } else {
            candidate.updated_at = now_ms();
            guard.states.insert(session_id.to_string(), candidate);
            guard.dirty.insert(session_id.to_string());
            true
        }
    };
    if let Some((state, remaining)) = deferred {
        schedule_hold(ctx, session_id, state, remaining);
    }
    if changed {
        schedule_flush(ctx);
    }
    changed
}

/// Apply a held end-of-turn state once its window closes, unless something newer has already moved on.
fn schedule_hold(ctx: &AppCtx, session_id: &str, state: Option<String>, remaining: Duration) {
    let ctx = ctx.clone();
    let session_id = session_id.to_string();
    std::thread::spawn(move || {
        std::thread::sleep(remaining);
        update_hub(&ctx, &session_id, false, |hub, record| {
            // Only a session still showing `working` is waiting for this. Anything else means a newer
            // result arrived meanwhile and this one is stale.
            if record.agent_state.as_deref() == Some("working") {
                let next = if is_v2_worker_wait(record.workflow_wait.as_deref())
                    && state.as_deref() == Some("asking")
                {
                    Some("working".to_string())
                } else {
                    state
                };
                hub.own_agent_states.insert(session_id.clone(), next.clone());
                if hub.delegated_asking_counts.get(&session_id).copied().unwrap_or(0) > 0 {
                    record.agent_state = Some("asking".to_string());
                } else {
                    record.agent_state = next;
                }
            }
        });
    });
}

/// Ensure one broadcast goes out within `COALESCE`, collecting everything that changed meanwhile.
fn schedule_flush(ctx: &AppCtx) {
    if flush_scheduled().swap(true, Ordering::SeqCst) {
        return;
    }
    let ctx = ctx.clone();
    std::thread::spawn(move || {
        std::thread::sleep(COALESCE);
        // Clear the flag before reading the dirty set, so a change landing during this drain schedules
        // the next flush instead of being held until some later change happens to come along.
        flush_scheduled().store(false, Ordering::SeqCst);
        let batch = drain_dirty();
        if !batch.is_empty() {
            ctx.emit(STATE_EVENT, batch);
        }
    });
}

/// Take the changed records, leaving the dirty set empty.
fn drain_dirty() -> HashMap<String, SessionState> {
    let mut guard = hub().lock().unwrap();
    let ids: Vec<String> = guard.dirty.drain().collect();
    ids.into_iter()
        .filter_map(|id| guard.states.get(&id).map(|s| (id.clone(), s.clone())))
        .collect()
}

/// Raise or clear a session's unread marker.
///
/// Clearing is what `session_mark_read` does after a client has had the session on screen, in a focused
/// window, for long enough to count as read. Raising happens from `observe_status` below, and — until
/// screen detection reports through the backend — from a client that saw something worth a look.
pub fn set_unread(ctx: &AppCtx, session_id: &str, unread: bool) -> bool {
    update_hub(ctx, session_id, true, |hub, s| {
        if !unread {
            hub.delegated_prior_unread.remove(session_id);
        }
        if unread && (is_v2_worker_wait(s.workflow_wait.as_deref()) || hub.muted.contains(session_id)) {
            return;
        }
        s.unread = unread;
        s.unread_manual = false;
    })
}

/// Raise the unread marker by hand, from the session menu's Mark as Pending.
///
/// Differs from `set_unread` only in flagging the marker as manual, so clients skip the system
/// notification a new result would bring. A marker already raised by a result keeps its origin.
pub fn mark_pending(ctx: &AppCtx, session_id: &str) -> bool {
    update_hub(ctx, session_id, true, |hub, s| {
        if is_v2_worker_wait(s.workflow_wait.as_deref()) || hub.muted.contains(session_id) {
            return;
        }
        if !s.unread {
            s.unread = true;
            s.unread_manual = true;
        }
    })
}

/// Record whether a process is running behind this session.
///
/// Set when one starts and cleared when it ends, including a deliberate kill. The record itself survives:
/// a session whose agent finished and left an unread result behind still has something to say.
pub fn set_alive(ctx: &AppCtx, session_id: &str, alive: bool) -> bool {
    update(ctx, session_id, |s| s.alive = alive)
}

/// Record the session's live `vrun` commands, as the runs registry last found them.
pub fn set_runs(ctx: &AppCtx, session_id: &str, runs: Vec<crate::agent::runs::RunBrief>) -> bool {
    update(ctx, session_id, |s| s.runs = runs)
}

/// Synchronize active workflow wait roles across all known sessions in one pass.
///
/// Entering a workflow wait clears any non-manual `unread` marker unless the session is actively
/// `asking` the user for confirmation, so stale Pending dots clear when work is handed off.
pub fn sync_workflow_waits(ctx: &AppCtx, desired: HashMap<String, &'static str>) -> bool {
    let changed = {
        let mut guard = hub().lock().unwrap();
        let mut ids: HashSet<String> = guard
            .states
            .iter()
            .filter_map(|(id, record)| record.workflow_wait.as_ref().map(|_| id.clone()))
            .collect();
        ids.extend(desired.keys().cloned());

        let mut any_changed = false;
        for session_id in ids {
            let next = desired.get(&session_id).map(|role| (*role).to_string());
            let before = match guard.states.get(&session_id) {
                Some(existing) => existing.clone(),
                None if next.is_some() => SessionState::default(),
                None => continue,
            };
            let mut candidate = before.clone();
            let entered_wait = before.workflow_wait.is_none() && next.is_some();
            let left_worker_wait =
                is_any_worker_wait(before.workflow_wait.as_deref()) && next.is_none();
            let had_user_turn =
                next.is_none() && guard.workflow_user_turns.remove(&session_id).is_some();
            if next.is_some() {
                guard.draining_workflow_turns.remove(&session_id);
            } else if left_worker_wait
                && !had_user_turn
                && matches!(before.agent_state.as_deref(), Some("working" | "background" | "asking"))
            {
                guard.draining_workflow_turns.insert(session_id.clone());
            }
            candidate.workflow_wait = next;
            if is_v2_worker_wait(candidate.workflow_wait.as_deref()) {
                guard.workflow_user_turns.remove(&session_id);
                candidate.unread = false;
                candidate.unread_manual = false;
                if candidate.agent_state.as_deref() == Some("asking") {
                    candidate.agent_state = Some("working".to_string());
                    guard.own_agent_states.insert(session_id.clone(), candidate.agent_state.clone());
                }
            } else if entered_wait
                && !candidate.unread_manual
                && candidate.agent_state.as_deref() != Some("asking")
            {
                candidate.unread = false;
            }
            if guard.muted.contains(&session_id) {
                candidate.muted = true;
                candidate.unread = false;
                candidate.unread_manual = false;
            }
            let compared = SessionState { updated_at: before.updated_at, ..candidate.clone() };
            if compared != before {
                candidate.updated_at = now_ms();
                guard.states.insert(session_id.clone(), candidate);
                guard.dirty.insert(session_id);
                any_changed = true;
            }
        }
        any_changed
    };
    if changed {
        schedule_flush(ctx);
    }
    changed
}

/// Record a direct user submission (`chat_send`) so any workflow session (`"children"` planner or
/// `"parent"` child executor/reviewer) raises Pending when replying to the user, and a non-queued
/// user turn on a former worker cancels any in-flight workflow drain.
pub fn note_user_prompt(session_id: &str, behavior: &str) {
    let mut guard = hub().lock().unwrap();
    if behavior != "queue" {
        guard.draining_workflow_turns.remove(session_id);
    }
    if let Some(record) = guard.states.get(session_id) {
        if record.workflow_wait.is_some() && !is_v2_worker_wait(record.workflow_wait.as_deref()) {
            let phase = if behavior == "queue"
                && record.agent_state.as_deref() == Some("working")
            {
                UserTurnPhase::Queued
            } else {
                UserTurnPhase::Active
            };
            guard.workflow_user_turns.insert(session_id.to_string(), phase);
        }
    }
}

/// Reconcile the recorded user-prompt phase with the actual `chat_send` delivery outcome.
pub fn finalize_user_prompt(session_id: &str, outcome: Option<&str>) {
    let mut guard = hub().lock().unwrap();
    match outcome {
        Some("sent" | "steered") => {
            if let Some(phase) = guard.workflow_user_turns.get_mut(session_id) {
                *phase = UserTurnPhase::Active;
            }
        }
        Some("queued") => {
            if let Some(phase) = guard.workflow_user_turns.get_mut(session_id) {
                *phase = UserTurnPhase::Queued;
            }
        }
        _ => {
            guard.workflow_user_turns.remove(session_id);
        }
    }
}

/// Record that an executor or reviewer handed its current turn back to a workflow peer (such as
/// `vtell --report` or `vflow accept`). An active user-prompted turn is now owned by that peer and
/// settles quietly, whereas a user message queued behind an automated turn promotes to `Active`.
pub fn note_worker_handoff(session_id: &str) {
    let mut guard = hub().lock().unwrap();
    match guard.workflow_user_turns.get(session_id).copied() {
        Some(UserTurnPhase::Active) => {
            guard.workflow_user_turns.remove(session_id);
        }
        Some(UserTurnPhase::Queued) => {
            guard.workflow_user_turns.insert(session_id.to_string(), UserTurnPhase::Active);
        }
        None => {}
    }
}

/// A deliberately stopped chat process has no active turn. Apply this immediately, without the
/// display hold, so a delayed Waiting transition cannot overwrite a replacement's Working state.
pub fn set_stopped(ctx: &AppCtx, session_id: &str) -> bool {
    update_hub(ctx, session_id, false, |hub, record| {
        hub.draining_workflow_turns.remove(session_id);
        hub.workflow_user_turns.remove(session_id);
        record.alive = false;
        let own = Some("waiting".to_string());
        hub.own_agent_states.insert(session_id.to_string(), own.clone());
        if hub.delegated_asking_counts.get(session_id).copied().unwrap_or(0) > 0 {
            record.agent_state = Some("asking".to_string());
        } else {
            record.agent_state = own;
        }
    })
}

/// A restarted host explicitly declares dormant chat sessions instead of retaining a client's old work state.
pub fn restore_stopped_chat(ctx: &AppCtx, session_id: &str, kind: &str) {
    update_hub(ctx, session_id, false, |hub, record| {
        hub.draining_workflow_turns.remove(session_id);
        hub.workflow_user_turns.remove(session_id);
        record.alive=false;
        record.agent=Some(kind.to_string());
        let own = Some("waiting".to_string());
        hub.own_agent_states.insert(session_id.to_string(), own.clone());
        record.agent_state = if hub.delegated_asking_counts.get(session_id).copied().unwrap_or(0) > 0 {
            Some("asking".into())
        } else {
            own
        };
        record.state_source=Some("chat".into());
        record.authoritative=true;
    });
}

/// Declare that an unattached previous chat agent or orphaned process group is still running behind
/// `session_id`, keeping `alive` true so clients offer `Kill Process` until it exits or is stopped.
pub fn restore_lingering_chat(ctx: &AppCtx, session_id: &str, kind: &str) {
    update_hub(ctx, session_id, false, |hub, record| {
        hub.draining_workflow_turns.remove(session_id);
        hub.workflow_user_turns.remove(session_id);
        record.alive = true;
        record.agent = Some(kind.to_string());
        let own = Some("waiting".to_string());
        hub.own_agent_states.insert(session_id.to_string(), own.clone());
        record.agent_state = if hub.delegated_asking_counts.get(session_id).copied().unwrap_or(0) > 0 {
            Some("asking".into())
        } else {
            own
        };
        record.state_source = Some("chat".into());
        record.authoritative = true;
    });
}

/// Synchronize delegated child runtime tool-permission counts across all planners.
///
/// Each entry in `counts` maps `planner_id -> (pending_count, planner_agent_kind)`. When a planner
/// gains delegated permissions, its displayed `agent_state` elevates to `"asking"` and `unread` is
/// raised so the user sees Pending immediately even while `workflow_wait` is `"children"`. Once all
/// delegated permissions resolve, the planner returns to its native `agent_state`.
pub fn sync_delegated_permissions(
    ctx: &AppCtx,
    counts: HashMap<String, (usize, Option<String>)>,
) -> bool {
    let mut mobile_alerts: Vec<String> = Vec::new();
    let changed = {
        let mut guard = hub().lock().unwrap();
        let mut planner_ids: HashSet<String> = guard.delegated_asking_counts.keys().cloned().collect();
        planner_ids.extend(counts.keys().cloned());

        let mut any_changed = false;
        for planner_id in planner_ids {
            let (count, planner_kind) = counts.get(&planner_id).cloned().unwrap_or((0, None));
            let prev_count = guard.delegated_asking_counts.get(&planner_id).copied().unwrap_or(0);
            if count == 0 && prev_count == 0 {
                continue;
            }
            let before = guard.states.get(&planner_id).cloned().unwrap_or_default();
            let mut candidate = before.clone();
            let planner_muted = guard.muted.contains(&planner_id);
            candidate.muted = planner_muted;
            if count > 0 {
                if prev_count == 0 {
                    guard.own_agent_states.entry(planner_id.clone()).or_insert_with(|| before.agent_state.clone());
                    if before.unread && !planner_muted {
                        guard.delegated_prior_unread.insert(planner_id.clone());
                    } else {
                        guard.delegated_prior_unread.remove(&planner_id);
                    }
                }
                guard.delegated_asking_counts.insert(planner_id.clone(), count);
                if candidate.agent.is_none() {
                    candidate.agent = planner_kind;
                }
                candidate.agent_state = Some("asking".to_string());
                if count > prev_count && !planner_muted {
                    candidate.unread = true;
                    candidate.unread_manual = false;
                    mobile_alerts.push(planner_id.clone());
                } else if planner_muted {
                    candidate.unread = false;
                    candidate.unread_manual = false;
                }
            } else {
                guard.delegated_asking_counts.remove(&planner_id);
                let restored = guard.own_agent_states.get(&planner_id).cloned().unwrap_or(None);
                candidate.agent_state = restored;
                let prior_unread = guard.delegated_prior_unread.remove(&planner_id);
                if candidate.agent_state.as_deref() != Some("asking")
                    && !candidate.unread_manual
                    && (candidate.workflow_wait.as_deref() == Some("children")
                        || candidate.agent_state.as_deref() == Some("working")
                        || !prior_unread)
                {
                    candidate.unread = false;
                }
            }
            let compared = SessionState { updated_at: before.updated_at, ..candidate.clone() };
            if compared != before {
                candidate.updated_at = now_ms();
                guard.states.insert(planner_id.clone(), candidate);
                guard.dirty.insert(planner_id);
                any_changed = true;
            }
        }
        any_changed
    };
    if changed {
        schedule_flush(ctx);
    }
    for planner_id in mobile_alerts {
        crate::mobile_push::observe(ctx, &planner_id, "asking", None);
    }
    changed
}

/// Agent states that mean "a human should look at this". `background` counts: its turn has a reply to
/// read even though the work that turn started is still running.
const NOTIFY_STATES: [&str; 3] = ["asking", "waiting", "background"];

/// Inspect a `pty://status/{id}` payload on its way out and raise the unread marker when it warrants one.
///
/// `previous` is the state this session last broadcast, read before the status cache is overwritten.
/// The conditions match what every client used to apply for itself:
/// - a **state** signal that is not `silent` (a silent one is a correction or a snapshot replayed on
///   attach, not a new result), whose state is asking, waiting, or background, and which is an actual
///   transition rather than a repeat of what is already displayed;
/// - a **notify** signal (OSC 9 / OSC 777) on a session with no authoritative hook source, which is the
///   same fallback rule the frontend applied to avoid duplicating a hook-driven notification.
///
/// The same kind of transition into `working` clears the marker. The session has moved past the result
/// or question the marker pointed at, and keeping it would hide the working state behind it until
/// someone opened the session. The marker comes back when this turn ends, with the new result.
///
/// What deliberately does *not* appear here is the visibility test. A client used to skip the marker
/// when its own window was focused and showing the session; that made "unread" mean "unread on this
/// device". The marker is now raised unconditionally, and the client watching the session clears it
/// moments later through the normal read path.
pub fn observe_status(
    ctx: &AppCtx,
    session_id: &str,
    payload: &serde_json::Value,
    previous: Option<&serde_json::Value>,
) {
    let kind = payload.get("kind").and_then(serde_json::Value::as_str);
    // The state a non-silent state signal moves the session into, when it differs from the one displayed.
    let entered = match kind {
        Some("state") => {
            let silent = payload
                .get("silent")
                .and_then(serde_json::Value::as_bool)
                .unwrap_or(false);
            let state = payload.get("state").and_then(serde_json::Value::as_str);
            let prev_state = previous
                .and_then(|p| p.get("state"))
                .and_then(serde_json::Value::as_str);
            state.filter(|_| !silent && state != prev_state)
        }
        _ => None,
    };
    let notable = match kind {
        Some("state") => entered.is_some_and(|s| NOTIFY_STATES.contains(&s)),
        Some("notify") => !previous
            .and_then(|p| p.get("authoritative"))
            .and_then(serde_json::Value::as_bool)
            .unwrap_or(false),
        _ => false,
    };
    let resumed = entered == Some("working");
    let mut notify_state: Option<&str> = None;
    // One update for both, so a signal that changes state and raises the marker produces one broadcast.
    update_hub(ctx, session_id, true, |hub, record| {
        apply_signal(record, payload);
        let v2_worker = is_v2_worker_wait(record.workflow_wait.as_deref());
        if v2_worker && record.agent_state.as_deref() == Some("asking") {
            record.agent_state = Some("working".to_string());
        }
        hub.own_agent_states.insert(session_id.to_string(), record.agent_state.clone());
        let has_delegated = hub.delegated_asking_counts.get(session_id).copied().unwrap_or(0) > 0;
        if has_delegated {
            record.agent_state = Some("asking".to_string());
        }
        if resumed {
            hub.draining_workflow_turns.remove(session_id);
        }
        if entered == Some("asking") && !v2_worker {
            hub.draining_workflow_turns.remove(session_id);
            hub.workflow_user_turns.remove(session_id);
        }
        let draining = hub.draining_workflow_turns.contains(session_id);
        let user_turn = record.workflow_wait.is_some()
            && !v2_worker
            && hub.workflow_user_turns.contains_key(session_id);
        if entered == Some("waiting") {
            hub.draining_workflow_turns.remove(session_id);
            hub.workflow_user_turns.remove(session_id);
        }
        // Active workflow sessions awaiting a parent or child peer (or draining their final
        // worker turn right after the workflow ended) do not need user attention for ordinary
        // turn completions; v2 centralized workers and user-muted sessions suppress unread unconditionally.
        let muted = hub.muted.contains(session_id);
        let suppress_unread = v2_worker
            || muted
            || ((record.workflow_wait.is_some() || draining)
                && entered != Some("asking")
                && !user_turn);
        if v2_worker || muted {
            record.unread = false;
            record.unread_manual = false;
        } else if notable && !suppress_unread {
            record.unread = true;
            record.unread_manual = false;
            notify_state = Some(
                payload
                    .get("state")
                    .and_then(serde_json::Value::as_str)
                    .unwrap_or("waiting"),
            );
        }
        if resumed && !has_delegated {
            record.unread = false;
            record.unread_manual = false;
        }
    });
    if let Some(state) = notify_state {
        crate::mobile_push::observe(ctx, session_id, state, payload.get("body").and_then(serde_json::Value::as_str));
    }
}

/// Fold one status signal into a session's record.
///
/// These rules are the ones every client used to apply to its own copy, moved here **unchanged** so
/// that this step only relocates the answer and does not alter it. Each exists because of a specific
/// failure:
/// - an authoritative source latches `authoritative`, because a hook that reports the whole turn must
///   not be second-guessed afterwards by a guess drawn from raw output;
/// - `busy` (sustained output) may stand in for state only while there is an agent, it is not Codex,
///   and nothing authoritative has spoken. Codex is excluded outright: its modern builds are hook-only,
///   and inferring an exact state from legacy output would be inventing precision that is not there;
/// - `ever_worked` latches on any working result, because screen detection may only read an idle screen
///   as `waiting` for a session that has actually worked — otherwise a freshly opened, empty prompt
///   would report a finished turn that never ran.
///
/// Screen detection itself is absent on purpose: it reads a rendered terminal grid, which exists only in
/// a client. It reaches the backend as a report in a later step.
fn apply_signal(record: &mut SessionState, payload: &serde_json::Value) {
    let str_at = |key: &str| {
        payload
            .get(key)
            .and_then(serde_json::Value::as_str)
            .map(str::to_string)
    };
    let bool_at = |key: &str| {
        payload
            .get(key)
            .and_then(serde_json::Value::as_bool)
            .unwrap_or(false)
    };
    match payload.get("kind").and_then(serde_json::Value::as_str) {
        Some("agent") => {
            let agent = str_at("agent");
            match agent.as_deref() {
                None => {
                    // The agent is gone — the session dropped back to a plain shell. Everything derived
                    // from it goes with it, or a stale state would keep colouring a shell prompt.
                    record.agent_state = None;
                    record.state_source = None;
                    record.authoritative = false;
                    record.hook_ready = false;
                }
                Some("codex") => {
                    // Codex declares its source at launch. A hook-capable session counts as authoritative
                    // from that moment, before its first lifecycle event, so nothing guessed from output
                    // can win the startup race. Any state replayed by an earlier attach is dropped: the
                    // cached lifecycle snapshot follows this marker and restores the real one.
                    record.state_source = Some(str_at("state_source").unwrap_or_else(|| "legacy".to_string()));
                    record.authoritative = record.state_source.as_deref() == Some("hooks");
                    record.agent_state = None;
                    record.hook_ready = false;
                }
                Some(_) => record.state_source = str_at("state_source"),
            }
            record.agent = agent;
        }
        Some("hook_ready") => {
            // Only modern Codex sends this, and only its hook-only mode has a handshake to prove.
            if record.agent.as_deref() == Some("codex") && record.state_source.as_deref() == Some("hooks") {
                record.hook_ready = true;
            }
        }
        Some("state") => {
            let state = str_at("state");
            let authoritative = bool_at("authoritative");
            // Every agent but Codex and Crush covers its whole turn, so any state from one settles the question.
            // Codex is an exception because its legacy notification reports only completion; taking that
            // as full authority would freeze the session on `waiting` for the rest of its life. Crush is the
            // mirror case: its only hook, PreToolUse, reports `working` and nothing else, so latching on it
            // would discard the screen readings that are its only route back to `waiting` or `asking`.
            let partial_hooks = matches!(record.agent.as_deref(), Some("codex") | Some("crush"));
            if !partial_hooks || authoritative {
                record.authoritative = true;
            }
            if record.agent.as_deref() == Some("codex") && authoritative {
                record.hook_ready = true;
            }
            if state.as_deref() == Some("working") {
                record.ever_worked = true;
            }
            record.agent_state = state;
        }
        Some("busy") => {
            let busy = bool_at("busy");
            if record.agent.is_some()
                && record.agent.as_deref() != Some("codex")
                && !record.authoritative
            {
                record.agent_state =
                    Some(if busy { "working" } else { "waiting" }.to_string());
                if busy {
                    record.ever_worked = true;
                }
            }
        }
        _ => {}
    }
}

/// What a client saw on a session's rendered terminal screen.
///
/// This mirrors the frontend's `ScreenDetection` because the reading itself cannot move here: the backend
/// parses the output stream only far enough to recognise bells and OSC sequences, while this reads a laid
/// out grid — the box-drawing rules, the prompt glyph, the spinner frames — which exists only where a
/// terminal is actually rendered. So the client reports what it saw, and the arbitration stays here.
#[derive(Clone, Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScreenReport {
    /// The state the screen suggests.
    pub state: String,
    /// A confirmation prompt is plainly on screen — a strong signal, not a guess.
    pub visible_blocker: bool,
    /// A work indicator is plainly on screen.
    pub visible_working: bool,
    /// The screen is a transcript viewer or some other non-live view and says nothing about state.
    pub skip: bool,
}

/// Fold a screen reading from the client that is displaying this terminal.
///
/// `reporter` must be the session's current size owner — the one client actually rendering it. Two
/// clients showing the same session render it at the same grid because only the owner may resize, so
/// only the owner's reading describes what the session really looks like; anyone else is reading a
/// scaled copy and is refused.
///
/// Everything after that is the arbitration this used to do in the client, unchanged:
/// - Codex is never read from its screen at all. Its official events are its only source, and an absent
///   event stays visibly absent rather than being guessed at;
/// - an authoritative source outranks the screen outright;
/// - a visible confirmation prompt or a visible work indicator is taken at face value;
/// - anything weaker needs the session to have worked at least once, or a freshly opened empty prompt
///   reads as a finished turn that never ran.
pub fn report_screen(
    ctx: &AppCtx,
    session_id: &str,
    reporter: &str,
    owner: Option<&str>,
    screen: ScreenReport,
) -> Result<(), String> {
    if owner != Some(reporter) {
        return Err("screen report ignored: this client does not own the terminal".to_string());
    }
    if screen.skip {
        return Ok(());
    }
    update_hub(ctx, session_id, true, |hub, record| {
        if record.agent.is_none()
            || record.agent.as_deref() == Some("codex")
            || record.authoritative
        {
            return;
        }
        let mut resolved = if screen.visible_blocker {
            "asking"
        } else if screen.visible_working {
            "working"
        } else if !record.ever_worked {
            // Neither indicator is on screen and this session has never worked: there is nothing here
            // worth overriding a quiet state with.
            return;
        } else {
            match screen.state.as_str() {
                "working" | "asking" | "waiting" => &screen.state,
                _ => return,
            }
        };
        if resolved == "asking" && is_v2_worker_wait(record.workflow_wait.as_deref()) {
            resolved = "working";
        }
        if resolved == "working" {
            record.ever_worked = true;
        }
        let own = Some(resolved.to_string());
        hub.own_agent_states.insert(session_id.to_string(), own.clone());
        if hub.delegated_asking_counts.get(session_id).copied().unwrap_or(0) > 0 {
            record.agent_state = Some("asking".to_string());
        } else {
            record.agent_state = own;
        }
    });
    Ok(())
}

/// Fold a user interrupt — Ctrl+C, or Esc on its own — reported by a client.
///
/// Claude and the other fallback agents emit no completion event after an interrupt, so without this the
/// session sits on `working` until something else happens to correct it. Codex is excluded: it is
/// hook-only, its Stop event owns this transition, and a missing one must stay visible rather than be
/// papered over. Only a session that is currently working has anything to interrupt.
pub fn report_interrupt(ctx: &AppCtx, session_id: &str) {
    update_hub(ctx, session_id, false, |hub, record| {
        if record.agent.is_none() || record.agent.as_deref() == Some("codex") {
            return;
        }
        if record.agent_state.as_deref() == Some("working") {
            let own = Some("waiting".to_string());
            hub.own_agent_states.insert(session_id.to_string(), own.clone());
            if hub.delegated_asking_counts.get(session_id).copied().unwrap_or(0) > 0 {
                record.agent_state = Some("asking".to_string());
            } else {
                record.agent_state = own;
            }
        }
    });
}

/// Serialize tests that touch the hub and start each from an empty one.
///
/// The hub is a process-wide singleton while cargo runs tests in parallel threads, so any two tests
/// would otherwise see each other's records. Waiting out one coalescing window before resetting also
/// lets a flush thread left over from the previous test finish: it would otherwise drain this test's
/// changes into the previous test's context, where nobody is listening.
#[cfg(test)]
pub fn test_lock() -> std::sync::MutexGuard<'static, ()> {
    static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
    let guard = LOCK
        .get_or_init(|| Mutex::new(()))
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    std::thread::sleep(COALESCE * 2);
    let mut hub = hub().lock().unwrap();
    hub.states.clear();
    hub.dirty.clear();
    hub.working_since.clear();
    hub.draining_workflow_turns.clear();
    hub.workflow_user_turns.clear();
    hub.delegated_asking_counts.clear();
    hub.own_agent_states.clear();
    hub.delegated_prior_unread.clear();
    hub.muted.clear();
    flush_scheduled().store(false, Ordering::SeqCst);
    guard
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// A headless AppCtx over a throwaway database, matching the helper used elsewhere.
    fn ctx(tag: &str) -> AppCtx {
        let dir = std::env::temp_dir().join(format!("vlx-session-state-{tag}-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("t.db")).unwrap();
        AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(dir, db)))
    }

    fn state(s: &str, silent: bool) -> serde_json::Value {
        json!({ "kind": "state", "state": s, "silent": silent, "authoritative": true })
    }

    fn unread_of(sid: &str) -> bool {
        snapshot().get(sid).map(|s| s.unread).unwrap_or(false)
    }

    /// A turn that ends with a result nobody has seen raises the marker. It is raised for the session,
    /// not for one client: the visibility test that used to suppress it lived on the client and made
    /// "unread" mean "unread in this window".
    #[test]
    fn a_finished_turn_raises_the_marker() {
        let _lock = test_lock();
        let app = ctx("finished");
        observe_status(&app, "s1", &state("waiting", false), Some(&state("working", false)));
        assert!(unread_of("s1"));
    }

    /// A turn that ends with its background work still running has a reply to read all the same, and
    /// that work finishing later is a result of its own.
    #[test]
    fn a_turn_ending_on_background_raises_the_marker() {
        let _lock = test_lock();
        let app = ctx("background");
        observe_status(&app, "s1", &state("background", false), Some(&state("working", false)));
        assert!(unread_of("s1"));
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("background"));
        set_unread(&app, "s1", false);
        observe_status(&app, "s1", &state("waiting", false), Some(&state("background", false)));
        assert!(unread_of("s1"));
    }

    /// Work starting is not something to read. Only asking and waiting mean a human is needed.
    #[test]
    fn starting_work_raises_nothing() {
        let _lock = test_lock();
        let app = ctx("working");
        observe_status(&app, "s1", &state("working", false), None);
        assert!(!unread_of("s1"));
    }

    /// Work starting again clears the marker. The session has moved past the result it pointed at, and
    /// the working state must show instead of a marker nobody has looked at yet.
    #[test]
    fn resuming_work_clears_the_marker() {
        let _lock = test_lock();
        let app = ctx("resume");
        observe_status(&app, "s1", &state("waiting", false), Some(&state("working", false)));
        assert!(unread_of("s1"));
        observe_status(&app, "s1", &state("working", false), Some(&state("waiting", false)));
        assert!(!unread_of("s1"));
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("working"));
    }

    /// Only a real transition clears it. A silent replay on attach, or a repeat of the working state
    /// already shown, says nothing new about the session.
    #[test]
    fn a_silent_or_repeated_working_keeps_the_marker() {
        let _lock = test_lock();
        let app = ctx("resume-silent");
        set_unread(&app, "s1", true);
        observe_status(&app, "s1", &state("working", true), Some(&state("waiting", false)));
        assert!(unread_of("s1"));
        observe_status(&app, "s1", &state("working", false), Some(&state("working", false)));
        assert!(unread_of("s1"));
    }

    /// A silent signal is a correction or a snapshot replayed on attach, not a new result. Marking on
    /// one would light up every session a client attaches to.
    #[test]
    fn a_silent_correction_raises_nothing() {
        let _lock = test_lock();
        let app = ctx("silent");
        observe_status(&app, "s1", &state("waiting", true), Some(&state("working", false)));
        assert!(!unread_of("s1"));
    }

    /// Repeating the state already on display is not a transition. Agents re-emit their state freely,
    /// and each repeat would otherwise re-raise a marker the user just cleared.
    #[test]
    fn repeating_the_current_state_raises_nothing() {
        let _lock = test_lock();
        let app = ctx("repeat");
        observe_status(&app, "s1", &state("waiting", false), Some(&state("waiting", false)));
        assert!(!unread_of("s1"));
    }

    /// OSC 9 / OSC 777 is the fallback for sessions whose agent has no authoritative hooks. Honouring
    /// it on a hook-driven session would mark the same turn twice.
    #[test]
    fn a_terminal_notification_counts_only_without_authoritative_hooks() {
        let _lock = test_lock();
        let app = ctx("notify");
        let notify = json!({ "kind": "notify", "body": "done" });

        observe_status(&app, "s1", &notify, None);
        assert!(unread_of("s1"), "no hook source: the fallback is all there is");

        observe_status(&app, "s2", &notify, Some(&state("working", false)));
        assert!(!unread_of("s2"), "hooks already cover this session");
    }

    /// Reading clears the marker for everyone, and the record stops changing once it agrees — an
    /// unchanged record must not bump its timestamp or queue another broadcast.
    #[test]
    fn reading_clears_the_marker_and_settles() {
        let _lock = test_lock();
        let app = ctx("read");
        assert!(set_unread(&app, "s1", true));
        assert!(!set_unread(&app, "s1", true), "an unchanged record reports no change");
        let stamped = snapshot()["s1"].updated_at;
        assert!(set_unread(&app, "s1", false));
        assert!(!unread_of("s1"));
        assert!(snapshot()["s1"].updated_at >= stamped);
    }

    /// Deleting a session drops its record. A process exiting must not, or an agent that finished its
    /// work and left a result behind would lose the very marker pointing at it.
    #[test]
    fn deleting_a_session_drops_its_record() {
        let _lock = test_lock();
        let app = ctx("forget");
        set_unread(&app, "s1", true);
        forget("s1");
        assert!(snapshot().get("s1").is_none());
    }

    /// Feed `payload` through the same path a real signal takes and return the resulting record.
    fn feed(app: &AppCtx, sid: &str, payloads: &[serde_json::Value]) -> SessionState {
        let mut previous: Option<serde_json::Value> = None;
        for p in payloads {
            observe_status(app, sid, p, previous.as_ref());
            if p.get("kind").and_then(serde_json::Value::as_str) == Some("state") {
                previous = Some(p.clone());
            }
        }
        snapshot().get(sid).cloned().unwrap_or_default()
    }

    /// The agent and its state reach the record, which is what lets a client show a dot on a session it
    /// has never opened — the whole point of moving this to the backend.
    #[test]
    fn the_record_follows_the_agent_and_its_state() {
        let _lock = test_lock();
        let app = ctx("agent");
        let got = feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
            ],
        );
        assert_eq!(got.agent.as_deref(), Some("claude"));
        assert_eq!(got.agent_state.as_deref(), Some("working"));
        assert!(got.authoritative);
        assert!(got.ever_worked, "working latches the screen-detection threshold");
    }

    /// An agent that goes away takes everything derived from it along. A leftover state would keep
    /// colouring what is now an ordinary shell prompt.
    #[test]
    fn losing_the_agent_clears_what_it_implied() {
        let _lock = test_lock();
        let app = ctx("agent-gone");
        let got = feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
                json!({ "kind": "agent", "agent": serde_json::Value::Null }),
            ],
        );
        assert!(got.agent.is_none());
        assert!(got.agent_state.is_none());
        assert!(!got.authoritative);
    }

    /// Sustained output may stand in for state only until something authoritative speaks. A hook that
    /// reports the whole turn must not be second-guessed afterwards by a guess drawn from raw bytes.
    #[test]
    fn output_activity_yields_to_an_authoritative_source() {
        let _lock = test_lock();
        let app = ctx("busy");

        let guessed = feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "crush" }),
                json!({ "kind": "busy", "busy": true }),
            ],
        );
        assert_eq!(guessed.agent_state.as_deref(), Some("working"), "no better source yet");

        feed(
            &app,
            "s1",
            &[
                json!({ "kind": "state", "state": "asking", "authoritative": true }),
                json!({ "kind": "busy", "busy": false }),
            ],
        );
        // The end-of-turn hold delays the visible move off `working`; wait it out before reading.
        std::thread::sleep(WORKING_HOLD + Duration::from_millis(300));
        assert_eq!(
            snapshot()["s1"].agent_state.as_deref(),
            Some("asking"),
            "the hook still holds"
        );
    }

    /// Codex never derives state from output. Modern builds are hook-only, and inferring an exact state
    /// from legacy output would invent precision that is not there.
    #[test]
    fn codex_never_derives_state_from_output() {
        let _lock = test_lock();
        let app = ctx("codex-busy");
        let got = feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "codex", "state_source": "hooks" }),
                json!({ "kind": "busy", "busy": true }),
            ],
        );
        assert!(got.agent_state.is_none());
        assert_eq!(got.state_source.as_deref(), Some("hooks"));
    }

    /// The Codex handshake counts only for the hook-only mode that has something to prove.
    #[test]
    fn the_hook_handshake_counts_only_for_hook_driven_codex() {
        let _lock = test_lock();
        let app = ctx("handshake");

        let proven = feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "codex", "state_source": "hooks" }),
                json!({ "kind": "hook_ready" }),
            ],
        );
        assert!(proven.hook_ready);

        let irrelevant = feed(
            &app,
            "s2",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "hook_ready" }),
            ],
        );
        assert!(!irrelevant.hook_ready);
    }

    /// Whether a process stands behind a session is a fact about the session, so it lives in the record
    /// and reaches clients that never started it. Ending the process does not end the record: a session
    /// whose agent finished and left an unread result behind still has something to say.
    #[test]
    fn the_record_tracks_whether_a_process_is_running() {
        let _lock = test_lock();
        let app = ctx("alive");

        assert!(set_alive(&app, "s1", true));
        assert!(snapshot()["s1"].alive);
        assert!(!set_alive(&app, "s1", true), "an unchanged record reports no change");

        set_unread(&app, "s1", true);
        assert!(set_alive(&app, "s1", false));
        assert!(!snapshot()["s1"].alive);
        assert!(snapshot()["s1"].unread, "the marker outlives the process");
    }

    fn screen(state: &str, blocker: bool, working: bool) -> ScreenReport {
        ScreenReport {
            state: state.to_string(),
            visible_blocker: blocker,
            visible_working: working,
            skip: false,
        }
    }

    /// Only the client rendering the terminal at its real size may report what is on it. Anyone else is
    /// looking at a scaled copy, and the copy is what the arbitration must not be fed.
    #[test]
    fn only_the_size_owner_may_report_a_screen() {
        let _lock = test_lock();
        let app = ctx("owner");
        feed(&app, "s1", &[json!({ "kind": "agent", "agent": "crush" })]);

        assert!(report_screen(&app, "s1", "ws-2", Some("desktop"), screen("waiting", false, false)).is_err());
        assert!(report_screen(&app, "s1", "desktop", Some("desktop"), screen("working", false, true)).is_ok());
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("working"));
    }

    /// An authoritative source outranks the screen, and Codex is never read from its screen at all.
    #[test]
    fn a_screen_reading_never_overrides_official_events() {
        let _lock = test_lock();
        let app = ctx("screen-vs-hooks");

        feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "state", "state": "asking", "authoritative": true }),
            ],
        );
        report_screen(&app, "s1", "desktop", Some("desktop"), screen("waiting", false, false)).unwrap();
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("asking"));

        feed(&app, "s2", &[json!({ "kind": "agent", "agent": "codex", "state_source": "hooks" })]);
        report_screen(&app, "s2", "desktop", Some("desktop"), screen("working", false, true)).unwrap();
        assert!(snapshot()["s2"].agent_state.is_none(), "codex is never read from its screen");
    }

    /// Crush's only hook reports `working`. It must not lock the session, or the screen could never bring a
    /// finished turn back to `waiting` or show a permission prompt.
    #[test]
    fn crush_working_hook_leaves_the_screen_in_charge() {
        let _lock = test_lock();
        let app = ctx("crush-partial");
        feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "crush" }),
                json!({ "kind": "state", "state": "working", "authoritative": false }),
            ],
        );
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("working"));
        assert!(!snapshot()["s1"].authoritative);

        // Let the end-of-turn hold expire so the screen's result is what is displayed.
        std::thread::sleep(WORKING_HOLD + Duration::from_millis(300));
        report_screen(&app, "s1", "desktop", Some("desktop"), screen("waiting", true, false)).unwrap();
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("asking"));
        report_screen(&app, "s1", "desktop", Some("desktop"), screen("waiting", false, false)).unwrap();
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("waiting"));
    }

    /// A session that has never worked cannot be talked into `waiting` by a quiet screen: a freshly
    /// opened, empty prompt looks exactly like a finished turn.
    #[test]
    fn a_quiet_screen_needs_a_session_that_has_actually_worked() {
        let _lock = test_lock();
        let app = ctx("ever-worked");
        feed(&app, "s1", &[json!({ "kind": "agent", "agent": "crush" })]);

        report_screen(&app, "s1", "desktop", Some("desktop"), screen("waiting", false, false)).unwrap();
        assert!(snapshot()["s1"].agent_state.is_none(), "nothing has run yet");

        // A plainly visible confirmation prompt needs no such history: it is on screen right now.
        report_screen(&app, "s1", "desktop", Some("desktop"), screen("waiting", true, false)).unwrap();
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("asking"));
    }

    /// A transcript viewer is not the live screen and says nothing about state.
    #[test]
    fn a_non_live_screen_is_ignored() {
        let _lock = test_lock();
        let app = ctx("skip");
        feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "crush" }),
                json!({ "kind": "busy", "busy": true }),
            ],
        );
        let mut view = screen("waiting", false, false);
        view.skip = true;

        report_screen(&app, "s1", "desktop", Some("desktop"), view).unwrap();

        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("working"));
    }

    /// Ctrl+C ends a turn that emits no completion event of its own — except for Codex, whose Stop event
    /// owns that transition and whose absence must stay visible.
    #[test]
    fn an_interrupt_ends_a_turn_that_reports_nothing() {
        let _lock = test_lock();
        let app = ctx("interrupt");

        feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
            ],
        );
        // An interrupt the user just typed applies at once: another second of stale green would read as
        // the interrupt having failed.
        report_interrupt(&app, "s1");
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("waiting"));

        feed(
            &app,
            "s2",
            &[
                json!({ "kind": "agent", "agent": "codex", "state_source": "hooks" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
            ],
        );
        report_interrupt(&app, "s2");
        assert_eq!(snapshot()["s2"].agent_state.as_deref(), Some("working"));
    }

    /// A turn that finishes the instant it starts would flash green and go straight back. The finish
    /// waits out the window; everything else in the same edit still lands immediately.
    #[test]
    fn a_turn_that_ends_immediately_holds_its_working_state() {
        let _lock = test_lock();
        let app = ctx("hold");
        feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );

        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("working"), "held");
        assert!(snapshot()["s1"].unread, "the result is there even while the display waits");

        std::thread::sleep(WORKING_HOLD + Duration::from_millis(300));
        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("waiting"), "released");
    }

    /// A finish arriving after the window is applied at once; nothing is held that does not need to be.
    #[test]
    fn a_normal_turn_ends_without_waiting() {
        let _lock = test_lock();
        let app = ctx("no-hold");
        feed(
            &app,
            "s1",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
            ],
        );
        std::thread::sleep(WORKING_HOLD + Duration::from_millis(50));

        feed(&app, "s1", &[json!({ "kind": "state", "state": "waiting", "authoritative": true })]);

        assert_eq!(snapshot()["s1"].agent_state.as_deref(), Some("waiting"));
    }

    /// A conversation-view session reports real turn boundaries, so its finish lands at once, and so does
    /// a permission question that follows straight after an answered one.
    #[test]
    fn a_chat_session_is_never_held() {
        let _lock = test_lock();
        let app = ctx("chat-no-hold");
        feed(
            &app,
            "chat-a",
            &[
                json!({ "kind": "agent", "agent": "claude", "state_source": "chat" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert_eq!(snapshot()["chat-a"].agent_state.as_deref(), Some("waiting"));

        feed(
            &app,
            "chat-b",
            &[
                json!({ "kind": "agent", "agent": "codex", "state_source": "chat" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "asking", "authoritative": true }),
            ],
        );
        let record = snapshot()["chat-b"].clone();
        assert_eq!(record.agent_state.as_deref(), Some("asking"));
        assert!(record.authoritative);

        // The same session back in a terminal declares its own source, and the hold applies again.
        feed(
            &app,
            "chat-a",
            &[
                json!({ "kind": "agent", "agent": "claude" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert_eq!(snapshot()["chat-a"].agent_state.as_deref(), Some("working"), "held");
    }

    /// Changes accumulate into one broadcast instead of one frame per signal, and the payload carries
    /// only what changed.
    #[test]
    fn changes_coalesce_into_one_broadcast() {
        let _lock = test_lock();
        let app = ctx("coalesce");
        let seen = std::sync::Arc::new(std::sync::Mutex::new(Vec::<String>::new()));
        let sink = seen.clone();
        app.listen(STATE_EVENT, move |payload| {
            sink.lock().unwrap().push(payload.to_string());
        });

        set_unread(&app, "s1", true);
        set_unread(&app, "s2", true);
        set_unread(&app, "s3", true);
        std::thread::sleep(COALESCE * 3);

        let frames = seen.lock().unwrap().clone();
        assert_eq!(frames.len(), 1, "three changes, one frame: {frames:?}");
        let batch: HashMap<String, SessionState> = serde_json::from_str(&frames[0]).unwrap();
        assert_eq!(batch.len(), 3);
        assert!(batch.values().all(|s| s.unread));
    }

    #[test]
    fn workflow_wait_suppresses_waiting_unread_but_keeps_asking_and_manual() {
        let _lock = test_lock();
        let app = ctx("workflow-wait");

        let mut waits = HashMap::new();
        waits.insert("exec".to_string(), "parent");
        assert!(sync_workflow_waits(&app, waits));
        assert_eq!(snapshot()["exec"].workflow_wait.as_deref(), Some("parent"));

        // Normal turn completions hand off to the parent session instead of raising Pending.
        feed(
            &app,
            "exec",
            &[
                json!({ "kind": "agent", "agent": "claude", "state_source": "chat" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        let record = snapshot()["exec"].clone();
        assert_eq!(record.agent_state.as_deref(), Some("waiting"));
        assert!(!record.unread, "executor waiting on parent must not become unread");

        // Background turn completion is likewise quiet while awaiting the workflow.
        feed(
            &app,
            "exec",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "background", "authoritative": true }),
            ],
        );
        assert!(!snapshot()["exec"].unread);

        // Permission prompts still need the user, so `asking` raises unread as usual.
        feed(
            &app,
            "exec",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "asking", "authoritative": true }),
            ],
        );
        assert!(snapshot()["exec"].unread, "interactive asking must still alert the user");

        // Resuming clears unread, and the subsequent waiting turn stays quiet again.
        feed(
            &app,
            "exec",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert!(!snapshot()["exec"].unread);

        // Manual Pending marks are never suppressed or stripped by workflow wait.
        assert!(mark_pending(&app, "exec"));
        assert!(snapshot()["exec"].unread);
        assert!(snapshot()["exec"].unread_manual);

        // Entering workflow wait clears a stale non-manual unread marker on a planner.
        set_unread(&app, "plan", true);
        let mut both = HashMap::new();
        both.insert("exec".to_string(), "parent");
        both.insert("plan".to_string(), "children");
        sync_workflow_waits(&app, both);
        assert!(!snapshot()["plan"].unread, "entering workflow wait clears stale automatic unread");
        assert!(snapshot()["exec"].unread, "manual pending survives workflow sync");

        // Clearing workflow wait restores ordinary unread behavior on the next reply.
        sync_workflow_waits(&app, HashMap::new());
        assert_eq!(snapshot()["exec"].workflow_wait, None);
        set_unread(&app, "exec", false);
        feed(
            &app,
            "exec",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert!(snapshot()["exec"].unread, "ended workflow session notifies like a normal session");
    }

    #[test]
    fn draining_parent_wait_suppresses_inflight_turn_while_parent_planner_shows_pending() {
        let _lock = test_lock();
        let app = ctx("workflow-drain");

        let mut waits = HashMap::new();
        waits.insert("agy-exec".to_string(), "parent");
        sync_workflow_waits(&app, waits);

        // Both the Antigravity executor and the parent planner are mid-turn when the planner
        // finishes the workflow (`workflow_wait` clears before the executor's turn settles).
        feed(
            &app,
            "agy-exec",
            &[
                json!({ "kind": "agent", "agent": "antigravity", "state_source": "chat" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
            ],
        );
        feed(
            &app,
            "agy-plan",
            &[
                json!({ "kind": "agent", "agent": "antigravity", "state_source": "chat" }),
                json!({ "kind": "state", "state": "working", "authoritative": true }),
            ],
        );

        sync_workflow_waits(&app, HashMap::new());
        assert_eq!(snapshot()["agy-exec"].workflow_wait, None);

        // Parent planner finishes its summary turn and MUST raise Pending.
        feed(
            &app,
            "agy-plan",
            &[json!({ "kind": "state", "state": "waiting", "authoritative": true })],
        );
        assert!(snapshot()["agy-plan"].unread, "parent orchestration summary must raise Pending");

        // Executor finishes its tail report turn seconds later (even via `background` -> `waiting`)
        // and must stay quiet rather than raising a human-facing Pending marker.
        feed(
            &app,
            "agy-exec",
            &[
                json!({ "kind": "state", "state": "background", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert!(!snapshot()["agy-exec"].unread, "draining worker turn must not raise Pending");

        // A subsequent user-initiated turn on the former executor notifies normally.
        feed(
            &app,
            "agy-exec",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert!(snapshot()["agy-exec"].unread);
        set_unread(&app, "agy-exec", false);

        // Interactive `asking` during a draining turn still alerts the user.
        let mut waits = HashMap::new();
        waits.insert("agy-exec".to_string(), "parent");
        sync_workflow_waits(&app, waits);
        feed(
            &app,
            "agy-exec",
            &[json!({ "kind": "state", "state": "working", "authoritative": true })],
        );
        sync_workflow_waits(&app, HashMap::new());
        feed(
            &app,
            "agy-exec",
            &[json!({ "kind": "state", "state": "asking", "authoritative": true })],
        );
        assert!(snapshot()["agy-exec"].unread, "asking must still alert during drain");

        // A parent planner waiting on active children still raises Pending when replying to a
        // direct user message (`chat_send`), then returns to quiet `children` wait afterward.
        set_unread(&app, "agy-plan", false);
        let mut planner_wait = HashMap::new();
        planner_wait.insert("agy-plan".to_string(), "children");
        sync_workflow_waits(&app, planner_wait);
        note_user_prompt("agy-plan", "queue");
        feed(
            &app,
            "agy-plan",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert!(snapshot()["agy-plan"].unread, "direct user turn on parent planner must raise Pending");

        set_unread(&app, "agy-plan", false);
        feed(
            &app,
            "agy-plan",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert!(!snapshot()["agy-plan"].unread, "subsequent automated child handoff stays quiet");

        // Direct user input on a child executor (`workflow_wait = "parent"`) raises Pending when
        // replying to the user, stays quiet if the turn hands back to the parent via `vtell --report`,
        // and preserves Pending when a user prompt was queued behind an automated report turn.
        let mut child_wait = HashMap::new();
        child_wait.insert("agy-exec".to_string(), "parent");
        sync_workflow_waits(&app, child_wait);
        set_unread(&app, "agy-exec", false);

        note_user_prompt("agy-exec", "queue");
        finalize_user_prompt("agy-exec", Some("sent"));
        feed(
            &app,
            "agy-exec",
            &[
                json!({ "kind": "state", "state": "working", "authoritative": true }),
                json!({ "kind": "state", "state": "waiting", "authoritative": true }),
            ],
        );
        assert!(snapshot()["agy-exec"].unread, "direct user prompt on child executor must raise Pending");
        assert_eq!(
            snapshot()["agy-exec"].workflow_wait.as_deref(),
            Some("parent"),
            "child executor returns to awaiting_parent once Pending is cleared"
        );
        set_unread(&app, "agy-exec", false);

        // User unblocks child executor and it hands off via `vtell --report` in that same turn -> quiet.
        note_user_prompt("agy-exec", "queue");
        finalize_user_prompt("agy-exec", Some("sent"));
        feed(
            &app,
            "agy-exec",
            &[json!({ "kind": "state", "state": "working", "authoritative": true })],
        );
        note_worker_handoff("agy-exec");
        feed(
            &app,
            "agy-exec",
            &[json!({ "kind": "state", "state": "waiting", "authoritative": true })],
        );
        assert!(!snapshot()["agy-exec"].unread, "worker turn handed off via report stays quiet");

        // User queues a question while an automated turn is working; Turn 1 reports, Turn 2 answers user -> Pending.
        feed(
            &app,
            "agy-exec",
            &[json!({ "kind": "state", "state": "working", "authoritative": true })],
        );
        note_user_prompt("agy-exec", "queue");
        finalize_user_prompt("agy-exec", Some("queued"));
        note_worker_handoff("agy-exec");
        feed(
            &app,
            "agy-exec",
            &[json!({ "kind": "state", "state": "waiting", "authoritative": true })],
        );
        assert!(snapshot()["agy-exec"].unread, "queued user prompt after automated report must raise Pending");
    }

    #[test]
    fn muted_session_never_raises_unread_or_pending_and_clears_existing_marker() {
        let _lock = test_lock();
        let app = ctx("muted-session");
        let sid = "muted-s1";

        // Raise an unread marker first, then mute: it must clear immediately.
        observe_status(&app, sid, &state("waiting", false), Some(&state("working", false)));
        assert!(unread_of(sid));
        assert!(set_muted(&app, sid, true));
        assert!(is_muted(sid));
        assert!(snapshot()[sid].muted);
        assert!(!unread_of(sid), "muting must clear existing unread immediately");

        // Turn completions (waiting, asking, background) and OSC notify stay silent.
        observe_status(&app, sid, &state("working", false), Some(&state("waiting", false)));
        observe_status(&app, sid, &state("waiting", false), Some(&state("working", false)));
        assert!(!unread_of(sid));
        observe_status(&app, sid, &state("asking", false), Some(&state("waiting", false)));
        assert!(!unread_of(sid));
        observe_status(&app, sid, &state("background", false), Some(&state("working", false)));
        assert!(!unread_of(sid));
        observe_status(&app, sid, &json!({ "kind": "notify", "body": "done" }), None);
        assert!(!unread_of(sid));

        // Direct set_unread, manual mark_pending, and delegated permissions cannot raise unread.
        set_unread(&app, sid, true);
        assert!(!unread_of(sid));
        mark_pending(&app, sid);
        assert!(!unread_of(sid));
        let mut delegated = HashMap::new();
        delegated.insert(sid.to_string(), (1usize, Some("antigravity".to_string())));
        sync_delegated_permissions(&app, delegated);
        assert!(!unread_of(sid));

        // Unmuting restores normal behavior for subsequent turns without retroactively raising unread.
        assert!(set_muted(&app, sid, false));
        assert!(!is_muted(sid));
        assert!(!snapshot()[sid].muted);
        assert!(!unread_of(sid));
        observe_status(&app, sid, &state("working", false), Some(&state("waiting", false)));
        observe_status(&app, sid, &state("waiting", false), Some(&state("working", false)));
        assert!(unread_of(sid));
    }

    #[test]
    fn sync_muted_from_db_seeds_persisted_muted_sessions() {
        let _lock = test_lock();
        let app = ctx("muted-db-sync");
        let sid = {
            let conn = app.db().conn.lock().unwrap();
            let dir = std::env::temp_dir().join(format!("vlx-muted-proj-{}", uuid::Uuid::new_v4()));
            std::fs::create_dir_all(&dir).unwrap();
            let proj = crate::db::repo::import_project(&conn, dir.to_str().unwrap()).unwrap();
            let s = crate::db::repo::create_session(
                &conn, &proj.id, None, "Quiet", vlx_core::models::SessionKind::Antigravity,
                None, None, None, None, None,
            ).unwrap();
            assert!(crate::db::repo::set_session_muted(&conn, &s.id, true).unwrap());
            let _ = std::fs::remove_dir_all(&dir);
            s.id
        };
        sync_muted_from_db(&app);
        assert!(is_muted(&sid));
        assert!(snapshot()[&sid].muted);
        observe_status(&app, &sid, &state("waiting", false), Some(&state("working", false)));
        assert!(!unread_of(&sid));
    }
}
