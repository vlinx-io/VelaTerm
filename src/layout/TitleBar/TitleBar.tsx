//! Unified 38px integrated application title bar (Option 1a):
//! - Merges native window chrome on macOS (Overlay traffic-light inset), Windows (titleBarOverlay or custom
//!   caption controls), and Linux (CSD circular buttons, omitted under tiling WMs) while remaining clean in web
//!   browsers.
//! - Left: VelaTerm brand mark, compact version/dev chip, inline bare-Alt AppMenuBar on Windows/Linux, and a single
//!   unified Remote/Mirror status pill (eliminating native-title duplication).
//! - Center: Global Search command pill with shortcut badge, flanked by
//!   native window drag regions.
//! - Right: Desktop remote/connect/screenshot tools, theme segmented toggle, sidebar panel toggles, and
//!   platform window controls where needed.

import { lazy, Suspense, useEffect, useState, type PointerEvent } from "react";
import Icons from "../../components/Icons";
import { Button } from "../../components/ui/button";
import { Kbd } from "../../components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/popover";
import { Separator } from "../../components/ui/separator";
import { effectiveCombo, formatCombo } from "../../hooks/shortcutRegistry";
import { useT } from "../../i18n";
import { sharingNavigate, useSharingLocation } from "../../sharing/navigation";
import { getBackendVersion } from "../../ipc/commands";
import { isShareSurface } from "../../ipc/shareBase";
import { invoke, isTauri } from "../../ipc/transport";
import { recordRequestError } from "../../ipc/reqLog";
import { screenshotShortcutGet, screenshotStart, type ScreenshotShortcutStatus } from "../../ipc/screenshot";
import { formatAccelerator } from "../../screenshot/accelerator";
import { webServerStatus, type WebServerStatus } from "../../ipc/webServer";
import { env, platform } from "../../platform";
import type { ResizeDirection, TitlebarChrome } from "../../platform/types";
import { useTermStore } from "../../store/termStore";
import { runAfterInitialSettings } from "../../store/settingsWatch";
import { navigateTranslation, translationUrl, useTranslationRoute } from "../../translation/navigation";
import { resolveTheme } from "../../theme";
import { namedTheme } from "../../themes";
import { AppMenuBar } from "./AppMenuBar";
import { memoryRouteHidesRightPanel, useMemoryLocation } from "../Memory/navigation";
import { schedulerRouteHidesRightPanel, useSchedulerLocation } from "../Scheduler/navigation";
import { readMobileAppRoute, useMobileAppLocation } from "../MobileApp/navigation";
import { pluginRouteHidesRightPanel } from "../../plugins/host";
import { usePluginLocation } from "../../plugins/navigation";
import { WEB_SERVER_STATUS_EVENT } from "./RemoteAccessPanel";

// The dialogs opened from the title bar load on first use, keeping them out of what the window must load
// before its first paint.
const ShareModal = lazy(() => import("../../components/ShareModal").then((m) => ({ default: m.ShareModal })));
const ConnectRemotePanel = lazy(() => import("./ConnectRemotePanel").then((m) => ({ default: m.ConnectRemotePanel })));
const RemoteAccessPanel = lazy(() => import("./RemoteAccessPanel").then((m) => ({ default: m.RemoteAccessPanel })));
const SettingsModal = lazy(() => import("./SettingsModal").then((m) => ({ default: m.SettingsModal })));

/** Resize edge descriptors for borderless Tauri windows on Windows and Linux. */
const RESIZE_EDGES: readonly { dir: ResizeDirection; className: string }[] = [
  { dir: "North", className: "win-resize-n" },
  { dir: "South", className: "win-resize-s" },
  { dir: "East", className: "win-resize-e" },
  { dir: "West", className: "win-resize-w" },
  { dir: "NorthWest", className: "win-resize-nw" },
  { dir: "NorthEast", className: "win-resize-ne" },
  { dir: "SouthWest", className: "win-resize-sw" },
  { dir: "SouthEast", className: "win-resize-se" },
];

/**
 * Format MM-DD HH:mm:ss for the development badge's latest hot-update time.
 *
 * The date is part of it because a dev instance often stays open past midnight or across days; a bare
 * clock then reads as "just updated" when the last update was actually yesterday. The year is left out
 * as noise at this scale.
 */
