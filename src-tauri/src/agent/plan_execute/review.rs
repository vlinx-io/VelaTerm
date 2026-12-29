//! Optional independent review, persisted fan-out and shared split-workflow review.

use super::*;

pub(super) fn protocol(config: &Config) -> String {
    if config.review_enabled.is_none() {
        return include_str!("../../../../skills/vspawn/references/plan-execute-legacy.md").into();
    }
    if config.is_v2() {
        return format!(
            "{}\n\nIndependent review: {}. This selection is fixed for this workflow.",
            include_str!("../../../../skills/vspawn/references/plan-execute-v2.md"),
            if config.review_enabled == Some(true) {
                "enabled; Plan must submit every round with vflow review and wait for vflow accept before vflow finish"
            } else {
                "disabled; vflow review is not available and Plan must not perform technical review itself — collect execution reports, coordinate remaining work with Execute, and call vflow finish directly from reported"
            }
        );
    }
    format!("{}\n\nIndependent review: {}. This selection is fixed for this workflow.",
        include_str!("../../../../skills/vspawn/references/plan-execute.md"),
        if config.review_enabled == Some(true) { "enabled" } else { "disabled; Plan must not perform technical review" })
}

pub(super) fn latest_report_id(app: &AppCtx, run: &Run) -> Result<Option<String>, String> {
    app.db()
        .conn
        .lock()
        .unwrap()
        .query_row(
            "SELECT id FROM plan_execute_messages WHERE run_id=?1 AND action='report' AND round=?2 AND sender_id=?3 ORDER BY rowid DESC LIMIT 1",
            params![run.id, run.round, run.executor_id],
            |r| r.get(0),
        )
        .optional()
        .map_err(|e| e.to_string())
}

pub(super) fn reviewer_has_prior_review(app: &AppCtx, reviewer_id: &str) -> Result<bool, String> {
    app.db()
        .conn
        .lock()
        .unwrap()
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM plan_execute_messages WHERE target_id=?1 AND action='review')",
            [reviewer_id],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())
}

/// Create or reuse the persistent Review session for a v2 workflow when independent review is enabled.
pub(super) fn ensure_reviewer_v2(app: &AppCtx, run: &mut Run) -> Result<(), String> {
    let root_id = split::parent_id(app, &run.id)?.unwrap_or_else(|| run.id.clone());
    let mut root = get(app, &root_id)?;
    if root.config.review_enabled != Some(true) {
        return Err("Independent review is not enabled".into());
    }
    let planner = session(app, &root.planner_id)?;
    if root.config.review.agent.is_none() {
        let normalized_review = normalize(app, &root.config.review, &planner)?;
        let kind = normalized_review.agent.ok_or("Missing workflow agent")?;
        super::super::launch_options::apply(
            kind,
            None,
            normalized_review.model.as_deref(),
            normalized_review.effort.as_deref(),
        )
        .map_err(|error| format!("Reviewer: {error}"))?;
        root.config.review = normalized_review.clone();
        let root_cfg_json = serde_json::to_string(&root.config).map_err(|e| e.to_string())?;
        app.db()
            .conn
            .lock()
            .unwrap()
            .execute(
                "UPDATE plan_execute_runs SET config=?2 WHERE id=?1",
                params![root_id, root_cfg_json],
            )
            .map_err(|e| e.to_string())?;
        if run.id == root_id {
            run.config.review = normalized_review;
        } else if run.config.review.agent.is_none() {
            run.config.review = root.config.review.clone();
            let run_cfg_json = serde_json::to_string(&run.config).map_err(|e| e.to_string())?;
            app.db()
                .conn
                .lock()
                .unwrap()
                .execute(
                    "UPDATE plan_execute_runs SET config=?2 WHERE id=?1",
                    params![run.id, run_cfg_json],
                )
                .map_err(|e| e.to_string())?;
        }
    }
    let id = root.reviewer_id.clone().unwrap_or_else(|| role_id(&root_id, "reviewer"));
    let reviewer = create_role_bound(
        app,
        &id,
        &planner.project_id,
        planner.group_id.as_deref(),
        Some(&planner),
        "Review",
        &root.config.review,
        planner.cwd.as_deref(),
        false,
        planner.worktree_path.as_deref(),
        planner.worktree_base_ref.as_deref(),
        |_, _| Ok(()),
    )?;
    session(app, &reviewer.id)?;
    app.db()
        .conn
        .lock()
        .unwrap()
        .execute(
            "UPDATE plan_execute_runs SET reviewer_id=?2 WHERE id=?1 OR id IN (SELECT run_id FROM plan_execute_tasks WHERE parent_id=?1)",
            params![root_id, reviewer.id],
        )
        .map_err(|e| e.to_string())?;
    run.reviewer_id = Some(reviewer.id);
    sync_session_states(app);
    Ok(())
}

