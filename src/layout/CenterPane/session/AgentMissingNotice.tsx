//! Inline guidance and in-place installer for a conversation whose agent executable is missing
//! or older than the minimum compatible conversation protocol version.
//!
//! Renders in two layouts:
//! - `"hero"` for empty conversations: centered installation card with large brand tile,
//!   checkmarked 3-step progress indicator (`Download -> Extract -> Verify`), percentage + MB readout,
//!   primary install/update CTA, and expandable custom executable path while the composer stays
//!   fixed and disabled below so completing setup causes zero layout jump.
//! - `"strip"` for conversations with history or send failures: compact card in the message column
//!   that automatically resends the held message once installation completes.

import { useEffect, useRef, useState } from "react";

import { Icons } from "../../../components/Icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAgentRuntimeStatus } from "../../../hooks/useAgentRuntime";
import { useT } from "../../../i18n";
import { mapBackendError } from "../../../ipc/backendError";
import {
  agentInstallRecipe,
  agentInstallRun,
  agentRuntimeCancel,
  agentRuntimeInstall,
  type AgentInstallRecipe,
  type AgentRuntimeOperation,
} from "../../../ipc/commands";
import { flushNow as flushSettingsSync } from "../../../ipc/settingsSync";
import { copyText, isElectronShell, isTauri } from "../../../ipc/transport";
import { platform } from "../../../platform";
import { useTermStore } from "../../../store/termStore";
import type { Session } from "../../../types";
import { AGENT_KIND_LABEL, kindIconEl } from "../../sessionViewers/sessionMeta";

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function isRunningPhase(phase: AgentRuntimeOperation["phase"] | undefined): boolean {
  return phase === "downloading" || phase === "extracting" || phase === "verifying";
}

function phaseIndex(phase: AgentRuntimeOperation["phase"] | undefined): number {
  if (phase === "extracting") return 1;
  if (phase === "verifying") return 2;
  return 0;
}

