// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setLang } from "../../i18n";
import type { ContentSearchPage } from "../../ipc/commands";
import type { Project, Session, SessionRuntime } from "../../types";
import { SYSTEM_CHAT, SYSTEM_PROJECTS, SYSTEM_TASKS } from "../LeftSidebar/systemCollections";
import { GlobalSearch } from "./GlobalSearch";

const api = vi.hoisted(() => ({
  start: vi.fn(),
  page: vi.fn(),
  cancel: vi.fn(),
  memoryList: vi.fn(),
  notebookSearch: vi.fn(),
  notebookOverview: vi.fn(),
  notebookTree: vi.fn(),
  memoryNavigate: vi.fn(),
  openVaultFile: vi.fn(),
}));

const storeState = vi.hoisted(() => ({
  setGlobalSearchOpen: vi.fn(),
  loadArchived: vi.fn().mockResolvedValue(undefined),
  openSession: vi.fn(),
  projects: [] as Project[],
  groups: [],
  sessions: [] as Session[],
  archivedSessions: [] as Session[],
  runtimes: {} as Record<string, SessionRuntime>,
  notifications: {} as Record<string, number>,
  pendingSpawns: [],
  openTabs: [] as string[],
  activeSessionId: null as string | null,
}));

vi.mock("../../ipc/commands", () => ({
  startContentSearch: api.start,
  contentSearchPage: api.page,
  cancelContentSearch: api.cancel,
  readAgentTranscript: vi.fn().mockResolvedValue([]),
}));
vi.mock("../../ipc/memory", () => ({
  memoryList: api.memoryList,
}));
vi.mock("../../ipc/notebook", () => ({
  notebookSearch: api.notebookSearch,
  notebookOverview: api.notebookOverview,
  notebookTree: api.notebookTree,
}));
vi.mock("../Memory/navigation", () => ({
  memoryNavigate: api.memoryNavigate,
  memoryUrl: (route: string) => `?memory=${route}`,
}));
vi.mock("../Notebook/shared", () => ({
  openVaultFile: api.openVaultFile,
  noteTitle: (name: string) => name.replace(/\.md$/i, ""),
  noteFolder: (path: string) => {
    const idx = path.lastIndexOf("/");
    return idx < 0 ? "" : path.slice(0, idx);
  },
}));
vi.mock("../../store/termStore", () => ({
  useTermStore: (selector: (s: typeof storeState) => unknown) => selector(storeState),
}));
vi.mock("../../hooks/nativeViewSuspend", () => ({
  useSuspendNativeViews: () => {},
}));
vi.mock("../sessionViewers/SessionContentViewer", () => ({
  SessionContentViewer: () => null,
}));

const makeProject = (id: string, name: string, rootPath: string, collectionId: string | null = null): Project => ({
  id,
  name,
  rootPath,
  collectionId,
  sortOrder: 0,
  collapsed: false,
  createdAt: 0,
});

const makeSession = (
  id: string,
  projectId: string,
  name: string,
  kind: Session["kind"] = "claude",
  extra: Partial<Session> = {},
): Session => ({
  id,
  projectId,
  groupId: null,
  parentSessionId: null,
  name,
  kind,
  engine: "chat",
  archivedAt: null,
  collapsed: false,
  sortOrder: 0,
  createdAt: 100,
  ...extra,
});

const completePage = (jobId: string): ContentSearchPage => ({
  jobId,
  status: "complete",
  scannedSessions: 1,
  scannedBytes: 64,
  totalSessions: 1,
  totalMatches: 1,
  nextCursor: null,
  previousCursor: null,
  hits: [
    {
      sessionId: "s1",
      name: "Session 1",
      kind: "claude",
      archived: false,
      source: "transcript",
      matchCount: 1,
      matches: [{ messageIndex: 0, ordinal: 1, snippet: "needle", matched: ["needle"] }],
    },
  ],
});

