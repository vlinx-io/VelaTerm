import { createContext, useContext, useEffect, useState, type ClipboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ContextMenu } from "../../../components/ContextMenu";
import { useT } from "../../../i18n";
import { platform } from "../../../platform";
import { copyAttributes, createMessageSelectionClipboardContent, type MessageClipboardContent } from "./selectionCopy";

/** Optional callback provided by an interactive conversation pane to quote selected Markdown into the composer. */
export const MessageQuoteContext = createContext<((markdown: string) => void) | null>(null);

/** Format a Markdown selection as a standard blockquote, keeping empty lines inside the quote block. */
export function formatQuotedMarkdown(markdown: string): string {
  const normalized = markdown.replace(/\r\n?/g, "\n").replace(/^\n+|\n+$/g, "");
  if (!normalized.trim()) return "";
  return normalized
    .split("\n")
    .map((line) => (line.trim().length === 0 ? ">" : `> ${line}`))
    .join("\n");
}

/** Append a quoted Markdown snippet onto the current composer draft, separated by blank lines. */
export function appendQuotedDraft(draft: string, markdown: string): string {
  const quoted = formatQuotedMarkdown(markdown);
  if (!quoted) return draft;
  const trimmed = draft.replace(/\s+$/, "");
  return trimmed.length === 0 ? `${quoted}\n\n` : `${trimmed}\n\n${quoted}\n\n`;
}

/** Copy message content from its Markdown semantics instead of the layout DOM's block separators. */
export function handleMessageCopy(event: ClipboardEvent<HTMLElement>) {
  const content = createMessageSelectionClipboardContent(window.getSelection(), event.currentTarget);
  if (!content) return;
  event.preventDefault();
  event.clipboardData.setData("text/plain", content.plainText);
  event.clipboardData.setData("text/html", content.html);
}

/**
 * Right-click menu for one message body: a selection copies as displayed, copies as Markdown source, or
 * quotes into the reply composer, and `wholeText`, when given, offers the entire message whether or not
 * anything is selected.
 */
export function useMessageCopyMenu(wholeText?: string) {
  const t = useT();
  const onQuote = useContext(MessageQuoteContext);
  const [menu, setMenu] = useState<{ x: number; y: number; host: Element; content: MessageClipboardContent | null; whole?: string } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setMenu(null);
      }
    };
    document.addEventListener("keydown", dismiss, true);
    return () => document.removeEventListener("keydown", dismiss, true);
  }, [menu]);
  const write = (text: string) => {
    setError(false);
    void platform.clipboard.writeText(text, { reportFailure: true }).catch(() => setError(true));
  };
  return {
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      // Text fields keep their own editing behavior.
      if ((event.target as Element).closest("textarea, input")) return;
      const content = createMessageSelectionClipboardContent(window.getSelection(), event.currentTarget);
      if (!content && !wholeText) return;
      event.preventDefault();
      setMenu({ x: event.clientX, y: event.clientY, host: event.currentTarget.closest("dialog") || document.body, content, whole: wholeText });
    },
    copyMenu: <>
      {menu && createPortal(<ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
        ...(menu.content ? [
          // The menu keeps the DOM selection, so a native copy reaches `handleMessageCopy` with both flavors.
          { label: t("common.copy"), onClick: () => {
            setError(false);
            if (!document.execCommand("copy")) write(menu.content!.plainText);
          } },
          { label: t("chat.copyAsMarkdown"), onClick: () => write(menu.content!.markdown) },
          ...(onQuote && menu.content.markdown.trim() ? [{
            label: t("chat.quoteSelection"),
            onClick: () => onQuote(menu.content!.markdown),
          }] : []),
          ...(menu.whole ? [{ label: "", separator: true }] : []),
        ] : []),
        ...(menu.whole ? [{ label: t("chat.copyEntireMessage"), onClick: () => write(menu.whole!) }] : []),
      ]} />, menu.host)}
      {error && <span role="alert" {...copyAttributes.ignore}>{t("common.copyFailed")}</span>}
    </>,
  };
}
