import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Group, Project, Session } from "../../types";
import type { TreeHandlers } from "./ProjectTree";

const mocks = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  setProjectCollection: vi.fn(),
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count, getItemKey }: { count: number; getItemKey: (index: number) => string }) => ({
    getTotalSize: () => count * 28,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({ index, key: getItemKey(index), start: index * 28 })),
    measureElement: () => {},
    measure: () => {},
    scrollToIndex: () => {},
  }),
}));
vi.mock("../../store/termStore", () => ({
  useTermStore: Object.assign(
    (selector: (state: Record<string, unknown>) => unknown) => selector(mocks.state),
    { getState: () => mocks.state },
  ),
  isVisibleSession: () => false,
}));
vi.mock("../../store/projectCollections", () => ({
  setProjectCollection: mocks.setProjectCollection,
}));
vi.mock("../../i18n", () => ({ useT: () => (key: string) => key }));
vi.mock("../../components/Icons", () => ({ default: new Proxy({}, { get: () => () => null }) }));
vi.mock("../../components/StatusIndicator", () => ({ StatusIndicator: () => null }));
vi.mock("../sessionViewers/sessionMeta", () => ({ SessionKindIcon: () => null }));
vi.mock("../../hooks/useGitBranch", () => ({ useGitBranch: () => null, useLinkedWorktrees: () => new Map() }));
vi.mock("../../hooks/shortcutRegistry", () => ({
  DEFAULT_BINDINGS: { openProject: "Mod+O" },
  formatCombo: (combo: string) => combo,
}));
vi.mock("../../ipc/shareBase", () => ({ isShareSurface: false, shareBasePath: "" }));
// Keyboard navigation hands focus back to the terminal; the real registry pulls in the transport.
vi.mock("../../terminal/registry", () => ({ focusTerminal: vi.fn() }));
vi.mock("../../sharing/sessionNavigation", () => ({
  navigateSharedSession: vi.fn(),
  sharedSessionUrl: () => "",
}));

import { ProjectTree } from "./ProjectTree";

const project = (id: string, name: string, sortOrder: number, collectionId: string | null, collapsed = true): Project => ({
  id,
  name,
  rootPath: `/tmp/${id}`,
  sortOrder,
  collapsed,
  createdAt: 0,
  collectionId,
});
const handlers = (overrides: Partial<TreeHandlers> = {}): TreeHandlers => ({
  view: {
    id: "main",
    name: "Main",
    treeFilter: "",
    statusFilter: null,
    statusFilterIds: null,
    markFilter: null,
    collapsedOverrides: null,
  },
  isPrimary: true,
  onContext: vi.fn(),
  contextId: null,
  renamingId: null,
  renameVal: "",
  renameError: null,
  onNewCollection: vi.fn(),
  setRenameVal: vi.fn(),
  commitRename: vi.fn(),
  cancelRename: vi.fn(),
  onAddSession: vi.fn(),
  onAddGroup: vi.fn(),
  ...overrides,
});
const names = (container: HTMLElement) =>
  Array.from(container.querySelectorAll(".row .nm")).map((el) => el.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.setProjectCollection.mockResolvedValue(undefined);
  mocks.state = {
    projects: [project("p1", "app", 1, null, false)],
    groups: [] as Group[],
    sessions: [],
    ephemeralSessions: {},
    runtimes: {},
    notifications: {},
    treeLoaded: true,
    shortcutOverrides: {},
    activeSessionId: null,
    revealProjectId: null,
    revealSuppressId: null,
    density: "regular",
    navLayout: "regular",
    selection: [],
    selectionAnchor: null,
    setCreateProjectModalOpen: vi.fn(),
    importProject: vi.fn(),
    setCloneModalOpen: vi.fn(),
    toggleCollapsed: vi.fn(),
    openSession: vi.fn(),
    setRevealProject: vi.fn(),
    setRevealSuppress: vi.fn(),
    moveNode: vi.fn(),
    moveMany: vi.fn(),
    selectSingle: vi.fn(),
    toggleSelect: vi.fn(),
    setSelection: vi.fn(),
    setInspectTarget: vi.fn(),
    setSidebarTreeViewCollapsed: vi.fn(),
  };
});

const group = (id: string, name: string, worktreePath: string | null = null): Group => ({
  id, projectId: "p1", parentGroupId: null, name, sortOrder: 1, collapsed: false, worktreePath,
} as Group);
const session = (
  id: string, sortOrder: number, extra: Partial<Session> = {},
): Session => ({
  id, projectId: "p1", groupId: "g1", name: id, kind: "terminal", sortOrder, collapsed: false, ...extra,
} as Session);
beforeEach(() => {
  mocks.state.groups = [group("g1", "Feature")];
});
const filtered = (treeFilter: string) => handlers({ view: { ...handlers().view, treeFilter } });

