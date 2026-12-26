import { Capacitor } from '@capacitor/core';
import { Remote, type OtaProgressEvent, type OtaStatusInfo, type OtaSyncResult } from './remote.ts';

export type OtaBootGatePhase = 'checking' | 'downloading' | 'applying' | 'ready';

export interface OtaDownloadProgress {
  bundleVersion: string | null;
  progress: number;
  percent: number;
  completedBytes: number;
  totalBytes: number;
  completedFiles: number;
  totalFiles: number;
}

export interface OtaClientSnapshot extends OtaStatusInfo {
  checking: boolean;
  bootGatePhase: OtaBootGatePhase;
  downloadProgress: OtaDownloadProgress | null;
  lastCheckedAt: number | null;
  lastResult: OtaSyncResult | null;
}

const CHECK_COOLDOWN_MS = 2 * 60 * 1000;
const BOOT_GATE_TIMEOUT_MS = 6000;
const DOWNLOAD_STALL_TIMEOUT_MS = 10_000;
const APPLY_RELOAD_FALLBACK_MS = 2500;
const JUST_APPLIED_STORAGE_KEY = 'velaterm_mobile_ota_just_applied';
const JUST_APPLIED_TTL_MS = 30_000;

export interface OtaBridgeAdapter {
  isNative: boolean;
  defaultVersion: string;
  confirmOtaBoot: () => Promise<void>;
  getOtaStatus: () => Promise<OtaStatusInfo>;
  syncOtaBundle: (opts?: { baseUrl?: string }) => Promise<OtaSyncResult>;
  applyPendingOtaBundle: () => Promise<{ applied: boolean; activeBundleVersion?: string | null }>;
  addOtaProgressListener?: (
    listener: (event: OtaProgressEvent) => void,
  ) => Promise<{ remove: () => Promise<void> }>;
}

const defaultAdapter: OtaBridgeAdapter = {
  isNative: Capacitor.isNativePlatform(),
  defaultVersion: typeof __MOBILE_VERSION__ !== 'undefined' ? __MOBILE_VERSION__ : '0.1.3',
  confirmOtaBoot: () => Remote.confirmOtaBoot(),
  getOtaStatus: () => Remote.getOtaStatus(),
  syncOtaBundle: (opts) => Remote.syncOtaBundle(opts),
  applyPendingOtaBundle: () => Remote.applyPendingOtaBundle(),
  addOtaProgressListener: (listener) => Remote.addListener('otaProgress', listener),
};

function sanitizeOtaVersion(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
    return null;
  }
  return trimmed;
}

function sanitizeOtaStatus(info: OtaStatusInfo, fallbackVersion: string): OtaStatusInfo {
  const nativeVersion = sanitizeOtaVersion(info.nativeVersion) ?? fallbackVersion;
  const activeBundleVersion = sanitizeOtaVersion(info.activeBundleVersion);
  const pendingBundleVersion = sanitizeOtaVersion(info.pendingBundleVersion);
  const rolledBackVersion = sanitizeOtaVersion(info.rolledBackVersion);
  const contentVersion =
    sanitizeOtaVersion(info.contentVersion) ?? activeBundleVersion ?? fallbackVersion;
  return {
    ...info,
    nativeVersion,
    contentVersion,
    activeBundleVersion,
    pendingBundleVersion,
    rolledBackVersion,
  };
}

function readJustAppliedVersion(now = Date.now()): string | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(JUST_APPLIED_STORAGE_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(JUST_APPLIED_STORAGE_KEY);
    const parsed = JSON.parse(raw) as { version?: string; at?: number };
    if (
      typeof parsed.version === 'string' &&
      parsed.version.length > 0 &&
      typeof parsed.at === 'number' &&
      now - parsed.at >= 0 &&
      now - parsed.at <= JUST_APPLIED_TTL_MS
    ) {
      return parsed.version;
    }
  } catch {
    // Ignore storage errors.
  }
  return null;
}

function writeJustAppliedVersion(version: string | null | undefined, now = Date.now()): void {
  if (!version) return;
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(
      JUST_APPLIED_STORAGE_KEY,
      JSON.stringify({ version, at: now }),
    );
  } catch {
    // Ignore storage errors.
  }
}

export class OtaUpdaterService {
  private adapter: OtaBridgeAdapter;
  private snapshot: OtaClientSnapshot;
  private listeners = new Set<() => void>();
  private bootstrapped = false;
  private bootGateTimerId: ReturnType<typeof setTimeout> | null = null;
  private downloadStallTimerId: ReturnType<typeof setTimeout> | null = null;
  private applyFallbackTimerId: ReturnType<typeof setTimeout> | null = null;

