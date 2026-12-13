import { expect, it } from "vitest";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, history, undo, redo } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { continueMarkdownLine, leaveCodeBlock, liveMarkdown, composerMarkdownConfig, composerIsComposing } from "./markdownComposerFormatting";

it.each(["input.type.compose.start", "input.type.compose"])("leaves marked fence text and its selection intact during %s", userEvent => {
  const state = EditorState.create({ extensions: [markdown(), liveMarkdown] });
  const tr = state.update({ changes: { from: 0, insert: "```" }, selection: { anchor: 3 }, userEvent });
  expect(tr.newDoc.toString()).toBe("```");
  expect(tr.newSelection.main.head).toBe(3);
});

it.each([
  { doc: "\nasdad", pos: 0, expected: "```\n\n```\nasdad" },
  { doc: "before\n\nasdad", pos: 7, expected: "before\n```\n\n```\nasdad" },
  { doc: "asdad", pos: 0, expected: "```\n\n```\nasdad" },
])("inserts a separate block before existing text: $doc", ({doc,pos,expected}) => {
  const view = new EditorView({state: EditorState.create({doc, selection:{anchor:pos},
    extensions:[markdown(),liveMarkdown,keymap.of(defaultKeymap)]})});
  try {
    for (const char of "```") view.dispatch({...view.state.replaceSelection(char), userEvent:"input.type"});
    expect(view.state.doc.toString()).toBe(expected);
    expect(view.state.selection.main.head).toBe(pos+4);
    view.dispatch({...view.state.replaceSelection("code"),userEvent:"input.type"});
    expect(leaveCodeBlock(view)).toBe(true);
    expect(view.state.doc.lineAt(view.state.selection.main.head).text).toBe("asdad");
    expect(view.contentDOM.querySelectorAll(".sv-md-code-line").length).toBe(3);
  } finally {view.destroy();}
});

it("typing a closing fence inside an existing block does not create another block", () => {
  const doc = "```\ncode\n``\nafter";
  const view = new EditorView({state:EditorState.create({doc,selection:{anchor:11},extensions:[markdown(),liveMarkdown]})});
  try {
    view.dispatch({...view.state.replaceSelection("`"),userEvent:"input.type"});
    expect(view.state.doc.toString()).toBe("```\ncode\n```\nafter");
  } finally {view.destroy();}
});

it.each(["```asdasd", "```\nasdasd"])("exits an unclosed single visible code line: %j", doc => {
  const view = new EditorView({state: EditorState.create({doc, selection:{anchor:doc.length},
    extensions:[markdown(),liveMarkdown]})});
  try {
    expect(leaveCodeBlock(view)).toBe(true);
    view.dispatch(view.state.replaceSelection("outside"));
    expect(view.state.doc.toString()).toBe("```\nasdasd\n```\noutside");
    expect(leaveCodeBlock(view)).toBe(false);
  } finally {view.destroy();}
});

it.each(["```asdasd", "```\nasdasd\n```\n", "```\nasdasd\n```"])("repeated Backspace removes all code and its empty frame: %j", doc => {
  const view = new EditorView({state: EditorState.create({doc, selection:{anchor:doc.indexOf("asdasd")+6},
    extensions:[markdown(),liveMarkdown,keymap.of(defaultKeymap)]})});
  try {
    for(let i=0;i<12;i++) view.contentDOM.dispatchEvent(new KeyboardEvent("keydown",{key:"Backspace",bubbles:true,cancelable:true}));
    expect(view.state.doc.toString()).toBe("");
    expect(view.contentDOM.querySelector(".sv-md-code-line")).toBeNull();
    view.dispatch(view.state.replaceSelection("plain"));
    expect(view.state.doc.toString()).toBe("plain");
  } finally {view.destroy();}
});

it("creates a closed empty block immediately after the third backtick", () => {
  const view = new EditorView({ state: EditorState.create({ extensions: [markdown(), liveMarkdown] }) });
  try {
    for (const char of "```") view.dispatch({...view.state.replaceSelection(char), userEvent: "input.type"});
    expect(view.state.doc.toString()).toBe("```\n\n```");
    expect(view.state.selection.main.head).toBe(4);
    expect(view.contentDOM.querySelectorAll(".sv-md-code-boundary")).toHaveLength(2);
    const activeLine = view.state.doc.lineAt(view.state.selection.main.head);
    expect(activeLine.number).toBe(2);
    expect(view.contentDOM.querySelectorAll(".cm-line")[1].classList.contains("sv-md-code-boundary")).toBe(false);
    view.dispatch(view.state.replaceSelection("hello"));
    expect(view.state.doc.toString()).toBe("```\nhello\n```");
  } finally { view.destroy(); }
});

