/** Session ID (backend UUID). */
export type SessionId = string;

/** Session process lifecycle state. */
export type SessionStatus = "idle" | "running" | "exited" | "error";

/** AI agent kind detected within a session. */
export type AgentKind = "claude" | "codex" | "opencode" | "copilot" | "cursor" | "antigravity" | "cline" | "pi" | "omp" | "crush" | "kimi" | "kiro" | "grok" | "zoo" | "droid" | "amp" | "zcode" | "deepseek";

/**
 * Session kind, which determines launch behavior.
 * - terminal: plain terminal.
 * - claude / codex / opencode / copilot / cursor / antigravity / cline / pi / omp: agents launched locally by
 *   vlx-term with authoritative status reporting injected through official Claude/Codex hooks, opencode plugin
 *   events, Copilot CLI hook files, Cursor CLI hook files, Antigravity (agy) command hooks merged into the
 *   user's global hooks.json, Cline CLI scripts injected through CLINE_HOOKS_DIR, Pi and OMP `-e` extension
 *   events, or a
 *   PreToolUse hook injected through Crush's shadow configuration. Crush exposes only PreToolUse and therefore
 *   reports working only; idle state comes from screen detection.
 * - deepseek: DeepSeek, which runs through OpenCode's local server but keeps its own session type.
 *   It has no terminal interface and runs only in the conversation view.
 */
export type SessionKind = "terminal" | "claude" | "codex" | "opencode" | "copilot" | "cursor" | "antigravity" | "cline" | "pi" | "omp" | "crush" | "kimi" | "kiro" | "grok" | "zoo" | "droid" | "amp" | "zcode" | "deepseek" | "browser";

/** Agents with permission controls. Claude/Codex/OpenCode obtain their choices from the backend;
 * other supported agents expose a bypass switch. OpenCode injects configuration rather than a flag. */
export const PERMISSION_TOGGLE_KINDS: SessionKind[] = ["claude", "codex", "opencode", "copilot", "cursor", "antigravity", "cline", "omp", "crush", "kimi", "kiro", "grok", "zoo", "droid", "amp", "zcode", "deepseek"];
export function supportsPermissionToggle(kind: SessionKind): boolean {
  return PERMISSION_TOGGLE_KINDS.includes(kind);
}

/**
 * How an agent session is driven.
 *
 * `tui` runs the agent's own terminal interface in a PTY — what every session did before the chat engine
 * existed. `chat` runs it as a protocol peer with no terminal at all, which is what makes real permission
 * cards, live model switching, and command completion possible.
 *
 * Both write the same recording, so one conversation can move between them: switching engines stops one
 * process and the next launch resumes exactly where it left off.
 */
export type SessionEngine = "tui" | "chat";

/** Agent kinds the chat engine can drive. The backend refuses the rest, so nothing may offer them. */
export const CHAT_ENGINE_KINDS: SessionKind[] = ["claude", "codex", "opencode", "pi", "omp", "antigravity", "zcode", "copilot", "cursor", "cline", "kimi", "grok", "droid", "amp", "deepseek"];
export function supportsChatEngine(kind: SessionKind): boolean {
  return CHAT_ENGINE_KINDS.includes(kind);
}

/** Agent kinds that support the Plan/Execute workflow protocol. */
export const PLAN_EXECUTE_KINDS: SessionKind[] = ["claude", "codex", "antigravity", "opencode", "pi", "omp", "zcode"];
export function supportsPlanExecute(kind: SessionKind): boolean {
  return PLAN_EXECUTE_KINDS.includes(kind);
}

/** Whether the agent has a terminal interface. DeepSeek runs through OpenCode but is offered only as a
 * conversation, and VelaTerm drives ZCode only through the protocol server of the agent its desktop
 * release bundles, so both only run as a conversation. */
export function hasTerminalInterface(kind: SessionKind): boolean {
  return kind !== "deepseek" && kind !== "zcode";
}

/** Agents driven over the Agent Client Protocol. ACP has no way to add a message to a running turn. */
export const ACP_CHAT_KINDS: SessionKind[] = ["antigravity", "copilot", "cursor", "cline", "kimi", "grok", "droid", "amp"];

/** Whether a message can be added to the turn already running, rather than waiting behind it. Most ACP
 * agents queue a message sent mid-turn; Antigravity's server accepts another prompt and delivers it at the
 * next invocation. ZCode steers via `guide` delivery, joining the turn at its next tool boundary, and
 * OpenCode, including DeepSeek, accepts a steer as another prompt. */
