//! Read receipts and thread titles shared with other Codex clients. Revisions are opaque: a
//! conflict requires a new user observation, never a read-and-retry that could acknowledge an
//! unseen result. Codex only notifies the app-server that performed a rename, so attach refreshes
//! read both `readState` and `thread.name` in a single `thread/read` metadata call.

use super::*;
use crate::models::Session;
use crate::session_state::{self, CodexReadReceipt};

#[derive(Default)]
pub(super) struct ReadState {
    receipt: Option<CodexReadReceipt>,
    pending: Option<(String, CodexReadReceipt)>,
    loading: Option<(String, String, u64, Option<Session>)>,
    last_refresh: Option<(String, Instant)>,
    renaming: Option<(String, Session, String)>,
    generation: u64,
    unavailable: bool,
}

fn session_snapshot(app: &AppCtx, session: &str) -> Option<Session> {
    let conn = app.db().conn.lock().unwrap();
    crate::db::repo::get_session(&conn, session).ok().flatten()
}

fn native_thread(conn: &rusqlite::Connection, session: &Session) -> Option<String> {
    if session.kind != SessionKind::Codex
        || crate::db::repo::get_fork_pending(conn, &session.id).unwrap_or(true)
    {
        return None;
    }
    session.agent_session_id.clone().filter(|id| !id.is_empty())
}

pub(super) fn clear_pending(manager: &ChatManager) {
    manager.codex_metadata.lock().unwrap().pending_names.clear();
}

pub(super) fn load(app: &AppCtx, proc: &ChatProcess, session: &str, thread: &str) {
    if !proc.alive.load(Ordering::Relaxed) || !supported(proc.version.as_deref()) {
        return;
    }
    let before = session_snapshot(app, session);
    let id = proc.request_id("read_state_read");
    {
        let mut state = proc.codex_read_state.lock().unwrap();
        state.loading = Some((id.clone(), thread.into(), state.generation, before));
        state.last_refresh = Some((thread.into(), Instant::now()));
    }
    if proc
        .write(&codex_protocol::thread_read_metadata(&id, thread))
        .is_err()
    {
        proc.pending.lock().unwrap().remove(&id);
        let mut state = proc.codex_read_state.lock().unwrap();
        state.loading = None;
        state.last_refresh = None;
    }
}

pub(super) fn refresh_live(app: &AppCtx, proc: &ChatProcess, session: &str, thread: &str) {
    if !proc.alive.load(Ordering::Relaxed) || !supported(proc.version.as_deref()) {
        return;
    }
    {
        let state = proc.codex_read_state.lock().unwrap();
        if state.loading.is_some()
            || state
                .last_refresh
                .as_ref()
                .is_some_and(|(prev, at)| prev == thread && at.elapsed() < REFRESH_COOLDOWN)
        {
            return;
        }
    }
    load(app, proc, session, thread);
}

fn rename_live(proc: &Arc<ChatProcess>, before: &Session, thread: &str, name: &str) -> bool {
    if proc.kind != SessionKind::Codex
        || !proc.alive.load(Ordering::Relaxed)
        || !proc.ready.load(Ordering::Relaxed)
        || !supported(proc.version.as_deref())
        || proc.agent_session_id.lock().unwrap().as_deref() != Some(thread)
    {
        return false;
    }
    let id = proc.request_id("thread_name_set");
    {
        let mut state = proc.codex_read_state.lock().unwrap();
        state.last_refresh = None;
        state.renaming = Some((id.clone(), before.clone(), name.to_owned()));
    }
    if proc
        .write(&codex_protocol::thread_set_name(&id, thread, name))
        .is_err()
    {
        proc.pending.lock().unwrap().remove(&id);
        let mut state = proc.codex_read_state.lock().unwrap();
        if state.renaming.as_ref().is_some_and(|(req, _, _)| req == &id) {
            state.renaming = None;
        }
        return false;
    }
    true
}

// The first stable CLI with thread/read metadata, thread/readState/update, and thread/name/set.
fn supported(version: Option<&str>) -> bool {
    version
        .and_then(|v| semver::Version::parse(v).ok())
        .is_some_and(|v| v >= semver::Version::new(0, 163, 0))
}

fn read_params(receipt: &CodexReadReceipt) -> Value {
    json!({"threadId":receipt.thread_id, "expectedRevision":receipt.revision, "operation":{"type":"read"}})
}

#[derive(Debug, Clone, PartialEq, Eq)]
enum Action {
    Refresh,
    MarkRead(CodexReadReceipt),
    SetName(String),
}

#[derive(Clone, PartialEq, Eq)]
struct Job {
    session: String,
    thread: String,
    bin: String,
    action: Action,
}

const MAX_WORKERS: usize = 2;
const REFRESH_COOLDOWN: Duration = Duration::from_secs(5);

#[derive(Default)]
pub(super) struct MetadataQueue {
    waiting: std::collections::VecDeque<Job>,
    running: Vec<Job>,
    refreshed: HashMap<String, (String, Instant)>,
    // A rename can precede the first persisted turn or a pending fork.
    pending_names: HashMap<String, String>,
    #[cfg(test)]
    paused: bool,
}

impl MetadataQueue {
    fn enqueue(&mut self, job: Job) {
        match &job.action {
            Action::SetName(_) => {
                self.refreshed.remove(&job.session);
                self.waiting.retain(|other| {
                    !(other.session == job.session && matches!(other.action, Action::SetName(_)))
                });
                if !self.running.iter().any(|other| other == &job) {
                    self.waiting.push_front(job);
                }
            }
            Action::MarkRead(_) => {
                if self
                    .running
                    .iter()
                    .chain(&self.waiting)
                    .any(|other| other == &job)
                {
                    return;
                }
                // A displayed revision should not wait behind a whole window of restored tabs.
                self.waiting.push_front(job);
            }
            Action::Refresh => {
                if self
                    .running
                    .iter()
                    .chain(&self.waiting)
                    .any(|other| other == &job)
                {
                    return;
                }
                self.refreshed
                    .retain(|_, (_, at)| at.elapsed() < REFRESH_COOLDOWN);
                if self
                    .refreshed
                    .get(&job.session)
                    .is_none_or(|(thread, _)| thread != &job.thread)
                {
                    self.waiting.push_back(job);
                }
            }
        }
    }

