import { ConnectionMenuEntry } from "./ConnectionMenuEntry";
//! Second-level screen: a full-screen session with header, MobileTerminal, and KeyBar.
//!
//! Pin the container to `visualViewport.height`. The iOS keyboard overlays rather than shrinking
//! the layout viewport, so this keeps the terminal and KeyBar visible directly above it. Android's
//! `interactive-widget=resizes-content` already shrinks the viewport to the same value. Height changes
//! reach usePtySession through ResizeObserver: mirror mode only recalculates scaling, while the size
//! owner in fit mode reflows and sends `pty_resize`.

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import Icons from "../components/Icons";
import { StatusIndicator } from "../components/StatusIndicator";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { t, useT } from "../i18n";
import { onPtyExit, onPtyKilled } from "../ipc/events";
import { isShareSurface } from "../ipc/shareBase";
import { SessionKindIcon } from "../layout/sessionViewers/sessionMeta";
import { MARK_LABEL_KEYS, normalizeMark, type NodeMark } from "../marks";
import { useTermStore } from "../store/termStore";
import { injectImageFiles } from "../terminal/imageInput";
import { effectiveStatus, type Project, type Session } from "../types";
import { triggerHaptic } from "./haptics";
import {
  MOBILE_TERM_FONT_MAX,
  MOBILE_TERM_FONT_MIN,
  useMobileTermFontSize,
} from "./mobileTermPrefs";
import { hasMobileHistory, mobileRecordOnly, MobileSessionBody } from "./MobileSessionBody";
import { MobileSessionActionsSheet } from "./MobileSessionActionsSheet";
import {
  MobileQuickSwitcherSheet,
  useOtherAttentionSummary,
} from "./MobileQuickSwitcherSheet";
import { AgentVersionBadge } from "../layout/CenterPane/session/AgentVersionBadge";
import {
  MobileSessionLink,
  navigateMobileSession,
  stepBackMobileSession,
  type MobileInspectorPanel,
  type MobileSessionView,
} from "./sessionNavigation";
import "./sessionNavigation.css";
import { useShareAccess } from "./shareAccess";

const MobileInspectorSheet = lazy(() =>
  import("./MobileInspectorSheet").then((m) => ({ default: m.MobileInspectorSheet })),
);

