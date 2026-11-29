import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listArchivedMock = vi.hoisted(() => vi.fn());
const setSessionArchivedMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("../ipc/tree", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ipc/tree")>();
  return {
    ...actual,
    listArchivedSessions: listArchivedMock,
    setSessionArchived: setSessionArchivedMock,
  };
});

import { useTermStore } from "../store/termStore";
import type { Project, Session } from "../types";
import { handleMobileBack } from "./backStack";
import { MobileArchivedSessionsSheet } from "./MobileArchivedSessionsSheet";

const archivedSession = (overrides: Partial<Session> = {}): Session => ({
  id: "arch-1",
  projectId: "p1",
  groupId: null,
  name: "Archived Antigravity",
  kind: "antigravity",
  engine: "chat",
  archivedAt: 1_700_000_000_000,
  collapsed: false,
  sortOrder: 0,
  createdAt: 0,
  ...overrides,
});

describe("MobileArchivedSessionsSheet", () => {
  beforeEach(() => {
    listArchivedMock.mockReset();
    setSessionArchivedMock.mockClear();
    useTermStore.setState({
      projects: [{ id: "p1", name: "CoreRepo", rootPath: "/repo", collapsed: false, sortOrder: 0, createdAt: 0 } as Project],
      loadTree: vi.fn().mockResolvedValue(undefined),
      deleteNode: vi.fn().mockResolvedValue(undefined),
    });
  });

  afterEach(cleanup);

  it("loads archived sessions, restores one, and confirms permanent deletion with layered Back", async () => {
    listArchivedMock.mockResolvedValue([
      archivedSession({ id: "arch-1", name: "Archived Antigravity" }),
      archivedSession({ id: "arch-2", name: "Old Codex Run", kind: "codex" }),
    ]);
    const onClose = vi.fn();

    render(<MobileArchivedSessionsSheet open={true} onClose={onClose} />);

    await waitFor(() => expect(screen.getByText("Archived Antigravity")).toBeTruthy());
    expect(screen.getByText("Old Codex Run")).toBeTruthy();

    // Restore first archived session
    fireEvent.click(screen.getByLabelText("Restore: Archived Antigravity"));
    await waitFor(() => expect(setSessionArchivedMock).toHaveBeenCalledWith("arch-1", false));
    expect(useTermStore.getState().loadTree).toHaveBeenCalled();
    expect(screen.queryByText("Archived Antigravity")).toBeNull();

    // Open permanent delete confirmation on second session, unwind via Back first, then confirm delete
    fireEvent.click(screen.getByLabelText("Delete: Old Codex Run"));
    expect(screen.getByRole("alertdialog")).toBeTruthy();

    act(() => {
      expect(handleMobileBack()).toBe(true);
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByLabelText("Delete: Old Codex Run"));
    const btns = screen.getByRole("alertdialog").querySelectorAll("button");
    fireEvent.click(btns[1]!);
    await waitFor(() =>
      expect(useTermStore.getState().deleteNode).toHaveBeenCalledWith("session", "arch-2"),
    );
    expect(screen.queryByText("Old Codex Run")).toBeNull();
  });
});
