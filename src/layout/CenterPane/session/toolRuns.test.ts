//! Tests for the folding rules and for where the mounted tail of a long conversation begins.

import { describe, expect, it } from "vitest";

import type { ChatRow } from "../../../ipc/chat";
import {
  estimateRowHeight,
  foldAgentTurns,
  groupToolRuns,
  markAgentTurns,
  mountedStart,
  runSummaryText,
  type DisplayRow,
  type ToolRow,
} from "./toolRuns";

function tool(id: string, name: string, status: "running" | "completed" = "completed"): ToolRow {
  return { kind: "tool", id, name, input: {}, isError: false, status };
}

function user(id: string, text = "hi"): ChatRow {
  return { kind: "user", id, text };
}

function assistant(id: string, text = "there"): ChatRow {
  return { kind: "assistant", id, text, streaming: false };
}

/** The shape of the result, as `kind:id`, which is what the assertions are really about. */
function shape(rows: DisplayRow[]): string[] {
  return rows.map((row) => `${row.kind}:${row.id}`);
}

describe("groupToolRuns", () => {
  it("folds three or more consecutive calls into one run", () => {
    const rows = [user("u1"), tool("t1", "Read"), tool("t2", "Read"), tool("t3", "Grep"), assistant("a1")];
    const out = groupToolRuns(rows);
    expect(shape(out)).toEqual(["row:u1", "run:t1", "row:a1"]);
    expect(out[1].kind === "run" && out[1].calls.length).toBe(3);
  });

  it("leaves a short burst as separate cards", () => {
    const rows = [tool("t1", "Read"), tool("t2", "Read"), assistant("a1")];
    expect(shape(groupToolRuns(rows))).toEqual(["row:t1", "row:t2", "row:a1"]);
  });

  it("keeps a proposed plan accessible outside a tool run and a collapsed turn", () => {
    const rows = [tool("t1", "Read"), tool("t2", "Read"), tool("t3", "Grep"), tool("plan", "ExitPlanMode"), assistant("a1")];
    const grouped = groupToolRuns(rows);
    expect(shape(grouped)).toEqual(["run:t1", "row:plan", "row:a1"]);
    expect(shape(foldAgentTurns(markAgentTurns(grouped), () => true).rows)).toEqual(["row:plan", "row:a1"]);
  });

  it("keeps the calls that are still running out of the fold", () => {
    const rows = [
      tool("t1", "Read"),
      tool("t2", "Read"),
      tool("t3", "Read"),
      tool("t4", "Bash", "running"),
    ];
    const out = groupToolRuns(rows);
    expect(shape(out)).toEqual(["run:t1", "row:t4"]);
  });

  it("folds nothing when taking the running calls out leaves too few", () => {
    const rows = [tool("t1", "Read"), tool("t2", "Read"), tool("t3", "Bash", "running")];
    expect(shape(groupToolRuns(rows))).toEqual(["row:t1", "row:t2", "row:t3"]);
  });

  it("holds a run that is still running open, so its state shows on the folded row", () => {
    const rows = [
      tool("t1", "Read", "running"),
      tool("t2", "Read"),
      tool("t3", "Read"),
      tool("t4", "Read"),
      assistant("a1"),
    ];
    const out = groupToolRuns(rows);
    expect(out[0].kind === "run" && out[0].running).toBe(true);
  });

  it("starts a new run after anything that is not a tool call", () => {
    const rows = [
      tool("t1", "Read"),
      tool("t2", "Read"),
      tool("t3", "Read"),
      assistant("a1"),
      tool("t4", "Read"),
      tool("t5", "Read"),
      tool("t6", "Read"),
    ];
    expect(shape(groupToolRuns(rows))).toEqual(["run:t1", "row:a1", "run:t4"]);
  });

  it("leaves a conversation with no tool calls untouched", () => {
    const rows = [user("u1"), assistant("a1")];
    expect(shape(groupToolRuns(rows))).toEqual(["row:u1", "row:a1"]);
  });
});

describe("markAgentTurns", () => {
  it("marks the first entry of a turn and fills the line from its replies", () => {
    const display = groupToolRuns([
      user("u1"),
      { kind: "reasoning", id: "r1", text: "hmm", streaming: false },
      tool("t1", "Read"),
      tool("t2", "Read"),
      tool("t3", "Read"),
      { kind: "assistant", id: "a1", text: "done", streaming: false, model: "m", at: 12_345, durationMs: 3_000 },
      user("u2"),
      assistant("a2"),
    ]);
    const out = markAgentTurns(display);
    expect(out[0].head).toBeUndefined();
    expect(out[1].head).toEqual({ who: "m", at: 12_345, durationMs: 3_000 });
    expect(out[2].head).toBeUndefined();
    expect(out[2].kind === "run" && out[2].calls.length).toBe(3);
    expect(out[3].head).toBeUndefined();
    expect(out[4].head).toBeUndefined();
    expect(out[5].head).toEqual({});
  });

  it("leaves remarks about the conversation without an author line", () => {
    const display = groupToolRuns([
      user("u1"),
      { kind: "notice", id: "n1", message: "retrying" },
      { kind: "error", id: "e1", message: "failed" },
      assistant("a1"),
    ]);
    const out = markAgentTurns(display);
    expect(out[1].head).toBeUndefined();
    expect(out[2].head).toBeUndefined();
    expect(out[3].head).toEqual({});
  });

  it("marks a turn that was cut off at the top of history", () => {
    const display = groupToolRuns([
      { kind: "reasoning", id: "r1", text: "hmm", streaming: false },
      assistant("a1"),
    ]);
    expect(markAgentTurns(display)[0].head).toEqual({});
  });

  it("counts the turn's line into the height estimate", () => {
    const plain: DisplayRow = { kind: "row", id: "a", row: assistant("a") };
    expect(estimateRowHeight({ ...plain, head: {} })).toBe(estimateRowHeight(plain) + 34);
  });
});

