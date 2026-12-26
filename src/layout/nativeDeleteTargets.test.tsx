import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Group, Session } from "../types";
import {
  formatNativeDeleteAgents,
  nativeDeleteHintKey,
  nativeDeleteKindsForNodes,
} from "./nativeDeleteTargets";

vi.mock("../i18n", () => ({
  t: (key: string, ...args: unknown[]) =>
    args.length ? `${key}:${args.join(",")}` : key,
  useT: () => (key: string, ...args: unknown[]) =>
    args.length ? `${key}:${args.join(",")}` : key,
  dateLocale: () => "en-US",
}));

vi.mock("../components/Backdrop", () => ({
  Backdrop: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { ConfirmDelete } from "./sessionMenuDialogs";

afterEach(() => {
  cleanup();
});

const mkSession = (id: string, extra: Partial<Session> = {}): Session =>
  ({
    id,
    projectId: "proj-1",
    groupId: null,
    name: id,
    kind: "codex",
    collapsed: false,
    sortOrder: 0,
    createdAt: 0,
    ...extra,
  }) as Session;

const mkGroup = (id: string, parentGroupId: string | null = null): Group => ({
  id,
  projectId: "proj-1",
  parentGroupId,
  name: id,
  collapsed: false,
  sortOrder: 0,
  createdAt: 0,
});

describe("nativeDeleteKindsForNodes", () => {
  it("detects Codex, Claude, and Antigravity sessions with captured native IDs while ignoring archived children", () => {
    const sessions: Session[] = [
      mkSession("s-codex", { kind: "codex", agentSessionId: "codex-1" }),
      mkSession("s-claude", {
        kind: "claude",
        parentSessionId: "s-codex",
        agentSessionId: "claude-1",
      }),
      mkSession("s-agy-archived", {
        kind: "antigravity",
        parentSessionId: "s-codex",
        agentSessionId: "agy-1",
        archivedAt: 1000,
      }),
      mkSession("s-term", { kind: "terminal", agentSessionId: "ignored" }),
      mkSession("s-no-id", { kind: "antigravity", agentSessionId: null }),
    ];

    expect(
      nativeDeleteKindsForNodes([{ kind: "session", id: "s-codex" }], sessions, []),
    ).toEqual(["codex", "claude"]);

    // Deleting an already-archived Antigravity session directly includes it.
    expect(
      nativeDeleteKindsForNodes([{ kind: "session", id: "s-agy-archived" }], sessions, []),
    ).toEqual(["antigravity"]);

    // A session without a captured native ID offers no native cleanup.
    expect(
      nativeDeleteKindsForNodes([{ kind: "session", id: "s-no-id" }], sessions, []),
    ).toEqual([]);
  });

  it("collects supported agents across nested groups and projects", () => {
    const groups = [mkGroup("g-root"), mkGroup("g-child", "g-root")];
    const sessions = [
      mkSession("s-1", { kind: "antigravity", groupId: "g-child", agentSessionId: "agy-1" }),
      mkSession("s-2", { kind: "claude", groupId: "g-root", agentSessionId: "claude-1" }),
      mkSession("s-3", { kind: "codex", groupId: null, agentSessionId: "codex-1" }),
    ];

    expect(
      nativeDeleteKindsForNodes([{ kind: "group", id: "g-root" }], sessions, groups),
    ).toEqual(["claude", "antigravity"]);
    expect(
      nativeDeleteKindsForNodes([{ kind: "project", id: "proj-1" }], sessions, groups),
    ).toEqual(["codex", "claude", "antigravity"]);
    expect(formatNativeDeleteAgents(["codex", "claude", "antigravity"])).toBe(
      "Codex, Claude, Antigravity",
    );
    expect(nativeDeleteHintKey(["codex"])).toBe("tree.deleteNativeHintCodex");
    expect(nativeDeleteHintKey(["claude", "antigravity"])).toBe("tree.deleteNativeHintDelete");
    expect(nativeDeleteHintKey(["codex", "antigravity"])).toBe("tree.deleteNativeHintMixed");
  });
});

describe("ConfirmDelete native agent session option", () => {
  it("omits the native cleanup checkbox when no supported native agents are affected", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDelete
        name="Shell"
        kind="session"
        nativeAgents={[]}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />,
    );

    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "common.delete" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ deleteNative: false }));
  });

  it("leaves the checkbox unchecked by default and submits deleteNative=true when checked", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDelete
        name="Codex Session"
        kind="session"
        nativeAgents={["codex", "antigravity"]}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />,
    );

    const checkbox = screen.getByRole("checkbox");
    expect(checkbox.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText("tree.deleteNativeOption:Codex, Antigravity")).toBeTruthy();
    expect(screen.getByText("tree.deleteNativeHintMixed")).toBeTruthy();

    fireEvent.click(checkbox);
    expect(checkbox.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: "common.delete" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ deleteNative: true }));
  });

  it("respects defaultDeleteNative=true when enabled in settings", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDelete
        name="Claude Session"
        kind="session"
        nativeAgents={["claude"]}
        defaultDeleteNative={true}
        onConfirm={onConfirm}
        onCancel={() => {}}
      />,
    );

    const checkbox = screen.getByRole("checkbox");
    expect(checkbox.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "common.delete" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith({ deleteNative: true }));
  });
});
