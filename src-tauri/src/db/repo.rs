//! Data-access layer for project import, group/session CRUD, and tree queries.
//! Every function accepts `&Connection`; callers hold the mutex lock.

use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use super::system_collections;

use crate::models::{
    AgentPreset, Group, NodeKind, Project, Session, SessionKind, Tree, AGENT_PRESET_ICON_MAX_BYTES,
};

/// Converts Windows verbatim paths returned by `std::fs::canonicalize` into the ordinary form used
/// by the UI and persisted session configuration. Drive paths become `D:\dir`; verbatim UNC paths
/// become `\\server\share`. Other device namespaces (for example volume GUID paths) stay intact.
pub(crate) fn normalize_windows_verbatim_path(path: String) -> String {
    let Some(rest) = path.strip_prefix(r"\\?\") else {
        return path;
    };
    if let Some(unc) = rest
        .strip_prefix(r"UNC\")
        .or_else(|| rest.strip_prefix(r"unc\"))
    {
        return format!(r"\\{unc}");
    }
    let bytes = rest.as_bytes();
    if bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && matches!(bytes[2], b'\\' | b'/')
    {
        return rest.to_string();
    }
    path
}

fn normalize_optional_windows_verbatim_path(path: Option<String>) -> Option<String> {
    path.map(normalize_windows_verbatim_path)
}

fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// Use millisecond timestamps as initial sort_order so new nodes append monotonically.
fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn new_id() -> String {
    Uuid::new_v4().to_string()
}

/// Compare two directory paths for equality across trailing slashes and Windows path conventions.
fn same_root_path(a: &str, b: &str) -> bool {
    let norm = |s: &str| {
        let unified = s.trim().replace('\\', "/");
        if unified == "/" {
            return unified;
        }
        if unified.len() == 3 && unified.as_bytes()[1] == b':' && unified.as_bytes()[2] == b'/' {
            return unified;
        }
        unified.trim_end_matches('/').to_string()
    };
    let na = norm(a);
    let nb = norm(b);
    let win = cfg!(windows)
        || (na.len() >= 2 && na.as_bytes()[1] == b':')
        || (nb.len() >= 2 && nb.as_bytes()[1] == b':');
    if win {
        na.eq_ignore_ascii_case(&nb)
    } else {
        na == nb
    }
}

fn parse_extra_roots(raw: Option<String>) -> Vec<String> {
    let Some(text) = raw.as_deref().map(str::trim).filter(|s| !s.is_empty()) else {
        return Vec::new();
    };
    let parsed: Vec<String> = serde_json::from_str(text).unwrap_or_default();
    let mut out: Vec<String> = Vec::new();
    for item in parsed {
        let normalized = normalize_windows_verbatim_path(item.trim().to_string());
        if normalized.is_empty() || out.iter().any(|existing| same_root_path(existing, &normalized)) {
            continue;
        }
        out.push(normalized);
    }
    out
}

fn encode_extra_roots(roots: &[String]) -> Option<String> {
    if roots.is_empty() {
        None
    } else {
        serde_json::to_string(roots).ok()
    }
}

fn map_project(row: &Row) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        name: row.get(1)?,
        root_path: normalize_windows_verbatim_path(row.get(2)?),
        color: row.get(3)?,
        sort_order: row.get(4)?,
        collapsed: row.get::<_, i64>(5)? != 0,
        created_at: row.get(6)?,
        // Append the emoji marker at index 7 without shifting existing fields.
        mark: row.get(7)?,
        collection_id: row.get(8)?,
        working_dir: normalize_optional_windows_verbatim_path(row.get(9)?),
        extra_roots: parse_extra_roots(row.get(10)?),
    })
}

fn map_group(row: &Row) -> rusqlite::Result<Group> {
    Ok(Group {
        id: row.get(0)?,
        project_id: row.get(1)?,
        parent_group_id: row.get(2)?,
        name: row.get(3)?,
        sort_order: row.get(4)?,
        collapsed: row.get::<_, i64>(5)? != 0,
        created_at: row.get(6)?,
        // Append group worktree columns at indices 7/8 without shifting existing fields.
        worktree_path: normalize_optional_windows_verbatim_path(row.get(7)?),
        worktree_base_ref: row.get(8)?,
        // Append the emoji marker at index 9.
        mark: row.get(9)?,
        // Append the bound directory project at index 10.
        bound_project_id: row.get(10)?,
    })
}

fn map_session(row: &Row) -> rusqlite::Result<Session> {
    Ok(Session {
        id: row.get(0)?,
        project_id: row.get(1)?,
        group_id: row.get(2)?,
        name: row.get(3)?,
        shell: row.get(4)?,
        cwd: normalize_optional_windows_verbatim_path(row.get(5)?),
        env_json: row.get(6)?,
        init_cmd: row.get(7)?,
        hotkey: row.get(8)?,
        sort_order: row.get(9)?,
        created_at: row.get(10)?,
        // Append kind at SELECT index 11 without disturbing older indices.
        kind: SessionKind::from_db(&row.get::<_, String>(11)?),
        // Append agent_session_id at index 12.
        agent_session_id: row.get(12)?,
        // Append three session-hierarchy columns at indices 13/14/15.
        parent_session_id: row.get(13)?,
        collapsed: row.get::<_, i64>(14)? != 0,
        worktree_path: normalize_optional_windows_verbatim_path(row.get(15)?),
        // Append archived_at at index 16.
        archived_at: row.get(16)?,
        // Append the browser node's last URL at index 17.
        browser_url: row.get(17)?,
        // Append custom agent arguments at index 18.
        agent_args: row.get(18)?,
        // Append permission mode at index 19.
        permission_mode: row.get(19)?,
        // Append the full worktree baseline ref at index 20.
        worktree_base_ref: row.get(20)?,
        // Append the emoji marker at index 21.
        mark: row.get(21)?,
        // Append the agent preset link and per-session executable at indices 22/23.
        agent_preset_id: row.get(22)?,
        agent_path: normalize_optional_windows_verbatim_path(row.get(23)?),
        // Append the driving engine at index 24.
        engine: row.get(24)?,
        // Append the Codex collaboration style at index 25.
        collaboration_mode: row.get(25)?,
        // Append the recording the current engine cannot resume at index 26.
        legacy_agent_session_id: row.get(26)?,
        // Append the activity timestamp (milliseconds) at index 27.
        last_active_at: row.get(27)?,
        // Append attached multi-root directories at index 28.
        extra_roots: parse_extra_roots(row.get(28)?),
        // Append optional tab tint color (e.g. Claude /color) at index 29.
        tab_color: row.get(29)?,
        // Append whether this session is muted (never enters Pending) at index 30.
        muted: row.get::<_, i64>(30)? != 0,
        orchestration_role: None,
    })
}

/// Session-column list whose order must match `map_session`; shared by tree/archive queries.
const SESSION_COLUMNS: &str = "id, project_id, group_id, name, shell, cwd, env_json, init_cmd, \
     hotkey, sort_order, created_at, kind, agent_session_id, \
     parent_session_id, collapsed, worktree_path, archived_at, browser_url, agent_args, \
     permission_mode, worktree_base_ref, mark, agent_preset_id, agent_path, engine, collaboration_mode, legacy_agent_session_id, \
     last_active_at, extra_roots, tab_color, muted";

/// Import an existing directory as a project, using its directory name.
pub fn import_project(conn: &Connection, root_path: &str) -> Result<Project, String> {
    let path = Path::new(root_path);
    if !path.is_dir() {
        return Err(format!("Directory does not exist: {root_path}"));
    }
    let canonical = path
        .canonicalize()
        .map_err(|e| format!("Failed to resolve project directory {root_path}: {e}"))?;

    // Legacy roots may be relative, symlinked, or differently separated. Canonicalize each existing
    // root before comparison so the CLI switches to the project instead of importing a duplicate.
    let mut stmt = conn
        .prepare(
            "SELECT id, name, root_path, color, sort_order, collapsed, created_at, mark, collection_id, working_dir, extra_roots FROM projects",
        )
        .map_err(|e| format!("Failed to inspect existing projects: {e}"))?;
    let existing = stmt
        .query_map([], map_project)
        .map_err(|e| format!("Failed to inspect existing projects: {e}"))?;
    for row in existing {
        let project = row.map_err(|e| format!("Failed to read existing project: {e}"))?;
        let old = Path::new(&project.root_path);
        if old.canonicalize().ok().as_deref() == Some(canonical.as_path()) {
            return Ok(project);
        }
    }

    let name = canonical
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("project")
        .to_string();

    let id = new_id();
    let project = Project {
        collection_id: system_collections::default_parent(conn, &id, None)?.map(str::to_string),
        id,
        name,
        root_path: normalize_windows_verbatim_path(canonical.to_string_lossy().into_owned()),
        color: None,
        sort_order: now_millis(),
        collapsed: false,
        mark: None,
        working_dir: None,
        extra_roots: Vec::new(),
        created_at: now_secs(),
    };

    conn.execute(
        "INSERT INTO projects (id, name, root_path, color, sort_order, collapsed, created_at, collection_id, working_dir)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7, ?8)",
        params![
            project.id,
            project.name,
            project.root_path,
            project.color,
            project.sort_order,
            project.created_at,
            project.collection_id,
            project.working_dir,
        ],
    )
    .map_err(|e| format!("Failed to write project: {e}"))?;

    Ok(project)
}

/// Normalize and validate an optional collection working directory. Empty or whitespace-only input
/// clears the binding (`Ok(None)`). Non-empty input expands a leading `~`, requires an existing
/// directory on disk, and canonicalizes the path for consistent comparisons and display.
fn normalize_collection_working_dir(raw: Option<&str>) -> Result<Option<String>, String> {
    let Some(trimmed) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let expanded = if trimmed == "~" || trimmed.starts_with("~/") || trimmed.starts_with("~\\") {
        crate::host::home_dir()
            .map(|home| if trimmed == "~" { home } else { home.join(&trimmed[2..]) })
            .unwrap_or_else(|| std::path::PathBuf::from(trimmed))
    } else {
        std::path::PathBuf::from(trimmed)
    };
    if !expanded.is_dir() {
        return Err(format!("Directory does not exist: {trimmed}"));
    }
    let canonical = expanded
        .canonicalize()
        .map_err(|e| format!("Failed to resolve directory {trimmed}: {e}"))?;
    Ok(Some(normalize_windows_verbatim_path(
        canonical.to_string_lossy().into_owned(),
    )))
}

/// Create a collection: a sidebar container for projects and direct groups/sessions.
/// `root_path` stays empty so every reader continues to distinguish collections from folder projects;
/// an optional `working_dir` sets the default working directory for sessions created inside the collection
/// (and inherited by child collections that leave their own `working_dir` unset).
/// Creation rejects names already used by a live collection (see `collection_name_taken`).
pub fn create_virtual_project(conn: &Connection, name: &str) -> Result<Project, String> {
    create_virtual_project_inner(conn, name, None)
}

fn create_virtual_project_inner(
    conn: &Connection,
    name: &str,
    working_dir: Option<&str>,
) -> Result<Project, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Collection name must not be empty".to_string());
    }
    if collection_name_taken(conn, trimmed, None)? {
        return Err(DUPLICATE_COLLECTION_NAME.to_string());
    }
    let working_dir = normalize_collection_working_dir(working_dir)?;
    let id = new_id();
    let project = Project {
        collection_id: system_collections::default_parent(conn, &id, None)?.map(str::to_string),
        id,
        name: trimmed.to_string(),
        root_path: String::new(),
        color: None,
        sort_order: now_millis(),
        collapsed: false,
        mark: None,
        working_dir,
        extra_roots: Vec::new(),
        created_at: now_secs(),
    };

    conn.execute(
        "INSERT INTO projects (id, name, root_path, color, sort_order, collapsed, created_at, collection_id, working_dir)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7, ?8)",
        params![
            project.id,
            project.name,
            project.root_path,
            project.color,
            project.sort_order,
            project.created_at,
            project.collection_id,
            project.working_dir,
        ],
    )
    .map_err(|e| format!("Failed to write project: {e}"))?;

    Ok(project)
}

const DUPLICATE_COLLECTION_NAME: &str = "A collection with this name already exists";

/// Whether another live collection already uses `name`. Comparison ignores surrounding whitespace and case, so
/// "Research" and " research" count as the same name. `exclude_id` skips the collection being renamed.
fn collection_name_taken(conn: &Connection, name: &str, exclude_id: Option<&str>) -> Result<bool, String> {
    let wanted = name.trim().to_lowercase();
    let mut stmt = conn
        .prepare("SELECT id, name FROM projects WHERE root_path = '' AND deleted_at IS NULL")
        .map_err(|e| format!("Failed to query collections: {e}"))?;
    let rows = stmt
        .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
        .map_err(|e| format!("Failed to query collections: {e}"))?;
    for r in rows {
        let (id, existing) = r.map_err(|e| format!("Failed to read collection: {e}"))?;
        if Some(id.as_str()) != exclude_id && existing.trim().to_lowercase() == wanted {
            return Ok(true);
        }
    }
    Ok(false)
}

/// Create a group, top-level when parent_group_id is absent. Optional worktree fields establish the
/// group's default session workspace and sidebar tag.
///
/// Production uses this full signature; tests retain the four-argument wrapper with no worktree.
pub fn create_group_full(
    conn: &Connection,
    project_id: &str,
    parent_group_id: Option<&str>,
    name: &str,
    worktree_path: Option<&str>,
    worktree_base_ref: Option<&str>,
) -> Result<Group, String> {
    let group = Group {
        id: new_id(),
        project_id: project_id.to_string(),
        parent_group_id: parent_group_id.map(|s| s.to_string()),
        name: name.to_string(),
        sort_order: now_millis(),
        collapsed: false,
        created_at: now_secs(),
        worktree_path: worktree_path
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string()),
        worktree_base_ref: worktree_base_ref
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string()),
        mark: None,
        bound_project_id: None,
    };

    conn.execute(
        "INSERT INTO groups (id, project_id, parent_group_id, name, sort_order, collapsed, worktree_path, worktree_base_ref, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6, ?7, ?8)",
        params![
            group.id,
            group.project_id,
            group.parent_group_id,
            group.name,
            group.sort_order,
            group.worktree_path,
            group.worktree_base_ref,
            group.created_at,
        ],
    )
    .map_err(|e| format!("Failed to write group: {e}"))?;

    Ok(group)
}

/// Test-only compatibility wrapper that creates a group without worktree fields.
#[cfg(test)]
pub fn create_group(
    conn: &Connection,
    project_id: &str,
    parent_group_id: Option<&str>,
    name: &str,
) -> Result<Group, String> {
    create_group_full(conn, project_id, parent_group_id, name, None, None)
}

fn new_session_sort_order(
    conn: &Connection,
    project_id: &str,
    group_id: Option<&str>,
    parent_session_id: Option<&str>,
) -> Result<i64, String> {
    if !app_setting_enabled(conn, "newSessionsAtTop") {
        return Ok(now_millis());
    }

    let first: Option<i64> = conn
        .query_row(
            "SELECT MIN(sort_order) FROM sessions
             WHERE project_id = ?1 AND group_id IS ?2 AND parent_session_id IS ?3
               AND archived_at IS NULL",
            params![project_id, group_id, parent_session_id.filter(|id| !id.is_empty())],
            |row| row.get(0),
        )
        .map_err(|err| err.to_string())?;
    Ok(first.map_or_else(now_millis, |order| order.saturating_sub(1000)))
}

/// Create session configuration under a group or at project root.
///
/// Test-only legacy wrapper without custom agent arguments; production uses `create_session_full`.
#[cfg(test)]
#[allow(clippy::too_many_arguments)]
pub fn create_session(
    conn: &Connection,
    project_id: &str,
    group_id: Option<&str>,
    name: &str,
    kind: SessionKind,
    shell: Option<&str>,
    cwd: Option<&str>,
    init_cmd: Option<&str>,
    parent_session_id: Option<&str>,
    worktree_path: Option<&str>,
) -> Result<Session, String> {
    create_session_full(
        conn,
        project_id,
        group_id,
        name,
        kind,
        shell,
        cwd,
        init_cmd,
        parent_session_id,
        worktree_path,
        None,
        None,
        None,
        None,
        None,
        None,
    )
}

/// Create full session configuration including custom agent arguments and permission mode. Agent
/// launch splits arguments into command-line words and maps permissions to agent-specific flags.
#[allow(clippy::too_many_arguments)]
pub fn create_session_full(
    conn: &Connection,
    project_id: &str,
    group_id: Option<&str>,
    name: &str,
    kind: SessionKind,
    shell: Option<&str>,
    cwd: Option<&str>,
    init_cmd: Option<&str>,
    parent_session_id: Option<&str>,
    worktree_path: Option<&str>,
    agent_args: Option<&str>,
    permission_mode: Option<&str>,
    worktree_base_ref: Option<&str>,
    agent_preset_id: Option<&str>,
    agent_path: Option<&str>,
    // How the agent is driven. Empty or unrecognized means the terminal engine, which is what every
    // session used before the chat engine existed and what a plain terminal always uses.
    engine: Option<&str>,
) -> Result<Session, String> {
    create_session_identified(conn, &new_id(), project_id, group_id, name, kind, shell, cwd,
        init_cmd, parent_session_id, worktree_path, agent_args, permission_mode,
        worktree_base_ref, agent_preset_id, agent_path, engine)
}

/// Reject placing a top-level session directly inside a collection that holds only projects,
/// sub-collections and groups (`Projects` and user collections). Folder projects, `Tasks`, `Chat`
/// and plugin-owned collections still accept direct sessions, and child sessions under a legacy
/// collection-root session keep working.
pub fn guard_direct_session_container(
    conn: &Connection,
    project_id: &str,
    group_id: Option<&str>,
    parent_session_id: Option<&str>,
) -> Result<(), String> {
    let has_group = group_id.is_some_and(|s| !s.trim().is_empty());
    let has_parent = parent_session_id.is_some_and(|s| !s.trim().is_empty());
    if has_group || has_parent || system_collections::allows_direct_sessions(project_id) {
        return Ok(());
    }
    let root_path: Option<String> = conn
        .query_row(
            "SELECT root_path FROM projects WHERE id = ?1 AND deleted_at IS NULL",
            params![project_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read project: {e}"))?;
    if root_path.as_deref().is_some_and(|r| r.trim().is_empty()) {
        return Err(
            "Collections hold projects and groups only; place sessions in a project or group"
                .into(),
        );
    }
    Ok(())
}

/// Insert a preallocated session identity inside the caller's result-binding transaction.
#[allow(clippy::too_many_arguments)]
pub fn create_session_identified(
    conn: &Connection,
    id: &str,
    project_id: &str,
    group_id: Option<&str>,
    name: &str,
    kind: SessionKind,
    shell: Option<&str>,
    cwd: Option<&str>,
    init_cmd: Option<&str>,
    parent_session_id: Option<&str>,
    worktree_path: Option<&str>,
    agent_args: Option<&str>,
    permission_mode: Option<&str>,
    worktree_base_ref: Option<&str>,
    agent_preset_id: Option<&str>,
    agent_path: Option<&str>,
    // How the agent is driven. Empty or unrecognized means the terminal engine, which is what every
    // session used before the chat engine existed and what a plain terminal always uses.
    engine: Option<&str>,
) -> Result<Session, String> {
    crate::agent::permission_catalog::validate(kind, permission_mode)?;
    guard_direct_session_container(conn, project_id, group_id, parent_session_id)?;
    let explicit_cwd = cwd.map(|s| s.to_string()).filter(|s| !s.is_empty());
    // Sessions created inside a collection without an explicit directory inherit the root of the project their
    // group is bound to, else the bound directory of that collection or its nearest ancestor collection. Browser
    // nodes have no working directory.
    let resolved_cwd = match explicit_cwd {
        Some(dir) => Some(dir),
        None if kind != SessionKind::Browser => collection_session_dir(conn, project_id, group_id)?,
        None => None,
    };
    let session = Session {
        id: id.to_string(),
        project_id: project_id.to_string(),
        group_id: group_id.map(|s| s.to_string()),
        name: name.to_string(),
        kind,
        shell: shell.map(|s| s.to_string()).filter(|s| !s.is_empty()),
        cwd: resolved_cwd,
        env_json: None,
        init_cmd: init_cmd.map(|s| s.to_string()).filter(|s| !s.is_empty()),
        agent_args: agent_args.map(|s| s.to_string()).filter(|s| !s.is_empty()),
        permission_mode: permission_mode
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty()),
        collaboration_mode: None,
        hotkey: None,
        agent_session_id: None,
        legacy_agent_session_id: None,
        parent_session_id: parent_session_id
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty()),
        collapsed: false,
        worktree_path: worktree_path
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty()),
        worktree_base_ref: worktree_base_ref
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty()),
        archived_at: None,
        browser_url: None,
        mark: None,
        extra_roots: Vec::new(),
        tab_color: None,
        muted: false,
        orchestration_role: None,
        last_active_at: None,
        // A preset's launch values are copied here by the caller; this ID is display data only.
        agent_preset_id: agent_preset_id
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty()),
        agent_path: agent_path.map(|s| s.to_string()).filter(|s| !s.is_empty()),
        // An agent without a terminal interface can only be driven as a conversation, whatever was asked.
        engine: match engine.map(str::trim) {
            _ if !kind.has_terminal_interface() => "chat".to_string(),
            Some("chat") => "chat".to_string(),
            _ => "tui".to_string(),
        },
        sort_order: new_session_sort_order(conn, project_id, group_id, parent_session_id)?,
        created_at: now_secs(),
    };

    conn.execute(
        "INSERT INTO sessions
           (id, project_id, group_id, name, kind, shell, cwd, env_json, init_cmd, hotkey, parent_session_id, collapsed, worktree_path, sort_order, created_at, agent_args, permission_mode, worktree_base_ref, agent_preset_id, agent_path, engine)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)",
        params![
            session.id,
            session.project_id,
            session.group_id,
            session.name,
            session.kind.as_str(),
            session.shell,
            session.cwd,
            session.env_json,
            session.init_cmd,
            session.hotkey,
            session.parent_session_id,
            session.collapsed as i64,
            session.worktree_path,
            session.sort_order,
            session.created_at,
            session.agent_args,
            session.permission_mode,
            session.worktree_base_ref,
            session.agent_preset_id,
            session.agent_path,
            session.engine,
        ],
    )
    .map_err(|e| format!("Failed to write session: {e}"))?;

    Ok(session)
}

/// Create an empty chat session from an existing session's launch and placement configuration.
///
/// This is the database half of the client `/clear` command. The old row remains an exact archived
/// record, while the replacement keeps its sibling position, working directory, worktree, executable,
/// arguments, permissions, collaboration style, preset, marker, and hotkey. Conversation identity is
/// deliberately omitted.
pub fn create_fresh_chat_session(
    conn: &Connection,
    source: &Session,
    name: &str,
) -> Result<Session, String> {
    if !source.kind.supports_chat() || source.engine != "chat"
    {
        return Err("Only chat sessions can be cleared".to_string());
    }

    let session = Session {
        id: new_id(),
        project_id: source.project_id.clone(),
        group_id: source.group_id.clone(),
        name: name.to_string(),
        kind: source.kind,
        shell: source.shell.clone(),
        cwd: source.cwd.clone(),
        env_json: source.env_json.clone(),
        init_cmd: source.init_cmd.clone(),
        agent_args: source.agent_args.clone(),
        permission_mode: source.permission_mode.clone(),
        collaboration_mode: source.collaboration_mode.clone(),
        agent_preset_id: source.agent_preset_id.clone(),
        agent_path: source.agent_path.clone(),
        hotkey: source.hotkey.clone(),
        engine: "chat".to_string(),
        agent_session_id: None,
        legacy_agent_session_id: None,
        parent_session_id: source.parent_session_id.clone(),
        collapsed: false,
        worktree_path: source.worktree_path.clone(),
        worktree_base_ref: source.worktree_base_ref.clone(),
        archived_at: None,
        browser_url: None,
        mark: source.mark.clone(),
        extra_roots: source.extra_roots.clone(),
        tab_color: source.tab_color.clone(),
        muted: source.muted,
        orchestration_role: None,
        // A fresh line of work starts without activity, even when the source has a timestamp.
        last_active_at: None,
        // The archived source disappears from the live tree, so reusing its order puts the fresh session
        // in the same sidebar position instead of making `/clear` move the reader elsewhere.
        sort_order: source.sort_order,
        created_at: now_secs(),
    };

    conn.execute(
        "INSERT INTO sessions
           (id, project_id, group_id, name, kind, shell, cwd, env_json, init_cmd, hotkey,
            parent_session_id, collapsed, worktree_path, worktree_base_ref, sort_order, created_at,
            agent_args, permission_mode, collaboration_mode, mark, agent_preset_id, agent_path, engine, extra_roots, muted)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0, ?12, ?13, ?14, ?15,
                 ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24)",
        params![
            session.id,
            session.project_id,
            session.group_id,
            session.name,
            session.kind.as_str(),
            session.shell,
            session.cwd,
            session.env_json,
            session.init_cmd,
            session.hotkey,
            session.parent_session_id,
            session.worktree_path,
            session.worktree_base_ref,
            session.sort_order,
            session.created_at,
            session.agent_args,
            session.permission_mode,
            session.collaboration_mode,
            session.mark,
            session.agent_preset_id,
            session.agent_path,
            session.engine,
            encode_extra_roots(&session.extra_roots),
            if session.muted { 1 } else { 0 },
        ],
    )
    .map_err(|e| format!("Failed to create fresh chat session: {e}"))?;
    copy_codex_chat_settings(conn, &source.id, &session.id)?;
    crate::agent::session_settings::copy(conn, &source.id, &session.id)?;

    Ok(session)
}

/// Persist an in-memory `eph-` session using its frontend-supplied ID. Preserving that PTY key turns
/// it permanent without restarting or losing context. Store configuration only; runtime state remains
/// in memory.
#[allow(clippy::too_many_arguments)]
pub fn persist_session(
    conn: &Connection,
    id: &str,
    project_id: &str,
    group_id: Option<&str>,
    name: &str,
    kind: SessionKind,
    shell: Option<&str>,
    cwd: Option<&str>,
    init_cmd: Option<&str>,
    parent_session_id: Option<&str>,
) -> Result<Session, String> {
    guard_direct_session_container(conn, project_id, group_id, parent_session_id)?;
    let explicit_cwd = cwd.map(|s| s.to_string()).filter(|s| !s.is_empty());
    let resolved_cwd = match explicit_cwd {
        Some(dir) => Some(dir),
        None if kind != SessionKind::Browser => collection_session_dir(conn, project_id, group_id)?,
        None => None,
    };
    let session = Session {
        id: id.to_string(),
        project_id: project_id.to_string(),
        group_id: group_id.map(|s| s.to_string()).filter(|s| !s.is_empty()),
        name: name.to_string(),
        kind,
        shell: shell.map(|s| s.to_string()).filter(|s| !s.is_empty()),
        cwd: resolved_cwd,
        env_json: None,
        init_cmd: init_cmd.map(|s| s.to_string()).filter(|s| !s.is_empty()),
        // An ephemeral session was never created from a preset and uses the per-kind default executable.
        agent_preset_id: None,
        agent_path: None,
        agent_args: None,
        permission_mode: None,
        collaboration_mode: None,
        engine: "tui".to_string(),
        hotkey: None,
        agent_session_id: None,
        legacy_agent_session_id: None,
        parent_session_id: parent_session_id
            .map(|s| s.to_string())
            .filter(|s| !s.is_empty()),
        collapsed: false,
        worktree_path: None,
        worktree_base_ref: None,
        archived_at: None,
        browser_url: None,
        mark: None,
        extra_roots: Vec::new(),
        tab_color: None,
        muted: false,
        orchestration_role: None,
        last_active_at: None,
        sort_order: new_session_sort_order(conn, project_id, group_id, parent_session_id)?,
        created_at: now_secs(),
    };

    conn.execute(
        "INSERT INTO sessions
           (id, project_id, group_id, name, kind, shell, cwd, env_json, init_cmd, hotkey, parent_session_id, collapsed, worktree_path, sort_order, created_at, agent_args, permission_mode)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
        params![
            session.id,
            session.project_id,
            session.group_id,
            session.name,
            session.kind.as_str(),
            session.shell,
            session.cwd,
            session.env_json,
            session.init_cmd,
            session.hotkey,
            session.parent_session_id,
            session.collapsed as i64,
            session.worktree_path,
            session.sort_order,
            session.created_at,
            session.agent_args,
            session.permission_mode,
        ],
    )
    .map_err(|e| format!("Failed to persist session: {e}"))?;

    Ok(session)
}

/// Update session name, shell, cwd, launch command, custom agent arguments, and permission mode.
#[allow(clippy::too_many_arguments)]
pub fn update_session(
    conn: &Connection,
    id: &str,
    name: &str,
    shell: Option<&str>,
    cwd: Option<&str>,
    init_cmd: Option<&str>,
    agent_args: Option<&str>,
    permission_mode: Option<&str>,
) -> Result<(), String> {
    if let Some(kind) = get_session_kind(conn, id)? {
        crate::agent::permission_catalog::validate(kind, permission_mode)?;
    }
    conn.execute(
        "UPDATE sessions SET name = ?1, shell = ?2, cwd = ?3, init_cmd = ?4, agent_args = ?5, permission_mode = ?6 WHERE id = ?7",
        params![name, shell, cwd, init_cmd, agent_args, permission_mode, id],
    )
    .map_err(|e| format!("Failed to update session: {e}"))?;
    Ok(())
}

/// The directory a project lives in, or None for a project that has none (a collection) or is unknown.
pub fn get_project_root(conn: &Connection, project_id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT root_path FROM projects WHERE id = ?1",
        params![project_id],
        |row| row.get::<_, Option<String>>(0),
    )
    .optional()
    .map(|opt| opt.flatten().filter(|p| !p.trim().is_empty()))
    .map_err(|e| format!("Failed to read project root: {e}"))
}

