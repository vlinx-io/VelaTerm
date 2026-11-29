//! Interactive phone mockup rendered on the Mobile App overview page.
//! Displays the user's live workspace sessions when available (with clickable jump-to-session),
//! falling back to curated sample sessions when the workspace is empty.

import { useMemo, useState } from "react";
import Icons from "../../components/Icons";
import { StatusIndicator } from "../../components/StatusIndicator";
import { useT } from "../../i18n";
import { useTermStore } from "../../store/termStore";
import { effectiveStatus, type DisplayStatus, type SessionKind } from "../../types";
import { projectDisplayName } from "../LeftSidebar/systemCollections";
import { AGENT_KIND_LABEL, kindIconEl } from "../sessionViewers/sessionMeta";

type PreviewFilter = "all" | "active" | "attention";

interface PreviewItem {
  id: string;
  sessionId: string | null;
  title: string;
  project: string;
  kind: SessionKind;
  status: DisplayStatus;
  unread: boolean;
  detail: string;
  badge?: string;
}

const SAMPLE_ITEMS: PreviewItem[] = [
  {
    id: "sample-1",
    sessionId: null,
    title: "feat/mobile-space",
    project: "vlx-term",
    kind: "claude",
    status: "working",
    unread: false,
    detail: "building mobile onboarding & live preview",
    badge: "2",
  },
  {
    id: "sample-2",
    sessionId: null,
    title: "api/auth-refresh",
    project: "vlx-term",
    kind: "antigravity",
    status: "asking",
    unread: true,
    detail: "awaiting permission · pnpm test",
    badge: "1",
  },
  {
    id: "sample-3",
    sessionId: null,
    title: "refactor/pty-scheduler",
    project: "vlx-term",
    kind: "codex",
    status: "waiting",
    unread: true,
    detail: "replied · ready for review",
    badge: "1",
  },
  {
    id: "sample-4",
    sessionId: null,
    title: "docs/release-notes",
    project: "website",
    kind: "opencode",
    status: "running",
    unread: false,
    detail: "pnpm build",
  },
  {
    id: "sample-5",
    sessionId: null,
    title: "fix/ssh-reconnect",
    project: "vlx-term",
    kind: "terminal",
    status: "idle",
    unread: false,
    detail: "cargo test --lib",
  },
];

function isAttentionItem(item: PreviewItem): boolean {
  return item.status === "asking" || item.unread;
}

function isActiveItem(item: PreviewItem): boolean {
  return (
    item.status === "working" ||
    item.status === "asking" ||
    item.status === "background" ||
    item.status === "running" ||
    item.unread
  );
}

function priorityOf(item: PreviewItem): number {
  if (item.status === "asking") return 0;
  if (item.unread) return 1;
  if (item.status === "working") return 2;
  if (item.status === "background") return 3;
  if (item.status === "waiting") return 4;
  if (item.status === "running") return 5;
  return 6;
}

function statusLabelOf(t: ReturnType<typeof useT>, status: DisplayStatus): string {
  switch (status) {
    case "working":
      return t("mobileApp.previewStatusWorking");
    case "asking":
      return t("mobileApp.previewStatusAsking");
    case "waiting":
      return t("mobileApp.previewStatusWaiting");
    case "background":
      return t("mobileApp.previewStatusBackground");
    case "running":
      return t("mobileApp.previewStatusRunning");
    default:
      return t("mobileApp.previewStatusIdle");
  }
}

