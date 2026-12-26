import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CodexReadReceipt } from "../types";

const state = vi.hoisted(() => ({
  activeSessionId: "s" as string | null,
  mobileActiveSessionId: null as string | null,
  notifications: {} as Record<string, number>,
  runtimes: {} as Record<string, { codexReadReceipt?: CodexReadReceipt | null }>,
  windowFocused: true,
  unreadHold: null as string | null,
  notifyEnabled: false,
  pendingSpawns: [],
  clearNotification: vi.fn(),
  setWindowFocused: vi.fn(),
  focusReturned: vi.fn(),
}));
vi.mock("../store/termStore", () => ({
  useTermStore: Object.assign((select: (value: typeof state) => unknown) => select(state), {
    getState: () => state,
    setState: (patch: Partial<typeof state>) => Object.assign(state, patch),
  }),
}));
vi.mock("../platform", () => ({ platform: {
  env: { hasNativeHost: true },
  window: {
    onNotificationClick: vi.fn().mockResolvedValue(() => {}),
    onFocusChanged: vi.fn().mockResolvedValue(() => {}),
  },
  badge: { setCount: vi.fn().mockResolvedValue(undefined) },
} }));
vi.mock("../notify", () => ({ getNotifyPermission: vi.fn(), requestNotifyPermission: vi.fn() }));
vi.mock("../mobile/nativeNotifications", () => ({ mobileNotifications: () => null }));

import { useNotifications } from "./useNotifications";

beforeEach(() => {
  vi.useFakeTimers();
  state.activeSessionId = "s";
  state.mobileActiveSessionId = null;
  state.notifications = {};
  state.runtimes = { s: { codexReadReceipt: { threadId: "native", revision: "r1" } } };
  state.windowFocused = true;
  state.unreadHold = null;
  state.clearNotification.mockClear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("acknowledges native unread state after the existing focused read delay", () => {
  renderHook(useNotifications);
  act(() => vi.advanceTimersByTime(1999));
  expect(state.clearNotification).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(state.clearNotification).toHaveBeenCalledWith("s");
});

it("does not acknowledge background sessions or a manually held pending marker", () => {
  state.windowFocused = false;
  const { rerender } = renderHook(useNotifications);
  act(() => vi.advanceTimersByTime(3000));
  expect(state.clearNotification).not.toHaveBeenCalled();
  state.windowFocused = true;
  state.unreadHold = "s";
  rerender();
  act(() => vi.advanceTimersByTime(3000));
  expect(state.clearNotification).not.toHaveBeenCalled();
});

it("restarts the read delay for a new native revision", () => {
  const { rerender } = renderHook(useNotifications);
  act(() => vi.advanceTimersByTime(1000));
  state.runtimes.s.codexReadReceipt = { threadId: "native", revision: "r2" };
  rerender();
  act(() => vi.advanceTimersByTime(1000));
  expect(state.clearNotification).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1000));
  expect(state.clearNotification).toHaveBeenCalledTimes(1);
});

it("cancels the acknowledgement when the user leaves the session", () => {
  const { rerender } = renderHook(useNotifications);
  act(() => vi.advanceTimersByTime(1000));
  state.activeSessionId = "other";
  rerender();
  act(() => vi.advanceTimersByTime(3000));
  expect(state.clearNotification).not.toHaveBeenCalled();
});