/// Bound working directory for a collection, walking up `collection_id` to the nearest ancestor
/// collection that has one. Returns `Ok(None)` for folder projects (which use `root_path`), unknown
/// IDs, or collections whose ancestor chain has no bound directory.
pub fn resolve_collection_working_dir(conn: &Connection, project_id: &str) -> Result<Option<String>, String> {
    let mut seen = HashSet::new();
    let mut current = Some(project_id.to_string());
    let mut first = true;
    while let Some(id) = current {
        if !seen.insert(id.clone()) {
            return Ok(None);
        }
        let row: Option<(String, Option<String>, Option<String>)> = conn
            .query_row(
                "SELECT root_path, working_dir, collection_id FROM projects WHERE id = ?1 AND deleted_at IS NULL",
                params![id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()
            .map_err(|e| format!("Failed to read collection working directory: {e}"))?;
        let Some((root_path, working_dir, parent_id)) = row else {
            return Ok(None);
        };
        if first && !root_path.trim().is_empty() {
            return Ok(None);
        }
        first = false;
        if let Some(dir) = working_dir
            .map(normalize_windows_verbatim_path)
            .filter(|s| !s.trim().is_empty())
        {
            return Ok(Some(dir));
        }
        current = parent_id;
    }
    Ok(None)
}

/// Default directory for a session filed under a collection: the root of the project its group (or the nearest
/// ancestor group) is bound to, else the collection's bound working directory. `Ok(None)` for folder projects,
/// whose sessions fall back to `root_path`.
fn collection_session_dir(conn: &Connection, project_id: &str, group_id: Option<&str>) -> Result<Option<String>, String> {
    if get_project_root(conn, project_id)?.is_some() {
        return Ok(None);
    }
    if let Some((_, _, root)) = group_id.map(|g| group_bound_project(conn, g)).transpose()?.flatten() {
        return Ok(Some(root));
    }
    resolve_collection_working_dir(conn, project_id)
}

/// Effective working directory for a project or collection: `root_path` for folder projects, or the
/// nearest bound `working_dir` walking up `collection_id` for collections.
pub fn resolve_project_working_dir(conn: &Connection, project_id: &str) -> Result<Option<String>, String> {
    if let Some(root) = get_project_root(conn, project_id)? {
        return Ok(Some(root));
    }
    resolve_collection_working_dir(conn, project_id)
}

/// Persist a session's permission mode on its own, without rewriting the rest of the row.
pub fn set_permission_mode(conn: &Connection, id: &str, mode: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE sessions SET permission_mode = ?1 WHERE id = ?2",
        params![mode, id],
    )
    .map_err(|e| format!("Failed to update permission mode: {e}"))?;
    Ok(())
}

/// Read authoritative per-conversation Codex choices, including explicit default values.
pub fn codex_chat_settings(conn: &Connection, id: &str) -> Result<(Option<String>, Option<String>), String> {
    conn.query_row("SELECT service_tier, personality FROM chat_codex_settings WHERE session_id = ?1",
        [id], |row| Ok((row.get(0)?, row.get(1)?)))
        .optional().map(|value| value.unwrap_or_default()).map_err(|e| e.to_string())
}

/// Save one choice without resetting the other; only Codex sessions accept these settings.
pub fn set_codex_chat_setting(conn: &Connection, id: &str, field: &str, value: Option<&str>) -> Result<(), String> {
    if get_session_kind(conn, id)? != Some(SessionKind::Codex) {
        return Err("These settings are available only for Codex conversations".into());
    }
    let sql = match field {
        "service_tier" => "INSERT INTO chat_codex_settings(session_id, service_tier) VALUES (?1, ?2) ON CONFLICT(session_id) DO UPDATE SET service_tier = excluded.service_tier",
        "personality" => "INSERT INTO chat_codex_settings(session_id, personality) VALUES (?1, ?2) ON CONFLICT(session_id) DO UPDATE SET personality = excluded.personality",
        _ => return Err("Unknown Codex setting".into()),
    };
    conn.execute(sql, params![id, value]).map_err(|e| e.to_string())?;
    Ok(())
}

fn copy_codex_chat_settings(conn: &Connection, source: &str, target: &str) -> Result<(), String> {
    conn.execute("INSERT INTO chat_codex_settings(session_id, service_tier, personality) SELECT ?2, service_tier, personality FROM chat_codex_settings WHERE session_id = ?1",
        params![source, target]).map_err(|e| e.to_string())?;
    Ok(())
}

/// Persist a Codex session's collaboration style independently of its permission mode.
pub fn set_collaboration_mode(conn: &Connection, id: &str, mode: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE sessions SET collaboration_mode = ?1 WHERE id = ?2",
        params![mode, id],
    )
    .map_err(|e| format!("Failed to update collaboration mode: {e}"))?;
    Ok(())
}

/// Choose how an agent session is driven. See `Session::engine`.
///
/// Switching engines does not touch the conversation: the recording is the same file either way, so the
/// next launch resumes exactly where the previous engine left off.
pub fn set_session_engine(conn: &Connection, id: &str, engine: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE sessions SET engine = ?1 WHERE id = ?2",
        params![engine, id],
    )
    .map_err(|e| format!("Failed to update session engine: {e}"))?;
    Ok(())
}

/// Read custom launch arguments, returning Ok(None) when absent or unset.
pub fn get_agent_args(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT agent_args FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, Option<String>>(0),
    )
    .optional()
    .map(|opt| opt.flatten())
    .map_err(|e| format!("Failed to read agent args: {e}"))
}

/// Column list for `agent_presets`, matching `map_agent_preset`.
const AGENT_PRESET_COLUMNS: &str =
    "id, name, base_kind, exec_path, agent_args, permission_mode, icon, sort_order, created_at";

fn map_agent_preset(row: &rusqlite::Row) -> rusqlite::Result<AgentPreset> {
    Ok(AgentPreset {
        id: row.get(0)?,
        name: row.get(1)?,
        base_kind: SessionKind::from_db(&row.get::<_, String>(2)?),
        exec_path: normalize_optional_windows_verbatim_path(row.get(3)?),
        agent_args: row.get(4)?,
        permission_mode: row.get(5)?,
        icon: row.get(6)?,
        sort_order: row.get(7)?,
        created_at: row.get(8)?,
    })
}

/// All presets in menu order.
pub fn list_agent_presets(conn: &Connection) -> Result<Vec<AgentPreset>, String> {
    let sql = format!("SELECT {AGENT_PRESET_COLUMNS} FROM agent_presets ORDER BY sort_order, created_at");
    let mut stmt = conn
        .prepare(&sql)
        .map_err(|e| format!("Failed to query agent presets: {e}"))?;
    let rows = stmt
        .query_map([], map_agent_preset)
        .map_err(|e| format!("Failed to read agent presets: {e}"))?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| format!("Failed to read agent presets: {e}"))
}

/// Reject an oversized icon rather than storing a row that would be expensive to sync.
fn check_icon(icon: Option<&str>) -> Result<(), String> {
    match icon {
        Some(v) if v.len() > AGENT_PRESET_ICON_MAX_BYTES => Err(format!(
            "Icon is too large ({} KB); the limit is {} KB",
            v.len() / 1024,
            AGENT_PRESET_ICON_MAX_BYTES / 1024
        )),
        _ => Ok(()),
    }
}

/// A preset needs a name to be selectable in the menu at all.
fn check_name(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Preset name cannot be empty".to_string());
    }
    Ok(trimmed.to_string())
}

/// Create a preset, appended after the existing ones.
pub fn create_agent_preset(
    conn: &Connection,
    name: &str,
    base_kind: SessionKind,
    exec_path: Option<&str>,
    agent_args: Option<&str>,
    permission_mode: Option<&str>,
    icon: Option<&str>,
) -> Result<AgentPreset, String> {
    check_icon(icon)?;
    let preset = AgentPreset {
        id: new_id(),
        name: check_name(name)?,
        base_kind,
        exec_path: exec_path.map(str::to_string).filter(|s| !s.is_empty()),
        agent_args: agent_args.map(str::to_string).filter(|s| !s.is_empty()),
        permission_mode: permission_mode.map(str::to_string).filter(|s| !s.is_empty()),
        icon: icon.map(str::to_string).filter(|s| !s.is_empty()),
        sort_order: now_millis(),
        created_at: now_secs(),
    };
    conn.execute(
        "INSERT INTO agent_presets
           (id, name, base_kind, exec_path, agent_args, permission_mode, icon, sort_order, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![
            preset.id,
            preset.name,
            preset.base_kind.as_str(),
            preset.exec_path,
            preset.agent_args,
            preset.permission_mode,
            preset.icon,
            preset.sort_order,
            preset.created_at,
        ],
    )
    .map_err(|e| format!("Failed to write agent preset: {e}"))?;
    Ok(preset)
}

/// Update a preset in place. Sessions already created from it keep their copied values and are unaffected.
#[allow(clippy::too_many_arguments)]
pub fn update_agent_preset(
    conn: &Connection,
    id: &str,
    name: &str,
    exec_path: Option<&str>,
    agent_args: Option<&str>,
    permission_mode: Option<&str>,
    icon: Option<&str>,
) -> Result<(), String> {
    check_icon(icon)?;
    let name = check_name(name)?;
    let n = conn
        .execute(
            "UPDATE agent_presets
               SET name = ?1, exec_path = ?2, agent_args = ?3, permission_mode = ?4, icon = ?5
             WHERE id = ?6",
            params![name, exec_path, agent_args, permission_mode, icon, id],
        )
        .map_err(|e| format!("Failed to update agent preset: {e}"))?;
    if n == 0 {
        return Err("Agent preset no longer exists".to_string());
    }
    Ok(())
}

/// Delete a preset. Sessions created from it keep running: they hold their own copy of every launch value
/// and only lose the preset's name and icon in the sidebar.
pub fn delete_agent_preset(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM agent_presets WHERE id = ?1", params![id])
        .map_err(|e| format!("Failed to delete agent preset: {e}"))?;
    Ok(())
}

/// Persist a new menu order from a full list of preset IDs.
pub fn reorder_agent_presets(conn: &Connection, ids: &[String]) -> Result<(), String> {
    for (i, id) in ids.iter().enumerate() {
        conn.execute(
            "UPDATE agent_presets SET sort_order = ?1 WHERE id = ?2",
            params![i as i64, id],
        )
        .map_err(|e| format!("Failed to reorder agent presets: {e}"))?;
    }
    Ok(())
}

/// Read this session's own agent executable, returning Ok(None) when absent or unset. A value here
/// overrides the per-kind default in app_settings, which is what lets two sessions of the same kind run
/// different drop-in binaries at the same time.
pub fn get_agent_path(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT agent_path FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, Option<String>>(0),
    )
    .optional()
    .map(|opt| opt.flatten())
    .map_err(|e| format!("Failed to read agent path: {e}"))
}

/// Read this session's per-session custom environment variable map (`sessions.env_json`), if any.
pub fn get_session_env_json(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT env_json FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, Option<String>>(0),
    )
    .optional()
    .map(|opt| opt.flatten())
    .map_err(|e| format!("Failed to read session environment variables: {e}"))
}

/// Update a session's per-session custom environment variable map (`sessions.env_json`).
pub fn set_session_env_json(conn: &Connection, id: &str, env_json: Option<&str>) -> Result<(), String> {
    conn.execute(
        "UPDATE sessions SET env_json = ?1 WHERE id = ?2",
        params![env_json, id],
    )
    .map_err(|e| format!("Failed to save session environment variables: {e}"))?;
    Ok(())
}

/// Read a session's optional tab accent color (`sessions.tab_color`).
pub fn get_session_tab_color(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT tab_color FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, Option<String>>(0),
    )
    .optional()
    .map(|opt| opt.flatten())
    .map_err(|e| format!("Failed to read session tab color: {e}"))
}

/// Persist or clear a session's tab accent color (`sessions.tab_color`).
pub fn set_session_tab_color(conn: &Connection, id: &str, color: Option<&str>) -> Result<(), String> {
    conn.execute(
        "UPDATE sessions SET tab_color = ?1 WHERE id = ?2",
        params![color, id],
    )
    .map_err(|e| format!("Failed to save session tab color: {e}"))?;
    Ok(())
}

/// Persist whether a session is muted (`sessions.muted`), preventing it from ever entering Pending.
/// Returns `true` when a persisted session row was matched, or `false` for ephemeral/unknown IDs.
pub fn set_session_muted(conn: &Connection, id: &str, muted: bool) -> Result<bool, String> {
    let rows = conn
        .execute(
            "UPDATE sessions SET muted = ?1 WHERE id = ?2",
            params![if muted { 1 } else { 0 }, id],
        )
        .map_err(|e| format!("Failed to save session mute state: {e}"))?;
    Ok(rows > 0)
}

/// Return all persisted session IDs currently marked muted.
pub fn list_muted_session_ids(conn: &Connection) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT id FROM sessions WHERE muted != 0")
        .map_err(|e| format!("Failed to query muted sessions: {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to read muted sessions: {e}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to collect muted sessions: {e}"))
}

/// Read permission mode for inject::permission_flag, returning Ok(None) when absent or unset.
pub fn get_permission_mode(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT permission_mode FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, Option<String>>(0),
    )
    .optional()
    .map(|opt| opt.flatten())
    .map_err(|e| format!("Failed to read permission mode: {e}"))
}

/// Persist a browser node's last URL from debounced navigation events, guarded by kind.
pub fn set_browser_url(conn: &Connection, id: &str, url: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE sessions SET browser_url = ?1 WHERE id = ?2 AND kind = 'browser'",
        params![url, id],
    )
    .map_err(|e| format!("Failed to update browser url: {e}"))?;
    Ok(())
}

/// Record activity on a session at `at_ms` (milliseconds since the epoch) for the sidebar's activity order.
///
/// Bursts are coalesced in SQL: the row is written only when it has no timestamp yet or the stored one is
/// at least one second older than `at_ms`, so a typing burst costs one write per second and an older stamp
/// never moves the row backwards. Returns whether the row changed; an unknown id is `Ok(false)`.
pub fn touch_session_activity(conn: &Connection, id: &str, at_ms: i64) -> Result<bool, String> {
    let changed = conn
        .execute(
            "UPDATE sessions SET last_active_at = ?2
             WHERE id = ?1 AND (last_active_at IS NULL OR last_active_at + 1000 <= ?2)",
            params![id, at_ms],
        )
        .map_err(|e| format!("Failed to record session activity: {e}"))?;
    Ok(changed > 0)
}

// ─────────────────────────── Application preferences shared across shells ───────────────────────────

/// Read all app preferences as key/value pairs using frontend localStorage-compatible keys.
pub fn get_app_settings(conn: &Connection) -> Result<HashMap<String, String>, String> {
    let mut stmt = conn
        .prepare("SELECT key, value FROM app_settings")
        .map_err(|e| format!("Failed to prepare app_settings query: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(|e| format!("Failed to query app_settings: {e}"))?;
    let mut map = HashMap::new();
    for r in rows {
        let (k, v) = r.map_err(|e| format!("Failed to read app_settings row: {e}"))?;
        map.insert(k, v);
    }
    Ok(map)
}

/// Read one app preference, or `None` when it was never written.
pub fn app_setting_enabled(conn: &Connection, key: &str) -> bool {
    get_app_setting(conn, "vlx-settings")
        .ok()
        .flatten()
        .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
        .and_then(|block| block.get(key).and_then(|value| value.as_bool()))
        .unwrap_or(false)
}

pub fn get_app_setting(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .map_err(|e| format!("Failed to read app setting {key}: {e}"))
}

/// Delete an app preference. Used to remove the plaintext Gitea fallback after keyring storage succeeds.
pub fn delete_app_setting(conn: &Connection, key: &str) -> Result<(), String> {
    conn.execute("DELETE FROM app_settings WHERE key = ?1", params![key])
        .map_err(|e| format!("Failed to delete app setting {key}: {e}"))?;
    Ok(())
}

/// Read a preference, creating it with `default` when absent, and return the effective value.
///
/// Insert and read share one connection under the database mutex, so two concurrent callers cannot
/// each generate a value and overwrite one another: the loser's insert is ignored and both observe
/// the winner's value. Used for the installation identifier, which must never change once issued.
pub fn get_or_create_app_setting(
    conn: &Connection,
    key: &str,
    default: &str,
) -> Result<String, String> {
    conn.execute(
        "INSERT INTO app_settings(key, value, updated_at) VALUES(?1, ?2, ?3) \
         ON CONFLICT(key) DO NOTHING",
        params![key, default, now_secs()],
    )
    .map_err(|e| format!("Failed to seed app setting {key}: {e}"))?;
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = ?1",
        params![key],
        |row| row.get::<_, String>(0),
    )
    .map_err(|e| format!("Failed to read app setting {key}: {e}"))
}

/// Batch-upsert preferences with last-write-wins and current-second updated_at.
pub fn set_app_settings(
    conn: &Connection,
    entries: &HashMap<String, String>,
) -> Result<(), String> {
    let now = now_secs();
    for (k, v) in entries {
        conn.execute(
            "INSERT INTO app_settings(key, value, updated_at) VALUES(?1, ?2, ?3) \
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![k, v, now],
        )
        .map_err(|e| format!("Failed to upsert app setting {k}: {e}"))?;
    }
    Ok(())
}

// ─────────────────────────── SSH connection history ───────────────────────────

/// List SSH hosts most-recent-first with target, label, timestamp, and the prior shared-db and mirror
/// choices. The upper layer augments password-memory state from the keyring; this layer never accesses it.
pub fn list_ssh_hosts(
    conn: &Connection,
) -> Result<Vec<(String, Option<String>, i64, bool, bool)>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT target, label, last_connected_at, shared_db, mirror FROM ssh_hosts ORDER BY last_connected_at DESC",
        )
        .map_err(|e| format!("Failed to prepare ssh_hosts query: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, Option<String>>(1)?,
                row.get::<_, i64>(2)?,
                row.get::<_, bool>(3)?,
                row.get::<_, bool>(4)?,
            ))
        })
        .map_err(|e| format!("Failed to query ssh_hosts: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read ssh_hosts row: {e}"))?);
    }
    Ok(out)
}

/// Upsert a successful connection by target, updating timestamp/shared-db/mirror and setting created_at
/// initially.
pub fn upsert_ssh_host(
    conn: &Connection,
    target: &str,
    now: i64,
    shared_db: bool,
    mirror: bool,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO ssh_hosts(target, label, last_connected_at, shared_db, mirror, created_at) VALUES(?1, NULL, ?2, ?3, ?4, ?2) \
         ON CONFLICT(target) DO UPDATE SET last_connected_at = excluded.last_connected_at, shared_db = excluded.shared_db, mirror = excluded.mirror",
        params![target, now, shared_db, mirror],
    )
    .map_err(|e| format!("Failed to upsert ssh host: {e}"))?;
    Ok(())
}

/// Forget a host from history; the upper layer separately removes its keyring password.
pub fn delete_ssh_host(conn: &Connection, target: &str) -> Result<(), String> {
    conn.execute("DELETE FROM ssh_hosts WHERE target = ?1", params![target])
        .map_err(|e| format!("Failed to delete ssh host: {e}"))?;
    Ok(())
}

// ─────────────────────────── Remote URL/pairing-link history ───────────────────────────

/// List opened pairing links most-recent-first; passwords stay in the keyring, never this table.
pub fn list_url_hosts(conn: &Connection) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT url FROM url_hosts ORDER BY last_connected_at DESC")
        .map_err(|e| format!("Failed to prepare url_hosts query: {e}"))?;
    let rows = stmt
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to query url_hosts: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read url_hosts row: {e}"))?);
    }
    Ok(out)
}

/// Upsert an opened URL, updating last_connected_at and initially setting created_at.
pub fn upsert_url_host(conn: &Connection, url: &str, now: i64) -> Result<(), String> {
    conn.execute(
        "INSERT INTO url_hosts(url, label, last_connected_at, created_at) VALUES(?1, NULL, ?2, ?2) \
         ON CONFLICT(url) DO UPDATE SET last_connected_at = excluded.last_connected_at",
        params![url, now],
    )
    .map_err(|e| format!("Failed to upsert url host: {e}"))?;
    Ok(())
}

/// Forget a pairing link from history.
pub fn delete_url_host(conn: &Connection, url: &str) -> Result<(), String> {
    conn.execute("DELETE FROM url_hosts WHERE url = ?1", params![url])
        .map_err(|e| format!("Failed to delete url host: {e}"))?;
    Ok(())
}

/// Read a host:port TOFU certificate fingerprint, or None for a new endpoint.
pub fn get_url_host_key(conn: &Connection, host_port: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT fingerprint FROM url_host_keys WHERE host_port = ?1",
        params![host_port],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .map_err(|e| format!("Failed to query url host key: {e}"))
}

/// Store or replace a user-confirmed host:port TLS fingerprint.
pub fn upsert_url_host_key(
    conn: &Connection,
    host_port: &str,
    fingerprint: &str,
    now: i64,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO url_host_keys(host_port, fingerprint, confirmed_at) VALUES(?1, ?2, ?3) \
         ON CONFLICT(host_port) DO UPDATE SET fingerprint = excluded.fingerprint, \
         confirmed_at = excluded.confirmed_at",
        params![host_port, fingerprint, now],
    )
    .map_err(|e| format!("Failed to upsert url host key: {e}"))?;
    Ok(())
}

/// Persist an agent's own session ID for exact automatic resume.
///
/// Guard by kind so one agent cannot update another's row. Repeated capture is idempotent.
///
/// Also clear fork_pending once a forked node captures **its own new conversation ID**, returning
/// subsequent launches to normal exact resume.
///
/// Return whether data actually changed. Skip identical writes so callers broadcast tree://changed
/// only on first capture/change rather than for every hook.
pub fn set_agent_session_id(
    conn: &Connection,
    id: &str,
    agent_session_id: &str,
    kind: SessionKind,
) -> Result<bool, String> {
    let n = conn
        .execute(
            "UPDATE sessions SET agent_session_id = ?1, fork_pending = 0
             WHERE id = ?2 AND kind = ?3
               AND (agent_session_id IS NULL OR agent_session_id <> ?1 OR fork_pending <> 0)",
            params![agent_session_id, id, kind.as_str()],
        )
        .map_err(|e| format!("Failed to store agent session id: {e}"))?;
    Ok(n > 0)
}

/// Forget the agent conversation a session's terminal has just cleared (Claude `/clear`).
///
/// The agent starts a new conversation whose ID only arrives with the next prompt; until then the stored
/// ID still names the cleared one, so the session view would replay it and a chat start would resume it.
/// Unbind only when the cleared ID is the stored one, so a late callback cannot drop a conversation
/// already captured after the clear. A pending fork has not captured its own ID yet, so its stored ID is
/// the source conversation's and the clear always releases it.
///
/// Return whether data actually changed, like [`set_agent_session_id`].
pub fn forget_agent_session_id(
    conn: &Connection,
    id: &str,
    cleared_agent_session_id: &str,
    kind: SessionKind,
) -> Result<bool, String> {
    let n = conn
        .execute(
            "UPDATE sessions SET agent_session_id = NULL, fork_pending = 0
             WHERE id = ?2 AND kind = ?3 AND agent_session_id IS NOT NULL
               AND (agent_session_id = ?1 OR fork_pending <> 0)",
            params![cleared_agent_session_id, id, kind.as_str()],
        )
        .map_err(|e| format!("Failed to clear agent session id: {e}"))?;
    Ok(n > 0)
}

/// Move a DeepSeek conversation's retired dsh id aside before the first OpenCode conversation starts.
///
/// `agent_session_id` has to be empty so the new OpenCode session can claim it, but the dsh recording must
/// stay readable, so the old id is kept in `legacy_agent_session_id`. Returns false when the row no longer
/// carries the id (another client already parked it).
pub fn park_legacy_agent_session_id(
    conn: &Connection,
    id: &str,
    legacy_agent_session_id: &str,
    kind: SessionKind,
) -> Result<bool, String> {
    let n = conn
        .execute(
            "UPDATE sessions SET legacy_agent_session_id = ?1, agent_session_id = NULL, fork_pending = 0
             WHERE id = ?2 AND kind = ?3 AND agent_session_id = ?1",
            params![legacy_agent_session_id, id, kind.as_str()],
        )
        .map_err(|e| format!("Failed to archive the previous agent conversation id: {e}"))?;
    Ok(n > 0)
}

/// Atomically claim a newly created agent session ID for a PTY session.
///
/// Disk scanning narrows only by start time/cwd, so concurrent agents may see the same newest file.
/// One UPDATE verifies the target is unbound/pending fork and the ID is unclaimed by the same kind,
/// preventing two VelaTerm sessions from claiming one conversation.
pub fn claim_agent_session_id(
    conn: &Connection,
    id: &str,
    agent_session_id: &str,
    kind: SessionKind,
) -> Result<bool, String> {
    let n = conn
        .execute(
            "UPDATE sessions SET agent_session_id = ?1, fork_pending = 0
             WHERE id = ?2 AND kind = ?3
               AND (agent_session_id IS NULL OR agent_session_id = '' OR fork_pending <> 0)
               AND NOT EXISTS (
                 SELECT 1 FROM sessions AS owner
                  WHERE owner.id <> ?2
                    AND owner.kind = ?3
                    AND owner.agent_session_id = ?1
                    AND owner.fork_pending = 0
               )",
            params![agent_session_id, id, kind.as_str()],
        )
        .map_err(|e| format!("Failed to claim agent session id: {e}"))?;
    Ok(n > 0)
}

/// Atomically claim a newly created Codex rollout ID for a PTY session.
pub fn claim_codex_session_id(
    conn: &Connection,
    id: &str,
    agent_session_id: &str,
) -> Result<bool, String> {
    claim_agent_session_id(conn, id, agent_session_id, SessionKind::Codex)
}

/// Read fork_pending for launch argument selection; missing sessions return false.
pub fn get_fork_pending(conn: &Connection, id: &str) -> Result<bool, String> {
    conn.query_row(
        "SELECT fork_pending FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, i64>(0),
    )
    .optional()
    .map(|opt| opt.unwrap_or(0) != 0)
    .map_err(|e| format!("Failed to read fork flag: {e}"))
}

/// Fork a **sibling** node from a source template, anchored to its conversation with fork_pending=1.
/// First launch branches from source history without modifying it; capture of the new ID clears the flag.
///
/// Available only to supported agents with an existing ID. Worktrees/hotkeys are not copied.
pub fn fork_session(conn: &Connection, source_id: &str) -> Result<Session, String> {
    let source = conn
        .query_row(
            &format!("SELECT {SESSION_COLUMNS} FROM sessions WHERE id = ?1"),
            params![source_id],
            map_session,
        )
        .optional()
        .map_err(|e| format!("Failed to read source session: {e}"))?
        .ok_or_else(|| "Source session not found".to_string())?;

    if !matches!(
        source.kind,
        SessionKind::Claude
            | SessionKind::Codex
            | SessionKind::Pi
            | SessionKind::Omp
            | SessionKind::Zcode
            | SessionKind::Droid
    ) {
        return Err("Only claude / codex / pi / omp / zcode / droid sessions support fork".to_string());
    }
    if source.kind == SessionKind::Droid && source.engine == "chat" {
        return Err("Droid supports fork in the terminal view only".to_string());
    }
    let anchor = source
        .agent_session_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .ok_or_else(|| {
            "Source session has no conversation to fork yet (never started)".to_string()
        })?
        .to_string();

    let session = Session {
        id: new_id(),
        project_id: source.project_id.clone(),
        group_id: source.group_id.clone(),
        name: format!("{} (fork)", source.name),
        kind: source.kind,
        shell: source.shell.clone(),
        cwd: source.cwd.clone(),
        env_json: source.env_json.clone(),
        init_cmd: source.init_cmd.clone(),
        // A fork is a parallel conversation in the same lineage, so copy launch arguments/permissions.
        agent_args: source.agent_args.clone(),
        // A fork runs the same agent as its source, so it keeps both the executable and the preset badge.
        agent_preset_id: source.agent_preset_id.clone(),
        agent_path: source.agent_path.clone(),
        permission_mode: source.permission_mode.clone(),
        collaboration_mode: source.collaboration_mode.clone(),
        // A fork continues the same conversation, so it is driven the same way.
        engine: source.engine.clone(),
        hotkey: None,
        agent_session_id: Some(anchor.clone()),
        legacy_agent_session_id: None,
        parent_session_id: source.parent_session_id.clone(),
        collapsed: false,
        worktree_path: None,
        worktree_base_ref: None,
        archived_at: None,
        browser_url: None,
        // A fork continues the same line of work, so it keeps the source's marker.
        mark: source.mark.clone(),
        extra_roots: source.extra_roots.clone(),
        tab_color: source.tab_color.clone(),
        muted: false,
        orchestration_role: None,
        last_active_at: None,
        sort_order: new_session_sort_order(
            conn,
            &source.project_id,
            source.group_id.as_deref(),
            source.parent_session_id.as_deref(),
        )?,
        created_at: now_secs(),
    };

    conn.execute(
        "INSERT INTO sessions
           (id, project_id, group_id, name, kind, shell, cwd, env_json, init_cmd, hotkey,
            agent_session_id, parent_session_id, collapsed, worktree_path,
            fork_pending, sort_order, created_at, agent_args, permission_mode, collaboration_mode, mark,
            agent_preset_id, agent_path, engine, extra_roots)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, 0, ?13, 1, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22, ?23)",
        params![
            session.id,
            session.project_id,
            session.group_id,
            session.name,
            session.kind.as_str(),
            session.shell,
            session.cwd,
            session.env_json,
            session.init_cmd,
            session.hotkey,
            anchor,
            session.parent_session_id,
            session.worktree_path,
            session.sort_order,
            session.created_at,
            session.agent_args,
            session.permission_mode,
            session.collaboration_mode,
            session.mark,
            session.agent_preset_id,
            session.agent_path,
            session.engine,
            encode_extra_roots(&session.extra_roots),
        ],
    )
    .map_err(|e| format!("Failed to write forked session: {e}"))?;
    copy_codex_chat_settings(conn, &source.id, &session.id)?;
    crate::agent::session_settings::copy(conn, &source.id, &session.id)?;

    Ok(session)
}

/// Read a remembered agent session ID for resume, returning Ok(None) when absent/unset.
pub fn get_agent_session_id(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT agent_session_id FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, Option<String>>(0),
    )
    .optional()
    .map(|opt| opt.flatten())
    .map_err(|e| format!("Failed to read agent session id: {e}"))
}

