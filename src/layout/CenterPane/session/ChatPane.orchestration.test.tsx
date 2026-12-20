import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatEvent, ChatSnapshot, DelegatedChatPermission } from "../../../ipc/chat";

vi.mock("../../../ipc/transport", async (original) => ({
  ...(await original<typeof import("../../../ipc/transport")>()),
  invoke: vi.fn(),
  listen: vi.fn(),
  onTransportDisconnect: vi.fn(() => () => {}),
  onTransportReconnect: vi.fn(() => () => {}),
}));
vi.mock("./engineSwitch", () => ({ useEngineSwitch: () => ({ switchTo: vi.fn(), confirm: null }) }));

import { invoke, listen } from "../../../ipc/transport";
import { COMPOSER_CHIP_IDS } from "../../../store/settings";
import { useTermStore } from "../../../store/termStore";
import { ChatPane } from "./ChatPane";
import { clearChatCache } from "./chatCache";
import { useOutbox } from "./outbox";

describe("ChatPane centralized orchestration v2", () => {
  const listenersByChannel = new Map<string, Set<(event: ChatEvent) => void>>();
  let snapshotOverrides: Partial<ChatSnapshot> = {};

  function emitChat(sessionId: string, event: ChatEvent) {
    const channel = `chat://event/${sessionId}`;
    listenersByChannel.get(channel)?.forEach((cb) => cb(event));
  }

  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    document.documentElement.dataset.theme = "light";
    clearChatCache();
    useOutbox.setState({ sessions: {} });
    listenersByChannel.clear();
    snapshotOverrides = {};
    vi.mocked(invoke).mockReset();
    vi.mocked(listen).mockImplementation((name, callback) => {
      let set = listenersByChannel.get(name);
      if (!set) {
        set = new Set();
        listenersByChannel.set(name, set);
      }
      const listener = callback as (event: ChatEvent) => void;
      set.add(listener);
      return Promise.resolve(() => {
        set?.delete(listener);
      });
    });

    useTermStore.setState({
      markdownComposer: false,
      chatModel: "claude-sonnet",
      chatModelByKind: { claude: "claude-sonnet", codex: "gpt-5", antigravity: "gemini-pro" },
      chatEffortByModel: {},
      runtimes: {},
      agentDefaults: {},
      composerInlineChips: [...COMPOSER_CHIP_IDS],
      chatImageMaxMb: 2,
    });

    vi.mocked(invoke).mockImplementation((command, args) => {
      if (command === "agent_permission_catalog") {
        return Promise.resolve({
          modes: ["plan", "default", "acceptEdits", "bypassPermissions"],
          selected: "default",
        }) as Promise<never>;
      }
      if (command === "chat_snapshot") {
        return Promise.resolve({
          submissionReceipts: true,
          running: false,
          model: "claude-sonnet",
          mode: "default",
          rows: [],
          queue: [],
          permissions: [],
          commands: [],
          configKeys: [],
          ...snapshotOverrides,
        }) as Promise<never>;
      }
      if (command === "chat_models") {
        return Promise.resolve([
          { id: "claude-sonnet", label: "Sonnet", description: "", effortLevels: ["high"] },
        ]) as Promise<never>;
      }
      if (command === "plan_execute_info") {
        return Promise.resolve({
          sessionId: (args as { sessionId: string }).sessionId,
          workflows: [
            {
              id: "wf-v2",
              state: "executing",
              round: 1,
              reviewEnabled: false,
              reviewStatus: "not_enabled",
              splitTasks: false,
              worktreeMode: "none",
              task: "Build centralized orchestration",
              summary: "",
              summaryTruncated: false,
              config: { protocolVersion: 2, plan: {}, exec: {} },
              currentRoles: ["executor"],
              planner: {
                id: "plan-1",
                name: "Command Hub",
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
              reviewer: null,
              owner: null,
              executor: null,
              tasks: [],
            },
          ],
        }) as Promise<never>;
      }
      return Promise.resolve(undefined) as Promise<never>;
    });
  });

  afterEach(cleanup);

  it("renders delegated child runtime permission cards in the command session and responds directly to the child session", async () => {
    const delegated: DelegatedChatPermission = {
      sessionId: "exec-1",
      sessionName: "Backend Worker",
      role: "executor",
      taskName: "API Implementation",
      cwd: "/workspace/backend",
      request: {
        id: "perm-cmd-42",
        subtype: "can_use_tool",
        tool_name: "Bash",
        description: "Run integration tests",
        input: { command: "cargo test --lib" },
        permission_suggestions: [
          {
            type: "addRules",
            behavior: "allow",
            destination: "session",
            rules: [{ toolName: "Bash", ruleContent: "cargo test:*" }],
          },
        ],
      },
    };
    snapshotOverrides = { delegatedPermissions: [delegated] };

    const openSpy = vi.spyOn(useTermStore.getState(), "openSession").mockImplementation(() => {});

    render(
      <ChatPane
        session={{
          id: "plan-1",
          projectId: "proj-1",
          name: "Command Hub",
          kind: "claude",
          engine: "chat",
          collapsed: false,
          sortOrder: 0,
          createdAt: 0,
        }}
        area={{}}
        hidden={false}
        focused
        multi={false}
        onActivate={() => {}}
        onSplit={() => {}}
        onClose={() => {}}
      />,
    );

    await screen.findByText(/Execution session “Backend Worker” is requesting runtime permission/);
    expect(screen.getByText("API Implementation")).toBeTruthy();
    expect(screen.getByText("backend")).toBeTruthy();
    expect(screen.getByText(/Standing allow rules apply only to session/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Open execution session" }));
    expect(openSpy).toHaveBeenCalledWith("exec-1");

    fireEvent.click(screen.getByRole("button", { name: "Allow" }));
    await waitFor(() => {
      const call = vi
        .mocked(invoke)
        .mock.calls.find(([cmd]) => cmd === "chat_permission");
      expect(call).toBeTruthy();
      expect(call?.[1]).toMatchObject({
        sessionId: "exec-1",
        requestId: "perm-cmd-42",
        allow: true,
      });
    });
    await waitFor(() => {
      expect(
        screen.queryByText(/Execution session “Backend Worker” is requesting runtime permission/),
      ).toBeNull();
    });

    // Live delegatedPermission and delegatedPermissionResolved events update the pane immediately.
    await act(async () => {
      emitChat("plan-1", {
        type: "delegatedPermission",
        delegated: {
          ...delegated,
          sessionId: "rev-1",
          sessionName: "Security Audit",
          role: "reviewer",
          request: {
            id: "perm-rev-9",
            subtype: "can_use_tool",
            tool_name: "Bash",
            description: "Inspect git diff",
            input: { command: "git status" },
          },
        },
      });
    });
    await screen.findByText(/Security Audit/);
    expect(screen.getByRole("button", { name: "Open review session" })).toBeTruthy();

    await act(async () => {
      emitChat("plan-1", {
        type: "delegatedPermissionResolved",
        sessionId: "rev-1",
        id: "perm-rev-9",
      });
    });
    await waitFor(() => {
      expect(screen.queryByText(/Security Audit/)).toBeNull();
    });
    openSpy.mockRestore();
  });

  it("soft-locks the composer on active v2 execution sessions with jump and temporary unlock controls", async () => {
    useTermStore.setState({
      runtimes: {
        "exec-1": {
          status: "running",
          agent: "antigravity",
          agentState: "working",
          workflowWait: "exec_active",
        },
      },
    });
    const openSpy = vi.spyOn(useTermStore.getState(), "openSession").mockImplementation(() => {});

    render(
      <ChatPane
        session={{
          id: "exec-1",
          projectId: "proj-1",
          parentSessionId: "plan-1",
          name: "Exec Agy",
          kind: "antigravity",
          engine: "chat",
          collapsed: false,
          sortOrder: 0,
          createdAt: 0,
        }}
        area={{}}
        hidden={false}
        focused
        multi={false}
        onActivate={() => {}}
        onSplit={() => {}}
        onClose={() => {}}
      />,
    );

    await screen.findByText(/coordinated by the command session/);
    expect(document.querySelector(".sv-composer")).toBeNull();

    const jumpBtn = await screen.findByRole("button", { name: "Go to command session" });
    fireEvent.click(jumpBtn);
    expect(openSpy).toHaveBeenCalledWith("plan-1");

    // Temporarily unlock input -> composer mounts alongside return/lock banner.
    fireEvent.click(screen.getByRole("button", { name: "Unlock input temporarily" }));
    expect(document.querySelector(".sv-composer")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Back to command session" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Lock input" }));
    expect(document.querySelector(".sv-composer")).toBeNull();
    openSpy.mockRestore();
  });

  it("shows the Tasks chip inside the executor lock bar only while background tasks exist", async () => {
    snapshotOverrides = { running: true, backgroundTasks: [] };
    useTermStore.setState({
      runtimes: {
        "exec-1": {
          status: "running",
          agent: "antigravity",
          agentState: "working",
          workflowWait: "exec_active",
        },
      },
    });
    const openTaskSpy = vi.spyOn(useTermStore.getState(), "openTaskTab").mockImplementation(() => {});

    render(
      <ChatPane
        session={{
          id: "exec-1",
          projectId: "proj-1",
          parentSessionId: "plan-1",
          name: "Exec Agy",
          kind: "antigravity",
          engine: "chat",
          collapsed: false,
          sortOrder: 0,
          createdAt: 0,
        }}
        area={{}}
        hidden={false}
        focused
        multi={false}
        onActivate={() => {}}
        onSplit={() => {}}
        onClose={() => {}}
      />,
    );

    const lockBar = await screen.findByRole("region", { name: /coordinated by the command session/ });
    expect(lockBar.querySelector(".sv-chip")).toBeNull();

    // Background task starts -> Tasks chip appears in the lock bar with the running badge.
    const task = {
      task_id: "bg-render-1",
      task_type: "local_bash",
      description: "batch_render.py (1-50)",
      status: "running",
      finished: false,
      can_stop: false,
    };
    await act(async () => {
      emitChat("exec-1", {
        type: "extras",
        extras: { backgroundTasks: [task] },
      });
    });

    const tasksBtn = await screen.findByRole("button", { name: /Tasks/ });
    expect(lockBar.contains(tasksBtn)).toBe(true);
    expect(tasksBtn.classList.contains("sv-tasks-running")).toBe(true);
    expect(tasksBtn.querySelector(".sv-chip-badge")?.textContent).toBe("1");

    fireEvent.click(tasksBtn);
    const taskItem = await screen.findByText("batch_render.py (1-50)");
    fireEvent.click(taskItem);
    expect(openTaskSpy).toHaveBeenCalledWith("exec-1", task);

    // Once background tasks are pruned, the chip leaves the lock bar again.
    await act(async () => {
      emitChat("exec-1", {
        type: "extras",
        extras: { backgroundTasks: [] },
      });
    });
    expect(screen.queryByRole("button", { name: /Tasks/ })).toBeNull();
    openTaskSpy.mockRestore();
  });

  it("lets users inspect and stop Claude background tasks directly from the executor lock bar", async () => {
    const task = {
      task_id: "bg-claude-1",
      task_type: "local_bash",
      description: "python3 batch_render.py",
      status: "running",
      finished: false,
      can_stop: true,
    };
    snapshotOverrides = { running: true, backgroundTasks: [task] };
    useTermStore.setState({
      runtimes: {
        "exec-claude": {
          status: "running",
          agent: "claude",
          agentState: "background",
          workflowWait: "exec_active",
        },
      },
    });

    render(
      <ChatPane
        session={{
          id: "exec-claude",
          projectId: "proj-1",
          parentSessionId: "plan-1",
          name: "Exec Claude",
          kind: "claude",
          engine: "chat",
          collapsed: false,
          sortOrder: 0,
          createdAt: 0,
        }}
        area={{}}
        hidden={false}
        focused
        multi={false}
        onActivate={() => {}}
        onSplit={() => {}}
        onClose={() => {}}
      />,
    );

    const lockBar = await screen.findByRole("region", { name: /coordinated by the command session/ });
    const tasksBtn = await screen.findByRole("button", { name: /Tasks/ });
    expect(lockBar.contains(tasksBtn)).toBe(true);

    fireEvent.click(tasksBtn);
    await screen.findByText("python3 batch_render.py");
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));

    await waitFor(() => {
      const stopCall = vi.mocked(invoke).mock.calls.find(([cmd]) => cmd === "chat_stop_task");
      expect(stopCall).toBeTruthy();
      expect(stopCall?.[1]).toMatchObject({ sessionId: "exec-claude", taskId: "bg-claude-1" });
    });
  });
});
