//! The pieces a conversation is drawn from, shared by both readings of a session.
//!
//! A session recorded by a terminal-driven agent and a session driven live by the chat engine arrive
//! through different paths but describe the same things: someone said something, the agent answered, a tool
//! ran. These components are that shared vocabulary, so both views look identical and only one of them has
//! to be styled.

import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type ReactNode } from "react";

import { velaSailMarkEl } from "../../../components/brandIcons";
import Icons from "../../../components/Icons";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fmtTokens } from "../../../format";
import { dateLocale, useT } from "../../../i18n";
import { platform } from "../../../platform";
import { env } from "../../../platform/env";
import {
  capturePasteData,
  insertPathsIntoTextField,
  isLocalDesktop,
  resolveClipboardFiles,
} from "../../../terminal/clipboardFiles";
import { imageFromNativeClipboard } from "../../../terminal/imageInput";
import { formatSubmissionError } from "../../../ipc/backendError";
import {
  resolveChatImage,
  loadChatTool,
  chatToolContextKey,
  chatHistorySessionId,
  hasBoundedChatDetails,
  chatManifest,
  readCompleteDetail,
  type ChatRow,
  type ChatImage,
  type ChatImageValue,
  type ChatRewindScope,
  type SubagentInfo,
} from "../../../ipc/chat";
import { useTermStore } from "../../../store/termStore";
import { attachImages, attachmentRejectionNote, dataUrl, MAX_IMAGES } from "./attachments";
import { useImageMenu } from "./useImageMenu";
import { ChatImagePreview } from "./ChatImagePreview";
import { Markdown } from "./markdown";
import { hideCodexMemoryCitation } from "./codexMemoryCitation";
import { ReplyTranslation, SentTranslation, useOriginalMessage } from "../../../translation/Message";
import { parseAnsweredQuestions, parsePlanText, type AnsweredQuestion } from "./questionForm";
import { OpenPlanButton } from "./OpenPlanButton";
import { artifactPaths, ToolBody, toolSummary } from "./toolCards";
import { ArtifactCards } from "../doc/artifact/ArtifactCard";
import { DeferredContents } from "./DeferredContents";
import { ChildConversation } from "./ChildConversation";
import { CommandFindings, parseCommandFindings } from "./CommandFindings";
import { runSummaryText, type ToolRow, type TurnFold } from "./toolRuns";
import { copyAttributes } from "./selectionCopy";
import { handleMessageCopy, useMessageCopyMenu } from "./useMessageCopyMenu";
import { useTextFieldMenu } from "./useTextFieldMenu";

/**
 * What to show for the instant a message was written.
 *
 * The date is dropped for anything said today, which is nearly everything anyone is reading: a
 * conversation held this morning does not need every line stamped with the year. Older messages keep the
 * day, and the full date and time stay in the tooltip either way.
 */
function messageTime(at: string | number | undefined): { short: string; full: string } | null {
  if (at === undefined || at === null || at === "") return null;
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  const locale = dateLocale();
  const now = new Date();
  const today =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const day = d.toLocaleDateString(locale, { month: "numeric", day: "numeric" });
  return { short: today ? time : `${day} ${time}`, full: d.toLocaleString(locale) };
}

/** Compact elapsed time used beside a completed answer and by the live working indicator. */
export function formatTurnDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1_000));
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (totalMinutes > 0) return `${totalMinutes}m ${seconds}s`;
  return `${seconds}s`;
}

