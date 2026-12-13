//! Wall-clock background scheduler loop, shell command runner, and native Chat agent runner.

use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};

use serde_json::json;

use crate::host::AppCtx;
use crate::models::SessionKind;

use super::cron::{compute_next_run, now_unix};
use super::store::{self, ScheduledTask, ScheduledTaskRun, MAX_RUN_OUTPUT_BYTES};
use super::CHANGED_EVENT;

/// How often the wall-clock loop wakes up to check due tasks (handles laptop sleep/wake).
const TICK_INTERVAL: Duration = Duration::from_secs(5);

struct ActiveAgentRun {
    run_id: String,
    task_id: String,
}

#[derive(Default)]
struct RuntimeState {
    /// Currently running task IDs to prevent overlapping runs of the same task.
    running_tasks: HashSet<String>,
    /// Active command run cancellation flags keyed by run ID.
    command_cancels: HashMap<String, Arc<AtomicBool>>,
    /// Active agent runs keyed by session ID (a session may serve reused runs sequentially).
    agent_runs_by_session: HashMap<String, ActiveAgentRun>,
    /// Reverse index from run ID -> session ID for cancelling agent runs.
    agent_session_by_run: HashMap<String, String>,
    started: bool,
}

struct Wakeup {
    lock: Mutex<u64>,
    cv: Condvar,
}

static STATE: OnceLock<Mutex<RuntimeState>> = OnceLock::new();
static WAKEUP: OnceLock<Wakeup> = OnceLock::new();

fn state() -> &'static Mutex<RuntimeState> {
    STATE.get_or_init(|| Mutex::new(RuntimeState::default()))
}

fn wakeup() -> &'static Wakeup {
    WAKEUP.get_or_init(|| Wakeup {
        lock: Mutex::new(0),
        cv: Condvar::new(),
    })
}

/// Wake the scheduler thread immediately after any task mutation.
pub fn notify_wakeup() {
    let w = wakeup();
    if let Ok(mut seq) = w.lock.lock() {
        *seq = seq.wrapping_add(1);
        w.cv.notify_all();
    }
}

/// Start the background wall-clock scheduler thread (idempotent per process).
pub fn start(app: AppCtx) {
    {
        let mut st = state().lock().unwrap();
        if st.started {
            return;
        }
        st.started = true;
    }

    // Clean up runs interrupted by a previous crash/restart and reconcile overdue schedules.
    reconcile_on_startup(&app);

    let _ = std::thread::Builder::new()
        .name("vlx-scheduler".to_string())
        .spawn(move || loop {
            tick(&app);
            let w = wakeup();
            let guard = w.lock.lock().unwrap();
            let _ = w.cv.wait_timeout(guard, TICK_INTERVAL);
        });
}

fn reconcile_on_startup(app: &AppCtx) {
    let mut catchup_tasks: Vec<ScheduledTask> = Vec::new();
    let mut changed = false;
    {
        let Ok(conn) = app.db().conn.lock() else {
            return;
        };
        if let Ok(n) = store::mark_stale_running_runs(&conn) {
            if n > 0 {
                changed = true;
            }
        }
        let now = now_unix();
        if let Ok(due) = store::list_due_tasks(&conn, now) {
            for task in due {
                let next = compute_next_run(
                    &task.schedule_kind,
                    task.cron_expr.as_deref(),
                    task.interval_secs,
                    task.once_at,
                    now,
                )
                .ok()
                .flatten();
                let disable_if_none = task.schedule_kind == "once";
                let _ = store::update_next_run(&conn, &task.id, next, disable_if_none);
                changed = true;
                if task.missed_policy == "run_once" {
                    catchup_tasks.push(task);
                }
            }
        }
    }
    if changed {
        emit_changed(app, None);
    }
    for task in catchup_tasks {
        let _ = trigger_task(app.clone(), task, "catchup");
    }
}

