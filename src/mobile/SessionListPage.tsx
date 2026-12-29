import { ConnectionMenuEntry } from "./ConnectionMenuEntry";
import { apiUrl, isShareSurface } from "../ipc/shareBase";
import { sharedSessionUrl } from "../sharing/sessionNavigation";
//! First-level screen showing projects, nested groups, sessions, and nested child sessions. The
//! header provides name search and status chips. This initial version remains read-only; create,
//! delete, and edit operations stay on desktop. Collapse state persists through toggleCollapsed
//! and synchronizes across clients through `tree://changed`.
//!
//! Filtering follows a simplified desktop ProjectTree model:
//! - Name search displays matching sessions, their ancestor chain, and each match's full subtree.
//! - Status filters use the snapshot captured in `statusFilterIds`; names do not count and empty
//!   groups remain hidden. With `dynamicStatusFilter` on, newly matching sessions join the snapshot,
//!   matching the desktop sidebar.
//! - Filtering expands everything and ignores collapse state.
//! Rows contain an optional collapse arrow, session status dot, name, and type label.

import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Icons from "../components/Icons";
import { StatusIndicator } from "../components/StatusIndicator";
import { t, useT } from "../i18n";
import {
  agentPickerUrl,
  navigateAgentPicker,
  newAgentPickerRoute,
} from "../layout/NewAgentSession/navigation";
import { SessionKindIcon } from "../layout/sessionViewers/sessionMeta";
import { MARK_LABEL_KEYS, NODE_MARKS, normalizeMark, type NodeMark } from "../marks";
import { useTermStore } from "../store/termStore";
import {
  type AgentState,
  type DisplayStatus,
  collectionsFirst,
  countByAgentState,
  effectiveStatus,
  projectRoot,
  type Group,
  type Session,
  type SessionId,
} from "../types";
import { triggerHaptic } from "./haptics";
import { MobileArchivedSessionsSheet } from "./MobileArchivedSessionsSheet";
import { MobileGlobalSearchSheet } from "./MobileGlobalSearchSheet";
import { MobileSessionActionsSheet } from "./MobileSessionActionsSheet";
import { usePullToRefresh } from "./usePullToRefresh";
import { translatePluginKey, usePluginBadgeCount, useRailPlugins } from "../plugins/host";
import { pluginNavigate, pluginUrl } from "../plugins/navigation";
import { PluginIcon } from "../plugins/PluginViews";

/** Render enabled rail plugins inside the mobile overflow menu so users can open Bots on phone. */
function MobilePluginMenuEntries() {
  const railPlugins = useRailPlugins();
  if (railPlugins.length === 0) return null;
  return (
    <>
      {railPlugins.map((plugin) => (
        <MobilePluginMenuButton key={plugin.id} plugin={plugin} />
      ))}
    </>
  );
}

