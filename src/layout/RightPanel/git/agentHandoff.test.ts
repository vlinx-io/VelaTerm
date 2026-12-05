import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { LaunchOption } from "../../../ipc/launch";
import type { Group, Project, Session } from "../../../types";
import { useAgentHandoff } from "./agentHandoff";

const mocks = vi.hoisted(() => {
  const state = {
    sessions: [] as Session[],
    projects: [] as Project[],
    groups: [] as Group[],
    runtimes: {} as Record<string, { status: string }>,
    pendingPrompts: {} as Record<string, string>,
    openSession: vi.fn(),
    revealSession: vi.fn(),
    clearNotification: vi.fn(),
    loadTree: vi.fn(async () => {}),
  };
  return {
    state,
    create: vi.fn(),
    options: vi.fn(async () => [] as LaunchOption[]),
    setCollapsed: vi.fn(async () => {}),
    mobile: false,
    navigateMobile: vi.fn(),
    seq: 0,
  };
});

vi.mock("../../../store/termStore", () => {
  const useTermStore = (select: (s: typeof mocks.state) => unknown) => select(mocks.state);
  useTermStore.getState = () => mocks.state;
  useTermStore.setState = (updater: (s: typeof mocks.state) => Partial<typeof mocks.state>) => {
    Object.assign(mocks.state, updater(mocks.state));
  };
  return { useTermStore };
});
vi.mock("../../../genId", () => ({ genId: () => `req-${++mocks.seq}` }));
vi.mock("../../../ipc/launch", () => ({
  createAgentSession: mocks.create,
  launchOptions: mocks.options,
}));
vi.mock("../../../ipc/tree", () => ({ setCollapsed: mocks.setCollapsed }));
vi.mock("../../../mobile/detect", () => ({ isMobileView: () => mocks.mobile }));
vi.mock("../../../mobile/sessionNavigation", () => ({ navigateMobileSession: mocks.navigateMobile }));
vi.mock("../../sessionMenuShared", () => ({ kindLabel: (kind: string) => kind.toUpperCase() }));

const project = (id = "p1", rootPath = "/repo"): Project =>
  ({ id, name: "Repo", rootPath, sortOrder: 0, collapsed: false, createdAt: 0 });
const session = (extra: Partial<Session> = {}): Session =>
  ({ id: "s1", projectId: "p1", groupId: null, kind: "antigravity", engine: "chat", name: "Main", ...extra }) as Session;

const catalog: LaunchOption[] = [
  { id: "terminal", label: "Terminal", acceptsTask: false, supportsPlanExecute: false, supportsReferSummary: false, effortFlag: null, effortLevels: [] },
  { id: "claude", label: "Claude", acceptsTask: true, installed: true, supportsPlanExecute: true, supportsReferSummary: true, effortFlag: null, effortLevels: [] },
  { id: "codex", label: "Codex", acceptsTask: true, installed: true, supportsPlanExecute: true, supportsReferSummary: true, effortFlag: null, effortLevels: [] },
  { id: "antigravity", label: "Antigravity", acceptsTask: true, installed: true, supportsPlanExecute: true, supportsReferSummary: true, effortFlag: null, effortLevels: [] },
];

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.seq = 0;
  mocks.mobile = false;
  mocks.state.projects = [project()];
  mocks.state.groups = [];
  mocks.state.sessions = [session()];
  mocks.state.runtimes = {};
  mocks.state.pendingPrompts = {};
  mocks.options.mockResolvedValue(catalog);
});

it("returns null when no owning project can be resolved", () => {
  mocks.state.projects = [];
  mocks.state.sessions = [];
  const { result } = renderHook(() => useAgentHandoff({ cwd: "/elsewhere" }));
  expect(result.current).toBeNull();
});

