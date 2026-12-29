//! Shared session context menus and dialogs for the sidebar tree and center tab bar. `useSessionMenu()` returns new
//! session items, per-session actions, a dialog opener, and dialog JSX. Centralizing former LeftSidebar logic prevents
//! tab and tree menus from drifting apart.

import { AgentPermissionSelect } from "../components/AgentPermissionSelect";
import { EnvVarsEditor, parseEnvJsonString, serializeEnvMapToJson } from "../components/EnvVarsEditor";
import { Backdrop } from "../components/Backdrop";
import { chatStop } from "../ipc/chat";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { type MenuItem } from "../components/ContextMenu";
import { FormModal, type FieldDef } from "../components/FormModal";
import Icons from "../components/Icons";
import { canExportContext, exportSessionToFile } from "../exportSession";
import { t, useT } from "../i18n";
import { isV2WorkerWait } from "../types";
import { navigateSmartRename, smartRenameUrl } from "./SmartRename/navigation";
import {
  createWorktree,
  downloadFullGitbash,
  gitbashStatus,
  type GitbashStatus,
  gitFetch,
  gitPull,
  gitPush,
  listShells,
  ptyKill,
  removeWorktree,
  type ShellOption,
} from "../ipc/commands";
import { copyText, openDir } from "../ipc/info";
import { createAgentPreset } from "../ipc/presets";
import { PresetIcon } from "./agentPresetIcon";
import { agentPickerUrl, navigateAgentPicker, newAgentPickerRoute } from "./NewAgentSession/navigation";
import { newSessionHref, openNewSession } from "./NewSession/navigation";
import { onGitbashDownloadDone } from "../ipc/events";
import { env } from "../platform";
import { DOC_SAVE_EVENT } from "../hooks/useKeyboardShortcuts";
import {
  invalidateGitBranch,
  isWorktreeGone,
  peekGitBranchInfo,
  prefetchGitBranchInfo,
  refreshGitBranch,
} from "../hooks/useGitBranch";
import { isShareSurface } from "../ipc/shareBase";
import { isAgentShownInMenu, type AgentDefaultConfig } from "../store/settings";
import { type SelNode, useTermStore } from "../store/termStore";
import { findLeaf } from "./CenterPane/paneTree";
import { defaultEngineFor, effectivePermissionMode } from "../store/settings";
import {
  groupBoundRoot,
  isVirtualProject,
  resolveProjectPath,
  supportsPlanExecute,
  type NodeKind,
  type Session,
  supportsChatEngine,
  type SessionEngine,
  type SessionKind,
  type SessionRuntime,
  supportsPermissionToggle,
  worktreeGroup,
  worktreeRepoRoot,
} from "../types";
import { MARK_LABEL_KEYS, NODE_MARKS, normalizeMark } from "../marks";
import { type TreeNodeRef, type WorktreeNodeRef } from "./LeftSidebar/ProjectTree";
import { lockGroupNavigation, navigateNewGroup, useNewGroupRoute } from "./LeftSidebar/groupNavigation";
import { kindIconEl } from "./sessionViewers/sessionMeta";
import { importSessionsUrl, openImportSessions } from "./ImportSessions";
import { memoryNavigate, memoryRouteHidesRightPanel, memoryUrl } from "./Memory/navigation";
import { schedulerNavigate, schedulerRouteHidesRightPanel, schedulerUrl } from "./Scheduler/navigation";
import { isPluginEnabled, translatePluginKeySafe } from "../plugins/enabledRegistry";
import { pluginRouteHidesRightPanel } from "../plugins/host";
import { clearPluginSearchParams, pluginNavigate, pluginUrl } from "../plugins/navigation";
import { rebasedPluginUrl, REBASED_PLUGIN_ID } from "../plugins/rebasedLink";
import type { GitMenuSyncState } from "./sessionMenuDialogs";
import { kindLabel, supportsAgentArgs } from "./sessionMenuShared";
import { allowsDirectSessions, projectDisplayName } from "./LeftSidebar/systemCollections";
import { nativeDeleteKindsForNodes } from "./nativeDeleteTargets";
import {
  bindPlanExecuteUrl,
  navigateBindPlanExecute,
  navigateOrchestrationInfo,
  navigatePlanExecute,
  orchestrationInfoUrl,
  planExecuteUrl,
} from "../components/planExecuteNavigation";

// The menu's dialogs (about 30 KB) open only from a menu action, so they load on first use instead of with
// the sidebar that is on screen at startup.
const loadDialogs = () => import("./sessionMenuDialogs");
const ConfirmDelete = lazy(() => loadDialogs().then((m) => ({ default: m.ConfirmDelete })));
const DeleteWorktree = lazy(() => loadDialogs().then((m) => ({ default: m.DeleteWorktree })));
const NewAgentSession = lazy(() => loadDialogs().then((m) => ({ default: m.NewAgentSession })));
const GroupInfo = lazy(() => loadDialogs().then((m) => ({ default: m.GroupInfo })));
const MoveGroupToWorktree = lazy(() => loadDialogs().then((m) => ({ default: m.MoveGroupToWorktree })));
const NewGroup = lazy(() => loadDialogs().then((m) => ({ default: m.NewGroup })));
const ProjectInfo = lazy(() => loadDialogs().then((m) => ({ default: m.ProjectInfo })));
const ResumeSession = lazy(() => loadDialogs().then((m) => ({ default: m.ResumeSession })));
const SessionInfo = lazy(() => loadDialogs().then((m) => ({ default: m.SessionInfo })));
const SwitchBranchDialog = lazy(() => loadDialogs().then((m) => ({ default: m.SwitchBranchDialog })));
const GitSyncNotice = lazy(() => loadDialogs().then((m) => ({ default: m.GitSyncNotice })));

/** Number of direct agent shortcuts on the first New Session menu level. */
const QUICK_AGENT_COUNT = 3;
/** Default shortcut order when no recent history exists. */
const DEFAULT_QUICK_AGENTS: SessionKind[] = ["claude", "codex", "opencode"];
/** Local agent kinds eligible for one-click first-level shortcuts. Separate from AGENT_ARGS_KINDS despite overlap. */
const QUICK_AGENT_KINDS: SessionKind[] = [
  "claude",
  "codex",
  "antigravity",
  "opencode",
  "deepseek",
  "zcode",
  "pi",
  "omp",
  "copilot",
  "cursor",
  "cline",
  "crush",
  "kimi",
  "kiro",
  "grok",
  "zoo",
  "droid",
  "amp",
];

/** Built-in local agent entries shown in the New Agent Session submenu in display order. */
const BUILTIN_MENU_AGENTS: readonly (readonly [SessionKind, string])[] = [
  ["claude", "Claude"],
  ["codex", "Codex"],
  ["antigravity", "Antigravity"],
  ["opencode", "OpenCode"],
  ["deepseek", "DeepSeek"],
  ["zcode", "ZCode"],
  ["pi", "Pi"],
  ["omp", "OMP"],
  ["copilot", "Copilot"],
  ["cursor", "Cursor"],
  ["cline", "Cline"],
  ["crush", "Crush"],
  ["kimi", "Kimi Code"],
  ["kiro", "Kiro"],
  ["grok", "Grok Build"],
  ["droid", "Droid"],
  ["amp", "Amp"],
  ["zoo", "Zoo Code"],
];

/**
 * Chooses three direct New Session agent types from globally recent creations, deduplicated and filled from the
 * default Claude/Codex/OpenCode order, excluding agents hidden from the "+" menu in Settings.
 */
function computeQuickAgents(
  sessions: Session[],
  agentDefaults: Record<string, AgentDefaultConfig>,
): SessionKind[] {
  const visible = (k: SessionKind) => isAgentShownInMenu(k, agentDefaults);
  const recent = sessions
    .filter((s) => QUICK_AGENT_KINDS.includes(s.kind) && visible(s.kind))
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .map((s) => s.kind);
  const ordered: SessionKind[] = [];
  for (const k of [...recent, ...DEFAULT_QUICK_AGENTS, ...QUICK_AGENT_KINDS]) {
    if (!visible(k)) continue;
    if (!ordered.includes(k)) ordered.push(k);
    if (ordered.length === QUICK_AGENT_COUNT) break;
  }
  return ordered;
}

/**
 * Set Status for one or more sessions, shared by the single-session and multiselection menus. Its submenu
 * offers Viewed (clears the unread marker) and Pending (raises it); each is disabled when no target would
 * change. Browser sessions have no agent status and are left out, so the item is null when none remain.
 */
export function sessionStatusItem(ids: readonly string[]): MenuItem | null {
  const st = useTermStore.getState();
  const targets = ids.filter((id) => {
    const kind = (st.sessions.find((s) => s.id === id) ?? st.ephemeralSessions[id])?.kind;
    return kind !== undefined && kind !== "browser";
  });
  if (targets.length === 0) return null;
  const isMuted = (id: string) => {
    const sess = st.sessions.find((s) => s.id === id) ?? st.ephemeralSessions[id];
    return Boolean(sess?.muted || st.runtimes[id]?.muted);
  };
  const unread = targets.filter((id) => id in st.notifications).length;
  const pendingTargets = targets.filter(
    (id) => !isV2WorkerWait(st.runtimes[id]?.workflowWait) && !isMuted(id),
  );
  const pendingUnread = pendingTargets.filter((id) => id in st.notifications).length;
  return {
    label: t("tree.setStatus"),
    submenu: [
      {
        label: t("tree.filterWaiting"),
        disabled: unread === 0,
        onClick: () => useTermStore.getState().markSessionsReview(targets, "viewed"),
      },
      {
        label: t("tree.filterAsking"),
        disabled: pendingTargets.length === 0 || pendingUnread === pendingTargets.length,
        onClick: () => useTermStore.getState().markSessionsReview(pendingTargets, "pending"),
      },
    ],
  };
}

/**
 * Mute / Unmute toggle for one or more sessions, shared by single-session, tab, scratch-terminal, and
 * multiselection menus. Muted sessions never enter Pending (no unread marker, notification, or Pending count).
 */
export function sessionMuteItem(ids: readonly string[]): MenuItem | null {
  const st = useTermStore.getState();
  const targets = ids.filter((id) => {
    const kind = (st.sessions.find((s) => s.id === id) ?? st.ephemeralSessions[id])?.kind;
    return kind !== undefined && kind !== "browser";
  });
  if (targets.length === 0) return null;
  const allMuted = targets.every((id) => {
    const sess = st.sessions.find((s) => s.id === id) ?? st.ephemeralSessions[id];
    return Boolean(sess?.muted || st.runtimes[id]?.muted);
  });
  return {
    label: t(allMuted ? "tree.unmuteSession" : "tree.muteSession"),
    icon: allMuted ? <Icons.bell size={14} /> : <Icons.bellOff size={14} />,
    onClick: () => void useTermStore.getState().setSessionsMuted(targets, !allMuted),
  };
}

