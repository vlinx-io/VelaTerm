import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage, deleteMarkupBackward } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorSelection, EditorState, Prec, Transaction } from "@codemirror/state";
import { Decoration, EditorView, keymap, layer, RectangleMarker, WidgetType } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import type { CustomTextField } from "./useTextFieldMenu";
import { codeCaretPosition, liveMarkdown, markdownNewline, leaveCodeBlock, composerMarkdownConfig } from "./markdownComposerFormatting";
import { languages } from "@codemirror/language-data";
import { vlxHighlight } from "../doc/docHighlight";

const highlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: "650" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.monospace, fontFamily: "var(--chat-code-font)", color: "var(--text)" },
  { tag: tags.quote, color: "var(--text-mid)", fontStyle: "italic" },
  { tag: tags.link, color: "var(--cyan)" },
  { tag: tags.processingInstruction, color: "var(--text-dim)" },
]);

/** Give empty lines the same font metrics as text, including inside padded code blocks. */
class EmptyLineMetrics extends WidgetType {
  eq() { return true; }
  toDOM() {
    const span = document.createElement("span");
    span.textContent = "\u200b";
    span.setAttribute("aria-hidden", "true");
    return span;
  }
  coordsAt(dom: HTMLElement) {
    const range = document.createRange();
    range.selectNodeContents(dom);
    return range.getBoundingClientRect();
  }
}

const emptyLineMetrics = Decoration.widget({widget: new EmptyLineMetrics(), side: 1});
const composerCaret = [
  layer({
    above: true,
    class: "cm-cursorLayer",
    markers: view => view.state.selection.ranges.flatMap(range => RectangleMarker.forRange(view, "cm-cursor",
      EditorSelection.cursor(codeCaretPosition(view.state, range.head), range.assoc))),
    update(update, dom) {
      if (!update.state.selection.main.empty) {
        dom.style.animationName = "none";
      } else if (update.selectionSet) {
        dom.style.animationName = dom.style.animationName === "cm-blink" ? "cm-blink2" : "cm-blink";
      }
      return update.docChanged || update.selectionSet;
    },
  }),
  EditorView.decorations.compute(["doc"], state => {
    const ranges = [];
    for (let n = 1; n <= state.doc.lines; n++) {
      const line = state.doc.line(n);
      if (!line.length) ranges.push(emptyLineMetrics.range(line.from));
    }
    return Decoration.set(ranges);
  }),
  EditorView.theme({
    ".cm-cursor": {borderLeftColor: "var(--text)"},
    ".cm-content, .cm-line": {caretColor: "transparent !important"},
  }),
];

export type MarkdownComposerProps = {
  editorRef: RefObject<EditorView | null>;
  value: string;
  caret: number;
  disabled: boolean;
  placeholderText: string;
  label: string;
  style?: CSSProperties;
  onChange: (value: string, caret: number) => void;
  onCaret: (caret: number) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  onPaste: (event: ClipboardEvent) => void;
  onContextMenu: React.MouseEventHandler<HTMLDivElement>;
};

/** The editor renders Markdown while keeping the original prompt as its document. */
export function MarkdownComposer(props: MarkdownComposerProps) {
  const host = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const latest = useRef(props);
  latest.current = props;
  const editability = useRef(new Compartment());
  const hint = useRef(new Compartment());
  const { editorRef, value, disabled, placeholderText } = props;
  useLayoutEffect(() => {
    if (!host.current) return;
    const initial = latest.current;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initial.value,
        selection: { anchor: Math.min(initial.caret, initial.value.length) },
        extensions: [
          markdown({ base: markdownLanguage, codeLanguages: languages, addKeymap: false, extensions: composerMarkdownConfig }), syntaxHighlighting(highlight), syntaxHighlighting(vlxHighlight), liveMarkdown, history(), EditorView.lineWrapping, composerCaret,
          keymap.of([{ key: "ArrowDown", run: leaveCodeBlock }, { key: "Shift-Enter", run: markdownNewline }, { key: "Backspace", run: deleteMarkupBackward }, ...defaultKeymap, ...historyKeymap]),
          editability.current.of([EditorState.readOnly.of(initial.disabled), EditorView.editable.of(!initial.disabled)]),
          hint.current.of(EditorView.contentAttributes.of({ "aria-placeholder": initial.placeholderText })),
          EditorView.contentAttributes.of({ "aria-label": initial.label, "aria-multiline": "true" }),
          Prec.highest(EditorView.domEventHandlers({
            keydown(event) { latest.current.onKeyDown(event); return event.defaultPrevented; },
            paste(event) { latest.current.onPaste(event); return event.defaultPrevented; },
          })),
          EditorView.updateListener.of(update => {
            const caret = update.state.selection.main.from;
            if (update.docChanged && !update.transactions.some(tr => tr.annotation(Transaction.userEvent) === "composer.sync")) {
              latest.current.onChange(update.state.doc.toString(), caret);
            } else if (update.selectionSet && !update.docChanged) latest.current.onCaret(caret);
          }),
        ],
      }),
    });
    view.dispatch({ selection: view.state.selection });
    editorRef.current = view;
    return () => { editorRef.current = null; view.destroy(); };
  }, [editorRef]);

  useLayoutEffect(() => {
    const view = editorRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value },
      annotations: Transaction.userEvent.of("composer.sync") });
  }, [editorRef, value]);
  useLayoutEffect(() => {
    editorRef.current?.dispatch({ effects: [
      editability.current.reconfigure([EditorState.readOnly.of(disabled), EditorView.editable.of(!disabled)]),
      hint.current.reconfigure(EditorView.contentAttributes.of({ "aria-placeholder": placeholderText })),
    ] });
  }, [editorRef, disabled, placeholderText]);

  return <div
    ref={host}
    className="sv-markdown-composer"
    data-empty={value.length === 0 ? "true" : undefined}
    data-focused={focused && !disabled ? "true" : undefined}
    data-placeholder={value.length === 0 ? placeholderText : undefined}
    style={props.style}
    onFocus={() => setFocused(true)}
    onBlur={() => setFocused(false)}
    onClick={() => {
      const view = editorRef.current;
      if (!view || view.state.readOnly || view.state.doc.length !== 0) return;
      if (view.root.activeElement !== view.contentDOM) view.focus();
      setFocused(view.root.activeElement === view.contentDOM);
    }}
    onContextMenu={props.onContextMenu}
  />;
}

export function markdownTextField(view: EditorView): CustomTextField {
  return {
    element: view.contentDOM,
    get value() { return view.state.doc.toString(); },
    get selectionStart() { return view.state.selection.main.from; },
    get selectionEnd() { return view.state.selection.main.to; },
    get disabled() { return view.state.readOnly; },
    get readOnly() { return view.state.readOnly; },
    focus: () => view.focus(),
    setSelectionRange: (from, to) => view.dispatch({ selection: { anchor: from, head: to } }),
    select: () => view.dispatch({ selection: { anchor: 0, head: view.state.doc.length } }),
    replaceSelection: text => { view.focus(); view.dispatch(view.state.replaceSelection(text)); },
  };
}
