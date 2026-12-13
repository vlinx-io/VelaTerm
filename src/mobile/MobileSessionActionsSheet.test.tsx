import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const chatStopMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const ptyKillMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
const forkSessionMock = vi.hoisted(() => vi.fn());

vi.mock("../ipc/chat", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ipc/chat")>();
  return { ...actual, chatStop: chatStopMock };
});
vi.mock("../ipc/commands", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ipc/commands")>();
  return { ...actual, ptyKill: ptyKillMock };
});
vi.mock("../ipc/tree", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ipc/tree")>();
  return { ...actual, forkSession: forkSessionMock };
});

import { useTermStore } from "../store/termStore";
import type { Session } from "../types";
import { handleMobileBack } from "./backStack";
import { canForkSession, MobileSessionActionsSheet } from "./MobileSessionActionsSheet";

const makeSession = (overrides: Partial<Session> = {}): Session => ({
  id: "agy-1",
  projectId: "p1",
  groupId: null,
  name: "Antigravity Refactor",
  kind: "antigravity",
  engine: "chat",
  collapsed: false,
  sortOrder: 0,
  createdAt: 0,
  ...overrides,
});

describe("MobileSessionActionsSheet", () => {
  beforeEach(() => {
    chatStopMock.mockClear();
    ptyKillMock.mockClear();
    useTermStore.setState({
      sessions: [makeSession()],
      runtimes: { "agy-1": { status: "running", alive: true, agent: "antigravity", agentState: "working" } },
      notifications: { "agy-1": { count: 1, lastAt: 1 } as never },
      setNodeMark: vi.fn().mockResolvedValue(undefined),
      renameNode: vi.fn().mockResolvedValue(undefined),
      archiveSession: vi.fn().mockResolvedValue(undefined),
      deleteNode: vi.fn().mockResolvedValue(undefined),
      loadTree: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(cleanup);

  it("toggles marks, stops running Antigravity chat process with confirmation, and archives", async () => {
    const onClose = vi.fn();
    const onArchived = vi.fn();
    const session = makeSession();

    const { rerender } = render(
      <MobileSessionActionsSheet session={session} onClose={onClose} onArchived={onArchived} />,
    );

    // Toggle emoji mark
    fireEvent.click(screen.getByText("🔥"));
    await waitFor(() =>
      expect(useTermStore.getState().setNodeMark).toHaveBeenCalledWith("session", "agy-1", "🔥"),
    );

    // Open Kill Process confirmation and unwind once via Back before confirming
    rerender(<MobileSessionActionsSheet session={session} onClose={onClose} onArchived={onArchived} />);
    fireEvent.click(screen.getByText("Kill Process"));
    expect(screen.getByRole("alertdialog")).toBeTruthy();

    act(() => {
      expect(handleMobileBack()).toBe(true);
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();

    // Confirm Kill Process -> calls chatStop for chat-engine Antigravity session
    fireEvent.click(screen.getByText("Kill Process"));
    const dialogButtons = screen.getByRole("alertdialog").querySelectorAll("button");
    fireEvent.click(dialogButtons[1]!);
    await waitFor(() => expect(chatStopMock).toHaveBeenCalledWith("agy-1"));
    expect(ptyKillMock).not.toHaveBeenCalled();

    // Archive session
    rerender(<MobileSessionActionsSheet session={session} onClose={onClose} onArchived={onArchived} />);
    fireEvent.click(screen.getByText("Archive Session"));
    await waitFor(() => expect(useTermStore.getState().archiveSession).toHaveBeenCalledWith("agy-1"));
    expect(onArchived).toHaveBeenCalledWith("agy-1");
  });

  it("forks eligible sessions onto mobile session URL and confirms permanent deletion with Back unwind", async () => {
    window.history.replaceState(null, "", new URL("/?view=mobile", window.location.href).href);
    const forked = makeSession({ id: "claude-forked", kind: "claude", name: "Claude Fork" });
    forkSessionMock.mockResolvedValue(forked);
    const onClose = vi.fn();
    const onArchived = vi.fn();
    const claudeWithId = makeSession({
      id: "claude-src",
      kind: "claude",
      agentSessionId: "conv-123",
    });

    const { rerender } = render(
      <MobileSessionActionsSheet session={claudeWithId} onClose={onClose} onArchived={onArchived} />,
    );

    // Fork Session triggers IPC + tree reload + mobile session navigation
    fireEvent.click(screen.getByText("Fork Session"));
    await waitFor(() => expect(forkSessionMock).toHaveBeenCalledWith("claude-src"));
    expect(window.location.search).toContain("session=claude-forked");

    // Delete Session opens alertdialog, unwinds on Back, then deletes on confirm
    rerender(
      <MobileSessionActionsSheet session={claudeWithId} onClose={onClose} onArchived={onArchived} />,
    );
    fireEvent.click(screen.getByText("Delete Session"));
    expect(screen.getByRole("alertdialog")).toBeTruthy();

    act(() => {
      expect(handleMobileBack()).toBe(true);
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();

    fireEvent.click(screen.getByText("Delete Session"));
    const btns = screen.getByRole("alertdialog").querySelectorAll("button");
    fireEvent.click(btns[1]!);
    await waitFor(() =>
      expect(useTermStore.getState().deleteNode).toHaveBeenCalledWith("session", "claude-src"),
    );
    expect(onArchived).toHaveBeenCalledWith("claude-src");
  });

  it("enables Fork for Droid terminal sessions only when a conversation ID exists", () => {
    expect(canForkSession(makeSession({ kind: "droid", engine: "tui", agentSessionId: "d-1" }))).toBe(true);
    expect(canForkSession(makeSession({ kind: "droid", engine: "chat", agentSessionId: "d-1" }))).toBe(false);
    expect(canForkSession(makeSession({ kind: "droid", engine: "tui", agentSessionId: null }))).toBe(false);
  });
});
