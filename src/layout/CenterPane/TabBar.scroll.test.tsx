import { act, fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storeState = vi.hoisted(() => ({
  shortcutOverrides: {},
  projects: [{ id: "project-1", rootPath: "/tmp/project" }],
  groups: [],
  sessions: [
    { id: "sess-1", name: "Session One", kind: "terminal", projectId: "project-1", groupId: null },
    { id: "sess-2", name: "Session Two", kind: "terminal", projectId: "project-1", groupId: null },
  ],
  ephemeralSessions: {},
  openTabs: ["sess-1", "sess-2"],
  activeTabId: "sess-1",
  docTabs: {},
  browserTabs: {},
  taskTabs: {},
  newSessionTabs: {},
  runtimes: {},
  notifications: {},
  setActiveTab: vi.fn(),
  closeTab: vi.fn(),
  requestCloseDocTab: vi.fn(),
  refreshDocTab: vi.fn(),
  newScratchTab: vi.fn(),
  newDocTab: vi.fn(),
  moveTabToBackground: vi.fn(),
  reorderTab: vi.fn(),
  renameScratch: vi.fn(),
  openBrowserTab: vi.fn(),
}));

vi.mock("../../i18n", () => ({ useT: () => (key: string) => key, getLocale: () => "en" }));
vi.mock("../../store/termStore", () => {
  const useTermStore = Object.assign(
    (selector: (state: typeof storeState) => unknown) => selector(storeState),
    { getState: () => storeState },
  );
  return { useTermStore };
});
vi.mock("../../components/Icons", () => ({
  default: new Proxy({}, { get: () => () => null }),
}));
vi.mock("../../components/StatusIndicator", () => ({ StatusIndicator: () => null }));
vi.mock("../../components/ContextMenu", () => ({ ContextMenu: () => null }));
vi.mock("../sessionMenu", () => ({
  useSessionMenu: () => ({
    buildSessionItems: vi.fn(() => []),
    buildScratchItems: vi.fn(() => []),
    shellSwitchItems: vi.fn(() => []),
    dialogs: null,
  }),
}));
vi.mock("../sessionViewers/sessionMeta", () => ({ SessionKindIcon: () => null }));
vi.mock("../../ipc/transport", () => ({ isTauri: false, isElectronShell: false, isRemoteWindow: false, isMac: false }));
vi.mock("../../platform", () => ({ env: { isElectron: false } }));
vi.mock("../../hooks/shortcutRegistry", () => ({ labelWithCombo: (label: string) => label }));
vi.mock("../../hooks/useKeyboardShortcuts", () => ({ DOC_EXPORT_PDF_EVENT: "doc-export-pdf" }));

import { TabBar } from "./TabBar";

/** Define horizontal scroll geometry on the strip element for jsdom tests. */
function setScrollBox(el: HTMLElement, { clientWidth, scrollWidth, scrollLeft = 0 }: {
  clientWidth: number;
  scrollWidth: number;
  scrollLeft?: number;
}) {
  Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
  el.scrollLeft = scrollLeft;
}

describe("TabBar horizontal overflow and overlay scrollbar", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  it("keeps right-side actions outside the scrollable tab strip", () => {
    const { container } = render(<TabBar />);
    const strip = container.querySelector(".tabbar-strip") as HTMLElement;
    const actions = container.querySelector(".tabbar-actions") as HTMLElement;
    expect(strip).not.toBeNull();
    expect(actions).not.toBeNull();
    expect(strip.contains(actions)).toBe(false);
  });

  it("renders the floating scrollbar and edge fades only when the strip overflows", () => {
    const { container } = render(<TabBar />);
    const wrap = container.querySelector(".tabbar-strip-wrap") as HTMLElement;
    const strip = container.querySelector(".tabbar-strip") as HTMLElement;

    // No overflow initially in jsdom (0/0).
    expect(container.querySelector("[data-tabbar-scrollbar]")).toBeNull();
    expect(wrap.classList.contains("fade-left")).toBe(false);
    expect(wrap.classList.contains("fade-right")).toBe(false);

    // Overflow at left edge: right fade + floating scrollbar appear.
    setScrollBox(strip, { clientWidth: 400, scrollWidth: 1000, scrollLeft: 0 });
    fireEvent.scroll(strip);
    expect(container.querySelector("[data-tabbar-scrollbar]")).not.toBeNull();
    expect(wrap.classList.contains("fade-left")).toBe(false);
    expect(wrap.classList.contains("fade-right")).toBe(true);
    expect(wrap.classList.contains("scrolling")).toBe(true);

    // Scrolled into the middle: both edge fades appear.
    strip.scrollLeft = 200;
    fireEvent.scroll(strip);
    expect(wrap.classList.contains("fade-left")).toBe(true);
    expect(wrap.classList.contains("fade-right")).toBe(true);

    // Scrolled to the far right: only left fade remains.
    strip.scrollLeft = 600;
    fireEvent.scroll(strip);
    expect(wrap.classList.contains("fade-left")).toBe(true);
    expect(wrap.classList.contains("fade-right")).toBe(false);
  });

  it("translates vertical mouse wheel into horizontal scrolling while leaving horizontal gestures native", () => {
    const { container } = render(<TabBar />);
    const strip = container.querySelector(".tabbar-strip") as HTMLElement;
    setScrollBox(strip, { clientWidth: 400, scrollWidth: 1000, scrollLeft: 100 });

    const verticalWheel = new WheelEvent("wheel", { deltaY: 80, deltaX: 0, bubbles: true, cancelable: true });
    strip.dispatchEvent(verticalWheel);
    expect(verticalWheel.defaultPrevented).toBe(true);
    expect(strip.scrollLeft).toBe(180);

    // Trackpad horizontal swipe should pass through to native scrolling.
    const horizontalWheel = new WheelEvent("wheel", { deltaY: 10, deltaX: 60, bubbles: true, cancelable: true });
    strip.dispatchEvent(horizontalWheel);
    expect(horizontalWheel.defaultPrevented).toBe(false);
    expect(strip.scrollLeft).toBe(180);
  });

  it("supports dragging the floating scrollbar thumb to scroll the strip", () => {
    const { container } = render(<TabBar />);
    const wrap = container.querySelector(".tabbar-strip-wrap") as HTMLElement;
    const strip = container.querySelector(".tabbar-strip") as HTMLElement;
    setScrollBox(strip, { clientWidth: 400, scrollWidth: 1000, scrollLeft: 0 });
    fireEvent.scroll(strip);

    const track = container.querySelector("[data-tabbar-scrollbar]") as HTMLElement;
    const thumb = track.querySelector(".tabbar-scrollbar-thumb") as HTMLElement;
    vi.spyOn(track, "getBoundingClientRect").mockReturnValue({
      left: 0, right: 400, top: 30, bottom: 36, width: 400, height: 6, x: 0, y: 30, toJSON: () => ({}),
    });

    // Thumb width is (400 / 1000) * 400 = 160; maxLeft = 240; dragging 120px scrolls halfway (300px).
    fireEvent.mouseDown(thumb, { button: 0, clientX: 20 });
    expect(wrap.classList.contains("thumb-dragging")).toBe(true);
    act(() => {
      document.dispatchEvent(new MouseEvent("mousemove", { clientX: 140 }));
    });
    expect(strip.scrollLeft).toBeCloseTo(300, 0);
    act(() => {
      document.dispatchEvent(new MouseEvent("mouseup"));
    });
    expect(wrap.classList.contains("thumb-dragging")).toBe(false);
  });

  it("opens the tabs dropdown, filters open tabs, ignores IME Enter, and switches on Enter", () => {
    storeState.setActiveTab.mockClear();
    storeState.closeTab.mockClear();
    const { container, getByPlaceholderText, getAllByRole } = render(<TabBar />);
    const trigger = container.querySelector("[data-tabbar-list-trigger]") as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    fireEvent.click(trigger);

    const filter = getByPlaceholderText("tab.filterPlaceholder") as HTMLInputElement;
    expect(getAllByRole("option")).toHaveLength(2);

    fireEvent.change(filter, { target: { value: "Two" } });
    expect(getAllByRole("option")).toHaveLength(1);

    // WebKit confirming Enter during IME composition must not activate the tab prematurely.
    fireEvent.keyDown(filter, { key: "Enter", keyCode: 229 });
    expect(storeState.setActiveTab).not.toHaveBeenCalled();

    fireEvent.keyDown(filter, { key: "Enter" });
    expect(storeState.setActiveTab).toHaveBeenCalledWith("sess-2");
  });

  it("includes MemoryTab in the open-tabs dropdown and closes a tab from the row button without activating it", () => {
    storeState.setActiveTab.mockClear();
    storeState.closeTab.mockClear();
    const originalUrl = window.location.href;
    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set("memory", "overview");
    window.history.replaceState(null, "", nextUrl.href);

    try {
      const { container, getAllByRole } = render(<TabBar />);
      const trigger = container.querySelector("[data-tabbar-list-trigger]") as HTMLButtonElement;
      fireEvent.click(trigger);

      const options = getAllByRole("option");
      expect(options).toHaveLength(3);
      expect(options[2].textContent).toContain("memory.title");
      expect(options[2].getAttribute("aria-selected")).toBe("true");
      expect(options[0].getAttribute("aria-selected")).toBe("false");

      // Clicking the close button on Session Two closes it without switching activeTabId.
      const closeBtn = options[1].querySelector("button[aria-label='common.close']") as HTMLButtonElement;
      expect(closeBtn).not.toBeNull();
      fireEvent.click(closeBtn);
      expect(storeState.closeTab).toHaveBeenCalledWith("sess-2");
      expect(storeState.setActiveTab).not.toHaveBeenCalled();
    } finally {
      window.history.replaceState(null, "", originalUrl);
    }
  });
});
