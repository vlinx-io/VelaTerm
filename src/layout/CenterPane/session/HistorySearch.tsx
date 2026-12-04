import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "../../../i18n";
import { formatSubmissionError } from "../../../ipc/backendError";
import { chatReadCancel, chatSearch, type ChatSearchHit } from "../../../ipc/chat";
import { useChatSearchHighlight } from "./chatSearchHighlight";

const PARTIAL_POLL_MS = 1000;

/** Search holds one result page. Neither opening it nor an empty query requests any historical body. */
export function HistorySearch({ sessionId, scrollRef, onLocate, onClose }: {
  sessionId: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  onLocate: (hit: ChatSearchHit, query: string) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get("chatSearch") ?? "");
  const [hits, setHits] = useState<ChatSearchHit[]>([]);
  const [selected, setSelected] = useState(0);
  const [locateToken, setLocateToken] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const [continuation, setContinuation] = useState<string | undefined>();
  const [coverage, setCoverage] = useState("complete");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const highlightName = "history-search-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const onLocateRef = useRef(onLocate);
  onLocateRef.current = onLocate;
  const job = useRef<string | undefined>(undefined);
  const generation = useRef(0);
  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const update = () => { setQuery(new URLSearchParams(window.location.search).get("chatSearch") ?? ""); setContinuation(undefined); };
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  useEffect(() => {
    const current = ++generation.current;
    let disposed = false;
    setHits([]); setSelected(0); setCursor(null); setError(null);
    if (!query) { setLoading(false); setCoverage("complete"); return; }
    setLoading(true);
    const timer = setTimeout(() => void (async () => {
      let next = continuation;
      const collected: ChatSearchHit[] = [];
      try {
        do {
          const page = await chatSearch(sessionId, query, next);
          if (disposed || current !== generation.current) {
            if (page.jobId) await chatReadCancel(sessionId, page.jobId);
            return;
          }
          job.current = page.jobId;
          // The server emits at most fifty hits. Keep this page intact; advancing replaces it.
          collected.push(...page.hits);
          const bounded = collected.slice(0, 50);
          setHits(bounded); setCoverage(page.coverage); setCursor(page.nextCursor);
          next = page.nextCursor ?? undefined;
        } while (!disposed && next && !collected.length);
        if (!disposed && current === generation.current && collected.length > 0) {
          setLocateToken(value => value + 1);
          void onLocateRef.current(collected[0], query).catch(cause => {
            if (!disposed && current === generation.current) setError(String(cause));
          });
        }
      } catch (cause) { if (!disposed) setError(String(cause)); }
      finally { if (!disposed) setLoading(false); }
    })(), 200);
    return () => {
      disposed = true; clearTimeout(timer);
      // A continuation uses the same job; cancel only when the query, owner, or mounted search changes.
    };
  }, [sessionId, query, continuation, retry]);
  // When indexing was still catching up for a newly written or large recording, re-run automatically
  // so fresh matches appear without forcing a manual retry.
  useEffect(() => {
    if (!query || loading || error || cursor || coverage !== "partial") return;
    const timer = setTimeout(() => {
      setContinuation(undefined);
      setRetry(value => value + 1);
    }, PARTIAL_POLL_MS);
    return () => clearTimeout(timer);
  }, [query, loading, error, cursor, coverage]);
  useEffect(() => () => {
    const id = job.current; job.current = undefined;
    if (id) void chatReadCancel(sessionId, id).catch(() => {});
  }, [sessionId, query]);
  const activeHit = hits[selected];
  const activeTarget = useMemo(() => {
    if (!activeHit) return null;
    let ordinal = 0;
    for (let i = 0; i < selected; i++) {
      if (hits[i]?.rowId === activeHit.rowId) ordinal += 1;
    }
    return { id: activeHit.rowId, ordinal, token: locateToken };
  }, [activeHit, hits, selected, locateToken]);
  const highlightTerms = useMemo(
    () => (activeHit?.matched?.length ? activeHit.matched : query ? [query] : []),
    [activeHit, query],
  );
  useChatSearchHighlight({
    scrollRef,
    panelRef: panel,
    terms: highlightTerms,
    highlightName,
    activeTarget,
  });
  const move = async (position: number) => {
    const hit = hits[position]; if (!hit) return;
    setSelected(position); setLocateToken(value => value + 1); setError(null);
    try { await onLocate(hit, query); } catch (cause) { setError(String(cause)); }
  };
  return <div ref={panel} className="sv-search" role="search" onKeyDown={event => {
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); onClose(); }
    if (event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229 && hits.length) {
      event.preventDefault(); void move((selected + (event.shiftKey ? -1 : 1) + hits.length) % hits.length);
    }
  }}>
    <style>{`::highlight(${highlightName}) { background: #f5ce58; color: #171717; }`}</style>
    <div className="sv-search-controls">
      <Input ref={input} className="h-[var(--sh-ctrl-h-sm,26px)]" aria-label={t("archive.searchTranscript")} placeholder={t("doc.searchPlaceholder")} value={query} onChange={event => {
        const value = event.target.value;
        const url = new URL(window.location.href);
        if (value) url.searchParams.set("chatSearch", value); else url.searchParams.delete("chatSearch");
        window.history.replaceState(null, "", url.href);
        setQuery(value); setContinuation(undefined);
      }} />
      <span role="status">{loading ? t("common.loading") : hits.length ? `${selected + 1}/${hits.length}` : query && coverage === "complete" && !error ? t("doc.searchNoMatch") : ""}</span>
      <Button variant="outline" size="icon-xs" title={t("common.prev")} disabled={!hits.length} onClick={() => void move((selected - 1 + hits.length) % hits.length)}>↑</Button>
      <Button variant="outline" size="icon-xs" title={t("common.next")} disabled={!hits.length} onClick={() => void move((selected + 1) % hits.length)}>↓</Button>
      {cursor && <Button variant="outline" size="xs" disabled={loading} onClick={() => setContinuation(cursor)}>{t("chat.history.searchMore")}</Button>}
      <Button variant="outline" size="icon-xs" title={t("common.close")} onClick={onClose}>✕</Button>
    </div>
    {error && <div role="alert">{formatSubmissionError(error)} <Button variant="outline" size="xs" onClick={() => setRetry(value => value + 1)}>{t("common.retry")}</Button></div>}
    {!loading && coverage === "partial" && !cursor && <div role="status">{t("chat.history.indexing")} <Button variant="outline" size="xs" onClick={() => { setContinuation(undefined); setRetry(value => value + 1); }}>{t("common.retry")}</Button></div>}
    {activeHit && <div className="sv-search-snippet"><Button variant="outline" size="xs" onClick={() => void move(selected)}>{activeHit.snippet}</Button></div>}
  </div>;
}
