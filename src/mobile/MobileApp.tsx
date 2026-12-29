//! Mobile root component supporting both single-column phone navigation (`< 768px`) and
//! adaptive Master-Detail two-column layout (`>= 768px`) for unfolded foldables, iPads, and tablets.
//!
//! Shares the desktop data layer (`transport`, `wsClient`, `termStore`, `usePtySession`), while
//! integrating native mobile bridges (connection menu, LIFO back stack, push notifications, haptics)
//! plus `MobileTaskSheet` (Antigravity/Claude/OpenCode subagents), `AssistRequestListener` (`vapp`),
//! and `onViewRequest` (`vopen` / `vartifact` -> `MobileFileSheet`).

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isShareSurface } from "../ipc/shareBase";
import { isTauri } from "../ipc/transport";
import { wsClient } from "../ipc/wsClient";
import {
  navigateMobileSession,
  stepBackMobileSession,
  useInstallMobileSessionHostBridge,
  useMobileSessionNavigation,
} from "./sessionNavigation";
import { useInstallMobileBackBridge, useMobileBackClaim } from "./backStack";
import { useSpawnNavigation } from "./useSpawnNavigation";
import { SplitTaskConfirmModal } from "../components/SplitTaskConfirmModal";
import { BindPlanExecuteModal } from "../components/BindPlanExecuteModal";
import { OrchestrationInfoModal } from "../components/OrchestrationInfoModal";
import { SpawnConfirmModal } from "../components/SpawnConfirmModal";
import { AssistRequestListener } from "../layout/Assist/AssistRequests";
import { useNotifications } from "../hooks/useNotifications";
import {
  onPresetsChanged,
  onSessionState,
  onTreeChanged,
  onViewRequest,
} from "../ipc/events";
import { startSpawnRecovery } from "../ipc/spawnRecovery";
import {
  refreshSettingsFromBackend,
  startSettingsWatch,
} from "../store/settingsWatch";
import { useTermStore } from "../store/termStore";
import { watchSystemTheme } from "../theme";
import { projectRoot, type Session, type SessionId } from "../types";
import { SessionListPage } from "./SessionListPage";
import { TerminalPage } from "./TerminalPage";
import { PluginCenterRoute } from "../plugins/PluginViews";
import { clearPluginSearchParams, readPluginRoute, usePluginLocation } from "../plugins/navigation";
import { initPluginHost, translatePluginKey, usePlugins } from "../plugins/host";
import Icons from "../components/Icons";
import { useT } from "../i18n";
import "./mobile.css";
import { useMobileTree } from "./useMobileTree";
import { settleFirstMirrorAlign } from "../store/mirrorAlign";
import { bindMobilePush } from "./pushSubscription";
import { mobileNotifications } from "./nativeNotifications";

const NewAgentSessionRoute = lazy(() =>
  import("../layout/NewAgentSession/NewAgentSessionRoute").then((m) => ({ default: m.NewAgentSessionRoute })),
);
const DirectoryPickerModal = lazy(() =>
  import("../remote/DirectoryPickerModal").then((m) => ({ default: m.DirectoryPickerModal })),
);
const MobileFileSheet = lazy(() =>
  import("./MobileFileSheet").then((m) => ({ default: m.MobileFileSheet })),
);
const MobileTaskSheet = lazy(() =>
  import("./MobileTaskSheet").then((m) => ({ default: m.MobileTaskSheet })),
);

const WIDE_BREAKPOINT_PX = 768;
export const MAX_KEPT_TERMINAL_SESSIONS = 2;

/** Move a terminal session ID to the front of the bounded LRU keep-alive list. */
export function touchTerminalLru(
  prev: readonly SessionId[],
  id: SessionId,
  max = MAX_KEPT_TERMINAL_SESSIONS,
): SessionId[] {
  return [id, ...prev.filter((x) => x !== id)].slice(0, max);
}

/** Drop deleted, archived, or chat-engine sessions from the terminal keep-alive pool. */
export function pruneTerminalLru(
  prev: readonly SessionId[],
  sessions: readonly Session[],
): SessionId[] {
  if (prev.length === 0) return [];
  const valid = new Set(sessions.filter((s) => s.engine !== "chat").map((s) => s.id));
  const next = prev.filter((id) => valid.has(id));
  return next.length === prev.length ? (prev as SessionId[]) : next;
}

