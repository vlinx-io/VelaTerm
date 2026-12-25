import { useEffect, useRef, useState } from "react";
import Icons from "../../components/Icons";
import { useT } from "../../i18n";
import { sessionSubtreeIds, useTermStore } from "../../store/termStore";

const CONFIRM_DELAY = 400;
const CONFIRM_TIMEOUT = 8000;

type Action = "archive" | "delete";

export function SessionActions({ id }: { id: string }) {
  const t = useT();
  const controls = useRef<HTMLSpanElement>(null);
  const [armed, setArmed] = useState<{ action: Action; targets: Set<string>; started: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Action | null>(null);
  const message = error && t(error === "archive" ? "tree.archiveFailed" : "tree.deleteFailed");
  useEffect(() => {
    if (!armed) return;
    const row = controls.current?.closest(".row");
    const cancel = () => setArmed(null);
    const leave = () => {
      controls.current?.querySelector<HTMLButtonElement>("button:focus")?.blur();
      cancel();
    };
    const outside = (event: PointerEvent) => {
      if (!controls.current?.contains(event.target as Node)) cancel();
    };
    const enable = setTimeout(() => setReady(true), CONFIRM_DELAY);
    const expire = setTimeout(cancel, CONFIRM_TIMEOUT);
    row?.addEventListener("mouseleave", leave);
    document.addEventListener("pointerdown", outside, true);
    return () => {
      clearTimeout(enable);
      clearTimeout(expire);
      row?.removeEventListener("mouseleave", leave);
      document.removeEventListener("pointerdown", outside, true);
    };
  }, [armed]);

  async function press(action: Action) {
    const store = useTermStore.getState();
    const targets = sessionSubtreeIds(store.sessions, id);
    const now = performance.now();
    // A flat row hides its descendants. Reconfirm if the scope changed while the question was open.
    if (!armed || armed.action !== action || now - armed.started >= CONFIRM_TIMEOUT ||
        targets.size !== armed.targets.size || [...targets].some((target) => !armed.targets.has(target))) {
      setError(null);
      setReady(false);
      setArmed({ action, targets, started: now });
      return;
    }
    if (!ready || now - armed.started < CONFIRM_DELAY || busy) return;
    setArmed(null);
    setBusy(true);
    try {
      if (action === "archive") await store.archiveSession(id);
      else await store.deleteNode("session", id);
    } catch {
      setError(action);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span ref={controls} className={"timeline-actions" + (armed || error ? " visible" : "")}
      onFocus={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") setArmed(null);
        if (e.repeat) e.preventDefault();
      }}
    >
      {message && <span role="alert" title={message} aria-label={message}>!</span>}
      {(["archive", "delete"] as const).map((action) => {
        if (armed && armed.action !== action) return null;
        const count = armed && armed.targets.size > 1 ? armed.targets.size : 0;
        const label = armed
          ? t(action === "archive" ? "tree.confirmArchive" : "tree.confirmDelete", count)
          : t(action === "archive" ? "tree.archiveSession" : "tree.deleteSession");
        const waiting = !!armed && !ready;
        return (
          <button key={action} type="button" className={"icon-btn sm " + action}
            aria-label={label} title={label}
            aria-disabled={busy || waiting}
            data-confirm={armed ? true : undefined}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              // WebKit's default mouse down blurs the button before click, cancelling confirmation.
              e.preventDefault();
              e.currentTarget.focus({ preventScroll: true });
            }}
            onBlur={() => { if (armed) setArmed(null); }}
            onClick={() => { if (!busy) void press(action); }}
          >
            {armed ? label : action === "archive" ? <Icons.archive size={14} /> : <Icons.trash size={14} />}
          </button>
        );
      })}
    </span>
  );
}
