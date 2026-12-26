//! Cross-shell synchronization for application preferences using a local cache plus an authoritative backend.
//!
//! Theme, language, appearance, shortcuts, sound, and similar preferences originally lived only in each shell
//! WebView's localStorage. Tauri uses WKWebView and Electron uses Chromium, whose separate stores cannot be unified
//! by sharing a data directory. These keys therefore also live in backend SQLite table app_settings (see
//! `src-tauri/src/db/schema.rs`), allowing shells that share a database to share preferences.
//!
//! Confirmed model:
//! - **localStorage is a synchronous cache** available on the first frame with **no flash**; the **backend is authoritative**.
//! - Startup `reconcileSettings()` compares them. If the backend **has** a key, overwrite local storage and add
//!   differing values to a change set for callers to reapply, causing **at most one** flash. If the backend
//!   **lacks** it, seed the backend from local storage without changing the local value or flashing.
//! - Changes within one shell call `pushSetting()` to write to the backend in parallel with debounce. Both remain
//!   aligned, so that shell never flashes. Only the first startup after another shell changed a still-stale cache
//!   can flash once; afterward the refreshed cache remains aligned.
//!
//! Race gate: never let `pushSetting` propagate before `reconcileSettings()` finishes. Otherwise, persistence
//! triggered by startup `applyAppearance` could push this shell's **stale** value before reconciliation and
//! overwrite the authoritative backend. That startup write only repeats the local cache, so dropping it is safe;
//! reconciliation handles the value consistently.

import * as transport from "./transport";

/** True in remote browser and remote-connection windows (`!isTauri && !isElectron`). Partial test
 *  mocks that omit `isTauri` default to local desktop sync so existing tests keep local semantics. */
function isRemoteBrowserClient(): boolean {
  return transport.isTauri === false && !transport.isElectronShell;
}

/** Workspace/server keys synchronized with the connected backend in every mode (local and remote). */
export const SERVER_WORKSPACE_KEYS = [
  "vlx-clean-images",
  "vlx-record-sessions",
  "vlx-server-region",
  "vlx-network-proxy",
] as const;

/** Client-device UI/notification keys synchronized across local shells on the same machine (Tauri +
 *  Electron), but kept strictly client-local in remote browser/window sessions (`env.isBrowser`) so
 *  opening a remote host never overwrites remote preferences or pollutes other connected clients. */
export const CLIENT_LOCAL_KEYS = [
  "vlx-theme",
  "vlx-lang",
  "vlx-sound",
  "vlx-notify",
  "vlx-ui-zoom",
  "vlx-conversation-view-hint-0.2.0-dismissed",
  "vlx-onboarding-completed",
] as const;

/** Fields inside `vlx-settings` that represent client-device display, typography, and keyboard
 *  preferences. Kept local in remote sessions (`env.isBrowser`) while workspace fields (such as
 *  `agentDefaults`, `defaultShell`, `spawnConfirm`, `autoContinueAtUsageLimit`) still sync with the
 *  remote backend. */
export const CLIENT_LOCAL_SETTINGS_FIELDS = new Set<string>([
  "darkStyle",
  "lightStyle",
  "darkAccent",
  "lightAccent",
  "accent",
  "density",
  "paneStyle",
  "dividerStyle",
  "navLayout",
  "uiFontSize",
  "uiFontFamily",
  "uiMonoFontFamily",
  "termFontFamily",
  "termFontSize",
  "termLineHeight",
  "leftOptionAsMeta",
  "rightOptionAsMeta",
  "chatFontFamily",
  "chatCodeFontFamily",
  "chatFontSize",
  "chatLineHeight",
  "chatLetterSpacing",
  "shortcutOverrides",
  "quietViewedIndicator",
]);

/** localStorage keys synchronized across local shells, each matching its module constant. */
export const SYNCED_KEYS = [
  ...CLIENT_LOCAL_KEYS,
  ...SERVER_WORKSPACE_KEYS,
  "vlx-settings",
] as const;
const SYNCED = new Set<string>(SYNCED_KEYS);
const CLIENT_LOCAL_KEY_SET = new Set<string>(CLIENT_LOCAL_KEYS);

/** Do not propagate before reconciliation completes; see the module's race-gate note. */
let syncEnabled = false;
/** Pending debounced propagation buffer (key → value, last write wins). */
let pending: Record<string, string> = {};
let timer: ReturnType<typeof setTimeout> | null = null;
const PUSH_DEBOUNCE_MS = 400;
/** Cached remote `vlx-settings` object used in remote browser mode to preserve the remote host's own
 *  display fields when pushing workspace-scoped edits. */
let lastRemoteSettings: Record<string, unknown> | null = null;

function parseObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function splitWorkspaceFields(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!CLIENT_LOCAL_SETTINGS_FIELDS.has(k)) out[k] = v;
  }
  return out;
}

function equalJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Called when a user changes a preference to write it to the backend with debounce. Ignore calls before
 *  reconciliation or for unsynchronized keys. Call alongside localStorage.setItem: localStorage remains the
 *  local cache and the backend remains authoritative. */
