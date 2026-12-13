import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Backdrop } from "./Backdrop";
import Icons from "./Icons";
import { LaunchCloseButton } from "./LaunchFields";
import "./orchestration-info.css";
import {
  navigateOrchestrationInfo,
  orchestrationInfoUrl,
  useOrchestrationInfoRoute,
} from "./planExecuteNavigation";
import { useT } from "../i18n";
import {
  planExecuteInfo,
  type OrchestrationInfoResult,
  type OrchestrationSessionSummary,
  type OrchestrationWorkflowInfo,
  type PlanExecuteConfig,
} from "../ipc/launch";
import { useTermStore } from "../store/termStore";
import { effectiveStatus, type SessionKind } from "../types";
import { CopyBtn, kindLabel, statusLabel } from "../layout/sessionMenuShared";
import { kindIconEl } from "../layout/sessionViewers/sessionMeta";

function workflowStateLabel(state: string, t: ReturnType<typeof useT>): string {
  switch (state) {
    case "planning":
      return t("orchInfo.state.planning");
    case "executing":
      return t("orchInfo.state.executing");
    case "reported":
      return t("orchInfo.state.reported");
    case "reviewing":
      return t("orchInfo.state.reviewing");
    case "summarizing":
      return t("orchInfo.state.summarizing");
    case "awaiting_confirmation":
      return t("orchInfo.state.awaitingConfirmation");
    case "blocked":
      return t("orchInfo.state.blocked");
    case "completed":
      return t("orchInfo.state.completed");
    case "stopped":
      return t("orchInfo.state.stopped");
    default:
      return state;
  }
}

function workflowStateTone(state: string): "is-accent" | "is-success" | "is-warning" | "is-danger" | "" {
  switch (state) {
    case "planning":
    case "executing":
    case "reported":
    case "reviewing":
    case "summarizing":
      return "is-accent";
    case "awaiting_confirmation":
      return "is-warning";
    case "blocked":
      return "is-danger";
    case "completed":
      return "is-success";
    default:
      return "";
  }
}

function reviewStatusLabel(status: string, t: ReturnType<typeof useT>): string | null {
  switch (status) {
    case "pending":
      return t("orchInfo.reviewStatus.pending");
    case "passed":
      return t("orchInfo.reviewStatus.passed");
    case "changes_requested":
      return t("orchInfo.reviewStatus.changesRequested");
    case "blocked":
      return t("orchInfo.reviewStatus.blocked");
    default:
      return null;
  }
}

function reviewStatusTone(status: string): "is-success" | "is-warning" | "is-danger" | "" {
  switch (status) {
    case "passed":
      return "is-success";
    case "changes_requested":
      return "is-warning";
    case "blocked":
      return "is-danger";
    default:
      return "";
  }
}

function worktreeModeLabel(
  mode: OrchestrationWorkflowInfo["worktreeMode"],
  t: ReturnType<typeof useT>,
): string | null {
  if (mode === "shared") return t("orchInfo.worktree.shared");
  if (mode === "each") return t("orchInfo.worktree.each");
  return null;
}

