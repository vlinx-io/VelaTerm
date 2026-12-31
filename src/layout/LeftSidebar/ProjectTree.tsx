//! Vlinx-style sidebar tree for projects, nested groups, sessions, and child sessions. Supports search filtering,
//! drag-and-drop, additive/range selection, context menus, inline rename, and hover-to-create controls.

import { useShallow } from "zustand/react/shallow";
import { useVirtualizer } from "@tanstack/react-virtual";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icons, { lookupIcon } from "../../components/Icons";
import { SessionActions } from "./SessionActions";
import { StatusIndicator } from "../../components/StatusIndicator";
import { useT } from "../../i18n";
import { isShareSurface } from "../../ipc/shareBase";
import { navigateSharedSession, sharedSessionUrl } from "../../sharing/sessionNavigation";
import {
  isVisibleSession,
  type SelNode,
  type SidebarTreeView,
  useTermStore,
} from "../../store/termStore";
import {
  collectionsFirst,
  effectiveStatus,
  matchesAgentState,
  isVirtualProject,
  projectRoot,
  resolveCollectionPath,
  type Group,
  type NodeKind,
  type Project,
  type Session,
} from "../../types";
import { isProjectsSidebarMode, usePlugins } from "../../plugins/host";
import { clearPluginSearchParams, pluginNavigate, pluginUrl, readPluginRoute, usePluginLocation } from "../../plugins/navigation";
import { listDir, type DirEntry } from "../../ipc/info";
import { fileIcon } from "../RightPanel/fileIcons";
import { MARK_LABEL_KEYS, type NodeMark, normalizeMark } from "../../marks";
import { SessionKindIcon } from "../sessionViewers/sessionMeta";
import { SESSION_DRAG_MIME, SESSION_MULTI_DRAG_MIME } from "../CenterPane/paneDrop";
import { DEFAULT_BINDINGS, formatCombo } from "../../hooks/shortcutRegistry";
import { treeKeyAction, type KeyNavRow } from "./treeKeyNav";
import { focusTerminal } from "../../terminal/registry";
import { focusComposer } from "../CenterPane/session/composerFocus";
import { useGitBranch, useLinkedWorktrees } from "../../hooks/useGitBranch";
import { isImeComposing, stripControlChars, useCtrlCharGuard } from "../../hooks/textInputGuards";
import { setProjectCollection } from "../../store/projectCollections";
import { arrangeProjectsInCollections, sectionEntries, sectionNodes } from "./projectCollectionLayout";
import { compareByActivity, isDropZoneAllowed, orderTreeByActivity } from "./activityOrder";
import {
  allowsDirectSessions,
  LIVE_AGENTS,
  LIVE_TERMINALS,
  liveAgentIds,
  liveTerminalIds,
  type LiveSection,
  pluginIdFromSection,
  supportsTimeline,
  projectDisplayName,
  sectionCollection,
  sectionStartsExpanded,
  type RailSection,
  SYSTEM_CHAT,
  SYSTEM_PROJECTS,
  SYSTEM_TASKS,
  SystemCollectionIcon,
  systemHint,
  systemSection,
} from "./systemCollections";
import { collectionDialogUrl } from "./collectionNavigation";
import { newGroupDialogUrl } from "./groupNavigation";
import { hasProjectDrag, PROJECT_DRAG_MIME, resolveProjectDrop } from "./projectCollectionDrop";
import { hiddenSearchMatches } from "./hiddenSearchMatches";
import {
  gatherByWorktree,
  normalizeWorktreePath,
  reorderSiblingListForWorktree,
  sessionGroupWorktrees,
  useWorktreeCollapse,
  worktreeNodeId,
} from "./worktreeNodes";

/** Reference to a node targeted by a context menu or operation. */
export interface TreeNodeRef {
  kind: NodeKind;
  id: string;
  name: string;
  projectId: string;
  groupId: string | null;
}

/** Reference to a display-only worktree row targeted by its hover-add button or context menu. */
export interface WorktreeNodeRef {
  kind: "worktree";
  id: string;
  path: string;
  name: string;
  projectId: string;
  groupId: string | null;
  parentSessionId: string | null;
}

interface DragPayload {
  kind: "group" | "session" | "project" | "worktree";
  id: string;
  projectId: string;
  /** For multi-session dragging, carries all selected IDs in the same project when at least two are selected.
   *  Drop uses the same moveMany logic as Move Selected To. */
  ids?: string[];
  /** For worktree-node dragging (#190): container identity and normalized worktree path. */
  groupId?: string | null;
  parentSessionId?: string | null;
  worktreePath?: string;
}

/** What expanding a folder-backed project reveals: session groups/sessions, directory files, or nothing. */
export type ProjectChildMode = "sessions" | "files" | "none";
/** How clicking a file row opens it in `childMode === "files"`. */
export type ProjectFileOpenMode = "single-click" | "double-click";

/** Tree interaction callbacks supplied by LeftSidebar for menus, inline rename, and hover creation. */
export interface TreeHandlers {
  /** Isolated search/filter projection rendered by this tree instance. */
  view: SidebarTreeView;
  /** Only the primary projection consumes global reveal requests. */
  isPrimary: boolean;
  /** Active pane of the shown section; it takes explicit session reveal requests. Absent means the primary one. */
  active?: boolean;
  /** Section of the pane group this tree belongs to; absent means Projects. */
  section?: RailSection;
  /** Controls whether expanding a project shows sessions (Projects view), files (Rebased/Explorer/Audit), or stays leaf. */
  childMode?: ProjectChildMode;
  /** Controls whether file entries open on single-click (default) or double-click. */
  fileOpenMode?: ProjectFileOpenMode;
  /** Whether hidden files and directories (dotfiles / OS-hidden entries) are shown in `childMode === "files"`. Defaults to the store setting. */
  showHiddenFiles?: boolean;
  onContext: (node: TreeNodeRef, x: number, y: number) => void;
  /** Context menu on a display-only worktree row. */
  onWorktreeContext?: (node: WorktreeNodeRef, x: number, y: number) => void;
  /** Current context-menu target, highlighted temporarily without changing persistent selection. */
  contextId: string | null;
  renamingId: string | null;
  renameVal: string;
  /** Why the current rename value cannot be saved, shown on the input; null when it is valid. */
  renameError: string | null;
  setRenameVal: (v: string) => void;
  /** `fromBlur` discards an invalid value instead of keeping the input open. */
  commitRename: (fromBlur?: boolean) => void;
  cancelRename: () => void;
  onAddSession: (node: TreeNodeRef, x: number, y: number) => void;
  /** Hover-add menu on a display-only worktree row. */
  onAddInWorktree?: (node: WorktreeNodeRef, x: number, y: number) => void;
  onAddGroup: (node: TreeNodeRef) => void;
  /** Opens the new-collection dialog; offered by the empty state next to the project entry points. */
  onNewCollection: () => void;
}

const SESSION_PAGE_SIZE = 5;

/** One-dimensional virtualized row model flattening the project/group/session recursion. useVirtualizer renders only
 *  visible rows and reuses nodes while scrolling. This is separate from `flat`, which contains only persistent nodes
 *  for Shift-range selection. */
type TreeRow =
  | { kind: "showMore"; id: string; containerId: string; depth: number; visibleCount: number }
  | { kind: "section"; id: string }
  | { kind: "project"; id: string; project: Project; expanded: boolean; indent: number }
  | { kind: "group"; id: string; group: Group; depth: number; expanded: boolean }
  | {
      kind: "session";
      id: string;
      session: Session;
      depth: number;
      hasKids: boolean;
      expanded: boolean;
    }
  | {
      /** Runtime list (Terminals or Agents) in the Terminals section. It has no database row and cannot be renamed or moved. */
      kind: "live";
      id: string;
      section: LiveSection;
      count: number;
      expanded: boolean;
    }
  | {
      /** A running terminal shown in a runtime list; the same session also keeps its row in its project. */
      kind: "liveSession";
      id: string;
      session: Session;
      section: LiveSection;
    }
  | {
      /** Display-only worktree level gathering sibling groups and sessions that share a worktree; see worktreeNodes.ts. */
      kind: "worktree";
      id: string;
      path: string;
      name: string;
      projectId: string;
      groupId: string | null;
      parentSessionId: string | null;
      depth: number;
      expanded: boolean;
    }
  | {
      /** Lazily loaded directory or file inside a project when `childMode === "files"`. */
      kind: "fileEntry";
      id: string;
      projectId: string;
      projectRoot: string;
      path: string;
      relPath: string;
      name: string;
      isDir: boolean;
      isHidden: boolean;
      dimmed: boolean;
      gitBadge: string | null;
      depth: number;
      expanded: boolean;
    }
  | {
      /** Inline loading or retryable error placeholder under an expanding folder in `childMode === "files"`. */
      kind: "fileStatus";
      id: string;
      dirPath: string;
      depth: number;
      error?: string;
    };

const DIMMED_FILE_DIRS = new Set([
  "node_modules",
  "dist",
  "dist-electron",
  "dist-server",
  "target",
  "build",
  "out",
  ".next",
  ".nuxt",
  "vendor",
  ".venv",
  "venv",
  "__pycache__",
  ".gradle",
  ".cache",
  "coverage",
]);

function normalizeFilePath(p?: string | null): string {
  if (!p) return "";
  return p.replace(/[\\/]+$/, "");
}

function joinChildPath(parent: string, name: string): string {
  const clean = normalizeFilePath(parent);
  const sep = clean.includes("\\") && !clean.includes("/") ? "\\" : "/";
  return `${clean}${sep}${name}`;
}

function relativeFilePath(root: string, absPath: string): string {
  const normRoot = normalizeFilePath(root);
  if (absPath.startsWith(normRoot + "/") || absPath.startsWith(normRoot + "\\")) {
    return absPath.slice(normRoot.length + 1).replace(/\\/g, "/");
  }
  return absPath;
}

/** A group or session at one sibling level, before worktree gathering. */
type TreeItem = { kind: "group"; group: Group } | { kind: "session"; session: Session };
const groupItem = (group: Group): TreeItem => ({ kind: "group", group });
const sessionItem = (session: Session): TreeItem => ({ kind: "session", session });

function Chevron({ open }: { open: boolean }) {
  return open ? <Icons.chevD size={14} /> : <Icons.chevR size={14} />;
}

/** Hand the keyboard to a session's own input: its composer for a chat-engine session, which has no
 *  xterm, and its terminal otherwise. Waits a frame so a session that was just opened is displayed, and its
 *  chat pane mounted, before focusing; an element under display:none cannot take focus. */
function focusSessionInput(id: string) {
  requestAnimationFrame(() => {
    const { sessions, ephemeralSessions } = useTermStore.getState();
    const session = ephemeralSessions[id] ?? sessions.find((s) => s.id === id);
    if (session?.engine === "chat") focusComposer(id);
    else focusTerminal(id);
  });
}

/** Emoji marker rendered between the node icon and its name. Unmarked nodes render nothing and consume no width.
 *  Markers outside the known palette still display, using the raw value as the tooltip. */
function NodeMarkBadge({ mark }: { mark?: string | null }) {
  const t = useT();
  const value = normalizeMark(mark);
  if (!value) return null;
  const labelKey = MARK_LABEL_KEYS[value as NodeMark];
  return (
    <span className="node-mark" title={labelKey ? t(labelKey) : value}>
      {value}
    </span>
  );
}

/** Worktree row tooltip with the live branch and full path; a component for the same reason as the badge below. */
function WorktreeRowLabel({ path, name }: { path: string; name: string }) {
  const t = useT();
  const branch = useGitBranch(path, false);
  return (
    <span className="nm" title={`${t("spawn.worktreeLabel")}: ${branch || name}\n${path}`}>
      {name}
    </span>
  );
}

/** Worktree badge on group folder icons. The small .wt-badge overlays the lower-right corner without consuming row
 *  width; its tooltip contains the live Git branch and path, falling back to the directory basename. This is a
 *  component because useGitBranch cannot be called inside renderRow's switch. SessionKindIcon handles session badges. */
function GroupWorktreeBadge({ path }: { path: string }) {
  const t = useT();
  const branch = useGitBranch(path, false);
  const leaf = path.split("/").filter(Boolean).pop() || path;
  const text = branch || leaf;
  return (
    <span className="wt-badge" title={`${t("spawn.worktreeLabel")}: ${text}\n${path}`}>
      <Icons.branch size={9} sw={2} />
    </span>
  );
}

/** Project badge on the folder icon of a group bound to a project, in the slot the worktree badge uses. Its tooltip
 *  names the project whose folder new sessions in the group start in. */
function GroupProjectBadge({ project }: { project: Project }) {
  const t = useT();
  return (
    <span className="wt-badge" title={`${t("group.project")}: ${project.name}\n${project.rootPath}`}>
      <Icons.project size={8} sw={2} />
    </span>
  );
}

interface SessionRowProps {
  projectLabel?: string;
  session: Session;
  /** Owning project root, used to detect worktrees when a session has no cwd. */
  rootPath?: string | null;
  depth: number;
  hasKids: boolean;
  expanded: boolean;
  context: boolean;
  renaming: boolean;
  renameVal?: string;
  draggable: boolean;
  dragHighlight?: React.CSSProperties;
  onRowClick: (node: SelNode, e: React.MouseEvent, isSession: boolean) => void;
  onRowContext: (ref: TreeNodeRef, e: React.MouseEvent) => void;
  onToggle: (id: string) => void;
  onDragStartRow: (payload: DragPayload, e: React.DragEvent) => void;
  onDragOverRow: (id: string, e: React.DragEvent) => void;
  onDragLeaveRow: (id: string) => void;
  onDropRow: (target: Session, e: React.DragEvent) => void;
  onMouseDownRow: (e: React.MouseEvent) => void;
  onAddSession: (ref: TreeNodeRef, e: React.MouseEvent) => void;
  setRenameVal: (v: string) => void;
  commitRename: () => void;
  cancelRename: () => void;
  /** Rows in the runtime lists create nothing, so they have no hover add button. */
  hideAdd?: boolean;
}

/** Session-row states remain independent. `active` means opened in the center pane, while `selected` means membership
 *  in tree selection. An active session excluded from a multi-selection must not appear selected. `inView` marks the
 *  other panes of the active tab, drawn as a quieter version of the active row. Exported only for state-combination
 *  regression tests. */
export function sessionRowClassName(
  selected: boolean,
  active: boolean,
  context: boolean,
  unread: boolean,
  inView = false,
) {
  return (
    "row session" +
    (selected ? " sel" : "") +
    (active ? " active" : "") +
    (inView && !active ? " in-view" : "") +
    (context ? " context" : "") +
    (unread ? " unread" : "")
  );
}

/** Memoized session row. Hundreds may exist, so each subscribes only to its own high-frequency status, active,
 *  unread, and selection values. ProjectTree/LeftSidebar avoid whole runtime collections, letting only the row with
 *  a real boolean-selector change rerender during frequent agent updates. */
