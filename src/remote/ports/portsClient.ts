import { useSyncExternalStore } from "react";
import * as transport from "../../ipc/transport";

export type ForwardSource = "manual" | "detected";

export interface PortForward {
  rport: number;
  lport: number;
  source: ForwardSource;
}

export interface PortsSnapshot {
  session: string;
  detected: number[];
  forwards: PortForward[];
  detectionAvailable: boolean;
  /** Optional map of remote port string -> listening process name (e.g. `node`, `python3`). */
  portProcesses?: Record<string, string>;
  error?: string;
}

/** Parse a loopback HTTP(S) URL (`localhost`, `127.0.0.1`, `0.0.0.0`, `[::1]`) that carries an
 *  explicit port number suitable for on-demand remote port forwarding. */
export function parseLocalhostUrl(rawUrl: string): { url: URL; port: number } | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (host !== "localhost" && host !== "127.0.0.1" && host !== "0.0.0.0" && host !== "[::1]" && host !== "::1") {
      return null;
    }
    if (!url.port) return null;
    const port = Number(url.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
    return { url, port };
  } catch {
    return null;
  }
}

function rewriteForwardedUrl(url: URL, lport: number): string {
  const next = new URL(url.href);
  const host = next.hostname.toLowerCase();
  if (host === "0.0.0.0" || host === "[::1]" || host === "::1") {
    next.hostname = "localhost";
  }
  next.port = String(lport);
  return next.href;
}

/**
 * In SSH remote windows, clicking a remote `http(s)://localhost:<port>/...` link automatically
 * establishes (or reuses) a local forward for `<port>` and rewrites the URL to the mapped local
 * port so the operator's local browser can reach the remote web service in one click.
 */
export async function resolveRemoteUrlWithAutoForward(
  rawUrl: string,
  timeoutMs = 4000,
): Promise<string> {
  if (!portsSupported) return rawUrl;
  const parsed = parseLocalhostUrl(rawUrl);
  if (!parsed) return rawUrl;
  const existing = state.snapshot?.forwards.find((f) => f.rport === parsed.port);
  if (existing) {
    return rewriteForwardedUrl(parsed.url, existing.lport);
  }
  await ensureListening();
  return new Promise<string>((resolve) => {
    let settled = false;
    const finish = (result: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub();
      resolve(result);
    };
    const timer = setTimeout(() => finish(rawUrl), timeoutMs);
    const unsub = subscribe(() => {
      const match = state.snapshot?.forwards.find((f) => f.rport === parsed.port);
      if (match) {
        finish(rewriteForwardedUrl(parsed.url, match.lport));
      } else if (state.error) {
        finish(rawUrl);
      }
    });
    void requestPorts("forward", parsed.port);
  });
}

export type PortsAction = "list" | "forward" | "unforward" | "open";

export interface PortsState {
  snapshot: PortsSnapshot | null;
  unavailable: boolean;
  error: string | null;
}

export const portsSupported =
  Boolean(transport.isRemoteWindow) &&
  Boolean(transport.remoteSshSession) &&
  transport.remoteConnectionKind === "ssh";

export const UNAVAILABLE_AFTER_MS = 3000;

let state: PortsState = { snapshot: null, unavailable: false, error: null };
const subscribers = new Set<() => void>();
let listening: Promise<void> | null = null;
let unavailableTimer: ReturnType<typeof setTimeout> | null = null;

function setState(next: PortsState) {
  state = next;
  subscribers.forEach((notify) => notify());
}

function ensureListening(): Promise<void> {
  listening ??= transport.listenNative<PortsSnapshot>("ssh://ports-state", (payload) => {
    if (payload.session !== transport.remoteSshSession) return;
    if (unavailableTimer) {
      clearTimeout(unavailableTimer);
      unavailableTimer = null;
    }
    // A poll snapshot has no error; keep the last one until the next user action clears it.
    setState({ snapshot: payload, unavailable: false, error: payload.error ?? state.error });
  }).then(
    () => undefined,
    () => undefined,
  );
  return listening;
}

export async function requestPorts(action: PortsAction, rport?: number): Promise<void> {
  if (!portsSupported) return;
  await ensureListening();
  if (action !== "list" && state.error !== null) setState({ ...state, error: null });
  // No snapshot after the first request means the local app predates port forwarding.
  if (!state.snapshot && !state.unavailable && !unavailableTimer) {
    unavailableTimer = setTimeout(() => {
      unavailableTimer = null;
      if (!state.snapshot) setState({ ...state, unavailable: true });
    }, UNAVAILABLE_AFTER_MS);
  }
  try {
    await transport.emitNative("vlx://ports-request", {
      session: transport.remoteSshSession,
      action,
      ...(rport === undefined ? {} : { rport }),
    });
  } catch {
    // The unavailable timer reports a missing local listener.
  }
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => {
    subscribers.delete(notify);
  };
}

export function usePorts(): PortsState {
  return useSyncExternalStore(subscribe, () => state);
}
