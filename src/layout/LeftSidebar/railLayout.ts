//! Pure activity-bar ordering, custom dividers, and drag-and-drop reordering helpers.
//! The persisted list stores item IDs and separator tokens (`"---"`), so user-placed dividers stay
//! anchored at their visual slots while unavailable items (disabled plugins, hidden mobile shortcut,
//! or share-surface exclusions) collapse cleanly without losing their saved position.

import {
  isPluginRailSection,
  parseRailSection,
  type RailSection,
} from "./systemCollections";

export const RAIL_SEPARATOR = "---" as const;

/** Any top-section item on the activity bar that can be reordered and separated by dividers. */
export type RailItemId = RailSection | "mobile";
export type RailLayoutEntry = RailItemId | typeof RAIL_SEPARATOR;

const BUILTIN_DEFAULT_ORDER: readonly RailLayoutEntry[] = [
  "projects",
  "terminals",
  "tasks",
  "chat",
  "schedules",
  RAIL_SEPARATOR,
  "archive",
  "knowledge",
];

/** Route query parameters that explicitly specify a startup destination in the URL. */
const EXPLICIT_LAUNCH_ROUTE_PARAMS = [
  "explorer",
  "memory",
  "scheduler",
  "knowledge",
  "security",
  "plugin",
  "mobileApp",
  "importSessions",
  "newAgent",
  "newSession",
  "smartRename",
  "kiroHistory",
  "publicAccount",
  "database",
  "taskSession",
  "taskId",
  "changes",
  "session",
  "settings",
] as const;

/** True when the URL already targets a specific route, so default-view launch navigation must not override it. */
export function hasExplicitLaunchRoute(search: string): boolean {
  const params = new URLSearchParams(search);
  return EXPLICIT_LAUNCH_ROUTE_PARAMS.some((key) => params.has(key));
}

export function isRailItemId(value: unknown): value is RailItemId {
  return value === "mobile" || parseRailSection(value) !== undefined;
}

/** Drop leading, trailing, and consecutive separators so the rail never renders dangling or doubled lines. */
export function collapseRailSeparators(entries: readonly RailLayoutEntry[]): RailLayoutEntry[] {
  const out: RailLayoutEntry[] = [];
  for (const entry of entries) {
    if (entry === RAIL_SEPARATOR) {
      if (out.length === 0 || out[out.length - 1] === RAIL_SEPARATOR) continue;
      out.push(entry);
    } else {
      out.push(entry);
    }
  }
  while (out[out.length - 1] === RAIL_SEPARATOR) out.pop();
  return out;
}

/** Validate a stored activity-bar layout. Returns null when empty or malformed so callers fall back to defaults. */
export function sanitizeRailLayout(value: unknown): RailLayoutEntry[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<RailItemId>();
  const raw: RailLayoutEntry[] = [];
  for (const entry of value) {
    if (entry === RAIL_SEPARATOR) {
      raw.push(RAIL_SEPARATOR);
    } else if (isRailItemId(entry) && !seen.has(entry)) {
      seen.add(entry);
      raw.push(entry);
    }
  }
  if (seen.size === 0) return null;
  return collapseRailSeparators(raw);
}

/** Default activity-bar layout matching the built-in grouping, plugin separators, and Mobile App divider. */
export function buildDefaultRailLayout(
  availableIds: readonly RailItemId[],
  pluginSepBefore: ReadonlySet<string> = new Set(),
): RailLayoutEntry[] {
  const availableSet = new Set(availableIds);
  const out: RailLayoutEntry[] = [];
  for (const entry of BUILTIN_DEFAULT_ORDER) {
    if (entry === RAIL_SEPARATOR || availableSet.has(entry)) out.push(entry);
  }
  const plugins = availableIds.filter((id) => isPluginRailSection(id));
  plugins.forEach((id, idx) => {
    if (idx === 0 || pluginSepBefore.has(id)) out.push(RAIL_SEPARATOR);
    out.push(id);
  });
  if (availableSet.has("mobile")) {
    out.push(RAIL_SEPARATOR, "mobile");
  }
  return collapseRailSeparators(out);
}

/**
 * Combine the saved layout with currently available items while keeping hidden items in place.
 * Newly installed plugins or newly revealed items are appended cleanly at the end.
 */
export function materializeRailLayout(
  saved: readonly RailLayoutEntry[] | null,
  availableIds: readonly RailItemId[],
  pluginSepBefore: ReadonlySet<string> = new Set(),
): RailLayoutEntry[] {
  if (!saved) return buildDefaultRailLayout(availableIds, pluginSepBefore);
  const full: RailLayoutEntry[] = [...saved];
  const present = new Set<RailItemId>();
  for (const entry of full) {
    if (entry !== RAIL_SEPARATOR) present.add(entry);
  }
  let addedPlugin = false;
  for (const id of availableIds) {
    if (present.has(id)) continue;
    if (id === "mobile") {
      full.push(RAIL_SEPARATOR, id);
    } else if (isPluginRailSection(id)) {
      const hasExistingPlugin = [...present].some((item) => isPluginRailSection(item));
      if ((!hasExistingPlugin && !addedPlugin) || pluginSepBefore.has(id)) {
        full.push(RAIL_SEPARATOR);
      }
      full.push(id);
      addedPlugin = true;
    } else {
      full.push(id);
    }
    present.add(id);
  }
  return collapseRailSeparators(full);
}

