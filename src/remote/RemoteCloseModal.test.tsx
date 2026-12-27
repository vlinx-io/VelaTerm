//! Tests for RemoteCloseModal: idle auto-keep, active agent/terminal summary (Antigravity, Claude,
//! Codex, and plain terminals), remembered host preference, and stop/keep/cancel actions.

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listenOwnWindow, emit, mockState } = vi.hoisted(() => ({
  listenOwnWindow: vi.fn(),
  emit: vi.fn(),
  mockState: {
    sessions: [] as Array<{ id: string; kind: string }>,
    runtimes: {} as Record<string, { status: string; agentStatus?: string }>,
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

  it("shows active agent and terminal counts across Antigravity, Claude, Codex and terminals", async () => {
    mockState.sessions = [
      { id: "a1", kind: "antigravity" },
      { id: "a2", kind: "claude" },
      { id: "a3", kind: "codex" },
      { id: "t1", kind: "terminal" },
      { id: "b1", kind: "browser" },
    ];
    mockState.runtimes = {
      a1: { status: "running", agentStatus: "working" },
      a2: { status: "running", agentStatus: "asking" },
      a3: { status: "exited" },
      t1: { status: "running" },
      b1: { status: "running" },
    };

    render(<RemoteCloseModal />);
    await waitFor(() => expect(triggerClose).not.toBeNull());

    act(() => {
      triggerClose?.({ windowLabel: "ssh-win-1", host: "dev@box", session: "s1", transport: "ssh" });
    });

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Disconnect from dev@box");
    expect(dialog.textContent).toContain("2 active agent sessions and 1 running terminal");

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
    mockState.runtimes = { a1: { status: "running", agentStatus: "working" } };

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
    mockState.runtimes = { a1: { status: "running", agentStatus: "working" } };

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
});
