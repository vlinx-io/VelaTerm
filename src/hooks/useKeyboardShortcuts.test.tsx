import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  activeSessionId: "session-1" as string | null,
  activeTabId: "session-1" as string | null,
  docTabs: {} as Record<string, unknown>,
  browserTabs: {} as Record<string, unknown>,
  taskTabs: {} as Record<string, unknown>,
  newSessionTabs: {} as Record<string, unknown>,
  paneTrees: {} as Record<string, unknown>,
  shortcutOverrides: {} as Record<string, string>,
  splitNew: vi.fn(),
  newScratchTab: vi.fn(),
  closeTab: vi.fn(),
  closePane: vi.fn(),
  requestCloseDocTab: vi.fn(),
  projects: [], groups: [], sessions: [], inspectTarget: null, selection: [],
}));

const pluginHost = vi.hoisted(() => ({
  getPluginTabs: vi.fn(() => [] as Array<{ pluginId: string; tab: { id: string; active: boolean; onClose: () => void } }>),
  pluginHasManagedTabs: vi.fn((_pluginId: string) => false),
}));
vi.mock("../plugins/host", () => pluginHost);

const terminalRegistry = vi.hoisted(() => ({
  getTerminal: vi.fn(), selectAll: vi.fn(), hasSelection: vi.fn(), getSelection: vi.fn(),
}));
vi.mock("../terminal/registry", () => terminalRegistry);
const clipboard = vi.hoisted(() => ({ copyText: vi.fn(() => Promise.resolve()) }));
vi.mock("../ipc/info", () => clipboard);
vi.mock("../platform", () => ({ env: { isBrowser: true, isRemoteWindow: false } }));
vi.mock("../ipc/transport", () => ({ isTauri: false }));
vi.mock("../store/termStore", () => ({ useTermStore: { getState: () => state } }));

beforeEach(async () => {
  vi.stubGlobal("navigator", { platform: "MacIntel" });
  vi.resetModules();
  state.activeSessionId = "session-1";
  state.activeTabId = "session-1";
  state.docTabs = {};
  state.browserTabs = {};
  state.taskTabs = {};
  state.newSessionTabs = {};
  state.paneTrees = {};
  state.shortcutOverrides = {};
  pluginHost.getPluginTabs.mockReset().mockReturnValue([]);
  pluginHost.pluginHasManagedTabs.mockReset().mockReturnValue(false);
  terminalRegistry.getTerminal.mockReset();
  terminalRegistry.hasSelection.mockReset();
  terminalRegistry.getSelection.mockReset();
  window.history.replaceState(null, "", "/");
  const { useKeyboardShortcuts } = await import("./useKeyboardShortcuts");
  renderHook(() => useKeyboardShortcuts());
});

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function press(key: string, modifiers: KeyboardEventInit, target: HTMLElement = document.body) {
  const event = new KeyboardEvent("keydown", {
    key, code: `Key${key.toUpperCase()}`, bubbles: true, cancelable: true, ...modifiers,
  });
  target.dispatchEvent(event);
  return event;
}

it("splits once in each direction and cancels browser defaults on macOS", () => {
  expect(press("d", { metaKey: true }).defaultPrevented).toBe(true);
  expect(state.splitNew).toHaveBeenNthCalledWith(1, "horizontal", "shortcut");
  expect(press("D", { metaKey: true, shiftKey: true }).defaultPrevented).toBe(true);
  expect(state.splitNew).toHaveBeenNthCalledWith(2, "vertical", "shortcut");
  expect(state.splitNew).toHaveBeenCalledTimes(2);
});

function focusedTerminal() {
  const element = document.createElement("div");
  const textarea = document.createElement("textarea");
  element.append(textarea);
  document.body.append(element);
  terminalRegistry.getTerminal.mockReturnValue({ element });
  textarea.focus();
  return textarea;
}

