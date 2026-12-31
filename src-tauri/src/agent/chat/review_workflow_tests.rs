// Optional review regressions use inert peers and explicitly missing provider binaries.
fn review_fixture(enabled: bool) -> AppCtx {
    let (app, _, _) = plan_execute_fixture();
    match &app {
        AppCtx::Headless(host) => host.set_hooks(crate::agent::server::HookServer {port:0,token:"fixture".into()}),
        #[cfg(feature="gui")] _ => unreachable!(),
    }
    {
        let conn = app.db().conn.lock().unwrap();
        conn.execute("UPDATE plan_execute_runs SET config=?1,review_status=?2 WHERE id='run'",rusqlite::params![
            json!({"reviewEnabled":enabled,"plan":{"agent":"claude"},"exec":{"agent":"claude"},"review":{"agent":"claude","model":"review-model","effort":"high"}}).to_string(),
            if enabled {"pending"} else {"not_enabled"}]).unwrap();
        conn.execute("INSERT INTO app_settings(key,value,updated_at) VALUES ('vlx-settings',?1,0)",
            [json!({"agentDefaults":{"claude":{"path":"/nonexistent/velaterm-review-test-agent"}}}).to_string()]).unwrap();
    }
    app
}

fn review_cleanup(app: AppCtx) {
    let ids: Vec<String> = app.chat().sessions.lock().unwrap().keys().cloned().collect();
    for id in ids { app.chat().stop(&app,&id).unwrap(); }
    let dir = app.data_dir().unwrap(); drop(app); std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn optional_review_fans_out_retries_failed_target_and_separates_acceptance_from_finish() {
    let _state_guard = crate::session_state::test_lock();
    use crate::agent::plan_execute as flow;
    let app = review_fixture(true);
    flow::action(&app,&flow_request("planner","dispatch",1,"Implement")).unwrap();
    let report = flow_request("executor","report",1,"Delivered /tmp/result; evidence /tmp/check.log; no remaining work");
    assert!(tell_report(&app,&report).unwrap_err().contains("saved"));
    let status = flow::action(&app,&flow_request("planner","status",0,"")).unwrap();
    let reviewer = status["run"]["reviewerId"].as_str().unwrap().to_owned();
    assert_ne!(reviewer,"planner");
    assert_eq!(status["run"]["state"],"reviewing");
    let saved = crate::db::repo::get_session(&app.db().conn.lock().unwrap(),&reviewer).unwrap().unwrap();
    assert_eq!(saved.parent_session_id.as_deref(),Some("planner"));
    assert_eq!(crate::agent::session_settings::stored(&app.db().conn.lock().unwrap(),&reviewer).unwrap().unwrap().0.model.as_deref(),Some("review-model"));
    let before = app.chat().snapshot("planner").rows.len();
    let notice = serde_json::to_value(app.chat().snapshot("planner")).unwrap();
    assert!(notice["rows"].as_array().unwrap().iter().any(|r|r["text"].as_str().unwrap_or("").contains(&report.message_id)));
    assert!(!notice.to_string().contains("Delivered /tmp/result"));
    menu_peer(&app,&reviewer);
    let delivery = tell_report(&app,&report).unwrap();
    assert_eq!(delivery["deliveries"].as_array().unwrap().len(),2);
    tell_report(&app,&report).unwrap();
    assert_eq!(app.chat().snapshot("planner").rows.len(),before);
    assert_eq!(app.chat().snapshot(&reviewer).rows.len(),1);
    let mut read = flow_request("planner","read-report",1,""); read.message_id = report.message_id.clone();
    assert!(flow::action(&app,&read).unwrap()["wire"].as_str().unwrap().contains("Delivered /tmp/result"));
    assert!(flow::action(&app,&flow_request("planner","accept",1,"Bypass")).is_err());
    assert!(flow::action(&app,&flow_request("planner","finish",1,"Bypass")).is_err());
    assert!(flow::action(&app,&flow_request("executor","accept",1,"Bypass")).is_err());
    let correction = flow_request(&reviewer,"dispatch",2,"Fix validation; check /tmp/result");
    let corrected = flow::action(&app,&correction).unwrap();
    assert_eq!(corrected["run"]["reviewStatus"],"changes_requested");
    assert_eq!(corrected["run"]["executorId"],"executor");
    assert_eq!(corrected["deliveries"].as_array().unwrap().len(),2);
    assert!(tell_report(&app,&report).unwrap_err().contains("earlier"));
    tell_report(&app,&flow_request("executor","report",2,"Corrected; evidence new-check.log")).unwrap();
    assert_eq!(flow::action(&app,&flow_request(&reviewer,"accept",2,"Inspected changes and evidence; passed")).unwrap()["run"]["state"],"summarizing");
    assert!(flow::action(&app,&flow_request("executor","finish",2,"Bypass")).is_err());
    let done = flow::action(&app,&flow_request("planner","finish",2,"Delivered and independently reviewed")).unwrap();
    assert_eq!(done["run"]["state"],"completed");
    assert_eq!(done["run"]["reviewStatus"],"passed");
    assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions",[],|r|r.get::<_,i64>(0)).unwrap(),4);
    review_cleanup(app);
}

#[test]
fn optional_review_disabled_reports_and_supplements_go_to_plan_without_review_role() {
    let _state_guard = crate::session_state::test_lock();
    use crate::agent::plan_execute as flow;
    let app = review_fixture(false);
    flow::action(&app,&flow_request("planner","dispatch",1,"Implement")).unwrap();
    let first = tell_report(&app,&flow_request("executor","report",1,"Partial: remaining delivery step")).unwrap();
    assert_eq!(first["targetSessionId"],"planner");
    assert_eq!(first["run"]["state"],"summarizing");
    assert_eq!(first["run"]["reviewStatus"],"not_enabled");
    tell_report(&app,&flow_request("executor","report",1,"Supplemented missing evidence path")).unwrap();
    flow::action(&app,&flow_request("planner","dispatch",2,"Complete reported delivery step")).unwrap();
    assert!(flow::action(&app,&flow_request("planner","finish",2,"No report yet")).is_err());
    assert!(flow::action(&app,&flow_request("planner","accept",2,"Must not review")).is_err());
    flow::action(&app,&flow_request("executor","block",2,"Missing input")).unwrap();
    tell_report(&app,&flow_request("executor","report",2,"Delivered; verification evidence /tmp/output.log")).unwrap();
    let done = flow::action(&app,&flow_request("planner","finish",2,"Collected reported deliverables")).unwrap();
    assert!(done["run"]["summary"].as_str().unwrap().contains("No independent review"));
    assert!(done["run"]["reviewerId"].is_null());
    assert_eq!(app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions",[],|r|r.get::<_,i64>(0)).unwrap(),3);
    review_cleanup(app);
}

#[test]
fn optional_review_split_shares_reviewer_and_requires_integrated_delivery_review() {
    let _state_guard = crate::session_state::test_lock();
    use crate::agent::plan_execute::{self as flow,split};
    for enabled in [false,true] {
        let app = review_fixture(enabled);
        app.db().conn.lock().unwrap().execute("UPDATE plan_execute_runs SET executor_id=NULL,config=json_set(config,'$.splitTasks',json('true')) WHERE id='run'",[]).unwrap();
        let proposal = split_propose(&app);
        let tasks = split::read(&app,"run").unwrap()["tasks"].as_array().unwrap()[..2].to_vec();
        let confirmation = serde_json::from_value(json!({"runId":"run","proposalId":proposal.message_id,"tasks":tasks})).unwrap();
        let launch = split::confirm(&app,&confirmation).unwrap();
        for task in launch["tasks"].as_array().unwrap() {
            menu_peer(&app,task["run"]["executorId"].as_str().unwrap());
        }
        split::confirm(&app,&confirmation).unwrap();
        let mut reviewer = None;
        for task in launch["tasks"].as_array().unwrap() {
            let id = task["run"]["id"].as_str().unwrap();
            let exec = task["run"]["executorId"].as_str().unwrap();
            let mut req = flow_request(exec,"report",1,"Delivered task, evidence and integration output"); req.run_id = id.into();
            let report = tell_report(&app,&req);
            if enabled {
                if reviewer.is_none() {
                    assert!(report.is_err());
                    let status = flow::action(&app,&flow_request("planner","status",0,"")).unwrap();
                    reviewer = Some(status["run"]["reviewerId"].as_str().unwrap().to_owned());
                    menu_peer(&app,reviewer.as_deref().unwrap());
                    tell_report(&app,&req).unwrap();
                } else { report.unwrap(); }
                let mut accept = flow_request(reviewer.as_deref().unwrap(),"accept",1,"Task reviewed"); accept.run_id = id.into();
                flow::action(&app,&accept).unwrap();
            } else { report.unwrap(); }
            let mut finish = flow_request("planner","finish",1,"Task summary"); finish.run_id = id.into();
            flow::action(&app,&finish).unwrap();
        }
        let status = flow::action(&app,&flow_request("planner","status",0,"")).unwrap();
        assert_eq!(status["run"]["state"],if enabled {"reviewing"} else {"summarizing"});
        if enabled {
            assert!(flow::action(&app,&flow_request("planner","finish",1,"Too soon")).is_err());
            for task in status["tasks"].as_array().unwrap() { assert_eq!(task["run"]["reviewerId"],reviewer.as_deref().unwrap()); }
            flow::action(&app,&flow_request(reviewer.as_deref().unwrap(),"accept",1,"Integrated delivery reviewed")).unwrap();
            // New work invalidates both task and overall acceptance and reuses the assigned peers.
            let id = status["tasks"][0]["run"]["id"].as_str().unwrap();
            let exec = status["tasks"][0]["run"]["executorId"].as_str().unwrap();
            let mut fix = flow_request(reviewer.as_deref().unwrap(),"dispatch",2,"Integrated defect: fix interface"); fix.run_id = id.into();
            flow::action(&app,&fix).unwrap();
            assert!(flow::action(&app,&flow_request("planner","finish",1,"Stale pass")).is_err());
            let mut report = flow_request(exec,"report",2,"Fixed interface; new integration evidence"); report.run_id = id.into(); tell_report(&app,&report).unwrap();
            let mut pass = flow_request(reviewer.as_deref().unwrap(),"accept",2,"Interface reviewed"); pass.run_id = id.into(); flow::action(&app,&pass).unwrap();
            let mut finish = flow_request("planner","finish",2,"Corrected task summary"); finish.run_id = id.into(); flow::action(&app,&finish).unwrap();
            flow::action(&app,&flow_request(reviewer.as_deref().unwrap(),"accept",1,"New integrated delivery reviewed")).unwrap();
        }
        let done = flow::action(&app,&flow_request("planner","finish",1,"Complete original request collected")).unwrap();
        assert_eq!(done["run"]["state"],"completed");
        review_cleanup(app);
    }
}

#[test]
fn optional_review_schema_migration_preserves_legacy_records() {
    use crate::agent::plan_execute as flow;
    let conn = rusqlite::Connection::open_in_memory().unwrap();
    conn.execute_batch("CREATE TABLE plan_execute_runs(id TEXT PRIMARY KEY,owner_id TEXT,planner_id TEXT,executor_id TEXT,config TEXT,task TEXT,state TEXT,round INTEGER,summary TEXT); INSERT INTO plan_execute_runs VALUES ('legacy','owner','plan','exec','{}','Task','reviewing',2,'Original report');").unwrap();
    flow::migrate(&conn).unwrap(); flow::migrate(&conn).unwrap();
    let saved: (Option<String>,String,String) = conn.query_row("SELECT reviewer_id,review_status,summary FROM plan_execute_runs",[],|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?))).unwrap();
    assert_eq!(saved,(None,"legacy".into(),"Original report".into()));
}

