import { useEffect, useRef, useState } from "react";
import { useT } from "../../../i18n";
import { loadFileBlob } from "../../../ipc/info";
import { safeError } from "../../../ipc/diagnosticSafety";
import { useTermStore, type DocTab } from "../../../store/termStore";
import "./docTheme.css";

/** Read through the existing file transport, including authenticated remote connections. */
export function VideoDocView({ tab, hidden }: { tab: DocTab; hidden: boolean }) {
  const t = useT();
  const closeTab = useTermStore((s) => s.closeTab);
  const video = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setUrl(null);
    setError(null);
    setProgress(0);
    void loadFileBlob(tab.path, (received, total) => {
      if (!cancelled) setProgress(total > 0 ? Math.min(100, received / total * 100) : 0);
    }, () => cancelled).then((result) => {
      if (cancelled || !result) return;
      objectUrl = URL.createObjectURL(new Blob([result.blob], { type: "video/mp4" }));
      setUrl(objectUrl);
    }).catch((err: unknown) => {
      if (!cancelled) setError(safeError(err));
    });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [tab.path, tab.reloadNonce, retry]);

  useEffect(() => {
    if (hidden) video.current?.pause();
  }, [hidden]);

  return (
    <div className="docview" style={hidden ? { display: "none" } : undefined}>
      <div className="docview-head">
        <span className="title">{tab.title}</span>
        <span className="path" title={tab.path}>{tab.path}</span>
      </div>
      {error ? (
        <div className="docview-state" role="alert">
          <div>{error}</div>
          <div className="actions">
            <button className="vlx-btn" onClick={() => setRetry((n) => n + 1)}>{t("common.retry")}</button>
            <button className="vlx-btn" onClick={() => closeTab(tab.id)}>{t("doc.closeTab")}</button>
          </div>
        </div>
      ) : url ? (
        <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "#000" }}>
          <video ref={video} src={url} controls playsInline preload="metadata" aria-label={tab.title}
            style={{ width: "100%", height: "100%", objectFit: "contain" }}
            onError={() => setError(t("doc.videoDecodeFailed"))} />
        </div>
      ) : (
        <div className="docview-state">
          <div>{t("doc.loadingFile", tab.title)}</div>
          <progress max={100} value={progress} aria-label={t("doc.loadingFile", tab.title)} />
        </div>
      )}
    </div>
  );
}