it("spawns a sibling chat session using the active session's agent (Antigravity / Claude / Codex)", async () => {
  const active = session({ id: "s1", projectId: "p1", groupId: "g1", kind: "antigravity", engine: "chat" });
  mocks.state.sessions = [active];
  mocks.state.groups = [{ id: "g1", projectId: "p1", name: "Group" } as Group];
  const created = session({ id: "s2", projectId: "p1", groupId: "g1", kind: "antigravity", engine: "chat", name: "Resolve conflicts", cwd: "/repo/sub" });
  mocks.create.mockResolvedValueOnce(created);

  const { result } = renderHook(() => useAgentHandoff({ session: active, cwd: "/repo/sub" }));
  expect(result.current).toMatchObject({ label: "ANTIGRAVITY", busy: false });

  await act(async () => {
    await result.current!.send("Resolve it", "Resolve conflicts");
  });

  expect(mocks.create).toHaveBeenCalledWith({
    requestId: "req-1",
    kind: "antigravity",
    context: { projectId: "p1", groupId: "g1", activeSessionId: "s1", placement: "sibling" },
    cwd: "/repo/sub",
    name: "Resolve conflicts",
    prompt: "Resolve it",
  });
  expect(mocks.state.sessions.some((s) => s.id === "s2")).toBe(true);
  expect(mocks.state.pendingPrompts.s2).toBeUndefined();
  expect(mocks.state.openSession).toHaveBeenCalledWith("s2");
  expect(mocks.state.revealSession).toHaveBeenCalledWith("s2");
  expect(mocks.setCollapsed).toHaveBeenCalledWith("group", "g1", false);
});

it("queues pendingPrompts when the newly created session uses the TUI engine", async () => {
  const active = session({ id: "s1", kind: "codex", engine: "tui" });
  mocks.state.sessions = [active];
  const created = session({ id: "s2", kind: "codex", engine: "tui", name: "Explain abc1234" });
  mocks.create.mockResolvedValueOnce(created);

  const { result } = renderHook(() => useAgentHandoff({ session: active, cwd: "/repo" }));
  await act(async () => {
    await result.current!.send("Explain commit", "Explain abc1234");
  });

  expect(mocks.state.pendingPrompts.s2).toBe("Explain commit");
  expect(mocks.state.openSession).toHaveBeenCalledWith("s2");
});

it("falls back to the most recently used agent when viewing a plain terminal or project scope", async () => {
  localStorage.setItem("vlx-agent-picker-recent", JSON.stringify(["kind:codex", "kind:claude"]));
  const terminal = session({ id: "ephemeral-1", kind: "terminal", engine: "tui", projectId: "p1" });
  mocks.state.sessions = [];
  const created = session({ id: "s3", kind: "codex", engine: "chat" });
  mocks.create.mockResolvedValueOnce(created);

  const { result } = renderHook(() => useAgentHandoff({ session: terminal, projectId: "p1", cwd: "/repo" }));
  await waitFor(() => {
    expect(result.current?.label).toBe("Codex");
  });

  await act(async () => {
    await result.current!.send("Fix error", "Fix Git error");
  });

  // Ephemeral sessions are not persisted in the DB tree, so activeSessionId must be omitted.
  expect(mocks.create).toHaveBeenCalledWith({
    requestId: "req-1",
    kind: "codex",
    context: { projectId: "p1", groupId: null, activeSessionId: null, placement: "sibling" },
    cwd: "/repo",
    name: "Fix Git error",
    prompt: "Fix error",
  });
});

it("falls back from a deleted agentPresetId to the session's underlying agent kind", async () => {
  const active = session({ id: "s1", kind: "claude", agentPresetId: "gone-preset" });
  mocks.state.sessions = [active];
  const created = session({ id: "s4", kind: "claude", engine: "chat" });
  mocks.create
    .mockRejectedValueOnce(new Error("The selected agent preset no longer exists"))
    .mockResolvedValueOnce(created);

  const { result } = renderHook(() => useAgentHandoff({ session: active, cwd: "/repo" }));
  await act(async () => {
    await result.current!.send("Commit staged", "Commit changes");
  });

  expect(mocks.create).toHaveBeenNthCalledWith(1, expect.objectContaining({ requestId: "req-1", presetId: "gone-preset" }));
  expect(mocks.create).toHaveBeenNthCalledWith(2, expect.objectContaining({ requestId: "req-2", kind: "claude" }));
  expect(mocks.state.openSession).toHaveBeenCalledWith("s4");
});

it("resolves the owning project from cwd when no session or explicit projectId is passed", async () => {
  mocks.state.projects = [project("p1", "/repo"), project("p2", "/repo/sub")];
  mocks.state.sessions = [];
  const created = session({ id: "s5", projectId: "p2", kind: "claude", engine: "chat" });
  mocks.create.mockResolvedValueOnce(created);

  const { result } = renderHook(() => useAgentHandoff({ cwd: "/repo/sub/nested" }));
  await waitFor(() => {
    expect(result.current?.label).toBe("Claude");
  });

  await act(async () => {
    await result.current!.send("Resolve conflict", "Resolve conflicts");
  });

  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
    kind: "claude",
    context: { projectId: "p2", groupId: null, activeSessionId: null, placement: "sibling" },
    cwd: "/repo/sub/nested",
    name: "Resolve conflicts",
  }));
});
