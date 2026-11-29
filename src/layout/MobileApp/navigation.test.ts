// @vitest-environment jsdom
//! Routing tests for the Mobile App space, including Tauri's empty-pathname `tauri://localhost` origin.

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearMobileAppParams,
  mobileAppNavigate,
  mobileAppUrl,
  readMobileAppRoute,
  readMobileSetupMethod,
} from "./navigation";

const originalLocation = window.location;

function stubLocationHref(href: string) {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: new URL(href),
  });
}

afterEach(() => {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: originalLocation,
  });
  window.history.replaceState(null, "", "/");
  vi.restoreAllMocks();
});

describe("MobileApp navigation", () => {
  it("parses overview, setup, and fallback routes", () => {
    expect(readMobileAppRoute("")).toBeNull();
    expect(readMobileAppRoute("?mobileApp=overview")).toBe("overview");
    expect(readMobileAppRoute("?mobileApp=1")).toBe("overview");
    expect(readMobileAppRoute("?mobileApp=setup")).toBe("setup");
    expect(readMobileSetupMethod("")).toBe("lan");
    expect(readMobileSetupMethod("?mobileMethod=account")).toBe("account");
    expect(readMobileSetupMethod("?mobileMethod=ssh")).toBe("ssh");
    expect(readMobileSetupMethod("?mobileMethod=invalid")).toBe("lan");
  });

  it("returns a full URL when clearing query params on tauri://localhost without a trailing slash", () => {
    stubLocationHref("tauri://localhost?mobileApp=setup&mobileMethod=account");
    expect(mobileAppUrl(null)).toBe("tauri://localhost");
    expect(mobileAppUrl("overview")).toBe("tauri://localhost?mobileApp=overview");
    expect(mobileAppUrl("setup", "ssh")).toBe("tauri://localhost?mobileApp=setup&mobileMethod=ssh");
  });

  it("navigates and clears parameters while dispatching popstate", () => {
    const onPop = vi.fn();
    window.addEventListener("popstate", onPop);

    mobileAppNavigate(mobileAppUrl("overview"));
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBe("overview");
    expect(onPop).toHaveBeenCalledTimes(1);

    clearMobileAppParams();
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBeNull();
    expect(onPop).toHaveBeenCalledTimes(2);

    window.removeEventListener("popstate", onPop);
  });
});
