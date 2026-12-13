//! Media playback backend calls (see src-tauri/src/media.rs).
//!
//! A media tab requests a short-lived grant bound to one file. The native `<video>` or `<audio>`
//! element then loads `<base><grantId>/<name>`, where desktop Tauri serves its own `vlxmedia`
//! scheme (with byte-range support) and Electron, browsers, and remote clients stream through
//! `/api/media/`.

import { invoke, isTauri } from "./transport";
import { apiUrl } from "./shareBase";

export interface MediaGrant {
  grantId: string;
  /** Percent-encoded filename appended to the media URL. */
  name: string;
  mime: string;
  size: number;
  mtimeMs: number;
}

/** URL prefix media grants are reached through in this shell; always ends with `/`. */
export function mediaBase(): string {
  if (isTauri) {
    return /Windows/i.test(navigator.userAgent) ? `${location.protocol}//vlxmedia.localhost/` : "vlxmedia://localhost/";
  }
  return `${location.origin}${apiUrl("/api/media/")}`;
}

export function mediaGrant(path: string): Promise<MediaGrant> {
  return invoke<MediaGrant>("media_grant", { path });
}

/** Extends a media grant's lease; false means it lapsed and a fresh grant is needed. */
export function mediaRenew(grantId: string): Promise<boolean> {
  return invoke<boolean>("media_renew", { grantId });
}

export function mediaRevoke(grantId: string): Promise<void> {
  return invoke<void>("media_revoke", { grantId });
}

/** Builds the playback URL for a media grant; `nonce` busts element caching on explicit reload. */
export function mediaUrl(grant: MediaGrant, nonce: number): string {
  return `${mediaBase()}${grant.grantId}/${grant.name}?__vlx_r=${nonce}`;
}
