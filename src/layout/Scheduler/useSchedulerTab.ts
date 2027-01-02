import { useEffect } from "react";
import { useTermStore } from "../../store/termStore";
import { schedulerNavigate, schedulerUrl } from "./navigation";

/** Coordinate URL-owned Scheduled Tasks pages with regular session/document tab selection. */
export function useSchedulerTab() {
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
      const open = !!params.get("scheduler");
      if (open && !selected) {
        previous = useTermStore.getState().activeTabId;
        selected = true;
        clearSelection();
      } else if (!open && selected) {
        selected = false;
        if (!params.get("memory") && !params.get("plugin") && !params.get("git")) {
          const state = useTermStore.getState();
          const target =
            previous && state.openTabs.includes(previous) ? previous : state.openTabs[0];
          if (target) state.setActiveTab(target);
        }
      }
    };

    const unsubscribe = useTermStore.subscribe((state, before) => {
      if (updating || !selected) return;
      if (!new URLSearchParams(window.location.search).get("scheduler")) {
        selected = false;
        return;
      }
      if (
        state.treeLoaded !== before.treeLoaded ||
        state.projects !== before.projects ||
        state.sidebarTreeViews !== before.sidebarTreeViews
      ) {
        if (state.activeTabId && state.activeTabId !== before.activeTabId) {
          clearSelection();
          if (!previous || !state.openTabs.includes(previous)) previous = state.activeTabId;
        }
        return;
      }
      if (!state.activeTabId || state.activeTabId === before.activeTabId) return;
      previous = state.activeTabId;
      clearSelection();
      schedulerNavigate(schedulerUrl(null));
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
