//! Validation, confirmation and outcome tests for `vapp` requests.

use super::*;
use std::cmp::Ordering;
use std::sync::Arc;
use crate::db::repo;
use crate::host::HeadlessHost;
use crate::models::SessionKind;

struct Fixture { app: AppCtx, dir: std::path::PathBuf }
impl Fixture {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!("vlx-assist-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let host = Arc::new(HeadlessHost::new(dir.clone(), db));
        host.set_hooks(crate::agent::server::HookServer { port: 0, token: "fixture".into() });
        Fixture { app: AppCtx::Headless(host), dir }
    }
    fn local(&self, cmd: &str, args: Value) -> Result<Value> { call(&self.app, cmd, args, CallOrigin::Local) }
    fn command(&self, cmd: &str, args: Value) -> Result<Value> { dispatch(&self.app, cmd, &args, CallOrigin::Local) }
    fn session(&self) -> String {
        let conn = self.app.db().conn.lock().unwrap();
        // Use a folder project per caller so sessions can live at project root without colliding.
        let path = self.dir.join(format!("work-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&path).unwrap();
        let project = repo::import_project(&conn, path.to_str().unwrap()).unwrap();
        repo::create_session(&conn, &project.id, None, "Planner", SessionKind::Codex, None, None, None, None, None).unwrap().id
    }
    /// Submits as a fresh session and returns the stored plan, or the refusal when any action is invalid.
    fn submit(&self, actions: Value) -> Value { self.submit_with(actions, false) }
    fn submit_with(&self, actions: Value, no_confirm: bool) -> Value {
        let session = self.session();
        let submitted = submit(&self.app, &session, "request", &actions, no_confirm).unwrap();
        if submitted["accepted"] == false { return submitted; }
        self.command("assist_get", json!({"id": submitted["id"]})).unwrap()
    }
    /// Confirms every listed action together, as the session view does for a run of host actions.
    fn run_all(&self, plan: &Value, indices: &[usize]) -> Value {
        self.command("assist_run", json!({"id": plan["id"], "indices": indices, "confirmed": true})).unwrap()
    }
    fn name_of(&self, id: &Value) -> Value {
        let tree = self.local("list_tree", json!({})).unwrap();
        tree["projects"].as_array().unwrap().iter().find(|p| p["id"] == *id).map(|p| p["name"].clone()).unwrap_or(Value::Null)
    }
    fn tree(&self) -> crate::models::Tree { repo::list_tree(&self.app.db().conn.lock().unwrap()).unwrap() }
    /// A project named Course with three loose sessions, in the order Lesson 10, Lesson 2, Notes.
    fn course(&self) -> (String, Vec<String>) {
        let conn = self.app.db().conn.lock().unwrap();
        let path = self.dir.join("Course");
        std::fs::create_dir_all(&path).unwrap();
        let project = repo::import_project(&conn, path.to_str().unwrap()).unwrap();
        let sessions = ["Lesson 10 make the Taiwan edition", "Lesson 2 make the Taiwan edition", "Notes"].iter()
            .map(|name| repo::create_session(&conn, &project.id, None, name, SessionKind::Claude, None, None, None, None, None).unwrap().id)
            .collect();
        (project.id, sessions)
    }
    /// Starts a real shell PTY behind a session so killProcess tests exercise live process termination.
    fn start_pty(&self, session_id: &str) {
        #[cfg(unix)]
        let shell = Some("/bin/sh".to_string());
        #[cfg(windows)]
        let shell = None;
        self.app.pty().spawn(
            self.app.clone(),
            session_id.to_string(),
            SessionKind::Terminal,
            shell,
            None,
            None,
            80,
            24,
            crate::agent::server::HookEndpoint { port: 0, token: "test".to_string() },
            None,
            false,
            None,
            None,
            None,
            None,
            crate::pty::manager::DESKTOP_SOURCE,
            false,
            Box::new(|_| true),
        ).unwrap();
        assert!(self.app.pty().is_running(session_id));
    }
}
impl Drop for Fixture { fn drop(&mut self) { self.app.pty().kill_all(); let _ = std::fs::remove_dir_all(&self.dir); } }

fn reasons(refused: &Value) -> Vec<String> {
    assert_eq!(refused["accepted"], false, "{refused}");
    refused["problems"].as_array().unwrap().iter().map(|s| s["reason"].as_str().unwrap().to_string()).collect()
}

fn statuses(plan: &Value) -> Vec<String> {
    plan["actions"].as_array().unwrap().iter().map(|a| a["status"].as_str().unwrap().to_string()).collect()
}

#[test]
fn every_area_supplies_its_state() {
    let fixture = Fixture::new();
    let ids = contexts(&fixture.app, None).iter().map(|(d, _)| d.id).collect::<Vec<_>>();
    assert_eq!(ids, ["projects", "files", "git", "knowledge", "settings"]);
    let listed = catalog(&fixture.app, Some("settings")).unwrap();
    assert_eq!(listed["domains"].as_array().unwrap().len(), 1);
    assert!(catalog(&fixture.app, Some("databases")).is_err());
}

#[test]
fn names_with_numbers_sort_by_value() {
    assert_eq!(tree::natural_cmp("Lesson 2", "Lesson 10"), Ordering::Less);
    assert_eq!(tree::natural_cmp("人物6. 張衡", "人物10. 祖沖之"), Ordering::Less);
    assert_eq!(tree::natural_cmp("b", "A"), Ordering::Greater);
    assert_eq!(tree::natural_cmp("v02", "v2"), Ordering::Greater);
}

#[test]
fn an_invalid_action_refuses_the_whole_request() {
    let fixture = Fixture::new();
    let collection = fixture.local("create_virtual_project", json!({"name": "Clients"})).unwrap();
    let refused = fixture.submit(json!([
        {"domain": "projects", "kind": "rename", "id": collection["id"], "name": "Office"},
        {"domain": "projects", "kind": "rename", "id": "missing", "name": "x"},
        {"domain": "terminal", "kind": "run", "command": "rm -rf /"},
        {"domain": "settings", "kind": "set", "setting": "theme", "value": "DARK"},
        {"domain": "settings", "kind": "set", "setting": "theme", "value": "purple"},
        {"kind": "launchRocket"},
    ]));
    assert_eq!(refused["problems"], json!([
        {"index": 1, "domain": "projects", "kind": "rename", "field": "id", "reason": "unknownItem"},
        {"index": 2, "domain": "terminal", "kind": "run", "field": "domain", "reason": "unsupported"},
        {"index": 4, "domain": "settings", "kind": "set", "reason": "invalid"},
        {"index": 5, "domain": "projects", "kind": "launchRocket", "field": "kind", "reason": "unsupported"},
    ]));
    // Nothing was stored, so nothing waits for the user and nothing changed.
    assert_eq!(fixture.command("assist_pending", json!({"sessionId": fixture.session()})).unwrap(), json!([]));
    assert_eq!(fixture.name_of(&collection["id"]), "Clients");
}

#[test]
fn valid_actions_are_normalized_with_their_owner() {
    let fixture = Fixture::new();
    let collection = fixture.local("create_virtual_project", json!({"name": "Clients"})).unwrap();
    let plan = fixture.submit(json!([
        {"kind": "rename", "id": collection["id"], "name": "Office"},
        {"domain": "settings", "kind": "set", "setting": "theme", "value": "DARK"},
    ]));
    assert_eq!(plan["actions"][0]["domain"], "projects");
    assert_eq!(plan["actions"][0]["currentName"], "Clients");
    assert_eq!(plan["actions"][0]["backend"], true);
    assert_eq!(plan["actions"][1]["value"], "dark");
    assert_eq!(plan["actions"][1]["backend"], false);
}

#[test]
fn built_in_collections_cannot_be_changed_or_hold_projects_elsewhere() {
    let fixture = Fixture::new();
    crate::db::system_collections::ensure(&fixture.app.db().conn.lock().unwrap()).unwrap();
    let folder = fixture.dir.join("demo-project");
    std::fs::create_dir_all(&folder).unwrap();
    let refused = fixture.submit(json!([
        {"domain": "projects", "kind": "rename", "id": crate::db::system_collections::PROJECTS, "name": "Mine"},
        {"domain": "projects", "kind": "deleteNode", "id": crate::db::system_collections::CHAT},
        {"domain": "projects", "kind": "importProject", "path": folder, "collectionId": crate::db::system_collections::TASKS},
    ]));
    assert_eq!(reasons(&refused), ["builtIn", "builtIn", "invalid"]);
    let plan = fixture.submit(json!([{"domain": "projects", "kind": "importProject", "path": folder, "collectionId": crate::db::system_collections::PROJECTS}]));
    assert_eq!(plan["actions"][0]["collectionId"], crate::db::system_collections::PROJECTS);
}

#[test]
fn host_actions_run_once_and_window_actions_are_only_marked() {
    let fixture = Fixture::new();
    let collection = fixture.local("create_virtual_project", json!({"name": "Clients"})).unwrap();
    let plan = fixture.submit(json!([
        {"domain": "projects", "kind": "rename", "id": collection["id"], "name": "Office"},
        {"domain": "settings", "kind": "openSettings", "page": "terminal"},
    ]));
    let id = plan["id"].clone();
    assert!(fixture.command("assist_run", json!({"id": id, "index": 0})).unwrap_err().contains("Confirm"));
    let done = fixture.command("assist_run", json!({"id": id, "index": 0, "confirmed": true})).unwrap();
    assert_eq!(done["actions"][0]["status"], "done");
    assert_eq!(fixture.name_of(&collection["id"]), "Office");
    assert!(fixture.command("assist_run", json!({"id": id, "index": 0, "confirmed": true})).unwrap_err().contains("already"));
    assert!(fixture.command("assist_run", json!({"id": id, "index": 1, "confirmed": true})).is_err());
    assert!(fixture.command("assist_mark", json!({"id": id, "index": 0, "status": "done"})).is_err());
    let marked = fixture.command("assist_mark", json!({"id": id, "index": 1, "status": "done"})).unwrap();
    assert_eq!(marked["actions"][1]["status"], "done");
}

#[test]
fn a_skipped_host_action_never_runs() {
    let fixture = Fixture::new();
    let collection = fixture.local("create_virtual_project", json!({"name": "Clients"})).unwrap();
    let plan = fixture.submit(json!([{"domain": "projects", "kind": "rename", "id": collection["id"], "name": "Office"}]));
    let marked = fixture.command("assist_mark", json!({"id": plan["id"], "index": 0, "status": "dismissed"})).unwrap();
    assert_eq!(marked["actions"][0]["status"], "dismissed");
    assert!(fixture.command("assist_run", json!({"id": plan["id"], "index": 0, "confirmed": true})).is_err());
    assert_eq!(fixture.name_of(&collection["id"]), "Clients");
}

#[test]
fn import_offers_only_listed_folders_and_refuses_imported_ones() {
    let fixture = Fixture::new();
    let folder = fixture.dir.join("demo-project");
    std::fs::create_dir_all(&folder).unwrap();
    let plan = fixture.submit(json!([{"domain": "projects", "kind": "importProject", "path": folder}]));
    let id = plan["id"].clone();
    assert_eq!(plan["actions"][0]["candidates"], json!([folder]));
    assert!(fixture.command("assist_run", json!({"id": id, "index": 0, "confirmed": true, "choice": "/etc"})).is_err());
    // A refused choice leaves the action failed rather than retryable.
    let plan = fixture.command("assist_get", json!({"id": id})).unwrap();
    assert_eq!(plan["actions"][0]["status"], "failed");
    // A single folder needs no choice.
    let again = fixture.submit(json!([{"domain": "projects", "kind": "importProject", "path": folder, "as": "demo"}]));
    let done = fixture.run_all(&again, &[0]);
    assert_eq!(done["actions"][0]["status"], "done", "{done}");
    assert!(done["actions"][0]["createdId"].is_string());
    assert_eq!(reasons(&fixture.submit(json!([{"domain": "projects", "kind": "importProject", "path": folder}]))), ["exists"]);
}

#[test]
fn file_and_note_paths_stay_within_their_bounds() {
    let fixture = Fixture::new();
    let file = fixture.dir.join("notes.md");
    std::fs::write(&file, "# Notes").unwrap();
    let refused = fixture.submit(json!([
        {"domain": "files", "kind": "openFile", "path": "relative/path"},
        {"domain": "files", "kind": "openFile", "path": fixture.dir},
        {"domain": "files", "kind": "openFile", "path": file},
        {"domain": "files", "kind": "reveal", "path": fixture.dir},
        {"domain": "knowledge", "kind": "openNote", "vaultId": "missing", "path": "../secret.md"},
    ]));
    assert_eq!(reasons(&refused), ["invalidPath", "notFile", "unknownItem"]);
    assert_eq!(knowledge::inside(&json!("../x.md"), false), Err("invalidPath"));
    assert_eq!(knowledge::inside(&json!("/notes/a.md"), false), Ok(Some("notes/a.md".into())));
    assert!(text(&json!("a\nb"), 10).is_err());
}

#[test]
fn large_state_is_shortened() {
    let fixture = Fixture::new();
    let mut contexts = contexts(&fixture.app, None);
    let sessions = (0..2000).map(|i| json!({"id": format!("session-{i}"), "name": "x".repeat(40)})).collect::<Vec<_>>();
    contexts[0].1["sessions"] = json!(sessions);
    fit(&mut contexts, STATE_BUDGET);
    let size = contexts.iter().map(|(_, c)| c.to_string().len()).sum::<usize>();
    assert!(size <= STATE_BUDGET);
    assert_eq!(contexts[0].1["sessions"].as_array().unwrap().last().unwrap(), "…more items omitted");
}

#[test]
fn sessions_submit_validated_actions_and_read_their_outcome() {
    let fixture = Fixture::new();
    let session = fixture.session();
    assert!(submit(&fixture.app, "", "x", &json!([{"domain": "settings", "kind": "openSettings"}]), false).is_err());
    assert!(submit(&fixture.app, &session, "x", &json!([]), false).is_err());
    // A draft terminal has no stored row; its request is still accepted, without a name.
    let draft = submit(&fixture.app, "eph-draft", "x", &json!([{"domain": "settings", "kind": "openSettings"}]), false).unwrap();
    let saved = fixture.command("assist_get", json!({"id": draft["id"]})).unwrap();
    assert_eq!(saved["source"], json!({"sessionId": "eph-draft", "sessionName": "", "agent": null}));
    let submitted = submit(&fixture.app, &session, "Open the terminal settings", &json!([{"domain": "settings", "kind": "openSettings", "page": "terminal"}]), false).unwrap();
    assert_eq!(submitted["accepted"], true);
    assert_eq!(submitted["settled"], false);
    let id = submitted["id"].as_str().unwrap();
    let saved = fixture.command("assist_get", json!({"id": id})).unwrap();
    assert_eq!(saved["source"]["sessionName"], "Planner");
    assert_eq!(saved["summary"], "Open the terminal settings");
    // The session view lists only its own requests that still wait for the user.
    let waiting = |session: &str| fixture.command("assist_pending", json!({"sessionId": session})).unwrap()
        .as_array().unwrap().iter().map(|plan| plan["id"].as_str().unwrap().to_string()).collect::<Vec<_>>();
    assert_eq!(waiting(&session), vec![id.to_string()]);
    assert_eq!(waiting("eph-draft"), vec![draft["id"].as_str().unwrap().to_string()]);
    fixture.command("assist_mark", json!({"id": id, "index": 0, "status": "dismissed"})).unwrap();
    assert!(waiting(&session).is_empty());
    let done = outcome(&fixture.app, id).unwrap();
    assert_eq!(done["settled"], true);
    assert_eq!(done["actions"][0]["status"], "dismissed");
}

#[test]
fn one_confirmation_creates_renames_moves_and_sorts() {
    let fixture = Fixture::new();
    let (project, sessions) = fixture.course();
    let plan = fixture.submit(json!([
        {"kind": "createGroup", "projectId": "Course", "name": "Lessons", "as": "lessons"},
        {"kind": "rename", "id": sessions[0], "name": "Lesson 10"},
        {"kind": "rename", "id": sessions[1], "name": "Lesson 2"},
        {"kind": "move", "id": "Lesson 10", "groupId": "$lessons"},
        {"kind": "move", "id": &sessions[1][..8], "groupId": "$lessons"},
        {"kind": "sort", "groupId": "$lessons", "by": "name"},
    ]));
    assert_eq!(plan["actions"][3]["to"], "Course / Lessons");
    assert!(plan["actions"].as_array().unwrap().iter().all(|a| a["backend"] == true));
    let applied = fixture.run_all(&plan, &[0, 1, 2, 3, 4, 5]);
    assert_eq!(statuses(&applied), ["done"; 6], "{applied}");
    let tree = fixture.tree();
    let group = tree.groups.iter().find(|g| g.name == "Lessons").unwrap();
    assert_eq!(group.project_id, project);
    assert_eq!(applied["actions"][0]["createdId"], group.id.as_str());
    // The stored plan names the real group once it exists.
    assert_eq!(applied["actions"][5]["groupId"], group.id.as_str());
    let mut inside = tree.sessions.iter().filter(|s| s.group_id.as_deref() == Some(group.id.as_str())).collect::<Vec<_>>();
    inside.sort_by_key(|s| s.sort_order);
    assert_eq!(inside.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Lesson 2", "Lesson 10"]);
    let status = outcome(&fixture.app, applied["id"].as_str().unwrap()).unwrap();
    assert_eq!(status["settled"], true);
    assert_eq!(status["actions"][0]["as"], "lessons");
    assert!(fixture.command("assist_run", json!({"id": plan["id"], "indices": [0], "confirmed": true})).is_err(), "an action runs only once");
}

#[test]
fn references_wait_for_their_creator_and_fail_with_it() {
    let fixture = Fixture::new();
    let (_, sessions) = fixture.course();
    let plan = fixture.submit(json!([
        {"kind": "createGroup", "projectId": "Course", "name": "Lessons", "as": "lessons"},
        {"kind": "move", "id": sessions[0], "groupId": "$lessons"},
        {"domain": "projects", "kind": "newSession", "projectId": "Course", "groupId": "$lessons"},
    ]));
    // A change confirmed before the item it needs exists is refused and stays pending.
    assert!(fixture.command("assist_run", json!({"id": plan["id"], "index": 1, "confirmed": true})).unwrap_err().contains("earlier"));
    assert_eq!(statuses(&fixture.command("assist_get", json!({"id": plan["id"]})).unwrap()), ["pending", "pending", "pending"]);
    // Skipping the group strands everything that needed it.
    let skipped = fixture.command("assist_mark", json!({"id": plan["id"], "index": 0, "status": "dismissed"})).unwrap();
    assert_eq!(statuses(&skipped), ["dismissed", "failed", "failed"]);
    assert!(skipped["actions"][1]["error"].as_str().unwrap().contains("depends on"));
    assert!(fixture.tree().groups.is_empty());

    // Once the group exists, a window action reads its real ID from the plan.
    let plan = fixture.submit(json!([
        {"kind": "createGroup", "projectId": "Course", "name": "Lessons", "as": "lessons"},
        {"domain": "projects", "kind": "newSession", "projectId": "Course", "groupId": "$lessons"},
    ]));
    let done = fixture.run_all(&plan, &[0]);
    assert_eq!(done["actions"][1]["groupId"], done["actions"][0]["createdId"]);
    assert_eq!(done["actions"][1]["status"], "pending");
}

#[test]
fn ambiguous_names_and_cycles_are_reported() {
    let fixture = Fixture::new();
    let (project, sessions) = fixture.course();
    repo::create_session(&fixture.app.db().conn.lock().unwrap(), &project, None, "Notes", SessionKind::Terminal, None, None, None, None, None).unwrap();
    let refused = fixture.submit(json!([
        {"kind": "rename", "id": "Notes", "name": "x"},
        {"kind": "move", "id": sessions[0], "parentSessionId": sessions[1]},
        {"kind": "move", "id": sessions[1], "parentSessionId": sessions[0]},
    ]));
    assert_eq!(refused["problems"], json!([
        {"index": 0, "domain": "projects", "kind": "rename", "field": "id", "reason": "ambiguous"},
        {"index": 2, "domain": "projects", "kind": "move", "field": "parentSessionId", "reason": "cycle"},
    ]));
}

#[test]
fn sorting_by_given_order_keeps_unlisted_items_after() {
    let fixture = Fixture::new();
    let (project, sessions) = fixture.course();
    let plan = fixture.submit(json!([{"kind": "sort", "target": project, "order": [sessions[2]]}]));
    fixture.run_all(&plan, &[0]);
    let mut root = fixture.tree().sessions.into_iter().filter(|s| s.project_id == project).collect::<Vec<_>>();
    root.sort_by_key(|s| s.sort_order);
    assert_eq!(root.iter().map(|s| s.id.as_str()).collect::<Vec<_>>(), [sessions[2].as_str(), &sessions[0], &sessions[1]]);
}

#[test]
fn skipping_a_batch_runs_none_of_it() {
    let fixture = Fixture::new();
    let (project, sessions) = fixture.course();
    let plan = fixture.submit(json!([{"kind": "archiveSession", "id": sessions[2]}, {"kind": "rename", "id": sessions[0], "name": "x"}]));
    let skipped = fixture.command("assist_mark", json!({"id": plan["id"], "indices": [0, 1], "status": "dismissed"})).unwrap();
    assert_eq!(statuses(&skipped), ["dismissed", "dismissed"]);
    assert!(fixture.command("assist_run", json!({"id": plan["id"], "indices": [0, 1], "confirmed": true})).is_err());
    assert!(fixture.command("assist_mark", json!({"id": plan["id"], "indices": [0, 1], "status": "done"})).is_err(), "window actions are recorded one at a time");
    assert_eq!(fixture.tree().sessions.iter().filter(|s| s.project_id == project && s.name != "x").count(), 3);
}

#[test]
fn list_shows_the_callers_project() {
    let fixture = Fixture::new();
    let (project, sessions) = fixture.course();
    let listed = list(&fixture.app, None, &sessions[0]).unwrap();
    assert_eq!(listed["project"]["id"], project.as_str());
    assert_eq!(listed["sessions"].as_array().unwrap().len(), 3);
    assert_eq!(listed["sessions"][0]["kind"], "claude");
    assert!(list(&fixture.app, Some("Nowhere"), "").is_err());
}

#[test]
fn no_confirm_runs_host_actions_immediately_with_references() {
    let fixture = Fixture::new();
    let (project, sessions) = fixture.course();
    let caller = fixture.session();
    let submitted = submit(&fixture.app, &caller, "Group lessons", &json!([
        {"kind": "createGroup", "projectId": "Course", "name": "Lessons", "as": "lessons"},
        {"kind": "rename", "id": sessions[0], "name": "Lesson 10"},
        {"kind": "rename", "id": sessions[1], "name": "Lesson 2"},
        {"kind": "move", "id": "Lesson 10", "groupId": "$lessons"},
        {"kind": "move", "id": &sessions[1][..8], "groupId": "$lessons"},
        {"kind": "sort", "groupId": "$lessons", "by": "name"},
    ]), true).unwrap();
    assert_eq!(submitted["accepted"], true);
    assert_eq!(submitted["settled"], true);
    assert!(submitted["actions"].as_array().unwrap().iter().all(|a| a["status"] == "done"));
    assert!(submitted["actions"][0]["createdId"].is_string());
    assert_eq!(fixture.command("assist_pending", json!({"sessionId": caller})).unwrap(), json!([]));
    let tree = fixture.tree();
    let group = tree.groups.iter().find(|g| g.name == "Lessons").unwrap();
    assert_eq!(group.project_id, project);
    let mut inside = tree.sessions.iter().filter(|s| s.group_id.as_deref() == Some(group.id.as_str())).collect::<Vec<_>>();
    inside.sort_by_key(|s| s.sort_order);
    assert_eq!(inside.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Lesson 2", "Lesson 10"]);
}

#[test]
fn no_confirm_still_refuses_invalid_plans_without_side_effects() {
    let fixture = Fixture::new();
    let collection = fixture.local("create_virtual_project", json!({"name": "Clients"})).unwrap();
    let refused = fixture.submit_with(json!([
        {"kind": "rename", "id": collection["id"], "name": "Office"},
        {"kind": "rename", "id": "missing", "name": "x"},
    ]), true);
    assert_eq!(reasons(&refused), ["unknownItem"]);
    assert_eq!(fixture.name_of(&collection["id"]), "Clients");
}

#[test]
fn no_confirm_leaves_multi_choice_import_and_dependents_pending() {
    let fixture = Fixture::new();
    let parent_a = fixture.dir.join("a");
    let parent_b = fixture.dir.join("b");
    let anchor_a = parent_a.join("anchor-a");
    let anchor_b = parent_b.join("anchor-b");
    let dup_a = parent_a.join("shared-proj");
    let dup_b = parent_b.join("shared-proj");
    for d in [&anchor_a, &anchor_b, &dup_a, &dup_b] { std::fs::create_dir_all(d).unwrap(); }
    // Import sibling anchor projects so `search` discovers both parent_a and parent_b.
    fixture.local("import_project", json!({"rootPath": anchor_a})).unwrap();
    fixture.local("import_project", json!({"rootPath": anchor_b})).unwrap();
    let plan = fixture.submit_with(json!([
        {"kind": "importProject", "name": "shared-proj", "as": "shared"},
        {"kind": "createGroup", "projectId": "$shared", "name": "Docs"},
    ]), true);
    assert_eq!(plan["noConfirm"], true);
    assert_eq!(statuses(&plan), ["pending", "pending"]);
    assert_eq!(plan["actions"][0]["candidates"].as_array().unwrap().len(), 2);
}

#[test]
fn no_confirm_window_actions_claim_once_and_mark_done() {
    let fixture = Fixture::new();
    let (_, sessions) = fixture.course();
    let caller = fixture.session();
    let submitted = submit(&fixture.app, &caller, "Group and open", &json!([
        {"kind": "createGroup", "projectId": "Course", "name": "Lessons", "as": "lessons"},
        {"domain": "projects", "kind": "openSession", "sessionId": sessions[0]},
    ]), true).unwrap();
    assert_eq!(submitted["accepted"], true);
    assert_eq!(submitted["settled"], false);
    assert_eq!(submitted["actions"][0]["status"], "done");
    assert_eq!(submitted["actions"][1]["status"], "pending");
    let id = submitted["id"].as_str().unwrap();

    // First client claims the window action; a second client sees it already claimed.
    let first = fixture.command("assist_claim", json!({"id": id, "index": 1})).unwrap();
    assert_eq!(first["claimed"], true);
    assert_eq!(first["plan"]["actions"][1]["status"], "running");
    let second = fixture.command("assist_claim", json!({"id": id, "index": 1})).unwrap();
    assert_eq!(second["claimed"], false);

    // Marking a running window action done settles the plan.
    let marked = fixture.command("assist_mark", json!({"id": id, "index": 1, "status": "done"})).unwrap();
    assert_eq!(marked["actions"][1]["status"], "done");
    assert_eq!(outcome(&fixture.app, id).unwrap()["settled"], true);

    // Regular plans without noConfirm cannot be claimed.
    let normal = fixture.submit(json!([{"domain": "settings", "kind": "openSettings", "page": "terminal"}]));
    assert!(fixture.command("assist_claim", json!({"id": normal["id"], "index": 0})).unwrap_err().contains("Confirm"));
}

#[test]
fn kill_process_validates_target_and_running_state() {
    let _state_guard = crate::session_state::test_lock();
    let fixture = Fixture::new();
    let (project, sessions) = fixture.course();
    let browser = {
        let conn = fixture.app.db().conn.lock().unwrap();
        repo::create_session(&conn, &project, None, "Docs", SessionKind::Browser, None, None, None, None, None).unwrap().id
    };
    let refused = fixture.submit(json!([
        {"kind": "killProcess", "id": project},
        {"kind": "killProcess", "id": browser},
        {"kind": "killProcess", "id": sessions[0]},
    ]));
    assert_eq!(reasons(&refused), ["wrongKind", "wrongKind", "notRunning"]);

    fixture.start_pty(&sessions[0]);
    // Killing twice in one request fails on the second action because the in-memory tree marks it stopped.
    let duplicate = fixture.submit(json!([
        {"kind": "killProcess", "id": sessions[0]},
        {"kind": "killProcess", "sessionId": sessions[0]},
    ]));
    assert_eq!(reasons(&duplicate), ["notRunning"]);

    // Killing keeps the session in the sidebar, so archiving it right after validates cleanly.
    let chained = fixture.submit(json!([
        {"kind": "killProcess", "id": sessions[0]},
        {"kind": "archiveSession", "id": sessions[0]},
    ]));
    assert_eq!(chained["actions"][0]["kind"], "killProcess");
    assert_eq!(chained["actions"][0]["backend"], true);
    assert_eq!(chained["actions"][0]["nodeName"], "Lesson 10 make the Taiwan edition");
    assert_eq!(chained["actions"][1]["kind"], "archiveSession");
}

#[test]
fn kill_process_stops_running_pty_and_reports_killed_sessions() {
    let _state_guard = crate::session_state::test_lock();
    let fixture = Fixture::new();
    let (_, sessions) = fixture.course();
    fixture.start_pty(&sessions[0]);
    fixture.start_pty(&sessions[1]);

    // `vapp session list` exposes live status so agents can see which sessions are running.
    let listed = list(&fixture.app, Some("Course"), "").unwrap();
    let entries = listed["sessions"].as_array().unwrap();
    assert_eq!(entries.iter().find(|s| s["id"] == sessions[0]).unwrap()["alive"], true);
    assert_eq!(entries.iter().find(|s| s["id"] == sessions[2]).unwrap()["alive"], false);

    let changed_events = Arc::new(Mutex::new(Vec::<Value>::new()));
    let changed_sink = Arc::clone(&changed_events);
    let _changed_listener = fixture.app.listen(CHANGED_EVENT, move |payload| {
        changed_sink.lock().unwrap().push(serde_json::from_str(payload).unwrap());
    });
    let killed_events = Arc::new(Mutex::new(Vec::<Value>::new()));
    let killed_sink = Arc::clone(&killed_events);
    let _killed_listener = fixture.app.listen(&format!("pty://killed/{}", sessions[0]), move |payload| {
        killed_sink.lock().unwrap().push(serde_json::from_str(payload).unwrap());
    });

    // Default flow waits for confirmation before killing.
    let plan = fixture.submit(json!([
        {"kind": "killProcess", "id": sessions[0]},
        {"domain": "settings", "kind": "openSettings", "page": "terminal"},
    ]));
    assert!(fixture.app.pty().is_running(&sessions[0]));
    let done = fixture.run_all(&plan, &[0]);
    assert_eq!(done["actions"][0]["status"], "done");
    assert!(!fixture.app.pty().is_running(&sessions[0]));
    let deadline = std::time::Instant::now() + std::time::Duration::from_secs(3);
    while killed_events.lock().unwrap().is_empty() && std::time::Instant::now() < deadline {
        std::thread::sleep(std::time::Duration::from_millis(20));
    }
    let killed = killed_events.lock().unwrap();
    assert_eq!(killed.len(), 1);
    assert_eq!(killed[0]["source"], ASSIST_SOURCE);
    assert_eq!(killed[0]["reason"], "close");
    assert_eq!(changed_events.lock().unwrap().last().unwrap()["killedSessions"], json!([sessions[0]]));

    // Subsequent decisions on other actions of the same plan do not re-emit previously killed sessions.
    fixture.command("assist_mark", json!({"id": plan["id"], "index": 1, "status": "dismissed"})).unwrap();
    assert!(changed_events.lock().unwrap().last().unwrap()["killedSessions"].is_null());

    // `--yes` (`no_confirm`) terminates immediately and emits killedSessions.
    let immediate = submit(&fixture.app, &fixture.session(), "Stop session", &json!([{"kind": "killProcess", "id": sessions[1]}]), true).unwrap();
    assert_eq!(immediate["settled"], true);
    assert_eq!(immediate["actions"][0]["status"], "done");
    assert!(!fixture.app.pty().is_running(&sessions[1]));
    assert_eq!(changed_events.lock().unwrap().last().unwrap()["killedSessions"], json!([sessions[1]]));
}

#[test]
fn bind_orchestration_validates_binds_extends_and_supports_antigravity_first_class() {
    let _state_guard = crate::session_state::test_lock();
    let fixture = Fixture::new();
    let (project, agy_plan, agy_exec1, agy_exec2, claude_exec, tui_session, term_session) = {
        let conn = fixture.app.db().conn.lock().unwrap();
        let orch_dir = fixture.dir.join("Orchestration");
        std::fs::create_dir_all(&orch_dir).unwrap();
        let project = repo::import_project(&conn, orch_dir.to_str().unwrap()).unwrap().id;
        let create_chat = |name: &str, kind: SessionKind| {
            let s = repo::create_session(&conn, &project, None, name, kind, None, Some("/tmp"), None, None, None).unwrap();
            conn.execute("UPDATE sessions SET engine = 'chat' WHERE id = ?1", [&s.id]).unwrap();
            s.id
        };
        let agy_plan = create_chat("Agy Planner", SessionKind::Antigravity);
        let agy_exec1 = create_chat("Agy Exec 1", SessionKind::Antigravity);
        let agy_exec2 = create_chat("Agy Exec 2", SessionKind::Antigravity);
        let claude_exec = create_chat("Claude Exec", SessionKind::Claude);
        let tui_session = repo::create_session(&conn, &project, None, "TUI Codex", SessionKind::Codex, None, Some("/tmp"), None, None, None).unwrap().id;
        let term_session = repo::create_session(&conn, &project, None, "Shell", SessionKind::Terminal, None, Some("/tmp"), None, None, None).unwrap().id;
        (project, agy_plan, agy_exec1, agy_exec2, claude_exec, tui_session, term_session)
    };

    // Validation rejects TUI/terminal sessions, self as executor, and invalid worktree modes.
    let refused = submit(
        &fixture.app,
        &agy_plan,
        "Invalid binds",
        &json!([
            {"kind": "bindOrchestration", "plannerId": tui_session, "executorIds": [agy_exec1]},
            {"kind": "bindOrchestration", "plannerId": agy_plan, "executorIds": [term_session]},
            {"kind": "bindOrchestration", "plannerId": "self", "executorIds": [agy_plan]},
            {"kind": "bindOrchestration", "plannerId": agy_plan, "executorIds": [], "worktreeMode": "shared"},
        ]),
        false,
    ).unwrap();
    assert_eq!(reasons(&refused), ["wrongKind", "wrongKind", "invalid", "invalid"]);

    // Planner binds itself (omitted plannerId -> caller) with 0 executors via `--yes` (`no_confirm`).
    // Because the caller is the planner and `autoRun` is true, binding succeeds without queuing a redundant self-notification.
    let initial = submit(
        &fixture.app,
        &agy_plan,
        "Set current session as orchestration planner",
        &json!([{"kind": "bindOrchestration", "executorIds": [], "reviewEnabled": false}]),
        true,
    ).unwrap();
    assert_eq!(initial["accepted"], true);
    assert_eq!(initial["settled"], true);
    assert_eq!(initial["actions"][0]["status"], "done");
    assert_eq!(initial["actions"][0]["workflowState"], "planning");
    assert_eq!(initial["actions"][0]["delivery"], "recorded");
    let root_workflow_id = initial["actions"][0]["workflowId"].as_str().unwrap().to_string();

    // Extending an extendable planner workflow via confirmation card (Mode B) binds multiple executors,
    // reparents them under the planner, and chains cleanly with `sort` on the planner in one request.
    let extend_plan = submit(
        &fixture.app,
        &agy_plan,
        "Add two execution sessions and sort",
        &json!([
            {"kind": "bindOrchestration", "plannerId": "self", "executorIds": [agy_exec2, agy_exec1], "reparentExecutors": true, "notifyPlanner": false},
            {"kind": "sort", "parentSessionId": agy_plan, "by": "name"},
        ]),
        false,
    ).unwrap();
    assert_eq!(extend_plan["accepted"], true);
    let stored = fixture.command("assist_get", json!({"id": extend_plan["id"]})).unwrap();
    assert_eq!(stored["actions"][0]["mode"], "extend");
    assert_eq!(stored["actions"][0]["plannerName"], "Agy Planner");
    assert_eq!(stored["actions"][0]["executorNames"], json!(["Agy Exec 2", "Agy Exec 1"]));

    let executed = fixture.run_all(&stored, &[0, 1]);
    assert_eq!(statuses(&executed), ["done", "done"]);
    let out = outcome(&fixture.app, stored["id"].as_str().unwrap()).unwrap();
    assert_eq!(out["actions"][0]["workflowId"], root_workflow_id);
    assert_eq!(out["actions"][0]["tasks"].as_array().unwrap().len(), 2);

    // Reparenting moved both executors under the planner, and workflow_wait was synced for both.
    let tree = fixture.tree();
    let e1 = tree.sessions.iter().find(|s| s.id == agy_exec1).unwrap();
    let e2 = tree.sessions.iter().find(|s| s.id == agy_exec2).unwrap();
    assert_eq!(e1.parent_session_id.as_deref(), Some(agy_plan.as_str()));
    assert_eq!(e2.parent_session_id.as_deref(), Some(agy_plan.as_str()));
    assert!(e1.sort_order < e2.sort_order, "chained sort ordered Agy Exec 1 before Agy Exec 2");
    let states = crate::session_state::snapshot();
    assert_eq!(states[&agy_exec1].workflow_wait.as_deref(), Some("exec_standby"));
    assert_eq!(states[&agy_exec2].workflow_wait.as_deref(), Some("exec_standby"));

    // An executor already bound to an active workflow is rejected with `conflict`.
    let conflict = submit(
        &fixture.app,
        &claude_exec,
        "Conflict bind",
        &json!([{"kind": "bindOrchestration", "plannerId": claude_exec, "executorIds": [agy_exec1]}]),
        true,
    ).unwrap();
    assert_eq!(reasons(&conflict), ["conflict"]);

    // Another session binding a different planner notifies that planner via the live chat peer.
    let other_plan = {
        let conn = fixture.app.db().conn.lock().unwrap();
        let s = repo::create_session(&conn, &project, None, "Other Planner", SessionKind::Claude, None, Some("/tmp"), None, None, None).unwrap();
        conn.execute("UPDATE sessions SET engine = 'chat' WHERE id = ?1", [&s.id]).unwrap();
        s.id
    };
    crate::agent::chat::engine::attach_inert_peer(&fixture.app, &other_plan);
    let cross = submit(
        &fixture.app,
        &agy_plan,
        "Bind another planner",
        &json!([{"kind": "bindOrchestration", "plannerId": other_plan, "executorIds": [claude_exec]}]),
        true,
    ).unwrap();
    assert_eq!(cross["settled"], true);
    assert_eq!(cross["actions"][0]["status"], "done");
    assert_eq!(cross["actions"][0]["delivery"], "sent");

    // Chaining `newSession` (`"as": "w1"`) + `bindOrchestration` (`"executorIds": ["$w1"]`) in a single
    // `vapp do --yes` creates a clean chat execution session and appends it to the active workflow atomically.
    {
        let conn = fixture.app.db().conn.lock().unwrap();
        repo::set_app_settings(&conn, &std::collections::HashMap::from([(
            "vlx-settings".into(),
            json!({"agentDefaults": {"antigravity": {"path": "/nonexistent/agy"}}}).to_string(),
        )])).unwrap();
    }
    let chained = submit(
        &fixture.app,
        &agy_plan,
        "Create and bind wave worker",
        &json!([
            {"kind": "newSession", "projectId": "self", "parentSessionId": "self", "sessionKind": "antigravity", "engine": "chat", "name": "Wave Worker 3", "as": "w3"},
            {"kind": "bindOrchestration", "plannerId": "self", "executorIds": ["$w3"], "notifyPlanner": false},
        ]),
        true,
    ).unwrap();
    assert_eq!(chained["accepted"], true);
    assert_eq!(chained["settled"], true);
    assert_eq!(chained["actions"][0]["status"], "done");
    let created_worker = chained["actions"][0]["createdId"].as_str().unwrap();
    assert_eq!(chained["actions"][1]["status"], "done");
    assert_eq!(chained["actions"][1]["workflowId"], root_workflow_id);
    assert_eq!(chained["actions"][1]["tasks"].as_array().unwrap().len(), 3);
    assert_eq!(chained["actions"][1]["tasks"][2]["run"]["executorId"], created_worker);

    crate::agent::chat::engine::stop_all_test_peers(&fixture.app);
}

#[test]
fn new_session_creates_ai_and_terminal_sessions_directly_on_host() {
    let fixture = Fixture::new();
    let repo_a = fixture.dir.join("repo-a");
    let repo_b = fixture.dir.join("repo-b");
    std::fs::create_dir_all(&repo_a).unwrap();
    std::fs::create_dir_all(&repo_b).unwrap();
    let proj_a = fixture.local("import_project", json!({"rootPath": repo_a})).unwrap()["id"].as_str().unwrap().to_string();
    let proj_b = fixture.local("import_project", json!({"rootPath": repo_b})).unwrap()["id"].as_str().unwrap().to_string();
    let group_a = fixture.local("create_group", json!({"projectId": proj_a, "name": "0.3.10"})).unwrap()["id"].as_str().unwrap().to_string();
    let _group_b = fixture.local("create_group", json!({"projectId": proj_b, "name": "0.3.10"})).unwrap()["id"].as_str().unwrap().to_string();

    // Point Antigravity and Claude to non-existent executables so chat_start fails fast without spawning real CLIs,
    // while create_agent_session still persists the session and queues the first message in `chat_submissions`.
    let caller = {
        let conn = fixture.app.db().conn.lock().unwrap();
        crate::db::system_collections::ensure(&conn).unwrap();
        repo::set_app_settings(&conn, &std::collections::HashMap::from([(
            "vlx-settings".into(),
            json!({"agentDefaults": {
                "antigravity": {"path": "/nonexistent/agy"},
                "claude": {"path": "/nonexistent/claude"},
                "opencode": {"path": "/nonexistent/opencode"},
            }}).to_string(),
        )])).unwrap();
        repo::create_session(&conn, &proj_a, Some(&group_a), "Caller Agy", SessionKind::Antigravity, None, None, None, None, None).unwrap().id
    };

    // Validation catches unsupported prompts, invalid permissions, non-git worktrees, and terminal-only mismatches.
    let refused = submit(
        &fixture.app,
        &caller,
        "Invalid new sessions",
        &json!([
            {"kind": "newSession", "projectId": proj_a, "sessionKind": "terminal", "prompt": "hi"},
            {"kind": "newSession", "projectId": proj_a, "sessionKind": "kiro", "prompt": "hi"},
            {"kind": "newSession", "projectId": proj_a, "sessionKind": "antigravity", "engine": "tui", "prompt": "hi"},
            {"kind": "newSession", "projectId": proj_a, "sessionKind": "antigravity", "permissionMode": "bogus"},
            {"kind": "newSession", "projectId": proj_a, "sessionKind": "pi", "permissionMode": "default"},
            {"kind": "newSession", "projectId": proj_a, "sessionKind": "antigravity", "worktree": true},
            {"kind": "newSession", "projectId": crate::db::system_collections::CHAT, "sessionKind": "terminal"},
        ]),
        false,
    ).unwrap();
    assert_eq!(reasons(&refused), ["unsupported", "unsupported", "unsupported", "invalid", "unsupported", "notRepository", "invalid"]);

    // `--yes` with `"sessionKind": "self"` creates an Antigravity session in the target group even when
    // another project also has a group named `"0.3.10"`, saves model/effort/permissions, and queues the prompt.
    let created = submit(
        &fixture.app,
        &caller,
        "Create Antigravity task session",
        &json!([
            {
                "kind": "newSession",
                "projectId": "repo-a",
                "groupId": "0.3.10",
                "sessionKind": "self",
                "title": "macOS permissions",
                "model": "neon",
                "effort": "high",
                "permissionMode": "acceptEdits",
                "prompt": "Add camera entitlement",
                "as": "task1",
            },
            {
                "kind": "rename",
                "id": "$task1",
                "name": "macOS TCC permissions",
            },
        ]),
        true,
    ).unwrap();
    assert_eq!(created["accepted"], true, "{created}");
    assert_eq!(created["settled"], true, "{created}");
    assert_eq!(created["actions"][0]["status"], "done");
    assert_eq!(created["actions"][1]["status"], "done");
    let agy_id = created["actions"][0]["createdId"].as_str().unwrap().to_string();

    let agy = {
        let conn = fixture.app.db().conn.lock().unwrap();
        let session = repo::get_session(&conn, &agy_id).unwrap().unwrap();
        let saved_req: String = conn.query_row(
            "SELECT request FROM agent_session_creations WHERE session_id=?1",
            [&agy_id],
            |r| r.get(0),
        ).unwrap();
        assert!(saved_req.contains("Add camera entitlement"), "saved creation request: {saved_req}");
        session
    };
    assert_eq!(agy.project_id, proj_a);
    assert_eq!(agy.group_id.as_deref(), Some(group_a.as_str()));
    assert_eq!(agy.kind, SessionKind::Antigravity);
    assert_eq!(agy.engine, "chat");
    assert_eq!(agy.name, "macOS TCC permissions");
    assert_eq!(agy.permission_mode.as_deref(), Some("acceptEdits"));
    assert_eq!(agy.collaboration_mode.as_deref(), Some("accept-edits"));
    let selection = crate::agent::session_settings::resolve(&fixture.app, &agy).unwrap();
    assert_eq!(selection.model.as_deref(), Some("neon"));
    assert_eq!(selection.effort.as_deref(), Some("high"));

    // Chat-capable agents whose default engine is TUI (like OpenCode) default to `chat` when given a prompt.
    let opencode = submit(
        &fixture.app,
        &caller,
        "Create OpenCode task session",
        &json!([{"kind": "newSession", "projectId": proj_a, "sessionKind": "opencode", "prompt": "Audit deps"}]),
        true,
    ).unwrap();
    assert_eq!(opencode["actions"][0]["status"], "done");
    let oc_id = opencode["actions"][0]["createdId"].as_str().unwrap();
    let oc = repo::get_session(&fixture.app.db().conn.lock().unwrap(), oc_id).unwrap().unwrap();
    assert_eq!(oc.kind, SessionKind::Opencode);
    assert_eq!(oc.engine, "chat");

    // Confirmation-card flow chains `createGroup` -> `newSession` (terminal) -> `openSession` with `$name` references.
    let chained = submit(
        &fixture.app,
        &caller,
        "Create group, terminal and open",
        &json!([
            {"kind": "createGroup", "projectId": proj_a, "name": "Ops", "as": "ops"},
            {"kind": "newSession", "projectId": proj_a, "groupId": "$ops", "sessionKind": "terminal", "name": "Build Shell", "as": "shell"},
            {"kind": "openSession", "sessionId": "$shell"},
        ]),
        false,
    ).unwrap();
    assert_eq!(chained["accepted"], true);
    let stored = fixture.command("assist_get", json!({"id": chained["id"]})).unwrap();
    assert_eq!(stored["actions"][1]["backend"], true);
    let applied = fixture.run_all(&stored, &[0, 1]);
    assert_eq!(statuses(&applied), ["done", "done", "pending"]);
    let term_id = applied["actions"][1]["createdId"].as_str().unwrap();
    assert_eq!(applied["actions"][2]["sessionId"], term_id);
    let term = repo::get_session(&fixture.app.db().conn.lock().unwrap(), term_id).unwrap().unwrap();
    assert_eq!(term.kind, SessionKind::Terminal);
    assert_eq!(term.name, "Build Shell");
    assert_eq!(term.group_id.as_deref(), applied["actions"][0]["createdId"].as_str());
    crate::agent::chat::engine::stop_all_test_peers(&fixture.app);
}

#[test]
fn legacy_assist_plans_migrate_open_session_index_and_skip_settled_rows() {
    let dir = std::env::temp_dir().join(format!("vlx-assist-migrate-{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&dir).unwrap();
    let db_path = dir.join("legacy.db");
    {
        let raw = rusqlite::Connection::open(&db_path).unwrap();
        raw.execute_batch(
            "CREATE TABLE assist_plans (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, value TEXT NOT NULL);",
        ).unwrap();
        let open_plan = json!({
            "id": "plan-open",
            "createdAt": 10,
            "summary": "Waiting request",
            "source": {"sessionId": "s-target", "sessionName": "Target", "agent": "antigravity"},
            "actions": [{"domain": "settings", "kind": "openSettings", "page": "terminal", "status": "pending", "backend": false}],
        });
        let settled_plan = json!({
            "id": "plan-done",
            "createdAt": 9,
            "summary": "Completed request",
            "source": {"sessionId": "s-target", "sessionName": "Target", "agent": "antigravity"},
            "actions": [{"domain": "settings", "kind": "openSettings", "page": "terminal", "status": "done", "backend": false}],
        });
        raw.execute("INSERT INTO assist_plans(id, created_at, value) VALUES(?1, ?2, ?3)", rusqlite::params!["plan-open", 10, open_plan.to_string()]).unwrap();
        raw.execute("INSERT INTO assist_plans(id, created_at, value) VALUES(?1, ?2, ?3)", rusqlite::params!["plan-done", 9, settled_plan.to_string()]).unwrap();
    }

    let db = crate::db::Db::open(&db_path).unwrap();
    let host = Arc::new(HeadlessHost::new(dir.clone(), db));
    let app = AppCtx::Headless(host);
    {
        let conn = app.db().conn.lock().unwrap();
        let explain: String = conn
            .query_row(
                "EXPLAIN QUERY PLAN SELECT value FROM assist_plans WHERE has_open = 1 AND session_id = ?1 ORDER BY created_at, rowid",
                ["s-target"],
                |r| r.get(3),
            )
            .unwrap();
        assert!(explain.contains("idx_assist_plans_open_session"), "expected index scan, got: {explain}");
    }

    let waiting = dispatch(&app, "assist_pending", &json!({"sessionId": "s-target"}), CallOrigin::Local).unwrap();
    assert_eq!(waiting.as_array().unwrap().len(), 1);
    assert_eq!(waiting[0]["id"], "plan-open");
    assert_eq!(dispatch(&app, "assist_pending", &json!({"sessionId": "s-other"}), CallOrigin::Local).unwrap(), json!([]));

    dispatch(&app, "assist_mark", &json!({"id": "plan-open", "index": 0, "status": "dismissed"}), CallOrigin::Local).unwrap();
    assert_eq!(dispatch(&app, "assist_pending", &json!({"sessionId": "s-target"}), CallOrigin::Local).unwrap(), json!([]));
    let has_open: i64 = app.db().conn.lock().unwrap()
        .query_row("SELECT has_open FROM assist_plans WHERE id = 'plan-open'", [], |r| r.get(0))
        .unwrap();
    assert_eq!(has_open, 0);

    drop(app);
    let _ = std::fs::remove_dir_all(&dir);
}
