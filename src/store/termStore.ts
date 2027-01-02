import { beginDiagnosticOperation } from "../ipc/diagnosticSafety";
import { diagnosticEvent, } from "../ipc/transport";
//! Global Zustand state: SQLite-backed tree data, session runtime state, and UI state.
//! The center area uses tabs containing recursively splittable pane trees.

import { create } from "zustand";
import type { MenuItem } from "../components/ContextMenu";
import { navigateProjectDialog, readProjectDialog, readProjectDialogCollection, unlockProjectDialog, writeDialogDraft } from "../remote/dialogNavigation";
import { isProjectsPluginSection } from "../plugins/host";
import { pluginNavigate, pluginUrl } from "../plugins/navigation";
import { DEFAULT_CONVERSATION_FONT_SIZE, normalizeFontFamily, normalizeLetterSpacing, normalizeTextSize, normalizeTextLineHeight } from "../theme";
import { t } from "../i18n";
import { setBrowserUrl } from "../ipc/browser";
import { chatClear, chatStop, setSessionEngine, type ChatBackgroundTask } from "../ipc/chat";
import {
  getSessionCwd,
  ptyKill,
  ptyWrite,
  resolveSpawn,
  spawnRequests,
  spawnRequest,
  retrySpawn,
  type SpawnReceipt,
  type ShellOption,
  type UsageSnapshot,
} from "../ipc/commands";
import {
  markSessionPending,
  markSessionRead,
  markSessionUnread,
  reportScreen,
  sessionStates,
  setSessionMuted,
  type SessionStateBatch,
} from "../ipc/sessionState";
import type { BackgroundRun } from "../ipc/runs";
import { flushNow, pushSetting } from "../ipc/settingsSync";
import { isShareSurface } from "../ipc/shareBase";
import { isTauri } from "../ipc/transport";
import { env } from "../platform";
import { genId } from "../genId";
import type { SpawnRequest, StatusSignal } from "../ipc/events";
import type { MirrorLayout } from "./mirrorLayout";
import type { RemoteClient } from "../ipc/mirror";
import { whenFirstMirrorAlign } from "./mirrorAlign";
import { notify } from "../notify";
import { notifyMobileSession } from "../mobile/notificationPreview";
import { mobileNotifications } from "../mobile/nativeNotifications";
import type { ScreenDetection } from "../terminal/screenDetect";
import * as tree from "../ipc/tree";
import { listAgentPresets } from "../ipc/presets";
import { platform } from "../platform";
import {
  collectSessionIds,
  findBySession,
  findLeaf,
  firstLeaf,
  GRID_MAX,
  makeLeaf,
  type PaneNode,
  removeLeaf,
  removeSession,
  replaceSession,
  setSizes,
  splitAt,
} from "../layout/CenterPane/paneTree";
import { placeInGrid, placeInPane, placeInSplit } from "./paneMoves";
import {
  collectSidebarViewIds,
  firstSidebarViewId,
  makeSidebarTreeTab,
  assignSidebarTabSections,
  sidebarTabOfView,
  sidebarTabSection,
  migrateLegacySidebarTabs,
  removeSidebarView,
  setSidebarSplitSizes,
  splitSidebarView,
  type SidebarSplitDirection,
  type SidebarTreeTab,
  type SidebarViewPaneNode,
} from "../layout/LeftSidebar/sidebarTreeLayout";
import {
  applyTheme,
  applyVisual,
  loadTheme,
  resolveTheme,
  type AccentChoice,
  type AccentName,
  type DarkStyle,
  type LightStyle,
  type Density,
  type DividerStyle,
  type InspectorTab,
  type NavLayout,
  type PaneStyle,
  type SettingsTab,
  type ResolvedTheme,
  type Theme,
} from "../theme";
import { liveTerminalIds } from "../terminal/registry";
import { checkTabInvariants, DEBUG } from "../debug";
import type {
  AgentPreset,
  AgentState,
  Group,
  NodeKind,
  Project,
  Session,
  SessionId,
  SessionEngine,
  SessionKind,
  SessionRuntime,
} from "../types";
import { AGENT_STATES, effectiveStatus, groupBoundRoot, isV2WorkerWait, isVirtualProject, matchesAgentState, resolveProjectPath, worktreeGroup } from "../types";
import {
  CLEAN_IMAGES_KEY,
  NOTIFY_KEY,
  RECORD_SESSIONS_KEY,
  SETTINGS_DEFAULTS,
  SOUND_KEY,
  loadCleanPastedImages,
  loadNotifyEnabled,
  loadRecordSessions,
  loadSettings,
  loadSoundEnabled,
  normalizeChatImageMaxMb,
  normalizeInputLatencyThreshold,
  sanitizeComposerInlineChips,
  sanitizeEnvMap,
  saveSettings,
  visualOf,
  type AgentDefaultConfig,
  type ChatImageMaxMb,
  type ComposerChipId,
  type ImagePasteMode,
  type MemoryPrefs,
  type SessionTitlePrefs,
  type PersistedSettings,
  type PlanExecuteRolePrefs,
  type ReferSummaryConfig,
  type TermRenderer,
} from "./settings";
import { docKindOf, makeChangesTab, makeDiffTab, makeDocTab, normalizeDocPath, sameComparison, type ChangesTarget, type DocTab } from "./docTab";
import { traceSplit, type SplitSource } from "./splitTrace";
import { landingRailSection, parseRailSection, sectionStartsExpanded, SYSTEM_CHAT, SYSTEM_PROJECTS, SYSTEM_TASKS, type DefaultViewSection, type RailSection } from "../layout/LeftSidebar/systemCollections";
import { sanitizeRailLayout, type RailLayoutEntry } from "../layout/LeftSidebar/railLayout";

// Re-export the public API after moving implementations to settings/docTab, preserving existing import paths.
export { DEFAULT_MAX_LIVE_TABS } from "./settings";
export type {
  AgentDefaultConfig,
  ImagePasteMode,
  ReferSummaryConfig,
  TermRenderer,
} from "./settings";
export { docKindOf } from "./docTab";
export type { ChangesTarget, DocKind, DocTab } from "./docTab";

// A local claim lets a failed workflow or image upload retry its backend-owned request ID.
const spawnRecovery = new Map<string, Promise<void>>();

const LEFT_MIN = 180;
const LEFT_MAX = 480;
const RIGHT_MIN = 220;
const RIGHT_MAX = 520;

/**
 * Configurable limit for background live tabs. Without a cap, visiting every session in single-tab mode
 * leaves every xterm, PTY, and agent resident. On overflow, evict the oldest inactive tab and show a status
 * notice. If all tabs are active, ask the user instead. Removing the pane tree unmounts TerminalView and
 * kills or detaches the process. `liveTabs` order records when tabs entered the background.
 */

/**
 * Selects the oldest inactive background tab for eviction. A tab is active if any session is working,
 * asking, doing background work, or has an unread notification. Return `null` when all are active so the UI can ask first.
 */
function pickEvictTab(
  liveTabs: string[],
  paneTrees: Record<string, PaneNode>,
  runtimes: Record<string, SessionRuntime>,
  notifications: Record<string, number>,
): string | null {
  const isActive = (tabId: string) => {
    const pt = paneTrees[tabId];
    if (!pt) return false;
    return collectSessionIds(pt).some((sid) => {
      const st = effectiveStatus(runtimes[sid]);
      return (
        st === "working" ||
        st === "asking" ||
        st === "background" ||
        sid in notifications
      );
    });
  };
  return liveTabs.find((tid) => !isActive(tid)) ?? null;
}

/**
 * Applies overflow eviction to background tabs, deleting evicted trees from the caller's `paneTrees` copy. `notice`
 * names the last evicted tab; `ask` means every remaining background tab is active, so the overflow is kept and
 * `LiveTabsOverLimitDialog` asks the user.
 */
function evictLiveOverflow(
  liveTabs: string[],
  paneTrees: Record<string, PaneNode>,
  maxLiveTabs: number,
  runtimes: Record<string, SessionRuntime>,
  notifications: Record<string, number>,
  sessById: Map<string, Session>,
): { liveTabs: string[]; notice: { label: string; at: number } | null; ask: boolean } {
  let notice: { label: string; at: number } | null = null;
  while (liveTabs.length > maxLiveTabs) {
    const evicted = pickEvictTab(liveTabs, paneTrees, runtimes, notifications);
    if (!evicted) return { liveTabs, notice, ask: true };
    liveTabs = liveTabs.filter((tid) => tid !== evicted);
    const evictedTree = paneTrees[evicted];
    const label =
      (evictedTree
        ? collectSessionIds(evictedTree)
            .map((sid) => sessById.get(sid)?.name)
            .filter((n): n is string => !!n)
            .join(" ⫽ ")
        : "") || evicted;
    delete paneTrees[evicted];
    notice = { label, at: Date.now() };
  }
  return { liveTabs, notice, ask: false };
}

/** Local-storage key for frontend-only tab, split, and activation layout. */
const LAYOUT_KEY = "vlx-layout";

/**
 * Local-storage key for a workspace explicitly saved from the quit dialog.
 *
 * Kept separate from `LAYOUT_KEY` on purpose: that key is rewritten continuously by the debounced autosave, so a
 * snapshot stored there could be overwritten by ordinary activity before the next launch reads it. This key is
 * written only on exit and consumed once at startup.
 */
const WORKSPACE_KEY = "vlx-workspace";

/** Local-storage key for desktop sidebar tree views ("avatars"). */
const SIDEBAR_VIEWS_KEY = "vlx-sidebar-tree-views";

/** One saved projection of the shared project tree. Node data is shared; only view conditions are isolated. */
export interface SidebarTreeView {
  chronological?: boolean;
  id: string;
  name: string;
  treeFilter: string;
  statusFilter: AgentState[] | null;
  /**
   * Stable membership captured when the status condition changes. It is runtime-only because live session
   * statuses do not survive an application restart.
   */
  statusFilterIds: Record<string, true> | null;
  markFilter: string | null;
  /**
   * Per-view collapse state keyed by node ID. `null` means the view follows the shared tree state stored in the
   * database, which is what the primary view does. Split-off views get their own map so expanding or collapsing a
   * node in one pane never moves the other pane.
   */
  collapsedOverrides: Record<string, boolean> | null;
}

/** Every view condition survives a restart, including the status snapshot and the per-view collapse map. */
type PersistedSidebarTreeView = SidebarTreeView;

interface PersistedSidebarViewsV1 {
  version: 1;
  views: PersistedSidebarTreeView[];
  primaryId: string;
  activeId: string;
  layout: "tabs" | "stack";
}

interface PersistedSidebarViewsV2 {
  version: 2;
  views: PersistedSidebarTreeView[];
  tabs: SidebarTreeTab[];
  primaryId: string;
  activeId: string;
}

const MAIN_TREE_VIEW_ID = "main";

function defaultSidebarViews(): {
  views: SidebarTreeView[];
  tabs: SidebarTreeTab[];
  primaryId: string;
  activeId: string;
} {
  const view: SidebarTreeView = {
    id: MAIN_TREE_VIEW_ID,
    name: t("tree.viewMainName"),
    treeFilter: "",
    statusFilter: null,
    statusFilterIds: null,
    markFilter: null,
    collapsedOverrides: null,
  };
  return {
    views: [view],
    tabs: [makeSidebarTreeTab(view.id, "projects")],
    primaryId: MAIN_TREE_VIEW_ID,
    activeId: MAIN_TREE_VIEW_ID,
  };
}

/** First unused default name for a new sidebar view. */
function nextSidebarViewName(views: SidebarTreeView[]): string {
  const usedNames = new Set(views.map((view) => view.name));
  let index = views.length + 1;
  let name = t("tree.viewDefaultName", index);
  while (usedNames.has(name)) {
    index += 1;
    name = t("tree.viewDefaultName", index);
  }
  return name;
}

/** Upper bound on persisted per-view ID maps so a corrupted payload cannot grow without limit. */
const SIDEBAR_VIEW_MAP_LIMIT = 20000;

function loadStatusFilter(candidate: unknown): AgentState[] | null {
  if (!Array.isArray(candidate)) return null;
  const selected = AGENT_STATES.filter((state) => candidate.includes(state));
  return selected.length > 0 ? selected : null;
}

/** Restore the ID snapshot captured when a status filter was switched on. */
function loadIdSnapshot(candidate: unknown): Record<string, true> | null {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
    return null;
  const out: Record<string, true> = {};
  let count = 0;
  for (const [id, value] of Object.entries(
    candidate as Record<string, unknown>,
  )) {
    if (value !== true || !id) continue;
    out[id.slice(0, 100)] = true;
    if (++count >= SIDEBAR_VIEW_MAP_LIMIT) break;
  }
  // An empty snapshot is still a snapshot: the filter was on and matched nothing, which the user should get back.
  return out;
}

/** Restore a per-view collapse map, dropping anything that is not an explicit boolean. */
function loadCollapsedOverrides(
  candidate: unknown,
): Record<string, boolean> | null {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate))
    return null;
  const out: Record<string, boolean> = {};
  let count = 0;
  for (const [id, value] of Object.entries(
    candidate as Record<string, unknown>,
  )) {
    if (typeof value !== "boolean" || !id) continue;
    out[id.slice(0, 100)] = value;
    if (++count >= SIDEBAR_VIEW_MAP_LIMIT) break;
  }
  return count > 0 ? out : null;
}

/** Validate one persisted split tree and reject duplicate or dangling view references. */
function loadSidebarPane(
  candidate: unknown,
  validViewIds: Set<string>,
  usedViewIds: Set<string>,
  usedPaneIds: Set<string>,
): SidebarViewPaneNode | null {
  if (!candidate || typeof candidate !== "object") return null;
  const node = candidate as Partial<SidebarViewPaneNode>;
  const paneId =
    typeof node.paneId === "string" ? node.paneId.slice(0, 100) : "";
  if (!paneId || usedPaneIds.has(paneId)) return null;
  usedPaneIds.add(paneId);
  if (node.kind === "leaf") {
    const viewId = typeof node.viewId === "string" ? node.viewId : "";
    if (!validViewIds.has(viewId) || usedViewIds.has(viewId)) return null;
    usedViewIds.add(viewId);
    return { kind: "leaf", paneId, viewId };
  }
  if (
    node.kind !== "split" ||
    (node.dir !== "horizontal" && node.dir !== "vertical")
  )
    return null;
  const split = node as Partial<
    Extract<SidebarViewPaneNode, { kind: "split" }>
  >;
  const rawFirst = Array.isArray(split.sizes) ? Number(split.sizes[0]) : 50;
  const first = Number.isFinite(rawFirst)
    ? Math.max(10, Math.min(90, rawFirst))
    : 50;
  const a = loadSidebarPane(split.a, validViewIds, usedViewIds, usedPaneIds);
  const b = loadSidebarPane(split.b, validViewIds, usedViewIds, usedPaneIds);
  if (!a || !b) return null;
  return {
    kind: "split",
    paneId,
    dir: node.dir,
    sizes: [first, 100 - first],
    a,
    b,
  };
}

