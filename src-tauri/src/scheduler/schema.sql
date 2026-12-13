CREATE TABLE IF NOT EXISTS scheduled_tasks (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 1,
    task_kind TEXT NOT NULL CHECK (task_kind IN ('command', 'agent')),
    schedule_kind TEXT NOT NULL CHECK (schedule_kind IN ('cron', 'interval', 'once')),
    cron_expr TEXT,
    interval_secs INTEGER,
    once_at INTEGER,
    missed_policy TEXT NOT NULL DEFAULT 'skip' CHECK (missed_policy IN ('skip', 'run_once')),
    project_id TEXT,
    cwd TEXT,
    command TEXT,
    shell TEXT,
    env_json TEXT,
    timeout_secs INTEGER NOT NULL DEFAULT 300,
    agent_kind TEXT,
    agent_prompt TEXT,
    agent_model TEXT,
    agent_effort TEXT,
    agent_permission_mode TEXT,
    session_mode TEXT NOT NULL DEFAULT 'new' CHECK (session_mode IN ('new', 'reuse')),
    target_session_id TEXT,
    next_run_at INTEGER,
    last_run_at INTEGER,
    last_status TEXT,
    last_run_id TEXT,
    last_error TEXT,
    run_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_due
    ON scheduled_tasks(enabled, next_run_at);

CREATE TABLE IF NOT EXISTS scheduled_task_runs (
    id TEXT PRIMARY KEY,
    task_id TEXT NOT NULL REFERENCES scheduled_tasks(id) ON DELETE CASCADE,
    trigger_source TEXT NOT NULL DEFAULT 'schedule',
    status TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    finished_at INTEGER,
    duration_ms INTEGER,
    exit_code INTEGER,
    output TEXT NOT NULL DEFAULT '',
    error TEXT,
    session_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_scheduled_task_runs_task
    ON scheduled_task_runs(task_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_scheduled_task_runs_status
    ON scheduled_task_runs(status);
