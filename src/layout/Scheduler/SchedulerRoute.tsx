//! Center-pane workbench for the built-in Scheduled Tasks view (`?scheduler=overview|new|task/<id>|edit/<id>`).

import { useCallback, useEffect, useMemo, useState } from "react";
import Icons from "../../components/Icons";
import { useT } from "../../i18n";
import {
  cancelScheduledRun,
  deleteScheduledTask,
  getScheduledTask,
  onSchedulerChanged,
  runScheduledTaskNow,
  toggleScheduledTask,
  type ScheduledTask,
  type ScheduledTaskRun,
} from "../../ipc/scheduler";
import { useTermStore } from "../../store/termStore";
import type { SessionKind } from "../../types";
import { CopyBtn } from "../sessionMenuShared";
import { assistantLabel, kindIconEl } from "../sessionViewers/sessionMeta";
import {
  formatDateTime,
  formatDuration,
  formatScheduleSummary,
  formatShortDateTime,
} from "./formatters";
import {
  readSchedulerRoute,
  schedulerNavigate,
  schedulerUrl,
  useSchedulerLocation,
} from "./navigation";
import { TaskForm } from "./TaskForm";
import { useRecentScheduledRuns, useScheduledTasks } from "./useScheduledTasks";
import "./scheduler.css";

function statusLabel(t: ReturnType<typeof useT>, status: string | null | undefined): string {
  switch (status) {
    case "running":
      return t("scheduler.status.running");
    case "success":
      return t("scheduler.status.success");
    case "error":
      return t("scheduler.status.error");
    case "cancelled":
      return t("scheduler.status.cancelled");
    case "timeout":
      return t("scheduler.status.timeout");
    default:
      return t("scheduler.statusScheduled");
  }
}

export function SchedulerRoute() {
  const location = useSchedulerLocation();
  const route = readSchedulerRoute(location);
  if (!route) return null;

  return (
    <div className="sched-stage">
      <div className="sched-page">
        {route.view === "overview" && <OverviewPage />}
        {route.view === "new" && (
          <TaskForm
            presetKind={route.presetKind}
            onSaved={(task) => schedulerNavigate(schedulerUrl(`task/${task.id}`))}
            onCancel={() => schedulerNavigate(schedulerUrl("overview"))}
          />
        )}
        {route.view === "edit" && <EditPage taskId={route.taskId} />}
        {route.view === "task" && <DetailPage taskId={route.taskId} />}
      </div>
    </div>
  );
}

