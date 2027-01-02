import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let isMac = true;
vi.mock("../hooks/shortcutRegistry", () => ({
  get IS_MAC() {
    return isMac;
  },
}));

import { installMacTextUndoGuard } from "./macTextUndoGuard";

let remove = () => {};
let previousExecCommand: PropertyDescriptor | undefined;
const execCommandMock = vi.fn(() => true);

beforeEach(() => {
  isMac = true;
  execCommandMock.mockClear();
  previousExecCommand = Object.getOwnPropertyDescriptor(document, "execCommand");
  Object.defineProperty(document, "execCommand", { configurable: true, value: execCommandMock });
});

afterEach(() => {
  remove();
  remove = () => {};
  document.body.replaceChildren();
  if (previousExecCommand) Object.defineProperty(document, "execCommand", previousExecCommand);
  else Reflect.deleteProperty(document, "execCommand");
});

function fireKeyDown(target: EventTarget, init: KeyboardEventInit & { keyCode?: number }) {
  const { keyCode, ...rest } = init;
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...rest });
  if (typeof keyCode === "number") {
    Object.defineProperty(event, "keyCode", { value: keyCode });
  }
  return target.dispatchEvent(event);
}

describe("installMacTextUndoGuard", () => {
  it("routes Cmd+Z and Cmd+Shift+Z on textarea and text-entry input fields to execCommand", () => {
    remove = installMacTextUndoGuard();
    const textarea = document.createElement("textarea");
    const searchInput = document.createElement("input");
    searchInput.type = "search";
    const textInput = document.createElement("input");
    document.body.append(textarea, searchInput, textInput);

    for (const field of [textarea, searchInput, textInput]) {
      execCommandMock.mockClear();
      expect(fireKeyDown(field, { key: "z", metaKey: true })).toBe(false);
      expect(execCommandMock).toHaveBeenLastCalledWith("undo");
      expect(fireKeyDown(field, { key: "Z", metaKey: true, shiftKey: true })).toBe(false);
      expect(execCommandMock).toHaveBeenLastCalledWith("redo");
    }
  });

  it("ignores IME composition, non-Cmd modifiers, non-macOS platforms, and already-handled events", () => {
    remove = installMacTextUndoGuard();
    const input = document.createElement("input");
    document.body.append(input);

    expect(fireKeyDown(input, { key: "z", metaKey: true, isComposing: true })).toBe(true);
    expect(fireKeyDown(input, { key: "z", metaKey: true, keyCode: 229 })).toBe(true);
    expect(fireKeyDown(input, { key: "z", metaKey: true, altKey: true })).toBe(true);
    expect(fireKeyDown(input, { key: "z", metaKey: true, ctrlKey: true })).toBe(true);
    expect(fireKeyDown(input, { key: "z", ctrlKey: true })).toBe(true);

    isMac = false;
    expect(fireKeyDown(input, { key: "z", metaKey: true })).toBe(true);

    isMac = true;
    input.addEventListener("keydown", (e) => e.preventDefault());
    expect(fireKeyDown(input, { key: "z", metaKey: true })).toBe(false);
    expect(execCommandMock).not.toHaveBeenCalled();
  });

  it("skips disabled, readOnly, non-text inputs, xterm helper textareas, and contenteditable editors", () => {
    remove = installMacTextUndoGuard();
    const disabledArea = document.createElement("textarea");
    disabledArea.disabled = true;
    const readOnlyInput = document.createElement("input");
    readOnlyInput.readOnly = true;
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    const xtermArea = document.createElement("textarea");
    xtermArea.className = "xterm-helper-textarea";
    const cmContent = document.createElement("div");
    cmContent.setAttribute("contenteditable", "true");
    document.body.append(disabledArea, readOnlyInput, checkbox, xtermArea, cmContent);

    for (const el of [disabledArea, readOnlyInput, checkbox, xtermArea, cmContent]) {
      expect(fireKeyDown(el, { key: "z", metaKey: true })).toBe(true);
    }
    expect(execCommandMock).not.toHaveBeenCalled();
  });

  it("does not double-execute when nested subtree and document guards are both active", () => {
    const outerRemove = installMacTextUndoGuard(document);
    const container = document.createElement("div");
    const textarea = document.createElement("textarea");
    container.append(textarea);
    document.body.append(container);
    const innerRemove = installMacTextUndoGuard(container);
    remove = () => {
      innerRemove();
      outerRemove();
    };

    expect(fireKeyDown(textarea, { key: "z", metaKey: true })).toBe(false);
    expect(execCommandMock).toHaveBeenCalledTimes(1);
    expect(execCommandMock).toHaveBeenCalledWith("undo");
  });
});
