//! Global macOS Undo/Redo routing for native `<input>` and `<textarea>` controls.
//!
//! The desktop macOS Edit menu omits native Undo and Redo items so Cmd+Z and Cmd+Shift+Z reach
//! CodeMirror and Milkdown/ProseMirror JavaScript histories instead of being consumed by AppKit.
//! Without those menu accelerators, WKWebView does not trigger native text undo/redo on plain
//! `<input>` or `<textarea>` fields. Route unhandled Cmd+Z / Cmd+Shift+Z keydowns on editable
//! native text controls to WebKit's editing history via `document.execCommand`.

import { IS_MAC } from "../hooks/shortcutRegistry";
import { isImeComposing } from "../hooks/textInputGuards";

const TEXT_INPUT_TYPES = new Set([
  "text",
  "search",
  "url",
  "tel",
  "email",
  "password",
  "number",
]);

function resolveTarget(event: Event): HTMLElement | null {
  const raw = typeof event.composedPath === "function" ? event.composedPath()[0] ?? event.target : event.target;
  if (raw instanceof HTMLElement) return raw;
  if (raw instanceof Node) return raw.parentElement;
  return null;
}

function isEligibleNativeTextControl(el: HTMLElement | null): boolean {
  if (!el) return false;
  // Leave xterm's hidden helper textarea untouched; xterm owns its own keyboard and IME pipeline.
  if (el.classList.contains("xterm-helper-textarea")) return false;
  if (el instanceof HTMLTextAreaElement) {
    return !el.disabled && !el.readOnly;
  }
  if (el instanceof HTMLInputElement) {
    if (el.disabled || el.readOnly) return false;
    return TEXT_INPUT_TYPES.has((el.type || "text").toLowerCase());
  }
  // Contenteditable editors (CodeMirror, Milkdown/ProseMirror) manage their own history keymaps.
  return false;
}

/**
 * Installs a bubble-phase `keydown` listener that forwards unhandled macOS Cmd+Z / Cmd+Shift+Z on
 * plain native text fields to `document.execCommand("undo" | "redo")`. Running in bubble phase lets
 * global capture-phase shortcuts and component-specific `onKeyDown` handlers take precedence via
 * `preventDefault()`.
 */
export function installMacTextUndoGuard(root: EventTarget | null = document): () => void {
  if (!root) return () => {};
  const onKeyDown = (raw: Event) => {
    if (!IS_MAC) return;
    const event = raw as KeyboardEvent;
    if (event.defaultPrevented || isImeComposing(event)) return;
    if (!event.metaKey || event.ctrlKey || event.altKey || event.key.toLowerCase() !== "z") return;
    if (!isEligibleNativeTextControl(resolveTarget(event))) return;
    event.preventDefault();
    document.execCommand?.(event.shiftKey ? "redo" : "undo");
  };
  root.addEventListener("keydown", onKeyDown);
  return () => root.removeEventListener("keydown", onKeyDown);
}