function LiveTurnDuration({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return <span className="sv-working-time">{formatTurnDuration(now - startedAt)}</span>;
}

/** Copy the original message text without its timestamp, attachments, or action labels. */
function MessageCopyButton({ text }: { text: string }) {
  const t = useT();
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "failed">("idle");
  const request = useRef(0);

  useEffect(() => {
    setStatus("idle");
    return () => { request.current += 1; };
  }, [text]);

  useEffect(() => {
    if (status !== "copied") return;
    const timer = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const copy = async () => {
    if (status === "copying") return;
    const id = ++request.current;
    setStatus("copying");
    try {
      await platform.clipboard.writeText(text, { reportFailure: true });
      if (request.current === id) setStatus("copied");
    } catch {
      if (request.current === id) setStatus("failed");
    }
  };
  const label = t(status === "copied" ? "common.copied" : status === "failed" ? "common.copyFailed" : "common.copy");

  return (
    <button
      type="button"
      className="sv-message-copy-button"
      title={label}
      aria-label={label}
      disabled={status === "copying"}
      aria-busy={status === "copying"}
      onClick={() => void copy()}
    >
      {status === "copied" ? <Icons.check size={16} /> : status === "failed" ? <Icons.x size={16} /> : <Icons.copy size={16} />}
      <span className="sv-sr" aria-live="polite">{status === "copied" || status === "failed" ? label : ""}</span>
    </button>
  );
}

/** Load snapshot-backed bytes only when the row or queue item containing this image is actually mounted. */
export function ChatImageView({
  image,
  className,
  alt,
}: {
  image: ChatImageValue;
  className: string;
  alt: string;
}) {
  const t = useT();
  const [preview, setPreview] = useState(false);
  const [imageError,setImageError]=useState<string | null>(null);
  const [resolved, setResolved] = useState<ChatImage | null>(() => ("data" in image ? image : null));
  useEffect(() => {
    setPreview(false);
    setImageError(null);
    const controller=new AbortController();
    let disposed = false;
    if ("data" in image) {
      setResolved(image);
      return () => {
        disposed = true;
      };
    }
    setResolved(null);
    void resolveChatImage(image,false,controller.signal)
      .then((value) => {
        if (!disposed) setResolved(value);
      })
      .catch(cause => {if (!disposed) setImageError(String(cause));});
    return () => {
      disposed = true;
      controller.abort();
    };
  }, [image]);
  const src = resolved ? dataUrl(resolved) : "";
  const original=async()=>dataUrl(await resolveChatImage(image,true));
  const { onContextMenu, imageMenu } = useImageMenu(src, () => setPreview(true),original);
  if (!resolved) return imageError ? <span>
    <span role="alert">{imageError}</span>
    <button className="vlx-btn" onClick={()=>{
      void original().then(async src=>(await import("../../../platform/imageActions")).saveImage(src)).catch(cause=>setImageError(String(cause)));
    }}>{t("chat.imageSave")}</button>
  </span> : null;
  return (
    <>
      <img
        className={`${className} sv-image-trigger`}
        src={src}
        alt={alt}
        loading="lazy"
        role="button"
        tabIndex={0}
        aria-label={alt || t("crepe.image")}
        aria-haspopup="dialog"
        onClick={() => setPreview(true)}
        onContextMenu={onContextMenu}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            event.stopPropagation();
            setPreview(true);
          }
        }}
      />
      {imageMenu}
      {preview && <ChatImagePreview src={src} alt={alt} original={original}
        loadOriginal={"data" in image ? undefined:async(signal)=>dataUrl(await resolveChatImage(image,"view",signal))} onClose={() => setPreview(false)} />}
    </>
  );
}

/** The author line every message and every agent turn opens with. */
function MessageHead({
  who,
  icon,
  at,
  durationMs,
  actions,
}: {
  who: string;
  icon?: ReactNode;
  at?: string | number;
  durationMs?: number;
  /** Controls placed at the end of the line. */
  actions?: ReactNode;
}) {
  const when = messageTime(at);
  return (
    <div className="sv-msg-head">
      <span className="sv-msg-author">
        <span className="sv-msg-mark" aria-hidden>
          {icon}
        </span>
        <span className="sv-msg-who">{who}</span>
      </span>
      {when ? (
        <time className="sv-msg-time" title={when.full}>
          {when.short}
        </time>
      ) : null}
      {durationMs !== undefined && Number.isFinite(durationMs) ? (
        <span className="sv-msg-duration">· {formatTurnDuration(durationMs)}</span>
      ) : null}
      {actions}
    </div>
  );
}

/**
 * The line that opens an agent turn: its mark, its name, when it replied, and how long the turn took.
 *
 * Drawn once per turn rather than once per message, so the agent's reasoning, tool calls and prose all
 * sit under a single author line. A reasoning row right below a prompt otherwise carries no author of
 * its own, and reads as though the person had written it.
 */
export function TurnHead({
  who,
  icon,
  at,
  durationMs,
  fold,
  onToggleFold,
}: {
  who: string;
  icon?: ReactNode;
  at?: number;
  durationMs?: number;
  /** The turn's interim work, when it has any to hide. */
  fold?: TurnFold;
  onToggleFold?: (fold: TurnFold) => void;
}) {
  const t = useT();
  const label = fold ? (fold.collapsed ? t("chat.turnFold.show", fold.steps) : t("chat.turnFold.hide")) : "";
  const toggle = fold && onToggleFold ? (
    <button
      type="button"
      className="sv-turn-fold"
      title={label}
      aria-expanded={!fold.collapsed}
      onClick={() => onToggleFold(fold)}
    >
      <Icons.chevR size={13} className={fold.collapsed ? "sv-caret" : "sv-caret sv-caret-open"} />
      {label}
    </button>
  ) : null;
  return (
    <div className="sv-turn-head">
      <MessageHead who={who} icon={icon} at={at} durationMs={durationMs} actions={toggle} />
    </div>
  );
}