/// Read a session kind so hooks persist agent IDs only into matching rows; missing returns Ok(None).
pub fn get_session_kind(conn: &Connection, id: &str) -> Result<Option<SessionKind>, String> {
    conn.query_row(
        "SELECT kind FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .map(|opt| opt.map(|s| SessionKind::from_db(&s)))
    .map_err(|e| format!("Failed to read session kind: {e}"))
}

/// Read only a session name for automatic-placeholder checks; missing returns Ok(None).
pub fn get_session_name(conn: &Connection, id: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT name FROM sessions WHERE id = ?1",
        params![id],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .map_err(|e| format!("Failed to read session name: {e}"))
}

/// One session row as shown by `vrefer --list`; see agent/server.rs `/refer`.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionBrief {
    pub session_id: String,
    pub name: String,
    pub kind: SessionKind,
    pub archived: bool,
    pub cwd: Option<String>,
}

/// Outcome of resolving a user-facing session reference.
#[derive(Debug, Clone, PartialEq)]
pub enum SessionRefMatch {
    /// Exactly one session matched; carries its id.
    One(String),
    /// Several sessions matched; carries `(id, name)` for every candidate so the caller can print them.
    Ambiguous(Vec<(String, String)>),
    /// Nothing matched.
    None,
}

/// Minimum id prefix length accepted as a reference. Shorter prefixes collide too easily across the
/// UUIDs used for session ids, and a stray two-character argument should not resolve to a session.
const MIN_ID_PREFIX: usize = 8;

/// List every session that `vrefer` can address, live ones first and newest first within each group.
pub fn list_referable_sessions(conn: &Connection) -> Result<Vec<SessionBrief>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, name, kind, cwd, archived_at FROM sessions
             ORDER BY (archived_at IS NOT NULL), created_at DESC",
        )
        .map_err(|e| format!("Failed to prepare session list: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            Ok(SessionBrief {
                session_id: row.get(0)?,
                name: row.get(1)?,
                kind: SessionKind::from_db(&row.get::<_, String>(2)?),
                cwd: normalize_optional_windows_verbatim_path(row.get(3)?),
                archived: row.get::<_, Option<i64>>(4)?.is_some(),
            })
        })
        .map_err(|e| format!("Failed to query sessions: {e}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read sessions: {e}"))
}

/// The session itself followed by its ancestor chain, immediate parent first up to the top-level root.
///
/// This is what a child session needs to answer "who spawned me": index 0 is the session that asked,
/// index 1 its parent, and so on. An empty result means the id does not exist. The walk is bounded by
/// [`ANCESTRY_WALK_MAX`] so a corrupted parent cycle cannot loop forever.
pub fn session_lineage(conn: &Connection, id: &str) -> Result<Vec<SessionBrief>, String> {
    let mut chain = Vec::new();
    let mut seen = HashSet::new();
    let mut cur = Some(id.to_string());
    for _ in 0..ANCESTRY_WALK_MAX {
        let Some(sid) = cur else { break };
        if !seen.insert(sid.clone()) {
            break;
        }
        let Some(session) = get_session(conn, &sid)? else { break };
        cur = session.parent_session_id.clone();
        chain.push(SessionBrief {
            session_id: session.id,
            name: session.name,
            kind: session.kind,
            cwd: normalize_optional_windows_verbatim_path(session.cwd),
            archived: session.archived_at.is_some(),
        });
    }
    Ok(chain)
}

/// Resolve a user-facing session reference to a session id.
///
/// Tries, in order: exact id, id prefix (at least `MIN_ID_PREFIX` characters), exact name
/// (case-insensitive), unique name substring. Each step returns as soon as it matches, so a name that
/// happens to be a substring of another name never shadows an exact hit. Ambiguous matches return every
/// candidate so the caller can print them instead of silently picking one.
pub fn resolve_session_ref(
    conn: &Connection,
    reference: &str,
) -> Result<SessionRefMatch, String> {
    let needle = reference.trim();
    if needle.is_empty() {
        return Ok(SessionRefMatch::None);
    }
    let sessions = list_referable_sessions(conn)?;
    Ok(resolve_from(&sessions, needle))
}

/// Reference resolution over an already-loaded session list, kept separate so it can be unit tested
/// without a database.
fn resolve_from(sessions: &[SessionBrief], needle: &str) -> SessionRefMatch {
    // Guard here rather than only in the caller: an empty needle is a substring of every name and
    // would otherwise report every session as an ambiguous match.
    if needle.is_empty() {
        return SessionRefMatch::None;
    }
    let pick = |mut hits: Vec<&SessionBrief>| match hits.len() {
        0 => SessionRefMatch::None,
        1 => SessionRefMatch::One(hits.remove(0).session_id.clone()),
        _ => SessionRefMatch::Ambiguous(
            hits.into_iter()
                .map(|s| (s.session_id.clone(), s.name.clone()))
                .collect(),
        ),
    };

    if let Some(exact) = sessions.iter().find(|s| s.session_id == needle) {
        return SessionRefMatch::One(exact.session_id.clone());
    }

    if needle.len() >= MIN_ID_PREFIX {
        let by_prefix: Vec<&SessionBrief> = sessions
            .iter()
            .filter(|s| s.session_id.starts_with(needle))
            .collect();
        if !by_prefix.is_empty() {
            return pick(by_prefix);
        }
    }

    let lowered = needle.to_lowercase();
    let by_name: Vec<&SessionBrief> = sessions
        .iter()
        .filter(|s| s.name.to_lowercase() == lowered)
        .collect();
    if !by_name.is_empty() {
        return pick(by_name);
    }

    let by_substring: Vec<&SessionBrief> = sessions
        .iter()
        .filter(|s| s.name.to_lowercase().contains(&lowered))
        .collect();
    pick(by_substring)
}

/// One agent inside an orchestration run, as requested and as it turned out.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrchAgent {
    pub idx: u32,
    pub name: String,
    /// The session that was created for it, or None while pending or when the user dropped it.
    pub session_id: Option<String>,
    /// "pending" until the frontend reports back, then "started" or "cancelled".
    pub status: String,
}

/// A historical `/vorch` run and the agents it requested.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OrchRun {
    pub id: String,
    pub parent_session_id: String,
    pub title: String,
    pub created_at: i64,
    pub agents: Vec<OrchAgent>,
}

/// Record a requested orchestration and return its id.
///
/// Written when the request arrives, before the user has confirmed anything, so a run that is cancelled
/// outright still leaves a record of what was proposed.
#[cfg(test)]
pub fn create_orch_run(
    conn: &Connection,
    parent_session_id: &str,
    title: &str,
    agent_names: &[String],
) -> Result<String, String> {
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO orch_runs (id, parent_session_id, title, created_at) VALUES (?1, ?2, ?3, ?4)",
        params![id, parent_session_id, title, now_secs()],
    )
    .map_err(|e| format!("Failed to record orchestration: {e}"))?;
    for (idx, name) in agent_names.iter().enumerate() {
        conn.execute(
            "INSERT INTO orch_agents (orch_id, idx, name, session_id, status)
             VALUES (?1, ?2, ?3, NULL, 'pending')",
            params![id, idx as i64, name],
        )
        .map_err(|e| format!("Failed to record orchestration agent: {e}"))?;
    }
    Ok(id)
}

/// Attach the session the frontend created for one agent, or mark that agent cancelled.
///
/// Passing `None` records the user having removed that entry, which is a real outcome rather than a
/// failure: the run is still complete, just smaller than proposed.
#[cfg(test)]
pub fn set_orch_agent_session(
    conn: &Connection,
    orch_id: &str,
    idx: u32,
    session_id: Option<&str>,
) -> Result<(), String> {
    let status = if session_id.is_some() {
        "started"
    } else {
        "cancelled"
    };
    let changed = conn
        .execute(
            "UPDATE orch_agents SET session_id = ?1, status = ?2 WHERE orch_id = ?3 AND idx = ?4",
            params![session_id, status, orch_id, idx as i64],
        )
        .map_err(|e| format!("Failed to attach orchestration session: {e}"))?;
    if changed == 0 {
        return Err(format!("No orchestration agent {orch_id}#{idx}"));
    }
    Ok(())
}

/// Read one run with its agents in request order; missing returns Ok(None).
pub fn get_orch_run(conn: &Connection, id: &str) -> Result<Option<OrchRun>, String> {
    let head = conn
        .query_row(
            "SELECT id, parent_session_id, title, created_at FROM orch_runs WHERE id = ?1",
            params![id],
            |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i64>(3)?,
                ))
            },
        )
        .optional()
        .map_err(|e| format!("Failed to read orchestration: {e}"))?;
    let Some((id, parent_session_id, title, created_at)) = head else {
        return Ok(None);
    };
    Ok(Some(OrchRun {
        agents: orch_agents(conn, &id)?,
        id,
        parent_session_id,
        title,
        created_at,
    }))
}

/// The most recent run started by this session, which is what "how is it going" refers to.
pub fn latest_orch_run_for(
    conn: &Connection,
    parent_session_id: &str,
) -> Result<Option<OrchRun>, String> {
    let id = conn
        .query_row(
            "SELECT id FROM orch_runs WHERE parent_session_id = ?1 ORDER BY created_at DESC LIMIT 1",
            params![parent_session_id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read orchestrations: {e}"))?;
    match id {
        Some(id) => get_orch_run(conn, &id),
        None => Ok(None),
    }
}

fn orch_agents(conn: &Connection, orch_id: &str) -> Result<Vec<OrchAgent>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT idx, name, session_id, status FROM orch_agents WHERE orch_id = ?1 ORDER BY idx",
        )
        .map_err(|e| format!("Failed to prepare orchestration agents: {e}"))?;
    let rows = stmt
        .query_map(params![orch_id], |row| {
            Ok(OrchAgent {
                idx: row.get::<_, i64>(0)? as u32,
                name: row.get(1)?,
                session_id: row.get(2)?,
                status: row.get(3)?,
            })
        })
        .map_err(|e| format!("Failed to query orchestration agents: {e}"))?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Failed to read orchestration agents: {e}"))
}

/// Return nonempty worktree paths for a session and all descendants for deletion cleanup.
pub fn worktree_paths_in_subtree(conn: &Connection, id: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare(
            "WITH RECURSIVE descendants(id) AS (
               SELECT ?1
               UNION ALL
               SELECT s.id FROM sessions s
                 JOIN descendants d ON s.parent_session_id = d.id
             )
             SELECT worktree_path FROM sessions
             WHERE id IN (SELECT id FROM descendants)
               AND worktree_path IS NOT NULL AND worktree_path <> ''",
        )
        .map_err(|e| format!("Failed to query worktrees: {e}"))?;
    let rows = stmt
        .query_map(params![id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to query worktrees: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read worktree: {e}"))?);
    }
    Ok(out)
}

/// Rename a node. A collection may not take a name another live collection already uses.
pub fn rename_node(conn: &Connection, kind: NodeKind, id: &str, name: &str) -> Result<(), String> {
    let name = name.trim();
    if name.is_empty() { return Err("Name must not be empty".into()); }
    if matches!(kind, NodeKind::Project) {
        system_collections::guard(id)?;
        let is_collection = conn
            .query_row("SELECT root_path = '' FROM projects WHERE id = ?1", params![id], |row| row.get::<_, bool>(0))
            .optional()
            .map_err(|e| format!("Failed to query project: {e}"))?
            .unwrap_or(false);
        if is_collection && collection_name_taken(conn, name, Some(id))? {
            return Err(DUPLICATE_COLLECTION_NAME.to_string());
        }
    }
    let table = match kind {
        NodeKind::Project => "projects",
        NodeKind::Group => "groups",
        NodeKind::Session => "sessions",
    };
    let live = if matches!(kind, NodeKind::Session) { "" } else { " AND deleted_at IS NULL" };
    let sql = format!("UPDATE {table} SET name = ?1 WHERE id = ?2{live}");
    let changed = conn.execute(&sql, params![name, id])
        .map_err(|e| format!("Failed to rename: {e}"))?;
    if changed == 0 { return Err(format!("Node not found: {id}")); }
    Ok(())
}

/// Set or clear a node's emoji marker. Passing None or an empty string clears it, so the sidebar's
/// "no marker" entry and the marker entries share one command. Any node kind is accepted because
/// projects, groups, and sessions all carry the column.
pub fn set_node_mark(
    conn: &Connection,
    kind: NodeKind,
    id: &str,
    mark: Option<&str>,
) -> Result<(), String> {
    let table = match kind {
        NodeKind::Project => "projects",
        NodeKind::Group => "groups",
        NodeKind::Session => "sessions",
    };
    let value = mark.map(str::trim).filter(|s| !s.is_empty());
    let sql = format!("UPDATE {table} SET mark = ?1 WHERE id = ?2");
    conn.execute(&sql, params![value, id])
        .map_err(|e| format!("Failed to update mark: {e}"))?;
    Ok(())
}

/// Bind an existing group to a worktree directory, or re-point it at a different one. Only the group
/// row changes: sessions already in the group keep the working directory they were created with, while
/// sessions created afterwards inherit this binding. Passing None for both columns clears the binding.
pub fn set_group_worktree(
    conn: &Connection,
    id: &str,
    worktree_path: Option<&str>,
    worktree_base_ref: Option<&str>,
) -> Result<(), String> {
    conn.execute(
        "UPDATE groups SET worktree_path = ?2, worktree_base_ref = ?3 WHERE id = ?1",
        params![id, worktree_path, worktree_base_ref],
    )
    .map_err(|e| format!("Failed to update worktree binding: {e}"))?;
    Ok(())
}

/// Bind a group filed under a collection to the directory project it works in, or clear the binding with None.
/// A collection has no folder, so the binding stands in for one: sessions in the group and in nested groups
/// without a binding of their own start in the project's root and count as the project's work. Groups inside a
/// directory project always work in that project and cannot be bound. Sessions that already have a working
/// directory keep it; those without one get the bound project's root. A savepoint keeps the binding and the
/// directory backfill atomic even when the caller already holds a transaction.
pub fn set_group_project(conn: &Connection, id: &str, project_id: Option<&str>) -> Result<(), String> {
    conn.execute_batch("SAVEPOINT set_group_project")
        .map_err(|e| format!("Failed to begin group project update: {e}"))?;
    let bound = bind_group_project(conn, id, project_id);
    let end = if bound.is_ok() {
        "RELEASE set_group_project"
    } else {
        "ROLLBACK TO set_group_project; RELEASE set_group_project"
    };
    conn.execute_batch(end).map_err(|e| format!("Failed to finish group project update: {e}"))?;
    bound
}

fn bind_group_project(conn: &Connection, id: &str, project_id: Option<&str>) -> Result<(), String> {
    let location: Option<String> = conn
        .query_row(
            "SELECT p.root_path FROM groups g JOIN projects p ON p.id = g.project_id
             WHERE g.id = ?1 AND g.deleted_at IS NULL",
            params![id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read group: {e}"))?;
    let Some(location) = location else { return Err(format!("Group not found: {id}")) };
    if project_id.is_some() && !location.trim().is_empty() {
        return Err("Only a group in a collection can be bound to a project".into());
    }
    if let Some(project_id) = project_id {
        let root: Option<String> = conn
            .query_row(
                "SELECT root_path FROM projects WHERE id = ?1 AND deleted_at IS NULL",
                params![project_id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| format!("Failed to read project: {e}"))?;
        match root {
            None => return Err(format!("Project not found: {project_id}")),
            Some(root) if root.trim().is_empty() => {
                return Err("A group can only be bound to a project with a directory".into())
            }
            Some(_) => {}
        }
    }
    conn.execute("UPDATE groups SET bound_project_id = ?2 WHERE id = ?1", params![id, project_id])
        .map_err(|e| format!("Failed to update group project: {e}"))?;
    fill_session_directories(conn, &descendant_group_ids(conn, id)?)
}

/// Give sessions in `group_ids` that sit in a collection and have no working directory, archived ones included, the
/// root of the project their group is bound to. Sessions carry their directory from then on, so launch paths that
/// fall back to the project's directory never meet a bound session without one.
fn fill_session_directories(conn: &Connection, group_ids: &[String]) -> Result<(), String> {
    for gid in group_ids {
        let Some((_, _, root)) = group_bound_project(conn, gid)? else { continue };
        conn.execute(
            "UPDATE sessions SET cwd = ?1 WHERE group_id = ?2 AND (cwd IS NULL OR trim(cwd) = '')
             AND project_id IN (SELECT id FROM projects WHERE trim(root_path) = '')",
            params![root, gid],
        )
        .map_err(|e| format!("Failed to set session directory: {e}"))?;
    }
    Ok(())
}

/// Directory project bound on `group_id` or its nearest ancestor group, as `(id, name, root_path)`. SQL
/// counterpart of `Tree::bound_project` for callers holding a single session rather than the whole tree.
pub fn group_bound_project(conn: &Connection, group_id: &str) -> Result<Option<(String, String, String)>, String> {
    conn.query_row(
        "WITH RECURSIVE chain(id, parent, bound, depth) AS (
           SELECT id, parent_group_id, bound_project_id, 0 FROM groups WHERE id = ?1
           UNION ALL
           SELECT g.id, g.parent_group_id, g.bound_project_id, c.depth + 1
           FROM groups g JOIN chain c ON g.id = c.parent WHERE c.depth < ?2
         )
         SELECT p.id, p.name, p.root_path FROM chain c
         JOIN projects p ON p.id = c.bound AND p.deleted_at IS NULL AND trim(p.root_path) <> ''
         ORDER BY c.depth LIMIT 1",
        params![group_id, ANCESTRY_WALK_MAX as i64],
        |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
    )
    .optional()
    .map_err(|e| format!("Failed to read group project: {e}"))
}

/// Project a session's work belongs to, as `(id, name)`: the project it is filed under, or for a session under a
/// collection, the project its group is bound to. None when the session does not exist.
pub fn session_workspace_project(conn: &Connection, session_id: &str) -> Result<Option<(String, String)>, String> {
    let row: Option<(String, String, String, Option<String>)> = conn
        .query_row(
            "SELECT p.id, p.name, p.root_path, s.group_id FROM sessions s JOIN projects p ON p.id = s.project_id
             WHERE s.id = ?1",
            params![session_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )
        .optional()
        .map_err(|e| format!("Failed to read session project: {e}"))?;
    let Some((id, name, root, group_id)) = row else { return Ok(None) };
    if root.trim().is_empty() {
        if let Some((bound_id, bound_name, _)) = group_id.as_deref().map(|g| group_bound_project(conn, g)).transpose()?.flatten() {
            return Ok(Some((bound_id, bound_name)));
        }
    }
    Ok(Some((id, name)))
}

/// Clear a node's worktree binding after its directory is removed, converting it to an ordinary
/// session/group. Sessions also clear cwd so launch falls back to project root. Projects are ignored.
pub fn clear_node_worktree(conn: &Connection, kind: NodeKind, id: &str) -> Result<(), String> {
    let sql = match kind {
        NodeKind::Session => {
            "UPDATE sessions SET worktree_path = NULL, worktree_base_ref = NULL, cwd = NULL WHERE id = ?1"
        }
        NodeKind::Group => {
            "UPDATE groups SET worktree_path = NULL, worktree_base_ref = NULL WHERE id = ?1"
        }
        NodeKind::Project => return Ok(()),
    };
    conn.execute(sql, params![id])
        .map_err(|e| format!("Failed to clear worktree binding: {e}"))?;
    Ok(())
}

/// Minimal session row loaded for archive-preserving deletion decisions.
#[derive(Clone)]
struct SessRow {
    id: String,
    parent: Option<String>,
    group_id: Option<String>,
    archived: bool,
}

fn map_sess_row(row: &Row) -> rusqlite::Result<SessRow> {
    Ok(SessRow {
        id: row.get(0)?,
        parent: row.get(1)?,
        group_id: row.get(2)?,
        archived: row.get::<_, Option<i64>>(3)?.is_some(),
    })
}

/// Delete a node while **preserving archived sessions**:
/// - Groups/projects containing archives become hidden deleted_at tombstones; live sessions are deleted,
///   while archives restore their containers later.
/// - Deleting a live parent detaches archived children to its nearest live group, then removes the parent.
/// - Deleting an archived session from the archive panel physically removes its subtree and empty tombstones.
///
/// Return only physically deleted session IDs for recording/index cleanup; preserved archives are excluded.
pub fn delete_node(conn: &Connection, kind: NodeKind, id: &str) -> Result<Vec<String>, String> {
    match kind {
        NodeKind::Session => delete_session_node(conn, id),
        NodeKind::Group => delete_group_node(conn, id),
        NodeKind::Project => {
            system_collections::guard(id)?;
            let tx = conn.unchecked_transaction().map_err(|e| format!("Failed to begin project deletion: {e}"))?;
            let deleted = release_and_delete_project(&tx, id)?;
            tx.commit().map_err(|e| format!("Failed to commit project deletion: {e}"))?;
            Ok(deleted)
        },
    }
}

/// Snapshot native-session metadata for all sessions with a supported native delete target,
/// keyed by VelaTerm session ID. Called before `delete_node` so only physically deleted rows
/// have their native conversations cleaned up.
pub fn snapshot_native_session_refs(
    conn: &Connection,
) -> Result<HashMap<String, (SessionKind, String, Option<String>)>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, kind, agent_session_id, agent_path FROM sessions \
             WHERE kind IN ('codex', 'claude', 'antigravity') \
               AND agent_session_id IS NOT NULL AND TRIM(agent_session_id) != ''",
        )
        .map_err(|e| format!("Failed to prepare native session query: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            let id: String = row.get(0)?;
            let kind_str: String = row.get(1)?;
            let native_id: String = row.get(2)?;
            let agent_path: Option<String> = row.get(3)?;
            Ok((id, SessionKind::from_db(&kind_str), native_id, agent_path))
        })
        .map_err(|e| format!("Failed to query native session references: {e}"))?;
    let mut map = HashMap::new();
    for row in rows {
        let (id, kind, native_id, agent_path) =
            row.map_err(|e| format!("Failed to read native session reference: {e}"))?;
        map.insert(id, (kind, native_id, agent_path));
    }
    Ok(map)
}

/// Whether any remaining session (active or archived) still references the given native session ID.
pub fn has_native_session_ref(
    conn: &Connection,
    kind: SessionKind,
    native_id: &str,
) -> Result<bool, String> {
    let exists: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sessions WHERE kind = ?1 AND (agent_session_id = ?2 OR legacy_agent_session_id = ?2))",
            params![kind.as_str(), native_id],
            |row| row.get(0),
        )
        .map_err(|e| format!("Failed to check remaining native session references: {e}"))?;
    Ok(exists)
}

/// Return a project's member projects to their default parent, then delete it per [`delete_node`].
fn release_and_delete_project(conn: &Connection, id: &str) -> Result<Vec<String>, String> {
    // Members go back to Projects when it exists, so nothing but the fixed collections sits at the top.
    let parent = system_collections::projects_collection(conn)?;
    conn.execute("UPDATE projects SET collection_id = ?2 WHERE collection_id = ?1", params![id, parent])
        .map_err(|e| format!("Failed to release collection projects: {e}"))?;
    delete_project_node(conn, id)
}

/// Physically delete sessions by generated IN placeholders; empty input is a no-op.
fn delete_sessions_by_id(conn: &Connection, ids: &[String]) -> Result<(), String> {
    if ids.is_empty() {
        return Ok(());
    }
    let placeholders = vec!["?"; ids.len()].join(",");
    let sql = format!("DELETE FROM sessions WHERE id IN ({placeholders})");
    let p: Vec<&dyn rusqlite::ToSql> = ids.iter().map(|s| s as &dyn rusqlite::ToSql).collect();
    conn.execute(&sql, p.as_slice())
        .map_err(|e| format!("Failed to delete sessions: {e}"))?;
    Ok(())
}

/// Whether a session is archived; missing counts as false.
fn is_session_archived(conn: &Connection, id: &str) -> Result<bool, String> {
    let v: Option<Option<i64>> = conn
        .query_row(
            "SELECT archived_at FROM sessions WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read archived_at: {e}"))?;
    Ok(matches!(v, Some(Some(_))))
}

/// Return a session's project/group IDs, or None when missing.
fn session_project_and_group(
    conn: &Connection,
    id: &str,
) -> Result<Option<(String, Option<String>)>, String> {
    conn.query_row(
        "SELECT project_id, group_id FROM sessions WHERE id = ?1",
        params![id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
    .optional()
    .map_err(|e| format!("Failed to read session container: {e}"))
}

/// Follow parent_session_id to the top ancestor and return its group/project, used to rehome archived
/// children when deleting a live parent.
fn top_session_group_project(
    conn: &Connection,
    id: &str,
) -> Result<(Option<String>, Option<String>), String> {
    let mut cur = id.to_string();
    // Defensive bound prevents infinite loops on corrupt cycles.
    for _ in 0..10_000 {
        let (parent, group, project): (Option<String>, Option<String>, String) = conn
            .query_row(
                "SELECT parent_session_id, group_id, project_id FROM sessions WHERE id = ?1",
                params![cur],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .map_err(|e| format!("Failed to walk session ancestry: {e}"))?;
        match parent {
            Some(p) => cur = p,
            None => return Ok((group, Some(project))),
        }
    }
    Ok((None, None))
}

/// Group IDs in a group's subtree, including itself.
fn descendant_group_ids(conn: &Connection, group_id: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare(
            "WITH RECURSIVE gsub(gid) AS (
               SELECT ?1
               UNION ALL
               SELECT g.id FROM groups g JOIN gsub ON g.parent_group_id = gsub.gid
             )
             SELECT gid FROM gsub",
        )
        .map_err(|e| format!("Failed to query group subtree: {e}"))?;
    let rows = stmt
        .query_map(params![group_id], |r| r.get::<_, String>(0))
        .map_err(|e| format!("Failed to query group subtree: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read group id: {e}"))?);
    }
    Ok(out)
}

/// All group IDs in a project, including tombstones.
fn group_ids_in_project(conn: &Connection, project_id: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare("SELECT id FROM groups WHERE project_id = ?1")
        .map_err(|e| format!("Failed to query project groups: {e}"))?;
    let rows = stmt
        .query_map(params![project_id], |r| r.get::<_, String>(0))
        .map_err(|e| format!("Failed to query project groups: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read group id: {e}"))?);
    }
    Ok(out)
}

/// Load all sessions rooted in a group subtree, including descendants of its top-level sessions.
fn load_group_subtree_sessions(conn: &Connection, group_id: &str) -> Result<Vec<SessRow>, String> {
    let mut stmt = conn
        .prepare(
            "WITH RECURSIVE
               gsub(gid) AS (
                 SELECT ?1
                 UNION ALL
                 SELECT g.id FROM groups g JOIN gsub ON g.parent_group_id = gsub.gid
               ),
               ssub(sid) AS (
                 SELECT id FROM sessions
                   WHERE parent_session_id IS NULL AND group_id IN (SELECT gid FROM gsub)
                 UNION ALL
                 SELECT s.id FROM sessions s JOIN ssub ON s.parent_session_id = ssub.sid
               )
             SELECT id, parent_session_id, group_id, archived_at FROM sessions
               WHERE id IN (SELECT sid FROM ssub)",
        )
        .map_err(|e| format!("Failed to query group sessions: {e}"))?;
    let rows = stmt
        .query_map(params![group_id], map_sess_row)
        .map_err(|e| format!("Failed to query group sessions: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read session row: {e}"))?);
    }
    Ok(out)
}

/// Load all project sessions; project_id is present on every descendant, so one WHERE covers them.
fn load_project_sessions(conn: &Connection, project_id: &str) -> Result<Vec<SessRow>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, parent_session_id, group_id, archived_at FROM sessions
             WHERE project_id = ?1",
        )
        .map_err(|e| format!("Failed to query project sessions: {e}"))?;
    let rows = stmt
        .query_map(params![project_id], map_sess_row)
        .map_err(|e| format!("Failed to query project sessions: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read session row: {e}"))?);
    }
    Ok(out)
}

/// Load a session subtree including the root and every descendant.
fn load_session_subtree(conn: &Connection, id: &str) -> Result<Vec<SessRow>, String> {
    let mut stmt = conn
        .prepare(
            "WITH RECURSIVE d(id) AS (
               SELECT ?1
               UNION ALL
               SELECT s.id FROM sessions s JOIN d ON s.parent_session_id = d.id
             )
             SELECT id, parent_session_id, group_id, archived_at FROM sessions
               WHERE id IN (SELECT id FROM d)",
        )
        .map_err(|e| format!("Failed to query session subtree: {e}"))?;
    let rows = stmt
        .query_map(params![id], map_sess_row)
        .map_err(|e| format!("Failed to query session subtree: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read session row: {e}"))?);
    }
    Ok(out)
}

/// Whether a group subtree still contains archives, controlling tombstone retention/reclamation.
fn group_subtree_has_archived(conn: &Connection, group_id: &str) -> Result<bool, String> {
    Ok(load_group_subtree_sessions(conn, group_id)?
        .iter()
        .any(|s| s.archived))
}

/// Whether a project still contains archived sessions.
fn project_has_archived(conn: &Connection, project_id: &str) -> Result<bool, String> {
    let n: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM sessions WHERE project_id = ?1 AND archived_at IS NOT NULL",
            params![project_id],
            |r| r.get(0),
        )
        .map_err(|e| format!("Failed to count archived: {e}"))?;
    Ok(n > 0)
}

/// Find archived roots in supplied subtree rows, detach them from soon-to-be-deleted parents, and
/// attach them to target_group (a tombstoned/deletion-nearest group or project root).
///
/// An archived root is archived while its parent is absent or not in the same archived set. Because
/// archiving marks full subtrees, any nonarchived parent is a live node being deleted.
fn rehome_archive_roots(
    conn: &Connection,
    subtree: &[SessRow],
    target_group: Option<&str>,
) -> Result<(), String> {
    let archived: HashSet<&str> = subtree
        .iter()
        .filter(|s| s.archived)
        .map(|s| s.id.as_str())
        .collect();
    for s in subtree.iter().filter(|s| s.archived) {
        let is_root = match &s.parent {
            None => true,
            Some(p) => !archived.contains(p.as_str()),
        };
        if !is_root {
            continue;
        }
        conn.execute(
            "UPDATE sessions SET parent_session_id = NULL, group_id = ?1 WHERE id = ?2",
            params![target_group, s.id],
        )
        .map_err(|e| format!("Failed to re-home archived session: {e}"))?;
    }
    Ok(())
}

