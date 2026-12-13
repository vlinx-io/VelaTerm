//! `vcron`: built-in CLI command and local loopback HTTP handler for managing scheduled tasks
//! directly from any terminal or agent session.

use std::collections::HashMap;
use std::io::Read;

use serde_json::{json, Value};

use crate::host::AppCtx;

use super::cron::CronSchedule;
use super::runner::{cancel_run, emit_changed, notify_wakeup, run_task_now};
use super::store::{self, TaskMutationInput};

const USAGE: &str = "usage: vcron list [--json]
       vcron get <id|name> [--json]
       vcron create --name <name> (--command <cmd> | --agent <kind> --prompt <text>)
                    (--cron <expr> | --every <duration> | --once <unix-ts>)
                    [--description <text>] [--project <id>] [--cwd <path>]
                    [--shell <path>] [--timeout <secs>]
                    [--model <model>] [--effort <level>] [--permission <mode>]
                    [--session-mode new|reuse] [--missed skip|run_once] [--disabled]
       vcron enable <id|name>
       vcron disable <id|name>
       vcron run <id|name>
       vcron runs <id|name> [--limit N] [--json]
       vcron cancel <run-id>
       vcron delete <id|name>

Duration examples for --every: 30s, 15m, 2h, 1d.
Agent kinds include antigravity, claude, codex, opencode, pi, omp, copilot, cursor, kimi, grok, zcode, droid, amp, deepseek.";

/// Loopback hook-server handler for `POST /cron`.
pub fn handle_http(app: AppCtx, mut request: crate::diagnostics::HttpRequest, token: String) {
    let authorized = request
        .headers()
        .iter()
        .any(|h| h.field.equiv("Authorization") && h.value.as_str() == format!("Bearer {token}"));
    let mut body = String::new();
    let result = if !authorized {
        Err((401, "Authentication required".to_owned()))
    } else if request.method() != &tiny_http::Method::Post {
        Err((405, "Use POST".to_owned()))
    } else if request.as_reader().take(524_289).read_to_string(&mut body).is_err()
        || body.len() > 524_288
    {
        Err((413, "Request too large".to_owned()))
    } else {
        serde_json::from_str::<Value>(&body)
            .map_err(|e| (400, e.to_string()))
            .and_then(|args| dispatch_http(&app, &args).map_err(|e| (400, e)))
    };

    let (status, payload) = match result {
        Ok(res) => (200, json!({ "result": res })),
        Err((code, err)) => (code, json!({ "error": err })),
    };
    let _ = request.respond(
        tiny_http::Response::from_string(payload.to_string())
            .with_status_code(status)
            .with_header(tiny_http::Header::from_bytes("Content-Type", "application/json").unwrap()),
    );
}

