//! Bottom status bar (Vlinx style, 24px). Left: session count, current session type, branch and
//! worktree marker, per-session permissions, and notification toggle. Keeping notifications at the
//! end of the left side avoids accidental clicks near the right edge. Right: global aggregates that
//! do not duplicate the per-session Info panel—working/waiting/replied counts linked to the sidebar
//! filter, background keep-alive tab count with a popover, and remote-access status.

import { useAgentPermissions, savePermissionDefault } from "../../hooks/useAgentPermissions";
import { permissionLabelKey } from "../../components/AgentPermissionSelect";
import { useSessionPermissionState, type SessionPermissionState } from "../../hooks/useSessionPermissionState";
import { currentPermissionLabel, effectivePermission, pendingPermissionLabel, PermissionStateDetails } from "../../components/PermissionStateDetails";
import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import Icons from "../../components/Icons";
import { SessionStatusBadge } from "../../components/SessionStatusBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { useGitBranchInfo } from "../../hooks/useGitBranch";
import { dateLocale, t, useT } from "../../i18n";
import { invoke, isTauri } from "../../ipc/transport";
import {
  getEffectiveNotifyPermission,
  requestEffectiveNotifyPermission,
} from "../../notify";
import { openUpdateModal, useUpdateState } from "../../ipc/updater";
import { checkVelaSkills, openVelaSkillsModal, useVelaSkillsState } from "../../ipc/velaSkills";
import { isShareSurface } from "../../ipc/shareBase";
import { webServerStatus, type WebServerStatus } from "../../ipc/webServer";
import { env } from "../../platform";
import { parseUiZoomPercent, setUiZoom, stepUiZoom, uiZoomSupported, UI_ZOOM_MAX, UI_ZOOM_MIN, useUiZoom } from "../../platform/uiZoom";
import { portsSupported, usePorts } from "../../remote/ports/portsClient";
import { useTermStore } from "../../store/termStore";
import { effectivePermissionMode } from "../../store/settings";
import {
  countByAgentState,
  type SessionKind,
  supportsPermissionToggle,
} from "../../types";
import { collectSessionIds } from "../CenterPane/paneTree";

/** Localized display name for a session type; brand names remain untranslated. */
function kindLabel(kind: SessionKind): string {
  if (kind === "terminal") return t("kind.terminal");
  if (kind === "claude") return "Claude";
  if (kind === "codex") return "Codex";
  if (kind === "opencode") return "OpenCode";
  if (kind === "copilot") return "Copilot";
  if (kind === "cursor") return "Cursor";
  if (kind === "antigravity") return "Antigravity";
  if (kind === "cline") return "Cline";
  if (kind === "pi") return "Pi";
  if (kind === "omp") return "OMP";
  if (kind === "crush") return "Crush";
  if (kind === "kimi") return "Kimi Code";
  if (kind === "kiro") return "Kiro";
  if (kind === "grok") return "Grok Build";
  if (kind === "droid") return "Droid";
  if (kind === "amp") return "Amp";
  if (kind === "zoo") return "Zoo Code";
  if (kind === "zcode") return "ZCode";
  if (kind === "deepseek") return "DeepSeek";
  return t("kind.browser");
}

/**
 * Agent-state aggregate on the right. Clicking a state replaces the primary sidebar's current status
 * selection; clicking the sole active state again clears it. Working and asking icons use the same pulse
 * animation as sidebar status dots; background stays steady. Labels reuse the `tree.filter*` keys so wording stays
 * synchronized across both controls.
 */
const STATUS_SEGS = [
  {
    st: "working",
    icon: Icons.bot,
    pulse: true,
    color: "var(--status-working)",
    labelKey: "tree.filterWorking",
  },
  {
    st: "asking",
    icon: Icons.bell,
    pulse: true,
    color: "var(--status-asking)",
    labelKey: "tree.filterAsking",
  },
  {
    st: "waiting",
    icon: Icons.check,
    pulse: false,
    color: "var(--status-waiting)",
    labelKey: "tree.filterWaiting",
  },
  {
    st: "background",
    icon: Icons.layers,
    pulse: false,
    color: "var(--status-background)",
    labelKey: "tree.filterBackground",
  },
] as const;

