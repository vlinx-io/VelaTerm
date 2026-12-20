//! Configurable outbound HTTP/HTTPS proxy synchronized across shells via `vlx-network-proxy`.
//!
//! Mirrors `serverRegion.ts`: persists locally and flushes immediately to `app_settings` so the Rust
//! backend's `net_proxy` module applies the new proxy on the very next outbound request (updates,
//! managed agent downloads, model catalog, translation, etc.) while keeping loopback direct.

import { useSyncExternalStore } from "react";

import { flushNow, pushSetting } from "./settingsSync";

export const NETWORK_PROXY_KEY = "vlx-network-proxy";

export interface NetworkProxyConfig {
  url: string;
  noProxy: string;
}

const EMPTY: NetworkProxyConfig = { url: "", noProxy: "" };
let cachedRaw: string | null = null;
let cachedValue: NetworkProxyConfig = EMPTY;

export function parseNetworkProxy(raw: string | null | undefined): NetworkProxyConfig {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return EMPTY;
  try {
    const parsed = JSON.parse(trimmed) as { url?: unknown; noProxy?: unknown };
    return {
      url: typeof parsed.url === "string" ? parsed.url.trim() : "",
      noProxy: typeof parsed.noProxy === "string" ? parsed.noProxy.trim() : "",
    };
  } catch {
    return EMPTY;
  }
}

export function validateProxyUrl(raw: string): "ok" | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) return "ok";
  try {
    const u = new URL(trimmed);
    if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname) return "invalid";
    return "ok";
  } catch {
    return "invalid";
  }
}

export function loadNetworkProxy(): NetworkProxyConfig {
  try {
    const raw = localStorage.getItem(NETWORK_PROXY_KEY);
    if (raw === cachedRaw) return cachedValue;
    cachedRaw = raw;
    cachedValue = parseNetworkProxy(raw);
    return cachedValue;
  } catch {
    return EMPTY;
  }
}

const listeners = new Set<() => void>();

export function saveNetworkProxy(config: NetworkProxyConfig): void {
  const clean: NetworkProxyConfig = {
    url: config.url.trim(),
    noProxy: config.noProxy
      .split(/[,\n\r;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(", "),
  };
  const serialized = !clean.url && !clean.noProxy ? "" : JSON.stringify(clean);
  cachedRaw = serialized;
  cachedValue = clean;
  try {
    if (serialized) localStorage.setItem(NETWORK_PROXY_KEY, serialized);
    else localStorage.removeItem(NETWORK_PROXY_KEY);
  } catch {
    /* Backend copy still applies on next launch. */
  }
  pushSetting(NETWORK_PROXY_KEY, serialized);
  void flushNow(2000);
  notifyNetworkProxyChanged();
}

export function notifyNetworkProxyChanged(): void {
  cachedRaw = null;
  for (const fn of listeners) fn();
}

export function useNetworkProxy(): NetworkProxyConfig {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    loadNetworkProxy,
    () => EMPTY,
  );
}
