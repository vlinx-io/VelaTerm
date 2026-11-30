import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GroupInfo } from "./sessionMenuDialogs";
import { useTermStore } from "../store/termStore";
import { invoke } from "../ipc/transport";

vi.mock("../ipc/transport", async original => ({
  ...await original<typeof import("../ipc/transport")>(),
  invoke: vi.fn(), onTransportReconnect: () => () => {},
}));

beforeEach(() => {
  vi.mocked(invoke).mockResolvedValue([] as never);
  window.history.replaceState(null, "", "/");
  useTermStore.setState({
    projects: [
      { id: "c", name: "Marketing", rootPath: "" },
      { id: "p1", name: "Site", rootPath: "/repo/site" },
    ] as never,
    groups: [
      { id: "parent", projectId: "c", parentGroupId: null, name: "Campaigns", worktreePath: null, boundProjectId: "p1" },
      { id: "child", projectId: "c", parentGroupId: "parent", name: "Posts", worktreePath: null, boundProjectId: null },
      { id: "plain", projectId: "p1", parentGroupId: null, name: "Docs", worktreePath: null, boundProjectId: null },
    ] as never,
  });
});
afterEach(cleanup);

it("shows a collection group's project and path and opens Set Project from its footer", () => {
  const close = vi.fn();
  render(<GroupInfo id="parent" onClose={close} />);
  expect(screen.getByText("Site")).toBeTruthy();
  expect(screen.getByText("/repo/site")).toBeTruthy();
  expect(screen.queryByText("Recent Commits")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Set Project…" }));
  expect(close).toHaveBeenCalled();
  const query = new URLSearchParams(window.location.search);
  expect(query.get("groupDialog")).toBe("project");
  expect(query.get("groupId")).toBe("parent");
});

it("names the ancestor a nested group inherits its project from", () => {
  render(<GroupInfo id="child" onClose={() => {}} />);
  expect(screen.getByText("Site (inherited from Campaigns)")).toBeTruthy();
  expect(screen.getByText("/repo/site")).toBeTruthy();
});

it("leaves the project row and Set Project out for a group inside a directory project", () => {
  render(<GroupInfo id="plain" onClose={() => {}} />);
  expect(screen.queryByText("Project")).toBeNull();
  expect(screen.queryByRole("button", { name: "Set Project…" })).toBeNull();
});