/** Resolve the visible entries to render on the activity bar. */
export function resolveRailLayout(
  saved: readonly RailLayoutEntry[] | null,
  availableIds: readonly RailItemId[],
  pluginSepBefore: ReadonlySet<string> = new Set(),
): RailLayoutEntry[] {
  const availableSet = new Set(availableIds);
  const materialized = materializeRailLayout(saved, availableIds, pluginSepBefore);
  return collapseRailSeparators(
    materialized.filter((entry) => entry === RAIL_SEPARATOR || availableSet.has(entry)),
  );
}

/** Swap an item with its adjacent visible neighbor, keeping dividers anchored at their slots. */
export function moveRailItem(
  saved: readonly RailLayoutEntry[] | null,
  availableIds: readonly RailItemId[],
  pluginSepBefore: ReadonlySet<string>,
  id: RailItemId,
  delta: -1 | 1,
): RailLayoutEntry[] {
  const full = materializeRailLayout(saved, availableIds, pluginSepBefore);
  const visibleIds = resolveRailLayout(full, availableIds, pluginSepBefore).filter(
    (entry): entry is RailItemId => entry !== RAIL_SEPARATOR,
  );
  const pos = visibleIds.indexOf(id);
  const neighborId = pos >= 0 ? visibleIds[pos + delta] : undefined;
  if (!neighborId) return full;
  const idxA = full.indexOf(id);
  const idxB = full.indexOf(neighborId);
  if (idxA < 0 || idxB < 0) return full;
  const next = [...full];
  next[idxA] = neighborId;
  next[idxB] = id;
  return collapseRailSeparators(next);
}

/** Move a dragged item immediately before or after a target item, collapsing any emptied divider group. */
export function reorderRailItem(
  saved: readonly RailLayoutEntry[] | null,
  availableIds: readonly RailItemId[],
  pluginSepBefore: ReadonlySet<string>,
  fromId: RailItemId,
  targetId: RailItemId,
  side: "before" | "after",
): RailLayoutEntry[] {
  const full = materializeRailLayout(saved, availableIds, pluginSepBefore);
  if (fromId === targetId) return full;
  const fromIdx = full.indexOf(fromId);
  if (fromIdx < 0 || !full.includes(targetId)) return full;
  const withoutFrom = full.filter((entry) => entry !== fromId);
  const targetIdx = withoutFrom.indexOf(targetId);
  if (targetIdx < 0) return full;
  const insertAt = side === "before" ? targetIdx : targetIdx + 1;
  withoutFrom.splice(insertAt, 0, fromId);
  return collapseRailSeparators(withoutFrom);
}

/** Add a divider directly above or below `id`, or remove it if one is already present on that side. */
export function toggleRailSeparator(
  saved: readonly RailLayoutEntry[] | null,
  availableIds: readonly RailItemId[],
  pluginSepBefore: ReadonlySet<string>,
  id: RailItemId,
  side: "above" | "below",
): RailLayoutEntry[] {
  const full = materializeRailLayout(saved, availableIds, pluginSepBefore);
  const visibleIds = resolveRailLayout(full, availableIds, pluginSepBefore).filter(
    (entry): entry is RailItemId => entry !== RAIL_SEPARATOR,
  );
  const pos = visibleIds.indexOf(id);
  const neighborId = pos >= 0 ? visibleIds[side === "above" ? pos - 1 : pos + 1] : undefined;
  if (!neighborId) return full;
  const idIdx = full.indexOf(id);
  const neighborIdx = full.indexOf(neighborId);
  if (idIdx < 0 || neighborIdx < 0) return full;
  const lo = Math.min(idIdx, neighborIdx);
  const hi = Math.max(idIdx, neighborIdx);
  const hasSepBetween = full.slice(lo + 1, hi).includes(RAIL_SEPARATOR);
  const next = [...full];
  if (hasSepBetween) {
    for (let i = hi - 1; i > lo; i--) {
      if (next[i] === RAIL_SEPARATOR) next.splice(i, 1);
    }
  } else {
    next.splice(side === "above" ? idIdx : idIdx + 1, 0, RAIL_SEPARATOR);
  }
  return collapseRailSeparators(next);
}

export interface RailItemMenuState {
  canMoveUp: boolean;
  canMoveDown: boolean;
  canToggleSepAbove: boolean;
  hasSepAbove: boolean;
  canToggleSepBelow: boolean;
  hasSepBelow: boolean;
}

/** Context-menu capabilities for a rendered activity-bar item. */
export function getRailItemMenuState(
  resolved: readonly RailLayoutEntry[],
  id: RailItemId,
): RailItemMenuState {
  const idx = resolved.indexOf(id);
  const visibleIds = resolved.filter((entry): entry is RailItemId => entry !== RAIL_SEPARATOR);
  const visibleIdx = visibleIds.indexOf(id);
  const canMoveUp = visibleIdx > 0;
  const canMoveDown = visibleIdx >= 0 && visibleIdx < visibleIds.length - 1;
  return {
    canMoveUp,
    canMoveDown,
    canToggleSepAbove: canMoveUp,
    hasSepAbove: idx > 0 && resolved[idx - 1] === RAIL_SEPARATOR,
    canToggleSepBelow: canMoveDown,
    hasSepBelow: idx >= 0 && idx < resolved.length - 1 && resolved[idx + 1] === RAIL_SEPARATOR,
  };
}