function MobilePluginMenuButton({ plugin }: { plugin: ReturnType<typeof useRailPlugins>[number] }) {
  const badge = usePluginBadgeCount(plugin.id);
  const labelKey = plugin.ui?.rail?.labelKey ?? "";
  const translated = labelKey ? translatePluginKey(plugin.id, labelKey) : plugin.name;
  const label = translated === labelKey ? plugin.name : translated;
  return (
    <button
      type="button"
      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}
      onClick={(event) => {
        event.currentTarget.closest("details")?.removeAttribute("open");
        pluginNavigate(pluginUrl(plugin.id, plugin.ui?.rail?.defaultRoute || "overview"));
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <PluginIcon plugin={plugin} size={14} />
        <span>{label}</span>
      </span>
      {badge > 0 && <span className="sidebar-rail-pending">{badge > 99 ? "99+" : badge}</span>}
    </button>
  );
}

/** Trailing type label: shell name for terminal sessions, kind for agent sessions. */
function kindLabel(s: Session): string {
  if (s.kind !== "terminal") return s.kind;
  const shell = s.shell?.split("/").pop();
  return shell || t("kind.terminal");
}

/** Indentation per level, added to the 8 px base inset. */
const INDENT_STEP = 14;
const INDENT_BASE = 8;

function Chevron({ open }: { open: boolean }) {
  return open ? <Icons.chevD size={13} /> : <Icons.chevR size={13} />;
}

/** Status-filter chips subscribe to high-frequency runtime/notification state without rerendering the full list. */
const STATUS_CHIPS: {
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

function StatusChips() {
  const tr = useT();
  const sessions = useTermStore((s) => s.sessions);
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications);
  const statusFilter = useTermStore((s) => s.statusFilter);
  const setStatusFilter = useTermStore((s) => s.setStatusFilter);
  const dynamicStatusFilter = useTermStore((s) => s.dynamicStatusFilter);
  const primaryViewId = useTermStore((s) => s.primarySidebarTreeViewId);
  const appendStatusMatches = useTermStore((s) => s.appendSidebarTreeViewStatusMatches);

  const counts = useMemo(
    () => countByAgentState(sessions, runtimes, notifications),
    [sessions, runtimes, notifications],
  );

  // Same rule as the desktop sidebar: sessions that start matching join the list, existing rows stay put.
  useEffect(() => {
    if (dynamicStatusFilter && statusFilter) appendStatusMatches(primaryViewId);
  }, [
    appendStatusMatches,
    dynamicStatusFilter,
    notifications,
    primaryViewId,
    runtimes,
    sessions,
    statusFilter,
  ]);

  return (
    <div className="m-chips">
      {STATUS_CHIPS.map(({ st, color, pulse, labelKey }) => (
        <button
          key={st}
          type="button"
          className={statusFilter?.includes(st) ? "m-chip on" : "m-chip"}
          onClick={() => {
            triggerHaptic("selection");
            setStatusFilter(st);
          }}
        >
          <span
            className={pulse ? "dot vlx-status-pulse" : "dot"}
            style={{ background: color }}
          />
          <span>{tr(labelKey)}</span>
          <span className="cnt">{counts[st]}</span>
        </button>
      ))}
    </div>
  );
}

interface SessionRowProps {
  session: Session;
  depth: number;
  hasKids: boolean;
  expanded: boolean;
  filtering: boolean;
  active?: boolean;
  onOpen: (id: SessionId) => void;
  onToggle: (id: string) => void;
  onActions?: (session: Session) => void;
}

/** Memoized session row subscribing only to its own high-frequency status and unread state. */
const SessionRow = memo(function SessionRow(p: SessionRowProps) {
  const tr = useT(); // Subscribe to locale changes so kindLabel and mark labels update.
  const s = p.session;
  const status = effectiveStatus(useTermStore((st) => st.runtimes[s.id]));
  const unread = useTermStore((st) => s.id in st.notifications);
  const muted = useTermStore((st) => Boolean(s.muted || st.runtimes[s.id]?.muted));
  const mark = normalizeMark(s.mark);
  const markTitle = mark && mark in MARK_LABEL_KEYS ? tr(MARK_LABEL_KEYS[mark as NodeMark]) : undefined;
  const pressRef = useRef<{
    timer: ReturnType<typeof setTimeout> | null;
    startX: number;
    startY: number;
    consumed: boolean;
  }>({ timer: null, startX: 0, startY: 0, consumed: false });

  const clearPress = () => {
    if (pressRef.current.timer) {
      clearTimeout(pressRef.current.timer);
      pressRef.current.timer = null;
    }
  };

  useEffect(() => clearPress, []);

  return (
    <div
      className={p.active ? "m-row active" : "m-row"}
      aria-current={p.active ? "page" : undefined}
      style={{ paddingLeft: INDENT_BASE + p.depth * INDENT_STEP }}
      onTouchStart={
        p.onActions
          ? (e) => {
              if (e.touches.length !== 1) return;
              clearPress();
              const touch = e.touches[0];
              pressRef.current = {
                timer: setTimeout(() => {
                  pressRef.current.timer = null;
                  pressRef.current.consumed = true;
                  triggerHaptic("medium");
                  p.onActions?.(s);
                }, 480),
                startX: touch.clientX,
                startY: touch.clientY,
                consumed: false,
              };
            }
          : undefined
      }
      onTouchMove={
        p.onActions
          ? (e) => {
              if (!pressRef.current.timer || e.touches.length !== 1) return;
              const touch = e.touches[0];
              if (
                Math.abs(touch.clientX - pressRef.current.startX) > 10 ||
                Math.abs(touch.clientY - pressRef.current.startY) > 10
              ) {
                clearPress();
              }
            }
          : undefined
      }
      onTouchEnd={p.onActions ? clearPress : undefined}
      onTouchCancel={p.onActions ? clearPress : undefined}
      onContextMenu={
        p.onActions
          ? (e) => {
              e.preventDefault();
              clearPress();
              triggerHaptic("medium");
              p.onActions?.(s);
            }
          : undefined
      }
      onClick={() => {
        if (pressRef.current.consumed) {
          pressRef.current.consumed = false;
          return;
        }
        p.onOpen(s.id);
      }}
    >
      <span
        className={p.hasKids ? "m-twist" : "m-twist empty"}
        onClick={
          p.hasKids
            ? (e: React.MouseEvent) => {
                e.stopPropagation();
                if (!p.filtering) p.onToggle(s.id);
              }
            : undefined
        }
      >
        {p.hasKids && <Chevron open={p.expanded} />}
      </span>
      <span className="m-row-dot">
        <StatusIndicator status={status} unread={unread} />
      </span>
      <span className="m-row-icon" aria-hidden="true">
        <SessionKindIcon session={s} size={16} />
      </span>
      {mark && (
        <span className="m-row-mark" title={markTitle} aria-label={markTitle}>
          {mark}
        </span>
      )}
      {isShareSurface ? <a className="m-row-name" href={sharedSessionUrl(s.id)} style={{color:"inherit",textDecoration:"none"}} onClick={e=>{
        e.stopPropagation();if(e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return;
        e.preventDefault();p.onOpen(s.id);
      }}>{s.name}</a> : <span className="m-row-name">{s.name}</span>}
      {muted && (
        <span className="session-muted-ic" title={tr("tree.mutedHint")} aria-label={tr("tree.mutedHint")}>
          <Icons.bellOff size={12} />
        </span>
      )}
      <span className="m-row-kind">{kindLabel(s)}</span>
      {p.onActions && (
        <button
          type="button"
          className="m-row-more"
          aria-label={`${tr("mobile.sessionActions")}: ${s.name}`}
          title={tr("mobile.sessionActions")}
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic("light");
            p.onActions?.(s);
          }}
        >
          <Icons.more size={15} />
        </button>
      )}
    </div>
  );
});

