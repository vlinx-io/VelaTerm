//! Locale-aware schedule and duration formatters for the Scheduled Tasks view.

import type { t as translate } from "../../i18n";
import { getLocale } from "../../i18n";
import type { ScheduledTask } from "../../ipc/scheduler";

export function formatScheduleSummary(t: typeof translate, task: Pick<ScheduledTask, "scheduleKind" | "cronExpr" | "intervalSecs" | "onceAt">): string {
  if (task.scheduleKind === "cron") {
    return task.cronExpr || "—";
  }
  if (task.scheduleKind === "interval") {
    const secs = task.intervalSecs ?? 0;
    if (secs >= 86400 && secs % 86400 === 0) {
      return t("scheduler.everyDays", secs / 86400);
    }
    if (secs >= 3600 && secs % 3600 === 0) {
      return t("scheduler.everyHours", secs / 3600);
    }
    if (secs >= 60 && secs % 60 === 0) {
      return t("scheduler.everyMinutes", secs / 60);
    }
    return t("scheduler.everySeconds", secs);
  }
  if (task.scheduleKind === "once" && task.onceAt) {
    return formatDateTime(task.onceAt);
  }
  return "—";
}

export function formatDateTime(unixSecs: number | null | undefined): string {
  if (!unixSecs) return "—";
  try {
    return new Intl.DateTimeFormat(getLocale(), {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(new Date(unixSecs * 1000));
  } catch {
    return new Date(unixSecs * 1000).toLocaleString();
  }
}

export function formatShortDateTime(unixSecs: number | null | undefined): string {
  if (!unixSecs) return "—";
  try {
    return new Intl.DateTimeFormat(getLocale(), {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(unixSecs * 1000));
  } catch {
    return new Date(unixSecs * 1000).toLocaleString();
  }
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${ms}ms`;
  const secs = Math.round(ms / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  if (mins < 60) return rem ? `${mins}m ${rem}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function toDateTimeLocalValue(unixSecs: number | null | undefined): string {
  const date = new Date((unixSecs ?? Math.floor(Date.now() / 1000) + 3600) * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocalValue(raw: string): number | null {
  if (!raw.trim()) return null;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : null;
}
