import { describe, expect, it } from "vitest";
import { detectAmp } from "./screenDetect";

// Bottom of Amp's input box, captured from a real session.
const box = (edge: string) =>
  ["╭──────────────────────────── $···· ─ opus 5.5 ─╮", "│                                            │", edge].join("\n");

describe("detectAmp", () => {
  it("reads the status label on the input box's bottom edge as working", () => {
    for (const label of ["∼ Sending", "∼ Streaming", "∼ Running Tool", "≈ Thinking", "~ Streamig"]) {
      const result = detectAmp(box(`╰ ${label} ───────────────── /tmp/project (master) ─╯`));
      expect(result.state, label).toBe("working");
      expect(result.visibleWorking, label).toBe(true);
    }
  });
  it("reads the plain input box as idle once the label is gone", () => {
    const result = detectAmp(box("╰───────────────────────────── /tmp/project (master) ─╯"));
    expect(result.state).toBe("waiting");
    expect(result.visibleIdle).toBe(true);
  });
  it("ignores tree glyphs and earlier borders above an idle bottom prompt box", () => {
    const screen = [
      "├─ src/lib.rs",
      "╰─ src/main.rs",
      "╰ subagent output",
      box("╰ ∼ Streaming ───────────────── /tmp/project (master) ─╯"),
      box("╰───────────────────────────── /tmp/project (master) ─╯"),
    ].join("\n");
    const result = detectAmp(screen);
    expect(result.state).toBe("waiting");
    expect(result.visibleIdle).toBe(true);
  });
  it("stays neutral on a screen it does not recognise", () => {
    const result = detectAmp("some other screen");
    expect(result).toMatchObject({ state: "working", visibleWorking: false, visibleIdle: false, visibleBlocker: false });
  });
});