/** Loads, validates, and migrates frontend-only sidebar tabs and projections. */
function loadSidebarViews() {
  const fallback = defaultSidebarViews();
  try {
    const raw = localStorage.getItem(SIDEBAR_VIEWS_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<
      PersistedSidebarViewsV1 | PersistedSidebarViewsV2
    >;
    if (
      (saved.version !== 1 && saved.version !== 2) ||
      !Array.isArray(saved.views) ||
      saved.views.length === 0
    ) {
      return fallback;
    }
    const seen = new Set<string>();
    const views: SidebarTreeView[] = [];
    // Sections were briefly stored per pane; a group without its own section takes its first pane's.
    const legacySections = new Map<string, unknown>();
    for (const candidate of saved.views) {
      if (
        !candidate ||
        typeof candidate.id !== "string" ||
        seen.has(candidate.id)
      )
        continue;
      const id = candidate.id.slice(0, 100);
      if (!id) continue;
      seen.add(id);
      legacySections.set(id, (candidate as { section?: unknown }).section);
      // A status filter only means something together with the ID snapshot taken when it was switched on, because
      // live statuses are gone after a restart. Payloads without that snapshot (older versions) start unfiltered.
      const statusFilterIds = loadIdSnapshot(candidate.statusFilterIds);
      const statusFilter = statusFilterIds
        ? loadStatusFilter(candidate.statusFilter)
        : null;
      views.push({
        id,
        name:
          typeof candidate.name === "string" && candidate.name.trim()
            ? candidate.name
                .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
                .trim()
                .slice(0, 80)
            : t("tree.viewUntitled"),
        treeFilter:
          typeof candidate.treeFilter === "string"
            ? candidate.treeFilter.slice(0, 500)
            : "",
        statusFilter,
        chronological: candidate.chronological === true,
        statusFilterIds: statusFilter ? statusFilterIds : null,
        markFilter:
          typeof candidate.markFilter === "string" &&
          candidate.markFilter.trim()
            ? candidate.markFilter.trim().slice(0, 16)
            : null,
        collapsedOverrides: loadCollapsedOverrides(
          candidate.collapsedOverrides,
        ),
      });
    }
    if (views.length === 0) return fallback;
    const primaryId = views.some((view) => view.id === saved.primaryId)
      ? (saved.primaryId as string)
      : views[0].id;
    // The main tree keeps its old behavior: it always starts unfiltered and follows the shared collapse state in the
    // database. Only split-off panes come back exactly as the user left them.
    for (const [index, view] of views.entries()) {
      if (view.id !== primaryId) continue;
      views[index] = {
        ...view,
        statusFilter: null,
        statusFilterIds: null,
        markFilter: null,
        collapsedOverrides: null,
      };
    }
    const activeId = views.some((view) => view.id === saved.activeId)
      ? (saved.activeId as string)
      : primaryId;
    let tabs: SidebarTreeTab[];
    if (saved.version === 1) {
      tabs = migrateLegacySidebarTabs(
        views.map((view) => view.id),
        saved.layout === "stack" ? "stack" : "tabs",
      );
      if (saved.layout === "stack" && tabs[0]) tabs[0].activeViewId = activeId;
    } else {
      const validViewIds = new Set(views.map((view) => view.id));
      let usedViewIds = new Set<string>();
      const seenTabIds = new Set<string>();
      tabs = [];
      const savedV2 = saved as Partial<PersistedSidebarViewsV2>;
      for (const candidate of Array.isArray(savedV2.tabs) ? savedV2.tabs : []) {
        if (!candidate || typeof candidate.id !== "string") continue;
        const id = candidate.id.slice(0, 100);
        if (!id || seenTabIds.has(id)) continue;
        const candidateViewIds = new Set(usedViewIds);
        const root = loadSidebarPane(
          candidate.root,
          validViewIds,
          candidateViewIds,
          new Set<string>(),
        );
        if (!root) continue;
        seenTabIds.add(id);
        usedViewIds = candidateViewIds;
        const memberIds = collectSidebarViewIds(root);
        tabs.push({
          id,
          root,
          activeViewId: memberIds.includes(candidate.activeViewId)
            ? candidate.activeViewId
            : firstSidebarViewId(root),
          section: parseRailSection(candidate.section),
        });
      }
      for (const view of views) {
        if (!usedViewIds.has(view.id)) tabs.push(makeSidebarTreeTab(view.id));
      }
    }
    tabs = assignSidebarTabSections(tabs, primaryId, (viewId) => legacySections.get(viewId));
    tabs = tabs.map((tab) =>
      collectSidebarViewIds(tab.root).includes(activeId)
        ? { ...tab, activeViewId: activeId }
        : tab,
    );
    return {
      views,
      tabs,
      primaryId,
      activeId,
    };
  } catch {
    return fallback;
  }
}

/**
 * Land a fresh page load on the user's default view instead of the section used last. A section that already owns
 * a pane group shows that group as it was left; one the user never opened gets the same unfiltered group a first
 * visit from the activity bar creates.
 */
function landingSidebarViews(
  loaded: ReturnType<typeof loadSidebarViews>,
  section: RailSection,
) {
  const target = loaded.tabs.find((tab) => sidebarTabSection(tab) === section);
  if (target) return { ...loaded, activeId: target.activeViewId };
  const view: SidebarTreeView = {
    id: `tree-view-${genId()}`,
    name: nextSidebarViewName(loaded.views),
    treeFilter: "",
    statusFilter: null,
    statusFilterIds: null,
    markFilter: null,
    collapsedOverrides: null,
  };
  return {
    views: [...loaded.views, view],
    tabs: [...loaded.tabs, makeSidebarTreeTab(view.id, section)],
    primaryId: loaded.primaryId,
    activeId: view.id,
  };
}

/** Debounce timers for persisting browser-node URLs, keyed by node ID. */
const browserUrlTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Serialized persistent layout. */
interface PersistedLayout {
  openTabs: string[];
  pinnedTabs?: string[];
  paneTrees: Record<string, PaneNode>;
  activeTabId: string | null;
  activeSessionId: string | null;
  focusedPaneId: string | null;
  /**
   * Complete tabs kept alive off the tab bar. Their pane trees, splits, and ephemeral sessions remain intact.
   */
  liveTabs: string[];
  /**
   * Metadata for persisted `eph-` sessions in browser/remote mode. Browser closure detaches without killing,
   * so referenced ephemeral terminals must be restored before reattaching. Desktop mode omits them because
   * application exit terminates their processes.
   */
  ephemeralSessions?: Record<string, Session>;
}

/**
 * Whether layout has been restored from local storage. Restore only during the first `loadTree`; later tree
 * refreshes must reconcile current memory state. Reapplying the startup snapshot would discard live background
 * tabs and kill their PTYs.
 */
let layoutRestored = false;

/**
 * Collapse choices made on the public share surface. A visitor must not change the host's sidebar, so these
 * stay in this page and are reapplied over every tree refresh, which otherwise carries the host's values.
 */
const shareCollapsed = new Map<string, boolean>();

function rememberShareCollapse(kind: string, id: string, collapsed: boolean): void {
  if (isShareSurface) shareCollapsed.set(`${kind}:${id}`, collapsed);
}

function applyShareCollapse<T extends { id: string; collapsed?: boolean }>(kind: string, nodes: T[]): T[] {
  if (shareCollapsed.size === 0) return nodes;
  return nodes.map((node) => {
    const collapsed = shareCollapsed.get(`${kind}:${node.id}`);
    return collapsed === undefined ? node : { ...node, collapsed };
  });
}

/**
 * Snapshot the current tabs, split trees, and active state.
 *
 * `keepEphemeral` decides whether `eph-` split leaves survive. Dropping them is right for the routine desktop
 * write, whose processes die with the application, but an explicitly saved workspace keeps them so restored
 * split layouts stay intact.
 */
function buildLayout(keepEphemeral: boolean): PersistedLayout {
  {
    const s = useTermStore.getState();
    const ephemeralIds = new Set(Object.keys(s.ephemeralSessions));
    const stripEphemeral = (t0: PaneNode): PaneNode | null => {
      let t: PaneNode | null = t0;
      for (const sid of collectSessionIds(t0)) {
        if (ephemeralIds.has(sid)) {
          t = t ? removeSession(t, sid) : null;
          if (!t) break;
        }
      }
      return t;
    };
    const usedEphemeral: Record<string, Session> = {};
    const collectEphemeral = (tree: PaneNode) => {
      for (const sid of collectSessionIds(tree)) {
        const eph = s.ephemeralSessions[sid];
        if (eph) usedEphemeral[sid] = eph;
      }
    };
    const openTabs: string[] = [];
    const paneTrees: Record<string, PaneNode> = {};
    for (const tabId of s.openTabs) {
      const t0 = s.paneTrees[tabId];
      if (!t0) continue;
      const t = keepEphemeral ? t0 : stripEphemeral(t0);
      if (t) {
        openTabs.push(tabId);
        paneTrees[tabId] = t;
        if (keepEphemeral) collectEphemeral(t);
      }
    }
    // Persist complete background trees, pruning ephemeral leaves on desktop and empty results everywhere.
    const liveTabs: string[] = [];
    for (const tabId of s.liveTabs) {
      const t0 = s.paneTrees[tabId];
      if (!t0) continue;
      const t = keepEphemeral ? t0 : stripEphemeral(t0);
      if (t) {
        liveTabs.push(tabId);
        paneTrees[tabId] = t;
        if (keepEphemeral) collectEphemeral(t);
      }
    }
    // Clear a desktop ephemeral active session; browser mode preserves it across reopen.
    const activeSessionId =
      s.activeSessionId &&
      (keepEphemeral || !ephemeralIds.has(s.activeSessionId))
        ? s.activeSessionId
        : null;
    return {
      openTabs,
      pinnedTabs: s.pinnedTabs.filter((id) => openTabs.includes(id)),
      paneTrees,
      activeTabId: s.activeTabId,
      activeSessionId,
      focusedPaneId: s.focusedPaneId,
      liveTabs,
      ephemeralSessions: keepEphemeral ? usedEphemeral : undefined,
    };
  }
}

/** Debounces routine layout writes to local storage. */
let saveLayoutTimer: ReturnType<typeof setTimeout> | undefined;
function saveLayoutTick() {
  clearTimeout(saveLayoutTimer);
  saveLayoutTimer = setTimeout(() => {
    // Desktop shells remove ephemeral pane leaves because their processes die with the app. Browser/remote
    // mode preserves them and their metadata because closing a page only detaches from shared server sessions.
    try {
      localStorage.setItem(
        LAYOUT_KEY,
        JSON.stringify(buildLayout(platform.env.isBrowser)),
      );
    } catch {
      /* Ignore unavailable or full local storage. */
    }
  }, 300); // 300 ms debounce.
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** Finds the tab and pane containing a session. */
function locate(
  paneTrees: Record<string, PaneNode>,
  openTabs: string[],
  sessionId: string,
): { tabId: string; paneId: string } | null {
  for (const tabId of openTabs) {
    const t = paneTrees[tabId];
    if (!t) continue;
    const leaf = findBySession(t, sessionId);
    if (leaf) return { tabId, paneId: leaf.paneId };
  }
  return null;
}

/** Prunes pane leaves absent from `valid`; returns `null` when the whole tree becomes empty. */
function pruneTree(
  tree: PaneNode | null | undefined,
  valid: Set<string>,
): PaneNode | null {
  let t: PaneNode | null = tree ?? null;
  if (!t) return null;
  for (const sid of collectSessionIds(t)) {
    if (!valid.has(sid)) {
      t = t ? removeSession(t, sid) : null;
      if (!t) break;
    }
  }
  return t;
}

/** Reconciles pane trees and active/focused state after data changes. Document, browser and task tabs are
 * exempt because they have metadata but no pane tree. */
function reconcileTabs(state: {
  sessions: Session[];
  ephemeralSessions: Record<string, Session>;
  openTabs: string[];
  pinnedTabs?: string[];
  paneTrees: Record<string, PaneNode>;
  activeTabId: string | null;
  lastActiveSessionTabId?: string | null;
  activeSessionId: string | null;
  focusedPaneId: string | null;
  liveTabs: string[];
  docTabs: Record<string, DocTab>;
  browserTabs: Record<string, BrowserTab>;
  taskTabs: Record<string, TaskTab>;
  newSessionTabs: Record<string, NewSessionTab>;
  pluginTabs?: Record<string, PluginTab>;
}) {
  const inPluginTabs = state.pluginTabs ?? {};
  const valid = new Set([
    ...state.sessions.map((s) => s.id),
    ...Object.keys(state.ephemeralSessions),
  ]);
  const rawOpen: Array<
    | { kind: "meta"; tabId: string }
    | { kind: "pane"; tabId: string; tree: PaneNode }
  > = [];
  const seenOpen = new Set<string>();
  for (const tabId of state.openTabs) {
    if (seenOpen.has(tabId)) continue;
    if (
      state.docTabs[tabId] ||
      state.browserTabs[tabId] ||
      state.taskTabs[tabId] ||
      state.newSessionTabs[tabId] ||
      inPluginTabs[tabId]
    ) {
      // Preserve metadata-backed document/browser/task/git tabs without pane trees. A browser tab bound to a
      // tree node uses the node ID and closes when that node is deleted or archived.
      if (
        state.browserTabs[tabId] &&
        !tabId.startsWith("browser-") &&
        !valid.has(tabId)
      ) {
        continue;
      }
      seenOpen.add(tabId);
      rawOpen.push({ kind: "meta", tabId });
      continue;
    }
    const t = pruneTree(state.paneTrees[tabId], valid);
    if (t) {
      seenOpen.add(tabId);
      rawOpen.push({ kind: "pane", tabId, tree: t });
    }
  }
  const rawLive: Array<{ tabId: string; tree: PaneNode }> = [];
  const seenLive = new Set<string>();
  for (const tabId of state.liveTabs ?? []) {
    if (seenOpen.has(tabId) || seenLive.has(tabId)) continue;
    const t = pruneTree(state.paneTrees[tabId], valid);
    if (t) {
      seenLive.add(tabId);
      rawLive.push({ tabId, tree: t });
    }
  }

  // Reserve tab IDs that still belong to metadata tabs or pane trees containing their keying session,
  // then re-key any surviving split tab whose keying session was archived or deleted.
  const reservedKeys = new Set<string>();
  for (const entry of rawOpen) {
    if (entry.kind === "meta" || findBySession(entry.tree, entry.tabId)) {
      reservedKeys.add(entry.tabId);
    }
  }
  for (const entry of rawLive) {
    if (findBySession(entry.tree, entry.tabId) && !reservedKeys.has(entry.tabId)) {
      reservedKeys.add(entry.tabId);
    }
  }
  const renamed = new Map<string, string>();
  const resolvePaneTabKey = (tabId: string, tree: PaneNode): string | null => {
    if (findBySession(tree, tabId)) {
      if (paneTrees[tabId]) return null;
      reservedKeys.add(tabId);
      return tabId;
    }
    const next =
      collectSessionIds(tree).find((sid) => !reservedKeys.has(sid)) ??
      (!reservedKeys.has(tabId) ? tabId : null);
    if (!next || paneTrees[next]) return null;
    reservedKeys.add(next);
    if (next !== tabId) renamed.set(tabId, next);
    return next;
  };

  const paneTrees: Record<string, PaneNode> = {};
  const openTabs: string[] = [];
  for (const entry of rawOpen) {
    if (entry.kind === "meta") {
      openTabs.push(entry.tabId);
      continue;
    }
    const key = resolvePaneTabKey(entry.tabId, entry.tree);
    if (key) {
      paneTrees[key] = entry.tree;
      openTabs.push(key);
    }
  }
  // Remove orphan document/browser/task/git metadata absent from `openTabs`.
  const inOpen = new Set(openTabs);
  const docTabs: Record<string, DocTab> = {};
  for (const [id, d] of Object.entries(state.docTabs)) {
    if (inOpen.has(id)) docTabs[id] = d;
  }
  const browserTabs: Record<string, BrowserTab> = {};
  for (const [id, b] of Object.entries(state.browserTabs)) {
    if (inOpen.has(id)) browserTabs[id] = b;
  }
  const taskTabs: Record<string, TaskTab> = {};
  for (const [id, task] of Object.entries(state.taskTabs)) {
    if (inOpen.has(id)) taskTabs[id] = task;
  }
  const newSessionTabs: Record<string, NewSessionTab> = {};
  for (const [id, draft] of Object.entries(state.newSessionTabs)) {
    if (inOpen.has(id)) newSessionTabs[id] = draft;
  }
  const pluginTabs: Record<string, PluginTab> = {};
  for (const [id, pTab] of Object.entries(inPluginTabs)) {
    if (inOpen.has(id)) pluginTabs[id] = pTab;
  }
  let activeTabId = state.activeTabId
    ? (renamed.get(state.activeTabId) ?? state.activeTabId)
    : null;
  let { activeSessionId, focusedPaneId } = state;
  if (!activeTabId || !openTabs.includes(activeTabId)) {
    activeTabId = openTabs[0] ?? null;
  }
  if (
    activeTabId &&
    (docTabs[activeTabId] ||
      browserTabs[activeTabId] ||
      taskTabs[activeTabId] ||
      newSessionTabs[activeTabId] ||
      pluginTabs[activeTabId])
  ) {
    // Document/browser/task/plugin tabs have no active session or focused pane.
    activeSessionId = null;
    focusedPaneId = null;
  } else {
    const at = activeTabId ? paneTrees[activeTabId] : null;
    if (!at) {
      activeSessionId = null;
      focusedPaneId = null;
    } else if (!activeSessionId || !findBySession(at, activeSessionId)) {
      const leaf = firstLeaf(at);
      activeSessionId = leaf.sessionId;
      focusedPaneId = leaf.paneId;
    }
  }
  // Reconcile background tabs too, dropping invalid leaves, empty trees, and visible duplicates.
  const liveTabs: string[] = [];
  for (const entry of rawLive) {
    const key = resolvePaneTabKey(entry.tabId, entry.tree);
    if (key && !inOpen.has(key)) {
      paneTrees[key] = entry.tree;
      liveTabs.push(key);
    }
  }
  const pinnedTabs =
    state.pinnedTabs !== undefined
      ? Array.from(
          new Set(
            state.pinnedTabs
              .map((id) => renamed.get(id) ?? id)
              .filter((id) => inOpen.has(id)),
          ),
        )
      : undefined;
  let lastActiveSessionTabId =
    state.lastActiveSessionTabId !== undefined
      ? state.lastActiveSessionTabId
        ? (renamed.get(state.lastActiveSessionTabId) ?? state.lastActiveSessionTabId)
        : null
      : undefined;
  if (
    lastActiveSessionTabId !== undefined &&
    (!lastActiveSessionTabId ||
      !inOpen.has(lastActiveSessionTabId) ||
      !paneTrees[lastActiveSessionTabId])
  ) {
    lastActiveSessionTabId =
      activeTabId && paneTrees[activeTabId]
        ? activeTabId
        : (openTabs.find((id) => paneTrees[id] != null) ?? null);
  }
  return {
    paneTrees,
    openTabs,
    ...(pinnedTabs !== undefined ? { pinnedTabs } : {}),
    activeTabId,
    ...(lastActiveSessionTabId !== undefined ? { lastActiveSessionTabId } : {}),
    activeSessionId,
    focusedPaneId,
    liveTabs,
    docTabs,
    browserTabs,
    taskTabs,
    newSessionTabs,
    pluginTabs,
  };
}

/** Every persisted row hidden when a session root is archived, including nested child sessions. */
export function sessionSubtreeIds(sessions: Session[], rootId: SessionId): Set<SessionId> {
  const children = new Map<SessionId, SessionId[]>();
  for (const session of sessions) {
    if (!session.parentSessionId) continue;
    const siblings = children.get(session.parentSessionId) ?? [];
    siblings.push(session.id);
    children.set(session.parentSessionId, siblings);
  }
  const ids = new Set<SessionId>();
  const pending = [rootId];
  while (pending.length > 0) {
    const id = pending.pop()!;
    if (ids.has(id)) continue;
    ids.add(id);
    pending.push(...(children.get(id) ?? []));
  }
  return ids;
}

/** Selected tree node. */
export interface SelNode {
  id: string;
  kind: NodeKind;
}

/**
 * Browser tab parallel to `DocTab`. It has no pane tree or session, so session reuse never replaces it and
 * layout persistence omits it. Content lives in a native child WebView tied to `BrowserView` mount/unmount.
 * Desktop only.
 */
export interface BrowserTab {
  /** `"browser-" + genId()`, used in `openTabs`. */
  id: string;
  /** Current URL from `browser://state`; new tabs start at `about:blank`. */
  url: string;
  /** Tab title; currently the URL host. */
  title: string;
  /** Loading state used to switch the refresh/stop control. */
  loading: boolean;
  /**
   * Hides the navigation toolbar and quick-access bar so the page fills the pane. Set for standalone
   * pages where browser chrome would be in the way.
   */
  chromeHidden: boolean;
  /** Browser tab that opened this one through a page popup; the standalone back control prefers it. */
  openerTabId?: string;
  /** URL of the page that opened this tab; the standalone back control falls back to navigating here. */
  openerUrl?: string;
}

/**
 * Tab showing one of a conversation's background tasks, parallel to `DocTab` and `BrowserTab`: no pane
 * tree, no session of its own, so session reuse never replaces it. Client-local: neither persisted across
 * restart (the process behind it is gone by then) nor published to mirror peers, who lack the conversation's
 * context. Live content stays in the mounted `TaskView`, which subscribes to the session's chat events itself.
 */
export interface TaskTab {
  /** `"task-" + genId()`, used in `openTabs`. */
  id: string;
  /** The conversation the task belongs to. */
  sessionId: string;
  /** The backend's task_id, the key into `extras.backgroundTasks`. */
  taskId: string;
  /** Static title chosen when the tab opened; the live "Phase: agent" line stays inside the view. */
  title: string;
  /** "local_workflow", "local_agent", "local_bash" or empty; picks the tab icon. */
  taskType: string;
  /** The task as the opener saw it, for the first paint before the view's own snapshot arrives. */
  seed?: ChatBackgroundTask;
  /** The exact pane to restore when leaving this task, including through a mirrored layout. */
  returnTabId?: string;
  returnPaneId?: string;
}

/**
 * Tab for setting up a new agent session: location, agent, model, view and a first task. Like `TaskTab` it has
 * no pane tree and is client-local: not persisted across restart and not published to mirror peers. The form
 * itself lives in the mounted `NewSessionView`; the tab only records where the session will be created.
 */
export interface NewSessionTab {
  /** `"new-session-" + genId()`, used in `openTabs` and the tab's URL. */
  id: string;
  projectId: string;
  groupId: string | null;
  /** Session the new one is created under, or null for the project or group root. */
  parentSessionId: string | null;
  /** Existing worktree directory to bind the new session to, when opened from a worktree row. */
  worktreePath?: string | null;
  /** The pane to return to when this tab closes without creating anything. */
  returnTabId?: string;
  returnPaneId?: string;
}

/** Where a new-session tab creates its session. */
export interface NewSessionTarget {
  projectId: string;
  groupId?: string | null;
  parentSessionId?: string | null;
  worktreePath?: string | null;
}

export const PLUGIN_TAB_ID_PREFIX = "plugin:";

export const makePluginTabId = (pluginId: string, subKey = "main"): string =>
  `${PLUGIN_TAB_ID_PREFIX}${pluginId}:${subKey}`;

export function parsePluginTabId(
  tabId: string,
): { pluginId: string; subKey: string } | null {
  if (!tabId.startsWith(PLUGIN_TAB_ID_PREFIX)) return null;
  const rest = tabId.slice(PLUGIN_TAB_ID_PREFIX.length);
  const sep = rest.indexOf(":");
  if (sep <= 0 || sep === rest.length - 1) return null;
  return { pluginId: rest.slice(0, sep), subKey: rest.slice(sep + 1) };
}

/** First-class center-pane plugin tab owned by termStore so focus, shortcuts, ordering, and keep-alive stay unified. */
export interface PluginTab {
  id: string;
  pluginId: string;
  subKey: string;
  /** True when synced from `host.setTabs(...)`; false for standard host-managed plugin tabs. */
  managed: boolean;
  route: string;
  params: Record<string, string>;
  label?: string;
  tooltip?: string;
  href?: string;
  icon?: "folder" | "trash" | "plugin";
  dirty?: boolean;
  onActivate?: () => void;
  onClose?: () => void;
  contextMenu?: MenuItem[];
  returnTabId?: string;
  returnPaneId?: string;
}

export interface UpsertPluginTabInput {
  pluginId: string;
  subKey?: string;
  managed?: boolean;
  route?: string;
  params?: Record<string, string>;
  label?: string;
  tooltip?: string;
  href?: string;
  icon?: "folder" | "trash" | "plugin";
  dirty?: boolean;
  contextMenu?: MenuItem[];
  activate?: boolean;
}

export interface ManagedPluginTabSyncItem {
  subKey: string;
  label: string;
  tooltip?: string;
  active: boolean;
  href: string;
  route: string;
  params: Record<string, string>;
  icon?: "folder" | "trash" | "plugin";
  dirty?: boolean;
  onActivate: () => void;
  onClose: () => void;
  contextMenu?: MenuItem[];
}

const closingManagedPluginTabIds = new Set<string>();

/** Target for the unified Git merge dialog: an entity ID or an explicit repository/worktree path. */
export type MergeTarget = SessionId | { repoDir: string; displayName?: string };

/** Restore a task's source only within the selected tab; other navigation keeps the first-leaf fallback. */
function taskReturnLeaf(tree: PaneNode, tabId: string, task?: Pick<TaskTab, "returnTabId" | "returnPaneId">) {
  const source = task?.returnTabId === tabId && task.returnPaneId
    ? findLeaf(tree, task.returnPaneId)
    : null;
  return source ?? firstLeaf(tree);
}

/**
 * Document tab parallel to terminal pane-tree tabs. It has no pane tree or session, so session reuse cannot
 * replace it and persistence omits it. File content stays in the mounted `DocView`; plans hold an in-memory proposal.
 */

interface TermStore {
  // Persistent structure loaded from SQLite.
  projects: Project[];
  groups: Group[];
  /** Last failed sidebar mutation, displayed until dismissed or a successful retry. */
  treeMutationError: string | null;
  sessions: Session[];
  /** Archived sessions loaded on demand for the knowledge-base Collections view. */
  archivedSessions: Session[];
  /** False until the first `loadTree` resolves, so the sidebar can avoid flashing the empty state at startup. */
  treeLoaded: boolean;

  // In-memory runtime state.
  runtimes: Record<SessionId, SessionRuntime>;
  /** Session restart generation; incrementing forces `TerminalView` reconstruction. */
  epochs: Record<SessionId, number>;
  /** Ephemeral split sessions that are neither persisted nor listed in the sidebar. */
  ephemeralSessions: Record<SessionId, Session>;
  /**
   * Sessions restored from a saved workspace that have no process yet. `CenterPane` renders a placeholder
   * instead of mounting `TerminalView`, because mounting a terminal always spawns a PTY; restoring a whole
   * workspace would otherwise launch every shell at once. `wakeSession` clears the flag on demand.
   */
  dormantSessions: Record<SessionId, true>;
  /** Each session's `vrun` commands that are still running, as the backend's session records report them. */
  backgroundRuns: Record<SessionId, BackgroundRun[]>;
  /** Initial prompt pending for a spawned child, consumed by `usePtySession` after startup. */
  pendingPrompts: Record<SessionId, string>;
  /** One-shot model/effort carried from a cleared chat into its fresh replacement. */
  pendingChatStarts: Record<SessionId, { model?: string; effort?: string }>;
  /** FIFO spawn-confirmation queue processed one item at a time by `SpawnConfirmModal`. */
  pendingSpawns: SpawnRequest[];
  spawnReceipts: Record<string, SpawnReceipt>;
  /** Target for the open merge dialog (entity ID or explicit directory), or `null`. */
  mergeTarget: MergeTarget | null;
  // Center tabs and split panes.
  openTabs: SessionId[]; // Visible tabs, identified by root session ID.
  activeTabId: SessionId | null; // Current tab.
  /**
   * Most recently active session tab, including scratch terminals but excluding document/browser tabs.
   * Single-tab mode reuses this slot when the current tab is not a session, preserving document/browser tabs.
   */
  lastActiveSessionTabId: SessionId | null;
  paneTrees: Record<SessionId, PaneNode>; // Pane tree for each tab.
  activeSessionId: SessionId | null; // Session in the focused pane.
  /** Currently viewed session in the mobile single-session layout, used for read-sync and banner suppression. */
  mobileActiveSessionId: SessionId | null;
  /** Local navigation intent, including repeated opens of the already focused session. */
  sessionOpenRequest: { sessionId: string; revision: number } | null;
  /**
   * One-shot sidebar reveal suppression for newly created, spawned, or forked sessions. It prevents an
   * automatic scroll from disrupting the user immediately after the new terminal opens. `ProjectTree` consumes it.
   */
  revealSuppressId: SessionId | null;
  /** Project requested by `vela <path>` for sidebar reveal; consumed by `ProjectTree`. */
  revealProjectId: string | null;
  /** Session the sidebar was asked to scroll to; consumed by the active pane of the shown section's `ProjectTree`. */
  revealSessionId: SessionId | null;
  focusedPaneId: string | null; // Currently focused pane.
  /**
   * Complete tabs kept alive off the tab bar; their pane trees remain mounted and restore intact.
   */
  liveTabs: SessionId[];
  /**
   * Pinned tabs opened explicitly in a new tab or as scratch terminals. Single-tab reuse never replaces them;
   * only the one unpinned session slot is reusable.
   */
  pinnedTabs: SessionId[];
  /**
   * Status notice after automatic background-tab eviction. Timestamp retriggers notices for repeated labels.
   */
  liveEvictNotice: { label: string; at: number } | null;
  /**
   * Set when the background limit is exceeded but all tabs are active, prompting rather than killing automatically.
   */
  liveEvictAsk: boolean;
  /** Metadata for `doc-` entries in `openTabs`. */
  docTabs: Record<string, DocTab>;
  /**
   * Documents shown in the panel beside a conversation (`vartifact`). They use the same view and actions as
   * document tabs but are not tabs: never in `openTabs`, not persisted, and closed with the panel.
   */
  dockDocs: Record<string, DocTab>;
  /** Metadata for `browser-` entries in `openTabs`. */
  browserTabs: Record<string, BrowserTab>;
  /** Metadata for `task-` entries in `openTabs`. Client-local, see `TaskTab`. */
  taskTabs: Record<string, TaskTab>;
  /** Metadata for `new-session-` entries in `openTabs`. Client-local, see `NewSessionTab`. */
  newSessionTabs: Record<string, NewSessionTab>;
  /** Metadata for `plugin:` entries in `openTabs`. Client-local, see `PluginTab`. */
  pluginTabs: Record<string, PluginTab>;

  // Mirror mode: one shared arrangement across every client of this service (see mirrorSync.ts).
  /**
   * Whether clients follow one shared layout. Host-controlled through the remote-access panel and broadcast,
   * so every client agrees; a remote client reads it but cannot change it.
   */
  mirrorEnabled: boolean;
  /**
   * How many remote clients are attached to this service right now, as reported by the backend.
   *
   * The host does not appear in its own count: it talks over IPC and opens no WebSocket. So on a host any
   * non-zero value means somebody else is on the other end — which, with mirroring on, is somebody whose
   * tab and split changes land in this window.
   */
  remoteClients: number;
  /**
   * Who those clients are, in arrival order. Empty while nobody is attached, and entries carry no name on
   * the plaintext connection paths, which report no identity.
   */
  remoteClientList: RemoteClient[];
  /**
   * The session a peer's layout just activated here, or null. Its terminal view skips its one automatic
   * focus and clears this, so a peer switching tabs rearranges the window without pulling the keyboard
   * away from whoever is typing in it.
   *
   * A marker rather than a "recently applied" timestamp: a peer dragging a divider publishes a frame every
   * 150 ms, and any time window would then cover the whole drag, leaving this window's own tab switches
   * unfocused for as long as the peer keeps moving.
   */
  mirrorFocusSessionId: SessionId | null;

  // Other UI state.
  leftCollapsed: boolean;
  /**
   * Show a section's pane group in the sidebar, creating it with a single pane the first time. Every group keeps its
   * own splits, sizes and per-pane conditions while hidden. Picking the section already shown hides or shows the
   * sidebar instead.
   */
  pickSidebarSection: (section: RailSection) => void;
  /** Choose the section a fresh launch opens on; `null` goes back to Projects. */
  setDefaultSidebarSection: (section: DefaultViewSection | null) => void;
  /** Save the customized activity-bar order and dividers; `null` restores the default layout. */
  setSidebarRailLayout: (layout: RailLayoutEntry[] | null) => void;
  /** Shows or hides the Mobile App entry in the left activity bar. */
  setShowMobileRail: (show: boolean) => void;
  /** Hides or shows the Viewed indicator dot and inactive status-bar Viewed count. */
  setQuietViewedIndicator: (quiet: boolean) => void;
  /** Sets the default checked state for deleting native agent conversations in delete dialogs. */
  setDeleteNativeAgentSession: (enabled: boolean) => void;
  /**
   * Show the section a session belongs to (Projects, Tasks or Chat) without hiding the sidebar, then scroll the
   * section's active pane to the session, expanding its collapsed ancestors there.
   */
  revealSession: (id: SessionId) => void;
  rightCollapsed: boolean;
  leftWidth: number;
  rightWidth: number;
  bottomExpanded: boolean;
  theme: Theme;
  /** Saved desktop sidebar projections. The original tree is the initial primary projection. */
  sidebarTreeViews: SidebarTreeView[];
  /** Legacy persisted layout retained only so existing local data can still be loaded without data loss. */
  sidebarTreeTabs: SidebarTreeTab[];
  primarySidebarTreeViewId: string;
  /** Legacy persisted active projection; the desktop sidebar always renders the primary projection. */
  activeSidebarTreeViewId: string;
  /** Primary-view aliases retained for global status-bar actions and the mobile session list. */
  treeFilter: string;
  /**
   * Multi-select sidebar status filter using OR semantics, or `null` for all.
   * `asking` includes sessions with unread notifications.
   */
  statusFilter: AgentState[] | null;
  /**
   * Matching IDs captured when a filter is activated. When enabled, dynamic additions union new matches into this
   * snapshot; stale matches remain visible until the filter changes, preserving the original stable-membership logic.
   */
  statusFilterIds: Record<string, true> | null;
  /**
   * Single-select sidebar marker filter holding the marker emoji, or `null` for all. Unlike the status filter this
   * needs no snapshot: markers change only when the user sets one, so live filtering cannot make a row vanish
   * under the pointer.
   */
  markFilter: string | null;
  searchOpen: boolean;
  /** Whether the notification-permission guidance dialog is open. */
  notifyGuideOpen: boolean;
  setNotifyGuideOpen: (v: boolean) => void;
  /** Whether the global session-content search overlay is open. */
  globalSearchOpen: boolean;
  /** Whether the browser-mode project-directory picker is open. */
  dirPickerOpen: boolean;
  /** Whether the create-project dialog is visible. */
  createProjectModalOpen: boolean;
  /** Shared open state for the Settings dialog and native menu command. */
  settingsOpen: boolean;
  /** Shared open state for the Share dialog and native menu command. */
  shareOpen: boolean;
  /** Whether the error-log panel is open. */
  errorLogOpen: boolean;
  /** Whether the cross-platform Git clone dialog is open. */
  cloneModalOpen: boolean;
  /** Browser-mode Save As request. `DocView` creates it and `SaveAsModal` resolves the selected path. */
  saveAsRequest: {
    defaultName: string;
    resolve: (path: string | null) => void;
  } | null;

  // Sidebar multi-selection.
  selection: SelNode[];
  selectionAnchor: string | null;

  // Right-panel inspection target, driven by the last focused session, project, or group.
  inspectTarget: SelNode | null;

  // Sessions with recent system notifications, mapped to notification timestamps.
  notifications: Record<SessionId, number>;
  /**
   * Session the user marked Pending while it was the active one. The two-second read delay skips it until
   * another session becomes active; otherwise the marker would clear itself right after being set.
   */
  unreadHold: SessionId | null;
  // Whether the application window is focused.
  windowFocused: boolean;
  // Persisted system-notification sound setting, enabled by default.
  soundEnabled: boolean;
  // Persisted system-notification setting; disabling it preserves unread indicators and Dock badges.
  notifyEnabled: boolean;
  // Persisted automatic cleanup for temporary pasted images, enabled by default.
  cleanPastedImages: boolean;
  // Persisted session-recording setting. Backend spawn applies it; plain Terminal sessions are never recorded.
  recordSessions: boolean;

  // Vlinx appearance settings, driven by `data-*` attributes and persisted in `vlx-settings`.
  darkStyle: DarkStyle;
  lightStyle: LightStyle;
  darkAccent: AccentName;
  lightAccent: AccentName;
  accent: AccentChoice;
  density: Density;
  paneStyle: PaneStyle;
  dividerStyle: DividerStyle;
  navLayout: NavLayout;
  inspectorTab: InspectorTab;
  settingsTab: SettingsTab;
  /** Single-tab mode: reuse the session slot and keep replaced tabs alive in the background. */
  singleTabMode: boolean;
  /** Terminal renderer: stable DOM or accelerated WebGL with GPU context limits. */
  termRenderer: TermRenderer;
  /** Optional full redraw when returning to a tab, for GPU artifacts or blank frames. */
  redrawOnReveal: boolean;
  /** Foreground-priority output scheduling; background terminals are coalesced and throttled. */
  outputScheduler: boolean;
  /** Log composer keystrokes slower than `inputLatencyThresholdMs` to the diagnostic log. */
  inputLatencyLog: boolean;
  inputLatencyThresholdMs: number;
  /** Automatically append newly matching sessions to active sidebar status filters. */
  dynamicStatusFilter: boolean;
  /** Configurable limit for background live tabs. */
  maxLiveTabs: number;
  /** Default shell path/name for scratch terminals; empty means system default. Explicit creation flows may override it. */
  defaultShell: string;
  /** Platform shells discovered once at startup for the inline selector. */
  shells: ShellOption[];
  /** Interface font size in pixels, or `null` to follow density. */
  uiFontSize: number | null;
  /** Interface font family, or `null` for the bundled Inter stack. */
  uiFontFamily: string | null;
  /** Monospace font for code, paths and diffs outside the terminal, or `null` for the default stack. */
  uiMonoFontFamily: string | null;
  /** Terminal monospace font, applied live to all terminals. */
  termFontFamily: string | null;
  /** Terminal font size in pixels, applied live to all terminals. */
  termFontSize: number;
  termLineHeight: number;
  leftOptionAsMeta: boolean;
  rightOptionAsMeta: boolean;
  chatFontFamily: string | null;
  /** Conversation code font, or `null` to follow `uiMonoFontFamily`. */
  chatCodeFontFamily: string | null;
  /** Conversation font size in pixels, or `null` to follow the active display-size preset. */
  chatFontSize: number | null;
  chatLineHeight: number;
  /** Conversation letter spacing in pixels, or `null` for automatic. */
  chatLetterSpacing: number | null;
  /** Enable live Markdown editing in desktop chat composers. */
  markdownComposer: boolean;
  /** Maximum size in MB that conversation images are compressed down to before sending. */
  chatImageMaxMb: ChatImageMaxMb;
  chatPromptSuggestions: boolean;
  /** Custom global shortcut overrides by action ID. */
  shortcutOverrides: Record<string, string>;
  /** Default arguments and permission mode by agent type, applied when new sessions omit them. */
  agentDefaults: Record<string, AgentDefaultConfig>;
  /** Whether spawning a child requires confirmation. */
  spawnConfirm: boolean;
  /** Whether Auto Create PR opens a preview confirmation dialog before creating the PR/MR. */
  prConfirmBeforeCreate: boolean;
  /** Default state of the quit dialog's "save workspace" checkbox, remembered from the last exit. */
  saveWorkspaceOnQuit: boolean;
  /** Whether the backend keeps the shared account-usage snapshot fresh on its own. */
  usageAutoRefresh: boolean;
  /** How often the backend refreshes that snapshot, in seconds. */
  usageRefreshSec: number;
  /** Whether conversations stopped by a usage limit continue on their own once it resets. */
  autoContinueAtUsageLimit: boolean;
  /** Whether VelaTerm silently updates its managed agent runtimes in the background when used. */
  autoUpdateManagedAgents: boolean;
  /** Whether the Antigravity quota section in the Info panel shows non-Gemini buckets. */
  usageAntigravityShowOther: boolean;
  /** The backend's one account-usage copy, filled by `usage://changed` and read by the Info panel.
   * Null until the first read returns; sessions never query providers themselves. */
  usage: UsageSnapshot | null;
  /** Image-paste mode, configurable only in the local desktop app. */
  imagePasteMode: ImagePasteMode;
  /** Model a conversation starts on, remembered from the last one picked. */
  chatModel: string;
  /** Model a new conversation starts on, per agent protocol. */
  chatModelByKind: Record<string, string>;
  /** Thinking effort per model, remembered from the last one picked for that model. */
  chatEffortByModel: Record<string, string>;
  /** Whether a new Claude conversation opens with fast mode on, per agent protocol. */
  chatFastModeByKind: Record<string, boolean>;
  /** Whether Claude conversations that never chose otherwise have Claude in Chrome attached. */
  chatChromeDefault: boolean;
  collapseAgentSteps: boolean;
  /** Last launch choices for each planning-workflow role. */
  planExecutePrefs: { plan: PlanExecuteRolePrefs; exec: PlanExecuteRolePrefs; review?: PlanExecuteRolePrefs };
  /** Last agent, model and effort chosen for knowledge-base compilation. */
  memoryPrefs: MemoryPrefs;
  /** Last model and effort chosen per agent in the AI rename dialog. */
  sessionTitlePrefs: SessionTitlePrefs;
  /** Last agent explicitly chosen in the AI rename dialog; empty uses the session's own agent. */
  sessionTitleAgent: SessionKind | "";
  /** Optional global pre-summary selection for `vrefer --ask`. */
  referSummary: ReferSummaryConfig;
  /** Whether the Info panel's Resources section shows the whole-machine group. */
  showSystemResources: boolean;
  /** Whether the This turn section shows the changed-file list instead of the statistics. */
  turnFilesView: boolean;
  /**
   * Info panel sections the user collapsed, keyed by section id. Missing keys are open, matching the
   * sparse persisted map, so a section the user never touched keeps its default expanded state.
   */
  infoCollapsed: Record<string, boolean>;
  /** Composer chips shown inline under the message input, in display order; the rest are off. */
  composerInlineChips: ComposerChipId[];
  /** Revision of the default inline set the saved list has been migrated to. */
  composerInlineChipsRevision: number;
  /** Sidebar section a fresh launch opens on; `null` opens Projects. */
  defaultSidebarSection: DefaultViewSection | null;
  /** Custom activity-bar item order and divider positions; `null` uses the built-in layout. */
  sidebarRailLayout: RailLayoutEntry[] | null;
  /** Whether the Mobile App space icon is shown in the left activity bar. */
  showMobileRail: boolean;
  /** Sidebar order: on keeps the most recently active projects and sessions at the top, off is the manual order. */
  sortByActivity: boolean;
  newSessionsAtTop: boolean;
  limitSidebarSessions: boolean;
  /** Whether hidden files and directories are shown when the project tree displays files. */
  showHiddenProjectFiles: boolean;
  /** Whether Viewed sessions omit the purple status dot and hide the inactive status-bar Viewed count. */
  quietViewedIndicator: boolean;
  /** Whether the delete confirmation dialog defaults to also removing native Codex/Claude/Antigravity conversations. */
  deleteNativeAgentSession: boolean;
  /**
   * Live copy of each persistent session's last activity in milliseconds, keyed by session id. Seeded from the
   * tree snapshot's `lastActiveAt` and advanced immediately by `noteSessionActivity`, so the sidebar reorders
   * without waiting for the coalesced backend write. Ids without activity are absent.
   */
  sessionActivity: Record<SessionId, number>;

  /** Saved agent launch configurations shown in the new-session menu, in menu order. */
  agentPresets: AgentPreset[];

  // Data loading and mutations.
  loadTree: () => Promise<void>;
  /** Reload the preset list; called at startup and on the cross-client presets-changed broadcast. */
  loadAgentPresets: () => Promise<void>;
  importProject: (collectionId?: string | null) => Promise<void>;
  /** Imports a project selected by the browser directory picker. */
  importProjectPath: (rootPath: string) => Promise<void>;
  /** Handles `vela <path>` by importing or reusing, expanding, selecting, and revealing the project. */
  openProjectPath: (rootPath: string, collectionId?: string | null) => Promise<void>;
  /** Creates a collection, optionally under a parent and bound to a working directory, then selects and reveals it. */
  addVirtualProject: (name: string, collectionId?: string | null, workingDir?: string | null) => Promise<void>;
  /** Binds or clears a user collection's working directory and reloads the tree. */
  setCollectionWorkingDir: (projectId: string, workingDir: string | null) => Promise<void>;
  /** Converts a top-level group in a collection into a child collection and reloads the tree. */
  convertGroupToCollection: (groupId: string, name?: string | null) => Promise<Project>;
  /** Attaches an additional folder root to a project or standalone session. */
  addExtraRoot: (kind: "project" | "session", id: string, path: string) => Promise<void>;
  /** Detaches an additional folder root from a project or standalone session. */
  removeExtraRoot: (kind: "project" | "session", id: string, path: string) => Promise<void>;
  /**
   * Expands, selects, and reveals a just-created or just-imported project, clearing sidebar filters. With
   * `keepFilters` the filters stay on; the tree keeps a node that appears under unchanged conditions visible.
   */
  revealFreshProject: (projectId: string, opts?: { keepFilters?: boolean }) => Promise<void>;
  setDirPickerOpen: (open: boolean, collectionId?: string | null) => void;
  /** Opens or closes the create-project dialog. */
  setCreateProjectModalOpen: (open: boolean, collectionId?: string | null) => void;
  /** Opens or closes Settings. */
  setSettingsOpen: (open: boolean) => void;
  /** Opens or closes Share. */
  setShareOpen: (open: boolean) => void;
  /** Opens or closes the error-log panel. */
  setErrorLogOpen: (open: boolean) => void;
  /** Opens or closes the Git clone dialog. */
  setCloneModalOpen: (open: boolean) => void;
  /** Clones into `parentDir` and imports the project. An empty branch uses the remote default. */
  cloneProjectInto: (
    url: string,
    parentDir: string,
    folderName?: string,
    branch?: string,
    operationId?: string,
  ) => Promise<void>;
  /** Browser mode: requests a server-side Save As path, or `null` on cancellation. */
  promptSaveAs: (defaultName: string) => Promise<string | null>;
  /** Creates a group and returns it, so a caller that needs to put sessions inside has its id. */
  addGroup: (
    projectId: string,
    parentGroupId: string | null,
    name: string,
    worktree?: {
      worktreePath?: string | null;
      worktreeBaseRef?: string | null;
    },
  ) => Promise<Group>;
  addSession: (input: tree.CreateSessionInput) => Promise<Session | null>;
  /** Forks current conversation history into a sibling session and opens it without changing the source. */
  forkSession: (id: SessionId) => Promise<void>;
  /** Handles an agent child-spawn request by queuing confirmation or executing immediately. */
  handleSpawnRequest: (req: SpawnRequest) => Promise<void>;
  /** Confirms and executes the first queued spawn using the possibly edited dialog values. */
  confirmSpawn: (req: SpawnRequest) => Promise<void>;
  /** Cancels the first queued spawn without creating a session. */
  cancelSpawn: (requestId?: string) => Promise<void>;
  syncSpawnRequests: () => Promise<void>;
  applySpawnReceipt: (receipt: SpawnReceipt, open?: boolean) => Promise<void>;
  /** Removes a spawn card dismissed by another client. */
  handleSpawnResolved: (requestId: string, legacyPrompt?: string) => void;
  /** Opens branch merge for a session or group target. */
  openMerge: (target: MergeTarget) => void;
  /** Closes branch merge. */
  closeMerge: () => void;
  /** Opens the changes dialog for a working directory. */
  /** Open, or focus and refresh, the changes tab for this comparison, selecting `path` when given. */
  openChanges: (cwd: string, opts?: { path?: string; commit?: string; side?: import("../ipc/commands").GitChangeSide; base?: { from: string; label: string } }) => void;
  /** Select a file in an open changes tab. */
  selectChangesFile: (id: string, path: string | null) => void;
  /** Closes the changes dialog. */
  /** Executes a spawn: creates the child and optional worktree, stores its prompt, and opens it. */
  executeSpawn: (req: SpawnRequest) => Promise<void>;
  /** Consumes a session's pending initial spawn prompt after PTY startup. */
  takePendingPrompt: (id: SessionId) => string | undefined;
  /** Archives a chat and retargets its existing pane to the returned fresh session. */
  clearChatSession: (id: SessionId, model?: string, effort?: string) => Promise<Session>;
  /** Consumes model/effort transferred by `clearChatSession`. */
  takePendingChatStart: (id: SessionId) => { model?: string; effort?: string } | undefined;
  renameNode: (kind: NodeKind, id: string, name: string) => Promise<void>;
  /** Sets or clears a node's emoji marker; passing null clears it. */
  setNodeMark: (
    kind: NodeKind,
    id: string,
    mark: string | null,
  ) => Promise<void>;
  updateSession: (id: string, input: tree.UpdateSessionInput) => Promise<void>;
  /** Converts a node back to a normal session/group after its worktree is deleted, clearing session cwd too. */
  clearNodeWorktree: (kind: NodeKind, id: string) => Promise<void>;
  /** Binds an existing group to a worktree; sessions already in it keep their own cwd. */
  setGroupWorktree: (
    id: string,
    worktreePath: string | null,
    worktreeBaseRef: string | null,
  ) => Promise<void>;
  /** Binds a group to the directory project its later sessions start in, or clears it with null. */
  setGroupProject: (id: string, projectId: string | null) => Promise<void>;
  deleteNode: (kind: NodeKind, id: string, options?: { deleteNative?: boolean }) => Promise<void>;
  deleteMany: (nodes: SelNode[], options?: { deleteNative?: boolean }) => Promise<void>;
  /** Archives a session without deleting data, closing any visible/background tab first. */
  archiveSession: (id: SessionId) => Promise<void>;
  /** Archives many sessions, then reloads and reconciles once to avoid concurrent tree-refresh races. */
  archiveMany: (nodes: SelNode[]) => Promise<void>;
  /** Archives an entire group and keeps a hidden tombstone that returns when any child is restored. */
  archiveGroup: (id: string) => Promise<void>;
  /** Archives a user collection like a group, releasing member projects and keeping a hidden tombstone. */
  archiveCollection: (id: string) => Promise<void>;
  /** Restores an archived session to the normal tree. */
  restoreSession: (id: SessionId) => Promise<void>;
  /** Loads archived sessions. */
  loadArchived: () => Promise<void>;
  /** Opens/closes global session search; the overlay owns debounced querying. */
  setGlobalSearchOpen: (open: boolean) => void;
  selectSingle: (node: SelNode) => void;
  toggleSelect: (node: SelNode) => void;
  setSelection: (nodes: SelNode[], anchor: string | null) => void;
  clearSelection: () => void;
  /** Sets the right-panel inspection target. */
  setInspectTarget: (node: SelNode | null) => void;
  /** Sets or clears one-shot sidebar reveal suppression. */
  setRevealSuppress: (id: SessionId | null) => void;
  setRevealProject: (id: string | null) => void;
  setRevealSession: (id: SessionId | null) => void;
  moveNode: (
    kind: NodeKind,
    id: string,
    targetProjectId: string | null,
    targetGroupId: string | null,
    targetParentSessionId: string | null,
    sortOrder: number,
  ) => Promise<void>;
  /** Moves multiple sessions to one target with increasing sort order, then reloads once and clears selection. */
  moveMany: (
    ids: SessionId[],
    targetProjectId: string,
    targetGroupId: string | null,
    targetParentSessionId: string | null,
    startOrder?: number,
  ) => Promise<void>;
  toggleCollapsed: (
    kind: "project" | "group" | "session",
    id: string,
  ) => Promise<void>;

  // Tabs and splits.
  /** Opens a session by reusing the current slot and backgrounding the replaced tab, unless `newTab` is true. */
  openSession: (id: SessionId, opts?: { newTab?: boolean }) => void;
  setMobileActiveSession: (id: SessionId | null) => void;
  setActiveTab: (tabId: SessionId) => void;
  /** Reorders a tab before or after a target; invalid or unchanged moves are no-ops. */
  reorderTab: (
    tabId: string,
    targetId: string,
    side: "before" | "after",
  ) => void;
  closeTab: (tabId: SessionId) => void;
  /**
   * Ends each background session through its engine and removes the tab without restoring it.
   */
  closeLiveTab: (tabId: string) => void;
  /**
   * Explicitly backgrounds a visible session tab without stopping it. Its pane tree remains mounted; active
   * focus transfers to a neighboring tab and standard overflow eviction applies.
   */
  moveTabToBackground: (tabId: SessionId) => void;
  /** Clears the background-eviction status notice. */
  clearLiveEvictNotice: () => void;
  /** Closes the all-active overflow prompt, whether or not the user evicts a tab. */
  dismissLiveEvictAsk: () => void;
  /**
   * Opens a document tab. Reopening an existing path focuses it and forces a disk reload; otherwise creates one.
   */
  openDocTab: (path: string) => void;
  openPlanTab: (text: string, title: string, cwd?: string) => void;
  /** Creates a document shown beside a conversation and returns its ID; see `dockDocs`. */
  openDockDoc: (path: string) => string;
  /** Removes a document shown beside a conversation, discarding unsaved edits. */
  closeDockDoc: (id: string) => void;
  /** Open, or focus and refresh, the diff tab of `path`, whose repository-relative path under `root` is `relative`. */
  openDiffTab: (path: string, root: string, relative: string) => void;
  /** Creates an untitled plain-text draft whose first Save As establishes path and syntax. */
  newDocTab: () => void;
  /**
   * Opens a tab for one of a conversation's background tasks, or focuses the tab already showing that task.
   */
  openTaskTab: (sessionId: string, task: ChatBackgroundTask) => void;
  hydrateTaskTab: (sessionId: string, task: ChatBackgroundTask) => void;
  /**
   * Opens a New Session tab for a location and returns its ID. With `id`, focuses that tab when it is open,
   * or opens one under that ID (restoring a tab from its URL).
   */
  openNewSessionTab: (target: NewSessionTarget, id?: string) => string;
  /** Moves an open New Session tab to another location, such as when its project is changed. */
  retargetNewSessionTab: (id: string, target: NewSessionTarget) => void;
  /** Opens or updates a host-owned plugin tab in `openTabs` and returns its tab ID. */
  upsertPluginTab: (input: UpsertPluginTabInput) => string;
  /** Updates metadata on an open plugin tab without altering active focus. */
  updatePluginTab: (
    pluginId: string,
    subKey: string,
    patch: Partial<Pick<PluginTab, "label" | "tooltip" | "route" | "params" | "href" | "icon" | "dirty" | "contextMenu">>,
  ) => void;
  /** Reconciles `host.setTabs(...)` descriptors into `openTabs`, trusting `active` only while `routeActive` holds. */
  syncManagedPluginTabs: (pluginId: string, nextTabs: ManagedPluginTabSyncItem[], routeActive: boolean) => void;
  /** Closes every open tab belonging to `pluginId`, restoring the prior tab if one of them was active. */
  closePluginTabsByPlugin: (pluginId: string) => void;
  /** Applies Save As path/title/kind and converts a draft to normal read/write mode. */
  setDocTabPath: (id: string, path: string) => void;
  /** Refreshes a document by incrementing its reload nonce. */
  refreshDocTab: (id: string) => void;
  /** Toggles a document tab's edit mode. */
  setDocTabMode: (id: string, mode: DocTab["mode"]) => void;
  /** Sets the viewport an artifact tab previews at. */
  setDocTabViewport: (id: string, viewport: NonNullable<DocTab["viewport"]>) => void;
  /** Marks or clears unsaved document changes. */
  setDocTabDirty: (id: string, dirty: boolean) => void;
  /** Requests document closure; clean tabs close immediately and dirty tabs prompt. */
  requestCloseDocTab: (id: string) => void;
  /** Cancels a pending document close. */
  cancelCloseDocTab: (id: string) => void;
  /**
   * Opens a new browser tab without deduplication, starting blank when no URL is supplied.
   * `chromeHidden` drops the navigation toolbar and quick-access bar for standalone pages; `openerTabId`
   * and `openerUrl` record the page that opened this tab so its back control can return there.
   */
  openBrowserTab: (
    url?: string,
    opts?: { chromeHidden?: boolean; openerTabId?: string; openerUrl?: string },
  ) => void;
  /** Merges URL, title, and loading patches from `browser://state`. */
  applyBrowserState: (
    id: string,
    patch: Partial<Pick<BrowserTab, "url" | "title" | "loading">>,
  ) => void;
  focusPane: (paneId: string, sessionId: SessionId) => void;
  /** Create a split pane. `source` only feeds the diagnostic trail in splitTrace. */
  splitNew: (
    direction: "horizontal" | "vertical",
    source?: SplitSource,
  ) => Promise<void>;
  /** Show an existing session in a new split next to a pane of the active tab (the focused pane by default),
   *  moving it out of any other tab without restarting it. `before` places it left of or above the pane. Falls
   *  back to opening a new tab when the active tab has no panes. */
  openSessionInSplit: (
    sessionId: SessionId,
    direction: "horizontal" | "vertical",
    opts?: { paneId?: string; before?: boolean; source?: SplitSource },
  ) => void;
  /** Show an existing session in a pane of the active tab (the focused pane by default). The pane's previous
   *  named session keeps running in a background tab; a scratch terminal is closed. */
  openSessionInPane: (sessionId: SessionId, paneId?: string) => void;
  /** Tile two to four existing sessions evenly in a new pinned tab, moving them out of their current tabs. */
  tileSessions: (sessionIds: SessionId[]) => void;
  closePane: () => void;
  closeSession: (sessionId: SessionId) => void;
  collapseToFocused: () => void;
  /** Persists an ephemeral session under its existing ID, preserving the running PTY and context. An optional
   * target override is used for drag-and-drop placement. */
  persistSession: (
    id: SessionId,
    override?: {
      projectId: string;
      groupId: string | null;
      parentSessionId: string | null;
    },
  ) => Promise<void>;
  /** Persists a `browser-` draft as a Browser tree node with a new node ID, reloading the current URL while
   * preserving shared persistent login state. */
  persistBrowserDraft: (
    tabId: string,
    override?: {
      projectId: string;
      groupId: string | null;
      parentSessionId: string | null;
    },
  ) => Promise<void>;
  /** Renames an ephemeral session, browser, or document draft in memory only. */
  renameScratch: (id: SessionId, name: string) => void;
  pruneEphemeral: () => void;
  setRuntime: (id: SessionId, partial: Partial<SessionRuntime>) => void;
  /** Processes backend status signals into agent state and optional system notifications. */
  applyStatusSignal: (id: SessionId, signal: StatusSignal) => void;
  /**
   * Arbitrates frontend screen detection using the effective-state priority chain.
   */
  applyScreenDetection: (id: SessionId, screen: ScreenDetection) => void;
  restartSession: (id: SessionId) => Promise<void>;
  /** Start a dormant restored session, mounting its terminal and spawning the process. */
  wakeSession: (id: SessionId) => void;
  /**
   * Choose how a session is driven: its own terminal interface, or the chat engine.
   *
   * This one does change what runs — the engine being left is stopped — but not the conversation, which
   * both engines read and write in the same place.
   */
  setSessionEngineMode: (id: SessionId, engine: SessionEngine) => Promise<void>;
  /**
   * Write the current tabs, split trees, and active state so the next launch can restore them. Called from the
   * quit dialog when the user opts in, and deliberately synchronous so the snapshot lands before the process exits.
   */
  saveWorkspaceSnapshot: () => void;

  // Notification navigation.
  /** Records window focus changes. */
  setWindowFocused: (focused: boolean) => void;
  /** Clears notification markers for missing sessions when the window returns to the foreground. */
  focusReturned: () => void;
  /** Reports that a session has been read, clearing its marker on every client. */
  clearNotification: (id: SessionId) => void;
  /** Reports every marked session as read, clearing all dots and the Dock badge everywhere. */
  clearAllNotifications: () => void;
  /**
   * Sets sessions' review status by hand from the session menu: `viewed` clears the unread marker, `pending`
   * raises it without a system notification. Both apply on every client.
   */
  markSessionsReview: (ids: readonly SessionId[], status: "viewed" | "pending") => void;
  /** Mutes or unmutes sessions so muted sessions never enter Pending or trigger notifications. */
  setSessionsMuted: (ids: readonly SessionId[], muted: boolean) => Promise<void>;
  /** Clears everything the Dock badge counts: unread markers and undecided spawn cards. */
  clearAllBadges: () => void;
  /** Merges a batch of authoritative session records from the backend into local state. */
  applySessionStates: (batch: SessionStateBatch) => void;
  /** Marks a session unread locally and pops one system notification for that rising edge. */
  raiseUnread: (id: SessionId, body: string, title?: string | null) => void;
  /** Reads every authoritative session record at once, for connect and reconnect. */
  syncSessionStates: () => Promise<void>;

  // Layout.
  toggleLeft: () => void;
  toggleRight: () => void;
  /** Record the host's mirror-mode switch. Turning it off leaves the current arrangement in place. */
  setMirrorEnabled: (enabled: boolean) => void;
  /** Record how many remote clients the backend currently has attached. */
  setRemoteClients: (count: number, clients?: RemoteClient[]) => void;
  /** Adopt an arrangement published by another client. Never spawns or kills anything by itself. */
  applyMirrorLayout: (layout: MirrorLayout) => void;
  resizeLeft: (deltaX: number) => void;
  resizeRight: (deltaX: number) => void;
  toggleBottom: () => void;
  toggleTheme: () => void;
  /** Sets the explicit light/dark mode. */
  setTheme: (mode: Theme) => void;
  /** Toggles persisted notification sounds. */
  toggleSound: () => void;
  /** Toggles persisted system notifications. */
  toggleNotify: () => void;
  /** Sets cross-shell automatic cleanup for pasted images. */
  setCleanPastedImages: (v: boolean) => void;
  /** Sets cross-shell session recording; backend spawn applies it and plain terminals remain excluded. */
  setRecordSessions: (v: boolean) => void;
  /** Copies one sidebar projection into a recursively splittable pane below or beside it. */
  splitSidebarTreeView: (
    direction: SidebarSplitDirection,
    sourceViewId?: string,
  ) => string;
  /** Removes one non-primary projection and promotes its sibling in the recursive split tree. */
  deleteSidebarTreeView: (id: string) => void;
  /** Marks the projection that receives subsequent pane-local commands. */
  setActiveSidebarTreeView: (id: string) => void;
  /** Resizes one node in the recursive sidebar split tree. */
  resizeSidebarTreeSplit: (
    tabId: string,
    splitPaneId: string,
    sizes: [number, number],
  ) => void;
  setSidebarTreeViewFilter: (id: string, q: string) => void;
  setSidebarTreeViewStatusFilter: (id: string, st: AgentState) => void;
  /** Adds newly matching sessions to an active status filter without removing stale members. */
  appendSidebarTreeViewStatusMatches: (id: string) => void;
  /** Replaces one view's retained status snapshot with the sessions matching right now. */
  refreshSidebarTreeViewStatusMatches: (id: string) => void;
  /**
   * Re-evaluates a single session against one view's active status filter, adding it to the retained snapshot
   * when it still matches and dropping it when it no longer does.
   */
  refreshSidebarTreeViewStatusMatch: (id: string, sessionId: string) => void;
  toggleSidebarChronological: (id: string) => void;
  setSidebarTreeViewMarkFilter: (id: string, mark: string | null) => void;
  /**
   * Records one node's collapse state inside a split-off projection. The primary view keeps using
   * `toggleCollapsed`, which writes the shared state to the database.
   */
  setSidebarTreeViewCollapsed: (
    id: string,
    nodeId: string,
    collapsed: boolean,
  ) => void;
  setTreeFilter: (q: string) => void;
  /**
   * Replaces the primary sidebar's status filter with one state. Selecting that sole state again
   * disables status filtering.
   */
  setStatusFilter: (st: AgentState) => void;
  /** Sets the single-select sidebar marker filter; selecting the same marker again clears it. */
  setMarkFilter: (mark: string | null) => void;
  openSearch: () => void;
  closeSearch: () => void;

  // Persisted Vlinx appearance settings applied through `data-*` attributes.
  setDarkTheme: (style: DarkStyle) => void;
  /** Choose the theme each mode uses, without switching modes. */
  setDarkStyle: (style: DarkStyle) => void;
  setLightStyle: (style: LightStyle) => void;
  setDarkAccent: (v: AccentName) => void;
  setLightAccent: (v: AccentName) => void;
  setAccent: (v: AccentChoice) => void;
  setDensity: (v: Density) => void;
  setPaneStyle: (v: PaneStyle) => void;
  setDividerStyle: (v: DividerStyle) => void;
  setNavLayout: (v: NavLayout) => void;
  setInspectorTab: (v: InspectorTab) => void;
  setSettingsTab: (v: SettingsTab) => void;
  /** Toggles persisted single-tab mode. */
  setSingleTabMode: (v: boolean) => void;
  /** Toggles confirmation before spawning child sessions. */
  setSpawnConfirm: (v: boolean) => void;
  setPrConfirmBeforeCreate: (v: boolean) => void;
  /** Remembers the quit dialog's "save workspace" choice as the default for the next exit. */
  setSaveWorkspaceOnQuit: (v: boolean) => void;
  /** Sets persisted image-paste mode for subsequent local desktop pastes. */
  setImagePasteMode: (v: ImagePasteMode) => void;
  /** Remember the model a conversation should start on. */
  setChatModel: (kind: SessionKind, model: string) => void;
  /** Remember the effort chosen for one model; an empty effort forgets it. */
  setChatEffort: (model: string, effort: string) => void;
  /** Remember whether new conversations of this agent open with fast mode on. */
  setChatFastMode: (kind: SessionKind, enabled: boolean) => void;
  /** Remember whether Claude conversations that never chose otherwise have Claude in Chrome attached. */
  setChatChromeDefault: (enabled: boolean) => void;
  setCollapseAgentSteps: (enabled: boolean) => void;
  /** Remember the agent, model or effort chosen for one planning-workflow role; null clears a field. */
  setPlanExecuteRolePrefs: (
    role: "plan" | "exec" | "review",
    patch: { agent?: SessionKind | null; model?: string | null; effort?: string | null },
  ) => void;
  /** Remember the agent, model or effort chosen for knowledge-base compilation; null clears a field. */
  setMemoryPrefs: (patch: { agent?: SessionKind | null; model?: string | null; effort?: string | null }) => void;
  /** Remember the model or effort chosen for one agent in the AI rename dialog. */
  setSessionTitlePrefs: (agent: SessionKind, patch: { model?: string; effort?: string }) => void;
  /** Remember the agent explicitly chosen in the AI rename dialog. */
  setSessionTitleAgent: (agent: SessionKind) => void;
  /** Updates the one global Agent/model/effort selection used for reference pre-summaries. */
  setReferSummary: (patch: Partial<ReferSummaryConfig>) => void;
  /** Shows or hides the whole-machine rows in the Info panel's Resources section. */
  setShowSystemResources: (v: boolean) => void;
  setTurnFilesView: (v: boolean) => void;
  /** Collapses or expands one Info panel section by id, persisting the choice across sessions and shells. */
  toggleInfoSection: (id: string) => void;
  /** Replaces the ordered list of composer chips shown inline; chips left out are off. */
  setComposerInlineChips: (ids: ComposerChipId[]) => void;
  /** Switches the sidebar between the activity order and the manual order, persisted like the other preferences. */
  setSortByActivity: (v: boolean) => void;
  setNewSessionsAtTop: (v: boolean) => void;
  setLimitSidebarSessions: (v: boolean) => void;
  /** Toggles visibility of hidden files and directories in the project tree's file mode. */
  setShowHiddenProjectFiles: (v: boolean) => void;
  /**
   * Records activity on a persistent session: advances the live copy and asks the backend to persist the stamp.
   * Called by the two input paths (terminal input, chat submission) and by the agent-state observer. Reading is
   * not activity: opening a session, switching to its tab or focusing its pane records nothing, so a session
   * the user only looks at keeps its place. Calls for the same session within one second are ignored (one
   * burst counts once); ids that are not in the tree (drafts, browser tabs) are ignored; on the share surface
   * it does nothing. `now` exists for tests.
   */
  noteSessionActivity: (id: SessionId, now?: number) => void;
  /** Turns the backend's automatic usage polling on or off. */
  setUsageAutoRefresh: (v: boolean) => void;
  /** Sets how often the backend refreshes the usage snapshot, in seconds. */
  setUsageRefreshSec: (v: number) => void;
  /** Turns automatic continuation after a usage limit resets on or off. */
  setAutoContinueAtUsageLimit: (v: boolean) => void;
  /** Turns background auto-updates for VelaTerm-managed agent runtimes on or off. */
  setAutoUpdateManagedAgents: (v: boolean) => void;
  /** Shows or hides non-Gemini quota windows (such as `claude/gpt`) in Antigravity's Usage section. */
  setUsageAntigravityShowOther: (v: boolean) => void;
  /** Stores a usage snapshot received from the backend. */
  setUsage: (snap: UsageSnapshot) => void;
  /** Sets the persisted terminal renderer for new terminals. */
  setTermRenderer: (v: TermRenderer) => void;
  setRedrawOnReveal: (v: boolean) => void;
  /** Toggles persisted foreground-priority output scheduling, effective on the next chunk. */
  setOutputScheduler: (v: boolean) => void;
  setInputLatencyLog: (v: boolean) => void;
  /** Sets the logging threshold; values outside the offered choices fall back to the default. */
  setInputLatencyThresholdMs: (v: number) => void;
  /** Enables or disables automatic additions to active sidebar status filters. */
  setDynamicStatusFilter: (v: boolean) => void;
  setMaxLiveTabs: (v: number) => void;
  /** Sets the persisted default terminal shell; empty means system default. */
  setDefaultShell: (v: string) => void;
  /** Interface font size in pixels; `null` follows density. */
  setUiFontSize: (v: number | null) => void;
  /** Interface font family; empty or `null` uses the default stack. */
  setUiFontFamily: (v: string | null) => void;
  /** Interface monospace font family; empty or `null` uses the default stack. */
  setUiMonoFontFamily: (v: string | null) => void;
  /** Restores the interface font, monospace font and size together. */
  resetUiTypography: () => void;
  /** Terminal font family; empty or `null` uses the default stack. */
  setTermFontFamily: (v: string | null) => void;
  /** Terminal font size in pixels, clamped to 10–24. */
  setTermFontSize: (v: number) => void;
  setTermLineHeight: (v: number) => void;
  /** Restores every terminal font setting together. */
  resetTermTypography: () => void;
  setOptionAsMeta: (side: "left" | "right", enabled: boolean) => void;
  setChatFontFamily: (v: string | null) => void;
  setChatFontSize: (v: number | null) => void;
  setChatLineHeight: (v: number) => void;
  /** Conversation code font family; empty or `null` follows the interface monospace font. */
  setChatCodeFontFamily: (v: string | null) => void;
  /** Conversation letter spacing in pixels, clamped to -1–2; `null` is automatic. */
  setChatLetterSpacing: (v: number | null) => void;
  setMarkdownComposer: (enabled: boolean) => void;
  /** Maximum size in MB that conversation images are compressed down to before sending. */
  setChatImageMaxMb: (v: ChatImageMaxMb) => void;
  setChatPromptSuggestions: (enabled: boolean) => void;
  /** Restores every conversation font setting together. */
  resetChatTypography: () => void;
  /** Persists a global shortcut override for one action. */
  setShortcut: (action: string, combo: string) => void;
  /** Restores all global shortcuts by clearing overrides. */
  resetShortcuts: () => void;
  /** Merges and persists an agent-type default patch, removing empty/default values. */
  setAgentDefault: (kind: string, patch: Partial<AgentDefaultConfig>) => void;
  /** Applies current theme and visual settings to `documentElement` on mount. */
  applyAppearance: () => void;
  /** Reloads preferences from local storage after startup reconciliation rewrites the cache from backend
   * authority. Applies values without writing them back, limiting visible adjustment to one pass. */
  hydrateSettingsFromCache: () => void;

  // Center area: split resizing and scratch tabs.
  /** Updates split-node percentages, which sum to 100. */
  resizePane: (
    tabId: SessionId,
    splitPaneId: string,
    sizes: [number, number],
  ) => void;
  /** Opens an unpersisted scratch terminal tab with optional shell, cwd, and title. */
  newScratchTab: (opts?: {
    shell?: string | null;
    cwd?: string | null;
    name?: string;
    /** Project-tree target used to avoid inheriting an unrelated active session directory. */
    target?: {
      projectId: string;
      groupId?: string | null;
      sessionId?: string | null;
    };
  }) => void;
  /** Changes an ephemeral terminal's in-memory shell; callers restart it to apply. */
  setEphemeralShell: (id: SessionId, shell: string | null) => void;
  /** Switches a terminal shell, persisting normal sessions or updating drafts in memory, then restarts if running. */
  switchSessionShell: (id: SessionId, shellPath: string) => Promise<void>;
}

/**
 * Agent states that trigger system notifications. Asking, waiting, and background notify; working stays
 * quiet. A turn that ends on background has a reply to read even though its work is still running.
 */
const NOTIFY_STATES: AgentState[] = ["asking", "waiting", "background"];

/**
 * Last working timestamp per session, used for the 1200 ms working-to-idle hold. Keep it outside reactive
 * runtime state so every signal does not defeat value deduplication and cause unnecessary rerenders.
 *
 * Only the legacy arbitration path below reads this; the backend keeps its own copy for the same purpose.
 */
const workingPulseAt = new Map<string, number>();
/** Last time `noteSessionActivity` accepted a call per session; calls within this window are one burst. */
const activityNotedAt = new Map<string, number>();
const ACTIVITY_BURST_MS = 1000;

/** Escape hatch: set `vlx-arbitration` to `frontend` to decide agent state in the client again. */
const ARBITRATION_KEY = "vlx-arbitration";

/**
 * Whether this client decides agent state for itself instead of following the backend.
 *
 * Agent state is the product's core signal, and every rule in the chain was added because something went
 * wrong without it. Moving the chain to the backend is what makes two clients agree, but it is also the
 * riskiest change in this area, so the old path stays reachable for a release or two: set
 * `localStorage.vlx-arbitration = "frontend"` and reload. There is deliberately no UI for it — it is a
 * way back if the new path misbehaves, not a preference anyone should be choosing between.
 */
function frontendArbitration(): boolean {
  try {
    return localStorage.getItem(ARBITRATION_KEY) === "frontend";
  } catch {
    return false;
  }
}

/** Localized notification text for each agent state. */
function agentNotifyText(state: AgentState): string {
  if (state === "working") return t("notify.working");
  if (state === "asking") return t("notify.asking");
  return t("notify.waiting");
}

/** Returns whether a session is visible in any pane of the active tab or in the active mobile view. */
export function isVisibleSession(
  store: Pick<TermStore, "activeTabId" | "paneTrees"> & Partial<Pick<TermStore, "mobileActiveSessionId">>,
  sessionId: string,
): boolean {
  if (store.mobileActiveSessionId === sessionId) return true;
  const tree = store.activeTabId ? store.paneTrees[store.activeTabId] : null;
  return !!tree && collectSessionIds(tree).includes(sessionId);
}

/**
 * Sends a system notification unless the session is currently visible in the focused window, prefixing
 * the session name.
 *
 * This is deliberately a **device** decision, and the only part of notification handling that still is.
 * Whether the session holds an unread result belongs to the session and is decided by the backend;
 * whether *this* screen should interrupt its user depends on which window has focus here.
 */
function notifyRaw(
  store: TermStore,
  id: string,
  title: string | null | undefined,
  body: string,
): void {
  // Suppress only when the window is focused, the document is visible, and the session is on screen.
  // Checking document visibility ensures backgrounded mobile WebViews still emit local fallback notifications.
  const visible = isVisibleSession(store, id);
  const pageVisible = typeof document === "undefined" || document.visibilityState === "visible";
  if (store.windowFocused && pageVisible && visible) return;
  const session =
    store.sessions.find((s) => s.id === id) ?? store.ephemeralSessions[id];
  const name = session?.name ?? t("common.session");
  const agent = store.runtimes[id]?.agent ?? "agent";
  const prefix = `${agent} · ${name}`;
  // Append an OSC 777 title after the session prefix; OSC 9 and agent state use the prefix alone.
  const heading = title ? `${prefix} · ${title}` : prefix;
  if (store.notifyEnabled) {
    if (mobileNotifications()) void notifyMobileSession(id, heading, body, store.soundEnabled);
    else void notify(id, heading, body, store.soundEnabled);
  }
}

/** Merges one launch-choice patch into a remembered triple; `undefined` keeps a field and `null` clears it. */
function mergeLaunchChoice(
  base: MemoryPrefs,
  patch: { agent?: SessionKind | null; model?: string | null; effort?: string | null },
): MemoryPrefs {
  const next: MemoryPrefs = {};
  const agent = patch.agent === undefined ? base.agent : (patch.agent ?? undefined);
  if (agent) next.agent = agent;
  const model = patch.model === undefined ? base.model : (patch.model ?? undefined);
  if (typeof model === "string") next.model = model;
  const effort = patch.effort === undefined ? base.effort : (patch.effort ?? undefined);
  if (typeof effort === "string") next.effort = effort;
  return next;
}

/** Persists appearance and applies it to `documentElement`, resolving automatic accents against brightness. */
function persistAndApplyVisual(getState: () => TermStore) {
  const s = getState();
  const ps: PersistedSettings = {
    darkStyle: s.darkStyle,
    lightStyle: s.lightStyle,
    darkAccent: s.darkAccent,
    lightAccent: s.lightAccent,
    accent: s.accent,
    density: s.density,
    paneStyle: s.paneStyle,
    dividerStyle: s.dividerStyle,
    navLayout: s.navLayout,
    inspectorTab: s.inspectorTab,
    settingsTab: s.settingsTab,
    singleTabMode: s.singleTabMode,
    termRenderer: s.termRenderer,
    redrawOnReveal: s.redrawOnReveal,
    outputScheduler: s.outputScheduler,
    inputLatencyLog: s.inputLatencyLog,
    inputLatencyThresholdMs: s.inputLatencyThresholdMs,
    dynamicStatusFilter: s.dynamicStatusFilter,
    maxLiveTabs: s.maxLiveTabs,
    defaultShell: s.defaultShell,
    uiFontSize: s.uiFontSize,
    uiFontFamily: s.uiFontFamily,
    uiMonoFontFamily: s.uiMonoFontFamily,
    termFontFamily: s.termFontFamily,
    termFontSize: s.termFontSize,
    termLineHeight: s.termLineHeight,
    leftOptionAsMeta: s.leftOptionAsMeta,
    rightOptionAsMeta: s.rightOptionAsMeta,
    chatFontFamily: s.chatFontFamily,
    chatCodeFontFamily: s.chatCodeFontFamily,
    chatFontSize: s.chatFontSize,
    chatLineHeight: s.chatLineHeight,
    chatLetterSpacing: s.chatLetterSpacing,
    markdownComposer: s.markdownComposer,
    chatImageMaxMb: s.chatImageMaxMb,
    chatPromptSuggestions: s.chatPromptSuggestions,
    shortcutOverrides: s.shortcutOverrides,
    agentDefaults: s.agentDefaults,
    spawnConfirm: s.spawnConfirm,
    prConfirmBeforeCreate: s.prConfirmBeforeCreate,
    saveWorkspaceOnQuit: s.saveWorkspaceOnQuit,
    usageAutoRefresh: s.usageAutoRefresh,
    usageRefreshSec: s.usageRefreshSec,
    autoContinueAtUsageLimit: s.autoContinueAtUsageLimit,
    autoUpdateManagedAgents: s.autoUpdateManagedAgents,
    usageAntigravityShowOther: s.usageAntigravityShowOther,
    imagePasteMode: s.imagePasteMode,
    chatModel: s.chatModel,
    chatModelByKind: s.chatModelByKind,
    chatEffortByModel: s.chatEffortByModel,
    chatFastModeByKind: s.chatFastModeByKind,
    chatChromeDefault: s.chatChromeDefault,
    collapseAgentSteps: s.collapseAgentSteps,
    planExecutePrefs: s.planExecutePrefs,
    memoryPrefs: s.memoryPrefs,
    sessionTitlePrefs: s.sessionTitlePrefs,
    sessionTitleAgent: s.sessionTitleAgent,
    referSummary: s.referSummary,
    showSystemResources: s.showSystemResources,
    turnFilesView: s.turnFilesView,
    infoCollapsed: s.infoCollapsed,
    composerInlineChips: s.composerInlineChips,
    composerInlineChipsRevision: s.composerInlineChipsRevision,
    defaultSidebarSection: s.defaultSidebarSection,
    sidebarRailLayout: s.sidebarRailLayout,
    showMobileRail: s.showMobileRail,
    sortByActivity: s.sortByActivity,
    newSessionsAtTop: s.newSessionsAtTop,
    limitSidebarSessions: s.limitSidebarSessions,
    showHiddenProjectFiles: s.showHiddenProjectFiles,
    quietViewedIndicator: s.quietViewedIndicator,
    deleteNativeAgentSession: s.deleteNativeAgentSession,
  };
  saveSettings(ps);
  applyVisual(visualOf(ps));
}

/** Sidebar view writes are small but search updates arrive per keystroke, so coalesce them. */
let saveSidebarViewsTimer: ReturnType<typeof setTimeout> | undefined;
function saveSidebarViewsTick(getState: () => TermStore) {
  clearTimeout(saveSidebarViewsTimer);
  saveSidebarViewsTimer = setTimeout(() => {
    const state = getState();
    const payload: PersistedSidebarViewsV2 = {
      version: 2,
      // Status/marker filtering and the collapse map are written only for split-off panes. The main tree stores
      // just its search text, as it always did, so a restart gives it back unfiltered.
      views: state.sidebarTreeViews.map(
        ({
          id,
          name,
          treeFilter,
          chronological,
          statusFilter,
          statusFilterIds,
          markFilter,
          collapsedOverrides,
        }) =>
          id === state.primarySidebarTreeViewId
            ? {
                id,
                name,
                treeFilter,
                chronological,
                statusFilter: null,
                statusFilterIds: null,
                markFilter: null,
                collapsedOverrides: null,
              }
            : {
                id,
                name,
                treeFilter,
                chronological,
                statusFilter,
                statusFilterIds,
                markFilter,
                collapsedOverrides,
              },
      ),
      tabs: state.sidebarTreeTabs,
      primaryId: state.primarySidebarTreeViewId,
      activeId: state.activeSidebarTreeViewId,
    };
    try {
      localStorage.setItem(SIDEBAR_VIEWS_KEY, JSON.stringify(payload));
    } catch {
      /* Ignore unavailable or full local storage. */
    }
  }, 200);
}

/** The primary projection's conditions, which several call sites read from the top-level store fields. */
function primaryViewAliases(
  views: SidebarTreeView[],
  primaryId: string,
): Pick<
  TermStore,
  "treeFilter" | "statusFilter" | "statusFilterIds" | "markFilter"
> {
  const primary = views.find((view) => view.id === primaryId) ?? views[0];
  return {
    treeFilter: primary.treeFilter,
    statusFilter: primary.statusFilter,
    statusFilterIds: primary.statusFilterIds,
    markFilter: primary.markFilter,
  };
}

/**
 * Capture the collapse state every node currently shows in one view. A pane split off from it then starts out
 * looking identical while owning its state from that point on.
 */
function snapshotCollapsed(
  state: Pick<
    TermStore,
    "projects" | "groups" | "sessions" | "ephemeralSessions"
  >,
  source: SidebarTreeView,
): Record<string, boolean> {
  const overrides = source.collapsedOverrides;
  const out: Record<string, boolean> = {};
  const put = (id: string, collapsed: boolean | undefined) => {
    out[id] = overrides && id in overrides ? overrides[id] : !!collapsed;
  };
  for (const project of state.projects) put(project.id, project.collapsed);
  for (const group of state.groups) put(group.id, group.collapsed);
  for (const session of state.sessions) put(session.id, session.collapsed);
  for (const [id, ephemeral] of Object.entries(state.ephemeralSessions)) {
    put(id, ephemeral.collapsed);
  }
  return out;
}

function isSessionMutedIn(
  state: Pick<TermStore, "sessions" | "ephemeralSessions" | "runtimes">,
  id: SessionId,
): boolean {
  const sess = state.sessions.find((s) => s.id === id) ?? state.ephemeralSessions[id];
  return Boolean(sess?.muted || state.runtimes[id]?.muted);
}

function statusSnapshot(
  state: Pick<TermStore, "sessions" | "runtimes" | "notifications">,
  filters: AgentState[] | null,
): Record<string, true> | null {
  if (!filters?.length) return null;
  const ids: Record<string, true> = {};
  for (const session of state.sessions) {
    const rt = state.runtimes[session.id];
    const muted = Boolean(session.muted || rt?.muted);
    const effective = effectiveStatus(muted && rt && !rt.muted ? { ...rt, muted: true } : rt);
    const unread = !muted && !isV2WorkerWait(rt?.workflowWait) && session.id in state.notifications;
    if (
      filters.some((filter) => matchesAgentState(filter, effective, unread, rt?.workflowWait))
    ) {
      ids[session.id] = true;
    }
  }
  return ids;
}

/**
 * Adds a session or group the user just created to every status-filtered sidebar view, so it stays under its parent
 * while a filter is active. Session and group IDs are both UUIDs, so they share one snapshot map. A node leaves again
 * only when that view's snapshot is rebuilt (Refresh Status, the pane refresh button, or a filter change); rebuilt
 * snapshots hold sessions only, so a kept group then shows only when a session inside it matches.
 */
function keepInStatusFilters(
  state: Pick<
    TermStore,
    "sidebarTreeViews" | "primarySidebarTreeViewId" | "statusFilterIds"
  >,
  nodeId: string,
): Pick<TermStore, "sidebarTreeViews" | "statusFilterIds"> | null {
  if (!state.sidebarTreeViews.some((view) => view.statusFilter)) return null;
  let primaryIds = state.statusFilterIds;
  const sidebarTreeViews = state.sidebarTreeViews.map((view) => {
    if (!view.statusFilter || view.statusFilterIds?.[nodeId]) return view;
    const statusFilterIds = {
      ...(view.statusFilterIds ?? {}),
      [nodeId]: true as const,
    };
    if (view.id === state.primarySidebarTreeViewId) primaryIds = statusFilterIds;
    return { ...view, statusFilterIds };
  });
  return { sidebarTreeViews, statusFilterIds: primaryIds };
}

// Last brightness sent to agents, preventing duplicate notifications; the first frame establishes a baseline.
let lastNotifiedScheme: ResolvedTheme | null = null;

/**
 * Notifies running agent sessions after brightness changes so their themes update live.
 *
 * Agents such as Claude use OSC 11 for automatic brightness and re-query only after a DEC color-scheme
 * notification. Write that notification into the PTY so owner xterm answers with the newly applied background.
 *
 * Send only to Claude; plain shell line editors would insert these bytes as text. Call after `applyTheme`.
 */
function notifyAgentsColorScheme(getState: () => TermStore) {
  const s = getState();
  const resolved = resolveTheme(s.theme);
  if (resolved === lastNotifiedScheme) return;
  lastNotifiedScheme = resolved;
  const seq = resolved === "dark" ? "\x1b[?997;1n" : "\x1b[?997;2n";
  // Preindex sessions by ID to avoid repeated linear searches through live terminals.
  const sessById = new Map(s.sessions.map((x) => [x.id, x]));
  for (const id of liveTerminalIds()) {
    const sess = sessById.get(id) ?? s.ephemeralSessions[id];
    if (sess && sess.kind === "claude") {
      ptyWrite(id, seq).catch(() => {});
    }
  }
}

/**
 * Derives a display label for a terminal shell. Match a nonempty path to discovered shell labels, falling
 * back to the executable basename. Empty uses the backend-marked default, then the first option.
 */
export function shellDisplayName(
  shells: ShellOption[],
  effShell: string | null,
): string {
  if (effShell) {
    const hit = shells.find((s) => s.path === effShell);
    if (hit) return hit.label;
    const base = effShell.replace(/\\/g, "/").split("/").pop() ?? effShell;
    return base.replace(/\.exe$/i, "") || effShell;
  }
  const def = shells.find((s) => s.isDefault) ?? shells[0];
  return def?.label ?? t("kind.terminal");
}

/**
 * Returns the next terminal name by incrementing the highest existing suffix across persisted and scratch sessions.
 */
function nextTerminalName(
  sessions: Session[],
  ephemeral: Record<string, Session>,
): string {
  const label = t("kind.terminal");
  const re = new RegExp(`^${label} (\\d+)$`);
  const maxN = [...sessions, ...Object.values(ephemeral)]
    .filter((s) => s.kind === "terminal")
    .reduce((m, s) => {
      const mt = re.exec(s.name);
      return mt ? Math.max(m, Number(mt[1])) : m;
    }, 0);
  return `${label} ${maxN + 1}`;
}

/** Settings are read once per page load; the store spreads this instead of reading local storage a second time. */
const initialSettings = loadSettings();
const initialSidebarViews = landingSidebarViews(
  loadSidebarViews(),
  landingRailSection(initialSettings.defaultSidebarSection, isShareSurface),
);
const initialPrimarySidebarView =
  initialSidebarViews.views.find(
    (view) => view.id === initialSidebarViews.primaryId,
  ) ?? initialSidebarViews.views[0];

/** Explicit tab closure must stop each session through its own engine before its view unmounts. */
function stopTabSessions(state: TermStore, tabId: string): void {
  const paneTree = state.paneTrees[tabId];
  if (!paneTree) return;
  for (const sid of collectSessionIds(paneTree)) {
    const session = state.sessions.find((s) => s.id === sid) ?? state.ephemeralSessions[sid];
    const stop = session?.engine === "chat" ? chatStop : ptyKill;
    void stop(sid).catch(() => {});
  }
}

type DocMaps = { docTabs: Record<string, DocTab>; dockDocs: Record<string, DocTab> };

/** A document tab or a document shown beside a conversation; both share the document actions. */
export function findDocTab(state: DocMaps, id: string): DocTab | undefined {
  return state.docTabs[id] ?? state.dockDocs[id];
}

/** Store update applying `patch` to document `id`, wherever it is shown; nothing when it is gone. */
function patchDoc(state: DocMaps, id: string, patch: Partial<DocTab>): Partial<DocMaps> {
  if (state.docTabs[id]) return { docTabs: { ...state.docTabs, [id]: { ...state.docTabs[id], ...patch } } };
  if (state.dockDocs[id]) return { dockDocs: { ...state.dockDocs, [id]: { ...state.dockDocs[id], ...patch } } };
  return {};
}

function reportSessionRead(id: string): void {
  const receipt = useTermStore.getState().runtimes[id]?.codexReadReceipt;
  void (receipt ? markSessionRead(id, receipt) : markSessionRead(id)).catch(() => {});
}

export const useTermStore = create<TermStore>((set, get) => ({
  projects: [],
  groups: [],
  treeMutationError: null,
  sessions: [],
  sessionActivity: {},
  archivedSessions: [],
  treeLoaded: false,
  runtimes: {},
  epochs: {},
  dormantSessions: {},
  backgroundRuns: {},
  ephemeralSessions: {},
  pendingPrompts: {},
  pendingChatStarts: {},
  pendingSpawns: [],
  spawnReceipts: {},
  mergeTarget: null,

  openTabs: [],
  activeTabId: null,
  lastActiveSessionTabId: null,
  paneTrees: {},
  activeSessionId: null,
  mobileActiveSessionId: null,
  sessionOpenRequest: null,
  revealSuppressId: null,
  revealProjectId: null,
  revealSessionId: null,
  focusedPaneId: null,
  liveTabs: [],
  pinnedTabs: [],
  liveEvictNotice: null,
  liveEvictAsk: false,
  docTabs: {},
  dockDocs: {},
  browserTabs: {},
  taskTabs: {},
  newSessionTabs: {},
  pluginTabs: {},

  mirrorEnabled: false,
  remoteClients: 0,
  remoteClientList: [],
  mirrorFocusSessionId: null,

  leftCollapsed: false,
  rightCollapsed: false,
  dirPickerOpen: false,
  createProjectModalOpen: false,
  settingsOpen: false,
  shareOpen: false,
  errorLogOpen: false,
  cloneModalOpen: false,
  saveAsRequest: null,
  leftWidth: 260,
  rightWidth: 304,
  bottomExpanded: false,
  theme: loadTheme(),
  sidebarTreeViews: initialSidebarViews.views,
  sidebarTreeTabs: initialSidebarViews.tabs,
  primarySidebarTreeViewId: initialSidebarViews.primaryId,
  activeSidebarTreeViewId: initialSidebarViews.activeId,
  treeFilter: initialPrimarySidebarView.treeFilter,
  statusFilter: initialPrimarySidebarView.statusFilter,
  statusFilterIds: initialPrimarySidebarView.statusFilterIds,
  markFilter: initialPrimarySidebarView.markFilter,
  searchOpen: false,
  notifyGuideOpen: false,
  globalSearchOpen: false,
  selection: [],
  selectionAnchor: null,
  inspectTarget: null,
  notifications: {},
  unreadHold: null,
  windowFocused: true,
  soundEnabled: loadSoundEnabled(),
  notifyEnabled: loadNotifyEnabled(),
  cleanPastedImages: loadCleanPastedImages(),
  recordSessions: loadRecordSessions(),
  shells: [],
  usage: null,

  ...initialSettings,

  agentPresets: [],

  loadAgentPresets: async () => {
    // A preset list that cannot be read must not break session creation, so fall back to none.
    const list = await listAgentPresets().catch(() => [] as AgentPreset[]);
    set({ agentPresets: list });
  },

  loadTree: async () => {
    const t = await tree.listTree();
    // A remote window keeps its own arrangement in local storage, but mirror mode may be about to replace
    // it with the desktop's. Landing the saved one first and being overwritten a moment later mounts a set
    // of terminals only to unmount them, and mounting is what starts a process: on a session whose shell is
    // already gone that is a real spawn, which a browser client's unmount detaches from rather than kills.
    // So wait for the first alignment to conclude, and leave the restore alone once a peer's layout won.
    if (
      !layoutRestored &&
      platform.env.isBrowser &&
      (await whenFirstMirrorAlign())
    ) {
      layoutRestored = true;
    }
    set((state) => {
      const runtimes = { ...state.runtimes };
      const notifications = { ...state.notifications };
      let notifDirty = false;
      // Merge the persisted activity with the live copy: a stamp noted here moments ago may be newer than
      // what the coalesced write has persisted, and sessions that left the tree drop out of the map.
      const sessionActivity: Record<SessionId, number> = {};
      for (const s of t.sessions) {
        const nextMuted = Boolean(s.muted);
        if (!runtimes[s.id]) {
          runtimes[s.id] = nextMuted ? { status: "idle", muted: true } : { status: "idle" };
        } else if (Boolean(runtimes[s.id].muted) !== nextMuted) {
          runtimes[s.id] = { ...runtimes[s.id], muted: nextMuted };
        }
        if (nextMuted && s.id in notifications) {
          delete notifications[s.id];
          notifDirty = true;
        }
        const at = Math.max(state.sessionActivity[s.id] ?? 0, s.lastActiveAt ?? 0);
        if (at > 0) sessionActivity[s.id] = at;
      }
      let layoutPatch = {};
      if (!layoutRestored) {
        // Restore layout from local storage on the first load only.
        layoutRestored = true;
        // Browser/remote mode restores the complete layout because server sessions survive page closure.
        // Desktop processes die with the app, so it starts clean unless the user saved a workspace on exit.
        // A saved workspace is consumed immediately: the checkbox is answered per exit, not remembered.
        let dormant = false;
        let raw: string | null = null;
        try {
          raw = localStorage.getItem(WORKSPACE_KEY);
          if (raw) {
            localStorage.removeItem(WORKSPACE_KEY);
            // Restored desktop sessions have no process behind them, so mount placeholders rather than
            // spawning every shell at once.
            dormant = !platform.env.isBrowser;
          } else if (platform.env.isBrowser) {
            raw = localStorage.getItem(LAYOUT_KEY);
          }
        } catch {
          /* Ignore unavailable local storage. */
        }
        try {
          if (raw) {
            const saved: PersistedLayout = JSON.parse(raw);
            // Restore ephemeral metadata before reconciliation so valid split leaves survive, with idle runtimes for rendering.
            const restoredEph = {
              ...state.ephemeralSessions,
              ...(saved.ephemeralSessions ?? {}),
            };
            for (const id of Object.keys(saved.ephemeralSessions ?? {})) {
              if (!runtimes[id]) runtimes[id] = { status: "idle" };
            }
            // Prune invalid leaves and repair active state through reconciliation.
            const existingPluginIds = Object.keys(state.pluginTabs);
            const reconciled = reconcileTabs({
              sessions: t.sessions,
              ephemeralSessions: restoredEph,
              openTabs: [...saved.openTabs, ...existingPluginIds],
              pinnedTabs: Array.isArray(saved.pinnedTabs) ? saved.pinnedTabs : [],
              paneTrees: saved.paneTrees,
              activeTabId:
                state.activeTabId && state.pluginTabs[state.activeTabId]
                  ? state.activeTabId
                  : saved.activeTabId,
              lastActiveSessionTabId: state.lastActiveSessionTabId,
              activeSessionId: saved.activeSessionId,
              focusedPaneId: saved.focusedPaneId,
              liveTabs: saved.liveTabs ?? [],
              // Document, browser, task, and new-session tabs are not persisted across restart; keep any URL-opened plugin tabs.
              docTabs: {},
              browserTabs: {},
              taskTabs: {},
              newSessionTabs: {},
              pluginTabs: state.pluginTabs,
            });
            // Restore visible tabs, background tabs, and split trees intact.
            layoutPatch = {
              ...reconciled,
              ephemeralSessions: restoredEph,
            };
            if (dormant) {
              // Mark every surviving leaf dormant. Reconciliation has already dropped leaves whose sessions no
              // longer exist, so this covers exactly what will be rendered.
              const dormantSessions: Record<SessionId, true> = {};
              const trees = reconciled.paneTrees ?? {};
              for (const tabId of Object.keys(trees)) {
                for (const sid of collectSessionIds(trees[tabId])) {
                  dormantSessions[sid] = true;
                }
              }
              layoutPatch = { ...layoutPatch, dormantSessions };
            }
          }
        } catch {
          /* Invalid or obsolete layout data falls back to a clean start. */
        }
      } else {
        // Later tree refreshes reconcile current memory state only, preserving visible and background tabs.
        layoutPatch = reconcileTabs({
          sessions: t.sessions,
          ephemeralSessions: state.ephemeralSessions,
          openTabs: state.openTabs,
          pinnedTabs: state.pinnedTabs,
          paneTrees: state.paneTrees,
          activeTabId: state.activeTabId,
          lastActiveSessionTabId: state.lastActiveSessionTabId,
          activeSessionId: state.activeSessionId,
          focusedPaneId: state.focusedPaneId,
          liveTabs: state.liveTabs,
          docTabs: state.docTabs,
          browserTabs: state.browserTabs,
          taskTabs: state.taskTabs,
          newSessionTabs: state.newSessionTabs,
          pluginTabs: state.pluginTabs,
        });
      }
      const sidebarTreeViews = state.sidebarTreeViews;
      const primaryView =
        sidebarTreeViews.find(
          (view) => view.id === state.primarySidebarTreeViewId,
        ) ?? sidebarTreeViews[0];
      return {
        projects: applyShareCollapse("project", t.projects),
        groups: applyShareCollapse("group", t.groups),
        sessions: applyShareCollapse("session", t.sessions),
        treeLoaded: true,
        runtimes,
        ...(notifDirty ? { notifications } : {}),
        sessionActivity,
        sidebarTreeViews,
        treeFilter: primaryView.treeFilter,
        statusFilter: primaryView.statusFilter,
        statusFilterIds: primaryView.statusFilterIds,
        markFilter: primaryView.markFilter,
        ...layoutPatch,
      };
    });
  },

  importProject: async (collectionId) => {
    // Desktop shells use a native directory dialog; browser and remote windows use the server-side picker.
    // Do not key this on `hasNativeHost`, because remote windows can have a host without a usable native dialog.
    if (!isTauri && !platform.env.isElectron) {
      get().setDirPickerOpen(true, collectionId ?? null);
      return;
    }
    const picked = await platform.dialog.pickDirectory();
    if (!picked) return; // User canceled.
    await get().openProjectPath(picked, collectionId);
  },

  importProjectPath: async (rootPath) => {
    const collectionId = readProjectDialogCollection();
    unlockProjectDialog("open");
    get().setDirPickerOpen(false);
    await get().openProjectPath(rootPath, collectionId);
  },

  openProjectPath: async (rootPath, collectionId) => {
    const project = await tree.importProject(rootPath, collectionId);
    const activeDialog = readProjectDialog();
    if (activeDialog === "create" || activeDialog === "open") {
      unlockProjectDialog(activeDialog);
      if (activeDialog === "create") get().setCreateProjectModalOpen(false);
      else get().setDirPickerOpen(false);
    }
    await get().revealFreshProject(project.id);
  },

  addVirtualProject: async (name, collectionId, workingDir) => {
    const trimmedDir = workingDir?.trim();
    const project = trimmedDir
      ? await tree.createVirtualProject(name, collectionId, trimmedDir)
      : collectionId !== undefined
        ? await tree.createVirtualProject(name, collectionId)
        : await tree.createVirtualProject(name);
    // A new collection is empty, so it would match no filter; the tree keeps it visible instead of the filter
    // being cleared under the user.
    await get().revealFreshProject(project.id, { keepFilters: true });
  },

  setCollectionWorkingDir: async (projectId, workingDir) => {
    await tree.setCollectionWorkingDir(projectId, workingDir);
    await get().loadTree();
  },

  convertGroupToCollection: async (groupId, name) => {
    const project = await tree.convertGroupToCollection(groupId, name);
    set({ treeMutationError: null });
    await get().loadTree();
    set((state) => {
      const nextNode: SelNode = { id: project.id, kind: "project" };
      const hadSelected = state.selection.some((n) => n.kind === "group" && n.id === groupId);
      const hadInspect = state.inspectTarget?.kind === "group" && state.inspectTarget.id === groupId;
      const sidebarTreeViews = state.sidebarTreeViews.map((view) => {
        if (!view.collapsedOverrides || !(groupId in view.collapsedOverrides)) return view;
        const { [groupId]: collapsed, ...rest } = view.collapsedOverrides;
        return {
          ...view,
          collapsedOverrides: { ...rest, [project.id]: collapsed },
        };
      });
      return {
        selection: hadSelected
          ? state.selection.map((n) => (n.kind === "group" && n.id === groupId ? nextNode : n))
          : [nextNode],
        selectionAnchor: project.id,
        sidebarTreeViews,
        ...(hadInspect ? { inspectTarget: nextNode } : {}),
      };
    });
    return project;
  },

  addExtraRoot: async (kind, id, path) => {
    const roots = await tree.addExtraRoot(kind, id, path);
    set((state) =>
      kind === "project"
        ? { projects: state.projects.map((p) => (p.id === id ? { ...p, extraRoots: roots } : p)) }
        : { sessions: state.sessions.map((s) => (s.id === id ? { ...s, extraRoots: roots } : s)) },
    );
  },

  removeExtraRoot: async (kind, id, path) => {
    const roots = await tree.removeExtraRoot(kind, id, path);
    set((state) =>
      kind === "project"
        ? { projects: state.projects.map((p) => (p.id === id ? { ...p, extraRoots: roots } : p)) }
        : { sessions: state.sessions.map((s) => (s.id === id ? { ...s, extraRoots: roots } : s)) },
    );
  },

  revealFreshProject: async (projectId, opts) => {
    await tree.setCollapsed("project", projectId, false).catch(() => {});
    await get().loadTree();
    let openPluginId: string | null = null;
    let openRootPath = "";
    set((state) => {
      const shownTab =
        sidebarTabOfView(state.sidebarTreeTabs, state.activeSidebarTreeViewId) ??
        sidebarTabOfView(state.sidebarTreeTabs, state.primarySidebarTreeViewId);
      const shownPluginId = isProjectsPluginSection(sidebarTabSection(shownTab));
      const targetViewId = shownPluginId ? state.activeSidebarTreeViewId : state.primarySidebarTreeViewId;
      const proj = state.projects.find((p) => p.id === projectId);
      if (shownPluginId && proj && !isVirtualProject(proj) && proj.rootPath) {
        openPluginId = shownPluginId;
        openRootPath = proj.rootPath;
      }
      return {
        projects: state.projects.map((p) =>
          p.id === projectId ? { ...p, collapsed: false } : p,
        ),
        selection: [{ id: projectId, kind: "project" }],
        selectionAnchor: projectId,
        inspectTarget: { id: projectId, kind: "project" },
        revealProjectId: projectId,
        leftCollapsed: false,
        activeSidebarTreeViewId: targetViewId,
        sidebarTreeTabs: state.sidebarTreeTabs.map((tab) =>
          collectSidebarViewIds(tab.root).includes(targetViewId)
            ? { ...tab, activeViewId: targetViewId }
            : tab,
        ),
        ...(opts?.keepFilters ? {} : {
          sidebarTreeViews: state.sidebarTreeViews.map((view) =>
            view.id === targetViewId
              ? {
                  ...view,
                  treeFilter: "",
                  statusFilter: null,
                  statusFilterIds: null,
                  markFilter: null,
                }
              : view,
          ),
          ...(targetViewId === state.primarySidebarTreeViewId ? {
            treeFilter: "",
            statusFilter: null,
            statusFilterIds: null,
            markFilter: null,
          } : {}),
        }),
      };
    });
    saveSidebarViewsTick(get);
    if (openPluginId && openRootPath) {
      const href = pluginUrl(openPluginId, undefined, { git: openRootPath });
      if (href !== window.location.href) pluginNavigate(href);
    }
  },

  setDirPickerOpen: (open, collectionId) => { navigateProjectDialog("open", open, false, collectionId); set({ dirPickerOpen: open }); },
  setCreateProjectModalOpen: (open, collectionId) => { navigateProjectDialog("create", open, false, collectionId); set({ createProjectModalOpen: open }); },
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  setShareOpen: (open) => set({ shareOpen: open }),
  setErrorLogOpen: (open) => set({ errorLogOpen: open }),

  setCloneModalOpen: (open) => { navigateProjectDialog("clone", open); set({ cloneModalOpen: open }); },

  cloneProjectInto: async (url, parentDir, folderName, branch, operationId) => {
    // Let the dialog display Git errors; close and reload only after success.
    const project = await tree.cloneProject(url, parentDir, folderName, branch, operationId);
    unlockProjectDialog("clone");
    get().setCloneModalOpen(false);
    await get().revealFreshProject(project.id);
  },

  promptSaveAs: (defaultName) =>
    new Promise<string | null>((resolve) => {
      navigateProjectDialog("save", true);
      writeDialogDraft("saveName", defaultName);
      set({ saveAsRequest: { defaultName, resolve } });
    }),

  addGroup: async (projectId, parentGroupId, name, worktree) => {
    const created = await tree.createGroup(projectId, parentGroupId, name, worktree);
    // Expand the parent so the new group is not hidden under a collapsed node.
    if (parentGroupId) {
      await tree.setCollapsed("group", parentGroupId, false).catch(() => {});
    } else {
      await tree.setCollapsed("project", projectId, false).catch(() => {});
    }
    await get().loadTree();
    set((state) => keepInStatusFilters(state, created.id) ?? {});
    saveSidebarViewsTick(get);
    return created;
  },

  addSession: async (input) => {
    const session = await tree.createSession(input);
    // Insert optimistically so `openSession` can launch the PTY immediately, without waiting for parent
    // expansion and a full-tree reload/render.
    set((state) => {
      if (state.sessions.some((s) => s.id === session.id)) return {};
      const runtimes = { ...state.runtimes };
      if (!runtimes[session.id]) runtimes[session.id] = { status: "idle" };
      // Optimistically expand the nearest parent so the session appears immediately; persist in the background.
      let { projects, groups, sessions } = state;
      if (input.parentSessionId) {
        sessions = sessions.map((s) =>
          s.id === input.parentSessionId && s.collapsed
            ? { ...s, collapsed: false }
            : s,
        );
      } else if (input.groupId) {
        groups = groups.map((g) =>
          g.id === input.groupId && g.collapsed
            ? { ...g, collapsed: false }
            : g,
        );
      } else {
        projects = projects.map((p) =>
          p.id === input.projectId && p.collapsed
            ? { ...p, collapsed: false }
            : p,
        );
      }
      // Suppress one automatic sidebar reveal when this newly created session becomes active.
      return {
        projects,
        groups,
        sessions: [...sessions, session].sort((a, b) => a.sortOrder - b.sortOrder),
        runtimes,
        revealSuppressId: session.id,
        ...keepInStatusFilters(state, session.id),
      };
    });
    saveSidebarViewsTick(get);
    // Persist expansion and reload authoritative tree data in the background after the terminal can open.
    const expand = input.parentSessionId
      ? tree.setCollapsed("session", input.parentSessionId, false)
      : input.groupId
        ? tree.setCollapsed("group", input.groupId, false)
        : tree.setCollapsed("project", input.projectId, false);
    void Promise.resolve(expand)
      .catch(() => {})
      .then(() => get().loadTree())
      .catch(() => {});
    return session;
  },

  forkSession: async (id) => {
    const created = await tree.forkSession(id);
    await get().loadTree();
    // Suppress the initial sidebar reveal for the newly forked session.
    get().setRevealSuppress(created.id);
    // Follow single-tab policy: reuse the main slot and background the source, or open a new tab in multi-tab mode.
    get().openSession(created.id, { newTab: !get().singleTabMode });
  },

  applySpawnReceipt: async (receipt, open = false) => {
    set((s) => {
      const index = s.pendingSpawns.findIndex((r) => r.requestId === receipt.requestId);
      // Creation in progress keeps a card the user already has open, but never raises a new one:
      // an automatic launch (`vspawn --yes` or confirmation turned off) needs no one's attention
      // until it fails.
      const creating = receipt.decision === "confirmed" && receipt.state === "pending";
      const needsReview = receipt.decision === "pending" || (creating && index >= 0)
        || receipt.state === "failed" || receipt.state === "uncertain" || receipt.state === "dispatching";
      const next = s.pendingSpawns.filter((r) => r.requestId !== receipt.requestId);
      if (needsReview) next.splice(index < 0 ? next.length : index, 0, receipt.request);
      return { pendingSpawns: next, spawnReceipts: { ...s.spawnReceipts, [receipt.requestId]: receipt } };
    });
    if (open && receipt.session) {
      await get().loadTree();
      get().openSession(receipt.session.id, { newTab: !get().singleTabMode });
    }
  },

  syncSpawnRequests: async () => {
    const receipts = await spawnRequests();
    for (const receipt of receipts) {
      await get().applySpawnReceipt(receipt, receipt.decision === "confirmed" && receipt.state === "ready");
      // An interrupted creation is safe to resume: the backend reuses its fixed result identity.
      // Failed or uncertain delivery stays visible for an explicit retry, without an event retry loop.
      if (receipt.decision === "confirmed" && (receipt.state === "pending" || receipt.state === "waiting") && !spawnRecovery.has(receipt.requestId)) {
        const recovery = retrySpawn(receipt.requestId).then((result) => get().applySpawnReceipt(result, true))
          .finally(() => spawnRecovery.delete(receipt.requestId));
        spawnRecovery.set(receipt.requestId, recovery);
        await recovery;
      }
    }
  },

  handleSpawnRequest: async (req) => {
    if (!req.requestId) { await get().syncSpawnRequests(); return; }
    // The event is a hint. Settings, the decision and the result come from the durable backend row.
    // Keep the hint visible if the read fails; reconnect can recover it without executing locally.
    // Requests the backend confirms on its own raise no card, so nothing pops up to be clicked by mistake.
    if (!req.noConfirm && get().spawnConfirm !== false) {
      set((s) => ({ pendingSpawns: s.pendingSpawns.some((r) => r.requestId === req.requestId)
        ? s.pendingSpawns : [...s.pendingSpawns, req] }));
    }
    const receipt = await spawnRequest(req.requestId);
    await get().applySpawnReceipt(receipt, receipt.decision === "confirmed");
    if (receipt.decision === "confirmed" && receipt.state === "pending") await get().syncSpawnRequests();
    if (receipt.decision === "pending" && get().notifyEnabled) {
      const s = get();
      const parent = s.sessions.find((x) => x.id === req.parentSessionId);
      void notify(req.parentSessionId, t("spawn.notifyTitle"),
        `${parent?.name ?? t("common.session")}: ${req.prompt.trim().replace(/\s+/g, " ").slice(0, 80)}`, s.soundEnabled);
    }
  },

  confirmSpawn: async (req) => {
    if (!req.requestId) throw new Error(t("spawn.requestUnavailable"));
    // Retain the edited task and images until an authoritative acknowledgement arrives.
    set((s) => ({ pendingSpawns: s.pendingSpawns.map((r) => r.requestId === req.requestId ? req : r) }));
    const receipt = await resolveSpawn(req.requestId, true, req);
    await get().applySpawnReceipt(receipt, true);
    if (receipt.error) throw new Error(receipt.error);
  },

  cancelSpawn: async (requestId) => {
    const id = requestId ?? get().pendingSpawns[0]?.requestId;
    if (!id) return;
    const receipt = await resolveSpawn(id, false);
    await get().applySpawnReceipt(receipt);
    if (receipt.error) throw new Error(receipt.error);
  },

  handleSpawnResolved: (requestId, legacyPrompt) => {
    // Older events keyed by prompt cannot identify a request and must never dismiss another card.
    if (legacyPrompt !== undefined) { void get().syncSpawnRequests().catch(() => {}); return; }
    void spawnRequest(requestId).then((receipt) => get().applySpawnReceipt(receipt, receipt.state === "ready"))
      .catch(() => {});
  },

  openMerge: (id) => set({ mergeTarget: id }),
  closeMerge: () => set({ mergeTarget: null }),
  openChanges: (cwd, opts) => {
    set((state) => {
      const target: ChangesTarget = {
        cwd,
        side: opts?.side ?? "all",
        commit: opts?.commit ?? null,
        base: opts?.commit && opts.base ? opts.base : null,
        path: opts?.path ?? null,
      };
      // One tab per comparison: opening it again selects the requested file there and rereads it.
      const existing = Object.values(state.docTabs).find(
        (d) => d.kind === "changes" && d.changes && sameComparison(d.changes, target),
      );
      if (existing) {
        const path = target.path ?? existing.changes!.path;
        return {
          docTabs: {
            ...state.docTabs,
            [existing.id]: { ...existing, changes: { ...target, path }, reloadNonce: existing.reloadNonce + 1 },
          },
          activeTabId: existing.id,
          activeSessionId: null,
          focusedPaneId: null,
        };
      }
      const tab = makeChangesTab(target);
      return {
        docTabs: { ...state.docTabs, [tab.id]: tab },
        openTabs: [...state.openTabs, tab.id],
        activeTabId: tab.id,
        activeSessionId: null,
        focusedPaneId: null,
      };
    });
    saveLayoutTick();
  },
  selectChangesFile: (id, path) =>
    set((state) => {
      const tab = state.docTabs[id];
      if (!tab?.changes || tab.changes.path === path) return {};
      return { docTabs: { ...state.docTabs, [id]: { ...tab, changes: { ...tab.changes, path } } } };
    }),

  executeSpawn: async (req) => {
    await get().confirmSpawn(req);
  },

  takePendingPrompt: (id) => {
    const p = get().pendingPrompts[id];
    if (p === undefined) return undefined;
    set((s) => {
      const rest = { ...s.pendingPrompts };
      delete rest[id];
      return { pendingPrompts: rest };
    });
    return p;
  },

  clearChatSession: async (id, model, effort) => {
    const fresh = await chatClear(id);
    let retargeted = false;
    set((state) => {
      const archivedIds = sessionSubtreeIds(state.sessions, id);
      const sessions = state.sessions.flatMap((session) => {
        if (session.id === id) return [fresh];
        return archivedIds.has(session.id) ? [] : [session];
      });
      if (!sessions.some((session) => session.id === fresh.id)) sessions.push(fresh);

      const paneTrees: Record<SessionId, PaneNode> = {};
      for (const [tabId, paneTree] of Object.entries(state.paneTrees)) {
        const nextTree = replaceSession(paneTree, id, fresh.id);
        if (nextTree !== paneTree) retargeted = true;
        paneTrees[tabId === id ? fresh.id : tabId] = nextTree;
      }
      const replaceId = (value: SessionId) => value === id ? fresh.id : value;
      const openTabs = state.openTabs.map(replaceId);
      const liveTabs = state.liveTabs.map(replaceId);
      const pinnedTabs = state.pinnedTabs.map(replaceId);
      const activeTabId = state.activeTabId === id ? fresh.id : state.activeTabId;
      const lastActiveSessionTabId =
        state.lastActiveSessionTabId === id ? fresh.id : state.lastActiveSessionTabId;
      const activeSessionId = state.activeSessionId === id ? fresh.id : state.activeSessionId;

      const stripArchived = <T,>(record: Record<SessionId, T>): Record<SessionId, T> => {
        const next = { ...record };
        for (const archivedId of archivedIds) delete next[archivedId];
        return next;
      };
      const runtimes = stripArchived(state.runtimes);
      runtimes[fresh.id] = { status: "idle" };
      const pendingChatStarts = stripArchived(state.pendingChatStarts);
      pendingChatStarts[fresh.id] = { model, effort };
      const selection = state.selection.filter(
        (node) => node.kind !== "session" || !archivedIds.has(node.id),
      );
      const patched = {
        ...state,
        sessions,
        paneTrees,
        openTabs,
        liveTabs,
        pinnedTabs,
        activeTabId,
        lastActiveSessionTabId,
        activeSessionId,
        runtimes,
        epochs: stripArchived(state.epochs),
        dormantSessions: stripArchived(state.dormantSessions),
        pendingPrompts: stripArchived(state.pendingPrompts),
        pendingChatStarts,
        notifications: stripArchived(state.notifications),
        selection,
        selectionAnchor:
          state.selectionAnchor && archivedIds.has(state.selectionAnchor)
            ? null
            : state.selectionAnchor,
        inspectTarget:
          state.inspectTarget?.kind === "session" && archivedIds.has(state.inspectTarget.id)
            ? null
            : state.inspectTarget,
      };
      return { ...patched, ...reconcileTabs(patched) };
    });
    // The response normally wins the 300 ms tree-event debounce. If another refresh already removed the
    // source pane, opening the backend-returned session still lands the user in the promised fresh chat.
    if (!retargeted) get().openSession(fresh.id);
    await get().loadTree();
    saveLayoutTick();
    return fresh;
  },

  takePendingChatStart: (id) => {
    const pending = get().pendingChatStarts[id];
    if (pending === undefined) return undefined;
    set((state) => {
      const pendingChatStarts = { ...state.pendingChatStarts };
      delete pendingChatStarts[id];
      return { pendingChatStarts };
    });
    return pending;
  },

  renameNode: async (kind, id, name) => {
    await tree.renameNode(kind, id, name);
    await get().loadTree();
  },

  setNodeMark: async (kind, id, mark) => {
    await tree.setNodeMark(kind, id, mark);
    await get().loadTree();
  },

  updateSession: async (id, input) => {
    await tree.updateSession(id, input);
    await get().loadTree();
  },

  clearNodeWorktree: async (kind, id) => {
    await tree.clearNodeWorktree(kind, id);
    await get().loadTree();
  },

  setGroupWorktree: async (id, worktreePath, worktreeBaseRef) => {
    await tree.setGroupWorktree(id, worktreePath, worktreeBaseRef);
    await get().loadTree();
  },

  setGroupProject: async (id, projectId) => {
    await tree.setGroupProject(id, projectId);
    await get().loadTree();
  },

  deleteNode: async (kind, id, options) => {
    try {
      await tree.deleteNode(kind, id, options?.deleteNative);
    } finally {
      await get().loadTree();
      set((state) => reconcileTabs(state));
      saveLayoutTick();
    }
  },

  deleteMany: async (nodes, options) => {
    // Delete sessions before groups and projects so parent removal cannot invalidate child IDs.
    const order = { session: 0, group: 1, project: 2 } as const;
    const sorted = [...nodes].sort((a, b) => order[a.kind] - order[b.kind]);
    const failures: string[] = [];
    for (const n of sorted) {
      try {
        await tree.deleteNode(n.kind, n.id, options?.deleteNative);
      } catch (err) {
        if (options?.deleteNative) {
          failures.push(err instanceof Error ? err.message : String(err));
        }
      }
    }
    await get().loadTree();
    set((state) => ({
      ...reconcileTabs(state),
      selection: [],
      selectionAnchor: null,
    }));
    saveLayoutTick();
    if (failures.length > 0) {
      throw new Error(failures.join("; "));
    }
  },

  archiveSession: async (id) => {
    // Archive, reload, and reconcile so tabs unmount and stop processes without deleting session data.
    await tree.setSessionArchived(id, true);
    await get().loadTree();
    set((state) => reconcileTabs(state));
    saveLayoutTick();
  },

  archiveMany: async (nodes) => {
    // Archive sequentially, then reload/reconcile/save once. Concurrent refreshes can destabilize virtualized
    // rows and trigger React's maximum-update-depth failure. Sessions go before groups so a session inside a
    // selected group is still addressable; projects have no archive state and are skipped.
    for (const n of nodes) {
      if (n.kind === "session") await tree.setSessionArchived(n.id, true).catch(() => {});
    }
    for (const n of nodes) {
      if (n.kind === "group") await tree.archiveGroup(n.id).catch(() => {});
    }
    await get().loadTree();
    set((state) => ({
      ...reconcileTabs(state),
      selection: [],
      selectionAnchor: null,
    }));
    saveLayoutTick();
  },

  archiveGroup: async (id) => {
    // Group archive hides a tombstone and all children, then reloads, reconciles tabs, and saves layout once.
    await tree.archiveGroup(id);
    await get().loadTree();
    set((state) => reconcileTabs(state));
    saveLayoutTick();
  },

  archiveCollection: async (id) => {
    // Like archiveGroup: the collection becomes a hidden tombstone; reload, reconcile tabs, and save once.
    await tree.archiveCollection(id);
    await get().loadTree();
    set((state) => reconcileTabs(state));
    saveLayoutTick();
  },

  restoreSession: async (id) => {
    // Clear the archive marker and refresh both the normal tree and archive list.
    await tree.setSessionArchived(id, false);
    await Promise.all([get().loadTree(), get().loadArchived()]);
  },

  loadArchived: async () => {
    try {
      const list = await tree.listArchivedSessions();
      set({ archivedSessions: list });
    } catch {
      /* Preserve the previous list if loading fails. */
    }
  },

  setGlobalSearchOpen: (open) => {
    set({ globalSearchOpen: open });
  },

  moveNode: async (
    kind,
    id,
    targetProjectId,
    targetGroupId,
    targetParentSessionId,
    sortOrder,
  ) => {
    await tree.moveNode(
      kind,
      id,
      targetProjectId,
      targetGroupId,
      targetParentSessionId,
      sortOrder,
    );
    await get().loadTree();
  },

  moveMany: async (
    ids,
    targetProjectId,
    targetGroupId,
    targetParentSessionId,
    startOrder = Date.now(),
  ) => {
    // Move sequentially with increasing sort order, then reload once. Avoid concurrent refresh races and rerender loops.
    let order = startOrder;
    for (const id of ids) {
      await tree
        .moveNode(
          "session",
          id,
          targetProjectId,
          targetGroupId,
          targetParentSessionId,
          order++,
        )
        .catch(() => {});
    }
    await get().loadTree();
    set({ selection: [], selectionAnchor: null });
    saveLayoutTick();
  },

  selectSingle: (node) => set({ selection: [node], selectionAnchor: node.id }),

  toggleSelect: (node) =>
    set((state) => {
      const exists = state.selection.some((s) => s.id === node.id);
      return {
        selection: exists
          ? state.selection.filter((s) => s.id !== node.id)
          : [...state.selection, node],
        selectionAnchor: node.id,
      };
    }),

  setSelection: (nodes, anchor) =>
    set({ selection: nodes, selectionAnchor: anchor }),

  clearSelection: () => set({ selection: [], selectionAnchor: null }),

  setInspectTarget: (node) => set({ inspectTarget: node }),
  setRevealSuppress: (id) => set({ revealSuppressId: id }),
  setRevealProject: (id) => set({ revealProjectId: id }),
  setRevealSession: (id) => set({ revealSessionId: id }),

  toggleCollapsed: async (kind, id) => {
    if (kind === "project") {
      const cur = get().projects.find((p) => p.id === id);
      if (!cur) return;
      const next = !cur.collapsed;
      rememberShareCollapse(kind, id, next);
      set((state) => ({
        projects: state.projects.map((p) =>
          p.id === id ? { ...p, collapsed: next } : p,
        ),
      }));
      try {
        await tree.setCollapsed("project", id, next);
        set({ treeMutationError: null });
      } catch (error) {
        set((state) => ({
          projects: state.projects.map((p) => p.id === id && p.collapsed === next ? { ...p, collapsed: cur.collapsed } : p),
          treeMutationError: error instanceof Error ? error.message : String(error),
        }));
        await get().loadTree();
      }
    } else if (kind === "group") {
      const cur = get().groups.find((g) => g.id === id);
      if (!cur) return;
      const next = !cur.collapsed;
      rememberShareCollapse(kind, id, next);
      set((state) => ({
        groups: state.groups.map((g) =>
          g.id === id ? { ...g, collapsed: next } : g,
        ),
      }));
      tree.setCollapsed("group", id, next).catch(() => {});
    } else {
      // Session collapse is visible only with children, but persistence is allowed for every session.
      const cur = get().sessions.find((s) => s.id === id);
      if (cur) {
        const next = !cur.collapsed;
        rememberShareCollapse(kind, id, next);
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === id ? { ...s, collapsed: next } : s,
          ),
        }));
        tree.setCollapsed("session", id, next).catch(() => {});
        return;
      }
      // Ephemeral sessions keep collapse state in memory because they are not in the database.
      const eph = get().ephemeralSessions[id];
      if (!eph) return;
      set((state) => ({
        ephemeralSessions: {
          ...state.ephemeralSessions,
          [id]: { ...eph, collapsed: !eph.collapsed },
        },
      }));
    }
  },

  openSession: (id, opts) => {
    // Explicitly opening a session always starts it, so drop any leftover dormant mark from a restored
    // workspace whose pane was closed before it was ever woken. Non-dormant sessions are unaffected.
    get().wakeSession(id);
    set((state) => {
      // Opening/focusing no longer clears notifications immediately; `useNotifications` waits two seconds.
      const notifications = state.notifications;

      // Browser nodes open/focus a center browser tab keyed by node ID, outside pane trees and desktop only.
      const sess = state.sessions.find((s) => s.id === id);
      if (sess?.kind === "browser") {
        // Only desktop shells can host native child browser views.
        if (!isTauri && !env.isElectron) return { notifications };
        if (state.browserTabs[id]) {
          return {
            notifications,
            activeTabId: id,
            activeSessionId: null,
            focusedPaneId: null,
          };
        }
        const tab: BrowserTab = {
          id,
          url: sess.browserUrl || "about:blank",
          title: "",
          loading: false,
          chromeHidden: false,
        };
        return {
          notifications,
          browserTabs: { ...state.browserTabs, [id]: tab },
          openTabs: [...state.openTabs, id],
          activeTabId: id,
          activeSessionId: null,
          focusedPaneId: null,
        };
      }

      // Focus an already visible tab instead of duplicating the session.
      const inOpen = locate(state.paneTrees, state.openTabs, id);
      if (inOpen) {
        return {
          notifications,
          liveTabs: state.liveTabs.filter((t) => t !== id),
          activeTabId: inOpen.tabId,
          lastActiveSessionTabId: inOpen.tabId,
          activeSessionId: id,
          focusedPaneId: inOpen.paneId,
        };
      }

      // Locate the target in a background tab whose whole split tree remains intact.
      const inLive = locate(state.paneTrees, state.liveTabs, id);

      // An agent slot must still contain an agent. Older layouts can lack pins, and archiving the
      // agent in a split can leave only its scratch terminal under the original tab ID.
      const sessById = new Map(state.sessions.map((s) => [s.id, s]));
      const isReusableTab = (tabId: SessionId | null): tabId is SessionId => {
        if (!tabId || state.pinnedTabs.includes(tabId)) return false;
        const tree = state.paneTrees[tabId];
        return !!tree && collectSessionIds(tree).some((sid) => {
          const session = sessById.get(sid);
          return session && session.kind !== "terminal" && session.kind !== "browser";
        });
      };
      // Terminal sessions do not displace the agent main slot. They open pinned like scratch terminals; only
      // agent sessions reuse the single agent slot.
      const openedSess = sess ?? state.ephemeralSessions[id];
      const isTerminalKind = openedSess?.kind === "terminal";
      const reuseTabId =
        state.singleTabMode && !opts?.newTab && !isTerminalKind
          ? isReusableTab(state.activeTabId)
            ? state.activeTabId
            : (state.openTabs.find((t) => isReusableTab(t)) ?? null)
          : null;
      const canReuse = reuseTabId != null;

      if (canReuse) {
        // Reuse the current slot browser-style, moving the old complete pane tree into `liveTabs` intact.
        const oldTabId = reuseTabId!;
        const idx = state.openTabs.indexOf(oldTabId);
        const openTabs = [...state.openTabs];
        const paneTrees = { ...state.paneTrees };
        let liveTabs = state.liveTabs.filter((t) => t !== id);

        // Restore the complete target tree from background, or create a single pane.
        let newTabId: SessionId;
        let focusedPaneId: string;
        if (inLive) {
          newTabId = inLive.tabId;
          focusedPaneId = inLive.paneId;
          liveTabs = liveTabs.filter((t) => t !== newTabId);
        } else {
          const leaf = makeLeaf(id);
          newTabId = id;
          paneTrees[id] = leaf;
          focusedPaneId = leaf.paneId;
        }

        if (!liveTabs.includes(oldTabId)) liveTabs.push(oldTabId);
        // On overflow, evict the oldest inactive background tab and show a notice. If all are active, ask
        // through `LiveTabsOverLimitDialog` and preserve overflow when declined.
        const eviction = evictLiveOverflow(
          liveTabs,
          paneTrees,
          state.maxLiveTabs,
          state.runtimes,
          notifications,
          sessById,
        );
        liveTabs = eviction.liveTabs;
        const liveEvictNotice = eviction.notice ?? state.liveEvictNotice;
        const liveEvictAsk = eviction.ask;
        openTabs[idx] = newTabId;

        return {
          notifications,
          openTabs,
          paneTrees,
          liveTabs,
          liveEvictNotice,
          liveEvictAsk,
          activeTabId: newTabId,
          lastActiveSessionTabId: newTabId,
          activeSessionId: id,
          focusedPaneId,
        };
      }

      // Opening in a new tab restores a background tree or creates one pane. Explicit new tabs and Terminal
      // tabs are pinned; a tab created only because no reusable slot exists becomes the next main slot.
      const pin = !!opts?.newTab || (state.singleTabMode && isTerminalKind);
      if (inLive) {
        return {
          notifications,
          liveTabs: state.liveTabs.filter((t) => t !== inLive.tabId),
          openTabs: [...state.openTabs, inLive.tabId],
          pinnedTabs: pin
            ? [...state.pinnedTabs, inLive.tabId]
            : state.pinnedTabs,
          activeTabId: inLive.tabId,
          lastActiveSessionTabId: inLive.tabId,
          activeSessionId: id,
          focusedPaneId: inLive.paneId,
        };
      }
      const leaf = makeLeaf(id);
      return {
        notifications,
        openTabs: [...state.openTabs, id],
        pinnedTabs: pin ? [...state.pinnedTabs, id] : state.pinnedTabs,
        paneTrees: { ...state.paneTrees, [id]: leaf },
        activeTabId: id,
        lastActiveSessionTabId: id,
        activeSessionId: id,
        focusedPaneId: leaf.paneId,
      };
    });
    set((state) => ({ sessionOpenRequest: { sessionId: id, revision: (state.sessionOpenRequest?.revision ?? 0) + 1 } }));
    get().pruneEphemeral();
    saveLayoutTick();
  },

  setMobileActiveSession: (id) => set({ mobileActiveSessionId: id }),

  setActiveTab: (tabId) => {
    set((state) => {
      if (state.pluginTabs[tabId]) {
        const prevIsNonPlugin =
          Boolean(state.activeTabId && state.activeTabId !== tabId && !state.pluginTabs[state.activeTabId]);
        const currentPlugin = state.pluginTabs[tabId];
        const pluginTabs = prevIsNonPlugin
          ? {
              ...state.pluginTabs,
              [tabId]: {
                ...currentPlugin,
                returnTabId: state.activeTabId ?? undefined,
                returnPaneId: state.focusedPaneId ?? undefined,
              },
            }
          : state.pluginTabs;
        return {
          pluginTabs,
          activeTabId: tabId,
          activeSessionId: null,
          focusedPaneId: null,
        };
      }
      if (
        state.docTabs[tabId] ||
        state.browserTabs[tabId] ||
        state.taskTabs[tabId] ||
        state.newSessionTabs[tabId]
      ) {
        // Document/browser/task/new-session tabs have no session or focused pane, naturally disabling session-only controls.
        return {
          activeTabId: tabId,
          activeSessionId: null,
          focusedPaneId: null,
        };
      }
      const t = state.paneTrees[tabId];
      const task = state.activeTabId
        ? state.taskTabs[state.activeTabId] ?? state.newSessionTabs[state.activeTabId] ?? state.pluginTabs[state.activeTabId]
        : undefined;
      const leaf = t ? taskReturnLeaf(t, tabId, task) : null;
      return {
        activeTabId: tabId,
        // Update the reusable-session anchor only for session tabs, preserving it while viewing documents/browsers/plugins.
        lastActiveSessionTabId: t ? tabId : state.lastActiveSessionTabId,
        activeSessionId: leaf?.sessionId ?? tabId,
        focusedPaneId: leaf?.paneId ?? null,
      };
    });
    saveLayoutTick();
  },

  reorderTab: (tabId, targetId, side) => {
    let changed = false;
    set((state) => {
      if (tabId === targetId) return {};
      if (!state.openTabs.includes(tabId) || !state.openTabs.includes(targetId))
        return {};
      // Remove the dragged tab, then insert it before or after the target's current position.
      const openTabs = state.openTabs.filter((t) => t !== tabId);
      const at = openTabs.indexOf(targetId) + (side === "after" ? 1 : 0);
      openTabs.splice(at, 0, tabId);
      if (openTabs.every((t, i) => t === state.openTabs[i])) return {}; // Avoid rerender when order is unchanged.
      changed = true;
      return { openTabs };
    });
    if (changed) saveLayoutTick();
  },

  closeTab: (tabId) => {
    // A document beside a conversation is not a tab; closing it from its own view just removes it.
    if (get().dockDocs[tabId]) {
      get().closeDockDoc(tabId);
      return;
    }
    const closingPluginSnapshot = get().pluginTabs[tabId];
    // Explicit tab closure terminates all contained sessions here. Unmount also serves automatic detach-only
    // flows in browser mode, so it cannot express user intent reliably. Repeated stops are idempotent.
    stopTabSessions(get(), tabId);
    set((state) => {
      const idx = state.openTabs.indexOf(tabId);
      const openTabs = state.openTabs.filter((t) => t !== tabId);
      const paneTrees = { ...state.paneTrees };
      delete paneTrees[tabId];
      // Remove document/browser/task/plugin metadata when those tabs close.
      const docTabs = { ...state.docTabs };
      const closingPlan = docTabs[tabId]?.plan;
      delete docTabs[tabId];
      const browserTabs = { ...state.browserTabs };
      delete browserTabs[tabId];
      const taskTabs = { ...state.taskTabs };
      const newSessionTabs = { ...state.newSessionTabs };
      const pluginTabs = { ...state.pluginTabs };
      const closingPlugin = pluginTabs[tabId];
      const closingTask = taskTabs[tabId] ?? newSessionTabs[tabId] ?? closingPlugin;
      delete taskTabs[tabId];
      delete newSessionTabs[tabId];
      delete pluginTabs[tabId];

      let { activeTabId, activeSessionId, focusedPaneId } = state;
      if (activeTabId === tabId) {
        const returnTab = (closingPlan ?? closingPlugin)?.returnTabId;
        const nextTab = returnTab && openTabs.includes(returnTab) ? returnTab : openTabs[idx] ?? openTabs[idx - 1] ?? null;
        activeTabId = nextTab;
        if (nextTab && paneTrees[nextTab]) {
          const leaf = taskReturnLeaf(paneTrees[nextTab], nextTab, closingPlan ?? closingTask);
          activeSessionId = leaf.sessionId;
          focusedPaneId = leaf.paneId;
        } else {
          // A document/browser/task/plugin next tab, or no tab, means no active session.
          activeSessionId = null;
          focusedPaneId = null;
        }
      }
      // Retarget a closed reuse anchor to the current or any remaining visible session tab.
      let lastActiveSessionTabId = state.lastActiveSessionTabId;
      if (lastActiveSessionTabId === tabId) {
        lastActiveSessionTabId =
          activeTabId && paneTrees[activeTabId]
            ? activeTabId
            : (openTabs.find((t) => paneTrees[t]) ?? null);
      }
      const pinnedTabs = state.pinnedTabs.filter((t) => t !== tabId);
      return {
        openTabs,
        paneTrees,
        docTabs,
        browserTabs,
        taskTabs,
        newSessionTabs,
        pluginTabs,
        pinnedTabs,
        activeTabId,
        lastActiveSessionTabId,
        activeSessionId,
        focusedPaneId,
      };
    });
    if (closingPluginSnapshot?.managed && closingPluginSnapshot.onClose && !closingManagedPluginTabIds.has(tabId)) {
      closingManagedPluginTabIds.add(tabId);
      try {
        closingPluginSnapshot.onClose();
      } finally {
        closingManagedPluginTabIds.delete(tabId);
      }
    }
    get().pruneEphemeral();
    saveLayoutTick();
  },

  // ── Document tabs opened by the built-in `view` editor ──
  openDocTab: (rawPath) => {
    const path = normalizeDocPath(rawPath);
    set((state) => {
      // Focus and reload an already-open canonical path because another `view` request asks for current content.
      const existing = Object.values(state.docTabs).find(
        (d) => d.path === path && d.kind !== "diff" && d.kind !== "changes" && d.kind !== "plan",
      );
      if (existing) {
        return {
          docTabs: {
            ...state.docTabs,
            [existing.id]: {
              ...existing,
              reloadNonce: existing.reloadNonce + 1,
            },
          },
          activeTabId: existing.id,
          activeSessionId: null,
          focusedPaneId: null,
        };
      }
      const tab = makeDocTab(path);
      return {
        docTabs: { ...state.docTabs, [tab.id]: tab },
        openTabs: [...state.openTabs, tab.id],
        activeTabId: tab.id,
        activeSessionId: null,
        focusedPaneId: null,
      };
    });
    saveLayoutTick();
  },

  openPlanTab: (text, title, cwd) => {
    if (!text.trim()) return;
    set((state) => {
      const existing = Object.values(state.docTabs).find(
        (d) => d.kind === "plan" && d.plan?.text === text && d.plan.cwd === cwd,
      );
      const origin = existing && state.activeTabId === existing.id ? existing.plan : {
        text, cwd, returnTabId: state.activeTabId ?? undefined, returnPaneId: state.focusedPaneId ?? undefined,
      };
      const tab: DocTab = {
        ...(existing ?? makeDocTab("")), title, kind: "plan", mode: existing?.mode ?? "visual", plan: origin,
      };
      return {
        docTabs: { ...state.docTabs, [tab.id]: tab },
        openTabs: existing ? state.openTabs : [...state.openTabs, tab.id],
        activeTabId: tab.id,
        activeSessionId: null,
        focusedPaneId: null,
      };
    });
    saveLayoutTick();
  },

  openDockDoc: (rawPath) => {
    const tab = makeDocTab(normalizeDocPath(rawPath));
    set((state) => ({ dockDocs: { ...state.dockDocs, [tab.id]: tab } }));
    return tab.id;
  },

  closeDockDoc: (id) =>
    set((state) => {
      if (!state.dockDocs[id]) return {};
      const dockDocs = { ...state.dockDocs };
      delete dockDocs[id];
      return { dockDocs };
    }),

  openDiffTab: (path, root, relative) => {
    set((state) => {
      // A file's diff tab is separate from its editor tab, and a second open refreshes it like `openDocTab`.
      const existing = Object.values(state.docTabs).find((d) => d.path === path && d.kind === "diff");
      if (existing) {
        return {
          docTabs: { ...state.docTabs, [existing.id]: { ...existing, diff: { root, path: relative }, reloadNonce: existing.reloadNonce + 1 } },
          activeTabId: existing.id,
          activeSessionId: null,
          focusedPaneId: null,
        };
      }
      const tab = makeDiffTab(path, root, relative);
      return {
        docTabs: { ...state.docTabs, [tab.id]: tab },
        openTabs: [...state.openTabs, tab.id],
        activeTabId: tab.id,
        activeSessionId: null,
        focusedPaneId: null,
      };
    });
    saveLayoutTick();
  },

  newDocTab: () => {
    set((state) => {
      // Drafts are not path-deduplicated; assign a unique Untitled title.
      const drafts = new Set(
        Object.values(state.docTabs)
          .filter((d) => d.isNew)
          .map((d) => d.title),
      );
      let title = "Untitled";
      for (let n = 2; drafts.has(title); n++) title = `Untitled-${n}`;
      const id = `doc-${genId()}`;
      const tab: DocTab = {
        id,
        path: "",
        title,
        kind: "code", // Start as plain text and reclassify after saving by file extension.
        mode: "source",
        dirty: false,
        pendingClose: false,
        reloadNonce: 0,
        isNew: true,
      };
      return {
        docTabs: { ...state.docTabs, [id]: tab },
        openTabs: [...state.openTabs, id],
        activeTabId: id,
        activeSessionId: null,
        focusedPaneId: null,
      };
    });
    saveLayoutTick();
  },

  // ── Task tabs opened from a conversation's background-task list ──
  openTaskTab: (sessionId, task) => {
    set((state) => {
      // One tab per task: a second open focuses it, the way `openDocTab` treats an already-open path.
      const existing = Object.values(state.taskTabs).find(
        (tab) => tab.sessionId === sessionId && tab.taskId === task.task_id,
      );
      if (existing) {
        return { activeTabId: existing.id, activeSessionId: null, focusedPaneId: null };
      }
      const id = `task-${genId()}`;
      const tab: TaskTab = {
        id,
        sessionId,
        taskId: task.task_id,
        // The static text rather than the live "Phase: agent" line, which would make the title flicker.
        title: task.summary || task.description || task.task_id,
        taskType: task.task_type,
        seed: task,
        returnTabId: state.activeTabId ? state.taskTabs[state.activeTabId]?.returnTabId ?? state.activeTabId : undefined,
        returnPaneId: (state.activeTabId ? state.taskTabs[state.activeTabId]?.returnPaneId : undefined) ?? state.focusedPaneId ?? undefined,
      };
      return {
        taskTabs: { ...state.taskTabs, [id]: tab },
        openTabs: [...state.openTabs, id],
        activeTabId: id,
        activeSessionId: null,
        focusedPaneId: null,
      };
    });
    saveLayoutTick();
  },

  hydrateTaskTab: (sessionId, task) => {
    set((state) => {
      const tab = Object.values(state.taskTabs).find((item) => item.sessionId === sessionId && item.taskId === task.task_id && !item.taskType);
      if (!tab) return {};
      return { taskTabs: { ...state.taskTabs, [tab.id]: { ...tab,
        title: task.summary || task.description || task.task_id, taskType: task.task_type, seed: task,
      } } };
    });
  },

  // ── New Session tabs opened from the New Session menu item ──
  openNewSessionTab: (target, requested) => {
    let opened = requested ?? "";
    set((state) => {
      if (requested && state.newSessionTabs[requested]) {
        return { activeTabId: requested, activeSessionId: null, focusedPaneId: null };
      }
      const id = requested ?? `new-session-${genId()}`;
      opened = id;
      // Leaving one local tab for another keeps the original return point, as task tabs do.
      const local = state.activeTabId ? state.taskTabs[state.activeTabId] ?? state.newSessionTabs[state.activeTabId] : undefined;
      const tab: NewSessionTab = {
        id,
        projectId: target.projectId,
        groupId: target.groupId ?? null,
        parentSessionId: target.parentSessionId ?? null,
        worktreePath: target.worktreePath ?? null,
        returnTabId: local ? local.returnTabId : state.activeTabId ?? undefined,
        returnPaneId: (local ? local.returnPaneId : undefined) ?? state.focusedPaneId ?? undefined,
      };
      return {
        newSessionTabs: { ...state.newSessionTabs, [id]: tab },
        openTabs: [...state.openTabs, id],
        activeTabId: id,
        activeSessionId: null,
        focusedPaneId: null,
      };
    });
    saveLayoutTick();
    return opened;
  },

  retargetNewSessionTab: (id, target) =>
    set((state) => {
      const tab = state.newSessionTabs[id];
      if (!tab) return {};
      return { newSessionTabs: { ...state.newSessionTabs, [id]: { ...tab,
        projectId: target.projectId, groupId: target.groupId ?? null, parentSessionId: target.parentSessionId ?? null,
        worktreePath: target.worktreePath ?? null,
      } } };
    }),

  upsertPluginTab: (input) => {
    const subKey = input.subKey || "main";
    const id = makePluginTabId(input.pluginId, subKey);
    const shouldActivate = input.activate !== false;
    set((state) => {
      const existing = state.pluginTabs[id];
      const currentLocal = state.activeTabId
        ? state.taskTabs[state.activeTabId] ?? state.newSessionTabs[state.activeTabId] ?? state.pluginTabs[state.activeTabId]
        : undefined;
      const prevIsNonPlugin =
        shouldActivate && Boolean(state.activeTabId && state.activeTabId !== id && !state.pluginTabs[state.activeTabId]);
      const returnTabId = prevIsNonPlugin
        ? (currentLocal ? currentLocal.returnTabId : state.activeTabId ?? undefined)
        : (existing?.returnTabId ?? (currentLocal ? currentLocal.returnTabId : state.activeTabId ?? undefined));
      const returnPaneId = prevIsNonPlugin
        ? ((currentLocal ? currentLocal.returnPaneId : undefined) ?? state.focusedPaneId ?? undefined)
        : (existing?.returnPaneId ?? ((currentLocal ? currentLocal.returnPaneId : undefined) ?? state.focusedPaneId ?? undefined));
      const nextParams = input.params ?? existing?.params ?? {};
      const nextRoute = input.route ?? existing?.route ?? "overview";
      const nextTab: PluginTab = {
        id,
        pluginId: input.pluginId,
        subKey,
        managed: input.managed ?? existing?.managed ?? false,
        route: nextRoute,
        params: nextParams,
        label: input.label !== undefined ? input.label : existing?.label,
        tooltip: input.tooltip !== undefined ? input.tooltip : existing?.tooltip,
        href: input.href !== undefined ? input.href : existing?.href,
        icon: input.icon !== undefined ? input.icon : existing?.icon,
        dirty: input.dirty !== undefined ? input.dirty : existing?.dirty,
        onActivate: existing?.onActivate,
        onClose: existing?.onClose,
        contextMenu: input.contextMenu !== undefined ? input.contextMenu : existing?.contextMenu,
        returnTabId,
        returnPaneId,
      };
      const alreadyInOpen = state.openTabs.includes(id);
      if (
        existing &&
        alreadyInOpen &&
        existing.route === nextTab.route &&
        existing.label === nextTab.label &&
        existing.tooltip === nextTab.tooltip &&
        existing.href === nextTab.href &&
        existing.icon === nextTab.icon &&
        existing.dirty === nextTab.dirty &&
        existing.contextMenu === nextTab.contextMenu &&
        Object.keys(existing.params).length === Object.keys(nextParams).length &&
        Object.entries(nextParams).every(([k, v]) => existing.params[k] === v) &&
        (!shouldActivate || state.activeTabId === id)
      ) {
        return {};
      }
      return {
        pluginTabs: { ...state.pluginTabs, [id]: nextTab },
        openTabs: alreadyInOpen ? state.openTabs : [...state.openTabs, id],
        ...(shouldActivate
          ? { activeTabId: id, activeSessionId: null, focusedPaneId: null }
          : {}),
      };
    });
    return id;
  },

  updatePluginTab: (pluginId, subKey, patch) =>
    set((state) => {
      const id = makePluginTabId(pluginId, subKey || "main");
      const existing = state.pluginTabs[id];
      if (!existing) return {};
      return {
        pluginTabs: {
          ...state.pluginTabs,
          [id]: {
            ...existing,
            ...patch,
            params: patch.params !== undefined ? patch.params : existing.params,
          },
        },
      };
    }),

  syncManagedPluginTabs: (pluginId, nextTabs, routeActive) =>
    set((state) => {
      const existingOfPlugin = Object.values(state.pluginTabs).filter((t) => t.pluginId === pluginId);
      if (nextTabs.length === 0) {
        if (existingOfPlugin.length === 0) return {};
        const removeSet = new Set(existingOfPlugin.map((t) => t.id));
        const firstIdx = state.openTabs.findIndex((t) => removeSet.has(t));
        const openTabs = state.openTabs.filter((t) => !removeSet.has(t));
        const pluginTabs = { ...state.pluginTabs };
        for (const id of removeSet) delete pluginTabs[id];
        const pinnedTabs = state.pinnedTabs.filter((t) => !removeSet.has(t));
        let { activeTabId, activeSessionId, focusedPaneId } = state;
        if (activeTabId && removeSet.has(activeTabId)) {
          const closing = state.pluginTabs[activeTabId] ?? existingOfPlugin[0];
          const returnTab = closing?.returnTabId;
          const nextTab =
            returnTab && openTabs.includes(returnTab)
              ? returnTab
              : openTabs[Math.max(0, firstIdx)] ?? openTabs[Math.max(0, firstIdx - 1)] ?? null;
          activeTabId = nextTab;
          if (nextTab && state.paneTrees[nextTab]) {
            const leaf = taskReturnLeaf(state.paneTrees[nextTab], nextTab, closing);
            activeSessionId = leaf.sessionId;
            focusedPaneId = leaf.paneId;
          } else {
            activeSessionId = null;
            focusedPaneId = null;
          }
        }
        return { openTabs, pluginTabs, pinnedTabs, activeTabId, activeSessionId, focusedPaneId };
      }

      const currentLocal = state.activeTabId
        ? state.taskTabs[state.activeTabId] ?? state.newSessionTabs[state.activeTabId] ?? state.pluginTabs[state.activeTabId]
        : undefined;
      const inheritedReturnTabId =
        existingOfPlugin[0]?.returnTabId ?? (currentLocal ? currentLocal.returnTabId : state.activeTabId ?? undefined);
      const inheritedReturnPaneId =
        existingOfPlugin[0]?.returnPaneId ??
        ((currentLocal ? currentLocal.returnPaneId : undefined) ?? state.focusedPaneId ?? undefined);

      const incomingIds = nextTabs.map((item) => makePluginTabId(pluginId, item.subKey));
      const incomingSet = new Set(incomingIds);
      const mainPlaceholderId = makePluginTabId(pluginId, "main");
      const openTabs: string[] = [];
      const placed = new Set<string>();

      for (const tabId of state.openTabs) {
        if (tabId === mainPlaceholderId && !incomingSet.has(mainPlaceholderId) && !placed.has(incomingIds[0])) {
          openTabs.push(incomingIds[0]);
          placed.add(incomingIds[0]);
          continue;
        }
        if (state.pluginTabs[tabId]?.pluginId === pluginId) {
          if (incomingSet.has(tabId) && !placed.has(tabId)) {
            openTabs.push(tabId);
            placed.add(tabId);
          }
          continue;
        }
        openTabs.push(tabId);
      }
      for (const id of incomingIds) {
        if (!placed.has(id)) {
          openTabs.push(id);
          placed.add(id);
        }
      }

      const pluginTabs = { ...state.pluginTabs };
      for (const old of existingOfPlugin) {
        if (!incomingSet.has(old.id)) delete pluginTabs[old.id];
      }
      nextTabs.forEach((item, idx) => {
        const id = incomingIds[idx];
        const prev = state.pluginTabs[id];
        pluginTabs[id] = {
          id,
          pluginId,
          subKey: item.subKey,
          managed: true,
          route: item.route,
          params: item.params,
          label: item.label,
          tooltip: item.tooltip,
          href: item.href,
          icon: item.icon,
          dirty: item.dirty,
          onActivate: item.onActivate,
          onClose: item.onClose,
          contextMenu: item.contextMenu,
          returnTabId: prev?.returnTabId ?? inheritedReturnTabId,
          returnPaneId: prev?.returnPaneId ?? inheritedReturnPaneId,
        };
      });

      let { activeTabId, activeSessionId, focusedPaneId } = state;
      if (routeActive) {
        // Only grant active focus to a plugin's reported active tab while the host route is actually on this plugin.
        const activeItem = nextTabs.find((item) => item.active) ?? nextTabs[0];
        activeTabId = makePluginTabId(pluginId, activeItem.subKey);
        activeSessionId = null;
        focusedPaneId = null;
      } else if (activeTabId === mainPlaceholderId && !incomingSet.has(mainPlaceholderId)) {
        activeTabId = incomingIds[0];
        activeSessionId = null;
        focusedPaneId = null;
      } else if (activeTabId && state.pluginTabs[activeTabId]?.pluginId === pluginId && !incomingSet.has(activeTabId)) {
        const closing = state.pluginTabs[activeTabId];
        const returnTab = closing?.returnTabId;
        const nextTab = returnTab && openTabs.includes(returnTab) ? returnTab : openTabs[0] ?? null;
        activeTabId = nextTab;
        if (nextTab && state.paneTrees[nextTab]) {
          const leaf = taskReturnLeaf(state.paneTrees[nextTab], nextTab, closing);
          activeSessionId = leaf.sessionId;
          focusedPaneId = leaf.paneId;
        } else {
          activeSessionId = null;
          focusedPaneId = null;
        }
      }

      return { openTabs, pluginTabs, activeTabId, activeSessionId, focusedPaneId };
    }),

  closePluginTabsByPlugin: (pluginId) =>
    set((state) => {
      const matching = Object.values(state.pluginTabs).filter((t) => t.pluginId === pluginId);
      if (matching.length === 0) return {};
      const removeSet = new Set(matching.map((t) => t.id));
      const firstIdx = state.openTabs.findIndex((t) => removeSet.has(t));
      const openTabs = state.openTabs.filter((t) => !removeSet.has(t));
      const pluginTabs = { ...state.pluginTabs };
      for (const id of removeSet) delete pluginTabs[id];
      const pinnedTabs = state.pinnedTabs.filter((t) => !removeSet.has(t));
      let { activeTabId, activeSessionId, focusedPaneId } = state;
      if (activeTabId && removeSet.has(activeTabId)) {
        const closing = state.pluginTabs[activeTabId] ?? matching[0];
        const returnTab = closing?.returnTabId;
        const nextTab =
          returnTab && openTabs.includes(returnTab)
            ? returnTab
            : openTabs[Math.max(0, firstIdx)] ?? openTabs[Math.max(0, firstIdx - 1)] ?? null;
        activeTabId = nextTab;
        if (nextTab && state.paneTrees[nextTab]) {
          const leaf = taskReturnLeaf(state.paneTrees[nextTab], nextTab, closing);
          activeSessionId = leaf.sessionId;
          focusedPaneId = leaf.paneId;
        } else {
          activeSessionId = null;
          focusedPaneId = null;
        }
      }
      return { openTabs, pluginTabs, pinnedTabs, activeTabId, activeSessionId, focusedPaneId };
    }),

  setDocTabPath: (id, rawPath) =>
    set((state) => {
      const path = normalizeDocPath(rawPath);
      const title = path.split(/[\\/]/).pop() || path;
      return patchDoc(state, id, { path, title, kind: docKindOf(path), isNew: false });
    }),

  refreshDocTab: (id) =>
    set((state) => {
      const tab = findDocTab(state, id);
      return tab ? patchDoc(state, id, { reloadNonce: tab.reloadNonce + 1 }) : {};
    }),

  setDocTabMode: (id, mode) => set((state) => patchDoc(state, id, { mode })),

  setDocTabViewport: (id, viewport) => set((state) => patchDoc(state, id, { viewport })),

  setDocTabDirty: (id, dirty) => set((state) => patchDoc(state, id, { dirty })),

  requestCloseDocTab: (id) => {
    const tab = findDocTab(get(), id);
    if (!tab) return;
    if (!tab.dirty) {
      get().closeTab(id);
      return;
    }
    set((state) => patchDoc(state, id, { pendingClose: true }));
  },

  cancelCloseDocTab: (id) => set((state) => patchDoc(state, id, { pendingClose: false })),

  // ── Browser tabs, desktop only ──
  openBrowserTab: (url, opts) => {
    const tab: BrowserTab = {
      id: `browser-${genId()}`,
      url: url ?? "about:blank",
      title: "",
      loading: false,
      chromeHidden: opts?.chromeHidden ?? false,
      openerTabId: opts?.openerTabId,
      openerUrl: opts?.openerUrl,
    };
    set((state) => ({
      browserTabs: { ...state.browserTabs, [tab.id]: tab },
      openTabs: [...state.openTabs, tab.id],
      activeTabId: tab.id,
      activeSessionId: null,
      focusedPaneId: null,
    }));
    saveLayoutTick();
  },

  applyBrowserState: (id, patch) => {
    set((state) =>
      state.browserTabs[id]
        ? {
            browserTabs: {
              ...state.browserTabs,
              [id]: { ...state.browserTabs[id], ...patch },
            },
          }
        : {},
    );
    // Persist the last URL for tree-bound browser tabs with a debounce; independent `browser-` tabs are drafts.
    if (!patch.url || patch.url === "about:blank" || id.startsWith("browser-"))
      return;
    const sess = get().sessions.find((s) => s.id === id);
    if (sess?.kind !== "browser") return;
    clearTimeout(browserUrlTimers.get(id));
    browserUrlTimers.set(
      id,
      setTimeout(() => {
        browserUrlTimers.delete(id);
        const url = get().browserTabs[id]?.url;
        if (!url || url === "about:blank") return;
        if (get().sessions.find((s) => s.id === id)?.browserUrl === url) return;
        void setBrowserUrl(id, url).catch(() => {});
        // Update local sessions immediately to avoid duplicate writes during the debounce window.
        set((state) => ({
          sessions: state.sessions.map((s) =>
            s.id === id ? { ...s, browserUrl: url } : s,
          ),
        }));
      }, 1000),
    );
  },

  closeLiveTab: (tabId) => {
    // Manual background-tab closure expresses termination intent and must kill server processes in browser mode.
    // Automatic overflow eviction remains detach-only because it is not an explicit user close.
    if (get().liveTabs.includes(tabId)) {
      stopTabSessions(get(), tabId);
    }
    set((state) => {
      if (!state.liveTabs.includes(tabId)) return {};
      const paneTrees = { ...state.paneTrees };
      delete paneTrees[tabId];
      return { paneTrees, liveTabs: state.liveTabs.filter((t) => t !== tabId) };
    });
    get().pruneEphemeral();
    saveLayoutTick();
  },

  moveTabToBackground: (tabId) => {
    set((state) => {
      // Only visible pane-tree tabs containing a named session can move to the background.
      if (!state.openTabs.includes(tabId)) return {};
      const tree = state.paneTrees[tabId];
      if (!tree) return {};
      const sessById = new Map(state.sessions.map((s) => [s.id, s]));
      const hasNamed = collectSessionIds(tree).some((sid) => sessById.has(sid));
      if (!hasNamed) return {};

      const idx = state.openTabs.indexOf(tabId);
      const openTabs = state.openTabs.filter((t) => t !== tabId);
      // Remove background tabs from the pinned set because they no longer participate in reuse selection.
      const pinnedTabs = state.pinnedTabs.filter((t) => t !== tabId);
      // Append uniquely to `liveTabs`, preserving the complete pane tree.
      let liveTabs = state.liveTabs.filter((t) => t !== tabId);
      liveTabs.push(tabId);
      const paneTrees = { ...state.paneTrees };

      // If active, transfer focus to a neighboring visible tab.
      let {
        activeTabId,
        activeSessionId,
        focusedPaneId,
        lastActiveSessionTabId,
      } = state;
      if (activeTabId === tabId) {
        const nextTab = openTabs[idx] ?? openTabs[idx - 1] ?? null;
        activeTabId = nextTab;
        if (nextTab && paneTrees[nextTab]) {
          const leaf = firstLeaf(paneTrees[nextTab]);
          activeSessionId = leaf.sessionId;
          focusedPaneId = leaf.paneId;
        } else {
          // A document/browser neighbor, or no neighbor, means no active session.
          activeSessionId = null;
          focusedPaneId = null;
        }
      }
      // Retarget the reuse anchor to the current or another visible session tab.
      if (lastActiveSessionTabId === tabId) {
        lastActiveSessionTabId =
          activeTabId && paneTrees[activeTabId]
            ? activeTabId
            : (openTabs.find((t) => paneTrees[t]) ?? null);
      }

      // Apply standard overflow eviction; the newly backgrounded tab sits at the tail and is evicted last.
      const eviction = evictLiveOverflow(
        liveTabs,
        paneTrees,
        state.maxLiveTabs,
        state.runtimes,
        state.notifications,
        sessById,
      );
      liveTabs = eviction.liveTabs;
      const liveEvictNotice = eviction.notice ?? state.liveEvictNotice;
      const liveEvictAsk = eviction.ask;

      return {
        openTabs,
        pinnedTabs,
        liveTabs,
        paneTrees,
        activeTabId,
        activeSessionId,
        focusedPaneId,
        lastActiveSessionTabId,
        liveEvictNotice,
        liveEvictAsk,
      };
    });
    get().pruneEphemeral();
    saveLayoutTick();
  },

  clearLiveEvictNotice: () => set({ liveEvictNotice: null }),

  dismissLiveEvictAsk: () => set({ liveEvictAsk: false }),

  focusPane: (paneId, sessionId) => {
    set({ activeSessionId: sessionId, focusedPaneId: paneId });
    saveLayoutTick();
  },

  splitNew: async (direction, source = "unknown") => {
    const { activeTabId, focusedPaneId, activeSessionId } = get();
    if (!activeTabId || !focusedPaneId || !activeSessionId) return;
    const focused =
      get().sessions.find((s) => s.id === activeSessionId) ??
      get().ephemeralSessions[activeSessionId];
    if (!focused) return;

    // Inherit the focused pane's runtime working directory.
    let cwd: string | null = null;
    try {
      cwd = await getSessionCwd(activeSessionId);
    } catch {
      /* Fall back when the session is not running or the query fails. */
    }

    // Split panes create in-memory plain terminals only, avoiding an unexpected second agent launch.
    // Inherit an explicit shell from a terminal pane; otherwise fall back to the global default shell.
    const inheritedShell = focused.kind === "terminal" ? focused.shell : null;
    const shell = inheritedShell || get().defaultShell || null;
    const id = `eph-${genId()}`;
    const ephemeral: Session = {
      id,
      projectId: focused.projectId,
      groupId: focused.groupId ?? null,
      name: t("store.splitPane"),
      kind: "terminal",
      shell,
      cwd: cwd ?? focused.cwd ?? null,
      envJson: null,
      initCmd: null,
      hotkey: null,
      // Attach a split terminal beneath its focused source session so the sidebar reflects its origin.
      parentSessionId: focused.id,
      // Ephemeral sessions start collapsed so nested splits do not automatically expand the Scratch tree.
      collapsed: true,
      worktreePath: null,
      sortOrder: 0,
      // Use the current Unix time for frontend-only sessions instead of displaying the epoch.
      createdAt: Math.floor(Date.now() / 1000),
    };

    let created = false;
    set((state) => {
      const curTree = state.paneTrees[activeTabId];
      if (!curTree) return {};
      const newTree = splitAt(curTree, focusedPaneId, direction, id);
      const newLeaf = findBySession(newTree, id);
      if (!newLeaf) return {};
      created = true;
      return {
        paneTrees: { ...state.paneTrees, [activeTabId]: newTree },
        ephemeralSessions: { ...state.ephemeralSessions, [id]: ephemeral },
        runtimes: { ...state.runtimes, [id]: { status: "idle" } },
        activeSessionId: id,
        focusedPaneId: newLeaf?.paneId ?? state.focusedPaneId,
      };
    });
    if (created) {
      traceSplit(
        source,
        `${direction} split ${id} from ${activeSessionId} in tab ${activeTabId}`,
        { sessionIds: [id], parentSessionId: activeSessionId, tabId: activeTabId, direction },
      );
    }
    saveLayoutTick();
  },

  openSessionInSplit: (sessionId, direction, opts) => {
    const st = get();
    const session = st.sessions.find((s) => s.id === sessionId) ?? st.ephemeralSessions[sessionId];
    // Browser nodes live in their own tabs, outside pane trees.
    if (!session || session.kind === "browser") return;
    const paneId = opts?.paneId ?? st.focusedPaneId;
    if (!st.activeTabId || !st.paneTrees[st.activeTabId] || !paneId) {
      st.openSession(sessionId, { newTab: true });
      return;
    }
    // The whole move is computed up front and committed by one `set`, so the session never leaves the rendered
    // layout in between and its terminal is not unmounted.
    const placed = placeInSplit(st, sessionId, paneId, direction, !!opts?.before);
    if (!placed) return;
    // Placing a session is an intent to run it, exactly like opening it.
    st.wakeSession(sessionId);
    set(placed);
    traceSplit(opts?.source ?? "unknown", `${direction} split ${sessionId} beside ${paneId} in tab ${placed.activeTabId}`, {
      sessionIds: [sessionId],
      tabId: placed.activeTabId ?? undefined,
      direction,
    });
    get().pruneEphemeral();
    saveLayoutTick();
  },

  openSessionInPane: (sessionId, paneId) => {
    const st = get();
    const session = st.sessions.find((s) => s.id === sessionId) ?? st.ephemeralSessions[sessionId];
    if (!session || session.kind === "browser") return;
    const target = paneId ?? st.focusedPaneId;
    if (!st.activeTabId || !st.paneTrees[st.activeTabId] || !target) {
      st.openSession(sessionId);
      return;
    }
    // A named session displaced from the pane keeps running in the background, like a tab replaced under
    // single-tab mode; a scratch terminal has nothing to come back to and is closed.
    const sessById = new Map(st.sessions.map((s) => [s.id, s]));
    const next = placeInPane(st, sessionId, target, (sid) => sessById.has(sid));
    if (!next) return;
    st.wakeSession(sessionId);
    const { backgrounded, ...layout } = next;
    const eviction = backgrounded
      ? evictLiveOverflow(
          layout.liveTabs,
          layout.paneTrees,
          st.maxLiveTabs,
          st.runtimes,
          st.notifications,
          sessById,
        )
      : null;
    set({
      ...layout,
      ...(eviction
        ? {
            liveTabs: eviction.liveTabs,
            liveEvictNotice: eviction.notice ?? st.liveEvictNotice,
            liveEvictAsk: eviction.ask,
          }
        : {}),
    });
    get().pruneEphemeral();
    saveLayoutTick();
  },

  tileSessions: (sessionIds) => {
    const st = get();
    const ids = [...new Set(sessionIds)].filter((id) => {
      const session = st.sessions.find((s) => s.id === id) ?? st.ephemeralSessions[id];
      return !!session && session.kind !== "browser";
    });
    if (ids.length === 0) return;
    if (ids.length === 1) {
      st.openSession(ids[0], { newTab: true });
      return;
    }
    const placed = placeInGrid(st, ids);
    if (!placed) return;
    const tiled = ids.slice(0, GRID_MAX);
    for (const id of tiled) st.wakeSession(id);
    set(placed);
    traceSplit("tile", `tiled ${tiled.length} sessions in tab ${placed.activeTabId}`, {
      sessionIds: tiled,
      tabId: placed.activeTabId ?? undefined,
    });
    get().pruneEphemeral();
    saveLayoutTick();
  },

  closePane: () => {
    const { activeTabId, activeSessionId, focusedPaneId, paneTrees } = get();
    if (!activeTabId) return;
    const t = paneTrees[activeTabId];
    if (!t) return;
    const targetPaneId =
      (focusedPaneId && findLeaf(t, focusedPaneId)?.paneId) ||
      (activeSessionId && findBySession(t, activeSessionId)?.paneId) ||
      firstLeaf(t).paneId;
    const removed = removeLeaf(t, targetPaneId);
    if (removed === null) {
      // Closing the last pane closes the entire tab.
      get().closeTab(activeTabId);
      return;
    }
    set((state) => {
      const leaf = firstLeaf(removed);
      return {
        paneTrees: { ...state.paneTrees, [activeTabId]: removed },
        activeSessionId: leaf.sessionId,
        focusedPaneId: leaf.paneId,
      };
    });
    get().pruneEphemeral();
    saveLayoutTick();
  },

  closeSession: (sessionId) => {
    // Remove the exited process's pane, closing its tab when last, while leaving the app in an empty state.
    const { paneTrees, openTabs, liveTabs } = get();
    const loc = locate(paneTrees, openTabs, sessionId);
    if (!loc) {
      // If the pane belongs to a background tab, prune it there and remove the tab if its tree becomes empty.
      const bg = locate(paneTrees, liveTabs, sessionId);
      if (bg) {
        const t = paneTrees[bg.tabId];
        const removed = t ? removeLeaf(t, bg.paneId) : null;
        set((s) => {
          const pt = { ...s.paneTrees };
          let lt = s.liveTabs;
          if (removed === null) {
            delete pt[bg.tabId];
            lt = s.liveTabs.filter((x) => x !== bg.tabId);
          } else {
            pt[bg.tabId] = removed;
          }
          return { paneTrees: pt, liveTabs: lt };
        });
        get().pruneEphemeral();
        saveLayoutTick();
      }
      return;
    }
    const { tabId, paneId } = loc;
    const t = paneTrees[tabId];
    if (!t) return;
    const removed = removeLeaf(t, paneId);
    if (removed === null) {
      get().closeTab(tabId);
    } else {
      set((state) => {
        const reassign =
          state.activeTabId === tabId && state.focusedPaneId === paneId;
        const leaf = reassign ? firstLeaf(removed) : null;
        return {
          paneTrees: { ...state.paneTrees, [tabId]: removed },
          ...(leaf
            ? { activeSessionId: leaf.sessionId, focusedPaneId: leaf.paneId }
            : {}),
        };
      });
      get().pruneEphemeral();
    }
    saveLayoutTick();
  },

  collapseToFocused: () => {
    const { activeTabId, activeSessionId } = get();
    if (!activeTabId || !activeSessionId) return;
    const leaf = makeLeaf(activeSessionId);
    set((state) => ({
      paneTrees: { ...state.paneTrees, [activeTabId]: leaf },
      focusedPaneId: leaf.paneId,
    }));
    get().pruneEphemeral();
    saveLayoutTick();
  },

  persistSession: async (id, override) => {
    const eph = get().ephemeralSessions[id];
    if (!eph) return;
    // Placement uses an explicit drag target or preserves the ephemeral session's existing parent/project.
    const projectId = override?.projectId ?? eph.projectId;
    const groupId = override ? override.groupId : (eph.groupId ?? null);
    const parentSessionId = override
      ? override.parentSessionId
      : (eph.parentSessionId ?? null);
    // Persist the existing ID so the PTY continues running without restart or context loss.
    const created = await tree.persistSession({
      id,
      projectId,
      groupId,
      name: eph.name,
      kind: eph.kind,
      shell: eph.shell ?? null,
      cwd: eph.cwd ?? null,
      initCmd: eph.initCmd ?? null,
      parentSessionId,
    });
    // Atomically move from ephemeral to persistent state and unpin. A gap between collections could let
    // reconciliation prune the leaf and kill its PTY.
    set((state) => {
      const ephemeralSessions = { ...state.ephemeralSessions };
      delete ephemeralSessions[id];
      return {
        ephemeralSessions,
        sessions: [...state.sessions, created].sort((a, b) => a.sortOrder - b.sortOrder),
        pinnedTabs: state.pinnedTabs.filter((t) => t !== id),
      };
    });
    saveLayoutTick();
  },

  persistBrowserDraft: async (tabId, override) => {
    const tab = get().browserTabs[tabId];
    if (!tab) return;
    const st = get();
    // Project priority: drag override, active session project, then first project; abort when none exists.
    const active = st.activeSessionId
      ? (st.sessions.find((s) => s.id === st.activeSessionId) ??
        st.ephemeralSessions[st.activeSessionId] ??
        null)
      : null;
    const projectId =
      override?.projectId ?? active?.projectId ?? st.projects[0]?.id ?? null;
    if (!projectId) return;
    const groupId = override?.groupId ?? null;
    const parentSessionId = override?.parentSessionId ?? null;
    const name = tab.title?.trim() || t("kind.browser");
    // Reuse browser-node creation with a new UUID, then persist the draft's current URL for reopening.
    const node = await get().addSession({
      projectId,
      groupId,
      name,
      kind: "browser",
      parentSessionId,
    });
    if (!node) return;
    const url = tab.url;
    if (url && url !== "about:blank") {
      void setBrowserUrl(node.id, url).catch(() => {});
      // Update local `browserUrl` because the backend setter does not broadcast a tree change.
      set((state) => ({
        sessions: state.sessions.map((s) =>
          s.id === node.id ? { ...s, browserUrl: url } : s,
        ),
      }));
    }
    get().closeTab(tabId); // Close the draft and destroy its child WebView.
    get().openSession(node.id); // Open the persisted node at its URL with shared login state.
  },

  renameScratch: (id, name) => {
    const nm = name.trim();
    if (!nm) return;
    set((state) => {
      if (state.ephemeralSessions[id]) {
        return {
          ephemeralSessions: {
            ...state.ephemeralSessions,
            [id]: { ...state.ephemeralSessions[id], name: nm },
          },
        };
      }
      if (state.browserTabs[id]) {
        return {
          browserTabs: {
            ...state.browserTabs,
            [id]: { ...state.browserTabs[id], title: nm },
          },
        };
      }
      if (state.docTabs[id]) {
        return {
          docTabs: {
            ...state.docTabs,
            [id]: { ...state.docTabs[id], title: nm },
          },
        };
      }
      return {};
    });
    saveLayoutTick();
  },

  pruneEphemeral: () =>
    set((state) => {
      // Remove ephemeral sessions and runtimes no longer referenced by visible or background pane trees.
      const used = new Set<string>();
      for (const tabId of [...state.openTabs, ...state.liveTabs]) {
        const t = state.paneTrees[tabId];
        if (t) for (const sid of collectSessionIds(t)) used.add(sid);
      }
      const ephemeralSessions: Record<string, Session> = {};
      const runtimes = { ...state.runtimes };
      for (const [id, s] of Object.entries(state.ephemeralSessions)) {
        if (used.has(id)) ephemeralSessions[id] = s;
        else delete runtimes[id];
      }
      return { ephemeralSessions, runtimes };
    }),

  setRuntime: (id, partial) => {
    // Value-level deduplication avoids replacing `runtimes` or notifying subscribers when all fields match.
    const prev = get().runtimes[id];
    if (
      prev &&
      Object.entries(partial).every(([k, v]) =>
        Object.is((prev as unknown as Record<string, unknown>)[k], v),
      )
    ) {
      return;
    }
    set((state) => ({
      runtimes: {
        ...state.runtimes,
        [id]: { ...state.runtimes[id], ...partial },
      },
    }));
  },

  applyStatusSignal: (id, signal) => {
    // The backend hook service now derives titles from the first prompt, writes once, and broadcasts the tree change.
    //
    // `resized` belongs to `usePtySession` fit/mirror state and is ignored by the agent state machine.
    if (signal.kind === "resized") return;
    // `agent_missing` is consumed directly by `usePtySession`, not the agent state machine.
    if (signal.kind === "agent_missing") return;
    const prev = get().runtimes[id] ?? { status: "idle" as const };
    const next: Partial<SessionRuntime> = {};
    // Agent state is decided by the backend and arrives through `applySessionStates`. What is left here
    // is what the record does not carry: the terminal title, the running tool, the raw activity flag, and
    // the decision to interrupt this user with a system notification. Two clients used to reach their own
    // conclusions from their own inputs — a screen only one of them could read, an interrupt only one of
    // them saw — and disagreed for good reasons. Now they read the same answer.
    const legacy = frontendArbitration();
    // Read the module-level working timestamp before the switch for state-transition debouncing.
    const pulse = workingPulseAt.get(id);

    switch (signal.kind) {
      case "state":
        if (!legacy) break;
        // Accept structured hook/notify state directly; full-authority locking is handled below.
        next.agentState = signal.state;
        if (prev.agent === "codex" && signal.authoritative)
          next.agentHookReady = true;
        // Legacy Codex notify reports only waiting and cannot lock authority. Lifecycle hooks mark every phase
        // authoritative, after which screen/busy fallbacks cannot overwrite Stop's waiting state.
        if (prev.agent !== "codex" || signal.authoritative)
          next.authoritative = true;
        // Track working outside reactive state for screen-transition prerequisites without defeating deduplication.
        if (signal.state === "working") {
          next.everWorked = true;
          workingPulseAt.set(id, Date.now());
        }
        // Hold idle/waiting transitions for 1200 ms after working to prevent visible state flicker.
        if (
          signal.state !== "working" &&
          prev.agentState === "working" &&
          pulse &&
          Date.now() - pulse < 1200
        ) {
          const holdMs = 1200 - (Date.now() - pulse);
          // Delay the agent-state update until the hold expires.
          const heldState = signal.state;
          setTimeout(() => {
            const cur = useTermStore.getState().runtimes[id];
            // Apply only if no newer event moved the session away from working.
            if (cur?.agentState === "working") {
              useTermStore.getState().applyStatusSignal(id, {
                kind: "state",
                state: heldState,
                // Carry silence through the hold as well; a correction such as the Codex silence heal
                // must never turn into a "replied" notification just because it was delayed.
                silent: signal.silent,
                // Preserve full authority through a delayed Codex Stop so stale fallbacks cannot restore working.
                authoritative: signal.authoritative,
              });
            }
          }, holdMs);
          return; // Do not update immediately.
        }
        break;
      case "agent":
        if (!legacy) break;
        // Set or clear agent kind from typed spawn or Terminal fallback detection. Codex declares its state
        // source at launch: hook-capable sessions become authoritative immediately, before SessionStart arrives,
        // so screen/output guesses can never win a startup race. Clear any stale state replayed by hot reload;
        // the cached lifecycle snapshot follows this agent marker and restores the latest real hook state.
        next.agent = signal.agent;
        if (signal.agent === "codex") {
          next.agentStateSource = signal.stateSource ?? "legacy";
          next.authoritative = signal.stateSource === "hooks";
          next.agentState = null;
          next.agentHookReady =
            signal.stateSource === "hooks" ? false : undefined;
          next.busy = false;
        } else if (!signal.agent) {
          next.agentState = null;
          next.agentStateSource = undefined;
          next.agentHookReady = undefined;
        }
        break;
      case "hook_ready":
        if (!legacy) break;
        // SessionStart proves the modern Codex hook chain without inventing an activity state or notification.
        if (prev.agent === "codex" && prev.agentStateSource === "hooks") {
          next.agentHookReady = true;
        }
        break;
      case "title":
        next.title = signal.title;
        break;
      case "tool":
        // Track the current/recent tool from Claude PreToolUse; clear at Stop, not PostToolUse, to avoid flicker.
        next.currentTool = signal.tool;
        break;
      case "busy":
        // The raw activity flag stays here: the Info panel shows it, and it is not agent state.
        next.busy = signal.busy;
        if (!legacy) break;
        // Use activity-based working/waiting only for fallback agents before an authoritative event arrives.
        // Codex never consumes this signal: modern versions are hook-only, while legacy output does not justify
        // pretending that an exact working/waiting state is known.
        if (prev.agent && prev.agent !== "codex" && !prev.authoritative) {
          next.agentState = signal.busy ? "working" : "waiting";
          if (signal.busy) next.everWorked = true;
        }
        break;
      case "bell":
        // Bell is supplemental and no longer participates in work-state detection.
        break;
      case "notify": {
        // OSC 9/777 is a fallback only for sessions without authoritative sources, preventing duplicate hook/OSC notifications.
        if (prev.authoritative) {
          return;
        }
        get().raiseUnread(id, signal.body, signal.title);
        // OSC notifications do not alter agent state.
        return;
      }
    }

    // Value-level deduplication blocks unchanged signal storms without replacing runtimes or rerendering subscribers.
    const dirty = Object.entries(next).some(
      ([k, v]) =>
        !Object.is((prev as unknown as Record<string, unknown>)[k], v),
    );
    if (dirty) {
      set((state) => ({
        runtimes: {
          ...state.runtimes,
          [id]: { ...state.runtimes[id], ...next },
        },
      }));
    }

    // Only nonsilent state changes notify. Busy fallbacks and replayed/idle corrections stay quiet.
    if (
      signal.kind === "state" &&
      !signal.silent &&
      signal.state !== prev.agentState &&
      NOTIFY_STATES.includes(signal.state)
    ) {
      get().raiseUnread(id, agentNotifyText(signal.state));
    }
  },

  raiseUnread: (id, body, title) => {
    // Muted sessions never enter Pending or trigger notifications.
    if (isSessionMutedIn(get(), id)) return;
    // The rising edge is what a notification is for. A client learns of an unread result twice — from the
    // signal it can read directly, and from the backend record a moment later — so marking locally at the
    // same moment as popping is what keeps one result from interrupting the user twice.
    if (id in get().notifications) return;
    notifyRaw(get(), id, title, body);
    set((state) => ({
      notifications: { ...state.notifications, [id]: Date.now() },
    }));
  },

  applyScreenDetection: (id, screen) => {
    if (screen.skip) return;
    if (!frontendArbitration()) {
      // Report what was seen and let the backend decide what it means. The reading has to happen here —
      // it needs a laid-out grid, which exists only where a terminal is rendered — but the conclusion
      // drawn from it is a fact about the session, and two clients drawing their own left them disagreeing.
      void reportScreen(id, {
        state: screen.state,
        visibleBlocker: screen.visibleBlocker,
        visibleWorking: screen.visibleWorking,
        skip: screen.skip,
      }).catch(() => {
        /* A refused report (this client no longer owns the terminal) is expected, not an error. */
      });
      return;
    }

    const rt = get().runtimes[id];
    if (!rt) return;

    // Codex state comes only from official lifecycle hooks/notify. Reading its terminal screen is intentionally
    // unsupported even for legacy versions; absent events remain running/unavailable rather than guessed.
    if (rt.agent === "codex") return;

    // Once authoritative hooks arrive, ignore screen detection; it serves fallback and pre-hook startup only.
    if (rt.authoritative) return;

    const prevState = rt.agentState;

    const setScreenState = (state: AgentState) => {
      const updates: Partial<SessionRuntime> = { agentState: state };
      if (state === "working") updates.everWorked = true;
      // Skip store updates when screen-detection results match current values.
      const dirty = Object.entries(updates).some(
        ([k, v]) =>
          !Object.is((rt as unknown as Record<string, unknown>)[k], v),
      );
      if (dirty) {
        set((s) => ({
          runtimes: { ...s.runtimes, [id]: { ...s.runtimes[id], ...updates } },
        }));
      }
      if (state !== prevState && NOTIFY_STATES.includes(state)) {
        // The escape-hatch path still has to tell the backend, or reading the result on this client would
        // leave the marker standing on the other one.
        get().raiseUnread(id, agentNotifyText(state));
        void markSessionUnread(id).catch(() => {});
      }
    };

    // Arbitration for agents without authoritative state, primarily legacy Codex.

    // A strong visible blocker maps to asking.
    if (screen.visibleBlocker) return setScreenState("asking");

    // Visible work maps to working.
    if (screen.visibleWorking) return setScreenState("working");

    // The screen is the sole remaining source.
    if (screen.state === "working" && !screen.visibleWorking && !rt.everWorked)
      return;
    if (screen.state === "waiting" && !rt.everWorked) return;
    return setScreenState(screen.state);
  },

  setWindowFocused: (focused) => set({ windowFocused: focused }),

  focusReturned: () => {
    // On refocus, clear stale markers for missing sessions but never navigate automatically. Focus events
    // cannot distinguish notification clicks from incidental OS focus changes, so users choose which unread session to open.
    const { notifications, sessions, ephemeralSessions } = get();
    const exists = (id: string) =>
      sessions.some((s) => s.id === id) || !!ephemeralSessions[id];
    const stale = Object.keys(notifications).filter((id) => !exists(id));
    if (stale.length > 0) {
      set((state) => {
        const rest = { ...state.notifications };
        for (const id of stale) delete rest[id];
        return { notifications: rest };
      });
    }
  },

  clearNotification: (id) => {
    // Tell the backend first, then clear locally without waiting: the round trip is short but visible,
    // and the backend's broadcast will confirm the same result a moment later. Reporting is what makes
    // this global — reading a reply in the browser has to clear the dot on the desktop too.
    const receipt = get().runtimes[id]?.codexReadReceipt;
    if (receipt) void markSessionRead(id, receipt).catch(() => {});
    else if (id in get().notifications) void markSessionRead(id).catch(() => {});
    set((state) => {
      if (!(id in state.notifications)) return {};
      const rest = { ...state.notifications };
      delete rest[id];
      return { notifications: rest };
    });
  },

  markSessionsReview: (ids, status) => {
    const { notifications, activeSessionId, runtimes } = get();
    if (status === "viewed") {
      const marked = ids.filter((id) => id in notifications || get().runtimes[id]?.codexReadReceipt);
      if (marked.length === 0) return;
      for (const id of marked) reportSessionRead(id);
      set((state) => {
        const rest = { ...state.notifications };
        for (const id of marked) delete rest[id];
        return { notifications: rest };
      });
      return;
    }
    const state = get();
    const eligible = ids.filter(
      (id) => !isV2WorkerWait(runtimes[id]?.workflowWait) && !isSessionMutedIn(state, id),
    );
    if (eligible.length === 0) return;
    // The active session holds its marker even when it was already unread: the two-second read delay
    // would otherwise clear it right after the user asked for it to stay.
    const hold = activeSessionId && eligible.includes(activeSessionId) ? { unreadHold: activeSessionId } : {};
    const unmarked = eligible.filter((id) => !(id in notifications));
    for (const id of unmarked) void markSessionPending(id).catch(() => {});
    const now = Date.now();
    set((state) => {
      if (unmarked.length === 0) return hold;
      const next = { ...state.notifications };
      for (const id of unmarked) next[id] = now;
      return { notifications: next, ...hold };
    });
  },

  setSessionsMuted: async (ids, muted) => {
    const targets = Array.from(new Set(ids)).filter((id) => {
      const st = get();
      const sess = st.sessions.find((s) => s.id === id) ?? st.ephemeralSessions[id];
      return sess !== undefined && sess.kind !== "browser";
    });
    if (targets.length === 0) return;
    const targetSet = new Set(targets);
    set((state) => {
      const runtimes = { ...state.runtimes };
      const notifications = { ...state.notifications };
      let notifDirty = false;
      for (const id of targets) {
        const prev = runtimes[id] ?? { status: "idle" as const };
        runtimes[id] = { ...prev, muted };
        if (muted && id in notifications) {
          delete notifications[id];
          notifDirty = true;
        }
      }
      const sessions = state.sessions.map((s) => (targetSet.has(s.id) ? { ...s, muted } : s));
      let ephDirty = false;
      const ephemeralSessions = { ...state.ephemeralSessions };
      for (const id of targets) {
        if (ephemeralSessions[id]) {
          ephemeralSessions[id] = { ...ephemeralSessions[id], muted };
          ephDirty = true;
        }
      }
      const clearHold = muted && state.unreadHold && targetSet.has(state.unreadHold);
      return {
        sessions,
        ...(ephDirty ? { ephemeralSessions } : {}),
        runtimes,
        ...(notifDirty ? { notifications } : {}),
        ...(clearHold ? { unreadHold: null } : {}),
      };
    });
    try {
      await Promise.all(targets.map((id) => setSessionMuted(id, muted)));
    } catch {
      void get().syncSessionStates();
      void get().loadTree();
    }
  },

  clearAllNotifications: () => {
    const marked = Object.keys(get().notifications);
    if (marked.length === 0) return;
    for (const id of marked) reportSessionRead(id);
    set({ notifications: {} });
  },

  clearAllBadges: () => {
    // The Dock badge counts two things: unread session markers and spawn cards nobody has answered yet.
    // Clearing only the first leaves a badge the user cannot reach, because a spawn card that lost its
    // window (client closed mid-prompt, request for a session that no longer exists) is never drawn
    // anywhere, so there is no card left to click. This is the manual way out of that state.
    const { notifications, pendingSpawns } = get();
    for (const id of Object.keys(notifications))
      reportSessionRead(id);
    // Settle each dropped request as declined, the same answer cancelSpawn gives, so another client
    // holding the same card resolves it here instead of spawning the task after this one dismissed it.
    for (const req of pendingSpawns)
      void get().cancelSpawn(req.requestId).catch(() => {});
    set({ notifications: {} });
    // Push zero straight to the platform as well. The badge effect only reacts to a changed count, and
    // a stale badge left over from a previous run (macOS keeps it across quits) never sees a change.
    void platform.badge.setCount(0);
  },

  applySessionStates: (batch) => {
    // Sessions with a terminal running here. A process ending must never replace one of those with a
    // placeholder: the user still wants to read what it printed before it died.
    const displayed = new Set(liveTerminalIds());
    // In the escape-hatch mode this client decides agent state for itself, so a record must not overwrite
    // what it concluded for a session it is displaying. On the normal path the record is the answer for
    // every session, displayed or not — that is the whole point.
    const keepsOwnState = frontendArbitration() ? displayed : new Set<string>();
    // Sessions that were not marked before this batch: their notification, if any, is owed here.
    const wasMarked = get().notifications;
    const newlyUnread: SessionId[] = [];
    set((state) => {
      const notifications = { ...state.notifications };
      const runtimes = { ...state.runtimes };
      const dormantSessions = { ...state.dormantSessions };
      const backgroundRuns = { ...state.backgroundRuns };
      let unreadDirty = false;
      let runtimeDirty = false;
      let dormantDirty = false;
      let runsDirty = false;
      // Sessions the layout will render. A record about anything else says nothing about what to mount.
      const laidOut = new Set<string>();
      for (const tabId of Object.keys(state.paneTrees)) {
        for (const sid of collectSessionIds(state.paneTrees[tabId]))
          laidOut.add(sid);
      }
      for (const [id, record] of Object.entries(batch)) {
        if (!record) continue;
        const effectiveWait = record.workflowWait ?? state.runtimes[id]?.workflowWait ?? null;
        const effectiveMuted = record.muted ?? isSessionMutedIn(state, id);
        if (record.unread && !isV2WorkerWait(effectiveWait) && !effectiveMuted) {
          // Keep an existing timestamp. It records when this client first saw the marker and drives the
          // two-second read delay; restarting it on every broadcast would keep pushing that delay back.
          if (!(id in notifications)) {
            notifications[id] = Date.now();
            unreadDirty = true;
            if (!(id in wasMarked)) newlyUnread.push(id);
          }
        } else if (id in notifications) {
          delete notifications[id];
          unreadDirty = true;
        }
        // Runs are a fact of the session wherever it is shown, so they apply before any display filter.
        const runs = record.runs ?? [];
        if (runs.length === 0) {
          if (id in backgroundRuns) {
            delete backgroundRuns[id];
            runsDirty = true;
          }
        } else if (JSON.stringify(backgroundRuns[id] ?? []) !== JSON.stringify(runs)) {
          backgroundRuns[id] = runs;
          runsDirty = true;
        }
        // Whether to mount a terminal for a laid-out session now follows the backend, because mounting is
        // what starts a process. A client that had not opened a session could not tell "not running" from
        // "running, just not opened here", so it mounted — which is how a browser connecting to a desktop
        // that had merely *restored* a workspace launched every one of those sessions for real. Chat panes
        // are different: after one has been woken, keeping it mounted is what preserves its transcript and
        // exit error, and mounting the pane can safely restart its headless process on demand.
        if (
          !displayed.has(id) &&
          laidOut.has(id) &&
          record.alive !== undefined
        ) {
          if (record.alive && dormantSessions[id]) {
            delete dormantSessions[id];
            dormantDirty = true;
          } else if (
            !record.alive &&
            !dormantSessions[id] &&
            (state.sessions.find((session) => session.id === id) ?? state.ephemeralSessions[id])
              ?.engine !== "chat"
          ) {
            dormantSessions[id] = true;
            dormantDirty = true;
          }
        }
        if (keepsOwnState.has(id)) {
          if (record.muted !== undefined && Boolean(runtimes[id]?.muted) !== record.muted) {
            runtimes[id] = { ...(runtimes[id] ?? { status: "idle" as const }), muted: record.muted };
            runtimeDirty = true;
          }
          continue;
        }
        const prev = runtimes[id] ?? { status: "idle" as const };
        const next: SessionRuntime = {
          ...prev,
          alive: record.alive,
          agent: record.agent ?? null,
          agentState: record.agentState ?? null,
          agentStateSource: record.stateSource ?? undefined,
          agentHookReady: record.hookReady,
          authoritative: record.authoritative,
          everWorked: record.everWorked,
          workflowWait: record.workflowWait ?? null,
          muted: record.muted ?? prev.muted,
          codexReadReceipt: record.codexReadReceipt?.threadId === prev.codexReadReceipt?.threadId
            && record.codexReadReceipt?.revision === prev.codexReadReceipt?.revision
            ? prev.codexReadReceipt : record.codexReadReceipt ?? null,
        };
        if (
          Object.keys(next).some(
            (k) =>
              !Object.is(
                (next as unknown as Record<string, unknown>)[k],
                (prev as unknown as Record<string, unknown>)[k],
              ),
          )
        ) {
          runtimes[id] = next;
          runtimeDirty = true;
        }
      }
      return {
        ...(unreadDirty ? { notifications } : {}),
        ...(runtimeDirty ? { runtimes } : {}),
        ...(dormantDirty ? { dormantSessions } : {}),
        ...(runsDirty ? { backgroundRuns } : {}),
      };
    });
    // Notify for results this client had not already heard about directly. A conclusion the backend
    // reached on its own — from a screen reading, from output activity — reaches the user no other way.
    for (const id of newlyUnread) {
      // A marker someone set by hand from the session menu is not news to anyone.
      if (batch[id]?.unreadManual) continue;
      const state = batch[id]?.agentState;
      notifyRaw(
        get(),
        id,
        undefined,
        agentNotifyText(
          state && NOTIFY_STATES.includes(state) ? state : "waiting",
        ),
      );
    }
  },

  syncSessionStates: async () => {
    // A batch read is the only way to close the gap left by broadcasts that landed while this client was
    // not connected, and the only way a client learns about sessions it has never opened.
    const batch = await sessionStates().catch(() => null);
    if (batch) get().applySessionStates(batch);
  },

  restartSession: async (id) => {
    const started=performance.now();
    diagnosticEvent("restart",{sessionId:id,status:"started"});
    // Say it is a restart. Other clients then keep their pane and wait for the new process instead of
    // reading a bare death announcement as "closed" and wiping the tab everywhere.
    const terminated = await ptyKill(id, "restart").then(() => true).catch(() => { diagnosticEvent("restart",{sessionId:id,status:"failed",step:"kill"}); return false; });
    set((state) => ({
      epochs: { ...state.epochs, [id]: (state.epochs[id] ?? 0) + 1 },
    }));
    diagnosticEvent("restart",{sessionId:id,status:terminated ? "success" : "failed",clientDurationMs:Math.round(performance.now()-started)});
  },

  setSessionEngineMode: async (id, engine) => {
    await setSessionEngine(id, engine);
    await get().loadTree();
  },

  wakeSession: (id) =>
    set((state) => {
      if (!(id in state.dormantSessions)) return {};
      const rest = { ...state.dormantSessions };
      delete rest[id];
      // Bump the epoch so CenterPane remounts this leaf as a real terminal, which spawns the process.
      return {
        dormantSessions: rest,
        epochs: { ...state.epochs, [id]: (state.epochs[id] ?? 0) + 1 },
      };
    }),

  saveWorkspaceSnapshot: () => {
    try {
      localStorage.setItem(WORKSPACE_KEY, JSON.stringify(buildLayout(true)));
    } catch {
      /* Ignore unavailable or full local storage; the exit must not be blocked by a failed save. */
    }
  },

  toggleLeft: () => set((s) => ({ leftCollapsed: !s.leftCollapsed })),
  pickSidebarSection: (section) => {
    const s = get();
    const shown =
      sidebarTabOfView(s.sidebarTreeTabs, s.activeSidebarTreeViewId) ??
      sidebarTabOfView(s.sidebarTreeTabs, s.primarySidebarTreeViewId);
    if (sidebarTabSection(shown) === section) {
      set({ leftCollapsed: !s.leftCollapsed });
      return;
    }
    const target = s.sidebarTreeTabs.find((tab) => sidebarTabSection(tab) === section);
    if (target) {
      set({ activeSidebarTreeViewId: target.activeViewId, leftCollapsed: false });
    } else {
      // First visit: the section gets a group with one unfiltered pane that follows the shared collapse state.
      const view: SidebarTreeView = {
        id: `tree-view-${genId()}`,
        name: nextSidebarViewName(s.sidebarTreeViews),
        treeFilter: "",
        statusFilter: null,
        statusFilterIds: null,
        markFilter: null,
        collapsedOverrides: null,
      };
      set({
        sidebarTreeViews: [...s.sidebarTreeViews, view],
        sidebarTreeTabs: [...s.sidebarTreeTabs, makeSidebarTreeTab(view.id, section)],
        activeSidebarTreeViewId: view.id,
        leftCollapsed: false,
      });
    }
    saveSidebarViewsTick(get);
  },
  setDefaultSidebarSection: (section) => {
    set({ defaultSidebarSection: section });
    persistAndApplyVisual(get);
  },
  setSidebarRailLayout: (layout) => {
    set({ sidebarRailLayout: layout ? sanitizeRailLayout(layout) : null });
    persistAndApplyVisual(get);
  },
  setShowMobileRail: (show) => {
    set({ showMobileRail: show });
    persistAndApplyVisual(get);
  },
  setQuietViewedIndicator: (quiet) => {
    set({ quietViewedIndicator: quiet });
    persistAndApplyVisual(get);
  },
  setDeleteNativeAgentSession: (enabled) => {
    set({ deleteNativeAgentSession: enabled });
    persistAndApplyVisual(get);
  },
  revealSession: (id) => {
    const s = get();
    const session = s.sessions.find((candidate) => candidate.id === id);
    if (!session) return;
    // A backend without the fixed collections has a single tree and no sections to switch.
    if (s.projects.some((p) => p.id === SYSTEM_PROJECTS)) {
      // Task and chat sessions live in their fixed collections, possibly inside a group or a nested collection.
      let section: RailSection = "projects";
      const seen = new Set<string>();
      for (let pid: string | null | undefined = session.projectId; pid && !seen.has(pid);) {
        seen.add(pid);
        if (pid === SYSTEM_TASKS) { section = "tasks"; break; }
        if (pid === SYSTEM_CHAT) { section = "chat"; break; }
        pid = s.projects.find((p) => p.id === pid)?.collectionId;
      }
      const shown =
        sidebarTabOfView(s.sidebarTreeTabs, s.activeSidebarTreeViewId) ??
        sidebarTabOfView(s.sidebarTreeTabs, s.primarySidebarTreeViewId);
      // Picking the section already shown would toggle the sidebar, so it is only picked to switch or to reopen.
      if (sidebarTabSection(shown) !== section || s.leftCollapsed) s.pickSidebarSection(section);
    } else if (s.leftCollapsed) {
      set({ leftCollapsed: false });
    }
    set({ revealSessionId: id });
  },
  toggleRight: () => set((s) => ({ rightCollapsed: !s.rightCollapsed })),

  setMirrorEnabled: (enabled) => set({ mirrorEnabled: enabled }),

  setRemoteClients: (count, clients) =>
    set({ remoteClients: Math.max(0, count), remoteClientList: clients ?? [] }),

  applyMirrorLayout: (layout) => {
    const c = layout.center;
    const displayed = new Set(liveTerminalIds());
    // A peer's arrangement replaces the local pane trees wholesale, so a split created in another window
    // simply shows up here. Record the ones this client did not already have (see splitTrace).
    {
      const before = new Set<SessionId>();
      for (const tabTree of Object.values(get().paneTrees))
        for (const sid of collectSessionIds(tabTree)) before.add(sid);
      const arrived: SessionId[] = [];
      for (const tabTree of Object.values(c.paneTrees))
        for (const sid of collectSessionIds(tabTree))
          if (sid.startsWith("eph-") && !before.has(sid)) arrived.push(sid);
      for (let offset = 0; offset < arrived.length; offset += 200) {
        const sessionIds = arrived.slice(offset, offset + 200);
        traceSplit("mirror", `peer layout brought ${sessionIds.join(", ")}`, { sessionIds });
      }
    }
    // A task tab is client-local: the peer never sees it, so the tab its frame names as active is only the
    // anchor this client published in its place (or whatever the peer is looking at). Following it would
    // pull the user out of the task tab on every peer interaction; stay until they leave it themselves.
    const local = get();
    const inTaskTab = !!(
      local.activeTabId &&
      (local.taskTabs[local.activeTabId] ||
        local.newSessionTabs[local.activeTabId] ||
        local.pluginTabs[local.activeTabId] ||
        local.docTabs[local.activeTabId]?.kind === "plan")
    );
    const activeSessionId = inTaskTab ? local.activeSessionId : c.activeSessionId;
    set((s) => ({
      // A leaf arriving from a peer is not a request to start anything. If the backend says no process
      // stands behind that session, render a placeholder: mounting a terminal is what starts one, and
      // that is how a browser following a desktop which had merely *restored* a workspace launched every
      // one of those sessions for real. A leaf the user opened here is intent to start and never lands
      // in this branch. Chat panes are exempt, as in applySessionStates: they never register a terminal, so
      // "not displayed" is always true for them, and an idle chat whose process has exited would otherwise
      // turn into a placeholder on every frame — opening and closing any other tab was enough.
      dormantSessions: Object.values(c.paneTrees).reduce(
        (acc, tree) => {
          for (const sid of collectSessionIds(tree)) {
            const engine = (
              s.sessions.find((session) => session.id === sid) ??
              c.ephemeralSessions[sid] ??
              s.ephemeralSessions[sid]
            )?.engine;
            if (!displayed.has(sid) && engine !== "chat" && s.runtimes[sid]?.alive === false)
              acc[sid] = true;
          }
          return acc;
        },
        { ...s.dormantSessions } as Record<SessionId, true>,
      ),
      // Task, plan, New Session, and plugin tabs are client-local and absent from the peer's snapshot; keep this
      // client's own at the end so following the layout never closes them.
      openTabs: [
        ...c.openTabs,
        ...s.openTabs.filter(
          (id) =>
            (s.taskTabs[id] || s.newSessionTabs[id] || s.pluginTabs[id] || s.docTabs[id]?.kind === "plan") &&
            !c.openTabs.includes(id),
        ),
      ],
      liveTabs: c.liveTabs,
      pinnedTabs: [...c.pinnedTabs, ...s.pinnedTabs.filter(id => s.docTabs[id]?.kind === "plan" && !c.pinnedTabs.includes(id))],
      activeTabId: inTaskTab ? s.activeTabId : c.activeTabId,
      lastActiveSessionTabId: c.lastActiveSessionTabId,
      activeSessionId,
      focusedPaneId: inTaskTab ? s.focusedPaneId : c.focusedPaneId,
      paneTrees: c.paneTrees,
      // Merge rather than replace: the publisher only carries the ephemeral sessions its own trees
      // reference, and dropping the rest would strand a split this client is still showing.
      ephemeralSessions: { ...s.ephemeralSessions, ...c.ephemeralSessions },
      docTabs: { ...s.docTabs, ...c.docTabs },
      browserTabs: { ...s.browserTabs, ...c.browserTabs },
      selection: layout.left.selection,
      inspectTarget: layout.left.inspectTarget,
      leftCollapsed: layout.left.collapsed,
      // The sidebar projections travel with the arrangement, filters included: mirror mode means the two
      // windows hold the same state. An empty list is a payload this client could not use, and replacing a
      // working sidebar with nothing would be worse than staying put.
      ...(layout.left.views.length
        ? {
            sidebarTreeViews: layout.left.views,
            sidebarTreeTabs: layout.left.tabs,
            primarySidebarTreeViewId: layout.left.primaryViewId,
            activeSidebarTreeViewId: layout.left.activeViewId,
            // Keep the primary-view aliases in step; the status bar and the mobile list read those.
            ...primaryViewAliases(layout.left.views, layout.left.primaryViewId),
          }
        : {}),
      inspectorTab: layout.right.inspectorTab,
      rightCollapsed: layout.right.collapsed,
      // Only an activation that actually changes which session is active can steal focus, so repeated
      // frames from a peer's drag leave an already-consumed marker alone.
      mirrorFocusSessionId:
        activeSessionId !== s.activeSessionId
          ? activeSessionId
          : s.mirrorFocusSessionId,
    }));
    // A mirrored arrangement counts as the layout for this session. Without this, a first `loadTree`
    // still in flight would take its restore branch and replace the peer's layout with this client's
    // stale localStorage copy — and then publish that copy back, rearranging the peer too.
    layoutRestored = true;
    // Persist locally too, so reloading this client comes back to the mirrored arrangement rather than
    // to whatever it had before it started following.
    saveLayoutTick();
    if (layout.left.views.length) saveSidebarViewsTick(get);
  },
  resizeLeft: (deltaX) =>
    set((s) => ({
      leftWidth: clamp(s.leftWidth + deltaX, LEFT_MIN, LEFT_MAX),
    })),
  resizeRight: (deltaX) =>
    set((s) => ({
      rightWidth: clamp(s.rightWidth - deltaX, RIGHT_MIN, RIGHT_MAX),
    })),
  toggleBottom: () => set((s) => ({ bottomExpanded: !s.bottomExpanded })),
  toggleTheme: () => {
    const mode: Theme = get().theme === "dark" ? "light" : "dark";
    applyTheme(mode, get().darkStyle, get().lightStyle);
    pushSetting("vlx-theme", mode); // Mirror to backend for cross-shell sharing.
    persistAndApplyVisual(get); // Re-resolve automatic accents and publish `vlx-settings`.
    set({ theme: mode });
    notifyAgentsColorScheme(get);
  },
  setTheme: (mode) => {
    applyTheme(mode, get().darkStyle, get().lightStyle);
    pushSetting("vlx-theme", mode); // Mirror to backend for cross-shell sharing.
    persistAndApplyVisual(get);
    set({ theme: mode });
    notifyAgentsColorScheme(get);
  },
  toggleSound: () =>
    set((s) => {
      const soundEnabled = !s.soundEnabled;
      const v = soundEnabled ? "1" : "0";
      localStorage.setItem(SOUND_KEY, v);
      pushSetting(SOUND_KEY, v); // Mirror to backend for cross-shell sharing.
      return { soundEnabled };
    }),
  toggleNotify: () =>
    set((s) => {
      const notifyEnabled = !s.notifyEnabled;
      const v = notifyEnabled ? "1" : "0";
      localStorage.setItem(NOTIFY_KEY, v);
      pushSetting(NOTIFY_KEY, v); // Mirror to backend for cross-shell sharing.
      return { notifyEnabled };
    }),
  setCleanPastedImages: (v) =>
    set(() => {
      const val = v ? "1" : "0";
      localStorage.setItem(CLEAN_IMAGES_KEY, val);
      pushSetting(CLEAN_IMAGES_KEY, val); // Share with backend, which gates cleanup.
      return { cleanPastedImages: v };
    }),
  setRecordSessions: (v) =>
    set(() => {
      const val = v ? "1" : "0";
      localStorage.setItem(RECORD_SESSIONS_KEY, val);
      pushSetting(RECORD_SESSIONS_KEY, val); // Share with backend, which gates recording at spawn.
      return { recordSessions: v };
    }),
  splitSidebarTreeView: (direction, sourceViewId) => {
    const id = `tree-view-${genId()}`;
    set((state) => {
      const source =
        state.sidebarTreeViews.find(
          (view) => view.id === (sourceViewId ?? state.activeSidebarTreeViewId),
        ) ?? state.sidebarTreeViews[0];
      if (!source) return {};
      const tab = state.sidebarTreeTabs.find((candidate) =>
        collectSidebarViewIds(candidate.root).includes(source.id),
      );
      if (!tab) return {};
      const name = nextSidebarViewName(state.sidebarTreeViews);
      const next: SidebarTreeView = {
        ...source,
        id,
        name,
        statusFilterIds: source.statusFilterIds
          ? { ...source.statusFilterIds }
          : null,
        // Start from what the source pane shows right now, then keep expanding and collapsing to itself. A section
        // that starts expanded shows only its own overrides, not the shared state the snapshot would copy.
        collapsedOverrides: sectionStartsExpanded(sidebarTabSection(tab))
          ? { ...source.collapsedOverrides }
          : snapshotCollapsed(state, source),
      };
      return {
        sidebarTreeViews: [...state.sidebarTreeViews, next],
        sidebarTreeTabs: state.sidebarTreeTabs.map((candidate) =>
          candidate.id === tab.id
            ? {
                ...candidate,
                root: splitSidebarView(
                  candidate.root,
                  source.id,
                  direction,
                  id,
                ),
                activeViewId: id,
              }
            : candidate,
        ),
        activeSidebarTreeViewId: id,
      };
    });
    saveSidebarViewsTick(get);
    return id;
  },
  deleteSidebarTreeView: (id) => {
    set((state) => {
      if (
        id === state.primarySidebarTreeViewId ||
        state.sidebarTreeViews.length <= 1
      )
        return {};
      const tabIndex = state.sidebarTreeTabs.findIndex((tab) =>
        collectSidebarViewIds(tab.root).includes(id),
      );
      if (tabIndex < 0) return {};
      const sidebarTreeViews = state.sidebarTreeViews.filter(
        (view) => view.id !== id,
      );
      const sourceTab = state.sidebarTreeTabs[tabIndex];
      const remainingRoot = removeSidebarView(sourceTab.root, id);
      if (!remainingRoot) return {};
      const memberIds = collectSidebarViewIds(remainingRoot);
      const fallbackId =
        memberIds.includes(sourceTab.activeViewId) &&
        sourceTab.activeViewId !== id
          ? sourceTab.activeViewId
          : firstSidebarViewId(remainingRoot);
      return {
        sidebarTreeViews,
        sidebarTreeTabs: state.sidebarTreeTabs.map((tab) =>
          tab.id === sourceTab.id
            ? { ...tab, root: remainingRoot, activeViewId: fallbackId }
            : tab,
        ),
        activeSidebarTreeViewId:
          state.activeSidebarTreeViewId === id
            ? fallbackId
            : state.activeSidebarTreeViewId,
      };
    });
    saveSidebarViewsTick(get);
  },
  setActiveSidebarTreeView: (id) => {
    set((state) => {
      if (!state.sidebarTreeViews.some((view) => view.id === id)) return {};
      return {
        activeSidebarTreeViewId: id,
        sidebarTreeTabs: state.sidebarTreeTabs.map((tab) =>
          collectSidebarViewIds(tab.root).includes(id)
            ? { ...tab, activeViewId: id }
            : tab,
        ),
      };
    });
    saveSidebarViewsTick(get);
  },
  resizeSidebarTreeSplit: (tabId, splitPaneId, sizes) => {
    set((state) => ({
      sidebarTreeTabs: state.sidebarTreeTabs.map((tab) =>
        tab.id === tabId
          ? { ...tab, root: setSidebarSplitSizes(tab.root, splitPaneId, sizes) }
          : tab,
      ),
    }));
    saveSidebarViewsTick(get);
  },
  setSidebarTreeViewFilter: (id, q) => {
    set((state) => ({
      sidebarTreeViews: state.sidebarTreeViews.map((view) =>
        view.id === id ? { ...view, treeFilter: q } : view,
      ),
      ...(id === state.primarySidebarTreeViewId ? { treeFilter: q } : {}),
    }));
    saveSidebarViewsTick(get);
  },
  setSidebarTreeViewStatusFilter: (id, st) => {
    set((state) => {
      const current = state.sidebarTreeViews.find((view) => view.id === id);
      if (!current) return {};
      const selected = current.statusFilter?.includes(st)
        ? current.statusFilter.filter((filter) => filter !== st)
        : [...(current.statusFilter ?? []), st];
      const statusFilter = selected.length > 0 ? selected : null;
      const statusFilterIds = statusSnapshot(state, statusFilter);
      return {
        sidebarTreeViews: state.sidebarTreeViews.map((view) =>
          view.id === id ? { ...view, statusFilter, statusFilterIds } : view,
        ),
        ...(id === state.primarySidebarTreeViewId
          ? { statusFilter, statusFilterIds }
          : {}),
      };
    });
    saveSidebarViewsTick(get);
  },
  appendSidebarTreeViewStatusMatches: (id) => {
    set((state) => {
      if (!state.dynamicStatusFilter) return state;
      const current = state.sidebarTreeViews.find((view) => view.id === id);
      if (!current?.statusFilter) return state;
      const matches = statusSnapshot(state, current.statusFilter);
      if (!matches) return state;
      const previous = current.statusFilterIds ?? {};
      let next: Record<string, true> | null = null;
      for (const matchId of Object.keys(matches)) {
        if (matchId in previous) continue;
        if (!next) next = { ...previous };
        next[matchId] = true;
      }
      if (!next) return state;
      const statusFilterIds = next;
      return {
        sidebarTreeViews: state.sidebarTreeViews.map((view) =>
          view.id === id ? { ...view, statusFilterIds } : view,
        ),
        ...(id === state.primarySidebarTreeViewId ? { statusFilterIds } : {}),
      };
    });
  },
  refreshSidebarTreeViewStatusMatches: (id) => {
    set((state) => {
      const current = state.sidebarTreeViews.find((view) => view.id === id);
      if (!current?.statusFilter) return {};
      const statusFilterIds = statusSnapshot(state, current.statusFilter);
      return {
        sidebarTreeViews: state.sidebarTreeViews.map((view) =>
          view.id === id ? { ...view, statusFilterIds } : view,
        ),
        ...(id === state.primarySidebarTreeViewId ? { statusFilterIds } : {}),
      };
    });
  },
  refreshSidebarTreeViewStatusMatch: (id, sessionId) => {
    set((state) => {
      const current = state.sidebarTreeViews.find((view) => view.id === id);
      if (!current?.statusFilter) return {};
      const session = state.sessions.find(
        (candidate) => candidate.id === sessionId,
      );
      if (!session) return {};
      const rt = state.runtimes[sessionId];
      const muted = Boolean(session.muted || rt?.muted);
      const effective = effectiveStatus(muted && rt && !rt.muted ? { ...rt, muted: true } : rt);
      const unread = !muted && !isV2WorkerWait(rt?.workflowWait) && sessionId in state.notifications;
      const matches = current.statusFilter.some((filter) =>
        matchesAgentState(filter, effective, unread, rt?.workflowWait),
      );
      const previous = current.statusFilterIds ?? {};
      if (matches === sessionId in previous) return {}; // Snapshot already agrees with the live status.
      const statusFilterIds = { ...previous };
      if (matches) statusFilterIds[sessionId] = true;
      else delete statusFilterIds[sessionId];
      return {
        sidebarTreeViews: state.sidebarTreeViews.map((view) =>
          view.id === id ? { ...view, statusFilterIds } : view,
        ),
        ...(id === state.primarySidebarTreeViewId ? { statusFilterIds } : {}),
      };
    });
    saveSidebarViewsTick(get);
  },
  toggleSidebarChronological: (id) => {
    set((state) => ({
      sidebarTreeViews: state.sidebarTreeViews.map((view) =>
        view.id === id ? { ...view, chronological: !view.chronological } : view,
      ),
    }));
    saveSidebarViewsTick(get);
  },
  setSidebarTreeViewMarkFilter: (id, mark) => {
    set((state) => {
      const current = state.sidebarTreeViews.find((view) => view.id === id);
      if (!current) return {};
      const markFilter = !mark || current.markFilter === mark ? null : mark;
      return {
        sidebarTreeViews: state.sidebarTreeViews.map((view) =>
          view.id === id ? { ...view, markFilter } : view,
        ),
        ...(id === state.primarySidebarTreeViewId ? { markFilter } : {}),
      };
    });
    saveSidebarViewsTick(get);
  },
  setSidebarTreeViewCollapsed: (id, nodeId, collapsed) => {
    set((state) => {
      const current = state.sidebarTreeViews.find((view) => view.id === id);
      if (!current) return {};
      const collapsedOverrides = {
        ...(current.collapsedOverrides ?? {}),
        [nodeId]: collapsed,
      };
      return {
        sidebarTreeViews: state.sidebarTreeViews.map((view) =>
          view.id === id ? { ...view, collapsedOverrides } : view,
        ),
      };
    });
    saveSidebarViewsTick(get);
  },
  // Global and mobile controls always route to the designated primary projection.
  setTreeFilter: (q) =>
    get().setSidebarTreeViewFilter(get().primarySidebarTreeViewId, q),
  setStatusFilter: (st) => {
    const primaryId = get().primarySidebarTreeViewId;
    set((state) => {
      const current = state.sidebarTreeViews.find(
        (view) => view.id === primaryId,
      );
      if (!current) return {};
      const alreadySoleSelection =
        current.statusFilter?.length === 1 && current.statusFilter[0] === st;
      const statusFilter: AgentState[] | null = alreadySoleSelection
        ? null
        : [st];
      const statusFilterIds = statusSnapshot(state, statusFilter);
      return {
        sidebarTreeViews: state.sidebarTreeViews.map((view) =>
          view.id === primaryId
            ? { ...view, statusFilter, statusFilterIds }
            : view,
        ),
        statusFilter,
        statusFilterIds,
      };
    });
    saveSidebarViewsTick(get);
  },
  setMarkFilter: (mark) =>
    get().setSidebarTreeViewMarkFilter(get().primarySidebarTreeViewId, mark),
  setNotifyGuideOpen: (v) => set({ notifyGuideOpen: v }),
  openSearch: () => set({ searchOpen: true }),
  closeSearch: () => set({ searchOpen: false }),

  // ── Vlinx appearance: update, persist, and apply `data-*` ──
  setDarkTheme: (style) => {
    set({ darkStyle: style });
    get().setTheme("dark");
  },
  setDarkStyle: (style) => {
    set({ darkStyle: style });
    applyTheme(get().theme, style, get().lightStyle);
    persistAndApplyVisual(get);
  },
  setLightStyle: (style) => {
    set({ lightStyle: style });
    applyTheme(get().theme, get().darkStyle, style);
    persistAndApplyVisual(get);
  },
  setDarkAccent: (v) => {
    set({ darkAccent: v });
    persistAndApplyVisual(get);
  },
  setLightAccent: (v) => {
    set({ lightAccent: v });
    persistAndApplyVisual(get);
  },
  setAccent: (v) => {
    if (v === "auto") {
      set({ accent: "auto", darkAccent: "green", lightAccent: "blue" });
    } else {
      const resolved = resolveTheme(get().theme);
      set({
        accent: v,
        ...(resolved === "dark" ? { darkAccent: v } : { lightAccent: v }),
      });
    }
    persistAndApplyVisual(get);
  },
  setDensity: (v) => {
    set({ density: v });
    persistAndApplyVisual(get);
  },
  setPaneStyle: (v) => {
    set({ paneStyle: v });
    persistAndApplyVisual(get);
  },
  setDividerStyle: (v) => {
    set({ dividerStyle: v });
    persistAndApplyVisual(get);
  },
  setNavLayout: (v) => {
    set({ navLayout: v });
    persistAndApplyVisual(get);
  },
  setInspectorTab: (v) => {
    set({ inspectorTab: v });
    persistAndApplyVisual(get);
  },
  setSettingsTab: (v) => {
    set({ settingsTab: v });
    persistAndApplyVisual(get);
  },
  setSingleTabMode: (v) => {
    set({ singleTabMode: v });
    persistAndApplyVisual(get);
  },
  setSpawnConfirm: (v) => {
    set({ spawnConfirm: v });
    persistAndApplyVisual(get);
  },
  setPrConfirmBeforeCreate: (v) => {
    set({ prConfirmBeforeCreate: v });
    persistAndApplyVisual(get);
  },
  setSaveWorkspaceOnQuit: (v) => {
    set({ saveWorkspaceOnQuit: v });
    persistAndApplyVisual(get);
  },
  setImagePasteMode: (v) => {
    set({ imagePasteMode: v });
    persistAndApplyVisual(get);
  },
  setChatModel: (kind, model) => {
    set((state) => ({
      // Keep the old key current for a downgrade and for existing Claude-only settings readers.
      chatModel: kind === "claude" ? model : state.chatModel,
      chatModelByKind: { ...state.chatModelByKind, [kind]: model },
    }));
    persistAndApplyVisual(get);
  },
  setChatEffort: (model, effort) => {
    set((state) => {
      const next = { ...state.chatEffortByModel };
      // The key for "no model chosen" is the empty string, which is a real state: the agent's own default
      // still has an effort ladder and someone may have picked a level on it.
      if (effort) next[model] = effort;
      else delete next[model];
      return { chatEffortByModel: next };
    });
    persistAndApplyVisual(get);
  },
  setChatFastMode: (kind, enabled) => {
    set((state) => ({ chatFastModeByKind: { ...state.chatFastModeByKind, [kind]: enabled } }));
    persistAndApplyVisual(get);
  },
  setCollapseAgentSteps: (enabled) => {
    set({ collapseAgentSteps: enabled });
    persistAndApplyVisual(get);
  },
  setChatChromeDefault: (enabled) => {
    set({ chatChromeDefault: enabled });
    persistAndApplyVisual(get);
  },
  setPlanExecuteRolePrefs: (role, patch) => {
    set((state) => ({
      planExecutePrefs: { ...state.planExecutePrefs, [role]: mergeLaunchChoice(state.planExecutePrefs[role] ?? {}, patch) },
    }));
    persistAndApplyVisual(get);
  },
  setMemoryPrefs: (patch) => {
    set((state) => ({ memoryPrefs: mergeLaunchChoice(state.memoryPrefs, patch) }));
    persistAndApplyVisual(get);
  },
  setSessionTitlePrefs: (agent, patch) => {
    set((state) => ({ sessionTitlePrefs: { ...state.sessionTitlePrefs, [agent]: { ...state.sessionTitlePrefs[agent], ...patch } } }));
    persistAndApplyVisual(get);
  },
  setSessionTitleAgent: (agent) => {
    set({ sessionTitleAgent: agent });
    persistAndApplyVisual(get);
  },
  setReferSummary: (patch) => {
    set((state) => ({ referSummary: { ...state.referSummary, ...patch } }));
    persistAndApplyVisual(get);
  },
  setShowSystemResources: (v) => {
    set({ showSystemResources: v });
    persistAndApplyVisual(get);
  },
  setTurnFilesView: (v) => {
    set({ turnFilesView: v });
    persistAndApplyVisual(get);
  },
  toggleInfoSection: (id) => {
    set((state) => {
      // Expanding deletes the key instead of storing `false`, keeping the persisted map as sparse as its
      // schema promises and letting a default change reach sections nobody has explicitly closed.
      const next = { ...state.infoCollapsed };
      if (next[id]) delete next[id];
      else next[id] = true;
      return { infoCollapsed: next };
    });
    persistAndApplyVisual(get);
  },
  setComposerInlineChips: (ids) => {
    set({ composerInlineChips: sanitizeComposerInlineChips(ids) });
    persistAndApplyVisual(get);
  },
  setLimitSidebarSessions: (v) => {
    set({ limitSidebarSessions: v });
    persistAndApplyVisual(get);
  },
  setShowHiddenProjectFiles: (v) => {
    set({ showHiddenProjectFiles: v });
    persistAndApplyVisual(get);
  },
  setNewSessionsAtTop: (v) => {
    set({ newSessionsAtTop: v });
    persistAndApplyVisual(get);
    void flushNow();
  },
  setSortByActivity: (v) => {
    set({ sortByActivity: v });
    persistAndApplyVisual(get);
    // Stamps other clients wrote while the mode was off were persisted without a broadcast; re-read the tree
    // once so this client orders by the real history instead of its stale live copy.
    if (v && get().treeLoaded) void get().loadTree().catch(() => {});
  },
  noteSessionActivity: (id, now = Date.now()) => {
    // A share visitor's activity is not the host's, and the restricted share dispatch rejects the write,
    // which would log one failed request per event.
    if (isShareSurface) return;
    const state = get();
    if (!state.sessions.some((s) => s.id === id)) return;
    const noted = activityNotedAt.get(id);
    if (noted !== undefined && now - noted < ACTIVITY_BURST_MS) return;
    activityNotedAt.set(id, now);
    if ((state.sessionActivity[id] ?? 0) < now) {
      set({ sessionActivity: { ...state.sessionActivity, [id]: now } });
    }
    // The backend coalesces on its own clock and broadcasts the tree only on a real write.
    tree.touchSessionActivity(id).catch(() => {});
  },
  setUsageAutoRefresh: (v) => {
    set({ usageAutoRefresh: v });
    persistAndApplyVisual(get);
  },
  // The backend poller floors the interval at 30 s, so clamp here too rather than storing a value it
  // would silently ignore. Switching polling off is the `usageAutoRefresh` toggle, not a zero here.
  setUsageRefreshSec: (v) => {
    set({ usageRefreshSec: Math.max(30, Math.round(v)) });
    persistAndApplyVisual(get);
  },
  setAutoContinueAtUsageLimit: (v) => {
    set({ autoContinueAtUsageLimit: v });
    persistAndApplyVisual(get);
  },
  setAutoUpdateManagedAgents: (v) => {
    set({ autoUpdateManagedAgents: v });
    persistAndApplyVisual(get);
  },
  setUsageAntigravityShowOther: (v) => {
    set({ usageAntigravityShowOther: v });
    persistAndApplyVisual(get);
  },
  setUsage: (snap) => set({ usage: snap }),
  setTermRenderer: (v) => {
    set({ termRenderer: v });
    persistAndApplyVisual(get);
  },
  setRedrawOnReveal: (v) => {
    set({ redrawOnReveal: v });
    persistAndApplyVisual(get);
  },
  setOutputScheduler: (v) => {
    set({ outputScheduler: v });
    persistAndApplyVisual(get);
  },
  setInputLatencyLog: (v) => {
    set({ inputLatencyLog: v });
    persistAndApplyVisual(get);
  },
  setInputLatencyThresholdMs: (v) => {
    set({ inputLatencyThresholdMs: normalizeInputLatencyThreshold(v) });
    persistAndApplyVisual(get);
  },
  setDynamicStatusFilter: (v) => {
    set({ dynamicStatusFilter: v });
    persistAndApplyVisual(get);
  },
  setMaxLiveTabs: (v) => {
    set({ maxLiveTabs: Math.max(4, Math.min(512, Math.round(v))) });
    persistAndApplyVisual(get);
  },
  setDefaultShell: (v) => {
    set({ defaultShell: v });
    persistAndApplyVisual(get);
  },
  setUiFontSize: (v) => {
    set({
      uiFontSize: v == null ? null : Math.min(20, normalizeTextSize(v)),
    });
    persistAndApplyVisual(get);
  },
  setUiFontFamily: (v) => {
    set({ uiFontFamily: normalizeFontFamily(v) });
    persistAndApplyVisual(get);
  },
  setUiMonoFontFamily: (v) => {
    set({ uiMonoFontFamily: normalizeFontFamily(v) });
    persistAndApplyVisual(get);
  },
  resetUiTypography: () => {
    set({
      uiFontFamily: SETTINGS_DEFAULTS.uiFontFamily,
      uiMonoFontFamily: SETTINGS_DEFAULTS.uiMonoFontFamily,
      uiFontSize: SETTINGS_DEFAULTS.uiFontSize,
    });
    persistAndApplyVisual(get);
  },
  setTermFontFamily: (v) => {
    set({ termFontFamily: v && v.trim() ? v.trim() : null });
    persistAndApplyVisual(get);
  },
  setTermFontSize: (v) => {
    set({ termFontSize: normalizeTextSize(v) });
    persistAndApplyVisual(get);
  },
  setTermLineHeight: (v) => {
    set({ termLineHeight: normalizeTextLineHeight(v) });
    persistAndApplyVisual(get);
  },
  resetTermTypography: () => {
    set({
      termFontFamily: SETTINGS_DEFAULTS.termFontFamily,
      termFontSize: SETTINGS_DEFAULTS.termFontSize,
      termLineHeight: SETTINGS_DEFAULTS.termLineHeight,
    });
    persistAndApplyVisual(get);
  },
  setOptionAsMeta: (side, enabled) => {
    set(side === "left" ? { leftOptionAsMeta: enabled } : { rightOptionAsMeta: enabled });
    persistAndApplyVisual(get);
  },
  setChatFontFamily: (v) => {
    set({ chatFontFamily: v?.trim() || null });
    persistAndApplyVisual(get);
  },
  setChatFontSize: (v) => {
    set({ chatFontSize: v == null ? null : normalizeTextSize(v, DEFAULT_CONVERSATION_FONT_SIZE) });
    persistAndApplyVisual(get);
  },
  setChatLineHeight: (v) => {
    set({ chatLineHeight: normalizeTextLineHeight(v) });
    persistAndApplyVisual(get);
  },
  setChatCodeFontFamily: (v) => {
    set({ chatCodeFontFamily: normalizeFontFamily(v) });
    persistAndApplyVisual(get);
  },
  setChatLetterSpacing: (v) => {
    set({ chatLetterSpacing: normalizeLetterSpacing(v) });
    persistAndApplyVisual(get);
  },
  setMarkdownComposer: (enabled) => {
    set({ markdownComposer: enabled });
    persistAndApplyVisual(get);
  },
  setChatImageMaxMb: (v) => {
    set({ chatImageMaxMb: normalizeChatImageMaxMb(v) });
    persistAndApplyVisual(get);
  },
  setChatPromptSuggestions: (enabled) => {
    set({ chatPromptSuggestions: enabled });
    persistAndApplyVisual(get);
  },
  resetChatTypography: () => {
    set({
      chatFontFamily: SETTINGS_DEFAULTS.chatFontFamily,
      chatCodeFontFamily: SETTINGS_DEFAULTS.chatCodeFontFamily,
      chatFontSize: SETTINGS_DEFAULTS.chatFontSize,
      chatLineHeight: SETTINGS_DEFAULTS.chatLineHeight,
      chatLetterSpacing: SETTINGS_DEFAULTS.chatLetterSpacing,
    });
    persistAndApplyVisual(get);
  },
  setShortcut: (action, combo) => {
    set((s) => ({
      shortcutOverrides: { ...s.shortcutOverrides, [action]: combo },
    }));
    persistAndApplyVisual(get);
  },
  resetShortcuts: () => {
    set({ shortcutOverrides: {} });
    persistAndApplyVisual(get);
  },
  setAgentDefault: (kind, patch) => {
    set((s) => {
      const merged: AgentDefaultConfig = {
        ...(s.agentDefaults[kind] ?? {}),
        ...patch,
      };
      // Normalize empty arguments and paths, retaining explicit permission choices.
      const clean: AgentDefaultConfig = {};
      const args = merged.args?.trim();
      if (args) clean.args = args;
      if (merged.permissionMode)
        clean.permissionMode = merged.permissionMode;
      const path = merged.path?.trim();
      if (path) clean.path = path;
      if (merged.engine === "chat" || merged.engine === "tui") clean.engine = merged.engine;
      if (merged.showInMenu === false) clean.showInMenu = false;
      const env = sanitizeEnvMap(merged.env);
      if (env) clean.env = env;
      const next = { ...s.agentDefaults };
      if (Object.keys(clean).length) next[kind] = clean;
      else delete next[kind];
      return { agentDefaults: next };
    });
    persistAndApplyVisual(get);
  },
  applyAppearance: () => {
    applyTheme(get().theme, get().darkStyle, get().lightStyle);
    persistAndApplyVisual(get);
    notifyAgentsColorScheme(get);
  },
  hydrateSettingsFromCache: () => {
    // Re-read backend-authoritative values already reconciled into local storage and apply without writing back.
    const ps = loadSettings();
    const theme = loadTheme();
    set({
      ...ps,
      // The open inspector tab belongs to this window and its URL. The persisted value only seeds a
      // fresh launch; applying it here would override a reloaded URL or follow another client's clicks.
      inspectorTab: get().inspectorTab,
      theme,
      soundEnabled: loadSoundEnabled(),
      notifyEnabled: loadNotifyEnabled(),
      cleanPastedImages: loadCleanPastedImages(),
      recordSessions: loadRecordSessions(),
    });
    applyTheme(theme, ps.darkStyle, ps.lightStyle);
    applyVisual(visualOf(ps));
    notifyAgentsColorScheme(get);
  },

  // ── Center area: split dragging and scratch tabs ──
  resizePane: (tabId, splitPaneId, sizes) => {
    set((state) => {
      const t = state.paneTrees[tabId];
      if (!t) return {};
      return {
        paneTrees: {
          ...state.paneTrees,
          [tabId]: setSizes(t, splitPaneId, sizes),
        },
      };
    });
    saveLayoutTick();
  },

  newScratchTab: async (opts) => {
    const st = get();
    const { activeSessionId, inspectTarget } = st;
    const targetSession = opts?.target?.sessionId
      ? (st.sessions.find((s) => s.id === opts.target?.sessionId) ??
        st.ephemeralSessions[opts.target.sessionId] ??
        null)
      : null;
    const targetGroup = opts?.target?.groupId
      ? st.groups.find((g) => g.id === opts.target?.groupId)
      : undefined;
    const targetProject = opts?.target
      ? st.projects.find((p) => p.id === opts.target?.projectId)
      : undefined;
    // When a project/group is inspected, place a new scratch terminal in that project instead of inheriting
    // an unrelated active session. Groups use their project root.
    const overrideGroup =
      inspectTarget?.kind === "group"
        ? st.groups.find((g) => g.id === inspectTarget.id)
        : undefined;
    const overrideProject =
      inspectTarget?.kind === "project"
        ? st.projects.find((p) => p.id === inspectTarget.id)
        : overrideGroup
          ? st.projects.find((p) => p.id === overrideGroup.projectId)
          : undefined;
    // Otherwise follow the active session's project and working directory, matching split behavior.
    const active = activeSessionId
      ? (st.sessions.find((s) => s.id === activeSessionId) ??
        st.ephemeralSessions[activeSessionId] ??
        null)
      : null;
    const project =
      targetProject ??
      overrideProject ??
      (active && st.projects.find((p) => p.id === active.projectId)) ??
      st.projects[0];
    // Working-directory priority: explicit, inspected project/group root, runtime cwd, session cwd, session
    // project root, then first project root. Inspection deliberately excludes the previous session's runtime cwd.
    let cwd: string | null = opts?.cwd ?? null;
    if (cwd == null && targetSession) {
      try {
        cwd = await getSessionCwd(targetSession.id);
      } catch {
        /* Fall back when not running or the query fails. */
      }
      cwd = cwd ?? targetSession.cwd ?? null;
    }
    // A nested group starts in the worktree bound on it or its nearest ancestor group. A targeted group, or the
    // inspected group when no explicit target is given, bound to a project starts in that project's root.
    cwd = cwd ?? (targetGroup ? worktreeGroup(st.groups, targetGroup.id)?.worktreePath : null) ?? null;
    cwd = cwd ?? groupBoundRoot(st.groups, st.projects, opts?.target ? targetGroup?.id : overrideGroup?.id);
    if (cwd == null && !opts?.target && !overrideProject && active) {
      try {
        cwd = await getSessionCwd(active.id);
      } catch {
        /* Fall back when not running or the query fails. */
      }
      cwd = cwd ?? active.cwd ?? null;
    }
    cwd = cwd ?? resolveProjectPath(st.projects, project) ?? null;
    const id = `eph-${genId()}`;
    // Use the global default shell when scratch creation does not specify one.
    const effShell =
      (opts?.shell === undefined ? st.defaultShell : opts.shell) || null;
    const ephemeral: Session = {
      id,
      projectId:
        opts?.target?.projectId ??
        overrideProject?.id ??
        active?.projectId ??
        project?.id ??
        "",
      groupId: opts?.target
        ? (opts.target.groupId ?? targetSession?.groupId ?? null)
        : (overrideGroup?.id ??
          (overrideProject ? null : active?.groupId) ??
          null),
      name: opts?.name ?? nextTerminalName(st.sessions, st.ephemeralSessions),
      kind: "terminal",
      shell: effShell,
      cwd,
      envJson: null,
      initCmd: null,
      hotkey: null,
      parentSessionId: null,
      // Ephemeral sessions start collapsed to keep nested Scratch entries compact.
      collapsed: true,
      worktreePath: null,
      sortOrder: 0,
      // Assign current Unix time to frontend-only sessions instead of displaying the epoch.
      createdAt: Math.floor(Date.now() / 1000),
    };
    const leaf = makeLeaf(id);
    set((state) => ({
      ephemeralSessions: { ...state.ephemeralSessions, [id]: ephemeral },
      runtimes: { ...state.runtimes, [id]: { status: "idle" } },
      openTabs: [...state.openTabs, id],
      // Scratch terminals are pinned and never replaced by single-tab reuse.
      pinnedTabs: [...state.pinnedTabs, id],
      paneTrees: { ...state.paneTrees, [id]: leaf },
      activeTabId: id,
      lastActiveSessionTabId: id,
      activeSessionId: id,
      focusedPaneId: leaf.paneId,
    }));
    saveLayoutTick();
  },

  setEphemeralShell: (id, shell) =>
    set((state) => {
      const s = state.ephemeralSessions[id];
      if (!s) return {};
      return {
        ephemeralSessions: {
          ...state.ephemeralSessions,
          [id]: { ...s, shell: shell || null },
        },
      };
    }),

  switchSessionShell: async (id, shellPath) => {
    const operationId=beginDiagnosticOperation(id);
    const started=performance.now();
    diagnosticEvent("shell_switch", { operationId, sessionId:id, status:"started" });
    try {
    const st = get();
    const persisted = st.sessions.find((x) => x.id === id);
    if (persisted) {
      await get().updateSession(id, {
        name: persisted.name,
        shell: shellPath || null,
        cwd: persisted.cwd ?? null,
        initCmd: persisted.initCmd ?? null,
      });
    } else if (st.ephemeralSessions[id]) {
      get().setEphemeralShell(id, shellPath || null);
    } else {
      diagnosticEvent("shell_switch", { operationId, sessionId:id, status:"cancelled" });
      return;
    }
    // Restart a running session by killing and incrementing its generation so the new shell applies immediately.
    if (get().runtimes[id]?.status === "running") {
      await get().restartSession(id);
    }
    diagnosticEvent("shell_switch", { operationId, sessionId:id, status:"success", clientDurationMs:Math.round(performance.now()-started) });
    } catch (error) {
      diagnosticEvent("shell_switch", { operationId, sessionId:id, status:"failed", clientDurationMs:Math.round(performance.now()-started) });
      throw error;
    }
  },
}));

