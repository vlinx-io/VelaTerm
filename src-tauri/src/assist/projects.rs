//! Projects, collections, groups and sessions in the left sidebar tree.
//!
//! Sidebar changes are checked in order on one copy of the tree (`tree.rs`), so a request can create a
//! group and move sessions into it, then sort them. Items are named by ID, an ID prefix, a unique exact
//! name, or a `$name` given to an item created earlier in the request.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use serde_json::{json, Value};
use super::tree::{self, Kind, Model};
use super::{path, text, AppCtx, CallOrigin, Check, Domain, Problem, Result};

pub(super) const DOMAIN: Domain = Domain {
    id: "projects",
    guide: GUIDE,
    context,
    check: Check::Tree(validate),
    backend: &["importProject", "createCollection", "moveToCollection", "createGroup", "newSession", "rename", "move", "sort", "killProcess", "bindOrchestration", "archiveSession", "deleteNode"],
    run,
};

const GUIDE: &str = "Collections (sidebar folders of projects and groups, not on disk), projects (folders on disk), groups inside a project or collection, and sessions (terminals and agent conversations). Collections marked builtIn are fixed: they cannot be renamed, deleted or moved. Tasks and Chat hold sessions and groups; Projects and user collections hold projects, collections and groups only (place sessions inside a project or group).
Name an item by its full id, an id prefix of at least 6 characters, its exact name when that is unique, or \"$name\" for an item created earlier in the same request with \"as\": \"name\". The domain may be omitted for these actions.
Changes:
- {\"kind\":\"importProject\",\"path\":\"absolute or ~/ path\",\"collectionId\":\"collection\",\"as\":\"p1\"} or {\"kind\":\"importProject\",\"name\":\"folder name to look for\"}; use name when the user gives only a project name, and the user picks among the folders found.
- {\"kind\":\"createCollection\",\"name\":\"...\",\"parentId\":\"collection\",\"as\":\"c1\"}
- {\"kind\":\"moveToCollection\",\"projectId\":\"project or collection\",\"collectionId\":\"collection, or null for the top of Projects\"}
- {\"kind\":\"createGroup\",\"projectId\":\"project\",\"parentGroupId\":\"group\",\"name\":\"...\",\"as\":\"g1\"}
- {\"kind\":\"newSession\",\"projectId\":\"project or collection (or \\\"self\\\")\",\"groupId\":\"optional group\",\"parentSessionId\":\"optional parent session (or \\\"self\\\")\",\"sessionKind\":\"one of agentKinds or \\\"self\\\" (default terminal)\",\"name\":\"optional title\",\"prompt\":\"optional first task (chat-capable agents only)\",\"model\":\"optional model\",\"effort\":\"optional reasoning effort\",\"permissionMode\":\"optional permission mode\",\"engine\":\"chat or tui\",\"worktree\":false,\"worktreeName\":\"optional worktree name\",\"cwd\":\"optional absolute directory\",\"as\":\"s1\"}
  Creates the session directly on the host and returns its createdId. When prompt is provided on a chat-capable agent, the conversation engine starts and dispatches the task immediately (TUI-only agents and explicit engine:\"tui\" cannot receive prompt here).
- {\"kind\":\"rename\",\"id\":\"any item\",\"name\":\"...\"}
- {\"kind\":\"move\",\"id\":\"group or session\",\"groupId\":\"group, or null for the project root\",\"parentSessionId\":\"session (sessions only)\",\"projectId\":\"another project's root\",\"order\":1000}
  Omit groupId, parentSessionId and projectId to stay in place. Without order the item goes last.
- {\"kind\":\"sort\",\"groupId\":\"group\" or \"projectId\":\"project root\" or \"parentSessionId\":\"session\",\"by\":\"name\"}
  or {\"kind\":\"sort\",\"groupId\":\"...\",\"order\":[\"ids, first to last\"]}. by name orders numbers by value (2 before 10); sessions and subgroups are sorted separately; items left out of order keep their relative order after the listed ones.
- {\"kind\":\"killProcess\",\"id\":\"session\"} ends a running session's process (terminal or chat); saved conversation history and files are kept.
- {\"kind\":\"bindOrchestration\",\"plannerId\":\"session (omit or \\\"self\\\" for this session)\",\"executorIds\":[\"sessions\"],\"reviewEnabled\":false,\"splitTasks\":false,\"worktreeMode\":\"none or each\",\"reparentExecutors\":true,\"prompt\":\"optional task prompt\"}
  Binds existing chat sessions (or \"$name\" chat sessions created earlier in the same request) into a persistent Plan/Execute orchestration workflow, or appends execution sessions to an active workflow. Up to 12 execution tasks may be concurrently active at once; completed or stopped tasks release their slots so arbitrarily many waves can run under the same workflowId. Returns workflowId (and tasks when binding multiple executors).
- {\"kind\":\"archiveSession\",\"id\":\"session\"}
- {\"kind\":\"deleteNode\",\"id\":\"any item\"} removes it from the sidebar; files on disk are kept.
Opening a form or view (the user finishes it there):
- {\"kind\":\"createProject\",\"name\":\"new folder name\",\"parentDir\":\"...\",\"collectionId\":\"...\"} creates an empty folder and imports it.
- {\"kind\":\"cloneProject\",\"url\":\"git URL\",\"parentDir\":\"...\",\"folderName\":\"...\",\"branch\":\"...\"}
- {\"kind\":\"openSession\",\"sessionId\":\"...\"}
- {\"kind\":\"revealProject\",\"projectId\":\"...\"}";

const AGENT_KINDS: &[&str] = &["terminal", "claude", "codex", "opencode", "copilot", "cursor", "antigravity", "cline", "pi", "omp", "crush", "kimi", "kiro", "grok", "droid", "amp", "zoo", "zcode", "deepseek"];
/// Folders macOS guards with a privacy prompt; they are searched only when the user names a path inside them.
const PRIVATE_DIRS: &[&str] = &["Documents", "Desktop", "Downloads", "Library", "Pictures", "Movies", "Music", "Public", "Applications"];
const SKIPPED_DIRS: &[&str] = &["node_modules", "target", "build", "dist", "vendor", ".git"];
const PLACES: &[Kind] = &[Kind::Project, Kind::Collection];

/// Collections and projects. Groups and sessions are listed per project by `vapp session list`, so a
/// large tree does not crowd out the other areas.
fn context(app: &AppCtx, _origin: CallOrigin) -> Result<Value> {
    let (collections, projects) = tree::load(app)?.places();
    Ok(json!({"collections": collections, "projects": projects, "agentKinds": AGENT_KINDS,
        "note": "Run `vapp session list <project>` for a project's groups and sessions."}))
}

fn same_path(a: &str, b: &str) -> bool {
    let canonical = |p: &str| std::fs::canonicalize(p).unwrap_or_else(|_| PathBuf::from(p));
    canonical(a) == canonical(b)
}

/// Looks for folders with this name below the usual project locations, nearest and exact matches first.
fn search(model: &Model, name: &str) -> Vec<String> {
    let Some(home) = crate::host::home_dir() else { return Vec::new() };
    let needle = name.to_lowercase();
    let mut roots = Vec::new();
    // Folders that already hold imported projects are the most likely places for another one.
    for project in model.projects() {
        if let Some(parent) = Path::new(&project.path).parent() { roots.push((parent.to_path_buf(), 1)); }
    }
    for dir in ["Projects", "projects", "Code", "code", "src", "Developer", "dev", "work", "workspace", "repos", "git"] { roots.push((home.join(dir), 2)); }
    roots.push((home.clone(), 1));
    let (mut exact, mut partial, mut seen, mut budget) = (Vec::new(), Vec::new(), HashSet::new(), 20_000usize);
    fn walk(dir: &Path, depth: usize, home: &Path, needle: &str, out: (&mut Vec<String>, &mut Vec<String>), seen: &mut HashSet<PathBuf>, budget: &mut usize) {
        let Ok(entries) = std::fs::read_dir(dir) else { return };
        let (exact, partial) = out;
        let mut children = Vec::new();
        for entry in entries.flatten() {
            if *budget == 0 { return; }
            *budget -= 1;
            let name = entry.file_name().to_string_lossy().into_owned();
            if name.starts_with('.') || SKIPPED_DIRS.contains(&name.as_str()) || (dir == home && PRIVATE_DIRS.contains(&name.as_str())) { continue; }
            if !entry.file_type().is_ok_and(|t| t.is_dir()) { continue; }
            let path = entry.path();
            let lower = name.to_lowercase();
            if (lower == needle || lower.contains(needle)) && seen.insert(std::fs::canonicalize(&path).unwrap_or_else(|_| path.clone())) {
                let text = path.to_string_lossy().into_owned();
                if lower == needle { exact.push(text) } else { partial.push(text) }
            }
            children.push(path);
        }
        if depth > 1 { for child in children { walk(&child, depth - 1, home, needle, (&mut *exact, &mut *partial), seen, budget); } }
    }
    let mut visited = HashSet::new();
    for (root, depth) in roots {
        if !visited.insert(root.clone()) { continue; }
        walk(&root, depth, &home, &needle, (&mut exact, &mut partial), &mut seen, &mut budget);
    }
    exact.into_iter().chain(partial).take(8).collect()
}

/// A collection a project or collection may go into: Tasks and Chat hold sessions only.
fn collection(model: &Model, raw: &Value, key: &'static str) -> std::result::Result<Option<(String, String)>, Problem> {
    let Some(found) = model.optional(raw, key, &[Kind::Collection])? else { return Ok(None) };
    if matches!(found.id.as_str(), crate::db::system_collections::TASKS | crate::db::system_collections::CHAT) { return Err((key, "invalid")); }
    Ok(Some((found.id.clone(), model.label(found))))
}

fn validate(app: &AppCtx, raw: &Value, model: &mut Model, index: usize, origin: CallOrigin) -> std::result::Result<Value, Problem> {
    let named = |key: &'static str, max: usize| text(&raw[key], max).map_err(|r| (key, r))?.ok_or((key, "missing"));
    let folder = |key: &'static str| path(app, &raw[key], origin).map_err(|r| (key, r));
    match raw["kind"].as_str().unwrap_or_default() {
        "importProject" => {
            let candidates = match folder("path")? {
                Some(p) => { if !Path::new(&p).is_dir() { return Err(("path", "notFound")); } vec![p] }
                // Searching the disk by name is a host convenience; remote clients name the path.
                None if origin == CallOrigin::Local => search(model, &named("name", 255)?),
                None => return Err(("path", "invalidPath")),
            };
            let candidates = candidates.into_iter().filter(|c| !model.projects().any(|p| same_path(&p.path, c))).collect::<Vec<_>>();
            if candidates.is_empty() { return Err(if raw["path"].is_null() { ("name", "notFound") } else { ("path", "exists") }); }
            let collection = collection(model, raw, "collectionId")?;
            let id = tree::reference(model, raw, index)?;
            // With several folders found the user picks one; the name shown until then is what was asked for.
            let name = match candidates.as_slice() {
                [only] => Path::new(only).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| only.clone()),
                _ => named("name", 255)?,
            };
            model.add_project(id.clone(), name, candidates[0].clone(), collection.as_ref().map(|c| c.0.clone()));
            Ok(json!({"candidates": candidates, "collectionId": collection.as_ref().map(|c| &c.0), "collectionName": collection.as_ref().map(|c| &c.1), "ref": id, "as": raw["as"]}))
        }
        "createProject" => {
            let collection = collection(model, raw, "collectionId")?;
            Ok(json!({"name": named("name", 255)?, "parentDir": folder("parentDir")?, "collectionId": collection.as_ref().map(|c| &c.0), "collectionName": collection.as_ref().map(|c| &c.1)}))
        }
        "cloneProject" => {
            let url = named("url", 2000)?;
            if !["https://", "http://", "ssh://", "git://", "git@", "file://"].iter().any(|p| url.starts_with(p)) { return Err(("url", "invalid")); }
            let optional = |key: &'static str| text(&raw[key], 255).map_err(|r| (key, r));
            Ok(json!({"url": url, "parentDir": folder("parentDir")?, "folderName": optional("folderName")?, "branch": optional("branch")?}))
        }
        "newSession" => validate_new_session(app, raw, model, index, origin),
        "openSession" => {
            let session = model.resolve(raw.get("sessionId").filter(|v| !v.is_null()).unwrap_or(&raw["id"]), &[Kind::Session], "sessionId")?;
            Ok(json!({"sessionId": session.id, "sessionName": session.name, "where": model.label(session)}))
        }
        "revealProject" => {
            let project = model.resolve(&raw["projectId"], PLACES, "projectId")?;
            Ok(json!({"projectId": project.id, "projectName": model.label(project)}))
        }
        "bindOrchestration" => validate_bind_orchestration(app, raw, model),
        _ => tree::validate(model, raw, index),
    }
}

fn optional_bool(raw: &Value, key: &'static str, fallback: bool) -> std::result::Result<bool, Problem> {
    match &raw[key] {
        Value::Null => Ok(fallback),
        Value::Bool(value) => Ok(*value),
        _ => Err((key, "invalid")),
    }
}

fn check_virtual_chat_node(node: &tree::Node, field: &'static str) -> std::result::Result<(), Problem> {
    if node.id.starts_with('$') {
        let kind = serde_json::from_value::<crate::models::SessionKind>(node.agent.clone())
            .map_err(|_| (field, "wrongKind"))?;
        if !crate::agent::plan_execute::supported(kind) || node.engine.as_deref() != Some("chat") {
            return Err((field, "wrongKind"));
        }
    }
    Ok(())
}

fn validate_bind_orchestration(app: &AppCtx, raw: &Value, model: &mut Model) -> std::result::Result<Value, Problem> {
    let planner = model.resolve(&raw["plannerId"], &[Kind::Session], "plannerId")?.clone();
    check_virtual_chat_node(&planner, "plannerId")?;
    let mut executor_ids = Vec::new();
    let mut executor_names = Vec::new();
    match &raw["executorIds"] {
        Value::Null => {}
        Value::Array(items) => {
            for item in items {
                let exec = model.resolve(item, &[Kind::Session], "executorIds")?;
                if exec.id == planner.id {
                    return Err(("executorIds", "invalid"));
                }
                check_virtual_chat_node(exec, "executorIds")?;
                if !executor_ids.contains(&exec.id) {
                    executor_ids.push(exec.id.clone());
                    executor_names.push(exec.name.clone());
                }
            }
        }
        _ => return Err(("executorIds", "invalid")),
    }
    let reparent_executors = optional_bool(raw, "reparentExecutors", true)?;
    let review_enabled = optional_bool(raw, "reviewEnabled", false)?;
    let split_tasks = optional_bool(raw, "splitTasks", false)?;
    let notify_planner = match &raw["notifyPlanner"] {
        Value::Null => None,
        Value::Bool(value) => Some(*value),
        _ => return Err(("notifyPlanner", "invalid")),
    };
    let worktree_mode = super::one_of(&raw["worktreeMode"], &["none", "each"], Some("none")).map_err(|r| ("worktreeMode", r))?;
    let worktree_enum = if worktree_mode == "each" {
        crate::agent::plan_execute::WorktreeMode::Each
    } else {
        crate::agent::plan_execute::WorktreeMode::None
    };
    let prompt = super::multiline_text(&raw["prompt"], 8000).map_err(|r| ("prompt", r))?.unwrap_or_default();
    let mode = crate::agent::plan_execute::bind::preview_for_assist(app, &planner.id, &executor_ids, Some(worktree_enum))?;
    let planner_where = model.label(&planner);
    if reparent_executors && !executor_ids.is_empty() {
        model.reparent_sessions(&planner.id, &executor_ids);
    }
    Ok(json!({
        "requestId": uuid::Uuid::new_v4().to_string(),
        "mode": mode.as_str(),
        "plannerId": planner.id,
        "plannerName": planner.name,
        "plannerWhere": planner_where,
        "executorIds": executor_ids,
        "executorNames": executor_names,
        "reparentExecutors": reparent_executors,
        "reviewEnabled": review_enabled,
        "splitTasks": split_tasks,
        "worktreeMode": worktree_mode,
        "prompt": prompt,
        "notifyPlanner": notify_planner,
    }))
}

fn run_bind_orchestration(app: &AppCtx, action: &Value, origin: CallOrigin) -> Result<Value> {
    let planner_id = action["plannerId"].as_str().filter(|s| !s.is_empty()).ok_or("The command session no longer exists")?;
    let request_id = action["requestId"].as_str().filter(|s| !s.is_empty()).map(str::to_string).unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let executor_ids = action["executorIds"].as_array().cloned().unwrap_or_default();
    let reparent_executors = action["reparentExecutors"].as_bool().unwrap_or(true);
    let review_enabled = action["reviewEnabled"].as_bool().unwrap_or(false);
    let split_tasks = action["splitTasks"].as_bool().unwrap_or(false);
    let worktree_mode = action["worktreeMode"].as_str().unwrap_or("none");
    let prompt = action["prompt"].as_str().unwrap_or_default();
    let skip_planner_notification = match action["notifyPlanner"].as_bool() {
        Some(notify) => !notify,
        None => action["callerSessionId"].as_str() == Some(planner_id)
            && (action["autoRun"] == true || app.chat().turn_in_progress(planner_id)),
    };
    let request = json!({
        "requestId": request_id,
        "plannerId": planner_id,
        "executorIds": executor_ids,
        "prompt": prompt,
        "reparentExecutors": reparent_executors,
        "skipPlannerNotification": skip_planner_notification,
        "config": {
            "reviewEnabled": review_enabled,
            "splitTasks": split_tasks,
            "worktreeMode": worktree_mode,
        },
    });
    super::call(app, "plan_execute_bind", json!({"request": request}), origin)
}

fn validate_new_session(app: &AppCtx, raw: &Value, model: &mut Model, index: usize, origin: CallOrigin) -> std::result::Result<Value, Problem> {
    let parent = model.optional(raw, "parentSessionId", &[Kind::Session])?.cloned();
    let project = if !raw["projectId"].is_null() && raw["projectId"].as_str().is_none_or(|s| !s.trim().is_empty()) {
        model.resolve(&raw["projectId"], PLACES, "projectId")?.clone()
    } else if let Some(parent) = &parent {
        let pid = parent.project.as_deref().ok_or(("parentSessionId", "invalid"))?;
        model.get(pid).cloned().ok_or(("projectId", "unknownItem"))?
    } else if let Some(group) = model.optional(raw, "groupId", &[Kind::Group])?.cloned() {
        let pid = group.project.as_deref().ok_or(("groupId", "invalid"))?;
        model.get(pid).cloned().ok_or(("projectId", "unknownItem"))?
    } else {
        return Err(("projectId", "missing"));
    };
    if parent.as_ref().is_some_and(|p| p.project.as_deref() != Some(project.id.as_str())) {
        return Err(("parentSessionId", "invalid"));
    }
    let group = model.optional_in_project(raw, "groupId", &[Kind::Group], &project.id)?.cloned();
    if group.as_ref().is_some_and(|g| g.project.as_deref() != Some(project.id.as_str())) {
        return Err(("groupId", "invalid"));
    }
    let group_id = if let Some(parent) = &parent {
        if group.as_ref().is_some_and(|g| Some(g.id.as_str()) != parent.group.as_deref()) {
            return Err(("groupId", "invalid"));
        }
        parent.group.clone()
    } else {
        group.as_ref().map(|g| g.id.clone())
    };
    if project.kind == Kind::Collection
        && group_id.is_none()
        && parent.is_none()
        && !crate::db::system_collections::allows_direct_sessions(&project.id)
    {
        return Err(("groupId", "missing"));
    }
    let group_name = group_id.as_deref().and_then(|id| model.get(id)).map(|g| model.label(g));

    let kind_str = super::one_of(&raw["sessionKind"], AGENT_KINDS, Some("terminal")).map_err(|r| ("sessionKind", r))?;
    let session_kind: crate::models::SessionKind = serde_json::from_value(json!(kind_str)).map_err(|_| ("sessionKind", "invalid"))?;
    if project.id == crate::db::system_collections::CHAT && !session_kind.supports_chat() {
        return Err(("sessionKind", "invalid"));
    }

    let raw_name = if raw["name"].is_null() { &raw["title"] } else { &raw["name"] };
    let name_field = if raw["name"].is_null() && !raw["title"].is_null() { "title" } else { "name" };
    let name = text(raw_name, 255).map_err(|r| (name_field, r))?;
    let prompt = super::multiline_text(&raw["prompt"], 64_000).map_err(|r| ("prompt", r))?;
    let model_choice = text(&raw["model"], 200).map_err(|r| ("model", r))?;
    let effort = text(&raw["effort"], 64).map_err(|r| ("effort", r))?;
    let raw_permission = text(&raw["permissionMode"], 64).map_err(|r| ("permissionMode", r))?;
    let mut engine = if raw["engine"].is_null() || raw["engine"].as_str().is_some_and(|s| s.trim().is_empty()) {
        None
    } else {
        Some(super::one_of(&raw["engine"], &["chat", "tui"], None).map_err(|r| ("engine", r))?)
    };
    let worktree = optional_bool(raw, "worktree", false)?;
    let worktree_name = text(&raw["worktreeName"], 120).map_err(|r| ("worktreeName", r))?;
    let cwd = path(app, &raw["cwd"], origin).map_err(|r| ("cwd", r))?;
    if let Some(dir) = &cwd {
        if !Path::new(dir).is_dir() { return Err(("cwd", "notFound")); }
    }

    let permission_mode = if session_kind == crate::models::SessionKind::Terminal {
        if prompt.is_some() { return Err(("prompt", "unsupported")); }
        if model_choice.is_some() { return Err(("model", "invalid")); }
        if effort.is_some() { return Err(("effort", "invalid")); }
        if raw_permission.is_some() { return Err(("permissionMode", "invalid")); }
        if engine == Some("chat") { return Err(("engine", "invalid")); }
        if worktree { return Err(("worktree", "unsupported")); }
        if worktree_name.is_some() { return Err(("worktreeName", "invalid")); }
        None
    } else {
        match engine {
            Some("chat") if !session_kind.supports_chat() => return Err(("engine", "unsupported")),
            Some("tui") if !session_kind.has_terminal_interface() => return Err(("engine", "unsupported")),
            Some("tui") if project.id == crate::db::system_collections::CHAT => return Err(("engine", "invalid")),
            _ => {}
        }
        if prompt.is_some() {
            if engine == Some("tui") { return Err(("prompt", "unsupported")); }
            if engine.is_none() {
                // Default prompt-bearing sessions to the conversation engine so the host starts and delivers
                // the first message immediately without waiting for a client terminal pane to open.
                if session_kind.supports_chat() { engine = Some("chat"); }
                else { return Err(("prompt", "unsupported")); }
            }
        }
        if let Some(m) = model_choice.as_deref() {
            crate::agent::launch_options::apply(session_kind, None, Some(m), None).map_err(|_| ("model", "invalid"))?;
        }
        if let Some(e) = effort.as_deref() {
            crate::agent::launch_options::apply(session_kind, None, model_choice.as_deref(), Some(e)).map_err(|_| ("effort", "invalid"))?;
        }
        if worktree_name.is_some() && !worktree {
            return Err(("worktreeName", "invalid"));
        }
        if worktree {
            let repo_dir = cwd.as_deref().or((!project.path.is_empty()).then_some(project.path.as_str()));
            let Some(dir) = repo_dir else { return Err(("worktree", "notRepository")); };
            if Path::new(dir).is_dir() && crate::git::worktree_list(dir).is_err() {
                return Err(("worktree", "notRepository"));
            }
        }
        match raw_permission.as_deref() {
            None => None,
            Some(mode) => {
                if crate::agent::permission_catalog::modes(session_kind).is_empty() {
                    return Err(("permissionMode", "unsupported"));
                }
                let normalized = crate::agent::permission_catalog::normalize(session_kind, Some(mode))
                    .map_err(|_| ("permissionMode", "invalid"))?;
                Some(normalized.to_string())
            }
        }
    };

    let effective_engine = if session_kind == crate::models::SessionKind::Terminal {
        "tui".to_string()
    } else if let Some(explicit) = engine {
        explicit.to_string()
    } else if project.id == crate::db::system_collections::CHAT {
        "chat".to_string()
    } else if let Some(p) = parent.as_ref().filter(|p| p.id.starts_with('$')) {
        let p_supports_chat = serde_json::from_value::<crate::models::SessionKind>(p.agent.clone())
            .is_ok_and(|pk| pk.supports_chat());
        if p_supports_chat {
            p.engine.clone().unwrap_or_else(|| "chat".into())
        } else if let Ok(conn) = app.db().conn.lock() {
            crate::agent::spawn_requests::default_session_engine(&conn, None, session_kind)
                .unwrap_or_else(|_| "tui".into())
        } else {
            "tui".into()
        }
    } else if let Ok(conn) = app.db().conn.lock() {
        let parent_row = parent
            .as_ref()
            .and_then(|p| crate::db::repo::get_session(&conn, &p.id).ok().flatten());
        crate::agent::spawn_requests::default_session_engine(&conn, parent_row.as_ref(), session_kind)
            .unwrap_or_else(|_| "tui".into())
    } else {
        "tui".into()
    };

    let id = tree::reference(model, raw, index)?;
    let display_name = name.clone()
        .or_else(|| prompt.as_deref().map(|p| p.lines().next().unwrap_or(p).trim().chars().take(24).collect()))
        .unwrap_or_else(|| crate::agent::launch_options::label(session_kind));
    let project_name = model.label(&project);
    let parent_name = parent.as_ref().map(|p| model.label(p));
    model.add_session(id.clone(), display_name, project.id.clone(), group_id.clone(), parent.as_ref().map(|p| p.id.clone()), kind_str, &effective_engine);
    Ok(json!({
        "requestId": uuid::Uuid::new_v4().to_string(),
        "projectId": project.id,
        "projectName": project_name,
        "groupId": group_id,
        "groupName": group_name,
        "parentSessionId": parent.as_ref().map(|p| &p.id),
        "parentSessionName": parent_name,
        "sessionKind": kind_str,
        "name": name,
        "prompt": prompt,
        "model": model_choice,
        "effort": effort,
        "permissionMode": permission_mode,
        "engine": engine,
        "worktree": worktree,
        "worktreeName": worktree_name,
        "cwd": cwd,
        "ref": id,
        "as": raw["as"],
    }))
}

fn run_new_session(app: &AppCtx, action: &Value, origin: CallOrigin) -> Result<Value> {
    let kind = action["sessionKind"].as_str().unwrap_or("terminal");
    if kind == "terminal" {
        let project_id = action["projectId"].as_str().filter(|s| !s.is_empty()).ok_or("The project no longer exists")?;
        let group_id = action["groupId"].as_str().filter(|s| !s.is_empty());
        let parent_id = action["parentSessionId"].as_str().filter(|s| !s.is_empty());
        let explicit_name = action["name"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
        let explicit_cwd = action["cwd"].as_str().map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
        let (name, cwd) = {
            let conn = app.db().conn.lock().map_err(|e| e.to_string())?;
            let tree = crate::db::repo::list_tree(&conn)?;
            let name = explicit_name.unwrap_or_else(|| {
                let next = tree.sessions.iter()
                    .filter(|s| s.project_id == project_id && s.kind == crate::models::SessionKind::Terminal)
                    .filter_map(|s| s.name.strip_prefix("Terminal ")?.parse::<u64>().ok())
                    .max().unwrap_or(0).saturating_add(1);
                format!("Terminal {next}")
            });
            let cwd = explicit_cwd
                .or_else(|| tree.worktree_group(group_id).and_then(|g| g.worktree_path.clone()))
                .or_else(|| {
                    if tree.projects.iter().any(|p| p.id == project_id && !p.root_path.trim().is_empty()) {
                        tree.effective_project_dir(project_id)
                    } else {
                        tree.bound_project(group_id)
                            .map(|p| p.root_path.clone())
                            .or_else(|| tree.effective_project_dir(project_id))
                    }
                });
            (name, cwd)
        };
        return super::call(app, "create_session", json!({
            "projectId": project_id,
            "groupId": group_id,
            "parentSessionId": parent_id,
            "name": name,
            "kind": "terminal",
            "cwd": cwd,
        }), origin);
    }
    let request_id = action["requestId"].as_str().filter(|s| !s.is_empty()).map(str::to_string)
        .unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
    let parent_id = action["parentSessionId"].as_str().filter(|s| !s.is_empty());
    let context = json!({
        "projectId": action["projectId"],
        "groupId": action["groupId"],
        "activeSessionId": parent_id,
        "placement": if parent_id.is_some() { "child" } else { "sibling" },
    });
    let mut request = json!({
        "requestId": request_id,
        "context": context,
        "kind": kind,
        "presetId": Value::Null,
    });
    for key in ["engine", "model", "effort", "permissionMode", "worktreeName", "name", "cwd", "prompt"] {
        if !action[key].is_null() { request[key] = action[key].clone(); }
    }
    if action["worktree"] == true { request["worktree"] = json!(true); }
    super::call(app, "agent_session_create", json!({"request": request}), origin)
}

fn run(app: &AppCtx, action: &Value, args: &Value, origin: CallOrigin) -> Result<Value> {
    if action["kind"] == "newSession" { return run_new_session(app, action, origin); }
    if action["kind"] == "bindOrchestration" { return run_bind_orchestration(app, action, origin); }
    if action["kind"] != "importProject" { return tree::run(app, action, origin); }
    let candidates = action["candidates"].as_array().cloned().unwrap_or_default();
    // A single folder needs no choice, so it can be confirmed with the changes around it.
    let choice = match (args["choice"].as_str(), candidates.as_slice()) {
        (Some(choice), _) => choice.to_string(),
        (None, [only]) => only.as_str().unwrap_or_default().to_string(),
        (None, _) => return Err("Choose a folder to import".into()),
    };
    if !candidates.iter().any(|c| c == choice.as_str()) { return Err("Choose one of the listed folders".into()); }
    super::call(app, "import_project", json!({"rootPath": choice, "collectionId": action["collectionId"]}), origin)
}
