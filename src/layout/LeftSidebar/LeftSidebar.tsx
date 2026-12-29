//! Vlinx-style sidebar containing the Workspace header, search, project tree, context menus, and dialogs.
//! Session actions and dialogs are shared with the center tab bar through ../sessionMenu. This component
//! retains tree-specific project/group menus, multiselection actions, inline rename, hover creation, and filtering.

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { ContextMenu, type MenuItem } from "../../components/ContextMenu";
import Icons from "../../components/Icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { useT } from "../../i18n";
import { env, platform } from "../../platform";
import { knowledgeUrl } from "../Knowledge/navigation";
import { securityUrl } from "../Security/navigation";
import { memoryNavigate, COLLECTIONS_CHANGED, COLLECTIONS_COLLAPSE, MemoryLink } from "../Memory/navigation";
import { SchedulerLink, schedulerNavigate, schedulerUrl } from "../Scheduler/navigation";
import { isShareSurface } from "../../ipc/shareBase";
import { explorerPluginUrl, isExplorerPluginActive } from "../../plugins/explorerLink";
import { PluginLink, pluginNavigate, pluginUrl } from "../../plugins/navigation";
import { isProjectsPluginSection, isProjectsSidebarMode, translatePluginKey, usePlugins } from "../../plugins/host";
import { PluginSidebarHeaderActions, PluginSidebarHost } from "../../plugins/PluginViews";
import { isPluginRailSection, pluginIdFromSection, supportsTimeline } from "./systemCollections";
import { knowledgeSelection } from "../Notebook/KnowledgeTreeRow";
import { showVaultAction } from "../Notebook/VaultActions";
import {
  type SidebarTreeView,
  useTermStore,
} from "../../store/termStore";
import { isWorktreeGone } from "../../hooks/useGitBranch";
import {
  collectionNameTaken,
  countByAgentState,
  isVirtualProject,
  projectRoot,
  resolveProjectPath,
  sessionRoot,
  supportsPlanExecute,
  worktreeGroup,
  type AgentState,
  type NodeKind,
  type Session,
  type SessionRuntime,
} from "../../types";
import { MARK_LABEL_KEYS, NODE_MARKS, normalizeMark } from "../../marks";
import { sessionMuteItem, sessionStatusItem, useSessionMenu } from "../sessionMenu";
import { GRID_MAX } from "../CenterPane/paneTree";
import { labelWithCombo } from "../../hooks/shortcutRegistry";
import {
  ProjectTree,
  type TreeHandlers,
  type TreeNodeRef,
  type WorktreeNodeRef,
} from "./ProjectTree";
import {
  collectSidebarViewIds,
  computeSidebarDividers,
  computeSidebarViewLayout,
  sidebarTabSection,
  type SidebarDividerInfo,
  type SidebarTreeTab,
  type SidebarViewRect,
} from "./sidebarTreeLayout";
import { CollectionDialog } from "./CollectionDialog";
import { GroupProjectDialog } from "./GroupProjectDialog";
import { collectionDialogUrl, navigateCollectionDialog, useCollectionDialog } from "./collectionNavigation";
import { moveToCollectionItem } from "./projectCollectionMenu";
import { setProjectCollection } from "../../store/projectCollections";
import { projectDialogUrl } from "../../remote/dialogNavigation";
import { groupProjectDialogUrl, navigateGroupProject, newGroupDialogUrl, useGroupProjectRoute } from "./groupNavigation";
import { newSessionHref, openNewSession, openNewSessionHere } from "../NewSession/navigation";
import { navigateSmartRename, smartRenameUrl } from "../SmartRename/navigation";
import {
  bindPlanExecuteUrl,
  navigateBindPlanExecute,
} from "../../components/planExecuteNavigation";
import { allowsDirectSessions, isSystemCollection, SYSTEM_CHAT, SYSTEM_PROJECTS, SYSTEM_TASKS, systemLabel, type RailSection } from "./systemCollections";
import { TreeSortMenu, TreeSortSection } from "./TreeSortMenu";

/** Collect all group IDs rooted at the given group, including nested subgroups. */
function collectGroupIds(
  rootId: string,
  groups: readonly { id: string; parentGroupId?: string | null }[],
): Set<string> {
  const result = new Set<string>([rootId]);
  let growing = true;
  while (growing) {
    growing = false;
    for (const g of groups) {
      if (!result.has(g.id) && g.parentGroupId && result.has(g.parentGroupId)) {
        result.add(g.id);
        growing = true;
      }
    }
  }
  return result;
}

/** Collect candidate agent sessions and renameable session IDs from selected sessions and groups. */
function collectSmartRenameTargets(
  nodes: readonly { kind: NodeKind; id: string }[],
  sessions: readonly Session[],
  groups: readonly { id: string; parentGroupId?: string | null }[],
): { totalAgent: number; renameableIds: string[] } {
  const seen = new Set<string>();
  const agentSessions: Session[] = [];
  const addSession = (s: Session) => {
    if (seen.has(s.id)) return;
    if (s.kind === "terminal" || s.kind === "browser") return;
    seen.add(s.id);
    agentSessions.push(s);
  };
  for (const node of nodes) {
    if (node.kind === "session") {
      const s = sessions.find((x) => x.id === node.id);
      if (s) addSession(s);
    } else if (node.kind === "group") {
      const groupIds = collectGroupIds(node.id, groups);
      for (const s of sessions) {
        if (s.groupId && groupIds.has(s.groupId)) addSession(s);
      }
    }
  }
  const renameableIds = agentSessions
    .filter((s) => !!s.agentSessionId || s.engine === "chat")
    .map((s) => s.id);
  return { totalAgent: agentSessions.length, renameableIds };
}
import { sectionNodes } from "./projectCollectionLayout";

// The knowledge-base tree; it brings the Markdown engine with it, so it loads on first use.
const KnowledgeNavigation = lazy(() =>
  import("../Notebook/KnowledgeNavigation").then((m) => ({ default: m.KnowledgeNavigation })),
);
const ArchiveNavigation = lazy(() => import("../Notebook/KnowledgeNavigation").then((module) => ({ default: module.ArchiveNavigation })));
const SchedulerSidebar = lazy(() =>
  import("../Scheduler/SchedulerSidebar").then((m) => ({ default: m.SchedulerSidebar })),
);

/** Status filters: working (pulsing green), attention (pulsing yellow), replied (magenta), and replied with
 * background work still running (pulsing cyan). */
const STATUS_FILTERS: {
  st: AgentState;
  color: string;
  pulse: boolean;
  labelKey: "tree.filterWorking" | "tree.filterAsking" | "tree.filterWaiting" | "tree.filterBackground";
}[] = [
  { st: "working", color: "var(--status-working)", pulse: true, labelKey: "tree.filterWorking" },
  { st: "asking", color: "var(--status-asking)", pulse: true, labelKey: "tree.filterAsking" },
  { st: "waiting", color: "var(--status-waiting)", pulse: false, labelKey: "tree.filterWaiting" },
  { st: "background", color: "var(--status-background)", pulse: false, labelKey: "tree.filterBackground" },
];

const EMPTY_EPHEMERAL_SESSIONS: Record<string, Session> = {};
const EMPTY_RUNTIMES: Record<string, SessionRuntime> = {};

/** Isolated filter button/dropdown subscribing to high-frequency runtime/notification changes. Agent updates
 * rerender only this control instead of LeftSidebar and its large ProjectTree, removing a major source of lag
 * during tab closure, switching, and typing. The dropdown holds a multi-select session-status section and an
 * independent single-select node-marker section. */
