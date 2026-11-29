//! Instant client-side quick-jump matching and recent-search history for GlobalSearch.
//! Matches sessions by name, breadcrumb location, agent kind, and working directory/worktree
//! with zero latency while backend full-text and knowledge searches run asynchronously.

import type { Group, Project, Session, SessionKind, SessionRuntime } from "../../types";
import { effectiveStatus } from "../../types";
import { AGENT_KIND_LABEL, locationOf } from "../sessionViewers/sessionMeta";

export type GlobalSearchScope = "all" | "sessions" | "content" | "knowledge";

const RECENT_STORAGE_KEY = "vlx.globalSearch.recent";
const MAX_RECENT_QUERIES = 6;

export interface QuickSessionMatch {
  session: Session;
  archived: boolean;
  location: string;
  matchedTerms: string[];
  isOpen: boolean;
  isActive: boolean;
  needsAttention: boolean;
  isRunning: boolean;
  score: number;
}

/** Collect a project/collection ID together with all nested sub-collections and projects beneath it. */
export function projectSubtreeIds(projects: Project[], rootId: string): Set<string> {
  const ids = new Set<string>([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const project of projects) {
      if (project.collectionId && ids.has(project.collectionId) && !ids.has(project.id)) {
        ids.add(project.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** Split a query into normalized lowercase terms. */
export function splitSearchTerms(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/** Load persisted recent global-search queries, newest first. */
export function loadRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_RECENT_QUERIES);
  } catch {
    return [];
  }
}

/** Persist a submitted or activated query at the top of the recent-searches list. */
export function saveRecentSearch(query: string): string[] {
  const trimmed = query.trim();
  if (trimmed.length < 2) return loadRecentSearches();
  const prev = loadRecentSearches().filter((item) => item.toLowerCase() !== trimmed.toLowerCase());
  const next = [trimmed, ...prev].slice(0, MAX_RECENT_QUERIES);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-browsing failures.
  }
  return next;
}

/** Remove all saved recent search queries. */
export function clearRecentSearches(): string[] {
  try {
    window.localStorage.removeItem(RECENT_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
  return [];
}

function sessionKindText(kind: SessionKind): string {
  if (kind === "terminal") return "terminal shell";
  if (kind === "browser") return "browser web";
  return `${kind} ${(AGENT_KIND_LABEL[kind] ?? "").toLowerCase()}`.trim();
}

export interface SessionQuickJumpInput {
  liveSessions: Session[];
  archivedSessions: Session[];
  includeArchived: boolean;
  projects: Project[];
  groups: Group[];
  runtimes: Record<string, SessionRuntime>;
  notifications: Record<string, number>;
  pendingSpawns: readonly { parentSessionId?: string | null }[];
  openTabs: string[];
  activeSessionId: string | null;
  query: string;
  projectId: string;
  kindFilter: string;
}

export interface SessionQuickJumpResult {
  attention: QuickSessionMatch[];
  recent: QuickSessionMatch[];
  totalSessions: number;
  matches: QuickSessionMatch[];
  availableKinds: SessionKind[];
}

/** Compute instant quick-jump sessions for both the empty landing state and active queries. */
export function buildSessionQuickJump(input: SessionQuickJumpInput): SessionQuickJumpResult {
  const {
    liveSessions,
    archivedSessions,
    includeArchived,
    projects,
    groups,
    runtimes,
    notifications,
    pendingSpawns,
    openTabs,
    activeSessionId,
    query,
    projectId,
    kindFilter,
  } = input;

  const allowedProjects = projectId ? projectSubtreeIds(projects, projectId) : null;
  const openSet = new Set(openTabs);
  const pendingSessionIds = new Set(
    pendingSpawns.map((item) => item.parentSessionId).filter((id): id is string => !!id),
  );

  // Deduplicate live + optionally archived sessions while preserving live entries first.
  const pool: { session: Session; archived: boolean }[] = [];
  const seen = new Set<string>();
  const kindSet = new Set<SessionKind>();
  for (const s of liveSessions) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    kindSet.add(s.kind);
    pool.push({ session: s, archived: !!s.archivedAt });
  }
  if (includeArchived) {
    for (const s of archivedSessions) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      kindSet.add(s.kind);
      pool.push({ session: s, archived: true });
    }
  }

  const availableKinds = [...kindSet].sort((a, b) => a.localeCompare(b));

  const filtered = pool.filter(({ session: s }) => {
    if (allowedProjects && !allowedProjects.has(s.projectId)) return false;
    if (kindFilter && s.kind !== kindFilter) return false;
    return true;
  });

  const toItem = (
    session: Session,
    archived: boolean,
    score: number,
    matchedTerms: string[],
  ): QuickSessionMatch => {
    const rt = runtimes[session.id];
    const eff = effectiveStatus(rt);
    const hasNotif = !!notifications[session.id] || pendingSessionIds.has(session.id);
    const needsAttention = !archived && (hasNotif || eff === "asking");
    const isRunning = !archived && rt?.status === "running";
    return {
      session,
      archived,
      location: locationOf(session, projects, groups, liveSessions),
      matchedTerms,
      isOpen: openSet.has(session.id),
      isActive: activeSessionId === session.id,
      needsAttention,
      isRunning,
      score,
    };
  };

  const terms = splitSearchTerms(query);
  if (terms.length === 0) {
    const attention: QuickSessionMatch[] = [];
    const attentionIds = new Set<string>();
    for (const { session: s, archived } of filtered) {
      const item = toItem(s, archived, 0, []);
      if (item.needsAttention) {
        attention.push(item);
        attentionIds.add(s.id);
      }
    }
    attention.sort((a, b) => {
      const na = notifications[a.session.id] ?? 0;
      const nb = notifications[b.session.id] ?? 0;
      if (nb !== na) return nb - na;
      return (b.session.createdAt ?? 0) - (a.session.createdAt ?? 0);
    });

    const recent: QuickSessionMatch[] = [];
    for (const { session: s, archived } of filtered) {
      if (attentionIds.has(s.id)) continue;
      if (archived && !includeArchived) continue;
      const openIdx = openTabs.indexOf(s.id);
      const item = toItem(s, archived, 0, []);
      let rank = 0;
      if (item.isActive) rank += 1000;
      if (openIdx >= 0) rank += 500 - Math.min(openIdx, 200);
      if (item.isRunning) rank += 200;
      if (archived) rank -= 300;
      recent.push({ ...item, score: rank });
    }
    recent.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.session.createdAt ?? 0) - (a.session.createdAt ?? 0);
    });

    return {
      attention,
      recent,
      totalSessions: attention.length + recent.length,
      matches: [],
      availableKinds,
    };
  }

  const matches: QuickSessionMatch[] = [];
  for (const { session: s, archived } of filtered) {
    const location = locationOf(s, projects, groups, liveSessions);
    const nameLower = s.name.toLowerCase();
    const locLower = location.toLowerCase();
    const kindLower = sessionKindText(s.kind);
    const pathLower = `${s.worktreePath ?? ""} ${s.cwd ?? ""}`.toLowerCase();
    const combined = `${nameLower}\n${locLower}\n${kindLower}\n${pathLower}`;

    if (!terms.every((term) => combined.includes(term))) continue;

    let score = 0;
    const fullQuery = terms.join(" ");
    if (nameLower === fullQuery) score += 400;
    else if (nameLower.startsWith(fullQuery)) score += 260;
    else if (nameLower.includes(fullQuery)) score += 180;

    for (const term of terms) {
      if (nameLower.startsWith(term)) score += 90;
      else if (nameLower.includes(term)) score += 60;
      else if (locLower.includes(term)) score += 30;
      else if (kindLower.includes(term)) score += 25;
      else if (pathLower.includes(term)) score += 15;
    }

    const item = toItem(s, archived, score, terms);
    if (item.needsAttention) score += 45;
    if (item.isActive) score += 35;
    else if (item.isOpen) score += 25;
    else if (item.isRunning) score += 15;
    if (archived) score -= 20;

    matches.push({ ...item, score });
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.session.createdAt ?? 0) - (a.session.createdAt ?? 0);
  });

  return {
    attention: [],
    recent: [],
    totalSessions: filtered.length,
    matches,
    availableKinds,
  };
}
