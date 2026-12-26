import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
const write = vi.hoisted(() => vi.fn());
vi.mock("../i18n", () => ({ useT: () => (key: string) => key }));
vi.mock("../ipc/commands", () => ({ ptyWrite: write }));
vi.mock("../terminal/registry", () => ({
  isAppCursorMode: () => false,
  isBracketedPasteMode: () => true,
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
  it("shows compact agent keys with compose, symbols, paste, and direct-input toggles", () => {
    write.mockResolvedValue(undefined);
    mount(true, false);
    expect(labels()).toEqual(["✎", "⌨", "Esc", "⇧Tab", "/-|", "↑", "↓", "⏎", "^C", "📋", "📷"]);
    fireEvent.click(screen.getByText("⇧Tab"));
    expect(write).toHaveBeenCalledWith("s1", "\x1b[Z");
  });

  it("expands full terminal keys including Alt when an agent session enters direct-input mode", () => {
    mount(true, true);
    expect(labels()).toEqual(["✎", "⌨", "Esc", "Tab", "⇧Tab", "Ctrl", "Alt", "/-|", "↑", "↓", "←", "→", "⏎", "^C", "📋", "📷"]);
  });

  it("keeps the full set in a shell and supports Alt and Symbols rows", () => {
    write.mockResolvedValue(undefined);
    mount(false);
    expect(labels()).toEqual(["✎", "⌨", "Esc", "Tab", "⇧Tab", "Ctrl", "Alt", "/-|", "↑", "↓", "←", "→", "⏎", "^C", "📋", "📷"]);
    fireEvent.click(screen.getByText("Alt"));
    fireEvent.click(screen.getByText("M-b"));
    expect(write).toHaveBeenLastCalledWith("s1", "\x1bb");
    fireEvent.click(screen.getByText("/-|"));
    fireEvent.click(screen.getByText("|"));
    expect(write).toHaveBeenLastCalledWith("s1", "|");
  });

  it("repeats arrow keys while held and stops on pointer release", () => {
    vi.useFakeTimers();
    write.mockResolvedValue(undefined);
    mount(false);
    const up = screen.getByText("↑");
    fireEvent.pointerDown(up);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenLastCalledWith("s1", "\x1b[A");

    act(() => {
      vi.advanceTimersByTime(399);
    });
    expect(write).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(91);
    });
    expect(write).toHaveBeenCalledTimes(4);

    fireEvent.pointerUp(up);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(write).toHaveBeenCalledTimes(4);
  });

  it("stops arrow repeat on global window pointerup and ignores non-primary pointer buttons", () => {
    vi.useFakeTimers();
    write.mockResolvedValue(undefined);
    mount(false);
    const down = screen.getByText("↓");
    fireEvent.pointerDown(down, { button: 2 });
    expect(write).toHaveBeenCalledTimes(0);

    fireEvent.pointerDown(down, { button: 0 });
    expect(write).toHaveBeenCalledTimes(1);
    fireEvent(window, new Event("pointerup"));
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(write).toHaveBeenCalledTimes(1);
  });
});