pub(super) fn format_v2_review_body(
    app: &AppCtx,
    run: &Run,
    round: u32,
    request_text: &str,
    include_protocol: bool,
) -> Result<String, String> {
    let prefix = if include_protocol {
        format!("{}\n\n", protocol(&run.config))
    } else {
        String::new()
    };
    if run.config.split_tasks {
        let task_list = split::tasks(app, &run.id)?;
        let tasks_text = format_integrated_tasks(&task_list);
        Ok(format!(
            "{prefix}Workflow ID: {}\nRole: reviewer\nRound: {round}\nPlanner session ID: {}\nRead-only integrated audit instructions: All child execution tasks are complete. Inspect any task executor's conversation read-only with `vrefer <executor-session-id>`, read task status and saved reports with `vflow status <task-workflow-id>` and `vflow read-report <task-workflow-id> --message-id <report-id>`, and verify actual integrated changes across the delivery directories below. Do not edit implementation files and do not dispatch directly to executors; return your conclusion to the planning session with `vflow accept`, `vflow reject`, or `vflow block`.\n\nOriginal task:\n{}\n\nCompleted tasks:\n{tasks_text}\n\nReview request from planner:\n{request_text}",
            run.id, run.planner_id, run.task
        ))
    } else {
        let exec_id = run
            .executor_id
            .as_deref()
            .ok_or("No executor is bound to this workflow")?;
        let exec_cwd = session(app, exec_id)?
            .cwd
            .unwrap_or_default();
        let report_id = latest_report_id(app, run)?
            .ok_or("No execution report found for the current round")?;
        Ok(format!(
            "{prefix}Workflow ID: {}\nRole: reviewer\nRound: {round}\nPlanner session ID: {}\nExecutor session ID: {exec_id}\nExecutor working directory: {exec_cwd}\nLatest report message ID: {report_id}\nRead-only audit instructions: Inspect the executor's conversation read-only with `vrefer {exec_id}`, read the full execution report with `vflow read-report {} --message-id {report_id}`, and verify actual changes in `{exec_cwd}`. Do not edit implementation files and do not dispatch directly to the executor; return your conclusion to the planning session with `vflow accept`, `vflow reject`, or `vflow block`.\n\nOriginal task:\n{}\n\nReview request from planner:\n{request_text}",
            run.id, run.planner_id, run.id, run.task
        ))
    }
}

pub(super) fn has_report(app: &AppCtx, run: &Run) -> Result<bool, String> {
    app.db().conn.lock().unwrap().query_row(
        "SELECT 1 FROM plan_execute_messages WHERE run_id=?1 AND action='report' AND round=?2 AND sender_id=?3 LIMIT 1",
        params![run.id,run.round,run.executor_id], |_|Ok(())).optional().map(|v|v.is_some()).map_err(|e|e.to_string())
}

pub(super) fn ensure_reviewer(app: &AppCtx, run: &mut Run) -> Result<(), String> {
    let root_id = split::parent_id(app,&run.id)?.unwrap_or_else(||run.id.clone());
    let root = get(app,&root_id)?;
    if root.config.review_enabled != Some(true) { return Err("Independent review is not enabled".into()); }
    let planner = session(app,&root.planner_id)?;
    let id = root.reviewer_id.clone().unwrap_or_else(||role_id(&root_id,"reviewer"));
    let reviewer = create_role_bound(app,&id,&planner.project_id,planner.group_id.as_deref(),Some(&planner),
        "Review",&root.config.review,planner.cwd.as_deref(),false,planner.worktree_path.as_deref(),
        planner.worktree_base_ref.as_deref(),|_,_|Ok(()))?;
    session(app,&reviewer.id)?;
    // Also bind an already-created peer after a retry. All tasks share the same persisted reviewer.
    app.db().conn.lock().unwrap().execute(
        "UPDATE plan_execute_runs SET reviewer_id=?2 WHERE id=?1 OR id IN (SELECT run_id FROM plan_execute_tasks WHERE parent_id=?1)",
        params![root_id,reviewer.id]).map_err(|e|e.to_string())?;
    run.reviewer_id = Some(reviewer.id);
    sync_session_states(app);
    Ok(())
}

