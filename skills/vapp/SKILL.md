---
name: vapp
description: >-
  Operate the VelaTerm app itself on the user's behalf: organize the sidebar (create collections and
  groups, import projects, rename, move, sort, archive or remove sessions, groups and projects), start,
  open or kill processes of sessions, bind existing chat sessions into a Plan/Execute orchestration
  workflow, open files, work with knowledge-base notes, or change app settings such as theme, language
  and font size. Use it whenever the user asks for something done in VelaTerm's own interface rather
  than in files or the shell, for example "put these sessions into groups by series", "bind this session
  as orchestration planner with these execution sessions", or "switch to the dark theme". By default the
  user confirms every action in VelaTerm before it runs; pass `--yes` when the user authorized unattended
  execution. Available only inside VelaTerm-hosted local sessions.
argument-hint: "catalog [area] | session list [project] | session create|create-group|rename|move|sort|kill|orchestrate ... [--yes] | do [--yes] '<JSON actions>' | status <id>"
allowed-tools: Bash(vapp:*)
---

# vapp

`vapp` lets you act in the VelaTerm application: its sidebar tree, files, knowledge base and settings.
By default, you propose actions, VelaTerm shows them in this session's view, and the user confirms or
skips them. Pass `--yes` (`-y`, `--no-confirm`) to run validated actions directly without waiting for a
confirmation click (multi-folder `importProject` choices still ask the user to pick a folder).

**Never work around `vapp`.** Do not read `vlx-local-link.json`, log in to the local web service, call the
app's internal commands, or write to `vlx-term.db`. If `vapp` cannot do something, tell the user.

## 1. Look at what is possible and the current state

```bash
vapp catalog                   # every area: its actions, and its state
vapp catalog projects          # one area: projects, files, knowledge, settings
vapp session list              # groups and sessions of this session's project, as a tree with ids
vapp session list "Course"     # another project or collection: id, id prefix, or exact name
vapp session list Course --json
```

The projects area lists collections and projects; `vapp session list` shows a project's groups and
sessions (running sessions are marked `running`, or `"alive": true` in `--json`). Name sidebar items by
full id, an id prefix of at least 6 characters, or an exact name when it is unique. Prefer ids: session
names are often long and similar. Other areas take ids exactly as listed.

## 2. One sidebar change

```bash
vapp session create <project> [--group <group>] [--parent-session <session>] [--agent <kind|self>] [--title <name>] [--model <model>] [--effort <level>] [--permission <mode>] [--engine <chat|tui>] [--worktree] [--worktree-name <name>] [--cwd <path>] [--prompt <text>]
vapp session create-group <project> [--parent-group <group>] <name>
vapp session rename <item> <new name>
vapp session move <item> --group <group>          # into a group
vapp session move <item> --root                   # to the project root
vapp session move <item> --parent-session <session>
vapp session move <item> --order 3000             # reorder in place
vapp session sort <group|project|session> --by name
vapp session sort <group> --order id1,id2,id3
vapp session kill <session>                       # end a running session's process; history and files are kept
vapp session orchestrate [--planner <session>] [--executor <id,...>] [--review] [--split] [--worktree none|each] [--no-reparent] [--prompt <text>]
```

`vapp session create` (action kind `newSession`, alias `vapp session new`) creates a session directly on the host and returns its `createdId`:

- Omit `--agent` (or pass `--agent self`) to match the calling session's agent kind (Antigravity, Claude, Codex, etc.); pass `--agent terminal` for a plain terminal.
- Pass `--prompt <text>` to start a chat-capable agent session and dispatch its first task immediately on the host (for agents whose default view is terminal, `vapp` automatically selects `chat` when `--prompt` is given; TUI-only agents such as `crush`, `kiro`, `zoo` and explicit `--engine tui` cannot receive `--prompt`).
- Use `vapp do` with `"as": "s1"` to chain `createGroup` → `newSession` → `openSession` / `rename` / `move` in one request.

`sort --by name` orders numbers by value (lesson 2 before lesson 10). Sessions and subgroups are sorted
separately. With `--order`, items you leave out keep their relative order after the listed ones.

`vapp session orchestrate` (action kind `bindOrchestration`) binds existing conversation-view (`chat`)
sessions into a persistent Plan/Execute orchestration workflow — or appends execution sessions to an
extendable active workflow — without creating a new command session:

- Omit `--planner` (or pass `--planner self`) to make the current session the command (planner) session.
- Pass `--executor id1,id2` (or repeat `--executor`, or pass executor IDs positionally) to bind 1–12
  concurrently active execution sessions; omit executors to start a command-only workflow.