/** Missing-agent or outdated-agent notice shown in the conversation view. */
export function AgentMissingNotice({
  session,
  variant = "strip",
  outdated: outdatedProp = false,
  installedVersion: installedVersionProp = null,
  minimumVersion: minimumVersionProp = null,
  onInstall,
  onInstalled,
  onOpenTerminal,
  onDismiss,
}: {
  session: Session;
  /** `"hero"` centers the installer in an empty conversation; `"strip"` stays compact inline. */
  variant?: "hero" | "strip";
  /** True when the installed CLI is below the minimum supported conversation protocol version. */
  outdated?: boolean;
  installedVersion?: string | null;
  minimumVersion?: string | null;
  /** Legacy terminal hand-off callback retained for callers that do not pass `onInstalled`. */
  onInstall?: () => void;
  /** Called once an in-place installation or custom path save completes so the held message can resend. */
  onInstalled?: () => void;
  /** Secondary escape hatch to switch to the terminal view and run the shell recipe interactively. */
  onOpenTerminal?: () => void;
  /** Absent while the conversation cannot send at all: then there is nothing else to do here. */
  onDismiss?: () => void;
}) {
  const t = useT();
  const { status, refresh } = useAgentRuntimeStatus(session.kind, false);
  const [recipe, setRecipe] = useState<AgentInstallRecipe | null>(null);
  const [legacyRun, setLegacyRun] = useState<"idle" | "running" | "failed">("idle");
  const [cancelling, setCancelling] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pathOpen, setPathOpen] = useState(false);
  const [pathDraft, setPathDraft] = useState("");
  const startedOpId = useRef<string | null>(null);
  const completedOpId = useRef<string | null>(null);

  useEffect(() => {
    let alive = true;
    void agentInstallRecipe(session.kind)
      .then((r) => {
        if (alive && r && typeof r === "object" && "command" in r) setRecipe(r);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [session.kind]);

  const op = status?.operation ?? null;

  useEffect(() => {
    if (!op || !isRunningPhase(op.phase)) setCancelling(false);
    if (!op) return;
    if (
      op.phase === "succeeded" &&
      startedOpId.current === op.id &&
      completedOpId.current !== op.id
    ) {
      completedOpId.current = op.id;
      startedOpId.current = null;
      onInstalled?.();
    }
  }, [op, onInstalled]);

  const label = status?.label ?? recipe?.label ?? AGENT_KIND_LABEL[session.kind] ?? session.kind;
  const commandText = (status?.command || recipe?.command || "").trim();
  const docsUrl = status?.docsUrl || recipe?.docsUrl || "";
  const authHint = status?.authHint || recipe?.authHint || "";
  const canInstallInPlace = status ? status.available : Boolean(commandText);
  const needsNode = status ? status.needsNode : Boolean(recipe?.needsNode);
  const nativeFilePicker = Boolean((isTauri || isElectronShell) && platform.dialog?.pickFile);

  const isOutdated = Boolean(outdatedProp || status?.outdated);
  const currentVer = installedVersionProp ?? status?.installedVersion ?? null;
  const minVer = minimumVersionProp ?? status?.minimumVersion ?? null;

  const running = isRunningPhase(op?.phase) || legacyRun === "running";
  const failedError =
    localError ??
    (op?.phase === "failed" && op.error
      ? mapBackendError(op.error)
      : legacyRun === "failed"
        ? t("agentInstall.installFailed")
        : null);

  const percent =
    op?.phase === "verifying"
      ? 100
      : op?.phase === "extracting"
        ? 92
        : op?.totalBytes && op.totalBytes > 0
          ? Math.min(90, Math.round((op.downloadedBytes / op.totalBytes) * 90))
          : null;

  const curStep = phaseIndex(op?.phase);

  const openDocs = () => {
    if (docsUrl) void platform.opener.openExternal(docsUrl).catch(() => {});
  };

  const install = () => {
    setLocalError(null);
    if (!onInstalled && onInstall) {
      onInstall();
      return;
    }
    void agentRuntimeInstall(session.kind).then(
      (next) => {
        if (next && typeof next === "object" && "operation" in next && next.operation) {
          startedOpId.current = next.operation.id;
          if (next.operation.phase === "succeeded") {
            completedOpId.current = next.operation.id;
            startedOpId.current = null;
            onInstalled?.();
          } else {
            void refresh();
          }
          return;
        }
        // Fallback when running against an older backend or unit-test stub without runtime jobs.
        setLegacyRun("running");
        void agentInstallRun(session.kind).then(
          () => {
            setLegacyRun("idle");
            onInstalled?.();
          },
          (err) => {
            setLegacyRun("failed");
            const msg = err instanceof Error ? err.message : String(err);
            if (msg) setLocalError(mapBackendError(msg));
          },
        );
      },
      (err) => {
        const msg = err instanceof Error ? err.message : String(err);
        setLocalError(mapBackendError(msg || "agent_install_failed"));
      },
    );
  };

  const cancel = () => {
    if (!op || cancelling) return;
    setCancelling(true);
    startedOpId.current = null;
    void agentRuntimeCancel(session.kind, op.id)
      .then(() => refresh())
      .catch(() => setCancelling(false));
  };

  const saveCustomPath = () => {
    const trimmed = pathDraft.trim();
    if (!trimmed) return;
    const storeState = useTermStore.getState();
    storeState.setAgentDefault?.(session.kind, { path: trimmed });
    void Promise.resolve(flushSettingsSync?.())
      .catch(() => {})
      .then(() => {
        setLocalError(null);
        onInstalled?.();
      });
  };

  const browsePath = () => {
    void platform.dialog
      ?.pickFile({ title: t("agentInstall.pathLabel") })
      .then((picked) => {
        if (picked) setPathDraft(picked);
      })
      .catch(() => {});
  };

  const showInstallButton =
    !onInstalled && onInstall ? Boolean(commandText) : canInstallInPlace && Boolean(onInstalled || onInstall);

  const headingText = isOutdated ? t("agentInstall.outdatedTitle", label) : t("agentInstall.title", label);
  const descText =
    isOutdated && currentVer && minVer
      ? t("agentInstall.outdatedDesc", label, currentVer, minVer)
      : t("agentInstall.desc", label);
  const primaryLabel = t(isOutdated ? "agentInstall.updateNow" : "agentInstall.install");

  const stepsBlock = running && (
    <div className="sv-agent-missing-progress">
      <ol className="sv-agent-missing-phases" aria-label={t("agentInstall.installing")}>
        {(
          [
            [0, "downloading", t("agentInstall.phaseDownload")],
            [1, "extracting", t("agentInstall.phaseExtract")],
            [2, "verifying", t("agentInstall.phaseVerify")],
          ] as const
        ).map(([idx, phaseKey, phaseLabel]) => {
          const done = curStep > idx;
          const active = curStep === idx;
          return (
            <li
              key={phaseKey}
              aria-current={active ? "step" : undefined}
              className={
                "sv-agent-missing-phase" +
                (done ? " is-done" : active ? " is-active" : "")
              }
            >
              {done ? (
                <Icons.check size={11} />
              ) : (
                <span className="sv-agent-missing-phase-dot" aria-hidden="true" />
              )}
              <span>{phaseLabel}</span>
            </li>
          );
        })}
        {variant === "strip" && <li className="sv-agent-missing-spacer" aria-hidden="true" />}
        {variant === "strip" && (
          <li className="sv-agent-missing-bytes">
            {op && op.downloadedBytes > 0 && (
              <span>
                {op.totalBytes && op.totalBytes > 0
                  ? t(
                      "agentInstall.progressMb",
                      formatMb(op.downloadedBytes),
                      formatMb(op.totalBytes),
                    )
                  : t("agentInstall.progressDownloaded", formatMb(op.downloadedBytes))}
              </span>
            )}
            {percent !== null && <span className="sv-agent-missing-pct">{percent}%</span>}
          </li>
        )}
      </ol>
      <div
        className="sv-agent-missing-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
      >
        <div
          className={
            "sv-agent-missing-bar-fill" + (percent === null ? " is-indeterminate" : "")
          }
          style={percent !== null ? { width: `${percent}%` } : undefined}
        />
      </div>
      {variant === "hero" && (
        <div className="sv-agent-missing-hero-stats" role="status" aria-live="polite">
          <span>
            {op && op.downloadedBytes > 0
              ? op.totalBytes && op.totalBytes > 0
                ? t(
                    "agentInstall.progressMb",
                    formatMb(op.downloadedBytes),
                    formatMb(op.totalBytes),
                  )
                : t("agentInstall.progressDownloaded", formatMb(op.downloadedBytes))
              : t("agentInstall.installingDesc")}
          </span>
          {percent !== null && <span className="sv-agent-missing-pct">{percent}%</span>}
        </div>
      )}
      {variant === "strip" && (
        <div className="sv-agent-missing-desc">{t("agentInstall.installingDesc")}</div>
      )}
    </div>
  );

  const isHero = variant === "hero";

  return (
    <div
      className={isHero ? "sv-agent-missing is-hero" : "sv-agent-missing"}
      data-agent-notice-variant={variant}
      role="status"
    >
      {isHero ? (
        <div className="sv-agent-hero-head">
          <div className={"sv-agent-hero-tile" + (failedError ? " is-error" : "")} aria-hidden="true">
            {kindIconEl(session.kind, 28)}
          </div>
          <h2 className="sv-agent-missing-title">{headingText}</h2>
          <p className="sv-agent-missing-desc">{descText}</p>
        </div>
      ) : (
        <>
          <div className="sv-agent-missing-head">
            {kindIconEl(session.kind, 14)}
            <span className="sv-agent-missing-title">{headingText}</span>
          </div>
          <div className="sv-agent-missing-desc">{descText}</div>
        </>
      )}

      {!running && needsNode && (
        <div className="sv-agent-missing-desc">{t("agentInstall.needsNode")}</div>
      )}

      {stepsBlock}

      {!running && failedError && (
        <div className="sv-agent-missing-error" role="alert">
          {failedError}
        </div>
      )}

      {!running && (failedError || (!canInstallInPlace && !onInstall)) && commandText && (
        <div className="sv-agent-missing-command">
          <code>{commandText}</code>
          <button
            type="button"
            className="vlx-btn"
            onClick={() => void copyText(commandText, { reportFailure: true })}
          >
            {t("common.copy")}
          </button>
        </div>
      )}

      {!running && authHint && (
        <div className="sv-agent-missing-desc">
          <strong>{t("agentInstall.afterInstall")}</strong> {authHint}
        </div>
      )}

      {pathOpen && !running && (
        <div className="sv-agent-missing-path">
          <div className="sv-agent-missing-path-row">
            <Input
              type="text"
              aria-label={t("agentInstall.pathLabel")}
              value={pathDraft}
              placeholder={t("agentInstall.pathPlaceholder", recipe?.bin ?? session.kind)}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              onChange={(e) => setPathDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  saveCustomPath();
                }
              }}
            />
            {nativeFilePicker && (
              <Button type="button" variant="outline" size="sm" onClick={browsePath}>
                {t("agentInstall.pathBrowse")}
              </Button>
            )}
            <button
              type="button"
              className="vlx-btn"
              disabled={!pathDraft.trim()}
              onClick={saveCustomPath}
            >
              {t("agentInstall.pathSave")}
            </button>
          </div>
          <div className="sv-agent-missing-desc">{t("agentInstall.pathHint")}</div>
        </div>
      )}

      <div className="sv-agent-missing-actions">
        {showInstallButton && !running && (
          <button type="button" className="vlx-btn vlx-btn-primary" onClick={install}>
            {primaryLabel}
          </button>
        )}
        {running && op && (
          <button type="button" className="vlx-btn" onClick={cancel} disabled={cancelling}>
            {t(cancelling ? "agentInstall.cancelling" : "common.cancel")}
          </button>
        )}
        {running && !op && (
          <button type="button" className="vlx-btn vlx-btn-primary" disabled>
            {t("agentInstall.installing")}
          </button>
        )}
        {!running && onOpenTerminal && Boolean(commandText) && (
          <button type="button" className="vlx-btn" onClick={onOpenTerminal}>
            {t("agentInstall.openTerminal")}
          </button>
        )}
        <button type="button" className="vlx-btn" onClick={openDocs} disabled={!docsUrl}>
          {t("agentInstall.docs")}
        </button>
        {!running && onInstalled && (
          <button
            type="button"
            className="sv-agent-missing-link"
            onClick={() => setPathOpen((open) => !open)}
          >
            {t("agentInstall.pathLabel")}
          </button>
        )}
        {!isHero && <span className="sv-agent-missing-spacer" />}
        {onDismiss && !running && (
          <button type="button" className="sv-agent-missing-link" onClick={onDismiss}>
            {t("agentInstall.dismiss")}
          </button>
        )}
      </div>
    </div>
  );
}
