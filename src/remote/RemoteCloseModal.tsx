//! Localized, status-aware close confirmation modal for SSH and WSL remote windows.
//!
//! When the user clicks the native close button on an SSH or WSL remote window, the desktop host
//! prevents immediate closure and emits `vlx://remote-close-requested` to that window (armed with a
//! 5-second watchdog that falls back to a native dialog if the page is unresponsive). This modal:
//! 1. Immediately acknowledges via `vlx://remote-close-ack`.
//! 2. Inspects live remote session/agent activity (covering Antigravity, Claude, Codex, and all other
//!    agent and terminal sessions).
//! 3. Auto-keeps the remote service running without interruption when no session is active or the
//!    user previously chose "Always keep this host running in the background".
//! 4. Otherwise shows a localized dialog displaying active agent/session counts with Stop, Keep
//!    running, and Cancel choices.

import { useEffect, useRef, useState } from "react";
import { Backdrop } from "../components/Backdrop";
import { Button } from "../components/ui/button";
import { Checkbox } from "../components/ui/checkbox";
import { useT } from "../i18n";
import * as transport from "../ipc/transport";
import { useTermStore } from "../store/termStore";
import type { Session, SessionRuntime } from "../types";
import { cn } from "@/lib/utils";

export interface RemoteCloseRequest {
  windowLabel: string;
  host: string;
  session: string;
  transport: "ssh" | "wsl";
}

export interface RemoteActivitySummary {
  /** Non-terminal agent sessions currently running or actively working (Antigravity, Claude, Codex, etc.). */
  activeAgents: number;
  /** Plain terminal sessions currently running. */
  runningTerminals: number;
  /** Total running sessions (agents + terminals). */
  totalRunning: number;
}

const KEEP_PREF_PREFIX = "vlx-remote-close-keep:";

export function remoteCloseKeepPrefKey(transport: string, host: string): string {
  return `${KEEP_PREF_PREFIX}${transport}:${host}`;
}

export function loadRememberKeepRunning(transport: string, host: string): boolean {
  try {
    return localStorage.getItem(remoteCloseKeepPrefKey(transport, host)) === "1";
  } catch {
    return false;
  }
}

export function saveRememberKeepRunning(transport: string, host: string, remember: boolean): void {
  try {
    const key = remoteCloseKeepPrefKey(transport, host);
    if (remember) localStorage.setItem(key, "1");
    else localStorage.removeItem(key);
  } catch {
    /* Ignore unavailable localStorage. */
  }
}

function isSessionRunning(rt: SessionRuntime | undefined): boolean {
  if (!rt) return false;
  if (rt.status === "exited" || rt.status === "error") return false;
  // Backend `session://state` reports `alive` authoritatively. Restored historical chat sessions
  // carry `alive: false` with `agentState: "waiting"`, which must not be counted as active
  // processes. Fall back to local lifecycle status only before `alive` has been reported.
  if (typeof rt.alive === "boolean") return rt.alive;
  return rt.status === "running";
}

/** Count currently running agent and terminal sessions from the live store. */
export function summarizeRemoteActivity(): RemoteActivitySummary {
  const { sessions, ephemeralSessions, runtimes } = useTermStore.getState();
  let activeAgents = 0;
  let runningTerminals = 0;
  const seen = new Set<string>();
  const allSessions: readonly Session[] = ephemeralSessions
    ? [...sessions, ...Object.values(ephemeralSessions)]
    : sessions;
  for (const s of allSessions) {
    if (seen.has(s.id)) continue;
    seen.add(s.id);
    if (s.kind === "browser" || s.archivedAt) continue;
    if (!isSessionRunning(runtimes[s.id])) continue;
    if (s.kind === "terminal") {
      runningTerminals++;
    } else {
      activeAgents++;
    }
  }
  return {
    activeAgents,
    runningTerminals,
    totalRunning: activeAgents + runningTerminals,
  };
}

async function emitHostEvent(name: string, payload: Record<string, unknown>): Promise<void> {
  try {
    await transport.emitNative(name, payload);
  } catch {
    /* Native host event bus unavailable (e.g. plain browser). */
  }
}

