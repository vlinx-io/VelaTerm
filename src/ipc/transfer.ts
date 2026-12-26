//! File transfer between the browser and the machine the server runs on, for remote access and remote-connection
//! windows where the two are different machines.
//!
//! The two directions are deliberately asymmetric.
//!
//! **Download** is a plain HTTP GET, and none of it happens here beyond asking for a URL. Pulling bytes through
//! the command channel would mean JavaScript holds the whole file before it can offer it — no streaming to
//! disk, no speed readout, no pause or resume, and a size limit set by the tab's memory. A real HTTP response
//! hands all of that to the browser's own download manager. The credential problem that made this look
//! impossible (this server has no cookies, and a navigating browser sends no Authorization header) is solved
//! the same way `/ws` solves it: a ticket in the URL, minted over the authenticated socket for one path and
//! valid for minutes.
//!
//! **Upload** does go through the command channel, in `TRANSFER_CHUNK` slices, because it is the browser that
//! has the bytes and `File.slice` already reads them lazily — nothing is held in memory that a chunked POST
//! would avoid. What a download gets from the browser for free, an upload has to provide here: the queue below
//! measures throughput over a moving window, retries a failed chunk instead of abandoning the transfer, and
//! keeps its partial file so the same file dropped again continues rather than restarts.
//!
//! Uploads outlive the panel that started them: the queue is a module-level store rather than component state,
//! so switching right-panel tabs or collapsing the panel does not abort one in flight.
//!
//! Remote windows of the desktop app are the one place a download joins the queue. They are native webviews with
//! no download manager of their own, so the desktop host saves the file and reports back to the page, and the
//! queue is the only place the user can see it happen.

import { createDir, deletePath, listDir, renamePath, statFile, writeFileChunk } from "./info";
import { invoke, invokeNative } from "./transport";

/** One queued transfer. */
export interface Transfer {
  id: string;
  /** Uploads always queue; downloads only in remote windows, where no browser download manager exists. */
  direction: "upload" | "download";
  /** File name shown in the queue. */
  name: string;
  /** Absolute path on the server: the upload destination, or the download source. */
  path: string;
  /** Where a finished download was saved on this machine. */
  savedPath?: string;
  /** Id of a download the desktop host is performing, which is what makes it measurable and cancellable. */
  localId?: string;
  transferred: number;
  /** Total bytes. */
  total: number;
  /** "stalled" means a chunk failed and the upload is waiting to retry, not that it is over. */
  state: "active" | "stalled" | "done" | "failed" | "cancelled";
  /** Backend message when `state` is "failed". */
  error?: string;
  /** Recent throughput, absent until two samples exist. */
  bytesPerSec?: number;
  /** Seconds left at the current rate, absent while throughput is unknown. */
  etaSec?: number;
  /** Which retry is pending while `state` is "stalled". */
  retry?: number;
  /** Bytes already on the server when this upload started, so a resumed one reports honest progress. */
  resumedFrom?: number;
}

/**
 * Bytes per upload chunk.
 *
 * Base64 inflates this to ~2.7 MB per message, well under the backend's 8 MB per-call ceiling, and small
 * enough that terminal output still interleaves between chunks on the same connection.
 */
export const TRANSFER_CHUNK = 2 * 1024 * 1024;

/** Suffix for the partial file an upload writes into before renaming it onto the destination. */
const PART_SUFFIX = ".vlxpart";

let queue: Transfer[] = [];
const listeners = new Set<() => void>();
/** Ids the user cancelled; the upload loop checks this between chunks. */
const cancelled = new Set<string>();

function emit(): void {
  queue = [...queue];
  for (const l of listeners) l();
}

