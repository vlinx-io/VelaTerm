//! Lightweight mobile replacement for TerminalView. Retains `usePtySession` integration
//! (spawn/attach, scrollback replay, reconnect recovery, size mirroring), pasted/dropped image
//! injection, `RunStrip` (`vrun` background tasks), in-terminal search, mobile-only font size,
//! decoupled Mirror-mode pinch/quick zoom, and safe tap-to-open terminal link actions.

import { useEffect, useRef, useState } from "react";
import Icons from "../components/Icons";
import { useT } from "../i18n";
import { copyText } from "../ipc/info";
import { usePtySession } from "../hooks/usePtySession";
import { RunStrip } from "../layout/CenterPane/RunStrip";
import { imagesFromClipboard, imagesFromDrop } from "../terminal/imageInput";
import { clearSearch, findNext, findPrevious, focusTerminal } from "../terminal/registry";
import type { Session, SessionKind } from "../types";
import { useTouchTerminal } from "./useTouchTerminal";
import { useMobileBackClaim } from "./backStack";
import { useMobileTermFontSize } from "./mobileTermPrefs";

const QUICK_ZOOM_SCALE = 2.2;

const AGENT_DISPLAY_NAMES: Record<SessionKind, string> = {
  terminal: "Terminal",
  claude: "Claude",
  codex: "Codex",
  antigravity: "Antigravity",
  opencode: "OpenCode",
  copilot: "Copilot",
  cursor: "Cursor",
  cline: "Cline",
  pi: "Pi",
  omp: "OMP",
  kimi: "Kimi Code",
  kiro: "Kiro",
  grok: "Grok Build",
  droid: "Droid",
  amp: "Amp",
  zoo: "Zoo Code",
  zcode: "ZCode",
  crush: "Crush",
  deepseek: "DeepSeek",
  browser: "Browser",
};

