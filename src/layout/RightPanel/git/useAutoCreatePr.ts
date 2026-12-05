//! One-click Auto Create PR/MR orchestration for the right-panel Git tab.
//!
//! Runs a guarded sequence against the repository and branch that started the flow:
//! behind-only fast-forward -> stage unstaged/untracked -> AI commit message & commit ->
//! branch compare -> push -> AI PR draft -> either preview confirmation modal (default)
//! or direct creation when the user disables `prConfirmBeforeCreate` in Settings.

import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../../../i18n";
import {
  gitBranchCompare,
  gitChangedFiles,
  gitCommit,
  gitDraftMessage,
  gitDraftPullRequest,
  gitOpenPullRequest,
  gitPrProvider,
  gitPrStatus,
  gitPull,
  gitPush,
  gitStage,
  type GitPrProvider,
  type GitPrStatus,
  type PrOutcome,
} from "../../../ipc/commands";
import { getGitStatus } from "../../../ipc/info";
import type { GitStatus } from "../../../types";
import { readCommitDraft, writeCommitDraft } from "./commitDrafts";
import type { ChangeGroups } from "./useGitPanel";

export const COMPARE_BASE_KEY = "vlx.git.compareBase:";

export function readCompareBase(root: string): string | null {
  try {
    return localStorage.getItem(COMPARE_BASE_KEY + root);
  } catch {
    return null;
  }
}

export function writeCompareBase(root: string, base: string): void {
  try {
    localStorage.setItem(COMPARE_BASE_KEY + root, base);
  } catch {
    // The choice then lasts until the tab closes.
  }
}

export type AutoPrStep =
  | "pull"
  | "stage"
  | "commitMessage"
  | "commit"
  | "push"
  | "draftPr"
  | "creating";

export interface AutoPrPreview {
  provider: "github" | "gitlab" | "gitea";
  branch: string;
  base: string;
  candidates: string[];
  title: string;
  body: string;
  draft: boolean;
  notice?: string;
}

export interface AutoCreatePrState {
  provider: GitPrProvider | null;
  prStatus: GitPrStatus | null;
  reloadPrStatus: () => void;
  step: AutoPrStep | null;
  error: string;
  clearError: () => void;
  opened: PrOutcome | null;
  clearOpened: () => void;
  preview: AutoPrPreview | null;
  closePreview: () => void;
  handlePreviewSubmitted: (outcome: PrOutcome) => void;
  canRun: boolean;
  startAutoPr: () => Promise<void>;
}

