import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { chatMarkdown } from "./markdownMath";
import { EditorView } from "@codemirror/view";
import { platform } from "../../../platform";
import type { ChatEvent, ChatPermission, ChatRow, ChatSnapshot } from "../../../ipc/chat";
import type { TranslationSession, TranslationSettings } from "../../../ipc/translation";
import type { SessionPermissionState } from "../../../hooks/useSessionPermissionState";
import type { PermissionAnswer } from "./permissionCards";
import type { ReactNode } from "react";

vi.mock("../../../hooks/shortcutRegistry", async (original) => ({
  ...await original<typeof import("../../../hooks/shortcutRegistry")>(), IS_MAC: true,
}));

vi.mock("../../../ipc/transport", async (original) => ({
  ...await original<typeof import("../../../ipc/transport")>(), invoke: vi.fn(), listen: vi.fn(), onTransportDisconnect: vi.fn(), onTransportReconnect: vi.fn(),
}));
const switchTo = vi.hoisted(() => vi.fn());
vi.mock("./engineSwitch", () => ({ useEngineSwitch: () => ({ switchTo, confirm: null }) }));
// Exercise the pane's orchestration; menu layout is covered separately by the controls themselves.
vi.mock("./controls", () => ({
  LevelBar: () => null,
  ControlChip: ({ title, label, value, options, onPick, disabled, footer, keepLabel, onKeepCurrent, defaultValue }: {
    title: string; label?: string; value: string; options: { value: string; label: string; tag?: string }[];
    onPick: (value: string, keep: boolean) => void; disabled?: boolean; footer?: ReactNode;
    keepLabel?: string; onKeepCurrent?: (value: string) => void; defaultValue?: string;
  }) => <><select aria-label={title} data-label={label} data-default-value={defaultValue} value={value} disabled={disabled} onChange={(event) => onPick(event.target.value, true)}>
    {options.map((option) => <option key={option.value} value={option.value}>{option.label}{option.tag ? ` — ${option.tag}` : ""}</option>)}
  </select>{keepLabel && <label><input type="checkbox" onChange={event => {
    if (event.target.checked) onKeepCurrent?.(value);
  }} />{keepLabel}</label>}{footer}</>,
}));
vi.mock("./permissionCards", () => ({
  PermissionCard: ({ request, onAnswer }: {
    request: ChatPermission; onAnswer: (request: ChatPermission, reply: PermissionAnswer) => void;
  }) => <button onClick={() => onAnswer(request, { allow: true, mode: "acceptEdits" })}>Approve plan</button>,
  DelegatedPermissionCard: ({ item, onAnswer }: {
    item: { request: ChatPermission }; onAnswer: (request: ChatPermission, reply: PermissionAnswer) => void;
  }) => <button onClick={() => onAnswer(item.request, { allow: true })}>Approve delegated</button>,
}));

import { invoke, listen, onTransportDisconnect, onTransportReconnect } from "../../../ipc/transport";
import { COMPOSER_CHIP_IDS, DEFAULT_COMPOSER_INLINE_CHIPS } from "../../../store/settings";
import { useTermStore } from "../../../store/termStore";
import { MAX_IMAGES } from "./attachments";
import { ChatPane } from "./ChatPane";
import { useOutbox } from "./outbox";
import { cachedChat, clearChatCache } from "./chatCache";

let eventCallback: (event: ChatEvent) => void;
let permissions: ChatPermission[];
let complete: (value?: unknown) => void;
let reject: (reason: Error) => void;
let snapshotOverrides: Partial<ChatSnapshot>;
let disconnectCallback: () => void;
let reconnectCallback: () => void;

beforeEach(() => {
  window.history.replaceState(null,"","/");
  document.documentElement.dataset.theme = "light";
  clearChatCache();
  useOutbox.setState({ sessions: {} });
  snapshotOverrides = {};
  permissions = [];
  switchTo.mockReset();
  vi.mocked(invoke).mockReset();
  const disconnectListeners = new Set<() => void>();
  disconnectCallback = () => disconnectListeners.forEach(callback => callback());
  vi.mocked(onTransportDisconnect).mockImplementation(callback => {
    disconnectListeners.add(callback); return () => { disconnectListeners.delete(callback); };
  });
  const reconnectListeners = new Set<() => void>();
  reconnectCallback = () => reconnectListeners.forEach(callback => callback());
  vi.mocked(onTransportReconnect).mockImplementation(callback => {
    reconnectListeners.add(callback); return () => { reconnectListeners.delete(callback); };
  });
  const chatListeners = new Set<(event: ChatEvent) => void>();
  eventCallback = event => chatListeners.forEach(callback => callback(event));
  vi.mocked(listen).mockImplementation((name, callback) => {
    const listener = callback as (event: ChatEvent) => void;
    if (name === "chat://event/s") chatListeners.add(listener);
    return Promise.resolve(() => { chatListeners.delete(listener); });
  });
  // Every chip inline: jsdom reports no widths, so nothing folds into a More row and the assertions below
  // can reach every chip directly.
  useTermStore.setState({ markdownComposer: false, chatModel: "old-model", chatModelByKind: { claude: "old-model" }, chatEffortByModel: {}, runtimes: {}, agentDefaults: {}, composerInlineChips: [...COMPOSER_CHIP_IDS], chatImageMaxMb: 2, chatPromptSuggestions: true });
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "agent_permission_catalog") {
      const agent = (args as { agent: string }).agent;
      return Promise.resolve({ modes: agent === "codex" ? ["read-only", "auto", "full-access"]
        : agent === "opencode" ? ["default", "bypassPermissions"]
        : ["plan", "default", "acceptEdits", "auto", "bypassPermissions"], selected: "default" }) as Promise<never>;
    }
    if (command === "agent_set_default_permission") {
      const { agent, mode } = args as { agent: string; mode: string };
      return Promise.resolve({ [agent]: { permissionMode: mode } }) as Promise<never>;
    }
    if (command === "chat_snapshot") return Promise.resolve({
      submissionReceipts: true, running: true, model: "old-model", mode: "default", rows: [], queue: [], permissions, commands: [], configKeys: [], ...snapshotOverrides,
    }) as Promise<never>;
    if (command === "chat_models") return Promise.resolve([
      { id: "old-model", label: "Old", description: "", effortLevels: ["high"] },
      { id: "new-model", label: "New", description: "", effortLevels: ["high"] },
    ]) as Promise<never>;
    if (command === "chat_set_model" || command === "chat_set_mode") {
      return new Promise<unknown>((resolve, fail) => { complete = resolve; reject = fail; }) as Promise<never>;
    }
    return Promise.resolve(command === "chat_send" ? "sent" : undefined) as Promise<never>;
  });
});
afterEach(cleanup);

it("ignores prompt suggestions outside Claude Code", async () => {
  const { container } = await mountPane("codex");
  const input = container.querySelector("textarea")!;
  act(() => eventCallback({ type: "promptSuggestion", text: "Write the tests" }));
  expect(input.placeholder).not.toBe("Write the tests");
  expect(input.title).toBe("");
});

it("requires Tab to insert a Claude Code suggestion before sending", async () => {
  const { container } = await mountPane();
  const input = container.querySelector("textarea")!;
  act(() => eventCallback({ type: "promptSuggestion", text: "Write the tests" }));
  expect(input.placeholder).toBe("Write the tests");
  expect(input.title).toBe("Tab to insert");
  expect(input.value).toBe("");
  expect(container.querySelector<HTMLButtonElement>(".sv-send")!.disabled).toBe(true);
  fireEvent.keyDown(input, { key: "Enter", keyCode: 13 });
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  expect(input.value).toBe("");
  expect(input.placeholder).toBe("Write the tests");
  fireEvent.keyDown(input, { key: "Tab" });
  expect(input.value).toBe("Write the tests");
  expect(input.title).toBe("");
  expect(container.querySelector<HTMLButtonElement>(".sv-send")!.disabled).toBe(false);
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  fireEvent.keyDown(input, { key: "Enter", keyCode: 13 });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: "Write the tests" })));
  expect(input.placeholder).not.toBe("Write the tests");
});

it("lets typing override a prediction and never sends it with typed text", async () => {
  const { container } = await mountPane();
  const input = container.querySelector("textarea")!;
  act(() => eventCallback({ type: "promptSuggestion", text: "Write the tests" }));
  fireEvent.change(input, { target: { value: "My own message" } });
  expect(input.placeholder).not.toBe("Write the tests");
  fireEvent.keyDown(input, { key: "Enter", keyCode: 13 });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: "My own message" })));
});

it("retains a prediction when typing and deleting, when deleting an accepted prediction, and after Escape", async () => {
  const { container } = await mountPane();
  const input = container.querySelector("textarea")!;
  act(() => eventCallback({ type: "promptSuggestion", text: "Edit this" }));
  fireEvent.change(input, { target: { value: "Accidental typing" } });
  expect(input.placeholder).not.toBe("Edit this");
  fireEvent.change(input, { target: { value: "" } });
  expect(input.placeholder).toBe("Edit this");
  fireEvent.keyDown(input, { key: "Escape" });
  expect(input.placeholder).toBe("Edit this");
  fireEvent.keyDown(input, { key: "Tab" });
  expect(input.value).toBe("Edit this");
  fireEvent.change(input, { target: { value: "" } });
  expect(input.placeholder).toBe("Edit this");
  fireEvent.keyDown(input, { key: "Tab" });
  expect(input.value).toBe("Edit this");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
});

it("retains a prediction received during typing, replaces it on the next turn and respects the setting", async () => {
  const { container } = await mountPane();
  const input = container.querySelector("textarea")!;
  fireEvent.change(input, { target: { value: "Accidental typing" } });
  act(() => eventCallback({ type: "promptSuggestion", text: "First suggestion" }));
  fireEvent.change(input, { target: { value: "" } });
  expect(input.placeholder).toBe("First suggestion");
  act(() => {
    eventCallback({ type: "turnStarted", startedAt: 100 });
    eventCallback({ type: "turnCompleted" });
    eventCallback({ type: "promptSuggestion", text: "New suggestion" });
  });
  expect(input.placeholder).toBe("New suggestion");
  act(() => {
    useTermStore.setState({ chatPromptSuggestions: false });
    eventCallback({ type: "turnStarted", startedAt: 200 });
    eventCallback({ type: "turnCompleted" });
    eventCallback({ type: "promptSuggestion", text: "Hidden prediction" });
  });
  expect(input.placeholder).not.toBe("Hidden prediction");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
});

it("reads an archive range without acquiring a process or replacing its runtime state", async () => {
  const runtime={status:"running" as const,pid:719,startedAt:100,agent:"codex" as const,agentState:"working" as const};
  useTermStore.setState({runtimes:{s:runtime}});
  snapshotOverrides={running:false,protocolVersion:2,historyGeneration:"fixed",coverage:"complete",readJobId:"index:archive",
    locatedRowId:"first",rows:[{kind:"user",id:"first",text:"Original archived text"}]};
  const view=render(<ChatPane session={{id:"s",projectId:"p",name:"Archive",kind:"codex",engine:"tui",collapsed:false,sortOrder:0,createdAt:0}}
    area={{}} hidden={false} focused multi={false} readOnly historyOnly initialMessageIndex={0}
    onActivate={()=>{}} onSplit={()=>{}} onClose={()=>{}}/>);
  await screen.findByText("Original archived text");
  expect(vi.mocked(invoke).mock.calls.find(([command])=>command==="chat_snapshot")?.[1]).toMatchObject({historyOnly:true,window:{messageIndex:0}});
  expect(useTermStore.getState().runtimes.s).toEqual(runtime);
  expect(cachedChat("s")).toBeUndefined();expect(cachedChat("s\u0000history")?.rows[0].id).toBe("first");
  view.unmount();
  const commands=vi.mocked(invoke).mock.calls.map(([command])=>command);
  expect(commands).not.toEqual(expect.arrayContaining(["chat_attach"]));
  expect(commands.some(command=>["chat_attach","chat_detach","chat_models","chat_start","chat_send","chat_interrupt"].includes(command))).toBe(false);
  expect(commands).toContain("chat_read_cancel");
});

it("recovers from a reconnect backlog too large for one response by reading the recent rows", async () => {
  snapshotOverrides = { startedAt: 1, rowsRevision: 1, rows: [{ kind: "user", id: "stale", text: "Stale message" }] };
  await mountPane();
  await screen.findByText("Stale message");
  const answer = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    const since = (args as { window?: { since?: number } } | undefined)?.window?.since;
    if (command === "chat_snapshot" && since !== undefined) return Promise.reject(new Error("detail_requires_paging: Too large")) as Promise<never>;
    return answer(command, args);
  });
  snapshotOverrides = { startedAt: 1, rowsRevision: 9, rows: [{ kind: "user", id: "fresh", text: "Fresh message" }] };
  await act(async () => reconnectCallback());
  await screen.findByText("Fresh message");
  expect(screen.queryByText("Stale message")).toBeNull();
  expect(screen.queryByText(/detail_requires_paging/)).toBeNull();
});

it("bounds the v2 window during live updates and process reset while retaining a history entry", async () => {
  snapshotOverrides = { protocolVersion: 2, historyGeneration: "generation", coverage: "complete", rowsRevision: 1, startedAt: 1, readJobId: "index:owned" };
  const view = await mountPane();
  act(() => eventCallback({ type: "rows", epoch: 1, revision: 2, rows: Array.from({ length: 400 }, (_,i) => ({ kind: "user" as const, id: `u-${i}`, text: `Message ${i}` })) }));
  await waitFor(() => expect(cachedChat("s")?.rows).toHaveLength(240));
  expect(cachedChat("s")?.rows[0].id).toBe("u-160");expect(cachedChat("s")?.hasMore).toBe(true);
  act(() => eventCallback({ type: "reset", epoch: 2, revision: 1, rows: Array.from({ length: 300 }, (_,i) => ({ kind: "user" as const, id: `reset-${i}`, text: `Reset ${i}` })) }));
  await waitFor(() => expect(cachedChat("s")?.rows[0]?.id).toBe("reset-60"));
  expect(cachedChat("s")?.rows).toHaveLength(240);expect(cachedChat("s")?.hasMore).toBe(true);
  view.unmount();expect(vi.mocked(invoke).mock.calls.some(([command,args]) => command === "chat_read_cancel" && args?.jobId === "index:owned")).toBe(true);
});

it("keeps live v2 rows for a reader scrolled up in a full window", async () => {
  snapshotOverrides = { protocolVersion: 2, historyGeneration: "generation", coverage: "complete", rowsRevision: 1, startedAt: 1 };
  const { container } = await mountPane();
  act(() => eventCallback({ type: "rows", epoch: 1, revision: 2, rows: Array.from({ length: 240 }, (_,i) => ({ kind: "user" as const, id: `u-${i}`, text: `Message ${i}` })) }));
  await waitFor(() => expect(cachedChat("s")?.rows).toHaveLength(240));
  const scroll = container.querySelector<HTMLDivElement>(".sv-scroll")!;
  let top = 500;
  Object.defineProperties(scroll, {
    scrollHeight: { get: () => 2000 }, clientHeight: { get: () => 400 },
    scrollTop: { get: () => top, set: (value: number) => { top = value; } },
  });
  // The first event only records the new geometry; the second parks the reader above the end.
  fireEvent.scroll(scroll);top = 500;fireEvent.scroll(scroll);
  expect(container.querySelector(".sv-to-end")).toBeTruthy();
  act(() => eventCallback({ type: "rows", epoch: 1, revision: 3, rows: [{ kind: "user", id: "reply", text: "Live reply" }] }));
  await waitFor(() => expect(cachedChat("s")?.rows.at(-1)?.id).toBe("reply"));
  expect(cachedChat("s")?.rows).toHaveLength(240);expect(cachedChat("s")?.rows[0].id).toBe("u-1");
  expect(cachedChat("s")?.hasNewer).toBeFalsy();expect(screen.queryByText("Load newer messages")).toBeNull();
});

it("loads the following v2 page when the reader reaches the end of a parked window", async () => {
  snapshotOverrides = { protocolVersion: 2, historyGeneration: "generation", coverage: "complete", hasNewer: true,
    rows: [{ kind: "user", id: "parked", text: "Parked message" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command,args) => command === "chat_snapshot" && (args?.window as { after?: string })?.after
    ? Promise.resolve({ ...snapshotOverrides, pageKind: "history", hasNewer: false, rows: [{ kind: "user", id: "later", text: "Later message" }] }) as Promise<never> : previous(command,args));
  const { container } = await mountPane();
  await screen.findByText("Load newer messages");
  const scroll = container.querySelector<HTMLDivElement>(".sv-scroll")!;
  Object.defineProperties(scroll, { scrollHeight: { get: () => 1000 }, clientHeight: { get: () => 400 }, scrollTop: { get: () => 600, set: () => {} } });
  // The first event only records the new geometry, as a layout change would; the second is the reader's.
  fireEvent.scroll(scroll);fireEvent.scroll(scroll);
  await screen.findByText("Later message");
  expect(screen.queryByText("Load newer messages")).toBeNull();
});

it("restores a copied v2 paging link with the same subscription after browser navigation", async () => {
  window.history.replaceState(null,"","/?chatSession=s&chatBefore=boundary");
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command,args) => command === "chat_snapshot" ? Promise.resolve({
    running: false, protocolVersion: 2, historyGeneration: "generation", coverage: "complete", readJobId: "index:window", rows: [{ kind: "user", id: (args?.window as { before?: string })?.before ? "old-page" : "recent-page", text: "Page body" }], queue: [], permissions: [], commands: [], configKeys: [],
  }) as Promise<never> : previous(command,args));
  try {
    await mountPane("claude",null);
    await waitFor(() => expect(cachedChat("s")?.rows[0]?.id).toBe("old-page"));
    const initial = vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_snapshot")![1];
    expect(initial?.protocolVersion).toBe(2);expect(initial?.window).toMatchObject({ before: "boundary" });
    window.history.replaceState(null,"","/?chatSession=s");act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    await waitFor(() => expect(cachedChat("s")?.rows[0]?.id).toBe("recent-page"));
    const latest = vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_snapshot").at(-1)![1];
    expect(latest?.readJobId).toBe("index:window");
    expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_detail_read" || command === "chat_row")).toBe(false);
  } finally { window.history.replaceState(null,"","/"); }
});

it("cancels a v2 indexing subscription returned after its pane has closed", async () => {
  let finish!: (value: unknown) => void;const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command,args) => command === "chat_snapshot" ? new Promise<unknown>(resolve => {finish=resolve;}) as Promise<never> : previous(command,args));
  const view=await mountPane("claude",null);view.unmount();
  await act(async () => finish({ protocolVersion: 2, readJobId: "index:late", running: false, rows: [], queue: [], permissions: [], commands: [], configKeys: [] }));
  expect(vi.mocked(invoke).mock.calls.some(([command,args]) => command === "chat_read_cancel" && args?.jobId === "index:late")).toBe(true);
});

