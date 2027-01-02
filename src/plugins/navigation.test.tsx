// @vitest-environment jsdom
//! Regression coverage for plugin URL clearing on Tauri's empty-pathname origin, first-class store-backed
//! plugin tab switching, multi-plugin coexistence, keep-alive state preservation, Memory <-> Plugin overlay
//! transitions, stale `setTabs(active: true)` mutual exclusion, and scoped plugin ErrorBoundary isolation.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useContext, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../i18n";
import { memoryNavigate, memoryUrl } from "../layout/Memory/navigation";
import { useMemoryTab } from "../layout/Memory/useMemoryTab";
import { makePluginTabId, useTermStore } from "../store/termStore";
import {
  clearPluginSearchParams,
  pluginNavigate,
  pluginUrl,
  readPluginRoute,
  requestClosePluginTab,
  usePluginTab,
} from "./navigation";
import { PluginSurfaceContext } from "./surfaceContext";

const makeMockSummary = (id: string, name: string, labelKey = `${id}.title`) => ({
  id,
  name,
  version: "0.1.0",
  description: "",
  source: "dev" as const,
  path: `/tmp/${id}`,
  enabled: true,
  status: "running" as const,
  lastError: null,
  revision: 1,
  hasBackend: true,
  ui: {
    entry: "ui/entry.js",
    style: "ui/style.css",
    localesDir: "locales",
    rail: { labelKey, defaultRoute: "overview", separatorBefore: true },
    centerPage: { hidesRightPanel: true, tabTitleKey: labelKey },
    diagnosticRedactedCommands: [],
  },
  commands: [],
  secretCommands: [],
  ptySchemes: [],
  cli: [],
  skills: [],
  installedAt: 0,
});

const mockPluginSummary = makeMockSummary("colab", "Google Colab GPU", "colab.title");
const mockDatabaseSummary = makeMockSummary("database", "Database Workbench", "database.title");
const mockRebasedSummary = makeMockSummary("rebased", "Git Workbench", "rebased.title");

let mockCenterPages: Record<string, (() => React.JSX.Element) | null> = {
  colab: () => <div data-testid="colab-workbench">Colab Ready</div>,
  database: () => <div data-testid="db-workbench">Database Ready</div>,
  rebased: () => <div data-testid="git-workbench">Git Ready</div>,
};
let mockPluginsList = [mockPluginSummary, mockDatabaseSummary, mockRebasedSummary];
let mockManagedPluginIds = new Set<string>();
let mockHostedPluginTabs: Array<{ pluginId: string; tab: { id: string; active: boolean } }> = [];

vi.mock("./host", () => ({
  usePlugins: () => mockPluginsList,
  useLoadedPlugin: (id: string | null) =>
    id && id in mockCenterPages
      ? {
          pluginId: id,
          revision: 1,
          registration: { CenterPage: mockCenterPages[id] },
          locales: {},
          loading: false,
          loadError: null,
          blobUrl: null,
          styleEl: null,
        }
      : null,
  translatePluginKey: (_id: string, key: string) => key,
  usePluginTabs: () => mockHostedPluginTabs,
  getPluginTabs: () => mockHostedPluginTabs,
  pluginHasManagedTabs: (id: string) => mockManagedPluginIds.has(id),
}));

