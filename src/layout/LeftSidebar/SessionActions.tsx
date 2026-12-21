import { useEffect, useState } from "react";
import Icons from "../../components/Icons";
import { useT } from "../../i18n";
import { sessionSubtreeIds, useTermStore } from "../../store/termStore";

type Action = "archive" | "delete";

export function SessionActions({ id }: { id: string }) {
  const t = useT();
  const [armed, setArmed] = useState<{ action: Action; targets: Set<string>; started: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!armed) return;
    const enable = setTimeout(() => setReady(true), 1500);
    const expire = setTimeout(() => setArmed(null), 8000);
    return () => { clearTimeout(enable); clearTimeout(expire); };
  }, [armed]);

  async function press(action: Action) {
    const store = useTermStore.getState();
    const targets = sessionSubtreeIds(store.sessions, id);
    const now = performance.now();
    // A flat row hides its descendants. Reconfirm if the scope changed while the question was open.
    if (!armed || armed.action !== action || now - armed.started >= 8000 ||
        targets.size !== armed.targets.size || [...targets].some((target) => !armed.targets.has(target))) {
      setError("");
      setReady(false);
      setArmed({ action, targets, started: now });
      return;
    }
    if (!ready || now - armed.started < 1500 || busy) return;
    setArmed(null);
    setBusy(true);
    try {
      if (action === "archive") await store.archiveSession(id);
      else await store.deleteNode("session", id);
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className={"timeline-actions" + (armed || error ? " visible" : "")}
      onFocus={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") setArmed(null);
        if (e.repeat) e.preventDefault();
      }}
    >
      {error && <span role="alert" title={error}>!</span>}
      {(["archive", "delete"] as const).map((action) => {
        const asking = armed?.action === action;
        const label = action === "archive" ? t("tree.archiveSession") : t("tree.deleteSession");
        const question = asking ? "?" + (armed.targets.size > 1 ? " ×" + armed.targets.size : "") : "";
        return (
          <button key={action} type="button" className={"icon-btn sm " + action}
            aria-label={label + question} title={label + question}
            aria-disabled={busy || (asking && !ready)}
            data-confirm={asking || undefined}
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              // WebKit's default mouse down blurs the button before click, cancelling confirmation.
              e.preventDefault();
              e.currentTarget.focus({ preventScroll: true });
            }}
            onBlur={() => { if (asking) setArmed(null); }}
            onClick={() => { if (!busy) void press(action); }}
          >
            {action === "archive" ? <Icons.archive size={14} /> : <Icons.trash size={14} />}
            {question}
          </button>
        );
      })}
    </span>
  );
}
