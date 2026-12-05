import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { makeDocTab } from "../../../store/docTab";

const { loadFileBlob, closeTab } = vi.hoisted(() => ({ loadFileBlob: vi.fn(), closeTab: vi.fn() }));
vi.mock("../../../ipc/info", () => ({ loadFileBlob }));
vi.mock("../../../store/termStore", () => ({ useTermStore: (select: (s: unknown) => unknown) => select({ closeTab }) }));
import { VideoDocView } from "./VideoDocView";

beforeEach(() => {
  vi.clearAllMocks();
  loadFileBlob.mockResolvedValue({ blob: new Blob(["video"]), mtimeMs: 1 });
  vi.stubGlobal("URL", Object.assign(URL, {
    createObjectURL: vi.fn().mockReturnValue("blob:video"), revokeObjectURL: vi.fn(),
  }));
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("classifies MP4 paths as read-only video tabs", () => {
  expect(makeDocTab("/tmp/film.MP4")).toMatchObject({ kind: "video", dirty: false });
  expect(makeDocTab("/tmp/film.mp4.txt").kind).toBe("code");
});

it("shows controls without autoplay, pauses on hiding, and releases the URL", async () => {
  const tab = makeDocTab("/tmp/film.mp4");
  const view = render(<VideoDocView tab={tab} hidden={false} />);
  const player = await screen.findByLabelText("film.mp4") as HTMLVideoElement;
  expect(player.controls).toBe(true);
  expect(player.autoplay).toBe(false);
  view.rerender(<VideoDocView tab={tab} hidden />);
  expect(player.pause).toHaveBeenCalled();
  view.unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:video");
});

it("refreshes the file and reports unsupported codecs with retry", async () => {
  const tab = makeDocTab("/tmp/film.mp4");
  const view = render(<VideoDocView tab={tab} hidden={false} />);
  await screen.findByLabelText("film.mp4");
  view.rerender(<VideoDocView tab={{ ...tab, reloadNonce: 1 }} hidden={false} />);
  await waitFor(() => expect(loadFileBlob).toHaveBeenCalledTimes(2));
  fireEvent.error(await screen.findByLabelText("film.mp4"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  fireEvent.click(screen.getByText("Retry"));
  await waitFor(() => expect(loadFileBlob).toHaveBeenCalledTimes(3));
});

it("cancels a pending read when closed", async () => {
  let resolve!: (value: unknown) => void;
  loadFileBlob.mockReturnValue(new Promise((done) => { resolve = done; }));
  const view = render(<VideoDocView tab={makeDocTab("/tmp/film.mp4")} hidden={false} />);
  const cancelled = loadFileBlob.mock.calls[0][2];
  view.unmount();
  expect(cancelled()).toBe(true);
  resolve({ blob: new Blob(["video"]), mtimeMs: 1 });
  await Promise.resolve();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});