vi.mock("../ipc/plugins", () => ({
  pluginReload: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../debug", () => ({ DEBUG: false, dlog: vi.fn(), checkTabInvariants: vi.fn() }));

import { PluginCenterRoute, PluginTab } from "./PluginViews";

function TabHost() {
  useMemoryTab();
  usePluginTab();
  return (
    <>
      <PluginTab otherTabCount={2} onCloseOthers={() => {}} />
      <PluginCenterRoute />
    </>
  );
}

describe("plugin navigation URLs", () => {
  afterEach(() => {
    mockPluginsList = [mockPluginSummary, mockDatabaseSummary, mockRebasedSummary];
    mockManagedPluginIds = new Set();
    mockHostedPluginTabs = [];
    vi.unstubAllGlobals();
    window.history.replaceState(null, "", "/");
  });

  it.each(["tauri://localhost", "tauri://localhost/", "http://localhost:23147/"])(
    "produces a full closing URL for %s so history.replaceState never receives an empty string",
    (base) => {
      vi.stubGlobal("window", {
        location: { href: `${base}?plugin=colab&pluginRoute=overview` },
      });
      expect(pluginUrl(null)).toBe(base);
    },
  );

  it("clears ?plugin and ?pluginRoute with a full URL on tauri://localhost", () => {
    const replaceState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", {
      location: { href: "tauri://localhost?plugin=colab&pluginRoute=overview" },
      history: { replaceState },
      dispatchEvent,
    });

    clearPluginSearchParams("colab");
    expect(replaceState).toHaveBeenCalledWith(null, "", "tauri://localhost");
    expect(dispatchEvent).toHaveBeenCalled();
  });

  it("preserves and clears nested bots sub-routes on tauri://localhost", () => {
    vi.stubGlobal("window", {
      location: { href: "tauri://localhost?plugin=bots&pluginRoute=bot%2Fb1%2Fitems" },
    });
    expect(readPluginRoute("?plugin=bots&pluginRoute=bot%2Fb1%2Fitems")).toEqual({
      pluginId: "bots",
      route: "bot/b1/items",
    });
    expect(pluginUrl("bots", "bot/b1/memory")).toBe(
      "tauri://localhost?plugin=bots&pluginRoute=bot%2Fb1%2Fmemory",
    );
    expect(pluginUrl(null)).toBe("tauri://localhost");
  });

  it("preserves explorer* params within plugin=explorer and clears them on switch or close", () => {
    const replaceState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", {
      location: {
        href: "tauri://localhost?plugin=explorer&explorerPath=%2Ftmp%2Fwork&explorerView=list",
      },
      history: { replaceState },
      dispatchEvent,
    });

    // Staying inside explorer preserves explorer* query parameters.
    expect(pluginUrl("explorer", "browse")).toBe(
      "tauri://localhost?plugin=explorer&explorerPath=%2Ftmp%2Fwork&explorerView=list&pluginRoute=browse",
    );
    // Switching to another plugin clears explorer* query parameters.
    expect(pluginUrl("colab", "overview")).toBe(
      "tauri://localhost?plugin=colab&pluginRoute=overview",
    );
    // Closing the plugin produces a full base URL without explorer* parameters.
    expect(pluginUrl(null)).toBe("tauri://localhost");

    clearPluginSearchParams("explorer");
    expect(replaceState).toHaveBeenCalledWith(null, "", "tauri://localhost");
    expect(dispatchEvent).toHaveBeenCalled();
  });

  it("automatically cleans arbitrary custom plugin params (such as database dbConn/dbTable) without hardcoding", () => {
    const replaceState = vi.fn();
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", {
      location: {
        href: "tauri://localhost?plugin=database&pluginRoute=query&dbConn=prod&dbTable=orders",
      },
      history: { replaceState },
      dispatchEvent,
    });

    expect(pluginUrl("colab", "overview")).toBe(
      "tauri://localhost?plugin=colab&pluginRoute=overview",
    );
    expect(pluginUrl(null)).toBe("tauri://localhost");

    clearPluginSearchParams("database");
    expect(replaceState).toHaveBeenCalledWith(null, "", "tauri://localhost");
  });
});