    fn next(&mut self) -> Option<Job> {
        #[cfg(test)]
        if self.paused {
            return None;
        }
        if self.running.len() >= MAX_WORKERS {
            return None;
        }
        let index = self.waiting.iter().position(|job| {
            !self
                .running
                .iter()
                .any(|other| other.session == job.session)
        })?;
        let job = self.waiting.remove(index)?;
        self.running.push(job.clone());
        Some(job)
    }

    fn finish(&mut self, job: Job) {
        self.running.retain(|active| active != &job);
        if matches!(job.action, Action::Refresh) {
            self.refreshed
                .insert(job.session, (job.thread, Instant::now()));
        }
    }
}

pub(super) fn schedule(
    app: &AppCtx,
    session: &str,
    thread: &str,
    bin: &str,
    mark: Option<&CodexReadReceipt>,
) {
    if mark.is_some() && session_state::codex_read_receipt(session).as_ref() != mark {
        return;
    }
    let action = match mark {
        Some(receipt) => Action::MarkRead(receipt.clone()),
        None => Action::Refresh,
    };
    enqueue_job(
        app,
        Job {
            session: session.into(),
            thread: thread.into(),
            bin: bin.into(),
            action,
        },
    );
}

fn enqueue_job(app: &AppCtx, job: Job) {
    if crate::agent::version::cached_installed(&job.bin).is_some_and(|v| !supported(Some(&v))) {
        return;
    }
    let mut queue = app.chat().codex_metadata.lock().unwrap();
    queue.enqueue(job);
    let Some(mut active) = queue.next() else { return };
    drop(queue);
    let app = app.clone();
    std::thread::spawn(move || loop {
        if !app.chat().closing.load(Ordering::Relaxed) {
            active.run(&app);
        }
        let mut queue = app.chat().codex_metadata.lock().unwrap();
        queue.finish(active);
        let Some(next) = queue.next() else { break };
        active = next;
    });
}

pub(super) fn rename_thread(app: &AppCtx, session_id: &str, name: &str) {
    let (session, target) = {
        let conn = app.db().conn.lock().unwrap();
        let Ok(Some(session)) = crate::db::repo::get_session(&conn, session_id) else {
            return;
        };
        if session.kind != SessionKind::Codex || session.name != name {
            return;
        }
        let target = native_thread(&conn, &session);
        (session, target)
    };
    let Some(thread) = target else {
        app.chat()
            .codex_metadata
            .lock()
            .unwrap()
            .pending_names
            .insert(session_id.into(), name.into());
        return;
    };
    app.chat()
        .codex_metadata
        .lock()
        .unwrap()
        .pending_names
        .remove(session_id);
    dispatch_rename(app, session, thread, name.to_owned());
}

pub(super) fn thread_ready(app: &AppCtx, session_id: &str, thread: &str) {
    let pending = app
        .chat()
        .codex_metadata
        .lock()
        .unwrap()
        .pending_names
        .get(session_id)
        .cloned();
    let Some(pending_name) = pending else {
        return;
    };
    let current = {
        let conn = app.db().conn.lock().unwrap();
        let Ok(Some(session)) = crate::db::repo::get_session(&conn, session_id) else {
            app.chat()
                .codex_metadata
                .lock()
                .unwrap()
                .pending_names
                .remove(session_id);
            return;
        };
        // Keep the pending entry intact until the session owns its non-fork native thread id.
        if native_thread(&conn, &session).as_deref() != Some(thread) {
            return;
        }
        session
    };
    {
        let mut queue = app.chat().codex_metadata.lock().unwrap();
        if queue.pending_names.get(session_id) == Some(&pending_name) {
            queue.pending_names.remove(session_id);
        } else {
            return;
        }
    }
    if current.name != pending_name {
        return;
    }
    dispatch_rename(app, current, thread.to_owned(), pending_name);
}

fn dispatch_rename(app: &AppCtx, session: Session, thread: String, name: String) {
    let live = app.chat().sessions.lock().unwrap().get(&session.id).cloned();
    if let Some(proc) = live {
        if rename_live(&proc, &session, &thread, &name) {
            return;
        }
    }
    let bin = crate::agent::executable::for_session(app, &session);
    enqueue_job(
        app,
        Job {
            session: session.id,
            thread,
            bin,
            action: Action::SetName(name),
        },
    );
}

impl Job {
    // A queued read/mark request can outlive a closed pane, a resumed process, or a changed native thread.
    fn current_offline(&self, app: &AppCtx) -> bool {
        let proc = app
            .chat()
            .sessions
            .lock()
            .unwrap()
            .get(&self.session)
            .cloned();
        if let Some(proc) = proc {
            return proc.kind == SessionKind::Codex
                && !proc.alive.load(Ordering::Relaxed)
                && proc.agent_session_id.lock().unwrap().as_deref() == Some(self.thread.as_str());
        }
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::get_session(&conn, &self.session)
            .ok()
            .flatten()
            .is_some_and(|session| native_thread(&conn, &session).as_deref() == Some(self.thread.as_str()))
    }

    // A queued rename stays valid even if a chat process starts concurrently, as long as the
    // database row still owns this native thread and carries the requested title.
    fn current_for_rename(&self, app: &AppCtx, expected_name: &str) -> Option<Session> {
        let conn = app.db().conn.lock().unwrap();
        let session = crate::db::repo::get_session(&conn, &self.session).ok().flatten()?;
        if native_thread(&conn, &session).as_deref() != Some(self.thread.as_str())
            || session.name != expected_name
        {
            return None;
        }
        Some(session)
    }

