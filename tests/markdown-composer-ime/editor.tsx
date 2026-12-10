import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { EditorView } from "@codemirror/view";
import { MarkdownComposer } from "../../src/layout/CenterPane/session/MarkdownComposer";
import "../../src/layout/CenterPane/session/session-view.css";

const events: string[] = [];
for (const name of ["compositionstart", "compositionupdate", "compositionend"]) {
  document.addEventListener(name, event => { if (event.isTrusted) events.push(event.type); }, true);
}

function Fixture() {
  const editor = useRef<EditorView | null>(null);
  const [draft, setDraft] = useState("");
  const [caret, setCaret] = useState(0);
  Object.assign(window, {
    prepare(text: string, anchor: number, head: number) {
      const view = editor.current!;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor, head } });
      view.focus();
      events.length = 0;
    },
    snapshot() {
      const view = editor.current!;
      const range = document.getSelection()!.getRangeAt(0).cloneRange();
      range.selectNodeContents(range.startContainer);
      const rect = range.getBoundingClientRect();
      return {
        text: view.state.doc.toString(), from: view.state.selection.main.from, to: view.state.selection.main.to,
        composing: view.compositionStarted, focused: view.hasFocus, hasGeometry: rect.width > 0 && rect.height > 0,
        events: [...events],
      };
    },
  });
  return <div className="sv-composer"><div className="sv-box">
    <MarkdownComposer editorRef={editor} value={draft} caret={caret} disabled={false}
      placeholderText="Message" label="Markdown" onChange={(text, at) => { setDraft(text); setCaret(at); }}
      onCaret={setCaret} onKeyDown={() => {}} onPaste={() => {}} onContextMenu={() => {}} />
  </div></div>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