export function pushSetting(key: string, value: string): void {
  if (!syncEnabled || !SYNCED.has(key)) return;
  if (isRemoteBrowserClient()) {
    if (CLIENT_LOCAL_KEY_SET.has(key)) return;
    if (key === "vlx-settings") {
      const localObj = parseObject(value);
      if (!localObj) return;
      const workspacePart = splitWorkspaceFields(localObj);
      const base = lastRemoteSettings ?? {};
      const prevWorkspace = splitWorkspaceFields(base);
      if (equalJson(workspacePart, prevWorkspace)) return;
      const nextRemote: Record<string, unknown> = {};
      // Preserve the remote host's own client-local fields, and apply this client's workspace fields.
      for (const [k, v] of Object.entries(base)) {
        if (CLIENT_LOCAL_SETTINGS_FIELDS.has(k)) nextRemote[k] = v;
      }
      for (const [k, v] of Object.entries(workspacePart)) {
        nextRemote[k] = v;
      }
      lastRemoteSettings = nextRemote;
      pending[key] = JSON.stringify(nextRemote);
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, PUSH_DEBOUNCE_MS);
      return;
    }
  }
  pending[key] = value;
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, PUSH_DEBOUNCE_MS);
}

function flush(): void {
  void flushNow();
}

/** Flush pending writes to the backend immediately and await completion, bypassing debounce. Use when a setting
 *  is needed immediately after writing—for example, when an install card fills an agent path and restarts the
 *  session. Backend spawn reads the path from app_settings at that moment and would see the old value if it were
 *  still waiting in the 400 ms debounce window.
 *
 *  `timeoutMs` caps the wait. `invoke` has no timeout of its own: over WebSocket transport (Electron shell and
 *  remote-connection windows) a request is only settled by a reply or by `onclose`, and a half-open socket
 *  produces neither, so the promise can hang forever. Callers that block a user action on this—approving an
 *  exit, above all—must pass a bound; the local cache is already written, so giving up merely leaves the backend
 *  to catch up on the next successful write. Omit it to wait indefinitely, which stays correct for callers that
 *  need the backend to be current before they proceed. */
export async function flushNow(timeoutMs?: number): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  const entries = pending;
  pending = {};
  if (Object.keys(entries).length === 0) return;
  const write = transport.invoke("set_app_settings", { entries }).catch(() => {
    /* Fail silently when the backend is unavailable; localStorage still serves this shell as its local cache. */
  });
  if (timeoutMs === undefined) {
    await write;
    return;
  }
  let bell: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    write,
    new Promise<void>((resolve) => {
      bell = setTimeout(resolve, timeoutMs);
    }),
  ]);
  clearTimeout(bell);
}

/**
 * Startup reconciliation: overwrite the local cache from the authoritative backend and seed missing backend keys
 * from local values.
 *
 * Return the set of keys overwritten by differing backend values so callers can **reapply** their settings,
 * causing at most one flash. Enable propagation (`syncEnabled`) after completion.
 *
 * In remote browser/window sessions (`env.isBrowser`), client-local UI preferences stay isolated on this device
 * and only server-workspace settings reconcile with the remote backend.
 *
 * If the backend is unavailable, for example before the sidecar is ready, leave the local cache unchanged, return
 * an empty set, and still enable propagation. Later user changes attempt normal writes and fail silently if needed.
 */
export async function reconcileSettings(): Promise<Set<string>> {
  const changed = new Set<string>();
  try {
    const backend = await transport.invoke<Record<string, string>>("get_app_settings");
    const seed: Record<string, string> = {};
    if (isRemoteBrowserClient()) {
      for (const key of SERVER_WORKSPACE_KEYS) {
        const local = localStorage.getItem(key);
        const remote = backend[key];
        if (remote !== undefined) {
          if (remote !== local) {
            localStorage.setItem(key, remote);
            changed.add(key);
          }
        } else if (local !== null) {
          seed[key] = local;
        }
      }
      const remoteSettings = parseObject(backend["vlx-settings"]);
      lastRemoteSettings = remoteSettings;
      const localRaw = localStorage.getItem("vlx-settings");
      const localSettings = parseObject(localRaw) ?? {};
      if (remoteSettings) {
        const merged: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(localSettings)) {
          if (CLIENT_LOCAL_SETTINGS_FIELDS.has(k)) merged[k] = v;
        }
        for (const [k, v] of Object.entries(remoteSettings)) {
          if (!CLIENT_LOCAL_SETTINGS_FIELDS.has(k)) merged[k] = v;
        }
        const mergedJson = JSON.stringify(merged);
        if (!equalJson(merged, localSettings) || localRaw === null) {
          localStorage.setItem("vlx-settings", mergedJson);
          changed.add("vlx-settings");
        }
      } else {
        const workspaceSeed = splitWorkspaceFields(localSettings);
        if (Object.keys(workspaceSeed).length > 0) {
          seed["vlx-settings"] = JSON.stringify(workspaceSeed);
          lastRemoteSettings = workspaceSeed;
        }
      }
    } else {
      for (const key of SYNCED_KEYS) {
        const local = localStorage.getItem(key);
        const remote = backend[key];
        if (remote !== undefined) {
          if (remote !== local) {
            localStorage.setItem(key, remote);
            changed.add(key);
          }
        } else if (local !== null) {
          // The backend lacks this key: seed it from local storage. During initial migration, the first shell started becomes authoritative.
          seed[key] = local;
        }
      }
    }
    if (Object.keys(seed).length > 0) {
      await transport.invoke("set_app_settings", { entries: seed }).catch(() => {});
    }
  } catch {
    /* If the backend is unavailable, use the local cache without changing it. */
  } finally {
    syncEnabled = true;
  }
  return changed;
}
