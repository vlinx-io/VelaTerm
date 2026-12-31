//! Permission-gated loopback host API (`POST /plugin-host/<plugin_id>/<method>`) exposed to
//! running external plugin sidecars.
//!
//! Security boundary:
//! - Served only on `127.0.0.1` via `HookServer`.
//! - Requires `Authorization: Bearer <VLX_PLUGIN_HOST_TOKEN>`, which is generated uniquely per
//!   plugin launch and injected into that sidecar's environment.
//! - Every method family is gated by the plugin's declared `manifest.permissions`:
//!   `projects`, `sessions`, `worktrees`, `webhooks`, `notifications`.

use super::manifest::is_valid_plugin_id;
use crate::agent::chat::protocol::ChatImage;
use crate::host::AppCtx;
use crate::models::SessionKind;
use serde_json::{json, Value};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Instant;

const MAX_BODY_BYTES: usize = 4 * 1024 * 1024;

/// Prefix for hidden per-plugin system collections that hold plugin-owned chat sessions
/// without cluttering the user's normal Projects tree.
pub const PLUGIN_COLLECTION_PREFIX: &str = "vlx-system-plugin-";

/// Loopback hook-server handler for `POST /plugin-host/<plugin_id>/<method>`.
pub fn handle_http(
    app: AppCtx,
    mut request: crate::diagnostics::HttpRequest,
    plugin_id: String,
    method: String,
) {
    let started = Instant::now();
    let request_id = request.id().to_string();

    let bearer = request
        .headers()
        .iter()
        .find(|h| h.field.equiv("Authorization"))
        .and_then(|h| h.value.as_str().strip_prefix("Bearer "))
        .map(str::to_string);

    let mut body = String::new();
    let result: Result<Value, (u16, String)> = if !is_valid_plugin_id(&plugin_id) {
        Err((400, "plugin_invalid_id".to_string()))
    } else if request.method() != &tiny_http::Method::Post {
        Err((405, "plugin_host_method_not_allowed".to_string()))
    } else {
        let Some(token) = bearer else {
            respond_json(request, 401, json!({ "error": "plugin_host_unauthorized" }));
            return;
        };
        match app.plugins().verify_host_token(&plugin_id, &token) {
            Err(err) => Err((401, err)),
            Ok(manifest) => {
                if request
                    .as_reader()
                    .take((MAX_BODY_BYTES + 1) as u64)
                    .read_to_string(&mut body)
                    .is_err()
                    || body.len() > MAX_BODY_BYTES
                {
                    Err((413, "plugin_host_payload_too_large".to_string()))
                } else {
                    let args: Value = if body.trim().is_empty() {
                        json!({})
                    } else {
                        match serde_json::from_str(&body) {
                            Ok(v) => v,
                            Err(_) => {
                                respond_json(request, 400, json!({ "error": "plugin_host_invalid_json" }));
                                return;
                            }
                        }
                    };
                    dispatch_method(&app, &plugin_id, &manifest, &method, &args)
                }
            }
        }
    };

    let (status, payload) = match result {
        Ok(res) => (200u16, res),
        Err((code, err)) => (code, json!({ "error": err })),
    };
    respond_json(request, status, payload);
    crate::diagnostics::record(
        if status == 200 { "INFO" } else { "WARN" },
        "plugin_host_api",
        json!({
            "requestId": request_id,
            "pluginId": plugin_id,
            "method": method,
            "statusCode": status,
            "durationMs": started.elapsed().as_millis() as u64,
        }),
    );
}

fn respond_json(request: crate::diagnostics::HttpRequest, status: u16, payload: Value) {
    let response = tiny_http::Response::from_string(payload.to_string())
        .with_status_code(status)
        .with_header(tiny_http::Header::from_bytes("Content-Type", "application/json").unwrap());
    let _ = request.respond(response);
}

fn require_perm(manifest: &super::manifest::PluginManifest, perm: &str) -> Result<(), (u16, String)> {
    if manifest.has_permission(perm) {
        Ok(())
    } else {
        Err((
            403,
            format!("Plugin '{}' does not declare '{}' permission.", manifest.id, perm),
        ))
    }
}

fn req_str<'a>(args: &'a Value, key: &str) -> Result<&'a str, (u16, String)> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| (400, format!("Missing required parameter: {key}")))
}

