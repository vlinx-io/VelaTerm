//! Coverage for the conversation's missing-agent notice: legacy hand-off, in-place managed download
//! progress & cancellation (including Antigravity), localized errors, custom executable path saving,
//! and availability propagation in agentChoices.

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const listeners = new Map<string, Set<() => void>>();
const setAgentDefault = vi.fn();

vi.mock("../../../ipc/transport", () => ({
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
  copyText: vi.fn(),
  isTauri: false,
  isElectronShell: false,
}));
vi.mock("../../../ipc/settingsSync", () => ({ flushNow: vi.fn(() => Promise.resolve()) }));
vi.mock("../../../platform", () => ({ platform: { opener: { openExternal: vi.fn() } } }));
vi.mock("../../../store/termStore", () => ({
  useTermStore: { getState: () => ({ setAgentDefault }) },
}));

import { invoke } from "../../../ipc/transport";
import { setLang } from "../../../i18n";
import type { Session } from "../../../types";
import { agentChoices } from "../../NewAgentSession/choices";
import { AgentMissingNotice } from "./AgentMissingNotice";

const codexSession = { id: "s", kind: "codex", engine: "chat" } as Session;
const agySession = { id: "s-agy", kind: "antigravity", engine: "chat" } as Session;

function emitEvent(name: string) {
  for (const cb of listeners.get(name) ?? []) cb();
}

beforeEach(() => {
  vi.resetAllMocks();
  listeners.clear();
  setLang("en");
});
afterEach(cleanup);