fn tick(app: &AppCtx) {
    let now = now_unix();
    let due_tasks: Vec<ScheduledTask> = {
        let Ok(conn) = app.db().conn.lock() else {
            return;
        };
        let Ok(due) = store::list_due_tasks(&conn, now) else {
            return;
        };
        if due.is_empty() {
            return;
        }
        let mut to_run = Vec::new();
        for task in due {
            let next = compute_next_run(
                &task.schedule_kind,
                task.cron_expr.as_deref(),
                task.interval_secs,
                task.once_at,
                now,
            )
            .ok()
            .flatten();
            let disable_if_none = task.schedule_kind == "once";
            let _ = store::update_next_run(&conn, &task.id, next, disable_if_none);
            to_run.push(task);
        }
        to_run
    };

    for task in due_tasks {
        let _ = trigger_task(app.clone(), task, "schedule");
    }
}

/// Manually or programmatically trigger a task immediately.
pub fn run_task_now(
    app: &AppCtx,
    task_id: &str,
    source: &str,
) -> Result<ScheduledTaskRun, String> {
    let task = {
        let conn = app.db().conn.lock().unwrap();
        store::get_task(&conn, task_id)?
            .ok_or_else(|| format!("Scheduled task '{task_id}' not found"))?
    };
    trigger_task(app.clone(), task, source)
}

/// Cancel an in-progress run (either a shell command process tree or an active Chat turn).
pub fn cancel_run(app: &AppCtx, run_id: &str) -> Result<(), String> {
    let (cmd_flag, agent_session) = {
        let st = state().lock().unwrap();
        (
            st.command_cancels.get(run_id).cloned(),
            st.agent_session_by_run.get(run_id).cloned(),
        )
    };
    if let Some(flag) = cmd_flag {
        flag.store(true, Ordering::SeqCst);
        return Ok(());
    }
    if let Some(sid) = agent_session {
        let _ = app.chat().interrupt(app, &sid);
        // Finalize immediately if the agent process had already exited without a turn callback.
        if !app.chat().is_alive(&sid) {
            on_session_turn_ended(app, &sid, "cancelled", "");
        }
        return Ok(());
    }
    // Fallback: if DB still thinks it is running, mark cancelled.
    let mut task_id_opt = None;
    {
        let conn = app.db().conn.lock().unwrap();
        if let Some(run) = store::get_run(&conn, run_id)? {
            if run.status == "running" {
                store::finish_run(
                    &conn,
                    run_id,
                    &run.task_id,
                    "cancelled",
                    None,
                    &run.output,
                    Some("Cancelled by user"),
                )?;
                task_id_opt = Some(run.task_id);
            }
        }
    }
    if let Some(tid) = task_id_opt {
        state().lock().unwrap().running_tasks.remove(&tid);
        emit_changed(app, Some(&tid));
    }
    Ok(())
}

/// Called by `agent/chat/engine.rs` whenever a Chat session finishes a turn.
pub fn on_session_turn_ended(
    app: &AppCtx,
    session_id: &str,
    turn_status: &str,
    final_text: &str,
) {
    let active = {
        let mut st = state().lock().unwrap();
        let entry = st.agent_runs_by_session.remove(session_id);
        if let Some(ref e) = entry {
            st.agent_session_by_run.remove(&e.run_id);
            st.running_tasks.remove(&e.task_id);
        }
        entry
    };
    let Some(active) = active else {
        return;
    };
    let (status, err) = match turn_status {
        "success" => ("success", None),
        "cancelled" => ("cancelled", Some("Interrupted")),
        other => ("error", Some(other)),
    };
    if let Ok(conn) = app.db().conn.lock() {
        let _ = store::finish_run(
            &conn,
            &active.run_id,
            &active.task_id,
            status,
            None,
            final_text,
            err,
        );
    }
    emit_changed(app, Some(&active.task_id));
}

