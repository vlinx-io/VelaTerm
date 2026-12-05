import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("../../../ipc/chat", async original => ({ ...await original<typeof import("../../../ipc/chat")>(), chatSearch: vi.fn(), chatReadCancel: vi.fn() }));
import { chatReadCancel, chatSearch } from "../../../ipc/chat";
import { HistorySearch } from "./HistorySearch";
import { Markdown } from "./markdown";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.mocked(chatSearch).mockReset();
  vi.mocked(chatReadCancel).mockReset().mockResolvedValue();
});
afterEach(cleanup);

it("does not request any history for an empty search", async () => {
  render(<HistorySearch sessionId="s" onLocate={vi.fn()} onClose={vi.fn()} />);
  await new Promise(resolve => setTimeout(resolve, 250));
  expect(chatSearch).not.toHaveBeenCalled();
});

it("reads snippets and cancels the read job when the search closes", async () => {
  vi.mocked(chatSearch).mockResolvedValue({ hits: [{ rowId: "r", snippet: "a needle", offset: 2 }], jobId: "j", coverage: "complete", nextCursor: null, scannedBytes: 10 });
  const locate = vi.fn().mockResolvedValue(undefined);
  const { unmount } = render(<HistorySearch sessionId="s" onLocate={locate} onClose={vi.fn()} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "needle" } });
  await screen.findByText("a needle");
  expect(chatSearch).toHaveBeenCalledWith("s", "needle", undefined);
  fireEvent.click(screen.getByText("a needle"));
  await waitFor(() => expect(locate).toHaveBeenCalledWith({ rowId: "r", snippet: "a needle", offset: 2 }, "needle"));
  unmount();
  expect(chatReadCancel).toHaveBeenCalledWith("s", "j");
});

it("leaves the Enter that confirms IME composition to the input method", async () => {
  vi.mocked(chatSearch).mockResolvedValue({ hits: [{ rowId: "r", snippet: "a needle", offset: 2 }], jobId: "j", coverage: "complete", nextCursor: null, scannedBytes: 10 });
  const locate = vi.fn().mockResolvedValue(undefined);
  render(<HistorySearch sessionId="s" onLocate={locate} onClose={vi.fn()} />);
  const input = screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "needle" } });
  await screen.findByText("a needle");
  locate.mockClear();
  // WebKit reports the confirming Enter with isComposing false and keyCode 229.
  expect(fireEvent.keyDown(input, { key: "Enter", keyCode: 229 })).toBe(true);
  expect(locate).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(locate).toHaveBeenCalledTimes(1));
});

it("continues bounded empty pages and preserves an incomplete coverage result", async () => {
  vi.mocked(chatSearch).mockResolvedValueOnce({ hits: [], jobId: "j", coverage: "partial", nextCursor: "j.1", scannedBytes: 100 })
    .mockResolvedValueOnce({ hits: [], jobId: "j", coverage: "partial", nextCursor: null, scannedBytes: 200 });
  render(<HistorySearch sessionId="s" onLocate={vi.fn()} onClose={vi.fn()} />);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "needle" } });
  await screen.findByText("Loading conversation…");
  expect(chatSearch).toHaveBeenCalledTimes(2);
  expect(chatSearch).toHaveBeenLastCalledWith("s", "needle", "j.1");
  expect(screen.queryByText("No results")).toBeNull();
});

it("auto-polls partial indexing coverage and highlights inline code inside a Markdown table cell", async () => {
  vi.mocked(chatSearch)
    .mockResolvedValueOnce({ hits: [], jobId: "j1", coverage: "partial", nextCursor: null, scannedBytes: 0 })
    .mockResolvedValueOnce({ hits: [{ rowId: "r-table", snippet: "| 9 | `papasound@gmail.com` |", offset: 12 }], jobId: "j2", coverage: "complete", nextCursor: null, scannedBytes: 512 });
  const locate = vi.fn().mockResolvedValue(undefined);
  const scrollRef = createRef<HTMLDivElement>();
  const highlighted = new Map<string, { ranges: Range[] }>();
  const origHighlight = (globalThis as { Highlight?: unknown }).Highlight;
  const origCss = (globalThis as { CSS?: unknown }).CSS;
  class FakeHighlight {
    ranges: Range[];
    constructor(...ranges: Range[]) { this.ranges = ranges; }
  }
  (globalThis as { Highlight?: unknown }).Highlight = FakeHighlight;
  (globalThis as { CSS?: unknown }).CSS = {
    highlights: {
      set: (name: string, h: { ranges: Range[] }) => highlighted.set(name, h),
      delete: (name: string) => highlighted.delete(name),
    },
  };
  try {
    render(
      <div>
        <HistorySearch sessionId="s" scrollRef={scrollRef} onLocate={locate} onClose={vi.fn()} />
        <div ref={scrollRef}>
          <div data-search-id="r-table">
            <Markdown text={"| # | Email |\n|---:|---|\n| 9 | `papasound@gmail.com` |"} />
          </div>
        </div>
      </div>,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "papasound@gmail.com" } });
    await screen.findByText("Loading conversation…");
    await screen.findByText("| 9 | `papasound@gmail.com` |", {}, { timeout: 2500 });
    expect(locate).toHaveBeenCalledWith({ rowId: "r-table", snippet: "| 9 | `papasound@gmail.com` |", offset: 12 }, "papasound@gmail.com");
    await waitFor(() => {
      const entry = [...highlighted.values()][0];
      expect(entry?.ranges).toHaveLength(1);
      expect(entry.ranges[0].startContainer.parentElement?.tagName).toBe("CODE");
      expect(entry.ranges[0].toString()).toBe("papasound@gmail.com");
    });
  } finally {
    (globalThis as { Highlight?: unknown }).Highlight = origHighlight;
    (globalThis as { CSS?: unknown }).CSS = origCss;
  }
});
