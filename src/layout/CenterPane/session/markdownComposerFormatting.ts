import { insertNewline } from "@codemirror/commands";
import { insertNewlineContinueMarkupCommand } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { countColumn, EditorState, EditorSelection, Facet, type ChangeSpec, type Range, type Text, type Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, keymap, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";

class MarkerWidget extends WidgetType {
  constructor(readonly text: string, readonly className: string) { super(); }
  eq(other: MarkerWidget) { return other.text === this.text && other.className === this.className; }
  toDOM() {
    const span = document.createElement("span");
    span.className = this.className;
    span.textContent = this.text;
    span.setAttribute("aria-hidden", "true");
    return span;
  }
  ignoreEvent() { return false; }
}

// A lone dash after a paragraph starts a list in the chat editor.
export const composerMarkdownConfig = {
  remove: ["SetextHeading"],
  parseBlock: [{
    name: "ComposerListStart",
    endLeaf: (_context: unknown, line: { text: string; pos: number }) => /^-[ \t]*$/.test(line.text.slice(line.pos)),
  }],
};

const hidden = Decoration.replace({});
// WebKit can lose marked text inside emphasis when adjacent delimiters become replacement widgets.
// Keep inline syntax in its original text flow with zero-width glyphs.
const delimiter = Decoration.mark({ class: "sv-md-delimiter", attributes: { "aria-hidden": "true" } });
const inlineMarks = new Set(["EmphasisMark", "StrikethroughMark"]);
const formatLine = (className: string) => Decoration.line({ class: className });

// Bound work for large pasted logs/diffs; raw Markdown remains editable above either limit.
const MAX_FORMATTED_LINES = 200;
const MAX_FORMATTED_CHARS = 100_000;

function withinFormattingLimit(doc: Text) {
  return doc.lines <= MAX_FORMATTED_LINES && doc.length <= MAX_FORMATTED_CHARS;
}

// Transaction filters run on state, so the editor supplies its live composition status.
export const composerIsComposing = Facet.define<() => boolean, () => boolean>({
  combine: values => values[0] ?? (() => false),
});

function skipStructuralEdit(tr: Transaction) {
  return tr.startState.facet(composerIsComposing)() || tr.isUserEvent("input.type.compose") ||
    !withinFormattingLimit(tr.startState.doc) || !withinFormattingLimit(tr.newDoc);
}

function typedFenceEnd(tr: Transaction): number | undefined {
  if (!tr.docChanged || !tr.isUserEvent("input") || !tr.startState.selection.main.empty ||
      tr.newSelection.ranges.length !== 1 || !tr.newSelection.main.empty) return;
  const pos = tr.newSelection.main.head;
  const line = tr.newDoc.lineAt(pos);
  if (pos !== line.from + 3 || !line.text.startsWith("```")) return;
  let count = 0;
  let fenceInput = false;
  tr.changes.iterChanges((from, to, _newFrom, _newTo, inserted) => {
    count++;
    fenceInput = from === to && ["`", "```"].includes(inserted.toString());
  });
  if (count === 1 && fenceInput) return pos;
}

function completeOpeningFence(state: EditorState, pos: number) {
  const line = state.doc.lineAt(pos);
  let node = syntaxTree(state).resolve(pos, -1);
  while (node.parent && node.name !== "FencedCode") node = node.parent;
  if (node.name !== "FencedCode" || node.from !== line.from) return;
  // Close the newly opened block before pre-existing text can become its contents.
  const suffix = state.sliceDoc(pos, line.to);
  const insert = "\n\n```" + (suffix ? "\n" + suffix : "");
  return {
    changes: { from: pos, to: line.to, insert },
    selection: EditorSelection.cursor(pos + 1),
  };
}

/** A live, editable projection of the raw prompt. Replacement widgets conceal only parsed Markdown
 * syntax; incomplete or escaped syntax stays literal. Selecting inside a delimiter exposes it. */
function decorations(state: EditorState): { visible: DecorationSet; atomic: DecorationSet } {
  if (!withinFormattingLimit(state.doc)) return { visible: Decoration.none, atomic: Decoration.none };
  const visible: Range<Decoration>[] = [];
  const atomic: Range<Decoration>[] = [];
  const { doc, selection } = state;
  const conceal = (from: number, to: number, widget?: MarkerWidget) => {
    // View-plugin replacements must not cover line breaks.
    if (from === to || doc.lineAt(from).number !== doc.lineAt(to).number || selection.ranges.some(range =>
      range.empty ? range.from > from && range.from < to : range.from < to && range.to > from)) return;
    const range = (widget ? Decoration.replace({ widget }) : delimiter).range(from, to);
    visible.push(range);
    atomic.push(range);
  };
  const addLine = (pos: number, name: string) => {
    visible.push(formatLine(name).range(doc.lineAt(pos).from));
  };
  const mark = (from: number, to: number, className: string) => {
    if (from < to) visible.push(Decoration.mark({ class: className }).range(from, to));
  };

  syntaxTree(state).iterate({
    enter(node) {
      const { name, from, to } = node;
      const parent = node.node.parent;
      if (inlineMarks.has(name)) {
        conceal(from, to);
      } else if (name === "InlineCode") {
        const marks = node.node.getChildren("CodeMark");
        if (marks.length === 2) {
          conceal(marks[0].from, marks[0].to);
          conceal(marks[1].from, marks[1].to);
          mark(marks[0].to, marks[1].from, "sv-md-inline-code");
        }
        return false;
      } else if (name.startsWith("ATXHeading")) {
        const level = name.slice(-1);
        addLine(from, "sv-md-heading sv-md-heading-" + level);
      } else if (name === "HeaderMark") {
        const line = doc.lineAt(from);
        if (parent?.name.startsWith("ATXHeading")) {
          const after = /^[ \t]+/.exec(doc.sliceString(to, line.to))?.[0].length ?? 0;
          conceal(from, to + after);
        } else {
          conceal(from, to);
        }
      } else if (name === "ListMark") {
        const ordered = parent?.parent?.name === "OrderedList";
        const text = ordered ? doc.sliceString(from, to) : "•";
        conceal(from, to, new MarkerWidget(text, "sv-md-list-marker"));
      } else if (name === "QuoteMark") {
        conceal(from, to, new MarkerWidget("", "sv-md-quote-marker"));
        addLine(from, "sv-md-quote-line");
      } else if (name === "TaskMarker") {
        const checked = /x/i.test(doc.sliceString(from, to));
        conceal(from, to, new MarkerWidget(checked ? "☑" : "☐", "sv-md-task-marker"));
      } else if (name === "HorizontalRule") {
        conceal(from, to, new MarkerWidget("", "sv-md-rule"));
      } else if (name === "Link") {
        const marks = node.node.getChildren("LinkMark");
        // Keep multiline destinations literal so the projection never removes line breaks.
        if (marks.length === 4 && doc.sliceString(marks[2].from, marks[2].to) === "(" &&
            doc.lineAt(marks[1].from).number === doc.lineAt(to).number) {
          conceal(marks[0].from, marks[0].to);
          conceal(marks[1].from, to);
        }
      } else if (name === "FencedCode" || name === "CodeBlock") {
        const first = doc.lineAt(from);
        const last = doc.lineAt(to);
        const fences = node.node.getChildren("CodeMark");
        const closed = fences.length === 2 && last.number > first.number + 1;
        const firstBody = closed ? first.number + 1 : first.number;
        const lastBody = fences.length === 2 ? last.number - 1 : last.number;
        for (let n = first.number; n <= last.number; n++) {
          const line = doc.line(n);
          const classes = ["sv-md-code-line"];
          if (n === firstBody) classes.push("sv-md-code-first");
          if (n === lastBody) classes.push("sv-md-code-last");
          if (fences.some(fence => doc.lineAt(fence.from).number === n)) classes.push("sv-md-code-fence");
          if (closed && (n === first.number || n === last.number)) {
            classes.push("sv-md-code-boundary");
          }
          addLine(line.from, classes.join(" "));
        }
        if (closed) {
          visible.push(hidden.range(first.from, first.to), hidden.range(last.from, last.to));
          atomic.push(hidden.range(first.from, first.to + 1), hidden.range(last.from - 1, last.to));
        } else {
          for (const fence of fences) conceal(fence.from, fence.to);
        }
        return false;
      }
    },
  });
  return { visible: Decoration.set(visible, true), atomic: Decoration.set(atomic, true) };
}

const projection = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  atomic: DecorationSet;
  private refreshPending = false;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;
  private composedFence: { doc: Text; pos: number } | undefined;
  constructor(view: EditorView) {
    const result = decorations(view.state);
    this.decorations = result.visible;
    this.atomic = result.atomic;
  }
  update(update: ViewUpdate) {
    if (update.view.compositionStarted || update.transactions.some(tr => tr.isUserEvent("input.type.compose"))) {
      // Preserve existing widgets and DOM boundaries while the IME owns the marked text.
      this.decorations = this.decorations.map(update.changes);
      this.atomic = this.atomic.map(update.changes);
      for (const tr of update.transactions) {
        if (!tr.docChanged) continue;
        const pos = withinFormattingLimit(tr.newDoc) ? typedFenceEnd(tr) : undefined;
        this.composedFence = pos === undefined ? undefined : { doc: tr.newDoc, pos };
      }
      this.refreshPending = true;
      if (!update.view.compositionStarted) this.refreshAfterComposition(update.view);
      return;
    }
    if (this.refreshPending || update.docChanged || update.selectionSet || syntaxTree(update.startState) !== syntaxTree(update.state)) {
      this.refreshPending = false;
      const result = decorations(update.state);
      this.decorations = result.visible;
      this.atomic = result.atomic;
    }
  }
  refreshAfterComposition(view: EditorView) {
    clearTimeout(this.refreshTimer);
    // The final marked-text transaction may arrive after the compositionend event.
    this.refreshTimer = setTimeout(() => {
      if (view.compositionStarted) return;
      const fence = this.composedFence;
      this.composedFence = undefined;
      const { state } = view;
      const selection = state.selection.main;
      // Dead keys can deliver the third backtick as marked text. Only complete a committed fence
      // if the input and caret still match, since cancellation or later edits can invalidate it.
      if (fence?.doc === state.doc && !state.readOnly && state.selection.ranges.length === 1 &&
          selection.empty && selection.head === fence.pos) {
        const completion = completeOpeningFence(state, fence.pos);
        if (completion) {
          view.dispatch({ ...completion, userEvent: "input.type" });
          return;
        }
      }
      if (this.refreshPending) view.dispatch({});
    }, 0);
  }
  destroy() { clearTimeout(this.refreshTimer); }
}, {
  decorations: value => value.decorations,
  eventObservers: {
    compositionend(_event, view) { this.refreshAfterComposition(view); },
  },
});