/** Guidance shown when an agent handles rewind in its terminal view rather than in conversation view. */
export interface RewindGuide {
  title: string;
  tooltip: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * A message from the person or from the agent, with whatever was attached to it.
 *
 * The two sides are drawn differently because they are different kinds of thing. The agent's answer is a
 * document: an author line — its mark, its name, when it wrote — and then prose down the page. What you
 * said is an instruction, usually one line, and it needs to be findable when you scroll back through a long
 * session. So it sits on a quiet prompt surface under the same author-and-time line used by the answer.
 *
 * Both start their text on the same left edge, so an answer and the question above it read as one exchange.
 */
export function MessageBubble({
  rowId,
  who,
  isUser,
  icon,
  at,
  text,
  copyAvailable=true,
  images,
  durationMs,
  showHead = true,
  streaming,
  hideMemoryCitation,
  renderText,
  footnote,
  onRewind,
  onEditSend,
  rewindDisabledReason,
  editDisabledReason,
  rewindScopes,
  rewindGuide,
  openRewindToken,
  onRewindMenuOpened,
}: {
  rowId?: string;
  who: string;
  isUser: boolean;
  /** The agent's mark, shown in the margin beside its answers. */
  icon?: ReactNode;
  /** When it was written: epoch milliseconds from the live engine, an ISO string from a recording. */
  at?: string | number;
  text: string;
  copyAvailable?:boolean;
  images?: ChatImageValue[];
  /** Total wall-clock time for a completed assistant turn. */
  durationMs?: number;
  /** Draw the author line. Inside a marked turn the turn's own line already names the speaker. */
  showHead?: boolean;
  streaming?: boolean;
  hideMemoryCitation?: boolean;
  /** Draw the body from the raw text instead of Markdown; the archive marks search literals in it. */
  renderText?: (text: string) => ReactNode;
  /** A muted line under the body, such as the tools an archived turn used. */
  footnote?: ReactNode;
  /** Present for top-level user turns; availability is separate from visibility. */
  onRewind?: (scope: ChatRewindScope) => void;
  onEditSend?: (text: string, images: ChatImageValue[]) => void;
  rewindDisabledReason?: string;
  editDisabledReason?: string;
  rewindScopes?: ChatRewindScope[];
  rewindGuide?: RewindGuide;
  /** A new token asks this already-rendered message to open its normal rewind scope menu. */
  openRewindToken?: number;
  /** Acknowledge the one-shot request after the target message has opened its menu. */
  onRewindMenuOpened?: (token: number) => void;
}) {
  text = useOriginalMessage(rowId, text);
  if (!isUser && hideMemoryCitation) text = hideCodexMemoryCitation(text, streaming);
  const t = useT();
  const [rewindMenu, setRewindMenu] = useState<"rewind" | "edit" | false>(false);
  const [editing, setEditing] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const toolsRef = useRef<HTMLDivElement | null>(null);
  const { onContextMenu: onBodyContextMenu, copyMenu } = useMessageCopyMenu(copyAvailable && !editing ? text : undefined);
  useEffect(() => {
    if (openRewindToken === undefined) return;
    setRewindMenu("rewind");
    window.requestAnimationFrame(() => rootRef.current?.scrollIntoView({ block: "center" }));
    onRewindMenuOpened?.(openRewindToken);
  }, [openRewindToken, onRewindMenuOpened]);
  useEffect(() => {
    if (!rewindMenu) return;
    const onDown = (event: MouseEvent) => {
      if (!toolsRef.current?.contains(event.target as Node)) setRewindMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRewindMenu(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [rewindMenu]);
  // Pictures come before the words, the way they sit above the input while being written.
  const pictures =
    images && images.length > 0 ? (
      <div className="sv-msg-images">
        {images.map((image, i) => (
          <ChatImageView
            key={"attachmentId" in image ? image.attachmentId : i}
            image={image}
            className="sv-msg-image"
            alt=""
          />
        ))}
      </div>
    ) : null;
  const originalBody = text ? (renderText ? renderText(text) : <Markdown text={text} />) : null;
  const body = rowId && !isUser ? <ReplyTranslation rowId={rowId} text={text} original={originalBody} streaming={streaming} /> : originalBody;

  if (isUser) {
    const rewind =
      rewindGuide ? (
        <span className="sv-rewind">
          <button
            type="button"
            className="sv-rewind-button"
            title={rewindGuide.tooltip}
            aria-label={t("chat.rewind.title")}
            aria-expanded={rewindMenu === "rewind"}
            onClick={() => setRewindMenu((open) => (open === "rewind" ? false : "rewind"))}
          >
            <Icons.restart size={16} />
          </button>
        </span>
      ) : onRewind ? (
        <span className="sv-rewind">
          <button
            className="sv-rewind-button"
            title={rewindDisabledReason || t("chat.rewind.title")}
            disabled={!!rewindDisabledReason || !rewindScopes?.length}
            aria-label={t("chat.rewind.title")}
            aria-expanded={rewindMenu === "rewind"}
            onClick={() => setRewindMenu((open) => (open === "rewind" ? false : "rewind"))}
          >
            <Icons.restart size={16} />
          </button>
          {rewindMenu === "rewind" && !rewindDisabledReason ? (
            <span className="sv-rewind-menu sv-popover">
              {rewindScopes?.map((scope) => (
                <button
                  key={scope}
                  className="sv-rewind-choice"
                  onClick={() => {
                    setRewindMenu(false);
                    onRewind(scope);
                  }}
                >
                  {t(`chat.rewind.${scope}` as "chat.rewind.conversation")}
                </button>
              ))}
            </span>
          ) : null}
        </span>
      ) : null;
    const edit = rewindGuide ? (
      onEditSend || copyAvailable !== false ? (
        <button
          type="button"
          className="sv-message-edit-button"
          title={rewindGuide.tooltip}
          aria-label={t("chat.rewind.edit")}
          aria-expanded={rewindMenu === "edit"}
          onClick={() => setRewindMenu((open) => (open === "edit" ? false : "edit"))}
        >
          <Icons.rename size={16} />
        </button>
      ) : null
    ) : onEditSend ? (
      <button
        className="sv-message-edit-button"
        disabled={!!editDisabledReason}
        title={editDisabledReason || t("chat.rewind.edit")}
        aria-label={t("chat.rewind.edit")}
        onClick={() => setEditing(true)}
      >
        <Icons.rename size={16} />
      </button>
    ) : null;
    return (
      <div className="sv-msg sv-msg-user" ref={rootRef}>
        <div className="sv-msg-turn">
          <MessageHead who={who} icon={icon ?? <span className="sv-user-sail">{velaSailMarkEl(14)}</span>} at={at} />
          <div className="sv-msg-body" onCopy={handleMessageCopy} onContextMenu={onBodyContextMenu}>
            {!editing && (text || rewind || edit || rewindGuide) ? <div className="sv-message-tools" ref={toolsRef} {...copyAttributes.ignore}>
              {rewind}
              {edit}
              {text && copyAvailable ? <MessageCopyButton text={text} /> : null}
              {rewindGuide && rewindMenu !== false ? (
                <div className="sv-rewind-menu sv-rewind-guide sv-popover" role="dialog" aria-label={rewindGuide.title}>
                  <div className="sv-rewind-guide-head">
                    <Icons.restart size={15} />
                    <strong>{rewindGuide.title}</strong>
                  </div>
                  <div className="sv-rewind-guide-body">{rewindGuide.description}</div>
                  {rewindGuide.onAction && rewindGuide.actionLabel ? (
                    <div className="sv-rewind-guide-actions">
                      <button
                        type="button"
                        className="sv-allow sv-rewind-guide-btn"
                        onClick={() => {
                          setRewindMenu(false);
                          rewindGuide.onAction?.();
                        }}
                      >
                        <Icons.terminal size={15} />
                        <span>{rewindGuide.actionLabel}</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div> : null}
            <div className="sv-message-content">
            {editing ? <MessageEditor text={text} images={images} disabled={!!editDisabledReason}
              onCancel={() => setEditing(false)} onSend={onEditSend} /> : <>{pictures}{rowId ? <SentTranslation rowId={rowId} original={body} /> : body}{footnote}</>}
            </div>
            {copyMenu}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="sv-msg sv-msg-assistant">
      {showHead ? <MessageHead who={who} icon={icon} at={at} durationMs={durationMs} /> : null}
      {pictures}
      {body || footnote ? (
        <div className="sv-msg-body" onCopy={handleMessageCopy} onContextMenu={onBodyContextMenu}>
          {body}
          {footnote}
          {copyMenu}
        </div>
      ) : null}
    </div>
  );
}

/** Keep an edit's attachments local until the user reviews and confirms the replacement. */
function MessageEditor({ text, images = [], disabled, onCancel, onSend }: {
  text: string;
  images?: ChatImageValue[];
  disabled: boolean;
  onCancel: () => void;
  onSend?: (text: string, images: ChatImageValue[]) => void;
}) {
  const t = useT();
  const [editedText, setEditedText] = useState(text);
  const [attachments, setAttachments] = useState(images);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = useRef(images);
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const enqueue = (load: () => Promise<File[]>) => {
    pending.current += 1;
    setBusy(true);
    queue.current = queue.current.then(async () => {
      if (!active.current) return;
      const files = await load();
      if (!active.current) return;
      const maxMb = useTermStore.getState().chatImageMaxMb;
      const result = await attachImages(current.current, files, { maxBytes: maxMb * 1024 * 1024 });
      if (!active.current) return;
      current.current = result.attachments;
      setAttachments(result.attachments);
      setNote(attachmentRejectionNote(result.rejected, maxMb, t));
    }).catch(() => {
      if (active.current) setNote(t("chat.attach.unreadable", "clipboard"));
    }).finally(() => {
      pending.current -= 1;
      if (active.current) setBusy(pending.current > 0);
    });
  };
  const onPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const field = event.currentTarget;
    const captured = capturePasteData(event.clipboardData);
    const local = isLocalDesktop();
    if (!captured.hasFileSignal && (captured.text || !env.isTauri)) return;
    if (!local && !captured.images.length) return;
    event.preventDefault();
    if (local) {
      enqueue(async () => {
        const resolved = await resolveClipboardFiles(captured.images, { loadMissingImages: true }).catch(() => null);
        if (resolved) {
          if (resolved.otherPaths.length && field.isConnected && !field.disabled) {
            insertPathsIntoTextField(field, resolved.otherPaths);
          }
          return resolved.imageFiles;
        }
        if (captured.images.length) return captured.images;
        if (!env.isTauri || captured.text) return [];
        return imageFromNativeClipboard().then(file => [file]).catch(() => []);
      });
    } else if (captured.images.length) {
      enqueue(() => Promise.resolve(captured.images));
    }
  };
  const remove = (index: number) => {
    current.current = current.current.filter((_, i) => i !== index);
    setAttachments(current.current);
    setNote(null);
  };
  const { onContextMenu, textFieldMenu } = useTextFieldMenu({ onImage: file => enqueue(() => Promise.resolve([file])), onCopyFailed: setNote });
  return <div className="sv-message-editor" aria-busy={busy}>
    {textFieldMenu}
    {attachments.length > 0 ? <div className="sv-attach">
      {attachments.map((image, index) => <div className="sv-attach-item" key={"attachmentId" in image ? image.attachmentId : index}>
        <ChatImageView image={image} className="sv-attach-thumb" alt="" />
        <button type="button" className="sv-attach-drop" disabled={disabled || busy}
          title={t("chat.attach.remove")} aria-label={t("chat.attach.remove")} onClick={() => remove(index)}><Icons.x size={12} /></button>
      </div>)}
    </div> : null}
    {note ? <div className="sv-attach-note" role="status">{note}</div> : null}
    <Textarea aria-label={t("chat.rewind.edit")} value={editedText} disabled={disabled}
      onChange={event => setEditedText(event.target.value)} onPaste={onPaste} onContextMenu={onContextMenu} rows={5} />
    <p>{t("chat.rewind.editWarning")}</p>
    <div className="sv-rewind-actions">
      <Button type="button" variant="outline" size="sm" onClick={onCancel}>{t("chat.rewind.cancel")}</Button>
      <Button type="button" variant="default" size="sm"
        disabled={!onSend || disabled || busy || attachments.length > MAX_IMAGES || (!editedText.trim() && !attachments.length)}
        onClick={() => { if (!pending.current) onSend?.(editedText.trim(), current.current); }}>{t("chat.rewind.editSend")}</Button>
    </div>
  </div>;
}

/** Reasoning, folded away by default: it explains how an answer was reached, which is rarely what a reader wants first. */
export function ReasoningRow({ text }: { text: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="sv-thinking">
      <button className="sv-thinking-head" onClick={() => setOpen((v) => !v)}>
        <Icons.chevR size={14} className={open ? "sv-caret sv-caret-open" : "sv-caret"} />
        {t("session.thinking")}
      </button>
      {open && (
        <div className="sv-thinking-body">
          <Markdown text={text} />
        </div>
      )}
    </div>
  );
}

/**
 * A tool call: name and one-line summary always visible, details on demand.
 *
 * `steps` is what a subagent did inside this call. It renders inside the card rather than in the
 * conversation, so a Task that runs twenty tools stays one line until someone opens it.
 */
export function ToolCard({
  name,
  input,
  output,
  isError,
  running,
  cwd,
  steps,
  stepCount,
  subagent,
  source,
  renderChildren,
}: {
  source?: Extract<ChatRow, { kind: "tool" }>;
  renderChildren?: (rows: ChatRow[]) => ReactNode;
  name?: string;
  input: unknown;
  output?: string;
  isError: boolean;
  running: boolean;
  cwd?: string;
  steps?: ReactNode;
  /** How many of them there are, shown on the collapsed card so the work is visible without opening it. */
  stepCount?: number;
  /** Provider-announced identity and progress, including background children with no visible steps. */
  subagent?: SubagentInfo;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<Extract<ChatRow, { kind: "tool" }> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const contextKey = source ? chatToolContextKey(source) : undefined;
  useEffect(() => {
    const update = () => {
      const query = new URLSearchParams(window.location.search);
      if (source && (query.get("chatRow") === source.id || query.getAll("chatChild").includes(source.id)) && (!query.has("chatSession") || query.get("chatSession") === chatHistorySessionId(source))) setOpen(true);
    };
    update(); window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, [source?.id]);
  useEffect(() => {
    if (!open || !source?.detailAvailable || hasBoundedChatDetails(source)) return;
    let disposed = false;
    setDetails(null);
    setLoadError(null);
    let inFlight = false;
    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try { const value = await loadChatTool(source); if (!disposed) { setDetails(value); setLoadError(null); } }
      catch (error) { if (!disposed) setLoadError(String(error)); }
      finally { inFlight = false; }
    };
    void load();
    const timer = source.status === "running" ? setInterval(() => void load(), 1000) : undefined;
    return () => { disposed = true; clearInterval(timer); };
  }, [open, contextKey, source?.status, source?.detailAvailable, retry]);
  if (source?.detailAvailable && details) {
    input = details.input;
    output = details.output;
    if (details.children?.length) steps = renderChildren?.(details.children);
  }
  // A question that has been answered is not a tool call anyone wants to unfold; it is part of the
  // conversation, and it gets a card of its own below. Anything else about the call — a question still
  // waiting, one that was refused — falls through to the ordinary card.
  const answered = useMemo(
    () =>
      name === "AskUserQuestion" && !isError && !running
        ? parseAnsweredQuestions(input, output)
        : null,
    [name, isError, running, input, output],
  );
  const summary = subagent?.description ?? toolSummary(name, input, cwd);
  const visibleSteps = Math.max(stepCount ?? 0, subagent?.toolUses ?? 0);
  // Pages a finished call wrote get a card that stays visible while the call itself is folded.
  const artifacts = useMemo(
    () => (running || isError ? [] : artifactPaths(name, input, cwd)),
    [running, isError, name, input, cwd],
  );
  if (answered) return <QuestionAnswerCard items={answered} />;
  const plan = name === "ExitPlanMode" ? parsePlanText(input) : null;
  const loadPlan = name === "ExitPlanMode" && source?.detailAvailable && !details ? async () => {
    if (hasBoundedChatDetails(source)) {
      const manifest = await chatManifest(source);
      const field = manifest.fields.find(field => field.label === "input" && field.kind === "text" &&
        (field.path.endsWith("/plan") || field.path === "/payload/item/text"));
      return field ? readCompleteDetail(source, field) : null;
    }
    return parsePlanText((await loadChatTool(source)).input);
  } : undefined;
  const hasPlan = Boolean(plan || loadPlan);
  return (
    <div className={"sv-tool" + (isError ? " sv-tool-error" : "") + (open ? " sv-tool-open" : "") + (hasPlan ? " sv-tool-plan" : "")}>
      {/* The caret leads the line rather than trailing it: at the far end of a wide pane it sits a screen
          away from the name it opens, and reads as a stray glyph rather than as a disclosure. */}
      <button className="sv-tool-head" onClick={() => setOpen((v) => !v)}>
        <Icons.chevR size={14} className={open ? "sv-caret sv-caret-open" : "sv-caret"} />
        <span className="sv-tool-name">{subagent?.title ?? name ?? t("session.toolUnknown")}</span>
        {summary ? <span className="sv-tool-summary">{summary}</span> : null}
        <span className="sv-tool-spacer" />
        {subagent?.model ? <span className="sv-tool-steps">{subagent.model}</span> : null}
        {subagent?.totalTokens ? (
          <span className="sv-tool-steps">{t("chat.subagent.tokens", fmtTokens(subagent.totalTokens))}</span>
        ) : null}
        {visibleSteps ? (
          <span className="sv-tool-steps">{t("chat.subagent.steps", visibleSteps)}</span>
        ) : null}
        {running ? <span className="sv-tool-pending">{t("session.toolRunning")}</span> : null}
      </button>
      {hasPlan && <OpenPlanButton text={plan ?? undefined} load={loadPlan} />}
      {artifacts.length > 0 && <ArtifactCards paths={artifacts} />}
      {open && (
        <div className="sv-tool-body">
          {source && hasBoundedChatDetails(source) ? <>
            {source.childAvailable && renderChildren && <ChildConversation row={source} renderRows={renderChildren} />}
            <DeferredContents row={source} />
          </> : <>
          {source?.detailAvailable && !details && !loadError && <div role="status">{t("common.loading")}</div>}
          {loadError && <div role="alert">{loadError}<button onClick={() => setRetry(value => value + 1)}>{t("common.retry")}</button></div>}
          {steps}
          <ToolBody tool={name} input={input} output={output} isError={isError} />
          </>}
        </div>
      )}
    </div>
  );
}

/**
 * A question the agent asked and the answer it was given.
 *
 * Shown open rather than folded away behind a caret, because it is not a tool call the way a file read is:
 * it is a turn of the conversation, and which way a decision went is the part of a session someone scrolls
 * back to find. The options that were not taken are left out — what was offered mattered while the question
 * was open, what was chosen is what the rest of the session follows from.
 */
export function QuestionAnswerCard({ items }: { items: AnsweredQuestion[] }) {
  const t = useT();
  return (
    <div className="sv-qa">
      <div className="sv-qa-head">
        <Icons.info size={14} />
        <span>{t("chat.question.answeredHeading", items.length)}</span>
      </div>
      {items.map((item, i) => (
        <div className="sv-qa-item" key={i}>
          <div className="sv-qa-q">{item.question}</div>
          <div className="sv-qa-a">
            <span className="sv-qa-mark" aria-hidden>
              <Icons.check size={11} />
            </span>
            {item.answer ? (
              <span className="sv-qa-answer">{item.answer}</span>
            ) : (
              <span className="sv-qa-blank">{t("chat.question.blankAnswer")}</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * A run of tool calls, folded into one line.
 *
 * Whether it is open is decided by the pane rather than by this component: the list under it is
 * virtualized, so a card can be scrolled away and drawn again, and someone who opened a run expects to
 * find it open when they scroll back.
 */
export function ToolRunCard({
  calls,
  running,
  open,
  onToggle,
  cwd,
  renderCall,
}: {
  renderCall?: (row: ToolRow) => ReactNode;
  calls: ToolRow[];
  running: boolean;
  open: boolean;
  onToggle: () => void;
  cwd?: string;
}) {
  const t = useT();
  // A folded run still shows the pages it wrote; once open, each call's own card shows them instead.
  const artifacts = useMemo(() => {
    const out: string[] = [];
    for (const call of calls) {
      if (call.status !== "completed" || call.isError) continue;
      for (const path of artifactPaths(call.name, call.input, cwd)) if (!out.includes(path)) out.push(path);
    }
    return out;
  }, [calls, cwd]);
  return (
    <div className="sv-run">
      <button className="sv-run-head" onClick={onToggle} title={t("chat.toolRun.tooltip")}>
        <Icons.chevR size={14} className={open ? "sv-caret sv-caret-open" : "sv-caret"} />
        <span className="sv-run-count">{t("chat.toolRun.count", calls.length)}</span>
        <span className="sv-run-summary">{runSummaryText(calls)}</span>
        <span className="sv-tool-spacer" />
        {running ? <span className="sv-tool-pending">{t("session.toolRunning")}</span> : null}
      </button>
      {!open && artifacts.length > 0 && <ArtifactCards paths={artifacts} />}
      {open && (
        <div className="sv-run-body">
          {calls.map((call) => renderCall ? <div key={call.id}>{renderCall(call)}</div> : (
            <ToolCard
              key={call.id}
              source={call}
              name={call.name}
              input={call.input}
              output={call.output}
              isError={call.isError}
              running={call.status === "running"}
              cwd={cwd}
              subagent={call.subagent}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Something went wrong in the conversation itself, rather than inside a tool. */
export function ErrorRow({ message }: { message: string }): ReactNode {
  return <div className="sv-row-error">{formatSubmissionError(message)}</div>;
}

/**
 * What a slash command the agent answered itself printed back, such as `/effort` or `/context`.
 *
 * Set apart from the answers around it because nobody said it: it is the session reporting on itself.
 * The text is Markdown — `/context` replies with a table — so it is rendered rather than shown raw. Review
 * findings printed as JSON are drawn as a list instead.
 */
export function CommandRow({ text }: { text: string }): ReactNode {
  const findings = useMemo(() => parseCommandFindings(text), [text]);
  return (
    <div className="sv-row-command">
      {findings ? <CommandFindings findings={findings} /> : <Markdown text={text} />}
    </div>
  );
}

/**
 * A shell command the user ran with `!`, with its output as it arrives.
 *
 * Neither a bubble nor a tool card: the user ran it and the agent is only told. Monospace throughout,
 * stderr set apart from stdout, and the exit state in the footer; while it runs, the footer offers Cancel.
 */
export function ShellRow({ row, onCancel }: {
  row: Extract<ChatRow, { kind: "shell" }>;
  onCancel?: (rowId: string) => void;
}): ReactNode {
  const t = useT();
  const running = row.status === "running";
  const truncated = row.stdoutTruncated || row.stderrTruncated;
  return (
    <div className={`sv-row-shell${running ? " sv-row-shell-running" : ""}`} role="group" aria-label={t("chat.shell.title")}>
      <div className="sv-shell-head">
        <span className="sv-shell-mark" aria-hidden>!</span>
        <code className="sv-shell-command">{row.command}</code>
      </div>
      {truncated && <div className="sv-shell-truncated">{t("chat.shell.truncated")}</div>}
      {row.outputIncomplete && <div className="sv-shell-truncated">{t("chat.shell.outputIncomplete")}</div>}
      {row.stdout && <pre className="sv-shell-out">{row.stdout}</pre>}
      {row.stderr && (
        <pre className="sv-shell-err" aria-label={t("chat.shell.stderr")}>{row.stderr}</pre>
      )}
      <div className="sv-shell-foot">
        {running ? (
          <>
            <span className="sv-shell-status">{t("chat.shell.running")}</span>
            {onCancel && <button type="button" className="sv-shell-cancel" onClick={() => onCancel(row.id)}>
              {t("chat.shell.cancel")}
            </button>}
          </>
        ) : row.status === "cancelled" ? (
          <span className="sv-shell-status sv-shell-cancelled">{t("chat.shell.cancelled")}</span>
        ) : row.exitCode != null ? (
          <span className={`sv-shell-status${row.exitCode === 0 ? "" : " sv-shell-failed"}`}>
            {t("chat.shell.exitCode", row.exitCode)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** A remark about the conversation rather than part of it, such as history left out of a replay. */
export function NoticeRow({ message }: { message: string }): ReactNode {
  return <div className="sv-row-notice">{message}</div>;
}

/**
 * The conversation was summarized to make room in the context window.
 *
 * Drawn as a rule across the timeline rather than a message, because it is a boundary rather than
 * something anyone said: everything above it is what the agent now remembers only as a summary.
 */
export function CompactionRow({
  done,
  trigger,
  preTokens,
}: {
  done: boolean;
  trigger?: string;
  preTokens?: number;
}): ReactNode {
  const t = useT();
  const label = !done
    ? t("chat.compaction.running")
    : trigger === "manual"
      ? t("chat.compaction.manual")
      : t("chat.compaction.auto");
  return (
    <div className={"sv-compaction" + (done ? "" : " sv-compaction-running")}>
      <span className="sv-compaction-line" />
      <span className="sv-compaction-label">
        {label}
        {done && preTokens ? (
          <span className="sv-compaction-detail">
            {t("chat.compaction.from", fmtTokens(preTokens))}
          </span>
        ) : null}
      </span>
      <span className="sv-compaction-line" />
    </div>
  );
}

/**
 * A background task finished and woke the agent, which answers it in a turn of its own.
 *
 * Drawn as a rule like compaction, because it is a boundary and not a message: the reply below answers
 * the task, not the prompt above it. The summary is the agent's own account of the task, so it stays in
 * the agent's words; it is cut to one line, with the full text on hover.
 */
export function WakeRow({ summary, at }: { summary: string; at?: string | number }): ReactNode {
  const t = useT();
  const when = messageTime(at);
  return (
    <div className="sv-compaction sv-wake">
      <span className="sv-compaction-line" />
      <span className="sv-compaction-label sv-wake-label" title={summary || undefined}>
        <span className="sv-wake-title">{t("chat.wake.label")}</span>
        {summary ? <span className="sv-compaction-detail sv-wake-summary">{summary}</span> : null}
        {when ? <time className="sv-compaction-detail" title={when.full}>{when.short}</time> : null}
      </span>
      <span className="sv-compaction-line" />
    </div>
  );
}

/** Shown while the agent is working, so an empty pause is distinguishable from a finished turn. */
export function WorkingRow({ startedAt }: { startedAt?: number }) {
  const t = useT();
  return (
    <div className="sv-working">
      <span className="sv-dot" />
      {t("session.working")}
      {startedAt !== undefined ? <LiveTurnDuration startedAt={startedAt} /> : null}
    </div>
  );
}
