//! Platform adapter: Tauri implementation.
//!
//! Platform implementation for Tauri desktop and browser remote access. ipc/transport.ts routes
//! invoke/listen/PTY between desktop Tauri and browser WebSocket paths, while native capabilities
//! degrade according to env. Electron uses electron.ts when env.isElectron is true.
//!
//! This is one of the few adapter files allowed to import `@tauri-apps/*` directly. It reuses
//! transport.ts and notify.ts where possible and supplies Tauri implementations only for missing
//! saveFile, openExternal, badge, clipboard.readText, and window capabilities.

import {
  copyText,
  invoke as transportInvoke,
  listen as transportListen,
  openPath as transportOpenPath,
  pickDirectory as transportPickDirectory,
  pickFile as transportPickFile,
  revealPath as transportRevealPath,
} from "../ipc/transport";
import {
  getEffectiveNotifyPermission,
  getNotifyPermission,
  notify as notifySend,
  requestEffectiveNotifyPermission,
  requestNotifyPermission,
} from "../notify";
import { ClipboardUnresponsiveError, reportClipboardUnresponsive } from "./clipboardStall";
import { env } from "./env";
import { getUiZoom } from "./uiZoom";
import type {
  BadgeCapability,
  BrowserCapability,
  BrowserPopupPayload,
  BrowserRect,
  BrowserStatePayload,
  ClipboardCapability,
  DialogCapability,
  FontCapability,
  NotifyCapability,
  OpenerCapability,
  Platform,
  QuitCapability,
  QuitRequest,
  ResizeDirection,
  TitlebarChrome,
  TransportCapability,
  UnlistenFn,
  UpdateDownloadEvent,
  UpdaterCapability,
  VelaCommandCapability,
  WindowCapability,
  DroppedPath,
} from "./types";

const transport: TransportCapability = {
  invoke: transportInvoke,
  listen: transportListen,
};

const fonts: FontCapability = {
  async catalog() {
    if (!env.hasNativeHost) return transportInvoke("bundled_font_catalog");
    // Do not use transportInvoke: remote windows route it to the remote server.
    const { invoke } = await import("@tauri-apps/api/core");
    try {
      return await invoke("plugin:local-fonts|catalog");
    } catch {
      return transportInvoke("bundled_font_catalog");
    }
  },
};

const dialog: DialogCapability = {
  async saveFile(opts) {
    // Browsers have no native save dialog; return null so callers can fall back to Blob download.
    if (!env.isTauri) return null;
    const { save } = await import("@tauri-apps/plugin-dialog");
    const dest = await save({
      defaultPath: opts?.defaultPath,
      title: opts?.title,
      filters: opts?.filters,
    });
    return typeof dest === "string" ? dest : null;
  },
  pickDirectory: transportPickDirectory,
  pickFile: transportPickFile,
  droppedPaths(transfer) {
    if (!env.isTauri) return Promise.resolve([]);
    // WebView2 hands posted File objects to the host together with their paths. The host listens only for
    // this marker, and macOS/Linux read the paths from their own drag channel instead.
    const webview = (window as unknown as {
      chrome?: { webview?: { postMessageWithAdditionalObjects?: (message: unknown, objects: File[]) => void } };
    }).chrome?.webview;
    const files = Array.from(transfer.files);
    if (files.length && webview?.postMessageWithAdditionalObjects) {
      webview.postMessageWithAdditionalObjects({ vlxDroppedFiles: true }, files);
    }
    return transportInvoke<DroppedPath[]>("take_dropped_paths");
  },
};

const opener: OpenerCapability = {
  async openExternal(url) {
    if (!env.hasNativeHost) {
      // Plain browser fallback opens a new tab; system-settings schemes are not meaningful remotely.
      window.open(url, "_blank", "noopener");
      return;
    }
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  },
  openPath: transportOpenPath,
  revealPath: transportRevealPath,
};

const badge: BadgeCapability = {
  async setCount(count) {
    // Main and remote desktop windows report per-window pending counts to the local host so it
    // updates each window's title (`<base> (N)`) and sets the Dock badge to the sum across windows.
    // Plain browsers have no native window host, so they skip it.
    if (!env.hasNativeHost) return;
    const normalized = Math.max(0, Math.floor(Number(count) || 0));
    try {
      const { emit } = await import("@tauri-apps/api/event");
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await emit("vlx://window-badge", {
        windowLabel: getCurrentWindow().label,
        count: normalized,
      });
    } catch {
      /* External-origin windows without core:event permission cannot emit; ignore silently. */
    }
  },
};

