//! Searchable `/resume` modal for picking an earlier Claude conversation in Conversation View (#105).

import { useEffect, useId, useMemo, useState } from "react";
import { Backdrop } from "../../../components/Backdrop";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useT } from "../../../i18n";
import { chatListResumable, type ResumableConversation } from "../../../ipc/chat";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatUpdatedAt(ms: number): string {
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return "";
  }
}

export function ResumePickerModal({
  sessionId,
  initialQuery = "",
  onSelect,
  onClose,
}: {
  sessionId: string;
  initialQuery?: string;
  onSelect: (conversation: ResumableConversation) => Promise<void>;
  onClose: () => void;
}) {
  const t = useT();
  const titleId = useId();
  const [items, setItems] = useState<ResumableConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [resumingId, setResumingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void chatListResumable(sessionId)
      .then((list) => {
        if (!active) return;
        setItems(list);
        setSelectedIdx(0);
      })
      .catch((err) => {
        if (!active) return;
        setError(String(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.agentSessionId.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIdx((idx) => (filtered.length === 0 ? 0 : Math.min(idx, filtered.length - 1)));
  }, [filtered.length]);

  const choose = async (item: ResumableConversation) => {
    if (resumingId) return;
    setResumingId(item.agentSessionId);
    setError(null);
    try {
      await onSelect(item);
      onClose();
    } catch (err) {
      setError(String(err));
      setResumingId(null);
    }
  };

  return (
    <Backdrop onClose={() => { if (!resumingId) onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[min(560px,calc(100vh-3rem))] w-[min(540px,calc(100vw-32px))] flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-[var(--sh-shadow-md)]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Escape") {
            e.stopPropagation();
            if (!resumingId) onClose();
          } else if (e.key === "ArrowDown" && filtered.length > 0) {
            e.preventDefault();
            setSelectedIdx((i) => (i + 1) % filtered.length);
          } else if (e.key === "ArrowUp" && filtered.length > 0) {
            e.preventDefault();
            setSelectedIdx((i) => (i - 1 + filtered.length) % filtered.length);
          } else if (e.key === "Enter" && filtered[selectedIdx]) {
            e.preventDefault();
            void choose(filtered[selectedIdx]);
          }
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid var(--border)" }}>
          <div id={titleId} style={{ fontWeight: 600, fontSize: "var(--ui-fs-md)" }}>
            {t("chat.resume.title")}
          </div>
          <Button type="button" variant="ghost" size="sm" disabled={!!resumingId} onClick={onClose}>
            {t("common.cancel")}
          </Button>
        </div>

        <div style={{ padding: "10px 16px", borderBottom: "1px solid var(--border)" }}>
          <Input
            autoFocus
            type="text"
            value={query}
            placeholder={t("chat.resume.searchPlaceholder")}
            onChange={(e) => setQuery(e.target.value)}
            disabled={!!resumingId}
          />
        </div>

        <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "8px", display: "flex", flexDirection: "column", gap: 4 }}>
          {loading && (
            <div style={{ padding: 16, color: "var(--text-dim)", fontSize: "var(--ui-fs-sm)" }} role="status">
              {t("common.loading")}
            </div>
          )}
          {error && (
            <div style={{ padding: 12, color: "var(--danger, #e5534b)", fontSize: "var(--ui-fs-sm)" }} role="alert">
              {error}
            </div>
          )}
          {!loading && !error && filtered.length === 0 && (
            <div style={{ padding: 16, color: "var(--text-dim)", fontSize: "var(--ui-fs-sm)" }}>
              {t("chat.resume.empty")}
            </div>
          )}
          {!loading &&
            filtered.map((item, idx) => {
              const active = idx === selectedIdx;
              const busy = resumingId === item.agentSessionId;
              return (
                <button
                  key={item.agentSessionId}
                  type="button"
                  disabled={!!resumingId}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => void choose(item)}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    gap: 4,
                    width: "100%",
                    textAlign: "left",
                    padding: "8px 10px",
                    borderRadius: 6,
                    border: "1px solid transparent",
                    background: active ? "var(--bg-hover)" : "transparent",
                    cursor: resumingId ? "default" : "pointer",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minWidth: 0 }}>
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        fontWeight: 500,
                        fontSize: "var(--ui-fs-sm)",
                        color: "var(--text)",
                      }}
                    >
                      {item.title}
                    </span>
                    {item.current && (
                      <span
                        style={{
                          flex: "none",
                          fontSize: "var(--ui-fs-2xs)",
                          padding: "1px 6px",
                          borderRadius: 4,
                          background: "var(--accent-soft)",
                          color: "var(--accent)",
                          fontWeight: 600,
                        }}
                      >
                        {t("chat.resume.current")}
                      </span>
                    )}
                    {busy && (
                      <span style={{ flex: "none", fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)" }}>
                        {t("chat.resume.resuming")}
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)" }}>
                    <span>{formatUpdatedAt(item.updatedAt)}</span>
                    <span>{formatBytes(item.sizeBytes)}</span>
                    <span style={{ fontFamily: "var(--font-mono)", opacity: 0.75 }}>
                      {item.agentSessionId.slice(0, 12)}
                    </span>
                  </div>
                </button>
              );
            })}
        </div>
      </div>
    </Backdrop>
  );
}