it("keeps the recent edge complete when an earlier v2 page is added to the retained window", async () => {
  snapshotOverrides = { protocolVersion: 2, historyGeneration: "generation", coverage: "complete", hasMore: true, hasNewer: false,
    rows: [{ kind: "user", id: "recent", text: "Recent retained message" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command,args) => command === "chat_snapshot" && (args?.window as { before?: string })?.before
    ? Promise.resolve({ ...snapshotOverrides, pageKind: "history", hasMore: false, hasNewer: true, rows: [{ kind: "user", id: "older", text: "Earlier retained message" }] }) as Promise<never> : previous(command,args));
  const view = await mountPane();fireEvent.click(view.container.querySelector(".sv-history-more")!);
  await screen.findByText("Earlier retained message");
  expect(cachedChat("s")?.rows.map(row=>row.id)).toEqual(["older","recent"]);
  expect(cachedChat("s")?.hasNewer).toBe(false);expect(screen.queryByText("Load newer messages")).toBeNull();
});

it("downgrades off idle v2 paging and loads earlier live ACP messages after reset and replaceRows", async () => {
  snapshotOverrides = { protocolVersion: 2, historyGeneration: "generation", readJobId: "index:stale", coverage: "complete", hasMore: true, hasNewer: false,
    rows: [{ kind: "user", id: "native:old", text: "Idle indexed message" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  const historyCalls: Array<Record<string, unknown>> = [];
  vi.mocked(invoke).mockImplementation((command, args) => {
    const record = (args ?? {}) as Record<string, unknown>;
    const before = (record.window as { before?: string } | undefined)?.before;
    if (command === "chat_snapshot" && before) {
      historyCalls.push(record);
      return Promise.resolve({
        submissionReceipts: true, running: true, model: "old-model", mode: "default", queue: [], permissions: [], commands: [], configKeys: [],
        pageKind: "history", startedAt: 7, hasNewer: false,
        hasMore: before === "acp-u61",
        rows: [before === "acp-u61"
          ? { kind: "user", id: "acp-u1", text: "Earlier live message" }
          : { kind: "user", id: "acp-u0", text: "First live message" }],
      }) as Promise<never>;
    }
    return previous(command, args);
  });
  const view = await mountPane();
  expect(view.container.querySelector(".sv-history-more")?.tagName).toBe("A");
  act(() => {
    eventCallback({ type: "reset", epoch: 7, revision: 1, hasMore: false, rows: [] });
    eventCallback({ type: "replaceRows", epoch: 7, revision: 2, hasMore: true, rows: [{ kind: "user", id: "acp-u61", text: "Recent live message" }] });
  });
  await screen.findByText("Recent live message");
  fireEvent.click(view.container.querySelector(".sv-history-more")!);
  await screen.findByText("Earlier live message");
  expect(cachedChat("s")?.rows.map(row => row.id)).toEqual(["acp-u1", "acp-u61"]);
  expect(invoke).toHaveBeenCalledWith("chat_read_cancel", { sessionId: "s", jobId: "index:stale" });
  expect(view.container.querySelector(".sv-history-more")?.tagName).toBe("BUTTON");
  fireEvent.click(view.container.querySelector(".sv-history-more")!);
  await screen.findByText("First live message");
  expect(cachedChat("s")?.rows.map(row => row.id)).toEqual(["acp-u0", "acp-u1", "acp-u61"]);
  expect(historyCalls).toHaveLength(2);
  expect(historyCalls[0]?.protocolVersion).toBe(2);
  expect(historyCalls[0]?.historyGeneration).toBe("generation");
  expect(historyCalls[0]?.window).toMatchObject({ before: "acp-u61", epoch: 7, protocolVersion: 2, historyGeneration: "generation", readJobId: "index:stale" });
  expect(historyCalls[1]?.protocolVersion).toBeUndefined();
  expect(historyCalls[1]?.historyGeneration).toBeUndefined();
  expect(historyCalls[1]?.window).toEqual({ before: "acp-u1", epoch: 7, historyOnly: false });
});

it("keeps v2 paged history and active turn state when a large Antigravity session starts and settles background pages", async () => {
  snapshotOverrides = {
    protocolVersion: 2,
    historyGeneration: "agy-gen",
    readJobId: "index:agy",
    coverage: "partial",
    indexing: true,
    hasMore: true,
    hasNewer: false,
    rows: [{ kind: "assistant", id: "agy-h-10", text: "Partial indexed history", streaming: false, detailProtocol: 2, historyGeneration: "agy-gen" }],
  };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  const historyCalls: Array<Record<string, unknown>> = [];
  vi.mocked(invoke).mockImplementation((command, args) => {
    const record = (args ?? {}) as Record<string, unknown>;
    const before = (record.window as { before?: string } | undefined)?.before;
    if (command === "chat_snapshot" && before) {
      historyCalls.push(record);
      return Promise.resolve({
        protocolVersion: 2,
        historyGeneration: "agy-gen",
        submissionReceipts: true,
        running: true,
        model: "old-model",
        mode: "default",
        queue: [],
        permissions: [],
        commands: [],
        configKeys: [],
        pageKind: "history",
        startedAt: 9,
        hasNewer: false,
        hasMore: false,
        rows: [{ kind: "user", id: "agy-h-1", text: "Earliest paged prompt", detailProtocol: 2, historyGeneration: "agy-gen" }],
      }) as Promise<never>;
    }
    return previous(command, args);
  });
  const view = await mountPane("antigravity");
  await screen.findByText("Partial indexed history");

  // Startup emits a v2 reset with partial rows, user sends a prompt and starts a turn, then background indexing settles via replaceRows.
  act(() => {
    eventCallback({
      type: "reset",
      protocolVersion: 2,
      epoch: 9,
      revision: 1,
      hasMore: true,
      positions: { "agy-h-10": -1 },
      rows: [{ kind: "assistant", id: "agy-h-10", text: "Partial indexed history", streaming: false, detailProtocol: 2, historyGeneration: "agy-gen" }],
    });
    eventCallback({ type: "turnStarted", startedAt: Date.now() - 7000 });
    eventCallback({
      type: "rows",
      protocolVersion: 2,
      epoch: 9,
      revision: 2,
      positions: { "live-u1": 0 },
      rows: [{ kind: "user", id: "live-u1", text: "Continue pushing forward!", detailProtocol: 1 }],
    });
    eventCallback({
      type: "replaceRows",
      protocolVersion: 2,
      epoch: 9,
      revision: 3,
      hasMore: true,
      positions: { "agy-h-33": -1, "live-u1": 0 },
      rows: [
        { kind: "assistant", id: "agy-h-33", text: "Latest pre-launch answer", streaming: false, detailProtocol: 2, historyGeneration: "agy-gen" },
        { kind: "user", id: "live-u1", text: "Continue pushing forward!", detailProtocol: 1 },
      ],
    });
  });

  await screen.findByText("Latest pre-launch answer");
  await screen.findByText("Continue pushing forward!");
  expect(screen.getByText(/Working/)).toBeTruthy();

  fireEvent.click(view.container.querySelector(".sv-history-more")!);
  await screen.findByText("Earliest paged prompt");
  expect(historyCalls).toHaveLength(1);
  expect(historyCalls[0]?.protocolVersion).toBe(2);
  expect(historyCalls[0]?.historyGeneration).toBe("agy-gen");
});

it("keeps the running model visible on discovery failure and restores choices after retry", async () => {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let failModels = true;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_models" && failModels
    ? Promise.reject(new Error("model discovery timed out")) : previous(command, args));
  await mountPane("codex", null);
  await screen.findByText("Could not load models.");
  const chip = screen.getByRole("combobox", { name: "Model" });
  expect(chip.getAttribute("data-label")).toBe("old-model");
  expect(chip.querySelectorAll("option")).toHaveLength(0);
  expect(useTermStore.getState().chatModelByKind.codex).toBeUndefined();
  failModels = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(chip.getAttribute("data-label")).toBe("Old"));
  expect(screen.queryByText("Could not load models.")).toBeNull();
  fireEvent.change(chip, { target: { value: "new-model" } });
  await act(async () => complete());
  expect(chip.getAttribute("data-label")).toBe("New");
});

it("keeps a model entry and retry action when discovery returns an empty catalogue", async () => {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_models"
    ? Promise.resolve([]) as Promise<never> : previous(command, args));
  await mountPane("codex", null);
  await screen.findByText("No models are available.");
  expect(screen.getByRole("combobox", { name: "Model" }).getAttribute("data-label")).toBe("old-model");
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
});

it("retries discovery when the native session becomes ready", async () => {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let failModels = true;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_models" && failModels
    ? Promise.reject(new Error("Codex is still starting")) : previous(command, args));
  await mountPane("codex", null);
  await screen.findByText("Could not load models.");
  failModels = false;
  act(() => eventCallback({ type: "session", agentSessionId: "thread-1", model: "old-model" }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: "Model" }).getAttribute("data-label")).toBe("Old"));
  expect(screen.queryByText("Could not load models.")).toBeNull();
});

it("replays newer events over a late snapshot without losing history or restoring rewound rows", async () => {
  let finishSnapshot!: (value: unknown) => void;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_snapshot"
    ? new Promise<unknown>(resolve => { finishSnapshot = resolve; }) as Promise<never> : previous(command, args));
  const mounting = mountPane();
  await waitFor(() => expect(finishSnapshot).toBeTypeOf("function"));
  act(() => {
    eventCallback({ type: "rows", revision: 11, epoch: 100, rows: [{ kind: "user", id: "new", text: "New message" }] });
    eventCallback({ type: "queued", revision: 11, epoch: 100, items: [{ id: "q", text: "New queue" }] });
  });
  expect(screen.getByText("New message")).toBeTruthy();
  await act(async () => finishSnapshot({ running: true, startedAt: 100, model: "old-model", rowsRevision: 10, queueRevision: 10,
    rows: [{ kind: "user", id: "old", text: "Old history" }], queue: [], permissions: [], commands: [], configKeys: [] }));
  await mounting;
  expect(screen.getByText("Old history")).toBeTruthy();
  expect(screen.getByText("New message")).toBeTruthy();
  expect(screen.getByText("New queue")).toBeTruthy();
  act(() => {
    eventCallback({ type: "replaceRows", revision: 12, epoch: 100, rows: [] });
    eventCallback({ type: "rows", revision: 11, epoch: 100, rows: [{ kind: "user", id: "new", text: "New message" }] });
    eventCallback({ type: "queued", revision: 10, epoch: 100, items: [] });
  });
  expect(screen.queryByText("New message")).toBeNull();
  expect(screen.getByText("New queue")).toBeTruthy();
});

async function mountPane(kind: "claude" | "codex" | "opencode" | "antigravity" | "deepseek" = "claude", expectedModel: string | null = "old-model", mobile = false) {
  const view = render(<ChatPane session={{ id: "s", projectId: "p", name: "Claude", kind, engine: "chat", collapsed: false, sortOrder: 0, createdAt: 0 }}
    area={{}} hidden={false} focused multi={false} mobile={mobile} onActivate={() => {}} onSplit={() => {}} onClose={() => {}} />);
  if (expectedModel !== null) await waitFor(() => expect((screen.getByRole("combobox", { name: "Model" }) as HTMLSelectElement).value).toBe(expectedModel));
  else await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_snapshot")).toBe(true));
  return view;
}

function mockOutgoingTranslation(pending: TranslationSession["pending"] = []) {
  const settings: TranslationSettings = {
    config: { enabled: true, defaultEnabled: true, conversationKinds: ["claude", "codex"], engine: "google", agent: "", model: "", effort: "", serviceId: "", version: 1, generation: 1, enabledSince: 0 },
    editable: true, services: [], agents: [], conversationKinds: [], languages: [{ code: "en", name: "English" }],
    engines: ["google"], protocols: [], displays: ["immersive"],
  };
  const session: TranslationSession = {
    enabled: true, version: 1, generation: 1,
    preferences: { outgoing: true, replies: false, source: "auto", target: "en", replySource: "auto", replyTarget: "en", display: "immersive", repliesSince: 0 },
    replies: [], messages: [], pending,
  };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "translation_settings") return Promise.resolve(settings) as Promise<never>;
    if (command === "translation_session") return Promise.resolve(session) as Promise<never>;
    if (command === "translation_prepare") return Promise.resolve({ id: args?.messageId }) as Promise<never>;
    if (command === "translation_send") return Promise.resolve("sent") as Promise<never>;
    return previous(command, args);
  });
}

it("routes plain-text macOS undo and redo to native editing history", async () => {
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  const execute = vi.fn(() => true);
  const previous = Object.getOwnPropertyDescriptor(document, "execCommand");
  Object.defineProperty(document, "execCommand", { configurable: true, value: execute });
  try {
    input.focus();
    expect(fireEvent.keyDown(input, { key: "z", metaKey: true })).toBe(false);
    expect(execute).toHaveBeenLastCalledWith("undo");
    expect(fireEvent.keyDown(input, { key: "Z", metaKey: true, shiftKey: true })).toBe(false);
    expect(execute).toHaveBeenLastCalledWith("redo");
    execute.mockClear();
    fireEvent.keyDown(input, { key: "z", metaKey: true, isComposing: true });
    fireEvent.keyDown(input, { key: "z", metaKey: true, keyCode: 229 });
    fireEvent.keyDown(input, { key: "z", metaKey: true, altKey: true });
    fireEvent.keyDown(input, { key: "z", ctrlKey: true });
    expect(execute).not.toHaveBeenCalled();
    toggleMarkdown(container);
    const editor = container.querySelector<HTMLElement>(".cm-content")!;
    fireEvent.keyDown(editor, { key: "z", metaKey: true });
    expect(execute).not.toHaveBeenCalled();
  } finally {
    if (previous) Object.defineProperty(document, "execCommand", previous);
    else Reflect.deleteProperty(document, "execCommand");
  }
});

it("sends the first translated Claude message without waiting for its native session event", async () => {
  snapshotOverrides = { running: false };
  mockOutgoingTranslation();
  const { container } = await mountPane();
  await screen.findByRole("switch", { name: "Translation" });
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Hello" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "translation_send")).toBe(true));
  const calls = vi.mocked(invoke).mock.calls.map(([command]) => command);
  expect(calls.indexOf("translation_prepare")).toBeLessThan(calls.indexOf("chat_start"));
  expect(calls.indexOf("chat_start")).toBeLessThan(calls.indexOf("translation_send"));
  expect(calls).not.toContain("chat_send");
});

it("retries a prepared Claude message after restart without waiting for its native session event", async () => {
  snapshotOverrides = { running: false };
  mockOutgoingTranslation([{ id: "prepared-message", text: "Hello", images: [], behavior: "queue", status: "failed", translation: true, translationReady: true }]);
  await mountPane();
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("translation_send", { sessionId: "s", messageId: "prepared-message", text: "Hello", images: [], behavior: "queue" }));
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "translation_prepare")).toBe(false);
});

it("still waits for the native Codex session before sending a translated message", async () => {
  snapshotOverrides = { running: false };
  mockOutgoingTranslation();
  const { container } = await mountPane("codex");
  await screen.findByRole("switch", { name: "Translation" });
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Hello" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_start")).toBe(true));
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "translation_send")).toBe(false);
  act(() => eventCallback({ type: "session", agentSessionId: "thread-1", model: "old-model" }));
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "translation_send")).toBe(true));
});

it("keeps the first DeepSeek message in the conversation while its session opens", async () => {
  snapshotOverrides = { running: false };
  const { container } = await mountPane("deepseek");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "First question" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_start")).toBe(true));
  // It is already on screen as a sent message and waits for the session, without entering the pending queue
  // in between; a queue event would move it there and back once the agent started.
  expect(container.querySelectorAll(".sv-msg-user")).toHaveLength(1);
  expect(container.querySelector(".sv-queue")).toBeNull();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  act(() => eventCallback({ type: "session", agentSessionId: "dsh-1", model: "old-model" }));
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(true));
  expect(container.querySelectorAll(".sv-msg-user")).toHaveLength(1);
  // The host-backed row replaces the optimistic one under the same id rather than drawing a second one.
  const messageId = vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")![1]!.messageId as string;
  act(() => eventCallback({ type: "rows", revision: 1, rows: [{ kind: "user", id: messageId, text: "First question" }] } as ChatEvent));
  await waitFor(() => expect(container.querySelectorAll(".sv-msg-user")).toHaveLength(1));
  expect(container.querySelector(".sv-queue")).toBeNull();
});

it("offers DeepSeek API settings from the composer rather than the app's Settings", async () => {
  await mountPane("deepseek");
  const chip = screen.getByRole("button", { name: "API" });
  expect(chip).toBeTruthy();
  fireEvent.click(chip);
  expect(await screen.findByLabelText("API address")).toBeTruthy();
});

it("does not offer the DeepSeek API chip to other agents", async () => {
  await mountPane();
  expect(screen.queryByRole("button", { name: "API" })).toBeNull();
});

/** Serve `session_permission_state` from a value the test can change between events. */
function mockPermissionState(read: () => SessionPermissionState) {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "session_permission_state"
    ? Promise.resolve(read()) as Promise<never> : previous(command, args));
}

it("resynchronizes on reconnection and reuses the uncertain submission identifier", async () => {
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  const disconnected = new Error("Disconnected");
  disconnected.name = "TransportError";
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_send"
    ? Promise.reject(disconnected) : previous(command, args));
  fireEvent.change(input, { target: { value: "Keep this message" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await screen.findByText("Delivery unconfirmed");
  const original = vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")![1]!;
  vi.mocked(invoke).mockImplementation(previous);
  act(() => reconnectCallback());
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_send")).toHaveLength(2));
  expect(invoke).toHaveBeenLastCalledWith("chat_send", original);
  expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_snapshot")).toHaveLength(2);
  act(() => eventCallback({ type: "rows", rows: [{ kind: "user", id: original.messageId as string, text: "Keep this message" }] }));
  expect(screen.getAllByText("Keep this message")).toHaveLength(1);
});

it("does not leave a stale error row when a dropped connection cuts a snapshot short", async () => {
  const { container } = await mountPane();
  const previous = vi.mocked(invoke).getMockImplementation()!;
  const disconnected = new Error("Disconnected");
  disconnected.name = "TransportError";
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_snapshot"
    ? Promise.reject(disconnected) : previous(command, args));
  await act(async () => reconnectCallback());
  vi.mocked(invoke).mockImplementation(previous);
  await act(async () => reconnectCallback());
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_snapshot")).toHaveLength(3));
  await act(async () => {});
  expect(container.textContent).not.toContain("TransportError");
});

it("preserves input when an older server cannot deduplicate submissions", async () => {
  snapshotOverrides = { submissionReceipts: undefined };
  const { container } = await mountPane();
  await act(async () => {});
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Do not lose this" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("Do not lose this");
  expect(screen.getByText("Update the server before sending messages from this client.")).toBeTruthy();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
});

it("blocks native arrow control insertion in the composer without changing text or selection", async () => {
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "工工工式addd 中文" } });
  for (const position of [0, input.value.length]) {
    input.setSelectionRange(position, position);
    for (const data of ["\u001c", "\u001d", "\u001e", "\u001f", "\u001d\u001d"]) {
      const event = new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertText", data });
      expect(input.dispatchEvent(event)).toBe(false);
      expect(input.value).toBe("工工工式addd 中文");
      expect(input.selectionStart).toBe(position);
    }
  }
  for (const [inputType, data] of [
    ["insertText", "中文"], ["insertText", "addd"], ["insertText", "\t"],
    ["insertLineBreak", null], ["insertCompositionText", "zhong"],
    ["insertFromPaste", "中文\n\u001c"], ["deleteContentBackward", null],
  ]) {
    expect(input.dispatchEvent(new InputEvent("beforeinput", {
      bubbles: true, cancelable: true, inputType: inputType!, data,
      isComposing: inputType === "insertCompositionText",
    }))).toBe(true);
  }
  const arrow = new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true });
  expect(input.dispatchEvent(arrow)).toBe(true);
});

it("guards queue editors mounted after the pane and removes the listener on unmount", async () => {
  const { container, unmount } = await mountPane();
  act(() => eventCallback({ type: "queued", items: [{ id: "guard-q", text: "Queued input" }] }));
  fireEvent.click(screen.getByText("Queued input"));
  const editor = container.querySelector<HTMLTextAreaElement>(".sv-queue-edit")!;
  const root = container.querySelector<HTMLDivElement>(".term-mount")!;
  const insert = () => editor.dispatchEvent(new InputEvent("beforeinput", {
    bubbles: true, cancelable: true, inputType: "insertText", data: "\u001c",
  }));
  expect(insert()).toBe(false);
  unmount();
  root.append(editor);
  expect(insert()).toBe(true);
});

it("leaves the Enter that confirms IME composition to the input method", async () => {
  const { container } = await mountPane();
  act(() => eventCallback({ type: "queued", items: [{ id: "ime-q", text: "Queued input" }] }));
  fireEvent.click(screen.getByText("Queued input"));
  const editor = container.querySelector<HTMLTextAreaElement>(".sv-queue-edit")!;
  // WebKit reports the confirming Enter with isComposing false and keyCode 229.
  expect(fireEvent.keyDown(editor, { key: "Enter", keyCode: 229 })).toBe(true);
  expect(container.querySelector(".sv-queue-edit")).toBe(editor);
  fireEvent.keyDown(editor, { key: "Escape" });

  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  const sends = () => vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_send");
  fireEvent.change(input, { target: { value: "hello" } });
  expect(fireEvent.keyDown(input, { key: "Enter", keyCode: 229 })).toBe(true);
  expect(input.value).toBe("hello");
  expect(sends()).toHaveLength(0);
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(sends()).toHaveLength(1));
});

it("recalls session inputs in order while busy and restores the unsent draft", async () => {
  snapshotOverrides = { rows: [
    { kind: "user", id: "old", text: "First input" },
    { kind: "assistant", id: "answer", text: "Do not recall answers", streaming: false },
    { kind: "user", id: "image", text: "" },
    { kind: "user", id: "external", text: "Another session's message", origin: {
      sessionId: "other", name: "Other", agent: "codex", role: "session",
    } },
    { kind: "user", id: "new", text: "Second input" },
  ], queue: [
    { id: "queued", text: "Queued input" },
    { id: "external-queued", text: "Another session's queued message", origin: {
      sessionId: "other", name: "Other", agent: "codex", role: "session",
    } },
  ] };
  useTermStore.setState({ runtimes: { s: { status: "running", agent: "codex", agentState: "working" } } });
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Unsent draft" } });
  input.setSelectionRange(0, 0);
  for (const expected of ["Queued input", "Second input", "First input", "First input"]) {
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input.value).toBe(expected);
    expect(input.selectionStart).toBe(0);
  }
  for (const expected of ["Second input", "Queued input", "Unsent draft"]) {
    input.setSelectionRange(input.value.length, input.value.length);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.value).toBe(expected);
  }
  expect(input.selectionStart).toBe(0);
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
});

it("recalls the original long input without exposing its preview as a complete copy",async()=> {
  const text="Full original message 雪😀";const sizeBytes=new TextEncoder().encode(text).byteLength;
  snapshotOverrides={protocolVersion:2,historyGeneration:"g",coverage:"complete",rows:[{kind:"user",id:"original",text:"Preview only",bodyAvailable:true}]};
  const previous=vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command,args)=>command==="chat_row" ? Promise.resolve({protocolVersion:2,fields:[{label:"body",detailRef:"original",contentRevision:"g:original",sizeBytes}],nextCursor:null}) as never
    : command==="chat_detail_read" ? Promise.resolve({contentRevision:"g:original",text,nextCursor:null,eof:true}) as never : previous(command,args));
  const view=await mountPane();const input=view.container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  expect(view.container.querySelector(".sv-message-copy-button")).toBeNull();fireEvent.keyDown(input,{key:"ArrowUp"});
  await waitFor(()=>expect(input.value).toBe(text));expect(vi.mocked(invoke).mock.calls.filter(([command])=>command==="chat_detail_read")).toHaveLength(1);
});

it("leaves multiline caret movement, selection, modified arrows and IME input to the editor", async () => {
  snapshotOverrides = { rows: [{ kind: "user", id: "old", text: "History\nContinuation" }] };
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "First line\nSecond line" } });
  for (const [start, end, options] of [
    [12, 12, {}], [0, 5, {}], [0, 0, { shiftKey: true }], [0, 0, { ctrlKey: true }],
    [0, 0, { altKey: true }], [0, 0, { metaKey: true }], [0, 0, { isComposing: true }],
    [0, 0, { keyCode: 229 }],
  ] as const) {
    input.setSelectionRange(start, end);
    expect(fireEvent.keyDown(input, { key: "ArrowUp", ...options })).toBe(true);
    expect(input.value).toBe("First line\nSecond line");
  }
  input.setSelectionRange(0, 0);
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(input.value).toBe("History\nContinuation");
  expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(true);
  expect(input.value).toBe("History\nContinuation");
});

it("leaves soft-wrapped caret movement to the editor even in a tall composer", async () => {
  snapshotOverrides = { rows: [{ kind: "user", id: "old", text: "History" }] };
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  input.style.cssText = "height: 100px; min-height: 83px; line-height: 20px; padding: 0";
  Object.defineProperty(input, "clientWidth", { value: 120 });
  Object.defineProperty(input, "scrollHeight", { value: 100 });
  const scrollHeight = vi.spyOn(HTMLTextAreaElement.prototype, "scrollHeight", "get").mockReturnValue(40);
  try {
    const draft = "This draft wraps onto a second visual line";
    fireEvent.change(input, { target: { value: draft } });
    input.setSelectionRange(draft.length, draft.length);
    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(true);
    expect(input.value).toBe(draft);
    input.setSelectionRange(0, 0);
    expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(true);
    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(false);
    expect(input.value).toBe("History");
    scrollHeight.mockReturnValue(20);
    fireEvent.change(input, { target: { value: "Short draft" } });
    input.setSelectionRange(11, 11);
    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(false);
    expect(input.value).toBe("History");
  } finally {
    scrollHeight.mockRestore();
  }
});

it("keeps the history position when queued input becomes a row and when newer input arrives", async () => {
  snapshotOverrides = { rows: [{ kind: "user", id: "old", text: "Same input" }],
    queue: [{ id: "queued", text: "Same input" }] };
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.keyDown(input, { key: "ArrowUp" });
  act(() => {
    eventCallback({ type: "rows", rows: [
      { kind: "user", id: "queued", text: "Same input" },
      { kind: "user", id: "latest", text: "New input" },
    ] });
    eventCallback({ type: "queued", items: [] });
  });
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(input.value).toBe("Same input");
  input.setSelectionRange(input.value.length, input.value.length);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input.value).toBe("Same input");
  expect(input.selectionStart).toBe(input.value.length);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input.value).toBe("New input");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input.value).toBe("");
});

