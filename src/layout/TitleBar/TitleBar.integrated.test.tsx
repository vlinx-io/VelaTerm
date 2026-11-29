// @vitest-environment jsdom
//! Coverage for the Option 1a integrated TitleBar across macOS, Windows, Linux (CSD & tiling), and Web:
//! platform safe insets, fullscreen/maximize reactions, custom caption buttons, unified Remote/Mirror pill,
//! centered Global Search command pill, and bare-Alt menu bar collision guard.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setLang } from "../../i18n";
import type { TitlebarChrome } from "../../platform/types";
import { useTermStore } from "../../store/termStore";

const mocks = vi.hoisted(() => {
  const listeners: {
    fullscreen?: (fs: boolean) => void;
    maximized?: (max: boolean) => void;
  } = {};
  return {
    listeners,
    chromeMode: "macos" as TitlebarChrome,
    isTauri: true,
    isMac: true,
    minimize: vi.fn().mockResolvedValue(undefined),
    toggleMaximize: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    startResizeDragging: vi.fn().mockResolvedValue(undefined),
    writeText: vi.fn().mockResolvedValue(undefined),
  };
});

vi.mock("../../platform", () => ({
  get env() {
    return {
      kind: mocks.isTauri ? "tauri" : "browser",
      isTauri: mocks.isTauri,
      isElectron: false,
      isBrowser: !mocks.isTauri,
      isRemoteWindow: false,
      hasNativeHost: mocks.isTauri,
      isDev: false,
      isMac: mocks.isMac,
      isWindows: !mocks.isMac && mocks.chromeMode.startsWith("windows"),
      isLinux: !mocks.isMac && mocks.chromeMode.startsWith("linux"),
      titlebarChrome: mocks.chromeMode,
    };
  },
  platform: {
    clipboard: { writeText: (...args: unknown[]) => mocks.writeText(...args) },
    opener: { openExternal: vi.fn().mockResolvedValue(undefined) },
    window: {
      resolveTitlebarChrome: () => Promise.resolve(mocks.chromeMode),
      minimize: () => mocks.minimize(),
      toggleMaximize: () => mocks.toggleMaximize(),
      close: () => mocks.close(),
      isMaximized: () => Promise.resolve(false),
      isFullscreen: () => Promise.resolve(false),
      startDragging: () => Promise.resolve(),
      startResizeDragging: (dir: string) => mocks.startResizeDragging(dir),
      onFullscreenChanged: (cb: (fs: boolean) => void) => {
        mocks.listeners.fullscreen = cb;
        return Promise.resolve(() => {});
      },
      onMaximizedChanged: (cb: (max: boolean) => void) => {
        mocks.listeners.maximized = cb;
        return Promise.resolve(() => {});
      },
    },
  },
}));

vi.mock("../../ipc/commands", () => ({
  getBackendVersion: vi.fn().mockResolvedValue(__APP_VERSION__),
}));
vi.mock("../../ipc/webServer", () => ({
  webServerStatus: vi.fn().mockResolvedValue({ running: false, port: null }),
}));
vi.mock("../../ipc/screenshot", () => ({
  screenshotShortcutGet: vi.fn().mockResolvedValue(null),
  screenshotStart: vi.fn(),
}));
vi.mock("../../plugins/host", () => ({
  pluginRouteHidesRightPanel: () => false,
}));

import { formatReleaseVersion, TitleBar } from "./TitleBar";