function fmtClock(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const date = `${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return `${date} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/**
 * Development-only latest Vite HMR timestamp. It starts at module load and updates after every
 * `vite:afterUpdate`, making it easy to confirm that fresh code reached the client.
 */
function useHotReloadTime(): string {
  const [stamp, setStamp] = useState(() => fmtClock(new Date()));
  useEffect(() => {
    if (!import.meta.hot) return;
    const handler = () => setStamp(fmtClock(new Date()));
    import.meta.hot.on("vite:afterUpdate", handler);
    return () => {
      import.meta.hot?.off?.("vite:afterUpdate", handler);
    };
  }, []);
  return stamp;
}

/** Format the release version badge text, retaining the build timestamp when injected by release scripts. */
export function formatReleaseVersion(appVersion: string, buildTime: string): string {
  return buildTime ? `v${appVersion} · ${buildTime}` : `v${appVersion}`;
}

/**
 * Title bar brand mark. Keeps the shared `/velaterm-*.svg` assets untouched while shifting the
 * inner sail artwork up by 3.25 viewBox units so its vertical bounds (16.75..83.25) sit centered
 * inside the 100x100 tile and optically align with the adjacent VelaTerm label and version chip.
 * Light/dark groups toggle purely via `:root[data-theme="dark"]` CSS without rerendering TitleBar.
 */
function TitleBarLogo() {
  return (
    <svg
      className="logo"
      viewBox="0 0 100 100"
      shapeRendering="geometricPrecision"
      role="img"
      aria-label="VelaTerm"
    >
      <defs>
        <linearGradient id="tb-bg-sail-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(0.98 0.003 255)" />
          <stop offset="1" stopColor="oklch(0.925 0.006 255)" />
        </linearGradient>
        <linearGradient id="tb-gl-sail-light" x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor="oklch(0.72 0.14 252)" />
          <stop offset="1" stopColor="oklch(0.52 0.17 260)" />
        </linearGradient>
        <linearGradient id="tb-glh-sail-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(0.72 0.14 252)" />
          <stop offset="1" stopColor="oklch(0.62 0.16 256)" />
        </linearGradient>
        <linearGradient id="tb-bg-sail-dark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(0.255 0.013 260)" />
          <stop offset="1" stopColor="oklch(0.145 0.008 260)" />
        </linearGradient>
        <linearGradient id="tb-gl-sail-dark" x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor="oklch(0.86 0.15 158)" />
          <stop offset="1" stopColor="oklch(0.66 0.16 158)" />
        </linearGradient>
        <linearGradient id="tb-glh-sail-dark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="oklch(0.86 0.15 158)" />
          <stop offset="1" stopColor="oklch(0.78 0.15 158)" />
        </linearGradient>
      </defs>
      <g className="logo-light">
        <rect x="0" y="0" width="100" height="100" rx="23.5" fill="url(#tb-bg-sail-light)" />
        <rect x="0.6" y="0.6" width="98.8" height="98.8" rx="22.9" fill="none" stroke="oklch(0 0 0 / 0.07)" strokeWidth="1.2" />
        <g transform="translate(0 -3.25)">
          <rect x="29.5" y="20" width="6" height="62" rx="3" fill="oklch(0.58 0.10 256)" />
          <rect x="29.5" y="80" width="25" height="6.5" rx="3.25" fill="url(#tb-glh-sail-light)" />
          <path d="M 40 24 Q 67 30 76 51 Q 65 70 40 74 Z" fill="url(#tb-gl-sail-light)" />
          <path d="M 40 49 Q 58 49 70 53" fill="none" stroke="oklch(1 0 0 / 0.45)" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </g>
      <g className="logo-dark">
        <rect x="0" y="0" width="100" height="100" rx="23.5" fill="url(#tb-bg-sail-dark)" />
        <rect x="0.6" y="0.6" width="98.8" height="98.8" rx="22.9" fill="none" stroke="oklch(1 0 0 / 0.08)" strokeWidth="1.2" />
        <g transform="translate(0 -3.25)">
          <rect x="29.5" y="20" width="6" height="62" rx="3" fill="oklch(0.62 0.10 158)" />
          <rect x="29.5" y="80" width="25" height="6.5" rx="3.25" fill="url(#tb-glh-sail-dark)" />
          <path d="M 40 24 Q 67 30 76 51 Q 65 70 40 74 Z" fill="url(#tb-gl-sail-dark)" />
          <path d="M 40 49 Q 58 49 70 53" fill="none" stroke="oklch(0.16 0.01 260 / 0.35)" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

export function TitleBar() {
  const t = useT();
  const hotReloadTime = useHotReloadTime();
  const theme = useTermStore((s) => s.theme);
  const setTheme = useTermStore((s) => s.setTheme);
  const darkStyle = useTermStore((s) => s.darkStyle);
  const leftCollapsed = useTermStore((s) => s.leftCollapsed);
  const toggleLeft = useTermStore((s) => s.toggleLeft);
  const rightCollapsed = useTermStore((s) => s.rightCollapsed);
  const toggleRight = useTermStore((s) => s.toggleRight);
  const setGlobalSearchOpen = useTermStore((s) => s.setGlobalSearchOpen);
  const shortcutOverrides = useTermStore((s) => s.shortcutOverrides);
  const memoryLocation = useMemoryLocation();
  const schedulerLocation = useSchedulerLocation();
  const pluginLocation = usePluginLocation();
  const mobileAppLocation = useMobileAppLocation();
  const mobileAppOpen = !!readMobileAppRoute(mobileAppLocation);
  const noRightPanel =
    mobileAppOpen ||
    memoryRouteHidesRightPanel(memoryLocation) ||
    schedulerRouteHidesRightPanel(schedulerLocation) ||
    pluginRouteHidesRightPanel(pluginLocation);

  // Integrated window chrome mode, fullscreen/maximize tracking, and bare-Alt menu bar state.
  const [titlebarChrome, setTitlebarChrome] = useState<TitlebarChrome>(() => env.titlebarChrome);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const [menuBarOpen, setMenuBarOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    void platform.window
      .resolveTitlebarChrome()
      .then((mode) => {
        if (alive) setTitlebarChrome(mode);
      })
      .catch(() => {});
    let unlistenFs: (() => void) | undefined;
    let unlistenMax: (() => void) | undefined;
    void platform.window.onFullscreenChanged((fs) => {
      if (alive) setIsFullscreen(fs);
    }).then((fn) => {
      if (alive) unlistenFs = fn;
      else fn();
    });
    void platform.window.onMaximizedChanged((max) => {
      if (alive) setIsMaximized(max);
    }).then((fn) => {
      if (alive) unlistenMax = fn;
      else fn();
    });
    return () => {
      alive = false;
      unlistenFs?.();
      unlistenMax?.();
    };
  }, []);

  // Mirror mode is switched on the host only. Without a marker, a followed client sees its tabs and
  // splits rearrange with no visible cause; the pill names where those changes come from.
  const mirrorEnabled = useTermStore((s) => s.mirrorEnabled);
  // The host needs the same warning when attached clients can rearrange its layout.
  const remoteClients = useTermStore((s) => s.remoteClients);
  const remoteClientList = useTermStore((s) => s.remoteClientList);
  const [clientsOpen, setClientsOpen] = useState(false);
  const [remotePopoverOpen, setRemotePopoverOpen] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);

  useEffect(() => {
    if (remoteClients === 0) setClientsOpen(false);
  }, [remoteClients]);

  // Store-level settings visibility is shared by the gear and the macOS native Settings menu.
  const settingsOpen = useTermStore((s) => s.settingsOpen);
  const setSettingsOpen = useTermStore((s) => s.setSettingsOpen);
  const translationRoute = useTranslationRoute();
  const settingsRoute = translationRoute.get("settings");
  const translationSessionId = translationRoute.get("translationSession");
  const routeSessions = useTermStore((s) => s.sessions);
  const translationDormant = useTermStore((s) =>
    translationSessionId ? !!s.dormantSessions[translationSessionId] : false,
  );
  useEffect(() => {
    if (
      translationSessionId &&
      routeSessions.some((session) => session.id === translationSessionId && session.engine === "chat") &&
      (useTermStore.getState().activeSessionId !== translationSessionId || translationDormant)
    ) {
      useTermStore.getState().openSession(translationSessionId);
    }
  }, [translationSessionId, routeSessions, translationDormant]);
  useEffect(() => {
    setSettingsOpen(!!settingsRoute);
  }, [settingsRoute, setSettingsOpen]);
  const closeSettings = () => {
    setSettingsOpen(false);
    navigateTranslation(
      translationUrl({
        settings: null,
        settingsSection: null,
        settingsTranslation: null,
        settingsPlugins: null,
        translationService: null,
      }),
    );
  };
  // Share-dialog visibility is shared by the activity-bar action and macOS native Share menu; the dialog mounts here.
  const shareOpen = useTermStore((s) => s.shareOpen);
  const setShareOpen = useTermStore((s) => s.setShareOpen);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const connectOpen = new URLSearchParams(useSharingLocation()).has("connect");
  const setConnectOpen = (open: boolean | ((value: boolean) => boolean)) => {
    const visible = typeof open === "function" ? open(connectOpen) : open;
    const url = new URL(location.href);
    if (visible) url.searchParams.set("connect", env.isElectron ? "remote" : "ssh");
    else url.searchParams.delete("connect");
    sharingNavigate(url.href);
  };
  // Show the hidden remote-database reuse checkbox only when the remote-connect button is opened with
  // Option/Alt. Normal opening always uses an independent database; each click decides afresh.
  const [connectSharedDb, setConnectSharedDb] = useState(false);
  // Remote-access service state lights the globe.
  const [remoteRunning, setRemoteRunning] = useState(false);
  const [remotePort, setRemotePort] = useState<number | null>(null);
  const [screenshotStatus, setScreenshotStatus] = useState<ScreenshotShortcutStatus | null>(null);
  // Frontend/backend versions for the mismatch banner; null when equal or not yet checked.
  const [versionMismatch, setVersionMismatch] = useState<{
    frontend: string;
    backend: string;
  } | null>(null);
  const resolved = resolveTheme(theme);
  const darkThemeLabel = namedTheme("dark", darkStyle)?.label ?? t("titlebar.themeClassicDark");

  useEffect(() => {
    let alive = true;
    getBackendVersion()
      .then((backend) => {
        if (!alive) return;
        const frontend = __APP_VERSION__;
        if (backend !== frontend) {
          console.error(
            `[version mismatch] frontend v${frontend} != backend v${backend}: the two builds have drifted apart. Rebuild, or deploy both together.`,
          );
          setVersionMismatch({ frontend, backend });
        }
      })
      .catch(() => {
        // Old backends or connection failures cannot provide a version; do not block or show a false mismatch.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    // Tauri and Electron desktop expose remote access; browser clients are already remote and skip this.
    if (!isTauri && !env.isElectron) return;
    let alive = true;
    webServerStatus()
      .then((s) => {
        if (!alive) return;
        setRemoteRunning(s.running);
        setRemotePort(s.port);
      })
      .catch(() => {});
    const onStatus = (event: Event) => {
      const detail = (event as CustomEvent<WebServerStatus | null>).detail;
      setRemoteRunning(detail?.running ?? false);
      setRemotePort(detail?.port ?? null);
    };
    window.addEventListener(WEB_SERVER_STATUS_EVENT, onStatus);
    return () => {
      alive = false;
      window.removeEventListener(WEB_SERVER_STATUS_EVENT, onStatus);
    };
  }, []);

  useEffect(() => {
    if (!env.isTauri) return;
    let alive = true;
    const refresh = () => {
      void screenshotShortcutGet()
        .then((status) => {
          if (alive) setScreenshotStatus(status);
        })
        .catch(() => {});
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
    };
  }, [settingsOpen]);

  const syncRemoteStatus = (s: WebServerStatus | null) => {
    setRemoteRunning(s?.running ?? false);
    setRemotePort(s?.port ?? null);
  };

  const remoteInfo = (window as unknown as { __VLX_REMOTE__?: { address: string } }).__VLX_REMOTE__;
  const searchShortcut = formatCombo(effectiveCombo("globalSearch", shortcutOverrides));
  const showDesktopActions = isTauri || env.isElectron || !!screenshotStatus?.supported;
  const showCustomWindowControls =
    !isFullscreen && (titlebarChrome === "windows-custom" || titlebarChrome === "linux-csd");
  const showBorderlessResizeHandles =
    showCustomWindowControls && !isMaximized && (env.isTauri || env.isRemoteWindow);

  const isDevBuild = typeof __DEV_BUILD__ !== "undefined" && __DEV_BUILD__;
  const buildTime = typeof __BUILD_TIME__ !== "undefined" ? __BUILD_TIME__ : "";
  const appVersion = typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "0.0.0";
  const fullVersionTitle = env.isDev || isDevBuild
    ? import.meta.hot
      ? t("titlebar.hotReloadedAt", hotReloadTime)
      : isDevBuild && buildTime
        ? t("titlebar.builtAt", buildTime)
        : "dev"
    : buildTime
      ? `v${appVersion} · ${t("titlebar.builtAt", buildTime)}`
      : `v${appVersion}`;

  const dragRegionAttr = titlebarChrome !== "none" ? "" : undefined;

  const onDragDoubleClick = () => {
    // Tauri's built-in drag-region script already toggles maximize on double-click via
    // `plugin:window|internal_toggle_maximize`; calling toggleMaximize() again would toggle twice.
    // macOS and Windows Electron handle title-bar double-click natively; non-Tauri borderless
    // Linux/custom shells fall back to an explicit maximize toggle here.
    if (env.isTauri || env.isRemoteWindow) return;
    if (titlebarChrome === "windows-custom" || titlebarChrome === "linux-csd" || titlebarChrome === "linux-tiling") {
      void platform.window.toggleMaximize();
    }
  };

  const onResizePointerDown = (dir: ResizeDirection) => (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    void platform.window.startResizeDragging(dir);
  };

  const copyRemoteAddress = () => {
    if (!remoteInfo?.address) return;
    void platform.clipboard.writeText(remoteInfo.address).then(() => {
      setAddressCopied(true);
      window.setTimeout(() => setAddressCopied(false), 1500);
    }).catch(() => {});
  };

  return (
    <>
      <div
        className="titlebar"
        data-chrome={titlebarChrome}
        data-fullscreen={isFullscreen ? "1" : "0"}
        data-menu-open={menuBarOpen ? "1" : "0"}
        data-tauri-drag-region={dragRegionAttr}
      >
        <div className="tb-start" data-tauri-drag-region={dragRegionAttr}>
          <div className="tb-left" data-tauri-drag-region={dragRegionAttr}>
            <div className="brand" title={`VelaTerm · ${fullVersionTitle}`}>
              <TitleBarLogo />
              <span className="v tb-hide-on-menu">VelaTerm</span>
            </div>

            {env.isDev || isDevBuild ? (
              <span className="tb-ver tb-ver-dev tb-hide-on-menu" title={fullVersionTitle}>
                {import.meta.hot
                  ? `dev · ${hotReloadTime}`
                  : isDevBuild && buildTime
                    ? `dev · ${buildTime}`
                    : "dev"}
              </span>
            ) : !remoteInfo ? (
              <span className="tb-ver tb-hide-on-menu" title={fullVersionTitle}>
                {formatReleaseVersion(appVersion, buildTime)}
              </span>
            ) : null}

            {/* Windows/Linux have no native menu bar; this one appears on a bare Alt press. */}
            <AppMenuBar onVisibleChange={setMenuBarOpen} />

            {/* Unified remote / mirror host pill (replaces duplicate native title + dual badge stack). */}
            {remoteInfo && (
              <span className="tb-popover-anchor tb-hide-on-menu">
                <Popover open={remotePopoverOpen} onOpenChange={setRemotePopoverOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="tb-host remote"
                      title={
                        mirrorEnabled
                          ? `${remoteInfo.address} · ${t("titlebar.mirroredHint")}`
                          : `${t("titlebar.remoteConnectionTitle")} · ${remoteInfo.address}`
                      }
                    >
                      <span className="tb-host-dot" aria-hidden="true" />
                      <span className="tb-host-addr">{remoteInfo.address}</span>
                      {mirrorEnabled && (
                        <span className="tb-host-sub">⤢ {t("titlebar.mirrored")}</span>
                      )}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={6}
                    collisionPadding={8}
                    role="dialog"
                    aria-label={t("titlebar.remoteConnectionTitle")}
                    className="tb-popover w-auto min-w-[230px]"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                  >
                    <div className="tb-popover-title">{t("titlebar.remoteConnectionTitle")}</div>
                    <div className="tb-popover-kv">
                      <span>{t("titlebar.remoteHostLabel")}</span>
                      <b className="tb-popover-mono">{remoteInfo.address}</b>
                    </div>
                    <div className="tb-popover-kv">
                      <span>{t("titlebar.remoteBuildLabel")}</span>
                      <b className="tb-popover-mono">
                        {formatReleaseVersion(appVersion, buildTime)}
                      </b>
                    </div>
                    <div className="tb-popover-kv">
                      <span>{t("titlebar.remoteMirrorLabel")}</span>
                      <b className={mirrorEnabled ? "tb-popover-accent" : undefined}>
                        {mirrorEnabled ? t("titlebar.remoteMirrorOn") : t("titlebar.remoteMirrorOff")}
                      </b>
                    </div>
                    <Separator />
                    <Button type="button" variant="outline" size="sm" className="w-full" onClick={copyRemoteAddress}>
                      <Icons.copy size={12} />
                      <span>{addressCopied ? t("titlebar.addressCopied") : t("titlebar.copyAddress")}</span>
                    </Button>
                  </PopoverContent>
                </Popover>
              </span>
            )}

            {mirrorEnabled && (isTauri || env.isElectron) && remoteClients > 0 && (
              <span className="tb-popover-anchor tb-hide-on-menu">
                <Popover open={clientsOpen} onOpenChange={setClientsOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="tb-host host-mirror"
                      title={t("titlebar.mirroredByHint", remoteClients)}
                    >
                      <span className="tb-host-dot" aria-hidden="true" />
                      <span className="tb-host-addr">⤢ {t("titlebar.mirroredBy", remoteClients)}</span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    sideOffset={6}
                    collisionPadding={8}
                    role="dialog"
                    aria-label={t("titlebar.clientsTitle")}
                    className="tb-popover w-auto min-w-[220px]"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                  >
                    <div className="tb-popover-title">{t("titlebar.clientsTitle")}</div>
                    {remoteClientList.length === 0 ? (
                      <div className="tb-popover-empty">
                        {t("titlebar.mirroredByHint", remoteClients)}
                      </div>
                    ) : (
                      remoteClientList.map((c) => (
                        <div key={c.source} className="tb-client-item">
                          <div className="tb-client-name">{c.name || t("titlebar.clientUnnamed")}</div>
                          <div className="tb-client-meta">
                            {c.ip} · {t("titlebar.clientSince", new Date(c.since * 1000).toLocaleTimeString())}
                          </div>
                        </div>
                      ))
                    )}
                  </PopoverContent>
                </Popover>
              </span>
            )}

            {mirrorEnabled && !(isTauri || env.isElectron) && !remoteInfo && (
              <span className="tb-host remote tb-hide-on-menu" title={t("titlebar.mirroredHint")}>
                <span className="tb-host-dot" aria-hidden="true" />
                <span className="tb-host-addr">⤢ {t("titlebar.mirrored")}</span>
              </span>
            )}

            {versionMismatch && (
              <span
                className="tb-host mismatch tb-hide-on-menu"
                title={t("titlebar.versionMismatch", versionMismatch.frontend, versionMismatch.backend)}
              >
                <span className="tb-host-addr">
                  ⚠ v{versionMismatch.frontend} ≠ v{versionMismatch.backend}
                </span>
              </span>
            )}
          </div>

          <div className="tb-drag" data-tauri-drag-region={dragRegionAttr} onDoubleClick={onDragDoubleClick} />
        </div>

        {/* Centered Global Search command pill with shortcut hint. */}
        <div className="tb-center" data-tauri-drag-region={dragRegionAttr}>
          {!isShareSurface && (
            <button
              type="button"
              className="tb-cmd"
              title={t("titlebar.searchTitle", searchShortcut)}
              aria-label={t("titlebar.searchPlaceholder")}
              onClick={() => setGlobalSearchOpen(true)}
            >
              <span className="tb-cmd-icon" aria-hidden="true">
                <Icons.search size={16} />
              </span>
              <span className="tb-cmd-text">{t("titlebar.searchPlaceholder")}</span>
              <Kbd className="tb-cmd-kbd">{searchShortcut}</Kbd>
            </button>
          )}
        </div>

        <div className="tb-end" data-tauri-drag-region={dragRegionAttr}>
          <div className="tb-drag" data-tauri-drag-region={dragRegionAttr} onDoubleClick={onDragDoubleClick} />

          <div className="tb-right">
            {/* Remote access appears in Tauri/Electron desktop, whose sidecars can start a LAN instance. */}
            {(isTauri || env.isElectron) && (
              <button
                type="button"
                className={`tb-btn${remoteRunning ? " remote-on" : ""}`}
                title={
                  remoteRunning
                    ? `${t("titlebar.remoteAccess")} · ${t("remote.running", remotePort ?? 0)}`
                    : t("titlebar.remoteAccess")
                }
                onClick={() => setRemoteOpen((o) => !o)}
              >
                <Icons.globe size={17} />
              </button>
            )}

            {/* Native clients open account Remote in a separate window. */}
            {(isTauri || env.isElectron) && (
              <a
                className="tb-btn"
                title={t("titlebar.connectRemote")}
                href={(() => {
                  const url = new URL(location.href);
                  if (connectOpen) url.searchParams.delete("connect");
                  else url.searchParams.set("connect", env.isElectron ? "remote" : "ssh");
                  return url.href;
                })()}
                onClick={(e) => {
                  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  // Option/Alt-click reveals the hidden remote desktop database reuse option.
                  if (!connectOpen) setConnectSharedDb(e.altKey);
                  setConnectOpen((o) => !o);
                }}
              >
                <Icons.connect size={17} />
              </a>
            )}

            {/* DevTools appears only in desktop development builds. */}
            {import.meta.env.DEV && isTauri && (
              <button
                type="button"
                className="tb-btn"
                title="DevTools"
                onClick={() => {
                  void invoke("open_devtools").catch(() => {});
                }}
              >
                <Icons.code size={17} />
              </button>
            )}

            {screenshotStatus?.supported && (
              <button
                type="button"
                className="tb-btn"
                title={
                  screenshotStatus.shortcut && !screenshotStatus.error
                    ? `${t("settings.scScreenshot")} (${formatAccelerator(screenshotStatus.shortcut)})`
                    : t("settings.scScreenshot")
                }
                aria-label={t("settings.scScreenshot")}
                onClick={() => {
                  void screenshotStart().catch((error) => recordRequestError("screenshot_start", error));
                }}
              >
                <Icons.scissors size={17} />
              </button>
            )}

            {showDesktopActions && <span className="tb-div" aria-hidden="true" />}

            <div className="tb-seg">
              <button
                type="button"
                className={theme === "system" ? "on" : ""}
                aria-pressed={theme === "system"}
                title={t(
                  "titlebar.themeSystem",
                  resolved === "dark" ? darkThemeLabel : t("titlebar.themeLight"),
                )}
                onClick={() => runAfterInitialSettings(() => setTheme("system"))}
              >
                <Icons.monitor size={16} />
              </button>
              <button
                type="button"
                className={theme === "dark" ? "on" : ""}
                aria-pressed={theme === "dark"}
                title={darkThemeLabel}
                aria-label={darkThemeLabel}
                onClick={() => runAfterInitialSettings(() => setTheme("dark"))}
              >
                <Icons.moon size={16} fill />
              </button>
              <button
                type="button"
                className={theme === "light" ? "on" : ""}
                aria-pressed={theme === "light"}
                title={t("titlebar.themeLight")}
                onClick={() => runAfterInitialSettings(() => setTheme("light"))}
              >
                <Icons.sun size={16} />
              </button>
            </div>

            {/* VS Code-style panel toggles sit beside the window controls and fill their active side. */}
            <div className="tb-pair">
              <button
                type="button"
                className="tb-btn"
                title={leftCollapsed ? t("titlebar.showLeft") : t("titlebar.hideLeft")}
                disabled={mobileAppOpen}
                onClick={toggleLeft}
              >
                {leftCollapsed ? <Icons.panelLeft size={17} /> : <Icons.panelLeftFill size={17} />}
              </button>

              <button
                type="button"
                className="tb-btn"
                title={rightCollapsed || noRightPanel ? t("titlebar.showRight") : t("titlebar.hideRight")}
                disabled={noRightPanel}
                onClick={toggleRight}
              >
                {rightCollapsed || noRightPanel ? <Icons.panel size={17} /> : <Icons.panelFill size={17} />}
              </button>
            </div>
          </div>

          {/* Custom window caption buttons for borderless Windows Tauri and Linux CSD desktop windows. */}
          {showCustomWindowControls && (
            <>
              <span className="tb-div tb-win-div" aria-hidden="true" />
              <div
                className={`tb-win-controls ${titlebarChrome === "linux-csd" ? "tb-win-linux" : "tb-win-windows"}`}
                role="group"
                aria-label="Window controls"
              >
                <button
                  type="button"
                  className="tb-win-btn"
                  title={t("titlebar.winMinimize")}
                  aria-label={t("titlebar.winMinimize")}
                  onClick={() => void platform.window.minimize()}
                >
                  {titlebarChrome === "linux-csd" ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <path d="M1.5 5.5h7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                    </svg>
                  ) : (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <path d="M0.5 5.5h9" stroke="currentColor" strokeWidth="1" />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  className="tb-win-btn"
                  title={isMaximized ? t("titlebar.winRestore") : t("titlebar.winMaximize")}
                  aria-label={isMaximized ? t("titlebar.winRestore") : t("titlebar.winMaximize")}
                  onClick={() => void platform.window.toggleMaximize()}
                >
                  {isMaximized ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <path
                        d="M2.5 2.5V1.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-1"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={titlebarChrome === "linux-csd" ? "1.1" : "1"}
                      />
                      <rect
                        x="0.5"
                        y="2.5"
                        width="7"
                        height="7"
                        rx="1"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={titlebarChrome === "linux-csd" ? "1.1" : "1"}
                      />
                    </svg>
                  ) : titlebarChrome === "linux-csd" ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <rect
                        x="1.5"
                        y="1.5"
                        width="7"
                        height="7"
                        rx="1.2"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.15"
                      />
                    </svg>
                  ) : (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <rect
                        x="0.5"
                        y="0.5"
                        width="9"
                        height="9"
                        rx="1"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1"
                      />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  className="tb-win-btn close"
                  title={t("titlebar.winClose")}
                  aria-label={t("titlebar.winClose")}
                  onClick={() => void platform.window.close()}
                >
                  {titlebarChrome === "linux-csd" ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <path
                        d="M2 2l6 6M8 2l-6 6"
                        stroke="currentColor"
                        strokeWidth="1.25"
                        strokeLinecap="round"
                      />
                    </svg>
                  ) : (
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                      <path
                        d="M0.75 0.75l8.5 8.5M9.25 0.75l-8.5 8.5"
                        stroke="currentColor"
                        strokeWidth="1.1"
                      />
                    </svg>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <Suspense fallback={null}>
        {settingsOpen && <SettingsModal onClose={closeSettings} />}
        {shareOpen && <ShareModal onClose={() => setShareOpen(false)} />}
        {remoteOpen && (
          <RemoteAccessPanel onClose={() => setRemoteOpen(false)} onStatusChange={syncRemoteStatus} />
        )}
        {connectOpen && (
          <ConnectRemotePanel onClose={() => setConnectOpen(false)} showSharedDb={connectSharedDb} />
        )}
      </Suspense>

      {/* Invisible 5px edge/corner resize strips for borderless Tauri windows on Windows and Linux. */}
      {showBorderlessResizeHandles && (
        <div className="win-resize-edges" aria-hidden="true">
          {RESIZE_EDGES.map(({ dir, className }) => (
            <div key={dir} className={className} onPointerDown={onResizePointerDown(dir)} />
          ))}
        </div>
      )}
    </>
  );
}
