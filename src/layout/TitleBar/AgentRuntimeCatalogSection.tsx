//! Dual-group agent directory for Settings > Agents (Installed / Available to install).
//!
//! Displays all 16 local agents at a glance with live source badges, version status, inline
//! checksum-verified installation/upgrade/removal, a global auto-update toggle, one-click
//! environment refresh (`agent_runtime_refresh`), and per-agent expandable configuration drawers.
//! Draft edits and expansion state are keyed by agent kind so promoting a newly installed agent
//! from "Available to install" into "Installed" preserves user state seamlessly.

import { useState } from "react";
import { normalizeArgDashes } from "../../args";
import { AgentPermissionSelect } from "../../components/AgentPermissionSelect";
import { EnvVarsEditor } from "../../components/EnvVarsEditor";
import { Icons } from "../../components/Icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { savePermissionDefault } from "../../hooks/useAgentPermissions";
import { useAgentRuntimeCatalog } from "../../hooks/useAgentRuntime";
import { useT } from "../../i18n";
import { mapBackendError } from "../../ipc/backendError";
import {
  agentRuntimeCancel,
  agentRuntimeInstall,
  agentRuntimeRemove,
  type AgentRuntimeOperation,
  type AgentRuntimeStatus,
} from "../../ipc/commands";
import { env, platform } from "../../platform";
import { defaultEngineFor } from "../../store/settings";
import { useTermStore } from "../../store/termStore";
import { hasTerminalInterface, supportsChatEngine, type SessionKind } from "../../types";
import { kindIconEl } from "../sessionViewers/sessionMeta";
import { Field, Seg } from "./settingsParts";
import "./agent-catalog.css";

export interface AgentMeta {
  kind: SessionKind;
  label: string;
  yolo: string;
  permVia: "flag" | "env" | "none" | "inverse" | "answer";
}

function isRunningOp(op: AgentRuntimeOperation | null | undefined): boolean {
  return Boolean(op && ["downloading", "extracting", "verifying", "removing"].includes(op.phase));
}

function phaseIndex(phase: AgentRuntimeOperation["phase"] | undefined): number {
  if (phase === "extracting") return 1;
  if (phase === "verifying") return 2;
  return 0;
}

function opPercent(op: AgentRuntimeOperation | null | undefined): number | null {
  if (!op) return null;
  if (op.phase === "verifying" || op.phase === "removing") return 100;
  if (op.phase === "extracting") return 92;
  if (op.totalBytes && op.totalBytes > 0) {
    return Math.min(90, Math.round((op.downloadedBytes / op.totalBytes) * 90));
  }
  return null;
}

function formatMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

interface RowDraft {
  path?: string;
  args?: string;
}