function OverviewPage() {
  const t = useT();
  const { tasks, loading, error } = useScheduledTasks(true);
  const { runs } = useRecentScheduledRuns(null, 20, true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  const stats = useMemo(() => {
    let enabled = 0;
    let running = 0;
    let failed = 0;
    for (const task of tasks) {
      if (task.enabled) enabled++;
      if (task.lastStatus === "running") running++;
      if (task.lastStatus === "error" || task.lastStatus === "timeout") failed++;
    }
    return { total: tasks.length, enabled, running, failed };
  }, [tasks]);

  const tasksById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);

  const openSession = (sessionId: string) => {
    schedulerNavigate(schedulerUrl(null));
    useTermStore.getState().openSession(sessionId);
  };

  const handleRunNow = async (task: ScheduledTask) => {
    setActionError(null);
    try {
      await runScheduledTaskNow(task.id);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleToggle = async (task: ScheduledTask) => {
    setActionError(null);
    try {
      await toggleScheduledTask(task.id, !task.enabled);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="sched-stack">
      <div className="sched-page-header">
        <div className="sched-header-left">
          <h1 className="sched-page-title">{t("scheduler.title")}</h1>
          <p className="sched-page-sub">{t("scheduler.subtitle")}</p>
        </div>
        <div className="sched-header-actions">
          <button
            type="button"
            className="vlx-btn"
            onClick={() => schedulerNavigate(schedulerUrl("new", { schedulerKind: "command" }))}
          >
            <Icons.terminal size={14} />
            {t("scheduler.newCommandTask")}
          </button>
          <button
            type="button"
            className="vlx-btn vlx-btn-primary"
            onClick={() => schedulerNavigate(schedulerUrl("new", { schedulerKind: "agent" }))}
          >
            <Icons.bot size={14} />
            {t("scheduler.newAgentTask")}
          </button>
        </div>
      </div>

      {(error || actionError) && (
        <div className="sched-alert-error" role="alert">
          {actionError || error}
        </div>
      )}

      <div className="sched-kpi-grid">
        <div className="sched-kpi">
          <span className="sched-kpi-label">{t("scheduler.kpiTotal")}</span>
          <span className="sched-kpi-value">{stats.total}</span>
        </div>
        <div className="sched-kpi">
          <span className="sched-kpi-label">{t("scheduler.kpiEnabled")}</span>
          <span className="sched-kpi-value">{stats.enabled}</span>
        </div>
        <div className="sched-kpi">
          <span className="sched-kpi-label">{t("scheduler.kpiRunning")}</span>
          <span className="sched-kpi-value is-running">{stats.running}</span>
        </div>
        <div className="sched-kpi">
          <span className="sched-kpi-label">{t("scheduler.kpiFailed")}</span>
          <span className="sched-kpi-value is-error">{stats.failed}</span>
        </div>
      </div>

      <div className="sched-card">
        <div className="sched-section-head">
          <div className="sched-section-title">{t("scheduler.tasksHeading")}</div>
        </div>
        {loading && tasks.length === 0 ? (
          <div className="sched-empty-block">{t("common.loading")}</div>
        ) : tasks.length === 0 ? (
          <div className="sched-empty-block">
            <div className="sched-empty-title">{t("scheduler.emptyTitle")}</div>
            <p className="sched-empty-desc">{t("scheduler.emptyDesc")}</p>
            <div className="sched-header-actions">
              <button
                type="button"
                className="vlx-btn"
                onClick={() => schedulerNavigate(schedulerUrl("new", { schedulerKind: "command" }))}
              >
                <Icons.terminal size={14} />
                {t("scheduler.newCommandTask")}
              </button>
              <button
                type="button"
                className="vlx-btn vlx-btn-primary"
                onClick={() => schedulerNavigate(schedulerUrl("new", { schedulerKind: "agent" }))}
              >
                <Icons.bot size={14} />
                {t("scheduler.newAgentTask")}
              </button>
            </div>
          </div>
        ) : (
          <div className="sched-task-list">
            {tasks.map((task) => (
              <div key={task.id} className={"sched-task-row" + (!task.enabled ? " is-paused" : "")}>
                <button
                  type="button"
                  className="sched-task-row-main"
                  onClick={() => schedulerNavigate(schedulerUrl(`task/${task.id}`))}
                >
                  <span className="sched-row-icon" aria-hidden="true">
                    {task.taskKind === "agent" && task.agentKind
                      ? kindIconEl(task.agentKind as SessionKind, 16)
                      : <Icons.terminal size={16} />}
                  </span>
                  <div className="sched-task-row-info">
                    <div className="sched-task-row-title-line">
                      <span className="sched-task-row-name">{task.name}</span>
                      <span className={`sched-badge kind-${task.taskKind}`}>
                        {task.taskKind === "agent" && task.agentKind
                          ? assistantLabel(task.agentKind as SessionKind)
                          : t("scheduler.kindCommand")}
                      </span>
                      {!task.enabled && (
                        <span className="sched-badge is-paused">{t("scheduler.statusPaused")}</span>
                      )}
                      {task.lastStatus && (
                        <span className={`sched-badge status-${task.lastStatus}`}>
                          {statusLabel(t, task.lastStatus)}
                        </span>
                      )}
                    </div>
                    <div className="sched-task-row-meta">
                      <span className="sched-mono">{formatScheduleSummary(t, task)}</span>
                      {task.enabled && task.nextRunAt && (
                        <span>
                          {t("scheduler.nextRun")}: {formatShortDateTime(task.nextRunAt)}
                        </span>
                      )}
                      {task.lastRunAt && (
                        <span>
                          {t("scheduler.lastRun")}: {formatShortDateTime(task.lastRunAt)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
                <div className="sched-task-row-actions">
                  <button
                    type="button"
                    className="vlx-btn"
                    disabled={task.lastStatus === "running"}
                    onClick={() => void handleRunNow(task)}
                  >
                    {t("scheduler.runNow")}
                  </button>
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => void handleToggle(task)}
                  >
                    {task.enabled ? t("scheduler.disable") : t("scheduler.enable")}
                  </button>
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => schedulerNavigate(schedulerUrl(`edit/${task.id}`))}
                  >
                    {t("common.edit")}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {runs.length > 0 && (
        <div className="sched-card">
          <div className="sched-section-title">{t("scheduler.recentRunsHeading")}</div>
          <RunHistoryList
            runs={runs}
            tasksById={tasksById}
            expandedRunId={expandedRunId}
            onToggleExpand={(id) => setExpandedRunId((cur) => (cur === id ? null : id))}
            onOpenSession={openSession}
            onCancel={(runId) => void cancelScheduledRun(runId).catch((e) => setActionError(String(e)))}
          />
        </div>
      )}
    </div>
  );
}

function EditPage({ taskId }: { taskId: string }) {
  const t = useT();
  const [task, setTask] = useState<ScheduledTask | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void getScheduledTask(taskId)
      .then((res) => {
        if (alive) setTask(res.task);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      alive = false;
    };
  }, [taskId]);

  if (error) {
    return (
      <div className="sched-stack">
        <div className="sched-alert-error" role="alert">{error}</div>
        <button
          type="button"
          className="vlx-btn"
          onClick={() => schedulerNavigate(schedulerUrl("overview"))}
        >
          {t("scheduler.back")}
        </button>
      </div>
    );
  }
  if (!task) return <div className="sched-empty-block">{t("common.loading")}</div>;

  return (
    <TaskForm
      initialTask={task}
      onSaved={(saved) => schedulerNavigate(schedulerUrl(`task/${saved.id}`))}
      onCancel={() => schedulerNavigate(schedulerUrl(`task/${task.id}`))}
    />
  );
}

function DetailPage({ taskId }: { taskId: string }) {
  const t = useT();
  const projects = useTermStore((s) => s.projects);
  const [task, setTask] = useState<ScheduledTask | null>(null);
  const [runs, setRuns] = useState<ScheduledTaskRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await getScheduledTask(taskId);
      setTask(res.task);
      setRuns(res.runs);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    setLoading(true);
    setConfirmDelete(false);
    void load();
    let alive = true;
    let unlisten: (() => void) | undefined;
    void onSchedulerChanged((payload) => {
      if (!alive) return;
      if (payload.taskId && payload.taskId !== taskId) return;
      void load();
    })
      .then((fn) => {
        if (alive) unlisten = fn;
        else fn();
      })
      .catch(() => {});
    return () => {
      alive = false;
      unlisten?.();
    };
  }, [taskId, load]);

  const openSession = (sessionId: string) => {
    schedulerNavigate(schedulerUrl(null));
    useTermStore.getState().openSession(sessionId);
  };

  if (loading && !task) {
    return <div className="sched-empty-block">{t("common.loading")}</div>;
  }
  if (error || !task) {
    return (
      <div className="sched-stack">
        <div className="sched-alert-error" role="alert">
          {error || t("scheduler.taskNotFound")}
        </div>
        <div>
          <button
            type="button"
            className="vlx-btn"
            onClick={() => schedulerNavigate(schedulerUrl("overview"))}
          >
            {t("scheduler.back")}
          </button>
        </div>
      </div>
    );
  }

  const projectName = task.projectId
    ? projects.find((p) => p.id === task.projectId)?.name ?? task.projectId
    : null;
  const activeRun = runs.find((r) => r.status === "running") ?? null;

  return (
    <div className="sched-stack">
      <div className="sched-page-header">
        <div className="sched-header-left">
          <button
            type="button"
            className="vlx-btn"
            onClick={() => schedulerNavigate(schedulerUrl("overview"))}
          >
            <Icons.arrowLeft size={14} />
            {t("scheduler.overview")}
          </button>
          <div className="sched-detail-title-group">
            <div className="sched-task-row-title-line">
              <span className="sched-row-icon" aria-hidden="true">
                {task.taskKind === "agent" && task.agentKind
                  ? kindIconEl(task.agentKind as SessionKind, 18)
                  : <Icons.terminal size={18} />}
              </span>
              <h1 className="sched-page-title">{task.name}</h1>
              {!task.enabled && (
                <span className="sched-badge is-paused">{t("scheduler.statusPaused")}</span>
              )}
              {task.lastStatus && (
                <span className={`sched-badge status-${task.lastStatus}`}>
                  {statusLabel(t, task.lastStatus)}
                </span>
              )}
            </div>
            {task.description && <p className="sched-page-sub">{task.description}</p>}
          </div>
        </div>
        <div className="sched-header-actions">
          {activeRun ? (
            <button
              type="button"
              className="vlx-btn"
              onClick={() =>
                void cancelScheduledRun(activeRun.id).catch((e) => setActionError(String(e)))
              }
            >
              {t("scheduler.cancelRun")}
            </button>
          ) : (
            <button
              type="button"
              className="vlx-btn vlx-btn-primary"
              onClick={() =>
                void runScheduledTaskNow(task.id).catch((e) => setActionError(String(e)))
              }
            >
              {t("scheduler.runNow")}
            </button>
          )}
          <button
            type="button"
            className="vlx-btn"
            onClick={() =>
              void toggleScheduledTask(task.id, !task.enabled).catch((e) =>
                setActionError(String(e)),
              )
            }
          >
            {task.enabled ? t("scheduler.disable") : t("scheduler.enable")}
          </button>
          <button
            type="button"
            className="vlx-btn"
            onClick={() => schedulerNavigate(schedulerUrl(`edit/${task.id}`))}
          >
            {t("common.edit")}
          </button>
          {confirmDelete ? (
            <button
              type="button"
              className="vlx-btn sched-btn-danger"
              onClick={() =>
                void deleteScheduledTask(task.id)
                  .then(() => schedulerNavigate(schedulerUrl("overview"), true))
                  .catch((e) => setActionError(String(e)))
              }
            >
              {t("scheduler.confirmDelete")}
            </button>
          ) : (
            <button
              type="button"
              className="vlx-btn"
              onClick={() => setConfirmDelete(true)}
            >
              {t("common.delete")}
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="sched-alert-error" role="alert">
          {actionError}
        </div>
      )}

      <div className="sched-card">
        <div className="sched-section-title">{t("scheduler.configHeading")}</div>
        <div className="sched-meta-grid">
          <div className="sched-meta-cell">
            <span className="sched-meta-key">{t("scheduler.sectionSchedule")}</span>
            <span className="sched-meta-val sched-mono">{formatScheduleSummary(t, task)}</span>
          </div>
          <div className="sched-meta-cell">
            <span className="sched-meta-key">{t("scheduler.nextRun")}</span>
            <span className="sched-meta-val">
              {task.enabled ? formatDateTime(task.nextRunAt) : t("scheduler.statusPaused")}
            </span>
          </div>
          <div className="sched-meta-cell">
            <span className="sched-meta-key">{t("scheduler.fieldMissedPolicy")}</span>
            <span className="sched-meta-val">
              {task.missedPolicy === "run_once"
                ? t("scheduler.missedRunOnce")
                : t("scheduler.missedSkip")}
            </span>
          </div>
          <div className="sched-meta-cell">
            <span className="sched-meta-key">{t("scheduler.runCount")}</span>
            <span className="sched-meta-val">{task.runCount}</span>
          </div>
          {projectName && (
            <div className="sched-meta-cell">
              <span className="sched-meta-key">{t("scheduler.fieldProject")}</span>
              <span className="sched-meta-val">{projectName}</span>
            </div>
          )}
          {task.cwd && (
            <div className="sched-meta-cell">
              <span className="sched-meta-key">{t("scheduler.fieldCwd")}</span>
              <span className="sched-meta-val sched-mono">{task.cwd}</span>
            </div>
          )}
          {task.taskKind === "agent" && task.agentKind && (
            <>
              <div className="sched-meta-cell">
                <span className="sched-meta-key">{t("scheduler.fieldAgent")}</span>
                <span className="sched-meta-val">
                  {assistantLabel(task.agentKind as SessionKind)}
                  {task.agentModel ? ` · ${task.agentModel}` : ""}
                  {task.agentEffort ? ` (${task.agentEffort})` : ""}
                </span>
              </div>
              <div className="sched-meta-cell">
                <span className="sched-meta-key">{t("scheduler.fieldSessionMode")}</span>
                <span className="sched-meta-val">
                  {task.sessionMode === "reuse"
                    ? t("scheduler.sessionModeReuse")
                    : t("scheduler.sessionModeNew")}
                </span>
              </div>
            </>
          )}
        </div>

        {task.taskKind === "command" && task.command && (
          <div className="sched-code-block">
            <div className="sched-code-head">
              <span>{t("scheduler.fieldCommand")}</span>
              <CopyBtn value={task.command} />
            </div>
            <pre className="sched-code-pre">{task.command}</pre>
          </div>
        )}

        {task.taskKind === "agent" && task.agentPrompt && (
          <div className="sched-code-block">
            <div className="sched-code-head">
              <span>{t("scheduler.fieldPrompt")}</span>
              <div className="sched-header-actions">
                {task.sessionMode === "reuse" && task.targetSessionId && (
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => openSession(task.targetSessionId!)}
                  >
                    {t("scheduler.openSession")}
                  </button>
                )}
                <CopyBtn value={task.agentPrompt} />
              </div>
            </div>
            <pre className="sched-code-pre sched-prose-pre">{task.agentPrompt}</pre>
          </div>
        )}
      </div>

      <div className="sched-card">
        <div className="sched-section-title">{t("scheduler.historyHeading")}</div>
        {runs.length === 0 ? (
          <div className="sched-empty-block">{t("scheduler.noRunsYet")}</div>
        ) : (
          <RunHistoryList
            runs={runs}
            expandedRunId={expandedRunId}
            onToggleExpand={(id) => setExpandedRunId((cur) => (cur === id ? null : id))}
            onOpenSession={openSession}
            onCancel={(runId) =>
              void cancelScheduledRun(runId).catch((e) => setActionError(String(e)))
            }
          />
        )}
      </div>
    </div>
  );
}

function RunHistoryList({
  runs,
  tasksById,
  expandedRunId,
  onToggleExpand,
  onOpenSession,
  onCancel,
}: {
  runs: ScheduledTaskRun[];
  tasksById?: Map<string, ScheduledTask>;
  expandedRunId: string | null;
  onToggleExpand: (runId: string) => void;
  onOpenSession: (sessionId: string) => void;
  onCancel: (runId: string) => void;
}) {
  const t = useT();
  return (
    <div className="sched-run-list">
      {runs.map((run) => {
        const expanded = expandedRunId === run.id;
        const task = tasksById?.get(run.taskId);
        const hasBody = Boolean(run.output || run.error);
        return (
          <div key={run.id} className="sched-run-item">
            <div className="sched-run-head">
              <button
                type="button"
                className="sched-run-summary"
                onClick={() => hasBody && onToggleExpand(run.id)}
              >
                <span className={`sched-badge status-${run.status}`}>
                  {statusLabel(t, run.status)}
                </span>
                {task && <span className="sched-run-task-name">{task.name}</span>}
                <span className="sched-run-time">{formatDateTime(run.startedAt)}</span>
                <span className="sched-run-meta">
                  {t(`scheduler.trigger.${run.triggerSource}` as Parameters<typeof t>[0])}
                  {run.durationMs != null ? ` · ${formatDuration(run.durationMs)}` : ""}
                  {run.exitCode != null ? ` · exit ${run.exitCode}` : ""}
                </span>
              </button>
              <div className="sched-run-actions">
                {run.sessionId && (
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => onOpenSession(run.sessionId!)}
                  >
                    {t("scheduler.openSession")}
                  </button>
                )}
                {run.status === "running" && (
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => onCancel(run.id)}
                  >
                    {t("scheduler.cancelRun")}
                  </button>
                )}
                {hasBody && (
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => onToggleExpand(run.id)}
                  >
                    {expanded ? t("scheduler.hideOutput") : t("scheduler.showOutput")}
                  </button>
                )}
              </div>
            </div>
            {expanded && (
              <div className="sched-run-body">
                {run.error && <div className="sched-inline-error">{run.error}</div>}
                {run.output && (
                  <div className="sched-code-block">
                    <div className="sched-code-head">
                      <span>{t("scheduler.outputLabel")}</span>
                      <CopyBtn value={run.output} />
                    </div>
                    <pre className="sched-code-pre">{run.output}</pre>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