/**
 * Local windows wait for the clipboard to become readable before touching it, so a stalled source fails this
 * read instead of leaving a stuck read inside the app (see clipboard_gate.rs). Remote windows cannot call
 * application commands; a rejected invoke means this check is unavailable, not that the clipboard is stuck.
 */
async function ensureClipboardResponsive(): Promise<void> {
  if (!env.isTauri) return;
  let ready = true;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    ready = await invoke<boolean>("clipboard_wait_ready");
  } catch {
    return;
  }
  if (!ready) {
    reportClipboardUnresponsive();
    throw new ClipboardUnresponsiveError();
  }
}

/** Detect common encoded image MIME types from leading magic bytes. */
function detectImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return "image/gif";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return "image/png";
}

const clipboard: ClipboardCapability = {
  writeText: copyText,
  async readText() {
    await ensureClipboardResponsive();
    // Native main and remote windows read through the local plugin, symmetric with copyText. On
    // Windows this avoids WebView2's clipboard-read permission prompt because plugin IPC bypasses web
    // permissions. The main capability and runtime remote-window capability must allow read-text.
    if (env.hasNativeHost) {
      try {
        const { readText } = await import("@tauri-apps/plugin-clipboard-manager");
        return await readText();
      } catch {
        /* Fall through to the browser path. */
      }
    }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        return await navigator.clipboard.readText();
      }
    } catch {
      /* Return an empty string when unavailable. */
    }
    return "";
  },
  async readImageBytes() {
    if (env.isTauri) {
      await ensureClipboardResponsive();
      const { invoke } = await import("@tauri-apps/api/core");
      const raw = await invoke<ArrayBuffer>("clipboard_read_image");
      const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
      if (!bytes.byteLength) return null;
      return { bytes, mime: detectImageMime(bytes) };
    }
    if (!env.isRemoteWindow) return null;
    // Remote windows have clipboard-manager:allow-read-image via runtime capability, so read RGBA and
    // encode to PNG bytes for the uploadImage WebSocket path.
    const image = await clipboard.readImage();
    if (!image || !image.width || !image.height || image.rgba.length !== image.width * image.height * 4) {
      return null;
    }
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.putImageData(new ImageData(new Uint8ClampedArray(image.rgba), image.width, image.height), 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return null;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return bytes.byteLength ? { bytes, mime: "image/png" } : null;
  },
  async readImage() {
    if (!env.isTauri && !env.isRemoteWindow) return null;
    await ensureClipboardResponsive();
    const { readImage } = await import("@tauri-apps/plugin-clipboard-manager");
    const image = await readImage();
    try {
      const [{ width, height }, rgba] = await Promise.all([image.size(), image.rgba()]);
      return { rgba, width, height };
    } finally {
      await image.close();
    }
  },
  async readFiles() {
    if (!env.isTauri) return [];
    await ensureClipboardResponsive();
    try {
      if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
        const res = await transportInvoke<{ paths: string[] } | null>("clipboard_read_files", {});
        return res?.paths ?? [];
      }
      const { invoke } = await import("@tauri-apps/api/core");
      const res = await invoke<{ paths: string[] } | null>("desktop_call", {
        cmd: "clipboard_read_files",
        args: {},
      });
      return res?.paths ?? [];
    } catch {
      return [];
    }
  },
};

