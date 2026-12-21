import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SessionActions } from "./SessionActions";

const state = vi.hoisted(() => ({
  archiveSession: vi.fn(), deleteNode: vi.fn(), targets: ["s"],
}));
vi.mock("../../store/termStore", () => ({
  useTermStore: { getState: () => state },
  sessionSubtreeIds: () => new Set(state.targets),
}));
vi.mock("../../i18n", () => ({ useT: () => (key: string) => key }));
beforeEach(() => {
  vi.useFakeTimers();
  state.targets = ["s"];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

it.each(["archive", "delete"])("requires a delayed second click to %s", async (action) => {
  const parent = vi.fn();
  const ui = render(<div onClick={parent}><SessionActions id="s" /></div>);
  const button = ui.getByLabelText("tree." + action + "Session");
  fireEvent.click(button);
  advance(1499);
  fireEvent.click(button);
  expect(state.archiveSession).not.toHaveBeenCalled();
  expect(state.deleteNode).not.toHaveBeenCalled();
  advance(1);
  await act(async () => { fireEvent.click(button); });
  if (action === "archive") expect(state.archiveSession).toHaveBeenCalledWith("s");
  else expect(state.deleteNode).toHaveBeenCalledWith("session", "s");
  expect(parent).not.toHaveBeenCalled();
});

it("expires and asks again when the subtree changes", () => {
  const ui = render(<SessionActions id="s" />);
  const button = ui.getByLabelText("tree.deleteSession");
  fireEvent.click(button);
  advance(8000);
  fireEvent.click(button);
  advance(1600);
  state.targets.push("child");
  fireEvent.click(button);
  expect(button.textContent).toContain("×2");
  expect(state.deleteNode).not.toHaveBeenCalled();
});