function useWideMobileViewport(): boolean {
  const [wide, setWide] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= WIDE_BREAKPOINT_PX : false,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setWide(window.innerWidth >= WIDE_BREAKPOINT_PX);
    window.addEventListener("resize", update);
    const mq = window.matchMedia?.(`(min-width: ${WIDE_BREAKPOINT_PX}px)`);
    mq?.addEventListener?.("change", update);
    return () => {
      window.removeEventListener("resize", update);
      mq?.removeEventListener?.("change", update);
    };
  }, []);
  return wide;
}

function MobileApp() {
  const projects = useTermStore((s) => s.projects);
  const sessions = useTermStore((s) => s.sessions);
  const loadTree = useTermStore((s) => s.loadTree);
  const loadMobileTree = useCallback(() => {
    // Mobile does not mirror desktop layout or wait for its initial alignment.
    settleFirstMirrorAlign(false);
    return loadTree().then(() => {
      void useTermStore.getState().loadAgentPresets();
      void bindMobilePush();
    });
  }, [loadTree]);
  const treeRequest = useMobileTree(loadMobileTree);
  const applyAppearance = useTermStore((s) => s.applyAppearance);
  const clearNotification = useTermStore((s) => s.clearNotification);
  const setMobileActiveSession = useTermStore((s) => s.setMobileActiveSession);

  // The currently viewed session; null displays the list (or empty detail pane on wide screens).
  const { sessionId: openId, view, panel } = useMobileSessionNavigation();
  const pluginSearch = usePluginLocation();
  const activePluginRoute = readPluginRoute(pluginSearch);
  const installedPlugins = usePlugins();
  const activePluginTitle = (() => {
    if (!activePluginRoute) return "";
    const meta = installedPlugins.find((p) => p.id === activePluginRoute.pluginId);
    const key = meta?.ui?.centerPage?.tabTitleKey ?? meta?.ui?.rail?.labelKey ?? "";
    if (key) {
      const translated = translatePluginKey(activePluginRoute.pluginId, key);
      if (translated !== key) return translated;
    }
    return meta?.name ?? activePluginRoute.pluginId;
  })();
  const tr = useT();
  const treeLoaded = useTermStore((s) => s.treeLoaded);
  const wide = useWideMobileViewport();
  const [masterCollapsed, setMasterCollapsed] = useState(false);

  useInstallMobileBackBridge();
  useNotifications();

  const handleHostSessionOpen = useCallback(
    (id: string) => {
      const store = useTermStore.getState();
      if (store.activeTabId && store.docTabs[store.activeTabId]) {
        store.closeTab(store.activeTabId);
      }
      clearNotification(id);
      void mobileNotifications()?.dismiss?.(id).catch(() => {});
    },
    [clearNotification],
  );
  useInstallMobileSessionHostBridge(handleHostSessionOpen);

  useEffect(() => {
    applyAppearance();
    initPluginHost();

    void refreshSettingsFromBackend();
    const stopSettingsWatch = startSettingsWatch();
    void useTermStore.getState().syncSessionStates();
    const unlistenSessionState = onSessionState((batch) =>
      useTermStore.getState().applySessionStates(batch),
    );
    const unlistenPresets = onPresetsChanged(() => {
      void useTermStore.getState().loadAgentPresets();
    });
    // Route vopen / vartifact requests directly into MobileFileSheet (or system browser for external URLs).
    const unlistenView = isShareSurface
      ? Promise.resolve(() => {})
      : onViewRequest((req) => {
          if (!req?.path) return;
          if (req.isUrl) {
            window.open(req.path, "_blank", "noopener,noreferrer");
            return;
          }
          useTermStore.getState().openDocTab(req.path);
        });
    const offConnState = isTauri
      ? undefined
      : wsClient.onConnState((state) => {
          if (state !== "online") return;
          void treeRequest.refresh();
          void useTermStore.getState().syncSessionStates();
        });
    const unwatch = watchSystemTheme(() => {
      if (useTermStore.getState().theme === "system") applyAppearance();
    });
    const stopSpawnRecovery = startSpawnRecovery();
    let treeTimer: ReturnType<typeof setTimeout> | undefined;
    const unlistenTree = onTreeChanged(() => {
      clearTimeout(treeTimer);
      treeTimer = setTimeout(() => void treeRequest.refresh(), 300);
    });
    return () => {
      unwatch();
      offConnState?.();
      stopSettingsWatch();
      stopSpawnRecovery();
      clearTimeout(treeTimer);
      void unlistenTree.then((fn) => fn());
      void unlistenPresets.then((fn) => fn());
      void unlistenSessionState.then((fn) => fn());
      void unlistenView.then((fn) => fn());
      setMobileActiveSession(null);
    };
    // Run only once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = useCallback(
    (id: SessionId) => {
      clearNotification(id);
      void mobileNotifications()?.dismiss?.(id).catch(() => {});
      navigateMobileSession(id);
    },
    [clearNotification],
  );
  const back = useCallback(() => {
    stepBackMobileSession();
  }, []);
  useSpawnNavigation(open);

  const session = openId ? (sessions.find((s) => s.id === openId) ?? null) : null;

  // Keep the store informed of the active mobile session for foreground banner suppression and read-sync,
  // and dismiss any delivered OS tray notification for the session just opened (including via notification tap).
  useEffect(() => {
    const activeId = session?.id ?? null;
    setMobileActiveSession(activeId);
    if (!activeId) return;
    const syncVisibleRead = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        clearNotification(activeId);
        void mobileNotifications()?.dismiss?.(activeId).catch(() => {});
      }
    };
    syncVisibleRead();
    if (typeof document === "undefined") return;
    document.addEventListener("visibilitychange", syncVisibleRead);
    return () => document.removeEventListener("visibilitychange", syncVisibleRead);
  }, [session?.id, setMobileActiveSession, clearNotification]);

  // Outer session-level back claim: unwind subviews and return to the session list before leaving the host.
  useMobileBackClaim(
    () => stepBackMobileSession(),
    session !== null,
  );

  // Return to the list if the active session disappears after deletion or archiving.
  useEffect(() => {
    if (treeLoaded && !treeRequest.loading && !treeRequest.error && openId && !session) {
      navigateMobileSession(null, "terminal", true);
    }
  }, [treeLoaded, treeRequest.loading, treeRequest.error, openId, session]);

  const refreshAll = useCallback(() => {
    void useTermStore.getState().syncSessionStates();
    return treeRequest.refresh();
  }, [treeRequest.refresh]);

  const project = session ? (projects.find((p) => p.id === session.projectId) ?? null) : null;
  const cwd = session ? (session.cwd ?? projectRoot(project) ?? undefined) : undefined;

  // Bounded LRU keep-alive pool (up to 2 active terminal sessions) so returning to the list or
  // switching between recent terminal sessions preserves scroll position and avoids buffer replay.
  const [keptIds, setKeptIds] = useState<SessionId[]>([]);
  const exitedIdsRef = useRef<Set<SessionId>>(new Set());
  const prevOpenIdRef = useRef<SessionId | null>(openId);
  if (openId !== prevOpenIdRef.current) {
    prevOpenIdRef.current = openId;
    if (openId) exitedIdsRef.current.delete(openId);
  }
  const prunedKeptIds = useMemo(
    () => pruneTerminalLru(keptIds, sessions),
    [keptIds, sessions],
  );
  const effectiveKeptIds = useMemo(() => {
    if (
      session &&
      session.engine !== "chat" &&
      view === "terminal" &&
      !exitedIdsRef.current.has(session.id)
    ) {
      return touchTerminalLru(prunedKeptIds, session.id);
    }
    return prunedKeptIds;
  }, [prunedKeptIds, session, view]);

  useEffect(() => {
    if (
      effectiveKeptIds.length !== keptIds.length ||
      effectiveKeptIds.some((id, idx) => id !== keptIds[idx])
    ) {
      setKeptIds(effectiveKeptIds);
    }
  }, [effectiveKeptIds, keptIds]);

  const evictKeptSession = useCallback((id: SessionId) => {
    exitedIdsRef.current.add(id);
    setKeptIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev));
  }, []);

  // Sort rendered slots by session ID so LRU recency updates never reorder xterm DOM nodes.
  const keptSessions = useMemo(() => {
    const byId = new Map(sessions.map((s) => [s.id, s]));
    return effectiveKeptIds
      .map((id) => byId.get(id))
      .filter((s): s is Session => s !== undefined)
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [effectiveKeptIds, sessions]);

  const activeNonKeptSession =
    session && !effectiveKeptIds.includes(session.id) ? session : null;

  const renderKeptPages = (isWide: boolean) =>
    keptSessions.map((ks) => {
      const isCurrent = session?.id === ks.id;
      const kProj = projects.find((p) => p.id === ks.projectId) ?? null;
      const kCwd = ks.cwd ?? projectRoot(kProj) ?? undefined;
      return (
        <TerminalPage
          key={ks.id}
          session={ks}
          project={kProj}
          cwd={kCwd}
          onBack={back}
          view={isCurrent ? view : "terminal"}
          panel={isCurrent ? panel : null}
          wide={isWide}
          sidebarOpen={isWide ? !masterCollapsed : false}
          onToggleSidebar={isWide ? () => setMasterCollapsed((v) => !v) : undefined}
          hidden={!isCurrent}
          onProcessExit={() => evictKeptSession(ks.id)}
        />
      );
    });

  return (
    <div className={wide ? "m-app m-wide" : "m-app"}>
      {activePluginRoute ? (
        <div className="m-plugin-page" style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, flex: 1 }}>
          <header className="m-header" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className="vlx-btn m-header-icon"
              aria-label={tr("common.close")}
              onClick={() => clearPluginSearchParams(activePluginRoute.pluginId)}
            >
              <Icons.chevL size={15} />
            </button>
            <strong style={{ fontSize: "var(--ui-fs-lg)" }}>{activePluginTitle}</strong>
          </header>
          <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
            <PluginCenterRoute />
          </div>
        </div>
      ) : wide ? (
        <div className="m-split">
          {!masterCollapsed && (
            <aside className="m-master" aria-label={tr("mobile.workspaceTitle")}>
              <SessionListPage
                onOpen={open}
                activeSessionId={session?.id ?? null}
                loading={treeRequest.loading}
                error={treeRequest.error}
                onRefresh={refreshAll}
              />
            </aside>
          )}
          <main className="m-detail">
            {renderKeptPages(true)}
            {activeNonKeptSession && (
              <TerminalPage
                key={activeNonKeptSession.id}
                session={activeNonKeptSession}
                project={project}
                cwd={cwd}
                onBack={back}
                view={view}
                panel={panel}
                wide={true}
                sidebarOpen={!masterCollapsed}
                onToggleSidebar={() => setMasterCollapsed((v) => !v)}
              />
            )}
            {!session && (
              <div className="m-detail-empty">
                {masterCollapsed && (
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => setMasterCollapsed(false)}
                  >
                    {tr("mobile.showSessions")}
                  </button>
                )}
                <p>{tr("mobile.selectSessionHint")}</p>
              </div>
            )}
          </main>
        </div>
      ) : (
        <>
          {!session && (
            <SessionListPage
              onOpen={open}
              loading={treeRequest.loading}
              error={treeRequest.error}
              onRefresh={refreshAll}
            />
          )}
          {renderKeptPages(false)}
          {activeNonKeptSession && (
            <TerminalPage
              key={activeNonKeptSession.id}
              session={activeNonKeptSession}
              project={project}
              cwd={cwd}
              onBack={back}
              view={view}
              panel={panel}
            />
          )}
        </>
      )}
      <SpawnConfirmModal />
      {!isShareSurface && <AssistRequestListener />}
      {!isShareSurface && <SplitTaskConfirmModal />}
      {!isShareSurface && <BindPlanExecuteModal />}
      {!isShareSurface && <OrchestrationInfoModal />}
      {!isShareSurface && (
        <Suspense fallback={null}>
          <NewAgentSessionRoute />
          <DirectoryPickerModal />
          <MobileFileSheet sessionId={session?.id ?? null} />
          <MobileTaskSheet sessionId={session?.id ?? null} />
        </Suspense>
      )}
    </div>
  );
}

export default MobileApp;