fn dispatch_http(app: &AppCtx, args: &Value) -> Result<Value, String> {
    match args["op"].as_str() {
        Some("list") => {
            let tasks = {
                let conn = app.db().conn.lock().unwrap();
                store::list_tasks(&conn)?
            };
            serde_json::to_value(tasks).map_err(|e| e.to_string())
        }
        Some("get") => {
            let target = args["target"].as_str().ok_or("target is required")?;
            let (task, runs) = {
                let conn = app.db().conn.lock().unwrap();
                let task = store::resolve_task(&conn, target)?;
                let runs = store::list_runs(&conn, Some(&task.id), 10)?;
                (task, runs)
            };
            Ok(json!({ "task": task, "runs": runs }))
        }
        Some("create") => {
            let input: TaskMutationInput = serde_json::from_value(args["task"].clone())
                .map_err(|e| format!("Invalid task specification: {e}"))?;
            if let Some(session_id) = args["sessionId"].as_str().map(str::trim).filter(|s| !s.is_empty()) {
                if is_orchestration_status_poll(app, session_id, &input) {
                    return Err(
                        "Orchestration sessions cannot create scheduled tasks to query child or workflow session status. End your turn and wait for child sessions to report back."
                            .to_string(),
                    );
                }
            }
            let created = {
                let conn = app.db().conn.lock().unwrap();
                store::create_task(&conn, &input)?
            };
            notify_wakeup();
            emit_changed(app, Some(&created.id));
            serde_json::to_value(created).map_err(|e| e.to_string())
        }
        Some("toggle") => {
            let target = args["target"].as_str().ok_or("target is required")?;
            let enabled = args["enabled"].as_bool().ok_or("enabled is required")?;
            let updated = {
                let conn = app.db().conn.lock().unwrap();
                let task = store::resolve_task(&conn, target)?;
                store::set_enabled(&conn, &task.id, enabled)?
            };
            notify_wakeup();
            emit_changed(app, Some(&updated.id));
            serde_json::to_value(updated).map_err(|e| e.to_string())
        }
        Some("run") => {
            let target = args["target"].as_str().ok_or("target is required")?;
            let task_id = {
                let conn = app.db().conn.lock().unwrap();
                store::resolve_task(&conn, target)?.id
            };
            let run = run_task_now(app, &task_id, "cli")?;
            serde_json::to_value(run).map_err(|e| e.to_string())
        }
        Some("runs") => {
            let target = args["target"].as_str().ok_or("target is required")?;
            let limit = args["limit"].as_i64().unwrap_or(20);
            let runs = {
                let conn = app.db().conn.lock().unwrap();
                let task = store::resolve_task(&conn, target)?;
                store::list_runs(&conn, Some(&task.id), limit)?
            };
            serde_json::to_value(runs).map_err(|e| e.to_string())
        }
        Some("cancel") => {
            let run_id = args["runId"].as_str().ok_or("runId is required")?;
            cancel_run(app, run_id)?;
            Ok(json!({ "ok": true }))
        }
        Some("delete") => {
            let target = args["target"].as_str().ok_or("target is required")?;
            let task_id = {
                let conn = app.db().conn.lock().unwrap();
                let task = store::resolve_task(&conn, target)?;
                store::delete_task(&conn, &task.id)?;
                task.id
            };
            notify_wakeup();
            emit_changed(app, Some(&task_id));
            Ok(json!({ "deleted": task_id }))
        }
        _ => Err("Unknown vcron operation".to_string()),
    }
}

/// Detect whether an active orchestration planner is attempting to schedule a task that polls
/// child or workflow session status instead of waiting for child sessions to report back.
fn is_orchestration_status_poll(app: &AppCtx, session_id: &str, input: &TaskMutationInput) -> bool {
    if !crate::agent::plan_execute::is_active_planner(app, session_id) {
        return false;
    }
    let targets = crate::agent::plan_execute::active_planner_targets(app, session_id);
    if input
        .target_session_id
        .as_deref()
        .is_some_and(|tid| targets.iter().any(|t| t == tid))
    {
        return true;
    }
    let fields: Vec<&str> = [
        Some(input.name.as_str()),
        Some(input.description.as_str()),
        input.command.as_deref(),
        input.agent_prompt.as_deref(),
    ]
    .into_iter()
    .flatten()
    .filter(|s| !s.trim().is_empty())
    .collect();

    // Reject if any field explicitly targets an active child session or workflow run ID (or 8-char prefix).
    for target in &targets {
        if target.len() >= 8 {
            let prefix = &target[..8];
            if fields.iter().any(|f| f.contains(target.as_str()) || contains_token(f, prefix)) {
                return true;
            }
        } else if !target.is_empty() && fields.iter().any(|f| contains_token(f, target)) {
            return true;
        }
    }

    // Reject commands or prompts invoking session/workflow inspection CLIs or polling child status.
    let body_fields: Vec<&str> = [input.command.as_deref(), input.agent_prompt.as_deref()]
        .into_iter()
        .flatten()
        .collect();
    for text in &body_fields {
        let lower = text.to_lowercase();
        for cli in ["vstat", "vflow", "vrefer", "vself"] {
            if contains_token(&lower, cli) {
                return true;
            }
        }
        for phrase in [
            "/stat",
            "/plan-execute",
            "/whoami",
            " --stat",
            " --flow",
            "child session",
            "sub-session",
            "subsession",
            "executor status",
            "reviewer status",
            "workflow status",
            "子会话",
            "执行会话",
            "子任务状态",
            "工作流状态",
        ] {
            if lower.contains(phrase) {
                return true;
            }
        }
    }
    false
}

