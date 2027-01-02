//! Unified query-parameter routing and CenterPane tab lifecycle for all loaded plugins.
//!
//! Coordinates `?plugin=<pluginId>&pluginRoute=<subRoute>` with first-class `termStore.pluginTabs` entries so
//! every plugin automatically gets:
//! - Global single-active-tab mutual exclusion via `termStore.activeTabId`
//! - Multi-plugin coexistence, free drag reordering, and Cmd+1..9 / Ctrl+Tab / Cmd+W integration
//! - Scoped per-tab query-parameter preservation and automatic cleanup without hardcoded param prefixes

import { useEffect, useRef, useSyncExternalStore, type AnchorHTMLAttributes } from "react";
import { makePluginTabId, useTermStore } from "../store/termStore";
import { getPluginTabs, pluginHasManagedTabs, usePlugins } from "./host";

export const PLUGIN_NAV_EVENT = "plugin:navigate";
export const PLUGIN_CLOSE_TAB_EVENT = "plugin:closeTab";

export interface ActivePluginRoute {
  pluginId: string;
  route: string;
}

const RESERVED_HOST_PARAMS = new Set([
  "plugin",
  "pluginRoute",
  "memory",
  "knowledge",
  "security",
  "publicAccount",
  "importSessions",
  "kiroHistory",
  "taskSession",
  "taskId",
  "settings",
  "settingsSection",
  "settingsTranslation",
  "settingsPlugins",
  "translationService",
]);

const RESERVED_HOST_PREFIXES = ["memory", "scheduler", "newSession", "newAgent", "changes"];

const trackedPluginParamKeys = new Set<string>();

