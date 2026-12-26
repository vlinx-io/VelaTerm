//! Full-screen mobile drawer wrapping desktop TaskView for Antigravity, Claude, and OpenCode
//! subagents and background tasks. Integrates with `useMobileBackClaim` so hardware/gesture
//! Back cleanly closes the task view and returns to the parent conversation.

import { useCallback } from "react";
import { Backdrop } from "../components/Backdrop";
import { useT } from "../i18n";
import { TaskView } from "../layout/CenterPane/session/TaskView";
import { useTermStore } from "../store/termStore";
import { useMobileBackClaim } from "./backStack";

export function MobileTaskSheet({ sessionId }: { sessionId: string | null }) {
  const t = useT();
  const activeTaskTab = useTermStore((s) => {
    const tab = s.activeTabId ? s.taskTabs?.[s.activeTabId] : undefined;
    if (!tab) return null;
    if (sessionId && tab.sessionId !== sessionId) return null;
    return tab;
  });
  const closeTab = useTermStore((s) => s.closeTab);

  const dismiss = useCallback(() => {
    if (!activeTaskTab) return;
    closeTab(activeTaskTab.id);
  }, [activeTaskTab, closeTab]);

  useMobileBackClaim(
    () => {
      if (!activeTaskTab) return false;
      dismiss();
      return true;
    },
    activeTaskTab !== null,
  );

  if (!activeTaskTab) return null;

  const title =
    activeTaskTab.title?.trim() ||
    activeTaskTab.seed?.description?.trim() ||
    activeTaskTab.seed?.task_type?.replace(/_/g, " ") ||
    t("chat.tasks.label");

  return (
    <Backdrop onClose={dismiss} zIndex={58}>
      <section
        className="m-task-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="m-header">
          <button type="button" className="m-back" onClick={dismiss}>
            {t("mobile.back")}
          </button>
          <span className="m-title">{title}</span>
        </header>
        <div className="m-task-body">
          <TaskView key={activeTaskTab.id} tab={activeTaskTab} hidden={false} />
        </div>
      </section>
    </Backdrop>
  );
}