#[test]
fn optional_review_retries_only_missing_plan_notices_after_review_advanced_the_round() {
    let _state_guard = crate::session_state::test_lock();
    use crate::agent::plan_execute as flow;
    let app = review_fixture(true);
    flow::action(&app,&flow_request("planner","dispatch",1,"Implement")).unwrap();
    let initial = flow_request("executor","report",1,"Initial result");
    assert!(tell_report(&app,&initial).is_err());
    let status = flow::action(&app,&flow_request("planner","status",0,"")).unwrap();
    let reviewer = status["run"]["reviewerId"].as_str().unwrap().to_owned();
    menu_peer(&app,&reviewer); tell_report(&app,&initial).unwrap();
    app.chat().stop(&app,"planner").unwrap();
    app.db().conn.lock().unwrap().execute("UPDATE sessions SET agent_path='/missing/review-plan-fixture' WHERE id='planner'",[]).unwrap();
    let supplement = flow_request("executor","report",1,"Supplemental current-round evidence");
    assert!(tell_report(&app,&supplement).unwrap_err().contains("saved"));
    let correction = flow_request(&reviewer,"dispatch",2,"Fix the reported problem");
    assert!(flow::action(&app,&correction).is_err());
    assert_eq!(flow::action(&app,&flow_request("executor","status",0,"")).unwrap()["run"]["round"],2);
    let before = serde_json::to_value(app.chat().snapshot(&reviewer)).unwrap();
    menu_peer(&app,"planner");
    let result = tell_report(&app,&supplement).unwrap();
    assert_eq!(result["run"]["round"],2);
    assert_eq!(serde_json::to_value(app.chat().snapshot(&reviewer)).unwrap()["rows"],before["rows"]);
    assert_eq!(serde_json::to_value(app.chat().snapshot(&reviewer)).unwrap()["queue"],before["queue"]);
    assert!(tell_report(&app,&initial).unwrap_err().contains("earlier"));
    assert_eq!(flow::action(&app,&correction).unwrap()["run"]["round"],2);
    review_cleanup(app);
}

