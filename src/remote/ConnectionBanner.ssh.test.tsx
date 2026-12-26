//! Tests SSH remote-server-stopped banner and in-place restart with silent re-authentication.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const handlers = vi.hoisted(() => ({
  native: null as null | ((payload: { session: string; state: string; password?: string }) => void),
  socket: null as null | ((state: string, attempts: number) => void),
  unlisten: vi.fn(),
}));
vi.mock("../ipc/transport", () => ({
  isTauri: false,
  isRemoteWindow: true,
  remoteSshSession: "ssh-test",
  remoteConnectionKind: "ssh",
  emitNative: vi.fn().mockResolvedValue(undefined),
  listenNative: vi.fn(async (_event, callback) => {
    handlers.native = callback;
    return handlers.unlisten;
  }),
}));
vi.mock("../ipc/wsClient", () => ({
  wsClient: {
    onConnState: vi.fn((callback) => {
      handlers.socket = callback;
      return () => {};
    }),
    reconnectNow: vi.fn(),
    forceReconnect: vi.fn(),
    reauthenticateWithPassword: vi.fn().mockResolvedValue(true),
  },
}));

import { emitNative, listenNative } from "../ipc/transport";
import { wsClient } from "../ipc/wsClient";
import { setLang } from "../i18n";
import { ConnectionBanner } from "./ConnectionBanner";

beforeEach(() => {
  setLang("en");
  vi.clearAllMocks();
  handlers.native = null;
  handlers.socket = null;
});
afterEach(cleanup);

it("offers in-place restart on server-stopped and re-authenticates silently when restarted", async () => {
  const view = render(<ConnectionBanner />);
  await act(async () => {});
  expect(listenNative).toHaveBeenCalledWith("ssh://tunnel-state", expect.any(Function));

  act(() => handlers.native?.({ session: "ssh-test", state: "server-stopped" }));
  expect(screen.getByText(/Remote server has stopped/)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Restart server & reconnect" }));
  expect(emitNative).toHaveBeenCalledWith("vlx://ssh-restart-server", { session: "ssh-test" });
  expect(wsClient.reconnectNow).not.toHaveBeenCalled();

  act(() => handlers.native?.({ session: "ssh-test", state: "up", password: "fresh-password-123" }));
  expect(wsClient.reauthenticateWithPassword).toHaveBeenCalledWith("fresh-password-123");
  expect(wsClient.forceReconnect).not.toHaveBeenCalled();

  view.unmount();
  expect(handlers.unlisten).toHaveBeenCalledOnce();
});