const SessionRow = memo(function SessionRow(p: SessionRowProps) {
  const t = useT();
  const ctrlCharGuard = useCtrlCharGuard();
  const s = p.session;
  // Subscribe to the derived status string so Object.is suppresses rerenders when runtime identity alone changes.
  const status = useTermStore((st) => effectiveStatus(st.runtimes[s.id]));
  const active = useTermStore((st) => st.activeSessionId === s.id);
  // Shown in another pane of the active tab. A single-pane tab only holds the active session, so it marks nothing.
  const inView = useTermStore((st) => st.activeSessionId !== s.id && isVisibleSession(st, s.id));
  const unread = useTermStore((st) => s.id in st.notifications);
  const muted = useTermStore((st) => Boolean(s.muted || st.runtimes[s.id]?.muted));
  const selected = useTermStore((st) => st.selection.some((x) => x.id === s.id));
  const isBrowser = s.kind === "browser";
  const isAgent = s.kind !== "terminal" && !isBrowser;
  const ref: TreeNodeRef = {
    kind: "session",
    id: s.id,
    name: s.name,
    projectId: s.projectId,
    groupId: s.groupId ?? null,
  };
  const dndProps = {
    draggable: !isShareSurface && p.draggable,
    onDragStart: (e: React.DragEvent) =>
      p.onDragStartRow({ kind: "session", id: s.id, projectId: s.projectId }, e),
    onDragOver: (e: React.DragEvent) => p.onDragOverRow(s.id, e),
    onDragLeave: () => p.onDragLeaveRow(s.id),
    onDrop: (e: React.DragEvent) => p.onDropRow(s, e),
  };
  return (
    <div
      className={sessionRowClassName(selected, active, p.context, unread, inView)}
      style={{ paddingLeft: 6 + p.depth * 13, ...p.dragHighlight }}
      {...(p.projectLabel === undefined ? dndProps : {})}
      onMouseDown={p.onMouseDownRow}
      onClick={(e) => p.onRowClick({ id: s.id, kind: "session" }, e, true)}
      onContextMenu={(e) => {if(!isShareSurface)p.onRowContext(ref, e)}}
    >
      {p.projectLabel !== undefined ? null : p.hasKids ? (
        <span
          className="tw"
          onClick={(e) => {
            e.stopPropagation();
            p.onToggle(s.id);
          }}
        >
          <Chevron open={p.expanded} />
        </span>
      ) : (
        <span className="tw leaf" />
      )}
      <span
        className="ic"
        style={{ color: isAgent ? "var(--text-secondary)" : "var(--text-dim)" }}
        title={s.kind}
      >
        {/* The worktree badge comes with SessionKindIcon: it sits at the bottom right of the session
            kind icon and follows the light/dark theme (see .wt-badge). It takes no inline width and
            does not cover the session name. */}
        <SessionKindIcon session={s} size={isAgent ? 17 : 16} rootPath={p.rootPath} />
      </span>
      {p.renaming ? (
        <input
          ref={ctrlCharGuard}
          className="rename-input"
          autoFocus
          value={p.renameVal ?? ""}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => p.setRenameVal(stripControlChars(e.target.value))}
          onKeyDown={(e) => {
            if (isImeComposing(e)) return;
            if (e.key === "Enter") p.commitRename();
            if (e.key === "Escape") p.cancelRename();
          }}
          onBlur={p.commitRename}
        />
      ) : (
        <>
          <NodeMarkBadge mark={s.mark} />
          {isShareSurface ? <a className="nm" href={sharedSessionUrl(s.id)} style={{color:"inherit",textDecoration:"none"}} onClick={e=>{
            e.stopPropagation();if(e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return;
            e.preventDefault();navigateSharedSession(s.id);
          }}>{s.name}</a> : p.projectLabel !== undefined ? (
            <span className="session-caption" title={p.projectLabel ? p.projectLabel + " · " + s.name : s.name}>
              <span className="nm">{s.name}</span>
              {p.projectLabel && <small>{p.projectLabel}</small>}
            </span>
          ) : <span className="nm">{s.name}</span>}
        </>
      )}
      {p.projectLabel !== undefined && !p.renaming && !isShareSurface && <SessionActions id={s.id} />}
      {!isShareSurface && !p.hideAdd && <span className="meta">
        <span
          className="add"
          title={t("tree.newChildSession")}
          onClick={(e) => {
            e.stopPropagation();
            p.onAddSession(ref, e);
          }}
        >
          <Icons.plus size={14} />
        </span>
      </span>}
      {/* Browser page nodes have no PTY or agent, so a status dot would be meaningless and is omitted. */}
      {!isBrowser && muted && (
        <span className="session-muted-ic" title={t("tree.mutedHint")} aria-label={t("tree.mutedHint")}>
          <Icons.bellOff size={12} />
        </span>
      )}
      {!isBrowser && <StatusIndicator status={status} unread={unread} />}
    </div>
  );
});

