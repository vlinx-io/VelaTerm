//! Vlinx-style center-pane tab bar. Each tab has a kind icon, title, close action, and active top accent.
//! The trailing + creates a scratch terminal; desktop clients also expose terminal-session and built-in
//! browser actions. Session tooltips show project/group/parent/session ancestry. Context actions vary:
//! persisted sessions combine close actions with shared sessionMenu operations, documents add refresh,
//! scratch terminals add inline renaming, and browser and task tabs expose close actions only. StatusBar
//! lists background liveTabs.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ContextMenu, type MenuItem } from "../../components/ContextMenu";
import Icons from "../../components/Icons";
import { StatusIndicator } from "../../components/StatusIndicator";
import { Button } from "../../components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { changesTitle } from "../../components/diff/changesTitle";
import { useT } from "../../i18n";
import { DOC_EXPORT_PDF_EVENT } from "../../hooks/useKeyboardShortcuts";
import { isImeComposing, stripControlChars, useCtrlCharGuard } from "../../hooks/textInputGuards";
import { isTauri } from "../../ipc/transport";
import { isShareSurface } from "../../ipc/shareBase";
import { env } from "../../platform";
import { labelWithCombo } from "../../hooks/shortcutRegistry";
import { mediaKindOf } from "../../store/docTab";
import { useTermStore } from "../../store/termStore";
import { effectiveStatus, type Session } from "../../types";
import { type TreeNodeRef } from "../LeftSidebar/ProjectTree";
import { useSessionMenu } from "../sessionMenu";
import { MemoryIcon } from "../Memory/MemoryIcon";
import { MemoryTab, type MemoryTabDescriptor } from "../Memory/MemoryTab";
import { SchedulerTab, type SchedulerTabDescriptor } from "../Scheduler/SchedulerTab";
import {
  openTabKey,
  parseTabKey,
  pluginTabKey,
  reorderUnifiedTab,
  useUnifiedTabOrder,
} from "./tabOrder";
import { useLoadedPlugin, usePlugins, usePluginTabs } from "../../plugins/host";
import { readPluginRoute, usePluginLocation } from "../../plugins/navigation";
import { PluginIcon, PluginTab, type PluginTabDescriptor } from "../../plugins/PluginViews";
import { SessionKindIcon } from "../sessionViewers/sessionMeta";
import { taskUrl } from "./session/taskNavigation";
import { newSessionUrl, openNewSessionHere } from "../NewSession/navigation";
import { memoryNavigate } from "../Memory/navigation";
import { taskIcon } from "./session/taskMeta";

/** Close any tab, routing dirty documents through their three-choice confirmation and closing others directly. */
function closeAnyTab(tabId: string) {
  const st = useTermStore.getState();
  if (st.docTabs[tabId]) st.requestCloseDocTab(tabId);
  else st.closeTab(tabId);
}

/** Isolated session-status indicator subscribing only to this session's derived state and unread flag.
 * Agent signals rerender only the changed tab rather than the whole TabBar and its repeated lookups and
 * breadcrumbs. Unread follows ProjectTree notification semantics and clears after two seconds of viewing,
 * so activation does not immediately change Waiting for Reply to Seen. */
function SessionTabStatus({ tabId }: { tabId: string }) {
  const t = useT();
  const status = useTermStore((s) => effectiveStatus(s.runtimes[tabId]));
  const unread = useTermStore((s) => tabId in s.notifications);
  const muted = useTermStore((s) => {
    const sess = s.sessions.find((x) => x.id === tabId) ?? s.ephemeralSessions[tabId];
    return Boolean(sess?.muted || s.runtimes[tabId]?.muted);
  });
  return (
    <>
      {muted && (
        <span className="session-muted-ic" title={t("tree.mutedHint")} aria-label={t("tree.mutedHint")}>
          <Icons.bellOff size={12} />
        </span>
      )}
      <StatusIndicator status={status} unread={unread} />
    </>
  );
}

// Show a fast frontend tooltip before the native title while retaining the native fallback. Do not rely on
// mouseleave: WebKit omits it when tabs scroll/reflow beneath a stationary pointer. Global pointer bounds,
// scrolling, focus loss, and a four-second safety timeout dismiss any stranded tooltip.
const TIP_SHOW_DELAY = 120; // Must appear well before the native tooltip, typically after 500ms.
const TIP_MAX_VISIBLE = 4000; // Safety limit in milliseconds.

// Custom dataTransfer type identifies internal tab drags and rejects external ones.
const TAB_DRAG_MIME = "application/x-vlx-tab";