/// Delete a session node according to [`delete_node`] semantics.
fn delete_session_node(conn: &Connection, id: &str) -> Result<Vec<String>, String> {
    // Deleting an archived target from the panel physically removes its subtree and empty tombstones.
    if is_session_archived(conn, id)? {
        let ids = session_ids_in_subtree(conn, id)?;
        let container = session_project_and_group(conn, id)?;
        delete_sessions_by_id(conn, &ids)?;
        if let Some((project, group)) = container {
            gc_empty_tombstones(conn, &project, group.as_deref())?;
        }
        return Ok(ids);
    }
    // Preserve archived children beneath a live target.
    let subtree = load_session_subtree(conn, id)?;
    if !subtree.iter().any(|s| s.archived) {
        // Without archives, recursively delete the session and all descendants.
        let ids: Vec<String> = subtree.iter().map(|s| s.id.clone()).collect();
        delete_sessions_by_id(conn, &ids)?;
        return Ok(ids);
    }
    // Detach archived roots to the nearest live group, then delete the remaining live subtree.
    let (target_group, _project) = top_session_group_project(conn, id)?;
    rehome_archive_roots(conn, &subtree, target_group.as_deref())?;
    let live_ids: Vec<String> = subtree
        .iter()
        .filter(|s| !s.archived)
        .map(|s| s.id.clone())
        .collect();
    delete_sessions_by_id(conn, &live_ids)?;
    Ok(live_ids)
}

/// Delete a group node according to [`delete_node`] semantics.
fn delete_group_node(conn: &Connection, group_id: &str) -> Result<Vec<String>, String> {
    let subtree = load_group_subtree_sessions(conn, group_id)?;
    if !subtree.iter().any(|s| s.archived) {
        // Without archives, rely on foreign-key cascade and return subtree IDs for recording cleanup.
        let ids: Vec<String> = subtree.iter().map(|s| s.id.clone()).collect();
        conn.execute("DELETE FROM groups WHERE id = ?1", params![group_id])
            .map_err(|e| format!("Failed to delete group: {e}"))?;
        return Ok(ids);
    }
    // With archives, tombstone groups that still contain them and hard-delete the rest.
    let ts = now_secs();
    let mut to_delete_groups: Vec<String> = Vec::new();
    for g in descendant_group_ids(conn, group_id)? {
        if group_subtree_has_archived(conn, &g)? {
            conn.execute(
                "UPDATE groups SET deleted_at = ?1 WHERE id = ?2",
                params![ts, g],
            )
            .map_err(|e| format!("Failed to tombstone group: {e}"))?;
        } else {
            to_delete_groups.push(g);
        }
    }
    // Rehome archived roots to their nearest tombstoned group; delete live sessions and empty groups.
    rehome_archive_roots_to_own_group(conn, &subtree)?;
    let live_ids: Vec<String> = subtree
        .iter()
        .filter(|s| !s.archived)
        .map(|s| s.id.clone())
        .collect();
    delete_sessions_by_id(conn, &live_ids)?;
    for g in &to_delete_groups {
        conn.execute("DELETE FROM groups WHERE id = ?1", params![g])
            .map_err(|e| format!("Failed to delete empty group: {e}"))?;
    }
    Ok(live_ids)
}

/// Delete a project node according to [`delete_node`] semantics.
fn delete_project_node(conn: &Connection, project_id: &str) -> Result<Vec<String>, String> {
    let sessions = load_project_sessions(conn, project_id)?;
    if !sessions.iter().any(|s| s.archived) {
        // Without archives, cascade-delete the whole project.
        let ids: Vec<String> = sessions.iter().map(|s| s.id.clone()).collect();
        conn.execute("DELETE FROM projects WHERE id = ?1", params![project_id])
            .map_err(|e| format!("Failed to delete project: {e}"))?;
        return Ok(ids);
    }
    // With archives, tombstone the project/containing groups, delete others, and rehome archived roots.
    let ts = now_secs();
    conn.execute(
        "UPDATE projects SET deleted_at = ?1 WHERE id = ?2",
        params![ts, project_id],
    )
    .map_err(|e| format!("Failed to tombstone project: {e}"))?;
    let mut to_delete_groups: Vec<String> = Vec::new();
    for g in group_ids_in_project(conn, project_id)? {
        if group_subtree_has_archived(conn, &g)? {
            conn.execute(
                "UPDATE groups SET deleted_at = ?1 WHERE id = ?2",
                params![ts, g],
            )
            .map_err(|e| format!("Failed to tombstone group: {e}"))?;
        } else {
            to_delete_groups.push(g);
        }
    }
    rehome_archive_roots_to_own_group(conn, &sessions)?;
    let live_ids: Vec<String> = sessions
        .iter()
        .filter(|s| !s.archived)
        .map(|s| s.id.clone())
        .collect();
    delete_sessions_by_id(conn, &live_ids)?;
    for g in &to_delete_groups {
        conn.execute("DELETE FROM groups WHERE id = ?1", params![g])
            .map_err(|e| format!("Failed to delete empty group: {e}"))?;
    }
    Ok(live_ids)
}

/// Reattach archived roots to each one's nearest original group by following its top ancestor.
fn rehome_archive_roots_to_own_group(conn: &Connection, subtree: &[SessRow]) -> Result<(), String> {
    let map: HashMap<&str, &SessRow> = subtree.iter().map(|s| (s.id.as_str(), s)).collect();
    let archived: HashSet<&str> = subtree
        .iter()
        .filter(|s| s.archived)
        .map(|s| s.id.as_str())
        .collect();
    for s in subtree.iter().filter(|s| s.archived) {
        let is_root = match &s.parent {
            None => true,
            Some(p) => !archived.contains(p.as_str()),
        };
        if !is_root {
            continue;
        }
        // Follow the in-batch parent chain to the top ancestor and use its group as destination.
        let mut cur = s.id.as_str();
        let target_group = loop {
            let row = map.get(cur).copied();
            match row {
                Some(r) => match &r.parent {
                    Some(p) if map.contains_key(p.as_str()) => cur = p.as_str(),
                    _ => break r.group_id.clone(),
                },
                None => break None,
            }
        };
        conn.execute(
            "UPDATE sessions SET parent_session_id = NULL, group_id = ?1 WHERE id = ?2",
            params![target_group, s.id],
        )
        .map_err(|e| format!("Failed to re-home archived session: {e}"))?;
    }
    Ok(())
}

/// Reclaim empty tombstone containers upward after permanent archive deletion. Remove tombstoned groups
/// with no archives, then physically delete a tombstoned archive-free project and cascade leftovers.
fn gc_empty_tombstones(
    conn: &Connection,
    project_id: &str,
    group_id: Option<&str>,
) -> Result<(), String> {
    let mut gid = group_id.map(|s| s.to_string());
    while let Some(g) = gid {
        let row: Option<(Option<i64>, Option<String>)> = conn
            .query_row(
                "SELECT deleted_at, parent_group_id FROM groups WHERE id = ?1",
                params![g],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(|e| format!("Failed to read group for gc: {e}"))?;
        let Some((deleted_at, parent)) = row else {
            break; // Group no longer exists.
        };
        if deleted_at.is_none() {
            break; // Live groups are not reclaimed.
        }
        if group_subtree_has_archived(conn, &g)? {
            break; // Preserve groups that still contain archives.
        }
        conn.execute("DELETE FROM groups WHERE id = ?1", params![g])
            .map_err(|e| format!("Failed to gc tombstone group: {e}"))?;
        gid = parent;
    }
    let proj_deleted: Option<Option<i64>> = conn
        .query_row(
            "SELECT deleted_at FROM projects WHERE id = ?1",
            params![project_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read project for gc: {e}"))?;
    if matches!(proj_deleted, Some(Some(_))) && !project_has_archived(conn, project_id)? {
        conn.execute("DELETE FROM projects WHERE id = ?1", params![project_id])
            .map_err(|e| format!("Failed to gc tombstone project: {e}"))?;
    }
    Ok(())
}

/// Ancestry walks are bounded so an already-cyclic row set cannot spin. Trees are shallow in practice,
/// so reaching the cap means the data is corrupt and the move must be refused.
const ANCESTRY_WALK_MAX: usize = 1000;

/// Whether re-parenting `id` under `target` would make the node its own ancestor. The walk starts at the
/// target, so parenting a node to itself is rejected as well.
fn creates_session_cycle(conn: &Connection, id: &str, target: &str) -> Result<bool, String> {
    let mut cur = Some(target.to_string());
    for _ in 0..ANCESTRY_WALK_MAX {
        let Some(node) = cur else { return Ok(false) };
        if node == id {
            return Ok(true);
        }
        cur = conn
            .query_row(
                "SELECT parent_session_id FROM sessions WHERE id = ?1",
                params![node],
                |r| r.get::<_, Option<String>>(0),
            )
            .optional()
            .map_err(|e| format!("Failed to read session ancestry: {e}"))?
            .flatten();
    }
    Ok(true)
}

/// Group counterpart of `creates_session_cycle`, walking `parent_group_id`.
fn creates_group_cycle(conn: &Connection, id: &str, target: &str) -> Result<bool, String> {
    let mut cur = Some(target.to_string());
    for _ in 0..ANCESTRY_WALK_MAX {
        let Some(node) = cur else { return Ok(false) };
        if node == id {
            return Ok(true);
        }
        cur = conn
            .query_row(
                "SELECT parent_group_id FROM groups WHERE id = ?1",
                params![node],
                |r| r.get::<_, Option<String>>(0),
            )
            .optional()
            .map_err(|e| format!("Failed to read group ancestry: {e}"))?
            .flatten();
    }
    Ok(true)
}

/// Re-parent a group and, when its project changes, re-home its whole subtree (nested groups and every
/// session filed under them, archived ones included) to the target project.
fn move_group_subtree(
    conn: &Connection,
    id: &str,
    target_project_id: Option<&str>,
    target_group_id: Option<&str>,
    sort_order: i64,
) -> Result<(), String> {
    let source_project: Option<String> = conn
        .query_row("SELECT project_id FROM groups WHERE id = ?1", params![id], |r| r.get(0))
        .optional()
        .map_err(|e| format!("Failed to read group: {e}"))?;
    let tree = list_tree(conn)?;
    let before = workspace_of_group(&tree, id);
    let subtree = descendant_group_ids(conn, id)?;
    let fallbacks = fallback_directories(conn, &subtree)?;
    conn.execute(
        "UPDATE groups SET project_id = ?1, parent_group_id = ?2, sort_order = ?3 WHERE id = ?4",
        params![target_project_id, target_group_id, sort_order, id],
    )
    .map_err(|e| format!("Failed to move group: {e}"))?;
    if let Some(target) = target_project_id.filter(|t| source_project.as_deref() != Some(*t)) {
        for gid in &subtree {
            conn.execute("UPDATE groups SET project_id = ?1 WHERE id = ?2", params![target, gid])
                .map_err(|e| format!("Failed to move nested group: {e}"))?;
            conn.execute("UPDATE sessions SET project_id = ?1 WHERE group_id = ?2", params![target, gid])
                .map_err(|e| format!("Failed to move grouped sessions: {e}"))?;
        }
    }
    keep_group_directory(conn, id, before.as_deref(), &subtree, &fallbacks)
}

/// Directory each session in `group_ids` without one of its own currently falls back to, as `(session id, root)`,
/// archived sessions included: its project's root, or under a collection the root of the project its group is bound
/// to, else the collection's working directory. The binding is resolved in the database so the walk also passes
/// through tombstoned groups that hold archived sessions. Sessions with no fallback are left out.
fn fallback_directories(conn: &Connection, group_ids: &[String]) -> Result<Vec<(String, String)>, String> {
    let mut stmt = conn
        .prepare("SELECT id, project_id FROM sessions WHERE group_id = ?1 AND (cwd IS NULL OR trim(cwd) = '')")
        .map_err(|e| format!("Failed to query group sessions: {e}"))?;
    let mut out = Vec::new();
    for gid in group_ids {
        let rows = stmt
            .query_map(params![gid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))
            .map_err(|e| format!("Failed to query group sessions: {e}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| format!("Failed to read group session: {e}"))?;
        for (session_id, project_id) in rows {
            let root = match get_project_root(conn, &project_id)? {
                Some(root) => Some(root),
                None => collection_session_dir(conn, &project_id, Some(gid))?,
            };
            if let Some(root) = root {
                out.push((session_id, root));
            }
        }
    }
    Ok(out)
}

/// Project a group works in: the one it is filed under when that has a directory, else the binding on it or its
/// nearest ancestor.
fn workspace_of_group(tree: &Tree, group_id: &str) -> Option<String> {
    let group = tree.groups.iter().find(|g| g.id == group_id)?;
    tree.projects
        .iter()
        .find(|p| p.id == group.project_id && !p.root_path.trim().is_empty())
        .or_else(|| tree.bound_project(Some(group_id)))
        .map(|p| p.id.clone())
}

/// After a group move, keep the group working in the project it had. A directory project is the workspace of
/// everything filed under it, so arriving in one clears the bindings in the moved subtree. Arriving under a
/// collection keeps an explicit binding, drops it when an ancestor already supplies the same project, and binds a
/// group that would otherwise be left without a project to the one it worked in before, as when a group is
/// dragged out of its project into a collection. Sessions that relied on a fallback directory before the move keep
/// it as their own, `fallbacks` from `fallback_directories`, even when the group now inherits another binding;
/// only sessions created afterwards follow the new one.
fn keep_group_directory(
    conn: &Connection,
    id: &str,
    before: Option<&str>,
    subtree: &[String],
    fallbacks: &[(String, String)],
) -> Result<(), String> {
    let tree = list_tree(conn)?;
    let Some(group) = tree.groups.iter().find(|g| g.id == id) else { return Ok(()) };
    if tree.projects.iter().any(|p| p.id == group.project_id && !p.root_path.trim().is_empty()) {
        for gid in subtree {
            conn.execute("UPDATE groups SET bound_project_id = NULL WHERE id = ?1", params![gid])
                .map_err(|e| format!("Failed to clear group project: {e}"))?;
        }
        return Ok(());
    }
    let own = group
        .bound_project_id
        .as_deref()
        .filter(|pid| tree.projects.iter().any(|p| p.id == *pid && !p.root_path.trim().is_empty()));
    let inherited = tree.bound_project(group.parent_group_id.as_deref()).map(|p| p.id.as_str());
    let binding = match (own, inherited) {
        (Some(own), Some(inherited)) if own == inherited => None,
        (Some(own), _) => Some(own.to_string()),
        (None, None) => before.map(str::to_string),
        (None, Some(_)) => None,
    };
    if binding != group.bound_project_id {
        conn.execute("UPDATE groups SET bound_project_id = ?2 WHERE id = ?1", params![id, binding])
            .map_err(|e| format!("Failed to update group project: {e}"))?;
    }
    for (session_id, root) in fallbacks {
        conn.execute(
            "UPDATE sessions SET cwd = ?1 WHERE id = ?2 AND (cwd IS NULL OR trim(cwd) = '')",
            params![root, session_id],
        )
        .map_err(|e| format!("Failed to set session directory: {e}"))?;
    }
    fill_session_directories(conn, subtree)
}

/// Move a node to a new parent and sort position; projects support reordering only.
pub fn move_node(
    conn: &Connection,
    kind: NodeKind,
    id: &str,
    target_project_id: Option<&str>,
    target_group_id: Option<&str>,
    target_parent_session_id: Option<&str>,
    sort_order: i64,
) -> Result<(), String> {
    match kind {
        NodeKind::Group => {
            // A group that becomes its own ancestor makes every recursive descendant query below spin
            // while holding the connection mutex, so refuse the move instead of persisting the cycle.
            if let Some(parent) = target_group_id {
                if creates_group_cycle(conn, id, parent)? {
                    return Err("Cannot move a group into itself or its own subtree".into());
                }
            }
            // A session launches in its own project's root, so a cross-project move must carry every nested
            // group and session along; otherwise they would sit under the new project but still start in the
            // old one. A savepoint keeps this atomic even when the caller already holds a transaction.
            conn.execute_batch("SAVEPOINT move_group")
                .map_err(|e| format!("Failed to begin group move: {e}"))?;
            let moved = move_group_subtree(conn, id, target_project_id, target_group_id, sort_order);
            let end = if moved.is_ok() { "RELEASE move_group" } else { "ROLLBACK TO move_group; RELEASE move_group" };
            conn.execute_batch(end).map_err(|e| format!("Failed to finish group move: {e}"))?;
            moved?;
        }
        NodeKind::Session => {
            // Same cycle guard as groups: `move_node` is reachable over the WebSocket dispatch, where no
            // drag-and-drop check stands between a caller and a self-parenting session.
            if let Some(parent) = target_parent_session_id {
                if creates_session_cycle(conn, id, parent)? {
                    return Err("Cannot move a session into itself or its own subtree".into());
                }
            }
            // Refuse moving a session into a collection root; legacy sessions already living directly
            // under that collection may still be reordered in place.
            if let Some(target_pid) = target_project_id {
                let target_has_group = target_group_id.is_some_and(|s| !s.trim().is_empty());
                let target_has_parent =
                    target_parent_session_id.is_some_and(|s| !s.trim().is_empty());
                if !target_has_group && !target_has_parent {
                    let existing_pos: Option<(String, Option<String>, Option<String>)> = conn
                        .query_row(
                            "SELECT project_id, group_id, parent_session_id FROM sessions WHERE id = ?1",
                            params![id],
                            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                        )
                        .optional()
                        .map_err(|e| format!("Failed to read session: {e}"))?;
                    let already_there = existing_pos.is_some_and(|(pid, gid, parent)| {
                        pid == target_pid
                            && gid.as_deref().is_none_or(|s| s.trim().is_empty())
                            && parent.as_deref().is_none_or(|s| s.trim().is_empty())
                    });
                    if !already_there {
                        guard_direct_session_container(conn, target_pid, None, None)?;
                    }
                }
            }
            // Session parent modes are exclusive: group/project-root clears parent_session_id;
            // nesting uses the parent's group and session ID. Descendants are drawn under the moved session, so
            // they move to its project and group too, keeping their parent links and own directories; a
            // savepoint keeps the subtree consistent.
            conn.execute_batch("SAVEPOINT move_session")
                .map_err(|e| format!("Failed to begin session move: {e}"))?;
            let moved = conn
                .execute(
                    "UPDATE sessions SET project_id = ?1, group_id = ?2, parent_session_id = ?3, sort_order = ?4 WHERE id = ?5",
                    params![target_project_id, target_group_id, target_parent_session_id, sort_order, id],
                )
                .and_then(|_| {
                    conn.execute(
                        "WITH RECURSIVE sub(id) AS (
                           SELECT id FROM sessions WHERE parent_session_id = ?3
                           UNION
                           SELECT s.id FROM sessions s JOIN sub ON s.parent_session_id = sub.id
                         )
                         UPDATE sessions SET project_id = ?1, group_id = ?2 WHERE id IN (SELECT id FROM sub)",
                        params![target_project_id, target_group_id, id],
                    )
                })
                .map_err(|e| format!("Failed to move session: {e}"));
            let end = if moved.is_ok() { "RELEASE move_session" } else { "ROLLBACK TO move_session; RELEASE move_session" };
            conn.execute_batch(end).map_err(|e| format!("Failed to finish session move: {e}"))?;
            moved?;
        }
        NodeKind::Project => {
            conn.execute(
                "UPDATE projects SET sort_order = ?1 WHERE id = ?2",
                params![sort_order, id],
            )
            .map_err(|e| format!("Failed to move project: {e}"))?;
        }
    }
    Ok(())
}

/// Persist a project/group's expanded or collapsed state.
pub fn set_collapsed(
    conn: &Connection,
    kind: NodeKind,
    id: &str,
    collapsed: bool,
) -> Result<(), String> {
    let table = match kind {
        NodeKind::Project => "projects",
        NodeKind::Group => "groups",
        // Hierarchical sessions also have collapse state, meaningful only when they have children.
        NodeKind::Session => "sessions",
    };
    let live = if matches!(kind, NodeKind::Session) { "" } else { " AND deleted_at IS NULL" };
    let sql = format!("UPDATE {table} SET collapsed = ?1 WHERE id = ?2{live}");
    let changed = conn.execute(&sql, params![collapsed as i64, id])
        .map_err(|e| format!("Failed to update collapsed state: {e}"))?;
    if changed == 0 { return Err(format!("Node not found: {id}")); }
    Ok(())
}

/// Move a project into a live collection, or detach it to the top level. Membership changes presentation only:
/// session ownership, working directories and running processes remain unchanged. Collections are project rows,
/// so ancestor traversal rejects self-membership and cycles, including those involving existing collections.
pub fn set_project_collection(
    conn: &Connection,
    project_id: &str,
    collection_id: Option<&str>,
) -> Result<(), String> {
    let tx = conn.unchecked_transaction().map_err(|e| format!("Failed to begin collection move: {e}"))?;
    apply_project_collection(&tx, project_id, collection_id)?;
    tx.commit().map_err(|e| format!("Failed to commit collection move: {e}"))?;
    Ok(())
}

fn apply_project_collection(conn: &Connection, project_id: &str, collection_id: Option<&str>) -> Result<(), String> {
    system_collections::guard(project_id)?;
    system_collections::guard_destination(conn, collection_id)?;
    let collection_id = system_collections::default_parent(conn, project_id, collection_id)?;
    let source = conn.query_row("SELECT 1 FROM projects WHERE id = ?1 AND deleted_at IS NULL",
        params![project_id], |_| Ok(())).optional().map_err(|e| format!("Failed to read project: {e}"))?;
    if source.is_none() { return Err(format!("Project not found: {project_id}")); }
    let mut ancestor = collection_id.map(str::to_string);
    let mut seen = HashSet::new();
    while let Some(id) = ancestor {
        if id == project_id || !seen.insert(id.clone()) {
            return Err("A collection cannot contain itself or one of its ancestors".into());
        }
        let row = conn.query_row(
            "SELECT root_path, collection_id FROM projects WHERE id = ?1 AND deleted_at IS NULL",
            params![id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?)))
            .optional().map_err(|e| format!("Failed to read collection: {e}"))?;
        let Some((root, parent)) = row else { return Err(format!("Collection not found: {id}")); };
        if !root.trim().is_empty() { return Err("The destination must be a collection".into()); }
        ancestor = parent;
    }
    conn.execute("UPDATE projects SET collection_id = ?1 WHERE id = ?2", params![collection_id, project_id])
        .map_err(|e| format!("Failed to move project to collection: {e}"))?;
    Ok(())
}

/// Import and assign membership in one transaction; an invalid destination leaves the tree unchanged.
pub fn import_project_into_collection(conn: &Connection, root_path: &str, collection_id: Option<&str>) -> Result<Project, String> {
    let Some(collection_id) = collection_id else { return import_project(conn, root_path); };
    let tx = conn.unchecked_transaction().map_err(|e| format!("Failed to begin project import: {e}"))?;
    let mut project = import_project(&tx, root_path)?;
    apply_project_collection(&tx, &project.id, Some(collection_id))?;
    project.collection_id = Some(collection_id.to_string());
    tx.commit().map_err(|e| format!("Failed to commit project import: {e}"))?;
    Ok(project)
}

/// Create a collection with an optional parent collection and optional bound working directory,
/// using the same live-parent and cycle validation as moves.
pub fn create_virtual_project_with_dir(
    conn: &Connection,
    name: &str,
    collection_id: Option<&str>,
    working_dir: Option<&str>,
) -> Result<Project, String> {
    let Some(collection_id) = collection_id else {
        return create_virtual_project_inner(conn, name, working_dir);
    };
    let tx = conn.unchecked_transaction().map_err(|e| format!("Failed to begin collection creation: {e}"))?;
    let mut project = create_virtual_project_inner(&tx, name, working_dir)?;
    apply_project_collection(&tx, &project.id, Some(collection_id))?;
    project.collection_id = Some(collection_id.to_string());
    tx.commit().map_err(|e| format!("Failed to commit collection creation: {e}"))?;
    Ok(project)
}

/// Bind or clear a user collection's working directory. Only live non-system collections can bind a
/// working directory; existing sessions keep the directory they were created with, while sessions
/// created afterwards inherit the new directory (including from child collections without their own).
pub fn set_collection_working_dir(
    conn: &Connection,
    project_id: &str,
    working_dir: Option<&str>,
) -> Result<Option<String>, String> {
    system_collections::guard(project_id)?;
    let is_collection: Option<bool> = conn
        .query_row(
            "SELECT root_path = '' FROM projects WHERE id = ?1 AND deleted_at IS NULL",
            params![project_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read collection: {e}"))?;
    match is_collection {
        None => return Err(format!("Collection not found: {project_id}")),
        Some(false) => return Err("Only collections can bind a working directory".into()),
        Some(true) => {}
    }
    let normalized = normalize_collection_working_dir(working_dir)?;
    conn.execute(
        "UPDATE projects SET working_dir = ?1 WHERE id = ?2 AND deleted_at IS NULL",
        params![normalized, project_id],
    )
    .map_err(|e| format!("Failed to update collection working directory: {e}"))?;
    Ok(normalized)
}

/// Convert a live top-level group inside a collection into a child collection under the same parent
/// collection so projects and sub-collections can be mounted beneath it. Direct sessions (live and
/// archived) become direct sessions of the new collection, and nested subgroups become top-level
/// groups of the new collection while preserving their subtree, markers, and bound workspaces.
pub fn convert_group_to_collection(
    conn: &Connection,
    group_id: &str,
    name: Option<&str>,
) -> Result<Project, String> {
    let tx = conn
        .unchecked_transaction()
        .map_err(|e| format!("Failed to begin group conversion: {e}"))?;

    let row: Option<(
        String,
        Option<String>,
        String,
        i64,
        bool,
        Option<String>,
        Option<String>,
        Option<String>,
        i64,
    )> = tx
        .query_row(
            "SELECT project_id, parent_group_id, name, sort_order, collapsed,
                    worktree_path, worktree_base_ref, mark, created_at
             FROM groups
             WHERE id = ?1 AND deleted_at IS NULL",
            params![group_id],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get::<_, i64>(4)? != 0,
                    r.get(5)?,
                    r.get(6)?,
                    r.get(7)?,
                    r.get(8)?,
                ))
            },
        )
        .optional()
        .map_err(|e| format!("Failed to read group: {e}"))?;

    let Some((
        parent_project_id,
        parent_group_id,
        group_name,
        sort_order,
        collapsed,
        worktree_path,
        worktree_base_ref,
        mark,
        created_at,
    )) = row
    else {
        return Err(format!("Group not found: {group_id}"));
    };

    if parent_group_id.as_deref().is_some_and(|id| !id.trim().is_empty()) {
        return Err("Only top-level groups in a collection can be converted to a collection".into());
    }

    let parent_root: Option<String> = tx
        .query_row(
            "SELECT root_path FROM projects WHERE id = ?1 AND deleted_at IS NULL",
            params![&parent_project_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed to read parent collection: {e}"))?;
    match parent_root {
        None => return Err(format!("Collection not found: {parent_project_id}")),
        Some(root) if !root.trim().is_empty() => {
            return Err("Only groups inside a collection can be converted to a collection".into());
        }
        Some(_) => {}
    }
    system_collections::guard_destination(&tx, Some(&parent_project_id))?;

    let target_name = name.unwrap_or(&group_name).trim();
    if target_name.is_empty() {
        return Err("Collection name must not be empty".into());
    }
    if collection_name_taken(&tx, target_name, None)? {
        return Err(DUPLICATE_COLLECTION_NAME.into());
    }

    let subtree = descendant_group_ids(&tx, group_id)?;
    let child_descendants: Vec<String> = subtree
        .into_iter()
        .filter(|id| id != group_id)
        .collect();

    let clean_worktree = worktree_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    let bound_project = group_bound_project(&tx, group_id)?;

    // Preserve the directory that direct non-browser sessions in the group would have launched in,
    // since collections carry `working_dir` rather than group worktree or bound-project metadata.
    let direct_fallback_dir = clean_worktree
        .as_deref()
        .or_else(|| bound_project.as_ref().map(|(_, _, root)| root.as_str()));
    if let Some(dir) = direct_fallback_dir {
        tx.execute(
            "WITH RECURSIVE ssub(id) AS (
               SELECT id FROM sessions WHERE group_id = ?2
               UNION
               SELECT s.id FROM sessions s JOIN ssub ON s.parent_session_id = ssub.id
             )
             UPDATE sessions SET cwd = ?1
             WHERE id IN (SELECT id FROM ssub)
               AND kind <> 'browser'
               AND (cwd IS NULL OR trim(cwd) = '')",
            params![dir, group_id],
        )
        .map_err(|e| format!("Failed to preserve session working directory: {e}"))?;
    }

    // Carry inherited bound-project and worktree bindings down to direct child groups that had
    // none of their own before disconnecting them from the converted group.
    if let Some((ref bp_id, _, _)) = bound_project {
        tx.execute(
            "UPDATE groups SET bound_project_id = ?1
             WHERE parent_group_id = ?2
               AND (bound_project_id IS NULL OR trim(bound_project_id) = '')",
            params![bp_id, group_id],
        )
        .map_err(|e| format!("Failed to preserve subgroup project binding: {e}"))?;
    }
    if let Some(ref wt) = clean_worktree {
        tx.execute(
            "UPDATE groups SET worktree_path = ?1, worktree_base_ref = ?2
             WHERE parent_group_id = ?3
               AND (worktree_path IS NULL OR trim(worktree_path) = '')",
            params![wt, worktree_base_ref.as_deref(), group_id],
        )
        .map_err(|e| format!("Failed to preserve subgroup worktree binding: {e}"))?;
    }

    // Derive an optional collection working directory when the group pointed at an existing folder;
    // ignore missing paths so converting a group whose old worktree was removed still succeeds.
    let working_dir = clean_worktree
        .as_deref()
        .and_then(|dir| normalize_collection_working_dir(Some(dir)).ok().flatten())
        .or_else(|| {
            bound_project
                .as_ref()
                .and_then(|(_, _, root)| normalize_collection_working_dir(Some(root)).ok().flatten())
        });

    let new_collection_id = new_id();
    let project = Project {
        id: new_collection_id.clone(),
        name: target_name.to_string(),
        root_path: String::new(),
        color: None,
        sort_order,
        collapsed,
        mark: mark.clone(),
        collection_id: Some(parent_project_id.clone()),
        working_dir: working_dir.clone(),
        extra_roots: Vec::new(),
        created_at,
    };

    tx.execute(
        "INSERT INTO projects
           (id, name, root_path, color, sort_order, collapsed, mark, collection_id, working_dir, created_at)
         VALUES (?1, ?2, '', NULL, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            project.id,
            project.name,
            project.sort_order,
            project.collapsed as i64,
            project.mark,
            project.collection_id,
            project.working_dir,
            project.created_at,
        ],
    )
    .map_err(|e| format!("Failed to create collection from group: {e}"))?;

    // Re-parent direct sessions (live and archived, plus any child sessions) to the new collection root.
    tx.execute(
        "WITH RECURSIVE ssub(id) AS (
           SELECT id FROM sessions WHERE group_id = ?2
           UNION
           SELECT s.id FROM sessions s JOIN ssub ON s.parent_session_id = ssub.id
         )
         UPDATE sessions SET project_id = ?1, group_id = NULL WHERE id IN (SELECT id FROM ssub)",
        params![&new_collection_id, group_id],
    )
    .map_err(|e| format!("Failed to move group sessions to collection: {e}"))?;

    // Promote direct child groups (live and tombstones) to top-level groups of the new collection.
    tx.execute(
        "UPDATE groups SET project_id = ?1, parent_group_id = NULL WHERE parent_group_id = ?2",
        params![&new_collection_id, group_id],
    )
    .map_err(|e| format!("Failed to move direct subgroups to collection: {e}"))?;

    // Move remaining nested subgroups and every session inside all subgroups to the new collection.
    for gid in &child_descendants {
        tx.execute(
            "UPDATE groups SET project_id = ?1 WHERE id = ?2",
            params![&new_collection_id, gid],
        )
        .map_err(|e| format!("Failed to move subgroup to collection: {e}"))?;
        tx.execute(
            "WITH RECURSIVE ssub(id) AS (
               SELECT id FROM sessions WHERE group_id = ?2
               UNION
               SELECT s.id FROM sessions s JOIN ssub ON s.parent_session_id = ssub.id
             )
             UPDATE sessions SET project_id = ?1 WHERE id IN (SELECT id FROM ssub)",
            params![&new_collection_id, gid],
        )
        .map_err(|e| format!("Failed to move subgroup sessions to collection: {e}"))?;
    }

    // All children have been detached, so deleting the old group row cascades nothing.
    tx.execute("DELETE FROM groups WHERE id = ?1", params![group_id])
        .map_err(|e| format!("Failed to remove converted group: {e}"))?;

    tx.commit()
        .map_err(|e| format!("Failed to commit group conversion: {e}"))?;
    Ok(project)
}

/// Attach an additional directory root to a project (shared by all sessions in that folder project)
/// or to an individual session (for sessions inside collections such as Tasks/Chat).
pub fn add_extra_root(
    conn: &Connection,
    kind: NodeKind,
    id: &str,
    raw_path: &str,
) -> Result<Vec<String>, String> {
    let dir = normalize_collection_working_dir(Some(raw_path))?
        .ok_or_else(|| "Folder path must not be empty".to_string())?;
    match kind {
        NodeKind::Project => {
            system_collections::guard(id)?;
            let row: Option<(String, Option<String>, Option<String>)> = conn
                .query_row(
                    "SELECT root_path, working_dir, extra_roots FROM projects WHERE id = ?1 AND deleted_at IS NULL",
                    params![id],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )
                .optional()
                .map_err(|e| format!("Failed to read project: {e}"))?;
            let Some((root_path, working_dir, raw_extra)) = row else {
                return Err(format!("Project not found: {id}"));
            };
            let primary = normalize_windows_verbatim_path(root_path);
            let bound = normalize_optional_windows_verbatim_path(working_dir);
            if (!primary.is_empty() && same_root_path(&primary, &dir))
                || bound.as_deref().is_some_and(|b| !b.is_empty() && same_root_path(b, &dir))
            {
                return Err("This folder is already open in the file tree".into());
            }
            let mut roots = parse_extra_roots(raw_extra);
            if roots.iter().any(|existing| same_root_path(existing, &dir)) {
                return Err("This folder is already added".into());
            }
            roots.push(dir);
            conn.execute(
                "UPDATE projects SET extra_roots = ?1 WHERE id = ?2 AND deleted_at IS NULL",
                params![encode_extra_roots(&roots), id],
            )
            .map_err(|e| format!("Failed to update project folders: {e}"))?;
            Ok(roots)
        }
        NodeKind::Session => {
            let row: Option<(Option<String>, Option<String>)> = conn
                .query_row(
                    "SELECT cwd, extra_roots FROM sessions WHERE id = ?1",
                    params![id],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()
                .map_err(|e| format!("Failed to read session: {e}"))?;
            let Some((cwd, raw_extra)) = row else {
                return Err(format!("Session not found: {id}"));
            };
            let primary = normalize_optional_windows_verbatim_path(cwd);
            if primary.as_deref().is_some_and(|p| !p.is_empty() && same_root_path(p, &dir)) {
                return Err("This folder is already open in the file tree".into());
            }
            let mut roots = parse_extra_roots(raw_extra);
            if roots.iter().any(|existing| same_root_path(existing, &dir)) {
                return Err("This folder is already added".into());
            }
            roots.push(dir);
            conn.execute(
                "UPDATE sessions SET extra_roots = ?1 WHERE id = ?2",
                params![encode_extra_roots(&roots), id],
            )
            .map_err(|e| format!("Failed to update session folders: {e}"))?;
            Ok(roots)
        }
        NodeKind::Group => Err("Extra folders can only be attached to a project or session".into()),
    }
}

/// Detach a previously attached directory root from a project or session without touching disk.
/// Does not require the directory to still exist so stale or deleted folders can always be removed.
pub fn remove_extra_root(
    conn: &Connection,
    kind: NodeKind,
    id: &str,
    raw_path: &str,
) -> Result<Vec<String>, String> {
    let target = normalize_windows_verbatim_path(raw_path.trim().to_string());
    if target.is_empty() {
        return Err("Folder path must not be empty".into());
    }
    match kind {
        NodeKind::Project => {
            system_collections::guard(id)?;
            let raw_extra: Option<Option<String>> = conn
                .query_row(
                    "SELECT extra_roots FROM projects WHERE id = ?1 AND deleted_at IS NULL",
                    params![id],
                    |r| r.get(0),
                )
                .optional()
                .map_err(|e| format!("Failed to read project: {e}"))?;
            let Some(raw_extra) = raw_extra else {
                return Err(format!("Project not found: {id}"));
            };
            let mut roots = parse_extra_roots(raw_extra);
            roots.retain(|existing| !same_root_path(existing, &target));
            conn.execute(
                "UPDATE projects SET extra_roots = ?1 WHERE id = ?2 AND deleted_at IS NULL",
                params![encode_extra_roots(&roots), id],
            )
            .map_err(|e| format!("Failed to update project folders: {e}"))?;
            Ok(roots)
        }
        NodeKind::Session => {
            let raw_extra: Option<Option<String>> = conn
                .query_row(
                    "SELECT extra_roots FROM sessions WHERE id = ?1",
                    params![id],
                    |r| r.get(0),
                )
                .optional()
                .map_err(|e| format!("Failed to read session: {e}"))?;
            let Some(raw_extra) = raw_extra else {
                return Err(format!("Session not found: {id}"));
            };
            let mut roots = parse_extra_roots(raw_extra);
            roots.retain(|existing| !same_root_path(existing, &target));
            conn.execute(
                "UPDATE sessions SET extra_roots = ?1 WHERE id = ?2",
                params![encode_extra_roots(&roots), id],
            )
            .map_err(|e| format!("Failed to update session folders: {e}"))?;
            Ok(roots)
        }
        NodeKind::Group => Err("Extra folders can only be attached to a project or session".into()),
    }
}

/// Return a complete three-table tree snapshot ordered by sort_order.
pub fn list_tree(conn: &Connection) -> Result<Tree, String> {
    // Exclude hidden deleted_at tombstones retained only because they contain archived sessions.
    let projects = query_all(
        conn,
        "SELECT id, name, root_path, color, sort_order, collapsed, created_at, mark, collection_id, working_dir, extra_roots
         FROM projects WHERE deleted_at IS NULL ORDER BY sort_order",
        map_project,
    )?;
    let groups = query_all(
        conn,
        "SELECT id, project_id, parent_group_id, name, sort_order, collapsed, created_at, \
         worktree_path, worktree_base_ref, mark, bound_project_id
         FROM groups WHERE deleted_at IS NULL ORDER BY sort_order",
        map_group,
    )?;
    // The normal tree excludes archived sessions, which appear through list_archived.
    let mut sessions = query_all(
        conn,
        &format!(
            "SELECT {SESSION_COLUMNS} FROM sessions WHERE archived_at IS NULL ORDER BY sort_order"
        ),
        map_session,
    )?;

    attach_orchestration_roles(conn, &mut sessions)?;

    Ok(Tree {
        projects,
        groups,
        sessions,
    })
}

/// Annotate sessions participating in any `plan_execute_runs` workflow with their primary role
/// (`planner`, `reviewer`, `executor`, or `owner`). Active workflows outrank finished ones, and
/// within the same activity tier `planner > reviewer > executor > owner`.
fn attach_orchestration_roles(conn: &Connection, sessions: &mut [Session]) -> Result<(), String> {
    if sessions.is_empty() {
        return Ok(());
    }
    let has_table: bool = conn
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'plan_execute_runs')",
            [],
            |r| r.get(0),
        )
        .map_err(|e| format!("Failed to inspect orchestration table: {e}"))?;
    if !has_table {
        return Ok(());
    }
    let mut stmt = conn
        .prepare(
            "SELECT r.planner_id, r.executor_id, r.reviewer_id, r.owner_id, \
                    COALESCE(pr.state, r.state) AS effective_state \
             FROM plan_execute_runs r \
             LEFT JOIN plan_execute_tasks t ON t.run_id = r.id \
             LEFT JOIN plan_execute_runs pr ON pr.id = t.parent_id",
        )
        .map_err(|e| format!("Failed to query orchestration roles: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, Option<String>>(1)?,
                row.get::<_, Option<String>>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, String>(4)?,
            ))
        })
        .map_err(|e| format!("Failed to read orchestration roles: {e}"))?;

    // Higher rank wins: active (4..7) outranks ended (0..3); planner > reviewer > executor > owner.
    let mut roles: std::collections::HashMap<String, (u8, &'static str)> =
        std::collections::HashMap::new();
    let mut record = |id: String, role: &'static str, base_rank: u8, active: bool| {
        let rank = base_rank + if active { 4 } else { 0 };
        match roles.get(&id) {
            Some((existing, _)) if *existing >= rank => {}
            _ => {
                roles.insert(id, (rank, role));
            }
        }
    };
    for row in rows {
        let (planner_id, executor_id, reviewer_id, owner_id, state) =
            row.map_err(|e| format!("Failed to decode orchestration role: {e}"))?;
        let active = !matches!(state.as_str(), "completed" | "stopped");
        record(planner_id, "planner", 3, active);
        if let Some(id) = reviewer_id {
            record(id, "reviewer", 2, active);
        }
        if let Some(id) = executor_id {
            record(id, "executor", 1, active);
        }
        record(owner_id, "owner", 0, active);
    }
    for session in sessions.iter_mut() {
        if let Some((_, role)) = roles.get(&session.id) {
            session.orchestration_role = Some((*role).to_string());
        }
    }
    Ok(())
}

