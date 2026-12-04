//! Thin wrapper around Milkdown Crepe: lifecycle, edit notifications, and Markdown access.
//!
//! defaultValue initializes the document; companion source updates use minimal ProseMirror transactions.

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { Crepe } from "@milkdown/crepe";
import "@milkdown/crepe/theme/common/style.css";
import { editorViewCtx, parserCtx } from "@milkdown/kit/core";
import { headingIdGenerator } from "@milkdown/kit/preset/commonmark";
import { blockConfig } from "@milkdown/kit/plugin/block";
import { $prose } from "@milkdown/kit/utils";
import type { EditorView } from "@milkdown/kit/prose/view";
import { Slice } from "@milkdown/kit/prose/model";
import { Plugin, TextSelection } from "@milkdown/kit/prose/state";
import { syntaxHighlighting } from "@codemirror/language";
import { vlxHighlight } from "./docHighlight";
import { t } from "../../../i18n";
import { EMPTY_STATUS, type DocSearchControl } from "./docSearch";
import {
  pmApply,
  pmClear,
  pmNext,
  pmPrev,
  pmReplace,
  pmReplaceAll,
  pmSearchPlugin,
} from "./pmSearch";
import { pmMermaidPlugin } from "./pmMermaid";
import { pmHtmlAnchorPlugin } from "./pmHtmlAnchor";
import { onUploadDocImage, proxyDocImageURL } from "./docImageIO";
import { stripImageRatioAlt } from "./docImage";
import { replaceChangedContent, withHeadingIds } from "./milkdownSync";
import {
  autoPairPlugin,
  focusBlockPlugin,
  linkClickPlugin,
  refreshWritingModes,
  typewriterPlugin,
  typoraKeymap,
} from "./pmTypora";
import { headingSlug, resolveDocLink } from "./docLinks";
import { anchorAt, resolveAnchor, type ReadingAnchor } from "./readingAnchor";
import { docKindOf } from "../../../store/docTab";
import { useTermStore } from "../../../store/termStore";
import { env, platform } from "../../../platform";
import { safeError } from "../../../ipc/diagnosticSafety";

/** Localize Crepe's slash menu, placeholders, and link/image/code widgets. Capture the current locale
 * at mount; DocView rebuilds the editor by key instead of hot-switching it. docPath locates pasted
 * image storage and resolves rendering paths. */
export const crepeFeatureConfigs = (docPath: string, textOnly: boolean) => ({
  // Use the native caret instead of prosemirror-virtual-cursor: our theme sets caret-color with
  // higher specificity than virtual-cursor's transparent override (which left both a gray virtual
  // bar and the native caret visible simultaneously), and native carets track WKWebView IME cleanly.
  [Crepe.Feature.Cursor]: {
    virtual: false,
  },
  [Crepe.Feature.Placeholder]: {
    text: t("crepe.placeholder"),
    mode: "block" as const,
  },
  [Crepe.Feature.BlockEdit]: {
    textGroup: {
      label: t("crepe.textGroup"),
      text: { label: t("crepe.paragraph") },
      h1: { label: t("crepe.h1") },
      h2: { label: t("crepe.h2") },
      h3: { label: t("crepe.h3") },
      h4: { label: t("crepe.h4") },
      h5: { label: t("crepe.h5") },
      h6: { label: t("crepe.h6") },
      quote: { label: t("crepe.quote") },
      divider: { label: t("crepe.divider") },
    },
    listGroup: {
      label: t("crepe.listGroup"),
      bulletList: { label: t("crepe.bulletList") },
      orderedList: { label: t("crepe.orderedList") },
      taskList: { label: t("crepe.taskList") },
    },
    advancedGroup: {
      label: t("crepe.advancedGroup"),
      image: textOnly ? null : { label: t("crepe.image") },
      codeBlock: { label: t("crepe.codeBlock") },
      table: { label: t("crepe.table") },
      math: { label: t("crepe.math") },
    },
  },
  [Crepe.Feature.LinkTooltip]: {
    inputPlaceholder: t("crepe.linkPlaceholder"),
  },
  [Crepe.Feature.ImageBlock]: {
    inlineUploadButton: t("crepe.upload"),
    inlineUploadPlaceholderText: t("crepe.orPasteImageLink"),
    blockUploadButton: t("crepe.uploadImage"),
    blockUploadPlaceholderText: t("crepe.orPasteImageLink"),
    blockCaptionPlaceholderText: t("crepe.imageCaption"),
    blockConfirmButton: t("crepe.confirm"),
    // Top-level onUpload/proxyDomURL covers both inline and block images through Crepe's fallback.
    onUpload: (file: File) => textOnly ? Promise.reject(new Error(t("memory.invalid"))) : onUploadDocImage(file, docPath),
    proxyDomURL: (url: string) => textOnly ? "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" : proxyDocImageURL(url, docPath),
  },
  [Crepe.Feature.CodeMirror]: {
    theme: syntaxHighlighting(vlxHighlight),
    searchPlaceholder: t("crepe.searchLanguage"),
    noResultText: t("crepe.noResult"),
    copyText: t("common.copy"),
    previewToggleText: (previewOnly: boolean) =>
      previewOnly ? t("crepe.edit") : t("crepe.collapse"),
  },
});