describe("Integrated TitleBar (Option 1a)", () => {
  beforeEach(() => {
    setLang("en");
    mocks.chromeMode = "macos";
    mocks.isTauri = true;
    mocks.isMac = true;
    mocks.listeners.fullscreen = undefined;
    mocks.listeners.maximized = undefined;
    delete (window as unknown as { __VLX_REMOTE__?: unknown }).__VLX_REMOTE__;
    window.history.replaceState(null, "", "/");
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }),
    });
    useTermStore.setState({
      globalSearchOpen: false,
      notifications: {},
      pendingSpawns: [],
      mirrorEnabled: false,
      remoteClients: 0,
      remoteClientList: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    delete (window as unknown as { __VLX_REMOTE__?: unknown }).__VLX_REMOTE__;
  });

  it("sets macOS overlay attributes, collapses inset in fullscreen, and opens Global Search without a pending badge", async () => {
    useTermStore.setState({
      notifications: { s1: 1, s2: 1 },
      pendingSpawns: [],
    });

    const { container } = render(<TitleBar />);
    await act(async () => {});

    const bar = container.querySelector(".titlebar") as HTMLElement;
    expect(bar.dataset.chrome).toBe("macos");
    expect(bar.dataset.fullscreen).toBe("0");
    expect(container.querySelector(".brand .v")?.textContent).toBe("VelaTerm");
    expect(container.querySelector(".tb-ver")?.textContent).toBe(
      formatReleaseVersion(__APP_VERSION__, __BUILD_TIME__),
    );
    // macOS uses native traffic lights, so custom caption buttons must not render.
    expect(container.querySelector(".tb-win-controls")).toBeNull();

    // Global Search pill omits pending count badges and opens Global Search on click.
    const cmdBtn = screen.getByRole("button", { name: "Search sessions, content & knowledge…" });
    expect(cmdBtn.querySelector(".tb-cmd-pending")).toBeNull();
    expect(cmdBtn.textContent).not.toContain("2");
    expect(cmdBtn.getAttribute("title")).not.toContain("pending");
    fireEvent.click(cmdBtn);
    expect(useTermStore.getState().globalSearchOpen).toBe(true);

    // Entering native fullscreen drops the left traffic-light inset via data-fullscreen.
    act(() => mocks.listeners.fullscreen?.(true));
    expect(bar.dataset.fullscreen).toBe("1");
  });

  it("renders Windows caption buttons, wires minimize/maximize/close, and toggles menu-open on bare Alt", async () => {
    mocks.chromeMode = "windows-custom";
    mocks.isMac = false;

    const { container } = render(<TitleBar />);
    await act(async () => {});

    const bar = container.querySelector(".titlebar") as HTMLElement;
    expect(bar.dataset.chrome).toBe("windows-custom");
    // Symmetric 3-column grid slots keep the command search pill centered regardless of right-side caption buttons.
    expect(Array.from(bar.children).map((el) => el.className)).toEqual([
      "tb-start",
      "tb-center",
      "tb-end",
    ]);
    expect(bar.querySelector(".tb-center > .tb-cmd")).not.toBeNull();
    expect(bar.querySelector(".tb-end > .tb-win-div")).not.toBeNull();
    expect(bar.querySelector(".tb-end > .tb-win-controls.tb-win-windows")).not.toBeNull();
    // Borderless resize strips mount when not maximized.
    expect(container.querySelector(".win-resize-edges")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Minimize" }));
    expect(mocks.minimize).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Maximize" }));
    expect(mocks.toggleMaximize).toHaveBeenCalledTimes(1);

    // Maximizing swaps button label to Restore and removes resize edge handles.
    act(() => mocks.listeners.maximized?.(true));
    expect(screen.getByRole("button", { name: "Restore" })).toBeTruthy();
    expect(container.querySelector(".win-resize-edges")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(mocks.close).toHaveBeenCalledTimes(1);

    // Bare Alt toggles inline AppMenuBar and marks data-menu-open="1" to hide competing left items.
    fireEvent.keyDown(window, { key: "Alt" });
    fireEvent.keyUp(window, { key: "Alt" });
    expect(bar.dataset.menuOpen).toBe("1");
    expect(screen.getByText("File")).toBeTruthy();
  });

  it("renders circular CSD buttons on standard Linux and hides them under tiling WMs", async () => {
    mocks.chromeMode = "linux-csd";
    mocks.isMac = false;

    const { container, unmount } = render(<TitleBar />);
    await act(async () => {});
    expect(container.querySelector(".tb-end > .tb-win-div")).not.toBeNull();
    expect(container.querySelector(".tb-end > .tb-win-controls.tb-win-linux")).not.toBeNull();
    unmount();

    mocks.chromeMode = "linux-tiling";
    const tiling = render(<TitleBar />);
    await act(async () => {});
    expect(tiling.container.querySelector(".tb-win-div")).toBeNull();
    expect(tiling.container.querySelector(".tb-win-controls")).toBeNull();
  });

  it("unifies remote host and mirrored state into one interactive pill with copyable address", async () => {
    (window as unknown as { __VLX_REMOTE__?: { address: string } }).__VLX_REMOTE__ = {
      address: "vlinx@10.10.10.66",
    };
    useTermStore.setState({ mirrorEnabled: true });

    render(<TitleBar />);
    await act(async () => {});

    const hostBtn = screen.getByRole("button", { name: /vlinx@10\.10\.10\.66/ });
    expect(hostBtn.textContent).toContain("Mirrored");
    fireEvent.click(hostBtn);

    expect(screen.getByRole("dialog", { name: "Remote connection" })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy address" }));
    });
    expect(mocks.writeText).toHaveBeenCalledWith("vlinx@10.10.10.66");
  });

  it("retains the build timestamp in the release version badge when present", () => {
    expect(formatReleaseVersion("0.3.7", "20261129-1334")).toBe("v0.3.7 · 20261129-1334");
    expect(formatReleaseVersion("0.3.7", "")).toBe("v0.3.7");
  });

  it("omits Tauri drag-region attributes when titlebar chrome is none and avoids double-toggling maximize in Tauri", async () => {
    mocks.chromeMode = "none";
    mocks.isTauri = false;
    mocks.isMac = false;

    const { container, unmount } = render(<TitleBar />);
    await act(async () => {});

    const bar = container.querySelector(".titlebar") as HTMLElement;
    expect(bar.hasAttribute("data-tauri-drag-region")).toBe(false);
    for (const drag of container.querySelectorAll(".tb-drag")) {
      expect(drag.hasAttribute("data-tauri-drag-region")).toBe(false);
    }
    unmount();

    // Tauri's native drag-region script already invokes internal_toggle_maximize on double-click,
    // so React's onDoubleClick must not call platform.window.toggleMaximize() a second time.
    mocks.chromeMode = "windows-custom";
    mocks.isTauri = true;
    const tauriWin = render(<TitleBar />);
    await act(async () => {});

    const drag = tauriWin.container.querySelector(".tb-drag") as HTMLElement;
    expect(drag.hasAttribute("data-tauri-drag-region")).toBe(true);
    fireEvent.doubleClick(drag);
    expect(mocks.toggleMaximize).not.toHaveBeenCalled();
  });
});