/** Subscribe to queue changes; pairs with `getTransfers` for useSyncExternalStore. */
export function subscribeTransfers(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Current queue snapshot; identity changes only when something actually changed. */
export function getTransfers(): Transfer[] {
  return queue;
}

function update(id: string, patch: Partial<Transfer>): void {
  const t = queue.find((x) => x.id === id);
  if (!t) return;
  Object.assign(t, patch);
  emit();
}

/** Mark a transfer for cancellation; its loop stops before the next chunk and cleans up after itself. */
export function cancelTransfer(id: string): void {
  const localId = queue.find((t) => t.id === id)?.localId;
  if (localId) {
    // The host reports "cancelled" once its transfer thread stops and removes the part file.
    void invokeNative("plugin:local-download|cancel", { id: localId }).catch(() => {});
    return;
  }
  cancelled.add(id);
}

/** Drop finished entries (done, failed, or cancelled) from the queue, leaving active ones running. */
export function clearFinishedTransfers(): void {
  queue = queue.filter((t) => t.state === "active" || t.state === "stalled");
  emit();
}

let seq = 0;

function add(name: string, path: string, total: number, direction: Transfer["direction"] = "upload"): Transfer {
  const t: Transfer = { id: `tr${++seq}`, direction, name, path, transferred: 0, total, state: "active" };
  queue = [...queue, t];
  emit();
  return t;
}

/** Encode bytes as base64 in slices, because one apply() over a multi-megabyte array overflows the call stack. */
function bytesToBase64(bytes: Uint8Array): string {
  const STEP = 0x8000;
  let bin = "";
  for (let i = 0; i < bytes.length; i += STEP) {
    bin += String.fromCharCode(...bytes.subarray(i, i + STEP));
  }
  return btoa(bin);
}

/**
 * Download a server file to this machine.
 *
 * The ticket is requested over the authenticated socket, where the remote data-directory ACL applies and a
 * missing file is reported as an error rather than as a dead link.
 *
 * In a browser everything after that — streaming to disk, progress, speed, pause and resume — belongs to the
 * browser's download manager, which is the point of doing it this way. The anchor never navigates the page away:
 * the response carries `Content-Disposition: attachment`, which is defined to start a download instead of a
 * navigation. URL and SSH remote windows have no download manager, so the desktop host does the work instead; see
 * `downloadLocally`.
 */
export async function startDownload(path: string): Promise<void> {
  const url = await invoke<string>("create_download_ticket", { path });
  if (hasLocalDownloader()) return downloadLocally(url, path);
  if (inRemoteWindow()) watchWebviewDownload(url, path);
  const a = document.createElement("a");
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

/** Remote windows are the desktop app's native webviews running the browser transport; plain browsers are not. */
function inRemoteWindow(): boolean {
  return "__TAURI_INTERNALS__" in window && !!(window as { __VLX_FORCE_BROWSER__?: boolean }).__VLX_FORCE_BROWSER__;
}

/** URL and SSH remote windows may call the desktop host's downloader; account remote windows may not. */
function hasLocalDownloader(): boolean {
  return "__TAURI_INTERNALS__" in window && !!(window as { __VLX_REMOTE__?: unknown }).__VLX_REMOTE__;
}

// ── Downloads through the desktop host ──────────────────────────────────────────────────────────────

/** Progress report for a download the desktop host is performing, dispatched on `window`. */
interface LocalDownloadEvent {
  id: string;
  state: "active" | "done" | "failed" | "cancelled";
  received: number;
  /** Size announced by the server, null when it sent none. */
  total: number | null;
  error?: string | null;
  /** Where the file was saved, present once it is done. */
  path?: string | null;
}

/** Queue ids of host downloads, keyed by the id this page gave the host. */
const localDownloads = new Map<string, string>();
/** Host ids whose start call has not returned yet, with the latest report that arrived in the meantime. */
const startingDownloads = new Map<string, LocalDownloadEvent | null>();
let localListening = false;
let localSeq = 0;

/**
 * Have the desktop host save a server file where the user chooses, and follow its progress in the queue.
 *
 * The host shows the save dialog itself, so this page never names a local path. The queue entry appears only once
 * a destination is chosen; dismissing the dialog does nothing.
 */
async function downloadLocally(url: string, path: string): Promise<void> {
  if (!localListening) {
    localListening = true;
    window.addEventListener("vlx:local-download", (e) => onLocalDownload((e as CustomEvent<LocalDownloadEvent>).detail));
  }
  const id = `dl${Date.now().toString(36)}${++localSeq}`;
  const name = baseName(path);
  startingDownloads.set(id, null);
  let started: boolean;
  try {
    started = await invokeNative<boolean>("plugin:local-download|start", {
      id,
      url: new URL(url, window.location.href).href,
      name,
    });
  } catch (e) {
    startingDownloads.delete(id);
    throw e;
  }
  // Reports can overtake the reply to the start call; replay the latest one once the entry exists.
  const early = startingDownloads.get(id) ?? null;
  startingDownloads.delete(id);
  if (!started) return;
  const t = add(name, path, 0, "download");
  update(t.id, { localId: id });
  localDownloads.set(id, t.id);
  if (early) onLocalDownload(early);
}

function onLocalDownload(d: LocalDownloadEvent): void {
  if (startingDownloads.has(d.id)) {
    startingDownloads.set(d.id, d);
    return;
  }
  const qid = localDownloads.get(d.id);
  const t = qid ? queue.find((x) => x.id === qid) : undefined;
  if (!qid || !t) return;
  const total = d.total ?? 0;
  if (d.state === "active") {
    update(qid, { transferred: d.received, total, ...trackRate({ ...t, total }, d.received) });
    return;
  }
  localDownloads.delete(d.id);
  samples.delete(qid);
  update(qid, {
    state: d.state,
    transferred: d.received,
    total,
    savedPath: d.path ?? undefined,
    error: d.error ?? undefined,
    bytesPerSec: undefined,
    etaSec: undefined,
  });
}

// ── Downloads the webview saves itself ──────────────────────────────────────────────────────────────

/** Outcome of a download the webview saved itself, dispatched on `window` by the desktop host. */
interface DownloadFinished {
  url: string;
  /** Local path of the saved file, absent when the platform did not report one. */
  path: string | null;
  success: boolean;
}

/** Queue ids of downloads waiting for their outcome, keyed by ticket token. */
const pendingDownloads = new Map<string, string>();
let listening = false;

/** The ticket token identifies a download, because the host reports the absolute URL the page resolved. */
function ticketToken(url: string): string | null {
  return new URL(url, window.location.href).searchParams.get("token");
}

/**
 * Show an account remote window's download in the queue until the host reports how it ended. The webview saves
 * it straight to the Downloads folder and reports no progress in between.
 */
function watchWebviewDownload(url: string, path: string): void {
  const token = ticketToken(url);
  if (!token) return;
  pendingDownloads.set(token, add(baseName(path), path, 0, "download").id);
  if (!listening) {
    listening = true;
    window.addEventListener("vlx:download-finished", (e) => {
      const d = (e as CustomEvent<DownloadFinished>).detail;
      const token = ticketToken(d.url);
      const id = token ? pendingDownloads.get(token) : undefined;
      if (!id) return;
      pendingDownloads.delete(token!);
      update(id, d.success ? { state: "done", savedPath: d.path ?? undefined } : { state: "failed" });
    });
  }
}

/** Remove an abandoned part file, best-effort: a stray `.vlxpart` is worse than a failed cleanup. */
async function discardPart(part: string, started: boolean): Promise<void> {
  if (!started) return;
  await deletePath(part).catch(() => {});
}

// ── Throughput ──────────────────────────────────────────────────────────────────────────────────────

/** Recent (timestamp, bytes) samples per transfer, used for the rate shown in the queue. */
const samples = new Map<string, { t: number; bytes: number }[]>();

/** Seconds of history the rate is averaged over: long enough to ride out one slow chunk, short enough to react. */
const RATE_WINDOW_MS = 5000;

/**
 * Fold one progress point into a transfer's rate estimate.
 *
 * Averaging over a window rather than dividing total bytes by total elapsed time matters here: chunks are
 * megabytes apart, a stall of a few seconds is normal, and a whole-transfer average would keep reporting the
 * speed of a minute ago long after the link changed.
 */
function trackRate(t: Transfer, transferred: number): Pick<Transfer, "bytesPerSec" | "etaSec"> {
  const now = Date.now();
  const list = samples.get(t.id) ?? [];
  list.push({ t: now, bytes: transferred });
  while (list.length > 2 && now - list[0].t > RATE_WINDOW_MS) list.shift();
  samples.set(t.id, list);
  const first = list[0];
  const span = now - first.t;
  if (list.length < 2 || span <= 0) return {};
  const bytesPerSec = ((transferred - first.bytes) * 1000) / span;
  if (bytesPerSec <= 0) return {};
  return { bytesPerSec, etaSec: Math.max(0, (t.total - transferred) / bytesPerSec) };
}

// ── Resume ──────────────────────────────────────────────────────────────────────────────────────────

/** localStorage key holding, per destination path, which local file its `.vlxpart` was being written from. */
const RESUME_KEY = "vlx-upload-resume";

/** Enough of a local file's identity to be confident a leftover part file is a prefix of *this* file. */
interface ResumeRecord {
  name: string;
  size: number;
  lastModified: number;
}

function readResumeMap(): Record<string, ResumeRecord> {
  try {
    return JSON.parse(localStorage.getItem(RESUME_KEY) || "{}") as Record<string, ResumeRecord>;
  } catch {
    return {};
  }
}

/** Remember, or with a null record forget, which file a destination's part file belongs to. */
function writeResumeRecord(dest: string, rec: ResumeRecord | null): void {
  try {
    const map = readResumeMap();
    if (rec) map[dest] = rec;
    else delete map[dest];
    localStorage.setItem(RESUME_KEY, JSON.stringify(map));
  } catch {
    // Private mode or a full quota only costs the ability to resume across a reload; the upload still runs.
  }
}

/**
 * Decide where an upload should pick up, given a part file that already exists on the server.
 *
 * Resuming into someone else's leftovers would splice two files together, so the local file's identity has to
 * match what was recorded when that part file was being written. Name, size and modification time together are
 * what the browser can offer without reading the file, and editing a file changes at least one of them.
 * Anything that does not match starts from zero, which is safe because offset 0 truncates.
 */
async function resumeOffset(dest: string, part: string, file: File): Promise<number> {
  const rec = readResumeMap()[dest];
  if (!rec || rec.name !== file.name || rec.size !== file.size || rec.lastModified !== file.lastModified) {
    return 0;
  }
  const size = await statFile(part).then(
    (st) => st.size,
    () => 0, // No part file after all, or it is unreadable: start over.
  );
  // A part at or past the full size is not a prefix of anything; treat it as junk and rewrite from the start.
  return size > 0 && size < file.size ? size : 0;
}

/** Delay between retries, backing off but capped so a long outage still gets checked regularly. */
function retryDelayMs(attempt: number): number {
  return Math.min(15000, 1000 * 2 ** (attempt - 1));
}

/** How many consecutive failures on one chunk before the upload gives up. Roughly a minute of retrying. */
const MAX_ATTEMPTS = 6;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Upload a local file into a server directory, resolving true once it lands at its final path.
 *
 * Chunks go into a `.vlxpart` sibling that is renamed onto the destination at the end, so an interrupted
 * transfer never leaves a truncated file where a complete one is expected. An existing destination is refused
 * up front rather than after moving every byte.
 *
 * A failed chunk does not end the upload. The connection dropping mid-transfer is the ordinary case, not an
 * exceptional one, so a failure backs off and retries, and each retry asks the server how long the part file
 * actually is — which settles the question of whether the chunk landed before the connection went away.
 *
 * Giving up keeps the part file and the resume record on purpose. Dropping the same file on the same folder
 * again continues from where it stopped; only cancelling discards the bytes already sent.
 */
export async function startUpload(file: File, destDir: string): Promise<boolean> {
  const dest = `${destDir.replace(/[\\/]+$/, "")}/${file.name}`;
  const part = `${dest}${PART_SUFFIX}`;
  const t = add(file.name, dest, file.size);
  // Whether a chunk write was attempted, and therefore whether a part file may exist to clean up. Deleting
  // unconditionally would raise the global request-error banner for a path that was never created.
  let started = false;
  try {
    const siblings = await listDir(destDir);
    if (siblings.some((e) => e.name === file.name)) {
      update(t.id, { state: "failed", error: "A file or folder with this name already exists" });
      return false;
    }
    const partName = `${file.name}${PART_SUFFIX}`;
    let offset = siblings.some((e) => e.name === partName) ? await resumeOffset(dest, part, file) : 0;
    if (offset > 0) {
      started = true;
      update(t.id, { transferred: offset, resumedFrom: offset });
    }
    writeResumeRecord(dest, { name: file.name, size: file.size, lastModified: file.lastModified });

    let attempt = 0;
    // An empty file still needs one call, to create the part file that the rename then moves into place.
    do {
      if (cancelled.has(t.id)) {
        await discardPart(part, started);
        writeResumeRecord(dest, null);
        update(t.id, { state: "cancelled" });
        return false;
      }
      const slice = file.slice(offset, offset + TRANSFER_CHUNK);
      const bytes = new Uint8Array(await slice.arrayBuffer());
      try {
        started = true;
        offset = await writeFileChunk(part, offset, bytesToBase64(bytes));
        attempt = 0;
        update(t.id, { state: "active", retry: undefined, transferred: offset, ...trackRate(t, offset) });
      } catch (e) {
        if (++attempt > MAX_ATTEMPTS) throw e;
        update(t.id, { state: "stalled", retry: attempt, bytesPerSec: undefined, etaSec: undefined });
        await sleep(retryDelayMs(attempt));
        // Re-read the part length rather than assuming: the chunk may well have landed before the connection
        // dropped, and rewriting it would be refused by the offset check anyway. A failed stat leaves the
        // offset alone, so the next attempt simply tries the same chunk again.
        offset = await statFile(part).then((st) => st.size, () => offset);
        samples.delete(t.id); // The gap is not throughput; start the rate estimate fresh.
      }
    } while (offset < file.size);

    await renamePath(part, dest);
    writeResumeRecord(dest, null);
    update(t.id, { state: "done", transferred: file.size, bytesPerSec: undefined, etaSec: undefined });
    return true;
  } catch (e) {
    // The part file and its resume record survive a failure on purpose: dropping the same file again picks up
    // where this left off. Only cancelling throws the bytes away.
    update(t.id, {
      state: "failed",
      error: e instanceof Error ? e.message : String(e),
      bytesPerSec: undefined,
      etaSec: undefined,
    });
    return false;
  } finally {
    cancelled.delete(t.id);
    samples.delete(t.id);
  }
}

/**
 * Upload a local file into the server's temporary uploads directory (`$TMPDIR/vlx-uploads/`) under a
 * collision-free timestamped name, returning the absolute server path once written. Used for remote
 * plugin archive installation and drag-and-drop file attachment in remote Chat/Terminal panes.
 */
export async function uploadTempFile(file: File): Promise<string> {
  const dir = await invoke<string>("upload_temp_dir");
  const safeName = (file.name || "upload.bin").replace(/[^A-Za-z0-9._-]/g, "_");
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const sep = dir.includes("\\") && !dir.includes("/") ? "\\" : "/";
  const dest = `${dir.replace(/[\\/]+$/, "")}${sep}${stamp}-${safeName}`;
  const part = `${dest}${PART_SUFFIX}`;
  const t = add(file.name || safeName, dest, file.size);
  let started = false;
  try {
    let offset = 0;
    let attempt = 0;
    do {
      if (cancelled.has(t.id)) {
        await discardPart(part, started);
        update(t.id, { state: "cancelled" });
        throw new Error("Upload cancelled");
      }
      const slice = file.slice(offset, offset + TRANSFER_CHUNK);
      const bytes = new Uint8Array(await slice.arrayBuffer());
      try {
        started = true;
        offset = await writeFileChunk(part, offset, bytesToBase64(bytes));
        attempt = 0;
        update(t.id, { state: "active", retry: undefined, transferred: offset, ...trackRate(t, offset) });
      } catch (e) {
        if (++attempt > MAX_ATTEMPTS) throw e;
        update(t.id, { state: "stalled", retry: attempt, bytesPerSec: undefined, etaSec: undefined });
        await sleep(retryDelayMs(attempt));
        offset = await statFile(part).then((st) => st.size, () => offset);
        samples.delete(t.id);
      }
    } while (offset < file.size);

    await renamePath(part, dest);
    update(t.id, { state: "done", transferred: file.size, bytesPerSec: undefined, etaSec: undefined });
    return dest;
  } catch (e) {
    await discardPart(part, started);
    update(t.id, {
      state: "failed",
      error: e instanceof Error ? e.message : String(e),
      bytesPerSec: undefined,
      etaSec: undefined,
    });
    throw e;
  } finally {
    cancelled.delete(t.id);
    samples.delete(t.id);
  }
}

/** A file collected from a recursive folder drop together with its `/`-separated relative path. */
export interface RelativeUploadFile {
  file: File;
  relativePath: string;
}

interface FsEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?(success: (f: File) => void, error?: (err: unknown) => void): void;
  createReader?(): {
    readEntries(success: (entries: FsEntryLike[]) => void, error?: (err: unknown) => void): void;
  };
}

function readAllDirectoryEntries(entry: FsEntryLike): Promise<FsEntryLike[]> {
  return new Promise((resolve) => {
    const reader = entry.createReader?.();
    if (!reader) {
      resolve([]);
      return;
    }
    const collected: FsEntryLike[] = [];
    const readNext = () => {
      reader.readEntries(
        (batch) => {
          if (!batch.length) {
            resolve(collected);
            return;
          }
          collected.push(...batch);
          readNext();
        },
        () => resolve(collected),
      );
    };
    readNext();
  });
}

function readEntryFile(entry: FsEntryLike): Promise<File | null> {
  return new Promise((resolve) => {
    if (!entry.file) {
      resolve(null);
      return;
    }
    entry.file(
      (f) => resolve(f),
      () => resolve(null),
    );
  });
}

/**
 * Recursively collect files and relative subdirectory paths from a DataTransfer drop using
 * `DataTransferItem.webkitGetAsEntry()`. Falls back to flat `transfer.files` where unavailable.
 */
export async function collectDroppedUploadEntries(
  transfer: DataTransfer,
): Promise<{ dirs: string[]; files: RelativeUploadFile[] }> {
  const dirs: string[] = [];
  const files: RelativeUploadFile[] = [];
  const items = Array.from(transfer.items ?? []);
  const rootEntries: FsEntryLike[] = [];
  const plainFiles: File[] = [];

  for (const item of items) {
    const entry = (item as DataTransferItem & { webkitGetAsEntry?: () => FsEntryLike | null }).webkitGetAsEntry?.();
    if (entry) {
      rootEntries.push(entry);
    } else {
      const f = item.getAsFile();
      if (f) plainFiles.push(f);
    }
  }

  if (rootEntries.length > 0) {
    const walk = async (entry: FsEntryLike, prefix: string) => {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory) {
        dirs.push(rel);
        const children = await readAllDirectoryEntries(entry);
        for (const child of children) {
          await walk(child, rel);
        }
      } else if (entry.isFile) {
        const f = await readEntryFile(entry);
        if (f) files.push({ file: f, relativePath: rel });
      }
    };
    for (const root of rootEntries) {
      await walk(root, "");
    }
    for (const f of plainFiles) {
      files.push({ file: f, relativePath: f.name });
    }
    return { dirs, files };
  }

  const fallbackFiles = plainFiles.length ? plainFiles : Array.from(transfer.files ?? []);
  for (const f of fallbackFiles) {
    files.push({ file: f, relativePath: f.name });
  }
  return { dirs, files };
}

