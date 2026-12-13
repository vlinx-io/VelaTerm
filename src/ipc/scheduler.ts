//! IPC client wrappers and event listener for the built-in scheduled task engine.

import { invoke, listen, type UnlistenFn } from "./transport";

export type ScheduledTaskKind = "command" | "agent";
export type ScheduleKind = "cron" | "interval" | "once";
export type MissedRunPolicy = "skip" | "run_once";
export type AgentSessionMode = "new" | "reuse";
export type ScheduledRunStatus = "running" | "success" | "error" | "cancelled" | "timeout";

export interface ScheduledTask {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  taskKind: ScheduledTaskKind;
  scheduleKind: ScheduleKind;
  cronExpr: string | null;
  intervalSecs: number | null;
  onceAt: number | null;
  missedPolicy: MissedRunPolicy;
  projectId: string | null;
  cwd: string | null;
  command: string | null;
  shell: string | null;
  env: Record<string, string>;
  timeoutSecs: number;
  agentKind: string | null;
  agentPrompt: string | null;
  agentModel: string | null;
  agentEffort: string | null;
  agentPermissionMode: string | null;
  sessionMode: AgentSessionMode;
  targetSessionId: string | null;
  nextRunAt: number | null;
  lastRunAt: number | null;
  lastStatus: ScheduledRunStatus | null;
  lastRunId: string | null;
  lastError: string | null;
  runCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface ScheduledTaskRun {
  id: string;
  taskId: string;
  triggerSource: "schedule" | "manual" | "catchup" | "cli" | string;
  status: ScheduledRunStatus;
  startedAt: number;
  finishedAt: number | null;
  durationMs: number | null;
  exitCode: number | null;
  output: string;
  error: string | null;
  sessionId: string | null;
}

export interface ScheduledTaskInput {
  name: string;
  description?: string;
  enabled: boolean;
  taskKind: ScheduledTaskKind;
  scheduleKind: ScheduleKind;
  cronExpr?: string | null;
  intervalSecs?: number | null;
  onceAt?: number | null;
  missedPolicy: MissedRunPolicy;
  projectId?: string | null;
  cwd?: string | null;
  command?: string | null;
  shell?: string | null;
  env?: Record<string, string>;
  timeoutSecs?: number;
  agentKind?: string | null;
  agentPrompt?: string | null;
  agentModel?: string | null;
  agentEffort?: string | null;
  agentPermissionMode?: string | null;
  sessionMode?: AgentSessionMode;
  targetSessionId?: string | null;
}

export interface CronPreviewResult {
  valid: boolean;
  nextRuns: number[];
}

export function listScheduledTasks(): Promise<ScheduledTask[]> {
  return invoke<ScheduledTask[]>("scheduler_list");
}

export function getScheduledTask(
  id: string,
): Promise<{ task: ScheduledTask; runs: ScheduledTaskRun[] }> {
  return invoke<{ task: ScheduledTask; runs: ScheduledTaskRun[] }>("scheduler_get", { id });
}

export function createScheduledTask(input: ScheduledTaskInput): Promise<ScheduledTask> {
  return invoke<ScheduledTask>("scheduler_create", { input });
}

export function updateScheduledTask(
  id: string,
  input: ScheduledTaskInput,
): Promise<ScheduledTask> {
  return invoke<ScheduledTask>("scheduler_update", { id, input });
}

export function toggleScheduledTask(id: string, enabled: boolean): Promise<ScheduledTask> {
  return invoke<ScheduledTask>("scheduler_toggle", { id, enabled });
}

export function deleteScheduledTask(id: string): Promise<{ ok: boolean }> {
  return invoke<{ ok: boolean }>("scheduler_delete", { id });
}

export function runScheduledTaskNow(id: string): Promise<ScheduledTaskRun> {
  return invoke<ScheduledTaskRun>("scheduler_run_now", { id });
}

export function cancelScheduledRun(runId: string): Promise<{ ok: boolean }> {
  return invoke<{ ok: boolean }>("scheduler_cancel_run", { runId });
}

export function listScheduledRuns(
  taskId?: string | null,
  limit = 50,
): Promise<ScheduledTaskRun[]> {
  return invoke<ScheduledTaskRun[]>("scheduler_runs", {
    taskId: taskId || null,
    limit,
  });
}

export function previewCronExpression(expr: string, count = 5): Promise<CronPreviewResult> {
  return invoke<CronPreviewResult>("scheduler_preview_cron", { expr, count });
}

export function onSchedulerChanged(
  cb: (payload: { taskId?: string | null }) => void,
): Promise<UnlistenFn> {
  return listen<{ taskId?: string | null }>("scheduler://changed", (payload) => cb(payload ?? {}));
}