function MarkChips({ sessions }: { sessions: readonly Session[] }) {
  const tr = useT();
  const markFilter = useTermStore((s) => s.markFilter);
  const setMarkFilter = useTermStore((s) => s.setMarkFilter);

  const visibleMarks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sessions) {
      const m = normalizeMark(s.mark);
      if (m) counts.set(m, (counts.get(m) ?? 0) + 1);
    }
    return NODE_MARKS.flatMap((m) => {
      const cnt = counts.get(m) ?? 0;
      return cnt > 0 || markFilter === m ? [{ mark: m, cnt }] : [];
    });
  }, [markFilter, sessions]);

  if (visibleMarks.length === 0) return null;

  return (
    <div className="m-chips m-mark-chips" role="group" aria-label={tr("mark.menu")}>
      {visibleMarks.map(({ mark, cnt }) => (
        <button
          key={mark}
          type="button"
          className={markFilter === mark ? "m-chip m-mark-chip on" : "m-chip m-mark-chip"}
          aria-label={tr(MARK_LABEL_KEYS[mark])}
          aria-pressed={markFilter === mark}
          title={tr(MARK_LABEL_KEYS[mark])}
          onClick={() => {
            triggerHaptic("selection");
            setMarkFilter(mark);
          }}
        >
          <span>{mark}</span>
          <span className="cnt">{cnt}</span>
        </button>
      ))}
    </div>
  );
}

