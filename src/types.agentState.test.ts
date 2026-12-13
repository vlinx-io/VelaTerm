//! State categories behind the sidebar dots, the status filters, and the status bar counts.

import { describe, expect, it } from "vitest";
import { countByAgentState, effectiveStatus, matchesAgentState, type SessionRuntime } from "./types";

const runtime = (agentState: SessionRuntime["agentState"]): SessionRuntime =>
  ({ status: "running", agent: "claude", agentState }) as SessionRuntime;

describe("background agent state", () => {
  it("counts as background only once its reply has been read", () => {
    expect(matchesAgentState("background", "background", false)).toBe(true);
    expect(matchesAgentState("background", "background", true)).toBe(false);
    expect(matchesAgentState("asking", "background", true)).toBe(true);
    expect(matchesAgentState("working", "background", false)).toBe(false);
    expect(matchesAgentState("waiting", "background", false)).toBe(false);
  });

  it("puts each session in exactly one count", () => {
    const sessions = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const runtimes = {
      a: runtime("background"),
      b: runtime("background"),
      c: runtime("working"),
      d: runtime("waiting"),
    };
    expect(countByAgentState(sessions, runtimes, { b: 1 })).toEqual({
      working: 1,
      asking: 1,
      waiting: 1,
      background: 1,
    });
  });

  it("projects v2 active executors strictly to working or reported and excludes v2 workers from asking counts", () => {
    expect(
      effectiveStatus({
        status: "running",
        agent: "claude",
        agentState: "working",
        workflowWait: "exec_active",
      }),
    ).toBe("working");
    expect(
      effectiveStatus({
        status: "running",
        agent: "codex",
        agentState: "asking",
        workflowWait: "exec_active",
      }),
    ).toBe("working");
    expect(
      effectiveStatus({
        status: "running",
        agent: "antigravity",
        agentState: "waiting",
        workflowWait: "exec_active",
      }),
    ).toBe("reported");
    expect(
      effectiveStatus({
        status: "exited",
        agent: "claude",
        agentState: "waiting",
        workflowWait: "exec_active",
      }),
    ).toBe("reported");
    expect(
      effectiveStatus({
        status: "idle",
        agent: "antigravity",
        agentState: null,
        workflowWait: "exec_standby",
      }),
    ).toBe("awaiting_parent");

    expect(matchesAgentState("asking", "asking", true, "exec_active")).toBe(false);
    expect(matchesAgentState("asking", "asking", true, "exec_standby")).toBe(false);
    expect(matchesAgentState("asking", "asking", true, "reviewer")).toBe(false);

    const sessions = [{ id: "plan" }, { id: "exec1" }, { id: "exec2" }, { id: "rev" }];
    const runtimes: Record<string, SessionRuntime> = {
      plan: { status: "running", agent: "claude", agentState: "asking", workflowWait: "children" },
      exec1: { status: "running", agent: "codex", agentState: "asking", workflowWait: "exec_active" },
      exec2: { status: "exited", agent: "antigravity", agentState: "waiting", workflowWait: "exec_active" },
      rev: { status: "running", agent: "claude", agentState: "waiting", workflowWait: "reviewer" },
    };
    expect(
      countByAgentState(sessions, runtimes, { plan: 1, exec1: 1, exec2: 1, rev: 1 }),
    ).toEqual({
      working: 1,
      asking: 1,
      waiting: 0,
      background: 0,
    });
  });
});
