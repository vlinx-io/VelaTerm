//! Regression coverage for the WS-handshake rate-limit path (FIX: every E2EE handshake failure was
//! shown as an expired-link/wrong-password terminal screen): a `rate_limited` reason returns to the
//! password form with the same login.rateLimited message the HTTP-429 path uses, while credential
//! failures keep the terminal auth-failed guidance.
//!
//! Also covers the silent-relogin latch: an explicit password rejection latches reloginRejected and
//! stops silent retries, but HTTP 429 (rate limiting) is temporary and must NOT be latched — a later
//! auth-lost event retries and can succeed once the limit expires.

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const {
  authLostCbs,
  connCbs,
  pairingMode,
  passwordlessPairing,
  session,
  wsClientMock,
  transportMock,
  tunnelCbs,
} = vi.hoisted(() => {
  const authLostCbs = new Set<(reason?: "rate_limited" | "unauthorized") => void>();
  const connCbs = new Set<(state: string) => void>();
  const tunnelCbs = new Set<(payload: { session: string; state: string; password?: string }) => void>();
  const pairingMode = { value: true };
  const passwordlessPairing = { value: false };
  // Stateful token so the mode-check effect's getSessionToken sees the token the autologin stored,
  // exactly like the real wsClient.
  const session = { token: null as string | null };
  return {
    authLostCbs,
    connCbs,
    tunnelCbs,
    pairingMode,
    passwordlessPairing,
    session,
    wsClientMock: {
      isPairingMode: () => pairingMode.value,
      isPasswordlessPairing: () => passwordlessPairing.value,
      onAuthLost: (cb: (reason?: "rate_limited" | "unauthorized") => void) => {
        authLostCbs.add(cb);
        return () => authLostCbs.delete(cb);
      },
      onConnState: (cb: (state: string) => void) => {
        connCbs.add(cb);
        return () => { connCbs.delete(cb); };
      },
      getSessionToken: () => session.token,
      authHeaders: () => ({}),
      setSessionToken: vi.fn((tok: string) => {
        session.token = tok;
      }),
      setPairingPassword: vi.fn(),
      reconnectNow: vi.fn(),
      forceReconnect: vi.fn(),
    },
    transportMock: {
      isTauri: false,
      isRemoteWindow: false,
      remoteSshSession: null as string | null,
      remoteConnectionKind: "ssh" as "ssh" | "wsl",
      emitNative: vi.fn().mockResolvedValue(undefined),
      listenNative: vi.fn(async (_event: string, cb: (payload: { session: string; state: string; password?: string }) => void) => {
        tunnelCbs.add(cb);
        return () => {
          tunnelCbs.delete(cb);
        };
      }),
    },
  };
});

vi.mock("../i18n", () => ({
  // Echo keys so assertions are locale-independent.
  useT: () => (key: string) => key,
}));
vi.mock("../ipc/transport", () => transportMock);
vi.mock("../ipc/reqLog", () => ({ recordRequestError: vi.fn() }));
vi.mock("../ipc/wsClient", () => ({ wsClient: wsClientMock }));

import { LoginGate } from "./LoginGate";