fn v2_review_fixture(enabled: bool) -> AppCtx {
    let app = review_fixture(enabled);
    app.db()
        .conn
        .lock()
        .unwrap()
        .execute(
            "UPDATE plan_execute_runs SET config = json_set(config, '$.protocolVersion', 2) WHERE id = 'run'",
            [],
        )
        .unwrap();
    crate::agent::plan_execute::sync_session_states(&app);
    app
}

fn attach_pipe(proc: &Arc<ChatProcess>) -> (std::process::Child, std::io::BufReader<std::process::ChildStdout>) {
    let mut child = Command::new("cat")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    *proc.stdin.lock().unwrap() = child.stdin.take();
    let reader = std::io::BufReader::new(child.stdout.take().unwrap());
    (child, reader)
}

#[test]
fn v2_centralized_single_task_enforces_hub_routing_review_reject_and_tell_guardrails() {
    let _state_guard = crate::session_state::test_lock();
    use crate::agent::plan_execute as flow;
    let app = v2_review_fixture(true);

    // Before round-1 dispatch, executor stands by at round 0.
    assert_eq!(
        crate::session_state::snapshot()["executor"].workflow_wait.as_deref(),
        Some("exec_standby")
    );

    let d1 = flow::action(&app, &flow_request("planner", "dispatch", 1, "Implement feature")).unwrap();
    assert_eq!(d1["run"]["state"], "executing");
    assert_eq!(
        crate::session_state::snapshot()["executor"].workflow_wait.as_deref(),
        Some("exec_active")
    );

    // Verify v2 protocol text was injected on round 1.
    let exec_msg = serde_json::to_value(app.chat().snapshot("executor")).unwrap();
    assert!(exec_msg["rows"][0]["text"]
        .as_str()
        .unwrap()
        .contains("Hub-and-spoke communication and permission rules"));

    // Ordinary vtell guardrail: active v2 executor can talk to planner, never to another chat peer.
    app.db()
        .conn
        .lock()
        .unwrap()
        .execute(
            "INSERT INTO sessions(id,project_id,name,kind,engine,permission_mode,created_at) VALUES ('peer-chat','p','Peer Chat','claude','chat','default',0)",
            [],
        )
        .unwrap();
    let blocked_tell = crate::agent::tell::send(
        &app,
        &crate::agent::tell::Request {
            session_id: "executor".into(),
            target: Some("peer-chat".into()),
            report: false,
            steer: false,
            round: None,
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            text: "Bypass planner".into(),
        },
    )
    .unwrap_err();
    assert!(blocked_tell.contains("only send messages to its planning session"));
    crate::agent::tell::send(
        &app,
        &crate::agent::tell::Request {
            session_id: "executor".into(),
            target: Some("planner".into()),
            report: false,
            steer: false,
            round: None,
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            text: "Progress update to planner".into(),
        },
    )
    .unwrap();

    // Explicit --report target other than planner is rejected in v2.
    let wrong_target = crate::agent::tell::send(
        &app,
        &crate::agent::tell::Request {
            session_id: "executor".into(),
            target: Some("peer-chat".into()),
            report: true,
            steer: false,
            round: Some(1),
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            text: "Wrong target report".into(),
        },
    )
    .unwrap_err();
    assert!(wrong_target.contains("planning session"));

    // vtell --report delivers exclusively to planner, transitions to `reported`, and does not create reviewer yet.
    let rep1_req = flow_request("executor", "report", 1, "Implemented module; tests pass");
    let rep1 = tell_report(&app, &rep1_req).unwrap();
    assert_eq!(rep1["targetSessionId"], "planner");
    assert_eq!(rep1["run"]["state"], "reported");
    assert!(rep1["run"]["reviewerId"].is_null());
    assert_eq!(rep1["deliveries"].as_array().unwrap().len(), 1);

    // Mandatory review blocks finish before vflow review + accept.
    assert!(flow::action(&app, &flow_request("planner", "finish", 1, "Premature finish"))
        .unwrap_err()
        .contains("vflow review"));

    // Planner triggers vflow review -> reviewer created -> attach peer -> replay succeeds.
    let rev1_req = flow_request("planner", "review", 1, "Verify module edge cases");
    assert!(flow::action(&app, &rev1_req).unwrap_err().contains("saved"));
    let st = flow::action(&app, &flow_request("planner", "status", 0, "")).unwrap();
    let reviewer = st["run"]["reviewerId"].as_str().unwrap().to_owned();
    assert_eq!(st["run"]["state"], "reviewing");
    assert_eq!(st["run"]["reviewStatus"], "pending");
    assert_eq!(
        crate::session_state::snapshot()[&reviewer].workflow_wait.as_deref(),
        Some("reviewer")
    );
    menu_peer(&app, &reviewer);
    flow::action(&app, &rev1_req).unwrap();

    // Verify read-only audit metadata header was injected into the reviewer prompt.
    let rev_snap = serde_json::to_value(app.chat().snapshot(&reviewer)).unwrap();
    let rev_text = rev_snap["rows"][0]["text"].as_str().unwrap();
    assert!(rev_text.contains("Executor session ID: executor"));
    assert!(rev_text.contains(&format!("Latest report message ID: {}", rep1_req.message_id)));
    assert!(rev_text.contains("vflow read-report"));

    // Reviewer cannot message executor directly via ordinary vtell, nor dispatch to executor via vflow dispatch.
    assert!(crate::agent::tell::send(
        &app,
        &crate::agent::tell::Request {
            session_id: reviewer.clone(),
            target: Some("executor".into()),
            report: false,
            steer: false,
            round: None,
            message_id: format!("msg-{}", uuid::Uuid::new_v4()),
            text: "Direct DM".into(),
        },
    )
    .unwrap_err()
    .contains("only send messages to its planning session"));
    assert!(flow::action(&app, &flow_request(&reviewer, "dispatch", 2, "Direct dispatch"))
        .unwrap_err()
        .contains("vflow reject"));

    // Reviewer rejects round 1 -> returns exclusively to planner, state `reported`, reviewStatus `changes_requested`.
    let rejected = flow::action(&app, &flow_request(&reviewer, "reject", 1, "Missing null guard")).unwrap();
    assert_eq!(rejected["targetSessionId"], "planner");
    assert_eq!(rejected["run"]["state"], "reported");
    assert_eq!(rejected["run"]["reviewStatus"], "changes_requested");
    assert!(flow::action(&app, &flow_request("planner", "finish", 1, "Still rejected")).is_err());

    // Planner dispatches round 2 -> executor reports -> planner calls vflow review -> reviewer accepts -> planner finishes.
    flow::action(&app, &flow_request("planner", "dispatch", 2, "Add null guard")).unwrap();
    tell_report(&app, &flow_request("executor", "report", 2, "Added null guard and unit test")).unwrap();
    flow::action(&app, &flow_request("planner", "review", 2, "Re-verify null guard")).unwrap();
    let accepted = flow::action(&app, &flow_request(&reviewer, "accept", 2, "Verified clean")).unwrap();
    assert_eq!(accepted["targetSessionId"], "planner");
    assert_eq!(accepted["run"]["state"], "summarizing");
    assert_eq!(accepted["run"]["reviewStatus"], "passed");

    let finished = flow::action(&app, &flow_request("planner", "finish", 2, "Delivered after review")).unwrap();
    assert_eq!(finished["run"]["state"], "completed");
    assert_eq!(finished["run"]["reviewStatus"], "passed");
    review_cleanup(app);
}

