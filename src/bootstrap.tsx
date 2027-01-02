//! The application itself: styles, global guards, the active dictionary and the React root.
//! It is loaded as a dynamic chunk by main.tsx, so none of it delays the startup skeleton in index.html.
import "./platform/webkitCompat";
import { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
import "@xterm/xterm/css/xterm.css";
// Bundle JetBrains Mono locally for offline use instead of loading it from Google Fonts.
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/jetbrains-mono/400-italic.css";
// Embedded symbol fallback (U+23E9–23FA, about 1.5 KB) supplies media glyphs missing from JetBrains Mono, and
// box drawing / block elements (U+2500–259F) come from JetBrains Mono itself so they match the cell width.
import "./styles/fonts.css";
import "./styles/index.css";
import App from "./App";
import { initI18n, t } from "./i18n";
import { isMobileView } from "./mobile/detect";
import { ConnectionBanner } from "./remote/ConnectionBanner";
import { LoginGate } from "./remote/LoginGate";
import { RemoteCloseModal } from "./remote/RemoteCloseModal";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { isDeferredResizeNotification } from "./platform/resizeObserverError";
import { installTauriLinkHandler } from "./platform/tauriLinkHandler";
import { installMacTextUndoGuard } from "./platform/macTextUndoGuard";
import { installWebkitArrowInputGuard } from "./platform/webkitArrowInputGuard";
import { platform } from "./platform";
import { applyStoredUiZoom } from "./platform/uiZoom";

// The phone layout is a separate interface the desktop never shows, so it loads only when selected.
const MobileApp = lazy(() => import("./mobile/MobileApp"));

// Restore this device's interface zoom before the first paint; the native zoom does not survive a relaunch.
applyStoredUiZoom();

// Scope automatic system-browser links to application pages. The opener plugin's global injection
// would also intercept links in unprivileged browser tabs before their native new-window handler.
const removeTauriLinkHandler = installTauriLinkHandler((url) => platform.opener.openExternal(url));
// Guard every input, textarea, and contenteditable field against WKWebView inserting U+001C–U+001F
// control characters when an arrow key is pressed at an input boundary.
const removeWebkitArrowInputGuard = installWebkitArrowInputGuard();
// Route macOS Cmd+Z / Cmd+Shift+Z on plain `<input>` and `<textarea>` controls to native editing
// history (AppKit's Undo/Redo menu accelerators are omitted so JS editors receive the chords).
const removeMacTextUndoGuard = installMacTextUndoGuard();
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    removeTauriLinkHandler();
    removeWebkitArrowInputGuard();
    removeMacTextUndoGuard();
  });
}

// The main UI uses only application context menus. WKWebView otherwise shows native Reload/AutoFill
// items in uncovered areas, mixing unrelated actions and styles. Cancel only the browser default in
// capture phase; propagation continues to terminal, tab, file-tree, and editor React handlers.
document.addEventListener("contextmenu", (event) => event.preventDefault(), { capture: true });

// A file dragged from the OS onto an area that does not take it would otherwise get the WebView's default
// action: the whole window navigates to the file and the interface is gone. Drop targets that accept files
// (file tree, sidebar, image paste) cancel the event themselves, so this bubble-phase fallback only claims
// what nobody handled and marks it "none", which shows the no-drop cursor and keeps the drop from firing.
const unhandledFileDrag = (event: DragEvent) =>
  !event.defaultPrevented && !!event.dataTransfer?.types.includes("Files");
window.addEventListener("dragover", (event) => {
  if (!unhandledFileDrag(event)) return;
  event.preventDefault();
  event.dataTransfer!.dropEffect = "none";
});
window.addEventListener("drop", (event) => {
  if (unhandledFileDrag(event)) event.preventDefault();
});

// macOS text services (auto-capitalization, autocorrect, spell-check marking) apply to every
// editable element in WKWebView unless the page opts out per element. Project names, paths, and
// commands must arrive verbatim, so opt out globally on focus instead of repeating the three
// attributes in each component (FormModal had them; CreateProjectModal and others did not).
// focusin fires before the first keystroke and costs nothing on the terminal render hot path,
// unlike a subtree MutationObserver. Attributes already set in JSX win: only absent ones are added.
document.addEventListener("focusin", (event) => {
  const el = event.target;
  if (!(el instanceof HTMLElement)) return;
  const editable =
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el.isContentEditable;
  if (!editable) return;
  // Preserve mobile natural-language keyboard features (autocorrect, capitalization, QuickPath)
  // on explicitly opted-in AI prompt composers (ChatPane and TerminalComposer).
  if (el.dataset.naturalText === "true") return;
  if (!el.hasAttribute("autocapitalize")) el.setAttribute("autocapitalize", "none");
  if (!el.hasAttribute("autocorrect")) el.setAttribute("autocorrect", "off");
  if (!el.hasAttribute("spellcheck")) el.setAttribute("spellcheck", "false");
});

// Global fallback: render unhandled errors outside React directly into a DOM panel.
installGlobalErrorOverlay();