fn dispatch_method(
    app: &AppCtx,
    plugin_id: &str,
    manifest: &super::manifest::PluginManifest,
    method: &str,
    args: &Value,
) -> Result<Value, (u16, String)> {
    match method {
        // ── Projects domain ──
        "projects.list" => {
            require_perm(manifest, "projects")?;
            handle_projects_list(app)
        }
        "projects.import_local" => {
            require_perm(manifest, "projects")?;
            handle_projects_import_local(app, args)
        }
        "projects.list_skills" => {
            require_perm(manifest, "projects")?;
            handle_projects_list_skills(app, args)
        }
        // ── Agents domain ──
        "agents.catalog" => {
            require_perm(manifest, "sessions")?;
            handle_agents_catalog(app)
        }
        "agents.models" => {
            require_perm(manifest, "sessions")?;
            handle_agents_models(app, args)
        }
        // ── Sessions domain ──
        "sessions.create_hidden_or_project" | "sessions.create" => {
            require_perm(manifest, "sessions")?;
            handle_sessions_create(app, plugin_id, manifest, args)
        }
        "sessions.exists" => {
            require_perm(manifest, "sessions")?;
            handle_sessions_exists(app, args)
        }
        "sessions.configure_runtime" => {
            require_perm(manifest, "sessions")?;
            handle_sessions_configure_runtime(app, args)
        }
        "sessions.send_turn" => {
            require_perm(manifest, "sessions")?;
            handle_sessions_send_turn(app, plugin_id, args)
        }
        "sessions.interrupt" => {
            require_perm(manifest, "sessions")?;
            let sid = req_str(args, "sessionId")?;
            app.chat().interrupt(app, sid).map_err(|e| (400, e))?;
            Ok(json!({ "ok": true }))
        }
        "sessions.stop" => {
            require_perm(manifest, "sessions")?;
            let sid = req_str(args, "sessionId")?;
            let _ = app.chat().stop(app, sid);
            app.chat().clear_plugin_runtime(sid);
            Ok(json!({ "ok": true }))
        }
        "sessions.snapshot" => {
            require_perm(manifest, "sessions")?;
            let sid = req_str(args, "sessionId")?;
            let snap = app.chat().snapshot(sid);
            let alive = app.chat().is_alive(sid);
            let turn_in_progress = app.chat().turn_in_progress(sid);
            let mut val = serde_json::to_value(&snap).map_err(|e| (500, e.to_string()))?;
            if let Some(obj) = val.as_object_mut() {
                obj.insert("alive".to_string(), json!(alive));
                obj.insert("turnInProgress".to_string(), json!(turn_in_progress));
                obj.insert("queuedCount".to_string(), json!(snap.queue.len()));
            }
            Ok(val)
        }
        "sessions.read_last_reply" => {
            require_perm(manifest, "sessions")?;
            let sid = req_str(args, "sessionId")?;
            let reply = app.chat().read_last_assistant_reply(sid);
            Ok(json!({ "sessionId": sid, "reply": reply }))
        }
        "sessions.set_archived" => {
            require_perm(manifest, "sessions")?;
            let sid = req_str(args, "sessionId")?;
            let archived = args
                .get("archived")
                .and_then(Value::as_bool)
                .unwrap_or(true);
            {
                let conn = app.db().conn.lock().unwrap();
                crate::db::repo::set_archived(&conn, sid, archived).map_err(|e| (400, e))?;
            }
            app.emit(crate::host::TREE_CHANGED, ());
            Ok(json!({ "ok": true }))
        }
        "sessions.watch" => {
            require_perm(manifest, "sessions")?;
            let sid = req_str(args, "sessionId")?;
            app.plugins().watch_session(plugin_id, sid);
            Ok(json!({ "ok": true }))
        }
        "sessions.touched_files" => {
            require_perm(manifest, "sessions")?;
            handle_sessions_touched_files(app, args)
        }
        // ── Worktrees domain ──
        "worktrees.spawn_worker" => {
            require_perm(manifest, "worktrees")?;
            handle_worktrees_spawn_worker(app, plugin_id, args)
        }
        "worktrees.send_mail" => {
            require_perm(manifest, "worktrees")?;
            handle_worktrees_send_mail(app, plugin_id, args)
        }
        "worktrees.hand_over" => {
            require_perm(manifest, "worktrees")?;
            handle_worktrees_hand_over(app, plugin_id, args)
        }
        // ── Notifications domain ──
        "notifications.push" => {
            require_perm(manifest, "notifications")?;
            let title = req_str(args, "title")?;
            let body = args.get("body").and_then(Value::as_str).unwrap_or("");
            let route = args.get("route").and_then(Value::as_str).unwrap_or("overview");
            app.emit(
                "plugin://notify",
                json!({
                    "pluginId": plugin_id,
                    "title": title,
                    "body": body,
                    "route": route,
                }),
            );
            Ok(json!({ "ok": true }))
        }
        _ => Err((404, format!("Unknown plugin host method: {method}"))),
    }
}

fn ensure_plugin_collection(app: &AppCtx, plugin_id: &str) -> Result<String, (u16, String)> {
    let collection_id = format!("{PLUGIN_COLLECTION_PREFIX}{plugin_id}");
    let conn = app.db().conn.lock().unwrap();
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    conn.execute(
        "INSERT OR IGNORE INTO projects (id, name, root_path, sort_order, collapsed, created_at, collection_id) \
         VALUES (?1, ?2, '', -100, 1, ?3, NULL)",
        rusqlite::params![collection_id, format!("Plugin:{plugin_id}"), now],
    )
    .map_err(|e| (500, format!("Failed ensuring plugin collection: {e}")))?;
    Ok(collection_id)
}

fn agent_supports_audit_mcp(kind: SessionKind) -> bool {
    kind.supports_chat() && !matches!(kind, SessionKind::Pi | SessionKind::Omp)
}

