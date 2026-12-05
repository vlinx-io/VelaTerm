//! What this Droid conversation has used: Factory credits and tokens.
//!
//! Droid keeps running totals in a session file, and the backend reads it on request (see `droid_usage.rs`), so
//! this works the same in the terminal and the conversation view. A turn finishing is when the totals change, so
//! the section reads on mount and again each time the session leaves `working`. Droid writes the file a moment
//! after the turn ends, so one more read follows shortly after.
//!
//! Credits are Factory's unit and are never shown as dollars. A conversation on a custom (BYOK) model records 0
//! credits while its tokens still count, which the tooltip says.

import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { droidSessionUsage, type DroidSessionUsage } from "../../ipc/commands";
import { useTermStore } from "../../store/termStore";
import { KV, Section } from "./parts";

/** How long after a turn ends Droid has usually written its totals. */
const SETTLE_MS = 2500;

/** The conversation's usage, or null until Droid has reported any. */
export function useDroidUsage(sessionId: string): DroidSessionUsage | null {
  const agentState = useTermStore((s) => s.runtimes[sessionId]?.agentState);
  const [usage, setUsage] = useState<DroidSessionUsage | null>(null);
  useEffect(() => {
    let disposed = false;
    const read = () => {
      void droidSessionUsage(sessionId)
        .then((next) => {
          if (!disposed && next) setUsage((current) => (sameUsage(current, next) ? current : next));
        })
        .catch(() => {});
    };
    read();
    // Mid-turn the totals are not final; they settle after the turn ends.
    if (agentState === "working") return () => { disposed = true; };
    const later = setTimeout(read, SETTLE_MS);
    return () => {
      disposed = true;
      clearTimeout(later);
    };
  }, [sessionId, agentState]);
  return usage;
}

function sameUsage(a: DroidSessionUsage | null, b: DroidSessionUsage): boolean {
  return a != null && a.credits === b.credits && a.inputTokens === b.inputTokens && a.outputTokens === b.outputTokens
    && a.cacheReadTokens === b.cacheReadTokens && a.cacheWriteTokens === b.cacheWriteTokens;
}

export function totalTokens(usage: DroidSessionUsage): number {
  return usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
}

export function DroidUsageSection({ sessionId }: { sessionId: string }) {
  const t = useT();
  const usage = useDroidUsage(sessionId);
  return (
    <Section id="droid-usage" title={t("panel.droid.sessionTitle")}>
      {usage ? (
        <div title={t("panel.droid.note")}>
          <KV k={t("panel.droid.credits")} v={usage.credits.toLocaleString("en-US")} />
          <KV k={t("panel.droid.tokens")} v={totalTokens(usage).toLocaleString("en-US")} />
        </div>
      ) : (
        <div className="usg-empty">{t("panel.droid.waiting")}</div>
      )}
    </Section>
  );
}