function TreeFilter({ view, section, chronological }: { view: SidebarTreeView; section: RailSection; chronological: boolean }) {
  const t = useT();
  const sessions = useTermStore((s) => s.sessions);
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  const groups = useTermStore((s) => s.groups);
  const projects = useTermStore((s) => s.projects);
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications);
  const dynamicStatusFilter = useTermStore((s) => s.dynamicStatusFilter);
  const setStatusFilter = useTermStore((s) => s.setSidebarTreeViewStatusFilter);
  const appendStatusMatches = useTermStore((s) => s.appendSidebarTreeViewStatusMatches);
  const setMarkFilter = useTermStore((s) => s.setSidebarTreeViewMarkFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const { statusFilter, markFilter } = view;

  // Scope filter counts to the active sidebar view (Projects, Terminals, Tasks, or Chat) so numbers match
  // the nodes shown in that view. Pass stable empty maps outside Terminals to avoid recomputing tree scoping
  // on high-frequency runtime ticks.
  const projectsOnly = Boolean(isProjectsPluginSection(section));
  const effectiveSection = projectsOnly ? "projects" : section;
  const liveEphemeral = effectiveSection === "terminals" ? ephemeralSessions : EMPTY_EPHEMERAL_SESSIONS;
  const liveRuntimes = effectiveSection === "terminals" ? runtimes : EMPTY_RUNTIMES;
  const scoped = useMemo(
    () => sectionNodes(effectiveSection, projects, groups, sessions, liveEphemeral, liveRuntimes),
    [effectiveSection, projects, groups, sessions, liveEphemeral, liveRuntimes],
  );

  // Per-state session counts for the active sidebar section.
  const statusCounts = useMemo(
    () => countByAgentState(scoped.sessions, runtimes, notifications),
    [scoped.sessions, runtimes, notifications],
  );

  // Marker counts span all three node kinds in this section, matching what the filter actually keeps visible.
  // Projects-only plugin views list projects and collections without sessions or groups.
  const markCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const nodes = projectsOnly ? scoped.projects : [...scoped.projects, ...scoped.groups, ...scoped.sessions];
    for (const node of nodes) {
      const m = normalizeMark(node.mark);
      if (m) counts[m] = (counts[m] ?? 0) + 1;
    }
    return counts;
  }, [projectsOnly, scoped.projects, scoped.groups, scoped.sessions]);

  const effectiveStatusFilter = projectsOnly ? null : statusFilter;
  const active = effectiveStatusFilter !== null || markFilter !== null;
  // The badge counts every active filter, status and marker alike, so it always matches the number of ticks in
  // the dropdown. The colored dot survives only for the one case it stays unambiguous: a lone status filter.
  const filterCount = (effectiveStatusFilter?.length ?? 0) + (markFilter ? 1 : 0);
  const selectedStatus = filterCount === 1 && effectiveStatusFilter?.length === 1
    ? STATUS_FILTERS.find((f) => f.st === effectiveStatusFilter[0])
    : null;

  // When enabled, runtime and unread changes add newly matching sessions to the retained snapshot. Existing
  // members keep the original stable-filter behavior and are never removed merely because their status changes.
  useEffect(() => {
    if (dynamicStatusFilter && statusFilter) appendStatusMatches(view.id);
  }, [
    appendStatusMatches,
    dynamicStatusFilter,
    notifications,
    runtimes,
    sessions,
    statusFilter,
    view.id,
  ]);

  return (
    <div className="filter-wrap">
      <Popover open={filterOpen} onOpenChange={setFilterOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={active ? "icon-btn sm on" : "icon-btn sm"}
            title={t("tree.filterStatus")}
            aria-label={t("tree.filterStatus")}
            aria-expanded={filterOpen}
            onClick={(event) => event.stopPropagation()}
          >
            <Icons.sliders size={16} />
            {/* A single status filter keeps its color dot; anything else shows how many filters are on. */}
            {selectedStatus ? (
              <span
                className={
                  "filter-badge dot" +
                  (selectedStatus.pulse ? " vlx-status-pulse" : "")
                }
                style={{
                  background: selectedStatus.color,
                }}
              />
            ) : filterCount > 0 ? (
              <span className="filter-badge">{filterCount}</span>
            ) : null}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={5}
          collisionPadding={8}
          className="filter-menu max-h-[calc(100dvh-16px)] w-[200px] overflow-y-auto p-1"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onClick={(event) => event.stopPropagation()}
        >
          {!projectsOnly && (
            <>
              <div className="filter-menu-title">{t("tree.filterStatusSection")}</div>
              {STATUS_FILTERS.map(({ st, color, pulse, labelKey }) => {
                const on = statusFilter?.includes(st) ?? false;
                return (
                  <button
                    key={st}
                    type="button"
                    className={on ? "filter-menu-item on" : "filter-menu-item"}
                    onClick={() => setStatusFilter(view.id, st)}
                  >
                    <span className="ck">{on && <Check className="size-3 text-primary" aria-hidden="true" />}</span>
                    <span
                      className={pulse ? "dot vlx-status-pulse" : "dot"}
                      style={{ background: color }}
                    />
                    <span className="lbl">{t(labelKey)}</span>
                    <span className="cnt">{statusCounts[st]}</span>
                  </button>
                );
              })}
              <Separator className="my-1" />
            </>
          )}
          <div className="filter-menu-title">{t("tree.filterMarkSection")}</div>
          {NODE_MARKS.map((m) => {
            const on = markFilter === m;
            return (
              <button
                key={m}
                type="button"
                className={on ? "filter-menu-item on" : "filter-menu-item"}
                onClick={() => {
                  setMarkFilter(view.id, m);
                  setFilterOpen(false);
                }}
              >
                <span className="ck">{on && <Check className="size-3 text-primary" aria-hidden="true" />}</span>
                <span className="mark-emoji">{m}</span>
                <span className="lbl">{t(MARK_LABEL_KEYS[m])}</span>
                <span className="cnt">{markCounts[m] ?? 0}</span>
              </button>
            );
          })}
          {!chronological && <>
            <Separator className="my-1" />
            <TreeSortSection />
          </>}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/** One independently filtered projection of the shared tree. Every pane can be split again. */
function SidebarTreePane({
  view,
  section,
  isPrimary,
  split,
  active,
  onActivate,
  onSplitDown,
  onClose,
  onNewCollection,
  treeHandlers,
}: {
  view: SidebarTreeView;
  section: RailSection;
  isPrimary: boolean;
  split: boolean;
  active: boolean;
  onActivate: () => void;
  onSplitDown: () => void;
  onClose: () => void;
  onNewCollection: () => void;
  treeHandlers: Omit<TreeHandlers, "view" | "isPrimary" | "active" | "onNewCollection">;
}) {
  const t = useT();
  const toggleChronological = useTermStore((s) => s.toggleSidebarChronological);
  const setTreeFilter = useTermStore((s) => s.setSidebarTreeViewFilter);
  const setStatusFilter = useTermStore((s) => s.setSidebarTreeViewStatusFilter);
  const refreshStatusMatches = useTermStore((s) => s.refreshSidebarTreeViewStatusMatches);
  const showHiddenProjectFiles = useTermStore((s) => s.showHiddenProjectFiles);
  const setShowHiddenProjectFiles = useTermStore((s) => s.setShowHiddenProjectFiles);
  // Mirror what the Dock badge counts, not just the session dots: when an unanswered spawn card is the
  // only thing left, the badge shows a number while the button that clears it stays hidden.
  const hasBadges = useTermStore(
    (s) => Object.keys(s.notifications).length + s.pendingSpawns.length > 0,
  );
  const clearAllBadges = useTermStore((s) => s.clearAllBadges);
  const treeWrapRef = useRef<HTMLDivElement>(null);
  // Sections are offered only with the fixed collections, so a stored Knowledge section is ignored without them.
  const fixedLayout = useTermStore((s) => s.projects.some((p) => p.id === SYSTEM_PROJECTS));
  const closeButton = split && !isPrimary && (
    <button
      className="icon-btn sm sidebar-tree-close"
      title={t("common.close")}
      aria-label={t("common.close")}
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <Icons.x size={15} />
    </button>
  );
  const splitButton = (
    <button
      className="icon-btn sm sidebar-tree-split"
      title={t("tree.viewSplitDown")}
      aria-label={t("tree.viewSplitDown")}
      onClick={(event) => {
        event.stopPropagation();
        onSplitDown();
      }}
    >
      <Icons.splitH size={16} />
    </button>
  );

  const plugins = usePlugins();
  const activePluginId = pluginIdFromSection(section);
  const activePlugin = activePluginId ? plugins.find((p) => p.id === activePluginId && p.enabled) ?? null : null;
  const activeSidebarMode = activePlugin?.ui?.rail?.sidebarMode ?? null;
  const activeFileOpenMode = activePlugin?.ui?.rail?.fileOpenMode ?? undefined;
  const projectsOnlyPlugin = Boolean(activePlugin && isProjectsSidebarMode(activeSidebarMode));
  const childMode: "sessions" | "files" | "none" =
    activeSidebarMode === "project-files"
      ? "files"
      : activeSidebarMode === "projects"
        ? "none"
        : "sessions";
  const canToggle = supportsTimeline(section, isShareSurface, childMode);
  const chronological = canToggle && !!view.chronological;
  if (fixedLayout && (section === "knowledge" || section === "archive" || section === "schedules" || (activePluginId && !projectsOnlyPlugin))) {
    return (
      <section
        className={"sidebar-tree-pane" + (split ? " split" : "") + (active ? " active" : "")}
        onMouseDown={onActivate}
      >
        <div className="sidebar-tree-body sidebar-knowledge-body">
          <Suspense fallback={null}>
            {section === "archive" ? (
              <ArchiveNavigation />
            ) : section === "schedules" ? (
              <SchedulerSidebar />
            ) : activePluginId ? (
              <PluginSidebarHost pluginId={activePluginId} />
            ) : (
              <KnowledgeNavigation heading={false} />
            )}
          </Suspense>
        </div>
        <div className="sidebar-tree-footer">
          {closeButton}
          {splitButton}
        </div>
      </section>
    );
  }

  return (
    <section
      className={
        "sidebar-tree-pane" +
        (split ? " split" : "") +
        (active ? " active" : "")
      }
      onMouseDown={onActivate}
    >
      <div className="searchbar sidebar-tree-search">
        <div className="box">
          <Icons.search size={15} />
          <input
            placeholder={t("tree.searchPlaceholder")}
            value={view.treeFilter}
            onChange={(event) => setTreeFilter(view.id, event.target.value)}
          />
          {view.treeFilter && (
            <button
              className="search-clear"
              title={t("tree.clearSearch")}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setTreeFilter(view.id, "")}
            >
              <Icons.x size={14} />
            </button>
          )}
        </div>
        {childMode === "files" && (
          <button
            type="button"
            className={
              "icon-btn sm sidebar-tree-show-hidden" +
              (showHiddenProjectFiles ? " on" : "")
            }
            title={showHiddenProjectFiles ? t("panel.hideHidden") : t("panel.showHidden")}
            aria-label={showHiddenProjectFiles ? t("panel.hideHidden") : t("panel.showHidden")}
            aria-pressed={showHiddenProjectFiles}
            onClick={(event) => {
              event.stopPropagation();
              setShowHiddenProjectFiles(!showHiddenProjectFiles);
            }}
          >
            {showHiddenProjectFiles ? <Icons.eye size={16} /> : <Icons.eyeOff size={16} />}
          </button>
        )}
        <TreeFilter view={view} section={section} chronological={chronological} />
        {closeButton}
      </div>
      <div ref={treeWrapRef} className="sidebar-tree-body">
        <ProjectTree
          view={view}
          section={section}
          childMode={childMode}
          fileOpenMode={activeFileOpenMode}
          showHiddenFiles={showHiddenProjectFiles}
          isPrimary={isPrimary}
          active={active}
          onNewCollection={onNewCollection}
          {...treeHandlers}
        />
        <TreeScrollbar wrapRef={treeWrapRef} />
      </div>
      <div className="sidebar-tree-footer">
        <div className="sidebar-tree-footer-left">
          {!chronological && <TreeSortMenu />}
          {canToggle && (
            <button
              type="button"
              className={"icon-btn sm" + (view.chronological ? " on" : "")}
              title={t("tree.chronological")}
              aria-label={t("tree.chronological")}
              aria-pressed={!!view.chronological}
              onClick={() => toggleChronological(view.id)}
            >
              <Icons.history size={16} />
            </button>
          )}
          {!projectsOnlyPlugin && hasBadges && (
            <button
              type="button"
              className="icon-btn sm sidebar-tree-clear-badges"
              title={t("tree.clearAllNotifications")}
              aria-label={t("tree.clearAllNotifications")}
              onClick={(event) => {
                event.stopPropagation();
                clearAllBadges();
              }}
            >
              <Icons.bellOff size={15} />
            </button>
          )}
        </div>
        {!projectsOnlyPlugin && (
          <button
            type="button"
            className={
              "icon-btn sm sidebar-tree-viewed-filter" +
              (view.statusFilter?.includes("waiting") ? " on" : "")
            }
            title={t("tree.filterWaiting")}
            aria-label={t("tree.filterWaiting")}
            aria-pressed={view.statusFilter?.includes("waiting") ?? false}
            onClick={(event) => {
              event.stopPropagation();
              setStatusFilter(view.id, "waiting");
            }}
          >
            <Icons.check size={15} />
          </button>
        )}
        {!projectsOnlyPlugin && (
          <button
            type="button"
            className="icon-btn sm sidebar-tree-refresh"
            title={t("tree.refreshStatusFilter")}
            aria-label={t("tree.refreshStatusFilter")}
            disabled={!view.statusFilter}
            onClick={(event) => {
              event.stopPropagation();
              refreshStatusMatches(view.id);
            }}
          >
            <Icons.restart size={16} />
          </button>
        )}
        {splitButton}
      </div>
    </section>
  );
}

const sidebarRectStyle = (rect: SidebarViewRect): React.CSSProperties => ({
  position: "absolute",
  left: `${rect.left}%`,
  top: `${rect.top}%`,
  width: `${rect.width}%`,
  height: `${rect.height}%`,
});

/** Draggable divider for one node in the recursive sidebar split tree. */
function SidebarTreeDivider({
  tabId,
  info,
  stageRef,
}: {
  tabId: string;
  info: SidebarDividerInfo;
  stageRef: React.RefObject<HTMLDivElement | null>;
}) {
  const t = useT();
  const resizeSplit = useTermStore((s) => s.resizeSidebarTreeSplit);
  const horizontal = info.dir === "horizontal";

  const startDrag = (event: React.MouseEvent) => {
    event.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const stageRect = stage.getBoundingClientRect();
    const parentPixels = horizontal
      ? (stageRect.width * info.parentRect.width) / 100
      : (stageRect.height * info.parentRect.height) / 100;
    if (parentPixels <= 0) return;
    const startPosition = horizontal ? event.clientX : event.clientY;
    const [first, second] = info.sizes;
    const divider = event.currentTarget as HTMLElement;
    const previousCursor = document.body.style.cursor;
    const previousUserSelect = document.body.style.userSelect;
    divider.classList.add("dragging");

    const move = (moveEvent: MouseEvent) => {
      const position = horizontal ? moveEvent.clientX : moveEvent.clientY;
      let delta = ((position - startPosition) / parentPixels) * 100;
      delta = Math.max(-(first - 10), Math.min(second - 10, delta));
      resizeSplit(tabId, info.paneId, [first + delta, second - delta]);
    };
    const stop = () => {
      divider.classList.remove("dragging");
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", stop);
      window.removeEventListener("blur", stop);
      document.body.style.cursor = previousCursor;
      document.body.style.userSelect = previousUserSelect;
    };
    document.body.style.cursor = horizontal ? "col-resize" : "row-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", stop);
    window.addEventListener("blur", stop);
  };

  const style: React.CSSProperties = horizontal
    ? {
        position: "absolute",
        left: `${info.leftPct}%`,
        top: `${info.topPct}%`,
        height: `${info.lengthPct}%`,
        transform: "translateX(-50%)",
      }
    : {
        position: "absolute",
        left: `${info.leftPct}%`,
        top: `${info.topPct}%`,
        width: `${info.lengthPct}%`,
        transform: "translateY(-50%)",
      };

  return (
    <div
      className={"sidebar-tree-divider " + (horizontal ? "horizontal" : "vertical")}
      role="separator"
      aria-orientation={horizontal ? "vertical" : "horizontal"}
      title={t("splitter.dragToResize")}
      style={style}
      onMouseDown={startDrag}
    />
  );
}