fn contains_token(haystack: &str, needle: &str) -> bool {
    if needle.is_empty() {
        return false;
    }
    let bytes = haystack.as_bytes();
    let mut start = 0;
    while let Some(pos) = haystack[start..].find(needle) {
        let abs = start + pos;
        let end = abs + needle.len();
        let before_ok = abs == 0 || !is_word_byte(bytes[abs - 1]);
        let after_ok = end == bytes.len() || !is_word_byte(bytes[end]);
        if before_ok && after_ok {
            return true;
        }
        start = abs + 1;
    }
    false
}

fn is_word_byte(b: u8) -> bool {
    b.is_ascii_alphanumeric() || b == b'_' || b == b'-'
}

fn post(body: Value) -> Result<Value, String> {
    crate::agent::tell::post_local("cron", &body)
}

/// CLI entry point for `velaterm --cron ...` (invoked via the `vcron` shim).
pub fn run_cli(args: &[String]) -> ! {
    match run(&args[args.len().min(2)..]) {
        Ok(code) => std::process::exit(code),
        Err(err) => {
            eprintln!("vcron: {err}");
            std::process::exit(1);
        }
    }
}

fn run(args: &[String]) -> Result<i32, String> {
    match args.first().map(String::as_str) {
        None | Some("-h" | "--help" | "help") => {
            println!("{USAGE}");
            Ok(0)
        }
        Some("list") => {
            let json_out = args.iter().any(|a| a == "--json");
            let list = post(json!({ "op": "list" }))?;
            if json_out {
                println!("{}", serde_json::to_string_pretty(&list).unwrap_or_default());
            } else {
                print_task_list(&list);
            }
            Ok(0)
        }
        Some("get") => {
            let target = args.get(1).ok_or("usage: vcron get <id|name> [--json]")?;
            let res = post(json!({ "op": "get", "target": target }))?;
            println!("{}", serde_json::to_string_pretty(&res).unwrap_or_default());
            Ok(0)
        }
        Some("create") => {
            let task = parse_create_args(&args[1..])?;
            let mut payload = json!({ "op": "create", "task": task });
            if let Ok(session_id) = std::env::var("VLX_SESSION_ID") {
                if !session_id.trim().is_empty() {
                    payload["sessionId"] = json!(session_id);
                }
            }
            let created = post(payload)?;
            println!("{}", serde_json::to_string_pretty(&created).unwrap_or_default());
            Ok(0)
        }
        Some("enable") => {
            let target = args.get(1).ok_or("usage: vcron enable <id|name>")?;
            let updated = post(json!({ "op": "toggle", "target": target, "enabled": true }))?;
            println!("Enabled scheduled task {} ({})", updated["name"].as_str().unwrap_or(""), updated["id"].as_str().unwrap_or(""));
            Ok(0)
        }
        Some("disable") => {
            let target = args.get(1).ok_or("usage: vcron disable <id|name>")?;
            let updated = post(json!({ "op": "toggle", "target": target, "enabled": false }))?;
            println!("Disabled scheduled task {} ({})", updated["name"].as_str().unwrap_or(""), updated["id"].as_str().unwrap_or(""));
            Ok(0)
        }
        Some("run") => {
            let target = args.get(1).ok_or("usage: vcron run <id|name>")?;
            let res = post(json!({ "op": "run", "target": target }))?;
            println!("{}", serde_json::to_string_pretty(&res).unwrap_or_default());
            Ok(0)
        }
        Some("runs") => {
            let target = args.get(1).ok_or("usage: vcron runs <id|name> [--limit N] [--json]")?;
            let mut limit = 20i64;
            let mut i = 2;
            while i < args.len() {
                if args[i] == "--limit" {
                    limit = args
                        .get(i + 1)
                        .and_then(|s| s.parse::<i64>().ok())
                        .ok_or("--limit requires a number")?;
                    i += 2;
                } else {
                    i += 1;
                }
            }
            let runs = post(json!({ "op": "runs", "target": target, "limit": limit }))?;
            println!("{}", serde_json::to_string_pretty(&runs).unwrap_or_default());
            Ok(0)
        }
        Some("cancel") => {
            let run_id = args.get(1).ok_or("usage: vcron cancel <run-id>")?;
            let _ = post(json!({ "op": "cancel", "runId": run_id }))?;
            println!("Cancelled run {run_id}");
            Ok(0)
        }
        Some("delete") => {
            let target = args.get(1).ok_or("usage: vcron delete <id|name>")?;
            let res = post(json!({ "op": "delete", "target": target }))?;
            println!("Deleted scheduled task {}", res["deleted"].as_str().unwrap_or(target));
            Ok(0)
        }
        Some(other) => Err(format!("Unknown subcommand: {other}\n{USAGE}")),
    }
}

