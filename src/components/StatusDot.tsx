//! Session status indicator primitives supporting process lifecycle, agent activity, and workflow wait states.

import type * as React from "react";
import type { DisplayStatus } from "../types";

export type WorkflowDisplayStatus = "awaiting_parent" | "awaiting_children" | "reported";

export function isWorkflowDisplayStatus(status: DisplayStatus): status is WorkflowDisplayStatus {
  return status === "awaiting_parent" || status === "awaiting_children" || status === "reported";
}

const COLOR: Record<DisplayStatus, string> = {
  idle: "var(--status-exited)",
  running: "var(--status-running)",
  exited: "var(--status-exited)",
  error: "var(--status-error)",
  working: "var(--status-working)",
  asking: "var(--status-asking)",
  waiting: "var(--status-waiting)",
  awaiting_parent: "var(--status-workflow-standby)",
  awaiting_children: "var(--status-workflow-children)",
  reported: "var(--status-workflow-reported)",
  background: "var(--status-background)",
  unavailable: "var(--text-faint)",
};

/**
 * Borderless workflow status glyphs shared by the sidebar tree, tabs, and textual badges:
 * - awaiting_children: cyan waving three dots (planner waiting on active children)
 * - reported: steady green check mark (executor finished and reported back)
 * - awaiting_parent: slate blue-gray pause bars (executor/reviewer standing by for parent)
 */
export function WorkflowStatusGlyph({
  status,
  title,
  ariaLabel,
  size = 14,
  onMouseEnter,
  onMouseLeave,
  onPointerDown,
}: {
  status: WorkflowDisplayStatus;
  title?: string;
  ariaLabel?: string;
  size?: number;
  onMouseEnter?: React.MouseEventHandler<HTMLSpanElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLSpanElement>;
  onPointerDown?: React.PointerEventHandler<HTMLSpanElement>;
}) {
  const label = ariaLabel ?? title;
  if (status === "awaiting_children") {
    const compact = size < 13;
    const dotSize = compact ? 2.5 : 3;
    const gap = compact ? 1.5 : 2;
    return (
      <span
        className="status-glyph st-workflow-children"
        style={compact ? { width: size, height: size, gap } : undefined}
        title={title}
        aria-label={label}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onPointerDown={onPointerDown}
      >
        <i style={compact ? { width: dotSize, height: dotSize } : undefined} aria-hidden="true" />
        <i style={compact ? { width: dotSize, height: dotSize } : undefined} aria-hidden="true" />
        <i style={compact ? { width: dotSize, height: dotSize } : undefined} aria-hidden="true" />
      </span>
    );
  }
  if (status === "reported") {
    const iconSize = Math.max(10, Math.round(size * 0.92));
    return (
      <span
        className="status-glyph st-workflow-reported"
        style={size !== 14 ? { width: size, height: size } : undefined}
        title={title}
        aria-label={label}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onPointerDown={onPointerDown}
      >
        <svg width={iconSize} height={iconSize} viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M3.2 8.4L6.6 11.7L13 4.7"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  const iconSize = Math.max(10, Math.round(size * 0.86));
  return (
    <span
      className="status-glyph st-workflow-standby"
      style={size !== 14 ? { width: size, height: size } : undefined}
      title={title}
      aria-label={label}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onPointerDown={onPointerDown}
    >
      <svg width={iconSize} height={iconSize} viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <rect x="4" y="3" width="2.75" height="10" rx="1.2" fill="currentColor" />
        <rect x="9.25" y="3" width="2.75" height="10" rx="1.2" fill="currentColor" />
      </svg>
    </span>
  );
}

export function StatusDot({
  status,
  size = 8,
}: {
  status: DisplayStatus;
  size?: number;
}) {
  if (isWorkflowDisplayStatus(status)) {
    return <WorkflowStatusGlyph status={status} size={Math.max(11, Math.round(size * 1.75))} />;
  }
  return (
    <span
      // Use a breathing animation for working and awaiting-action states so active work and user waits are recognizable
      // at a glance. Background tasks stay steady: they need no user action, and a pulse would read as a call to act.
      className={status === "working" || status === "asking" ? "vlx-status-pulse" : undefined}
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: COLOR[status],
        display: "inline-block",
        flex: "0 0 auto",
      }}
    />
  );
}