    fn run(&self, app: &AppCtx) {
        // Serialize cold probes. installed() caches by executable path and file stamp.
        static PROBE: Mutex<()> = Mutex::new(());
        let version = {
            let _guard = PROBE.lock().unwrap();
            crate::agent::version::installed(&self.bin)
        };
        if !supported(version.as_deref()) {
            return;
        }
        match &self.action {
            Action::SetName(name) => {
                let Some(before) = self.current_for_rename(app, name) else {
                    return;
                };
                match crate::agent::transcript::codex_request(
                    Some(&self.bin),
                    "thread/name/set",
                    json!({"threadId": self.thread, "name": name}),
                ) {
                    Ok(_) => observe_title(app, &before, name, false),
                    Err(error) => {
                        crate::diagnostics::record(
                            "WARN",
                            "codex_name",
                            json!({
                                "sessionId": self.session,
                                "status": "failed",
                                "errorCode": crate::diagnostics::error_code(&error),
                            }),
                        );
                    }
                }
            }
            Action::MarkRead(receipt) => {
                if !self.current_offline(app) {
                    return;
                }
                let expected = session_state::codex_read_receipt(&self.session);
                if expected.as_ref() != Some(receipt) {
                    return;
                }
                let Ok(result) = crate::agent::transcript::codex_request(
                    Some(&self.bin),
                    "thread/readState/update",
                    read_params(receipt),
                ) else {
                    return;
                };
                if !self.current_offline(app) {
                    return;
                }
                let Some(next) = parse_receipt(&self.thread, &result["readState"]) else {
                    return;
                };
                if next.is_none() {
                    session_state::replace_codex_read_receipt(
                        app,
                        &self.session,
                        expected.as_ref(),
                        next,
                    );
                }
            }
            Action::Refresh => {
                if !self.current_offline(app) {
                    return;
                }
                let before = session_snapshot(app, &self.session);
                let expected = session_state::codex_read_receipt(&self.session);
                let Ok(result) = crate::agent::transcript::codex_request(
                    Some(&self.bin),
                    "thread/read",
                    json!({"threadId": self.thread, "includeTurns": false}),
                ) else {
                    return;
                };
                if !self.current_offline(app)
                    || result["thread"]["id"].as_str() != Some(&self.thread)
                {
                    return;
                }
                if let (Some(before), Some(title)) =
                    (before.as_ref(), result["thread"]["name"].as_str())
                {
                    observe_title(app, before, title, true);
                }
                if let Some(receipt) = parse_receipt(&self.thread, &result["readState"]) {
                    session_state::replace_codex_read_receipt(
                        app,
                        &self.session,
                        expected.as_ref(),
                        receipt,
                    );
                }
            }
        }
    }
}

// Compare both the native identity and the local snapshot captured before the RPC. A
// pre-existing custom label only starts following Codex once the names agree, while automatic
// placeholders and first-prompt condensed titles follow external Codex renames right away.
fn observe_title(app: &AppCtx, before: &Session, raw_title: &str, from_remote: bool) {
    let trimmed = raw_title.trim();
    if trimmed.is_empty() || trimmed.chars().any(char::is_control) {
        return;
    }
    let changed = {
        let conn = app.db().conn.lock().unwrap();
        let Ok(Some(now)) = crate::db::repo::get_session(&conn, &before.id) else {
            return;
        };
        if now.name != before.name
            || native_thread(&conn, &now).is_none()
            || now.agent_session_id != before.agent_session_id
        {
            return;
        }
        let adopted = crate::agent::server::adopted_titles(&conn);
        if now.name == trimmed {
            if adopted.get(&now.id) != Some(&now.name) {
                crate::agent::server::remember_adopted_title(&conn, &now.id, Some(&now.name));
            }
            false
        } else {
            if !from_remote {
                return;
            }
            let clean: String = trimmed
                .chars()
                .take(crate::agent::server::AGENT_TITLE_CHARS)
                .collect();
            if !crate::agent::session_title::is_valid_title(&clean) {
                return;
            }
            if now.name == clean {
                if adopted.get(&now.id) != Some(&now.name) {
                    crate::agent::server::remember_adopted_title(&conn, &now.id, Some(&now.name));
                }
                false
            } else {
                if !crate::agent::server::is_auto_name(&now.name)
                    && adopted.get(&now.id) != Some(&now.name)
                {
                    return;
                }
                if crate::db::repo::rename_node(
                    &conn,
                    crate::models::NodeKind::Session,
                    &now.id,
                    &clean,
                )
                .is_err()
                {
                    return;
                }
                crate::agent::server::remember_adopted_title(&conn, &now.id, Some(&clean));
                true
            }
        }
    };
    if changed {
        app.emit(crate::host::TREE_CHANGED, ());
    }
}

pub(super) fn loaded(
    app: &AppCtx,
    session: &str,
    proc: &ChatProcess,
    id: &str,
    result: &Value,
    error: Option<&str>,
) {
    let before = {
        let mut state = proc.codex_read_state.lock().unwrap();
        if !state
            .loading
            .as_ref()
            .is_some_and(|(pending, _, _, _)| pending == id)
        {
            return;
        }
        let (_, thread, generation, before) = state.loading.take().unwrap();
        if error.is_some()
            || generation != state.generation
            || result["thread"]["id"].as_str() != Some(&thread)
        {
            return;
        }
        apply(app, session, &mut state, &thread, &result["readState"]);
        before
    };
    if let (Some(before), Some(title)) = (before.as_ref(), result["thread"]["name"].as_str()) {
        observe_title(app, before, title, true);
    }
}

pub(super) fn name_set_response(
    app: &AppCtx,
    session: &str,
    proc: &Arc<ChatProcess>,
    id: &str,
    error: Option<&str>,
) {
    if !app.chat().owns_process(session, proc) {
        return;
    }
    let taken = {
        let mut state = proc.codex_read_state.lock().unwrap();
        if !state
            .renaming
            .as_ref()
            .is_some_and(|(pending, _, _)| pending == id)
        {
            return;
        }
        state.renaming.take()
    };
    let Some((_, before, sent_name)) = taken else {
        return;
    };
    if let Some(error) = error {
        crate::diagnostics::record(
            "WARN",
            "codex_name",
            json!({
                "sessionId": session,
                "status": "failed",
                "errorCode": crate::diagnostics::error_code(error),
            }),
        );
        return;
    }
    observe_title(app, &before, &sent_name, false);
}