pub(super) fn save_plan_notice(conn: &rusqlite::Connection, run: &Run, req: &Request, origin: &Value) -> Result<(), String> {
    if !matches!(req.action.as_str(),"report"|"dispatch") { return Ok(()); }
    let id = format!("msg-{}",role_id(&req.message_id,"plan-notice"));
    let text = if req.action == "report" {
        format!("Execution report submitted. Workflow: {}; round: {}; report message: {}; reviewer: {}. Independent review is pending. Collect progress; do not perform technical review or finish before the reviewer passes this round. Full report: use vflow read-report {} --message-id {}. {WAIT_FOR_CHILD_REPORT_NOTE}",
            run.id,req.round,req.message_id,run.reviewer_id.as_deref().unwrap_or(""),run.id,req.message_id)
    } else {
        format!("The reviewer dispatched corrections directly to the existing executor. Workflow: {}; round: {}; correction message: {}. Collect progress; do not resend this assignment. {WAIT_FOR_CHILD_REPORT_NOTE}\n\n{}",run.id,req.round,req.message_id,req.text)
    };
    let wire = format!("[VelaTerm message {id}]\n{origin}\n\n{text}");
    conn.execute("INSERT INTO plan_execute_messages(id,run_id,sender_id,target_id,action,round,fingerprint,wire,origin) VALUES (?1,?2,?3,?4,'progress',?5,?6,?7,?8)",
        params![id,run.id,req.session_id,run.planner_id,req.round,format!("fanout:{}",req.message_id),wire,origin.to_string()]).map_err(|e|e.to_string())?;
    Ok(())
}

fn receipt(app: &AppCtx, run: &Run, target: &str, id: &str) -> Option<Value> {
    let saved: Option<String> = app.db().conn.lock().unwrap().query_row(
        "SELECT outcome FROM chat_submissions WHERE session_id=?1 AND id=?2",params![target,id],|r|r.get(0)).optional().ok().flatten().flatten();
    let outcome: Result<String,String> = serde_json::from_str(saved.as_deref()?).ok()?;
    let outcome = outcome.ok()?;
    Some(json!({"delivery":outcome,"messageId":id,"targetSessionId":target,"run":brief(run)}))
}

pub(super) fn pending_progress(app: &AppCtx, run: &Run, id: &str) -> Result<bool,String> {
    let conn = app.db().conn.lock().unwrap();
    conn.query_row("SELECT EXISTS(SELECT 1 FROM plan_execute_messages m LEFT JOIN chat_submissions s ON s.session_id=m.target_id AND s.id=m.id WHERE m.run_id=?1 AND m.fingerprint=?2 AND (s.outcome IS NULL OR json_extract(s.outcome,'$.Ok') IS NULL))",
        params![run.id,format!("fanout:{id}")],|r|r.get(0)).map_err(|e|e.to_string())
}

fn send_pending(app: &AppCtx, run: &Run, target: &str, wire: &str, id: &str) -> Result<Value,String> {
    if let Some(saved) = receipt(app,run,target,id) {
        if saved["delivery"] == "sent" || app.chat().is_alive(target) { return Ok(saved); }
    }
    deliver(app,run,target,wire,id)
}

pub(super) fn deliver_handoff(app: &AppCtx, run: &Run, target: &str, wire: &str, id: &str) -> Result<Value, String> {
    let round: u32 = app.db().conn.lock().unwrap().query_row("SELECT round FROM plan_execute_messages WHERE id=?1",[id],|r|r.get(0)).map_err(|e|e.to_string())?;
    let primary = if round < run.round {
        receipt(app,run,target,id).ok_or_else(||"An earlier-round delivery is unresolved; inspect the original receipt before resuming".to_owned())
    } else { send_pending(app,run,target,wire,id) };
    let notices: Vec<(String,String,String)> = {
        let conn = app.db().conn.lock().unwrap();
        let mut q = conn.prepare("SELECT id,target_id,wire FROM plan_execute_messages WHERE run_id=?1 AND fingerprint=?2").map_err(|e|e.to_string())?;
        let rows = q.query_map(params![run.id,format!("fanout:{id}")],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?))).map_err(|e|e.to_string())?;
        rows.collect::<Result<_,_>>().map_err(|e|e.to_string())?
    };
    let mut receipts = Vec::new();
    let mut failures = Vec::new();
    match &primary {
        Ok(value) => receipts.push(value.clone()),
        Err(error) => failures.push(format!("{target}: {error}")),
    }
    // Attempt every persisted target, including when another target failed. Submission IDs deduplicate retries.
    for (id,target,wire) in notices {
        match send_pending(app,run,&target,&wire,&id) {
            Ok(value) => receipts.push(value),
            Err(error) => failures.push(format!("{target}: {error}")),
        }
    }
    if !failures.is_empty() { return Err(format!("Workflow handoff was saved; retry with the same message ID. {}",failures.join("; "))); }
    let mut result = primary?;
    result["deliveries"] = json!(receipts);
    Ok(result)
}

const MAX_INTEGRATED_TASKS_JSON_BYTES: usize = 32_768;
const MAX_INTEGRATED_TASKS_INDEX_BYTES: usize = 48_000;

