//! Anchors xterm's helper textarea and IME pre-edit overlay at the true visual cursor (#133).
//!
//! Why the Windows 11 IME candidate window floats away from Claude Code's CLI input box:
//! 1. Ink-based TUIs such as Claude Code hide the VT hardware cursor (`DECTCEM` `\x1b[?25l`) and render
//!    a synthetic inverse-video cursor cell inside the prompt box, while parking the real VT cursor on
//!    the status bar below (or at row 0). xterm's `_syncTextArea` and `updateCompositionElements` only
//!    consult `buffer.x`/`buffer.y`, so both `.xterm-helper-textarea` and `.composition-view` land far
//!    from the user's input line.
//! 2. xterm only calls `_syncTextArea` on `onCursorMove` — not on `compositionstart`, `scroll`, `resize`,
//!    or tab reveal — whereas Windows 11 TSF queries the textarea rect synchronously at `compositionstart`
//!    (and `keydown` 229). If `.xterm-helper-textarea` is still at its default `left: -9999em` or stale
//!    coordinates, TSF clamps the candidate popup to the window corner.
//! 3. xterm leaves committed text in `.xterm-helper-textarea` until Enter, Ctrl+C, or blur. Across a
//!    multi-clause Chinese sentence, the stale text pushes the textarea's internal caret rightward, making
//!    TSF drift the candidate box away from the cursor.
//!
//! This module resolves the visual cursor (honoring a 1–2 cell inverse-video cursor when the VT cursor is
//! hidden), keeps `.xterm-helper-textarea` and `.composition-view` aligned before and during composition,
//! sets `--vlx-ime-left` so `.composition-view` wraps at the pane edge without inflating its bounding box,
//! and clears idle `textarea.value` shortly after `compositionend`.

import type { Terminal } from "@xterm/xterm";

export interface ImePosition {
  dispose: () => void;
}

export interface CursorCell {
  col: number;
  row: number;
  synthetic: boolean;
}

interface InternalCoreLike {
  coreService?: { isCursorHidden?: boolean };
  _renderService?: { dimensions?: { css?: { cell?: { width?: number; height?: number } } } };
}

/** Check whether the terminal currently has the VT hardware cursor hidden (`DECTCEM` off). */
export function isHardwareCursorHidden(term: Terminal): boolean {
  const core = (term as unknown as { _core?: InternalCoreLike })._core;
  return core?.coreService?.isCursorHidden === true;
}

/**
 * Resolve the visual cursor cell in viewport coordinates `(col, row)`.
 *
 * When the VT hardware cursor is visible, returns `(buffer.cursorX, buffer.cursorY)`.
 * When hidden (e.g. Claude Code / Ink TUI), scans visible viewport lines from bottom to top for a
 * synthetic inverse-video block cursor (a 1–2 column inverse run, ignoring wide inverse banners/selections),
 * preferring prompt rows (`❯` / `>`) when multiple candidates exist.
 */
export function findVisualCursor(term: Terminal): CursorCell {
  const buf = term.buffer.active;
  const fallback: CursorCell = {
    col: Math.max(0, Math.min(buf.cursorX, Math.max(0, term.cols - 1))),
    row: Math.max(0, Math.min(buf.cursorY, Math.max(0, term.rows - 1))),
    synthetic: false,
  };
  if (!isHardwareCursorHidden(term)) return fallback;

  const viewportY = buf.viewportY;
  let bottomMostCandidate: CursorCell | null = null;
  let promptCandidate: CursorCell | null = null;

  for (let row = term.rows - 1; row >= 0; row -= 1) {
    const line = buf.getLine(viewportY + row);
    if (!line) continue;
    let col = 0;
    let rowRun: { col: number; width: number } | null = null;
    let multipleRuns = false;
    while (col < term.cols) {
      const cell = line.getCell(col);
      if (!cell) {
        col += 1;
        continue;
      }
      const w = Math.max(1, cell.getWidth());
      if (cell.isInverse() !== 0) {
        const start = col;
        let runWidth = 0;
        while (col < term.cols) {
          const c = line.getCell(col);
          if (!c || c.isInverse() === 0) break;
          const cw = Math.max(1, c.getWidth());
          runWidth += cw;
          col += cw;
        }
        // Only treat a single-character (1 or 2 columns for CJK) inverse cell as a synthetic cursor;
        // longer inverse spans are highlighted bars, menus, or selected text.
        if (runWidth >= 1 && runWidth <= 2) {
          if (rowRun) multipleRuns = true;
          else rowRun = { col: start, width: runWidth };
        }
      } else {
        col += w;
      }
    }
    if (!rowRun || multipleRuns) continue;

    const candidate: CursorCell = { col: rowRun.col, row, synthetic: true };
    if (!bottomMostCandidate) bottomMostCandidate = candidate;
    const text = line.translateToString(true);
    if (/[❯›>]/.test(text)) {
      promptCandidate = candidate;
      break;
    }
  }

  return promptCandidate ?? bottomMostCandidate ?? fallback;
}

function readCellMetrics(term: Terminal, container: HTMLElement): { width: number; height: number } | null {
  const core = (term as unknown as { _core?: InternalCoreLike })._core;
  const cell = core?._renderService?.dimensions?.css?.cell;
  if (cell && cell.width && cell.width > 0 && cell.height && cell.height > 0) {
    return { width: cell.width, height: cell.height };
  }
  const screen = container.querySelector<HTMLElement>(".xterm-screen");
  if (!screen || term.cols <= 0 || term.rows <= 0) return null;
  const rect = screen.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { width: rect.width / term.cols, height: rect.height / term.rows };
}