export function LeftSidebar() {
  const t = useT();
  const shortcutOverrides = useTermStore((s) => s.shortcutOverrides);
  const width = useTermStore((s) => s.leftWidth);
  const importProject = useTermStore((s) => s.importProject);
  const openProjectPath = useTermStore((s) => s.openProjectPath);
  const projects = useTermStore((s) => s.projects);
  const setCloneModalOpen = useTermStore((s) => s.setCloneModalOpen);
  const renameNode = useTermStore((s) => s.renameNode);
  const openSession = useTermStore((s) => s.openSession);
  const sidebarTreeViews = useTermStore((s) => s.sidebarTreeViews);
  const sidebarTreeTabs = useTermStore((s) => s.sidebarTreeTabs);
  const primaryViewId = useTermStore((s) => s.primarySidebarTreeViewId);
  const activeViewId = useTermStore((s) => s.activeSidebarTreeViewId);
  const splitTreeView = useTermStore((s) => s.splitSidebarTreeView);
  const deleteTreeView = useTermStore((s) => s.deleteSidebarTreeView);
  const setActiveTreeView = useTermStore((s) => s.setActiveSidebarTreeView);
  const legacyTreeFilter = useTermStore((s) => s.treeFilter);
  const legacyStatusFilter = useTermStore((s) => s.statusFilter);
  const legacyStatusFilterIds = useTermStore((s) => s.statusFilterIds);
  const legacyMarkFilter = useTermStore((s) => s.markFilter);
  const selection = useTermStore((s) => s.selection);
  const clearSelection = useTermStore((s) => s.clearSelection);
  const archiveMany = useTermStore((s) => s.archiveMany);
  const tileSessions = useTermStore((s) => s.tileSessions);
  const archiveGroup = useTermStore((s) => s.archiveGroup);
  const archiveCollection = useTermStore((s) => s.archiveCollection);
  const clearNodeWorktree = useTermStore((s) => s.clearNodeWorktree);
  const setGlobalSearchOpen = useTermStore((s) => s.setGlobalSearchOpen);

  // Keep shallow component mocks and pre-migration in-memory states renderable while the store initializes.
  const views: SidebarTreeView[] = sidebarTreeViews?.length
    ? sidebarTreeViews
    : [{
        id: "main",
        name: t("tree.viewMainName"),
        treeFilter: legacyTreeFilter ?? "",
        statusFilter: legacyStatusFilter ?? null,
        statusFilterIds: legacyStatusFilterIds ?? null,
        markFilter: legacyMarkFilter ?? null,
        collapsedOverrides: null,
      }];
  const effectivePrimaryViewId =
    views.some((view) => view.id === primaryViewId) ? primaryViewId : views[0].id;
  const effectiveActiveViewId =
    views.some((view) => view.id === activeViewId) ? activeViewId : effectivePrimaryViewId;
  const fixedLayout = projects.some((p) => p.id === SYSTEM_PROJECTS);
  const fallbackTabs: SidebarTreeTab[] = views.map((view) => ({
    id: `fallback-${view.id}`,
    root: { kind: "leaf", paneId: `fallback-pane-${view.id}`, viewId: view.id },
    activeViewId: view.id,
  }));
  const tabs = sidebarTreeTabs?.length ? sidebarTreeTabs : fallbackTabs;
  const activeTab = tabs.find((tab) =>
    collectSidebarViewIds(tab.root).includes(effectiveActiveViewId)) ??
    tabs.find((tab) => collectSidebarViewIds(tab.root).includes(effectivePrimaryViewId)) ??
    tabs[0];
  const activeLayout = useMemo(
    () => computeSidebarViewLayout(activeTab.root),
    [activeTab.root],
  );
  const activeDividers = useMemo(
    () => computeSidebarDividers(activeTab.root),
    [activeTab.root],
  );
  const activeTabHasSplits = activeTab.root.kind === "split";
  // The shown pane group belongs to one section; the header names it and offers what can be created in it.
  const section = sidebarTabSection(activeTab);
  const typedRoot = fixedLayout && section === "tasks" ? SYSTEM_TASKS : fixedLayout && section === "chat" ? SYSTEM_CHAT : null;
  const newSessionLabel = t(typedRoot === SYSTEM_TASKS ? "newSession.newTask" : typedRoot === SYSTEM_CHAT ? "newSession.newChat" : "tree.newSession");
  const knowledgeSection = fixedLayout && section === "knowledge";
  const archiveSection = fixedLayout && section === "archive";
  const schedulesSection = fixedLayout && section === "schedules";
  const pluginSectionId = fixedLayout && isPluginRailSection(section) ? pluginIdFromSection(section) : null;
  const pluginSection = Boolean(pluginSectionId);
  const pluginsList = usePlugins();
  const activePlugin = pluginSectionId ? pluginsList.find((p) => p.id === pluginSectionId) ?? null : null;
  const projectsPluginSection = Boolean(activePlugin && isProjectsSidebarMode(activePlugin.ui?.rail?.sidebarMode));
  const showProjectActions = !fixedLayout || section === "projects" || projectsPluginSection;
  const activePluginLabel = activePlugin
    ? (() => {
        const key = activePlugin.ui?.rail?.labelKey ?? "";
        if (!key) return activePlugin.name;
        const tr = translatePluginKey(activePlugin.id, key);
        return tr === key ? activePlugin.name : tr;
      })()
    : pluginSectionId ?? "";
  const treeStageRef = useRef<HTMLDivElement>(null);

  // Three draft sets route context menus and inline rename to temporary actions and in-memory renameScratch.
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  const browserTabs = useTermStore((s) => s.browserTabs);
  const docTabs = useTermStore((s) => s.docTabs);
  const renameScratch = useTermStore((s) => s.renameScratch);

  // Session action menu and dialogs shared with the tab bar through a common hook.
  const {
    newSessionItems,
    buildWorktreeAddItems,
    buildWorktreeItems,
    buildSessionItems,
    buildScratchItems,
    buildMoveToMany,
    buildKillProcessMany,
    buildGitItems,
    buildMarkItem,
    openDialog,
    dialogs,
  } = useSessionMenu({ groupNavigation: true });

  const [menu, setMenu] = useState<{
    node: TreeNodeRef | WorktreeNodeRef;
    viewId: string;
    x: number;
    y: number;
  } | null>(null);
  const [newSessionMenu, setNewSessionMenu] = useState<{
    items: MenuItem[];
    x: number;
    y: number;
  } | null>(null);
  // Inline rename state.
  const [renaming, setRenaming] = useState<{
    id: string;
    kind: NodeKind;
    viewId: string;
  } | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const collectionDialog = useCollectionDialog();
  const groupProjectRoute = useGroupProjectRoute();
  const treeMutationError = useTermStore(s => s.treeMutationError);
  const startRename = (node: TreeNodeRef) => {
    const viewId = menu?.viewId ?? effectiveActiveViewId;
    setRenaming({ id: node.id, kind: node.kind, viewId });
    setRenameVal(node.name);
  };
  // Strip control characters again at the final boundary. WKWebView may insert U+001C on edge-case
  // arrow input (see ProjectTree); never persist a name containing replacement boxes.
  const cleanRenameVal = renameVal.replace(/[\u0000-\u001F\u007F-\u009F]/g, "").trim();
  const renameError =
    renaming?.kind === "project" &&
    projects.some((p) => p.id === renaming.id && isVirtualProject(p)) &&
    collectionNameTaken(projects, cleanRenameVal, renaming.id)
      ? t("collection.duplicateName")
      : null;
  // A duplicate collection name keeps the input open on Enter so it can be corrected; leaving the field
  // discards the edit instead.
  const commitRename = (fromBlur?: boolean) => {
    if (renameError && !fromBlur) return;
    const name = renameError ? "" : cleanRenameVal;
    if (renaming && name) {
      const id = renaming.id;
      // Rename temporary session/browser/document drafts in memory; persist formal nodes through renameNode.
      if (ephemeralSessions[id] || browserTabs[id] || docTabs[id]) {
        renameScratch(id, name);
      } else {
        void renameNode(renaming.kind, id, name);
      }
    }
    setRenaming(null);
  };
  const cancelRename = () => setRenaming(null);

    const collectionCreationItems = (collectionId: string): MenuItem[] => [
    {
      label: t("tree.newCollection"), icon: <Icons.collection size={14} />,
      href: collectionDialogUrl("create", undefined, collectionId),
      onClick: event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); navigateCollectionDialog("create", undefined, collectionId);
      },
    },
    {
      label: t("tree.createProject"), icon: <Icons.projectPlus size={14} />,
      href: projectDialogUrl("create", collectionId),
      onClick: event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); useTermStore.getState().setCreateProjectModalOpen(true, collectionId);
      },
    },
    {
      label: t("tree.importProject"), icon: <Icons.projectOpen size={14} />,
      href: projectDialogUrl("open", collectionId),
      onClick: event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); void importProject(collectionId);
      },
    },
    ...(!projectsPluginSection ? [{
      label: t("tree.newGroup"), icon: <Icons.newGroup size={14} />,
      href: newGroupDialogUrl(collectionId),
      onClick: (event: React.MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); openDialog({ type: "newGroup", projectId: collectionId, parentGroupId: null });
      },
    }] : []),
  ];

  // Hover add retains session creation and also offers collection-scoped containers and projects.
  const onAddSession = (node: TreeNodeRef, x: number, y: number) => {
    // Tasks and Chat hold one session type each, so their add button opens New Session for that type.
    if (node.kind === "project" && (node.id === SYSTEM_TASKS || node.id === SYSTEM_CHAT)) {
      openNewSession({ projectId: node.id });
      return;
    }
    const projectId = node.projectId;
    let groupId: string | null = null;
    let parent: string | null = null;
    if (node.kind === "group") groupId = node.id;
    else if (node.kind === "session") {
      groupId = node.groupId;
      parent = node.id;
    }
    // Put New Terminal first in every project/group/session hover-add menu, and in project/group context
    // menus, for convenient center-pane draft terminals.
    // Projects and user collections hold projects, sub-collections and groups only; sessions go into a project or group.
    if (node.kind === "project" && !allowsDirectSessions(projects.find((p) => p.id === node.id))) {
      setNewSessionMenu({ x, y, items: collectionCreationItems(node.id) });
      return;
    }
    setNewSessionMenu({ x, y, items: newSessionItems(projectId, groupId, parent, { withTerminal: true }) });
  };

  // Hover add on a virtual worktree row creates sessions/terminals directly inside that worktree.
  const onAddInWorktree = (wt: WorktreeNodeRef, x: number, y: number) => {
    const items = buildWorktreeAddItems(wt);
    if (items.length > 0) setNewSessionMenu({ x, y, items });
  };

  // Hover add creates top-level groups under projects or child groups under groups.
  const onAddGroup = (node: TreeNodeRef) => {
    const parentGroupId = node.kind === "group" ? node.id : null;
    openDialog({ type: "newGroup", projectId: node.projectId, parentGroupId });
  };

  const buildMenu = (node: TreeNodeRef | WorktreeNodeRef): MenuItem[] => {
    if (node.kind === "worktree") {
      return buildWorktreeItems(node);
    }
    // Multiselection batch menu.
    if (selection.length >= 2 && selection.some((s) => s.id === node.id)) {
      const items: MenuItem[] = [];
      if (selection.some((s) => s.kind === "session")) {
        items.push({
          label: t("tree.openSelected"),
          onClick: () => {
            // Open each selection in a separate new tab so single-tab reuse does not leave only the last.
            selection
              .filter((s) => s.kind === "session")
              .forEach((s) => openSession(s.id, { newTab: true }));
            clearSelection();
          },
        });
        // Tiling lays out two to four sessions in one tab. A larger selection is offered disabled with the limit in
        // its label, so the user picks which sessions to tile instead of the menu choosing the first four.
        const tileIds = selection
          .filter((s) => s.kind === "session")
          .map((s) => s.id)
          .filter((id) => useTermStore.getState().sessions.find((x) => x.id === id)?.kind !== "browser");
        if (tileIds.length >= 2) {
          const tooMany = tileIds.length > GRID_MAX;
          items.push({
            label: t(tooMany ? "tree.tileSelectedTooMany" : "tree.tileSelected"),
            disabled: tooMany,
            onClick: () => {
              tileSessions(tileIds);
              clearSelection();
            },
          });
        }
        // Refresh Status re-checks each selected session against this pane's status filter, mirroring the
        // single-session item. It appears only when the pane the menu was opened from filters by status.
        const statusView = sidebarTreeViews.find(
          (v) => v.id === (menu?.viewId ?? effectiveActiveViewId),
        );
        if (statusView?.statusFilter) {
          items.push({
            label: t("tree.refreshStatusMatch"),
            icon: <Icons.restart size={16} />,
            onClick: () => {
              const st = useTermStore.getState();
              selection
                .filter((s) => s.kind === "session")
                .forEach((s) => st.refreshSidebarTreeViewStatusMatch(statusView.id, s.id));
              clearSelection();
            },
          });
        }
        // Set Status and Mute apply to every selected session at once.
        const selectedIdsForStatus = selection.filter((s) => s.kind === "session").map((s) => s.id);
        const statusItem = sessionStatusItem(selectedIdsForStatus);
        if (statusItem) items.push(statusItem);
        const muteItem = sessionMuteItem(selectedIdsForStatus);
        if (muteItem) items.push(muteItem);
        // Offer Move Selected To only when every selected session belongs to one project.
        const moveItem = buildMoveToMany(
          selection.filter((s) => s.kind === "session").map((s) => s.id),
        );
        if (moveItem) items.push(moveItem);
        // Offer binding selected sessions as a Plan/Execute workflow when at least one non-browser session is selected.
        const selectedSessionIds = selection
          .filter((s) => s.kind === "session")
          .map((s) => s.id);
        const allSessions = useTermStore.getState().sessions;
        const selectedNonBrowser = selectedSessionIds
          .map((id) => allSessions.find((x) => x.id === id))
          .filter((x): x is Session => !!x && x.kind !== "browser");
        if (selectedNonBrowser.some((s) => s.kind !== "terminal")) {
          const hasEligible = selectedNonBrowser.some(
            (s) => s.engine === "chat" && supportsPlanExecute(s.kind),
          );
          const ids = selectedNonBrowser.map((s) => s.id);
          const bindHref = hasEligible ? bindPlanExecuteUrl({ sessionIds: ids }) : undefined;
          const execHref = hasEligible
            ? bindPlanExecuteUrl({ role: "exec", sessionIds: ids })
            : undefined;
          items.push({
            label: t("tree.orchestrationMenu"),
            icon: <Icons.planExecute size={14} />,
            disabled: !hasEligible,
            submenu: [
              {
                label: t("tree.bindPlanExecuteSelected"),
                icon: <Icons.planExecute size={14} />,
                disabled: !hasEligible,
                href: bindHref,
                onClick: (event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  if (!bindHref) return;
                  clearSelection();
                  navigateBindPlanExecute(bindHref);
                },
              },
              {
                label: t("tree.bindAsExecutorsSelected"),
                icon: <Icons.planExecute size={14} />,
                disabled: !hasEligible,
                href: execHref,
                onClick: (event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  if (!execHref) return;
                  clearSelection();
                  navigateBindPlanExecute(execHref);
                },
              },
            ],
          });
        }
      }
      // Batch AI rename covers selected agent sessions and any agent sessions inside selected groups.
      const stForRename = useTermStore.getState();
      const renameTargets = collectSmartRenameTargets(
        selection,
        stForRename.sessions,
        stForRename.groups,
      );
      if (renameTargets.totalAgent > 0) {
        const ids = renameTargets.renameableIds;
        items.push({
          label:
            ids.length >= 2
              ? t("sessionTitle.menuSelected", ids.length)
              : t("sessionTitle.menu"),
          icon: <Icons.sparkle size={14} />,
          disabled: ids.length === 0,
          href: ids.length > 0 ? smartRenameUrl(ids) : undefined,
          onClick: (event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (ids.length > 0) navigateSmartRename(ids);
          },
        });
      }
      // Kill Process appears when at least one selected session has a running process; ineligible sessions are skipped.
      const killItem = buildKillProcessMany(
        selection.filter((s) => s.kind === "session").map((s) => s.id),
        { onDone: clearSelection },
      );
      if (killItem) items.push(killItem);
      // Archive covers sessions and groups; projects cannot be archived and are left out.
      const archivable = selection.filter((s) => s.kind === "session" || s.kind === "group");
      if (archivable.length) {
        items.push({
          label: archivable.some((s) => s.kind === "group")
            ? t("tree.archiveSelectedItems", archivable.length)
            : t("tree.archiveSelected"),
          onClick: () => {
            // archiveMany processes sequentially and reloads once. Concurrent per-session archiveSession
            // calls caused loadTree races and React #185. archiveMany also clears selection.
            void archiveMany(archivable);
          },
        });
      }
      if (items.length) items.push({ label: "", separator: true });
      items.push({
        label: t("tree.deleteSelected", selection.length),
        danger: true,
        onClick: () => openDialog({ type: "confirmDeleteMany", nodes: selection }),
      });
      return items;
    }

    const sep: MenuItem = { label: "", separator: true };
    const rename: MenuItem = { label: t("common.rename"), onClick: () => startRename(node) };

    if (node.kind === "project" && isSystemCollection(node.id)) {
      // Fixed collections cannot be renamed, moved or deleted. Projects offers what can be created in it;
      // Tasks and Chat offer a new session of their type.
      const typed = node.id === SYSTEM_TASKS || node.id === SYSTEM_CHAT;
      return [
        ...(typed ? [{
          label: t(node.id === SYSTEM_TASKS ? "newSession.newTask" : "newSession.newChat"),
          icon: <Icons.plus size={14} />,
          href: newSessionHref({ projectId: node.id }),
          onClick: (event: React.MouseEvent) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); openNewSession({ projectId: node.id });
          },
        }, {
          // Groups let the user sort task and chat sessions; the section stays limited to its session type.
          label: t("tree.newGroup"),
          icon: <Icons.newGroup size={14} />,
          href: newGroupDialogUrl(node.id),
          onClick: (event: React.MouseEvent) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); openDialog({ type: "newGroup", projectId: node.id, parentGroupId: null });
          },
        }] : collectionCreationItems(SYSTEM_PROJECTS)),
        sep,
        buildMarkItem("project", node.id),
      ];
    }
    if (node.kind === "project") {
      const st = useTermStore.getState();
      const project = st.projects.find((p) => p.id === node.projectId);
      // A collection is stored as a project row but has no folder, so this menu names it a collection.
      const virtual = isVirtualProject(project);
      const canDirectSession = allowsDirectSessions(project);
      const root = projectRoot(project);
      const effectiveDir = resolveProjectPath(st.projects, project);
      const fileBrowserHref = !isShareSurface && effectiveDir && isExplorerPluginActive()
        ? explorerPluginUrl({ id: `directory:${effectiveDir}`, path: effectiveDir })
        : null;
      const moveToCollection = moveToCollectionItem(t, project, st.projects, (collectionId) => {
        void setProjectCollection(node.projectId, collectionId).catch(() => {});
      });
      // Match group layout: Session section (including persistent browser/Resume), Git section, then project actions.
      const gitItems = !virtual
        ? buildGitItems({
            repoDir: root,
            mergeTargetId: node.projectId,
            targetKind: "project",
            displayName: project?.name,
          })
        : [];
      const pluginOpenHref = projectsPluginSection && pluginSectionId && root
        ? pluginUrl(pluginSectionId, activePlugin?.ui?.rail?.defaultRoute || "overview", { git: root })
        : null;
      return [
        ...(virtual && !canDirectSession
          ? [...collectionCreationItems(node.id), sep]
          : projectsPluginSection
            ? (pluginOpenHref ? [{
                label: activePluginLabel,
                icon: <Icons.git size={14} />,
                href: pluginOpenHref,
                onClick: () => pluginNavigate(pluginOpenHref),
              }, sep] : [])
            : [...newSessionItems(node.projectId, null, null, { withBrowser: true, withTerminal: true }), sep]),
        ...(gitItems.length ? [...gitItems, sep] : []),
        ...(fileBrowserHref ? [{
          label: t("files.openInBrowser"),
          icon: <Icons.folderOpen size={14} />,
          href: fileBrowserHref,
          onClick: () => pluginNavigate(fileBrowserHref),
        }] : []),
        ...(!virtual && !projectsPluginSection ? [{
          label: t("tree.newGroup"),
          icon: <Icons.newGroup size={14} />,
          href: newGroupDialogUrl(node.projectId),
          onClick: (event: React.MouseEvent) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); openDialog({ type: "newGroup", projectId: node.projectId, parentGroupId: null });
          },
        }] : virtual && canDirectSession ? collectionCreationItems(node.id) : []),
        buildMarkItem("project", node.id),
        ...(moveToCollection ? [moveToCollection] : []),
        {
          label: t("common.experimental"),
          submenu: [
            {
              label: t("knowledge.title"),
              href: knowledgeUrl(node.projectId),
              onClick: (event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); memoryNavigate(knowledgeUrl(node.projectId)); } },
            },
            {
              label: t("tree.codeAudit"),
              href: securityUrl(node.projectId),
              onClick: (event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); memoryNavigate(securityUrl(node.projectId)); } },
            },
          ],
        },
        {
          label: virtual ? t("tree.collectionInfo") : t("tree.projectInfo"),
          onClick: () => openDialog({ type: "projectInfo", id: node.id }),
        },
        ...(virtual ? [{
          label: t("collection.setWorkingDir"),
          href: collectionDialogUrl("path", node.id),
          onClick: (event: React.MouseEvent) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); navigateCollectionDialog("path", node.id);
          },
        }] : []),
        virtual ? {
          label: t("common.rename"), href: collectionDialogUrl("rename", node.id),
          onClick: event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); navigateCollectionDialog("rename", node.id);
          },
        } : rename,
        // Archiving a collection with no sessions would only delete it, so the item needs one session.
        ...(virtual && st.sessions.some((s) => s.projectId === node.projectId)
          ? [{ label: t("tree.archiveCollection"), onClick: () => void archiveCollection(node.projectId) }]
          : []),
        {
          label: virtual ? t("tree.deleteCollection") : t("tree.removeProject"),
          danger: true,
          onClick: () => openDialog({ type: "confirmDelete", node }),
        },
      ];
    }
    if (node.kind === "group") {
      // A group's Git directory is the worktree bound on it or its nearest ancestor, else the root of the project
      // the group is bound to, else the root of the project it sits in.
      const st = useTermStore.getState();
      const group = st.groups.find((g) => g.id === node.id);
      const inheritedWorktree = worktreeGroup(st.groups, node.id)?.worktreePath;
      const gitRepoDir =
        inheritedWorktree ||
        sessionRoot(st.projects, st.groups, { projectId: node.projectId, groupId: node.id });
      // Populate Git actions only for repository directories and pass the group ID to MergeModal. Omit
      // the entire section and separator when empty to avoid duplicate separators.
      const gitItems = buildGitItems({
        repoDir: gitRepoDir,
        worktreePath: inheritedWorktree,
        mergeTargetId: node.id,
        targetKind: "group",
        displayName: group?.name,
      });
      // A group under a collection can be bound to a project: its sessions start in that project's folder and count
      // as its work. A group inside a directory project always works in that project, so it offers no binding.
      const parentProject = st.projects.find((p) => p.id === node.projectId);
      const inCollection = isVirtualProject(parentProject);
      const inTasksOrChat = (() => {
        const seen = new Set<string>();
        let current = parentProject;
        while (current && !seen.has(current.id)) {
          if (current.id === SYSTEM_TASKS || current.id === SYSTEM_CHAT) return true;
          seen.add(current.id);
          current = current.collectionId
            ? st.projects.find((p) => p.id === current!.collectionId)
            : undefined;
        }
        return false;
      })();
      const canConvertToCollection =
        Boolean(group) && inCollection && !inTasksOrChat && !group?.parentGroupId;
      // Group section contains child creation, worktree conversion/info, rename, archive, and delete.
      const groupBlock: MenuItem[] = [
        {
          label: t("tree.newSubgroup"),
          icon: <Icons.newGroup size={14} />,
          href: newGroupDialogUrl(node.projectId, node.id),
          onClick: event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault(); openDialog({ type: "newGroup", projectId: node.projectId, parentGroupId: node.id });
          },
        },
        // Move to Worktree binds the group to a worktree, new or existing, and re-points a group that already
        // has one. Sessions already in the group keep their own directory; later ones start in the worktree.
        // It needs a repository above the group, which a collection does not have.
        ...(gitRepoDir
          ? [
              {
                label: t("tree.moveGroupToWorktree"),
                onClick: () => openDialog({ type: "moveGroupWorktree", groupId: node.id }),
              },
            ]
          : []),
        // Convert to Regular Group appears only after the bound worktree directory is deleted. It clears
        // the binding; deleting a worktree and converting the group are separate operations.
        ...(isWorktreeGone(group?.worktreePath)
          ? [
              {
                label: t("tree.convertToNormalGroup"),
                onClick: () => void clearNodeWorktree("group", node.id),
              },
            ]
          : []),
        // Group Info shows worktree details and, under a collection, the project the group works in; a regular
        // group inside a project has no relevant details.
        ...(group?.worktreePath || inCollection
          ? [
              {
                label: t("tree.groupInfo"),
                onClick: () => openDialog({ type: "groupInfo", id: node.id }),
              },
            ]
          : []),
        ...(inCollection
          ? [
              {
                label: t("group.setProject"),
                href: groupProjectDialogUrl(node.id),
                onClick: (event: React.MouseEvent) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault(); navigateGroupProject(node.id);
                },
              },
            ]
          : []),
        ...(canConvertToCollection
          ? [
              {
                label: t("tree.convertToCollection"),
                icon: <Icons.collection size={14} />,
                onClick: () => {
                  const latest = useTermStore.getState();
                  const target = latest.groups.find((g) => g.id === node.id);
                  if (!target) return;
                  if (collectionNameTaken(latest.projects, target.name)) {
                    navigateCollectionDialog("convert", node.id);
                    return;
                  }
                  void latest.convertGroupToCollection(node.id).catch((error) => {
                    const message = error instanceof Error ? error.message : String(error);
                    if (message.includes("A collection with this name already exists")) {
                      navigateCollectionDialog("convert", node.id);
                    } else {
                      useTermStore.setState({ treeMutationError: message });
                    }
                  });
                },
              },
            ]
          : []),
        buildMarkItem("group", node.id),
        rename,
        ...(() => {
          const groupRename = collectSmartRenameTargets(
            [{ kind: "group", id: node.id }],
            st.sessions,
            st.groups,
          );
          return groupRename.renameableIds.length >= 2
            ? [
                {
                  label: t("sessionTitle.menuGroup", groupRename.renameableIds.length),
                  icon: <Icons.sparkle size={14} />,
                  href: smartRenameUrl(groupRename.renameableIds),
                  onClick: (event: React.MouseEvent) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    navigateSmartRename(groupRename.renameableIds);
                  },
                },
              ]
            : [];
        })(),
        { label: t("tree.archiveGroup"), onClick: () => void archiveGroup(node.id) },
        {
          label: t("tree.deleteGroup"),
          danger: true,
          onClick: () => openDialog({ type: "confirmDelete", node }),
        },
      ];
      // Layout: Session, Git, then Group actions. Place Delete Group last to reduce accidental clicks.
      return [
        ...newSessionItems(node.projectId, node.id, null, { withBrowser: true, withTerminal: true }),
        ...(gitItems.length ? [sep, ...gitItems] : []),
        sep,
        ...groupBlock,
      ];
    }
    // Draft variants use a compact menu without delete/archive, offering persistence and close actions.
    if (node.id in ephemeralSessions) {
      return buildScratchItems(node, { variant: "terminal", onRename: () => startRename(node) });
    }
    if (node.id.startsWith("browser-") && browserTabs[node.id]) {
      return buildScratchItems(node, { variant: "browser", onRename: () => startRename(node) });
    }
    if (docTabs[node.id]?.isNew) {
      return buildScratchItems(node, { variant: "doc", onRename: () => startRename(node) });
    }
    // Session nodes reuse the shared single-session menu with sidebar inline onRename. Pass the pane the menu was
    // opened from so Refresh Status acts on that pane's own status filter.
    return buildSessionItems(node, {
      onRename: () => startRename(node),
      statusViewId: menu?.viewId ?? effectiveActiveViewId,
    });
  };

  // Folders dragged in from the OS file manager are added as projects. Only desktop shells can resolve a drop
  // to local paths, and sidebar rows must not treat an external drag as a reorder, so these handlers run in
  // the capture phase and stop the event before it reaches the rows.
  const [folderDropOver, setFolderDropOver] = useState(false);
  const folderDropWatchdog = useRef<number | undefined>(undefined);
  const acceptsFolderDrop = env.isTauri || env.isElectron;
  const isExternalFileDrag = (e: React.DragEvent) =>
    acceptsFolderDrop && e.dataTransfer.types.includes("Files");
  // WebKit does not reliably fire a final dragleave outside the sidebar (Esc cancel, a drop elsewhere, leaving the
  // window), which left the overlay stuck. While a drag hovers, dragover repeats even without pointer motion, so a
  // watchdog that dragover keeps re-arming clears the overlay once those events stop, whatever ended the drag.
  useEffect(() => {
    if (!folderDropOver) return;
    const clear = () => setFolderDropOver(false);
    window.addEventListener("drop", clear, true);
    window.addEventListener("dragend", clear, true);
    return () => {
      window.removeEventListener("drop", clear, true);
      window.removeEventListener("dragend", clear, true);
      window.clearTimeout(folderDropWatchdog.current);
    };
  }, [folderDropOver]);
  const folderDropProps = {
    onDragOverCapture: (e: React.DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "copy";
      setFolderDropOver(true);
      window.clearTimeout(folderDropWatchdog.current);
      folderDropWatchdog.current = window.setTimeout(() => setFolderDropOver(false), 1000);
    },
    onDragLeaveCapture: (e: React.DragEvent) => {
      // Leaving a child element also fires dragleave; clear only once the pointer is outside the sidebar.
      const related = e.relatedTarget as Node | null;
      if (related && e.currentTarget.contains(related)) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (related || e.clientX <= rect.left || e.clientX >= rect.right || e.clientY <= rect.top || e.clientY >= rect.bottom) {
        setFolderDropOver(false);
      }
    },
    onDropCapture: (e: React.DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      setFolderDropOver(false);
      void platform.dialog
        .droppedPaths(e.dataTransfer)
        .then(async (paths) => {
          for (const { path, isDir } of paths) if (isDir) await openProjectPath(path);
        })
        // Failures are already reported by the request error banner.
        .catch(() => {});
    },
  };

  return (
    <aside className="col col-left" style={{ width, borderRight: "none" }} {...folderDropProps}>
      {treeMutationError && <div className="sidebar-tree-error" role="alert">
        <span>{treeMutationError}</span>
        <button className="icon-btn sm" aria-label={t("common.close")} onClick={() => useTermStore.setState({ treeMutationError: null })}><Icons.x size={14} /></button>
      </div>}
      {folderDropOver && <div className="sidebar-folder-drop">{t("tree.dropFoldersHint")}</div>}
      <div className="col-head">
        {/* The Knowledge, Archive, Schedules, and Plugin titles open their pages, matching the right panel heading. */}
        {knowledgeSection || archiveSection
          ? <MemoryLink className="title" route={archiveSection ? "collections" : "notebooks"} values={knowledgeSelection}>{systemLabel(t, section)}</MemoryLink>
          : schedulesSection
            ? <SchedulerLink className="title" route="overview">{systemLabel(t, section)}</SchedulerLink>
            : pluginSectionId
              ? <PluginLink className="title" pluginId={pluginSectionId} route={activePlugin?.ui?.rail?.defaultRoute || "overview"}>{activePluginLabel}</PluginLink>
              : <span className="title">{fixedLayout ? systemLabel(t, section) : "Workspace"}</span>}
        <span className="sp" />
        {schedulesSection && (
          <button
            type="button"
            className="icon-btn sm"
            title={t("scheduler.newTask")}
            aria-label={t("scheduler.newTask")}
            onClick={() => schedulerNavigate(schedulerUrl("new"))}
          >
            <Icons.plus size={16} />
          </button>
        )}
        {knowledgeSection && <>
        <button className="icon-btn sm" title={t("nb.openVault")} aria-label={t("nb.openVault")} onClick={() => showVaultAction("open")}>
          <Icons.folderOpen size={16} />
        </button>
        <button className="icon-btn sm" title={t("nb.createVault")} aria-label={t("nb.createVault")} onClick={() => showVaultAction("new")}>
          <Icons.folderPlus size={16} />
        </button>
        </>}
        {/* One "+" per section: Tasks and Chat create a session of their own type; the others open the generic new-session page. */}
        {archiveSection && <>
        <button className="icon-btn sm" title={t("archive.collapseAll")} aria-label={t("archive.collapseAll")} onClick={() => window.dispatchEvent(new Event(COLLECTIONS_COLLAPSE))}>
          <Icons.collapse size={16} />
        </button>
        <button className="icon-btn sm" title={t("common.refresh")} aria-label={t("common.refresh")} onClick={() => window.dispatchEvent(new Event(COLLECTIONS_CHANGED))}>
          <Icons.restart size={16} />
        </button>
        </>}
        {pluginSectionId && <PluginSidebarHeaderActions pluginId={pluginSectionId} />}
        {!knowledgeSection && !archiveSection && !schedulesSection && !pluginSection && <a
          href={newSessionHref({ projectId: typedRoot ?? "" })}
          className="icon-btn sm"
          title={newSessionLabel}
          aria-label={newSessionLabel}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (typedRoot) openNewSession({ projectId: typedRoot });
            else openNewSessionHere();
          }}
        >
          <Icons.plus size={16} />
        </a>}
        {typedRoot && <a
          href={newGroupDialogUrl(typedRoot)}
          className="icon-btn sm"
          title={t("tree.newGroup")}
          aria-label={t("tree.newGroup")}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            openDialog({ type: "newGroup", projectId: typedRoot, parentGroupId: null });
          }}
        >
          <Icons.newGroup size={16} />
        </a>}
        {showProjectActions && <>
        <a
          href={collectionDialogUrl("create")}
          className="icon-btn sm"
          title={t("tree.newCollection")}
          aria-label={t("tree.newCollection")}
          onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigateCollectionDialog("create");
          }}
        >
          <Icons.collection size={16} />
        </a>
        <button
          className="icon-btn sm"
          title={t("tree.createProject")}
          onClick={() => useTermStore.getState().setCreateProjectModalOpen(true)}
        >
          <Icons.projectPlus size={16} />
        </button>
        <button className="icon-btn sm" title={t("tree.importProject")} onClick={() => void importProject()}>
          <Icons.projectOpen size={16} />
        </button>
        <button className="icon-btn sm" title={t("tree.cloneProject")} onClick={() => setCloneModalOpen(true)}>
          <Icons.projectClone size={16} />
        </button>
        </>}
        {!knowledgeSection && !archiveSection && !schedulesSection && !pluginSection && <button
          className="icon-btn sm"
          title={labelWithCombo(t("tree.globalSearch"), "globalSearch", shortcutOverrides)}
          onClick={() => setGlobalSearchOpen(true)}
        >
          <Icons.search size={16} />
        </button>}
      </div>

      <div ref={treeStageRef} className="sidebar-tree-stage">
        {activeLayout.map(({ leaf, rect }) => {
          const view = views.find((candidate) => candidate.id === leaf.viewId);
          return view ? (
            <div
              key={leaf.paneId}
              className="sidebar-tree-position"
              style={sidebarRectStyle(rect)}
            >
              <SidebarTreePane
                view={view}
                section={section}
                isPrimary={view.id === effectivePrimaryViewId}
                split={activeTabHasSplits}
                active={view.id === effectiveActiveViewId}
                onActivate={() => setActiveTreeView?.(view.id)}
                onSplitDown={() => splitTreeView?.("vertical", view.id)}
                onClose={() => deleteTreeView?.(view.id)}
                onNewCollection={() => navigateCollectionDialog("create")}
                treeHandlers={{
                  onContext: (node, x, y) => {
                    setActiveTreeView?.(view.id);
                    setMenu({ node, viewId: view.id, x, y });
                  },
                  onWorktreeContext: (node, x, y) => {
                    setActiveTreeView?.(view.id);
                    setMenu({ node, viewId: view.id, x, y });
                  },
                  contextId: menu?.viewId === view.id ? menu.node.id : null,
                  renamingId: renaming?.viewId === view.id ? renaming.id : null,
                  renameVal,
                  renameError,
                  setRenameVal,
                  commitRename,
                  cancelRename,
                  onAddSession,
                  onAddInWorktree,
                  onAddGroup,
                }}
              />
            </div>
          ) : null;
        })}
        {activeDividers.map((info) => (
          <SidebarTreeDivider
            key={info.paneId}
            tabId={activeTab.id}
            info={info}
            stageRef={treeStageRef}
          />
        ))}
      </div>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={buildMenu(menu.node)}
          onClose={() => setMenu(null)}
        />
      )}
      {newSessionMenu && (
        <ContextMenu
          x={newSessionMenu.x}
          y={newSessionMenu.y}
          items={newSessionMenu.items}
          onClose={() => setNewSessionMenu(null)}
        />
      )}
      {collectionDialog && <CollectionDialog route={collectionDialog} />}
      {groupProjectRoute && <GroupProjectDialog route={groupProjectRoute} />}

      {dialogs}
    </aside>
  );
}

