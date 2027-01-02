//! Host slot components mounting external plugin Sidebar, CenterPane, TabBar, and Rail icons
//! inside ErrorBoundary guards so a faulty plugin cannot break VelaTerm.

import { useEffect, useMemo, useRef, useState } from "react";
import { ContextMenu, type MenuItem } from "../components/ContextMenu";
import { ErrorBoundary } from "../components/ErrorBoundary";
import Icons from "../components/Icons";
import { PopoverHiddenBoundary } from "../components/ui/popover";
import { useT } from "../i18n";
import { pluginReload, type PluginSummary } from "../ipc/plugins";
import { useTermStore, type PluginTab as StorePluginTab } from "../store/termStore";
import {
  translatePluginKey,
  useLoadedPlugin,
  usePlugins,
} from "./host";
import { PluginSurfaceContext } from "./surfaceContext";
import {
  readPluginRoute,
  usePluginLocation,
} from "./navigation";

const EMPTY_STORE_PLUGIN_TABS: Record<string, StorePluginTab> = {};

/** Render a plugin's declared SVG icon (safely parsed without scripts) or a fallback icon. */
export function PluginIcon({
  plugin,
  size = 15,
}: {
  plugin?: PluginSummary | null;
  size?: number;
}) {
  const svg = plugin?.ui?.rail?.iconSvg?.trim();
  if (svg && svg.startsWith("<svg") && !/<script|on\w+\s*=/i.test(svg)) {
    return (
      <span
        className="sys-collection-ic is-plugin"
        style={{
          width: `calc(${size}px * var(--icon-scale, 1))`,
          height: `calc(${size}px * var(--icon-scale, 1))`,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  return (
    <span className="sys-collection-ic is-plugin">
      <Icons.puzzle size={size} />
    </span>
  );
}

/** Resolve the localized visible title for a store-backed plugin tab, including repository suffixes when present. */
export function resolvePluginTabLabel(
  plugin: PluginSummary | null,
  tab: StorePluginTab,
  activeSearch?: string | null,
): string {
  if (tab.label) return tab.label;
  if (!plugin) return tab.pluginId;
  const titleKey = plugin.ui?.centerPage?.tabTitleKey ?? plugin.ui?.rail?.labelKey ?? "";
  const translated = titleKey ? translatePluginKey(plugin.id, titleKey) : plugin.name;
  const baseLabel = translated === titleKey ? plugin.name : translated;
  const activeGitPath =
    activeSearch != null
      ? new URLSearchParams(activeSearch).get("git")
      : tab.params?.git;
  const repoName = activeGitPath
    ? activeGitPath.split(/[\\/]/).filter(Boolean).pop() || activeGitPath
    : "";
  return repoName ? `${baseLabel} · ${repoName}` : baseLabel;
}

/** Build a synthetic query string (`?plugin=<id>&pluginRoute=<route>&...`) for keep-alive background surfaces. */
function buildScopedPluginSearch(
  pluginId: string,
  route: string,
  params: Record<string, string>,
): string {
  const sp = new URLSearchParams();
  sp.set("plugin", pluginId);
  if (route) sp.set("pluginRoute", route);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") sp.set(k, v);
  }
  const serialized = sp.toString();
  return serialized ? `?${serialized}` : "";
}

export interface PluginTabDescriptor {
  plugin: PluginSummary;
  label: string;
  active: boolean;
  activate: () => void;
  close: () => void;
}

/** Standalone store-backed plugin tab strip view retained for isolated test harnesses outside TabBar. */
export function PluginTab({
  otherTabCount,
  onCloseOthers,
  onTabChange,
  tabRef,
}: {
  otherTabCount: number;
  onCloseOthers: () => void;
  onTabChange?: (tab: PluginTabDescriptor | null) => void;
  tabRef?: (el: HTMLDivElement | null) => void;
}) {
  const t = useT();
  const plugins = usePlugins();
  const search = usePluginLocation();
  const openTabs = useTermStore((s) => s.openTabs);
  const activeTabId = useTermStore((s) => s.activeTabId);
  const storePluginTabs = useTermStore((s) => s.pluginTabs) ?? EMPTY_STORE_PLUGIN_TABS;
  const setActiveTab = useTermStore((s) => s.setActiveTab);
  const closeTab = useTermStore((s) => s.closeTab);
  const [menu, setMenu] = useState<{ x: number; y: number; tabId: string } | null>(null);

  const hasBuiltinOverlay = useMemo(() => {
    const p = new URLSearchParams(search);
    return Boolean(p.get("memory") || p.get("scheduler"));
  }, [search]);

  const entries = useMemo(() => {
    const list: Array<{ tab: StorePluginTab; plugin: PluginSummary }> = [];
    for (const tabId of openTabs) {
      const pTab = storePluginTabs[tabId];
      if (!pTab) continue;
      const plugin = plugins.find((p) => p.id === pTab.pluginId && p.enabled && p.ui);
      if (plugin) list.push({ tab: pTab, plugin });
    }
    return list;
  }, [openTabs, storePluginTabs, plugins]);

  const onTabChangeRef = useRef(onTabChange);
  onTabChangeRef.current = onTabChange;

  useEffect(() => {
    const primary =
      entries.find((e) => !hasBuiltinOverlay && e.tab.id === activeTabId) ?? entries[0] ?? null;
    if (!primary) {
      onTabChangeRef.current?.(null);
      return;
    }
    const isActive = !hasBuiltinOverlay && primary.tab.id === activeTabId;
    const label = resolvePluginTabLabel(primary.plugin, primary.tab, isActive ? search : null);
    onTabChangeRef.current?.({
      plugin: primary.plugin,
      label,
      active: isActive,
      activate: () => setActiveTab(primary.tab.id),
      close: () => closeTab(primary.tab.id),
    });
  }, [entries, activeTabId, hasBuiltinOverlay, search, setActiveTab, closeTab]);

  useEffect(
    () => () => {
      onTabChangeRef.current?.(null);
    },
    [],
  );

  if (entries.length === 0) return null;

  const menuEntry = menu ? entries.find((e) => e.tab.id === menu.tabId) ?? null : null;
  const menuItems: MenuItem[] = menuEntry
    ? [
        { label: t("common.close"), onClick: () => closeTab(menuEntry.tab.id) },
        {
          label: t("tab.closeOthers"),
          onClick: onCloseOthers,
          disabled: otherTabCount + entries.length <= 1,
        },
        {
          label: t("plugins.reload"),
          onClick: () => {
            void pluginReload(menuEntry.plugin.id);
          },
        },
      ]
    : [];

  return (
    <>
      {entries.map(({ tab: pTab, plugin }, idx) => {
        const isActive = !hasBuiltinOverlay && pTab.id === activeTabId;
        const label = resolvePluginTabLabel(plugin, pTab, isActive ? search : null);
        return (
          <div
            key={pTab.id}
            ref={idx === 0 ? tabRef : undefined}
            className={`tab${isActive ? " on" : ""}`}
            title={pTab.tooltip || label}
            onClick={() => setActiveTab(pTab.id)}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ x: e.clientX, y: e.clientY, tabId: pTab.id });
            }}
          >
            <PluginIcon plugin={plugin} size={13} />
            <span className="tnm">{label}</span>
            <button
              type="button"
              className="x"
              title={t("common.close")}
              aria-label={t("common.close")}
              onClick={(e) => {
                e.stopPropagation();
                closeTab(pTab.id);
              }}
            >
              <Icons.x size={12} />
            </button>
          </div>
        );
      })}
      {menu && menuEntry && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />
      )}
    </>
  );
}