afterEach(() => {
  cleanup();
  authLostCbs.clear();
  connCbs.clear();
  tunnelCbs.clear();
  delete (window as { __VELATERM_LOGIN__?: unknown }).__VELATERM_LOGIN__;
  pairingMode.value = true;
  passwordlessPairing.value = false;
  session.token = null;
  transportMock.isRemoteWindow = false;
  transportMock.remoteSshSession = null;
  transportMock.remoteConnectionKind = "ssh";
  delete (window as { __VLX_AUTOLOGIN__?: unknown }).__VLX_AUTOLOGIN__;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const fireAuthLost = (reason?: "rate_limited" | "unauthorized") =>
  act(() => {
    for (const cb of authLostCbs) cb(reason);
  });

describe("LoginGate E2EE handshake failures", () => {
  it("shows the rate-limit message on the password form for a rate_limited handshake", () => {
    render(<LoginGate>app</LoginGate>);
    fireAuthLost("rate_limited");
    // Back on the login form (password input present) with the rate-limit explanation, not the
    // terminal expired-link screen and not a wrong-password message.
    expect(screen.getByPlaceholderText("login.passwordPlaceholder")).toBeTruthy();
    expect(screen.getByText("login.rateLimited")).toBeTruthy();
    expect(screen.queryByText("login.authFailed")).toBeNull();
  });

  it("keeps the terminal auth-failed guidance for credential failures", () => {
    render(<LoginGate>app</LoginGate>);
    fireAuthLost("unauthorized");
    expect(screen.getByText("login.authFailed")).toBeTruthy();
    expect(screen.queryByPlaceholderText("login.passwordPlaceholder")).toBeNull();
  });

  it("treats a missing reason as a credential failure (decrypt failure path)", () => {
    render(<LoginGate>app</LoginGate>);
    fireAuthLost();
    expect(screen.getByText("login.authFailed")).toBeTruthy();
  });

  it("enters directly without a password prompt for passwordless E2EE pairing links", () => {
    passwordlessPairing.value = true;
    render(<LoginGate>app</LoginGate>);
    expect(screen.getByText("app")).toBeTruthy();
    expect(screen.queryByPlaceholderText("login.passwordPlaceholder")).toBeNull();
  });
});

describe("LoginGate non-pairing (token) mode on rate_limited", () => {
  // Pins the CURRENT behavior of the token-session branch: a rate_limited handshake reason is not
  // treated specially there — with a known password the gate immediately fires the next silent
  // relogin against /api/login, spending another attempt of the very budget that was just exhausted.
  // If that behavior is ever changed (e.g. backoff on rate_limited), this test must change with it.
  it("fires an immediate silent relogin even when the reason is rate_limited", async () => {
    pairingMode.value = false;
    (window as { __VLX_AUTOLOGIN__?: { password: string } }).__VLX_AUTOLOGIN__ = {
      password: "pw",
    };
    const loginCalls: string[] = [];
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/mode") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ requirePairing: false }) });
      }
      if (url === "/api/me") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      if (url === "/api/login") {
        loginCalls.push(url);
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ token: "tok" }) });
      }
      return Promise.resolve({ ok: false, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<LoginGate>app</LoginGate>);
    // Autologin performs the first /api/login and mounts the app.
    await waitFor(() => expect(loginCalls.length).toBe(1));
    await screen.findByText("app");

    fireAuthLost("rate_limited");
    // Current behavior under pin: the rate-limit reason does not suppress or delay the silent
    // relogin — a second /api/login fires immediately and, on success, the client reconnects.
    await waitFor(() => expect(loginCalls.length).toBe(2));
    await waitFor(() => expect(wsClientMock.reconnectNow).toHaveBeenCalled());
  });
});

/** Minimal Response-like object covering the `ok`/`status`/`json()` surface LoginGate reads. */
function resp(status: number, body: unknown = {}) {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) };
}

