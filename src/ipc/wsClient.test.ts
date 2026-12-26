//! Pins the two production glue points that route backend gating errors into the UI (they were only
//! covered as pure functions before, so removing the wiring would not fail any test):
//! - the E2EE handshake handler forwards the server's `e2ee_error` code as the onAuthLost reason
//!   (rate_limited vs. credential failure), and
//! - a reply rejection maps stable `remote_*_forbidden:` codes through mapBackendError before the
//!   invoke promise rejects.
//! The tests drive the real private onMessage handler with real tweetnacl E2EE frames; only i18n
//! (echoing keys for locale independence) and the request-error log are mocked.

import nacl from "tweetnacl";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../i18n", () => ({
  // Echo key and argument so assertions are locale-independent.
  t: (key: string, arg?: string) => (arg === undefined ? key : `${key}|${arg}`),
}));
vi.mock("./reqLog", () => ({ recordRequestError: vi.fn() }));

import { bytesToB64, decodePairingCode, wsClient } from "./wsClient";
import type { PtySpawnArgs, PtySpawnResult } from "./transport";

// The handler and its state are private by TypeScript convention only; the tests reach through on
// purpose to drive the real code path without a live WebSocket server.
type WsClientInternals = {
  pairing: { token: string; serverPub: Uint8Array } | null;
  sharedKey: Uint8Array | null;
  e2eeReady: boolean;
  pending: Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>;
  onMessage: (ev: { data: unknown }) => void;
};
const internals = wsClient as unknown as WsClientInternals;

/** Encrypt a handshake frame exactly like the server does: nonce + box.after ciphertext, base64. */
function encryptFrame(sharedKey: Uint8Array, payload: object): string {
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  // Copy into a fresh Uint8Array: jsdom's TextEncoder returns a Uint8Array from another realm,
  // which tweetnacl's instanceof check rejects.
  const plaintext = new Uint8Array(new TextEncoder().encode(JSON.stringify(payload)));
  const ct = nacl.box.after(plaintext, nonce, sharedKey);
  const frame = new Uint8Array(nonce.length + ct.length);
  frame.set(nonce);
  frame.set(ct, nonce.length);
  return bytesToB64(frame);
}

afterEach(() => {
  internals.pairing = null;
  internals.sharedKey = null;
  internals.e2eeReady = false;
  internals.pending.clear();
  vi.unstubAllGlobals();
});

it("waits for the connection hello before reading history and rejects an older server without sending a read", async () => {
  const client = wsClient as unknown as {
    ensure: () => Promise<void>; ws: WebSocket | null; historyProtocol: unknown;
  };
  const previous = client.ws;
  const ensure = vi.spyOn(client, "ensure").mockResolvedValue();
  const send = vi.fn();
  vi.stubGlobal("WebSocket", { OPEN: 1 });
  client.ws = { readyState: 1, send } as unknown as WebSocket;
  client.historyProtocol = null;
  try {
    const read = wsClient.invoke("chat_snapshot", { sessionId: "s" });
    await Promise.resolve();
    expect(send).not.toHaveBeenCalled();
    internals.onMessage({ data: JSON.stringify({ t: "hello", source: "old-server" }) });
    await expect(read).rejects.toThrow("history_protocol_unsupported:");
    expect(send).not.toHaveBeenCalled();
    const control = wsClient.invoke("chat_interrupt", { sessionId: "s" });
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
    const request = JSON.parse(send.mock.calls[0][0]);
    internals.onMessage({ data: JSON.stringify({ t: "reply", id: request.id, ok: true, result: true }) });
    expect(await control).toBe(true);
  } finally { ensure.mockRestore(); client.ws = previous; client.historyProtocol = null; }
});

