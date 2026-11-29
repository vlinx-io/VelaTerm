//! In-session mobile quick switcher bottom sheet and attention counter.
//!
//! Lets users inside `TerminalPage` or `ChatPane` immediately see when other sessions enter
//! `asking` (awaiting input/approval) or `unread` (new reply), and jump across active sessions
//! using `replace` history navigation so `< Back` still returns to `SessionListPage` in one step.

import { useMemo, useState } from "react";
import { Backdrop } from "../components/Backdrop";
import Icons from "../components/Icons";
import { StatusIndicator } from "../components/StatusIndicator";
import { useT } from "../i18n";
import { SessionKindIcon } from "../layout/sessionViewers/sessionMeta";
import { normalizeMark } from "../marks";
import { useTermStore } from "../store/termStore";
import { effectiveStatus, type Group, type Project, type Session } from "../types";
import { useMobileBackClaim } from "./backStack";
import { triggerHaptic } from "./haptics";
import { mobileNotifications } from "./nativeNotifications";
import { navigateMobileSession } from "./sessionNavigation";

export interface AttentionSummary {
  count: number;
  hasAsking: boolean;
}

/** Counts non-current sessions that require user attention (`asking` or unread notification). */
export function useOtherAttentionSummary(currentSessionId: string): AttentionSummary {
  const sessions = useTermStore((s) => s.sessions);
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications);

  return useMemo(() => {
    let count = 0;
    let hasAsking = false;
    for (const s of sessions ?? []) {
      if (s.id === currentSessionId || s.kind === "browser") continue;
      const st = effectiveStatus(runtimes?.[s.id]);
      const unread = Boolean(notifications && s.id in notifications);
      if (st === "asking" || unread) {
        count++;
        if (st === "asking") hasAsking = true;
      }
    }
    return { count, hasAsking };
  }, [currentSessionId, notifications, runtimes, sessions]);
}

function buildLocationLabel(
  session: Session,
  projectById: Map<string, Project>,
  groupById: Map<string, Group>,
): string {
  const parts: string[] = [];
  const proj = projectById.get(session.projectId);
  if (proj) parts.push(proj.name);
  if (session.groupId) {
    const grpChain: string[] = [];
    let cur = groupById.get(session.groupId);
    let guard = 0;
    while (cur && guard++ < 16) {
      grpChain.unshift(cur.name);
      cur = cur.parentGroupId ? groupById.get(cur.parentGroupId) : undefined;
    }
    parts.push(...grpChain);
  }
  return parts.join(" / ");
}

export function MobileQuickSwitcherSheet({
  open,
  currentSessionId,
  onClose,
}: {
  open: boolean;
  currentSessionId: string;
  onClose: () => void;
}) {
  const t = useT();
  const sessions = useTermStore((s) => s.sessions);
  const projects = useTermStore((s) => s.projects);
  const groups = useTermStore((s) => s.groups);
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications);
  const clearNotification = useTermStore((s) => s.clearNotification);
  const [query, setQuery] = useState("");

  useMobileBackClaim(
    () => {
      onClose();
      return true;
    },
    open,
  );

  const sections = useMemo(() => {
    if (!open) return { attention: [], active: [], others: [], locationById: new Map<string, string>() };
    const projectById = new Map((projects ?? []).map((p) => [p.id, p]));
    const groupById = new Map((groups ?? []).map((g) => [g.id, g]));
    const locationById = new Map<string, string>();
    const q = query.trim().toLowerCase();

    const attention: Session[] = [];
    const active: Session[] = [];
    const others: Session[] = [];

    for (const s of sessions ?? []) {
      if (s.kind === "browser") continue;
      const loc = buildLocationLabel(s, projectById, groupById);
      locationById.set(s.id, loc);
      if (q && !s.name.toLowerCase().includes(q) && !loc.toLowerCase().includes(q)) continue;

      const st = effectiveStatus(runtimes?.[s.id]);
      const unread = Boolean(notifications && s.id in notifications);
      if (s.id !== currentSessionId && (st === "asking" || unread)) {
        attention.push(s);
      } else if (st === "working" || st === "background") {
        active.push(s);
      } else {
        others.push(s);
      }
    }

    // Put `asking` ahead of plain unread inside Attention, and keep current session first in its bucket.
    attention.sort((a, b) => {
      const aAsk = effectiveStatus(runtimes?.[a.id]) === "asking" ? 0 : 1;
      const bAsk = effectiveStatus(runtimes?.[b.id]) === "asking" ? 0 : 1;
      return aAsk - bAsk;
    });
    others.sort((a, b) => {
      if (a.id === currentSessionId) return -1;
      if (b.id === currentSessionId) return 1;
      return b.createdAt - a.createdAt;
    });

    return { attention, active, others, locationById };
  }, [currentSessionId, groups, notifications, open, projects, query, runtimes, sessions]);

  if (!open) return null;

  const totalCount = sections.attention.length + sections.active.length + sections.others.length;

  const handleSelect = (target: Session) => {
    triggerHaptic("selection");
    onClose();
    if (target.id === currentSessionId) return;
    clearNotification(target.id);
    void mobileNotifications()?.dismiss?.(target.id).catch(() => {});
    navigateMobileSession(target.id, "terminal", true, null);
  };

  const renderGroup = (title: string, list: Session[]) => {
    if (list.length === 0) return null;
    return (
      <div className="m-qs-group">
        <div className="m-qs-group-title">{title}</div>
        <div className="m-qs-list">
          {list.map((s) => {
            const st = effectiveStatus(runtimes?.[s.id]);
            const unread = Boolean(notifications && s.id in notifications);
            const mark = normalizeMark(s.mark);
            const loc = sections.locationById.get(s.id);
            const isCurrent = s.id === currentSessionId;
            return (
              <button
                key={s.id}
                type="button"
                className={isCurrent ? "m-qs-row current" : "m-qs-row"}
                onClick={() => handleSelect(s)}
              >
                <span className="m-row-dot">
                  <StatusIndicator status={st} unread={unread} />
                </span>
                <span className="m-row-icon" aria-hidden="true">
                  <SessionKindIcon session={s} size={16} />
                </span>
                {mark && <span className="m-row-mark">{mark}</span>}
                <span className="m-qs-main">
                  <span className="m-qs-name">{s.name}</span>
                  {loc && <span className="m-qs-loc">{loc}</span>}
                </span>
                {isCurrent && <span className="m-qs-badge">{t("mobile.currentSession")}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <Backdrop onClose={onClose} zIndex={58}>
      <section
        className="m-action-sheet m-qs-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t("mobile.quickSwitch")}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="m-action-sheet-head">
          <Icons.grid size={16} />
          <span className="m-action-sheet-title">{t("mobile.quickSwitch")}</span>
          <button
            type="button"
            className="vlx-btn m-inspector-close"
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <Icons.close size={16} />
          </button>
        </header>

        <div className="m-search">
          <Icons.search size={14} />
          <input
            type="text"
            placeholder={t("tree.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="m-search-clear"
              title={t("tree.clearSearch")}
              onClick={() => setQuery("")}
            >
              <Icons.x size={13} />
            </button>
          )}
        </div>

        <div className="m-qs-body">
          {renderGroup(t("mobileApp.previewSectionAttention"), sections.attention)}
          {renderGroup(t("mobileApp.previewSectionActive"), sections.active)}
          {renderGroup(t("mobile.otherSessions"), sections.others)}
          {totalCount === 0 && <div className="m-nomatch">{t("mobile.noMatch")}</div>}
        </div>
      </section>
    </Backdrop>
  );
}