fn trigger_task(
    app: AppCtx,
    task: ScheduledTask,
    source: &str,
) -> Result<ScheduledTaskRun, String> {
    {
        let mut st = state().lock().unwrap();
        if !st.running_tasks.insert(task.id.clone()) {
            return Err(format!("Task '{}' is already running", task.name));
        }
    }

    let run = {
        let conn = app.db().conn.lock().unwrap();
        match store::insert_run(&conn, &task.id, source, None) {
            Ok(r) => r,
            Err(e) => {
                state().lock().unwrap().running_tasks.remove(&task.id);
                return Err(e);
            }
        }
    };
    emit_changed(&app, Some(&task.id));

    match task.task_kind.as_str() {
        "command" => {
            let cancel = Arc::new(AtomicBool::new(false));
            {
                let mut st = state().lock().unwrap();
                st.command_cancels.insert(run.id.clone(), cancel.clone());
            }
            let app_clone = app.clone();
            let task_clone = task.clone();
            let run_clone = run.clone();
            let _ = std::thread::Builder::new()
                .name(format!("vlx-cron-cmd-{}", &run.id[..8.min(run.id.len())]))
                .spawn(move || {
                    execute_command_run(app_clone, task_clone, run_clone, cancel);
                });
            Ok(run)
        }
        "agent" => {
            let app_clone = app.clone();
            let task_clone = task.clone();
            let run_clone = run.clone();
            let _ = std::thread::Builder::new()
                .name(format!("vlx-cron-agent-{}", &run.id[..8.min(run.id.len())]))
                .spawn(move || {
                    execute_agent_run(app_clone, task_clone, run_clone);
                });
            Ok(run)
        }
        other => {
            finish_with_error(&app, &task.id, &run.id, &format!("Unsupported task kind: {other}"));
            Err(format!("Unsupported task kind: {other}"))
        }
    }
}

fn resolve_task_cwd(app: &AppCtx, task: &ScheduledTask) -> Option<String> {
    if let Some(dir) = task.cwd.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        return crate::host::spawn_dir(Some(dir));
    }
    if let Some(pid) = task.project_id.as_deref() {
        if let Ok(conn) = app.db().conn.lock() {
            if let Ok(Some(root)) = crate::db::repo::get_project_root(&conn, pid) {
                if !root.trim().is_empty() {
                    return crate::host::spawn_dir(Some(&root));
                }
            }
        }
    }
    crate::host::spawn_dir(None)
}

fn execute_command_run(
    app: AppCtx,
    task: ScheduledTask,
    run: ScheduledTaskRun,
    cancel: Arc<AtomicBool>,
) {
    let command_text = task.command.as_deref().unwrap_or("").trim().to_string();
    let cwd = resolve_task_cwd(&app, &task);
    let shell_path = task
        .shell
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| {
            crate::pty::manager::default_shell(
                SessionKind::Terminal,
                app.data_dir().ok().as_deref(),
            )
        });

    let mut cmd = build_shell_command(&shell_path, &command_text);
    if let Some(dir) = cwd.as_deref() {
        cmd.current_dir(dir);
    }
    for (k, v) in &task.env {
        if !k.trim().is_empty() {
            cmd.env(k, v);
        }
    }
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        cmd.process_group(0);
    }

    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            cleanup_command_state(&task.id, &run.id);
            finish_with_error(&app, &task.id, &run.id, &format!("Failed to start command: {e}"));
            return;
        }
    };

    let stdout_handle = child.stdout.take().map(spawn_pipe_reader);
    let stderr_handle = child.stderr.take().map(spawn_pipe_reader);

    let timeout = Duration::from_secs(task.timeout_secs.clamp(5, 86_400) as u64);
    let started = Instant::now();
    let mut timed_out = false;
    let mut cancelled = false;
    let mut exit_code: Option<i32> = None;

    loop {
        if cancel.load(Ordering::SeqCst) {
            cancelled = true;
            crate::host::kill_process_tree(&mut child);
            let _ = child.wait();
            break;
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                exit_code = status.code();
                break;
            }
            Ok(None) => {
                if started.elapsed() >= timeout {
                    timed_out = true;
                    crate::host::kill_process_tree(&mut child);
                    let _ = child.wait();
                    break;
                }
                std::thread::sleep(Duration::from_millis(100));
            }
            Err(_) => {
                break;
            }
        }
    }

    let stdout = stdout_handle
        .and_then(|h| h.join().ok())
        .unwrap_or_default();
    let stderr = stderr_handle
        .and_then(|h| h.join().ok())
        .unwrap_or_default();

    let combined = if stderr.is_empty() {
        stdout
    } else if stdout.is_empty() {
        stderr
    } else {
        format!("{stdout}\n--- stderr ---\n{stderr}")
    };

    let (status, error): (&str, Option<String>) = if cancelled {
        ("cancelled", Some("Cancelled by user".to_string()))
    } else if timed_out {
        (
            "timeout",
            Some(format!("Timed out after {}s", task.timeout_secs)),
        )
    } else if exit_code == Some(0) {
        ("success", None)
    } else {
        (
            "error",
            Some(match exit_code {
                Some(code) => format!("Exited with status code {code}"),
                None => "Process terminated abnormally".to_string(),
            }),
        )
    };

    cleanup_command_state(&task.id, &run.id);
    if let Ok(conn) = app.db().conn.lock() {
        let _ = store::finish_run(
            &conn,
            &run.id,
            &task.id,
            status,
            exit_code,
            &combined,
            error.as_deref(),
        );
    }
    emit_changed(&app, Some(&task.id));
}

