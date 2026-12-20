import { describe, expect, it } from "vitest";
import {
  DRAG_ENTRIES_TYPE,
  DRAG_TYPE,
  draggedFileEntries,
  draggedPaths,
  formatChatFileMention,
  formatSpacedChatMentions,
  hasDraggedFiles,
  relativeTo,
  setDraggedFileEntries,
} from "./fileDrop";
import { findFileMention } from "./session/completion";

function mockTransfer(initial: Record<string, string> = {}): DataTransfer {
  const store = new Map<string, string>(Object.entries(initial));
  const transfer = {
    effectAllowed: "uninitialized",
    dropEffect: "none",
    get types() {
      return Array.from(store.keys());
    },
    setData(type: string, value: string) {
      store.set(type, value);
    },
    getData(type: string) {
      return store.get(type) ?? "";
    },
  };
  return transfer as unknown as DataTransfer;
}

describe("fileDrop helpers", () => {
  it("computes relative paths across POSIX, Windows, and mixed separators", () => {
    expect(relativeTo("/repo", "/repo/src/layout")).toBe("src/layout");
    expect(relativeTo("/repo/", "/repo/src/layout")).toBe("src/layout");
    expect(relativeTo("/", "/etc/hosts")).toBe("etc/hosts");
    expect(relativeTo("/repo", "/repo")).toBe("/repo");
    expect(relativeTo("/repo", "/repo-other/src")).toBe("/repo-other/src");
    expect(relativeTo("", "/repo/src")).toBe("/repo/src");
    expect(relativeTo("C:\\repo", "C:\\repo\\src\\app.ts")).toBe("src\\app.ts");
    expect(relativeTo("C:\\repo", "C:\\repo/src/app.ts")).toBe("src/app.ts");
    expect(relativeTo("c:\\repo\\", "C:\\repo\\src")).toBe("src");
  });

  it("serializes structured drag entries alongside the path-only payload without text/plain", () => {
    const transfer = mockTransfer();
    setDraggedFileEntries(transfer, [
      { path: "/repo/src", isDir: true },
      { path: "/repo/README.md", isDir: false },
    ]);
    expect(transfer.effectAllowed).toBe("copy");
    expect(hasDraggedFiles(transfer)).toBe(true);
    expect(transfer.getData("text/plain")).toBe("");
    expect(draggedPaths(transfer)).toEqual(["/repo/src", "/repo/README.md"]);
    expect(draggedFileEntries(transfer)).toEqual([
      { path: "/repo/src", isDir: true },
      { path: "/repo/README.md", isDir: false },
    ]);
  });

  it("falls back to path-only DRAG_TYPE payloads from external file managers", () => {
    const transfer = mockTransfer({
      [DRAG_TYPE]: JSON.stringify(["/repo/docs/", "/repo/README.md"]),
    });
    expect(hasDraggedFiles(transfer)).toBe(true);
    expect(draggedFileEntries(transfer)).toEqual([
      { path: "/repo/docs/", isDir: true },
      { path: "/repo/README.md", isDir: false },
    ]);
    expect(hasDraggedFiles(mockTransfer({ [DRAG_ENTRIES_TYPE]: "[]" }))).toBe(true);
    expect(hasDraggedFiles(mockTransfer({ "text/plain": "hello" }))).toBe(false);
  });

  it("formats directory and file mentions matching composer @ completion", () => {
    expect(formatChatFileMention({ path: "/repo/src/layout", isDir: true }, { cwd: "/repo" })).toBe("@src/layout/");
    expect(formatChatFileMention({ path: "/repo/README.md", isDir: false }, { cwd: "/repo" })).toBe("@README.md");
    expect(formatChatFileMention({ path: "/repo/my folder", isDir: true }, { cwd: "/repo" })).toBe('@"my folder/"');
    expect(formatChatFileMention({ path: "/repo/src/layout", isDir: true }, { cwd: "/repo", absolute: true })).toBe(
      "@/repo/src/layout/",
    );
    expect(formatChatFileMention({ path: "/other/docs", isDir: true }, { cwd: "/repo" })).toBe("@/other/docs/");
    expect(formatChatFileMention({ path: "/repo", isDir: true }, { cwd: "/repo" })).toBe("@/repo/");
    expect(formatChatFileMention({ path: "C:\\repo/src/layout", isDir: true }, { cwd: "C:\\repo" })).toBe(
      "@src/layout/",
    );
    expect(formatChatFileMention({ path: "C:\\other/docs", isDir: true }, { cwd: "C:\\repo" })).toBe(
      "@C:/other/docs/",
    );
  });

  it("inserts spaced mentions without leaving the caret inside an active @ completion query", () => {
    const empty = formatSpacedChatMentions("", 0, 0, [{ path: "/repo/src/layout", isDir: true }], { cwd: "/repo" });
    expect(empty.value).toBe("@src/layout/ ");
    expect(empty.caret).toBe(empty.value.length);
    expect(findFileMention(empty.value, empty.caret)).toBeNull();

    const appended = formatSpacedChatMentions(
      "Refactor",
      8,
      8,
      [{ path: "/repo/src/layout", isDir: true }],
      { cwd: "/repo" },
    );
    expect(appended.value).toBe("Refactor @src/layout/ ");
    expect(findFileMention(appended.value, appended.caret)).toBeNull();

    const middle = formatSpacedChatMentions(
      "Inspect  now",
      8,
      8,
      [{ path: "/repo/src/layout", isDir: true }],
      { cwd: "/repo" },
    );
    expect(middle.value).toBe("Inspect @src/layout/ now");
    expect(middle.caret).toBe("Inspect @src/layout/ ".length);
    expect(findFileMention(middle.value, middle.caret)).toBeNull();

    const beforeNewline = formatSpacedChatMentions(
      "Inspect\nnext line",
      7,
      7,
      [{ path: "/repo/src", isDir: true }, { path: "/repo/README.md", isDir: false }],
      { cwd: "/repo" },
    );
    expect(beforeNewline.value).toBe("Inspect @src/ @README.md \nnext line");
    expect(findFileMention(beforeNewline.value, beforeNewline.caret)).toBeNull();
  });
});
