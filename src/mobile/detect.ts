//! Select the mobile layout only outside Tauri/Electron and when running inside the Capacitor
//! native mobile shell, requested via `?view=mobile`, or on a narrow touch device.
//!
//! Decoupling native mobile host detection from screen width ensures unfolded foldables, iPads,
//! and Android tablets (`>= 768px`) keep the native connection menu, back stack, push binding,
//! haptics, KeyBar, and touch terminal while MobileApp adapts to a two-column Master-Detail layout.

export function isNativeMobileHost(): boolean {
  if (typeof window === "undefined") return false;
  if ((window as Window & { __VELATERM_CONNECTION_MENU__?: boolean }).__VELATERM_CONNECTION_MENU__ === true) {
    return true;
  }
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return /VelaTermMobile\//.test(ua);
}

export function isMobileView(): boolean {
  if (typeof window === "undefined") return false;
  // Desktop shells never use the mobile view. Tauri (`__TAURI_INTERNALS__`, including remote wry
  // WebViews) and Electron (`__VLX_ELECTRON__`, injected by preload) are always desktop contexts.
  if ("__TAURI_INTERNALS__" in window || "__VLX_ELECTRON__" in window) return false;
  // Manual override: the `?view=desktop|mobile` query parameter takes precedence over detection.
  const param = new URLSearchParams(window.location.search).get("view");
  if (param === "mobile") return true;
  if (param === "desktop") return false;
  // Native Capacitor iOS/Android hosts always mount MobileApp (which renders Master-Detail at >= 768px).
  if (isNativeMobileHost()) return true;
  // Auto-detect a coarse pointer and a viewport shorter side below 768px.
  const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return coarse && shortSide < 768;
}