it("keeps language metadata hidden with the opening fence", () => {
  const view = new EditorView({ state: EditorState.create({
    doc: "```asdad\nasdad\nas\n```", selection: { anchor: 10 }, extensions: [markdown(), liveMarkdown],
  }) });
  try {
    const lines = view.contentDOM.querySelectorAll(".cm-line");
    expect(lines[0].textContent).toBe("");
    expect(lines[0].classList.contains("sv-md-code-boundary")).toBe(true);
    expect(lines[1].textContent).toBe("asdad");
    expect(view.contentDOM.querySelectorAll(".sv-md-code-boundary")).toHaveLength(2);
    expect(lines[3].classList.contains("sv-md-code-boundary")).toBe(true);
  } finally { view.destroy(); }
});

it("typing after landing on the concealed closing fence preserves the code block", () => {
  const view = new EditorView({ state: EditorState.create({
    doc: "```", selection: { anchor: 3 }, extensions: [markdown(), liveMarkdown],
  }) });
  try {
    expect(continueMarkdownLine(view)).toBe(true);
    view.dispatch(view.state.replaceSelection("asdasd"));
    expect(continueMarkdownLine(view)).toBe(true);
    const closing = view.state.doc.line(view.state.doc.lines - 1);
    view.dispatch({ selection: { anchor: closing.from } });
    view.dispatch(view.state.replaceSelection("asdad"));
    expect(view.state.doc.toString()).toBe("```\nasdasd\nasdad\n```\n");
    expect(leaveCodeBlock(view)).toBe(true);
    view.dispatch(view.state.replaceSelection("outside"));
    expect(view.state.doc.toString()).toBe("```\nasdasd\nasdad\n```\noutside");
  } finally { view.destroy(); }
});

it.each(["", "\nafter"])("exits a fenced block with following text %j", tail => {
  const doc = "```js\nconst x = 1;\n```" + tail;
  const view = new EditorView({ state: EditorState.create({
    doc, selection: { anchor: 10 }, extensions: [markdown(), liveMarkdown],
  }) });
  try {
    expect(leaveCodeBlock(view)).toBe(true);
    expect(view.state.doc.sliceString(0, 22)).toContain("```js\nconst x = 1;\n```");
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(4);
    expect(leaveCodeBlock(view)).toBe(false);
  } finally { view.destroy(); }
});

it("keeps selections and earlier code lines inside the block", () => {
  const view = new EditorView({ state: EditorState.create({
    doc: "```\none\ntwo\n```", selection: { anchor: 5 }, extensions: [markdown()],
  }) });
  try {
    expect(leaveCodeBlock(view)).toBe(false);
    view.dispatch({ selection: { anchor: 8, head: 10 } });
    expect(leaveCodeBlock(view)).toBe(false);
  } finally { view.destroy(); }
});

function editingView(doc: string, anchor: number, head = anchor) {
  return new EditorView({ state: EditorState.create({ doc, selection: { anchor, head }, extensions: [
    markdown(), liveMarkdown, history(), keymap.of([{key: "ArrowDown", run: leaveCodeBlock}, ...defaultKeymap]),
  ] }) });
}

function press(view: EditorView, key: string, modifiers: KeyboardEventInit = {}) {
  view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...modifiers }));
}

it.each(["1-2", "123123", "plain text"])("does not indent a plain continuation after a list: %s", text => {
  const doc = "1. asdasd asdasd\n2. asdasd\n\n- 1233\n- q1231\n" + text;
  const view = editingView(doc, doc.length);
  try {
    expect(continueMarkdownLine(view)).toBe(true);
    view.dispatch({...view.state.replaceSelection("asda"), userEvent: "input.type"});
    expect(view.state.doc.toString()).toBe(doc + "\nasda");
  } finally {view.destroy();}
});

it.each([
  {doc:"- item", suffix:"\n- "},
  {doc:"1. item", suffix:"\n2. "},
  {doc:"- parent\n  - child", suffix:"\n  - "},
  {doc:"- item\n  continuation", suffix:"\n  "},
  {doc:"> - item", suffix:"\n> - "},
])("preserves intentional list continuation: $doc", ({doc,suffix}) => {
  const view = editingView(doc,doc.length);
  try {
    expect(continueMarkdownLine(view)).toBe(true);
    expect(view.state.doc.toString()).toBe(doc+suffix);
  } finally {view.destroy();}
});

