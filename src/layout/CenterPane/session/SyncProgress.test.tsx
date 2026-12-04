import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ConversationSyncStatus, HistoryIndexingProgress } from "./SyncProgress";

describe("SyncProgress", () => {
  it("shows connecting phase before snapshot sync begins", () => {
    render(
      <ConversationSyncStatus
        state="loading"
        phase="connecting"
        elapsedSec={0}
        retryInSec={null}
        onRetry={vi.fn()}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Connecting to host");
  });

  it("shows elapsed seconds and slow-response hint when synchronization takes several seconds", () => {
    render(
      <ConversationSyncStatus
        state="loading"
        phase="syncing"
        elapsedSec={7}
        retryInSec={null}
        onRetry={vi.fn()}
      />,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toContain("Synchronizing conversation");
    expect(status.textContent).toContain("7s");
    expect(status.textContent).toContain("Waiting for host response");
  });

  it("shows retry countdown and triggers manual retry on failure", () => {
    const onRetry = vi.fn();
    render(
      <ConversationSyncStatus
        state="failed"
        phase="syncing"
        elapsedSec={0}
        retryInSec={5}
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Retrying in 5s");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders a determinate byte progressbar while history indexing reports sourceBytes", () => {
    render(
      <HistoryIndexingProgress
        indexedBytes={50 * 1024 * 1024}
        sourceBytes={100 * 1024 * 1024}
      />,
    );
    const bar = screen.getByRole("progressbar");
    expect(bar.getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByRole("status").textContent).toContain("50%");
    expect(screen.getByRole("status").textContent).toContain("50 MB / 100 MB");
  });

  it("caps partial indexing display at 99% until coverage is complete", () => {
    render(
      <HistoryIndexingProgress
        indexedBytes={100 * 1024 * 1024}
        sourceBytes={100 * 1024 * 1024}
      />,
    );
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("99");
  });

  it("falls back to quiet loading hint when sourceBytes is unavailable", () => {
    render(<HistoryIndexingProgress />);
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Loading conversation");
  });
});
