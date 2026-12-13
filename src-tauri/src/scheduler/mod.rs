//! Built-in wall-clock scheduled task engine supporting both regular shell commands and
//! native Chat-engine agent tasks (Antigravity, Claude, Codex, and all chat-capable agents).

pub mod cli;
pub mod cron;
pub mod runner;
pub mod store;

use rusqlite::Connection;
use serde_json::{json, Value};

use crate::host::AppCtx;

/// Global event emitted whenever scheduled tasks or execution runs change.
pub const CHANGED_EVENT: &str = "scheduler://changed";

/// Initialize the scheduler tables inside the main SQLite database.
pub fn init(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(include_str!("schema.sql"))
        .map_err(|e| format!("Failed initializing scheduler schema: {e}"))
}

/// Start the background wall-clock scheduler loop.
pub fn start(app: AppCtx) {
    runner::start(app);
}

/// Notify the scheduler that a native Chat session has finished its current turn.
pub fn on_session_turn_ended(
    app: &AppCtx,
    session_id: &str,
    turn_status: &str,
    final_text: &str,
) {
    runner::on_session_turn_ended(app, session_id, turn_status, final_text);
}

/// Unified IPC dispatcher for `scheduler_*` commands (used by both desktop and browser/remote clients).
pub fn dispatch(app: &AppCtx, cmd: &str, args: &Value) -> Result<Value, String> {
    match cmd {
        "scheduler_list" => {
            let tasks = {
                let conn = app.db().conn.lock().unwrap();
                store::list_tasks(&conn)?
            };
            serde_json::to_value(tasks).map_err(|e| e.to_string())
        }
        "scheduler_get" => {
            let id = req_str(args, "id")?;
            let (task, runs) = {
                let conn = app.db().conn.lock().unwrap();
                let task = store::get_task(&conn, &id)?
                    .ok_or_else(|| format!("Scheduled task '{id}' not found"))?;
                let runs = store::list_runs(&conn, Some(&id), 50)?;
                (task, runs)
            };
            Ok(json!({ "task": task, "runs": runs }))
        }
        "scheduler_create" => {
            let input: store::TaskMutationInput = serde_json::from_value(
                args.get("input")
                    .cloned()
                    .unwrap_or_else(|| args.clone()),
            )
            .map_err(|e| format!("Invalid scheduled task input: {e}"))?;
            let created = {
                let conn = app.db().conn.lock().unwrap();
                store::create_task(&conn, &input)?
            };
            runner::notify_wakeup();
            runner::emit_changed(app, Some(&created.id));
            serde_json::to_value(created).map_err(|e| e.to_string())
        }
        "scheduler_update" => {
            let id = req_str(args, "id")?;
            let input: store::TaskMutationInput = serde_json::from_value(
                args.get("input")
                    .cloned()
                    .ok_or("Missing input")?,
            )
            .map_err(|e| format!("Invalid scheduled task input: {e}"))?;
            let updated = {
                let conn = app.db().conn.lock().unwrap();
                store::update_task(&conn, &id, &input)?
            };
            runner::notify_wakeup();
            runner::emit_changed(app, Some(&updated.id));
            serde_json::to_value(updated).map_err(|e| e.to_string())
        }
        "scheduler_toggle" => {
            let id = req_str(args, "id")?;
            let enabled = args
                .get("enabled")
                .and_then(Value::as_bool)
                .ok_or("Missing enabled flag")?;
            let updated = {
                let conn = app.db().conn.lock().unwrap();
                store::set_enabled(&conn, &id, enabled)?
            };
            runner::notify_wakeup();
            runner::emit_changed(app, Some(&updated.id));
            serde_json::to_value(updated).map_err(|e| e.to_string())
        }
        "scheduler_delete" => {
            let id = req_str(args, "id")?;
            {
                let conn = app.db().conn.lock().unwrap();
                store::delete_task(&conn, &id)?;
            }
            runner::notify_wakeup();
            runner::emit_changed(app, Some(&id));
            Ok(json!({ "ok": true }))
        }
        "scheduler_run_now" => {
            let id = req_str(args, "id")?;
            let run = runner::run_task_now(app, &id, "manual")?;
            serde_json::to_value(run).map_err(|e| e.to_string())
        }
        "scheduler_cancel_run" => {
            let run_id = req_str(args, "runId")?;
            runner::cancel_run(app, &run_id)?;
            Ok(json!({ "ok": true }))
        }
        "scheduler_runs" => {
            let task_id = args
                .get("taskId")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty());
            let limit = args.get("limit").and_then(Value::as_i64).unwrap_or(50);
            let runs = {
                let conn = app.db().conn.lock().unwrap();
                store::list_runs(&conn, task_id, limit)?
            };
            serde_json::to_value(runs).map_err(|e| e.to_string())
        }
        "scheduler_preview_cron" => {
            let expr = req_str(args, "expr")?;
            let count = args
                .get("count")
                .and_then(Value::as_u64)
                .unwrap_or(5)
                .clamp(1, 20) as usize;
            let parsed = cron::CronSchedule::parse(&expr)?;
            let next_runs = parsed.preview(cron::now_unix(), count);
            Ok(json!({ "valid": true, "nextRuns": next_runs }))
        }
        other => Err(format!("Unknown scheduler command: {other}")),
    }
}

