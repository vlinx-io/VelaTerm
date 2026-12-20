//! Drag-and-drop file and folder references from the file tree into the chat composer.

import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../ipc/transport", async (original) => ({
  ...await original<typeof import("../../../ipc/transport")>(),
  invoke: vi.fn(),
  listen: vi.fn(),
  onTransportReconnect: vi.fn(),
}));
vi.mock("./engineSwitch", () => ({ useEngineSwitch: () => ({ switchTo: vi.fn(), confirm: null }) }));
vi.mock("./controls", () => ({ LevelBar: () => null, ControlChip: () => null }));

import { invoke, listen, onTransportReconnect } from "../../../ipc/transport";
import { useTermStore } from "../../../store/termStore";
import type { Session } from "../../../types";
import { setDraggedFileEntries, type DraggedFileEntry } from "../fileDrop";
import { ChatPane } from "./ChatPane";
import { clearChatCache } from "./chatCache";
import { useOutbox } from "./outbox";

function makeDataTransfer(entries: DraggedFileEntry[], extra?: Record<string, string>): DataTransfer {
  const store = new Map<string, string>(Object.entries(extra ?? {}));
  const transfer = {
    effectAllowed: "uninitialized",
    dropEffect: "none",
    files: [] as File[],
    get types() {
      return Array.from(store.keys());
    },
    setData(type: string, value: string) {
      store.set(type, value);
    },
    getData(type: string) {
      return store.get(type) ?? "";
    },
  } as unknown as DataTransfer;
  setDraggedFileEntries(transfer, entries);
  return transfer;
}

const makeSession = (kind: Session["kind"] = "claude"): Session => ({
  id: `s-${kind}`,
  projectId: "p",
  name: kind,
  kind,
  engine: "chat",
  collapsed: false,
  sortOrder: 0,
  createdAt: 0,
});

beforeEach(() => {
  clearChatCache();
  useOutbox.setState({ sessions: {} });
  vi.mocked(invoke).mockReset();
  vi.mocked(onTransportReconnect).mockImplementation(() => () => {});
  vi.mocked(listen).mockImplementation(() => Promise.resolve(() => {}));
  useTermStore.setState({
    chatModel: "m",
    chatModelByKind: { claude: "m", antigravity: "m" },
    chatEffortByModel: {},
    markdownComposer: false,
    runtimes: {},
    agentDefaults: {},
  });
  vi.mocked(invoke).mockImplementation((command) => {
    if (command === "chat_snapshot") {
      return Promise.resolve({
        submissionReceipts: true,
        running: true,
        model: "m",
        mode: "default",
        rows: [],
        queue: [],
        permissions: [],
        commands: [],
        configKeys: [],
      }) as Promise<never>;
    }
    if (command === "chat_models") {
      return Promise.resolve([{ id: "m", label: "M", description: "", effortLevels: ["high"] }]) as Promise<never>;
    }
    return Promise.resolve(undefined) as Promise<never>;
  });
});

afterEach(cleanup);

async function mountChat(options?: { kind?: Session["kind"]; markdown?: boolean; paneId?: string; onActivate?: (paneId: string, id: string) => void }) {
  useTermStore.setState({ markdownComposer: Boolean(options?.markdown) });
  const onActivate = options?.onActivate ?? vi.fn();
  const view = render(
    <ChatPane
      session={makeSession(options?.kind ?? "claude")}
      cwd="/repo"
      area={{}}
      hidden={false}
      focused
      multi={false}
      paneId={options?.paneId}
      onActivate={onActivate}
      onSplit={() => {}}
      onClose={() => {}}
    />,
  );
  await waitFor(() => expect(vi.mocked(invoke).mock.calls.some(([command]) => command === "chat_snapshot")).toBe(true));
  await act(async () => {});
  return { ...view, onActivate };
}

