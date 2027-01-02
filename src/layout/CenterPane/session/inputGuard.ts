import { installMacTextUndoGuard } from "../../../platform/macTextUndoGuard";
import { installWebkitArrowInputGuard } from "../../../platform/webkitArrowInputGuard";

/**
 * Delegates to the shared WKWebView arrow-control and macOS plain-text undo/redo guards on a
 * subtree root so panes and isolated component tests guard dynamically mounted editors and clean up
 * on unmount.
 */
export function attachChatInputGuard(root: HTMLDivElement | null) {
  if (!root) return;
  const removeArrowGuard = installWebkitArrowInputGuard(root);
  const removeUndoGuard = installMacTextUndoGuard(root);
  return () => {
    removeUndoGuard();
    removeArrowGuard();
  };
}