/** Pinned section at the top of the session list surfacing urgent `asking` and `unread` sessions. */
function AttentionPinnedSection({
  sessions,
  activeSessionId,
  onOpen,
}: {
  sessions: readonly Session[];
  activeSessionId?: string | null;
  onOpen: (id: SessionId) => void;
}) {
  const tr = useT();
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications);

  const attentionItems = useMemo(() => {
    const out: { session: Session; status: DisplayStatus; unread: boolean }[] = [];
    for (const s of sessions) {
      const status = effectiveStatus(runtimes[s.id]);
      const unread = s.id in notifications;
      if (status === "asking" || unread) {
        out.push({ session: s, status, unread });
      }
    }
    out.sort((a, b) => {
      if (a.status === "asking" && b.status !== "asking") return -1;
      if (b.status === "asking" && a.status !== "asking") return 1;
      return 0;
    });
    return out;
  }, [sessions, runtimes, notifications]);

  if (attentionItems.length === 0) return null;

  return (
    <section className="m-attention-section" aria-label={tr("mobile.needsAttention")}>
      <div className="m-attention-head">
        <span>{tr("mobile.needsAttention")}</span>
        <span className="cnt">{attentionItems.length}</span>
      </div>
      <div className="m-attention-list">
        {attentionItems.map(({ session: s, status, unread }) => (
          <button
            key={s.id}
            type="button"
            className={activeSessionId === s.id ? "m-attention-item active" : "m-attention-item"}
            onClick={() => {
              triggerHaptic("light");
              onOpen(s.id);
            }}
          >
            <span className="m-row-dot">
              <StatusIndicator status={status} unread={unread} />
            </span>
            <span className="m-row-icon" aria-hidden="true">
              <SessionKindIcon session={s} size={15} />
            </span>
            <span className="m-attention-name">{s.name}</span>
            <span className="m-row-kind">{kindLabel(s)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function SessionListPage({ onOpen, activeSessionId = null, loading=false, error=null, onRefresh }: {
  onOpen:(id:SessionId)=>void;activeSessionId?:string|null;loading?:boolean;error?:string|null;onRefresh?:()=>Promise<unknown>|void;
}) {
  const tr = useT();
  const [actionSessionId, setActionSessionId] = useState<string | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const theme = useTermStore((s) => s.theme);
  const setTheme = useTermStore((s) => s.setTheme);
  const openRowActions = useCallback(
    (s: Session) => {
      if (!isShareSurface) setActionSessionId(s.id);
    },
    [],
  );
  const ptr = usePullToRefresh({
    enabled: Boolean(onRefresh),
    loading,
    onRefresh,
  });
  const storeProjects = useTermStore((s) => s.projects);
  const projects = useMemo(() => collectionsFirst(storeProjects), [storeProjects]);
  const groups = useTermStore((s) => s.groups);
  const allSessions = useTermStore((s) => s.sessions);
  const treeFilter = useTermStore((s) => s.treeFilter);
  const setTreeFilter = useTermStore((s) => s.setTreeFilter);
  const statusFilter = useTermStore((s) => s.statusFilter);
  const statusFilterIds = useTermStore((s) => s.statusFilterIds);
  const markFilter = useTermStore((s) => s.markFilter);
  const toggleCollapsed = useTermStore((s) => s.toggleCollapsed);
  const importProject = useTermStore((s) => s.importProject);

  // Browser nodes use desktop-only native child WebViews and are omitted on mobile.
  const sessions = useMemo(
    () => allSessions.filter((s) => s.kind !== "browser"),
    [allSessions],
  );

  const openPickerAt = useCallback((projectId: string, groupId: string | null = null) => {
    navigateAgentPicker(
      agentPickerUrl(
        newAgentPickerRoute({
          projectId,
          groupId,
          anchorId: null,
          placement: "sibling",
        }),
      ),
    );
  }, []);

  const filter = treeFilter.trim().toLowerCase();
  const statusFiltering = statusFilter !== null;
  const markFiltering = markFilter !== null;
  const filtering = filter.length > 0 || statusFiltering || markFiltering;

  // Status filtering uses the snapshot captured when the filter was activated, plus any dynamic additions.
  const statusMatch = (s: Session) =>
    !statusFiltering || (!!statusFilterIds && s.id in statusFilterIds);
  const markMatch = (s: Session) =>
    !markFiltering || normalizeMark(s.mark) === markFilter;
  // Name matching is independent of status/mark. Disable downward name propagation under status or mark filters.
  const nameHit = (name: string) =>
    !statusFiltering && !markFiltering && filter.length > 0 && name.toLowerCase().includes(filter);
  const sessionMatch = (s: Session) =>
    (!filter || s.name.toLowerCase().includes(filter)) && statusMatch(s) && markMatch(s);
  const sessionSubtreeVisible = (s: Session): boolean =>
    sessionMatch(s) ||
    sessions.some((c) => c.parentSessionId === s.id && sessionSubtreeVisible(c));
  const sessionVisible = (s: Session) => !filtering || sessionSubtreeVisible(s);

  // During filtering, compute visible groups/projects from matched sessions and their ancestor chains.
  const { visGroups, visProjects } = useMemo(() => {
    if (!filtering) {
      return {
        visGroups: null as Set<string> | null,
        visProjects: null as Set<string> | null,
      };
    }
    const nodeNameMatch = (name: string) =>
      !statusFiltering && !markFiltering && filter.length > 0 && name.toLowerCase().includes(filter);
    const subMemo = new Map<string, boolean>();
    const subtreeVisible = (s: Session): boolean => {
      const c = subMemo.get(s.id);
      if (c !== undefined) return c;
      const vis =
        ((!filter || s.name.toLowerCase().includes(filter)) &&
          (!statusFiltering || (!!statusFilterIds && s.id in statusFilterIds)) &&
          (!markFiltering || normalizeMark(s.mark) === markFilter)) ||
        sessions.some((k) => k.parentSessionId === s.id && subtreeVisible(k));
      subMemo.set(s.id, vis);
      return vis;
    };
    // A group created while a status filter is active joins the snapshot so it stays visible even though it is empty.
    const keptGroup = (g: Group) =>
      statusFiltering && !!statusFilterIds && g.id in statusFilterIds &&
      (!filter || g.name.toLowerCase().includes(filter));
    const memo = new Map<string, boolean>();
    const groupVisible = (g: Group): boolean => {
      const cached = memo.get(g.id);
      if (cached !== undefined) return cached;
      const vis =
        nodeNameMatch(g.name) ||
        keptGroup(g) ||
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
        nodeNameMatch(p.name) ||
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
    return { visGroups: visG, visProjects: visP };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtering, filter, statusFiltering, statusFilterIds, markFiltering, markFilter, groups, sessions, projects]);

  // Build the visible row list recursively.
  const rows = useMemo(() => {
    const out: React.ReactNode[] = [];

    const pushSession = (s: Session, depth: number, ancestorMatched: boolean) => {
      const matched = ancestorMatched || nameHit(s.name);
      const allKids = sessions.filter((c) => c.parentSessionId === s.id);
      const kids =
        filtering && !matched ? allKids.filter(sessionVisible) : allKids;
      const expanded = filtering ? true : !s.collapsed;
      out.push(
        <SessionRow
          key={s.id}
          session={s}
          depth={depth}
          hasKids={kids.length > 0}
          expanded={expanded}
          filtering={filtering}
          active={activeSessionId === s.id}
          onOpen={onOpen}
          onToggle={(id) => toggleCollapsed("session", id)}
          onActions={!isShareSurface ? openRowActions : undefined}
        />,
      );
      if (expanded) for (const k of kids) pushSession(k, depth + 1, matched);
    };

    // Render direct child groups and sessions for a project/parent-group pair at the same depth.
    const walk = (
      projectId: string,
      parentGroupId: string | null,
      depth: number,
      ancestorMatched: boolean,
    ) => {
      let childGroups = groups.filter(
        (g) =>
          g.projectId === projectId &&
          (parentGroupId ? g.parentGroupId === parentGroupId : !g.parentGroupId),
      );
      if (filtering && !ancestorMatched && visGroups) {
        childGroups = childGroups.filter((g) => visGroups.has(g.id));
      }
      for (const g of childGroups) {
        const expanded = filtering ? true : !g.collapsed;
        const hasKids =
          groups.some((c) => c.parentGroupId === g.id) ||
          sessions.some((s) => !s.parentSessionId && s.groupId === g.id);
        out.push(
          <div
            key={g.id}
            className="m-node grp"
            style={{ paddingLeft: INDENT_BASE + depth * INDENT_STEP }}
            onClick={() => {
              if (!filtering && hasKids) toggleCollapsed("group", g.id);
            }}
          >
            <span className={hasKids ? "m-twist" : "m-twist empty"}>
              {hasKids && <Chevron open={expanded} />}
            </span>
            <span className="m-node-name">{g.name}</span>
            {!isShareSurface && (
              <button
                type="button"
                className="m-node-add"
                aria-label={`${tr("mobile.newSession")}: ${g.name}`}
                title={tr("mobile.newSession")}
                onClick={(e) => {
                  e.stopPropagation();
                  triggerHaptic("light");
                  openPickerAt(projectId, g.id);
                }}
              >
                <Icons.plus size={14} />
              </button>
            )}
          </div>,
        );
        if (expanded) {
          walk(projectId, g.id, depth + 1, ancestorMatched || nameHit(g.name));
        }
      }
      let childSessions = sessions.filter(
        (s) =>
          !s.parentSessionId &&
          s.projectId === projectId &&
          (parentGroupId ? s.groupId === parentGroupId : !s.groupId),
      );
      if (filtering && !ancestorMatched) {
        childSessions = childSessions.filter(sessionVisible);
      }
      for (const s of childSessions) pushSession(s, depth, ancestorMatched);
    };

    const visP =
      filtering && visProjects
        ? projects.filter((p) => visProjects.has(p.id))
        : projects.filter(
            (p) =>
              sessions.some((s) => s.projectId === p.id) ||
              groups.some((g) => g.projectId === p.id) ||
              (!isShareSurface && Boolean(projectRoot(p))),
          );
    for (const p of visP) {
      const expanded = filtering ? true : !p.collapsed;
      const hasKids =
        groups.some((g) => g.projectId === p.id) ||
        sessions.some((s) => s.projectId === p.id);
      out.push(
        <div
          key={p.id}
          className="m-node proj"
          style={{ paddingLeft: INDENT_BASE }}
          onClick={() => {
            if (!filtering && hasKids) toggleCollapsed("project", p.id);
          }}
        >
          <span className={hasKids ? "m-twist" : "m-twist empty"}>
            {hasKids && <Chevron open={expanded} />}
          </span>
          <span className="m-node-name">{p.name}</span>
          {!isShareSurface && (
            <button
              type="button"
              className="m-node-add"
              aria-label={`${tr("mobile.newSession")}: ${p.name}`}
              title={tr("mobile.newSession")}
              onClick={(e) => {
                e.stopPropagation();
                triggerHaptic("light");
                openPickerAt(p.id, null);
              }}
            >
              <Icons.plus size={14} />
            </button>
          )}
        </div>,
      );
      if (expanded) walk(p.id, null, 1, nameHit(p.name));
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    projects,
    groups,
    sessions,
    filtering,
    filter,
    statusFiltering,
    statusFilterIds,
    markFiltering,
    markFilter,
    visGroups,
    visProjects,
    openRowActions,
    openPickerAt,
    activeSessionId,
    onOpen,
    toggleCollapsed,
    tr,
  ]);

  const actionSession = useMemo(
    () => (actionSessionId ? sessions.find((s) => s.id === actionSessionId) ?? null : null),
    [actionSessionId, sessions],
  );

  const hasNativeMenu = Boolean(
    (window as Window & { __VELATERM_CONNECTION_MENU__?: boolean }).__VELATERM_CONNECTION_MENU__,
  );
  const [creatingTerminal, setCreatingTerminal] = useState(false);

  const defaultProject = useMemo(
    () =>
      projects.find((p) => Boolean(projectRoot(p))) ??
      projects[0] ??
      null,
    [projects],
  );

  const openNewAgentPicker = useCallback(() => {
    navigateAgentPicker(
      agentPickerUrl(
        newAgentPickerRoute({
          projectId: defaultProject?.id ?? "",
          groupId: null,
          anchorId: null,
          placement: "sibling",
        }),
      ),
    );
  }, [defaultProject?.id]);

  const createQuickTerminal = useCallback(async () => {
    if (creatingTerminal) return;
    if (!defaultProject) {
      openNewAgentPicker();
      return;
    }
    setCreatingTerminal(true);
    try {
      const created = await useTermStore.getState().addSession({
        projectId: defaultProject.id,
        groupId: null,
        name: t("kind.terminal"),
        kind: "terminal",
      });
      if (created) onOpen(created.id);
    } catch {
      // Request errors are centrally recorded by transport.
    } finally {
      setCreatingTerminal(false);
    }
  }, [creatingTerminal, defaultProject, onOpen, openNewAgentPicker]);

  return (
    <div className="m-page">
      <header className="m-header">
        {hasNativeMenu && (
          <button
            type="button"
            className="vlx-btn m-header-pill"
            onClick={() => window.location.assign("velaterm-ui://connections")}
          >
            {tr("mobile.switchServer")}
          </button>
        )}
        <span className="m-brand">
          <img className="m-logo" src={apiUrl("/velaterm-light.svg")} alt="" draggable={false}
            style={{"--brand-logo-light":`url("${apiUrl("/velaterm-light.svg")}")`,"--brand-logo-dark":`url("${apiUrl("/velaterm-dark.svg")}")`} as CSSProperties} />
          VelaTerm
        </span>
        <span className="m-sp" />
        {!isShareSurface && (
          <button
            type="button"
            className="vlx-btn m-header-icon"
            aria-label={tr("mobile.newSession")}
            title={tr("mobile.newSession")}
            onClick={openNewAgentPicker}
          >
            <Icons.plus size={16} />
          </button>
        )}
        {onRefresh && (
          <button
            type="button"
            className="vlx-btn m-header-icon"
            disabled={loading}
            aria-label={tr("common.refresh")}
            title={tr("common.refresh")}
            onClick={onRefresh}
          >
            <Icons.restart size={15} />
          </button>
        )}
        <details className="m-menu">
          <summary aria-label={tr("mobile.more")}>•••</summary>
          <div className="m-menu-items">
            {!isShareSurface && (
              <>
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    openNewAgentPicker();
                  }}
                >
                  {tr("agentPicker.title")}
                </button>
                {defaultProject && (
                  <button
                    type="button"
                    disabled={creatingTerminal}
                    onClick={(event) => {
                      event.currentTarget.closest("details")?.removeAttribute("open");
                      void createQuickTerminal();
                    }}
                  >
                    {tr("mobile.newTerminal")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    void importProject();
                  }}
                >
                  {tr("tree.openProject")}
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    setGlobalSearchOpen(true);
                  }}
                >
                  {tr("mobile.searchContent")}
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    setArchivedOpen(true);
                  }}
                >
                  {tr("archive.title")}
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest("details")?.removeAttribute("open");
                    const next = theme === "dark" ? "light" : theme === "light" ? "system" : "dark";
                    setTheme(next);
                  }}
                >
                  {tr(theme === "dark" ? "mobile.themeSwitchLight" : theme === "light" ? "mobile.themeSwitchSystem" : "mobile.themeSwitchDark")}
                </button>
                <MobilePluginMenuEntries />
              </>
            )}
            <ConnectionMenuEntry />
            {onRefresh && (
              <button
                type="button"
                disabled={loading}
                onClick={(event) => {
                  event.currentTarget.closest("details")?.removeAttribute("open");
                  onRefresh();
                }}
              >
                {tr("common.refresh")}
              </button>
            )}
          </div>
        </details>
      </header>

      {sessions.length > 0 && (
        <div className="m-toolbar">
          <div className="m-search">
            <Icons.search size={14} />
            <input
              type="text"
              placeholder={tr("tree.searchPlaceholder")}
              value={treeFilter}
              onChange={(e) => setTreeFilter(e.target.value)}
            />
            {treeFilter && (
              <button
                type="button"
                className="m-search-clear"
                title={tr("tree.clearSearch")}
                onClick={() => setTreeFilter("")}
              >
                <Icons.x size={13} />
              </button>
            )}
            {!isShareSurface && (
              <button
                type="button"
                className="m-search-content-btn"
                title={tr("mobile.searchContent")}
                aria-label={tr("mobile.searchContent")}
                onClick={() => {
                  triggerHaptic("light");
                  setGlobalSearchOpen(true);
                }}
              >
                {tr("mobile.searchContentShort")}
              </button>
            )}
          </div>
          <StatusChips />
          <MarkChips sessions={sessions} />
        </div>
      )}

      {loading && !ptr.refreshing && <div className="m-load-status" role="status">{tr("common.loading")}</div>}
      {error && <div className="m-load-error" role="alert"><p>{error}</p><button type="button" onClick={() => void onRefresh?.()}>{tr("common.retry")}</button></div>}
      {(ptr.pullDistance > 0 || ptr.refreshing) && (
        <div
          className="m-ptr"
          style={{ height: ptr.refreshing ? 44 : ptr.pullDistance }}
          role="status"
          aria-live="polite"
        >
          <span className={ptr.refreshing ? "m-ptr-icon spin" : ptr.armed ? "m-ptr-icon armed" : "m-ptr-icon"}>
            <Icons.restart size={15} />
          </span>
          <span>
            {ptr.refreshing
              ? tr("common.loading")
              : ptr.armed
                ? tr("mobile.releaseToRefresh")
                : tr("mobile.pullToRefresh")}
          </span>
        </div>
      )}
      <div className="m-list" aria-busy={loading} {...ptr.handlers}>
        {!filtering && (
          <AttentionPinnedSection
            sessions={sessions}
            activeSessionId={activeSessionId}
            onOpen={onOpen}
          />
        )}
        {rows}
        {!loading && !error && sessions.length === 0 && (
          <div className="m-empty">
            <p>{tr("mobile.empty1")}</p>
            <p>{tr("mobile.empty2")}</p>
            {!isShareSurface && (
              <div className="empty-actions m-empty-actions">
                <button
                  type="button"
                  className="empty-action primary"
                  onClick={openNewAgentPicker}
                >
                  {tr("agentPicker.title")}
                </button>
                {defaultProject && (
                  <button
                    type="button"
                    className="empty-action"
                    disabled={creatingTerminal}
                    onClick={() => void createQuickTerminal()}
                  >
                    {tr("mobile.newTerminal")}
                  </button>
                )}
                <button
                  type="button"
                  className="empty-action"
                  onClick={() => void importProject()}
                >
                  {tr("tree.openProject")}
                </button>
              </div>
            )}
          </div>
        )}
        {!loading && !error && sessions.length > 0 && rows.length === 0 && (
          <div className="m-nomatch">{tr("mobile.noMatch")}</div>
        )}
      </div>
      {!isShareSurface && (
        <>
          <MobileSessionActionsSheet
            session={actionSession}
            onClose={() => setActionSessionId(null)}
          />
          <MobileArchivedSessionsSheet
            open={archivedOpen}
            onClose={() => setArchivedOpen(false)}
          />
          <MobileGlobalSearchSheet
            open={globalSearchOpen}
            onClose={() => setGlobalSearchOpen(false)}
            onOpenSession={onOpen}
          />
        </>
      )}
    </div>
  );
}