it.each([0, 1, 2, 3, 10, 11, 12, 13])("never exposes or edits a hidden delimiter at %i", pos => {
  const view = editingView("```\nasdasd\n```\nasdadasd", 4);
  try {
    view.dispatch({ selection: { anchor: pos } });
    const caret = view.state.selection.main.head;
    expect([4, 10]).toContain(caret);
    expect(view.contentDOM.querySelectorAll(".sv-md-code-boundary")).toHaveLength(2);
    view.dispatch({...view.state.replaceSelection("x"), userEvent: "input.type"});
    expect(view.state.doc.toString()).toBe(pos < 4 ? "```\nxasdasd\n```\nasdadasd" : "```\nasdasdx\n```\nasdadasd");
  } finally {view.destroy();}
});

it.each(["ArrowUp", "ArrowLeft"])("leaves the first code line with %s and can type before it", key => {
  const view = editingView("```\nasdasd\n```\nasdadasd", 4);
  try {
    press(view, key);
    view.dispatch({...view.state.replaceSelection("before"),userEvent:"input.type"});
    expect(view.state.doc.toString()).toBe("before\n```\nasdasd\n```\nasdadasd");
    expect(view.contentDOM.querySelectorAll(".sv-md-code-boundary")).toHaveLength(2);
    expect(view.contentDOM.querySelectorAll(".sv-md-code-first")).toHaveLength(1);
  } finally {view.destroy();}
});

it.each(["ArrowDown", "ArrowRight"])("leaves the last code line with %s", key => {
  const view = editingView("```\nasdasd\n```", 10);
  try {
    press(view, key);
    view.dispatch({...view.state.replaceSelection("outside"),userEvent:"input.type"});
    expect(view.state.doc.toString()).toBe("```\nasdasd\n```\noutside");
  } finally {view.destroy();}
});

it("unwraps a partial selection across a block boundary without swallowing following text", () => {
  const view = editingView("before\n```\nasdasd\n```\nafter", 3, 13);
  try {
    view.dispatch({...view.state.replaceSelection("X"),userEvent:"input.type"});
    expect(view.state.doc.toString()).toBe("befXdasd\nafter");
    expect(view.contentDOM.querySelector(".sv-md-code-line")).toBeNull();
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe("before\n```\nasdasd\n```\nafter");
    expect(redo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe("befXdasd\nafter");
  } finally {view.destroy();}
});

it("keeps backticks typed inside code as code without moving outside text into the block", () => {
  const view = editingView("```\n\n```\noutside", 4);
  try {
    for (const char of "```") view.dispatch({...view.state.replaceSelection(char),userEvent:"input.type"});
    expect(view.state.doc.toString()).toBe("````\n```\n````\noutside");
    expect(continueMarkdownLine(view)).toBe(true);
    view.dispatch({...view.state.replaceSelection("code"),userEvent:"input.type"});
    expect(view.state.doc.toString()).toBe("````\n```\ncode\n````\noutside");
  } finally {view.destroy();}
});

it("deletes all selected content including empty blocks, then undoes the deletion", () => {
  const doc = "```\n\n```\ntext\n```js\nx\n```";
  const view = editingView(doc, 0, doc.length);
  try {
    press(view,"Backspace");
    expect(view.state.doc.toString()).toBe("");
    expect(view.contentDOM.querySelector(".sv-md-code-line")).toBeNull();
    expect(undo(view)).toBe(true);
    expect(view.state.doc.toString()).toBe(doc);
  } finally {view.destroy();}
});

it("does not expose language metadata when unwrapping a block", () => {
  const view = editingView("```js\ncode\n```\nafter", 6);
  try {
    press(view,"Backspace");
    expect(view.state.doc.toString()).toBe("code\nafter");
  } finally {view.destroy();}
});

it("Delete at the end of the last code line does not delete the hidden closing fence", () => {
  const doc = "```\ncode\n```";
  const view = editingView(doc, 8);
  try {
    press(view,"Delete");
    expect(view.state.doc.toString()).toBe(doc);
  } finally {view.destroy();}
});

it("joining the preceding line to a code block never leaves inline opening backticks", () => {
  const view = editingView("before\n```\ncode\n```\nafter", 6);
  try {
    press(view,"Delete");
    expect(view.state.doc.toString()).toBe("beforecode\nafter");
    expect(view.contentDOM.querySelector(".sv-md-code-line")).toBeNull();
  } finally {view.destroy();}
});


it.each(["-", "- ", "---", "==="])("does not turn preceding text into a heading: %s", marker => {
  const doc = "Még mindig van probléma:\n";
  const view = new EditorView({ state: EditorState.create({ doc, selection: { anchor: doc.length },
    extensions: [markdown({ extensions: composerMarkdownConfig }), liveMarkdown] }) });
  try {
    for (const char of marker) view.dispatch(view.state.replaceSelection(char));
    expect(view.state.doc.toString()).toBe(doc + marker);
    expect(view.contentDOM.querySelector(".sv-md-heading")).toBeNull();
    expect(view.contentDOM.querySelector(".cm-line")?.textContent).toBe(doc.trim());
    if (marker === "- ") {
      view.dispatch(view.state.replaceSelection("item"));
      expect(view.contentDOM.querySelector(".sv-md-list-marker")?.closest(".cm-line")?.textContent).toBe("• item");
      expect(continueMarkdownLine(view)).toBe(true);
      expect(view.state.doc.toString()).toBe(doc + "- item\n- ");
    }
  } finally { view.destroy(); }
});

it("keeps hash-prefixed headings in the chat editor", () => {
  const view = new EditorView({ state: EditorState.create({ doc: "## Heading", selection: { anchor: 10 },
    extensions: [markdown({ extensions: composerMarkdownConfig }), liveMarkdown] }) });
  try {
    const heading = view.contentDOM.querySelector(".sv-md-heading-2");
    expect(heading?.textContent).toBe("## Heading");
    expect(heading?.querySelector(".sv-md-delimiter")?.textContent).toBe("## ");
  } finally { view.destroy(); }
});

it("defers new projections during composition and refreshes them on compositionend", async () => {
  const view = new EditorView({ state: EditorState.create({
    doc: "x", extensions: [markdown(), liveMarkdown],
  }) });
  try {
    view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    expect(view.compositionStarted).toBe(true);
    view.dispatch({ changes: { from: 0, to: 1, insert: "- item" }, userEvent: "input.type.compose" });
    expect(view.contentDOM.querySelector(".sv-md-list-marker")).toBeNull();
    view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(view.compositionStarted).toBe(false);
    expect(view.contentDOM.querySelector(".sv-md-list-marker")?.textContent).toBe("•");
    expect(view.state.doc.toString()).toBe("- item");
  } finally { view.destroy(); }
});

it("skips structural filters even for unannotated edits while the editor is composing", () => {
  let composing = true;
  const state = EditorState.create({ doc: "``", selection: { anchor: 2 },
    extensions: [markdown(), liveMarkdown, composerIsComposing.of(() => composing)] });
  const insert = { changes: { from: 2, insert: "`" }, selection: { anchor: 3 }, userEvent: "input.type" };
  expect(state.update(insert).newDoc.toString()).toBe("```");
  composing = false;
  expect(state.update(insert).newDoc.toString()).toBe("```\n\n```");
});

it.each([false, true])("completes a marked third backtick only if committed (cancelled: %s)", async cancelled => {
  const view = new EditorView({ state: EditorState.create({ doc: "``", selection: { anchor: 2 },
    extensions: [markdown(), liveMarkdown] }) });
  try {
    view.contentDOM.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    view.dispatch({ ...view.state.replaceSelection("`"), userEvent: "input.type.compose.start" });
    expect(view.state.doc.toString()).toBe("```");
    if (cancelled) {
      view.dispatch({ changes: { from: 2, to: 3 }, selection: { anchor: 2 }, userEvent: "input.type.compose" });
    }
    view.contentDOM.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 20));
    expect(view.state.doc.toString()).toBe(cancelled ? "``" : "```\n\n```");
    expect(view.state.selection.main.head).toBe(cancelled ? 2 : 4);
    expect(view.contentDOM.querySelectorAll(".sv-md-code-boundary")).toHaveLength(cancelled ? 0 : 2);
  } finally { view.destroy(); }
});

