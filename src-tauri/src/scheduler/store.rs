//! SQLite persistence and domain models for built-in scheduled tasks and execution runs.

use std::collections::HashMap;

use rusqlite::{params, Connection, OptionalExtension, Row};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::models::SessionKind;

use super::cron::{compute_next_run, now_unix, validate_schedule};

/// Maximum captured output retained per execution run (256 KiB).
pub const MAX_RUN_OUTPUT_BYTES: usize = 256 * 1024;
/// Maximum stored run records retained per task after pruning.
const MAX_RUNS_PER_TASK: i64 = 100;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledTask {
    pub id: String,
    pub name: String,
    pub description: String,
    pub enabled: bool,
    /// `"command"` or `"agent"`.
    pub task_kind: String,
    /// `"cron"`, `"interval"`, or `"once"`.
    pub schedule_kind: String,
    pub cron_expr: Option<String>,
    pub interval_secs: Option<i64>,
    pub once_at: Option<i64>,
    /// `"skip"` or `"run_once"`.
    pub missed_policy: String,
    pub project_id: Option<String>,
    pub cwd: Option<String>,
    pub command: Option<String>,
    pub shell: Option<String>,
    pub env: HashMap<String, String>,
    pub timeout_secs: i64,
    pub agent_kind: Option<String>,
    pub agent_prompt: Option<String>,
    pub agent_model: Option<String>,
    pub agent_effort: Option<String>,
    pub agent_permission_mode: Option<String>,
    /// `"new"` or `"reuse"`.
    pub session_mode: String,
    pub target_session_id: Option<String>,
    pub next_run_at: Option<i64>,
    pub last_run_at: Option<i64>,
    pub last_status: Option<String>,
    pub last_run_id: Option<String>,
    pub last_error: Option<String>,
    pub run_count: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledTaskRun {
    pub id: String,
    pub task_id: String,
    pub trigger_source: String,
    pub status: String,
    pub started_at: i64,
    pub finished_at: Option<i64>,
    pub duration_ms: Option<i64>,
    pub exit_code: Option<i32>,
    pub output: String,
    pub error: Option<String>,
    pub session_id: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskMutationInput {
    pub name: String,
    #[serde(default)]
    pub description: String,
    #[serde(default = "default_true")]
    pub enabled: bool,
    pub task_kind: String,
    pub schedule_kind: String,
    pub cron_expr: Option<String>,
    pub interval_secs: Option<i64>,
    pub once_at: Option<i64>,
    #[serde(default = "default_missed_policy")]
    pub missed_policy: String,
    pub project_id: Option<String>,
    pub cwd: Option<String>,
    pub command: Option<String>,
    pub shell: Option<String>,
    #[serde(default)]
    pub env: HashMap<String, String>,
    #[serde(default = "default_timeout_secs")]
    pub timeout_secs: i64,
    pub agent_kind: Option<String>,
    pub agent_prompt: Option<String>,
    pub agent_model: Option<String>,
    pub agent_effort: Option<String>,
    pub agent_permission_mode: Option<String>,
    #[serde(default = "default_session_mode")]
    pub session_mode: String,
    pub target_session_id: Option<String>,
}

fn default_true() -> bool { true }
fn default_missed_policy() -> String { "skip".to_string() }
fn default_timeout_secs() -> i64 { 300 }
fn default_session_mode() -> String { "new".to_string() }

fn opt_trimmed(raw: Option<&str>) -> Option<String> {
    raw.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

fn validate_task_input(input: &TaskMutationInput) -> Result<(), String> {
    if input.name.trim().is_empty() {
        return Err("Task name is required".to_string());
    }
    if !matches!(input.missed_policy.as_str(), "skip" | "run_once") {
        return Err(format!("Unsupported missed-run policy: {}", input.missed_policy));
    }
    validate_schedule(
        &input.schedule_kind,
        input.cron_expr.as_deref(),
        input.interval_secs,
        input.once_at,
    )?;
    match input.task_kind.as_str() {
        "command" => {
            if opt_trimmed(input.command.as_deref()).is_none() {
                return Err("Shell command is required for a command task".to_string());
            }
            if input.timeout_secs < 5 || input.timeout_secs > 86_400 {
                return Err("Timeout must be between 5 and 86400 seconds".to_string());
            }
        }
        "agent" => {
            let kind_str = opt_trimmed(input.agent_kind.as_deref())
                .ok_or_else(|| "Agent is required for an agent task".to_string())?;
            let kind = SessionKind::from_db(&kind_str);
            if !kind.supports_chat() {
                return Err(format!(
                    "Agent '{kind_str}' does not support scheduled chat sessions"
                ));
            }
            if opt_trimmed(input.agent_prompt.as_deref()).is_none() {
                return Err("Prompt is required for an agent task".to_string());
            }
            if !matches!(input.session_mode.as_str(), "new" | "reuse") {
                return Err(format!("Unsupported session mode: {}", input.session_mode));
            }
        }
        other => return Err(format!("Unsupported task kind: {other}")),
    }
    Ok(())
}

fn row_to_task(row: &Row<'_>) -> rusqlite::Result<ScheduledTask> {
    let env_json: Option<String> = row.get(14)?;
    let env: HashMap<String, String> = env_json
        .as_deref()
        .and_then(|s| serde_json::from_str(s).ok())
        .unwrap_or_default();
    Ok(ScheduledTask {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        enabled: row.get::<_, i64>(3)? != 0,
        task_kind: row.get(4)?,
        schedule_kind: row.get(5)?,
        cron_expr: row.get(6)?,
        interval_secs: row.get(7)?,
        once_at: row.get(8)?,
        missed_policy: row.get(9)?,
        project_id: row.get(10)?,
        cwd: row.get(11)?,
        command: row.get(12)?,
        shell: row.get(13)?,
        env,
        timeout_secs: row.get(15)?,
        agent_kind: row.get(16)?,
        agent_prompt: row.get(17)?,
        agent_model: row.get(18)?,
        agent_effort: row.get(19)?,
        agent_permission_mode: row.get(20)?,
        session_mode: row.get(21)?,
        target_session_id: row.get(22)?,
        next_run_at: row.get(23)?,
        last_run_at: row.get(24)?,
        last_status: row.get(25)?,
        last_run_id: row.get(26)?,
        last_error: row.get(27)?,
        run_count: row.get(28)?,
        created_at: row.get(29)?,
        updated_at: row.get(30)?,
    })
}

fn row_to_run(row: &Row<'_>) -> rusqlite::Result<ScheduledTaskRun> {
    Ok(ScheduledTaskRun {
        id: row.get(0)?,
        task_id: row.get(1)?,
        trigger_source: row.get(2)?,
        status: row.get(3)?,
        started_at: row.get(4)?,
        finished_at: row.get(5)?,
        duration_ms: row.get(6)?,
        exit_code: row.get(7)?,
        output: row.get(8)?,
        error: row.get(9)?,
        session_id: row.get(10)?,
    })
}

const TASK_COLS: &str = "id, name, description, enabled, task_kind, schedule_kind, cron_expr, \
    interval_secs, once_at, missed_policy, project_id, cwd, command, shell, env_json, \
    timeout_secs, agent_kind, agent_prompt, agent_model, agent_effort, agent_permission_mode, \
    session_mode, target_session_id, next_run_at, last_run_at, last_status, last_run_id, \
    last_error, run_count, created_at, updated_at";

const RUN_COLS: &str = "id, task_id, trigger_source, status, started_at, finished_at, \
    duration_ms, exit_code, output, error, session_id";

pub fn list_tasks(conn: &Connection) -> Result<Vec<ScheduledTask>, String> {
    let sql = format!("SELECT {TASK_COLS} FROM scheduled_tasks ORDER BY created_at DESC");
    let mut stmt = conn
        .prepare(&sql)
        .map_err(|e| format!("Failed preparing scheduled tasks query: {e}"))?;
    let rows = stmt
        .query_map([], row_to_task)
        .map_err(|e| format!("Failed listing scheduled tasks: {e}"))?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| format!("Failed reading scheduled tasks: {e}"))
}

pub fn get_task(conn: &Connection, id: &str) -> Result<Option<ScheduledTask>, String> {
    let sql = format!("SELECT {TASK_COLS} FROM scheduled_tasks WHERE id = ?1");
    conn.query_row(&sql, [id], row_to_task)
        .optional()
        .map_err(|e| format!("Failed reading scheduled task: {e}"))
}

/// Resolve a task by exact ID, unique ID prefix (>= 6 chars), or unique case-insensitive name.
pub fn resolve_task(conn: &Connection, target: &str) -> Result<ScheduledTask, String> {
    let key = target.trim();
    if key.is_empty() {
        return Err("Task identifier is required".to_string());
    }
    if let Some(exact) = get_task(conn, key)? {
        return Ok(exact);
    }
    let all = list_tasks(conn)?;
    if key.len() >= 6 {
        let prefix: Vec<_> = all.iter().filter(|t| t.id.starts_with(key)).collect();
        if prefix.len() == 1 {
            return Ok(prefix[0].clone());
        }
        if prefix.len() > 1 {
            return Err(format!("Task ID prefix '{key}' matches multiple tasks"));
        }
    }
    let lower = key.to_ascii_lowercase();
    let named: Vec<_> = all
        .iter()
        .filter(|t| t.name.to_ascii_lowercase() == lower)
        .collect();
    match named.len() {
        1 => Ok(named[0].clone()),
        0 => Err(format!("Scheduled task '{key}' not found")),
        _ => Err(format!("Multiple scheduled tasks are named '{key}'; specify the task ID")),
    }
}

pub fn create_task(conn: &Connection, input: &TaskMutationInput) -> Result<ScheduledTask, String> {
    validate_task_input(input)?;
    let now = now_unix();
    let id = Uuid::new_v4().to_string();
    let next_run_at = if input.enabled {
        compute_next_run(
            &input.schedule_kind,
            input.cron_expr.as_deref(),
            input.interval_secs,
            input.once_at,
            now,
        )?
    } else {
        None
    };
    let env_json = if input.env.is_empty() {
        None
    } else {
        Some(serde_json::to_string(&input.env).map_err(|e| e.to_string())?)
    };
    let normalized_agent = opt_trimmed(input.agent_kind.as_deref())
        .map(|k| SessionKind::from_db(&k).as_str().to_string());
    conn.execute(
        "INSERT INTO scheduled_tasks (
            id, name, description, enabled, task_kind, schedule_kind, cron_expr, interval_secs,
            once_at, missed_policy, project_id, cwd, command, shell, env_json, timeout_secs,
            agent_kind, agent_prompt, agent_model, agent_effort, agent_permission_mode,
            session_mode, target_session_id, next_run_at, created_at, updated_at
        ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8,
            ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
            ?17, ?18, ?19, ?20, ?21,
            ?22, ?23, ?24, ?25, ?25
        )",
        params![
            id,
            input.name.trim(),
            input.description.trim(),
            if input.enabled { 1i64 } else { 0i64 },
            input.task_kind,
            input.schedule_kind,
            opt_trimmed(input.cron_expr.as_deref()),
            input.interval_secs,
            input.once_at,
            input.missed_policy,
            opt_trimmed(input.project_id.as_deref()),
            opt_trimmed(input.cwd.as_deref()),
            opt_trimmed(input.command.as_deref()),
            opt_trimmed(input.shell.as_deref()),
            env_json,
            input.timeout_secs,
            normalized_agent,
            opt_trimmed(input.agent_prompt.as_deref()),
            opt_trimmed(input.agent_model.as_deref()),
            opt_trimmed(input.agent_effort.as_deref()),
            opt_trimmed(input.agent_permission_mode.as_deref()),
            input.session_mode,
            opt_trimmed(input.target_session_id.as_deref()),
            next_run_at,
            now,
        ],
    )
    .map_err(|e| format!("Failed creating scheduled task: {e}"))?;
    get_task(conn, &id)?.ok_or_else(|| "Created task could not be read back".to_string())
}

pub fn update_task(
    conn: &Connection,
    id: &str,
    input: &TaskMutationInput,
) -> Result<ScheduledTask, String> {
    let existing = get_task(conn, id)?.ok_or_else(|| format!("Scheduled task '{id}' not found"))?;
    validate_task_input(input)?;
    let now = now_unix();
    let next_run_at = if input.enabled {
        compute_next_run(
            &input.schedule_kind,
            input.cron_expr.as_deref(),
            input.interval_secs,
            input.once_at,
            now,
        )?
    } else {
        None
    };
    let env_json = if input.env.is_empty() {
        None
    } else {
        Some(serde_json::to_string(&input.env).map_err(|e| e.to_string())?)
    };
    let normalized_agent = opt_trimmed(input.agent_kind.as_deref())
        .map(|k| SessionKind::from_db(&k).as_str().to_string());
    // Preserve existing reused session ID unless the caller explicitly changes it or switches away.
    let target_session_id = if input.task_kind == "agent" && input.session_mode == "reuse" {
        opt_trimmed(input.target_session_id.as_deref()).or(existing.target_session_id)
    } else {
        None
    };
    conn.execute(
        "UPDATE scheduled_tasks SET
            name = ?2, description = ?3, enabled = ?4, task_kind = ?5, schedule_kind = ?6,
            cron_expr = ?7, interval_secs = ?8, once_at = ?9, missed_policy = ?10,
            project_id = ?11, cwd = ?12, command = ?13, shell = ?14, env_json = ?15,
            timeout_secs = ?16, agent_kind = ?17, agent_prompt = ?18, agent_model = ?19,
            agent_effort = ?20, agent_permission_mode = ?21, session_mode = ?22,
            target_session_id = ?23, next_run_at = ?24, updated_at = ?25
         WHERE id = ?1",
        params![
            id,
            input.name.trim(),
            input.description.trim(),
            if input.enabled { 1i64 } else { 0i64 },
            input.task_kind,
            input.schedule_kind,
            opt_trimmed(input.cron_expr.as_deref()),
            input.interval_secs,
            input.once_at,
            input.missed_policy,
            opt_trimmed(input.project_id.as_deref()),
            opt_trimmed(input.cwd.as_deref()),
            opt_trimmed(input.command.as_deref()),
            opt_trimmed(input.shell.as_deref()),
            env_json,
            input.timeout_secs,
            normalized_agent,
            opt_trimmed(input.agent_prompt.as_deref()),
            opt_trimmed(input.agent_model.as_deref()),
            opt_trimmed(input.agent_effort.as_deref()),
            opt_trimmed(input.agent_permission_mode.as_deref()),
            input.session_mode,
            target_session_id,
            next_run_at,
            now,
        ],
    )
    .map_err(|e| format!("Failed updating scheduled task: {e}"))?;
    get_task(conn, id)?.ok_or_else(|| "Updated task could not be read back".to_string())
}

pub fn set_enabled(conn: &Connection, id: &str, enabled: bool) -> Result<ScheduledTask, String> {
    let task = get_task(conn, id)?.ok_or_else(|| format!("Scheduled task '{id}' not found"))?;
    let now = now_unix();
    let next_run_at = if enabled {
        compute_next_run(
            &task.schedule_kind,
            task.cron_expr.as_deref(),
            task.interval_secs,
            task.once_at,
            now,
        )?
    } else {
        None
    };
    conn.execute(
        "UPDATE scheduled_tasks SET enabled = ?2, next_run_at = ?3, updated_at = ?4 WHERE id = ?1",
        params![id, if enabled { 1i64 } else { 0i64 }, next_run_at, now],
    )
    .map_err(|e| format!("Failed toggling scheduled task: {e}"))?;
    get_task(conn, id)?.ok_or_else(|| "Updated task could not be read back".to_string())
}

pub fn delete_task(conn: &Connection, id: &str) -> Result<(), String> {
    let affected = conn
        .execute("DELETE FROM scheduled_tasks WHERE id = ?1", [id])
        .map_err(|e| format!("Failed deleting scheduled task: {e}"))?;
    if affected == 0 {
        return Err(format!("Scheduled task '{id}' not found"));
    }
    Ok(())
}

pub fn update_next_run(
    conn: &Connection,
    id: &str,
    next_run_at: Option<i64>,
    disable_if_none: bool,
) -> Result<(), String> {
    let now = now_unix();
    if disable_if_none && next_run_at.is_none() {
        conn.execute(
            "UPDATE scheduled_tasks SET next_run_at = NULL, enabled = 0, updated_at = ?2 WHERE id = ?1",
            params![id, now],
        )
        .map_err(|e| format!("Failed updating task next run: {e}"))?;
    } else {
        conn.execute(
            "UPDATE scheduled_tasks SET next_run_at = ?2, updated_at = ?3 WHERE id = ?1",
            params![id, next_run_at, now],
        )
        .map_err(|e| format!("Failed updating task next run: {e}"))?;
    }
    Ok(())
}

pub fn set_target_session_id(
    conn: &Connection,
    task_id: &str,
    session_id: &str,
) -> Result<(), String> {
    conn.execute(
        "UPDATE scheduled_tasks SET target_session_id = ?2, updated_at = ?3 WHERE id = ?1",
        params![task_id, session_id, now_unix()],
    )
    .map_err(|e| format!("Failed saving reused session ID: {e}"))?;
    Ok(())
}

pub fn insert_run(
    conn: &Connection,
    task_id: &str,
    trigger_source: &str,
    session_id: Option<&str>,
) -> Result<ScheduledTaskRun, String> {
    let id = Uuid::new_v4().to_string();
    let now = now_unix();
    conn.execute(
        "INSERT INTO scheduled_task_runs (id, task_id, trigger_source, status, started_at, session_id)
         VALUES (?1, ?2, ?3, 'running', ?4, ?5)",
        params![id, task_id, trigger_source, now, session_id],
    )
    .map_err(|e| format!("Failed inserting scheduled task run: {e}"))?;
    conn.execute(
        "UPDATE scheduled_tasks SET last_run_at = ?2, last_status = 'running', last_run_id = ?3,
         last_error = NULL, run_count = run_count + 1, updated_at = ?2 WHERE id = ?1",
        params![task_id, now, id],
    )
    .map_err(|e| format!("Failed updating scheduled task run state: {e}"))?;
    get_run(conn, &id)?.ok_or_else(|| "Created run could not be read back".to_string())
}

pub fn attach_run_session(conn: &Connection, run_id: &str, session_id: &str) -> Result<(), String> {
    conn.execute(
        "UPDATE scheduled_task_runs SET session_id = ?2 WHERE id = ?1",
        params![run_id, session_id],
    )
    .map_err(|e| format!("Failed attaching session to run: {e}"))?;
    Ok(())
}

pub fn finish_run(
    conn: &Connection,
    run_id: &str,
    task_id: &str,
    status: &str,
    exit_code: Option<i32>,
    output: &str,
    error: Option<&str>,
) -> Result<(), String> {
    let now = now_unix();
    let started: i64 = conn
        .query_row(
            "SELECT started_at FROM scheduled_task_runs WHERE id = ?1",
            [run_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| format!("Failed reading run start time: {e}"))?
        .unwrap_or(now);
    let duration_ms = ((now - started).max(0)) * 1000;
    let clipped = truncate_utf8(output, MAX_RUN_OUTPUT_BYTES);
    conn.execute(
        "UPDATE scheduled_task_runs SET status = ?2, finished_at = ?3, duration_ms = ?4,
         exit_code = ?5, output = ?6, error = ?7 WHERE id = ?1",
        params![run_id, status, now, duration_ms, exit_code, clipped, error],
    )
    .map_err(|e| format!("Failed finishing scheduled task run: {e}"))?;
    conn.execute(
        "UPDATE scheduled_tasks SET last_status = ?2, last_error = ?3, updated_at = ?4
         WHERE id = ?1 AND (last_run_id = ?5 OR last_run_id IS NULL)",
        params![task_id, status, error, now, run_id],
    )
    .map_err(|e| format!("Failed updating task final status: {e}"))?;
    // Prune older runs beyond MAX_RUNS_PER_TASK.
    let _ = conn.execute(
        "DELETE FROM scheduled_task_runs WHERE task_id = ?1 AND id NOT IN (
            SELECT id FROM scheduled_task_runs WHERE task_id = ?1 ORDER BY started_at DESC LIMIT ?2
        )",
        params![task_id, MAX_RUNS_PER_TASK],
    );
    Ok(())
}

pub fn mark_stale_running_runs(conn: &Connection) -> Result<usize, String> {
    let now = now_unix();
    let count = conn
        .execute(
            "UPDATE scheduled_task_runs
             SET status = 'cancelled', finished_at = ?1, error = 'Interrupted by application restart'
             WHERE status = 'running'",
            [now],
        )
        .map_err(|e| format!("Failed marking stale runs: {e}"))?;
    if count > 0 {
        let _ = conn.execute(
            "UPDATE scheduled_tasks
             SET last_status = 'cancelled', last_error = 'Interrupted by application restart', updated_at = ?1
             WHERE last_status = 'running'",
            [now],
        );
    }
    Ok(count)
}

pub fn get_run(conn: &Connection, id: &str) -> Result<Option<ScheduledTaskRun>, String> {
    let sql = format!("SELECT {RUN_COLS} FROM scheduled_task_runs WHERE id = ?1");
    conn.query_row(&sql, [id], row_to_run)
        .optional()
        .map_err(|e| format!("Failed reading scheduled task run: {e}"))
}

pub fn list_runs(
    conn: &Connection,
    task_id: Option<&str>,
    limit: i64,
) -> Result<Vec<ScheduledTaskRun>, String> {
    let cap = limit.clamp(1, 200);
    if let Some(tid) = task_id {
        let sql = format!(
            "SELECT {RUN_COLS} FROM scheduled_task_runs WHERE task_id = ?1 ORDER BY started_at DESC LIMIT ?2"
        );
        let mut stmt = conn
            .prepare(&sql)
            .map_err(|e| format!("Failed preparing task runs query: {e}"))?;
        let rows = stmt
            .query_map(params![tid, cap], row_to_run)
            .map_err(|e| format!("Failed listing task runs: {e}"))?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| format!("Failed reading task runs: {e}"))
    } else {
        let sql = format!(
            "SELECT {RUN_COLS} FROM scheduled_task_runs ORDER BY started_at DESC LIMIT ?1"
        );
        let mut stmt = conn
            .prepare(&sql)
            .map_err(|e| format!("Failed preparing recent runs query: {e}"))?;
        let rows = stmt
            .query_map([cap], row_to_run)
            .map_err(|e| format!("Failed listing recent runs: {e}"))?;
        rows.collect::<rusqlite::Result<Vec<_>>>()
            .map_err(|e| format!("Failed reading recent runs: {e}"))
    }
}

pub fn list_due_tasks(conn: &Connection, now: i64) -> Result<Vec<ScheduledTask>, String> {
    let sql = format!(
        "SELECT {TASK_COLS} FROM scheduled_tasks WHERE enabled = 1 AND next_run_at IS NOT NULL AND next_run_at <= ?1 ORDER BY next_run_at ASC"
    );
    let mut stmt = conn
        .prepare(&sql)
        .map_err(|e| format!("Failed preparing due tasks query: {e}"))?;
    let rows = stmt
        .query_map([now], row_to_task)
        .map_err(|e| format!("Failed querying due tasks: {e}"))?;
    rows.collect::<rusqlite::Result<Vec<_>>>()
        .map_err(|e| format!("Failed reading due tasks: {e}"))
}

fn truncate_utf8(s: &str, max_bytes: usize) -> &str {
    if s.len() <= max_bytes {
        return s;
    }
    let mut idx = max_bytes;
    while idx > 0 && !s.is_char_boundary(idx) {
        idx -= 1;
    }
    &s[..idx]
}
