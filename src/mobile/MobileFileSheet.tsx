//! Full-screen mobile file and document viewer sheet.
//!
//! Renders whenever `termStore` opens a non-`changes` `DocTab` (e.g., tapping a file in `FilesTab`
//! or tapping a local file citation `[foo.ts](file:///...)` inside an AI conversation).
//! Supports syntax-highlighted code/text with line numbers, word-wrap toggling, Markdown preview
//! vs. source switching, native image preview (`ImageDocView`), and HTML artifacts (`DocView`).

import { useEffect, useMemo, useState } from "react";
import { Backdrop } from "../components/Backdrop";
import Icons, { lookupIcon } from "../components/Icons";
import { useT } from "../i18n";
import { copyText, readFilePreview, readTextFile } from "../ipc/info";
import { DocView } from "../layout/CenterPane/doc/DocView";
import { ImageDocView } from "../layout/CenterPane/doc/ImageDocView";
import { MediaDocView } from "../layout/CenterPane/doc/MediaDocView";
import { SessionLinkDirectory } from "../layout/CenterPane/session/links";
import { Markdown } from "../layout/CenterPane/session/markdown";
import { fileIcon } from "../layout/RightPanel/fileIcons";
import { highlight } from "../layout/RightPanel/highlight";
import { baseName, detectFlavor, parentPath } from "../remote/serverPath";
import { useTermStore, type DocTab } from "../store/termStore";
import { useMobileBackClaim } from "./backStack";
import { triggerHaptic } from "./haptics";

type LoadResult =
  | { status: "loading" }
  | { status: "binary" }
  | { status: "error"; message: string }
  | { status: "ready"; content: string; truncated: boolean };

export function MobileFileSheet({ sessionId }: { sessionId: string | null }) {
  const activeFileTab = useTermStore((s) => {
    const tab = s.activeTabId ? s.docTabs?.[s.activeTabId] : undefined;
    if (!tab || tab.changes || tab.kind === "changes" || tab.kind === "diff") return null;
    return tab;
  });
  const closeTab = useTermStore((s) => s.closeTab);

  // Close stale open file tabs when switching to another session or returning to the list.
  useEffect(() => {
    const st = useTermStore.getState();
    const tab = st.activeTabId ? st.docTabs?.[st.activeTabId] : undefined;
    if (tab && !tab.changes && tab.kind !== "changes" && tab.kind !== "diff") {
      st.closeTab(tab.id);
    }
  }, [sessionId]);

  useMobileBackClaim(
    () => {
      if (!activeFileTab) return false;
      closeTab(activeFileTab.id);
      return true;
    },
    activeFileTab !== null,
  );

  if (!activeFileTab) return null;

  return (
    <Backdrop onClose={() => closeTab(activeFileTab.id)} zIndex={56}>
      <MobileFileSheetContent
        key={`${activeFileTab.id}:${activeFileTab.path}:${activeFileTab.reloadNonce}`}
        tab={activeFileTab}
        onClose={() => closeTab(activeFileTab.id)}
      />
    </Backdrop>
  );
}

