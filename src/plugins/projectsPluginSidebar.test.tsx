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
});
