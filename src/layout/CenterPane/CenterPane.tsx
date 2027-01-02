//! Vlinx-style center pane: a tab bar plus a terminal area with recursive splits and draggable dividers.
//! Every session pane remains mounted in an absolutely positioned percentage-based rectangle.
//! Inactive tabs use `display:none`, keeping xterm and the PTY alive; dividers overlay the active tab.

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMemoryTab } from "../Memory/useMemoryTab";
import { useMemoryLocation } from "../Memory/navigation";
import { useSchedulerTab } from "../Scheduler/useSchedulerTab";
import { readSchedulerRoute, useSchedulerLocation } from "../Scheduler/navigation";
import { readPluginRoute, usePluginLocation, usePluginTab } from "../../plugins/navigation";
import { PluginCenterRoute } from "../../plugins/PluginViews";
import Icons from "../../components/Icons";
import { PopoverHiddenBoundary } from "../../components/ui/popover";
import { useT } from "../../i18n";
import { effectiveCombo, formatCombo } from "../../hooks/shortcutRegistry";
import { isShareSurface } from "../../ipc/shareBase";
import { remoteText } from "../../sharing/remoteApi";
import { useTermStore } from "../../store/termStore";
import { projectRoot } from "../../types";
import {
  collectSessionIds,
  computeDividers,
  computeLayout,
  type DividerInfo,
  type Rect,
} from "./paneTree";
import {
  type DropZone,
  dropZone,
  SESSION_DRAG_MIME,
  SESSION_MULTI_DRAG_MIME,
  zonePreview,
  zoneSplit,
} from "./paneDrop";
import { BrowserView } from "./browser/BrowserView";
import { env } from "../../platform/env";
import { DormantPane } from "./DormantPane";
import { LiveTabsOverLimitDialog } from "./LiveTabsOverLimitDialog";
import { SearchBar } from "./SearchBar";
import { TabBar } from "./TabBar";
import { TaskNavigation } from "./session/taskNavigation";
import { NewSessionNavigation, openNewSessionHere } from "../NewSession/navigation";

// The memory route reaches the same editor stack through MemoryDocument, so it is imported
// dynamically as well. A static import here would pull Crepe/CodeMirror/mermaid back into the entry
// chunk and cancel out the split below.
const MemoryRoute = lazy(() =>
  import("../Memory/MemoryRoute").then((m) => ({ default: m.MemoryRoute })),
);
const SchedulerRoute = lazy(() =>
  import("../Scheduler/SchedulerRoute").then((m) => ({ default: m.SchedulerRoute })),
);

// Dynamically import the entire document editor. Crepe/CodeMirror plus ProseMirror exceeds 1 MB
// before compression, so Vite splits it into a chunk that does not affect terminal startup.
const DocView = lazy(() =>
  import("./doc/DocView").then((m) => ({ default: m.DocView })),
);
// Terminals (xterm and its addons, about 430 KB) and the conversation view are not needed to draw the window,
// so they load after it: the window paints sooner, and preloadPaneViews fetches both while idle so the first
// session opened afterwards does not wait for them.
const loadTerminalView = () => import("./TerminalView");
const loadChatPane = () => import("./session/ChatPane");
const TerminalView = lazy(() => loadTerminalView().then((m) => ({ default: m.TerminalView })));
const ChatPane = lazy(() => loadChatPane().then((m) => ({ default: m.ChatPane })));
// A background task tab shares the conversation rows and Markdown renderer, so it loads on first use too.
const TaskView = lazy(() => import("./session/TaskView").then((m) => ({ default: m.TaskView })));
const NewSessionView = lazy(() => import("../NewSession/NewSessionView").then((m) => ({ default: m.NewSessionView })));

