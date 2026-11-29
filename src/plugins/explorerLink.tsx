//! Host-side helpers and optional entry-point links for the external `explorer` File Manager plugin.

import type { AnchorHTMLAttributes } from "react";
import { isPluginEnabled, usePlugins } from "./host";
import { pluginNavigate, pluginUrl } from "./navigation";

export const EXPLORER_PLUGIN_ID = "explorer";

/** Synchronous check for menus and imperative actions. */
export function isExplorerPluginActive(): boolean {
  return isPluginEnabled(EXPLORER_PLUGIN_ID);
}

/** Reactive subscription for components that conditionally render an Explorer entry point. */
export function useExplorerPluginActive(): boolean {
  return usePlugins().some((p) => p.id === EXPLORER_PLUGIN_ID && p.enabled);
}

export interface ExplorerPluginLinkParams {
  id?: string;
  path?: string;
  query?: string;
  scope?: string;
  action?: string;
  target?: string;
  selection?: string;
  trash?: boolean;
  changes?: boolean;
}

/** Build a full `url.href` targeting the `explorer` plugin with optional folder/action parameters. */
export function explorerPluginUrl(params: ExplorerPluginLinkParams = {}): string {
  const extra: Record<string, string | number | null | undefined> = {
    explorer: params.id || "files",
    explorerPath: params.path || null,
    explorerQuery: params.query || null,
    explorerScope: params.scope || null,
    explorerAction: params.action || null,
    explorerTarget: params.target || null,
    explorerSelection: params.selection || null,
    explorerTrash: params.trash ? "1" : null,
    explorerChanges: params.changes ? "1" : null,
  };
  return pluginUrl(EXPLORER_PLUGIN_ID, "files", extra);
}

/** Renders a link to the `explorer` plugin when installed and enabled, or nothing otherwise. */
export function ExplorerPluginLink({
  params,
  onClick,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  params?: ExplorerPluginLinkParams;
}) {
  const active = useExplorerPluginActive();
  if (!active) return null;
  const href = explorerPluginUrl(params);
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
