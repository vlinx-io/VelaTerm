//! Vlinx-style session status indicator shared by the left project tree and center tabs for consistent icons.
//! Color semantics: ready (running) = blue; working = breathing green; awaiting action (asking) = breathing yellow;
//! replied (waiting) = magenta; replied with background work still running (background) = steady cyan, since it needs no user action;
//! workflow waits = borderless glyphs (cyan waving dots for awaiting_children, steady green check for reported, slate pause for awaiting_parent);
//! idle = no indicator. Unread notifications take precedence as a rippling yellow dot and clear when the session opens.

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "../i18n";
import { useTermStore } from "../store/termStore";
import type { DisplayStatus } from "../types";
import { isWorkflowDisplayStatus, WorkflowStatusGlyph } from "./StatusDot";

// Show the status tooltip quickly on hover (before native title's delay) and auto-dismiss if stranded.
const TIP_SHOW_DELAY = 80;
const TIP_MAX_VISIBLE = 5000;

interface StatusTip {
  text: string;
  x: number;
  y: number;
  align: "left" | "center" | "right";
  above: boolean;
}

export function StatusIndicator({
  status,
  unread,
}: {
  status: DisplayStatus;
  unread?: boolean;
}) {
  const t = useT();
  const quietViewed = useTermStore((s) => s.quietViewedIndicator);
  const [tip, setTip] = useState<StatusTip | null>(null);
  const showTimer = useRef<number | null>(null);
  const triggerEl = useRef<HTMLElement | null>(null);

  const label = unread
    ? t("indicator.unread")
    : status === "asking"
      ? t("status.asking")
      : status === "waiting"
        ? (quietViewed ? null : t("status.waiting"))
        : status === "reported"
          ? t("status.reported")
          : status === "awaiting_parent"
            ? t("status.awaitingParent")
            : status === "awaiting_children"
              ? t("status.awaitingChildren")
              : status === "background"
                ? t("status.background")
                : status === "error"
                  ? t("status.error")
                  : status === "working"
                    ? t("status.working")
                    : status === "unavailable"
                      ? t("status.unavailable")
                      : status === "running"
                        ? t("status.running")
                        : null;

  const hideTip = () => {
    if (showTimer.current != null) {
      window.clearTimeout(showTimer.current);
      showTimer.current = null;
    }
    triggerEl.current = null;
    setTip(null);
  };

  const onMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
    if (!label) return;
    const el = e.currentTarget;
    if (showTimer.current != null) window.clearTimeout(showTimer.current);
    showTimer.current = window.setTimeout(() => {
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const centerX = rect.left + rect.width / 2;
      const align: StatusTip["align"] =
        centerX < 96 ? "left" : vw - centerX < 96 ? "right" : "center";
      const x =
        align === "left"
          ? Math.max(8, rect.left)
          : align === "right"
            ? Math.min(vw - 8, rect.right)
            : centerX;
      const above = rect.top >= 36;
      const y = above ? rect.top - 6 : rect.bottom + 6;
      triggerEl.current = el;
      setTip({ text: label, x, y, align, above });
    }, TIP_SHOW_DELAY);
  };

  // Global dismissal handles WebKit skipping mouseleave when sidebar rows scroll or reflow under the cursor.
  useEffect(() => {
    if (!tip) return;
    const dismiss = () => {
      triggerEl.current = null;
      setTip(null);
    };
    const onMove = (ev: MouseEvent) => {
      const el = triggerEl.current;
      if (!el) return dismiss();
      const r = el.getBoundingClientRect();
      if (
        ev.clientX < r.left - 2 ||
        ev.clientX > r.right + 2 ||
        ev.clientY < r.top - 2 ||
        ev.clientY > r.bottom + 2
      ) {
        dismiss();
      }
    };
    const safety = window.setTimeout(dismiss, TIP_MAX_VISIBLE);
    window.addEventListener("mousemove", onMove, true);
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("blur", dismiss);
    return () => {
      window.clearTimeout(safety);
      window.removeEventListener("mousemove", onMove, true);
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("blur", dismiss);
    };
  }, [tip]);

  // Clear pending timer on unmount or when the indicator disappears.
  useEffect(
    () => () => {
      if (showTimer.current != null) window.clearTimeout(showTimer.current);
    },
    [],
  );

  // Sync tooltip text when the underlying status changes while hovered, or hide if the indicator becomes idle.
  useEffect(() => {
    if (!label) {
      if (showTimer.current != null) {
        window.clearTimeout(showTimer.current);
        showTimer.current = null;
      }
      setTip(null);
      return;
    }
    setTip((prev) => (prev && prev.text !== label ? { ...prev, text: label } : prev));
  }, [label]);

  if (!label) return null;

  const titleAttr = tip ? undefined : label;
  const hoverProps = {
    onMouseEnter,
    onMouseLeave: hideTip,
    onPointerDown: hideTip,
  };

  let node: React.ReactNode = null;
  // Unread takes precedence as a prominent rippling dot that clears when opened (see termStore.openSession).
  if (unread) {
    node = (
      <span
        className="status-dot st-unread"
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  } else if (status === "asking") {
    node = (
      <span
        className="status-dot st-attention vlx-status-pulse"
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  } else if (status === "waiting") {
    node = (
      <span
        className="status-dot st-waiting"
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  } else if (isWorkflowDisplayStatus(status)) {
    node = (
      <WorkflowStatusGlyph
        status={status}
        title={titleAttr}
        ariaLabel={label}
        {...hoverProps}
      />
    );
  } else if (status === "background") {
    node = (
      <span
        className="status-dot st-background"
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  } else if (status === "error") {
    node = (
      <span
        className="status-dot"
        style={{ background: "var(--red)" }}
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  } else if (status === "working") {
    node = (
      <span
        className="status-dot st-working vlx-status-pulse"
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  } else if (status === "unavailable") {
    node = (
      <span
        className="status-dot"
        style={{ background: "var(--text-faint)" }}
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  } else if (status === "running") {
    node = (
      <span
        className="status-dot st-ready"
        title={titleAttr}
        aria-label={label}
        {...hoverProps}
      />
    );
  }

  if (!node) return null;

  const translateX = tip?.align === "left" ? "0%" : tip?.align === "right" ? "-100%" : "-50%";
  const translateY = tip?.above ? "-100%" : "0%";

  return (
    <>
      {node}
      {tip &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            className="status-tooltip"
            style={{
              left: tip.x,
              top: tip.y,
              transform: `translate(${translateX}, ${translateY})`,
            }}
          >
            {tip.text}
          </div>,
          document.body,
        )}
    </>
  );
}