function formatRoleConfig(role?: PlanExecuteConfig["plan"]): string | null {
  if (!role) return null;
  const parts: string[] = [];
  if (role.agent) parts.push(kindLabel(role.agent as SessionKind));
  if (role.model) parts.push(role.model);
  if (role.effort) parts.push(role.effort);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function leafName(path: string): string {
  const parts = path.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : path;
}

function SessionCard({
  session,
  inspectedSessionId,
  onOpen,
  taskHeader,
}: {
  session: OrchestrationSessionSummary;
  inspectedSessionId: string;
  onOpen: (sessionId: string) => void;
  taskHeader?: {
    name: string;
    state: string;
    round: number;
    reviewStatus: string;
    showReviewStatus: boolean;
  };
}) {
  const t = useT();
  const runtime = useTermStore((s) => s.runtimes[session.id]);
  const liveSession = useTermStore((s) => s.sessions.find((item) => item.id === session.id));
  const isCurrent = session.id === inspectedSessionId;
  const canOpen = !session.archived && !!liveSession;

  const displayStatus = runtime
    ? effectiveStatus(runtime)
    : session.permissionPending
      ? "asking"
      : session.agentState ?? (session.running ? "running" : "idle");

  const metaParts: string[] = [kindLabel(session.kind)];
  if (session.model) metaParts.push(session.model);
  if (session.effort) metaParts.push(session.effort);
  if (session.queued > 0) metaParts.push(t("orchInfo.queuedCount", session.queued));

  const taskReviewLabel =
    taskHeader?.showReviewStatus ? reviewStatusLabel(taskHeader.reviewStatus, t) : null;

  return (
    <div className={`orch-info-session-card${isCurrent ? " is-current" : ""}`}>
      {taskHeader && (
        <div className="orch-info-task-head">
          <span className="orch-info-task-name">{taskHeader.name}</span>
          <div className="orch-info-task-badges">
            <span className={`orch-info-pill ${workflowStateTone(taskHeader.state)}`}>
              {workflowStateLabel(taskHeader.state, t)}
            </span>
            <span className="orch-info-pill">{t("orchInfo.round", taskHeader.round)}</span>
            {taskReviewLabel && (
              <span className={`orch-info-pill ${reviewStatusTone(taskHeader.reviewStatus)}`}>
                {taskReviewLabel}
              </span>
            )}
          </div>
        </div>
      )}
      <div className="orch-info-session-main">
        <span className="orch-info-session-icon" aria-hidden>
          {kindIconEl(session.kind, 16)}
        </span>
        <div className="orch-info-session-info">
          <div className="orch-info-session-name-row">
            <span className="orch-info-session-name">{session.name}</span>
            {isCurrent && (
              <span className="orch-info-pill is-accent">{t("orchInfo.currentSession")}</span>
            )}
            {session.archived && (
              <span className="orch-info-pill">{t("orchInfo.archived")}</span>
            )}
            <span className="orch-info-pill">{statusLabel(displayStatus)}</span>
          </div>
          <div className="orch-info-session-meta">
            <span>{metaParts.join(" · ")}</span>
          </div>
          {session.worktreePath && (
            <div className="orch-info-session-path" title={session.worktreePath}>
              {t("orchInfo.worktreeLabel", leafName(session.worktreePath))}
            </div>
          )}
        </div>
        <div className="orch-info-session-actions">
          <CopyBtn value={session.id} label={t("orchInfo.copySessionId")} />
          <button
            type="button"
            className="vlx-btn orch-info-open-btn"
            disabled={!canOpen}
            onClick={() => onOpen(session.id)}
          >
            {t("common.open")}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Read-only modal showing orchestration workflow roles (command, review, execution, and optional
 * initiator sessions) and current workflow status for the session in `?orchestrationInfo=<id>`.
 */
export function OrchestrationInfoModal() {
  const t = useT();
  const route = useOrchestrationInfoRoute();
  const titleId = useId();
  const requestSeq = useRef(0);
  const [data, setData] = useState<OrchestrationInfoResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const load = useCallback((sessionId: string) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    setFailed(false);
    void planExecuteInfo(sessionId)
      .then((result) => {
        if (requestSeq.current !== seq) return;
        setData(result);
        setSelectedRunId((prev) =>
          prev && result.workflows.some((w) => w.id === prev)
            ? prev
            : (result.workflows[0]?.id ?? null),
        );
      })
      .catch(() => {
        if (requestSeq.current !== seq) return;
        setData(null);
        setFailed(true);
      })
      .finally(() => {
        if (requestSeq.current === seq) setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!route) {
      requestSeq.current += 1;
      setData(null);
      setFailed(false);
      setLoading(false);
      setSelectedRunId(null);
      return;
    }
    load(route.sessionId);
  }, [route, load]);

  if (!route) return null;

  const close = () => navigateOrchestrationInfo(orchestrationInfoUrl(null));
  const openTargetSession = (sessionId: string) => {
    close();
    useTermStore.getState().openSession(sessionId);
  };

  const workflows = data?.workflows ?? [];
  const activeWorkflow =
    workflows.find((w) => w.id === selectedRunId) ?? workflows[0] ?? null;

  const reviewModeText = activeWorkflow
    ? activeWorkflow.reviewEnabled === true
      ? t("orchInfo.reviewMode.enabled")
      : activeWorkflow.reviewEnabled === false
        ? t("orchInfo.reviewMode.disabled")
        : t("orchInfo.reviewMode.legacy")
    : null;
  const activeReviewStatus =
    activeWorkflow &&
    (activeWorkflow.reviewEnabled === true || activeWorkflow.reviewStatus !== "not_enabled")
      ? reviewStatusLabel(activeWorkflow.reviewStatus, t)
      : null;
  const worktreeText = activeWorkflow
    ? worktreeModeLabel(activeWorkflow.worktreeMode, t)
    : null;

  const executorCount = activeWorkflow
    ? activeWorkflow.tasks.length > 0
      ? activeWorkflow.tasks.length
      : activeWorkflow.executor
        ? 1
        : 0
    : 0;
  const showDistinctOwner =
    Boolean(activeWorkflow?.owner) &&
    activeWorkflow?.owner?.id !== activeWorkflow?.planner?.id;

  const reviewerSpec = formatRoleConfig(activeWorkflow?.config?.review);
  const executorSpec = formatRoleConfig(activeWorkflow?.config?.exec);

  return (
    <Backdrop onClose={close}>
      <section
        className="launch-dialog launch-single orch-info-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) {
            event.preventDefault();
            close();
          }
        }}
      >
        <header className="launch-header">
          <div>
            <div className="orch-info-title-row">
              <span className="orch-info-title-icon" aria-hidden>
                <Icons.planExecute size={16} />
              </span>
              <h2 id={titleId}>{t("orchInfo.title")}</h2>
            </div>
            <p>{t("orchInfo.intro")}</p>
          </div>
          <div className="launch-header-actions">
            <button
              type="button"
              className="icon-btn sm"
              title={t("orchInfo.refresh")}
              aria-label={t("orchInfo.refresh")}
              disabled={loading}
              onClick={() => load(route.sessionId)}
            >
              <Icons.restart size={14} />
            </button>
            <LaunchCloseButton onClose={close} />
          </div>
        </header>

        <div className="launch-body">
          {loading && !data ? (
            <div className="orch-info-state-box" role="status">
              {t("orchInfo.loading")}
            </div>
          ) : failed ? (
            <div className="orch-info-state-box" role="alert">
              <span>{t("orchInfo.loadFailed")}</span>
              <button
                type="button"
                className="vlx-btn"
                onClick={() => load(route.sessionId)}
              >
                {t("common.retry")}
              </button>
            </div>
          ) : !activeWorkflow ? (
            <div className="orch-info-state-box">{t("orchInfo.empty")}</div>
          ) : (
            <>
              {workflows.length > 1 && (
                <div
                  className="orch-info-tabs"
                  role="tablist"
                  aria-label={t("orchInfo.workflowsLabel")}
                >
                  {workflows.map((wf, index) => {
                    const selected = wf.id === activeWorkflow.id;
                    return (
                      <button
                        key={wf.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        className={`orch-info-tab${selected ? " is-selected" : ""}`}
                        onClick={() => setSelectedRunId(wf.id)}
                      >
                        <span className="orch-info-tab-label">
                          {t("orchInfo.workflowTab", index + 1)}
                        </span>
                        <span className={`orch-info-pill ${workflowStateTone(wf.state)}`}>
                          {workflowStateLabel(wf.state, t)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="launch-panel">
                <div className="orch-info-meta-strip">
                  <span className={`orch-info-pill ${workflowStateTone(activeWorkflow.state)}`}>
                    {workflowStateLabel(activeWorkflow.state, t)}
                  </span>
                  <span className="orch-info-pill">
                    {t("orchInfo.round", activeWorkflow.round)}
                  </span>
                  {reviewModeText && (
                    <span className="orch-info-pill">{reviewModeText}</span>
                  )}
                  {activeReviewStatus && (
                    <span
                      className={`orch-info-pill ${reviewStatusTone(activeWorkflow.reviewStatus)}`}
                    >
                      {activeReviewStatus}
                    </span>
                  )}
                  {worktreeText && (
                    <span className="orch-info-pill">{worktreeText}</span>
                  )}
                </div>
                <div className="orch-info-id-row">
                  <span className="orch-info-id-label">{t("orchInfo.workflowId")}</span>
                  <code className="orch-info-id-value" title={activeWorkflow.id}>
                    {activeWorkflow.id}
                  </code>
                  <CopyBtn value={activeWorkflow.id} label={t("orchInfo.copyWorkflowId")} />
                </div>
              </div>

              <div className="launch-panel">
                <div className="orch-info-role-group">
                  <div className="orch-info-role-header">
                    <span className="orch-info-role-title">{t("orchInfo.plannerRole")}</span>
                  </div>
                  {activeWorkflow.planner ? (
                    <SessionCard
                      session={activeWorkflow.planner}
                      inspectedSessionId={route.sessionId}
                      onOpen={openTargetSession}
                    />
                  ) : (
                    <div className="orch-info-placeholder">{t("orchInfo.sessionMissing")}</div>
                  )}
                </div>

                <div className="orch-info-role-group">
                  <div className="orch-info-role-header">
                    <span className="orch-info-role-title">{t("orchInfo.reviewerRole")}</span>
                  </div>
                  {activeWorkflow.reviewer ? (
                    <SessionCard
                      session={activeWorkflow.reviewer}
                      inspectedSessionId={route.sessionId}
                      onOpen={openTargetSession}
                    />
                  ) : activeWorkflow.reviewEnabled === true ? (
                    <div className="orch-info-placeholder">
                      <span>{t("orchInfo.reviewerPending")}</span>
                      {reviewerSpec && (
                        <span className="orch-info-placeholder-spec">{reviewerSpec}</span>
                      )}
                    </div>
                  ) : activeWorkflow.reviewEnabled === false ? (
                    <div className="orch-info-placeholder">{t("orchInfo.reviewerDisabled")}</div>
                  ) : (
                    <div className="orch-info-placeholder">{t("orchInfo.reviewerLegacy")}</div>
                  )}
                </div>

                <div className="orch-info-role-group">
                  <div className="orch-info-role-header">
                    <span className="orch-info-role-title">{t("orchInfo.executorsRole")}</span>
                    {executorCount > 0 && (
                      <span className="orch-info-role-count">
                        {t("orchInfo.executorCount", executorCount)}
                      </span>
                    )}
                  </div>
                  {activeWorkflow.tasks.length > 0 ? (
                    <div className="orch-info-session-list">
                      {activeWorkflow.tasks.map((task) =>
                        task.executor ? (
                          <SessionCard
                            key={task.runId}
                            session={task.executor}
                            inspectedSessionId={route.sessionId}
                            onOpen={openTargetSession}
                            taskHeader={{
                              name: task.name,
                              state: task.state,
                              round: task.round,
                              reviewStatus: task.reviewStatus,
                              showReviewStatus:
                                activeWorkflow.reviewEnabled === true ||
                                task.reviewStatus !== "not_enabled",
                            }}
                          />
                        ) : (
                          <div key={task.runId} className="orch-info-session-card">
                            <div className="orch-info-task-head">
                              <span className="orch-info-task-name">{task.name}</span>
                              <div className="orch-info-task-badges">
                                <span className={`orch-info-pill ${workflowStateTone(task.state)}`}>
                                  {workflowStateLabel(task.state, t)}
                                </span>
                                <span className="orch-info-pill">
                                  {t("orchInfo.round", task.round)}
                                </span>
                              </div>
                            </div>
                            <span className="launch-hint">{t("orchInfo.executorPending")}</span>
                          </div>
                        ),
                      )}
                    </div>
                  ) : activeWorkflow.executor ? (
                    <SessionCard
                      session={activeWorkflow.executor}
                      inspectedSessionId={route.sessionId}
                      onOpen={openTargetSession}
                    />
                  ) : (
                    <div className="orch-info-placeholder">
                      <span>{t("orchInfo.executorPending")}</span>
                      {executorSpec && (
                        <span className="orch-info-placeholder-spec">{executorSpec}</span>
                      )}
                    </div>
                  )}
                </div>

                {showDistinctOwner && activeWorkflow.owner && (
                  <div className="orch-info-role-group">
                    <div className="orch-info-role-header">
                      <span className="orch-info-role-title">{t("orchInfo.ownerRole")}</span>
                    </div>
                    <SessionCard
                      session={activeWorkflow.owner}
                      inspectedSessionId={route.sessionId}
                      onOpen={openTargetSession}
                    />
                  </div>
                )}
              </div>

              {(activeWorkflow.task.trim() || activeWorkflow.summary.trim()) && (
                <div className="launch-panel">
                  {activeWorkflow.task.trim() && (
                    <div className="orch-info-role-group">
                      <span className="orch-info-role-title">{t("orchInfo.taskLabel")}</span>
                      <p className="orch-info-text-block">{activeWorkflow.task}</p>
                    </div>
                  )}
                  {activeWorkflow.summary.trim() && (
                    <div className="orch-info-role-group">
                      <span className="orch-info-role-title">{t("orchInfo.summaryLabel")}</span>
                      <p className="orch-info-text-block">{activeWorkflow.summary}</p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <footer className="launch-footer">
          <span className="launch-hint">{t("orchInfo.footerHint")}</span>
          <div className="launch-actions">
            <button type="button" className="vlx-btn vlx-btn-primary" onClick={close}>
              {t("common.close")}
            </button>
          </div>
        </footer>
      </section>
    </Backdrop>
  );
}
