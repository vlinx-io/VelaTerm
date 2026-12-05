// @vitest-environment jsdom
//! Coverage for `sidebarMode: "projects"` plugins (Rebased Git Workbench):
//! 1) ProjectTree in `section="plugin:rebased"` lists synced Projects & collections without sessions/groups,
//!    highlights the active `?git=<rootPath>` repository, and switches repositories via URL & inspectTarget;
//! 2) `refreshPlugins()` preserves `?plugin=rebased&pluginRoute=...&git=...` across live `revision` bumps
//!    (Reload or overwrite Install from Archive), clearing the route only on disable/uninstall;
//! 3) `RebasedPluginLink` renders only while the `rebased` plugin is installed and enabled.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PluginSummary } from "../ipc/plugins";

const mockPluginIpc = vi.hoisted(() => ({
  list: [] as PluginSummary[],
  assets: {} as Record<string, string>,
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count, getItemKey }: { count: number; getItemKey: (index: number) => string }) => ({
    getTotalSize: () => count * 28,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, key: getItemKey(index), start: index * 28 })),
    measureElement: () => {},
    measure: () => {},
    scrollToIndex: () => {},
  }),
}));

vi.mock("../ipc/plugins", () => ({
  pluginList: vi.fn(async () => mockPluginIpc.list),
  pluginReadAsset: vi.fn(async (_id: string, relPath: string) => ({
    content: mockPluginIpc.assets[relPath] ?? "",
    mimeType: relPath.endsWith(".css") ? "text/css" : "text/javascript",
    revision: mockPluginIpc.list[0]?.revision ?? 1,
  })),
  pluginInvoke: vi.fn(),
  pluginReload: vi.fn(),
  listenPluginsChanged: vi.fn(async () => () => {}),
  listenPluginEvent: vi.fn(async () => () => {}),
}));

vi.mock("../ipc/transport", async (original) => ({
  ...(await original<typeof import("../ipc/transport")>()),
  invoke: vi.fn().mockResolvedValue({ isRepo: false }),
  listen: vi.fn().mockResolvedValue(() => {}),
}));

import { setLang } from "../i18n";
import { LeftSidebar } from "../layout/LeftSidebar/LeftSidebar";
import { ProjectTree } from "../layout/LeftSidebar/ProjectTree";
import { SYSTEM_PROJECTS } from "../layout/LeftSidebar/systemCollections";
import { useTermStore } from "../store/termStore";
import { isProjectsPluginSection, refreshPlugins } from "./host";
import { pluginNavigate, pluginUrl } from "./navigation";
import { RebasedPluginLink } from "./rebasedLink";

function makeRebasedSummary(revision: number, enabled = true, version = "0.1.0"): PluginSummary {
  return {
    id: "rebased",
    name: "Rebased Git Workbench",
    version,
    description: "Git Workbench",
    source: "installed",
    path: "/tmp/plugins/rebased",
    enabled,
    status: enabled ? "running" : "disabled",
    lastError: null,
    revision,
    hasBackend: true,
    ui: {
      entry: "ui/entry.js",
      style: "ui/style.css",
      localesDir: "locales",
      rail: {
        labelKey: "gw.title",
        defaultRoute: "commit",
        separatorBefore: false,
        sidebarMode: "projects",
      },
      centerPage: {
        hidesRightPanel: false,
        tabTitleKey: "gw.tab",
      },
      diagnosticRedactedCommands: ["git_workbench"],
    },
    commands: ["git_workbench"],
    secretCommands: [],
    ptySchemes: [],
    cli: [],
    skills: [],
    installedAt: 1,
  };
}

let origCreateObjectUrl: typeof URL.createObjectURL;
let origRevokeObjectUrl: typeof URL.revokeObjectURL;

