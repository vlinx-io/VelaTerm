import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage, deleteMarkupBackward } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState, Prec, Transaction } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { isImeComposing } from "../../../hooks/textInputGuards";
import type { CustomTextField } from "./useTextFieldMenu";
import { liveMarkdown, markdownNewline, leaveCodeBlock, composerMarkdownConfig, composerIsComposing } from "./markdownComposerFormatting";
import { languages } from "@codemirror/language-data";
import { vlxHighlight } from "../doc/docHighlight";
import { hasDraggedFiles } from "../fileDrop";

const IME_ENTER_REPLAY_WINDOW_MS = 16;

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

export type MarkdownComposerProps = {
  editorRef: RefObject<EditorView | null>;
  value: string;
  caret: number;
  disabled: boolean;
  placeholderText: string;
  title?: string;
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
  const latest = useRef(props);
  latest.current = props;
  const editability = useRef(new Compartment());
  const hint = useRef(new Compartment());
  const imeKeydownAt = useRef<number | null>(null);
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
          markdown({ base: markdownLanguage, codeLanguages: languages, addKeymap: false, extensions: composerMarkdownConfig }),
          syntaxHighlighting(highlight),
          syntaxHighlighting(vlxHighlight),
          liveMarkdown,
          history(),
          EditorView.lineWrapping,
          composerIsComposing.of(() => editorRef.current?.compositionStarted ?? false),
          keymap.of([
            { key: "ArrowDown", run: leaveCodeBlock },
            { key: "Shift-Enter", run: markdownNewline },
            { key: "Backspace", run: deleteMarkupBackward },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          editability.current.of([EditorState.readOnly.of(initial.disabled), EditorView.editable.of(!initial.disabled)]),
          hint.current.of(EditorView.contentAttributes.of({ "aria-placeholder": initial.placeholderText })),
          EditorView.contentAttributes.of({ "aria-label": initial.label, "aria-multiline": "true" }),
          Prec.highest(EditorView.domEventHandlers({
            keydown(event) { latest.current.onKeyDown(event); return event.defaultPrevented; },
            paste(event) { latest.current.onPaste(event); return event.defaultPrevented; },
            drop(event) {
              // Keep CodeMirror from inserting raw text/plain or reading dropped files when the composer handles them.
              return hasDraggedFiles(event.dataTransfer) || Boolean(event.dataTransfer?.files?.length);
            },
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
    // Apply the same hidden-fence selection rules when opening an existing draft.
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
    title={props.title}
    data-placeholder={value.length === 0 ? placeholderText : undefined}
    style={props.style}
    onKeyDownCapture={event => {
      // WebKitGTK can replay an IME-handled Enter immediately after compositionend. Its timestamp
      // can differ slightly from the 229 keydown, and CodeMirror may still be flushing the commit.
      if (event.key === "Enter" && !isImeComposing(event) &&
          imeKeydownAt.current !== null && Math.abs(event.nativeEvent.timeStamp - imeKeydownAt.current) <= IME_ENTER_REPLAY_WINDOW_MS) {
        imeKeydownAt.current = null;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      // Let the browser handle IME keys before chat shortcuts or editor keymaps can consume them.
      if (isImeComposing(event) || editorRef.current?.compositionStarted) {
        if (event.key === "Unidentified" && event.keyCode === 229) imeKeydownAt.current = event.nativeEvent.timeStamp;
        event.stopPropagation();
        return;
      }
      imeKeydownAt.current = null;
    }}
    onKeyUpCapture={() => { imeKeydownAt.current = null; }}
    onBlurCapture={() => { imeKeydownAt.current = null; }}
    onClick={() => {
      const view = editorRef.current;
      if (!view || view.state.readOnly || view.state.doc.length !== 0) return;
      if (view.root.activeElement !== view.contentDOM) view.focus();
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
    replaceSelection(text) {
      view.focus();
      view.dispatch({ ...view.state.replaceSelection(text), userEvent: text ? "input.paste" : "delete.cut" });
    },
  };
}
