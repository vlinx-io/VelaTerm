//! Mobile bottom action sheet for managing an existing session (marks, rename, child session,
//! read state, process stop/kill, and archive).
//!
//! Shared between SessionListPage (long-press or row `•••` button) and TerminalPage (`•••` menu).
//! Supports all first-class agents (Antigravity, Claude, Codex, etc.) and terminals uniformly,
//! routing process termination through `chatStop` for chat-engine sessions and `ptyKill` for PTYs.

import { useId, useState } from "react";
import { Backdrop } from "../components/Backdrop";
import { Checkbox } from "@/components/ui/checkbox";
import { FormModal } from "../components/FormModal";
import Icons from "../components/Icons";
import { useT } from "../i18n";
import { chatStop } from "../ipc/chat";
import { ptyKill } from "../ipc/commands";
import { forkSession as forkSessionIpc, renameSessionWithAgent } from "../ipc/tree";
import {
  agentPickerUrl,
  navigateAgentPicker,
  newAgentPickerRoute,
} from "../layout/NewAgentSession/navigation";
import {
  formatNativeDeleteAgents,
  nativeDeleteHintKey,
  nativeDeleteKindsForNodes,
} from "../layout/nativeDeleteTargets";
import { canKillSessionProcess } from "../layout/sessionMenu";
import { SessionKindIcon } from "../layout/sessionViewers/sessionMeta";
import { MARK_LABEL_KEYS, NODE_MARKS, normalizeMark } from "../marks";
import { useTermStore } from "../store/termStore";
import type { Session } from "../types";
import { useMobileBackClaim } from "./backStack";
import { triggerHaptic } from "./haptics";
import { mobileNotifications } from "./nativeNotifications";
import { navigateMobileSession } from "./sessionNavigation";

/** Matches backend `fork_session` support (supported agent kind with a captured conversation ID). */
export function canForkSession(session: Session | null | undefined): boolean {
  if (!session) return false;
  return (
    (session.kind === "claude" ||
      session.kind === "codex" ||
      session.kind === "pi" ||
      session.kind === "omp" ||
      session.kind === "zcode" ||
      (session.kind === "droid" && session.engine !== "chat")) &&
    Boolean(session.agentSessionId)
  );
}

