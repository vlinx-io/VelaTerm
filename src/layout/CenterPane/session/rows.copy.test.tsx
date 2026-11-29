import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { platform } from "../../../platform";
import { MessageBubble } from "./rows";
import { appendQuotedDraft, formatQuotedMarkdown, MessageQuoteContext } from "./useMessageCopyMenu";

vi.mock("../../../platform/env", () => ({ env: { isTauri: false, isElectron: false, isWeb: true } }));

const TEXT = "Saved to `marketing/reddit/post-body.md`, **checked**.";

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  cleanup();
  vi.restoreAllMocks();
});

function renderAndSelect() {
  const { container } = render(<MessageBubble who="Claude" isUser={false} text={TEXT} />);
  const body = container.querySelector(".sv-msg-body")!;
  const range = document.createRange();
  range.selectNodeContents(body);
  window.getSelection()!.addRange(range);
  return body;
}

it("writes displayed text on copy and keeps the rich flavor", () => {
  const body = renderAndSelect();
  const setData = vi.fn();
  fireEvent.copy(body, { clipboardData: { setData } });
  expect(setData).toHaveBeenCalledWith("text/plain", "Saved to marketing/reddit/post-body.md, checked.");
  expect(setData).toHaveBeenCalledWith("text/html", expect.stringContaining("<code>marketing/reddit/post-body.md</code>"));
});

it("offers the Markdown source from the selection's context menu", () => {
  const writeText = vi.spyOn(platform.clipboard, "writeText").mockResolvedValue();
  const body = renderAndSelect();
  fireEvent.contextMenu(body);
  fireEvent.click(screen.getByText("Copy as Markdown"));
  expect(writeText).toHaveBeenCalledWith(TEXT, { reportFailure: true });
  expect(screen.queryByText("Copy as Markdown")).toBeNull();
});

it("copies through the native copy path from the context menu", () => {
  const execCommand = vi.fn(() => true);
  Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });
  const body = renderAndSelect();
  fireEvent.contextMenu(body);
  fireEvent.click(screen.getByText("Copy"));
  expect(execCommand).toHaveBeenCalledWith("copy");
  Reflect.deleteProperty(document, "execCommand");
});

it("offers only the entire message without a selection", () => {
  const writeText = vi.spyOn(platform.clipboard, "writeText").mockResolvedValue();
  const { container } = render(<MessageBubble who="Claude" isUser={false} text={TEXT} />);
  fireEvent.contextMenu(container.querySelector(".sv-msg-body")!);
  expect(screen.queryByText("Copy as Markdown")).toBeNull();
  fireEvent.click(screen.getByText("Copy Entire Message"));
  expect(writeText).toHaveBeenCalledWith(TEXT, { reportFailure: true });
});

it("keeps the entire message available beside a selection", () => {
  const body = renderAndSelect();
  fireEvent.contextMenu(body);
  expect(screen.getByText("Copy as Markdown")).toBeTruthy();
  expect(screen.getByText("Copy Entire Message")).toBeTruthy();
});

it("shows no menu when the message cannot be copied and nothing is selected", () => {
  const { container } = render(<MessageBubble who="Claude" isUser={false} text={TEXT} copyAvailable={false} />);
  fireEvent.contextMenu(container.querySelector(".sv-msg-body")!);
  expect(screen.queryByRole("menu")).toBeNull();
});

it("quotes the selected Markdown into the reply composer when quote context is provided", () => {
  const onQuote = vi.fn();
  const { container } = render(
    <MessageQuoteContext.Provider value={onQuote}>
      <MessageBubble who="Antigravity" isUser={false} text={TEXT} />
    </MessageQuoteContext.Provider>,
  );
  const body = container.querySelector(".sv-msg-body")!;
  const range = document.createRange();
  range.selectNodeContents(body);
  window.getSelection()!.addRange(range);
  fireEvent.contextMenu(body);
  fireEvent.click(screen.getByText("Quote in Reply"));
  expect(onQuote).toHaveBeenCalledWith(TEXT);
});

it("formats multi-paragraph Markdown quotes cleanly and appends onto existing drafts", () => {
  expect(formatQuotedMarkdown("First line\n\nSecond line\n")).toBe("> First line\n>\n> Second line");
  expect(appendQuotedDraft("", "Hello")).toBe("> Hello\n\n");
  expect(appendQuotedDraft("Existing draft  \n", "Line 1\nLine 2")).toBe("Existing draft\n\n> Line 1\n> Line 2\n\n");
});
