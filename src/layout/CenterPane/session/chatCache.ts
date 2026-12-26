import type { ChatEvent, ChatRow, ChatRowDelta, ChatSnapshot } from "../../../ipc/chat";

import { chatRowPosition, inheritChatRowContext, registerRowPositions } from "../../../ipc/chat";
import { t } from "../../../i18n";

const cache = new Map<string, ChatSnapshot>();
const cacheSizes = new Map<string, number>();
const byteSizes = new WeakMap<object, number>();
const CACHE_BYTE_LIMIT = 32 * 1024 * 1024;
const CACHE_ROW_LIMIT = 8 * 240;
let cacheBytes = 0;
let cacheRows = 0;
export const ACTIVE_HISTORY_ROWS = 240;
/** Hard raw-row ceiling when collapsed turns or grouped tool runs hide many interim steps. */
export const ACTIVE_HISTORY_MAX_RAW_ROWS = 2400;
const ACTIVE_HISTORY_BYTES = 8 * 1024 * 1024;

export interface HistoryWindowOptions {
  /**
   * Row ids that remain visible after grouping and turn folding. When provided, hidden interim
   * steps do not consume `ACTIVE_HISTORY_ROWS` while still counting against `ACTIVE_HISTORY_BYTES`
   * and `ACTIVE_HISTORY_MAX_RAW_ROWS`.
   */
  visibleIds?: ReadonlySet<string>;
}

/** Estimate owned bytes without allocating a second serialized conversation or a large UTF-8 buffer. */
function ownedBytes(value: unknown): number {
  if (typeof value === "string") {
    if (value.length > CACHE_BYTE_LIMIT) return CACHE_BYTE_LIMIT + 1;
    let bytes = 2;
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      if (code < 128) bytes += code < 32 || code === 34 || code === 92 ? 6 : 1;
      else if (code < 2048) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff && value.charCodeAt(i + 1) >= 0xdc00 && value.charCodeAt(i + 1) <= 0xdfff) { bytes += 4; i++; }
      else bytes += 3;
      if (bytes > CACHE_BYTE_LIMIT) return bytes;
    }
    // Include JavaScript's UTF-16 storage and a retained render/copy representation as well as
    // the escaped transport representation measured above.
    return bytes+value.length*4;
  }
  if (!value || typeof value !== "object") return 16;
  const cached = byteSizes.get(value);
  if (cached !== undefined) return cached;
  let bytes = 64;
  for (const [key, child] of Object.entries(value)) {
    bytes += key.length * 2 + 32 + ownedBytes(child);
    if (bytes > CACHE_BYTE_LIMIT) break;
  }
  byteSizes.set(value, bytes);
  return bytes;
}

function evict(id: string) {
  cacheBytes -= cacheSizes.get(id) ?? 0;
  cacheRows -= cache.get(id)?.rows.length ?? 0;
  cache.delete(id);
  cacheSizes.delete(id);
}

export function cachedChat(id: string) {
  const snapshot = cache.get(id);
  if (snapshot) { cache.delete(id); cache.set(id, snapshot); }
  return snapshot;
}
export function cacheChat(id: string, snapshot: ChatSnapshot) {
  evict(id);
  const bytes = ownedBytes(snapshot);
  // An over-budget window remains in its mounted view and can be read again from the backend. It must
  // not displace every smaller conversation or silently replace its body with a partial cache entry.
  if (bytes > CACHE_BYTE_LIMIT || snapshot.rows.length > CACHE_ROW_LIMIT) return;
  cache.set(id, snapshot);
  cacheSizes.set(id, bytes);
  cacheBytes += bytes;
  cacheRows += snapshot.rows.length;
  while (cache.size > 8 || cacheBytes > CACHE_BYTE_LIMIT || cacheRows > CACHE_ROW_LIMIT) evict(cache.keys().next().value!);
}
export function clearChatCache() { cache.clear(); cacheSizes.clear(); cacheBytes = 0; cacheRows = 0; }

/** Keep a recoverable window, retaining the edge the reader requested rather than trimming message bodies. */
export function limitHistoryWindow(
  rows: ChatRow[],
  edge: "older" | "newer",
  options?: HistoryWindowOptions,
) {
  const visibleIds = options?.visibleIds;
  const maxRawRows = visibleIds ? ACTIVE_HISTORY_MAX_RAW_ROWS : ACTIVE_HISTORY_ROWS;
  let start = edge === "older" ? 0 : rows.length;
  let end = start;
  let visible = 0;
  let bytes = 0;
  while (end - start < maxRawRows && (edge === "older" ? end < rows.length : start > 0)) {
    const index = edge === "older" ? end : start - 1;
    const row = rows[index];
    const countsAsVisible = !visibleIds || visibleIds.has(row.id);
    if (countsAsVisible && visible >= ACTIVE_HISTORY_ROWS) break;
    const next = ownedBytes(row);
    if (bytes + next > ACTIVE_HISTORY_BYTES) break;
    bytes += next;
    if (countsAsVisible) visible++;
    if (edge === "older") end++; else start--;
  }
  if (rows.length && start === end) throw new Error("history_window_overflow: "+t("chat.history.windowLimit"));
  return { rows: rows.slice(start, end), droppedBefore: start > 0, droppedAfter: end < rows.length };
}