it("accepts history capability from the current hello and clears it when a connection is superseded", async () => {
  const client = wsClient as unknown as {
    ensure: () => Promise<void>; ws: WebSocket | null; historyProtocol: unknown;
    supersede: (socket: WebSocket | null) => void;
  };
  const previous = client.ws;
  const ensure = vi.spyOn(client, "ensure").mockResolvedValue();
  const send = vi.fn();
  vi.stubGlobal("WebSocket", { OPEN: 1 });
  client.ws = { readyState: 1, send } as unknown as WebSocket;
  try {
    internals.onMessage({ data: JSON.stringify({ t: "hello", source: "new-server", historyProtocol: 2 }) });
    const read = wsClient.invoke("chat_snapshot", { sessionId: "s" });
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
    const request = JSON.parse(send.mock.calls[0][0]);
    internals.onMessage({ data: JSON.stringify({ t: "reply", id: request.id, ok: true, result: { rows: [] } }) });
    expect(await read).toEqual({ rows: [] });
    client.supersede(null);
    expect(client.historyProtocol).toBeNull();
  } finally { ensure.mockRestore(); client.ws = previous; client.historyProtocol = null; }
});

it("treats a missing hello timeout as a transport disconnect rather than an outdated server", async () => {
  vi.useFakeTimers();
  const client = wsClient as unknown as {
    ensure: () => Promise<void>; ws: WebSocket | null; historyProtocol: unknown;
  };
  const previous = client.ws;
  const ensure = vi.spyOn(client, "ensure").mockResolvedValue();
  const send = vi.fn();
  vi.stubGlobal("WebSocket", { OPEN: 1 });
  client.ws = { readyState: 1, send } as unknown as WebSocket;
  client.historyProtocol = null;
  try {
    const read = wsClient.invoke("chat_snapshot", { sessionId: "s" });
    const outcome = read.then(() => null, (err: Error) => err);
    await vi.advanceTimersByTimeAsync(5000);
    const err = await outcome;
    expect(err?.name).toBe("TransportError");
    expect(err?.message).toBe("transport.wsDisconnected");
    expect(send).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
    ensure.mockRestore();
    client.ws = previous;
    client.historyProtocol = null;
  }
});

it("reattaches a terminal with a fresh request ID when HTTP hides randomUUID", async () => {
  vi.stubGlobal("crypto", { getRandomValues: globalThis.crypto.getRandomValues.bind(globalThis.crypto) });
  const client = wsClient as unknown as {
    request: (message: object) => Promise<unknown>;
    sendPtySpawn: (sid: string, args: PtySpawnArgs, attachOnly: boolean) => Promise<PtySpawnResult>;
    subIds: Map<string, number>;
  };
  const sid = "http-reattach-test";
  const request = vi.spyOn(client, "request").mockResolvedValue({
    pid: 1, launch: null, subId: 7, attached: true, cols: 80, rows: 24, owner: "ws-1",
  });
  try {
    const args: PtySpawnArgs = { sessionId: sid, kind: "terminal", cols: 80, rows: 24, diagnosticRequestId: "previous-request" };
    expect((await client.sendPtySpawn(sid, args, true)).attached).toBe(true);
    expect(request).toHaveBeenCalledWith({
      t: "pty-spawn", sid, attachOnly: true,
      args: { ...args, diagnosticRequestId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/), diagnosticOperationId: undefined },
    });
  } finally {
    request.mockRestore();
    client.subIds.delete(sid);
  }
});