export interface WysiwygHandle {
  /** Restore keyboard focus without changing the current selection. */
  focus: () => void;
  /** Return the current Markdown serialization, or null before the editor is ready. */
  getMarkdown: () => string | null;
  /** Apply companion Markdown with a minimal ProseMirror transaction. */
  setMarkdown: (markdown: string) => void;
  /** Insert Markdown at the current selection, parsing it into ProseMirror nodes. */
  insertText: (markdown: string) => void;
  scrollToHeading: (index: number) => void;
  /** Return current HTML for printing/PDF export, or null before the editor is ready. */
  getHtml: () => string | null;
  /** Shared find/replace controls, effective after the ProseMirror view is ready. */
  search: DocSearchControl;
  /** Position the caret from an editor-gutter click, preserving the anchor for Shift-click. */
  placeCaret: (x: number, y: number, extend: boolean) => void;
  /** Reading position inside `scroller`: the caret when it is on screen, otherwise the top line. */
  readingAnchor: (scroller: HTMLElement) => ReadingAnchor | null;
  /** Scroll `scroller` so the anchor sits at its recorded height, moving the caret there if it was the caret. */
  revealAnchor: (scroller: HTMLElement, anchor: ReadingAnchor) => void;
  /** Toggle focus mode and typewriter mode. */
  setWritingModes: (modes: WritingModes) => void;
}

export interface WritingModes {
  focus: boolean;
  typewriter: boolean;
}

/** Top-level blocks with their heading flag and on-screen box. */
function topBlocks(view: EditorView) {
  const blocks: { pos: number; heading: boolean; rect: DOMRect | null }[] = [];
  view.state.doc.forEach((node, offset) => {
    const dom = view.nodeDOM(offset);
    blocks.push({
      pos: offset,
      heading: node.type.name === "heading",
      rect: dom instanceof HTMLElement ? dom.getBoundingClientRect() : null,
    });
  });
  return blocks;
}

/** Follow a Cmd/Ctrl+clicked link: in-document anchors scroll, external URLs open in the browser. */
function followLink(view: EditorView, href: string, docPath: string) {
  const target = resolveDocLink(href, docPath);
  if (!target) return;
  if (target.kind === "external") {
    void platform.opener.openExternal(target.url).catch((error: unknown) => {
      console.warn("[doc] failed to open link", safeError(error));
    });
    return;
  }
  if (target.kind === "anchor") {
    const id = target.id;
    const slug = headingSlug(id);
    let found: number | null = null;
    view.state.doc.descendants((node, pos) => {
      if (found != null) return false;
      if (node.type.name === "heading" && (node.attrs.id === id || headingSlug(node.textContent) === slug)) found = pos;
      return true;
    });
    // Explicit HTML anchors such as <a id="x"></a> or <a name="x">.
    const element = found == null
      ? view.dom.querySelector(`[id="${CSS.escape(id)}"], [name="${CSS.escape(id)}"]`)
      : view.nodeDOM(found);
    if (element instanceof HTMLElement) element.scrollIntoView({ block: "start" });
    if (found != null) {
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(found + 1))));
      view.focus();
    }
    return;
  }
  const kind = docKindOf(target.path);
  // Files the document viewer cannot show go to the system's default application on a local desktop.
  if (kind === "code" && (env.isTauri || env.isElectron)) {
    void platform.opener.openPath(target.path).catch((error: unknown) => {
      console.warn("[doc] failed to open linked file", safeError(error));
    });
    return;
  }
  useTermStore.getState().openDocTab(target.path);
}

export const WysiwygEditor = forwardRef<
  WysiwygHandle,
  {
    defaultValue: string;
    /** Current absolute document path, empty for drafts; used for sibling assets and relative images. */
    docPath: string;
    /** Called after genuine user edits so DocView can mark dirty and decide persistence. */
    onEdited: () => void;
    /** Prevent document image reads and uploads for text-only knowledge entries. */
    textOnly?: boolean;
    onReady?: () => void;
    onError?: (error: unknown) => void;
  }
