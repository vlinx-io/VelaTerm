//! Cross-shell persistence for first-run onboarding completion.
//!
//! Mirrors `vlx-onboarding-completed` through `settingsSync` so Tauri, Electron (which binds a new
//! dynamic loopback port on each launch), and browser clients share the same completion state in
//! SQLite `app_settings` while localStorage provides synchronous first-frame reads.

import { flushNow, pushSetting } from "./settingsSync";

export const ONBOARDING_COMPLETED_KEY = "vlx-onboarding-completed";

const listeners = new Set<() => void>();
let completedForRun = false;

export function isOnboardingCompleted(): boolean {
  try {
    return completedForRun || localStorage.getItem(ONBOARDING_COMPLETED_KEY) === "1";
  } catch {
    return completedForRun;
  }
}

export function subscribeOnboardingCompleted(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === ONBOARDING_COMPLETED_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Notify subscribers after backend reconciliation updates the cached completion state. */
export function notifyOnboardingChanged(): void {
  listeners.forEach((listener) => listener());
}

/** Mark onboarding completed locally and flush to backend `app_settings` across shells. */
export function markOnboardingCompleted(): void {
  completedForRun = true;
  try {
    localStorage.setItem(ONBOARDING_COMPLETED_KEY, "1");
  } catch {
    // Keep onboarding closed for this run when browser storage is unavailable.
  }
  pushSetting(ONBOARDING_COMPLETED_KEY, "1");
  void flushNow(2000);
  notifyOnboardingChanged();
}

/** Reset in-memory completion cache; intended for unit tests only. */
export function resetOnboardingRunCacheForTests(): void {
  completedForRun = false;
}