describe("wsClient E2EE handshake failure wiring", () => {
  function setupHandshake(): Uint8Array {
    const sharedKey = nacl.randomBytes(nacl.box.sharedKeyLength);
    internals.pairing = { token: "device-token", serverPub: new Uint8Array(32) };
    internals.sharedKey = sharedKey;
    internals.e2eeReady = false;
    return sharedKey;
  }

  it("forwards a rate_limited e2ee_error to onAuthLost callbacks as the reason", () => {
    const sharedKey = setupHandshake();
    const reasons: Array<string | undefined> = [];
    const unsubscribe = wsClient.onAuthLost((reason) => reasons.push(reason));
    internals.onMessage({
      data: encryptFrame(sharedKey, { type: "e2ee_error", code: "rate_limited" }),
    });
    unsubscribe();
    expect(reasons).toEqual(["rate_limited"]);
  });

  it("reports an e2ee_error without a rate-limit code as unauthorized", () => {
    const sharedKey = setupHandshake();
    const reasons: Array<string | undefined> = [];
    const unsubscribe = wsClient.onAuthLost((reason) => reasons.push(reason));
    internals.onMessage({
      data: encryptFrame(sharedKey, { type: "e2ee_error", code: "invalid_credentials" }),
    });
    unsubscribe();
    expect(reasons).toEqual(["unauthorized"]);
  });

  it("does NOT report auth loss for an undecryptable handshake frame", () => {
    setupHandshake();
    const reasons: Array<string | undefined> = [];
    const unsubscribe = wsClient.onAuthLost((reason) => reasons.push(reason));
    // Valid base64, but random bytes that no key decrypts (decryptText returns null). This says
    // nothing about the credentials, so it must close and retry rather than strand the window on
    // the terminal "wrong password or invalid link" page.
    internals.onMessage({ data: bytesToB64(nacl.randomBytes(64)) });
    unsubscribe();
    expect(reasons).toEqual([]);
  });

  it("swallows a handshake frame with INVALID base64 instead of throwing or reporting auth loss", () => {
    setupHandshake();
    const reasons: Array<string | undefined> = [];
    const unsubscribe = wsClient.onAuthLost((reason) => reasons.push(reason));
    // atob throws on this input; decryptText must catch it and degrade to the same close-and-retry
    // path — never an uncaught exception out of onMessage, never a credential verdict.
    expect(() => internals.onMessage({ data: "%%%not-base64%%%" })).not.toThrow();
    unsubscribe();
    expect(reasons).toEqual([]);
  });
});

describe("wsClient reply rejection error mapping", () => {
  it("maps stable remote_cmd_forbidden codes to the localized message before rejecting", async () => {
    let rejected: Error | undefined;
    const promise = new Promise<unknown>((resolve, reject) => {
      internals.pending.set(7, { resolve, reject });
    }).catch((e: Error) => {
      rejected = e;
    });
    internals.onMessage({
      data: JSON.stringify({ t: "reply", id: 7, ok: false, error: "remote_cmd_forbidden:web_server_start" }),
    });
    await promise;
    expect(rejected?.message).toBe("transport.remoteCmdForbidden|web_server_start");
  });

  it("passes unrecognized backend errors through unchanged", async () => {
    let rejected: Error | undefined;
    const promise = new Promise<unknown>((resolve, reject) => {
      internals.pending.set(8, { resolve, reject });
    }).catch((e: Error) => {
      rejected = e;
    });
    internals.onMessage({
      data: JSON.stringify({ t: "reply", id: 8, ok: false, error: "plain backend failure" }),
    });
    await promise;
    expect(rejected?.message).toBe("plain backend failure");
  });
});

/** Minimal WebSocket stand-in: `close()` only moves to CLOSING, exactly like the browser, so the
 *  overlap window between a superseded socket and its `onclose` is reproducible. */
class FakeWebSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  binaryType = "";
  readyState: number = FakeWebSocket.CONNECTING;
  closeCalls = 0;
  sent: unknown[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    created.push(this);
  }
  send(data: unknown) {
    this.sent.push(data);
  }
  close() {
    this.closeCalls++;
    this.readyState = FakeWebSocket.CLOSING;
  }
}
let created: FakeWebSocket[] = [];

type ReconnectInternals = WsClientInternals & {
  ws: FakeWebSocket | null;
  password: string;
  everConnected: boolean;
  connectPromise: Promise<void> | null;
  lastInbound: number;
  clientKeys: { publicKey: Uint8Array; secretKey: Uint8Array } | null;
  ensure: () => Promise<void>;
};
const reconnect = wsClient as unknown as ReconnectInternals;

