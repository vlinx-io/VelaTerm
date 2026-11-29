//! Drag-and-drop path pasting from File Manager plugins into terminal sessions.

import { getSessionCwd } from "../../ipc/commands";
import { pasteToTerminal } from "../../terminal/registry";

/** Internal drag payload: a JSON array of absolute paths. */
export const DRAG_TYPE = "application/x-velaterm-files";

/** Quote a path as one shell word: double quotes for Windows paths (drive or UNC), single quotes otherwise. */
export function shellQuote(path: string, windows = /^([A-Za-z]:[\\/]|\\\\)/.test(path)): string {
  if (/^[\w@%+=:,./-]+$/.test(path)) return path;
  return windows ? `"${path.replace(/"/g, '""')}"` : `'${path.replace(/'/g, "'\\''")}'`;
}

/** Path of `target` relative to `base` when it lies inside it; otherwise the absolute path. */
export function relativeTo(base: string, target: string): string {
  const separator = target.includes("\\") && !target.includes("/") ? "\\" : "/";
  const prefix = base.endsWith(separator) ? base : base + separator;
  return target.startsWith(prefix) ? target.slice(prefix.length) : target;
}

/** Paste quoted paths at the terminal cursor, relative to its folder unless `absolute` is set. */
export async function insertPaths(sessionId: string, paths: string[], absolute: boolean): Promise<void> {
  const cwd = absolute ? null : await getSessionCwd(sessionId).catch(() => null);
  const words = paths.map((path) =>
    shellQuote(cwd ? relativeTo(cwd, path) : path, /^([A-Za-z]:[\\/]|\\\\)/.test(path)),
  );
  pasteToTerminal(sessionId, words.join(" ") + " ");
}

/** Paths carried by a file-manager drag, or an empty list for other drags. */
export function draggedPaths(transfer: DataTransfer): string[] {
  try {
    const value: unknown = JSON.parse(transfer.getData(DRAG_TYPE) || "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}