// ─── Terminal glyph-width correction for desktop WKWebView ─────────────────
// WKWebView canvas measureText may miss the requested font: 13 px Menlo `W` measured 14.30 px while
// the DOM rendered 7.84 px. xterm 6 still prefers OffscreenCanvas in CharSizeService and treats the
// difference from DOM glyph width as letter spacing, spreading every character. Hiding OffscreenCanvas
// makes xterm fall back to consistent DOM measurement. Chrome remote access does not need this, and
// no project or xterm component other than CharSizeService uses OffscreenCanvas here.
if ("__TAURI_INTERNALS__" in window) {
  (window as unknown as Record<string, unknown>).OffscreenCanvas = undefined;
}

// Dictionaries other than English load on demand, so wait for the active one before the first paint;
// otherwise a non-English user briefly sees English and then a full re-render. `finally` rather than
// `then`: if the dictionary fails to load there is nothing to wait for, and English is a usable UI.
//
// Do not use React.StrictMode: development double mounting would duplicate xterm instances and PTY
// spawns. Select the mobile layout once at startup for non-Tauri narrow touch screens or overrides.
void initI18n().finally(() => {
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <ErrorBoundary>
      <LoginGate>{isMobileView() ? <Suspense fallback={null}><MobileApp /></Suspense> : <App />}</LoginGate>
      <RemoteCloseModal />
      <ConnectionBanner />
    </ErrorBoundary>,
  );
});

function installGlobalErrorOverlay() {
  let overlayEl: HTMLElement | null = null;

  function show(title: string, detail: string) {
    if (overlayEl) {
      // Append to the existing panel.
      const pre = overlayEl.querySelector("pre");
      if (pre) pre.textContent += "\n\n" + title + "\n" + detail;
      return;
    }
    overlayEl = document.createElement("div");
    Object.assign(overlayEl.style, {
      position: "fixed",
      inset: "0",
      zIndex: "99998",
      background: "rgba(0,0,0,0.85)",
      color: "#e0e0e0",
      fontFamily: 'var(--font-ui, -apple-system, system-ui, sans-serif)',
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "24px",
    });
    // Assign text through DOM properties rather than interpolated HTML; error messages use textContent.
    overlayEl.innerHTML = `
      <div style="max-width:560px;width:100%;background:#242424;border:1px solid #333;border-radius:12px;padding:28px">
        <div data-overlay-title style="font-size:15px;font-weight:700;margin-bottom:6px"></div>
        <div data-overlay-desc style="font-size:12px;color:#999;margin-bottom:14px"></div>
        <pre style="font-family:var(--font-mono, Menlo, Monaco, monospace);margin:0 0 16px;padding:10px 12px;background:#1e1e1e;border:1px solid #333;border-radius:6px;font-size:11px;line-height:1.5;color:#ff8080;overflow:auto;max-height:240px;white-space:pre-wrap;word-break:break-all"></pre>
        <button style="font-family:inherit;padding:8px 20px;border:none;border-radius:6px;background:#4a9eff;color:#fff;font-size:13px;font-weight:600;cursor:pointer"></button>
      </div>`;
    overlayEl.querySelector("[data-overlay-title]")!.textContent = t("err.uncaughtTitle");
    overlayEl.querySelector("[data-overlay-desc]")!.textContent = t("err.uncaughtDesc");
    overlayEl.querySelector("button")!.textContent = t("err.reload");
    const pre = overlayEl.querySelector("pre")!;
    pre.textContent = title + "\n" + detail;
    overlayEl.querySelector("button")!.onclick = () => location.reload();
    const native = (window as { __VELATERM_CONNECTION_MENU__?: boolean }).__VELATERM_CONNECTION_MENU__;
    if (native || (window.innerWidth < 768 && history.length > 1)) {
      const back = overlayEl.querySelector("button")!.cloneNode(false) as HTMLButtonElement;
      back.textContent = t("mobile.back"); back.style.marginLeft = "12px"; back.style.minHeight = "44px";
      back.onclick = () => native ? location.assign("velaterm-ui://close") : history.back();
      overlayEl.querySelector("button")!.after(back);
    }
    document.body.appendChild(overlayEl);
  }

  window.addEventListener("error", (e) => {
    if (isDeferredResizeNotification(e)) {
      // Keep the browser's console diagnostic without blocking the UI with a reload dialog.
      return;
    }
    const message = e.error?.message ?? e.message ?? "Unknown error";
    const detail = e.error?.stack ?? `at ${e.filename}:${e.lineno}:${e.colno}`;
    show(message, detail);
  });

  window.addEventListener("unhandledrejection", (e) => {
    const err = e.reason;
    // Connection, disconnect, and handshake-auth failures are handled by banners, reconnect, or login.
    // Suppress the global fallback and the browser's default unhandled-rejection report.
    if (err && typeof err === "object" && (err as { expected?: boolean }).expected) {
      e.preventDefault();
      return;
    }
    if (err instanceof Error) {
      show(err.message, err.stack ?? "");
    } else {
      show("Unhandled Promise Rejection", String(err));
    }
  });
}