fn handle_agents_catalog(app: &AppCtx) -> Result<Value, (u16, String)> {
    let raw = crate::agent::managed::catalog(app).map_err(|e| (500, e))?;
    let launch_opts = crate::agent::launch_options::catalog();
    let mut enriched = Vec::with_capacity(raw.len());
    for entry in raw {
        let kind = SessionKind::from_db(&entry.agent);
        let effort_levels: Vec<&str> = launch_opts
            .iter()
            .find(|o| o.id == kind)
            .map(|o| o.effort_levels.clone())
            .unwrap_or_default();
        let mut val = serde_json::to_value(&entry).map_err(|e| (500, e.to_string()))?;
        if let Some(obj) = val.as_object_mut() {
            obj.insert("supportsChat".to_string(), json!(kind.supports_chat()));
            obj.insert(
                "supportsAuditMcp".to_string(),
                json!(agent_supports_audit_mcp(kind)),
            );
            obj.insert("effortLevels".to_string(), json!(effort_levels));
        }
        enriched.push(val);
    }
    Ok(json!({ "agents": enriched }))
}

fn handle_agents_models(app: &AppCtx, args: &Value) -> Result<Value, (u16, String)> {
    let raw_agent = req_str(args, "agent")?;
    let kind = SessionKind::from_db(raw_agent);
    if matches!(kind, SessionKind::Terminal | SessionKind::Browser) || kind.as_str() != raw_agent.trim().to_ascii_lowercase() {
        return Err((400, format!("Unsupported agent id: {raw_agent}")));
    }
    let cwd = args
        .get("cwd")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    let context = crate::agent::launch_models::Context {
        cwd,
        ..Default::default()
    };
    let catalog = crate::agent::launch_models::list(app, kind, &context)
        .map_err(|e| (502, e))?;
    Ok(json!({
        "agent": kind.as_str(),
        "models": catalog.models,
        "effortLevels": catalog.effort_levels,
    }))
}

fn handle_projects_list(app: &AppCtx) -> Result<Value, (u16, String)> {
    let tree = {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::list_tree(&conn).map_err(|e| (500, e))?
    };
    let projects: Vec<Value> = tree
        .projects
        .into_iter()
        .filter(|p| !p.id.starts_with(PLUGIN_COLLECTION_PREFIX))
        .map(|p| {
            json!({
                "id": p.id,
                "name": p.name,
                "rootPath": p.root_path,
                "collectionId": p.collection_id,
            })
        })
        .collect();
    Ok(json!({ "projects": projects }))
}

fn handle_projects_import_local(app: &AppCtx, args: &Value) -> Result<Value, (u16, String)> {
    let root_path = req_str(args, "rootPath")?;
    let project = {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::import_project(&conn, root_path).map_err(|e| (400, e))?
    };
    app.emit(crate::host::TREE_CHANGED, ());
    Ok(json!({
        "id": project.id,
        "name": project.name,
        "rootPath": project.root_path,
        "collectionId": project.collection_id,
    }))
}

fn handle_sessions_exists(app: &AppCtx, args: &Value) -> Result<Value, (u16, String)> {
    let requested: Vec<String> = args
        .get("sessionIds")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .take(200)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();

    let mut existing_ids: Vec<String> = Vec::new();
    let mut sessions: Vec<Value> = Vec::new();
    let conn = app.db().conn.lock().unwrap();
    for sid in requested {
        if let Ok(Some(session)) = crate::db::repo::get_session(&conn, &sid) {
            existing_ids.push(session.id.clone());
            sessions.push(json!({
                "id": session.id,
                "name": session.name,
                "projectId": session.project_id,
                "kind": session.kind.as_str(),
                "archived": session.archived_at.is_some(),
            }));
        }
    }
    Ok(json!({
        "existingIds": existing_ids,
        "sessions": sessions,
    }))
}

fn handle_projects_list_skills(app: &AppCtx, args: &Value) -> Result<Value, (u16, String)> {
    let mut roots: Vec<(Option<String>, PathBuf)> = Vec::new();
    let requested_ids: Vec<String> = args
        .get("projectIds")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();

    {
        let conn = app.db().conn.lock().unwrap();
        let tree = crate::db::repo::list_tree(&conn).map_err(|e| (500, e))?;
        for p in tree.projects {
            if p.root_path.trim().is_empty() {
                continue;
            }
            if !requested_ids.is_empty() && !requested_ids.contains(&p.id) {
                continue;
            }
            roots.push((Some(p.id), PathBuf::from(p.root_path)));
        }
    }
    if let Some(paths) = args.get("paths").and_then(Value::as_array) {
        for p in paths.iter().filter_map(Value::as_str) {
            if !p.trim().is_empty() {
                roots.push((None, PathBuf::from(p)));
            }
        }
    }

    let mut skills: Vec<Value> = Vec::new();
    for (project_id, root) in roots {
        for rel in [".claude/skills", ".agents/skills"] {
            let dir = root.join(rel);
            let Ok(entries) = std::fs::read_dir(&dir) else {
                continue;
            };
            for entry in entries.flatten() {
                let skill_dir = entry.path();
                if !skill_dir.is_dir() {
                    continue;
                }
                let skill_md = skill_dir.join("SKILL.md");
                if !skill_md.is_file() {
                    continue;
                }
                let name = entry.file_name().to_string_lossy().into_owned();
                let description = std::fs::read_to_string(&skill_md)
                    .ok()
                    .and_then(|raw| extract_skill_description(&raw))
                    .unwrap_or_default();
                skills.push(json!({
                    "name": name,
                    "dir": skill_dir.to_string_lossy(),
                    "path": skill_md.to_string_lossy(),
                    "description": description,
                    "sourceProjectId": project_id,
                    "sourceDir": rel,
                }));
            }
        }
    }
    Ok(json!({ "skills": skills }))
}

