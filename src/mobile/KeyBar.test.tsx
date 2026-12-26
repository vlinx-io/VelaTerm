import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
const sendInput = vi.hoisted(() => vi.fn());
vi.mock("../i18n", () => ({ useT: () => (key: string) => key }));
vi.mock("../terminal/registry", () => ({
  isAppCursorMode: () => false,
  isBracketedPasteMode: () => true,
  sendTerminalInput: sendInput,
}));
import { KeyBar } from "./KeyBar";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

const labels = () => screen.getAllByRole("button").map((b) => b.textContent);
const mount = (agent: boolean, directInput = false) =>
  render(
    <KeyBar
      sessionId="s1"
      agent={agent}
      composing={false}
      directInput={directInput}
      onCompose={() => {}}
      onKeyboard={() => {}}
      onImages={() => {}}
    />,
  );

describe("mobile key bar", () => {
  it("keeps Tab and left/right arrows always visible in default agent mode and routes interrupts via sendTerminalInput", () => {
    sendInput.mockResolvedValue(undefined);
    mount(true, false);
    expect(labels()).toEqual([
      "✎",
      "⌨",
      "Esc",
      "Tab",
      "⇧Tab",
      "/-|",
      "↑",
      "↓",
      "←",
      "→",
      "⏎",
      "^C",
      "📋",
      "📷",
    ]);
    fireEvent.click(screen.getByText("Tab"));
    expect(sendInput).toHaveBeenLastCalledWith("s1", "\t");
    fireEvent.click(screen.getByText("⇧Tab"));
    expect(sendInput).toHaveBeenLastCalledWith("s1", "\x1b[Z");
    fireEvent.click(screen.getByText("^C"));
    expect(sendInput).toHaveBeenLastCalledWith("s1", "\x03");
    fireEvent.click(screen.getByText("Esc"));
    expect(sendInput).toHaveBeenLastCalledWith("s1", "\x1b");
  });

  it("expands Ctrl and Alt modifiers when an agent session enters direct-input mode", () => {
    mount(true, true);
    expect(labels()).toEqual([
      "✎",
      "⌨",
      "Esc",
      "Tab",
      "⇧Tab",
      "Ctrl",
      "Alt",
      "/-|",
      "↑",
      "↓",
      "←",
      "→",
      "⏎",
      "^C",
      "📋",
      "📷",
    ]);
  });

  it("keeps the full set in a shell and supports Alt and Symbols rows", () => {
    sendInput.mockResolvedValue(undefined);
    mount(false);
    expect(labels()).toEqual([
      "✎",
      "⌨",
      "Esc",
      "Tab",
      "⇧Tab",
      "Ctrl",
      "Alt",
      "/-|",
      "↑",
      "↓",
      "←",
      "→",
      "⏎",
      "^C",
      "📋",
      "📷",
    ]);
    fireEvent.click(screen.getByText("Alt"));
    fireEvent.click(screen.getByText("M-b"));
    expect(sendInput).toHaveBeenLastCalledWith("s1", "\x1bb");
    fireEvent.click(screen.getByText("/-|"));
    fireEvent.click(screen.getByText("|"));
    expect(sendInput).toHaveBeenLastCalledWith("s1", "|");
  });

  it("repeats arrow keys including left/right while held and stops on pointer release", () => {
    vi.useFakeTimers();
    sendInput.mockResolvedValue(undefined);
    mount(true, false);
    const left = screen.getByText("←");
    fireEvent.pointerDown(left);
    expect(sendInput).toHaveBeenCalledTimes(1);
    expect(sendInput).toHaveBeenLastCalledWith("s1", "\x1b[D");

    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(sendInput).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(91);
    });
    expect(sendInput).toHaveBeenCalledTimes(4);

    fireEvent.pointerUp(left);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(sendInput).toHaveBeenCalledTimes(4);
  });

  it("stops arrow repeat on global window pointerup and ignores non-primary pointer buttons", () => {
    vi.useFakeTimers();
    sendInput.mockResolvedValue(undefined);
    mount(false);
    const down = screen.getByText("↓");
    fireEvent.pointerDown(down, { button: 2 });
    expect(sendInput).toHaveBeenCalledTimes(0);

    fireEvent.pointerDown(down, { button: 0 });
    expect(sendInput).toHaveBeenCalledTimes(1);
    fireEvent(window, new Event("pointerup"));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(sendInput).toHaveBeenCalledTimes(1);
  });
});
