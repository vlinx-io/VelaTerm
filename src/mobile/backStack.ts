//! LIFO back-action consumer registry for mobile workspace overlays and subviews.
//!
//! Native hosts (Android `ComponentDialog` system Back and iOS left-edge pan) call
//! `window.__VELATERM_HANDLE_BACK__()` before dismissing the remote workspace container.
//! Consumers are evaluated from innermost to outermost so open menus, modals, drawers,
//! composers, and session pages unwind one step at a time instead of tearing down the connection.

import { useEffect, useRef } from "react";

export type MobileBackConsumer = () => boolean;

const consumers: { invoke: MobileBackConsumer }[] = [];

/** Register a LIFO back consumer; returns an unregister callback. */
export function claimMobileBack(consumer: MobileBackConsumer): () => void {
  const entry = { invoke: consumer };
  consumers.push(entry);
  return () => {
    const index = consumers.indexOf(entry);
    if (index !== -1) consumers.splice(index, 1);
  };
}

/** React hook binding a back consumer while `enabled` is true. */
export function useMobileBackClaim(consumer: MobileBackConsumer | null, enabled = true): void {
  const latest = useRef(consumer);
  useEffect(() => {
    latest.current = consumer;
  });
  useEffect(() => {
    if (!enabled || !consumer) return;
    return claimMobileBack(() => latest.current?.() ?? false);
    // Re-register only when enabled or nullability changes; latest ref holds fresh closures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, consumer !== null]);
}

/** Run the topmost back consumer, closing open `<details>` menus first. Returns false at root. */
export function handleMobileBack(): boolean {
  if (typeof document !== "undefined") {
    const openMenus = Array.from(document.querySelectorAll<HTMLDetailsElement>("details.m-menu[open]"));
    if (openMenus.length > 0) {
      for (const menu of openMenus) menu.removeAttribute("open");
      return true;
    }
  }
  const snapshot = consumers.slice();
  for (let i = snapshot.length - 1; i >= 0; i--) {
    if (snapshot[i].invoke()) return true;
  }
  return false;
}

declare global {
  interface Window {
    __VELATERM_HANDLE_BACK__?: () => boolean;
    __VELATERM_OPEN_SESSION__?: (sessionId: string) => boolean;
  }
}

/** Expose `window.__VELATERM_HANDLE_BACK__` while the mobile workspace is mounted. */
export function useInstallMobileBackBridge(): void {
  useEffect(() => {
    window.__VELATERM_HANDLE_BACK__ = handleMobileBack;
    return () => {
      if (window.__VELATERM_HANDLE_BACK__ === handleMobileBack) {
        delete window.__VELATERM_HANDLE_BACK__;
      }
    };
  }, []);
}