export function AgentRuntimeCatalogSection({
  agents,
}: {
  agents: readonly AgentMeta[];
}) {
  const t = useT();
  const agentDefaults = useTermStore((s) => s.agentDefaults);
  const setAgentDefault = useTermStore((s) => s.setAgentDefault);
  const autoUpdateManagedAgents = useTermStore((s) => s.autoUpdateManagedAgents);
  const setAutoUpdateManagedAgents = useTermStore((s) => s.setAutoUpdateManagedAgents);

  const { items, loading, refresh, refreshEnvironment } = useAgentRuntimeCatalog(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [busyByKind, setBusyByKind] = useState<Record<string, "install" | "remove" | "cancel" | null>>({});
  const [errorByKind, setErrorByKind] = useState<Record<string, string | null>>({});

  const statusMap = new Map<string, AgentRuntimeStatus>();
  for (const item of items) {
    statusMap.set(item.agent, item);
  }

  const installedList: AgentMeta[] = [];
  const availableList: AgentMeta[] = [];
  for (const meta of agents) {
    const st = statusMap.get(meta.kind);
    if (st?.source) {
      installedList.push(meta);
    } else {
      availableList.push(meta);
    }
  }

  const handleRefresh = () => {
    if (refreshing) return;
    setRefreshing(true);
    void refreshEnvironment().finally(() => setRefreshing(false));
  };

  const toggleExpand = (kind: SessionKind) => {
    setExpanded((prev) => ({ ...prev, [kind]: !prev[kind] }));
  };

  const updateDraft = (kind: SessionKind, patch: Partial<RowDraft>) => {
    setDrafts((prev) => ({ ...prev, [kind]: { ...prev[kind], ...patch } }));
  };

  const clearDraftField = (kind: SessionKind, field: keyof RowDraft) => {
    setDrafts((prev) => {
      const current = prev[kind];
      if (!current || current[field] === undefined) return prev;
      const next = { ...current };
      delete next[field];
      return { ...prev, [kind]: next };
    });
  };

  const runInstall = (kind: SessionKind) => {
    setErrorByKind((prev) => ({ ...prev, [kind]: null }));
    setBusyByKind((prev) => ({ ...prev, [kind]: "install" }));
    void agentRuntimeInstall(kind)
      .then(() => refresh())
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorByKind((prev) => ({ ...prev, [kind]: mapBackendError(msg || "agent_install_failed") }));
      })
      .finally(() => setBusyByKind((prev) => ({ ...prev, [kind]: null })));
  };

  const runRemove = (kind: SessionKind) => {
    setErrorByKind((prev) => ({ ...prev, [kind]: null }));
    setBusyByKind((prev) => ({ ...prev, [kind]: "remove" }));
    void agentRuntimeRemove(kind)
      .then(() => refresh())
      .catch((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        setErrorByKind((prev) => ({ ...prev, [kind]: mapBackendError(msg || "agent_remove_failed") }));
      })
      .finally(() => setBusyByKind((prev) => ({ ...prev, [kind]: null })));
  };

  const runCancel = (kind: SessionKind, opId: string) => {
    setBusyByKind((prev) => ({ ...prev, [kind]: "cancel" }));
    void agentRuntimeCancel(kind, opId)
      .then(() => refresh())
      .finally(() => setBusyByKind((prev) => ({ ...prev, [kind]: null })));
  };

  const nativeFilePicker = env.isTauri || env.isElectron;

  const renderRow = (meta: AgentMeta) => {
    const kind = meta.kind;
    const status = statusMap.get(kind) ?? null;
    const cfg = agentDefaults[kind] ?? {};
    const op = status?.operation ?? null;
    const running = isRunningOp(op);
    const isExpanded = Boolean(expanded[kind]);
    const busy = busyByKind[kind] ?? null;
    const rowError =
      errorByKind[kind] ??
      (!running && op?.phase === "failed" && op.error ? mapBackendError(op.error) : null);

    const pathValue = drafts[kind]?.path ?? cfg.path ?? "";
    const argsValue = drafts[kind]?.args ?? cfg.args ?? "";

    const supportsYolo =
      !!meta.yolo || meta.permVia === "env" || meta.permVia === "inverse" || meta.permVia === "answer";
    const skip = ["skip", "bypassPermissions", "full-access"].includes(cfg.permissionMode ?? "");
    const isEnvPerm = meta.permVia === "env";

    const badgeInfo = (() => {
      if (!status || !status.source) {
        return { text: t("agentInstall.notInstalledBadge"), cls: "" };
      }
      if (status.broken) {
        return { text: t("agentInstall.statusBroken"), cls: "is-error" };
      }
      if (status.outdated) {
        return { text: t("agentInstall.statusOutdated"), cls: "is-warn" };
      }
      if (status.source === "managed") {
        return { text: t("agentInstall.statusManaged"), cls: "is-managed" };
      }
      if (status.source === "custom") {
        return { text: t("agentInstall.statusCustom"), cls: "is-ok" };
      }
      return { text: t("agentInstall.statusInstalled"), cls: "is-ok" };
    })();

    const pct = opPercent(op);
    const curStep = phaseIndex(op?.phase);

    const browsePath = () => {
      void platform.dialog
        ?.pickFile({ title: t("settings.agentPathLabel") })
        .then((picked) => {
          if (picked) {
            const trimmed = picked.trim();
            clearDraftField(kind, "path");
            setAgentDefault(kind, { path: trimmed });
          }
        })
        .catch(() => {});
    };

    return (
      <div
        key={kind}
        className={"agent-catalog-row" + (isExpanded ? " is-expanded" : "")}
        data-agent-row={kind}
      >
        <div className="agent-catalog-row-head">
          <span className="agent-catalog-row-icon" aria-hidden="true">
            {kindIconEl(kind, 15)}
          </span>
          <div className="agent-catalog-row-meta">
            <div className="agent-catalog-row-title-line">
              <span className="agent-catalog-row-name">{meta.label}</span>
              <span className={`agent-catalog-badge ${badgeInfo.cls}`}>{badgeInfo.text}</span>
              {status?.installedVersion && (
                <span className="agent-catalog-version">v{status.installedVersion}</span>
              )}
            </div>
            {status?.executablePath && (
              <div className="agent-catalog-path-preview" title={status.executablePath}>
                {status.executablePath}
              </div>
            )}
          </div>
          <div className="agent-catalog-row-actions">
            {running && op && op.phase !== "removing" && (
              <button
                type="button"
                className="vlx-btn"
                disabled={busy === "cancel"}
                onClick={() => runCancel(kind, op.id)}
              >
                {t(busy === "cancel" ? "agentInstall.cancelling" : "common.cancel")}
              </button>
            )}
            {!running && !status?.source && (status?.available ?? true) && (
              <button
                type="button"
                className="vlx-btn vlx-btn-primary"
                disabled={busy !== null}
                onClick={() => runInstall(kind)}
              >
                {t("agentInstall.install")}
              </button>
            )}
            {!running && status?.source && (status.outdated || status.updateAvailable) && status.available && (
              <button
                type="button"
                className="vlx-btn vlx-btn-primary"
                disabled={busy !== null}
                onClick={() => runInstall(kind)}
              >
                {t("agentInstall.updateAvailable")}
              </button>
            )}
            {!running && !status?.source && status?.docsUrl && (
              <button
                type="button"
                className="vlx-btn"
                onClick={() => void platform.opener.openExternal(status.docsUrl).catch(() => {})}
              >
                {t("agentInstall.docs")}
              </button>
            )}
            <button
              type="button"
              className="vlx-btn"
              aria-expanded={isExpanded}
              onClick={() => toggleExpand(kind)}
            >
              {t(isExpanded ? "agentInstall.catalogHideConfig" : "agentInstall.catalogConfigure")}
            </button>
          </div>
        </div>

        {running && op && (
          <div className="agent-catalog-progress">
            <div className="agent-catalog-steps">
              {op.phase === "removing" ? (
                <span className="agent-catalog-step is-active">{t("agentInstall.phaseRemove")}</span>
              ) : (
                (
                  [
                    [0, t("agentInstall.phaseDownload")],
                    [1, t("agentInstall.phaseExtract")],
                    [2, t("agentInstall.phaseVerify")],
                  ] as const
                ).map(([idx, label]) => {
                  const done = curStep > idx;
                  const active = curStep === idx;
                  return (
                    <span
                      key={idx}
                      className={
                        "agent-catalog-step" +
                        (done ? " is-done" : active ? " is-active" : "")
                      }
                    >
                      {done ? <Icons.check size={11} /> : <span className="agent-catalog-step-dot" />}
                      {label}
                    </span>
                  );
                })
              )}
              <span className="agent-catalog-progress-nums">
                {op.downloadedBytes > 0 && (
                  <span>
                    {op.totalBytes && op.totalBytes > 0
                      ? t("agentInstall.progressMb", formatMb(op.downloadedBytes), formatMb(op.totalBytes))
                      : t("agentInstall.progressDownloaded", formatMb(op.downloadedBytes))}
                  </span>
                )}
                {pct !== null && <span>{pct}%</span>}
              </span>
            </div>
            <div
              className="agent-catalog-bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct ?? undefined}
            >
              <div
                className={"agent-catalog-bar-fill" + (pct === null ? " is-indeterminate" : "")}
                style={pct !== null ? { width: `${pct}%` } : undefined}
              />
            </div>
          </div>
        )}

        {!running && status?.outdated && status.installedVersion && status.minimumVersion && (
          <div className="agent-catalog-drawer-hint" style={{ color: "var(--yellow)" }}>
            {t("agentInstall.outdatedDesc", meta.label, status.installedVersion, status.minimumVersion)}
          </div>
        )}

        {!running && rowError && (
          <div className="agent-catalog-error" role="alert">
            {rowError}
          </div>
        )}

        {isExpanded && (
          <div className="agent-catalog-drawer">
            <div className="agent-catalog-drawer-field">
              <div className="agent-catalog-drawer-label">{t("settings.agentPathLabel")}</div>
              <div className="agent-catalog-drawer-row">
                <Input
                  type="text"
                  aria-label={`${meta.label} ${t("settings.agentPathLabel")}`}
                  value={pathValue}
                  placeholder={t("settings.agentPathPlaceholder")}
                  spellCheck={false}
                  onChange={(e) => updateDraft(kind, { path: e.target.value })}
                  onBlur={() => {
                    const next = pathValue.trim();
                    clearDraftField(kind, "path");
                    setAgentDefault(kind, { path: next });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      clearDraftField(kind, "path");
                    } else if (e.key === "Enter") {
                      e.currentTarget.blur();
                    }
                  }}
                  className="min-w-0 flex-1 font-[family-name:var(--font-mono)] text-ui-sm"
                />
                {nativeFilePicker && (
                  <Button type="button" variant="outline" size="sm" onClick={browsePath} className="flex-none">
                    {t("agentInstall.pathBrowse")}
                  </Button>
                )}
              </div>
              <div className="agent-catalog-drawer-hint">{t("settings.agentPathHint")}</div>
            </div>

            <div className="agent-catalog-drawer-field">
              <div className="agent-catalog-drawer-label">{t("tree.agentArgsLabel")}</div>
              <Textarea
                aria-label={`${meta.label} ${t("tree.agentArgsLabel")}`}
                value={argsValue}
                rows={3}
                placeholder={"--model opus\n--add-dir ./src"}
                onChange={(e) => updateDraft(kind, { args: e.target.value })}
                onBlur={() => {
                  const next = normalizeArgDashes(argsValue);
                  clearDraftField(kind, "args");
                  setAgentDefault(kind, { args: next });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    clearDraftField(kind, "args");
                  }
                }}
                className="font-[family-name:var(--font-mono)] text-ui-sm leading-relaxed"
              />
            </div>

            <Field label={t("info.permission")}>
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  gap: 12,
                }}
              >
                <div style={{ flex: "1 1 140px", minWidth: 0, color: "var(--text-dim)", fontSize: "var(--ui-fs-sm)", lineHeight: 1.5 }}>
                  {t("permission.defaultHint")}
                </div>
                <div style={{ flex: "none", maxWidth: "100%" }}>
                  {["claude", "codex", "opencode", "antigravity"].includes(kind) ? (
                    <AgentPermissionSelect
                      kind={kind}
                      value={cfg.permissionMode}
                      onChange={(mode) => savePermissionDefault(kind, mode)}
                    />
                  ) : supportsYolo ? (
                    <Seg<"default" | "skip">
                      value={skip ? "skip" : "default"}
                      options={[
                        ["default", t("settings.permDefault")],
                        ["skip", t("settings.permYolo")],
                      ]}
                      onChange={(v) => setAgentDefault(kind, { permissionMode: v })}
                    />
                  ) : (
                    <span
                      style={{
                        display: "block",
                        fontSize: "var(--ui-fs-xs)",
                        lineHeight: 1.45,
                        color: "var(--text-dim)",
                        maxWidth: 240,
                        textAlign: "right",
                      }}
                    >
                      {meta.permVia === "none"
                        ? t("tree.permissionUnsupportedPi")
                        : t("tree.permissionUnsupported")}
                    </span>
                  )}
                </div>
              </div>
            </Field>

            {supportsYolo && skip && meta.permVia !== "inverse" && (
              <div className="agent-catalog-drawer-hint">
                {isEnvPerm
                  ? t("settings.permViaEnvHint")
                  : meta.permVia === "answer"
                    ? t("settings.permViaAnswerHint")
                    : t("settings.yoloHint", meta.yolo)}
              </div>
            )}

            {supportsChatEngine(kind) && hasTerminalInterface(kind) && (
              <div className="agent-catalog-drawer-field">
                <Field label={t("settings.agentDefaultView")}>
                  <Seg<"chat" | "tui">
                    value={cfg.engine ?? defaultEngineFor(kind, agentDefaults)}
                    options={[
                      ["chat", t("session.showConversation")],
                      ["tui", t("session.showTerminal")],
                    ]}
                    onChange={(v) => setAgentDefault(kind, { engine: v })}
                  />
                </Field>
                <div className="agent-catalog-drawer-hint">{t("settings.agentDefaultViewHint")}</div>
              </div>
            )}

            <div className="agent-catalog-drawer-field">
              <div className="agent-catalog-drawer-label">{t("envVars.label")}</div>
              <EnvVarsEditor
                key={kind}
                value={cfg.env ?? {}}
                ariaLabelPrefix={meta.label}
                onChange={(nextEnv) => setAgentDefault(kind, { env: nextEnv })}
              />
            </div>

            <div className="agent-catalog-drawer-field">
              <Field label={t("settings.agentShowInMenu")}>
                <Seg<"on" | "off">
                  value={cfg.showInMenu === false ? "off" : "on"}
                  options={[
                    ["on", t("common.on")],
                    ["off", t("common.off")],
                  ]}
                  onChange={(v) => setAgentDefault(kind, { showInMenu: v === "on" ? undefined : false })}
                />
              </Field>
              <div className="agent-catalog-drawer-hint">{t("settings.agentShowInMenuHint")}</div>
            </div>

            {status?.source && (
              <div className="agent-catalog-drawer-footer">
                {!running && status.available && (
                  <button
                    type="button"
                    className="vlx-btn"
                    disabled={busy !== null}
                    onClick={() => runInstall(kind)}
                  >
                    {t("agentInstall.reinstall")}
                  </button>
                )}
                {!running && status.canRemove && (
                  <button
                    type="button"
                    className="vlx-btn"
                    disabled={busy !== null}
                    onClick={() => runRemove(kind)}
                  >
                    {t("agentInstall.removeManaged")}
                  </button>
                )}
                {status.docsUrl && (
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => void platform.opener.openExternal(status.docsUrl).catch(() => {})}
                  >
                    {t("agentInstall.docs")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="agent-catalog">
      <div className="agent-catalog-toolbar">
        <div className="agent-catalog-toolbar-main">
          <div className="agent-catalog-toolbar-row">
            <span className="agent-catalog-toolbar-label">{t("agentInstall.autoUpdateLabel")}</span>
            <Seg<"on" | "off">
              value={autoUpdateManagedAgents ? "on" : "off"}
              options={[
                ["on", t("common.on")],
                ["off", t("common.off")],
              ]}
              onChange={(v) => setAutoUpdateManagedAgents(v === "on")}
            />
          </div>
          <div className="agent-catalog-toolbar-hint">{t("agentInstall.autoUpdateHint")}</div>
        </div>
        <button
          type="button"
          className="vlx-btn"
          disabled={refreshing}
          onClick={handleRefresh}
          style={{ flex: "none" }}
        >
          {t(refreshing ? "agentInstall.catalogRefreshing" : "agentInstall.catalogRefresh")}
        </button>
      </div>

      {loading && items.length === 0 ? (
        <div className="agent-catalog-drawer-hint" role="status">
          {t("common.loading")}
        </div>
      ) : (
        <>
          {installedList.length > 0 && (
            <div className="agent-catalog-group" data-agent-group="installed">
              <div className="agent-catalog-group-head">
                <span className="agent-catalog-group-title">
                  {t("agentInstall.catalogInstalled", installedList.length)}
                </span>
              </div>
              <div className="agent-catalog-list">{installedList.map(renderRow)}</div>
            </div>
          )}

          {availableList.length > 0 && (
            <div className="agent-catalog-group" data-agent-group="available">
              <div className="agent-catalog-group-head">
                <span className="agent-catalog-group-title">
                  {t("agentInstall.catalogAvailable", availableList.length)}
                </span>
              </div>
              <div className="agent-catalog-list">{availableList.map(renderRow)}</div>
            </div>
          )}
        </>
      )}

      <div className="agent-catalog-drawer-hint">{t("settings.agentArgsHint")}</div>
    </div>
  );
}
