//! Vlinx application root: title bar, project/terminal/info columns, and status bar.

import { lazy, Suspense, useEffect } from "react";
import { ClipboardNotice } from "./components/ClipboardNotice";
import { ServiceRestartNotice } from "./components/ServiceRestartNotice";
import { GitbashDownloadBanner } from "./components/GitbashDownloadBanner";
import { ErrorLogModal } from "./components/ErrorLogModal";
import { Splitter } from "./components/Splitter";
import { ChangesRoute } from "./components/diff/changesRoute";
import { NotifyGuideModal } from "./components/NotifyGuideModal";
import { QuitConfirmModal } from "./components/QuitConfirmModal";
import { VelaSkillsModal } from "./components/VelaSkillsModal";
import { useKeyboardShortcuts } from "./hooks/useKeyboardShortcuts";
import { useNotifications } from "./hooks/useNotifications";
import { CenterPane } from "./layout/CenterPane/CenterPane";
import { LeftSidebar } from "./layout/LeftSidebar/LeftSidebar";
import { SidebarRail } from "./layout/LeftSidebar/SidebarRail";
import { RightPanel } from "./layout/RightPanel/RightPanel";
import { StatusBar } from "./layout/StatusBar/StatusBar";
import { TitleBar } from "./layout/TitleBar/TitleBar";
import { runMenuAction } from "./layout/TitleBar/appMenuActions";
import { listShells } from "./ipc/commands";
import {
  onMenuAction,
  onPresetsChanged,
  onSessionState,
  onTreeChanged,
  onViewRequest,
} from "./ipc/events";
import {
  refreshSettingsFromBackend,
  startSettingsWatch,
} from "./store/settingsWatch";
import { startActivityWatch } from "./store/activityWatch";
import { isClaudeArtifactUrl } from "./ipc/browserUrl";
import { safeError } from "./ipc/diagnosticSafety";
import { diagnosticEvent, isTauri } from "./ipc/transport";
import { startSpawnRecovery } from "./ipc/spawnRecovery";
import { isShareSurface } from "./ipc/shareBase";
import { isMobileView } from "./mobile/detect";
import { useSharedSessionNavigation } from "./sharing/useSharedSessionNavigation";
import { useHistorySessionNavigation } from "./layout/CenterPane/session/useHistorySessionNavigation";
import { ExportProgressDialog } from "./ExportProgressDialog";
import { wsClient } from "./ipc/wsClient";
import { startUpdateSchedule, useUpdateState } from "./ipc/updater";
import { env, platform } from "./platform";
import { ConnectionBanner } from "./remote/ConnectionBanner";
import { RemoteCloseModal } from "./remote/RemoteCloseModal";
import { portsSupported, resolveRemoteUrlWithAutoForward } from "./remote/ports/portsClient";
import { ProjectDialogRoutes } from "./remote/ProjectDialogRoutes";
import { AssistRequestListener } from "./layout/Assist/AssistRequests";
import { startMirrorSync } from "./store/mirrorSync";
import { useTermStore } from "./store/termStore";
import { isArtifactPath, noteArtifactWriter, openBesideSession } from "./layout/CenterPane/doc/artifact/artifactWriters";
import { startUsageSync } from "./store/usageSync";
import { watchSystemTheme } from "./theme";
import { memoryRouteHidesRightPanel, useMemoryLocation } from "./layout/Memory/navigation";
import { schedulerRouteHidesRightPanel, useSchedulerLocation } from "./layout/Scheduler/navigation";
import { readMobileAppRoute, useMobileAppLocation } from "./layout/MobileApp/navigation";
import { useOnboardingGate } from "./layout/Onboarding/useOnboardingGate";
import { initPluginHost, pluginRouteHidesRightPanel } from "./plugins/host";
import { usePluginLocation } from "./plugins/navigation";

