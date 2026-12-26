//! Verify borderless workflow glyphs and color tokens across StatusIndicator, StatusDot, and SessionStatusBadge.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionRuntime } from "../types";

const storeState = vi.hoisted(() => ({
  runtimes: {} as Record<string, SessionRuntime>,
  notifications: {} as Record<string, { title: string; body: string }>,
  quietViewedIndicator: false,
}));

vi.mock("../i18n", () => ({
  t: (key: string) => key,
  useT: () => (key: string) => key,
}));

vi.mock("../store/termStore", () => ({
  useTermStore: (selector: (s: typeof storeState) => unknown) => selector(storeState),
}));

import { SessionStatusBadge } from "./SessionStatusBadge";
import { StatusDot } from "./StatusDot";
import { StatusIndicator } from "./StatusIndicator";

afterEach(() => {
  cleanup();
  storeState.runtimes = {};
  storeState.notifications = {};
  storeState.quietViewedIndicator = false;
});

describe("StatusIndicator workflow glyphs", () => {
  it("renders cyan waving three dots for awaiting_children", () => {
    const { container } = render(<StatusIndicator status="awaiting_children" />);
    const el = container.querySelector(".status-glyph.st-workflow-children");
    expect(el).not.toBeNull();
    expect(el?.getAttribute("title")).toBe("status.awaitingChildren");
    expect(el?.querySelectorAll("i")).toHaveLength(3);
  });

  it("renders a steady green check mark for reported", () => {
    const { container } = render(<StatusIndicator status="reported" />);
    const el = container.querySelector(".status-glyph.st-workflow-reported");
    expect(el).not.toBeNull();
    expect(el?.getAttribute("title")).toBe("status.reported");
    expect(el?.querySelector("svg path")).not.toBeNull();
  });

  it("renders slate pause bars for awaiting_parent", () => {
    const { container } = render(<StatusIndicator status="awaiting_parent" />);
    const el = container.querySelector(".status-glyph.st-workflow-standby");
    expect(el).not.toBeNull();
    expect(el?.getAttribute("title")).toBe("status.awaitingParent");
    expect(el?.querySelectorAll("svg rect")).toHaveLength(2);
  });

  it("shows a fast portal tooltip on hover and suppresses native title while visible", () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<StatusIndicator status="awaiting_parent" />);
      const el = container.querySelector(".status-glyph.st-workflow-standby") as HTMLElement;
      expect(el.getAttribute("title")).toBe("status.awaitingParent");

      fireEvent.mouseEnter(el);
      expect(screen.queryByRole("tooltip")).toBeNull();

      act(() => {
        vi.advanceTimersByTime(90);
      });
      const tip = screen.getByRole("tooltip");
      expect(tip.textContent).toBe("status.awaitingParent");
      expect(el.getAttribute("title")).toBeNull();

      fireEvent.mouseLeave(el);
      expect(screen.queryByRole("tooltip")).toBeNull();
      expect(el.getAttribute("title")).toBe("status.awaitingParent");
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses localized status labels for standard status dots", () => {
    const cases = [
      ["working", "status.working"],
      ["asking", "status.asking"],
      ["waiting", "status.waiting"],
      ["running", "status.running"],
    ] as const;
    for (const [status, key] of cases) {
      const { container, unmount } = render(<StatusIndicator status={status} />);
      const dot = container.querySelector(".status-dot");
      expect(dot?.getAttribute("title")).toBe(key);
      expect(dot?.getAttribute("aria-label")).toBe(key);
      unmount();
    }
  });

  it("keeps unread dot precedence over workflow wait states", () => {
    const { container } = render(<StatusIndicator status="awaiting_children" unread />);
    expect(container.querySelector(".status-dot.st-unread")).not.toBeNull();
    expect(container.querySelector(".status-glyph")).toBeNull();
  });

  it("hides only the Viewed dot when quietViewedIndicator is enabled", () => {
    storeState.quietViewedIndicator = true;
    const viewed = render(<StatusIndicator status="waiting" />);
    expect(viewed.container.firstChild).toBeNull();
    viewed.unmount();

    const unread = render(<StatusIndicator status="waiting" unread />);
    expect(unread.container.querySelector(".status-dot.st-unread")).not.toBeNull();
    unread.unmount();

    const working = render(<StatusIndicator status="working" />);
    expect(working.container.querySelector(".status-dot.st-working")).not.toBeNull();
    working.unmount();
  });
});

describe("StatusDot and SessionStatusBadge workflow states", () => {
  it("renders matching borderless glyphs in StatusDot instead of hollow rings", () => {
    const cases = [
      ["awaiting_children", ".st-workflow-children"],
      ["reported", ".st-workflow-reported"],
      ["awaiting_parent", ".st-workflow-standby"],
    ] as const;
    for (const [status, selector] of cases) {
      const { container, unmount } = render(<StatusDot status={status} size={6} />);
      expect(container.querySelector(selector)).not.toBeNull();
      unmount();
    }
  });

  it("pairs distinct workflow colors with labels in SessionStatusBadge", () => {
    storeState.runtimes = {
      planner: { status: "running", agent: "antigravity", agentState: "waiting", workflowWait: "children" },
      doneExec: { status: "running", agent: "antigravity", agentState: "waiting", workflowWait: "exec_active" },
      standbyExec: { status: "running", agent: "antigravity", agentState: "waiting", workflowWait: "exec_standby" },
    };

    const p = render(<SessionStatusBadge sessionId="planner" />);
    expect((p.container.firstElementChild as HTMLElement).style.color).toBe("var(--status-workflow-children)");
    expect(p.container.querySelector(".st-workflow-children")).not.toBeNull();
    p.unmount();

    const r = render(<SessionStatusBadge sessionId="doneExec" />);
    expect((r.container.firstElementChild as HTMLElement).style.color).toBe("var(--status-workflow-reported)");
    expect(r.container.querySelector(".st-workflow-reported")).not.toBeNull();
    r.unmount();

    const s = render(<SessionStatusBadge sessionId="standbyExec" />);
    expect((s.container.firstElementChild as HTMLElement).style.color).toBe("var(--status-workflow-standby)");
    expect(s.container.querySelector(".st-workflow-standby")).not.toBeNull();
    s.unmount();
  });
});