/** Agent-state aggregate isolated to absorb frequent runtime updates and the full `countByAgentState`
 * scan. Agent status changes then rerender only this small section instead of recomputing and
 * rerendering the entire status bar in O(N) session time. */
function StatusSegs() {
  const t = useT();
  const sessions = useTermStore((s) => s.sessions);
  const runtimes = useTermStore((s) => s.runtimes);
  const notifications = useTermStore((s) => s.notifications);
  const statusFilter = useTermStore((s) => s.statusFilter);
  const setStatusFilter = useTermStore((s) => s.setStatusFilter);
  const quietViewed = useTermStore((s) => s.quietViewedIndicator);
  const counts = countByAgentState(sessions, runtimes, notifications);
  return (
    <>
      {STATUS_SEGS.map(({ st, icon: Icon, pulse, color, labelKey }) => {
        const n = counts[st];
        const on = statusFilter?.includes(st) ?? false;
        // Hide zero counts and, when Quiet Viewed is enabled, the inactive Viewed count; keep an active filter clickable.
        if ((n === 0 || (st === "waiting" && quietViewed)) && !on) return null;
        return (
          <span
            key={st}
            className={on ? "seg btn on" : "seg btn"}
            style={{ color }}
            title={t("statusbar.filterTooltip", t(labelKey))}
            onClick={() => setStatusFilter(st)}
          >
            <span
              className={pulse && n > 0 ? "vlx-status-pulse" : undefined}
              style={{ display: "inline-flex" }}
            >
              <Icon size={13} />
            </span>
            {`${n} ${t(labelKey)}`}
          </span>
        );
      })}
    </>
  );
}

/** Forwarded-port count for SSH remote windows; clicking it reveals the Ports inspector tab. */
export function PortsSeg() {
  const t = useT();
  const { snapshot } = usePorts();
  const count = snapshot?.forwards.length ?? 0;
  if (!portsSupported || count === 0) return null;
  return (
    <span
      className="seg btn"
      title={t("ports.title")}
      onClick={() => {
        const s = useTermStore.getState();
        if (s.rightCollapsed) s.toggleRight();
        s.setInspectorTab("ports");
      }}
    >
      <Icons.connect size={13} />
      {t("statusbar.ports", count)}
    </span>
  );
}

