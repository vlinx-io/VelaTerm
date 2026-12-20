//! Unified Git branch-merge dialog, replacing the separate merge-to-parent and merge-from-parent
//! flows. Users choose both source and target branches and can swap direction, using real branch
//! names without an invented baseline concept. The merge runs in the target branch's checked-out
//! worktree and is unavailable when the target is not checked out. Dirty source changes are committed
//! first with a required message. Conflicts remain in place for resolution in the target worktree.
//! Mounted at the App root, it reads mergeTarget from the store and supports Git-backed sessions.

import { useEffect, useState } from "react";
import { useT } from "../i18n";
import { useSuspendNativeViews } from "../hooks/nativeViewSuspend";
import { Backdrop } from "./Backdrop";
import { RebasedPluginLink } from "../plugins/rebasedLink";
import {
  gitBranchList,
  gitMergeApply,
  gitMergePreview,
  type BranchList,
  type MergeBranchesPreview,
} from "../ipc/commands";
import { useTermStore } from "../store/termStore";
import { projectRoot, resolveProjectPath, sessionRoot, worktreeGroup } from "../types";
import Select from "./Select";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type Phase = "loading" | "notRepo" | "ready" | "working" | "done" | "conflict" | "error";

export function MergeModal() {
  const target = useTermStore((s) => s.mergeTarget);
  const sessions = useTermStore((s) => s.sessions);
  const groups = useTermStore((s) => s.groups);
  const projects = useTermStore((s) => s.projects);
  const close = useTermStore((s) => s.closeMerge);

  if (!target) return null;
  // Direct directory targets (such as virtual worktree rows) skip entity lookup.
  if (typeof target !== "string") {
    const directDir = target.repoDir.trim();
    if (!directDir) return null;
    return (
      <RepositoryMergeModal
        key={`dir:${directDir}`}
        repoDir={directDir}
        displayName={target.displayName ?? ""}
        onClose={close}
      />
    );
  }

  // mergeTarget may identify a session, group, or project whose directory is mergeable.
  const session = sessions.find((s) => s.id === target);
  const group = !session ? groups.find((g) => g.id === target) : undefined;
  const project = !session && !group ? projects.find((p) => p.id === target) : undefined;
  const entity = session ?? group ?? project;
  // Resolve the repository directory from worktree first, then session cwd, then project root.
  // A group uses the worktree bound on it or an ancestor, else the project root, matching the sidebar Git menu. Under
  // a collection the project root is that of the project the group is bound to.
  const entityRoot = project
    ? (projectRoot(project) ?? resolveProjectPath(projects, project))
    : sessionRoot(projects, groups, session ?? (group ? { projectId: group.projectId, groupId: group.id } : null));
  const repoDir = (
    session?.worktreePath ||
    session?.cwd ||
    (group ? worktreeGroup(groups, group.id)?.worktreePath : null) ||
    entityRoot ||
    ""
  ).trim();

  if (!entity) return null;
  return <RepositoryMergeModal key={target} repoDir={repoDir} displayName={entity.name} onClose={close} />;
}

