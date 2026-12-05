//! Regression tests for the Chromium/Linux IME candidate-key guard.
//!
//! Captured on Ubuntu 22.04 with fcitx4 + Sogou pinyin inside Electron (Chromium): typing a SINGLE letter of
//! pinyin followed by a candidate-selection digit produces no composition events at all. The digit's keydown
//! reaches the page with its real keyCode (51 for `3`, not 229), so xterm writes `3` to the PTY, and the chosen
//! character arrives afterwards as a plain `insertText` input event, which xterm never reads. The result is `3`
//! in the terminal and the Chinese character lost.
//!
//! Two letters or more take the normal path (composition events or a 229 keydown) and never reach this guard.
//!
//! Tests avoid relying on jsdom's InputEvent/KeyboardEvent field support. Plain Events receive `data`,
//! `inputType`, `keyCode`, and related properties through defineProperty.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Terminal } from "@xterm/xterm";

import { installChromiumImeFix, type ChromiumImeFix } from "./imeChromiumFix";

/** Create a minimal parent/textarea DOM, install the guard, and collect emitted data. */
function setup() {
  const container = document.createElement("div");
  const textarea = document.createElement("textarea");
  container.appendChild(textarea);
  document.body.appendChild(container);
  const sent: string[] = [];
  const fix: ChromiumImeFix = installChromiumImeFix(
    { textarea } as unknown as Terminal,
    (d) => sent.push(d),
  );
  /** Whether xterm's own listeners (on the textarea) would see the event. */
  const reachXterm = (type: "keydown" | "keypress" | "input", fire: () => void) => {
    const seen: string[] = [];
    const record = () => seen.push(type);
    textarea.addEventListener(type, record, true);
    fire();
    textarea.removeEventListener(type, record, true);
    return seen.length > 0;
  };
  return {
    textarea,
    sent,
    fix,
    reachXterm,
    cleanup: () => {
      fix.dispose();
      container.remove();
    },
  };
}

/** Dispatch an input event, defaulting to insertText outside composition. */
function fireInput(
  textarea: HTMLTextAreaElement,
  data: string,
  opts: { isComposing?: boolean; inputType?: string } = {},
) {
  const ev = new Event("input", { bubbles: true });
  Object.defineProperties(ev, {
    data: { value: data },
    inputType: { value: opts.inputType ?? "insertText" },
    isComposing: { value: opts.isComposing ?? false },
  });
  textarea.dispatchEvent(ev);
}

/** Dispatch a keyboard event; define the legacy read-only keyCode separately. Returns the event. */
function fireKey(
  textarea: HTMLTextAreaElement,
  type: "keydown" | "keypress" | "keyup",
  init: {
    code: string;
    key: string;
    keyCode?: number;
    isComposing?: boolean;
    ctrlKey?: boolean;
    altKey?: boolean;
    metaKey?: boolean;
  },
): KeyboardEvent {
  const ev = new KeyboardEvent(type, {
    bubbles: true,
    cancelable: true,
    code: init.code,
    key: init.key,
    ctrlKey: init.ctrlKey,
    altKey: init.altKey,
    metaKey: init.metaKey,
  });
  Object.defineProperties(ev, {
    keyCode: { value: init.keyCode ?? 0 },
    isComposing: { value: init.isComposing ?? false },
  });
  textarea.dispatchEvent(ev);
  return ev;
}

/** The IME consumed the letter's keydown, so only its keyup reaches the page; this is the guard's arming signal. */
function typeLetterConsumedByIme(textarea: HTMLTextAreaElement, code: string, key: string) {
  fireKey(textarea, "keyup", { code, key });
}

