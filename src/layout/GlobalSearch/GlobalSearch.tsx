//! Unified global search overlay (Cmd+Shift+F / centered TitleBar command pill):
//! - Instant 0ms quick-jump across live and archived sessions (by title, project/collection/group path,
//!   agent kind, or worktree), with a Spotlight landing view for Needs Attention, Open & Recent sessions,
//!   and Recent Searches when the input is empty.
//! - Full-text session content search (transcripts & terminal recordings) with project/collection scoping,
//!   optional agent/type filtering, archived inclusion, pagination, and synchronized right-pane preview.
//! - Knowledge base search across both session memories (`memoryList`) and local Markdown notes
//!   (`notebookSearch`), with structured preview and one-key jump.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { Backdrop } from "../../components/Backdrop";
import { Button } from "../../components/ui/button";
import { Switch } from "../../components/ui/switch";
import Icons from "../../components/Icons";
import Select, { type SelectOption } from "../../components/Select";
import { StatusIndicator } from "../../components/StatusIndicator";
import { fmtBytes } from "../../format";
import { dateLocale, useT } from "../../i18n";
import type { SessionSearchHit } from "../../ipc/commands";
import { memoryList, type MemoryList, type MemorySummary } from "../../ipc/memory";
import {
  notebookOverview,
  notebookSearch,
  notebookTree,
  type NotebookSearchHit,
  type NotebookSearchResult,
} from "../../ipc/notebook";
import { useTermStore } from "../../store/termStore";
import { findNext } from "../../terminal/registry";
import { effectiveStatus, isVirtualProject, type Session, type SessionKind } from "../../types";
import { arrangeProjectsInCollections } from "../LeftSidebar/projectCollectionLayout";
import { projectDisplayName, SystemCollectionIcon, systemSection } from "../LeftSidebar/systemCollections";
import { memoryNavigate, memoryUrl } from "../Memory/navigation";
import { noteFolder, noteTitle, openVaultFile } from "../Notebook/shared";
import { kindLabel } from "../sessionMenuShared";
import { highlightMatches } from "../sessionViewers/highlight";
import { hasPagedHistoryKind } from "../sessionViewers/pagedHistory";
import { SessionContentViewer } from "../sessionViewers/SessionContentViewer";
import { KindIcon, kindIconEl, locationOf } from "../sessionViewers/sessionMeta";
import {
  buildSessionQuickJump,
  clearRecentSearches,
  loadRecentSearches,
  saveRecentSearch,
  splitSearchTerms,
  type GlobalSearchScope,
  type QuickSessionMatch,
} from "./quickJump";
import {
  CenterMessage,
  ContentMatchPreview,
  flattenResults,
  roleAndTime,
  summarizeResults,
  useContentSearch,
  useTranscriptCache,
  type FlatMatch,
} from "./searchKit";
import "./global-search.css";

const KNOWLEDGE_DEBOUNCE_MS = 250;
const KNOWLEDGE_LIMIT = 30;
const ALL_LANDING_ATTENTION_CAP = 8;
const ALL_LANDING_RECENT_CAP = 12;
const ALL_SCOPE_SESSION_CAP = 6;
const ALL_SCOPE_KNOWLEDGE_CAP = 6;
const SCOPES: readonly GlobalSearchScope[] = ["all", "sessions", "content", "knowledge"];

type UnifiedItem =
  | { type: "session"; key: string; section: "attention" | "recent" | "matches"; match: QuickSessionMatch }
  | { type: "content"; key: string; flat: FlatMatch }
  | { type: "memory"; key: string; entry: MemorySummary; groupLabel: string }
  | { type: "note"; key: string; note: NotebookSearchHit };

interface KnowledgeLookup {
  notes: NotebookSearchResult | null;
  memories: MemoryList | null;
  loading: boolean;
}

/** Load recently updated local Markdown notes across all registered vaults for empty-query browsing. */
async function loadRecentNotes(limit: number): Promise<NotebookSearchResult> {
  const overview = await notebookOverview();
  const vaults = overview?.vaults ?? [];
  if (vaults.length === 0) {
    return { entries: [], total: 0, hasMore: false, unavailable: [] };
  }
  const settled = await Promise.allSettled(
    vaults.map((vault) => notebookTree(vault.id, "", "", "updated").then((tree) => ({ vault, tree }))),
  );
  const hits: NotebookSearchHit[] = [];
  const unavailable: { vaultId: string; vaultName: string }[] = [];
  settled.forEach((res, idx) => {
    const vault = vaults[idx];
    if (res.status !== "fulfilled") {
      unavailable.push({ vaultId: vault.id, vaultName: vault.name });
      return;
    }
    for (const node of res.value.tree.entries) {
      if (node.kind !== "note") continue;
      hits.push({
        vaultId: vault.id,
        vaultName: vault.name,
        path: node.path,
        absolutePath: node.absolutePath,
        name: node.name,
        summary: node.summary,
        line: 0,
        matches: 0,
        score: 0,
        updatedAt: node.updatedAt,
        favorite: node.favorite,
        tags: node.tags,
        related: [],
      });
    }
  });
  hits.sort((a, b) => b.updatedAt - a.updatedAt);
  const total = hits.length;
  return {
    entries: hits.slice(0, limit),
    total,
    hasMore: total > limit,
    unavailable,
  };
}

