//! Workflow discovery by session over the same read-only properties exposed by vself.

use super::{get, health, status, AppCtx, Request};
use crate::agent::session_query;
use serde_json::{json, Value};

pub(super) fn list_request(caller: &str, args: &[String]) -> Result<Request, String> {
    if args.len() > 1 || args.first().is_some_and(|arg| arg.starts_with('-') || arg.trim().is_empty()) {
        return Err("Usage: vflow list [session]".into());
    }
    Ok(Request { session_id:caller.into(), run_id:args.first().cloned().unwrap_or_default(),
        action:"list".into(), message_id:String::new(), text:String::new(), round:0 })
}

fn describe(app: &AppCtx, id: &str) -> Result<Value, String> {
    let mut result = health(app, id);
    result.as_object_mut().unwrap().extend(session_query::describe(app,id)?.as_object().unwrap().clone());
    Ok(result)
}

/// Compact read-only session snapshot for the Orchestration Info modal. Includes archived sessions
/// so completed or archived peers still display their name, kind, and archived badge.
fn ui_session(app: &AppCtx, id: &str) -> Result<Option<Value>, String> {
    let (saved, model_selection) = {
        let conn = app.db().conn.lock().unwrap();
        let Some(saved) = crate::db::repo::get_session(&conn, id)? else {
            return Ok(None);
        };
        let model_selection = crate::agent::session_settings::stored(&conn, id)?
            .map(|(sel, _)| sel)
            .unwrap_or_else(|| crate::agent::session_settings::from_args(saved.kind, saved.agent_args.as_deref()));
        (saved, model_selection)
    };
    let snapshot = app.chat().snapshot_window(id, Some(&Default::default()));
    let (_, states) = crate::agent::status_watch::snapshot();
    let agent_state = states.iter().find(|s| s.session_id == id).map(|s| s.state);
    Ok(Some(json!({
        "id": saved.id,
        "name": saved.name,
        "kind": saved.kind,
        "engine": saved.engine,
        "cwd": saved.cwd,
        "worktreePath": saved.worktree_path,
        "archived": saved.archived_at.is_some(),
        "model": model_selection.model,
        "effort": model_selection.effort,
        "running": snapshot.running,
        "agentState": agent_state,
        "permissionPending": !snapshot.permissions.is_empty(),
        "queued": snapshot.queue.len(),
    })))
}

fn truncate_summary(text: &str) -> (String, bool) {
    let truncated = text.chars().count() > 2000;
    (text.chars().take(2000).collect(), truncated)
}

