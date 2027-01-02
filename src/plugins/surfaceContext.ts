//! React context providing keep-alive CenterPage instances with their scoped route and query string while hidden.

import { createContext } from "react";

export interface PluginSurfaceContextValue {
  pluginId: string;
  route: string;
  search: string;
  params: Record<string, string>;
  tabId: string | null;
  subKey: string | null;
  active: boolean;
}

export const PluginSurfaceContext = createContext<PluginSurfaceContextValue | null>(null);
