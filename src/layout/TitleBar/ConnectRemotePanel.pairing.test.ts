//! Tests passwordless `#pair=` link detection in ConnectRemotePanel.

import { describe, expect, it } from "vitest";
import { parsePairingUrlInfo } from "./ConnectRemotePanel";

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function makeBinaryPair(noPassword: boolean): string {
  const payload = new Uint8Array(1 + 32 + 16);
  payload[0] = noPassword ? 0x03 : 0x01;
  payload.fill(0xab, 1, 33);
  payload.fill(0xcd, 33, 49);
  return toBase64Url(payload);
}

describe("parsePairingUrlInfo", () => {
  it("detects binary v1 passwordless pairing URLs", () => {
    const url = `https://10.0.0.5:18732/#pair=${makeBinaryPair(true)}`;
    expect(parsePairingUrlInfo(url)).toEqual({ valid: true, noPassword: true });
  });

  it("detects binary v1 password-protected pairing URLs", () => {
    const url = `https://10.0.0.5:18732/#pair=${makeBinaryPair(false)}`;
    expect(parsePairingUrlInfo(url)).toEqual({ valid: true, noPassword: false });
  });

  it("handles legacy JSON pairing payloads and invalid URLs", () => {
    const jsonBytes = new TextEncoder().encode(
      JSON.stringify({ t: "tok-123", k: btoa("12345678901234567890123456789012"), np: true }),
    );
    expect(parsePairingUrlInfo(`https://host:18732/#pair=${toBase64Url(jsonBytes)}`)).toEqual({
      valid: true,
      noPassword: true,
    });
    expect(parsePairingUrlInfo("https://host:18732/")).toEqual({ valid: false, noPassword: false });
    expect(parsePairingUrlInfo("not-a-url")).toEqual({ valid: false, noPassword: false });
  });
});