// A missing readState says nothing about other threads on the same CLI.
fn parse_receipt(thread: &str, value: &Value) -> Option<Option<CodexReadReceipt>> {
    let revision = value["revision"].as_str().filter(|v| !v.is_empty())?;
    Some((!value["firstUnread"].is_null()).then(|| CodexReadReceipt {
        thread_id: thread.into(),
        revision: revision.into(),
    }))
}

fn apply(app: &AppCtx, session: &str, state: &mut ReadState, thread: &str, value: &Value) {
    let Some(receipt) = parse_receipt(thread, value) else {
        return;
    };
    state.generation += 1;
    state.receipt = receipt.clone();
    session_state::set_codex_read_receipt(app, session, receipt);
}

pub(super) fn observe(
    app: &AppCtx,
    session: &str,
    proc: &ChatProcess,
    thread: &str,
    value: &Value,
) {
    if !supported(proc.version.as_deref())
        || proc.agent_session_id.lock().unwrap().as_deref() != Some(thread)
    {
        return;
    }
    let mut state = proc.codex_read_state.lock().unwrap();
    apply(app, session, &mut state, thread, value);
}

pub(super) fn mark_read(
    app: &AppCtx,
    session: &str,
    proc: &Arc<ChatProcess>,
    receipt: &CodexReadReceipt,
) {
    if !supported(proc.version.as_deref())
        || proc.kind != SessionKind::Codex
        || proc.agent_session_id.lock().unwrap().as_deref() != Some(&receipt.thread_id)
    {
        return;
    }
    let mut state = proc.codex_read_state.lock().unwrap();
    if state.unavailable
        || state
            .pending
            .as_ref()
            .is_some_and(|(_, sent)| sent == receipt)
        || state.receipt.as_ref() != Some(receipt)
    {
        return;
    }
    let id = proc.request_id("read_state_update");
    state.pending = Some((id.clone(), receipt.clone()));
    drop(state);
    if let Err(error) = proc.write(&codex_protocol::request(
        &id,
        "thread/readState/update",
        read_params(receipt),
    )) {
        proc.pending.lock().unwrap().remove(&id);
        response(app, session, proc, &id, &Value::Null, Some(&error));
    }
}

