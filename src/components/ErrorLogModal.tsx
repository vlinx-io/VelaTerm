//! Error-log panel behind a hidden debugging entry point. The red "request failed" banner that once interrupted
//! users now records failures without disruption. transport still captures them centrally in reqLog's 100-entry
//! ring buffer; this panel only displays them on demand for field diagnosis. WKWebView has no console, making this
//! the only on-site record.
//!
//! Open with Cmd+Option+E on macOS or Ctrl+Alt+E on Windows/Linux. Controlled by errorLogOpen in the store
//! and mounted at the App root like other modals.

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useT } from "../i18n";
import {
  clearRequestErrors,
  getRequestErrors,
  onRequestError,
  type RequestErrorEntry,
} from "../ipc/reqLog";
import { useTermStore } from "../store/termStore";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Table, TableBody, TableCell, TableRow } from "./ui/table";

/** Convert a millisecond timestamp to local HH:mm:ss. */
function fmtTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function ErrorLogModal() {
  const t = useT();
  const open = useTermStore((s) => s.errorLogOpen);
  const setOpen = useTermStore((s) => s.setErrorLogOpen);
  const [entries, setEntries] = useState<RequestErrorEntry[]>([]);
  const [copied, setCopied] = useState(false);

  // On open, load existing entries and subscribe to new ones for live updates; unsubscribe when the panel closes.
  useEffect(() => {
    if (!open) return;
    setEntries(getRequestErrors());
    const off = onRequestError(() => setEntries(getRequestErrors()));
    return off;
  }, [open]);

  const copyAll = () => {
    const text = entries
      .map((e) => `${fmtTime(e.ts)}  ${e.cmd}: ${e.message}`)
      .join("\n");
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      },
      () => {},
    );
  };

  const clear = () => {
    clearRequestErrors();
    setEntries([]);
  };

  const hasEntries = entries.length > 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[80vh] max-w-[min(660px,92vw)] flex-col gap-0 overflow-hidden p-0" showCloseButton={false}>
        <DialogHeader className="flex-row items-center gap-2.5 border-b border-border px-4 py-3">
          <DialogTitle className="flex items-center gap-2">
            <span>{t("errlog.title")}</span>
            <Badge variant="secondary" className="font-[family-name:var(--font-mono)]">
              {entries.length}
            </Badge>
          </DialogTitle>
          <div className="flex-1" />
          <Button type="button" variant="outline" size="sm" onClick={copyAll} disabled={!hasEntries}>
            {copied ? <Check className="size-3.5" /> : t("errlog.copyAll")}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={clear} disabled={!hasEntries}>
            {t("errlog.clear")}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
            {t("errlog.close")}
          </Button>
        </DialogHeader>

        <div className="overflow-auto">
          {!hasEntries ? (
            <div className="px-4 py-11 text-center text-[12.5px] text-muted-foreground">
              {t("errlog.empty")}
            </div>
          ) : (
            <Table className="font-[family-name:var(--font-mono)] text-[12px]">
              <TableBody>
                {entries.map((e, i) => (
                  <TableRow key={`${e.ts}-${i}`}>
                    <TableCell className="whitespace-nowrap py-1.5 text-muted-foreground">
                      {fmtTime(e.ts)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-1.5 text-primary">
                      {e.cmd}
                    </TableCell>
                    <TableCell className="break-words py-1.5 text-destructive">
                      {e.message}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
