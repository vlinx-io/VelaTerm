import { afterEach, describe, expect, it, vi } from "vitest";
import type { IBufferCell, IBufferLine, Terminal } from "@xterm/xterm";
import { linkAt, wordAt } from "./touchSelect";

/** Build a mock xterm buffer line with realistic 2-column CJK cell widths. */
function makeWideTerm(lines: string[], cols = 80): Terminal {
  const mkLine = (text: string): IBufferLine => {
    const cells: { ch: string; w: number }[] = [];
    for (const ch of text) {
      const wide = /[\u2e80-\u9fff\uff00-\uffef]/.test(ch);
      cells.push({ ch, w: wide ? 2 : 1 });
      if (wide) cells.push({ ch: "", w: 0 });
    }
    while (cells.length < cols) cells.push({ ch: " ", w: 1 });
    return {
      isWrapped: false,
      length: cols,
      translateToString: (trimRight?: boolean, startCol = 0, endCol = cols) => {
        let out = "";
        for (let c = startCol; c < Math.min(endCol, cells.length); c++) {
          if (cells[c].w > 0) out += cells[c].ch;
        }
        return trimRight ? out.replace(/\s+$/, "") : out;
      },
      getCell: (c: number) => {
        const entry = cells[c];
        if (!entry) return undefined;
        return {
          getChars: () => entry.ch,
          getWidth: () => entry.w,
        } as unknown as IBufferCell;
      },
    } as unknown as IBufferLine;
  };
  const built = lines.map(mkLine);
  return {
    cols,
    rows: Math.max(1, lines.length),
    buffer: {
      active: {
        viewportY: 0,
        getLine: (row: number) => built[row],
      },
    },
  } as unknown as Terminal;
}

function makeSimpleTerm(lines: string[], cols = 80): Terminal {
  return {
    cols,
    rows: Math.max(1, lines.length),
    buffer: {
      active: {
        viewportY: 0,
        getLine: (row: number) =>
          lines[row] !== undefined
            ? ({
                isWrapped: false,
                length: cols,
                translateToString: () => lines[row].padEnd(cols, " "),
              } as unknown as IBufferLine)
            : undefined,
      },
    },
  } as unknown as Terminal;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("mobile touchSelect word and link detection", () => {
  it("segments Chinese words accurately across 2-column CJK cells", () => {
    const term = makeWideTerm(["欢迎使用终端工具"]);
    // Columns: 欢(0-1) 迎(2-3) 使(4-5) 用(6-7) 终(8-9) 端(10-11) 工(12-13) 具(14-15)
    const hit = wordAt(term, [0, 8]);
    // Must not select the whole 16-column Chinese sentence.
    expect(hit.start[0]).toBe(0);
    expect(hit.end[0]).toBe(0);
    expect(hit.start[1]).toBeLessThanOrEqual(8);
    expect(hit.end[1]).toBeGreaterThanOrEqual(9);
    expect(hit.end[1] - hit.start[1] + 1).toBeLessThan(16);
  });

  it("selects English identifiers and whitespace cells cleanly", () => {
    const term = makeSimpleTerm(["const hello_world = 42;"]);
    expect(wordAt(term, [0, 8])).toEqual({ start: [0, 6], end: [0, 16] });
    expect(wordAt(term, [0, 5])).toEqual({ start: [0, 5], end: [0, 5] });
  });

  it("selects an entire URL in wordAt and strips trailing sentence punctuation", () => {
    const line = "Docs: (https://velaterm.com/docs/mobile?tab=1#top).";
    const term = makeSimpleTerm([line]);
    const startCol = line.indexOf("https://");
    const endCol = line.indexOf("#top") + 3;
    expect(wordAt(term, [0, startCol + 10])).toEqual({
      start: [0, startCol],
      end: [0, endCol],
    });
    expect(linkAt(term, [0, startCol])).toBe("https://velaterm.com/docs/mobile?tab=1#top");
    expect(linkAt(term, [0, endCol])).toBe("https://velaterm.com/docs/mobile?tab=1#top");
    expect(linkAt(term, [0, startCol - 1])).toBeNull();
    expect(linkAt(term, [0, endCol + 1])).toBeNull();
  });

  it("preserves balanced parentheses inside URLs", () => {
    const line = "Ref https://en.wikipedia.org/wiki/Terminal_(macOS), ok";
    const term = makeSimpleTerm([line]);
    const col = line.indexOf("wikipedia");
    expect(linkAt(term, [0, col])).toBe("https://en.wikipedia.org/wiki/Terminal_(macOS)");
  });

  it("falls back to whitespace boundaries when Intl.Segmenter is unavailable", () => {
    vi.stubGlobal("Intl", {});
    const term = makeSimpleTerm(["alpha beta-gamma delta"]);
    expect(wordAt(term, [0, 8])).toEqual({ start: [0, 6], end: [0, 15] });
  });
});