/**
 * Installs visual-cursor IME anchoring on one opened xterm instance.
 */
export function installImePosition(term: Terminal, container: HTMLElement): ImePosition {
  let composing = false;
  let clearTimer: ReturnType<typeof setTimeout> | undefined;
  let pendingSync: ReturnType<typeof setTimeout> | undefined;

  const textarea = () => term.textarea ?? container.querySelector<HTMLTextAreaElement>(".xterm-helper-textarea");
  const overlay = () => container.querySelector<HTMLElement>(".composition-view");

  const cancelClear = () => {
    if (clearTimer !== undefined) {
      clearTimeout(clearTimer);
      clearTimer = undefined;
    }
  };

  const applyPosition = (activeComposition: boolean) => {
    const ta = textarea();
    if (!ta) return;
    const metrics = readCellMetrics(term, container);
    if (!metrics) return;

    const cursor = findVisualCursor(term);
    const left = Math.max(0, Math.round(cursor.col * metrics.width));
    const top = Math.max(0, Math.round(cursor.row * metrics.height));
    const cellW = Math.max(1, Math.round(metrics.width));
    const cellH = Math.max(1, Math.round(metrics.height));

    ta.style.left = `${left}px`;
    ta.style.top = `${top}px`;
    if (term.options.fontFamily) ta.style.fontFamily = term.options.fontFamily;
    if (term.options.fontSize) ta.style.fontSize = `${term.options.fontSize}px`;
    ta.scrollLeft = 0;
    ta.scrollTop = 0;

    const view = overlay();
    if (view) {
      view.style.setProperty("--vlx-ime-left", `${left}px`);
      if (activeComposition) {
        view.style.left = `${left}px`;
        view.style.top = `${top}px`;
        view.style.lineHeight = `${cellH}px`;
        const rect = view.getBoundingClientRect();
        ta.style.width = `${Math.max(Math.round(rect.width), cellW)}px`;
        ta.style.height = `${Math.max(Math.round(rect.height), cellH)}px`;
        ta.style.lineHeight = `${cellH}px`;
      }
    } else if (activeComposition) {
      ta.style.width = `${cellW}px`;
      ta.style.height = `${cellH}px`;
      ta.style.lineHeight = `${cellH}px`;
    }
  };

  // Run after xterm's own `setTimeout(..., 0)` inside `updateCompositionElements` so a synthetic
  // cursor position is not overwritten by xterm snapping back to the parked VT cursor.
  const schedulePostCompositionSync = () => {
    if (pendingSync !== undefined) clearTimeout(pendingSync);
    pendingSync = setTimeout(() => {
      pendingSync = undefined;
      if (composing) applyPosition(true);
    }, 0);
  };

  const onCompositionStart = () => {
    cancelClear();
    composing = true;
    // Sync synchronously BEFORE xterm and Windows TSF query the composition anchor rect.
    applyPosition(true);
    schedulePostCompositionSync();
  };

  const onCompositionUpdate = () => {
    if (!composing) return;
    applyPosition(true);
    schedulePostCompositionSync();
  };

  const onCompositionEnd = () => {
    composing = false;
    if (pendingSync !== undefined) {
      clearTimeout(pendingSync);
      pendingSync = undefined;
    }
    // Wait past xterm's `setTimeout(..., 0)` in `_finalizeComposition` before emptying the textarea
    // so committed characters are never truncated, while preventing stale text from drifting TSF.
    cancelClear();
    clearTimer = setTimeout(() => {
      clearTimer = undefined;
      if (composing || term.hasSelection()) return;
      const ta = textarea();
      if (!ta) return;
      if (ta.value.length > 0) {
        ta.value = "";
        ta.scrollLeft = 0;
        ta.scrollTop = 0;
      }
      applyPosition(false);
    }, 30);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.keyCode === 229 || e.key === "Process") {
      cancelClear();
      applyPosition(composing);
    }
  };

  const onFocus = () => applyPosition(composing);

  const onTermUpdate = () => {
    if (composing) {
      applyPosition(true);
      schedulePostCompositionSync();
    } else {
      applyPosition(false);
    }
  };

  container.addEventListener("compositionstart", onCompositionStart, true);
  container.addEventListener("compositionupdate", onCompositionUpdate);
  container.addEventListener("compositionend", onCompositionEnd, true);
  container.addEventListener("keydown", onKeyDown, true);
  container.addEventListener("focusin", onFocus, true);

  const renderDisp = term.onRender(onTermUpdate);
  const cursorDisp = term.onCursorMove(onTermUpdate);
  const scrollDisp = term.onScroll(onTermUpdate);
  const resizeDisp = term.onResize(onTermUpdate);

  // Initial sync so the textarea leaves xterm.css's `left: -9999em` right after open.
  applyPosition(false);

  return {
    dispose: () => {
      cancelClear();
      if (pendingSync !== undefined) {
        clearTimeout(pendingSync);
        pendingSync = undefined;
      }
      container.removeEventListener("compositionstart", onCompositionStart, true);
      container.removeEventListener("compositionupdate", onCompositionUpdate);
      container.removeEventListener("compositionend", onCompositionEnd, true);
      container.removeEventListener("keydown", onKeyDown, true);
      container.removeEventListener("focusin", onFocus, true);
      renderDisp.dispose();
      cursorDisp.dispose();
      scrollDisp.dispose();
      resizeDisp.dispose();
    },
  };
}
