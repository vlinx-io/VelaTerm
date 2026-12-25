//! Notification lifecycle: focus tracking, stale-marker cleanup on foreground return without
//! navigation, delayed read clearing, and Dock badges.

import { useEffect } from "react";
import { platform } from "../platform";
import { getNotifyPermission, requestNotifyPermission } from "../notify";
import { mobileNotifications } from "../mobile/nativeNotifications";
import { useTermStore } from "../store/termStore";

/**
 * Delay before clearing a viewed notification. It also controls the transition from waiting-for-reply
 * to viewed: retain the former for two seconds after opening to avoid an instantaneous status change.
 */
const CLEAR_DELAY_MS = 2000;

export function useNotifications(): void {
  const activeSessionId = useTermStore((s) => s.activeSessionId);
  const mobileActiveSessionId = useTermStore((s) => s.mobileActiveSessionId);
  const viewedSessionId = activeSessionId ?? mobileActiveSessionId;
  const notifications = useTermStore((s) => s.notifications);
  const windowFocused = useTermStore((s) => s.windowFocused);
  const setWindowFocused = useTermStore((s) => s.setWindowFocused);
  const focusReturned = useTermStore((s) => s.focusReturned);
  const clearNotification = useTermStore((s) => s.clearNotification);
  const codexReadReceipt = useTermStore((s) => viewedSessionId ? s.runtimes[viewedSessionId]?.codexReadReceipt : null);

  // Request system permission once at startup only when notifications are enabled and the decision
  // is still default. Desktop may show a system prompt; browsers may ignore gestureless requests,
  // which notify.ts handles without error.
  useEffect(() => {
    if (!useTermStore.getState().notifyEnabled) return;
    let cancelled = false;
    void getNotifyPermission().then((p) => {
      if (!cancelled && p === "default") void requestNotifyPermission();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Native notification clicks emit a session ID, focus its session, and raise the window. Desktop
  // and remote windows receive this event; browsers use Web Notification onclick in notify.ts.
  useEffect(() => {
    if (!platform.env.hasNativeHost) return;
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void platform.window
      .onNotificationClick((id) => {
        if (!id) return;
        useTermStore.getState().openSession(id);
        // Some windows may lack setFocus ACL permission; the platform layer handles that safely.
        void platform.window.setFocus();
      })
      .then((u) => {
        if (!u) return;
        if (disposed) u();
        else unlisten = u;
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  // Track focus to suppress notifications while visible and clear stale markers on foreground return.
  // Do not jump to the newest notification, which made focus jitter switch active work unexpectedly.
  // Desktop and remote windows use Tauri focus events; browsers/mobile fall back to DOM focus/blur.
  // Remote windows retain `__TAURI_INTERNALS__` despite WS transport, making onFocusChanged more
  // reliable than document.hasFocus() in macOS WKWebView. open_remote_window grants core:event.
  useEffect(() => {
    if (!platform.env.hasNativeHost) {
      const syncFocus = () => {
        const focused = (typeof document === "undefined" || !document.hidden) && document.hasFocus();
        setWindowFocused(focused);
        if (focused) focusReturned();
      };
      const onFocus = () => {
        if (typeof document !== "undefined" && document.hidden) return;
        setWindowFocused(true);
        focusReturned();
      };
      const onBlur = () => setWindowFocused(false);
      const onVisibility = () => {
        if (document.hidden) setWindowFocused(false);
        else {
          setWindowFocused(true);
          focusReturned();
        }
      };
      window.addEventListener("focus", onFocus);
      window.addEventListener("blur", onBlur);
      document.addEventListener("visibilitychange", onVisibility);
      syncFocus();
      return () => {
        window.removeEventListener("focus", onFocus);
        window.removeEventListener("blur", onBlur);
        document.removeEventListener("visibilitychange", onVisibility);
      };
    }
    let unlisten: (() => void) | undefined;
    let disposed = false;
    void platform.window
      .onFocusChanged((focused) => {
        setWindowFocused(focused);
        if (focused) focusReturned();
      })
      .then((u) => {
        if (disposed) u();
        else unlisten = u;
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [setWindowFocused, focusReturned]);

  // A Pending mark set on the active session holds only while it stays active; leaving it releases the hold,
  // so coming back later reads it as usual.
  const unreadHold = useTermStore((s) => s.unreadHold);
  useEffect(() => {
    if (unreadHold && unreadHold !== viewedSessionId) useTermStore.setState({ unreadHold: null });
  }, [unreadHold, viewedSessionId]);

  // Clear the active session's marker after it remains focused and visible for the delay.
  useEffect(() => {
    if (!windowFocused || !viewedSessionId) return;
    if (!(viewedSessionId in notifications) && !codexReadReceipt) return;
    if (unreadHold === viewedSessionId) return;
    const t = setTimeout(() => {
      clearNotification(viewedSessionId);
      void mobileNotifications()?.dismiss?.(viewedSessionId).catch(() => {});
    }, CLEAR_DELAY_MS);
    return () => clearTimeout(t);
  }, [windowFocused, viewedSessionId, notifications, clearNotification, unreadHold, codexReadReceipt]);

  // Per-window pending count equals unread sessions plus pending spawn confirmations. Desktop
  // hosts show it on each window's title and sum across open windows for the Dock badge; plain
  // browsers ignore it.
  const pendingSpawnCount = useTermStore((s) => s.pendingSpawns.length);
  const badgeCount = Object.keys(notifications).length + pendingSpawnCount;
  useEffect(() => {
    void platform.badge.setCount(badgeCount);
  }, [badgeCount]);
}