const windowCap: WindowCapability = {
  async setFocus() {
    if (!env.hasNativeHost) {
      window.focus();
      return;
    }
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setFocus();
    } catch {
      /* Some windows lack ACL permission; fail silently. */
    }
  },
  async onFocusChanged(cb) {
    // Native hosts only; plain browsers use DOM focus/blur in the caller.
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    return getCurrentWindow().onFocusChanged(({ payload }) => cb(payload));
  },
  async onNotificationClick(cb): Promise<UnlistenFn | null> {
    if (!env.hasNativeHost) return null;
    // Local backend events must use the local Tauri channel, not transport. A remote window's
    // transport sends listeners to the remote WebSocket and cannot reach its local backend.
    // Listen for this window's label only: the backend addresses a click to the window that posted the
    // notification, and a bare listen would let every other window open the session too.
    const { listen } = await import("@tauri-apps/api/event");
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    return listen<string>("notification://click", (e) => {
      if (e.payload) cb(e.payload);
    }, { target: getCurrentWindow().label });
  },
  async takeOpenProjectRequest() {
    if (!env.isTauri) return null;
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke<string | null>("take_open_project_request");
  },
  async takeServiceRestartNotice() {
    return false;
  },
  async onOpenProjectRequest(cb) {
    if (!env.isTauri) return () => {};
    const { listen } = await import("@tauri-apps/api/event");
    return listen("open-project://request", () => cb());
  },
  async resolveTitlebarChrome(): Promise<TitlebarChrome> {
    if (!env.hasNativeHost) return "none";
    if (typeof window !== "undefined") {
      const injected = (window as unknown as { __VLX_TITLEBAR__?: { chrome?: TitlebarChrome } }).__VLX_TITLEBAR__
        ?.chrome;
      if (injected) return injected;
    }
    if (!env.isTauri) return env.titlebarChrome;
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const mode = await invoke<string>("get_titlebar_chrome");
      if (
        mode === "macos" ||
        mode === "windows-overlay" ||
        mode === "windows-custom" ||
        mode === "linux-csd" ||
        mode === "linux-tiling" ||
        mode === "none"
      ) {
        return mode;
      }
    } catch {
      /* Older backend without get_titlebar_chrome falls back to the synchronous env default. */
    }
    return env.titlebarChrome;
  },
  async minimize() {
    if (!env.hasNativeHost) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().minimize();
    } catch {
      /* Ignore if unavailable in this window capability. */
    }
  },
  async toggleMaximize() {
    if (!env.hasNativeHost) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().toggleMaximize();
    } catch {
      /* Ignore if unavailable in this window capability. */
    }
  },
  async close() {
    if (!env.hasNativeHost) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().close();
    } catch {
      /* Ignore if unavailable in this window capability. */
    }
  },
  async isMaximized() {
    if (!env.hasNativeHost) return false;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      return await getCurrentWindow().isMaximized();
    } catch {
      return false;
    }
  },
  async isFullscreen() {
    if (!env.hasNativeHost) return false;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      return await getCurrentWindow().isFullscreen();
    } catch {
      return false;
    }
  },
  async startDragging() {
    if (!env.hasNativeHost) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().startDragging();
    } catch {
      /* Ignore if unavailable. */
    }
  },
  async startResizeDragging(direction: ResizeDirection) {
    if (!env.hasNativeHost) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().startResizeDragging(direction);
    } catch {
      /* Ignore if unavailable. */
    }
  },
  async onFullscreenChanged(cb) {
    if (!env.hasNativeHost) return () => {};
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      let last: boolean | null = null;
      const check = () => {
        void win
          .isFullscreen()
          .then((fs) => {
            if (fs !== last) {
              last = fs;
              cb(fs);
            }
          })
          .catch(() => {});
      };
      check();
      return await win.onResized(check);
    } catch {
      return () => {};
    }
  },
  async onMaximizedChanged(cb) {
    if (!env.hasNativeHost) return () => {};
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const win = getCurrentWindow();
      let last: boolean | null = null;
      const check = () => {
        void win
          .isMaximized()
          .then((max) => {
            if (max !== last) {
              last = max;
              cb(max);
            }
          })
          .catch(() => {});
      };
      check();
      return await win.onResized(check);
    } catch {
      return () => {};
    }
  },
};

const quit: QuitCapability = {
  async onRequested(cb): Promise<UnlistenFn | null> {
    // Only the main Tauri window owns the application lifetime. Remote windows and browsers exit with their tab.
    if (!env.isTauri) return null;
    const { listen } = await import("@tauri-apps/api/event");
    return listen<Partial<QuitRequest> | null>("app://quit-requested", (event) =>
      cb({
        remoteWindows: event.payload?.remoteWindows ?? 0,
        closeWindow: event.payload?.closeWindow ?? false,
      }),
    );
  },
  async ack() {
    if (!env.isTauri) return;
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("quit_prompt_ack");
  },
  async confirm() {
    if (!env.isTauri) return;
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("confirm_quit");
  },
  async cancel() {
    if (!env.isTauri) return;
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cancel_quit");
  },
};

const velaCommand: VelaCommandCapability = {
  async status() {
    if (!env.isTauri) return { installed: false, path: null, conflict: null };
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke("vela_command_status");
  },
  async install() {
    if (!env.isTauri) throw new Error("The vela command can only be installed from the desktop app.");
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke("install_vela_command");
  },
  async uninstall() {
    if (!env.isTauri) throw new Error("The vela command can only be removed from the desktop app.");
    const { invoke } = await import("@tauri-apps/api/core");
    return invoke("uninstall_vela_command");
  },
};

const notify: NotifyCapability = {
  send: notifySend,
  getPermission: getNotifyPermission,
  requestPermission: requestNotifyPermission,
  getEffectivePermission: getEffectiveNotifyPermission,
  requestEffectivePermission: requestEffectiveNotifyPermission,
};

