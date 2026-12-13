//! Create and edit form for both regular shell command tasks and native Chat agent scheduled tasks.

import { useEffect, useMemo, useState } from "react";
import AgentSelect from "../../components/AgentSelect";
import { AgentPermissionSelect } from "../../components/AgentPermissionSelect";
import { Field, FieldStack } from "../../components/Field";
import Icons from "../../components/Icons";
import { ModelEffortFields, useLaunchOptions } from "../../components/LaunchFields";
import Select from "../../components/Select";
import { useT } from "../../i18n";
import {
  createScheduledTask,
  previewCronExpression,
  updateScheduledTask,
  type AgentSessionMode,
  type MissedRunPolicy,
  type ScheduleKind,
  type ScheduledTask,
  type ScheduledTaskInput,
  type ScheduledTaskKind,
} from "../../ipc/scheduler";
import { LocationField } from "../../remote/LocationField";
import { useTermStore } from "../../store/termStore";
import { isVirtualProject, projectRoot, supportsChatEngine, type SessionKind } from "../../types";
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from "./formatters";

type IntervalUnit = "minutes" | "hours" | "days";

const CRON_PRESETS: Array<{ expr: string; labelKey: "scheduler.preset5m" | "scheduler.presetHourly" | "scheduler.presetDaily9" | "scheduler.presetWeekdays9" | "scheduler.presetWeeklyMon" }> = [
  { expr: "*/5 * * * *", labelKey: "scheduler.preset5m" },
  { expr: "0 * * * *", labelKey: "scheduler.presetHourly" },
  { expr: "0 9 * * *", labelKey: "scheduler.presetDaily9" },
  { expr: "0 9 * * 1-5", labelKey: "scheduler.presetWeekdays9" },
  { expr: "0 9 * * 1", labelKey: "scheduler.presetWeeklyMon" },
];

function decomposeInterval(secs: number | null | undefined): { value: string; unit: IntervalUnit } {
  const s = secs ?? 3600;
  if (s >= 86400 && s % 86400 === 0) return { value: String(s / 86400), unit: "days" };
  if (s >= 3600 && s % 3600 === 0) return { value: String(s / 3600), unit: "hours" };
  return { value: String(Math.max(1, Math.round(s / 60))), unit: "minutes" };
}

