import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MergeModal } from "../components/MergeModal";
import { SwitchBranchDialog } from "./sessionMenuDialogs";

const cmdMocks = vi.hoisted(() => ({
  gitBranchList: vi.fn(),
  gitCheckoutBranch: vi.fn(),
  gitFetch: vi.fn(),
  gitPull: vi.fn(),
  gitPush: vi.fn(),
}));

const branchCacheMocks = vi.hoisted(() => ({
  peek: vi.fn<() => { isRepo: boolean } | undefined>(() => ({ isRepo: true })),
  prefetch: vi.fn(),
  refresh: vi.fn(),
  isGone: vi.fn<(path?: string | null) => boolean>(() => false),
}));

const platformMocks = vi.hoisted(() => ({
  copyText: vi.fn().mockResolvedValue(undefined),
  openDir: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../ipc/commands", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ipc/commands")>()),
  gitBranchList: cmdMocks.gitBranchList,
  gitCheckoutBranch: cmdMocks.gitCheckoutBranch,
  gitFetch: cmdMocks.gitFetch,
  gitPull: cmdMocks.gitPull,
  gitPush: cmdMocks.gitPush,
  listShells: vi.fn().mockResolvedValue([]),
  gitbashStatus: vi.fn().mockResolvedValue(null),
}));

vi.mock("../hooks/useGitBranch", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../hooks/useGitBranch")>()),
  peekGitBranchInfo: branchCacheMocks.peek,
  prefetchGitBranchInfo: branchCacheMocks.prefetch,
  refreshGitBranch: branchCacheMocks.refresh,
  isWorktreeGone: branchCacheMocks.isGone,
}));

vi.mock("../ipc/info", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ipc/info")>()),
  copyText: platformMocks.copyText,
  openDir: platformMocks.openDir,
}));

vi.mock("../ipc/events", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ipc/events")>()),
  onGitbashDownloadDone: () => Promise.resolve(() => {}),
}));

import { useTermStore } from "../store/termStore";
import { useSessionMenu } from "./sessionMenu";