export const liveMarkdown = [
  projection,
  keymap.of([
    { key: "Backspace", run: view => protectClosingFence(view, -1) },
    { key: "Delete", run: view => protectClosingFence(view, 1) },
    { key: "ArrowUp", run: view => moveAcrossCodeBoundary(view, -1, true) },
    { key: "ArrowLeft", run: view => moveAcrossCodeBoundary(view, -1, false) },
    { key: "ArrowRight", run: view => moveAcrossCodeBoundary(view, 1, false) },
  ]),
  EditorView.atomicRanges.of(view => view.compositionStarted ? Decoration.none : view.plugin(projection)?.atomic ?? Decoration.none),
  EditorState.transactionFilter.of(tr => {
    if (skipStructuralEdit(tr)) return tr;
    const pos = typedFenceEnd(tr);
    const completion = pos === undefined ? undefined : completeOpeningFence(tr.state, pos);
    return completion ? [tr, { ...completion, sequential: true }] : tr;
  }),
  EditorState.transactionFilter.of(protectCodeStructure),
  EditorState.transactionFilter.of(tr => {
    if (skipStructuralEdit(tr) || !tr.selection || !tr.newSelection.main.empty) return tr;
    const pos = tr.newSelection.main.head;
    const target = codeCaretPosition(tr.state, pos);
    return target === pos ? tr : [tr, { selection: EditorSelection.cursor(target), sequential: true }];
  }),
];