export function mergeRows(base: ChatRow[], incoming: ChatRow[], retainWindow = false, preserveIds?: ReadonlySet<string>): ChatRow[] {
  const result = [...base];
  const indices = new Map(result.map((row, index) => [row.id, index]));
  const minimum = Math.min(...base.map(row => chatRowPosition(row) ?? Infinity));
  const preservedTail = new Set<string>();
  for (const row of incoming) {
    const position = chatRowPosition(row) ?? Infinity;
    if (retainWindow && Number.isFinite(minimum) && !indices.has(row.id) && position < minimum) {
      if (!preserveIds?.has(row.id)) continue;
      preservedTail.add(row.id);
    }
    const index = indices.get(row.id);
    if (index === undefined) { indices.set(row.id, result.length); result.push(row); }
    else result[index] = row;
  }
  if (preservedTail.size === 0) {
    return result.sort((a, b) => {
      const left = chatRowPosition(a), right = chatRowPosition(b);
      return left !== undefined && right !== undefined ? left - right : 0;
    });
  }
  const order = new Map(result.map((row, index) => [row, index]));
  const maxPos = result.reduce((max, row) => {
    if (preservedTail.has(row.id)) return max;
    const pos = chatRowPosition(row);
    return pos !== undefined && pos > max ? pos : max;
  }, 0);
  const sortKey = (row: ChatRow) => preservedTail.has(row.id) ? maxPos + 1 + (order.get(row) ?? 0) : chatRowPosition(row);
  return result.sort((a, b) => {
    const left = sortKey(a), right = sortKey(b);
    return left !== undefined && right !== undefined ? left - right : 0;
  });
}

/**
 * Apply UTF-16-offset suffix deltas onto `base`. Handles mid-flush snapshot overlaps (`offset < curLen <= end`)
 * without duplicating characters, and returns `complete: false` if an earlier frame was missed so the caller
 * can recover with an incremental `chat_snapshot({ since })`.
 */
export function applyChatRowDeltas(
  base: ChatRow[],
  deltas: ChatRowDelta[],
  positions?: Record<string, number>,
  parked = false,
): { rows: ChatRow[]; complete: boolean } {
  if (deltas.length === 0) return { rows: base, complete: true };
  const next = [...base];
  const indexById = new Map(next.map((row, idx) => [row.id, idx]));
  for (const delta of deltas) {
    const idx = indexById.get(delta.id);
    if (idx === undefined) {
      if (parked) continue;
      return { rows: base, complete: false };
    }
    const cur = next[idx];
    if (delta.kind === "assistant") {
      if (cur.kind !== "assistant") return { rows: base, complete: false };
      const curLen = cur.text.length;
      const endLen = delta.offset + delta.append.length;
      if (curLen < delta.offset || curLen > endLen) return { rows: base, complete: false };
      const suffix = curLen === delta.offset ? delta.append : delta.append.slice(curLen - delta.offset);
      const patched = inheritChatRowContext(cur, {
        ...cur,
        text: cur.text + suffix,
        streaming: delta.streaming,
        ...(delta.model !== undefined ? { model: delta.model } : {}),
        ...(delta.durationMs !== undefined ? { durationMs: delta.durationMs } : {}),
      });
      registerRowPositions([patched], positions);
      next[idx] = patched;
    } else if (delta.kind === "reasoning") {
      if (cur.kind !== "reasoning") return { rows: base, complete: false };
      const curLen = cur.text.length;
      const endLen = delta.offset + delta.append.length;
      if (curLen < delta.offset || curLen > endLen) return { rows: base, complete: false };
      const suffix = curLen === delta.offset ? delta.append : delta.append.slice(curLen - delta.offset);
      const patched = inheritChatRowContext(cur, {
        ...cur,
        text: cur.text + suffix,
        streaming: delta.streaming,
      });
      registerRowPositions([patched], positions);
      next[idx] = patched;
    } else if (delta.kind === "shell") {
      if (cur.kind !== "shell") return { rows: base, complete: false };
      const outLen = cur.stdout.length;
      const outEnd = delta.stdoutOffset + delta.appendStdout.length;
      const errLen = cur.stderr.length;
      const errEnd = delta.stderrOffset + delta.appendStderr.length;
      if (outLen < delta.stdoutOffset || outLen > outEnd || errLen < delta.stderrOffset || errLen > errEnd) {
        return { rows: base, complete: false };
      }
      const outSuffix = outLen === delta.stdoutOffset ? delta.appendStdout : delta.appendStdout.slice(outLen - delta.stdoutOffset);
      const errSuffix = errLen === delta.stderrOffset ? delta.appendStderr : delta.appendStderr.slice(errLen - delta.stderrOffset);
      const patched = inheritChatRowContext(cur, {
        ...cur,
        stdout: cur.stdout + outSuffix,
        stderr: cur.stderr + errSuffix,
        outputIncomplete: delta.outputIncomplete,
        status: delta.status,
        ...(delta.exitCode !== undefined ? { exitCode: delta.exitCode } : {}),
      });
      registerRowPositions([patched], positions);
      next[idx] = patched;
    }
  }
  return { rows: next, complete: true };
}

