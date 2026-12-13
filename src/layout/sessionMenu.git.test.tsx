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
});
