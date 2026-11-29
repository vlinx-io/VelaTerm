import { useEffect, useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { sharedSessionUrl } from "../sharing/sessionNavigation";

export type MobileSessionView = "terminal" | "history";
export type MobileInspectorPanel = "files" | "git" | "info";

interface MobileHistoryState {
  vlxMobileRoot?: boolean;
  vlxMobileSession?: string;
  vlxMobileView?: MobileSessionView;
  vlxMobilePanel?: MobileInspectorPanel | null;
  vlxMobileFromList?: boolean;
  vlxMobileFromTerminal?: boolean;
  vlxMobileFromNoPanel?: boolean;
}

const PANELS: readonly MobileInspectorPanel[] = ["files", "git", "info"];
const TRANSIENT_PICKER_PARAMS = [
  "newAgent",
  "agentProject",
  "agentGroup",
  "agentAnchor",
  "agentPlacement",
  "agentSearch",
  "agentChoice",
] as const;

export function readMobileInspectorPanel(params: URLSearchParams): MobileInspectorPanel | null {
  const raw = params.get("mobilePanel");
  return raw && (PANELS as readonly string[]).includes(raw) ? (raw as MobileInspectorPanel) : null;
}

function currentMobileState(): MobileHistoryState {
  const raw = window.history.state;
  return raw && typeof raw === "object" ? (raw as MobileHistoryState) : {};
}

/** Keep the session, its read-only view, and any mobile inspector drawer in the full URL without changing the remote engine. */
export function mobileSessionUrl(
  id: string | null,
  view: MobileSessionView = "terminal",
  panel: MobileInspectorPanel | null = null,
): string {
  const url = new URL(sharedSessionUrl(id), window.location.href);
  if (id && view === "history") url.searchParams.set("sessionView", "history");
  else url.searchParams.delete("sessionView");
  if (id && panel) url.searchParams.set("mobilePanel", panel);
  else url.searchParams.delete("mobilePanel");
  return url.href;
}

export function navigateMobileSession(
  id: string | null,
  view: MobileSessionView = "terminal",
  replace = false,
  panel: MobileInspectorPanel | null = null,
) {
  const url = mobileSessionUrl(id, view, panel);
  if (url === window.location.href) return;
  const prevParams = new URLSearchParams(window.location.search);
  const prevSession = prevParams.get("session") || null;
  const prevView: MobileSessionView = prevParams.get("sessionView") === "history" ? "history" : "terminal";
  const prevPanel = readMobileInspectorPanel(prevParams);
  const prevState = currentMobileState();
  const nextState: MobileHistoryState = !id
    ? { vlxMobileRoot: true }
    : {
        vlxMobileSession: id,
        vlxMobileView: view,
        vlxMobilePanel: panel,
        vlxMobileFromList: !replace ? !prevSession || Boolean(prevState.vlxMobileFromList) : Boolean(prevState.vlxMobileFromList),
        vlxMobileFromTerminal:
          view === "history"
            ? (!replace && prevSession === id && prevView === "terminal") || Boolean(prevState.vlxMobileFromTerminal)
            : false,
        vlxMobileFromNoPanel:
          panel !== null
            ? (!replace && prevSession === id && prevPanel === null) || Boolean(prevState.vlxMobileFromNoPanel)
            : false,
      };
  if (replace) window.history.replaceState(nextState, "", url);
  else window.history.pushState(nextState, "", url);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/**
 * When a notification or deep link boots directly into `/?session=<id>` with no list entry underneath,
 * splice the session list beneath it before user interaction (matching Orca's `planOpenSplice`) so
 * tapping Back or swiping from the edge pops cleanly to the session list instead of pushing forward.
 */
export function seedDirectMobileSessionHistory(): void {
  const params = new URLSearchParams(window.location.search);
  const sid = params.get("session") || null;
  const state = currentMobileState();
  if (!sid) {
    if (!state.vlxMobileRoot) {
      window.history.replaceState({ ...state, vlxMobileRoot: true }, "", window.location.href);
    }
    return;
  }
  if (state.vlxMobileFromList) return;
  const currentHref = window.location.href;
  const view: MobileSessionView = params.get("sessionView") === "history" ? "history" : "terminal";
  const panel = readMobileInspectorPanel(params);
  const listHref = mobileSessionUrl(null);
  window.history.replaceState({ vlxMobileRoot: true }, "", listHref);
  window.history.pushState(
    {
      vlxMobileSession: sid,
      vlxMobileView: view,
      vlxMobilePanel: panel,
      vlxMobileFromList: true,
      vlxMobileFromTerminal: false,
      vlxMobileFromNoPanel: false,
    },
    "",
    currentHref,
  );
}

/**
 * Unwind one level of mobile session navigation (inspector drawer -> transcript subview -> session -> list)
 * by popping history when an in-app parent entry exists, or replacing in place without pushing duplicates.
 */
export function stepBackMobileSession(opts?: { recordOnly?: boolean }): boolean {
  const params = new URLSearchParams(window.location.search);
  const sid = params.get("session") || null;
  if (!sid) return false;
  const view: MobileSessionView = params.get("sessionView") === "history" ? "history" : "terminal";
  const panel = readMobileInspectorPanel(params);
  const state = currentMobileState();

  if (panel !== null) {
    if (state.vlxMobileFromNoPanel) window.history.back();
    else navigateMobileSession(sid, view, true, null);
    return true;
  }
  if (view === "history" && !opts?.recordOnly) {
    if (state.vlxMobileFromTerminal) window.history.back();
    else navigateMobileSession(sid, "terminal", true, null);
    return true;
  }
  if (state.vlxMobileFromList) window.history.back();
  else navigateMobileSession(null, "terminal", true, null);
  return true;
}

/**
 * Handle an in-place notification tap delivered by the native host while the WebView is already live.
 * Pushes over the list when currently on the list, or replaces the top session entry when switching sessions
 * so a single Back press returns to the session list.
 */
export function openMobileSessionFromHost(sessionId: string): boolean {
  const trimmed = sessionId.trim();
  if (typeof document !== "undefined") {
    for (const menu of document.querySelectorAll<HTMLDetailsElement>("details.m-menu[open]")) {
      menu.removeAttribute("open");
    }
  }
  const params = new URLSearchParams(window.location.search);
  const current = params.get("session") || null;
  const prevState = currentMobileState();
  const hadPicker = TRANSIENT_PICKER_PARAMS.some((key) => params.has(key));
  const hadSubview = Boolean(prevState.vlxMobileFromNoPanel || prevState.vlxMobileFromTerminal);

  const buildCleanUrl = (target: string | null) => {
    const url = new URL(mobileSessionUrl(target, "terminal", null), window.location.href);
    for (const key of TRANSIENT_PICKER_PARAMS) url.searchParams.delete(key);
    return url.href;
  };

  if (!trimmed) {
    if (current || hadPicker) {
      if (current && !hadSubview && !hadPicker && prevState.vlxMobileFromList) {
        window.history.back();
      } else {
        window.history.replaceState({ vlxMobileRoot: true }, "", buildCleanUrl(null));
        window.dispatchEvent(new PopStateEvent("popstate"));
      }
    }
    return true;
  }

  const nextUrl = buildCleanUrl(trimmed);
  const nextState: MobileHistoryState = {
    vlxMobileSession: trimmed,
    vlxMobileView: "terminal",
    vlxMobilePanel: null,
    // Replacing a pushed subview (inspector/history) leaves the previous session underneath in browser history,
    // so mark vlxMobileFromList=false to guarantee one Back press returns directly to the session list.
    vlxMobileFromList: !current ? !hadPicker : Boolean(prevState.vlxMobileFromList) && !hadSubview,
    vlxMobileFromTerminal: false,
    vlxMobileFromNoPanel: false,
  };
  if (!current && !hadPicker) {
    if (nextUrl !== window.location.href) {
      window.history.pushState(nextState, "", nextUrl);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  } else if (nextUrl !== window.location.href || hadSubview || hadPicker) {
    window.history.replaceState(nextState, "", nextUrl);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
  return true;
}

const subscribe = (notify: () => void) => {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
};
const snapshot = () => window.location.search;

export function useMobileSessionNavigation() {
  const params = new URLSearchParams(useSyncExternalStore(subscribe, snapshot));
  return {
    sessionId: params.get("session") || null,
    view: (params.get("sessionView") === "history" ? "history" : "terminal") as MobileSessionView,
    panel: readMobileInspectorPanel(params),
  };
}

export function useInstallMobileSessionHostBridge(onOpenSession?: (sessionId: string) => void): void {
  useEffect(() => {
    seedDirectMobileSessionHistory();
    const handler = (sessionId: string) => {
      const clean = sessionId.trim();
      if (clean && onOpenSession) onOpenSession(clean);
      return openMobileSessionFromHost(clean);
    };
    window.__VELATERM_OPEN_SESSION__ = handler;
    return () => {
      if (window.__VELATERM_OPEN_SESSION__ === handler) {
        delete window.__VELATERM_OPEN_SESSION__;
      }
    };
  }, [onOpenSession]);
}

export function MobileSessionLink({
  sessionId,
  view = "terminal",
  panel = null,
  replace = false,
  ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick"> & {
  sessionId: string | null;
  view?: MobileSessionView;
  panel?: MobileInspectorPanel | null;
  replace?: boolean;
}) {
  const follow = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target === "_blank") return;
    event.preventDefault();
    event.currentTarget.closest("details")?.removeAttribute("open");
    navigateMobileSession(sessionId, view, replace, panel);
  };
  return <a {...props} href={mobileSessionUrl(sessionId, view, panel)} onClick={follow} />;
}
