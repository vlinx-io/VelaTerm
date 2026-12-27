import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  env: { isBrowser: false, isElectron: false, hasNativeHost: false },
  platform: { dialog: { pickFile: vi.fn(), pickDirectory: vi.fn() } },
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

it("uses shadcn Button variants for plugin card and uninstall confirmation buttons", async () => {
  state.plugins = [samplePlugin];
  render(<PluginsPanel />);

  const disableBtn = await screen.findByRole("button", { name: "Disable" });
  const reloadBtn = screen.getByRole("button", { name: "Reload" });
  const uninstallBtn = screen.getByRole("button", { name: "Uninstall" });

  expect(disableBtn.getAttribute("data-slot")).toBe("button");
  expect(reloadBtn.getAttribute("data-slot")).toBe("button");
  expect(uninstallBtn.getAttribute("data-slot")).toBe("button");
  expect(uninstallBtn.getAttribute("data-variant")).toBe("destructive-outline");

  fireEvent.click(uninstallBtn);

  const uninstallButtons = screen.getAllByRole("button", { name: "Uninstall" });
  const confirmUninstallBtn = uninstallButtons[uninstallButtons.length - 1];
  const cancelBtn = screen.getByRole("button", { name: "Cancel" });

  expect(confirmUninstallBtn.getAttribute("data-slot")).toBe("button");
  expect(confirmUninstallBtn.getAttribute("data-variant")).toBe("destructive");
  expect(cancelBtn.getAttribute("data-slot")).toBe("button");
  expect(cancelBtn.getAttribute("data-variant")).toBe("outline");
});

it("displays bundled built-in plugins with a Built-in badge and hides disable/uninstall controls", async () => {
  state.plugins = [
    {
      ...samplePlugin,
      id: "vlx-audit",
      name: "vlx-audit",
      source: "bundled",
      builtin: true,
    },
  ];
  render(<PluginsPanel />);

  expect(await screen.findByText("Built-in")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Disable" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Uninstall" })).toBeNull();
});