fn extract_skill_description(raw: &str) -> Option<String> {
    for line in raw.lines().take(20) {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("description:") {
            let cleaned = rest.trim().trim_matches('"').trim_matches('\'');
            if !cleaned.is_empty() {
                return Some(cleaned.to_string());
            }
        }
    }
    None
}

fn parse_chat_kind(raw: &str) -> Result<SessionKind, (u16, String)> {
    let kind = SessionKind::from_db(raw.trim());
    if !kind.supports_chat() {
        return Err((
            400,
            format!("Agent kind '{}' does not support chat sessions.", raw),
        ));
    }
    Ok(kind)
}

fn find_matching_project_id(app: &AppCtx, target_dir: &str) -> Result<Option<String>, (u16, String)> {
    let target_canon = Path::new(target_dir)
        .canonicalize()
        .unwrap_or_else(|_| PathBuf::from(target_dir));
    let conn = app.db().conn.lock().unwrap();
    let tree = crate::db::repo::list_tree(&conn).map_err(|e| (500, e))?;
    let mut best: Option<(usize, String)> = None;
    for p in tree.projects {
        if p.id.starts_with(PLUGIN_COLLECTION_PREFIX) || p.root_path.trim().is_empty() {
            continue;
        }
        let proj_canon = Path::new(&p.root_path)
            .canonicalize()
            .unwrap_or_else(|_| PathBuf::from(&p.root_path));
        if target_canon == proj_canon || target_canon.starts_with(&proj_canon) {
            let depth = proj_canon.components().count();
            if best.as_ref().is_none_or(|(d, _)| depth > *d) {
                best = Some((depth, p.id));
            }
        }
    }
    Ok(best.map(|(_, id)| id))
}