/// List archived roots most-recent-first for the archive browser.
///
/// Show only archived sessions whose parent is absent/nonarchived. Archiving marks full subtrees, so
/// descendants do not appear separately; restoring the root restores everything without invisible orphans.
pub fn list_archived(conn: &Connection) -> Result<Vec<Session>, String> {
    query_all(
        conn,
        &format!(
            "SELECT {SESSION_COLUMNS} FROM sessions s
             WHERE s.archived_at IS NOT NULL
               AND (s.parent_session_id IS NULL OR NOT EXISTS (
                     SELECT 1 FROM sessions p
                     WHERE p.id = s.parent_session_id AND p.archived_at IS NOT NULL))
             ORDER BY s.archived_at DESC"
        ),
        map_session,
    )
}

/// List every archived session, descendants included, for the knowledge-base Collections tree,
/// which nests archived children under their archived parent instead of hiding them.
pub fn list_archived_all(conn: &Connection) -> Result<Vec<Session>, String> {
    query_all(
        conn,
        &format!(
            "SELECT {SESSION_COLUMNS} FROM sessions WHERE archived_at IS NOT NULL ORDER BY archived_at DESC"
        ),
        map_session,
    )
}

/// List **all** sessions, including archived descendants, for global content search.
pub fn list_all_sessions(conn: &Connection) -> Result<Vec<Session>, String> {
    query_all(
        conn,
        &format!("SELECT {SESSION_COLUMNS} FROM sessions ORDER BY sort_order"),
        map_session,
    )
}

/// Read one session by ID for post-stop index rebuild; missing returns Ok(None).
pub fn get_session(conn: &Connection, id: &str) -> Result<Option<Session>, String> {
    conn.query_row(
        &format!("SELECT {SESSION_COLUMNS} FROM sessions WHERE id = ?1"),
        params![id],
        map_session,
    )
    .optional()
    .map_err(|e| format!("Failed to read session: {e}"))
}

/// Archive or restore an **entire session subtree** by setting or clearing archived_at.
///
/// Subtree semantics prevent children becoming invisible orphans. Only flags change; data and
/// recordings remain, allowing exact agent resume after restoration.
///
/// Restoration also revives tombstoned project/group ancestors so the session has a visible location.
/// Archived children detached from a deleted live parent restore under their nearest live group.
pub fn set_archived(conn: &Connection, id: &str, archived: bool) -> Result<(), String> {
    let ts: Option<i64> = if archived { Some(now_secs()) } else { None };
    conn.execute(
        "UPDATE sessions SET archived_at = ?1 WHERE id IN (
           WITH RECURSIVE descendants(id) AS (
             SELECT ?2
             UNION ALL
             SELECT s.id FROM sessions s
               JOIN descendants d ON s.parent_session_id = d.id
           )
           SELECT id FROM descendants
         )",
        params![ts, id],
    )
    .map_err(|e| format!("Failed to update archived state: {e}"))?;
    if !archived {
        restore_container_chain(conn, id)?;
    }
    Ok(())
}

/// Clear tombstones along a session's project/group chain; live containers are unchanged.
fn restore_container_chain(conn: &Connection, id: &str) -> Result<(), String> {
    let Some((project, group)) = session_project_and_group(conn, id)? else {
        return Ok(());
    };
    conn.execute(
        "UPDATE projects SET deleted_at = NULL WHERE id = ?1 AND deleted_at IS NOT NULL",
        params![project],
    )
    .map_err(|e| format!("Failed to restore project: {e}"))?;
    // Clear tombstones up the full ancestor group chain.
    let mut gid = group;
    while let Some(g) = gid {
        let parent: Option<Option<String>> = conn
            .query_row(
                "SELECT parent_group_id FROM groups WHERE id = ?1",
                params![g],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| format!("Failed to read group parent: {e}"))?;
        let Some(parent) = parent else {
            break; // Group no longer exists.
        };
        conn.execute(
            "UPDATE groups SET deleted_at = NULL WHERE id = ?1 AND deleted_at IS NOT NULL",
            params![g],
        )
        .map_err(|e| format!("Failed to restore group: {e}"))?;
        gid = parent;
    }
    Ok(())
}

/// Archive a group as a deletion-like operation: archive all subtree sessions, then delete the group.
/// Because it now contains archives, deletion turns it into a hidden tombstone. Its sessions appear as
/// archived roots; restoring any one revives the group. Parent sessions already use subtree archiving.
///
/// Empty groups contain nothing restorable and are deleted permanently.
pub fn archive_group(conn: &Connection, group_id: &str) -> Result<(), String> {
    let ids: Vec<String> = load_group_subtree_sessions(conn, group_id)?
        .into_iter()
        .map(|s| s.id)
        .collect();
    if !ids.is_empty() {
        let ts = now_secs();
        let placeholders = vec!["?"; ids.len()].join(",");
        // Preserve original archive timestamps on sessions already archived.
        let sql = format!(
            "UPDATE sessions SET archived_at = ? WHERE archived_at IS NULL AND id IN ({placeholders})"
        );
        let mut p: Vec<&dyn rusqlite::ToSql> = Vec::with_capacity(ids.len() + 1);
        p.push(&ts);
        for id in &ids {
            p.push(id as &dyn rusqlite::ToSql);
        }
        conn.execute(&sql, p.as_slice())
            .map_err(|e| format!("Failed to archive group sessions: {e}"))?;
    }
    // Delete the group into a tombstone when archives exist; an empty group is removed physically.
    delete_group_node(conn, group_id)?;
    Ok(())
}

/// Archive a user collection the way [`archive_group`] archives a group: archive every session in it,
/// return member projects to their default parent as deletion does, then delete the collection. Because
/// it now contains archives, deletion turns it into a hidden tombstone that restoring any session revives.
///
/// A collection without sessions contains nothing restorable and is deleted permanently. Fixed
/// collections and folder projects cannot be archived.
pub fn archive_collection(conn: &Connection, id: &str) -> Result<(), String> {
    system_collections::guard(id)?;
    let tx = conn.unchecked_transaction().map_err(|e| format!("Failed to begin collection archive: {e}"))?;
    let virtual_project: Option<bool> = tx
        .query_row("SELECT root_path = '' FROM projects WHERE id = ?1 AND deleted_at IS NULL", params![id], |r| r.get(0))
        .optional()
        .map_err(|e| format!("Failed to read collection: {e}"))?;
    match virtual_project {
        None => return Err("Collection not found".into()),
        Some(false) => return Err("Only collections can be archived".into()),
        Some(true) => {}
    }
    // Preserve original archive timestamps on sessions already archived.
    tx.execute(
        "UPDATE sessions SET archived_at = ?1 WHERE archived_at IS NULL AND project_id = ?2",
        params![now_secs(), id],
    )
    .map_err(|e| format!("Failed to archive collection sessions: {e}"))?;
    release_and_delete_project(&tx, id)?;
    tx.commit().map_err(|e| format!("Failed to commit collection archive: {e}"))?;
    Ok(())
}

/// Return a session and all descendant IDs for recording-file cleanup.
pub fn session_ids_in_subtree(conn: &Connection, id: &str) -> Result<Vec<String>, String> {
    let mut stmt = conn
        .prepare(
            "WITH RECURSIVE descendants(id) AS (
               SELECT ?1
               UNION ALL
               SELECT s.id FROM sessions s
                 JOIN descendants d ON s.parent_session_id = d.id
             )
             SELECT id FROM descendants",
        )
        .map_err(|e| format!("Failed to query session subtree: {e}"))?;
    let rows = stmt
        .query_map(params![id], |row| row.get::<_, String>(0))
        .map_err(|e| format!("Failed to query session subtree: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read session id: {e}"))?);
    }
    Ok(out)
}