export function useAutoCreatePr({
  cwd,
  root,
  status,
  groups,
  busy,
  refreshToken,
  confirmBeforeCreate,
  caller,
  onRefresh,
}: {
  cwd: string;
  root: string;
  status: GitStatus | null;
  groups: ChangeGroups;
  busy: boolean;
  refreshToken: number;
  confirmBeforeCreate: boolean;
  caller?: string | null;
  onRefresh: () => void;
}): AutoCreatePrState {
  const t = useT();
  const [provider, setProvider] = useState<GitPrProvider | null>(null);
  const [prStatus, setPrStatus] = useState<GitPrStatus | null>(null);
  const [statusTick, setStatusTick] = useState(0);
  const [step, setStep] = useState<AutoPrStep | null>(null);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<PrOutcome | null>(null);
  const [preview, setPreview] = useState<AutoPrPreview | null>(null);

  const runIdRef = useRef(0);
  const runningRef = useRef(false);
  const confirmRef = useRef(confirmBeforeCreate);
  confirmRef.current = confirmBeforeCreate;

  const branch = status?.branch ?? null;
  const head = status?.head ?? null;

  const reloadPrStatus = useCallback(() => {
    setStatusTick((n) => n + 1);
  }, []);

  // Reset per-repository state and invalidate any in-flight pipeline when switching repositories.
  useEffect(() => {
    runIdRef.current += 1;
    runningRef.current = false;
    setStep(null);
    setError("");
    setOpened(null);
    setPreview(null);
    setProvider(null);
    setPrStatus(null);
    if (!cwd || typeof gitPrProvider !== "function") return;
    let alive = true;
    void gitPrProvider(cwd)
      .then((p) => {
        if (alive) setProvider(p);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [cwd]);

  useEffect(() => {
    if (!cwd || !provider?.available || !branch || typeof gitPrStatus !== "function") {
      setPrStatus(null);
      return;
    }
    let alive = true;
    void gitPrStatus(cwd)
      .then((s) => {
        if (alive) setPrStatus(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [cwd, provider, branch, head, refreshToken, statusTick]);

  const hasActiveOrMergedPr =
    prStatus != null && (prStatus.state === "open" || prStatus.state === "draft" || prStatus.state === "merged");
  const canRun = Boolean(
    cwd &&
      branch &&
      !status?.operation &&
      groups.conflicts.length === 0 &&
      provider?.available &&
      provider.provider &&
      !hasActiveOrMergedPr &&
      !busy &&
      !step,
  );

  const startAutoPr = useCallback(async () => {
    if (!cwd || !branch || !provider?.available || !provider.provider) return;
    if (runningRef.current || busy || status?.operation || groups.conflicts.length > 0) return;

    const providerKind = provider.provider;
    const pinnedBranch = branch;
    const runId = ++runIdRef.current;
    const isStale = () => runIdRef.current !== runId;

    runningRef.current = true;
    setError("");
    setOpened(null);
    setPreview(null);

    try {
      const readFresh = async () => {
        const [freshStatus, freshList] = await Promise.all([
          getGitStatus(cwd),
          gitChangedFiles(cwd),
        ]);
        if (isStale()) return null;
        if (!freshStatus.isRepo || freshStatus.branch !== pinnedBranch) {
          throw new Error(t("git.pr.autoBranchChanged"));
        }
        if (freshStatus.operation) {
          throw new Error(t("git.pr.autoOperationInProgress"));
        }
        if (freshList.files.some((f) => f.status === "conflicted")) {
          throw new Error(t("git.pr.autoConflicts"));
        }
        return { freshStatus, files: freshList.files };
      };

      let snap = await readFresh();
      if (!snap) return;

      // 1. Fast-forward behind-only branch before committing; never auto-merge diverged history.
      if (snap.freshStatus.upstream && snap.freshStatus.behind > 0) {
        if (snap.freshStatus.ahead > 0) {
          throw new Error(t("git.pr.autoDiverged"));
        }
        setStep("pull");
        await gitPull(cwd, "ff-only");
        snap = await readFresh();
        if (!snap) return;
      }

      // 2. Stage all unstaged/untracked changes if any exist.
      const toStage = snap.files
        .filter((f) => Boolean(f.worktree) && f.status !== "conflicted")
        .map((f) => f.path);
      if (toStage.length > 0) {
        setStep("stage");
        await gitStage(cwd, toStage);
        snap = await readFresh();
        if (!snap) return;
      }

      // 3. Commit staged changes, drafting a commit message via headless AI when the draft box is empty.
      const stagedCount = snap.files.filter((f) => Boolean(f.index) && f.status !== "conflicted").length;
      if (stagedCount > 0) {
        let message = readCommitDraft(cwd).trim();
        if (!message) {
          setStep("commitMessage");
          message = (await gitDraftMessage(cwd, caller)).trim();
          if (isStale()) return;
          if (!message) throw new Error(t("git.pr.autoEmptyCommitMessage"));
        }
        setStep("commit");
        await gitCommit(cwd, message, false, null);
        writeCommitDraft(cwd, "");
        onRefresh();
        snap = await readFresh();
        if (!snap) return;
      }

      // 4. Compare branch against the remembered or default base branch.
      const rememberedBase = readCompareBase(root);
      let cmp = null;
      try {
        cmp = await gitBranchCompare(cwd, rememberedBase);
      } catch (e) {
        if (rememberedBase && /not found/i.test(String(e))) {
          cmp = await gitBranchCompare(cwd, null);
        } else {
          throw e;
        }
      }
      if (isStale()) return;
      if (!cmp || cmp.ahead === 0) {
        throw new Error(t("git.pr.autoNoCommits"));
      }

      // 5. Push/publish the branch before drafting or opening the PR.
      if (snap.freshStatus.upstream && snap.freshStatus.behind > 0) {
        throw new Error(t("git.pr.autoDiverged"));
      }
      if (!snap.freshStatus.upstream || snap.freshStatus.ahead > 0) {
        setStep("push");
        await gitPush(cwd, false);
        if (isStale()) return;
        onRefresh();
      }

      // 6. Draft PR title/body/draft via headless coding agent.
      setStep("draftPr");
      const shouldConfirm = confirmRef.current;
      let drafted: { title: string; body: string; draft: boolean } | null = null;
      let draftError = "";
      try {
        const res = await gitDraftPullRequest(cwd, cmp.base, caller);
        if (isStale()) return;
        drafted = { title: res.title, body: res.body, draft: res.draft };
      } catch (e) {
        if (isStale()) return;
        draftError = e instanceof Error ? e.message : String(e);
        if (!shouldConfirm) {
          throw new Error(draftError);
        }
      }

      const title = drafted?.title || cmp.suggestedTitle || pinnedBranch;
      const body = drafted ? drafted.body : (cmp.suggestedBody ?? "");
      const draft = drafted?.draft ?? false;

      // 7. Either open the preview confirmation modal (default) or create directly.
      if (shouldConfirm) {
        setPreview({
          provider: providerKind,
          branch: pinnedBranch,
          base: cmp.base,
          candidates: cmp.candidates,
          title,
          body,
          draft,
          notice: draftError || undefined,
        });
        return;
      }

      setStep("creating");
      const outcome = draft
        ? await gitOpenPullRequest(cwd, cmp.base, title, body, true)
        : await gitOpenPullRequest(cwd, cmp.base, title, body);
      if (isStale()) return;
      setOpened(outcome);
      onRefresh();
      reloadPrStatus();
    } catch (e) {
      if (!isStale()) {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      if (!isStale()) {
        runningRef.current = false;
        setStep(null);
      }
    }
  }, [
    branch,
    busy,
    caller,
    cwd,
    groups.conflicts.length,
    onRefresh,
    provider,
    reloadPrStatus,
    root,
    status?.operation,
    t,
  ]);

  const handlePreviewSubmitted = useCallback(
    (outcome: PrOutcome) => {
      setPreview(null);
      setOpened(outcome);
      onRefresh();
      reloadPrStatus();
    },
    [onRefresh, reloadPrStatus],
  );

  return {
    provider,
    prStatus,
    reloadPrStatus,
    step,
    error,
    clearError: useCallback(() => setError(""), []),
    opened,
    clearOpened: useCallback(() => setOpened(null), []),
    preview,
    closePreview: useCallback(() => setPreview(null), []),
    handlePreviewSubmitted,
    canRun,
    startAutoPr,
  };
}