fn handle_sessions_create(
    app: &AppCtx,
    plugin_id: &str,
    manifest: &super::manifest::PluginManifest,
    args: &Value,
) -> Result<Value, (u16, String)> {
    let kind_str = args
        .get("agent")
        .or_else(|| args.get("kind"))
        .and_then(Value::as_str)
        .unwrap_or("claude");
    let kind = parse_chat_kind(kind_str)?;
    let name = args
        .get("title")
        .or_else(|| args.get("name"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Bot Chat");
    let requested_cwd = args
        .get("cwd")
        .or_else(|| args.get("repoPath"))
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let model = args
        .get("model")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let effort = args
        .get("effort")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let permission_mode = args
        .get("permissionMode")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let use_worktree = args
        .get("worktree")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let auto_import_project = args
        .get("autoImportProject")
        .and_then(Value::as_bool)
        .unwrap_or(false);
    let initial_prompt = args
        .get("prompt")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let (worktree_path, branch, base_ref, effective_cwd) = if use_worktree {
        require_perm(manifest, "worktrees")?;
        let repo_dir = requested_cwd.ok_or_else(|| {
            (400, "Worktree sessions require a valid local cwd.".to_string())
        })?;
        let info = crate::git::worktree_add(repo_dir, name).map_err(|e| (400, e))?;
        (
            Some(info.path.clone()),
            Some(info.branch),
            Some(info.base_ref),
            Some(info.path),
        )
    } else {
        (None, None, None, requested_cwd.map(str::to_string))
    };

    let project_id = match args
        .get("projectId")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(pid) => pid.to_string(),
        None if auto_import_project => {
            require_perm(manifest, "projects")?;
            if let Some(dir) = requested_cwd {
                if let Some(existing_id) = find_matching_project_id(app, dir)? {
                    existing_id
                } else {
                    let conn = app.db().conn.lock().unwrap();
                    crate::db::repo::import_project(&conn, dir)
                        .map_err(|e| (400, e))?
                        .id
                }
            } else {
                ensure_plugin_collection(app, plugin_id)?
            }
        }
        None => ensure_plugin_collection(app, plugin_id)?,
    };

    let session = {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::create_session_full(
            &conn,
            &project_id,
            None,
            name,
            kind,
            None,
            effective_cwd.as_deref(),
            None,
            None,
            worktree_path.as_deref(),
            None,
            permission_mode,
            base_ref.as_deref(),
            None,
            None,
            Some("chat"),
        )
        .map_err(|e| (400, e))?
    };

    if model.is_some() || effort.is_some() {
        let selection = crate::agent::session_settings::Selection {
            model: model.map(str::to_string),
            effort: effort.map(str::to_string),
        };
        let _ = crate::agent::session_settings::persist(app, &session, &selection);
    }

    app.plugins().watch_session(plugin_id, &session.id);
    app.emit(crate::host::TREE_CHANGED, ());

    let mut delivery: Option<&str> = None;
    if let Some(prompt) = initial_prompt {
        let dispatch_res = crate::command_core::chat_start(app, &session.id, model, effort, false)
            .and_then(|_| {
                app.chat()
                    .send_identified(app, &session.id, prompt, Vec::new(), "queue", None)
            });
        match dispatch_res {
            Ok(d) => {
                delivery = Some(d);
            }
            Err(err) => {
                let conn = app.db().conn.lock().unwrap();
                let _ = conn.execute(
                    "DELETE FROM sessions WHERE id = ?1",
                    rusqlite::params![&session.id],
                );
                drop(conn);
                app.emit(crate::host::TREE_CHANGED, ());
                return Err((400, err));
            }
        }
    }

    let mut val = serde_json::to_value(&session).map_err(|e| (500, e.to_string()))?;
    if let Some(obj) = val.as_object_mut() {
        obj.insert("sessionId".to_string(), json!(session.id));
        if let Some(wt) = worktree_path {
            obj.insert("worktreePath".to_string(), json!(wt));
        }
        if let Some(br) = branch {
            obj.insert("branch".to_string(), json!(br));
        }
        if let Some(bref) = base_ref {
            obj.insert("baseRef".to_string(), json!(bref));
        }
        if let Some(d) = delivery {
            obj.insert("delivery".to_string(), json!(d));
        }
    }
    Ok(val)
}

fn handle_sessions_configure_runtime(app: &AppCtx, args: &Value) -> Result<Value, (u16, String)> {
    let sid = req_str(args, "sessionId")?;
    let system_preamble = args
        .get("systemPreamble")
        .and_then(Value::as_str)
        .map(str::to_string);
    let extra_mcp_servers: Vec<Value> = args
        .get("extraMcpServers")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let read_only_mode = args
        .get("readOnlyMode")
        .and_then(Value::as_str)
        .map(str::to_string);
    app.chat().configure_plugin_runtime(
        sid,
        system_preamble,
        extra_mcp_servers,
        read_only_mode,
    );
    Ok(json!({ "ok": true }))
}

fn handle_sessions_send_turn(
    app: &AppCtx,
    plugin_id: &str,
    args: &Value,
) -> Result<Value, (u16, String)> {
    let sid = req_str(args, "sessionId")?;
    let text = args.get("text").and_then(Value::as_str).unwrap_or("");
    let pre_turn_context = args
        .get("preTurnContext")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let read_only_mode = args
        .get("readOnlyMode")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let submission_id = args
        .get("submissionId")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let behavior = args
        .get("behavior")
        .and_then(Value::as_str)
        .unwrap_or("queue");
    let model = args
        .get("model")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let effort = args
        .get("effort")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let images: Vec<ChatImage> = args
        .get("images")
        .and_then(|v| serde_json::from_value(v.clone()).ok())
        .unwrap_or_default();

    app.plugins().watch_session(plugin_id, sid);

    if let Some(ro) = read_only_mode {
        app.chat().set_plugin_read_only_mode(sid, Some(ro.to_string()));
    }

    if !app.chat().is_alive(sid) {
        crate::command_core::chat_start(app, sid, model, effort, false)
            .map_err(|e| (400, e))?;
    }

    let mut composed = String::new();
    if let Some(inline_preamble) = app.chat().take_inline_preamble_if_needed(sid) {
        composed.push_str(&inline_preamble);
        composed.push_str("\n\n");
    }
    if let Some(ro) = read_only_mode {
        let guard = match ro {
            "reply_only" => "[RUNTIME GUARD: Reply-only mode. Do not run shell commands or modify any files. Answer directly in text.]",
            _ => "[RUNTIME GUARD: Read-only look-around mode. Only inspect and report findings; do not modify repository files or push changes.]",
        };
        composed.push_str(guard);
        composed.push_str("\n\n");
    }
    if let Some(ctx) = pre_turn_context {
        composed.push_str(ctx);
        composed.push_str("\n\n");
    }
    composed.push_str(text);

    let delivery = app
        .chat()
        .send_identified(app, sid, &composed, images, behavior, submission_id)
        .map_err(|e| (400, e))?;

    Ok(json!({
        "ok": true,
        "sessionId": sid,
        "delivery": delivery,
    }))
}

fn handle_worktrees_spawn_worker(
    app: &AppCtx,
    plugin_id: &str,
    args: &Value,
) -> Result<Value, (u16, String)> {
    let kind_str = args.get("kind").and_then(Value::as_str).unwrap_or("claude");
    let kind = parse_chat_kind(kind_str)?;
    let name = args
        .get("name")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Bot Worker");
    let repo_path = req_str(args, "repoPath")?;
    let use_worktree = args
        .get("worktree")
        .and_then(Value::as_bool)
        .unwrap_or(true);
    let model = args
        .get("model")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let effort = args
        .get("effort")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let permission_mode = args
        .get("permissionMode")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let initial_prompt = args
        .get("prompt")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let (worktree_path, branch, base_ref, cwd) = if use_worktree {
        match crate::git::worktree_add(repo_path, name) {
            Ok(info) => (
                Some(info.path.clone()),
                Some(info.branch),
                Some(info.base_ref),
                info.path,
            ),
            Err(_) => (None, None, None, repo_path.to_string()),
        }
    } else {
        (None, None, None, repo_path.to_string())
    };

    // Place the worker inside the matching registered project when present, otherwise under the plugin collection.
    let project_id = match args
        .get("projectId")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        Some(pid) => pid.to_string(),
        None => {
            let found = {
                let conn = app.db().conn.lock().unwrap();
                let tree = crate::db::repo::list_tree(&conn).map_err(|e| (500, e))?;
                let target_canon = Path::new(repo_path).canonicalize().ok();
                tree.projects.into_iter().find(|p| {
                    !p.root_path.is_empty()
                        && (p.root_path == repo_path
                            || (target_canon.is_some()
                                && Path::new(&p.root_path).canonicalize().ok() == target_canon))
                })
            };
            match found {
                Some(p) => p.id,
                None => ensure_plugin_collection(app, plugin_id)?,
            }
        }
    };

    let session = {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::create_session_full(
            &conn,
            &project_id,
            None,
            name,
            kind,
            None,
            Some(&cwd),
            None,
            None,
            worktree_path.as_deref(),
            None,
            permission_mode,
            base_ref.as_deref(),
            None,
            None,
            Some("chat"),
        )
        .map_err(|e| (400, e))?
    };

    if model.is_some() || effort.is_some() {
        let selection = crate::agent::session_settings::Selection {
            model: model.map(str::to_string),
            effort: effort.map(str::to_string),
        };
        let _ = crate::agent::session_settings::persist(app, &session, &selection);
    }

    app.plugins().watch_session(plugin_id, &session.id);
    app.emit(crate::host::TREE_CHANGED, ());

    let mut delivery: Option<&str> = None;
    if let Some(prompt) = initial_prompt {
        if crate::command_core::chat_start(app, &session.id, model, effort, false).is_ok() {
            delivery = app
                .chat()
                .send_identified(app, &session.id, prompt, Vec::new(), "queue", None)
                .ok();
        }
    }

    Ok(json!({
        "sessionId": session.id,
        "projectId": project_id,
        "worktreePath": worktree_path,
        "branch": branch,
        "baseRef": base_ref,
        "cwd": cwd,
        "delivery": delivery,
    }))
}

