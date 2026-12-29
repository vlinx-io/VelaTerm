//! Dialogs supporting the session menu: deletion, session details, Codex notices, group creation, custom
//! agent creation, and session restoration. Extracted from sessionMenu.tsx; useSessionMenu renders them
//! on demand, while shared helpers such as kindLabel, worktreeLabel, and InfoRow live in sessionMenuShared.

import { AgentPermissionSelect } from "../components/AgentPermissionSelect";
import { EnvVarsEditor, serializeEnvMapToJson } from "../components/EnvVarsEditor";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, MessageSquare, Terminal, X } from "lucide-react";
import { normalizeArgDashes } from "../args";
import { Backdrop } from "../components/Backdrop";
import { Field, FieldStack } from "../components/Field";
import Icons from "../components/Icons";
import AgentSelect from "../components/AgentSelect";
import Select from "../components/Select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useGitBranchInfo } from "../hooks/useGitBranch";
import { useSuspendNativeViews } from "../hooks/nativeViewSuspend";
import { dateLocale, useT } from "../i18n";
import {
  type BranchList,
  type CommitInfo,
  gitBranchList,
  gitCheckoutBranch,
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
import { normalizeWorktreePath } from "./LeftSidebar/worktreeNodes";
import {
  formatNativeDeleteAgents,
  nativeDeleteHintKey,
  type NativeDeleteKind,
} from "./nativeDeleteTargets";

export function ConfirmDelete({
  name,
  kind,
  collection,
  batchCount,
  nativeAgents,
  defaultDeleteNative = false,
  onConfirm,
  onCancel,
}: {
  name: string;
  kind: NodeKind;
  /** Wording only: a collection is a project row with no directory of its own. */
  collection?: boolean;
  batchCount?: number;
  /** Supported agent kinds (Codex/Claude/Antigravity) with native conversations in the deleted target. */
  nativeAgents?: NativeDeleteKind[];
  /** Initial checked state for removing native agent conversations (defaults to false). */
  defaultDeleteNative?: boolean;
  onConfirm: (options: { deleteNative: boolean }) => void | Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const isBatch = batchCount != null;
  const nativeCheckboxId = useId();
  const hasNativeTargets = Boolean(nativeAgents && nativeAgents.length > 0);
  const [deleteNative, setDeleteNative] = useState(
    () => hasNativeTargets && defaultDeleteNative,
  );
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = () => { if (!busyRef.current) onCancel(); };
  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try { await onConfirm({ deleteNative: hasNativeTargets && deleteNative }); }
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
        <div style={{ fontSize: "var(--ui-fs-lg)", fontWeight: 600, color: "var(--text-primary)", marginBottom: 10 }}>
          {title}
        </div>
        <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: hasNativeTargets ? 14 : 18 }}>
          {body}
        </div>
        {hasNativeTargets && nativeAgents && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: "10px 12px",
              marginBottom: 16,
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
                cursor: busy ? "default" : "pointer",
              }}
            >
              <Checkbox
                id={nativeCheckboxId}
                checked={deleteNative}
                disabled={busy}
                onCheckedChange={(checked) => setDeleteNative(checked === true)}
              />
              <span>{t("tree.deleteNativeOption", formatNativeDeleteAgents(nativeAgents))}</span>
            </label>
            <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)", lineHeight: 1.5, paddingLeft: 24 }}>
              {t(nativeDeleteHintKey(nativeAgents))}
            </div>
          </div>
        )}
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
        const normDefault = normalizeWorktreePath(defaultPath);
        const matched = normDefault
          ? linked.find((w) => normalizeWorktreePath(w.path) === normDefault)
          : undefined;
        if (matched) {
          setSelected(matched.path);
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
        <div style={{ fontSize: "var(--ui-fs-lg)", fontWeight: 600, color: "var(--text-primary)", marginBottom: 10 }}>
          {t("tree.deleteWorktreeTitle")}
        </div>
        <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 16 }}>
          {t("tree.deleteWorktreeBody")}
        </div>

        {/* Worktree picker, reusing the dropdown styling of "choose an existing worktree". */}
        {loading ? (
          <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)" }}>{t("worktreeSel.loading")}</div>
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
          <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)", lineHeight: 1.5 }}>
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
              fontSize: "var(--ui-fs)",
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
              fontSize: "var(--ui-fs-sm)",
              color: "var(--text-secondary)",
              lineHeight: 1.5,
              fontFamily: "var(--font-mono)",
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
            style={{ fontSize: "var(--ui-fs-lg)", fontWeight: 600, color: "var(--text-primary)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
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
        {(session.muted || runtime?.muted) && (
          <InfoRow label={t("info.notifications")} value={t("info.muted")} />
        )}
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
            style={{ fontSize: "var(--ui-fs-lg)", fontWeight: 600, color: "var(--text-primary)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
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
          <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)", marginBottom: 8 }}>
            {t("info.recentCommits")}
          </div>
          {commits === null && !commitsErr && (
            <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-muted)" }}>{t("common.loading")}</div>
          )}
          {commitsErr && (
            <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-muted)" }}>{dim}</div>
          )}
          {commits !== null && commits.length === 0 && (
            <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-muted)" }}>{t("info.noCommits")}</div>
          )}
          {commits !== null && commits.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {commits.map((c) => (
                <div key={c.hash} style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                  <span
                    style={{
                      flex: "0 0 auto",
                      fontFamily: "var(--font-mono)",
                      fontSize: "var(--ui-fs-sm)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    {c.hash}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: "var(--ui-fs)", color: "var(--text-primary)", wordBreak: "break-word" }}>
                      {c.subject}
                    </span>
                    <span style={{ display: "block", fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginTop: 2 }}>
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
            style={{ fontSize: "var(--ui-fs-lg)", fontWeight: 600, color: "var(--text-primary)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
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
  initialPath?: string | null,
): WorktreeChoiceState {
  const [mode, setMode] = useState<WtMode>(initialMode);
  const [name, setNameRaw] = useState("");
  const [nameEdited, setNameEdited] = useState(false);
  const [existing, setExisting] = useState<WorktreeEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>(() =>
    initialMode === "existing" && initialPath ? initialPath : "",
  );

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
        if (linked.length > 0) {
          setSelected((cur) => {
            const target = normalizeWorktreePath(cur || initialPath);
            const matched = target
              ? linked.find((w) => normalizeWorktreePath(w.path) === target)
              : undefined;
            return matched ? matched.path : linked[0].path;
          });
        }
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
  }, [mode, existing, repoRoot, initialPath]);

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
  className,
}: {
  wt: WorktreeChoiceState;
  namePlaceholder?: string;
  hint?: string;
  modes?: WtMode[];
  className?: string;
}) {
  const t = useT();
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex flex-col gap-1">
        <div className="text-ui-xs font-medium text-muted-foreground">
          {t("worktreeSel.label")}
        </div>
        <div
          role="radiogroup"
          aria-label={t("worktreeSel.label")}
          className={cn(
            "grid w-full gap-0.5 rounded-md border border-border bg-muted p-0.5",
            modes.length === 2 ? "grid-cols-2" : "grid-cols-3",
          )}
        >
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
                role="radio"
                aria-checked={on}
                onClick={() => wt.setMode(m)}
                className={cn(
                  "inline-flex min-h-[calc(var(--sh-ctrl-h,34px)-6px)] cursor-pointer items-center justify-center rounded-sm px-2.5 py-1 text-ui-sm transition-[background-color,color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45",
                  on
                    ? "bg-card font-medium text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Create mode: the worktree name, used for both directory and branch. It follows the dialog's own name by default and can be changed separately. */}
      {wt.mode === "new" && (
        <label className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="shrink-0 text-ui-xs font-medium text-muted-foreground">
              {t("worktree.worktreeNameLabel")}
            </span>
            <span
              className="truncate text-ui-xs text-muted-foreground/80"
              title={t("worktree.worktreeNameHint")}
            >
              {t("worktree.worktreeNameHint")}
            </span>
          </div>
          <Input
            autoCapitalize="none"
            placeholder={namePlaceholder}
            value={wt.name}
            onChange={(e) => wt.setName(e.target.value)}
          />
        </label>
      )}

      {/* Attach mode: list the worktrees that already exist in the repository, excluding the main working tree and bare repositories. */}
      {wt.mode === "existing" && (
        <div>
          {wt.loading ? (
            <div className="text-ui-sm text-muted-foreground">
              {t("worktreeSel.loading")}
            </div>
          ) : wt.existing && wt.existing.length > 0 ? (
            <Select
              value={wt.selected}
              onChange={wt.setSelected}
              options={wt.existing.map((w) => ({ value: w.path, label: worktreeLabel(w) }))}
              width="100%"
              menuPortal
              ariaLabel={t("worktreeSel.label")}
            />
          ) : (
            <div className="text-ui-sm leading-relaxed text-muted-foreground">
              {wt.loadError ? t("worktreeSel.loadFailed") : t("worktreeSel.empty")}
            </div>
          )}
        </div>
      )}

      {hint && wt.mode !== "none" && (
        <div className="text-ui-xs leading-relaxed text-muted-foreground">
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
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !e.shiftKey) void submit();
          if (e.key === "Escape") cancel();
        }}
      >
        <div
          style={{
            fontSize: "var(--ui-fs-lg)",
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 14,
          }}
        >
          {t("tree.newGroup")}
        </div>

        {/* Group name. */}
        <label style={{ display: "block", marginBottom: 12 }}>
          <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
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
            className="mb-3"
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
            <div style={{ fontSize: "var(--ui-fs-sm)", fontWeight: 600, color: "var(--status-error)" }}>
              {t("worktree.createFailed")}
            </div>
            <div
              style={{
                fontSize: "var(--ui-fs-sm)",
                color: "var(--text-secondary)",
                lineHeight: 1.5,
                marginTop: 3,
                fontFamily: "var(--font-mono)",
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
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !e.shiftKey) void submit();
          if (e.key === "Escape") onCancel();
        }}
      >
        <div
          style={{
            fontSize: "var(--ui-fs-lg)",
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
          className="mb-3"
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
            <div style={{ fontSize: "var(--ui-fs-sm)", fontWeight: 600, color: "var(--status-error)" }}>
              {t("worktree.createFailed")}
            </div>
            <div
              style={{
                fontSize: "var(--ui-fs-sm)",
                color: "var(--text-secondary)",
                lineHeight: 1.5,
                marginTop: 3,
                fontFamily: "var(--font-mono)",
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
  initialWtPath = null,
  onConfirm,
  onCancel,
}: {
  projectId: string;
  /** Group the session is created in; a group bound to a project supplies that project's root. */
  groupId?: string | null;
  parentSessionId: string | null;
  initialWtMode?: "none" | "new" | "existing";
  /** Worktree preselected when opening in existing-worktree mode. */
  initialWtPath?: string | null;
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
    /** Per-session environment variables as JSON (`{ "KEY": "VAL" }`); null when none. */
    envJson: string | null;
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
  const [envMap, setEnvMap] = useState<Record<string, string>>({});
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
    return (
      worktreeRepoRoot(st.projects, st.groups, { projectId, groupId, parentCwd: parent?.cwd }) ||
      initialWtPath ||
      null
    );
  });
  const wt = useWorktreeChoice(repoRoot, initialWtMode, initialWtPath);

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
  // Keep worktree-focused creation compact by collapsing rarely-used launch overrides under Advanced,
  // while opening Advanced by default when entered via "New with launch args…".
  const [advancedOpen, setAdvancedOpen] = useState(() => initialWtMode === "none");
  const iconInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const descId = useId();
  const advancedSectionId = useId();

  // New mode always confirms because an empty worktree name falls back; existing requires a selection.
  const canSubmit = !busy && wt.ready;
  const catalogPermission = ["claude", "codex", "opencode", "antigravity"].includes(kind);
  const permissionFallbackHint = permSupported
    ? t("tree.permissionSkipHint")
    : kind === "pi"
      ? t("tree.permissionUnsupportedPi")
      : t("tree.permissionUnsupported");
  // Surface how many advanced overrides are active when the Advanced drawer is collapsed.
  const advancedActiveCount =
    (agentArgs.trim().length > 0 ? 1 : 0) +
    (execPath.trim().length > 0 ? 1 : 0) +
    (Object.keys(envMap).length > 0 ? 1 : 0) +
    (savePreset ? 1 : 0) +
    (wt.mode === "none" && cwd.trim().length > 0 && cwd.trim() !== (repoRoot ?? "") ? 1 : 0);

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
        envJson: serializeEnvMapToJson(envMap) || null,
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

  const handleClose = () => {
    if (!busy) onCancel();
  };

  return (
    <Backdrop onClose={handleClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className="flex max-h-[calc(100vh-2rem)] w-[min(520px,calc(100vw-32px))] flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-[var(--sh-shadow-md)]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Escape" && !e.defaultPrevented) handleClose();
        }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/60 px-5 py-3.5">
          <h2
            id={titleId}
            className="text-ui-lg font-semibold leading-snug tracking-tight text-foreground"
          >
            {t("tree.newAgentSessionGroup")}
          </h2>
          <p id={descId} className="sr-only">
            {t("newAgent.desc")}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("common.cancel")}
            disabled={busy}
            onClick={handleClose}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          onKeyDown={(e) => {
            // Prevent Enter from submitting while an IME composition session is active.
            if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) {
              e.preventDefault();
            }
          }}
        >
          <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-4">
            {/* Primary row 1: agent (or saved preset) paired with its permission mode. */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="text-ui-xs font-medium text-muted-foreground">
                  {t("resume.agentType")}
                </div>
                {/* Built-in kinds first, then saved presets under a rule. The value carries its source so the
                    two lists can share one dropdown without their ids colliding. */}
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
                    ...AGENT_ARGS_KINDS.map((k) => ({
                      value: `k:${k}`,
                      label: kindLabel(k),
                      icon: (
                        <span aria-hidden="true" className="inline-flex">
                          {kindIconEl(k, 14)}
                        </span>
                      ),
                    })),
                    ...presets.map((p, n) => ({
                      value: `p:${p.id}`,
                      label: p.name,
                      icon: <PresetIcon preset={p} size={14} />,
                      separatorBefore: n === 0,
                    })),
                  ]}
                  width="100%"
                  searchable
                  menuPortal
                  ariaLabel={t("resume.agentType")}
                />
              </div>

              <div className="flex min-w-0 flex-col gap-1" role="group" aria-label={t("info.permission")}>
                <div className="text-ui-xs font-medium text-muted-foreground">
                  {t("info.permission")}
                </div>
                {catalogPermission ? (
                  <AgentPermissionSelect
                    key={kind}
                    kind={kind}
                    value={permissionMode}
                    onChange={setPermissionMode}
                    width="100%"
                  />
                ) : (
                  <label
                    title={permissionFallbackHint}
                    className={cn(
                      "flex min-h-[var(--sh-ctrl-h,34px)] items-center gap-2 rounded-md border border-input bg-card px-2.5 text-ui-sm shadow-xs",
                      permSupported
                        ? "cursor-pointer text-foreground"
                        : "cursor-not-allowed text-muted-foreground opacity-60",
                    )}
                  >
                    <Checkbox
                      disabled={!permSupported}
                      checked={permSupported && permissionMode === "skip"}
                      onCheckedChange={(next) => setPermissionMode(next === true ? "skip" : "default")}
                    />
                    <span className="truncate">{t("tree.permissionSkipLabel")}</span>
                  </label>
                )}
              </div>
            </div>

            {/* Primary row 2: session name paired with conversation/terminal view when the agent supports both. */}
            <div className={cn("grid grid-cols-1 gap-3", engineChoice && "sm:grid-cols-2")}>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="text-ui-xs font-medium text-muted-foreground">
                  {t("tree.sessionNameAuto")}
                </span>
                <Input
                  autoFocus={initialWtMode !== "none"}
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

              {engineChoice && (
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="text-ui-xs font-medium text-muted-foreground">
                    {t("tree.engineLabel")}
                  </div>
                  <Select
                    value={engine}
                    onChange={(v) => {
                      engineChosen.current = true;
                      setEngine(v as SessionEngine);
                    }}
                    options={[
                      {
                        value: "chat",
                        label: t("tree.engineChat"),
                        description: t("tree.engineChatHint"),
                        icon: <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />,
                      },
                      {
                        value: "tui",
                        label: t("tree.engineTui"),
                        description: t("tree.engineTuiHint"),
                        icon: <Terminal className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />,
                      },
                    ]}
                    width="100%"
                    menuPortal
                    title={engine === "chat" ? t("tree.engineChatHint") : t("tree.engineTuiHint")}
                    ariaLabel={t("tree.engineLabel")}
                  />
                </div>
              )}
            </div>

            {/* No repository above this session (a collection) means no worktree to create or bind. */}
            {repoRoot && <WorktreeChoiceField wt={wt} namePlaceholder={autoName(kind)} />}

            {/* Progressive disclosure for custom launch overrides and preset saving. */}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                aria-expanded={advancedOpen}
                aria-controls={advancedSectionId}
                onClick={() => setAdvancedOpen((cur) => !cur)}
                className="-ml-1.5 inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-ui-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/45"
              >
                <span>{t("settings.catAdvanced")}</span>
                {!advancedOpen && advancedActiveCount > 0 && (
                  <Badge variant="secondary" className="px-1.5 py-0 text-ui-2xs tabular-nums">
                    {advancedActiveCount}
                  </Badge>
                )}
                <ChevronDown
                  className={cn("size-3.5 transition-transform duration-150", advancedOpen && "rotate-180")}
                  aria-hidden="true"
                />
              </button>

              {advancedOpen && (
                <div
                  id={advancedSectionId}
                  className="flex flex-col gap-3 rounded-md border border-border/70 bg-muted/25 p-3"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex min-w-0 flex-col gap-1">
                      <span className="text-ui-xs font-medium text-muted-foreground">
                        {t("tree.agentArgsLabel")}
                      </span>
                      <Input
                        autoFocus={initialWtMode === "none"}
                        autoCapitalize="none"
                        placeholder="--model opus"
                        value={agentArgs}
                        onChange={(e) => setAgentArgs(e.target.value)}
                        className="font-[family-name:var(--font-mono)]"
                      />
                    </label>

                    <label className="flex min-w-0 flex-col gap-1">
                      <span
                        className="text-ui-xs font-medium text-muted-foreground"
                        title={t("preset.execPathHint")}
                      >
                        {t("preset.execPathLabel")}
                      </span>
                      <Input
                        autoCapitalize="none"
                        spellCheck={false}
                        placeholder={t("preset.execPathPlaceholder")}
                        title={t("preset.execPathHint")}
                        value={execPath}
                        onChange={(e) => setExecPath(e.target.value)}
                        className="font-[family-name:var(--font-mono)]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-ui-xs font-medium text-muted-foreground">
                      {t("envVars.label")}
                    </span>
                    <EnvVarsEditor value={envMap} onChange={setEnvMap} />
                  </div>

                  {/* Working directory. A worktree mode supplies its own directory, so the field only shows in none mode. */}
                  {wt.mode === "none" && (
                    <label className="flex flex-col gap-1">
                      <span className="text-ui-xs font-medium text-muted-foreground">
                        {t("tree.workingDirLabel")}
                      </span>
                      <div className="flex items-center gap-2">
                        <Input
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder={t("tree.workingDirPlaceholder")}
                          value={cwd}
                          onChange={(e) => setCwd(e.target.value)}
                          className="min-w-0 flex-1 font-[family-name:var(--font-mono)]"
                        />
                        {(env.isTauri || env.isElectron) && (
                          <Button
                            type="button"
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

                  {/* Keep this configuration for reuse. Saving turns a one-off launch into a menu entry. */}
                  <div className="flex flex-col gap-2">
                    <label className="inline-flex w-fit cursor-pointer items-center gap-2 text-ui-sm text-foreground">
                      <Checkbox
                        checked={savePreset}
                        onCheckedChange={(next) => setSavePreset(next === true)}
                      />
                      <span>{t("preset.saveLabel")}</span>
                    </label>
                    {savePreset && (
                      <div className="flex flex-col gap-1.5 pl-6">
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            autoCapitalize="none"
                            placeholder={name.trim() || t("preset.namePlaceholder")}
                            value={presetName}
                            onChange={(e) => setPresetName(e.target.value)}
                            className="min-w-[160px] flex-1"
                          />
                          {presetIcon ? (
                            <img
                              src={presetIcon}
                              alt=""
                              className="size-5 shrink-0 rounded-[4px]"
                            />
                          ) : (
                            <span className="inline-flex shrink-0">{kindIconEl(kind, 16)}</span>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            title={t("preset.iconHint")}
                            onClick={() => iconInputRef.current?.click()}
                          >
                            {t("preset.iconChoose")}
                          </Button>
                          <input
                            ref={iconInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              // Clear the input so choosing the same file twice fires change again.
                              e.target.value = "";
                              if (f) void pickIcon(f);
                            }}
                          />
                          {presetIcon && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setPresetIcon(null);
                                setIconError(null);
                              }}
                            >
                              {t("preset.iconClear")}
                            </Button>
                          )}
                        </div>
                        {iconError && (
                          <div className="text-ui-xs text-destructive">{iconError}</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Failure to create or attach a worktree: a localised title plus the backend's raw detail. */}
            {error && (
              <Alert variant="destructive" className="flex-col gap-1">
                <AlertTitle className="text-ui-sm">{t("worktree.createFailed")}</AlertTitle>
                <AlertDescription className="break-all font-[family-name:var(--font-mono)] text-ui-xs text-destructive/90">
                  {error}
                </AlertDescription>
              </Alert>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border/60 bg-muted/20 px-5 py-3">
            <Button type="button" variant="outline" size="sm" onClick={handleClose} disabled={busy}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="default" size="sm" disabled={!canSubmit}>
              {t("common.create")}
            </Button>
          </div>
        </form>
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
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === "Enter" && !e.shiftKey) submit();
          if (e.key === "Escape") onCancel();
        }}
      >
        <div
          style={{
            fontSize: "var(--ui-fs-lg)",
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 4,
          }}
        >
          {t("resume.title")}
        </div>
        <div
          style={{
            fontSize: "var(--ui-fs-sm)",
            color: "var(--text-muted)",
            lineHeight: 1.6,
            marginBottom: 14,
          }}
        >
          {t("resume.desc")}
        </div>

        <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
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
          <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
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
          <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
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
          <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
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
              fontSize: "var(--ui-fs)",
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
              fontSize: "var(--ui-fs-xs)",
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

function normGitPath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "");
}

function mapBranchError(
  t: ReturnType<typeof useT>,
  raw: unknown,
  branch: string,
): string {
  const msg = (raw instanceof Error ? raw.message : String(raw ?? "")).toLowerCase();
  if (msg.includes("already exists")) return t("tree.gitBranchExists", branch);
  if (msg.includes("another worktree") || msg.includes("already checked out")) {
    return t("tree.gitBranchInOtherWorktree", branch);
  }
  if (msg.includes("uncommitted changes") || msg.includes("overwritten")) {
    return t("tree.gitBranchDirtyError");
  }
  if (msg.includes("valid git branch name") || msg.includes("cannot be empty")) {
    return t("tree.gitBranchInvalidName");
  }
  if (msg.includes("not a git repository")) return t("merge.notRepo");
  if (msg.includes("was not found")) return t("tree.gitBranchNotFound");
  return t("tree.gitBranchSwitchFailed");
}

/**
 * Switch to an existing local branch or create and check out a new branch in `repoDir`.
 */
export function SwitchBranchDialog({
  repoDir,
  displayName,
  onSwitched,
  onCancel,
}: {
  repoDir: string;
  displayName?: string;
  onSwitched: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<BranchList | null>(null);
  const [mode, setMode] = useState<"switch" | "create">("switch");
  const [targetBranch, setTargetBranch] = useState("");
  const [newBranch, setNewBranch] = useState("");
  const [baseBranch, setBaseBranch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    gitBranchList(repoDir)
      .then((res) => {
        if (!alive) return;
        setData(res);
        const currentCheckout =
          res.branches.find((b) => b.name === res.current)?.checkoutDir ?? repoDir;
        const normCurrent = normGitPath(currentCheckout);
        const switchable = res.branches.filter(
          (b) =>
            b.name !== res.current &&
            (!b.checkoutDir || normGitPath(b.checkoutDir) === normCurrent),
        );
        if (switchable.length > 0) {
          setMode("switch");
          setTargetBranch(switchable[0].name);
        } else {
          setMode("create");
          setTargetBranch("");
        }
        setBaseBranch(res.current ?? res.branches[0]?.name ?? "");
      })
      .catch(() => {
        if (!alive) return;
        setData({ isRepo: false, current: null, branches: [] });
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [repoDir]);

  const currentCheckout =
    data?.branches.find((b) => b.name === data.current)?.checkoutDir ?? repoDir;
  const normCurrent = normGitPath(currentCheckout);

  const switchOptions = (data?.branches ?? []).map((b) => {
    const isCurrent = b.name === data?.current;
    const inOtherWorktree =
      !isCurrent && Boolean(b.checkoutDir && normGitPath(b.checkoutDir) !== normCurrent);
    return {
      value: b.name,
      label: b.name,
      disabled: isCurrent || inOtherWorktree,
      tag: isCurrent
        ? t("tree.gitBranchCurrentTag")
        : inOtherWorktree
          ? t("tree.gitBranchWorktreeTag")
          : undefined,
    };
  });

  const baseOptions = (data?.branches ?? []).map((b) => ({
    value: b.name,
    label: b.name,
    tag: b.name === data?.current ? t("tree.gitBranchCurrentTag") : undefined,
  }));

  const canSubmit =
    !busy &&
    !loading &&
    Boolean(data?.isRepo) &&
    (mode === "switch" ? targetBranch.trim().length > 0 : newBranch.trim().length > 0);

  const submit = async () => {
    if (!canSubmit) return;
    const chosen = mode === "switch" ? targetBranch.trim() : newBranch.trim();
    setBusy(true);
    setError(null);
    try {
      await gitCheckoutBranch(
        repoDir,
        chosen,
        mode === "create",
        mode === "create" ? baseBranch || null : null,
      );
      setBusy(false);
      onSwitched();
    } catch (err) {
      setError(mapBranchError(t, err, chosen));
      setBusy(false);
    }
  };

  return (
    <Backdrop onClose={() => { if (!busy) onCancel(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("tree.gitSwitchBranchTitle")}
        style={{
          width: 420,
          maxWidth: "calc(100vw - 24px)",
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !e.defaultPrevented && !busy) {
            e.stopPropagation();
            onCancel();
          }
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ fontSize: "var(--ui-fs-lg)", fontWeight: 600, color: "var(--text-primary)" }}>
            {t("tree.gitSwitchBranchTitle")}
          </div>
          <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-secondary)" }}>
            {displayName ? `${displayName} · ` : ""}
            {data?.current
              ? t("tree.gitCurrentBranch", data.current)
              : t("tree.gitDetachedHead")}
          </div>
        </div>

        {loading ? (
          <div role="status" style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)" }}>
            {t("common.loading")}
          </div>
        ) : !data?.isRepo ? (
          <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-secondary)" }}>
            {t("merge.notRepo")}
          </div>
        ) : (
          <>
            <div style={{ display: "flex", gap: 6 }} role="tablist">
              {(
                [
                  ["switch", t("tree.gitSwitchTab")],
                  ["create", t("tree.gitCreateBranchTab")],
                ] as const
              ).map(([key, label]) => {
                const on = mode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className="vlx-btn"
                    disabled={busy}
                    onClick={() => {
                      setMode(key);
                      setError(null);
                    }}
                    style={{
                      flex: 1,
                      padding: "6px 8px",
                      fontSize: "var(--ui-fs-sm)",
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

            {mode === "switch" ? (
              switchOptions.some((o) => !o.disabled) ? (
                <Field label={t("tree.gitTargetBranchLabel")} as="div">
                  <Select
                    value={targetBranch}
                    onChange={(v) => {
                      setTargetBranch(v);
                      setError(null);
                    }}
                    options={switchOptions}
                    searchable
                    menuPortal
                    disabled={busy}
                    width="100%"
                    ariaLabel={t("tree.gitTargetBranchLabel")}
                  />
                </Field>
              ) : (
                <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)", lineHeight: 1.5 }}>
                  {t("tree.gitNoOtherBranches")}
                </div>
              )
            ) : (
              <FieldStack>
                <Field label={t("tree.gitNewBranchNameLabel")} required>
                  <Input
                    autoFocus
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={busy}
                    placeholder="feat/my-change"
                    value={newBranch}
                    onChange={(e) => {
                      setNewBranch(e.target.value);
                      setError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing && canSubmit) {
                        e.preventDefault();
                        void submit();
                      }
                    }}
                  />
                </Field>
                {baseOptions.length > 0 && (
                  <Field label={t("tree.gitBaseBranchLabel")} as="div">
                    <Select
                      value={baseBranch}
                      onChange={setBaseBranch}
                      options={baseOptions}
                      searchable
                      menuPortal
                      disabled={busy}
                      width="100%"
                      ariaLabel={t("tree.gitBaseBranchLabel")}
                    />
                  </Field>
                )}
              </FieldStack>
            )}
          </>
        )}

        {error && (
          <div
            role="alert"
            style={{
              padding: "8px 10px",
              borderRadius: 6,
              background: "var(--bg-app)",
              border: "1px solid var(--status-error)",
              fontSize: "var(--ui-fs-sm)",
              color: "var(--text-secondary)",
              lineHeight: 1.5,
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="vlx-btn" disabled={busy} onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button
            type="button"
            className="vlx-btn vlx-btn-primary"
            disabled={!canSubmit}
            onClick={() => void submit()}
          >
            {busy
              ? t("common.loading")
              : mode === "switch"
                ? t("tree.gitSwitchConfirm")
                : t("tree.gitCreateBranchConfirm")}
          </button>
        </div>
      </div>
    </Backdrop>
  );
}

export interface GitMenuSyncState {
  phase: "running" | "done" | "error";
  message: string;
  onOpenPanel?: () => void;
}

/** Floating status pill for background Fetch / Pull / Push actions triggered from context menus. */
export function GitSyncNotice({
  state,
  onDismiss,
}: {
  state: GitMenuSyncState;
  onDismiss: () => void;
}) {
  const t = useT();
  const isError = state.phase === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      aria-live="polite"
      style={{
        position: "fixed",
        top: 44,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 9999,
        maxWidth: "min(520px, calc(100vw - 24px))",
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 12px",
        borderRadius: 8,
        background: "var(--bg-panel)",
        border: `1px solid ${isError ? "var(--status-error)" : "var(--border-strong)"}`,
        boxShadow: "var(--sh-shadow-md)",
        fontSize: "var(--ui-fs-sm)",
        color: "var(--text-primary)",
      }}
    >
      <span style={{ flex: 1, lineHeight: 1.4 }}>{state.message}</span>
      {isError && state.onOpenPanel && (
        <button
          type="button"
          className="vlx-btn"
          style={{ padding: "3px 8px", fontSize: "var(--ui-fs-xs)" }}
          onClick={() => {
            state.onOpenPanel?.();
            onDismiss();
          }}
        >
          {t("tree.gitOpenPanel")}
        </button>
      )}
      {state.phase !== "running" && (
        <button
          type="button"
          className="vlx-btn"
          aria-label={t("common.close")}
          style={{ padding: "3px 7px", fontSize: "var(--ui-fs-xs)" }}
          onClick={onDismiss}
        >
          {t("common.close")}
        </button>
      )}
    </div>
  );
}
