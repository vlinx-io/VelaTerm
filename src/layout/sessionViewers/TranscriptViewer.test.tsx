import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TranscriptMessage } from "../../ipc/commands";
import type { Session } from "../../types";
import { TranscriptViewer } from "./TranscriptViewer";

const codexSession = { id: "codex-archived", kind: "codex", engine: "tui" } as Session;
const citation = [
  "<oai-mem-citation>",
  "<citation_entries>",
  "MEMORY.md:1-2|note=[prior context]",
  "</citation_entries>",
  "<rollout_ids>",
  "</rollout_ids>",
  "</oai-mem-citation>",
].join("\n");

afterEach(() => {
  cleanup();
});

describe("TranscriptViewer", () => {
  it("hides trailing Codex memory citation blocks in archived replies and browse filter", () => {
    const messages: TranscriptMessage[] = [
      { role: "user", text: "Check status", timestamp: null, tools: [] },
      { role: "assistant", text: `All checks passed.\n\n${citation}`, timestamp: null, tools: [] },
    ];
    const { container } = render(<TranscriptViewer session={codexSession} messages={messages} />);
    const bodies = Array.from(container.querySelectorAll(".tv-text")).map((el) => el.textContent);
    expect(bodies).toEqual(["Check status", "All checks passed."]);

    const search = screen.getByRole("textbox");
    fireEvent.change(search, { target: { value: "oai-mem-citation" } });
    expect(container.querySelectorAll(".tv-text")).toHaveLength(0);
  });
});
