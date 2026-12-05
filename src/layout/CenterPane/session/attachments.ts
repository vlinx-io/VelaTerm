//! Images waiting in the composer, from the moment they are pasted or dropped until they are sent.
//!
//! The chat engine takes an image as base64 inside the message itself, so nothing is written to disk on the
//! way — unlike the terminal path in `terminal/imageInput.ts`, which uploads a file and types its path,
//! because a terminal can only carry text. What the two share is how an image is fished out of a paste or a
//! drop, and that part is reused rather than written twice.
//!
//! An image wider or taller than `MAX_IMAGE_EDGE` or larger than the configured size cap is redrawn
//! and compressed before it is sent. See `MAX_IMAGE_EDGE` and `DEFAULT_IMAGE_BYTES` for why.

import { genId } from "../../../genId";
import type { ChatImage, ChatImageValue } from "../../../ipc/chat";
import { DEFAULT_CHAT_IMAGE_MAX_MB } from "../../../store/settings";

/**
 * How much can ride along with one message.
 *
 * `MAX_IMAGE_BYTES` is the hard ceiling enforced in `command_core::chat_send` (5 MB), while
 * `DEFAULT_IMAGE_BYTES` is the default target that images are compressed down to on attachment.
 */
export const MAX_IMAGES = 20;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const DEFAULT_IMAGE_BYTES = DEFAULT_CHAT_IMAGE_MAX_MB * 1024 * 1024;
/** Safety cap on raw input size before decoding so giant images cannot stall or exhaust WebView memory. */
export const MAX_RAW_IMAGE_BYTES = 50 * 1024 * 1024;

const JPEG_INITIAL_QUALITIES = [0.92, 0.84, 0.74, 0.62, 0.5] as const;
const JPEG_SMALL_EDGES = [1280, 1024, 768, 512, 384] as const;
const JPEG_SMALL_QUALITIES = [0.82, 0.68, 0.54] as const;

/**
 * The longest edge an image is sent at.
 *
 * Two reasons for redrawing anything larger. An image costs tokens by its pixel count alone, and Anthropic
 * scales everything past this edge down to it anyway, so those pixels are paid for and then discarded. And
 * once a request carries more than twenty images, the API refuses any image measuring 2000px or more —
 * which is exactly where Claude Code's own resizing leaves a large screenshot, so a long conversation full
 * of screenshots eventually fails as a whole. Arriving under that figure keeps both problems away.
 */
export const MAX_IMAGE_EDGE = 1568;

/** One image held in the composer, not yet sent. */
export interface Attachment extends ChatImage {
  /** Identifies the thumbnail while it is on screen; never leaves the frontend. */
  id: string;
  /** The file's own name, shown as the thumbnail's tooltip. */
  name: string;
  /** Size in bytes of what is sent, before base64 — smaller than the file when the image was redrawn. */
  bytes: number;
}

/** Why a file was left out, in the terms the composer explains it in. */
export type Rejection =
  | { reason: "tooMany" }
  | { reason: "tooLarge"; name: string }
  | { reason: "unreadable"; name: string };

export interface AttachResult<T extends ChatImageValue = Attachment> {
  /** The attachments the composer should hold now: what it had, plus whatever was accepted. */
  attachments: (T | Attachment)[];
  /** Everything left out, in the order it was offered. Empty when all of it was taken. */
  rejected: Rejection[];
}

/** What an `<img>` needs to draw one of these. */
export function dataUrl(image: ChatImage): string {
  return `data:${image.mimeType};base64,${image.data}`;
}

/** Restore a sent image to the composer. History retains its bytes and type, but not its filename. */
export function restoreAttachment(image: ChatImage, index: number): Attachment {
  return {
    ...image,
    id: genId(),
    name: `image-${index + 1}.${image.mimeType.split("/")[1] || "png"}`,
    bytes: decodedBytes(image.data),
  };
}

/** How many bytes a base64 string stands for, counted from its length rather than by decoding it. */
function decodedBytes(data: string): number {
  const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
  return Math.floor(data.length * 3 / 4) - padding;
}

/**
 * The size an image is redrawn at, or `null` when it already fits within `MAX_IMAGE_EDGE`.
 *
 * Separate from the drawing so the arithmetic can be read and tested without a canvas.
 */
export function fitInside(width: number, height: number, edge = MAX_IMAGE_EDGE): { width: number; height: number } | null {
  const longest = Math.max(width, height);
  if (!Number.isFinite(longest) || longest <= edge) return null;
  const scale = edge / longest;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Draw `bitmap` at `(width, height)`, optionally filling white underneath for opaque JPEG output. */
function drawBitmap(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  width: number,
  height: number,
  opaqueBackground: boolean,
): boolean {
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return false;
  if (opaqueBackground && typeof context.fillRect === "function") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(bitmap, 0, 0, width, height);
  return true;
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality?: number): Promise<Blob | null> {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mimeType, quality));
}

