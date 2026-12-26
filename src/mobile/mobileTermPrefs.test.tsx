import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useTermStore } from "../store/termStore";
import {
  MOBILE_TERM_FONT_DEFAULT_NARROW,
  MOBILE_TERM_FONT_MAX,
  MOBILE_TERM_FONT_MIN,
  MOBILE_TERM_FONT_STORAGE_KEY,
  clampMobileTermFontSize,
  readStoredMobileTermFontSize,
  setMobileTermFontSize,
  useMobileTermFontSize,
} from "./mobileTermPrefs";

const origInnerWidth = window.innerWidth;

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  window.dispatchEvent(new Event("resize"));
}

beforeEach(() => {
  localStorage.removeItem(MOBILE_TERM_FONT_STORAGE_KEY);
  useTermStore.setState({ termFontSize: 14 });
});

afterEach(() => {
  cleanup();
  localStorage.removeItem(MOBILE_TERM_FONT_STORAGE_KEY);
  setViewportWidth(origInnerWidth);
});

describe("mobileTermPrefs", () => {
  it("clamps stored values to [9, 18]", () => {
    expect(clampMobileTermFontSize(5)).toBe(MOBILE_TERM_FONT_MIN);
    expect(clampMobileTermFontSize(26)).toBe(MOBILE_TERM_FONT_MAX);
    expect(clampMobileTermFontSize(12.6)).toBe(13);

    setMobileTermFontSize(7);
    expect(readStoredMobileTermFontSize()).toBe(9);
    setMobileTermFontSize(24);
    expect(readStoredMobileTermFontSize()).toBe(18);
    setMobileTermFontSize(null);
    expect(readStoredMobileTermFontSize()).toBeNull();
  });

  it("defaults to 11px on narrow mobile screens and follows desktop termFontSize on wide screens", () => {
    setViewportWidth(390);
    const { result } = renderHook(() => useMobileTermFontSize());
    expect(result.current.fontSize).toBe(MOBILE_TERM_FONT_DEFAULT_NARROW);
    expect(result.current.custom).toBe(false);

    act(() => setViewportWidth(900));
    expect(result.current.fontSize).toBe(14);
    expect(result.current.custom).toBe(false);
  });

  it("steps and resets locally without mutating desktop termStore.termFontSize", () => {
    setViewportWidth(390);
    const { result } = renderHook(() => useMobileTermFontSize());

    act(() => result.current.stepFontSize(1));
    expect(result.current.fontSize).toBe(12);
    expect(result.current.custom).toBe(true);
    expect(useTermStore.getState().termFontSize).toBe(14);

    act(() => result.current.stepFontSize(-10));
    expect(result.current.fontSize).toBe(MOBILE_TERM_FONT_MIN);
    expect(useTermStore.getState().termFontSize).toBe(14);

    act(() => result.current.stepFontSize(20));
    expect(result.current.fontSize).toBe(MOBILE_TERM_FONT_MAX);

    act(() => result.current.resetFontSize());
    expect(result.current.custom).toBe(false);
    expect(result.current.fontSize).toBe(MOBILE_TERM_FONT_DEFAULT_NARROW);
    expect(useTermStore.getState().termFontSize).toBe(14);
  });
});
