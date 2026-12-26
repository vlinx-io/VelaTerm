import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Session, SessionKind } from "../types";
import { MOBILE_TERM_FONT_STORAGE_KEY } from "./mobileTermPrefs";

const fixture = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
  exit: vi.fn(),
  killed: vi.fn(),
  crash: false,
  runtimes: {} as Record<string, { status: string; agent?: string; agentState?: string }>,
}));
vi.mock("../i18n", () => ({ t: (key: string) => key, useT: () => (key: string) => key }));
vi.mock("../ipc/commands", () => ({ readAgentChat: fixture.read, ptyWrite: fixture.write }));
vi.mock("../ipc/events", () => ({ onPtyExit: fixture.exit, onPtyKilled: fixture.killed }));
vi.mock("../store/termStore", () => ({
  useTermStore: (select: (value: unknown) => unknown) =>
    select({ runtimes: fixture.runtimes, termFontSize: 14 }),
}));
vi.mock("../components/StatusIndicator", () => ({ StatusIndicator: () => null }));
vi.mock("../terminal/imageInput", () => ({ injectImageFiles: vi.fn() }));
vi.mock("../layout/sessionViewers/TranscriptViewer", () => ({ assistantLabel: () => "Claude" }));
vi.mock("../layout/CenterPane/session/rows", () => ({
  MessageBubble: ({ text }: { text: string }) => <p>{text}</p>,
  ReasoningRow: () => null,
  ToolCard: () => null,
}));
vi.mock("../layout/CenterPane/session/ChatPane", () => ({
  ChatPane: () => {
    if (fixture.crash) throw new Error("fixture render failure");
    return <p>recovered</p>;
  },
}));
vi.mock("../layout/CenterPane/session/AgentVersionBadge", () => ({
  AgentVersionBadge: () => <span data-testid="agent-version">v1.0.0</span>,
}));
vi.mock("./MobileTerminal", () => ({ MobileTerminal: () => <div data-testid="terminal" /> }));
vi.mock("./KeyBar", () => ({ KeyBar: () => <div data-testid="keys" /> }));

import { TerminalPage } from "./TerminalPage";

const session = { id: "fixture", name: "Fixture session", kind: "claude", engine: "tui" } as Session;

beforeEach(() => {
  fixture.runtimes = {};
  fixture.exit.mockResolvedValue(() => {});
  fixture.killed.mockResolvedValue(() => {});
  localStorage.removeItem(MOBILE_TERM_FONT_STORAGE_KEY);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  fixture.crash = false;
  fixture.runtimes = {};
  localStorage.removeItem(MOBILE_TERM_FONT_STORAGE_KEY);
  delete (window as { __VELATERM_CONNECTION_MENU__?: boolean }).__VELATERM_CONNECTION_MENU__;
});

