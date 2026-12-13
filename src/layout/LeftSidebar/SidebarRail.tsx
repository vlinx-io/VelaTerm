//! Activity bar: a narrow column with one button per workspace view. Every section owns a pane group (its
//! splits and each pane's conditions); picking a section swaps the whole group in, and picking the section already
//! shown hides or shows the sidebar. Views can be set as the launch default, reordered via context menu or
//! drag-and-drop, and grouped with custom dividers. Settings, account, feedback, share, and game center sit at the bottom.

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ContextMenu, type MenuItem } from "../../components/ContextMenu";
import { GameCenterLink } from "../../components/GameCenterLink";
import Icons from "../../components/Icons";
import { getLocale, useT } from "../../i18n";
import { siteUrl } from "../../ipc/serverRegion";
import { isShareSurface } from "../../ipc/shareBase";
import { invoke } from "../../ipc/transport";
import { isMobileView } from "../../mobile/detect";
import { env, platform } from "../../platform";
import { sharingText } from "../../sharing/copy";
import { SharingLink } from "../../sharing/navigation";
import { isInitialSettingsPending, subscribeInitialSettingsPending } from "../../store/settingsWatch";
import { navigateTranslation, translationUrl } from "../../translation/navigation";
import { useTermStore } from "../../store/termStore";
import { projectRoot, worktreeGroup } from "../../types";
import { memoryNavigate, memoryUrl, useMemoryLocation } from "../Memory/navigation";
import { schedulerNavigate, schedulerUrl } from "../Scheduler/navigation";
import {
  clearMobileAppParams,
  mobileAppNavigate,
  mobileAppUrl,
  readMobileAppRoute,
  useMobileAppLocation,
} from "../MobileApp/navigation";
import { pluginNavigate, pluginUrl, readPluginRoute } from "../../plugins/navigation";
import { isProjectsSidebarMode, translatePluginKey, usePluginBadgeCount, useRailPlugins } from "../../plugins/host";
import { PluginIcon } from "../../plugins/PluginViews";
import { knowledgeSelection } from "../Notebook/knowledgeSelection";
import {
  getRailItemMenuState,
  hasExplicitLaunchRoute,
  isRailItemId,
  moveRailItem,
  RAIL_SEPARATOR,
  reorderRailItem,
  resolveRailLayout,
  toggleRailSeparator,
  type RailItemId,
} from "./railLayout";
import { sidebarTabOfView, sidebarTabSection } from "./sidebarTreeLayout";
import {
  isDefaultViewSection,
  isPluginRailSection,
  liveTerminalIds,
  pendingCountsBySection,
  pluginRailSection,
  RAIL_SECTIONS,
  SYSTEM_PROJECTS,
  SystemCollectionIcon,
  systemLabel,
  type BuiltinRailSection,
} from "./systemCollections";

// Custom dataTransfer type identifies internal activity-bar drags and rejects external ones.
const RAIL_DRAG_MIME = "application/x-vlx-rail";