/** Shared merge flow for session menus and URL-addressable repository workspaces. */
export function RepositoryMergeModal({ repoDir, displayName = "", initialSource = "", initialTarget = "", onClose: close, onChanged, onSelection }: {
  repoDir: string; displayName?: string; initialSource?: string; initialTarget?: string;
  onClose: () => void; onChanged?: () => void; onSelection?: (source: string, target: string) => void;
}) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>("loading");
  const [branches, setBranches] = useState<BranchList | null>(null);
  const [source, setSource] = useState("");
  const [targetBranch, setTargetBranch] = useState("");
  const [preview, setPreview] = useState<MergeBranchesPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [commitMsg, setCommitMsg] = useState("");
  const [error, setError] = useState("");
  const [conflicts, setConflicts] = useState<string[]>([]);

  // Suspend native browser views while visible so they cannot cover the dialog.
  useSuspendNativeViews(true);

  // Load branches on open. Default the source to the current branch and require an explicit target.
  useEffect(() => {
    setPhase("loading");
    setBranches(null);
    setSource("");
    setTargetBranch("");
    setPreview(null);
    setCommitMsg("");
    setError("");
    setConflicts([]);
    if (!repoDir) {
      setPhase("notRepo");
      return;
    }
    let alive = true;
    void gitBranchList(repoDir)
      .then((b) => {
        if (!alive) return;
        if (!b.isRepo) {
          setPhase("notRepo");
          return;
        }
        setBranches(b);
        setSource(initialSource || b.current || "");
        setTargetBranch(initialTarget);
        setPhase("ready");
      })
      .catch((e) => {
        if (!alive) return;
        setError(String(e));
        setPhase("error");
      });
    return () => {
      alive = false;
    };
  }, [repoDir, initialSource, initialTarget]);

  const sameBranch = !!source && source === targetBranch;

  // Once distinct branches are selected, load the diff summary, availability, and both dirty states.
  useEffect(() => {
    setPreview(null);
    if (!repoDir || !source || !targetBranch || sameBranch) return;
    let alive = true;
    setPreviewLoading(true);
    void gitMergePreview(repoDir, source, targetBranch)
      .then((p) => {
        if (!alive) return;
        setPreview(p);
        // For a dirty source worktree, prefill the session/group name as an editable commit message.
        if (p.sourceDirty) {
          setCommitMsg((prev) => (prev.trim() ? prev : displayName));
        }
      })
      .catch((e) => {
        if (!alive) return;
        setError(String(e));
        setPhase("error");
      })
      .finally(() => {
        if (alive) setPreviewLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [repoDir, source, targetBranch, sameBranch, displayName]);

  const canMerge =
    !!preview &&
    preview.available &&
    !preview.upToDate &&
    !sameBranch &&
    // A dirty source worktree requires a nonempty message for its automatic commit.
    (!preview.sourceDirty || commitMsg.trim().length > 0);

  const reasonText = (reason: string): string => {
    switch (reason) {
      case "same_branch":
        return t("merge.sameBranch");
      case "branch_not_found":
        return t("merge.branchGone");
      case "target_not_checked_out":
        return t("merge.targetNotCheckedOut", targetBranch);
      default:
        return "";
    }
  };

  const doMerge = async () => {
    if (!preview) return;
    setPhase("working");
    setError("");
    try {
      const outcome = await gitMergeApply(
        repoDir,
        source,
        targetBranch,
        preview.sourceDirty ? commitMsg.trim() : null,
      );
      onChanged?.();
      if (outcome.conflict) {
        setConflicts(outcome.conflicts);
        setPhase("conflict");
        return;
      }
      if (!outcome.merged) {
        setError(outcome.message);
        setPhase("error");
        return;
      }
      setPhase("done");
    } catch (e) {
      setError(String(e));
      setPhase("error");
    }
  };

  const swap = () => {
    setSource(targetBranch);
    setTargetBranch(source);
    onSelection?.(targetBranch, source);
  };

  const mono = "var(--font-mono, monospace)";
  const branchNames = branches?.branches.map((b) => b.name) ?? [];
  const branchOptions = branchNames.map((n) => ({ value: n, label: n }));

  return (
    <Backdrop zIndex={1200} onClose={phase === "working" ? () => {} : close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("merge.title")}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          width: 480,
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "calc(100vh - 64px)",
          overflowY: "auto",
          background: "var(--bg-panel)",
          border: "1px solid var(--border-strong)",
          borderRadius: 10,
          padding: 18,
          boxShadow: "0 10px 40px rgba(0,0,0,0.5)",
        }}
      >
        <div
          style={{
            fontSize: "var(--ui-fs-lg)",
            fontWeight: 600,
            color: "var(--text-primary)",
            marginBottom: 6,
          }}
        >
          {t("merge.title")}
        </div>
        <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)", marginBottom: 14 }}>
          {t("merge.desc")}
        </div>

        {phase === "loading" && (
          <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-muted)" }}>
            {t("merge.loadingBranches")}
          </div>
        )}

        {phase === "notRepo" && (
          <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-muted)" }}>
            {t("merge.notRepo")}
          </div>
        )}

        {(phase === "ready" || phase === "working") && branches && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {/* Direction: source branch to target branch, with a swap action. */}
            <div style={{ display: "flex", alignItems: "flex-end", gap: 8 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
                  {t("merge.sourceLabel")}
                </div>
                <Select
                  value={source}
                  options={branchOptions}
                  placeholder={t("merge.selectBranch")}
                  disabled={phase === "working"}
                  width="100%"
                  mono
                  onChange={(value) => { setSource(value); onSelection?.(value, targetBranch); }}
                />
              </div>
              <button
                type="button"
                className="vlx-btn"
                title={t("merge.swap")}
                aria-label={t("merge.swap")}
                onClick={swap}
                disabled={phase === "working" || (!source && !targetBranch)}
                style={{ height: 32, padding: "0 9px", fontSize: "var(--ui-fs-lg)", flex: "none" }}
              >
                ⇄
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
                  {t("merge.targetLabel")}
                </div>
                <Select
                  value={targetBranch}
                  options={branchOptions}
                  placeholder={t("merge.selectBranch")}
                  disabled={phase === "working"}
                  width="100%"
                  mono
                  onChange={(value) => { setTargetBranch(value); onSelection?.(source, value); }}
                />
              </div>
            </div>

            {/* Preflight: identical/incomplete selections, loading, diff summary, and notices. */}
            {sameBranch ? (
              <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--warning, #c9a227)" }}>
                {t("merge.sameBranch")}
              </div>
            ) : !source || !targetBranch ? (
              <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)" }}>
                {t("merge.pickHint")}
              </div>
            ) : previewLoading ? (
              <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-muted)" }}>
                {t("merge.loadingDiff")}
              </div>
            ) : preview ? (
              <>
                <div>
                  <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)", marginBottom: 4 }}>
                    {t("merge.changes", preview.target)}
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: 10,
                      maxHeight: 200,
                      overflow: "auto",
                      background: "var(--bg-app)",
                      border: "1px solid var(--border)",
                      borderRadius: 6,
                      fontFamily: mono,
                      fontSize: "var(--ui-fs-sm)",
                      lineHeight: 1.5,
                      color: "var(--text-primary)",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {preview.diffStat.trim() || t("merge.noChanges")}
                  </pre>
                </div>

                {/* Why merging is unavailable, such as an unchecked-out target or missing branch. */}
                {!preview.available && (
                  <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--warning, #c9a227)" }}>
                    {reasonText(preview.reason)}
                  </div>
                )}
                {/* Already up to date: the source is contained in the target. */}
                {preview.available && preview.upToDate && (
                  <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)" }}>
                    {t("merge.upToDate")}
                  </div>
                )}
                {/* Warn, but do not block, when the target worktree is dirty. */}
                {preview.available && !preview.upToDate && preview.targetDirty && (
                  <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--warning, #c9a227)" }}>
                    {t("merge.targetDirty")}
                  </div>
                )}
                {/* Commit a dirty source worktree first using the user's message. */}
                {preview.available && !preview.upToDate && preview.sourceDirty && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-muted)" }}>
                      {t("merge.commitMsgLabel")}
                    </div>
                    <Input
                      type="text"
                      value={commitMsg}
                      onChange={(e) => setCommitMsg(e.target.value)}
                      placeholder={t("merge.commitMsgPlaceholder")}
                      disabled={phase === "working"}
                    />
                    <div style={{ fontSize: "var(--ui-fs-sm)", color: "var(--text-muted)" }}>
                      {t("merge.sourceDirtyNote")}
                    </div>
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}

        {phase === "conflict" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-primary)" }}>
              {t("merge.conflictMsg", targetBranch)}
            </div>
            <pre
              style={{
                margin: 0,
                padding: 10,
                background: "var(--bg-app)",
                border: "1px solid var(--border)",
                borderRadius: 6,
                fontFamily: mono,
                fontSize: "var(--ui-fs-sm)",
                color: "var(--text-primary)",
                whiteSpace: "pre-wrap",
              }}
            >
              {conflicts.join("\n")}
            </pre>
            <RebasedPluginLink onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) close(); }} cwd={preview?.targetDir || repoDir} values={{ gitView: "changes", gitMode: "conflicts", gitFile: conflicts[0] ?? null, gitAction: null }}>{t("gw.conflicts")}</RebasedPluginLink>
          </div>
        )}

        {phase === "done" && (
          <div style={{ fontSize: "var(--ui-fs)", color: "var(--text-primary)" }}>
            {t("merge.doneMsg", source, targetBranch)}
          </div>
        )}

        {phase === "error" && (
          <div
            style={{
              fontSize: "var(--ui-fs)",
              color: "var(--danger, #e05252)",
              whiteSpace: "pre-wrap",
            }}
          >
            {error}
          </div>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 8,
            marginTop: 18,
          }}
        >
          {(phase === "ready" || phase === "working") && (
            <>
              <Button variant="outline" size="sm" onClick={close} disabled={phase === "working"}>
                {t("common.cancel")}
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => void doMerge()}
                disabled={phase === "working" || !canMerge}
              >
                {phase === "working"
                  ? t("merge.working")
                  : preview?.sourceDirty
                    ? t("merge.commitAndApply")
                    : t("merge.apply")}
              </Button>
            </>
          )}
          {(phase === "done" ||
            phase === "conflict" ||
            phase === "error" ||
            phase === "loading" ||
            phase === "notRepo") && (
            <Button variant="default" size="sm" onClick={close}>
              {t("merge.close")}
            </Button>
          )}
        </div>
      </div>
    </Backdrop>
  );
}