export function TaskForm({
  initialTask,
  presetKind,
  onSaved,
  onCancel,
}: {
  initialTask?: ScheduledTask | null;
  presetKind?: ScheduledTaskKind;
  onSaved: (task: ScheduledTask) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const projects = useTermStore((s) => s.projects);
  const sessions = useTermStore((s) => s.sessions);
  const shells = useTermStore((s) => s.shells);

  const realProjects = useMemo(
    () => projects.filter((p) => !isVirtualProject(p) && !!projectRoot(p)),
    [projects],
  );

  const [taskKind, setTaskKind] = useState<ScheduledTaskKind>(
    initialTask?.taskKind ?? presetKind ?? "command",
  );
  const [name, setName] = useState(initialTask?.name ?? "");
  const [description, setDescription] = useState(initialTask?.description ?? "");
  const [enabled, setEnabled] = useState(initialTask?.enabled ?? true);

  const [scheduleKind, setScheduleKind] = useState<ScheduleKind>(
    initialTask?.scheduleKind ?? "cron",
  );
  const [cronExpr, setCronExpr] = useState(initialTask?.cronExpr ?? "0 9 * * 1-5");
  const initInterval = decomposeInterval(initialTask?.intervalSecs);
  const [intervalValue, setIntervalValue] = useState(initInterval.value);
  const [intervalUnit, setIntervalUnit] = useState<IntervalUnit>(initInterval.unit);
  const [onceValue, setOnceValue] = useState(() => toDateTimeLocalValue(initialTask?.onceAt));
  const [missedPolicy, setMissedPolicy] = useState<MissedRunPolicy>(
    initialTask?.missedPolicy ?? "skip",
  );

  const [projectId, setProjectId] = useState(initialTask?.projectId ?? "");
  const [cwd, setCwd] = useState(initialTask?.cwd ?? "");

  // Regular command task fields.
  const [command, setCommand] = useState(initialTask?.command ?? "");
  const [shell, setShell] = useState(initialTask?.shell ?? "");
  const [timeoutSecs, setTimeoutSecs] = useState(String(initialTask?.timeoutSecs ?? 300));

  // Agent task fields.
  const launch = useLaunchOptions(taskKind === "agent");
  const chatAgentOptions = useMemo(
    () =>
      launch.options
        .filter((o) => supportsChatEngine(o.id as SessionKind))
        .map((o) => ({
          id: o.id as SessionKind,
          label: o.label,
          available: o.installed,
        })),
    [launch.options],
  );
  const [agentKind, setAgentKind] = useState<SessionKind | "">(
    (initialTask?.agentKind as SessionKind | null) ?? "",
  );
  const [agentPrompt, setAgentPrompt] = useState(initialTask?.agentPrompt ?? "");
  const [agentModel, setAgentModel] = useState(initialTask?.agentModel ?? "");
  const [agentEffort, setAgentEffort] = useState(initialTask?.agentEffort ?? "");
  const [agentPermission, setAgentPermission] = useState(
    initialTask?.agentPermissionMode ?? "",
  );
  const [sessionMode, setSessionMode] = useState<AgentSessionMode>(
    initialTask?.sessionMode ?? "new",
  );
  const [targetSessionId, setTargetSessionId] = useState(
    initialTask?.targetSessionId ?? "",
  );

  // Pick the first installed chat-capable agent automatically when creating a new agent task.
  useEffect(() => {
    if (taskKind !== "agent" || agentKind || chatAgentOptions.length === 0) return;
    const preferred = chatAgentOptions.find((o) => o.available !== false) ?? chatAgentOptions[0];
    if (preferred) setAgentKind(preferred.id);
  }, [taskKind, agentKind, chatAgentOptions]);

  const selectedLaunchSpec = useMemo(
    () => launch.options.find((o) => o.id === agentKind) ?? null,
    [launch.options, agentKind],
  );

  const effectiveCwd = useMemo(() => {
    if (cwd.trim()) return cwd.trim();
    const proj = realProjects.find((p) => p.id === projectId);
    return projectRoot(proj) ?? "";
  }, [cwd, projectId, realProjects]);

  const reusableSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          !s.archivedAt &&
          s.engine === "chat" &&
          (!agentKind || s.kind === agentKind),
      ),
    [sessions, agentKind],
  );

  // Live backend validation and upcoming run preview for cron expressions.
  const [cronPreview, setCronPreview] = useState<{
    nextRuns: number[];
    error: string | null;
  }>({ nextRuns: [], error: null });

  useEffect(() => {
    if (scheduleKind !== "cron") return;
    const trimmed = cronExpr.trim();
    if (!trimmed) {
      setCronPreview({ nextRuns: [], error: t("scheduler.cronRequired") });
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      void previewCronExpression(trimmed, 5)
        .then((res) => {
          if (alive) setCronPreview({ nextRuns: res.nextRuns, error: null });
        })
        .catch((err) => {
          if (alive) {
            setCronPreview({
              nextRuns: [],
              error: err instanceof Error ? err.message : String(err),
            });
          }
        });
    }, 200);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [scheduleKind, cronExpr, t]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError(t("scheduler.errorNameRequired"));
      return;
    }

    let intervalSecs: number | null = null;
    let onceAt: number | null = null;
    if (scheduleKind === "interval") {
      const n = Number(intervalValue);
      if (!Number.isFinite(n) || n <= 0) {
        setFormError(t("scheduler.errorIntervalInvalid"));
        return;
      }
      const mult = intervalUnit === "days" ? 86400 : intervalUnit === "hours" ? 3600 : 60;
      intervalSecs = Math.round(n * mult);
    } else if (scheduleKind === "once") {
      onceAt = fromDateTimeLocalValue(onceValue);
      if (!onceAt) {
        setFormError(t("scheduler.errorOnceInvalid"));
        return;
      }
    }

    if (taskKind === "command" && !command.trim()) {
      setFormError(t("scheduler.errorCommandRequired"));
      return;
    }
    if (taskKind === "agent") {
      if (!agentKind) {
        setFormError(t("scheduler.errorAgentRequired"));
        return;
      }
      if (!agentPrompt.trim()) {
        setFormError(t("scheduler.errorPromptRequired"));
        return;
      }
    }

    const parsedTimeout = Math.max(5, Math.min(86400, Number(timeoutSecs) || 300));
    const payload: ScheduledTaskInput = {
      name: name.trim(),
      description: description.trim(),
      enabled,
      taskKind,
      scheduleKind,
      cronExpr: scheduleKind === "cron" ? cronExpr.trim() : null,
      intervalSecs,
      onceAt,
      missedPolicy,
      projectId: projectId || null,
      cwd: cwd.trim() || null,
      command: taskKind === "command" ? command.trim() : null,
      shell: taskKind === "command" && shell ? shell : null,
      timeoutSecs: parsedTimeout,
      agentKind: taskKind === "agent" ? agentKind : null,
      agentPrompt: taskKind === "agent" ? agentPrompt.trim() : null,
      agentModel: taskKind === "agent" && agentModel ? agentModel : null,
      agentEffort: taskKind === "agent" && agentEffort ? agentEffort : null,
      agentPermissionMode: taskKind === "agent" && agentPermission ? agentPermission : null,
      sessionMode: taskKind === "agent" ? sessionMode : "new",
      targetSessionId:
        taskKind === "agent" && sessionMode === "reuse" && targetSessionId
          ? targetSessionId
          : null,
    };

    setSubmitting(true);
    try {
      const saved = initialTask
        ? await updateScheduledTask(initialTask.id, payload)
        : await createScheduledTask(payload);
      onSaved(saved);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className="sched-form" onSubmit={(e) => void handleSubmit(e)}>
      <div className="sched-page-header">
        <div className="sched-header-left">
          <button type="button" className="vlx-btn" onClick={onCancel}>
            <Icons.arrowLeft size={14} />
            {t("scheduler.back")}
          </button>
          <h1 className="sched-page-title">
            {initialTask ? t("scheduler.editTask") : t("scheduler.newTask")}
          </h1>
        </div>
        <div className="sched-header-actions">
          <button type="button" className="vlx-btn" onClick={onCancel} disabled={submitting}>
            {t("common.cancel")}
          </button>
          <button type="submit" className="vlx-btn vlx-btn-primary" disabled={submitting}>
            {submitting ? t("scheduler.saving") : initialTask ? t("common.save") : t("common.create")}
          </button>
        </div>
      </div>

      {formError && (
        <div className="sched-alert-error" role="alert">
          {formError}
        </div>
      )}

      <div className="sched-card">
        <div className="sched-section-title">{t("scheduler.sectionType")}</div>
        <div className="sched-kind-grid">
          <button
            type="button"
            className={"sched-kind-card" + (taskKind === "command" ? " active" : "")}
            onClick={() => setTaskKind("command")}
          >
            <div className="sched-kind-card-head">
              <Icons.terminal size={16} />
              <span>{t("scheduler.kindCommand")}</span>
            </div>
            <p className="sched-kind-card-desc">{t("scheduler.kindCommandDesc")}</p>
          </button>
          <button
            type="button"
            className={"sched-kind-card" + (taskKind === "agent" ? " active" : "")}
            onClick={() => setTaskKind("agent")}
          >
            <div className="sched-kind-card-head">
              <Icons.bot size={16} />
              <span>{t("scheduler.kindAgent")}</span>
            </div>
            <p className="sched-kind-card-desc">{t("scheduler.kindAgentDesc")}</p>
          </button>
        </div>
      </div>

      <div className="sched-card">
        <div className="sched-section-title">{t("scheduler.sectionBasic")}</div>
        <FieldStack>
          <Field label={t("scheduler.fieldName")} required>
            <input
              className="vlx-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                taskKind === "agent"
                  ? t("scheduler.namePlaceholderAgent")
                  : t("scheduler.namePlaceholderCommand")
              }
              autoFocus
            />
          </Field>
          <Field label={t("scheduler.fieldDescription")}>
            <input
              className="vlx-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("scheduler.descriptionPlaceholder")}
            />
          </Field>
          <label className="sched-checkbox-row">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>{t("scheduler.fieldEnabled")}</span>
          </label>
        </FieldStack>
      </div>

      <div className="sched-card">
        <div className="sched-section-title">{t("scheduler.sectionSchedule")}</div>
        <FieldStack>
          <div className="tb-seg sched-seg">
            {(["cron", "interval", "once"] as const).map((sk) => (
              <button
                key={sk}
                type="button"
                className={scheduleKind === sk ? "on" : ""}
                onClick={() => setScheduleKind(sk)}
              >
                {sk === "cron"
                  ? t("scheduler.scheduleCron")
                  : sk === "interval"
                    ? t("scheduler.scheduleInterval")
                    : t("scheduler.scheduleOnce")}
              </button>
            ))}
          </div>

          {scheduleKind === "cron" && (
            <FieldStack>
              <div className="sched-presets">
                {CRON_PRESETS.map((p) => (
                  <button
                    key={p.expr}
                    type="button"
                    className={"sched-preset-chip" + (cronExpr.trim() === p.expr ? " on" : "")}
                    onClick={() => setCronExpr(p.expr)}
                  >
                    {t(p.labelKey)}
                  </button>
                ))}
              </div>
              <Field
                label={t("scheduler.fieldCronExpr")}
                required
                hint={t("scheduler.cronHint")}
              >
                <input
                  className="vlx-input sched-mono"
                  value={cronExpr}
                  onChange={(e) => setCronExpr(e.target.value)}
                  placeholder="0 9 * * 1-5"
                  spellCheck={false}
                />
              </Field>
              {cronPreview.error ? (
                <div className="sched-inline-error">{cronPreview.error}</div>
              ) : cronPreview.nextRuns.length > 0 ? (
                <div className="sched-preview-box">
                  <div className="sched-preview-label">{t("scheduler.nextRunsPreview")}</div>
                  <ul className="sched-preview-list">
                    {cronPreview.nextRuns.map((ts) => (
                      <li key={ts}>{formatDateTime(ts)}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </FieldStack>
          )}

          {scheduleKind === "interval" && (
            <div className="sched-two-col">
              <Field label={t("scheduler.fieldIntervalValue")} required>
                <input
                  type="number"
                  min={1}
                  className="vlx-input"
                  value={intervalValue}
                  onChange={(e) => setIntervalValue(e.target.value)}
                />
              </Field>
              <Field label={t("scheduler.fieldIntervalUnit")} as="div">
                <Select
                  value={intervalUnit}
                  onChange={(v) => setIntervalUnit(v as IntervalUnit)}
                  width="100%"
                  menuPortal
                  options={[
                    { value: "minutes", label: t("scheduler.unitMinutes") },
                    { value: "hours", label: t("scheduler.unitHours") },
                    { value: "days", label: t("scheduler.unitDays") },
                  ]}
                />
              </Field>
            </div>
          )}

          {scheduleKind === "once" && (
            <Field label={t("scheduler.fieldOnceAt")} required hint={t("scheduler.onceHint")}>
              <input
                type="datetime-local"
                className="vlx-input"
                value={onceValue}
                onChange={(e) => setOnceValue(e.target.value)}
              />
            </Field>
          )}

          <Field label={t("scheduler.fieldMissedPolicy")} as="div" hint={t("scheduler.missedPolicyHint")}>
            <Select
              value={missedPolicy}
              onChange={(v) => setMissedPolicy(v as MissedRunPolicy)}
              width="100%"
              menuPortal
              options={[
                { value: "skip", label: t("scheduler.missedSkip") },
                { value: "run_once", label: t("scheduler.missedRunOnce") },
              ]}
            />
          </Field>
        </FieldStack>
      </div>

      <div className="sched-card">
        <div className="sched-section-title">
          {taskKind === "agent" ? t("scheduler.sectionAgent") : t("scheduler.sectionCommand")}
        </div>
        <FieldStack>
          <div className="sched-two-col">
            <Field label={t("scheduler.fieldProject")} as="div">
              <Select
                value={projectId}
                onChange={setProjectId}
                width="100%"
                menuPortal
                searchable
                options={[
                  { value: "", label: t("scheduler.noProject") },
                  ...realProjects.map((p) => ({
                    value: p.id,
                    label: p.name,
                    hint: projectRoot(p) ?? undefined,
                  })),
                ]}
              />
            </Field>
            <Field label={t("scheduler.fieldCwd")} as="div" hint={t("scheduler.cwdHint")}>
              <LocationField value={cwd} onChange={setCwd} />
            </Field>
          </div>

          {taskKind === "command" ? (
            <>
              <Field label={t("scheduler.fieldCommand")} required>
                <textarea
                  className="vlx-input sched-textarea sched-mono"
                  rows={5}
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  placeholder={t("scheduler.commandPlaceholder")}
                  spellCheck={false}
                />
              </Field>
              <div className="sched-two-col">
                <Field label={t("scheduler.fieldShell")} as="div">
                  <Select
                    value={shell}
                    onChange={setShell}
                    width="100%"
                    menuPortal
                    options={[
                      { value: "", label: t("scheduler.defaultShell") },
                      ...shells.map((s) => ({
                        value: s.path,
                        label: s.label,
                        hint: s.path,
                      })),
                    ]}
                  />
                </Field>
                <Field label={t("scheduler.fieldTimeout")}>
                  <input
                    type="number"
                    min={5}
                    max={86400}
                    className="vlx-input"
                    value={timeoutSecs}
                    onChange={(e) => setTimeoutSecs(e.target.value)}
                  />
                </Field>
              </div>
            </>
          ) : (
            <>
              <div className="sched-two-col">
                <Field label={t("scheduler.fieldAgent")} required as="div">
                  <AgentSelect
                    value={agentKind}
                    onChange={(next) => {
                      setAgentKind(next);
                      setAgentModel("");
                      setAgentEffort("");
                      setAgentPermission("");
                    }}
                    options={chatAgentOptions}
                    placeholder={
                      launch.state === "loading" ? t("common.loading") : t("scheduler.selectAgent")
                    }
                  />
                </Field>
                {agentKind && (
                  <Field label={t("info.permission")} as="div">
                    <AgentPermissionSelect
                      kind={agentKind}
                      value={agentPermission || null}
                      onChange={setAgentPermission}
                      width="100%"
                    />
                  </Field>
                )}
              </div>

              {selectedLaunchSpec && (
                <div className="sched-two-col">
                  <ModelEffortFields
                    spec={selectedLaunchSpec}
                    model={agentModel}
                    effort={agentEffort}
                    context={{ cwd: effectiveCwd || null }}
                    onChange={(m, ef) => {
                      setAgentModel(m);
                      setAgentEffort(ef);
                    }}
                  />
                </div>
              )}

              <div className="sched-two-col">
                <Field label={t("scheduler.fieldSessionMode")} as="div" hint={t("scheduler.sessionModeHint")}>
                  <Select
                    value={sessionMode}
                    onChange={(v) => setSessionMode(v as AgentSessionMode)}
                    width="100%"
                    menuPortal
                    options={[
                      { value: "new", label: t("scheduler.sessionModeNew") },
                      { value: "reuse", label: t("scheduler.sessionModeReuse") },
                    ]}
                  />
                </Field>
                {sessionMode === "reuse" && (
                  <Field label={t("scheduler.fieldTargetSession")} as="div">
                    <Select
                      value={targetSessionId}
                      onChange={setTargetSessionId}
                      width="100%"
                      menuPortal
                      searchable
                      options={[
                        { value: "", label: t("scheduler.autoCreateSession") },
                        ...reusableSessions.map((s) => ({
                          value: s.id,
                          label: s.name,
                        })),
                      ]}
                    />
                  </Field>
                )}
              </div>

              <Field label={t("scheduler.fieldPrompt")} required>
                <textarea
                  className="vlx-input sched-textarea"
                  rows={6}
                  value={agentPrompt}
                  onChange={(e) => setAgentPrompt(e.target.value)}
                  placeholder={t("scheduler.promptPlaceholder")}
                />
              </Field>
            </>
          )}
        </FieldStack>
      </div>
    </form>
  );
}