export function supportsSteering(kind: SessionKind): boolean {
  return kind === "antigravity" || !ACP_CHAT_KINDS.includes(kind);
}

/** Whether the conversation view can offer images to this agent at all. Grok's ACP server declines image
 * prompts and Cline's ACP server drops image blocks; Antigravity's accepts them, and OpenCode, including
 * DeepSeek, leaves the model to decide. */
export function acceptsChatImages(kind: SessionKind): boolean {
  return kind !== "grok" && kind !== "cline";
}

/** Whether rewinding works only from the latest message, by replacing it. ZCode moves a conversation back
 * only by editing its latest query: the view drops the turn at once, and the agent applies the rewind when
 * the edited message is sent. Which scopes exist still comes from the backend. */
export function rewindsLatestByEditing(kind: SessionKind): boolean {
  return kind === "zcode";
}

/** Agents that open their native session before they read the first message. Their first message can wait
 * for the `session` event and then go out as an ordinary turn instead of waiting in the engine's startup
 * queue, which is what kept it from jumping into the pending queue and back. Claude reports its session
 * only after that first message, while Antigravity and ZCode accept the first turn onto their timeline
 * immediately while completing their handshake/subscription in the background. */
export const SESSION_BEFORE_INPUT_KINDS: SessionKind[] = [
  "codex",
  "opencode",
  "deepseek",
  "pi",
  "omp",
  ...ACP_CHAT_KINDS.filter((kind) => kind !== "antigravity"),
];
export function opensSessionBeforeFirstMessage(kind: SessionKind): boolean {
  return SESSION_BEFORE_INPUT_KINDS.includes(kind);
}

/**
 * Agent activity state:
 * - working: processing with ongoing output.
 * - asking: stopped while the UI asks a question or awaits confirmation.
 * - waiting: stopped without a question; the response is ready for review.
 * - background: the turn has ended, but work it started (background tasks, `vrun` runs) is still running.
 */
export type AgentState = "working" | "asking" | "waiting" | "background";

/** Every agent state, in the order status filters and counts list them. */
export const AGENT_STATES: readonly AgentState[] = ["working", "asking", "waiting", "background"];

/** Whether an active workflow session is waiting on another workflow session rather than the user. */
export type WorkflowWait = "parent" | "children" | "exec_standby" | "exec_active" | "reviewer";

/** Whether `wait` identifies an active v2 centralized worker (`exec_standby`, `exec_active`, or `reviewer`). */
export function isV2WorkerWait(wait: WorkflowWait | null | undefined): boolean {
  return wait === "exec_standby" || wait === "exec_active" || wait === "reviewer";
}

/** Every value a status indicator may display: lifecycle ∪ agent activity states ∪ workflow wait ∪ unavailable hook state. */
export type DisplayStatus =
  | SessionStatus
  | AgentState
  | "awaiting_parent"
  | "awaiting_children"
  | "reported"
  | "unavailable";

/** Node kind used by rename, delete, and move operations. */
export type NodeKind = "project" | "group" | "session";

export interface Project {
  id: string;
  name: string;
  /** Absolute project directory, or empty for a collection, a container with no directory of its own. */
  rootPath: string;
  color?: string | null;
  sortOrder: number;
  collapsed: boolean;
  /** Optional emoji marker shown before the name in the sidebar; see `Session.mark`. */
  mark?: string | null;
  /** Containing collection; absent or null means top level. */
  collectionId?: string | null;
  /** Optional working directory bound to a collection. Child collections without one inherit from the nearest ancestor collection with one. */
  workingDir?: string | null;
  /** Additional root directories attached to this project for multi-root file browsing. */
  extraRoots?: string[];
  createdAt: number;
}

/** The project's directory, or null when it is a collection. Use this instead of reading `rootPath` directly,
 *  since a collection's empty string would otherwise flow into cwd, Git probes, and path labels. */
export function projectRoot(p: Project | null | undefined): string | null {
  const root = p?.rootPath?.trim();
  return root ? root : null;
}

/** True for a collection: a container with no directory of its own. */
export function isVirtualProject(p: Project | null | undefined): boolean {
  return !!p && !p.rootPath.trim();
}

