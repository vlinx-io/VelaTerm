//! Read receipts shared with other Codex clients. Revisions are opaque: a conflict requires a new
//! user observation, never a read-and-retry that could acknowledge an unseen result.

use super::*;
use crate::session_state::{self, CodexReadReceipt};

#[derive(Default)]
pub(super) struct ReadState {
    receipt: Option<CodexReadReceipt>,
    pending: Option<(String, CodexReadReceipt)>,
    loading: Option<(String, String, u64)>,
    generation: u64,
    unavailable: bool,
}

pub(super) fn load(proc: &ChatProcess, thread: &str) {
    if !proc.alive.load(Ordering::Relaxed) || !supported(proc.version.as_deref()) {
        return;
    }
    let id = proc.request_id("read_state_read");
    {
        let mut state = proc.codex_read_state.lock().unwrap();
        state.loading = Some((id.clone(), thread.into(), state.generation));
    }
    if proc
        .write(&codex_protocol::thread_read_metadata(&id, thread))
        .is_err()
    {
        proc.pending.lock().unwrap().remove(&id);
        proc.codex_read_state.lock().unwrap().loading = None;
    }
}

// The first stable CLI with both thread/read metadata and thread/readState/update.
fn supported(version: Option<&str>) -> bool {
    version
        .and_then(|v| semver::Version::parse(v).ok())
        .is_some_and(|v| v >= semver::Version::new(0, 163, 0))
}

fn read_params(receipt: &CodexReadReceipt) -> Value {
    json!({"threadId":receipt.thread_id, "expectedRevision":receipt.revision, "operation":{"type":"read"}})
}

#[derive(Clone, PartialEq, Eq)]
struct Job {
    session: String,
    thread: String,
    bin: String,
    mark: Option<CodexReadReceipt>,
}

const MAX_WORKERS: usize = 2;
const REFRESH_COOLDOWN: Duration = Duration::from_secs(5);

#[derive(Default)]
pub(super) struct MetadataQueue {
    waiting: std::collections::VecDeque<Job>,
    running: Vec<Job>,
    refreshed: HashMap<String, (String, Instant)>,
}

impl MetadataQueue {
    fn enqueue(&mut self, job: Job) {
        if self
            .running
            .iter()
            .chain(&self.waiting)
            .any(|other| other == &job)
        {
            return;
        }
        if job.mark.is_some() {
            // A displayed revision should not wait behind a whole window of restored tabs.
            self.waiting.push_front(job);
        } else {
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

    fn next(&mut self) -> Option<Job> {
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
        if job.mark.is_none() {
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
    if crate::agent::version::cached_installed(bin).is_some_and(|v| !supported(Some(&v))) {
        return;
    }
    let mut queue = app.chat().codex_metadata.lock().unwrap();
    queue.enqueue(Job {
        session: session.into(),
        thread: thread.into(),
        bin: bin.into(),
        mark: mark.cloned(),
    });
    let Some(mut job) = queue.next() else { return };
    drop(queue);
    let app = app.clone();
    std::thread::spawn(move || loop {
        if !app.chat().closing.load(Ordering::Relaxed) {
            job.run(&app);
        }
        let mut queue = app.chat().codex_metadata.lock().unwrap();
        queue.finish(job);
        let Some(next) = queue.next() else { break };
        job = next;
    });
}

impl Job {
    // A queued request can outlive a closed pane, a resumed process or a changed native thread.
    fn current(&self, app: &AppCtx) -> bool {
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
            .is_some_and(|session| {
                session.kind == SessionKind::Codex
                    && session.agent_session_id.as_deref() == Some(self.thread.as_str())
            })
    }

    fn run(&self, app: &AppCtx) {
        // Serialize cold probes. installed() caches by executable path and file stamp.
        static PROBE: Mutex<()> = Mutex::new(());
        let version = {
            let _guard = PROBE.lock().unwrap();
            crate::agent::version::installed(&self.bin)
        };
        if !supported(version.as_deref()) || !self.current(app) {
            return;
        }
        let expected = session_state::codex_read_receipt(&self.session);
        let (method, params) = match &self.mark {
            Some(receipt) if expected.as_ref() == Some(receipt) => {
                ("thread/readState/update", read_params(receipt))
            }
            Some(_) => return,
            None => (
                "thread/read",
                json!({"threadId": self.thread, "includeTurns": false}),
            ),
        };
        let Ok(result) = crate::agent::transcript::codex_request(Some(&self.bin), method, params)
        else {
            return;
        };
        if !self.current(app)
            || (self.mark.is_none() && result["thread"]["id"].as_str() != Some(&self.thread))
        {
            return;
        }
        let Some(receipt) = parse_receipt(&self.thread, &result["readState"]) else {
            return;
        };
        if self.mark.is_none() || receipt.is_none() {
            session_state::replace_codex_read_receipt(
                app,
                &self.session,
                expected.as_ref(),
                receipt,
            );
        }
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
    let mut state = proc.codex_read_state.lock().unwrap();
    if !state
        .loading
        .as_ref()
        .is_some_and(|(pending, _, _)| pending == id)
    {
        return;
    }
    let (_, thread, generation) = state.loading.take().unwrap();
    if error.is_some()
        || generation != state.generation
        || result["thread"]["id"].as_str() != Some(&thread)
    {
        return;
    }
    apply(app, session, &mut state, &thread, &result["readState"]);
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
            mark: None,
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
        mark.mark = Some(CodexReadReceipt {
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
        load(&peer.proc, "root");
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
        load(&peer.proc, "root");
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
        queued.mark = Some(stale);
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
}
