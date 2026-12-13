---
name: vcron
description: >-
  Manage built-in VelaTerm scheduled tasks (both shell command tasks and native Chat agent tasks
  for Antigravity, Claude, Codex, and all chat-capable agents). Create, list, inspect, enable,
  disable, manually trigger, cancel, or delete wall-clock cron, interval, and one-time schedules
  from inside any VelaTerm session. Inside an orchestration (planner) session, never use vcron to
  schedule checks on child session status — wait for child sessions to report back.
argument-hint: "list [--json] | get <id|name> | create --name <name> (--command <cmd> | --agent <kind> --prompt <text>) (--cron <expr> | --every <dur> | --once <unix-ts>) ... | enable|disable|run|runs|delete <id|name> | cancel <run-id>"
allowed-tools: Bash(vcron:*)
---

# vcron

`vcron` manages VelaTerm's built-in scheduled task engine. Tasks persist in SQLite and run on a
wall-clock scheduler while VelaTerm (desktop or headless `vela-server`) is running.

> **Orchestration constraint:** Inside an orchestration (planner) session, never create a `vcron` task (or any other timer/cron/polling job) to check or poll child, executor, or reviewer session status. Child sessions report back automatically; end your turn and wait unless the user explicitly asks you to check.

## List & Inspect

```bash
vcron list
vcron list --json
vcron get "Daily Digest"
vcron runs "Daily Digest" --limit 10
```

## Create a Regular Command Task

```bash
vcron create \
  --name "Disk Check" \
  --command "df -h /" \
  --cron "0 9 * * 1-5" \
  --cwd "/path/to/repo" \
  --timeout 120
```

## Create an Agent Scheduled Task

Supports `antigravity`, `claude`, `codex`, `opencode`, `pi`, `omp`, `copilot`, `cursor`, `kimi`, `grok`, `zcode`, `droid`, `amp`, and `deepseek`.

```bash
vcron create \
  --name "Nightly PR Review" \
  --agent antigravity \
  --prompt "Review all open PRs and summarize blockers." \
  --cron "0 22 * * 1-5" \
  --session-mode new \
  --missed run_once
```

- `--session-mode new` (default): creates a fresh Chat session for each run.
- `--session-mode reuse`: reuses the same persistent Chat session across runs.
- `--cron "<5-field>"` or `@hourly`/`@daily`/`@weekly`/`@monthly`
- `--every <duration>`: e.g. `30s`, `15m`, `2h`, `1d`
- `--once <unix-timestamp>`: runs once at the given Unix seconds timestamp, then disables itself.
- `--missed skip|run_once`: controls whether missed runs during sleep/shutdown are skipped or caught up once.

## Control & Execution

```bash
vcron run "Nightly PR Review"
vcron enable "Nightly PR Review"
vcron disable "Nightly PR Review"
vcron cancel <run-id>
vcron delete "Nightly PR Review"
```
