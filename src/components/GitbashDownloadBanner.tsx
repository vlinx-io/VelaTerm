//! Full Git Bash download-progress banner, used only on Windows. It listens for backend `gitbash://download*`
//! events, shows download/extraction progress in the lower-right, and sends a system notification on success or
//! failure. App mounts exactly one global instance.

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useT } from "../i18n";
import {
  onGitbashDownload,
  onGitbashDownloadDone,
  onGitbashDownloadError,
} from "../ipc/events";
import { notify } from "../notify";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";

type State =
  | { kind: "idle" }
  | { kind: "downloading"; received: number; total: number }
  | { kind: "extracting" }
  | { kind: "error"; msg: string };

/** Convert bytes to a human-readable MB value. */
function mb(n: number): string {
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}

export function GitbashDownloadBanner() {
  const tt = useT();
  const [state, setState] = useState<State>({ kind: "idle" });

  useEffect(() => {
    const subs = [
      onGitbashDownload((p) => {
        if (p.phase === "extract") {
          setState({ kind: "extracting" });
        } else {
          setState({
            kind: "downloading",
            received: p.received ?? 0,
            total: p.total ?? 0,
          });
        }
      }),
      onGitbashDownloadDone(() => {
        setState({ kind: "idle" });
        void notify(null, tt("gitbash.title"), tt("gitbash.done"));
      }),
      onGitbashDownloadError((msg) => {
        setState({ kind: "error", msg });
        void notify(null, tt("gitbash.title"), tt("gitbash.failed"));
      }),
    ];
    return () => {
      subs.forEach((s) => void s.then((fn) => fn()));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state.kind === "idle") return null;

  const pct =
    state.kind === "downloading" && state.total > 0
      ? Math.floor((state.received / state.total) * 100)
      : null;

  let text: string;
  if (state.kind === "downloading") {
    text =
      pct != null
        ? `${tt("gitbash.downloading")} ${pct}% (${mb(state.received)}/${mb(state.total)})`
        : `${tt("gitbash.downloading")} ${mb(state.received)}`;
  } else if (state.kind === "extracting") {
    text = tt("gitbash.extracting");
  } else {
    text = `${tt("gitbash.failed")}: ${state.msg}`;
  }

  return (
    <Alert
      variant={state.kind === "error" ? "destructive" : "default"}
      className="fixed bottom-9 right-4 z-[1000] w-auto max-w-[360px] flex-col gap-2 shadow-[var(--sh-shadow-md)]"
    >
      <div className="flex w-full items-center gap-2">
        <span className="flex-1 truncate text-[12px]">{text}</span>
        {state.kind === "error" && (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={() => setState({ kind: "idle" })}
            aria-label="dismiss"
          >
            <X className="size-3.5" />
          </Button>
        )}
      </div>
      {state.kind !== "error" && (
        <Progress
          value={pct ?? 100}
          indicatorClassName={state.kind === "extracting" ? "animate-pulse" : undefined}
        />
      )}
    </Alert>
  );
}