function TreeScrollbar({ wrapRef }: { wrapRef: React.RefObject<HTMLDivElement | null> }) {
  const [thumb, setThumb] = useState<{ top: number; height: number } | null>(null);
  const [hovered, setHovered] = useState(false);
  const dragging = useRef(false);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const update = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const tree = wrap.querySelector<HTMLElement>(".tree");
    if (!tree) return;
    const { scrollTop, scrollHeight, clientHeight } = tree;
    if (scrollHeight <= clientHeight + 1) {
      setThumb(null);
      return;
    }
    const ratio = clientHeight / scrollHeight;
    const thumbH = Math.max(24, Math.round(ratio * clientHeight));
    const maxScroll = scrollHeight - clientHeight;
    const maxTop = clientHeight - thumbH;
    const t = maxScroll > 0 ? Math.round((scrollTop / maxScroll) * maxTop) : 0;
    setThumb({ top: t, height: thumbH });
  }, [wrapRef]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const tree = wrap.querySelector<HTMLElement>(".tree");
    if (!tree) return;

    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    tree.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(onScroll);
    ro.observe(tree);
    const mo = new MutationObserver(onScroll);
    mo.observe(tree, { childList: true, subtree: true });
    update();

    return () => {
      cancelAnimationFrame(raf);
      tree.removeEventListener("scroll", onScroll);
      ro.disconnect();
      mo.disconnect();
    };
  }, [wrapRef, update]);

  if (!thumb) return null;

  const scrollTo = (fraction: number) => {
    const tree = wrapRef.current?.querySelector<HTMLElement>(".tree");
    if (!tree) return;
    const clamped = Math.max(0, Math.min(1, fraction));
    tree.scrollTop = clamped * (tree.scrollHeight - tree.clientHeight);
  };

  const onTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dragging.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    scrollTo((e.clientY - rect.top) / rect.height);
  };

  const onThumbMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragging.current = true;
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const onMove = (me: MouseEvent) => {
      scrollTo((me.clientY - rect.top) / rect.height);
    };
    const onUp = () => {
      dragging.current = false;
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  return (
    <div
      ref={trackRef}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => !dragging.current && setHovered(false)}
      onClick={onTrackClick}
      style={{
        position: "absolute",
        top: 4,
        right: 1,
        width: 7,
        bottom: 4,
        borderRadius: 4,
        background: hovered ? "var(--border-strong)" : "transparent",
        zIndex: 4,
        cursor: "pointer",
        transition: "background .15s",
      }}
    >
      <div
        onMouseDown={onThumbMouseDown}
        style={{
          position: "absolute",
          top: thumb.top,
          left: 0,
          right: 0,
          height: thumb.height,
          borderRadius: 4,
          background: hovered ? "var(--text-dim)" : "var(--text-faint)",
          transition: "background .15s",
        }}
      />
    </div>
  );
}
