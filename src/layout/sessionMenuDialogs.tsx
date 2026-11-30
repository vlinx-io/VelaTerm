//! Dialogs supporting the session menu: deletion, session details, Codex notices, group creation, custom
//! agent creation, and session restoration. Extracted from sessionMenu.tsx; useSessionMenu renders them
//! on demand, while shared helpers such as kindLabel, worktreeLabel, and InfoRow live in sessionMenuShared.

import { AgentPermissionSelect } from "../components/AgentPermissionSelect";
import { useEffect, useRef, useState } from "react";
import { normalizeArgDashes } from "../args";
import { Backdrop } from "../components/Backdrop";
import Icons from "../components/Icons";
import AgentSelect from "../components/AgentSelect";
import Select from "../components/Select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useGitBranchInfo } from "../hooks/useGitBranch";
import { useSuspendNativeViews } from "../hooks/nativeViewSuspend";
import { dateLocale, useT } from "../i18n";
import {
  type CommitInfo,
  gitRecentCommits,
  listWorktrees,
  type WorktreeEntry,
} from "../ipc/commands";
import { invoke } from "../ipc/transport";
import { env, platform } from "../platform";
import { useTermStore } from "../store/termStore";
import { defaultEngineFor, effectivePermissionMode } from "../store/settings";
import {
  effectiveStatus,
  groupBinding,
  groupBoundRoot,
  isVirtualProject,
  projectRoot,
  resolveCollectionPath,
  resolveProjectPath,
  worktreeGroup,
  worktreeRepoRoot,
  type NodeKind,
  type SessionEngine,
  type SessionKind,
  hasTerminalInterface,
  supportsChatEngine,
  supportsPermissionToggle,
} from "../types";
import {
  AGENT_ARGS_KINDS,
  InfoRow,
  kindLabel,
  RESUMABLE_KINDS,
  statusLabel,
  type WorktreeChoice,
  worktreeLabel,
} from "./sessionMenuShared";
import { kindIconEl } from "./sessionViewers/sessionMeta";
import { fileToIconDataUrl, PresetIcon } from "./agentPresetIcon";
import type { AgentPreset } from "../types";
import { lockGroupNavigation, navigateGroupProject, readGroupDraft, writeGroupDraft } from "./LeftSidebar/groupNavigation";
import { navigateCollectionDialog } from "./LeftSidebar/collectionNavigation";
import { isSystemCollection } from "./LeftSidebar/systemCollections";