fn cleanup_command_state(task_id: &str, run_id: &str) {
    let mut st = state().lock().unwrap();
    st.command_cancels.remove(run_id);
    st.running_tasks.remove(task_id);
}

fn execute_agent_run(app: AppCtx, task: ScheduledTask, run: ScheduledTaskRun) {
    let kind_str = task.agent_kind.as_deref().unwrap_or("claude");
    let kind = SessionKind::from_db(kind_str);
    if !kind.supports_chat() {
        finish_with_error(
            &app,
            &task.id,
            &run.id,
            &format!("Agent '{kind_str}' does not support chat sessions"),
        );
        return;
    }
    let prompt = task.agent_prompt.as_deref().unwrap_or("").trim().to_string();
    if prompt.is_empty() {
        finish_with_error(&app, &task.id, &run.id, "Agent prompt is empty");
        return;
    }

    let cwd = resolve_task_cwd(&app, &task);
    let session_id = match resolve_or_create_agent_session(&app, &task, kind, cwd.as_deref()) {
        Ok(sid) => sid,
        Err(err) => {
            finish_with_error(&app, &task.id, &run.id, &err);
            return;
        }
    };

    if let Ok(conn) = app.db().conn.lock() {
        let _ = store::attach_run_session(&conn, &run.id, &session_id);
    }

    // Register active tracking BEFORE dispatching the turn so fast completions are never missed.
    {
        let mut st = state().lock().unwrap();
        st.agent_runs_by_session.insert(
            session_id.clone(),
            ActiveAgentRun {
                run_id: run.id.clone(),
                task_id: task.id.clone(),
            },
        );
        st.agent_session_by_run
            .insert(run.id.clone(), session_id.clone());
    }
    emit_changed(&app, Some(&task.id));

    if !app.chat().is_alive(&session_id) {
        if let Err(err) = crate::command_core::chat_start(
            &app,
            &session_id,
            task.agent_model.as_deref(),
            task.agent_effort.as_deref(),
            false,
        ) {
            unregister_agent_run(&session_id, &run.id, &task.id);
            finish_with_error(&app, &task.id, &run.id, &err);
            return;
        }
    }

    if let Err(err) = app.chat().send_identified(
        &app,
        &session_id,
        &prompt,
        vec![],
        "queue",
        Some(&run.id),
    ) {
        unregister_agent_run(&session_id, &run.id, &task.id);
        finish_with_error(&app, &task.id, &run.id, &err);
    }
}

fn unregister_agent_run(session_id: &str, run_id: &str, task_id: &str) {
    let mut st = state().lock().unwrap();
    st.agent_runs_by_session.remove(session_id);
    st.agent_session_by_run.remove(run_id);
    st.running_tasks.remove(task_id);
}