describe("imeChromiumFix", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 100_000 });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("single-letter pinyin: the candidate digit is hidden from xterm and the committed character is sent", () => {
    const { textarea, sent, reachXterm, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");

    let created: KeyboardEvent | null = null;
    const keydownSeen = reachXterm("keydown", () => {
      created = fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51 });
    });
    // Never cancel the default action: the IME needs it to commit the selected candidate.
    expect(created!.defaultPrevented).toBe(false);
    expect(keydownSeen).toBe(false);
    expect(sent).toEqual([]); // The digit must not reach the PTY while the candidate may still commit.

    // keypress is a separate event and would make xterm write the digit.
    expect(reachXterm("keypress", () => fireKey(textarea, "keypress", { code: "Digit3", key: "3", keyCode: 51 }))).toBe(false);

    // Chromium then delivers the chosen character as a direct insertion, which xterm must not see either.
    expect(reachXterm("input", () => fireInput(textarea, "挨"))).toBe(false);
    expect(sent).toEqual(["挨"]);
    // A repeat of the same selection, with no keydown in between, is not written twice.
    expect(reachXterm("input", () => fireInput(textarea, "挨"))).toBe(false);
    expect(sent).toEqual(["挨"]);
    cleanup();
  });

  it("a keypress carrying committed text never reaches xterm, which would write it a second time", () => {
    const { textarea, sent, reachXterm, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "Digit1", key: "1", keyCode: 49 });
    // The commit can arrive as both a keypress and the input event this module forwards.
    expect(reachXterm("keypress", () => fireKey(textarea, "keypress", { code: "Digit1", key: "你", keyCode: 49 }))).toBe(false);
    fireInput(textarea, "你");
    expect(sent).toEqual(["你"]);
    cleanup();
  });

  it("an ordinary ASCII keypress still reaches xterm", () => {
    const { textarea, reachXterm, cleanup } = setup();
    expect(reachXterm("keypress", () => fireKey(textarea, "keypress", { code: "KeyA", key: "a", keyCode: 97 }))).toBe(true);
    cleanup();
  });

  it("direct non-ASCII keypresses (accented/Cyrillic layouts) still reach xterm when no candidate digit is held", () => {
    const { textarea, sent, reachXterm, cleanup } = setup();
    // Idle state: European/Cyrillic keyboard layouts rely on keypress to reach xterm.
    fireKey(textarea, "keydown", { code: "BracketLeft", key: "ü", keyCode: 186 });
    expect(reachXterm("keypress", () => fireKey(textarea, "keypress", { code: "BracketLeft", key: "ü", keyCode: 252 }))).toBe(true);
    fireKey(textarea, "keyup", { code: "BracketLeft", key: "ü" });

    // Even while armed after IME activity, a direct non-digit non-ASCII key is untouched.
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "KeyL", key: "д", keyCode: 76 });
    expect(reachXterm("keypress", () => fireKey(textarea, "keypress", { code: "KeyL", key: "д", keyCode: 1076 }))).toBe(true);
    expect(sent).toEqual([]);
    cleanup();
  });

  it("a trailing keypress matching the just-forwarded candidate commit is still suppressed", () => {
    const { textarea, sent, reachXterm, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "Digit1", key: "1", keyCode: 49 });
    fireInput(textarea, "你");
    expect(reachXterm("keypress", () => fireKey(textarea, "keypress", { code: "Digit1", key: "你", keyCode: 49 }))).toBe(false);
    expect(sent).toEqual(["你"]);
    cleanup();
  });

  it("a second report of the same selection is not written twice", () => {
    const { textarea, sent, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "Digit1", key: "1", keyCode: 49 });
    // Sogou reports one selection twice the first time a pinyin combination is typed.
    fireInput(textarea, "你");
    fireInput(textarea, "你");
    expect(sent).toEqual(["你"]);
    cleanup();
  });

  it("the same character typed again after a new keystroke is written twice", () => {
    const { textarea, sent, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "Digit1", key: "1", keyCode: 49 });
    fireInput(textarea, "你");
    // A second selection of the same character always involves new keystrokes.
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "Digit1", key: "1", keyCode: 49 });
    fireInput(textarea, "你");
    expect(sent).toEqual(["你", "你"]);
    cleanup();
  });

  it("a real digit typed during an IME session still arrives, only delayed", () => {
    const { textarea, sent, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51 });
    expect(sent).toEqual([]);
    vi.advanceTimersByTime(1000); // No commit followed, so the key was an ordinary digit.
    expect(sent).toEqual(["3"]);
    cleanup();
  });

  it("digits typed with no IME activity are untouched and keep zero latency", () => {
    const { textarea, sent, cleanup } = setup();
    const digit = fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51 });
    expect(digit.defaultPrevented).toBe(false);
    fireInput(textarea, "3"); // xterm reads the ordinary insertion as usual.
    expect(sent).toEqual([]); // Nothing was held, so this module forwards nothing and xterm owns it.
    cleanup();
  });

  it("a 229 digit keydown stays with xterm, which already handles IME-processed keys", () => {
    const { textarea, sent, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    const digit = fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 229 });
    expect(digit.defaultPrevented).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([]);
    cleanup();
  });

  it("a composition starting while the digit is pending leaves the key to xterm", () => {
    const { textarea, sent, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51 });
    textarea.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([]); // xterm commits the composition itself.
    cleanup();
  });

  it("modified digits are never intercepted", () => {
    const { textarea, sent, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    for (const mods of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      const ev = fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51, ...mods });
      expect(ev.defaultPrevented).toBe(false);
    }
    vi.advanceTimersByTime(1000);
    expect(sent).toEqual([]);
    cleanup();
  });

  it("ordinary ASCII input events are never forwarded", () => {
    const { textarea, sent, cleanup } = setup();
    fireInput(textarea, "a"); // Chromium emits insertText for plain typing too; xterm sends it from keydown.
    expect(sent).toEqual([]);
    cleanup();
  });

  it("arming expires so a later digit is not delayed", () => {
    const { textarea, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    vi.advanceTimersByTime(10_000);
    const digit = fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51 });
    expect(digit.defaultPrevented).toBe(false);
    cleanup();
  });

  it("blur clears the arming state", () => {
    const { textarea, cleanup } = setup();
    typeLetterConsumedByIme(textarea, "KeyA", "a");
    textarea.dispatchEvent(new Event("blur", { bubbles: false }));
    const digit = fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51 });
    expect(digit.defaultPrevented).toBe(false);
    cleanup();
  });

  it("a keyup matching its keydown does not arm the guard", () => {
    const { textarea, cleanup } = setup();
    fireKey(textarea, "keydown", { code: "Digit9", key: "9", keyCode: 57 });
    fireKey(textarea, "keyup", { code: "Digit9", key: "9" });
    const digit = fireKey(textarea, "keydown", { code: "Digit3", key: "3", keyCode: 51 });
    expect(digit.defaultPrevented).toBe(false);
    cleanup();
  });
});
