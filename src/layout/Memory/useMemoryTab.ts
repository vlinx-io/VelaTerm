import { useEffect } from "react";
import { useTermStore } from "../../store/termStore";
import { memoryNavigate } from "./navigation";

/** Coordinate URL-owned library pages with session/document tab selection. */
export function useMemoryTab() {
  useEffect(() => {
    let selected = false;
    let updating = false;
    let previous: string | null = null;
    const clearSelection = () => {
      updating = true;
      useTermStore.setState({ activeTabId: null, activeSessionId: null, focusedPaneId: null });
      updating = false;
    };
    const sync = () => {
      const params = new URLSearchParams(window.location.search);
      const open = !!params.get("memory");
      if (open && !selected) {
        previous = useTermStore.getState().activeTabId;
        selected = true;
        clearSelection();
      } else if (!open && selected) {
        selected = false;
        if (!params.get("plugin") && !params.get("git") && !params.get("scheduler")) {
          const state = useTermStore.getState();
          const target = previous && state.openTabs.includes(previous) ? previous : state.openTabs[0];
          if (target) state.setActiveTab(target);
        }
      }
    };
    const unsubscribe = useTermStore.subscribe((state, before) => {
      if (updating || !selected) return;
      if (!new URLSearchParams(window.location.search).get("memory")) {
        selected = false;
        return;
      }
      // Tree restoration and mirrored layouts must not override an explicitly opened URL.
      if (state.treeLoaded !== before.treeLoaded || state.projects !== before.projects || state.sidebarTreeViews !== before.sidebarTreeViews) {
        if (state.activeTabId && state.activeTabId !== before.activeTabId) {
          clearSelection();
          if (!previous || !state.openTabs.includes(previous)) previous = state.activeTabId;
        }
        return;
      }
      if (!state.activeTabId || state.activeTabId === before.activeTabId) return;
      previous = state.activeTabId;
      clearSelection();
      // The editor's existing discard guard also applies when selecting another tab.
      const url = new URL(window.location.href);
      for (const key of [...url.searchParams.keys()]) {
        if (key.startsWith("memory")) url.searchParams.delete(key);
      }
      memoryNavigate(url.href);
    });
    window.addEventListener("popstate", sync);
    sync();
    return () => {
      unsubscribe();
      window.removeEventListener("popstate", sync);
      if (selected && previous && useTermStore.getState().openTabs.includes(previous)) {
        useTermStore.getState().setActiveTab(previous);
      }
    };
  }, []);
}