fn handle_worktrees_send_mail(
    app: &AppCtx,
    plugin_id: &str,
    args: &Value,
) -> Result<Value, (u16, String)> {
    let target_session_id = req_str(args, "targetSessionId")?;
    let text = req_str(args, "text")?;
    let steer = args.get("steer").and_then(Value::as_bool).unwrap_or(false);
    let sender_session_id = args
        .get("senderSessionId")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty());
    let message_id = args
        .get("messageId")
        .and_then(Value::as_str)
        .map(str::to_string)
        .unwrap_or_else(|| format!("msg-{}", uuid::Uuid::new_v4()));

    app.plugins().watch_session(plugin_id, target_session_id);

    if let Some(sender_id) = sender_session_id {
        let req = crate::agent::tell::Request {
            session_id: sender_id.to_string(),
            target: Some(target_session_id.to_string()),
            report: false,
            steer,
            round: None,
            message_id: message_id.clone(),
            text: text.to_string(),
        };
        if let Ok(res) = crate::agent::tell::send(app, &req) {
            return Ok(res);
        }
    }

    if !app.chat().is_alive(target_session_id) {
        crate::command_core::chat_start(app, target_session_id, None, None, false)
            .map_err(|e| (400, e))?;
    }
    let delivery = app
        .chat()
        .send_identified(
            app,
            target_session_id,
            text,
            Vec::new(),
            if steer { "steer" } else { "queue" },
            Some(&message_id),
        )
        .map_err(|e| (400, e))?;

    Ok(json!({
        "delivery": delivery,
        "messageId": message_id,
        "targetSessionId": target_session_id,
    }))
}

fn handle_worktrees_hand_over(
    app: &AppCtx,
    plugin_id: &str,
    args: &Value,
) -> Result<Value, (u16, String)> {
    let sid = req_str(args, "sessionId")?;
    let session = {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::get_session(&conn, sid)
            .map_err(|e| (500, e))?
            .ok_or_else(|| (404, "Session not found".to_string()))?
    };
    app.plugins().watch_session(plugin_id, &session.id);
    serde_json::to_value(&session).map_err(|e| (500, e.to_string()))
}

