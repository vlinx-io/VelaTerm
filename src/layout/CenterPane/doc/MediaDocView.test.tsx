// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeDocTab, mediaKindOf } from "../../../store/docTab";

const mocks = vi.hoisted(() => ({
  mediaGrant: vi.fn(),
  mediaRenew: vi.fn(),
  mediaRevoke: vi.fn(),
  statFile: vi.fn(),
  openPath: vi.fn(),
  closeTab: vi.fn(),
}));

vi.mock("../../../ipc/media", () => ({
  mediaGrant: (...args: unknown[]) => mocks.mediaGrant(...args),
  mediaRenew: (...args: unknown[]) => mocks.mediaRenew(...args),
  mediaRevoke: (...args: unknown[]) => mocks.mediaRevoke(...args),
  mediaUrl: (grant: { grantId: string; name: string }, nonce: number) =>
    `vlxmedia://localhost/${grant.grantId}/${grant.name}?__vlx_r=${nonce}`,
}));

vi.mock("../../../ipc/info", () => ({
  statFile: (...args: unknown[]) => mocks.statFile(...args),
}));

vi.mock("../../../platform", () => ({
  env: { isTauri: true, isElectron: false, isBrowser: false },
  platform: {
    opener: {
      openPath: (...args: unknown[]) => mocks.openPath(...args),
      openExternal: vi.fn(),
      revealPath: vi.fn(),
    },
  },
}));

vi.mock("../../../store/termStore", () => ({
  useTermStore: (selector: (s: { closeTab: typeof mocks.closeTab }) => unknown) =>
    selector({ closeTab: mocks.closeTab }),
}));

import { fmtDuration, MediaDocView } from "./MediaDocView";

