//! In-tab video, audio, and PDF viewer backed by short-lived per-file grants with HTTP Range support.
//!
//! Explicit refresh via `reloadNonce` (such as running `vopen` again after re-rendering a video or PDF)
//! issues a fresh grant and reloads the viewer immediately. While the tab is active, a two-second mtime
//! poll detects external changes and offers a Reload / Ignore banner without interrupting playback or
//! reading automatically. Media and PDF tabs are read-only and never become dirty.

import { useCallback, useEffect, useRef, useState } from "react";
import Icons from "../../../components/Icons";
import { t as tt, useT } from "../../../i18n";
import { safeError } from "../../../ipc/diagnosticSafety";
import { statFile } from "../../../ipc/info";
import { mediaGrant, mediaRenew, mediaRevoke, mediaUrl, type MediaGrant } from "../../../ipc/media";
import { env, platform } from "../../../platform";
import { mediaKindOf } from "../../../store/docTab";
import { useTermStore, type DocTab } from "../../../store/termStore";
import "./docTheme.css";

/** External-change polling interval, matching DocView and ImageDocView. */
const POLL_MS = 2000;

/** Lease renewal interval for open media tabs (server lease is 180s). */
const RENEW_MS = 60_000;

/** Format byte counts for header metadata. */
function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/** Format duration in seconds as `m:ss` or `h:mm:ss`. */
export function fmtDuration(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (v: number) => String(v).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function MediaDocView({ tab, hidden }: { tab: DocTab; hidden: boolean }) {
  const t = useT();
  const closeTab = useTermStore((s) => s.closeTab);
  const viewerMode: "video" | "audio" | "pdf" =
    tab.kind === "pdf" ? "pdf" : (mediaKindOf(tab.path) ?? "video");
  const canOpenExternal = env.isTauri || env.isElectron;

  const [grant, setGrant] = useState<MediaGrant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [externalMtime, setExternalMtime] = useState<number | null>(null);
  const [playNonce, setPlayNonce] = useState(0);

  /** Generation guard cancelling stale async grant responses on reload or unmount. */
  const epochRef = useRef(0);
  /** Active grant ID kept for lease renewal and cleanup. */
  const grantIdRef = useRef<string | null>(null);
  /** Baseline disk mtime; null after load failure so polling leaves recovery to Retry. */
  const baselineMtimeRef = useRef<number | null>(null);
  /** Disk mtime ignored by the user; suppresses repeated banners for the same version. */
  const ignoredMtimeRef = useRef<number | null>(null);
  /** Media element ref for releasing decoder resources cleanly on unmount. */
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);

  const releaseGrant = useCallback(() => {
    const id = grantIdRef.current;
    grantIdRef.current = null;
    if (id) void mediaRevoke(id).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    const epoch = ++epochRef.current;
    const cancelled = () => epochRef.current !== epoch;
    setLoading(true);
    setError(null);
    setOpenError(null);
    setDims(null);
    setDuration(null);
    releaseGrant();
    try {
      const next = await mediaGrant(tab.path);
      if (cancelled()) {
        void mediaRevoke(next.grantId).catch(() => {});
        return;
      }
      grantIdRef.current = next.grantId;
      baselineMtimeRef.current = next.mtimeMs;
      ignoredMtimeRef.current = null;
      setExternalMtime(null);
      setGrant(next);
      setPlayNonce((n) => n + 1);
    } catch (e) {
      if (cancelled()) return;
      console.warn("[media] failed to issue media grant", safeError(e));
      baselineMtimeRef.current = null;
      setGrant(null);
      setError(tt("doc.mediaLoadFailed"));
    } finally {
      if (!cancelled()) setLoading(false);
    }
  }, [tab.path, releaseGrant]);

  // Initial load and unmount cleanup.
  useEffect(() => {
    void load();
    return () => {
      epochRef.current++;
      const el = mediaRef.current;
      if (el) {
        el.pause();
        el.removeAttribute("src");
        el.load();
      }
      releaseGrant();
    };
  }, [load, releaseGrant]);

  // Keep the media grant alive while this tab stays open; re-issue if the host slept past the lease.
  useEffect(() => {
    if (!grant) return;
    let disposed = false;
    const id = grant.grantId;
    const timer = setInterval(() => {
      void mediaRenew(id)
        .then((ok) => {
          if (!ok && !disposed && grantIdRef.current === id) {
            void load();
          }
        })
        .catch(() => {});
    }, RENEW_MS);
    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, [grant, load]);

  // Explicit refresh via repeated `vopen` or the tab refresh action.
  const lastReloadNonceRef = useRef(tab.reloadNonce);
  useEffect(() => {
    if (tab.reloadNonce === lastReloadNonceRef.current) return;
    lastReloadNonceRef.current = tab.reloadNonce;
    void load();
  }, [tab.reloadNonce, load]);

  // Poll mtime while active to notify when the file is re-rendered or replaced externally.
  useEffect(() => {
    if (hidden || loading) return;
    let stopped = false;
    const check = async () => {
      try {
        const st = await statFile(tab.path);
        if (stopped) return;
        const baseline = baselineMtimeRef.current;
        if (baseline == null || st.mtimeMs === baseline) return;
        if (st.mtimeMs === ignoredMtimeRef.current) return;
        setExternalMtime(st.mtimeMs);
      } catch {
        /* Keep polling after temporary stat failures or in-progress writes. */
      }
    };
    void check();
    const timer = setInterval(() => void check(), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [hidden, loading, tab.path]);

  const openWithDefaultApp = useCallback(() => {
    setOpenError(null);
    void platform.opener.openPath(tab.path).catch((e: unknown) => {
      console.warn("[media] failed to open with default app", safeError(e));
      setOpenError(tt("chat.openWithDefaultAppFailed"));
    });
  }, [tab.path]);

  const src = grant ? mediaUrl(grant, playNonce) : null;
  const formattedDuration = duration != null ? fmtDuration(duration) : null;
  const metaParts: string[] = [];
  if (dims) metaParts.push(`${dims.w}×${dims.h}`);
  if (formattedDuration) metaParts.push(formattedDuration);
  if (grant) metaParts.push(fmtBytes(grant.size));

  return (
    <div className="docview" style={hidden ? { display: "none" } : undefined}>
      <div className="docview-head">
        <span className="title">{tab.title}</span>
        <span className="path" title={tab.path}>
          {tab.path}
        </span>
        {metaParts.length > 0 && !error && (
          <span className="docview-imgmeta">{metaParts.join(" · ")}</span>
        )}
        {canOpenExternal && (
          <button
            type="button"
            className="docview-save"
            onClick={openWithDefaultApp}
            title={t("chat.openWithDefaultApp")}
          >
            <Icons.external size={14} />
            <span>{t("chat.openWithDefaultApp")}</span>
          </button>
        )}
      </div>

      {openError && (
        <div className="docview-banner" role="alert">
          <span style={{ flex: 1, color: "var(--red)" }}>{openError}</span>
          <button type="button" onClick={() => setOpenError(null)}>
            {t("common.close")}
          </button>
        </div>
      )}

      {externalMtime != null && (
        <div className="docview-banner">
          <span style={{ flex: 1 }}>{t("doc.externalChangedClean")}</span>
          <button type="button" onClick={() => void load()}>
            {t("doc.reload")}
          </button>
          <button
            type="button"
            onClick={() => {
              ignoredMtimeRef.current = externalMtime;
              setExternalMtime(null);
            }}
          >
            {t("doc.ignore")}
          </button>
        </div>
      )}

      {loading && !src && (
        <div className="docview-state">
          <div>{t("doc.loadingFile", tab.title)}</div>
        </div>
      )}

      {!loading && error && (
        <div className="docview-state">
          <div style={{ color: "var(--red)" }}>{error}</div>
          <div className="actions">
            <button type="button" className="vlx-btn" onClick={() => void load()}>
              {t("common.retry")}
            </button>
            {canOpenExternal && (
              <button type="button" className="vlx-btn" onClick={openWithDefaultApp}>
                {t("chat.openWithDefaultApp")}
              </button>
            )}
            <button type="button" className="vlx-btn" onClick={() => closeTab(tab.id)}>
              {t("doc.closeTab")}
            </button>
          </div>
        </div>
      )}

      {!error && src && (
        viewerMode === "pdf" ? (
          <iframe
            key={`${grant?.grantId ?? ""}-${playNonce}`}
            className="docview-pdf"
            src={src}
            title={tab.title}
          />
        ) : (
        <div className="docview-mediabody">
          {viewerMode === "video" ? (
            <video
              key={`${grant?.grantId ?? ""}-${playNonce}`}
              ref={(el) => {
                mediaRef.current = el;
              }}
              className="docview-video"
              src={src}
              controls
              playsInline
              preload="metadata"
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth > 0 && v.videoHeight > 0) {
                  setDims({ w: v.videoWidth, h: v.videoHeight });
                }
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  setDuration(v.duration);
                }
              }}
              onError={() => setError(tt("doc.mediaPlaybackFailed"))}
            />
          ) : (
            <div className="docview-audio-card">
              <span className="docview-audio-icon" aria-hidden="true">
                <Icons.music size={32} />
              </span>
              <div className="docview-audio-title" title={tab.title}>
                {tab.title}
              </div>
              {metaParts.length > 0 && (
                <div className="docview-audio-meta">{metaParts.join(" · ")}</div>
              )}
              <audio
                key={`${grant?.grantId ?? ""}-${playNonce}`}
                ref={(el) => {
                  mediaRef.current = el;
                }}
                className="docview-audio"
                src={src}
                controls
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const a = e.currentTarget;
                  if (Number.isFinite(a.duration) && a.duration > 0) {
                    setDuration(a.duration);
                  }
                }}
                onError={() => setError(tt("doc.mediaPlaybackFailed"))}
              />
            </div>
          )}
        </div>
        )
      )}
    </div>
  );
}
