import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrchestrationInfoResult } from "../ipc/launch";
import type { Session, SessionRuntime } from "../types";

const mocks = vi.hoisted(() => ({
  planExecuteInfo: vi.fn<(sessionId: string) => Promise<OrchestrationInfoResult>>(),
  openSession: vi.fn(),
  store: {
    sessions: [] as Session[],
    runtimes: {} as Record<string, SessionRuntime>,
    openSession: vi.fn(),
  },
}));

vi.mock("../i18n", () => ({
  t: (key: string, ...args: unknown[]) =>
    args.length ? `${key}:${args.join(",")}` : key,
  useT: () => (key: string, ...args: unknown[]) =>
    args.length ? `${key}:${args.join(",")}` : key,
}));
vi.mock("./Backdrop", () => ({
  Backdrop: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("../ipc/launch", () => ({
  planExecuteInfo: mocks.planExecuteInfo,
}));
vi.mock("../store/termStore", () => {
  const useTermStore = Object.assign(
    (selector: (state: typeof mocks.store) => unknown) => selector(mocks.store),
    { getState: () => mocks.store },
  );
  return { useTermStore };
});
vi.mock("../platform", () => ({
  platform: { clipboard: { writeText: vi.fn(() => Promise.resolve()) } },
}));

import { OrchestrationInfoModal } from "./OrchestrationInfoModal";

function openInfoRoute(sessionId: string) {
  window.history.replaceState(null, "", `/?orchestrationInfo=${encodeURIComponent(sessionId)}`);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

describe("OrchestrationInfoModal", () => {
  beforeEach(() => {
    mocks.planExecuteInfo.mockReset();
    mocks.openSession.mockReset();
    mocks.store.openSession = mocks.openSession;
    mocks.store.sessions = [
      { id: "s-plan", name: "Command Agy", kind: "antigravity", engine: "chat" } as unknown as Session,
      { id: "s-rev", name: "Audit Claude", kind: "claude", engine: "chat" } as unknown as Session,
      { id: "s-exec-1", name: "Exec Codex", kind: "codex", engine: "chat" } as unknown as Session,
      { id: "s-exec-2", name: "Exec Agy", kind: "antigravity", engine: "chat" } as unknown as Session,
      { id: "s-owner", name: "Initiator", kind: "claude", engine: "chat" } as unknown as Session,
    ];
    mocks.store.runtimes = {
      "s-plan": { status: "running", agent: "antigravity", agentState: "waiting", workflowWait: "children" },
      "s-exec-1": { status: "running", agent: "codex", agentState: "working" },
    };
    window.history.replaceState(null, "", "/");
  });

  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("renders command, review, split execution, and initiator sessions and opens a peer session", async () => {
    mocks.planExecuteInfo.mockResolvedValueOnce({
      sessionId: "s-plan",
      workflows: [
        {
          id: "run-1",
          state: "reviewing",
          round: 2,
          reviewEnabled: true,
          reviewStatus: "pending",
          splitTasks: true,
          worktreeMode: "each",
          task: "Implement split workflow feature",
          summary: "Waiting for independent review",
          summaryTruncated: false,
          config: { plan: {}, exec: {}, review: {} },
          currentRoles: ["planner"],
          planner: {
            id: "s-plan",
            name: "Command Agy",
            kind: "antigravity",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: "gemini-pro",
            effort: "high",
            running: true,
            agentState: "waiting",
            permissionPending: false,
            queued: 0,
          },
          reviewer: {
            id: "s-rev",
            name: "Audit Claude",
            kind: "claude",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: "claude-opus",
            effort: "high",
            running: true,
            agentState: "working",
            permissionPending: false,
            queued: 0,
          },
          owner: {
            id: "s-owner",
            name: "Initiator",
            kind: "claude",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: null,
            effort: null,
            running: false,
            agentState: null,
            permissionPending: false,
            queued: 0,
          },
          executor: null,
          tasks: [
            {
              runId: "task-1",
              name: "Backend API",
              state: "reviewing",
              round: 2,
              reviewStatus: "pending",
              summary: "",
              summaryTruncated: false,
              executor: {
                id: "s-exec-1",
                name: "Exec Codex",
                kind: "codex",
                engine: "chat",
                cwd: "/workspace/wt-1",
                worktreePath: "/workspace/wt-1",
                archived: false,
                model: "gpt-5",
                effort: "medium",
                running: true,
                agentState: "working",
                permissionPending: false,
                queued: 1,
              },
            },
            {
              runId: "task-2",
              name: "Frontend UI",
              state: "completed",
              round: 1,
              reviewStatus: "passed",
              summary: "",
              summaryTruncated: false,
              executor: {
                id: "s-exec-2",
                name: "Exec Agy",
                kind: "antigravity",
                engine: "chat",
                cwd: "/workspace/wt-2",
                worktreePath: "/workspace/wt-2",
                archived: true,
                model: null,
                effort: null,
                running: false,
                agentState: null,
                permissionPending: false,
                queued: 0,
              },
            },
          ],
        },
      ],
    });

    openInfoRoute("s-plan");
    render(<OrchestrationInfoModal />);

    await screen.findByText("Command Agy");
    expect(screen.getByText("Audit Claude")).toBeTruthy();
    expect(screen.getByText("Exec Codex")).toBeTruthy();
    expect(screen.getByText("Exec Agy")).toBeTruthy();
    expect(screen.getByText("Initiator")).toBeTruthy();
    expect(screen.getByText("orchInfo.executorCount:2")).toBeTruthy();
    expect(screen.getByText("orchInfo.currentSession")).toBeTruthy();
    expect(screen.getByText("orchInfo.archived")).toBeTruthy();
    expect(screen.getByText("Implement split workflow feature")).toBeTruthy();

    const openButtons = screen.getAllByRole("button", { name: "common.open" }) as HTMLButtonElement[];
    // Order: Command, Review, Exec 1, Exec 2 (archived -> disabled), Initiator.
    expect(openButtons).toHaveLength(5);
    expect(openButtons[3].disabled).toBe(true);
    expect(openButtons[1].disabled).toBe(false);

    fireEvent.click(openButtons[1]);
    expect(mocks.openSession).toHaveBeenCalledWith("s-rev");
    expect(new URL(window.location.href).searchParams.has("orchestrationInfo")).toBe(false);
  });

  it("switches between multiple workflows and shows pending/disabled review placeholders", async () => {
    mocks.planExecuteInfo.mockResolvedValueOnce({
      sessionId: "s-plan",
      workflows: [
        {
          id: "run-active",
          state: "planning",
          round: 0,
          reviewEnabled: true,
          reviewStatus: "pending",
          splitTasks: false,
          worktreeMode: "none",
          task: "Active task",
          summary: "",
          summaryTruncated: false,
          config: { plan: {}, exec: { agent: "codex", model: "gpt-5" }, review: { agent: "claude" } },
          currentRoles: ["planner"],
          planner: {
            id: "s-plan",
            name: "Command Agy",
            kind: "antigravity",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: null,
            effort: null,
            running: true,
            agentState: "working",
            permissionPending: false,
            queued: 0,
          },
          reviewer: null,
          owner: {
            id: "s-plan",
            name: "Command Agy",
            kind: "antigravity",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: null,
            effort: null,
            running: true,
            agentState: "working",
            permissionPending: false,
            queued: 0,
          },
          executor: null,
          tasks: [],
        },
        {
          id: "run-ended",
          state: "completed",
          round: 1,
          reviewEnabled: false,
          reviewStatus: "not_enabled",
          splitTasks: false,
          worktreeMode: null,
          task: "Finished task",
          summary: "All done",
          summaryTruncated: false,
          config: { plan: {}, exec: {} },
          currentRoles: ["planner"],
          planner: {
            id: "s-plan",
            name: "Command Agy",
            kind: "antigravity",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: null,
            effort: null,
            running: false,
            agentState: null,
            permissionPending: false,
            queued: 0,
          },
          reviewer: null,
          owner: null,
          executor: null,
          tasks: [],
        },
      ],
    });

    openInfoRoute("s-plan");
    render(<OrchestrationInfoModal />);

    await screen.findByText("orchInfo.reviewerPending");
    expect(screen.getByText("orchInfo.executorPending")).toBeTruthy();
    // Owner equals planner, so initiator role section must not be duplicated.
    expect(screen.queryByText("orchInfo.ownerRole")).toBeNull();

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    fireEvent.click(tabs[1]);

    await screen.findByText("orchInfo.reviewerDisabled");
    expect(screen.getByText("Finished task")).toBeTruthy();
    expect(screen.getByText("All done")).toBeTruthy();
  });

  it("shows a plain user-facing error without internal error text and retries cleanly", async () => {
    mocks.planExecuteInfo
      .mockRejectedValueOnce(new Error("SQLITE_BUSY: internal lock details"))
      .mockResolvedValueOnce({ sessionId: "s-plan", workflows: [] });

    openInfoRoute("s-plan");
    render(<OrchestrationInfoModal />);

    await screen.findByText("orchInfo.loadFailed");
    expect(screen.queryByText(/SQLITE_BUSY/)).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
    });
    await waitFor(() => expect(screen.getByText("orchInfo.empty")).toBeTruthy());
  });

  it("renders reported state and historical review status when reviewEnabled is false", async () => {
    mocks.planExecuteInfo.mockResolvedValueOnce({
      sessionId: "s-plan",
      workflows: [
        {
          id: "run-v2",
          state: "reported",
          round: 1,
          reviewEnabled: false,
          reviewStatus: "changes_requested",
          splitTasks: false,
          worktreeMode: "none",
          task: "Centralized v2 task",
          summary: "Changes requested on demand",
          summaryTruncated: false,
          config: { protocolVersion: 2, plan: {}, exec: {} },
          currentRoles: ["planner"],
          planner: {
            id: "s-plan",
            name: "Command Agy",
            kind: "antigravity",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: null,
            effort: null,
            running: true,
            agentState: "waiting",
            permissionPending: false,
            queued: 0,
          },
          reviewer: {
            id: "s-rev",
            name: "Audit Claude",
            kind: "claude",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: null,
            effort: null,
            running: false,
            agentState: "waiting",
            permissionPending: false,
            queued: 0,
          },
          owner: null,
          executor: {
            id: "s-exec-1",
            name: "Exec Codex",
            kind: "codex",
            engine: "chat",
            cwd: "/workspace",
            worktreePath: null,
            archived: false,
            model: null,
            effort: null,
            running: false,
            agentState: "waiting",
            permissionPending: false,
            queued: 0,
          },
          tasks: [],
        },
      ],
    });

    openInfoRoute("s-plan");
    render(<OrchestrationInfoModal />);

    await screen.findByText("orchInfo.state.reported");
    expect(screen.getByText("orchInfo.reviewStatus.changesRequested")).toBeTruthy();
  });
});