/**
 * Built-in browser using `invoke("browser_*")` and `listen("browser://state/{tabId}")`, moved from
 * ipc/browser.ts without behavior changes. Each call includes `cssViewportH = window.innerHeight`
 * so Rust can adjust for the macOS title bar. Rust `normalize_url` handles addresses.
 *
 * Plain browsers and remote clients never call this because the UI requires isTauri || isElectron.
 */
const withViewport = (rect: BrowserRect) => {
  // Native page zoom scales CSS pixels, while child webviews are placed in logical window pixels.
  const z = getUiZoom();
  return { x: rect.x * z, y: rect.y * z, w: rect.w * z, h: rect.h * z, cssViewportH: window.innerHeight * z };
};
const browser: BrowserCapability = {
  open: (tabId, url, rect) => transportInvoke("browser_open", { tabId, url, ...withViewport(rect) }),
  navigate: (tabId, input) => transportInvoke("browser_navigate", { tabId, input }),
  back: (tabId) => transportInvoke("browser_back", { tabId }),
  forward: (tabId) => transportInvoke("browser_forward", { tabId }),
  reload: (tabId) => transportInvoke("browser_reload", { tabId }),
  stop: (tabId) => transportInvoke("browser_stop", { tabId }),
  setBounds: (tabId, rect) => transportInvoke("browser_set_bounds", { tabId, ...withViewport(rect) }),
  setVisible: (tabId, visible) => transportInvoke("browser_set_visible", { tabId, visible }),
  close: (tabId) => transportInvoke("browser_close", { tabId }),
  onState: (tabId, cb) =>
    transportListen<BrowserStatePayload>(`browser://state/${tabId}`, (payload) => cb(payload)),
  onPopup: (tabId, cb) =>
    transportListen<BrowserPopupPayload>(`browser://popup/${tabId}`, (payload) => cb(payload)),
};

/** Windows, detected the same way as notify.ts; `env` only distinguishes macOS. */
const isWindows = !env.isMac && /Win/i.test(navigator.userAgent);

/**
 * Windows final update step: the backend downloads through the updater plugin (signature verified), saves
 * the installer in VelaTerm's own data folder rather than the plugin's Temp folder, starts it and exits.
 * See src-tauri/src/updater_win.rs. Resolves only if installation could not start.
 */
async function installWindowsUpdate(rid: number, onEvent?: (event: UpdateDownloadEvent) => void): Promise<void> {
  const { Channel, invoke } = await import("@tauri-apps/api/core");
  const channel = new Channel<UpdateDownloadEvent>();
  if (onEvent) channel.onmessage = onEvent;
  await invoke("updater_install_windows", { rid, onEvent: channel });
}

/** Whether this Windows copy runs from the portable zip; checked once, it cannot change while running. */
let windowsPortable: Promise<boolean> | null = null;
function isWindowsPortable(): Promise<boolean> {
  windowsPortable ??= import("@tauri-apps/api/core")
    .then(({ invoke }) => invoke<boolean>("updater_windows_portable"))
    .catch(() => false);
  return windowsPortable;
}

/** Updater plugin on the desktop; browsers and remote windows do not self-update. */
const updater: UpdaterCapability = {
  supported: env.isTauri,
  async check(headers) {
    // The plugin's own check() only knows the tauri.conf.json endpoint (velaterm.com). updater_check runs the
    // same check against the selected server region (see src-tauri/src/updater_check.rs) and returns the
    // plugin's metadata, so the plugin's Update class still drives download, verification and install.
    const [{ Update }, { invoke }] = await Promise.all([
      import("@tauri-apps/plugin-updater"),
      import("@tauri-apps/api/core"),
    ]);
    const metadata = await invoke<ConstructorParameters<typeof Update>[0] | null>("updater_check", {
      headers: headers ? Object.entries(headers) : undefined,
    });
    const update = metadata ? new Update(metadata) : null;
    if (update && isWindows) {
      update.downloadAndInstall = (onEvent) => installWindowsUpdate(update.rid, onEvent);
      // The installer would put a second copy elsewhere rather than update a portable folder.
      if (await isWindowsPortable()) return Object.assign(update, { manualOnly: true });
    }
    return update;
  },
  async relaunch() {
    const { relaunch } = await import("@tauri-apps/plugin-process");
    await relaunch();
  },
  async message(text, opts) {
    const { message } = await import("@tauri-apps/plugin-dialog");
    await message(text, opts);
  },
};

/** Tauri platform implementation, including browser remote access fallbacks. */
export const tauriPlatform: Platform = {
  fonts,
  env,
  transport,
  dialog,
  opener,
  badge,
  clipboard,
  window: windowCap,
  quit,
  velaCommand,
  notify,
  browser,
  updater,
};