/** Bound working directory for a collection, walking up `collectionId` to the nearest ancestor collection that
 *  has one. Returns null for folder projects or when neither the collection nor any ancestor binds a directory. */
export function resolveCollectionPath(
  projects: readonly Project[],
  project: Project | null | undefined,
): { path: string; source: Project; inherited: boolean } | null {
  if (!project || !isVirtualProject(project)) return null;
  const seen = new Set<string>();
  let current: Project | undefined = project;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    const dir = current.workingDir?.trim();
    if (dir) {
      return { path: dir, source: current, inherited: current.id !== project.id };
    }
    current = current.collectionId
      ? projects.find((item) => item.id === current!.collectionId)
      : undefined;
  }
  return null;
}

/** Working directory inherited from a parent collection chain, used when a collection's own path is left empty. */
export function inheritedCollectionPath(
  projects: readonly Project[],
  parentId: string | null | undefined,
): { path: string; source: Project } | null {
  if (!parentId) return null;
  const parent = projects.find((item) => item.id === parentId);
  const resolved = resolveCollectionPath(projects, parent);
  return resolved ? { path: resolved.path, source: resolved.source } : null;
}

/** Effective working directory for a project or collection: a folder project's `rootPath`, or for a collection,
 *  its own bound directory walking up `collectionId` to the nearest bound ancestor collection. */
export function resolveProjectPath(
  projects: readonly Project[],
  project: Project | null | undefined,
): string | null {
  const root = projectRoot(project);
  if (root) return root;
  return resolveCollectionPath(projects, project)?.path ?? null;
}

/** Whether another collection already uses `name`, ignoring case and surrounding whitespace. Mirrors the
 *  backend check so the dialog and inline rename can flag a duplicate before submitting. */
export function collectionNameTaken(projects: Project[], name: string, excludeId?: string): boolean {
  const wanted = name.trim().toLowerCase();
  return projects.some((p) => isVirtualProject(p) && p.id !== excludeId && p.name.trim().toLowerCase() === wanted);
}

/** Sibling display order: collections before directory projects, each kind keeping its stored order. */
export function collectionsFirst(projects: Project[]): Project[] {
  return [...projects].sort((a, b) => Number(isVirtualProject(b)) - Number(isVirtualProject(a)));
}

export interface Group {
  id: string;
  projectId: string;
  parentGroupId?: string | null;
  name: string;
  sortOrder: number;
  collapsed: boolean;
  createdAt: number;
  /** Git worktree directory associated with the group, or empty. Groups retain their own worktree metadata so
   *  the sidebar can show a worktree tag and new sessions in the group can use it by default, copying it locally. */
  worktreePath?: string | null;
  /** Full ref of this worktree's base branch. Sessions inherit it as their integration target; empty for selected existing worktrees or legacy data. */
  worktreeBaseRef?: string | null;
  /** Optional emoji marker shown before the name in the sidebar; see `Session.mark`. */
  mark?: string | null;
  /** Directory project the group works in when it sits under a collection or another project. Nested groups
   *  inherit it; resolve it with `groupBoundProject`. Moving a group out of its project sets it automatically. */
  boundProjectId?: string | null;
}

/** The group whose binding applies at `groupId` (that group or its nearest bound ancestor) with its directory
 *  project. A binding to a removed project or a collection is skipped, so the next ancestor's binding (or none)
 *  applies. Mirrors the backend `Tree::bound_project`. */
export function groupBinding(
  groups: Group[],
  projects: Project[],
  groupId: string | null | undefined,
): { group: Group; project: Project } | null {
  const seen = new Set<string>();
  for (let id = groupId; id && !seen.has(id); ) {
    seen.add(id);
    const g = groups.find((x) => x.id === id);
    if (!g) return null;
    const bound = g.boundProjectId ? projects.find((p) => p.id === g.boundProjectId) : null;
    if (bound && projectRoot(bound)) return { group: g, project: bound };
    id = g.parentGroupId;
  }
  return null;
}

/** The directory project bound on `groupId` or its nearest ancestor group; see `groupBinding`. */
export function groupBoundProject(
  groups: Group[],
  projects: Project[],
  groupId: string | null | undefined,
): Project | null {
  return groupBinding(groups, projects, groupId)?.project ?? null;
}