describe("plugin tab switching and isolation", () => {
  beforeEach(() => {
    setLang("en");
    mockCenterPages = {
      colab: () => <div data-testid="colab-workbench">Colab Ready</div>,
      database: () => <div data-testid="db-workbench">Database Ready</div>,
      rebased: () => <div data-testid="git-workbench">Git Ready</div>,
    };
    mockPluginsList = [mockPluginSummary, mockDatabaseSummary, mockRebasedSummary];
    mockManagedPluginIds = new Set();
    mockHostedPluginTabs = [];
    window.history.replaceState(null, "", "/");
    useTermStore.setState({
      openTabs: ["tab-a", "tab-b"],
      activeTabId: "tab-a",
      activeSessionId: "tab-a",
      focusedPaneId: null,
      pluginTabs: {},
      selection: [{ id: "tab-a", kind: "session" }],
    });
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState(null, "", "/");
  });

  it("switches to another tab with keep-alive hiding, re-activates the plugin tab, and unmounts on close", () => {
    const colabTabId = makePluginTabId("colab", "main");
    render(<TabHost />);

    act(() => {
      pluginNavigate(pluginUrl("colab", "overview"));
    });
    expect(useTermStore.getState().activeTabId).toBe(colabTabId);
    expect(useTermStore.getState().activeSessionId).toBeNull();
    expect(screen.getByTestId("colab-workbench")).toBeTruthy();
    const surface = document.querySelector<HTMLElement>('.plugin-center-surface[data-plugin-id="colab"]');
    expect(surface).not.toBeNull();
    expect(surface?.hidden).toBe(false);
    expect(document.querySelector(".tab.on")).not.toBeNull();

    // Selecting another tab clears plugin query params, keeps the chosen tab active, and hides the keep-alive surface.
    act(() => {
      useTermStore.getState().setActiveTab("tab-b");
    });
    expect(readPluginRoute(window.location.search)).toBeNull();
    expect(useTermStore.getState().activeTabId).toBe("tab-b");
    expect(surface?.hidden).toBe(true);
    expect(surface?.style.display).toBe("none");
    expect(document.querySelector(".tab.on")).toBeNull();
    expect(document.querySelector(".tab")).not.toBeNull();

    // Clicking the inactive plugin tab reopens it instantly; closing it restores tab-b and unmounts the surface.
    act(() => {
      fireEvent.click(document.querySelector(".tab")!);
    });
    expect(readPluginRoute(window.location.search)).toEqual({
      pluginId: "colab",
      route: "overview",
    });
    expect(useTermStore.getState().activeTabId).toBe(colabTabId);
    expect(surface?.hidden).toBe(false);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
    });
    expect(readPluginRoute(window.location.search)).toBeNull();
    expect(useTermStore.getState().activeTabId).toBe("tab-b");
    expect(document.querySelector(".tab")).toBeNull();
    expect(screen.queryByTestId("colab-workbench")).toBeNull();
  });

  it("preserves unsaved form inputs and scoped route context inside keep-alive plugin pages across tab switches", () => {
    mockCenterPages.database = function StatefulDbPage() {
      const [sql, setSql] = useState("");
      const surface = useContext(PluginSurfaceContext);
      return (
        <div>
          <input
            aria-label="sql-editor"
            value={sql}
            onChange={(e) => setSql(e.target.value)}
          />
          <span data-testid="scoped-search">{surface?.search ?? ""}</span>
        </div>
      );
    };

    render(<TabHost />);
    act(() => {
      pluginNavigate(pluginUrl("database", "query", { dbConn: "analytics" }));
    });

    const input = screen.getByLabelText("sql-editor") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "SELECT * FROM events WHERE active = 1;" } });
    expect(input.value).toBe("SELECT * FROM events WHERE active = 1;");
    expect(screen.getByTestId("scoped-search").textContent).toContain("dbConn=analytics");

    // Switch to a session tab: global URL clears, but keep-alive surface retains both SQL draft and scoped search.
    act(() => {
      useTermStore.getState().setActiveTab("tab-a");
    });
    expect(window.location.search).toBe("");
    expect(screen.getByTestId("scoped-search").textContent).toContain("plugin=database");
    expect(screen.getByTestId("scoped-search").textContent).toContain("dbConn=analytics");

    // Switch back to the database plugin tab: unsaved SQL draft is untouched.
    act(() => {
      useTermStore.getState().setActiveTab(makePluginTabId("database", "main"));
    });
    expect((screen.getByLabelText("sql-editor") as HTMLInputElement).value).toBe(
      "SELECT * FROM events WHERE active = 1;",
    );
    expect(new URLSearchParams(window.location.search).get("dbConn")).toBe("analytics");
  });

  it("keeps multiple different plugins open side by side and restores each tab's own query parameters", () => {
    render(<TabHost />);

    act(() => {
      pluginNavigate(pluginUrl("rebased", "commit", { git: "/tmp/repo-alpha" }));
    });
    act(() => {
      pluginNavigate(pluginUrl("database", "query", { dbConn: "staging" }));
    });

    const gitTabId = makePluginTabId("rebased", "main");
    const dbTabId = makePluginTabId("database", "main");
    expect(useTermStore.getState().openTabs).toEqual(["tab-a", "tab-b", gitTabId, dbTabId]);
    expect(useTermStore.getState().activeTabId).toBe(dbTabId);
    expect(document.querySelectorAll(".tab")).toHaveLength(2);
    expect(document.querySelectorAll(".tab.on")).toHaveLength(1);

    // Switching back to Git restores its repository parameter and clears Database's parameter.
    act(() => {
      useTermStore.getState().setActiveTab(gitTabId);
    });
    expect(useTermStore.getState().activeTabId).toBe(gitTabId);
    expect(new URLSearchParams(window.location.search).get("git")).toBe("/tmp/repo-alpha");
    expect(new URLSearchParams(window.location.search).get("dbConn")).toBeNull();
    expect(document.querySelectorAll(".tab.on")).toHaveLength(1);
  });

  it("never double-highlights a managed plugin tab reporting active:true after focus moves to a session tab", () => {
    mockManagedPluginIds.add("database");
    mockHostedPluginTabs = [{ pluginId: "database", tab: { id: "db-1", active: true } }];
    render(<TabHost />);

    // Database plugin opens and publishes active: true while on ?plugin=database.
    act(() => {
      window.history.pushState(null, "", "/?plugin=database&pluginRoute=overview");
      useTermStore.getState().syncManagedPluginTabs(
        "database",
        [
          {
            subKey: "db-1",
            label: "Database",
            active: true,
            href: "/?plugin=database&pluginRoute=overview",
            route: "overview",
            params: {},
            onActivate: () => {},
            onClose: () => {},
          },
        ],
        true,
      );
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    const dbTabId = makePluginTabId("database", "db-1");
    expect(useTermStore.getState().activeTabId).toBe(dbTabId);
    expect(document.querySelectorAll(".tab.on")).toHaveLength(1);

    // User switches to session tab-b; plugin fails to reset active: false and even re-emits active: true.
    act(() => {
      useTermStore.getState().setActiveTab("tab-b");
      useTermStore.getState().syncManagedPluginTabs(
        "database",
        [
          {
            subKey: "db-1",
            label: "Database",
            active: true,
            href: "/?plugin=database&pluginRoute=overview",
            route: "overview",
            params: {},
            onActivate: () => {},
            onClose: () => {},
          },
        ],
        false,
      );
    });
    expect(useTermStore.getState().activeTabId).toBe("tab-b");
    expect(document.querySelectorAll(".tab.on")).toHaveLength(0);
    expect(document.querySelectorAll(".tab")).toHaveLength(1);
  });

  it("switches cleanly between Memory and Plugin overlays without bouncing back to a session tab", () => {
    const colabTabId = makePluginTabId("colab", "main");
    render(<TabHost />);

    act(() => {
      memoryNavigate(memoryUrl("notebooks"));
    });
    expect(useTermStore.getState().activeTabId).toBeNull();
    expect(new URLSearchParams(window.location.search).get("memory")).toBe("notebooks");

    // Memory -> Plugin: Memory clears without restoring tab-a.
    act(() => {
      pluginNavigate(pluginUrl("colab", "overview"));
    });
    expect(new URLSearchParams(window.location.search).get("memory")).toBeNull();
    expect(readPluginRoute(window.location.search)?.pluginId).toBe("colab");
    expect(useTermStore.getState().activeTabId).toBe(colabTabId);
    expect(screen.getByTestId("colab-workbench")).toBeTruthy();

    // Plugin -> Memory: Plugin yields focus without restoring tab-a, hiding its keep-alive surface.
    act(() => {
      memoryNavigate(memoryUrl("collections"));
    });
    expect(readPluginRoute(window.location.search)).toBeNull();
    expect(new URLSearchParams(window.location.search).get("memory")).toBe("collections");
    expect(useTermStore.getState().activeTabId).toBeNull();
    const surface = document.querySelector<HTMLElement>('.plugin-center-surface[data-plugin-id="colab"]');
    expect(surface?.hidden).toBe(true);
  });

  it("closes PluginTab and restores the prior tab when closed via requestClosePluginTab", () => {
    const colabTabId = makePluginTabId("colab", "main");
    render(<TabHost />);

    act(() => {
      pluginNavigate(pluginUrl("colab", "overview"));
    });
    expect(useTermStore.getState().activeTabId).toBe(colabTabId);
    expect(document.querySelector(".tab.on")).not.toBeNull();

    act(() => {
      requestClosePluginTab("colab");
    });
    expect(readPluginRoute(window.location.search)).toBeNull();
    expect(useTermStore.getState().activeTabId).toBe("tab-a");
    expect(document.querySelector(".tab")).toBeNull();
  });

  it("contains a plugin render crash inside the plugin surface instead of covering the whole window", () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockCenterPages.colab = () => {
      throw new Error("boom from plugin");
    };
    try {
      render(<TabHost />);
      act(() => {
        pluginNavigate(pluginUrl("colab", "overview"));
      });
      const surface = document.querySelector(".plugin-center-surface");
      expect(surface).not.toBeNull();
      expect(screen.getByText("boom from plugin")).toBeTruthy();
      expect(surface!.contains(screen.getByText("boom from plugin"))).toBe(true);
      expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    } finally {
      errSpy.mockRestore();
    }
  });

  it("restores and keeps PluginTab open after direct URL refresh when plugins load asynchronously", () => {
    window.history.replaceState(null, "", "/?plugin=colab&pluginRoute=overview");
    mockPluginsList = [];
    const { rerender } = render(<TabHost />);
    expect(document.querySelector(".tab.on")).toBeNull();

    // Simulate async pluginList() completion after initial mount.
    mockPluginsList = [mockPluginSummary];
    rerender(<TabHost />);
    expect(document.querySelector(".tab.on")).not.toBeNull();

    // Switching away via browser history keeps the plugin tab open in the background.
    act(() => {
      window.history.pushState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(document.querySelector(".tab")).not.toBeNull();
    expect(document.querySelector(".tab.on")).toBeNull();
  });
});
