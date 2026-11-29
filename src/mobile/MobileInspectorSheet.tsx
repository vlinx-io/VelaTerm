//! Mobile workspace inspector sheet hosting Files, Git, Info, and full-screen Git diffs.
//!
//! Driven by the `?mobilePanel=files|git|info` query parameter so deep links, refreshes, and
//! back navigation stay synchronized. Opening a file or commit diff inside GitTab populates a
//! store `changes` docTab, which renders here as a stacked full-screen diff overlay on mobile.

import { useEffect } from "react";
import { Backdrop } from "../components/Backdrop";
import Icons from "../components/Icons";
import { ChangesView } from "../components/diff/ChangesView";
import { changesTitle } from "../components/diff/changesTitle";
import { useT } from "../i18n";
import { FilesTab } from "../layout/RightPanel/FilesTab";
import { InfoTab } from "../layout/RightPanel/InfoTab";
import { GitTab } from "../layout/RightPanel/git/GitTab";
import { useTermStore } from "../store/termStore";
import type { Project, Session } from "../types";
import { useMobileBackClaim } from "./backStack";
import {
  MobileSessionLink,
  type MobileInspectorPanel,
  type MobileSessionView,
} from "./sessionNavigation";

const PANEL_TABS: readonly {
  id: MobileInspectorPanel;
  labelKey: "mobile.filesTab" | "mobile.gitTab" | "mobile.infoTab";
  Icon: typeof Icons.file;
}[] = [
  { id: "files", labelKey: "mobile.filesTab", Icon: Icons.file },
  { id: "git", labelKey: "mobile.gitTab", Icon: Icons.git },
  { id: "info", labelKey: "mobile.infoTab", Icon: Icons.info },
];

export function MobileInspectorSheet({
  session,
  project,
  cwd,
  view,
  panel,
  onClose,
}: {
  session: Session;
  project: Project | null;
  cwd?: string;
  view: MobileSessionView;
  panel: MobileInspectorPanel | null;
  onClose: () => void;
}) {
  const t = useT();
  const activeChangesTab = useTermStore((s) => {
    const tab = s.activeTabId ? s.docTabs?.[s.activeTabId] : undefined;
    return tab?.changes ? tab : null;
  });
  const closeTab = useTermStore((s) => s.closeTab);

  // Dismiss any diff overlay left over from a previous session when switching sessions.
  useEffect(() => {
    const state = useTermStore.getState();
    const tab = state.activeTabId ? state.docTabs?.[state.activeTabId] : undefined;
    if (tab?.changes) state.closeTab(tab.id);
  }, [session.id]);

  // Innermost back claim: close an open diff view before closing the inspector sheet beneath it.
  useMobileBackClaim(
    () => {
      if (!activeChangesTab) return false;
      closeTab(activeChangesTab.id);
      return true;
    },
    activeChangesTab !== null,
  );

  return (
    <>
      {panel !== null && (
        <Backdrop onClose={onClose} zIndex={45}>
          <section
            className="m-inspector-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t("mobile.workspaceTools")}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="m-inspector-header">
              <nav className="m-inspector-tabs" aria-label={t("mobile.workspaceTools")}>
                {PANEL_TABS.map(({ id, labelKey, Icon }) => (
                  <MobileSessionLink
                    key={id}
                    sessionId={session.id}
                    view={view}
                    panel={id}
                    replace={true}
                    className={panel === id ? "m-inspector-tab on" : "m-inspector-tab"}
                    aria-current={panel === id ? "page" : undefined}
                  >
                    <Icon size={15} />
                    <span>{t(labelKey)}</span>
                  </MobileSessionLink>
                ))}
              </nav>
              <button
                type="button"
                className="vlx-btn m-inspector-close"
                aria-label={t("common.close")}
                onClick={onClose}
              >
                <Icons.close size={16} />
              </button>
            </header>
            <div className="m-inspector-body insp-body">
              {panel === "files" && (
                <FilesTab rootPath={cwd ?? null} rootName={project?.name ?? null} />
              )}
              {panel === "git" && <GitTab path={cwd ?? null} session={session} />}
              {panel === "info" && <InfoTab key={session.id} session={session} cwd={cwd ?? null} />}
            </div>
          </section>
        </Backdrop>
      )}

      {activeChangesTab?.changes && (
        <Backdrop onClose={() => closeTab(activeChangesTab.id)} zIndex={55}>
          <section
            className="m-diff-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={changesTitle(t, activeChangesTab.changes)}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="m-header">
              <button
                type="button"
                className="m-back"
                onClick={() => closeTab(activeChangesTab.id)}
              >
                {t("mobile.back")}
              </button>
              <span className="m-title">{changesTitle(t, activeChangesTab.changes)}</span>
            </header>
            <div className="m-diff-body">
              <ChangesView tab={activeChangesTab} hidden={false} />
            </div>
          </section>
        </Backdrop>
      )}
    </>
  );
}