/** Single keep-alive surface for one open plugin, preserving local state with display:none while inactive. */
function PluginCenterInstance({
  pluginId,
  repTab,
  isVisible,
  liveSearch,
  liveRoute,
}: {
  pluginId: string;
  repTab: StorePluginTab | null;
  isVisible: boolean;
  liveSearch: string;
  liveRoute: string | null;
}) {
  const t = useT();
  const runtime = useLoadedPlugin(pluginId);
  const frozenRef = useRef<{ route: string; search: string } | null>(null);

  const fallbackRoute = repTab?.route || "overview";
  const fallbackParams = repTab?.params ?? {};
  const fallbackSearch = useMemo(
    () => buildScopedPluginSearch(pluginId, fallbackRoute, fallbackParams),
    [pluginId, fallbackRoute, fallbackParams],
  );

  if (isVisible && liveRoute) {
    frozenRef.current = {
      route: liveRoute,
      search: liveSearch || fallbackSearch,
    };
  }

  const effectiveRoute =
    isVisible && liveRoute
      ? liveRoute
      : frozenRef.current?.route ?? fallbackRoute;
  const effectiveSearch =
    isVisible && liveRoute
      ? liveSearch || fallbackSearch
      : frozenRef.current?.search ?? fallbackSearch;

  const surfaceContext = useMemo(
    () => ({
      pluginId,
      route: effectiveRoute,
      search: effectiveSearch,
      params: repTab?.params ?? {},
      tabId: repTab?.id ?? null,
      subKey: repTab?.subKey ?? null,
      active: isVisible,
    }),
    [pluginId, effectiveRoute, effectiveSearch, repTab?.params, repTab?.id, repTab?.subKey, isVisible],
  );

  const hiddenStyle = isVisible ? undefined : ({ display: "none" } as const);

  if (runtime?.loadError) {
    return (
      <PopoverHiddenBoundary hidden={!isVisible}>
        <div
          className="plugin-center-state"
          hidden={!isVisible}
          style={hiddenStyle}
          data-plugin-id={pluginId}
        >
          <div className="plugin-center-error">
            <strong>{t("plugins.loadFailed")}</strong>
            <span>{runtime.loadError}</span>
          </div>
        </div>
      </PopoverHiddenBoundary>
    );
  }

  const CenterPage = runtime?.registration?.CenterPage;
  if (!CenterPage) {
    return (
      <PopoverHiddenBoundary hidden={!isVisible}>
        <div
          className="plugin-center-state"
          hidden={!isVisible}
          style={hiddenStyle}
          data-plugin-id={pluginId}
        >
          <span>{t("common.loading")}</span>
        </div>
      </PopoverHiddenBoundary>
    );
  }

  return (
    <PopoverHiddenBoundary hidden={!isVisible}>
      <div
        className="plugin-center-surface"
        hidden={!isVisible}
        style={hiddenStyle}
        data-plugin-id={pluginId}
      >
        <PluginSurfaceContext.Provider value={surfaceContext}>
          <ErrorBoundary
            key={`${pluginId}:${runtime.revision}`}
            fallback={(err, retry) => (
              <div className="plugin-center-state">
                <div className="plugin-center-error">
                  <strong>{t("plugins.loadFailed")}</strong>
                  <span>{err.message}</span>
                  <button type="button" className="vlx-btn" onClick={retry}>
                    {t("common.retry")}
                  </button>
                </div>
              </div>
            )}
          >
            <CenterPage route={effectiveRoute} />
          </ErrorBoundary>
        </PluginSurfaceContext.Provider>
      </div>
    </PopoverHiddenBoundary>
  );
}