fn handle_sessions_touched_files(app: &AppCtx, args: &Value) -> Result<Value, (u16, String)> {
    let repo_root = req_str(args, "repoRoot")?;
    let root = PathBuf::from(repo_root)
        .canonicalize()
        .map_err(|e| (400, format!("Invalid repository root: {e}")))?;
    let rows: Vec<(String, String, String, Option<String>, Option<String>)> = {
        let conn = app.db().conn.lock().map_err(|e| (500, e.to_string()))?;
        let mut stmt = conn
            .prepare(
                "SELECT id, name, kind, agent_session_id, COALESCE(worktree_path, cwd) \
                 FROM sessions \
                 WHERE archived_at IS NULL AND agent_session_id IS NOT NULL AND agent_session_id <> ''",
            )
            .map_err(|e| (500, e.to_string()))?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))
            .map_err(|e| (500, e.to_string()))?;
        rows.filter_map(std::result::Result::ok).collect()
    };

    let mut owners: std::collections::HashMap<String, (String, String)> =
        std::collections::HashMap::new();
    let mut sessions = Vec::new();
    for (id, name, kind, agent, folder) in rows {
        let (Some(agent), Some(folder)) = (agent, folder) else {
            continue;
        };
        let Ok(folder) = PathBuf::from(&folder).canonicalize() else {
            continue;
        };
        if !folder.starts_with(&root) {
            continue;
        }
        let kind_value = SessionKind::from_db(&kind);
        let Ok(touched) = crate::agent::transcript::session_touched_files(kind_value, &agent)
        else {
            continue;
        };
        let mut count = 0usize;
        for (path, at) in touched {
            let absolute = if Path::new(&path).is_absolute() {
                PathBuf::from(&path)
            } else {
                folder.join(&path)
            };
            let absolute = absolute.canonicalize().unwrap_or(absolute);
            let Ok(relative) = absolute.strip_prefix(&root) else {
                continue;
            };
            let relative = relative.to_string_lossy().replace('\\', "/");
            count += 1;
            if owners
                .get(&relative)
                .is_none_or(|(_, previous)| at >= *previous)
            {
                owners.insert(relative, (id.clone(), at));
            }
        }
        if count > 0 {
            sessions.push(json!({ "id": id, "name": name, "kind": kind }));
        }
    }

    let owners_map: serde_json::Map<String, Value> = owners
        .into_iter()
        .map(|(rel, (sid, at))| (rel, json!({ "sessionId": sid, "editedAt": at })))
        .collect();
    Ok(json!({
        "sessions": sessions,
        "owners": owners_map,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::server::HookServer;
    use crate::db::Db;
    use crate::host::HeadlessHost;
    use std::sync::Arc;

    fn test_ctx() -> (AppCtx, PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "vlx_host_api_test_{}",
            uuid::Uuid::new_v4().simple()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        let db = Db::open(&dir.join("vlx-term.db")).unwrap();
        let host = Arc::new(HeadlessHost::new(dir.clone(), db));
        let ctx = AppCtx::Headless(Arc::clone(&host));
        host.set_hooks(HookServer::start(ctx.clone()).unwrap());
        (ctx, dir)
    }

    fn sample_manifest(perms: &[&str]) -> super::super::manifest::PluginManifest {
        serde_json::from_value(json!({
            "schemaVersion": 1,
            "id": "bots",
            "name": "Bots",
            "version": "0.1.0",
            "permissions": perms,
        }))
        .unwrap()
    }

    #[test]
    fn enforces_permissions_and_supports_antigravity_claude_codex_sessions() {
        let (ctx, dir) = test_ctx();
        let denied_manifest = sample_manifest(&[]);
        let err = dispatch_method(&ctx, "bots", &denied_manifest, "sessions.create_hidden_or_project", &json!({}))
            .unwrap_err();
        assert_eq!(err.0, 403);

        let full_manifest = sample_manifest(&["sessions", "projects", "worktrees", "notifications"]);
        // Verify Antigravity, Claude, and Codex are all created as first-class chat sessions.
        for kind in ["antigravity", "claude", "codex"] {
            let created = dispatch_method(
                &ctx,
                "bots",
                &full_manifest,
                "sessions.create_hidden_or_project",
                &json!({
                    "kind": kind,
                    "name": format!("Bot-{kind}"),
                    "cwd": dir.to_string_lossy(),
                }),
            )
            .unwrap();
            let sid = created["id"].as_str().unwrap();
            assert_eq!(created["engine"], json!("chat"));
            assert_eq!(created["projectId"], json!("vlx-system-plugin-bots"));

            // Configure runtime preamble and private MCP servers for each first-class agent.
            let cfg = dispatch_method(
                &ctx,
                "bots",
                &full_manifest,
                "sessions.configure_runtime",
                &json!({
                    "sessionId": sid,
                    "systemPreamble": "You are a helpful bot.",
                    "extraMcpServers": [{ "name": "local_tool", "command": "echo", "args": [] }],
                }),
            )
            .unwrap();
            assert_eq!(cfg["ok"], json!(true));
            assert_eq!(ctx.chat().plugin_extra_mcp_servers(sid).len(), 1);
            // Inline preamble is returned once for ACP/non-flag providers like Antigravity.
            let first = ctx.chat().take_inline_preamble_if_needed(sid);
            assert_eq!(first.as_deref(), Some("You are a helpful bot."));
            assert!(ctx.chat().take_inline_preamble_if_needed(sid).is_none());
        }

        // Hidden plugin collection must not leak into projects.list.
        let listed = dispatch_method(&ctx, "bots", &full_manifest, "projects.list", &json!({})).unwrap();
        let projects = listed["projects"].as_array().unwrap();
        assert!(!projects.iter().any(|p| p["id"] == json!("vlx-system-plugin-bots")));

        // agents.catalog is gated by `sessions` and returns VelaTerm's resolved agent runtimes.
        let denied_agents =
            dispatch_method(&ctx, "bots", &denied_manifest, "agents.catalog", &json!({})).unwrap_err();
        assert_eq!(denied_agents.0, 403);
        let catalog =
            dispatch_method(&ctx, "bots", &full_manifest, "agents.catalog", &json!({})).unwrap();
        let agents = catalog["agents"].as_array().unwrap();
        for expected in ["codex", "claude", "opencode", "antigravity", "deepseek", "copilot", "cursor", "zcode"] {
            let entry = agents
                .iter()
                .find(|a| a["agent"] == json!(expected))
                .unwrap_or_else(|| panic!("agents.catalog should include {expected}"));
            assert_eq!(entry["supportsChat"], json!(true));
            assert_eq!(entry["supportsAuditMcp"], json!(true));
        }
        if let Some(pi) = agents.iter().find(|a| a["agent"] == json!("pi")) {
            assert_eq!(pi["supportsAuditMcp"], json!(false));
        }

        // audit_read_only tool policy: allows read/search, readonly git, and injected MCP; denies mutations/shell.
        let allowed_mcp = vec!["cs".to_string()];
        assert!(crate::agent::chat::engine::audit_read_only_tool_allowed(
            Some("mcp__cs__create_finding"),
            &json!({}),
            &allowed_mcp,
        ));
        assert!(crate::agent::chat::engine::audit_read_only_tool_allowed(
            Some("read_file"),
            &json!({"path": "src/main.rs"}),
            &allowed_mcp,
        ));
        assert!(crate::agent::chat::engine::audit_read_only_tool_allowed(
            Some("bash"),
            &json!({"command": "git -C /tmp/repo diff HEAD~1"}),
            &allowed_mcp,
        ));
        assert!(!crate::agent::chat::engine::audit_read_only_tool_allowed(
            Some("bash"),
            &json!({"command": "git status && rm -rf /"}),
            &allowed_mcp,
        ));
        assert!(!crate::agent::chat::engine::audit_read_only_tool_allowed(
            Some("write_file"),
            &json!({"path": "foo.rs"}),
            &allowed_mcp,
        ));

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn creates_visible_project_sessions_and_checks_existence() {
        let (ctx, dir) = test_ctx();
        let repo_dir = dir.join("sample-repo");
        std::fs::create_dir_all(&repo_dir).unwrap();

        let sessions_only = sample_manifest(&["sessions"]);
        let full_manifest = sample_manifest(&["sessions", "projects", "worktrees"]);

        // projects.import_local requires `projects` permission.
        assert_eq!(
            dispatch_method(
                &ctx,
                "vlx-audit",
                &sessions_only,
                "projects.import_local",
                &json!({ "rootPath": repo_dir.to_string_lossy() }),
            )
            .unwrap_err()
            .0,
            403
        );

        let imported = dispatch_method(
            &ctx,
            "vlx-audit",
            &full_manifest,
            "projects.import_local",
            &json!({ "rootPath": repo_dir.to_string_lossy() }),
        )
        .unwrap();
        let project_id = imported["id"].as_str().unwrap().to_string();
        assert!(!project_id.starts_with(PLUGIN_COLLECTION_PREFIX));

        // Second import of the same directory returns the same project id.
        let imported_again = dispatch_method(
            &ctx,
            "vlx-audit",
            &full_manifest,
            "projects.import_local",
            &json!({ "rootPath": repo_dir.to_string_lossy() }),
        )
        .unwrap();
        assert_eq!(imported_again["id"], json!(project_id));

        // Worktree flag enforces `worktrees` permission.
        assert_eq!(
            dispatch_method(
                &ctx,
                "vlx-audit",
                &sessions_only,
                "sessions.create",
                &json!({
                    "agent": "claude",
                    "title": "Audit Fix",
                    "cwd": repo_dir.to_string_lossy(),
                    "worktree": true,
                }),
            )
            .unwrap_err()
            .0,
            403
        );

        // Create visible session under the matched normal project using autoImportProject.
        let sub_dir = repo_dir.join("src");
        std::fs::create_dir_all(&sub_dir).unwrap();
        let created = dispatch_method(
            &ctx,
            "vlx-audit",
            &full_manifest,
            "sessions.create",
            &json!({
                "agent": "codex",
                "title": "Audit Review · sample-repo",
                "cwd": sub_dir.to_string_lossy(),
                "autoImportProject": true,
                "permissionMode": "read-only",
                "model": "gpt-5.4",
                "effort": "high",
            }),
        )
        .unwrap();
        let sid = created["sessionId"].as_str().unwrap().to_string();
        assert_eq!(created["id"], json!(sid));
        assert_eq!(created["projectId"], json!(project_id));
        assert_eq!(created["name"], json!("Audit Review · sample-repo"));
        assert_eq!(created["permissionMode"], json!("read-only"));

        // Verify sessions.exists finds the created session and omits unknown ones.
        let exists = dispatch_method(
            &ctx,
            "vlx-audit",
            &full_manifest,
            "sessions.exists",
            &json!({ "sessionIds": [sid, "missing-session-id"] }),
        )
        .unwrap();
        let existing_ids = exists["existingIds"].as_array().unwrap();
        assert_eq!(existing_ids.len(), 1);
        assert_eq!(existing_ids[0], json!(sid));

        let _ = std::fs::remove_dir_all(dir);
    }
}