/// Read-only orchestration details for a session, grouped by root workflow with active runs first.
pub fn info(app: &AppCtx, session_id: &str) -> Result<Value, String> {
    let target = session_id.trim();
    if target.is_empty() {
        return Err("Session not found".into());
    }
    let root_ids = {
        let conn = app.db().conn.lock().unwrap();
        if crate::db::repo::get_session(&conn, target)?.is_none() {
            return Err("Session not found".into());
        }
        let mut query = conn
            .prepare(
                "SELECT COALESCE(t.parent_id, r.id) \
                 FROM plan_execute_runs r \
                 LEFT JOIN plan_execute_tasks t ON t.run_id = r.id \
                 WHERE r.owner_id = ?1 OR r.planner_id = ?1 OR r.executor_id = ?1 OR r.reviewer_id = ?1 \
                 ORDER BY r.rowid DESC",
            )
            .map_err(|e| e.to_string())?;
        let rows = query
            .query_map([target], |r| r.get::<_, String>(0))
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        let mut ids = Vec::new();
        for id in rows {
            if !ids.contains(&id) {
                ids.push(id);
            }
        }
        ids
    };

    let mut runs = Vec::with_capacity(root_ids.len());
    for id in root_ids {
        runs.push(get(app, &id)?);
    }
    // Active workflows first while preserving newest-first order within each group.
    runs.sort_by_key(|run| matches!(run.state.as_str(), "completed" | "stopped"));

    let mut workflows = Vec::with_capacity(runs.len());
    for run in runs {
        let task_rows: Vec<(String, String)> = {
            let conn = app.db().conn.lock().unwrap();
            let mut q = conn
                .prepare("SELECT run_id, name FROM plan_execute_tasks WHERE parent_id = ?1 ORDER BY position")
                .map_err(|e| e.to_string())?;
            let rows = q
                .query_map([&run.id], |r| Ok((r.get(0)?, r.get(1)?)))
                .map_err(|e| e.to_string())?;
            rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())?
        };
        let mut tasks = Vec::with_capacity(task_rows.len());
        let mut fallback_reviewer_id: Option<String> = None;
        let mut is_task_executor = false;
        for (task_run_id, task_name) in task_rows {
            let task_run = get(app, &task_run_id)?;
            if fallback_reviewer_id.is_none() {
                fallback_reviewer_id = task_run.reviewer_id.clone();
            }
            if task_run.executor_id.as_deref() == Some(target) {
                is_task_executor = true;
            }
            let (summary, summary_truncated) = truncate_summary(&task_run.summary);
            let executor = match task_run.executor_id.as_deref() {
                Some(id) => ui_session(app, id)?,
                None => None,
            };
            tasks.push(json!({
                "runId": task_run.id,
                "name": task_name,
                "state": task_run.state,
                "round": task_run.round,
                "reviewStatus": task_run.review_status,
                "summary": summary,
                "summaryTruncated": summary_truncated,
                "executor": executor,
            }));
        }

        let effective_reviewer_id = run.reviewer_id.as_deref().or(fallback_reviewer_id.as_deref());
        let mut current_roles: Vec<&'static str> = Vec::new();
        if run.planner_id == target {
            current_roles.push("planner");
        }
        if effective_reviewer_id == Some(target) {
            current_roles.push("reviewer");
        }
        if run.executor_id.as_deref() == Some(target) || is_task_executor {
            current_roles.push("executor");
        }
        if run.owner_id == target && run.owner_id != run.planner_id {
            current_roles.push("owner");
        }

        let (summary, summary_truncated) = truncate_summary(&run.summary);
        let planner = ui_session(app, &run.planner_id)?;
        let reviewer = match effective_reviewer_id {
            Some(id) => ui_session(app, id)?,
            None => None,
        };
        let owner = ui_session(app, &run.owner_id)?;
        let executor = match run.executor_id.as_deref() {
            Some(id) => ui_session(app, id)?,
            None => None,
        };

        workflows.push(json!({
            "id": run.id,
            "state": run.state,
            "round": run.round,
            "reviewEnabled": run.config.review_enabled,
            "reviewStatus": run.review_status,
            "splitTasks": run.config.split_tasks,
            "worktreeMode": run.config.worktree_mode,
            "task": run.task,
            "summary": summary,
            "summaryTruncated": summary_truncated,
            "config": run.config,
            "currentRoles": current_roles,
            "planner": planner,
            "reviewer": reviewer,
            "owner": owner,
            "executor": executor,
            "tasks": tasks,
        }));
    }

    Ok(json!({
        "sessionId": target,
        "workflows": workflows,
    }))
}