export function StatusBar() {
  const t = useT();
  const sessions = useTermStore((s) => s.sessions);
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  const projects = useTermStore((s) => s.projects);
  const activeSessionId = useTermStore((s) => s.activeSessionId);
  const liveTabs = useTermStore((s) => s.liveTabs);
  const liveEvictNotice = useTermStore((s) => s.liveEvictNotice);
  const clearLiveEvictNotice = useTermStore((s) => s.clearLiveEvictNotice);

  // Show background-tab eviction notices briefly; a new timestamp restarts the timer.
  useEffect(() => {
    if (!liveEvictNotice) return;
    const timer = setTimeout(clearLiveEvictNotice, 8000);
    return () => clearTimeout(timer);
  }, [liveEvictNotice, clearLiveEvictNotice]);

  const session = activeSessionId
    ? (sessions.find((s) => s.id === activeSessionId) ??
      ephemeralSessions[activeSessionId])
    : undefined;
  const project = session
    ? projects.find((p) => p.id === session.projectId)
    : undefined;
  const cwd = session?.cwd || project?.rootPath || null;
  const { branch, isWorktree, worktreePath } = useGitBranchInfo(cwd);
  // Use the worktree directory's final path segment as the branch marker tooltip.
  const worktreeDir = worktreePath
    ? (worktreePath.split("/").filter(Boolean).pop() ?? worktreePath)
    : null;

  // Tauri and Electron expose remote-access status; browser clients are already remote, so omit it.
  const [web, setWeb] = useState<WebServerStatus | null>(null);
  useEffect(() => {
    if (!isTauri && !env.isElectron) return;
    let cancelled = false;
    const poll = () =>
      webServerStatus()
        .then((s) => !cancelled && setWeb(s))
        .catch(() => !cancelled && setWeb(null));
    poll();
    const t = setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  return (
    <div className="statusbar">
      <span className="seg">{t("statusbar.sessions", sessions.length)}</span>
      <span className="seg">{session ? kindLabel(session.kind) : t("status.idle")}</span>
      <span className="seg">
        <Icons.branch size={13} />
        <span className="accent">{branch ?? "—"}</span>
        {isWorktree && (
          <span
            title={worktreeDir ?? undefined}
            style={{ display: "inline-flex", marginLeft: 1, color: "var(--text-dim)" }}
          >
            <Icons.folder size={12} />
          </span>
        )}
      </span>
      <PermissionSeg />
      <NotifySeg />
      {uiZoomSupported && <ZoomSeg />}
      <span className="sp" />
      <StatusSegs />
      {liveTabs.length > 0 && <BackgroundTabsSeg />}
      {liveEvictNotice && (
        <span className="seg">
          <span className="accent">{t("statusbar.bgEvicted", liveEvictNotice.label)}</span>
        </span>
      )}
      <PortsSeg />
      {web?.running && (
        <span className="seg web-on" title={t("statusbar.webTooltip", web.url ?? "")}>
          <Icons.globe size={13} />:{web.port}
        </span>
      )}
      <VelaSkillsSeg />
      <UpdateSeg />
    </div>
  );
}

/**
 * New-version indicator. A silent startup check only highlights this section rather than interrupting
 * the user; clicking it opens UpdateModal to review release notes and choose whether to install.
 *
 * The modal may be closed during download because progress remains visible here. Installation changes
 * the label to "restart to finish," while failures turn it red. Skipping the version removes the
 * section. Browser and remote clients do not self-update, so their null prompt keeps it hidden.
 */
function UpdateSeg() {
  const t = useT();
  const { prompt, stage } = useUpdateState();
  if (!prompt) return null;

  let Icon = Icons.download;
  let color = "var(--accent)";
  let label: string;
  switch (stage.kind) {
    case "downloading":
      // Without Content-Length a percentage is unavailable, so fall back to the generic installing text.
      label =
        stage.total > 0
          ? t(
              "statusbar.updateDownloading",
              Math.min(100, Math.round((stage.received / stage.total) * 100)),
            )
          : t("statusbar.updateInstalling");
      break;
    case "installing":
      label = t("statusbar.updateInstalling");
      break;
    case "ready":
      Icon = Icons.restart;
      label = t("statusbar.updateReady");
      break;
    case "error":
      color = "var(--status-asking)";
      label = t("statusbar.updateFailed");
      break;
    default:
      label = t("statusbar.updateAvailable", prompt.version);
  }

  return (
    <span
      className="seg btn"
      style={{ color }}
      title={t("statusbar.updateTooltip")}
      onClick={openUpdateModal}
    >
      <Icon size={13} />
      {label}
    </span>
  );
}

/**
 * Vela Skills prompt. A startup check only shows this section when the skills are missing; clicking it
 * opens VelaSkillsModal to explain them. Installing or choosing "Don't remind me again" removes it.
 * Share surfaces never show it because guests must not change the host's agent setup.
 */
function VelaSkillsSeg() {
  const t = useT();
  const { installed, dismissed } = useVelaSkillsState();
  // Check once at mount; a dismissed prompt needs no check.
  useEffect(() => {
    if (!isShareSurface && !dismissed) void checkVelaSkills();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (isShareSurface || dismissed || installed !== false) return null;
  return (
    <span
      className="seg btn"
      style={{ color: "var(--accent)" }}
      title={t("statusbar.updateTooltip")}
      onClick={openVelaSkillsModal}
    >
      <Icons.sparkle size={13} />
      {t("statusbar.skillsAvailable")}
    </span>
  );
}

/** Persistent system-notification toggle: bell means on, crossed-out bell means off. It shares the
 * settings-page preference and requests OS permission when enabled if permission is still pending. */
function NotifySeg() {
  const t = useT();
  const notifyEnabled = useTermStore((s) => s.notifyEnabled);
  const toggleNotify = useTermStore((s) => s.toggleNotify);
  const Icon = notifyEnabled ? Icons.bell : Icons.bellOff;
  const state = notifyEnabled ? t("common.on") : t("common.off");
  return (
    <span
      className="seg btn"
      style={{ color: notifyEnabled ? undefined : "var(--text-dim)" }}
      title={`${t("settings.notify")} · ${state}`}
      onClick={() => {
        const wasOn = notifyEnabled;
        toggleNotify();
        // Request once when enabled without permission; the OS prompts only if no decision exists.
        if (!wasOn) {
          void getEffectiveNotifyPermission().then(async (p) => {
            // If previously denied, guide the user to system settings. Otherwise show the native
            // permission prompt first and display guidance only if it is denied.
            if (p === "denied") {
              useTermStore.getState().setNotifyGuideOpen(true);
            } else if (p === "default") {
              const r = await requestEffectiveNotifyPermission();
              if (r === "denied")
                useTermStore.getState().setNotifyGuideOpen(true);
            }
          });
        }
      }}
    >
      <Icon size={13} />
      {notifyEnabled ? t("statusbar.notifyOn") : t("statusbar.notifyOff")}
    </span>
  );
}

/** Whole-interface zoom: minus and plus step through the presets, and the percentage itself is a
 * direct input. Typing a valid level and pressing Enter (or leaving the field) applies it; invalid
 * text leaves the current level untouched. The `%` sign is optional.
 * Native page zoom scales the status bar too, so the control stays reachable at every level. */
export function ZoomSeg() {
  const t = useT();
  const zoom = useUiZoom();
  const pct = new Intl.NumberFormat(dateLocale(), { style: "percent", maximumFractionDigits: 0 }).format(zoom);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  // Escape must not commit the draft through the blur handler that follows.
  const cancelled = useRef(false);

  // Select the whole value on entry so a typed level replaces it instead of appending.
  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  const beginEdit = () => {
    cancelled.current = false;
    setDraft(String(Math.round(zoom * 100)));
    setEditing(true);
  };
  const finishEdit = () => {
    const next = cancelled.current ? null : parseUiZoomPercent(draft);
    cancelled.current = false;
    setEditing(false);
    if (next !== null) setUiZoom(next);
  };

  return (
    <span className="seg zoom" role="group" aria-label={t("statusbar.zoomGroup")}>
      <button
        type="button"
        className="zoom-btn"
        title={t("statusbar.zoomOut")}
        aria-label={t("statusbar.zoomOut")}
        disabled={zoom <= UI_ZOOM_MIN}
        onClick={() => setUiZoom(stepUiZoom(-1))}
      >
        <Icons.minus size={13} />
      </button>
      {editing ? (
        <input
          ref={inputRef}
          className="zoom-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          value={draft}
          title={t("statusbar.zoomEdit")}
          aria-label={t("statusbar.zoomInput")}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={finishEdit}
          onKeyDown={(e) => {
            // An IME uses Enter to confirm its composition; WebKit reports the confirming Enter with keyCode 229.
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancelled.current = true;
              e.currentTarget.blur();
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="zoom-btn zoom-value"
          title={t("statusbar.zoomEdit")}
          aria-label={t("statusbar.zoomInput")}
          onClick={beginEdit}
        >
          {pct}
        </button>
      )}
      <button
        type="button"
        className="zoom-btn"
        title={t("statusbar.zoomIn")}
        aria-label={t("statusbar.zoomIn")}
        disabled={zoom >= UI_ZOOM_MAX}
        onClick={() => setUiZoom(stepUiZoom(1))}
      >
        <Icons.plus size={13} />
      </button>
    </span>
  );
}

/** "Background x/32" indicator and upward-opening keep-alive list. Click a name to restore its whole
 * tree or the × button to terminate it. */
function BackgroundTabsSeg() {
  const t = useT();
  const liveTabs = useTermStore((s) => s.liveTabs);
  const maxLiveTabs = useTermStore((s) => s.maxLiveTabs);
  const paneTrees = useTermStore((s) => s.paneTrees);
  const sessions = useTermStore((s) => s.sessions);
  const openSession = useTermStore((s) => s.openSession);
  const closeLiveTab = useTermStore((s) => s.closeLiveTab);
  const [open, setOpen] = useState(false);

  if (liveTabs.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <span
          className="seg btn"
          title={t("statusbar.bgTooltip", maxLiveTabs)}
        >
          {t("statusbar.bgCount", liveTabs.length, maxLiveTabs)}
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className="w-auto min-w-[280px] max-w-[400px] p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="max-h-[260px] overflow-y-auto">
          {[...liveTabs].reverse().map((tabId) => {
            const tree = paneTrees[tabId];
            const ids = tree ? collectSessionIds(tree) : [];
            const named = ids
              .map((sid) => sessions.find((s) => s.id === sid))
              .filter((s): s is NonNullable<typeof s> => !!s);
            const label =
              named.map((session) => session.name).join(" ⫽ ") ||
              t("tab.scratchFallback");
            const switchTo = named[0]?.id;
            return (
              <div
                key={tabId}
                className="flex items-center gap-1.5 rounded-sm px-2 py-1.5 text-ui-sm text-popover-foreground transition-colors hover:bg-accent"
                style={{ cursor: switchTo ? "pointer" : "default" }}
                onClick={() => {
                  if (!switchTo) return;
                  setOpen(false);
                  openSession(switchTo);
                }}
              >
                <span
                  className="flex min-w-0 flex-1 flex-col gap-0.5"
                  title={label}
                >
                  {named.length > 0 ? (
                    named.map((session) => (
                      <span
                        key={session.id}
                        className="flex min-w-0 items-center gap-2.5"
                      >
                        <span className="min-w-0 flex-1 truncate">
                          {session.name}
                        </span>
                        <SessionStatusBadge sessionId={session.id} />
                      </span>
                    ))
                  ) : (
                    <span>{t("tab.scratchFallback")}</span>
                  )}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  title={t("tab.killBgTab")}
                  className="flex-none text-muted-foreground"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeLiveTab(tabId);
                  }}
                >
                  <Icons.x size={14} />
                </Button>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Per-session terminal permissions use the same choices as settings and chat. Saving a default is
 * explicit; running terminals still require confirmation before restarting to apply a saved mode. */
export function PermissionSeg() {
  const t = useT();
  const activeSessionId = useTermStore((s) => s.activeSessionId);
  const sessions = useTermStore((s) => s.sessions);
  // Subscribe only to this session's running flag so other runtime updates do not rerender this section.
  const activeRunning = useTermStore((s) =>
    s.activeSessionId ? s.runtimes[s.activeSessionId]?.status === "running" : false,
  );
  const updateSession = useTermStore((s) => s.updateSession);
  const restartSession = useTermStore((s) => s.restartSession);
  const [open, setOpen] = useState(false);
  // Two popover stages: choose a mode, then confirm a restart if the session is running.
  const [step, setStep] = useState<"mode" | "restart">("mode");

  // Show only for persisted agent sessions that support permission switching, not temporary drafts.
  const session = sessions.find((s) => s.id === activeSessionId);
  const agentDefaults = useTermStore((s) => s.agentDefaults);
  const permissionMode = session ? effectivePermissionMode(session, agentDefaults) : null;
  const permissionCatalog = useAgentPermissions(session?.kind ?? "terminal", permissionMode);
  const permissionState = useSessionPermissionState(session?.engine === "chat" ? undefined : session?.id,
    `${permissionMode}:${activeRunning}`);
  const [keepPermission, setKeepPermission] = useState(false);
  const [permissionError, setPermissionError] = useState<string>();
  useEffect(() => {
    setOpen(false); setStep("mode"); setKeepPermission(false); setPermissionError(undefined);
  }, [activeSessionId]);
  if (!session || !supportsPermissionToggle(session.kind)) return null;
  // Chat sessions expose the same runtime facts beside their composer.
  if (session.engine === "chat") return null;

  const isSkip = ["skip", "bypassPermissions", "full-access"].includes(permissionMode ?? "");
  const catalogued = ["claude", "codex", "opencode", "antigravity"].includes(session.kind);

  const close = () => {
    setOpen(false);
    setStep("mode");
  };

  // Persist only this session's permissionMode. Because update_session replaces the full record,
  // pass existing fields too or values such as the session name would be cleared.
  const chooseMode = async (mode: string) => {
    setPermissionError(undefined);
    await updateSession(session.id, {
      name: session.name,
      shell: session.shell ?? null,
      cwd: session.cwd ?? null,
      initCmd: session.initCmd ?? null,
      agentArgs: session.agentArgs ?? null,
      permissionMode: mode,
    });
    const saved = await invoke<SessionPermissionState>("session_permission_state", { sessionId: session.id });
    const needsRestart = saved.activation === "restart";
    if (needsRestart) setStep("restart");
    if (keepPermission) await savePermissionDefault(session.kind, mode);
    if (!needsRestart) close();
  };

  const doRestart = async () => {
    await restartSession(session.id);
    close();
  };

  const menuOption = (
    active: boolean,
    danger: boolean,
    label: string,
    onClick: () => void,
  ) => (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-ui-sm transition-colors hover:bg-accent"
      style={{ color: danger ? "var(--status-asking)" : "var(--sh-popover-foreground)" }}
    >
      <span className="inline-flex w-3.5 flex-none items-center justify-center text-primary">
        {active ? <Check className="size-3.5" aria-hidden="true" /> : null}
      </span>
      <span>{label}</span>
    </button>
  );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setKeepPermission(false);
          setPermissionError(undefined);
        } else {
          setStep("mode");
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <span
          className={["skip", "bypassPermissions", "full-access"].includes(effectivePermission(permissionState?.value) ?? "") ? "seg btn on" : "seg btn"}
          title={t(catalogued ? "chat.modeTooltip" : "statusbar.permTooltip")}
        >
          <Icons.lock size={13} />
          {currentPermissionLabel(permissionState?.value)}
          {permissionState?.value?.pending && <span style={{ marginLeft: 6 }}>{pendingPermissionLabel(permissionState.value)}</span>}
        </span>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="start"
        sideOffset={6}
        collisionPadding={8}
        className="w-auto min-w-[240px] max-w-[340px] p-1.5"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
      >
        {permissionError && <div role="alert" className="px-2 py-1 text-ui-sm text-destructive">{permissionError}</div>}
        <div className="mb-1.5 px-2.5 py-1.5">
          <PermissionStateDetails state={permissionState?.value} error={permissionState?.error} />
        </div>
        {step === "mode" && (
          <>
            <div className="px-2.5 pb-1.5 pt-0.5 text-ui-xs text-muted-foreground">
              {t("statusbar.permMenuTitle")}
            </div>
            {catalogued ? <>
              {permissionCatalog?.catalog?.modes.map(mode => <span key={mode}>
                {menuOption(permissionCatalog.catalog?.selected === mode, mode === "bypassPermissions" || mode === "full-access",
                  t(permissionLabelKey(mode)), () => void chooseMode(mode).catch(error => setPermissionError(String(error))))}
              </span>)}
              {permissionCatalog?.catalog && (
                <>
                  <Separator className="my-1" />
                  <label className="flex cursor-pointer select-none items-center gap-2 px-2.5 py-1.5 text-ui-sm text-muted-foreground">
                    <Checkbox checked={keepPermission} onCheckedChange={(next) => setKeepPermission(next === true)} />
                    <span>{t("chat.keepChoice")}</span>
                  </label>
                </>
              )}
              {permissionCatalog?.error && <div role="alert" className="px-2 py-1 text-ui-sm text-destructive">{permissionCatalog.error}</div>}
            </> : <>
              {menuOption(!isSkip, false, t("statusbar.permOptAsk"), () => void chooseMode("default").catch(error => setPermissionError(String(error))))}
              {menuOption(isSkip, true, t("tree.permissionSkipLabel"), () => void chooseMode("skip").catch(error => setPermissionError(String(error))))}
            </>}
            {!catalogued && (
              <div className="px-2.5 pb-0.5 pt-1.5 text-ui-xs leading-relaxed text-muted-foreground">
                {t("statusbar.permScopeHint")}
              </div>
            )}
          </>
        )}
        {step === "restart" && (
          <>
            <div className="px-2.5 pb-2.5 pt-1 text-ui-sm leading-relaxed">
              {t("statusbar.permRestartMsg")}
            </div>
            <div className="flex justify-end gap-2 px-1 pb-0.5">
              <Button type="button" variant="outline" size="xs" onClick={close}>
                {t("statusbar.permRestartLater")}
              </Button>
              <Button
                type="button"
                variant="default"
                size="xs"
                onClick={() => void doRestart().catch(error => setPermissionError(String(error)))}
              >
                <Icons.restart size={14} />
                {t("statusbar.permRestartNow")}
              </Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
