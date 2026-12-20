//! Coverage for Settings > Agents dual-group catalog: Installed / Available grouping,
//! Antigravity first-class controls, Refresh rescan, auto-update toggle, inline install progress,
//! and smooth group promotion preserving expanded state and unsaved drafts.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const listeners = new Map<string, Set<() => void>>();
const setAgentDefault = vi.fn();
const setAutoUpdateManagedAgents = vi.fn();
let storeState = {
  agentDefaults: {} as Record<string, { path?: string; args?: string; permissionMode?: string; engine?: "chat" | "tui"; showInMenu?: boolean }>,
  setAgentDefault,
  autoUpdateManagedAgents: true,
  setAutoUpdateManagedAgents,
};

vi.mock("../../ipc/transport", () => ({
  invoke: vi.fn(),
  listen: vi.fn((event: string, cb: () => void) => {
    let set = listeners.get(event);
    if (!set) {
      set = new Set();
      listeners.set(event, set);
    }
    set.add(cb);
    return Promise.resolve(() => {
      set?.delete(cb);
    });
  }),
  isTauri: false,
  isElectronShell: false,
}));
vi.mock("../../platform", () => ({
  env: { isTauri: false, isElectron: false },
  platform: { opener: { openExternal: vi.fn() }, dialog: {} },
}));
vi.mock("../../hooks/useAgentPermissions", () => ({
  savePermissionDefault: vi.fn(),
  useAgentPermissions: () => ({ catalog: null, loading: false, error: null }),
}));
vi.mock("../../store/termStore", () => ({
  useTermStore: (selector: (s: typeof storeState) => unknown) => selector(storeState),
}));

import { invoke } from "../../ipc/transport";
import { setLang } from "../../i18n";
import type { AgentRuntimeStatus } from "../../ipc/commands";
import { AgentRuntimeCatalogSection, type AgentMeta } from "./AgentRuntimeCatalogSection";

const TEST_AGENTS: AgentMeta[] = [
  { kind: "claude", label: "Claude", yolo: "--dangerously-skip-permissions", permVia: "flag" },
  { kind: "codex", label: "Codex", yolo: "--dangerously-bypass-approvals-and-sandbox", permVia: "flag" },
  { kind: "antigravity", label: "Antigravity", yolo: "--dangerously-skip-permissions", permVia: "flag" },
  { kind: "pi", label: "Pi", yolo: "", permVia: "none" },
];

function makeStatus(overrides: Partial<AgentRuntimeStatus> & { agent: string; label: string }): AgentRuntimeStatus {
  return {
    method: "managed",
    available: true,
    needsNode: false,
    source: null,
    executablePath: null,
    installedVersion: null,
    managedVersion: null,
    latestVersion: null,
    updateAvailable: false,
    outdated: false,
    minimumVersion: null,
    canRemove: false,
    broken: false,
    docsUrl: "https://example.test/docs",
    command: "",
    authHint: "",
    operation: null,
    ...overrides,
  };
}

function emitEvent(name: string) {
  for (const cb of listeners.get(name) ?? []) cb();
}

beforeEach(() => {
  vi.resetAllMocks();
  listeners.clear();
  setLang("en");
  storeState = {
    agentDefaults: {},
    setAgentDefault,
    autoUpdateManagedAgents: true,
    setAutoUpdateManagedAgents,
  };
});

afterEach(cleanup);

it("splits Installed and Available groups, triggers Refresh rescan, and toggles auto-update", async () => {
  const initialCatalog = [
    makeStatus({
      agent: "claude",
      label: "Claude",
      source: "external",
      executablePath: "/usr/local/bin/claude",
      installedVersion: "2.1.40",
    }),
    makeStatus({
      agent: "codex",
      label: "Codex",
      source: "managed",
      executablePath: "/data/agent-runtimes/codex/0.170.0/bin/codex",
      installedVersion: "0.170.0",
      managedVersion: "0.170.0",
      canRemove: true,
      updateAvailable: true,
      latestVersion: "0.180.0",
    }),
    makeStatus({ agent: "antigravity", label: "Antigravity", source: null }),
    makeStatus({ agent: "pi", label: "Pi", source: null }),
  ];

  vi.mocked(invoke).mockImplementation(async (cmd: string) => {
    if (cmd === "agent_runtime_catalog") return initialCatalog;
    if (cmd === "agent_runtime_refresh") return initialCatalog;
    return null;
  });

  const { container } = render(<AgentRuntimeCatalogSection agents={TEST_AGENTS} />);

  const installedGroup = await waitFor(() => {
    const el = container.querySelector('[data-agent-group="installed"]');
    expect(el).toBeTruthy();
    return el as HTMLElement;
  });
  const availableGroup = container.querySelector('[data-agent-group="available"]') as HTMLElement;

  expect(within(installedGroup).getByText("Installed (2)")).toBeTruthy();
  expect(within(installedGroup).getByText("Claude")).toBeTruthy();
  expect(within(installedGroup).getByText("Codex")).toBeTruthy();
  expect(within(installedGroup).getByRole("button", { name: "Update" })).toBeTruthy();

  expect(within(availableGroup).getByText("Available to install (2)")).toBeTruthy();
  expect(within(availableGroup).getByText("Antigravity")).toBeTruthy();
  expect(within(availableGroup).getByText("Pi")).toBeTruthy();

  // Refresh calls `agent_runtime_refresh`.
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("agent_runtime_refresh"));

  // Auto-update toggle persists `false` when Off is clicked.
  fireEvent.click(screen.getByRole("button", { name: "Off" }));
  expect(setAutoUpdateManagedAgents).toHaveBeenCalledWith(false);
});

