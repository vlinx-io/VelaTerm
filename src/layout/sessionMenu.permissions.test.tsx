import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NewAgentSession, ResumeSession } from "./sessionMenuDialogs";
import { useTermStore } from "../store/termStore";
import { invoke } from "../ipc/transport";

vi.mock("../ipc/transport", async original => ({
  ...await original<typeof import("../ipc/transport")>(),
  invoke: vi.fn(), onTransportReconnect: () => () => {},
}));

const cases = [
  ["claude", "plan"], ["claude", "default"], ["claude", "acceptEdits"],
  ["claude", "auto"], ["claude", "skip"], ["opencode", "default"], ["opencode", "skip"],
] as const;

beforeEach(() => {
  useTermStore.setState({ projects: [], groups: [], sessions: [], agentDefaults: {}, agentPresets: [] });
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "agent_permission_catalog") {
      const { agent, stored } = args as { agent: string; stored: string };
      return Promise.resolve({ modes: agent === "opencode" ? ["default", "bypassPermissions"]
        : ["plan", "default", "acceptEdits", "auto", "bypassPermissions"],
        selected: stored === "skip" ? "bypassPermissions" : stored || "default" }) as Promise<never>;
    }
    return Promise.resolve(command === "home_dir" ? "/tmp" : []) as Promise<never>;
  });
});
afterEach(cleanup);

for (const restoring of [false, true]) {
  it.each(cases)(`${restoring ? "restoring" : "creating"} %s retains the saved %s permission`, async (kind, mode) => {
    useTermStore.setState({ agentDefaults: { [kind]: { permissionMode: mode } } });
    const confirm = vi.fn().mockResolvedValue(undefined);
    render(restoring ? <ResumeSession onConfirm={confirm} onCancel={() => {}} />
      : <NewAgentSession projectId="p" parentSessionId={null} onConfirm={confirm} onCancel={() => {}} />);
    if (kind === "opencode") {
      fireEvent.click(screen.getByRole("combobox", { name: "Agent type" }));
      fireEvent.click(screen.getByRole("option", { name: "OpenCode" }));
    }
    await waitFor(() => expect((screen.getByRole("combobox", { name: "Permission" }) as HTMLButtonElement).disabled).toBe(false));
    if (restoring) fireEvent.change(screen.getByRole("textbox", { name: /Session ID/ }), { target: { value: "qa-native-session" } });
    fireEvent.click(screen.getByRole("button", { name: restoring ? "Resume & Open" : "Create" }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(confirm.mock.calls[0][0]).toMatchObject({ kind, permissionMode: mode });
  });
}


it("selects permissions with Enter without submitting the surrounding form", async () => {
  const confirm = vi.fn().mockResolvedValue(undefined);
  render(<NewAgentSession projectId="p" parentSessionId={null} onConfirm={confirm} onCancel={() => {}} />);
  const permission = screen.getByRole("combobox", { name: "Permission" });
  await waitFor(() => expect((permission as HTMLButtonElement).disabled).toBe(false));
  fireEvent.keyDown(permission, { key: "Enter" });
  fireEvent.keyDown(permission, { key: "ArrowDown" });
  fireEvent.keyDown(permission, { key: "Enter" });
  await waitFor(() => expect(permission.textContent).toBe("Accept File Edits"));
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(confirm).toHaveBeenCalled());
  expect(confirm.mock.calls[0][0].permissionMode).toBe("acceptEdits");
});

it("starts in the bound project's root when created in a bound collection group", async () => {
  useTermStore.setState({
    projects: [
      { id: "c", name: "Marketing", rootPath: "" },
      { id: "p1", name: "Site", rootPath: "/repo/site" },
    ] as never,
    groups: [{ id: "g", projectId: "c", parentGroupId: null, name: "posts", boundProjectId: "p1" }] as never,
  });
  const confirm = vi.fn().mockResolvedValue(undefined);
  render(<NewAgentSession projectId="c" groupId="g" parentSessionId={null} onConfirm={confirm} onCancel={() => {}} />);
  await waitFor(() => expect((screen.getByRole("combobox", { name: "Permission" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(confirm).toHaveBeenCalled());
  expect(confirm.mock.calls[0][0].cwd).toBe("/repo/site");
});

it("collapses Advanced by default in new-worktree mode and preserves overrides when toggled", async () => {
  useTermStore.setState({
    projects: [{ id: "p", name: "App", rootPath: "/repo/app" }] as never,
  });
  const confirm = vi.fn().mockResolvedValue(undefined);
  render(
    <NewAgentSession
      projectId="p"
      parentSessionId={null}
      initialWtMode="new"
      onConfirm={confirm}
      onCancel={() => {}}
    />,
  );
  await waitFor(() => expect((screen.getByRole("combobox", { name: "Permission" }) as HTMLButtonElement).disabled).toBe(false));

  // Advanced starts collapsed in worktree mode while the worktree selector is visible.
  const advancedBtn = screen.getByRole("button", { name: /Advanced/ });
  expect(advancedBtn.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByPlaceholderText("--model opus")).toBeNull();
  expect(screen.getByRole("radio", { name: "New" }).getAttribute("aria-checked")).toBe("true");

  // Expand Advanced, enter launch args and executable override, then collapse again.
  fireEvent.click(advancedBtn);
  expect(advancedBtn.getAttribute("aria-expanded")).toBe("true");
  fireEvent.change(screen.getByPlaceholderText("--model opus"), { target: { value: "--model sonnet" } });
  fireEvent.change(screen.getByPlaceholderText("/usr/local/bin/claude"), { target: { value: "/opt/bin/claude" } });
  fireEvent.click(advancedBtn);

  // Collapsed disclosure shows the active override count and still submits the configured values.
  expect(advancedBtn.getAttribute("aria-expanded")).toBe("false");
  expect(advancedBtn.textContent).toContain("2");
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(confirm).toHaveBeenCalled());
  expect(confirm.mock.calls[0][0]).toMatchObject({
    agentArgs: "--model sonnet",
    execPath: "/opt/bin/claude",
    worktree: { mode: "new", name: "Claude 1" },
  });
});

it("opens Advanced by default in custom-args mode and supports Antigravity permissions", async () => {
  useTermStore.setState({
    projects: [{ id: "p", name: "App", rootPath: "/repo/app" }] as never,
  });
  const confirm = vi.fn().mockResolvedValue(undefined);
  render(<NewAgentSession projectId="p" parentSessionId={null} onConfirm={confirm} onCancel={() => {}} />);

  expect(screen.getByRole("button", { name: /Advanced/ }).getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByPlaceholderText("--model opus")).toBeTruthy();

  fireEvent.click(screen.getByRole("combobox", { name: "Agent type" }));
  fireEvent.click(screen.getByRole("option", { name: "Antigravity" }));
  await waitFor(() => expect((screen.getByRole("combobox", { name: "Permission" }) as HTMLButtonElement).disabled).toBe(false));

  fireEvent.click(screen.getByRole("button", { name: "Create" }));
  await waitFor(() => expect(confirm).toHaveBeenCalled());
  expect(confirm.mock.calls[0][0]).toMatchObject({ kind: "antigravity" });
});
