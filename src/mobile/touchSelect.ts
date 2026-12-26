//! Pure calculations for mobile touch selection: pixel/buffer conversion, word selection, highlight
//! rectangles, handle anchors, and text extraction.
//!
//! Everything uses public xterm APIs and DOM measurements, never internal fields. Built-in selection
//! may be disabled for Claude sessions, but buffer access and `.xterm-screen` measurement remain valid:
//! - `.xterm-screen.getBoundingClientRect()` includes mirror-mode CSS scaling; dividing by terminal
//!   columns and rows yields scale-independent cell dimensions.
//! - The top visible absolute buffer row is `term.buffer.active.viewportY`.
//! - Text comes from `buffer.active.getLine(absRow)?.translateToString(trimRight, startCol, endCol)`.

import type { IBufferLine, Terminal } from "@xterm/xterm";

/** Buffer coordinate `[absolute row, column]`, with inclusive columns from 0 to cols - 1. */
export type Pt = [number, number];

/** Highlight rectangle in pixels relative to the wrapper. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Selection-handle anchor at a cell's bottom edge, in wrapper-relative pixels. */
export interface HandleAnchor {
  x: number;
  y: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const URL_RE = /https?:\/\/[^\s"'<>]+/g;

function isSpaceChar(ch: string | undefined): boolean {
  return ch === undefined || ch === " " || ch === "\t" || ch === "\u00a0";
}

/** Trim trailing sentence punctuation or unmatched closing brackets from a matched URL. */
function trimUrlTrailing(raw: string): string {
  let url = raw;
  while (url.length > 0) {
    const last = url[url.length - 1];
    if (".,;:!?".includes(last)) {
      url = url.slice(0, -1);
      continue;
    }
    if (last === ")" || last === "]" || last === "}") {
      const open = last === ")" ? "(" : last === "]" ? "[" : "{";
      let openCount = 0;
      let closeCount = 0;
      for (const ch of url) {
        if (ch === open) openCount++;
        else if (ch === last) closeCount++;
      }
      if (closeCount > openCount) {
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return url;
}

interface MappedLine {
  text: string;
  colToStr: number[];
  strToStartCol: number[];
  strToEndCol: number[];
}

/** Build bidirectional mappings between terminal columns and line text, preserving wide CJK cells. */
function readMappedLine(line: IBufferLine, cols: number): MappedLine {
  if (typeof line.getCell === "function") {
    const colToStr = new Array<number>(cols).fill(-1);
    const strToStartCol: number[] = [];
    const strToEndCol: number[] = [];
    let text = "";
    let prevStartIdx = -1;
    for (let c = 0; c < cols; c++) {
      const cell = line.getCell(c);
      if (!cell) {
        const idx = text.length;
        text += " ";
        colToStr[c] = idx;
        strToStartCol.push(c);
        strToEndCol.push(c);
        prevStartIdx = idx;
        continue;
      }
      const w = cell.getWidth();
      if (w === 0) {
        colToStr[c] = prevStartIdx >= 0 ? prevStartIdx : text.length;
        continue;
      }
      const ch = cell.getChars() || " ";
      const idx = text.length;
      const endCol = Math.min(cols - 1, c + Math.max(1, w) - 1);
      text += ch;
      colToStr[c] = idx;
      for (let k = 0; k < ch.length; k++) {
        strToStartCol.push(c);
        strToEndCol.push(endCol);
      }
      prevStartIdx = idx;
    }
    return { text, colToStr, strToStartCol, strToEndCol };
  }
  const text = line.translateToString(false);
  const colToStr = new Array<number>(cols);
  const strToStartCol = new Array<number>(text.length);
  const strToEndCol = new Array<number>(text.length);
  for (let i = 0; i < text.length; i++) {
    const col = Math.min(cols - 1, i);
    strToStartCol[i] = col;
    strToEndCol[i] = col;
  }
  for (let c = 0; c < cols; c++) {
    colToStr[c] = c < text.length ? c : -1;
  }
  return { text, colToStr, strToStartCol, strToEndCol };
}

function findUrlRange(
  mapped: MappedLine,
  col: number,
): { url: string; startCol: number; endCol: number } | null {
  const idx = mapped.colToStr[col];
  if (idx === undefined || idx < 0) return null;
  URL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = URL_RE.exec(mapped.text)) !== null) {
    const url = trimUrlTrailing(match[0]);
    if (!url) continue;
    const startIdx = match.index;
    const endIdx = startIdx + url.length - 1;
    if (idx >= startIdx && idx <= endIdx) {
      return {
        url,
        startCol: mapped.strToStartCol[startIdx] ?? col,
        endCol: mapped.strToEndCol[endIdx] ?? col,
      };
    }
  }
  return null;
}

let cachedSegmenterCtor: unknown = null;
let cachedSegmenter: Intl.Segmenter | null = null;

function getWordSegmenter(): Intl.Segmenter | null {
  if (typeof Intl === "undefined") return null;
  const Ctor = (Intl as typeof Intl & { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (typeof Ctor !== "function") return null;
  if (cachedSegmenterCtor !== Ctor) {
    cachedSegmenterCtor = Ctor;
    cachedSegmenter = new Ctor(undefined, { granularity: "word" });
  }
  return cachedSegmenter;
}

/** Return the terminal grid DOM element (`.xterm-screen`). */
export function screenOf(wrap: HTMLElement): HTMLElement | null {
  return wrap.querySelector<HTMLElement>(".xterm-screen");
}

/** Return on-screen cell dimensions including mirror scaling, or null when unmeasurable. */
function cellSize(term: Terminal, screen: HTMLElement) {
  const rect = screen.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { rect, cw: rect.width / term.cols, ch: rect.height / term.rows };
}

/** Convert a viewport pixel to a buffer coordinate with clamped columns and absolute rows. */
export function pointToCell(
  term: Terminal,
  screen: HTMLElement,
  clientX: number,
  clientY: number,
): Pt | null {
  const cs = cellSize(term, screen);
  if (!cs) return null;
  const col = clamp(Math.floor((clientX - cs.rect.left) / cs.cw), 0, term.cols - 1);
  const vrow = clamp(Math.floor((clientY - cs.rect.top) / cs.ch), 0, term.rows - 1);
  return [term.buffer.active.viewportY + vrow, col];
}

/** Order two inclusive points by row then column. */
export function order(a: Pt, b: Pt): { start: Pt; end: Pt } {
  if (a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])) return { start: a, end: b };
  return { start: b, end: a };
}

/** Return the URL covering a terminal buffer cell, or null when none is hit. */
export function linkAt(term: Terminal, pt: Pt): string | null {
  const [row, col] = pt;
  const line = term.buffer.active.getLine(row);
  if (!line) return null;
  const hit = findUrlRange(readMappedLine(line, term.cols), col);
  return hit ? hit.url : null;
}

/** Select the full URL or locale-aware word at a cell, falling back to whitespace boundaries. */
export function wordAt(term: Terminal, pt: Pt): { start: Pt; end: Pt } {
  const [row, col] = pt;
  const line = term.buffer.active.getLine(row);
  if (!line) return { start: [row, col], end: [row, col] };
  const mapped = readMappedLine(line, term.cols);
  const idx = mapped.colToStr[col];
  if (idx === undefined || idx < 0 || isSpaceChar(mapped.text[idx])) {
    return { start: [row, col], end: [row, col] };
  }
  const urlHit = findUrlRange(mapped, col);
  if (urlHit) {
    return { start: [row, urlHit.startCol], end: [row, urlHit.endCol] };
  }
  const segmenter = getWordSegmenter();
  if (segmenter) {
    for (const seg of segmenter.segment(mapped.text)) {
      const segStart = seg.index;
      const segEnd = segStart + seg.segment.length - 1;
      if (idx >= segStart && idx <= segEnd) {
        return {
          start: [row, mapped.strToStartCol[segStart] ?? col],
          end: [row, mapped.strToEndCol[segEnd] ?? col],
        };
      }
    }
  }
  let s = idx;
  let e = idx;
  while (s > 0 && !isSpaceChar(mapped.text[s - 1])) s--;
  while (e < mapped.text.length - 1 && !isSpaceChar(mapped.text[e + 1])) e++;
  return {
    start: [row, mapped.strToStartCol[s] ?? col],
    end: [row, mapped.strToEndCol[e] ?? col],
  };
}

/** Build highlight rectangles for visible rows; inclusive endpoints extend through the final cell. */
export function selectionRects(
  term: Terminal,
  screen: HTMLElement,
  wrap: HTMLElement,
  start: Pt,
  end: Pt,
): Rect[] {
  const cs = cellSize(term, screen);
  if (!cs) return [];
  const wrapRect = wrap.getBoundingClientRect();
  const offX = cs.rect.left - wrapRect.left;
  const offY = cs.rect.top - wrapRect.top;
  const top = term.buffer.active.viewportY;
  const bottom = top + term.rows - 1;
  const rects: Rect[] = [];
  for (let row = start[0]; row <= end[0]; row++) {
    if (row < top || row > bottom) continue;
    const c0 = row === start[0] ? start[1] : 0;
    const c1 = (row === end[0] ? end[1] : term.cols - 1) + 1; // Exclusive right edge.
    const vi = row - top;
    rects.push({
      x: offX + c0 * cs.cw,
      y: offY + vi * cs.ch,
      w: (c1 - c0) * cs.cw,
      h: cs.ch,
    });
  }
  return rects;
}

/** Return endpoint handle anchors at cell bottoms, or null for endpoints outside the viewport. */
export function handleAnchors(
  term: Terminal,
  screen: HTMLElement,
  wrap: HTMLElement,
  start: Pt,
  end: Pt,
): { start: HandleAnchor | null; end: HandleAnchor | null } {
  const cs = cellSize(term, screen);
  if (!cs) return { start: null, end: null };
  const wrapRect = wrap.getBoundingClientRect();
  const offX = cs.rect.left - wrapRect.left;
  const offY = cs.rect.top - wrapRect.top;
  const top = term.buffer.active.viewportY;
  const bottom = top + term.rows - 1;
  const anchor = (pt: Pt, rightEdge: boolean): HandleAnchor | null => {
    if (pt[0] < top || pt[0] > bottom) return null;
    const col = rightEdge ? pt[1] + 1 : pt[1];
    return { x: offX + col * cs.cw, y: offY + (pt[0] - top + 1) * cs.ch };
  };
  return { start: anchor(start, false), end: anchor(end, true) };
}

/** Extract inclusive selection text, joining wrapped rows and adding newlines only for hard breaks. */
export function selectionText(term: Terminal, start: Pt, end: Pt): string {
  const buf = term.buffer.active;
  const parts: string[] = [];
  for (let row = start[0]; row <= end[0]; row++) {
    const line = buf.getLine(row);
    if (!line) continue;
    const c0 = row === start[0] ? start[1] : 0;
    const c1 = (row === end[0] ? end[1] : term.cols - 1) + 1;
    const seg = line.translateToString(true, c0, c1);
    parts.push(seg);
    if (row < end[0]) {
      // Do not add a newline before a wrapped continuation; hard line breaks retain one.
      const next = buf.getLine(row + 1);
      parts.push(next?.isWrapped ? "" : "\n");
    }
  }
  return parts.join("");
}