it("recalls a submitted edit as the latest input and starts a fresh draft after sending", async () => {
  snapshotOverrides = { rows: [{ kind: "user", id: "old", text: "History" }] };
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Original draft" } });
  input.setSelectionRange(0, 0);
  fireEvent.keyDown(input, { key: "ArrowUp" });
  fireEvent.change(input, { target: { value: "Edited history" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(useOutbox.getState().sessions.s?.[0].status).toBe("sent"));
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(input.value).toBe("Edited history");
  input.setSelectionRange(input.value.length, input.value.length);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input.value).toBe("");
});

it("loads earlier pages once, preserves live messages, and reaches the first message", async () => {
  useTermStore.setState({ searchOpen: false });
  snapshotOverrides = { startedAt: 17, rowsRevision: 1, hasMore: true,
    positions: { recent: 1000 }, rows: [{ kind: "user", id: "recent", text: "Recent message" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let finishHistory!: (value: unknown) => void;
  const pages: string[] = [];
  vi.mocked(invoke).mockImplementation((command, args) => {
    const before = (args?.window as { before?: string } | undefined)?.before;
    if (command !== "chat_snapshot" || !before) return previous(command, args);
    pages.push(before);
    if (before === "recent") return new Promise<unknown>(resolve => { finishHistory = resolve; }) as Promise<never>;
    return Promise.resolve({ ...snapshotOverrides, pageKind: "history", hasMore: false,
      positions: { first: 0 }, rows: [{ kind: "user", id: "first", text: "First message" }] }) as Promise<never>;
  });
  const { container } = await mountPane();
  fireEvent.click(container.querySelector(".sv-history-more")!);
  fireEvent.click(container.querySelector(".sv-history-more")!);
  expect(pages).toEqual(["recent"]);
  act(() => eventCallback({ type: "rows", epoch: 17, revision: 3, positions: { live: 1001 },
    rows: [{ kind: "user", id: "live", text: "Live message" }] }));
  await act(async () => finishHistory({ ...snapshotOverrides, pageKind: "history", hasMore: true,
    positions: { older: 400 }, rows: [{ kind: "user", id: "older", text: "Older message" }] }));
  fireEvent.click(container.querySelector(".sv-history-more")!);
  await waitFor(() => expect(container.querySelector(".sv-history-more")).toBeNull());
  expect(pages).toEqual(["recent", "older"]);
  expect([...container.querySelectorAll(".sv-item[data-search-id]")].map(item => item.getAttribute("data-search-id")))
    .toEqual(["first", "older", "recent", "live"]);
  expect(screen.getByText("Live message")).toBeTruthy();
});

it("keeps failed history loading retryable beside the earlier-message control", async () => {
  useTermStore.setState({ searchOpen: false });
  snapshotOverrides = { hasMore: true, rows: [{ kind: "user", id: "recent", text: "Recent message" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let attempts = 0;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command !== "chat_snapshot" || !(args?.window as { before?: string } | undefined)?.before) return previous(command, args);
    attempts += 1;
    return (attempts === 1 ? Promise.reject(new Error("History temporarily unavailable")) : Promise.resolve({
      ...snapshotOverrides, pageKind: "history", hasMore: false,
      rows: [{ kind: "user", id: "first", text: "First message" }],
    })) as Promise<never>;
  });
  const { container } = await mountPane();
  fireEvent.click(container.querySelector(".sv-history-more")!);
  await waitFor(() => expect(container.querySelector(".sv-history [role=alert]")?.textContent).toContain("History temporarily unavailable"));
  expect(screen.getByText("Recent message")).toBeTruthy();
  fireEvent.scroll(container.querySelector(".sv-scroll")!);
  expect(attempts).toBe(1);
  fireEvent.click(container.querySelector(".sv-history-more")!);
  await waitFor(() => expect(screen.getByText("First message")).toBeTruthy());
  expect(container.querySelector(".sv-history")).toBeNull();
  expect(attempts).toBe(2);
});

it("loads older pages until an input is found and can recall a slash command without completing it", async () => {
  snapshotOverrides = { hasMore: true, rows: [{ kind: "user", id: "recent", text: "Recent input" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    const before = (args?.window as { before?: string } | undefined)?.before;
    if (command === "chat_snapshot" && before) return Promise.resolve({
      ...snapshotOverrides, pageKind: "history", hasMore: before === "recent",
      rows: before === "recent"
        ? [{ kind: "assistant", id: "answer", text: "Older answer", streaming: false }]
        : [{ kind: "user", id: "older", text: "/review" }],
    }) as Promise<never>;
    return previous(command, args);
  });
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(input.value).toBe("Recent input");
  fireEvent.keyDown(input, { key: "ArrowUp" });
  await waitFor(() => expect(input.value).toBe("/review"));
  expect(container.querySelector(".sv-complete")).toBeNull();
  input.setSelectionRange(input.value.length, input.value.length);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(input.value).toBe("Recent input");
});

it.each(["edit", "down"])("does not overwrite the draft when older history finishes after %s", async action => {
  snapshotOverrides = { hasMore: true, rows: [{ kind: "assistant", id: "answer", text: "Answer", streaming: false }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let finishHistory!: (value: unknown) => void;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_snapshot" && (args?.window as { before?: string } | undefined)?.before
    ? new Promise<unknown>(resolve => { finishHistory = resolve; }) as Promise<never> : previous(command, args));
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.keyDown(input, { key: "ArrowUp" });
  await waitFor(() => expect(finishHistory).toBeTypeOf("function"));
  if (action === "edit") fireEvent.change(input, { target: { value: "Keep the new draft" } });
  else fireEvent.keyDown(input, { key: "ArrowDown" });
  await act(async () => finishHistory({ ...snapshotOverrides, pageKind: "history", hasMore: false,
    rows: [{ kind: "user", id: "old", text: "Old input" }] }));
  expect(input.value).toBe(action === "edit" ? "Keep the new draft" : "");
});

it("labels OpenCode replies with their own models instead of the current selection", async () => {
  const { container } = await mountPane("opencode");
  act(() => eventCallback({ type: "replaceRows", rows: [
    { kind: "user", id: "u1", text: "First question" },
    { kind: "assistant", id: "a", text: "First answer", streaming: false, model: "deepseek-v4-pro" },
    { kind: "user", id: "u2", text: "Second question" },
    { kind: "assistant", id: "b", text: "Second answer", streaming: true, model: "glm-5.3" },
    { kind: "user", id: "u3", text: "Third question" },
    { kind: "assistant", id: "c", text: "Legacy answer", streaming: false },
  ] }));
  const authors = () => Array.from(container.querySelectorAll(".sv-msg-who"), (node) => node.textContent);
  await waitFor(() => expect(authors()).toEqual(["You", "deepseek-v4-pro", "You", "glm-5.3", "You", "OpenCode"]));
  act(() => eventCallback({ type: "settingsChanged", model: "new-model" }));
  expect(authors()).toEqual(["You", "deepseek-v4-pro", "You", "glm-5.3", "You", "OpenCode"]);
  act(() => eventCallback({ type: "rows", rows: [
    { kind: "assistant", id: "b", text: "Second answer completed", streaming: false, model: "glm-5.3" },
  ] }));
  expect(authors()).toEqual(["You", "deepseek-v4-pro", "You", "glm-5.3", "You", "OpenCode"]);
});

it("opens the agent's line above its reasoning, not under the prompt", async () => {
  const { container } = await mountPane();
  act(() => eventCallback({ type: "replaceRows", rows: [
    { kind: "user", id: "u1", text: "Question" },
    { kind: "reasoning", id: "r1", text: "Thinking it over", streaming: false },
    { kind: "assistant", id: "a1", text: "Answer", streaming: false, model: "some-model" },
  ] }));
  const reasoning = container.querySelector('[data-search-id="r1"]')!;
  expect(reasoning.querySelector(".sv-turn-head .sv-msg-who")?.textContent).toBe("some-model");
  expect(container.querySelector('[data-search-id="a1"] .sv-msg-head')).toBeNull();
});

it.each(["claude", "codex"] as const)("preserves %s reply labels without model metadata", async (kind) => {
  const { container } = await mountPane(kind);
  act(() => eventCallback({ type: "rows", rows: [
    { kind: "assistant", id: "a", text: "Answer", streaming: false },
  ] }));
  await waitFor(() => expect(container.querySelector(".sv-msg-who")?.textContent)
    .toBe(kind === "claude" ? "Claude" : "Codex"));
});

it("hides Codex memory citations as replies stream and after completion", async () => {
  const { container } = await mountPane("codex");
  const answer = "The work is complete.";
  const citation = [
    "<oai-mem-citation>",
    "<citation_entries>",
    "MEMORY.md:1-2|note=[prior context]",
    "</citation_entries>",
    "<rollout_ids>",
    "</rollout_ids>",
    "</oai-mem-citation>",
  ].join("\n");

  for (const length of [8, 25, citation.length]) {
    act(() => eventCallback({ type: "rows", rows: [
      { kind: "assistant", id: "a", text: answer + "\n\n" + citation.slice(0, length), streaming: length < citation.length },
    ] }));
    await waitFor(() => expect(container.querySelector(".sv-msg-body")?.textContent).toBe(answer));
  }
});

it("keeps the confirmed model and saved default while a change waits or is rejected", async () => {
  await mountPane();
  const select = screen.getByRole("combobox", { name: "Model" }) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "new-model" } });
  expect(select.value).toBe("old-model");
  expect(useTermStore.getState().chatModelByKind.claude).toBe("old-model");
  await act(async () => reject(new Error("model unavailable")));
  expect(select.value).toBe("old-model");
  expect(screen.getByText("Error: model unavailable")).toBeTruthy();
  expect(useTermStore.getState().chatModelByKind.claude).toBe("old-model");
  fireEvent.change(select, { target: { value: "new-model" } });
  await act(async () => complete());
  expect(select.value).toBe("new-model");
  expect(useTermStore.getState().chatModelByKind.claude).toBe("new-model");
});

it("keeps the saved restart notice after Later without restarting or changing current permissions", async () => {
  await mountPane();
  const select = screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "bypassPermissions" } });
  await act(async () => reject(new Error("CHAT_PERMISSION_RESTART_REQUIRED:123")));
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  expect(select.value).toBe("default");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_restart_permission_mode")).toBe(false);
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "session_permission_state"
    ? Promise.resolve({ configured: "bypassPermissions", current: "default", launch: "default",
      pending: "bypassPermissions", activation: "restart", running: true }) as Promise<never>
    : previous(command, args));
  fireEvent.click(screen.getByRole("button", { name: "Later" }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  act(() => reconnectCallback());
  expect(await screen.findByText("Applies after restarting this session: Bypass")).toBeTruthy();
  expect(select.value).toBe("default");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_restart_permission_mode")).toBe(false);
});

it("turns a late permission rejection event into the restart confirmation", async () => {
  await mountPane();
  act(() => eventCallback({ type: "error", message: "CHAT_PERMISSION_RESTART_REQUIRED:123" }));
  expect(screen.getByRole("alertdialog")).toBeTruthy();
  expect((screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement).value).toBe("default");
});

it.each(["success", "rejected", "disconnected"])("handles a confirmed Bypass restart: %s", async outcome => {
  const accepted = outcome === "success";
  await mountPane();
  const select = screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "bypassPermissions" } });
  await act(async () => reject(new Error("CHAT_PERMISSION_RESTART_REQUIRED:123")));
  let finish!: () => void;
  let fail!: (error: Error) => void;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_restart_permission_mode"
    ? new Promise<void>((resolve, reject) => { finish = resolve; fail = reject; }) as Promise<never>
    : previous(command, args));
  fireEvent.click(screen.getByRole("button", { name: "Restart and apply" }));
  expect(invoke).toHaveBeenCalledWith("chat_restart_permission_mode", { sessionId: "s", pid: 123 });
  expect(select.value).toBe("default");
  expect((screen.getByRole("button", { name: "Restarting…" }) as HTMLButtonElement).disabled).toBe(true);
  const failure = new Error("Policy rejected the permission change");
  if (outcome === "disconnected") failure.name = "TransportError";
  await act(async () => accepted ? finish() : fail(failure));
  expect(select.value).toBe(accepted ? "bypassPermissions" : "default");
  expect(useTermStore.getState().agentDefaults.claude?.permissionMode).toBe(accepted ? "bypassPermissions" : undefined);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  if (outcome === "rejected") expect(screen.getByText(/Permission change failed.*Policy rejected/)).toBeTruthy();
  if (outcome === "disconnected") expect(screen.getByText(/The permission change could not be confirmed/)).toBeTruthy();
});

it("retains the approval card and does not approve the tool when its required mode change fails", async () => {
  permissions = [{ id: "r", subtype: "can_use_tool", tool_name: "ExitPlanMode", input: {} }];
  await mountPane();
  fireEvent.click(screen.getByRole("button", { name: "Approve plan" }));
  expect(screen.getByRole("button", { name: "Approve plan" })).toBeTruthy();
  await act(async () => reject(new Error("mode unavailable")));
  expect((screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement).value).toBe("default");
  expect(screen.getByRole("button", { name: "Approve plan" })).toBeTruthy();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_permission")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Approve plan" }));
  await act(async () => complete());
  expect(screen.queryByRole("button", { name: "Approve plan" })).toBeNull();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_permission")).toBe(true);
});

it("marks a saved Codex permission choice for the next turn without stopping or answering approvals", async () => {
  snapshotOverrides = { mode: "auto" };
  permissions = [{ id: "r", subtype: "can_use_tool", tool_name: "Bash", input: {} }];
  let state: SessionPermissionState = { configured: "auto", current: "auto", launch: null,
    pending: null, activation: "applied", running: true };
  mockPermissionState(() => state);
  await mountPane("codex");
  const select = screen.getByRole("combobox", { name: /Permission mode/ }) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "full-access" } });
  expect(select.value).toBe("auto");
  expect(screen.queryByRole("option", { name: /Next turn/ })).toBeNull();
  await act(async () => {
    state = { configured: "full-access", current: "auto", launch: null,
      pending: "full-access", activation: "nextTurn", running: true };
    eventCallback({ type: "settingsChanged", mode: "full-access", pendingPermissionMode: { current: "auto", next: "full-access" } });
    complete();
  });
  expect(select.value).toBe("full-access");
  // The chip shows the chosen mode; its menu carries the note that the choice waits for the next turn.
  expect((await screen.findByRole("option", { name: /Full Access — Next turn/ })).textContent).toContain("Full Access");
  expect(screen.getByRole("button", { name: "Approve plan" })).toBeTruthy();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_interrupt" || command === "chat_permission")).toBe(false);
  // A new native turn notification, steering, and unrelated settings are not policy acknowledgements.
  act(() => {
    eventCallback({ type: "steerAccepted" });
    eventCallback({ type: "settingsChanged", model: "new-model" });
    eventCallback({ type: "turnCompleted" });
    eventCallback({ type: "turnStarted", startedAt: Date.now() });
  });
  expect(screen.getByRole("option", { name: /Next turn/ })).toBeTruthy();
  await act(async () => {
    state = { configured: "full-access", current: "full-access", launch: null,
      pending: null, activation: "applied", running: true };
    eventCallback({ type: "settingsChanged", mode: "full-access", pendingPermissionMode: null });
  });
  await waitFor(() => expect(screen.queryByRole("option", { name: /Next turn/ })).toBeNull());
  expect(select.value).toBe("full-access");
});

it("restores a pending permission choice from the backend when reopening the pane", async () => {
  snapshotOverrides = { mode: "full-access", pendingPermissionMode: { current: "auto", next: "full-access" } };
  let state: SessionPermissionState = { configured: "full-access", current: "auto", launch: null,
    pending: "full-access", activation: "nextTurn", running: true };
  mockPermissionState(() => state);
  const view = await mountPane("codex");
  expect(await screen.findByRole("option", { name: /Full Access — Next turn/ })).toBeTruthy();
  view.unmount();
  await mountPane("codex");
  expect(await screen.findByRole("option", { name: /Full Access — Next turn/ })).toBeTruthy();
  state = { configured: "read-only", current: "auto", launch: null,
    pending: "read-only", activation: "nextTurn", running: true };
  act(() => eventCallback({ type: "settingsChanged", mode: "read-only", pendingPermissionMode: { current: "auto", next: "read-only" } }));
  expect((screen.getByRole("combobox", { name: /Permission mode/ }) as HTMLSelectElement).value).toBe("read-only");
  expect(await screen.findByRole("option", { name: /Read Only — Next turn/ })).toBeTruthy();
  // Choosing the current permissions again cancels the deferred change.
  state = { configured: "auto", current: "auto", launch: null, pending: null, activation: "applied", running: true };
  act(() => eventCallback({ type: "settingsChanged", mode: "auto", pendingPermissionMode: null }));
  await waitFor(() => expect(screen.queryByRole("option", { name: /Next turn/ })).toBeNull());
  state = { configured: "full-access", current: "auto", launch: null,
    pending: "full-access", activation: "nextTurn", running: true };
  act(() => eventCallback({ type: "settingsChanged", mode: "full-access", pendingPermissionMode: { current: "auto", next: "full-access" } }));
  expect(await screen.findByRole("option", { name: /Full Access — Next turn/ })).toBeTruthy();
  state = { configured: "full-access", current: "full-access", launch: null, pending: null, activation: "applied", running: true };
  act(() => eventCallback({ type: "reset" }));
  await waitFor(() => expect(screen.queryByRole("option", { name: /Next turn/ })).toBeNull());
});

it("retains the confirmed pending choice when saving another permission mode fails", async () => {
  snapshotOverrides = { mode: "full-access", pendingPermissionMode: { current: "auto", next: "full-access" } };
  mockPermissionState(() => ({ configured: "full-access", current: "auto", launch: null,
    pending: "full-access", activation: "nextTurn", running: true }));
  await mountPane("codex");
  const select = screen.getByRole("combobox", { name: /Permission mode/ }) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "read-only" } });
  await act(async () => reject(new Error("mode unavailable")));
  expect(select.value).toBe("full-access");
  expect((await screen.findByRole("option", { name: /Full Access — Next turn/ })).textContent).toContain("Full Access");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_interrupt" || command === "chat_permission")).toBe(false);
});

it("clears the Codex effort override when switching to a model without a saved level", async () => {
  await mountPane("codex");
  act(() => eventCallback({ type: "session", agentSessionId: "thread-1", model: "old-model", effort: "high" }));
  fireEvent.change(screen.getByRole("combobox", { name: "Model" }), { target: { value: "new-model" } });
  await act(async () => complete());
  expect(invoke).toHaveBeenCalledWith("chat_set_effort", { sessionId: "s", effort: undefined });
  expect((screen.getByRole("combobox", { name: "Model" }) as HTMLSelectElement).value).toBe("new-model");
  expect(useTermStore.getState().chatModelByKind.codex).toBe("new-model");
});

it("shows the backend's initialized extra-argument permission mode without relabeling it as Default", async () => {
  snapshotOverrides = { mode: "dontAsk" };
  await mountPane();
  expect(screen.getByRole("combobox", { name: "Permission mode" }).getAttribute("data-label")).toBe("dontAsk");
  act(() => eventCallback({ type: "settingsChanged", mode: "plan" }));
  expect(screen.getByRole("combobox", { name: "Permission mode" }).getAttribute("data-label")).toBe("Plan Mode");
});

it("follows settings confirmed on another view, including resetting the model to default", async () => {
  await mountPane();
  act(() => eventCallback({ type: "settingsChanged", model: "new-model", mode: "plan" }));
  expect((screen.getByRole("combobox", { name: "Model" }) as HTMLSelectElement).value).toBe("new-model");
  expect((screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement).value).toBe("plan");
  act(() => eventCallback({ type: "settingsChanged", model: null }));
  expect((screen.getByRole("combobox", { name: "Model" }) as HTMLSelectElement).value).toBe("");
});

for (const kind of ["claude", "codex", "opencode"] as const) {
  it(`${kind}: exposes steering and keeps rejected input without queueing`, async () => {
    const { container } = await mountPane(kind);
    act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: kind, agentState: "working" } } }));
    expect(screen.getByText(/Stop · Esc/)).toBeTruthy();
    const input = container.querySelector(".sv-composer textarea") ?? screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "Use the smaller change" } });
    const steer = screen.getByRole("button", { name: "Steer" });
    expect(container.querySelector(".sv-controls-actions .sv-markdown-button")).toBeNull();
    expect(steer.nextElementSibling).toBe(container.querySelector(".sv-send"));
    const previous = vi.mocked(invoke).getMockImplementation()!;
    vi.mocked(invoke).mockImplementation((command, args) => command === "chat_send"
      ? Promise.reject(new Error("Steering refused")) : previous(command, args));
    fireEvent.click(screen.getByRole("button", { name: "Steer" }));
    await screen.findByText("Error: Steering refused");
    expect((input as HTMLTextAreaElement).value).toBe("");
    expect(screen.getByText("Use the smaller change")).toBeTruthy();
    expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ behavior: "steer", text: "Use the smaller change" }));
    vi.mocked(invoke).mockImplementation(previous);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect((input as HTMLTextAreaElement).value).toBe(""));
    act(() => eventCallback({ type: "steerAccepted" }));
    expect(screen.getByText("Steering message sent")).toBeTruthy();
  });
}

it("keeps the composer idle while a background task holds the session on working", async () => {
  await mountPane();
  act(() => eventCallback({ type: "extras", extras: { backgroundTasks: [
    { task_id: "shell", task_type: "local_bash", description: "Wait in background", can_stop: true },
  ] } }));
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "claude", agentState: "working" } } }));
  expect(screen.queryByText(/Stop · Esc/)).toBeNull();
  // The turn Claude opens to answer the task is a real turn again.
  act(() => eventCallback({ type: "turnStarted", startedAt: Date.now() }));
  expect(screen.getByText(/Stop · Esc/)).toBeTruthy();
});

it("sends normally when Alt+Enter arrives with no running turn", async () => {
  const { container } = await mountPane();
  const input = container.querySelector(".sv-composer textarea") ?? screen.getByRole("textbox");
  fireEvent.change(input, { target: { value: "Hello" } });
  fireEvent.keyDown(input, { key: "Enter", altKey: true });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ behavior: "queue", text: "Hello" })));
});

it("keeps the mobile send button beside the input while the options are collapsed", async () => {
  const { container } = await mountPane("claude", "old-model", true);
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Hello" } });
  expect(container.querySelector(".sv-composer")!.getAttribute("data-options-expanded")).toBe("false");
  const sends = container.querySelectorAll<HTMLButtonElement>(".sv-send");
  expect(sends).toHaveLength(1);
  expect(sends[0].closest(".sv-quick-actions")).not.toBeNull();
  expect(sends[0].closest(".sv-controls")).toBeNull();
  fireEvent.click(sends[0]);
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: "Hello" })));
});

it("shows stopping immediately on one Escape and completion only after confirmation", async () => {
  const { container } = await mountPane();
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "claude", agentState: "working" } } }));
  fireEvent.keyDown(container.querySelector(".term-mount")!, { key: "Escape" });
  expect(screen.getByText("Stopping the current turn…")).toBeTruthy();
  expect(screen.queryByText("Current turn stopped")).toBeNull();
  fireEvent.keyDown(container.querySelector(".term-mount")!, { key: "Escape" });
  expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_interrupt")).toHaveLength(1);
  act(() => eventCallback({ type: "turnInterrupted" }));
  expect(screen.getByText("Current turn stopped")).toBeTruthy();
});

it("surfaces a stop failure and allows retry", async () => {
  const { container } = await mountPane();
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "claude", agentState: "working" } } }));
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_interrupt"
    ? Promise.reject(new Error("Stop failed")) : previous(command, args));
  fireEvent.keyDown(container.querySelector(".term-mount")!, { key: "Escape" });
  await screen.findByText("Error: Stop failed");
  expect(screen.queryByText("Stopping the current turn…")).toBeNull();
  vi.mocked(invoke).mockImplementation(previous);
  fireEvent.click(container.querySelector(".sv-stop")!);
  expect(screen.getByText("Stopping the current turn…")).toBeTruthy();
});

