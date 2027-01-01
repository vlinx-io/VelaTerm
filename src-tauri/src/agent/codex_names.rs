//! Codex only notifies the app-server that performed a rename. Read metadata on
//! attach as well, without resuming the conversation or submitting a turn.
use super::{executable, server, transcript};
use crate::{
    db::repo,
    host::{AppCtx, TREE_CHANGED},
    models::{Session, SessionKind},
};
use serde_json::json;
use std::collections::{HashMap, VecDeque};

#[derive(Default)]
pub(crate) struct Queue {
    running: bool,
    jobs: VecDeque<Job>,
    refreshed: HashMap<String, (String, std::time::Instant)>,
    // A rename can precede the first persisted turn or a pending fork.
    pending: HashMap<String, String>,
}

struct Job {
    id: String,
    thread: String,
    name: Option<String>,
}

fn native(conn: &rusqlite::Connection, session: &Session) -> Option<String> {
    if session.kind != SessionKind::Codex
        || repo::get_fork_pending(conn, &session.id).unwrap_or(true)
    {
        return None;
    }
    session.agent_session_id.clone().filter(|id| !id.is_empty())
}

pub(crate) fn renamed(app: &AppCtx, id: &str, name: &str) {
    let target = {
        let conn = app.db().conn.lock().unwrap();
        let Ok(Some(session)) = repo::get_session(&conn, id) else {
            return;
        };
        if session.kind != SessionKind::Codex || session.name != name {
            return;
        }
        native(&conn, &session)
    };
    schedule(app, id, target, Some(name));
}

pub(crate) fn attached(app: &AppCtx, session: &Session) {
    if session.kind != SessionKind::Codex {
        return;
    }
    let target = native(&app.db().conn.lock().unwrap(), session);
    schedule(app, &session.id, target, None);
}

pub(crate) fn started(app: &AppCtx, id: &str, thread: &str) {
    if app
        .chat()
        .codex_names
        .lock()
        .unwrap()
        .pending
        .contains_key(id)
    {
        schedule(app, id, Some(thread.to_owned()), None);
    }
}

fn schedule(app: &AppCtx, id: &str, target: Option<String>, name: Option<&str>) {
    let mut q = app.chat().codex_names.lock().unwrap();
    let Some(thread) = target else {
        if let Some(name) = name {
            q.pending.insert(id.into(), name.into());
        }
        return;
    };
    let pending = q.pending.remove(id);
    let name = name.map(String::from).or(pending);
    if name.is_none() {
        q.refreshed
            .retain(|_, (_, at)| at.elapsed() < std::time::Duration::from_secs(5));
        if q.jobs
            .iter()
            .any(|job| job.id == id && job.thread == thread)
            || q.refreshed
                .get(id)
                .is_some_and(|(previous, _)| previous == &thread)
        {
            return;
        }
        q.refreshed
            .insert(id.into(), (thread.clone(), std::time::Instant::now()));
        q.jobs.push_back(Job {
            id: id.into(),
            thread,
            name,
        });
    } else {
        q.refreshed.remove(id);
        q.jobs.retain(|job| job.id != id);
        q.jobs.push_front(Job {
            id: id.into(),
            thread,
            name,
        });
    }
    if q.running {
        return;
    }
    q.running = true;
    let ctx = app.clone();
    if std::thread::Builder::new()
        .name("codex-names".into())
        .spawn(move || drain(ctx))
        .is_err()
    {
        q.running = false;
    }
}

fn drain(app: AppCtx) {
    loop {
        let Job { id, thread, name } = {
            let mut q = app.chat().codex_names.lock().unwrap();
            let Some(job) = q.jobs.pop_front() else {
                q.running = false;
                return;
            };
            job
        };
        let session = {
            let conn = app.db().conn.lock().unwrap();
            let Ok(Some(s)) = repo::get_session(&conn, &id) else {
                continue;
            };
            if native(&conn, &s).as_ref() != Some(&thread)
                || name.as_ref().is_some_and(|n| n != &s.name)
            {
                continue;
            }
            s
        };
        let bin = executable::for_session(&app, &session);
        let remote = if let Some(name) = name {
            if transcript::codex_request(
                Some(&bin),
                "thread/name/set",
                json!({"threadId":thread,"name":name}),
            )
            .is_err()
            {
                crate::diagnostics::record(
                    "WARN",
                    "codex_name",
                    json!({"event":"rename_failed","sessionId":id}),
                );
                continue;
            }
            name
        } else {
            let Ok(result) = transcript::codex_request(
                Some(&bin),
                "thread/read",
                json!({"threadId":thread,"includeTurns":false}),
            ) else {
                continue;
            };
            if result["thread"]["id"].as_str() != Some(&thread) {
                continue;
            }
            let Some(title) = result["thread"]["name"].as_str() else {
                continue;
            };
            title.trim().to_owned()
        };
        observe(&app, &session, &remote);
    }
}

