//! Local-only mobile terminal font size preference, completely isolated from the desktop
//! `termStore.termFontSize` setting so phones can fit more columns without shrinking desktop panes.

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useTermStore } from "../store/termStore";

export const MOBILE_TERM_FONT_STORAGE_KEY = "vlx-mobile-term-font-size";
export const MOBILE_TERM_FONT_MIN = 9;
export const MOBILE_TERM_FONT_MAX = 18;
export const MOBILE_TERM_FONT_DEFAULT_NARROW = 11;
export const MOBILE_TERM_NARROW_BREAKPOINT = 768;
const FALLBACK_DESKTOP_FONT_SIZE = 13;

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) fn();
}

export function clampMobileTermFontSize(size: number): number {
  const rounded = Math.round(size);
  if (!Number.isFinite(rounded)) return MOBILE_TERM_FONT_DEFAULT_NARROW;
  return Math.max(MOBILE_TERM_FONT_MIN, Math.min(MOBILE_TERM_FONT_MAX, rounded));
}

export function readStoredMobileTermFontSize(): number | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(MOBILE_TERM_FONT_STORAGE_KEY);
    if (raw === null || raw.trim() === "") return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return null;
    return clampMobileTermFontSize(parsed);
  } catch {
    return null;
  }
}

export function setMobileTermFontSize(size: number | null): void {
  try {
    if (typeof localStorage !== "undefined") {
      if (size === null) {
        localStorage.removeItem(MOBILE_TERM_FONT_STORAGE_KEY);
      } else {
        localStorage.setItem(
          MOBILE_TERM_FONT_STORAGE_KEY,
          String(clampMobileTermFontSize(size)),
        );
      }
    }
  } catch {
    // Ignore storage quota or private-browsing errors.
  }
  notifyListeners();
}

export function isNarrowMobileViewport(): boolean {
  return typeof window !== "undefined" && window.innerWidth < MOBILE_TERM_NARROW_BREAKPOINT;
}

export function resolveMobileTermFontSize(
  stored: number | null,
  desktopFontSize: number | undefined,
  narrow: boolean,
): number {
  if (stored !== null) return stored;
  if (narrow) return MOBILE_TERM_FONT_DEFAULT_NARROW;
  return typeof desktopFontSize === "number" && Number.isFinite(desktopFontSize)
    ? desktopFontSize
    : FALLBACK_DESKTOP_FONT_SIZE;
}

function subscribeStoredFontSize(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === MOBILE_TERM_FONT_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export interface MobileTermFontState {
  fontSize: number;
  custom: boolean;
  defaultFontSize: number;
  setFontSize: (size: number) => void;
  stepFontSize: (delta: number) => void;
  resetFontSize: () => void;
}

/** Subscribe to the mobile-only terminal font size without writing to desktop preferences. */
export function useMobileTermFontSize(): MobileTermFontState {
  const stored = useSyncExternalStore(
    subscribeStoredFontSize,
    readStoredMobileTermFontSize,
    () => null,
  );
  const desktopFontSize = useTermStore((s) => s.termFontSize);
  const [narrow, setNarrow] = useState(isNarrowMobileViewport);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => setNarrow(isNarrowMobileViewport());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const defaultFontSize = resolveMobileTermFontSize(null, desktopFontSize, narrow);
  const fontSize = resolveMobileTermFontSize(stored, desktopFontSize, narrow);

  const setFontSize = useCallback((size: number) => {
    setMobileTermFontSize(size);
  }, []);

  const stepFontSize = useCallback(
    (delta: number) => {
      setMobileTermFontSize(clampMobileTermFontSize(fontSize + delta));
    },
    [fontSize],
  );

  const resetFontSize = useCallback(() => {
    setMobileTermFontSize(null);
  }, []);

  return {
    fontSize,
    custom: stored !== null,
    defaultFontSize,
    setFontSize,
    stepFontSize,
    resetFontSize,
  };
}
