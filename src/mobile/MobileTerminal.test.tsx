import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { IBufferLine, Terminal } from "@xterm/xterm";
import type { Session } from "../types";

const mocks = vi.hoisted(() => ({
  sizeMode: "mirror" as "fit" | "mirror",
  takeoverSize: vi.fn(),
  fontSizeOverride: undefined as number | undefined,
  hiddenArg: undefined as boolean | undefined,
  term: undefined as Terminal | undefined,
  focusTerminal: vi.fn(),
  copyText: vi.fn(),
  openSpy: vi.fn(),
}));

vi.mock("../i18n", () => ({ t: (key: string) => key, useT: () => (key: string) => key }));
vi.mock("../ipc/info", () => ({ copyText: mocks.copyText }));
vi.mock("../layout/CenterPane/RunStrip", () => ({ RunStrip: () => null }));
vi.mock("../terminal/registry", () => ({
  clearSearch: vi.fn(),
  findNext: vi.fn(),
  findPrevious: vi.fn(),
  focusTerminal: mocks.focusTerminal,
  getTerminal: () => mocks.term,
}));
vi.mock("../hooks/usePtySession", async () => {
  const React = await import("react");
  return {
    usePtySession: (
      _session: Session,
      _cwd?: string,
      hidden?: boolean,
      options?: { fontSizeOverride?: number },
    ) => {
      mocks.hiddenArg = hidden;
      mocks.fontSizeOverride = options?.fontSizeOverride;
      const containerRef = React.useRef<HTMLDivElement | null>(null);
      return {
        containerRef,
        starting: false,
        sizeMode: mocks.sizeMode,
        ptyDims: mocks.sizeMode === "mirror" ? { cols: 140, rows: 40 } : null,
        takeoverSize: mocks.takeoverSize,
      };
    },
  };
});

import { MobileTerminal } from "./MobileTerminal";

function makeTerm(lines: string[], cols = 40): Terminal {
  return {
    cols,
    rows: Math.max(10, lines.length),
    buffer: {
      active: {
        viewportY: 0,
        getLine: (row: number) =>
          ({
            isWrapped: false,
            length: cols,
            translateToString: (_trim?: boolean, startCol = 0, endCol = cols) =>
              (lines[row] ?? "").padEnd(cols, " ").slice(startCol, endCol),
          }) as unknown as IBufferLine,
      },
    },
  } as unknown as Terminal;
}

function makeTouch(target: EventTarget, clientX: number, clientY: number) {
  return { target, clientX, clientY, identifier: 0 };
}

function dispatchTouch(
  el: HTMLElement,
  type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
  touches: Array<{ target: EventTarget; clientX: number; clientY: number }>,
  changedTouches = touches,
) {
  const ev = new Event(type, { bubbles: true, cancelable: true }) as unknown as TouchEvent;
  Object.defineProperty(ev, "touches", { value: touches });
  Object.defineProperty(ev, "changedTouches", { value: changedTouches });
  el.dispatchEvent(ev);
}

const session = { id: "s1", name: "Test", kind: "antigravity", engine: "tui" } as Session;

function attachMockXtermDom(host: HTMLElement, wrap: HTMLElement) {
  const xterm = document.createElement("div");
  xterm.className = "xterm";
  const xtermScreen = document.createElement("div");
  xtermScreen.className = "xterm-screen";
  xterm.appendChild(xtermScreen);
  host.appendChild(xterm);

  vi.spyOn(wrap, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    right: 400,
    bottom: 200,
    width: 400,
    height: 200,
    x: 0,
    y: 0,
    toJSON: () => {},
  } as DOMRect);
  vi.spyOn(xtermScreen, "getBoundingClientRect").mockReturnValue({
    left: 0,
    top: 0,
    right: 400,
    bottom: 200,
    width: 400,
    height: 200,
    x: 0,
    y: 0,
    toJSON: () => {},
  } as DOMRect);
  return { xterm, xtermScreen };
}

