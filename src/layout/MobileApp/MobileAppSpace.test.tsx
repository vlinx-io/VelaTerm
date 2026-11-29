// @vitest-environment jsdom
//! Component tests for MobileAppSpace: overview hero, live/sample phone preview, setup wizard, and hide action.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { openExternal } = vi.hoisted(() => ({
  openExternal: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../ipc/transport", async (original) => ({
  ...(await original<typeof import("../../ipc/transport")>()),
  isTauri: true,
  invoke: vi.fn().mockResolvedValue({ linked: false }),
  listen: vi.fn().mockResolvedValue(() => {}),
}));
vi.mock("../../ipc/webServer", () => ({
  webServerStatus: vi.fn().mockResolvedValue({ running: false, port: null }),
  networkInterfacesList: vi.fn().mockResolvedValue([]),
  webDevicesList: vi.fn().mockResolvedValue([]),
  webPairingCreate: vi.fn(),
  webServerStart: vi.fn(),
  webServerStop: vi.fn(),
  webServerSetListen: vi.fn(),
  webDeviceRevoke: vi.fn(),
}));
vi.mock("../../ipc/settingsSync", () => ({
  pushSetting: vi.fn(),
  flushNow: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../../platform", () => ({
  env: { isElectron: false, isTauri: true, isBrowser: false },
  platform: {
    opener: { openExternal },
  },
}));

import { setLang } from "../../i18n";
import { saveServerRegion, SERVER_REGION_KEY } from "../../ipc/serverRegion";
import { loadSettings, SETTINGS_KEY } from "../../store/settings";
import { useTermStore } from "../../store/termStore";
import { SYSTEM_PROJECTS } from "../LeftSidebar/systemCollections";
import { mobileAppNavigate, mobileAppUrl } from "./navigation";
import { MobileAppSpace } from "./MobileAppSpace";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  localStorage.removeItem(SETTINGS_KEY);
  localStorage.removeItem(SERVER_REGION_KEY);
  setLang("en");
  openExternal.mockClear();
  window.history.replaceState(null, "", mobileAppUrl("overview"));
  useTermStore.setState({
    ...loadSettings(),
    projects: [
      { id: SYSTEM_PROJECTS, name: "Projects", rootPath: "", collapsed: false, collectionId: null },
      { id: "proj-1", name: "velaterm", rootPath: "/tmp/velaterm", collapsed: false, collectionId: SYSTEM_PROJECTS },
    ] as never,
    sessions: [],
    ephemeralSessions: {},
    runtimes: {},
    notifications: {},
    openSession: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem(SETTINGS_KEY);
  localStorage.removeItem(SERVER_REGION_KEY);
  window.history.replaceState(null, "", "/");
});

describe("MobileAppSpace", () => {
  it("renders the overview hero with sample preview when no live sessions exist", () => {
    render(<MobileAppSpace />);
    expect(screen.getByText("Your sessions, in your pocket.")).toBeTruthy();
    expect(screen.getByText("Preview")).toBeTruthy();
    expect(screen.getByText("feat/mobile-space")).toBeTruthy();
    expect(screen.getByText("api/auth-refresh")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Attention" }));
    expect(screen.queryByText("feat/mobile-space")).toBeNull();
    expect(screen.getByText("api/auth-refresh")).toBeTruthy();
  });

  it("renders live workspace sessions in the phone preview and opens them on click", () => {
    const openSession = vi.fn();
    useTermStore.setState({
      sessions: [
        {
          id: "sess-1",
          projectId: "proj-1",
          groupId: null,
          parentSessionId: null,
          name: "fix/sidebar-mobile",
          kind: "antigravity",
          engine: "chat",
          archivedAt: null,
        } as never,
      ],
      runtimes: {
        "sess-1": { status: "running", agentState: "working" } as never,
      },
      openSession,
    });

    render(<MobileAppSpace />);
    expect(screen.queryByText("Preview")).toBeNull();
    const row = screen.getByRole("button", { name: /fix\/sidebar-mobile/ });
    fireEvent.click(row);
    expect(openSession).toHaveBeenCalledWith("sess-1");
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBeNull();
  });

  it("transitions to setup wizard, switches connection methods, and respects server region", async () => {
    saveServerRegion("cn");
    render(<MobileAppSpace />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Get started/ }));
    });

    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBe("setup");
    expect(screen.getByText("https://velaterm.cn/download")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Open download page/ }));
    expect(openExternal).toHaveBeenCalledWith("https://velaterm.cn/download");

    fireEvent.click(screen.getByRole("tab", { name: "SSH" }));
    expect(new URL(window.location.href).searchParams.get("mobileMethod")).toBe("ssh");
    expect(screen.getByText("Connect over SSH")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBe("overview");
  });

  it("hides the rail icon and closes on Hide from sidebar or Escape", () => {
    render(<MobileAppSpace />);
    fireEvent.click(screen.getByRole("button", { name: "Hide from sidebar" }));

    expect(useTermStore.getState().showMobileRail).toBe(false);
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBeNull();

    act(() => {
      mobileAppNavigate(mobileAppUrl("overview"));
    });
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBe("overview");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBeNull();
  });
});