export type Dialog =
  | { type: "newGroup"; projectId: string; parentGroupId: string | null }
  | {
      // Custom-argument and worktree creation share a dialog for agent kind, optional name/arguments, and worktree
      // mode (none/new/existing). Normal creation remains immediate. initialWtMode selects the opening worktree tab.
      type: "newAgentSession";
      projectId: string;
      groupId: string | null;
      parentSessionId: string | null;
      initialWtMode?: "none" | "new" | "existing";
      initialWtPath?: string | null;
    }
  | {
      type: "resumeSession";
      projectId: string;
      groupId: string | null;
      parentSessionId: string | null;
      worktreePath?: string | null;
    }
  | { type: "editSession"; id: string; initial: Record<string, string> }
  | { type: "sessionInfo"; id: string; advanced?: boolean }
  | { type: "groupInfo"; id: string }
  // Read-only details for a project or collection node: name, type, root path, ID, and creation time.
  | { type: "projectInfo"; id: string }
  // Binds an existing group to a worktree; sessions already in the group keep their own directory.
  | { type: "moveGroupWorktree"; groupId: string }
  | { type: "confirmDelete"; node: TreeNodeRef }
  | { type: "confirmDeleteMany"; nodes: SelNode[] }
  | {
      // Delete Worktree lists repository worktrees; defaultPath preselects the triggering node's binding when present.
      type: "deleteWorktree";
      repoRoot: string;
      defaultPath: string | null;
    }
  | {
      type: "switchBranch";
      repoDir: string;
      displayName?: string;
    };

export interface SessionMenu {
  /** New Session items. withTerminal adds a terminal entry for sidebar/group menus; withBrowser adds a browser page
   *  only for project/group menus. */
  newSessionItems: (
    projectId: string,
    groupId: string | null,
    parentSessionId?: string | null,
    opts?: { withTerminal?: boolean; withBrowser?: boolean; worktreePath?: string | null },
  ) => MenuItem[];
  /** Hover-add items for a display-only worktree row, creating directly inside that worktree. */
  buildWorktreeAddItems: (node: WorktreeNodeRef) => MenuItem[];
  /** Context menu items for a display-only worktree row: direct creation plus flat worktree/Git actions. */
  buildWorktreeItems: (node: WorktreeNodeRef) => MenuItem[];
  /** Per-session actions. Rename appears only with onRename; sidebar uses inline rename while tabs use Edit.
   *  statusViewId adds Refresh Status, which re-checks this session against that sidebar view's status filter;
   *  it is omitted for tabs and for views without an active status filter. */
  buildSessionItems: (
    node: TreeNodeRef,
    opts?: { onRename?: () => void; statusViewId?: string | null },
  ) => MenuItem[];
  /** Reduced menu for ephemeral drafts, omitting persistence-only delete/archive/fork/export/move actions. Options
   *  customize rename/close, hide Open for tabs, or omit duplicate Close where the tab already supplies one. */
  buildScratchItems: (
    node: TreeNodeRef,
    opts?: {
      variant?: "terminal" | "browser" | "doc";
      onRename?: () => void;
      onClose?: () => void;
      showOpen?: boolean;
      omitClose?: boolean;
    },
  ) => MenuItem[];
  /** Shell-switch items for persistent or draft terminals; empty for non-terminals or when no shells are detected. */
  shellSwitchItems: (sessionId: string) => MenuItem[];
  /** Batch Move Selected To menu using moveMany. Available only for nonempty selections within one project. */
  buildMoveToMany: (sessionIds: string[]) => MenuItem | null;
  /** Batch Kill Process item for selected sessions that currently have a running process; skips ineligible ones. */
  buildKillProcessMany: (sessionIds: string[], opts?: { onDone?: () => void }) => MenuItem | null;
  /** Mark submenu offering the emoji palette plus No Mark, checking the node's current marker. Works for any node
   *  kind, so the sidebar reuses it for projects and groups. */
  buildMarkItem: (kind: NodeKind, id: string) => MenuItem;
  /** Shared Git submenu: repositories get panel entry, view changes, sync, branch switch, merge, and worktree cleanup.
   *  Empty for non-repositories. MergeModal resolves project, group, or session mergeTargetId. */
  buildGitItems: (opts: {
    repoDir: string | null;
    worktreePath?: string | null;
    mergeTargetId: string;
    targetKind?: NodeKind;
    displayName?: string;
  }) => MenuItem[];
  /** Opens a dialog, including batch and project/group deletion confirmation. */
  openDialog: (dialog: Dialog) => void;
  /** Dialog rendering owned independently by each sidebar/tab-bar hook instance. The sidebar owns group URLs. */
  dialogs: React.ReactNode;
}

/** Whether a session currently has a running process that can be ended. */
export function canKillSessionProcess(
  session: Session | undefined,
  runtime: SessionRuntime | undefined,
): boolean {
  if (session?.kind === "browser") return false;
  return Boolean(runtime?.alive ?? runtime?.status === "running");
}

/**
 * Shared menu/dialog hook. Each caller owns local dialog state; only the sidebar opts into group URL navigation.
 */
