import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { mockEnv, openDocTab, openBrowserTab } = vi.hoisted(() => ({
  mockEnv: { isTauri: true, isElectron: false, isBrowser: false, isRemoteWindow: false, hasNativeHost: true },
  openDocTab: vi.fn(),
  openBrowserTab: vi.fn(),
}));
vi.mock("../../../platform", () => ({
  platform: {
    env: mockEnv,
    opener: { openExternal: vi.fn(), openPath: vi.fn() },
    clipboard: { writeText: vi.fn() },
  },
}));
vi.mock("../../../store/termStore", () => ({ useTermStore: { getState: () => ({ openDocTab, openBrowserTab }) } }));

import { platform } from "../../../platform";
import { Markdown } from "./markdown";
import { resolveSessionLink, SessionLinkDirectory } from "./links";

beforeEach(() => {
  vi.clearAllMocks();
  mockEnv.isTauri = true;
  mockEnv.isElectron = false;
  mockEnv.isBrowser = false;
  mockEnv.isRemoteWindow = false;
  mockEnv.hasNativeHost = true;
  vi.mocked(platform.opener.openExternal).mockResolvedValue(undefined);
  vi.mocked(platform.opener.openPath).mockResolvedValue(undefined);
  vi.mocked(platform.clipboard.writeText).mockResolvedValue(undefined);
});
afterEach(cleanup);

it("opens the screenshot link in an application document tab instead of navigating to a web path", () => {
  render(<Markdown text="[查看对照截图](/tmp/vlx-chinese-font-comparison.png)" />);
  const link = screen.getByRole("link", { name: "查看对照截图" });
  expect(link.getAttribute("href")).toBe("/tmp/vlx-chinese-font-comparison.png");
  expect(fireEvent.click(link)).toBe(false);
  expect(openDocTab).toHaveBeenCalledWith("/tmp/vlx-chinese-font-comparison.png");
  expect(platform.opener.openExternal).not.toHaveBeenCalled();
});

it("resolves a relative file using its containing session's directory", () => {
  render(<SessionLinkDirectory.Provider value="/work/project">
    <Markdown text="[设计文档](<docs/中文 design.md>)" />
  </SessionLinkDirectory.Provider>);
  fireEvent.click(screen.getByRole("link"));
  expect(openDocTab).toHaveBeenCalledWith("/work/project/docs/中文 design.md");
});

it.each([
  ["file:///tmp/hello%20world.png", undefined, "/tmp/hello world.png"],
  ["/work/app.ts:12:3", undefined, "/work/app.ts"],
  ["../README.md#L12-L15", "/work/src", "/work/README.md"],
  ["C:\\work\\中文.png", undefined, "C:/work/中文.png"],
  ["file:///C:/work/a.png", undefined, "C:/work/a.png"],
  ["/F:/dev/三国完全版/AGENTS.md", undefined, "F:/dev/三国完全版/AGENTS.md"],
  ["file:///F%3A/dev/%E4%B8%89%E5%9B%BD%E5%AE%8C%E5%85%A8%E7%89%88/AGENTS.md", undefined, "F:/dev/三国完全版/AGENTS.md"],
  ["docs/a.md", "C:\\work", "C:/work/docs/a.md"],
])("resolves the local reference %s", (href, cwd, path) => {
  expect(resolveSessionLink(href, cwd)).toEqual({ kind: "file", path });
});

it("uses the platform opener for web links, including clicks on formatted labels", () => {
  render(<Markdown text="[**官网**](https://example.com/docs?a=1#intro)" />);
  fireEvent.click(screen.getByText("官网"));
  expect(platform.opener.openExternal).toHaveBeenCalledWith("https://example.com/docs?a=1#intro");
  expect(openDocTab).not.toHaveBeenCalled();
});

it("reports an opener failure with a readable message instead of the raw error", async () => {
  vi.mocked(platform.opener.openExternal).mockRejectedValue(new Error("Command plugin:opener|open_url not allowed by ACL"));
  render(<Markdown text="[官网](https://example.com)" />);
  fireEvent.click(screen.getByRole("link"));
  const alert = (await screen.findByRole("alert")).textContent;
  expect(alert).toContain("Could not open this link");
  expect(alert).not.toContain("ACL");
});

it("routes a middle click on a file to the application viewer", () => {
  render(<Markdown text="[截图](/tmp/a.png)" />);
  fireEvent(screen.getByRole("link"), new MouseEvent("auxclick", { bubbles: true, cancelable: true, button: 1 }));
  expect(openDocTab).toHaveBeenCalledTimes(1);
});

it.each(["javascript:alert(1)", "data:text/html,test", "custom:command", "/tmp/a%00.png"])(
  "does not activate unsafe link %s", (href) => {
    expect(resolveSessionLink(href, "/work")).toBeNull();
  },
);