it("filters the timeline without adding an unmatched parent or losing a match in a collapsed group", () => {
  mocks.state.groups = [{ ...group("g1", "Feature"), collapsed: true }];
  mocks.state.sessions = [session("parent", 1), session("child", 2, { parentSessionId: "parent" })];
  const view = { ...handlers().view, chronological: true };
  const ui = render(<ProjectTree {...handlers({ view: { ...view, treeFilter: "child" } })} />);
  expect(names(ui.container)).toEqual(["child"]);
  ui.rerender(<ProjectTree {...handlers({ view: { ...view, treeFilter: "Feature" } })} />);
  expect(names(ui.container)).toEqual(["parent", "child"]);
  ui.rerender(<ProjectTree {...handlers({ view: { ...view, statusFilter: ["asking"], statusFilterIds: { child: true } } })} />);
  expect(names(ui.container)).toEqual(["child"]);
});

describe("search text filtering", () => {
  it("keeps a matching session visible after it is renamed to something the text no longer matches", () => {
    mocks.state.sessions = [session("api-old", 1), session("other", 2)];
    const { container, rerender } = render(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["app", "Feature", "api-old"]);

    mocks.state.sessions = [session("api-old", 1, { name: "renamed" }), session("other", 2)];
    rerender(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["app", "Feature", "renamed"]);
  });

  it("keeps a matching group and its contents visible after the group is renamed", () => {
    mocks.state.groups = [group("g1", "Api work")];
    mocks.state.sessions = [session("s1", 1)];
    const { container, rerender } = render(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["app", "Api work", "s1"]);

    mocks.state.groups = [group("g1", "Backend")];
    rerender(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["app", "Backend", "s1"]);
  });

  it("judges renamed items by their new name once the search text changes", () => {
    mocks.state.sessions = [session("api-old", 1), session("other", 2)];
    const { container, rerender } = render(<ProjectTree {...filtered("api")} />);
    mocks.state.sessions = [session("api-old", 1, { name: "renamed" }), session("other", 2)];
    rerender(<ProjectTree {...filtered("api")} />);

    rerender(<ProjectTree {...filtered("ren")} />);
    expect(names(container)).toEqual(["app", "Feature", "renamed"]);
    rerender(<ProjectTree {...filtered("api")} />);
    expect(container.querySelectorAll(".row .nm")).toHaveLength(0);
  });
});

describe("nodes created while filtering", () => {
  const collection = (id: string, name: string): Project => ({ ...project(id, name, 0, null, false), rootPath: "" });

  it("keeps a group created under a search filter visible until the text changes", () => {
    mocks.state.sessions = [session("api", 1)];
    const { container, rerender } = render(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["app", "Feature", "api"]);

    mocks.state.groups = [group("g1", "Feature"), { ...group("g2", "Empty"), sortOrder: 2 }];
    rerender(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["app", "Feature", "api", "Empty"]);

    rerender(<ProjectTree {...filtered("pi")} />);
    expect(names(container)).toEqual(["app", "Feature", "api"]);
  });

  it("keeps a group created under a marker filter visible", () => {
    const marked = handlers({ view: { ...handlers().view, markFilter: "red" } });
    mocks.state.sessions = [session("s1", 1, { mark: "red" })];
    const { container, rerender } = render(<ProjectTree {...marked} />);
    expect(names(container)).toEqual(["app", "Feature", "s1"]);

    mocks.state.groups = [group("g1", "Feature"), { ...group("g2", "Empty"), sortOrder: 2 }];
    rerender(<ProjectTree {...marked} />);
    expect(names(container)).toEqual(["app", "Feature", "s1", "Empty"]);
  });

  it("keeps a collection created under a filter visible", () => {
    mocks.state.sessions = [session("api", 1)];
    const { container, rerender } = render(<ProjectTree {...filtered("api")} />);
    mocks.state.projects = [...(mocks.state.projects as Project[]), collection("c1", "Archive")];
    rerender(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["Archive", "app", "Feature", "api"]);
  });

  it("does not treat nodes already present when the tree loads as new", () => {
    mocks.state.treeLoaded = false;
    mocks.state.sessions = [session("api", 1)];
    const { container, rerender } = render(<ProjectTree {...filtered("api")} />);
    mocks.state.treeLoaded = true;
    mocks.state.projects = [...(mocks.state.projects as Project[]), collection("c1", "Archive")];
    rerender(<ProjectTree {...filtered("api")} />);
    expect(names(container)).toEqual(["app", "Feature", "api"]);
  });
});