export function TabBar() {
  const t = useT();
  const plugins = usePlugins();
  const pluginTabs = usePluginTabs();
  const pluginSearch = usePluginLocation();
  const activePluginRoute = readPluginRoute(pluginSearch);
  const activePluginRuntime = useLoadedPlugin(activePluginRoute?.pluginId ?? null);
  const unifiedOrder = useUnifiedTabOrder();
  const shortcutOverrides = useTermStore((s) => s.shortcutOverrides);
  const tabRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const stripRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const scrollIdleTimer = useRef<number | null>(null);
  const stopThumbDragRef = useRef<(() => void) | null>(null);
  const [scrollUi, setScrollUi] = useState<{
    canLeft: boolean;
    canRight: boolean;
    thumb: { left: number; width: number } | null;
  }>({ canLeft: false, canRight: false, thumb: null });
  const [scrolling, setScrolling] = useState(false);
  const [thumbDragging, setThumbDragging] = useState(false);
  const ctrlCharGuard = useCtrlCharGuard();
  const projects = useTermStore((s) => s.projects);
  const groups = useTermStore((s) => s.groups);
  const sessions = useTermStore((s) => s.sessions);
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  // Do not subscribe to complete runtime/notification maps; SessionTabStatus owns focused subscriptions.
  const openTabs = useTermStore((s) => s.openTabs);
  const activeTabId = useTermStore((s) => s.activeTabId);
  const docTabs = useTermStore((s) => s.docTabs);
  const browserTabs = useTermStore((s) => s.browserTabs);
  const taskTabs = useTermStore((s) => s.taskTabs);
  const newSessionTabs = useTermStore((s) => s.newSessionTabs);
  const setActiveTab = useTermStore((s) => s.setActiveTab);
  const closeTab = useTermStore((s) => s.closeTab);
  const requestCloseDocTab = useTermStore((s) => s.requestCloseDocTab);
  const refreshDocTab = useTermStore((s) => s.refreshDocTab);
  const newScratchTab = useTermStore((s) => s.newScratchTab);
  const newDocTab = useTermStore((s) => s.newDocTab);
  const moveTabToBackground = useTermStore((s) => s.moveTabToBackground);
  const renameScratch = useTermStore((s) => s.renameScratch);

  const pluginTabsByKey = new Map(
    pluginTabs.map((entry) => [pluginTabKey(entry.pluginId, entry.tab.id), entry]),
  );
  const orderedKeys = isShareSurface
    ? unifiedOrder.filter((key) => parseTabKey(key)?.kind === "open")
    : unifiedOrder;
  const closeTabByKey = (key: string) => {
    const parsed = parseTabKey(key);
    if (!parsed) return;
    if (parsed.kind === "plugin") pluginTabsByKey.get(key)?.tab.onClose();
    else closeAnyTab(parsed.id);
  };

  // Shared session operations, temporary-session actions, shell switching, and supporting dialogs.
  const { buildSessionItems, buildScratchItems, shellSwitchItems, dialogs } = useSessionMenu();

  // Open-tabs dropdown state for quickly locating tabs when many sessions or documents are open.
  const [tabListOpen, setTabListOpen] = useState(false);
  const [tabFilter, setTabFilter] = useState("");
  const [tabListIdx, setTabListIdx] = useState(0);
  const [extraMemoryTab, setExtraMemoryTab] = useState<MemoryTabDescriptor | null>(null);
  const [extraSchedulerTab, setExtraSchedulerTab] = useState<SchedulerTabDescriptor | null>(null);
  const [extraPluginTab, setExtraPluginTab] = useState<PluginTabDescriptor | null>(null);

  // Tab context menu assembled by tab type during rendering.
  const [menu, setMenu] = useState<{ x: number; y: number; tabKey: string } | null>(null);

  // Temporary terminals have no Edit Session dialog, so their context-menu Rename action edits the tab title
  // in place and persists it through the existing frontend-layout path.
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const startTabRename = (session: Session) => {
    setRenamingTabId(session.id);
    setRenameVal(session.name);
  };
  const commitTabRename = () => {
    const name = stripControlChars(renameVal).trim();
    if (renamingTabId && name) renameScratch(renamingTabId, name);
    setRenamingTabId(null);
  };

  // HTML5 tab reordering, matching ProjectTree. A custom dataTransfer type is visible during dragover even
  // when data is not, preventing text/plain ProjectTree session drags from crossing into the tab bar.
  const [dragTabKey, setDragTabKey] = useState<string | null>(null);
  // Draw a vertical insertion marker before or after the target tab.
  const [dropMark, setDropMark] = useState<{ key: string; side: "before" | "after" } | null>(null);

  const isTabDrag = (e: React.DragEvent) => e.dataTransfer.types.includes(TAB_DRAG_MIME);
  const calcSide = (e: React.DragEvent): "before" | "after" => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX < r.left + r.width / 2 ? "before" : "after";
  };
  const clearDrag = () => {
    setDragTabKey(null);
    setDropMark(null);
  };

  /** Drag properties shared by all tab types (regular and Explorer) and attached to their root div. */
  const dragProps = (tabKey: string) => ({
    draggable: renamingTabId !== parseTabKey(tabKey)?.id,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData(TAB_DRAG_MIME, tabKey);
      e.dataTransfer.effectAllowed = "move";
      setDragTabKey(tabKey);
      // Dragging suppresses mousemove, so dismiss the tooltip and pending timer as drag begins.
      onTabLeave();
    },
    onDragOver: (e: React.DragEvent) => {
      if (!isTabDrag(e)) return;
      e.preventDefault();
      e.stopPropagation(); // Container drops on empty space move to the end.
      e.dataTransfer.dropEffect = "move";
      if (tabKey === dragTabKey) return setDropMark(null); // No marker over the dragged tab itself.
      const side = calcSide(e);
      setDropMark((m) => (m?.key === tabKey && m.side === side ? m : { key: tabKey, side }));
    },
    onDragLeave: () => setDropMark((m) => (m?.key === tabKey ? null : m)),
    onDrop: (e: React.DragEvent) => {
      if (!isTabDrag(e)) return;
      e.preventDefault();
      e.stopPropagation();
      const from = e.dataTransfer.getData(TAB_DRAG_MIME);
      if (from) reorderUnifiedTab(from, tabKey, calcSide(e));
      clearDrag();
    },
    onDragEnd: clearDrag, // Release and Escape cancellation share cleanup.
  });

  /** Tab classes for active state, dragging opacity, and insertion marker. */
  const tabClass = (tabKey: string, isActive: boolean, extra = "") =>
    "tab" +
    (extra ? ` ${extra}` : "") +
    (isActive ? " on" : "") +
    (dragTabKey === tabKey ? " dragging" : "") +
    (dropMark?.key === tabKey ? ` drop-${dropMark.side}` : "");

  // Dropping on tab-bar whitespace, including the action area, moves the tab to the end.
  const lastTabKey = orderedKeys[orderedKeys.length - 1];
  const onBarDragOver = (e: React.DragEvent) => {
    if (!isTabDrag(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!lastTabKey || lastTabKey === dragTabKey) return setDropMark(null);
    setDropMark((m) => (m?.key === lastTabKey && m.side === "after" ? m : { key: lastTabKey, side: "after" }));
  };
  const onBarDrop = (e: React.DragEvent) => {
    if (!isTabDrag(e)) return;
    e.preventDefault();
    const from = e.dataTransfer.getData(TAB_DRAG_MIME);
    if (from && lastTabKey) reorderUnifiedTab(from, lastTabKey, "after");
    clearDrag();
  };

  const openTabMenu = (e: React.MouseEvent, tabKey: string) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, tabKey });
  };

  // Tab armed by a middle-button press, cleared once the pointer leaves the bar so a press that started
  // outside, or one the user dragged away from, cannot close anything.
  const midPressTabKey = useRef<string | null>(null);

  /** Middle-click closes a tab, matching browser tab strips, and is attached to every tab root.
   * Pressing does not close: the button must go down and come back up on the same tab, so dragging off
   * before release cancels. The press is also swallowed because the middle button carries platform defaults
   * we never want here — autoscroll on Chromium, primary-selection paste on WebKitGTK, which would otherwise
   * drop text into the scratch-terminal rename field. Down/up rather than auxclick: WKWebView gained that
   * event only in a later Safari than the macOS floor Tauri builds against. */
  const middleCloseProps = (tabKey: string) => ({
    onMouseDown: (e: React.MouseEvent) => {
      if (e.button !== 1) return;
      e.preventDefault();
      midPressTabKey.current = tabKey;
    },
    onMouseUp: (e: React.MouseEvent) => {
      if (e.button !== 1) return;
      const armed = midPressTabKey.current === tabKey;
      midPressTabKey.current = null;
      const parsed = parseTabKey(tabKey);
      // An in-place rename keeps the tab open; the press existed only to swallow the paste.
      if (!armed || (parsed?.kind === "open" && renamingTabId === parsed.id)) return;
      closeTabByKey(tabKey);
    },
  });

  // Frontend tooltip text/screen coordinates; null hides it and showTimer controls its early delay.
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const showTimer = useRef<number | null>(null);
  // Triggering tab node used by global dismissal to test current pointer bounds.
  const tipTabEl = useRef<HTMLElement | null>(null);

  const onTabEnter = (e: React.MouseEvent<HTMLElement>, text: string) => {
    if (!text) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    // Anchor below the tab and reserve room for the 360px maximum width.
    const x = Math.max(8, Math.min(rect.left, window.innerWidth - 372));
    const y = rect.bottom + 4;
    if (showTimer.current != null) window.clearTimeout(showTimer.current);
    showTimer.current = window.setTimeout(() => {
      tipTabEl.current = el;
      setTip({ text, x, y });
    }, TIP_SHOW_DELAY);
  };
  const onTabLeave = () => {
    if (showTimer.current != null) {
      window.clearTimeout(showTimer.current);
      showTimer.current = null;
    }
    setTip(null);
  };

  // Global tooltip dismissal independent of unreliable mouseleave during tab reflow.
  useEffect(() => {
    if (!tip) return;
    const dismiss = () => setTip(null);
    // 1. Dismiss when global pointer movement leaves the trigger's current rectangle.
    const onMove = (ev: MouseEvent) => {
      const el = tipTabEl.current;
      if (!el) return dismiss();
      const r = el.getBoundingClientRect();
      const out =
        ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom;
      if (out) dismiss();
    };
    // 2. Any captured scroll may move tabs beneath a stationary pointer, so dismiss immediately.
    // 3. Window blur yields to another app or native tooltip. 4. Enforce TIP_MAX_VISIBLE as a safety cap.
    const safety = window.setTimeout(dismiss, TIP_MAX_VISIBLE);
    window.addEventListener("mousemove", onMove, true);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("blur", dismiss);
    return () => {
      window.clearTimeout(safety);
      window.removeEventListener("mousemove", onMove, true);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("blur", dismiss);
    };
  }, [tip]);

  // Clear any pending early-tooltip timer on unmount.
  useEffect(
    () => () => {
      if (showTimer.current != null) window.clearTimeout(showTimer.current);
    },
    [],
  );

  // Session tooltip breadcrumb: project, group chain, parent-session chain, and session name.
  const sessionPathTitle = (session: Session): string => {
    const parts: string[] = [session.name];
    // Walk spawned parent sessions upward, using seen to guard against cycles.
    const seen = new Set<string>([session.id]);
    let cur = session;
    while (cur.parentSessionId && !seen.has(cur.parentSessionId)) {
      const parent =
        sessions.find((s) => s.id === cur.parentSessionId) ??
        ephemeralSessions[cur.parentSessionId];
      if (!parent) break;
      seen.add(parent.id);
      parts.unshift(parent.name);
      cur = parent;
    }
    // Walk the top-level session's group chain back to the project root.
    let gid = cur.groupId ?? null;
    while (gid && !seen.has(gid)) {
      seen.add(gid);
      const g = groups.find((x) => x.id === gid);
      if (!g) break;
      parts.unshift(g.name);
      gid = g.parentGroupId ?? null;
    }
    const project = projects.find((p) => p.id === session.projectId);
    if (project) parts.unshift(project.name);
    return parts.join(" › ");
  };

  const activePluginTab = pluginTabs.find((entry) => entry.tab.active);
  const activeVisualKey = activeTabId
    ? openTabKey(activeTabId)
    : activePluginTab
      ? pluginTabKey(activePluginTab.pluginId, activePluginTab.tab.id)
      : null;
  useEffect(() => {
    if (activeVisualKey) {
      tabRefs.current[activeVisualKey]?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
  }, [activeVisualKey]);

  // Tab creation, closure, or activation can reflow tabs without pointer movement or scrolling. Clear any
  // tooltip and pending timer when the tab set or active tab changes.
  useEffect(() => {
    if (showTimer.current != null) {
      window.clearTimeout(showTimer.current);
      showTimer.current = null;
    }
    setTip(null);
  }, [openTabs, pluginTabs, activeTabId, activeVisualKey]);

  const syncScrollMetrics = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const overflow = scrollWidth - clientWidth;
    if (overflow <= 1 || clientWidth <= 0) {
      setScrollUi((prev) =>
        !prev.canLeft && !prev.canRight && !prev.thumb
          ? prev
          : { canLeft: false, canRight: false, thumb: null },
      );
      return;
    }
    const canLeft = scrollLeft > 1;
    const canRight = scrollLeft < overflow - 1;
    const width = Math.min(clientWidth, Math.max(28, (clientWidth / scrollWidth) * clientWidth));
    const maxLeft = Math.max(0, clientWidth - width);
    const left = Math.max(0, Math.min(maxLeft, (scrollLeft / overflow) * maxLeft));
    setScrollUi((prev) => {
      if (
        prev.canLeft === canLeft &&
        prev.canRight === canRight &&
        prev.thumb &&
        Math.abs(prev.thumb.left - left) < 0.5 &&
        Math.abs(prev.thumb.width - width) < 0.5
      ) {
        return prev;
      }
      return { canLeft, canRight, thumb: { left, width } };
    });
  }, []);

  const onStripScroll = () => {
    syncScrollMetrics();
    setScrolling(true);
    if (scrollIdleTimer.current != null) window.clearTimeout(scrollIdleTimer.current);
    scrollIdleTimer.current = window.setTimeout(() => {
      scrollIdleTimer.current = null;
      setScrolling(false);
    }, 900);
  };

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || el.scrollWidth <= el.clientWidth + 1) return;
      // Map vertical mouse-wheel movement to horizontal scrolling while leaving native trackpad
      // horizontal gestures untouched.
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      const step =
        e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * el.clientWidth : e.deltaY;
      el.scrollLeft += step;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(syncScrollMetrics);
    };
    syncScrollMetrics();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    ro?.observe(el);
    const mo = typeof MutationObserver !== "undefined" ? new MutationObserver(schedule) : null;
    mo?.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      ro?.disconnect();
      mo?.disconnect();
      cancelAnimationFrame(raf);
      if (scrollIdleTimer.current != null) {
        window.clearTimeout(scrollIdleTimer.current);
        scrollIdleTimer.current = null;
      }
      stopThumbDragRef.current?.();
    };
  }, [syncScrollMetrics]);

  const onTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const el = stripRef.current;
    const track = trackRef.current;
    const thumb = scrollUi.thumb;
    if (!el || !track || !thumb) return;
    const overflow = el.scrollWidth - el.clientWidth;
    if (overflow <= 0) return;
    const rect = track.getBoundingClientRect();
    const maxLeft = Math.max(1, rect.width - thumb.width);
    const targetLeft = Math.max(0, Math.min(maxLeft, e.clientX - rect.left - thumb.width / 2));
    el.scrollLeft = (targetLeft / maxLeft) * overflow;
  };

  const onThumbMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = stripRef.current;
    const track = trackRef.current;
    const thumb = scrollUi.thumb;
    if (!el || !track || !thumb) return;
    stopThumbDragRef.current?.();
    setThumbDragging(true);
    const rect = track.getBoundingClientRect();
    const grabOffset = e.clientX - rect.left - thumb.left;
    const maxLeft = Math.max(1, rect.width - thumb.width);
    const onMove = (me: MouseEvent) => {
      const overflow = el.scrollWidth - el.clientWidth;
      if (overflow <= 0) return;
      const nextLeft = Math.max(0, Math.min(maxLeft, me.clientX - rect.left - grabOffset));
      el.scrollLeft = (nextLeft / maxLeft) * overflow;
    };
    const onUp = () => {
      setThumbDragging(false);
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      stopThumbDragRef.current = null;
    };
    stopThumbDragRef.current = onUp;
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  };

  const stripWrapClass =
    "tabbar-strip-wrap" +
    (scrollUi.canLeft ? " fade-left" : "") +
    (scrollUi.canRight ? " fade-right" : "") +
    (scrolling ? " scrolling" : "") +
    (thumbDragging ? " thumb-dragging" : "");

  // Unified descriptors for the open-tabs dropdown, matching the visible tab bar order.
  // Built lazily only while the popover is open so normal tab-bar renders do zero extra work.
  interface OpenTabItem {
    key: string;
    label: string;
    subtitle?: string;
    active: boolean;
    icon: ReactNode;
    trailing?: ReactNode;
    onActivate: () => void;
    onClose: () => void;
  }
  const hasAnyOpenTab =
    orderedKeys.length > 0 || extraMemoryTab !== null || extraSchedulerTab !== null || extraPluginTab !== null;
  const overlayTabActive = Boolean(extraMemoryTab?.active || extraSchedulerTab?.active || extraPluginTab?.active);

  const buildOpenTabItems = (): OpenTabItem[] => {
    const items: OpenTabItem[] = [];
    for (const tabKey of orderedKeys) {
      const parsed = parseTabKey(tabKey);
      if (!parsed) continue;
      if (parsed.kind === "plugin") {
        const entry = pluginTabsByKey.get(tabKey);
        if (!entry) continue;
        const { pluginId, tab } = entry;
        const pluginMeta = plugins.find((p) => p.id === pluginId) ?? null;
        items.push({
          key: tabKey,
          label: tab.label,
          subtitle: tab.tooltip && tab.tooltip !== tab.label ? tab.tooltip : undefined,
          active: tab.active,
          icon:
            tab.icon === "folder" ? (
              <Icons.folder size={16} />
            ) : tab.icon === "trash" ? (
              <Icons.trash size={16} />
            ) : (
              <PluginIcon plugin={pluginMeta} size={15} />
            ),
          onActivate: () => tab.onActivate(),
          onClose: () => tab.onClose(),
        });
        continue;
      }
      const tabId = parsed.id;
      const isRegularActive = !overlayTabActive && tabId === activeTabId;
      const doc = docTabs[tabId];
      if (doc) {
        const label = doc.changes ? `${changesTitle(t, doc.changes)} · ${doc.title}` : doc.title;
        items.push({
          key: tabKey,
          label,
          subtitle: doc.path && doc.path !== label ? doc.path : undefined,
          active: isRegularActive,
          icon:
            doc.kind === "image" ? (
              <Icons.image size={15} />
            ) : doc.kind === "media" ? (
              mediaKindOf(doc.path) === "audio" ? <Icons.music size={15} /> : <Icons.video size={15} />
            ) : doc.kind === "pdf" ? (
              <Icons.docLines size={15} />
            ) : doc.kind === "artifact" ? (
              <Icons.appWindow size={15} />
            ) : doc.kind === "diff" || doc.kind === "changes" ? (
              <Icons.git size={15} />
            ) : (
              <Icons.file size={15} />
            ),
          trailing: doc.dirty ? (
            <span
              title={t("tab.unsavedDot")}
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "var(--accent)",
                flex: "none",
              }}
            />
          ) : undefined,
          onActivate: () => setActiveTab(tabId),
          onClose: () => requestCloseDocTab(tabId),
        });
        continue;
      }
      const browser = browserTabs[tabId];
      if (browser) {
        const label = browser.title || (browser.url === "about:blank" ? t("tab.newBrowserTab") : browser.url);
        items.push({
          key: tabKey,
          label,
          subtitle: browser.url && browser.url !== "about:blank" && browser.url !== label ? browser.url : undefined,
          active: isRegularActive,
          icon: <Icons.globe size={15} />,
          onActivate: () => setActiveTab(tabId),
          onClose: () => closeTab(tabId),
        });
        continue;
      }
      const task = taskTabs[tabId];
      if (task) {
        const TaskIcon = taskIcon(task.taskType);
        items.push({
          key: tabKey,
          label: task.title,
          active: isRegularActive,
          icon: <TaskIcon size={15} />,
          onActivate: () => {
            setActiveTab(tabId);
            const href = taskUrl(task.sessionId, task.taskId);
            if (href !== window.location.href) memoryNavigate(href);
          },
          onClose: () => closeTab(tabId),
        });
        continue;
      }
      const draft = newSessionTabs[tabId];
      if (draft) {
        items.push({
          key: tabKey,
          label: t("tree.newSession"),
          active: isRegularActive,
          icon: <Icons.plus size={15} />,
          onActivate: () => setActiveTab(tabId),
          onClose: () => closeTab(tabId),
        });
        continue;
      }
      const session = sessions.find((s) => s.id === tabId) ?? ephemeralSessions[tabId];
      if (!session) continue;
      const pathTitle = sessionPathTitle(session);
      items.push({
        key: tabKey,
        label: session.name,
        subtitle: pathTitle !== session.name ? pathTitle : undefined,
        active: isRegularActive,
        icon: (
          <SessionKindIcon
            session={session}
            size={15}
            rootPath={projects.find((pr) => pr.id === session.projectId)?.rootPath ?? null}
          />
        ),
        trailing: <SessionTabStatus tabId={tabId} />,
        onActivate: () => setActiveTab(tabId),
        onClose: () => closeTab(tabId),
      });
    }
    if (!isShareSurface && extraMemoryTab) {
      items.push({
        key: "memory:open",
        label: extraMemoryTab.label,
        active: extraMemoryTab.active,
        icon: extraMemoryTab.archive ? <Icons.archive size={15} /> : <MemoryIcon size={15} />,
        onActivate: () => extraMemoryTab.activate(),
        onClose: () => extraMemoryTab.close(),
      });
    }
    if (!isShareSurface && extraSchedulerTab) {
      items.push({
        key: "scheduler:open",
        label: extraSchedulerTab.label,
        active: extraSchedulerTab.active,
        icon: <Icons.clock size={15} />,
        onActivate: () => extraSchedulerTab.activate(),
        onClose: () => extraSchedulerTab.close(),
      });
    }
    if (!isShareSurface && extraPluginTab) {
      items.push({
        key: "plugin:open",
        label: extraPluginTab.label,
        active: extraPluginTab.active,
        icon: <PluginIcon plugin={extraPluginTab.plugin} size={15} />,
        onActivate: () => extraPluginTab.activate(),
        onClose: () => extraPluginTab.close(),
      });
    }
    return items;
  };

  const openTabItems = tabListOpen ? buildOpenTabItems() : [];

  const normalizedTabFilter = tabFilter.trim().toLowerCase();
  const filteredTabItems = normalizedTabFilter
    ? openTabItems.filter(
        (item) =>
          item.label.toLowerCase().includes(normalizedTabFilter) ||
          (item.subtitle?.toLowerCase().includes(normalizedTabFilter) ?? false),
      )
    : openTabItems;
  const clampedTabListIdx =
    filteredTabItems.length > 0 ? Math.min(tabListIdx, filteredTabItems.length - 1) : 0;

  const activateFromDropdown = (item: OpenTabItem) => {
    setTabListOpen(false);
    setTabFilter("");
    item.onActivate();
    const el = tabRefs.current[item.key];
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  return (
    <div
      className="tabbar"
      onDragOver={onBarDragOver}
      onDrop={onBarDrop}
      onMouseLeave={() => { midPressTabKey.current = null; }}
    >
      <div className={stripWrapClass}>
        <div
          ref={stripRef}
          className="tabbar-strip"
          onScroll={onStripScroll}
        >
      {orderedKeys.map((tabKey) => {
        const parsed = parseTabKey(tabKey);
        if (!parsed) return null;
        if (parsed.kind === "plugin") {
          const entry = pluginTabsByKey.get(tabKey);
          if (!entry) return null;
          const { pluginId, tab } = entry;
          const pluginMeta = plugins.find((p) => p.id === pluginId) ?? null;
          const tipText = tab.tooltip || tab.label;
          return (
            <div
              key={tabKey}
              ref={(el) => { tabRefs.current[tabKey] = el; }}
              className={tabClass(tabKey, tab.active, "memory-open-tab")}
              title={tipText}
              onContextMenu={(e) => openTabMenu(e, tabKey)}
              onMouseEnter={(e) => onTabEnter(e, tipText)}
              onMouseLeave={onTabLeave}
              {...dragProps(tabKey)}
              {...middleCloseProps(tabKey)}
            >
              <a
                className="memory-tab-link"
                draggable={false}
                href={tab.href}
                aria-current={tab.active ? "page" : undefined}
                onClick={(event) => {
                  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  tab.onActivate();
                }}
              >
                {tab.icon === "folder" ? (
                  <Icons.folder size={17} />
                ) : tab.icon === "trash" ? (
                  <Icons.trash size={16} />
                ) : (
                  <PluginIcon plugin={pluginMeta} size={15} />
                )}
                <span className="tnm">{tab.label}</span>
              </a>
              <button
                type="button"
                className="x"
                title={t("common.close")}
                aria-label={t("common.close")}
                onClick={(e) => {
                  e.stopPropagation();
                  tab.onClose();
                }}
              >
                <Icons.x size={14} />
              </button>
            </div>
          );
        }
        const tabId = parsed.id;
        // Document tab: file icon, filename, dirty marker, and close action.
        const doc = docTabs[tabId];
        if (doc) {
          const isActive = tabId === activeTabId;
          return (
            <div
              key={tabKey}
              ref={(el) => { tabRefs.current[tabKey] = el; }}
              className={tabClass(tabKey, isActive)}
              title={doc.path}
              onClick={() => setActiveTab(tabId)}
              onContextMenu={(e) => openTabMenu(e, tabKey)}
              onMouseEnter={(e) => onTabEnter(e, doc.path)}
              onMouseLeave={onTabLeave}
              {...dragProps(tabKey)}
              {...middleCloseProps(tabKey)}
            >
              <span style={{ color: "var(--text-dim)", display: "grid", flex: "none" }}>
                {doc.kind === "image" ? <Icons.image size={15} />
                  : doc.kind === "media" ? (mediaKindOf(doc.path) === "audio" ? <Icons.music size={15} /> : <Icons.video size={15} />)
                  : doc.kind === "pdf" ? <Icons.docLines size={15} />
                  : doc.kind === "artifact" ? <Icons.appWindow size={15} />
                  : doc.kind === "diff" || doc.kind === "changes" ? <Icons.git size={15} /> : <Icons.file size={15} />}
              </span>
              <span className="tnm">
                {doc.changes ? `${changesTitle(t, doc.changes)} · ${doc.title}` : doc.title}
              </span>
              {doc.dirty && (
                <span
                  title={t("tab.unsavedDot")}
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "var(--accent)",
                    flex: "none",
                  }}
                />
              )}
              <span
                className="x"
                onClick={(e) => {
                  e.stopPropagation();
                  // Route through dirty confirmation rather than closing directly.
                  requestCloseDocTab(tabId);
                }}
              >
                <Icons.x size={14} />
              </span>
            </div>
          );
        }
        // Built-in browser tab: globe, host or blank-page placeholder, and close action.
        const browser = browserTabs[tabId];
        if (browser) {
          const isActive = tabId === activeTabId;
          const label = browser.title || (browser.url === "about:blank" ? t("tab.newBrowserTab") : browser.url);
          return (
            <div
              key={tabKey}
              ref={(el) => { tabRefs.current[tabKey] = el; }}
              className={tabClass(tabKey, isActive)}
              title={browser.url}
              onClick={() => setActiveTab(tabId)}
              onContextMenu={(e) => openTabMenu(e, tabKey)}
              onMouseEnter={(e) => onTabEnter(e, browser.url)}
              onMouseLeave={onTabLeave}
              {...dragProps(tabKey)}
              {...middleCloseProps(tabKey)}
            >
              <span style={{ color: "var(--text-dim)", display: "grid", flex: "none" }}>
                <Icons.globe size={15} />
              </span>
              <span className="tnm">{label}</span>
              {browser.loading && (
                <span
                  title={t("browser.loading")}
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: "var(--text-dim)",
                    flex: "none",
                  }}
                />
              )}
              <span
                className="x"
                onClick={(e) => {
                  e.stopPropagation();
                  // Web pages have no unsaved guard; close directly and destroy the child WebView.
                  closeTab(tabId);
                }}
              >
                <Icons.x size={14} />
              </span>
            </div>
          );
        }
        // Background-task tab: an icon for the task kind, the task's description, and a close action.
        const task = taskTabs[tabId];
        if (task) {
          const isActive = tabId === activeTabId;
          const TaskIcon = taskIcon(task.taskType);
          return (
            <div
              key={tabKey}
              ref={(el) => { tabRefs.current[tabKey] = el; }}
              className={tabClass(tabKey, isActive)}
              title={t("chat.tasks.tabTooltip")}
              onClick={() => setActiveTab(tabId)}
              onContextMenu={(e) => openTabMenu(e, tabKey)}
              onMouseEnter={(e) => onTabEnter(e, task.title)}
              onMouseLeave={onTabLeave}
              {...dragProps(tabKey)}
              {...middleCloseProps(tabKey)}
            >
              <a href={taskUrl(task.sessionId, task.taskId)} className="sv-task-tab-link" onClick={(event) => {
                event.stopPropagation();
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                setActiveTab(tabId);
                const href = taskUrl(task.sessionId, task.taskId);
                if (href !== window.location.href) memoryNavigate(href);
              }}>
              <span style={{ color: "var(--text-dim)", display: "grid", flex: "none" }}>
                <TaskIcon size={15} />
              </span>
              <span className="tnm">{task.title}</span>
              </a>
              <span
                className="x"
                onClick={(e) => {
                  e.stopPropagation();
                  // The tab only shows what the agent reports; nothing to confirm.
                  closeTab(tabId);
                }}
              >
                <Icons.x size={14} />
              </span>
            </div>
          );
        }
        // New Session tab: nothing is created until the form is submitted, so closing needs no confirmation.
        const draft = newSessionTabs[tabId];
        if (draft) {
          const isActive = tabId === activeTabId;
          const title = t("tree.newSession");
          return (
            <div
              key={tabKey}
              ref={(el) => { tabRefs.current[tabKey] = el; }}
              className={tabClass(tabKey, isActive)}
              onClick={() => setActiveTab(tabId)}
              onContextMenu={(e) => openTabMenu(e, tabKey)}
              onMouseEnter={(e) => onTabEnter(e, title)}
              onMouseLeave={onTabLeave}
              {...dragProps(tabKey)}
              {...middleCloseProps(tabKey)}
            >
              <a href={newSessionUrl(draft)} className="sv-task-tab-link" onClick={(event) => {
                event.stopPropagation();
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                setActiveTab(tabId);
              }}>
              <span style={{ color: "var(--text-dim)", display: "grid", flex: "none" }}>
                <Icons.plus size={15} />
              </span>
              <span className="tnm">{title}</span>
              </a>
              <span
                className="x"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tabId);
                }}
              >
                <Icons.x size={14} />
              </span>
            </div>
          );
        }
        const session = sessions.find((s) => s.id === tabId) ?? ephemeralSessions[tabId];
        if (!session) return null;
        const isAgent = session.kind !== "terminal";
        const isActive = tabId === activeTabId;
        // SessionTabStatus owns status/unread subscriptions. Compute one breadcrumb for both tooltip paths.
        const pathTitle = sessionPathTitle(session);
        return (
          <div
            key={tabKey}
            ref={(el) => { tabRefs.current[tabKey] = el; }}
            className={tabClass(tabKey, isActive)}
            data-tab-color={session.tabColor || undefined}
            title={pathTitle}
            onClick={() => setActiveTab(tabId)}
            onContextMenu={(e) => openTabMenu(e, tabKey)}
            onMouseEnter={(e) => onTabEnter(e, pathTitle)}
            onMouseLeave={onTabLeave}
            {...dragProps(tabKey)}
            {...middleCloseProps(tabKey)}
          >
            <span
              style={{
                color: isAgent ? "var(--text-secondary)" : "var(--text-dim)",
                display: "grid",
                flex: "none",
                position: "relative",
              }}
            >
              <SessionKindIcon
                session={session}
                size={15}
                rootPath={projects.find((pr) => pr.id === session.projectId)?.rootPath ?? null}
              />
            </span>
            {renamingTabId === tabId ? (
              <input
                ref={ctrlCharGuard}
                className="rename-input"
                autoFocus
                value={renameVal}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setRenameVal(stripControlChars(e.target.value))}
                onKeyDown={(e) => {
                  if (isImeComposing(e)) return;
                  if (e.key === "Enter") commitTabRename();
                  if (e.key === "Escape") setRenamingTabId(null);
                }}
                onBlur={commitTabRename}
              />
            ) : (
              <span className="tnm">{session.name}</span>
            )}
            <SessionTabStatus tabId={tabId} />
            <span
              className="x"
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tabId);
              }}
            >
              <Icons.x size={14} />
            </span>
          </div>
        );
      })}
      <MemoryTab
        otherTabCount={orderedKeys.length + (extraSchedulerTab ? 1 : 0) + (extraPluginTab ? 1 : 0)}
        onCloseOthers={() => {
          for (const key of orderedKeys) closeTabByKey(key);
          extraSchedulerTab?.close();
          extraPluginTab?.close();
        }}
        onTabChange={setExtraMemoryTab}
        tabRef={(el) => { tabRefs.current["memory:open"] = el; }}
      />
      <SchedulerTab
        otherTabCount={orderedKeys.length + (extraMemoryTab ? 1 : 0) + (extraPluginTab ? 1 : 0)}
        onCloseOthers={() => {
          for (const key of orderedKeys) closeTabByKey(key);
          extraMemoryTab?.close();
          extraPluginTab?.close();
        }}
        onTabChange={setExtraSchedulerTab}
        tabRef={(el) => { tabRefs.current["scheduler:open"] = el; }}
      />
      <PluginTab
        otherTabCount={orderedKeys.length + (extraMemoryTab ? 1 : 0) + (extraSchedulerTab ? 1 : 0)}
        onCloseOthers={() => {
          for (const key of orderedKeys) closeTabByKey(key);
          extraMemoryTab?.close();
          extraSchedulerTab?.close();
        }}
        onTabChange={setExtraPluginTab}
        tabRef={(el) => { tabRefs.current["plugin:open"] = el; }}
      />
      {!isShareSurface && (activePluginRuntime?.registration?.onNewTab ? (
        <button
          type="button"
          className="tab-add"
          title={t("explorer.newTab")}
          aria-label={t("explorer.newTab")}
          onClick={() => activePluginRuntime.registration?.onNewTab?.()}
        >
          <Icons.plus size={16} />
        </button>
      ) : (
        <button className="tab-add" title={t("tab.newTerminal")} onClick={() => newScratchTab()}>
          <Icons.plus size={16} />
        </button>
      ))}
        </div>
        {scrollUi.thumb && (
          <div
            ref={trackRef}
            className="tabbar-scrollbar"
            data-tabbar-scrollbar
            onClick={onTrackClick}
          >
            <div
              className="tabbar-scrollbar-thumb"
              style={{
                width: scrollUi.thumb.width,
                transform: `translateX(${scrollUi.thumb.left}px)`,
              }}
              onMouseDown={onThumbMouseDown}
            />
          </div>
        )}
      </div>
      {/* Permanent entries on the right, separated from the scrollable strip: open-tabs dropdown plus create actions. */}
      {(!isShareSurface || hasAnyOpenTab) && <div className="tabbar-actions">
        {hasAnyOpenTab && (
          <Popover
            open={tabListOpen}
            onOpenChange={(next) => {
              setTabListOpen(next);
              if (next) {
                const items = buildOpenTabItems();
                const activeIdx = items.findIndex((item) => item.active);
                setTabListIdx(activeIdx >= 0 ? activeIdx : 0);
              } else {
                setTabFilter("");
              }
            }}
          >
            <PopoverTrigger asChild>
              <button
                type="button"
                className={"tab-add" + (tabListOpen ? " on" : "")}
                title={t("tab.listTabs")}
                aria-label={t("tab.listTabs")}
                data-tabbar-list-trigger
              >
                <Icons.chevDown size={16} />
              </button>
            </PopoverTrigger>
            <PopoverContent
              side="bottom"
              align="end"
              sideOffset={4}
              collisionPadding={8}
              className="w-[320px] max-w-[90vw] overflow-hidden p-0"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="border-b border-border p-1.5">
                <input
                  type="text"
                  autoFocus
                  className="vlx-input h-7 w-full px-2 text-ui-xs"
                  placeholder={t("tab.filterPlaceholder")}
                  aria-label={t("tab.filterPlaceholder")}
                  value={tabFilter}
                  onChange={(e) => {
                    setTabFilter(e.target.value);
                    setTabListIdx(0);
                  }}
                  onKeyDown={(e) => {
                    if (isImeComposing(e)) return;
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      if (filteredTabItems.length > 0) {
                        setTabListIdx((i) => (i + 1) % filteredTabItems.length);
                      }
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      if (filteredTabItems.length > 0) {
                        setTabListIdx((i) => (i - 1 + filteredTabItems.length) % filteredTabItems.length);
                      }
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      const chosen = filteredTabItems[clampedTabListIdx];
                      if (chosen) activateFromDropdown(chosen);
                    }
                  }}
                />
              </div>
              <div
                className="flex max-h-[360px] flex-col gap-0.5 overflow-y-auto p-1"
                role="listbox"
                aria-label={t("tab.listTabs")}
              >
                {filteredTabItems.length === 0 ? (
                  <div className="px-3 py-4 text-center text-ui-xs text-muted-foreground">
                    {t("tab.noMatchingTabs")}
                  </div>
                ) : (
                  filteredTabItems.map((item, idx) => {
                    const highlighted = idx === clampedTabListIdx;
                    return (
                      <div
                        key={item.key}
                        role="option"
                        aria-selected={item.active}
                        title={item.subtitle || item.label}
                        className={
                          "relative flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-ui-sm text-popover-foreground transition-colors " +
                          (highlighted ? "bg-accent" : "hover:bg-accent/70")
                        }
                        onMouseEnter={() => setTabListIdx(idx)}
                        onClick={() => activateFromDropdown(item)}
                      >
                        {item.active && (
                          <span
                            className="pointer-events-none absolute bottom-1.5 left-0 top-1.5 w-[2px] bg-[var(--accent)]"
                            aria-hidden="true"
                          />
                        )}
                        <span className="grid flex-none text-[var(--text-dim)]">{item.icon}</span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className={"truncate" + (item.active ? " font-medium" : "")}>{item.label}</span>
                          {item.subtitle && (
                            <span className="truncate text-ui-2xs text-muted-foreground">{item.subtitle}</span>
                          )}
                        </span>
                        {item.trailing}
                        {!isShareSurface && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            title={t("common.close")}
                            aria-label={t("common.close")}
                            className="flex-none text-muted-foreground"
                            onClick={(e) => {
                              e.stopPropagation();
                              item.onClose();
                            }}
                          >
                            <Icons.x size={14} />
                          </Button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </PopoverContent>
          </Popover>
        )}
        {!isShareSurface && <>
        {/* New Session tab for the current location: beside the active session, else the selected project or group. */}
        <button className="tab-add" title={t("tree.newSession")} aria-label={t("tree.newSession")} onClick={openNewSessionHere}>
          <Icons.sparkle size={16} />
        </button>
        <button className="tab-add" title={t("tab.newTerminal")} onClick={() => newScratchTab()}>
          <Icons.terminal size={16} />
        </button>
        {/* New document, available in every shell. The desktop uses the native Save As dialog to write
            the file; a plain browser or remote window has no native dialog, so saving a draft opens the
            server-side path picker instead (store.promptSaveAs → SaveAsModal); see DocView.save. */}
        <button className="tab-add" title={t("tab.newDocument")} onClick={newDocTab}>
          <Icons.filePlus size={16} />
        </button>
        {(isTauri || env.isElectron) && (
          <button
            className="tab-add"
            title={labelWithCombo(t("titlebar.browser"), "newBrowserTab", shortcutOverrides)}
            onClick={() => useTermStore.getState().openBrowserTab()}
          >
            <Icons.compass size={16} />
          </button>
        )}
        </>}
      </div>}
      {tip && (
        // Early tooltip uses fixed positioning, ignores pointer events, and uses theme raised-panel color.
        <div
          style={{
            position: "fixed",
            left: tip.x,
            top: tip.y,
            zIndex: 9999,
            maxWidth: 360,
            padding: "6px 10px",
            borderRadius: 6,
            background: "var(--bg-2)",
            color: "var(--text)",
            border: "1px solid var(--border)",
            boxShadow: "0 6px 20px rgba(0,0,0,0.35)",
            fontSize: "var(--ui-fs-sm)",
            lineHeight: 1.5,
            wordBreak: "break-word",
            pointerEvents: "none",
          }}
        >
          {tip.text}
        </div>
      )}
      {menu &&
        (() => {
          const tabKey = menu.tabKey;
          const parsed = parseTabKey(tabKey);
          if (!parsed) return null;
          const idx = orderedKeys.indexOf(tabKey);
          // Close actions shared by every tab in the unified strip.
          const closeItems: MenuItem[] = [
            { label: t("doc.closeTab"), onClick: () => closeTabByKey(tabKey) },
            {
              label: t("tab.closeOthers"),
              disabled: orderedKeys.length <= 1,
              onClick: () => {
                for (const key of orderedKeys) if (key !== tabKey) closeTabByKey(key);
              },
            },
            {
              label: t("tab.closeRight"),
              disabled: idx < 0 || idx === orderedKeys.length - 1,
              onClick: () => {
                for (const key of orderedKeys.slice(idx + 1)) closeTabByKey(key);
              },
            },
            {
              label: t("tab.closeAll"),
              onClick: () => {
                for (const key of orderedKeys) closeTabByKey(key);
              },
            },
          ];

          if (parsed.kind === "plugin") {
            const hosted = pluginTabsByKey.get(tabKey);
            if (!hosted) return null;
            const customItems = hosted.tab.contextMenu ?? [];
            const items: MenuItem[] = [
              ...customItems,
              ...(customItems.length > 0 ? [{ label: "", separator: true }] : []),
              ...closeItems,
            ];
            return <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />;
          }

          const tabId = parsed.id;
          let items: MenuItem[];
          if (docTabs[tabId]) {
            // Draft documents add Save to Disk; persisted documents add Refresh. Both offer Markdown PDF
            // export and common close actions.
            const doc = docTabs[tabId];
            const scratchNode: TreeNodeRef = {
              kind: "session",
              id: tabId,
              name: doc?.title ?? "",
              projectId: "",
              groupId: null,
            };
            const headItems: MenuItem[] = doc.kind === "plan" ? [] : doc?.isNew
              ? buildScratchItems(scratchNode, { variant: "doc", showOpen: false, omitClose: true })
              : [{ label: t("tab.refreshFile"), onClick: () => refreshDocTab(tabId) }];
            const mdItems: MenuItem[] =
              doc?.kind === "markdown"
                ? [
                    {
                      label: t("doc.exportPdf"),
                      onClick: () =>
                        window.dispatchEvent(
                          new CustomEvent(DOC_EXPORT_PDF_EVENT, { detail: tabId }),
                        ),
                    },
                  ]
                : [];
            items = [...headItems, ...mdItems, ...(headItems.length || mdItems.length ? [{ label: "", separator: true }] : []), ...closeItems];
          } else if (taskTabs[tabId] || newSessionTabs[tabId]) {
            // A task or New Session tab has no session, file or node behind it: close actions only.
            items = closeItems;
          } else {
            // Persisted sessions receive full operations; draft terminals/browsers receive temporary actions
            // such as conversion; other browser tabs retain only close actions.
            const rec = sessions.find((s) => s.id === tabId);
            const ephRec = ephemeralSessions[tabId];
            const browserDraft = tabId.startsWith("browser-") ? browserTabs[tabId] : undefined;
            if (rec) {
              const node: TreeNodeRef = {
                kind: "session",
                id: rec.id,
                name: rec.name,
                projectId: rec.projectId,
                groupId: rec.groupId ?? null,
              };
              // Omit onRename because tabs use Edit rather than inline renaming. Move to Background is a
              // tab-level alternative to close that keeps the pane tree alive, available only to session tabs.
              items = [
                ...closeItems,
                { label: "", separator: true },
                { label: t("tab.sendToBackground"), onClick: () => moveTabToBackground(tabId) },
                { label: "", separator: true },
                ...buildSessionItems(node),
              ];
            } else if (ephRec || browserDraft) {
              const node: TreeNodeRef = {
                kind: "session",
                id: tabId,
                name: ephRec ? ephRec.name : browserDraft!.title,
                projectId: ephRec?.projectId ?? "",
                groupId: ephRec?.groupId ?? null,
              };
              // Common close actions already exist, so add only conversion and information to temporary menus.
              items = [
                ...closeItems,
                { label: "", separator: true },
                ...buildScratchItems(node, {
                  variant: ephRec ? "terminal" : "browser",
                  showOpen: false,
                  omitClose: true,
                  onRename: ephRec ? () => startTabRename(ephRec) : undefined,
                }),
              ];
            } else {
              // Ephemeral terminals add Shell quick switching; nonterminal tabs receive an empty list.
              const shellItems = shellSwitchItems(tabId);
              items = shellItems.length
                ? [...closeItems, { label: "", separator: true }, ...shellItems]
                : closeItems;
            }
          }
          return <ContextMenu x={menu.x} y={menu.y} items={items} onClose={() => setMenu(null)} />;
        })()}
      {dialogs}
    </div>
  );
}