it("keeps a large pasted code block literal and restores formatting after shrinking it", () => {
  const doc = "```\ncode\n```";
  const view = new EditorView({ state: EditorState.create({ doc, extensions: [markdown(), liveMarkdown] }) });
  try {
    expect(view.contentDOM.querySelector(".sv-md-code-line")).toBeTruthy();
    const large = "```\n" + "log line\n".repeat(201) + "```";
    view.dispatch({ changes: { from: 0, to: doc.length, insert: large }, userEvent: "input.paste" });
    expect(view.state.doc.toString()).toBe(large);
    expect(view.contentDOM.querySelector(".sv-md-code-line")).toBeNull();
    expect(view.contentDOM.querySelector(".cm-line")?.textContent).toBe("```");
    view.dispatch({ changes: { from: 0, to: large.length, insert: doc }, userEvent: "input.paste" });
    expect(view.state.doc.toString()).toBe(doc);
    expect(view.contentDOM.querySelector(".sv-md-code-line")).toBeTruthy();
  } finally { view.destroy(); }
});

it("skips projections for a very large single-line draft", () => {
  const doc = "# " + "x".repeat(100_001);
  const view = new EditorView({ state: EditorState.create({ doc, extensions: [markdown(), liveMarkdown] }) });
  try {
    expect(view.state.doc.toString()).toBe(doc);
    expect(view.contentDOM.querySelector(".sv-md-heading")).toBeNull();
  } finally { view.destroy(); }
});