it("selects the focused terminal without forwarding the shortcut to its input handler", () => {
  const textarea = focusedTerminal();
  const terminalInput = vi.fn();
  textarea.addEventListener("keydown", terminalInput);
  expect(press("A", { ctrlKey: true, shiftKey: true }, textarea).defaultPrevented).toBe(true);
  expect(terminalRegistry.selectAll).toHaveBeenCalledExactlyOnceWith("session-1");
  expect(terminalInput).not.toHaveBeenCalled();

  // Plain Ctrl+A still belongs to the shell until the user explicitly rebinds it.
  expect(press("a", { ctrlKey: true }, textarea).defaultPrevented).toBe(false);
  expect(terminalInput).toHaveBeenCalledOnce();
  state.shortcutOverrides = { selectAllTerminal: "mod+a" };
  terminalInput.mockClear();
  expect(press("a", { ctrlKey: true }, textarea).defaultPrevented).toBe(true);
  expect(terminalRegistry.selectAll).toHaveBeenCalledTimes(2);
  expect(terminalInput).not.toHaveBeenCalled();
});

it.each(["input", "textarea", "contenteditable"])("preserves select all in a focused %s outside the terminal", (kind) => {
  focusedTerminal();
  const field = document.createElement(kind === "contenteditable" ? "div" : kind);
  if (kind === "contenteditable") {
    field.setAttribute("contenteditable", "true");
    field.tabIndex = 0;
  }
  document.body.append(field);
  field.focus();
  state.shortcutOverrides = { selectAllTerminal: "mod+a" };
  expect(press("a", { ctrlKey: true }, field).defaultPrevented).toBe(false);
  expect(terminalRegistry.selectAll).not.toHaveBeenCalled();
});

it("leaves conversation and dormant sessions without a registered terminal alone", () => {
  const field = document.createElement("textarea");
  document.body.append(field);
  field.focus();
  expect(press("A", { ctrlKey: true, shiftKey: true }, field).defaultPrevented).toBe(false);
  expect(terminalRegistry.selectAll).not.toHaveBeenCalled();
});

it.each(["docTabs", "browserTabs", "taskTabs", "newSessionTabs"] as const)("leaves %s selection alone even with a stale active session", (tabs) => {
  const textarea = focusedTerminal();
  state.activeTabId = "other-tab";
  state[tabs] = { "other-tab": {} };
  expect(press("A", { ctrlKey: true, shiftKey: true }, textarea).defaultPrevented).toBe(false);
  expect(terminalRegistry.selectAll).not.toHaveBeenCalled();
});

it("does not select terminal output during composition or after another handler cancels the key", () => {
  const textarea = focusedTerminal();
  for (const extra of [{ isComposing: true }, { keyCode: 229 }]) {
    expect(press("A", { ctrlKey: true, shiftKey: true, ...extra }, textarea).defaultPrevented).toBe(false);
  }
  const canceled = new KeyboardEvent("keydown", {
    key: "A", code: "KeyA", ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true,
  });
  canceled.preventDefault();
  textarea.dispatchEvent(canceled);
  expect(terminalRegistry.selectAll).not.toHaveBeenCalled();
});

it("copies the focused terminal selection with Ctrl+Shift+C and leaves Ctrl+C to the shell", () => {
  const textarea = focusedTerminal();
  const terminalInput = vi.fn();
  textarea.addEventListener("keydown", terminalInput);
  terminalRegistry.hasSelection.mockReturnValue(true);
  terminalRegistry.getSelection.mockReturnValue("selected text");
  expect(press("C", { ctrlKey: true, shiftKey: true }, textarea).defaultPrevented).toBe(true);
  expect(clipboard.copyText).toHaveBeenCalledExactlyOnceWith("selected text");
  expect(terminalInput).not.toHaveBeenCalled();

  // Plain Ctrl+C is still the interrupt, selection or not.
  expect(press("c", { ctrlKey: true }, textarea).defaultPrevented).toBe(false);
  expect(terminalInput).toHaveBeenCalledOnce();
  expect(clipboard.copyText).toHaveBeenCalledOnce();
});