export function MobileSessionActionsSheet({
  session,
  onClose,
  onArchived,
}: {
  session: Session | null;
  onClose: () => void;
  onArchived?: (sessionId: string) => void;
}) {
  const t = useT();
  const runtime = useTermStore((s) => (session ? s.runtimes[session.id] : undefined));
  const unread = useTermStore((s) => (session ? session.id in s.notifications : false));
  const muted = Boolean(session?.muted || runtime?.muted);
  const renameNode = useTermStore((s) => s.renameNode);
  const setNodeMark = useTermStore((s) => s.setNodeMark);
  const setSessionsMuted = useTermStore((s) => s.setSessionsMuted);
  const archiveSession = useTermStore((s) => s.archiveSession);
  const deleteNode = useTermStore((s) => s.deleteNode);
  const clearNotification = useTermStore((s) => s.clearNotification);
  const deleteNativeDefault = useTermStore((s) => s.deleteNativeAgentSession);
  const nativeCheckboxId = useId();

  const [renaming, setRenaming] = useState<Session | null>(null);
  const [confirmingKill, setConfirmingKill] = useState<Session | null>(null);
  const [killBusy, setKillBusy] = useState(false);
  const [killError, setKillError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState<Session | null>(null);
  const [deleteNative, setDeleteNative] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [forkBusy, setForkBusy] = useState(false);
  const [aiRenameBusy, setAiRenameBusy] = useState(false);

  const sheetVisible =
    session !== null &&
    renaming === null &&
    confirmingKill === null &&
    confirmingDelete === null;

  useMobileBackClaim(
    () => {
      onClose();
      return true;
    },
    sheetVisible,
  );

  useMobileBackClaim(
    () => {
      if (killBusy) return true;
      setConfirmingKill(null);
      setKillError(null);
      return true;
    },
    confirmingKill !== null,
  );

  useMobileBackClaim(
    () => {
      if (deleteBusy) return true;
      setConfirmingDelete(null);
      setDeleteError(null);
      return true;
    },
    confirmingDelete !== null,
  );

  useMobileBackClaim(
    () => {
      setRenaming(null);
      return true;
    },
    renaming !== null,
  );

  if (!session && !renaming && !confirmingKill && !confirmingDelete) return null;

  const activeMark = session ? normalizeMark(session.mark) : "";
  const canKill = session ? canKillSessionProcess(session, runtime) : false;
  const canFork = canForkSession(session);

  const handleToggleMark = async (mark: string) => {
    if (!session) return;
    const next = activeMark === mark ? null : mark;
    triggerHaptic("selection");
    await setNodeMark("session", session.id, next);
    onClose();
  };

  const handleSpawnChild = () => {
    if (!session) return;
    const target = session;
    onClose();
    navigateAgentPicker(
      agentPickerUrl(
        newAgentPickerRoute({
          projectId: target.projectId,
          groupId: target.groupId ?? null,
          anchorId: target.id,
          placement: "child",
        }),
      ),
    );
  };

  const handleMarkRead = () => {
    if (!session) return;
    clearNotification(session.id);
    void mobileNotifications()?.dismiss?.(session.id).catch(() => {});
    triggerHaptic("success");
    onClose();
  };

  const handleToggleMute = async () => {
    if (!session) return;
    triggerHaptic("selection");
    await setSessionsMuted([session.id], !muted);
    onClose();
  };

  const handleSmartRename = async () => {
    if (!session || aiRenameBusy) return;
    setAiRenameBusy(true);
    try {
      await renameSessionWithAgent(session.id);
      await useTermStore.getState().loadTree();
      triggerHaptic("success");
      onClose();
    } catch {
      triggerHaptic("error");
    } finally {
      setAiRenameBusy(false);
    }
  };

  const handleFork = async () => {
    if (!session || forkBusy) return;
    setForkBusy(true);
    try {
      const created = await forkSessionIpc(session.id);
      await useTermStore.getState().loadTree();
      triggerHaptic("success");
      const inSessionView = Boolean(new URLSearchParams(window.location.search).get("session"));
      onClose();
      navigateMobileSession(created.id, "terminal", inSessionView, null);
    } catch {
      triggerHaptic("error");
    } finally {
      setForkBusy(false);
    }
  };

  const handleArchive = async () => {
    if (!session) return;
    const targetId = session.id;
    onClose();
    await archiveSession(targetId);
    triggerHaptic("success");
    onArchived?.(targetId);
  };

  const executeDelete = async () => {
    if (!confirmingDelete || deleteBusy) return;
    const targetId = confirmingDelete.id;
    const state = useTermStore.getState();
    const nativeAgents = nativeDeleteKindsForNodes(
      [{ kind: "session", id: targetId }],
      state.sessions,
      state.groups,
    );
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const removeNative = nativeAgents.length > 0 && deleteNative;
      if (removeNative) {
        await deleteNode("session", targetId, { deleteNative: true });
      } else {
        await deleteNode("session", targetId);
      }
      triggerHaptic("success");
      setConfirmingDelete(null);
      onClose();
      onArchived?.(targetId);
    } catch (err) {
      triggerHaptic("error");
      setDeleteError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  const executeKill = async () => {
    if (!confirmingKill || killBusy) return;
    setKillBusy(true);
    setKillError(null);
    try {
      const st = useTermStore.getState();
      const latestSession = st.sessions.find((s) => s.id === confirmingKill.id) ?? confirmingKill;
      if (canKillSessionProcess(latestSession, st.runtimes[confirmingKill.id])) {
        if (latestSession.engine === "chat") await chatStop(confirmingKill.id);
        else await ptyKill(confirmingKill.id);
        const after = useTermStore.getState();
        after.setRuntime(confirmingKill.id, { status: "exited", alive: false, pid: undefined });
        after.closeSession(confirmingKill.id);
      }
      triggerHaptic("success");
      setConfirmingKill(null);
      onClose();
    } catch (err) {
      triggerHaptic("error");
      setKillError(err instanceof Error ? err.message : String(err));
    } finally {
      setKillBusy(false);
    }
  };

  return (
    <>
      {sheetVisible && session && (
        <Backdrop onClose={onClose} zIndex={60}>
          <section
            className="m-action-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t("mobile.sessionActions")}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="m-action-sheet-head">
              <span className="m-row-icon" aria-hidden="true">
                <SessionKindIcon session={session} size={18} />
              </span>
              <span className="m-action-sheet-title">
                {activeMark ? `${activeMark} ${session.name}` : session.name}
              </span>
              <button
                type="button"
                className="vlx-btn m-inspector-close"
                aria-label={t("common.close")}
                onClick={onClose}
              >
                <Icons.close size={16} />
              </button>
            </header>

            <div className="m-mark-bar" role="group" aria-label={t("mark.menu")}>
              {NODE_MARKS.map((mark) => (
                <button
                  key={mark}
                  type="button"
                  className={activeMark === mark ? "m-mark-btn on" : "m-mark-btn"}
                  aria-label={t(MARK_LABEL_KEYS[mark])}
                  aria-pressed={activeMark === mark}
                  title={t(MARK_LABEL_KEYS[mark])}
                  onClick={() => void handleToggleMark(mark)}
                >
                  {mark}
                </button>
              ))}
              {activeMark && (
                <button
                  type="button"
                  className="m-mark-btn clear"
                  aria-label={t("mobile.clearMark")}
                  title={t("mobile.clearMark")}
                  onClick={() => void handleToggleMark(activeMark)}
                >
                  <Icons.x size={14} />
                </button>
              )}
            </div>

            <div className="m-action-list">
              <button
                type="button"
                className="m-action-item"
                onClick={() => setRenaming(session)}
              >
                <Icons.rename size={16} />
                <span>{t("common.rename")}</span>
              </button>

              <button
                type="button"
                className="m-action-item"
                disabled={aiRenameBusy}
                onClick={() => void handleSmartRename()}
              >
                <Icons.sparkle size={16} />
                <span>{aiRenameBusy ? t("common.loading") : t("sessionTitle.rename")}</span>
              </button>

              <button
                type="button"
                className="m-action-item"
                onClick={handleSpawnChild}
              >
                <Icons.plus size={16} />
                <span>{t("tree.newChildSession")}</span>
              </button>

              {canFork && (
                <button
                  type="button"
                  className="m-action-item"
                  disabled={forkBusy}
                  onClick={() => void handleFork()}
                >
                  <Icons.git size={16} />
                  <span>{t("tree.forkSession")}</span>
                </button>
              )}

              {unread && (
                <button
                  type="button"
                  className="m-action-item"
                  onClick={handleMarkRead}
                >
                  <Icons.check size={16} />
                  <span>{t("mobile.markRead")}</span>
                </button>
              )}

              {session.kind !== "browser" && (
                <button
                  type="button"
                  className="m-action-item"
                  onClick={() => void handleToggleMute()}
                >
                  {muted ? <Icons.bell size={16} /> : <Icons.bellOff size={16} />}
                  <span>{t(muted ? "tree.unmuteSession" : "tree.muteSession")}</span>
                </button>
              )}

              {canKill && (
                <button
                  type="button"
                  className="m-action-item danger"
                  onClick={() => {
                    setKillError(null);
                    setConfirmingKill(session);
                  }}
                >
                  <Icons.stop size={16} />
                  <span>{t("tree.killProcess")}</span>
                </button>
              )}

              <button
                type="button"
                className="m-action-item danger"
                onClick={() => void handleArchive()}
              >
                <Icons.archive size={16} />
                <span>{t("tree.archiveSession")}</span>
              </button>

              <button
                type="button"
                className="m-action-item danger"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteNative(deleteNativeDefault);
                  setConfirmingDelete(session);
                }}
              >
                <Icons.close size={16} />
                <span>{t("tree.deleteSession")}</span>
              </button>
            </div>
          </section>
        </Backdrop>
      )}

      {renaming && (
        <FormModal
          title={t("common.rename")}
          fields={[
            {
              key: "name",
              label: t("mobile.sessionName"),
              required: true,
              autoFocus: true,
            },
          ]}
          initial={{ name: renaming.name }}
          submitLabel={t("common.rename")}
          onSubmit={async (values) => {
            const trimmed = values.name.trim();
            if (!trimmed) return;
            await renameNode("session", renaming.id, trimmed);
            triggerHaptic("success");
            setRenaming(null);
            onClose();
          }}
          onCancel={() => {
            setRenaming(null);
            onClose();
          }}
        />
      )}

      {confirmingKill && (
        <Backdrop
          onClose={() => {
            if (!killBusy) {
              setConfirmingKill(null);
              setKillError(null);
            }
          }}
          zIndex={65}
          center={true}
        >
          <section
            className="m-confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-label={t("tree.killProcess")}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="m-confirm-title">{t("tree.killProcess")}</h3>
            <p className="m-confirm-body">{t("tree.killProcessConfirm", confirmingKill.name)}</p>
            {killError && <p className="m-confirm-error">{killError}</p>}
            <div className="m-confirm-actions">
              <button
                type="button"
                className="vlx-btn"
                disabled={killBusy}
                onClick={() => {
                  setConfirmingKill(null);
                  setKillError(null);
                }}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="vlx-btn vlx-btn-primary m-btn-danger"
                disabled={killBusy}
                onClick={() => void executeKill()}
              >
                {t("tree.killProcess")}
              </button>
            </div>
          </section>
        </Backdrop>
      )}

      {confirmingDelete && (
        <Backdrop
          onClose={() => {
            if (!deleteBusy) {
              setConfirmingDelete(null);
              setDeleteError(null);
            }
          }}
          zIndex={65}
          center={true}
        >
          <section
            className="m-confirm-card"
            role="alertdialog"
            aria-modal="true"
            aria-label={t("tree.deleteSessionTitle")}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="m-confirm-title">{t("tree.deleteSessionTitle")}</h3>
            <p className="m-confirm-body">{t("tree.deleteSessionBody", confirmingDelete.name)}</p>
            {(() => {
              const state = useTermStore.getState();
              const nativeAgents = nativeDeleteKindsForNodes(
                [{ kind: "session", id: confirmingDelete.id }],
                state.sessions,
                state.groups,
              );
              if (nativeAgents.length === 0) return null;
              return (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    padding: "10px 12px",
                    marginBottom: 14,
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                    background: "var(--bg-active)",
                  }}
                >
                  <label
                    htmlFor={nativeCheckboxId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: "var(--ui-fs-sm)",
                      fontWeight: 500,
                      color: "var(--text-primary)",
                    }}
                  >
                    <Checkbox
                      id={nativeCheckboxId}
                      checked={deleteNative}
                      disabled={deleteBusy}
                      onCheckedChange={(checked) => setDeleteNative(checked === true)}
                    />
                    <span>{t("tree.deleteNativeOption", formatNativeDeleteAgents(nativeAgents))}</span>
                  </label>
                  <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)", lineHeight: 1.5, paddingLeft: 24 }}>
                    {t(nativeDeleteHintKey(nativeAgents))}
                  </div>
                </div>
              );
            })()}
            {deleteError && <p className="m-confirm-error">{deleteError}</p>}
            <div className="m-confirm-actions">
              <button
                type="button"
                className="vlx-btn"
                disabled={deleteBusy}
                onClick={() => {
                  setConfirmingDelete(null);
                  setDeleteError(null);
                }}
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="vlx-btn vlx-btn-primary m-btn-danger"
                disabled={deleteBusy}
                onClick={() => void executeDelete()}
              >
                {t("common.delete")}
              </button>
            </div>
          </section>
        </Backdrop>
      )}
    </>
  );
}