describe("wsClient superseded-socket isolation", () => {
  const realWebSocket = globalThis.WebSocket;

  afterEach(() => {
    globalThis.WebSocket = realWebSocket;
    created = [];
    reconnect.ws = null;
    reconnect.password = "";
    reconnect.everConnected = false;
    reconnect.connectPromise = null;
    reconnect.clientKeys = null;
  });

  /** Drive a pairing-mode connection to the state a forced reconnect starts from: socket open, its
   *  connect promise already settled, and inbound traffic stale enough to look half-open. */
  function connectFirstSocket(): FakeWebSocket {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    reconnect.pairing = { token: "device-token", serverPub: new Uint8Array(32) };
    reconnect.password = "pw";
    void reconnect.ensure();
    const a = created[0];
    a.readyState = FakeWebSocket.OPEN;
    a.onopen?.();
    // goOnline's observable effects for this test; the handshake itself is covered above.
    reconnect.connectPromise = null;
    reconnect.everConnected = true;
    reconnect.lastInbound = 0;
    return a;
  }

  it("hands ownership to the replacement socket and ignores the old one's late callbacks", () => {
    const a = connectFirstSocket();
    // A forced reconnect closes A and immediately builds B, while A is still CLOSING and can still
    // deliver queued frames — the overlap that used to corrupt the shared E2EE keys.
    wsClient.forceReconnect();
    const b = created[1];
    expect(b).toBeDefined();
    expect(a.closeCalls).toBe(1);
    expect(reconnect.ws).toBe(b);

    // B negotiates its own key pair; a late frame on A must not consume or overwrite it.
    b.readyState = FakeWebSocket.OPEN;
    b.onopen?.();
    const keysB = reconnect.clientKeys;
    expect(keysB).not.toBeNull();
    a.onmessage?.({ data: JSON.stringify({ type: "e2ee_ready" }) });
    expect(reconnect.sharedKey).toBeNull();
    expect(reconnect.clientKeys).toBe(keysB);

    // A's close arrives last and must not disown B or reset its handshake state.
    a.readyState = FakeWebSocket.CLOSED;
    a.onclose?.();
    expect(reconnect.ws).toBe(b);
  });

  it("fails the superseded socket's in-flight requests instead of leaving them pending", async () => {
    connectFirstSocket();
    let rejected: Error | undefined;
    const inflight = new Promise<unknown>((resolve, reject) => {
      reconnect.pending.set(11, { resolve, reject });
    }).catch((e: Error) => {
      rejected = e;
    });
    wsClient.forceReconnect();
    await inflight;
    expect(rejected).toBeDefined();
    expect(reconnect.pending.size).toBe(0);
  });

  it("keeps concurrent ensure() callers waiting until E2EE authentication finishes and omits ?token= in pairing mode", async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    wsClient.setSessionToken("leftover-plaintext-token");
    reconnect.pairing = { token: "device-token", serverPub: nacl.box.keyPair().publicKey };
    reconnect.password = "pw";
    try {
      const firstEnsure = reconnect.ensure();
      const ws = created[0];
      expect(ws.url).not.toContain("token=");
      ws.readyState = FakeWebSocket.OPEN;
      ws.onopen?.();
      // Socket is physically OPEN, but E2EE authentication has not completed yet.
      let secondResolved = false;
      void reconnect.ensure().then(() => { secondResolved = true; });
      await Promise.resolve();
      expect(secondResolved).toBe(false);
      expect(firstEnsure).toBe(reconnect.connectPromise);
    } finally {
      wsClient.setSessionToken("");
    }
  });

  it("sends an immediate pong on plaintext token open so older servers emit hello without deadlocking", async () => {
    globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;
    reconnect.pairing = null;
    wsClient.setSessionToken("valid-session-token");
    try {
      const connected = reconnect.ensure();
      const ws = created[0];
      expect(ws.url).toContain("?token=valid-session-token");
      ws.readyState = FakeWebSocket.OPEN;
      ws.onopen?.();
      await connected;
      expect(ws.sent).toEqual([JSON.stringify({ t: "pong" })]);
    } finally {
      wsClient.setSessionToken("");
    }
  });
});

