import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const readTextFileMock = vi.hoisted(() => vi.fn());
const copyTextMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("../ipc/info", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../ipc/info")>();
  return {
    ...actual,
    readTextFile: readTextFileMock,
    copyText: copyTextMock,
  };
});

import { useTermStore } from "../store/termStore";
import { handleMobileBack } from "./backStack";
import { MobileFileSheet } from "./MobileFileSheet";

describe("MobileFileSheet", () => {
  beforeEach(() => {
    readTextFileMock.mockReset();
    copyTextMock.mockClear();
    useTermStore.setState({
      activeTabId: null,
      docTabs: {},
    });
  });

  afterEach(cleanup);

  it("renders Markdown preview and source switch, copies content, and closes on mobile Back", async () => {
    readTextFileMock.mockResolvedValue({
      content: "# Hello Mobile\n\nconst x = 42;",
      mtimeMs: 1,
      truncated: false,
    });

    render(<MobileFileSheet sessionId="s1" />);
    expect(screen.queryByRole("dialog")).toBeNull();

    act(() => {
      useTermStore.getState().openDocTab("/repo/README.md");
    });

    await waitFor(() => expect(screen.getByText("Hello Mobile")).toBeTruthy());
    expect(readTextFileMock).toHaveBeenCalledWith("/repo/README.md");

    // Switch to Source view and verify line table renders
    fireEvent.click(screen.getByText("Source"));
    expect(document.querySelector(".m-code-table")).toBeTruthy();

    // Copy file contents
    fireEvent.click(screen.getByLabelText("Copy"));
    await waitFor(() =>
      expect(copyTextMock).toHaveBeenCalledWith("# Hello Mobile\n\nconst x = 42;"),
    );

    // Mobile Back closes the file sheet cleanly
    act(() => {
      expect(handleMobileBack()).toBe(true);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
