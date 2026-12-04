//! Shared DOM text-node highlighting and match-range scrolling for in-session chat search.
//!
//! Both v1 (`ChatSearch`) and v2 (`HistorySearch`) render conversation bubbles into the same
//! scroller (`scrollRef`). Walking visible text nodes inside `scrollRef` highlights occurrences
//! across paragraphs, lists, and inline `<code>` cells inside Markdown tables, and scrolls tall
//! messages directly to the active match range rather than stopping at the message midpoint.

import { useEffect, type RefObject } from "react";

export interface ActiveHighlightTarget {
  /** Entry or row `data-search-id` containing the active occurrence. */
  id: string;
  /** Zero-based occurrence index within the target entry. */
  ordinal: number;
  /** Monotonic token forcing re-centering when re-selecting the same match or row. */
  token?: number;
}

function buildPattern(terms: readonly string[]): RegExp | null {
  const unique = [...new Set(terms.map((term) => term.trim()).filter((term) => term.length > 0))]
    .sort((a, b) => b.length - a.length);
  if (!unique.length) return null;
  const source = unique.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return new RegExp(source, "giu");
}

function isVisibleInViewport(rect: DOMRect, viewport: DOMRect, panelBottom: number): boolean {
  const topBound = Math.max(viewport.top, panelBottom) + 8;
  return rect.top >= topBound && rect.bottom <= viewport.bottom;
}

/**
 * Highlight all matching text nodes inside `scrollRef` with CSS Custom Highlights (when supported)
 * and scroll the active occurrence inside `activeTarget` into the visible viewport.
 */
export function useChatSearchHighlight({
  scrollRef,
  panelRef,
  terms,
  highlightName,
  activeTarget,
}: {
  scrollRef?: RefObject<HTMLDivElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  terms: readonly string[];
  highlightName: string;
  activeTarget: ActiveHighlightTarget | null;
}) {
  const termKey = terms.join("\0");
  const targetId = activeTarget?.id ?? "";
  const targetOrdinal = activeTarget?.ordinal ?? 0;
  const targetToken = activeTarget?.token ?? 0;

  useEffect(() => {
    const root = scrollRef?.current;
    const pattern = buildPattern(termKey ? termKey.split("\0") : []);
    const clearHighlight = () => {
      if (typeof CSS !== "undefined" && CSS.highlights) CSS.highlights.delete(highlightName);
    };
    if (!root || !pattern) {
      clearHighlight();
      return;
    }

    let settledAt: number | null = null;
    const update = () => {
      const activeRanges: Range[] = [];
      const ranges: Range[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (node.parentElement?.closest("button, textarea, input, script, style, .sv-search")) continue;
        const text = node.textContent ?? "";
        if (!text) continue;
        pattern.lastIndex = 0;
        for (const match of text.matchAll(pattern)) {
          if (match.index === undefined || match[0].length === 0) continue;
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          ranges.push(range);
          if (targetId && node.parentElement?.closest<HTMLElement>("[data-search-id]")?.dataset.searchId === targetId) {
            activeRanges.push(range);
          }
        }
      }
      if (typeof Highlight !== "undefined" && typeof CSS !== "undefined" && CSS.highlights) {
        if (ranges.length) CSS.highlights.set(highlightName, new Highlight(...ranges));
        else CSS.highlights.delete(highlightName);
      }
      if (targetId && activeRanges.length) {
        // Re-center on initial mount and briefly while virtualizer measurements settle; once
        // settled and visible, leave manual scrolling alone.
        const now = performance.now();
        if (settledAt === null || now - settledAt < 300) {
          const range = activeRanges[Math.min(Math.max(0, targetOrdinal), activeRanges.length - 1)];
          if (typeof range.getBoundingClientRect !== "function") return;
          const rect = range.getBoundingClientRect();
          const viewport = root.getBoundingClientRect();
          if (rect.height > 0 || rect.width > 0) {
            const panelBottom = panelRef.current?.getBoundingClientRect().bottom ?? viewport.top;
            if (!isVisibleInViewport(rect, viewport, panelBottom)) {
              root.scrollTop += rect.top - viewport.top - root.clientHeight / 2;
            }
            if (settledAt === null) settledAt = now;
          }
        }
      }
    };

    let frame = requestAnimationFrame(update);
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearHighlight();
    };
  }, [scrollRef, panelRef, termKey, highlightName, targetId, targetOrdinal, targetToken]);
}