/** Lookup across session memories and local notes: debounced while typing, immediate recent browse in Knowledge scope. */
function useKnowledgeLookup(query: string, enabled: boolean, browseRecent: boolean): KnowledgeLookup {
  const [state, setState] = useState<KnowledgeLookup>({ notes: null, memories: null, loading: false });

  useEffect(() => {
    const text = query.trim();
    if (!enabled || (!text && !browseRecent)) {
      setState({ notes: null, memories: null, loading: false });
      return;
    }
    let alive = true;
    setState((prev) => ({ ...prev, loading: true }));
    const run = () => {
      const notesReq = text ? notebookSearch(text, "", KNOWLEDGE_LIMIT) : loadRecentNotes(KNOWLEDGE_LIMIT);
      const memReq = memoryList({ query: text, tag: "", sort: "updated", page: 0 });
      void Promise.allSettled([notesReq, memReq]).then(([notesRes, memRes]) => {
        if (!alive) return;
        setState({
          notes: notesRes.status === "fulfilled" ? notesRes.value : null,
          memories: memRes.status === "fulfilled" ? memRes.value : null,
          loading: false,
        });
      });
    };
    if (!text) {
      run();
      return () => {
        alive = false;
      };
    }
    const timer = setTimeout(run, KNOWLEDGE_DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query, enabled, browseRecent]);

  return state;
}

function fmtUpdatedDate(ts?: number | null): string {
  if (!ts) return "";
  const ms = ts > 1e12 ? ts : ts * 1000;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(dateLocale(), { year: "numeric", month: "short", day: "numeric" });
}

export function GlobalSearch() {
  const t = useT();
  const setGlobalSearchOpen = useTermStore((s) => s.setGlobalSearchOpen);
  const loadArchived = useTermStore((s) => s.loadArchived);
  const openSession = useTermStore((s) => s.openSession);
  const projects = useTermStore((s) => s.projects);
  const groups = useTermStore((s) => s.groups);
  const liveSessions = useTermStore((s) => s.sessions);
  const archivedSessions = useTermStore((s) => s.archivedSessions);
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications ?? {});
  const pendingSpawns = useTermStore((s) => s.pendingSpawns ?? []);
  const openTabs = useTermStore((s) => s.openTabs ?? []);
  const activeSessionId = useTermStore((s) => s.activeSessionId ?? null);

  const [scope, setScope] = useState<GlobalSearchScope>("all");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [query, setQuery] = useState("");
  const [recentQueries, setRecentQueries] = useState<string[]>(() => loadRecentSearches());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());
  const [activeIndex, setActiveIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeRowRef = useRef<HTMLDivElement | null>(null);

  const activeProject = useMemo(
    () => (projectId ? projects.find((p) => p.id === projectId) ?? null : null),
    [projectId, projects],
  );
  const activeProjectId = activeProject?.id ?? "";
  const trimmedQuery = query.trim();
  const queryTerms = useMemo(() => splitSearchTerms(query), [query]);

  // Backend full-text content search (active in All and Content scopes).
  const contentEnabled = scope === "all" || scope === "content";
  const contentSearch = useContentSearch(
    includeArchived ? "all" : "live",
    query,
    activeProjectId || undefined,
    contentEnabled,
  );

  // Knowledge base search (debounced when typing in All/Knowledge; immediate recent browse when empty in Knowledge).
  const knowledgeEnabled = scope === "all" || scope === "knowledge";
  const knowledge = useKnowledgeLookup(query, knowledgeEnabled, scope === "knowledge");

  // Instant 0ms session quick-jump (works both when empty for landing state and while typing).
  const quickJump = useMemo(
    () =>
      buildSessionQuickJump({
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
        projectId: activeProjectId,
        kindFilter,
      }),
    [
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
      activeProjectId,
      kindFilter,
    ],
  );

  // Filter content hits by agent/type when an explicit kind filter is active.
  const filteredContentResults = useMemo(() => {
    if (!kindFilter) return contentSearch.results;
    return contentSearch.results.filter((hit) => hit.kind === kindFilter);
  }, [contentSearch.results, kindFilter]);

  const flatContent = useMemo(() => flattenResults(filteredContentResults), [filteredContentResults]);

  const groupedContent = useMemo(() => {
    const bySession = new Map<string, FlatMatch[]>();
    for (const fm of flatContent) {
      const list = bySession.get(fm.sessionId);
      if (list) list.push(fm);
      else bySession.set(fm.sessionId, [fm]);
    }
    return filteredContentResults.map((hit) => ({ hit, items: bySession.get(hit.sessionId) ?? [] }));
  }, [flatContent, filteredContentResults]);

  // Resolve group breadcrumb for session memory entries.
  const memoryGroupLabel = useCallback(
    (entry: MemorySummary): string => {
      const id = entry.sessionId || "__manual__";
      const proj = knowledge.memories?.projects.find((item) => item.sessions.some((s) => s.id === id));
      const sess = proj?.sessions.find((s) => s.id === id);
      if (!proj || !sess) return "";
      const label = (item: { name: string; kind: string }) =>
        item.name ||
        t(
          item.kind === "manual"
            ? "memory.manualGroup"
            : item.kind === "legacy"
              ? "memory.legacyGroup"
              : "memory.unknownProject",
        );
      return label(proj) === label(sess) ? label(sess) : `${label(proj)} › ${label(sess)}`;
    },
    [knowledge.memories, t],
  );

  const memoryEntries = useMemo(() => knowledge.memories?.entries ?? [], [knowledge.memories]);
  const noteEntries = useMemo(() => knowledge.notes?.entries ?? [], [knowledge.notes]);

  // Build hierarchical location filter options matching the sidebar tree.
  const locationOptions = useMemo<SelectOption<string>[]>(() => {
    const entries = arrangeProjectsInCollections(projects, () => true);
    const items: SelectOption<string>[] = [{ value: "", label: t("search.allLocations") }];
    entries.forEach(({ project, indent }, index) => {
      const section = systemSection(project.id);
      const isCollection = isVirtualProject(project);
      items.push({
        value: project.id,
        label: projectDisplayName(t, project),
        icon: section ? (
          <SystemCollectionIcon section={section} size={15} />
        ) : isCollection ? (
          <Icons.collection size={15} />
        ) : (
          <Icons.project size={15} />
        ),
        hint: !section && isCollection ? t("newSession.collectionOption") : undefined,
        indent,
        separatorBefore: index === 0,
      });
    });
    return items;
  }, [projects, t]);
  const selectedLocationLabel = activeProject ? projectDisplayName(t, activeProject) : t("search.allLocations");

  // Build agent/type filter options dynamically from existing sessions and search hits.
  const kindOptions = useMemo<SelectOption<string>[]>(() => {
    const kindSet = new Set<SessionKind>(quickJump.availableKinds);
    for (const hit of contentSearch.results) kindSet.add(hit.kind);
    const sorted = [...kindSet].sort((a, b) => kindLabel(a).localeCompare(kindLabel(b)));
    return [
      { value: "", label: t("search.allAgents") },
      ...sorted.map((kind, index) => ({
        value: kind,
        label: kindLabel(kind),
        icon: kindIconEl(kind, 13),
        separatorBefore: index === 0,
      })),
    ];
  }, [quickJump.availableKinds, contentSearch.results, t]);

  // Load archived sessions on open so archived matches resolve to complete Session objects.
  useEffect(() => {
    void loadArchived();
    inputRef.current?.focus();
  }, [loadArchived]);

  const sessionById = useMemo(() => {
    const m = new Map<string, Session>();
    for (const s of liveSessions) m.set(s.id, s);
    for (const s of archivedSessions) if (!m.has(s.id)) m.set(s.id, s);
    return m;
  }, [liveSessions, archivedSessions]);

  // Cache transcripts for matching content hits so left-column rows get role + timestamp and preview reuses them.
  const { cache, ensure } = useTranscriptCache();
  useEffect(() => {
    for (const hit of filteredContentResults) {
      if (hit.source === "transcript" && !hasPagedHistoryKind(hit.kind)) ensure(hit.sessionId);
    }
  }, [filteredContentResults, ensure]);

  // Empty-query session slices: concise landing preview in All, complete session list in Sessions.
  const landingAttention = useMemo(
    () => (scope === "all" ? quickJump.attention.slice(0, ALL_LANDING_ATTENTION_CAP) : quickJump.attention),
    [scope, quickJump.attention],
  );
  const landingRecent = useMemo(
    () => (scope === "all" ? quickJump.recent.slice(0, ALL_LANDING_RECENT_CAP) : quickJump.recent),
    [scope, quickJump.recent],
  );
  const hasMoreLandingSessions =
    scope === "all" &&
    (quickJump.attention.length > ALL_LANDING_ATTENTION_CAP ||
      quickJump.recent.length > ALL_LANDING_RECENT_CAP);

  // Build the single ordered, keyboard-navigable list for the active scope and query.
  const unifiedItems = useMemo<UnifiedItem[]>(() => {
    const out: UnifiedItem[] = [];

    if (!trimmedQuery) {
      if (scope === "all" || scope === "sessions") {
        for (const match of landingAttention) {
          out.push({ type: "session", key: `att:${match.session.id}`, section: "attention", match });
        }
        for (const match of landingRecent) {
          out.push({ type: "session", key: `rec:${match.session.id}`, section: "recent", match });
        }
      } else if (scope === "knowledge") {
        for (const entry of memoryEntries) {
          out.push({
            type: "memory",
            key: `mem:${entry.id}`,
            entry,
            groupLabel: memoryGroupLabel(entry),
          });
        }
        for (const note of noteEntries) {
          out.push({
            type: "note",
            key: `note:${note.vaultId}:${note.path}`,
            note,
          });
        }
      }
      return out;
    }

    if (scope === "all" || scope === "sessions") {
      const list = scope === "all" ? quickJump.matches.slice(0, ALL_SCOPE_SESSION_CAP) : quickJump.matches;
      for (const match of list) {
        out.push({ type: "session", key: `sess:${match.session.id}`, section: "matches", match });
      }
    }

    if (scope === "all" || scope === "content") {
      for (const fm of flatContent) {
        out.push({ type: "content", key: `hit:${fm.sessionId}:${fm.globalIndex}`, flat: fm });
      }
    }

    if (scope === "all" || scope === "knowledge") {
      const kbItems: UnifiedItem[] = [
        ...memoryEntries.map((entry) => ({
          type: "memory" as const,
          key: `mem:${entry.id}`,
          entry,
          groupLabel: memoryGroupLabel(entry),
        })),
        ...noteEntries.map((note) => ({
          type: "note" as const,
          key: `note:${note.vaultId}:${note.path}`,
          note,
        })),
      ];
      const limited = scope === "all" ? kbItems.slice(0, ALL_SCOPE_KNOWLEDGE_CAP) : kbItems;
      out.push(...limited);
    }

    return out;
  }, [
    trimmedQuery,
    scope,
    landingAttention,
    landingRecent,
    quickJump.matches,
    flatContent,
    memoryEntries,
    noteEntries,
    memoryGroupLabel,
  ]);

  // Index map for O(1) active checks while rendering grouped sections.
  const itemIndexByKey = useMemo(() => {
    const m = new Map<string, number>();
    unifiedItems.forEach((item, idx) => m.set(item.key, idx));
    return m;
  }, [unifiedItems]);

  // Reset active index when query, scope, or filters change; clamp when list shrinks.
  useEffect(() => {
    setActiveIndex(0);
  }, [trimmedQuery, scope, activeProjectId, includeArchived, kindFilter]);

  const clampedIndex = unifiedItems.length > 0 ? Math.min(activeIndex, unifiedItems.length - 1) : -1;
  const activeItem = clampedIndex >= 0 ? unifiedItems[clampedIndex] : null;

  // Ensure a collapsed content session group expands when keyboard navigation enters it.
  useEffect(() => {
    if (activeItem?.type === "content" && collapsedGroups.has(activeItem.flat.sessionId)) {
      setCollapsedGroups((prev) => {
        const next = new Set(prev);
        next.delete(activeItem.flat.sessionId);
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clampedIndex]);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [clampedIndex, collapsedGroups]);

  const close = useCallback(() => setGlobalSearchOpen(false), [setGlobalSearchOpen]);

  const stepNext = useCallback(() => {
    if (unifiedItems.length > 0) setActiveIndex((i) => (i + 1) % unifiedItems.length);
  }, [unifiedItems.length]);

  const stepPrev = useCallback(() => {
    if (unifiedItems.length > 0) setActiveIndex((i) => (i - 1 + unifiedItems.length) % unifiedItems.length);
  }, [unifiedItems.length]);

  const cycleScope = useCallback((reverse = false) => {
    setScope((cur) => {
      const idx = SCOPES.indexOf(cur);
      const next = (idx + (reverse ? -1 : 1) + SCOPES.length) % SCOPES.length;
      return SCOPES[next];
    });
  }, []);

  const isLiveTerminal = useCallback(
    (hit: SessionSearchHit) =>
      !hit.archived && hit.kind === "terminal" && runtimes[hit.sessionId]?.status === "running",
    [runtimes],
  );

  const commitRecent = useCallback(() => {
    if (trimmedQuery.length >= 2) {
      setRecentQueries(saveRecentSearch(trimmedQuery));
    }
  }, [trimmedQuery]);

  const openSessionMatch = useCallback(
    (match: QuickSessionMatch) => {
      commitRecent();
      if (match.archived) {
        memoryNavigate(memoryUrl(`collection/${match.session.id}`));
      } else {
        openSession(match.session.id);
      }
      close();
    },
    [commitRecent, openSession, close],
  );

  const openContentHit = useCallback(
    (hit: SessionSearchHit) => {
      commitRecent();
      if (hit.archived) {
        memoryNavigate(memoryUrl(`collection/${hit.sessionId}`));
        close();
        return;
      }
      const q = (hit.matches[0]?.matched[0] ?? query).trim();
      openSession(hit.sessionId);
      close();
      if (q && isLiveTerminal(hit)) {
        setTimeout(() => findNext(hit.sessionId, q), 80);
      }
    },
    [commitRecent, query, openSession, close, isLiveTerminal],
  );

  const openUnifiedItem = useCallback(
    (item: UnifiedItem | null) => {
      if (!item) return;
      if (item.type === "session") {
        openSessionMatch(item.match);
      } else if (item.type === "content") {
        openContentHit(item.flat.hit);
      } else if (item.type === "memory") {
        commitRecent();
        memoryNavigate(memoryUrl(`entry/${item.entry.id}`));
        close();
      } else if (item.type === "note") {
        commitRecent();
        openVaultFile(item.note.absolutePath);
        close();
      }
    },
    [openSessionMatch, openContentHit, commitRecent, close],
  );

  // Document-level keyboard navigation when focus leaves the search input.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (target?.getAttribute("role") === "combobox" || target?.closest('[role="listbox"]')) return;
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === "Enter" && tag === "BUTTON") return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        stepNext();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        stepPrev();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) stepNext();
        else openUnifiedItem(activeItem);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close, stepNext, stepPrev, openUnifiedItem, activeItem]);

  const toggleGroupCollapse = (sessionId: string) =>
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) next.delete(sessionId);
      else next.add(sessionId);
      return next;
    });

  // Tab badge counts are shown only while a query is active so landing previews are never mistaken for totals.
  const sessionTabCount = trimmedQuery ? quickJump.matches.length : 0;
  const contentTabCount = trimmedQuery
    ? kindFilter
      ? filteredContentResults.length
      : (contentSearch.page?.totalSessions ?? filteredContentResults.length)
    : 0;
  const knowledgeTotalCount =
    (knowledge.memories?.total ?? memoryEntries.length) + (knowledge.notes?.total ?? noteEntries.length);

  const { locatable } = summarizeResults(filteredContentResults);
  const totalMatches = kindFilter
    ? summarizeResults(filteredContentResults).totalMatches
    : (contentSearch.page?.totalMatches ?? 0);
  const totalSessions = kindFilter
    ? filteredContentResults.length
    : (contentSearch.page?.totalSessions ?? 0);
  const isBusy =
    (contentEnabled && contentSearch.loading) ||
    (knowledgeEnabled && knowledge.loading && (!!trimmedQuery || scope === "knowledge"));

  const visibleSessionMatches =
    scope === "all" ? quickJump.matches.slice(0, ALL_SCOPE_SESSION_CAP) : quickJump.matches;
  const visibleMemories =
    scope === "all" ? memoryEntries.slice(0, Math.min(3, ALL_SCOPE_KNOWLEDGE_CAP)) : memoryEntries;
  const visibleNotes =
    scope === "all"
      ? noteEntries.slice(0, Math.max(0, ALL_SCOPE_KNOWLEDGE_CAP - visibleMemories.length))
      : noteEntries;

  const placeholder = activeProject
    ? t("search.inLocationPlaceholder", projectDisplayName(t, activeProject))
    : t("search.allPlaceholder");

  const renderMemoryRow = (entry: MemorySummary) => {
    const key = `mem:${entry.id}`;
    const idx = itemIndexByKey.get(key) ?? -1;
    const isActive = idx === clampedIndex;
    const grp = memoryGroupLabel(entry);
    const terms = entry.matched?.length ? entry.matched : queryTerms;
    return (
      <div
        key={key}
        ref={isActive ? activeRowRef : undefined}
        className={`gs-row${isActive ? " active" : ""}`}
        onClick={() => setActiveIndex(idx)}
        onDoubleClick={() => {
          commitRecent();
          memoryNavigate(memoryUrl(`entry/${entry.id}`));
          close();
        }}
      >
        <span className="gs-row-icon">
          <Icons.layers size={14} />
        </span>
        <div className="gs-row-main">
          <div className="gs-row-title">{highlightMatches(entry.title, terms)}</div>
          {grp && <div className="gs-row-sub">{grp}</div>}
          {(entry.snippet || entry.summary) && (
            <div className="gs-row-snippet">
              {highlightMatches(entry.snippet || entry.summary, terms)}
            </div>
          )}
        </div>
        <span className="gs-badge">{t("search.sectionMemories")}</span>
      </div>
    );
  };

  const renderNoteRow = (note: NotebookSearchHit) => {
    const key = `note:${note.vaultId}:${note.path}`;
    const idx = itemIndexByKey.get(key) ?? -1;
    const isActive = idx === clampedIndex;
    const folder = noteFolder(note.path);
    const loc = folder ? `${note.vaultName} › ${folder}` : note.vaultName;
    const terms = note.matched?.length ? note.matched : queryTerms;
    return (
      <div
        key={key}
        ref={isActive ? activeRowRef : undefined}
        className={`gs-row${isActive ? " active" : ""}`}
        onClick={() => setActiveIndex(idx)}
        onDoubleClick={() => {
          commitRecent();
          openVaultFile(note.absolutePath);
          close();
        }}
      >
        <span className="gs-row-icon">
          <Icons.file size={14} />
        </span>
        <div className="gs-row-main">
          <div className="gs-row-title">{highlightMatches(noteTitle(note.name), terms)}</div>
          <div className="gs-row-sub">{loc}</div>
          {note.summary && (
            <div className="gs-row-snippet">{highlightMatches(note.summary, terms)}</div>
          )}
        </div>
        <span className="gs-badge">{t("search.sectionNotes")}</span>
      </div>
    );
  };

  const renderSessionRow = (match: QuickSessionMatch, key: string) => {
    const idx = itemIndexByKey.get(key) ?? -1;
    const isActive = idx === clampedIndex;
    const rt = runtimes[match.session.id];
    const eff = effectiveStatus(rt);
    const unread = !!notifications[match.session.id];
    return (
      <div
        key={key}
        ref={isActive ? activeRowRef : undefined}
        className={`gs-row${isActive ? " active" : ""}`}
        onClick={() => setActiveIndex(idx)}
        onDoubleClick={() => openSessionMatch(match)}
      >
        <span className="gs-row-icon">
          <KindIcon session={match.session} size={15} />
        </span>
        <div className="gs-row-main">
          <div className="gs-row-title">
            {queryTerms.length > 0 ? highlightMatches(match.session.name, queryTerms) : match.session.name}
          </div>
          {match.location && (
            <div className="gs-row-sub" title={match.location}>
              {queryTerms.length > 0 ? highlightMatches(match.location, queryTerms) : match.location}
            </div>
          )}
        </div>
        <div className="gs-row-badges">
          {!match.archived && <StatusIndicator status={eff} unread={unread} />}
          {match.needsAttention && <span className="gs-badge attention">{t("search.badgeAttention")}</span>}
          {match.isOpen && !match.archived && (
            <span className="gs-badge open">{t("search.badgeOpen")}</span>
          )}
          {match.archived && <span className="gs-badge">{t("search.archivedBadge")}</span>}
        </div>
      </div>
    );
  };

  // Preview header metadata and primary CTA for the currently highlighted item.
  const previewMeta = (() => {
    if (!activeItem) return null;
    if (activeItem.type === "session") {
      const s = activeItem.match.session;
      return {
        icon: <KindIcon session={s} size={15} />,
        title: s.name,
        location: activeItem.match.location,
        actionLabel: activeItem.match.archived ? t("search.openInArchive") : t("search.openSession"),
        actionIcon: <Icons.terminal size={15} />,
      };
    }
    if (activeItem.type === "content") {
      const hit = activeItem.flat.hit;
      const sess = sessionById.get(hit.sessionId);
      return {
        icon: sess ? <KindIcon session={sess} size={15} /> : kindIconEl(hit.kind, 15),
        title: hit.name,
        location: sess ? locationOf(sess, projects, groups, liveSessions) : "",
        actionLabel: hit.archived ? t("search.openInArchive") : t("search.openSession"),
        actionIcon: <Icons.terminal size={15} />,
      };
    }
    if (activeItem.type === "memory") {
      return {
        icon: <Icons.layers size={15} />,
        title: activeItem.entry.title,
        location: activeItem.groupLabel,
        actionLabel: t("search.openEntry"),
        actionIcon: <Icons.layers size={15} />,
      };
    }
    const folder = noteFolder(activeItem.note.path);
    return {
      icon: <Icons.file size={15} />,
      title: noteTitle(activeItem.note.name),
      location: folder ? `${activeItem.note.vaultName} › ${folder}` : activeItem.note.vaultName,
      actionLabel: t("search.openNote"),
      actionIcon: <Icons.file size={15} />,
    };
  })();

  const showPager =
    contentEnabled &&
    !!trimmedQuery &&
    (contentSearch.page?.previousCursor != null || contentSearch.page?.nextCursor != null);

  return (
    <Backdrop onClose={close}>
      <div className="gs-modal" role="dialog" aria-modal="true" aria-label={placeholder} onClick={(e) => e.stopPropagation()}>
        {/* Row 1: Prominent Spotlight/Command search input bar. */}
        <div className="gs-header">
          <span className="gs-header-icon" aria-hidden="true">
            <Icons.search size={18} />
          </span>
          <div className="gs-input-wrap">
            <input
              ref={inputRef}
              className="gs-input"
              placeholder={placeholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                if (e.key === "Escape") {
                  e.preventDefault();
                  close();
                } else if (e.key === "Tab") {
                  e.preventDefault();
                  cycleScope(e.shiftKey);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  stepNext();
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  stepPrev();
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  if (e.shiftKey) stepNext();
                  else openUnifiedItem(activeItem);
                }
              }}
            />
            {isBusy && <span className="gs-spinner" aria-hidden="true" />}
            {query.length > 0 && (
              <button
                type="button"
                className="gs-clear-btn"
                title={t("search.clearInput")}
                aria-label={t("search.clearInput")}
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                <Icons.x size={14} />
              </button>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={t("common.close")}
            aria-label={t("common.close")}
            onClick={close}
          >
            <X className="size-4" />
          </Button>
        </div>

        {/* Row 2: Scope tabs + compact filters (Location Select, Type Select, Include Archived pill switch). */}
        <div className="gs-toolbar">
          <div className="gs-tabs" role="tablist" aria-label={placeholder}>
            {(
              [
                { id: "all", label: t("search.scopeAll"), count: null },
                { id: "sessions", label: t("search.scopeSessions"), count: sessionTabCount },
                { id: "content", label: t("search.scopeContent"), count: contentTabCount },
                { id: "knowledge", label: t("search.scopeKnowledge"), count: trimmedQuery ? knowledgeTotalCount : 0 },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={scope === tab.id}
                className={`gs-tab${scope === tab.id ? " active" : ""}`}
                onClick={() => {
                  setScope(tab.id);
                  inputRef.current?.focus();
                }}
              >
                <span>{tab.label}</span>
                {tab.count !== null && tab.count > 0 && <span className="gs-tab-badge">{tab.count}</span>}
              </button>
            ))}
          </div>

          {scope !== "knowledge" && (
            <div className="gs-filters">
              {locationOptions.length > 1 && (
                <Select
                  width={220}
                  menuWidth={320}
                  align="right"
                  menuPortal
                  searchable
                  searchPlaceholder={t("newSession.locationSearch")}
                  noMatchLabel={t("tree.noMatch")}
                  ariaLabel={t("search.filterLocation")}
                  title={selectedLocationLabel}
                  value={activeProjectId}
                  onChange={setProjectId}
                  options={locationOptions}
                />
              )}
              {kindOptions.length > 2 && (
                <Select
                  width={156}
                  menuWidth={220}
                  align="right"
                  menuPortal
                  ariaLabel={t("search.filterAgent")}
                  value={kindFilter}
                  onChange={setKindFilter}
                  options={kindOptions}
                />
              )}
              <label
                className="inline-flex cursor-pointer select-none items-center gap-1.5 text-ui-sm text-muted-foreground"
                title={t("search.includeArchivedHint")}
              >
                <Switch
                  checked={includeArchived}
                  aria-label={t("search.includeArchived")}
                  onCheckedChange={setIncludeArchived}
                />
                <span>{t("search.includeArchived")}</span>
              </label>
            </div>
          )}
        </div>

        {/* Row 3: Two-pane body — unified results list on left, live synchronized preview on right. */}
        <div className="gs-body">
          <div className="gs-list-col">
            {/* Empty-query landing state: recent searches + Needs Attention + Open & Recent sessions. */}
            {!trimmedQuery ? (
              <>
                {recentQueries.length > 0 && (
                  <div className="gs-section">
                    <div className="gs-section-head">
                      <span className="gs-section-head-left">{t("search.recentQueries")}</span>
                      <button
                        type="button"
                        className="gs-section-action"
                        onClick={() => setRecentQueries(clearRecentSearches())}
                      >
                        {t("search.clearRecent")}
                      </button>
                    </div>
                    <div className="gs-recent-wrap">
                      {recentQueries.map((q) => (
                        <button
                          key={q}
                          type="button"
                          className="gs-recent-chip"
                          onClick={() => {
                            setQuery(q);
                            inputRef.current?.focus();
                          }}
                        >
                          <Icons.search size={13} />
                          <span>{q}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {scope === "knowledge" ? (
                  memoryEntries.length > 0 || noteEntries.length > 0 ? (
                    <div className="gs-section">
                      <div className="gs-section-head">
                        <span className="gs-section-head-left">
                          {t("search.sectionKnowledge")} ({knowledgeTotalCount})
                        </span>
                      </div>
                      {memoryEntries.map(renderMemoryRow)}
                      {noteEntries.map(renderNoteRow)}
                    </div>
                  ) : knowledge.loading ? (
                    <div className="gs-empty">
                      <span className="gs-empty-icon">
                        <Icons.layers size={18} />
                      </span>
                      <div className="gs-empty-desc">{t("search.searching")}</div>
                    </div>
                  ) : (
                    <div className="gs-empty">
                      <span className="gs-empty-icon">
                        <Icons.layers size={18} />
                      </span>
                      <div className="gs-empty-title">{t("search.emptyKnowledgeTitle")}</div>
                      <div className="gs-empty-desc">{t("search.emptyKnowledgeDesc")}</div>
                    </div>
                  )
                ) : scope === "content" ? (
                  <div className="gs-empty">
                    <span className="gs-empty-icon">
                      <Icons.search size={18} />
                    </span>
                    <div className="gs-empty-title">{t("search.emptyContentTitle")}</div>
                    <div className="gs-empty-desc">{t("search.emptyContentDesc")}</div>
                  </div>
                ) : landingAttention.length === 0 && landingRecent.length === 0 ? (
                  <div className="gs-empty">
                    <span className="gs-empty-icon">
                      <Icons.search size={18} />
                    </span>
                    <div className="gs-empty-title">{t("search.emptyLandingTitle")}</div>
                    <div className="gs-empty-desc">{t("search.emptyLandingDesc")}</div>
                  </div>
                ) : (
                  <>
                    {landingAttention.length > 0 && (
                      <div className="gs-section">
                        <div className="gs-section-head">
                          <span className="gs-section-head-left">
                            {t("search.sectionAttention")} ({quickJump.attention.length})
                          </span>
                          {hasMoreLandingSessions && landingRecent.length === 0 && (
                            <button
                              type="button"
                              className="gs-section-action"
                              onClick={() => setScope("sessions")}
                            >
                              {t("search.viewAll", quickJump.totalSessions)}
                            </button>
                          )}
                        </div>
                        {landingAttention.map((m) => renderSessionRow(m, `att:${m.session.id}`))}
                      </div>
                    )}
                    {landingRecent.length > 0 && (
                      <div className="gs-section">
                        <div className="gs-section-head">
                          <span className="gs-section-head-left">
                            {scope === "sessions"
                              ? `${t("search.sectionAllSessions")} (${landingRecent.length})`
                              : t("search.sectionRecent")}
                          </span>
                          {hasMoreLandingSessions && (
                            <button
                              type="button"
                              className="gs-section-action"
                              onClick={() => setScope("sessions")}
                            >
                              {t("search.viewAll", quickJump.totalSessions)}
                            </button>
                          )}
                        </div>
                        {landingRecent.map((m) => renderSessionRow(m, `rec:${m.session.id}`))}
                      </div>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                {/* Active query results: instant sessions + full-text content + knowledge base. */}
                {(scope === "all" || scope === "sessions") && visibleSessionMatches.length > 0 && (
                  <div className="gs-section">
                    <div className="gs-section-head">
                      <span className="gs-section-head-left">
                        {t("search.sectionSessions")} ({quickJump.matches.length})
                      </span>
                      {scope === "all" && quickJump.matches.length > ALL_SCOPE_SESSION_CAP && (
                        <button
                          type="button"
                          className="gs-section-action"
                          onClick={() => setScope("sessions")}
                        >
                          {t("search.viewAll", quickJump.matches.length)}
                        </button>
                      )}
                    </div>
                    {visibleSessionMatches.map((m) => renderSessionRow(m, `sess:${m.session.id}`))}
                  </div>
                )}

                {(scope === "all" || scope === "content") && (
                  <>
                    {contentSearch.error && (
                      <div className="gs-inline-notice error" role="alert">
                        <span style={{ flex: 1 }}>{contentSearch.error}</span>
                        <Button type="button" variant="outline" size="xs" onClick={contentSearch.retry}>
                          {t("common.retry")}
                        </Button>
                      </div>
                    )}
                    {groupedContent.length > 0 && (
                      <div className="gs-section">
                        <div className="gs-section-head">
                          <span className="gs-section-head-left">
                            {t("search.sectionContent")}
                            {totalMatches > 0 ? ` (${totalMatches})` : ""}
                          </span>
                        </div>
                        {groupedContent.map(({ hit, items }) => {
                          const sess = sessionById.get(hit.sessionId) ?? null;
                          const loc = sess ? locationOf(sess, projects, groups, liveSessions) : "";
                          const isCollapsed = collapsedGroups.has(hit.sessionId);
                          const firstKey = items[0] ? `hit:${items[0].sessionId}:${items[0].globalIndex}` : null;
                          const selectSession = () => {
                            if (!firstKey) return;
                            const idx = itemIndexByKey.get(firstKey);
                            if (idx === undefined) return;
                            if (isCollapsed) toggleGroupCollapse(hit.sessionId);
                            setActiveIndex(idx);
                          };
                          return (
                            <div key={hit.sessionId} className="gs-group">
                              <div className="gs-group-head">
                                <button
                                  type="button"
                                  className="icon-btn sm gs-group-toggle"
                                  title={isCollapsed ? t("search.expandGroup") : t("search.collapseGroup")}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleGroupCollapse(hit.sessionId);
                                  }}
                                >
                                  {isCollapsed ? <Icons.chevR size={15} /> : <Icons.chevD size={15} />}
                                </button>
                                <button type="button" className="gs-group-btn" onClick={selectSession}>
                                  <span className="gs-row-icon">
                                    {sess ? <KindIcon session={sess} /> : kindIconEl(hit.kind, 14)}
                                  </span>
                                  <div className="gs-row-main">
                                    <div className="gs-row-title">{hit.name}</div>
                                    {loc && (
                                      <div className="gs-row-sub" title={loc}>
                                        {loc}
                                      </div>
                                    )}
                                  </div>
                                  {hit.archived && (
                                    <span className="gs-badge">{t("search.archivedBadge")}</span>
                                  )}
                                  <span className="gs-badge count" title={t("search.matchCount", hit.matchCount)}>
                                    {hit.matchCount}
                                  </span>
                                </button>
                              </div>
                              {!isCollapsed &&
                                items.map((fm) => {
                                  const key = `hit:${fm.sessionId}:${fm.globalIndex}`;
                                  const idx = itemIndexByKey.get(key) ?? -1;
                                  const isActive = idx === clampedIndex;
                                  const { role, ts } = roleAndTime(fm, cache, t);
                                  return (
                                    <div
                                      key={key}
                                      ref={isActive ? activeRowRef : undefined}
                                      className={`gs-hit-row${isActive ? " active" : ""}`}
                                      onClick={() => setActiveIndex(idx)}
                                      onDoubleClick={() => openContentHit(fm.hit)}
                                    >
                                      <div className="gs-hit-meta">
                                        <span className="gs-hit-role">{role || "·"}</span>
                                        {ts && <span className="gs-hit-ts">{ts}</span>}
                                      </div>
                                      <div className="gs-hit-snippet">
                                        {highlightMatches(fm.match.snippet, fm.match.matched)}
                                      </div>
                                    </div>
                                  );
                                })}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}

                {(scope === "all" || scope === "knowledge") &&
                  (visibleMemories.length > 0 || visibleNotes.length > 0) && (
                    <div className="gs-section">
                      <div className="gs-section-head">
                        <span className="gs-section-head-left">
                          {t("search.sectionKnowledge")} ({knowledgeTotalCount})
                        </span>
                        {scope === "all" && knowledgeTotalCount > ALL_SCOPE_KNOWLEDGE_CAP && (
                          <button
                            type="button"
                            className="gs-section-action"
                            onClick={() => setScope("knowledge")}
                          >
                            {t("search.viewAll", knowledgeTotalCount)}
                          </button>
                        )}
                      </div>

                      {visibleMemories.map(renderMemoryRow)}
                      {visibleNotes.map(renderNoteRow)}
                    </div>
                  )}

                {/* Unified empty / searching state when no items matched in the active scope. */}
                {unifiedItems.length === 0 && (
                  <div className="gs-empty">
                    <span className="gs-empty-icon">
                      <Icons.search size={18} />
                    </span>
                    <div className="gs-empty-desc">
                      {isBusy
                        ? t("search.searching")
                        : scope === "knowledge"
                          ? t("search.noKnowledgeResults")
                          : t("search.noResults")}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right: Synchronized live preview pane. */}
          <div className="gs-preview-col">
            {previewMeta && (
              <div className="gs-preview-bar">
                <div className="gs-preview-title-wrap">
                  <span className="gs-row-icon">{previewMeta.icon}</span>
                  <div className="gs-row-main">
                    <div className="gs-preview-title">{previewMeta.title}</div>
                    {previewMeta.location && (
                      <div className="gs-preview-loc" title={previewMeta.location}>
                        {previewMeta.location}
                      </div>
                    )}
                  </div>
                </div>
                {unifiedItems.length > 1 && (
                  <div className="gs-preview-nav">
                    <span className="gs-preview-pos">
                      {t("search.matchPosition", clampedIndex + 1, unifiedItems.length)}
                    </span>
                    <button type="button" className="icon-btn sm" title={t("common.prev")} onClick={stepPrev}>
                      <Icons.chevD size={14} style={{ transform: "rotate(180deg)" }} />
                    </button>
                    <button type="button" className="icon-btn sm" title={t("common.next")} onClick={stepNext}>
                      <Icons.chevD size={14} />
                    </button>
                  </div>
                )}
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="gs-open-btn"
                  onClick={() => openUnifiedItem(activeItem)}
                >
                  {previewMeta.actionIcon}
                  <span>{previewMeta.actionLabel}</span>
                </Button>
              </div>
            )}

            <div className="gs-preview-body">
              {!activeItem ? (
                <div className="gs-empty" style={{ position: "absolute", inset: 0 }}>
                  <span className="gs-empty-icon">
                    {scope === "knowledge" ? <Icons.layers size={18} /> : <Icons.search size={18} />}
                  </span>
                  {!trimmedQuery && scope === "content" ? (
                    <>
                      <div className="gs-empty-title">{t("search.emptyContentTitle")}</div>
                      <div className="gs-empty-desc">{t("search.emptyContentDesc")}</div>
                    </>
                  ) : !trimmedQuery && scope === "knowledge" ? (
                    knowledge.loading ? (
                      <div className="gs-empty-desc">{t("search.searching")}</div>
                    ) : (
                      <>
                        <div className="gs-empty-title">{t("search.emptyKnowledgeTitle")}</div>
                        <div className="gs-empty-desc">{t("search.emptyKnowledgeDesc")}</div>
                      </>
                    )
                  ) : (
                    <>
                      <div className="gs-empty-title">{t("search.emptyLandingTitle")}</div>
                      <div className="gs-empty-desc">{t("search.emptyLandingDesc")}</div>
                    </>
                  )}
                </div>
              ) : activeItem.type === "content" ? (
                <ContentMatchPreview active={activeItem.flat} sessionById={sessionById} cache={cache} />
              ) : activeItem.type === "session" ? (
                <SessionContentViewer
                  key={activeItem.match.session.id}
                  session={activeItem.match.session}
                />
              ) : activeItem.type === "memory" ? (
                <div className="gs-kb-preview">
                  <div className="gs-kb-preview-head">
                    <div className="gs-kb-preview-title">
                      {highlightMatches(
                        activeItem.entry.title,
                        activeItem.entry.matched?.length ? activeItem.entry.matched : queryTerms,
                      )}
                    </div>
                    <div className="gs-kb-preview-meta">
                      <span>{t("search.sectionMemories")}</span>
                      {activeItem.groupLabel && <span>· {activeItem.groupLabel}</span>}
                      {activeItem.entry.updatedAt > 0 && (
                        <span>· {fmtUpdatedDate(activeItem.entry.updatedAt)}</span>
                      )}
                    </div>
                  </div>
                  {activeItem.entry.tags.length > 0 && (
                    <div className="gs-kb-tags">
                      {activeItem.entry.tags.map((tag) => (
                        <span key={tag} className="gs-kb-tag">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {(activeItem.entry.snippet || activeItem.entry.summary) && (
                    <div className="gs-kb-card">
                      {highlightMatches(
                        activeItem.entry.snippet || activeItem.entry.summary,
                        activeItem.entry.matched?.length ? activeItem.entry.matched : queryTerms,
                      )}
                    </div>
                  )}
                  {activeItem.entry.snippet &&
                    activeItem.entry.summary &&
                    activeItem.entry.summary !== activeItem.entry.snippet && (
                      <div className="gs-kb-card">{activeItem.entry.summary}</div>
                    )}
                </div>
              ) : (
                <div className="gs-kb-preview">
                  <div className="gs-kb-preview-head">
                    <div className="gs-kb-preview-title">
                      {highlightMatches(
                        noteTitle(activeItem.note.name),
                        activeItem.note.matched?.length ? activeItem.note.matched : queryTerms,
                      )}
                    </div>
                    <div className="gs-kb-preview-meta">
                      <span>{activeItem.note.vaultName}</span>
                      <span>· {activeItem.note.path}</span>
                      {activeItem.note.line > 0 && <span>· {t("search.lineLabel", activeItem.note.line)}</span>}
                      {activeItem.note.updatedAt > 0 && (
                        <span>· {fmtUpdatedDate(activeItem.note.updatedAt)}</span>
                      )}
                    </div>
                  </div>
                  {activeItem.note.tags.length > 0 && (
                    <div className="gs-kb-tags">
                      {activeItem.note.tags.map((tag) => (
                        <span key={tag} className="gs-kb-tag">
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {activeItem.note.summary && (
                    <div className="gs-kb-card">
                      {highlightMatches(
                        activeItem.note.summary,
                        activeItem.note.matched?.length ? activeItem.note.matched : queryTerms,
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 4: Single unified status, pagination, and keyboard-hint footer bar. */}
        <div className="gs-footer">
          <div className="gs-footer-status">
            {contentEnabled && contentSearch.loading && trimmedQuery ? (
              <>
                <span role="status" className="gs-footer-status-text">
                  {t(
                    "search.progress",
                    contentSearch.page?.scannedSessions ?? 0,
                    fmtBytes(contentSearch.page?.scannedBytes ?? 0),
                  )}
                </span>
                <Button type="button" variant="outline" size="xs" onClick={contentSearch.cancel}>
                  {t("common.cancel")}
                </Button>
              </>
            ) : contentEnabled && trimmedQuery && totalSessions > 0 ? (
              <span role="status" className="gs-footer-status-text">
                {t("search.summary", totalMatches, totalSessions)}
                {locatable < totalMatches ? ` (${t("search.cappedNote", locatable, totalMatches)})` : ""}
                {contentSearch.page?.pendingSessions
                  ? ` · ${t("search.pending", contentSearch.page.pendingSessions)}`
                  : ""}
              </span>
            ) : trimmedQuery ? (
              <span role="status" className="gs-footer-status-text">
                {unifiedItems.length > 0
                  ? t("search.resultCount", unifiedItems.length)
                  : isBusy
                    ? t("search.searching")
                    : t("search.noResults")}
              </span>
            ) : scope === "sessions" && quickJump.totalSessions > 0 ? (
              <span className="gs-footer-status-text">{t("search.sessionCount", quickJump.totalSessions)}</span>
            ) : scope === "knowledge" && unifiedItems.length > 0 ? (
              <span className="gs-footer-status-text">{t("search.resultCount", knowledgeTotalCount)}</span>
            ) : (
              <span className="gs-footer-status-text">{t("search.hint")}</span>
            )}
          </div>

          <div className="gs-footer-right">
            {showPager && (
              <div className="gs-pager">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={contentSearch.loading || contentSearch.page?.previousCursor == null}
                  onClick={contentSearch.previous}
                >
                  {t("common.prev")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={contentSearch.loading || contentSearch.page?.nextCursor == null}
                  onClick={contentSearch.next}
                >
                  {t("common.next")}
                </Button>
              </div>
            )}
            <div className="gs-hints" aria-hidden="true">
              <span className="gs-hint">
                <kbd>↑↓</kbd> {t("search.keyNavigate")}
              </span>
              <span className="gs-hint">
                <kbd>↵</kbd> {t("search.keyOpen")}
              </span>
              <span className="gs-hint">
                <kbd>Tab</kbd> {t("search.keyScope")}
              </span>
              <span className="gs-hint">
                <kbd>Esc</kbd> {t("search.keyClose")}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Backdrop>
  );
}

// Re-export CenterMessage for tests or consumers that expect it alongside GlobalSearch.
export { CenterMessage };
