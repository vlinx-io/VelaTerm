import { describe, expect, it } from "vitest";
import { installMacOptionKeyHandler, type OptionMetaConfig } from "./macOptionKey";

function dispatchKey(type: "keydown" | "keyup", code: string, altKey: boolean) {
  window.dispatchEvent(new KeyboardEvent(type, { code, altKey, bubbles: true }));
}

describe("installMacOptionKeyHandler", () => {
  it("enables macOptionIsMeta only for the side configured as +Esc", () => {
    const term = { options: { macOptionIsMeta: false } };
    const config: OptionMetaConfig = { leftOptionAsMeta: true, rightOptionAsMeta: false };
    const handle = installMacOptionKeyHandler(term, () => config);

    dispatchKey("keydown", "AltLeft", true);
    expect(term.options.macOptionIsMeta).toBe(true);
    dispatchKey("keydown", "KeyB", true);
    expect(term.options.macOptionIsMeta).toBe(true);
    dispatchKey("keyup", "AltLeft", false);
    expect(term.options.macOptionIsMeta).toBe(false);

    dispatchKey("keydown", "AltRight", true);
    expect(term.options.macOptionIsMeta).toBe(false);
    dispatchKey("keyup", "AltRight", false);
    expect(term.options.macOptionIsMeta).toBe(false);

    config.leftOptionAsMeta = false;
    config.rightOptionAsMeta = true;
    dispatchKey("keydown", "AltRight", true);
    expect(term.options.macOptionIsMeta).toBe(true);
    dispatchKey("keyup", "AltRight", false);
    expect(term.options.macOptionIsMeta).toBe(false);

    handle.dispose();
  });

  it("prefers Normal when both Option keys are held and one side is Normal", () => {
    const term = { options: { macOptionIsMeta: false } };
    const handle = installMacOptionKeyHandler(term, () => ({
      leftOptionAsMeta: true,
      rightOptionAsMeta: false,
    }));

    dispatchKey("keydown", "AltLeft", true);
    expect(term.options.macOptionIsMeta).toBe(true);
    dispatchKey("keydown", "AltRight", true);
    expect(term.options.macOptionIsMeta).toBe(false);
    dispatchKey("keyup", "AltRight", true);
    expect(term.options.macOptionIsMeta).toBe(true);
    dispatchKey("keyup", "AltLeft", false);
    expect(term.options.macOptionIsMeta).toBe(false);

    handle.dispose();
  });

  it("resets on window blur and stops updating after dispose", () => {
    const term = { options: { macOptionIsMeta: false } };
    const handle = installMacOptionKeyHandler(term, () => ({
      leftOptionAsMeta: true,
      rightOptionAsMeta: true,
    }));

    dispatchKey("keydown", "AltLeft", true);
    expect(term.options.macOptionIsMeta).toBe(true);
    window.dispatchEvent(new Event("blur"));
    expect(term.options.macOptionIsMeta).toBe(false);

    handle.dispose();
    dispatchKey("keydown", "AltLeft", true);
    expect(term.options.macOptionIsMeta).toBe(false);
  });
});
