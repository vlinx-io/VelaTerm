import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage, deleteMarkupBackward } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, Prec, Transaction } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import type { CustomTextField } from "./useTextFieldMenu";
import { liveMarkdown, markdownNewline } from "./markdownComposerFormatting";

const highlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: "650" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
  { tag: tags.monospace, fontFamily: "var(--chat-code-font)", color: "var(--text)" },
  { tag: tags.quote, color: "var(--text-mid)", fontStyle: "italic" },
  { tag: tags.link, color: "var(--cyan)" },
  { tag: tags.processingInstruction, color: "var(--text-dim)" },
  { tag: tags.list, color: "var(--accent)" },
]);

/** The selected blank line has no glyph geometry. Anchor its caret to the line itself. */
function blankCaretLine(state: EditorState) {
  if (!state.doc.length || !state.selection.main.empty) return null;
  const line = state.doc.lineAt(state.selection.main.head);
  return line.length === 0 ? line.from : null;
}

const blankCaret = Decoration.line({ class: "sv-md-blank-caret" });

// CodeMirror paints the selection and the caret on text lines; blank lines use a line decoration.
const composerSelection = [
  drawSelection({ drawRangeCursor: false }),
  EditorView.decorations.compute(["doc", "selection"], state => {
    const pos = blankCaretLine(state);
    return pos === null ? Decoration.none : Decoration.set([blankCaret.range(pos)]);
  }),
  EditorView.editorAttributes.compute(["doc", "selection"], state => ({
    "data-blank-caret": String(blankCaretLine(state) !== null),
  })),
  EditorView.theme({
    ".cm-cursor": { borderLeftColor: "var(--text)" },
    "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
      backgroundColor: "var(--accent-soft)",
    },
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
          markdown({ base: markdownLanguage, addKeymap: false }), syntaxHighlighting(highlight), liveMarkdown, history(), EditorView.lineWrapping, composerSelection,
          keymap.of([{ key: "Shift-Enter", run: markdownNewline }, { key: "Backspace", run: deleteMarkupBackward }, ...defaultKeymap, ...historyKeymap]),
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