describe("sidebar session limit", () => {
  it("resets a group's expanded page when the group is closed", () => {
    mocks.state.limitSidebarSessions = true;
    const ids = Array.from({ length: 8 }, (_, i) => `session-${i}`);
    mocks.state.sessions = ids.map((id, i) => session(id, i));
    const { container, rerender } = render(<ProjectTree {...handlers()} />);
    const initialNames = names(container);

    fireEvent.click(screen.getByRole("button", { name: "tree.showMoreSessions" }));
    expect(names(container)).toEqual(["app", "Feature", ...ids]);
    fireEvent.click(container.querySelector(".row.group .tw")!);
    expect(mocks.state.toggleCollapsed).toHaveBeenCalledWith("group", "g1");
    mocks.state.groups = [{ ...group("g1", "Feature"), collapsed: true }];
    rerender(<ProjectTree {...handlers()} />);
    expect(names(container)).toEqual(["app", "Feature"]);
    mocks.state.groups = [group("g1", "Feature")];
    rerender(<ProjectTree {...handlers()} />);
    expect(names(container)).toEqual(initialNames);
  });

  it.each([
    { sortByActivity: false, newSessionsAtTop: false, fromTop: false },
    { sortByActivity: false, newSessionsAtTop: true, fromTop: true },
    { sortByActivity: true, newSessionsAtTop: false, fromTop: true },
  ])("pages from the expected end with %o", ({ fromTop, ...order }) => {
    Object.assign(mocks.state, order, { limitSidebarSessions: true });
    const ids = Array.from({ length: 11 }, (_, i) => `session-${i}`);
    mocks.state.sessions = ids.map((id, i) => session(id, i, { groupId: null }));
    if (order.sortByActivity) {
      mocks.state.sessionActivity = Object.fromEntries(ids.map((id, i) => [id, i + 1]));
      ids.reverse();
    }
    const { container, rerender } = render(<ProjectTree {...handlers()} />);
    const shown = () => names(container).slice(2);
    const more = "tree.showMoreSessions";

    expect(shown()).toEqual(fromTop ? [...ids.slice(0, 5), more] : [more, ...ids.slice(-5)]);
    rerender(<ProjectTree {...filtered("session-")} />);
    expect(names(container)).toEqual(["app", ...ids]);
    rerender(<ProjectTree {...handlers()} />);

    fireEvent.click(screen.getByRole("button", { name: more }));
    expect(shown()).toEqual(fromTop ? [...ids.slice(0, 10), more] : [more, ...ids.slice(-10)]);
    fireEvent.click(screen.getByRole("button", { name: more }));
    expect(shown()).toEqual(ids);
  });

  it("keeps a worktree group intact across the session limit boundary", () => {
    mocks.state.limitSidebarSessions = true;
    mocks.state.newSessionsAtTop = true;
    mocks.state.groups = [];
    mocks.state.sessions = [
      session("s0", 0, { groupId: null }),
      session("s1", 1, { groupId: null }),
      session("s2", 2, { groupId: null }),
      session("wt-a", 3, { groupId: null, worktreePath: "/repo/.wt/feat" }),
      session("wt-b", 4, { groupId: null, worktreePath: "/repo/.wt/feat" }),
      session("wt-c", 5, { groupId: null, worktreePath: "/repo/.wt/feat" }),
      session("s6", 6, { groupId: null }),
    ];
    const { container } = render(<ProjectTree {...handlers()} />);
    expect(names(container)).toEqual(["app", "s0", "s1", "s2", "feat", "wt-a", "wt-b", "wt-c", "tree.showMoreSessions"]);

    fireEvent.click(screen.getByRole("button", { name: "tree.showMoreSessions" }));
    expect(names(container)).toEqual(["app", "s0", "s1", "s2", "feat", "wt-a", "wt-b", "wt-c", "s6"]);
  });

  it("places Show more before sessions rather than before a child group's worktree", () => {
    mocks.state.limitSidebarSessions = true;
    mocks.state.groups = [{ ...group("g1", "Feature"), worktreePath: "/repo/.wt/group-wt" }];
    mocks.state.sessions = Array.from({ length: 6 }, (_, i) => session(`s${i}`, i, { groupId: null }));
    const { container } = render(<ProjectTree {...handlers()} />);
    expect(names(container)).toEqual([
      "app",
      "group-wt",
      "Feature",
      "tree.showMoreSessions",
      "s1",
      "s2",
      "s3",
      "s4",
      "s5",
    ]);
  });
});
