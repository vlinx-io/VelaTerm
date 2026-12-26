//! Mobile root component supporting both single-column phone navigation (`< 768px`) and
//! adaptive Master-Detail two-column layout (`>= 768px`) for unfolded foldables, iPads, and tablets.
//!
//! Shares the desktop data layer (`transport`, `wsClient`, `termStore`, `usePtySession`), while
//! integrating native mobile bridges (connection menu, LIFO back stack, push notifications, haptics)
//! plus `MobileTaskSheet` (Antigravity/Claude/OpenCode subagents), `AssistRequestListener` (`vapp`),
//! and `onViewRequest` (`vopen` / `vartifact` -> `MobileFileSheet`).

import { lazy, Suspense, useCallback, useEffect, useState } from "react";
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
import { ConnectionBanner } from "../remote/ConnectionBanner";
import {
  refreshSettingsFromBackend,
  startSettingsWatch,
} from "../store/settingsWatch";
import { useTermStore } from "../store/termStore";
import { watchSystemTheme } from "../theme";
import { projectRoot, type SessionId } from "../types";
import { SessionListPage } from "./SessionListPage";
import { TerminalPage } from "./TerminalPage";
import { PluginCenterRoute } from "../plugins/PluginViews";
import { clearPluginSearchParams, readPluginRoute, usePluginLocation } from "../plugins/navigation";
import { initPluginHost } from "../plugins/host";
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
            <strong style={{ fontSize: "var(--ui-fs-lg)" }}>{activePluginRoute.pluginId}</strong>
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
            {session ? (
              <TerminalPage
                session={session}
                project={project}
                cwd={cwd}
                onBack={back}
                view={view}
                panel={panel}
                wide={true}
                sidebarOpen={!masterCollapsed}
                onToggleSidebar={() => setMasterCollapsed((v) => !v)}
              />
            ) : (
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
      ) : session ? (
        <TerminalPage
          session={session}
          project={project}
          cwd={cwd}
          onBack={back}
          view={view}
          panel={panel}
        />
      ) : (
        <SessionListPage
          onOpen={open}
          loading={treeRequest.loading}
          error={treeRequest.error}
          onRefresh={refreshAll}
        />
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
      <ConnectionBanner />
    </div>
  );
}

export default MobileApp;
