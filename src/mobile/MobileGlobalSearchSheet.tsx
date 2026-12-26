//! Full-screen mobile cross-session content search sheet backed by `search_session_content` (FTS5).

import { useEffect, useRef, useState } from "react";
import { Backdrop } from "../components/Backdrop";
import Icons from "../components/Icons";
import { useT } from "../i18n";
import { searchSessionContent, type SearchScope, type SessionSearchHit } from "../ipc/commands";
import type { SessionId } from "../types";
import { useMobileBackClaim } from "./backStack";
import { triggerHaptic } from "./haptics";

function renderHighlightedSnippet(snippet: string, matched: readonly string[]): React.ReactNode {
  const terms = matched.filter((m) => m.length > 0);
  if (terms.length === 0) return snippet;
  const escaped = terms.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`(${escaped.join("|")})`, "gi");
  return snippet.split(regex).map((part, idx) =>
    idx % 2 === 1 ? <mark key={idx}>{part}</mark> : <span key={idx}>{part}</span>,
  );
}

export function MobileGlobalSearchSheet({
  open,
  onClose,
  onOpenSession,
}: {
  open: boolean;
  onClose: () => void;
  onOpenSession: (id: SessionId) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>("live");
  const [hits, setHits] = useState<SessionSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useMobileBackClaim(
    () => {
      onClose();
      return true;
    },
    open,
  );

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setHits([]);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      void searchSessionContent(trimmed, scope)
        .then((res) => {
          if (cancelled) return;
          setHits(Array.isArray(res) ? res : []);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setError(t("mobile.searchFailed"));
          setLoading(false);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query, scope, t]);

  if (!open) return null;

  return (
    <Backdrop onClose={onClose} zIndex={56}>
      <section
        className="m-search-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t("mobile.searchContent")}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="m-header">
          <button type="button" className="m-back" onClick={onClose}>
            {t("mobile.back")}
          </button>
          <span className="m-title">{t("mobile.searchContent")}</span>
        </header>
        <div className="m-toolbar">
          <div className="m-search">
            <Icons.search size={14} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              placeholder={t("mobile.searchContentPlaceholder")}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="m-search-clear"
                aria-label={t("tree.clearSearch")}
                onClick={() => setQuery("")}
              >
                <Icons.close size={14} />
              </button>
            )}
          </div>
          <div className="m-chips" role="tablist" aria-label={t("mobile.searchContent")}>
            {(["live", "all"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={scope === s}
                className={scope === s ? "m-chip on m-seg-tab" : "m-chip m-seg-tab"}
                onClick={() => {
                  triggerHaptic("selection");
                  setScope(s);
                }}
              >
                {t(s === "live" ? "mobile.searchScopeLive" : "mobile.searchScopeAll")}
              </button>
            ))}
          </div>
        </div>
        <div className="m-search-results">
          {error && <p className="m-load-error" role="alert">{error}</p>}
          {!error && loading && <p className="m-nomatch" role="status">{t("common.loading")}</p>}
          {!error && !loading && query.trim() && hits.length === 0 && (
            <p className="m-nomatch">{t("mobile.noMatches")}</p>
          )}
          {!error && !loading && !query.trim() && (
            <p className="m-nomatch">{t("mobile.searchContentHint")}</p>
          )}
          {hits.map((hit) => {
            const snippet = hit.matches[0];
            return (
              <button
                key={hit.sessionId}
                type="button"
                className="m-search-hit"
                onClick={() => {
                  triggerHaptic("light");
                  onClose();
                  onOpenSession(hit.sessionId);
                }}
              >
                <div className="m-search-hit-head">
                  <span className="m-search-hit-name">{hit.name}</span>
                  <span className="m-row-kind">{hit.matchCount}</span>
                </div>
                {snippet && (
                  <p className="m-search-hit-snippet">
                    {renderHighlightedSnippet(snippet.snippet, snippet.matched)}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </section>
    </Backdrop>
  );
}