/** Events are already visible. Replay their newer state over the late baseline in one commit. */
export function reconcileChat(snapshot: ChatSnapshot, current: ChatRow[], events: ChatEvent[], preserveIds?: ReadonlySet<string>): ChatSnapshot {
  let result = { ...snapshot, rows: snapshot.pageKind === "delta" ? mergeRows(current, snapshot.rows, false, preserveIds) : snapshot.rows };
  for (const event of events) {
    if (event.type === "extras") { result = { ...result, auth: event.extras.auth }; continue; }
    // A snapshot read just before a turn started or ended would otherwise put back the old turn clock:
    // the pane then shows no working row for a turn still running, or keeps one for a turn that ended.
    if (event.type === "turnStarted") { result = { ...result, turnStartedAt: event.startedAt }; continue; }
    if (event.type === "turnCompleted") { result = { ...result, turnStartedAt: undefined }; continue; }
    if (event.type === "process") { result = { ...result, running: true, pid: event.pid }; continue; }
    if (event.type === "exited") { result = { ...result, running: false, turnStartedAt: undefined }; continue; }
    if (event.type !== "rows" && event.type !== "rowDelta" && event.type !== "replaceRows" && event.type !== "queued" && event.type !== "reset") continue;
    const epoch = event.epoch ?? result.startedAt;
    if (epoch !== undefined && result.startedAt !== undefined && epoch < result.startedAt) continue;
    if (epoch !== undefined && epoch !== result.startedAt) {
      result = { ...result, userMessages: [], auth: undefined, startedAt: epoch, rows: [], queue: [], rowsRevision: 0, queueRevision: 0, hasMore: false, hasNewer: false };
    }
    if (event.type !== "queued" && event.protocolVersion !== undefined && event.protocolVersion !== result.protocolVersion) {
      result = event.protocolVersion === 2
        ? { ...result, protocolVersion: 2 }
        : { ...result, protocolVersion: event.protocolVersion, historyGeneration: undefined, readJobId: undefined, hasNewer: false };
    }
    if (event.type === "reset") {
      result = { ...result, auth: undefined, turnStartedAt: undefined };
      if (event.rows && (event.revision === undefined || event.revision > (result.rowsRevision ?? -1))) {
        result = { ...result, userMessages: event.userMessages ?? [], rows: event.rows, rowsRevision: event.revision, hasMore: event.hasMore ?? false, hasNewer: false };
      }
      continue;
    }
    if (event.type === "queued") {
      if (event.revision === undefined || event.revision > (result.queueRevision ?? -1)) {
        result = { ...result, queue: event.items, queueRevision: event.revision };
      }
    } else if (event.type === "rowDelta") {
      if (event.revision === undefined || event.revision > (result.rowsRevision ?? -1)) {
        const merged = event.rows.length > 0
          ? mergeRows(result.rows, event.rows, result.hasMore ?? false, preserveIds)
          : result.rows;
        const applied = applyChatRowDeltas(merged, event.deltas, event.positions, Boolean(result.hasNewer));
        if (applied.complete) {
          result = { ...result, rows: applied.rows, rowsRevision: event.revision };
        }
      }
    } else if (event.revision === undefined || event.revision > (result.rowsRevision ?? -1)) {
      if (event.type === "replaceRows") result = { ...result, userMessages: event.userMessages ?? [] };
      result = {
        ...result,
        rows: event.type === "rows" ? mergeRows(result.rows, event.rows, result.hasMore ?? false, preserveIds) : event.rows,
        rowsRevision: event.revision,
        hasMore: event.type === "replaceRows" ? (event.hasMore ?? false) : result.hasMore,
        hasNewer: event.type === "replaceRows" ? false : result.hasNewer,
      };
    }
  }
  if (result.protocolVersion === 2) {
    const window = limitHistoryWindow(result.rows, "newer");
    result = { ...result, rows: window.rows, hasMore: result.hasMore || window.droppedBefore, hasNewer: result.hasNewer || window.droppedAfter };
  }
  return result;
}

/** Numbers only; diagnostics never retain message text or attachments. */
export const chatSyncMetrics: { requestMs: number; commitMs: number; rows: number; mode: string }[] = [];
