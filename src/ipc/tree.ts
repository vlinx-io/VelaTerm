//! Transport-adapted tree-management commands and directory selection.

import { invoke } from "./transport";
import type {
  Group,
  NodeKind,
  Project,
  Session,
  SessionEngine,
  SessionKind,
  Tree,
} from "../types";

/** Fetch the complete tree. */
export function listTree(): Promise<Tree> {
  return invoke<Tree>("list_tree");
}

/** Import a known path as a project after native or web directory selection. */
export function importProject(rootPath: string, collectionId?: string | null): Promise<Project> {
  return invoke<Project>("import_project", { rootPath, ...(collectionId ? { collectionId } : {}) });
}

/** Create a collection, optionally inside a parent collection and bound to a working directory. */
export function createVirtualProject(
  name: string,
  collectionId?: string | null,
  workingDir?: string | null,
): Promise<Project> {
  const trimmedDir = workingDir?.trim();
  return invoke<Project>("create_virtual_project", {
    name,
    ...(collectionId ? { collectionId } : {}),
    ...(trimmedDir ? { workingDir: trimmedDir } : {}),
  });
}

/** Bind or clear a user collection's working directory. */
export function setCollectionWorkingDir(
  projectId: string,
  workingDir: string | null,
): Promise<string | null> {
  return invoke<string | null>("set_collection_working_dir", {
    projectId,
    workingDir: workingDir?.trim() || null,
  });
}

/** Convert a top-level group inside a collection into a child collection. */
export function convertGroupToCollection(
  groupId: string,
  name?: string | null,
): Promise<Project> {
  const trimmedName = name?.trim();
  return invoke<Project>("convert_group_to_collection", {
    groupId,
    ...(trimmedName ? { name: trimmedName } : {}),
  });
}

/** Attach an additional root directory to a project or standalone session. */
export function addExtraRoot(
  kind: "project" | "session",
  id: string,
  path: string,
): Promise<string[]> {
  return invoke<string[]>("add_extra_root", { kind, id, path: path.trim() });
}

/** Detach an additional root directory from a project or standalone session without touching disk. */
export function removeExtraRoot(
  kind: "project" | "session",
  id: string,
  path: string,
): Promise<string[]> {
  return invoke<string[]>("remove_extra_root", { kind, id, path: path.trim() });
}

/** Clone a remote repository under parentDir and import it as a project. Derive an empty folderName
 * from the repository URL and use the default branch when branch is empty. */
export function cloneProject(
  url: string,
  parentDir: string,
  folderName?: string,
  branch?: string,
  operationId?: string,
): Promise<Project> {
  return invoke<Project>("clone_project", {
    url,
    parentDir,
    folderName: folderName?.trim() || undefined,
    branch: branch?.trim() || undefined,
    operationId,
  });
}

/** Cancel a clone; the backend terminates Git and removes the operation's dedicated temporary directory. */
export function cancelCloneProject(operationId: string): Promise<boolean> {
  return invoke<boolean>("cancel_clone_project", { operationId });
}

export function createGroup(
  projectId: string,
  parentGroupId: string | null,
  name: string,
  worktree?: { worktreePath?: string | null; worktreeBaseRef?: string | null },
): Promise<Group> {
  return invoke<Group>("create_group", {
    projectId,
    parentGroupId,
    name,
    worktreePath: worktree?.worktreePath ?? null,
    worktreeBaseRef: worktree?.worktreeBaseRef ?? null,
  });
}

export interface CreateSessionInput {
  projectId: string;
  groupId: string | null;
  name: string;
  kind?: SessionKind;
  shell?: string | null;
  cwd?: string | null;
  initCmd?: string | null;
  /** Parent session ID; when set, attach the new session as its child. */
  parentSessionId?: string | null;
  /** Associated Git worktree path already created by create_worktree. */
  worktreePath?: string | null;
  /** Full worktree base ref returned by create_worktree and used as the integration target. */
  worktreeBaseRef?: string | null;
  /** Agent-native session ID used as the resume anchor on the next launch. */
  agentSessionId?: string | null;
  /** User-defined agent launch arguments, persisted and applied to every agent-session launch. */
  agentArgs?: string | null;
  /** Agent permission mode: `"skip"` bypasses confirmations; empty/`"default"` asks incrementally. */
  permissionMode?: string | null;
  /** Preset this session was created from; display data only, since the launch values are copied over. */
  agentPresetId?: string | null;
  /** Executable for this session's agent, overriding the per-kind default. */
  agentPath?: string | null;
  /** Per-session environment variables as JSON object (`{ "KEY": "VAL" }`); empty value unsets. */
  envJson?: string | null;
  /**
   * How the agent is driven from the start: its own terminal interface, or the chat engine.
   *
   * Absent means `tui`, which is what every session did before the chat engine existed. Choosing `chat`
   * here is what lets a session open straight into the conversation view instead of starting a terminal
   * the user has to switch away from.
   */
  engine?: SessionEngine | null;
}