pub(super) fn list(app: &AppCtx, caller: &str, target: &str) -> Result<Value, String> {
    let relationships = session_query::inspect(app, caller, (!target.is_empty()).then_some(target))?;
    let id = relationships["session"]["sessionId"].as_str().unwrap();
    let runs = {
        let conn = app.db().conn.lock().unwrap();
        // A split planner belongs to every task; return each overall workflow once, with all its tasks.
        let mut query = conn.prepare("SELECT COALESCE(t.parent_id,r.id) FROM plan_execute_runs r LEFT JOIN plan_execute_tasks t ON t.run_id=r.id WHERE r.owner_id=?1 OR r.planner_id=?1 OR r.executor_id=?1 OR r.reviewer_id=?1 ORDER BY r.rowid").map_err(|e|e.to_string())?;
        let rows = query.query_map([id], |r|r.get::<_,String>(0)).map_err(|e|e.to_string())?
            .collect::<Result<Vec<_>,_>>().map_err(|e|e.to_string())?;
        let mut runs = Vec::new();
        for run in rows { if !runs.contains(&run) { runs.push(run); } }
        runs
    };
    let workflows = runs.into_iter().map(|id| {
        let run = get(app, &id)?;
        let mut result = status(app, &run)?;
        result["prompt"] = json!(run.task);
        result["planner"] = describe(app, &run.planner_id)?;
        result["executor"] = run.executor_id.as_deref().map(|id|describe(app,id)).transpose()?.unwrap_or(Value::Null);
        result["reviewer"] = run.reviewer_id.as_deref().map(|id|describe(app,id)).transpose()?.unwrap_or(Value::Null);
        if let Some(tasks) = result["tasks"].as_array_mut() {
            for task in tasks {
                if let Some(id) = task["run"]["executorId"].as_str().map(str::to_owned) {
                    task["executor"] = describe(app, &id)?;
                }
            }
        }
        Ok(result)
    }).collect::<Result<Vec<_>,String>>()?;
    let mut result = relationships;
    result["workflows"] = json!(workflows);
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agent::session_query::tests::{fixture, cleanup, PLAN, EXEC};

    #[test]
    fn workflow_query_recovers_single_workflow_and_retains_action_authorization() {
        let app = fixture();
        let req = list_request(PLAN, &[]).unwrap();
        let result = super::super::action(&app, &req).unwrap();
        assert_eq!(result["workflows"][0]["run"]["id"], "run");
        assert_eq!(result["workflows"][0]["run"]["round"], 2);
        assert_eq!(result["workflows"][0]["run"]["summary"], "Execution report");
        assert_eq!(result["workflows"][0]["planner"]["sessionId"], PLAN);
        assert_eq!(result["workflows"][0]["executor"]["sessionId"], EXEC);
        assert_eq!(result["children"][0]["parentSessionId"], PLAN);
        for action in ["status", "stop", "dispatch", "accept", "block"] {
            let req = Request { session_id:"caller".into(), run_id:"run".into(), action:action.into(),
                round:2, message_id:String::new(), text:String::new() };
            assert!(super::super::action(&app,&req).unwrap_err().contains("does not belong"));
        }
        let lookup = list_request("caller", &[PLAN.into()]).unwrap();
        let result = super::super::action(&app,&lookup).unwrap();
        assert_eq!(result["workflows"][0]["run"]["state"], "reviewing");
        let conn = app.db().conn.lock().unwrap();
        assert_eq!(conn.query_row("SELECT count(*) FROM plan_execute_messages", [], |r|r.get::<_,i64>(0)).unwrap(), 0);
        assert_eq!(conn.query_row("SELECT count(*) FROM sessions", [], |r|r.get::<_,i64>(0)).unwrap(), 8);
        drop(conn);
        cleanup(app);
    }

    #[test]
    fn workflow_query_groups_split_tasks_preserves_rounds_and_returns_saved_attributes() {
        let app = fixture();
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("UPDATE plan_execute_runs SET executor_id=NULL,config='{\"splitTasks\":true}' WHERE id='run'", []).unwrap();
            for (id, executor, round, state, position) in [("task-a",Some(EXEC),3,"reviewing",1),("task-b",None,0,"planning",0)] {
                conn.execute("INSERT INTO plan_execute_runs(id,owner_id,planner_id,executor_id,config,task,state,round) VALUES (?1,?2,?2,?3,'{}',?1,?4,?5)",
                    rusqlite::params![id,PLAN,executor,state,round]).unwrap();
                conn.execute("INSERT INTO plan_execute_tasks(parent_id,run_id,position,name,dispatch_id) VALUES ('run',?1,?2,?1,?1)", rusqlite::params![id,position]).unwrap();
            }
            conn.execute("UPDATE sessions SET permission_mode='skip',worktree_path='/workspace/executor' WHERE id=?1", [EXEC]).unwrap();
        }
        for target in [PLAN, "owner", EXEC] {
            let result = list(&app,"caller",target).unwrap();
            let workflows = result["workflows"].as_array().unwrap();
            assert_eq!(workflows.len(), 1);
            assert_eq!(workflows[0]["run"]["id"], "run");
            let tasks = workflows[0]["tasks"].as_array().unwrap();
            assert_eq!(tasks.len(), 2);
            assert_eq!(tasks[0]["run"]["id"], "task-b");
            assert!(tasks[0]["executor"].is_null());
            assert_eq!(tasks[1]["run"]["round"], 3);
            assert_eq!(tasks[1]["executor"]["permissionMode"], "skip");
            assert_eq!(tasks[1]["executor"]["worktreePath"], "/workspace/executor");
        }
        app.db().conn.lock().unwrap().execute("UPDATE sessions SET archived_at=456 WHERE id=?1", [PLAN]).unwrap();
        assert_eq!(list(&app,"caller",PLAN).unwrap()["workflows"][0]["planner"]["archivedAt"], 456);
        cleanup(app);
    }

    #[test]
    fn workflow_query_keeps_ordinary_children_distinct_and_validates_cli_targets() {
        let app = fixture();
        let result = list(&app,"caller","legacy").unwrap();
        assert_eq!(result["workflows"], json!([]));
        assert_eq!(result["children"].as_array().unwrap().len(), 2);
        assert_eq!(result["children"][0]["kind"], "terminal");
        assert!(list(&app,"caller","child").unwrap_err().contains("Ambiguous"));
        assert!(list(&app,"caller","missing").is_err());
        for args in [vec!["--round".into()],vec!["legacy".into(),"extra".into()],vec![" ".into()]] {
            assert!(list_request("caller",&args).is_err());
        }
        let req = list_request("caller", &["Ordinary parent".into()]).unwrap();
        assert_eq!(req.run_id, "Ordinary parent");
        assert!(req.text.is_empty());
        cleanup(app);
    }

    #[test]
    fn orchestration_info_returns_roles_split_tasks_reviewer_and_tree_annotations() {
        let app = fixture();
        const REVIEWER: &str = "33333333-3333-4333-8333-333333333333";
        const EXEC2: &str = "44444444-4444-4444-8444-444444444444";
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute(
                "INSERT INTO sessions(id,project_id,group_id,name,kind,engine,parent_session_id,cwd,created_at) VALUES (?1,'p','g','Audit Session','antigravity','chat',?2,'/workspace',124)",
                rusqlite::params![REVIEWER, PLAN],
            ).unwrap();
            conn.execute(
                "INSERT INTO sessions(id,project_id,group_id,name,kind,engine,parent_session_id,cwd,worktree_path,created_at) VALUES (?1,'p','g','Exec Two','claude','chat',?2,'/workspace/wt2','/workspace/wt2',125)",
                rusqlite::params![EXEC2, PLAN],
            ).unwrap();
            conn.execute(
                "UPDATE sessions SET kind='antigravity',engine='chat' WHERE id=?1",
                [PLAN],
            ).unwrap();
            conn.execute(
                "UPDATE sessions SET engine='chat' WHERE id=?1",
                [EXEC],
            ).unwrap();
            conn.execute(
                "UPDATE plan_execute_runs SET executor_id=NULL,reviewer_id=?1,review_status='pending',config='{\"splitTasks\":true,\"reviewEnabled\":true,\"worktreeMode\":\"each\"}' WHERE id='run'",
                [REVIEWER],
            ).unwrap();
            for (id, name, exec_id, round, state, pos) in [
                ("task-1", "First task", Some(EXEC), 2, "reviewing", 0),
                ("task-2", "Second task", Some(EXEC2), 1, "executing", 1),
            ] {
                conn.execute(
                    "INSERT INTO plan_execute_runs(id,owner_id,planner_id,executor_id,reviewer_id,review_status,config,task,state,round,summary) VALUES (?1,?2,?2,?3,?4,'pending','{}',?5,?6,?7,'')",
                    rusqlite::params![id, PLAN, exec_id, REVIEWER, name, state, round],
                ).unwrap();
                conn.execute(
                    "INSERT INTO plan_execute_tasks(parent_id,run_id,position,name,dispatch_id) VALUES ('run',?1,?2,?3,?1)",
                    rusqlite::params![id, pos, name],
                ).unwrap();
            }
            // Add a finished workflow owned by the same planner to verify active-first ordering.
            conn.execute(
                "INSERT INTO plan_execute_runs(id,owner_id,planner_id,executor_id,config,task,state,round,summary) VALUES ('ended-run',?1,?1,?2,'{\"reviewEnabled\":false}','Old task','completed',1,'Done')",
                rusqlite::params![PLAN, EXEC],
            ).unwrap();
        }

        // Tree annotations should mark all workflow participants and leave ordinary sessions unset.
        let tree = crate::db::repo::list_tree(&app.db().conn.lock().unwrap()).unwrap();
        let role_of = |id: &str| {
            tree.sessions
                .iter()
                .find(|s| s.id == id)
                .and_then(|s| s.orchestration_role.as_deref())
                .map(str::to_owned)
        };
        assert_eq!(role_of(PLAN).as_deref(), Some("planner"));
        assert_eq!(role_of(REVIEWER).as_deref(), Some("reviewer"));
        assert_eq!(role_of(EXEC).as_deref(), Some("executor"));
        assert_eq!(role_of(EXEC2).as_deref(), Some("executor"));
        assert_eq!(role_of("owner").as_deref(), Some("owner"));
        assert_eq!(role_of("legacy"), None);

        // Active workflow appears before completed workflow when querying the planner.
        let plan_info = info(&app, PLAN).unwrap();
        let workflows = plan_info["workflows"].as_array().unwrap();
        assert_eq!(workflows.len(), 2);
        assert_eq!(workflows[0]["id"], "run");
        assert_eq!(workflows[0]["currentRoles"], json!(["planner"]));
        assert_eq!(workflows[0]["planner"]["kind"], "antigravity");
        assert_eq!(workflows[0]["reviewer"]["id"], REVIEWER);
        assert_eq!(workflows[0]["reviewer"]["name"], "Audit Session");
        assert_eq!(workflows[0]["owner"]["id"], "owner");
        assert_eq!(workflows[0]["tasks"].as_array().unwrap().len(), 2);
        assert_eq!(workflows[0]["tasks"][0]["executor"]["id"], EXEC);
        assert_eq!(workflows[0]["tasks"][1]["executor"]["id"], EXEC2);
        assert_eq!(workflows[0]["tasks"][1]["executor"]["worktreePath"], "/workspace/wt2");
        assert_eq!(workflows[1]["id"], "ended-run");
        assert_eq!(workflows[1]["state"], "completed");

        // Querying from the reviewer and executor perspectives reports their respective roles.
        let rev_info = info(&app, REVIEWER).unwrap();
        assert_eq!(rev_info["workflows"][0]["currentRoles"], json!(["reviewer"]));
        let exec2_info = info(&app, EXEC2).unwrap();
        assert_eq!(exec2_info["workflows"][0]["currentRoles"], json!(["executor"]));
        assert_eq!(exec2_info["workflows"][0]["planner"]["id"], PLAN);

        // Ordinary sessions return an empty list; unknown sessions return an error.
        assert_eq!(info(&app, "legacy").unwrap()["workflows"], json!([]));
        assert!(info(&app, "does-not-exist").is_err());
        cleanup(app);
    }
}
