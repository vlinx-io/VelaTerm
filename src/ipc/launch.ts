//! Backend-owned choices and argument handling for child-session launch dialogs.

import { invoke } from "./transport";
import type { AgentKind } from "../types";

export interface LaunchOption {
  supportsPlanExecute: boolean;
  supportsReferSummary: boolean;
  id: AgentKind | "terminal";
  label: string;
  acceptsTask: boolean;
  effortFlag: string | null;
  effortLevels: string[];
  installed?: boolean;
}

export const launchOptions = () => invoke<LaunchOption[]>("launch_options");

export interface PlanExecuteContext {
  projectId: string;
  groupId: string | null;
  parentSessionId: string | null;
}

export type PlanExecuteConfig = NonNullable<import("./events").SpawnRequest["planExecute"]>;
export interface SplitTask { name: string; prompt: string; config: PlanExecuteConfig["exec"] }
export interface SplitProposal {
  runId: string; proposalId: string; state: string; tasks: SplitTask[];
  plannerId: string; plannerName: string; cwd: string | null; task: string;
  run: { id: string; state: string; summary: string; config?: PlanExecuteConfig };
  executionTasks: { name: string; prompt: string; run: { id: string; state: string; executorId: string | null } }[];
}
export const pendingSplitProposals = () => invoke<string[]>("plan_execute_split_pending");
export const readSplitProposal = (runId: string) => invoke<SplitProposal>("plan_execute_split_read", { runId });
export const confirmSplitProposal = (request: {runId: string; proposalId: string; tasks: SplitTask[]}) =>
  invoke<{ tasks: SplitProposal["executionTasks"]; errors: { runId: string; error: string }[] }>("plan_execute_split_confirm", { request });
export const cancelSplitProposal = (runId: string, proposalId: string) => invoke<SplitProposal>("plan_execute_split_cancel", { runId, proposalId });
export interface PlanExecutePreparation {
  config: PlanExecuteConfig;
  cwd: string | null;
  worktree: boolean;
  locationNames: string[];
}

export const preparePlanExecute = (context: PlanExecuteContext) =>
  invoke<PlanExecutePreparation>("plan_execute_prepare", { context });

export interface BindExistingRunSummary {
  id: string;
  state: string;
  round: number;
  splitTasks: boolean;
  taskCount: number;
  activeTaskCount?: number;
  remainingSlots: number;
  reviewEnabled: boolean | null;
  reviewStatus: string;
  config: PlanExecuteConfig;
}

export interface BindSessionCandidate {
  id: string;
  projectId: string;
  groupId: string | null;
  parentSessionId: string | null;
  name: string;
  kind: import("../types").SessionKind;
  engine: import("../types").SessionEngine;
  cwd: string | null;
  worktreePath: string | null;
  eligible: boolean;
  ineligibleReason: "unsupported_agent" | "not_chat" | null;
  activeRole: "planner" | "executor" | "reviewer" | null;
  extendablePlanner: boolean;
  existingRun: BindExistingRunSummary | null;
}

export interface PlanExecuteBindPreparation {
  plannerId: string;
  executorIds: string[];
  candidates: BindSessionCandidate[];
  defaultConfig: PlanExecuteConfig;
}

export interface PlanExecuteBindRequest {
  requestId: string;
  plannerId: string;
  executorIds: string[];
  prompt: string;
  images?: import("./chat").ChatImage[];
  reparentExecutors: boolean;
  config: PlanExecuteConfig;
}

export interface PlanExecuteBindResult {
  planner: import("../types").Session;
  run: { id: string; state: string; summary: string; config?: PlanExecuteConfig };
  tasks: SplitProposal["executionTasks"];
  delivery: { delivery: string; error?: string; messageId?: string; targetSessionId?: string };
}

export const preparePlanExecuteBind = (
  sessionIds: string[],
  mode?: "auto" | "executors",
) =>
  invoke<PlanExecuteBindPreparation>("plan_execute_bind_prepare", {
    sessionIds,
    ...(mode ? { mode } : {}),
  });

export const bindPlanExecute = (request: PlanExecuteBindRequest) =>
  invoke<PlanExecuteBindResult>("plan_execute_bind", { request });

export type OrchestrationRole = "planner" | "reviewer" | "executor" | "owner";

export interface OrchestrationSessionSummary {
  id: string;
  name: string;
  kind: import("../types").SessionKind;
  engine: import("../types").SessionEngine;
  cwd: string | null;
  worktreePath: string | null;
  archived: boolean;
  model: string | null;
  effort: string | null;
  running: boolean;
  agentState: import("../types").AgentState | null;
  permissionPending: boolean;
  queued: number;
}