describe("wsClient reconnect backoff", () => {
  type BackoffInternals = ReconnectInternals & {
    reconnectAttempts: number;
    goOnline: (ws: FakeWebSocket) => void;
  };
  const backoff = wsClient as unknown as BackoffInternals;

  afterEach(() => {
    vi.useRealTimers();
    backoff.ws = null;
    backoff.reconnectAttempts = 0;
    backoff.everConnected = false;
  });

  it("keeps backing off when every connection is closed right after it opens", () => {
    vi.useFakeTimers();
    const ws = new FakeWebSocket("ws://host/ws");
    backoff.ws = ws;
    backoff.reconnectAttempts = 3;
    backoff.goOnline(ws);
    // A server that drops each new connection must not reset the delay back to one second.
    expect(backoff.reconnectAttempts).toBe(3);
    backoff.ws = null;
    vi.advanceTimersByTime(10_000);
    expect(backoff.reconnectAttempts).toBe(3);
  });

  it("resets the backoff once the connection has stayed up", () => {
    vi.useFakeTimers();
    const ws = new FakeWebSocket("ws://host/ws");
    backoff.ws = ws;
    backoff.reconnectAttempts = 3;
    backoff.goOnline(ws);
    vi.advanceTimersByTime(10_000);
    expect(backoff.reconnectAttempts).toBe(0);
  });
});

describe("decodePairingCode", () => {
  const toBase64Url = (bytes: Uint8Array) =>
    bytesToB64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  it("decodes compact binary v1 payloads for both passwordless and password-protected links", () => {
    const pub = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
    const tok16 = Uint8Array.from({ length: 16 }, (_, i) => 0xa0 + i);
    const tokHex = Array.from(tok16, (b) => b.toString(16).padStart(2, "0")).join("");

    const payloadNp = new Uint8Array(1 + 32 + 16);
    payloadNp[0] = 0x03;
    payloadNp.set(pub, 1);
    payloadNp.set(tok16, 33);
    const codeNp = toBase64Url(payloadNp);
    expect(codeNp.length).toBe(66);
    const parsedNp = decodePairingCode(codeNp);
    expect(parsedNp).not.toBeNull();
    expect(parsedNp?.noPassword).toBe(true);
    expect(parsedNp?.token).toBe(tokHex);
    expect(Array.from(parsedNp!.serverPub)).toEqual(Array.from(pub));

    const payloadPw = new Uint8Array(payloadNp);
    payloadPw[0] = 0x01;
    const parsedPw = decodePairingCode(toBase64Url(payloadPw));
    expect(parsedPw?.noPassword).toBe(false);
    expect(parsedPw?.token).toBe(tokHex);
  });

  it("remains backward-compatible with legacy JSON pairing payloads", () => {
    const pub = Uint8Array.from({ length: 32 }, (_, i) => 255 - i);
    const jsonBytes = new TextEncoder().encode(
      JSON.stringify({ t: "legacy-token", k: bytesToB64(pub), np: true }),
    );
    const parsed = decodePairingCode(toBase64Url(jsonBytes));
    expect(parsed).not.toBeNull();
    expect(parsed?.token).toBe("legacy-token");
    expect(parsed?.noPassword).toBe(true);
    expect(Array.from(parsed!.serverPub)).toEqual(Array.from(pub));
  });
});