function fireDragEvent(
  target: Element,
  type: "dragover" | "dragleave" | "drop",
  init: { dataTransfer?: DataTransfer; altKey?: boolean; relatedTarget?: EventTarget | null },
) {
  // jsdom lacks DragEvent (which inherits from MouseEvent), so build a MouseEvent to preserve altKey and relatedTarget.
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    altKey: init.altKey,
    relatedTarget: init.relatedTarget ?? null,
  });
  if (init.dataTransfer) {
    Object.defineProperty(event, "dataTransfer", { value: init.dataTransfer });
  }
  fireEvent(target, event);
}

describe("ChatPane internal file-tree drop", () => {
  it("inserts relative @ folder and file references in plain textarea mode, with Alt forcing absolute paths", async () => {
    const onActivate = vi.fn();
    const { container } = await mountChat({ kind: "antigravity", paneId: "pane-1", onActivate });
    const composer = container.querySelector(".sv-composer") as HTMLDivElement;
    const textarea = container.querySelector(".sv-composer textarea") as HTMLTextAreaElement;

    const dragData = makeDataTransfer([
      { path: "/repo/src/layout", isDir: true },
      { path: "/repo/README.md", isDir: false },
    ]);
    fireDragEvent(composer, "dragover", { dataTransfer: dragData });
    expect(composer.classList.contains("drop-target")).toBe(true);
    expect(dragData.dropEffect).toBe("copy");

    fireDragEvent(composer, "drop", { dataTransfer: dragData });
    expect(composer.classList.contains("drop-target")).toBe(false);
    expect(textarea.value).toBe("@src/layout/ @README.md ");
    expect(onActivate).toHaveBeenCalledWith("pane-1", "s-antigravity");

    // Holding Alt inserts the absolute path even when the folder is inside cwd.
    const altData = makeDataTransfer([{ path: "/repo/docs", isDir: true }]);
    fireDragEvent(composer, "drop", { dataTransfer: altData, altKey: true });
    expect(textarea.value).toBe("@src/layout/ @README.md @/repo/docs/ ");
  });

  it("inserts @ folder reference once in Markdown composer mode without CodeMirror duplicating text/plain", async () => {
    const { container } = await mountChat({ markdown: true });
    const composer = container.querySelector(".sv-composer") as HTMLDivElement;
    const content = container.querySelector(".sv-markdown-composer .cm-content") as HTMLElement;
    expect(content).toBeTruthy();

    const dragData = makeDataTransfer(
      [{ path: "/repo/src/components", isDir: true }],
      { "text/plain": "/repo/src/components" },
    );
    fireDragEvent(content, "dragover", { dataTransfer: dragData });
    expect(composer.classList.contains("drop-target")).toBe(true);

    fireDragEvent(content, "drop", { dataTransfer: dragData });
    expect(composer.classList.contains("drop-target")).toBe(false);
    expect(content.textContent).toBe("@src/components/ ");
  });

  it("clears the drop highlight when the drag leaves the composer or ends elsewhere", async () => {
    const { container } = await mountChat();
    const composer = container.querySelector(".sv-composer") as HTMLDivElement;
    const box = container.querySelector(".sv-box") as HTMLDivElement;
    const dragData = makeDataTransfer([{ path: "/repo/src", isDir: true }]);

    fireDragEvent(composer, "dragover", { dataTransfer: dragData });
    expect(composer.classList.contains("drop-target")).toBe(true);

    // Moving between child elements inside the composer keeps the highlight active.
    fireDragEvent(composer, "dragleave", { relatedTarget: box });
    expect(composer.classList.contains("drop-target")).toBe(true);

    // Leaving to an element outside clears the highlight.
    fireDragEvent(composer, "dragleave", { relatedTarget: document.body });
    expect(composer.classList.contains("drop-target")).toBe(false);

    // Cancelling the drag outside also clears the highlight via window dragend.
    fireDragEvent(composer, "dragover", { dataTransfer: dragData });
    expect(composer.classList.contains("drop-target")).toBe(true);
    fireEvent(window, new Event("dragend"));
    expect(composer.classList.contains("drop-target")).toBe(false);
  });
});