// Do not probe shells at module scope: remote windows would call the backend before login and race an
// unauthenticated WebSocket connection. `App.tsx` runs the probe after authenticated mount.

// A protected tab can become idle while the overflow dialog is open.
useTermStore.subscribe((state, previous) => {
  if (!state.liveEvictAsk || state.liveTabs.length <= state.maxLiveTabs) return;
  if (state.runtimes === previous.runtimes && state.notifications === previous.notifications) return;
  queueMicrotask(() => {
    const current = useTermStore.getState();
    if (!current.liveEvictAsk || current.liveTabs.length <= current.maxLiveTabs) return;
    const paneTrees = { ...current.paneTrees };
    const eviction = evictLiveOverflow(
      current.liveTabs,
      paneTrees,
      current.maxLiveTabs,
      current.runtimes,
      current.notifications,
      new Map(current.sessions.map((session) => [session.id, session])),
    );
    if (!eviction.notice) return;
    useTermStore.setState({
      paneTrees,
      liveTabs: eviction.liveTabs,
      liveEvictNotice: eviction.notice,
      liveEvictAsk: eviction.ask,
    });
    useTermStore.getState().pruneEphemeral();
    saveLayoutTick();
  });
});

// Keep single-selection highlighting synchronized with the active session through one subscription. This
// prevents stale and active sessions from both appearing selected while leaving Cmd/Shift multi-selection intact.
{
  let prevActive = useTermStore.getState().activeSessionId;
  useTermStore.subscribe((s) => {
    if (s.activeSessionId === prevActive) return;
    prevActive = s.activeSessionId;
    const sel: SelNode[] = s.activeSessionId
      ? [{ id: s.activeSessionId, kind: "session" }]
      : [];
    // Avoid redundant writes and renders when already synchronized.
    const same =
      s.selection.length === sel.length &&
      (sel.length === 0 || s.selection[0]?.id === sel[0]?.id);
    if (!same) {
      useTermStore.setState({
        selection: sel,
        selectionAnchor: s.activeSessionId,
      });
    }
    // Clear project/group inspection whenever the active session changes, even while the right panel is unmounted,
    // so scratch-directory selection cannot use stale inspection state.
    if (s.inspectTarget) {
      useTermStore.setState({ inspectTarget: null });
    }
  });
}

// Development invariant guard for structural tab/session changes, catching blank-after-close inconsistencies
// without running on high-frequency runtime updates.
if (DEBUG) {
  let sig = "";
  useTermStore.subscribe((s) => {
    const next = JSON.stringify([
      s.openTabs,
      s.activeTabId,
      s.activeSessionId,
      Object.keys(s.paneTrees),
      s.sessions.length,
      Object.keys(s.ephemeralSessions),
      Object.keys(s.docTabs),
    ]);
    if (next !== sig) {
      sig = next;
      checkTabInvariants("state-change", s);
    }
  });
}
