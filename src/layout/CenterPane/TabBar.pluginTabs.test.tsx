// @vitest-environment jsdom
//! TabBar rendering coverage for first-class store pluginTabs: single-active-tab mutual exclusion,
//! multi-plugin coexistence beside session/document tabs, dirty indicator rendering, click activation,
//! and middle-click / close-button routing through termStore.

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storeState = vi.hoisted(() => ({
  shortcutOverrides: {},
  projects: [{ id: "project-1", name: "Workspace", rootPath: "/tmp/project" }],
  groups: [],
  sessions: [
    { id: "sess-new", name: "New Session", kind: "claude", projectId: "project-1", groupId: null },
    { id: "sess-db", name: "vlx-plugin-database", kind: "antigravity", projectId: "project-1", groupId: null },
  ],
  ephemeralSessions: {},
  openTabs: ["sess-new", "plugin:database:db-1", "plugin:rebased:main", "sess-db"],
  activeTabId: "sess-db",
  docTabs: {},
  browserTabs: {},
  taskTabs: {},
  newSessionTabs: {},
  pluginTabs: {
    "plugin:database:db-1": {
      id: "plugin:database:db-1",
      pluginId: "database",
      subKey: "db-1",
      managed: true,
      route: "query",
      params: { dbConn: "prod" },
      label: "Database",
      dirty: true,
    },
    "plugin:rebased:main": {
      id: "plugin:rebased:main",
      pluginId: "rebased",
      subKey: "main",
      managed: false,
      route: "commit",
      params: { git: "/tmp/vlx-term" },
    },
  },
  runtimes: {},
  notifications: {},
  setActiveTab: vi.fn(),
  closeTab: vi.fn(),
  requestCloseDocTab: vi.fn(),
  refreshDocTab: vi.fn(),
  newScratchTab: vi.fn(),
  newDocTab: vi.fn(),
  moveTabToBackground: vi.fn(),
  reorderTab: vi.fn(),
  renameScratch: vi.fn(),
  openBrowserTab: vi.fn(),
}));

vi.mock("../../i18n", () => ({ useT: () => (key: string) => key, getLocale: () => "en" }));
vi.mock("../../store/termStore", () => {
  const useTermStore = Object.assign(
    (selector: (state: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState },
  );
  return { useTermStore };
});
vi.mock("../../plugins/host", () => ({
  usePlugins: () => [
    {
      id: "database",
      name: "Database",
      enabled: true,
      ui: { rail: { labelKey: "db.title" }, centerPage: { tabTitleKey: "db.title" } },
    },
    {
      id: "rebased",
      name: "Git",
      enabled: true,
      ui: { rail: { labelKey: "git.title" }, centerPage: { tabTitleKey: "git.title" } },
    },
  ],
  useLoadedPlugin: () => null,
  translatePluginKey: (_id: string, key: string) => (key === "git.title" ? "Git" : key),
}));
vi.mock("../../components/Icons", () => ({
  default: new Proxy({}, { get: (_target, name) => () => <i data-icon={String(name)} /> }),
}));
vi.mock("../../components/StatusIndicator", () => ({ StatusIndicator: () => null }));
vi.mock("../../components/ContextMenu", () => ({ ContextMenu: () => null }));
vi.mock("../sessionMenu", () => ({
  useSessionMenu: () => ({
    buildSessionItems: vi.fn(() => []),
    buildScratchItems: vi.fn(() => []),
    shellSwitchItems: vi.fn(() => []),
    dialogs: null,
  }),
}));
vi.mock("../sessionViewers/sessionMeta", () => ({ SessionKindIcon: () => null }));
vi.mock("../../ipc/transport", () => ({ isTauri: false, isElectronShell: false, isRemoteWindow: false, isMac: false }));
vi.mock("../../platform", () => ({ env: { isElectron: false } }));
vi.mock("../../hooks/shortcutRegistry", () => ({ labelWithCombo: (label: string) => label }));
vi.mock("../../hooks/useKeyboardShortcuts", () => ({ DOC_EXPORT_PDF_EVENT: "doc-export-pdf" }));

import { TabBar } from "./TabBar";

function tab(name: string): HTMLElement {
  const el = screen.getByText(name).closest(".tab");
  if (!el) throw new Error(`no tab root for ${name}`);
  return el as HTMLElement;
}

describe("TabBar store-backed pluginTabs", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
    storeState.activeTabId = "sess-db";
    storeState.setActiveTab.mockClear();
    storeState.closeTab.mockClear();
  });

  it("highlights strictly the single activeTabId across mixed session and plugin tabs", () => {
    const { container } = render(<TabBar />);
    expect(tab("Database").classList.contains("on")).toBe(false);
    expect(tab("Git · vlx-term").classList.contains("on")).toBe(false);
    expect(tab("vlx-plugin-database").classList.contains("on")).toBe(true);
    expect(container.querySelectorAll(".tab.on")).toHaveLength(1);
    expect(tab("Database").querySelector('[title="tab.unsavedDot"]')).not.toBeNull();
  });

  it("activates and closes plugin tabs directly through termStore", () => {
    render(<TabBar />);
    fireEvent.click(tab("Database"));
    expect(storeState.setActiveTab).toHaveBeenCalledWith("plugin:database:db-1");

    fireEvent.click(tab("Git · vlx-term").querySelector(".x") as HTMLElement);
    expect(storeState.closeTab).toHaveBeenCalledWith("plugin:rebased:main");

    fireEvent.mouseDown(tab("Database"), { button: 1 });
    fireEvent.mouseUp(tab("Database"), { button: 1 });
    expect(storeState.closeTab).toHaveBeenCalledWith("plugin:database:db-1");
  });
});
