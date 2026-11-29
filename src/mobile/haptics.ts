//! Lightweight fire-and-forget haptic bridge for Capacitor iOS/Android WebViews.
//!
//! Calls into the injected `__VELATERM_HAPTICS__` capability when hosted inside the mobile app,
//! falling back to a quiet no-op on desktop and ordinary browsers without throwing or logging.

export type MobileHapticKind = "light" | "medium" | "selection" | "success" | "error";

interface NativeHapticsBridge {
  trigger: (kind: MobileHapticKind) => void;
}

declare global {
  interface Window {
    __VELATERM_HAPTICS__?: NativeHapticsBridge;
  }
}

export function triggerHaptic(kind: MobileHapticKind): void {
  if (typeof window === "undefined") return;
  try {
    window.__VELATERM_HAPTICS__?.trigger(kind);
  } catch {
    // Haptic feedback is strictly cosmetic and must never interrupt user actions.
  }
}
