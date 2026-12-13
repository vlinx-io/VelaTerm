// @vitest-environment jsdom
//! Tests for activity-bar context menu reordering, custom dividers, and drag-and-drop persistence.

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

/** Extract top activity-bar items and divider markers in rendered DOM order (stopping at the footer spacer). */
function readRenderedTopRail(container: HTMLElement): string[] {
  const nav = container.querySelector("nav.sidebar-rail");
  if (!nav) return [];
  const entries: string[] = [];
  for (const child of Array.from(nav.children)) {
    if (child.classList.contains("sidebar-rail-sp")) break;
    if (child.classList.contains("sidebar-rail-sep")) {
      entries.push("---");
    } else if (child.tagName === "BUTTON") {
      entries.push(child.getAttribute("title") ?? "");
    }
  }
  return entries;
}

function makeDataTransfer() {
  const data = new Map<string, string>();
  return {
    types: [] as string[],
    effectAllowed: "none",
    dropEffect: "none",
    setData(type: string, value: string) {
      data.set(type, value);
      if (!this.types.includes(type)) this.types.push(type);
    },
    getData(type: string) {
      return data.get(type) ?? "";
    },
  };
}

function dispatchDrag(
  el: Element,
  type: "dragstart" | "dragover" | "drop" | "dragend",
  dataTransfer: ReturnType<typeof makeDataTransfer>,
  clientY = 0,
) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientY });
  Object.defineProperty(event, "dataTransfer", { value: dataTransfer });
  fireEvent(el, event);
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  localStorage.removeItem(SETTINGS_KEY);
  window.history.replaceState(null, "", "/");
  setLang("en");
  useTermStore.setState({
    ...loadSettings(),
    treeLoaded: true,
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

describe("SidebarRail layout customization", () => {
  it("moves items up and down from the context menu and disables boundary actions", async () => {
    const { container } = await act(async () => render(<SidebarRail />));

    // Top item cannot move up or add a divider above.
    fireEvent.contextMenu(screen.getByTitle("Projects"));
    expect(screen.getByText("Move up").closest("[role='menuitem']")?.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Add divider above").closest("[role='menuitem']")?.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Move down").closest("[role='menuitem']")?.getAttribute("aria-disabled")).toBeNull();

    // Move Knowledge Base up above Archived Sessions.
    fireEvent.contextMenu(screen.getByTitle("Knowledge Base"));
    await act(async () => fireEvent.click(screen.getByText("Move up")));

    expect(readRenderedTopRail(container)).toEqual([
      "Projects",
      "Terminals",
      "Tasks",
      "Chats",
      "Scheduled Tasks",
      "---",
      "Knowledge Base",
      "Archived Sessions",
      "---",
      "Mobile App",
    ]);
    expect(loadSettings().sidebarRailLayout).toEqual([
      "projects",
      "terminals",
      "tasks",
      "chat",
      "schedules",
      "---",
      "knowledge",
      "archive",
      "---",
      "mobile",
    ]);

    // Move Knowledge Base back down restores the original order.
    fireEvent.contextMenu(screen.getByTitle("Knowledge Base"));
    await act(async () => fireEvent.click(screen.getByText("Move down")));
    expect(readRenderedTopRail(container)).toEqual([
      "Projects",
      "Terminals",
      "Tasks",
      "Chats",
      "Scheduled Tasks",
      "---",
      "Archived Sessions",
      "Knowledge Base",
      "---",
      "Mobile App",
    ]);
  });

  it("adds and removes dividers above and below items via the context menu", async () => {
    const { container } = await act(async () => render(<SidebarRail />));

    // Add a divider above Knowledge Base.
    fireEvent.contextMenu(screen.getByTitle("Knowledge Base"));
    await act(async () => fireEvent.click(screen.getByText("Add divider above")));

    expect(readRenderedTopRail(container)).toEqual([
      "Projects",
      "Terminals",
      "Tasks",
      "Chats",
      "Scheduled Tasks",
      "---",
      "Archived Sessions",
      "---",
      "Knowledge Base",
      "---",
      "Mobile App",
    ]);

    // Remove the divider above Knowledge Base from Archive's "Remove divider below" item.
    fireEvent.contextMenu(screen.getByTitle("Archived Sessions"));
    expect(screen.getByText("Remove divider below")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByText("Remove divider below")));

    expect(readRenderedTopRail(container)).toEqual([
      "Projects",
      "Terminals",
      "Tasks",
      "Chats",
      "Scheduled Tasks",
      "---",
      "Archived Sessions",
      "Knowledge Base",
      "---",
      "Mobile App",
    ]);
  });

  it("supports drag-and-drop reordering and persists the resulting layout", async () => {
    const { container } = await act(async () => render(<SidebarRail />));
    const knowledgeBtn = screen.getByTitle("Knowledge Base");
    const projectsBtn = screen.getByTitle("Projects");

    vi.spyOn(projectsBtn, "getBoundingClientRect").mockReturnValue({
      top: 0,
      bottom: 28,
      left: 0,
      right: 28,
      width: 28,
      height: 28,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const dt = makeDataTransfer();
    await act(async () => dispatchDrag(knowledgeBtn, "dragstart", dt));
    await act(async () => dispatchDrag(projectsBtn, "dragover", dt, 4));
    expect(projectsBtn.classList.contains("drop-before")).toBe(true);
    await act(async () => dispatchDrag(projectsBtn, "drop", dt, 4));
    await act(async () => dispatchDrag(knowledgeBtn, "dragend", dt));

    expect(readRenderedTopRail(container)[0]).toBe("Knowledge Base");
    expect(readRenderedTopRail(container)[1]).toBe("Projects");
    expect(loadSettings().sidebarRailLayout?.[0]).toBe("knowledge");

    // External drags without the activity-bar MIME type are ignored.
    const externalDt = makeDataTransfer();
    externalDt.setData("text/plain", "unrelated");
    await act(async () => dispatchDrag(projectsBtn, "dragover", externalDt, 20));
    expect(projectsBtn.classList.contains("drop-after")).toBe(false);
  });
});