it("lets the copy shortcut through when nothing is selected, so a Ctrl+C rebinding still interrupts", () => {
  const textarea = focusedTerminal();
  const terminalInput = vi.fn();
  textarea.addEventListener("keydown", terminalInput);
  state.shortcutOverrides = { copyTerminal: "mod+c" };
  terminalRegistry.hasSelection.mockReturnValue(false);
  expect(press("c", { ctrlKey: true }, textarea).defaultPrevented).toBe(false);
  expect(terminalInput).toHaveBeenCalledOnce();
  terminalRegistry.hasSelection.mockReturnValue(true);
  terminalRegistry.getSelection.mockReturnValue("x");
  expect(press("c", { ctrlKey: true }, textarea).defaultPrevented).toBe(true);
  expect(clipboard.copyText).toHaveBeenCalledExactlyOnceWith("x");
});

it("does not copy from a terminal while a document tab is active", () => {
  const textarea = focusedTerminal();
  state.activeTabId = "doc-1";
  state.docTabs = { "doc-1": {} };
  terminalRegistry.hasSelection.mockReturnValue(true);
  expect(press("C", { ctrlKey: true, shiftKey: true }, textarea).defaultPrevented).toBe(false);
  expect(clipboard.copyText).not.toHaveBeenCalled();
});

