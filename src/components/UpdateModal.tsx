//! Update details dialog with release notes, download progress, and update/later/skip actions.
//!
//! Automatic checks only light up UpdateSeg in the status bar; the dialog opens when the user
//! clicks it. A manual "Check for Updates" action opens it directly. Closing during download is
//! harmless because ipc/updater.ts owns progress and continues in the background status segment.
//!
//! Release notes are selected Markdown changelog sections since the installed version. `marked`
//! tokenizes them and each token maps to a React element without dangerouslySetInnerHTML, ensuring
//! even a compromised update endpoint cannot execute supplied HTML.

import { type Token, type Tokens } from "marked";
import { md } from "../markdownEngine";
import type { ReactNode } from "react";

import { getLocale, useT } from "../i18n";
import {
  closeUpdateModal,
  downloadPageUrl,
  dismissUpdate,
  restartApp,
  startInstall,
  useUpdateState,
} from "../ipc/updater";
import { platform } from "../platform";
import { useTermStore } from "../store/termStore";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Progress } from "./ui/progress";
import { Separator } from "./ui/separator";

/** On Windows the plugin exits after download so NSIS can take over; warn the user beforehand. */
const isWindows = () => /Win/i.test(navigator.userAgent);

// ── Markdown -> React (a controlled subset sufficient for changelogs) ─────────

function renderInline(tokens: Token[] | undefined, kp: string): ReactNode[] {
  if (!tokens) return [];
  return tokens.map((tk, i): ReactNode => {
    const key = `${kp}.${i}`;
    switch (tk.type) {
      case "text": {
        const sub = (tk as Tokens.Text).tokens;
        return sub ? <span key={key}>{renderInline(sub, key)}</span> : (tk as Tokens.Text).text;
      }
      case "escape":
        return (tk as Tokens.Escape).text;
      case "strong":
        return (
          <strong key={key} style={{ fontWeight: 600, color: "var(--text-primary)" }}>
            {renderInline((tk as Tokens.Strong).tokens, key)}
          </strong>
        );
      case "em":
        return <em key={key}>{renderInline((tk as Tokens.Em).tokens, key)}</em>;
      case "del":
        return <del key={key}>{renderInline((tk as Tokens.Del).tokens, key)}</del>;
      case "codespan":
        return (
          <code
            key={key}
            style={{
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "0.92em",
              padding: "1px 4px",
              borderRadius: 3,
              background: "var(--bg-elevated)",
            }}
          >
            {(tk as Tokens.Codespan).text}
          </code>
        );
      case "link": {
        const href = (tk as Tokens.Link).href;
        return (
          <a
            key={key}
            href={href}
            onClick={(e) => {
              // Open links in the system browser instead of navigating the WebView.
              e.preventDefault();
              void platform.opener.openExternal(href).catch(() => {});
            }}
            style={{ color: "var(--accent)", cursor: "pointer" }}
          >
            {renderInline((tk as Tokens.Link).tokens, key)}
          </a>
        );
      }
      case "br":
        return <br key={key} />;
      case "html":
        // Discard HTML outright; release notes must never execute it.
        return null;
      default: {
        const txt = (tk as { text?: string }).text;
        return txt ?? null;
      }
    }
  });
}

function renderBlocks(tokens: Token[] | undefined, kp: string): ReactNode[] {
  if (!tokens) return [];
  const out: ReactNode[] = [];
  tokens.forEach((tk, i) => {
    const key = `${kp}.${i}`;
    switch (tk.type) {
      case "heading": {
        const h = tk as Tokens.Heading;
        // Render version headings (##) as titles and deeper headings such as `### Fixed` as group labels.
        const isVersion = h.depth <= 2;
        out.push(
          <div
            key={key}
            style={
              isVersion
                ? {
                    fontSize: "var(--ui-fs)",
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    margin: "18px 0 8px",
                  }
                : {
                    fontSize: "var(--ui-fs-xs)",
                    fontWeight: 600,
                    letterSpacing: 0.6,
                    textTransform: "uppercase",
                    color: "var(--text-dim)",
                    margin: "14px 0 6px",
                  }
            }
          >
            {renderInline(h.tokens, key)}
          </div>,
        );
        break;
      }
      case "paragraph":
        out.push(
          <p key={key} style={{ margin: "0 0 8px" }}>
            {renderInline((tk as Tokens.Paragraph).tokens, key)}
          </p>,
        );
        break;
      case "text": {
        const sub = (tk as Tokens.Text).tokens;
        out.push(
          <span key={key}>{sub ? renderInline(sub, key) : (tk as Tokens.Text).text}</span>,
        );
        break;
      }
      case "list": {
        const list = tk as Tokens.List;
        const items = list.items.map((item, j) => (
          <li key={`${key}.${j}`} style={{ margin: "0 0 6px" }}>
            {renderBlocks(item.tokens, `${key}.${j}`)}
          </li>
        ));
        out.push(
          list.ordered ? (
            <ol key={key} style={{ margin: "0 0 8px", paddingLeft: 20 }}>
              {items}
            </ol>
          ) : (
            <ul key={key} style={{ margin: "0 0 8px", paddingLeft: 20 }}>
              {items}
            </ul>
          ),
        );
        break;
      }
      case "code":
        out.push(
          <pre
            key={key}
            style={{
              margin: "0 0 8px",
              padding: 8,
              borderRadius: 6,
              overflowX: "auto",
              background: "var(--bg-elevated)",
              fontFamily: "var(--font-mono, monospace)",
              fontSize: "var(--ui-fs-sm)",
            }}
          >
            {(tk as Tokens.Code).text}
          </pre>,
        );
        break;
      case "blockquote":
        out.push(
          <blockquote
            key={key}
            style={{
              margin: "0 0 8px",
              paddingLeft: 10,
              borderLeft: "2px solid var(--border)",
              color: "var(--text-dim)",
            }}
          >
            {renderBlocks((tk as Tokens.Blockquote).tokens, key)}
          </blockquote>,
        );
        break;
      case "hr":
        out.push(
          <hr
            key={key}
            style={{ border: 0, borderTop: "1px solid var(--border)", margin: "14px 0" }}
          />,
        );
        break;
      case "space":
      case "html":
        break;
      default: {
        const sub = (tk as { tokens?: Token[] }).tokens;
        if (sub) out.push(<div key={key}>{renderBlocks(sub, key)}</div>);
        break;
      }
    }
  });
  return out;
}