export function useSessionMenu(opts?: { groupNavigation?: boolean }): SessionMenu {
  const t = useT();
  const addSession = useTermStore((s) => s.addSession);
  const agentDefaults = useTermStore((s) => s.agentDefaults);
  const agentPresets = useTermStore((s) => s.agentPresets);
  const openSession = useTermStore((s) => s.openSession);
  const openSessionInSplit = useTermStore((s) => s.openSessionInSplit);
  const openSessionInPane = useTermStore((s) => s.openSessionInPane);
  // New Terminal creates an eph- draft only in the center pane, without persistence or a tree node.
  const newScratchTab = useTermStore((s) => s.newScratchTab);
  const openMerge = useTermStore((s) => s.openMerge);
  const openChanges = useTermStore((s) => s.openChanges);
  const updateSession = useTermStore((s) => s.updateSession);
  const deleteNode = useTermStore((s) => s.deleteNode);
  const deleteMany = useTermStore((s) => s.deleteMany);
  const moveNode = useTermStore((s) => s.moveNode);
  const moveMany = useTermStore((s) => s.moveMany);
  const archiveSession = useTermStore((s) => s.archiveSession);
  const setNodeMark = useTermStore((s) => s.setNodeMark);
  const clearNodeWorktree = useTermStore((s) => s.clearNodeWorktree);
  const setGroupWorktree = useTermStore((s) => s.setGroupWorktree);
  const forkSession = useTermStore((s) => s.forkSession);
  const closeSession = useTermStore((s) => s.closeSession);
  const setActiveTab = useTermStore((s) => s.setActiveTab);
  const closeTab = useTermStore((s) => s.closeTab);
  const requestCloseDocTab = useTermStore((s) => s.requestCloseDocTab);
  const addGroup = useTermStore((s) => s.addGroup);
  const groups = useTermStore((s) => s.groups);
  const sessions = useTermStore((s) => s.sessions);

  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [gitSyncState, setGitSyncState] = useState<GitMenuSyncState | null>(null);
  const gitSyncBusyRef = useRef(false);
  const gitSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (gitSyncTimerRef.current) clearTimeout(gitSyncTimerRef.current);
  }, []);
  const groupRoute = useNewGroupRoute(!!opts?.groupNavigation);
  const treeLoaded = useTermStore(s => s.treeLoaded);
  const newGroup = groupRoute ? (treeLoaded ? groupRoute : null) : dialog?.type === "newGroup" ? dialog : null;
  const closeNewGroup = () => {
    if (groupRoute) { lockGroupNavigation(false); navigateNewGroup(null); }
    else setDialog(null);
  };
  const [killError, setKillError] = useState<string | null>(null);
  const [killRequest, setKillRequest] = useState<{
    targets: { id: string; name: string }[];
    onDone?: () => void;
  } | null>(null);
  const [killBusy, setKillBusy] = useState(false);
  const killInFlight = useRef(false);
  const killDialogId = useId();
  const cancelKill = () => { if (!killInFlight.current) setKillRequest(null); };
  const confirmKill = async () => {
    if (!killRequest || killInFlight.current) return;
    killInFlight.current = true;
    setKillBusy(true);
    setKillError(null);
    const failed: { target: { id: string; name: string }; message: string }[] = [];
    try {
      for (const target of killRequest.targets) {
        const st = useTermStore.getState();
        const session = st.sessions.find((s) => s.id === target.id);
        // Re-check before executing so sessions that stopped after the menu opened are skipped cleanly.
        if (!canKillSessionProcess(session, st.runtimes[target.id])) continue;
        try {
          if (session?.engine === "chat") await chatStop(target.id);
          else await ptyKill(target.id);
          const latest = useTermStore.getState();
          latest.setRuntime(target.id, { status: "exited", alive: false, pid: undefined });
          latest.closeSession(target.id);
        } catch (error) {
          failed.push({ target, message: String(error) });
        }
      }
      if (failed.length > 0) {
        setKillRequest({ targets: failed.map((item) => item.target), onDone: killRequest.onDone });
        setKillError(
          killRequest.targets.length === 1
            ? failed[0].message
            : failed.map((item) => `${item.target.name}: ${item.message}`).join("\n"),
        );
      } else {
        killRequest.onDone?.();
        setKillRequest(null);
      }
    } finally {
      killInFlight.current = false;
      setKillBusy(false);
    }
  };
  // Detect platform shells once for selectors. Empty/legacy results use a text input and omit quick switching.
  const [shells, setShells] = useState<ShellOption[]>([]);
  // Windows Git Bash status controls whether Download Full Git Bash appears in the Shell submenu.
  const [gitbash, setGitbash] = useState<GitbashStatus | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      listShells()
        .then((s) => alive && setShells(s))
        .catch(() => {});
      gitbashStatus()
        .then((g) => alive && setGitbash(g))
        .catch(() => {});
    };
    refresh();
    // After full download, remove the action and refresh shells to the full path.
    const un = onGitbashDownloadDone(() => refresh());
    return () => {
      alive = false;
      void un.then((fn) => fn());
    };
  }, []);

  // switchSessionShell handles persisted/draft updates and restarts running sessions, shared with the inline selector.
  const switchShell = (id: string, shellPath: string) =>
    useTermStore.getState().switchSessionShell(id, shellPath);

  // Quick Shell items appear only for terminals with detected shells and mark the current choice.
  const shellSwitchItems = (id: string): MenuItem[] => {
    const st = useTermStore.getState();
    const sess = st.sessions.find((x) => x.id === id) ?? st.ephemeralSessions[id];
    if (!sess || sess.kind !== "terminal" || !shells.length) return [];
    const submenu: MenuItem[] = shells.map((sh) => ({
      label: (sess.shell === sh.path ? "✓ " : "　") + sh.label,
      onClick: () => void switchShell(id, sh.path),
    }));
    // On Windows, offer one-click full Git Bash when only the bundled minimal distribution is available.
    if (gitbash?.available && !gitbash.fullInstalled) {
      submenu.push({ label: "", separator: true });
      submenu.push({
        label: t("tree.downloadFullGitbash"),
        onClick: () => void downloadFullGitbash(),
      });
    }
    return [{ label: t("tree.shellMenu"), submenu }];
  };

  // Mark submenu. The label carries the emoji so the palette is readable at a glance, and the current marker is
  // checked exactly like the Shell submenu. Picking the marker that is already set clears it, mirroring the sidebar
  // marker filter, so no separate "no mark" entry is needed. Read the node from the store on demand because the same
  // builder serves projects, groups, and sessions.
  const buildMarkItem = (kind: NodeKind, id: string): MenuItem => {
    const st = useTermStore.getState();
    const node =
      kind === "project"
        ? st.projects.find((p) => p.id === id)
        : kind === "group"
          ? st.groups.find((g) => g.id === id)
          : st.sessions.find((s) => s.id === id);
    const current = normalizeMark(node?.mark);
    const check = (on: boolean) => (on ? "✓ " : "　");
    const submenu: MenuItem[] = NODE_MARKS.map((m) => ({
      label: `${check(current === m)}${m}  ${t(MARK_LABEL_KEYS[m])}`,
      onClick: () => void setNodeMark(kind, id, current === m ? null : m),
    }));
    return { label: t("mark.menu"), submenu };
  };

  // Place a session beside or into the focused pane of the active tab, grouped under one submenu. They need a visible
  // pane tree, and a focused pane that already shows this session has nothing to split or replace.
  const paneItem = (sessionId: string): MenuItem => {
    const st = useTermStore.getState();
    const tree = st.activeTabId ? st.paneTrees[st.activeTabId] : null;
    const focused = tree && st.focusedPaneId ? findLeaf(tree, st.focusedPaneId) : null;
    const disabled = !focused || focused.sessionId === sessionId;
    const submenu: MenuItem[] = [
      {
        label: t("tree.openSplitRight"),
        disabled,
        onClick: () => openSessionInSplit(sessionId, "horizontal", { source: "sidebar" }),
      },
      {
        label: t("tree.openSplitDown"),
        disabled,
        onClick: () => openSessionInSplit(sessionId, "vertical", { source: "sidebar" }),
      },
      { label: t("tree.openInFocusedPane"), disabled, onClick: () => openSessionInPane(sessionId) },
    ];
    return { label: t("tree.openInSplit"), disabled, submenu };
  };

  // Quick create/resume inherits the worktree of the group or its nearest bound ancestor into cwd/path/baseRef for
  // local sessions. Browser nodes do not inherit, and explicit custom-dialog worktree choices always take precedence.
  const groupWorktreeDefault = (
    groupId: string | null,
    kind: SessionKind,
  ): { cwd: string; worktreePath: string; worktreeBaseRef: string | null } | null => {
    if (!groupId || kind === "browser") return null;
    const g = worktreeGroup(useTermStore.getState().groups, groupId);
    if (!g?.worktreePath) return null;
    return {
      cwd: g.worktreePath,
      worktreePath: g.worktreePath,
      worktreeBaseRef: g.worktreeBaseRef ?? null,
    };
  };

  /** Directory a worktree would be created from, as `worktreeRepoRoot` resolves it. Null inside a collection with no
   *  worktree or bound project above it, which is what hides the worktree entries. */
  const menuRepoRoot = (
    projectId: string,
    groupId: string | null,
    parentSessionId: string | null,
  ): string | null => {
    const st = useTermStore.getState();
    const parent = parentSessionId ? st.sessions.find((s) => s.id === parentSessionId) : null;
    return worktreeRepoRoot(st.projects, st.groups, { projectId, groupId, parentCwd: parent?.cwd });
  };

  // Create/open immediately after kind selection, using an explicit name or generated Kind N and persisting agent arguments.
  const handleNewSession = async (
    projectId: string,
    groupId: string | null,
    kind: SessionKind,
    parentSessionId: string | null = null,
    // Terminal-only explicit shell; empty means system default.
    shell: string | null = null,
    opts?: {
      name?: string;
      agentArgs?: string;
      permissionMode?: string | null;
      /** Explicit working directory from the launch dialog; empty/absent leaves the backend default. */
      cwd?: string | null;
      /** Explicit existing worktree to bind the new session to (for example, from a worktree row). */
      worktreePath?: string | null;
      /** Preset this session came from; display data only. */
      agentPresetId?: string | null;
      /** Executable overriding the kind's default, copied from a preset or typed by the user. */
      agentPath?: string | null;
      /** Per-session environment variables as JSON (`{ "KEY": "VAL" }`); empty value unsets. */
      envJson?: string | null;
      /** How the agent is driven from the start; absent means its own terminal interface. */
      engine?: SessionEngine | null;
    },
  ) => {
    const st = useTermStore.getState();
    // Include ephemeral terminals when numbering so menu and tab/Cmd+T entry points do not collide.
    const all = [...st.sessions, ...Object.values(st.ephemeralSessions)];
    const def = st.agentDefaults[kind] ?? {};
    const label =
      kind === "claude"
        ? "Claude"
        : kind === "codex"
          ? "Codex"
          : kind === "opencode"
            ? "OpenCode"
            : kind === "copilot"
              ? "Copilot"
              : kind === "cursor"
                ? "Cursor"
                : kind === "antigravity"
                  ? "Antigravity"
                  : kind === "cline"
                    ? "Cline"
                    : kind === "pi"
                      ? "Pi"
                      : kind === "omp"
                      ? "OMP"
                      : kind === "crush"
                        ? "Crush"
                        : kind === "kimi"
                          ? "Kimi Code"
                          : kind === "kiro"
                            ? "Kiro"
                          : kind === "grok"
                            ? "Grok Build"
                          : kind === "droid"
                            ? "Droid"
                          : kind === "amp"
                            ? "Amp"
                          : kind === "zoo"
                            ? "Zoo Code"
                          : kind === "zcode"
                            ? "ZCode"
                          : kind === "deepseek"
                            ? "DeepSeek"
                        : kind === "browser"
                          ? t("kind.browser")
                        : t("kind.terminal");
    // Use the maximum existing same-kind suffix plus one; total counts regress after deletion and can collide.
    const re = new RegExp(`^${label} (\\d+)$`);
    const maxN = all
      .filter((s) => s.projectId === projectId && s.kind === kind)
      .reduce((m, s) => {
        const mt = re.exec(s.name);
        return mt ? Math.max(m, Number(mt[1])) : m;
      }, 0);
    const n = maxN + 1;
    const customName = opts?.name?.trim();
    // Explicit agentArgs/permissionMode, including empty/null, represent user choices. One-click creation omits them
    // and inherits the agent kind's global defaults.
    const rawArgs = opts?.agentArgs !== undefined ? opts.agentArgs : def.args ?? "";
    const rawPerm =
      opts?.permissionMode !== undefined ? opts.permissionMode : def.permissionMode ?? null;
    // An explicit worktree target wins over group inheritance and typed directories.
    const explicitWt = kind !== "browser" ? opts?.worktreePath?.trim() || null : null;
    // Inherit a group's cwd/worktreePath/baseRef when present.
    const wt = explicitWt
      ? { cwd: explicitWt, worktreePath: explicitWt, worktreeBaseRef: null }
      : groupWorktreeDefault(groupId, kind);
    // No explicit choice means the quick "New <agent> Session" path, whose view follows that agent's
    // default from its own settings. A session without a conversation view leaves the field unset.
    const engine =
      opts?.engine ??
      (supportsChatEngine(kind) ? defaultEngineFor(kind, st.agentDefaults) : null);
    const created = await addSession({
      projectId,
      groupId,
      name: customName || `${label} ${n}`,
      kind,
      parentSessionId,
      shell: shell || undefined,
      agentArgs: rawArgs.trim() || null,
      permissionMode: rawPerm || null,
      agentPresetId: opts?.agentPresetId ?? null,
      agentPath: opts?.agentPath ?? null,
      envJson: opts?.envJson ?? null,
      engine,
      // A group worktree wins over a typed directory, because the session belongs to that worktree.
      ...(wt
        ? { cwd: wt.cwd, worktreePath: wt.worktreePath, worktreeBaseRef: wt.worktreeBaseRef }
        : opts?.cwd?.trim()
          ? { cwd: opts.cwd.trim() }
          : {}),
    });
    if (created) openSession(created.id);
  };


  // Resume creates a new node prepopulated with an agent-session anchor, then uses the existing as-is resume flow.
  // copilot --resume= / cursor-agent --resume= / cline --id）。
  // Dialog-provided agentArgs/permissionMode start from global defaults but may be changed/cleared and persist across resumes.
  const handleResumeSession = async (
    projectId: string,
    groupId: string | null,
    parentSessionId: string | null,
    kind: SessionKind,
    agentSessionId: string,
    nameInput: string,
    opts: { agentArgs: string; permissionMode: string | null; worktreePath?: string | null },
  ) => {
    const sid = agentSessionId.trim();
    if (!sid) return;
    let name = nameInput.trim();
    if (!name) {
      // Empty name uses the same per-project, per-kind maximum suffix plus one.
      const all = useTermStore.getState().sessions;
      const label = kindLabel(kind);
      const re = new RegExp(`^${label} (\\d+)$`);
      const maxN = all
        .filter((s) => s.projectId === projectId && s.kind === kind)
        .reduce((m, s) => {
          const mt = re.exec(s.name);
          return mt ? Math.max(m, Number(mt[1])) : m;
        }, 0);
      name = `${label} ${maxN + 1}`;
    }
    // Explicit worktree target wins; otherwise resumed sessions inherit a group worktree like new sessions.
    const explicitWt = opts.worktreePath?.trim() || null;
    const wt = explicitWt
      ? { cwd: explicitWt, worktreePath: explicitWt, worktreeBaseRef: null }
      : groupWorktreeDefault(groupId, kind);
    const created = await addSession({
      projectId,
      groupId,
      name,
      kind,
      parentSessionId,
      agentSessionId: sid,
      agentArgs: opts.agentArgs.trim() || null,
      permissionMode: opts.permissionMode || null,
      ...(wt
        ? { cwd: wt.cwd, worktreePath: wt.worktreePath, worktreeBaseRef: wt.worktreeBaseRef }
        : {}),
    });
    if (created) openSession(created.id);
  };

  // New worktree session first creates an isolated worktree in the parent/project repository, then launches there.
  // Errors are shown by the dialog and no session is created.
  const handleNewWorktreeSession = async (
    projectId: string,
    groupId: string | null,
    parentSessionId: string | null,
    payload: {
      kind: SessionKind;
      name: string;
      worktreeName: string;
      agentArgs: string;
      permissionMode: string | null;
      agentPresetId?: string | null;
      agentPath?: string | null;
      envJson?: string | null;
      engine?: SessionEngine | null;
    },
  ) => {
    const st = useTermStore.getState();
    const parent = parentSessionId
      ? st.sessions.find((s) => s.id === parentSessionId)
      : null;
    const repoRoot = worktreeRepoRoot(st.projects, st.groups, { projectId, groupId, parentCwd: parent?.cwd });
    if (!repoRoot) throw new Error(t("worktree.noRepoRoot"));
    // Worktree directory and branch use a dedicated worktree name independent of the session name.
    const wt = await createWorktree(repoRoot, payload.worktreeName);
    const created = await addSession({
      projectId,
      groupId,
      name: payload.name,
      kind: payload.kind,
      cwd: wt.path,
      parentSessionId,
      worktreePath: wt.path,
      worktreeBaseRef: wt.baseRef || null,
      agentArgs: payload.agentArgs.trim() || null,
      permissionMode: payload.permissionMode || null,
      agentPresetId: payload.agentPresetId ?? null,
      agentPath: payload.agentPath ?? null,
      envJson: payload.envJson ?? null,
      engine: payload.engine ?? null,
    });
    if (created) openSession(created.id);
  };

  // Existing-worktree creation points cwd/path at the selection. Its historical base cannot be reconstructed, so
  // baseRef remains empty and landing falls back to the main worktree's current branch.
  const handleNewSessionInWorktree = async (
    projectId: string,
    groupId: string | null,
    parentSessionId: string | null,
    payload: {
      kind: SessionKind;
      name: string;
      worktreePath: string;
      agentArgs: string;
      permissionMode: string | null;
      agentPresetId?: string | null;
      agentPath?: string | null;
      envJson?: string | null;
      engine?: SessionEngine | null;
    },
  ) => {
    const created = await addSession({
      projectId,
      groupId,
      name: payload.name,
      kind: payload.kind,
      cwd: payload.worktreePath,
      parentSessionId,
      worktreePath: payload.worktreePath,
      worktreeBaseRef: null,
      agentArgs: payload.agentArgs.trim() || null,
      permissionMode: payload.permissionMode || null,
      agentPresetId: payload.agentPresetId ?? null,
      agentPath: payload.agentPath ?? null,
      envJson: payload.envJson ?? null,
      engine: payload.engine ?? null,
    });
    if (created) openSession(created.id);
  };

  // New Terminal creates a center-only eph- draft, never a tree child. Multiple detected shells produce a submenu;
  // otherwise create directly with the configured default, matching tab plus/Cmd+T.
  const newTerminalItem = (
    projectId: string,
    groupId: string | null,
    parentSessionId: string | null,
    cwd?: string | null,
  ): MenuItem => {
    const target = { projectId, groupId, sessionId: parentSessionId };
    const cwdOpt = cwd ? { cwd } : {};
    const defaultShell = shells.find((sh) => sh.isDefault);
    return shells.length
      ? {
          label: t("tree.newTerminalSession"),
          icon: kindIconEl("terminal"),
          submenu: [
            {
              label: defaultShell
                ? t("tree.shellSystemDefaultWithName", defaultShell.label)
                : t("tree.shellSystemDefault"),
              onClick: () => void newScratchTab({ shell: null, target, ...cwdOpt }),
            },
            ...shells.map((sh) => ({
              label: sh.label,
              onClick: () => void newScratchTab({ shell: sh.path, target, ...cwdOpt }),
            })),
          ],
        }
      : {
          label: t("tree.newTerminalSession"),
          icon: kindIconEl("terminal"),
          onClick: () => void newScratchTab({ target, ...cwdOpt }),
        };
  };

  // New Session can include browser, terminal, agent submenu, and resume. withTerminal is used by sidebar plus/project/group
  // menus but not child-session menus. withBrowser creates a persistent Browser node only for project/group menus and
  // is hidden remotely because no native child WebView exists.
  // The "no group" entry of Move To: a collection, including Tasks and Chats, is named instead of called a project root.
  const ungroupedTarget = (projectId: string): Pick<MenuItem, "label" | "icon"> => {
    const project = useTermStore.getState().projects.find((p) => p.id === projectId);
    return isVirtualProject(project)
      ? { label: t("tree.collectionRoot", projectDisplayName(t, project!)), icon: <Icons.collection size={14} /> }
      : { label: t("tree.projectRoot"), icon: <Icons.project size={14} /> };
  };

  const newSessionItems = (
    projectId: string,
    groupId: string | null,
    parentSessionId: string | null = null,
    opts?: { withTerminal?: boolean; withBrowser?: boolean; worktreePath?: string | null },
  ): MenuItem[] => {
    const worktreePath = opts?.worktreePath?.trim() || null;
    const wtOpt = worktreePath ? { worktreePath } : undefined;
    return [
    // New Session opens a tab for choosing the agent, model, view and worktree and typing the first task.
    {
      label: t("newSession.menu"),
      icon: <Icons.sparkle size={14} />,
      href: newSessionHref({ projectId, groupId, parentSessionId, worktreePath }),
      onClick: () => openNewSession({ projectId, groupId, parentSessionId, worktreePath }),
    },
    ...(opts?.withBrowser && (env.isTauri || env.isElectron)
      ? [
          {
            label: t("tree.newBrowserPage"),
            icon: kindIconEl("browser"),
            onClick: () => void handleNewSession(projectId, groupId, "browser"),
          },
        ]
      : []),
    ...(opts?.withTerminal ? [newTerminalItem(projectId, groupId, parentSessionId, worktreePath)] : []),
    // Show three recent/default direct agent shortcuts; the complete set, remote, and custom creation remain nested.
    ...computeQuickAgents(sessions, agentDefaults).map((k) => ({
      label: t("tree.newAgentSession", kindLabel(k)),
      icon: kindIconEl(k),
      onClick: () => void handleNewSession(projectId, groupId, k, parentSessionId, null, wtOpt),
    })),
    // Group the full agent list under New Agent Session rather than occupying most of the top-level menu.
    {
      label: t("tree.newAgentSessionGroup"),
      icon: <Icons.bot size={14} />,
      submenu: (() => {
        const visibleAgents = BUILTIN_MENU_AGENTS.filter(([k]) => isAgentShownInMenu(k, agentDefaults));
        return [
        ...(!worktreePath
          ? [
              {
                label: t("agentPicker.title"),
                icon: <Icons.search size={14} />,
                href: agentPickerUrl(newAgentPickerRoute({ projectId, groupId, anchorId: parentSessionId, placement: parentSessionId ? "child" : "sibling" })),
                onClick: () => navigateAgentPicker(agentPickerUrl(newAgentPickerRoute({ projectId, groupId, anchorId: parentSessionId, placement: parentSessionId ? "child" : "sibling" }))),
              },
              ...(visibleAgents.length > 0 ? [{ label: "", separator: true } as MenuItem] : []),
            ]
          : []),
        // Local agents create immediately through the default fast path.
        ...visibleAgents.map(([k, label]): MenuItem => ({
          label: t("tree.newAgentSession", label),
          icon: kindIconEl(k),
          onClick: () => void handleNewSession(projectId, groupId, k, parentSessionId, null, wtOpt),
        })),
        // Saved presets, listed after the built-in agents they behave like. Each launches directly with
        // its own executable and defaults, which is the point of saving one.
        ...(agentPresets.length > 0
          ? [
              { label: "", separator: true } as MenuItem,
              ...agentPresets.map(
                (p): MenuItem => ({
                  label: t("tree.newAgentSession", p.name),
                  icon: <PresetIcon preset={p} />,
                  onClick: () =>
                    void handleNewSession(
                      projectId,
                      groupId,
                      p.baseKind,
                      parentSessionId,
                      null,
                      {
                        name: p.name,
                        agentArgs: p.agentArgs ?? "",
                        permissionMode: p.permissionMode ?? null,
                        agentPresetId: p.id,
                        agentPath: p.execPath ?? null,
                        ...wtOpt,
                      },
                    ),
                }),
              ),
            ]
          : []),
        // Custom launch arguments use the dialog for kind, optional name, and arguments.
        { label: "", separator: true },
        {
          label: t("tree.newAgentSessionCustom"),
          icon: <Icons.sliders size={14} />,
          onClick: () =>
            setDialog({
              type: "newAgentSession",
              projectId,
              groupId,
              parentSessionId,
              ...(worktreePath ? { initialWtMode: "existing" as const, initialWtPath: worktreePath } : {}),
            }),
        },
        ];
      })(),
    },
    // New Worktree Session shares the custom dialog but opens in new-worktree mode; users can change to existing/none.
    // It needs a repository to branch from, so it is omitted inside a collection that has none or on a worktree row.
    ...(!worktreePath && menuRepoRoot(projectId, groupId, parentSessionId)
      ? [
          {
            label: t("tree.newWorktreeSession"),
            icon: <Icons.branch size={14} />,
            onClick: () =>
              setDialog({
                type: "newAgentSession",
                projectId,
                groupId,
                parentSessionId,
                initialWtMode: "new",
              }),
          } as MenuItem,
        ]
      : []),
    ...(!worktreePath
      ? (() => {
          const href = planExecuteUrl({ projectId, groupId, parentSessionId });
          return [{ label: t("tree.newPlanExecuteSession"), icon: <Icons.planExecute size={14} />, href,
            onClick: () => navigatePlanExecute(href) }];
        })()
      : []),
    ...(!worktreePath && !groupId && !parentSessionId && useTermStore.getState().projects.some((p) => p.id === projectId && p.rootPath)
      ? [{
          label: `${t("importSessions.title")}…`,
          href: importSessionsUrl(projectId),
          icon: <Icons.restart size={14} />,
          onClick: () => openImportSessions(projectId),
        }]
      : []),
    // Resume remains adjacent to creation actions in the Session section.
    {
      label: t("tree.resumeSession"),
      icon: <Icons.restart size={14} />,
      onClick: () =>
        setDialog({
          type: "resumeSession",
          projectId,
          groupId,
          parentSessionId,
          ...(worktreePath ? { worktreePath } : {}),
        }),
    },
  ];
  };

  // Hover-add menu for a virtual worktree row: creates persistent sessions inside the worktree when its container
  // allows direct sessions; under a user collection root only a scratch terminal is offered.
  const buildWorktreeAddItems = (wt: WorktreeNodeRef): MenuItem[] => {
    if (isWorktreeGone(wt.path)) return [];
    const st = useTermStore.getState();
    const project = st.projects.find((p) => p.id === wt.projectId);
    const canDirectSession =
      wt.groupId !== null || wt.parentSessionId !== null || allowsDirectSessions(project);
    if (!canDirectSession) {
      return [newTerminalItem(wt.projectId, wt.groupId, wt.parentSessionId, wt.path)];
    }
    return newSessionItems(wt.projectId, wt.groupId, wt.parentSessionId, {
      withTerminal: true,
      worktreePath: wt.path,
    });
  };

  // Context menu for a virtual worktree row: direct creation followed by flat worktree and Git actions.
  const buildWorktreeItems = (wt: WorktreeNodeRef): MenuItem[] => {
    const sep: MenuItem = { label: "", separator: true };
    const gone = isWorktreeGone(wt.path);
    const addItems = buildWorktreeAddItems(wt);
    const deleteRepoRoot = gone
      ? menuRepoRoot(wt.projectId, wt.groupId, wt.parentSessionId)
      : wt.path;
    return [
      ...(addItems.length ? [...addItems, sep] : []),
      {
        label: t("tree.copyWorktreePath"),
        onClick: () => void copyText(wt.path),
      },
      ...(!gone
        ? [
            {
              label: t("tree.openWorktreeDir"),
              onClick: () => void openDir(wt.path),
            },
            {
              label: t("tree.viewChanges"),
              icon: <Icons.docLines size={14} />,
              onClick: () => openChanges(wt.path),
            },
            {
              label: t("tree.merge"),
              onClick: () => openMerge({ repoDir: wt.path, displayName: wt.name }),
            },
          ]
        : []),
      ...(deleteRepoRoot
        ? [
            sep,
            {
              label: t("tree.deleteWorktreeMenu"),
              danger: true,
              onClick: () =>
                setDialog({
                  type: "deleteWorktree",
                  repoRoot: deleteRepoRoot,
                  defaultPath: wt.path,
                }),
            },
          ]
        : []),
    ];
  };

  const runGitSync = (
    repoDir: string,
    action: "fetch" | "pull" | "push",
    openPanel?: () => void,
  ) => {
    if (gitSyncBusyRef.current) return;
    gitSyncBusyRef.current = true;
    if (gitSyncTimerRef.current) {
      clearTimeout(gitSyncTimerRef.current);
      gitSyncTimerRef.current = null;
    }
    const runningKey =
      action === "fetch"
        ? "git.running.fetch"
        : action === "pull"
          ? "git.running.pull"
          : "git.running.push";
    setGitSyncState({ phase: "running", message: t(runningKey) });
    const req =
      action === "fetch"
        ? gitFetch(repoDir)
        : action === "pull"
          ? gitPull(repoDir, "ff-only")
          : gitPush(repoDir, false);
    void req
      .then(() => {
        refreshGitBranch(repoDir);
        const doneKey =
          action === "fetch"
            ? "tree.gitFetchDone"
            : action === "pull"
              ? "tree.gitPullDone"
              : "tree.gitPushDone";
        setGitSyncState({ phase: "done", message: t(doneKey) });
        gitSyncTimerRef.current = setTimeout(() => {
          gitSyncTimerRef.current = null;
          setGitSyncState((cur) => (cur?.phase === "done" ? null : cur));
        }, 3000);
      })
      .catch((err) => {
        const msg = (err instanceof Error ? err.message : String(err ?? "")).toLowerCase();
        let friendly = t("tree.gitSyncFailed");
        if (
          action === "pull" &&
          (msg.includes("fast-forward") || msg.includes("diverg") || msg.includes("ff-only"))
        ) {
          friendly = t("tree.gitPullDiverged");
        } else if (
          action === "push" &&
          (msg.includes("rejected") || msg.includes("fetch first") || msg.includes("non-fast-forward"))
        ) {
          friendly = t("tree.gitPushRejected");
        } else if (
          msg.includes("no remote") ||
          msg.includes("no configured push destination") ||
          msg.includes("no upstream")
        ) {
          friendly = t("tree.gitNoRemote");
        } else if (
          msg.includes("uncommitted") ||
          msg.includes("overwritten") ||
          msg.includes("local changes")
        ) {
          friendly = t("tree.gitSyncDirtyError");
        }
        setGitSyncState({
          phase: "error",
          message: friendly,
          onOpenPanel: !isShareSurface ? openPanel : undefined,
        });
      })
      .finally(() => {
        gitSyncBusyRef.current = false;
      });
  };

  // Git submenu offers panel entry, View Changes, Pull/Push/Fetch, Switch/Create Branch, Merge, and Worktree actions.
  // Hide known non-repositories; optimistically show unknown paths while warming cache. Worktree nodes skip detection.
  const buildGitItems = (opts: {
    repoDir: string | null;
    worktreePath?: string | null;
    mergeTargetId: string;
    targetKind?: NodeKind;
    displayName?: string;
  }): MenuItem[] => {
    const { repoDir, worktreePath, mergeTargetId, targetKind, displayName } = opts;
    if (!repoDir) return [];
    if (!worktreePath) {
      const info = peekGitBranchInfo(repoDir);
      if (info == null) prefetchGitBranchInfo(repoDir);
      else if (!info.isRepo) return []; // Known non-repository.
    }
    const resolveTargetKind = (): NodeKind => {
      if (targetKind) return targetKind;
      const st = useTermStore.getState();
      if (st.sessions.some((s) => s.id === mergeTargetId) || mergeTargetId in st.ephemeralSessions) {
        return "session";
      }
      if (st.groups.some((g) => g.id === mergeTargetId)) return "group";
      return "project";
    };
    const openGitPanel = () => {
      const search = window.location.search;
      if (memoryRouteHidesRightPanel(search)) memoryNavigate(memoryUrl(""));
      if (schedulerRouteHidesRightPanel(search)) schedulerNavigate(schedulerUrl(null));
      if (pluginRouteHidesRightPanel(search)) clearPluginSearchParams();
      const st = useTermStore.getState();
      st.setInspectTarget?.({ id: mergeTargetId, kind: resolveTargetKind() });
      st.setInspectorTab?.("git");
      if (st.rightCollapsed) st.toggleRight?.();
    };
    const syncDisabled = gitSyncState?.phase === "running";
    const sep: MenuItem = { label: "", separator: true };
    return [
      {
        label: t("tree.gitMenu"),
        icon: <Icons.branch size={14} />,
        submenu: [
          ...(!isShareSurface
            ? [
                {
                  label: t("tree.gitOpenPanel"),
                  icon: <Icons.git size={14} />,
                  onClick: openGitPanel,
                },
              ]
            : []),
          ...(isPluginEnabled(REBASED_PLUGIN_ID)
            ? [
                {
                  label: t("gw.title"),
                  href: rebasedPluginUrl(repoDir),
                  onClick: () => pluginNavigate(rebasedPluginUrl(repoDir)),
                },
              ]
            : []),
          {
            label: t("tree.viewChanges"),
            icon: <Icons.docLines size={14} />,
            onClick: () => openChanges(repoDir),
          },
          sep,
          {
            label: t("git.pull"),
            icon: <Icons.download size={14} />,
            disabled: syncDisabled,
            onClick: () => runGitSync(repoDir, "pull", openGitPanel),
          },
          {
            label: t("git.push"),
            icon: <Icons.upload size={14} />,
            disabled: syncDisabled,
            onClick: () => runGitSync(repoDir, "push", openGitPanel),
          },
          {
            label: t("git.fetch"),
            icon: <Icons.restart size={14} />,
            disabled: syncDisabled,
            onClick: () => runGitSync(repoDir, "fetch", openGitPanel),
          },
          sep,
          {
            label: t("tree.gitSwitchBranchMenu"),
            icon: <Icons.branch size={14} />,
            onClick: () =>
              setDialog({
                type: "switchBranch",
                repoDir,
                displayName,
              }),
          },
          { label: t("tree.merge"), onClick: () => openMerge(mergeTargetId) },
          ...(worktreePath
            ? [
                sep,
                {
                  label: t("tree.copyWorktreePath"),
                  onClick: () => void copyText(worktreePath),
                },
                {
                  label: t("tree.openWorktreeDir"),
                  onClick: () => void openDir(worktreePath),
                },
              ]
            : []),
          // Any repository node can open Delete Worktree; preselect its binding or leave selection empty.
          sep,
          {
            label: t("tree.deleteWorktreeMenu"),
            danger: true,
            onClick: () =>
              setDialog({
                type: "deleteWorktree",
                repoRoot: repoDir,
                defaultPath: worktreePath ?? null,
              }),
          },
        ],
      },
    ];
  };

  // Per-session actions shared by tree nodes and tabs.
  const buildSessionItems = (
    node: TreeNodeRef,
    opts?: { onRename?: () => void; statusViewId?: string | null },
  ): MenuItem[] => {
    const sep: MenuItem = { label: "", separator: true };
    // Refresh Status re-checks only this row against the pane's status filter, so a session that finished working
    // leaves an Awaiting/Working view without refreshing every other row.
    const statusView = opts?.statusViewId
      ? useTermStore.getState().sidebarTreeViews.find((v) => v.id === opts.statusViewId)
      : undefined;
    const refreshStatusItem: MenuItem | null =
      statusView?.statusFilter
        ? {
            label: t("tree.refreshStatusMatch"),
            icon: <Icons.restart size={14} />,
            onClick: () =>
              useTermStore
                .getState()
                .refreshSidebarTreeViewStatusMatch(statusView.id, node.id),
          }
        : null;
    const renameItem: MenuItem | null = opts?.onRename
      ? { label: t("common.rename"), onClick: opts.onRename }
      : null;
    const remove: MenuItem = {
      label: t("tree.deleteSession"),
      danger: true,
      onClick: () => setDialog({ type: "confirmDelete", node }),
    };

    const buildMoveTo = (): MenuItem => {
      const inProject = groups.filter((g) => g.projectId === node.projectId);
      const flat: { id: string; label: string }[] = [];
      const walk = (parentGroupId: string | null, depth: number) => {
        for (const g of inProject.filter((g) => (g.parentGroupId ?? null) === parentGroupId)) {
          flat.push({ id: g.id, label: "　".repeat(depth) + g.name });
          walk(g.id, depth + 1);
        }
      };
      walk(null, 0);
      const rootItem: MenuItem = {
        ...ungroupedTarget(node.projectId),
        disabled: node.groupId === null,
        onClick: () => void moveNode("session", node.id, node.projectId, null, null, Date.now()),
      };
      const groupItems: MenuItem[] = flat.map((g) => ({
        label: g.label,
        icon: <Icons.folder size={14} />,
        disabled: node.groupId === g.id,
        onClick: () => void moveNode("session", node.id, node.projectId, g.id, null, Date.now()),
      }));

      // Session targets nest this session like dropping on a session. Exclude self and its subtree to prevent cycles;
      // disable the current parent.
      const self = sessions.find((s) => s.id === node.id);
      const inProjectSessions = sessions.filter((s) => s.projectId === node.projectId);
      const sessFlat: { id: string; groupId: string | null; kind: SessionKind; label: string }[] =
        [];
      const sessWalk = (parentSessionId: string | null, depth: number) => {
        for (const s of inProjectSessions.filter(
          (s) => (s.parentSessionId ?? null) === parentSessionId,
        )) {
          if (s.id === node.id) continue; // Skip self and the entire subtree.
          sessFlat.push({
            id: s.id,
            groupId: s.groupId ?? null,
            kind: s.kind,
            label: "　".repeat(depth) + s.name,
          });
          sessWalk(s.id, depth + 1);
        }
      };
      sessWalk(null, 0);
      // Moving under a session adopts the target's group, matching dropOnSession.
      const sessionItems: MenuItem[] = sessFlat.map((s) => ({
        label: s.label,
        icon: kindIconEl(s.kind, 14),
        disabled: self?.parentSessionId === s.id,
        onClick: () =>
          void moveNode("session", node.id, node.projectId, s.groupId, s.id, Date.now()),
      }));

      const submenu: MenuItem[] = [rootItem, ...groupItems];
      if (sessionItems.length > 0) {
        submenu.push(
          { label: "", separator: true },
          { label: t("tree.moveToSession"), disabled: true },
          ...sessionItems,
        );
      }
      return { label: t("tree.moveTo"), submenu };
    };

    const sessionRec = sessions.find((s) => s.id === node.id);
    // Browser nodes keep only Open, optional Rename, Move, and Delete; PTY/agent-specific actions do not apply.
    if (sessionRec?.kind === "browser") {
      const items: MenuItem[] = [
        { label: t("common.open"), onClick: () => openSession(node.id) },
        sep,
      ];
      if (renameItem) items.push(renameItem, sep);
      if (refreshStatusItem) items.push(refreshStatusItem);
      items.push(buildMarkItem("session", node.id), sep, buildMoveTo(), sep, remove);
      return items;
    }
    // Fork is available only to agents with native fork support (Droid supports fork in the terminal view only).
    const canFork =
      (sessionRec?.kind === "claude" ||
        sessionRec?.kind === "codex" ||
        sessionRec?.kind === "pi" ||
        sessionRec?.kind === "omp" ||
        sessionRec?.kind === "zcode" ||
        (sessionRec?.kind === "droid" && sessionRec.engine !== "chat")) &&
      !!sessionRec?.agentSessionId;

    // Quick shell switching applies only to plain terminals with detected shells; agents use fixed injection logic.
    const shellMenu = shellSwitchItems(node.id);

    // Git directory priority is worktree, session cwd, then project root for inherited empty cwd.
    const gitRepoDir =
      sessionRec?.worktreePath ||
      (sessionRec?.cwd ?? "").trim() ||
      (useTermStore.getState().projects.find((p) => p.id === node.projectId)?.rootPath ?? "").trim() ||
      null;

    const statusItem = sessionStatusItem([node.id]);
    const muteItem = sessionMuteItem([node.id]);
    const items: MenuItem[] = [
      { label: t("common.open"), onClick: () => openSession(node.id) },
      { label: t("tree.openNewTab"), onClick: () => openSession(node.id, { newTab: true }) },
      paneItem(node.id),
      { label: t("tree.newChildSession"), submenu: newSessionItems(node.projectId, node.groupId, node.id) },
      ...(sessionRec
        ? (() => {
            const newHref = planExecuteUrl({
              projectId: node.projectId,
              groupId: node.groupId,
              parentSessionId: node.id,
            });
            const eligible =
              sessionRec.engine === "chat" && supportsPlanExecute(sessionRec.kind);
            const planHref = eligible ? bindPlanExecuteUrl({ plannerId: node.id }) : undefined;
            const execHref = eligible
              ? bindPlanExecuteUrl({ role: "exec", sessionIds: [node.id] })
              : undefined;
            const infoHref = sessionRec.orchestrationRole ? orchestrationInfoUrl(node.id) : undefined;
            const infoItem: MenuItem | null = infoHref
              ? {
                  label: t("tree.orchestrationInfo"),
                  icon: <Icons.planExecute size={14} />,
                  href: infoHref,
                  onClick: (event: React.MouseEvent) => {
                    if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
                    event?.preventDefault?.();
                    navigateOrchestrationInfo(infoHref);
                  },
                }
              : null;
            return [
              {
                label: t("tree.orchestrationMenu"),
                icon: <Icons.planExecute size={14} />,
                submenu: [
                  ...(infoItem ? [infoItem, sep] : []),
                  {
                    label: t("tree.newPlanExecuteSession"),
                    icon: <Icons.planExecute size={14} />,
                    href: newHref,
                    onClick: (event: React.MouseEvent) => {
                      if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
                      event?.preventDefault?.();
                      navigatePlanExecute(newHref);
                    },
                  },
                  {
                    label: t("tree.bindPlanExecuteWorkflow"),
                    icon: <Icons.planExecute size={14} />,
                    disabled: !eligible,
                    href: planHref,
                    onClick: (event: React.MouseEvent) => {
                      if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
                      event?.preventDefault?.();
                      if (planHref) navigateBindPlanExecute(planHref);
                    },
                  },
                  {
                    label: t("tree.bindAsExecutorWorkflow"),
                    icon: <Icons.planExecute size={14} />,
                    disabled: !eligible,
                    href: execHref,
                    onClick: (event: React.MouseEvent) => {
                      if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
                      event?.preventDefault?.();
                      if (execHref) navigateBindPlanExecute(execHref);
                    },
                  },
                ],
              } as MenuItem,
            ];
          })()
        : []),
      ...shellMenu,
      ...(canFork
        ? [{ label: t("tree.forkSession"), onClick: () => void forkSession(node.id) }]
        : []),
      // Export context for local Claude/Codex sessions with captured parseable conversation IDs.
      ...(sessionRec && canExportContext(sessionRec)
        ? [{ label: t("tree.exportSession"), onClick: () => void exportSessionToFile(sessionRec) }]
        : []),
      // The session knowledge base is a regular feature; the action stays at the top level of the menu.
      ...(sessionRec
        ? [
            {
              label: t("memory.add"),
              href: memoryUrl(`compile/${node.id}`),
              onClick: () => memoryNavigate(memoryUrl(`compile/${node.id}`)),
            },
          ]
        : []),
      // When the Bots plugin is enabled, allow handing any session/worktree over to a Bot.
      ...(sessionRec && isPluginEnabled("bots")
        ? (() => {
            const handHref = pluginUrl("bots", `handover?sessionId=${encodeURIComponent(node.id)}`);
            const translated = translatePluginKeySafe("bots", "bots.handToBot");
            const label = translated === "bots.handToBot" ? "Hand to Bot…" : translated;
            return [
              {
                label,
                icon: <Icons.bot size={14} />,
                href: handHref,
                onClick: (event: React.MouseEvent) => {
                  if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
                  event?.preventDefault?.();
                  pluginNavigate(handHref);
                },
              } as MenuItem,
            ];
          })()
        : []),
      // Show the Git submenu for any session whose working directory is a repository, not just worktrees.
      ...buildGitItems({
        repoDir: gitRepoDir,
        worktreePath: sessionRec?.worktreePath,
        mergeTargetId: node.id,
        targetKind: "session",
        displayName: sessionRec?.name,
      }),
      // Convert to Normal appears only after the bound worktree directory is deleted; it clears bindings/cwd so
      // launches return to project root. Worktree deletion and conversion are separate actions.
      ...(isWorktreeGone(sessionRec?.worktreePath)
        ? [
            {
              label: t("tree.convertToNormalSession"),
              onClick: () => void clearNodeWorktree("session", node.id),
            },
          ]
        : []),
      sep,
      ...(refreshStatusItem ? [refreshStatusItem] : []),
      ...(statusItem ? [statusItem] : []),
      ...(muteItem ? [muteItem] : []),
      // Marks apply only to persisted nodes; drafts have no database row to write.
      buildMarkItem("session", node.id),
      {
        label: t("tree.sessionInfo"),
        // Option/Alt opens advanced mode with the complete launch command.
        onClick: (e) => setDialog({ type: "sessionInfo", id: node.id, advanced: e.altKey }),
      },
      ...(sessionRec?.orchestrationRole
        ? (() => {
            const infoHref = orchestrationInfoUrl(node.id);
            return [
              {
                label: t("tree.orchestrationInfo"),
                icon: <Icons.planExecute size={14} />,
                href: infoHref,
                onClick: (event: React.MouseEvent) => {
                  if (event?.metaKey || event?.ctrlKey || event?.shiftKey || event?.altKey) return;
                  event?.preventDefault?.();
                  navigateOrchestrationInfo(infoHref);
                },
              } as MenuItem,
            ];
          })()
        : []),
      {
        label: t("common.edit"),
        onClick: () => {
          const s = useTermStore.getState().sessions.find((x) => x.id === node.id);
          setDialog({
            type: "editSession",
            id: node.id,
            initial: {
              name: s?.name ?? node.name,
              shell: s?.shell ?? "",
              cwd: s?.cwd ?? "",
              initCmd: s?.initCmd ?? "",
              agentArgs: s?.agentArgs ?? "",
              envJson: s?.envJson ?? "",
              // Show the permission the session launches with, including one inherited from the agent default.
              permissionMode: s ? effectivePermissionMode(s, useTermStore.getState().agentDefaults) ?? "" : "",
            },
          });
        },
      },
    ];
    if (renameItem) items.push(renameItem);
    if (sessionRec && sessionRec.kind !== "terminal") {
      items.push({
        label: t("sessionTitle.menu"),
        icon: <Icons.sparkle size={14} />,
        disabled: !sessionRec.agentSessionId && sessionRec.engine !== "chat",
        href: smartRenameUrl(sessionRec.id),
        onClick: event => { event.preventDefault(); navigateSmartRename(sessionRec.id); },
      });
    }
    items.push(sep, buildMoveTo(), sep);
    // Chat processes live outside the PTY manager. Closing their pane only releases them when idle,
    // so explicitly stop the owning engine before closing the view. The backend's `alive` decides when it has
    // reported one: `status` only knows about processes this client started, and a chat process that exits
    // on its own never clears it.
    const rt = useTermStore.getState().runtimes[node.id];
    if (canKillSessionProcess(sessionRec, rt)) {
      items.push({
        label: t("tree.killProcess"),
        onClick: () => {
          if (killInFlight.current) return;
          setKillError(null);
          setKillRequest({ targets: [{ id: node.id, name: node.name }] });
        },
      });
    }
    items.push(
      { label: t("tree.archiveSession"), onClick: () => void archiveSession(node.id) },
      remove,
    );
    return items;
  };

  // Batch Move Selected To uses one moveMany call for a same-project selection. Cross-project moves are ambiguous;
  // targets already containing every selected session are disabled.
  const buildMoveToMany = (sessionIds: string[]): MenuItem | null => {
    const recs = sessionIds
      .map((id) => sessions.find((s) => s.id === id))
      .filter((s): s is Session => !!s);
    if (recs.length === 0) return null;
    const projectId = recs[0].projectId;
    if (!recs.every((s) => s.projectId === projectId)) return null; // Mixed-project selection is unsupported.

    const ids = recs.map((s) => s.id);
    const inProject = groups.filter((g) => g.projectId === projectId);
    const flat: { id: string; label: string }[] = [];
    const walk = (parentGroupId: string | null, depth: number) => {
      for (const g of inProject.filter((g) => (g.parentGroupId ?? null) === parentGroupId)) {
        flat.push({ id: g.id, label: "　".repeat(depth) + g.name });
        walk(g.id, depth + 1);
      }
    };
    walk(null, 0);

    const rootItem: MenuItem = {
      ...ungroupedTarget(projectId),
      // Disable project root when every session is already ungrouped there.
      disabled: recs.every((s) => (s.groupId ?? null) === null),
      onClick: () => void moveMany(ids, projectId, null, null),
    };
    const groupItems: MenuItem[] = flat.map((g) => ({
      label: g.label,
      icon: <Icons.folder size={14} />,
      // Disable a group that already contains every selected session.
      disabled: recs.every((s) => (s.groupId ?? null) === g.id),
      onClick: () => void moveMany(ids, projectId, g.id, null),
    }));

    return { label: t("tree.moveSelected"), submenu: [rootItem, ...groupItems] };
  };

  // Batch Kill Process appears whenever at least one selected session has a running process;
  // ineligible sessions are omitted and never executed.
  const buildKillProcessMany = (
    sessionIds: string[],
    opts?: { onDone?: () => void },
  ): MenuItem | null => {
    const st = useTermStore.getState();
    const seen = new Set<string>();
    const targets: { id: string; name: string }[] = [];
    for (const id of sessionIds) {
      if (seen.has(id)) continue;
      seen.add(id);
      const session = st.sessions.find((s) => s.id === id);
      if (!session || !canKillSessionProcess(session, st.runtimes[id])) continue;
      targets.push({ id: session.id, name: session.name });
    }
    if (targets.length === 0) return null;
    return {
      label:
        targets.length === 1
          ? t("tree.killProcess")
          : t("tree.killProcessSelected", targets.length),
      onClick: () => {
        if (killInFlight.current) return;
        setKillError(null);
        setKillRequest({ targets, onDone: opts?.onDone });
      },
    };
  };

  // Reduced draft menu for temporary terminal sessions, browser tabs, and document tabs.
  const buildScratchItems = (
    node: TreeNodeRef,
    opts?: {
      variant?: "terminal" | "browser" | "doc";
      onRename?: () => void;
      onClose?: () => void;
      showOpen?: boolean;
      omitClose?: boolean;
    },
  ): MenuItem[] => {
    const sep: MenuItem = { label: "", separator: true };
    const variant = opts?.variant ?? "terminal";
    const showOpen = opts?.showOpen ?? true;
    const items: MenuItem[] = [];

    // Open uses openSession for terminals; browser/doc drafts simply focus their tab.
    if (showOpen) {
      if (variant === "terminal") {
        items.push(
          { label: t("common.open"), onClick: () => openSession(node.id) },
          { label: t("tree.openNewTab"), onClick: () => openSession(node.id, { newTab: true }) },
          paneItem(node.id),
        );
      } else {
        items.push({ label: t("common.open"), onClick: () => setActiveTab(node.id) });
      }
      items.push(sep);
    }

    // Convert to Permanent was removed for center-only terminal/browser drafts. Document Save persists content and remains.
    if (variant === "doc") {
      items.push({
        label: t("tree.persistDoc"),
        onClick: () =>
          window.dispatchEvent(new CustomEvent(DOC_SAVE_EVENT, { detail: node.id })),
      });
    }

    if (opts?.onRename) items.push({ label: t("common.rename"), onClick: opts.onRename });

    // Session Info and Mute apply only to terminal drafts; browser/document drafts are not sessions.
    if (variant === "terminal") {
      const muteItem = sessionMuteItem([node.id]);
      if (muteItem) items.push(muteItem);
      items.push({
        label: t("tree.sessionInfo"),
        // Option/Alt opens advanced mode with the complete launch command.
        onClick: (e) => setDialog({ type: "sessionInfo", id: node.id, advanced: e.altKey }),
      });
    }

    if (!opts?.omitClose) {
      // Close Draft replaces End/Archive/Delete: terminals terminate and discard, browsers destroy their child WebView,
      // and documents use dirty-close confirmation.
      const closeDefault =
        variant === "doc"
          ? () => requestCloseDocTab(node.id)
          : variant === "browser"
            ? () => closeTab(node.id)
            : () => {
                void ptyKill(node.id).catch(() => {});
                closeSession(node.id);
              };
      items.push(sep, {
        label: t("tree.closeScratch"),
        danger: true,
        onClick: opts?.onClose ?? closeDefault,
      });
    }
    return items;
  };

  const handleSubmit = (values: Record<string, string>) => {
    if (!dialog) return;
    if (dialog.type === "editSession") {
      void updateSession(dialog.id, {
        name: values.name.trim(),
        shell: values.shell.trim() || null,
        cwd: values.cwd.trim() || null,
        initCmd: values.initCmd.trim() || null,
        // agentArgs appears only for agent sessions; undefined non-agent values become null.
        agentArgs: values.agentArgs?.trim() || null,
        envJson: values.envJson?.trim() || null,
        // permissionMode appears only for supported agents; hidden maps to null. A session that was following
        // the agent default keeps following it unless the user picked something else.
        permissionMode:
          !sessions.find((x) => x.id === dialog.id)?.permissionMode &&
          values.permissionMode === dialog.initial.permissionMode
            ? null
            : values.permissionMode || null,
      });
    }
    setDialog(null);
  };

  const killCount = killRequest?.targets.length ?? 0;
  const killActionLabel =
    killCount <= 1 ? t("tree.killProcess") : t("tree.killProcessSelected", killCount);

  const dialogs = (
    <>
      {killRequest !== null && (
        <Backdrop onClose={cancelKill}>
          <div className="quit-card" role="alertdialog" aria-modal="true" aria-busy={killBusy}
            aria-labelledby={`${killDialogId}-title`} aria-describedby={`${killDialogId}-body`}
            onKeyDown={event => {
              if (event.key === "Escape") { event.stopPropagation(); cancelKill(); }
            }}>
            <div className="quit-head">
              <div className="quit-title" id={`${killDialogId}-title`}>{killActionLabel}</div>
              <div className="quit-body" id={`${killDialogId}-body`} style={{ overflowWrap: "anywhere" }}>
                {killCount === 1
                  ? t("tree.killProcessConfirm", killRequest.targets[0].name)
                  : t("tree.killProcessConfirmMany", killCount)}
              </div>
              {killError !== null && <p role="alert" style={{ marginTop: 12, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{killError}</p>}
            </div>
            <div className="quit-foot">
              <button className="quit-btn ghost" disabled={killBusy} autoFocus onClick={cancelKill}>{t("common.cancel")}</button>
              <button className="quit-btn primary" disabled={killBusy} onClick={() => void confirmKill()}>{killActionLabel}</button>
            </div>
          </div>
        </Backdrop>
      )}
      <Suspense fallback={null}>
      {newGroup && (
        <NewGroup
          key={`${newGroup.projectId}:${newGroup.parentGroupId}`}
          projectId={newGroup.projectId}
          parentGroupId={newGroup.parentGroupId}
          urlBacked={!!groupRoute}
          onCancel={closeNewGroup}
          onConfirm={async ({ name, worktree }) => {
            // Group worktree modes create normally, create an isolated worktree first, or bind an existing one.
            // Dialog remains open to show errors and closes only on success.
            if (worktree.mode === "new") {
              const st = useTermStore.getState();
              const project = st.projects.find((p) => p.id === newGroup.projectId);
              // Use the worktree or project bound above the new group as repository root when nested, otherwise
              // the project root.
              const repoRoot =
                worktreeGroup(st.groups, newGroup.parentGroupId)?.worktreePath ||
                groupBoundRoot(st.groups, st.projects, newGroup.parentGroupId) ||
                resolveProjectPath(st.projects, project);
              if (!repoRoot) throw new Error(t("worktree.noRepoRoot"));
              const wt = await createWorktree(repoRoot, worktree.name);
              await addGroup(newGroup.projectId, newGroup.parentGroupId, name, {
                worktreePath: wt.path,
                worktreeBaseRef: wt.baseRef || null,
              });
            } else if (worktree.mode === "existing") {
              await addGroup(newGroup.projectId, newGroup.parentGroupId, name, {
                worktreePath: worktree.path,
                worktreeBaseRef: null,
              });
            } else {
              await addGroup(newGroup.projectId, newGroup.parentGroupId, name);
            }
            closeNewGroup();
          }}
        />
      )}
      {dialog?.type === "moveGroupWorktree" && (
        <MoveGroupToWorktree
          groupId={dialog.groupId}
          onCancel={() => setDialog(null)}
          onConfirm={async (worktree) => {
            const st = useTermStore.getState();
            const group = st.groups.find((g) => g.id === dialog.groupId);
            let path: string;
            let baseRef: string | null = null;
            if (worktree.mode === "new") {
              // Resolve the repository against the ancestor groups' worktree, not this group's own one, then the
              // project the group is bound to, then the project it sits in.
              const project = st.projects.find((p) => p.id === group?.projectId);
              const repoRoot =
                worktreeGroup(st.groups, group?.parentGroupId)?.worktreePath ||
                groupBoundRoot(st.groups, st.projects, dialog.groupId) ||
                resolveProjectPath(st.projects, project);
              if (!repoRoot) throw new Error(t("worktree.noRepoRoot"));
              const wt = await createWorktree(repoRoot, worktree.name);
              path = wt.path;
              baseRef = wt.baseRef || null;
            } else if (worktree.mode === "existing") {
              path = worktree.path;
            } else {
              return;
            }
            await setGroupWorktree(dialog.groupId, path, baseRef);
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === "resumeSession" && (
        <ResumeSession
          onCancel={() => setDialog(null)}
          onConfirm={({ kind, sessionId, name, agentArgs, permissionMode }) => {
            void handleResumeSession(
              dialog.projectId,
              dialog.groupId,
              dialog.parentSessionId,
              kind,
              sessionId,
              name,
              { agentArgs, permissionMode, worktreePath: dialog.worktreePath },
            );
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === "editSession" && (
        <FormModal
          title={t("tree.editSession")}
          fields={(() => {
            const k = sessions.find((s) => s.id === dialog.id)?.kind ?? "terminal";
            // WSL crossing is supported only for plain terminals; hide WSL from agent forms because hooks/executable
            // paths are incompatible across the boundary.
            const editableShells =
              k === "terminal" ? shells : shells.filter((shell) => !shell.id.startsWith("wsl:"));
            return sessionFields(
              editableShells,
              supportsAgentArgs(k),
              supportsPermissionToggle(k),
              k,
            );
          })()}
          initial={dialog.initial}
          submitLabel={t("common.save")}
          onSubmit={handleSubmit}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.type === "newAgentSession" && (
        <NewAgentSession
          projectId={dialog.projectId}
          groupId={dialog.groupId}
          parentSessionId={dialog.parentSessionId}
          initialWtMode={dialog.initialWtMode}
          initialWtPath={dialog.initialWtPath}
          onCancel={() => setDialog(null)}
          onConfirm={async ({
            kind,
            name,
            agentArgs,
            permissionMode,
            engine,
            worktree,
            cwd,
            execPath,
            envJson,
            agentPresetId,
            savePreset,
          }) => {
            // Saving happens first so the new session can carry the preset's ID. A failure here stops the
            // creation, because the user asked for both and a silent half is worse than an error.
            let presetId = agentPresetId;
            if (savePreset) {
              const created = await createAgentPreset(kind, {
                name: savePreset.name,
                execPath,
                agentArgs,
                permissionMode,
                icon: savePreset.icon,
              });
              presetId = created.id;
              await useTermStore.getState().loadAgentPresets();
            }
            // Session worktree modes create normally, create an isolated worktree first, or bind an existing one.
            // Keep the dialog open on errors and close only on success.
            if (worktree.mode === "new") {
              await handleNewWorktreeSession(
                dialog.projectId,
                dialog.groupId,
                dialog.parentSessionId,
                {
                  kind,
                  name,
                  worktreeName: worktree.name,
                  agentArgs,
                  permissionMode,
                  agentPresetId: presetId,
                  agentPath: execPath,
                  envJson,
                  engine,
                },
              );
            } else if (worktree.mode === "existing") {
              await handleNewSessionInWorktree(
                dialog.projectId,
                dialog.groupId,
                dialog.parentSessionId,
                {
                  kind,
                  name,
                  worktreePath: worktree.path,
                  agentArgs,
                  permissionMode,
                  agentPresetId: presetId,
                  agentPath: execPath,
                  envJson,
                  engine,
                },
              );
            } else {
              await handleNewSession(
                dialog.projectId,
                dialog.groupId,
                kind,
                dialog.parentSessionId,
                null,
                {
                  name,
                  agentArgs,
                  permissionMode,
                  cwd,
                  agentPresetId: presetId,
                  agentPath: execPath,
                  envJson,
                  engine,
                },
              );
            }
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === "sessionInfo" && (
        <SessionInfo id={dialog.id} advanced={dialog.advanced} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "groupInfo" && (
        <GroupInfo id={dialog.id} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "projectInfo" && (
        <ProjectInfo id={dialog.id} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "confirmDelete" && (() => {
        const state = useTermStore.getState();
        const nativeAgents = nativeDeleteKindsForNodes([dialog.node], state.sessions, state.groups);
        return (
          <ConfirmDelete
            name={dialog.node.name}
            kind={dialog.node.kind}
            collection={isVirtualProject(
              state.projects.find((p) => p.id === dialog.node.id),
            )}
            nativeAgents={nativeAgents}
            defaultDeleteNative={state.deleteNativeAgentSession}
            onCancel={() => setDialog(null)}
            onConfirm={async ({ deleteNative }) => {
              const { kind, id } = dialog.node;
              if (deleteNative) {
                await deleteNode(kind, id, { deleteNative: true });
              } else {
                await deleteNode(kind, id);
              }
              setDialog(null);
            }}
          />
        );
      })()}
      {dialog?.type === "confirmDeleteMany" && (() => {
        const state = useTermStore.getState();
        const nativeAgents = nativeDeleteKindsForNodes(dialog.nodes, state.sessions, state.groups);
        return (
          <ConfirmDelete
            name=""
            kind="session"
            batchCount={dialog.nodes.length}
            nativeAgents={nativeAgents}
            defaultDeleteNative={state.deleteNativeAgentSession}
            onCancel={() => setDialog(null)}
            onConfirm={async ({ deleteNative }) => {
              if (deleteNative) {
                await deleteMany(dialog.nodes, { deleteNative: true });
              } else {
                await deleteMany(dialog.nodes);
              }
              setDialog(null);
            }}
          />
        );
      })()}
      {dialog?.type === "deleteWorktree" && (
        <DeleteWorktree
          repoRoot={dialog.repoRoot}
          defaultPath={dialog.defaultPath}
          onCancel={() => setDialog(null)}
          onConfirm={async ({ path, force }) => {
            // Delete only the worktree directory, not session/group bindings; conversion is a separate operation.
            // Keep the dialog open on errors and close on success.
            await removeWorktree(path, force);
            // Invalidate and immediately re-probe branch cache so the next context menu sees the missing directory and
            // exposes Convert to Normal without requiring two openings.
            invalidateGitBranch(path);
            prefetchGitBranchInfo(path);
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === "switchBranch" && (
        <SwitchBranchDialog
          repoDir={dialog.repoDir}
          displayName={dialog.displayName}
          onCancel={() => setDialog(null)}
          onSwitched={() => {
            refreshGitBranch(dialog.repoDir);
            setDialog(null);
          }}
        />
      )}
      {gitSyncState && (
        <GitSyncNotice
          state={gitSyncState}
          onDismiss={() => {
            if (gitSyncTimerRef.current) {
              clearTimeout(gitSyncTimerRef.current);
              gitSyncTimerRef.current = null;
            }
            setGitSyncState(null);
          }}
        />
      )}
      </Suspense>
    </>
  );

  return {
    newSessionItems,
    buildWorktreeAddItems,
    buildWorktreeItems,
    buildSessionItems,
    buildScratchItems,
    shellSwitchItems,
    buildMoveToMany,
    buildKillProcessMany,
    buildGitItems,
    buildMarkItem,
    openDialog: next => {
      if (opts?.groupNavigation && next.type === "newGroup") {
        setDialog(null);
        navigateNewGroup(next.projectId, next.parentGroupId);
      } else setDialog(next);
    },
    dialogs,
  };
}

// Show custom launch arguments and supported permission controls for agents.
// Nonempty shells render a selector plus custom input;
// otherwise use a plain text field.
const sessionFields = (
  shells: ShellOption[],
  isAgent: boolean,
  canPermission: boolean,
  kind: SessionKind,
): FieldDef[] => {
  const defaultShell = shells.find((s) => s.isDefault);
  return [
  { key: "name", label: t("tree.sessionName"), required: true, autoFocus: true },
  {
    key: "shell",
    label: t("tree.shellLabel"),
    placeholder: "/bin/zsh",
    // Detected shells render a dropdown plus custom entry; no detection retains the legacy plain text input.
    select: shells.length
      ? [
          {
            value: "",
            label: defaultShell
              ? t("tree.shellSystemDefaultWithName", defaultShell.label)
              : t("tree.shellSystemDefault"),
          },
          ...shells.map((s) => ({ value: s.path, label: s.label })),
        ]
      : undefined,
    allowCustom: shells.length ? true : undefined,
  },
  { key: "cwd", label: t("tree.cwdLabel"), placeholder: "/path/to/dir" },
  { key: "initCmd", label: t("tree.initCmdLabel"), placeholder: "pnpm dev" },
  ...(isAgent
    ? [
        {
          key: "agentArgs",
          label: t("tree.agentArgsLabel"),
          placeholder: "--model opus",
          normalizeDashes: true,
        },
      ]
    : []),
  ...(canPermission
    ? [
        {
          key: "permissionMode",
          ...(["claude", "codex", "opencode", "antigravity"].includes(kind) ? {
            label: t("info.permission"),
            render: (value: string, onChange: (value: string) => void) =>
              <AgentPermissionSelect kind={kind} value={value} onChange={onChange} />,
          } : {
            label: t("tree.permissionSkipLabel"),
            type: "checkbox" as const,
            checkedValue: "skip",
            // Unchecking is an explicit choice to ask, so it must not fall back to a skipping default.
            uncheckedValue: "default",
            hint: t("tree.permissionSkipHint"),
          }),
        },
      ]
    : []),
  {
    key: "envJson",
    label: t("envVars.label"),
    renderContainer: "group",
    render: (value: string, onChange: (value: string) => void) => (
      <EnvVarsEditor
        value={parseEnvJsonString(value)}
        onChange={(next) => onChange(serializeEnvMapToJson(next))}
      />
    ),
  },
  ];
};