fn print_task_list(list: &Value) {
    let Some(arr) = list.as_array() else {
        return;
    };
    if arr.is_empty() {
        println!("No scheduled tasks.");
        return;
    }
    for t in arr {
        let id = t["id"].as_str().unwrap_or("");
        let short_id = &id[..id.len().min(8)];
        let name = t["name"].as_str().unwrap_or("");
        let enabled = if t["enabled"].as_bool().unwrap_or(false) { "on" } else { "off" };
        let kind = t["taskKind"].as_str().unwrap_or("");
        let sched = match t["scheduleKind"].as_str().unwrap_or("") {
            "cron" => format!("cron({})", t["cronExpr"].as_str().unwrap_or("")),
            "interval" => format!("every {}s", t["intervalSecs"].as_i64().unwrap_or(0)),
            "once" => format!("once({})", t["onceAt"].as_i64().unwrap_or(0)),
            other => other.to_string(),
        };
        let status = t["lastStatus"].as_str().unwrap_or("-");
        println!("{short_id}  [{enabled:3}]  {kind:7}  {sched:20}  last={status:9}  {name}");
    }
}

pub fn parse_duration_secs(raw: &str) -> Result<i64, String> {
    let s = raw.trim().to_ascii_lowercase();
    if s.is_empty() {
        return Err("Duration cannot be empty".to_string());
    }
    if let Ok(n) = s.parse::<i64>() {
        return Ok(n);
    }
    let (num_part, mult) = if let Some(n) = s.strip_suffix('s') {
        (n, 1i64)
    } else if let Some(n) = s.strip_suffix('m') {
        (n, 60i64)
    } else if let Some(n) = s.strip_suffix('h') {
        (n, 3600i64)
    } else if let Some(n) = s.strip_suffix('d') {
        (n, 86_400i64)
    } else {
        return Err(format!("Invalid duration '{raw}'; expected e.g. 30s, 15m, 2h, 1d"));
    };
    let n = num_part
        .parse::<i64>()
        .map_err(|_| format!("Invalid duration number in '{raw}'"))?;
    n.checked_mul(mult)
        .ok_or_else(|| format!("Duration '{raw}' is too large"))
}