/** Fetch the terminal and conversation views once the window has painted and the page is idle. */
function preloadPaneViews() {
  const load = () => {
    void loadTerminalView().catch(() => {});
    void loadChatPane().catch(() => {});
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(load, { timeout: 2000 });
  else setTimeout(load, 300);
}

const rectToStyle = (r: Rect): React.CSSProperties => ({
  left: `${r.left}%`,
  top: `${r.top}%`,
  width: `${r.width}%`,
  height: `${r.height}%`,
});

const FULL: React.CSSProperties = { left: 0, top: 0, width: "100%", height: "100%" };

const FULL_RECT: Rect = { left: 0, top: 0, width: 100, height: 100 };

/** Where a sidebar session drag would land: a pane and zone, or the whole stage (paneId null) for a tiled or
 *  new tab. */
interface DropTarget {
  paneId: string | null;
  zone: DropZone;
  preview: Rect;
}

/** Draggable divider that converts pixel movement within its container into percentage deltas. */
function Divider({
  info,
  tabId,
  stageRef,
}: {
  info: DividerInfo;
  tabId: string;
  stageRef: React.RefObject<HTMLDivElement | null>;
}) {
  const resizePane = useTermStore((s) => s.resizePane);
  const horiz = info.dir === "horizontal";

  const startDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const parentPx = horiz
      ? (rect.width * info.parentRect.width) / 100
      : (rect.height * info.parentRect.height) / 100;
    if (parentPx <= 0) return;
    const startPos = horiz ? e.clientX : e.clientY;
    const [a0, b0] = info.sizes;
    const el = e.currentTarget as HTMLElement;
    el.classList.add("dragging");

    const move = (ev: MouseEvent) => {
      const pos = horiz ? ev.clientX : ev.clientY;
      let d = ((pos - startPos) / parentPx) * 100;
      d = Math.max(-(a0 - 10), Math.min(b0 - 10, d)); // Keep at least 10% on each side.
      resizePane(tabId, info.paneId, [a0 + d, b0 - d]);
    };
    const up = () => {
      el.classList.remove("dragging");
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      document.body.style.userSelect = "";
    };
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };

  const style: React.CSSProperties = horiz
    ? {
        position: "absolute",
        left: `${info.leftPct}%`,
        top: `${info.topPct}%`,
        height: `${info.lengthPct}%`,
        transform: "translateX(-50%)",
        zIndex: 6,
      }
    : {
        position: "absolute",
        left: `${info.leftPct}%`,
        top: `${info.topPct}%`,
        width: `${info.lengthPct}%`,
        transform: "translateY(-50%)",
        zIndex: 6,
      };

  return (
    <div
      className={"divider " + (horiz ? "dv-row" : "dv-col")}
      style={style}
      onMouseDown={startDrag}
    />
  );
}