/** Try descending JPEG quality levels on the current canvas until the output fits within `maxBytes`. */
async function fitJpeg(
  canvas: HTMLCanvasElement,
  qualities: readonly number[],
  maxBytes: number,
): Promise<ChatImage | null> {
  for (const quality of qualities) {
    const blob = await canvasToBlob(canvas, "image/jpeg", quality);
    if (blob && blob.size <= maxBytes) {
      return { mimeType: "image/jpeg", data: await readBase64(blob) };
    }
  }
  return null;
}

/** Maximum header slice inspected to detect intrinsic dimensions without full image decoding. */
const HEADER_SNIFF_BYTES = 65536;

/**
 * Parse intrinsic `(width, height)` from a PNG, JPEG, GIF, or WebP header without decoding pixel data.
 *
 * Returns `null` when the format is unrecognized or truncated so callers fall back to `createImageBitmap`.
 * For EXIF-rotated JPEGs, `fitInside` only depends on `Math.max(width, height)`, which is invariant under
 * 90/270-degree rotation.
 */
export function parseImageDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const len = bytes.length;
  // PNG: 8-byte signature + length(4) + "IHDR"(4) + width(4 BE) + height(4 BE).
  if (
    len >= 24 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a &&
    bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, len);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  // GIF87a / GIF89a: width(2 LE) at 6, height(2 LE) at 8.
  if (
    len >= 10 &&
    bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38 &&
    (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
  ) {
    const width = bytes[6] | (bytes[7] << 8);
    const height = bytes[8] | (bytes[9] << 8);
    return width > 0 && height > 0 ? { width, height } : null;
  }
  // WebP: RIFF....WEBP followed by VP8X, VP8L, or VP8 chunk.
  if (
    len >= 30 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    // VP8X (extended): 24-bit LE width-1 at 24, height-1 at 27.
    if (bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38 && bytes[15] === 0x58) {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return width > 0 && height > 0 ? { width, height } : null;
    }
    // VP8L (lossless): signature byte 0x2f at 20, 14-bit width-1 & height-1 packed at 21..24.
    if (bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38 && bytes[15] === 0x4c && bytes[20] === 0x2f) {
      const b0 = bytes[21], b1 = bytes[22], b2 = bytes[23], b3 = bytes[24];
      const width = 1 + (b0 | ((b1 & 0x3f) << 8));
      const height = 1 + (((b1 & 0xc0) >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10));
      return width > 0 && height > 0 ? { width, height } : null;
    }
    // VP8 (lossy): start code 0x9d 0x01 0x2a at 23..25, 14-bit LE width at 26, height at 28.
    if (
      bytes[12] === 0x56 && bytes[13] === 0x50 && bytes[14] === 0x38 && bytes[15] === 0x20 &&
      bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a
    ) {
      const width = (bytes[26] | (bytes[27] << 8)) & 0x3fff;
      const height = (bytes[28] | (bytes[29] << 8)) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
  }
  // JPEG: SOI (0xFF 0xD8) followed by marker segments until SOF0..SOF15 (excluding DHT/DAC/JPG).
  if (len >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 <= len) {
      if (bytes[offset] !== 0xff) break;
      while (offset < len && bytes[offset] === 0xff) offset += 1;
      if (offset >= len) break;
      const marker = bytes[offset++];
      // Standalone markers without length field (RST0..RST7, TEM, SOI, EOI).
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) continue;
      if (marker === 0xda) break; // SOS: compressed image data follows.
      if (offset + 2 > len) break;
      const segLen = (bytes[offset] << 8) | bytes[offset + 1];
      if (segLen < 2 || offset + segLen > len) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 <= len) {
        const height = (bytes[offset + 3] << 8) | bytes[offset + 4];
        const width = (bytes[offset + 5] << 8) | bytes[offset + 6];
        return width > 0 && height > 0 ? { width, height } : null;
      }
      offset += segLen;
    }
  }
  return null;
}

/**
 * Resize and compress an oversized image to fit inside `MAX_IMAGE_EDGE` and `maxBytes`, or return
 * `null` when the original already fits or the browser cannot decode/draw it (SVG, damaged file).
 */