/** CenterPane host keeping open plugin surfaces mounted (`display: none` when inactive) until their tabs close. */
export function PluginCenterRoute() {
  const search = usePluginLocation();
  const activeRoute = readPluginRoute(search);
  const openTabs = useTermStore((s) => s.openTabs);
  const activeTabId = useTermStore((s) => s.activeTabId);
  const storePluginTabs = useTermStore((s) => s.pluginTabs) ?? EMPTY_STORE_PLUGIN_TABS;

  const hasBuiltinOverlay = useMemo(() => {
    const p = new URLSearchParams(search);
    return Boolean(p.get("memory") || p.get("scheduler"));
  }, [search]);

  const activeStorePluginTab = activeTabId ? storePluginTabs[activeTabId] ?? null : null;
  const visiblePluginId = hasBuiltinOverlay
    ? null
    : activeStorePluginTab
      ? activeStorePluginTab.pluginId
      : !activeTabId
        ? activeRoute?.pluginId ?? null
        : null;

  const mountedPlugins = useMemo(() => {
    const byPlugin = new Map<string, StorePluginTab | null>();
    for (const tabId of openTabs) {
      const pTab = storePluginTabs[tabId];
      if (!pTab) continue;
      if (!byPlugin.has(pTab.pluginId) || tabId === activeTabId) {
        byPlugin.set(pTab.pluginId, pTab);
      }
    }
    if (visiblePluginId && !byPlugin.has(visiblePluginId)) {
      byPlugin.set(visiblePluginId, null);
    }
    return [...byPlugin.entries()];
  }, [openTabs, storePluginTabs, activeTabId, visiblePluginId]);

  if (mountedPlugins.length === 0) return null;

  return (
    <>
      {mountedPlugins.map(([pluginId, repTab]) => (
        <PluginCenterInstance
          key={pluginId}
          pluginId={pluginId}
          repTab={repTab}
          isVisible={visiblePluginId === pluginId}
          liveSearch={search}
          liveRoute={activeRoute?.pluginId === pluginId ? activeRoute.route : null}
        />
      ))}
    </>
  );
}

