//! Confirmation dialog shown when the background keep-alive limit is exceeded and every background tab is active.
//! Since all of them are working or awaiting a response, none may be terminated silently (see the null branch of
//! pickEvictTab in termStore). List every background tab and let the user choose which to end, initially selecting
//! the one that entered the background earliest. If any background tab is inactive, skip this dialog: terminate
//! it automatically and report the action in the status bar through liveEvictNotice.

import { useState } from "react";
import { cn } from "@/lib/utils";
import { SessionStatusBadge } from "../../components/SessionStatusBadge";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { useT } from "../../i18n";
import { useSuspendNativeViews } from "../../hooks/nativeViewSuspend";
import { useTermStore } from "../../store/termStore";
import { collectSessionIds } from "./paneTree";

export function LiveTabsOverLimitDialog() {
  const t = useT();
  const liveEvictAsk = useTermStore((s) => s.liveEvictAsk);
  const liveTabs = useTermStore((s) => s.liveTabs);
  const maxLiveTabs = useTermStore((s) => s.maxLiveTabs);
  const paneTrees = useTermStore((s) => s.paneTrees);
  const sessions = useTermStore((s) => s.sessions);
  const closeLiveTab = useTermStore((s) => s.closeLiveTab);
  const dismissLiveEvictAsk = useTermStore((s) => s.dismissLiveEvictAsk);

  // null means the user has not changed the selection, so default to the earliest background tab. After any user
  // action, even clearing the entire set, honor that explicit selection.
  const [selected, setSelected] = useState<Set<string> | null>(null);

  // Suspend native browser views while the dialog is visible so they cannot cover it (architecture document §17).
  useSuspendNativeViews(Boolean(liveEvictAsk && liveTabs.length > maxLiveTabs));

  if (!liveEvictAsk || liveTabs.length <= maxLiveTabs) return null;

  const selectedIds =
    selected === null
      ? liveTabs.slice(0, 1)
      : liveTabs.filter((tabId) => selected.has(tabId));
  const selectedSet = new Set(selectedIds);

  const toggleSelected = (tabId: string) => {
    setSelected((current) => {
      const next = new Set(current ?? liveTabs.slice(0, 1));
      if (next.has(tabId)) next.delete(tabId);
      else next.add(tabId);
      return next;
    });
  };

  const dismiss = () => {
    setSelected(null);
    dismissLiveEvictAsk();
  };

  const tabSessions = (tabId: string) => {
    const pt = paneTrees[tabId];
    if (!pt) return [];
    return collectSessionIds(pt)
      .map((sid) => sessions.find((s) => s.id === sid))
      .filter((s): s is NonNullable<typeof s> => !!s);
  };

  return (
    <div className="fixed inset-0 z-[300] grid place-items-center bg-black/50 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[70vh] w-[min(440px,calc(100vw-32px))] flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-[var(--sh-shadow-md)]"
      >
        <div className="flex flex-none flex-col gap-1.5 px-4 pb-2.5 pt-4">
          <div className="text-[14px] font-semibold text-foreground">
            {t("overlimit.title", maxLiveTabs)}
          </div>
          <div className="text-[12px] leading-relaxed text-muted-foreground">
            {t("overlimit.body")}
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2">
          {liveTabs.map((tabId, i) => {
            const isSelected = selectedSet.has(tabId);
            const named = tabSessions(tabId);
            return (
              <label
                key={tabId}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-md border px-2.5 py-2 transition-colors select-none",
                  isSelected
                    ? "border-[var(--accent-line)] bg-[var(--accent-soft)]"
                    : "border-transparent hover:bg-accent",
                )}
              >
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => toggleSelected(tabId)}
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  {named.length > 0 ? (
                    named.map((session) => (
                      <span key={session.id} className="flex min-w-0 items-center gap-2.5">
                        <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">
                          {session.name}
                        </span>
                        <SessionStatusBadge sessionId={session.id} />
                      </span>
                    ))
                  ) : (
                    <span className="text-[12.5px] text-foreground">{tabId}</span>
                  )}
                </span>
                {i === 0 && (
                  <Badge variant="secondary" className="flex-none text-[10px]">
                    {t("overlimit.earliest")}
                  </Badge>
                )}
              </label>
            );
          })}
        </div>

        <div className="flex flex-none items-center justify-end gap-2 border-t border-border px-4 py-2.5">
          <Button type="button" variant="outline" size="sm" onClick={dismiss}>
            {t("overlimit.keep")}
          </Button>
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={selectedIds.length === 0}
            onClick={() => {
              for (const tabId of selectedIds) closeLiveTab(tabId);
              dismiss();
            }}
          >
            {t("overlimit.kill")}
          </Button>
        </div>
      </div>
    </div>
  );
}