/** Root of the directory project bound at `groupId`, or null; callers fall back to the group's own project. */
export function groupBoundRoot(
  groups: Group[],
  projects: Project[],
  groupId: string | null | undefined,
): string | null {
  return projectRoot(groupBoundProject(groups, projects, groupId));
}

/** Project that work filed at `projectId`/`groupId` belongs to: that project when it has a directory, else the
 *  project bound on the group or its nearest ancestor, else the project itself. Mirrors `Tree::workspace_project`. */
export function workspaceProject(
  projects: Project[],
  groups: Group[],
  projectId: string | null | undefined,
  groupId: string | null | undefined,
): Project | null {
  const located = projects.find((p) => p.id === projectId) ?? null;
  if (projectRoot(located)) return located;
  return groupBoundProject(groups, projects, groupId) ?? located;
}

/** Directory a session falls back to without a working directory of its own: its project's root, or for a session
 *  under a collection, the root of the project its group is bound to, else the collection's bound directory. Mirrors
 *  the backend `repo::session_root`. */
export function sessionRoot(
  projects: Project[],
  groups: Group[],
  session: { projectId: string; groupId?: string | null } | null | undefined,
): string | null {
  if (!session) return null;
  const located = projects.find((p) => p.id === session.projectId);
  return (
    projectRoot(located) ??
    groupBoundRoot(groups, projects, session.groupId) ??
    resolveCollectionPath(projects, located)?.path ??
    null
  );
}

/** The group whose worktree applies at `groupId`: that group or its nearest ancestor with a binding. A nested group
 *  does not copy its parent's binding, so anything that starts work inside a group resolves the worktree here. */
export function worktreeGroup(groups: Group[], groupId: string | null | undefined): Group | null {
  const seen = new Set<string>();
  for (let id = groupId; id && !seen.has(id); ) {
    seen.add(id);
    const g = groups.find((x) => x.id === id);
    if (!g) return null;
    if (g.worktreePath) return g;
    id = g.parentGroupId;
  }
  return null;
}

/** Checkout new work at `projectId`/`groupId` under `parentCwd` starts from, and which new worktrees fork: the parent
 *  session's directory, the worktree of the group or its nearest ancestor with one, then `sessionRoot`. Mirrors the
 *  backend agent placement, so every launch path in one group uses the same repository. */
export function worktreeRepoRoot(
  projects: Project[],
  groups: Group[],
  location: { projectId: string; groupId: string | null; parentCwd?: string | null },
): string | null {
  return (
    location.parentCwd ||
    worktreeGroup(groups, location.groupId)?.worktreePath ||
    sessionRoot(projects, groups, location) ||
    null
  );
}

/** A reusable agent launch configuration shown in the new-session menu.
 *
 * `baseKind` is the built-in agent whose behavior the preset reuses, so hooks, resume and status detection
 * keep working unchanged; the preset only supplies the label, icon, executable and defaults on top. */
export interface AgentPreset {
  id: string;
  name: string;
  baseKind: Session["kind"];
  /** Absolute path; empty falls back to the per-kind default and then to PATH. */
  execPath?: string | null;
  agentArgs?: string | null;
  permissionMode?: string | null;
  /** base64 data URL, or empty to render the base kind's built-in icon. A path would be unreadable to
   *  browser and remote clients, so the image travels inline. */
  icon?: string | null;
  sortOrder: number;
  createdAt: number;
}