export interface OrchestrationTaskInfo {
  runId: string;
  name: string;
  state: string;
  round: number;
  reviewStatus: string;
  summary: string;
  summaryTruncated: boolean;
  executor: OrchestrationSessionSummary | null;
}

export interface OrchestrationWorkflowInfo {
  id: string;
  state: string;
  round: number;
  reviewEnabled: boolean | null;
  reviewStatus: string;
  splitTasks: boolean;
  worktreeMode: "none" | "shared" | "each" | null;
  task: string;
  summary: string;
  summaryTruncated: boolean;
  config: PlanExecuteConfig;
  currentRoles: OrchestrationRole[];
  planner: OrchestrationSessionSummary | null;
  reviewer: OrchestrationSessionSummary | null;
  owner: OrchestrationSessionSummary | null;
  executor: OrchestrationSessionSummary | null;
  tasks: OrchestrationTaskInfo[];
}

export interface OrchestrationInfoResult {
  sessionId: string;
  workflows: OrchestrationWorkflowInfo[];
}

export const planExecuteInfo = (sessionId: string) =>
  invoke<OrchestrationInfoResult>("plan_execute_info", { sessionId });

export const createPlanExecute = (request: {
  requestId: string; context: PlanExecuteContext; prompt: string; cwd: string | null;
  worktree: boolean; config: PlanExecuteConfig; images?: import("./chat").ChatImage[];
}) => invoke<{ planner: import("../types").Session; run: { id: string; state: string; summary: string } }>("plan_execute_create", { request });

export const startPlanExecute = (request: import("./events").SpawnRequest) =>
  invoke<{ planner: import("../types").Session; run: { id: string; state: string; summary: string } }>("plan_execute_start", { request });

export const planExecuteDefaults = (parentSessionId: string, config: NonNullable<import("./events").SpawnRequest["planExecute"]>) =>
  invoke<NonNullable<import("./events").SpawnRequest["planExecute"]>>("plan_execute_defaults", { parentSessionId, config });
export const launchSelection = (kind: string, args?: string | null) =>
  invoke<{ model: string; effort: string }>("launch_selection", {
    kind,
    args: args ?? null,
  });

/** Null inherits an argument; an empty string explicitly removes it. */
export const applyLaunchArgs = (
  kind: string,
  args: string | null,
  model?: string | null,
  effort?: string | null,
) =>
  invoke<string | null>("apply_launch_args", {
    kind,
    args,
    model: model ?? null,
    effort: effort ?? null,
  });


export interface LaunchModelContext { parentSessionId?: string | null; cwd?: string | null; execPath?: string | null; inheritArgs?: boolean }
export interface LaunchModel { id: string; label: string; effortLevels: string[]; description?: string; largeContext?: boolean }
export interface LaunchModelCatalog { models: LaunchModel[]; effortLevels: string[] }
export const launchModels = (kind: string, context: LaunchModelContext) =>
  invoke<LaunchModelCatalog>("launch_models", { kind, context });

export interface AgentSessionSelection { kind?: AgentKind; presetId?: string }
export interface AgentSessionContext {
  projectId: string | null;
  groupId: string | null;
  activeSessionId: string | null;
  placement: "sibling" | "child";
}
export interface NewAgentSessionRequest extends AgentSessionSelection {
  requestId: string;
  context: AgentSessionContext;
  /** Choices from the New Session tab; omitted values keep the agent's defaults. */
  engine?: import("../types").SessionEngine;
  model?: string;
  effort?: string;
  permissionMode?: string;
  /** Run the session in a new worktree branched from the location's folder. */
  worktree?: boolean;
  /** Name the new worktree's folder and branch are derived from; omitted uses the session name. */
  worktreeName?: string;
  /** Existing worktree directory to bind the session to; superseded when `worktree` creates a new one. */
  worktreePath?: string;
  /** Explicit session title; omitted falls back to preset name, prompt prefix, or numbered label. */
  name?: string;
  /** Explicit working directory (for example, a nested Git repository selected in the Git panel). */
  cwd?: string;
  /** First task: sent as the first message of a conversation; a terminal session's client passes it at launch. */
  prompt?: string;
}
export interface AgentSessionPreparation {
  context: AgentSessionContext;
  options: LaunchOption[];
  presets: import("../types").AgentPreset[];
  locationNames: string[];
}
export const prepareAgentSession = (context: AgentSessionContext) =>
  invoke<AgentSessionPreparation>("agent_session_prepare", { context });
export const createAgentSession = (request: NewAgentSessionRequest) =>
  invoke<import("../types").Session>("agent_session_create", { request });