function ReleaseNotes({ markdown }: { markdown: string }) {
  const t = useT();
  if (!markdown.trim()) {
    return (
      <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-dim)", fontStyle: "italic" }}>
        {t("updater.noNotes")}
      </div>
    );
  }
  return <>{renderBlocks(md.lexer(markdown), "n")}</>;
}

// ── Dialog ────────────────────────────────────────────────────────────────

export function UpdateModal() {
  const t = useT();
  const { prompt, stage, modalOpen } = useUpdateState();
  const setShareOpen = useTermStore((s) => s.setShareOpen);
  if (!prompt || !modalOpen) return null;

  const busy = stage.kind === "downloading" || stage.kind === "installing";
  const win = isWindows();
  // A portable Windows copy is updated by downloading the new zip; it never runs the installer.
  const manualOnly = !!prompt.update.manualOnly;
  // useT subscribes to the locale store, so changing language rerenders with the matching changelog.
  const releaseNotes = prompt.localizedNotes[getLocale()] ?? prompt.notes;

  return (
    <Dialog open={modalOpen} onOpenChange={(next) => { if (!next) closeUpdateModal(); }}>
      <DialogContent className="max-w-[min(560px,92vw)]" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("updater.available")}</DialogTitle>
          <DialogDescription>
            {t("updater.versionLine", prompt.version, prompt.currentVersion)}
          </DialogDescription>
        </DialogHeader>

        <Separator />

        <div className="max-h-[320px] overflow-y-auto pr-3 text-ui leading-relaxed text-muted-foreground">
          <ReleaseNotes markdown={releaseNotes} />
        </div>

        <Separator />

        <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[var(--accent-line)] bg-[var(--accent-soft)] px-3 py-2.5">
          <div className="flex-1 basis-[280px] text-ui-sm leading-relaxed text-foreground">
            {t("share.subtitle")}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              closeUpdateModal();
              setShareOpen(true);
            }}
            className="ml-auto border-primary/60 text-primary hover:bg-primary/10"
          >
            {t("share.title")}
          </Button>
        </div>

        {stage.kind === "available" && win && (
          <div className="text-ui-sm text-muted-foreground">
            {manualOnly ? t("updater.portableNotice") : t("updater.windowsNotice")}
          </div>
        )}
        {stage.kind === "downloading" && (
          <DownloadProgress received={stage.received} total={stage.total} />
        )}
        {stage.kind === "installing" && (
          <div className="text-ui-sm text-muted-foreground">
            {win ? t("updater.installingWindows") : t("updater.installing")}
          </div>
        )}
        {stage.kind === "ready" && (
          <div className="text-ui-sm text-muted-foreground">
            {t("updater.installed")}
          </div>
        )}
        {stage.kind === "error" && (
          <Alert variant="warning" className="py-2 text-ui-sm">
            {t("updater.downloadFailed", stage.detail)}
          </Alert>
        )}

        <DialogFooter className="w-full">
          {stage.kind === "available" && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => dismissUpdate({ skip: true })}
              title={t("updater.skipVersionHint")}
              className="mr-auto"
            >
              {t("updater.skipVersion")}
            </Button>
          )}
          {stage.kind === "error" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void platform.opener.openExternal(downloadPageUrl()).catch(() => {});
              }}
              title={t("updater.downloadManuallyHint")}
              className="mr-auto"
            >
              {t("updater.downloadManually")}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={closeUpdateModal}
            title={busy ? t("updater.hideHint") : undefined}
          >
            {busy ? t("updater.hide") : t("updater.later")}
          </Button>
          {manualOnly && stage.kind === "available" && (
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => {
                void platform.opener.openExternal(downloadPageUrl()).catch(() => {});
              }}
              title={t("updater.downloadManuallyHint")}
            >
              {t("updater.downloadManually")}
            </Button>
          )}
          {!manualOnly && (stage.kind === "available" || stage.kind === "error") && (
            <Button type="button" variant="default" size="sm" onClick={() => void startInstall()}>
              {stage.kind === "error" ? t("updater.retry") : t("updater.updateNow")}
            </Button>
          )}
          {stage.kind === "ready" && (
            <Button type="button" variant="default" size="sm" onClick={() => void restartApp()}>
              {t("updater.restartNow")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Download progress; without Content-Length, fall back to an indeterminate downloaded-MB label. */
function DownloadProgress({ received, total }: { received: number; total: number }) {
  const t = useT();
  const pct = total > 0 ? Math.min(100, Math.round((received / total) * 100)) : 0;
  const mb = (n: number) => (n / 1024 / 1024).toFixed(1);
  return (
    <div className="flex flex-col gap-1.5">
      <Progress
        value={total > 0 ? pct : 100}
        indicatorClassName={total > 0 ? undefined : "opacity-40 animate-pulse"}
      />
      <div className="text-ui-sm text-muted-foreground">
        {total > 0
          ? t("updater.downloadingPct", pct)
          : t("updater.downloadingBytes", mb(received))}
      </div>
    </div>
  );
}
