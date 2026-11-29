import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeUiZoom, parseUiZoomPercent, stepUiZoom, UI_ZOOM_MAX, UI_ZOOM_MIN, UI_ZOOM_STEPS } from "./uiZoom";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("./env");
  vi.doUnmock("@tauri-apps/api/webview");
  window.localStorage.clear();
});

async function loadUiZoomWithEnv(envMock: { isElectron: boolean; isTauri: boolean; isRemoteWindow: boolean }) {
  vi.resetModules();
  const setZoom = vi.fn().mockResolvedValue(undefined);
  vi.doMock("./env", () => ({ env: envMock }));
  vi.doMock("@tauri-apps/api/webview", () => ({
    getCurrentWebview: () => ({ setZoom }),
  }));
  const mod = await import("./uiZoom");
  return { ...mod, setZoom };
}

describe("ui zoom", () => {
  it("clamps and rounds stored values, falling back to 1 for junk", () => {
    expect(normalizeUiZoom("1.25")).toBe(1.25);
    expect(normalizeUiZoom(0.1)).toBe(UI_ZOOM_MIN);
    expect(normalizeUiZoom(9)).toBe(UI_ZOOM_MAX);
    expect(normalizeUiZoom(1.234)).toBe(1.23);
    expect(normalizeUiZoom("abc")).toBe(1);
    expect(normalizeUiZoom(Number.NaN)).toBe(1);
  });

  it("steps in 5% increments across the supported range", async () => {
    expect(UI_ZOOM_STEPS[0]).toBe(0.8);
    expect(UI_ZOOM_STEPS[UI_ZOOM_STEPS.length - 1]).toBe(2);
    for (let i = 1; i < UI_ZOOM_STEPS.length; i++) {
      expect(Math.round((UI_ZOOM_STEPS[i] - UI_ZOOM_STEPS[i - 1]) * 100)).toBe(5);
    }

    expect(stepUiZoom(1)).toBe(1.05);
    expect(stepUiZoom(-1)).toBe(0.95);

    const mod = await loadUiZoomWithEnv({ isElectron: true, isTauri: false, isRemoteWindow: false });
    mod.setUiZoom(1.05);
    expect(mod.stepUiZoom(1)).toBe(1.1);
    expect(mod.stepUiZoom(-1)).toBe(1);

    // Off-grid typed values snap to the neighbouring 5% step.
    mod.setUiZoom(1.03);
    expect(mod.stepUiZoom(1)).toBe(1.05);
    expect(mod.stepUiZoom(-1)).toBe(1);

    mod.setUiZoom(UI_ZOOM_MIN);
    expect(mod.stepUiZoom(-1)).toBe(UI_ZOOM_MIN);
    mod.setUiZoom(UI_ZOOM_MAX);
    expect(mod.stepUiZoom(1)).toBe(UI_ZOOM_MAX);
  });

  it("parses a typed percentage with an optional percent sign", () => {
    expect(parseUiZoomPercent("125")).toBe(1.25);
    expect(parseUiZoomPercent("125%")).toBe(1.25);
    expect(parseUiZoomPercent("125 %")).toBe(1.25);
    expect(parseUiZoomPercent(" 80% ")).toBe(UI_ZOOM_MIN);
    expect(parseUiZoomPercent("200%")).toBe(UI_ZOOM_MAX);
    expect(parseUiZoomPercent("０１２５％")).toBe(1.25);
  });

  it("rejects text outside the supported whole-percentage range", () => {
    expect(parseUiZoomPercent("75")).toBeNull();
    expect(parseUiZoomPercent("250%")).toBeNull();
    expect(parseUiZoomPercent("110.5")).toBeNull();
    expect(parseUiZoomPercent("100%%")).toBeNull();
    expect(parseUiZoomPercent("-100")).toBeNull();
    expect(parseUiZoomPercent("1e2")).toBeNull();
    expect(parseUiZoomPercent("")).toBeNull();
    expect(parseUiZoomPercent("  %  ")).toBeNull();
    expect(parseUiZoomPercent("abc")).toBeNull();
  });

  it("supports native zoom in Tauri remote-connection windows", async () => {
    const { uiZoomSupported, setUiZoom, getUiZoom, setZoom } = await loadUiZoomWithEnv({
      isElectron: false,
      isTauri: false,
      isRemoteWindow: true,
    });
    expect(uiZoomSupported).toBe(true);
    setUiZoom(1.25);
    expect(getUiZoom()).toBe(1.25);
    await vi.waitFor(() => expect(setZoom).toHaveBeenCalledWith(1.25));
  });

  it("keeps native zoom disabled in plain browsers", async () => {
    const { uiZoomSupported, setUiZoom, getUiZoom, setZoom } = await loadUiZoomWithEnv({
      isElectron: false,
      isTauri: false,
      isRemoteWindow: false,
    });
    expect(uiZoomSupported).toBe(false);
    setUiZoom(1.25);
    expect(getUiZoom()).toBe(1);
    expect(setZoom).not.toHaveBeenCalled();
  });
});