beforeEach(() => {
  mocks.sizeMode = "mirror";
  mocks.term = makeTerm(["Visit https://velaterm.com/docs now", "plain line here"]);
  mocks.openSpy = vi.spyOn(window, "open").mockImplementation(() => null);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("MobileTerminal and useTouchTerminal", () => {
  it("decouples outer .m-term-zoom from inner .m-term-host mirror scale and supports quick 2x zoom + 2D pan", () => {
    const { container } = render(
      <MobileTerminal session={session} onImages={() => {}} onTap={() => {}} />,
    );
    const wrap = container.querySelector<HTMLElement>(".m-term")!;
    const zoomEl = container.querySelector<HTMLElement>(".m-term-zoom")!;
    const hostEl = container.querySelector<HTMLElement>(".m-term-host")!;
    const { xterm } = attachMockXtermDom(hostEl, wrap);

    // Simulate usePtySession applyMirrorScale writing scale(k) directly on .m-term-host.
    hostEl.style.transform = "scale(0.45)";

    const quickBtn = screen.getByRole("button", { name: "mobile.zoomIn" });
    expect(quickBtn.textContent).toBe("2×");
    fireEvent.click(quickBtn);

    // Outer zoom layer gets 2.2x while inner mirror host transform stays completely untouched.
    expect(zoomEl.style.transform).toContain("scale(2.2)");
    expect(hostEl.style.transform).toBe("scale(0.45)");

    // In zoomed state, single-finger drag pans tx/ty in 2D without dispatching WheelEvents.
    const wheels: WheelEvent[] = [];
    xterm.addEventListener("wheel", (e) => wheels.push(e as WheelEvent));

    act(() => {
      dispatchTouch(wrap, "touchstart", [makeTouch(xterm, 200, 120)]);
      dispatchTouch(wrap, "touchmove", [makeTouch(xterm, 140, 80)]);
      dispatchTouch(wrap, "touchend", [], [makeTouch(xterm, 140, 80)]);
    });

    expect(wheels.length).toBe(0);
    expect(zoomEl.style.transform).toContain("translate(-60px, -40px) scale(2.2)");

    // Clicking reset clears outer zoom while leaving inner scale(0.45) intact.
    fireEvent.click(screen.getByText(/220% · mobile\.resetZoom/));
    expect(zoomEl.style.transform).toBe("");
    expect(hostEl.style.transform).toBe("scale(0.45)");
  });

  it("dispatches vertical wheel events with momentum scrolling at 1x and stops immediately on touchstart", () => {
    vi.useFakeTimers();
    let rafId = 1;
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = rafId++;
      rafCallbacks.set(id, cb);
      return id;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      rafCallbacks.delete(id);
    });

    mocks.sizeMode = "fit";
    const { container } = render(
      <MobileTerminal session={session} onImages={() => {}} onTap={() => {}} />,
    );
    const wrap = container.querySelector<HTMLElement>(".m-term")!;
    const hostEl = container.querySelector<HTMLElement>(".m-term-host")!;
    const { xterm } = attachMockXtermDom(hostEl, wrap);

    const deltas: number[] = [];
    xterm.addEventListener("wheel", (e) => deltas.push((e as WheelEvent).deltaY));

    act(() => {
      dispatchTouch(wrap, "touchstart", [makeTouch(xterm, 100, 180)]);
      vi.advanceTimersByTime(16);
      dispatchTouch(wrap, "touchmove", [makeTouch(xterm, 100, 150)]);
      vi.advanceTimersByTime(16);
      dispatchTouch(wrap, "touchmove", [makeTouch(xterm, 100, 100)]);
      dispatchTouch(wrap, "touchend", [], [makeTouch(xterm, 100, 100)]);
    });

    const directCount = deltas.length;
    expect(directCount).toBeGreaterThan(0);
    expect(rafCallbacks.size).toBe(1);

    // Advance one momentum frame and verify wheel delta continues decaying in the same direction.
    const firstCb = [...rafCallbacks.values()][0];
    rafCallbacks.clear();
    act(() => {
      vi.advanceTimersByTime(16);
      firstCb(performance.now());
    });
    expect(deltas.length).toBeGreaterThan(directCount);
    expect(deltas[deltas.length - 1]).toBeGreaterThan(0);

    // A new touchstart immediately brakes momentum and cancels pending RAF.
    act(() => {
      dispatchTouch(wrap, "touchstart", [makeTouch(xterm, 100, 100)]);
    });
    expect(rafCallbacks.size).toBe(0);
  });

  it("opens the link bar on a clean URL tap and invokes onTap synchronously on blank/text taps", () => {
    const onTap = vi.fn();
    mocks.sizeMode = "fit";
    const { container } = render(
      <MobileTerminal session={session} onImages={() => {}} onTap={onTap} />,
    );
    const wrap = container.querySelector<HTMLElement>(".m-term")!;
    const hostEl = container.querySelector<HTMLElement>(".m-term-host")!;
    const { xterm } = attachMockXtermDom(hostEl, wrap);

    // Row 0 has "Visit https://velaterm.com/docs now"; each col is 10px (400px / 40 cols).
    // Col 10 (clientX=105, clientY=10) hits inside the URL.
    act(() => {
      dispatchTouch(wrap, "touchstart", [makeTouch(xterm, 105, 10)]);
      dispatchTouch(wrap, "touchend", [], [makeTouch(xterm, 105, 10)]);
    });
    expect(onTap).not.toHaveBeenCalled();
    expect(screen.getByText("https://velaterm.com/docs")).toBeTruthy();

    // Clicking Open opens safely and dismisses the link bar.
    fireEvent.click(screen.getByRole("button", { name: "mobile.linkOpen" }));
    expect(mocks.openSpy).toHaveBeenCalledWith(
      "https://velaterm.com/docs",
      "_blank",
      "noopener,noreferrer",
    );
    expect(screen.queryByText("https://velaterm.com/docs")).toBeNull();

    // Tap URL again and click Type -> dismisses bar and invokes onTap synchronously.
    act(() => {
      dispatchTouch(wrap, "touchstart", [makeTouch(xterm, 105, 10)]);
      dispatchTouch(wrap, "touchend", [], [makeTouch(xterm, 105, 10)]);
    });
    fireEvent.click(screen.getByRole("button", { name: "mobile.linkType" }));
    expect(onTap).toHaveBeenCalledTimes(1);

    // Tap plain text on Row 1 (clientX=25, clientY=30): onTap MUST fire synchronously inside touchend.
    act(() => {
      dispatchTouch(wrap, "touchstart", [makeTouch(xterm, 25, 30)]);
      dispatchTouch(wrap, "touchend", [], [makeTouch(xterm, 25, 30)]);
    });
    expect(onTap).toHaveBeenCalledTimes(2);
  });

  it("auto-scrolls when dragging a selection handle into the top or bottom edge hot zone", () => {
    vi.useFakeTimers();
    let rafId = 1;
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      const id = rafId++;
      rafCallbacks.set(id, cb);
      return id;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
      rafCallbacks.delete(id);
    });

    mocks.sizeMode = "fit";
    const { container } = render(
      <MobileTerminal session={session} onImages={() => {}} onTap={() => {}} />,
    );
    const wrap = container.querySelector<HTMLElement>(".m-term")!;
    const hostEl = container.querySelector<HTMLElement>(".m-term-host")!;
    const { xterm } = attachMockXtermDom(hostEl, wrap);

    const deltas: number[] = [];
    xterm.addEventListener("wheel", (e) => deltas.push((e as WheelEvent).deltaY));

    // Long press on row 1 ("plain line here") to enter selection + start end-handle drag.
    act(() => {
      dispatchTouch(wrap, "touchstart", [makeTouch(xterm, 25, 30)]);
      vi.advanceTimersByTime(460);
    });
    expect(screen.getByRole("button", { name: "mobile.selCopy" })).toBeTruthy();

    // Drag into bottom hot zone (height=200, clientY=190 is within 36px of bottom).
    act(() => {
      dispatchTouch(wrap, "touchmove", [makeTouch(xterm, 120, 190)]);
    });
    expect(rafCallbacks.size).toBe(1);
    const step = [...rafCallbacks.values()][0];
    rafCallbacks.clear();
    act(() => step(performance.now()));
    expect(deltas.some((d) => d > 0)).toBe(true);

    // Lifting finger stops edge auto-scroll.
    act(() => {
      dispatchTouch(wrap, "touchend", [], [makeTouch(xterm, 120, 190)]);
    });
    expect(rafCallbacks.size).toBe(0);
  });
});
