//! Unified visual tab order combining store `openTabs` and multi-tab external plugin tabs.
//! Newly opened tabs of either kind append to the right end of the strip, and drag-reordering
//! moves any tab relative to any other while keeping `termStore.openTabs` in sync.

import { useMemo, useSyncExternalStore } from "react";
import { getPluginTabs, subscribePluginTabs, usePluginTabs } from "../../plugins/host";
import { useTermStore } from "../../store/termStore";

export const OPEN_TAB_PREFIX = "open:";
export const PLUGIN_TAB_PREFIX = "plugin:";

export type TabKeyKind = "open" | "plugin";

export const openTabKey = (id: string): string => `${OPEN_TAB_PREFIX}${id}`;
export const pluginTabKey = (pluginId: string, tabId: string): string =>
  `${PLUGIN_TAB_PREFIX}${pluginId}:${tabId}`;

export function parseTabKey(
  key: string,
): { kind: "open"; id: string } | { kind: "plugin"; pluginId: string; id: string } | null {
  if (key.startsWith(OPEN_TAB_PREFIX)) {
    return { kind: "open", id: key.slice(OPEN_TAB_PREFIX.length) };
  }
  if (key.startsWith(PLUGIN_TAB_PREFIX)) {
    const rest = key.slice(PLUGIN_TAB_PREFIX.length);
    const sep = rest.indexOf(":");
    if (sep <= 0) return null;
    return { kind: "plugin", pluginId: rest.slice(0, sep), id: rest.slice(sep + 1) };
  }
  return null;
}

/**
 * Reconcile a previous unified tab order against the current `openTabs` and hosted plugin tab keys.
 * Existing tabs stay in their visual slots (updating relative `openTabs` slots if `openTabs` was
 * reordered externally), removed tabs are dropped, and newly opened tabs of either kind append at the end.
 */
export function mergeTabOrder(
  prev: readonly string[],
  openTabs: readonly string[],
  pluginTabKeys: readonly string[],
): string[] {
  const openKeys = openTabs.map(openTabKey);
  const validOpen = new Set(openKeys);
  const validPlugin = new Set(pluginTabKeys);

  // Preserve valid slots from `prev` without duplicates.
  const kept: string[] = [];
  const seen = new Set<string>();
  for (const key of prev) {
    if (seen.has(key)) continue;
    if (validOpen.has(key) || validPlugin.has(key)) {
      kept.push(key);
      seen.add(key);
    }
  }

  // Keep existing `open:` slots aligned with `openTabs` order when `openTabs` changed externally (e.g. mirror sync).
  const existingOpenInStoreOrder = openKeys.filter((key) => seen.has(key));
  let openCursor = 0;
  const aligned = kept.map((key) =>
    key.startsWith(OPEN_TAB_PREFIX) ? existingOpenInStoreOrder[openCursor++] : key,
  );

  // Append newly added regular tabs and plugin tabs at the right end of the strip.
  for (const key of openKeys) {
    if (!seen.has(key)) {
      aligned.push(key);
      seen.add(key);
    }
  }
  for (const key of pluginTabKeys) {
    if (!seen.has(key)) {
      aligned.push(key);
      seen.add(key);
    }
  }

  return aligned;
}

/** Move `fromKey` before or after `targetKey` in a unified tab order; invalid or no-op moves return the input. */
export function moveTabKey(
  order: readonly string[],
  fromKey: string,
  targetKey: string,
  side: "before" | "after",
): string[] {
  if (fromKey === targetKey) return [...order];
  const fromIdx = order.indexOf(fromKey);
  const targetIdx = order.indexOf(targetKey);
  if (fromIdx < 0 || targetIdx < 0) return [...order];
  const next = order.filter((k) => k !== fromKey);
  const insertAt = next.indexOf(targetKey) + (side === "after" ? 1 : 0);
  next.splice(insertAt, 0, fromKey);
  return next;
}

/**
 * Given a single moved regular tab and the resulting unified order, compute the `termStore.reorderTab`
 * target needed to keep `openTabs` in the same relative order (or null when relative order did not change).
 */
export function openReorderForMove(
  prevOpen: readonly string[],
  nextOrder: readonly string[],
  movedOpenId: string,
): { targetId: string; side: "before" | "after" } | null {
  const nextOpen = nextOrder
    .map(parseTabKey)
    .filter((entry): entry is { kind: "open"; id: string } => entry?.kind === "open")
    .map((entry) => entry.id);
  if (
    prevOpen.length === nextOpen.length &&
    prevOpen.every((id, index) => id === nextOpen[index])
  ) {
    return null;
  }
  const idx = nextOpen.indexOf(movedOpenId);
  if (idx < 0) return null;
  if (idx + 1 < nextOpen.length) return { targetId: nextOpen[idx + 1], side: "before" };
  if (idx > 0) return { targetId: nextOpen[idx - 1], side: "after" };
  return null;
}

const sameList = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item, index) => item === b[index]);

let currentOrder: string[] = [];
const orderListeners = new Set<() => void>();
let initialized = false;

function emit() {
  orderListeners.forEach((fn) => fn());
}

function syncFromSources() {
  const openTabs = useTermStore.getState().openTabs ?? [];
  const pluginKeys = getPluginTabs().map((entry) => pluginTabKey(entry.pluginId, entry.tab.id));
  const next = mergeTabOrder(currentOrder, openTabs, pluginKeys);
  if (!sameList(currentOrder, next)) {
    currentOrder = next;
    emit();
  }
}

function ensureSubscribed() {
  if (initialized) return;
  initialized = true;
  syncFromSources();
  if (typeof useTermStore.subscribe === "function") {
    useTermStore.subscribe((state, prev) => {
      if (state.openTabs !== prev.openTabs) syncFromSources();
    });
  }
  subscribePluginTabs(syncFromSources);
}

export function getUnifiedTabOrder(): string[] {
  ensureSubscribed();
  return currentOrder;
}

export function useUnifiedTabOrder(): string[] {
  ensureSubscribed();
  const openTabs = useTermStore((s) => s.openTabs);
  const pluginTabs = usePluginTabs();
  const stored = useSyncExternalStore(
    (fn) => {
      orderListeners.add(fn);
      return () => {
        orderListeners.delete(fn);
      };
    },
    () => currentOrder,
  );
  const pluginKeys = useMemo(
    () => pluginTabs.map((entry) => pluginTabKey(entry.pluginId, entry.tab.id)),
    [pluginTabs],
  );
  return useMemo(() => mergeTabOrder(stored, openTabs, pluginKeys), [stored, openTabs, pluginKeys]);
}

/** Reorder any tab (regular or plugin) relative to any other tab in the unified strip. */
export function reorderUnifiedTab(fromKey: string, targetKey: string, side: "before" | "after"): void {
  ensureSubscribed();
  syncFromSources();
  const next = moveTabKey(currentOrder, fromKey, targetKey, side);
  if (sameList(currentOrder, next)) return;
  currentOrder = next;
  emit();

  const moved = parseTabKey(fromKey);
  if (moved?.kind === "open") {
    const store = useTermStore.getState();
    const move = openReorderForMove(store.openTabs, next, moved.id);
    if (move) store.reorderTab(moved.id, move.targetId, move.side);
  }
}

/** Reset module-level order cache for isolated unit tests. */
export function resetUnifiedTabOrder(): void {
  currentOrder = [];
  if (initialized) syncFromSources();
}