/** Stub fetch: /api/mode reports plain password login; /api/login pops queued responses in order. */
function stubFetch(loginResponses: Array<ReturnType<typeof resp>>) {
  const fetchMock = vi.fn((url: string) => {
    if (url === "/api/mode") return Promise.resolve(resp(200, { requirePairing: false }));
    if (url === "/api/login") {
      const r = loginResponses.shift();
      return r ? Promise.resolve(r) : Promise.reject(new Error("no queued login response"));
    }
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Render the gate in token mode, wait for the password form, and log in manually so the gate's
 * passwordRef holds "pw" for the silent-relogin path. */
async function loginManually() {
  pairingMode.value = false;
  render(<LoginGate>APP-CONTENT</LoginGate>);
  await waitFor(() => screen.getByPlaceholderText("login.passwordPlaceholder"));
  fireEvent.change(screen.getByPlaceholderText("login.passwordPlaceholder"), {
    target: { value: "pw" },
  });
  fireEvent.click(screen.getByText("login.connect"));
  await waitFor(() => screen.getByText("APP-CONTENT"));
}

describe("LoginGate relogin latch", () => {
  it("does not latch a 429 relogin: a later auth-lost retries and succeeds", async () => {
    const fetchMock = stubFetch([
      resp(200, { token: "tk-1" }), // manual login
      resp(429), // silent relogin hits the rate limiter — temporary, must not latch
      resp(200, { token: "tk-2" }), // retry after the limit expired
    ]);
    await loginManually();

    // Credentials lost; the silent relogin runs into the rate limiter: back on the password form
    // with the rate-limit message, not silently latched as a rejection.
    fireAuthLost();
    await waitFor(() => screen.getByText("login.rateLimited"));
    expect(screen.queryByText("APP-CONTENT")).toBeNull();

    // A later auth-lost event must retry (not be suppressed by a latch) and succeed.
    fireAuthLost();
    await waitFor(() => screen.getByText("APP-CONTENT"));
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/login").length).toBe(3);
  });

  it("still latches an explicit password rejection: no further silent relogin attempts", async () => {
    const fetchMock = stubFetch([
      resp(200, { token: "tk-1" }), // manual login
      resp(401), // explicit rejection — latches until the next successful manual login
    ]);
    await loginManually();

    fireAuthLost();
    await waitFor(() => screen.getByPlaceholderText("login.passwordPlaceholder"));

    // A second auth-lost event must NOT trigger another silent login attempt.
    fireAuthLost();
    await waitFor(() => screen.getByPlaceholderText("login.passwordPlaceholder"));
    expect(fetchMock.mock.calls.filter(([u]) => u === "/api/login").length).toBe(2);
  });
});

function installNative(savePassword = vi.fn(async (_value: string) => {})) {
  const bridge = {savePassword, back: vi.fn()};
  Object.assign(window, {__VELATERM_LOGIN__: bridge});
  return bridge;
}
function submitPairing() {
  fireEvent.change(screen.getByPlaceholderText("login.passwordPlaceholder"), {target: {value: "fixture-password"}});
  fireEvent.click(screen.getByText("login.connect"));
}
function online() { act(() => { for (const cb of connCbs) cb("online"); }); }

describe("mobile login password storage and navigation", () => {
  it("saves once after pairing authentication succeeds, never just on submit", async () => {
    const bridge = installNative();
    render(<LoginGate>APP</LoginGate>);
    submitPairing();
    expect(bridge.savePassword).not.toHaveBeenCalled();
    online();
    await waitFor(() => expect(bridge.savePassword).toHaveBeenCalledWith("fixture-password"));
    online();
    expect(bridge.savePassword).toHaveBeenCalledTimes(1);
  });
  it("does not overwrite a saved password after a rejected handshake", () => {
    const bridge = installNative();
    render(<LoginGate>APP</LoginGate>);
    submitPairing(); fireAuthLost("unauthorized"); online();
    expect(bridge.savePassword).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("mobile.back"));
    expect(bridge.back).toHaveBeenCalledOnce();
  });
  it("returns directly from the password form without saving or logging in", () => {
    const bridge = installNative();
    render(<LoginGate>APP</LoginGate>);
    fireEvent.click(screen.getByText("mobile.back"));
    expect(bridge.back).toHaveBeenCalledOnce();
    expect(bridge.savePassword).not.toHaveBeenCalled();
    expect(wsClientMock.setPairingPassword).not.toHaveBeenCalled();
  });
  it("clears the saved password only after successful login when remember is unchecked", async () => {
    const bridge = installNative();
    render(<LoginGate>APP</LoginGate>);
    fireEvent.click(screen.getByLabelText("connect.rememberPassword"));
    submitPairing();
    expect(bridge.savePassword).not.toHaveBeenCalled();
    online();
    await waitFor(() => expect(bridge.savePassword).toHaveBeenCalledWith(""));
  });
  it("reports storage failure and retries saving without repeating authentication", async () => {
    const bridge = installNative(vi.fn().mockRejectedValueOnce(new Error("fixture failure")).mockResolvedValue(undefined));
    render(<LoginGate>APP</LoginGate>);
    submitPairing(); online();
    await screen.findByText("login.passwordSaveFailed");
    expect(screen.getByText("APP")).toBeTruthy();
    fireEvent.click(screen.getByText("common.retry"));
    await waitFor(() => expect(screen.queryByText("login.passwordSaveFailed")).toBeNull());
    expect(bridge.savePassword).toHaveBeenCalledTimes(2);
    expect(wsClientMock.setPairingPassword).toHaveBeenCalledTimes(1);
  });
  it("persists after a valid token response, but not a 200 without a token", async () => {
    const bridge = installNative();
    pairingMode.value = false;
    stubFetch([resp(200), resp(200, {token: "fixture-token"})]);
    render(<LoginGate>APP</LoginGate>);
    await screen.findByPlaceholderText("login.passwordPlaceholder");
    submitPairing();
    await screen.findByText("login.failed");
    expect(bridge.savePassword).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("login.connect"));
    await screen.findByText("APP");
    expect(bridge.savePassword).toHaveBeenCalledWith("fixture-password");
  });
  it("uses an injected password without rewriting it during automatic login", async () => {
    const bridge = installNative();
    pairingMode.value = false;
    Object.assign(window, {__VLX_AUTOLOGIN__: {password: "saved-fixture-password"}});
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url === "/api/login" ? resp(200, {token: "fixture-token"}) : resp(200, {requirePairing: false})));
    render(<LoginGate>APP</LoginGate>);
    await screen.findByText("APP");
    expect(bridge.savePassword).not.toHaveBeenCalled();
  });
  it("does not offer native password storage in an ordinary browser", () => {
    render(<LoginGate>APP</LoginGate>);
    expect(screen.queryByLabelText("connect.rememberPassword")).toBeNull();
    expect(screen.getByPlaceholderText("login.passwordPlaceholder").getAttribute("autocomplete")).toBe("current-password");
  });
});

