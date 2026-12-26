// Preload bridge for the VelaTerm Electron shell (CommonJS).
//
// Security: contextIsolation is enabled. Expose **only a narrow, controlled API** here; never hand the full
// ipcRenderer object to the page. The renderer receives two values used by the frontend platform adapter:
//   1. window.__VLX_ELECTRON__: an environment flag used by src/platform/env.ts to derive isElectron;
//   2. window.vlxNative: a controlled wrapper around native capabilities that delegates to individual IPC
//      handlers in the main process (see main.cjs).

const { contextBridge, ipcRenderer, webFrame, webUtils } = require("electron");

// Development detection: the main process injects this through webPreferences.additionalArguments as the
// inverse of app.isPackaged. Unpackaged `pnpm electron:dev` runs are development builds; electron-builder
// releases are not. src/platform/env.ts uses this value to derive isDev so the title bar can show its DEV
// badge in Electron development runs as well.
const isElectronDev = process.argv.includes("--vlx-dev=1");
const titlebarChromeArg = process.argv.find((arg) => arg.startsWith("--vlx-titlebar-chrome="));
const titlebarChrome = titlebarChromeArg ? titlebarChromeArg.slice("--vlx-titlebar-chrome=".length) : "none";

// Seed the sidecar session token into this window's sessionStorage, where the frontend's WS client reads it,
// before any page script runs. The main process answers only for the main window on the sidecar origin.
try {
  const token = ipcRenderer.sendSync("vlx:session:token");
  if (token) window.sessionStorage.setItem("vlx-token", token);
} catch {
  /* Without a token the frontend shows its login page. */
}

contextBridge.exposeInMainWorld("__VLX_ELECTRON__", true);
contextBridge.exposeInMainWorld("__VLX_ELECTRON_DEV__", isElectronDev);
contextBridge.exposeInMainWorld("__VLX_TITLEBAR__", { chrome: titlebarChrome });

