// @vitest-environment jsdom
//! Store-backed PluginTab tests: opening, multi-plugin coexistence, drag reordering with Cmd+1..9 and
//! Ctrl+Tab shortcut alignment, managed `setTabs` active-focus gating, closing back to the origin pane,
//! surviving tree refreshes and single-tab session opens, and staying out of published mirror layouts.

import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../ipc/commands", () => ({
  createWorktree: vi.fn(),
  getSessionCwd: vi.fn().mockResolvedValue(null),
  ptyKill: vi.fn().mockResolvedValue(undefined),
  ptyWrite: vi.fn().mockResolvedValue(undefined),
  listShells: vi.fn().mockResolvedValue([]),
}));
vi.mock("../ipc/tree", () => {
  const s = (id: string) => ({
    id,
    projectId: "p1",
    groupId: null,
    name: id,
    kind: "claude",
    shell: null,
    cwd: "/tmp",
    envJson: null,
    initCmd: null,
    hotkey: null,
    parentSessionId: null,
    collapsed: false,
    worktreePath: null,
    sortOrder: 0,
    createdAt: 0,
  });
  return {
    listTree: vi.fn().mockResolvedValue({
      projects: [
        { id: "p1", name: "P", rootPath: "/tmp", color: null, sortOrder: 0, collapsed: false, createdAt: 0 },
      ],
      groups: [],
      sessions: [s("A"), s("B")],
    }),
  };
});
vi.mock("../notify", () => ({
  notify: vi.fn(),
  getNotifyPermission: vi.fn().mockResolvedValue("granted"),
  requestNotifyPermission: vi.fn().mockResolvedValue("granted"),
  getEffectiveNotifyPermission: vi.fn().mockResolvedValue("granted"),
  requestEffectiveNotifyPermission: vi.fn().mockResolvedValue("granted"),
}));

import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";
import type { Session } from "../types";
import { buildMirrorLayout } from "./mirrorLayout";
import { makePluginTabId, parsePluginTabId, useTermStore } from "./termStore";

function mkSession(id: string): Session {
  return {
    id,
    projectId: "p1",
    groupId: null,
    name: id,
    kind: "claude",
    shell: null,
    cwd: "/tmp",
    envJson: null,
    initCmd: null,
    hotkey: null,
    parentSessionId: null,
    collapsed: false,
    worktreePath: null,
    sortOrder: 0,
    createdAt: 0,
  };
}

function seed() {
  useTermStore.setState({
    projects: [
      { id: "p1", name: "P", rootPath: "/tmp", color: null, sortOrder: 0, collapsed: false, createdAt: 0 },
    ],
    groups: [],
    sessions: [mkSession("A"), mkSession("B")],
    runtimes: { A: { status: "idle" }, B: { status: "idle" } },
    epochs: {},
    ephemeralSessions: {},
    pendingPrompts: {},
    openTabs: [],
    activeTabId: null,
    paneTrees: {},
    activeSessionId: null,
    focusedPaneId: null,
    liveTabs: [],
    pinnedTabs: [],
    docTabs: {},
    browserTabs: {},
    taskTabs: {},
    newSessionTabs: {},
    pluginTabs: {},
    notifications: {},
    singleTabMode: true,
  });
}

afterEach(() => {
  try {
    localStorage.clear();
  } catch {
    // Ignore when Node runs without a backing localStorage file.
  }
});

