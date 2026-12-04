//! Shared conversation synchronization and background history indexing progress indicators.

import { fmtBytes } from "../../../format";
import { useT } from "../../../i18n";

export interface HistoryIndexingStats {
  indexedBytes?: number;
  sourceBytes?: number;
  knownRows?: number;
}

/** Shows initial/reconnect synchronization progress with phase, elapsed time, and retry countdown. */
export function ConversationSyncStatus({
  state,
  phase,
  elapsedSec,
  retryInSec,
  onRetry,
}: {
  state: "loading" | "failed";
  phase: "connecting" | "syncing";
  elapsedSec: number;
  retryInSec: number | null;
  onRetry: () => void;
}) {
  const t = useT();
  if (state === "failed") {
    return (
      <div className="sv-sync-state sv-sync-failed" role="status" aria-live="polite">
        <span className="sv-sync-label">{t("chat.sync.failed")}</span>
        {retryInSec !== null && retryInSec > 0 && (
          <span className="sv-sync-meta">{t("chat.sync.retryingIn", retryInSec)}</span>
        )}
        <button className="vlx-btn" onClick={onRetry}>{t("common.retry")}</button>
      </div>
    );
  }

  const label = phase === "connecting" ? t("chat.sync.connecting") : t("chat.sync.loading");
  return (
    <div className="sv-sync-state sv-sync-progress" role="status" aria-live="polite">
      <div className="sv-sync-progress-head">
        <span className="sv-sync-spinner" aria-hidden="true" />
        <span className="sv-sync-label">{label}</span>
        {elapsedSec >= 2 && (
          <span className="sv-sync-meta">
            {elapsedSec}s{elapsedSec >= 6 ? ` · ${t("chat.sync.slow")}` : ""}
          </span>
        )}
      </div>
      <div className="sv-sync-bar sv-sync-bar-indeterminate" aria-hidden="true">
        <div className="sv-sync-bar-fill" />
      </div>
    </div>
  );
}

/** Shows real byte-level indexing progress when the backend reports `sourceBytes > 0`. */
export function HistoryIndexingProgress({
  indexedBytes,
  sourceBytes,
}: HistoryIndexingStats) {
  const t = useT();
  if (sourceBytes && sourceBytes > 0) {
    const clamped = Math.min(sourceBytes, Math.max(0, indexedBytes ?? 0));
    // Cap at 99% while coverage is still partial so 100% never appears before the index settles.
    const pct = Math.min(99, Math.max(0, Math.round((clamped / sourceBytes) * 100)));
    return (
      <div className="sv-sync-state sv-sync-progress" role="status" aria-live="polite">
        <div className="sv-sync-progress-head">
          <span className="sv-sync-spinner" aria-hidden="true" />
          <span className="sv-sync-label">{t("chat.history.indexing")}</span>
          <span className="sv-sync-meta">
            {pct}% · {fmtBytes(clamped)} / {fmtBytes(sourceBytes)}
          </span>
        </div>
        <div
          className="sv-sync-bar"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="sv-sync-bar-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  }

  return (
    <div className="sv-sync-state sv-loading-hint" role="status">
      {t("chat.history.indexing")}
    </div>
  );
}
