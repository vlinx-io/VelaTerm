import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useTermStore } from "../store/termStore";
import { handleMobileBack } from "./backStack";

vi.mock("../layout/CenterPane/session/TaskView", () => ({
  TaskView: ({ tab }: { tab: { id: string; sessionId: string; taskId: string } }) => (
    <div data-testid="mock-task-view">{`${tab.sessionId}:${tab.taskId}`}</div>
  ),
}));

import { MobileTaskSheet } from "./MobileTaskSheet";

beforeEach(() => {
  useTermStore.setState({
    activeTabId: null,
    taskTabs: {},
  });
});

afterEach(() => {
  cleanup();
});

describe("MobileTaskSheet", () => {
  it("renders Antigravity, Claude, and OpenCode background task tabs and closes via Back claim", () => {
    for (const [sid, taskId, desc] of [
      ["agy-1", "subagent-1", "Antigravity codebase researcher"],
      ["claude-1", "task-2", "Claude background test runner"],
      ["opencode-1", "job-3", "OpenCode build worker"],
    ] as const) {
      const tabId = `task:${sid}:${taskId}`;
      useTermStore.setState({
        activeTabId: tabId,
        taskTabs: {
          [tabId]: {
            id: tabId,
            sessionId: sid,
            taskId,
            title: desc,
            taskType: "local_agent",
            seed: {
              task_id: taskId,
              task_type: "local_agent",
              description: desc,
              status: "running",
            },
          },
        },
      });
      const { unmount } = render(<MobileTaskSheet sessionId={sid} />);
      expect(screen.getByRole("dialog", { name: desc })).toBeTruthy();
      expect(screen.getByTestId("mock-task-view").textContent).toBe(`${sid}:${taskId}`);

      let handled = false;
      act(() => {
        handled = handleMobileBack();
      });
      expect(handled).toBe(true);
      expect(useTermStore.getState().taskTabs[tabId]).toBeUndefined();
      unmount();
    }
  });

  it("closes when tapping the Back button", () => {
    const tabId = "task:agy-2:wf-1";
    useTermStore.setState({
      activeTabId: tabId,
      taskTabs: {
        [tabId]: {
          id: tabId,
          sessionId: "agy-2",
          taskId: "wf-1",
          title: "Antigravity workflow",
          taskType: "local_workflow",
          seed: {
            task_id: "wf-1",
            task_type: "local_workflow",
            description: "Antigravity workflow",
            status: "running",
          },
        },
      },
    });
    render(<MobileTaskSheet sessionId="agy-2" />);
    fireEvent.click(screen.getByRole("button"));
    expect(useTermStore.getState().taskTabs[tabId]).toBeUndefined();
  });
});