export function ConfirmDelete({
  name,
  kind,
  collection,
  batchCount,
  onConfirm,
  onCancel,
}: {
  name: string;
  kind: NodeKind;
  /** Wording only: a collection is a project row with no directory of its own. */
  collection?: boolean;
  batchCount?: number;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const isBatch = batchCount != null;
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = () => { if (!busyRef.current) onCancel(); };
  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try { await onConfirm(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const title = isBatch
    ? t("tree.batchDeleteTitle")
    : kind === "project"
      ? collection
        ? t("collection.deleteTitle")
        : t("tree.deleteProjectTitle")
      : kind === "group"
        ? t("tree.deleteGroupTitle")
        : t("tree.deleteSessionTitle");
  const body = isBatch
    ? t("tree.batchDeleteBody", batchCount)
    : kind === "project"
      ? collection
        ? t("collection.deleteBody", name)
        : t("tree.deleteProjectBody", name)
      : kind === "group"
        ? t("tree.deleteGroupBody", name)
        : t("tree.deleteSessionBody", name);
  return (
    <Backdrop onClose={cancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        aria-busy={busy}
        style={{
          width: 360,
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 10 }}>
          {title}
        </div>
        <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 18 }}>
          {body}
        </div>
        {error && <div role="alert" style={{ color: "var(--status-error)", marginBottom: 12 }}>{error}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button className="vlx-btn" disabled={busy} onClick={cancel}>
            {t("common.cancel")}
          </button>
          <button
            className="vlx-btn vlx-btn-primary"
            style={{ background: "var(--status-error)", borderColor: "var(--status-error)" }}
            disabled={busy}
            onClick={() => void confirm()}
          >
            {t("common.delete")}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

/**
 * Delete Worktree dialog listing removable worktrees under repoRoot, excluding the primary and bare trees.
 * Select defaultPath when it belongs to the triggering session/group; otherwise require user selection.
 * Force Delete handles uncommitted changes. The dialog owns selection/errors while onConfirm removes it.
 */
export function DeleteWorktree({
  repoRoot,
  defaultPath,
  onConfirm,
  onCancel,
}: {
  repoRoot: string;
  defaultPath: string | null;
  onConfirm: (payload: { path: string; force: boolean }) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  // Removable worktrees excluding primary and bare entries; null means loading.
  const [list, setList] = useState<WorktreeEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load removable worktrees on mount and select the bound path only when present.
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    listWorktrees(repoRoot)
      .then((all) => {
        if (!alive) return;
        const linked = all.filter((w) => !w.isMain && !w.isBare);
        setList(linked);
        if (defaultPath && linked.some((w) => w.path === defaultPath)) {
          setSelected(defaultPath);
        }
      })
      .catch((e) => {
        if (!alive) return;
        setList([]);
        setLoadError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [repoRoot, defaultPath]);

  const canDelete = !busy && selected.trim().length > 0;

  const submit = async () => {
    if (!canDelete) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm({ path: selected, force });
      // The parent closes on success; failures keep the dialog open through catch.
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Backdrop onClose={onCancel}>
      <div
        style={{
          width: 400,
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", marginBottom: 10 }}>
          {t("tree.deleteWorktreeTitle")}
        </div>
        <div style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 16 }}>
          {t("tree.deleteWorktreeBody")}
        </div>

        {/* Worktree picker, reusing the dropdown styling of "choose an existing worktree". */}
        {loading ? (
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>{t("worktreeSel.loading")}</div>
        ) : list && list.length > 0 ? (
          <Select
            value={selected}
            onChange={setSelected}
            options={list.map((w) => ({ value: w.path, label: worktreeLabel(w) }))}
            placeholder={t("tree.deleteWorktreePlaceholder")}
            width="100%"
            ariaLabel={t("tree.deleteWorktreeTitle")}
          />
        ) : (
          <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
            {loadError ? t("worktreeSel.loadFailed") : t("worktreeSel.empty")}
          </div>
        )}

        {/* Force delete: an ordinary delete fails when the working tree has uncommitted changes, so checking this adds --force. */}
        {list && list.length > 0 && (
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: "var(--text-secondary)",
              lineHeight: 1.5,
              marginTop: 14,
              cursor: "pointer",
            }}
          >
            <Checkbox checked={force} onCheckedChange={(next) => setForce(next === true)} />
            {t("tree.deleteWorktreeForce")}
          </label>
        )}

        {/* The delete failure, showing the backend's raw detail. */}
        {error && (
          <div
            style={{
              marginTop: 14,
              padding: "8px 10px",
              borderRadius: 6,
              background: "var(--bg-app)",
              border: "1px solid var(--status-error)",
              fontSize: 11.5,
              color: "var(--text-secondary)",
              lineHeight: 1.5,
              fontFamily: 'Menlo, Monaco, "Courier New", monospace',
              wordBreak: "break-all",
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button className="vlx-btn" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button
            className="vlx-btn vlx-btn-primary"
            style={{ background: "var(--status-error)", borderColor: "var(--status-error)" }}
            onClick={() => void submit()}
            disabled={!canDelete}
          >
            {t("common.delete")}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

/** Session details including IDs, PID, and working directory, with one-click copying for key fields. */
export function SessionInfo({
  id,
  advanced,
  onClose,
}: {
  id: string;
  /** True when opened with Option/Alt, revealing the backend-composed full launch command. */
  advanced?: boolean;
  onClose: () => void;
}) {
  const t = useT();
  // Suspend native browser views while the dialog is visible so they cannot cover it.
  useSuspendNativeViews();
  // Draft sessions are absent from sessions, so fall back to ephemeralSessions for details.
  const session = useTermStore(
    (s) => s.sessions.find((x) => x.id === id) ?? s.ephemeralSessions[id],
  );
  const project = useTermStore((s) =>
    session ? s.projects.find((p) => p.id === session.projectId) : undefined,
  );
  const runtime = useTermStore((s) => s.runtimes[id]);
  const agentDefaults = useTermStore((s) => s.agentDefaults);

  if (!session) return null;

  const isAgent = session.kind !== "terminal";
  const status = effectiveStatus(runtime);
  const cwd = session.cwd || project?.rootPath || null;
  const dim = "—";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1100,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 460,
          maxHeight: "80vh",
          overflowY: "auto",
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 14,
          }}
        >
          <span style={{ color: "var(--text-primary)" }}>{kindIconEl(session.kind, 16)}</span>
          <span
            style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          >
            {session.name}
          </span>
          <button className="icon-btn sm" title={t("common.close")} onClick={onClose}>
            <Icons.x size={14} />
          </button>
        </div>

        <InfoRow label={t("info.name")} value={session.name} />
        <InfoRow label={t("info.type")} value={kindLabel(session.kind)} />
        <InfoRow label={t("info.status")} value={statusLabel(status)} />
        {isAgent && (
          <InfoRow
            label="Agent Session ID"
            value={session.agentSessionId || t("info.notYetCaptured")}
            mono={!!session.agentSessionId}
            copy={session.agentSessionId ?? null}
          />
        )}
        <InfoRow
          label={t("info.sessionId")}
          value={session.id}
          mono
          copy={session.id}
        />
        <InfoRow label="PID" value={runtime?.pid ?? dim} mono={!!runtime?.pid} />
        {isAgent && (
          <InfoRow label="agent" value={runtime?.agent || dim} />
        )}
        <InfoRow
          label={t("info.cwd")}
          value={cwd || dim}
          mono={!!cwd}
          copy={cwd}
        />
        {session.shell && <InfoRow label="Shell" value={session.shell} mono />}
        {session.initCmd && (
          <InfoRow label={t("info.initCmd")} value={session.initCmd} mono copy={session.initCmd} />
        )}
        {session.agentArgs && (
          <InfoRow label={t("info.agentArgs")} value={session.agentArgs} mono copy={session.agentArgs} />
        )}
        {["skip", "bypassPermissions", "full-access"].includes(effectivePermissionMode(session, agentDefaults) ?? "") && (
          <InfoRow label={t("info.permission")} value={t("info.permissionSkip")} />
        )}
        {/* Advanced view, opened by holding Option: the full launch command the backend actually wrote to
            the PTY for this spawn. It only has a value after an agent session spawns successfully; the
            whole row is hidden for plain terminals, sessions that never started, and mirror clients. */}
        {advanced && runtime?.launchCmd && (
          <InfoRow
            label={t("info.launchCmd")}
            value={runtime.launchCmd}
            mono
            copy={runtime.launchCmd}
          />
        )}
        {session.parentSessionId && (
          <InfoRow
            label={t("info.parentSessionId")}
            value={session.parentSessionId}
            mono
            copy={session.parentSessionId}
          />
        )}
        {session.worktreePath && (
          <InfoRow
            label="Worktree"
            value={session.worktreePath}
            mono
            copy={session.worktreePath}
          />
        )}
        {runtime?.title && <InfoRow label={t("info.termTitle")} value={runtime.title} />}
        <InfoRow
          label={t("info.createdAt")}
          // createdAt is stored as Unix seconds; Date expects milliseconds.
          value={new Date(session.createdAt * 1000).toLocaleString(dateLocale())}
        />

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <button className="vlx-btn vlx-btn-primary" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Group Information dialog using the same centered InfoRow shell as Session Information. A worktree group shows
 * its branch, full worktree path, and recent commits; a group under a collection shows the project it works in,
 * with a shortcut to change it. useGitBranchInfo typically hits its path cache, while gitRecentCommits queries
 * asynchronously on a blocking worker so the dialog appears before the commit list finishes loading.
 */
export function GroupInfo({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  // Suspend native browser views while the dialog is visible so they cannot cover it.
  useSuspendNativeViews();
  const group = useTermStore((s) => s.groups.find((g) => g.id === id));
  const groups = useTermStore((s) => s.groups);
  const projects = useTermStore((s) => s.projects);
  const worktreePath = group?.worktreePath ?? null;
  // Branch from the path-cached Git probe shared with sidebar badges.
  const branchInfo = useGitBranchInfo(worktreePath);
  // Recent commits queried asynchronously: null loading, empty none, nonempty loaded.
  const [commits, setCommits] = useState<CommitInfo[] | null>(null);
  const [commitsErr, setCommitsErr] = useState(false);

  useEffect(() => {
    // An unexpected missing worktree falls back to no commits rather than perpetual loading.
    if (!worktreePath) {
      setCommits([]);
      setCommitsErr(false);
      return;
    }
    let alive = true;
    setCommits(null);
    setCommitsErr(false);
    gitRecentCommits(worktreePath)
      .then((list) => {
        if (alive) setCommits(list);
      })
      .catch(() => {
        if (alive) setCommitsErr(true);
      });
    return () => {
      alive = false;
    };
  }, [worktreePath]);

  if (!group) return null;
  const dim = "—";
  const inCollection = isVirtualProject(projects.find((p) => p.id === group.projectId));
  const binding = inCollection ? groupBinding(groups, projects, group.id) : null;
  const boundProject = binding?.project ?? null;
  // The project comes from an ancestor group when this group has no binding of its own.
  const inheritedFrom = binding && binding.group.id !== group.id ? binding.group : null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1100,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 460,
          maxHeight: "80vh",
          overflowY: "auto",
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 14,
          }}
        >
          <span
            style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          >
            {group.name}
          </span>
          <button className="icon-btn sm" title={t("common.close")} onClick={onClose}>
            <Icons.x size={14} />
          </button>
        </div>

        <InfoRow label={t("info.name")} value={group.name} />
        {inCollection && (
          <InfoRow
            label={t("group.project")}
            value={
              boundProject
                ? inheritedFrom
                  ? t("group.projectInheritedFrom", boundProject.name, inheritedFrom.name)
                  : boundProject.name
                : t("group.projectNone")
            }
          />
        )}
        {worktreePath && (
          <InfoRow
            label={t("info.branch")}
            value={branchInfo.branch || dim}
            mono={!!branchInfo.branch}
            copy={branchInfo.branch}
          />
        )}
        {(worktreePath || boundProject) && (
          <InfoRow
            label={t("info.path")}
            value={worktreePath || boundProject!.rootPath}
            mono
            copy={worktreePath || boundProject!.rootPath}
          />
        )}

        {worktreePath && <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
            {t("info.recentCommits")}
          </div>
          {commits === null && !commitsErr && (
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>{t("common.loading")}</div>
          )}
          {commitsErr && (
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>{dim}</div>
          )}
          {commits !== null && commits.length === 0 && (
            <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>{t("info.noCommits")}</div>
          )}
          {commits !== null && commits.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {commits.map((c) => (
                <div key={c.hash} style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                  <span
                    style={{
                      flex: "0 0 auto",
                      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
                      fontSize: 11.5,
                      color: "var(--text-secondary)",
                    }}
                  >
                    {c.hash}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 12.5, color: "var(--text-primary)", wordBreak: "break-word" }}>
                      {c.subject}
                    </span>
                    <span style={{ display: "block", fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                      {c.author}
                      {c.author && c.relative ? " · " : ""}
                      {c.relative}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
          {inCollection && (
            <button
              className="vlx-btn"
              onClick={() => {
                onClose();
                navigateGroupProject(group.id);
              }}
            >
              {t("group.setProject")}
            </button>
          )}
          <button className="vlx-btn vlx-btn-primary" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Project Information dialog using the same centered InfoRow shell as Session Information. The sidebar
 * shows only the project name, so this dialog is the place to read the root path and project ID; both are
 * monospace and copyable. Collections share the same overlay and report their own type and an absent path.
 */
export function ProjectInfo({ id, onClose }: { id: string; onClose: () => void }) {
  const t = useT();
  // Suspend native browser views while the dialog is visible so they cannot cover it.
  useSuspendNativeViews();
  const projects = useTermStore((s) => s.projects);
  const project = projects.find((p) => p.id === id);

  if (!project) return null;
  const virtual = isVirtualProject(project);
  const root = projectRoot(project);
  const colPath = virtual ? resolveCollectionPath(projects, project) : null;
  const displayPath = root ?? colPath?.path ?? null;
  const canEditWorkingDir = virtual && !isSystemCollection(project.id);
  const dim = "—";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1100,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: 460,
          maxHeight: "80vh",
          overflowY: "auto",
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginBottom: 14,
          }}
        >
          <span
            style={{ fontSize: 14, fontWeight: 600, color: "var(--text-primary)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          >
            {project.name}
          </span>
          <button className="icon-btn sm" title={t("common.close")} onClick={onClose}>
            <Icons.x size={14} />
          </button>
        </div>

        <InfoRow label={t("info.name")} value={project.name} />
        <InfoRow
          label={t("info.type")}
          value={isVirtualProject(project) ? t("info.collection") : t("info.project")}
        />
        <InfoRow
          label={t("info.path")}
          value={displayPath ?? t("collection.tag")}
          mono={!!displayPath}
          copy={displayPath}
        />
        {colPath?.inherited && (
          <InfoRow
            label={t("collection.workingDir")}
            value={t("collection.inheritedFrom", colPath.source.name)}
          />
        )}
        <InfoRow label={t("info.projectId")} value={project.id} mono copy={project.id} />
        <InfoRow
          label={t("info.createdAt")}
          // createdAt is stored as Unix seconds; Date expects milliseconds.
          value={
            project.createdAt
              ? new Date(project.createdAt * 1000).toLocaleString(dateLocale())
              : dim
          }
        />

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
          {canEditWorkingDir && (
            <button
              className="vlx-btn"
              onClick={() => {
                onClose();
                navigateCollectionDialog("path", project.id);
              }}
            >
              {t("collection.setWorkingDir")}
            </button>
          )}
          <button className="vlx-btn vlx-btn-primary" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}

/** none = start in the project root, new = create an isolated worktree, existing = attach one already there. */
type WtMode = "none" | "new" | "existing";

/**
 * Shared state behind the none/new/existing worktree selector. The New Group, New Agent Session and Move
 * Group to Worktree dialogs all pick a worktree through this, so the three stay consistent.
 */
export interface WorktreeChoiceState {
  mode: WtMode;
  setMode: (m: WtMode) => void;
  /** Directory/branch name typed in create mode. */
  name: string;
  setName: (v: string) => void;
  /** Mirrors the dialog's own name field here until the user edits this one independently. */
  follow: (v: string) => void;
  existing: WorktreeEntry[] | null;
  loading: boolean;
  loadError: string | null;
  selected: string;
  setSelected: (p: string) => void;
  /** False while existing mode still has nothing selected. */
  ready: boolean;
  /** Result handed back to the caller; an empty create-mode name falls back to the dialog's own name. */
  choice: (fallbackName: string) => WorktreeChoice;
}

/**
 * Worktree selector state. Existing worktrees load lazily on first entry into existing mode, excluding the
 * primary and bare trees, and a load failure leaves an empty list with the message kept for the field.
 */
export function useWorktreeChoice(
  repoRoot: string | null,
  initialMode: WtMode = "none",
): WorktreeChoiceState {
  const [mode, setMode] = useState<WtMode>(initialMode);
  const [name, setNameRaw] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [existing, setExisting] = useState<WorktreeEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("");

  useEffect(() => {
    if (mode !== "existing" || existing !== null || !repoRoot) return;
    let alive = true;
    setLoading(true);
    setLoadError(null);
    listWorktrees(repoRoot)
      .then((list) => {
        if (!alive) return;
        const linked = list.filter((w) => !w.isMain && !w.isBare);
        setExisting(linked);
        if (linked.length > 0) setSelected((cur) => cur || linked[0].path);
      })
      .catch((e) => {
        if (!alive) return;
        setExisting([]);
        setLoadError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [mode, existing, repoRoot]);

  return {
    mode,
    setMode,
    name,
    setName: (v: string) => {
      setNameRaw(v);
      setNameEdited(true);
    },
    follow: (v: string) => {
      if (!nameEdited) setNameRaw(v);
    },
    existing,
    loading,
    loadError,
    selected,
    setSelected,
    ready: mode !== "existing" || selected.trim().length > 0,
    choice: (fallbackName: string) =>
      mode === "new"
        ? { mode: "new", name: name.trim() || fallbackName }
        : mode === "existing"
          ? { mode: "existing", path: selected }
          : { mode: "none" },
  };
}

/**
 * The worktree selector itself: a mode row, the new worktree's name in create mode, and the picker of
 * existing worktrees in attach mode. `modes` narrows the row for dialogs where one mode makes no sense,
 * and `hint` is the footnote shown once a worktree is involved.
 */
export function WorktreeChoiceField({
  wt,
  namePlaceholder,
  hint,
  modes = ["none", "new", "existing"],
}: {
  wt: WorktreeChoiceState;
  namePlaceholder?: string;
  hint?: string;
  modes?: WtMode[];
}) {
  const t = useT();
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
        {t("worktreeSel.label")}
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {modes.map((m) => {
          const on = wt.mode === m;
          const label =
            m === "none"
              ? t("worktreeSel.modeNone")
              : m === "new"
                ? t("worktreeSel.modeNew")
                : t("worktreeSel.modeExisting");
          return (
            <button
              key={m}
              type="button"
              className="vlx-input"
              onClick={() => wt.setMode(m)}
              style={{
                flex: 1,
                cursor: "pointer",
                textAlign: "center",
                color: on ? "var(--accent)" : "var(--text-primary)",
                borderColor: on ? "var(--accent)" : undefined,
                background: on ? "var(--accent-soft)" : undefined,
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Create mode: the worktree name, used for both directory and branch. It follows the dialog's own name by default and can be changed separately. */}
      {wt.mode === "new" && (
        <label style={{ display: "block", marginTop: 10 }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {t("worktree.worktreeNameLabel")}
          </div>
          <Input
            autoCapitalize="none"
            placeholder={namePlaceholder}
            value={wt.name}
            onChange={(e) => wt.setName(e.target.value)}
          />
          <div
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              lineHeight: 1.5,
              marginTop: 4,
            }}
          >
            {t("worktree.worktreeNameHint")}
          </div>
        </label>
      )}

      {/* Attach mode: list the worktrees that already exist in the repository, excluding the main working tree and bare repositories. */}
      {wt.mode === "existing" && (
        <div style={{ marginTop: 10 }}>
          {wt.loading ? (
            <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
              {t("worktreeSel.loading")}
            </div>
          ) : wt.existing && wt.existing.length > 0 ? (
            <Select
              value={wt.selected}
              onChange={wt.setSelected}
              options={wt.existing.map((w) => ({ value: w.path, label: worktreeLabel(w) }))}
              width="100%"
              ariaLabel={t("worktreeSel.label")}
            />
          ) : (
            <div style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.5 }}>
              {wt.loadError ? t("worktreeSel.loadFailed") : t("worktreeSel.empty")}
            </div>
          )}
        </div>
      )}

      {hint && wt.mode !== "none" && (
        <div
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
            lineHeight: 1.5,
            marginTop: 8,
          }}
        >
          {hint}
        </div>
      )}
    </div>
  );
}
/**
 * New Group dialog with a name and worktree choice: none, create, or existing. Worktree groups display a
 * sidebar tag and pass the worktree to new sessions. In create mode the parent creates an independent Git
 * worktree before the group; failures remain visible without creating or closing.
 */
export function NewGroup({
  projectId,
  parentGroupId,
  urlBacked = false,
  onConfirm,
  onCancel,
}: {
  projectId: string;
  parentGroupId: string | null;
  urlBacked?: boolean;
  onConfirm: (payload: { name: string; worktree: WorktreeChoice }) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(() => urlBacked ? readGroupDraft() : "");
  useEffect(() => {
    if (!urlBacked) return;
    const update = () => setName(readGroupDraft());
    window.addEventListener("popstate", update);
    return () => { window.removeEventListener("popstate", update); lockGroupNavigation(false); };
  }, [urlBacked]);

  // Resolve repository root once from the worktree or project bound on the parent group or an ancestor, or the
  // project root.
  const [repoRoot] = useState<string | null>(() => {
    const st = useTermStore.getState();
    const project = st.projects.find((p) => p.id === projectId);
    return (
      worktreeGroup(st.groups, parentGroupId)?.worktreePath ||
      groupBoundRoot(st.groups, st.projects, parentGroupId) ||
      resolveProjectPath(st.projects, project) ||
      null
    );
  });
  const wt = useWorktreeChoice(repoRoot);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Confirmation requires a group name and, in existing mode, a selected worktree.
  const canSubmit = !busy && name.trim().length > 0 && wt.ready;

  const submit = async () => {
    if (!canSubmit) return;
    const finalName = name.trim();
    // An empty worktree name falls back to the group name before backend slugification.
    const worktree: WorktreeChoice = wt.choice(finalName);
    setBusy(true);
    setError(null);
    if (urlBacked) lockGroupNavigation(true);
    try {
      await onConfirm({ name: finalName, worktree });
      // The parent closes on success; catch leaves the dialog open on failure.
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    } finally { if (urlBacked) lockGroupNavigation(false); }
  };
  const cancel = () => { if (!busy) onCancel(); };

  return (
    <Backdrop onClose={cancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("tree.newGroup")}
        style={{
          width: 400,
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) void submit();
          if (e.key === "Escape") cancel();
        }}
      >
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 14,
          }}
        >
          {t("tree.newGroup")}
        </div>

        {/* Group name. */}
        <label style={{ display: "block", marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {t("tree.groupName")}
            <span style={{ color: "var(--status-error)", marginLeft: 3 }}>*</span>
          </div>
          <Input
            autoFocus
            autoCapitalize="none"
            value={name}
            onChange={(e) => {
              const v = e.target.value;
              setName(v);
              if (urlBacked) writeGroupDraft(v);
              // Keep the worktree name synchronized until the user edits it independently.
              wt.follow(v);
            }}
          />
        </label>

        {/* Worktree binding needs a repository above the group; a collection has none, so the field is omitted. */}
        {repoRoot && (
          <WorktreeChoiceField
            wt={wt}
            namePlaceholder={name.trim() || undefined}
            hint={t("group.worktreeHint")}
          />
        )}

        {/* Worktree creation failure: a localised title plus the backend's raw detail. */}
        {error && (
          <div
            style={{
              marginTop: 14,
              padding: "8px 10px",
              borderRadius: 6,
              background: "var(--bg-app)",
              border: "1px solid var(--status-error)",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--status-error)" }}>
              {t("worktree.createFailed")}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--text-secondary)",
                lineHeight: 1.5,
                marginTop: 3,
                fontFamily: 'Menlo, Monaco, "Courier New", monospace',
                wordBreak: "break-all",
              }}
            >
              {error}
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button className="vlx-btn" onClick={cancel} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button
            className="vlx-btn vlx-btn-primary"
            onClick={() => void submit()}
            disabled={!canSubmit}
          >
            {t("common.create")}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

/**
 * Move Group to Worktree dialog: binds a group that already exists to a worktree, either a newly created one
 * or one already in the repository. Only the group changes — sessions already inside keep the working
 * directory they were created with, and sessions created afterwards start in the worktree.
 */
export function MoveGroupToWorktree({
  groupId,
  onConfirm,
  onCancel,
}: {
  groupId: string;
  onConfirm: (worktree: WorktreeChoice) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const group = useTermStore((s) => s.groups.find((g) => g.id === groupId)) ?? null;

  // Repository root comes from the worktree bound on an ancestor group, never from this group's own worktree:
  // re-pointing a worktree group must still resolve against the repository it lives in. Without one it is the project
  // the group is bound to, then the project it sits in.
  const [repoRoot] = useState<string | null>(() => {
    const st = useTermStore.getState();
    const g = st.groups.find((x) => x.id === groupId);
    const project = st.projects.find((p) => p.id === g?.projectId);
    return (
      worktreeGroup(st.groups, g?.parentGroupId)?.worktreePath ||
      groupBoundRoot(st.groups, st.projects, groupId) ||
      resolveProjectPath(st.projects, project) ||
      null
    );
  });
  const wt = useWorktreeChoice(repoRoot, "new");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy || !wt.ready) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(wt.choice(group?.name ?? "worktree"));
      // The parent closes on success; catch leaves the dialog open on failure.
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Backdrop onClose={onCancel}>
      <div
        style={{
          width: 400,
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) void submit();
          if (e.key === "Escape") onCancel();
        }}
      >
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 14,
          }}
        >
          {t("worktree.moveGroupTitle")}
        </div>

        <WorktreeChoiceField
          wt={wt}
          namePlaceholder={group?.name || undefined}
          hint={t("worktree.moveGroupHint")}
          modes={["new", "existing"]}
        />

        {/* Worktree creation failure: a localised title plus the backend's raw detail. */}
        {error && (
          <div
            style={{
              marginTop: 14,
              padding: "8px 10px",
              borderRadius: 6,
              background: "var(--bg-app)",
              border: "1px solid var(--status-error)",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--status-error)" }}>
              {t("worktree.createFailed")}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--text-secondary)",
                lineHeight: 1.5,
                marginTop: 3,
                fontFamily: 'Menlo, Monaco, "Courier New", monospace',
                wordBreak: "break-all",
              }}
            >
              {error}
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button className="vlx-btn" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button
            className="vlx-btn vlx-btn-primary"
            onClick={() => void submit()}
            disabled={busy || !wt.ready}
          >
            {t("common.confirm")}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

/**
 * Create with Custom Arguments dialog for agent type, optional session name/arguments, and none/new/existing
 * worktree. Ordinary creation remains immediate. Arguments persist in session configuration, apply to every
 * launch or resume, remain editable, and are split into words before being appended unchanged.
 */
export function NewAgentSession({
  projectId,
  groupId = null,
  parentSessionId,
  initialWtMode = "none",
  onConfirm,
  onCancel,
}: {
  projectId: string;
  /** Group the session is created in; a group bound to a project supplies that project's root. */
  groupId?: string | null;
  parentSessionId: string | null;
  initialWtMode?: "none" | "new" | "existing";
  onConfirm: (opts: {
    kind: SessionKind;
    name: string;
    agentArgs: string;
    permissionMode: string | null;
    /** How the agent is driven from the start: its own terminal interface, or a conversation. */
    engine: SessionEngine;
    worktree: WorktreeChoice;
    /** Executable overriding the kind's default; empty keeps that default. */
    execPath: string;
    /** Working directory for the session; empty means the backend default. Ignored in worktree modes. */
    cwd: string;
    /** Preset this configuration came from, or null when a built-in kind was chosen directly. */
    agentPresetId: string | null;
    /** Set when the user asked to keep this configuration, so the caller saves it before creating. */
    savePreset: { name: string; icon: string | null } | null;
  }) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const agentDefaults = useTermStore((s) => s.agentDefaults);
  const [kind, setKind] = useState<SessionKind>("claude");
  const [name, setName] = useState("");
  // Prefill arguments and permissions from this type's global agent template; users may override or clear.
  const [agentArgs, setAgentArgs] = useState(() => agentDefaults["claude"]?.args ?? "");
  const [permissionMode, setPermissionMode] = useState(
    () => agentDefaults["claude"]?.permissionMode ?? "",
  );
  // Which of the two views this session opens in, which is the same thing as which engine drives it.
  // The dialog starts on the selected agent's configured default; kinds the chat engine cannot drive are
  // forced back to the terminal below.
  const [engine, setEngine] = useState<SessionEngine>(() =>
    defaultEngineFor(kind, useTermStore.getState().agentDefaults),
  );
  // Whether the user chose a view in this dialog. Changing the type then lands on the new type's default,
  // while a deliberate choice survives the switch.
  const engineChosen = useRef(false);
  // Executable for this session alone. Empty falls back to the kind's global default and then to PATH; a
  // value here is what lets two sessions of one kind run different drop-in binaries at the same time.
  const [execPath, setExecPath] = useState("");
  // Presets are listed under the built-in kinds in the type dropdown. Picking one prefills the fields below
  // and is remembered, so the created session can show the preset's name and icon.
  const presets = useTermStore((s) => s.agentPresets);
  const [presetId, setPresetId] = useState<string | null>(null);
  // Keeping this configuration for next time. The preset name falls back to the session name, so the common
  // case is a single checkbox click.
  const [savePreset, setSavePreset] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [presetIcon, setPresetIcon] = useState<string | null>(null);
  const [iconError, setIconError] = useState<string | null>(null);

  // ── Worktree selection: none at project root, create new, or attach existing. initialWtMode distinguishes
  // custom-argument creation's default none from New Worktree Session's new mode. ──
  // Resolve repository root once the way new worktree sessions do: the parent session directory first, then the
  // group's worktree, then the project root, or under a collection the root of the project the group is bound to.
  const [repoRoot] = useState<string | null>(() => {
    const st = useTermStore.getState();
    const parent = parentSessionId
      ? st.sessions.find((s) => s.id === parentSessionId)
      : null;
    return worktreeRepoRoot(st.projects, st.groups, { projectId, groupId, parentCwd: parent?.cwd });
  });
  const wt = useWorktreeChoice(repoRoot, initialWtMode);

  // Working directory for this session. It starts at the repository above it — the parent session's directory, the
  // group's worktree, the project root or the bound project's root — and falls back to the home directory inside a collection with none of
  // them. The user can point it anywhere; worktree modes override it with the worktree path, so the field hides in
  // those modes.
  const [cwd, setCwd] = useState(repoRoot ?? "");
  useEffect(() => {
    if (repoRoot) return;
    let alive = true;
    invoke<string | null>("home_dir")
      .then((h) => {
        // Do not overwrite a directory the user already typed while this was in flight.
        if (alive && h) setCwd((cur) => cur || h);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [repoRoot]);

  // Default session name uses the highest same-kind project number plus one.
  const autoName = (k: SessionKind): string => {
    const all = useTermStore.getState().sessions;
    const label = kindLabel(k);
    const re = new RegExp(`^${label} (\\d+)$`);
    const maxN = all
      .filter((s) => s.projectId === projectId && s.kind === k)
      .reduce((m, s) => {
        const mt = re.exec(s.name);
        return mt ? Math.max(m, Number(mt[1])) : m;
      }, 0);
    return `${label} ${maxN + 1}`;
  };

  // When type changes, replace arguments only if still equal to the old default or empty; preserve user edits.
  // The binary permission toggle can safely follow the new type's default.
  const changeKind = (k: SessionKind) => {
    // Choosing a built-in kind drops the selected preset, including the executable it filled in.
    setPresetId(null);
    setExecPath("");
    setAgentArgs((cur) =>
      cur.trim() === "" || cur === (agentDefaults[kind]?.args ?? "")
        ? agentDefaults[k]?.args ?? ""
        : cur,
    );
    setPermissionMode(agentDefaults[k]?.permissionMode ?? "");
    // Only some agents can be driven as a conversation. Switching to one that cannot must not leave a
    // choice behind that the backend would refuse the moment the session opened. Otherwise the view
    // follows the new type's configured default.
    if (!supportsChatEngine(k)) setEngine("tui");
    else if (!engineChosen.current) {
      setEngine(defaultEngineFor(k, useTermStore.getState().agentDefaults));
    }
    setKind(k);
  };

  /** Adopt a preset: its base kind decides behavior, its launch values prefill the fields below. */
  const choosePreset = (p: AgentPreset) => {
    setPresetId(p.id);
    setKind(p.baseKind);
    setExecPath(p.execPath ?? "");
    setAgentArgs(p.agentArgs ?? "");
    setPermissionMode(p.permissionMode ?? "");
    if (!supportsChatEngine(p.baseKind)) setEngine("tui");
    else if (!engineChosen.current) {
      setEngine(defaultEngineFor(p.baseKind, useTermStore.getState().agentDefaults));
    }
  };

  /** Read a chosen image, downscale it to a square icon and keep it as a data URL. */
  const pickIcon = async (file: File) => {
    setIconError(null);
    try {
      setPresetIcon(await fileToIconDataUrl(file));
    } catch (e) {
      setIconError(e instanceof Error ? e.message : String(e));
    }
  };
  // Permission-toggle support follows the selected agent type; OpenCode has no corresponding flag.
  const permSupported = supportsPermissionToggle(kind);
  // The conversation engine speaks one agent's protocol, so the choice only appears for agents that
  // support it rather than as a disabled control on every other type.
  const chatSupported = supportsChatEngine(kind);
  // An agent without a terminal interface has only the conversation view, so there is nothing to choose.
  const engineChoice = chatSupported && hasTerminalInterface(kind);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New mode always confirms because an empty worktree name falls back; existing requires a selection.
  const canSubmit = !busy && wt.ready;

  const submit = async () => {
    if (busy || !canSubmit) return;
    const finalName = name.trim() || autoName(kind);
    const worktree: WorktreeChoice = wt.choice(finalName);
    setBusy(true);
    setError(null);
    try {
      // Restore em/en dashes to `--` after macOS smart punctuation alters command-line flags.
      await onConfirm({
        kind,
        name: finalName,
        agentArgs: normalizeArgDashes(agentArgs),
        permissionMode: permSupported ? permissionMode || null : null,
        engine: !chatSupported ? "tui" : engineChoice ? engine : "chat",
        worktree,
        cwd: cwd.trim(),
        execPath: execPath.trim(),
        agentPresetId: presetId,
        savePreset: savePreset
          ? { name: presetName.trim() || finalName, icon: presetIcon }
          : null,
      });
      // The parent closes on success; catch keeps the dialog open on failure.
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Backdrop onClose={onCancel}>
      <div
        style={{
          width: 400,
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) void submit();
          if (e.key === "Escape") onCancel();
        }}
      >
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 4,
          }}
        >
          {t("tree.newAgentSessionGroup")}
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            lineHeight: 1.6,
            marginBottom: 14,
          }}
        >
          {t("newAgent.desc")}
        </div>

        <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
          {t("resume.agentType")}
        </div>
        {/* Built-in kinds first, then saved presets under a rule. The value carries its source so the
            two lists can share one dropdown without their ids colliding. */}
        <div style={{ marginBottom: 12 }}>
          <Select
            value={presetId ? `p:${presetId}` : `k:${kind}`}
            onChange={(v) => {
              if (v.startsWith("p:")) {
                const p = presets.find((x) => x.id === v.slice(2));
                if (p) choosePreset(p);
              } else {
                changeKind(v.slice(2) as SessionKind);
              }
            }}
            options={[
              ...AGENT_ARGS_KINDS.map((k) => ({ value: `k:${k}`, label: kindLabel(k), icon: <span aria-hidden="true" style={{ display: "inline-flex" }}>{kindIconEl(k, 14)}</span> })),
              ...presets.map((p, n) => ({
                value: `p:${p.id}`,
                label: p.name,
                icon: <PresetIcon preset={p} size={14} />,
                separatorBefore: n === 0,
              })),
            ]}
            width="100%"
            ariaLabel={t("resume.agentType")}
          />
        </div>

        {/* How the agent is driven. A terminal session runs the agent's own interface; a conversation runs
            it as a protocol peer, with permission buttons, model switching and command completion. */}
        {engineChoice && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
              {t("tree.engineLabel")}
            </div>
            <Select
              value={engine}
              onChange={(v) => {
                engineChosen.current = true;
                setEngine(v as SessionEngine);
              }}
              options={[
                { value: "tui", label: t("tree.engineTui") },
                { value: "chat", label: t("tree.engineChat") },
              ]}
              width="100%"
              ariaLabel={t("tree.engineLabel")}
            />
            <div
              style={{
                fontSize: 11,
                color: "var(--text-muted)",
                lineHeight: 1.5,
                marginTop: 4,
              }}
            >
              {engine === "chat" ? t("tree.engineChatHint") : t("tree.engineTuiHint")}
            </div>
          </div>
        )}

        <label style={{ display: "block", marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {t("tree.sessionNameAuto")}
          </div>
          <Input
            autoCapitalize="none"
            placeholder={`${kindLabel(kind)} N`}
            value={name}
            onChange={(e) => {
              const v = e.target.value;
              setName(v);
              // In new-worktree mode, follow the session name until independently edited.
              wt.follow(v);
            }}
          />
        </label>

        {/* Working directory. A worktree mode supplies its own directory, so the field only shows in none mode. */}
        {wt.mode === "none" && (
          <label style={{ display: "block", marginBottom: 12 }}>
            <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
              {t("tree.workingDirLabel")}
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <Input
                autoCapitalize="none"
                spellCheck={false}
                placeholder={t("tree.workingDirPlaceholder")}
                value={cwd}
                onChange={(e) => setCwd(e.target.value)}
                className="min-w-0 flex-1"
              />
              {(env.isTauri || env.isElectron) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void platform.dialog.pickDirectory().then((picked) => {
                      if (picked) setCwd(picked);
                    });
                  }}
                >
                  {t("createProject.choose")}
                </Button>
              )}
            </div>
          </label>
        )}

        {/* No repository above this session (a collection) means no worktree to create or bind. */}
        {repoRoot && <WorktreeChoiceField wt={wt} namePlaceholder={autoName(kind)} />}

        <label style={{ display: "block" }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {t("tree.agentArgsLabel")}
          </div>
          <Input
            autoFocus
            autoCapitalize="none"
            placeholder="--model opus"
            value={agentArgs}
            onChange={(e) => setAgentArgs(e.target.value)}
          />
        </label>

        <label style={{ display: "block", marginTop: 12 }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {t("preset.execPathLabel")}
          </div>
          <Input
            autoCapitalize="none"
            spellCheck={false}
            placeholder={t("preset.execPathPlaceholder")}
            value={execPath}
            onChange={(e) => setExecPath(e.target.value)}
          />
          <div
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              lineHeight: 1.5,
              marginTop: 4,
            }}
          >
            {t("preset.execPathHint")}
          </div>
        </label>

        {/* Keep this configuration for reuse. Saving is what turns a one-off launch into a menu entry. */}
        <div style={{ marginTop: 12 }}>
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: "var(--text-primary)",
              cursor: "pointer",
            }}
          >
            <Checkbox
              checked={savePreset}
              onCheckedChange={(next) => setSavePreset(next === true)}
            />
            {t("preset.saveLabel")}
          </label>
          {savePreset && (
            <div style={{ marginTop: 8, marginLeft: 24 }}>
              <Input
                autoCapitalize="none"
                placeholder={name.trim() || t("preset.namePlaceholder")}
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
              />
              <div
                style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}
              >
                {presetIcon ? (
                  <img
                    src={presetIcon}
                    alt=""
                    style={{ width: 20, height: 20, borderRadius: 4, flex: "none" }}
                  />
                ) : (
                  <span style={{ flex: "none" }}>{kindIconEl(kind)}</span>
                )}
                <label
                  className="vlx-input"
                  style={{
                    flex: "none",
                    width: "auto",
                    padding: "3px 10px",
                    fontSize: 12,
                    cursor: "pointer",
                  }}
                >
                  {t("preset.iconChoose")}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      // Clear the input so choosing the same file twice fires change again.
                      e.target.value = "";
                      if (f) void pickIcon(f);
                    }}
                  />
                </label>
                {presetIcon && (
                  <button
                    type="button"
                    className="vlx-input"
                    style={{
                      flex: "none",
                      width: "auto",
                      padding: "3px 10px",
                      fontSize: 12,
                      cursor: "pointer",
                    }}
                    onClick={() => {
                      setPresetIcon(null);
                      setIconError(null);
                    }}
                  >
                    {t("preset.iconClear")}
                  </button>
                )}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: iconError ? "var(--status-error)" : "var(--text-muted)",
                  lineHeight: 1.5,
                  marginTop: 4,
                }}
              >
                {iconError ?? t("preset.iconHint")}
              </div>
            </div>
          )}
        </div>

        {/* Supported agents use the backend permission catalogue; other agents retain the bypass switch. */}
        <div style={{ marginTop: 12 }}>
          <div role="group" aria-label={t("info.permission")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: permSupported ? "var(--text-primary)" : "var(--text-muted)",
              cursor: permSupported ? "pointer" : "default",
            }}
          >
            {["claude", "codex", "opencode", "antigravity"].includes(kind) ? (
              <>
                {t("info.permission")}
                <AgentPermissionSelect key={kind} kind={kind} value={permissionMode} onChange={setPermissionMode} />
              </>
            ) : (
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Checkbox
                  disabled={!permSupported}
                  checked={permSupported && permissionMode === "skip"}
                  onCheckedChange={(next) => setPermissionMode(next === true ? "skip" : "default")}
                />
                {t("tree.permissionSkipLabel")}
              </label>
            )}
          </div>
          <div
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              lineHeight: 1.5,
              marginTop: 4,
              marginLeft: 24,
            }}
          >
            {["claude", "codex", "opencode", "antigravity"].includes(kind) ? null : permSupported
              ? t("tree.permissionSkipHint")
              : kind === "pi"
                ? t("tree.permissionUnsupportedPi")
                : t("tree.permissionUnsupported")}
          </div>
        </div>

        {/* Failure to create or attach a worktree: a localised title plus the backend's raw detail. */}
        {error && (
          <div
            style={{
              marginTop: 14,
              padding: "8px 10px",
              borderRadius: 6,
              background: "var(--bg-app)",
              border: "1px solid var(--status-error)",
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: "var(--status-error)" }}>
              {t("worktree.createFailed")}
            </div>
            <div
              style={{
                fontSize: 11.5,
                color: "var(--text-secondary)",
                lineHeight: 1.5,
                marginTop: 3,
                fontFamily: 'Menlo, Monaco, "Courier New", monospace',
                wordBreak: "break-all",
              }}
            >
              {error}
            </div>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18 }}>
          <button className="vlx-btn" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button
            className="vlx-btn vlx-btn-primary"
            onClick={() => void submit()}
            disabled={!canSubmit}
          >
            {t("common.create")}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

/**
 * Restore Session dialog selecting an agent type and native session ID to create a preset resume anchor.
 * Existing automatic logic resumes it as-is; backend validation falls back to a new launch if it no longer
 * exists. Optional arguments and skip-permission mode use global defaults, persist, and remain editable.
 */
export function ResumeSession({
  onConfirm,
  onCancel,
}: {
  onConfirm: (opts: {
    kind: SessionKind;
    sessionId: string;
    name: string;
    agentArgs: string;
    permissionMode: string | null;
  }) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const agentDefaults = useTermStore((s) => s.agentDefaults);
  const [kind, setKind] = useState<SessionKind>("claude");
  const [sessionId, setSessionId] = useState("");
  const [name, setName] = useState("");
  // Prefill arguments and permissions from the type's global agent template; users may override or clear.
  const [agentArgs, setAgentArgs] = useState(() => agentDefaults["claude"]?.args ?? "");
  const [permissionMode, setPermissionMode] = useState(
    () => agentDefaults["claude"]?.permissionMode ?? "",
  );
  // On type change, replace arguments only if still at the old default or empty; preserve user edits.
  // Permissions follow the selected agent type's default.
  const changeKind = (k: SessionKind) => {
    setAgentArgs((cur) =>
      cur.trim() === "" || cur === (agentDefaults[kind]?.args ?? "")
        ? agentDefaults[k]?.args ?? ""
        : cur,
    );
    setPermissionMode(agentDefaults[k]?.permissionMode ?? "");
    setKind(k);
  };
  // Permission-toggle support follows the selected agent type; OpenCode has no corresponding flag.
  const permSupported = supportsPermissionToggle(kind);
  const canSubmit = sessionId.trim().length > 0;
  const submit = () => {
    if (!canSubmit) return;
    // Restore em/en dashes to `--` after macOS smart punctuation alters command-line flags.
    onConfirm({
      kind,
      sessionId,
      name,
      agentArgs: normalizeArgDashes(agentArgs),
      permissionMode: permSupported ? permissionMode || null : null,
    });
  };

  return (
    <Backdrop onClose={onCancel}>
      <div
        style={{
          width: 400,
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) submit();
          if (e.key === "Escape") onCancel();
        }}
      >
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 4,
          }}
        >
          {t("resume.title")}
        </div>
        <div
          style={{
            fontSize: 12,
            color: "var(--text-muted)",
            lineHeight: 1.6,
            marginBottom: 14,
          }}
        >
          {t("resume.desc")}
        </div>

        <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
          {t("resume.agentType")}
        </div>
        <div style={{ marginBottom: 12 }}>
          <AgentSelect
            value={kind}
            onChange={(next) => { if (next) changeKind(next); }}
            options={RESUMABLE_KINDS.map((opt) => ({ id: opt.kind, label: opt.label }))}
            ariaLabel={t("resume.agentType")}
          />
        </div>

        <label style={{ display: "block", marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            Session ID<span style={{ color: "var(--status-error)" }}> *</span>
          </div>
          <Input
            autoFocus
            autoCapitalize="none"
            placeholder={kind === "opencode" ? "ses_..." : t("resume.sessionIdPlaceholder")}
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
          />
        </label>

        <label style={{ display: "block", marginBottom: 12 }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {t("tree.sessionNameAuto")}
          </div>
          <Input
            autoCapitalize="none"
            placeholder={`${kindLabel(kind)} N`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label style={{ display: "block" }}>
          <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 4 }}>
            {t("tree.agentArgsLabel")}
          </div>
          <Input
            autoCapitalize="none"
            placeholder="--model opus"
            value={agentArgs}
            onChange={(e) => setAgentArgs(e.target.value)}
          />
        </label>

        {/* Supported agents use the backend permission catalogue; other agents retain the bypass switch. */}
        <div style={{ marginTop: 12 }}>
          <div role="group" aria-label={t("info.permission")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 13,
              color: permSupported ? "var(--text-primary)" : "var(--text-muted)",
              cursor: permSupported ? "pointer" : "default",
            }}
          >
            {["claude", "codex", "opencode", "antigravity"].includes(kind) ? (
              <>
                {t("info.permission")}
                <AgentPermissionSelect key={kind} kind={kind} value={permissionMode} onChange={setPermissionMode} />
              </>
            ) : (
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Checkbox
                  disabled={!permSupported}
                  checked={permSupported && permissionMode === "skip"}
                  onCheckedChange={(next) => setPermissionMode(next === true ? "skip" : "default")}
                />
                {t("tree.permissionSkipLabel")}
              </label>
            )}
          </div>
          <div
            style={{
              fontSize: 11,
              color: "var(--text-muted)",
              lineHeight: 1.5,
              marginTop: 4,
              marginLeft: 24,
            }}
          >
            {["claude", "codex", "opencode", "antigravity"].includes(kind) ? null : permSupported
              ? t("tree.permissionSkipHint")
              : kind === "pi"
                ? t("tree.permissionUnsupportedPi")
                : t("tree.permissionUnsupported")}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 18,
          }}
        >
          <button className="vlx-btn" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button
            className="vlx-btn vlx-btn-primary"
            onClick={submit}
            disabled={!canSubmit}
          >
            {t("resume.confirm")}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}