export interface Session {
  id: string;
  projectId: string;
  groupId?: string | null;
  name: string;
  /** Session kind: terminal, Claude, Codex, and others. */
  kind: SessionKind;
  /** How the agent is driven. Absent on rows written before the chat engine existed, meaning `tui`. */
  engine?: SessionEngine;
  shell?: string | null;
  cwd?: string | null;
  envJson?: string | null;
  initCmd?: string | null;
  /** User-defined agent launch arguments such as `--model opus`; appended verbatim at startup for agent sessions only. */
  agentArgs?: string | null;
  /** Agent-specific permission mode, validated by the backend catalogue. Legacy `"skip"` means bypass;
   * the backend maps saved modes to chat policies, terminal flags, or OpenCode configuration. */
  permissionMode?: string | null;
  /** Codex collaboration style. Empty means the native Default mode. */
  /** Codex collaboration style (`default` or `plan`), or the OpenCode agent answering the session. */
  collaborationMode?: string | null;
  /** Agent preset this session came from, used only to show its name and icon. The preset's launch values
   *  are copied onto the session at creation, so editing or deleting the preset changes nothing here and a
   *  dangling ID is harmless. */
  agentPresetId?: string | null;
  /** Executable for this session's agent, overriding the per-kind default. Empty falls back to that
   *  default and then to a PATH lookup; this is what lets two sessions of one kind run different binaries. */
  agentPath?: string | null;
  hotkey?: string | null;
  /** Last remembered native agent session ID for automatic Claude/Codex resume; the frontend only passes/displays it. */
  agentSessionId?: string | null;
  /** Parent session ID; empty for a top-level session, otherwise this session is nested below that parent. */
  parentSessionId?: string | null;
  /** Collapse state, meaningful only for sessions with children. */
  collapsed: boolean;
  /** Associated Git worktree directory, or empty; used to offer cleanup when deleting the session. */
  worktreePath?: string | null;
  /** Full base-branch ref recorded when the worktree was created, such as `refs/heads/dev-electron`; integration
   *  through merge/PR targets it. Legacy worktrees are empty and fall back to the main worktree's current branch. */
  worktreeBaseRef?: string | null;
  /** Archive timestamp in seconds, or empty when active. Archiving hides the session from the normal tree for read-only replay and is reversible. */
  archivedAt?: number | null;
  /** Last recorded activity in milliseconds, or empty when never active. This is the persisted seed the tree
   *  snapshot carries; the live copy the sidebar orders by is `sessionActivity` in the store. */
  lastActiveAt?: number | null;
  /** Last URL visited by a browser node (kind=browser); empty for other kinds (architecture document §17). */
  browserUrl?: string | null;
  /** Optional user-chosen emoji marker such as `🔥`, rendered before the node name in the sidebar and usable as a
   *  sidebar filter. The stored value is the emoji itself, so markers unknown to this build still round-trip.
   *  Empty or absent means unmarked. */
  mark?: string | null;
  /** Additional root directories attached to this session when it lives in a collection rather than a folder project. */
  extraRoots?: string[];
  /** Optional tab tint color (e.g. from Claude `/color`: red, blue, green, yellow, purple, orange, pink, cyan). */
  tabColor?: string | null;
  /** Whether this session is muted and must never enter the Pending state. */
  muted?: boolean;
  /** Primary orchestration workflow role when this session participates in any Plan/Execute workflow; absent for ordinary sessions. */
  orchestrationRole?: "planner" | "reviewer" | "executor" | "owner" | null;
  sortOrder: number;
  createdAt: number;
}

/** Complete tree snapshot. */
export interface Tree {
  projects: Project[];
  groups: Group[];
  sessions: Session[];
}

/** In-memory session runtime state. */
export interface CodexReadReceipt {
  threadId: string;
  revision: string;
}

