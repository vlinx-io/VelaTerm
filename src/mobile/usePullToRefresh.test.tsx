import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PULL_THRESHOLD_PX, usePullToRefresh } from "./usePullToRefresh";

function Harness({ onRefresh }: { onRefresh: () => Promise<void> | void }) {
  const ptr = usePullToRefresh({ enabled: true, loading: false, onRefresh });
  return (
    <div>
      <output data-testid="state">{`${ptr.pullDistance}:${ptr.armed}:${ptr.refreshing}`}</output>
      <div data-testid="list" {...ptr.handlers} style={{ height: 200, overflowY: "auto" }}>
        Content
      </div>
    </div>
  );
}

afterEach(cleanup);

describe("usePullToRefresh", () => {
  it("arms past threshold at scrollTop=0 and triggers refresh on release", async () => {
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(<Harness onRefresh={onRefresh} />);
    const list = screen.getByTestId("list");
    Object.defineProperty(list, "scrollTop", { value: 0, writable: true });

    fireEvent.touchStart(list, { touches: [{ clientX: 100, clientY: 50 }] });
    fireEvent.touchMove(list, { touches: [{ clientX: 102, clientY: 90 }] });
    expect(screen.getByTestId("state").textContent).toBe("18:false:false");

    // 50 -> 200 => dy=150 => damped=68 >= PULL_THRESHOLD_PX(56)
    fireEvent.touchMove(list, { touches: [{ clientX: 102, clientY: 200 }] });
    const [dist, armed] = screen.getByTestId("state").textContent!.split(":");
    expect(Number(dist)).toBeGreaterThanOrEqual(PULL_THRESHOLD_PX);
    expect(armed).toBe("true");

    await act(async () => {
      fireEvent.touchEnd(list);
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("state").textContent).toBe("0:false:false");
  });

  it("ignores pulls when scrolled down", () => {
    const onRefresh = vi.fn();
    render(<Harness onRefresh={onRefresh} />);
    const list = screen.getByTestId("list");
    Object.defineProperty(list, "scrollTop", { value: 40, writable: true });

    fireEvent.touchStart(list, { touches: [{ clientX: 100, clientY: 50 }] });
    fireEvent.touchMove(list, { touches: [{ clientX: 100, clientY: 220 }] });
    fireEvent.touchEnd(list);
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