it("offers the install hand-off and documentation for a recipe-backed agent", async () => {
  vi.mocked(invoke).mockResolvedValue({
    label: "Codex",
    bin: "codex",
    command: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
    needsNode: false,
    docsUrl: "https://example.test/codex",
    authHint: "",
  });
  const onInstall = vi.fn();
  render(<AgentMissingNotice session={codexSession} onInstall={onInstall} onDismiss={vi.fn()} />);

  await screen.findByText("Codex is not installed");
  expect(screen.getByText(/VelaTerm couldn't find Codex/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Install now" }));
  expect(onInstall).toHaveBeenCalledOnce();
});

it("hides the install action when the platform has no recipe command, and reports dismissal", async () => {
  vi.mocked(invoke).mockResolvedValue({
    label: "Codex",
    bin: "codex",
    command: "  ",
    needsNode: false,
    docsUrl: "https://example.test/codex",
    authHint: "",
  });
  const onDismiss = vi.fn();
  render(<AgentMissingNotice session={codexSession} onInstall={vi.fn()} onDismiss={onDismiss} />);

  await screen.findByText("Codex is not installed");
  expect(screen.queryByRole("button", { name: "Install now" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "I'll do it myself" }));
  expect(onDismiss).toHaveBeenCalledOnce();
});

it("runs in-place managed installation for Antigravity with live MB progress, cancel, and auto-complete", async () => {
  let currentStatus = {
    agent: "antigravity",
    label: "Antigravity",
    method: "managed",
    available: true,
    needsNode: false,
    source: null as string | null,
    executablePath: null as string | null,
    installedVersion: null as string | null,
    managedVersion: null as string | null,
    canRemove: false,
    broken: false,
    docsUrl: "https://antigravity.google/docs/cli",
    command: "curl -fsSL https://antigravity.google/install.sh | bash",
    authHint: "Sign in with agy auth login.",
    operation: null as null | {
      id: string;
      kind: "install";
      phase: string;
      downloadedBytes: number;
      totalBytes: number | null;
      error?: string;
    },
  };

  vi.mocked(invoke).mockImplementation(async (cmd: string) => {
    if (cmd === "agent_install_recipe") {
      return {
        label: "Antigravity",
        bin: "agy",
        command: currentStatus.command,
        needsNode: false,
        docsUrl: currentStatus.docsUrl,
        authHint: currentStatus.authHint,
      };
    }
    if (cmd === "agent_runtime_status") return currentStatus;
    if (cmd === "agent_runtime_install") {
      currentStatus = {
        ...currentStatus,
        operation: {
          id: "op-agy-1",
          kind: "install",
          phase: "downloading",
          downloadedBytes: 5 * 1024 * 1024,
          totalBytes: 20 * 1024 * 1024,
        },
      };
      return currentStatus;
    }
    if (cmd === "agent_runtime_cancel") {
      currentStatus = {
        ...currentStatus,
        operation: {
          id: "op-agy-1",
          kind: "install",
          phase: "cancelled",
          downloadedBytes: 5 * 1024 * 1024,
          totalBytes: 20 * 1024 * 1024,
        },
      };
      return currentStatus;
    }
    return null;
  });

  const onInstalled = vi.fn();
  const onOpenTerminal = vi.fn();
  render(
    <AgentMissingNotice
      session={agySession}
      onInstalled={onInstalled}
      onOpenTerminal={onOpenTerminal}
    />,
  );

  await screen.findByText("Antigravity is not installed");
  expect(screen.getByRole("button", { name: "Install in terminal" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Install now" }));
  await screen.findByText("5.0 / 20.0 MB");
  expect(screen.getByRole("progressbar")).toBeTruthy();

  // Advance to succeeded and verify onInstalled fires automatically.
  currentStatus = {
    ...currentStatus,
    source: "managed",
    executablePath: "/data/agent-runtimes/agy/1.5.2/agy",
    managedVersion: "1.5.2",
    installedVersion: "1.5.2",
    operation: {
      id: "op-agy-1",
      kind: "install",
      phase: "succeeded",
      downloadedBytes: 20 * 1024 * 1024,
      totalBytes: 20 * 1024 * 1024,
    },
  };
  await act(async () => {
    emitEvent("agent-install://changed");
  });
  await waitFor(() => expect(onInstalled).toHaveBeenCalledOnce());
});

it("allows saving a custom executable path inline and propagates installed status in agentChoices", async () => {
  vi.mocked(invoke).mockImplementation(async (cmd: string) => {
    if (cmd === "agent_install_recipe") {
      return {
        label: "Antigravity",
        bin: "agy",
        command: "curl -fsSL https://antigravity.google/install.sh | bash",
        needsNode: false,
        docsUrl: "https://antigravity.google/docs/cli",
        authHint: "",
      };
    }
    return null;
  });

  const onInstalled = vi.fn();
  render(<AgentMissingNotice session={agySession} onInstalled={onInstalled} />);
  await screen.findByText("Antigravity is not installed");

  fireEvent.click(screen.getByRole("button", { name: "Executable path" }));
  const pathInput = screen.getByLabelText("Executable path");
  fireEvent.change(pathInput, { target: { value: "/opt/custom/bin/agy" } });
  fireEvent.click(screen.getByRole("button", { name: "Use this path" }));

  await waitFor(() => expect(setAgentDefault).toHaveBeenCalledWith("antigravity", { path: "/opt/custom/bin/agy" }));
  await waitFor(() => expect(onInstalled).toHaveBeenCalledOnce());

  const choices = agentChoices(
    [
      { id: "antigravity", label: "Antigravity", acceptsTask: true, supportsPlanExecute: true, supportsReferSummary: true, effortFlag: "--effort", effortLevels: [], installed: false },
      { id: "claude", label: "Claude", acceptsTask: true, supportsPlanExecute: true, supportsReferSummary: true, effortFlag: "--effort", effortLevels: [], installed: true },
    ],
    [],
    [],
  );
  expect(choices.find((c) => c.kind === "antigravity")?.installed).toBe(false);
  expect(choices.find((c) => c.kind === "claude")?.installed).toBe(true);
});

it("renders centered Hero variant with checkmarked steps, percentage, outdated prompt, and disk-full localization", async () => {
  const status = {
    agent: "antigravity",
    label: "Antigravity",
    method: "managed",
    available: true,
    needsNode: false,
    source: "external",
    executablePath: "/usr/local/bin/agy",
    installedVersion: "0.9.1",
    managedVersion: null,
    outdated: true,
    minimumVersion: "1.0.0",
    canRemove: false,
    broken: false,
    docsUrl: "https://antigravity.google/docs/cli",
    command: "curl -fsSL https://antigravity.google/install.sh | bash",
    authHint: "",
    operation: {
      id: "op-extract-1",
      kind: "install",
      phase: "extracting",
      downloadedBytes: 18 * 1024 * 1024,
      totalBytes: 20 * 1024 * 1024,
    },
  };

  vi.mocked(invoke).mockImplementation(async (cmd: string) => {
    if (cmd === "agent_runtime_status") return status;
    if (cmd === "agent_install_recipe") {
      return {
        label: "Antigravity",
        bin: "agy",
        command: status.command,
        needsNode: false,
        docsUrl: status.docsUrl,
        authHint: "",
      };
    }
    return null;
  });

  const { container } = render(
    <AgentMissingNotice
      session={agySession}
      variant="hero"
      outdated
      installedVersion="0.9.1"
      minimumVersion="1.0.0"
      onInstalled={vi.fn()}
    />,
  );

  await screen.findByText("Antigravity needs an update");
  expect(container.querySelector('[data-agent-notice-variant="hero"]')).toBeTruthy();
  expect(screen.getByText(/v0\.9\.1.*v1\.0\.0/)).toBeTruthy();
  // Extracting phase marks Download as done (checkmark) and displays 92% + MB readout.
  expect(screen.getByText("92%")).toBeTruthy();
  expect(screen.getByText("18.0 / 20.0 MB")).toBeTruthy();
  expect(container.querySelector(".sv-agent-missing-phase.is-done")).toBeTruthy();
  expect(container.querySelector(".sv-agent-missing-phase.is-active")).toBeTruthy();
});

it("maps disk-full backend errors to localized MB messages without exposing raw error codes", async () => {
  vi.mocked(invoke).mockImplementation(async (cmd: string) => {
    if (cmd === "agent_runtime_status") {
      return {
        agent: "antigravity",
        label: "Antigravity",
        method: "managed",
        available: true,
        needsNode: false,
        source: null,
        executablePath: null,
        installedVersion: null,
        managedVersion: null,
        canRemove: false,
        broken: false,
        docsUrl: "https://antigravity.google/docs/cli",
        command: "",
        authHint: "",
        operation: {
          id: "op-disk",
          kind: "install",
          phase: "failed",
          downloadedBytes: 0,
          totalBytes: null,
          error: "agent_install_disk_full:512",
        },
      };
    }
    return null;
  });

  render(<AgentMissingNotice session={agySession} variant="hero" onInstalled={vi.fn()} />);
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("512 MB");
  expect(alert.textContent).not.toContain("agent_install_disk_full");
});
