//! Query-parameter routing for the full-workspace Mobile App space (`?mobileApp=overview|setup`).
//! Always emits full `url.href` values so Tauri's empty-pathname `tauri://localhost` origin clears routes cleanly.

import { useSyncExternalStore } from "react";

export type MobileAppPage = "overview" | "setup";
export type MobileSetupMethod = "lan" | "account" | "ssh";

export const MOBILE_APP_NAV_EVENT = "mobileApp:navigate";

/** Parse `?mobileApp=...` from a location search string. Any truthy value opens the space, defaulting to overview. */
export function readMobileAppRoute(search: string): MobileAppPage | null {
  const value = new URLSearchParams(search).get("mobileApp");
  if (!value) return null;
  return value === "setup" ? "setup" : "overview";
}

/** Parse `?mobileMethod=...` for the setup wizard's active connection tab. */
export function readMobileSetupMethod(search: string): MobileSetupMethod {
  const value = new URLSearchParams(search).get("mobileMethod");
  if (value === "account" || value === "ssh" || value === "lan") return value;
  return "lan";
}

/** Build a full URL for opening, switching, or closing the Mobile App space. */
export function mobileAppUrl(
  page: MobileAppPage | null,
  method?: MobileSetupMethod | null,
): string {
  const url = new URL(window.location.href);
  if (page) {
    url.searchParams.set("mobileApp", page);
    if (page === "setup" && method) {
      url.searchParams.set("mobileMethod", method);
    } else if (page !== "setup" || method === null) {
      url.searchParams.delete("mobileMethod");
    }
    for (const key of [...url.searchParams.keys()]) {
      if (key.startsWith("git")) url.searchParams.delete(key);
    }
  } else {
    url.searchParams.delete("mobileApp");
    url.searchParams.delete("mobileMethod");
  }
  // Tauri can open at tauri://localhost with an empty pathname. Passing "" to
  // pushState/replaceState is a no-op that leaves ?mobileApp=... stuck in the URL,
  // so always emit a full URL.
  return url.href;
}

/** Navigate to a Mobile App space URL and notify both popstate and dedicated subscribers. */
export function mobileAppNavigate(href: string, replace = false): void {
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
  window.dispatchEvent(new Event(MOBILE_APP_NAV_EVENT));
  window.dispatchEvent(new PopStateEvent("popstate"));
}

/** Clear Mobile App query parameters if currently active. */
export function clearMobileAppParams(): void {
  if (!readMobileAppRoute(window.location.search)) return;
  mobileAppNavigate(mobileAppUrl(null), true);
}

function subscribe(cb: () => void): () => void {
  window.addEventListener("popstate", cb);
  window.addEventListener(MOBILE_APP_NAV_EVENT, cb);
  return () => {
    window.removeEventListener("popstate", cb);
    window.removeEventListener(MOBILE_APP_NAV_EVENT, cb);
  };
}

/** Reactive subscription to `window.location.search` for the Mobile App route. */
export function useMobileAppLocation(): string {
  return useSyncExternalStore(
    subscribe,
    () => window.location.search,
    () => "",
  );
}