export function ProjectTree(h: TreeHandlers) {
  const t = useT();
  const ctrlCharGuard = useCtrlCharGuard();
  const {
    onContext,
    contextId,
    renamingId,
    renameVal,
    renameError,
    setRenameVal,
    commitRename,
    cancelRename,
    onAddSession,
    onAddGroup,
    onNewCollection,
    view,
    isPrimary,
    active = isPrimary,
    section = "projects",
  } = h;

  const chronological = !!view.chronological && supportsTimeline(section, isShareSurface, h.childMode);
  const rawProjects = useTermStore((s) => s.projects);
  const rawGroups = useTermStore((s) => s.groups);
  const rawSessions = useTermStore((s) => s.sessions);
  const sortByActivity = useTermStore((s) => !chronological && s.sortByActivity);
  const newSessionsAtTop = useTermStore((s) => s.newSessionsAtTop);
  const limitSidebarSessions = useTermStore((s) => s.limitSidebarSessions);
  const storeShowHiddenProjectFiles = useTermStore((s) => s.showHiddenProjectFiles ?? false);
  const showHiddenFiles = h.showHiddenFiles ?? storeShowHiddenProjectFiles;
  const showFromTop = sortByActivity || newSessionsAtTop;
  const [sessionLimits, setSessionLimits] = useState<Record<string, number>>({});
  // Subscribe to the live activity map only while the mode is on, so recording activity costs no rerender
  // in the manual order.
  const sessionActivity = useTermStore((s) => (chronological || s.sortByActivity ? s.sessionActivity : null));
  // With the mode off the store arrays keep their manual order exactly as delivered. In either order collections
  // stay above folder-backed projects, each kind keeping the order computed here.
  const { projects, groups, sessions } = useMemo(() => {
    const tree =
      sortByActivity && sessionActivity
        ? orderTreeByActivity(rawProjects, rawGroups, rawSessions, sessionActivity)
        : { projects: rawProjects, groups: rawGroups, sessions: rawSessions };
    return { ...tree, projects: collectionsFirst(tree.projects) };
  }, [sortByActivity, sessionActivity, rawProjects, rawGroups, rawSessions]);
  // Every pane lists its group's section, picked in the activity bar; the tree shows only the section's contents,
  // without the section's own row. A backend without the fixed collections keeps the old single tree.
  const fixedLayout = useMemo(() => projects.some((p) => p.id === SYSTEM_PROJECTS), [projects]);
  const pluginsList = usePlugins();
  const pluginId = pluginIdFromSection(section);
  const activePluginRail = fixedLayout && pluginId
    ? pluginsList.find((p) => p.id === pluginId && p.enabled)?.ui?.rail ?? null
    : null;
  const pluginSidebarMode = activePluginRail?.sidebarMode ?? null;
  const effectiveChildMode: ProjectChildMode =
    h.childMode ??
    (pluginSidebarMode === "project-files"
      ? "files"
      : pluginSidebarMode === "projects"
        ? "none"
        : "sessions");
  const effectiveFileOpenMode: ProjectFileOpenMode =
    h.fileOpenMode ??
    (activePluginRail?.fileOpenMode === "double-click" ? "double-click" : "single-click");
  const filesMode = effectiveChildMode === "files";
  const projectsOnly = fixedLayout && (Boolean(pluginId && isProjectsSidebarMode(pluginSidebarMode)) || effectiveChildMode !== "sessions");
  const pluginLocation = usePluginLocation();
  const openDocTab = useTermStore((s) => s.openDocTab);
  const activePluginGitCwd = useMemo(() => {
    if (!projectsOnly || !pluginId) return "";
    const activeRoute = readPluginRoute(pluginLocation);
    if (!activeRoute || activeRoute.pluginId !== pluginId) return "";
    const sp = new URLSearchParams(pluginLocation);
    return sp.get("git") || (pluginId === "explorer" ? sp.get("explorerPath") || "" : "");
  }, [projectsOnly, pluginId, pluginLocation]);
  const activePluginPathFilter = useMemo(() => {
    if (!filesMode || !pluginId) return "";
    const sp = new URLSearchParams(pluginLocation);
    if (pluginId === "rebased") return sp.get("gitHistoryPath") || "";
    if (pluginId === "vlx-audit") return sp.get("auditPath") || "";
    if (pluginId === "explorer") return sp.get("explorerPath") || "";
    return "";
  }, [filesMode, pluginId, pluginLocation]);
  const [fileExpanded, setFileExpanded] = useState<Record<string, boolean>>({});
  const [dirCache, setDirCache] = useState<Record<string, DirEntry[]>>({});
  const [dirLoading, setDirLoading] = useState<Record<string, boolean>>({});
  const [dirError, setDirError] = useState<Record<string, string>>({});
  const [selectedFilePath, setSelectedFilePath] = useState<string>("");

  const loadFileDir = useCallback(async (dirPath: string) => {
    const key = normalizeFilePath(dirPath);
    if (!key) return;
    setDirLoading((prev) => ({ ...prev, [key]: true }));
    setDirError((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    try {
      const entries = await listDir(key);
      const cleaned = entries.filter((e) => e.name !== ".git" && e.name !== ".DS_Store");
      setDirCache((prev) => ({ ...prev, [key]: cleaned }));
    } catch (err) {
      setDirError((prev) => ({
        ...prev,
        [key]: err instanceof Error ? err.message : String(err),
      }));
    } finally {
      setDirLoading((prev) => ({ ...prev, [key]: false }));
    }
  }, []);

  const toggleFileDir = useCallback(
    (dirPath: string) => {
      const key = normalizeFilePath(dirPath);
      if (!key) return;
      setFileExpanded((prev) => {
        const nextOpen = !prev[key];
        if (nextOpen && !dirCache[key] && !dirLoading[key]) {
          void loadFileDir(key);
        }
        return { ...prev, [key]: nextOpen };
      });
    },
    [dirCache, dirLoading, loadFileDir],
  );

  // In files mode, automatically expand the active project root once so its top-level files are visible right away.
  useEffect(() => {
    if (!filesMode || !activePluginGitCwd) return;
    const normActive = normalizeFilePath(activePluginGitCwd);
    const matchedProj = projects.find((p) => {
      if (isVirtualProject(p)) return false;
      const r = normalizeFilePath(projectRoot(p));
      return r && (normActive === r || normActive.startsWith(r + "/") || normActive.startsWith(r + "\\"));
    });
    const rootKey = matchedProj ? normalizeFilePath(projectRoot(matchedProj)) : "";
    if (!rootKey) return;
    setFileExpanded((prev) => (rootKey in prev ? prev : { ...prev, [rootKey]: true }));
    if (!dirCache[rootKey] && !dirLoading[rootKey] && !dirError[rootKey]) {
      void loadFileDir(rootKey);
    }
  }, [filesMode, activePluginGitCwd, projects, dirCache, dirLoading, dirError, loadFileDir]);
  const sectionRoot = !fixedLayout ? null : projectsOnly ? SYSTEM_PROJECTS : sectionCollection(section);
  const liveSection = fixedLayout && section === "terminals";
  const treeLoaded = useTermStore((s) => s.treeLoaded);
  // Delay the loading row so a fast load stays blank instead of flashing a spinner for one frame.
  const [showLoadingHint, setShowLoadingHint] = useState(false);
  useEffect(() => {
    if (treeLoaded) return;
    const timer = setTimeout(() => setShowLoadingHint(true), 200);
    return () => clearTimeout(timer);
  }, [treeLoaded]);
  const setCreateProjectModalOpen = useTermStore((s) => s.setCreateProjectModalOpen);
  const importProject = useTermStore((s) => s.importProject);
  const setCloneModalOpen = useTermStore((s) => s.setCloneModalOpen);
  // Format the user override or default Open Project shortcut for the empty-state hint.
  const openProjectCombo =
    useTermStore((s) => s.shortcutOverrides.openProject) || DEFAULT_BINDINGS.openProject;
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  // Runtime lists subscribe to a string of IDs, so agent state changes that keep the same members do not
  // rebuild the tree. Agents carry the detected kind, which their icon shows.
  const liveKey = useTermStore((s) => {
    const terminals = liveTerminalIds(s.sessions, s.ephemeralSessions, s.runtimes);
    const agents = liveAgentIds(terminals, s.runtimes).map((id) => `${id}=${s.runtimes[id]?.agent}`);
    return `${terminals.join(",")}|${agents.join(",")}`;
  });
  const toggleCollapsed = useTermStore((s) => s.toggleCollapsed);
  const newScratchTab = useTermStore((s) => s.newScratchTab);
  const openSession = useTermStore((s) => s.openSession);
  // activeSessionId changes only on user navigation, so subscribing here for reveal behavior does not compromise
  // per-row isolation of high-frequency runtime updates.
  const activeSessionId = useTermStore((s) => s.activeSessionId);
  const revealProjectId = useTermStore((s) => s.revealProjectId);
  const setRevealProject = useTermStore((s) => s.setRevealProject);
  // Subscribe to density, UI font size, and navigation layout so virtualization receives the exact row height after changes.
  const density = useTermStore((s) => s.density);
  const uiFontSize = useTermStore((s) => s.uiFontSize);
  const navLayout = useTermStore((s) => s.navLayout);
  const moveNode = useTermStore((s) => s.moveNode);
  const moveMany = useTermStore((s) => s.moveMany);
  const {
    treeFilter,
    statusFilter,
    statusFilterIds,
    markFilter,
  } = view;
  const selection = useTermStore((s) => s.selection);
  const selectionAnchor = useTermStore((s) => s.selectionAnchor);
  const selectSingle = useTermStore((s) => s.selectSingle);
  const toggleSelect = useTermStore((s) => s.toggleSelect);
  const setSelection = useTermStore((s) => s.setSelection);
  const setInspectTarget = useTermStore((s) => s.setInspectTarget);

  type DragZone = "top" | "center" | "bottom";
  interface DragTarget { id: string; zone: DragZone }
  const [dragOver, setDragOver] = useState<DragTarget | null>(null);

  // Virtualized scroll container. Store it in both a ref for useVirtualizer and state so drag autoscroll listeners
  // track mounting and unmounting correctly.
  const parentRef = useRef<HTMLDivElement | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const setParent = useCallback((el: HTMLDivElement | null) => {
    parentRef.current = el;
    setScrollEl(el);
  }, []);

  // The primary pane reads and writes the shared collapse state kept in the database. Every split-off pane keeps its
  // own map instead, so expanding a node here never moves the other panes. Nodes created after the split have no
  // entry yet and fall back to the shared value, except in sections that start expanded, where they are open.
  const setViewCollapsed = useTermStore((s) => s.setSidebarTreeViewCollapsed);
  const collapsedOverrides = useMemo(
    () => (isPrimary ? null : (view.collapsedOverrides ?? {})),
    [isPrimary, view.collapsedOverrides],
  );
  const startsExpanded = !isPrimary && fixedLayout && sectionStartsExpanded(section);
  const nodeCollapsed = (id: string, shared: boolean | undefined) =>
    collapsedOverrides && id in collapsedOverrides ? collapsedOverrides[id] : !startsExpanded && !!shared;
  const toggleNodeCollapsed = (kind: NodeKind, id: string, shared: boolean | undefined) => {
    const willCollapse = !nodeCollapsed(id, shared);
    if (willCollapse && kind !== "session" && sessionLimits[id] !== undefined) {
      setSessionLimits((limits) => {
        const next = { ...limits };
        delete next[id];
        return next;
      });
    }
    if (!collapsedOverrides) {
      void toggleCollapsed(kind, id);
      return;
    }
    setViewCollapsed(view.id, id, willCollapse);
  };
  // Worktree nodes have no database row: the primary pane keeps their state in localStorage, split-off panes in
  // their own override map like every other node.
  const [worktreeCollapsed, setWorktreeCollapsed] = useWorktreeCollapse();
  const wtNodeCollapsed = (id: string) => nodeCollapsed(id, worktreeCollapsed[id]);
  const setWtNodeCollapsed = (id: string, collapsed: boolean) => {
    if (collapsedOverrides) setViewCollapsed(view.id, id, collapsed);
    else setWorktreeCollapsed(id, collapsed);
  };

  const filter = treeFilter.trim().toLowerCase();
  const statusFiltering = !projectsOnly && statusFilter !== null;
  const markFiltering = markFilter !== null;
  const filtering = filter.length > 0 || statusFiltering || markFiltering;

  // Marker filtering compares live values rather than a snapshot: a marker changes only when the user picks one,
  // so no row can disappear while it is being clicked.
  const markMatch = (mark?: string | null) => normalizeMark(mark) === markFilter;
  // A marked group/project stands for everything inside it, so a marker hit propagates down its subtree exactly
  // like a name hit.
  const markHit = (mark?: string | null) => markFiltering && markMatch(mark);

  // Status filtering uses the snapshot captured when enabled. Subsequent status changes update dots but do not add
  // or remove rows until the filter changes, preventing an Awaiting item from disappearing as soon as it is opened.
  const statusMatch = (s: Session) => !!statusFilterIds && s.id in statusFilterIds;

  // Status and marker are alternatives, not an intersection: with both active a session qualifies on either one.
  const attributeMatch = (s: Session) =>
    (!statusFiltering && !markFiltering) ||
    (statusFiltering && statusMatch(s)) ||
    (markFiltering && markMatch(s.mark));

  // Search text hits accumulate for as long as the text stays the same, so a matching item renamed while filtering
  // stays in the results instead of vanishing under the user. Editing the search text starts a fresh set.
  const nameHitsRef = useRef<{ filter: string; ids: Set<string> }>({ filter: "", ids: new Set() });
  const nameHitIds = useMemo(() => {
    const prev = nameHitsRef.current;
    const ids = new Set(prev.filter === filter ? prev.ids : []);
    if (filter) {
      if (projectsOnly) {
        for (const p of projects) {
          if (
            p.name.toLowerCase().includes(filter) ||
            (p.rootPath && p.rootPath.toLowerCase().includes(filter)) ||
            (p.workingDir && p.workingDir.toLowerCase().includes(filter))
          ) {
            ids.add(p.id);
          }
        }
      } else {
        for (const n of [...projects, ...groups, ...sessions]) {
          if (n.name.toLowerCase().includes(filter)) ids.add(n.id);
        }
      }
    }
    nameHitsRef.current = { filter, ids };
    return ids;
  }, [filter, projectsOnly, projects, groups, sessions]);
  const nameMatch = (id: string) => filter.length > 0 && nameHitIds.has(id);

  // Collections, projects and groups that appear while the filter conditions stay the same were just created (or
  // restored) by the user, so they stay visible even though nothing inside them matches yet. Changing any condition
  // starts over and judges every node by the conditions alone. Nodes present when the tree loads are never fresh.
  const filterKey = filtering && treeLoaded ? JSON.stringify([filter, statusFilter, markFilter]) : "";
  const freshRef = useRef<{ key: string; known: Set<string>; fresh: Set<string> }>({
    key: "", known: new Set(), fresh: new Set(),
  });
  const freshIds = useMemo(() => {
    const ids = [...projects.map((p) => p.id), ...groups.map((g) => g.id)];
    const prev = freshRef.current;
    const fresh = new Set<string>();
    if (filterKey && prev.key === filterKey) {
      for (const id of prev.fresh) fresh.add(id);
      for (const id of ids) if (!prev.known.has(id)) fresh.add(id);
    }
    freshRef.current = { key: filterKey, known: new Set(ids), fresh };
    return fresh;
  }, [filterKey, projects, groups]);

  const groupsById = useMemo(
    () => new Map(groups.map((g) => [g.id, g])),
    [groups],
  );
  const sessionsById = useMemo(
    () => new Map(sessions.map((s) => [s.id, s])),
    [sessions],
  );
  const selectedIds = useMemo(
    () => new Set(selection.map((s) => s.id)),
    [selection],
  );

  // Worktree each sibling-level item belongs to: a group by its binding, a session by itself or, outside any
  // worktree, by its descendants all sharing one. Only the outermost belonging item is gathered under a worktree
  // row; everything inside it is shown without further worktree rows.
  // A session started directly in an existing worktree directory has no persisted worktreePath. Its cwd is probed
  // instead, the same probe that gives its icon the worktree badge, so the badge and the worktree row agree.
  const probedCwds = useMemo(
    () => [...new Set(sessions.flatMap((s) => (!s.worktreePath && s.cwd ? [s.cwd] : [])))].sort(),
    [sessions],
  );
  const cwdWorktrees = useLinkedWorktrees(probedCwds);
  const sessionGroupWt = useMemo(
    () => sessionGroupWorktrees(sessions, (s) => s.worktreePath || (s.cwd ? cwdWorktrees.get(s.cwd) : null)),
    [sessions, cwdWorktrees],
  );
  const itemWorktree = (item: TreeItem): string =>
    item.kind === "group"
      ? normalizeWorktreePath(item.group.worktreePath)
      : sessionGroupWt.get(item.session.id) ?? "";
  // A project opened at a worktree directory already stands for it, so its items are not wrapped again.
  const projectWorktree = (projectId: string): string =>
    normalizeWorktreePath(projects.find((p) => p.id === projectId)?.rootPath);
  // Worktree row wrapping a session or one of its ancestor groups and sessions, matching the walks below. Only the
  // outermost item belonging to a worktree can be wrapped, so there is at most one.
  const worktreeNodeAbove = (s: Session): string | null => {
    const chain: TreeItem[] = [];
    let top = s;
    for (let ps: Session | undefined = s; ps; ps = ps.parentSessionId ? sessionsById.get(ps.parentSessionId) : undefined) {
      chain.unshift({ kind: "session", session: ps });
      top = ps;
    }
    for (let g = top.groupId ? groupsById.get(top.groupId) : undefined; g; g = g.parentGroupId ? groupsById.get(g.parentGroupId) : undefined) {
      chain.unshift({ kind: "group", group: g });
    }
    const item = chain.find((i) => itemWorktree(i));
    if (!item) return null;
    const wt = itemWorktree(item);
    if (wt === projectWorktree(s.projectId)) return null;
    const containerId =
      item.kind === "group"
        ? item.group.parentGroupId || item.group.projectId
        : item.session.parentSessionId || item.session.groupId || item.session.projectId;
    return worktreeNodeId(containerId, wt);
  };

  // During filtering, keep matching sessions and their ancestor groups/projects. Under a status filter, ancestor
  // name matches alone do not expose empty groups; name and status filters may still combine.
  const { visGroups, visProjects } = useMemo(() => {
    if (!filtering) {
      return {
        visGroups: null as Set<string> | null,
        visProjects: null as Set<string> | null,
      };
    }
    if (projectsOnly) {
      const visP = new Set<string>();
      const selfMatch = (p: Project) => nameMatch(p.id) || markHit(p.mark);
      for (const p of projects) {
        if (selfMatch(p) || freshIds.has(p.id)) visP.add(p.id);
      }
      const revealChildren = (id: string, seen = new Set<string>()) => {
        if (seen.has(id)) return;
        seen.add(id);
        for (const child of projects.filter((p) => p.collectionId === id)) {
          visP.add(child.id);
          revealChildren(child.id, seen);
        }
      };
      for (const p of projects) if (isVirtualProject(p) && selfMatch(p)) revealChildren(p.id);
      for (const id of [...visP]) {
        let parent = projects.find((p) => p.id === id)?.collectionId;
        const seen = new Set<string>();
        while (parent && !seen.has(parent)) {
          seen.add(parent);
          visP.add(parent);
          parent = projects.find((p) => p.id === parent)?.collectionId;
        }
      }
      return { visGroups: new Set<string>(), visProjects: visP };
    }
    const sessionMatch = (s: Session) =>
      (!filter || nameMatch(s.id)) && attributeMatch(s);
    // A group/project qualifies on its own when its name matches the search text or it carries the filtered marker.
    const nodeSelfMatch = (id: string, mark?: string | null) =>
      (!statusFilter && nameMatch(id)) ||
      markHit(mark);
    const subMemo = new Map<string, boolean>();
    const subtreeVisible = (s: Session): boolean => {
      const c = subMemo.get(s.id);
      if (c !== undefined) return c;
      const vis =
        sessionMatch(s) ||
        sessions.some((k) => k.parentSessionId === s.id && subtreeVisible(k));
      subMemo.set(s.id, vis);
      return vis;
    };
    // A group created while a status filter is active joins the snapshot so it stays visible even though it is empty.
    const keptGroup = (g: Group) =>
      statusFiltering && !!statusFilterIds && g.id in statusFilterIds &&
      (!filter || nameMatch(g.id));
    const memo = new Map<string, boolean>();
    const groupVisible = (g: Group): boolean => {
      const cached = memo.get(g.id);
      if (cached !== undefined) return cached;
      const vis =
        nodeSelfMatch(g.id, g.mark) ||
        keptGroup(g) ||
        freshIds.has(g.id) ||
        sessions.some(
          (s) => !s.parentSessionId && s.groupId === g.id && subtreeVisible(s),
        ) ||
        groups.some((c) => c.parentGroupId === g.id && groupVisible(c));
      memo.set(g.id, vis);
      return vis;
    };
    const visG = new Set<string>();
    for (const g of groups) if (groupVisible(g)) visG.add(g.id);
    const visP = new Set<string>();
    for (const p of projects) {
      const vis =
        nodeSelfMatch(p.id, p.mark) ||
        freshIds.has(p.id) ||
        sessions.some(
          (s) =>
            !s.parentSessionId &&
            s.projectId === p.id &&
            !s.groupId &&
            subtreeVisible(s),
        ) ||
        groups.some((g) => g.projectId === p.id && visG.has(g.id));
      if (vis) visP.add(p.id);
    }
    // A collection match exposes member projects; a descendant match exposes its entire collection ancestry.
    const revealChildren = (id: string, seen = new Set<string>()) => {
      if (seen.has(id)) return;
      seen.add(id);
      for (const child of projects.filter(p => p.collectionId === id)) {
        visP.add(child.id);
        revealChildren(child.id, seen);
      }
    };
    for (const p of projects) if (isVirtualProject(p) && nodeSelfMatch(p.id, p.mark)) revealChildren(p.id);
    for (const id of [...visP]) {
      let parent = projects.find(p => p.id === id)?.collectionId;
      const seen = new Set<string>();
      while (parent && !seen.has(parent)) {
        seen.add(parent); visP.add(parent);
        parent = projects.find(p => p.id === parent)?.collectionId;
      }
    }
    return { visGroups: visG, visProjects: visP };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    filtering, projectsOnly, filter, nameHitIds, statusFiltering, statusFilterIds, markFilter, freshIds, groups, sessions, projects,
  ]);

  // Running terminals and the agents started in them. Each row is the session itself; an agent row shows the
  // agent's icon in place of the terminal's.
  const liveLists = useMemo(() => {
    const [terminalPart, agentPart] = liveKey.split("|");
    const find = (id: string) => sessionsById.get(id) ?? ephemeralSessions[id];
    const order = (list: Session[]) =>
      sortByActivity && sessionActivity
        ? [...list].sort((a, b) => compareByActivity(a, b, sessionActivity[a.id], sessionActivity[b.id]))
        : list;
    const terminals = order(terminalPart ? terminalPart.split(",").flatMap((id) => find(id) ?? []) : []);
    const agents = order(agentPart ? agentPart.split(",").flatMap((entry) => {
      const [id, kind] = entry.split("=");
      const session = find(id);
      return session ? [{ ...session, kind: kind as Session["kind"] }] : [];
    }) : []);
    return { agents, terminals };
  }, [liveKey, sessionsById, ephemeralSessions, sortByActivity, sessionActivity]);

  const projectEntries = useMemo(() => {
    if (liveSection) return [];
    const visible =
      filtering && visProjects ? projects.filter((p) => visProjects.has(p.id)) : projects;
    const entries = arrangeProjectsInCollections(
      visible, p => p.id === sectionRoot || filtering || !nodeCollapsed(p.id, p.collapsed),
    );
    return sectionRoot ? sectionEntries(entries, sectionRoot) : entries;
  }, [projects, filtering, visProjects, collapsedOverrides, sectionRoot, liveSection]);

  // A status filter hides projects without qualifying sessions; searching still lists them, flat and
  // collapsed, below the filtered results so they stay reachable. Scoped to the Projects section (or
  // legacy single-tree layouts without fixed sections).
  const otherProjects = useMemo(
    () =>
      !fixedLayout || section === "projects"
        ? hiddenSearchMatches(projects, filter, visProjects, statusFiltering)
        : [],
    [fixedLayout, section, projects, filter, visProjects, statusFiltering],
  );

  // A name match propagates visibility downward so a matching node's complete subtree remains expandable even when
  // descendants lack the term. Marker propagation is added only for projects/groups below: a marked session keeps
  // its ancestor chain visible, but must not pull unrelated descendants into the marker result.
  const nameHit = (id: string) => !statusFiltering && nameMatch(id);
  const containerHit = (id: string, mark?: string | null) =>
    nameHit(id) || markHit(mark);

  const projectContainerHit = (project: Project) => {
    let current: Project | undefined = project;
    const seen = new Set<string>();
    while (current && !seen.has(current.id)) {
      if (containerHit(current.id, current.mark)) return true;
      seen.add(current.id);
      current = projects.find(p => p.id === current?.collectionId);
    }
    return false;
  };

  const sessionMatch = (s: Session) =>
    (!filter || nameMatch(s.id)) && attributeMatch(s);
  const sessionSubtreeVisible = (s: Session): boolean =>
    sessionMatch(s) ||
    sessions.some((c) => c.parentSessionId === s.id && sessionSubtreeVisible(c));
  const sessionVisible = (s: Session) => !filtering || sessionSubtreeVisible(s);

  const activeRootSessionId = useMemo(() => {
    let session = activeSessionId ? sessionsById.get(activeSessionId) : undefined;
    while (session?.parentSessionId) session = sessionsById.get(session.parentSessionId);
    return session?.id;
  }, [activeSessionId, sessionsById]);

  // Visible groups followed by top-level sessions of one project or group level.
  const levelItems = (
    projectId: string,
    parentGroupId: string | null,
    ancestorMatched: boolean,
    inWorktree: boolean,
  ) => {
    let childGroups = groups.filter(
      (g) =>
        g.projectId === projectId &&
        (parentGroupId ? g.parentGroupId === parentGroupId : !g.parentGroupId),
    );
    if (filtering && !ancestorMatched && visGroups) {
      childGroups = childGroups.filter((g) => visGroups.has(g.id));
    }
    let childSessions = sessions.filter(
      (s) =>
        !s.parentSessionId &&
        s.projectId === projectId &&
        (parentGroupId ? s.groupId === parentGroupId : !s.groupId),
    );
    if (filtering && !ancestorMatched) {
      childSessions = childSessions.filter((s) => sessionVisible(s));
    }
    let visibleCount = childSessions.length;
    if (limitSidebarSessions && !filtering) {
      const activeIndex = childSessions.findIndex((session) => session.id === activeRootSessionId);
      const activePosition = activeIndex < 0 ? 0 : showFromTop ? activeIndex + 1 : childSessions.length - activeIndex;
      visibleCount = Math.max(
        sessionLimits[parentGroupId ?? projectId] ?? SESSION_PAGE_SIZE,
        Math.ceil(activePosition / SESSION_PAGE_SIZE) * SESSION_PAGE_SIZE,
      );
    }
    let visibleSessions = visibleCount < childSessions.length
      ? showFromTop ? childSessions.slice(0, visibleCount) : childSessions.slice(-visibleCount)
      : childSessions;
    // Keep sibling worktree nodes whole so slicing never splits a rendered worktree group in half.
    if (!inWorktree && visibleSessions.length < childSessions.length) {
      const own = projectWorktree(projectId);
      const shownIds = new Set(visibleSessions.map((s) => s.id));
      const shownWorktrees = new Set<string>();
      for (const s of visibleSessions) {
        const wt = sessionGroupWt.get(s.id) ?? "";
        if (wt && wt !== own) shownWorktrees.add(wt);
      }
      if (shownWorktrees.size > 0) {
        visibleSessions = childSessions.filter((s) => {
          if (shownIds.has(s.id)) return true;
          const wt = sessionGroupWt.get(s.id) ?? "";
          return !!wt && shownWorktrees.has(wt);
        });
      }
    }
    const hasMore = visibleSessions.length < childSessions.length;
    const effectiveVisibleCount = Math.max(visibleCount, visibleSessions.length);
    const groupWorktrees = new Set(
      childGroups.map((g) => normalizeWorktreePath(g.worktreePath)).filter(Boolean),
    );
    return {
      items: [...childGroups.map(groupItem), ...visibleSessions.map(sessionItem)],
      visibleCount: effectiveVisibleCount,
      hasMore,
      groupWorktrees,
    };
  };

  // Subscribe to membership only. Streaming output must not reorder or rerender the list.
  const pendingIds = useTermStore(useShallow((state) => {
    if (!chronological) return [];
    return state.sessions.filter(({ id }) => {
      const rt = state.runtimes[id];
      return matchesAgentState("asking", effectiveStatus(rt), id in state.notifications, rt?.workflowWait);
    }).map((s) => s.id);
  }));
  const timeline = useMemo(() => {
    if (!chronological) return null;
    const pending = new Set(pendingIds);
    const scoped = sectionNodes(section, projects, groups, sessions);
    const visible = scoped.sessions.filter((session) => {
      if (!filtering || sessionMatch(session)) return true;
      // Match container searches and markers without including a parent just because its child matched.
      let root = session;
      while (root.parentSessionId) {
        const parent = sessionsById.get(root.parentSessionId);
        if (!parent) break;
        if (nameHit(parent.id)) return true;
        root = parent;
      }
      let group = root.groupId ? groupsById.get(root.groupId) : undefined;
      while (group) {
        if (containerHit(group.id, group.mark)) return true;
        group = group.parentGroupId ? groupsById.get(group.parentGroupId) : undefined;
      }
      const project = projects.find((p) => p.id === root.projectId);
      return !!project && projectContainerHit(project);
    });
    const rank = (s: Session) => sessionActivity?.[s.id] ?? s.lastActiveAt ?? undefined;
    return visible.sort((a, b) => Number(pending.has(b.id)) - Number(pending.has(a.id))
      || compareByActivity(a, b, rank(a), rank(b)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chronological, pendingIds, section, projects, groups, sessions, sessionActivity,
    filter, nameHitIds, statusFiltering, statusFilterIds, markFilter, sessionsById, groupsById]);

  // Flattened visible order for Shift-range selection.
  const flat = useMemo(() => {
    if (timeline) return timeline.map<SelNode>(({ id }) => ({ kind: "session", id }));
    const out: SelNode[] = [];
    // Worktree nodes are not selectable, but a collapsed one hides its items from range selection.
    const levelWalk = (
      items: TreeItem[],
      containerId: string,
      projectId: string,
      inWorktree: boolean,
      ancestorMatched: boolean,
    ) => {
      if (inWorktree) {
        for (const item of items) itemWalk(item, ancestorMatched, true);
        return;
      }
      for (const entry of gatherByWorktree(items, itemWorktree, containerId, projectWorktree(projectId))) {
        if (entry.kind === "item") itemWalk(entry.item, ancestorMatched, !!itemWorktree(entry.item));
        else if (filtering || !wtNodeCollapsed(entry.id)) {
          for (const item of entry.items) itemWalk(item, ancestorMatched, true);
        }
      }
    };
    const itemWalk = (item: TreeItem, ancestorMatched: boolean, inWorktree: boolean) => {
      if (item.kind === "group") {
        const g = item.group;
        out.push({ id: g.id, kind: "group" });
        const expanded = filtering ? true : !nodeCollapsed(g.id, g.collapsed);
        if (expanded) walk(g.projectId, g.id, inWorktree, ancestorMatched || containerHit(g.id, g.mark));
        return;
      }
      const s = item.session;
      out.push({ id: s.id, kind: "session" });
      const expanded = filtering ? true : !nodeCollapsed(s.id, s.collapsed);
      if (!expanded) return;
      const matched = ancestorMatched || nameHit(s.id);
      let kids = sessions.filter((c) => c.parentSessionId === s.id);
      if (filtering && !matched) kids = kids.filter((c) => sessionVisible(c));
      levelWalk(kids.map(sessionItem), s.id, s.projectId, inWorktree, matched);
    };
    const walk = (
      projectId: string,
      parentGroupId: string | null,
      inWorktree: boolean,
      ancestorMatched: boolean,
    ) => {
      levelWalk(
        levelItems(projectId, parentGroupId, ancestorMatched, inWorktree).items, parentGroupId || projectId, projectId, inWorktree,
        ancestorMatched,
      );
    };
    for (const entry of projectEntries) {
      const p = entry.project;
      // The section's own collection has no row; its contents start at the top level.
      if (entry.indent < 0) {
        if (!projectsOnly) walk(p.id, null, false, projectContainerHit(p));
        continue;
      }
      out.push({ id: p.id, kind: "project" });
      if (!projectsOnly) {
        const expanded = filtering ? true : !nodeCollapsed(p.id, p.collapsed);
        if (expanded) walk(p.id, null, false, projectContainerHit(p));
      }
    }
    for (const p of otherProjects) out.push({ id: p.id, kind: "project" });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    projectsOnly, projects, groups, sessions, filter, nameHitIds, statusFiltering, statusFilterIds, markFilter,
    visGroups, visProjects, collapsedOverrides, projectEntries, worktreeCollapsed, otherProjects,
    timeline, limitSidebarSessions, showFromTop, sessionLimits, activeRootSessionId,
  ]);

  // Flatten the visible tree, including pinned temporary draft types, into virtualized render rows matching the old
  // recursive order/depth. Keep this separate from persistent-only `flat`; temporary rows cannot enter range selection.
  const rows = useMemo(() => {
    if (timeline) return timeline.map<TreeRow>((session) => ({
      kind: "session", id: session.id, session, depth: 0, hasKids: false, expanded: false,
    }));
    const out: TreeRow[] = [];
    // Sibling items sharing a worktree go one level deeper, under a worktree row placed where the first sat. Inside
    // an item belonging to a worktree no further worktree rows are shown.
    const levelWalk = (
      items: TreeItem[],
      container: { projectId: string; groupId: string | null; parentSessionId: string | null },
      inWorktree: boolean,
      depth: number,
      ancestorMatched: boolean,
    ) => {
      if (inWorktree) {
        for (const item of items) itemWalk(item, depth, ancestorMatched, true);
        return;
      }
      const containerId = container.parentSessionId || container.groupId || container.projectId;
      for (const entry of gatherByWorktree(items, itemWorktree, containerId, projectWorktree(container.projectId))) {
        if (entry.kind === "item") {
          itemWalk(entry.item, depth, ancestorMatched, !!itemWorktree(entry.item));
          continue;
        }
        const expanded = filtering ? true : !wtNodeCollapsed(entry.id);
        out.push({
          kind: "worktree", id: entry.id, path: entry.path, name: entry.name, ...container, depth, expanded,
        });
        if (expanded) for (const item of entry.items) itemWalk(item, depth + 1, ancestorMatched, true);
      }
    };
    const itemWalk = (item: TreeItem, depth: number, ancestorMatched: boolean, inWorktree: boolean) => {
      if (item.kind === "group") {
        const g = item.group;
        const expanded = filtering ? true : !nodeCollapsed(g.id, g.collapsed);
        out.push({ kind: "group", id: g.id, group: g, depth, expanded });
        if (expanded) {
          walkChildren(g.projectId, g.id, inWorktree, depth + 1, ancestorMatched || containerHit(g.id, g.mark));
        }
        return;
      }
      // Session subtree, matching the former renderSessionNodes order.
      const s = item.session;
      const matched = ancestorMatched || nameHit(s.id);
      let kids = sessions.filter((c) => c.parentSessionId === s.id);
      if (filtering && !matched) kids = kids.filter((c) => sessionVisible(c));
      const hasKids = kids.length > 0;
      const expanded = filtering ? true : !nodeCollapsed(s.id, s.collapsed);
      out.push({ kind: "session", id: s.id, session: s, depth, hasKids, expanded });
      if (hasKids && expanded) {
        levelWalk(
          kids.map(sessionItem),
          { projectId: s.projectId, groupId: s.groupId ?? null, parentSessionId: s.id },
          inWorktree, depth + 1, matched,
        );
      }
    };
    // Groups followed by top-level sessions at the same depth, matching renderChildren.
    const walkChildren = (
      projectId: string,
      parentGroupId: string | null,
      inWorktree: boolean,
      depth: number,
      ancestorMatched: boolean,
    ) => {
      const { items, visibleCount, hasMore, groupWorktrees } = levelItems(
        projectId,
        parentGroupId,
        ancestorMatched,
        inWorktree,
      );
      const containerId = parentGroupId ?? projectId;
      const moreRow: TreeRow = { kind: "showMore", id: `show-more:${containerId}`, containerId, depth, visibleCount };
      const start = out.length;
      levelWalk(items, { projectId, groupId: parentGroupId, parentSessionId: null }, inWorktree, depth, ancestorMatched);
      if (hasMore) {
        const firstSession = showFromTop ? -1 : out.slice(start).findIndex(
          (row) => (
            row.kind === "session" || (row.kind === "worktree" && !groupWorktrees.has(row.path))
          ) && row.depth === depth,
        );
        out.splice(firstSession === -1 ? out.length : start + firstSession, 0, moreRow);
      }
    };

    // The Terminals section holds two runtime lists: running terminals, then the agents started in them. The
    // search text matches session names; status and marker filters do not apply to them.
    if (liveSection) {
      for (const [list, id] of [["terminals", LIVE_TERMINALS], ["agents", LIVE_AGENTS]] as const) {
        const members = liveLists[list].filter((s) => !filter || s.name.toLowerCase().includes(filter));
        if (filter && !members.length) continue;
        const expanded = filter ? true : !wtNodeCollapsed(id);
        out.push({ kind: "live", id, section: list, count: members.length, expanded });
        if (expanded) {
          for (const session of members) out.push({ kind: "liveSession", id: `${id}:${session.id}`, session, section: list });
        }
      }
      return out;
    }
    const walkFileEntries = (
      projectId: string,
      rootPath: string,
      dirPath: string,
      depth: number,
    ) => {
      const key = normalizeFilePath(dirPath);
      const entries = dirCache[key];
      if (!entries) {
        if (dirLoading[key] || dirError[key]) {
          out.push({
            kind: "fileStatus",
            id: `file-status:${key}`,
            dirPath: key,
            depth,
            error: dirError[key],
          });
        }
        return;
      }
      for (const entry of entries) {
        const isHidden = entry.isHidden || entry.name.startsWith(".");
        if (!showHiddenFiles && isHidden) continue;
        if (filter && !entry.isDir && !entry.name.toLowerCase().includes(filter)) continue;
        const fullPath = joinChildPath(key, entry.name);
        const normFull = normalizeFilePath(fullPath);
        const childExpanded = entry.isDir ? Boolean(fileExpanded[normFull]) : false;
        const dimmed = isHidden || (entry.isDir && DIMMED_FILE_DIRS.has(entry.name));
        out.push({
          kind: "fileEntry",
          id: `file:${normFull}`,
          projectId,
          projectRoot: rootPath,
          path: fullPath,
          relPath: relativeFilePath(rootPath, fullPath),
          name: entry.name,
          isDir: entry.isDir,
          isHidden,
          dimmed,
          gitBadge: entry.gitBadge,
          depth,
          expanded: childExpanded,
        });
        if (entry.isDir && childExpanded) {
          walkFileEntries(projectId, rootPath, fullPath, depth + 1);
        }
      }
    };

    for (const entry of projectEntries) {
      const p = entry.project;
      // The section's own collection has no row; its contents start at the top level.
      if (entry.indent < 0) {
        if (!projectsOnly) walkChildren(p.id, null, false, 0, projectContainerHit(p));
        continue;
      }
      const virtual = isVirtualProject(p);
      const pRoot = projectRoot(p);
      const normRoot = normalizeFilePath(pRoot);
      const expanded =
        filesMode && !virtual
          ? Boolean(normRoot && fileExpanded[normRoot])
          : projectsOnly && !virtual
            ? false
            : filtering
              ? true
              : !nodeCollapsed(p.id, p.collapsed);
      out.push({ kind: "project", id: p.id, project: p, expanded, indent: entry.indent });
      if (filesMode && !virtual && expanded && pRoot) {
        walkFileEntries(p.id, pRoot, pRoot, 1 + entry.indent);
      } else if (!projectsOnly && expanded) {
        walkChildren(p.id, null, false, 1 + entry.indent, projectContainerHit(p));
      }
    }
    if (otherProjects.length > 0) {
      out.push({ kind: "section", id: "section:other-projects" });
      for (const p of otherProjects) {
        out.push({ kind: "project", id: p.id, project: p, expanded: false, indent: 0 });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    projectsOnly, filesMode, showHiddenFiles, fileExpanded, dirCache, dirLoading, dirError, projects, groups, sessions, filter, nameHitIds, statusFiltering, statusFilterIds, markFilter,
    visGroups, visProjects, filtering, collapsedOverrides, projectEntries, worktreeCollapsed, liveLists, liveSection, otherProjects,
    timeline, limitSidebarSessions, showFromTop, sessionLimits, activeRootSessionId,
  ]);

  // Match vlinx.css --row-h = max(--row-h-base, calc(--ui-fs + 13px)), reduced by 3 in compact navigation.
  const effectiveUiFs = uiFontSize ?? (density === "compact" ? 12.5 : density === "comfy" ? 13.5 : 13);
  const baseRowH = Math.max(
    density === "compact" ? 24 : density === "comfy" ? 32 : 28,
    Math.ceil(effectiveUiFs + 13),
  );
  const compact = navLayout === "compact";
  const rowH = chronological
    ? baseRowH + (compact ? 15 : 18)
    : baseRowH - (compact ? 3 : 0);

  // Render only visible rows. Stable ID keys preserve the correct DOM through drag reordering or draft conversion;
  // measureElement covers any difference between estimated and actual heights.
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowH,
    overscan: 8,
    getItemKey: (i) => rows[i].id,
  });

  // Clear measurements when density/navigation changes so offscreen rows do not retain stale heights and distort totals.
  useEffect(() => {
    virtualizer.measure();
  }, [rowH, virtualizer]);

  const previousMode = useRef(chronological);
  useEffect(() => {
    if (previousMode.current === chronological) return;
    previousMode.current = chronological;
    if (parentRef.current) parentRef.current.scrollTop = 0;
  }, [chronological]);

  // After `vela <path>` imports or reuses a project, reveal its row and consume the one-shot marker.
  useEffect(() => {
    if (!isPrimary || !revealProjectId || chronological) return;
    const index = rows.findIndex((row) => row.kind === "project" && row.id === revealProjectId);
    if (index < 0) {
      let parentId = projects.find(p => p.id === revealProjectId)?.collectionId;
      const seen = new Set<string>();
      while (parentId && !seen.has(parentId)) {
        seen.add(parentId);
        const parent = projects.find(p => p.id === parentId);
        if (parent?.collapsed && !filtering) void toggleCollapsed("project", parent.id);
        parentId = parent?.collectionId;
      }
      return;
    }
    virtualizer.scrollToIndex(index, { align: "auto" });
    setRevealProject(null);
  }, [isPrimary, revealProjectId, rows, setRevealProject, virtualizer, projects, filtering, toggleCollapsed]);

  // Autoscroll near list edges so virtualized offscreen drop targets enter the viewport. Listen during capture because
  // row onDragOver stops propagation.
  useEffect(() => {
    const el = scrollEl;
    if (!el) return;
    const EDGE = 40; // Edge zone that triggers autoscroll, in pixels.
    const MAX_STEP = 14; // Maximum pixels scrolled per frame.
    let raf = 0;
    let dir = 0; // -1 up, 0 stopped, 1 down.
    let step = 0;
    const tick = () => {
      if (dir === 0) {
        raf = 0;
        return;
      }
      el.scrollTop += dir * step;
      raf = requestAnimationFrame(tick);
    };
    const ensure = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      dir = 0;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const onDragOver = (e: DragEvent) => {
      const rect = el.getBoundingClientRect();
      const y = e.clientY - rect.top;
      if (y < EDGE) {
        dir = -1;
        step = Math.max(2, Math.ceil(((EDGE - y) / EDGE) * MAX_STEP));
        ensure();
      } else if (y > rect.height - EDGE) {
        dir = 1;
        step = Math.max(2, Math.ceil(((y - (rect.height - EDGE)) / EDGE) * MAX_STEP));
        ensure();
      } else {
        dir = 0;
      }
    };
    const onDragLeave = (e: DragEvent) => {
      // Stop only after leaving the container, not when crossing between rows.
      const rect = el.getBoundingClientRect();
      if (
        e.clientX <= rect.left ||
        e.clientX >= rect.right ||
        e.clientY <= rect.top ||
        e.clientY >= rect.bottom
      ) {
        stop();
      }
    };
    el.addEventListener("dragover", onDragOver, true);
    el.addEventListener("drop", stop, true);
    el.addEventListener("dragleave", onDragLeave, true);
    window.addEventListener("dragend", stop);
    return () => {
      el.removeEventListener("dragover", onDragOver, true);
      el.removeEventListener("drop", stop, true);
      el.removeEventListener("dragleave", onDragLeave, true);
      window.removeEventListener("dragend", stop);
      stop();
    };
  }, [scrollEl]);

  // Reveal the active session after tree clicks, tab switches, or notifications. Suppress reveal for newly created,
  // spawned, or forked sessions to avoid sidebar jumps. Hold a pending target while expanding collapsed ancestors,
  // then rerun after rows update. align:"auto" leaves an already visible row in place.
  const revealPendingRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isPrimary) {
      revealPendingRef.current = null;
      return;
    }
    // Consume the one-shot reveal suppression for new/spawned/forked sessions regardless of match so it cannot linger.
    const st = useTermStore.getState();
    const suppressed = !!st.revealSuppressId && st.revealSuppressId === activeSessionId;
    if (st.revealSuppressId) st.setRevealSuppress(null);
    revealPendingRef.current = suppressed ? null : activeSessionId;
  }, [activeSessionId, isPrimary]);
  // An explicit request, such as starting a session from the New Session tab, goes to the active pane of the shown
  // section, which need not be the primary one. Declared after the effect above so a pane mounting with the
  // section switch keeps the target.
  const revealSessionId = useTermStore((s) => s.revealSessionId);
  useEffect(() => {
    if (!revealSessionId || !active) return;
    revealPendingRef.current = revealSessionId;
    useTermStore.getState().setRevealSession(null);
  }, [revealSessionId, active]);
  useEffect(() => {
    const id = revealPendingRef.current;
    if (!id || projectsOnly) {
      revealPendingRef.current = null;
      return;
    }
    // Do not reveal pinned temporary/draft sessions; creation would pull the viewport to the top, and existing ones are visible.
    if (id in ephemeralSessions) {
      revealPendingRef.current = null;
      return;
    }
    const idx = rows.findIndex((r) => r.kind === "session" && r.id === id);
    if (idx >= 0) {
      virtualizer.scrollToIndex(idx, { align: "auto" });
      revealPendingRef.current = null;
      return;
    }
    // If absent because of filtering or collapsed temporary groups, give up. For persistent sessions, expand only
    // collapsed ancestors (parent session, group, project) and retry after rows change.
    const s = !filtering ? sessionsById.get(id) : undefined;
    if (!s) {
      revealPendingRef.current = null;
      return;
    }
    let changed = false;
    // The session or one of its ancestors may sit under a collapsed worktree node.
    const wtId = worktreeNodeAbove(s);
    if (wtId && wtNodeCollapsed(wtId)) {
      setWtNodeCollapsed(wtId, false);
      changed = true;
    }
    // Expand through this pane's collapse state: the shared one in the primary pane, its own map in the others.
    let ps = s.parentSessionId ? sessionsById.get(s.parentSessionId) : undefined;
    while (ps) {
      if (nodeCollapsed(ps.id, ps.collapsed)) {
        toggleNodeCollapsed("session", ps.id, ps.collapsed);
        changed = true;
      }
      ps = ps.parentSessionId ? sessionsById.get(ps.parentSessionId) : undefined;
    }
    let g = s.groupId ? groupsById.get(s.groupId) : undefined;
    while (g) {
      if (nodeCollapsed(g.id, g.collapsed)) {
        toggleNodeCollapsed("group", g.id, g.collapsed);
        changed = true;
      }
      g = g.parentGroupId ? groupsById.get(g.parentGroupId) : undefined;
    }
    const proj = projects.find((p) => p.id === s.projectId);
    if (proj && nodeCollapsed(proj.id, proj.collapsed)) {
      toggleNodeCollapsed("project", proj.id, proj.collapsed);
      changed = true;
    }
    let parentId = proj?.collectionId;
    const seen = new Set<string>();
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = projects.find(p => p.id === parentId);
      if (parent && nodeCollapsed(parent.id, parent.collapsed)) {
        toggleNodeCollapsed("project", parent.id, parent.collapsed);
        changed = true;
      }
      parentId = parent?.collectionId;
    }
    // If all ancestors are expanded and the row is still absent, clear pending state defensively.
    if (!changed) revealPendingRef.current = null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSessionId, revealSessionId, rows]);

  const rangeSelect = (targetId: string) => {
    const anchor = selectionAnchor ?? targetId;
    const ai = flat.findIndex((n) => n.id === anchor);
    const ti = flat.findIndex((n) => n.id === targetId);
    if (ai < 0 || ti < 0) {
      const node = flat.find((n) => n.id === targetId);
      if (node) setSelection([node], targetId);
      return;
    }
    const [lo, hi] = ai < ti ? [ai, ti] : [ti, ai];
    setSelection(flat.slice(lo, hi + 1), anchor);
  };

  // Select and open a node. Shared by mouse clicks and by Enter on the keyboard cursor so the two
  // cannot drift apart; only the modifier gestures below stay mouse-only.
  const activateNode = (node: SelNode, isSession: boolean, newTab: boolean) => {
    selectSingle(node);
    if (projectsOnly && node.kind === "project") {
      const proj = projects.find((p) => p.id === node.id);
      setInspectTarget(node);
      if (proj && isVirtualProject(proj)) {
        if (!filtering) toggleNodeCollapsed("project", node.id, proj.collapsed);
        return;
      }
      const root = projectRoot(proj);
      if (root && pluginId) {
        const normRoot = normalizeFilePath(root);
        const normActive = normalizeFilePath(activePluginGitCwd);
        const href =
          pluginId === "explorer"
            ? pluginUrl(pluginId, "files", { explorer: "files", explorerPath: root, git: root })
            : pluginUrl(pluginId, undefined, { git: root });
        if (href !== window.location.href) pluginNavigate(href);
        if (filesMode) {
          if (normRoot === normActive) {
            toggleFileDir(root);
          } else {
            setFileExpanded((prev) => ({ ...prev, [normRoot]: true }));
            if (!dirCache[normRoot] && !dirLoading[normRoot]) {
              void loadFileDir(root);
            }
          }
        }
      }
      return;
    }
    if (isSession) {
      // Selecting a session clears project/group inspection so the right pane follows the active session again.
      setInspectTarget(null);
      // Option/Alt-click opens a new tab; a normal click reuses the current tab.
      openSession(node.id, newTab ? { newTab: true } : undefined);
    } else {
      // Selecting a project/group makes the right pane inspect its directory instead of the active session.
      setInspectTarget(node);
      if (!filtering) {
        const shared = node.kind === "project"
          ? projects.find((p) => p.id === node.id)?.collapsed
          : groupsById.get(node.id)?.collapsed;
        toggleNodeCollapsed(node.kind, node.id, shared);
      }
    }
  };

  const handleClick = (
    node: SelNode,
    e: React.MouseEvent,
    isSession: boolean,
  ) => {
    if (e.metaKey || e.ctrlKey) {
      toggleSelect(node);
      return;
    }
    if (e.shiftKey) {
      rangeSelect(node.id);
      return;
    }
    activateNode(node, isSession, e.altKey);
  };

  // Session rows carry only their ID, so look the shared collapse value up here. Draft sessions live outside the
  // database and keep theirs in `ephemeralSessions`.
  const toggleSessionCollapsed = (id: string) => {
    const shared = sessionsById.get(id)?.collapsed ?? ephemeralSessions[id]?.collapsed;
    toggleNodeCollapsed("session", id, shared);
  };

  // ── Keyboard navigation ─────────────────────────────────────────────────────────────────────
  // The cursor is stored as a row ID rather than an index so it follows its row when the tree
  // reorders, and simply goes away when that row is filtered or collapsed out of sight.
  // DOM focus stays on the scroll container and never moves onto a row: rows are virtualized, so a
  // focused row unmounts as soon as it scrolls out and focus would fall back to the body. That is
  // why this is aria-activedescendant rather than a roving tabindex.
  const [cursorId, setCursorId] = useState<string | null>(null);
  const cursorIndex = useMemo(
    () => (cursorId ? rows.findIndex((r) => r.id === cursorId) : -1),
    [rows, cursorId],
  );

  // Project rows sit at their collection indent; worktrees, groups and sessions carry nesting depth;
  // live lists sit at top level with liveSession children at depth 1; section headers are skipped.
  const navRows = useMemo<KeyNavRow[]>(
    () =>
      rows.map((r) => {
        switch (r.kind) {
          case "section":
            return { depth: 0, expandable: false, expanded: false, focusable: false };
          case "project": {
            const expandable = !projectsOnly || filesMode || isVirtualProject(r.project);
            return { depth: r.indent, expandable, expanded: expandable ? r.expanded : false };
          }
          case "group":
          case "worktree":
            return { depth: r.depth, expandable: true, expanded: r.expanded };
          case "session":
            return { depth: r.depth, expandable: r.hasKids, expanded: r.expanded };
          case "live":
            return { depth: 0, expandable: true, expanded: r.expanded };
          case "liveSession":
            return { depth: 1, expandable: false, expanded: false };
          case "fileEntry":
            return { depth: r.depth, expandable: r.isDir, expanded: r.expanded };
          case "showMore":
            return { depth: r.depth, expandable: false, expanded: false };
          case "fileStatus":
            return { depth: r.depth, expandable: false, expanded: false, focusable: false };
        }
      }),
    [rows, projectsOnly, filesMode],
  );

  const rowDomId = (id: string) => `vlx-row-${view.id}-${id}`;

  const moveCursor = (index: number) => {
    setCursorId(rows[index].id);
    virtualizer.scrollToIndex(index, { align: "auto" });
  };

  const onTreeKeyDown = (e: React.KeyboardEvent) => {
    // An inline rename field owns the keyboard while it is open, and modified chords belong to the
    // global shortcut listener.
    if (renamingId || e.metaKey || e.ctrlKey || e.altKey) return;
    // Escape is the way back out. Without it the tree is a keyboard trap: once focused there is no
    // way to return to the session you were already in without reaching for the mouse.
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      const { activeSessionId } = useTermStore.getState();
      if (activeSessionId) focusSessionInput(activeSessionId);
      return;
    }
    const action = treeKeyAction(navRows, cursorIndex, e.key);
    if (!action) return;
    e.preventDefault();
    e.stopPropagation();
    if (action.kind === "move") {
      moveCursor(action.index);
      return;
    }
    const row = rows[action.index];
    if (row.kind === "showMore") {
      showMoreSessions(row);
      return;
    }
    if (row.kind === "section" || row.kind === "fileStatus") return;
    if (action.kind === "toggle") {
      if (row.kind === "live") {
        if (!filter) setWtNodeCollapsed(row.id, row.expanded);
        return;
      }
      if (row.kind === "fileEntry") {
        if (row.isDir) toggleFileDir(row.path);
        return;
      }
      // Filtering force-expands every row, so there is nothing to collapse while a filter is on --
      // the same guard the click path applies.
      if (filtering) return;
      if (row.kind === "worktree") setWtNodeCollapsed(row.id, row.expanded);
      else if (row.kind === "session") toggleSessionCollapsed(row.id);
      else if (row.kind === "group") toggleNodeCollapsed("group", row.id, row.group.collapsed);
      else if (row.kind === "project") {
        if (filesMode && !isVirtualProject(row.project)) {
          const r = projectRoot(row.project);
          if (r) toggleFileDir(r);
        } else if (!projectsOnly || isVirtualProject(row.project)) {
          toggleNodeCollapsed("project", row.id, row.project.collapsed);
        }
      }
      return;
    }
    if (row.kind === "fileEntry") {
      if (row.isDir) {
        toggleFileDir(row.path);
        if (pluginId === "explorer") {
          pluginNavigate(pluginUrl("explorer", "files", { explorer: "files", explorerPath: row.path, git: row.projectRoot }));
        }
      } else {
        setSelectedFilePath(row.path);
        clearPluginSearchParams();
        openDocTab(row.path);
      }
      return;
    }
    if (row.kind === "live") {
      if (!filter) setWtNodeCollapsed(row.id, row.expanded);
      return;
    }
    if (row.kind === "worktree") {
      if (!filtering) setWtNodeCollapsed(row.id, row.expanded);
      return;
    }
    if (row.kind === "liveSession") {
      openSession(row.session.id);
      focusSessionInput(row.session.id);
      return;
    }
    activateNode({ id: row.id, kind: row.kind }, row.kind === "session", false);
    // Enter means "go to this session", so focus must follow even when it is ALREADY active --
    // TerminalView only grabs focus on the transition into active, and ChatPane never does, so
    // re-selecting the session would otherwise leave the keyboard stranded in the tree.
    if (row.kind === "session") focusSessionInput(row.id);
  };

  // Mouse focus precedes click. Scrolling here can move the intended row out from under the pointer.
  // Expire the flag even if the press never focuses the tree (e.g. a drag or modifier click).
  const mouseFocus = useRef(false);
  const onTreeMouseDown = () => {
    mouseFocus.current = true;
    window.setTimeout(() => { mouseFocus.current = false; }, 0);
  };

  // Entering the tree from the keyboard starts at the active session, so
  // Tab-then-Down continues from where the user already is rather than from the top of the list.
  const onTreeFocus = () => {
    if (mouseFocus.current || cursorIndex >= 0) return;
    const activeIdx = activeSessionId
      ? rows.findIndex((r) =>
          r.kind === "liveSession" ? r.session.id === activeSessionId : r.id === activeSessionId,
        )
      : -1;
    if (activeIdx >= 0) {
      moveCursor(activeIdx);
      return;
    }
    const first = navRows.findIndex((r) => r.focusable !== false);
    if (first >= 0) setCursorId(rows[first].id);
  };

  // Prevent native text selection for Cmd/Ctrl/Shift multi-selection gestures; Shift-click can extend selection
  // despite user-select:none.
  const preventModifierSelect = (e: React.MouseEvent) => {
    if (e.shiftKey || e.metaKey || e.ctrlKey) e.preventDefault();
  };

  const ctx = (node: TreeNodeRef) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    // Right-click chooses a menu target without changing tree selection. Unselected nodes receive temporary context
    // highlighting; selected nodes retain batch-menu semantics. This keeps the active session from joining selection implicitly.
    onContext(node, e.clientX, e.clientY);
  };

  // Clone the row under an offscreen viewport-level ancestor so every browser gets the same neutral drag card
  // and batch-count badge, independent of the virtual row's absolute positioning.
  const setRowDragImage = (e: React.DragEvent, batchCount?: number) => {
    const rowEl = e.currentTarget as HTMLElement;
    const rect = rowEl.getBoundingClientRect();
    const clone = rowEl.cloneNode(true) as HTMLElement;
    // Remove selected/active/unread styling so the drag image is a neutral lifted card.
    clone.classList.remove("sel", "active", "unread");
    clone.style.cssText +=
      `;position:fixed;top:-10000px;left:0;margin:0;pointer-events:none;width:${rect.width}px;` +
      `background:var(--bg-2);border:1px solid var(--border-strong);` +
      `border-radius:var(--r-sm);box-shadow:var(--shadow);`;
    // Show an item-count badge for batch dragging.
    if (batchCount && batchCount >= 2) {
      const badge = document.createElement("span");
      badge.textContent = String(batchCount);
      badge.style.cssText =
        "position:absolute;right:6px;top:50%;transform:translateY(-50%);min-width:16px;" +
        "height:16px;padding:0 4px;border-radius:9px;background:var(--accent);color:var(--text-on-accent);" +
        "font-size:var(--ui-fs-2xs);line-height:16px;text-align:center;font-weight:600;";
      clone.appendChild(badge);
    }
    document.body.appendChild(clone);
    const ox = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const oy = Math.max(0, Math.min(e.clientY - rect.top, rect.height));
    e.dataTransfer.setDragImage(clone, ox, oy);
    // The browser snapshots the drag image by the end of dragstart; remove the offscreen clone next frame.
    setTimeout(() => clone.remove(), 0);
  };
  // The project or kind being dragged, so rows can refuse disallowed targets while hovering (a drag
  // payload is unreadable during dragover).
  const draggedProject = useRef<string | null>(null);
  const draggedKind = useRef<DragPayload["kind"] | null>(null);
  const onDragStart = (payload: DragPayload) => (e: React.DragEvent) => {
    e.stopPropagation();
    let out = payload;
    draggedProject.current = out.kind === "project" ? out.id : null;
    draggedKind.current = out.kind;
    // Dragging a selected session carries every selected session in the same project. Mixed-project selection falls
    // back to one item, matching context-menu batch restrictions.
    if (payload.kind === "session" && selectedIds.has(payload.id) && selection.length >= 2) {
      const ids = selection
        .filter((n) => n.kind === "session")
        .map((n) => sessionsById.get(n.id))
        .filter((s): s is Session => !!s && s.projectId === payload.projectId)
        .map((s) => s.id);
      if (ids.length >= 2) out = { ...payload, ids };
    }
    e.dataTransfer.setData("text/plain", JSON.stringify(out));
    if (out.kind === "project") e.dataTransfer.setData(PROJECT_DRAG_MIME, out.id);
    // Sessions can also be dropped onto the center pane to split or fill a pane there. Browser nodes open in their
    // own tabs and cannot join a pane tree, so they are left out and a browser-only drag offers no pane preview.
    if (out.kind === "session") {
      const paneIds = (out.ids ?? [out.id]).filter((id) => sessionsById.get(id)?.kind !== "browser");
      if (paneIds.length > 0) e.dataTransfer.setData(SESSION_DRAG_MIME, JSON.stringify(paneIds));
      if (paneIds.length > 1) e.dataTransfer.setData(SESSION_MULTI_DRAG_MIME, "");
    }
    e.dataTransfer.effectAllowed = "move";
    setRowDragImage(e, out.ids?.length);
  };
  const readPayload = (e: React.DragEvent): DragPayload | null => {
    try {
      return JSON.parse(e.dataTransfer.getData("text/plain")) as DragPayload;
    } catch {
      return null;
    }
  };
  const isInSubtree = (ancestorId: string, target: Group): boolean => {
    let cur: Group | undefined = target;
    while (cur) {
      if (cur.id === ancestorId) return true;
      cur = cur.parentGroupId ? groupsById.get(cur.parentGroupId) : undefined;
    }
    return false;
  };
  const isSessionInSubtree = (ancestorId: string, target: Session): boolean => {
    let cur: Session | undefined = target;
    while (cur) {
      if (cur.id === ancestorId) return true;
      cur = cur.parentSessionId
        ? sessionsById.get(cur.parentSessionId)
        : undefined;
    }
    return false;
  };
  const calcZone = (e: React.DragEvent, hasCenter: boolean): DragZone => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const h = rect.height;
    if (hasCenter) {
      if (y < h * 0.25) return "top";
      if (y > h * 0.75) return "bottom";
      return "center";
    }
    return y < h * 0.5 ? "top" : "bottom";
  };
  const allowDrop = (e: React.DragEvent, id: string, hasCenter: boolean) => {
    // A dragged project is handled by the project row itself: a collection takes it in, another project
    // orders it before or after.
    if (hasProjectDrag(e.dataTransfer.types)) return;
    const isWorktreeDrag = draggedKind.current === "worktree";
    const zone = calcZone(e, isWorktreeDrag ? false : hasCenter);
    if (!isDropZoneAllowed(zone, sortByActivity)) {
      // Edge zones reorder siblings, which the activity order would hide. Without preventDefault the browser
      // refuses the drop and shows it, so a reorder never appears to silently do nothing. Center drops that
      // move a node into a group, project or under a session stay allowed.
      e.stopPropagation();
      e.dataTransfer.dropEffect = "none";
      setDragOver((prev) => (prev?.id === id ? null : prev));
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDragOver((prev) =>
      prev?.id === id && prev.zone === zone ? prev : { id, zone },
    );
  };
  // A project row reads two gestures from a dragged project: its halves order the project before or after
  // the row, its center moves the project into the row's collection (a loose row takes it out of one).
  const allowProjectRowDrag = (e: React.DragEvent, id: string) => {
    if (!hasProjectDrag(e.dataTransfer.types)) return;
    const zone = calcZone(e, true);
    if (!isDropZoneAllowed(zone, sortByActivity)) {
      e.stopPropagation();
      e.dataTransfer.dropEffect = "none";
      setDragOver((prev) => (prev?.id === id ? null : prev));
      return;
    }
    // Ordering happens only among projects of the same kind; a collection takes any project in.
    const dragged = draggedProject.current;
    if (zone !== "center" && dragged && (dragged === id || !sameProjectKind(dragged, id))) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDragOver((prev) => (prev?.id === id && prev.zone === zone ? prev : { id, zone }));
  };
  const sameProjectKind = (a: string, b: string) =>
    isVirtualProject(projects.find((p) => p.id === a)) === isVirtualProject(projects.find((p) => p.id === b));
  const sortBetween = (
    siblings: { id: string; sortOrder: number }[],
    targetId: string,
    pos: "before" | "after",
  ): number => {
    const idx = siblings.findIndex((s) => s.id === targetId);
    if (idx < 0) return Date.now();
    if (pos === "before") {
      if (idx === 0) return siblings[0].sortOrder - 1000;
      return Math.floor((siblings[idx - 1].sortOrder + siblings[idx].sortOrder) / 2);
    }
    if (idx === siblings.length - 1) return Date.now();
    return Math.floor((siblings[idx].sortOrder + siblings[idx + 1].sortOrder) / 2);
  };
  const canAcceptDirectSession = (projectId: string, sessionId?: string | null): boolean => {
    const project = projects.find((p) => p.id === projectId);
    if (allowsDirectSessions(project)) return true;
    if (!sessionId) return false;
    const existing = sessionsById.get(sessionId);
    return !!existing && existing.projectId === projectId && !existing.groupId && !existing.parentSessionId;
  };
  const sessionDropOrder = (projectId: string, groupId: string | null, count: number): number | undefined => {
    if (!newSessionsAtTop) return undefined;
    let first = Infinity;
    for (const session of rawSessions) {
      if (session.projectId === projectId && (session.groupId ?? null) === groupId && !session.parentSessionId) {
        first = Math.min(first, session.sortOrder);
      }
    }
    return Number.isFinite(first) ? first - Math.max(1000, count) : undefined;
  };
  const applyWorktreeReorder = (
    container: { projectId: string; groupId: string | null; parentSessionId: string | null },
    draggedWorktreePath: string,
    target: { kind: "worktree"; path: string } | { kind: "item"; itemKind: "group" | "session"; id: string },
    position: "before" | "after",
  ) => {
    if (container.parentSessionId === null && (target.kind === "worktree" || target.itemKind === "group")) {
      const siblingGroups = groups
        .filter(
          (g) =>
            g.projectId === container.projectId &&
            (g.parentGroupId ?? null) === container.groupId,
        )
        .map((g) => ({ id: g.id, sortOrder: g.sortOrder, worktreePath: g.worktreePath ?? "" }));
      const groupTarget = target.kind === "worktree" ? target : { kind: "item" as const, id: target.id };
      for (const mv of reorderSiblingListForWorktree(siblingGroups, draggedWorktreePath, groupTarget, position)) {
        void moveNode("group", mv.id, container.projectId, container.groupId, null, mv.sortOrder);
      }
    }
    if (target.kind === "worktree" || target.itemKind === "session") {
      const siblingSessions = sessions
        .filter(
          (s) =>
            s.projectId === container.projectId &&
            (s.groupId ?? null) === container.groupId &&
            (s.parentSessionId ?? null) === container.parentSessionId,
        )
        .map((s) => ({
          id: s.id,
          sortOrder: s.sortOrder,
          worktreePath: sessionGroupWt.get(s.id) ?? "",
        }));
      const sessionTarget = target.kind === "worktree" ? target : { kind: "item" as const, id: target.id };
      for (const mv of reorderSiblingListForWorktree(siblingSessions, draggedWorktreePath, sessionTarget, position)) {
        void moveNode("session", mv.id, container.projectId, container.groupId, container.parentSessionId, mv.sortOrder);
      }
    }
  };

  const dropOnGroup = (target: Group) => (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const zone = dragOver?.id === target.id ? dragOver.zone : "center";
    setDragOver(null);
    const p = readPayload(e);
    if (!p || p.kind === "project") return;
    if (p.kind === "worktree") {
      const wtZone = dragOver?.id === target.id ? dragOver.zone : calcZone(e, false);
      if (wtZone === "center" || sortByActivity || !p.worktreePath) return;
      if (
        p.projectId !== target.projectId ||
        (p.groupId ?? null) !== (target.parentGroupId ?? null) ||
        (p.parentSessionId ?? null) !== null
      ) {
        return;
      }
      applyWorktreeReorder(
        { projectId: target.projectId, groupId: target.parentGroupId ?? null, parentSessionId: null },
        p.worktreePath,
        { kind: "item", itemKind: "group", id: target.id },
        wtZone === "top" ? "before" : "after",
      );
      return;
    }

    // Batch drop moves all sessions into this group at center or its parent at an edge through one moveMany call.
    if (p.ids && p.ids.length >= 2) {
      const gid = zone === "center" ? target.id : target.parentGroupId ?? null;
      const ids = gid === null
        ? p.ids.filter((id) => canAcceptDirectSession(target.projectId, id))
        : p.ids;
      if (ids.length === 0) return;
      const order = zone === "center" ? sessionDropOrder(target.projectId, target.id, ids.length) : undefined;
      if (order === undefined) {
        void moveMany(ids, target.projectId, gid, null);
      } else {
        void moveMany(ids, target.projectId, gid, null, order);
      }
      return;
    }

    if (zone === "center") {
      if (p.kind === "session") {
        const order = sessionDropOrder(target.projectId, target.id, 1) ?? Date.now();
        void moveNode("session", p.id, target.projectId, target.id, null, order);
      } else {
        // Groups may change project; the backend re-homes their nested groups and sessions with them.
        if (isInSubtree(p.id, target)) return;
        void moveNode("group", p.id, target.projectId, target.id, null, Date.now());
      }
      return;
    }
    // top/bottom: reorder among sibling groups
    const siblings = groups
      .filter(
        (g) =>
          g.projectId === target.projectId &&
          (g.parentGroupId ?? null) === (target.parentGroupId ?? null),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const order = sortBetween(siblings, target.id, zone === "top" ? "before" : "after");
    if (p.kind === "group") {
      if (isInSubtree(p.id, target)) return;
      void moveNode("group", p.id, target.projectId, target.parentGroupId ?? null, null, order);
    } else {
      const gid = target.parentGroupId ?? null;
      if (gid === null && !canAcceptDirectSession(target.projectId, p.id)) return;
      void moveNode(
        "session", p.id, target.projectId, gid, null, order,
      );
    }
  };
  const dropOnProject = (target: Project) => (e: React.DragEvent) => {
    const projectId = target.id;
    e.preventDefault();
    e.stopPropagation();
    const zone = dragOver?.id === projectId ? dragOver.zone : "center";
    setDragOver(null);
    const p = readPayload(e);
    if (!p) return;
    if (projectsOnly && p.kind !== "project") return;

    if (p.kind === "project") {
      // The halves order the project among its own kind; the center moves it into the row's collection,
      // which a loose row answers by taking it out. Both are no-ops on itself and across kinds.
      if (zone !== "center") {
        if (p.id === projectId || !sameProjectKind(p.id, projectId)) return;
        const virtual = isVirtualProject(target);
        const siblings = projects
          .filter((q) => isVirtualProject(q) === virtual)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const order = sortBetween(siblings, projectId, zone === "top" ? "before" : "after");
        void moveNode("project", p.id, null, null, null, order);
        return;
      }
      const move = resolveProjectDrop(p, target, projects);
      // Failed moves recover the backend tree and retain a visible error.
      if (move) void setProjectCollection(move.projectId, move.collectionId).catch(() => {});
      return;
    }

    if (p.kind === "session") {
      if (!allowsDirectSessions(target)) return;
      const order = sessionDropOrder(projectId, null, p.ids?.length ?? 1);
      if (p.ids && p.ids.length >= 2) {
        void moveMany(p.ids, projectId, null, null, order);
      } else {
        void moveNode("session", p.id, projectId, null, null, order ?? Date.now());
      }
    } else {
      void moveNode("group", p.id, projectId, null, null, Date.now());
    }
  };
  const dropOnSession = (target: Session) => (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const zone = dragOver?.id === target.id ? dragOver.zone : "center";
    setDragOver(null);
    const p = readPayload(e);
    if (!p) return;
    if (projectsOnly && p.kind !== "project") return;

    // Batch drop nests under the target at center or joins its level at an edge. Exclude the target and any session
    // whose descendant is the target to prevent self-moves or cycles.
    if (p.ids && p.ids.length >= 2) {
      const parent = zone === "center" ? target.id : target.parentSessionId ?? null;
      const targetGroup = target.groupId ?? null;
      const ids = p.ids.filter(
        (id) =>
          id !== target.id &&
          !isSessionInSubtree(id, target) &&
          (parent !== null || targetGroup !== null || canAcceptDirectSession(target.projectId, id)),
      );
      if (ids.length === 0) return;
      void moveMany(ids, target.projectId, targetGroup, parent);
      return;
    }

    if (p.kind === "worktree") {
      const wtZone = dragOver?.id === target.id ? dragOver.zone : calcZone(e, false);
      if (wtZone === "center" || sortByActivity || !p.worktreePath) return;
      if (
        p.projectId !== target.projectId ||
        (p.groupId ?? null) !== (target.groupId ?? null) ||
        (p.parentSessionId ?? null) !== (target.parentSessionId ?? null)
      ) {
        return;
      }
      applyWorktreeReorder(
        {
          projectId: target.projectId,
          groupId: target.groupId ?? null,
          parentSessionId: target.parentSessionId ?? null,
        },
        p.worktreePath,
        { kind: "item", itemKind: "session", id: target.id },
        wtZone === "top" ? "before" : "after",
      );
      return;
    }

    if (p.kind !== "session") return;
    if (p.id === target.id) return;

    if (zone === "center") {
      if (isSessionInSubtree(p.id, target)) return;
      void moveNode(
        "session", p.id, target.projectId, target.groupId ?? null, target.id, Date.now(),
      );
      return;
    }
    // top/bottom: reorder among siblings of target
    if (!target.groupId && !target.parentSessionId && !canAcceptDirectSession(target.projectId, p.id)) {
      return;
    }
    const siblings = sessions
      .filter(
        (s) =>
          s.projectId === target.projectId &&
          (s.groupId ?? null) === (target.groupId ?? null) &&
          (s.parentSessionId ?? null) === (target.parentSessionId ?? null),
      )
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const order = sortBetween(siblings, target.id, zone === "top" ? "before" : "after");
    void moveNode(
      "session", p.id, target.projectId, target.groupId ?? null,
      target.parentSessionId ?? null, order,
    );
  };

  // A worktree row stands for its container: dropping sessions on its center moves them into that container,
  // while dragging a worktree row (or dropping onto its top/bottom edge) reorders siblings (#190).
  type WorktreeRow = Extract<TreeRow, { kind: "worktree" }>;
  const allowWorktreeDrop = (e: React.DragEvent, id: string) => {
    if (hasProjectDrag(e.dataTransfer.types)) return;
    const isWorktreeDrag = draggedKind.current === "worktree";
    const zone: DragZone = isWorktreeDrag
      ? calcZone(e, false)
      : sortByActivity
        ? "center"
        : calcZone(e, true);
    if (!isDropZoneAllowed(zone, sortByActivity)) {
      e.stopPropagation();
      e.dataTransfer.dropEffect = "none";
      setDragOver((prev) => (prev?.id === id ? null : prev));
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    setDragOver((prev) => (prev?.id === id && prev.zone === zone ? prev : { id, zone }));
  };
  const dropOnWorktree = (target: WorktreeRow) => (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const zone = dragOver?.id === target.id ? dragOver.zone : "center";
    setDragOver(null);
    const p = readPayload(e);
    if (!p) return;
    if (p.kind === "worktree") {
      const wtZone = dragOver?.id === target.id ? dragOver.zone : calcZone(e, false);
      if (wtZone === "center" || sortByActivity || !p.worktreePath) return;
      if (
        p.projectId !== target.projectId ||
        (p.groupId ?? null) !== target.groupId ||
        (p.parentSessionId ?? null) !== target.parentSessionId
      ) {
        return;
      }
      applyWorktreeReorder(
        { projectId: target.projectId, groupId: target.groupId, parentSessionId: target.parentSessionId },
        p.worktreePath,
        { kind: "worktree", path: target.path },
        wtZone === "top" ? "before" : "after",
      );
      return;
    }
    if (zone !== "center" && !sortByActivity && (p.kind === "session" || p.kind === "group")) {
      // Reordering a plain session or group above/below a worktree node anchors to the worktree's first/last member.
      if (p.kind === "session") {
        const siblings = sessions
          .filter(
            (s) =>
              s.projectId === target.projectId &&
              (s.groupId ?? null) === target.groupId &&
              (s.parentSessionId ?? null) === target.parentSessionId,
          )
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const wtKey = normalizeWorktreePath(target.path);
        const wtMembers = siblings.filter((s) => normalizeWorktreePath(sessionGroupWt.get(s.id)) === wtKey);
        const anchor = zone === "top" ? wtMembers[0] : wtMembers[wtMembers.length - 1];
        if (anchor && anchor.id !== p.id) {
          const order = sortBetween(siblings, anchor.id, zone === "top" ? "before" : "after");
          if (target.groupId !== null || target.parentSessionId !== null || canAcceptDirectSession(target.projectId, p.id)) {
            void moveNode("session", p.id, target.projectId, target.groupId, target.parentSessionId, order);
            return;
          }
        }
      } else if (p.kind === "group" && target.parentSessionId === null) {
        const siblings = groups
          .filter((g) => g.projectId === target.projectId && (g.parentGroupId ?? null) === target.groupId)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const wtKey = normalizeWorktreePath(target.path);
        const wtMembers = siblings.filter((g) => normalizeWorktreePath(g.worktreePath) === wtKey);
        const anchor = zone === "top" ? wtMembers[0] : wtMembers[wtMembers.length - 1];
        if (anchor && anchor.id !== p.id && !isInSubtree(p.id, anchor)) {
          const order = sortBetween(siblings, anchor.id, zone === "top" ? "before" : "after");
          void moveNode("group", p.id, target.projectId, target.groupId, null, order);
          return;
        }
      }
    }
    if (p.kind !== "session") return;
    const parent = target.parentSessionId ? sessionsById.get(target.parentSessionId) : undefined;
    // Never nest a session under itself or its own descendant.
    const allowed = (id: string) =>
      (!parent || (id !== parent.id && !isSessionInSubtree(id, parent))) &&
      (target.groupId !== null || target.parentSessionId !== null || canAcceptDirectSession(target.projectId, id));
    if (p.ids && p.ids.length >= 2) {
      const ids = p.ids.filter(allowed);
      if (ids.length > 0) void moveMany(ids, target.projectId, target.groupId, target.parentSessionId);
      return;
    }
    if (!allowed(p.id)) return;
    void moveNode(
      "session", p.id, target.projectId, target.groupId, target.parentSessionId, Date.now(),
    );
  };

  const dragStyle = (id: string): React.CSSProperties | undefined => {
    if (!dragOver || dragOver.id !== id) return undefined;
    if (dragOver.zone === "center") {
      return { background: "var(--accent-soft)", outline: "1px solid var(--accent)", outlineOffset: -1 };
    }
    const line = "2px solid var(--accent)";
    if (dragOver.zone === "top") return { borderTop: line };
    return { borderBottom: line };
  };

  // Give SessionRow stable useCallback identities while reading current logic through cbRef. Session switches then
  // do not force memoized rows to rerender merely because callbacks were recreated.
  const cb = {
    handleClick,
    ctx,
    dropOnSession,
    allowDrop,
    onDragStart,
    setDragOver,
    preventModifierSelect,
    toggleSessionCollapsed,
    filtering,
    h,
  };
  const cbRef = useRef(cb);
  cbRef.current = cb;
  const sOnClick = useCallback(
    (node: SelNode, e: React.MouseEvent, isSession: boolean) =>
      cbRef.current.handleClick(node, e, isSession),
    [],
  );
  const sOnContext = useCallback(
    (ref: TreeNodeRef, e: React.MouseEvent) => cbRef.current.ctx(ref)(e),
    [],
  );
  const sOnToggleSession = useCallback((id: string) => {
    if (!cbRef.current.filtering) cbRef.current.toggleSessionCollapsed(id);
  }, []);
  const sOnDragStart = useCallback(
    (payload: DragPayload, e: React.DragEvent) => cbRef.current.onDragStart(payload)(e),
    [],
  );
  const sOnDragOver = useCallback(
    (id: string, e: React.DragEvent) => cbRef.current.allowDrop(e, id, true),
    [],
  );
  const sOnDragLeave = useCallback(
    (id: string) => cbRef.current.setDragOver((d) => (d?.id === id ? null : d)),
    [],
  );
  const sOnDropSession = useCallback(
    (target: Session, e: React.DragEvent) => cbRef.current.dropOnSession(target)(e),
    [],
  );
  const sOnMouseDown = useCallback(
    (e: React.MouseEvent) => cbRef.current.preventModifierSelect(e),
    [],
  );
  const sOnAddSession = useCallback(
    (ref: TreeNodeRef, e: React.MouseEvent) =>
      cbRef.current.h.onAddSession(ref, e.clientX, e.clientY),
    [],
  );
  const sSetRenameVal = useCallback((v: string) => cbRef.current.h.setRenameVal(v), []);
  // Rows in the runtime lists open their session and leave the tree selection alone.
  const sOnLiveClick = useCallback((node: SelNode, e: React.MouseEvent) => {
    useTermStore.getState().openSession(node.id, e.altKey ? { newTab: true } : undefined);
  }, []);
  const sOnNoDrag = useCallback((_id: string, _e: React.DragEvent) => {}, []);
  const sOnNoDrop = useCallback((_target: Session, e: React.DragEvent) => e.preventDefault(), []);
  const sCommitRename = useCallback(() => cbRef.current.h.commitRename(), []);
  const sCancelRename = useCallback(() => cbRef.current.h.cancelRename(), []);

  // Inline rename input shared by all node types.
  const renameInput = (
    <input
      ref={ctrlCharGuard}
      className={"rename-input" + (renameError ? " invalid" : "")}
      autoFocus
      value={renameVal}
      aria-invalid={renameError ? true : undefined}
      title={renameError ?? undefined}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setRenameVal(stripControlChars(e.target.value))}
      onKeyDown={(e) => {
        if (isImeComposing(e)) return;
        if (e.key === "Enter") commitRename();
        if (e.key === "Escape") cancelRename();
      }}
      onBlur={() => commitRename(true)}
    />
  );

  // Hover create controls: session/group for projects and groups, child session for sessions.
  const metaButtons = (ref: TreeNodeRef, canAddGroup: boolean, collection = false) => (
    <span className="meta">
      <span
        className="add"
        title={collection ? t("common.create") : ref.kind === "session" ? t("tree.newChildSession") : t("tree.newSession")}
        onClick={(e) => {
          e.stopPropagation();
          onAddSession(ref, e.clientX, e.clientY);
        }}
      >
        <Icons.plus size={14} />
      </span>
      {canAddGroup && (
        <a
          className="add"
          href={newGroupDialogUrl(ref.projectId, ref.kind === "group" ? ref.id : null)}
          title={t("tree.newGroup")}
          onClick={(e) => {
            e.stopPropagation();
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            onAddGroup(ref);
          }}
        >
          <Icons.newGroup size={14} />
        </a>
      )}
    </span>
  );

  // Render one flattened row by kind, centralizing JSX formerly spread across three recursive render paths.
  const showMoreSessions = ({ containerId, visibleCount }: Extract<TreeRow, { kind: "showMore" }>) => {
    setSessionLimits((limits) => ({ ...limits, [containerId]: visibleCount + SESSION_PAGE_SIZE }));
  };

  const renderRow = (row: TreeRow): React.ReactNode => {
    switch (row.kind) {
      case "section":
        return <div className="tree-section">{t("tree.otherProjects")}</div>;
      case "project": {
        const p = row.project;
        const renaming = renamingId === p.id;
        const fixed = systemSection(p.id);
        const virtual = isVirtualProject(p);
        const colPath = virtual && !fixed ? resolveCollectionPath(projects, p) : null;
        const iconTitle = fixed
          ? systemHint(t, fixed)
          : virtual
            ? colPath
              ? colPath.inherited
                ? `${colPath.path} (${t("collection.inheritedFrom", colPath.source.name)})`
                : colPath.path
              : t("collection.tag")
            : p.rootPath;
        const name = projectDisplayName(t, p);
        const ref: TreeNodeRef = {
          kind: "project",
          id: p.id,
          name,
          projectId: p.id,
          groupId: null,
        };
        const isSelectedRow = projectsOnly
          ? (activePluginGitCwd
              ? !virtual && normalizeFilePath(projectRoot(p)) === normalizeFilePath(activePluginGitCwd)
              : selectedIds.has(p.id))
          : selectedIds.has(p.id);
        return (
          <div
            className={
              "row project" + (virtual ? " collection" : "") + (fixed ? " system" : "") +
              (isSelectedRow ? " sel" : "") +
              (contextId === p.id ? " context" : "")
            }
            style={{ paddingLeft: 6 + row.indent * 13, ...dragStyle(p.id) }}
            draggable={!renaming && !isShareSurface && !fixed}
            onDragStart={onDragStart({ kind: "project", id: p.id, projectId: p.id })}
            onDragEnd={() => {
              draggedProject.current = null;
              draggedKind.current = null;
              setDragOver(null);
            }}
            onDragOver={(e) => {
              if (hasProjectDrag(e.dataTransfer.types)) {
                allowProjectRowDrag(e, p.id);
                return;
              }
              if (projectsOnly) return;
              if (draggedKind.current === "session" && !allowsDirectSessions(p)) {
                e.stopPropagation();
                e.dataTransfer.dropEffect = "none";
                setDragOver((prev) => (prev?.id === p.id ? null : prev));
                return;
              }
              allowDrop(e, p.id, true);
            }}
            onDragLeave={() => setDragOver((d) => (d?.id === p.id ? null : d))}
            onDrop={dropOnProject(p)}
            onMouseDown={preventModifierSelect}
            onClick={(e) => handleClick({ id: p.id, kind: "project" }, e, false)}
            onContextMenu={ctx(ref)}
          >
            {projectsOnly && !filesMode && !virtual ? (
              <span className="tw leaf" />
            ) : (
              <span
                className="tw"
                onClick={(e) => {
                  e.stopPropagation();
                  if (filesMode && !virtual) {
                    const r = projectRoot(p);
                    if (r) toggleFileDir(r);
                  } else if (!filtering) {
                    toggleNodeCollapsed("project", p.id, p.collapsed);
                  }
                }}
              >
                <Chevron open={row.expanded} />
              </span>
            )}
            {/* A collection has no folder behind it, so it carries its own icon and hover label. */}
            <span
              className="ic"
              style={{ color: "var(--text-dim)" }}
              title={iconTitle}
            >
              {fixed ? <SystemCollectionIcon section={fixed} />
                : virtual ? <Icons.collection size={17} /> : <Icons.project size={17} />}
            </span>
            {renaming ? (
              renameInput
            ) : (
              <>
                <NodeMarkBadge mark={p.mark} />
                <span className="nm">{name}</span>
              </>
            )}
            {projectsOnly
              ? (virtual ? metaButtons(ref, false, true) : null)
              : metaButtons(ref, true, virtual && p.id !== SYSTEM_TASKS && p.id !== SYSTEM_CHAT)}
          </div>
        );
      }
      case "group": {
        const g = row.group;
        const renaming = renamingId === g.id;
        const boundProject = g.boundProjectId
          ? rawProjects.find((p) => p.id === g.boundProjectId && !isVirtualProject(p))
          : undefined;
        const ref: TreeNodeRef = {
          kind: "group",
          id: g.id,
          name: g.name,
          projectId: g.projectId,
          groupId: g.parentGroupId ?? null,
        };
        return (
          <div
            className={
              "row group" +
              (selectedIds.has(g.id) ? " sel" : "") +
              (contextId === g.id ? " context" : "")
            }
            style={{ paddingLeft: 6 + row.depth * 13, ...dragStyle(g.id) }}
            draggable={!renaming}
            onDragStart={onDragStart({ kind: "group", id: g.id, projectId: g.projectId })}
            onDragOver={(e) => allowDrop(e, g.id, true)}
            onDragLeave={() => setDragOver((d) => (d?.id === g.id ? null : d))}
            onDrop={dropOnGroup(g)}
            onMouseDown={preventModifierSelect}
            onClick={(e) => handleClick({ id: g.id, kind: "group" }, e, false)}
            onContextMenu={ctx(ref)}
          >
            <span
              className="tw"
              onClick={(e) => {
                e.stopPropagation();
                if (!filtering) toggleNodeCollapsed("group", g.id, g.collapsed);
              }}
            >
              <Chevron open={row.expanded} />
            </span>
            <span className="ic" style={{ color: "var(--text-dim)" }}>
              {row.expanded ? <Icons.folderOpen size={17} /> : <Icons.folder size={17} />}
              {/* Worktree badge: at the bottom right of the folder icon, carried by .ic which is already
                  position:relative. It matches the session icon badge, follows the light/dark theme,
                  takes no inline width and does not cover the group name. */}
              {g.worktreePath && <GroupWorktreeBadge path={g.worktreePath} />}
              {!g.worktreePath && boundProject && <GroupProjectBadge project={boundProject} />}
            </span>
            {renaming ? (
              renameInput
            ) : (
              <>
                <NodeMarkBadge mark={g.mark} />
                <span className="nm">{g.name}</span>
              </>
            )}
            {metaButtons(ref, true)}
          </div>
        );
      }
      case "live": {
        // Fixed runtime list: no selection, menu, rename or drop. Clicking toggles it like a collection.
        const toggle = () => {
          if (!filter) setWtNodeCollapsed(row.id, row.expanded);
        };
        return (
          <div
            className="row project collection system live"
            style={{ paddingLeft: 6 }}
            onMouseDown={preventModifierSelect}
            onClick={toggle}
            onContextMenu={(e) => e.preventDefault()}
          >
            <span className="tw">
              <Chevron open={row.expanded} />
            </span>
            <span className="ic" title={systemHint(t, row.section)}>
              <SystemCollectionIcon section={row.section} />
            </span>
            <span className="nm">{projectDisplayName(t, { id: row.id, name: "" })}</span>
            {row.section === "terminals" && !isShareSurface && (
              <span className="meta">
                <span
                  className="add"
                  title={t("tab.newTerminal")}
                  onClick={(e) => {
                    e.stopPropagation();
                    void newScratchTab();
                  }}
                >
                  <Icons.plus size={14} />
                </span>
              </span>
            )}
            {row.count > 0 && <span className="live-count">{row.count}</span>}
          </div>
        );
      }
      case "liveSession": {
        // A persistent session's own row lives in its project and is renamed there. A draft lives only in
        // center tabs, so its Terminals row is where it is renamed; the Agents row repeats it without an editor.
        const s = row.session;
        const persistent = sessionsById.has(s.id);
        const renaming = !persistent && row.section === "terminals" && renamingId === s.id;
        return (
          <SessionRow
            session={s}
            rootPath={projects.find((pr) => pr.id === s.projectId)?.rootPath ?? null}
            depth={1}
            hasKids={false}
            expanded={false}
            context={contextId === s.id}
            renaming={renaming}
            renameVal={renaming ? renameVal : undefined}
            draggable={false}
            onRowClick={sOnLiveClick}
            onRowContext={sOnContext}
            onToggle={sOnToggleSession}
            onDragStartRow={sOnDragStart}
            onDragOverRow={sOnNoDrag}
            onDragLeaveRow={sOnDragLeave}
            onDropRow={sOnNoDrop}
            onMouseDownRow={sOnMouseDown}
            onAddSession={sOnAddSession}
            setRenameVal={sSetRenameVal}
            commitRename={sCommitRename}
            cancelRename={sCancelRename}
            hideAdd
          />
        );
      }
      case "worktree": {
        // Display-only level: no selection or rename, but offers direct session creation and worktree actions.
        const wtRef: WorktreeNodeRef = {
          kind: "worktree",
          id: row.id,
          path: row.path,
          name: row.name,
          projectId: row.projectId,
          groupId: row.groupId,
          parentSessionId: row.parentSessionId,
        };
        const toggle = () => {
          if (!filtering) setWtNodeCollapsed(row.id, row.expanded);
        };
        return (
          <div
            className={"row worktree" + (contextId === row.id ? " context" : "")}
            style={{ paddingLeft: 6 + row.depth * 13, ...dragStyle(row.id) }}
            draggable={!isShareSurface && !sortByActivity}
            onDragStart={onDragStart({
              kind: "worktree",
              id: row.id,
              projectId: row.projectId,
              groupId: row.groupId,
              parentSessionId: row.parentSessionId,
              worktreePath: row.path,
            })}
            onDragEnd={() => {
              draggedKind.current = null;
              setDragOver(null);
            }}
            onDragOver={(e) => allowWorktreeDrop(e, row.id)}
            onDragLeave={() => setDragOver((d) => (d?.id === row.id ? null : d))}
            onDrop={dropOnWorktree(row)}
            onMouseDown={preventModifierSelect}
            onClick={toggle}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isShareSurface) h.onWorktreeContext?.(wtRef, e.clientX, e.clientY);
            }}
          >
            <span className="tw">
              <Chevron open={row.expanded} />
            </span>
            <span className="ic" style={{ color: "var(--text-dim)" }}>
              <Icons.branch size={16} />
            </span>
            <WorktreeRowLabel path={row.path} name={row.name} />
            {!isShareSurface && h.onAddInWorktree && (
              <span className="meta">
                <span
                  className="add"
                  title={t("tree.newSession")}
                  onClick={(e) => {
                    e.stopPropagation();
                    h.onAddInWorktree?.(wtRef, e.clientX, e.clientY);
                  }}
                >
                  <Icons.plus size={14} />
                </span>
              </span>
            )}
          </div>
        );
      }
      case "showMore":
        return (
          <button
            type="button"
            className="row tree-show-more"
            style={{ paddingLeft: 6 + row.depth * 13 }}
            onClick={() => showMoreSessions(row)}
            tabIndex={-1}
          >
            <span className="tw leaf" aria-hidden="true" />
            <span className="ic" aria-hidden="true" />
            <span className="nm">{t("tree.showMoreSessions")}</span>
          </button>
        );
      case "fileStatus": {
        return (
          <div
            className="row file-status"
            style={{ paddingLeft: 18 + row.depth * 13 }}
            onClick={() => {
              if (row.error) void loadFileDir(row.dirPath);
            }}
          >
            <span className="nm" style={row.error ? { color: "var(--red)" } : undefined}>
              {row.error || t("common.loading")}
            </span>
          </div>
        );
      }
      case "fileEntry": {
        const iconSpec = fileIcon(row.name, row.isDir, row.expanded);
        const IconComp = lookupIcon(iconSpec.icon, row.isDir ? Icons.folder : Icons.file);
        const isFilteredPath =
          Boolean(activePluginPathFilter) &&
          (pluginId === "explorer"
            ? normalizeFilePath(activePluginPathFilter) === normalizeFilePath(row.path)
            : activePluginPathFilter === row.relPath &&
              normalizeFilePath(activePluginGitCwd) === normalizeFilePath(row.projectRoot));
        const isSel = selectedFilePath === row.path || isFilteredPath;
        const canFilterHistory = pluginId === "rebased" || pluginId === "vlx-audit";
        return (
          <div
            className={
              "row file-entry" +
              (isSel ? " sel" : "") +
              (row.dimmed ? " dimmed" : "")
            }
            style={{ paddingLeft: 6 + row.depth * 13 }}
            title={row.path}
            onMouseDown={preventModifierSelect}
            onClick={() => {
              setSelectedFilePath(row.path);
              if (row.isDir) {
                toggleFileDir(row.path);
                if (pluginId === "explorer") {
                  pluginNavigate(
                    pluginUrl("explorer", "files", {
                      explorer: "files",
                      explorerPath: row.path,
                      git: row.projectRoot,
                    }),
                  );
                }
              } else if (effectiveFileOpenMode !== "double-click") {
                clearPluginSearchParams();
                openDocTab(row.path);
              }
            }}
            onDoubleClick={() => {
              if (!row.isDir && effectiveFileOpenMode === "double-click") {
                setSelectedFilePath(row.path);
                clearPluginSearchParams();
                openDocTab(row.path);
              }
            }}
          >
            {row.isDir ? (
              <span
                className="tw"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFileDir(row.path);
                }}
              >
                <Chevron open={row.expanded} />
              </span>
            ) : (
              <span className="tw leaf" />
            )}
            <span className="ic" style={{ color: iconSpec.color }}>
              <IconComp size={16} />
            </span>
            <span className="nm">{row.name}</span>
            {canFilterHistory && (
              <span className={"meta" + (isFilteredPath ? " visible" : "")}>
                <span
                  className={"add" + (isFilteredPath ? " on" : "")}
                  title={t("git.committed")}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (pluginId === "rebased") {
                      pluginNavigate(
                        pluginUrl("rebased", undefined, {
                          git: row.projectRoot,
                          gitView: "log",
                          gitHistoryPath: isFilteredPath ? null : row.relPath,
                          gitCommit: null,
                          gitFile: null,
                        }),
                      );
                    } else if (pluginId === "vlx-audit") {
                      pluginNavigate(
                        pluginUrl("vlx-audit", "log", {
                          git: row.projectRoot,
                          auditPath: isFilteredPath ? null : row.relPath,
                        }),
                      );
                    }
                  }}
                >
                  <Icons.clock size={14} />
                </span>
              </span>
            )}
            {row.gitBadge && (
              <span className={`file-git-badge st-${row.gitBadge.toLowerCase()}`}>
                {row.gitBadge}
              </span>
            )}
          </div>
        );
      }
      case "session": {
        // Session rows, including temporary terminals and split children, use memoized SessionRow with isolated
        // high-frequency subscriptions and stable callbacks.
        const s = row.session;
        const renaming = renamingId === s.id;
        const project = projects.find((pr) => pr.id === s.projectId);
        const subtitle = section === "tasks" || section === "chat"
          ? (s.groupId && groupsById.get(s.groupId)?.name) || ""
          : project ? projectDisplayName(t, project) : "";
        return (
          <SessionRow
            session={s}
            rootPath={project?.rootPath ?? null}
            depth={row.depth}
            projectLabel={chronological ? subtitle : undefined}
            hideAdd={chronological}
            hasKids={row.hasKids}
            expanded={row.expanded}
            context={contextId === s.id}
            renaming={renaming}
            renameVal={renaming ? renameVal : undefined}
            draggable={!renaming}
            dragHighlight={dragStyle(s.id)}
            onRowClick={sOnClick}
            onRowContext={sOnContext}
            onToggle={sOnToggleSession}
            onDragStartRow={sOnDragStart}
            onDragOverRow={sOnDragOver}
            onDragLeaveRow={sOnDragLeave}
            onDropRow={sOnDropSession}
            onMouseDownRow={sOnMouseDown}
            onAddSession={sOnAddSession}
            setRenameVal={sSetRenameVal}
            commitRename={sCommitRename}
            cancelRename={sCancelRename}
          />
        );
      }
    }
  };

  // Before the first tree load resolves the store is still empty, so rendering the empty state here would flash
  // "no projects yet" on every startup and read as a lost workspace. Keep the panel blank until data arrives.
  if (!treeLoaded) {
    return (
      <div className="tree">
        {showLoadingHint && (
          <div
            style={{
              padding: "12px",
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: "var(--ui-fs-sm)",
              color: "var(--text-faint)",
            }}
          >
            <span className="spin" style={{ display: "inline-flex" }}>
              <Icons.restart size={14} />
            </span>
            {t("common.loading")}
          </div>
        )}
      </div>
    );
  }

  // Tasks and Chats hold one session type each; when empty they offer a new session of that type.
  if (fixedLayout && !filtering && rows.length === 0 && (section === "tasks" || section === "chat")) {
    const root = section === "tasks" ? SYSTEM_TASKS : SYSTEM_CHAT;
    return (
      <div className="sidebar-section-empty">
        <div className="sidebar-section-empty-title">{t(section === "tasks" ? "sidebarSection.noTasks" : "sidebarSection.noChats")}</div>
        <div className="sidebar-section-empty-desc">{t(section === "tasks" ? "newSession.typeTaskHint" : "newSession.typeChatHint")}</div>
        <button
          className="empty-action primary sm block"
          onClick={(e) => onAddSession({ kind: "project", id: root, name: "", projectId: root, groupId: null }, e.clientX, e.clientY)}
        >
          <Icons.plus size={16} />
          {t(section === "tasks" ? "newSession.newTask" : "newSession.newChat")}
        </button>
        <a
          className="empty-action ghost"
          href={newGroupDialogUrl(root)}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onAddGroup({ kind: "project", id: root, name: "", projectId: root, groupId: null });
          }}
        >
          <Icons.newGroup size={16} />
          {t("tree.newGroup")}
        </a>
      </div>
    );
  }

  if (chronological && !filtering && !rows.length && projects.length) {
    return <div className="sidebar-section-empty">{t("bottombar.noSessions")}</div>;
  }

  // Show the three project entry points plus collection creation when there are no projects; draft terminals
  // appear only in center tabs.
  if (fixedLayout ? (section === "projects" || projectsOnly) && !filtering && rows.length === 0 : projects.length === 0) {
    return (
      <div
        style={{
          padding: "24px 16px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 12,
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-faint)", lineHeight: 1.8 }}>
          {t("tree.noProjectsPre")}
          <kbd className="hint-kbd">{formatCombo(openProjectCombo)}</kbd>
          {t("tree.noProjectsPost")}
        </div>
        <div className="project-empty-actions">
          <button className="empty-action primary" onClick={() => void importProject()}>
            <Icons.projectOpen size={16} />
            {t("tree.openProject")}
          </button>
          <button className="empty-action" onClick={() => setCreateProjectModalOpen(true)}>
            <Icons.projectPlus size={16} />
            {t("tree.createProject")}
          </button>
          <button className="empty-action" onClick={() => setCloneModalOpen(true)}>
            <Icons.projectClone size={16} />
            {t("tree.cloneProject")}
          </button>
          <a className="empty-action" href={collectionDialogUrl("create")} onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); onNewCollection();
          }}>
            <Icons.collection size={16} />
            {t("tree.newCollection")}
          </a>
        </div>
      </div>
    );
  }

  // Under filtering, empty rows means no visible project because temporary groups are excluded; show an empty hint.
  const showEmptyHint = filtering && rows.length === 0;

  // Tasks and Chats hide their own collection row, so the blank space below the rows stands in for it: right-click
  // opens the collection's menu and dropping a session or group there takes it out of its group.
  const typedRoot = sectionRoot === SYSTEM_TASKS || sectionRoot === SYSTEM_CHAT ? sectionRoot : null;
  const blankTarget = (e: React.SyntheticEvent) => !!typedRoot && e.target === e.currentTarget;
  const blankProps = typedRoot ? {
    onContextMenu: (e: React.MouseEvent) => {
      if (!blankTarget(e)) return;
      ctx({ kind: "project", id: typedRoot, name: "", projectId: typedRoot, groupId: null })(e);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!blankTarget(e) || hasProjectDrag(e.dataTransfer.types)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      setDragOver((prev) => (prev?.id === typedRoot ? prev : { id: typedRoot, zone: "center" }));
    },
    onDragLeave: (e: React.DragEvent) => {
      if (blankTarget(e)) setDragOver((d) => (d?.id === typedRoot ? null : d));
    },
    onDrop: (e: React.DragEvent) => {
      if (!blankTarget(e)) return;
      e.preventDefault();
      setDragOver(null);
      const p = readPayload(e);
      // Only items already in this section move here; sessions of another type keep their own collection.
      if (!p || p.kind === "project" || p.kind === "worktree" || p.projectId !== typedRoot) return;
      if (p.ids && p.ids.length >= 2) void moveMany(p.ids, typedRoot, null, null);
      else void moveNode(p.kind, p.id, typedRoot, null, null, Date.now());
    },
  } : {};

  return (
    <div
      ref={setParent}
      className={typedRoot && dragOver?.id === typedRoot ? "tree drop-root" : "tree"}
      // Addresses this container for the focusSidebar shortcut, which has no React handle on it.
      data-session-tree={active ? "active" : isPrimary ? "primary" : "secondary"}
      role="tree"
      // Views are user-named and shown in the pane header, so the name is already the label a
      // multi-view sidebar needs; no new string to translate.
      aria-label={view.name || undefined}
      tabIndex={0}
      aria-activedescendant={cursorIndex >= 0 ? rowDomId(rows[cursorIndex].id) : undefined}
      onKeyDown={onTreeKeyDown}
      onMouseDownCapture={onTreeMouseDown}
      onFocus={onTreeFocus}
      {...blankProps}
    >
      {showEmptyHint ? (
        <div style={{ padding: "12px", fontSize: "var(--ui-fs-sm)", color: "var(--text-faint)" }}>
          {statusFiltering && !filter ? t("tree.noAttention") : t("tree.noMatch")}
        </div>
      ) : (
        // Establish total scroll height for the tree and custom scrollbar. Position rows through layout `top`
        // instead of a compositor transform: WKWebView can retain stale hit-test coordinates for transformed
        // virtual rows after scrolling or tree updates, making hover/click land on a visually different row.
        <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
          {virtualizer.getVirtualItems().map((vi) => {
            const row = rows[vi.index];
            const nav = navRows[vi.index];
            const focusable = nav.focusable !== false;
            const ariaSelected =
              focusable &&
              (projectsOnly && row.kind === "project" && activePluginGitCwd
                ? !isVirtualProject(row.project) && projectRoot(row.project) === activePluginGitCwd
                : selectedIds.has(row.id));
            return (
              <div
                key={vi.key}
                data-index={vi.index}
                ref={virtualizer.measureElement}
                // The positioning wrapper carries the tree semantics because it is the one element
                // that exists per row for every row kind. The .row inside stays presentational.
                id={focusable ? rowDomId(row.id) : undefined}
                role={focusable ? "treeitem" : "presentation"}
                aria-level={focusable ? nav.depth + 1 : undefined}
                aria-expanded={focusable && nav.expandable ? nav.expanded : undefined}
                aria-selected={focusable ? ariaSelected : undefined}
                data-cursor={focusable && row.id === cursorId ? "true" : undefined}
                // A click puts the keyboard cursor on its row, so Enter after it acts on what was clicked
                // rather than on wherever the arrows last left off. Capture phase, because the chevron
                // stops its click from bubbling. Selection itself stays with the row's own handlers.
                onClickCapture={focusable ? () => setCursorId(row.id) : undefined}
                style={{
                  position: "absolute",
                  top: vi.start,
                  left: 0,
                  right: 0,
                }}
              >
                {renderRow(row)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