function MobileFileSheetContent({
  tab,
  onClose,
}: {
  tab: DocTab;
  onClose: () => void;
}) {
  const t = useT();
  const isMarkdown = tab.kind === "plan" || tab.kind === "markdown" || /\.(md|mdx|markdown)$/i.test(tab.path);
  const [mdMode, setMdMode] = useState<"preview" | "source">("preview");
  const [wrapLines, setWrapLines] = useState(true);
  const [copiedKind, setCopiedKind] = useState<"content" | "path" | null>(null);
  const [fileLoad, setLoad] = useState<LoadResult>({ status: "loading" });
  const load: LoadResult = tab.plan ? { status: "ready", content: tab.plan.text, truncated: false } : fileLoad;

  const flavor = detectFlavor(tab.path);
  const fileName = tab.kind === "plan" ? tab.title : baseName(tab.path, flavor) || tab.path;
  const parentDir = tab.plan?.cwd ?? (tab.path ? parentPath(tab.path, flavor) || undefined : undefined);
  const { icon, color } = fileIcon(fileName, false, false);
  const FileIconCmp = lookupIcon(icon);

  useEffect(() => {
    if (tab.kind === "image" || tab.kind === "media" || tab.kind === "pdf" || tab.kind === "artifact" || !tab.path) return;
    let alive = true;
    setLoad({ status: "loading" });
    readTextFile(tab.path)
      .then((res) => {
        if (!alive) return;
        setLoad({ status: "ready", content: res.content, truncated: Boolean(res.truncated) });
      })
      .catch(async () => {
        try {
          const fallback = await readFilePreview(tab.path);
          if (!alive) return;
          if (fallback.binary) {
            setLoad({ status: "binary" });
          } else {
            setLoad({
              status: "ready",
              content: fallback.content,
              truncated: Boolean(fallback.truncated),
            });
          }
        } catch {
          if (alive) setLoad({ status: "error", message: t("panel.cantRead") });
        }
      });
    return () => {
      alive = false;
    };
  }, [tab.kind, tab.path, t]);

  const highlightedLines = useMemo(() => {
    if (load.status !== "ready" || (isMarkdown && mdMode === "preview")) return null;
    return load.content.split("\n");
  }, [isMarkdown, load, mdMode]);

  const handleCopy = async (text: string, kind: "content" | "path") => {
    try {
      await copyText(text);
      triggerHaptic("success");
      setCopiedKind(kind);
      window.setTimeout(() => {
        setCopiedKind((prev) => (prev === kind ? null : prev));
      }, 1600);
    } catch {
      triggerHaptic("error");
    }
  };

  return (
    <section
      className="m-file-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={fileName}
      onClick={(e) => e.stopPropagation()}
    >
      <header className="m-header m-file-header">
        <button type="button" className="m-back" onClick={onClose}>
          {t("mobile.back")}
        </button>
        <span className="m-row-icon" aria-hidden="true">
          <FileIconCmp size={16} style={{ color }} />
        </span>
        <div className="m-file-heading">
          <span className="m-title">{fileName}</span>
          {tab.path && <span className="m-file-subpath">{tab.path}</span>}
        </div>
        {tab.kind !== "image" && tab.kind !== "media" && tab.kind !== "pdf" && tab.kind !== "artifact" && load.status === "ready" && (
          <>
            {(!isMarkdown || mdMode === "source") && (
              <button
                type="button"
                className={wrapLines ? "vlx-btn m-header-icon on" : "vlx-btn m-header-icon"}
                aria-label={t("mobile.wordWrap")}
                aria-pressed={wrapLines}
                title={t("mobile.wordWrap")}
                onClick={() => {
                  triggerHaptic("selection");
                  setWrapLines((v) => !v);
                }}
              >
                <Icons.docLines size={15} />
              </button>
            )}
            <button
              type="button"
              className={copiedKind === "content" ? "vlx-btn m-header-icon on" : "vlx-btn m-header-icon"}
              aria-label={t("common.copy")}
              title={t("common.copy")}
              onClick={() => void handleCopy(load.content, "content")}
            >
              {copiedKind === "content" ? <Icons.check size={15} /> : <Icons.copy size={15} />}
            </button>
          </>
        )}
        {tab.path && (
          <button
            type="button"
            className={copiedKind === "path" ? "vlx-btn m-header-icon on" : "vlx-btn m-header-icon"}
            aria-label={t("mobile.copyPath")}
            title={t("mobile.copyPath")}
            onClick={() => void handleCopy(tab.path, "path")}
          >
            {copiedKind === "path" ? <Icons.check size={15} /> : <Icons.folder size={15} />}
          </button>
        )}
      </header>

      {isMarkdown && tab.kind !== "image" && tab.kind !== "media" && tab.kind !== "pdf" && tab.kind !== "artifact" && (
        <nav className="m-file-mode-bar" aria-label={fileName}>
          <button
            type="button"
            className={mdMode === "preview" ? "m-inspector-tab on" : "m-inspector-tab"}
            aria-pressed={mdMode === "preview"}
            onClick={() => {
              triggerHaptic("selection");
              setMdMode("preview");
            }}
          >
            <Icons.eye size={14} />
            <span>{t("artifact.preview")}</span>
          </button>
          <button
            type="button"
            className={mdMode === "source" ? "m-inspector-tab on" : "m-inspector-tab"}
            aria-pressed={mdMode === "source"}
            onClick={() => {
              triggerHaptic("selection");
              setMdMode("source");
            }}
          >
            <Icons.code size={14} />
            <span>{t("artifact.source")}</span>
          </button>
        </nav>
      )}

      <div className="m-file-body">
        {tab.kind === "image" ? (
          <ImageDocView tab={tab} hidden={false} />
        ) : tab.kind === "media" || tab.kind === "pdf" ? (
          <MediaDocView tab={tab} hidden={false} />
        ) : tab.kind === "artifact" ? (
          <DocView tab={tab} hidden={false} />
        ) : load.status === "loading" ? (
          <div className="m-load-status" role="status">
            {t("common.loading")}
          </div>
        ) : load.status === "binary" ? (
          <div className="m-load-status">{t("panel.binary")}</div>
        ) : load.status === "error" ? (
          <div className="m-load-error" role="alert">
            <p>{load.message}</p>
          </div>
        ) : isMarkdown && mdMode === "preview" ? (
          <div className="m-file-markdown sv-md">
            <SessionLinkDirectory.Provider value={parentDir}>
              <Markdown text={load.content} />
            </SessionLinkDirectory.Provider>
            {load.truncated && <p className="m-file-truncated">{t("panel.truncated")}</p>}
          </div>
        ) : (
          <div className={wrapLines ? "m-code-reader wrap" : "m-code-reader"}>
            <table className="m-code-table">
              <tbody>
                {(highlightedLines ?? []).map((line, idx) => (
                  <tr key={idx}>
                    <td className="m-code-ln" data-line={idx + 1} />
                    <td className="m-code-src">{line ? highlight(line) : "\n"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {load.truncated && <div className="m-file-truncated">{t("panel.truncated")}</div>}
          </div>
        )}
      </div>
    </section>
  );
}