export function MobileTerminal({
  session,
  cwd,
  hidden = false,
  onImages,
  imgError,
  onTap,
  searchOpen = false,
  onCloseSearch,
}: {
  session: Session;
  cwd?: string;
  /** True while kept alive in the mobile LRU background pool (`display: none`). */
  hidden?: boolean;
  /** Send pasted or dropped images upward for upload, path injection, and shared error handling. */
  onImages: (files: File[]) => void;
  /** Image-upload error managed by the parent and cleared after five seconds; empty means hidden. */
  imgError?: string | null;
  /** Replaces the default tap action of focusing the terminal for keystroke input. */
  onTap?: () => void;
  /** Whether the compact in-terminal search bar is open. */
  searchOpen?: boolean;
  onCloseSearch?: () => void;
}) {
  const t = useT();
  const { fontSize } = useMobileTermFontSize();
  const { containerRef, starting, sizeMode, ptyDims, takeoverSize } = usePtySession(
    session,
    cwd,
    hidden,
    { fontSizeOverride: fontSize },
  );
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Touch layer: swipe to scroll with momentum, tap for links/keyboard, long-press to select,
  // and Mirror-mode pinch zoom + zoomed 2D viewport pan.
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const { overlay, copy, cancel, zoom, zoomTo, resetZoom, activeLink, dismissLink } =
    useTouchTerminal(wrapRef, session.id, onTap, sizeMode === "mirror");

  useEffect(() => {
    if (sizeMode !== "mirror") resetZoom();
  }, [sizeMode, resetZoom]);

  useEffect(() => {
    if (hidden) dismissLink();
  }, [hidden, dismissLink]);

  useEffect(() => {
    if (searchOpen && !hidden) {
      searchInputRef.current?.focus();
    } else if (!searchOpen && searchQuery) {
      clearSearch(session.id);
    }
  }, [searchOpen, hidden, searchQuery, session.id]);

  useMobileBackClaim(() => {
    if (searchOpen) {
      clearSearch(session.id);
      onCloseSearch?.();
      return true;
    }
    return false;
  }, searchOpen && !hidden);

  useMobileBackClaim(() => {
    cancel();
    return true;
  }, overlay !== null && !hidden);

  useMobileBackClaim(() => {
    dismissLink();
    return true;
  }, activeLink !== null && !hidden);

  const closeSearchBar = () => {
    clearSearch(session.id);
    setSearchQuery("");
    onCloseSearch?.();
  };

  const zoomed = sizeMode === "mirror" && zoom.scale > 1.01;

  return (
    <div className="m-term-shell">
      <RunStrip sessionId={session.id} />
      {searchOpen && (
        <div className="m-term-search" data-ctl>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            placeholder={t("search.placeholder")}
            aria-label={t("mobile.findInTerminal")}
            onChange={(e) => {
              const v = e.target.value;
              setSearchQuery(v);
              if (v) findNext(session.id, v);
              else clearSearch(session.id);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (searchQuery) {
                  if (e.shiftKey) findPrevious(session.id, searchQuery);
                  else findNext(session.id, searchQuery);
                }
              } else if (e.key === "Escape") {
                e.preventDefault();
                closeSearchBar();
              }
            }}
          />
          <button
            type="button"
            className="vlx-btn m-term-search-btn"
            aria-label={t("common.prev")}
            onClick={() => { if (searchQuery) findPrevious(session.id, searchQuery); }}
          >
            <Icons.chevUp size={14} />
          </button>
          <button
            type="button"
            className="vlx-btn m-term-search-btn"
            aria-label={t("common.next")}
            onClick={() => { if (searchQuery) findNext(session.id, searchQuery); }}
          >
            <Icons.chevD size={14} />
          </button>
          <button
            type="button"
            className="vlx-btn m-term-search-btn"
            aria-label={t("common.close")}
            onClick={closeSearchBar}
          >
            <Icons.close size={14} />
          </button>
        </div>
      )}
      <div
        ref={wrapRef}
        className="m-term"
        onPasteCapture={(e) => {
          const imgs = imagesFromClipboard(e.clipboardData);
          if (imgs.length) {
            e.preventDefault();
            e.stopPropagation();
            onImages(imgs);
          }
        }}
        onDragOver={(e) => {
          if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          const imgs = imagesFromDrop(e.dataTransfer);
          if (imgs.length) {
            e.preventDefault();
            onImages(imgs);
          }
        }}
      >
        {/* Decoupled transform layers: `.m-term-zoom` owns user pinch/pan zoom while inner
            `.m-term-host` stays free of React inline transform so `applyMirrorScale` writes `scale(k)` cleanly. */}
        <div
          className="m-term-zoom"
          style={
            zoomed
              ? {
                  transform: `translate(${zoom.tx}px, ${zoom.ty}px) scale(${zoom.scale})`,
                  transformOrigin: "0 0",
                }
              : undefined
          }
        >
          <div ref={containerRef} className="m-term-host" />
        </div>

        {overlay && (
          <>
            {overlay.rects.map((r, i) => (
              <div
                key={i}
                className="m-sel-rect"
                style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
              />
            ))}
            {overlay.start && (
              <div
                className="m-sel-handle"
                style={{ left: overlay.start.x, top: overlay.start.y }}
              />
            )}
            {overlay.end && (
              <div
                className="m-sel-handle"
                style={{ left: overlay.end.x, top: overlay.end.y }}
              />
            )}
            <div className="m-sel-bar" data-ctl>
              <button type="button" className="m-sel-btn" data-ctl onClick={copy}>
                {t("mobile.selCopy")}
              </button>
              <button type="button" className="m-sel-btn" data-ctl onClick={cancel}>
                {t("mobile.selCancel")}
              </button>
            </div>
          </>
        )}
        {activeLink && !overlay && (
          <div className="m-link-bar" data-ctl role="region" aria-label={t("mobile.linkActions")}>
            <span className="m-link-url" title={activeLink}>{activeLink}</span>
            <div className="m-link-actions">
              <button
                type="button"
                className="m-sel-btn"
                data-ctl
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  window.open(activeLink, "_blank", "noopener,noreferrer");
                  dismissLink();
                }}
              >
                {t("mobile.linkOpen")}
              </button>
              <button
                type="button"
                className="m-sel-btn"
                data-ctl
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  void copyText(activeLink);
                  dismissLink();
                }}
              >
                {t("mobile.selCopy")}
              </button>
              <button
                type="button"
                className="m-sel-btn"
                data-ctl
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => {
                  dismissLink();
                  if (onTap) onTap();
                  else focusTerminal(session.id);
                }}
              >
                {t("mobile.linkType")}
              </button>
            </div>
          </div>
        )}
        {sizeMode === "mirror" && (
          zoomed ? (
            <button
              type="button"
              className="m-zoom-reset"
              data-ctl
              onPointerDown={(e) => e.preventDefault()}
              onClick={resetZoom}
            >
              {Math.round(zoom.scale * 100)}% · {t("mobile.resetZoom")}
            </button>
          ) : (
            <button
              type="button"
              className="m-zoom-reset m-zoom-quick"
              data-ctl
              aria-label={t("mobile.zoomIn")}
              title={t("mobile.zoomIn")}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => zoomTo(QUICK_ZOOM_SCALE)}
            >
              2×
            </button>
          )
        )}
        {sizeMode === "mirror" && (
          <button
            type="button"
            className="m-mirror-badge"
            data-ctl
            onPointerDown={(e) => e.preventDefault()}
            onClick={takeoverSize}
          >
            {t("term.mirrorBadgeMobile", ptyDims ? ` ${ptyDims.cols}×${ptyDims.rows}` : "")}
          </button>
        )}
        {imgError && <div className="m-img-error">{imgError}</div>}
        {starting && (
          <div className="m-starting">
            {t("term.starting", AGENT_DISPLAY_NAMES[session.kind] ?? "Claude")}
          </div>
        )}
      </div>
    </div>
  );
}