it("promotes Antigravity from Available to Installed after install while preserving expanded drawer and draft args", async () => {
  let catalog = [
    makeStatus({ agent: "claude", label: "Claude", source: "external", installedVersion: "2.1.40" }),
    makeStatus({ agent: "codex", label: "Codex", source: null }),
    makeStatus({ agent: "antigravity", label: "Antigravity", source: null }),
    makeStatus({ agent: "pi", label: "Pi", source: null }),
  ];

  vi.mocked(invoke).mockImplementation(async (cmd: string) => {
    if (cmd === "agent_runtime_catalog") return catalog;
    if (cmd === "agent_runtime_install") {
      catalog = catalog.map((item) =>
        item.agent === "antigravity"
          ? {
              ...item,
              operation: {
                id: "op-agy-cat",
                kind: "install",
                phase: "extracting",
                downloadedBytes: 15 * 1024 * 1024,
                totalBytes: 20 * 1024 * 1024,
              },
            }
          : item,
      );
      return catalog.find((c) => c.agent === "antigravity");
    }
    return null;
  });

  const { container } = render(<AgentRuntimeCatalogSection agents={TEST_AGENTS} />);

  await screen.findByText("Available to install (3)");
  const agyRowBefore = container.querySelector('[data-agent-row="antigravity"]') as HTMLElement;

  // Expand Antigravity configuration drawer and type an uncommitted draft argument.
  fireEvent.click(within(agyRowBefore).getByRole("button", { name: "Configure" }));
  const argsInput = screen.getByLabelText("Antigravity Launch args (optional)") as HTMLTextAreaElement;
  fireEvent.change(argsInput, { target: { value: "--model gemini-pro" } });

  // Start installation inline.
  fireEvent.click(within(agyRowBefore).getByRole("button", { name: "Install now" }));
  await screen.findByText("92%");
  expect(screen.getByText("15.0 / 20.0 MB")).toBeTruthy();

  // Complete installation and promote Antigravity into the Installed group.
  catalog = catalog.map((item) =>
    item.agent === "antigravity"
      ? {
          ...item,
          source: "managed",
          executablePath: "/data/agent-runtimes/agy/1.5.20/agy",
          installedVersion: "1.5.20",
          managedVersion: "1.5.20",
          canRemove: true,
          operation: {
            id: "op-agy-cat",
            kind: "install",
            phase: "succeeded",
            downloadedBytes: 20 * 1024 * 1024,
            totalBytes: 20 * 1024 * 1024,
          },
        }
      : item,
  );
  await act(async () => {
    emitEvent("agent-install://changed");
  });

  await screen.findByText("Installed (2)");
  const installedGroup = container.querySelector('[data-agent-group="installed"]') as HTMLElement;
  const agyRowAfter = within(installedGroup).getByText("Antigravity").closest('[data-agent-row="antigravity"]') as HTMLElement;
  expect(agyRowAfter).toBeTruthy();
  expect(agyRowAfter.classList.contains("is-expanded")).toBe(true);

  // Uncommitted draft arguments survived the move from Available to Installed!
  const preservedArgs = screen.getByLabelText("Antigravity Launch args (optional)") as HTMLTextAreaElement;
  expect(preservedArgs.value).toBe("--model gemini-pro");
});

it("toggles Show in + menu per agent (including Antigravity) via setAgentDefault", async () => {
  vi.mocked(invoke).mockImplementation(async (cmd: string) => {
    if (cmd === "agent_runtime_catalog") {
      return [
        makeStatus({ agent: "claude", label: "Claude", source: "external", available: true }),
        makeStatus({ agent: "antigravity", label: "Antigravity", source: null, available: false }),
      ];
    }
    return null;
  });

  const { container } = render(<AgentRuntimeCatalogSection agents={TEST_AGENTS} />);
  await screen.findByText("Installed (1)");

  const agyRow = container.querySelector('[data-agent-row="antigravity"]') as HTMLElement;
  fireEvent.click(within(agyRow).getByRole("button", { name: "Configure" }));

  const showLabel = within(agyRow).getByText("Show in + menu");
  const showField = showLabel.closest(".field") ?? showLabel.parentElement!;
  const offBtn = within(showField as HTMLElement).getByRole("button", { name: "Off" });
  fireEvent.click(offBtn);
  expect(setAgentDefault).toHaveBeenCalledWith("antigravity", { showInMenu: false });
});
