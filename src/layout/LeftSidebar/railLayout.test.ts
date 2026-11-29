//! Unit tests for pure activity-bar ordering, custom dividers, drag reordering, and launch route detection.

import { describe, expect, it } from "vitest";
import {
  buildDefaultRailLayout,
  getRailItemMenuState,
  hasExplicitLaunchRoute,
  moveRailItem,
  RAIL_SEPARATOR,
  reorderRailItem,
  resolveRailLayout,
  sanitizeRailLayout,
  toggleRailSeparator,
  type RailItemId,
} from "./railLayout";

const BASE_ITEMS: RailItemId[] = [
  "projects",
  "terminals",
  "tasks",
  "chat",
  "archive",
  "knowledge",
  "mobile",
];

describe("railLayout", () => {
  it("builds the default grouping with built-in, plugin, and mobile dividers", () => {
    const layout = buildDefaultRailLayout(
      [...BASE_ITEMS.slice(0, -1), "plugin:colab", "plugin:rebased", "mobile"],
      new Set(["plugin:rebased"]),
    );
    expect(layout).toEqual([
      "projects",
      "terminals",
      "tasks",
      "chat",
      RAIL_SEPARATOR,
      "archive",
      "knowledge",
      RAIL_SEPARATOR,
      "plugin:colab",
      RAIL_SEPARATOR,
      "plugin:rebased",
      RAIL_SEPARATOR,
      "mobile",
    ]);
  });

  it("sanitizes malformed layouts, deduplicates items, and collapses redundant separators", () => {
    expect(sanitizeRailLayout(null)).toBeNull();
    expect(sanitizeRailLayout([])).toBeNull();
    expect(sanitizeRailLayout([RAIL_SEPARATOR, "unknown", 42])).toBeNull();
    expect(
      sanitizeRailLayout([
        RAIL_SEPARATOR,
        "knowledge",
        RAIL_SEPARATOR,
        RAIL_SEPARATOR,
        "plugin:rebased",
        "knowledge",
        "bad-id",
        RAIL_SEPARATOR,
      ]),
    ).toEqual(["knowledge", RAIL_SEPARATOR, "plugin:rebased"]);
  });

  it("moves items up and down reversibly even across dividers", () => {
    const sep = new Set<string>();
    const afterUp = moveRailItem(null, BASE_ITEMS, sep, "archive", -1);
    expect(afterUp).toEqual([
      "projects",
      "terminals",
      "tasks",
      "archive",
      RAIL_SEPARATOR,
      "chat",
      "knowledge",
      RAIL_SEPARATOR,
      "mobile",
    ]);
    const restored = moveRailItem(afterUp, BASE_ITEMS, sep, "archive", 1);
    expect(restored).toEqual(buildDefaultRailLayout(BASE_ITEMS, sep));
  });

  it("reorders dragged items into target groups and cleans up emptied divider groups", () => {
    const sep = new Set<string>();
    // Dropping Knowledge Base after Chat places it inside the top group, before the divider.
    const movedIntoTop = reorderRailItem(null, BASE_ITEMS, sep, "knowledge", "chat", "after");
    expect(movedIntoTop).toEqual([
      "projects",
      "terminals",
      "tasks",
      "chat",
      "knowledge",
      RAIL_SEPARATOR,
      "archive",
      RAIL_SEPARATOR,
      "mobile",
    ]);

    // Dragging the lone Mobile item up removes its now-trailing separator cleanly.
    const movedMobile = reorderRailItem(movedIntoTop, BASE_ITEMS, sep, "mobile", "archive", "before");
    expect(movedMobile).toEqual([
      "projects",
      "terminals",
      "tasks",
      "chat",
      "knowledge",
      RAIL_SEPARATOR,
      "mobile",
      "archive",
    ]);
  });

  it("adds and removes dividers above and below items, including across hidden entries", () => {
    const sep = new Set<string>();
    const addedBelowArchive = toggleRailSeparator(null, BASE_ITEMS, sep, "archive", "below");
    expect(addedBelowArchive).toEqual([
      "projects",
      "terminals",
      "tasks",
      "chat",
      RAIL_SEPARATOR,
      "archive",
      RAIL_SEPARATOR,
      "knowledge",
      RAIL_SEPARATOR,
      "mobile",
    ]);

    // Removing the divider above Knowledge Base removes the exact divider just added below Archive.
    const removedAboveKnowledge = toggleRailSeparator(addedBelowArchive, BASE_ITEMS, sep, "knowledge", "above");
    expect(removedAboveKnowledge).toEqual(buildDefaultRailLayout(BASE_ITEMS, sep));

    // Edge items ignore invalid divider toggles.
    expect(toggleRailSeparator(null, BASE_ITEMS, sep, "projects", "above")).toEqual(
      buildDefaultRailLayout(BASE_ITEMS, sep),
    );
    expect(toggleRailSeparator(null, BASE_ITEMS, sep, "mobile", "below")).toEqual(
      buildDefaultRailLayout(BASE_ITEMS, sep),
    );

    // Removing a divider when a hidden plugin sits between two visible items still clears it.
    const withHiddenPlugin = [
      "projects",
      "archive",
      RAIL_SEPARATOR,
      "plugin:hidden",
      "knowledge",
    ] as const;
    const visibleOnly: RailItemId[] = ["projects", "archive", "knowledge"];
    const cleared = toggleRailSeparator(withHiddenPlugin, visibleOnly, sep, "knowledge", "above");
    expect(resolveRailLayout(cleared, visibleOnly, sep)).toEqual(["projects", "archive", "knowledge"]);
  });

  it("computes menu capabilities accurately for boundary and adjacent-divider items", () => {
    const resolved = buildDefaultRailLayout(BASE_ITEMS);
    expect(getRailItemMenuState(resolved, "projects")).toEqual({
      canMoveUp: false,
      canMoveDown: true,
      canToggleSepAbove: false,
      hasSepAbove: false,
      canToggleSepBelow: true,
      hasSepBelow: false,
    });
    expect(getRailItemMenuState(resolved, "archive")).toEqual({
      canMoveUp: true,
      canMoveDown: true,
      canToggleSepAbove: true,
      hasSepAbove: true,
      canToggleSepBelow: true,
      hasSepBelow: false,
    });
    expect(getRailItemMenuState(resolved, "knowledge")).toEqual({
      canMoveUp: true,
      canMoveDown: true,
      canToggleSepAbove: true,
      hasSepAbove: false,
      canToggleSepBelow: true,
      hasSepBelow: true,
    });
    expect(getRailItemMenuState(resolved, "mobile")).toEqual({
      canMoveUp: true,
      canMoveDown: false,
      canToggleSepAbove: true,
      hasSepAbove: true,
      canToggleSepBelow: false,
      hasSepBelow: false,
    });
  });

  it("detects explicit launch routes in URL query parameters", () => {
    expect(hasExplicitLaunchRoute("")).toBe(false);
    expect(hasExplicitLaunchRoute("?unrelated=1")).toBe(false);
    expect(hasExplicitLaunchRoute("?explorer=files")).toBe(true);
    expect(hasExplicitLaunchRoute("?memory=notebooks")).toBe(true);
    expect(hasExplicitLaunchRoute("?plugin=rebased")).toBe(true);
    expect(hasExplicitLaunchRoute("?mobileApp=overview")).toBe(true);
  });
});
