import type { Group, NodeKind, Session, SessionKind } from "../types";

export type NativeDeleteKind = "codex" | "claude" | "antigravity";

const NATIVE_DELETE_ORDER: NativeDeleteKind[] = ["codex", "claude", "antigravity"];

export function supportsNativeDelete(kind: SessionKind): kind is NativeDeleteKind {
  return kind === "codex" || kind === "claude" || kind === "antigravity";
}

/**
 * Collect supported agent kinds whose native conversation can be removed when deleting the given
 * tree node(s), respecting archived-child preservation.
 */
export function nativeDeleteKindsForNodes(
  nodes: ReadonlyArray<{ kind: NodeKind; id: string }>,
  sessions: ReadonlyArray<Session>,
  groups: ReadonlyArray<Group>,
): NativeDeleteKind[] {
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const childrenByParent = new Map<string, Session[]>();
  for (const s of sessions) {
    if (!s.parentSessionId) continue;
    const list = childrenByParent.get(s.parentSessionId) ?? [];
    list.push(s);
    childrenByParent.set(s.parentSessionId, list);
  }

  const descendantGroupIds = (rootId: string): Set<string> => {
    const ids = new Set<string>([rootId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const g of groups) {
        if (g.parentGroupId && ids.has(g.parentGroupId) && !ids.has(g.id)) {
          ids.add(g.id);
          grew = true;
        }
      }
    }
    return ids;
  };

  const affected = new Set<Session>();
  const addSessionSubtree = (root: Session, includeArchived: boolean) => {
    const stack = [root];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (!includeArchived && cur.archivedAt) continue;
      if (affected.has(cur)) continue;
      affected.add(cur);
      for (const child of childrenByParent.get(cur.id) ?? []) {
        stack.push(child);
      }
    }
  };

  for (const node of nodes) {
    if (node.kind === "session") {
      const root = byId.get(node.id);
      if (root) addSessionSubtree(root, Boolean(root.archivedAt));
    } else if (node.kind === "group") {
      const gids = descendantGroupIds(node.id);
      for (const s of sessions) {
        if (s.groupId && gids.has(s.groupId) && !s.archivedAt) {
          addSessionSubtree(s, false);
        }
      }
    } else if (node.kind === "project") {
      for (const s of sessions) {
        if (s.projectId === node.id && !s.archivedAt) {
          addSessionSubtree(s, false);
        }
      }
    }
  }

  const found = new Set<NativeDeleteKind>();
  for (const s of affected) {
    if (supportsNativeDelete(s.kind) && s.agentSessionId?.trim()) {
      found.add(s.kind);
    }
  }
  return NATIVE_DELETE_ORDER.filter((k) => found.has(k));
}

export function formatNativeDeleteAgents(kinds: ReadonlyArray<NativeDeleteKind>): string {
  return kinds
    .map((k) => (k === "codex" ? "Codex" : k === "claude" ? "Claude" : "Antigravity"))
    .join(", ");
}

export function nativeDeleteHintKey(
  kinds: ReadonlyArray<NativeDeleteKind>,
): "tree.deleteNativeHintCodex" | "tree.deleteNativeHintDelete" | "tree.deleteNativeHintMixed" {
  const hasCodex = kinds.includes("codex");
  const hasPermanent = kinds.includes("claude") || kinds.includes("antigravity");
  if (hasCodex && hasPermanent) return "tree.deleteNativeHintMixed";
  if (hasCodex) return "tree.deleteNativeHintCodex";
  return "tree.deleteNativeHintDelete";
}
