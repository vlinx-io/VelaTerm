//! Store-level behaviour of placing existing sessions into panes: moves commit in one update and never end a
//! process, a displaced named session survives in the background under the live-tab limit, and the actions fall
//! back to plain opening when there is no pane to place into.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../ipc/commands", () => ({
  createWorktree: vi.fn(),
  getSessionCwd: vi.fn().mockResolvedValue(null),
  ptyKill: vi.fn().mockResolvedValue(undefined),
  listShells: vi.fn().mockResolvedValue([]),
}));
vi.mock("../ipc/tree", () => ({ listTree: vi.fn() }));
vi.mock("../ipc/chat", () => ({
  chatClear: vi.fn(),
  setSessionEngine: vi.fn(),
  chatStop: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../notify", () => ({ notify: vi.fn() }));
vi.mock("../ipc/transport", () => ({ isTauri: true, invokeNative: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../platform", () => {
  const env = {
    kind: "tauri",
    isTauri: true,
    isElectron: false,
    isBrowser: false,
    isRemoteWindow: false,
    hasNativeHost: true,
    isMac: false,
  };
  return { env, platform: { env, dialog: { pickDirectory: vi.fn(), saveFile: vi.fn() } } };
});

import { ptyKill } from "../ipc/commands";
import { chatStop } from "../ipc/chat";
import { collectSessionIds, findBySession } from "../layout/CenterPane/paneTree";
import type { Session } from "../types";
import { useTermStore } from "./termStore";

function mkSession(id: string): Session {
  return {
    id,
    projectId: "p1",
    groupId: null,
    name: id,
    kind: "claude",
    shell: null,
    cwd: "/tmp",
    envJson: null,
    initCmd: null,
    hotkey: null,
    parentSessionId: null,
    collapsed: false,
    worktreePath: null,
    sortOrder: 0,
    createdAt: 0,
  };
}

function seed(ids: string[]) {
  useTermStore.setState({
    projects: [
      { id: "p1", name: "P", rootPath: "/tmp", color: null, sortOrder: 0, collapsed: false, createdAt: 0 },
    ],
    groups: [],
    sessions: ids.map(mkSession),
    runtimes: Object.fromEntries(ids.map((id) => [id, { status: "idle" as const }])),
    epochs: {},
    ephemeralSessions: {},
    dormantSessions: {},
    pendingPrompts: {},
    openTabs: [],
    pinnedTabs: [],
    activeTabId: null,
    lastActiveSessionTabId: null,
    paneTrees: {},
    activeSessionId: null,
    focusedPaneId: null,
    liveTabs: [],
    docTabs: {},
    browserTabs: {},
    notifications: {},
    liveEvictNotice: null,
    liveEvictAsk: false,
    maxLiveTabs: 32,
    singleTabMode: true,
    defaultShell: "",
  });
}

/** Tab ID showing each session, across visible and background tabs. */
function shownIn(): Record<string, string> {
  const s = useTermStore.getState();
  const out: Record<string, string> = {};
  for (const tabId of [...s.openTabs, ...s.liveTabs]) {
    for (const sid of collectSessionIds(s.paneTrees[tabId])) out[sid] = tabId;
  }
  return out;
}

beforeEach(() => {
  vi.mocked(ptyKill).mockClear();
  vi.mocked(chatStop).mockClear();
});

afterEach(() => {
  localStorage.clear();
});

describe("closing session tabs", () => {
  it.each(["background", "visible"] as const)("ends each %s session through its engine and preserves existing unread markers", (location) => {
    seed(["A", "B", "C", "D"]);
    useTermStore.setState({
      sessions: [
        { ...mkSession("A"), engine: "chat" },
        { ...mkSession("B"), engine: "tui" },
        { ...mkSession("C"), engine: "chat" },
        { ...mkSession("D"), engine: "chat" },
      ],
    });
    const st = useTermStore.getState();
    st.openSession("A");
    st.openSessionInSplit("B", "horizontal");
    st.openSession("C", { newTab: location === "visible" });
    st.openSession("D", { newTab: location === "visible" });
    useTermStore.setState({ notifications: { C: 123 } });
    expect(useTermStore.getState().liveTabs).toEqual(location === "background" ? ["A", "C"] : []);

    const close = location === "background" ? st.closeLiveTab : st.closeTab;
    close("A");
    close("C");
    close("C"); // Closing the same removed tab must not stop its sessions again.

    expect(vi.mocked(chatStop).mock.calls).toEqual([["A"], ["C"]]);
    expect(vi.mocked(ptyKill).mock.calls).toEqual([["B"]]);
    expect(useTermStore.getState().notifications).toEqual({ C: 123 });
    expect(shownIn()).toEqual({ D: "D" });
    expect(useTermStore.getState().activeSessionId).toBe("D");
  });
});

describe("openSessionInSplit", () => {
  it("moves a session from a background tab next to the focused pane without ending it", () => {
    seed(["A", "B"]);
    const st = useTermStore.getState();
    st.openSession("B");
    st.openSession("A"); // Single-tab mode sends B's tab to the background.
    expect(useTermStore.getState().liveTabs).toEqual(["B"]);

    useTermStore.getState().openSessionInSplit("B", "horizontal", { source: "sidebar" });

    const s = useTermStore.getState();
    expect(s.liveTabs).toEqual([]);
    expect(shownIn()).toEqual({ A: "A", B: "A" });
    expect(s.activeSessionId).toBe("B");
    expect(s.focusedPaneId).toBe(findBySession(s.paneTrees.A, "B")?.paneId);
    expect(ptyKill).not.toHaveBeenCalled();
  });

  it("opens a new tab when the active tab has no panes", () => {
    seed(["A"]);
    useTermStore.getState().openSessionInSplit("A", "vertical");
    const s = useTermStore.getState();
    expect(s.openTabs).toEqual(["A"]);
    expect(s.pinnedTabs).toEqual(["A"]);
  });

  it("wakes a dormant session it places", () => {
    seed(["A", "B"]);
    useTermStore.getState().openSession("A");
    useTermStore.setState({ dormantSessions: { B: true } });
    useTermStore.getState().openSessionInSplit("B", "horizontal");
    const s = useTermStore.getState();
    expect(s.dormantSessions).toEqual({});
    expect(s.epochs.B).toBe(1);
  });
});

describe("openSessionInPane", () => {
  it("resolves an open overflow prompt when a background tab becomes viewed", async () => {
    seed(["A", "B", "C"]);
    const working = { status: "running", agent: "claude", agentState: "working" } as const;
    useTermStore.setState({ maxLiveTabs: 1, runtimes: { A: working, B: working } });
    const { openSession } = useTermStore.getState();
    openSession("A");
    openSession("B");
    openSession("C");
    expect(useTermStore.getState().liveEvictAsk).toBe(true);

    useTermStore.setState({ runtimes: { A: { ...working, agentState: "waiting" }, B: working } });
    await Promise.resolve();

    const state = useTermStore.getState();
    expect(state.liveTabs).toEqual(["B"]);
    expect(state.liveEvictAsk).toBe(false);
    expect(state.liveEvictNotice?.label).toBe("A");
  });

  it("evicts the oldest viewed tab when a single-tab switch exceeds the limit", () => {
    seed(["A", "B", "C"]);
    useTermStore.setState({
      maxLiveTabs: 1,
      runtimes: {
        A: { status: "running", agent: "claude", agentState: "waiting" },
        B: { status: "running", agent: "claude", agentState: "waiting" },
      },
    });
    const { openSession } = useTermStore.getState();
    openSession("A");
    openSession("B");
    openSession("C");

    const state = useTermStore.getState();
    expect(state.liveTabs).toEqual(["B"]);
    expect(state.liveEvictNotice?.label).toBe("A");
    expect(state.liveEvictAsk).toBe(false);
  });

  it("keeps the displaced named session alive in a background tab", () => {
    seed(["A", "B"]);
    const st = useTermStore.getState();
    st.openSession("A", { newTab: true });
    st.openSession("B", { newTab: true });
    st.setActiveTab("A");

    useTermStore.getState().openSessionInPane("B");

    const s = useTermStore.getState();
    expect(s.openTabs).toEqual(["B"]);
    expect(s.liveTabs).toEqual(["A"]);
    expect(shownIn()).toEqual({ A: "A", B: "B" });
    expect(s.activeTabId).toBe("B");
    expect(ptyKill).not.toHaveBeenCalled();
  });

  it("applies live-tab eviction to the displaced session's tab", () => {
    seed(["A", "B", "C"]);
    const st = useTermStore.getState();
    st.openSession("C");
    st.openSession("B"); // C goes to the background.
    useTermStore.setState({ maxLiveTabs: 1 });
    useTermStore.getState().openSessionInPane("A"); // B joins the background, over the limit of one.

    const s = useTermStore.getState();
    expect(s.liveTabs).toEqual(["B"]);
    expect(s.liveEvictNotice?.label).toBe("C");
    expect(shownIn()).toEqual({ A: "A", B: "B" });
  });
});

describe("splitting a tiled tab", () => {
  it("splits the pane the split was requested for", async () => {
    seed(["L", "C1", "N3"]);
    const st = useTermStore.getState();
    for (const id of ["L", "C1", "N3"]) st.openSession(id, { newTab: true });
    useTermStore.getState().tileSessions(["L", "C1", "N3"]);

    // Tiling focuses L, so request the split on N3 to prove the requested pane wins over the default focus.
    expect(useTermStore.getState().activeSessionId).toBe("L");
    const tree = useTermStore.getState().paneTrees.L;
    const bottomRightPane = findBySession(tree, "N3")!.paneId;
    useTermStore.getState().focusPane(bottomRightPane, "N3");
    await useTermStore.getState().splitNew("vertical", "pane-button");

    const s = useTermStore.getState();
    const grid = s.paneTrees[s.activeTabId!];
    const eph = Object.keys(s.ephemeralSessions)[0];
    expect(grid.kind === "split" && grid.a).toEqual(findBySession(tree, "L"));
    expect(grid.kind === "split" && collectSessionIds(grid.b)).toEqual(["C1", "N3", eph]);
    const n3Split = grid.kind === "split" && grid.b.kind === "split" ? grid.b.b : null;
    expect(n3Split?.kind === "split" && n3Split.dir).toBe("vertical");
  });
});

describe("splitNew shell resolution", () => {
  const gitBash = "C:\\Program Files\\Git\\bin\\bash.exe";

  it("uses defaultShell when splitting from an agent session", async () => {
    seed(["A"]);
    useTermStore.setState({
      defaultShell: gitBash,
      sessions: [{ ...mkSession("A"), kind: "zcode", shell: null }],
    });
    useTermStore.getState().openSession("A");

    await useTermStore.getState().splitNew("horizontal", "pane-button");

    const s = useTermStore.getState();
    const eph = Object.values(s.ephemeralSessions)[0];
    expect(eph?.kind).toBe("terminal");
    expect(eph?.shell).toBe(gitBash);
  });

  it("uses defaultShell rather than an agent session's own shell", async () => {
    seed(["A"]);
    useTermStore.setState({
      defaultShell: gitBash,
      sessions: [{ ...mkSession("A"), kind: "claude", shell: "powershell.exe" }],
    });
    useTermStore.getState().openSession("A");

    await useTermStore.getState().splitNew("horizontal", "pane-button");

    const eph = Object.values(useTermStore.getState().ephemeralSessions)[0];
    expect(eph?.shell).toBe(gitBash);
  });

  it("inherits an explicit terminal shell and falls back to defaultShell when unset", async () => {
    seed(["T1", "T2"]);
    useTermStore.setState({
      defaultShell: gitBash,
      sessions: [
        { ...mkSession("T1"), kind: "terminal", shell: "pwsh.exe" },
        { ...mkSession("T2"), kind: "terminal", shell: null },
      ],
    });

    useTermStore.getState().openSession("T1");
    await useTermStore.getState().splitNew("horizontal", "pane-button");
    const fromExplicit = Object.values(useTermStore.getState().ephemeralSessions)[0];
    expect(fromExplicit?.shell).toBe("pwsh.exe");

    useTermStore.getState().openSession("T2", { newTab: true });
    await useTermStore.getState().splitNew("horizontal", "pane-button");
    const fromSystemDefault = Object.values(useTermStore.getState().ephemeralSessions).find(
      (s) => s.parentSessionId === "T2",
    );
    expect(fromSystemDefault?.shell).toBe(gitBash);
  });

  it("leaves shell null when defaultShell is empty", async () => {
    seed(["A"]);
    useTermStore.getState().openSession("A");

    await useTermStore.getState().splitNew("horizontal", "pane-button");

    const eph = Object.values(useTermStore.getState().ephemeralSessions)[0];
    expect(eph?.shell).toBeNull();
  });
});

describe("placing a session after closing panes", () => {
  it("still places a closed session beside a fresh split terminal", async () => {
    seed(["L", "C1", "N3"]);
    const st = useTermStore.getState();
    for (const id of ["L", "C1", "N3"]) st.openSession(id, { newTab: true });
    useTermStore.getState().tileSessions(["L", "C1", "N3"]);

    for (const id of ["N3", "C1"]) {
      const s = useTermStore.getState();
      s.focusPane(findBySession(s.paneTrees[s.activeTabId!], id)!.paneId, id);
      useTermStore.getState().closePane();
    }
    let s = useTermStore.getState();
    s.focusPane(findBySession(s.paneTrees[s.activeTabId!], "L")!.paneId, "L");
    await useTermStore.getState().splitNew("vertical", "pane-button");

    s = useTermStore.getState();
    const eph = Object.keys(s.ephemeralSessions)[0];
    const ephPane = findBySession(s.paneTrees[s.activeTabId!], eph)!.paneId;
    useTermStore.getState().openSessionInSplit("C1", "horizontal", { paneId: ephPane, source: "drop" });

    s = useTermStore.getState();
    const tree = s.paneTrees[s.activeTabId!];
    expect(collectSessionIds(tree)).toEqual(["L", eph, "C1"]);
    // [L over [eph | C1]]: the drop split the fresh terminal sideways, as requested.
    const lower = tree.kind === "split" ? tree.b : null;
    expect(tree.kind === "split" && tree.dir).toBe("vertical");
    expect(lower?.kind === "split" && [lower.dir, collectSessionIds(lower)]).toEqual(["horizontal", [eph, "C1"]]);
    expect(s.activeSessionId).toBe("C1");
    expect(s.focusedPaneId).toBe(findBySession(tree, "C1")!.paneId);
  });
});

describe("tileSessions", () => {
  it("tiles sessions from several tabs into one pinned 2×2 tab", () => {
    seed(["A", "B", "C", "D"]);
    const st = useTermStore.getState();
    for (const id of ["A", "B", "C", "D"]) st.openSession(id, { newTab: true });

    useTermStore.getState().tileSessions(["A", "B", "C", "D"]);

    const s = useTermStore.getState();
    expect(s.openTabs).toEqual(["A"]);
    expect(s.pinnedTabs).toEqual(["A"]);
    expect(collectSessionIds(s.paneTrees.A)).toEqual(["A", "C", "B", "D"]);
    expect(s.activeTabId).toBe("A");
    expect(ptyKill).not.toHaveBeenCalled();
  });

  it("skips browser nodes and opens a single remaining session normally", () => {
    seed(["A", "W"]);
    useTermStore.setState({
      sessions: [mkSession("A"), { ...mkSession("W"), kind: "browser" }],
    });
    useTermStore.getState().tileSessions(["A", "W"]);
    const s = useTermStore.getState();
    expect(s.openTabs).toEqual(["A"]);
    expect(collectSessionIds(s.paneTrees.A)).toEqual(["A"]);
  });
});
