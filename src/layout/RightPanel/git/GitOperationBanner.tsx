//! Banner for a merge, rebase, cherry-pick, or revert that stopped on conflicts. It says which
//! operation is waiting, offers Continue once every conflict is resolved and staged, and Abort —
//! which throws away the resolutions made so far — behind a confirmation.

import { useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "../../../components/ui/alert";
import { Button } from "../../../components/ui/button";
import { useT } from "../../../i18n";
import type { GitOperation } from "../../../types";

const TITLES = {
  merge: "git.operation.merge",
  rebase: "git.operation.rebase",
  "cherry-pick": "git.operation.cherry-pick",
  revert: "git.operation.revert",
} as const;

export function GitOperationBanner({
  operation,
  conflicts,
  disabled,
  onContinue,
  onAbort,
  agentLabel,
  agentBusy,
  onAskAgent,
}: {
  operation: GitOperation;
  /** Unresolved conflicted files; Continue waits until there are none. */
  conflicts: number;
  disabled: boolean;
  onContinue: () => void;
  onAbort: () => void;
  /** Agent that will be launched in a new session to resolve the conflicts; null when none. */
  agentLabel?: string | null;
  agentBusy?: boolean;
  onAskAgent?: () => void;
}) {
  const t = useT();
  const [confirmAbort, setConfirmAbort] = useState(false);
  const title = t(TITLES[operation]);

  return (
    <Alert variant="warning" role="status" className="git-op flex-col gap-2">
      <AlertTitle className="git-op-title">{title}</AlertTitle>
      <AlertDescription className="git-op-text">
        {confirmAbort ? t("git.abortConfirm") : conflicts > 0 ? t("git.operationHint", conflicts) : t("git.operationReady")}
      </AlertDescription>
      <div className="git-op-acts flex flex-wrap gap-1.5">
        {confirmAbort ? (
          <>
            <Button
              type="button"
              variant="destructive"
              size="xs"
              disabled={disabled}
              onClick={() => {
                setConfirmAbort(false);
                onAbort();
              }}
            >
              {t("git.abort")}
            </Button>
            <Button type="button" variant="outline" size="xs" onClick={() => setConfirmAbort(false)}>
              {t("common.cancel")}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="default"
              size="xs"
              disabled={disabled || conflicts > 0}
              onClick={onContinue}
            >
              {t("git.continue")}
            </Button>
            <Button type="button" variant="outline" size="xs" disabled={disabled} onClick={() => setConfirmAbort(true)}>
              {t("git.abort")}
            </Button>
            {agentLabel && onAskAgent && conflicts > 0 && (
              <Button type="button" variant="outline" size="xs" disabled={Boolean(agentBusy)} onClick={onAskAgent}>
                {t("git.ask.resolve", agentLabel)}
              </Button>
            )}
          </>
        )}
      </div>
    </Alert>
  );
}