describe("first-class store pluginTabs", () => {
  it("parses plugin tab IDs safely", () => {
    expect(parsePluginTabId(makePluginTabId("database", "conn:1"))).toEqual({
      pluginId: "database",
      subKey: "conn:1",
    });
    expect(parsePluginTabId("plugin:")).toBeNull();
    expect(parsePluginTabId("plugin:database:")).toBeNull();
    expect(parsePluginTabId("sess-1")).toBeNull();
  });

  it("opens multiple plugin tabs, preserves return pane, and restores focus on close", () => {
    seed();
    useTermStore.getState().openSession("A");
    const originPane = useTermStore.getState().focusedPaneId;

    const gitTab = useTermStore.getState().upsertPluginTab({
      pluginId: "rebased",
      route: "commit",
      params: { git: "/tmp/repo" },
    });
    const dbTab = useTermStore.getState().upsertPluginTab({
      pluginId: "database",
      subKey: "q1",
      label: "Database",
      route: "query",
      params: { dbConn: "local" },
      dirty: true,
    });

    const st = useTermStore.getState();
    expect(st.openTabs).toEqual(["A", gitTab, dbTab]);
    expect(st.activeTabId).toBe(dbTab);
    expect(st.activeSessionId).toBeNull();
    expect(st.focusedPaneId).toBeNull();
    expect(st.pluginTabs[dbTab]).toMatchObject({
      pluginId: "database",
      subKey: "q1",
      dirty: true,
      returnTabId: "A",
      returnPaneId: originPane,
    });

    // Closing dbTab returns directly to origin session A; gitTab remains open in openTabs.
    useTermStore.getState().closeTab(dbTab);
    const afterDbClose = useTermStore.getState();
    expect(afterDbClose.openTabs).toEqual(["A", gitTab]);
    expect(afterDbClose.activeTabId).toBe("A");
    expect(afterDbClose.activeSessionId).toBe("A");
    expect(afterDbClose.focusedPaneId).toBe(originPane);
  });

  it("gates managed setTabs active flags on routeActive and invokes onClose once when closed", () => {
    seed();
    useTermStore.getState().openSession("A");
    const onClose = vi.fn();
    const onActivate = vi.fn();

    // Initial placeholder opened from URL before plugin entry script finishes loading.
    const placeholder = useTermStore.getState().upsertPluginTab({
      pluginId: "explorer",
      subKey: "main",
      route: "files",
    });
    useTermStore.getState().openSession("B", { newTab: true });
    // Reorder placeholder between A and B.
    useTermStore.getState().reorderTab(placeholder, "B", "before");
    expect(useTermStore.getState().openTabs).toEqual(["A", placeholder, "B"]);
    expect(useTermStore.getState().activeTabId).toBe("B");

    // Plugin finishes loading in background while user is on session B (routeActive = false):
    // placeholder slot is replaced in-place, and activeTabId stays on B despite active: true.
    useTermStore.getState().syncManagedPluginTabs(
      "explorer",
      [
        {
          subKey: "files",
          label: "workspace",
          active: true,
          href: "/?plugin=explorer&explorer=files",
          route: "files",
          params: { explorer: "files" },
          onActivate,
          onClose,
        },
      ],
      false,
    );
    const managedId = makePluginTabId("explorer", "files");
    expect(useTermStore.getState().openTabs).toEqual(["A", managedId, "B"]);
    expect(useTermStore.getState().activeTabId).toBe("B");

    // Closing the managed tab calls the plugin's onClose callback once and removes the tab.
    useTermStore.getState().closeTab(managedId);
    expect(onClose).toHaveBeenCalledOnce();
    expect(useTermStore.getState().openTabs).toEqual(["A", "B"]);
    expect(useTermStore.getState().pluginTabs[managedId]).toBeUndefined();
  });

  it("aligns Cmd/Ctrl+1..9 and Ctrl+Tab cycling with mixed session and plugin visual order", () => {
    seed();
    const { unmount } = renderHook(() => useKeyboardShortcuts());
    try {
      useTermStore.getState().openSession("A");
      const dbTab = useTermStore.getState().upsertPluginTab({
        pluginId: "database",
        subKey: "db-1",
        label: "Database",
      });
      useTermStore.getState().openSession("B", { newTab: true });
      // Visual strip order: [A, plugin:database:db-1, B], currently focused on B.
      expect(useTermStore.getState().openTabs).toEqual(["A", dbTab, "B"]);
      expect(useTermStore.getState().activeTabId).toBe("B");

      // Ctrl+2 selects the 2nd visible tab (the Database plugin tab, not session B).
      document.dispatchEvent(
        new KeyboardEvent("keydown", { key: "2", code: "Digit2", ctrlKey: true, bubbles: true, cancelable: true }),
      );
      expect(useTermStore.getState().activeTabId).toBe(dbTab);

      // Ctrl+Tab advances from Database plugin tab -> session B -> wraps to session A -> Database plugin tab.
      const pressTab = () =>
        document.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Tab", ctrlKey: true, bubbles: true, cancelable: true }),
        );
      pressTab();
      expect(useTermStore.getState().activeTabId).toBe("B");
      pressTab();
      expect(useTermStore.getState().activeTabId).toBe("A");
      pressTab();
      expect(useTermStore.getState().activeTabId).toBe(dbTab);
    } finally {
      unmount();
    }
  });

  it("survives loadTree reconciliation, resists single-tab session reuse, and stays out of mirror snapshots", async () => {
    seed();
    await useTermStore.getState().loadTree();
    useTermStore.getState().openSession("A");
    const dbTab = useTermStore.getState().upsertPluginTab({
      pluginId: "database",
      route: "query",
      params: { dbConn: "main" },
    });

    // Opening session B in singleTabMode reuses session slot A (moving A to liveTabs), never overwriting dbTab.
    useTermStore.getState().openSession("B");
    expect(useTermStore.getState().openTabs).toEqual(["B", dbTab]);

    // Subsequent tree refresh preserves dbTab.
    useTermStore.getState().setActiveTab(dbTab);
    await useTermStore.getState().loadTree();
    expect(useTermStore.getState().openTabs).toEqual(["B", dbTab]);
    expect(useTermStore.getState().activeTabId).toBe(dbTab);

    // Mirror layout omits client-local pluginTabs and publishes the remaining session tab as active.
    const snapshot = buildMirrorLayout(useTermStore.getState());
    expect(snapshot.center.openTabs).toEqual(["B"]);
    expect(snapshot.center.activeTabId).toBe("B");
  });
});
