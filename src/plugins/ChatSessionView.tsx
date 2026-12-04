//! Reusable native ChatPane wrapper exposed to external plugins via `host.ui.ChatSessionView`.
//!
//! Uses `React.lazy` for `ChatPane` to avoid circular top-level module initialization between
//! `termStore` -> `plugins/host` -> `plugins/shared` -> `ChatPane` -> `termStore`.

import { lazy, Suspense, useEffect, useRef, type ReactNode } from "react";
import { useT } from "../i18n";
import { useTermStore } from "../store/termStore";
import { projectRoot } from "../types";

const LazyChatPane = lazy(() =>
  import("../layout/CenterPane/session/ChatPane").then((m) => ({ default: m.ChatPane })),
);

export interface ChatSessionViewProps {
  sessionId: string;
  headerSlot?: ReactNode;
  topBannerSlot?: ReactNode;
  readOnly?: boolean;
  mobile?: boolean;
}

const FULL_AREA: React.CSSProperties = {
  position: "relative",
  inset: "unset",
  width: "100%",
  height: "100%",
  flex: 1,
  minHeight: 0,
};

const NOOP = () => {};

/** Embeds VelaTerm's full native ChatPane inside a plugin view without duplicating protocol or UI logic. */
export function ChatSessionView({
  sessionId,
  headerSlot,
  topBannerSlot,
  readOnly = false,
  mobile = false,
}: ChatSessionViewProps) {
  const t = useT();
  const session = useTermStore((s) => s.sessions.find((x) => x.id === sessionId) ?? null);
  const project = useTermStore((s) =>
    session ? (s.projects.find((p) => p.id === session.projectId) ?? null) : null,
  );
  const loadTree = useTermStore((s) => s.loadTree);
  const requestedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!session && sessionId && requestedRef.current !== sessionId) {
      requestedRef.current = sessionId;
      void loadTree();
    }
  }, [session, sessionId, loadTree]);

  if (!session) {
    return (
      <div
        className="plugin-chat-loading"
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--text-dim)",
          fontSize: "var(--ui-fs)",
        }}
      >
        {t("common.loading")}
      </div>
    );
  }

  const cwd = session.cwd ?? projectRoot(project) ?? undefined;

  return (
    <div
      className="plugin-chat-session-view"
      style={{
        display: "flex",
        flexDirection: "column",
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        position: "relative",
      }}
    >
      {headerSlot}
      {topBannerSlot}
      <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex" }}>
        <Suspense
          fallback={
            <div
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--text-dim)",
                fontSize: "var(--ui-fs)",
              }}
            >
              {t("common.loading")}
            </div>
          }
        >
          <LazyChatPane
            session={session}
            cwd={cwd}
            area={FULL_AREA}
            hidden={false}
            focused={true}
            multi={false}
            paneId={`plugin-chat-${session.id}`}
            readOnly={readOnly}
            mobile={mobile}
            onActivate={NOOP}
            onSplit={NOOP}
            onClose={NOOP}
          />
        </Suspense>
      </div>
    </div>
  );
}