describe("MediaDocView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mediaRevoke.mockResolvedValue(undefined);
    mocks.mediaRenew.mockResolvedValue(true);
    mocks.statFile.mockResolvedValue({ mtimeMs: 1000, size: 2_097_152 });
    mocks.openPath.mockResolvedValue(undefined);
    // jsdom does not implement HTMLMediaElement.pause/load natively.
    Object.defineProperty(HTMLMediaElement.prototype, "pause", {
      configurable: true,
      value: vi.fn(),
    });
    Object.defineProperty(HTMLMediaElement.prototype, "load", {
      configurable: true,
      value: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("classifies video and audio extensions", () => {
    expect(mediaKindOf("/out/clip.mp4")).toBe("video");
    expect(mediaKindOf("C:\\videos\\intro.MOV")).toBe("video");
    expect(mediaKindOf("/audio/voice.mp3")).toBe("audio");
    expect(mediaKindOf("/audio/track.m4a")).toBe("audio");
    expect(mediaKindOf("/docs/readme.md")).toBeNull();
  });

  it("formats media durations cleanly", () => {
    expect(fmtDuration(0)).toBeNull();
    expect(fmtDuration(NaN)).toBeNull();
    expect(fmtDuration(65)).toBe("1:05");
    expect(fmtDuration(3661)).toBe("1:01:01");
  });

  it("renders a video player with granted URL, metadata, external-open button, and revokes on unmount", async () => {
    mocks.mediaGrant.mockResolvedValueOnce({
      grantId: "g-video-1",
      name: "outro.mp4",
      mime: "video/mp4",
      size: 2_097_152,
      mtimeMs: 1000,
    });
    const tab = makeDocTab("/tmp/outro.mp4");
    const { container, unmount } = render(<MediaDocView tab={tab} hidden={false} />);

    const video = await waitFor(() => {
      const el = container.querySelector("video");
      expect(el).not.toBeNull();
      return el!;
    });
    expect(video.getAttribute("src")).toBe("vlxmedia://localhost/g-video-1/outro.mp4?__vlx_r=1");

    Object.defineProperty(video, "videoWidth", { configurable: true, value: 1920 });
    Object.defineProperty(video, "videoHeight", { configurable: true, value: 1080 });
    Object.defineProperty(video, "duration", { configurable: true, value: 83 });
    fireEvent.loadedMetadata(video);

    expect(screen.getByText("1920×1080 · 1:23 · 2.0 MB")).toBeTruthy();

    fireEvent.click(screen.getByTitle("Open with default app"));
    expect(mocks.openPath).toHaveBeenCalledWith("/tmp/outro.mp4");

    unmount();
    expect(mocks.mediaRevoke).toHaveBeenCalledWith("g-video-1");
  });

  it("renders an audio card for audio files", async () => {
    mocks.mediaGrant.mockResolvedValueOnce({
      grantId: "g-audio-1",
      name: "narration.mp3",
      mime: "audio/mpeg",
      size: 512_000,
      mtimeMs: 1000,
    });
    const tab = makeDocTab("/tmp/narration.mp3");
    const { container } = render(<MediaDocView tab={tab} hidden={false} />);

    const audio = await waitFor(() => {
      const el = container.querySelector("audio");
      expect(el).not.toBeNull();
      return el!;
    });
    expect(audio.getAttribute("src")).toBe("vlxmedia://localhost/g-audio-1/narration.mp3?__vlx_r=1");
  });

  it("re-issues a fresh grant when reloadNonce increments", async () => {
    mocks.mediaGrant
      .mockResolvedValueOnce({
        grantId: "g-1",
        name: "clip.mp4",
        mime: "video/mp4",
        size: 1024,
        mtimeMs: 1000,
      })
      .mockResolvedValueOnce({
        grantId: "g-2",
        name: "clip.mp4",
        mime: "video/mp4",
        size: 2048,
        mtimeMs: 2000,
      });

    const tab = makeDocTab("/tmp/clip.mp4");
    const { container, rerender } = render(<MediaDocView tab={tab} hidden={false} />);
    await waitFor(() => expect(container.querySelector("video")?.getAttribute("src")).toContain("g-1"));

    rerender(<MediaDocView tab={{ ...tab, reloadNonce: 1 }} hidden={false} />);
    await waitFor(() => expect(container.querySelector("video")?.getAttribute("src")).toContain("g-2"));
    expect(mocks.mediaRevoke).toHaveBeenCalledWith("g-1");
  });

  it("shows a user-friendly playback error and does not leak raw backend errors", async () => {
    mocks.mediaGrant.mockRejectedValueOnce(new Error("EACCES: internal rust path /secret"));
    const tab = makeDocTab("/tmp/broken.mp4");
    render(<MediaDocView tab={tab} hidden={false} />);

    const msg = await screen.findByText("Could not load this media file. It may have been moved or removed.");
    expect(msg).toBeTruthy();
    expect(screen.queryByText(/EACCES/)).toBeNull();
  });

  it("shows a friendly codec error when the video element fails to decode", async () => {
    mocks.mediaGrant.mockResolvedValueOnce({
      grantId: "g-err",
      name: "hevc.mp4",
      mime: "video/mp4",
      size: 1024,
      mtimeMs: 1000,
    });
    const tab = makeDocTab("/tmp/hevc.mp4");
    const { container } = render(<MediaDocView tab={tab} hidden={false} />);

    const video = await waitFor(() => {
      const el = container.querySelector("video");
      expect(el).not.toBeNull();
      return el!;
    });
    fireEvent.error(video);

    expect(
      await screen.findByText("Cannot play this media file in VelaTerm (unsupported format or codec)."),
    ).toBeTruthy();
  });

  it("renders an inline PDF iframe without sandbox and shows file size", async () => {
    mocks.mediaGrant.mockResolvedValueOnce({
      grantId: "g-pdf-1",
      name: "report.pdf",
      mime: "application/pdf",
      size: 1_572_864,
      mtimeMs: 1000,
    });
    const tab = makeDocTab("/tmp/report.pdf");
    expect(tab.kind).toBe("pdf");
    const { container } = render(<MediaDocView tab={tab} hidden={false} />);

    const frame = await waitFor(() => {
      const el = container.querySelector("iframe");
      expect(el).not.toBeNull();
      return el!;
    });
    expect(frame.getAttribute("src")).toBe("vlxmedia://localhost/g-pdf-1/report.pdf?__vlx_r=1");
    expect(frame.getAttribute("sandbox")).toBeNull();
    expect(screen.getByText("1.5 MB")).toBeTruthy();
  });
});
