//! Shared sidebar order preferences reused by both the filter dropdown and the footer sort popover.

import { useState } from "react";
import { Check } from "lucide-react";
import Icons from "../../components/Icons";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useT } from "../../i18n";
import { useTermStore } from "../../store/termStore";

/** Global sidebar order and display limit toggles shared between the filter and footer menus. */
export function TreeSortSection() {
  const t = useT();
  const sortByActivity = useTermStore((s) => s.sortByActivity);
  const setSortByActivity = useTermStore((s) => s.setSortByActivity);
  const newSessionsAtTop = useTermStore((s) => s.newSessionsAtTop);
  const setNewSessionsAtTop = useTermStore((s) => s.setNewSessionsAtTop);
  const limitSidebarSessions = useTermStore((s) => s.limitSidebarSessions);
  const setLimitSidebarSessions = useTermStore((s) => s.setLimitSidebarSessions);

  return (
    <>
      {/* Sidebar order preferences are global rather than per-view filters, so they do not count toward the filter badge. */}
      <div className="filter-menu-title">{t("tree.sortSection")}</div>
      <button
        type="button"
        aria-pressed={sortByActivity}
        title={t("tree.sortByActivityHint")}
        className={sortByActivity ? "filter-menu-item on" : "filter-menu-item"}
        onClick={() => setSortByActivity(!sortByActivity)}
      >
        <span className="ck">{sortByActivity && <Check className="size-3 text-primary" aria-hidden="true" />}</span>
        <span className="lbl">{t("tree.sortByActivity")}</span>
      </button>
      <button
        type="button"
        aria-pressed={newSessionsAtTop}
        className={newSessionsAtTop ? "filter-menu-item on" : "filter-menu-item"}
        onClick={() => setNewSessionsAtTop(!newSessionsAtTop)}
      >
        <span className="ck">{newSessionsAtTop && <Check className="size-3 text-primary" aria-hidden="true" />}</span>
        <span className="lbl">{t("tree.newSessionsAtTop")}</span>
      </button>
      <button
        type="button"
        aria-pressed={limitSidebarSessions}
        className={limitSidebarSessions ? "filter-menu-item on" : "filter-menu-item"}
        onClick={() => setLimitSidebarSessions(!limitSidebarSessions)}
      >
        <span className="ck">{limitSidebarSessions && <Check className="size-3 text-primary" aria-hidden="true" />}</span>
        <span className="lbl">{t("tree.limitSidebarSessions")}</span>
      </button>
    </>
  );
}

/** Footer sort trigger that opens a popover with the shared sidebar order section. */
export function TreeSortMenu() {
  const t = useT();
  const sortByActivity = useTermStore((s) => s.sortByActivity);
  const newSessionsAtTop = useTermStore((s) => s.newSessionsAtTop);
  const limitSidebarSessions = useTermStore((s) => s.limitSidebarSessions);
  const [open, setOpen] = useState(false);
  const active = sortByActivity || newSessionsAtTop || limitSidebarSessions;

  return (
    <div className="filter-wrap">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={
              "icon-btn sm sidebar-tree-sort-activity" +
              (active ? " on" : "")
            }
            title={t("tree.sortSection")}
            aria-label={t("tree.sortSection")}
            aria-expanded={open}
            onClick={(event) => event.stopPropagation()}
          >
            <Icons.sortActivity size={16} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          sideOffset={5}
          collisionPadding={8}
          className="filter-menu max-h-[calc(100dvh-16px)] w-[200px] overflow-y-auto p-1"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onClick={(event) => event.stopPropagation()}
        >
          <TreeSortSection />
        </PopoverContent>
      </Popover>
    </div>
  );
}
