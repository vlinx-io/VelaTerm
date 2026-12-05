//! Pull/merge request preview and creation dialog built on the shared FormModal.
//! Supports AI-assisted drafting and regeneration of title, description, and draft state
//! while keeping the target base branch under the user's explicit control.

import { useState } from "react";
import { FormModal, type FieldDef } from "../../../components/FormModal";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "../../../i18n";
import {
  gitDraftPullRequest,
  gitOpenPullRequest,
  type PrOutcome,
} from "../../../ipc/commands";

export interface PullRequestModalProps {
  cwd: string;
  provider: "github" | "gitlab" | "gitea";
  branch: string;
  base: string;
  /** Optional selectable base branches; when omitted, the modal targets `base` directly. */
  candidates?: string[];
  initialTitle: string;
  initialBody: string;
  initialDraft?: boolean;
  /** Optional non-blocking notice shown when an initial AI draft fell back to commit suggestions. */
  initialError?: string;
  /** Active session agent kind so headless drafting prefers the user's current agent. */
  caller?: string | null;
  onBaseChange?: (base: string) => void;
  onSubmitted: (outcome: PrOutcome) => void;
  onCancel: () => void;
}

export function PullRequestModal({
  cwd,
  provider,
  branch,
  base,
  candidates,
  initialTitle,
  initialBody,
  initialDraft = false,
  initialError = "",
  caller = null,
  onBaseChange,
  onSubmitted,
  onCancel,
}: PullRequestModalProps) {
  const t = useT();
  const isGitLab = provider === "gitlab";
  const openLabel = isGitLab ? t("git.pr.openMr") : t("git.pr.open");

  const [values, setValues] = useState({
    base,
    title: initialTitle,
    body: initialBody,
    draft: initialDraft ? "1" : "",
  });
  // Bump the FormModal key whenever AI regenerates fields so inputs reset to the fresh draft.
  const [formVersion, setFormVersion] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState(initialError);

  const selectedBase = values.base || base;
  const baseOptions = candidates && candidates.length > 0
    ? [...new Set([selectedBase, ...candidates])].map((name) => ({ value: name, label: name }))
    : null;

  const generateWithAi = async () => {
    if (generating) return;
    setGenerating(true);
    setGenError("");
    try {
      const drafted = await gitDraftPullRequest(cwd, selectedBase, caller);
      setValues((prev) => ({
        base: prev.base || selectedBase,
        title: drafted.title || prev.title,
        body: drafted.body,
        draft: drafted.draft || prev.draft === "1" ? "1" : "",
      }));
      setFormVersion((v) => v + 1);
    } catch (e) {
      setGenError(e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(false);
    }
  };

  const fields: FieldDef[] = [
    ...(baseOptions
      ? [{
          key: "base",
          label: t("git.pr.baseField"),
          select: baseOptions,
        }]
      : []),
    { key: "title", label: t("git.pr.titleField"), autoFocus: true, placeholder: branch },
    {
      key: "body",
      label: t("git.pr.bodyField"),
      render: (value, onChange, context) => (
        <Textarea
          className="git-pr-body"
          rows={6}
          value={value}
          disabled={context.disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      ),
    },
    {
      key: "draft",
      type: "checkbox",
      label: t("git.pr.draftField"),
    },
  ];

  return (
    <FormModal
      key={formVersion}
      title={
        provider === "gitea"
          ? t("git.pr.formTitle")
          : t("git.pr.formTitleProvider", provider)
      }
      description={
        isGitLab
          ? t("git.pr.formDescriptionMr", branch, selectedBase)
          : t("git.pr.formDescription", branch, selectedBase)
      }
      fields={fields}
      initial={values}
      onValuesChange={(next) => {
        const nextBase = next.base || selectedBase;
        if (nextBase !== selectedBase) onBaseChange?.(nextBase);
        setValues({
          base: nextBase,
          title: next.title ?? "",
          body: next.body ?? "",
          draft: next.draft ?? "",
        });
      }}
      submitLabel={openLabel}
      submittingLabel={t("git.pr.opening")}
      secondaryAction={
        typeof gitDraftPullRequest === "function"
          ? {
              label: generating ? t("git.pr.generating") : t("git.pr.generateAi"),
              onClick: () => void generateWithAi(),
            }
          : undefined
      }
      busy={generating}
      error={genError || undefined}
      width={480}
      onSubmit={async (submitted) => {
        const targetBase = submitted.base || selectedBase;
        const draft = submitted.draft === "1";
        const outcome = draft
          ? await gitOpenPullRequest(cwd, targetBase, submitted.title ?? "", submitted.body ?? "", true)
          : await gitOpenPullRequest(cwd, targetBase, submitted.title ?? "", submitted.body ?? "");
        onSubmitted(outcome);
      }}
      onCancel={onCancel}
    />
  );
}