it.each(["claude", "antigravity"] as const)("%s: clears stopping state on transport disconnect and idle reconnect snapshot so stop can be retried", async (kind) => {
  snapshotOverrides = { running: true, turnStartedAt: Date.now() - 5_000 };
  const { container } = await mountPane(kind);
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: kind, agentState: "working" } } }));
  const previous = vi.mocked(invoke).getMockImplementation()!;
  // Simulate a hung chat_interrupt while the remote host is stalled.
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_interrupt"
    ? new Promise<void>(() => {}) as Promise<never> : previous(command, args));
  fireEvent.keyDown(container.querySelector(".term-mount")!, { key: "Escape" });
  expect(screen.getByText("Stopping the current turn…")).toBeTruthy();

  act(() => disconnectCallback());
  expect(screen.queryByText("Stopping the current turn…")).toBeNull();

  // After reconnecting to a still-running turn, stop is no longer locked out.
  vi.mocked(invoke).mockImplementation(previous);
  act(() => reconnectCallback());
  await waitFor(() => expect(container.querySelector(".sv-stop")).not.toBeNull());
  fireEvent.click(container.querySelector(".sv-stop")!);
  expect(screen.getByText("Stopping the current turn…")).toBeTruthy();

  // If the reconnect snapshot reports no active turn, stale stopping feedback clears without waiting for turnInterrupted.
  snapshotOverrides = { running: true, turnStartedAt: undefined };
  act(() => reconnectCallback());
  await waitFor(() => expect(screen.queryByText("Stopping the current turn…")).toBeNull());
});

it.each(["claude", "codex", "opencode"] as const)("%s: clears submitted text before acknowledgement and preserves the next draft", async (kind) => {
  const { container } = await mountPane(kind);
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  let accept!: () => void;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_send"
    ? new Promise<string>((resolve) => { accept = () => resolve("queued"); }) as Promise<never> : previous(command, args));
  fireEvent.change(input, { target: { value: "Submitted message" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("");
  expect(input.readOnly).toBe(false);
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.anything()));
  const messageId = vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")![1]!.messageId as string;
  act(() => eventCallback({ type: "queued", items: [{ id: messageId, text: "Submitted message" }] }));
  expect(screen.getByText("Submitted message")).toBeTruthy();
  expect(input.value).toBe("");
  fireEvent.keyDown(input, { key: "Enter" });
  expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_send")).toHaveLength(1);
  fireEvent.change(input, { target: { value: "Next draft" } });
  await act(async () => accept());
  expect(input.readOnly).toBe(false);
  expect(input.value).toBe("Next draft");
});

it.each(["chat_start", "chat_send"])("keeps the failed message without overwriting new input when %s fails", async (failedCommand) => {
  snapshotOverrides = { running: failedCommand !== "chat_start" };
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  let refuse!: (error: Error) => void;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === failedCommand
    ? new Promise<void>((_, reject) => { refuse = reject; }) as Promise<never> : previous(command, args));
  fireEvent.change(input, { target: { value: "  Original draft\n" } });
  input.setSelectionRange(5, 5);
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("");
  fireEvent.change(input, { target: { value: "Next draft" } });
  await waitFor(() => expect(refuse).toBeTypeOf("function"));
  await act(async () => refuse(new Error("Submission failed")));
  expect(input.value).toBe("Next draft");
  expect(screen.getByText("Original draft")).toBeTruthy();
  expect(input.readOnly).toBe(false);
  expect(screen.getByText("Error: Submission failed")).toBeTruthy();
  expect(screen.queryByText("Stop previous agent and retry")).toBeNull();
});

it("stops only the previous agent before retrying the original submission", async () => {
  snapshotOverrides = { running: false };
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let blocked = true;
  let stopped!: () => void;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_start" && blocked) return Promise.reject(new Error("The previous agent is still running."));
    if (command === "chat_stop_previous") return new Promise<void>(resolve => {
      stopped = () => { blocked = false; resolve(); };
    }) as Promise<never>;
    return previous(command, args);
  });
  fireEvent.change(input, { target: { value: "Continue" } });
  fireEvent.keyDown(input, { key: "Enter" });
  const button = await screen.findByText("Stop previous agent and retry");
  const messageId = useOutbox.getState().sessions.s[0].id;
  fireEvent.change(input, { target: { value: "Next draft" } });
  fireEvent.click(button);
  const calls = () => vi.mocked(invoke).mock.calls.filter(([cmd]) =>
    ["chat_start", "chat_stop", "chat_stop_previous", "chat_send"].includes(cmd));
  expect(calls().map(([cmd]) => cmd)).toEqual(["chat_start", "chat_stop_previous"]);
  expect(calls()[1][1]).toEqual({ sessionId: "s" });
  await act(async () => stopped());
  expect(calls().map(([cmd]) => cmd)).toEqual(["chat_start", "chat_stop_previous", "chat_start", "chat_send"]);
  expect(calls()[3][1]).toMatchObject({ sessionId: "s", messageId, text: "Continue" });
  expect(input.value).toBe("Next draft");
});

it("keeps the failed message when the previous agent cannot be stopped", async () => {
  snapshotOverrides = { running: false };
  await mountPane();
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_stop_previous"
    ? Promise.reject(new Error("The previous agent process did not exit after termination.")) : previous(command, args));
  act(() => useOutbox.setState({ sessions: { s: [{ id: "blocked", text: "Keep me", images: [], behavior: "queue",
    status: "failed", error: "The previous agent still owns this native conversation." }] } }));
  fireEvent.click(await screen.findByText("Stop previous agent and retry"));
  await screen.findByText(/did not exit after termination/);
  expect(useOutbox.getState().sessions.s[0]).toMatchObject({ id: "blocked", status: "failed", text: "Keep me" });
  expect(vi.mocked(invoke).mock.calls.some(([cmd]) => cmd === "chat_start" || cmd === "chat_send")).toBe(false);
});

it("restores steering attachments on failure and clears them on retry", async () => {
  const { container } = await mountPane("codex");
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "codex", agentState: "working" } } }));
  fireEvent.drop(container.querySelector(".sv-composer")!, { dataTransfer: { files: [new File(["png"], "example.png", { type: "image/png" })] } });
  await screen.findByAltText("example.png");
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_send"
    ? Promise.reject(new Error("Image rejected")) : previous(command, args));
  fireEvent.click(screen.getByRole("button", { name: "Steer" }));
  const failedMessage = await screen.findByText("Error: Image rejected");
  expect(failedMessage.closest(".sv-item")?.querySelector(".sv-msg-image")).toBeTruthy();
  expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ behavior: "steer", images: [{ mimeType: "image/png", data: "cG5n" }] }));
  vi.mocked(invoke).mockImplementation(previous);
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(screen.getByText("Sent")).toBeTruthy());
  expect(screen.queryByAltText("example.png")).toBeNull();
});

it("gives Escape to queue editing and open menus before stopping", async () => {
  const { container } = await mountPane();
  act(() => {
    useTermStore.setState({ runtimes: { s: { status: "running", agent: "claude", agentState: "working" } } });
    eventCallback({ type: "queued", items: [{ id: "q", text: "Later" }] });
  });
  fireEvent.click(screen.getByText("Later"));
  fireEvent.keyDown(container.querySelector(".sv-queue-edit")!, { key: "Escape" });
  expect(container.querySelector(".sv-queue-edit")).toBeNull();
  expect(invoke).not.toHaveBeenCalledWith("chat_interrupt", expect.anything());
  const option = document.createElement("div");
  option.setAttribute("role", "option");
  container.querySelector(".term-mount")!.append(option);
  fireEvent.keyDown(container.querySelector(".term-mount")!, { key: "Escape" });
  expect(invoke).not.toHaveBeenCalledWith("chat_interrupt", expect.anything());
  option.remove();
  fireEvent.keyDown(container.querySelector(".term-mount")!, { key: "Escape" });
  expect(invoke).toHaveBeenCalledWith("chat_interrupt", { sessionId: "s" });
});

it.each(["claude", "codex"] as const)("saves the current %s effort when Set as default is checked without another selection", async (kind) => {
  snapshotOverrides = { running: false, selection: { model: "old-model", effort: "high" } };
  useTermStore.setState({ chatEffortByModel: { [`${kind}:new-model`]: "high" } });
  await mountPane(kind);
  const effort = screen.getByRole("combobox", { name: "Thinking effort" });
  expect(effort.getAttribute("data-default-value")).toBe("");
  vi.mocked(invoke).mockClear();
  fireEvent.click(screen.getByRole("checkbox", { name: "Set as default for Old" }));
  expect(useTermStore.getState().chatEffortByModel).toEqual({ [`${kind}:old-model`]: "high", [`${kind}:new-model`]: "high" });
  expect(useTermStore.getState().chatModelByKind[kind]).toBe("old-model");
  expect(effort.getAttribute("data-default-value")).toBe("high");
  expect(JSON.parse(localStorage.getItem("vlx-settings")!).chatEffortByModel[`${kind}:old-model`]).toBe("high");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_set_effort" || command === "chat_set_model")).toBe(false);
});

it.each(["claude", "codex", "opencode"] as const)("restores %s conversation settings instead of global defaults before its process starts", async (kind) => {
  snapshotOverrides = { running: false, selection: { model: "new-model", effort: "high" } };
  await mountPane(kind, "new-model");
  const effort = screen.getByRole("combobox", { name: "Thinking effort" }) as HTMLSelectElement;
  expect(effort.value).toBe("high");
  fireEvent.change(effort, { target: { value: "" } });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_set_effort", { sessionId: "s", effort: undefined }));
  expect(effort.value).toBe("");
  fireEvent.change(screen.getByRole("combobox", { name: "Model" }), { target: { value: "old-model" } });
  await act(async () => complete());
  expect(invoke).toHaveBeenCalledWith("chat_set_model", { sessionId: "s", model: "old-model" });
});

it.each(["claude", "codex", "opencode"] as const)("keeps explicit automatic %s settings after reopening", async (kind) => {
  useTermStore.setState({ chatModelByKind: { [kind]: "old-model" }, chatEffortByModel: { [`${kind}:old-model`]: "high" } });
  snapshotOverrides = { running: false, selection: { model: null, effort: null } };
  await mountPane(kind, "");
  expect((screen.getByRole("combobox", { name: "Thinking effort" }) as HTMLSelectElement).value).toBe("");
});

it("searches the focused session and closes without interrupting a running turn", async () => {
  snapshotOverrides = { rows: [{ kind: "user", id: "search-message", text: "Searchable history" }] };
  useTermStore.setState({ searchOpen: false });
  const { container } = await mountPane();
  fireEvent.click(screen.getByTitle("Search…"));
  const input = screen.getByRole("textbox", { name: "Search transcript…" });
  fireEvent.change(input, { target: { value: "history" } });
  expect(screen.getByRole("status", { name: "1 of 1" }).textContent).toBe("1/1");
  expect(container.querySelector(".sv-search-match")?.textContent).toContain("Searchable history");
  vi.mocked(invoke).mockClear();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByRole("search")).toBeNull();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_interrupt")).toBe(false);
});

it("downgrades idle v2 Antigravity session to live v1 search on protocolVersion 1 events and finds table email", async () => {
  snapshotOverrides = {
    running: false,
    protocolVersion: 2,
    historyGeneration: "idle-gen",
    readJobId: "index:idle",
    coverage: "complete",
    rows: [{ kind: "user", id: "native:old", text: "Earlier idle turn" }],
  };
  useTermStore.setState({ searchOpen: false });
  const { container } = await mountPane("antigravity", null);

  const tableLines = ["| # | Channel | Email |", "|---:|---|---|"];
  for (let i = 1; i <= 66; i++) {
    const email = i === 9 ? "papasound@gmail.com" : `client${i}@example.com`;
    tableLines.push(`| ${i} | \`p4j-support-${i}\` | \`${email}\` |`);
  }
  const tableMarkdown = tableLines.join("\n");

  act(() => {
    eventCallback({ type: "reset", protocolVersion: 1, epoch: 9, revision: 1, hasMore: false, rows: [] });
    eventCallback({
      type: "rows",
      protocolVersion: 1,
      epoch: 9,
      revision: 2,
      rows: [
        { kind: "user", id: "acp-u20", text: "List all customer channels" },
        { kind: "assistant", id: "acp-a21", text: tableMarkdown, streaming: false },
      ],
    });
  });

  await screen.findByText("papasound@gmail.com");
  vi.mocked(invoke).mockClear();
  fireEvent.click(screen.getByTitle("Search…"));
  const input = screen.getByRole("textbox", { name: "Search transcript…" });
  fireEvent.change(input, { target: { value: "papasound@gmail.com" } });

  expect(screen.getByRole("status", { name: "1 of 1" }).textContent).toBe("1/1");
  expect(container.querySelector(".sv-search-match")?.getAttribute("data-search-id")).toBe("acp-a21");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_search")).toBe(false);
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByRole("search")).toBeNull();
});


it.each([
  ["codex", "/vsp", "$vspawn "], ["codex", "$vsp", "$vspawn "],
  ["claude", "/vsp", "/vspawn "], ["claude", "$vsp", "/vspawn "],
  ["claude", "Use /vsp", "Use /vspawn "],
  ["antigravity", "Use /vsp", "Use /vspawn "],
  ["codex", "Use /vsp", "Use $vspawn "], ["codex", "Use $vsp", "Use $vspawn "],
] as const)("loads skills before the first message: %s %s", async (kind, draft, native) => {
  snapshotOverrides = { running: false, commands: [] };
  const fallback = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_commands"
    ? Promise.resolve([{ name: "vspawn", description: "Create a child session", invocation: kind === "codex" ? "$" : "/" }]) as Promise<never>
    : fallback(command, args));
  const { container } = await mountPane(kind);
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: draft, selectionStart: draft.length } });
  await screen.findByRole("option", { name: /vspawn/ });
  expect(invoke).toHaveBeenCalledWith("chat_commands", { sessionId: "s" });
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_start" || name === "chat_send")).toBe(false);
  fireEvent.keyDown(input, { key: "Tab" });
  expect(input.value).toBe(native);
  fireEvent.change(input, { target: { value: native + "inspect the project" } });
  fireEvent.keyDown(input, { key: "Enter" });
  // Codex opens its thread before taking the first message; Claude accepts it directly.
  act(() => eventCallback({ type: "session", agentSessionId: "native-1", model: "old-model" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: native + "inspect the project" })));
});


it("moves through the skill list with the arrow keys and takes the highlighted one", async () => {
  snapshotOverrides = { running: false, commands: [] };
  const fallback = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_commands"
    ? Promise.resolve(["vspawn", "vspawn-tree", "vstat"].map((name) => ({ name, invocation: "$" }))) as Promise<never>
    : fallback(command, args));
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "$v", selectionStart: 2 } });
  await screen.findByRole("option", { name: /vstat/ });
  const selected = () => container.querySelector('.sv-complete [aria-selected="true"]')?.textContent;
  expect(selected()).toBe("$vspawn");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  expect(selected()).toBe("$vstat");
  // The list wraps, so the first entry is one step up from itself.
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "ArrowUp" });
  expect(selected()).toBe("$vstat");
  fireEvent.keyDown(input, { key: "ArrowUp" });
  fireEvent.keyDown(input, { key: "Tab" });
  expect(input.value).toBe("$vspawn-tree ");
  fireEvent.change(input, { target: { value: "$vs", selectionStart: 3 } });
  await screen.findByRole("option", { name: /vstat/ });
  expect(selected()).toBe("$vspawn");
  fireEvent.keyDown(input, { key: "ArrowUp" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("$vstat ");
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
});


it("waits for the skill catalogue and retries a failed lookup without sending the partial name", async () => {
  snapshotOverrides = { running: false, commands: [] };
  const fallback = vi.mocked(invoke).getMockImplementation()!;
  let failLookup: (error: Error) => void = () => {};
  let retry = false;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command !== "chat_commands") return fallback(command, args);
    if (retry) return Promise.resolve([{ name: "vspawn", invocation: "$" }]) as Promise<never>;
    return new Promise((_, reject) => { failLookup = reject; }) as Promise<never>;
  });
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "$vsp", selectionStart: 4 } });
  await screen.findByRole("status", { name: "" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
  await act(async () => failLookup(new Error("Skill lookup failed")));
  await screen.findByText(/Skill lookup failed/);
  retry = true;
  fireEvent.change(input, { target: { value: "" } });
  fireEvent.change(input, { target: { value: "$vsp", selectionStart: 4 } });
  await screen.findByRole("option", { name: "$vspawn" });
  expect(screen.queryByText(/Skill lookup failed/)).toBeNull();
});


it("keeps following layout growth and viewport changes, but preserves manual history browsing", async () => {
  const observers = new Map<ResizeObserver, { callback: ResizeObserverCallback; targets: Set<Element> }>();
  class Observer {
    constructor(callback: ResizeObserverCallback) { observers.set(this as unknown as ResizeObserver, { callback, targets: new Set() }); }
    observe(target: Element) { observers.get(this as unknown as ResizeObserver)!.targets.add(target); }
    unobserve(target: Element) { observers.get(this as unknown as ResizeObserver)!.targets.delete(target); }
    disconnect() { observers.delete(this as unknown as ResizeObserver); }
  }
  vi.stubGlobal("ResizeObserver", Observer);
  try {
    const { container } = await mountPane();
    const scroll = container.querySelector<HTMLDivElement>(".sv-scroll")!;
    let height = 1200;
    let viewport = 400;
    let top = 0;
    Object.defineProperties(scroll, {
      scrollHeight: { get: () => height },
      clientHeight: { get: () => viewport },
      scrollTop: { get: () => top, set: (value: number) => { top = Math.max(0, Math.min(value, height - viewport)); } },
    });
    const resize = () => act(async () => {
      for (const [observer, record] of [...observers]) {
        if (record.targets.has(scroll)) record.callback([], observer);
      }
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    });
    await resize();
    expect(top).toBe(800);
    // A layout-induced scroll can arrive before ResizeObserver.
    height = 1800;
    fireEvent.scroll(scroll);
    expect(top).toBe(1400);
    expect(container.querySelector(".sv-to-end")).toBeNull();
    viewport = 250;
    await resize();
    expect(top).toBe(1550);
    height = 2100;
    await resize();
    expect(top).toBe(1850);
    // Actual upward scrolling parks history, even as later content grows.
    scroll.scrollTop = 900;
    fireEvent.scroll(scroll);
    expect(container.querySelector(".sv-to-end")).toBeTruthy();
    height = 2500;
    await resize();
    expect(top).toBe(900);
    const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
    fireEvent.change(input, { target: { value: "Continue" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(input.value).toBe(""));
    expect(top).toBe(2250);
    height = 2800;
    await resize();
    expect(top).toBe(2550);
    expect(container.querySelector(".sv-to-end")).toBeNull();
  } finally {
    cleanup();
    vi.unstubAllGlobals();
  }
});

it("offers only Codex conversation rewind and sends no file restore request", async () => {
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "u-native", text: "Edit the fixture" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_rewind") return Promise.resolve({ prefillText: "Edit the fixture" }) as Promise<never>;
    return previous(command, args);
  });
  const { container } = await mountPane("codex");
  fireEvent.click(await screen.findByRole("button", { name: "Rewind from here" }));
  expect(screen.queryByRole("button", { name: "Restore files" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Rewind conversation and restore files" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Rewind conversation" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_rewind", {
    sessionId: "s", rowId: "u-native", scope: "conversation",
  }));
  await waitFor(() => expect(container.querySelector<HTMLTextAreaElement>(".sv-box textarea")?.value).toBe("Edit the fixture"));
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_rewind_preview")).toBe(false);
});

it("shows the irreversible warning for an OpenCode rewind without a file preview", async () => {
  snapshotOverrides = { rewindScopes: ["both"], rows: [{ kind: "user", id: "u-opencode", text: "Edit the fixture" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind_preview"
    ? Promise.resolve({ canRewind: true }) as Promise<never> : previous(command, args));
  await mountPane("opencode");
  fireEvent.click(await screen.findByRole("button", { name: "Rewind from here" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind conversation and restore files" }));
  await waitFor(() => expect(screen.getByText("This cannot be undone.")).toBeTruthy());
  expect(screen.queryByText(/files? will change/)).toBeNull();
});

it("opens Codex rewind on the first Enter and can reopen it before confirming", async () => {
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "u-command", text: "Command target" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind"
    ? Promise.resolve({ prefillText: "Command target" }) as Promise<never> : previous(command, args));
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  const scroll = container.querySelector<HTMLDivElement>(".sv-scroll")!;
  Object.defineProperties(scroll, { scrollHeight: { value: 2000 }, clientHeight: { value: 500 } });
  const message = screen.getByText("Command target").closest<HTMLDivElement>(".sv-msg")!;
  // jsdom has no layout or scrollIntoView. Simulate the browser locating the user message.
  message.scrollIntoView = vi.fn(() => { scroll.scrollTop = 25; });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    fireEvent.change(input, { target: { value: "/rewind" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByRole("button", { name: "Rewind conversation" });
    await waitFor(() => expect(message.scrollIntoView).toHaveBeenCalledTimes(attempt + 1));
    fireEvent.click(screen.getByRole("button", { name: "Rewind conversation" }));
    expect(scroll.scrollTop).toBe(25);
    expect(input.value).toBe("");
    if (attempt === 0) fireEvent.click(screen.getByRole("button", { name: "Keep as is" }));
  }
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send" || command === "chat_rewind")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_rewind", {
    sessionId: "s", rowId: "u-command", scope: "conversation",
  }));
  await waitFor(() => expect(input.value).toBe("Command target"));
});

it.each([
  ["claude", "conversation", "Look at this", false],
  ["claude", "both", "", true],
  ["codex", "conversation", "", false],
  ["codex", "conversation", "Look at this", true],
  ["opencode", "both", "Look at this", false],
  ["opencode", "both", "", true],
] as const)("restores %s %s images to the composer (text=%s, reference=%s) and resends their bytes", async (kind, scope, text, reference) => {
  const image = { mimeType: "image/png", data: "UE5H" };
  const rowId = `restore-${kind}-${scope}-${reference}`;
  snapshotOverrides = { rewindScopes: [scope], rows: [
    { kind: "user", id: "keep", text: "Keep this earlier message" },
    { kind: "user", id: rowId, text, images: [reference ? { mimeType: image.mimeType, attachmentId: `row:${rowId}:0` } : image] },
    { kind: "assistant", id: "answer", text: "Obsolete answer", streaming: false },
  ] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let resolveImage!: (value: typeof image) => void;
  const imageReady = new Promise<typeof image>(resolve => { resolveImage = resolve; });
  let rewound = false;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_attachment") return (rewound ? Promise.reject(new Error("Attachment removed")) : imageReady) as Promise<never>;
    if (command === "chat_rewind_preview") return Promise.resolve({ canRewind: true, filesChanged: [] }) as Promise<never>;
    if (command === "chat_rewind") {
      rewound = true;
      eventCallback({ type: "replaceRows", rows: [snapshotOverrides.rows![0]] });
      return Promise.resolve({ prefillText: text }) as Promise<never>;
    }
    return previous(command, args);
  });
  const { container } = await mountPane(kind);
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.click(screen.getAllByRole("button", { name: "Rewind from here" })[1]);
  fireEvent.click(screen.getByRole("button", { name: scope === "both" ? "Rewind conversation and restore files" : "Rewind conversation" }));
  await waitFor(() => expect((screen.getByRole("button", { name: "Rewind" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));
  if (reference) {
    expect(rewound).toBe(false);
    await act(async () => resolveImage(image));
  }
  await waitFor(() => expect(container.querySelector<HTMLImageElement>(".sv-attach-thumb")?.src).toBe("data:image/png;base64,UE5H"));
  expect(input.value).toBe(text);
  expect(screen.getByText("Keep this earlier message")).toBeTruthy();
  expect(screen.queryByText("Obsolete answer")).toBeNull();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")?.[1]).toMatchObject({ text, images: [image] }));
  expect(container.querySelector(".sv-attach-thumb")).toBeNull();
});

it("keeps unsent text and images when restoring an earlier image, and allows removing the restored attachment", async () => {
  const image = { mimeType: "image/png", data: "UE5H" };
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "restore-draft", text: "Original", images: [image] }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind"
    ? Promise.resolve({ prefillText: "Original" }) as Promise<never> : previous(command, args));
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Unsent draft" } });
  fireEvent.paste(input, { clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => new File(["draft"], "draft.png", { type: "image/png" }) }] } });
  await waitFor(() => expect(container.querySelectorAll(".sv-attach-thumb")).toHaveLength(1));
  fireEvent.click(screen.getByRole("button", { name: "Rewind from here" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind conversation" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));
  await waitFor(() => expect(container.querySelectorAll(".sv-attach-thumb")).toHaveLength(2));
  expect(input.value).toBe("Unsent draft");
  fireEvent.click(container.querySelector<HTMLButtonElement>(".sv-attach-drop")!);
  expect(container.querySelectorAll(".sv-attach-thumb")).toHaveLength(1);
  expect(container.querySelector<HTMLImageElement>(".sv-attach-thumb")?.alt).toBe("draft.png");
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")?.[1]).toMatchObject({
    text: "Unsent draft", images: [{ mimeType: "image/png", data: "ZHJhZnQ=" }],
  }));
});

it.each(["attachment", "rewind"] as const)("keeps history and the composer unchanged when %s fails during image rewind", async failure => {
  const image = { mimeType: "image/png", data: "UE5H" };
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: `failed-${failure}`, text: "Original with image",
    images: [failure === "attachment" ? { mimeType: image.mimeType, attachmentId: "row:failed-attachment:0" } : image] }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === `chat_${failure}`
    ? Promise.reject(new Error("Image rewind rejected")) : previous(command, args));
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Keep this draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Rewind from here" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind conversation" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));
  await screen.findByText("Error: Image rewind rejected");
  expect(input.value).toBe("Keep this draft");
  expect(container.querySelector(".sv-attach-thumb")).toBeNull();
  expect(container.querySelector('[data-search-id="failed-' + failure + '"]')).toBeTruthy();
  expect(document.querySelector(".sv-rewind-target")?.textContent).toContain("Original with image");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  if (failure === "attachment") expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_rewind")).toBe(false);
});