fn parse_create_args(args: &[String]) -> Result<Value, String> {
    let mut name: Option<String> = None;
    let mut description = String::new();
    let mut enabled = true;
    let mut command: Option<String> = None;
    let mut shell: Option<String> = None;
    let mut timeout_secs = 300i64;
    let mut agent_kind: Option<String> = None;
    let mut agent_prompt: Option<String> = None;
    let mut agent_model: Option<String> = None;
    let mut agent_effort: Option<String> = None;
    let mut agent_permission: Option<String> = None;
    let mut session_mode = "new".to_string();
    let mut cron_expr: Option<String> = None;
    let mut interval_secs: Option<i64> = None;
    let mut once_at: Option<i64> = None;
    let mut missed_policy = "skip".to_string();
    let mut project_id: Option<String> = None;
    let mut cwd: Option<String> = None;

    let mut i = 0;
    while i < args.len() {
        let arg = args[i].as_str();
        let next_val = |idx: &mut usize, flag: &str| -> Result<String, String> {
            *idx += 1;
            args.get(*idx)
                .cloned()
                .ok_or_else(|| format!("{flag} requires a value"))
        };
        match arg {
            "--disabled" => enabled = false,
            "--name" => name = Some(next_val(&mut i, "--name")?),
            "--description" => description = next_val(&mut i, "--description")?,
            "--command" => command = Some(next_val(&mut i, "--command")?),
            "--shell" => shell = Some(next_val(&mut i, "--shell")?),
            "--timeout" => {
                timeout_secs = next_val(&mut i, "--timeout")?
                    .parse::<i64>()
                    .map_err(|_| "--timeout must be seconds")?;
            }
            "--agent" => agent_kind = Some(next_val(&mut i, "--agent")?),
            "--prompt" => agent_prompt = Some(next_val(&mut i, "--prompt")?),
            "--model" => agent_model = Some(next_val(&mut i, "--model")?),
            "--effort" => agent_effort = Some(next_val(&mut i, "--effort")?),
            "--permission" => agent_permission = Some(next_val(&mut i, "--permission")?),
            "--session-mode" => session_mode = next_val(&mut i, "--session-mode")?,
            "--cron" => cron_expr = Some(next_val(&mut i, "--cron")?),
            "--every" => interval_secs = Some(parse_duration_secs(&next_val(&mut i, "--every")?)?),
            "--once" => {
                once_at = Some(
                    next_val(&mut i, "--once")?
                        .parse::<i64>()
                        .map_err(|_| "--once requires a Unix timestamp in seconds")?,
                );
            }
            "--missed" => missed_policy = next_val(&mut i, "--missed")?,
            "--project" => project_id = Some(next_val(&mut i, "--project")?),
            "--cwd" => cwd = Some(next_val(&mut i, "--cwd")?),
            other => return Err(format!("Unknown option: {other}")),
        }
        i += 1;
    }

    let name = name.ok_or("--name is required")?;
    let task_kind = if command.is_some() && agent_kind.is_none() {
        "command"
    } else if agent_kind.is_some() && command.is_none() {
        "agent"
    } else {
        return Err("Specify either --command or --agent (with --prompt)".to_string());
    };

    let sched_count = [cron_expr.is_some(), interval_secs.is_some(), once_at.is_some()]
        .into_iter()
        .filter(|&b| b)
        .count();
    if sched_count != 1 {
        return Err("Specify exactly one of --cron, --every, or --once".to_string());
    }
    let schedule_kind = if let Some(ref expr) = cron_expr {
        CronSchedule::parse(expr)?;
        "cron"
    } else if interval_secs.is_some() {
        "interval"
    } else {
        "once"
    };

    let env: HashMap<String, String> = HashMap::new();
    Ok(json!({
        "name": name,
        "description": description,
        "enabled": enabled,
        "taskKind": task_kind,
        "scheduleKind": schedule_kind,
        "cronExpr": cron_expr,
        "intervalSecs": interval_secs,
        "onceAt": once_at,
        "missedPolicy": missed_policy,
        "projectId": project_id,
        "cwd": cwd,
        "command": command,
        "shell": shell,
        "env": env,
        "timeoutSecs": timeout_secs,
        "agentKind": agent_kind,
        "agentPrompt": agent_prompt,
        "agentModel": agent_model,
        "agentEffort": agent_effort,
        "agentPermissionMode": agent_permission,
        "sessionMode": session_mode,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_durations() {
        assert_eq!(parse_duration_secs("30s").unwrap(), 30);
        assert_eq!(parse_duration_secs("15m").unwrap(), 900);
        assert_eq!(parse_duration_secs("2h").unwrap(), 7200);
        assert_eq!(parse_duration_secs("1d").unwrap(), 86400);
        assert!(parse_duration_secs("bad").is_err());
    }

    #[test]
    fn parses_agent_and_command_create_args() {
        let agent = parse_create_args(
            &[
                "--name", "Daily Review",
                "--agent", "antigravity",
                "--prompt", "Summarize open PRs",
                "--cron", "0 9 * * 1-5",
                "--session-mode", "reuse",
                "--missed", "run_once",
            ]
            .map(String::from),
        )
        .unwrap();
        assert_eq!(agent["taskKind"], "agent");
        assert_eq!(agent["agentKind"], "antigravity");
        assert_eq!(agent["scheduleKind"], "cron");
        assert_eq!(agent["sessionMode"], "reuse");
        assert_eq!(agent["missedPolicy"], "run_once");

        let cmd = parse_create_args(
            &[
                "--name", "Health Check",
                "--command", "echo ok",
                "--every", "5m",
            ]
            .map(String::from),
        )
        .unwrap();
        assert_eq!(cmd["taskKind"], "command");
        assert_eq!(cmd["scheduleKind"], "interval");
        assert_eq!(cmd["intervalSecs"], 300);
    }

    #[test]
    fn blocks_child_status_polling_cron_from_active_orchestration_planner() {
        use crate::db::repo;
        use crate::models::SessionKind;

        let dir = std::env::temp_dir().join(format!("vlx-vcron-guard-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("db.sqlite")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(dir.clone(), db)));
        {
            let conn = app.db().conn.lock().unwrap();
            let project = repo::create_virtual_project(&conn, "P").unwrap();
            let group = repo::create_group(&conn, &project.id, None, "Default").unwrap();
            for (id, kind) in [
                ("planner-agy", SessionKind::Antigravity),
                ("exec-child-9999", SessionKind::Codex),
                ("ordinary-claude", SessionKind::Claude),
            ] {
                repo::create_session_identified(
                    &conn, id, &project.id, Some(&group.id), id, kind, None, dir.to_str(), None, None, None,
                    None, None, None, None, None, Some("chat"),
                ).unwrap();
            }
            conn.execute(
                "INSERT INTO plan_execute_runs(id,owner_id,planner_id,executor_id,config,task,state,round,review_status) \
                 VALUES ('wf-12345678','planner-agy','planner-agy','exec-child-9999','{\"reviewEnabled\":false}','Task','executing',1,'not_enabled')",
                [],
            ).unwrap();
        }

        // Command polling vstat or vflow from active planner must be rejected.
        for bad_cmd in ["vstat --json", "vflow status wf-12345678", "vrefer exec-child-9999"] {
            let task = parse_create_args(&["--name", "Poll", "--command", bad_cmd, "--every", "2m"].map(String::from)).unwrap();
            let err = dispatch_http(&app, &json!({"op": "create", "sessionId": "planner-agy", "task": task}))
                .unwrap_err();
            assert!(err.contains("Orchestration sessions cannot create scheduled tasks"), "{bad_cmd}: {err}");
        }

        // Agent task polling child status or referencing active child ID from active planner must be rejected.
        for bad_prompt in [
            "Check child session status and summarize",
            "查询子会话状态",
            "Inspect exec-child-9999 progress",
        ] {
            let task = parse_create_args(&[
                "--name", "Watch",
                "--agent", "antigravity",
                "--prompt", bad_prompt,
                "--every", "3m",
            ].map(String::from)).unwrap();
            let err = dispatch_http(&app, &json!({"op": "create", "sessionId": "planner-agy", "task": task}))
                .unwrap_err();
            assert!(err.contains("Orchestration sessions cannot create scheduled tasks"), "{bad_prompt}: {err}");
        }

        // Unrelated command task from the planner is still permitted.
        let unrelated = parse_create_args(&["--name", "Disk Check", "--command", "df -h /", "--every", "1h"].map(String::from)).unwrap();
        assert!(dispatch_http(&app, &json!({"op": "create", "sessionId": "planner-agy", "task": unrelated})).is_ok());

        // Ordinary non-planner sessions are unaffected.
        let non_planner = parse_create_args(&["--name", "Status", "--command", "vstat", "--every", "5m"].map(String::from)).unwrap();
        assert!(dispatch_http(&app, &json!({"op": "create", "sessionId": "ordinary-claude", "task": non_planner})).is_ok());

        let _ = std::fs::remove_dir_all(&dir);
    }
}
