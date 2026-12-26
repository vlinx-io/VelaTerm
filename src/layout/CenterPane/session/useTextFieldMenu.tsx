import { useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { ContextMenu } from "../../../components/ContextMenu";
import { IS_MAC } from "../../../hooks/shortcutRegistry";
import { useT } from "../../../i18n";
import { platform } from "../../../platform";
import { env } from "../../../platform/env";
import {
  insertPathsIntoTextField,
  isLocalDesktop,
  replaceTextFieldSelection,
  resolveClipboardFiles,
} from "../../../terminal/clipboardFiles";
import { imageFromNativeClipboard } from "../../../terminal/imageInput";

type NativeTextField = HTMLTextAreaElement | HTMLInputElement;
export interface CustomTextField {
  readonly element: HTMLElement;
  readonly value: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  readonly disabled: boolean;
  readonly readOnly: boolean;
  focus(options?: FocusOptions): void;
  setSelectionRange(start: number, end: number): void;
  select(): void;
  replaceSelection(text: string): void;
}
type TextField = NativeTextField | CustomTextField;
const fieldElement = (field: TextField) => "element" in field ? field.element : field;
const canEdit = (field: TextField) => fieldElement(field).isConnected && !field.disabled && !field.readOnly;
const replaceSelection = (field: TextField, text: string) =>
  "element" in field ? field.replaceSelection(text) : replaceTextFieldSelection(field, text);

// Only these types expose a text selection. Password fields stay out so the menu cannot copy a secret.
const TEXT_FIELD = "textarea, input:not([type]), input[type=text], input[type=search], input[type=url], input[type=tel]";

/** The primary-modifier chord, written the way each platform's own menus write it. */
const chord = (key: string) => IS_MAC ? `⌘ ${key}` : `Ctrl+${key}`;

/**
 * Cut, Copy, Paste and Select All for text fields. The application cancels the system context menu
 * everywhere, so without this a field has no pointer route to its clipboard.
 *
 * OS file-clipboard paths are resolved first so files copied in Finder/Explorer insert paths rather than
 * Finder's file-icon bitmap. `onImage` makes Paste accept clipboard images for fields that take attachments.
 */
export function useTextFieldMenu({
  onImage,
  onPaths,
  acceptsImages = Boolean(onImage),
  onCopyFailed,
  customField,
}: {
  onImage?: (file: File) => void;
  onPaths?: (paths: string[]) => void;
  acceptsImages?: boolean;
  onCopyFailed: (message: string) => void;
  customField?: (target: Element) => CustomTextField | null;
}) {
  const t = useT();
  const [menu, setMenu] = useState<{ x: number; y: number; host: Element; field: TextField; start: number; end: number; selected: string } | null>(null);
  const canReadClipboard = env.hasNativeHost || typeof navigator.clipboard?.readText === "function";
  const write = (text: string) => platform.clipboard.writeText(text, { reportFailure: true });
  const copyFailed = () => onCopyFailed(t("common.copyFailed"));
  const paste = async (field: TextField) => {
    if (isLocalDesktop()) {
      const canAttach = Boolean(onImage) && acceptsImages;
      const resolved = await resolveClipboardFiles([], { loadMissingImages: canAttach }).catch(() => null);
      if (resolved) {
        if (!canEdit(field)) return;
        if (canAttach && onImage && resolved.imageFiles.length) {
          for (const image of resolved.imageFiles) onImage(image);
        }
        const paths = canAttach ? resolved.otherPaths : resolved.allPaths;
        if (paths.length) {
          if (onPaths) onPaths(paths);
          else if (!("element" in field)) insertPathsIntoTextField(field, paths);
        }
        return;
      }
    }
    if (onImage && acceptsImages && (env.isTauri || env.isElectron || env.isRemoteWindow || env.hasNativeHost)) {
      const image = await imageFromNativeClipboard().catch(() => null);
      if (image) {
        if (canEdit(field)) onImage(image);
        return;
      }
    }
    const text = await platform.clipboard.readText();
    if (text && canEdit(field)) replaceSelection(field, text);
  };
  return {
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      const target = event.target as Element;
      const field = target.closest<NativeTextField>(TEXT_FIELD) ?? customField?.(target);
      if (!field) return;
      event.preventDefault();
      // A field with its own menu sits inside the pane-wide one; only the innermost may open.
      event.stopPropagation();
      field.focus({ preventScroll: true });
      const start = field.selectionStart ?? 0;
      const end = field.selectionEnd ?? start;
      setMenu({ x: event.clientX, y: event.clientY, host: fieldElement(field).closest("dialog") || document.body, field, start, end, selected: field.value.slice(start, end) });
    },
    textFieldMenu: menu && createPortal(<ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)} items={[
      { label: t("common.cut"), shortcut: chord("X"), disabled: !menu.selected || menu.field.disabled || menu.field.readOnly, onClick: () => {
        const { field, start, end, selected } = menu;
        void write(selected).then(() => {
          // The write can outlast further typing; never delete text that has since changed.
          if (!canEdit(field) || field.value.slice(start, end) !== selected) return;
          field.setSelectionRange(start, end);
          replaceSelection(field, "");
        }).catch(copyFailed);
      } },
      { label: t("common.copy"), shortcut: chord("C"), disabled: !menu.selected, onClick: () => void write(menu.selected).catch(copyFailed) },
      {
        label: t("term.paste"),
        shortcut: chord("V"),
        // Plain HTTP remote access forbids asynchronous clipboard reads; the keyboard shortcut still works there.
        disabled: !canReadClipboard || menu.field.disabled || menu.field.readOnly,
        // A stalled clipboard has already raised the global notice, and anything else reads as empty.
        onClick: () => void paste(menu.field).catch(() => {}),
      },
      { label: t("term.selectAll"), shortcut: chord("A"), disabled: !menu.field.value, onClick: () => { menu.field.focus({ preventScroll: true }); menu.field.select(); } },
    ]} />, menu.host),
  };
}