export function PhonePreview({
  onSelectSession,
}: {
  /** Invoked when a real workspace session row is clicked inside the preview. */
  onSelectSession?: (sessionId: string) => void;
}) {
  const t = useT();
  const projects = useTermStore((s) => s.projects);
  const sessions = useTermStore((s) => s.sessions);
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications);
  const [filter, setFilter] = useState<PreviewFilter>("all");

  const { items, isSample } = useMemo(() => {
    const projectMap = new Map(projects.map((p) => [p.id, projectDisplayName(t, p)]));
    const liveSessions = [
      ...sessions.filter((s) => !s.archivedAt),
      ...Object.values(ephemeralSessions).filter((s) => !s.archivedAt),
    ];

    if (liveSessions.length === 0) {
      return { items: SAMPLE_ITEMS, isSample: true };
    }

    const mapped: PreviewItem[] = liveSessions.map((session) => {
      const status = effectiveStatus(runtimes[session.id]);
      const unread = session.id in notifications;
      const agentLabel = AGENT_KIND_LABEL[session.kind] ?? (session.kind === "terminal" ? "Terminal" : session.kind);
      return {
        id: session.id,
        sessionId: session.id,
        title: session.name,
        project: projectMap.get(session.projectId) ?? t("mobileApp.previewHost"),
        kind: session.kind,
        status,
        unread,
        detail: `${agentLabel} · ${statusLabelOf(t, status)}`,
      };
    });

    mapped.sort((a, b) => priorityOf(a) - priorityOf(b));
    return { items: mapped.slice(0, 12), isSample: false };
  }, [projects, sessions, ephemeralSessions, runtimes, notifications, t]);

  const filtered = useMemo(() => {
    if (filter === "attention") return items.filter(isAttentionItem);
    if (filter === "active") return items.filter(isActiveItem);
    return items;
  }, [items, filter]);

  const attentionItems = filtered.filter(isAttentionItem);
  const regularItems = filtered.filter((item) => !isAttentionItem(item));

  const renderRow = (item: PreviewItem) => {
    const clickable = Boolean(item.sessionId && onSelectSession);
    const content = (
      <>
        <span className="mobile-phone-status">
          <StatusIndicator status={item.status} unread={item.unread} />
        </span>
        <span className="mobile-phone-row-main">
          <span className="mobile-phone-row-top">
            <span className="mobile-phone-row-title">{item.title}</span>
            {item.badge && <span className="mobile-phone-row-count">{item.badge}</span>}
          </span>
          <span className="mobile-phone-row-meta">
            <span className="mobile-phone-row-kind">{kindIconEl(item.kind, 12)}</span>
            <span className="mobile-phone-row-project">{item.project}</span>
          </span>
          <span className="mobile-phone-row-detail">{item.detail}</span>
        </span>
      </>
    );

    if (clickable && item.sessionId) {
      return (
        <button
          key={item.id}
          type="button"
          className="mobile-phone-row is-clickable"
          onClick={() => onSelectSession?.(item.sessionId!)}
        >
          {content}
        </button>
      );
    }
    return (
      <div key={item.id} className="mobile-phone-row">
        {content}
      </div>
    );
  };

  return (
    <div className="mobile-phone-stage" aria-label={t("mobileApp.railTitle")}>
      <div className="mobile-phone-frame">
        <div className="mobile-phone-notch" aria-hidden="true" />
        <div className="mobile-phone-screen">
          <div className="mobile-phone-header">
            <div className="mobile-phone-host">
              <span className="mobile-phone-online-dot" aria-hidden="true" />
              <span className="mobile-phone-host-name">{t("mobileApp.previewHost")}</span>
              {isSample && (
                <span className="mobile-phone-sample-tag">{t("mobileApp.previewSample")}</span>
              )}
            </div>
            <div className="mobile-phone-header-icons" aria-hidden="true">
              <Icons.search size={13} />
              <Icons.plus size={13} />
            </div>
          </div>

          <div className="mobile-phone-filters" role="tablist" aria-label={t("mobileApp.railTitle")}>
            {(
              [
                ["all", t("mobileApp.previewFilterAll")],
                ["active", t("mobileApp.previewFilterActive")],
                ["attention", t("mobileApp.previewFilterAttention")],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={filter === key}
                className={`mobile-phone-filter${filter === key ? " on" : ""}`}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mobile-phone-list">
            {filtered.length === 0 ? (
              <div className="mobile-phone-empty">{t("mobileApp.previewEmptyFilter")}</div>
            ) : (
              <>
                {attentionItems.length > 0 && (
                  <div className="mobile-phone-group">
                    <div className="mobile-phone-group-head">
                      <span>{t("mobileApp.previewSectionAttention")}</span>
                      <span className="mobile-phone-group-count">{attentionItems.length}</span>
                    </div>
                    <div className="mobile-phone-group-rows">
                      {attentionItems.map(renderRow)}
                    </div>
                  </div>
                )}
                {regularItems.length > 0 && (
                  <div className="mobile-phone-group">
                    <div className="mobile-phone-group-head">
                      <span>{t("mobileApp.previewSectionActive")}</span>
                      <span className="mobile-phone-group-count">{regularItems.length}</span>
                    </div>
                    <div className="mobile-phone-group-rows">
                      {regularItems.map(renderRow)}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