beforeEach(() => {
  origCreateObjectUrl = URL.createObjectURL;
  origRevokeObjectUrl = URL.revokeObjectURL;
  URL.createObjectURL = vi.fn(() => "data:text/javascript,export function activate(){return {};}");
  URL.revokeObjectURL = vi.fn();

  mockPluginIpc.list = [];
  mockPluginIpc.assets = {
    "locales/en.json": JSON.stringify({ "gw.title": "Git Workbench", "gw.tab": "Git" }),
    "ui/style.css": ".gw { display: flex; }",
    "ui/entry.js": "export function activate() { return {}; }",
  };
  setLang("en");
  window.history.replaceState(null, "", "/");
  useTermStore.setState({
    treeLoaded: true,
    projects: [
      { id: SYSTEM_PROJECTS, name: "Projects", rootPath: "", collapsed: false, collectionId: null },
      { id: "proj-a", name: "vlx-term", rootPath: "/Users/test/vlx-term", collapsed: false, collectionId: SYSTEM_PROJECTS },
      { id: "proj-b", name: "vlx-audit", rootPath: "/Users/test/vlx-audit", collapsed: false, collectionId: SYSTEM_PROJECTS },
    ] as never,
    groups: [
      { id: "grp-1", projectId: "proj-a", parentGroupId: null, name: "Feature Group", collapsed: false },
    ] as never,
    sessions: [
      { id: "sess-1", projectId: "proj-a", groupId: null, name: "Claude Session 1", kind: "claude" },
      { id: "sess-2", projectId: "proj-b", groupId: null, name: "Terminal 1", kind: "terminal" },
    ] as never,
    selection: [],
    inspectTarget: null,
  });
});

afterEach(async () => {
  cleanup();
  mockPluginIpc.list = [];
  await refreshPlugins();
  URL.createObjectURL = origCreateObjectUrl;
  URL.revokeObjectURL = origRevokeObjectUrl;
  window.history.replaceState(null, "", "/");
});

