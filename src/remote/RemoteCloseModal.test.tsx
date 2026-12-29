//! Tests for RemoteCloseModal: idle auto-keep, active agent/terminal summary (Antigravity, Claude,
//! Codex, and plain terminals), remembered host preference, and stop/keep/cancel actions.

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listenOwnWindow, emit, mockState } = vi.hoisted(() => ({
  listenOwnWindow: vi.fn(),
  emit: vi.fn(),
  mockState: {
    sessions: [] as Array<{ id: string; kind: string; archivedAt?: number | null }>,
    ephemeralSessions: {} as Record<string, { id: string; kind: string }>,
    runtimes: {} as Record<
      string,
      { status: string; alive?: boolean; agent?: string | null; agentState?: string | null }
    >,
  },
}));

vi.mock("../ipc/transport", () => ({
  isRemoteWindow: true,
  listenOwnWindow,
  emitNative: emit,
}));
vi.mock("../store/termStore", () => ({
  useTermStore: { getState: () => mockState },
}));

import {
  RemoteCloseModal,
  loadRememberKeepRunning,
  saveRememberKeepRunning,
  type RemoteCloseRequest,
} from "./RemoteCloseModal";

let triggerClose: ((req: RemoteCloseRequest) => void) | null = null;

beforeEach(() => {
  localStorage.clear();
  emit.mockReset().mockResolvedValue(undefined);
  triggerClose = null;
  listenOwnWindow.mockReset().mockImplementation(async (_name: string, cb: (req: RemoteCloseRequest) => void) => {
    triggerClose = cb;
    return () => {};
  });
  mockState.sessions = [];
  mockState.ephemeralSessions = {};
  mockState.runtimes = {};
});

afterEach(() => {
  cleanup();
});

describe("RemoteCloseModal", () => {
  it("silently keeps the server running when no remote sessions are active", async () => {
    render(<RemoteCloseModal />);
    await waitFor(() => expect(triggerClose).not.toBeNull());

    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-1", host: "dev@box", session: "s1", transport: "ssh" });
    });

    await waitFor(() => {
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-ack", { windowLabel: "ssh-win-1" });
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-reply", {
        windowLabel: "ssh-win-1",
        action: "keep",
      });
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("ignores restored stopped historical chat sessions with alive=false and agentState=waiting", async () => {
    mockState.sessions = [
      { id: "h1", kind: "antigravity" },
      { id: "h2", kind: "claude" },
      { id: "h3", kind: "codex" },
      { id: "arch", kind: "claude", archivedAt: 1700000000 },
      { id: "exited-race", kind: "antigravity" },
    ];
    mockState.runtimes = {
      h1: { status: "idle", alive: false, agent: "antigravity", agentState: "waiting" },
      h2: { status: "idle", alive: false, agent: "claude", agentState: "waiting" },
      h3: { status: "idle", alive: false, agent: "codex", agentState: "waiting" },
      arch: { status: "running", alive: true, agent: "claude", agentState: "working" },
      "exited-race": { status: "exited", alive: true, agent: "antigravity", agentState: "waiting" },
    };

    render(<RemoteCloseModal />);
    await waitFor(() => expect(triggerClose).not.toBeNull());

    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-1", host: "dev@box", session: "s1", transport: "ssh" });
    });

    await waitFor(() => {
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-ack", { windowLabel: "ssh-win-1" });
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-reply", {
        windowLabel: "ssh-win-1",
        action: "keep",
      });
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("shows active agent and terminal counts across Antigravity, Claude, Codex and terminals", async () => {
    mockState.sessions = [
      { id: "a1", kind: "antigravity" },
      { id: "a2", kind: "claude" },
      { id: "a3", kind: "codex" },
      { id: "a4", kind: "antigravity" },
      { id: "t1", kind: "terminal" },
      { id: "b1", kind: "browser" },
    ];
    mockState.ephemeralSessions = {
      e1: { id: "e1", kind: "terminal" },
    };
    mockState.runtimes = {
      a1: { status: "idle", alive: true, agent: "antigravity", agentState: "working" },
      a2: { status: "running", alive: true, agent: "claude", agentState: "asking" },
      a3: { status: "exited", alive: false },
      a4: { status: "idle", alive: false, agent: "antigravity", agentState: "waiting" },
      t1: { status: "running", alive: true },
      e1: { status: "running" },
      b1: { status: "running", alive: true },
    };

    render(<RemoteCloseModal />);
    await waitFor(() => expect(triggerClose).not.toBeNull());

    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-1", host: "dev@box", session: "s1", transport: "ssh" });
    });

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Disconnect from dev@box");
    expect(dialog.textContent).toContain("2 active agent sessions and 2 running terminals");

    fireEvent.click(screen.getByRole("button", { name: "Stop server" }));
    await waitFor(() =>
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-reply", {
        windowLabel: "ssh-win-1",
        action: "stop",
      }),
    );
  });

  it("remembers keep-running preference per host and skips prompt on subsequent closes", async () => {
    mockState.sessions = [{ id: "a1", kind: "antigravity" }];
    mockState.runtimes = { a1: { status: "running", alive: true, agent: "antigravity", agentState: "working" } };

    render(<RemoteCloseModal />);
    await waitFor(() => expect(triggerClose).not.toBeNull());

    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-1", host: "prod@host", session: "s2", transport: "ssh" });
    });

    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Keep running" }));

    await waitFor(() =>
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-reply", {
        windowLabel: "ssh-win-1",
        action: "keep",
      }),
    );
    expect(loadRememberKeepRunning("ssh", "prod@host")).toBe(true);

    // Next close on the same host should auto-keep without reopening the modal.
    emit.mockClear();
    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-1", host: "prod@host", session: "s2", transport: "ssh" });
    });
    await waitFor(() =>
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-reply", {
        windowLabel: "ssh-win-1",
        action: "keep",
      }),
    );
    expect(screen.queryByRole("alertdialog")).toBeNull();

    saveRememberKeepRunning("ssh", "prod@host", false);
    expect(loadRememberKeepRunning("ssh", "prod@host")).toBe(false);
  });

  it("listens strictly on its own window and cancels any pending close request on unmount", async () => {
    mockState.sessions = [{ id: "a1", kind: "claude" }];
    mockState.runtimes = { a1: { status: "running", alive: true, agent: "claude", agentState: "working" } };

    const view = render(<RemoteCloseModal />);
    await waitFor(() => expect(triggerClose).not.toBeNull());
    expect(listenOwnWindow).toHaveBeenCalledWith("vlx://remote-close-requested", expect.any(Function));

    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-2", host: "dev@box", session: "s3", transport: "ssh" });
    });
    await screen.findByRole("alertdialog");

    emit.mockClear();
    view.unmount();

    await waitFor(() =>
      expect(emit).toHaveBeenCalledWith("vlx://remote-close-reply", {
        windowLabel: "ssh-win-2",
        action: "cancel",
      }),
    );
  });

  it("does not hijack Enter into keep when focus is on another action button", async () => {
    mockState.sessions = [{ id: "a1", kind: "antigravity" }];
    mockState.runtimes = { a1: { status: "running", alive: true, agent: "antigravity", agentState: "working" } };

    render(<RemoteCloseModal />);
    await waitFor(() => expect(triggerClose).not.toBeNull());

    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-3", host: "dev@box", session: "s4", transport: "ssh" });
    });
    await screen.findByRole("alertdialog");

    emit.mockClear();
    const stopBtn = screen.getByRole("button", { name: "Stop server" });
    stopBtn.focus();
    fireEvent.keyDown(stopBtn, { key: "Enter" });
    expect(emit).not.toHaveBeenCalled();
  });
});
