import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChangedFile } from "../../../ipc/commands";
import type { Session } from "../../../types";
import { groupChanges } from "./useGitPanel";
import { GitTab } from "./GitTab";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  run: vi.fn(),
  refresh: vi.fn(),
  panel: {} as Record<string, unknown>,
  prConfirmBeforeCreate: true,
  getGitStatus: vi.fn(),
  gitChangedFiles: vi.fn(),
  gitStage: vi.fn(),
  gitCommit: vi.fn(),
  gitPull: vi.fn(),
  gitPush: vi.fn(),
  gitDraftMessage: vi.fn(),
  gitDraftPullRequest: vi.fn(),
  gitBranchCompare: vi.fn(),
  gitPrProvider: vi.fn(),
  gitPrStatus: vi.fn(),
  gitOpenPullRequest: vi.fn(),
  external: vi.fn(),
}));

vi.mock("../../../i18n", () => ({
  useT: () => (key: string, ...args: unknown[]) => (args.length ? `${key}:${args.join(",")}` : key),
}));
vi.mock("../../../store/termStore", () => ({
  useTermStore: (select: (s: unknown) => unknown) =>
    select({
      openChanges: mocks.open,
      prConfirmBeforeCreate: mocks.prConfirmBeforeCreate,
      runtimes: {},
    }),
}));
vi.mock("../../../plugins/host", () => ({
  isPluginEnabled: () => false,
  usePlugins: () => [],
}));
vi.mock("./useRepoTarget", () => ({
  useRepoTarget: () => ({ repoPath: "/repo", repos: [], rescan: vi.fn(), select: vi.fn() }),
}));
vi.mock("./useGitPanel", async (original) => ({
  ...(await original<object>()),
  useGitPanel: () => mocks.panel,
}));
vi.mock("../../../ipc/info", () => ({
  copyText: vi.fn(),
  revealPath: vi.fn(),
  getGitStatus: mocks.getGitStatus,
}));
vi.mock("../../../ipc/commands", () => ({
  gitAbortOperation: vi.fn(),
  gitContinueOperation: vi.fn(),
  gitDiscard: vi.fn(),
  gitFetch: vi.fn(),
  gitUnstage: vi.fn(),
  gitLogPage: vi.fn().mockResolvedValue([]),
  gitStage: mocks.gitStage,
  gitCommit: mocks.gitCommit,
  gitPull: mocks.gitPull,
  gitPush: mocks.gitPush,
  gitChangedFiles: mocks.gitChangedFiles,
  gitDraftMessage: mocks.gitDraftMessage,
  gitDraftPullRequest: mocks.gitDraftPullRequest,
  gitBranchCompare: mocks.gitBranchCompare,
  gitPrProvider: mocks.gitPrProvider,
  gitPrStatus: mocks.gitPrStatus,
  gitOpenPullRequest: mocks.gitOpenPullRequest,
  removeWorktree: vi.fn(),
  deleteBranch: vi.fn(),
}));
vi.mock("../../../platform", () => ({ platform: { opener: { openExternal: mocks.external } } }));
vi.mock("../../../hooks/nativeViewSuspend", () => ({ useSuspendNativeViews: vi.fn() }));
vi.mock("../../../hooks/useGitBranch", () => ({ invalidateGitBranch: vi.fn() }));

const dirtyFile: ChangedFile = {
  path: "src/app.ts",
  originalPath: null,
  status: "modified",
  index: "",
  worktree: "modified",
  additions: 4,
  deletions: 1,
  binary: false,
  stagedAdditions: 0,
  stagedDeletions: 0,
  stagedBinary: false,
  unstagedAdditions: 4,
  unstagedDeletions: 1,
  unstagedBinary: false,
};

const stagedFile: ChangedFile = {
  ...dirtyFile,
  index: "modified",
  worktree: "",
};

const agySession = { id: "s1", kind: "antigravity", name: "AGY" } as unknown as Session;

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.prConfirmBeforeCreate = true;
  mocks.panel = {
    status: { isRepo: true, branch: "feat/auto-pr", head: "aaaa", upstream: null, ahead: 0, behind: 0, hasRemote: true },
    files: [dirtyFile],
    groups: groupChanges([dirtyFile]),
    busy: false,
    isRepo: true,
    err: "",
    actionErr: "",
    commitCount: 1,
    historyRefresh: 0,
    run: mocks.run,
    refresh: mocks.refresh,
    clearActionError: vi.fn(),
    truncated: false,
    ignoreSuggestion: null,
    ignoreFolder: vi.fn(),
    dismissIgnoreSuggestion: vi.fn(),
  };
  mocks.gitPrProvider.mockResolvedValue({ provider: "github", available: true, reason: "ok" });
  mocks.gitPrStatus.mockResolvedValue(null);
  mocks.gitStage.mockResolvedValue(undefined);
  mocks.gitCommit.mockResolvedValue(undefined);
  mocks.gitPush.mockResolvedValue(undefined);
  mocks.gitDraftMessage.mockResolvedValue("feat: wire auto PR");
  mocks.gitBranchCompare.mockResolvedValue({
    base: "origin/main",
    mergeBase: "0000",
    head: "bbbb",
    ahead: 1,
    behind: 0,
    candidates: ["origin/main", "main"],
    files: [stagedFile],
    suggestedTitle: "Fallback title",
    suggestedBody: "- fallback",
  });
  mocks.gitDraftPullRequest.mockResolvedValue({
    base: "origin/main",
    title: "Add automatic PR creation",
    body: "## Summary\n- Auto stage, commit, push, and draft",
    draft: false,
  });
  mocks.gitOpenPullRequest.mockResolvedValue({
    url: "https://github.com/acme/repo/pull/77",
    message: "Pull request opened.",
  });
});

