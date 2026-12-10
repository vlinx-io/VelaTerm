import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PermissionCard } from "./permissionCards";
import { SessionLinkDirectory } from "./links";
import { ToolCard } from "./rows";
import { PlanDocView } from "../doc/PlanDocView";
import { useTermStore } from "../../../store/termStore";
import * as chat from "../../../ipc/chat";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useTermStore.setState({ openTabs: [], docTabs: {}, activeTabId: null });
});

const plan = "# Full proposal\n\n**First step**\n\n" + "A longer plan.\n\n".repeat(100) + "Last step.";

it("opens the entire approval proposal separately without answering the permission", () => {
  const answer = vi.fn();
  const request = { id: "plan", tool_name: "ExitPlanMode", input: { plan } };
  render(<SessionLinkDirectory.Provider value="/repo">
    <PermissionCard request={request} onAnswer={answer} />
  </SessionLinkDirectory.Provider>);
  fireEvent.click(screen.getByRole("button", { name: "Open in tab" }));
  expect(answer).not.toHaveBeenCalled();
  const state = useTermStore.getState();
  const tab = state.docTabs[state.activeTabId!];
  expect(tab.plan).toMatchObject({ text: plan, cwd: "/repo" });
  expect(screen.getByRole("button", { name: "Approve and run" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reject" })).toBeTruthy();
});

it("opens the same full Markdown from a collapsed plan tool row", () => {
  render(<ToolCard name="ExitPlanMode" input={{ plan }} running={false} isError={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Open in tab" }));
  const state = useTermStore.getState();
  const tab = state.docTabs[state.activeTabId!];
  cleanup();
  const { container, rerender } = render(<PlanDocView tab={tab} hidden={false} />);
  expect(screen.getByText("Full proposal")).toBeTruthy();
  expect(screen.getByText("Last step.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Source" }));
  rerender(<PlanDocView tab={useTermStore.getState().docTabs[tab.id]} hidden={false} />);
  expect(container.querySelector("pre")?.textContent).toBe(plan);
});

it("fetches a deferred Codex plan only when opened and retains its complete text", async () => {
  const source: Extract<chat.ChatRow, { kind: "tool" }> = {
    kind: "tool", id: "codex-plan", name: "ExitPlanMode", input: {}, status: "completed",
    isError: false, detailAvailable: true,
  };
  const load = vi.spyOn(chat, "loadChatTool").mockResolvedValue({ ...source, input: { plan } });
  render(<ToolCard source={source} name={source.name} input={source.input} running={false} isError={false} />);
  expect(load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Open in tab" }));
  await waitFor(() => {
    const state = useTermStore.getState();
    expect(state.docTabs[state.activeTabId!]?.plan?.text).toBe(plan);
  });
  expect(load).toHaveBeenCalledOnce();
});
