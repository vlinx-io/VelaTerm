//! Shared knowledge-base search console used by GlobalSearch and the knowledge base Collections view. Each
//! host supplies its own header and field, while this module owns the two-column body and search logic.
//!
//! - `useContentSearch(scope, query?, projectId?, enabled?)` manages a controlled query, 250ms debounce, and
//!   request sequencing before calling startContentSearch. Scope or project changes immediately repeat the
//!   search in the new range. An external `query` drives the search for hosts that keep it in the URL;
//!   internally it stays in state.
//! - `useSearchNav(results)` flattens hits into ordered FlatMatch entries and navigates continuously across
//!   sessions with arrow keys, Enter, or Shift+Enter.
//! - `summarizeResults(results)` computes actual total, session, and navigable hit counts.
//! - `SearchConsole` shows grouped hits with role/time/highlight on the left and a synchronized preview on
//!   the right. `useTranscriptCache` resolves missing role/time by messageIndex. Within one session, the
//!   preview remains mounted and cached and merely scrolls to the next hit.

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import Icons from "../../components/Icons";
import { Button } from "@/components/ui/button";
import { useT } from "../../i18n";
import {
  readAgentTranscript,
  startContentSearch,
  contentSearchPage,
  cancelContentSearch,
  type ContentSearchPage,
  type SearchMatch,
  type SearchScope,
  type SessionSearchHit,
  type TranscriptMessage,
} from "../../ipc/commands";
import { fmtBytes } from "../../format";
import type { Session } from "../../types";
import { highlightMatches } from "../sessionViewers/highlight";
import { SessionContentViewer } from "../sessionViewers/SessionContentViewer";
import { hasPagedHistoryKind } from "../sessionViewers/pagedHistory";
import { fmtTsShort, KindIcon, locationOf } from "../sessionViewers/sessionMeta";
import { assistantLabel } from "../sessionViewers/TranscriptViewer";
import "./global-search.css";

/** Search debounce interval in milliseconds. */
const DEBOUNCE_MS = 250;

/** Value returned by useContentSearch. */
export interface ContentSearch {
  query: string;
  setQuery: (q: string) => void;
  results: SessionSearchHit[];
  loading: boolean;
  error: string | null;
  page: ContentSearchPage | null;
  next: () => void;
  previous: () => void;
  retry: () => void;
  cancel: () => void;
}

/**
 * Debounced content-search hook. Query, scope, or project/collection filter changes search the current
 * range after 250ms, with request sequence numbers preventing stale overwrites. Empty queries clear
 * immediately without a request. When `externalQuery` is supplied the hook reads it instead of its
 * internal state, letting a host keep the query in the URL; the returned `setQuery` then has no effect.
 */
export function useContentSearch(
  scope: SearchScope,
  externalQuery?: string,
  projectId?: string,
  enabled = true,
): ContentSearch {
  const [internalQuery, setQuery] = useState("");
  const query = externalQuery ?? internalQuery;
  const [results, setResults] = useState<SessionSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<ContentSearchPage | null>(null);
  const [retryCount, setRetry] = useState(0);
  const job = useRef<string | null>(null);
  const reqId = useRef(0);

  useEffect(() => {
    const q = query.trim();
    const id = ++reqId.current;
    setResults([]);
    setPage(null);
    setError(null);
    if (!q || !enabled) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    let owned: string | undefined;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (disposed || !owned) return;
      try {
        const result = await contentSearchPage(owned);
        if (disposed || id !== reqId.current) return;
        setPage(result);
        if (result.status === "pending") timer = setTimeout(() => void poll(), 250);
        else {
          setResults(result.hits ?? []);
          setLoading(false);
        }
      } catch (reason) {
        if (!disposed && id === reqId.current) {
          setError(String(reason));
          setLoading(false);
        }
      }
    };
    timer = setTimeout(() => {
      void startContentSearch(q, scope, projectId || undefined)
        .then((result) => {
          owned = result.jobId;
          if (disposed || id !== reqId.current) {
            void cancelContentSearch(owned).catch(() => {});
            return;
          }
          job.current = owned;
          setPage(result);
          void poll();
        })
        .catch((reason) => {
          if (!disposed && id === reqId.current) {
            setError(String(reason));
            setLoading(false);
          }
        });
    }, DEBOUNCE_MS);
    return () => {
      disposed = true;
      clearTimeout(timer);
      if (job.current === owned) job.current = null;
      if (owned) void cancelContentSearch(owned).catch(() => {});
    };
  }, [query, scope, projectId, retryCount, enabled]);

  const move = async (cursor?: number, before?: number) => {
    const owner = job.current;
    if (!owner || loading) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await contentSearchPage(owner, cursor, before);
      if (id !== reqId.current || job.current !== owner) return;
      setPage(result);
      setResults(result.hits ?? []);
      setLoading(false);
    } catch (reason) {
      if (id === reqId.current) {
        setError(String(reason));
        setLoading(false);
      }
    }
  };
  const cancel = () => {
    ++reqId.current;
    const owner = job.current;
    job.current = null;
    setLoading(false);
    if (owner) void cancelContentSearch(owner).catch(() => {});
  };
  return {
    query,
    setQuery,
    results,
    loading,
    error,
    page,
    next: () => {
      if (page?.nextCursor != null) void move(page.nextCursor);
    },
    previous: () => {
      if (page?.previousCursor != null) void move(undefined, page.previousCursor);
    },
    retry: () => setRetry((value) => value + 1),
    cancel,
  };
}

