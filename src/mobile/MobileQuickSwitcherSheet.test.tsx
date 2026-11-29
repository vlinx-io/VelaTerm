import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTermStore } from "../store/termStore";
import type { Project, Session } from "../types";
import { handleMobileBack } from "./backStack";
import {
  MobileQuickSwitcherSheet,
  useOtherAttentionSummary,
} from "./MobileQuickSwitcherSheet";

const makeSession = (overrides: Partial<Session>): Session => ({
  id: "s1",
  projectId: "p1",
  groupId: null,
  name: "Shell",
  kind: "terminal",
  collapsed: false,
  sortOrder: 0,
  createdAt: 100,
  ...overrides,
});

function SummaryProbe({ currentId }: { currentId: string }) {
  const s = useOtherAttentionSummary(currentId);
  return <div data-testid="summary">{`${s.count}:${s.hasAsking}`}</div>;
}

describe("MobileQuickSwitcherSheet", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", new URL("/?view=mobile&session=s1", window.location.href).href);
    useTermStore.setState({
      projects: [{ id: "p1", name: "VelaRepo", rootPath: "/repo", collapsed: false, sortOrder: 0, createdAt: 0 } as Project],
      groups: [],
      sessions: [
        makeSession({ id: "s1", name: "Current Shell", kind: "terminal" }),
        makeSession({ id: "agy-ask", name: "AGY Approval", kind: "antigravity", engine: "chat", createdAt: 200 }),
        makeSession({ id: "claude-work", name: "Claude Build", kind: "claude", engine: "chat", createdAt: 300 }),
      ],
      runtimes: {
        s1: { status: "running" },
        "agy-ask": { status: "running", agent: "antigravity", agentState: "asking" },
        "claude-work": { status: "running", agent: "claude", agentState: "working" },
      },
      notifications: {
        "agy-ask": { count: 1, lastAt: 1 } as never,
      },
      clearNotification: vi.fn(),
    });
  });

  afterEach(cleanup);

  it("counts non-current attention sessions, filters by query, switches with replace history, and closes on Back", () => {
    const onClose = vi.fn();
    render(
      <>
        <SummaryProbe currentId="s1" />
        <MobileQuickSwitcherSheet open={true} currentSessionId="s1" onClose={onClose} />
      </>,
    );

    expect(screen.getByTestId("summary").textContent).toBe("1:true");
    expect(screen.getByText("Needs attention")).toBeTruthy();
    expect(screen.getByText("AGY Approval")).toBeTruthy();
    expect(screen.getByText("Claude Build")).toBeTruthy();
    expect(screen.getByText("Current")).toBeTruthy();

    // Filter down to Antigravity session
    const input = screen.getByPlaceholderText(/Search/i);
    fireEvent.change(input, { target: { value: "Approval" } });
    expect(screen.getByText("AGY Approval")).toBeTruthy();
    expect(screen.queryByText("Claude Build")).toBeNull();

    // Back claim closes the switcher cleanly
    act(() => {
      expect(handleMobileBack()).toBe(true);
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Selecting target session replaces current mobile session URL and clears unread notification
    fireEvent.click(screen.getByText("AGY Approval"));
    expect(useTermStore.getState().clearNotification).toHaveBeenCalledWith("agy-ask");
    expect(window.location.search).toContain("session=agy-ask");
  });
});
