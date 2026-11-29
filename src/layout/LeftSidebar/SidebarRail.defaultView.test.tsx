// @vitest-environment jsdom
//! The activity bar's right-click menu chooses the view a launch opens on (including Knowledge Base,
//! Archived Sessions, and enabled rail plugins) and applies route-backed defaults on fresh launches.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockRailPlugins = vi.hoisted(() => ({ list: [] as Array<Record<string, unknown>> }));

vi.mock("../../ipc/transport", async (original) => ({
  ...(await original<typeof import("../../ipc/transport")>()),
  invoke: vi.fn().mockResolvedValue({ linked: false }),
  listen: vi.fn().mockResolvedValue(() => {}),
}));
vi.mock("../../ipc/commands", async (original) => ({
  ...(await original<typeof import("../../ipc/commands")>()),
  listShells: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../ipc/settingsSync", () => ({ pushSetting: vi.fn() }));
vi.mock("../../plugins/host", async (original) => ({
  ...(await original<typeof import("../../plugins/host")>()),
  useRailPlugins: () => mockRailPlugins.list,
}));

import { setLang } from "../../i18n";
import { loadSettings, SETTINGS_KEY } from "../../store/settings";
import { useTermStore } from "../../store/termStore";
import { SidebarRail } from "./SidebarRail";
import { sidebarTabOfView, sidebarTabSection } from "./sidebarTreeLayout";
import { SYSTEM_CHAT, SYSTEM_PROJECTS, SYSTEM_TASKS } from "./systemCollections";

const savedDefault = () => {
  const raw = localStorage.getItem(SETTINGS_KEY);
  return raw ? (JSON.parse(raw) as { defaultSidebarSection?: unknown }).defaultSidebarSection : undefined;
};

const currentSidebarSection = () => {
  const s = useTermStore.getState();
  return sidebarTabSection(
    sidebarTabOfView(s.sidebarTreeTabs, s.activeSidebarTreeViewId) ??
      sidebarTabOfView(s.sidebarTreeTabs, s.primarySidebarTreeViewId),
  );
};

beforeEach(() => {
  mockRailPlugins.list = [];
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  localStorage.removeItem(SETTINGS_KEY);
  window.history.replaceState(null, "", "/");
  setLang("en");
  useTermStore.setState({
    ...loadSettings(),
    treeLoaded: false,
    leftCollapsed: false,
    activeTabId: null,
    activeSessionId: null,
    inspectTarget: null,
    sidebarTreeViews: [{
      id: "main",
      name: "Main",
      treeFilter: "",
      statusFilter: null,
      statusFilterIds: null,
      markFilter: null,
      collapsedOverrides: null,
    }],
    primarySidebarTreeViewId: "main",
    activeSidebarTreeViewId: "main",
    sidebarTreeTabs: [{
      id: "tab-1",
      root: { kind: "leaf", paneId: "pane-1", viewId: "main" },
      activeViewId: "main",
      section: "projects",
    }],
    // The activity bar draws one button per section only when the backend provides the fixed collections.
    projects: [
      { id: SYSTEM_PROJECTS, name: "Projects", rootPath: "", collapsed: false, collectionId: null },
      { id: SYSTEM_TASKS, name: "Tasks", rootPath: "", collapsed: false, collectionId: null },
      { id: SYSTEM_CHAT, name: "Chat", rootPath: "", collapsed: false, collectionId: null },
      { id: "proj-1", name: "App", rootPath: "/tmp/app", collapsed: false, collectionId: SYSTEM_PROJECTS },
    ] as never,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem(SETTINGS_KEY);
  window.history.replaceState(null, "", "/");
});

describe("activity bar default view", () => {
  it("sets and clears the section a launch opens on, including Archive and rail plugins", async () => {
    mockRailPlugins.list = [{
      id: "rebased",
      name: "Rebased Git Workbench",
      enabled: true,
      ui: {
        rail: { labelKey: "gw.title", defaultRoute: "commit", sidebarMode: "projects" },
        centerPage: { hidesRightPanel: false, tabTitleKey: "gw.tab" },
      },
    }];
    await act(async () => render(<SidebarRail />));
    expect(useTermStore.getState().defaultSidebarSection).toBeNull();

    fireEvent.contextMenu(screen.getByTitle("Tasks"));
    await act(async () => fireEvent.click(screen.getByText("Set as default view")));
    expect(useTermStore.getState().defaultSidebarSection).toBe("tasks");
    expect(savedDefault()).toBe("tasks");
    // Choosing a default view does not move the sidebar; it only decides where the next launch starts.
    expect(currentSidebarSection()).toBe("projects");

    fireEvent.contextMenu(screen.getByTitle("Archived Sessions"));
    await act(async () => fireEvent.click(screen.getByText("Set as default view")));
    expect(useTermStore.getState().defaultSidebarSection).toBe("archive");
    expect(savedDefault()).toBe("archive");
    expect(window.location.search).toBe("");

    fireEvent.contextMenu(screen.getByTitle("Rebased Git Workbench"));
    await act(async () => fireEvent.click(screen.getByText("Set as default view")));
    expect(useTermStore.getState().defaultSidebarSection).toBe("plugin:rebased");
    expect(savedDefault()).toBe("plugin:rebased");
    expect(window.location.search).toBe("");

    fireEvent.contextMenu(screen.getByTitle("Rebased Git Workbench"));
    await act(async () => fireEvent.click(screen.getByText("Clear default view")));
    expect(useTermStore.getState().defaultSidebarSection).toBeNull();
    expect(savedDefault()).toBeNull();
  });

  it("offers default view for Knowledge Base and Archive, but not Mobile App", async () => {
    await act(async () => render(<SidebarRail />));

    fireEvent.contextMenu(screen.getByTitle("Knowledge Base"));
    await act(async () => fireEvent.click(screen.getByText("Set as default view")));
    expect(useTermStore.getState().defaultSidebarSection).toBe("knowledge");

    fireEvent.contextMenu(screen.getByTitle("Mobile App"));
    expect(screen.queryByText("Set as default view")).toBeNull();
    expect(screen.queryByText("Clear default view")).toBeNull();
  });

  it("opens Knowledge Base on a fresh launch when knowledge is the default view", async () => {
    useTermStore.setState({ defaultSidebarSection: "knowledge", treeLoaded: true });
    await act(async () => render(<SidebarRail />));

    expect(currentSidebarSection()).toBe("knowledge");
    expect(new URLSearchParams(window.location.search).get("memory")).toBe("notebooks");
  });

  it("opens a projects-mode rail plugin on the active repository on a fresh launch", async () => {
    mockRailPlugins.list = [{
      id: "rebased",
      name: "Rebased Git Workbench",
      enabled: true,
      ui: {
        rail: { labelKey: "gw.title", defaultRoute: "commit", sidebarMode: "projects" },
        centerPage: { hidesRightPanel: false, tabTitleKey: "gw.tab" },
      },
    }];
    useTermStore.setState({ defaultSidebarSection: "plugin:rebased", treeLoaded: true });
    await act(async () => render(<SidebarRail />));

    expect(currentSidebarSection()).toBe("plugin:rebased");
    const params = new URLSearchParams(window.location.search);
    expect(params.get("plugin")).toBe("rebased");
    expect(params.get("pluginRoute")).toBe("commit");
    expect(params.get("git")).toBe("/tmp/app");
  });

  it("does not override an explicit URL route on launch", async () => {
    mockRailPlugins.list = [{
      id: "rebased",
      name: "Rebased Git Workbench",
      enabled: true,
      ui: {
        rail: { labelKey: "gw.title", defaultRoute: "commit", sidebarMode: "projects" },
      },
    }];
    window.history.replaceState(null, "", "/?memory=notebooks");
    useTermStore.setState({ defaultSidebarSection: "plugin:rebased", treeLoaded: true });
    await act(async () => render(<SidebarRail />));

    expect(new URLSearchParams(window.location.search).get("memory")).toBe("notebooks");
    expect(new URLSearchParams(window.location.search).get("plugin")).toBeNull();
  });
});