/** Shared bounded page controls for hosts like Memory Collections; exposes failures and cancellation. */
export function ContentSearchControls({ search }: { search: ContentSearch }) {
  const t = useT();
  if (!search.query.trim()) return null;
  return (
    <div className="gs-controls-bar">
      {search.error ? (
        <>
          <span role="alert" className="gs-controls-error">
            {search.error}
          </span>
          <Button type="button" variant="outline" size="xs" onClick={search.retry}>
            {t("common.retry")}
          </Button>
        </>
      ) : (
        <span role="status" className="gs-controls-status">
          {search.loading
            ? t("search.progress", search.page?.scannedSessions ?? 0, fmtBytes(search.page?.scannedBytes ?? 0))
            : search.page?.totalSessions !== undefined
              ? t("search.summary", search.page.totalMatches ?? 0, search.page.totalSessions) +
                (search.page.pendingSessions ? ` · ${t("search.pending", search.page.pendingSessions)}` : "")
              : ""}
        </span>
      )}
      {search.loading && (
        <Button type="button" variant="outline" size="xs" onClick={search.cancel}>
          {t("common.cancel")}
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={search.loading || search.page?.previousCursor == null}
        onClick={search.previous}
      >
        {t("common.prev")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={search.loading || search.page?.nextCursor == null}
        onClick={search.next}
      >
        {t("common.next")}
      </Button>
    </div>
  );
}

/** Centered message used for empty states inside positioned preview containers. */
export function CenterMessage({ text }: { text: string }) {
  return (
    <div
      className="gs-empty"
      style={{
        position: "absolute",
        inset: 0,
      }}
    >
      {text}
    </div>
  );
}

// ─────────────────────────── Hit flattening and navigation ───────────────────────────

/** One flattened hit with a global index in the complete result stream. */
export interface FlatMatch {
  /** Zero-based index in the complete hit stream. */
  globalIndex: number;
  sessionId: string;
  /** Owning session, used for name, kind, source, and archived state. */
  hit: SessionSearchHit;
  /** Underlying match containing messageIndex, ordinal, and snippet. */
  match: SearchMatch;
  /** Zero-based match index within its session. */
  indexInSession: number;
}

/** Flatten session results while preserving backend relevance order. */
export function flattenResults(results: SessionSearchHit[]): FlatMatch[] {
  const out: FlatMatch[] = [];
  for (const hit of results) {
    hit.matches.forEach((match, i) => {
      out.push({
        globalIndex: out.length,
        sessionId: hit.sessionId,
        hit,
        match,
        indexInSession: i,
      });
    });
  }
  return out;
}

/** Actual summary displayed at the top. */
export interface SearchSummary {
  /** Total matchCount sum, including hits omitted by the 50-item detail cap. */
  totalMatches: number;
  /** Number of matching sessions. */
  sessions: number;
  /** Navigable match count from matches.length, no greater than totalMatches. */
  locatable: number;
}

/** Summarize results for the host header and preview bar. */
export function summarizeResults(results: SessionSearchHit[]): SearchSummary {
  let totalMatches = 0;
  let locatable = 0;
  for (const hit of results) {
    totalMatches += hit.matchCount;
    locatable += hit.matches.length;
  }
  return { totalMatches, sessions: results.length, locatable };
}

/** Match navigation controller created by the host and passed into SearchConsole and field key handling. */
export interface SearchNav {
  flat: FlatMatch[];
  activeIndex: number;
  setActiveIndex: (i: number) => void;
  /** Next hit across sessions, wrapping at the end. */
  next: () => void;
  /** Previous hit across sessions, wrapping at the beginning. */
  prev: () => void;
}

/** Flatten results, maintain activeIndex, and navigate; reset to zero when results change. */
export function useSearchNav(results: SessionSearchHit[]): SearchNav {
  const flat = useMemo(() => flattenResults(results), [results]);
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => {
    setActiveIndex(0);
  }, [results]);
  const len = flat.length;
  const next = useCallback(() => {
    if (len > 0) setActiveIndex((i) => (i + 1) % len);
  }, [len]);
  const prev = useCallback(() => {
    if (len > 0) setActiveIndex((i) => (i - 1 + len) % len);
  }, [len]);
  return { flat, activeIndex, setActiveIndex, next, prev };
}

// ─────────────────────────── Transcript cache for role and time ───────────────────────────

/**
 * Transcript cache. Backend search hits provide only messageIndex, so lazily load each complete transcript
 * through readAgentTranscript and resolve role/time for left-tree rows. The preview reuses the same cache.
 */
export function useTranscriptCache() {
  const [cache, setCache] = useState<Map<string, TranscriptMessage[]>>(() => new Map());
  const loaded = useRef<Set<string>>(new Set());
  const pending = useRef<Set<string>>(new Set());
  const ensure = useCallback((sessionId: string) => {
    if (loaded.current.has(sessionId) || pending.current.has(sessionId)) return;
    pending.current.add(sessionId);
    readAgentTranscript(sessionId)
      .then((msgs) => {
        loaded.current.add(sessionId);
        setCache((prev) => new Map(prev).set(sessionId, msgs));
      })
      .catch(() => {
        // Cache failures as loaded-and-empty to avoid retries; the preview then falls back to recording.
        loaded.current.add(sessionId);
        setCache((prev) => new Map(prev).set(sessionId, []));
      })
      .finally(() => {
        pending.current.delete(sessionId);
      });
  }, []);
  return { cache, ensure };
}

/** Resolve hit role/time: recordings use Terminal without time; transcripts look up messageIndex. */
export function roleAndTime(
  fm: FlatMatch,
  cache: Map<string, TranscriptMessage[]>,
  t: ReturnType<typeof useT>,
): { role: string; ts: string } {
  if (fm.hit.source === "recording") {
    return { role: t("search.roleTerminal"), ts: "" };
  }
  if (fm.match.role) {
    return {
      role: fm.match.role === "user" ? t("archive.you") : assistantLabel(fm.hit.kind),
      ts: fmtTsShort(fm.match.timestamp),
    };
  }
  const msgs = cache.get(fm.sessionId);
  const mi = fm.match.messageIndex;
  if (msgs && mi != null && mi >= 0 && mi < msgs.length) {
    const m = msgs[mi];
    return {
      role: m.role === "user" ? t("archive.you") : assistantLabel(fm.hit.kind),
      ts: fmtTsShort(m.timestamp),
    };
  }
  // Show only the snippet until the transcript loads, then fill role and time.
  return { role: "", ts: "" };
}

// ─────────────────────────── Two-column search console ───────────────────────────

/**
 * Knowledge-base search console shared by archive search and standalone content-search hosts.
 * It fills the panel body with flex:1.
 */
export function SearchConsole({
  nav,
  results,
  sessionById,
  projects,
  groups,
  liveSessions,
  sessionLocation,
  onOpenSession,
  renderGroupActions,
  emptyHint,
}: {
  /** Navigation controller created by the host with useSearchNav. */
  nav: SearchNav;
  results: SessionSearchHit[];
  /** Complete Session by ID for viewer selection and breadcrumb resolution. */
  sessionById: Map<string, Session>;
  projects: { id: string; name: string }[];
  groups: { id: string; name: string; parentGroupId?: string | null }[];
  liveSessions: Session[];
  /** Optional breadcrumb builder for hosts whose tombstoned containers are absent from the live tree. */
  sessionLocation?: (session: Session) => string;
  /** When supplied, show Open Session for an active nonarchived match. */
  onOpenSession?: (hit: SessionSearchHit) => void;
  /** Optional group-header actions such as archive restore, export, and delete. */
  renderGroupActions?: (hit: SessionSearchHit, session: Session | null) => ReactNode;
  /** Centered empty-stream message selected by the host for blank, no-result, or searching states. */
  emptyHint?: ReactNode;
}) {
  const t = useT();
  const { flat, activeIndex, setActiveIndex, next, prev } = nav;
  const { cache, ensure } = useTranscriptCache();
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const activeRowRef = useRef<HTMLDivElement | null>(null);

  const active = flat[activeIndex] ?? null;

  // When results change, cache transcripts for matching conversation sessions for both rows and preview.
  useEffect(() => {
    for (const hit of results) {
      if (hit.source === "transcript" && !hasPagedHistoryKind(hit.kind)) ensure(hit.sessionId);
    }
  }, [results, ensure]);

  // Expand a collapsed session containing the active hit so its row remains visible.
  useEffect(() => {
    if (active && collapsed.has(active.sessionId)) {
      setCollapsed((prev) => {
        const n = new Set(prev);
        n.delete(active.sessionId);
        return n;
      });
    }
    // Consider automatic expansion only when activeIndex changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  // Scroll the active row into view after index or collapse-state changes.
  useEffect(() => {
    activeRowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, collapsed]);

  // At document level, navigate hits with arrows/Enter outside inputs and textareas. The host search field
  // and recording viewer manage their own key handling.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (e.isComposing || e.keyCode === 229) return;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (target?.getAttribute("role") === "combobox" || target?.closest('[role="listbox"]')) return;
      // Let a focused button handle Enter to avoid combining its click with two-hit navigation.
      if (e.key === "Enter" && tag === "BUTTON") return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        prev();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) prev();
        else next();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [next, prev]);

  // Group hit rows by session while preserving result order.
  const grouped = useMemo(() => {
    const bySession = new Map<string, FlatMatch[]>();
    for (const fm of flat) {
      const arr = bySession.get(fm.sessionId);
      if (arr) arr.push(fm);
      else bySession.set(fm.sessionId, [fm]);
    }
    return results.map((hit) => ({ hit, items: bySession.get(hit.sessionId) ?? [] }));
  }, [flat, results]);

  const toggleCollapse = (sessionId: string) =>
    setCollapsed((prev) => {
      const n = new Set(prev);
      if (n.has(sessionId)) n.delete(sessionId);
      else n.add(sessionId);
      return n;
    });

  if (flat.length === 0) {
    return <div className="gs-empty">{emptyHint}</div>;
  }

  return (
    <div className="gs-body">
      {/* Left: the results tree. */}
      <div className="gs-list-col">
        {grouped.map(({ hit, items }) => {
          const sess = sessionById.get(hit.sessionId) ?? null;
          const loc = sess
            ? sessionLocation
              ? sessionLocation(sess)
              : locationOf(sess, projects, groups, liveSessions)
            : "";
          const isCollapsed = collapsed.has(hit.sessionId);
          const firstMatchIndex = items[0]?.globalIndex;
          const selectSession = () => {
            if (firstMatchIndex === undefined) return;
            if (isCollapsed) toggleCollapse(hit.sessionId);
            setActiveIndex(firstMatchIndex);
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
                    toggleCollapse(hit.sessionId);
                  }}
                >
                  {isCollapsed ? <Icons.chevR size={15} /> : <Icons.chevD size={15} />}
                </button>
                <button type="button" className="gs-group-btn" onClick={selectSession}>
                  <span className="gs-row-icon">
                    {sess ? <KindIcon session={sess} /> : <Icons.bot size={14} />}
                  </span>
                  <div className="gs-row-main">
                    <div className="gs-row-title">{hit.name}</div>
                    {loc && (
                      <div className="gs-row-sub" title={loc}>
                        {loc}
                      </div>
                    )}
                  </div>
                  {hit.archived && <span className="gs-badge">{t("search.archivedBadge")}</span>}
                  <span className="gs-badge count" title={t("search.matchCount", hit.matchCount)}>
                    {hit.matchCount}
                  </span>
                </button>
                {renderGroupActions && (
                  <span className="gs-group-actions" onClick={(e) => e.stopPropagation()}>
                    {renderGroupActions(hit, sess)}
                  </span>
                )}
              </div>

              {!isCollapsed &&
                items.map((fm) => {
                  const isActive = fm.globalIndex === activeIndex;
                  const { role, ts } = roleAndTime(fm, cache, t);
                  return (
                    <div
                      key={fm.globalIndex}
                      ref={isActive ? activeRowRef : undefined}
                      className={`gs-hit-row${isActive ? " active" : ""}`}
                      onClick={() => setActiveIndex(fm.globalIndex)}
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

      {/* Right: the linked preview. */}
      <div className="gs-preview-col">
        <div className="gs-preview-bar">
          <div className="gs-preview-nav">
            <span className="gs-preview-pos">{t("search.matchPosition", activeIndex + 1, flat.length)}</span>
            <button type="button" className="icon-btn sm" title={t("common.prev")} onClick={prev}>
              <Icons.chevD size={14} style={{ transform: "rotate(180deg)" }} />
            </button>
            <button type="button" className="icon-btn sm" title={t("common.next")} onClick={next}>
              <Icons.chevD size={14} />
            </button>
          </div>
          <div style={{ flex: 1 }} />
          {onOpenSession && active && !active.hit.archived && (
            <Button
              type="button"
              variant="default"
              size="sm"
              className="gs-open-btn"
              title={t("search.openSession")}
              onClick={() => onOpenSession(active.hit)}
            >
              <Icons.terminal size={15} />
              <span>{t("search.openSession")}</span>
            </Button>
          )}
        </div>

        <div className="gs-preview-body">
          <ContentMatchPreview active={active} sessionById={sessionById} cache={cache} />
        </div>
      </div>
    </div>
  );
}

/** Right-side preview keyed only by sessionId so navigating within a session does not remount it. Memoization
 * protects the console's heaviest transcript highlighting/recording-seek work; while the user types, results
 * and therefore `active` stay unchanged until the debounced request lands, so rerenders are skipped. The
 * highlighted literals come from the active hit itself (SearchMatch.matched), not from the raw query. */
export const ContentMatchPreview = memo(function ContentMatchPreview({
  active,
  sessionById,
  cache,
}: {
  active: FlatMatch | null;
  sessionById: Map<string, Session>;
  cache: Map<string, TranscriptMessage[]>;
}) {
  const t = useT();
  if (!active) return <CenterMessage text={t("search.pickSession")} />;
  const sess = sessionById.get(active.sessionId) ?? null;
  if (!sess) return <CenterMessage text={t("search.pickSession")} />;

  // Recording hits open replay and repeat findNext by ordinal; RecordingViewer seeks when ordinal changes.
  if (active.hit.source === "recording") {
    return (
      <SessionContentViewer
        key={active.sessionId}
        session={sess}
        source="recording"
        highlightTerms={active.match.matched}
        scrollToOrdinal={active.match.ordinal}
      />
    );
  }

  // Transcript hits render cached records, showing loading until available.
  if (hasPagedHistoryKind(sess.kind)) {
    return (
      <SessionContentViewer
        session={sess}
        source="transcript"
        highlightTerms={active.match.matched}
        scrollToMessageIndex={active.match.messageIndex ?? undefined}
        scrollToRecordOffset={active.match.recordOffset}
        scrollToRowId={active.match.rowId}
      />
    );
  }
  const msgs = cache.get(active.sessionId);
  if (msgs === undefined) {
    return <CenterMessage text={t("archive.loadingTranscript")} />;
  }
  return (
    <SessionContentViewer
      key={active.sessionId}
      session={sess}
      source="transcript"
      highlightTerms={active.match.matched}
      preloadedMessages={msgs}
      scrollToMessageIndex={active.match.messageIndex ?? undefined}
      scrollToOrdinal={active.match.ordinal}
    />
  );
});