// Full-screen surfaces driven entirely by query parameters. Each renders null until its parameter is
// present, so importing them on demand keeps their code and dependencies out of the entry chunk.
// Dialogs that stay closed at startup. They read their open state from the store or URL, so mounting them
// once their code arrives, just after the first paint, behaves as before without delaying it.
const DirectoryPickerModal = lazy(() =>
  import("./remote/DirectoryPickerModal").then((m) => ({ default: m.DirectoryPickerModal })),
);
const SaveAsModal = lazy(() => import("./remote/SaveAsModal").then((m) => ({ default: m.SaveAsModal })));
const CreateProjectModal = lazy(() => import("./remote/CreateProjectModal").then((m) => ({ default: m.CreateProjectModal })));
const CloneProjectModal = lazy(() => import("./remote/CloneProjectModal").then((m) => ({ default: m.CloneProjectModal })));
const SpawnConfirmModal = lazy(() => import("./components/SpawnConfirmModal").then((m) => ({ default: m.SpawnConfirmModal })));
const SplitTaskConfirmModal = lazy(() =>
  import("./components/SplitTaskConfirmModal").then((m) => ({ default: m.SplitTaskConfirmModal })),
);
const BindPlanExecuteModal = lazy(() =>
  import("./components/BindPlanExecuteModal").then((m) => ({ default: m.BindPlanExecuteModal })),
);
const OrchestrationInfoModal = lazy(() =>
  import("./components/OrchestrationInfoModal").then((m) => ({ default: m.OrchestrationInfoModal })),
);
const MergeModal = lazy(() => import("./components/MergeModal").then((m) => ({ default: m.MergeModal })));
// The update dialog renders release notes with the Markdown engine; load it only when it is shown.
const UpdateModal = lazy(() => import("./components/UpdateModal").then((m) => ({ default: m.UpdateModal })));
const KnowledgeRoute = lazy(() =>
  import("./layout/Knowledge/KnowledgeRoute").then((m) => ({ default: m.KnowledgeRoute })),
);
const SecurityRoute = lazy(() =>
  import("./layout/Security/SecurityRoute").then((m) => ({ default: m.SecurityRoute })),
);
const ImportSessionsRoute = lazy(() =>
  import("./layout/ImportSessions").then((m) => ({ default: m.ImportSessionsRoute })),
);
const NewAgentSessionRoute = lazy(() =>
  import("./layout/NewAgentSession/NewAgentSessionRoute").then((m) => ({ default: m.NewAgentSessionRoute })),
);
const SmartRenameRoute = lazy(() =>
  import("./layout/SmartRename/SmartRenameRoute").then((m) => ({ default: m.SmartRenameRoute })),
);
const KiroHistoryRoute = lazy(() =>
  import("./layout/KiroHistory/KiroHistoryRoute").then((m) => ({ default: m.KiroHistoryRoute })),
);
const SharedProjectsRoute = lazy(() =>
  import("./sharing/SharedProjects").then((m) => ({ default: m.SharedProjectsRoute })),
);
const MobileAppSpace = lazy(() =>
  import("./layout/MobileApp/MobileAppSpace").then((m) => ({ default: m.MobileAppSpace })),
);
const GlobalSearch = lazy(() =>
  import("./layout/GlobalSearch/GlobalSearch").then((m) => ({ default: m.GlobalSearch })),
);
const OnboardingWizard = lazy(() =>
  import("./layout/Onboarding/OnboardingWizard").then((m) => ({ default: m.OnboardingWizard })),
);

/** Isolated notification side-effect host. Changes to activeSessionId, notifications, and
 * windowFocused rerender only this null component instead of the entire App tree, avoiding stalls
 * during session switches, notifications, and focus changes. */
function NotificationsManager() {
  useNotifications();
  return null;
}