/** A caret on hidden syntax belongs at the adjacent visible code position. */
function codeCaretPosition(state: EditorState, pos: number): number {
  let target = pos;
  syntaxTree(state).iterate({ enter(node) {
    if (node.name !== "FencedCode") return;
    const fences = node.node.getChildren("CodeMark");
    if (fences.length !== 2) return;
    const opening = state.doc.lineAt(fences[0].from);
    const closing = state.doc.lineAt(fences[1].from);
    if (closing.number <= opening.number + 1) return;
    if (pos >= opening.from && pos <= opening.to) target = opening.to + 1;
    if (pos >= closing.from && pos <= closing.to) target = closing.from - 1;
    return false;
  } });
  return target;
}

/** Editing visible text must never leave half a hidden fence in the document. */
function protectCodeStructure(tr: Transaction) {
  if (skipStructuralEdit(tr) || !tr.docChanged || !(tr.isUserEvent("input") || tr.isUserEvent("delete"))) return tr;
  const edits: { from: number; to: number }[] = [];
  tr.changes.iterChanges((from, to) => edits.push({ from, to }));
  const repairs: ChangeSpec[] = [];
  syntaxTree(tr.startState).iterate({ enter(node) {
    if (node.name !== "FencedCode") return;
    const fences = node.node.getChildren("CodeMark");
    if (fences.length !== 2) return false;
    const opening = tr.startState.doc.lineAt(fences[0].from);
    const closing = tr.startState.doc.lineAt(fences[1].from);
    if (closing.number <= opening.number + 1) return false;
    const wrappers = [{ from: opening.from, to: opening.to + 1 }, { from: closing.from - 1, to: closing.to }];
    const boundaries = [
      ...wrappers,
      ...(opening.from ? [{from: opening.from - 1, to: opening.from}] : []),
      ...(closing.to < tr.startState.doc.length ? [{from: closing.to, to: closing.to + 1}] : []),
    ];
    const damaged = boundaries.some(wrapper => edits.some(edit => edit.from === edit.to
      ? edit.from > wrapper.from && edit.from < wrapper.to
      : edit.from < wrapper.to && edit.to > wrapper.from));
    if (damaged) {
      for (const wrapper of wrappers) {
        // Remove only surviving delimiter text, keeping text inserted by the user's edit.
        let from = wrapper.from;
        for (const edit of edits) {
          if (edit.to < from || edit.from > wrapper.to) continue;
          const to = Math.min(edit.from, wrapper.to);
          if (from < to) repairs.push({ from: tr.changes.mapPos(from, 1), to: tr.changes.mapPos(to, -1) });
          from = Math.max(from, edit.to);
        }
        if (from < wrapper.to) repairs.push({ from: tr.changes.mapPos(from, 1), to: tr.changes.mapPos(wrapper.to, -1) });
      }
    } else {
      const from = tr.changes.mapPos(opening.to + 1, -1);
      const to = tr.changes.mapPos(closing.from - 1, 1);
      const delimiter = tr.startState.sliceDoc(fences[0].from, fences[0].to);
      const runs = tr.newDoc.sliceString(from, to).match(/^ {0,3}(`{3,}|~{3,})[^\S\n]*$/gm) ?? [];
      const longest = Math.max(delimiter.length - 1, ...runs
        .map(run => run.trim()).filter(run => run[0] === delimiter[0]).map(run => run.length));
      if (longest >= delimiter.length) {
        for (const fence of fences) repairs.push({ from: tr.changes.mapPos(fence.from, 1),
          to: tr.changes.mapPos(fence.to, -1), insert: delimiter[0].repeat(longest + 1) });
      }
    }
    return false;
  } });
  return repairs.length ? [tr, { changes: repairs, sequential: true }] : tr;
}

function moveAcrossCodeBoundary(view: EditorView, direction: -1 | 1, vertical: boolean): boolean {
  const { state } = view;
  if (view.compositionStarted || !withinFormattingLimit(state.doc) || state.readOnly || state.selection.ranges.length !== 1 || !state.selection.main.empty) return false;
  const pos = state.selection.main.head;
  let boundary: { from: number; to: number } | null = null;
  syntaxTree(state).iterate({ enter(node) {
    if (node.name !== "FencedCode") return;
    const fences = node.node.getChildren("CodeMark");
    if (fences.length !== 2) return false;
    const first = state.doc.lineAt(fences[0].from);
    const last = state.doc.lineAt(fences[1].from);
    const onEdge = direction < 0
      ? (vertical ? state.doc.lineAt(pos).number === first.number + 1 : pos === first.to + 1)
      : pos === last.from - 1;
    if (onEdge) boundary = { from: first.from, to: last.to };
    return false;
  } });
  if (!boundary) return false;
  if (vertical && staysOnWrappedLine(view, direction)) return false;
  const { from, to } = boundary;
  const edge = direction < 0 ? from : to;
  const needsLine = direction < 0 ? from === 0 : to === state.doc.length;
  view.dispatch({ changes: needsLine ? { from: edge, insert: "\n" } : undefined,
    selection: { anchor: direction < 0 ? (needsLine ? 0 : from - 1) : to + 1 },
    scrollIntoView: true, userEvent: needsLine ? "input" : "select" });
  return true;
}

function protectClosingFence(view: EditorView, direction: -1 | 1): boolean {
  const { state } = view;
  if (view.compositionStarted || !withinFormattingLimit(state.doc) || state.readOnly || !state.selection.main.empty) return false;
  const pos = state.selection.main.head;
  let target: number | null = null;
  let unwrap: { from: number; to: number; insert: string } | null = null;
  syntaxTree(state).iterate({ enter(node) {
    if (node.name !== "FencedCode") return;
    const fences = node.node.getChildren("CodeMark");
    const opening = fences[0];
    if (!opening) return;
    const first = state.doc.lineAt(opening.from);
    const bodyStart = first.to + 1;
    if (direction === -1 && (pos === opening.to || pos === bodyStart)) {
      const bodyEnd = fences.length === 2 ? state.doc.lineAt(fences[1].from).from - 1 : node.to;
      const info = fences.length === 1 ? state.sliceDoc(opening.to, first.to) : "";
      const body = bodyEnd >= bodyStart ? state.sliceDoc(bodyStart, bodyEnd) : "";
      const insert = info + (info && body ? "\n" : "") + body;
      const to = !insert && node.to < state.doc.length ? node.to + 1 : node.to;
      unwrap = { from: node.from, to, insert };
      target = node.from;
      return false;
    }
    if (fences.length !== 2) return;
    const closing = state.doc.lineAt(fences[1].from);
    if (direction === -1 && pos === closing.to + 1) target = state.doc.line(closing.number - 1).to;
    if (direction === 1 && pos === closing.from - 1) target = closing.to < state.doc.length ? closing.to + 1 : pos;
    return false;
  } });
  if (target === null) return false;
  view.dispatch({ changes: unwrap ?? undefined, selection: { anchor: target }, scrollIntoView: true,
    userEvent: unwrap ? "delete.backward" : "select" });
  return true;
}

const continueList = insertNewlineContinueMarkupCommand({ nonTightLists: false });

function staysOnWrappedLine(view: EditorView, direction: -1 | 1) {
  if (!view.lineWrapping) return false;
  const selection = view.state.selection.main;
  const next = view.moveVertically(selection, direction > 0);
  return next.head !== selection.head &&
    view.state.doc.lineAt(next.head).number === view.state.doc.lineAt(selection.head).number;
}

/** Step past the concealed closing fence, creating a following line when needed. */
export function leaveCodeBlock(view: EditorView): boolean {
  const { state } = view;
  if (view.compositionStarted || !withinFormattingLimit(state.doc) || state.readOnly || state.selection.ranges.length !== 1 || !state.selection.main.empty) return false;
  const pos = state.selection.main.head;
  let node = syntaxTree(state).resolve(pos, -1);
  while (node.parent && node.name !== "FencedCode") node = node.parent;
  if (node.name !== "FencedCode") return false;
  const fences = node.getChildren("CodeMark");
  if (fences.length === 1 && state.doc.lineAt(pos).number === state.doc.lineAt(node.to).number) {
    const opening = fences[0];
    const first = state.doc.lineAt(opening.from);
    const delimiter = state.sliceDoc(opening.from, opening.to);
    const singleLine = first.number === state.doc.lineAt(node.to).number;
    const text = singleLine ? state.sliceDoc(opening.to, node.to) : "";
    const from = singleLine ? opening.to : node.to;
    const insert = (singleLine ? "\n" + text : "") + "\n" + delimiter + "\n";
    view.dispatch({ changes: { from, to: node.to, insert }, selection: { anchor: from + insert.length },
      scrollIntoView: true, userEvent: "input" });
    return true;
  }
  if (fences.length !== 2) return false;
  const closing = state.doc.lineAt(fences[1].from);
  if (state.doc.lineAt(pos).number < closing.number - 1) return false;
  if (staysOnWrappedLine(view, 1)) return false;
  const atEnd = closing.to === state.doc.length;
  view.dispatch({
    changes: atEnd ? { from: closing.to, insert: "\n" } : undefined,
    selection: { anchor: closing.to + 1 },
    scrollIntoView: true,
    userEvent: atEnd ? "input" : "select",
  });
  return true;
}

/** Continue the current Markdown structure when inserting a line break. */
export function continueMarkdownLine(view: EditorView): boolean {
  const { state } = view;
  if (view.compositionStarted || !withinFormattingLimit(state.doc) || state.readOnly || state.selection.ranges.length !== 1) return false;
  const pos = state.selection.main.head;
  let node = syntaxTree(state).resolve(pos, -1);
  while (!node.type.isTop) {
    if (node.name === "FencedCode" || node.name === "CodeBlock") {
      const fences = node.getChildren("CodeMark");
      const line = state.doc.lineAt(pos);
      const opening = fences[0];
      if (state.selection.main.empty && opening && fences.length === 1 && node.parent?.name === "Document" &&
          line.number === state.doc.lines && line.number === state.doc.lineAt(opening.from).number && pos === line.to) {
        const delimiter = state.sliceDoc(opening.from, opening.to);
        view.dispatch({
          changes: { from: pos, insert: "\n\n" + delimiter + "\n" },
          selection: { anchor: pos + 1 },
          scrollIntoView: true,
          userEvent: "input",
        });
        return true;
      }
      return insertNewline(view);
    }
    if (node.name === "ListItem") {
      const marker = node.getChild("ListMark");
      const first = state.doc.lineAt(node.from);
      const line = state.doc.lineAt(pos);
      if (marker && line.from > first.from && /^[ \t]*$/.test(state.sliceDoc(first.from, marker.from))) {
        const afterMarker = /^[ \t]*/.exec(state.sliceDoc(marker.to, first.to))![0];
        const contentColumn = countColumn(state.sliceDoc(first.from, marker.to) + afterMarker, state.tabSize);
        const indentation = /^[ \t]*/.exec(line.text)![0];
        // Lazy list continuations are ordinary text; digits are not indentation.
        if (countColumn(indentation, state.tabSize) < contentColumn) return insertNewline(view);
      }
    }
    if (!node.parent) break;
    node = node.parent;
  }
  return continueList(view);
}

export function markdownNewline(view: EditorView) {
  return continueMarkdownLine(view) || insertNewline(view);
}
