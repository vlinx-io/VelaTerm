// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  mergeTabOrder,
  moveTabKey,
  openReorderForMove,
  openTabKey,
  parseTabKey,
  pluginTabKey,
} from "./tabOrder";

describe("unified tab order", () => {
  it("merges newly opened regular and plugin tabs at the right end while keeping existing slots", () => {
    const pFiles = pluginTabKey("explorer", "files");
    const pDir2 = pluginTabKey("explorer", "dir2");

    const step1 = mergeTabOrder([], ["s1"], []);
    expect(step1).toEqual([openTabKey("s1")]);

    const step2 = mergeTabOrder(step1, ["s1"], [pFiles]);
    expect(step2).toEqual([openTabKey("s1"), pFiles]);

    const step3 = mergeTabOrder(step2, ["s1", "doc1"], [pFiles]);
    expect(step3).toEqual([openTabKey("s1"), pFiles, openTabKey("doc1")]);

    const step4 = mergeTabOrder(step3, ["s1", "doc1"], [pFiles, pDir2]);
    expect(step4).toEqual([openTabKey("s1"), pFiles, openTabKey("doc1"), pDir2]);

    // Moving a tab across kinds preserves order and computes the store reorder only when regular-tab order changes.
    const moved = moveTabKey(step4, openTabKey("doc1"), openTabKey("s1"), "before");
    expect(moved).toEqual([openTabKey("doc1"), openTabKey("s1"), pFiles, pDir2]);
    expect(openReorderForMove(["s1", "doc1"], moved, "doc1")).toEqual({ targetId: "s1", side: "before" });
    expect(
      openReorderForMove(["s1", "doc1"], moveTabKey(step3, openTabKey("doc1"), pFiles, "before"), "doc1"),
    ).toBeNull();
  });

  it("parses open and plugin tab keys safely", () => {
    expect(parseTabKey(openTabKey("sess-1"))).toEqual({ kind: "open", id: "sess-1" });
    expect(parseTabKey(pluginTabKey("explorer", "directory:/tmp"))).toEqual({
      kind: "plugin",
      pluginId: "explorer",
      id: "directory:/tmp",
    });
    expect(parseTabKey("plugin:")).toBeNull();
    expect(parseTabKey("invalid")).toBeNull();
  });
});