beforeEach(() => {
  setLang("en");
  vi.useFakeTimers();
  window.localStorage.clear();
  api.start.mockReset();
  api.page.mockReset();
  api.cancel.mockReset().mockResolvedValue(undefined);
  api.memoryList.mockReset().mockResolvedValue({
    projects: [],
    selectedSessionId: null,
    entries: [],
    total: 0,
    pageSize: 20,
    tags: [],
  });
  api.notebookSearch.mockReset().mockResolvedValue({
    entries: [],
    total: 0,
    hasMore: false,
    unavailable: [],
  });
  api.notebookOverview.mockReset().mockResolvedValue({
    vaults: [],
    defaultRoot: null,
    limits: { noteBytes: 0, assetBytes: 0, files: 0, chunkBytes: 0 },
  });
  api.notebookTree.mockReset().mockResolvedValue({
    vault: { id: "v1", name: "Docs", root: "/tmp/docs" },
    nodes: [],
    entries: [],
    tags: [],
    skipped: 0,
    trash: [],
  });
  api.memoryNavigate.mockReset();
  api.openVaultFile.mockReset();
  storeState.setGlobalSearchOpen.mockReset();
  storeState.openSession.mockReset();
  storeState.projects = [
    makeProject(SYSTEM_PROJECTS, "Projects", "", null),
    makeProject(SYSTEM_TASKS, "Tasks", "", null),
    makeProject(SYSTEM_CHAT, "Chats", "", null),
    makeProject("col-work", "Work", "", SYSTEM_PROJECTS),
    makeProject("proj-a", "Alpha", "/tmp/alpha", "col-work"),
  ];
  storeState.sessions = [];
  storeState.archivedSessions = [];
  storeState.runtimes = {};
  storeState.notifications = {};
  storeState.pendingSpawns = [];
  storeState.openTabs = [];
  storeState.activeSessionId = null;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

it("filters global search by a selected collection or project and resets to all", async () => {
  api.start
    .mockResolvedValueOnce({ jobId: "j1", status: "pending", scannedSessions: 0, scannedBytes: 0 })
    .mockResolvedValueOnce({ jobId: "j2", status: "pending", scannedSessions: 0, scannedBytes: 0 })
    .mockResolvedValueOnce({ jobId: "j3", status: "pending", scannedSessions: 0, scannedBytes: 0 })
    .mockResolvedValueOnce({ jobId: "j4", status: "pending", scannedSessions: 0, scannedBytes: 0 });
  api.page
    .mockResolvedValueOnce(completePage("j1"))
    .mockResolvedValueOnce(completePage("j2"))
    .mockResolvedValueOnce(completePage("j3"))
    .mockResolvedValueOnce(completePage("j4"));

  render(<GlobalSearch />);

  const input = screen.getByPlaceholderText("Search sessions, content & knowledge…");
  fireEvent.change(input, { target: { value: "needle" } });
  await advance(250);
  expect(api.start).toHaveBeenLastCalledWith("needle", "live", undefined);

  // Pick the Work collection.
  const trigger = screen.getByRole("combobox", { name: "Filter by project or collection" });
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("option", { name: /Work/ }));
  expect(screen.getByPlaceholderText("Search in Work…")).toBeTruthy();
  await advance(250);
  expect(api.start).toHaveBeenLastCalledWith("needle", "live", "col-work");

  // Narrow further to project Alpha.
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("option", { name: /Alpha/ }));
  expect(screen.getByPlaceholderText("Search in Alpha…")).toBeTruthy();
  await advance(250);
  expect(api.start).toHaveBeenLastCalledWith("needle", "live", "proj-a");

  // Reset back to all projects & collections.
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("option", { name: "All projects & collections" }));
  expect(screen.getByPlaceholderText("Search sessions, content & knowledge…")).toBeTruthy();
  await advance(250);
  expect(api.start).toHaveBeenLastCalledWith("needle", "live", undefined);
});