/** LeftSidebar slot rendering a plugin's Sidebar component inside an ErrorBoundary. */
export function PluginSidebarHost({ pluginId }: { pluginId: string }) {
  const t = useT();
  const runtime = useLoadedPlugin(pluginId);

  if (runtime?.loadError) {
    return (
      <div style={{ padding: 12, fontSize: "var(--ui-fs-sm)", color: "var(--red)" }}>
        {runtime.loadError}
      </div>
    );
  }

  const Sidebar = runtime?.registration?.Sidebar;
  if (!Sidebar) {
    return (
      <div style={{ padding: 12, fontSize: "var(--ui-fs-sm)", color: "var(--text-dim)" }}>
        {t("common.loading")}
      </div>
    );
  }

  return (
    <ErrorBoundary
      key={`${pluginId}:${runtime.revision}`}
      fallback={(err, retry) => (
        <div style={{ padding: 12, fontSize: "var(--ui-fs-sm)", color: "var(--red)", display: "flex", flexDirection: "column", gap: 8 }}>
          <span>{err.message}</span>
          <button type="button" className="vlx-btn" onClick={retry}>
            {t("common.retry")}
          </button>
        </div>
      )}
>
      <Sidebar />
    </ErrorBoundary>
  );
}

/** LeftSidebar header action slot rendered inside `.col-head` when a plugin registers `SidebarHeaderActions`. */
export function PluginSidebarHeaderActions({ pluginId }: { pluginId: string }) {
  const runtime = useLoadedPlugin(pluginId);
  const Actions = runtime?.registration?.SidebarHeaderActions;
  if (!Actions) return null;
  return (
    <ErrorBoundary key={`hdr:${pluginId}:${runtime.revision}`} fallback={() => null}>
      <Actions />
    </ErrorBoundary>
  );
}

/** RightPanel slot rendering a plugin's custom RightPanel component inside an ErrorBoundary. */
export function PluginRightPanelHost({ pluginId }: { pluginId: string }) {
  const t = useT();
  const runtime = useLoadedPlugin(pluginId);
  const RightPanel = runtime?.registration?.RightPanel;
  if (!RightPanel) return null;
  return (
    <ErrorBoundary
      key={`right:${pluginId}:${runtime.revision}`}
      fallback={(err, retry) => (
        <div style={{ padding: 12, fontSize: "var(--ui-fs-sm)", color: "var(--red)", display: "flex", flexDirection: "column", gap: 8 }}>
          <span>{err.message}</span>
          <button type="button" className="vlx-btn" onClick={retry}>
            {t("common.retry")}
          </button>
        </div>
      )}
    >
      <RightPanel />
    </ErrorBoundary>
  );
}