#[test]
fn v2_review_action_rejected_when_review_disabled_and_finish_succeeds_from_reported() {
    let _state_guard = crate::session_state::test_lock();
    use crate::agent::plan_execute::{self as flow, split};

    // 1. Single-task v2 workflow with reviewEnabled == false.
    let app = v2_review_fixture(false);
    flow::action(&app, &flow_request("planner", "dispatch", 1, "Implement quick task")).unwrap();
    let exec_msg = serde_json::to_value(app.chat().snapshot("executor")).unwrap();
    let injected_proto = exec_msg["rows"][0]["text"].as_str().unwrap();
    assert!(injected_proto.contains("Independent review: disabled; vflow review is not available"));
    assert!(!injected_proto.to_ascii_lowercase().contains("on demand"));
    assert!(!injected_proto.to_ascii_lowercase().contains("on-demand"));

    let rep = tell_report(&app, &flow_request("executor", "report", 1, "Quick task ready")).unwrap();
    assert_eq!(rep["run"]["state"], "reported");
    assert_eq!(rep["run"]["reviewStatus"], "not_enabled");

    // Calling vflow review when reviewEnabled == false must be rejected without creating a reviewer.
    let err = flow::action(&app, &flow_request("planner", "review", 1, "Spot-check security")).unwrap_err();
    assert!(err.contains("Independent review is disabled"), "unexpected error: {err}");
    let st = flow::action(&app, &flow_request("planner", "status", 0, "")).unwrap();
    assert!(st["run"]["reviewerId"].is_null());
    assert_eq!(st["run"]["state"], "reported");
    assert_eq!(st["run"]["reviewStatus"], "not_enabled");
    assert_eq!(
        app.db().conn.lock().unwrap().query_row("SELECT count(*) FROM sessions", [], |r| r.get::<_, i64>(0)).unwrap(),
        3
    );

    // Planner can finish directly from reported with the no-independent-review notice.
    let done = flow::action(&app, &flow_request("planner", "finish", 1, "Delivered without review")).unwrap();
    assert_eq!(done["run"]["state"], "completed");
    assert_eq!(done["run"]["reviewStatus"], "not_enabled");
    assert!(done["run"]["summary"].as_str().unwrap().contains("No independent review was performed"));
    review_cleanup(app);

    // 2. Split-task v2 workflow with reviewEnabled == false.
    let app = v2_review_fixture(false);
    app.db()
        .conn
        .lock()
        .unwrap()
        .execute(
            "UPDATE plan_execute_runs SET executor_id=NULL,config=json_set(config,'$.splitTasks',json('true')) WHERE id='run'",
            [],
        )
        .unwrap();
    let proposal = split_propose(&app);
    let tasks = split::read(&app, "run").unwrap()["tasks"].as_array().unwrap()[..2].to_vec();
    let confirmation = serde_json::from_value(json!({"runId":"run","proposalId":proposal.message_id,"tasks":tasks})).unwrap();
    let launch = split::confirm(&app, &confirmation).unwrap();
    for task in launch["tasks"].as_array().unwrap() {
        menu_peer(&app, task["run"]["executorId"].as_str().unwrap());
    }
    split::confirm(&app, &confirmation).unwrap();

    let plan_snap = serde_json::to_value(app.chat().snapshot("planner")).unwrap();
    let confirm_notice = plan_snap["rows"]
        .as_array()
        .unwrap()
        .last()
        .unwrap()["text"]
        .as_str()
        .unwrap();
    assert!(confirm_notice.contains("Independent review is disabled (`vflow review` is unavailable)"));
    assert!(!confirm_notice.to_ascii_lowercase().contains("on demand"));

    for task in launch["tasks"].as_array().unwrap() {
        let id = task["run"]["id"].as_str().unwrap();
        let exec = task["run"]["executorId"].as_str().unwrap();
        let mut rep_req = flow_request(exec, "report", 1, "Task ready");
        rep_req.run_id = id.into();
        tell_report(&app, &rep_req).unwrap();

        let mut rev_req = flow_request("planner", "review", 1, "Try child review");
        rev_req.run_id = id.into();
        assert!(flow::action(&app, &rev_req).unwrap_err().contains("Independent review is disabled"));

        let mut fin_req = flow_request("planner", "finish", 1, "Child task summary");
        fin_req.run_id = id.into();
        let fin = flow::action(&app, &fin_req).unwrap();
        assert_eq!(fin["run"]["state"], "completed");
        assert!(fin["run"]["reviewerId"].is_null());
    }

    let overall_st = flow::action(&app, &flow_request("planner", "status", 0, "")).unwrap();
    assert_eq!(overall_st["run"]["state"], "reported");
    assert_eq!(overall_st["run"]["reviewStatus"], "not_enabled");
    assert!(overall_st["run"]["reviewerId"].is_null());
    assert!(flow::action(&app, &flow_request("planner", "review", 1, "Try overall review"))
        .unwrap_err()
        .contains("Independent review is disabled"));

    let overall_done = flow::action(&app, &flow_request("planner", "finish", 1, "Overall delivery summary")).unwrap();
    assert_eq!(overall_done["run"]["state"], "completed");
    assert_eq!(overall_done["run"]["reviewStatus"], "not_enabled");
    assert!(overall_done["run"]["summary"].as_str().unwrap().contains("No independent review was performed"));
    review_cleanup(app);

    // 3. Pre-upgrade in-flight compatibility: an already-running reviewer can still complete its round,
    // while any new vflow review in subsequent rounds is blocked.
    let app = v2_review_fixture(false);
    flow::action(&app, &flow_request("planner", "dispatch", 1, "Round 1")).unwrap();
    tell_report(&app, &flow_request("executor", "report", 1, "Round 1 done")).unwrap();
    {
        let conn = app.db().conn.lock().unwrap();
        conn.execute(
            "INSERT INTO sessions(id,project_id,name,kind,engine,permission_mode,created_at) VALUES ('hist-rev','p','Review','claude','chat','default',0)",
            [],
        )
        .unwrap();
        conn.execute(
            "UPDATE plan_execute_runs SET reviewer_id='hist-rev',state='reviewing',review_status='pending' WHERE id='run'",
            [],
        )
        .unwrap();
    }
    menu_peer(&app, "hist-rev");
    assert!(flow::action(&app, &flow_request("planner", "finish", 1, "Skip pending"))
        .unwrap_err()
        .contains("existing review is pending"));
    flow::action(&app, &flow_request("hist-rev", "reject", 1, "Fix edge case")).unwrap();
    flow::action(&app, &flow_request("planner", "dispatch", 2, "Fix edge case in round 2")).unwrap();
    tell_report(&app, &flow_request("executor", "report", 2, "Fixed in round 2")).unwrap();
    assert!(flow::action(&app, &flow_request("planner", "review", 2, "Re-trigger review"))
        .unwrap_err()
        .contains("Independent review is disabled"));
    let round2_done = flow::action(&app, &flow_request("planner", "finish", 2, "Round 2 delivered")).unwrap();
    assert_eq!(round2_done["run"]["state"], "completed");
    assert_eq!(round2_done["run"]["reviewStatus"], "not_enabled");
    review_cleanup(app);
}