export function createSession(input: CreateSessionInput): Promise<Session> {
  return invoke<Session>("create_session", {
    projectId: input.projectId,
    groupId: input.groupId,
    name: input.name,
    kind: input.kind ?? "terminal",
    shell: input.shell ?? null,
    cwd: input.cwd ?? null,
    initCmd: input.initCmd ?? null,
    parentSessionId: input.parentSessionId ?? null,
    worktreePath: input.worktreePath ?? null,
    worktreeBaseRef: input.worktreeBaseRef ?? null,
    agentSessionId: input.agentSessionId ?? null,
    agentArgs: input.agentArgs ?? null,
    permissionMode: input.permissionMode ?? null,
    agentPresetId: input.agentPresetId ?? null,
    agentPath: input.agentPath ?? null,
    envJson: input.envJson ?? null,
    engine: input.engine ?? null,
  });
}

/** Fork a sibling conversation from the source session's current history without modifying the source. */
export function forkSession(sessionId: string): Promise<Session> {
  return invoke<Session>("fork_session", { sessionId });
}

/** Persist a temporary session under its existing ID rather than generating a new one. */
export interface PersistSessionInput {
  id: string;
  projectId: string;
  groupId: string | null;
  name: string;
  kind: SessionKind;
  shell?: string | null;
  cwd?: string | null;
  initCmd?: string | null;
  parentSessionId?: string | null;
}

export function persistSession(input: PersistSessionInput): Promise<Session> {
  return invoke<Session>("persist_session", {
    id: input.id,
    projectId: input.projectId,
    groupId: input.groupId,
    name: input.name,
    kind: input.kind,
    shell: input.shell ?? null,
    cwd: input.cwd ?? null,
    initCmd: input.initCmd ?? null,
    parentSessionId: input.parentSessionId ?? null,
  });
}

export function renameNode(
  kind: NodeKind,
  id: string,
  name: string,
): Promise<void> {
  return invoke("rename_node", { kind, id, name });
}

/** Set or clear a node's emoji marker. An empty/null mark clears it. */
export function setNodeMark(
  kind: NodeKind,
  id: string,
  mark: string | null,
): Promise<void> {
  return invoke("set_node_mark", { kind, id, mark: mark ?? "" });
}

/** Set or clear a session's tab tint color (e.g. from Claude `/color`). Empty/null clears it. */
export function setSessionTabColor(sessionId: string, color: string | null): Promise<void> {
  return invoke("set_session_tab_color", { sessionId, color: color ?? "" });
}

/** Pull any new Claude `/rename` (`custom-title`) or `/color` (`agent-color`) records from disk. */
export function syncClaudeSessionMeta(sessionId: string): Promise<boolean> {
  return invoke<boolean>("sync_claude_session_meta", { sessionId });
}

/** Record activity on a session for the sidebar's activity order. Resolves to whether the timestamp was
 *  written; the backend coalesces bursts to one write per second per session and broadcasts the tree only then. */
export function touchSessionActivity(id: string): Promise<boolean> {
  return invoke("touch_session_activity", { id });
}

export interface UpdateSessionInput {
  name: string;
  shell?: string | null;
  cwd?: string | null;
  initCmd?: string | null;
  /** User-defined agent launch arguments such as `--model opus`. */
  agentArgs?: string | null;
  /** Permission mode: `"skip"` bypasses confirmations; empty/`"default"` asks incrementally. */
  permissionMode?: string | null;
  /** Per-session environment variables as JSON object (`{ "KEY": "VAL" }`); omit to leave unchanged. */
  envJson?: string | null;
}

export function updateSession(
  id: string,
  input: UpdateSessionInput,
): Promise<void> {
  return invoke("update_session", {
    id,
    name: input.name,
    shell: input.shell ?? null,
    cwd: input.cwd ?? null,
    initCmd: input.initCmd ?? null,
    agentArgs: input.agentArgs ?? null,
    permissionMode: input.permissionMode ?? null,
    ...(input.envJson !== undefined ? { envJson: input.envJson } : {}),
  });
}

export function deleteNode(kind: NodeKind, id: string, deleteNative?: boolean): Promise<void> {
  return invoke("delete_node", deleteNative ? { kind, id, deleteNative: true } : { kind, id });
}

/** Generate and save a title from the backend's complete conversation snapshot. */
export function renameSessionWithAgent(sessionId: string, agent?: SessionKind, model?: string, effort?: string, operationId?: string): Promise<{ title: string; agent: SessionKind }> {
  return invoke("rename_session_with_agent", { sessionId, ...(agent ? { agent } : {}),
    ...(model !== undefined ? { model } : {}), ...(effort !== undefined ? { effort } : {}),
    ...(operationId ? { operationId } : {}) });
}

/** Cancel only this client's title task; an accepted cancellation prevents saving its result. */
export function cancelSessionTitle(sessionId: string, operationId: string): Promise<boolean> {
  return invoke("cancel_session_title", { sessionId, operationId });
}

export interface SessionTitleOptions {
  agents: (import("./launch").LaunchOption & { available: boolean; model: string; effort: string; modelSelectable: boolean })[];
  agent: SessionKind | "";
  sessionName: string;
}