  constructor(adapter: OtaBridgeAdapter = defaultAdapter) {
    this.adapter = adapter;
    this.snapshot = {
      supported: false,
      nativeVersion: adapter.defaultVersion,
      contentVersion: adapter.defaultVersion,
      activeBundleVersion: null,
      pendingBundleVersion: null,
      rolledBackVersion: null,
      checking: false,
      bootGatePhase: adapter.isNative ? 'checking' : 'ready',
      downloadProgress: null,
      lastCheckedAt: null,
      lastResult: null,
    };
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private clearBootTimers(): void {
    if (this.bootGateTimerId !== null) {
      clearTimeout(this.bootGateTimerId);
      this.bootGateTimerId = null;
    }
    if (this.downloadStallTimerId !== null) {
      clearTimeout(this.downloadStallTimerId);
      this.downloadStallTimerId = null;
    }
    if (this.applyFallbackTimerId !== null) {
      clearTimeout(this.applyFallbackTimerId);
      this.applyFallbackTimerId = null;
    }
  }

  private handleNativeProgress(event: OtaProgressEvent, isDisposed: () => boolean): void {
    if (isDisposed()) return;
    const raw = Number.isFinite(event.progress) ? Math.max(0, Math.min(1, event.progress)) : 0;
    const version = event.bundleVersion ?? this.snapshot.downloadProgress?.bundleVersion ?? null;
    const prev = this.snapshot.downloadProgress;
    const sameVersion = prev !== null && prev.bundleVersion === version;
    const progress = sameVersion ? Math.max(prev.progress, raw) : raw;
    const percent = Math.max(0, Math.min(100, Math.round(progress * 100)));
    const nextProgress: OtaDownloadProgress = {
      bundleVersion: version,
      progress,
      percent,
      completedBytes: Math.max(0, event.completedBytes ?? prev?.completedBytes ?? 0),
      totalBytes: Math.max(0, event.totalBytes ?? prev?.totalBytes ?? 0),
      completedFiles: Math.max(0, event.completedFiles ?? prev?.completedFiles ?? 0),
      totalFiles: Math.max(0, event.totalFiles ?? prev?.totalFiles ?? 0),
    };

    const inBootGate =
      this.snapshot.bootGatePhase === 'checking' || this.snapshot.bootGatePhase === 'downloading';

    if (inBootGate) {
      if (this.bootGateTimerId !== null) {
        clearTimeout(this.bootGateTimerId);
        this.bootGateTimerId = null;
      }
      if (this.downloadStallTimerId !== null) {
        clearTimeout(this.downloadStallTimerId);
      }
      this.downloadStallTimerId = setTimeout(() => {
        if (!isDisposed() && this.snapshot.bootGatePhase === 'downloading') {
          this.setBootGatePhase('ready');
        }
      }, DOWNLOAD_STALL_TIMEOUT_MS);
    }

    this.snapshot = {
      ...this.snapshot,
      bootGatePhase: inBootGate ? 'downloading' : this.snapshot.bootGatePhase,
      downloadProgress: nextProgress,
    };
    this.notify();
  }

  private setBootGatePhase(phase: OtaBootGatePhase): void {
    if (this.snapshot.bootGatePhase === phase) return;
    if (phase === 'ready') this.clearBootTimers();
    this.snapshot = { ...this.snapshot, bootGatePhase: phase };
    this.notify();
  }

  getSnapshot(): OtaClientSnapshot {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Called once after first render of the mobile shell:
   * 1. Confirms successful boot immediately so the native 12s rollback watchdog is disarmed.
   * 2. Reads current native/OTA version state and applies any previously staged bundle.
   * 3. Checks for a signed incremental update without blocking offline startups beyond 6s.
   * 4. Re-checks on foreground visibility with a 2-minute cooldown.
   */
  bootstrap(): () => void {
    if (!this.adapter.isNative) {
      this.setBootGatePhase('ready');
      return () => {};
    }
    if (this.bootstrapped) return () => {};
    this.bootstrapped = true;

    let disposed = false;
    let progressHandle: { remove: () => Promise<void> } | null = null;

    if (this.adapter.addOtaProgressListener) {
      void this.adapter
        .addOtaProgressListener((event) => this.handleNativeProgress(event, () => disposed))
        .then((handle) => {
          if (disposed) void handle.remove().catch(() => {});
          else progressHandle = handle;
        })
        .catch(() => {});
    }

    this.bootGateTimerId = setTimeout(() => {
      if (!disposed && this.snapshot.bootGatePhase === 'checking') {
        this.setBootGatePhase('ready');
      }
    }, BOOT_GATE_TIMEOUT_MS);

    void (async () => {
      try {
        await this.adapter.confirmOtaBoot();
      } catch {
        if (!disposed) this.setBootGatePhase('ready');
        return;
      }
      if (disposed) return;

      const status = await this.refreshStatus();
      if (disposed) return;

      const justApplied = readJustAppliedVersion();
      if (justApplied && status.activeBundleVersion === justApplied) {
        this.setBootGatePhase('ready');
        return;
      }

      if (status.pendingBundleVersion && this.snapshot.bootGatePhase === 'checking') {
        await this.applyDuringBoot(status.pendingBundleVersion, () => disposed);
        return;
      }

      const res = await this.checkForUpdate(true);
      if (disposed) return;

      if (
        res.status === 'downloaded' &&
        (this.snapshot.bootGatePhase === 'checking' || this.snapshot.bootGatePhase === 'downloading')
      ) {
        await this.applyDuringBoot(
          res.bundleVersion ?? this.snapshot.pendingBundleVersion,
          () => disposed,
        );
        return;
      }

      if (this.snapshot.bootGatePhase === 'checking' || this.snapshot.bootGatePhase === 'downloading') {
        this.setBootGatePhase('ready');
      }
    })();

    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        if (this.snapshot.bootGatePhase === 'ready') {
          void this.checkForUpdate(false);
        }
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
      disposed = true;
      this.clearBootTimers();
      if (progressHandle) {
        void progressHandle.remove().catch(() => {});
        progressHandle = null;
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
      this.bootstrapped = false;
    };
  }

  private async applyDuringBoot(
    targetVersion: string | null | undefined,
    isDisposed: () => boolean,
  ): Promise<void> {
    if (this.bootGateTimerId !== null) {
      clearTimeout(this.bootGateTimerId);
      this.bootGateTimerId = null;
    }
    if (this.downloadStallTimerId !== null) {
      clearTimeout(this.downloadStallTimerId);
      this.downloadStallTimerId = null;
    }
    if (this.snapshot.downloadProgress) {
      this.snapshot = {
        ...this.snapshot,
        downloadProgress: { ...this.snapshot.downloadProgress, progress: 1, percent: 100 },
      };
    }
    this.setBootGatePhase('applying');
    writeJustAppliedVersion(targetVersion);
    const applied = await this.applyPendingUpdate();
    if (isDisposed()) return;
    if (!applied) {
      this.setBootGatePhase('ready');
      return;
    }
    this.applyFallbackTimerId = setTimeout(() => {
      if (!isDisposed() && this.snapshot.bootGatePhase === 'applying') {
        this.setBootGatePhase('ready');
      }
    }, APPLY_RELOAD_FALLBACK_MS);
  }

  async refreshStatus(): Promise<OtaStatusInfo> {
    if (!this.adapter.isNative) return this.snapshot;
    try {
      const rawInfo = await this.adapter.getOtaStatus();
      const info = sanitizeOtaStatus(rawInfo, this.adapter.defaultVersion);
      this.snapshot = { ...this.snapshot, ...info };
      this.notify();
    } catch {
      // Ignore if native shell predates OTA support.
    }
    return this.snapshot;
  }

  async checkForUpdate(force = false, now = Date.now()): Promise<OtaSyncResult> {
    if (!this.adapter.isNative) return { status: 'skipped' };
    if (this.snapshot.checking) return { status: 'busy' };
    if (
      !force &&
      this.snapshot.lastCheckedAt !== null &&
      now - this.snapshot.lastCheckedAt < CHECK_COOLDOWN_MS
    ) {
      return { status: 'skipped' };
    }

    this.snapshot = { ...this.snapshot, checking: true };
    this.notify();
    try {
      const result = await this.adapter.syncOtaBundle();
      this.snapshot = {
        ...this.snapshot,
        checking: false,
        lastCheckedAt: now,
        lastResult: result,
        downloadProgress: result.status === 'downloaded' ? this.snapshot.downloadProgress : null,
      };
      this.notify();
      await this.refreshStatus();
      return result;
    } catch {
      const errResult: OtaSyncResult = { status: 'error', reason: 'sync_failed' };
      this.snapshot = {
        ...this.snapshot,
        checking: false,
        lastCheckedAt: now,
        lastResult: errResult,
        downloadProgress: null,
      };
      this.notify();
      return errResult;
    }
  }

  async applyPendingUpdate(): Promise<boolean> {
    if (!this.adapter.isNative) return false;
    try {
      const res = await this.adapter.applyPendingOtaBundle();
      if (res.applied) {
        this.snapshot = {
          ...this.snapshot,
          activeBundleVersion: sanitizeOtaVersion(res.activeBundleVersion) ?? this.snapshot.activeBundleVersion,
          pendingBundleVersion: null,
        };
        this.notify();
      }
      return Boolean(res.applied);
    } catch {
      return false;
    }
  }
}

export const otaUpdater = new OtaUpdaterService();
