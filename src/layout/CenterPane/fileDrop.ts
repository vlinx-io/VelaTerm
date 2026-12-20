//! Drag-and-drop path references from file trees and File Manager plugins into terminals and chat composers.

import { getSessionCwd } from "../../ipc/commands";
import { pasteToTerminal } from "../../terminal/registry";

/** Internal drag payload: a JSON array of absolute paths. */
export const DRAG_TYPE = "application/x-velaterm-files";

/** Structured internal drag payload preserving whether each dragged entry is a directory. */
export const DRAG_ENTRIES_TYPE = "application/x-velaterm-file-entries";

/** One file or directory carried by an internal VelaTerm drag operation. */
export interface DraggedFileEntry {
  path: string;
  isDir: boolean;
}

function isWindowsPath(path: string): boolean {
  return /^([A-Za-z]:[\\/]|\\\\)/.test(path);
}

/** Quote a path as one shell word: double quotes for Windows paths (drive or UNC), single quotes otherwise. */
export function shellQuote(path: string, windows = isWindowsPath(path)): string {
  if (/^[\w@%+=:,./-]+$/.test(path)) return path;
  return windows ? `"${path.replace(/"/g, '""')}"` : `'${path.replace(/'/g, "'\\''")}'`;
}

/** Path of `target` relative to `base` when it lies inside it; otherwise the absolute path. */
export function relativeTo(base: string, target: string): string {
  if (!base) return target;
  const windows = isWindowsPath(base) || isWindowsPath(target);
  const normBase = base.replace(/\\/g, "/");
  const normTarget = target.replace(/\\/g, "/");
  const prefix = normBase.replace(/\/+$/, "") + "/";
  const matched = windows
    ? normTarget.toLowerCase().startsWith(prefix.toLowerCase())
    : normTarget.startsWith(prefix);
  return matched ? target.slice(prefix.length) : target;
}

/** Paste quoted paths at the terminal cursor, relative to its folder unless `absolute` is set. */
export async function insertPaths(sessionId: string, paths: string[], absolute: boolean): Promise<void> {
  const cwd = absolute ? null : await getSessionCwd(sessionId).catch(() => null);
  const words = paths.map((path) =>
    shellQuote(cwd ? relativeTo(cwd, path) : path, isWindowsPath(path)),
  );
  pasteToTerminal(sessionId, words.join(" ") + " ");
}

/** Attach dragged file/directory entries to a DataTransfer without setting `text/plain` to avoid double drops. */
export function setDraggedFileEntries(transfer: DataTransfer, entries: DraggedFileEntry[]): void {
  const valid = entries.filter((entry) => entry.path.length > 0);
  if (!valid.length) return;
  transfer.setData(DRAG_TYPE, JSON.stringify(valid.map((entry) => entry.path)));
  transfer.setData(DRAG_ENTRIES_TYPE, JSON.stringify(valid));
  transfer.effectAllowed = "copy";
}

/** True when a drag carries internal VelaTerm file/directory entries. */
export function hasDraggedFiles(transfer: DataTransfer | null | undefined): boolean {
  const types = transfer?.types;
  if (!types) return false;
  return Array.from(types).some((type) => type === DRAG_TYPE || type === DRAG_ENTRIES_TYPE);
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

/** Structured file/directory entries carried by an internal drag, falling back to the path-only payload. */
export function draggedFileEntries(transfer: DataTransfer): DraggedFileEntry[] {
  try {
    const value: unknown = JSON.parse(transfer.getData(DRAG_ENTRIES_TYPE) || "[]");
    if (Array.isArray(value)) {
      const parsed = value.filter(
        (entry): entry is DraggedFileEntry =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as DraggedFileEntry).path === "string" &&
          (entry as DraggedFileEntry).path.length > 0 &&
          typeof (entry as DraggedFileEntry).isDir === "boolean",
      );
      if (parsed.length) return parsed;
    }
  } catch {
    /* Fall back to the path-only drag payload. */
  }
  return draggedPaths(transfer)
    .filter((path) => path.length > 0)
    .map((path) => ({ path, isDir: /[\\/]$/.test(path) }));
}

function quoteMentionPath(path: string): string {
  return /[\s"]/.test(path) ? `"${path.replace(/"/g, '\\"')}"` : path;
}

/**
 * Format one dragged file or directory as a chat `@` mention matching composer `@` completion:
 * relative to `cwd` when inside it (unless `absolute` is set), with a trailing slash for directories.
 */
export function formatChatFileMention(
  entry: DraggedFileEntry,
  options?: { cwd?: string | null; absolute?: boolean },
): string {
  const raw = !options?.absolute && options?.cwd ? relativeTo(options.cwd, entry.path) : entry.path;
  const isAbsolute = raw.startsWith("/") || isWindowsPath(raw);
  let shown = isAbsolute ? raw : raw.replace(/\\/g, "/");
  if (isWindowsPath(shown) && shown.includes("/")) {
    shown = shown.replace(/\\/g, "/");
  }
  if (entry.isDir && !/[\\/]$/.test(shown)) {
    const sep = isWindowsPath(shown) && !shown.includes("/") ? "\\" : "/";
    shown += sep;
  }
  return `@${quoteMentionPath(shown)}`;
}

/** Insert formatted `@` file/directory mentions at `[start, end)`, preserving surrounding spaces. */
export function formatSpacedChatMentions(
  current: string,
  start: number,
  end: number,
  entries: DraggedFileEntry[],
  options?: { cwd?: string | null; absolute?: boolean },
): { value: string; insert: string; caret: number } {
  const safeStart = Math.max(0, Math.min(start, current.length));
  const safeEnd = Math.max(safeStart, Math.min(end, current.length));
  const before = current.slice(0, safeStart);
  const after = current.slice(safeEnd);
  const mentions = entries.map((entry) => formatChatFileMention(entry, options)).join(" ");
  const lead = before && !/\s$/.test(before) ? " " : "";
  const afterHorizontalSpace = /^[ \t]/.test(after);
  const trail = afterHorizontalSpace ? "" : " ";
  const insert = lead + mentions + trail;
  return {
    value: before + insert + after,
    insert,
    caret: before.length + insert.length + (afterHorizontalSpace ? 1 : 0),
  };
}