export function SidebarRail() {
  const t = useT();
  const section = useTermStore((s) =>
    sidebarTabSection(
      sidebarTabOfView(s.sidebarTreeTabs, s.activeSidebarTreeViewId) ??
        sidebarTabOfView(s.sidebarTreeTabs, s.primarySidebarTreeViewId),
    ));
  const collapsed = useTermStore((s) => s.leftCollapsed);
  const pick = useTermStore((s) => s.pickSidebarSection);
  const treeLoaded = useTermStore((s) => s.treeLoaded);
  // A backend without the fixed collections shows its old single tree, which has no sections to pick.
  const fixedLayout = useTermStore((s) => s.projects.some((p) => p.id === SYSTEM_PROJECTS));
  // Packed primitive so runtime updates that keep the same counts do not re-render the bar.
  const countKey = useTermStore((s) => {
    const tCount = liveTerminalIds(s.sessions, s.ephemeralSessions, s.runtimes).length;
    const p = pendingCountsBySection(s.sessions, s.ephemeralSessions, s.runtimes, s.notifications);
    return `${tCount},${p.projects},${p.terminals},${p.tasks},${p.chat}`;
  });
  const [terminals, pendingProjects, pendingTerminals, pendingTasks, pendingChat] = countKey.split(",").map(Number);
  const pendingBySection: Partial<Record<BuiltinRailSection, number>> = {
    projects: pendingProjects,
    terminals: pendingTerminals,
    tasks: pendingTasks,
    chat: pendingChat,
  };
  const defaultView = useTermStore((s) => s.defaultSidebarSection);
  const setDefaultView = useTermStore((s) => s.setDefaultSidebarSection);
  const sidebarRailLayout = useTermStore((s) => s.sidebarRailLayout);
  const setSidebarRailLayout = useTermStore((s) => s.setSidebarRailLayout);
  const showMobileRail = useTermStore((s) => s.showMobileRail);
  const setShowMobileRail = useTermStore((s) => s.setShowMobileRail);
  const memoryLocation = useMemoryLocation();
  const mobileLocation = useMobileAppLocation();
  const mobileAppOpen = !!readMobileAppRoute(mobileLocation);
  const selectedCwd = useTermStore((s) => {
    const target = s.inspectTarget;
    const sessionId = target?.kind === "session" ? target.id : s.activeSessionId;
    const session = sessionId ? s.sessions.find((item) => item.id === sessionId) ?? s.ephemeralSessions[sessionId] : undefined;
    if (target?.kind !== "project" && target?.kind !== "group" && session) {
      return (
        session.worktreePath ||
        session.cwd ||
        projectRoot(s.projects.find((item) => item.id === session.projectId)) ||
        ""
      );
    }
    const group = target?.kind === "group" ? s.groups.find((item) => item.id === target.id) : undefined;
    const projectId = target?.kind === "project" ? target.id : group?.projectId;
    return (
      (group ? worktreeGroup(s.groups, group.id)?.worktreePath : null) ||
      projectRoot(s.projects.find((item) => item.id === projectId)) ||
      ""
    );
  });
  const firstProjectRoot = useTermStore((s) => s.projects.map((p) => projectRoot(p)).find(Boolean) || "");
  const defaultGitCwd = new URLSearchParams(memoryLocation).get("git") || selectedCwd || firstProjectRoot || "";
  const railPlugins = useRailPlugins();
  const initialSettingsPending = useSyncExternalStore(
    subscribeInitialSettingsPending,
    isInitialSettingsPending,
    () => false,
  );

  // Build the ordered list of currently available top-rail items and plugin separator hints.
  const pluginBySection = new Map<RailItemId, (typeof railPlugins)[number]>();
  const pluginSepBefore = new Set<string>();
  const availableIds: RailItemId[] = [];
  if (fixedLayout) {
    for (const id of RAIL_SECTIONS) {
      availableIds.push(id);
    }
    for (const plugin of railPlugins) {
      const rail = plugin.ui?.rail;
      if (!rail) continue;
      const secId = pluginRailSection(plugin.id);
      pluginBySection.set(secId, plugin);
      availableIds.push(secId);
      if (rail.separatorBefore) pluginSepBefore.add(secId);
    }
  }
  if (showMobileRail && !isShareSurface) availableIds.push("mobile");
  const resolvedEntries = resolveRailLayout(sidebarRailLayout, availableIds, pluginSepBefore);

  // Apply a route-backed or reconciled default view once on a fresh launch without overriding explicit URLs.
  const launchApplied = useRef(false);
  const userInteracted = useRef(false);
  useEffect(() => {
    if (launchApplied.current || userInteracted.current) return;
    if (!fixedLayout || isShareSurface || isMobileView()) return;
    if (!treeLoaded || initialSettingsPending) return;
    if (hasExplicitLaunchRoute(window.location.search)) {
      launchApplied.current = true;
      return;
    }
    if (!defaultView) {
      launchApplied.current = true;
      return;
    }
    if (isPluginRailSection(defaultView)) {
      const plugin = pluginBySection.get(defaultView);
      const rail = plugin?.ui?.rail;
      if (!plugin || !rail) return;
      launchApplied.current = true;
      if (section !== defaultView || collapsed) pick(defaultView);
      const extra = isProjectsSidebarMode(rail.sidebarMode)
        ? plugin.id === "explorer" && defaultGitCwd
          ? { explorer: "files", explorerPath: defaultGitCwd, git: defaultGitCwd }
          : { git: defaultGitCwd || null }
        : undefined;
      pluginNavigate(pluginUrl(plugin.id, rail.defaultRoute || "overview", extra), true);
      return;
    }
    launchApplied.current = true;
    if (section !== defaultView || collapsed) pick(defaultView);
    if (defaultView === "archive") {
      memoryNavigate(memoryUrl("collections", knowledgeSelection), true);
    } else if (defaultView === "knowledge") {
      memoryNavigate(memoryUrl("notebooks", knowledgeSelection), true);
    } else if (defaultView === "schedules") {
      schedulerNavigate(schedulerUrl("overview"), true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fixedLayout, treeLoaded, initialSettingsPending, defaultView, railPlugins]);

  const [menu, setMenu] = useState<{ x: number; y: number; itemId: RailItemId } | null>(null);
  const [dragItemId, setDragItemId] = useState<RailItemId | null>(null);
  const [dropMark, setDropMark] = useState<{ id: RailItemId; side: "before" | "after" } | null>(null);

  const isRailDrag = (e: React.DragEvent) =>
    e.dataTransfer?.types?.includes(RAIL_DRAG_MIME) || dragItemId !== null;
  const clearDrag = () => {
    setDragItemId(null);
    setDropMark(null);
  };
  const calcSide = (e: React.DragEvent): "before" | "after" => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientY < r.top + r.height / 2 ? "before" : "after";
  };
  const dragProps = (id: RailItemId) => ({
    draggable: availableIds.length > 1,
    onDragStart: (e: React.DragEvent) => {
      if (availableIds.length <= 1) {
        e.preventDefault();
        return;
      }
      e.dataTransfer?.setData(RAIL_DRAG_MIME, id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      setDragItemId(id);
      setMenu(null);
    },
    onDragOver: (e: React.DragEvent) => {
      if (!isRailDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      if (id === dragItemId) {
        setDropMark(null);
        return;
      }
      const side = calcSide(e);
      setDropMark((m) => (m?.id === id && m.side === side ? m : { id, side }));
    },
    onDragLeave: () => setDropMark((m) => (m?.id === id ? null : m)),
    onDrop: (e: React.DragEvent) => {
      if (!isRailDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const raw = e.dataTransfer?.getData(RAIL_DRAG_MIME) || dragItemId;
      if (isRailItemId(raw) && raw !== id) {
        setSidebarRailLayout(
          reorderRailItem(sidebarRailLayout, availableIds, pluginSepBefore, raw, id, calcSide(e)),
        );
      }
      clearDrag();
    },
    onDragEnd: clearDrag,
  });

  const buttonClass = (id: RailItemId, active: boolean) =>
    "sidebar-rail-btn" +
    (active ? " active" : "") +
    (dragItemId === id ? " dragging" : "") +
    (dropMark?.id === id ? ` drop-${dropMark.side}` : "");

  const railItemMenu = (target: RailItemId): MenuItem[] => {
    const state = getRailItemMenuState(resolvedEntries, target);
    const items: MenuItem[] = [];
    if (isDefaultViewSection(target)) {
      items.push(
        defaultView === target
          ? {
              label: t("sidebarSection.clearDefaultView"),
              onClick: () => {
                userInteracted.current = true;
                setDefaultView(null);
              },
            }
          : {
              label: t("sidebarSection.setDefaultView"),
              onClick: () => {
                userInteracted.current = true;
                setDefaultView(target);
              },
            },
        { label: "", separator: true },
      );
    }
    items.push(
      {
        label: t("sidebarSection.moveUp"),
        disabled: !state.canMoveUp,
        onClick: () =>
          setSidebarRailLayout(
            moveRailItem(sidebarRailLayout, availableIds, pluginSepBefore, target, -1),
          ),
      },
      {
        label: t("sidebarSection.moveDown"),
        disabled: !state.canMoveDown,
        onClick: () =>
          setSidebarRailLayout(
            moveRailItem(sidebarRailLayout, availableIds, pluginSepBefore, target, 1),
          ),
      },
      { label: "", separator: true },
      {
        label: state.hasSepAbove
          ? t("sidebarSection.removeDividerAbove")
          : t("sidebarSection.addDividerAbove"),
        disabled: !state.canToggleSepAbove,
        onClick: () =>
          setSidebarRailLayout(
            toggleRailSeparator(sidebarRailLayout, availableIds, pluginSepBefore, target, "above"),
          ),
      },
      {
        label: state.hasSepBelow
          ? t("sidebarSection.removeDividerBelow")
          : t("sidebarSection.addDividerBelow"),
        disabled: !state.canToggleSepBelow,
        onClick: () =>
          setSidebarRailLayout(
            toggleRailSeparator(sidebarRailLayout, availableIds, pluginSepBefore, target, "below"),
          ),
      },
    );
    if (target === "mobile") {
      items.push(
        { label: "", separator: true },
        {
          label: t("mobileApp.hideFromSidebar"),
          onClick: () => {
            setShowMobileRail(false);
            clearMobileAppParams();
          },
        },
      );
    }
    return items;
  };

  const openContextMenu = (event: React.MouseEvent, itemId: RailItemId) => {
    event.preventDefault();
    setMenu({ x: event.clientX, y: event.clientY, itemId });
  };

  return (
    <nav className="sidebar-rail" aria-label={t("sidebarSection.nav")}>
      {resolvedEntries.map((entry, idx) => {
        if (entry === RAIL_SEPARATOR) {
          const prevEntry = resolvedEntries[idx - 1];
          const nextEntry = resolvedEntries[idx + 1];
          const prevId = prevEntry && prevEntry !== RAIL_SEPARATOR ? prevEntry : null;
          const nextId = nextEntry && nextEntry !== RAIL_SEPARATOR ? nextEntry : null;
          return (
            <span
              key={`sep-${idx}`}
              className="sidebar-rail-sep"
              aria-hidden="true"
              onDragOver={(e) => {
                if (!isRailDrag(e) || !prevId || !nextId) return;
                e.preventDefault();
                e.stopPropagation();
                if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
                const side = calcSide(e);
                const mark =
                  side === "before"
                    ? { id: prevId, side: "after" as const }
                    : { id: nextId, side: "before" as const };
                if (mark.id === dragItemId) {
                  setDropMark(null);
                  return;
                }
                setDropMark((m) => (m?.id === mark.id && m.side === mark.side ? m : mark));
              }}
              onDrop={(e) => {
                if (!isRailDrag(e) || !prevId || !nextId) return;
                e.preventDefault();
                e.stopPropagation();
                const raw = e.dataTransfer?.getData(RAIL_DRAG_MIME) || dragItemId;
                const side = calcSide(e);
                const targetId = side === "before" ? prevId : nextId;
                const insertSide = side === "before" ? "after" : "before";
                if (isRailItemId(raw) && raw !== targetId) {
                  setSidebarRailLayout(
                    reorderRailItem(sidebarRailLayout, availableIds, pluginSepBefore, raw, targetId, insertSide),
                  );
                }
                clearDrag();
              }}
            />
          );
        }

        if (entry === "mobile") {
          return (
            <button
              key="mobile"
              type="button"
              className={buttonClass("mobile", mobileAppOpen)}
              title={t("mobileApp.railTitle")}
              aria-label={t("mobileApp.railTitle")}
              aria-pressed={mobileAppOpen}
              onContextMenu={(event) => openContextMenu(event, "mobile")}
              {...dragProps("mobile")}
              onClick={() => {
                userInteracted.current = true;
                if (mobileAppOpen) {
                  mobileAppNavigate(mobileAppUrl(null));
                } else {
                  mobileAppNavigate(mobileAppUrl("overview"));
                }
              }}
            >
              <span className="sys-collection-ic is-mobile">
                <Icons.phone size={18} />
              </span>
            </button>
          );
        }

        if (isPluginRailSection(entry)) {
          const plugin = pluginBySection.get(entry);
          const rail = plugin?.ui?.rail;
          if (!plugin || !rail) return null;
          const active = !mobileAppOpen && section === entry && !collapsed;
          const translated = translatePluginKey(plugin.id, rail.labelKey);
          const label = translated === rail.labelKey ? plugin.name : translated;
          return (
            <button
              key={entry}
              type="button"
              className={buttonClass(entry, active)}
              title={label}
              aria-label={label}
              aria-pressed={active}
              onContextMenu={(event) => openContextMenu(event, entry)}
              {...dragProps(entry)}
              onClick={() => {
                userInteracted.current = true;
                const current = readPluginRoute(window.location.search);
                const extra = isProjectsSidebarMode(rail.sidebarMode)
                  ? plugin.id === "explorer" && defaultGitCwd
                    ? { explorer: "files", explorerPath: defaultGitCwd, git: defaultGitCwd }
                    : { git: defaultGitCwd || null }
                  : undefined;
                if (mobileAppOpen) {
                  clearMobileAppParams();
                  if (section !== entry || collapsed) pick(entry);
                } else if (active && plugin.ui?.centerPage && current?.pluginId !== plugin.id) {
                  pluginNavigate(pluginUrl(plugin.id, rail.defaultRoute || "overview", extra));
                  return;
                } else {
                  pick(entry);
                }
                if (active) return;
                if (!current || current.pluginId !== plugin.id) {
                  pluginNavigate(pluginUrl(plugin.id, rail.defaultRoute || "overview", extra));
                }
              }}
            >
              <PluginIcon plugin={plugin} size={18} />
              <PluginRailBadge pluginId={plugin.id} />
            </button>
          );
        }

        const id = entry;
        const active = !mobileAppOpen && section === id && !collapsed;
        const count = id === "terminals" ? terminals : 0;
        const pending = pendingBySection[id] ?? 0;
        const label = systemLabel(t, id);
        const pendingLabel = `${pending} ${t("tree.filterAsking")}`;
        const title = pending > 0 ? `${label} · ${pendingLabel}` : label;
        const ariaDetails = [
          ...(count > 0 ? [String(count)] : []),
          ...(pending > 0 ? [pendingLabel] : []),
        ];
        const ariaLabel = ariaDetails.length > 0 ? `${label} (${ariaDetails.join(", ")})` : label;
        return (
          <button
            key={id}
            type="button"
            className={buttonClass(id, active)}
            title={title}
            aria-label={ariaLabel}
            aria-pressed={active}
            onContextMenu={(event) => openContextMenu(event, id)}
            {...dragProps(id)}
            onClick={() => {
              userInteracted.current = true;
              if (mobileAppOpen) {
                clearMobileAppParams();
                if (section !== id || collapsed) pick(id);
              } else {
                pick(id);
              }
              // Archive and Knowledge are pages as well as sidebar sections; showing one opens its page.
              if (active) return;
              const route = new URLSearchParams(window.location.search).get("memory") ?? "";
              const onArchive = route === "collections" || route.startsWith("collection/");
              if (id === "archive" && !onArchive) {
                memoryNavigate(memoryUrl("collections", knowledgeSelection));
              }
              if (id === "knowledge" && (!route || onArchive)) {
                memoryNavigate(memoryUrl("notebooks", knowledgeSelection));
              }
              if (id === "schedules" && !new URLSearchParams(window.location.search).get("scheduler")) {
                schedulerNavigate(schedulerUrl("overview"));
              }
            }}
          >
            <SystemCollectionIcon section={id} size={18} />
            {pending > 0 && (
              <span className="sidebar-rail-pending" aria-hidden="true">
                {pending > 99 ? "99+" : pending}
              </span>
            )}
            {count > 0 && <span className="sidebar-rail-count" aria-hidden="true">{count > 99 ? "99+" : count}</span>}
          </button>
        );
      })}
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={railItemMenu(menu.itemId)}
          onClose={() => setMenu(null)}
        />
      )}
      <span className="sidebar-rail-sp" />
      <RailFooter />
    </nav>
  );
}


/** Live unread/pending badge rendered on a plugin's activity-rail button. */
function PluginRailBadge({ pluginId }: { pluginId: string }) {
  const count = usePluginBadgeCount(pluginId);
  if (count <= 0) return null;
  return (
    <span className="sidebar-rail-pending" aria-hidden="true">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Settings, account, feedback, share, and game center entries pinned to the bottom of the activity bar. */
function RailFooter() {
  const t = useT();
  // Store-level settings visibility is shared with the macOS native Settings menu; the modal itself is
  // mounted by the title bar, which follows the route.
  const settingsOpen = useTermStore((s) => s.settingsOpen);
  const setSettingsOpen = useTermStore((s) => s.setSettingsOpen);
  // Share-dialog visibility is shared with the macOS native Share menu; the title bar mounts the dialog.
  const shareOpen = useTermStore((s) => s.shareOpen);
  const setShareOpen = useTermStore((s) => s.setShareOpen);
  const accountLinked = usePublicAccountLinked();
  const accountLabel = `${sharingText("Account", getLocale())} · ${t("common.experimental")}`;

  return (
    <>
      {!isShareSurface && (
        <button
          type="button"
          className={"sidebar-rail-btn sidebar-rail-tool" + (settingsOpen ? " on" : "")}
          title={t("settings.title")}
          aria-label={t("settings.title")}
          onClick={(e) => {
            // Option/Alt reveals hidden categories (translation, plugins) for this opening only.
            if (settingsOpen && !e.altKey) {
              setSettingsOpen(false);
              navigateTranslation(translationUrl({ settings: null, settingsSection: null, settingsTranslation: null, settingsPlugins: null, translationService: null }));
            } else {
              const nextTab = useTermStore.getState().settingsTab || "appearance";
              navigateTranslation(translationUrl({ settings: nextTab, settingsSection: null, settingsTranslation: e.altKey ? "1" : null, settingsPlugins: null, translationService: null }));
            }
          }}
        >
          <Icons.gear size={18} />
        </button>
      )}

      {!env.isBrowser && (
        <SharingLink
          className={"sidebar-rail-btn sidebar-rail-tool" + (accountLinked ? " account-on" : "")}
          values={{ publicAccount: "1" }}
          title={accountLabel}
          aria-label={accountLabel}
        >
          <Icons.account size={18} />
        </SharingLink>
      )}

      {/* Feedback opens the feedback page in the system browser on every platform and surface. */}
      <button
        type="button"
        className="sidebar-rail-btn sidebar-rail-tool"
        title={t("titlebar.feedback")}
        aria-label={t("titlebar.feedback")}
        onClick={() => {
          void platform.opener.openExternal(siteUrl("/feedback")).catch(() => {});
        }}
      >
        <Icons.feedback size={18} />
      </button>

      {/* Public share windows serve a single grant, so sharing and settings stay hidden there. */}
      {!isShareSurface && (
        <button
          type="button"
          className={"sidebar-rail-btn sidebar-rail-tool" + (shareOpen ? " on" : "")}
          title={t("titlebar.share")}
          aria-label={t("titlebar.share")}
          onClick={() => setShareOpen(!shareOpen)}
        >
          <Icons.share size={18} />
        </button>
      )}

      {!isShareSurface && <GameCenterLink className="sidebar-rail-btn sidebar-rail-tool" iconSize={18} />}
    </>
  );
}

/**
 * Account link state lights the account icon. The relay is authoritative; query it once and refresh when
 * the account panel reports a link change in this window.
 */
function usePublicAccountLinked(): boolean {
  const [linked, setLinked] = useState(false);
  useEffect(() => {
    // Browser clients never show the account entry, and the relay status is not part of their session.
    if (env.isBrowser) return;
    let alive = true;
    const refresh = () => {
      invoke<{ linked: boolean }>("public_account_status")
        .then((status) => {
          if (alive) setLinked(status.linked);
        })
        .catch(() => {
          // Keep the last known state while the account service is unreachable; the icon is decoration.
        });
    };
    refresh();
    window.addEventListener("public-account-changed", refresh);
    return () => {
      alive = false;
      window.removeEventListener("public-account-changed", refresh);
    };
  }, []);
  return linked;
}