describe("LoginGate SSH tunnel password refresh", () => {
  it("requests host credential refresh on stale password rejection and auto-logs in with fresh tunnel password", async () => {
    pairingMode.value = false;
    transportMock.isRemoteWindow = true;
    transportMock.remoteSshSession = "ssh-sess-1";
    transportMock.remoteConnectionKind = "ssh";
    (window as { __VLX_AUTOLOGIN__?: { password: string } }).__VLX_AUTOLOGIN__ = {
      password: "stale-password",
    };

    const loginPasswords: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        if (url === "/api/mode") return Promise.resolve(resp(200, { requirePairing: false }));
        if (url === "/api/me") return Promise.resolve(resp(200));
        if (url === "/api/login") {
          const body = JSON.parse(String(init?.body ?? "{}")) as { password?: string };
          loginPasswords.push(body.password ?? "");
          if (body.password === "fresh-password") {
            return Promise.resolve(resp(200, { token: "tok-fresh" }));
          }
          return Promise.resolve(resp(401));
        }
        return Promise.resolve(resp(404));
      }),
    );

    render(<LoginGate>APP-CONTENT</LoginGate>);

    // Initial auto-login rejects stale-password and triggers a one-shot host refresh kick.
    await waitFor(() => expect(loginPasswords).toEqual(["stale-password"]));
    await waitFor(() =>
      expect(transportMock.emitNative).toHaveBeenCalledWith("vlx://ssh-reconnect", {
        session: "ssh-sess-1",
      }),
    );
    expect(screen.queryByText("APP-CONTENT")).toBeNull();

    // Host rebuilds tunnel and delivers the rotated password via ssh://tunnel-state.
    act(() => {
      for (const cb of tunnelCbs) {
        cb({ session: "ssh-sess-1", state: "up", password: "fresh-password" });
      }
    });

    await waitFor(() => expect(screen.getByText("APP-CONTENT")).toBeTruthy());
    expect(loginPasswords).toEqual(["stale-password", "fresh-password"]);
    expect(wsClientMock.setSessionToken).toHaveBeenCalledWith("tok-fresh");
    expect(wsClientMock.forceReconnect).toHaveBeenCalledOnce();
    expect(
      (window as { __VLX_AUTOLOGIN__?: { password?: string } }).__VLX_AUTOLOGIN__?.password,
    ).toBe("fresh-password");
  });
});
