import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../i18n/locales/en";
import type { PluginSummary } from "../../ipc/plugins";
import { PluginsPanel } from "./PluginsPanel";

const state = vi.hoisted(() => ({
  plugins: [] as PluginSummary[],
  capabilities: vi.fn(),
  installArchive: vi.fn(),
  linkDev: vi.fn(),
  reload: vi.fn(),
  setEnabled: vi.fn(),
  uninstall: vi.fn(),
  refresh: vi.fn(),
  pickDirectory: vi.fn(),
  isTauri: false,
}));

vi.mock("../../ipc/plugins", () => ({
  pluginCapabilities: state.capabilities,
  pluginInstallArchive: state.installArchive,
  pluginLinkDev: state.linkDev,
  pluginReload: state.reload,
  pluginSetEnabled: state.setEnabled,
  pluginUninstall: state.uninstall,
}));

vi.mock("../../plugins/host", () => ({
  usePlugins: () => state.plugins,
  refreshPlugins: state.refresh,
}));

vi.mock("../../plugins/PluginViews", () => ({
  PluginIcon: () => <svg data-testid="plugin-icon" />,
}));

vi.mock("../../platform", () => ({
  env: {
    get isTauri() { return state.isTauri; },
    isBrowser: false,
    isElectron: false,
    hasNativeHost: false,
  },
  platform: { dialog: { pickFile: vi.fn(), pickDirectory: state.pickDirectory } },
}));

vi.mock("../../i18n", () => ({
  useT: () => (key: keyof typeof en, ...args: unknown[]) => {
    const value = en[key];
    return typeof value === "function" ? Reflect.apply(value, null, args) : value;
  },
}));

const samplePlugin: PluginSummary = {
  id: "demo.plugin",
  name: "Demo Plugin",
  version: "1.0.0",
  description: "Example plugin",
  source: "installed",
  path: "/tmp/demo",
  enabled: true,
  status: "running",
  lastError: null,
  revision: 1,
  hasBackend: true,
  ui: null,
  commands: [],
  secretCommands: [],
  cli: ["vdemo"],
  ptySchemes: [],
  skills: [],
  installedAt: 0,
};

beforeEach(() => {
  vi.clearAllMocks();
  state.plugins = [];
  state.isTauri = false;
  state.capabilities.mockResolvedValue({ editable: true });
  state.refresh.mockResolvedValue(undefined);
});

afterEach(cleanup);

it("uses shadcn Button and Input primitives for top action bar and manual path controls", async () => {
  render(<PluginsPanel />);

  const installBtn = await screen.findByRole("button", { name: "Install from Archive…" });
  const linkBtn = screen.getByRole("button", { name: "Link Local Plugin…" });
  const refreshBtn = screen.getByRole("button", { name: "Refresh" });

  expect(installBtn.getAttribute("data-slot")).toBe("button");
  expect(installBtn.getAttribute("data-variant")).toBe("default");
  expect(linkBtn.getAttribute("data-slot")).toBe("button");
  expect(linkBtn.getAttribute("data-variant")).toBe("outline");
  expect(refreshBtn.getAttribute("data-slot")).toBe("button");

  fireEvent.click(installBtn);

  const input = screen.getByPlaceholderText("/path/to/plugin.vlxplugin");
  const confirmBtn = screen.getByRole("button", { name: en["common.confirm"] });
  const cancelBtn = screen.getByRole("button", { name: en["common.cancel"] });

  expect(input.getAttribute("data-slot")).toBe("input");
  expect(confirmBtn.getAttribute("data-slot")).toBe("button");
  expect(confirmBtn.getAttribute("data-variant")).toBe("default");
  expect(cancelBtn.getAttribute("data-slot")).toBe("button");
  expect(cancelBtn.getAttribute("data-variant")).toBe("outline");
});