export function isPluginOwnedParamKey(key: string): boolean {
  if (!key || RESERVED_HOST_PARAMS.has(key)) return false;
  return !RESERVED_HOST_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function recordPluginParamKeys(keys: Iterable<string>): void {
  for (const key of keys) {
    if (isPluginOwnedParamKey(key)) trackedPluginParamKeys.add(key);
  }
}

export function extractPluginParamsFromSearch(search: string): Record<string, string> {
  const params = new URLSearchParams(search);
  const out: Record<string, string> = {};
  for (const [key, value] of params) {
    if (isPluginOwnedParamKey(key)) {
      out[key] = value;
      trackedPluginParamKeys.add(key);
    }
  }
  return out;
}

export function extractPluginHrefState(href: string): {
  route: string;
  params: Record<string, string>;
} {
  try {
    const base =
      typeof window !== "undefined" && window.location?.href
        ? window.location.href
        : "http://localhost/";
    const url = new URL(href || base, base);
    return {
      route: url.searchParams.get("pluginRoute") || "overview",
      params: extractPluginParamsFromSearch(url.search),
    };
  } catch {
    return { route: "overview", params: {} };
  }
}

function clearOwnedPluginKeys(url: URL, hadActivePlugin: boolean): void {
  for (const key of [...url.searchParams.keys()]) {
    if (
      key.startsWith("git") ||
      key.startsWith("explorer") ||
      trackedPluginParamKeys.has(key) ||
      (hadActivePlugin && isPluginOwnedParamKey(key))
    ) {
      url.searchParams.delete(key);
    }
  }
}

export function pluginUrl(
  pluginId: string | null,
  subRoute?: string | null,
  extraParams?: Record<string, string | number | null | undefined>,
): string {
  const url = new URL(window.location.href);
  const prevPlugin = url.searchParams.get("plugin");
  if (extraParams) {
    recordPluginParamKeys(Object.keys(extraParams));
  }
  if (pluginId) {
    const nextGit =
      extraParams && "git" in extraParams
        ? extraParams.git === null || extraParams.git === undefined
          ? ""
          : String(extraParams.git)
        : null;
    const gitChanged = nextGit !== null && nextGit !== (url.searchParams.get("git") ?? "");
    if (prevPlugin !== pluginId) {
      clearOwnedPluginKeys(url, Boolean(prevPlugin));
    } else if (gitChanged) {
      // Clear repository-scoped `git*` state (such as `gitRepo`, `gitWorktree`, `gitFile`, `gitAction`)
      // from the previous repository while preserving the active `gitView` sub-surface.
      for (const key of [...url.searchParams.keys()]) {
        if (key.startsWith("git") && key !== "gitView") url.searchParams.delete(key);
      }
    }
    url.searchParams.set("plugin", pluginId);
    if (subRoute) url.searchParams.set("pluginRoute", subRoute);
    else if (subRoute !== undefined) url.searchParams.delete("pluginRoute");
    // Avoid overlapping with built-in CenterPane overlays.
    url.searchParams.delete("memory");
    url.searchParams.delete("knowledge");
    url.searchParams.delete("security");
    for (const key of [...url.searchParams.keys()]) {
      if (key.startsWith("scheduler")) url.searchParams.delete(key);
    }
    if (extraParams) {
      for (const [key, value] of Object.entries(extraParams)) {
        if (value === null || value === undefined || value === "") {
          url.searchParams.delete(key);
        } else {
          url.searchParams.set(key, String(value));
        }
      }
    }
  } else {
    url.searchParams.delete("plugin");
    url.searchParams.delete("pluginRoute");
    clearOwnedPluginKeys(url, Boolean(prevPlugin));
  }
  // Tauri can open at tauri://localhost with an empty pathname. Passing "" to
  // pushState/replaceState is a no-op that leaves ?plugin=... stuck in the URL,
  // so always emit a full URL.
  return url.href;
}

export function clearPluginSearchParams(onlyPluginId?: string): void {
  const url = new URL(window.location.href);
  const current = url.searchParams.get("plugin");
  if (!current) return;
  if (onlyPluginId && current !== onlyPluginId) return;
  url.searchParams.delete("plugin");
  url.searchParams.delete("pluginRoute");
  clearOwnedPluginKeys(url, true);
  window.history.replaceState(null, "", url.href);
  window.dispatchEvent(new Event(PLUGIN_NAV_EVENT));
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Close an active plugin tab (or all tabs of a single-tab plugin), clearing URL params and restoring prior focus. */
export function requestClosePluginTab(pluginId: string): void {
  const state = useTermStore.getState();
  const activePluginTab = state.activeTabId ? state.pluginTabs?.[state.activeTabId] : undefined;
  if (activePluginTab && activePluginTab.pluginId === pluginId && activePluginTab.managed) {
    state.closeTab(activePluginTab.id);
    const nextState = useTermStore.getState();
    const stillOnPlugin = nextState.activeTabId && nextState.pluginTabs?.[nextState.activeTabId]?.pluginId === pluginId;
    if (!stillOnPlugin) clearPluginSearchParams(pluginId);
  } else {
    state.closePluginTabsByPlugin?.(pluginId);
    clearPluginSearchParams(pluginId);
  }
  window.dispatchEvent(new CustomEvent(PLUGIN_CLOSE_TAB_EVENT, { detail: { pluginId } }));
}

export function readPluginRoute(search: string): ActivePluginRoute | null {
  const params = new URLSearchParams(search);
  const pluginId = params.get("plugin");
  if (!pluginId) return null;
  const route = params.get("pluginRoute") || "overview";
  return { pluginId, route };
}

export function pluginNavigate(href: string, replace = false): void {
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
  window.dispatchEvent(new Event(PLUGIN_NAV_EVENT));
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("popstate", cb);
  window.addEventListener(PLUGIN_NAV_EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(PLUGIN_NAV_EVENT, cb);
  };
}

export function usePluginLocation(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
}

function hasBuiltinOverlay(search: string): boolean {
  const params = new URLSearchParams(search);
  return Boolean(params.get("memory") || params.get("scheduler"));
}

/** Synchronizes `?plugin=...` URL routes with first-class `termStore.pluginTabs` entries in both directions. */
export function usePluginTab(): void {
  const plugins = usePlugins();
  const search = usePluginLocation();
  const treeLoaded = useTermStore((s) => s.treeLoaded);
  const syncingRef = useRef(false);
  const pendingReturnTabRef = useRef<string | null>(null);

  useEffect(() => {
    const activeRoute = readPluginRoute(window.location.search);
    const state = useTermStore.getState();

    if (activeRoute) {
      const params = extractPluginParamsFromSearch(window.location.search);
      const matchingPlugin =
        plugins.find((p) => p.id === activeRoute.pluginId && p.enabled && p.ui) ?? null;

      if (!matchingPlugin) {
        // Hold center focus empty while plugin summaries finish loading asynchronously on direct URL refresh.
        if (state.activeTabId && !state.pluginTabs[state.activeTabId]) {
          if (!pendingReturnTabRef.current) pendingReturnTabRef.current = state.activeTabId;
          syncingRef.current = true;
          useTermStore.setState({ activeTabId: null, activeSessionId: null, focusedPaneId: null });
          syncingRef.current = false;
        }
        return;
      }

      syncingRef.current = true;
      try {
        if (pluginHasManagedTabs(activeRoute.pluginId)) {
          const currentHref = window.location.href;
          const ofPlugin = Object.values(state.pluginTabs).filter(
            (tab) => tab.pluginId === activeRoute.pluginId,
          );
          const activeHosted = getPluginTabs().find(
            (entry) => entry.pluginId === activeRoute.pluginId && entry.tab.active,
          );
          const target =
            ofPlugin.find((tab) => tab.href === currentHref) ??
            (activeHosted
              ? state.pluginTabs[makePluginTabId(activeRoute.pluginId, activeHosted.tab.id)]
              : undefined) ??
            ofPlugin[0];
          if (target) {
            state.updatePluginTab(activeRoute.pluginId, target.subKey, {
              route: activeRoute.route,
              params,
            });
            if (state.activeTabId !== target.id) state.setActiveTab(target.id);
          }
        } else {
          const currentActivePlugin = state.activeTabId
            ? state.pluginTabs[state.activeTabId]
            : undefined;
          const subKey =
            currentActivePlugin && currentActivePlugin.pluginId === activeRoute.pluginId
              ? currentActivePlugin.subKey
              : "main";
          const tabId = state.upsertPluginTab({
            pluginId: activeRoute.pluginId,
            subKey,
            managed: false,
            route: activeRoute.route,
            params,
            activate: true,
          });
          if (pendingReturnTabRef.current) {
            const created = useTermStore.getState().pluginTabs[tabId];
            if (created && !created.returnTabId) {
              useTermStore.setState((s) => ({
                pluginTabs: {
                  ...s.pluginTabs,
                  [tabId]: { ...s.pluginTabs[tabId], returnTabId: pendingReturnTabRef.current ?? undefined },
                },
              }));
            }
            pendingReturnTabRef.current = null;
          }
        }
      } finally {
        syncingRef.current = false;
      }
      return;
    }

    pendingReturnTabRef.current = null;
    const currentPluginTab = state.activeTabId ? state.pluginTabs[state.activeTabId] : undefined;
    if (!currentPluginTab) return;

    // External URL navigation away from `?plugin=` (e.g. Browser Back or Memory/Scheduler link): keep the
    // plugin tab open in the background and either yield to the overlay or restore the prior regular tab.
    syncingRef.current = true;
    try {
      if (hasBuiltinOverlay(window.location.search)) {
        useTermStore.setState({ activeTabId: null, activeSessionId: null, focusedPaneId: null });
      } else {
        const ret = currentPluginTab.returnTabId;
        const fallback =
          (ret && state.openTabs.includes(ret) && !state.pluginTabs[ret] ? ret : null) ??
          state.openTabs.find((id) => !state.pluginTabs[id]) ??
          null;
        if (fallback) {
          state.setActiveTab(fallback);
        } else {
          useTermStore.setState({ activeTabId: null, activeSessionId: null, focusedPaneId: null });
        }
      }
    } finally {
      syncingRef.current = false;
    }
  }, [search, plugins, treeLoaded]);

  useEffect(() => {
    return useTermStore.subscribe((state, before) => {
      if (syncingRef.current || state.activeTabId === before.activeTabId) return;

      const activeUrlRoute = readPluginRoute(window.location.search);
      const treeReconciled =
        state.treeLoaded !== before.treeLoaded ||
        state.projects !== before.projects ||
        state.sidebarTreeViews !== before.sidebarTreeViews;
      if (activeUrlRoute && treeReconciled) {
        if (state.activeTabId && !state.pluginTabs[state.activeTabId]) {
          if (!pendingReturnTabRef.current) pendingReturnTabRef.current = state.activeTabId;
          syncingRef.current = true;
          useTermStore.setState({ activeTabId: null, activeSessionId: null, focusedPaneId: null });
          syncingRef.current = false;
        }
        return;
      }

      const nextPlugin = state.activeTabId ? state.pluginTabs[state.activeTabId] : undefined;
      const prevPlugin = before.activeTabId ? before.pluginTabs[before.activeTabId] : undefined;

      if (nextPlugin) {
        syncingRef.current = true;
        try {
          if (nextPlugin.managed && nextPlugin.onActivate) {
            nextPlugin.onActivate();
          }
          const nowRoute = readPluginRoute(window.location.search);
          const targetHref =
            nextPlugin.href || pluginUrl(nextPlugin.pluginId, nextPlugin.route, nextPlugin.params);
          if (
            (!nextPlugin.managed && window.location.href !== targetHref) ||
            nowRoute?.pluginId !== nextPlugin.pluginId
          ) {
            pluginNavigate(targetHref);
          }
        } finally {
          syncingRef.current = false;
        }
        return;
      }

      if (prevPlugin && !hasBuiltinOverlay(window.location.search) && activeUrlRoute) {
        syncingRef.current = true;
        try {
          clearPluginSearchParams();
        } finally {
          syncingRef.current = false;
        }
      }
    });
  }, []);
}

export function PluginLink({
  pluginId,
  route,
  onClick,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  pluginId: string;
  route?: string;
}) {
  const href = pluginUrl(pluginId, route);
  return (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
        pluginNavigate(href);
      }}
    >
      {children}
    </a>
  );
}
