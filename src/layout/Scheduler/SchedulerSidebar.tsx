//! Left sidebar navigation for the built-in Scheduled Tasks view.

import { useMemo, useState } from "react";
import { ContextMenu, type MenuItem } from "../../components/ContextMenu";
import Icons from "../../components/Icons";
import { useT } from "../../i18n";
import {
  deleteScheduledTask,
  runScheduledTaskNow,
  toggleScheduledTask,
  type ScheduledTask,
} from "../../ipc/scheduler";
import type { SessionKind } from "../../types";
import { kindIconEl } from "../sessionViewers/sessionMeta";
import { formatScheduleSummary, formatShortDateTime } from "./formatters";
import {
  readSchedulerRoute,
  schedulerNavigate,
  schedulerUrl,
  useSchedulerLocation,
} from "./navigation";
import { useScheduledTasks } from "./useScheduledTasks";
import "./scheduler.css";

type KindFilter = "all" | "command" | "agent";

export function SchedulerSidebar() {
  const t = useT();
  const { tasks, loading, error } = useScheduledTasks(true);
  const location = useSchedulerLocation();
  const route = readSchedulerRoute(location);
  const activeTaskId = route?.view === "task" || route?.view === "edit" ? route.taskId : null;

  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [menu, setMenu] = useState<{ x: number; y: number; task: ScheduledTask } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (kindFilter !== "all" && task.taskKind !== kindFilter) return false;
      if (!q) return true;
      return (
        task.name.toLowerCase().includes(q) ||
        task.description.toLowerCase().includes(q) ||
        (task.command ?? "").toLowerCase().includes(q) ||
        (task.agentPrompt ?? "").toLowerCase().includes(q) ||
        (task.agentKind ?? "").toLowerCase().includes(q)
      );
    });
  }, [tasks, query, kindFilter]);

  const handleToggle = async (task: ScheduledTask) => {
    setActionError(null);
    try {
      await toggleScheduledTask(task.id, !task.enabled);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleRunNow = async (task: ScheduledTask) => {
    setActionError(null);
    try {
      await runScheduledTaskNow(task.id);
      schedulerNavigate(schedulerUrl(`task/${task.id}`));
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDelete = async (task: ScheduledTask) => {
    setActionError(null);
    try {
      await deleteScheduledTask(task.id);
      if (activeTaskId === task.id) {
        schedulerNavigate(schedulerUrl("overview"), true);
      }
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  };

  const buildMenu = (task: ScheduledTask): MenuItem[] => [
    {
      label: t("scheduler.runNow"),
      disabled: task.lastStatus === "running",
      onClick: () => void handleRunNow(task),
    },
    {
      label: task.enabled ? t("scheduler.disable") : t("scheduler.enable"),
      onClick: () => void handleToggle(task),
    },
    {
      label: t("common.edit"),
      onClick: () => schedulerNavigate(schedulerUrl(`edit/${task.id}`)),
    },
    { label: "", separator: true },
    {
      label: t("common.delete"),
      danger: true,
      onClick: () => void handleDelete(task),
    },
  ];

  return (
    <div className="sched-sidebar">
      <div className="sched-sidebar-controls">
        <div className="searchbar sched-sidebar-search">
          <div className="box">
            <Icons.search size={14} />
            <input
              placeholder={t("scheduler.searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                title={t("tree.clearSearch")}
                onClick={() => setQuery("")}
              >
                <Icons.x size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="sched-filter-pills" role="tablist" aria-label={t("scheduler.filterKind")}>
          {(["all", "command", "agent"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              role="tab"
              aria-selected={kindFilter === kind}
              className={"sched-pill" + (kindFilter === kind ? " on" : "")}
              onClick={() => setKindFilter(kind)}
            >
              {kind === "all"
                ? t("scheduler.filterAll")
                : kind === "command"
                  ? t("scheduler.kindCommand")
                  : t("scheduler.kindAgent")}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        className={"sched-overview-btn" + (route?.view === "overview" ? " active" : "")}
        onClick={() => schedulerNavigate(schedulerUrl("overview"))}
      >
        <Icons.clock size={14} />
        <span>{t("scheduler.overview")}</span>
        <span className="sched-count-pill">{tasks.length}</span>
      </button>

      {(error || actionError) && (
        <div className="sched-inline-error" role="alert">
          {actionError || error}
        </div>
      )}

      <div className="sched-sidebar-list">
        {loading && tasks.length === 0 ? (
          <div className="sched-sidebar-empty">{t("common.loading")}</div>
        ) : filtered.length === 0 ? (
          <div className="sched-sidebar-empty">
            <div>{tasks.length === 0 ? t("scheduler.emptyTitle") : t("scheduler.noMatches")}</div>
            {tasks.length === 0 && (
              <button
                type="button"
                className="vlx-btn vlx-btn-primary"
                onClick={() => schedulerNavigate(schedulerUrl("new"))}
              >
                <Icons.plus size={14} />
                {t("scheduler.newTask")}
              </button>
            )}
          </div>
        ) : (
          filtered.map((task) => {
            const active = activeTaskId === task.id;
            const statusClass = !task.enabled
              ? "paused"
              : task.lastStatus === "running"
                ? "running"
                : task.lastStatus === "error" || task.lastStatus === "timeout"
                  ? "error"
                  : task.lastStatus === "success"
                    ? "success"
                    : "idle";
            return (
              <div
                key={task.id}
                role="button"
                tabIndex={0}
                className={"sched-sidebar-item" + (active ? " active" : "") + (!task.enabled ? " is-paused" : "")}
                onClick={() => schedulerNavigate(schedulerUrl(`task/${task.id}`))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    schedulerNavigate(schedulerUrl(`task/${task.id}`));
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ x: e.clientX, y: e.clientY, task });
                }}
              >
                <div className="sched-sidebar-item-top">
                  <span className="sched-sidebar-ic" aria-hidden="true">
                    {task.taskKind === "agent" && task.agentKind
                      ? kindIconEl(task.agentKind as SessionKind, 14)
                      : <Icons.terminal size={14} />}
                  </span>
                  <span className="sched-sidebar-name">{task.name}</span>
                  <span
                    className={`sched-dot is-${statusClass}`}
                    title={
                      !task.enabled
                        ? t("scheduler.statusPaused")
                        : task.lastStatus
                          ? t(`scheduler.status.${task.lastStatus}` as Parameters<typeof t>[0])
                          : t("scheduler.statusScheduled")
                    }
                  />
                </div>
                <div className="sched-sidebar-item-meta">
                  <span className="sched-sidebar-expr">{formatScheduleSummary(t, task)}</span>
                  {task.enabled && task.nextRunAt && (
                    <span className="sched-sidebar-next">{formatShortDateTime(task.nextRunAt)}</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={buildMenu(menu.task)}
          onClose={() => setMenu(null)}
        />
      )}
    </div>
  );
}
