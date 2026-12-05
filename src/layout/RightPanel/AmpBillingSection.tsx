//! What Amp has recorded for this conversation's thread: cost, tokens, and requests.
//!
//! Amp's ACP adapter sends no cost, so the backend asks the Amp CLI after each turn and publishes the answer
//! with the conversation's extras. This section follows those extras the way the task view does: one read of
//! the snapshot, then the live `extras` events. Terminal-view sessions have no thread to ask about, so the
//! section is only offered for conversations.

import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { chatSnapshot, extrasOf, onChatEvent } from "../../ipc/chat";
import type { AmpThreadUsage } from "../../ipc/commands";
import { KV, Section } from "./parts";
import { fmtUsd } from "./UsageSection";

/** The Amp figures for one conversation, or null until the first turn has been recorded. */
export function useAmpBilling(sessionId: string): AmpThreadUsage | null {
  const [billing, setBilling] = useState<AmpThreadUsage | null>(null);
  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;
    setBilling(null);
    void onChatEvent(sessionId, (event) => {
      if (!disposed && event.type === "extras") setBilling(event.extras.ampBilling ?? null);
    })
      .then((off) => {
        if (disposed) {
          off();
          return;
        }
        unlisten = off;
        void chatSnapshot(sessionId, { controlOnly: true })
          .then((snapshot) => {
            if (!disposed) setBilling((current) => current ?? extrasOf(snapshot).ampBilling ?? null);
          })
          .catch(() => {});
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [sessionId]);
  return billing;
}

export function AmpBillingSection({ sessionId }: { sessionId: string }) {
  const t = useT();
  const billing = useAmpBilling(sessionId);
  return (
    <Section id="amp-billing" title={t("panel.amp.sessionTitle")}>
      {billing ? (
        <div title={t("panel.amp.costNote")}>
          <KV k={t("panel.amp.cost")} v={fmtUsd(billing.costUsd)} />
          <KV k={t("panel.amp.tokens")} v={billing.totalTokens.toLocaleString("en-US")} />
          <KV k={t("panel.amp.requests")} v={billing.requests.toLocaleString("en-US")} />
        </div>
      ) : (
        <div className="usg-empty">{t("panel.amp.waiting")}</div>
      )}
    </Section>
  );
}
