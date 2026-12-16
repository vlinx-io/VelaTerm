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

pub(super) fn load(app: &AppCtx, session: &str, proc: &Arc<ChatProcess>, thread: &str) {
    let id = proc.request_id("read_state_read");
    {
        let mut state = proc.codex_read_state.lock().unwrap();
        if !proc.alive.load(Ordering::Relaxed) {
            if let Some((pending, _)) = state.pending.take() {
                proc.pending.lock().unwrap().remove(&pending);
            }
        }
        state.loading = Some((id.clone(), thread.into(), state.generation));
    }
    if !proc.alive.load(Ordering::Relaxed) {
        let app = app.clone();
        let session = session.to_owned();
        let proc = proc.clone();
        let thread = thread.to_owned();
        std::thread::spawn(move || {
            let result = crate::agent::transcript::codex_request(
                Some(&proc.bin),
                "thread/read",
                json!({"threadId": thread, "includeTurns": false}),
            );
            proc.pending.lock().unwrap().remove(&id);
            if app.chat().owns_process(&session, &proc) {
                match result {
                    Ok(result) => loaded(&app, &session, &proc, &id, &result, None),
                    Err(error) => loaded(&app, &session, &proc, &id, &Value::Null, Some(&error)),
                }
            }
        });
    } else if proc
        .write(&codex_protocol::thread_read_metadata(&id, thread))
        .is_err()
    {
        proc.pending.lock().unwrap().remove(&id);
        proc.codex_read_state.lock().unwrap().loading = None;
    }
}

fn is_stored_thread(app: &AppCtx, session: &str, thread: &str) -> bool {
    if app.chat().sessions.lock().unwrap().contains_key(session) {
        return false;
    }
    let conn = app.db().conn.lock().unwrap();
    crate::db::repo::get_session(&conn, session)
        .ok()
        .flatten()
        .is_some_and(|session| {
            session.kind == SessionKind::Codex
                && session.agent_session_id.as_deref() == Some(thread)
        })
}

/// A reopened transcript may have no ChatProcess at all after an application restart.
pub(super) fn load_stored(app: &AppCtx, session: &str, bin: &str, thread: &str) {
    let expected = session_state::codex_read_receipt(session);
    let (app, session, bin, thread) = (
        app.clone(),
        session.to_owned(),
        bin.to_owned(),
        thread.to_owned(),
    );
    std::thread::spawn(move || {
        let Ok(result) = crate::agent::transcript::codex_request(
            Some(&bin),
            "thread/read",
            json!({"threadId": thread, "includeTurns": false}),
        ) else {
            return;
        };
        if !is_stored_thread(&app, &session, &thread)
            || result["thread"]["id"].as_str() != Some(&thread)
        {
            return;
        }
        let value = &result["readState"];
        let Some(revision) = value["revision"].as_str() else {
            return;
        };
        let receipt = (!value["firstUnread"].is_null()).then(|| CodexReadReceipt {
            thread_id: thread,
            revision: revision.into(),
        });
        session_state::replace_codex_read_receipt(&app, &session, expected.as_ref(), receipt);
    });
}

pub(super) fn mark_stored(app: &AppCtx, session: &str, bin: &str, receipt: &CodexReadReceipt) {
    if session_state::codex_read_receipt(session).as_ref() != Some(receipt) {
        return;
    }
    let (app, session, bin, receipt) = (
        app.clone(),
        session.to_owned(),
        bin.to_owned(),
        receipt.clone(),
    );
    std::thread::spawn(move || {
        if !is_stored_thread(&app, &session, &receipt.thread_id) {
            return;
        }
        let Ok(result) = crate::agent::transcript::codex_request(
            Some(&bin),
            "thread/readState/update",
            json!({
                "threadId": receipt.thread_id, "expectedRevision": receipt.revision, "operation": {"type": "read"},
            }),
        ) else {
            return;
        };
        if is_stored_thread(&app, &session, &receipt.thread_id)
            && result["readState"]["revision"].is_string()
            && result["readState"]["firstUnread"].is_null()
        {
            session_state::replace_codex_read_receipt(&app, &session, Some(&receipt), None);
        }
    });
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

fn apply(app: &AppCtx, session: &str, state: &mut ReadState, thread: &str, value: &Value) {
    let Some(revision) = value["revision"].as_str().filter(|value| !value.is_empty()) else {
        return;
    };
    let receipt = (!value["firstUnread"].is_null()).then(|| CodexReadReceipt {
        thread_id: thread.into(),
        revision: revision.into(),
    });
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
    if proc.agent_session_id.lock().unwrap().as_deref() != Some(thread) {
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
    if proc.kind != SessionKind::Codex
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
    let params = json!({
        "threadId": receipt.thread_id,
        "expectedRevision": receipt.revision,
        "operation": {"type": "read"},
    });
    drop(state);
    if proc.alive.load(Ordering::Relaxed) {
        if let Err(error) =
            proc.write(&json!({"id": id, "method": "thread/readState/update", "params": params}))
        {
            proc.pending.lock().unwrap().remove(&id);
            response(app, session, proc, &id, &Value::Null, Some(&error));
        }
    } else {
        // Closing a pane releases its idle agent. A metadata-only peer can acknowledge the stored
        // revision without resuming the conversation or submitting a model turn.
        let app = app.clone();
        let session = session.to_owned();
        let proc = proc.clone();
        std::thread::spawn(move || {
            let result = crate::agent::transcript::codex_request(
                Some(&proc.bin),
                "thread/readState/update",
                params,
            );
            proc.pending.lock().unwrap().remove(&id);
            match result {
                Ok(result) => response(&app, &session, &proc, &id, &result, None),
                Err(error) => response(&app, &session, &proc, &id, &Value::Null, Some(&error)),
            }
        });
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
    fn initial_receipt_is_read_from_response_metadata_not_from_the_thread() {
        let mut peer = Peer::new();
        load(&peer.app, &peer.session, &peer.proc, "root");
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
        load(&peer.app, &peer.session, &peer.proc, "root");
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
            "#!/bin/sh\nread -r init\nprintf '%s\\n' '{{\"id\":0,\"result\":{{}}}}'\nread -r initialized\nread -r request\nprintf '%s\\n' \"$request\" >> '{}'\ncase \"$request\" in\n*readState/update*) printf '%s\\n' '{{\"id\":1,\"result\":{{\"readState\":{{\"revision\":\"r2\",\"firstUnread\":null}}}}}}';;\n*) printf '%s\\n' '{{\"id\":1,\"result\":{{\"thread\":{{\"id\":\"root\"}},\"readState\":{{\"revision\":\"r1\",\"firstUnread\":{{\"type\":\"threadStart\"}}}}}}}}';;\nesac\n",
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
        mark_stored(&peer.app, &peer.session, bin, &receipt);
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
            "#!/bin/sh\nread -r init\nprintf '%s\\n' '{{\"id\":0,\"result\":{{}}}}'\nread -r initialized\nread -r request\nprintf '%s\\n' \"$request\" > '{}'\nprintf '%s\\n' '{{\"id\":1,\"result\":{{\"readState\":{{\"revision\":\"r2\",\"firstUnread\":null}}}}}}'\n",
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
        peer.read(&peer.unread("r1"));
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
