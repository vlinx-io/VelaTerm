// Sandboxed preload bridge for Electron remote-connection windows (SSH, paired URL, and account Full Access).
//
// Security: contextIsolation and sandbox are both enabled. This preload NEVER exposes `vlxNative`,
// `__VLX_ELECTRON__`, or `ipcRenderer` to the remote page. It only reads the initial remote-window
// identity (`__VLX_REMOTE__`), one-shot auto-login password (`__VLX_AUTOLOGIN__`), and optional host UI
// defaults prepared by the main process for this specific BrowserWindow.

const { contextBridge, ipcRenderer } = require("electron");

try {
  const initData = ipcRenderer.sendSync("vlx:remote:initData");
  if (initData && typeof initData === "object") {
    if (initData.defaults && typeof initData.defaults === "object") {
      try {
        for (const [key, val] of Object.entries(initData.defaults)) {
          if (typeof val === "string" && window.localStorage.getItem(key) === null) {
            window.localStorage.setItem(key, val);
          }
        }
      } catch {
        /* Storage may be unavailable on transient origins; ignore safely. */
      }
    }
    if (initData.remote && typeof initData.remote === "object") {
      contextBridge.exposeInMainWorld("__VLX_REMOTE__", initData.remote);
    }
    if (initData.autologin && typeof initData.autologin === "object") {
      contextBridge.exposeInMainWorld("__VLX_AUTOLOGIN__", initData.autologin);
    }
  }
} catch {
  /* If init metadata is unavailable, the page falls back to its normal login view. */
}