it("leaves Ctrl+D and unrelated Cmd chords alone while retaining other browser bindings", () => {
  expect(press("d", { ctrlKey: true }).defaultPrevented).toBe(false);
  expect(press("d", { ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(false);
  expect(press("d", { ctrlKey: true, metaKey: true }).defaultPrevented).toBe(false);
  expect(press("t", { metaKey: true }).defaultPrevented).toBe(false);
  expect(state.splitNew).not.toHaveBeenCalled();
  expect(state.newScratchTab).not.toHaveBeenCalled();
  expect(press("t", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
  expect(state.newScratchTab).toHaveBeenCalledOnce();
});

it("honors a saved split binding instead of also triggering the default", () => {
  state.shortcutOverrides = { splitRight: "mod+alt+k" };
  expect(press("d", { metaKey: true }).defaultPrevented).toBe(false);
  expect(state.splitNew).not.toHaveBeenCalled();
  expect(press("k", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
  expect(state.splitNew).toHaveBeenCalledExactlyOnceWith("horizontal", "shortcut");
});

it("does not claim browser commands without an active terminal session", () => {
  state.activeSessionId = null;
  expect(press("d", { metaKey: true }).defaultPrevented).toBe(false);
  expect(press("d", { metaKey: true, shiftKey: true }).defaultPrevented).toBe(false);
  expect(state.splitNew).not.toHaveBeenCalled();
});

it("opens the agent picker without an active session, respects overrides and ignores IME/repeats", () => {
  state.activeSessionId = null;
  state.shortcutOverrides = { newAgentSession: "mod+alt+j" };
  expect(press("n", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(false);
  for (const extra of [{ isComposing: true }, { keyCode: 229 }, { repeat: true }]) {
    expect(press("j", { ctrlKey: true, altKey: true, ...extra }).defaultPrevented).toBe(false);
    expect(window.location.search).toBe("");
  }
  expect(press("j", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
  const url = window.location.href;
  expect(new URL(url).searchParams.has("newAgent")).toBe(true);
  expect(press("j", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
  expect(window.location.href).toBe(url);
});

it("preserves an older action rebound onto the new action's default", () => {
  state.shortcutOverrides = { newTab: "mod+alt+n" };
  expect(press("n", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
  expect(state.newScratchTab).toHaveBeenCalledOnce();
  expect(new URLSearchParams(window.location.search).has("newAgent")).toBe(false);
});

it("switches tabs with mod+digit but leaves mod+Alt+digit to editors", () => {
  const setActiveTab = vi.fn();
  Object.assign(state, { openTabs: ["tab-1", "tab-2"], setActiveTab });
  const digit = (modifiers: KeyboardEventInit) => {
    const event = new KeyboardEvent("keydown", { key: "1", code: "Digit1", bubbles: true, cancelable: true, ...modifiers });
    document.body.dispatchEvent(event);
    return event;
  };
  // This suite runs as a plain browser on macOS, where mod is Ctrl.
  expect(digit({ ctrlKey: true }).defaultPrevented).toBe(true);
  expect(setActiveTab).toHaveBeenCalledWith("tab-1");
  setActiveTab.mockClear();
  expect(digit({ ctrlKey: true, altKey: true }).defaultPrevented).toBe(false);
  expect(setActiveTab).not.toHaveBeenCalled();
});

it("closes active Memory and single-tab Plugin tabs with the closePane shortcut", () => {
  state.activeTabId = null;
  state.activeSessionId = null;

  // Memory / Collections tab closes via URL clearing.
  window.history.replaceState(null, "", "/?memory=library");
  expect(press("w", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
  expect(new URLSearchParams(window.location.search).get("memory")).toBeNull();

  // Single-tab plugin (e.g. Git Workbench, Colab, Code Audit) clears URL params and dispatches unpin event.
  const closeEvents: string[] = [];
  const onClose = (event: Event) => {
    const id = (event as CustomEvent<{ pluginId?: string }>).detail?.pluginId;
    if (id) closeEvents.push(id);
  };
  window.addEventListener("plugin:closeTab", onClose);
  try {
    window.history.replaceState(null, "", "/?plugin=git&git=%2Ftmp%2Frepo");
    expect(press("w", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
    expect(new URLSearchParams(window.location.search).get("plugin")).toBeNull();
    expect(new URLSearchParams(window.location.search).get("git")).toBeNull();
    expect(closeEvents).toEqual(["git"]);
  } finally {
    window.removeEventListener("plugin:closeTab", onClose);
  }
});

it("closes active managed multi-tab plugin tabs and lets File Manager handle split panes first", () => {
  state.activeTabId = null;
  state.activeSessionId = null;
  const onClose = vi.fn();
  pluginHost.pluginHasManagedTabs.mockImplementation((id) => id === "explorer");
  pluginHost.getPluginTabs.mockReturnValue([
    { pluginId: "explorer", tab: { id: "tab-1", active: true, onClose } },
  ]);
  window.history.replaceState(null, "", "/?plugin=explorer&explorerId=tab-1");

  // Inside .explorer, File Manager gets first chance (e.g. to close a split pane).
  const surface = document.createElement("div");
  surface.className = "explorer";
  const list = document.createElement("div");
  const search = document.createElement("input");
  surface.append(list, search);
  document.body.append(surface);
  const explorerHandler = vi.fn((ev: KeyboardEvent) => {
    if (ev.target === list) ev.preventDefault();
  });
  surface.addEventListener("keydown", explorerHandler);

  // Handled by Explorer itself: host fallback must not also close the whole tab.
  expect(press("w", { ctrlKey: true, altKey: true }, list).defaultPrevented).toBe(true);
  expect(explorerHandler).toHaveBeenCalledOnce();
  expect(onClose).not.toHaveBeenCalled();

  // Ignored by Explorer (e.g. focus in search input): bubble fallback closes the active tab.
  expect(press("w", { ctrlKey: true, altKey: true }, search).defaultPrevented).toBe(true);
  expect(onClose).toHaveBeenCalledOnce();

  // Focus outside .explorer (e.g. TabBar / Sidebar): host closes the active Explorer tab immediately.
  onClose.mockClear();
  expect(press("w", { ctrlKey: true, altKey: true }, document.body).defaultPrevented).toBe(true);
  expect(onClose).toHaveBeenCalledOnce();
});

it("falls back to closePane when activeTabId has a paneTree even if activeSessionId is null", () => {
  state.activeTabId = "sess-1";
  state.activeSessionId = null;
  state.paneTrees = { "sess-1": { kind: "leaf", paneId: "p-1", sessionId: "sess-1" } };
  expect(press("w", { ctrlKey: true, altKey: true }).defaultPrevented).toBe(true);
  expect(state.closePane).toHaveBeenCalledOnce();
});