export interface SessionRuntime {
  /** Native unread revision received with the displayed session state. */
  codexReadReceipt?: CodexReadReceipt | null;
  status: SessionStatus;
  pid?: number;
  /** Process start time in milliseconds, recorded after successful spawn and used by Info for started/uptime. */
  startedAt?: number;
  exitCode?: number;
  /** Agent detected in the session; null/undefined for non-agent sessions. */
  agent?: AgentKind | null;
  /** Agent activity state; meaningless when agent is absent. */
  agentState?: AgentState | null;
  /** Whether an active workflow session waits on a parent or child session instead of the user. */
  workflowWait?: WorkflowWait | null;
  /** Whether this session is muted by the user and must never enter the Pending state. */
  muted?: boolean;
  /**
   * Activity source selected by the backend at launch. `chat` marks a conversation-view session, whose states
   * come from the agent protocol. For a Codex terminal, modern Codex is `hooks` and must never accept
   * terminal-screen or output-activity guesses; `legacy` may receive turn-complete notify but likewise does not
   * fabricate precise state. Other terminal agents leave this unset.
   */
  agentStateSource?: "hooks" | "legacy" | "chat";
  /** Whether modern Codex has completed its SessionStart hook callback. False means hook health is unproven. */
  agentHookReady?: boolean;
  /**
   * Whether a full authoritative lifecycle event has been received from official hooks or an agent plugin.
   * For Codex, only lifecycle hooks qualify; the legacy turn-complete-only notify does not. Once true, ignore
   * heuristic fallback signals such as busy/bell when determining activity to prevent interference.
   */
  authoritative?: boolean;
  /** Backend activity indicating sustained output; used only to infer state for fallback agents run manually in Terminal sessions. */
  busy?: boolean;
  /**
   * Whether a process is running behind this session, as reported by the backend.
   *
   * Undefined means the backend has said nothing yet, which is not the same as "no process": a session
   * nobody has ever started has no record at all. Only an explicit `false` justifies rendering a
   * placeholder instead of mounting a terminal, because mounting is what starts a process.
   */
  alive?: boolean;
  /** Most recent OSC terminal title, for information display. */
  title?: string | null;
  /**
   * Name of the tool currently being invoked, reported live by lifecycle hooks and cleared at Stop.
   * Currently populated for Claude and Grok sessions and displayed in the Info panel.
   */
  currentTool?: string | null;
  /**
   * Whether this session has ever entered working, used by screen detection. Screen idle maps to `waiting`
   * (response ready for review) only after everWorked=true; otherwise, a newly launched empty prompt would
   * falsely appear as waiting. See plan §3.6.
   */
  everWorked?: boolean;
  // Note: the "most recent working transition" used by the 1200 ms working→idle debounce has moved out of this
  // type. It changes on every working signal and would defeat applyStatusSignal's value-level guard (React-side
  // deduplication). It now lives in termStore's module-level workingPulseAt Map for internal decisions only.
  /**
   * Agent executable is missing. When the interactive-shell guard cannot find the agent on PATH at launch, it
   * reports through the hook (`e=notfound`), and the backend emits `agent_missing` (see inject::launch_cmd and
   * server.rs). onPtyStatus sets this to true, causing TerminalView to show AgentInstallCard. Using an authoritative
   * hook instead of screen scraping avoids mistaking echoed guard commands for failures. Reset to false after each
   * successful (re)spawn; if still absent, the guard reports again and restores true. Relevant only to agent sessions.
   */
  agentMissing?: boolean;
  /**
   * One-click installation is in progress. Set true after writing the install command to the session shell. No
   * persistent UI overlays the installation because the terminal already streams its output. TerminalView's
   * destination polling (useAgentInstallLocator) checks the install location every three seconds. Clear on
   * detection (which opens the Installation Complete dialog), timeout, or the next spawn result (found/still
   * missing). Runtime storage survives tab switches and pane remounts. Relevant only to agent sessions.
   */
  agentInstalling?: boolean;
  /**
   * Completion-marker token of the running one-click install. While set, the install locator waits for the
   * shell to report that the install command returned before it trusts a located binary, because an executable
   * can appear long before its installer is done. Null when the backend could not add the marker step, which
   * leaves location polling alone in charge. Replaced by every one-click install and read only while
   * agentInstalling is set.
   */
  agentInstallToken?: string | null;
  /**
   * Executable path discovered after one-click installation, or entered by hand in the install card's path
   * field, and written into settings automatically. When non-empty, AgentInstallCard shows the Installation
   * Complete dialog with the path and Restart Now/Later. Clear after user action or the next successful spawn.
   * This belongs in runtime rather than component state: restart remounts the whole pane by advancing epoch and
   * would clear component state, while runtime survives remounts and tab changes. Relevant only to agent sessions.
   */
  agentPathSaved?: string | null;
  /**
   * A one-click installation requested from the conversation view, handed to the terminal view because
   * only a terminal has a shell to run the recipe in. The install card consumes it when it appears and
   * clears the flag; TerminalView clears it on dismiss or retry so a stale request never fires later.
   * Relevant only to agent sessions.
   */
  agentAutoInstall?: boolean;
  /**
   * Complete launch command assembled by the backend and actually written to the PTY for this spawn, including
   * agent flags, resume/permission/custom arguments, and the shell guard. Record after a successful agent-session
   * spawn; plain terminals (launch=None) do not. Displayed only in Session Info opened while holding Option and
   * never used for logic. Attaching to a running session without launch does not overwrite the existing value.
   */
  launchCmd?: string;
}

/**
 * Resolve the state displayed by a status indicator. Process exit/error takes precedence; otherwise agent
 * sessions use agent activity, and all other cases fall back to lifecycle state (idle/running).
 */