it("shows attention and open sessions on empty landing, supports instant quick-jump for Antigravity/Claude/Codex, and opens on Enter", async () => {
  storeState.sessions = [
    makeSession("s-agy", "proj-a", "Antigravity Search Polish", "antigravity", { createdAt: 300 }),
    makeSession("s-claude", "proj-a", "Claude Refactor", "claude", { createdAt: 200 }),
    makeSession("s-codex", "proj-a", "Codex Audit", "codex", { createdAt: 150 }),
  ];
  storeState.notifications = { "s-agy": 1700000000 };
  storeState.openTabs = ["s-claude"];
  storeState.activeSessionId = "s-claude";

  render(<GlobalSearch />);

  // Empty state highlights Needs attention and Open & recent immediately.
  expect(screen.getByText(/Needs attention/)).toBeTruthy();
  expect(screen.getByText("Open & recent")).toBeTruthy();
  expect(screen.getAllByText("Antigravity Search Polish").length).toBeGreaterThan(0);

  // Typing matches Antigravity session instantaneously (0ms, before backend debounce fires).
  const input = screen.getByPlaceholderText("Search sessions, content & knowledge…");
  fireEvent.change(input, { target: { value: "antigravity" } });
  expect(screen.getByText(/Sessions \(1\)/)).toBeTruthy();

  // Pressing Enter opens the matched session, saves the query to recent history, and closes the modal.
  fireEvent.keyDown(input, { key: "Enter" });
  expect(storeState.openSession).toHaveBeenCalledWith("s-agy");
  expect(storeState.setGlobalSearchOpen).toHaveBeenCalledWith(false);
  expect(window.localStorage.getItem("vlx.globalSearch.recent")).toContain("antigravity");
});

it("unifies knowledge base entries and local notes, supports scope switching via Tab, and toggles archived switch", async () => {
  api.start.mockResolvedValue({ jobId: "j-kb", status: "pending", scannedSessions: 0, scannedBytes: 0 });
  api.page.mockResolvedValue({
    jobId: "j-kb",
    status: "complete",
    scannedSessions: 0,
    scannedBytes: 0,
    totalSessions: 0,
    totalMatches: 0,
    nextCursor: null,
    previousCursor: null,
    hits: [],
  });
  api.memoryList.mockResolvedValue({
    projects: [],
    selectedSessionId: null,
    entries: [
      {
        id: "mem-1",
        title: "TitleBar Design Notes",
        summary: "Search pill elevation tokens",
        tags: ["ui"],
        version: 1,
        updatedAt: 1700000000,
        sourceCount: 1,
      },
    ],
    total: 1,
    pageSize: 20,
    tags: [],
  });
  api.notebookSearch.mockResolvedValue({
    entries: [
      {
        vaultId: "v1",
        vaultName: "Docs",
        path: "design/search.md",
        absolutePath: "/tmp/docs/design/search.md",
        name: "search.md",
        summary: "Unified spotlight search guide",
        line: 12,
        matches: 1,
        score: 10,
        updatedAt: 1700000000,
        favorite: false,
        tags: ["search"],
        related: [],
      },
    ],
    total: 1,
    hasMore: false,
    unavailable: [],
  });

  render(<GlobalSearch />);

  const input = screen.getByPlaceholderText("Search sessions, content & knowledge…");
  fireEvent.change(input, { target: { value: "spotlight" } });
  await advance(250);

  expect(screen.getAllByText("TitleBar Design Notes").length).toBeGreaterThan(0);
  expect(screen.getByText("search")).toBeTruthy();

  // Include archived toggle switches backend scope from live to all.
  const archivedSwitch = screen.getByRole("switch", { name: "Include archived" });
  expect(archivedSwitch.getAttribute("aria-checked")).toBe("false");
  fireEvent.click(archivedSwitch);
  expect(archivedSwitch.getAttribute("aria-checked")).toBe("true");
  await advance(250);
  expect(api.start).toHaveBeenLastCalledWith("spotlight", "all", undefined);

  // Switch to Knowledge tab and open the first entry on Enter.
  fireEvent.click(screen.getByRole("tab", { name: /Knowledge/ }));
  fireEvent.keyDown(input, { key: "Enter" });
  expect(api.memoryNavigate).toHaveBeenCalledWith("?memory=entry/mem-1");
  expect(storeState.setGlobalSearchOpen).toHaveBeenCalledWith(false);
});

