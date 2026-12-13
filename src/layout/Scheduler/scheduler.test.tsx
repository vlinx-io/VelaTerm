import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import {
  readSchedulerRoute,
  schedulerNavigate,
  schedulerRouteHidesRightPanel,
  schedulerUrl,
} from "./navigation";
import { SchedulerRoute } from "./SchedulerRoute";
import { SchedulerTab } from "./SchedulerTab";
import { useSchedulerTab } from "./useSchedulerTab";
import { useTermStore } from "../../store/termStore";
import * as schedulerIpc from "../../ipc/scheduler";
import * as launchIpc from "../../ipc/launch";

vi.mock("../../ipc/scheduler", async () => {
  const actual = await vi.importActual<typeof import("../../ipc/scheduler")>("../../ipc/scheduler");
  return {
    ...actual,
    listScheduledTasks: vi.fn(),
    getScheduledTask: vi.fn(),
    createScheduledTask: vi.fn(),
    updateScheduledTask: vi.fn(),
    toggleScheduledTask: vi.fn(),
    deleteScheduledTask: vi.fn(),
    runScheduledTaskNow: vi.fn(),
    cancelScheduledRun: vi.fn(),
    listScheduledRuns: vi.fn(),
    previewCronExpression: vi.fn(),
    onSchedulerChanged: vi.fn(),
  };
});

vi.mock("../../ipc/launch", async () => {
  const actual = await vi.importActual<typeof import("../../ipc/launch")>("../../ipc/launch");
  return {
    ...actual,
    launchOptions: vi.fn(),
    launchModels: vi.fn(),
  };
});

describe("scheduler URL routing", () => {
  const originalLocation = window.location;

  afterEach(() => {
    Object.defineProperty(window, "location", {
      value: originalLocation,
      writable: true,
      configurable: true,
    });
    window.history.replaceState(null, "", "/");
  });

  it("clears scheduler query params using full url.href under tauri://localhost without trailing slash", () => {
    Object.defineProperty(window, "location", {
      value: new URL("tauri://localhost?scheduler=task/t1&schedulerKind=agent"),
      writable: true,
      configurable: true,
    });
    expect(schedulerUrl(null)).toBe("tauri://localhost");
    expect(schedulerUrl("overview")).toBe("tauri://localhost?scheduler=overview");
  });

  it("parses overview, new, task, and edit routes and hides right panel", () => {
    expect(readSchedulerRoute("")).toBeNull();
    expect(readSchedulerRoute("?scheduler=overview")).toEqual({ view: "overview" });
    expect(readSchedulerRoute("?scheduler=new&schedulerKind=agent")).toEqual({
      view: "new",
      presetKind: "agent",
    });
    expect(readSchedulerRoute("?scheduler=task/abc")).toEqual({ view: "task", taskId: "abc" });
    expect(readSchedulerRoute("?scheduler=edit/abc")).toEqual({ view: "edit", taskId: "abc" });
    expect(schedulerRouteHidesRightPanel("?scheduler=overview")).toBe(true);
    expect(schedulerRouteHidesRightPanel("")).toBe(false);
  });
});

describe("SchedulerRoute & SchedulerTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, "", "/");
    useTermStore.setState({ openTabs: [], activeTabId: null, activeSessionId: null, projects: [], sessions: [] });
    vi.mocked(schedulerIpc.onSchedulerChanged).mockResolvedValue(() => {});
    vi.mocked(schedulerIpc.listScheduledRuns).mockResolvedValue([]);
    vi.mocked(schedulerIpc.previewCronExpression).mockResolvedValue({
      valid: true,
      nextRuns: [1800000000],
    });
    vi.mocked(launchIpc.launchOptions).mockResolvedValue([
      {
        id: "antigravity",
        label: "Antigravity",
        installed: true,
        effortFlag: null,
        effortLevels: ["low", "medium", "high"],
        supportsChat: true,
      },
      {
        id: "claude",
        label: "Claude",
        installed: true,
        effortFlag: null,
        effortLevels: ["low", "medium", "high"],
        supportsChat: true,
      },
    ] as never);
    vi.mocked(launchIpc.launchModels).mockResolvedValue({
      models: [],
      effortLevels: ["low", "medium", "high"],
    } as never);
  });

  it("renders command and Antigravity agent tasks in overview and mounts SchedulerTab", async () => {
    vi.mocked(schedulerIpc.listScheduledTasks).mockResolvedValue([
      {
        id: "t-cmd",
        name: "Disk Check",
        description: "Check disk space",
        enabled: true,
        taskKind: "command",
        scheduleKind: "cron",
        cronExpr: "0 9 * * *",
        intervalSecs: null,
        onceAt: null,
        missedPolicy: "skip",
        projectId: null,
        cwd: "/tmp",
        command: "df -h",
        shell: null,
        env: {},
        timeoutSecs: 60,
        agentKind: null,
        agentPrompt: null,
        agentModel: null,
        agentEffort: null,
        agentPermissionMode: null,
        sessionMode: "new",
        targetSessionId: null,
        nextRunAt: 1800000000,
        lastRunAt: 1799900000,
        lastStatus: "success",
        lastRunId: "r1",
        lastError: null,
        runCount: 3,
        createdAt: 1799800000,
        updatedAt: 1799900000,
      },
      {
        id: "t-agy",
        name: "Antigravity Daily Audit",
        description: "Review recent changes",
        enabled: true,
        taskKind: "agent",
        scheduleKind: "interval",
        cronExpr: null,
        intervalSecs: 3600,
        onceAt: null,
        missedPolicy: "run_once",
        projectId: null,
        cwd: null,
        command: null,
        shell: null,
        env: {},
        timeoutSecs: 300,
        agentKind: "antigravity",
        agentPrompt: "Summarize open PRs",
        agentModel: "neon",
        agentEffort: "high",
        agentPermissionMode: null,
        sessionMode: "reuse",
        targetSessionId: "s-agy-1",
        nextRunAt: 1800003600,
        lastRunAt: null,
        lastStatus: null,
        lastRunId: null,
        lastError: null,
        runCount: 0,
        createdAt: 1799800000,
        updatedAt: 1799800000,
      },
    ]);

    function Harness() {
      useSchedulerTab();
      return (
        <>
          <SchedulerTab />
          <SchedulerRoute />
        </>
      );
    }

    schedulerNavigate(schedulerUrl("overview"), true);
    render(<Harness />);

    await waitFor(() => {
      expect(screen.getByText("Disk Check")).toBeTruthy();
      expect(screen.getByText("Antigravity Daily Audit")).toBeTruthy();
    });

    // Clicking "New Command Task" navigates to the create form.
    fireEvent.click(screen.getByRole("button", { name: /New Command Task/i }));
    await waitFor(() => {
      expect(screen.getByText("New Scheduled Task")).toBeTruthy();
    });
  });
});