export function effectiveStatus(rt: SessionRuntime | undefined): DisplayStatus {
  if (!rt) return "idle";
  if (rt.workflowWait === "exec_standby") {
    if (
      rt.status !== "exited" &&
      rt.status !== "error" &&
      (rt.agentState === "working" || rt.agentState === "background" || rt.agentState === "asking")
    ) {
      return "working";
    }
    return "awaiting_parent";
  }
  if (rt.workflowWait === "exec_active") {
    if (
      rt.status !== "exited" &&
      rt.status !== "error" &&
      (rt.agentState === "working" || rt.agentState === "background" || rt.agentState === "asking")
    ) {
      return "working";
    }
    return "reported";
  }
  if (rt.workflowWait === "reviewer") {
    if (rt.status === "exited" || rt.status === "error") return rt.status;
    if (rt.agentState === "asking") return "working";
    if (rt.agentState === "waiting") return "awaiting_parent";
  }
  if (rt.status === "exited" || rt.status === "error") return rt.status;
  if (rt.agent && rt.agentState) {
    const state = rt.muted && rt.agentState === "asking" ? "waiting" : rt.agentState;
    if (state === "waiting" && rt.workflowWait === "parent") return "awaiting_parent";
    if (state === "waiting" && rt.workflowWait === "children") return "awaiting_children";
    return state;
  }
  if (
    rt.agent === "codex" &&
    rt.agentStateSource === "hooks" &&
    !rt.agentHookReady
  ) {
    return "unavailable";
  }
  return rt.status;
}

/**
 * Whether one session matches a state category. Shared by tree indicator colors, filtered snapshots, and counts,
 * ensuring colors, numbers, and filter results correspond exactly:
 * - working (green): the agent is active.
 * - asking (yellow): the UI is asking/awaiting confirmation, or an unread notification needs attention.
 * - waiting (magenta): a response has arrived and has already been viewed (not unread).
 * - background (cyan): the response has been viewed, and work its turn started is still running.
 */
export function matchesAgentState(
  category: AgentState,
  st: DisplayStatus,
  unread: boolean,
  workflowWait?: WorkflowWait | null,
): boolean {
  if (category === "asking") {
    if (isV2WorkerWait(workflowWait)) return false;
    return st === "asking" || unread;
  }
  if (category === "waiting") return st === "waiting" && !unread;
  if (category === "background") return st === "background" && !unread;
  return st === category;
}

/**
 * Session counts for each agent state, shared by the sidebar state-filter menu and bottom status bar so
 * both show identical numbers. Unread depends solely on whether the notification marker remains. Opening a
 * session no longer clears it immediately; useNotifications waits two seconds of viewing. During that interval,
 * the active session remains unread/awaiting response instead of jumping instantly to viewed.
 */
export function countByAgentState(
  sessions: readonly { id: string; muted?: boolean }[],
  runtimes: Record<string, SessionRuntime>,
  notifications: Record<string, unknown>,
): Record<AgentState, number> {
  const c: Record<AgentState, number> = { working: 0, asking: 0, waiting: 0, background: 0 };
  for (const s of sessions) {
    const rt = runtimes[s.id];
    const muted = Boolean(s.muted || rt?.muted);
    const st = effectiveStatus(muted && rt && !rt.muted ? { ...rt, muted: true } : rt);
    const unread = !muted && !isV2WorkerWait(rt?.workflowWait) && s.id in notifications;
    for (const k of AGENT_STATES) {
      if (matchesAgentState(k, st, unread, rt?.workflowWait)) c[k]++;
    }
  }
  return c;
}

/** Git status for a directory. */
export interface GitStatus {
  isRepo: boolean;
  branch?: string | null;
  /** Full HEAD identity, or null before the first commit. */
  head?: string | null;
  ahead: number;
  behind: number;
  staged: number;
  unstaged: number;
  untracked: number;
  /** Whether the current directory is a linked Git worktree rather than the main worktree. */
  isWorktree?: boolean;
  /** Top-level working directory for this worktree, present only when isWorktree is true. */
  worktreePath?: string | null;
  /** Short name of the branch's upstream, such as `origin/main`; null when none is configured. */
  upstream?: string | null;
  /** Whether any remote is configured, so a branch without upstream can be published. */
  hasRemote?: boolean;
  /** Operation stopped on conflicts, waiting to be continued or aborted. */
  operation?: GitOperation | null;
  /** Top-level directory of the working tree; change-list paths are relative to it. */
  root?: string | null;
}

export type GitOperation = "merge" | "rebase" | "cherry-pick" | "revert";
