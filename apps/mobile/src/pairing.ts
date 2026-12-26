//! Lightweight URL `#pair=` fragment inspector for the mobile connection form.
//! Mirrors `decodePairingCode` in `src/ipc/wsClient.ts` to detect passwordless E2EE links.

export interface PairingUrlInfo {
  hasPairing: boolean;
  noPassword: boolean;
}

function decodeBase64UrlBytes(code: string): Uint8Array | null {
  try {
    const raw = code.replace(/-/g, '+').replace(/_/g, '/');
    const pad = raw.length % 4;
    const padded = pad === 0 ? raw : raw + '='.repeat(4 - pad);
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function inspectPairingUrl(rawUrl: string): PairingUrlInfo {
  try {
    const url = new URL(rawUrl.trim());
    const hash = url.hash.startsWith('#') ? url.hash.slice(1) : url.hash;
    const code = new URLSearchParams(hash).get('pair');
    if (!code) return { hasPairing: false, noPassword: false };
    const bytes = decodeBase64UrlBytes(code);
    if (!bytes || bytes.length === 0) return { hasPairing: false, noPassword: false };
    if (bytes[0] === 0x7b) {
      const parsed = JSON.parse(new TextDecoder().decode(bytes)) as { t?: string; k?: string; np?: boolean };
      if (!parsed.t || !parsed.k) return { hasPairing: false, noPassword: false };
      return { hasPairing: true, noPassword: parsed.np === true };
    }
    if ((bytes[0] & 0xfd) === 0x01 && bytes.length >= 49) {
      return { hasPairing: true, noPassword: (bytes[0] & 0x02) !== 0 };
    }
    return { hasPairing: false, noPassword: false };
  } catch {
    return { hasPairing: false, noPassword: false };
  }
}
