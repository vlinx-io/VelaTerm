//! Mobile archived sessions sheet for browsing, searching, restoring, or permanently deleting
//! archived sessions directly from the phone.

import { useEffect, useId, useMemo, useState } from "react";
import { Backdrop } from "../components/Backdrop";
import { Checkbox } from "@/components/ui/checkbox";
import Icons from "../components/Icons";
import { getLocale, useT } from "../i18n";
import { listArchivedSessions, setSessionArchived } from "../ipc/tree";
import {
  formatNativeDeleteAgents,
  nativeDeleteHintKey,
  nativeDeleteKindsForNodes,
} from "../layout/nativeDeleteTargets";
import { SessionKindIcon } from "../layout/sessionViewers/sessionMeta";
import { normalizeMark } from "../marks";
import { useTermStore } from "../store/termStore";
import type { Session } from "../types";
import { useMobileBackClaim } from "./backStack";
import { triggerHaptic } from "./haptics";

export function MobileArchivedSessionsSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const projects = useTermStore((s) => s.projects);
  const deleteNode = useTermStore((s) => s.deleteNode);
  const loadTree = useTermStore((s) => s.loadTree);
  const deleteNativeDefault = useTermStore((s) => s.deleteNativeAgentSession);
  const nativeCheckboxId = useId();

  const [items, setItems] = useState<Session[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Session | null>(null);
  const [deleteNative, setDeleteNative] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    setError(null);
    listArchivedSessions()
      .then((res) => {
        if (!alive) return;
        setItems(res.filter((s) => s.kind !== "browser"));
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open]);

  useMobileBackClaim(
    () => {
      onClose();
      return true;
    },
    open && confirmDelete === null,
  );

  useMobileBackClaim(
    () => {
      if (busyId) return true;
      setConfirmDelete(null);
      return true;
    },
    open && confirmDelete !== null,
  );

  const projectNames = useMemo(
    () => new Map(projects.map((p) => [p.id, p.name])),
    [projects],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((s) => {
      const proj = projectNames.get(s.projectId) ?? "";
      return s.name.toLowerCase().includes(q) || proj.toLowerCase().includes(q);
    });
  }, [items, projectNames, query]);

  if (!open) return null;

  const formatTime = (ts?: number | null) => {
    if (!ts) return "";
    try {
      return new Intl.DateTimeFormat(getLocale(), {
        dateStyle: "short",
        timeStyle: "short",
      }).format(new Date(ts));
    } catch {
      return "";
    }
  };

  const handleRestore = async (session: Session) => {
    if (busyId) return;
    setBusyId(session.id);
    setError(null);
    try {
      await setSessionArchived(session.id, false);
      await loadTree();
      setItems((prev) => prev.filter((item) => item.id !== session.id));
      triggerHaptic("success");
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async () => {
    if (!confirmDelete || busyId) return;
    const target = confirmDelete;
    const nativeAgents = nativeDeleteKindsForNodes(
      [{ kind: "session", id: target.id }],
      items,
      [],
    );
    setBusyId(target.id);
    setError(null);
    try {
      const removeNative = nativeAgents.length > 0 && deleteNative;
      if (removeNative) {
        await deleteNode("session", target.id, { deleteNative: true });
      } else {
        await deleteNode("session", target.id);
      }
      setItems((prev) => prev.filter((item) => item.id !== target.id));
      setConfirmDelete(null);
      triggerHaptic("success");
    } catch (err) {
      triggerHaptic("error");
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <Backdrop onClose={onClose} zIndex={58}>
        <section
          className="m-action-sheet m-archive-sheet"
          role="dialog"
          aria-modal="true"
          aria-label={t("archive.title")}
          onClick={(e) => e.stopPropagation()}
        >
          <header className="m-action-sheet-head">
            <Icons.archive size={16} />
            <span className="m-action-sheet-title">{t("archive.title")}</span>
            <button
              type="button"
              className="vlx-btn m-inspector-close"
              aria-label={t("common.close")}
              onClick={onClose}
            >
              <Icons.close size={16} />
            </button>
          </header>

          {items.length > 0 && (
            <div className="m-search">
              <Icons.search size={14} />
              <input
                type="text"
                placeholder={t("archive.searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="m-search-clear"
                  title={t("tree.clearSearch")}
                  onClick={() => setQuery("")}
                >
                  <Icons.x size={13} />
                </button>
              )}
            </div>
          )}

          {error && <p className="m-confirm-error" role="alert">{error}</p>}

          <div className="m-archive-body">
            {loading ? (
              <div className="m-load-status" role="status">{t("common.loading")}</div>
            ) : items.length === 0 ? (
              <div className="m-nomatch">{t("archive.empty1")}</div>
            ) : filtered.length === 0 ? (
              <div className="m-nomatch">{t("mobile.noMatch")}</div>
            ) : (
              filtered.map((s) => {
                const mark = normalizeMark(s.mark);
                const projName = projectNames.get(s.projectId) ?? "";
                const timeText = formatTime(s.archivedAt);
                const meta = [projName, timeText].filter(Boolean).join(" · ");
                const rowBusy = busyId === s.id;
                return (
                  <div key={s.id} className="m-archive-row">
                    <span className="m-row-icon" aria-hidden="true">
                      <SessionKindIcon session={s} size={16} />
                    </span>
                    <div className="m-qs-main">
                      <span className="m-qs-name">
                        {mark ? `${mark} ${s.name}` : s.name}
                      </span>
                      {meta && <span className="m-qs-loc">{meta}</span>}
                    </div>
                    <button
                      type="button"
                      className="vlx-btn m-archive-btn"
                      disabled={Boolean(busyId)}
                      aria-label={`${t("archive.restoreShort")}: ${s.name}`}
                      onClick={() => void handleRestore(s)}
                    >
                      <Icons.undo size={14} />
                      <span>{rowBusy ? t("common.loading") : t("archive.restoreShort")}</span>
                    </button>
                    <button
                      type="button"
                      className="vlx-btn m-archive-del"
                      disabled={Boolean(busyId)}
                      aria-label={`${t("common.delete")}: ${s.name}`}
                      title={t("common.delete")}
                      onClick={() => {
                        setDeleteNative(deleteNativeDefault);
                        setConfirmDelete(s);
                      }}
                    >
                      <Icons.close size={14} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </Backdrop>

      {confirmDelete && (
        <Backdrop
          onClose={() => {
            if (!busyId) setConfirmDelete(null);
          }}
          zIndex={65}
          center={true}
        >
          <section
            className="m-confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-label={t("tree.deleteSessionTitle")}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="m-confirm-title">{t("tree.deleteSessionTitle")}</h3>
            <p className="m-confirm-body">{t("tree.deleteSessionBody", confirmDelete.name)}</p>
            {(() => {
              const nativeAgents = nativeDeleteKindsForNodes(
                [{ kind: "session", id: confirmDelete.id }],
                items,
                [],
              );
              if (nativeAgents.length === 0) return null;
              return (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    padding: "10px 12px",
                    marginBottom: 14,
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    background: "var(--bg-active)",
                  }}
                >
                  <label
                    htmlFor={nativeCheckboxId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: "var(--ui-fs-sm)",
                      fontWeight: 500,
                      color: "var(--text-primary)",
                    }}
                  >
                    <Checkbox
                      id={nativeCheckboxId}
                      checked={deleteNative}
                      disabled={Boolean(busyId)}
                      onCheckedChange={(checked) => setDeleteNative(checked === true)}
                    />
                    <span>{t("tree.deleteNativeOption", formatNativeDeleteAgents(nativeAgents))}</span>
                  </label>
                  <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)", lineHeight: 1.5, paddingLeft: 24 }}>
                    {t(nativeDeleteHintKey(nativeAgents))}
                  </div>
                </div>
              );
            })()}
            <div className="m-confirm-actions">
              <button
                type="button"
                className="vlx-btn"
                disabled={Boolean(busyId)}
                onClick={() => setConfirmDelete(null)}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="vlx-btn vlx-btn-primary m-btn-danger"
                disabled={Boolean(busyId)}
                onClick={() => void handlePermanentDelete()}
              >
                {t("common.delete")}
              </button>
            </div>
          </section>
        </Backdrop>
      )}
    </>
  );
}