// Compare both the native identity and the local snapshot after the RPC. A
// pre-existing custom label only starts following Codex once the names agree.
fn observe(app: &AppCtx, before: &Session, title: &str) {
    if title.is_empty() || title.chars().any(char::is_control) {
        return;
    }
    let conn = app.db().conn.lock().unwrap();
    let Ok(Some(now)) = repo::get_session(&conn, &before.id) else {
        return;
    };
    if now.name != before.name
        || native(&conn, &now).is_none()
        || now.agent_session_id != before.agent_session_id
    {
        return;
    }
    let adopted = server::adopted_titles(&conn);
    let changed = now.name != title;
    if !changed && adopted.get(&now.id) == Some(&now.name) {
        return;
    }
    if changed {
        if !server::is_auto_name(&now.name) && adopted.get(&now.id) != Some(&now.name) {
            return;
        }
        if repo::rename_node(&conn, crate::models::NodeKind::Session, &now.id, title).is_err() {
            return;
        }
    }
    server::remember_adopted_title(&conn, &now.id, Some(title));
    drop(conn);
    if changed {
        app.emit(TREE_CHANGED, ());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::server::tests::{app_with_session, session_name};

    fn session(app: &AppCtx) -> Session {
        repo::get_session(&app.db().conn.lock().unwrap(), "s")
            .unwrap()
            .unwrap()
    }

    #[test]
    fn follows_matching_names_but_preserves_custom_labels_and_ignores_stale_reads() {
        let (root, app) = app_with_session("Local", "codex", "chat");
        repo::set_agent_session_id(
            &app.db().conn.lock().unwrap(),
            "s",
            "thread",
            SessionKind::Codex,
        )
        .unwrap();
        let original = session(&app);
        observe(&app, &original, "Unrelated");
        assert_eq!(session_name(&app), "Local");
        observe(&app, &original, "Local");
        observe(&app, &original, "Őszi próba");
        observe(&app, &original, "Stale");
        assert_eq!(session_name(&app), "Őszi próba");
        let before = session(&app);
        repo::set_agent_session_id(
            &app.db().conn.lock().unwrap(),
            "s",
            "other",
            SessionKind::Codex,
        )
        .unwrap();
        observe(&app, &before, "Wrong thread");
        assert_eq!(session_name(&app), "Őszi próba");
        drop(app);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn coalesces_early_renames_and_never_targets_a_fork_source() {
        let (root, app) = app_with_session("Codex 1", "codex", "chat");
        app.chat().codex_names.lock().unwrap().running = true;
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
        assert!(app.chat().codex_names.lock().unwrap().jobs.is_empty());
        repo::set_agent_session_id(
            &app.db().conn.lock().unwrap(),
            "s",
            "child",
            SessionKind::Codex,
        )
        .unwrap();
        started(&app, "s", "child");
        attached(&app, &session(&app));
        {
            let queue = app.chat().codex_names.lock().unwrap();
            assert_eq!(queue.jobs.len(), 1);
            assert_eq!(queue.jobs[0].thread, "child");
            assert_eq!(queue.jobs[0].name.as_deref(), Some("Second"));
        }
        drop(app);
        std::fs::remove_dir_all(root).unwrap();
    }
    #[cfg(unix)]
    #[test]
    fn manual_rename_and_reattach_use_native_metadata() {
        use std::os::unix::fs::PermissionsExt;
        let (root, app) = app_with_session("Codex 1", "codex", "chat");
        let bin = root.join("codex");
        std::fs::write(
            &bin,
            r#"#!/bin/sh
[ "$1" = app-server ] || exit 0
read -r init
echo '{"id":0,"result":{}}'
read -r initialized
IFS= read -r request
printf '%s\n' "$request" >> "$0.requests"
echo '{"id":1,"result":{"thread":{"id":"native","name":"External"}}}'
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
                if !app.chat().codex_names.lock().unwrap().running {
                    return;
                }
                std::thread::sleep(std::time::Duration::from_millis(10));
            }
            panic!("name sync timed out");
        };
        crate::command_core::rename_node(&app, crate::models::NodeKind::Session, "s", " Ősz ")
            .unwrap();
        wait();
        attached(&app, &session(&app));
        wait();
        let requests = std::fs::read_to_string(root.join("codex.requests")).unwrap();
        let calls: Vec<serde_json::Value> = requests
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect();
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
}