export function TerminalPage({
  session,
  project = null,
  cwd,
  onBack,
  view = "terminal",
  panel = null,
  wide = false,
  sidebarOpen = false,
  onToggleSidebar,
  hidden = false,
  onProcessExit,
}: {
  session: Session;
  project?: Project | null;
  cwd?: string;
  onBack: () => void;
  view?: MobileSessionView;
  panel?: MobileInspectorPanel | null;
  wide?: boolean;
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  /** True while kept alive in the mobile LRU background pool (`display: none`). */
  hidden?: boolean;
  /** Called when the backing PTY exits or is killed so the LRU pool can evict this session. */
  onProcessExit?: () => void;
}) {
  const tr = useT();
  const recordOnly = mobileRecordOnly(session, useShareAccess());
  const viewLink = hasMobileHistory(session) && recordOnly === false;
  const historyView = (viewLink && view === "history") || recordOnly === true;
  const status = effectiveStatus(useTermStore((s) => s.runtimes?.[session.id]));
  const {
    fontSize: mobileFontSize,
    custom: customMobileFontSize,
    stepFontSize,
    resetFontSize,
  } = useMobileTermFontSize();
  const [vvh, setVvh] = useState<number | null>(
    () => window.visualViewport?.height ?? null,
  );
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const onProcessExitRef = useRef(onProcessExit);
  onProcessExitRef.current = onProcessExit;
  const handleBack = useCallback(() => {
    if (!stepBackMobileSession({ recordOnly: recordOnly === true })) {
      onBack();
    }
  }, [onBack, recordOnly]);
  const closeInspector = useCallback(() => {
    if (panel !== null) {
      stepBackMobileSession({ recordOnly: recordOnly === true });
    } else {
      navigateMobileSession(session.id, view, true, null);
    }
  }, [panel, recordOnly, session.id, view]);

  // Repin the height for keyboard, rotation, and browser-toolbar changes only while visible.
  // Background LRU-kept sessions skip visualViewport listeners so they do not scroll or rerender.
  useEffect(() => {
    if (hidden) return;
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      setVvh(vv.height);
      window.scrollTo(0, 0);
    };
    setVvh(vv.height);
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [hidden]);

  // Return to the session list when the foreground process exits or another client terminates it.
  // When kept alive in the background (`hidden`), only evict from the LRU pool without disturbing foreground navigation.
  useEffect(() => {
    if (session.engine === "chat" || historyView || recordOnly === null) return;
    let disposed = false;
    const leaveSession = () => {
      if (disposed) return;
      onProcessExitRef.current?.();
      if (hiddenRef.current) return;
      if (panel !== null) navigateMobileSession(null, "terminal", true, null);
      else onBack();
    };
    const u1 = onPtyExit(session.id, leaveSession);
    const u2 = onPtyKilled(session.id, leaveSession);
    return () => {
      disposed = true;
      void u1.then((fn) => fn());
      void u2.then((fn) => fn());
    };
  }, [session.id, session.engine, historyView, recordOnly, panel, onBack]);

  // Shared image-injection path for terminal paste/drop and KeyBar: upload through the
  // `save_pasted_image` WS invocation, write the server path to the terminal, and show failures for five seconds.
  const [imgError, setImgError] = useState<string | null>(null);
  const imgErrorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (imgErrorTimer.current) clearTimeout(imgErrorTimer.current);
    },
    [],
  );
  const injectImages = useCallback(
    (files: File[]) => {
      void injectImageFiles(session.id, files, session.kind).then((r) => {
        if (!r.fail) return;
        setImgError(t("term.imgUploadFailed", r.fail, r.lastError ?? ""));
        if (imgErrorTimer.current) clearTimeout(imgErrorTimer.current);
        imgErrorTimer.current = setTimeout(() => setImgError(null), 5000);
      });
    },
    [session.id, session.kind],
  );

  const hasNativeMenu = Boolean(
    (window as Window & { __VELATERM_CONNECTION_MENU__?: boolean }).__VELATERM_CONNECTION_MENU__,
  );
  const showMenu = !isShareSurface || hasNativeMenu;
  const [actionsOpen, setActionsOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [termSearchOpen, setTermSearchOpen] = useState(false);
  const isTerminalMode = session.engine !== "chat" && !historyView && recordOnly === false;
  useEffect(() => {
    setTermSearchOpen(false);
  }, [session.id, view]);
  useEffect(() => {
    if (hidden) {
      setActionsOpen(false);
      setSwitcherOpen(false);
    }
  }, [hidden]);
  const attention = useOtherAttentionSummary(session.id);
  const mark = normalizeMark(session.mark);
  const markTitle = mark && mark in MARK_LABEL_KEYS ? tr(MARK_LABEL_KEYS[mark as NodeMark]) : undefined;

  return (
    <div
      className="m-page"
      aria-hidden={hidden || undefined}
      style={hidden ? { display: "none" } : vvh ? { flex: "none", height: vvh } : undefined}
    >
      <header className="m-header">
        {wide && onToggleSidebar ? (
          <button
            type="button"
            className="vlx-btn m-header-icon"
            aria-label={tr(sidebarOpen ? "mobile.hideSessions" : "mobile.showSessions")}
            title={tr(sidebarOpen ? "mobile.hideSessions" : "mobile.showSessions")}
            onClick={onToggleSidebar}
          >
            {sidebarOpen ? <Icons.panelLeftFill size={16} /> : <Icons.panelLeft size={16} />}
          </button>
        ) : (
          <button type="button" className="m-back" onClick={handleBack}>
            {tr("mobile.back")}
          </button>
        )}
        <span className="m-row-dot">
          <StatusIndicator status={status} />
        </span>
        <span className="m-row-icon" aria-hidden="true">
          <SessionKindIcon session={session} size={16} />
        </span>
        {mark && (
          <span className="m-row-mark" title={markTitle} aria-label={markTitle}>
            {mark}
          </span>
        )}
        {session.engine === "chat" ? (
          <div className="m-session-heading">
            <span className="m-title">{session.name}</span>
            <AgentVersionBadge session={session} hidden={hidden} />
          </div>
        ) : (
          <span className="m-title">{session.name}</span>
        )}
        {viewLink && (
          <MobileSessionLink
            sessionId={session.id}
            view={historyView ? "terminal" : "history"}
            className={
              historyView && status === "asking"
                ? "vlx-btn m-session-view-link asking"
                : "vlx-btn m-session-view-link"
            }
          >
            {tr(historyView ? "mobile.showTerminal" : "mobile.showTranscript")}
          </MobileSessionLink>
        )}
        {!isShareSurface && cwd && (
          panel === "git" ? (
            <button
              type="button"
              className="vlx-btn m-header-icon on"
              aria-label={tr("mobile.gitTab")}
              title={tr("mobile.gitTab")}
              onClick={closeInspector}
            >
              <Icons.git size={16} />
            </button>
          ) : (
            <MobileSessionLink
              sessionId={session.id}
              view={view}
              panel="git"
              replace={panel !== null}
              className="vlx-btn m-header-icon"
              aria-label={tr("mobile.gitTab")}
              title={tr("mobile.gitTab")}
            >
              <Icons.git size={16} />
            </MobileSessionLink>
          )
        )}
        {!isShareSurface && (
          <button
            type="button"
            className={
              attention.hasAsking
                ? "vlx-btn m-qs-trigger asking"
                : attention.count > 0
                  ? "vlx-btn m-qs-trigger unread"
                  : "vlx-btn m-qs-trigger"
            }
            aria-label={
              attention.count > 0
                ? `${tr("mobile.quickSwitch")} (${attention.count})`
                : tr("mobile.quickSwitch")
            }
            title={tr("mobile.quickSwitch")}
            onClick={() => {
              triggerHaptic("light");
              setSwitcherOpen(true);
            }}
          >
            <Icons.grid size={15} />
            {attention.count > 0 && (
              <span className="m-qs-badge-count">{attention.count}</span>
            )}
          </button>
        )}
        {showMenu && (
          <details className="m-menu">
            <summary aria-label={tr("mobile.more")}>•••</summary>
            <div className="m-menu-items">
              {!isShareSurface && (
                <>
                  <MobileSessionLink
                    sessionId={session.id}
                    view={view}
                    panel="files"
                    className="m-menu-link"
                  >
                    <Icons.file size={15} />
                    <span>{tr("mobile.filesTab")}</span>
                  </MobileSessionLink>
                  <MobileSessionLink
                    sessionId={session.id}
                    view={view}
                    panel="git"
                    className="m-menu-link"
                  >
                    <Icons.git size={15} />
                    <span>{tr("mobile.gitTab")}</span>
                  </MobileSessionLink>
                  <MobileSessionLink
                    sessionId={session.id}
                    view={view}
                    panel="info"
                    className="m-menu-link"
                  >
                    <Icons.info size={15} />
                    <span>{tr("mobile.infoTab")}</span>
                  </MobileSessionLink>
                  {isTerminalMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.closest("details")?.removeAttribute("open");
                        triggerHaptic("light");
                        setTermSearchOpen((v) => !v);
                      }}
                    >
                      <Icons.search size={15} />
                      <span>{tr("mobile.findInTerminal")}</span>
                    </button>
                  )}
                  {isTerminalMode && (
                    <div
                      className="m-menu-font-row"
                      role="group"
                      aria-label={tr("mobile.termFontSize")}
                    >
                      <span className="m-menu-font-label">{tr("mobile.termFontSize")}</span>
                      <div className="m-menu-font-controls">
                        <button
                          type="button"
                          className="vlx-btn m-menu-font-btn"
                          disabled={mobileFontSize <= MOBILE_TERM_FONT_MIN}
                          aria-label={tr("mobile.termFontSmaller")}
                          onClick={() => {
                            triggerHaptic("selection");
                            stepFontSize(-1);
                          }}
                        >
                          A-
                        </button>
                        <span className="m-menu-font-val">{mobileFontSize}px</span>
                        <button
                          type="button"
                          className="vlx-btn m-menu-font-btn"
                          disabled={mobileFontSize >= MOBILE_TERM_FONT_MAX}
                          aria-label={tr("mobile.termFontLarger")}
                          onClick={() => {
                            triggerHaptic("selection");
                            stepFontSize(1);
                          }}
                        >
                          A+
                        </button>
                        <button
                          type="button"
                          className="vlx-btn m-menu-font-reset"
                          disabled={!customMobileFontSize}
                          aria-label={tr("mobile.termFontReset")}
                          onClick={() => {
                            triggerHaptic("selection");
                            resetFontSize();
                          }}
                        >
                          {tr("mobile.termFontReset")}
                        </button>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.closest("details")?.removeAttribute("open");
                      triggerHaptic("light");
                      setActionsOpen(true);
                    }}
                  >
                    <Icons.sliders size={15} />
                    <span>{tr("mobile.sessionActions")}</span>
                  </button>
                </>
              )}
              <ConnectionMenuEntry />
            </div>
          </details>
        )}
      </header>
      <div className="m-session-content">
        <ErrorBoundary
          key={`${session.id}:${view}`}
          fallback={(error, retry) => (
            <div className="m-load-error" role="alert">
              <p>{tr("err.renderTitle")}</p>
              <p>{error.message}</p>
              <button type="button" onClick={retry}>
                {tr("common.retry")}
              </button>
            </div>
          )}
        >
          <MobileSessionBody
            session={session}
            cwd={cwd}
            onBack={handleBack}
            onImages={injectImages}
            imgError={imgError}
            view={view}
            recordOnly={recordOnly}
            termSearchOpen={termSearchOpen}
            onCloseTermSearch={() => setTermSearchOpen(false)}
            hidden={hidden}
          />
        </ErrorBoundary>
      </div>
      {!isShareSurface && !hidden && (
        <>
          <Suspense fallback={null}>
            <MobileInspectorSheet
              session={session}
              project={project}
              cwd={cwd}
              view={view}
              panel={panel}
              onClose={closeInspector}
            />
          </Suspense>
          <MobileSessionActionsSheet
            session={actionsOpen ? session : null}
            onClose={() => setActionsOpen(false)}
            onArchived={() => navigateMobileSession(null, "terminal", true, null)}
          />
          <MobileQuickSwitcherSheet
            open={switcherOpen}
            currentSessionId={session.id}
            onClose={() => setSwitcherOpen(false)}
          />
        </>
      )}
    </div>
  );
}