describe("wsClient dynamic session listeners and PTY incremental cursors", () => {
  it("sends listen on first subscriber, unlisten when last unsubscribes, and self-heals stray events", async () => {
    const client = wsClient as unknown as {
      ensure: () => Promise<void>;
      ws: WebSocket | null;
      events: Map<string, Set<(p: unknown) => void>>;
    };
    const previous = client.ws;
    const ensure = vi.spyOn(client, "ensure").mockResolvedValue();
    const sent: Record<string, unknown>[] = [];
    vi.stubGlobal("WebSocket", { OPEN: 1 });
    client.ws = {
      readyState: 1,
      send: (raw: string) => sent.push(JSON.parse(raw)),
    } as unknown as WebSocket;

    try {
      const off1 = await wsClient.listen("chat://event/sess-1", () => {});
      const off2 = await wsClient.listen("chat://event/sess-1", () => {});
      expect(sent).toEqual([{ t: "listen", name: "chat://event/sess-1" }]);

      off1();
      expect(sent).toHaveLength(1);
      off2();
      expect(sent).toEqual([
        { t: "listen", name: "chat://event/sess-1" },
        { t: "unlisten", name: "chat://event/sess-1" },
      ]);

      // A stray server-pushed session event with zero local listeners triggers an immediate unlisten.
      internals.onMessage({
        data: JSON.stringify({ t: "event", name: "chat://event/sess-stray", payload: { type: "rows", rows: [] } }),
      });
      expect(sent[2]).toEqual({ t: "unlisten", name: "chat://event/sess-stray" });
    } finally {
      ensure.mockRestore();
      client.ws = previous;
    }
  });

  it("tracks confirmed PTY stream offset regardless of reply vs binary replay ordering and sends sinceOffset on reattach", async () => {
    const client = wsClient as unknown as {
      request: (message: Record<string, unknown>) => Promise<unknown>;
      sendPtySpawn: (sid: string, args: PtySpawnArgs, attachOnly: boolean) => Promise<PtySpawnResult>;
      ws: WebSocket | null;
    };
    const previous = client.ws;
    vi.stubGlobal("WebSocket", { OPEN: 1 });
    client.ws = { readyState: 1, send: vi.fn() } as unknown as WebSocket;

    const sid = "pty-cursor-test";
    const args: PtySpawnArgs = { sessionId: sid, kind: "terminal", cols: 80, rows: 24 };
    const received: Uint8Array[] = [];

    const makeBinaryFrame = (id: string, bytes: Uint8Array): ArrayBuffer => {
      const idBytes = new TextEncoder().encode(id);
      const frame = new Uint8Array(1 + idBytes.length + bytes.length);
      frame[0] = idBytes.length;
      frame.set(idBytes, 1);
      frame.set(bytes, 1 + idBytes.length);
      return frame.buffer;
    };

    const requests: Record<string, unknown>[] = [];
    const requestSpy = vi.spyOn(client, "request").mockImplementation(async (msg) => {
      requests.push(msg);
      if (!msg.attachOnly) {
        // Reply arrives before the 12-byte replay (8-byte prelude + 4-byte ring) and a 5-byte live chunk.
        return {
          pid: 10,
          launch: null,
          subId: 1,
          attached: true,
          cols: 80,
          rows: 24,
          owner: "ws-1",
          streamOffset: 100,
          replayBytes: 12,
          incremental: false,
        };
      }
      return {
        pid: 10,
        launch: null,
        subId: 2,
        attached: true,
        cols: 80,
        rows: 24,
        owner: "ws-1",
        streamOffset: 108,
        replayBytes: 3,
        incremental: true,
      };
    });

    try {
      await wsClient.spawnPty(args, (b) => received.push(b));
      // Replay arrives after reply (`12` bytes), bringing cursor to `streamOffset` = 100; then `5` live bytes -> 105.
      internals.onMessage({ data: makeBinaryFrame(sid, new Uint8Array(12)) });
      internals.onMessage({ data: makeBinaryFrame(sid, new Uint8Array(5)) });

      const reattached = await client.sendPtySpawn(sid, args, true);
      expect(reattached.incremental).toBe(true);
      expect(requests[1]).toMatchObject({
        t: "pty-spawn",
        sid,
        attachOnly: true,
        sinceOffset: 105,
      });
    } finally {
      requestSpy.mockRestore();
      wsClient.teardownPty(sid);
      client.ws = previous;
    }
  });
});