it("opens a modal confirmation dialog above SettingsModal instead of rendering inline", async () => {
  state.plugins = [samplePlugin];
  state.uninstall.mockResolvedValue({ ok: true });
  const parentKeyDown = vi.fn();
  const { container } = render(
    <div onKeyDown={parentKeyDown}>
      <PluginsPanel />
    </div>,
  );

  const disableBtn = await screen.findByRole("button", { name: "Disable" });
  const reloadBtn = screen.getByRole("button", { name: "Reload" });
  const uninstallBtn = screen.getByRole("button", { name: "Uninstall" });

  expect(disableBtn.getAttribute("data-slot")).toBe("button");
  expect(reloadBtn.getAttribute("data-slot")).toBe("button");
  expect(uninstallBtn.getAttribute("data-slot")).toBe("button");
  expect(uninstallBtn.getAttribute("data-variant")).toBe("destructive-outline");

  fireEvent.click(uninstallBtn);

  const dialog = screen.getByRole("dialog");
  expect(container.contains(dialog)).toBe(false);
  expect(dialog.className).toContain("z-[1201]");
  expect(document.querySelector('[data-slot="dialog-overlay"]')?.className).toContain("z-[1200]");

  const confirmUninstallBtn = within(dialog).getByRole("button", { name: "Uninstall" });
  const cancelBtn = within(dialog).getByRole("button", { name: "Cancel" });

  expect(confirmUninstallBtn.getAttribute("data-slot")).toBe("button");
  expect(confirmUninstallBtn.getAttribute("data-variant")).toBe("destructive");
  expect(cancelBtn.getAttribute("data-slot")).toBe("button");
  expect(cancelBtn.getAttribute("data-variant")).toBe("outline");

  // Pressing Escape inside the dialog must not bubble to an enclosing modal (SettingsModal).
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(parentKeyDown).not.toHaveBeenCalled();
  await vi.waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // Reopen, toggle removeData, and confirm uninstall.
  fireEvent.click(screen.getByRole("button", { name: "Uninstall" }));
  const reopened = screen.getByRole("dialog");
  fireEvent.click(within(reopened).getByRole("checkbox"));
  fireEvent.click(within(reopened).getByRole("button", { name: "Uninstall" }));

  await vi.waitFor(() => {
    expect(state.uninstall).toHaveBeenCalledWith("demo.plugin", true);
    expect(state.refresh).toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

it("keeps the uninstall dialog open and shows the error when uninstall fails", async () => {
  state.plugins = [samplePlugin];
  state.uninstall.mockRejectedValue(new Error("permission denied"));
  render(<PluginsPanel />);

  fireEvent.click(await screen.findByRole("button", { name: "Uninstall" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Uninstall" }));

  await vi.waitFor(() => {
    expect(within(screen.getByRole("dialog")).getByText("permission denied")).toBeTruthy();
  });
});

it("displays bundled built-in plugins with a Built-in badge and hides disable/uninstall and per-card Link Dev controls by default", async () => {
  state.plugins = [
    {
      ...samplePlugin,
      id: "vlx-audit",
      name: "vlx-audit",
      source: "bundled",
      builtin: true,
      hasBundled: true,
    },
  ];
  render(<PluginsPanel />);

  const badge = await screen.findByText("Built-in");
  const card = badge.closest('[data-slot="card"]') as HTMLElement;
  expect(within(card).getByRole("button", { name: "Reload" })).toBeTruthy();
  expect(within(card).queryByRole("button", { name: "Link Local Plugin…" })).toBeNull();
  expect(within(card).queryByRole("button", { name: "Disable" })).toBeNull();
  expect(within(card).queryByRole("button", { name: "Uninstall" })).toBeNull();
});

it("reveals per-card Link Dev on built-in plugins only when allowBuiltinDevLink is enabled", async () => {
  state.isTauri = true;
  state.pickDirectory.mockResolvedValue("/Users/dev/vlx-plugin-rebased");
  state.linkDev.mockResolvedValue({});
  state.plugins = [
    {
      ...samplePlugin,
      id: "rebased",
      name: "Rebased",
      source: "bundled",
      builtin: true,
      hasBundled: true,
    },
  ];
  render(<PluginsPanel allowBuiltinDevLink />);

  const badge = await screen.findByText("Built-in");
  const card = badge.closest('[data-slot="card"]') as HTMLElement;
  const linkBtn = within(card).getByRole("button", { name: "Link Local Plugin…" });
  fireEvent.click(linkBtn);

  await vi.waitFor(() => {
    expect(state.linkDev).toHaveBeenCalledWith("/Users/dev/vlx-plugin-rebased", {
      expectedId: "rebased",
      allowBuiltinOverride: true,
    });
  });
});

it("offers Restore Built-in for a dev-overridden built-in plugin", async () => {
  state.uninstall.mockResolvedValue({ ok: true });
  state.plugins = [
    {
      ...samplePlugin,
      id: "rebased",
      name: "Rebased",
      source: "dev",
      builtin: false,
      hasBundled: true,
    },
  ];
  render(<PluginsPanel />);

  const badge = await screen.findByText("Local Dev");
  const card = badge.closest('[data-slot="card"]') as HTMLElement;
  expect(within(card).queryByRole("button", { name: "Disable" })).toBeNull();
  expect(within(card).queryByRole("button", { name: "Uninstall" })).toBeNull();
  const restoreBtn = within(card).getByRole("button", { name: "Restore Built-in" });
  fireEvent.click(restoreBtn);

  await vi.waitFor(() => {
    expect(state.uninstall).toHaveBeenCalledWith("rebased", false);
  });
});
