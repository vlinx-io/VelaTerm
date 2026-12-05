import { insertNewline } from "@codemirror/commands";
import { insertNewlineContinueMarkupCommand } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { type EditorState, type Range } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";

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

const hidden = Decoration.replace({});
const inlineMarks = new Set(["EmphasisMark", "StrikethroughMark"]);
const formatLine = (className: string) => Decoration.line({ class: className });

/** A live, editable projection of the raw prompt. Replacement widgets conceal only parsed Markdown
 * syntax; incomplete or escaped syntax stays literal. Selecting inside a delimiter exposes it. */
function decorations(state: EditorState): { visible: DecorationSet; atomic: DecorationSet } {
  const visible: Range<Decoration>[] = [];
  const atomic: Range<Decoration>[] = [];
  const { doc, selection } = state;
  const conceal = (from: number, to: number, widget?: MarkerWidget) => {
    // View-plugin replacements must not cover line breaks.
    if (from === to || doc.lineAt(from).number !== doc.lineAt(to).number || selection.ranges.some(range =>
      range.empty ? range.from > from && range.from < to : range.from < to && range.to > from)) return;
    const range = (widget ? Decoration.replace({ widget }) : hidden).range(from, to);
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
      } else if (name.startsWith("ATXHeading") || name.startsWith("SetextHeading")) {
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
        const line = doc.lineAt(from);
        const ordered = parent?.parent?.name === "OrderedList";
        const text = ordered ? doc.sliceString(from, to) : "•";
        conceal(from, to, new MarkerWidget(text, "sv-md-list-marker"));
        addLine(line.from, "sv-md-list-line");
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
        for (let n = first.number; n <= last.number; n++) {
          const line = doc.line(n);
          const classes = ["sv-md-code-line"];
          if (n === first.number) classes.push("sv-md-code-first");
          if (n === last.number) classes.push("sv-md-code-last");
          if (fences.some(fence => doc.lineAt(fence.from).number === n)) classes.push("sv-md-code-fence");
          addLine(line.from, classes.join(" "));
        }
        for (const fence of fences) conceal(fence.from, fence.to);
        return false;
      }
    },
  });
  return { visible: Decoration.set(visible, true), atomic: Decoration.set(atomic, true) };
}

const projection = ViewPlugin.fromClass(class {
  decorations: DecorationSet;
  atomic: DecorationSet;
  constructor(view: EditorView) {
    const result = decorations(view.state);
    this.decorations = result.visible;
    this.atomic = result.atomic;
  }
  update(update: ViewUpdate) {
    if (update.docChanged || update.selectionSet || syntaxTree(update.startState) !== syntaxTree(update.state)) {
      const result = decorations(update.state);
      this.decorations = result.visible;
      this.atomic = result.atomic;
    }
  }
}, { decorations: value => value.decorations });

export const liveMarkdown = [
  projection,
  EditorView.atomicRanges.of(view => view.plugin(projection)?.atomic ?? Decoration.none),
];

const continueList = insertNewlineContinueMarkupCommand({ nonTightLists: false });

/** Enter keeps editing a list, quote or code block. Elsewhere the chat retains its send shortcut. */
export function continueMarkdownLine(view: EditorView): boolean {
  const { state } = view;
  if (state.readOnly || state.selection.ranges.length !== 1) return false;
  const pos = state.selection.main.head;
  let node = syntaxTree(state).resolveInner(pos, -1);
  while (!node.type.isTop) {
    if (node.name === "FencedCode" || node.name === "CodeBlock") {
      const fences = node.getChildren("CodeMark");
      const line = state.doc.lineAt(pos);
      const opening = fences[0];
      if (state.selection.main.empty && opening && fences.length === 1 && node.parent?.name === "Document" &&
          line.number === state.doc.lines && line.number === state.doc.lineAt(opening.from).number && pos === line.to) {
        const delimiter = state.sliceDoc(opening.from, opening.to);
        view.dispatch({
          changes: { from: pos, insert: "\n\n" + delimiter },
          selection: { anchor: pos + 1 },
          scrollIntoView: true,
          userEvent: "input",
        });
        return true;
      }
      return insertNewline(view);
    }
    if (!node.parent) break;
    node = node.parent;
  }
  return continueList(view);
}

export function markdownNewline(view: EditorView) {
  return continueMarkdownLine(view) || insertNewline(view);
}