/**
 * Create any dropped subdirectory tree on the remote server (shallowest first) and upload all
 * collected files into their target subdirectories, using bounded concurrency (3) for small files
 * and serial streaming for multi-chunk files so terminal traffic stays responsive.
 */
export async function uploadDirectoryTree(
  destDir: string,
  dirs: string[],
  files: RelativeUploadFile[],
): Promise<boolean> {
  const sep = destDir.includes("\\") && !destDir.includes("/") ? "\\" : "/";
  const base = destDir.replace(/[\\/]+$/, "");
  const joinRel = (rel: string) => `${base}${sep}${rel.split("/").join(sep)}`;

  const uniqueDirs = Array.from(new Set(dirs)).sort(
    (a, b) => a.split("/").length - b.split("/").length,
  );
  let landed = false;
  for (const relDir of uniqueDirs) {
    try {
      await createDir(joinRel(relDir));
      landed = true;
    } catch {
      // Ignore already-existing directories so partial retries continue smoothly.
    }
  }

  const small: RelativeUploadFile[] = [];
  const large: RelativeUploadFile[] = [];
  for (const item of files) {
    if (item.file.size <= TRANSFER_CHUNK) small.push(item);
    else large.push(item);
  }

  const targetDirFor = (relPath: string) => {
    const idx = relPath.lastIndexOf("/");
    return idx > 0 ? joinRel(relPath.slice(0, idx)) : base;
  };

  // Bounded 3-way concurrency for small files reduces round-trip latency on folder uploads.
  const SMALL_CONCURRENCY = 3;
  let cursor = 0;
  const worker = async () => {
    while (cursor < small.length) {
      const item = small[cursor++];
      const ok = await startUpload(item.file, targetDirFor(item.relativePath));
      if (ok) landed = true;
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(SMALL_CONCURRENCY, small.length) }, () => worker()),
  );

  for (const item of large) {
    const ok = await startUpload(item.file, targetDirFor(item.relativePath));
    if (ok) landed = true;
  }

  return landed;
}
