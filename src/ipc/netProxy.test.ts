import { beforeEach, describe, expect, it, vi } from "vitest";

const pushSetting = vi.fn();
const flushNow = vi.fn(() => Promise.resolve());

vi.mock("./settingsSync", () => ({
  pushSetting: (...args: unknown[]) => pushSetting(...args),
  flushNow: () => flushNow(),
}));

import {
  loadNetworkProxy,
  NETWORK_PROXY_KEY,
  notifyNetworkProxyChanged,
  parseNetworkProxy,
  saveNetworkProxy,
  validateProxyUrl,
} from "./netProxy";

describe("netProxy settings (#189)", () => {
  beforeEach(() => {
    localStorage.clear();
    notifyNetworkProxyChanged();
    pushSetting.mockClear();
    flushNow.mockClear();
  });

  it("validates http and https proxy URLs and rejects invalid schemes", () => {
    expect(validateProxyUrl("")).toBe("ok");
    expect(validateProxyUrl("http://127.0.0.1:7890")).toBe("ok");
    expect(validateProxyUrl("https://proxy.corp.local:8443")).toBe("ok");
    expect(validateProxyUrl("ftp://bad")).toBe("invalid");
    expect(validateProxyUrl("not-a-url")).toBe("invalid");
  });

  it("saves normalized proxy settings and clears storage when empty", () => {
    saveNetworkProxy({ url: " http://127.0.0.1:7890 ", noProxy: "localhost; .corp.local\n10.0.0.1" });
    expect(loadNetworkProxy()).toEqual({
      url: "http://127.0.0.1:7890",
      noProxy: "localhost, .corp.local, 10.0.0.1",
    });
    expect(pushSetting).toHaveBeenCalledWith(
      NETWORK_PROXY_KEY,
      JSON.stringify({ url: "http://127.0.0.1:7890", noProxy: "localhost, .corp.local, 10.0.0.1" }),
    );
    expect(flushNow).toHaveBeenCalled();

    saveNetworkProxy({ url: "", noProxy: "" });
    expect(localStorage.getItem(NETWORK_PROXY_KEY)).toBeNull();
    expect(parseNetworkProxy("")).toEqual({ url: "", noProxy: "" });
  });
});