describe("Git context menu and branch switching", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
    branchCacheMocks.peek.mockReturnValue({ isRepo: true });
    branchCacheMocks.isGone.mockReturnValue(false);
    useTermStore.setState({
      projects: [{ id: "proj-1", name: "Vela", rootPath: "/repos/vela", collapsed: false, sortOrder: 0, createdAt: 0 }],
      groups: [],
      sessions: [],
      ephemeralSessions: {},
      inspectTarget: null,
      inspectorTab: "info",
      rightCollapsed: true,
      mergeTarget: null,
    });
  });

  afterEach(cleanup);

  it("hides Git menu for known non-repositories and exposes unified Git actions for repositories", () => {
    const { result } = renderHook(() => useSessionMenu());

    branchCacheMocks.peek.mockReturnValueOnce({ isRepo: false });
    expect(
      result.current.buildGitItems({
        repoDir: "/not-a-repo",
        mergeTargetId: "proj-1",
        targetKind: "project",
      }),
    ).toEqual([]);

    branchCacheMocks.peek.mockReturnValueOnce({ isRepo: true });
    const items = result.current.buildGitItems({
      repoDir: "/repos/vela",
      mergeTargetId: "proj-1",
      targetKind: "project",
      displayName: "Vela",
    });
    expect(items).toHaveLength(1);
    const labels = (items[0].submenu ?? []).filter((i) => !i.separator).map((i) => i.label);
    expect(labels).toEqual([
      "Open Git panel",
      "View changes…",
      "Pull",
      "Push",
      "Fetch",
      "Switch / New branch…",
      "Merge…",
      "Delete worktree…",
    ]);
  });

  it("opens the right-hand Git panel and expands a collapsed right sidebar", () => {
    const { result } = renderHook(() => useSessionMenu());
    const items = result.current.buildGitItems({
      repoDir: "/repos/vela",
      mergeTargetId: "proj-1",
      targetKind: "project",
    });
    const openPanelItem = items[0].submenu?.find((i) => i.label === "Open Git panel");
    expect(openPanelItem).toBeTruthy();

    act(() => {
      openPanelItem?.onClick?.({} as React.MouseEvent);
    });

    const st = useTermStore.getState();
    expect(st.inspectTarget).toEqual({ id: "proj-1", kind: "project" });
    expect(st.inspectorTab).toBe("git");
    expect(st.rightCollapsed).toBe(false);
  });

  it("runs Pull / Push / Fetch with user-friendly diverged error mapping", async () => {
    cmdMocks.gitPull.mockRejectedValueOnce(new Error("fatal: Not possible to fast-forward, aborting."));
    const { result } = renderHook(() => useSessionMenu());
    const view = render(<>{result.current.dialogs}</>);

    const items = result.current.buildGitItems({
      repoDir: "/repos/vela",
      mergeTargetId: "proj-1",
      targetKind: "project",
    });
    const pullItem = items[0].submenu?.find((i) => i.label === "Pull");
    await act(async () => {
      pullItem?.onClick?.({} as React.MouseEvent);
    });
    view.rerender(<>{result.current.dialogs}</>);

    await waitFor(() => {
      expect(cmdMocks.gitPull).toHaveBeenCalledWith("/repos/vela", "ff-only");
      expect(
        screen.getByText(/Local and remote branches have diverged/i),
      ).toBeTruthy();
    });
    expect(screen.queryByText(/fatal:/i)).toBeNull();
  });

  it("switches existing branches and creates new branches in SwitchBranchDialog", async () => {
    cmdMocks.gitBranchList.mockResolvedValue({
      isRepo: true,
      current: "main",
      branches: [
        { name: "main", checkoutDir: "/repos/vela" },
        { name: "develop", checkoutDir: null },
        { name: "wt-branch", checkoutDir: "/repos/vela-wt" },
      ],
    });
    cmdMocks.gitCheckoutBranch.mockResolvedValue(undefined);
    const onSwitched = vi.fn();

    render(
      <SwitchBranchDialog
        repoDir="/repos/vela"
        displayName="Vela"
        onSwitched={onSwitched}
        onCancel={() => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Current branch: main/)).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Switch Branch" }));
    await waitFor(() => {
      expect(cmdMocks.gitCheckoutBranch).toHaveBeenCalledWith("/repos/vela", "develop", false, null);
      expect(onSwitched).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("tab", { name: "New Branch" }));
    fireEvent.change(screen.getByPlaceholderText("feat/my-change"), {
      target: { value: "feat/git-menu" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create & Switch" }));

    await waitFor(() => {
      expect(cmdMocks.gitCheckoutBranch).toHaveBeenCalledWith(
        "/repos/vela",
        "feat/git-menu",
        true,
        "main",
      );
    });
  });

  it("resolves project targets in MergeModal", async () => {
    cmdMocks.gitBranchList.mockResolvedValue({
      isRepo: true,
      current: "main",
      branches: [
        { name: "main", checkoutDir: "/repos/vela" },
        { name: "feature", checkoutDir: null },
      ],
    });
    useTermStore.setState({ mergeTarget: "proj-1" });

    render(<MergeModal />);

    await waitFor(() => {
      expect(cmdMocks.gitBranchList).toHaveBeenCalledWith("/repos/vela");
    });
  });

  it("resolves direct worktree directory targets in MergeModal", async () => {
    cmdMocks.gitBranchList.mockResolvedValue({
      isRepo: true,
      current: "vlx/feature-1",
      branches: [
        { name: "main", checkoutDir: "/repos/vela" },
        { name: "vlx/feature-1", checkoutDir: "/repos/vela/.vlx-worktrees/feature-1" },
      ],
    });
    useTermStore.setState({
      mergeTarget: { repoDir: "/repos/vela/.vlx-worktrees/feature-1", displayName: "feature-1" },
    });

    render(<MergeModal />);

    await waitFor(() => {
      expect(cmdMocks.gitBranchList).toHaveBeenCalledWith("/repos/vela/.vlx-worktrees/feature-1");
    });
  });

  it("builds worktree add and context menus that create sessions/terminals inside the worktree and run flat Git actions", async () => {
    const addSession = vi.fn().mockResolvedValue({ id: "created-1" });
    const openSession = vi.fn();
    const newScratchTab = vi.fn().mockResolvedValue(undefined);
    const openChanges = vi.fn();
    useTermStore.setState({
      addSession,
      openSession,
      newScratchTab,
      openChanges,
      projects: [{ id: "proj-1", name: "Vela", rootPath: "/repos/vela", collapsed: false, sortOrder: 0, createdAt: 0 }],
      groups: [{ id: "grp-1", projectId: "proj-1", parentGroupId: null, name: "Work", sortOrder: 0, collapsed: false, createdAt: 0 }],
    });
    const wt = {
      kind: "worktree" as const,
      id: "wt:grp-1:abc",
      path: "/repos/vela/.vlx-worktrees/feature-1",
      name: "feature-1",
      projectId: "proj-1",
      groupId: "grp-1",
      parentSessionId: null,
    };

    const { result } = renderHook(() => useSessionMenu());
    const addItems = result.current.buildWorktreeAddItems(wt);
    const agentGroup = addItems.find((i) => i.submenu && i.label === "More Agent Session");
    expect(agentGroup).toBeTruthy();

    // First-class agents (Claude, Codex, Antigravity) all create directly in the worktree keeping parent/group.
    for (const [label, kind] of [
      ["New Claude Session", "claude"],
      ["New Codex Session", "codex"],
      ["New Antigravity Session", "antigravity"],
    ] as const) {
      const entry = agentGroup?.submenu?.find((i) => i.label === label);
      expect(entry).toBeTruthy();
      await act(async () => {
        entry?.onClick?.({} as React.MouseEvent);
      });
      expect(addSession).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: "proj-1",
          groupId: "grp-1",
          parentSessionId: null,
          kind,
          cwd: wt.path,
          worktreePath: wt.path,
          worktreeBaseRef: null,
        }),
      );
    }

    // New Terminal opens directly in the worktree directory.
    const termItem = addItems.find((i) => i.label === "New Terminal");
    expect(termItem).toBeTruthy();
    await act(async () => {
      termItem?.onClick?.({} as React.MouseEvent);
    });
    expect(newScratchTab).toHaveBeenCalledWith({
      target: { projectId: "proj-1", groupId: "grp-1", sessionId: null },
      cwd: wt.path,
    });

    // Context menu exposes flat worktree and Git actions without nesting another Git submenu.
    const ctxItems = result.current.buildWorktreeItems(wt);
    const ctxLabels = ctxItems.filter((i) => !i.separator).map((i) => i.label);
    expect(ctxLabels).toContain("Copy worktree path");
    expect(ctxLabels).toContain("Open worktree folder");
    expect(ctxLabels).toContain("View changes…");
    expect(ctxLabels).toContain("Merge…");
    expect(ctxLabels).toContain("Delete worktree…");
    expect(ctxLabels).not.toContain("Git");

    act(() => {
      ctxItems.find((i) => i.label === "Copy worktree path")?.onClick?.({} as React.MouseEvent);
      ctxItems.find((i) => i.label === "Open worktree folder")?.onClick?.({} as React.MouseEvent);
      ctxItems.find((i) => i.label === "View changes…")?.onClick?.({} as React.MouseEvent);
      ctxItems.find((i) => i.label === "Merge…")?.onClick?.({} as React.MouseEvent);
    });
    expect(platformMocks.copyText).toHaveBeenCalledWith(wt.path);
    expect(platformMocks.openDir).toHaveBeenCalledWith(wt.path);
    expect(openChanges).toHaveBeenCalledWith(wt.path);
    expect(useTermStore.getState().mergeTarget).toEqual({ repoDir: wt.path, displayName: "feature-1" });
  });

  it("restricts collection-root worktrees to scratch terminals and falls back cleanly for gone worktrees", () => {
    useTermStore.setState({
      projects: [{ id: "col-1", name: "Collection", rootPath: "", collapsed: false, sortOrder: 0, createdAt: 0 }],
      groups: [],
    });
    const colWt = {
      kind: "worktree" as const,
      id: "wt:col-1:abc",
      path: "/repos/vela/.vlx-worktrees/feature-1",
      name: "feature-1",
      projectId: "col-1",
      groupId: null,
      parentSessionId: null,
    };

    const { result } = renderHook(() => useSessionMenu());
    const colAdd = result.current.buildWorktreeAddItems(colWt);
    expect(colAdd.map((i) => i.label)).toEqual(["New Terminal"]);

    branchCacheMocks.isGone.mockReturnValue(true);
    useTermStore.setState({
      projects: [{ id: "proj-1", name: "Vela", rootPath: "/repos/vela", collapsed: false, sortOrder: 0, createdAt: 0 }],
    });
    const goneWt = { ...colWt, projectId: "proj-1" };
    expect(result.current.buildWorktreeAddItems(goneWt)).toEqual([]);
    const goneCtx = result.current.buildWorktreeItems(goneWt).filter((i) => !i.separator).map((i) => i.label);
    expect(goneCtx).toEqual(["Copy worktree path", "Delete worktree…"]);
  });
});