export function CenterPane() {
  useMemoryTab();
  useSchedulerTab();
  usePluginTab();
  useEffect(preloadPaneViews, []);
  const memoryLocation = useMemoryLocation();
  const schedulerLocation = useSchedulerLocation();
  const pluginLocation = usePluginLocation();
  const hasStageOverlay = Boolean(
    new URLSearchParams(memoryLocation).get("memory") ||
      readSchedulerRoute(schedulerLocation) ||
      readPluginRoute(pluginLocation),
  );
  const t = useT();
  const projects = useTermStore((s) => s.projects);
  const sessions = useTermStore((s) => s.sessions);
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  const openTabs = useTermStore((s) => s.openTabs);
  const liveTabs = useTermStore((s) => s.liveTabs);
  const docTabs = useTermStore((s) => s.docTabs);
  const browserTabs = useTermStore((s) => s.browserTabs);
  const taskTabs = useTermStore((s) => s.taskTabs);
  const newSessionTabs = useTermStore((s) => s.newSessionTabs);
  const paneTrees = useTermStore((s) => s.paneTrees);
  const activeTabId = useTermStore((s) => s.activeTabId);
  const activeSessionId = useTermStore((s) => s.activeSessionId);
  const epochs = useTermStore((s) => s.epochs);
  const dormantSessions = useTermStore((s) => s.dormantSessions);
  const searchOpen = useTermStore((s) => s.searchOpen);
  const focusPane = useTermStore((s) => s.focusPane);
  const closePane = useTermStore((s) => s.closePane);
  const splitNew = useTermStore((s) => s.splitNew);
  const newScratchTab = useTermStore((s) => s.newScratchTab);
  const shortcutOverrides = useTermStore((s) => s.shortcutOverrides);
  const openSession = useTermStore((s) => s.openSession);
  const openSessionInSplit = useTermStore((s) => s.openSessionInSplit);
  const openSessionInPane = useTermStore((s) => s.openSessionInPane);
  const tileSessions = useTermStore((s) => s.tileSessions);

  // Index sessions and projects by ID for O(1) lookup. Calling find for every entry in allIds.map
  // would make each tab, split, or session update O(mounted panes x sessions).
  const sessionsById = useMemo(() => new Map(sessions.map((s) => [s.id, s])), [sessions]);
  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const stageRef = useRef<HTMLDivElement>(null);

  // Pass stable store-action references to each memoized TerminalView. Switching sessions then
  // renders only the old and new terminals; background terminals retain stable props. Pass paneId
  // as a prop so callbacks do not capture a newly created info object.
  const handleActivate = useCallback(
    (paneId: string, id: string) => focusPane(paneId, id),
    [focusPane],
  );
  const handleSplit = useCallback(
    (paneId: string, id: string, dir: "horizontal" | "vertical") => {
      focusPane(paneId, id);
      void splitNew(dir, "pane-button");
    },
    [focusPane, splitNew],
  );
  const handleClose = useCallback(
    (paneId: string, id: string) => {
      focusPane(paneId, id);
      closePane();
    },
    [focusPane, closePane],
  );

  // Active-tab layout: sessionId -> { rect, paneId }, plus dividers.
  const activeTree = activeTabId ? paneTrees[activeTabId] : null;
  const layout = activeTree ? computeLayout(activeTree) : [];
  const dividers = activeTree ? computeDividers(activeTree) : [];
  const visibleBySession = new Map(
    layout.map(({ leaf, rect }) => [leaf.sessionId, { rect, paneId: leaf.paneId }]),
  );
  const multi = layout.length > 1;

  // Sidebar session drags. Terminals and chat panes let dragover and drop bubble up to the stage, which resolves
  // the pane under the pointer against the active layout and previews where the session would land.
  const [dropHint, setDropHint] = useState<DropTarget | null>(null);
  const isSessionDrag = (e: React.DragEvent) => e.dataTransfer.types.includes(SESSION_DRAG_MIME);
  const dropTarget = (e: React.DragEvent): DropTarget | null => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box || box.width <= 0 || box.height <= 0) return null;
    if (e.dataTransfer.types.includes(SESSION_MULTI_DRAG_MIME)) {
      return { paneId: null, zone: "center", preview: FULL_RECT };
    }
    const px = ((e.clientX - box.left) / box.width) * 100;
    const py = ((e.clientY - box.top) / box.height) * 100;
    const hit = layout.find(
      ({ rect }) =>
        px >= rect.left && px <= rect.left + rect.width && py >= rect.top && py <= rect.top + rect.height,
    );
    if (!hit) return { paneId: null, zone: "center", preview: FULL_RECT };
    const zone = dropZone((px - hit.rect.left) / hit.rect.width, (py - hit.rect.top) / hit.rect.height);
    return { paneId: hit.leaf.paneId, zone, preview: zonePreview(hit.rect, zone) };
  };
  const onStageDragOver = (e: React.DragEvent) => {
    if (!isSessionDrag(e)) return;
    const target = dropTarget(e);
    if (!target) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDropHint((prev) =>
      prev && prev.paneId === target.paneId && prev.zone === target.zone ? prev : target,
    );
  };
  // dragleave also fires when crossing between child elements, and WebKit reports no relatedTarget, so only a
  // pointer outside the stage's box counts as leaving.
  const onStageDragLeave = (e: React.DragEvent) => {
    const box = stageRef.current?.getBoundingClientRect();
    const inside =
      !!box &&
      e.clientX > box.left &&
      e.clientX < box.right &&
      e.clientY > box.top &&
      e.clientY < box.bottom;
    if (!inside) setDropHint(null);
  };
  const onStageDrop = (e: React.DragEvent) => {
    if (!isSessionDrag(e)) return;
    // Cancel the default drop even when the payload turns out unusable, so the JSON never lands in a terminal.
    e.preventDefault();
    const target = dropTarget(e);
    setDropHint(null);
    let ids: string[] = [];
    try {
      const parsed: unknown = JSON.parse(e.dataTransfer.getData(SESSION_DRAG_MIME));
      if (Array.isArray(parsed)) ids = parsed.filter((id): id is string => typeof id === "string");
    } catch {
      return;
    }
    if (ids.length === 0 || !target) return;
    // Several sessions become one tiled tab; tileSessions keeps the first four.
    if (ids.length > 1) {
      tileSessions(ids);
      return;
    }
    const [id] = ids;
    if (!target.paneId) {
      openSession(id, { newTab: true });
      return;
    }
    const split = zoneSplit(target.zone);
    if (split) {
      openSessionInSplit(id, split.dir, { paneId: target.paneId, before: split.before, source: "drop" });
    } else {
      openSessionInPane(id, target.paneId);
    }
  };
  // A drag cancelled with Escape or released outside the window never reaches onDrop.
  useEffect(() => {
    if (!dropHint) return;
    const clear = () => setDropHint(null);
    window.addEventListener("dragend", clear, true);
    window.addEventListener("drop", clear, true);
    return () => {
      window.removeEventListener("dragend", clear, true);
      window.removeEventListener("drop", clear, true);
    };
  }, [dropHint]);

  // Collect sessions from visible and background keep-alive tabs. All remain mounted; hidden ones use display:none.
  const allIds = new Set<string>();
  for (const tabId of [...openTabs, ...liveTabs]) {
    const t = paneTrees[tabId];
    if (t) for (const sid of collectSessionIds(t)) allIds.add(sid);
  }

  return (
    <div className="col col-mid">
      <TaskNavigation />
      <NewSessionNavigation />
      <TabBar />
      <div
        className="stage"
        ref={stageRef}
        style={{ position: "relative" }}
        onDragOver={onStageDragOver}
        onDragLeave={onStageDragLeave}
        onDrop={onStageDrop}
      >
        <Suspense fallback={null}>
          <MemoryRoute />
          <SchedulerRoute />
          <PluginCenterRoute />
        </Suspense>
        {searchOpen && activeSessionId && (sessionsById.get(activeSessionId) ?? ephemeralSessions[activeSessionId])?.engine !== "chat" && <SearchBar />}

        {((openTabs.length === 0 && !hasStageOverlay) || (!activeTabId && !hasStageOverlay)) && (
          <div className="empty">
            <div className="inner">
              {isShareSurface ? <>
                <div className="glyph">
                  <Icons.terminal size={34} />
                </div>
                <div>{t("center.noSession")}</div>
                <div style={{color:"var(--text-faint)"}}>{remoteText("remote.select")}</div>
              </> : <>
              <div className="empty-tile">
                <Icons.sparkle size={22} />
              </div>
              <div className="empty-title">{t("center.startTitle")}</div>
              <div className="empty-sub">{t("center.startHint")}</div>
              <div className="empty-actions">
                <button className="empty-action primary" onClick={openNewSessionHere}>
                  <Icons.sparkle size={14} />
                  {t("tree.newSession")}
                </button>
                <button className="empty-action" onClick={() => void newScratchTab()}>
                  <Icons.terminal size={14} />
                  {t("center.createTerminal")}
                  <kbd>{formatCombo(effectiveCombo("newTab", shortcutOverrides))}</kbd>
                </button>
              </div>
              <div className="empty-split-hints">
                <div className="empty-split-keys">
                  <span>
                    {t("term.splitRight")}
                    <kbd>{formatCombo(effectiveCombo("splitRight", shortcutOverrides))}</kbd>
                  </span>
                  <span>
                    {t("term.splitDown")}
                    <kbd>{formatCombo(effectiveCombo("splitDown", shortcutOverrides))}</kbd>
                  </span>
                </div>
              </div>
              </>}
            </div>
          </div>
        )}

        {[...allIds].map((id) => {
          const session = sessionsById.get(id) ?? ephemeralSessions[id];
          if (!session) return null;
          const project = projectsById.get(session.projectId);
          // A collection has no folder, so its empty rootPath must not become the spawn directory.
          const cwd = session.cwd ?? projectRoot(project) ?? undefined;
          const epoch = epochs[id] ?? 0;
          const info = visibleBySession.get(id);
          const visible = !!info;
          // A dormant leaf must not mount TerminalView, because mounting spawns the process.
          if (dormantSessions[id]) {
            return (
              <PopoverHiddenBoundary key={`${id}:${epoch}`} hidden={!visible}>
                <DormantPane
                  session={session}
                  area={info ? rectToStyle(info.rect) : FULL}
                  hidden={!visible}
                  onActivate={info ? () => handleActivate(info.paneId, id) : undefined}
                  onClose={info ? () => handleClose(info.paneId, id) : undefined}
                />
              </PopoverHiddenBoundary>
            );
          }
          // A chat-engine session has no PTY: the agent runs as a protocol peer in the backend, and this
          // pane is its whole interface. Mounting and unmounting it is free, unlike a terminal.
          if (session.engine === "chat") {
            return (
              <PopoverHiddenBoundary key={`${id}:${epoch}`} hidden={!visible}>
                <Suspense fallback={null}>
                  <ChatPane
                    session={session}
                    cwd={cwd}
                    area={info ? rectToStyle(info.rect) : FULL}
                    hidden={!visible}
                    focused={visible && id === activeSessionId}
                    multi={multi}
                    paneId={info?.paneId}
                    onActivate={handleActivate}
                    onSplit={handleSplit}
                    onClose={handleClose}
                  />
                </Suspense>
              </PopoverHiddenBoundary>
            );
          }
          return (
            <PopoverHiddenBoundary key={`${id}:${epoch}`} hidden={!visible}>
              <Suspense fallback={null}>
                <TerminalView
                  session={session}
                  cwd={cwd}
                  area={info ? rectToStyle(info.rect) : FULL}
                  hidden={!visible}
                  focused={visible && id === activeSessionId}
                  multi={multi}
                  paneId={info?.paneId}
                  onActivate={handleActivate}
                  onSplit={handleSplit}
                  onClose={handleClose}
                />
              </Suspense>
            </PopoverHiddenBoundary>
          );
        })}

        {/* Document tabs follow the terminal keep-alive model: every open view remains mounted and
            fills the stage. Keeping views mounted preserves edits and undo history until closeTab
            unmounts them. */}
        {openTabs
          .filter((tabId) => docTabs[tabId])
          .map((tabId) => (
            <PopoverHiddenBoundary key={tabId} hidden={tabId !== activeTabId}>
              <Suspense fallback={null}>
                <DocView tab={docTabs[tabId]} hidden={tabId !== activeTabId} />
              </Suspense>
            </PopoverHiddenBoundary>
          ))}

        {/* Task tabs stay mounted too: each keeps its own subscription to the conversation's events and
            the last state it saw, which display:none preserves across tab switches. */}
        {openTabs
          .filter((tabId) => taskTabs[tabId])
          .map((tabId) => (
            <PopoverHiddenBoundary key={tabId} hidden={tabId !== activeTabId}>
              <Suspense fallback={null}>
                <TaskView tab={taskTabs[tabId]} hidden={tabId !== activeTabId} />
              </Suspense>
            </PopoverHiddenBoundary>
          ))}

        {/* New Session tabs stay mounted so a typed task and the chosen options survive tab switches. */}
        {openTabs
          .filter((tabId) => newSessionTabs[tabId])
          .map((tabId) => (
            <PopoverHiddenBoundary key={tabId} hidden={tabId !== activeTabId}>
              <Suspense fallback={null}>
                <NewSessionView tab={newSessionTabs[tabId]} hidden={tabId !== activeTabId} />
              </Suspense>
            </PopoverHiddenBoundary>
          ))}

        {/* Browser tabs also remain mounted because unmounting destroys the native child WebView.
            When inactive, BrowserView hides the child WebView while its process stays alive, and
            the toolbar uses display:none. */}
        {openTabs
          .filter((tabId) => browserTabs[tabId])
          .map((tabId) =>
            // Web content lives in a native child WebView, which exists only in the desktop shells. A
            // browser tab still reaches a remote client through mirror mode, where it renders as this
            // notice: the tab stays in place, so following the layout never closes the peer's tab.
            env.hasNativeHost ? (
              <PopoverHiddenBoundary key={tabId} hidden={tabId !== activeTabId}>
                <BrowserView tab={browserTabs[tabId]} hidden={tabId !== activeTabId} />
              </PopoverHiddenBoundary>
            ) : (
              <div
                key={tabId}
                style={{
                  position: "absolute",
                  inset: 0,
                  display: tabId === activeTabId ? "grid" : "none",
                  placeItems: "center",
                  padding: 24,
                  textAlign: "center",
                  color: "var(--text-dim)",
                  fontSize: "var(--ui-fs)",
                }}
              >
                {t("browser.desktopOnly")}
              </div>
            ),
          )}

        {activeTabId &&
          dividers.map((d) => (
            <Divider key={d.paneId} info={d} tabId={activeTabId} stageRef={stageRef} />
          ))}

        {dropHint && (
          <div
            aria-hidden
            style={{
              position: "absolute",
              ...rectToStyle(dropHint.preview),
              zIndex: 7,
              pointerEvents: "none",
              boxSizing: "border-box",
              border: "2px solid var(--accent)",
              borderRadius: 4,
              background: "color-mix(in srgb, var(--accent) 14%, transparent)",
            }}
          />
        )}
      </div>
      <LiveTabsOverLimitDialog />
    </div>
  );
}
