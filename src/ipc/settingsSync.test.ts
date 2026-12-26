//! Covers the bound on `flushNow`. `invoke` has no timeout of its own, and over WebSocket transport a half-open
//! socket settles a request neither with a reply nor with a close, so an unbounded flush can hang forever. The
//! quit dialog awaits this call before approving the exit, which is why the bound has to hold.

import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, mockTransport } = vi.hoisted(() => {
  const invoke = vi.fn();
  const mockTransport = { invoke, isTauri: true, isElectronShell: false };
  return { invoke, mockTransport };
});
vi.mock("./transport", () => mockTransport);

import { flushNow, pushSetting, reconcileSettings } from "./settingsSync";

/** Enable propagation the way startup does; `pushSetting` is gated on reconciliation having run. */
async function enableSync() {
  invoke.mockResolvedValueOnce({});
  await reconcileSettings();
}

beforeEach(() => {
  mockTransport.isTauri = true;
  mockTransport.isElectronShell = false;
  invoke.mockReset();
  localStorage.clear();
});

describe("flushNow", () => {
  it("resolves after the timeout when the backend never answers", async () => {
    await enableSync();
    invoke.mockReturnValueOnce(new Promise(() => {})); // never settles: the half-open-socket case
    pushSetting("vlx-theme", "dark");

    const started = Date.now();
    await flushNow(50);
    expect(Date.now() - started).toBeLessThan(1000); // returned on the timeout, not on the write
  });

  it("still awaits the write when no timeout is given", async () => {
    await enableSync();
    let landed = false;
    invoke.mockImplementationOnce(async () => {
      await new Promise((r) => setTimeout(r, 10));
      landed = true;
    });
    pushSetting("vlx-theme", "dark");

    await flushNow();
    expect(landed).toBe(true);
  });

  it("does not wait at all when nothing is pending", async () => {
    await enableSync();
    await flushNow(50);
    expect(invoke).toHaveBeenCalledTimes(1); // only reconcileSettings' own read
  });
});

describe("remote browser settings isolation", () => {
  it("keeps client-local UI preferences isolated from remote app_settings while syncing workspace keys", async () => {
    mockTransport.isTauri = false;
    mockTransport.isElectronShell = false;
    localStorage.setItem("vlx-theme", "dark");
    localStorage.setItem("vlx-lang", "zh-CN");
    localStorage.setItem("vlx-settings", JSON.stringify({
      darkStyle: "classic",
      termFontSize: 15,
      shortcutOverrides: { splitRight: "Alt+D" },
      spawnConfirm: true,
    }));

    invoke.mockResolvedValueOnce({
      "vlx-theme": "light",
      "vlx-lang": "ja",
      "vlx-record-sessions": "1",
      "vlx-settings": JSON.stringify({
        darkStyle: "soft",
        termFontSize: 12,
        spawnConfirm: false,
        defaultShell: "/bin/zsh",
      }),
    });

    const changed = await reconcileSettings();

    // Client-local keys are untouched by remote values.
    expect(localStorage.getItem("vlx-theme")).toBe("dark");
    expect(localStorage.getItem("vlx-lang")).toBe("zh-CN");
    expect(changed.has("vlx-theme")).toBe(false);
    expect(changed.has("vlx-lang")).toBe(false);

    // Server workspace keys reconcile normally.
    expect(localStorage.getItem("vlx-record-sessions")).toBe("1");
    expect(changed.has("vlx-record-sessions")).toBe(true);

    // vlx-settings merges remote workspace fields while preserving local display/font/shortcut fields.
    expect(JSON.parse(localStorage.getItem("vlx-settings")!)).toEqual({
      darkStyle: "classic",
      termFontSize: 15,
      shortcutOverrides: { splitRight: "Alt+D" },
      spawnConfirm: false,
      defaultShell: "/bin/zsh",
    });

    // Changing a client-local preference never writes to the remote backend.
    invoke.mockReset();
    pushSetting("vlx-theme", "light");
    pushSetting("vlx-lang", "en");
    pushSetting("vlx-settings", JSON.stringify({
      darkStyle: "soft",
      termFontSize: 16,
      shortcutOverrides: { splitRight: "Alt+D" },
      spawnConfirm: false,
      defaultShell: "/bin/zsh",
    }));
    await flushNow();
    expect(invoke).not.toHaveBeenCalled();

    // Changing a workspace field pushes ONLY workspace updates while preserving the remote host's own display fields.
    invoke.mockResolvedValueOnce(undefined);
    pushSetting("vlx-settings", JSON.stringify({
      darkStyle: "soft",
      termFontSize: 16,
      spawnConfirm: true,
      defaultShell: "/bin/bash",
    }));
    await flushNow();
    expect(invoke).toHaveBeenCalledWith("set_app_settings", {
      entries: {
        "vlx-settings": JSON.stringify({
          darkStyle: "soft",
          termFontSize: 12,
          spawnConfirm: true,
          defaultShell: "/bin/bash",
        }),
      },
    });
  });
});