it("preserves all images when rewind exceeds the attachment limit and waits for excess images to be removed", async () => {
  const images = Array.from({ length: MAX_IMAGES }, () => ({ mimeType: "image/png", data: "UE5H" }));
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "restore-limit", text: "Original", images }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind"
    ? Promise.resolve({ prefillText: "Original" }) as Promise<never> : previous(command, args));
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.paste(input, { clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => new File(["draft"], "draft.png", { type: "image/png" }) }] } });
  await waitFor(() => expect(container.querySelectorAll(".sv-attach-thumb")).toHaveLength(1));
  fireEvent.click(screen.getByRole("button", { name: "Rewind from here" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind conversation" }));
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));
  await waitFor(() => expect(container.querySelectorAll(".sv-attach-thumb")).toHaveLength(MAX_IMAGES + 1));
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.getByText(`A message can include up to ${MAX_IMAGES} images`)).toBeTruthy();
  expect(input.value).toBe("Original");
  expect(container.querySelectorAll(".sv-attach-thumb")).toHaveLength(MAX_IMAGES + 1);
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  fireEvent.click([...container.querySelectorAll<HTMLButtonElement>(".sv-attach-drop")].at(-1)!);
  expect(container.querySelector(".sv-attach-note")).toBeNull();
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")?.[1]).toMatchObject({ text: "Original", images }));
});

it("leaves message images in history and the composer unchanged for file-only rewind", async () => {
  snapshotOverrides = { rewindScopes: ["files"], rows: [{ kind: "user", id: "files-only", text: "Original with image", images: [{ mimeType: "image/png", data: "UE5H" }] }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_rewind_preview") return Promise.resolve({ canRewind: true, filesChanged: [] }) as Promise<never>;
    if (command === "chat_rewind") return Promise.resolve({ prefillText: null }) as Promise<never>;
    return previous(command, args);
  });
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Unsent draft" } });
  fireEvent.click(screen.getByRole("button", { name: "Rewind from here" }));
  fireEvent.click(screen.getByRole("button", { name: "Restore files" }));
  await waitFor(() => expect((screen.getByRole("button", { name: "Rewind" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));
  await waitFor(() => expect(container.querySelector(".sv-rewind-confirm")).toBeNull());
  expect(input.value).toBe("Unsent draft");
  expect(container.querySelector(".sv-attach-thumb")).toBeNull();
  expect(container.querySelector('[data-search-id="files-only"] .sv-msg-image')).toBeTruthy();
});

it("receives native rewind scopes when Codex starts after the initial snapshot", async () => {
  snapshotOverrides = { running: false, rewindScopes: [], rows: [{ kind: "user", id: "u-native", text: "An earlier request" }] };
  await mountPane("codex");
  expect((screen.getByRole("button", { name: "Rewind from here" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "Edit" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getByRole("button", { name: "Rewind from here" }).title).toContain("not running");
  act(() => eventCallback({ type: "process", pid: 123, startedAt: 100, rewindScopes: ["conversation"] }));
  fireEvent.click(await screen.findByRole("button", { name: "Rewind from here" }));
  expect(screen.getByRole("button", { name: "Rewind conversation" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Restore files" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Rewind conversation and restore files" })).toBeNull();
});

for (const kind of ["claude", "codex", "opencode"] as const) {
  it(`${kind}: steers a queued message by ID, blocks duplicates, and preserves it on rejection`, async () => {
    snapshotOverrides = { queue: [{ id: "q-steer", text: "Queued correction" }] };
    const { container } = await mountPane(kind);
    act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: kind, agentState: "working" } } }));
    const previous = vi.mocked(invoke).getMockImplementation()!;
    let accept!: () => void;
    let refuse!: (error: Error) => void;
    vi.mocked(invoke).mockImplementation((command, args) => command === "chat_queue_steer"
      ? new Promise<void>((resolve, reject) => { accept = resolve; refuse = reject; }) as Promise<never>
      : previous(command, args));
    const button = container.querySelector<HTMLButtonElement>(".sv-queue-steer")!;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "chat_queue_steer")).toHaveLength(1);
    expect(invoke).toHaveBeenCalledWith("chat_queue_steer", { sessionId: "s", id: "q-steer" });
    expect(screen.getByText("Queued correction")).toBeTruthy();
    await act(async () => refuse(new Error("Native refusal")));
    expect(screen.getByText("Error: Native refusal")).toBeTruthy();
    expect(screen.getByText("Queued correction")).toBeTruthy();
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await act(async () => accept());
    expect(container.querySelector(".sv-queue")).toBeNull();
    expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send" || command === "chat_queue_remove")).toBe(false);
  });
}

it("keeps restored Codex history visible when a new process resets the timeline", async () => {
  snapshotOverrides = { startedAt: 100, rowsRevision: 10,
    rows: [{ kind: "user", id: "previous-id", text: "Earlier question" }] };
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Continue here" } });
  fireEvent.keyDown(input, { key: "Enter" });
  act(() => eventCallback({ type: "reset", epoch: 200, revision: 1, hasMore: true,
    rows: [{ kind: "user", id: "replayed-id", text: "Earlier question" }] }));
  expect(screen.getByText("Earlier question")).toBeTruthy();
  expect(screen.getByText("Continue here")).toBeTruthy();
  expect(container.querySelector('[data-search-id="previous-id"]')).toBeNull();
  expect(container.querySelector('[data-search-id="replayed-id"]')).toBeTruthy();
  expect(container.querySelector(".sv-history-more")).toBeTruthy();
  await act(async () => {});
});

it("confirms the target before removing history and resends the edit with its images", async () => {
  const image = { mimeType: "image/png", data: "UE5H" };
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [
    { kind: "user", id: "keep", text: "Keep this" },
    { kind: "user", id: "edit", text: "Original", images: [image] },
    { kind: "assistant", id: "answer", text: "Old answer", streaming: false },
  ] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind"
    ? Promise.resolve({ prefillText: "Original" }) as Promise<never> : previous(command, args));
  await mountPane("codex");
  fireEvent.click(screen.getAllByRole("button", { name: "Edit" })[1]);
  fireEvent.change(screen.getByRole("textbox", { name: "Edit" }), { target: { value: "Replacement" } });
  fireEvent.click(screen.getByRole("button", { name: "Review and resend" }));
  expect(document.querySelector(".sv-rewind-target")?.textContent).toContain("Original");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_rewind")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Delete and resend" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_rewind", { sessionId: "s", rowId: "edit", scope: "conversation" }));
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(true));
  const calls = vi.mocked(invoke).mock.calls;
  expect(calls.findIndex(([command]) => command === "chat_rewind")).toBeLessThan(calls.findIndex(([command]) => command === "chat_send"));
  expect(calls.find(([command]) => command === "chat_send")?.[1]).toMatchObject({ text: "Replacement", images: [image] });
  expect(screen.getByText("Keep this")).toBeTruthy();
  expect(screen.queryByText("Old answer")).toBeNull();
});

it.each(["claude", "codex"] as const)("translates a %s edit after rewind before resending with the same attachments", async kind => {
  const image = { mimeType: "image/png", data: "UE5H" };
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "edit", text: "Original", images: [image] }] };
  mockOutgoingTranslation();
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let prepared!: () => void;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_rewind") return Promise.resolve({ prefillText: "Original" }) as Promise<never>;
    if (command === "translation_prepare") return new Promise<void>(resolve => { prepared = resolve; }) as Promise<never>;
    return previous(command, args);
  });
  await mountPane(kind);
  await screen.findByRole("switch", { name: "Translation" });
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Edit" }), { target: { value: "Replacement" } });
  fireEvent.click(screen.getByRole("button", { name: "Review and resend" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete and resend" }));
  await waitFor(() => expect(prepared).toBeTypeOf("function"));
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "translation_send" || command === "chat_send")).toBe(false);
  await act(async () => prepared());
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("translation_send", expect.objectContaining({ text: "Replacement", images: [image], behavior: "queue" })));
  const calls = vi.mocked(invoke).mock.calls;
  const prepareIndex = calls.findIndex(([command]) => command === "translation_prepare");
  const sendIndex = calls.findIndex(([command]) => command === "translation_send");
  expect(calls.findIndex(([command]) => command === "chat_rewind")).toBeLessThan(prepareIndex);
  expect(calls.slice(prepareIndex + 1, sendIndex).some(([command]) => command === "translation_session")).toBe(true);
  expect(calls[prepareIndex][1]).toEqual(calls[sendIndex][1]);
  expect(calls.some(([command]) => command === "chat_send")).toBe(false);
  expect(useOutbox.getState().sessions.s[0].status).toBe("sent");
});

it("keeps the original conversation and edited text when rewind fails", async () => {
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "edit", text: "Original" }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind"
    ? Promise.reject(new Error("Rewind rejected")) : previous(command, args));
  await mountPane("codex");
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Edit" }), { target: { value: "Replacement" } });
  fireEvent.click(screen.getByRole("button", { name: "Review and resend" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete and resend" }));
  await screen.findByText("Error: Rewind rejected");
  expect((screen.getByRole("textbox", { name: "Edit" }) as HTMLTextAreaElement).value).toBe("Replacement");
  expect(document.querySelector(".sv-rewind-target")?.textContent).toContain("Original");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
});

it.each(["claude", "codex", "opencode"] as const)("resends the edited image selection for %s and preserves the composer draft", async kind => {
  const original = { mimeType: "image/png", data: "T0xE" };
  const kept = { mimeType: "image/png", data: "S0VFUA==" };
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: `edit-images-${kind}`, text: "Original", images: [original, { mimeType: "image/png", attachmentId: `row:edit-images-${kind}:1` }] }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_attachment"
    ? Promise.resolve(kept) as Promise<never> : command === "chat_rewind"
    ? Promise.resolve({ prefillText: "Original" }) as Promise<never> : previous(command, args));
  const { container } = await mountPane(kind);
  const composer = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(composer, { target: { value: "Unsent draft" } });
  fireEvent.paste(composer, { clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => new File(["DRAFT"], "draft.png", { type: "image/png" }) }] } });
  await waitFor(() => expect(container.querySelectorAll(".sv-composer .sv-attach-item")).toHaveLength(1));
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  const editor = screen.getByRole("textbox", { name: "Edit" });
  fireEvent.change(editor, { target: { value: " " } });
  fireEvent.click(container.querySelector<HTMLButtonElement>(".sv-message-editor .sv-attach-drop")!);
  fireEvent.paste(editor, { clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => new File(["NEW"], "new.png", { type: "image/png" }) }] } });
  await waitFor(() => expect(container.querySelectorAll(".sv-message-editor .sv-attach-item")).toHaveLength(2));
  fireEvent.click(screen.getByRole("button", { name: "Review and resend" }));
  const preview = container.querySelectorAll(".sv-rewind-target")[1];
  await waitFor(() => expect(Array.from(preview.querySelectorAll("img"), image => image.src)).toEqual([
    "data:image/png;base64,S0VFUA==", "data:image/png;base64,TkVX",
  ]));
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_rewind")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Delete and resend" }));
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")?.[1]).toMatchObject({ text: "", images: [kept, { mimeType: "image/png", data: "TkVX" }] }));
  expect(composer.value).toBe("Unsent draft");
  expect(container.querySelector<HTMLImageElement>(".sv-composer .sv-attach-thumb")?.src).toBe("data:image/png;base64,RFJBRlQ=");
});

it("does not restore removed images when resending only text", async () => {
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "remove-images", text: "Original",
    images: [{ mimeType: "image/png", data: "T0xE" }] }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind"
    ? Promise.resolve({ prefillText: "Original" }) as Promise<never> : previous(command, args));
  const { container } = await mountPane("codex");
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.click(container.querySelector<HTMLButtonElement>(".sv-message-editor .sv-attach-drop")!);
  fireEvent.click(screen.getByRole("button", { name: "Review and resend" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete and resend" }));
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")?.[1]).toMatchObject({ text: "Original", images: undefined }));
});

it("keeps edited images when a retained history attachment cannot be resolved", async () => {
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "edit-missing-image", text: "Original",
    images: [{ mimeType: "image/png", attachmentId: "row:edit-missing-image:0" }] }] };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_attachment"
    ? Promise.reject(new Error("History image unavailable")) : previous(command, args));
  const { container } = await mountPane("codex");
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.paste(screen.getByRole("textbox", { name: "Edit" }), { clipboardData: {
    items: [{ kind: "file", type: "image/png", getAsFile: () => new File(["NEW"], "new.png", { type: "image/png" }) }],
  } });
  await waitFor(() => expect(container.querySelectorAll(".sv-message-editor .sv-attach-item")).toHaveLength(2));
  fireEvent.click(screen.getByRole("button", { name: "Review and resend" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete and resend" }));
  await screen.findByText("Error: History image unavailable");
  expect(container.querySelectorAll(".sv-message-editor .sv-attach-item")).toHaveLength(2);
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_rewind" || command === "chat_send")).toBe(false);
  fireEvent.click(container.querySelector<HTMLButtonElement>(".sv-rewind-confirm .sv-deny")!);
  fireEvent.click(container.querySelector<HTMLButtonElement>(".sv-message-editor .sv-attach-drop")!);
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_rewind"
    ? Promise.resolve({ prefillText: "Original" }) as Promise<never> : previous(command, args));
  fireEvent.click(screen.getByRole("button", { name: "Review and resend" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete and resend" }));
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")?.[1]).toMatchObject({ text: "Original", images: [{ mimeType: "image/png", data: "TkVX" }] }));
});


it.each(["claude", "opencode"] as const)("saves %s permission defaults only after the mode is accepted", async kind => {
  await mountPane(kind);
  const select = screen.getByRole("combobox", { name: "Permission mode" });
  fireEvent.change(select, { target: { value: "bypassPermissions" } });
  expect(invoke).not.toHaveBeenCalledWith("agent_set_default_permission", expect.anything());
  await act(async () => reject(new Error("Permission rejected")));
  expect(useTermStore.getState().agentDefaults).toEqual({});
  fireEvent.change(select, { target: { value: "bypassPermissions" } });
  await act(async () => complete());
  expect(invoke).toHaveBeenCalledWith("agent_set_default_permission", { agent: kind, mode: "bypassPermissions" });
  expect(useTermStore.getState().agentDefaults[kind]?.permissionMode).toBe("bypassPermissions");
});

it("keeps confirmed session permissions when saving the global default fails", async () => {
  await mountPane("opencode");
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "agent_set_default_permission"
    ? Promise.reject(new Error("Default save failed")) : previous(command, args));
  const select = screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "bypassPermissions" } });
  await act(async () => complete());
  expect(select.value).toBe("bypassPermissions");
  expect(useTermStore.getState().agentDefaults).toEqual({});
  expect(screen.getByText("Error: Default save failed")).toBeTruthy();
});


it("keeps message actions visible while working and enables them again when idle", async () => {
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "u", text: "Earlier request" }] };
  await mountPane("codex");
  const rewind = screen.getByRole("button", { name: "Rewind from here" }) as HTMLButtonElement;
  const edit = screen.getByRole("button", { name: "Edit" }) as HTMLButtonElement;
  expect(rewind.disabled).toBe(false);
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "codex", agentState: "working" } } }));
  expect(screen.getByRole("button", { name: "Rewind from here" })).toBe(rewind);
  expect(screen.getByRole("button", { name: "Edit" })).toBe(edit);
  expect(rewind.disabled).toBe(true);
  expect(edit.disabled).toBe(true);
  expect(rewind.title).toContain("no active turn");
  fireEvent.click(rewind);
  fireEvent.click(edit);
  expect(screen.queryByRole("button", { name: "Rewind conversation" })).toBeNull();
  expect(screen.queryByRole("textbox", { name: "Edit" })).toBeNull();
  act(() => useTermStore.setState({ runtimes: {} }));
  expect(rewind.disabled).toBe(false);
  expect(edit.disabled).toBe(false);
  fireEvent.click(edit);
  expect((screen.getByRole("textbox", { name: "Edit" }) as HTMLTextAreaElement).value).toBe("Earlier request");
});

it("keeps message actions visible but disabled while messages are queued", async () => {
  snapshotOverrides = { rewindScopes: ["conversation"], rows: [{ kind: "user", id: "u", text: "Earlier request" }], queue: [{ id: "q", text: "Queued" }] };
  await mountPane("codex");
  expect((screen.getByRole("button", { name: "Rewind from here" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "Edit" }) as HTMLButtonElement).disabled).toBe(true);
  act(() => eventCallback({ type: "queued", items: [] }));
  expect((screen.getByRole("button", { name: "Rewind from here" }) as HTMLButtonElement).disabled).toBe(false);
});


it("does not reparse unchanged history while typing or moving the caret, but updates streamed Markdown", async () => {
  snapshotOverrides = { rows: [
    { kind: "user", id: "prompt", text: "Long audit instruction. ".repeat(2_000) },
    { kind: "assistant", id: "reply", text: "Initial answer", streaming: true },
  ] };
  const { container } = await mountPane();
  const lexer = vi.spyOn(chatMarkdown, "lexer");
  try {
    const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
    fireEvent.change(input, { target: { value: "Follow-up question" } });
    input.setSelectionRange(3, 3);
    fireEvent.select(input);
    expect(input.value).toBe("Follow-up question");
    expect(lexer).not.toHaveBeenCalled();
    act(() => eventCallback({ type: "rows", rows: [
      { kind: "assistant", id: "reply", text: "Updated **answer**", streaming: false },
    ] }));
    expect(container.querySelector(".sv-msg-body strong")?.textContent).toBe("answer");
    expect(lexer).toHaveBeenCalledTimes(1);
    expect(lexer).toHaveBeenCalledWith("Updated **answer**");
  } finally { lexer.mockRestore(); }
});

it("retains scroll observers during input and observes newly appended rows", async () => {
  const instances: { observe: ReturnType<typeof vi.fn>; unobserve: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }[] = [];
  vi.stubGlobal("ResizeObserver", class {
    observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn();
    constructor() { instances.push(this); }
  });
  try {
    const { container, unmount } = await mountPane();
    const scroll = container.querySelector(".sv-scroll")!;
    const observer = instances.find(instance => instance.observe.mock.calls.some(([element]) => element === scroll))!;
    expect(observer).toBeTruthy();
    const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
    fireEvent.change(input, { target: { value: "Typing must not rebuild observers" } });
    expect(observer.disconnect).not.toHaveBeenCalled();
    act(() => eventCallback({ type: "rows", rows: [{ kind: "user", id: "appended", text: "New row" }] }));
    await waitFor(() => expect(observer.observe).toHaveBeenCalledWith(container.querySelector('[data-search-id="appended"]')));
    act(() => eventCallback({ type: "replaceRows", rows: [] }));
    await waitFor(() => expect(observer.unobserve).toHaveBeenCalled());
    unmount();
    expect(observer.disconnect).toHaveBeenCalledTimes(1);
  } finally { cleanup(); vi.unstubAllGlobals(); }
});


it("restores Codex authorization from the backend and retains the conversation after sign-in", async () => {
  snapshotOverrides = { auth: { status: "required" }, rows: [{ kind: "user", id: "original", text: "Original conversation" }] };
  const view = await mountPane("codex");
  const begin = screen.getByRole("button", { name: "Sign in again" });
  fireEvent.click(begin);
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_start", { sessionId: "s" }));
  const pending = { status: "pending" as const, userCode: "ABCD-1234", verificationUrl: "https://auth.openai.com/codex/device" };
  act(() => eventCallback({ type: "extras", extras: { auth: pending } }));
  expect(screen.getByText("ABCD-1234")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open authorization page" }).getAttribute("href")).toBe(pending.verificationUrl);
  view.unmount();
  snapshotOverrides.auth = pending;
  await mountPane("codex");
  expect(screen.getByText("ABCD-1234")).toBeTruthy();
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "success" } } }));
  expect(screen.queryByText("ABCD-1234")).toBeNull();
  expect(screen.getByText("Original conversation")).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Codex account" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  expect(screen.getByRole("button", { name: "Codex account" }).getAttribute("aria-expanded")).toBe("false");
});

