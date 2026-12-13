//! Query-parameter routing for the built-in Scheduled Tasks view (`?scheduler=overview|new|task/<id>|edit/<id>`).
//! Always emits full `url.href` so Tauri (`tauri://localhost` with empty pathname) clears query parameters cleanly.

import { useSyncExternalStore, type AnchorHTMLAttributes } from "react";

const subscribers = new Set<() => void>();

function locationChanged() {
  subscribers.forEach((notify) => notify());
}

const subscribe = (fn: () => void) => {
  if (!subscribers.size) {
    window.addEventListener("popstate", locationChanged);
  }
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
    if (!subscribers.size) {
      window.removeEventListener("popstate", locationChanged);
    }
  };
};

/** Close-tab request dispatched by keyboard shortcuts so SchedulerTab clears pinned state cleanly. */
export const SCHEDULER_CLOSE_TAB_EVENT = "scheduler:closeTab";

export type ParsedSchedulerRoute =
  | { view: "overview" }
  | { view: "new"; presetKind?: "command" | "agent" }
  | { view: "task"; taskId: string }
  | { view: "edit"; taskId: string };

export function readSchedulerRoute(search: string): ParsedSchedulerRoute | null {
  const params = new URLSearchParams(search);
  const raw = params.get("scheduler");
  if (!raw) return null;
  if (raw === "overview") return { view: "overview" };
  if (raw === "new") {
    const k = params.get("schedulerKind");
    return {
      view: "new",
      presetKind: k === "command" || k === "agent" ? k : undefined,
    };
  }
  if (raw.startsWith("task/")) {
    const taskId = raw.slice("task/".length).trim();
    return taskId ? { view: "task", taskId } : { view: "overview" };
  }
  if (raw.startsWith("edit/")) {
    const taskId = raw.slice("edit/".length).trim();
    return taskId ? { view: "edit", taskId } : { view: "overview" };
  }
  return { view: "overview" };
}

/** Scheduled Tasks owns the full center workbench and has no session/file context for the right panel. */
export function schedulerRouteHidesRightPanel(search: string): boolean {
  return readSchedulerRoute(search) !== null;
}

export function useSchedulerLocation(): string {
  return useSyncExternalStore(subscribe, () => window.location.search);
}

export function schedulerUrl(
  route: string | null = "overview",
  values: Record<string, string | number | null> = {},
): string {
  const url = new URL(window.location.href);
  if (route) {
    for (const key of [...url.searchParams.keys()]) {
      if (
        key.startsWith("memory") ||
        key.startsWith("knowledge") ||
        key.startsWith("explorer") ||
        key.startsWith("git") ||
        key === "plugin" ||
        key === "pluginRoute" ||
        key === "security"
      ) {
        url.searchParams.delete(key);
      }
    }
    url.searchParams.set("scheduler", route);
    if (route !== "new") {
      url.searchParams.delete("schedulerKind");
    }
  } else {
    for (const key of [...url.searchParams.keys()]) {
      if (key.startsWith("scheduler")) {
        url.searchParams.delete(key);
      }
    }
  }
  for (const [key, value] of Object.entries(values)) {
    if (value == null || value === "") {
      url.searchParams.delete(key);
    } else {
      url.searchParams.set(key, String(value));
    }
  }
  return url.href;
}

export function schedulerNavigate(url: string, replace = false): void {
  window.history[replace ? "replaceState" : "pushState"](window.history.state, "", url);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Close the active Scheduled Tasks tab if one is open. */
export function requestCloseSchedulerTab(): boolean {
  if (!new URLSearchParams(window.location.search).get("scheduler")) return false;
  const handled = !window.dispatchEvent(
    new CustomEvent(SCHEDULER_CLOSE_TAB_EVENT, { cancelable: true }),
  );
  if (!handled) schedulerNavigate(schedulerUrl(null));
  return true;
}

export function SchedulerLink({
  route = "overview",
  values,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  route?: string | null;
  values?: Record<string, string | number | null>;
}) {
  const href = schedulerUrl(route, values);
  return (
    <a
      {...props}
      href={href}
      onClick={(e) => {
        props.onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
        schedulerNavigate(href);
      }}
    />
  );
}