it("hides empty-query tab badges, shows all sessions in Sessions tab, browses recent knowledge, and explains Content tab", async () => {
  storeState.sessions = Array.from({ length: 16 }, (_, idx) =>
    makeSession(`s-${idx + 1}`, "proj-a", `Session Item ${idx + 1}`, idx % 3 === 0 ? "antigravity" : idx % 3 === 1 ? "claude" : "codex", {
      createdAt: 1000 - idx,
    }),
  );
  api.memoryList.mockResolvedValue({
    projects: [],
    selectedSessionId: null,
    entries: [
      {
        id: "mem-recent",
        title: "Recent Architecture Note",
        summary: "Updated session knowledge summary",
        tags: ["arch"],
        version: 1,
        updatedAt: 1700000100,
        sourceCount: 1,
      },
    ],
    total: 1,
    pageSize: 20,
    tags: [],
  });
  api.notebookOverview.mockResolvedValue({
    vaults: [{ id: "v1", name: "Docs", root: "/tmp/docs" }],
    defaultRoot: "/tmp/docs",
    limits: { noteBytes: 0, assetBytes: 0, files: 0, chunkBytes: 0 },
  });
  api.notebookTree.mockResolvedValue({
    vault: { id: "v1", name: "Docs", root: "/tmp/docs" },
    nodes: [],
    entries: [
      {
        path: "notes/guide.md",
        absolutePath: "/tmp/docs/notes/guide.md",
        name: "guide.md",
        kind: "note",
        size: 120,
        updatedAt: 1700000200,
        favorite: false,
        tags: ["guide"],
        summary: "Local markdown guide",
      },
    ],
    tags: [],
    skipped: 0,
    trash: [],
  });

  render(<GlobalSearch />);

  // Empty-query tabs never display misleading capped badge numbers like 13.
  const sessionsTab = screen.getByRole("tab", { name: "Sessions" });
  expect(sessionsTab.textContent).toBe("Sessions");

  // All landing caps at 12 recent items and offers a View all 16 action.
  expect(screen.queryByText("Session Item 16")).toBeNull();
  const viewAllBtn = screen.getByRole("button", { name: "View all 16" });
  fireEvent.click(viewAllBtn);

  // Sessions tab displays all 16 sessions without capping.
  expect(screen.getByText("All sessions (16)")).toBeTruthy();
  expect(screen.getByText("Session Item 16")).toBeTruthy();

  // Content tab clearly explains full-text search when empty.
  fireEvent.click(screen.getByRole("tab", { name: "Content" }));
  expect(screen.getAllByText("Search session content").length).toBeGreaterThan(0);

  // Knowledge tab immediately loads and previews recent session knowledge and local notes when empty.
  fireEvent.click(screen.getByRole("tab", { name: "Knowledge" }));
  await act(async () => {
    await Promise.resolve();
  });
  expect(api.memoryList).toHaveBeenLastCalledWith({ query: "", tag: "", sort: "updated", page: 0 });
  expect(api.notebookOverview).toHaveBeenCalledTimes(1);
  expect(api.notebookTree).toHaveBeenCalledWith("v1", "", "", "updated");
  expect(screen.getAllByText("Recent Architecture Note").length).toBeGreaterThan(0);
  expect(screen.getByText("guide")).toBeTruthy();

  // Pressing Enter opens the highlighted recent knowledge entry.
  const input = screen.getByPlaceholderText("Search sessions, content & knowledge…");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(api.memoryNavigate).toHaveBeenCalledWith("?memory=entry/mem-recent");
});