pub(super) fn format_integrated_tasks(task_list: &[Value]) -> String {
    let pretty = serde_json::to_string_pretty(task_list).unwrap_or_default();
    if pretty.len() <= MAX_INTEGRATED_TASKS_JSON_BYTES {
        return pretty;
    }
    // Large multi-wave workflows (e.g., hundreds of completed tasks) would overflow chat payload
    // limits if every task prompt and summary were inlined as full JSON. Emit a bounded compact
    // index instead and direct the reviewer to query full details via `vflow status` / `read-report`.
    let total = task_list.len().max(1);
    let summary_budget = (18_000usize / total).clamp(32, 200);
    let mut out = format!(
        "Total completed tasks: {total} (compact index shown to stay within message limits; inspect any specific task with `vflow status <task-workflow-id>`)."
    );
    let mut omitted = 0usize;
    for (idx, t) in task_list.iter().enumerate() {
        let name = t["name"].as_str().unwrap_or("Execute");
        let run_id = t["run"]["id"].as_str().unwrap_or("");
        let round = t["run"]["round"].as_u64().unwrap_or(0);
        let exec_id = t["run"]["executorId"].as_str().unwrap_or("");
        let dir = t["executor"]["worktreePath"]
            .as_str()
            .or_else(|| t["executor"]["cwd"].as_str())
            .unwrap_or("");
        let raw_summary = t["run"]["summary"].as_str().unwrap_or("").trim();
        let one_line: String = raw_summary.split_whitespace().collect::<Vec<_>>().join(" ");
        let excerpt: String = if one_line.chars().count() > summary_budget {
            let head: String = one_line.chars().take(summary_budget).collect();
            format!("{head}…")
        } else {
            one_line
        };
        let line = format!(
            "\n{}. {} | taskWorkflowId={} | round={} | executor={} | dir={} | summary={}",
            idx + 1,
            name,
            run_id,
            round,
            exec_id,
            dir,
            excerpt
        );
        if out.len() + line.len() > MAX_INTEGRATED_TASKS_INDEX_BYTES {
            omitted = total - idx;
            break;
        }
        out.push_str(&line);
    }
    if omitted > 0 {
        out.push_str(&format!(
            "\n... and {omitted} more completed task(s); run `vflow status <overall-workflow-id>` for the full task ledger."
        ));
    }
    out
}

pub(super) fn integrated(app: &AppCtx, run: &mut Run) -> Result<(), String> {
    ensure_reviewer(app,run)?;
    let id = format!("msg-{}",role_id(&run.id,&format!("integration-review:{}",serde_json::to_string(&split::tasks(app,&run.id)?.iter().map(|t|json!([t["run"]["id"],t["run"]["round"]])).collect::<Vec<_>>()).unwrap())));
    let previous: Option<String> = app.db().conn.lock().unwrap().query_row(
        "SELECT wire FROM plan_execute_messages WHERE id=?1",[&id],|r|r.get(0)).optional().map_err(|e|e.to_string())?;
    let wire = if let Some(wire) = previous { wire } else {
        let origin = json!({"name":"VelaTerm","agent":"terminal","role":"system","runId":run.id,"round":run.round});
        let task_list = split::tasks(app,&run.id)?;
        let tasks_text = format_integrated_tasks(&task_list);
        let text = format!("{}\n\nWorkflow ID: {}\nRole: reviewer\nRound: {}\nAll task summaries are complete. Review the complete original request, integration evidence and actual delivery directories. Task approval alone does not prove integrated delivery. Use vflow accept for this overall workflow only after full delivery passes; otherwise vflow block and notify Plan of the precise remaining work. Plan can coordinate a correction by dispatching the appropriate task workflow. Do not edit implementation files.\n\nOriginal task:\n{}\n\nTasks:\n{}",
            protocol(&run.config),run.id,run.round,run.task,tasks_text);
        let wire = format!("[VelaTerm message {id}]\n{origin}\n\n{text}");
        let mut conn = app.db().conn.lock().unwrap();
        let tx = conn.transaction().map_err(|e|e.to_string())?;
        tx.execute("UPDATE plan_execute_runs SET state='reviewing',review_status='pending' WHERE id=?1",[&run.id]).map_err(|e|e.to_string())?;
        tx.execute("INSERT INTO plan_execute_messages(id,run_id,sender_id,target_id,action,round,fingerprint,wire,origin) VALUES (?1,?2,?3,?4,'integration',?5,'integration',?6,?7)",
            params![id,run.id,run.planner_id,run.reviewer_id,run.round,wire,origin.to_string()]).map_err(|e|e.to_string())?;
        tx.commit().map_err(|e|e.to_string())?;
        wire
    };
    sync_session_states(app);
    if run.review_status != "passed" {
        deliver(app,&get(app,&run.id)?,run.reviewer_id.as_deref().unwrap(),&wire,&id)?;
    }
    Ok(())
}