export function RemoteCloseModal() {
  const t = useT();
  const [request, setRequest] = useState<RemoteCloseRequest | null>(null);
  const [summary, setSummary] = useState<RemoteActivitySummary>({
    activeAgents: 0,
    runningTerminals: 0,
    totalRunning: 0,
  });
  const [rememberKeep, setRememberKeep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const pendingRequestRef = useRef<RemoteCloseRequest | null>(null);

  useEffect(() => {
    if (!transport.isRemoteWindow) return;
    let unlisten: (() => void) | null = null;
    let disposed = false;
    // Scope to this window's own label so a close request targeting one remote window is never
    // intercepted and acknowledged by another open remote window.
    void transport.listenOwnWindow<RemoteCloseRequest>("vlx://remote-close-requested", (req) => {
      void emitHostEvent("vlx://remote-close-ack", { windowLabel: req.windowLabel });
      const activity = summarizeRemoteActivity();
      if (activity.totalRunning === 0 || loadRememberKeepRunning(req.transport, req.host)) {
        pendingRequestRef.current = null;
        void emitHostEvent("vlx://remote-close-reply", { windowLabel: req.windowLabel, action: "keep" });
        return;
      }
      pendingRequestRef.current = req;
      setSummary(activity);
      setRememberKeep(false);
      setSubmitting(false);
      setRequest(req);
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    });
    return () => {
      disposed = true;
      unlisten?.();
      // Release any pending host close lock if the modal unmounts before the user replies.
      const pending = pendingRequestRef.current;
      if (pending) {
        pendingRequestRef.current = null;
        void emitHostEvent("vlx://remote-close-reply", {
          windowLabel: pending.windowLabel,
          action: "cancel",
        });
      }
    };
  }, []);

  if (!request) return null;

  const reply = (action: "stop" | "keep" | "cancel") => {
    if (submitting) return;
    if (action === "keep" && rememberKeep) {
      saveRememberKeepRunning(request.transport, request.host, true);
    }
    pendingRequestRef.current = null;
    setSubmitting(action !== "cancel");
    setRequest(null);
    void emitHostEvent("vlx://remote-close-reply", { windowLabel: request.windowLabel, action });
  };

  return (
    <Backdrop onClose={() => reply("cancel")}>
      <div
        role="alertdialog"
        aria-modal="true"
        className="flex w-[min(440px,calc(100vw-32px))] flex-col gap-4 rounded-lg border border-border bg-card p-5 text-card-foreground shadow-[var(--sh-shadow-md)] outline-none"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            reply("cancel");
          } else if (
            e.key === "Enter" &&
            (!(e.target instanceof HTMLButtonElement) || e.target.getAttribute("role") === "checkbox")
          ) {
            e.preventDefault();
            reply("keep");
          }
        }}
      >
        <div className="flex flex-col gap-1.5">
          <div className="text-ui-lg font-semibold leading-snug text-foreground">
            {t("remoteClose.title", request.host)}
          </div>
          <div className="text-ui-sm font-medium text-foreground">
            {t("remoteClose.activeSummary", summary.activeAgents, summary.runningTerminals)}
          </div>
          <div className="text-ui-sm leading-relaxed text-muted-foreground">
            {t("remoteClose.body")}
          </div>
        </div>

        <label
          className={cn(
            "flex cursor-pointer items-start gap-2.5 rounded-md border p-3 transition-colors select-none",
            rememberKeep
              ? "border-[var(--accent-line)] bg-[var(--accent-soft)]"
              : "border-border bg-muted/50 hover:bg-muted",
          )}
        >
          <Checkbox
            checked={rememberKeep}
            onCheckedChange={(checked) => setRememberKeep(checked === true)}
            className="mt-0.5"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-ui font-medium text-foreground">
              {t("remoteClose.rememberKeep")}
            </span>
            <span className="text-ui-sm leading-snug text-muted-foreground">
              {t("remoteClose.rememberKeepHint")}
            </span>
          </span>
        </label>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={submitting} onClick={() => reply("cancel")}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={submitting}
            onClick={() => reply("stop")}
          >
            {t("remoteClose.stopServer")}
          </Button>
          <Button
            type="button"
            variant="default"
            autoFocus
            disabled={submitting}
            onClick={() => reply("keep")}
          >
            {t("remoteClose.keepRunning")}
          </Button>
        </div>
      </div>
    </Backdrop>
  );
}
