import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { FontCatalog } from "../../platform/types";

const { catalogCall } = vi.hoisted(() => ({ catalogCall: vi.fn() }));
vi.mock("../../platform", () => ({ platform: { fonts: { catalog: catalogCall } } }));
vi.mock("../../ipc/transport", async (original) => ({
  ...await original<typeof import("../../ipc/transport")>(),
  invoke: vi.fn().mockResolvedValue(undefined),
  listen: vi.fn().mockResolvedValue(() => {}),
}));
vi.mock("../../ipc/settingsSync", () => ({ pushSetting: vi.fn() }));

import { PopoverHiddenBoundary } from "../../components/ui/popover";
import { setLang } from "../../i18n";
import { loadSettings, SETTINGS_KEY, visualOf } from "../../store/settings";
import { useTermStore } from "../../store/termStore";
import { applyVisual } from "../../theme";
import { PaneFontButton } from "./PaneFontButton";

const catalog: FontCatalog = {
  families: ["JetBrains Mono", "Menlo", "Avenir Next"],
  systemFontsAvailable: true,
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal("OffscreenCanvas", class {
    getContext() { return { font: "", measureText: () => ({ fontBoundingBoxAscent: 13, fontBoundingBoxDescent: 4 }) }; }
  });
  localStorage.removeItem(SETTINGS_KEY);
  useTermStore.setState(loadSettings());
  applyVisual(visualOf(loadSettings()));
  setLang("en");
  catalogCall.mockReset().mockResolvedValue(catalog);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("loads the system font catalog lazily only when the popover opens", async () => {
  render(<PaneFontButton mode="chat" />);
  expect(catalogCall).not.toHaveBeenCalled();

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Conversation font settings" }));
  });
  expect(catalogCall).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("dialog", { name: "Conversation font settings" })).toBeTruthy();
});

it("updates and resets conversation typography without altering terminal typography", async () => {
  render(<PaneFontButton mode="chat" />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Conversation font settings" }));
  });

  const dialog = screen.getByRole("dialog", { name: "Conversation font settings" });

  // Pick a conversation font family and verify the outer popover stays open.
  fireEvent.click(within(dialog).getByRole("combobox", { name: "Conversation font" }));
  fireEvent.click(screen.getByRole("option", { name: "Avenir Next" }));
  expect(useTermStore.getState().chatFontFamily).toBe("Avenir Next");
  expect(screen.getByRole("dialog", { name: "Conversation font settings" })).toBeTruthy();

  // Adjust size, line height, and letter spacing.
  const sizeGroup = within(dialog).getByRole("group", { name: "Conversation font size" });
  fireEvent.click(within(sizeGroup).getByTitle("Larger"));
  expect(useTermStore.getState().chatFontSize).toBe(14);
  expect(document.documentElement.style.getPropertyValue("--chat-fs")).toBe("14px");

  const lineHeightGroup = within(dialog).getByRole("group", { name: "Conversation line height" });
  fireEvent.click(within(lineHeightGroup).getByTitle("Larger"));
  expect(useTermStore.getState().chatLineHeight).toBe(1.3);

  const spacingGroup = within(dialog).getByRole("group", { name: "Conversation letter spacing" });
  fireEvent.click(within(spacingGroup).getByTitle("Larger"));
  expect(useTermStore.getState().chatLetterSpacing).toBe(0.1);

  // Terminal settings stay untouched.
  expect(useTermStore.getState()).toMatchObject({
    termFontFamily: null,
    termFontSize: 13,
    termLineHeight: 1.2,
  });

  // Reset restores all conversation typography defaults.
  fireEvent.click(within(dialog).getByRole("button", { name: "Restore default fonts" }));
  expect(useTermStore.getState()).toMatchObject({
    chatFontFamily: null,
    chatCodeFontFamily: null,
    chatFontSize: null,
    chatLineHeight: 1.2,
    chatLetterSpacing: null,
  });
});

it("updates and resets terminal typography without altering conversation typography", async () => {
  render(<PaneFontButton mode="terminal" />);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Terminal font settings" }));
  });

  const dialog = screen.getByRole("dialog", { name: "Terminal font settings" });

  fireEvent.click(within(dialog).getByRole("combobox", { name: "Terminal font" }));
  fireEvent.click(screen.getByRole("option", { name: "Menlo" }));
  expect(useTermStore.getState().termFontFamily).toBe("Menlo");

  const sizeGroup = within(dialog).getByRole("group", { name: "Terminal size" });
  fireEvent.click(within(sizeGroup).getByTitle("Larger"));
  expect(useTermStore.getState().termFontSize).toBe(13.5);

  const lineHeightGroup = within(dialog).getByRole("group", { name: "Terminal line height" });
  fireEvent.click(within(lineHeightGroup).getByTitle("Larger"));
  expect(useTermStore.getState().termLineHeight).toBe(1.3);

  expect(useTermStore.getState()).toMatchObject({
    chatFontFamily: null,
    chatFontSize: null,
    chatLineHeight: 1.2,
  });

  fireEvent.click(within(dialog).getByRole("button", { name: "Restore default fonts" }));
  expect(useTermStore.getState()).toMatchObject({
    termFontFamily: null,
    termFontSize: 13,
    termLineHeight: 1.2,
  });
});

it("closes when its kept-alive pane becomes hidden and stays closed when shown again", async () => {
  const view = render(
    <PopoverHiddenBoundary hidden={false}>
      <PaneFontButton mode="terminal" />
    </PopoverHiddenBoundary>,
  );

  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Terminal font settings" }));
  });
  expect(screen.getByRole("dialog", { name: "Terminal font settings" })).toBeTruthy();

  view.rerender(
    <PopoverHiddenBoundary hidden={true}>
      <PaneFontButton mode="terminal" />
    </PopoverHiddenBoundary>,
  );
  expect(screen.queryByRole("dialog", { name: "Terminal font settings" })).toBeNull();

  view.rerender(
    <PopoverHiddenBoundary hidden={false}>
      <PaneFontButton mode="terminal" />
    </PopoverHiddenBoundary>,
  );
  expect(screen.queryByRole("dialog", { name: "Terminal font settings" })).toBeNull();
});