fn query_all<T>(
    conn: &Connection,
    sql: &str,
    map: impl Fn(&Row) -> rusqlite::Result<T>,
) -> Result<Vec<T>, String> {
    let mut stmt = conn
        .prepare(sql)
        .map_err(|e| format!("Failed to prepare query: {e}"))?;
    let rows = stmt
        .query_map([], |row| map(row))
        .map_err(|e| format!("Query failed: {e}"))?;
    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read row: {e}"))?);
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::NodeKind;
    use rusqlite::Connection;

    fn mem_conn() -> Connection {
        let conn = Connection::open_in_memory().expect("failed to open the in-memory database");
        conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
        conn.execute_batch(crate::db::schema::SCHEMA).unwrap();
        conn
    }

    #[test]
    fn new_sessions_at_top_preserves_existing_sibling_order() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let group = create_group(&conn, &project.id, None, "Group").unwrap();
        let create = |group_id, name| {
            create_session(
                &conn, &project.id, group_id, name, SessionKind::Claude,
                None, None, None, None, None,
            )
            .unwrap()
        };
        let outside = create(None, "Outside");
        let first = create(Some(group.id.as_str()), "First");
        let second = create(Some(group.id.as_str()), "Second");
        conn.execute("UPDATE sessions SET sort_order = 10 WHERE id = ?1", [&second.id]).unwrap();
        conn.execute("UPDATE sessions SET sort_order = -5000 WHERE id = ?1", [&outside.id]).unwrap();
        let bottom = create(Some(group.id.as_str()), "Bottom");
        assert!(bottom.sort_order >= first.sort_order);

        set_app_settings(
            &conn,
            &HashMap::from([("vlx-settings".to_string(), r#"{"newSessionsAtTop":true}"#.to_string())]),
        )
        .unwrap();
        let top = create(Some(group.id.as_str()), "Top");
        assert_eq!(top.sort_order, -990);
        assert!(create(Some(group.id.as_str()), "New top").sort_order < top.sort_order);
        let stored_order: i64 = conn.query_row(
            "SELECT sort_order FROM sessions WHERE id = ?1", [&second.id], |row| row.get(0),
        ).unwrap();
        assert_eq!(stored_order, 10);
    }

    /// Build a `SessionBrief` list for resolution tests without touching a database.
    fn brief(id: &str, name: &str) -> SessionBrief {
        SessionBrief {
            session_id: id.to_string(),
            name: name.to_string(),
            kind: SessionKind::Claude,
            archived: false,
            cwd: None,
        }
    }

    /// A project with one session, the parent an orchestration hangs off.
    fn orch_fixture(conn: &Connection) -> String {
        let project = import_project(conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        create_session(
            conn,
            &project.id,
            None,
            "main",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap()
        .id
    }

    #[test]
    fn orch_run_records_the_request_then_its_outcome() {
        let conn = mem_conn();
        let parent = orch_fixture(&conn);
        let names = vec!["split".to_string(), "migrate".to_string(), "tests".to_string()];
        let orch = create_orch_run(&conn, &parent, "break up the settings panel", &names).unwrap();

        // Everything starts pending: the request is recorded before the user confirms anything.
        let run = get_orch_run(&conn, &orch).unwrap().unwrap();
        assert_eq!(run.title, "break up the settings panel");
        assert_eq!(run.parent_session_id, parent);
        assert_eq!(run.agents.len(), 3);
        assert!(run.agents.iter().all(|a| a.status == "pending" && a.session_id.is_none()));
        assert_eq!(run.agents[1].name, "migrate");
        // Order follows the request, not insertion luck.
        assert_eq!(run.agents.iter().map(|a| a.idx).collect::<Vec<_>>(), vec![0, 1, 2]);

        // Two get sessions; the user dropped the third in the dialog.
        set_orch_agent_session(&conn, &orch, 0, Some("child-a")).unwrap();
        set_orch_agent_session(&conn, &orch, 1, Some("child-b")).unwrap();
        set_orch_agent_session(&conn, &orch, 2, None).unwrap();

        let run = get_orch_run(&conn, &orch).unwrap().unwrap();
        assert_eq!(run.agents[0].session_id.as_deref(), Some("child-a"));
        assert_eq!(run.agents[0].status, "started");
        // A dropped entry is a real outcome, distinguishable from one still pending.
        assert!(run.agents[2].session_id.is_none());
        assert_eq!(run.agents[2].status, "cancelled");
    }

    #[test]
    fn orch_lookups_handle_missing_and_pick_the_newest() {
        let conn = mem_conn();
        let parent = orch_fixture(&conn);
        assert!(get_orch_run(&conn, "no-such-run").unwrap().is_none());
        assert!(latest_orch_run_for(&conn, &parent).unwrap().is_none());

        let first = create_orch_run(&conn, &parent, "first", &["a".to_string()]).unwrap();
        let second = create_orch_run(&conn, &parent, "second", &["b".to_string()]).unwrap();
        // Both share a timestamp at this resolution, so the newest must still be one of them and the
        // lookup must not fail; asking "how is it going" resolves to a real run.
        let latest = latest_orch_run_for(&conn, &parent).unwrap().unwrap();
        assert!(latest.id == first || latest.id == second);

        // Attaching to an agent that was never requested is an error, not a silent no-op.
        assert!(set_orch_agent_session(&conn, &first, 9, Some("x")).is_err());
    }

    #[test]
    fn deleting_the_parent_session_takes_its_orchestrations() {
        let conn = mem_conn();
        let parent = orch_fixture(&conn);
        let orch = create_orch_run(&conn, &parent, "t", &["a".to_string()]).unwrap();
        delete_node(&conn, NodeKind::Session, &parent).unwrap();
        // Otherwise orphaned runs would accumulate forever, pointing at sessions nobody can open.
        assert!(get_orch_run(&conn, &orch).unwrap().is_none());
    }

    #[test]
    fn resolve_session_ref_prefers_exact_id_then_prefix_then_name() {
        let sessions = vec![
            brief("2feead2c-1111-4444-8888-000000000001", "Refactor session views"),
            brief("2feead2c-2222-4444-8888-000000000002", "Terminal input latency"),
            brief("98384f2e-3333-4444-8888-000000000003", "2feead2c-1111-4444-8888-000000000001"),
        ];

        // An exact id wins even though another session is *named* after that id.
        assert_eq!(
            resolve_from(&sessions, "2feead2c-1111-4444-8888-000000000001"),
            SessionRefMatch::One("2feead2c-1111-4444-8888-000000000001".to_string())
        );
        // A unique id prefix resolves.
        assert_eq!(
            resolve_from(&sessions, "98384f2e"),
            SessionRefMatch::One("98384f2e-3333-4444-8888-000000000003".to_string())
        );
        // An exact name resolves, case-insensitively.
        assert_eq!(
            resolve_from(&sessions, "terminal INPUT latency"),
            SessionRefMatch::One("2feead2c-2222-4444-8888-000000000002".to_string())
        );
        // A unique name substring resolves.
        assert_eq!(
            resolve_from(&sessions, "latency"),
            SessionRefMatch::One("2feead2c-2222-4444-8888-000000000002".to_string())
        );
    }

    #[test]
    fn resolve_session_ref_reports_ambiguity_and_misses() {
        let sessions = vec![
            brief("2feead2c-1111-4444-8888-000000000001", "Output scheduler"),
            brief("2feead2c-2222-4444-8888-000000000002", "Output throttling"),
        ];

        // A prefix shared by two sessions lists both candidates rather than picking one.
        let SessionRefMatch::Ambiguous(candidates) = resolve_from(&sessions, "2feead2c") else {
            panic!("a shared id prefix should be ambiguous");
        };
        assert_eq!(candidates.len(), 2);
        // A name substring shared by two sessions is ambiguous as well.
        assert!(matches!(
            resolve_from(&sessions, "output"),
            SessionRefMatch::Ambiguous(_)
        ));
        // Prefixes shorter than the minimum never match an id.
        assert_eq!(resolve_from(&sessions, "2fe"), SessionRefMatch::None);
        assert_eq!(resolve_from(&sessions, "nothing here"), SessionRefMatch::None);
        assert_eq!(resolve_from(&sessions, ""), SessionRefMatch::None);
    }

    #[test]
    fn list_referable_sessions_orders_live_first_and_marks_archives() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let live = create_session(
            &conn,
            &project.id,
            None,
            "live one",
            SessionKind::Claude,
            None,
            Some("/work/live"),
            None,
            None,
            None,
        )
        .unwrap();
        let archived = create_session(
            &conn,
            &project.id,
            None,
            "archived one",
            SessionKind::Codex,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        set_archived(&conn, &archived.id, true).unwrap();

        let listed = list_referable_sessions(&conn).unwrap();
        assert_eq!(listed.len(), 2);
        assert_eq!(listed[0].session_id, live.id, "live sessions should come first");
        assert!(!listed[0].archived);
        assert_eq!(listed[0].cwd.as_deref(), Some("/work/live"));
        assert_eq!(listed[1].session_id, archived.id);
        assert!(listed[1].archived, "archived sessions should be flagged");

        // Resolution reaches archived sessions too: they are still readable.
        assert_eq!(
            resolve_session_ref(&conn, "archived one").unwrap(),
            SessionRefMatch::One(archived.id.clone())
        );
    }

    /// `session_lineage` returns the session then its ancestors, immediate parent first, and stops even
    /// if the stored parent links form a cycle. A child uses it to find who spawned it.
    #[test]
    fn session_lineage_walks_parent_chain_and_survives_cycles() {
        let conn = mem_conn();
        conn.execute(
            "INSERT INTO projects (id, name, root_path, sort_order, created_at)
             VALUES ('p1', 'p', '/tmp', 0, 0)",
            [],
        )
        .unwrap();
        for (id, parent) in [("a", None), ("b", Some("a")), ("c", Some("b"))] {
            conn.execute(
                "INSERT INTO sessions (id, project_id, name, kind, sort_order, parent_session_id, created_at)
                 VALUES (?1, 'p1', ?1, 'terminal', 0, ?2, 0)",
                params![id, parent],
            )
            .unwrap();
        }

        let chain = session_lineage(&conn, "c").unwrap();
        let ids: Vec<&str> = chain.iter().map(|b| b.session_id.as_str()).collect();
        assert_eq!(ids, ["c", "b", "a"], "self first, then parent up to the root");

        // A top-level session has only itself.
        assert_eq!(session_lineage(&conn, "a").unwrap().len(), 1);
        // An unknown id is an empty chain, not an error.
        assert!(session_lineage(&conn, "missing").unwrap().is_empty());

        // A corrupt self-parent link must terminate rather than loop while holding the mutex.
        conn.execute("UPDATE sessions SET parent_session_id = 'a' WHERE id = 'a'", [])
            .unwrap();
        assert_eq!(session_lineage(&conn, "a").unwrap().len(), 1);
    }

    /// A collection stores an empty root and still lands in the tree beside folder-backed projects.
    /// The empty root is what every reader keys on, so it must survive the round trip untouched.
    #[test]
    fn collections_store_an_empty_root_and_list_normally() {
        let conn = mem_conn();
        let created = create_virtual_project(&conn, "  Research  ").unwrap();
        assert_eq!(created.name, "Research"); // Names are trimmed.
        assert_eq!(created.root_path, "");

        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects.len(), 1);
        assert_eq!(tree.projects[0].root_path, "");

        // Importing a real directory must not collide with the empty root of a collection.
        let dir = std::env::temp_dir();
        let imported = import_project(&conn, dir.to_str().unwrap()).unwrap();
        assert_ne!(imported.id, created.id);
        assert!(!imported.root_path.is_empty());

        // A blank name is rejected rather than creating an unnamed row.
        assert!(create_virtual_project(&conn, "   ").is_err());
    }

    /// Two collections may not share a name, ignoring case and surrounding whitespace. Renaming a collection
    /// to its own name stays allowed, and folder-backed projects are not part of the check.
    #[test]
    fn collection_names_are_unique() {
        let conn = mem_conn();
        let research = create_virtual_project(&conn, "Research").unwrap();
        assert!(create_virtual_project(&conn, " research ").is_err());
        let notes = create_virtual_project(&conn, "Notes").unwrap();

        assert!(rename_node(&conn, NodeKind::Project, &notes.id, "RESEARCH").is_err());
        rename_node(&conn, NodeKind::Project, &research.id, "Research").unwrap();
        rename_node(&conn, NodeKind::Project, &notes.id, "Archive").unwrap();

        let dir = std::env::temp_dir();
        let imported = import_project(&conn, dir.to_str().unwrap()).unwrap();
        rename_node(&conn, NodeKind::Project, &imported.id, "Research").unwrap();
    }

    /// Tombstones retain archived sessions but must not reserve names for creation or rename.
    #[test]
    fn deleted_collection_names_can_be_reused_without_losing_archives() {
        let conn = mem_conn();
        let research = create_virtual_project(&conn, "Research").unwrap();
        let group = create_group(&conn, &research.id, None, "General").unwrap();
        let archived = create_session(
            &conn, &research.id, Some(&group.id), "Saved conversation", SessionKind::Claude,
            None, None, None, None, None,
        ).unwrap();
        set_archived(&conn, &archived.id, true).unwrap();
        delete_node(&conn, NodeKind::Project, &research.id).unwrap();
        assert!(list_tree(&conn).unwrap().projects.is_empty());

        let notes = create_virtual_project(&conn, "Notes").unwrap();
        rename_node(&conn, NodeKind::Project, &notes.id, " RESEARCH ").unwrap();
        assert!(create_virtual_project(&conn, "research").is_err());
        rename_node(&conn, NodeKind::Project, &notes.id, "Notes").unwrap();
        let replacement = create_virtual_project(&conn, " research ").unwrap();
        assert_ne!(replacement.id, research.id);
        assert_eq!(replacement.name, "research");
        assert!(rename_node(&conn, NodeKind::Project, &notes.id, "Research").is_err());

        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects.len(), 2);
        assert!(!tree.projects.iter().any(|p| p.id == research.id));
        let archives = list_archived(&conn).unwrap();
        assert_eq!(archives.len(), 1);
        assert_eq!(archives[0].id, archived.id);
        assert_eq!(archives[0].project_id, research.id);
        let original_name: String = conn.query_row(
            "SELECT name FROM projects WHERE id = ?1 AND deleted_at IS NOT NULL",
            params![research.id], |row| row.get(0),
        ).unwrap();
        assert_eq!(original_name, "Research");
    }

    /// `move_node` must refuse to make a session its own ancestor: `move_node` is reachable over the
    /// WebSocket dispatch, and the recursive descendant queries in this module use `UNION ALL` with no
    /// cycle breaker, so a persisted cycle would spin while holding the connection mutex.
    #[test]
    fn move_node_refuses_session_cycles() {
        let conn = mem_conn();
        conn.execute(
            "INSERT INTO projects (id, name, root_path, sort_order, created_at)
             VALUES ('p1', 'p', '/tmp', 0, 0)",
            [],
        )
        .unwrap();
        for (id, parent) in [("a", None), ("b", Some("a")), ("c", Some("b"))] {
            conn.execute(
                "INSERT INTO sessions (id, project_id, name, kind, sort_order, parent_session_id, created_at)
                 VALUES (?1, 'p1', ?1, 'terminal', 0, ?2, 0)",
                params![id, parent],
            )
            .unwrap();
        }

        // A node cannot become its own parent, nor a descendant's child.
        assert!(move_node(&conn, NodeKind::Session, "a", Some("p1"), None, Some("a"), 0).is_err());
        assert!(move_node(&conn, NodeKind::Session, "a", Some("p1"), None, Some("c"), 0).is_err());
        // Moving down an unrelated branch stays allowed.
        assert!(move_node(&conn, NodeKind::Session, "c", Some("p1"), None, Some("a"), 0).is_ok());
        let parent: Option<String> = conn
            .query_row("SELECT parent_session_id FROM sessions WHERE id = 'c'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(parent.as_deref(), Some("a"));
        // The rejected moves left the tree untouched.
        let root: Option<String> = conn
            .query_row("SELECT parent_session_id FROM sessions WHERE id = 'a'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(root, None);
    }

    /// Groups nest through `parent_group_id` and feed the same style of recursive query.
    #[test]
    fn move_node_refuses_group_cycles() {
        let conn = mem_conn();
        conn.execute(
            "INSERT INTO projects (id, name, root_path, sort_order, created_at)
             VALUES ('p1', 'p', '/tmp', 0, 0)",
            [],
        )
        .unwrap();
        for (id, parent) in [("g1", None), ("g2", Some("g1"))] {
            conn.execute(
                "INSERT INTO groups (id, project_id, name, sort_order, parent_group_id, created_at)
                 VALUES (?1, 'p1', ?1, 0, ?2, 0)",
                params![id, parent],
            )
            .unwrap();
        }
        assert!(move_node(&conn, NodeKind::Group, "g1", Some("p1"), Some("g2"), None, 0).is_err());
        assert!(move_node(&conn, NodeKind::Group, "g1", Some("p1"), Some("g1"), None, 0).is_err());
        assert!(move_node(&conn, NodeKind::Group, "g2", Some("p1"), None, None, 0).is_ok());
    }

    /// Sessions launch in their own project's root, so moving a group out of a collection into a project must
    /// re-home every nested group and session; nodes outside the subtree stay put.
    #[test]
    fn move_node_carries_group_subtree_across_projects() {
        let conn = mem_conn();
        conn.execute_batch(
            "INSERT INTO projects (id, name, root_path, sort_order, created_at) VALUES
               ('c', 'collection', '', 0, 0), ('p', 'project', '/work/p', 0, 0);
             INSERT INTO groups (id, project_id, name, sort_order, parent_group_id, created_at) VALUES
               ('g1', 'c', 'g1', 0, NULL, 0), ('g2', 'c', 'g2', 0, 'g1', 0), ('other', 'c', 'other', 0, NULL, 0);
             INSERT INTO sessions (id, project_id, group_id, name, kind, sort_order, parent_session_id, created_at) VALUES
               ('s1', 'c', 'g1', 's1', 'terminal', 0, NULL, 0),
               ('s1c', 'c', 'g1', 's1c', 'terminal', 0, 's1', 0),
               ('s2', 'c', 'g2', 's2', 'terminal', 0, NULL, 0),
               ('s3', 'c', 'other', 's3', 'terminal', 0, NULL, 0);",
        )
        .unwrap();

        move_node(&conn, NodeKind::Group, "g1", Some("p"), None, None, 5).unwrap();

        let project_of = |table: &str, id: &str| -> String {
            conn.query_row(&format!("SELECT project_id FROM {table} WHERE id = ?1"), params![id], |r| r.get(0))
                .unwrap()
        };
        for g in ["g1", "g2"] {
            assert_eq!(project_of("groups", g), "p", "group {g}");
        }
        for s in ["s1", "s1c", "s2"] {
            assert_eq!(project_of("sessions", s), "p", "session {s}");
        }
        assert_eq!(project_of("groups", "other"), "c");
        assert_eq!(project_of("sessions", "s3"), "c");
        // Nesting inside the moved subtree is preserved.
        let parent: Option<String> = conn
            .query_row("SELECT parent_group_id FROM groups WHERE id = 'g2'", [], |r| r.get(0))
            .unwrap();
        assert_eq!(parent.as_deref(), Some("g1"));
    }

    #[test]
    fn windows_verbatim_paths_are_normalized_for_display_and_launch() {
        assert_eq!(
            normalize_windows_verbatim_path(r"\\?\D:\work\vlx-term".to_string()),
            r"D:\work\vlx-term"
        );
        assert_eq!(
            normalize_windows_verbatim_path(r"\\?\UNC\server\share\repo".to_string()),
            r"\\server\share\repo"
        );
        assert_eq!(
            normalize_windows_verbatim_path(r"D:\work\vlx-term".to_string()),
            r"D:\work\vlx-term"
        );
        assert_eq!(
            normalize_windows_verbatim_path(r"\\?\Volume{abc}\repo".to_string()),
            r"\\?\Volume{abc}\repo",
            "device paths with no ordinary Win32 equivalent must not be mangled"
        );
    }

    #[test]
    fn set_group_worktree_binds_the_group_and_leaves_its_sessions_alone() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let group = create_group(&conn, &project.id, None, "auth").unwrap();
        let session = create_session(
            &conn,
            &project.id,
            Some(&group.id),
            "terminal",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        let wt = std::env::temp_dir().join(".vlx-worktrees/auth-a1b2c3");
        let wt = wt.to_str().unwrap();
        set_group_worktree(&conn, &group.id, Some(wt), Some("refs/heads/dev")).unwrap();

        let tree = list_tree(&conn).unwrap();
        let g = tree.groups.iter().find(|g| g.id == group.id).unwrap();
        assert_eq!(g.worktree_path.as_deref(), Some(wt));
        assert_eq!(g.worktree_base_ref.as_deref(), Some("refs/heads/dev"));
        // The session created before the binding keeps its own directory: only later ones inherit it.
        let s = tree.sessions.iter().find(|s| s.id == session.id).unwrap();
        assert_eq!(s.cwd, None);
        assert_eq!(s.worktree_path, None);

        // Re-pointing overwrites both columns rather than accumulating.
        set_group_worktree(&conn, &group.id, Some("/tmp/other"), None).unwrap();
        let tree = list_tree(&conn).unwrap();
        let g = tree.groups.iter().find(|g| g.id == group.id).unwrap();
        assert_eq!(g.worktree_path.as_deref(), Some("/tmp/other"));
        assert_eq!(g.worktree_base_ref, None);
    }

    /// A directory project in a fresh temporary folder, so several can coexist in one test database.
    fn dir_project(conn: &Connection) -> Project {
        let dir = std::env::temp_dir().join(format!("vlx-bound-{}", new_id()));
        std::fs::create_dir_all(&dir).unwrap();
        import_project(conn, dir.to_str().unwrap()).unwrap()
    }

    fn plain_session(conn: &Connection, project_id: &str, group_id: &str) -> Session {
        create_session(conn, project_id, Some(group_id), "t", SessionKind::Terminal, None, None, None, None, None)
            .unwrap()
    }

    fn group_of<'a>(tree: &'a Tree, id: &str) -> &'a Group {
        tree.groups.iter().find(|g| g.id == id).unwrap()
    }

    fn session_of<'a>(tree: &'a Tree, id: &str) -> &'a Session {
        tree.sessions.iter().find(|s| s.id == id).unwrap()
    }

    #[test]
    fn set_group_project_accepts_only_live_directory_projects() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let group = create_group(&conn, &collection.id, None, "posts").unwrap();

        assert!(set_group_project(&conn, &group.id, Some(&collection.id)).is_err());
        assert!(set_group_project(&conn, &group.id, Some("missing")).is_err());
        assert!(set_group_project(&conn, "missing", Some(&project.id)).is_err());
        // A group inside a directory project already works in that project.
        let located = create_group(&conn, &project.id, None, "site").unwrap();
        assert!(set_group_project(&conn, &located.id, Some(&project.id)).is_err());

        set_group_project(&conn, &group.id, Some(&project.id)).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(group_of(&tree, &group.id).bound_project_id.as_deref(), Some(project.id.as_str()));
        assert_eq!(tree.bound_project(Some(&group.id)).map(|p| p.id.as_str()), Some(project.id.as_str()));

        set_group_project(&conn, &group.id, None).unwrap();
        assert_eq!(group_of(&list_tree(&conn).unwrap(), &group.id).bound_project_id, None);
    }

    #[test]
    fn binding_a_collection_group_gives_its_directoryless_sessions_the_project_root() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let other = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let group = create_group(&conn, &collection.id, None, "posts").unwrap();
        let nested = create_group(&conn, &collection.id, Some(&group.id), "drafts").unwrap();
        let rebound = create_group(&conn, &collection.id, Some(&group.id), "app").unwrap();
        set_group_project(&conn, &rebound.id, Some(&other.id)).unwrap();
        let bare = plain_session(&conn, &collection.id, &nested.id);
        let elsewhere = plain_session(&conn, &collection.id, &rebound.id);
        let own = create_session(&conn, &collection.id, Some(&group.id), "o", SessionKind::Terminal, None,
            Some("/somewhere"), None, None, None).unwrap();
        let archived = plain_session(&conn, &collection.id, &group.id);
        set_archived(&conn, &archived.id, true).unwrap();

        set_group_project(&conn, &group.id, Some(&project.id)).unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(session_of(&tree, &bare.id).cwd.as_deref(), Some(project.root_path.as_str()));
        // An archived session gets it too, so restoring it starts it in the project.
        let restored = get_session(&conn, &archived.id).unwrap().unwrap();
        assert_eq!(restored.cwd.as_deref(), Some(project.root_path.as_str()));
        // A nested group with a binding of its own gives its sessions that project instead.
        assert_eq!(session_of(&tree, &elsewhere.id).cwd.as_deref(), Some(other.root_path.as_str()));
        assert_eq!(session_of(&tree, &own.id).cwd.as_deref(), Some("/somewhere"));
    }

    #[test]
    fn a_group_binding_takes_precedence_over_the_collection_working_dir() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let shared = std::env::temp_dir().join(format!("vlx-shared-{}", new_id()));
        std::fs::create_dir_all(&shared).unwrap();
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let shared = set_collection_working_dir(&conn, &collection.id, Some(shared.to_str().unwrap())).unwrap().unwrap();
        let bound = create_group(&conn, &collection.id, None, "posts").unwrap();
        let loose = create_group(&conn, &collection.id, None, "notes").unwrap();
        set_group_project(&conn, &bound.id, Some(&project.id)).unwrap();

        let in_bound = plain_session(&conn, &collection.id, &bound.id);
        let in_loose = plain_session(&conn, &collection.id, &loose.id);
        assert_eq!(in_bound.cwd.as_deref(), Some(project.root_path.as_str()));
        assert_eq!(in_loose.cwd.as_deref(), Some(shared.as_str()));

        assert_eq!(collection_session_dir(&conn, &collection.id, Some(&loose.id)).unwrap().as_deref(), Some(shared.as_str()));
        assert_eq!(
            collection_session_dir(&conn, &collection.id, Some(&bound.id)).unwrap().as_deref(),
            Some(project.root_path.as_str())
        );
    }

    #[test]
    fn a_bound_collection_session_resolves_to_its_groups_project() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let group = create_group(&conn, &collection.id, None, "posts").unwrap();
        let nested = create_group(&conn, &collection.id, Some(&group.id), "drafts").unwrap();
        let other_group = create_group(&conn, &collection.id, None, "misc").unwrap();
        let loose = create_session(&conn, &collection.id, Some(&other_group.id), "l", SessionKind::Terminal, None, None, None, None, None)
            .unwrap();
        let session = plain_session(&conn, &collection.id, &nested.id);

        assert_eq!(collection_session_dir(&conn, &collection.id, Some(&nested.id)).unwrap(), None);
        assert_eq!(
            session_workspace_project(&conn, &session.id).unwrap(),
            Some((collection.id.clone(), "Marketing".to_string()))
        );

        set_group_project(&conn, &group.id, Some(&project.id)).unwrap();
        assert_eq!(
            collection_session_dir(&conn, &collection.id, Some(&nested.id)).unwrap().as_deref(),
            Some(project.root_path.as_str())
        );
        assert_eq!(
            session_workspace_project(&conn, &session.id).unwrap(),
            Some((project.id.clone(), project.name.clone()))
        );
        assert_eq!(collection_session_dir(&conn, &loose.project_id, loose.group_id.as_deref()).unwrap(), None);
        assert_eq!(session_workspace_project(&conn, "missing").unwrap(), None);

        // A folder project's sessions fall back to its root_path, not to a collection default.
        let in_project = create_group(&conn, &project.id, None, "site").unwrap();
        assert_eq!(collection_session_dir(&conn, &project.id, Some(&in_project.id)).unwrap(), None);
    }

    #[test]
    fn moving_a_bound_group_into_a_directory_project_clears_the_subtree_bindings() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let target = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let group = create_group(&conn, &collection.id, None, "posts").unwrap();
        let nested = create_group(&conn, &collection.id, Some(&group.id), "drafts").unwrap();
        set_group_project(&conn, &group.id, Some(&project.id)).unwrap();
        set_group_project(&conn, &nested.id, Some(&target.id)).unwrap();

        move_node(&conn, NodeKind::Group, &group.id, Some(&target.id), None, None, 1).unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(group_of(&tree, &group.id).bound_project_id, None);
        assert_eq!(group_of(&tree, &nested.id).bound_project_id, None);
    }

    #[test]
    fn bound_project_is_inherited_and_skips_removed_projects() {
        let conn = mem_conn();
        let outer_project = dir_project(&conn);
        let inner_project = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let outer = create_group(&conn, &collection.id, None, "outer").unwrap();
        let inner = create_group(&conn, &collection.id, Some(&outer.id), "inner").unwrap();
        set_group_project(&conn, &outer.id, Some(&outer_project.id)).unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.bound_project(Some(&inner.id)).map(|p| p.id.as_str()), Some(outer_project.id.as_str()));

        set_group_project(&conn, &inner.id, Some(&inner_project.id)).unwrap();
        conn.execute("UPDATE projects SET deleted_at = 1 WHERE id = ?1", params![inner_project.id]).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.bound_project(Some(&inner.id)).map(|p| p.id.as_str()), Some(outer_project.id.as_str()));
    }

    #[test]
    fn moving_a_group_under_a_collection_keeps_it_in_its_project() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let group = create_group(&conn, &project.id, None, "posts").unwrap();
        let nested = create_group(&conn, &project.id, Some(&group.id), "drafts").unwrap();
        let session = plain_session(&conn, &project.id, &group.id);
        let nested_session = plain_session(&conn, &project.id, &nested.id);
        let elsewhere = std::env::temp_dir().join("own-dir");
        let elsewhere = elsewhere.to_str().unwrap();
        let own_dir = create_session(&conn, &project.id, Some(&group.id), "o", SessionKind::Terminal, None,
            Some(elsewhere), None, None, None).unwrap();

        move_node(&conn, NodeKind::Group, &group.id, Some(&collection.id), None, None, 1).unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(group_of(&tree, &group.id).bound_project_id.as_deref(), Some(project.id.as_str()));
        // Only the moved group records the binding; the nested one inherits it.
        assert_eq!(group_of(&tree, &nested.id).bound_project_id, None);
        assert_eq!(tree.bound_project(Some(&nested.id)).map(|p| p.id.as_str()), Some(project.id.as_str()));
        for id in [&session.id, &nested_session.id] {
            let s = session_of(&tree, id);
            assert_eq!(s.project_id, collection.id);
            assert_eq!(s.cwd.as_deref(), Some(project.root_path.as_str()));
        }
        assert_eq!(session_of(&tree, &own_dir.id).cwd.as_deref(), Some(elsewhere));

        // Coming home makes the binding redundant, so it is dropped.
        move_node(&conn, NodeKind::Group, &group.id, Some(&project.id), None, None, 2).unwrap();
        assert_eq!(group_of(&list_tree(&conn).unwrap(), &group.id).bound_project_id, None);
    }

    #[test]
    fn moving_a_group_under_another_binding_keeps_existing_sessions_in_their_directory() {
        let conn = mem_conn();
        let source = dir_project(&conn);
        let bound = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let parent = create_group(&conn, &collection.id, None, "parent").unwrap();
        set_group_project(&conn, &parent.id, Some(&bound.id)).unwrap();
        let group = create_group(&conn, &source.id, None, "posts").unwrap();
        let live = plain_session(&conn, &source.id, &group.id);
        let archived = plain_session(&conn, &source.id, &group.id);
        conn.execute("UPDATE sessions SET archived_at = 1 WHERE id = ?1", params![archived.id]).unwrap();

        move_node(&conn, NodeKind::Group, &group.id, Some(&collection.id), Some(&parent.id), None, 1).unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(group_of(&tree, &group.id).bound_project_id, None);
        assert_eq!(tree.bound_project(Some(&group.id)).map(|p| p.id.as_str()), Some(bound.id.as_str()));
        assert_eq!(session_of(&tree, &live.id).cwd.as_deref(), Some(source.root_path.as_str()));
        let archived_cwd: Option<String> =
            conn.query_row("SELECT cwd FROM sessions WHERE id = ?1", params![archived.id], |r| r.get(0)).unwrap();
        assert_eq!(archived_cwd.as_deref(), Some(source.root_path.as_str()));
    }

    #[test]
    fn moving_a_group_keeps_the_directory_of_sessions_in_an_archived_subgroup() {
        let conn = mem_conn();
        let first = dir_project(&conn);
        let second = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let top = create_group(&conn, &collection.id, None, "top").unwrap();
        set_group_project(&conn, &top.id, Some(&first.id)).unwrap();
        let other = create_group(&conn, &collection.id, None, "other").unwrap();
        set_group_project(&conn, &other.id, Some(&second.id)).unwrap();
        let outer = create_group(&conn, &collection.id, Some(&top.id), "outer").unwrap();
        let inner = create_group(&conn, &collection.id, Some(&outer.id), "inner").unwrap();
        let session = plain_session(&conn, &collection.id, &inner.id);
        conn.execute("UPDATE sessions SET cwd = NULL WHERE id = ?1", params![session.id]).unwrap();
        archive_group(&conn, &inner.id).unwrap();

        move_node(&conn, NodeKind::Group, &outer.id, Some(&collection.id), Some(&other.id), None, 1).unwrap();
        set_archived(&conn, &session.id, false).unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.bound_project(Some(&inner.id)).map(|p| p.id.as_str()), Some(second.id.as_str()));
        assert_eq!(session_of(&tree, &session.id).cwd.as_deref(), Some(first.root_path.as_str()));
    }

    #[test]
    fn moving_a_group_between_directory_projects_rehomes_it() {
        let conn = mem_conn();
        let source = dir_project(&conn);
        let target = dir_project(&conn);
        let group = create_group(&conn, &source.id, None, "posts").unwrap();
        let session = plain_session(&conn, &source.id, &group.id);

        move_node(&conn, NodeKind::Group, &group.id, Some(&target.id), None, None, 1).unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(group_of(&tree, &group.id).bound_project_id, None);
        let s = session_of(&tree, &session.id);
        assert_eq!(s.project_id, target.id);
        assert_eq!(s.cwd, None);
    }

    #[test]
    fn moving_a_group_out_of_a_bound_parent_keeps_the_inherited_project() {
        let conn = mem_conn();
        let project = dir_project(&conn);
        let collection = create_virtual_project(&conn, "Marketing").unwrap();
        let other = create_virtual_project(&conn, "Sales").unwrap();
        let parent = create_group(&conn, &collection.id, None, "parent").unwrap();
        let child = create_group(&conn, &collection.id, Some(&parent.id), "child").unwrap();
        set_group_project(&conn, &parent.id, Some(&project.id)).unwrap();

        move_node(&conn, NodeKind::Group, &child.id, Some(&collection.id), None, None, 1).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(group_of(&tree, &child.id).bound_project_id.as_deref(), Some(project.id.as_str()));

        // An explicit binding travels with the group to another collection.
        move_node(&conn, NodeKind::Group, &parent.id, Some(&other.id), None, None, 2).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(group_of(&tree, &parent.id).bound_project_id.as_deref(), Some(project.id.as_str()));
    }

    #[test]
    fn moving_a_parent_session_carries_its_descendants() {
        let conn = mem_conn();
        let project = |name: &str| {
            let dir = std::env::temp_dir().join(format!("vlx-move-{name}-{}", new_id()));
            std::fs::create_dir_all(&dir).unwrap();
            import_project(&conn, dir.to_str().unwrap()).unwrap()
        };
        let source = project("source");
        let target = project("target");
        let from = create_group(&conn, &source.id, None, "from").unwrap();
        let to = create_group(&conn, &target.id, None, "to").unwrap();
        let parent = create_session(&conn, &source.id, Some(&from.id), "p", SessionKind::Terminal, None, None,
            None, None, None).unwrap();
        let child = create_session(&conn, &source.id, Some(&from.id), "c", SessionKind::Terminal, None, None,
            None, Some(&parent.id), None).unwrap();
        let grandchild = create_session(&conn, &source.id, Some(&from.id), "g", SessionKind::Terminal, None,
            Some("/own"), None, Some(&child.id), None).unwrap();

        move_node(&conn, NodeKind::Session, &parent.id, Some(&target.id), Some(&to.id), None, 1).unwrap();

        let tree = list_tree(&conn).unwrap();
        for (id, parent_id, cwd) in [
            (&child.id, Some(parent.id.as_str()), None),
            (&grandchild.id, Some(child.id.as_str()), Some("/own")),
        ] {
            let s = tree.sessions.iter().find(|s| &s.id == id).unwrap();
            assert_eq!(s.project_id, target.id);
            assert_eq!(s.group_id.as_deref(), Some(to.id.as_str()));
            assert_eq!(s.parent_session_id.as_deref(), parent_id);
            assert_eq!(s.cwd.as_deref(), cwd);
        }
    }

    #[test]
    fn list_tree_normalizes_legacy_windows_paths_from_the_database() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let group = create_group(&conn, &project.id, None, "legacy").unwrap();
        let session = create_session(
            &conn,
            &project.id,
            Some(&group.id),
            "terminal",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        conn.execute(
            "UPDATE projects SET root_path = ?1 WHERE id = ?2",
            params![r"\\?\D:\work\vlx-term", project.id],
        )
        .unwrap();
        conn.execute(
            "UPDATE groups SET worktree_path = ?1 WHERE id = ?2",
            params![r"\\?\D:\work\vlx-term\.vlx-worktrees\feature", group.id],
        )
        .unwrap();
        conn.execute(
            "UPDATE sessions SET cwd = ?1, worktree_path = ?2 WHERE id = ?3",
            params![
                r"\\?\D:\work\vlx-term",
                r"\\?\UNC\server\share\worktree",
                session.id
            ],
        )
        .unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects[0].root_path, r"D:\work\vlx-term");
        assert_eq!(
            tree.groups[0].worktree_path.as_deref(),
            Some(r"D:\work\vlx-term\.vlx-worktrees\feature")
        );
        assert_eq!(tree.sessions[0].cwd.as_deref(), Some(r"D:\work\vlx-term"));
        assert_eq!(
            tree.sessions[0].worktree_path.as_deref(),
            Some(r"\\server\share\worktree")
        );
    }

    #[test]
    fn import_project_reuses_the_same_canonical_directory() {
        let conn = mem_conn();
        let root = std::env::temp_dir().join(format!("vela-project-dedupe-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        let first = import_project(&conn, root.to_str().unwrap()).unwrap();
        let second = import_project(&conn, root.to_str().unwrap()).unwrap();
        assert_eq!(first.id, second.id, "the same path should return the existing project rather than import it twice");
        assert_eq!(list_tree(&conn).unwrap().projects.len(), 1);

        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            let alias = root.with_extension("alias");
            let _ = std::fs::remove_file(&alias);
            symlink(&root, &alias).unwrap();
            let through_alias = import_project(&conn, alias.to_str().unwrap()).unwrap();
            assert_eq!(first.id, through_alias.id, "a symlink should resolve to the same project");
            let _ = std::fs::remove_file(alias);
        }
        let _ = std::fs::remove_dir_all(root);
    }

    /// The activity timestamp starts empty, is written at most once per second per session, never moves
    /// backwards, ignores unknown ids, and comes back with the tree snapshot so the sidebar can order by it
    /// right after startup. Archiving hides the row from the tree but keeps its stamp.
    #[test]
    fn touch_session_activity_coalesces_and_roundtrips() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let session = create_session(
            &conn,
            &project.id,
            None,
            "api",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        assert_eq!(list_tree(&conn).unwrap().sessions[0].last_active_at, None);

        // First stamp is written and visible in the snapshot.
        assert!(touch_session_activity(&conn, &session.id, 1_000).unwrap());
        assert_eq!(list_tree(&conn).unwrap().sessions[0].last_active_at, Some(1_000));
        // Within one second the burst is coalesced: nothing written, value unchanged.
        assert!(!touch_session_activity(&conn, &session.id, 1_500).unwrap());
        assert_eq!(list_tree(&conn).unwrap().sessions[0].last_active_at, Some(1_000));
        // Exactly one second later the next write goes through.
        assert!(touch_session_activity(&conn, &session.id, 2_000).unwrap());
        assert_eq!(list_tree(&conn).unwrap().sessions[0].last_active_at, Some(2_000));
        // An older stamp never rewinds the row.
        assert!(!touch_session_activity(&conn, &session.id, 1_200).unwrap());
        assert_eq!(list_tree(&conn).unwrap().sessions[0].last_active_at, Some(2_000));
        // Unknown ids are not an error, just nothing to write.
        assert!(!touch_session_activity(&conn, "missing", 9_000).unwrap());

        // Archived sessions leave the tree but keep their stamp for a later restore.
        set_archived(&conn, &session.id, true).unwrap();
        assert!(list_tree(&conn).unwrap().sessions.is_empty());
        assert_eq!(
            get_session(&conn, &session.id).unwrap().unwrap().last_active_at,
            Some(2_000)
        );
    }

    /// Markers round-trip through list_tree for all three node kinds, and an empty marker clears an existing one.
    #[test]
    fn node_marks_roundtrip_and_clear() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let group = create_group(&conn, &project.id, None, "group").unwrap();
        let session = create_session(
            &conn,
            &project.id,
            Some(&group.id),
            "api",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        // Everything starts unmarked.
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects[0].mark, None);
        assert_eq!(tree.groups[0].mark, None);
        assert_eq!(tree.sessions[0].mark, None);

        set_node_mark(&conn, NodeKind::Project, &project.id, Some("🔥")).unwrap();
        set_node_mark(&conn, NodeKind::Group, &group.id, Some("⭐")).unwrap();
        set_node_mark(&conn, NodeKind::Session, &session.id, Some("🐛")).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects[0].mark.as_deref(), Some("🔥"));
        assert_eq!(tree.groups[0].mark.as_deref(), Some("⭐"));
        assert_eq!(tree.sessions[0].mark.as_deref(), Some("🐛"));

        // Both an empty string and None mean "clear", so the menu's No Mark entry needs no separate command.
        set_node_mark(&conn, NodeKind::Session, &session.id, Some("  ")).unwrap();
        set_node_mark(&conn, NodeKind::Group, &group.id, None).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.sessions[0].mark, None);
        assert_eq!(tree.groups[0].mark, None);
        assert_eq!(tree.projects[0].mark.as_deref(), Some("🔥"));
    }

    /// Verify hierarchy creation, list_tree, and cascade deletion.
    #[test]
    fn tree_crud_and_cascade_delete() {
        let conn = mem_conn();
        let root = std::env::temp_dir();
        let root_str = root.to_str().unwrap();

        let project = import_project(&conn, root_str).expect("import failed");
        let g1 = create_group(&conn, &project.id, None, "backend services").unwrap();
        let g2 = create_group(&conn, &project.id, Some(&g1.id), "debug").unwrap();
        let s_in_g2 = create_session(
            &conn,
            &project.id,
            Some(&g2.id),
            "api",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let _s_root = create_session(
            &conn,
            &project.id,
            None,
            "shell",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects.len(), 1);
        assert_eq!(tree.groups.len(), 2);
        assert_eq!(tree.sessions.len(), 2);
        // Session kinds round-trip unchanged.
        let root_session = tree.sessions.iter().find(|s| s.name == "shell").unwrap();
        assert_eq!(root_session.kind, SessionKind::Claude);
        let api_session = tree.sessions.iter().find(|s| s.name == "api").unwrap();
        assert_eq!(api_session.kind, SessionKind::Terminal);

        // Deleting g1 cascades through g2 and its session while preserving project-root sessions.
        delete_node(&conn, NodeKind::Group, &g1.id).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.groups.len(), 0, "child groups should be deleted in cascade");
        assert_eq!(tree.sessions.len(), 1, "only the session at the project root remains");
        assert!(tree.sessions.iter().all(|s| s.id != s_in_g2.id));

        // Deleting the project clears everything.
        delete_node(&conn, NodeKind::Project, &project.id).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects.len(), 0);
        assert_eq!(tree.sessions.len(), 0);
    }

    /// Fork creates a sibling anchored to the source ID and clears fork_pending after new-ID capture.
    #[test]
    fn fork_session_creates_sibling_with_pending_flag() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let group = create_group(&conn, &project.id, None, "group").unwrap();
        let source = create_session(
            &conn,
            &project.id,
            Some(&group.id),
            "conversation A",
            SessionKind::Claude,
            Some("/bin/zsh"),
            Some("/tmp/proj"),
            None,
            None,
            None,
        )
        .unwrap();

        // A source without a conversation ID cannot be forked.
        assert!(
            fork_session(&conn, &source.id).is_err(),
            "a fork should be refused when there is no agent_session_id"
        );

        set_agent_session_id(&conn, &source.id, "src-conv-id", SessionKind::Claude).unwrap();
        let fork = fork_session(&conn, &source.id).unwrap();

        // The sibling shares project/group/kind and shell/cwd, anchored to the source ID.
        assert_eq!(fork.project_id, project.id);
        assert_eq!(fork.group_id, Some(group.id.clone()));
        assert_eq!(fork.kind, SessionKind::Claude);
        assert_eq!(fork.shell.as_deref(), Some("/bin/zsh"));
        assert_eq!(fork.cwd.as_deref(), Some("/tmp/proj"));
        assert_eq!(fork.agent_session_id.as_deref(), Some("src-conv-id"));
        assert_eq!(fork.name, "conversation A (fork)");
        assert!(
            get_fork_pending(&conn, &fork.id).unwrap(),
            "the new node should carry the fork marker"
        );
        assert!(
            !get_fork_pending(&conn, &source.id).unwrap(),
            "the source session should not carry the marker"
        );

        // Capturing the new conversation ID clears the flag for normal exact resume.
        set_agent_session_id(&conn, &fork.id, "new-conv-id", SessionKind::Claude).unwrap();
        assert!(
            !get_fork_pending(&conn, &fork.id).unwrap(),
            "the marker should be cleared once the new id is captured"
        );
        assert_eq!(
            get_agent_session_id(&conn, &fork.id).unwrap().as_deref(),
            Some("new-conv-id")
        );
        // The source anchor remains unchanged.
        assert_eq!(
            get_agent_session_id(&conn, &source.id).unwrap().as_deref(),
            Some("src-conv-id")
        );
    }

    /// Fork guards reject terminal sessions and missing sources.
    #[test]
    fn fork_session_accepts_zcode() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let source = create_session(&conn, &project.id, None, "z", SessionKind::Zcode, None, Some("/tmp/proj"), None, None, None).unwrap();
        set_agent_session_id(&conn, &source.id, "sess_1", SessionKind::Zcode).unwrap();
        let fork = fork_session(&conn, &source.id).unwrap();
        assert_eq!(fork.kind, SessionKind::Zcode);
        assert!(get_fork_pending(&conn, &fork.id).unwrap());
    }

    #[test]
    fn fork_session_accepts_droid_terminal_and_rejects_droid_chat() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let tui = create_session(&conn, &project.id, None, "d", SessionKind::Droid, None, Some("/tmp/proj"), None, None, None).unwrap();
        set_agent_session_id(&conn, &tui.id, "droid-sess-1", SessionKind::Droid).unwrap();
        let fork = fork_session(&conn, &tui.id).unwrap();
        assert_eq!(fork.kind, SessionKind::Droid);
        assert_eq!(fork.engine, "tui");
        assert!(get_fork_pending(&conn, &fork.id).unwrap());

        set_session_engine(&conn, &tui.id, "chat").unwrap();
        let err = fork_session(&conn, &tui.id).unwrap_err();
        assert!(err.contains("terminal view"), "unexpected error: {err}");
    }

    #[test]
    fn fork_session_rejects_non_agent_kinds() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let term = create_session(
            &conn,
            &project.id,
            None,
            "t",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        assert!(
            fork_session(&conn, &term.id).is_err(),
            "a terminal session should refuse to fork"
        );
        assert!(fork_session(&conn, "no-such-id").is_err(), "a missing source should be an error");
    }

    /// agent_session_id round-trips and kind guards prevent cross-agent writes.
    #[test]
    fn agent_session_id_roundtrip_with_kind_guard() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let claude = create_session(
            &conn,
            &project.id,
            None,
            "c",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        // Initially absent.
        assert_eq!(get_agent_session_id(&conn, &claude.id).unwrap(), None);

        // First matching-kind write round-trips and reports a change.
        assert!(set_agent_session_id(&conn, &claude.id, "sess-abc", SessionKind::Claude).unwrap());
        assert_eq!(
            get_agent_session_id(&conn, &claude.id).unwrap().as_deref(),
            Some("sess-abc")
        );
        // Rewriting the same hook-returned value reports no change and triggers no broadcast.
        assert!(!set_agent_session_id(&conn, &claude.id, "sess-abc", SessionKind::Claude).unwrap());
        // A new value reports a change.
        assert!(set_agent_session_id(&conn, &claude.id, "sess-def", SessionKind::Claude).unwrap());
        assert!(set_agent_session_id(&conn, &claude.id, "sess-abc", SessionKind::Claude).unwrap());
        // list_tree includes the field.
        let tree = list_tree(&conn).unwrap();
        let got = tree.sessions.iter().find(|s| s.id == claude.id).unwrap();
        assert_eq!(got.agent_session_id.as_deref(), Some("sess-abc"));

        // A mismatched kind does not update the row.
        set_agent_session_id(&conn, &claude.id, "wrong", SessionKind::Codex).unwrap();
        assert_eq!(
            get_agent_session_id(&conn, &claude.id).unwrap().as_deref(),
            Some("sess-abc")
        );

        // A missing session returns None without error.
        assert_eq!(get_agent_session_id(&conn, "nope").unwrap(), None);
    }

    /// A retired DeepSeek Harness id moves aside instead of being overwritten by OpenCode.
    #[test]
    fn parking_a_legacy_deepseek_id_keeps_the_recording_readable() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let deepseek = create_session(
            &conn,
            &project.id,
            None,
            "d",
            SessionKind::Deepseek,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        set_agent_session_id(&conn, &deepseek.id, "dsh-1", SessionKind::Deepseek).unwrap();
        assert!(park_legacy_agent_session_id(&conn, &deepseek.id, "dsh-1", SessionKind::Deepseek).unwrap());
        let stored = get_session(&conn, &deepseek.id).unwrap().unwrap();
        assert_eq!(stored.agent_session_id, None);
        assert_eq!(stored.legacy_agent_session_id.as_deref(), Some("dsh-1"));
        assert!(set_agent_session_id(&conn, &deepseek.id, "ses_new", SessionKind::Deepseek).unwrap());
        let stored = get_session(&conn, &deepseek.id).unwrap().unwrap();
        assert_eq!(stored.agent_session_id.as_deref(), Some("ses_new"));
        assert_eq!(stored.legacy_agent_session_id.as_deref(), Some("dsh-1"));
        // Another client that already parked the id reports no change instead of clearing the new one.
        assert!(!park_legacy_agent_session_id(&conn, &deepseek.id, "dsh-1", SessionKind::Deepseek).unwrap());
    }

    /// A terminal `/clear` unbinds only the conversation it cleared, and always releases a pending fork.
    #[test]
    fn forget_agent_session_id_unbinds_only_the_cleared_conversation() {        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let claude = create_session(
            &conn,
            &project.id,
            None,
            "c",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        set_agent_session_id(&conn, &claude.id, "before-clear", SessionKind::Claude).unwrap();

        // A late callback for an older conversation, or one from another agent kind, changes nothing.
        assert!(!forget_agent_session_id(&conn, &claude.id, "older", SessionKind::Claude).unwrap());
        assert!(!forget_agent_session_id(&conn, &claude.id, "before-clear", SessionKind::Codex).unwrap());
        assert_eq!(
            get_agent_session_id(&conn, &claude.id).unwrap().as_deref(),
            Some("before-clear")
        );

        assert!(forget_agent_session_id(&conn, &claude.id, "before-clear", SessionKind::Claude).unwrap());
        assert_eq!(get_agent_session_id(&conn, &claude.id).unwrap(), None);
        // Repeating the clear reports no change and triggers no broadcast.
        assert!(!forget_agent_session_id(&conn, &claude.id, "before-clear", SessionKind::Claude).unwrap());

        // A fork still anchored to its source releases it even though the cleared ID is the fork's own.
        set_agent_session_id(&conn, &claude.id, "source", SessionKind::Claude).unwrap();
        let fork = fork_session(&conn, &claude.id).unwrap();
        assert!(forget_agent_session_id(&conn, &fork.id, "fork-own", SessionKind::Claude).unwrap());
        assert_eq!(get_agent_session_id(&conn, &fork.id).unwrap(), None);
        assert!(!get_fork_pending(&conn, &fork.id).unwrap());
        assert_eq!(
            get_agent_session_id(&conn, &claude.id).unwrap().as_deref(),
            Some("source")
        );
    }

    #[test]
    fn codex_rollout_claim_is_exclusive_and_does_not_overwrite_resume_anchor() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let first = create_session(
            &conn,
            &project.id,
            None,
            "codex-a",
            SessionKind::Codex,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let second = create_session(
            &conn,
            &project.id,
            None,
            "codex-b",
            SessionKind::Codex,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        assert!(claim_codex_session_id(&conn, &first.id, "thread-a").unwrap());
        assert!(!claim_codex_session_id(&conn, &second.id, "thread-a").unwrap());
        assert_eq!(get_agent_session_id(&conn, &second.id).unwrap(), None);

        assert!(claim_codex_session_id(&conn, &second.id, "thread-b").unwrap());
        assert!(!claim_codex_session_id(&conn, &second.id, "thread-c").unwrap());
        assert_eq!(
            get_agent_session_id(&conn, &second.id).unwrap().as_deref(),
            Some("thread-b")
        );
    }

    #[test]
    fn generic_agent_session_claim_supports_pi_exclusivity() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let first = create_session(
            &conn,
            &project.id,
            None,
            "pi-a",
            SessionKind::Pi,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let second = create_session(
            &conn,
            &project.id,
            None,
            "pi-b",
            SessionKind::Pi,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        assert!(claim_agent_session_id(&conn, &first.id, "pi-thread-a", SessionKind::Pi).unwrap());
        assert!(
            !claim_agent_session_id(&conn, &second.id, "pi-thread-a", SessionKind::Pi).unwrap()
        );
        assert_eq!(get_agent_session_id(&conn, &second.id).unwrap(), None);

        assert!(claim_agent_session_id(&conn, &second.id, "pi-thread-b", SessionKind::Pi).unwrap());
        assert!(
            !claim_agent_session_id(&conn, &second.id, "pi-thread-c", SessionKind::Pi).unwrap()
        );
        assert_eq!(
            get_agent_session_id(&conn, &second.id).unwrap().as_deref(),
            Some("pi-thread-b")
        );
    }

    #[test]
    fn rename_persists() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        rename_node(&conn, NodeKind::Project, &project.id, "new name").unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects[0].name, "new name");
    }

    /// Hierarchical parent/child/grandchild deletion recurses through the chain while hierarchy fields,
    /// worktree collection, and collapse state round-trip correctly.
    #[test]
    fn session_nesting_and_cascade_delete() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();

        // Top-level parent session.
        let parent = create_session(
            &conn,
            &project.id,
            None,
            "parent",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        // Child session with a worktree.
        let child = create_session(
            &conn,
            &project.id,
            None,
            "child",
            SessionKind::Claude,
            None,
            None,
            None,
            Some(&parent.id),
            Some("/tmp/wt-child"),
        )
        .unwrap();
        // Grandchild under the child.
        let grand = create_session(
            &conn,
            &project.id,
            None,
            "grandchild",
            SessionKind::Terminal,
            None,
            None,
            None,
            Some(&child.id),
            None,
        )
        .unwrap();

        // list_tree returns hierarchy and worktree fields.
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.sessions.len(), 3);
        let got_child = tree.sessions.iter().find(|s| s.id == child.id).unwrap();
        assert_eq!(
            got_child.parent_session_id.as_deref(),
            Some(parent.id.as_str())
        );
        assert_eq!(got_child.worktree_path.as_deref(), Some("/tmp/wt-child"));

        // Parent-subtree collection finds only the child's worktree.
        let wts = worktree_paths_in_subtree(&conn, &parent.id).unwrap();
        assert_eq!(wts, vec!["/tmp/wt-child".to_string()]);

        // Session collapse state is writable.
        set_collapsed(&conn, NodeKind::Session, &parent.id, true).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert!(
            tree.sessions
                .iter()
                .find(|s| s.id == parent.id)
                .unwrap()
                .collapsed
        );

        // Deleting the parent recursively removes child and grandchild.
        delete_node(&conn, NodeKind::Session, &parent.id).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.sessions.len(), 0, "deleting a parent session should recursively delete all of its descendants");
        let _ = grand; // Used only to construct the chain; deleted with the parent.
    }

    /// Archived sessions leave list_tree for list_archived and return after restoration.
    #[test]
    fn archive_hides_from_tree_and_lists_in_archived() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let s = create_session(
            &conn,
            &project.id,
            None,
            "archive me",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        // Attach a child so archive/restore operates on the whole subtree.
        let child = create_session(
            &conn,
            &project.id,
            None,
            "child",
            SessionKind::Terminal,
            None,
            None,
            None,
            Some(&s.id),
            None,
        )
        .unwrap();

        // Initially both are in the normal tree; subtree IDs include root and descendants.
        assert_eq!(list_tree(&conn).unwrap().sessions.len(), 2);
        assert!(list_archived(&conn).unwrap().is_empty());
        assert_eq!(session_ids_in_subtree(&conn, &s.id).unwrap().len(), 2);

        // Archiving the parent hides the subtree and lists only its root.
        set_archived(&conn, &s.id, true).unwrap();
        assert!(list_tree(&conn).unwrap().sessions.is_empty());
        let arch = list_archived(&conn).unwrap();
        assert_eq!(arch.len(), 1, "the archive list shows only roots");
        assert_eq!(arch[0].id, s.id);
        assert!(arch[0].archived_at.is_some());

        // Restoring the root returns the full subtree and clears archive listing.
        set_archived(&conn, &s.id, false).unwrap();
        assert_eq!(list_tree(&conn).unwrap().sessions.len(), 2);
        assert!(list_archived(&conn).unwrap().is_empty());

        // An independently archived child is itself an archived root.
        set_archived(&conn, &child.id, true).unwrap();
        assert_eq!(list_tree(&conn).unwrap().sessions.len(), 1);
        let arch = list_archived(&conn).unwrap();
        assert_eq!(arch.len(), 1);
        assert_eq!(arch[0].id, child.id);
        set_archived(&conn, &child.id, false).unwrap();

        // Deleting a project preserves contained archives and tombstones the project for restoration.
        set_archived(&conn, &child.id, true).unwrap();
        delete_node(&conn, NodeKind::Project, &project.id).unwrap();
        assert_eq!(
            list_archived(&conn).unwrap().len(),
            1,
            "deleting a project should keep the archived sessions beneath it"
        );
        assert!(
            list_tree(&conn).unwrap().projects.is_empty(),
            "a tombstoned project is hidden from the normal tree"
        );
        // Restoring the archive revives its project and normal-tree placement.
        set_archived(&conn, &child.id, false).unwrap();
        assert!(list_archived(&conn).unwrap().is_empty());
        assert_eq!(
            list_tree(&conn).unwrap().projects.len(),
            1,
            "restoring brings the project back as well"
        );
        assert_eq!(list_tree(&conn).unwrap().sessions.len(), 1);
    }

    /// Deleting a group preserves archives, removes live sessions, and tombstones the group; restoration
    /// revives the group and original placement.
    #[test]
    fn delete_group_preserves_archived_and_restore_brings_group_back() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let g = create_group(&conn, &project.id, None, "group A").unwrap();
        let arch = create_session(
            &conn,
            &project.id,
            Some(&g.id),
            "archived",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let live = create_session(
            &conn,
            &project.id,
            Some(&g.id),
            "live",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        set_archived(&conn, &arch.id, true).unwrap();

        // Only live sessions are physically removed; the group is tombstoned and archives remain.
        let hard = delete_node(&conn, NodeKind::Group, &g.id).unwrap();
        assert_eq!(hard, vec![live.id.clone()], "only live sessions are deleted for real");
        let tree = list_tree(&conn).unwrap();
        assert!(tree.groups.is_empty(), "the group is hidden as a tombstone");
        assert!(tree.sessions.is_empty());
        let archd = list_archived(&conn).unwrap();
        assert_eq!(archd.len(), 1);
        assert_eq!(archd[0].id, arch.id);

        // Restoration revives the group and returns the session to it.
        set_archived(&conn, &arch.id, false).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.groups.len(), 1, "restoring brings the group back as well");
        assert_eq!(tree.groups[0].id, g.id);
        let s = tree.sessions.iter().find(|s| s.id == arch.id).unwrap();
        assert_eq!(s.group_id.as_deref(), Some(g.id.as_str()), "the session lands back in its original group");
        assert!(list_archived(&conn).unwrap().is_empty());
    }

    /// Deleting a live parent preserves archived children by detaching them to its nearest live group.
    #[test]
    fn delete_live_parent_rehomes_archived_subsession_to_nearest_group() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let g = create_group(&conn, &project.id, None, "group").unwrap();
        let parent = create_session(
            &conn,
            &project.id,
            Some(&g.id),
            "parent",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        // A true child uses parent_session_id rather than group_id.
        let child = create_session(
            &conn,
            &project.id,
            None,
            "child",
            SessionKind::Terminal,
            None,
            None,
            None,
            Some(&parent.id),
            None,
        )
        .unwrap();
        set_archived(&conn, &child.id, true).unwrap();

        let hard = delete_node(&conn, NodeKind::Session, &parent.id).unwrap();
        assert_eq!(hard, vec![parent.id.clone()], "only the live parent session is deleted for real");
        let archd = list_archived(&conn).unwrap();
        assert_eq!(archd.len(), 1);
        assert_eq!(archd[0].id, child.id);
        assert!(archd[0].parent_session_id.is_none(), "the archived child has been detached from its parent");
        assert_eq!(
            archd[0].group_id.as_deref(),
            Some(g.id.as_str()),
            "it is reattached to the parent's nearest group"
        );

        // Restoration returns to group g because the parent is gone.
        set_archived(&conn, &child.id, false).unwrap();
        let tree = list_tree(&conn).unwrap();
        let s = tree.sessions.iter().find(|s| s.id == child.id).unwrap();
        assert!(s.parent_session_id.is_none());
        assert_eq!(s.group_id.as_deref(), Some(g.id.as_str()));
    }

    /// Permanently deleting a tombstoned group's last archive physically reclaims the empty group.
    #[test]
    fn deleting_last_archived_gcs_tombstone_group() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let g = create_group(&conn, &project.id, None, "group").unwrap();
        let arch = create_session(
            &conn,
            &project.id,
            Some(&g.id),
            "archived",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        set_archived(&conn, &arch.id, true).unwrap();
        delete_node(&conn, NodeKind::Group, &g.id).unwrap();

        let cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM groups WHERE id = ?1",
                rusqlite::params![g.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(cnt, 1, "the tombstoned group stays in the database for now, just hidden");

        // Permanent archive deletion reclaims the tombstoned group.
        delete_node(&conn, NodeKind::Session, &arch.id).unwrap();
        let cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM groups WHERE id = ?1",
                rusqlite::params![g.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(cnt, 0, "the tombstoned group is reclaimed once the last archive is deleted");
        assert!(list_archived(&conn).unwrap().is_empty());
    }

    /// For nested groups, deletion tombstones only the path to archives and hard-deletes unrelated
    /// siblings; restoration revives the chain and original inner group.
    #[test]
    fn delete_nested_group_tombstones_only_path_to_archived() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let outer = create_group(&conn, &project.id, None, "outer").unwrap();
        let inner_a = create_group(&conn, &project.id, Some(&outer.id), "inner A").unwrap();
        let inner_b = create_group(&conn, &project.id, Some(&outer.id), "inner B").unwrap();
        let arch = create_session(
            &conn,
            &project.id,
            Some(&inner_a.id),
            "archived",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let live_b = create_session(
            &conn,
            &project.id,
            Some(&inner_b.id),
            "live",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        set_archived(&conn, &arch.id, true).unwrap();

        let hard = delete_node(&conn, NodeKind::Group, &outer.id).unwrap();
        assert_eq!(hard, vec![live_b.id.clone()], "only the live session in inner B is deleted for real");

        let count_group = |id: &str| -> i64 {
            conn.query_row(
                "SELECT COUNT(*) FROM groups WHERE id = ?1",
                rusqlite::params![id],
                |r| r.get(0),
            )
            .unwrap()
        };
        assert_eq!(count_group(&outer.id), 1, "the outer group is kept as a tombstone");
        assert_eq!(count_group(&inner_a.id), 1, "inner A holds an archive, so it is kept as a tombstone");
        assert_eq!(count_group(&inner_b.id), 0, "inner B holds no archive and is deleted outright");
        assert!(
            list_tree(&conn).unwrap().groups.is_empty(),
            "every tombstoned group is hidden from the normal tree"
        );
        assert_eq!(list_archived(&conn).unwrap().len(), 1);

        // Restoration revives outer/inner A and returns the archive to inner A.
        set_archived(&conn, &arch.id, false).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.groups.len(), 2, "the outer group and inner A are both restored");
        let s = tree.sessions.iter().find(|s| s.id == arch.id).unwrap();
        assert_eq!(
            s.group_id.as_deref(),
            Some(inner_a.id.as_str()),
            "it returns to its original inner group"
        );
    }

    /// Archiving a group archives each session as a root and tombstones the group. Restoring one
    /// revives the group/session while the others remain archived.
    #[test]
    fn archive_group_archives_sessions_and_tombstones_group() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let g = create_group(&conn, &project.id, None, "group").unwrap();
        let s1 = create_session(
            &conn,
            &project.id,
            Some(&g.id),
            "session 1",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let s2 = create_session(
            &conn,
            &project.id,
            Some(&g.id),
            "session 2",
            SessionKind::Terminal,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        archive_group(&conn, &g.id).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert!(tree.groups.is_empty(), "the group is hidden as a tombstone");
        assert!(tree.sessions.is_empty());
        assert_eq!(
            list_archived(&conn).unwrap().len(),
            2,
            "the sessions in the group are flattened into archive roots of their own"
        );
        let cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM groups WHERE id = ?1",
                rusqlite::params![g.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(cnt, 1, "the group stays in the database as a tombstone");

        // Restoring one revives the group and that session; the other remains archived.
        set_archived(&conn, &s1.id, false).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.groups.len(), 1, "the group is restored");
        let r = tree.sessions.iter().find(|x| x.id == s1.id).unwrap();
        assert_eq!(r.group_id.as_deref(), Some(g.id.as_str()), "the session returns to its original group");
        assert_eq!(list_archived(&conn).unwrap().len(), 1, "the other one is still archived");
        let _ = s2;
    }

    /// Archiving a collection archives its sessions, releases member projects, and tombstones the
    /// collection; restoring one session revives it. Folder projects and fixed collections are refused.
    #[test]
    fn archive_collection_archives_sessions_and_tombstones_collection() {
        let conn = mem_conn();
        let collection = create_virtual_project(&conn, "Research").unwrap();
        let member = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        set_project_collection(&conn, &member.id, Some(&collection.id)).unwrap();
        let g = create_group(&conn, &collection.id, None, "group").unwrap();
        let g2 = create_group(&conn, &collection.id, None, "group 2").unwrap();
        let s1 = create_session(&conn, &collection.id, Some(&g.id), "session 1", SessionKind::Claude, None, None, None, None, None)
            .unwrap();
        create_session(&conn, &collection.id, Some(&g2.id), "session 2", SessionKind::Terminal, None, None, None, None, None).unwrap();

        assert!(archive_collection(&conn, &member.id).is_err(), "folder projects cannot be archived");
        archive_collection(&conn, &collection.id).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert!(tree.projects.iter().all(|p| p.id != collection.id), "the collection is hidden as a tombstone");
        assert!(tree.groups.is_empty() && tree.sessions.is_empty());
        assert!(tree.projects.iter().any(|p| p.id == member.id && p.collection_id.is_none()), "member projects are released");
        assert_eq!(list_archived(&conn).unwrap().len(), 2);

        set_archived(&conn, &s1.id, false).unwrap();
        let tree = list_tree(&conn).unwrap();
        assert!(tree.projects.iter().any(|p| p.id == collection.id), "the collection is restored");
        assert_eq!(tree.groups.len(), 1, "the session's group is restored");
        assert_eq!(list_archived(&conn).unwrap().len(), 1, "the other session is still archived");
    }

    /// Archiving an empty group becomes permanent deletion because nothing is restorable.
    #[test]
    fn archive_empty_group_deletes_it() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let g = create_group(&conn, &project.id, None, "empty group").unwrap();
        archive_group(&conn, &g.id).unwrap();
        let cnt: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM groups WHERE id = ?1",
                rusqlite::params![g.id],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(cnt, 0, "archiving an empty group degenerates into an outright delete");
    }

    /// Custom arguments/permission mode round-trip through full creation, reads, update, and fork;
    /// the legacy wrapper leaves both absent.
    /// Presets round-trip, and the values a session copies from one survive the preset's deletion — the
    /// property the whole design rests on.
    #[test]
    fn agent_preset_crud_and_session_independence() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();

        let preset = create_agent_preset(
            &conn,
            "  DeepSeek  ",
            SessionKind::Claude,
            Some("/opt/bin/claude-deepseek"),
            Some("--model ds"),
            Some("skip"),
            Some("data:image/png;base64,AAAA"),
        )
        .unwrap();
        // The name is trimmed on the way in.
        assert_eq!(preset.name, "DeepSeek");
        assert_eq!(list_agent_presets(&conn).unwrap().len(), 1);

        // A session created from the preset copies the launch values onto its own row.
        let session = create_session_full(
            &conn,
            &project.id,
            None,
            "worker",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
            preset.agent_args.as_deref(),
            preset.permission_mode.as_deref(),
            None,
            Some(&preset.id),
            preset.exec_path.as_deref(),
            None,
        )
        .unwrap();
        assert_eq!(session.agent_path.as_deref(), Some("/opt/bin/claude-deepseek"));
        assert_eq!(session.agent_preset_id.as_deref(), Some(preset.id.as_str()));

        // Editing the preset leaves the existing session alone.
        update_agent_preset(&conn, &preset.id, "Renamed", Some("/other/bin"), None, None, None).unwrap();
        assert_eq!(
            get_agent_path(&conn, &session.id).unwrap().as_deref(),
            Some("/opt/bin/claude-deepseek")
        );

        // Deleting it leaves the session launchable, with only the badge gone.
        delete_agent_preset(&conn, &preset.id).unwrap();
        assert!(list_agent_presets(&conn).unwrap().is_empty());
        assert_eq!(
            get_agent_path(&conn, &session.id).unwrap().as_deref(),
            Some("/opt/bin/claude-deepseek")
        );
    }

    /// An empty name and an oversized icon are refused rather than stored.
    #[test]
    fn agent_preset_rejects_empty_name_and_oversized_icon() {
        let conn = mem_conn();
        assert!(create_agent_preset(&conn, "   ", SessionKind::Claude, None, None, None, None).is_err());
        let huge = "x".repeat(AGENT_PRESET_ICON_MAX_BYTES + 1);
        assert!(
            create_agent_preset(&conn, "ok", SessionKind::Claude, None, None, None, Some(&huge)).is_err()
        );
    }

    /// A session can be born on the chat engine, so choosing "conversation" when creating one does not
    /// mean starting a terminal and switching away from it. Anything else is the terminal engine.
    #[test]
    fn a_session_can_be_created_on_either_engine() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let make = |engine: Option<&str>| {
            create_session_full(
                &conn,
                &project.id,
                None,
                "c",
                SessionKind::Claude,
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                None,
                engine,
            )
            .unwrap()
        };
        let chat = make(Some("chat"));
        assert_eq!(chat.engine, "chat");
        assert_eq!(make(None).engine, "tui");
        assert_eq!(make(Some("")).engine, "tui");
        assert_eq!(make(Some("nonsense")).engine, "tui");
        // The column is what survives a restart, so read it back rather than trusting the returned struct.
        let stored = list_tree(&conn)
            .unwrap()
            .sessions
            .into_iter()
            .find(|x| x.id == chat.id)
            .unwrap();
        assert_eq!(stored.engine, "chat");
    }

    #[test]
    fn agent_args_roundtrip_create_update_fork() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();

        // Full creation persists fields visible through tree and individual reads.
        let s = create_session_full(
            &conn,
            &project.id,
            None,
            "c",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
            Some("--model opus"),
            Some("skip"),
            None,
            None,
            None,
            None,
        )
        .unwrap();
        assert_eq!(s.agent_args.as_deref(), Some("--model opus"));
        assert_eq!(s.permission_mode.as_deref(), Some("skip"));
        let got = list_tree(&conn)
            .unwrap()
            .sessions
            .into_iter()
            .find(|x| x.id == s.id)
            .unwrap();
        assert_eq!(got.agent_args.as_deref(), Some("--model opus"));
        assert_eq!(got.permission_mode.as_deref(), Some("skip"));
        assert_eq!(
            get_agent_args(&conn, &s.id).unwrap().as_deref(),
            Some("--model opus")
        );
        assert_eq!(
            get_permission_mode(&conn, &s.id).unwrap().as_deref(),
            Some("skip")
        );

        // Legacy create_session leaves both fields empty.
        let t = create_session(
            &conn,
            &project.id,
            None,
            "t",
            SessionKind::Claude,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        assert_eq!(t.agent_args, None);
        assert_eq!(t.permission_mode, None);
        assert_eq!(get_agent_args(&conn, &t.id).unwrap(), None);
        assert_eq!(get_permission_mode(&conn, &t.id).unwrap(), None);

        // Update arguments and clear permission mode; command-layer blank filtering is outside this test.
        update_session(
            &conn,
            &s.id,
            "c",
            None,
            None,
            None,
            Some("--model sonnet"),
            None,
        )
        .unwrap();
        assert_eq!(
            get_agent_args(&conn, &s.id).unwrap().as_deref(),
            Some("--model sonnet")
        );
        assert_eq!(get_permission_mode(&conn, &s.id).unwrap(), None);

        // Restore skip to verify fork copies permission mode.
        update_session(
            &conn,
            &s.id,
            "c",
            None,
            None,
            None,
            Some("--model sonnet"),
            Some("skip"),
        )
        .unwrap();

        // Fork copies source arguments and permission mode after the source receives a conversation ID.
        set_agent_session_id(&conn, &s.id, "conv-1", SessionKind::Claude).unwrap();
        let f = fork_session(&conn, &s.id).unwrap();
        assert_eq!(f.agent_args.as_deref(), Some("--model sonnet"));
        assert_eq!(f.permission_mode.as_deref(), Some("skip"));
    }

    #[test]
    fn codex_collaboration_mode_survives_reload_clear_and_fork() {
        let conn = mem_conn();
        let project = import_project(&conn, std::env::temp_dir().to_str().unwrap()).unwrap();
        let created = create_session_full(
            &conn,
            &project.id,
            None,
            "codex chat",
            SessionKind::Codex,
            None,
            None,
            None,
            None,
            None,
            None,
            Some("auto"),
            None,
            None,
            None,
            Some("chat"),
        )
        .unwrap();

        set_codex_chat_setting(&conn, &created.id, "service_tier", Some("priority")).unwrap();
        set_codex_chat_setting(&conn, &created.id, "personality", Some("friendly")).unwrap();
        let expected = (Some("priority".to_string()), Some("friendly".to_string()));
        assert_eq!(codex_chat_settings(&conn, &created.id).unwrap(), expected);
        set_collaboration_mode(&conn, &created.id, "plan").unwrap();
        let stored = get_session(&conn, &created.id).unwrap().unwrap();
        assert_eq!(stored.collaboration_mode.as_deref(), Some("plan"));

        let fresh = create_fresh_chat_session(&conn, &stored, "codex chat 2").unwrap();
        assert_eq!(fresh.collaboration_mode.as_deref(), Some("plan"));
        assert_eq!(
            get_session(&conn, &fresh.id)
                .unwrap()
                .unwrap()
                .collaboration_mode
                .as_deref(),
            Some("plan")
        );

        set_agent_session_id(&conn, &created.id, "codex-thread-1", SessionKind::Codex).unwrap();
        let fork = fork_session(&conn, &created.id).unwrap();
        assert_eq!(fork.collaboration_mode.as_deref(), Some("plan"));
        assert_eq!(codex_chat_settings(&conn, &fresh.id).unwrap(), expected);
        assert_eq!(codex_chat_settings(&conn, &fork.id).unwrap(), expected);
        set_codex_chat_setting(&conn, &fork.id, "service_tier", Some("default")).unwrap();
        set_codex_chat_setting(&conn, &fork.id, "personality", None).unwrap();
        assert_eq!(codex_chat_settings(&conn, &fork.id).unwrap(), (Some("default".into()), None));
        assert_eq!(codex_chat_settings(&conn, &created.id).unwrap(), expected);

    }

    #[test]
    fn collection_membership_validates_targets_and_cycles() {
        let conn = mem_conn();
        let parent = create_virtual_project(&conn, "Work").unwrap();
        let child = create_virtual_project(&conn, "Research").unwrap();
        set_project_collection(&conn, &child.id, Some(&parent.id)).unwrap();
        assert!(set_project_collection(&conn, &parent.id, Some(&child.id)).is_err());
        assert!(set_project_collection(&conn, &parent.id, Some(&parent.id)).is_err());
        assert!(set_project_collection(&conn, &child.id, Some("missing")).is_err());
        assert!(set_project_collection(&conn, "missing", None).is_err());
        conn.execute("UPDATE projects SET root_path = '/tmp/repo' WHERE id = ?1", params![child.id]).unwrap();
        assert!(set_project_collection(&conn, &parent.id, Some(&child.id)).is_err());
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.projects.iter().find(|p| p.id == child.id).unwrap().collection_id.as_deref(), Some(parent.id.as_str()));
        set_project_collection(&conn, &child.id, None).unwrap();
        assert!(list_tree(&conn).unwrap().projects.iter().all(|p| p.collection_id.is_none()));
        delete_node(&conn, NodeKind::Project, &parent.id).unwrap();
        assert!(set_project_collection(&conn, &child.id, Some(&parent.id)).is_err());
    }

    /// Both physical deletion and archive-retaining tombstones detach member projects, without deleting their content.
    #[test]
    fn deleting_collection_preserves_member_projects_and_archives() {
        for archived in [false, true] {
            let conn = mem_conn();
            let collection = create_virtual_project(&conn, "Work").unwrap();
            let member = create_virtual_project(&conn, "Member").unwrap();
            let direct_group = create_group(&conn, &collection.id, None, "Direct").unwrap();
            let direct = create_session(&conn, &collection.id, Some(&direct_group.id), "Direct", SessionKind::Terminal,
                None, None, None, None, None).unwrap();
            let member_group = create_group(&conn, &member.id, None, "Member group").unwrap();
            let retained = create_session(&conn, &member.id, Some(&member_group.id), "Member session", SessionKind::Terminal,
                None, Some("/tmp/member"), None, None, None).unwrap();
            let archive = if archived {
                let session = create_session(&conn, &collection.id, Some(&direct_group.id), "Archive", SessionKind::Terminal,
                    None, None, None, None, None).unwrap();
                set_archived(&conn, &session.id, true).unwrap(); Some(session)
            } else { None };
            set_project_collection(&conn, &member.id, Some(&collection.id)).unwrap();
            let deleted = delete_node(&conn, NodeKind::Project, &collection.id).unwrap();
            assert_eq!(deleted, vec![direct.id]);
            let tree = list_tree(&conn).unwrap();
            assert_eq!(tree.projects.len(), 1);
            assert_eq!(tree.projects[0].id, member.id);
            assert!(tree.projects[0].collection_id.is_none());
            assert_eq!(tree.sessions[0].id, retained.id);
            assert_eq!(tree.sessions[0].cwd.as_deref(), Some("/tmp/member"));
            if let Some(archive) = archive {
                assert!(set_project_collection(&conn, &member.id, Some(&collection.id)).is_err());
                assert_eq!(list_archived(&conn).unwrap()[0].id, archive.id);
                set_archived(&conn, &archive.id, false).unwrap();
                assert_eq!(list_tree(&conn).unwrap().projects.len(), 2);
                assert!(list_tree(&conn).unwrap().projects.iter().all(|p| p.collection_id.is_none()));
            }
        }
    }

    #[test]
    fn collection_working_dir_inheritance_and_validation() {
        let conn = mem_conn();
        system_collections::ensure(&conn).unwrap();

        let base = std::env::temp_dir().join(format!("vlx-col-dir-{}", uuid::Uuid::new_v4()));
        let parent_dir = base.join("parent");
        let override_dir = base.join("override");
        let project_dir = base.join("real-project");
        let explicit_dir = base.join("explicit");
        for d in [&parent_dir, &override_dir, &project_dir, &explicit_dir] {
            std::fs::create_dir_all(d).unwrap();
        }
        let canon = |p: &Path| normalize_windows_verbatim_path(p.canonicalize().unwrap().to_string_lossy().into_owned());
        let parent_canon = canon(&parent_dir);
        let override_canon = canon(&override_dir);
        let project_canon = canon(&project_dir);
        let explicit_canon = canon(&explicit_dir);

        // Create parent collection with a bound directory, child and grandchild without one, and sibling with override.
        let parent = create_virtual_project_with_dir(&conn, "Course", None, Some(parent_dir.to_str().unwrap())).unwrap();
        assert_eq!(parent.root_path, "");
        assert_eq!(parent.working_dir.as_deref(), Some(parent_canon.as_str()));

        let child = create_virtual_project_with_dir(&conn, "App", Some(&parent.id), None).unwrap();
        assert!(child.working_dir.is_none());

        let grandchild = create_virtual_project_with_dir(&conn, "Mobile", Some(&child.id), None).unwrap();
        let sibling = create_virtual_project_with_dir(&conn, "Backend", Some(&parent.id), Some(override_dir.to_str().unwrap())).unwrap();
        let unbound = create_virtual_project(&conn, "Unbound").unwrap();
        let real_proj = import_project_into_collection(&conn, project_dir.to_str().unwrap(), Some(&parent.id)).unwrap();

        // Sessions created in groups under parent, child, and grandchild inherit parent's bound directory.
        let g_parent = create_group(&conn, &parent.id, None, "G1").unwrap();
        let g_child = create_group(&conn, &child.id, None, "G2").unwrap();
        let g_grand = create_group(&conn, &grandchild.id, None, "G3").unwrap();
        let g_sibling = create_group(&conn, &sibling.id, None, "G4").unwrap();
        let g_unbound = create_group(&conn, &unbound.id, None, "G5").unwrap();
        let s_parent = create_session(&conn, &parent.id, Some(&g_parent.id), "Agy 1", SessionKind::Antigravity, None, None, None, None, None).unwrap();
        let s_child = create_session(&conn, &child.id, Some(&g_child.id), "Agy 2", SessionKind::Antigravity, None, None, None, None, None).unwrap();
        let s_grand = create_session(&conn, &grandchild.id, Some(&g_grand.id), "Claude 1", SessionKind::Claude, None, None, None, None, None).unwrap();
        assert_eq!(s_parent.cwd.as_deref(), Some(parent_canon.as_str()));
        assert_eq!(s_child.cwd.as_deref(), Some(parent_canon.as_str()));
        assert_eq!(s_grand.cwd.as_deref(), Some(parent_canon.as_str()));

        // Child collection with its own bound path overrides the parent's path.
        let s_sibling = create_session(&conn, &sibling.id, Some(&g_sibling.id), "Codex 1", SessionKind::Codex, None, None, None, None, None).unwrap();
        assert_eq!(s_sibling.cwd.as_deref(), Some(override_canon.as_str()));

        // Unbound collection keeps cwd = None (same as before).
        let s_unbound = create_session(&conn, &unbound.id, Some(&g_unbound.id), "Term 1", SessionKind::Terminal, None, None, None, None, None).unwrap();
        assert!(s_unbound.cwd.is_none());

        // Browser sessions do not receive a working directory.
        let s_browser = create_session(&conn, &parent.id, Some(&g_parent.id), "Browser 1", SessionKind::Browser, None, None, None, None, None).unwrap();
        assert!(s_browser.cwd.is_none());

        // Explicit cwd is never overwritten by the collection's bound directory.
        let s_explicit = create_session(&conn, &child.id, Some(&g_child.id), "Custom", SessionKind::Terminal, None, Some(&explicit_canon), None, None, None).unwrap();
        assert_eq!(s_explicit.cwd.as_deref(), Some(explicit_canon.as_str()));

        // A real folder project inside a bound collection keeps its own root_path and does not copy parent's working_dir.
        let s_real = create_session(&conn, &real_proj.id, None, "Proj Term", SessionKind::Terminal, None, None, None, None, None).unwrap();
        assert!(s_real.cwd.is_none());
        let tree = list_tree(&conn).unwrap();
        assert_eq!(tree.effective_project_dir(&real_proj.id).as_deref(), Some(project_canon.as_str()));
        assert_eq!(tree.effective_project_dir(&grandchild.id).as_deref(), Some(parent_canon.as_str()));
        assert_eq!(tree.effective_project_dir(&sibling.id).as_deref(), Some(override_canon.as_str()));
        assert_eq!(tree.effective_project_dir(&unbound.id), None);

        // Updating and clearing working_dir via set_collection_working_dir.
        let updated = set_collection_working_dir(&conn, &child.id, Some(override_dir.to_str().unwrap())).unwrap();
        assert_eq!(updated.as_deref(), Some(override_canon.as_str()));
        let s_grand_after = create_session(&conn, &grandchild.id, Some(&g_grand.id), "After", SessionKind::Antigravity, None, None, None, None, None).unwrap();
        assert_eq!(s_grand_after.cwd.as_deref(), Some(override_canon.as_str()));

        // Clearing child's path restores inheritance from parent.
        let cleared = set_collection_working_dir(&conn, &child.id, None).unwrap();
        assert!(cleared.is_none());
        let s_grand_reverted = create_session(&conn, &grandchild.id, Some(&g_grand.id), "Reverted", SessionKind::Antigravity, None, None, None, None, None).unwrap();
        assert_eq!(s_grand_reverted.cwd.as_deref(), Some(parent_canon.as_str()));

        // Validation: reject missing directory, folder projects, and built-in system collections.
        let missing = base.join("does-not-exist");
        assert!(set_collection_working_dir(&conn, &parent.id, Some(missing.to_str().unwrap())).is_err());
        assert!(set_collection_working_dir(&conn, &real_proj.id, Some(parent_dir.to_str().unwrap())).is_err());
        assert!(set_collection_working_dir(&conn, system_collections::PROJECTS, Some(parent_dir.to_str().unwrap())).is_err());
        assert!(set_collection_working_dir(&conn, system_collections::TASKS, Some(parent_dir.to_str().unwrap())).is_err());
        assert!(set_collection_working_dir(&conn, system_collections::CHAT, Some(parent_dir.to_str().unwrap())).is_err());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn extra_roots_project_and_session_lifecycle() {
        let conn = mem_conn();
        system_collections::ensure(&conn).unwrap();
        let base = std::env::temp_dir().join(format!("vlx_extra_roots_{}", new_id()));
        let main_dir = base.join("main");
        let ext_a = base.join("ext-a");
        let ext_b = base.join("ext-b");
        std::fs::create_dir_all(&main_dir).unwrap();
        std::fs::create_dir_all(&ext_a).unwrap();
        std::fs::create_dir_all(&ext_b).unwrap();

        let ext_a_canon = normalize_windows_verbatim_path(ext_a.canonicalize().unwrap().to_string_lossy().into_owned());
        let ext_b_canon = normalize_windows_verbatim_path(ext_b.canonicalize().unwrap().to_string_lossy().into_owned());

        let proj = import_project(&conn, main_dir.to_str().unwrap()).unwrap();
        // Reject attaching the project's own primary root or missing directories.
        assert!(add_extra_root(&conn, NodeKind::Project, &proj.id, main_dir.to_str().unwrap()).is_err());
        assert!(add_extra_root(&conn, NodeKind::Project, &proj.id, base.join("nope").to_str().unwrap()).is_err());
        assert!(add_extra_root(&conn, NodeKind::Project, system_collections::TASKS, ext_a.to_str().unwrap()).is_err());

        // Attach two external folders to the folder project and reject duplicates.
        let added1 = add_extra_root(&conn, NodeKind::Project, &proj.id, ext_a.to_str().unwrap()).unwrap();
        assert_eq!(added1, vec![ext_a_canon.clone()]);
        assert!(add_extra_root(&conn, NodeKind::Project, &proj.id, ext_a.to_str().unwrap()).is_err());
        let added2 = add_extra_root(&conn, NodeKind::Project, &proj.id, ext_b.to_str().unwrap()).unwrap();
        assert_eq!(added2, vec![ext_a_canon.clone(), ext_b_canon.clone()]);

        // List tree surfaces the attached project roots.
        let tree = list_tree(&conn).unwrap();
        let listed_proj = tree.projects.iter().find(|p| p.id == proj.id).unwrap();
        assert_eq!(listed_proj.extra_roots, vec![ext_a_canon.clone(), ext_b_canon.clone()]);

        // Removing a folder works even after the directory has been deleted on disk.
        std::fs::remove_dir_all(&ext_b).unwrap();
        let after_remove = remove_extra_root(&conn, NodeKind::Project, &proj.id, &ext_b_canon).unwrap();
        assert_eq!(after_remove, vec![ext_a_canon.clone()]);

        // Standalone sessions in a system collection manage their own independent extra roots.
        let s1 = create_session(
            &conn,
            system_collections::TASKS,
            None,
            "Task 1",
            SessionKind::Antigravity,
            None,
            Some(main_dir.to_str().unwrap()),
            None,
            None,
            None,
        )
        .unwrap();
        let s2 = create_session(
            &conn,
            system_collections::TASKS,
            None,
            "Task 2",
            SessionKind::Claude,
            None,
            Some(main_dir.to_str().unwrap()),
            None,
            None,
            None,
        )
        .unwrap();
        let s1_roots = add_extra_root(&conn, NodeKind::Session, &s1.id, ext_a.to_str().unwrap()).unwrap();
        assert_eq!(s1_roots, vec![ext_a_canon.clone()]);
        let tree2 = list_tree(&conn).unwrap();
        assert_eq!(tree2.sessions.iter().find(|s| s.id == s1.id).unwrap().extra_roots, vec![ext_a_canon.clone()]);
        assert!(tree2.sessions.iter().find(|s| s.id == s2.id).unwrap().extra_roots.is_empty());

        let cleared = remove_extra_root(&conn, NodeKind::Session, &s1.id, &ext_a_canon).unwrap();
        assert!(cleared.is_empty());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn convert_group_to_collection_preserves_subtree_and_allows_mounting_projects() {
        let conn = mem_conn();
        system_collections::ensure(&conn).unwrap();
        let base = std::env::temp_dir().join(format!("vlx_convert_group_{}", new_id()));
        let proj_dir = base.join("app-repo");
        let bound_dir = base.join("bound-repo");
        std::fs::create_dir_all(&proj_dir).unwrap();
        std::fs::create_dir_all(&bound_dir).unwrap();

        let parent = create_virtual_project(&conn, "Big Course").unwrap();
        let group = create_group(&conn, &parent.id, None, "Product Research").unwrap();
        set_node_mark(&conn, NodeKind::Group, &group.id, Some("🔥")).unwrap();
        set_collapsed(&conn, NodeKind::Group, &group.id, true).unwrap();

        let sub = create_group(&conn, &parent.id, Some(&group.id), "Competitors").unwrap();
        let deep = create_group(&conn, &parent.id, Some(&sub.id), "Deep Notes").unwrap();

        let direct_session = create_session(
            &conn,
            &parent.id,
            Some(&group.id),
            "Antigravity Review",
            SessionKind::Antigravity,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        let child_session = create_session(
            &conn,
            &parent.id,
            Some(&group.id),
            "Follow-up",
            SessionKind::Claude,
            None,
            None,
            None,
            Some(&direct_session.id),
            None,
        )
        .unwrap();
        let archived_session = create_session(
            &conn,
            &parent.id,
            Some(&group.id),
            "Archived Note",
            SessionKind::Codex,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();
        set_archived(&conn, &archived_session.id, true).unwrap();
        let sub_session = create_session(
            &conn,
            &parent.id,
            Some(&deep.id),
            "Deep Session",
            SessionKind::Antigravity,
            None,
            None,
            None,
            None,
            None,
        )
        .unwrap();

        // Convert the top-level group into a child collection under `Big Course`.
        let converted = convert_group_to_collection(&conn, &group.id, None).unwrap();
        assert_eq!(converted.name, "Product Research");
        assert!(converted.root_path.is_empty());
        assert_eq!(converted.collection_id.as_deref(), Some(parent.id.as_str()));
        assert_eq!(converted.mark.as_deref(), Some("🔥"));
        assert!(converted.collapsed);
        assert_eq!(converted.sort_order, group.sort_order);
        assert_eq!(converted.created_at, group.created_at);

        let tree = list_tree(&conn).unwrap();
        assert!(tree.groups.iter().all(|g| g.id != group.id));
        let moved_sub = tree.groups.iter().find(|g| g.id == sub.id).unwrap();
        assert_eq!(moved_sub.project_id, converted.id);
        assert_eq!(moved_sub.parent_group_id, None);
        let moved_deep = tree.groups.iter().find(|g| g.id == deep.id).unwrap();
        assert_eq!(moved_deep.project_id, converted.id);
        assert_eq!(moved_deep.parent_group_id.as_deref(), Some(sub.id.as_str()));

        let moved_direct = tree.sessions.iter().find(|s| s.id == direct_session.id).unwrap();
        assert_eq!(moved_direct.project_id, converted.id);
        assert_eq!(moved_direct.group_id, None);
        let moved_child = tree.sessions.iter().find(|s| s.id == child_session.id).unwrap();
        assert_eq!(moved_child.project_id, converted.id);
        assert_eq!(moved_child.group_id, None);
        assert_eq!(moved_child.parent_session_id.as_deref(), Some(direct_session.id.as_str()));
        let moved_sub_session = tree.sessions.iter().find(|s| s.id == sub_session.id).unwrap();
        assert_eq!(moved_sub_session.project_id, converted.id);
        assert_eq!(moved_sub_session.group_id.as_deref(), Some(deep.id.as_str()));

        // Archived direct sessions are moved to the new collection rather than deleted.
        let archived = list_archived(&conn).unwrap();
        let moved_archived = archived.iter().find(|s| s.id == archived_session.id).unwrap();
        assert_eq!(moved_archived.project_id, converted.id);
        assert_eq!(moved_archived.group_id, None);

        // Mounting a directory project under the newly converted collection succeeds.
        let mounted = import_project_into_collection(&conn, proj_dir.to_str().unwrap(), Some(&converted.id)).unwrap();
        assert_eq!(mounted.collection_id.as_deref(), Some(converted.id.as_str()));

        // Now that `Competitors` became top-level under `Product Research`, it can be converted too.
        let sub_converted = convert_group_to_collection(&conn, &sub.id, None).unwrap();
        assert_eq!(sub_converted.collection_id.as_deref(), Some(converted.id.as_str()));

        // Converting a group bound to a directory project preserves working_dir and subgroup bindings.
        let bound_proj = import_project(&conn, bound_dir.to_str().unwrap()).unwrap();
        let bound_group = create_group(&conn, &parent.id, None, "Bound Work").unwrap();
        let bound_child = create_group(&conn, &parent.id, Some(&bound_group.id), "Child Work").unwrap();
        set_group_project(&conn, &bound_group.id, Some(&bound_proj.id)).unwrap();
        let bound_converted = convert_group_to_collection(&conn, &bound_group.id, None).unwrap();
        let expected_bound_dir = normalize_windows_verbatim_path(
            bound_dir.canonicalize().unwrap().to_string_lossy().into_owned(),
        );
        assert_eq!(bound_converted.working_dir.as_deref(), Some(expected_bound_dir.as_str()));
        let tree_after_bound = list_tree(&conn).unwrap();
        let child_after = tree_after_bound.groups.iter().find(|g| g.id == bound_child.id).unwrap();
        assert_eq!(child_after.project_id, bound_converted.id);
        assert_eq!(child_after.bound_project_id.as_deref(), Some(bound_proj.id.as_str()));

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn convert_group_to_collection_validation_and_name_conflicts() {
        let conn = mem_conn();
        system_collections::ensure(&conn).unwrap();
        let base = std::env::temp_dir().join(format!("vlx_convert_guard_{}", new_id()));
        let repo_dir = base.join("repo");
        std::fs::create_dir_all(&repo_dir).unwrap();

        let parent = create_virtual_project(&conn, "Workspace").unwrap();
        let existing = create_virtual_project(&conn, "Research").unwrap();
        assert_eq!(existing.name, "Research");

        // Duplicate collection name (case-insensitive) is rejected unless a unique name is supplied.
        let dup_group = create_group(&conn, &parent.id, None, " research ").unwrap();
        assert!(convert_group_to_collection(&conn, &dup_group.id, None).is_err());
        assert!(convert_group_to_collection(&conn, &dup_group.id, Some("   ")).is_err());
        let renamed = convert_group_to_collection(&conn, &dup_group.id, Some("Product Research")).unwrap();
        assert_eq!(renamed.name, "Product Research");
        assert_eq!(renamed.collection_id.as_deref(), Some(parent.id.as_str()));

        // Nested subgroup inside a collection is rejected until its parent group is converted.
        let outer = create_group(&conn, &parent.id, None, "Outer").unwrap();
        let inner = create_group(&conn, &parent.id, Some(&outer.id), "Inner").unwrap();
        assert!(convert_group_to_collection(&conn, &inner.id, None).is_err());

        // Groups inside a directory project, Tasks, or Chat are rejected.
        let repo_proj = import_project(&conn, repo_dir.to_str().unwrap()).unwrap();
        let repo_group = create_group(&conn, &repo_proj.id, None, "Repo Group").unwrap();
        assert!(convert_group_to_collection(&conn, &repo_group.id, None).is_err());

        let task_group = create_group(&conn, system_collections::TASKS, None, "Task Folder").unwrap();
        assert!(convert_group_to_collection(&conn, &task_group.id, None).is_err());

        let chat_group = create_group(&conn, system_collections::CHAT, None, "Chat Folder").unwrap();
        assert!(convert_group_to_collection(&conn, &chat_group.id, None).is_err());

        // Top-level group directly under Projects system collection is allowed.
        let root_group = create_group(&conn, system_collections::PROJECTS, None, "Top Folder").unwrap();
        let root_converted = convert_group_to_collection(&conn, &root_group.id, None).unwrap();
        assert_eq!(root_converted.collection_id.as_deref(), Some(system_collections::PROJECTS));

        // Missing group ID is rejected.
        assert!(convert_group_to_collection(&conn, "missing", None).is_err());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn guard_direct_session_container_blocks_collection_roots_and_preserves_legacy() {
        let conn = mem_conn();
        system_collections::ensure(&conn).unwrap();
        let collection = create_virtual_project(&conn, "Research").unwrap();
        let folder = dir_project(&conn);
        let group = create_group(&conn, &collection.id, None, "Notes").unwrap();

        // Projects and user collections refuse direct top-level sessions.
        assert!(create_session(&conn, &collection.id, None, "Direct", SessionKind::Claude, None, None, None, None, None).is_err());
        assert!(create_session(&conn, system_collections::PROJECTS, None, "Direct", SessionKind::Antigravity, None, None, None, None, None).is_err());

        // Tasks, Chat, folder projects, and groups inside collections accept sessions.
        let task_s = create_session(&conn, system_collections::TASKS, None, "Task", SessionKind::Antigravity, None, None, None, None, None).unwrap();
        let chat_s = create_session(&conn, system_collections::CHAT, None, "Chat", SessionKind::Claude, None, None, None, None, None).unwrap();
        let folder_s = create_session(&conn, &folder.id, None, "Repo", SessionKind::Codex, None, None, None, None, None).unwrap();
        let group_s = create_session(&conn, &collection.id, Some(&group.id), "In Group", SessionKind::Antigravity, None, None, None, None, None).unwrap();
        assert!(task_s.group_id.is_none() && chat_s.group_id.is_none() && folder_s.group_id.is_none());

        // Moving a session from a group or folder project into a collection root is refused.
        assert!(move_node(&conn, NodeKind::Session, &group_s.id, Some(&collection.id), None, None, 10).is_err());
        assert!(move_node(&conn, NodeKind::Session, &folder_s.id, Some(&collection.id), None, None, 10).is_err());

        // Legacy direct session stored directly under a collection root keeps working:
        // in-place reorder, child session creation, and fork remain allowed.
        conn.execute(
            "INSERT INTO sessions (id, project_id, group_id, name, kind, agent_session_id, engine, sort_order, created_at)
             VALUES ('legacy-root', ?1, NULL, 'Legacy', 'claude', 'anchor-1', 'chat', 100, 0)",
            params![&collection.id],
        )
        .unwrap();
        move_node(&conn, NodeKind::Session, "legacy-root", Some(&collection.id), None, None, 50).unwrap();
        let child = create_session(&conn, &collection.id, None, "Child", SessionKind::Antigravity, None, None, None, Some("legacy-root"), None).unwrap();
        assert_eq!(child.parent_session_id.as_deref(), Some("legacy-root"));
        let forked = fork_session(&conn, "legacy-root").unwrap();
        assert_eq!(forked.project_id, collection.id);
        assert!(forked.group_id.is_none());
    }

    #[test]
    fn set_session_muted_persists_lists_and_carries_across_chat_clear() {
        let conn = mem_conn();
        let proj = dir_project(&conn);
        let session = create_session_full(
            &conn,
            &proj.id,
            None,
            "Antigravity",
            SessionKind::Antigravity,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            None,
            Some("chat"),
        )
        .unwrap();
        assert!(!session.muted);
        assert!(list_muted_session_ids(&conn).unwrap().is_empty());

        assert!(set_session_muted(&conn, &session.id, true).unwrap());
        assert!(!set_session_muted(&conn, "eph-unknown", true).unwrap());
        assert_eq!(list_muted_session_ids(&conn).unwrap(), vec![session.id.clone()]);
        let loaded = get_session(&conn, &session.id).unwrap().unwrap();
        assert!(loaded.muted);

        // `/clear` replaces the chat session in-place and preserves mute.
        let fresh = create_fresh_chat_session(&conn, &loaded, "Antigravity 2").unwrap();
        assert!(fresh.muted);
        assert!(get_session(&conn, &fresh.id).unwrap().unwrap().muted);

        assert!(set_session_muted(&conn, &session.id, false).unwrap());
        assert!(!get_session(&conn, &session.id).unwrap().unwrap().muted);
    }
}
