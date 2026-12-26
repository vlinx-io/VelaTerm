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
vi.mock("../../i18n", () => ({ useT: () => (key: string, count?: number) => count ? key + " " + count : key }));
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

function mouseClick(button: HTMLElement) {
  // Model macOS WebKit clearing button focus unless mouse down is cancelled.
  if (fireEvent.mouseDown(button)) button.blur();
  fireEvent.mouseUp(button);
  fireEvent.click(button);
}

it.each(["archive", "delete"])("requires a delayed second click to %s", async (action) => {
  const parent = vi.fn();
  const ui = render(<div onClick={parent}><SessionActions id="s" /></div>);
  const button = ui.getByLabelText("tree." + action + "Session");
  mouseClick(button);
  expect(ui.getAllByRole("button")).toEqual([button]);
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(document.activeElement).toBe(button);
  advance(399);
  mouseClick(button);
  expect(state.archiveSession).not.toHaveBeenCalled();
  expect(state.deleteNode).not.toHaveBeenCalled();
  advance(1);
  expect(button.getAttribute("aria-disabled")).toBe("false");
  await act(async () => { mouseClick(button); });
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
  advance(400);
  state.targets.push("child");
  fireEvent.click(button);
  expect(button.textContent).toBe("tree.confirmDelete 2");
  expect(state.deleteNode).not.toHaveBeenCalled();
});

it("cancels on row exit, Escape and an outside pointer down", () => {
  const ui = render(<div className="row"><SessionActions id="s" /></div>);
  const button = ui.getByLabelText("tree.archiveSession");
  for (const cancel of [
    () => fireEvent.mouseLeave(ui.container.firstElementChild!),
    () => fireEvent.keyDown(button, { key: "Escape" }),
    () => fireEvent.pointerDown(document.body),
  ]) {
    mouseClick(button);
    advance(400);
    cancel();
    expect(ui.getAllByRole("button")).toHaveLength(2);
  }
  expect(state.archiveSession).not.toHaveBeenCalled();
});

it("reports a translated error without exposing backend details", async () => {
  state.archiveSession.mockRejectedValueOnce(new Error("private backend details"));
  const ui = render(<SessionActions id="s" />);
  const button = ui.getByLabelText("tree.archiveSession");
  mouseClick(button);
  advance(400);
  await act(async () => { mouseClick(button); });
  expect(ui.getByRole("alert").title).toBe("tree.archiveFailed");
  expect(ui.container.innerHTML).not.toContain("private backend details");
});
