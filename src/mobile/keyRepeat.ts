//! Hold-to-repeat controller for mobile terminal accessory keys (arrows, navigation).
//!
//! Modeled after Orca's `terminal-accessory-repeat.ts`: fires once immediately on pointerdown,
//! waits `KEY_REPEAT_DELAY_MS`, then repeats every `KEY_REPEAT_INTERVAL_MS` until pointerup,
//! pointercancel, pointerleave, blur, visibility change, or unmount.

import { useCallback, useEffect, useRef } from "react";

export const KEY_REPEAT_DELAY_MS = 400;
export const KEY_REPEAT_INTERVAL_MS = 45;

export interface KeyRepeatController {
  start(action: () => void): void;
  stop(): void;
}

export function createKeyRepeatController(
  initialDelayMs = KEY_REPEAT_DELAY_MS,
  intervalMs = KEY_REPEAT_INTERVAL_MS,
): KeyRepeatController {
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    generation += 1;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const start = (action: () => void) => {
    stop();
    const active = generation;
    action();
    const tick = () => {
      timer = null;
      if (generation !== active) return;
      action();
      if (generation === active) {
        timer = setTimeout(tick, intervalMs);
      }
    };
    timer = setTimeout(tick, initialDelayMs);
  };

  return { start, stop };
}

export function useKeyRepeat(): KeyRepeatController {
  const controllerRef = useRef<KeyRepeatController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createKeyRepeatController();
  }
  const stop = useCallback(() => controllerRef.current?.stop(), []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) stop();
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [stop]);

  return controllerRef.current;
}