describe("projects-mode plugin sidebar and hot-reload lifecycle", () => {
  it("lists synced imported projects without sessions or groups, highlights active repo, and switches repos", async () => {
    mockPluginIpc.list = [makeRebasedSummary(1, true, "0.1.0")];
    await act(async () => {
      await refreshPlugins();
    });
    act(() => {
      pluginNavigate(
        pluginUrl("rebased", "commit", {
          git: "/Users/test/vlx-audit",
          gitRepo: "audit-repo-id",
          gitWorktree: "audit-wt-id",
          gitFile: "src/main.rs",
        }),
      );
    });

    const { container } = render(
      <ProjectTree
        section="plugin:rebased"
        view={{
          id: "v1",
          name: "Main",
          treeFilter: "",
          statusFilter: null,
          statusFilterIds: null,
          markFilter: null,
          collapsedOverrides: null,
        }}
        isPrimary
        onContext={() => {}}
        contextId={null}
        renamingId={null}
        renameVal=""
        renameError={null}
        setRenameVal={() => {}}
        commitRename={() => {}}
        cancelRename={() => {}}
        onAddSession={() => {}}
        onAddGroup={() => {}}
        onNewCollection={() => {}}
      />,
    );

    // Imported projects are rendered.
    expect(screen.getByText("vlx-term")).toBeTruthy();
    expect(screen.getByText("vlx-audit")).toBeTruthy();

    // Sessions and groups underneath those projects are hidden in projectsOnly mode.
    expect(screen.queryByText("Claude Session 1")).toBeNull();
    expect(screen.queryByText("Terminal 1")).toBeNull();
    expect(screen.queryByText("Feature Group")).toBeNull();

    // Active repository row carries the straight selection class `.sel` and `aria-selected="true"`.
    const auditRow = screen.getByText("vlx-audit").closest(".row.project");
    const termRow = screen.getByText("vlx-term").closest(".row.project");
    expect(auditRow?.classList.contains("sel")).toBe(true);
    expect(auditRow?.closest("[role='treeitem']")?.getAttribute("aria-selected")).toBe("true");
    expect(termRow?.classList.contains("sel")).toBe(false);
    expect(termRow?.closest("[role='treeitem']")?.getAttribute("aria-selected")).toBe("false");
    expect(container.querySelectorAll(".row.session").length).toBe(0);

    // Clicking another project switches `?git=<rootPath>`, strips stale repo-scoped `git*` params, and updates inspectTarget.
    await act(async () => {
      fireEvent.click(termRow!);
    });
    const switchedParams = new URLSearchParams(window.location.search);
    expect(switchedParams.get("git")).toBe("/Users/test/vlx-term");
    expect(switchedParams.get("gitRepo")).toBeNull();
    expect(switchedParams.get("gitWorktree")).toBeNull();
    expect(switchedParams.get("gitFile")).toBeNull();
    expect(useTermStore.getState().inspectTarget).toEqual({ id: "proj-a", kind: "project" });
    expect(termRow?.classList.contains("sel")).toBe(true);
    expect(auditRow?.classList.contains("sel")).toBe(false);
  });

  it("preserves ?plugin=rebased&git=... across hot-reload revision bumps and clears only on uninstall", async () => {
    mockPluginIpc.list = [makeRebasedSummary(1, true, "0.1.0")];
    await act(async () => {
      await refreshPlugins();
    });

    expect(isProjectsPluginSection("plugin:rebased")).toBe("rebased");

    // Open Rebased on /Users/test/vlx-audit.
    act(() => {
      pluginNavigate(
        pluginUrl("rebased", "commit", {
          git: "/Users/test/vlx-audit",
          gitRepo: "audit-repo-id",
          gitWorktree: "audit-wt-id",
          gitFile: "src/main.rs",
        }),
      );
    });
    expect(new URLSearchParams(window.location.search).get("plugin")).toBe("rebased");
    expect(new URLSearchParams(window.location.search).get("git")).toBe("/Users/test/vlx-audit");

    // Render RebasedPluginLink while enabled.
    const linkView = render(<RebasedPluginLink cwd="/Users/test/vlx-term">Open Rebased</RebasedPluginLink>);
    expect(screen.getByText("Open Rebased")).toBeTruthy();

    // Simulate hot-reload / overwrite upgrade bumping revision 1 -> 2.
    mockPluginIpc.assets["ui/style.css"] = ".gw { display: grid; }";
    mockPluginIpc.list = [makeRebasedSummary(2, true, "0.2.0")];
    await act(async () => {
      await refreshPlugins();
    });

    // Route must remain intact during hot-reload!
    expect(new URLSearchParams(window.location.search).get("plugin")).toBe("rebased");
    expect(new URLSearchParams(window.location.search).get("pluginRoute")).toBe("commit");
    expect(new URLSearchParams(window.location.search).get("git")).toBe("/Users/test/vlx-audit");
    expect(document.head.querySelector("style[data-vlx-plugin='rebased']")?.getAttribute("data-vlx-plugin-rev")).toBe("2");

    // Simulate uninstall: route clears cleanly and RebasedPluginLink hides itself.
    mockPluginIpc.list = [];
    await act(async () => {
      await refreshPlugins();
    });
    expect(window.location.search).toBe("");
    expect(linkView.container.textContent).toBe("");
  });

  it("expands projects lazily to display files and directories in sidebarMode: project-files", async () => {
    const { invoke } = await import("../ipc/transport");
    vi.mocked(invoke).mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "list_dir") {
        const p = String(args?.path ?? "");
        if (p === "/Users/test/vlx-audit") {
          return [
            { name: "src", isDir: true, isHidden: false, gitBadge: null },
            { name: "package.json", isDir: false, isHidden: false, gitBadge: "M" },
          ];
        }
        if (p === "/Users/test/vlx-audit/src") {
          return [{ name: "main.ts", isDir: false, isHidden: false, gitBadge: "A" }];
        }
      }
      return { isRepo: false };
    });

    const summary = makeRebasedSummary(1, true, "0.1.0");
    summary.ui!.rail!.sidebarMode = "project-files";
    mockPluginIpc.list = [summary];
    await act(async () => {
      await refreshPlugins();
    });
    expect(isProjectsPluginSection("plugin:rebased")).toBe("rebased");

    act(() => {
      pluginNavigate(pluginUrl("rebased", "log", { git: "/Users/test/vlx-audit" }));
    });

    await act(async () => {
      render(
        <ProjectTree
          section="plugin:rebased"
          childMode="files"
          view={{
            id: "v1",
            name: "Main",
            treeFilter: "",
            statusFilter: null,
            statusFilterIds: null,
            markFilter: null,
            collapsedOverrides: null,
          }}
          isPrimary
          onContext={() => {}}
          contextId={null}
          renamingId={null}
          renameVal=""
          renameError={null}
          setRenameVal={() => {}}
          commitRename={() => {}}
          cancelRename={() => {}}
          onAddSession={() => {}}
          onAddGroup={() => {}}
          onNewCollection={() => {}}
        />,
      );
    });

    // Active project auto-expands to show top-level folders & files instead of sessions.
    expect(await screen.findByText("src")).toBeTruthy();
    expect(screen.getByText("package.json")).toBeTruthy();
    expect(screen.queryByText("Terminal 1")).toBeNull();

    // Expanding the nested `src` folder lazily lists `main.ts`.
    await act(async () => {
      fireEvent.click(screen.getByText("src").closest(".row.file-entry")!);
    });
    expect(await screen.findByText("main.ts")).toBeTruthy();
  });

  it("opens files only on double-click when rail.fileOpenMode is double-click", async () => {
    const { invoke } = await import("../ipc/transport");
    vi.mocked(invoke).mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "list_dir") {
        const p = String(args?.path ?? "");
        if (p === "/Users/test/vlx-audit") {
          return [{ name: "package.json", isDir: false, isHidden: false, gitBadge: null }];
        }
      }
      return { isRepo: false };
    });

    const summary = makeRebasedSummary(1, true, "0.1.0");
    summary.id = "vlx-audit";
    summary.ui!.rail!.sidebarMode = "project-files";
    summary.ui!.rail!.fileOpenMode = "double-click";
    mockPluginIpc.list = [summary];
    await act(async () => {
      await refreshPlugins();
    });

    act(() => {
      pluginNavigate(pluginUrl("vlx-audit", "overview", { git: "/Users/test/vlx-audit" }));
    });

    await act(async () => {
      render(
        <ProjectTree
          section="plugin:vlx-audit"
          childMode="files"
          view={{
            id: "v1",
            name: "Main",
            treeFilter: "",
            statusFilter: null,
            statusFilterIds: null,
            markFilter: null,
            collapsedOverrides: null,
          }}
          isPrimary
          onContext={() => {}}
          contextId={null}
          renamingId={null}
          renameVal=""
          renameError={null}
          setRenameVal={() => {}}
          commitRename={() => {}}
          cancelRename={() => {}}
          onAddSession={() => {}}
          onAddGroup={() => {}}
          onNewCollection={() => {}}
        />,
      );
    });

    const fileRow = (await screen.findByText("package.json")).closest(".row.file-entry")!;

    // Single click only selects the row without leaving the audit plugin or opening a doc tab.
    await act(async () => {
      fireEvent.click(fileRow);
    });
    expect(Object.keys(useTermStore.getState().docTabs)).toHaveLength(0);
    expect(fileRow.className).toContain("sel");

    // Double click opens the file in a document tab.
    await act(async () => {
      fireEvent.doubleClick(fileRow);
    });
    expect(Object.values(useTermStore.getState().docTabs).some((t) => t.path === "/Users/test/vlx-audit/package.json")).toBe(true);
  });

  it("hides dotfiles and OS-hidden entries by default in project-files mode and reveals them when toggled", async () => {
    const { invoke } = await import("../ipc/transport");
    vi.mocked(invoke).mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "list_dir") {
        const p = String(args?.path ?? "");
        if (p === "/Users/test/vlx-audit") {
          return [
            { name: ".claude", isDir: true, isHidden: true, gitBadge: null },
            { name: ".env", isDir: false, isHidden: true, gitBadge: null },
            { name: "AppData", isDir: true, isHidden: true, gitBadge: null },
            { name: "src", isDir: true, isHidden: false, gitBadge: null },
            { name: "package.json", isDir: false, isHidden: false, gitBadge: null },
          ];
        }
        if (p === "/Users/test/vlx-audit/.claude") {
          return [{ name: "settings.json", isDir: false, isHidden: false, gitBadge: null }];
        }
      }
      return { isRepo: false };
    });

    const summary = makeRebasedSummary(1, true, "0.1.0");
    summary.ui!.rail!.sidebarMode = "project-files";
    mockPluginIpc.list = [summary];
    await act(async () => {
      await refreshPlugins();
    });

    useTermStore.setState({ showHiddenProjectFiles: false });
    act(() => {
      pluginNavigate(pluginUrl("rebased", "log", { git: "/Users/test/vlx-audit" }));
    });

    await act(async () => {
      render(
        <ProjectTree
          section="plugin:rebased"
          childMode="files"
          view={{
            id: "v1",
            name: "Main",
            treeFilter: "",
            statusFilter: null,
            statusFilterIds: null,
            markFilter: null,
            collapsedOverrides: null,
          }}
          isPrimary
          onContext={() => {}}
          contextId={null}
          renamingId={null}
          renameVal=""
          renameError={null}
          setRenameVal={() => {}}
          commitRename={() => {}}
          cancelRename={() => {}}
          onAddSession={() => {}}
          onAddGroup={() => {}}
          onNewCollection={() => {}}
        />,
      );
    });

    // Visible files render immediately; hidden dotfiles and OS-hidden folders stay hidden by default.
    expect(await screen.findByText("src")).toBeTruthy();
    expect(screen.getByText("package.json")).toBeTruthy();
    expect(screen.queryByText(".claude")).toBeNull();
    expect(screen.queryByText(".env")).toBeNull();
    expect(screen.queryByText("AppData")).toBeNull();

    // Enabling showHiddenProjectFiles reveals all hidden items and allows expanding hidden folders.
    await act(async () => {
      useTermStore.setState({ showHiddenProjectFiles: true });
    });
    expect(await screen.findByText(".claude")).toBeTruthy();
    expect(screen.getByText(".env")).toBeTruthy();
    expect(screen.getByText("AppData")).toBeTruthy();
    expect(screen.getByText(".env").closest(".row.file-entry")?.className).toContain("dimmed");

    await act(async () => {
      fireEvent.click(screen.getByText(".claude").closest(".row.file-entry")!);
    });
    expect(await screen.findByText("settings.json")).toBeTruthy();

    // Turning it back off hides both the hidden folder and its expanded descendants.
    await act(async () => {
      useTermStore.setState({ showHiddenProjectFiles: false });
    });
    expect(screen.queryByText(".claude")).toBeNull();
    expect(screen.queryByText("settings.json")).toBeNull();
    expect(screen.queryByText(".env")).toBeNull();
    expect(screen.getByText("src")).toBeTruthy();
  });

  it("renders a show/hide hidden files toggle in LeftSidebar for project-files mode", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    try {
    const { invoke } = await import("../ipc/transport");
    vi.mocked(invoke).mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === "list_dir") {
        const p = String(args?.path ?? "");
        if (p === "/Users/test/vlx-audit") {
          return [
            { name: ".agents", isDir: true, isHidden: true, gitBadge: null },
            { name: "src", isDir: true, isHidden: false, gitBadge: null },
          ];
        }
      }
      return { isRepo: false };
    });

    const summary = makeRebasedSummary(1, true, "0.1.0");
    summary.ui!.rail!.sidebarMode = "project-files";
    mockPluginIpc.list = [summary];
    await act(async () => {
      await refreshPlugins();
    });

    useTermStore.setState({
      showHiddenProjectFiles: false,
      sidebarTreeViews: [
        {
          id: "rebased-view",
          name: "Rebased",
          treeFilter: "",
          statusFilter: null,
          statusFilterIds: null,
          markFilter: null,
          collapsedOverrides: null,
        },
      ],
      sidebarTreeTabs: [
        {
          id: "tab-rebased",
          section: "plugin:rebased",
          root: { kind: "leaf", paneId: "p-rebased", viewId: "rebased-view" },
          activeViewId: "rebased-view",
        },
      ],
      primarySidebarTreeViewId: "rebased-view",
      activeSidebarTreeViewId: "rebased-view",
    });

    act(() => {
      pluginNavigate(pluginUrl("rebased", "log", { git: "/Users/test/vlx-audit" }));
    });

    await act(async () => {
      render(<LeftSidebar />);
    });

    expect(await screen.findByText("src")).toBeTruthy();
    expect(screen.queryByText(".agents")).toBeNull();

    const toggle = screen.getByRole("button", { name: "Show hidden files" });
    expect(toggle.closest(".sidebar-tree-search")).not.toBeNull();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    await act(async () => {
      fireEvent.click(toggle);
    });

    expect(await screen.findByText(".agents")).toBeTruthy();
    const hideBtn = screen.getByRole("button", { name: "Hide hidden files" });
    expect(hideBtn.getAttribute("aria-pressed")).toBe("true");
    expect(hideBtn.classList.contains("on")).toBe(true);

    await act(async () => {
      fireEvent.click(hideBtn);
    });

    expect(screen.queryByText(".agents")).toBeNull();
    expect(screen.getByRole("button", { name: "Show hidden files" }).getAttribute("aria-pressed")).toBe("false");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