it("keeps authentication commands out of read-only conversation views", async () => {
  snapshotOverrides = { auth: { status: "required" } };
  render(<ChatPane session={{ id: "s", projectId: "p", name: "Codex", kind: "codex", engine: "chat", collapsed: false, sortOrder: 0, createdAt: 0 }}
    area={{}} hidden={false} focused multi={false} readOnly onActivate={() => {}} onSplit={() => {}} onClose={() => {}} />);
  await act(async () => {});
  expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Codex account" })).toBeNull();
});


it("offers manual sign-out without an auth error and requires confirmation before invoking it", async () => {
  snapshotOverrides = { auth: undefined, rows: [{ kind: "user", id: "history", text: "Keep this conversation" }] };
  await mountPane("codex");
  expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  expect(screen.queryByRole("region", { name: "Codex account" })).toBeNull();
  const account = screen.getByRole("button", { name: "Codex account" });
  fireEvent.click(account);
  expect(screen.getByRole("button", { name: "Sign in again" })).toBeTruthy();
  fireEvent.keyDown(account, { key: "Escape" });
  expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  fireEvent.click(account);
  fireEvent.mouseDown(document.body);
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  fireEvent.click(account);
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(screen.getByText(/This clears the shared account credentials/)).toBeTruthy();
  expect(vi.mocked(invoke).mock.calls.some(([cmd]) => cmd === "chat_auth_logout")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("button", { name: "Confirm sign-out" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  const confirm = screen.getByRole("button", { name: "Confirm sign-out" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.filter(([cmd]) => cmd === "chat_auth_logout")).toHaveLength(1));
  expect(invoke).toHaveBeenCalledWith("chat_auth_logout", { sessionId: "s" });
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "signedOut" } } }));
  expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  expect(screen.getByText("Keep this conversation")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_start", { sessionId: "s" }));
});

it("keeps the stop shortcut available after closing a settings menu with the keyboard", async () => {
  const { container } = await mountPane("codex");
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "codex", agentState: "working" } } }));
  const account = screen.getByRole("button", { name: "Codex account" });
  fireEvent.click(account);
  expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  // The open popover takes the first Escape; no More toggle exists while every chip fits inline.
  fireEvent.keyDown(account, { key: "Escape" });
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  expect(invoke).not.toHaveBeenCalledWith("chat_interrupt", { sessionId: "s" });
  fireEvent.keyDown(container.querySelector(".sv-box textarea")!, { key: "Escape" });
  expect(invoke).toHaveBeenCalledWith("chat_interrupt", { sessionId: "s" });
});

it("keeps Stop available while Codex works past an async question, until the turn ends", async () => {
  snapshotOverrides = { running: true, turnStartedAt: Date.now() };
  permissions = [{ id: "q", tool_name: "AskUserQuestion", asyncQuestion: true }];
  const { container } = await mountPane("codex");
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "codex", agentState: "asking" } } }));
  expect(container.querySelector(".sv-stop")).not.toBeNull();
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "codex", agentState: "asking", muted: true } } }));
  expect(container.querySelector(".sv-stop")).not.toBeNull();
  act(() => eventCallback({ type: "turnCompleted" }));
  expect(container.querySelector(".sv-stop")).toBeNull();
  expect(container.querySelector(".sv-permissions")).not.toBeNull();
});

it("disables account changes during work and shows a failed sign-out without claiming success", async () => {
  snapshotOverrides = { turnStartedAt: Date.now() };
  await mountPane("codex");
  fireEvent.click(screen.getByRole("button", { name: "Codex account" }));
  expect((screen.getByRole("button", { name: "Sign out" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "Sign in again" }) as HTMLButtonElement).disabled).toBe(true);
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "codex", agentState: "working" } } }));
  fireEvent.keyDown(screen.getByRole("button", { name: "Codex account" }), { key: "Escape" });
  expect(screen.queryByRole("button", { name: "Sign out" })).toBeNull();
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_interrupt")).toBe(false);
  act(() => eventCallback({ type: "turnCompleted" }));
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "signingOut" } } }));
  expect((screen.getByRole("button", { name: "Sign out" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "logoutFailed" } } }));
  expect(screen.getByText("Could not confirm sign-out. Please try again.")).toBeTruthy();
  expect(screen.queryByText("Signed out of Codex. Sign in to continue this conversation.")).toBeNull();
  expect((screen.getByRole("button", { name: "Sign out" }) as HTMLButtonElement).disabled).toBe(false);
});

it("folds canceled authorization back into the account menu, including after a reload", async () => {
  snapshotOverrides = { auth: { status: "pending", userCode: "ABCD-1234", verificationUrl: "https://auth.openai.com/codex/device" } };
  const view = await mountPane("codex");
  expect(screen.getByText("ABCD-1234")).toBeTruthy();
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "canceled" } } }));
  expect(screen.queryByRole("region", { name: "Codex account" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  view.unmount();
  snapshotOverrides.auth = { status: "canceled" };
  await mountPane("codex");
  expect(screen.queryByRole("region", { name: "Codex account" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Codex account" }));
  expect(screen.getByRole("button", { name: "Sign in again" })).toBeTruthy();
  expect(screen.queryByText("Sign-in canceled. You can try again at any time.")).toBeNull();
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "starting" } } }));
  // The chip stays in the row but disabled while the inline panel owns the sign-in; its menu is closed.
  expect(screen.getByRole("button", { name: "Codex account" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getAllByRole("region", { name: "Codex account" })).toHaveLength(1);
});


it("offers Claude account actions in the folded menu and keeps sign-out explicit", async () => {
  snapshotOverrides = { rows: [{ kind: "user", id: "history", text: "Claude history" }] };
  await mountPane("claude");
  expect(screen.queryByRole("button", { name: "Sign in again" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Claude account" }));
  expect(screen.getByText(/Sign-in updates the Claude account/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(invoke).not.toHaveBeenCalledWith("chat_auth_logout", { sessionId: "s" });
  fireEvent.click(screen.getByRole("button", { name: "Confirm sign-out" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_logout", { sessionId: "s" }));
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "signedOut" } } }));
  expect(screen.getByText("Signed out of Claude. Sign in to continue this conversation.")).toBeTruthy();
  expect(screen.getByText("Claude history")).toBeTruthy();
});

it("restores Claude authorization after reload and submits the full code only to the account API", async () => {
  snapshotOverrides = { auth: { status: "pending", verificationUrl: "https://claude.ai/oauth/authorize?state=test" } };
  await mountPane("claude");
  expect(screen.getByRole("link", { name: "Open authorization page" }).getAttribute("href")).toBe("https://claude.ai/oauth/authorize?state=test");
  const input = screen.getByLabelText("Authorization code") as HTMLInputElement;
  expect(input.type).toBe("password");
  fireEvent.change(input, { target: { value: "test-code#test" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit code" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_submit", { sessionId: "s", code: "test-code#test" }));
  expect(input.value).toBe("");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "submitting" } } }));
  expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "success" } } }));
  expect(screen.queryByRole("region", { name: "Claude account" })).toBeNull();
  expect(screen.getByRole("button", { name: "Claude account" }).getAttribute("aria-expanded")).toBe("false");
});

it("shows Claude-specific login failures and folds a confirmed cancellation", async () => {
  snapshotOverrides = { auth: { status: "failed" } };
  await mountPane("claude");
  expect(screen.getByText(/your Claude CLI supports account authorization/)).toBeTruthy();
  expect(screen.queryByText(/Device code authentication/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Sign in again" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_start", { sessionId: "s" }));
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "starting" } } }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_cancel", { sessionId: "s" }));
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "canceling" } } }));
  expect(screen.getByText("Canceling sign-in…")).toBeTruthy();
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "canceled" } } }));
  expect(screen.queryByRole("region", { name: "Claude account" })).toBeNull();
  expect(screen.getByRole("button", { name: "Claude account" })).toBeTruthy();
});

it("offers Antigravity account actions, submits a Google code or callback URL, and confirms sign-out", async () => {
  snapshotOverrides = { rows: [{ kind: "user", id: "history", text: "Antigravity history" }] };
  await mountPane("antigravity");
  expect(screen.queryByRole("region", { name: "Antigravity account" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Antigravity account" }));
  expect(screen.getByText(/Sign-in updates the Antigravity account/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(invoke).not.toHaveBeenCalledWith("chat_auth_logout", { sessionId: "s" });
  fireEvent.click(screen.getByRole("button", { name: "Confirm sign-out" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_logout", { sessionId: "s" }));
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "signedOut" } } }));
  expect(screen.getByText("Signed out of Antigravity. Sign in to continue this conversation.")).toBeTruthy();
  expect(screen.getByText("Antigravity history")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_start", { sessionId: "s" }));
  const oauthUrl = "https://accounts.google.com/o/oauth2/auth?client_id=test&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback";
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "pending", verificationUrl: oauthUrl } } }));
  expect(screen.getByRole("link", { name: "Open authorization page" }).getAttribute("href")).toBe(oauthUrl);
  const input = screen.getByLabelText("Authorization code or callback URL") as HTMLInputElement;
  expect(input.type).toBe("password");
  const callbackUrl = "https://antigravity.google/oauth-callback?state=s&code=test-code";
  fireEvent.change(input, { target: { value: callbackUrl } });
  fireEvent.click(screen.getByRole("button", { name: "Submit code" }));
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_auth_submit", { sessionId: "s", code: callbackUrl }));
  expect(input.value).toBe("");
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "submitting" } } }));
  expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "success" } } }));
  expect(screen.queryByRole("region", { name: "Antigravity account" })).toBeNull();
  expect(screen.getByRole("button", { name: "Antigravity account" }).getAttribute("aria-expanded")).toBe("false");
});

it("shows Antigravity-specific login failures and maps invalid code errors", async () => {
  snapshotOverrides = { auth: { status: "failed" } };
  await mountPane("antigravity");
  expect(screen.getByText(/your Antigravity CLI supports account authorization/)).toBeTruthy();
  expect(screen.queryByText(/Device code authentication/)).toBeNull();
  act(() => eventCallback({
    type: "extras",
    extras: { auth: { status: "pending", verificationUrl: "https://accounts.google.com/o/oauth2/auth?state=s" } },
  }));
  const baseImpl = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation(async (cmd, args) => {
    if (cmd === "chat_auth_submit") throw "antigravity_auth_invalid_code";
    return baseImpl(cmd, args);
  });
  const input = screen.getByLabelText("Authorization code or callback URL") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "bad code" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit code" }));
  await screen.findByText(/with no spaces/);
});

it("renders only the chips that are on and follows the inline preference at runtime", async () => {
  // Chips that are off are not rendered anywhere, not even behind More.
  useTermStore.setState({ composerInlineChips: [...DEFAULT_COMPOSER_INLINE_CHIPS] });
  const { container } = await mountPane("codex");
  expect(screen.getByRole("combobox", { name: "Model" })).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "Thinking effort" })).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "Permission mode" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Codex account" })).toBeNull();
  expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  expect(container.querySelector(".sv-controls-secondary")).toBeNull();
  const inline = [...container.querySelectorAll(".sv-controls-primary .sv-chip-slot")].map((el) => (el as HTMLElement).dataset.chip);
  expect(inline).toEqual(["model", "effort", "permission"]);
  // Changing the preference reorders and reveals chips without a remount.
  act(() => useTermStore.setState({ composerInlineChips: ["account", "permission"] }));
  expect(screen.getByRole("button", { name: "Codex account" })).toBeTruthy();
  expect(screen.queryByRole("combobox", { name: "Model" })).toBeNull();
  expect([...container.querySelectorAll(".sv-controls-primary .sv-chip-slot")].map((el) => (el as HTMLElement).dataset.chip)).toEqual(["account", "permission"]);
  expect(screen.queryByRole("button", { name: "More" })).toBeNull();
});

it("renders no chip and no More when every chip is off", async () => {
  useTermStore.setState({ composerInlineChips: [] });
  snapshotOverrides = { running: false };
  const { container } = await mountPane("codex", null);
  expect(container.querySelectorAll(".sv-chip-slot")).toHaveLength(0);
  expect(container.querySelector(".sv-controls-secondary")).toBeNull();
  expect(screen.queryByRole("button", { name: "More" })).toBeNull();
  expect(screen.queryByRole("combobox", { name: "Model" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Codex account" })).toBeNull();
  expect(vi.mocked(invoke).mock.calls.some(call => call[0] === "chat_mcp_status")).toBe(false);
});

it("keeps MCP and Tasks chips in the row while no process runs, disabled and silent, and wakes them in place", async () => {
  snapshotOverrides = { running: false };
  const { container } = await mountPane();
  const mcp = screen.getByRole("button", { name: "MCP" });
  const tasks = screen.getByRole("button", { name: "Tasks" });
  for (const chip of [mcp, tasks]) {
    expect(chip.hasAttribute("disabled")).toBe(true);
    expect(chip.getAttribute("aria-disabled")).toBe("true");
    expect(chip.getAttribute("title")).toBe("The agent process is not running. Send a message to start it.");
    fireEvent.click(chip);
    expect(chip.getAttribute("aria-expanded")).toBe("false");
  }
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_mcp_status")).toBe(false);
  // The account chip is offered too; it is only disabled while a sign-in is unresolved.
  expect(screen.getByRole("button", { name: "Claude account" }).hasAttribute("disabled")).toBe(false);
  expect([...container.querySelectorAll(".sv-controls-primary .sv-chip-slot")].map((el) => (el as HTMLElement).dataset.chip))
    .toEqual(["model", "effort", "permission", "mcp", "chrome", "tasks", "account", "markdown"]);
  act(() => eventCallback({ type: "process", pid: 123, startedAt: 100 }));
  expect(screen.getByRole("button", { name: "MCP" })).toBe(mcp);
  expect(mcp.hasAttribute("disabled")).toBe(false);
  expect(tasks.hasAttribute("disabled")).toBe(false);
  expect(tasks.getAttribute("title")).toBe("Background tasks");
  fireEvent.click(tasks);
  expect(screen.getByText("No background tasks")).toBeTruthy();
  fireEvent.click(mcp);
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_mcp_status", { sessionId: "s" }));
  act(() => eventCallback({ type: "exited", code: 0, stderr: "", released: true }));
  expect(mcp.hasAttribute("disabled")).toBe(true);
  expect(mcp.getAttribute("aria-expanded")).toBe("false");
});

it("lists OpenCode background tasks in the same chip as Claude's", async () => {
  snapshotOverrides = { running: false };
  await mountPane("opencode");
  const tasks = screen.getByRole("button", { name: "Tasks" });
  expect(tasks.hasAttribute("disabled")).toBe(true);
  act(() => eventCallback({ type: "process", pid: 123, startedAt: 100 }));
  expect(tasks.getAttribute("title")).toBe("Background tasks");
  act(() => eventCallback({ type: "extras", extras: { backgroundTasks: [
    { task_id: "ses_child", task_type: "local_agent", description: "Map the parser", can_stop: true },
  ] } }));
  fireEvent.click(tasks);
  expect(screen.getByText("Map the parser")).toBeTruthy();
});

it("brings the Tasks chip back at the end of the row when it is switched off and on with no tasks", async () => {
  snapshotOverrides = { running: false };
  useTermStore.setState({ composerInlineChips: ["model", "tasks", "effort"] });
  const { container } = await mountPane();
  const inline = () => [...container.querySelectorAll(".sv-controls-primary .sv-chip-slot")].map((el) => (el as HTMLElement).dataset.chip);
  expect(inline()).toEqual(["model", "tasks", "effort"]);
  act(() => useTermStore.setState({ composerInlineChips: ["model", "effort"] }));
  expect(screen.queryByRole("button", { name: "Tasks" })).toBeNull();
  expect(inline()).toEqual(["model", "effort"]);
  act(() => useTermStore.setState({ composerInlineChips: ["model", "effort", "tasks"] }));
  expect(inline()).toEqual(["model", "effort", "tasks"]);
  expect(screen.getByRole("button", { name: "Tasks" }).hasAttribute("disabled")).toBe(true);
});

it("keeps the account chip in the row but disabled while a sign-in is unresolved", async () => {
  snapshotOverrides = { auth: { status: "required" } };
  await mountPane("codex");
  const account = screen.getByRole("button", { name: "Codex account" });
  expect(account.hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("region", { name: "Codex account" })).toBeTruthy();
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "success" } } }));
  expect(screen.getByRole("button", { name: "Codex account" }).hasAttribute("disabled")).toBe(false);
  expect(screen.queryByRole("region", { name: "Codex account" })).toBeNull();
});

it("switches Claude in Chrome for the conversation, remembers the default, and follows other views", async () => {
  snapshotOverrides = { chrome: false };
  useTermStore.setState({ chatChromeDefault: false });
  await mountPane();
  const chip = screen.getByRole("combobox", { name: "Claude in Chrome is off" }) as HTMLSelectElement;
  expect(chip.value).toBe("off");
  fireEvent.change(chip, { target: { value: "on" } });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_set_chrome", { sessionId: "s", enabled: true }));
  // The mocked chip ticks "Set as default" on every pick.
  expect(useTermStore.getState().chatChromeDefault).toBe(true);
  await waitFor(() => expect((screen.getByRole("combobox", { name: "Claude in Chrome is on" }) as HTMLSelectElement).value).toBe("on"));
  act(() => eventCallback({ type: "chromeChanged", enabled: false }));
  expect((screen.getByRole("combobox", { name: "Claude in Chrome is off" }) as HTMLSelectElement).value).toBe("off");
});


it("Antigravity keeps live settings available while working and steers with Alt+Enter", async () => {
  const { container } = await mountPane("antigravity", null);
  await waitFor(() => expect(container.querySelector('[data-chip="model"] select')).toBeTruthy());
  act(() => useTermStore.setState({ runtimes: { s: { status: "running", agent: "antigravity", agentState: "working" } } }));
  act(() => eventCallback({ type: "turnStarted", startedAt: Date.now() }));
  for (const chip of ["model", "effort", "permission"]) {
    expect(container.querySelector<HTMLButtonElement>(`[data-chip="${chip}"] select, [data-chip="${chip}"] button`)?.disabled).toBe(false);
  }
  expect(screen.getByRole("button", { name: "Steer" })).toBeTruthy();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-composer textarea")!;
  fireEvent.change(input, { target: { value: "Next request" } });
  fireEvent.keyDown(input, { key: "Enter", altKey: true });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ behavior: "steer", text: "Next request" })));
});

it("accepts dropped images in the Antigravity conversation view", async () => {
  const { container } = await mountPane("antigravity", null);
  fireEvent.drop(container.querySelector(".sv-composer")!, { dataTransfer: { files: [new File(["png"], "example.png", { type: "image/png" })] } });
  await waitFor(() => expect(container.querySelector(".sv-attach-thumb")).toBeTruthy());
  expect(screen.queryByText("Antigravity conversation view currently supports text messages only.")).toBeNull();
  expect(container.querySelector<HTMLTextAreaElement>(".sv-composer textarea")?.placeholder).toBe("Message Antigravity, or use @files");
});

it("exposes only the five-mode permission control for Antigravity across reset and switches per-model effort levels together", async () => {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_snapshot") {
      return Promise.resolve({
        submissionReceipts: true,
        running: false,
        model: "gemini-4-argon",
        effort: "high",
        selection: { model: "gemini-4-argon", effort: "high" },
        collaborationMode: "default",
        collaborationModes: [
          { mode: "default", name: "Default" },
          { mode: "plan", name: "Plan" },
        ],
        mode: "default",
        rows: [],
        queue: [],
        permissions: [],
        commands: [],
        configKeys: [],
      }) as Promise<never>;
    }
    if (command === "chat_models") {
      return Promise.resolve([
        { id: "gemini-4-argon", label: "Gemini 4 Argon", description: "", effortLevels: ["low", "medium", "high"] },
        { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", description: "", effortLevels: ["low", "medium", "high", "xhigh"] },
        { id: "gemini-pro-orchestrator", label: "Orchestrator (Carbon)", description: "", effortLevels: [] },
      ]) as Promise<never>;
    }
    return previous(command, args);
  });
  useTermStore.setState({
    chatEffortByModel: { "antigravity:gemini-4-hydrogen": "xhigh" },
  });
  await mountPane("antigravity", "gemini-4-argon");

  expect(screen.queryByRole("combobox", { name: "Collaboration mode" })).toBeNull();
  const permissionChip = screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement;
  await waitFor(() => expect(permissionChip.disabled).toBe(false));
  expect(permissionChip.value).toBe("default");
  expect(Array.from(permissionChip.options).map((o) => o.value)).toEqual(["plan", "default", "acceptEdits", "auto", "bypassPermissions"]);
  act(() => {
    eventCallback({ type: "collaborationModes", modes: [{ mode: "default", name: "Default" }, { mode: "plan", name: "Plan" }], mode: "plan" });
    eventCallback({ type: "reset" });
  });
  expect(screen.queryByRole("combobox", { name: "Collaboration mode" })).toBeNull();
  const resetPermissionChip = screen.getByRole("combobox", { name: "Permission mode" }) as HTMLSelectElement;
  expect(resetPermissionChip.disabled).toBe(false);
  expect(resetPermissionChip.value).toBe("default");
  expect(Array.from(resetPermissionChip.options).map((o) => o.value)).toEqual(["plan", "default", "acceptEdits", "auto", "bypassPermissions"]);

  const effortChip = screen.getByRole("combobox", { name: "Thinking effort" }) as HTMLSelectElement;
  expect(effortChip.value).toBe("high");
  expect(Array.from(effortChip.options).map((o) => o.value)).toEqual(["", "low", "medium", "high"]);

  const modelChip = screen.getByRole("combobox", { name: "Model" }) as HTMLSelectElement;
  fireEvent.change(modelChip, { target: { value: "gemini-4-hydrogen" } });
  await act(async () => complete());
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_set_effort", { sessionId: "s", effort: "xhigh" }));
  expect(effortChip.value).toBe("xhigh");
  expect(Array.from(effortChip.options).map((o) => o.value)).toEqual(["", "low", "medium", "high", "xhigh"]);

  fireEvent.change(modelChip, { target: { value: "gemini-pro-orchestrator" } });
  await act(async () => complete());
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_set_effort", { sessionId: "s", effort: undefined }));
  expect(effortChip.value).toBe("");
  expect(Array.from(effortChip.options).map((o) => o.value)).toEqual([""]);
});

function mockReadiness(readiness: { installed: boolean; signedIn?: boolean | null }) {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_agent_readiness") return Promise.resolve(readiness) as Promise<never>;
    return previous(command, args);
  });
}

const sendButton = () => document.querySelector<HTMLButtonElement>(".sv-send")!;
const composer = () => document.querySelector<HTMLTextAreaElement>("textarea")!;

it("holds messages back with no way to dismiss the notice while the agent is not installed", async () => {
  mockReadiness({ installed: false });
  await mountPane("claude");
  await screen.findByText(/is not installed/);
  expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
  act(() => eventCallback({ type: "unsent", text: "Keep this", images: [] }));
  await waitFor(() => expect(composer().value).toBe("Keep this"));
  expect(sendButton().disabled).toBe(true);
  fireEvent.keyDown(composer(), { key: "Enter" });
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
});