pub(super) fn response(
    app: &AppCtx,
    session: &str,
    proc: &Arc<ChatProcess>,
    id: &str,
    result: &Value,
    error: Option<&str>,
) {
    if !app.chat().owns_process(session, proc) {
        return;
    }
    let mut state = proc.codex_read_state.lock().unwrap();
    if !state
        .pending
        .as_ref()
        .is_some_and(|(pending, _)| pending == id)
    {
        return;
    }
    let (_, sent) = state.pending.take().unwrap();
    if let Some(error) = error {
        // Optional protocol support must never surface as a failed chat turn or an auth prompt.
        let lower = error.to_ascii_lowercase();
        state.unavailable = lower.contains("method not found") || lower.contains("unknown method");
        crate::diagnostic_warn!(
            "chat: Codex read receipt was not synchronized for {session}: {error}"
        );
        return;
    }
    // A newer notification may already have arrived before this response. Never replace its revision.
    if state.receipt.as_ref() == Some(&sent)
        && result["readState"]["revision"].is_string()
        && result["readState"]["firstUnread"].is_null()
    {
        state.receipt = None;
        session_state::set_codex_read_receipt(app, session, None);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Peer {
        app: AppCtx,
        proc: Arc<ChatProcess>,
        output: BufReader<std::process::ChildStdout>,
        session: String,
    }

    impl Peer {
        fn new() -> Self {
            let session = format!("read-state-{}", uuid::Uuid::new_v4());
            let app = super::super::tests::ctx(&session);
            let (mut proc, output) = super::super::tests::cat_process();
            Arc::get_mut(&mut proc).unwrap().kind = SessionKind::Codex;
            Arc::get_mut(&mut proc).unwrap().version = Some("0.163.0".into());
            *proc.agent_session_id.lock().unwrap() = Some("root".into());
            app.chat()
                .sessions
                .lock()
                .unwrap()
                .insert(session.clone(), proc.clone());
            Self {
                app,
                proc,
                output: BufReader::new(output),
                session,
            }
        }

        fn unread(&self, revision: &str) -> CodexReadReceipt {
            handle_codex_notification(
                &self.app,
                &self.session,
                &self.proc,
                "thread/readState/changed",
                json!({
                    "threadId": "root", "readState": {"revision": revision, "firstUnread": {"type": "turn", "turnId": "turn-1"}}
                }),
            );
            session_state::snapshot()[&self.session]
                .codex_read_receipt
                .clone()
                .unwrap()
        }

        fn read(&self, receipt: &CodexReadReceipt) {
            crate::web::dispatch::dispatch(
                &self.app,
                "session_mark_read",
                &json!({
                    "sessionId": self.session, "codexReadReceipt": receipt,
                }),
                "test",
                crate::web::dispatch::CallOrigin::Local,
            )
            .unwrap();
        }

        fn request(&mut self) -> Value {
            let mut line = String::new();
            self.output.read_line(&mut line).unwrap();
            serde_json::from_str(&line).unwrap()
        }

        fn answer(&self, request: &Value, result: Value, error: Option<&str>) {
            handle_codex_response(
                &self.app,
                &self.session,
                &self.proc,
                request["id"].as_str().unwrap(),
                result,
                error.map(str::to_owned),
            );
        }
    }

    impl Drop for Peer {
        fn drop(&mut self) {
            self.proc.stdin.lock().unwrap().take();
            self.proc.child.lock().unwrap().wait().unwrap();
            session_state::forget(&self.session);
        }
    }

    #[test]
    fn only_stable_read_state_support_or_later_is_enabled() {
        assert!(!supported(None));
        assert!(!supported(Some("0.162.1")));
        assert!(!supported(Some("0.163.0-alpha.1")));
        assert!(supported(Some("0.163.0")));
        assert!(supported(Some("0.178.0")));
    }

    #[test]
    fn new_threads_skip_the_metadata_request_but_resumes_load_it() {
        let peer = Peer::new();
        for kind in ["thread_start", "thread_resume"] {
            let id = peer.proc.request_id(kind);
            handle_codex_response(
                &peer.app,
                &peer.session,
                &peer.proc,
                &id,
                json!({"thread":{"id":"root"}}),
                None,
            );
            assert_eq!(
                peer.proc.codex_read_state.lock().unwrap().loading.is_some(),
                kind == "thread_resume"
            );
        }
    }

    fn refresh(session: &str) -> Job {
        Job {
            session: session.into(),
            thread: "root".into(),
            bin: "codex".into(),
            action: Action::Refresh,
        }
    }

    #[test]
    fn restored_tabs_share_two_slots_and_coalesce_queued_and_running_work() {
        let mut queue = MetadataQueue::default();
        for session in ["a", "b", "c", "c"] {
            queue.enqueue(refresh(session));
        }
        let a = queue.next().unwrap();
        let b = queue.next().unwrap();
        queue.enqueue(refresh("a"));
        assert!(queue.next().is_none());
        assert_eq!(queue.waiting.len(), 1);
        let mut mark = refresh("a");
        mark.action = Action::MarkRead(CodexReadReceipt {
            thread_id: "root".into(),
            revision: "r1".into(),
        });
        queue.enqueue(mark.clone());
        queue.enqueue(mark.clone());
        queue.finish(b);
        let c = queue.next().unwrap();
        assert_eq!(c.session, "c");
        queue.finish(a);
        queue.enqueue(refresh("a"));
        let active = queue.next().unwrap();
        assert!(active == mark);
        queue.enqueue(mark);
        assert!(queue.waiting.is_empty());
        queue.finish(active);
        queue.finish(c);
        queue.refreshed.get_mut("a").unwrap().1 -= Duration::from_secs(6);
        queue.enqueue(refresh("a"));
        assert!(queue.next().is_some());
    }

    #[test]
    #[cfg(unix)]
    fn concurrent_attaches_drain_through_two_app_servers() {
        use std::os::unix::fs::PermissionsExt;
        let peer = Peer::new();
        let dir = std::env::temp_dir().join(&peer.session);
        std::fs::create_dir_all(&dir).unwrap();
        let bin = dir.join("codex");
        let log = dir.join("starts");
        let release = dir.join("release");
        std::fs::write(&bin, format!(r#"#!/bin/sh
if [ "$1" = --version ]; then echo codex-cli 0.163.0; exit; fi
echo started >> '{}'
while [ ! -f '{}' ]; do sleep 0.02; done
read -r init
echo '{{"id":0,"result":{{}}}}'
read -r initialized
read -r request
echo '{{"id":1,"result":{{"thread":{{"id":"root"}},"readState":{{"revision":"r1","firstUnread":{{}}}}}}}}'
"#, log.display(), release.display())).unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o700)).unwrap();
        let sessions: Vec<_> = (0..5).map(|i| format!("{}-{i}", peer.session)).collect();
        {
            let conn = peer.app.db().conn.lock().unwrap();
            conn.execute(
                "INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)",
                [],
            )
            .unwrap();
            for id in &sessions {
                conn.execute("INSERT INTO sessions(id,project_id,name,kind,agent_session_id,created_at) VALUES (?1,'p','Read state','codex','root',0)", [id]).unwrap();
            }
        }
        let bin = bin.to_str().unwrap();
        for id in sessions.iter().cycle().take(15) {
            peer.app
                .chat()
                .refresh_codex_read(&peer.app, id, "root", bin);
        }
        let deadline = Instant::now() + Duration::from_secs(5);
        let starts = || {
            std::fs::read_to_string(&log)
                .unwrap_or_default()
                .lines()
                .count()
        };
        while starts() < 2 && Instant::now() < deadline {
            std::thread::sleep(Duration::from_millis(10));
        }
        let initial = starts();
        std::fs::write(release, "").unwrap();
        assert_eq!(initial, 2);
        while !peer
            .app
            .chat()
            .codex_metadata
            .lock()
            .unwrap()
            .running
            .is_empty()
        {
            assert!(Instant::now() < deadline);
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(starts(), sessions.len());
        for id in sessions {
            assert!(session_state::codex_read_receipt(&id).is_some());
            session_state::forget(&id);
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    #[cfg(unix)]
    fn old_cli_is_probed_once_across_sessions_and_never_starts_an_app_server() {
        use std::os::unix::fs::PermissionsExt;
        let peer = Peer::new();
        let dir = std::env::temp_dir().join(&peer.session);
        std::fs::create_dir_all(&dir).unwrap();
        let bin = dir.join("codex");
        let log = dir.join("args");
        std::fs::write(
            &bin,
            format!(
                "#!/bin/sh\necho \"$*\" >> '{}'\necho codex-cli 0.162.1\n",
                log.display()
            ),
        )
        .unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o700)).unwrap();
        let bin = bin.to_str().unwrap();
        let receipt = peer.unread("r1");
        peer.proc.alive.store(false, Ordering::Relaxed);
        for session in [&peer.session[..], "another"] {
            schedule(&peer.app, session, "root", bin, None);
        }
        schedule(&peer.app, &peer.session, "root", bin, Some(&receipt));
        let deadline = Instant::now() + Duration::from_secs(5);
        while !peer
            .app
            .chat()
            .codex_metadata
            .lock()
            .unwrap()
            .running
            .is_empty()
        {
            assert!(Instant::now() < deadline);
            std::thread::sleep(Duration::from_millis(10));
        }
        assert_eq!(std::fs::read_to_string(log).unwrap(), "--version\n");
        assert_eq!(
            session_state::codex_read_receipt(&peer.session),
            Some(receipt)
        );
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn initial_receipt_is_read_from_response_metadata_not_from_the_thread() {
        let mut peer = Peer::new();
        load(&peer.app, &peer.proc, &peer.session, "root");
        let request = peer.request();
        assert_eq!(request["method"], "thread/read");
        peer.answer(&request, json!({"thread":{"id":"root"},"readState":{"revision":"r1","firstUnread":{"type":"threadStart"}}}), None);
        assert_eq!(
            session_state::snapshot()[&peer.session]
                .codex_read_receipt
                .as_ref()
                .unwrap()
                .revision,
            "r1"
        );
        load(&peer.app, &peer.proc, &peer.session, "root");
        let request = peer.request();
        peer.unread("r3");
        peer.answer(
            &request,
            json!({"thread":{"id":"root"},"readState":{"revision":"r2","firstUnread":null}}),
            None,
        );
        assert_eq!(
            session_state::snapshot()[&peer.session]
                .codex_read_receipt
                .as_ref()
                .unwrap()
                .revision,
            "r3"
        );
    }

    #[test]
    fn viewing_sends_the_displayed_revision_and_clears_the_native_receipt() {
        let mut peer = Peer::new();
        let receipt = peer.unread("r1");
        session_state::set_unread(&peer.app, &peer.session, true);
        peer.read(&receipt);
        let request = peer.request();
        assert_eq!(request["method"], "thread/readState/update");
        assert_eq!(
            request["params"],
            json!({"threadId":"root","expectedRevision":"r1","operation":{"type":"read"}})
        );
        assert!(!session_state::snapshot()[&peer.session].unread);
        peer.answer(
            &request,
            json!({"readState":{"revision":"r2","firstUnread":null}}),
            None,
        );
        assert!(session_state::snapshot()[&peer.session]
            .codex_read_receipt
            .is_none());
    }

    #[test]
    fn a_stale_client_or_wrong_thread_cannot_acknowledge_newer_activity() {
        let peer = Peer::new();
        let old = peer.unread("r1");
        let latest = peer.unread("r2");
        peer.read(&old);
        peer.read(&CodexReadReceipt {
            thread_id: "child".into(),
            ..latest
        });
        assert!(peer.proc.pending.lock().unwrap().is_empty());
        assert_eq!(
            session_state::snapshot()[&peer.session]
                .codex_read_receipt
                .as_ref()
                .unwrap()
                .revision,
            "r2"
        );
    }

    #[test]
    fn late_success_does_not_clear_a_newer_unread_notification() {
        let mut peer = Peer::new();
        peer.read(&peer.unread("r1"));
        let request = peer.request();
        peer.unread("r3");
        peer.answer(
            &request,
            json!({"readState":{"revision":"r2","firstUnread":null}}),
            None,
        );
        assert_eq!(
            session_state::snapshot()[&peer.session]
                .codex_read_receipt
                .as_ref()
                .unwrap()
                .revision,
            "r3"
        );
    }

    #[test]
    fn a_new_user_observation_can_acknowledge_a_new_revision_while_an_old_request_finishes() {
        let mut peer = Peer::new();
        peer.read(&peer.unread("r1"));
        let old = peer.request();
        peer.read(&peer.unread("r2"));
        let new = peer.request();
        peer.answer(
            &old,
            json!({"readState":{"revision":"r3","firstUnread":null}}),
            None,
        );
        assert_eq!(
            session_state::snapshot()[&peer.session]
                .codex_read_receipt
                .as_ref()
                .unwrap()
                .revision,
            "r2"
        );
        peer.answer(
            &new,
            json!({"readState":{"revision":"r4","firstUnread":null}}),
            None,
        );
        assert!(session_state::snapshot()[&peer.session]
            .codex_read_receipt
            .is_none());
    }

    #[test]
    fn conflicts_are_not_retried_and_optional_method_errors_do_not_fail_the_turn() {
        let mut peer = Peer::new();
        let events = Arc::new(Mutex::new(Vec::<String>::new()));
        let captured = events.clone();
        peer.app.listen(&event_name(&peer.session), move |payload| {
            captured.lock().unwrap().push(payload.to_owned())
        });
        let receipt = peer.unread("r1");
        peer.read(&receipt);
        peer.read(&receipt);
        let request = peer.request();
        assert_eq!(peer.proc.pending.lock().unwrap().len(), 1);
        peer.answer(&request, Value::Null, Some("read state revision conflict"));
        assert!(peer.proc.pending.lock().unwrap().is_empty());
        peer.read(&receipt);
        let request = peer.request();
        peer.answer(&request, Value::Null, Some("Method not found"));
        peer.read(&receipt);
        assert!(peer.proc.pending.lock().unwrap().is_empty());
        assert!(events.lock().unwrap().is_empty());
    }

    #[test]
    #[cfg(unix)]
    fn a_reopened_stored_transcript_loads_and_acknowledges_without_a_chat_process() {
        use std::os::unix::fs::PermissionsExt;
        let peer = Peer::new();
        peer.app
            .chat()
            .sessions
            .lock()
            .unwrap()
            .remove(&peer.session);
        {
            let conn = peer.app.db().conn.lock().unwrap();
            conn.execute(
                "INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)",
                [],
            )
            .unwrap();
            conn.execute("INSERT INTO sessions(id,project_id,name,kind,agent_session_id,created_at) VALUES (?1,'p','Read state','codex','root',0)", [&peer.session]).unwrap();
        }
        let dir = std::env::temp_dir().join(&peer.session);
        std::fs::create_dir_all(&dir).unwrap();
        let bin = dir.join("codex");
        let wire = dir.join("requests.jsonl");
        std::fs::write(&bin, format!(
            "#!/bin/sh\nif [ \"$1\" = --version ]; then echo codex-cli 0.163.0; exit; fi\nread -r init\nprintf '%s\\n' '{{\"id\":0,\"result\":{{}}}}'\nread -r initialized\nread -r request\nprintf '%s\\n' \"$request\" >> '{}'\ncase \"$request\" in\n*readState/update*) printf '%s\\n' '{{\"id\":1,\"result\":{{\"readState\":{{\"revision\":\"r2\",\"firstUnread\":null}}}}}}';;\n*) printf '%s\\n' '{{\"id\":1,\"result\":{{\"thread\":{{\"id\":\"root\"}},\"readState\":{{\"revision\":\"r1\",\"firstUnread\":{{\"type\":\"threadStart\"}}}}}}}}';;\nesac\n",
            wire.display(),
        )).unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o700)).unwrap();
        let bin = bin.to_str().unwrap();
        peer.app
            .chat()
            .refresh_codex_read(&peer.app, &peer.session, "root", bin);
        let deadline = Instant::now() + Duration::from_secs(5);
        while session_state::codex_read_receipt(&peer.session).is_none() {
            assert!(Instant::now() < deadline);
            std::thread::sleep(Duration::from_millis(10));
        }
        let receipt = session_state::codex_read_receipt(&peer.session).unwrap();
        assert_eq!(receipt.revision, "r1");
        schedule(&peer.app, &peer.session, "root", bin, Some(&receipt));
        while session_state::codex_read_receipt(&peer.session).is_some() {
            assert!(Instant::now() < deadline);
            std::thread::sleep(Duration::from_millis(10));
        }
        let methods: Vec<String> = std::fs::read_to_string(&wire)
            .unwrap()
            .lines()
            .map(|line| {
                serde_json::from_str::<Value>(line).unwrap()["method"]
                    .as_str()
                    .unwrap()
                    .to_owned()
            })
            .collect();
        assert_eq!(methods, ["thread/read", "thread/readState/update"]);
        assert!(peer.app.chat().sessions.lock().unwrap().is_empty());
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    #[cfg(unix)]
    fn a_released_peer_updates_metadata_without_resuming_or_starting_a_turn() {
        use std::os::unix::fs::PermissionsExt;
        let mut peer = Peer::new();
        let dir = std::env::temp_dir().join(&peer.session);
        std::fs::create_dir_all(&dir).unwrap();
        let bin = dir.join("codex");
        let wire = dir.join("request.json");
        std::fs::write(&bin, format!(
            "#!/bin/sh\nif [ \"$1\" = --version ]; then echo codex-cli 0.163.0; exit; fi\nread -r init\nprintf '%s\\n' '{{\"id\":0,\"result\":{{}}}}'\nread -r initialized\nread -r request\nprintf '%s\\n' \"$request\" > '{}'\nprintf '%s\\n' '{{\"id\":1,\"result\":{{\"readState\":{{\"revision\":\"r2\",\"firstUnread\":null}}}}}}'\n",
            wire.display(),
        )).unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o700)).unwrap();
        peer.app
            .chat()
            .sessions
            .lock()
            .unwrap()
            .remove(&peer.session);
        Arc::get_mut(&mut peer.proc).unwrap().bin = bin.to_string_lossy().into();
        peer.app
            .chat()
            .sessions
            .lock()
            .unwrap()
            .insert(peer.session.clone(), peer.proc.clone());
        peer.proc.alive.store(false, Ordering::Relaxed);
        let stale = peer.unread("old");
        let receipt = peer.unread("r1");
        let mut queued = refresh(&peer.session);
        queued.bin = peer.proc.bin.clone();
        queued.action = Action::MarkRead(stale);
        queued.run(&peer.app);
        assert!(!wire.exists());
        peer.read(&receipt);
        let deadline = Instant::now() + Duration::from_secs(5);
        while session_state::snapshot()[&peer.session]
            .codex_read_receipt
            .is_some()
        {
            assert!(
                Instant::now() < deadline,
                "metadata acknowledgement did not finish"
            );
            std::thread::sleep(Duration::from_millis(10));
        }
        let request: Value = serde_json::from_slice(&std::fs::read(&wire).unwrap()).unwrap();
        assert_eq!(request["method"], "thread/readState/update");
        assert_eq!(request["params"]["expectedRevision"], "r1");
        assert!(!peer.proc.alive.load(Ordering::Relaxed));
        std::fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn child_notifications_and_servers_without_read_state_are_ignored() {
        let peer = Peer::new();
        observe(&peer.app, &peer.session, &peer.proc, "root", &Value::Null);
        observe(
            &peer.app,
            &peer.session,
            &peer.proc,
            "child",
            &json!({"revision":"r1","firstUnread":{"type":"threadStart"}}),
        );
        assert!(peer.proc.codex_read_state.lock().unwrap().receipt.is_none());
        peer.read(&CodexReadReceipt {
            thread_id: "root".into(),
            revision: "invented".into(),
        });
        assert!(peer.proc.pending.lock().unwrap().is_empty());
    }

    fn stored_session(app: &AppCtx) -> Session {
        crate::db::repo::get_session(&app.db().conn.lock().unwrap(), "s")
            .unwrap()
            .unwrap()
    }

    #[test]
    fn follows_matching_names_but_preserves_custom_labels_and_ignores_stale_reads() {
        use crate::agent::server::tests::{app_with_session, session_name};
        let (root, app) = app_with_session("Local", "codex", "chat");
        crate::db::repo::set_agent_session_id(
            &app.db().conn.lock().unwrap(),
            "s",
            "thread",
            SessionKind::Codex,
        )
        .unwrap();
        let original = stored_session(&app);
        observe_title(&app, &original, "Unrelated", true);
        assert_eq!(session_name(&app), "Local");
        observe_title(&app, &original, "Local", true);
        observe_title(&app, &original, "Őszi próba", true);
        observe_title(&app, &original, "Stale", true);
        assert_eq!(session_name(&app), "Őszi próba");
        let before = stored_session(&app);
        crate::db::repo::set_agent_session_id(
            &app.db().conn.lock().unwrap(),
            "s",
            "other",
            SessionKind::Codex,
        )
        .unwrap();
        observe_title(&app, &before, "Wrong thread", true);
        assert_eq!(session_name(&app), "Őszi próba");
        drop(app);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn first_prompt_auto_title_adopts_external_codex_rename_and_caps_length() {
        use crate::agent::server::tests::{app_with_session, session_name};
        let (root, app) = app_with_session("Codex 1", "codex", "chat");
        crate::db::repo::set_agent_session_id(
            &app.db().conn.lock().unwrap(),
            "s",
            "thread",
            SessionKind::Codex,
        )
        .unwrap();
        assert!(crate::agent::server::try_auto_rename(
            &app,
            "s",
            "refactor the authentication middleware so expired tokens return 401"
        ));
        assert!(!crate::agent::server::is_auto_name(&session_name(&app)));

        let before = stored_session(&app);
        let overlong = format!("  {}  ", "Á".repeat(120));
        observe_title(&app, &before, &overlong, true);
        let updated = session_name(&app);
        assert_eq!(updated.chars().count(), crate::agent::server::AGENT_TITLE_CHARS);
        assert!(updated.chars().all(|c| c == 'Á'));
        drop(app);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn coalesces_early_renames_and_never_targets_a_fork_source() {
        use crate::agent::server::tests::app_with_session;
        let (root, app) = app_with_session("Codex 1", "codex", "chat");
        app.chat().codex_metadata.lock().unwrap().paused = true;
        let rename = |name| {
            crate::command_core::rename_node(&app, crate::models::NodeKind::Session, "s", name)
                .unwrap()
        };
        rename("First");
        app.db()
            .conn
            .lock()
            .unwrap()
            .execute(
                "UPDATE sessions SET agent_session_id='parent',fork_pending=1",
                [],
            )
            .unwrap();
        rename("Second");
        assert!(app.chat().codex_metadata.lock().unwrap().waiting.is_empty());
        // Attaching while fork_pending is set must not query the parent thread either.
        crate::command_core::chat_attach(&app, "s").unwrap();
        assert!(app.chat().codex_metadata.lock().unwrap().waiting.is_empty());
        // A thread_ready for the parent while fork_pending is still set keeps the pending rename.
        thread_ready(&app, "s", "parent");
        assert_eq!(
            app.chat().codex_metadata.lock().unwrap().pending_names.get("s").map(String::as_str),
            Some("Second")
        );

        crate::db::repo::set_agent_session_id(
            &app.db().conn.lock().unwrap(),
            "s",
            "child",
            SessionKind::Codex,
        )
        .unwrap();
        thread_ready(&app, "s", "child");
        crate::command_core::chat_attach(&app, "s").unwrap();
        {
            let queue = app.chat().codex_metadata.lock().unwrap();
            assert!(queue.pending_names.is_empty());
            assert_eq!(queue.waiting.len(), 2);
            assert_eq!(queue.waiting[0].thread, "child");
            assert_eq!(queue.waiting[0].action, Action::SetName("Second".into()));
            assert_eq!(queue.waiting[1].thread, "child");
            assert_eq!(queue.waiting[1].action, Action::Refresh);
        }
        drop(app);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn manual_rename_and_reattach_share_one_metadata_queue_without_duplicate_app_servers() {
        use crate::agent::server::tests::{app_with_session, session_name};
        use std::os::unix::fs::PermissionsExt;
        let (root, app) = app_with_session("Codex 1", "codex", "chat");
        let bin = root.join("codex");
        std::fs::write(
            &bin,
            r#"#!/bin/sh
if [ "$1" = --version ]; then echo codex-cli 0.180.0; exit 0; fi
[ "$1" = app-server ] || exit 0
read -r init
echo '{"id":0,"result":{}}'
read -r initialized
IFS= read -r request
printf '%s\n' "$request" >> "$0.requests"
echo '{"id":1,"result":{"thread":{"id":"native","name":"External"},"readState":{"revision":"r1","firstUnread":null}}}'
"#,
        )
        .unwrap();
        std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o700)).unwrap();
        app.db()
            .conn
            .lock()
            .unwrap()
            .execute(
                "UPDATE sessions SET agent_path=?1, agent_session_id='native'",
                [bin.to_str().unwrap()],
            )
            .unwrap();
        let wait = || {
            for _ in 0..500 {
                let q = app.chat().codex_metadata.lock().unwrap();
                if q.running.is_empty() && q.waiting.is_empty() {
                    return;
                }
                drop(q);
                std::thread::sleep(Duration::from_millis(10));
            }
            panic!("metadata queue timed out");
        };
        crate::command_core::rename_node(&app, crate::models::NodeKind::Session, "s", " Ősz ")
            .unwrap();
        wait();
        crate::command_core::chat_attach(&app, "s").unwrap();
        wait();
        let requests = std::fs::read_to_string(root.join("codex.requests")).unwrap();
        let calls: Vec<Value> = requests
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect();
        // Exactly two app-server requests total: one `thread/name/set` on rename, and one single
        // `thread/read` on `chat_attach` serving both readState and thread title.
        assert_eq!(calls.len(), 2);
        assert_eq!(calls[0]["method"], "thread/name/set");
        assert_eq!(
            calls[0]["params"],
            json!({"threadId":"native","name":"Ősz"})
        );
        assert_eq!(calls[1]["method"], "thread/read");
        assert_eq!(session_name(&app), "External");
        drop(app);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn live_ready_process_syncs_thread_names_over_its_existing_pipe() {
        let mut peer = Peer::new();
        {
            let conn = peer.app.db().conn.lock().unwrap();
            conn.execute(
                "INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)",
                [],
            )
            .unwrap();
            conn.execute(
                "INSERT INTO sessions(id,project_id,name,kind,engine,agent_session_id,created_at) VALUES (?1,'p','Codex 1','codex','chat','root',0)",
                [&peer.session],
            )
            .unwrap();
        }
        peer.proc.ready.store(true, Ordering::Relaxed);

        crate::command_core::rename_node(
            &peer.app,
            crate::models::NodeKind::Session,
            &peer.session,
            "Live Name",
        )
        .unwrap();
        assert!(peer.app.chat().codex_metadata.lock().unwrap().waiting.is_empty());
        let set_req = peer.request();
        assert_eq!(set_req["method"], "thread/name/set");
        assert_eq!(
            set_req["params"],
            json!({"threadId":"root","name":"Live Name"})
        );
        peer.answer(&set_req, json!({}), None);

        crate::command_core::chat_attach(&peer.app, &peer.session).unwrap();
        let read_req = peer.request();
        assert_eq!(read_req["method"], "thread/read");
        peer.answer(
            &read_req,
            json!({"thread":{"id":"root","name":"Renamed In Codex"},"readState":{"revision":"r2","firstUnread":null}}),
            None,
        );
        let updated = crate::db::repo::get_session_name(
            &peer.app.db().conn.lock().unwrap(),
            &peer.session,
        )
        .unwrap()
        .unwrap();
        assert_eq!(updated, "Renamed In Codex");
    }
}