function App() {
  const leftCollapsed = useTermStore((s) => s.leftCollapsed);
  const rightCollapsed = useTermStore((s) => s.rightCollapsed);
  const memoryLocation = useMemoryLocation();
  const schedulerLocation = useSchedulerLocation();
  const pluginLocation = usePluginLocation();
  const mobileAppLocation = useMobileAppLocation();
  const mobileAppOpen = !isShareSurface && !!readMobileAppRoute(mobileAppLocation);
  const onboarding = useOnboardingGate();
  const noRightPanel =
    memoryRouteHidesRightPanel(memoryLocation) ||
    schedulerRouteHidesRightPanel(schedulerLocation) ||
    pluginRouteHidesRightPanel(pluginLocation);
  const resizeLeft = useTermStore((s) => s.resizeLeft);
  const resizeRight = useTermStore((s) => s.resizeRight);
  const loadTree = useTermStore((s) => s.loadTree);
  const applyAppearance = useTermStore((s) => s.applyAppearance);

  useKeyboardShortcuts();
  useSharedSessionNavigation();
  useHistorySessionNavigation();

  // Apply appearance, load the SQLite tree, and register global child-task listeners at startup.
  // Reapply appearance on system theme changes while following the system.
  useEffect(() => {
    // Startup milestones in milliseconds since the page began loading, paired with the backend's
    // startup_timing event: the first React commit, then the first frame painted with the tree loaded.
    reportStartupMilestone("first_render");
    applyAppearance();
    // Retry the idempotent initial tree read three times with backoff in case transport is not ready.
    // If all attempts fail, transport's centralized handling displays an error instead of leaving a
    // silently empty tree.
    void (async () => {
      const delays = [1000, 2000, 4000];
      for (let attempt = 0; ; attempt++) {
        try {
          await loadTree();
          requestAnimationFrame(() => setTimeout(() => reportStartupMilestone("tree_painted"), 0));
          // Presets only feed the new-session menu, so a failure here must not retry the tree load.
          void useTermStore.getState().loadAgentPresets();
          return;
        } catch {
          if (attempt >= delays.length) return; // Central handling has already recorded and displayed the error.
          await new Promise((r) => setTimeout(r, delays[attempt]));
        }
      }
    })();
    // Reload the tree after WebSocket recovery because reconnect restores transport and PTY attachment,
    // not tree changes made while disconnected. Desktop IPC does not need this subscription.
    const offConnState = isTauri
      ? undefined
      : wsClient.onConnState((state) => {
          if (state !== "online") return;
          void loadTree().catch(() => {});
          // Broadcasts that landed while the socket was down are not replayed, so re-read the
          // authoritative session records rather than carrying a stale set of dots forward.
          void useTermStore.getState().syncSessionStates();
        });
    // Detect and cache available shells here for the inline selector. Module-level detection would
    // race WebSocket connection before remote login completes. On failure, leave an empty list so the
    // selector hides automatically.
    void listShells()
      .then((shells) => useTermStore.setState({ shells }))
      .catch(() => {});
    // Reconcile cross-shell preferences with the shared backend as authority, applying differences once
    // and seeding missing backend keys from local values. Enable outbound sync only afterward. The same
    // helper handles the runtime broadcast below, so startup and mid-run reconciliation cannot drift.
    void refreshSettingsFromBackend();
    const unwatch = watchSystemTheme(() => {
      if (useTermStore.getState().theme === "system") applyAppearance();
    });
    const stopSpawnRecovery = startSpawnRecovery();
    const consumeOpenProject = () => {
      void platform.window
        .takeOpenProjectRequest()
        .then((path) => {
          if (path) return useTermStore.getState().openProjectPath(path);
        })
        .catch(() => {
          // Platform/import layers already report errors; prevent an unhandled rejection in the event callback.
        });
    };
    // Fetch pending requests only after listener registration. Earlier requests remain queued and later
    // requests trigger events, covering both timing windows.
    const unlistenOpenProject = platform.window
      .onOpenProjectRequest(consumeOpenProject)
      .then((unlisten) => {
        consumeOpenProject();
        return unlisten;
      });
    // `view` opens files in document tabs and HTTP(S) URLs in built-in browser tabs on desktop, or
    // in the operator's external browser when running inside a remote window or browser tab.
    const unlistenView = onViewRequest((req) => {
      if (req.isUrl) {
        // Built-in browser tabs require a Tauri child or Electron WebContentsView; remote windows
        // and browsers open external links directly via the platform opener instead of dropping them.
        if (!isTauri && !env.isElectron) {
          const openUrl = (target: string) =>
            platform.opener.openExternal(target).catch((error: unknown) => {
              console.warn("[view] failed to open remote link", safeError(error));
            });
          if (portsSupported) {
            void resolveRemoteUrlWithAutoForward(req.path).then(openUrl);
          } else {
            void openUrl(req.path);
          }
          return;
        }
        if (isClaudeArtifactUrl(req.path)) {
          void platform.opener.openExternal(req.path).catch((error: unknown) => {
            console.warn("[view] failed to open Claude artifact link", safeError(error));
          });
          return;
        }
        useTermStore.getState().openBrowserTab(req.path);
        return;
      }
      // `vopen` always opens a tab. `vartifact` opens the file beside the calling conversation; a mounted
      // conversation claims it even from a background tab, and the panel waits there. Only a session with
      // no conversation pane at all (terminal session, closed tab, phone) falls back to a tab.
      if (isArtifactPath(req.path)) noteArtifactWriter(req.path, req.sessionId);
      if (req.beside && openBesideSession(req.sessionId, req.path)) return;
      useTermStore.getState().openDocTab(req.path);
    });
    // Synchronize the tree across clients by debouncing backend `tree://changed` broadcasts. Bursts
    // from compound actions merge; local actions may cause one harmless extra idempotent reconciliation.
    let treeTimer: ReturnType<typeof setTimeout> | undefined;
    const unlistenTree = onTreeChanged(() => {
      clearTimeout(treeTimer);
      treeTimer = setTimeout(() => void useTermStore.getState().loadTree(), 300);
    });
    // Agent presets are edited far less often than the tree and are broadcast separately, so reload the
    // list directly without debouncing.
    const unlistenPresets = onPresetsChanged(() => {
      void useTermStore.getState().loadAgentPresets();
    });
    // Handle macOS native menu actions, including the split accelerators that WKWebView may consume
    // before dispatching keydown. The handlers are shared with the Alt-triggered menu bar drawn on
    // Windows and Linux, so both menus raise exactly the same commands.
    const unlistenMenu = onMenuAction((action) => runMenuAction(action));
    // Silently check for desktop updates shortly after startup and periodically thereafter. New versions
    // light the status bar; no-update and error results remain quiet.
    const stopUpdateSchedule = startUpdateSchedule();
    // Mirror mode: follow and publish the shared layout so a remote browser renders this same arrangement.
    // Phones opt out inside startMirrorSync; when mirror mode is off it only listens for the switch.
    const stopMirrorSync = startMirrorSync();
    // Preferences are backend-authoritative but were reconciled only at startup, so a change made in
    // another shell stayed invisible here until the next launch. Follow the broadcast instead.
    const stopSettingsWatch = startSettingsWatch();
    // Sidebar activity order: one store observer records agent-state activity for every session.
    const stopActivityWatch = startActivityWatch();
    // Account usage: read the machine-wide snapshot once, then follow the backend's broadcast. Sessions
    // render from this one copy instead of each querying its provider.
    const stopUsageSync = startUsageSync();
    initPluginHost();
    // Authoritative session records: read the whole set once, then follow the broadcast. This is a
    // connection-level subscription, so a session this client has never opened still shows its state.
    void useTermStore.getState().syncSessionStates();
    const unlistenSessionState = onSessionState((batch) =>
      useTermStore.getState().applySessionStates(batch),
    );
    return () => {
      unwatch();
      offConnState?.();
      stopSpawnRecovery();
      void unlistenOpenProject.then((fn) => fn());
      void unlistenView.then((fn) => fn());
      clearTimeout(treeTimer);
      void unlistenTree.then((fn) => fn());
      void unlistenPresets.then((fn) => fn());
      void unlistenSessionState.then((fn) => fn());
      void unlistenMenu.then((fn) => fn());
      stopUpdateSchedule();
      stopMirrorSync();
      stopSettingsWatch();
      stopActivityWatch();
      stopUsageSync();
    };
    // Run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hidden debug shortcut Cmd/Ctrl+Opt+E toggles the error log.
  // Use e.code because macOS Option+E is a dead key and e.key is unreliable.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === "KeyE") {
        e.preventDefault();
        const s = useTermStore.getState();
        s.setErrorLogOpen(!s.errorLogOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="app">
      <TitleBar />
      {onboarding.open && (
        <Suspense fallback={null}>
          <OnboardingWizard
            explicitRoute={onboarding.explicit}
            routeStep={onboarding.step}
          />
        </Suspense>
      )}
      <div className="body" style={onboarding.open ? { display: "none" } : undefined}>
        <SidebarRail />
        <div
          className="workspace-columns"
          style={mobileAppOpen ? { display: "none" } : undefined}
        >
          {!leftCollapsed && (
            <>
              <LeftSidebar />
              <Splitter onDrag={resizeLeft} />
            </>
          )}

          <CenterPane />

          {!rightCollapsed && !noRightPanel && !isShareSurface && (
            <>
              <Splitter onDrag={resizeRight} />
              <RightPanel />
            </>
          )}
        </div>
        {mobileAppOpen && (
          <Suspense fallback={null}>
            <MobileAppSpace />
          </Suspense>
        )}
      </div>
      {!onboarding.open && <StatusBar />}
      <Suspense fallback={null}>
        <ImportSessionsRoute />
        {!isShareSurface && <NewAgentSessionRoute />}
        {!isShareSurface && <SmartRenameRoute />}
        {!isShareSurface && !isMobileView() && <KiroHistoryRoute />}
      </Suspense>
      <Suspense fallback={null}>
        <KnowledgeRoute />
      </Suspense>
      <Suspense fallback={null}>
        <SecurityRoute />
      </Suspense>
      <Suspense fallback={null}>
        <SharedProjectsRoute />
      </Suspense>
      <Suspense fallback={null}>
        <DirectoryPickerModal />
      </Suspense>
      <ProjectDialogRoutes />
      {!isShareSurface && <AssistRequestListener />}
      <Suspense fallback={null}>
        <CreateProjectModal />
        <CloneProjectModal />
      </Suspense>
      <Suspense fallback={null}>
        <SaveAsModal />
      </Suspense>
      <Suspense fallback={null}>
        <SpawnConfirmModal />
        {!isShareSurface && <SplitTaskConfirmModal />}
        {!isShareSurface && <BindPlanExecuteModal />}
        {!isShareSurface && <OrchestrationInfoModal />}
      </Suspense>
      <QuitConfirmModal />
      <RemoteCloseModal />
      <Suspense fallback={null}>
        <MergeModal />
      </Suspense>
      <ChangesRoute />
      <NotifyGuideModal />
      <UpdateModalGate />
      {!isShareSurface && <VelaSkillsModal />}
      <ConnectionBanner />
      <ErrorLogModal />
      <NotificationsManager />
      {!isShareSurface && <GlobalSearchGate />}
      {!isShareSurface && <ExportProgressDialog />}
      <GitbashDownloadBanner />
      <ServiceRestartNotice />
      <ClipboardNotice />
    </div>
  );
}

/** Mount the global search overlay at app root so it opens even while the left sidebar is collapsed. */
function GlobalSearchGate() {
  const open = useTermStore((s) => s.globalSearchOpen);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <GlobalSearch />
    </Suspense>
  );
}

/** Mount the update dialog only while it is open, so its code is fetched on first use. */
function UpdateModalGate() {
  const { prompt, modalOpen } = useUpdateState();
  if (!prompt || !modalOpen) return null;
  return (
    <Suspense fallback={null}>
      <UpdateModal />
    </Suspense>
  );
}

/** Log one startup milestone with the time since the page began loading. */
function reportStartupMilestone(step: "first_render" | "tree_painted") {
  diagnosticEvent("startup_ui", { status: "success", step, totalMs: Math.round(performance.now()) });
}

export default App;