it("asks for a sign-in when the conversation opens and lets go once it is confirmed", async () => {
  mockReadiness({ installed: true, signedIn: false });
  await mountPane("claude");
  await screen.findByRole("region", { name: "Claude account" });
  expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
  act(() => eventCallback({ type: "unsent", text: "Keep this", images: [] }));
  await waitFor(() => expect(composer().value).toBe("Keep this"));
  expect(sendButton().disabled).toBe(true);

  mockReadiness({ installed: true, signedIn: true });
  act(() => eventCallback({ type: "extras", extras: { auth: { status: "success" } } }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Claude account" })).toBeNull());
  await waitFor(() => expect(sendButton().disabled).toBe(false));
});

it("does not hold a message back when the sign-in cannot be told", async () => {
  mockReadiness({ installed: true, signedIn: null });
  await mountPane("claude");
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_agent_readiness")).toBe(true));
  act(() => eventCallback({ type: "unsent", text: "Send this", images: [] }));
  await waitFor(() => expect(sendButton().disabled).toBe(false));
  expect(screen.queryByRole("region", { name: "Claude account" })).toBeNull();
});

it("puts a refused message and its images back ahead of what is being typed", async () => {
  await mountPane("claude");
  fireEvent.change(composer(), { target: { value: "Later thought" } });
  act(() => eventCallback({ type: "unsent", text: "First message", images: [{ mimeType: "image/png", data: "AAAA" }] }));
  await waitFor(() => expect(composer().value).toBe("First message\n\nLater thought"));
  expect(document.querySelectorAll(".sv-attach-item").length).toBe(1);
});

it("drops a queued submission the backend returns after the handshake", async () => {
  await mountPane("claude");
  const images = [{ mimeType: "image/png", data: "AAAA" }];
  useOutbox.setState({ sessions: { s: [{ id: "msg-unsent", text: "First message", images, behavior: "queue", status: "queued" }] } });
  act(() => eventCallback({ type: "unsent", id: "msg-unsent", text: "First message", images }));
  await waitFor(() => expect(useOutbox.getState().sessions.s ?? []).toHaveLength(0));
  expect(composer().value).toBe("First message");
  expect(document.querySelectorAll(".sv-attach-item").length).toBe(1);
});

it("lists Antigravity background tasks in the Tasks chip without Stop or Move-to-background actions", async () => {
  snapshotOverrides = { running: false };
  await mountPane("antigravity", null);
  const tasks = screen.getByRole("button", { name: "Tasks" });
  expect(tasks.hasAttribute("disabled")).toBe(true);
  act(() => eventCallback({ type: "process", pid: 123, startedAt: 100 }));
  expect(tasks.hasAttribute("disabled")).toBe(false);
  act(() => eventCallback({ type: "turnStarted", startedAt: 100 }));
  act(() => eventCallback({ type: "extras", extras: { backgroundTasks: [
    { task_id: "task-1", task_type: "local_bash", description: "cargo check", can_stop: false },
  ] } }));
  expect(tasks.textContent).toContain("1");
  fireEvent.click(tasks);
  expect(screen.getByText("cargo check")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
  expect(screen.queryByText("Move the running work to the background")).toBeNull();
});

it("explains terminal-view rewind on legacy Antigravity servers lacking fork support and guides /rewind to terminal view", async () => {
  snapshotOverrides = {
    running: true,
    images: true,
    rewindScopes: [],
    rows: [{ kind: "user", id: "agy-u1", text: "Explain this change" }],
  };
  const { container } = await mountPane("antigravity", null);

  const rewindBtn = screen.getByRole("button", { name: "Rewind from here" }) as HTMLButtonElement;
  const editBtn = screen.getByRole("button", { name: "Edit" }) as HTMLButtonElement;
  expect(rewindBtn.disabled).toBe(false);
  expect(editBtn.disabled).toBe(false);
  expect(rewindBtn.title).toContain("/rewind");
  expect(editBtn.title).toContain("/rewind");

  fireEvent.click(rewindBtn);
  const dialog = screen.getByRole("dialog", { name: "Rewind in terminal view" });
  expect(dialog.textContent).toContain("/rewind");
  fireEvent.click(screen.getByRole("button", { name: "Switch to terminal view" }));
  expect(switchTo).toHaveBeenCalledWith("tui");
  expect(screen.queryByRole("dialog", { name: "Rewind in terminal view" })).toBeNull();

  // Completion lists /rewind and submitting it opens the composer-lane guide without calling chat_send.
  switchTo.mockReset();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "/rew", selectionStart: 4 } });
  expect(screen.getByRole("option", { name: /\/rewind/ })).toBeTruthy();

  fireEvent.change(input, { target: { value: "/rewind", selectionStart: 7 } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input.value).toBe("");
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  const guideCard = screen.getByRole("region", { name: "Rewind in terminal view" });
  expect(guideCard.textContent).toContain("/rewind");
  fireEvent.click(guideCard.querySelector("button.sv-allow")!);
  expect(switchTo).toHaveBeenCalledWith("tui");
  expect(screen.queryByRole("region", { name: "Rewind in terminal view" })).toBeNull();
});

it("shows the Antigravity /rewind guide on mobile for legacy servers without offering a terminal switch button", async () => {
  snapshotOverrides = { running: true, images: true, rewindScopes: [], rows: [] };
  const { container } = await mountPane("antigravity", null, true);
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "/rewind", selectionStart: 7 } });
  fireEvent.keyDown(input, { key: "Enter" });
  const guideCard = screen.getByRole("region", { name: "Rewind in terminal view" });
  expect(guideCard.textContent).toContain("/rewind");
  expect(screen.queryByRole("button", { name: "Switch to terminal view" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("region", { name: "Rewind in terminal view" })).toBeNull();
});

it("shows the standard inactive rewind tooltip on idle Antigravity sessions instead of claiming rewind is unsupported", async () => {
  snapshotOverrides = {
    running: false,
    rewindScopes: [],
    rows: [{ kind: "user", id: "agy-idle-u1", text: "Idle request" }],
  };
  await mountPane("antigravity", null);
  const rewindBtn = screen.getByRole("button", { name: "Rewind from here" }) as HTMLButtonElement;
  const editBtn = screen.getByRole("button", { name: "Edit" }) as HTMLButtonElement;
  expect(rewindBtn.disabled).toBe(true);
  expect(editBtn.disabled).toBe(true);
  expect(rewindBtn.title).toContain("process is not running");
  expect(rewindBtn.title).not.toContain("/rewind");
});

it("enables native conversation rewind and /rewind for Antigravity when capabilities include conversation scope", async () => {
  snapshotOverrides = {
    running: true,
    rewindScopes: [],
    rows: [
      { kind: "user", id: "agy-u1", text: "First prompt" },
      { kind: "assistant", id: "agy-a1", text: "First answer", streaming: false },
      { kind: "user", id: "agy-u2", text: "Second prompt" },
    ],
  };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) =>
    command === "chat_rewind"
      ? Promise.resolve({ prefillText: "Second prompt" }) as Promise<never>
      : previous(command, args),
  );
  const { container } = await mountPane("antigravity", null);

  // Handshake advertises per-turn fork support via `capabilities.rewindScopes`.
  act(() => {
    eventCallback({ type: "capabilities", images: true, rewindScopes: ["conversation"] });
  });

  // `/rewind` opens the native rewind menu on the latest user message instead of the terminal guide card.
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "/rewind", selectionStart: 7 } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.queryByRole("region", { name: "Rewind in terminal view" })).toBeNull();

  const option = await screen.findByRole("button", { name: "Rewind conversation" });
  fireEvent.click(option);
  fireEvent.click(screen.getByRole("button", { name: "Rewind" }));

  await waitFor(() =>
    expect(invoke).toHaveBeenCalledWith("chat_rewind", {
      sessionId: "s",
      rowId: "agy-u2",
      scope: "conversation",
    }),
  );
  await waitFor(() => expect(input.value).toBe("Second prompt"));
  expect(screen.getAllByText("Second prompt").every((el) => el.tagName === "TEXTAREA")).toBe(true);
  expect(screen.getByText("First prompt")).toBeTruthy();
});

it("applies the configured image size cap to pasted images in Antigravity conversations", async () => {
  useTermStore.setState({ chatImageMaxMb: 1 });
  const { container } = await mountPane("antigravity", null);
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  const first = new File([new Uint8Array(64)], "a.png", { type: "image/png" });
  const second = new File([new Uint8Array(64)], "b.png", { type: "image/png" });
  const overOneMb = new File([new Uint8Array(16)], "huge.png", { type: "image/png" });
  Object.defineProperty(overOneMb, "size", { value: 1024 * 1024 + 1 });
  fireEvent.paste(input, { clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => first }] } });
  fireEvent.paste(input, { clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => second }] } });
  await waitFor(() => expect(container.querySelectorAll(".sv-attach-thumb")).toHaveLength(2));
  fireEvent.paste(input, { clipboardData: { items: [{ kind: "file", type: "image/png", getAsFile: () => overOneMb }] } });
  await waitFor(() => expect(screen.getByText("huge.png exceeds 1 MB and was not attached")).toBeTruthy());
});

it("refreshes Antigravity model catalogue on models-changed events and when revealing a hidden tab", async () => {
  const listeners = new Map<string, Set<() => void>>();
  vi.mocked(listen).mockImplementation((name, callback) => {
    let set = listeners.get(name);
    if (!set) {
      set = new Set();
      listeners.set(name, set);
    }
    const fn = callback as () => void;
    set.add(fn);
    return Promise.resolve(() => { set?.delete(fn); });
  });
  let phase = 0;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_models") {
      return Promise.resolve(
        phase === 0
          ? [{ id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", description: "", effortLevels: ["high"] }]
          : [
              { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", description: "", effortLevels: ["high"] },
              { id: "gemini-4-neon", label: "Gemini 4 Neon", description: "", effortLevels: ["low", "medium", "high", "xhigh"] },
            ],
      ) as Promise<never>;
    }
    return previous(command, args);
  });
  snapshotOverrides = { running: false, rows: [], model: "gemini-4-hydrogen" };
  useTermStore.setState({ chatModelByKind: { antigravity: "gemini-4-hydrogen" } });

  const view = render(
    <ChatPane session={{ id: "s", projectId: "p", name: "Antigravity", kind: "antigravity", engine: "chat", collapsed: false, sortOrder: 0, createdAt: 0 }}
      area={{}} hidden={true} focused={false} multi={false} onActivate={() => {}} onSplit={() => {}} onClose={() => {}} />,
  );
  await waitFor(() => expect(screen.queryByRole("option", { name: "Gemini 4 Neon" })).toBeNull());
  const callsAfterMount = vi.mocked(invoke).mock.calls.filter(([c]) => c === "chat_models").length;

  // Revealing the hidden Antigravity tab triggers a fresh model lookup.
  phase = 1;
  view.rerender(
    <ChatPane session={{ id: "s", projectId: "p", name: "Antigravity", kind: "antigravity", engine: "chat", collapsed: false, sortOrder: 0, createdAt: 0 }}
      area={{}} hidden={false} focused={true} multi={false} onActivate={() => {}} onSplit={() => {}} onClose={() => {}} />,
  );
  await waitFor(() => expect(screen.getByRole("option", { name: "Gemini 4 Neon" })).toBeTruthy());
  expect(vi.mocked(invoke).mock.calls.filter(([c]) => c === "chat_models").length).toBeGreaterThan(callsAfterMount);

  // Global background updates also refresh the open Antigravity session immediately.
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_models") {
      return Promise.resolve([
        { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", description: "", effortLevels: ["high"] },
        { id: "gemini-4-neon", label: "Gemini 4 Neon", description: "", effortLevels: ["low", "medium", "high", "xhigh"] },
        { id: "gemini-5-alpha", label: "Gemini 5 Alpha", description: "", effortLevels: ["high"] },
      ]) as Promise<never>;
    }
    return previous(command, args);
  });
  await act(async () => {
    listeners.get("antigravity://models-changed")?.forEach((cb) => cb());
  });
  await waitFor(() => expect(screen.getByRole("option", { name: "Gemini 5 Alpha" })).toBeTruthy());
});

it("refreshes open Claude model catalogue when a background website sync completes", async () => {
  const listeners = new Map<string, Set<(payload?: unknown) => void>>();
  vi.mocked(listen).mockImplementation((name, callback) => {
    let set = listeners.get(name);
    if (!set) {
      set = new Set();
      listeners.set(name, set);
    }
    const fn = callback as (payload?: unknown) => void;
    set.add(fn);
    return Promise.resolve(() => { set?.delete(fn); });
  });
  let synced = false;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_models") {
      return Promise.resolve(
        synced
          ? [
              { id: "claude-opus-5-6", label: "Opus 5.6", description: "Opus 5.6 · Latest release", effortLevels: ["low", "medium", "high", "xhigh", "max"] },
              { id: "claude-opus-5-5", label: "Opus 5.5", description: "Opus 5.5 · Previous release", effortLevels: ["low", "medium", "high", "xhigh", "max"] },
            ]
          : [
              { id: "claude-opus-5-5", label: "Opus 5.5", description: "Opus 5.5 · Latest release", effortLevels: ["low", "medium", "high", "xhigh", "max"] },
            ],
      ) as Promise<never>;
    }
    return previous(command, args);
  });
  snapshotOverrides = { running: false, rows: [], model: "claude-opus-5-5" };

  render(
    <ChatPane session={{ id: "s", projectId: "p", name: "Claude", kind: "claude", engine: "chat", collapsed: false, sortOrder: 0, createdAt: 0 }}
      area={{}} hidden={false} focused={true} multi={false} onActivate={() => {}} onSplit={() => {}} onClose={() => {}} />,
  );
  await waitFor(() => expect(screen.getByRole("option", { name: "Opus 5.5" })).toBeTruthy());
  expect(screen.queryByRole("option", { name: "Opus 5.6" })).toBeNull();
  const callsBeforeSync = vi.mocked(invoke).mock.calls.filter(([c]) => c === "chat_models").length;

  await act(async () => {
    listeners.get("model-catalog://changed")?.forEach((cb) => cb({ refreshing: true, revision: 3 }));
  });
  expect(vi.mocked(invoke).mock.calls.filter(([c]) => c === "chat_models").length).toBe(callsBeforeSync);

  synced = true;
  await act(async () => {
    listeners.get("model-catalog://changed")?.forEach((cb) => cb({ refreshing: false, revision: 5 }));
  });
  await waitFor(() => expect(screen.getByRole("option", { name: "Opus 5.6" })).toBeTruthy());
});

it("shows a clean localized error without ANSI codes or duplication when Codex fails to resume an active-writer thread", async () => {
  snapshotOverrides = { running: false, rows: [] };
  const { container } = await mountPane("codex");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Check collector status" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_start", expect.anything()));
  act(() => {
    eventCallback({ type: "process", pid: 1234, startedAt: 1 });
    eventCallback({ type: "error", message: "codex_thread_active_writer:01a1d769-830a-75a1-a110-67e01b00387e" });
    eventCallback({
      type: "exited",
      code: -1,
      stderr: "\x1b[2m2026-11-22T06:13:11Z\x1b[0m \x1b[31mERROR\x1b[0m codex_core::session: thread-store conflict: thread 01a1d769-830a-75a1-a110-67e01b00387e already has an active writer\n",
      released: false,
    });
  });
  const localized = "Another Codex process is currently using this conversation. Close the other terminal tab or Codex instance holding it, or wait a moment, then try again.";
  await waitFor(() => expect(screen.getAllByText(localized)).toHaveLength(1));
  expect(container.textContent).not.toContain("\x1b[");
  expect(container.textContent).not.toContain("thread-store conflict");
  expect(container.textContent).not.toContain("Error: Another Codex");
});

it("accepts the submitted user row immediately when sending from a parked v2 history window", async () => {
  snapshotOverrides = {
    protocolVersion: 2,
    historyGeneration: "generation",
    coverage: "complete",
    hasMore: true,
    hasNewer: true,
    rows: [{ kind: "user", id: "parked", text: "Older parked message" }],
  };
  let releaseTailSnapshot!: (snapshot: ChatSnapshot) => void;
  const previous = vi.mocked(invoke).getMockImplementation()!;
  let snapshotCount = 0;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_snapshot") {
      snapshotCount += 1;
      if (snapshotCount > 1) {
        return new Promise<ChatSnapshot>((resolve) => { releaseTailSnapshot = resolve; }) as Promise<never>;
      }
    }
    return previous(command, args);
  });
  const { container } = await mountPane();
  await screen.findByText("Load newer messages");
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  fireEvent.change(input, { target: { value: "Follow-up from history" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.anything()));
  const messageId = vi.mocked(invoke).mock.calls.find(([command]) => command === "chat_send")![1]!.messageId as string;

  // Even before the tail snapshot resolves, the live confirmation row and reply are accepted and clear Sent.
  act(() => {
    eventCallback({
      type: "rows",
      epoch: 1,
      revision: 2,
      rows: [
        { kind: "user", id: messageId, text: "Follow-up from history", at: 1_700_000_000_000 },
        { kind: "assistant", id: "a-live", text: "Live answer", streaming: false },
      ],
    });
  });
  await screen.findByText("Live answer");
  expect(screen.queryByText("Sent")).toBeNull();
  await act(async () => {
    releaseTailSnapshot?.({
      submissionReceipts: true,
      running: true,
      model: "old-model",
      mode: "default",
      rows: [
        { kind: "user", id: messageId, text: "Follow-up from history", at: 1_700_000_000_000 },
        { kind: "assistant", id: "a-live", text: "Live answer", streaming: false },
      ],
      queue: [],
      permissions: [],
      commands: [],
      configKeys: [],
    });
  });
});

it("reconciles a Sent submission via snapshot when its live row event was missed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    let sentMessageId: string | null = null;
    const previous = vi.mocked(invoke).getMockImplementation()!;
    vi.mocked(invoke).mockImplementation((command, args) => {
      if (command === "chat_send") {
        sentMessageId = (args as { messageId: string }).messageId;
        return Promise.resolve("sent") as Promise<never>;
      }
      if (command === "chat_snapshot" && sentMessageId) {
        return Promise.resolve({
          submissionReceipts: true,
          running: true,
          startedAt: 1,
          rowsRevision: 5,
          model: "old-model",
          mode: "default",
          rows: [
            { kind: "user", id: sentMessageId, text: "Missed live frame", at: 1_700_000_000_000 },
            { kind: "assistant", id: "a-1", text: "Assistant reply", streaming: false },
          ],
          queue: [],
          permissions: [],
          commands: [],
          configKeys: [],
        }) as Promise<never>;
      }
      return previous(command, args);
    });
    const { container } = await mountPane();
    const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
    fireEvent.change(input, { target: { value: "Missed live frame" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(screen.getByText("Sent")).toBeTruthy());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });
    await waitFor(() => expect(screen.queryByText("Sent")).toBeNull());
    await screen.findByText("Assistant reply");
    const bodies = [...container.querySelectorAll(".sv-msg-body")].map(el => el.textContent?.trim());
    expect(bodies).toEqual(["Missed live frame", "Assistant reply"]);
  } finally {
    vi.useRealTimers();
  }
});

it("folds completed history by default and respects the pane controls", async () => {
  snapshotOverrides = {
    running: false,
    rows: [
      { kind: "assistant", id: "history-step", text: "Reading history", streaming: false },
      { kind: "assistant", id: "history-answer", text: "History summary", streaming: false },
    ],
  };
  useTermStore.setState({ collapseAgentSteps: true });
  try {
    await mountPane("codex");
    await screen.findByText("History summary");
    expect(screen.queryByText("Reading history")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show all steps" }));
    await screen.findByText("Reading history");
    expect(useTermStore.getState().collapseAgentSteps).toBe(true);
  } finally {
    useTermStore.setState({ collapseAgentSteps: false });
  }
});

it("hides live steps until expanded and reveals the final answer on completion", async () => {
  snapshotOverrides = {
    running: true,
    turnStartedAt: Date.now(),
    rows: [
      { kind: "assistant", id: "interim", text: "Checking files", streaming: false },
      { kind: "assistant", id: "answer", text: "Files checked", streaming: false },
    ],
  };
  useTermStore.setState({ collapseAgentSteps: true });
  try {
    await mountPane("codex");
    await screen.findByText(/Show 2 steps/);
    expect(screen.queryByText("Checking files")).toBeNull();
    expect(screen.queryByText("Files checked")).toBeNull();
    fireEvent.click(screen.getByText(/Show 2 steps/));
    await screen.findByText("Checking files");
    fireEvent.click(screen.getByText("Hide steps"));
    act(() => eventCallback({ type: "turnCompleted" }));
    await screen.findByText(/Show 1 step/);
    expect(screen.queryByText("Checking files")).toBeNull();
    expect(screen.getByText("Files checked")).toBeTruthy();
    fireEvent.click(screen.getByText(/Show 1 step/));
    await screen.findByText("Checking files");
  } finally {
    useTermStore.setState({ collapseAgentSteps: false });
  }
});

it("steps past a 300-step collapsed Antigravity turn in one Load earlier click without slicing the turn or showing Load newer", async () => {
  const allRows: ChatRow[] = [
    { kind: "user", id: "u-0", text: "Earlier user prompt", at: 1_700_000_000_000 },
    ...Array.from({ length: 300 }, (_, index): ChatRow => ({
      kind: "tool",
      id: `step-${index}`,
      name: "Read",
      input: { file_path: `/tmp/f-${index}.ts` },
      status: "completed",
      isError: false,
    })),
    { kind: "assistant", id: "a-final", text: "Final Antigravity summary", streaming: false, at: 1_700_000_300_000 },
  ];
  const positions = Object.fromEntries(allRows.map((row, index) => [row.id, index]));
  const slicePage = (start: number, end: number) => ({
    protocolVersion: 2 as const,
    historyGeneration: "generation",
    coverage: "complete" as const,
    rows: allRows.slice(start, end),
    positions: Object.fromEntries(allRows.slice(start, end).map((row) => [row.id, positions[row.id]])),
    hasMore: start > 0,
    hasNewer: end < allRows.length,
  });
  snapshotOverrides = { ...slicePage(allRows.length - 60, allRows.length) };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    const before = (args?.window as { before?: string } | undefined)?.before;
    if (command === "chat_snapshot" && before) {
      const idx = allRows.findIndex((row) => row.id === before);
      const start = Math.max(0, idx - 60);
      return Promise.resolve({
        ...snapshotOverrides,
        pageKind: "history",
        ...slicePage(start, idx),
      }) as Promise<never>;
    }
    return previous(command, args);
  });

  const { container } = await mountPane("antigravity");
  await screen.findByText("Final Antigravity summary");

  // Collapse all turns, matching the user's collapsed view where 60 raw rows become 1 visible entry.
  fireEvent.click(screen.getByRole("button", { name: "Hide all steps" }));
  await screen.findByText(/Show 59 steps/);

  // One click on Load earlier messages steps across all hidden interim pages until the user prompt appears.
  fireEvent.click(container.querySelector(".sv-history-more")!);
  await screen.findByText("Earlier user prompt");
  await screen.findByText(/Show 300 steps/);
  expect(cachedChat("s")?.rows).toHaveLength(allRows.length);
  expect(cachedChat("s")?.hasNewer).toBe(false);
  expect(screen.queryByText("Load newer messages")).toBeNull();
  // Loading earlier history explicitly unpins the view so the back-to-end button becomes available.
  expect(container.querySelector(".sv-to-end")).toBeTruthy();
});