#[test]
fn v2_intercepts_ask_user_question_across_all_seven_agents_and_delegates_runtime_permissions() {
    let _state_guard = crate::session_state::test_lock();
    use crate::agent::plan_execute as flow;
    use std::io::BufRead;

    let app = v2_review_fixture(false);
    flow::action(&app, &flow_request("planner", "dispatch", 1, "Run across agents")).unwrap();

    // 1. Verify AskUserQuestion interception across all 7 orchestration-capable agents on active v2 executor.
    // (a) Claude
    {
        let proc = inert_process(SessionKind::Claude);
        let (mut child, mut reader) = attach_pipe(&proc);
        app.chat().sessions.lock().unwrap().insert("executor".into(), proc.clone());
        handle_control_request(
            &app,
            "executor",
            &proc,
            "claude-q-1",
            json!({
                "subtype": "can_use_tool",
                "tool_name": "AskUserQuestion",
                "input": {"questions": [{"question": "Which DB?"}]},
            }),
        );
        assert!(proc.permissions.lock().unwrap().is_empty());
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let reply: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(reply["response"]["response"]["behavior"], "deny");
        assert!(reply["response"]["response"]["message"]
            .as_str()
            .unwrap()
            .contains("vflow block"));
        *proc.stdin.lock().unwrap() = None;
        let _ = child.kill();
        let _ = child.wait();
    }

    // (b) Codex
    {
        let proc = inert_process(SessionKind::Codex);
        let (mut child, mut reader) = attach_pipe(&proc);
        app.chat().sessions.lock().unwrap().insert("executor".into(), proc.clone());
        handle_line(
            &app,
            "executor",
            &proc,
            &json!({
                "id": "codex-q-1",
                "method": "item/tool/requestUserInput",
                "params": {
                    "itemId": "item-q-1",
                    "questions": [{"id": "q1", "question": "Which schema?"}],
                },
            })
            .to_string(),
        );
        assert!(proc.permissions.lock().unwrap().is_empty());
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let reply: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(reply["id"], "codex-q-1");
        assert_eq!(reply["result"]["answers"], json!({}));
        *proc.stdin.lock().unwrap() = None;
        let _ = child.kill();
        let _ = child.wait();
    }

    // (c) Antigravity (ACP elicitation ask_question + interaction_permission)
    {
        let proc = inert_process(SessionKind::Antigravity);
        let (mut child, mut reader) = attach_pipe(&proc);
        app.chat().sessions.lock().unwrap().insert("executor".into(), proc.clone());
        handle_line(
            &app,
            "executor",
            &proc,
            &json!({
                "jsonrpc": "2.0",
                "id": 77,
                "method": "elicitation/create",
                "params": {
                    "mode": "form",
                    "message": "Choose target",
                    "requestedSchema": {
                        "type": "object",
                        "properties": {
                            "q1": {
                                "type": "string",
                                "title": "Choose target",
                                "oneOf": [
                                    {"const": "1", "title": "Staging"},
                                    {"const": "2", "title": "Prod"},
                                ],
                            },
                            "q1_other": {"type": "string", "title": "Other"},
                        },
                        "required": ["q1"],
                    },
                },
            })
            .to_string(),
        );
        assert!(proc.permissions.lock().unwrap().is_empty());
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let reply: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(reply["id"], 77);
        assert_eq!(reply["result"]["action"], "decline");
        *proc.stdin.lock().unwrap() = None;
        let _ = child.kill();
        let _ = child.wait();
    }

    // (d) OpenCode
    {
        let proc = inert_process(SessionKind::Opencode);
        app.chat().sessions.lock().unwrap().insert("executor".into(), proc.clone());
        opencode::handle_event(
            &app,
            "executor",
            &proc,
            json!({
                "type": "question.asked",
                "properties": {
                    "id": "oc-q-1",
                    "questions": [{"question": "Pick framework", "options": [{"label": "A"}]}],
                },
            }),
        );
        assert!(proc.permissions.lock().unwrap().is_empty());
    }

    // (e) Pi & (f) OMP
    for kind in [SessionKind::Pi, SessionKind::Omp] {
        let proc = inert_process(kind);
        let (mut child, mut reader) = attach_pipe(&proc);
        app.chat().sessions.lock().unwrap().insert("executor".into(), proc.clone());
        handle_line(
            &app,
            "executor",
            &proc,
            &json!({
                "type": "extension_ui_request",
                "id": "pi-q-1",
                "method": "select",
                "title": "Pick deployment",
                "options": ["Staging", "Production", "Canary"],
            })
            .to_string(),
        );
        assert!(proc.permissions.lock().unwrap().is_empty());
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let reply: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(reply["cancelled"], true);
        *proc.stdin.lock().unwrap() = None;
        let _ = child.kill();
        let _ = child.wait();
    }

    // (g) ZCode
    {
        let proc = inert_process(SessionKind::Zcode);
        *proc.agent_session_id.lock().unwrap() = Some("z-sess-1".into());
        let (mut child, mut reader) = attach_pipe(&proc);
        app.chat().sessions.lock().unwrap().insert("executor".into(), proc.clone());
        let frame = json!({
            "method": "v4/conversation/frame",
            "params": {
                "wireVersion": 3,
                "kind": "complete",
                "frame": {
                    "topic": "conversation/z-sess-1",
                    "fromSeq": 0,
                    "toSeq": 1,
                    "payload": {
                        "kind": "snapshot",
                        "snapshot": {
                            "revision": 1,
                            "logEpoch": "e1",
                            "control": {"phase": "running", "lastError": null},
                            "pendingInteractions": [{
                                "interactionId": "z-q-1",
                                "kind": "userInput",
                                "payload": {
                                    "kind": "userInput",
                                    "toolName": "AskUserQuestion",
                                    "prompt": "Choose mode",
                                },
                            }],
                            "rows": {"window": [], "totalCount": 0},
                        },
                    },
                },
            },
        })
        .to_string();
        handle_line(&app, "executor", &proc, &frame);
        assert!(proc.permissions.lock().unwrap().is_empty());
        let mut line = String::new();
        reader.read_line(&mut line).unwrap();
        let reply: Value = serde_json::from_str(&line).unwrap();
        assert_eq!(reply["params"]["type"], "resolveInteraction");
        *proc.stdin.lock().unwrap() = None;
        let _ = child.kill();
        let _ = child.wait();
    }

    // 2. Verify real runtime tool permission delegation to planner + zero-Pending worker invariant.
    let exec_proc = inert_process(SessionKind::Claude);
    let (mut exec_child, mut exec_reader) = attach_pipe(&exec_proc);
    app.chat().sessions.lock().unwrap().insert("executor".into(), exec_proc.clone());
    // Stop planner's own live process to prove an idle planner still receives delegated permissions & Pending!
    app.chat().stop(&app, "planner").unwrap();

    let planner_events = Arc::new(Mutex::new(Vec::<Value>::new()));
    let captured_planner = planner_events.clone();
    app.listen(&event_name("planner"), move |payload| {
        if let Ok(val) = serde_json::from_str::<Value>(payload) {
            captured_planner.lock().unwrap().push(val);
        }
    });

    handle_control_request(
        &app,
        "executor",
        &exec_proc,
        "perm-bash-1",
        json!({
            "subtype": "can_use_tool",
            "tool_name": "Bash",
            "description": "Run test suite",
            "input": {"command": "cargo test"},
        }),
    );

    // Worker holds the native permission, stays `working` without unread, and rejects manual Pending markers.
    assert!(exec_proc.permissions.lock().unwrap().contains_key("perm-bash-1"));
    crate::session_state::set_unread(&app, "executor", true);
    crate::session_state::mark_pending(&app, "executor");
    let states = crate::session_state::snapshot();
    assert_eq!(states["executor"].agent_state.as_deref(), Some("working"));
    assert!(!states["executor"].unread);

    // Planner elevates to `asking` + `unread = true` even while `workflow_wait == Some("children")` and idle.
    assert_eq!(states["planner"].workflow_wait.as_deref(), Some("children"));
    assert_eq!(states["planner"].agent_state.as_deref(), Some("asking"));
    assert!(states["planner"].unread);

    // Snapshot for idle planner includes `delegated_permissions`, and live `delegatedPermission` event fired.
    let snap = crate::command_core::chat_snapshot_control(&app, "planner", None).unwrap();
    assert_eq!(snap.delegated_permissions.len(), 1);
    assert_eq!(snap.delegated_permissions[0]["sessionId"], "executor");
    assert_eq!(snap.delegated_permissions[0]["role"], "executor");
    assert_eq!(snap.delegated_permissions[0]["request"]["id"], "perm-bash-1");
    assert!(planner_events
        .lock()
        .unwrap()
        .iter()
        .any(|e| e["type"] == "delegatedPermission" && e["delegated"]["request"]["id"] == "perm-bash-1"));

    // User clicks Allow in planner -> responds directly to worker's stdin, clears delegated card, restores planner state.
    app.chat()
        .respond_permission(&app, "executor", "perm-bash-1", true, None, None, None)
        .unwrap();
    let mut allow_line = String::new();
    exec_reader.read_line(&mut allow_line).unwrap();
    let allow_reply: Value = serde_json::from_str(&allow_line).unwrap();
    assert_eq!(allow_reply["response"]["response"]["behavior"], "allow");
    assert!(exec_proc.permissions.lock().unwrap().is_empty());

    let snap_after = crate::command_core::chat_snapshot_control(&app, "planner", None).unwrap();
    assert!(snap_after.delegated_permissions.is_empty());
    assert!(planner_events
        .lock()
        .unwrap()
        .iter()
        .any(|e| e["type"] == "delegatedPermissionResolved" && e["sessionId"] == "executor" && e["id"] == "perm-bash-1"));

    let states_after = crate::session_state::snapshot();
    assert_eq!(states_after["planner"].agent_state.as_deref(), Some("waiting"));
    assert_eq!(states_after["planner"].workflow_wait.as_deref(), Some("children"));
    assert!(!states_after["planner"].unread);

    *exec_proc.stdin.lock().unwrap() = None;
    let _ = exec_child.kill();
    let _ = exec_child.wait();
    review_cleanup(app);
}