it("runs stage -> AI commit -> push -> AI PR draft and opens the preview modal by default", async () => {
  mocks.getGitStatus
    .mockResolvedValueOnce({ isRepo: true, branch: "feat/auto-pr", head: "aaaa", upstream: null, ahead: 0, behind: 0, hasRemote: true })
    .mockResolvedValueOnce({ isRepo: true, branch: "feat/auto-pr", head: "aaaa", upstream: null, ahead: 0, behind: 0, hasRemote: true })
    .mockResolvedValueOnce({ isRepo: true, branch: "feat/auto-pr", head: "bbbb", upstream: null, ahead: 1, behind: 0, hasRemote: true });
  mocks.gitChangedFiles
    .mockResolvedValueOnce({ files: [dirtyFile], truncated: false })
    .mockResolvedValueOnce({ files: [stagedFile], truncated: false })
    .mockResolvedValueOnce({ files: [], truncated: false });

  render(<GitTab path="/repo" session={agySession} />);
  await act(async () => {});

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "git.pr.autoCreate" }));
  });

  expect(mocks.gitStage).toHaveBeenCalledWith("/repo", ["src/app.ts"]);
  expect(mocks.gitDraftMessage).toHaveBeenCalledWith("/repo", "antigravity");
  expect(mocks.gitCommit).toHaveBeenCalledWith("/repo", "feat: wire auto PR", false, null);
  expect(mocks.gitPush).toHaveBeenCalledWith("/repo", false);
  expect(mocks.gitDraftPullRequest).toHaveBeenCalledWith("/repo", "origin/main", "antigravity");
  expect(mocks.gitOpenPullRequest).not.toHaveBeenCalled();

  const dialog = screen.getByRole("dialog");
  const titleInput = dialog.querySelector('input[type="text"], input:not([type])') as HTMLInputElement;
  expect(titleInput.value).toBe("Add automatic PR creation");

  fireEvent.change(titleInput, { target: { value: "Edited PR title" } });
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "git.pr.open" }));
  });
  expect(mocks.gitOpenPullRequest).toHaveBeenCalledWith(
    "/repo",
    "origin/main",
    "Edited PR title",
    "## Summary\n- Auto stage, commit, push, and draft",
  );
  expect(screen.getByText("git.pr.opened")).toBeTruthy();
});

it("creates the PR directly without a modal when prConfirmBeforeCreate is false", async () => {
  mocks.prConfirmBeforeCreate = false;
  mocks.getGitStatus.mockResolvedValue({
    isRepo: true,
    branch: "feat/auto-pr",
    head: "bbbb",
    upstream: "origin/feat/auto-pr",
    ahead: 1,
    behind: 0,
    hasRemote: true,
  });
  mocks.gitChangedFiles.mockResolvedValue({ files: [], truncated: false });

  render(<GitTab path="/repo" session={agySession} />);
  await act(async () => {});

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "git.pr.autoCreate" }));
  });

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(mocks.gitOpenPullRequest).toHaveBeenCalledWith(
    "/repo",
    "origin/main",
    "Add automatic PR creation",
    "## Summary\n- Auto stage, commit, push, and draft",
  );
  fireEvent.click(screen.getByText("git.pr.opened"));
  expect(mocks.external).toHaveBeenCalledWith("https://github.com/acme/repo/pull/77");
});

it("refuses to auto-merge a diverged branch and surfaces a clear error", async () => {
  mocks.getGitStatus.mockResolvedValue({
    isRepo: true,
    branch: "feat/auto-pr",
    head: "bbbb",
    upstream: "origin/feat/auto-pr",
    ahead: 2,
    behind: 1,
    hasRemote: true,
  });
  mocks.gitChangedFiles.mockResolvedValue({ files: [], truncated: false });

  render(<GitTab path="/repo" session={agySession} />);
  await act(async () => {});

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "git.pr.autoCreate" }));
  });

  expect(mocks.gitPull).not.toHaveBeenCalled();
  expect(mocks.gitOpenPullRequest).not.toHaveBeenCalled();
  expect(screen.getByText("git.pr.autoDiverged")).toBeTruthy();
});

it("falls back to commit suggestions in preview mode when AI PR drafting fails and supports regeneration", async () => {
  mocks.getGitStatus.mockResolvedValue({
    isRepo: true,
    branch: "feat/auto-pr",
    head: "bbbb",
    upstream: "origin/feat/auto-pr",
    ahead: 0,
    behind: 0,
    hasRemote: true,
  });
  mocks.gitChangedFiles.mockResolvedValue({ files: [], truncated: false });
  mocks.gitDraftPullRequest
    .mockRejectedValueOnce(new Error("CLI timed out"))
    .mockResolvedValueOnce({
      base: "origin/main",
      title: "Regenerated title",
      body: "## Summary\n- Regenerated",
      draft: true,
    });

  render(<GitTab path="/repo" session={agySession} />);
  await act(async () => {});

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "git.pr.autoCreate" }));
  });

  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("CLI timed out")).toBeTruthy();
  const titleInput = dialog.querySelector('input[type="text"], input:not([type])') as HTMLInputElement;
  expect(titleInput.value).toBe("Fallback title");

  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "git.pr.generateAi" }));
  });

  const updatedInput = screen.getByRole("dialog").querySelector('input[type="text"], input:not([type])') as HTMLInputElement;
  expect(updatedInput.value).toBe("Regenerated title");
});