>(function WysiwygEditor({ defaultValue, docPath, onEdited, textOnly = false, onReady, onError }, ref) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const crepeRef = useRef<Crepe | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  // markdownUpdated before create() completes is parser/normalization initialization noise, not user editing.
  const readyRef = useRef(false);
  const syncingRef = useRef(false);
  const lifecycleRef = useRef({ onReady, onError });
  lifecycleRef.current = { onReady, onError };
  const onEditedRef = useRef(onEdited);
  onEditedRef.current = onEdited;
  const modesRef = useRef<WritingModes>({ focus: false, typewriter: false });
  const docPathRef = useRef(docPath);
  docPathRef.current = docPath;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const crepe = new Crepe({
      root,
      defaultValue,
      featureConfigs: crepeFeatureConfigs(docPath, textOnly),
    });
    // Register find/replace before create(), the stable Milkdown pattern versus mutating state afterward.
    crepe.editor.use($prose(() => pmSearchPlugin()));
    // Mermaid plugin renders decorations below fenced blocks without changing document serialization.
    crepe.editor.use($prose(() => pmMermaidPlugin()));
    // Empty HTML anchors such as `<a id="x"></a>` are hidden rather than shown as literal tags.
    crepe.editor.use($prose(() => pmHtmlAnchorPlugin()));
    // Typora-style shortcuts, pairing, link following, and writing modes. $prose plugins precede
    // Milkdown's keymap, so these bindings win over its defaults for the same keys.
    crepe.editor.use($prose(ctx => typoraKeymap(ctx)));
    crepe.editor.use($prose(() => autoPairPlugin()));
    crepe.editor.use($prose(() => linkClickPlugin(href => {
      if (viewRef.current) followLink(viewRef.current, href, docPathRef.current);
    })));
    crepe.editor.use($prose(() => focusBlockPlugin(() => modesRef.current.focus)));
    crepe.editor.use($prose(() => typewriterPlugin(
      () => modesRef.current.typewriter,
      () => root.parentElement,
    )));
    // The block handle hit-tests the editor's horizontal center at the pointer's height. When an inline
    // atom (inline HTML, an image) sits there, the handle anchors to it and lands mid-line; resolving
    // inline nodes to their enclosing block keeps it in the left gutter. Runs after Crepe's own config.
    crepe.editor.config(ctx => ctx.update(blockConfig.key, config => ({
      ...config,
      filterNodes: (pos, node) => !node.isInline && config.filterNodes(pos, node),
    })));
    // Observe transactions immediately without serializing the document on every keystroke.
    crepe.editor.use($prose(() => new Plugin({
      view: () => ({
        update(view, previous) {
          if (!readyRef.current || syncingRef.current || view.state.doc.eq(previous.doc)) return;
          if (root.contains(document.activeElement)) onEditedRef.current();
        },
      }),
    })));
    crepeRef.current = crepe;
    let disposed = false;
    void crepe.create().then(() => {
      if (disposed) return;
      readyRef.current = true;
      // Retain the active view for search controls; the plugin was registered before create().
      crepe.editor.action((ctx) => {
        viewRef.current = ctx.get(editorViewCtx);
      });
      lifecycleRef.current.onReady?.();
    }).catch(error => { if (!disposed) lifecycleRef.current.onError?.(error); });
    return () => {
      disposed = true;
      readyRef.current = false;
      viewRef.current = null;
      crepeRef.current = null;
      // Guard destruction because occasional ProseMirror teardown races must not interrupt React unmount.
      try {
        void crepe.destroy();
      } catch {
        /* Defensive fallback. */
      }
    };
    // Create once per mount; the parent changes key only for reloads or initialization retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    setMarkdown: (markdown) => {
      const crepe = crepeRef.current;
      const view = viewRef.current;
      if (!crepe || !view || !readyRef.current) return;
      crepe.editor.action(ctx => {
        const next = ctx.get(parserCtx)(markdown);
        if (!next) return;
        const normalized = withHeadingIds(next, ctx.get(headingIdGenerator.key));
        const transaction = replaceChangedContent(view.state.tr, normalized);
        if (!transaction) return;
        syncingRef.current = true;
        try { view.dispatch(transaction); } finally { syncingRef.current = false; }
      });
    },
    scrollToHeading: index => {
      rootRef.current?.querySelectorAll<HTMLElement>(".ProseMirror :is(h1,h2,h3,h4,h5,h6)")[index]?.scrollIntoView({ block: "start" });
    },
    insertText: markdown => {
      const crepe = crepeRef.current;
      const view = viewRef.current;
      if (!crepe || !view || !readyRef.current) return;
      crepe.editor.action(ctx => {
        const parsed = ctx.get(parserCtx)(markdown);
        if (!parsed) return;
        const transaction = view.state.tr.replaceSelection(new Slice(parsed.content, 0, 0)).scrollIntoView();
        view.dispatch(transaction);
      });
    },
    placeCaret: (x, y, extend) => {
      const view = viewRef.current;
      if (!view) return;
      const rect = view.dom.getBoundingClientRect();
      const hit = view.posAtCoords({
        left: Math.min(Math.max(x, rect.left + 1), rect.right - 1),
        top: Math.min(Math.max(y, rect.top + 1), rect.bottom - 1),
      });
      const doc = view.state.doc;
      const pos = hit?.pos ?? (y < rect.top ? 0 : doc.content.size);
      const near = TextSelection.near(doc.resolve(pos));
      const selection = extend
        ? TextSelection.between(doc.resolve(view.state.selection.anchor), near.$head)
        : near;
      view.dispatch(view.state.tr.setSelection(selection).scrollIntoView());
      view.focus();
    },
    readingAnchor: scroller => {
      const view = viewRef.current;
      if (!view) return null;
      const box = scroller.getBoundingClientRect();
      const blocks = topBlocks(view);
      let y = box.top + 1;
      let caret = false;
      try {
        const coords = view.coordsAtPos(view.state.selection.head);
        if (coords.top >= box.top && coords.bottom <= box.bottom) {
          y = coords.top;
          caret = true;
        }
      } catch {
        /* Fall back to the viewport top when the caret has no coordinates. */
      }
      let index = blocks.findIndex(block => block.rect && block.rect.bottom > y);
      if (index < 0) index = blocks.length - 1;
      const rect = blocks[index]?.rect;
      const fraction = rect && rect.height > 0 ? Math.min(1, Math.max(0, (y - rect.top) / rect.height)) : 0;
      return anchorAt(blocks.map(block => block.heading), index, fraction, y - box.top, caret);
    },
    revealAnchor: (scroller, anchor) => {
      const view = viewRef.current;
      if (!view) return;
      const blocks = topBlocks(view);
      const { index, fraction } = resolveAnchor(blocks.map(block => block.heading), anchor);
      const rect = blocks[index]?.rect;
      if (!rect) return;
      const y = rect.top + fraction * rect.height;
      scroller.scrollTop += y - (scroller.getBoundingClientRect().top + anchor.offset);
      if (!anchor.caret) return;
      const after = view.nodeDOM(blocks[index].pos);
      const box = after instanceof HTMLElement ? after.getBoundingClientRect() : rect;
      const hit = view.posAtCoords({ left: box.left + 1, top: Math.min(box.bottom - 1, box.top + fraction * box.height) });
      const pos = hit?.pos ?? blocks[index].pos + 1;
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(pos))));
    },
    setWritingModes: modes => {
      modesRef.current = modes;
      if (viewRef.current && readyRef.current) refreshWritingModes(viewRef.current);
    },
    getMarkdown: () => {
      const crepe = crepeRef.current;
      if (!crepe || !readyRef.current) return null;
      try {
        return stripImageRatioAlt(crepe.getMarkdown());
      } catch {
        return null;
      }
    },
    getHtml: () => {
      if (!viewRef.current || !readyRef.current) return null;
      // The `.ProseMirror` editor node's innerHTML is the rendered HTML.
      return viewRef.current.dom.innerHTML;
    },
    search: {
      apply: (o) =>
        viewRef.current ? pmApply(viewRef.current, o.query, o.caseSensitive) : EMPTY_STATUS,
      next: () => (viewRef.current ? pmNext(viewRef.current) : EMPTY_STATUS),
      prev: () => (viewRef.current ? pmPrev(viewRef.current) : EMPTY_STATUS),
      replace: (txt) => (viewRef.current ? pmReplace(viewRef.current, txt) : EMPTY_STATUS),
      replaceAll: (txt) => (viewRef.current ? pmReplaceAll(viewRef.current, txt) : EMPTY_STATUS),
      clear: () => {
        if (viewRef.current) pmClear(viewRef.current);
      },
    },
  }));

  return <div className="docview-wysiwyg" ref={rootRef} />;
});
