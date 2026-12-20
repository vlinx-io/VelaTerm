import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Terminal } from "@xterm/xterm";
import { findVisualCursor, installImePosition } from "./imePosition";

interface MockRowSpec {
  text: string;
  inverseCols?: number[];
}

function makeFakeTerm(opts: {
  cols: number;
  rows: number;
  cursorX: number;
  cursorY: number;
  cursorHidden: boolean;
  lines: Record<number, MockRowSpec>;
  cellWidth?: number;
  cellHeight?: number;
  hasSelection?: boolean;
}) {
  const renderListeners: Array<() => void> = [];
  const cursorListeners: Array<() => void> = [];
  const scrollListeners: Array<() => void> = [];
  const resizeListeners: Array<() => void> = [];

  const textarea = document.createElement("textarea");
  textarea.className = "xterm-helper-textarea";

  const makeLine = (row: number) => {
    const spec = opts.lines[row] ?? { text: "" };
    const inv = new Set(spec.inverseCols ?? []);
    return {
      translateToString: () => spec.text,
      getCell: (col: number) => ({
        getWidth: () => 1,
        isInverse: () => (inv.has(col) ? 1 : 0),
      }),
    };
  };

  let cursorX = opts.cursorX;
  let cursorY = opts.cursorY;
  let hasSel = opts.hasSelection ?? false;

  const term = {
    cols: opts.cols,
    rows: opts.rows,
    textarea,
    options: { fontFamily: "Menlo, monospace", fontSize: 14 },
    buffer: {
      active: {
        viewportY: 0,
        get cursorX() {
          return cursorX;
        },
        get cursorY() {
          return cursorY;
        },
        getLine: (y: number) => makeLine(y),
      },
    },
    _core: {
      coreService: { isCursorHidden: opts.cursorHidden },
      _renderService: {
        dimensions: {
          css: { cell: { width: opts.cellWidth ?? 10, height: opts.cellHeight ?? 20 } },
        },
      },
    },
    hasSelection: () => hasSel,
    onRender: (cb: () => void) => {
      renderListeners.push(cb);
      return { dispose: () => {} };
    },
    onCursorMove: (cb: () => void) => {
      cursorListeners.push(cb);
      return { dispose: () => {} };
    },
    onScroll: (cb: () => void) => {
      scrollListeners.push(cb);
      return { dispose: () => {} };
    },
    onResize: (cb: () => void) => {
      resizeListeners.push(cb);
      return { dispose: () => {} };
    },
  } as unknown as Terminal;

  return {
    term,
    textarea,
    setCursor: (x: number, y: number) => {
      cursorX = x;
      cursorY = y;
      cursorListeners.forEach((cb) => cb());
    },
    setHasSelection: (v: boolean) => {
      hasSel = v;
    },
    emitRender: () => renderListeners.forEach((cb) => cb()),
  };
}

describe("imePosition (#133 Win11 Claude Code IME anchoring)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("uses the VT hardware cursor directly when cursor is visible", () => {
    const { term } = makeFakeTerm({
      cols: 80,
      rows: 24,
      cursorX: 12,
      cursorY: 5,
      cursorHidden: false,
      lines: {
        20: { text: "❯ hello ", inverseCols: [8] },
      },
    });
    expect(findVisualCursor(term)).toEqual({ col: 12, row: 5, synthetic: false });
  });

  it("locates Claude Code's synthetic inverse cursor on the prompt row when VT cursor is hidden and parked on the status bar", () => {
    const { term } = makeFakeTerm({
      cols: 80,
      rows: 24,
      // Real VT cursor parked at bottom status bar while DECTCEM is hidden
      cursorX: 42,
      cursorY: 23,
      cursorHidden: true,
      lines: {
        // Wide inverse banner should be ignored (run width > 2)
        2: { text: " STATUS BAR ", inverseCols: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] },
        // Prompt line with a single-cell inverse cursor at col 6
        20: { text: "❯ 你好 ", inverseCols: [6] },
        22: { text: "────────────────────────" },
        23: { text: "? for shortcuts" },
      },
    });
    expect(findVisualCursor(term)).toEqual({ col: 6, row: 20, synthetic: true });
  });

  it("synchronously anchors textarea and composition overlay on compositionstart and clears stale textarea value after compositionend", () => {
    const container = document.createElement("div");
    const view = document.createElement("div");
    view.className = "composition-view";
    const { term, textarea } = makeFakeTerm({
      cols: 80,
      rows: 24,
      cursorX: 0,
      cursorY: 23,
      cursorHidden: true,
      lines: {
        18: { text: "❯ test ", inverseCols: [7] },
      },
      cellWidth: 9,
      cellHeight: 18,
    });
    container.appendChild(textarea);
    container.appendChild(view);
    document.body.appendChild(container);

    const handle = installImePosition(term, container);
    // Initial sync positions textarea at synthetic cursor (col 7 * 9 = 63, row 18 * 18 = 324).
    expect(textarea.style.left).toBe("63px");
    expect(textarea.style.top).toBe("324px");
    expect(view.style.getPropertyValue("--vlx-ime-left")).toBe("63px");

    // Simulate xterm snapping textarea away before compositionstart; compositionstart must restore synchronously.
    textarea.style.left = "-9999em";
    textarea.style.top = "0px";
    textarea.value = "stale previous input";
    textarea.dispatchEvent(new Event("compositionstart", { bubbles: true }));
    expect(textarea.style.left).toBe("63px");
    expect(textarea.style.top).toBe("324px");
    expect(view.style.left).toBe("63px");
    expect(view.style.top).toBe("324px");
    // Value is NOT cleared mid-composition.
    expect(textarea.value).toBe("stale previous input");

    // End composition -> after 30ms settle window (past xterm's 0ms finalize), stale value is cleared.
    textarea.dispatchEvent(new Event("compositionend", { bubbles: true }));
    expect(textarea.value).toBe("stale previous input");
    vi.advanceTimersByTime(35);
    expect(textarea.value).toBe("");

    handle.dispose();
  });
});