export interface BatchSessionTitleItem {
  id: string;
  name: string;
  kind: SessionKind;
}

export interface BatchSessionTitleOptions extends SessionTitleOptions {
  sessions: BatchSessionTitleItem[];
}

export function sessionTitleOptions(sessionId: string): Promise<SessionTitleOptions> {
  return invoke("session_title_options", { sessionId });
}

export function sessionTitleOptionsMany(sessionIds: readonly string[]): Promise<BatchSessionTitleOptions> {
  return invoke("session_title_options", { sessionIds: [...sessionIds] });
}

/** Clear a node's worktree binding when converting it to a regular session/group. Remove
 * worktreePath/worktreeBaseRef and clear session cwd so it falls back to the project root. Call only
 * after deleting the bound worktree. */
export function clearNodeWorktree(kind: NodeKind, id: string): Promise<void> {
  return invoke("clear_node_worktree", { kind, id });
}

/** Bind an existing group to a worktree directory, or re-point it at another one. Sessions already in the
 * group keep their own cwd; only sessions created afterwards inherit the binding. Passing null for both
 * clears it. */
export function setGroupWorktree(
  id: string,
  worktreePath: string | null,
  worktreeBaseRef: string | null,
): Promise<void> {
  return invoke("set_group_worktree", { id, worktreePath, worktreeBaseRef });
}

/** Bind a group to a directory project, or clear the binding with null. Sessions without a cwd receive the bound
 * project's root, while sessions that already have a cwd keep theirs. */
export function setGroupProject(id: string, projectId: string | null): Promise<void> {
  return invoke("set_group_project", { id, projectId });
}

export function moveNode(
  kind: NodeKind,
  id: string,
  targetProjectId: string | null,
  targetGroupId: string | null,
  targetParentSessionId: string | null,
  sortOrder: number,
): Promise<void> {
  return invoke("move_node", {
    kind,
    id,
    targetProjectId,
    targetGroupId,
    targetParentSessionId,
    sortOrder,
  });
}

export function setCollapsed(
  kind: NodeKind,
  id: string,
  collapsed: boolean,
): Promise<void> {
  return invoke("set_collapsed", { kind, id, collapsed });
}

export function setProjectCollection(projectId: string, collectionId: string | null): Promise<void> {
  return invoke("set_project_collection", { projectId, collectionId });
}

/** Archive or restore a session. Archiving hides it without data loss and keeps read-only playback. */
export function setSessionArchived(
  id: string,
  archived: boolean,
): Promise<void> {
  return invoke("set_session_archived", { id, archived });
}

/** Archive a whole group: archive its sessions and retain a hidden soft-deleted group tombstone that
 * is restored with any member session. */
export function archiveGroup(id: string): Promise<void> {
  return invoke("archive_group", { id });
}

/** Archive a user collection: archive its sessions, return member projects to their default parent, and
 * retain a hidden collection tombstone that is restored with any member session. */
export function archiveCollection(id: string): Promise<void> {
  return invoke("archive_collection", { id });
}

/** List archived sessions in reverse archive-time order for the archive browser. */
export function listArchivedSessions(): Promise<Session[]> {
  return invoke<Session[]>("list_archived_sessions");
}

export interface HistoricalSession {
  kind: SessionKind;
  agentSessionId: string;
  title: string;
  cwd: string;
  updatedAt: number;
  imported: boolean;
}

export interface AgentHistory {
  directory: string;
  sessions: HistoricalSession[];
  warnings: string[];
}

export function discoverAgentSessions(projectId: string): Promise<AgentHistory> {
  return invoke("discover_agent_sessions", { projectId });
}

export function importAgentSessions(
  projectId: string,
  sessions: Pick<HistoricalSession, "kind" | "agentSessionId">[],
): Promise<Session[]> {
  return invoke("import_agent_sessions", { projectId, sessions });
}

export interface DiscoveredAgentProject {
  directory: string;
  name: string;
  agents: SessionKind[];
  sessionCount: number;
  importableSessionCount: number;
  lastUpdatedAt: number;
  imported: boolean;
  existingProjectId: string | null;
  recentSessions: HistoricalSession[];
  sessions: HistoricalSession[];
}

export interface DiscoveredProjects {
  projects: DiscoveredAgentProject[];
  warnings: string[];
}

export interface ProjectImportRequest {
  directory: string;
  importSessions: boolean;
  maxSessions?: number;
  agentKinds?: SessionKind[];
  selectedSessions?: Pick<HistoricalSession, "kind" | "agentSessionId">[];
}

export interface ImportedProjectSummary {
  project: Project;
  importedSessions: Session[];
}

export interface BatchProjectImportResult {
  projects: ImportedProjectSummary[];
  totalProjects: number;
  totalSessions: number;
  warnings: string[];
}

export function discoverAgentProjects(): Promise<DiscoveredProjects> {
  return invoke("discover_agent_projects");
}

export function importAgentProjects(
  projects: ProjectImportRequest[],
): Promise<BatchProjectImportResult> {
  return invoke("import_agent_projects", { projects });
}
