//! Global keyboard shortcuts.
//! - Cmd/Ctrl+1–9 focuses the numbered open tab and is fixed to tab positions.
//! - Cmd/Ctrl+Tab cycles open tabs (Shift reverses) and is fixed because shortcutRegistry combos
//!   encode only single letters, so Tab is not expressible as a remappable ShortcutAction.
//! - Cmd/Ctrl++/-/0 changes or resets terminal font size and is fixed to those semantics.
//! - Settings may remap temporary-terminal creation, desktop browser tabs, pane/tab closure, both
//!   split directions, terminal/global search, terminal copy and select all, and document save. Defaults live in shortcutRegistry
//!   and overrides in vlx-settings. Remapping changes only triggers, not contextual behavior.
//!
//! Platform defaults use Cmd on macOS and Ctrl+Alt on Windows/Linux (see DEFAULT_BINDINGS). Bare Ctrl
//! letters are critical shell keys, Ctrl+Shift may be consumed by IMEs, and Alt is terminal Meta.
//! usePtySession blocks these Ctrl+Alt combinations from xterm so it cannot emit stray Escape bytes.
//! This listener runs in document capture phase before xterm/editors. The shortcut recorder runs even
//! earlier on window capture and stops propagation while recording.
//! Plain-browser clients (URL remote access) use Ctrl+Alt for most actions. macOS browser splits
//! use Cmd+D / Cmd+Shift+D, cancelling the browser default when an active session can split.

/** Custom document-save event name; detail is the document-tab ID and DocView listens for it. */
export const DOC_SAVE_EVENT = "vlx:doc-save";
/** Custom PDF-export event name; detail is the document-tab ID and DocView listens for it. */
export const DOC_EXPORT_PDF_EVENT = "vlx:doc-export-pdf";

import { useEffect } from "react";
import { isTauri } from "../ipc/transport";
import { isShareSurface } from "../ipc/shareBase";
import { env } from "../platform";
import { useTermStore } from "../store/termStore";
import { requestCloseMemoryTab } from "../layout/Memory/navigation";
import { requestCloseSchedulerTab } from "../layout/Scheduler/navigation";
import { activeAgentLocation, agentPickerUrl, navigateAgentPicker, newAgentPickerRoute, readAgentPickerRoute } from "../layout/NewAgentSession/navigation";
import { getPluginTabs, pluginHasManagedTabs } from "../plugins/host";
import { readPluginRoute, requestClosePluginTab } from "../plugins/navigation";
import { copyText } from "../ipc/info";
import {
  getSelection as getTerminalSelection,
  getTerminal,
  hasSelection as hasTerminalSelection,
  selectAll as selectAllTerminalContent,
} from "../terminal/registry";
import {
  DEFAULT_BINDINGS,
  hasMod,
  matchCombo,
  type ShortcutAction,
} from "./shortcutRegistry";

/**
 * Whether `e` is Cmd/Ctrl(+Shift)+Tab with at least two open tabs to cycle. Below two tabs cycling is a
 * no-op, so the combo stays unconsumed: the global handler leaves it alone and usePtySession lets xterm
 * deliver it to the shell as before. Either modifier is accepted on every platform, the way a browser's
 * Ctrl+Tab is, so this deliberately does not use the platform-exclusive hasMod.
 */
export function isTabCycleKey(e: KeyboardEvent): boolean {
  return (e.metaKey || e.ctrlKey) && e.key === "Tab" && useTermStore.getState().openTabs.length > 1;
}