describe("mobile TerminalPage", () => {
  it("shows the agent version in the visible mobile header for conversation sessions", () => {
    const view = render(<TerminalPage session={{ ...session, engine: "chat" }} onBack={() => {}} />);
    expect(screen.getByRole("banner").contains(screen.getByTestId("agent-version"))).toBe(true);
    view.rerender(<TerminalPage session={{ ...session, kind: "kiro", engine: "tui" }} onBack={() => {}} />);
    expect(screen.queryByTestId("agent-version")).toBeNull();
  });

  it("retains Kiro terminal controls and returns to the list on PTY exit", () => {
    const back = vi.fn();
    render(<TerminalPage session={{ ...session, kind: "kiro" }} onBack={back} />);
    expect(screen.getByTestId("terminal")).toBeTruthy();
    expect(screen.getByTestId("keys")).toBeTruthy();
    expect(screen.getByRole("link", { name: "mobile.showTranscript" }).getAttribute("href")).toContain(
      "sessionView=history",
    );
    fixture.exit.mock.calls[0][1]();
    expect(back).toHaveBeenCalledOnce();
  });

  it("keeps explicit Kiro history free of terminal controls and exit subscriptions", async () => {
    fixture.read.mockResolvedValue([{ index: 0, kind: "assistant", text: "Saved history" }]);
    render(<TerminalPage session={{ ...session, kind: "kiro" }} view="history" onBack={() => {}} />);
    await screen.findByText("Saved history");
    expect(screen.queryByTestId("terminal")).toBeNull();
    expect(screen.queryByTestId("keys")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(fixture.exit).not.toHaveBeenCalled();
    expect(fixture.killed).not.toHaveBeenCalled();
    expect(fixture.write).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "mobile.showTerminal" }).getAttribute("href")).not.toContain(
      "sessionView",
    );
  });

  it("shows a terminal-view Claude session as its terminal, with the transcript one link away", () => {
    const back = vi.fn();
    render(<TerminalPage session={session} onBack={back} />);
    expect(screen.getByTestId("terminal")).toBeTruthy();
    expect(screen.getByTestId("keys")).toBeTruthy();
    expect(fixture.read).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "mobile.showTranscript" }).getAttribute("href")).toContain(
      "sessionView=history",
    );
    fixture.exit.mock.calls[0][1]();
    expect(back).toHaveBeenCalledOnce();
  });

  it("provides mobile-only font size stepper in the More menu without closing it", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
    const { container } = render(<TerminalPage session={session} onBack={() => {}} />);
    const details = container.querySelector("details.m-menu") as HTMLDetailsElement;
    details.setAttribute("open", "");

    expect(screen.getByText("11px")).toBeTruthy();
    const larger = screen.getByRole("button", { name: "mobile.termFontLarger" });
    const smaller = screen.getByRole("button", { name: "mobile.termFontSmaller" });
    const reset = screen.getByRole("button", { name: "mobile.termFontReset" });
    expect((reset as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(larger);
    expect(screen.getByText("12px")).toBeTruthy();
    expect(details.hasAttribute("open")).toBe(true);
    expect((reset as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(smaller);
    expect(screen.getByText("11px")).toBeTruthy();
    fireEvent.click(reset);
    expect((reset as HTMLButtonElement).disabled).toBe(true);
  });

  it.each<SessionKind>(["antigravity", "claude", "codex"])(
    "highlights the Show Terminal header toggle when %s history view is in asking state",
    async (kind) => {
      fixture.runtimes = { fixture: { status: "running", agent: kind, agentState: "asking" } };
      fixture.read.mockResolvedValue([]);
      render(<TerminalPage session={{ ...session, kind }} view="history" onBack={() => {}} />);
      const link = screen.getByRole("link", { name: "mobile.showTerminal" });
      expect(link.className).toContain("asking");
    },
  );

  it("disables visualViewport listeners and suppresses foreground onBack when kept hidden", () => {
    const addSpy = vi.fn();
    const removeSpy = vi.fn();
    const origVV = window.visualViewport;
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: { height: 700, addEventListener: addSpy, removeEventListener: removeSpy },
    });
    try {
      const back = vi.fn();
      const onExit = vi.fn();
      const { container } = render(
        <TerminalPage session={session} onBack={back} hidden={true} onProcessExit={onExit} />,
      );
      const page = container.querySelector<HTMLElement>(".m-page")!;
      expect(page.style.display).toBe("none");
      expect(addSpy).not.toHaveBeenCalled();

      act(() => {
        fixture.exit.mock.calls[0][1]();
      });
      expect(onExit).toHaveBeenCalledOnce();
      expect(back).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, "visualViewport", { configurable: true, value: origVV });
    }
  });

  it("keeps back and connection management outside a failed conversation", async () => {
    fixture.read.mockRejectedValue(new Error("Claude transcript file not found"));
    Object.assign(window, { __VELATERM_CONNECTION_MENU__: true });
    const back = vi.fn();
    render(<TerminalPage session={session} view="history" onBack={back} />);
    await screen.findByRole("alert");
    const header = screen.getByRole("banner");
    expect(header.contains(screen.getByRole("button", { name: "mobile.back" }))).toBe(true);
    expect(screen.getByRole("alert").closest(".m-session-content")).not.toBeNull();
    expect(header.closest(".m-session-content")).toBeNull();
    fireEvent.click(screen.getByLabelText("mobile.more"));
    expect(screen.getByRole("button", { name: "mobile.connections" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "mobile.back" }));
    expect(back).toHaveBeenCalledOnce();
  });

  it("retries recording load and keeps back available while loading", async () => {
    fixture.read.mockRejectedValueOnce(new Error("missing"));
    let resolve!: (value: unknown) => void;
    fixture.read.mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
    const back = vi.fn();
    render(<TerminalPage session={session} view="history" onBack={back} />);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.getByRole("button", { name: "mobile.back" })).toBeTruthy();
    resolve([{ index: 0, kind: "assistant", text: "restored" }]);
    await screen.findByText("restored");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fixture.write).not.toHaveBeenCalled();
  });

  it("contains a render crash below the header and retries only the content", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      fixture.crash = true;
      const back = vi.fn();
      render(<TerminalPage session={{ ...session, engine: "chat" }} onBack={back} />);
      expect(screen.getByRole("alert")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "mobile.back" }));
      expect(back).toHaveBeenCalledOnce();
      fixture.crash = false;
      fireEvent.click(screen.getByRole("button", { name: "common.retry" }));
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
      expect(screen.getByText("recovered")).toBeTruthy();
    } finally {
      error.mockRestore();
    }
  });
});