fn req_str(args: &Value, key: &str) -> Result<String, String> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .ok_or_else(|| format!("Missing required parameter: {key}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_conn() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        init(&conn).unwrap();
        conn
    }

    #[test]
    fn crud_supports_command_and_antigravity_agent_tasks() {
        let conn = test_conn();
        let cmd_task = store::create_task(
            &conn,
            &store::TaskMutationInput {
                name: "Disk Check".into(),
                description: "Monitor free space".into(),
                enabled: true,
                task_kind: "command".into(),
                schedule_kind: "cron".into(),
                cron_expr: Some("*/15 * * * *".into()),
                interval_secs: None,
                once_at: None,
                missed_policy: "skip".into(),
                project_id: None,
                cwd: Some("/tmp".into()),
                command: Some("df -h".into()),
                shell: None,
                env: Default::default(),
                timeout_secs: 60,
                agent_kind: None,
                agent_prompt: None,
                agent_model: None,
                agent_effort: None,
                agent_permission_mode: None,
                session_mode: "new".into(),
                target_session_id: None,
            },
        )
        .unwrap();
        assert!(cmd_task.next_run_at.is_some());
        assert_eq!(cmd_task.task_kind, "command");

        let agy_task = store::create_task(
            &conn,
            &store::TaskMutationInput {
                name: "Nightly Audit".into(),
                description: "Antigravity review".into(),
                enabled: true,
                task_kind: "agent".into(),
                schedule_kind: "interval".into(),
                cron_expr: None,
                interval_secs: Some(3600),
                once_at: None,
                missed_policy: "run_once".into(),
                project_id: None,
                cwd: None,
                command: None,
                shell: None,
                env: Default::default(),
                timeout_secs: 300,
                agent_kind: Some("antigravity".into()),
                agent_prompt: Some("Review recent git commits".into()),
                agent_model: Some("neon".into()),
                agent_effort: Some("high".into()),
                agent_permission_mode: Some("bypassPermissions".into()),
                session_mode: "reuse".into(),
                target_session_id: None,
            },
        )
        .unwrap();
        assert_eq!(agy_task.agent_kind.as_deref(), Some("antigravity"));
        assert_eq!(agy_task.session_mode, "reuse");

        let run = store::insert_run(&conn, &agy_task.id, "manual", Some("sess-1")).unwrap();
        store::finish_run(&conn, &run.id, &agy_task.id, "success", None, "All clear", None).unwrap();

        let runs = store::list_runs(&conn, Some(&agy_task.id), 10).unwrap();
        assert_eq!(runs.len(), 1);
        assert_eq!(runs[0].status, "success");
        assert_eq!(runs[0].session_id.as_deref(), Some("sess-1"));
        assert_eq!(runs[0].output, "All clear");

        let disabled = store::set_enabled(&conn, &agy_task.id, false).unwrap();
        assert!(!disabled.enabled);
        assert!(disabled.next_run_at.is_none());

        store::delete_task(&conn, &cmd_task.id).unwrap();
        assert_eq!(store::list_tasks(&conn).unwrap().len(), 1);
    }
}