fn resolve_or_create_agent_session(
    app: &AppCtx,
    task: &ScheduledTask,
    kind: SessionKind,
    cwd: Option<&str>,
) -> Result<String, String> {
    if task.session_mode == "reuse" {
        if let Some(existing_id) = task.target_session_id.as_deref() {
            let reusable = {
                let conn = app.db().conn.lock().unwrap();
                crate::db::repo::get_session(&conn, existing_id)?
                    .filter(|s| s.archived_at.is_none() && s.engine == "chat" && s.kind == kind)
            };
            if let Some(sess) = reusable {
                return Ok(sess.id);
            }
        }
    }

    let project_id = task
        .project_id
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(crate::db::system_collections::TASKS);
    let session_name = if task.session_mode == "reuse" {
        format!("[Schedule] {}", task.name)
    } else {
        format!("[Schedule] {} #{}", task.name, task.run_count)
    };

    let session = {
        let conn = app.db().conn.lock().unwrap();
        crate::db::repo::create_session_full(
            &conn,
            project_id,
            None,
            &session_name,
            kind,
            None,
            cwd,
            None,
            None,
            None,
            None,
            task.agent_permission_mode.as_deref(),
            None,
            None,
            None,
            Some("chat"),
        )?
    };

    if task.agent_model.is_some() || task.agent_effort.is_some() {
        let selection = crate::agent::session_settings::Selection {
            model: task.agent_model.clone(),
            effort: task.agent_effort.clone(),
        };
        let _ = crate::agent::session_settings::persist(app, &session, &selection);
    }

    if task.session_mode == "reuse" {
        if let Ok(conn) = app.db().conn.lock() {
            let _ = store::set_target_session_id(&conn, &task.id, &session.id);
        }
    }

    app.emit(crate::host::TREE_CHANGED, ());
    Ok(session.id)
}

fn finish_with_error(app: &AppCtx, task_id: &str, run_id: &str, err: &str) {
    state().lock().unwrap().running_tasks.remove(task_id);
    if let Ok(conn) = app.db().conn.lock() {
        let _ = store::finish_run(&conn, run_id, task_id, "error", None, "", Some(err));
    }
    emit_changed(app, Some(task_id));
}

fn build_shell_command(shell_path: &str, command_text: &str) -> std::process::Command {
    #[cfg(windows)]
    {
        let lower = shell_path.to_ascii_lowercase();
        if lower.ends_with("cmd.exe") || lower == "cmd" {
            let mut cmd = crate::host::command(shell_path);
            cmd.args(["/C", command_text]);
            return cmd;
        }
        if lower.contains("powershell") || lower.ends_with("pwsh.exe") || lower == "pwsh" {
            let mut cmd = crate::host::command(shell_path);
            cmd.args(["-NoProfile", "-Command", command_text]);
            return cmd;
        }
        let mut cmd = crate::host::command(shell_path);
        cmd.args(["-lc", command_text]);
        cmd
    }
    #[cfg(not(windows))]
    {
        let shell = if shell_path.trim().is_empty() {
            "/bin/sh"
        } else {
            shell_path
        };
        let mut cmd = crate::host::command(shell);
        cmd.args(["-lc", command_text]);
        cmd
    }
}

fn spawn_pipe_reader<R: Read + Send + 'static>(mut reader: R) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        let mut chunk = [0u8; 4096];
        loop {
            match reader.read(&mut chunk) {
                Ok(0) => break,
                Ok(n) => {
                    if buf.len() < MAX_RUN_OUTPUT_BYTES {
                        let remain = MAX_RUN_OUTPUT_BYTES - buf.len();
                        buf.extend_from_slice(&chunk[..n.min(remain)]);
                    }
                }
                Err(_) => break,
            }
        }
        String::from_utf8_lossy(&buf).into_owned()
    })
}

pub fn emit_changed(app: &AppCtx, task_id: Option<&str>) {
    app.emit(CHANGED_EVENT, json!({ "taskId": task_id }));
}
