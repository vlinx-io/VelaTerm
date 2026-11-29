//! Application-exit confirmation, replacing the shells' native message dialog.
//!
//! Both desktop shells intercept a user-triggered exit and hand the decision here (see platform QuitCapability),
//! because a native dialog supports neither the "save workspace" checkbox nor translated copy. The handshake is:
//! shell fires the request → this component acknowledges immediately so the shell's watchdog stands down → the
//! user decides → the snapshot is written first, then the exit is approved.
//!
//! The checkbox answer is remembered as the next launch's default, but the workspace itself is saved only for the
//! exit the user actually ticked.

import { useEffect, useState } from "react";
import { useT } from "../i18n";
import { flushNow } from "../ipc/settingsSync";
import { platform } from "../platform";
import { useTermStore } from "../store/termStore";
import { cn } from "@/lib/utils";
import { Backdrop } from "./Backdrop";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";

/** Upper bound on the pre-exit settings flush; see the comment in `confirm`. */
const FLUSH_TIMEOUT_MS = 600;

export function QuitConfirmModal() {
  const t = useT();
  const saveWorkspaceOnQuit = useTermStore((s) => s.saveWorkspaceOnQuit);
  const setSaveWorkspaceOnQuit = useTermStore((s) => s.setSaveWorkspaceOnQuit);
  const saveWorkspaceSnapshot = useTermStore((s) => s.saveWorkspaceSnapshot);

  const [asking, setAsking] = useState(false);
  const [save, setSave] = useState(saveWorkspaceOnQuit);
  /** Remote windows live in this process, so the exit closes them as well. */
  const [remoteWindows, setRemoteWindows] = useState(0);
  /** Only the main window closes, VS Code-style; the application and its remote windows stay. */
  const [closeWindow, setCloseWindow] = useState(false);
  /** Set once the exit is approved, to keep the in-flight settings flush from being re-entered. */
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void platform.quit
      .onRequested((request) => {
        // Seed from the remembered preference each time, then acknowledge so the shell keeps waiting for us.
        setSave(useTermStore.getState().saveWorkspaceOnQuit);
        setRemoteWindows(request.remoteWindows);
        setCloseWindow(request.closeWindow);
        setAsking(true);
        void platform.quit.ack();
      })
      .then((fn) => {
        if (!fn) return;
        if (disposed) fn();
        else unlisten = fn;
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  if (!asking) return null;

  const cancel = () => {
    if (exiting) return; // The exit is already approved; a backdrop click must not cancel it half-way.
    setAsking(false);
    void platform.quit.cancel();
  };

  const confirm = async () => {
    if (exiting) return;
    setExiting(true);
    setSaveWorkspaceOnQuit(save);
    await flushNow(FLUSH_TIMEOUT_MS);
    if (save) saveWorkspaceSnapshot();
    setAsking(false);
    void platform.quit.confirm();
  };

  return (
    <Backdrop onClose={cancel}>
      <div
        role="alertdialog"
        aria-modal="true"
        className="flex w-[min(420px,calc(100vw-32px))] flex-col gap-4 rounded-lg border border-border bg-card p-5 text-card-foreground shadow-[var(--sh-shadow-md)] outline-none"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") cancel();
          if (e.key === "Enter") void confirm();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <div className="text-[14px] font-semibold leading-snug text-foreground">
            {t(closeWindow ? "quit.closeWindowTitle" : "quit.title")}
          </div>
          <div className="text-[12px] leading-relaxed text-muted-foreground">
            {t("quit.body")}
          </div>
          {!closeWindow && remoteWindows > 0 && (
            <div className="text-[12px] leading-relaxed text-muted-foreground">
              {t("quit.remoteWindows")}
            </div>
          )}
        </div>

        <label
          className={cn(
            "flex cursor-pointer items-start gap-2.5 rounded-md border p-3 transition-colors select-none",
            save
              ? "border-[var(--accent-line)] bg-[var(--accent-soft)]"
              : "border-border bg-muted/50 hover:bg-muted",
          )}
        >
          <Checkbox
            checked={save}
            onCheckedChange={(checked) => setSave(checked === true)}
            className="mt-0.5"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-[12.5px] font-medium text-foreground">
              {t("quit.saveWorkspace")}
            </span>
            <span className="text-[11.5px] leading-snug text-muted-foreground">
              {t("quit.saveWorkspaceHint")}
            </span>
          </span>
        </label>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={cancel}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            variant="default"
            autoFocus
            disabled={exiting}
            onClick={() => void confirm()}
          >
            {t(closeWindow ? "common.close" : "quit.confirm")}
          </Button>
        </div>
      </div>
    </Backdrop>
  );
}