async function shrink(file: File, maxBytes: number): Promise<ChatImage | null> {
  if (typeof createImageBitmap !== "function") return null;
  if (file.size <= maxBytes && typeof file.slice === "function") {
    try {
      const head = new Uint8Array(await file.slice(0, HEADER_SNIFF_BYTES).arrayBuffer());
      const dims = parseImageDimensions(head);
      if (dims && !fitInside(dims.width, dims.height)) return null;
    } catch {
      /* Fall back to createImageBitmap when header sniffing fails. */
    }
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  try {
    const initial = fitInside(bitmap.width, bitmap.height) ?? { width: bitmap.width, height: bitmap.height };
    const resized = initial.width !== bitmap.width || initial.height !== bitmap.height;
    if (!resized && file.size <= maxBytes) return null;

    const canvas = document.createElement("canvas");
    const isJpeg = file.type === "image/jpeg";
    if (!drawBitmap(canvas, bitmap, initial.width, initial.height, false)) return null;

    if (!isJpeg) {
      // Keep PNG for non-JPEG inputs when it fits within `maxBytes` so screenshots stay crisp.
      const png = await canvasToBlob(canvas, "image/png");
      if (png && png.size <= maxBytes) {
        return { mimeType: "image/png", data: await readBase64(png) };
      }
      // Transparent pixels turn black when encoded as JPEG unless painted over a solid background first.
      if (!drawBitmap(canvas, bitmap, initial.width, initial.height, true)) return null;
    }

    const jpeg = await fitJpeg(canvas, JPEG_INITIAL_QUALITIES, maxBytes);
    if (jpeg) return jpeg;

    const longest = Math.max(initial.width, initial.height);
    for (const edge of JPEG_SMALL_EDGES) {
      if (edge >= longest) continue;
      const smaller = fitInside(bitmap.width, bitmap.height, edge);
      if (!smaller || !drawBitmap(canvas, bitmap, smaller.width, smaller.height, !isJpeg)) continue;
      const candidate = await fitJpeg(canvas, JPEG_SMALL_QUALITIES, maxBytes);
      if (candidate) return candidate;
    }
    return null;
  } catch {
    return null;
  } finally {
    bitmap.close();
  }
}

export interface AttachOptions {
  /** Target maximum byte size per attachment before base64 encoding; capped at `MAX_IMAGE_BYTES`. */
  maxBytes?: number;
}

/**
 * Read files into attachments, resizing and compressing images to fit the size limit and refusing
 * anything that still does not fit.
 *
 * A file that is too large, or one file too many, is left out while the rest are taken: dropping a folder
 * of screenshots should attach what it can and say what it could not, rather than fail as a whole.
 * Retained history references keep their object identity so their snapshot context remains available.
 */
export async function attachImages<T extends ChatImageValue = Attachment>(
  current: T[],
  files: File[],
  options?: AttachOptions,
): Promise<AttachResult<T>> {
  const maxBytes = Math.max(1, Math.min(options?.maxBytes ?? DEFAULT_IMAGE_BYTES, MAX_IMAGE_BYTES));
  const attachments: (T | Attachment)[] = current.slice();
  const rejected: Rejection[] = [];
  for (const file of files) {
    if (attachments.length >= MAX_IMAGES) {
      rejected.push({ reason: "tooMany" });
      continue;
    }
    if (file.size > MAX_RAW_IMAGE_BYTES) {
      rejected.push({ reason: "tooLarge", name: file.name });
      continue;
    }
    try {
      const shrunk = await shrink(file, maxBytes);
      if (!shrunk && file.size > maxBytes) {
        rejected.push({ reason: "tooLarge", name: file.name });
        continue;
      }
      const image = shrunk ?? { mimeType: file.type || "image/png", data: await readBase64(file) };
      const bytes = decodedBytes(image.data);
      if (bytes > maxBytes) {
        rejected.push({ reason: "tooLarge", name: file.name });
        continue;
      }
      attachments.push({ id: genId(), name: file.name, ...image, bytes });
    } catch {
      rejected.push({ reason: "unreadable", name: file.name });
    }
  }
  return { attachments, rejected };
}

/** Format the first attachment rejection for display beside the composer. */
export function attachmentRejectionNote(
  rejected: Rejection[],
  maxMb: number,
  translate: typeof import("../../../i18n").t,
): string | null {
  const first = rejected[0];
  if (!first) return null;
  if (first.reason === "tooMany") return translate("chat.attach.tooMany", MAX_IMAGES);
  if (first.reason === "tooLarge") return translate("chat.attach.tooLarge", first.name, maxMb);
  return translate("chat.attach.unreadable", first.name);
}

/**
 * The bytes as base64, without the `data:` prefix the reader puts in front of them.
 *
 * `FileReader` rather than `arrayBuffer()` and a hand-rolled encoder: the browser already does this, and
 * doing it by hand means walking a multi-megabyte array in JavaScript for no gain.
 */
function readBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read the image"));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      if (comma < 0) {
        reject(new Error("Failed to read the image"));
        return;
      }
      resolve(result.slice(comma + 1));
    };
    reader.readAsDataURL(file);
  });
}