it("shows the back-to-end button immediately when mounted on a parked v2 window with hasNewer", async () => {
  snapshotOverrides = {
    protocolVersion: 2,
    historyGeneration: "generation",
    coverage: "complete",
    hasMore: true,
    hasNewer: true,
    rows: [{ kind: "user", id: "parked", text: "Parked in history" }],
  };
  const { container } = await mountPane("antigravity");
  await screen.findByText("Parked in history");
  expect(container.querySelector(".sv-to-end")).toBeTruthy();
});

it("auto-fills earlier messages when collapsed content is shorter than the viewport", async () => {
  snapshotOverrides = {
    protocolVersion: 2,
    historyGeneration: "generation",
    coverage: "complete",
    hasMore: true,
    hasNewer: false,
    positions: { recent: 10 },
    rows: [{ kind: "user", id: "recent", text: "Recent short message" }],
  };
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    const before = (args?.window as { before?: string } | undefined)?.before;
    if (command === "chat_snapshot" && before === "recent") {
      return Promise.resolve({
        ...snapshotOverrides,
        pageKind: "history",
        hasMore: false,
        hasNewer: false,
        positions: { older: 0 },
        rows: [{ kind: "user", id: "older", text: "Auto-filled earlier message" }],
      }) as Promise<never>;
    }
    return previous(command, args);
  });

  const { container } = await mountPane("antigravity");
  const scroll = container.querySelector<HTMLDivElement>(".sv-scroll")!;
  Object.defineProperties(scroll, {
    clientHeight: { configurable: true, get: () => 800 },
    scrollHeight: { configurable: true, get: () => 220 },
  });

  // Trigger a fold toggle so the viewport-fill effect evaluates with the short layout geometry.
  act(() => {
    eventCallback({
      type: "rows",
      epoch: 1,
      revision: 2,
      positions: { t1: 11, a1: 12 },
      rows: [
        { kind: "tool", id: "t1", name: "Read", input: { file_path: "/tmp/a" }, status: "completed", isError: false },
        { kind: "assistant", id: "a1", text: "Short answer", streaming: false },
      ],
    });
  });
  await screen.findByText("Auto-filled earlier message");
  expect(screen.queryByText("Load earlier messages")).toBeNull();
});

it("renders history_protocol_unsupported cleanly without internal code prefixes on Antigravity sessions", async () => {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) =>
    command === "chat_snapshot"
      ? (Promise.reject(new Error("history_protocol_unsupported: Update the server to read conversation history safely.")) as Promise<never>)
      : previous(command, args));
  const { container } = await mountPane("antigravity", null);
  await screen.findByText("Update the server to read conversation history safely.");
  expect(container.textContent).not.toContain("history_protocol_unsupported");
  expect(container.textContent).not.toContain("Error: Update the server");
});

it("defers chat_snapshot, chat_models, translation_session, and agent_permission_catalog while a pane is hidden and syncs immediately when shown", async () => {
  const session = {
    id: "hidden-antigravity",
    projectId: "p",
    name: "Antigravity",
    kind: "antigravity" as const,
    engine: "chat" as const,
    collapsed: false,
    sortOrder: 0,
    createdAt: 0,
  };
  const props = {
    session,
    area: {},
    focused: false,
    multi: false,
    onActivate: vi.fn(),
    onSplit: vi.fn(),
    onClose: vi.fn(),
  };
  const view = render(<ChatPane {...props} hidden={true} />);
  await Promise.resolve();
  await Promise.resolve();
  const deferredCommands = [
    "chat_snapshot",
    "chat_models",
    "translation_session",
    "agent_permission_catalog",
    "assist_pending",
    "chat_attach",
  ];
  expect(vi.mocked(invoke).mock.calls.filter(([cmd]) => deferredCommands.includes(cmd))).toEqual([]);

  view.rerender(<ChatPane {...props} hidden={false} focused={true} />);
  await waitFor(() => {
    const called = new Set(vi.mocked(invoke).mock.calls.map(([cmd]) => cmd));
    for (const cmd of deferredCommands) expect(called.has(cmd)).toBe(true);
  });
});

it("renders byte-level indexing progress when chat_snapshot reports partial coverage", async () => {
  const previous = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "chat_snapshot") {
      return Promise.resolve({
        protocolVersion: 2,
        historyGeneration: "g1",
        coverage: "partial",
        indexing: true,
        indexedBytes: 42 * 1024 * 1024,
        sourceBytes: 100 * 1024 * 1024,
        running: false,
        rows: [],
        queue: [],
        permissions: [],
        commands: [],
        configKeys: [],
      }) as Promise<never>;
    }
    return previous(command, args);
  });
  await mountPane("antigravity", null);
  const bar = await screen.findByRole("progressbar");
  expect(bar.getAttribute("aria-valuenow")).toBe("42");
  expect(screen.getByText(/42% · 42 MB \/ 100 MB/)).toBeTruthy();
});

function toggleMarkdown(container: HTMLElement) {
  fireEvent.click(container.querySelector<HTMLButtonElement>(".sv-markdown-button")!);
}

it("shares the desktop composer mode across mounted panes and keeps mobile on its native input", async () => {
  const first = await mountPane();
  const second = await mountPane("codex", null);
  const mobile = await mountPane("claude", null, true);
  expect(first.container.querySelector(".sv-box textarea")).toBeTruthy();
  const button = first.container.querySelector<HTMLButtonElement>('[data-chip="markdown"] .sv-markdown-button')!;
  expect(button.getAttribute("aria-pressed")).toBe("false");
  expect(first.container.querySelector(".sv-controls-actions .sv-markdown-button")).toBeNull();
  expect(mobile.container.querySelector(".sv-markdown-button")).toBeNull();
  toggleMarkdown(first.container);
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(first.container.querySelector(".cm-content")).toBeTruthy();
  expect(second.container.querySelector(".cm-content")).toBeTruthy();
  const mobileInput = mobile.container.querySelector("textarea")!;
  expect(mobileInput).toBeTruthy();
  fireEvent.contextMenu(mobileInput);
  expect(screen.queryByRole("menuitemcheckbox", { name: "Markdown" })).toBeNull();
});

it("switches to Markdown without changing the prompt and sends its original source", async () => {
  const { container } = await mountPane();
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  const prompt = "# Heading\nUse **bold**, *italic* and `code`.\n```js\nconst n = 1;\n```";
  fireEvent.change(input, { target: { value: prompt, selectionStart: 5, selectionEnd: 5 } });
  toggleMarkdown(container);
  const editorDOM = container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!;
  const editor = EditorView.findFromDOM(editorDOM)!;
  expect(editor.state.doc.toString()).toBe(prompt);
  expect(editor.state.selection.main.from).toBe(5);
  expect(editorDOM.querySelectorAll(".cm-line span").length).toBeGreaterThan(0);
  act(() => editor.dispatch({ changes: { from: prompt.length, insert: "\nEnd" }, selection: { anchor: prompt.length + 4 } }));
  fireEvent.keyDown(editor.contentDOM, { key: "Enter" });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: prompt + "\nEnd" })));
});

it("can return to the native text field with the edited Markdown intact", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  act(() => editor.dispatch({ changes: { from: 0, insert: "`hello`" }, selection: { anchor: 7 } }));
  toggleMarkdown(container);
  const input = container.querySelector<HTMLTextAreaElement>(".sv-box textarea")!;
  expect(input.value).toBe("`hello`");
  await waitFor(() => expect(input.selectionStart).toBe(7));
});

it.each([["claude", "/vsp", "/vspawn "], ["codex", "**Use** $vsp", "**Use** $vspawn "]] as const)("completes skills in Markdown mode for %s", async (kind, prompt, native) => {
  snapshotOverrides = { running: false, commands: [] };
  const fallback = vi.mocked(invoke).getMockImplementation()!;
  vi.mocked(invoke).mockImplementation((command, args) => command === "chat_commands"
    ? Promise.resolve([{ name: "vspawn", description: "Create a child session", invocation: kind === "codex" ? "$" : "/" }]) as Promise<never>
    : fallback(command, args));
  const { container } = await mountPane(kind);
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  act(() => editor.dispatch({ changes: { from: 0, insert: prompt }, selection: { anchor: prompt.length } }));
  await screen.findByRole("option", { name: /vspawn/ });
  fireEvent.keyDown(editor.contentDOM, { key: "Tab" });
  expect(editor.state.doc.toString()).toBe(native);
  expect(editor.state.selection.main.from).toBe(editor.state.doc.length);
  fireEvent.keyDown(editor.contentDOM, { key: "Shift", shiftKey: true });
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expect(editor.state.doc.toString()).toBe(native + "\n");
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
});

it("renders Markdown as formatted text with no visible syntax delimiters", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  const source = "# Heading\n\n**Bold**, *italic* and `literal **code**`\n\n- First\n- Second\n\n1. One\n2. Two\n\n> Quote\n\n```js\nconst n = 1;\n```";
  act(() => editor.dispatch({ changes: { from: 0, insert: source }, selection: { anchor: source.length } }));
  const content = editor.contentDOM.cloneNode(true) as HTMLElement;
  expect(Array.from(content.querySelectorAll(".sv-md-delimiter"), node => node.textContent)).toContain("**");
  content.querySelectorAll(".sv-md-delimiter").forEach(node => node.remove());
  expect(content.querySelector(".sv-md-heading-1")?.textContent).toBe("Heading");
  expect(content.querySelector(".sv-md-inline-code")?.textContent).toBe("literal **code**");
  expect(content.querySelectorAll(".sv-md-list-marker")).toHaveLength(4);
  expect(content.querySelector(".sv-md-list-marker")?.closest(".cm-line")?.textContent).toBe("• First");
  expect(content.querySelectorAll(".sv-md-code-line")).toHaveLength(3);
  expect(content.querySelector(".sv-md-code-first")?.textContent).toBe("const n = 1;");
  expect(content.querySelector(".sv-md-code-last")?.textContent).toBe("const n = 1;");
  expect(content.querySelectorAll(".sv-md-code-boundary")).toHaveLength(2);
  expect(content.textContent).not.toContain("**Bold**");
  expect(content.textContent).not.toContain("*italic*");
  expect(content.textContent).not.toContain("```");
  expect(editor.state.doc.toString()).toBe(source);
});

it.each(["- 項目", "> 引用", "```\n한글\n```"])("sends Markdown with Enter after IME confirmation: %s", async prompt => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".cm-editor")!)!;
  act(() => editor.dispatch({ changes: { from: 0, insert: prompt }, selection: { anchor: 3 } }));
  for (const imeKey of [{ key: "Enter", keyCode: 229 }, { key: "Enter", isComposing: true }, { key: "Backspace", isComposing: true }]) {
    expect(fireEvent.keyDown(editor.contentDOM, imeKey)).toBe(true);
    expect(editor.state.doc.toString()).toBe(prompt);
  }
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
  fireEvent.keyDown(editor.contentDOM, { key: "Enter" });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: prompt })));
});

it.each([["- First", "- "], ["1. First", "2. "], ["> First", "> "]] as const)("continues Markdown lists and quotes on Shift+Enter: %s", async (first, marker) => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  act(() => editor.dispatch({ changes: { from: 0, insert: first }, selection: { anchor: first.length } }));
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expect(editor.state.doc.toString()).toBe(first + "\n" + marker);
  expect(editor.state.selection.main.head).toBe(editor.state.doc.length);
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
});

it("continues and exits a list, then submits the original Markdown with Enter", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  act(() => editor.dispatch({ changes: { from: 0, insert: "- First" }, selection: { anchor: 7 } }));
  fireEvent.keyDown(editor.contentDOM, { key: "Shift", shiftKey: true });
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expect(editor.state.doc.toString()).toBe("- First\n- ");
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expect(editor.state.doc.toString()).toBe("- First\n");
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
  fireEvent.keyDown(editor.contentDOM, { key: "Enter" });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: "- First" })));
});

it("opens a fenced code block, edits multiple lines and returns to normal text", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  act(() => editor.dispatch({ changes: { from: 0, insert: "```js" }, selection: { anchor: 5 } }));
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expect(editor.state.doc.toString()).toBe("```js\n\n```\n");
  expect(editor.state.selection.main.head).toBe(6);
  act(() => editor.dispatch(editor.state.replaceSelection("let n = 1;")));
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expect(editor.state.doc.toString()).toBe("```js\nlet n = 1;\n\n```\n");
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
  fireEvent.keyDown(editor.contentDOM, { key: "ArrowDown" });
  expect(editor.state.doc.toString()).toBe("```js\nlet n = 1;\n\n```\n");
  expect(editor.state.selection.main.head).toBe(editor.state.doc.length);
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
});

it("keeps multiline link destinations editable without removing line breaks", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  const source = "[label](\nhttps://example.com\n)\n\n**Bold**";
  act(() => editor.dispatch({ changes: { from: 0, insert: source }, selection: { anchor: source.length } }));
  expect(editor.state.doc.toString()).toBe(source);
  expect(editor.contentDOM.textContent).toContain("https://example.com");
  expect(Array.from(editor.contentDOM.querySelectorAll(".sv-md-delimiter"), node => node.textContent)).toEqual(["**", "**"]);
});

it.each([
  { source: "**Bold** text", start: 0, end: 8, expected: " text" },
  { source: "before\n```\nasdasd\n```\nafter", start: 3, end: 13, expected: "befdasd\nafter" },
])("cuts original Markdown source through the context menu: $source", async ({ source, start, end, expected }) => {
  const writeText = vi.spyOn(platform.clipboard, "writeText").mockResolvedValue();
  try {
    const { container } = await mountPane();
    toggleMarkdown(container);
    const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
    act(() => editor.dispatch({ changes: { from: 0, insert: source }, selection: { anchor: start, head: end } }));
    fireEvent.contextMenu(editor.contentDOM);
    fireEvent.click(screen.getByRole("menuitem", { name: "Cut" }));
    await waitFor(() => expect(editor.state.doc.toString()).toBe(expected));
    expect(writeText).toHaveBeenCalledWith(source.slice(start, end), { reportFailure: true });
    toggleMarkdown(container);
    expect(container.querySelector<HTMLTextAreaElement>(".sv-box textarea")?.value).toBe(expected);
  } finally {
    writeText.mockRestore();
  }
});

it("focuses the empty Markdown box on click and restores the empty state after deletion", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const host = container.querySelector<HTMLElement>(".sv-markdown-composer")!;
  const editor = EditorView.findFromDOM(host.querySelector<HTMLElement>(".cm-editor")!)!;
  const expectEmpty = () => {
    expect(editor.state.doc.length).toBe(0);
    expect(editor.state.selection.main.head).toBe(0);
    expect(host.dataset.empty).toBe("true");
    expect(host.dataset.placeholder).toBeTruthy();
    expect(editor.contentDOM.getAttribute("aria-placeholder")).toBe(host.dataset.placeholder);
    expect(editor.contentDOM.querySelector(".cm-placeholder")).toBeNull();
    expect(editor.hasFocus).toBe(true);
  };
  act(() => editor.contentDOM.blur());
  expect(editor.hasFocus).toBe(false);
  fireEvent.click(host);
  expectEmpty();

  act(() => editor.contentDOM.blur());
  fireEvent.click(editor.contentDOM);
  expectEmpty();

  act(() => editor.dispatch(editor.state.replaceSelection("x")));
  expect(host.dataset.empty).toBeUndefined();
  fireEvent.keyDown(editor.contentDOM, { key: "Backspace" });
  expectEmpty();

  act(() => editor.dispatch(editor.state.replaceSelection("text")));
  act(() => editor.dispatch({ selection: { anchor: 0, head: editor.state.doc.length } }));
  fireEvent.keyDown(editor.contentDOM, { key: "Backspace" });
  expectEmpty();
});

it("keeps a caret on the selected blank line after Shift+Enter and deletion", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const host = container.querySelector<HTMLElement>(".sv-markdown-composer")!;
  const editor = EditorView.findFromDOM(host.querySelector<HTMLElement>(".cm-editor")!)!;
  const activeLine = () => editor.contentDOM.querySelectorAll(".cm-line")[editor.state.doc.lineAt(editor.state.selection.main.head).number - 1];
  const expectBlank = (text: string, lineIndex: number) => {
    expect(editor.state.doc.toString()).toBe(text);
    expect(editor.state.doc.lineAt(editor.state.selection.main.head).number).toBe(lineIndex + 1);
    expect(activeLine().textContent).toBe("");
  };
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expectBlank("\n", 1);
  act(() => editor.dispatch(editor.state.replaceSelection("abc")));
  expect(activeLine().textContent).toBe("abc");
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expectBlank("\nabc\n", 2);
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", shiftKey: true });
  expectBlank("\nabc\n\n", 3);
  act(() => editor.dispatch(editor.state.replaceSelection("x")));
  expect(activeLine().textContent).toBe("x");
  fireEvent.keyDown(editor.contentDOM, { key: "Backspace" });
  expectBlank("\nabc\n\n", 3);
  act(() => editor.dispatch({ selection: { anchor: 0 } }));
  expectBlank("\nabc\n\n", 0);
  act(() => editor.dispatch({ selection: { anchor: 0, head: editor.state.doc.length } }));
  expect(editor.dom.querySelector(".cm-cursorLayer")).toBeNull();
  expect(editor.dom.querySelector(".cm-selectionBackground")).toBeNull();
  expect(vi.mocked(invoke).mock.calls.some(([name]) => name === "chat_send")).toBe(false);
});

it("does not render the Markdown chip unless enabled in the toolbar preferences", async () => {
  useTermStore.setState({ composerInlineChips: DEFAULT_COMPOSER_INLINE_CHIPS, markdownComposer: true });
  const { container } = await mountPane();
  expect(container.querySelector(".sv-markdown-button")).toBeNull();
  expect(container.querySelector(".sv-markdown-composer")).toBeTruthy();
});

it("uses native predictions in the Markdown composer without inserting them until accepted", async () => {
  useTermStore.setState({ markdownComposer: true });
  const { container } = await mountPane();
  const host = container.querySelector<HTMLElement>(".sv-markdown-composer")!;
  const editor = EditorView.findFromDOM(host.querySelector<HTMLElement>(".cm-editor")!)!;
  act(() => eventCallback({ type: "promptSuggestion", text: "Write the tests" }));
  expect(host.dataset.placeholder).toBe("Write the tests");
  expect(host.title).toBe("Tab to insert");
  expect(editor.state.doc.toString()).toBe("");
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", keyCode: 13 });
  expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_send")).toBe(false);
  expect(host.dataset.placeholder).toBe("Write the tests");
  act(() => editor.dispatch(editor.state.replaceSelection("x")));
  expect(host.dataset.placeholder).toBeUndefined();
  act(() => editor.dispatch({ changes: { from: 0, to: editor.state.doc.length } }));
  expect(host.dataset.placeholder).toBe("Write the tests");
  fireEvent.keyDown(editor.contentDOM, { key: "Escape" });
  expect(host.dataset.placeholder).toBe("Write the tests");
  fireEvent.keyDown(editor.contentDOM, { key: "Tab" });
  expect(editor.state.doc.toString()).toBe("Write the tests");
  expect(host.title).toBe("");
  expect(editor.state.selection.main.head).toBe("Write the tests".length);
  act(() => editor.dispatch({ changes: { from: 0, to: editor.state.doc.length } }));
  expect(host.dataset.placeholder).toBe("Write the tests");
  fireEvent.keyDown(editor.contentDOM, { key: "Tab" });
  expect(editor.state.doc.toString()).toBe("Write the tests");
  fireEvent.keyDown(editor.contentDOM, { key: "Enter", keyCode: 13 });
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("chat_send", expect.objectContaining({ text: "Write the tests" })));
});

it("does not send on the WebKitGTK Enter replay after IME confirmation", async () => {
  const { container } = await mountPane();
  toggleMarkdown(container);
  const editor = EditorView.findFromDOM(container.querySelector<HTMLElement>(".sv-markdown-composer .cm-editor")!)!;
  act(() => editor.dispatch(editor.state.replaceSelection("- item한")));
  const sends = () => vi.mocked(invoke).mock.calls.filter(([name]) => name === "chat_send");
  const press = (key: string, keyCode: number, timeStamp: number) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    Object.defineProperty(event, "keyCode", { value: keyCode });
    Object.defineProperty(event, "timeStamp", { value: timeStamp });
    return fireEvent(editor.contentDOM, event);
  };
  expect(press("Unidentified", 229, 100)).toBe(true);
  expect(press("Enter", 13, 101)).toBe(false);
  expect(editor.state.doc.toString()).toBe("- item한");
  expect(sends()).toHaveLength(0);
  fireEvent.keyUp(editor.contentDOM, { key: "Enter" });
  press("Enter", 13, 150);
  await waitFor(() => expect(sends()).toHaveLength(1));
});

it("streams incremental rowDelta events, pauses live chat listeners while hidden, and catches up on reveal", async () => {
  let activeChatListeners = 0;
  const chatListeners = new Set<(event: ChatEvent) => void>();
  vi.mocked(listen).mockImplementation((name, callback) => {
    const listener = callback as (event: ChatEvent) => void;
    if (name === "chat://event/s") {
      activeChatListeners++;
      chatListeners.add(listener);
    }
    let stopped = false;
    return Promise.resolve(() => {
      if (!stopped && name === "chat://event/s") {
        stopped = true;
        activeChatListeners--;
        chatListeners.delete(listener);
      }
    });
  });

  snapshotOverrides = {
    startedAt: 100,
    rowsRevision: 1,
    rows: [{ kind: "assistant", id: "a1", text: "Hello", streaming: true }],
  };
  const session = {
    id: "s",
    projectId: "p",
    name: "Claude",
    kind: "claude" as const,
    engine: "chat" as const,
    collapsed: false,
    sortOrder: 0,
    createdAt: 0,
  };
  const props = {
    session,
    area: {},
    focused: true,
    multi: false,
    onActivate: vi.fn(),
    onSplit: vi.fn(),
    onClose: vi.fn(),
  };

  const view = render(<ChatPane {...props} hidden={false} />);
  await screen.findByText("Hello");
  expect(activeChatListeners).toBeGreaterThanOrEqual(1);

  act(() => {
    chatListeners.forEach((cb) =>
      cb({
        type: "rowDelta",
        epoch: 100,
        revision: 2,
        rows: [],
        deltas: [{ kind: "assistant", id: "a1", offset: 5, append: " VPN world", streaming: false, durationMs: 900 }],
      }),
    );
  });
  await screen.findByText("Hello VPN world");

  // Switching to another tab hides this pane and unsubscribes all `chat://event/s` listeners.
  view.rerender(<ChatPane {...props} hidden={true} focused={false} />);
  await waitFor(() => expect(activeChatListeners).toBe(0));

  // Revealing the pane re-subscribes and pulls the missed delta via `chat_snapshot`.
  snapshotOverrides = {
    startedAt: 100,
    rowsRevision: 5,
    pageKind: "delta",
    rows: [{ kind: "assistant", id: "a2", text: "Background reply arrived", streaming: false }],
  };
  view.rerender(<ChatPane {...props} hidden={false} focused={true} />);
  await screen.findByText("Background reply arrived");
  expect(activeChatListeners).toBeGreaterThanOrEqual(1);
});
