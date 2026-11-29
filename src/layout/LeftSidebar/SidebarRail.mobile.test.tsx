// @vitest-environment jsdom
//! Tests for the Mobile App activity bar shortcut in SidebarRail.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../ipc/transport", async (original) => ({
  ...(await original<typeof import("../../ipc/transport")>()),
  invoke: vi.fn().mockResolvedValue({ linked: false }),
  listen: vi.fn().mockResolvedValue(() => {}),
}));
vi.mock("../../ipc/commands", async (original) => ({
  ...(await original<typeof import("../../ipc/commands")>()),
  listShells: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../ipc/settingsSync", () => ({ pushSetting: vi.fn() }));

import { setLang } from "../../i18n";
import { loadSettings, SETTINGS_KEY } from "../../store/settings";
import { useTermStore } from "../../store/termStore";
import { SidebarRail } from "./SidebarRail";
import { SYSTEM_CHAT, SYSTEM_PROJECTS, SYSTEM_TASKS } from "./systemCollections";

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
  localStorage.removeItem(SETTINGS_KEY);
  window.history.replaceState(null, "", "/");
  setLang("en");
  useTermStore.setState({
    ...loadSettings(),
    leftCollapsed: false,
    projects: [
      { id: SYSTEM_PROJECTS, name: "Projects", rootPath: "", collapsed: false, collectionId: null },
      { id: SYSTEM_TASKS, name: "Tasks", rootPath: "", collapsed: false, collectionId: null },
      { id: SYSTEM_CHAT, name: "Chat", rootPath: "", collapsed: false, collectionId: null },
    ] as never,
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem(SETTINGS_KEY);
  window.history.replaceState(null, "", "/");
});

describe("SidebarRail Mobile App entry", () => {
  it("opens, toggles, and returns to the active section without collapsing the sidebar", async () => {
    await act(async () => render(<SidebarRail />));

    const mobileBtn = screen.getByTitle("Mobile App");
    await act(async () => fireEvent.click(mobileBtn));
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBe("overview");
    expect(mobileBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTitle("Projects").getAttribute("aria-pressed")).toBe("false");

    // Clicking the already-selected Projects section returns from Mobile App without collapsing leftCollapsed.
    await act(async () => fireEvent.click(screen.getByTitle("Projects")));
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBeNull();
    expect(useTermStore.getState().leftCollapsed).toBe(false);
    expect(screen.getByTitle("Projects").getAttribute("aria-pressed")).toBe("true");

    // Clicking Mobile App twice toggles it closed.
    await act(async () => fireEvent.click(mobileBtn));
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBe("overview");
    await act(async () => fireEvent.click(mobileBtn));
    expect(new URL(window.location.href).searchParams.get("mobileApp")).toBeNull();
  });

  it("hides the shortcut from its context menu", async () => {
    await act(async () => render(<SidebarRail />));
    const mobileBtn = screen.getByTitle("Mobile App");

    fireEvent.contextMenu(mobileBtn);
    await act(async () => fireEvent.click(screen.getByText("Hide from sidebar")));

    expect(useTermStore.getState().showMobileRail).toBe(false);
    expect(screen.queryByTitle("Mobile App")).toBeNull();
  });
});