describe("runSummaryText", () => {
  it("counts each tool in the order it first appears", () => {
    const calls = [tool("1", "Read"), tool("2", "Read"), tool("3", "Grep"), tool("4", "Read")];
    expect(runSummaryText(calls)).toBe("Read ×3 · Grep");
  });
});

describe("mountedStart", () => {
  const many = (n: number) => groupToolRuns(Array.from({ length: n }, (_, i) => assistant(`a${i}`)));

  it("mounts everything while the conversation is short", () => {
    expect(mountedStart(many(10), 30)).toBe(0);
  });

  it("walks back to the start of a turn so the tail begins at a user message", () => {
    const rows: ChatRow[] = [];
    for (let i = 0; i < 40; i += 1) rows.push(assistant(`a${i}`));
    rows[33] = user("u33");
    const display = groupToolRuns(rows);
    expect(mountedStart(display, 5)).toBe(33);
  });

  it("stops walking back rather than mounting a turn of any length", () => {
    const display = many(100);
    expect(mountedStart(display, 10)).toBe(80);
  });
});

describe("estimateRowHeight", () => {
  it("guesses taller for longer prose", () => {
    const short = estimateRowHeight({ kind: "row", id: "a", row: assistant("a", "hi") });
    const long = estimateRowHeight({ kind: "row", id: "b", row: assistant("b", "x".repeat(800)) });
    expect(long).toBeGreaterThan(short);
  });

  it("treats a folded run as one short row", () => {
    const run = groupToolRuns([tool("t1", "Read"), tool("t2", "Read"), tool("t3", "Read")])[0];
    expect(estimateRowHeight(run)).toBeLessThan(60);
  });
});

describe("foldAgentTurns", () => {
  const reasoning = (id: string): ChatRow => ({ kind: "reasoning", id, text: "hmm", streaming: false });
  const turns = () => markAgentTurns(groupToolRuns([
    user("u1"),
    reasoning("r1"),
    assistant("a0", "looking"),
    tool("t1", "Read"),
    tool("t2", "Read"),
    tool("t3", "Grep"),
    { kind: "error", id: "e1", message: "boom" },
    assistant("a1", "answer"),
    user("u2"),
    assistant("a2"),
  ]));

  it("marks turns with interim work and leaves everything drawn while expanded", () => {
    const out = foldAgentTurns(turns(), () => false);
    expect(shape(out.rows)).toEqual(shape(turns()));
    expect(out.turns).toEqual([{ id: "r1", steps: 5, collapsed: false }]);
    expect(out.rows[1].head?.fold).toEqual({ id: "r1", steps: 5, collapsed: false });
    // A turn that is only its answer has nothing to fold.
    expect(out.rows.at(-1)?.head?.fold).toBeUndefined();
  });

  it("keeps the answer and remarks of a collapsed turn and moves the author line onto them", () => {
    const out = foldAgentTurns(turns(), (id) => id === "r1");
    expect(shape(out.rows)).toEqual(["row:u1", "row:e1", "row:a1", "row:u2", "row:a2"]);
    expect(out.rows[1].head?.fold?.collapsed).toBe(true);
    expect(out.rows[2].head).toBeUndefined();
    expect([...out.hiddenIn]).toEqual([["r1", "r1"], ["a0", "r1"], ["t1", "r1"]]);
  });

  it("keeps an author line for a collapsed turn with nothing left to show", () => {
    const entries = markAgentTurns(groupToolRuns([user("u1"), reasoning("r1"), tool("t1", "Read")]));
    const out = foldAgentTurns(entries, () => true);
    expect(shape(out.rows)).toEqual(["row:u1", "fold:r1:fold"]);
    expect(out.rows[1].head?.fold).toEqual({ id: "r1", steps: 2, collapsed: true });
  });

  it("starts a new turn where a background task woke the agent, so each prompt keeps its own answer", () => {
    const wake = (id: string): ChatRow => ({ kind: "wake", id, summary: "Background command \"ci\" failed" });
    const entries = markAgentTurns(groupToolRuns([
      user("u1"),
      tool("t1", "Bash"),
      assistant("a1", "started the watcher"),
      wake("w1"),
      tool("t2", "Read"),
      assistant("a2", "CI failed"),
      wake("w2"),
      assistant("a3", "rerun is green"),
    ]));
    expect(entries.filter((entry) => entry.head).map((entry) => entry.id)).toEqual(["t1", "t2", "a3"]);
    const out = foldAgentTurns(entries, () => true);
    expect(shape(out.rows)).toEqual(["row:u1", "row:a1", "row:w1", "row:a2", "row:w2", "row:a3"]);
    expect(out.turns.map((turn) => turn.id)).toEqual(["t1", "t2"]);
  });

  it("leaves answered questions visible", () => {
    const entries = markAgentTurns(groupToolRuns([user("u1"), tool("q1", "AskUserQuestion"), tool("t1", "Read"), assistant("a1")]));
    const out = foldAgentTurns(entries, () => true);
    expect(shape(out.rows)).toEqual(["row:u1", "row:q1", "row:a1"]);
    expect(out.turns[0].steps).toBe(1);
  });
});