it("offers opening a file link with the system default app on desktop", () => {
  render(<SessionLinkDirectory.Provider value="/Users/vlinx/Desktop">
    <Markdown text="[演讲稿.docx](演讲稿.docx)" />
  </SessionLinkDirectory.Provider>);
  fireEvent.contextMenu(screen.getByRole("link", { name: "演讲稿.docx" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Open with default app" }));
  expect(platform.opener.openPath).toHaveBeenCalledWith("/Users/vlinx/Desktop/演讲稿.docx");
  expect(openDocTab).not.toHaveBeenCalled();
});

it("offers opening a file link with the system default app in Electron", () => {
  mockEnv.isTauri = false;
  mockEnv.isElectron = true;
  render(<Markdown text="[report.docx](/tmp/report.docx)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "report.docx" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Open with default app" }));
  expect(platform.opener.openPath).toHaveBeenCalledWith("/tmp/report.docx");
});

it("omits opening with the default app in browser and remote windows", () => {
  mockEnv.isTauri = false;
  mockEnv.isElectron = false;
  mockEnv.isBrowser = true;
  mockEnv.isRemoteWindow = true;
  render(<Markdown text="[report.docx](/tmp/report.docx)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "report.docx" }));
  expect(screen.queryByRole("menuitem", { name: "Open with default app" })).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Copy link" }));
  expect(platform.clipboard.writeText).toHaveBeenCalledWith("/tmp/report.docx");
});

it("omits opening with the default app for external web links", () => {
  render(<Markdown text="[官网](https://example.com)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "官网" }));
  expect(screen.queryByRole("menuitem", { name: "Open with default app" })).toBeNull();
  expect(screen.getByRole("menuitem", { name: "Copy link" })).toBeTruthy();
});

it("offers opening a file link in VelaTerm from the context menu on desktop and browser/remote", () => {
  render(<SessionLinkDirectory.Provider value="/Users/vlinx/Desktop">
    <Markdown text="[b2-demo.mp4](b2-demo.mp4)" />
  </SessionLinkDirectory.Provider>);
  fireEvent.contextMenu(screen.getByRole("link", { name: "b2-demo.mp4" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Open in VelaTerm" }));
  expect(openDocTab).toHaveBeenCalledWith("/Users/vlinx/Desktop/b2-demo.mp4");
  expect(platform.opener.openPath).not.toHaveBeenCalled();

  openDocTab.mockClear();
  mockEnv.isTauri = false;
  mockEnv.isBrowser = true;
  mockEnv.isRemoteWindow = true;
  cleanup();
  render(<Markdown text="[report.md](/tmp/report.md)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "report.md" }));
  expect(screen.queryByRole("menuitem", { name: "Open with default app" })).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Open in VelaTerm" }));
  expect(openDocTab).toHaveBeenCalledWith("/tmp/report.md");
});

it("offers opening web links in VelaTerm's built-in browser on desktop, and omits it for unsupported targets", () => {
  render(<Markdown text="[官网](https://example.com)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "官网" }));
  expect(screen.queryByRole("menuitem", { name: "Open with default app" })).toBeNull();
  fireEvent.click(screen.getByRole("menuitem", { name: "Open in VelaTerm" }));
  expect(openBrowserTab).toHaveBeenCalledWith("https://example.com/");
  expect(platform.opener.openExternal).not.toHaveBeenCalled();

  cleanup();
  render(<Markdown text="[artifact](https://claude.ai/artifact/abc123)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "artifact" }));
  expect(screen.queryByRole("menuitem", { name: "Open in VelaTerm" })).toBeNull();

  cleanup();
  render(<Markdown text="[email](mailto:test@example.com)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "email" }));
  expect(screen.queryByRole("menuitem", { name: "Open in VelaTerm" })).toBeNull();

  cleanup();
  render(<Markdown text="[section](#intro)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "section" }));
  expect(screen.queryByRole("menuitem", { name: "Open in VelaTerm" })).toBeNull();

  cleanup();
  mockEnv.isTauri = false;
  mockEnv.isBrowser = true;
  render(<Markdown text="[官网](https://example.com)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "官网" }));
  expect(screen.queryByRole("menuitem", { name: "Open in VelaTerm" })).toBeNull();
  expect(screen.getByRole("menuitem", { name: "Copy link" })).toBeTruthy();
});

it("reports a default-app open failure with a readable message instead of the raw error", async () => {
  vi.mocked(platform.opener.openPath).mockRejectedValue(new Error("forbidden path: /tmp/report.docx"));
  render(<Markdown text="[report.docx](/tmp/report.docx)" />);
  fireEvent.contextMenu(screen.getByRole("link", { name: "report.docx" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Open with default app" }));
  const alert = (await screen.findByRole("alert")).textContent;
  expect(alert).toContain("Could not open this file with the default app");
  expect(alert).not.toContain("forbidden path");
});