- **Concurrency limit, not a lifetime total limit:** At most 12 execution tasks may be **concurrently active**
  at once, with **no limit on cumulative tasks or execution sessions across the workflow's lifetime**. As soon
  as a task completes (`vflow finish <task-workflow-id>`) or stops (`vflow stop <task-workflow-id>`), its slot
  is released so you can create and append the next wave of execution sessions under the **same `workflowId`**
  (including upgrading a 0- or 1-executor workflow into a multi-task workflow, or chaining `newSession` with
  `"as": "w1"` + `bindOrchestration` with `"executorIds": ["$w1"]` in one `vapp do` request). Never fall back
  to unbound `vspawn` merely because total stories exceed 12 — run them in waves of up to 12 concurrent
  execution sessions within the orchestration workflow.
- By default, execution sessions are nested under the command session in the sidebar (`--no-reparent`
  keeps their current tree position).
- When `status` is `done`, the output includes `workflowId` (and `tasks` for multi-executor workflows)
  so the command session can immediately continue with `vflow dispatch` (following
  `vspawn/references/plan-execute.md`: after dispatching, end your turn and wait for child sessions to
  report back on their own; never schedule timers/cron tasks or proactively query child session status
  unless the user explicitly asks). When the command session itself invoked `vapp` synchronously,
  VelaTerm records the binding without queuing a redundant wake-up prompt onto it; when another session
  binds it, VelaTerm notifies the command session.

## 3. Several actions at once

Every `vapp session` change command is a request of its own. For more than one action, submit one
request with `vapp do`:

```bash
vapp do --summary "Group the lessons by series and switch to the dark theme" '[
  {"kind":"createGroup","projectId":"3f2a9c","name":"Figures","as":"figures"},
  {"kind":"rename","id":"8d41e0a7","name":"6. Zhang Heng"},
  {"kind":"move","id":"8d41e0a7","groupId":"$figures"},
  {"kind":"sort","groupId":"$figures","by":"name"},
  {"domain":"settings","kind":"set","setting":"theme","value":"dark"}
]'
```

- Each action has a `kind` and the fields `vapp catalog` lists for it. Give `domain` (`projects`,
  `files`, `knowledge`, `settings`) for everything outside the sidebar; sidebar actions may omit it.
- `"as": "name"` on a create action lets later actions in the same request use `"$name"` as its id.
- Actions run in the order given. Up to 500 per request; long arrays can be piped on stdin.
- `--summary` is shown to the user above the actions; write it in the user's language.
- The whole request is checked before anything is shown. If any action is invalid, nothing is submitted:
  the output lists each problem with the action's `index`, `field` and `reason` (`unknownItem`,
  `ambiguous`, `wrongKind`, `exists`, `cycle`, `notChild`, `builtIn`, `invalidPath`, `unsupported`...).
  Fix them and submit the whole request again.
- Consecutive sidebar changes appear on one card that the user applies or skips together. Actions that
  open a form or view, and imports where the user picks among several folders, get a card each.

## Confirmation and `--yes`

By default, a submitting command waits until the user has decided on every action (15 minutes by default,
`--timeout` seconds to change it, `--no-wait` to return at once). Give the command a long enough timeout
in your tool call, or run it in the background. It then prints each action's `status`: `done` (with
`createdId` for new items), `failed` (with `error`) or `dismissed` (the user skipped it). An action that
needs an item the user skipped or that failed to be created fails too.

Add `--yes` (aliases `-y`, `--no-confirm`) on `vapp do` or `vapp session create|create-group|rename|move|sort|kill|orchestrate`
when the user asked to apply the change directly without confirmation (or authorized unattended
reorganization):

- The whole request is still validated first; if any action is invalid, nothing runs.
- Backend actions (sidebar organization, `newSession`, single-folder `importProject`, `killProcess`, `bindOrchestration`,
  knowledge-base `registerVault` / `favorite`) run immediately on the host and return settled results at once.
- Window actions (settings, opening files/sessions/forms) run automatically in the connected app window
  without stealing session focus.
- Multi-folder `importProject` (by `name` with several matches) still shows a card so the user can choose
  which folder to import.
- Do not pass `--yes` for destructive or disruptive actions like `deleteNode` or `killProcess` unless the
  user explicitly asked to run them without confirmation.

Exit code 2 means some actions were still undecided when the wait ended; check later with
`vapp status <id>`. Do not resubmit the same actions while they are pending.

## Rules

- Act only on what the user asked for. Ask about anything unclear (which project, which folder) instead
  of guessing.
- Some actions open VelaTerm's own form prefilled; `done` then means the form was opened, and the user
  finishes it there. Say so in your reply rather than claiming the change is complete.
- After sidebar changes are applied, list the tree again before planning further changes.
- Do not put passwords, tokens or other secrets in any action.
- Report the outcome plainly, including dismissed and failed actions.
