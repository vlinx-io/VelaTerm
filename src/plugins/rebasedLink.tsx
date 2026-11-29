//! Host-side helpers and optional entry-point links for the external `rebased` Git Workbench plugin.

import type { AnchorHTMLAttributes } from "react";
import { isPluginEnabled, usePlugins } from "./host";
import { pluginNavigate, pluginUrl } from "./navigation";

export const REBASED_PLUGIN_ID = "rebased";

/** Synchronous check for menus and imperative actions. */
export function isRebasedPluginActive(): boolean {
  return isPluginEnabled(REBASED_PLUGIN_ID);
}

/** Reactive subscription for components that conditionally render a Rebased entry point. */
export function useRebasedPluginActive(): boolean {
  return usePlugins().some((p) => p.id === REBASED_PLUGIN_ID && p.enabled);
}

/** Build a full `url.href` targeting the `rebased` plugin for a repository path and optional view parameters. */
export function rebasedPluginUrl(
  cwd: string,
  values: Record<string, string | null | undefined> = {},
): string {
  const route = typeof values.gitView === "string" && values.gitView ? values.gitView : "commit";
  return pluginUrl(REBASED_PLUGIN_ID, route, {
    git: cwd || null,
    ...values,
  });
}

/** Renders a link to the `rebased` plugin when installed and enabled, or nothing otherwise. */
export function RebasedPluginLink({
  cwd,
  values,
  onClick,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  cwd: string;
  values?: Record<string, string | null | undefined>;
}) {
  const active = useRebasedPluginActive();
  if (!active) return null;
  const href = rebasedPluginUrl(cwd, values);
  return (
    <a
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
        pluginNavigate(href);
      }}
    >
      {children}
    </a>
  );
}