contextBridge.exposeInMainWorld("vlxNative", {
  /** Enumerate fonts on this computer, independently of the connected server. */
  fontCatalog: () => ipcRenderer.invoke("vlx:fonts:catalog"),
  /** Open the system Save As dialog; return null when canceled. */
  saveFile: (opts) => ipcRenderer.invoke("vlx:dialog:saveFile", opts),
  /** Open the system directory picker; return null when canceled. */
  pickDirectory: (opts) => ipcRenderer.invoke("vlx:dialog:pickDirectory", opts),
  /** Open the system file picker; return null when canceled. */
  pickFile: (opts) => ipcRenderer.invoke("vlx:dialog:pickFile", opts),
  /** Absolute path of a File from a drop; empty for files that did not come from the local file system. */
  pathForFile: (file) => webUtils.getPathForFile(file),
  /** Open the account Remote relay URL in a dedicated application window. */
  openAccountRemoteWindow: (url, deviceName) => ipcRenderer.invoke("vlx:account:remote", url, deviceName),
  /** Open a local loopback SSH or paired-URL remote tunnel in a sandboxed dedicated window. */
  openRemoteWindow: (opts) => ipcRenderer.invoke("vlx:remote:openWindow", opts),
  /** Subscribe to closed Electron SSH remote windows so the sidecar can release local forwarding tunnels. */
  onRemoteClosed: (cb) => {
    const handler = (_e, payload) => cb(payload);
    ipcRenderer.on("vlx:remote:closed", handler);
    return () => ipcRenderer.removeListener("vlx:remote:closed", handler);
  },
  openExternal: (url) => ipcRenderer.invoke("vlx:shell:openExternal", url),
  /** Open a path with the system default application (file manager). */
  openPath: (p) => ipcRenderer.invoke("vlx:shell:openPath", p),
  /** Reveal and select a path in the system file manager. */
  revealPath: (p) => ipcRenderer.invoke("vlx:shell:revealPath", p),
  /** Set the Dock/taskbar badge count; zero clears it. */
  setBadgeCount: (count) => ipcRenderer.invoke("vlx:badge:setCount", count),
  /** Bring the current window to the foreground. */
  setFocus: () => ipcRenderer.invoke("vlx:window:setFocus"),
  /**
   * Subscribe to window focus changes and return an unsubscribe function.
   * The main process sends 'vlx:window:focus' (true/false) when win receives focus/blur events.
   */
  onFocusChanged: (cb) => {
    const handler = (_e, focused) => cb(!!focused);
    ipcRenderer.on("vlx:window:focus", handler);
    return () => ipcRenderer.removeListener("vlx:window:focus", handler);
  },
  /** Integrated title-bar controls and fullscreen/maximize subscriptions for the current window. */
  windowControls: {
    minimize: () => ipcRenderer.invoke("vlx:window:minimize"),
    toggleMaximize: () => ipcRenderer.invoke("vlx:window:toggleMaximize"),
    close: () => ipcRenderer.invoke("vlx:window:close"),
    isMaximized: () => ipcRenderer.invoke("vlx:window:isMaximized"),
    isFullscreen: () => ipcRenderer.invoke("vlx:window:isFullscreen"),
    setTitlebarOverlayTheme: (opts) => ipcRenderer.invoke("vlx:window:setTitlebarOverlayTheme", opts),
    onFullscreenChanged: (cb) => {
      const handler = (_e, fullscreen) => cb(!!fullscreen);
      ipcRenderer.on("vlx:window:fullscreen", handler);
      return () => ipcRenderer.removeListener("vlx:window:fullscreen", handler);
    },
    onMaximizedChanged: (cb) => {
      const handler = (_e, maximized) => cb(!!maximized);
      ipcRenderer.on("vlx:window:maximized", handler);
      return () => ipcRenderer.removeListener("vlx:window:maximized", handler);
    },
  },
  /** Read/subscribe to external `vela <path>` launch requests. Events only wake the listener; take atomically consumes the path. */
  takeOpenProjectRequest: () => ipcRenderer.invoke("vlx:project:takeOpenRequest"),
  /** Take and clear the one-shot flag indicating the local background service restarted unexpectedly. */
  takeServiceRestartNotice: () => ipcRenderer.invoke("vlx:service:takeRestartNotice"),
  onOpenProjectRequest: (cb) => {
    const handler = () => cb();
    ipcRenderer.on("vlx:project:openRequest", handler);
    return () => ipcRenderer.removeListener("vlx:project:openRequest", handler);
  },
  /**
   * Application-exit confirmation handshake. The main process sends 'vlx:quit:requested' instead of showing a
   * native dialog, so the renderer can present a localized dialog carrying the "save workspace" checkbox.
   * `ack` stops the main-process watchdog; `confirm`/`cancel` report the user's decision.
   */
  quit: {
    onRequested: (cb) => {
      const handler = (_event, request) => cb(request);
      ipcRenderer.on("vlx:quit:requested", handler);
      return () => ipcRenderer.removeListener("vlx:quit:requested", handler);
    },
    ack: () => ipcRenderer.invoke("vlx:quit:ack"),
    confirm: () => ipcRenderer.invoke("vlx:quit:confirm"),
    cancel: () => ipcRenderer.invoke("vlx:quit:cancel"),
  },

  /**
   * Self-update of an AppImage installation. `supported` is fixed at window creation by the main process;
   * the release URL and signature never pass through the page. `downloadAndInstall` reports progress in the
   * same event shape as the Tauri updater plugin.
   */
  updater: {
    supported: process.argv.includes("--vlx-updater=1"),
    check: (headers, region) => ipcRenderer.invoke("vlx:updater:check", headers, region),
    downloadAndInstall: async (onEvent) => {
      const handler = (_e, ev) => onEvent?.(ev);
      ipcRenderer.on("vlx:updater:progress", handler);
      try {
        await ipcRenderer.invoke("vlx:updater:downloadAndInstall");
      } finally {
        ipcRenderer.removeListener("vlx:updater:progress", handler);
      }
    },
    relaunch: () => ipcRenderer.invoke("vlx:updater:relaunch"),
  },
  /** Whole-interface page zoom (src/platform/uiZoom.ts); the factor is clamped by the page before it gets here. */
  setZoomFactor: (factor) => {
    if (Number.isFinite(factor) && factor >= 0.5 && factor <= 3) webFrame.setZoomFactor(factor);
  },
  /** Native message box, used where the page has no dialog of its own (update results). */
  message: (opts) => ipcRenderer.invoke("vlx:dialog:message", opts),

  /** Explicitly install/uninstall the `vela` shell command, as in VS Code (shared by macOS settings and the native menu). */
  velaCommand: {
    status: () => ipcRenderer.invoke("vlx:velaCommand:status"),
    install: () => ipcRenderer.invoke("vlx:velaCommand:install"),
    uninstall: () => ipcRenderer.invoke("vlx:velaCommand:uninstall"),
  },

  /**
   * Built-in browser tabs (architecture document §17): delegate to the WebContentsView manager in the main
   * process (see main.cjs). Expose only this controlled method set; never pass ipcRenderer or webContents
   * handles to the page. Callers in platform/electron.ts must normalize each URL through ipc/browserUrl.ts first.
   */
  browser: {
    open: (tabId, url, rect) => ipcRenderer.invoke("vlx:browser:open", { tabId, url, rect }),
    navigate: (tabId, url) => ipcRenderer.invoke("vlx:browser:navigate", { tabId, url }),
    back: (tabId) => ipcRenderer.invoke("vlx:browser:back", { tabId }),
    forward: (tabId) => ipcRenderer.invoke("vlx:browser:forward", { tabId }),
    reload: (tabId) => ipcRenderer.invoke("vlx:browser:reload", { tabId }),
    stop: (tabId) => ipcRenderer.invoke("vlx:browser:stop", { tabId }),
    setBounds: (tabId, rect) => ipcRenderer.invoke("vlx:browser:setBounds", { tabId, rect }),
    setVisible: (tabId, visible) => ipcRenderer.invoke("vlx:browser:setVisible", { tabId, visible }),
    close: (tabId) => ipcRenderer.invoke("vlx:browser:close", { tabId }),
    /** Subscribe to state events from all browser tabs and return an unsubscribe function; callers filter by tabId. */
    onState: (cb) => {
      const handler = (_e, payload) => cb(payload);
      ipcRenderer.on("vlx:browser:state", handler);
      return () => ipcRenderer.removeListener("vlx:browser:state", handler);
    },
    /** Subscribe to new-window requests from all browser tabs; callers filter by tabId. */
    onPopup: (cb) => {
      const handler = (_e, payload) => cb(payload);
      ipcRenderer.on("vlx:browser:popup", handler);
      return () => ipcRenderer.removeListener("vlx:browser:popup", handler);
    },
  },
});