export function useKeyboardShortcuts() {
  useEffect(() => {
    // Zero-based Cmd+1–9 tab index, with layout/IME-independent e.code fallback; otherwise -1.
    const digitIndex = (e: KeyboardEvent) => {
      if (e.key >= "1" && e.key <= "9") return Number(e.key) - 1;
      if (/^Digit[1-9]$/.test(e.code)) return Number(e.code.slice(5)) - 1;
      return -1;
    };

    // The session whose terminal owns keyboard focus for this event, or null when the key belongs to
    // something else: an input, a conversation view, a document/browser/task tab or an IME composition.
    const focusedTerminalSession = (e: KeyboardEvent): string | null => {
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return null;
      const { activeSessionId, activeTabId, docTabs, browserTabs, taskTabs, newSessionTabs, pluginTabs } = useTermStore.getState();
      if (!activeSessionId) return null;
      if (activeTabId && (docTabs[activeTabId] || browserTabs[activeTabId] || taskTabs[activeTabId] || newSessionTabs[activeTabId] || pluginTabs?.[activeTabId])) return null;
      const terminal = getTerminal(activeSessionId);
      if (!(e.target instanceof Node) || !terminal?.element?.contains(e.target)
        || !terminal.element.contains(document.activeElement)) return null;
      return activeSessionId;
    };

    const isExplorerRoute = () =>
      new URLSearchParams(window.location.search).get("plugin") === "explorer";
    const isExplorerKey = (e: KeyboardEvent, letters: readonly string[]) =>
      (e.metaKey || e.ctrlKey) &&
      letters.some((letter) => e.key.toLowerCase() === letter || e.code === `Key${letter.toUpperCase()}`);

    const closeActivePluginTab = (pluginId: string): boolean => {
      if (pluginHasManagedTabs(pluginId)) {
        const activeEntry = getPluginTabs().find(
          (entry) => entry.pluginId === pluginId && entry.tab.active,
        );
        if (activeEntry) {
          activeEntry.tab.onClose();
          return true;
        }
      }
      requestClosePluginTab(pluginId);
      return true;
    };

    const handler = (e: KeyboardEvent) => {
      // File-manager plugin navigation and editing shortcuts belong to its focused surface.
      if (isExplorerRoute() && isExplorerKey(e, ["t", "l", "f"])) return;
      // ── Fixed shortcut 1: Cmd+1–9 selects the nth tab ──
      const tabIdx = digitIndex(e);
      // Cmd/Ctrl+Alt+digit is left to editors, where the document editor maps it to heading levels.
      if (hasMod(e) && !e.altKey && tabIdx >= 0) {
        const { openTabs, setActiveTab } = useTermStore.getState();
        if (tabIdx < openTabs.length) {
          e.preventDefault();
          setActiveTab(openTabs[tabIdx]);
        }
        return;
      }

      // ── Fixed shortcut 2: Cmd+Tab cycles open tabs, Shift reverses, both directions wrap ──
      // Plain next/previous over the visible `openTabs` order, not most-recently-used; `liveTabs` is a
      // background pool and never part of the cycle. usePtySession blocks the combo from xterm so the
      // shell does not also receive HT/CBT; both sides gate on isTabCycleKey.
      if (isTabCycleKey(e)) {
        const { openTabs, activeTabId, setActiveTab } = useTermStore.getState();
        e.preventDefault();
        // Clamp an unknown active tab to 0 so either direction still lands in range.
        const from = Math.max(0, openTabs.indexOf(activeTabId ?? ""));
        const step = e.shiftKey ? -1 : 1;
        setActiveTab(openTabs[(from + step + openTabs.length) % openTabs.length]);
        return;
      }

      // ── Fixed shortcut 3: Cmd++/-/0 changes or resets terminal font size ──
      // Apply only to active session tabs; document/browser tabs retain their own handling.
      if (hasMod(e)) {
        const isPlus = e.key === "+" || e.key === "=" || e.code === "Equal";
        const isMinus = e.key === "-" || e.key === "_" || e.code === "Minus";
        const isZero = e.key === "0" || e.code === "Digit0";
        if (isPlus || isMinus || isZero) {
          const { activeSessionId, activeTabId, docTabs, browserTabs, taskTabs, newSessionTabs, pluginTabs, termFontSize, setTermFontSize } =
            useTermStore.getState();
          const onSessionTab =
            !!activeSessionId &&
            !(activeTabId && (docTabs[activeTabId] || browserTabs[activeTabId] || taskTabs[activeTabId] || newSessionTabs[activeTabId] || pluginTabs?.[activeTabId]));
          if (onSessionTab) {
            e.preventDefault();
            if (isZero) setTermFontSize(13);
            else setTermFontSize(termFontSize + (isPlus ? 0.5 : -0.5));
          }
          return;
        }
      }

      // ── Remappable actions: exactly match the user override or default binding ──
      const { shortcutOverrides } = useTermStore.getState();
      const sc = (a: ShortcutAction) => shortcutOverrides[a] || DEFAULT_BINDINGS[a];

      // A shortcut saved before this action existed keeps its trigger, even if it now overlaps our default.
      const existingOverride = Object.entries(shortcutOverrides).some(([action, combo]) =>
        action !== "newAgentSession" && action in DEFAULT_BINDINGS && !!combo && matchCombo(e, combo));
      if (!existingOverride && matchCombo(e, sc("newAgentSession"))) {
        if (isShareSurface || e.defaultPrevented || e.isComposing || e.keyCode === 229 || e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        if (!readAgentPickerRoute()) navigateAgentPicker(agentPickerUrl(newAgentPickerRoute(activeAgentLocation(useTermStore.getState()))));
        return;
      }

      if (matchCombo(e, sc("openProject"))) {
        e.preventDefault();
        if(!isShareSurface)void useTermStore.getState().importProject();
        return;
      }

      if (matchCombo(e, sc("newTab"))) {
        e.preventDefault();
        if(!isShareSurface)useTermStore.getState().newScratchTab();
        return;
      }

      // New browser tabs are available only in Tauri/Electron desktop shells.
      if (matchCombo(e, sc("newBrowserTab"))) {
        if (isTauri || env.isElectron) {
          e.preventDefault();
          useTermStore.getState().openBrowserTab();
        }
        return;
      }

      if (matchCombo(e, sc("closePane"))) {
        const {
          activeTabId,
          docTabs,
          browserTabs,
          taskTabs,
          newSessionTabs,
          pluginTabs,
          paneTrees,
          requestCloseDocTab,
          closeTab,
          activeSessionId,
          closePane,
        } = useTermStore.getState();
        // Document tabs close directly when clean or route dirty state to DocView confirmation.
        if (activeTabId && docTabs[activeTabId]) {
          e.preventDefault();
          requestCloseDocTab(activeTabId);
          return;
        }
        // Browser, task, and New Session tabs close directly: a browser tab has no unsaved state (unmounting destroys
        // the child WebView), a task tab only shows what the agent reports, and a New Session tab has created nothing yet.
        if (activeTabId && (browserTabs[activeTabId] || taskTabs[activeTabId] || newSessionTabs[activeTabId])) {
          e.preventDefault();
          closeTab(activeTabId);
          return;
        }
        if (activeTabId && pluginTabs?.[activeTabId]) {
          const activePluginTab = pluginTabs[activeTabId];
          if (
            activePluginTab.pluginId === "explorer" &&
            e.target instanceof Element &&
            e.target.closest(".explorer")
          ) {
            return;
          }
          e.preventDefault();
          closeTab(activeTabId);
          return;
        }
        if (activeSessionId || (activeTabId && paneTrees?.[activeTabId])) {
          e.preventDefault();
          // Close the current pane, or the tab when it is the final pane.
          closePane();
          return;
        }
        if (new URLSearchParams(window.location.search).get("memory")) {
          e.preventDefault();
          requestCloseMemoryTab();
          return;
        }
        if (new URLSearchParams(window.location.search).get("scheduler")) {
          e.preventDefault();
          requestCloseSchedulerTab();
          return;
        }
        const activePlugin = readPluginRoute(window.location.search);
        if (activePlugin) {
          // Let File Manager handle Cmd/Ctrl+W inside its surface first so split panes close before the tab;
          // unhandled presses (e.g. from its search input) fall back in bubble phase below.
          if (
            activePlugin.pluginId === "explorer" &&
            e.target instanceof Element &&
            e.target.closest(".explorer")
          ) {
            return;
          }
          e.preventDefault();
          closeActivePluginTab(activePlugin.pluginId);
        }
        return;
      }

      if (matchCombo(e, sc("saveDoc"))) {
        // A document beside a conversation saves when focus is inside it; otherwise only an active document tab.
        const docked = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-dock-doc-id]")?.dataset.dockDocId;
        if (docked) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent(DOC_SAVE_EVENT, { detail: docked }));
          return;
        }
        const { activeTabId, docTabs } = useTermStore.getState();
        if (activeTabId && docTabs[activeTabId]) {
          e.preventDefault();
          window.dispatchEvent(new CustomEvent(DOC_SAVE_EVENT, { detail: activeTabId }));
        }
        return;
      }

      // Check vertical split before horizontal split because custom bindings may overlap by modifiers.
      if (matchCombo(e, sc("splitDown"))) {
        const { activeSessionId, splitNew } = useTermStore.getState();
        if (activeSessionId) {
          e.preventDefault();
          void splitNew("vertical", "shortcut");
        }
        return;
      }
      if (matchCombo(e, sc("splitRight"))) {
        const { activeSessionId, splitNew } = useTermStore.getState();
        if (activeSessionId) {
          e.preventDefault();
          void splitNew("horizontal", "shortcut");
        }
        return;
      }

      // Move keyboard focus into the session tree, expanding the sidebar first when it is collapsed.
      // The tree owns its own arrow-key navigation once focused (see ProjectTree).
      if (matchCombo(e, sc("focusSidebar"))) {
        e.preventDefault();
        const { leftCollapsed, toggleLeft } = useTermStore.getState();
        if (leftCollapsed) toggleLeft();
        // Focus after the expand renders; the element does not exist yet on a collapsed sidebar.
        requestAnimationFrame(() => {
          const tree =
            document.querySelector<HTMLElement>('[data-session-tree="active"]') ??
            document.querySelector<HTMLElement>('[data-session-tree="primary"]') ??
            document.querySelector<HTMLElement>("[data-session-tree]");
          tree?.focus();
        });
        return;
      }

      // Check global search before terminal search for the same possible modifier overlap.
      if (matchCombo(e, sc("globalSearch"))) {
        e.preventDefault();
        useTermStore.getState().setGlobalSearchOpen(true);
        return;
      }
      if (matchCombo(e, sc("search"))) {
        const { activeTabId, docTabs, activeSessionId, openSearch } = useTermStore.getState();
        // DocView owns document-tab search, so do not open terminal search here.
        if (activeTabId && docTabs[activeTabId]) return;
        if (activeSessionId) {
          e.preventDefault();
          openSearch();
        }
        return;
      }

      // Only the focused terminal owns this action; inputs, conversation views and overlays keep their
      // native selection. Stop handled keys before xterm can turn a rebound Ctrl+A into PTY input.
      if (matchCombo(e, sc("selectAllTerminal"))) {
        const id = focusedTerminalSession(e);
        if (!id) return;
        e.preventDefault();
        e.stopPropagation();
        selectAllTerminalContent(id);
        return;
      }

      // Copy only when the focused terminal has a selection. Without one the key falls through, so a
      // user who rebinds this to plain Ctrl+C still gets the shell interrupt when nothing is selected.
      if (matchCombo(e, sc("copyTerminal"))) {
        const id = focusedTerminalSession(e);
        if (!id || !hasTerminalSelection(id)) return;
        e.preventDefault();
        e.stopPropagation();
        void copyText(getTerminalSelection(id)).catch(() => {});
      }
    };

    // Bubble-phase fallback for File Manager: if its surface ignored closePane (e.g. focus was in a search input
    // rather than the file list), close the active Explorer tab instead of dropping the shortcut.
    const bubbleFallback = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !isExplorerRoute()) return;
      if (e.target instanceof Element && e.target.closest('[role="dialog"]')) return;
      const { shortcutOverrides, activeTabId, pluginTabs, closeTab } = useTermStore.getState();
      const closeCombo = shortcutOverrides.closePane || DEFAULT_BINDINGS.closePane;
      if (!matchCombo(e, closeCombo)) return;
      e.preventDefault();
      if (activeTabId && pluginTabs?.[activeTabId]?.pluginId === "explorer") {
        closeTab(activeTabId);
        return;
      }
      closeActivePluginTab("explorer");
    };

    document.addEventListener("keydown", handler, true);
    document.addEventListener("keydown", bubbleFallback, false);
    return () => {
      document.removeEventListener("keydown", handler, true);
      document.removeEventListener("keydown", bubbleFallback, false);
    };
  }, []);
}
