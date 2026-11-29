//! Zero-dependency runtime registry for enabled plugin IDs and translation lookup,
//! allowing UI menus (e.g. `sessionMenu.tsx`) to check plugin availability without
//! importing `ipc/transport` or `wsClient`.

let enabledIds = new Set<string>();
let translator: ((pluginId: string, key: string, ...args: Array<string | number>) => string) | null = null;

export function syncEnabledPlugins(ids: Iterable<string>): void {
  enabledIds = new Set(ids);
}

export function isPluginEnabled(pluginId: string): boolean {
  return enabledIds.has(pluginId);
}

export function registerPluginTranslator(
  fn: (pluginId: string, key: string, ...args: Array<string | number>) => string,
): void {
  translator = fn;
}

export function translatePluginKeySafe(
  pluginId: string,
  key: string,
  ...args: Array<string | number>
): string {
  return translator ? translator(pluginId, key, ...args) : key;
}
