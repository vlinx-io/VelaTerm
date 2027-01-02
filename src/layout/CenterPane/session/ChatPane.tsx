//! A session driven by the chat engine: the whole interface, not a second view of a terminal.
//!
//! There is no PTY behind this pane. The backend runs the agent as a protocol peer, so everything the view
//! needs arrives structured: text as it is written, tool calls with their arguments, permission questions
//! that can be answered with a button, and the agent's own list of commands and skills.
//!
//! The pane owns none of that state. It reads a snapshot when it opens and then follows the session's event
//! channel, which means closing the pane, reopening it, or opening the same session on a phone all show the
//! same conversation. Closing the pane does let the agent process go once it is idle; the next message
//! sent starts it again where the conversation left off.

import { useAgentPermissions, savePermissionDefault } from "../../../hooks/useAgentPermissions";
import { permissionLabelKeyFor } from "../../../components/AgentPermissionSelect";
import { isImeComposing } from "../../../hooks/textInputGuards";
import { useSessionPermissionState } from "../../../hooks/useSessionPermissionState";
import { currentPermissionLabel, PermissionStateDetails } from "../../../components/PermissionStateDetails";
import { type SetStateAction, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { measureElement, observeElementOffset, useVirtualizer } from "@tanstack/react-virtual";
import type { EditorView } from "@codemirror/view";
import { siMarkdown } from "simple-icons";

import Icons from "../../../components/Icons";
import { UserMessageRail } from "./UserMessageRail";
import { ResumePickerModal } from "./ResumePickerModal";
import { userMessageItems, type UserMessageItem } from "./userMessageRailItems";
import { useUserMessageJump } from "./useUserMessageJump";
import { ComposerOptionsButton, useComposerOptions } from "./ComposerOptions";
import { ComposerToolbar } from "./ComposerToolbar";
import { MarkdownComposer, markdownTextField } from "./MarkdownComposer";
import { COMPOSER_FEEDBACK_HEIGHT, COMPOSER_MIN_HEIGHT, composerFitsOnOneLine, composerHasFeedbackRoom, setComposerHeight, startComposerResize, useComposerHeight, useShortPane } from "./composerHeight";
import type { ComposerChip } from "./composerLayout";
import { navigateTranslation, settingsTranslationUrl, useTranslationRoute } from "../../../translation/navigation";
import { TranslationProvider, useTranslationSession } from "../../../translation/state";
import { TranslationComposerControl } from "../../../translation/ComposerControl";
import { StatusDot } from "../../../components/StatusDot";
import { translationError } from "../../../translation/SettingsSection";
import { cancelSubmissionTranslation, sendOriginalSubmission } from "./outbox";
import { ModelCatalogStatus } from "./ModelCatalogStatus";
import { useChatModels } from "./useChatModels";
import { useT, type I18nKey } from "../../../i18n";
import { onAntigravityModelsChanged } from "../../../ipc/events";
import { uploadTempFile } from "../../../ipc/transfer";
import { renameNode, setSessionTabColor } from "../../../ipc/tree";
import {
  chatAutoContinueCancel,
  chatInterrupt,
  chatPermission,
  chatQueueRemove,
  chatResumeConversation,
  chatQueueSteer,
  chatQueueUpdate,
  chatQueueRead,
  readCompleteQueuedText,
  chatRewind,
  chatRewindPreview,
  chatHistoryGeneration,
  resolveChatImage,
  chatSetMode,
  chatSetCollaborationMode,
  chatSetModel,
  chatSetEffort,
  chatSetFastMode,
  chatSetChrome,
  chatSetPersonality,
  chatSetServiceTier,
  chatCompact,
  chatReview,
  CODEX_PERSONALITIES,
  CODEX_STANDARD_TIER,
  chatStopPrevious,
  chatStopTask,
  chatBackgroundTasks,
  extrasOf,
  chatAttach,
  chatCancelShell,
  chatDetach,
  chatRunShell,
  chatSnapshot,
  chatReadCancel,
  readCompleteChatBody,
  chatCommands,
  chatStart,
  isTaskFinished,
  onChatEvent,
  type ChatAutoContinue,
  type ChatAutoContinueReason,
  type ChatEvent,
  type ChatCommand,
  type ChatExtras,
  type ChatCollaborationMode,
  type ChatConfigKey,
  type ChatPermission,
  type DelegatedChatPermission,
  type PendingPermissionMode,
  type ChatRewindPreview,
  type ChatRewindScope,
  type ChatRow,
  type ChatRowDelta,
  type ChatSnapshot,
  type QueuedMessage,
  type SendBehavior,
} from "../../../ipc/chat";
import { attachImages, attachmentRejectionNote, restoreAttachment, MAX_IMAGES, type Attachment } from "./attachments";
import { attachChatInputGuard } from "./inputGuard";
import { useTextFieldMenu } from "./useTextFieldMenu";
import { attachInputLatencyLog } from "./inputLatency";
import { registerComposer } from "./composerFocus";
import { buildSuggestions, findCommandMention, findFileMention, mentionDir, type Suggestion } from "./completion";
import { env } from "../../../platform/env";
import { platform } from "../../../platform";
import {
  capturePasteData,
  formatSpacedChatPaths,
  isLocalDesktop,
  resolveClipboardFiles,
} from "../../../terminal/clipboardFiles";
import { pathsExcept } from "../../../terminal/dropPaths";
import {
  draggedFileEntries,
  formatSpacedChatMentions,
  hasDraggedFiles,
  type DraggedFileEntry,
} from "../fileDrop";
import { imageFromNativeClipboard, imagesFromDrop } from "../../../terminal/imageInput";
import { IS_MAC, IS_PLAIN_BROWSER, labelWithCombo } from "../../../hooks/shortcutRegistry";
import { useMentionFiles } from "./fileMentions";
import { PopoverHiddenBoundary } from "@/components/ui/popover";
import { ControlChip, type ChipOption } from "./controls";
import { EFFORTS, THINKING_NONE, THINKING_OFF, effortChipLabel, effortChipOptions, levelsOf, modelChipOptions } from "./modelChips";
import { AutoContinueBar, FastModeChip, McpChip, NotificationBar, RetryLine, TasksChip, UsageMeter } from "./extras";
import { DeepSeekApiChip } from "./DeepSeekApiChip";
import { AgentAccountMenu, AgentAuth, needsAttention } from "./AgentAuth";
import { useAgentReadiness } from "./useAgentReadiness";
import { CodexResetCredits } from "./CodexResetCredits";
import { useEngineSwitch } from "./engineSwitch";
import { ConversationViewHint } from "./ConversationViewHint";
import { AgentMissingNotice } from "./AgentMissingNotice";
import { AgentVersionBadge } from "./AgentVersionBadge";
import { PaneFontButton } from "../PaneFontButton";
import { isShareSurface } from "../../../ipc/shareBase";
import { formatSubmissionError, isAgentNotInstalledError, isPreviousAgentError, mapBackendError, stripAnsi } from "../../../ipc/backendError";
import { usePermissionRestart } from "./permissionRestart";
import { planExecuteInfo } from "../../../ipc/launch";
import { navigateMobileSession } from "../../../mobile/sessionNavigation";
import { DelegatedPermissionCard, PermissionCard, type PermissionAnswer } from "./permissionCards";
import { AssistRequests } from "../../Assist/AssistRequests";
import { isMode, type Mode } from "./permissions";
import { useTermStore } from "../../../store/termStore";
import { effectivePermissionMode } from "../../../store/settings";
import { acceptsChatImages, effectiveStatus, hasTerminalInterface, opensSessionBeforeFirstMessage, rewindsLatestByEditing, supportsChatEngine, supportsPermissionToggle, supportsSteering, type Session } from "../../../types";
import { kindIconEl } from "../../sessionViewers/sessionMeta";
import { assistantLabel } from "../../sessionViewers/TranscriptViewer";
import { ChatImageView, ErrorRow, WorkingRow, type RewindGuide } from "./rows";
import { appendQuotedDraft, MessageQuoteContext } from "./useMessageCopyMenu";
import {
  estimateRowHeight,
  foldAgentTurns,
  groupToolRuns,
  markAgentTurns,
  mountedStart,
  visibleRowIds,
  type TurnFold,
} from "./toolRuns";
import "./session-view.css";
import { getTransportState, listen, onTransportReconnect, onTransportDisconnect } from "../../../ipc/transport";
import { ConversationSyncStatus, HistoryIndexingProgress, type HistoryIndexingStats } from "./SyncProgress";
import { TranslationTime } from "../../../translation/Time";
import { useOutbox, emptySubmissions, acknowledgeSubmissions, createSubmission, deliverSubmission, discardSubmission, reconcileConfirmedSubmissions, retrySubmission, SENT_RECONCILE_MS, submissionsFor, ChatVersions, unconfirmedSubmissionRows } from "./outbox";
import { ACTIVE_HISTORY_MAX_RAW_ROWS, applyChatRowDeltas, cachedChat, cacheChat, mergeRows, reconcileChat, chatSyncMetrics, limitHistoryWindow } from "./chatCache";
import { ChatSearch } from "./ChatSearch";
import { HistorySearch } from "./HistorySearch";
import { historyLocation, historyPageURL } from "./historyNavigation";
import { STALE_CURSOR, failureText } from "./historyCursor";
import type { ChatAuthState, ChatSearchHit } from "../../../ipc/chat";
import { QueuedMessageText } from "./QueuedMessageText";
import { MessageSender } from "./MessageSender";
import { parseShellSubmission, shellErrorKey, shellSubmissionFor, acknowledgeShellSubmission } from "./shellMode";
import { SessionLinkDirectory } from "./links";
import { Entry, type MessageReplacement } from "./ConversationRows";
import { Splitter } from "../../../components/Splitter";
import { ArtifactDock } from "../doc/artifact/ArtifactDock";
import { DockDocView } from "../doc/DockDocView";
import { ArtifactHostContext, type ArtifactHost } from "../doc/artifact/ArtifactCard";
import {
  ARTIFACT_OPEN_BESIDE_EVENT,
  COMPOSER_INSERT_EVENT,
  isArtifactPath,
  type ArtifactOpenBesideDetail,
  type ComposerInsertDetail,
} from "../doc/artifact/artifactWriters";

/** Width of the artifact panel beside a conversation, remembered across panes and restarts. */
const DOCK_WIDTH_KEY = "vlx-artifact-dock-width";
const DOCK_MIN_W = 280;
const DOCK_MAX_W = 1400;

function readDockWidth(): number {
  const n = Number(localStorage.getItem(DOCK_WIDTH_KEY));
  return Number.isFinite(n) && n >= DOCK_MIN_W && n <= DOCK_MAX_W ? n : 520;
}

/** Distance from the bottom still counted as "at the bottom", in pixels. */
const PIN_SLACK = 40;
// Delays between automatic retries of a failed synchronization; the last one repeats.
const SYNC_RETRY_DELAYS_MS = [2_000, 5_000, 10_000, 20_000, 30_000];

/** Rows kept beyond the viewport on each side of the virtualized part, so scrolling reveals drawn rows. */
const OVERSCAN = 6;

/** A level, or the empty string standing for the level the model picks itself. */
type EffortChoice = string;
/** Native catalogues may advertise new effort or variant names without a frontend release. */
/** What to tell the user when automatic continuation after a usage limit ends without sending anything. */
const AUTO_CONTINUE_REASONS: Record<ChatAutoContinueReason, I18nKey> = {
  unknownReset: "chat.autoContinue.unknownReset",
  repeated: "chat.autoContinue.repeated",
  failed: "chat.autoContinue.failed",
};

function isEffort(value: string): boolean {
  return value.trim().length > 0;
}

function storedMode(session: Pick<Session, "kind" | "permissionMode">): Mode {
  const stored = session.permissionMode;
  if (session.kind === "codex") {
    if (stored === "skip" || stored === "full-access") return "full-access";
    return stored === "read-only" ? "read-only" : "auto";
  }
  if (session.kind === "opencode") {
    return stored === "skip" || stored === "bypassPermissions" ? "bypassPermissions" : "default";
  }
  if (session.kind === "antigravity" && stored === "accept-edits") return "acceptEdits";
  if (stored === "skip") return "bypassPermissions";
  return stored && isMode(stored) ? stored : "default";
}

function effortKey(kind: Session["kind"], model: string): string {
  return `${kind}:${model}`;
}

/** OMP and Antigravity defer to their own approval settings in `default` mode. */
function modeLabelKeyFor(kind: Session["kind"], mode: Mode): I18nKey {
  return permissionLabelKeyFor(kind, mode);
}

/** A Codex mode (`default`, `plan`) or an OpenCode agent name; the backend validates it against the catalogue. */
type CollaborationMode = ChatCollaborationMode["mode"];

function isCollaborationMode(value: string | null | undefined): value is CollaborationMode {
  return typeof value === "string" && value.length > 0;
}

function storedCollaborationMode(session: Session): CollaborationMode {
  if (isCollaborationMode(session.collaborationMode)) return session.collaborationMode;
  return session.kind === "codex" ? "default" : "";
}

/** How the chip and its menu name one preset: Codex modes by their translated names, agents by their own. */
function collaborationLabel(
  kind: Session["kind"],
  preset: ChatCollaborationMode | undefined,
  value: string,
  t: ReturnType<typeof useT>,
): string {
  if (kind === "codex" && (value === "default" || value === "plan")) {
    return t(`chat.collaborationMode.${value}` as "chat.collaborationMode.default");
  }
  const name = preset?.name ?? value;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function ChatPane({
  session,
  cwd,
  area,
  hidden,
  focused,
  multi,
  paneId,
  readOnly = false,
  historyOnly = false,
  initialMessageIndex,
  initialRecordOffset,
  initialRowId,
  mobile = false,
  onActivate,
  onSplit,
  onClose,
}: {
  session: Session;
  cwd?: string;
  area: React.CSSProperties;
  hidden: boolean;
  focused: boolean;
  multi: boolean;
  paneId?: string;
  readOnly?: boolean;
  historyOnly?: boolean;
  initialMessageIndex?: number;
  /** Byte offset of a search hit's first record, which locates it more exactly than its message number. */
  initialRecordOffset?: number;
  initialRowId?: string;
  mobile?: boolean;
  onActivate: (paneId: string, id: string) => void;
  onSplit: (paneId: string, id: string, dir: "horizontal" | "vertical") => void;
  onClose: (paneId: string, id: string) => void;
}) {
  const t = useT();
  const cacheId=historyOnly ? `${session.id}\u0000history` : session.id;
  const composerOptions = useComposerOptions(mobile);
  const paneStyle = useTermStore((s) => s.paneStyle);
  const shortcutOverrides = useTermStore((s) => s.shortcutOverrides);
  const composerInlineChips = useTermStore((s) => s.composerInlineChips);
  const promptSuggestionsEnabled = useTermStore((s) => s.chatPromptSuggestions);
  const inputLatencyLog = useTermStore((s) => s.inputLatencyLog);
  const composerHeight = useComposerHeight();
  const [paneRef, shortPane] = useShortPane();
  const status = useTermStore((s) => effectiveStatus(s.runtimes[session.id]));
  const agentState = useTermStore((s) => s.runtimes[session.id]?.agentState ?? null);
  const workflowWait = useTermStore((s) => s.runtimes[session.id]?.workflowWait ?? null);
  const isOrchestratedExecutor =
    !readOnly && (workflowWait === "exec_active" || workflowWait === "exec_standby");
  const [executorInputUnlocked, setExecutorInputUnlocked] = useState(false);
  const [plannerTargetId, setPlannerTargetId] = useState<string | null>(null);
  useEffect(() => {
    if (!isOrchestratedExecutor) {
      setExecutorInputUnlocked(false);
      setPlannerTargetId(null);
      return;
    }
    if (hidden) return;
    let cancelled = false;
    planExecuteInfo(session.id)
      .then((res) => {
        if (cancelled) return;
        const active =
          res.workflows.find((w) => w.state !== "completed" && w.state !== "stopped") ??
          res.workflows[0];
        setPlannerTargetId(active?.planner?.id ?? null);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session.id, isOrchestratedExecutor, hidden]);
  const resolvedPlannerId = plannerTargetId ?? session.parentSessionId ?? null;
  const searchOpen = useTermStore((s) => s.searchOpen);
  const closeSearch = useTermStore((s) => s.closeSearch);
  const openTaskTab = useTermStore((s) => s.openTaskTab);
  const [searchTarget, setSearchTarget] = useState<string | null>(null);
  const [historyLocateToken, setHistoryLocateToken] = useState(0);
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const defaultMode = useTermStore((s) => storedMode({
    kind: session.kind,
    permissionMode: s.agentDefaults[session.kind]?.permissionMode,
  }));
  // Moving to the terminal restarts the agent under the other engine, so a working one is asked first.
  const { switchTo, confirm: engineConfirm } = useEngineSwitch(session);

  const [rows, setRows] = useState<ChatRow[]>(() => cachedChat(cacheId)?.rows ?? []);
  const [userMessages, setUserMessages] = useState(() => cachedChat(cacheId)?.userMessages ?? []);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const snapshotRef = useRef(cachedChat(cacheId));
  const [protocolVersion, setProtocolVersion] = useState<1 | 2 | undefined>(() => cachedChat(cacheId)?.protocolVersion);
  const indexReader = useRef<string | undefined>(undefined);
  const liveVersions = useRef(new ChatVersions());
  const [syncState, setSyncState] = useState<"loading" | "ready" | "failed">("loading");
  const [syncPhase, setSyncPhase] = useState<"connecting" | "syncing">(() =>
    getTransportState() === "offline" ? "connecting" : "syncing",
  );
  const [syncElapsedSec, setSyncElapsedSec] = useState(0);
  const [syncRetryInSec, setSyncRetryInSec] = useState<number | null>(null);
  // A synchronization failed and has not yet been followed by a successful one. Sending waits for
  // synchronization, so the composer says why and offers a retry instead of leaving the button disabled.
  const [syncInterrupted, setSyncInterrupted] = useState(false);
  const [hasMore, setHasMore] = useState(cachedChat(cacheId)?.hasMore ?? false);
  const [hasNewer, setHasNewer] = useState(cachedChat(cacheId)?.hasNewer ?? false);
  const [historyCoverage, setHistoryCoverage] = useState(cachedChat(cacheId)?.coverage);
  const [historyProgress, setHistoryProgress] = useState<HistoryIndexingStats | null>(() => {
    const cached = cachedChat(cacheId);
    return cached?.coverage === "partial" || cached?.indexing
      ? { indexedBytes: cached.indexedBytes, sourceBytes: cached.sourceBytes, knownRows: cached.knownRows }
      : null;
  });
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const pendingRefreshOnShow = useRef(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const historyBusy = useRef(false);
  // A snapshot request is in flight; page loads wait so its result does not replace the page they add.
  const refreshing = useRef(false);
  const historyRequest = useRef<Promise<ChatSnapshot | undefined> | null>(null);
  const historyGeneration = useRef(0);
  // A sync that hit a stale cursor: the next one starts over without the reader id or the row anchor
  // remembered from an index the server has since rebuilt.
  const coldSync = useRef(false);
  const tailSyncRequested = useRef(false);
  const refreshRef = useRef<(cold?: boolean) => Promise<void>>(async () => {});
  const pauseLiveSubscriptionRef = useRef<() => void>(() => {});
  // The reader only keeps the server's index alive and lets it cancel a scan; page cursors are row ids.
  // A reader the server has already reclaimed is therefore dropped rather than reused.
  const dropHistoryReader = useCallback(() => {
    if (indexReader.current) void chatReadCancel(session.id, indexReader.current).catch(() => {});
    indexReader.current = undefined;
  }, [session.id]);
  const prependScroll = useRef<{ height: number; top: number; anchor?: { id: string; offset: number } } | null>(null);
  const readingRestore = useRef<(() => void) | undefined>(undefined);
  const [submissionReceipts, setSubmissionReceipts] = useState<boolean | null>(null);
  const pendingSubmissions = useOutbox(state => state.sessions[session.id] ?? emptySubmissions);
  // Messages typed while the agent was busy. They belong to the backend, not to this pane: a second view
  // of the same session has to show the same queue, and the queue has to outlive this pane being closed.
  const [queue, setQueueState] = useState<QueuedMessage[]>(() => cachedChat(cacheId)?.queue ?? []);
  // Retire optimistic rows only after React has committed their host-backed replacements.
  useEffect(() => {
    acknowledgeSubmissions(session.id, [...rows, ...queue].map(row => row.id));
  }, [session.id, rows, queue, pendingSubmissions]);
  // Reconcile against an authoritative snapshot if a confirmed submission's live row event never arrived.
  useEffect(() => {
    if (historyOnly || syncState !== "ready") return;
    const known = new Set([...rows, ...queue].map(row => row.id));
    const overdue = pendingSubmissions.filter(
      item => (item.status === "sent" || item.status === "queued") && !item.reconciled && item.confirmedAt !== undefined && !known.has(item.id),
    );
    if (overdue.length === 0) return;
    const earliest = Math.min(...overdue.map(item => item.confirmedAt!));
    const delay = Math.max(0, SENT_RECONCILE_MS - (Date.now() - earliest));
    const timer = window.setTimeout(() => {
      void refreshRef.current();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [historyOnly, syncState, rows, queue, pendingSubmissions]);
  const [steeringQueue, setSteeringQueue] = useState(false);
  const steeringQueueRef = useRef(false);
  /** The queued message being rewritten in place, and the text so far. */
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const editingRead=useRef<AbortController|null>(null);
  const [readingQueued,setReadingQueued]=useState<string|null>(null);
  useEffect(()=>{
    setReadingQueued(null);
    return ()=>{editingRead.current?.abort();editingRead.current=null;};
  },[session.id]);
  const queueRef = useRef(queue);
  const setQueue = useCallback((next: React.SetStateAction<QueuedMessage[]>) => {
    const items = typeof next === "function" ? next(queueRef.current) : next;
    // Reconnect/events invalidate an editor before React commits the replacement DOM. A queued blur
    // or Enter handler must consult these latest facts rather than its previous render's closure.
    queueRef.current = items;
    setQueueState(items);
    setEditing(current => current && items.some(item => item.id === current.id && item.shellCommand === undefined) ? current : null);
  }, []);
  // Images pasted or dropped into the composer, waiting to go out with whatever is being written. They
  // belong to this pane rather than to the session: nothing has been handed over until send is pressed.
  const [attachments, setAttachmentsState] = useState<Attachment[]>([]);
  const attachmentsRef = useRef(attachments);
  const setAttachments = useCallback((next: SetStateAction<Attachment[]>) => {
    const items = typeof next === "function" ? next(attachmentsRef.current) : next;
    attachmentsRef.current = items;
    setAttachmentsState(items);
  }, []);
  const attachEpoch = useRef(0);
  const attachQueue = useRef(Promise.resolve());
  const [attachingCount, setAttachingCount] = useState(0);
  useEffect(() => {
    attachEpoch.current += 1;
    setAttachingCount(0);
    const epoch = attachEpoch.current;
    return () => {
      if (attachEpoch.current === epoch) attachEpoch.current += 1;
    };
  }, [session.id]);
  /** Why the last paste or drop was not taken in full — shown above the thumbnails, not in the transcript. */
  const [attachNote, setAttachNote] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<ChatPermission[]>([]);
  const [delegatedPermissions, setDelegatedPermissions] = useState<DelegatedChatPermission[]>([]);
  const [commands, setCommands] = useState<ChatCommand[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState<string | null>(null);
  const [configKeys, setConfigKeys] = useState<ChatConfigKey[]>([]);
  const [model, setModel] = useState<string | undefined>(() => cachedChat(cacheId)?.model);
  const defaultModel = useTermStore((s) =>
    s.chatModelByKind[session.kind] ?? (session.kind === "claude" ? s.chatModel : ""),
  );
  const rememberedDefaultEffort = useTermStore((s) =>
    s.chatEffortByModel[effortKey(session.kind, model ?? "")] ??
    (session.kind === "claude" ? s.chatEffortByModel[model ?? ""] : "") ?? "",
  );
  // "skip" is what a terminal-driven session stored for "stop asking me"; the agent's own word for it is
  // bypassPermissions, and that is what this control shows.
  const [mode, setMode] = useState<string>(() => storedMode({
    kind: session.kind,
    permissionMode: effectivePermissionMode(session, useTermStore.getState().agentDefaults),
  }));
  const [pendingPermissionMode, setPendingPermissionMode] = useState<PendingPermissionMode | null>(null);
  const permissionState = useSessionPermissionState(hidden ? undefined : session.id,
    `${session.permissionMode}:${mode}:${pendingPermissionMode?.current}:${pendingPermissionMode?.next}`);
  const [collaborationMode, setCollaborationMode] = useState<CollaborationMode>(() =>
    storedCollaborationMode(session),
  );
  // Codex owns this experimental catalogue. An empty list hides the control for older app-server builds
  // while ordinary Default-mode chat continues to work.
  const [collaborationModes, setCollaborationModes] = useState<ChatCollaborationMode[]>([]);
  const [effort, setEffort] = useState<EffortChoice>("");
  const [engineRunning, setEngineRunning] = useState(false);
  /** Whether the running agent accepts images; null until it reports. */
  const [imageSupport, setImageSupport] = useState<boolean | null>(null);
  // Images may have been picked before the agent started; say why they cannot go once it reports text only.
  useEffect(() => {
    const text = t("chat.attach.modelTextOnly");
    if (imageSupport === false && attachments.length > 0) setAttachNote(text);
    else if (imageSupport === true) setAttachNote(note => note === text ? null : note);
  }, [imageSupport, attachments.length, t]);
  /** What the Claude process reports about itself: context, cost, rate limits, tasks, switches. */
  const [extras, setExtras] = useState<ChatExtras>({});
  const { readiness, refresh: refreshReadiness } = useAgentReadiness(session.id, !readOnly && !hidden, extras.auth?.status);
  const agentMissing = readiness?.installed === false;
  const agentOutdated = readiness?.outdated === true;
  const signInMissing = readiness?.signedIn === false && extras.auth?.status !== "success";
  const agentUnavailable = agentMissing || agentOutdated || signInMissing;
  // Codex only: how fast it answers and how it speaks. Empty means "as configured", which is also what
  // the chips read before a catalogue says the selected model offers anything else.
  const [serviceTier, setServiceTier] = useState("");
  const [personality, setPersonality] = useState("");
  /** Claude: whether Claude in Chrome is attached to this conversation. The backend owns the value. */
  const [chrome, setChrome] = useState(false);
  // Callers waiting for the agent to open its native session, which the `session` event announces.
  // Callers waiting for the agent to open its native session. `/compact` and `/review` need the thread
  // before they can be asked; a first message to an agent that reports its session before reading input
  // waits here too, so it can go out as an ordinary turn instead of through the backend's startup queue.
  const sessionWaiters = useRef<Array<{ resolve: () => void; reject: (error: Error) => void }>>([]);
  /** A notification from the agent's loop, shown until dismissed or timed out. */
  const [notice, setNotice] = useState<{ text: string; priority: string } | null>(null);
  /** A usage limit stopped the conversation and it continues on its own at the given time. */
  const [autoContinue, setAutoContinue] = useState<ChatAutoContinue | null>(null);
  /** Bumped when the agent reports its own catalogue, so the model list is read again. */
  const [catalogueVersion, setCatalogueVersion] = useState(0);
  const wasHidden = useRef(hidden);
  useEffect(() => {
    const previouslyHidden = wasHidden.current;
    wasHidden.current = hidden;
    if (!historyOnly && session.kind === "antigravity" && previouslyHidden && !hidden) {
      setCatalogueVersion((v) => v + 1);
    }
  }, [hidden, historyOnly, session.kind, session.id]);
  useEffect(() => {
    if (historyOnly || session.kind !== "antigravity") return;
    let active = true;
    let stop: (() => void) | null = null;
    void onAntigravityModelsChanged(() => {
      if (active) setCatalogueVersion((v) => v + 1);
    }).then((unlisten) => {
      if (active) stop = unlisten;
      else unlisten();
    }).catch(() => {});
    return () => {
      active = false;
      stop?.();
    };
  }, [historyOnly, session.kind]);
  useEffect(() => {
    if (historyOnly || session.kind !== "claude") return;
    let active = true;
    let stop: (() => void) | null = null;
    void Promise.resolve(
      listen<{ refreshing?: boolean }>("model-catalog://changed", (status) => {
        if (active && !status?.refreshing) setCatalogueVersion((v) => v + 1);
      }),
    ).then((unlisten) => {
      if (typeof unlisten === "function") {
        if (active) stop = unlisten;
        else unlisten();
      }
    }).catch(() => {});
    return () => {
      active = false;
      stop?.();
    };
  }, [historyOnly, session.kind]);
  const { models: catalogue, loading: modelsLoading, failed: modelsFailed, retry: retryModels } = useChatModels(session.id, catalogueVersion, !historyOnly && !hidden);
  /** Backend-owned start of the logical turn currently in flight. */
  const [actionFeedback, setActionFeedback] = useState("");
  const [sending, setSending] = useState(false);
  const translation = useTranslationSession(session.id, !hidden);
  const translationRoute = useTranslationRoute();
  useEffect(() => {
    if (translation.settings && !translation.settings.config.enabled && translationRoute.get("translation") === "languages" && translationRoute.get("translationSession") === session.id) navigateTranslation(settingsTranslationUrl());
  }, [translation.settings?.config.enabled, session.id, translationRoute.get("translation"), translationRoute.get("translationSession")]);
  const shellSubmission = useRef<{ sessionId: string; command: string; id: string; pending: boolean } | null>(null);
  const stopping = useRef(false);
  const stop = () => {
    if (readOnly || stopping.current) return;
    stopping.current = true;
    setError(null);
    setActionFeedback(t("chat.stopping"));
    void chatInterrupt(session.id).catch((err) => {
      stopping.current = false;
      setActionFeedback("");
      setError(String(err));
    });
  };
  const [turnStartedAt, setTurnStartedAt] = useState<number | undefined>();
  const [error, setErrorState] = useState<string | null>(null);
  // A request cut short by a dropped connection is not an error of this conversation: the connection
  // banner and the sync notice already report the outage, and the snapshot taken after reconnecting
  // shows what actually happened. Showing it here would leave a stale row after the connection recovers.
  const setError = useCallback((next: SetStateAction<string | null>) => setErrorState((prev) => {
    const value = typeof next === "function" ? next(prev) : next;
    return value?.startsWith("TransportError: ") ? prev : value;
  }), []);
  /** Which failed send's missing-agent notice the user closed, so it does not reappear until the next one. */
  const [agentNoticeDismissed, setAgentNoticeDismissed] = useState<string | null>(null);
  const keepRestartPermission = useRef(false);
  const permissionCatalog = useAgentPermissions(session.kind, undefined, !hidden);
  const permissionRestart = usePermissionRestart(session.id, () => {
    setMode("bypassPermissions");
    setError(null);
    if (keepRestartPermission.current) {
      keepRestartPermission.current = false;
      void savePermissionDefault(session.kind, "bypassPermissions").catch(err => setError(String(err)));
    }
  }, setError);
  const [draft, setDraft] = useState(() => {
    try {
      return sessionStorage.getItem(`vlx-chat-draft:${session.id}`) ?? "";
    } catch {
      return "";
    }
  });
  const [promptSuggestion, setPromptSuggestion] = useState<string | null>(null);
  const promptInvalidated = useRef(false);
  const invalidatePromptSuggestion = () => {
    promptInvalidated.current = true;
    setPromptSuggestion(null);
  };
  useEffect(() => {
    if (!promptSuggestionsEnabled) {
      promptInvalidated.current = true;
      setPromptSuggestion(null);
    }
  }, [promptSuggestionsEnabled]);
  const latestDraft = useRef(draft);
  latestDraft.current = draft;
  // Debounce-mirror unsent chat draft per sessionId to sessionStorage as a safety net across background restarts.
  useEffect(() => {
    const key = `vlx-chat-draft:${session.id}`;
    const timer = setTimeout(() => {
      try {
        if (draft) sessionStorage.setItem(key, draft);
        else sessionStorage.removeItem(key);
      } catch {
        // Ignore storage quota or privacy-mode errors.
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [session.id, draft]);
  const mobileAttachRef = useRef<HTMLInputElement>(null);
  const openRelatedSession = (targetId: string) => {
    if (mobile) navigateMobileSession(targetId);
    else useTermStore.getState().openSession(targetId);
  };
  // Only the browsing position and unsent draft are local. Recall reads the backend's conversation and queue.
  const inputHistory = useRef<{
    id: string | null;
    draft: string;
    caret: number;
    loading: boolean;
    bodyRead?:AbortController;
  } | null>(null);
  const updateDraft = (text: string) => {
    inputHistory.current?.bodyRead?.abort();
    inputHistory.current = null;
    setDraft(text);
  };
  useEffect(() => {
    setPromptSuggestion(null);
    promptInvalidated.current = false;
    inputHistory.current?.bodyRead?.abort();
    inputHistory.current = null;
    return () => { inputHistory.current?.bodyRead?.abort();inputHistory.current = null; };
  }, [session.id]);
  // Caret position in the draft. An `@` mention is read from where the caret is, not from the end of the
  // text, so that a path can be completed in the middle of a sentence that is already written.
  const [caret, setCaret] = useState(0);
  // The draft the completion list was dismissed for. Escape sets it; typing anything else changes the
  // draft and brings the list back, which is what someone who dismissed it by accident expects.
  const [dismissed, setDismissed] = useState<string | null>(null);
  /** Folded tool runs the reader has opened, by the id of the run's first call. */
  const [openRuns, setOpenRuns] = useState<ReadonlySet<string>>(() => new Set());
  const collapseAgentSteps = useTermStore((s) => s.collapseAgentSteps);
  const [foldAll, setFoldAll] = useState<boolean>();
  const [foldOverrides, setFoldOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  // Only the live edge can contain a turn still in progress. Explicit choices take precedence.
  const liveTurn = collapseAgentSteps && turnStartedAt !== undefined && !hasNewer;
  const shouldFold = useCallback(
    (id: string) => foldOverrides.get(id) ?? foldAll ?? collapseAgentSteps,
    [foldOverrides, foldAll, collapseAgentSteps],
  );
  const foldStateRef = useRef({ shouldFold, liveTurn });
  foldStateRef.current = { shouldFold, liveTurn };
  const visibleIdsFor = useCallback((list: readonly ChatRow[]) => {
    const state = foldStateRef.current;
    return visibleRowIds(list, state.shouldFold, state.liveTurn);
  }, []);
  const windowOptionsFor = useCallback(
    (list: readonly ChatRow[]) => ({ visibleIds: visibleIdsFor(list) }),
    [visibleIdsFor],
  );
  /** Whether the view is parked away from the end, which is the only time the "back to the end" button is worth showing. */
  const [away, setAway] = useState(false);
  const [pendingRewind, setPendingRewind] = useState<{
    rowId: string;
    scope: ChatRewindScope;
    replacement?: MessageReplacement;
    preview?: ChatRewindPreview;
    historyGeneration?: string;
    loading: boolean;
  } | null>(null);
  const [rewinding, setRewinding] = useState(false);
  const [rewindScopes, setRewindScopes] = useState<ChatRewindScope[]>([]);
  const [rewindGuideOpen, setRewindGuideOpen] = useState(false);
  const [resumePicker, setResumePicker] = useState<{ initialQuery: string } | null>(null);
  useEffect(() => { setRewindGuideOpen(false); }, [session.id]);
  useEffect(() => { if (rewindScopes.length > 0) setRewindGuideOpen(false); }, [rewindScopes.length]);
  useEffect(() => {
    if (!rewindGuideOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRewindGuideOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rewindGuideOpen]);
  /** Prevents a second submit while `/clear` is replacing this mounted session. */
  const [clientCommandRunning, setClientCommandRunning] = useState(false);
  /** Highlights the composer while dragging files or folders over it. */
  const [composerDropOver, setComposerDropOver] = useState(false);
  useEffect(() => {
    if (!composerDropOver) return;
    const clear = () => setComposerDropOver(false);
    window.addEventListener("dragend", clear);
    return () => window.removeEventListener("dragend", clear);
  }, [composerDropOver]);
  /** A changing token opens the latest user's existing rewind menu, including after virtualization mounts it. */
  const [rewindRequest, setRewindRequest] = useState<{ rowId: string; token: number } | null>(null);
  const rewindRequestToken = useRef(0);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const scrollGeometry = useRef({ height: 0, viewport: 0 });
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const markdownRef = useRef<EditorView | null>(null);
  const markdownMode = useTermStore(s => !mobile && s.markdownComposer);
  const focusInput = useCallback(() => (markdownRef.current ?? inputRef.current)?.focus(), []);
  const inputSelection = () => markdownRef.current?.state.selection.main ?? {
    from: inputRef.current?.selectionStart ?? latestDraft.current.length,
    to: inputRef.current?.selectionEnd ?? latestDraft.current.length,
  };
  const selectInput = useCallback((from: number, to = from) => {
    const view = markdownRef.current;
    if (view) view.dispatch({ selection: { anchor: Math.min(from, view.state.doc.length), head: Math.min(to, view.state.doc.length) } });
    else inputRef.current?.setSelectionRange(from, to);
  }, []);
  const modeSelection = useRef<{ from: number; to: number } | null>(null);
  useLayoutEffect(() => {
    const selection = modeSelection.current;
    if (!selection) return;
    modeSelection.current = null;
    selectInput(selection.from, selection.to);
    focusInput();
  }, [markdownMode, selectInput, focusInput]);
  const toggleMarkdownMode = () => {
    const { from, to } = inputSelection();
    modeSelection.current = { from, to };
    setCaret(from);
    useTermStore.getState().setMarkdownComposer(!markdownMode);
  };

  // The panel beside this conversation: an HTML page it wrote, or any file `vartifact` opened. Phones have no
  // room for it, so cards there open the page as a tab instead.
  const [dockPath, setDockPath] = useState<string | null>(null);
  // Bumped by each `vartifact`, so opening the file already shown re-reads it, as `vopen` does for a tab.
  const [dockOpenCount, setDockOpenCount] = useState(0);
  const [dockWidth, setDockWidth] = useState(readDockWidth);
  // Dragging the divider writes the width straight to the row's `--dock-w`. Committing it to state on
  // every mousemove re-renders this whole conversation and rewrites localStorage for each pixel
  // travelled, which is what made the divider lag far behind the pointer; state takes the final value.
  const dockRowRef = useRef<HTMLDivElement>(null);
  const liveDockWidth = useRef(dockWidth);
  const clampDockWidth = (width: number) => {
    const row = dockRowRef.current?.clientWidth ?? DOCK_MAX_W;
    return Math.round(Math.min(DOCK_MAX_W, row * 0.7, Math.max(DOCK_MIN_W, width)));
  };
  const previewDockWidth = (width: number) => {
    liveDockWidth.current = width;
    dockRowRef.current?.style.setProperty("--dock-w", `${width}px`);
  };
  // The variable is applied outside the style prop so a render mid-drag, such as a streaming turn,
  // does not snap the panel back to the width the last committed state still holds.
  useLayoutEffect(() => {
    dockRowRef.current?.style.setProperty("--dock-w", `${dockWidth}px`);
  }, [dockWidth]);
  const artifactHost = useMemo<ArtifactHost>(
    () => ({ sessionId: session.id, openBeside: mobile || readOnly ? null : setDockPath, openPath: dockPath }),
    [session.id, mobile, readOnly, dockPath],
  );
  // "Send to session" from an artifact's console puts its report in this composer without sending it.
  useEffect(() => {
    const onInsert = (e: Event) => {
      const detail = (e as CustomEvent<ComposerInsertDetail>).detail;
      if (!detail || detail.sessionId !== session.id) return;
      setDraft((prev) => (prev.trim() ? `${prev.replace(/\s+$/, "")}\n\n${detail.text}` : detail.text));
      requestAnimationFrame(() => focusInput());
    };
    window.addEventListener(COMPOSER_INSERT_EVENT, onInsert);
    return () => window.removeEventListener(COMPOSER_INSERT_EVENT, onInsert);
  }, [session.id, focusInput]);
  // `vartifact <file>` run by this conversation's agent opens the file beside it. A conversation in a
  // background tab stays mounted, so accept the page even while hidden and show it when the reader comes
  // back: docking must not depend on which tab happened to be in front when the command reached the app.
  const canHostDock = !mobile && !readOnly;
  useEffect(() => {
    if (!canHostDock) return;
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<ArtifactOpenBesideDetail>).detail;
      if (e.defaultPrevented || !detail || detail.sessionId !== session.id) return;
      e.preventDefault();
      setDockPath(detail.path);
      setDockOpenCount((n) => n + 1);
    };
    window.addEventListener(ARTIFACT_OPEN_BESIDE_EVENT, onOpen);
    return () => window.removeEventListener(ARTIFACT_OPEN_BESIDE_EVENT, onOpen);
  }, [canHostDock, session.id]);

  useEffect(() => {
    if (!inputLatencyLog) return;
    return attachInputLatencyLog(() => markdownRef.current?.contentDOM ?? inputRef.current, session.id);
  }, [inputLatencyLog, session.id]);
  // Lets the session tree hand the keyboard to this composer the way it hands it to a terminal.
  useEffect(() => registerComposer(session.id, () => markdownRef.current ?? inputRef.current), [session.id]);
  // Where the caret belongs once a chosen suggestion has been rendered into the composer.
  const placeCaret = useRef<number | null>(null);
  // Whether the reader is following the end of the conversation. Scrolling up parks the view, so an
  // arriving message does not pull the text out from under someone reading back.
  const pinnedRef = useRef(true);
  // Where the reader last was while the list could be seen. A hidden pane has no layout box, and the
  // WebView can bring the scroller back at offset 0 without a scroll event, so the position is
  // kept here and put back when the pane is shown again.
  const readerTop = useRef(0);
  // Distinguishes scroll events emitted by anchor restoration or tail-following from user scrolling
  // so programmatic adjustments never auto-trigger opposing history page loads.
  const programmaticScroll = useRef(false);
  const setProgrammaticScrollTop = useCallback((el: HTMLElement, nextTop: number) => {
    const before = el.scrollTop;
    el.scrollTop = nextTop;
    if (el.scrollTop !== before) programmaticScroll.current = true;
  }, []);
  /** Tells the virtualizer the scroller's real offset; set while it observes the scroller. */
  const syncVirtualOffset = useRef<(() => void) | null>(null);

  /** The first row still in view and its offset, so a reshaped window can put the reader back. Reads refs only. */
  const readingAnchor = () => {
    const scroll = scrollRef.current;
    if (!scroll) return null;
    const viewport = scroll.getBoundingClientRect();
    const anchor = Array.from(scroll.querySelectorAll<HTMLElement>(".sv-item[data-search-id]")).find(element => element.getBoundingClientRect().bottom > viewport.top);
    return { height: scroll.scrollHeight, top: scroll.scrollTop,
      anchor: anchor ? { id: anchor.dataset.searchId!, offset: anchor.getBoundingClientRect().top - viewport.top } : undefined };
  };

  /** Add or replace rows by id. The engine addresses rows this way so a message can be revised as it lands. */
  const applyRows = useCallback((incoming: ChatRow[]) => {
    const pendingIds = new Set(submissionsFor(session.id).map(item => item.id));
    setRows(prev => {
      const known = snapshotRef.current;
      if (known?.protocolVersion !== 2) return mergeRows(prev, incoming, known?.hasMore ?? false, pendingIds);
      // A window parked mid-history only revises what it shows, unless the reader just pinned to the
      // end to send a message while the tail refresh is still in flight.
      const parked = Boolean(known.hasNewer) && !(pinnedRef.current && pendingIds.size > 0);
      const visible = parked ? incoming.filter(row => prev.some(current => current.id === row.id)) : incoming;
      const merged = mergeRows(prev, visible, known.hasMore ?? false, pendingIds);
      const window = limitHistoryWindow(merged, parked ? "older" : "newer", windowOptionsFor(merged));
      // Dropping rows above a reader who scrolled up would slide the text out from under them.
      if (window.droppedBefore && !pinnedRef.current) prependScroll.current ??= readingAnchor();
      if (window.droppedBefore) setHasMore(true);
      if (window.droppedAfter) {
        setHasNewer(true);
        pinnedRef.current = false;
        setAway(true);
      }
      snapshotRef.current = { ...known, hasMore: known.hasMore || window.droppedBefore, hasNewer: parked ? (known.hasNewer || window.droppedAfter) : window.droppedAfter };
      return window.rows;
    });
  }, [session.id, windowOptionsFor]);

  /** Apply incremental streaming deltas onto existing rows, scheduling a snapshot catch-up if a gap is detected. */
  const applyRowDeltas = useCallback((incoming: ChatRow[], deltas: ChatRowDelta[], positions: Record<string, number> | undefined, onGap: () => void) => {
    const pendingIds = new Set(submissionsFor(session.id).map(item => item.id));
    setRows(prev => {
      const known = snapshotRef.current;
      const parked = known?.protocolVersion === 2 && Boolean(known.hasNewer) && !(pinnedRef.current && pendingIds.size > 0);
      let base = prev;
      if (incoming.length > 0) {
        const visible = parked ? incoming.filter(row => prev.some(current => current.id === row.id)) : incoming;
        base = mergeRows(prev, visible, known?.hasMore ?? false, pendingIds);
      }
      const applied = applyChatRowDeltas(base, deltas, positions, parked);
      if (!applied.complete) {
        queueMicrotask(onGap);
        return base;
      }
      if (known?.protocolVersion !== 2) return applied.rows;
      const window = limitHistoryWindow(applied.rows, parked ? "older" : "newer", windowOptionsFor(applied.rows));
      if (window.droppedBefore && !pinnedRef.current) prependScroll.current ??= readingAnchor();
      if (window.droppedBefore) setHasMore(true);
      if (window.droppedAfter) {
        setHasNewer(true);
        pinnedRef.current = false;
        setAway(true);
      }
      snapshotRef.current = { ...known, hasMore: known.hasMore || window.droppedBefore, hasNewer: parked ? (known.hasNewer || window.droppedAfter) : window.droppedAfter };
      return window.rows;
    });
  }, [session.id, windowOptionsFor]);

  // Follow the conversation, then start the agent. Subscribing first means nothing said during startup is
  // missed; the snapshot afterwards covers anything that happened before this pane existed.
  useEffect(() => {
    let disposed = false;
    let progressTimer: ReturnType<typeof setTimeout> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retryCountdownTimer: ReturnType<typeof setInterval> | undefined;
    let syncFailures = 0;
    let syncError: string | null = null;
    // Remember a handshake error while a submission is waiting for the native session to open so
    // the exit that follows rejects the waiter with the structured reason instead of raw stderr.
    let startupError: string | null = null;
    let initialLocation = true;
    indexReader.current = undefined;
    setTurnStartedAt(undefined);
    const versions = new ChatVersions();
    liveVersions.current = versions;
    versions.epoch = cachedChat(cacheId)?.startedAt ?? 0;
    versions.rows = cachedChat(cacheId)?.rowsRevision ?? 0;
    versions.queue = cachedChat(cacheId)?.queueRevision ?? 0;
    let buffered: ChatEvent[] | null = [];
    const downgradeFromIdleV2 = (nextProtocol: 1 | 2 | undefined) => {
      if (nextProtocol !== 1 || snapshotRef.current?.protocolVersion !== 2) return false;
      // Live processes without paged history (such as Antigravity ACP) serve their timeline under v1.
      // Drop the stale idle v2 reader and generation immediately so Cmd+F and paging use the live timeline.
      dropHistoryReader();
      setHasNewer(false);
      setHistoryCoverage(undefined);
      setHistoryProgress(null);
      setProtocolVersion(1);
      snapshotRef.current = {
        ...snapshotRef.current,
        protocolVersion: 1,
        historyGeneration: undefined,
        readJobId: undefined,
        hasNewer: false,
      };
      return true;
    };
    const handleEvent = (event: ChatEvent) => {
      if (disposed) return;
      switch (event.type) {
        case "rows":
          if (!versions.accept("rows", event.revision, event.epoch)) break;
          downgradeFromIdleV2(event.protocolVersion);
          applyRows(event.rows);

          break;
        case "rowDelta": {
          const prevEpoch = versions.epoch;
          const prevRev = versions.rows;
          if (!versions.accept("rows", event.revision, event.epoch)) break;
          downgradeFromIdleV2(event.protocolVersion);
          applyRowDeltas(event.rows, event.deltas, event.positions, () => {
            if (disposed) return;
            if (versions.epoch === (event.epoch ?? prevEpoch) && versions.rows === (event.revision ?? prevRev)) {
              versions.rows = prevRev;
            }
            tailSyncRequested.current = true;
            void refreshRef.current();
          });
          break;
        }
        case "replaceRows":
          setPromptSuggestion(null);
          promptInvalidated.current = true;
          historyGeneration.current += 1;
          setHistoryError(null);
          prependScroll.current = null;
          if (!versions.accept("rows", event.revision, event.epoch)) break;
          downgradeFromIdleV2(event.protocolVersion);
          setUserMessages(event.userMessages ?? []);
          {
            const nextProtocol = event.protocolVersion ?? snapshotRef.current?.protocolVersion;
            const window = nextProtocol === 2
              ? limitHistoryWindow(event.rows, "newer", windowOptionsFor(event.rows))
              : undefined;
            const nextRows = window?.rows ?? event.rows;
            const nextHasMore = (event.hasMore ?? false) || (window?.droppedBefore ?? false);
            const nextHasNewer = window?.droppedAfter ?? false;
            setRows(nextRows);
            setHasMore(nextHasMore);
            setHasNewer(nextHasNewer);
            const historyGen = nextRows.find(row => row.historyGeneration)?.historyGeneration ?? snapshotRef.current?.historyGeneration;
            if (snapshotRef.current || nextProtocol === 2) {
              snapshotRef.current = {
                ...(snapshotRef.current ?? { running: true, queue: [], permissions: [], commands: [], configKeys: [] }),
                ...(historyGen !== undefined ? { historyGeneration: historyGen } : {}),
                userMessages: event.userMessages ?? [],
                rows: nextRows,
                hasMore: nextHasMore,
                hasNewer: nextHasNewer,
                rowsRevision: event.revision ?? snapshotRef.current?.rowsRevision,
                ...(event.epoch !== undefined ? { startedAt: event.epoch } : {}),
                ...(nextProtocol !== undefined ? { protocolVersion: nextProtocol } : {}),
              };
            }
            if (event.protocolVersion !== undefined) setProtocolVersion(event.protocolVersion);
          }
          setPendingRewind((pending) =>
            pending && event.rows.some((row) => row.id === pending.rowId) ? pending : null,
          );
          break;
        // A restarted conversation builds its timeline again from the recording. Keeping the rows of the
        // process that just ended would show the replayed history a second time, under the old rows.
        case "reset":
          setPromptSuggestion(null);
          promptInvalidated.current = false;
          historyGeneration.current += 1;
          setHistoryError(null);
          prependScroll.current = null;
          if (!versions.accept("rows", event.revision ?? (event.epoch === undefined ? undefined : 0), event.epoch)) break;
          downgradeFromIdleV2(event.protocolVersion);
          setUserMessages(event.userMessages ?? []);
          versions.queue = 0;
          {
            const nextProtocol = event.protocolVersion ?? snapshotRef.current?.protocolVersion;
            const window = nextProtocol === 2
              ? limitHistoryWindow(event.rows ?? [], "newer", windowOptionsFor(event.rows ?? []))
              : undefined;
            const nextRows = window?.rows ?? event.rows ?? [];
            const nextHasMore = (event.hasMore ?? false) || (window?.droppedBefore ?? false);
            const nextHasNewer = window?.droppedAfter ?? false;
            setRows(nextRows);
            setHasMore(nextHasMore);
            setHasNewer(nextHasNewer);
            setQueue([]);
            const historyGen = nextRows.find(row => row.historyGeneration)?.historyGeneration ?? snapshotRef.current?.historyGeneration;
            snapshotRef.current = nextProtocol === 2
              ? {
                  ...(snapshotRef.current ?? { running: true, permissions: [], commands: [], configKeys: [] }),
                  protocolVersion: 2,
                  ...(historyGen !== undefined ? { historyGeneration: historyGen } : {}),
                  userMessages: event.userMessages ?? [],
                  rows: nextRows,
                  queue: [],
                  hasMore: nextHasMore,
                  hasNewer: nextHasNewer,
                  startedAt: event.epoch,
                  rowsRevision: event.revision,
                }
              : undefined;
            if (event.protocolVersion !== undefined) setProtocolVersion(event.protocolVersion);
          }
          setEditing(null);
          setPermissions([]);
          setPendingPermissionMode(null);
          setCollaborationModes([]);
          setImageSupport(null);
          setError(null);
          setTurnStartedAt(undefined);
          setExtras((prev) => ({ fastMode: prev.fastMode }));
          break;
        case "queued":
          if (!versions.accept("queue", event.revision, event.epoch)) break;
          setQueue(event.items);
          break;
        case "permission":
          setPermissions((prev) =>
            prev.some((p) => p.id === event.request.id) ? prev : [...prev, event.request],
          );
          break;
        case "delegatedPermission":
          setDelegatedPermissions((prev) => {
            const idx = prev.findIndex(
              (d) =>
                d.sessionId === event.delegated.sessionId &&
                d.request.id === event.delegated.request.id,
            );
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = event.delegated;
              return next;
            }
            return [...prev, event.delegated];
          });
          break;
        case "permissionResolved":
          setPermissions((prev) => prev.filter((p) => p.id !== event.id));
          break;
        case "delegatedPermissionResolved":
          setDelegatedPermissions((prev) =>
            prev.filter(
              (d) =>
                d.sessionId !== event.sessionId ||
                (!event.all && event.id !== undefined && d.request.id !== event.id),
            ),
          );
          break;
        case "commands":
          setCommands(event.commands);
          break;
        case "configKeys":
          setConfigKeys(event.keys);
          break;
        case "session":
          startupError = null;
          setCatalogueVersion(v => v + 1);
          sessionWaiters.current.splice(0).forEach((waiter) => waiter.resolve());
          if (event.model) setModel(event.model);
          if (event.effort && isEffort(event.effort)) setEffort(event.effort);
          if (isCollaborationMode(event.collaborationMode)) {
            setCollaborationMode(event.collaborationMode);
          }
          break;
        case "collaborationModes":
          setCollaborationModes(event.modes);
          if (isCollaborationMode(event.mode)) setCollaborationMode(event.mode);
          break;
        case "settingsChanged":
          if ("effort" in event) setEffort(event.effort ?? "");
          if ("model" in event) setModel(event.model ?? undefined);
          if ("images" in event) setImageSupport(event.images ?? null);
          if (event.mode) setMode(event.mode);
          if ("pendingPermissionMode" in event) setPendingPermissionMode(event.pendingPermissionMode ?? null);
          break;
        case "capabilities":
          setImageSupport(event.images);
          if (event.rewindScopes !== undefined) setRewindScopes(event.rewindScopes);
          break;
        case "codexSettingsChanged":
          if ("serviceTier" in event) setServiceTier(event.serviceTier ?? "");
          if ("personality" in event) setPersonality(event.personality ?? "");
          break;
        case "chromeChanged":
          setChrome(event.enabled);
          break;
        case "collaborationModeChanged":
          if (isCollaborationMode(event.mode)) setCollaborationMode(event.mode);
          break;
        // A chat session has no PTY, so nothing else records that a process exists. The Info panel reads
        // the same runtime a terminal writes, which is why these two facts go there rather than staying
        // in this pane: without them it shows "—" for started, uptime, and this session's CPU.
        case "process":
          startupError = null;
          setEngineRunning(true);
          setImageSupport(null);
          setRewindScopes(event.rewindScopes ?? []);
          useTermStore.getState().setRuntime(session.id, {
            // A session that has never run has no runtime record at all, and `status` is the one field
            // every reader of one assumes is there.
            status: "running",
            pid: event.pid,
            startedAt: event.startedAt,
          });
          break;
        case "turnStarted":
          setPromptSuggestion(null);
          promptInvalidated.current = false;
          setActionFeedback("");
          setTurnStartedAt(event.startedAt);
          break;
        case "steerAccepted":
          setActionFeedback(t("chat.steerAccepted"));
          break;
        case "turnInterrupted":
          setPromptSuggestion(null);
          promptInvalidated.current = true;
          stopping.current = false;
          setActionFeedback(t("chat.stopped"));
          break;
        case "turnCompleted":
          stopping.current = false;
          setTurnStartedAt(undefined);
          break;
        case "promptSuggestion":
          if (!promptInvalidated.current && useTermStore.getState().chatPromptSuggestions) setPromptSuggestion(event.text);
          break;
        case "exited": {
          setPromptSuggestion(null);
          promptInvalidated.current = true;
          stopping.current = false;
          setActionFeedback("");
          setEngineRunning(false);
          setImageSupport(null);
          setTurnStartedAt(undefined);
          const cleanStderr = stripAnsi(event.stderr).trim();
          const handedError = startupError;
          startupError = null;
          const rawReason = handedError ?? (cleanStderr || t("chat.exited", event.code));
          const mappedReason = mapBackendError(rawReason);
          const waiters = sessionWaiters.current.splice(0);
          // A process the application let go — its view closed here or on another device — is not
          // the agent failing; the next message simply starts it again. An agent that failed its
          // handshake has already said why. When a submission was waiting on startup, that inline
          // failure row owns the error so the same banner is not duplicated below it.
          if (waiters.length > 0) {
            if (handedError) {
              const mappedHanded = mapBackendError(handedError);
              setError((prev) => (prev === mappedHanded ? null : prev));
            }
            waiters.forEach((waiter) => waiter.reject(new Error(rawReason)));
          } else if (!event.released) {
            setError((prev) => prev ?? mappedReason);
          }
          break;
        }
        case "error":
          if (stopping.current) {
            stopping.current = false;
            setActionFeedback("");
          }
          if (sessionWaiters.current.length > 0) startupError = event.message;
          // A late permission rejection arrives on this channel rather than as a command failure; it is
          // still a restart request, so it must open the confirmation instead of a bare error.
          if (!permissionRestart.handleError(event.message)) setError(mapBackendError(event.message));
          // Messages the agent never received go back to an empty composer, so signing in and sending
          // again does not mean typing them again.
          if (event.unsent?.length && !latestDraft.current) updateDraft(event.unsent.join("\n\n"));
          break;
        case "unsent":
          if (event.id) discardSubmission(session.id, event.id);
          updateDraft(latestDraft.current ? `${event.text}\n\n${latestDraft.current}` : event.text);
          if (event.images.length > 0) setAttachments(current => [...event.images.map(restoreAttachment), ...current]);
          break;
        case "storagePressure":
          setHistoryError(t("chat.history.storagePressure"));
          break;
        case "historyReadError":
          setHistoryError(event.message);
          break;
        case "extras":
          setExtras(event.extras);
          break;
        case "models":
          setCatalogueVersion((v) => v + 1);
          break;
        case "notification": {
          setNotice({ text: event.text, priority: event.priority });
          const ms = event.timeoutMs ?? 8000;
          if (ms > 0) window.setTimeout(() => setNotice((n) => (n?.text === event.text ? null : n)), ms);
          break;
        }
        case "autoContinue":
          setAutoContinue(event.waiting);
          if (event.reason) setNotice({ text: t(AUTO_CONTINUE_REASONS[event.reason]), priority: "high" });
          break;
        default:
          break;
      }
    };
    let un: ReturnType<typeof onChatEvent> | null = null;
    let loading = false;
    const hasInFlightSubmission = () =>
      submissionsFor(session.id).some(item =>
        item.status === "translating" ||
        item.status === "sending" ||
        item.status === "unknown" ||
        item.status === "sent" ||
        item.status === "queued",
      );
    const pauseIfHidden = () => {
      if (
        !hiddenRef.current ||
        historyOnly ||
        loading ||
        un === null ||
        sessionWaiters.current.length > 0 ||
        shellSubmission.current?.pending ||
        hasInFlightSubmission()
      ) {
        return;
      }
      const prev = un;
      un = null;
      pendingRefreshOnShow.current = true;
      void prev.then((off) => off()).catch(() => {});
    };
    pauseLiveSubscriptionRef.current = pauseIfHidden;
    const subscribe = () => historyOnly ? Promise.resolve() : un ??= onChatEvent(session.id, event => {
      if (buffered) buffered.push(event);
      handleEvent(event);
      if (hiddenRef.current) queueMicrotask(pauseIfHidden);
    }).catch(error => { un = null; throw error; });
    // The conversation is on screen. Later refreshes (index progress, reconnects that succeeded) update it
    // in place instead of covering it with the synchronizing notice again.
    let synced = false;
    let receiptsAvailable = false;
    const refresh = async (cold = false) => {
      if (loading || disposed) return;
      if (historyBusy.current) {progressTimer = setTimeout(() => void refresh(cold), 1000);return;}
      clearTimeout(retryTimer);
      clearInterval(retryCountdownTimer);
      setSyncRetryInSec(null);
      let failed = false;
      loading = true;
      refreshing.current = true;
      historyGeneration.current += 1;
      setHistoryError(null);
      if (!synced) {
        setSyncState("loading");
        setSyncPhase(getTransportState() === "offline" ? "connecting" : "syncing");
      }
      buffered = [];
      const requestStarted = performance.now();
      try {
        await subscribe();
        if (disposed) return;
        if (!synced) setSyncPhase("syncing");
        // A cold sync forgets the reader id and the row this window ended on: either may belong to an
        // index the server has rebuilt, and repeating it would fail the same way every time. The wire
        // protocol this pane already speaks is kept.
        const protocol = snapshotRef.current?.protocolVersion;
        const tailRequested = tailSyncRequested.current;
        tailSyncRequested.current = false;
        if (tailRequested && snapshotRef.current?.pendingLocation) {
          snapshotRef.current = { ...snapshotRef.current, pendingLocation: undefined };
        }
        const known = cold ? undefined : snapshotRef.current;
        if (cold || tailRequested) initialLocation = false;
        const location = known?.pendingLocation ?? (initialLocation ? { ...historyLocation(session.id), ...(initialRowId ? {anchor:initialRowId} : {
          ...(initialMessageIndex!==undefined ? {messageIndex: initialMessageIndex} : {}), ...(initialRecordOffset!==undefined ? {recordOffset: initialRecordOffset} : {}) }) } : {});
        const hasLocation = Boolean(location.before || location.after || location.anchor || location.messageIndex!==undefined || location.recordOffset!==undefined);
        // Cleared when the requested location no longer exists and the recent rows are shown instead.
        let located = hasLocation;
        const syncStartedAt = Date.now();
        let response: ChatSnapshot;
        try {
          response = await chatSnapshot(session.id, { historyOnly,
            ...(known ? { since: known.rowsRevision, epoch: known.startedAt, from: known.rows[0]?.id } : {}),
            ...(protocol === 2 || known?.protocolVersion === 2 || hasLocation ? { protocolVersion: 2 as const, readJobId: indexReader.current,
              anchor: pinnedRef.current ? undefined : known?.rows.at(-1)?.id } : {}),
            ...location,
          });
        } catch (error) {
          const failure = String(error).replace(/^Error: /, "");
          if (known && known.protocolVersion !== 2 && !hasLocation && failure.startsWith("detail_requires_paging:")) {
            // Repeating this request would fail forever, and sending stays blocked until a sync succeeds.
            // An older server rejects a backlog too large for one response, so start again from recent rows.
            response = await chatSnapshot(session.id, { historyOnly });
          } else {
            // A location that no longer resolves would fail every retry, so it is dropped as well.
            if ((known?.protocolVersion !== 2 && !hasLocation) || !/^(source_changed|cursor_expired):/.test(failure)) throw error;
            if (indexReader.current) void chatReadCancel(session.id, indexReader.current).catch(() => {});
            indexReader.current = undefined;
            if (snapshotRef.current?.pendingLocation) snapshotRef.current = { ...snapshotRef.current, pendingLocation: undefined };
            initialLocation = false;
            located = false;
            response = await chatSnapshot(session.id, { historyOnly, protocolVersion: 2 });
          }
        }
        if (disposed) {
          if (response.readJobId) void chatReadCancel(session.id, response.readJobId).catch(() => {});
          return;
        }
        if (indexReader.current && indexReader.current !== response.readJobId) {
          void chatReadCancel(session.id, indexReader.current).catch(() => {});
        }
        indexReader.current = response.readJobId;
        initialLocation = false;
        const pendingEvents = buffered ?? [];
        const pendingIds = new Set(submissionsFor(session.id).map(item => item.id));
        const snapshot = reconcileChat(response, rowsRef.current, pendingEvents, pendingIds);
        if (located || snapshot.hasNewer) {
          pinnedRef.current = false;
          setAway(true);
        }
        if (located) {
          if (location.anchor || snapshot.locatedRowId) {const anchor=snapshot.locatedRowId ?? location.anchor!;pendingHistoryHit.current = { rowId: anchor, snippet: "", offset: 0 };setSearchTarget(anchor);}
        }
        buffered = null;
        if (snapshot.startedAt === undefined || snapshot.startedAt >= versions.epoch) {
          setRows(snapshot.rows);
          setUserMessages(snapshot.userMessages ?? []);
          setQueue(snapshot.queue);
          versions.epoch = snapshot.startedAt ?? versions.epoch;
          versions.rows = snapshot.rowsRevision ?? versions.rows;
          versions.queue = snapshot.queueRevision ?? versions.queue;
          setHasMore(snapshot.hasMore ?? false);
          setHasNewer(snapshot.hasNewer ?? false);
          setHistoryCoverage(snapshot.coverage);
          setHistoryProgress(
            snapshot.coverage === "partial" || snapshot.indexing
              ? { indexedBytes: snapshot.indexedBytes, sourceBytes: snapshot.sourceBytes, knownRows: snapshot.knownRows }
              : null,
          );
          setProtocolVersion(snapshot.protocolVersion);
          snapshotRef.current = snapshot;
          cacheChat(cacheId, snapshotRef.current);
          reconcileConfirmedSubmissions(
            session.id,
            syncStartedAt,
            [...snapshot.rows, ...snapshot.queue].map(row => row.id),
            !snapshot.hasNewer && Boolean(snapshot.hasMore || snapshot.rows.length > 0),
          );
        }
        setSyncState("ready");
        synced = true;
        syncFailures = 0;
        setSyncInterrupted(false);
        if (syncError) { const shown = syncError; setError(prev => (prev === shown ? null : prev)); syncError = null; }
        const historyFailure = snapshot.historyError ?? null;
        setHistoryError(historyFailure);
        if (historyFailure && STALE_CURSOR.test(historyFailure) && !cold) {
          // The index was rebuilt under this window, so the row it ends on no longer resolves. One clean
          // sync without the old cursors replaces the window instead of leaving an error that retries it.
          dropHistoryReader();
          coldSync.current = true;
        }
        const metric = { requestMs: performance.now() - requestStarted, commitMs: 0, rows: snapshot.rows.length, mode: snapshot.pageKind ?? "full" };
        chatSyncMetrics.push(metric);
        if (chatSyncMetrics.length > 30) chatSyncMetrics.shift();
        requestAnimationFrame(() => { metric.commitMs = performance.now() - requestStarted - metric.requestMs; });
        receiptsAvailable = snapshot.submissionReceipts === true;
        setSubmissionReceipts(receiptsAvailable);
        setRewindScopes(snapshot.rewindScopes ?? []);
        setPermissions(snapshot.permissions);
        setDelegatedPermissions(snapshot.delegatedPermissions ?? []);
        if (snapshot.running || snapshot.commands.length > 0) setCommands(snapshot.commands);
        setConfigKeys(snapshot.configKeys);
        setModel(snapshot.model);
        setEngineRunning(snapshot.running);
        setImageSupport(snapshot.images ?? null);
        setExtras(
          snapshot.running
            ? extrasOf(snapshot)
            : { auth: snapshot.auth, fastMode: useTermStore.getState().chatFastModeByKind[session.kind] ?? false },
        );
        const activeTurnStart = snapshot.running ? snapshot.turnStartedAt : undefined;
        if (!promptInvalidated.current && useTermStore.getState().chatPromptSuggestions) setPromptSuggestion(snapshot.promptSuggestion ?? null);
        setTurnStartedAt(activeTurnStart);
        if (activeTurnStart === undefined && stopping.current) {
          stopping.current = false;
          setActionFeedback("");
        }
        if (snapshot.effort && isEffort(snapshot.effort)) setEffort(snapshot.effort);
        if (snapshot.mode) setMode(snapshot.mode);
        setPendingPermissionMode(snapshot.pendingPermissionMode ?? null);
        setCollaborationModes(snapshot.collaborationModes ?? []);
        if (isCollaborationMode(snapshot.collaborationMode)) {
          setCollaborationMode(snapshot.collaborationMode);
        }
        if (session.kind === "codex") {
          setServiceTier(snapshot.serviceTier ?? "");
          setPersonality(snapshot.personality ?? "");
        }
        if (session.kind === "claude") setChrome(snapshot.chrome ?? false);
        setAutoContinue(snapshot.autoContinue ?? null);
        // Only while a process is actually behind the conversation: a snapshot taken after one exited
        // still names it, and reporting that as running would light the session up in every sidebar.
        if (!historyOnly && snapshot.running && snapshot.pid !== undefined) {
          useTermStore.getState().setRuntime(session.id, {
            status: "running",
            pid: snapshot.pid,
            startedAt: snapshot.startedAt,
          });
        }
        if (!historyOnly && !snapshot.running) {
          useTermStore.getState().setRuntime(session.id, { status: "idle", pid: undefined, startedAt: undefined });
          // A conversation opens on the pair last chosen by hand: the model, and the effort that was
          // picked for that model. The snapshot of a process already running wins over both, because
          // whatever it was started with is what is actually answering.
          //
          // The agent itself is not started here. Opening a conversation is for reading it; the process
          // starts with the first message sent, and so does anything that can go wrong with starting it.
          const st = useTermStore.getState();
          const carried = st.takePendingChatStart(session.id);
          const remembered = carried
            ? carried.model ?? ""
            : snapshot.selection ? snapshot.selection.model ?? ""
            : snapshot.model ?? st.chatModelByKind[session.kind] ?? (session.kind === "claude" ? st.chatModel : "");
          const rememberedEffort = carried
            ? carried.effort ?? ""
            : snapshot.selection ? snapshot.selection.effort ?? ""
            : snapshot.effort ?? st.chatEffortByModel[effortKey(session.kind, remembered)] ??
              (session.kind === "claude" ? st.chatEffortByModel[remembered] : "") ??
              "";
          setModel(remembered || undefined);
          setEffort(isEffort(rememberedEffort) ? rememberedEffort : "");
        }
        pendingEvents.filter(event => !["rows", "rowDelta", "replaceRows", "queued", "reset", "notification", "models"].includes(event.type)).forEach(handleEvent);
      } catch (err) {
        if (!disposed) {
          syncError = String(err);
          setError(syncError);
          setSyncState("failed");
          setSyncInterrupted(true);
          synced = false;
          failed = true;
        }
      } finally {
        const events = buffered ?? [];
        buffered = null;
        loading = false;
        refreshing.current = false;
        clearTimeout(progressTimer);
        // A failed synchronization retries by itself with a growing delay; otherwise sending stays blocked
        // until the user finds the retry button or the transport happens to reconnect.
        if (failed && !disposed) {
          const delay = SYNC_RETRY_DELAYS_MS[Math.min(syncFailures, SYNC_RETRY_DELAYS_MS.length - 1)];
          syncFailures += 1;
          const retryAt = Date.now() + delay;
          setSyncRetryInSec(Math.max(1, Math.ceil(delay / 1000)));
          retryCountdownTimer = setInterval(() => {
            const left = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000));
            setSyncRetryInSec(left > 0 ? left : null);
            if (left <= 0) clearInterval(retryCountdownTimer);
          }, 500);
          retryTimer = setTimeout(() => {
            clearInterval(retryCountdownTimer);
            setSyncRetryInSec(null);
            if (hiddenRef.current && !submissionsFor(session.id).some(item => item.status === "unknown")) {
              pendingRefreshOnShow.current = true;
              return;
            }
            void refresh();
          }, delay);
        }
        if (!disposed && snapshotRef.current?.protocolVersion === 2 && (historyOnly || snapshotRef.current.coverage === "partial" || snapshotRef.current.indexing)) {
          if (hiddenRef.current) {
            pendingRefreshOnShow.current = true;
          } else {
            const indexing = snapshotRef.current.coverage !== "complete" || snapshotRef.current.indexing;
            progressTimer = setTimeout(() => void refresh(), indexing ? 750 : 5000);
          }
        }
        if (coldSync.current && !disposed && !failed) {
          coldSync.current = false;
          void refresh(true);
        } else if (tailSyncRequested.current && !disposed && !failed) {
          void refresh();
        } else if (!disposed) {
          pauseIfHidden();
        }
        // Events were rendered as they arrived, including when the snapshot failed.
        void events;
      }
    };
    refreshRef.current = refresh;
    pendingRefreshOnShow.current = false;
    if (hiddenRef.current && !submissionsFor(session.id).some(item => item.status === "unknown")) {
      pendingRefreshOnShow.current = true;
    } else {
      void refresh();
    }
    const disconnect = onTransportDisconnect(() => {
      synced = false;
      stopping.current = false;
      setActionFeedback("");
      setSyncState("failed");
      setSyncPhase("connecting");
      setSyncInterrupted(true);
      setTurnStartedAt(undefined);
      setPermissions([]);
      setDelegatedPermissions([]);
    });
    const reconnect = onTransportReconnect(() => {
      if (hiddenRef.current && !submissionsFor(session.id).some(item => item.status === "unknown")) {
        pendingRefreshOnShow.current = true;
        return;
      }
      void refresh().then(() => {
        if (!disposed && receiptsAvailable) for (const item of submissionsFor(session.id)) {
          if (item.status === "unknown") void retrySubmission(session.id, item, undefined, () => translation.refresh(true));
        }
      });
    });
    return () => {
      disposed = true;
      clearTimeout(progressTimer);
      clearTimeout(retryTimer);
      clearInterval(retryCountdownTimer);
      if (indexReader.current) void chatReadCancel(session.id, indexReader.current).catch(() => {});
      indexReader.current = undefined;
      historyGeneration.current += 1;
      reconnect();
      disconnect();
      void un?.then((f) => f()).catch(() => {});
    };
  }, [session.id, session.kind, applyRows, applyRowDeltas, t, cacheId, historyOnly, initialMessageIndex,initialRecordOffset,initialRowId,dropHistoryReader]);

  useEffect(() => {
    if (hidden) {
      pauseLiveSubscriptionRef.current();
    } else if (pendingRefreshOnShow.current) {
      pendingRefreshOnShow.current = false;
      void refreshRef.current();
    }
  }, [hidden]);

  useEffect(() => {
    if (syncState !== "loading" || hidden) {
      setSyncElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    setSyncElapsedSec(0);
    const timer = setInterval(() => {
      setSyncElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [syncState, hidden, session.id]);

  useEffect(() => {
    if (snapshotRef.current) {
      snapshotRef.current = { ...snapshotRef.current, userMessages, auth: extras.auth, rows, queue, hasMore, hasNewer, rowsRevision: liveVersions.current.rows, queueRevision: liveVersions.current.queue };
      cacheChat(cacheId, snapshotRef.current);
    }
  }, [session.id, rows, userMessages, queue, hasMore, hasNewer, extras.auth, cacheId]);

  const MAX_HISTORY_STEP_PAGES = 8;

  const loadHistory = async (
    before = rows[0]?.id,
    options?: { unpin?: boolean; ensureVisibleGrowth?: boolean },
  ) => {
    if (historyRequest.current) return historyRequest.current;
    if (historyBusy.current || refreshing.current || !hasMore || syncState !== "ready" || !before) return;
    if (options?.unpin) {
      pinnedRef.current = false;
      setAway(true);
    }
    const rememberPosition = () => {
      const scroll = scrollRef.current;
      if (!scroll || pinnedRef.current) return;
      const viewport = scroll.getBoundingClientRect();
      // Match the rail's probe beyond the jump inset instead of anchoring a sliver of the preceding row.
      const top = viewport.top + 16;
      const anchor = Array.from(scroll.querySelectorAll<HTMLElement>(".sv-item[data-search-id]"))
        .find(element => element.getBoundingClientRect().bottom > top && element.getBoundingClientRect().top < viewport.bottom);
      prependScroll.current = {
        height: scroll.scrollHeight, top: scroll.scrollTop,
        anchor: anchor ? { id: anchor.dataset.searchId!, offset: anchor.getBoundingClientRect().top - viewport.top } : undefined,
      };
    };
    // Showing or clearing the history error must preserve the same reading anchor as a prepend.
    if (historyError) rememberPosition();
    historyBusy.current = true;
    setHistoryLoading(true);
    setHistoryError(null);
    const generation = historyGeneration.current;
    const ensureVisibleGrowth = options?.ensureVisibleGrowth === true;
    const baselineVisibleCount = ensureVisibleGrowth
      ? visibleIdsFor(rowsRef.current).size
      : 0;
    let needRefresh = false;
    const request = (async () => {
      try {
        let cursor: string | undefined = before;
        let accumulated: ChatRow[] = [];
        let lastPage: ChatSnapshot | undefined;
        let pagesLoaded = 0;
        const maxPages = ensureVisibleGrowth ? MAX_HISTORY_STEP_PAGES : 1;
        while (cursor && pagesLoaded < maxPages) {
          const epoch = Math.max(snapshotRef.current?.startedAt ?? 0, liveVersions.current.epoch) || undefined;
          const page = await chatSnapshot(session.id, { historyOnly, before: cursor, epoch,
            ...(snapshotRef.current?.protocolVersion === 2 ? { protocolVersion: 2 as const, historyGeneration: snapshotRef.current.historyGeneration, readJobId: indexReader.current } : {}) });
          if (generation !== historyGeneration.current) return;
          if (page.pageKind !== "history") { needRefresh = true; return; }
          lastPage = page;
          pagesLoaded += 1;
          accumulated = mergeRows(page.rows, accumulated);
          if (page.protocolVersion !== 2 && snapshotRef.current?.protocolVersion === 2) break;
          const nextCursor = page.rows[0]?.id;
          if (!ensureVisibleGrowth || !page.hasMore || !nextCursor || nextCursor === cursor) break;
          const previewMerged = mergeRows(accumulated, rowsRef.current);
          const previewVisible = visibleIdsFor(previewMerged);
          if (previewVisible.size > baselineVisibleCount) break;
          const previewWindow = page.protocolVersion === 2
            ? limitHistoryWindow(previewMerged, "older", { visibleIds: previewVisible })
            : { rows: previewMerged, droppedBefore: false, droppedAfter: false };
          if (previewWindow.droppedAfter || previewWindow.rows.length >= ACTIVE_HISTORY_MAX_RAW_ROWS) break;
          cursor = nextCursor;
        }
        if (!lastPage) return;
        const page = lastPage;
        rememberPosition();
        if (page.protocolVersion !== 2 && snapshotRef.current?.protocolVersion === 2) {
          // A live session without paged history serves its entire timeline under v1; drop the stale
          // idle v2 reader and metadata so subsequent paging and search stay on the live timeline.
          dropHistoryReader();
          setHasNewer(false);
          setHistoryCoverage(page.coverage);
          setHistoryProgress(null);
          setProtocolVersion(page.protocolVersion);
          snapshotRef.current = {
            ...snapshotRef.current,
            ...page,
            protocolVersion: page.protocolVersion,
            historyGeneration: undefined,
            readJobId: undefined,
            hasNewer: false,
          };
        }
        setRows(current => {
          const merged = mergeRows(accumulated, current);
          if (page.protocolVersion !== 2) return merged;
          const window = limitHistoryWindow(merged, "older", windowOptionsFor(merged));
          const nextHasNewer = (snapshotRef.current?.hasNewer ?? false) || window.droppedAfter;
          setHasNewer(nextHasNewer);
          if (nextHasNewer) {
            pinnedRef.current = false;
            setAway(true);
          }
          if (snapshotRef.current) snapshotRef.current = { ...snapshotRef.current, hasNewer: nextHasNewer };
          return window.rows;
        });
        setHasMore(page.hasMore ?? false);
        return page;
      } catch (error) {
        if (generation === historyGeneration.current) {
          const failure = failureText(error);
          // Paging from a row the rebuilt index no longer has would fail on every retry.
          if (STALE_CURSOR.test(failure)) { dropHistoryReader(); coldSync.current = true; }
          else { rememberPosition(); setHistoryError(failure); }
        }
      }
      finally {
        historyBusy.current = false; historyRequest.current = null; setHistoryLoading(false);
        if (coldSync.current) { coldSync.current = false; void refreshRef.current(true); }
        else if (needRefresh) { void refreshRef.current(); }
      }
    })();
    historyRequest.current = request;
    return request;
  };

  const loadNewerHistory = async (options?: { ensureVisibleGrowth?: boolean }) => {
    const known = snapshotRef.current;
    if (known?.protocolVersion !== 2 || !hasNewer || historyBusy.current || refreshing.current || syncState !== "ready") return;
    const after = rowsRef.current.at(-1)?.id;
    if (!after) return;
    historyBusy.current = true;setHistoryLoading(true);setHistoryError(null);
    const generation = historyGeneration.current;
    const ensureVisibleGrowth = options?.ensureVisibleGrowth === true;
    const baselineVisibleCount = ensureVisibleGrowth
      ? visibleIdsFor(rowsRef.current).size
      : 0;
    try {
      let cursor: string | undefined = after;
      let accumulated: ChatRow[] = [];
      let lastPage: ChatSnapshot | undefined;
      let pagesLoaded = 0;
      const maxPages = ensureVisibleGrowth ? MAX_HISTORY_STEP_PAGES : 1;
      while (cursor && pagesLoaded < maxPages) {
        const page = await chatSnapshot(session.id, { historyOnly, protocolVersion: 2, after: cursor, historyGeneration: known.historyGeneration, readJobId: indexReader.current });
        if (generation !== historyGeneration.current) return;
        lastPage = page;
        pagesLoaded += 1;
        accumulated = mergeRows(accumulated, page.rows);
        const nextCursor = page.rows.at(-1)?.id;
        if (!ensureVisibleGrowth || !page.hasNewer || !nextCursor || nextCursor === cursor) break;
        const previewMerged = mergeRows(rowsRef.current, accumulated);
        const previewVisible = visibleIdsFor(previewMerged);
        if (previewVisible.size > baselineVisibleCount) break;
        const previewWindow = limitHistoryWindow(previewMerged, "newer", { visibleIds: previewVisible });
        if (previewWindow.droppedBefore || previewWindow.rows.length >= ACTIVE_HISTORY_MAX_RAW_ROWS) break;
        cursor = nextCursor;
      }
      if (!lastPage) return;
      const page = lastPage;
      prependScroll.current = readingAnchor() ?? prependScroll.current;
      setRows(current => {
        const merged = mergeRows(current, accumulated);
        const window = limitHistoryWindow(merged, "newer", windowOptionsFor(merged));
        const nextHasMore = (snapshotRef.current?.hasMore ?? known.hasMore ?? false) || window.droppedBefore;
        setHasMore(nextHasMore);
        if (snapshotRef.current) snapshotRef.current = { ...snapshotRef.current, hasMore: nextHasMore };
        return window.rows;
      });
      setHasNewer(page.hasNewer ?? false);
      if (snapshotRef.current) snapshotRef.current = { ...snapshotRef.current, hasNewer: page.hasNewer };
      return page;
    } catch (error) {
      if (generation === historyGeneration.current) {
        const failure = failureText(error);
        // The row this window ends on may belong to an index that has since been rebuilt.
        if (STALE_CURSOR.test(failure)) { dropHistoryReader(); coldSync.current = true; }
        else setHistoryError(failure);
      }
    }
    finally {
      historyBusy.current = false;setHistoryLoading(false);
      if (coldSync.current) { coldSync.current = false; void refreshRef.current(true); }
    }
  };

  const recallInput = (direction: "ArrowUp" | "ArrowDown") => {
    if (direction === "ArrowDown" && !inputHistory.current) return false;
    const browsing = inputHistory.current ?? {
      id: null, draft, caret: inputSelection().from, loading: false,
    };
    inputHistory.current = browsing;
    // Down cancels an outstanding older-page request; its result must not replace the restored draft.
    if (browsing.loading && direction === "ArrowUp") return true;
    const entriesOf = (history: ChatRow[]) => {
      const entries = new Map<string, { id: string; text: string }>();
      for (const row of history) {
        if (row.kind === "user" && !row.origin && row.text.trim()) entries.set(row.id, row);
      }
      for (const item of [...queue, ...pendingSubmissions]) {
        if ("origin" in item && item.origin) continue;
        if (item.text.trim() && !entries.has(item.id)) entries.set(item.id, item);
      }
      return [...entries.values()];
    };
    const apply = (entry?: { id: string; text: string }) => {
      const original=entry && history.find(row=>row.id===entry.id);
      browsing.bodyRead?.abort();
      if (original?.bodyAvailable) {
        browsing.loading=true;const controller=new AbortController();browsing.bodyRead=controller;
        void readCompleteChatBody(original,controller.signal).then(text=> {
          if (inputHistory.current!==browsing) return;
          const at=direction==="ArrowUp"?0:text.length;
          inputHistory.current={...browsing,id:original.id,loading:false};setDraft(text);setCaret(at);setDismissed(text);placeCaret.current=at;
        }).catch(cause=>{if (!controller.signal.aborted && inputHistory.current===browsing) setError(String(cause));}).finally(()=>{browsing.loading=false;});
        return;
      }
      const text = entry?.text ?? browsing.draft;
      const at = entry ? (direction === "ArrowUp" ? 0 : text.length) : browsing.caret;
      inputHistory.current = entry ? { ...browsing, id: entry.id, loading: false } : null;
      setDraft(text);
      setCaret(at);
      setDismissed(text);
      placeCaret.current = at;
      // Adjacent submissions can have identical text, so caret placement cannot depend on a rerender.
      if ((markdownRef.current?.state.doc.toString() ?? inputRef.current?.value) === text) {
        selectInput(at);
        placeCaret.current = null;
      }
    };
    let history = rows;
    const entries = entriesOf(history);
    const index = browsing.id === null ? entries.length : entries.findIndex(entry => entry.id === browsing.id);
    if (direction === "ArrowDown") {
      apply(index >= 0 ? entries[index + 1] : undefined);
    } else if (index > 0) {
      apply(entries[index - 1]);
    } else if (hasMore) {
      browsing.loading = true;
      const generation = historyGeneration.current;
      void (async () => {
        try {
          let before = history[0]?.id;
          while (before && inputHistory.current === browsing) {
            const page = await loadHistory(before);
            if (!page || inputHistory.current !== browsing || generation !== historyGeneration.current) return;
            const merged = mergeRows(page.rows, history);
            history = page.protocolVersion === 2 ? limitHistoryWindow(merged, "older", windowOptionsFor(merged)).rows : merged;
            const older = entriesOf(history);
            const at = browsing.id === null ? older.length : older.findIndex(entry => entry.id === browsing.id);
            if (at > 0) { apply(older[at - 1]); return; }
            const next = page.rows[0]?.id;
            if (!page.hasMore || !next || next === before) return;
            before = next;
          }
        } finally {
          browsing.loading = false;
        }
      })();
    }
    return true;
  };
  // Legacy readers request older pages only after an actual query. V2 searches stay on the backend.
  useEffect(() => { if (searchOpen && historySearchQuery && focused && !hidden && hasMore && !historyError && protocolVersion !== 2) void loadHistory(); }, [searchOpen, historySearchQuery, focused, hidden, hasMore, rows.length, syncState, historyError, protocolVersion]);
  useEffect(() => { if (!searchOpen) setHistorySearchQuery(""); }, [searchOpen]);

  // Tell the backend when a view holds this conversation and when it lets go. A pane is unmounted only
  // when its session leaves every tab's layout — a background tab keeps it mounted — so letting go
  // means the view was closed. The agent process then ends once it is idle; the conversation stays, and
  // the next message sent starts the agent again where it left off. Idle background tabs defer their
  // initial attach until shown (or while actively running) so mirroring dozens of tabs never floods the
  // socket on connect; once attached, switching away keeps the hold until unmount.
  const attachedSessionRef = useRef<string | null>(null);
  const runtimeRunning = useTermStore((s) => s.runtimes[session.id]?.status === "running");
  useEffect(() => {
    if (historyOnly) return;
    if (hidden && !runtimeRunning && attachedSessionRef.current !== session.id) return;
    if (attachedSessionRef.current !== session.id) {
      attachedSessionRef.current = session.id;
      void chatAttach(session.id).catch(() => {});
    }
  }, [session.id, historyOnly, hidden, runtimeRunning]);
  useEffect(() => {
    if (historyOnly) return;
    const sid = session.id;
    return () => {
      if (attachedSessionRef.current === sid) {
        attachedSessionRef.current = null;
      }
      void chatDetach(sid).catch(() => {});
    };
  }, [session.id, historyOnly]);

  // What the list draws, rather than what the engine sent: a burst of tool calls becomes one folded row,
  // so a turn that read a dozen files does not bury the answer that came out of it. The first entry of
  // each agent turn is then marked with the author line the view draws above everything the agent did.
  //
  // Reasoning rows with no text are dropped here. The agent may report that it thought without disclosing
  // what it thought: the block arrives carrying only a signature, and its text stays empty for the whole
  // turn. A heading that opens onto nothing is worse than no heading, so such a row is not drawn at all.
  const turnEntries = useMemo(
    () => markAgentTurns(groupToolRuns(rows.filter((r) => r.kind !== "reasoning" || r.text.trim() !== ""))),
    [rows],
  );
  // Turns the reader collapsed keep only their answer. Search still reads `turnEntries`, so a match inside
  // hidden work is found and its turn opened.
  const folded = useMemo(
    () => foldAgentTurns(turnEntries, shouldFold, liveTurn),
    [turnEntries, shouldFold, liveTurn],
  );
  const display = useMemo(() => [...folded.rows, ...unconfirmedSubmissionRows(rows, queue, pendingSubmissions)
    .map(row => ({ kind: "row" as const, id: row.id, row }))], [folded.rows, rows, queue, pendingSubmissions]);
  const messageOrderRef = useRef<string[]>([]);
  const messageOrder = useMemo(() => {
    const next = display.map(entry => entry.id);
    const previous = messageOrderRef.current;
    if (next.length === previous.length && next.every((id, i) => id === previous[i])) return previous;
    messageOrderRef.current = next;
    return next;
  }, [display]);
  const railItemsRef = useRef<UserMessageItem[]>([]);
  const railItems = useMemo(() => {
    const next = userMessageItems(rows, userMessages, messageOrder, railItemsRef.current);
    railItemsRef.current = next;
    return next;
  }, [rows, userMessages, messageOrder]);
  const allTurnsCollapsed = folded.turns.length > 0 && folded.turns.every((turn) => turn.collapsed);
  // Everything before this index is virtualized; the tail after it stays really mounted, because those
  // are the rows still growing as text arrives, and a row that changes height while a virtualizer is
  // measuring it is how a view ends up jumping under the reader.
  const split = useMemo(() => mountedStart(display), [display]);
  const virtualRows = useMemo(() => display.slice(0, split), [display, split]);
  const mountedRows = useMemo(() => display.slice(split), [display, split]);

  const virtualizer = useVirtualizer({
    count: virtualRows.length,
    enabled: virtualRows.length > 0,
    // Search previews resize the viewport while locating a result changes the mounted rows.
    // Defer observer-driven measurements so rendering cannot resize observed elements in the
    // same notification cycle (reported as a ResizeObserver loop by the desktop WebView).
    useAnimationFrameWithResizeObserver: true,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => virtualRows[index]?.id ?? index,
    estimateSize: (index) => estimateRowHeight(virtualRows[index]),
    // A hidden pane has no layout, so everything in it measures zero. Taking those measurements would
    // collapse the list and lose the scroll position of every pane that is not the one on screen, so a
    // zero is read as "not measurable now" and the last real height stands.
    measureElement: (el, entry, instance) => {
      const size = measureElement(el, entry, instance);
      if (size > 0) return size;
      const index = instance.indexFromElement(el);
      const key = instance.options.getItemKey(index);
      return instance.itemSizeCache.get(key) ?? estimateRowHeight(virtualRows[index]);
    },
    // The virtualizer learns the offset only from scroll events. A scroller without layout reads as 0, and
    // one coming back from display:none may change offset without any event; the rows would then be drawn
    // around a position the reader is not at, leaving the view blank until the next scroll. Hidden reads
    // are dropped, and showing the pane reports the real offset through `syncVirtualOffset`.
    observeElementOffset: (instance, notify) => {
      const element = instance.scrollElement;
      if (!element) return;
      const stop = observeElementOffset(instance, (offset, isScrolling) => {
        if (element.clientHeight > 0) notify(offset, isScrolling);
      });
      const sync = () => notify(element.scrollTop, false);
      syncVirtualOffset.current = sync;
      return () => {
        stop?.();
        if (syncVirtualOffset.current === sync) syncVirtualOffset.current = null;
      };
    },
    overscan: OVERSCAN,
  });

  useLayoutEffect(() => {
    const previous = prependScroll.current;
    const scroll = scrollRef.current;
    if (!previous || !scroll) return;
    prependScroll.current = null;
    const anchor = previous.anchor;
    let frame: number | undefined;
    let stopped = false;
    let frames = 0;
    let stable = 0;
    const stop = () => {
      stopped = true;
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (readingRestore.current === stop) readingRestore.current = undefined;
      scroll.removeEventListener("wheel", stop);
      scroll.removeEventListener("touchstart", stop);
      scroll.removeEventListener("pointerdown", stop);
      scroll.removeEventListener("keydown", onKey);
    };
    const onKey = (event: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) stop();
    };
    // Preserve the anchor until deferred virtual measurements settle, including after a canceled jump.
    const restore = () => {
      if (stopped || pinnedRef.current || !scroll.clientHeight) { stop(); return; }
      const element = anchor && Array.from(scroll.querySelectorAll<HTMLElement>(".sv-item[data-search-id]"))
        .find(item => item.dataset.searchId === anchor.id);
      const top = scroll.scrollTop;
      if (element && anchor) {
        setProgrammaticScrollTop(scroll, scroll.scrollTop + element.getBoundingClientRect().top - scroll.getBoundingClientRect().top - anchor.offset);
      } else {
        const index = anchor ? virtualRows.findIndex(row => row.id === anchor.id) : -1;
        const offset = index >= 0 ? virtualizer.getOffsetForIndex(index, "start")?.[0] : undefined;
        const container = scroll.querySelector<HTMLElement>(".sv-virtual");
        if (offset !== undefined && container && anchor) {
          const start = container.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop;
          setProgrammaticScrollTop(scroll, start + offset - anchor.offset);
        } else {
          setProgrammaticScrollTop(scroll, previous.top + scroll.scrollHeight - previous.height);
        }
      }
      readerTop.current = scroll.scrollTop;
      syncVirtualOffset.current?.();
      stable = Math.abs(scroll.scrollTop - top) < 1 ? stable + 1 : 0;
      if (++frames >= 60 || (frames >= 3 && stable >= 2)) { stop(); return; }
      frame = requestAnimationFrame(restore);
    };
    scroll.addEventListener("wheel", stop, { passive: true });
    scroll.addEventListener("touchstart", stop, { passive: true });
    scroll.addEventListener("pointerdown", stop);
    scroll.addEventListener("keydown", onKey);
    readingRestore.current = stop;
    restore();
    return stop;
  }, [rows, historyError, virtualRows, virtualizer]);

  /** Scroll a drawn entry to the middle of the view; false when the entry is not in the list. */
  const scrollToEntry = useCallback((id: string) => {
    readingRestore.current?.();
    const index = display.findIndex(entry => entry.id === id);
    if (index < 0) return false;
    if (index < split) virtualizer.scrollToIndex(index, { align: "center" });
    else scrollRef.current?.querySelectorAll<HTMLElement>(".sv-item[data-search-id]").forEach(element => {
      const root = scrollRef.current;
      if (root && element.dataset.searchId === id) root.scrollTop += element.getBoundingClientRect().top - root.getBoundingClientRect().top - root.clientHeight / 2;
    });
    return true;
  }, [display, split, virtualizer]);
  const locateUserMessage = useCallback((id: string, signal: AbortSignal) => new Promise<boolean>(resolve => {
    const index = display.findIndex(entry => entry.id === id);
    if (index < 0 || signal.aborted) { resolve(false); return; }
    readingRestore.current?.();
    pinnedRef.current = false;
    setAway(true);
    if (index < split) virtualizer.scrollToIndex(index, { align: "start" });
    let frames = 0;
    let stable = 0;
    const settle = () => {
      const scroll = scrollRef.current;
      if (signal.aborted || !scroll?.clientHeight) { resolve(false); return; }
      const element = Array.from(scroll.querySelectorAll<HTMLElement>(".sv-item[data-message-id]"))
        .find(element => element.dataset.messageId === id);
      if (element) {
        const delta = element.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 12;
        const previous = scroll.scrollTop;
        scroll.scrollTop += delta;
        // The last message can reach the scroll limit before it reaches the top.
        stable = Math.abs(delta) < 1 || scroll.scrollTop === previous ? stable + 1 : 0;
        readerTop.current = scroll.scrollTop;
        syncVirtualOffset.current?.();
        if (stable >= 2) { resolve(true); return; }
      }
      if (++frames >= 60) { resolve(Boolean(element)); return; }
      requestAnimationFrame(settle);
    };
    requestAnimationFrame(settle);
  }), [display, split, virtualizer]);
  const railJump = useUserMessageJump({
    items: railItems, sessionKey: `${session.id}:${historyGeneration.current}`, enabled: syncState === "ready" && !hidden && !(searchOpen && focused),
    hasMore, failed: t("chat.rail.failed"), unavailable: t("chat.rail.unavailable"), locate: locateUserMessage,
    loadEarlier: async () => {
      const before = rows[0]?.id;
      const page = await loadHistory();
      return Boolean(page?.rows.length && page.rows[0].id !== before);
    },
  });
  /** A search match inside a collapsed turn, waiting for the opened turn to be drawn. */
  const pendingLocate = useRef<string | null>(null);

  const locateSearch = useCallback((index: number) => {
    railJump.cancel();
    const entry = turnEntries[index];
    setSearchTarget(entry?.id ?? null);
    if (!entry) return;
    pinnedRef.current = false;
    setAway(true);
    if (entry.kind === "run") setOpenRuns(previous => previous.has(entry.id) ? previous : new Set([...previous, entry.id]));
    const turn = folded.hiddenIn.get(entry.id);
    if (turn) {
      pendingLocate.current = entry.id;
      setFoldOverrides(previous => new Map(previous).set(turn, false));
      return;
    }
    pendingLocate.current = null;
    scrollToEntry(entry.id);
  }, [turnEntries, folded, scrollToEntry, railJump.cancel]);
  const pendingHistoryHit = useRef<ChatSearchHit | null>(null);
  const locateHistorySearch = useCallback(async (hit: ChatSearchHit) => {
    railJump.cancel();
    pinnedRef.current = false; setAway(true);
    if (!rowsRef.current.some(row => row.id === hit.rowId)) {
      let page: ChatSnapshot;
      try {
        page = await chatSnapshot(session.id, { historyOnly, protocolVersion: 2, anchor: hit.rowId, historyGeneration: snapshotRef.current?.historyGeneration, readJobId: indexReader.current });
      } catch (error) {
        // The generation and reader may belong to an index that has since been rebuilt; the search
        // hit's row is the only cursor that matters, so ask once more with just that.
        if (!STALE_CURSOR.test(failureText(error))) throw error;
        dropHistoryReader();
        page = await chatSnapshot(session.id, { historyOnly, protocolVersion: 2, anchor: hit.rowId });
      }
      setRows(page.rows); setHasMore(page.hasMore ?? false);setHasNewer(page.hasNewer ?? false);
      if (snapshotRef.current) snapshotRef.current = { ...snapshotRef.current, ...page, pendingLocation: page.pendingLocation };
    }
    pendingHistoryHit.current = hit;
    const url = new URL(window.location.href);
    url.searchParams.set("chatSession", session.id);
    url.searchParams.set("session", session.id);
    url.searchParams.delete("chatBefore");url.searchParams.delete("chatAfter");url.searchParams.delete("chatChild");
    url.searchParams.set("chatRow", hit.rowId);
    if (hit.detailRef) url.searchParams.set("chatField", hit.detailRef); else url.searchParams.delete("chatField");
    url.searchParams.set("chatPart", String(hit.chunkSequence ?? 0));
    window.history.pushState(null, "", url.href); window.dispatchEvent(new PopStateEvent("popstate"));
    setSearchTarget(hit.rowId);
    setHistoryLocateToken(value => value + 1);
  }, [session.id, railJump.cancel, dropHistoryReader]);
  useEffect(() => {
    const hit = pendingHistoryHit.current; if (!hit) return;
    const index = turnEntries.findIndex(entry => entry.kind === "row" ? entry.row.id === hit.rowId : entry.kind === "run" && entry.calls.some(row => row.id === hit.rowId));
    if (index < 0) return;
    pendingHistoryHit.current = null; locateSearch(index);
  }, [turnEntries, locateSearch, searchTarget, historyLocateToken]);
  useEffect(() => {
    if (syncState !== "ready" || snapshotRef.current?.protocolVersion !== 2) return;
    let active = true;
    let revision = 0;
    const restore = async () => {
      if (snapshotRef.current?.protocolVersion !== 2) return;
      const location = historyLocation(session.id);
      const current = ++revision;
      if (location.anchor && rowsRef.current.some(row => row.id === location.anchor)) {
        pendingHistoryHit.current = { rowId: location.anchor, snippet: "", offset: 0 };
        setSearchTarget(location.anchor);return;
      }
      const apply = (page: ChatSnapshot) => {
        indexReader.current = page.readJobId;
        pinnedRef.current = !location.before && !location.after && !location.anchor;
        setAway(!pinnedRef.current);setRows(page.rows);setHasMore(page.hasMore ?? false);setHasNewer(page.hasNewer ?? false);
        setHistoryCoverage(page.coverage);
        setHistoryProgress(
          page.coverage === "partial" || page.indexing
            ? { indexedBytes: page.indexedBytes, sourceBytes: page.sourceBytes, knownRows: page.knownRows }
            : null,
        );
        const failure = page.historyError ?? null;
        setHistoryError(failure);
        if (failure && STALE_CURSOR.test(failure)) dropHistoryReader();
        snapshotRef.current = { ...snapshotRef.current!, ...page, pendingLocation: page.pendingLocation };
        if (location.anchor) {pendingHistoryHit.current = { rowId: location.anchor, snippet: "", offset: 0 };setSearchTarget(location.anchor);}
      };
      try {
        const page = await chatSnapshot(session.id, { historyOnly, protocolVersion: 2, ...location, readJobId: indexReader.current });
        if (!active || current !== revision) return;
        apply(page);
      } catch (error) {
        if (!active || current !== revision) return;
        if (!STALE_CURSOR.test(failureText(error))) { setHistoryError(failureText(error)); return; }
        // The reader or the row comes from an index that has since been rebuilt: ask again without the
        // reader, and let a cold sync replace the window if the location itself is gone.
        dropHistoryReader();
        try {
          const page = await chatSnapshot(session.id, { historyOnly, protocolVersion: 2, ...location });
          if (!active || current !== revision) return;
          apply(page);
        } catch (retry) {
          if (!active || current !== revision) return;
          setHistoryError(failureText(retry));
          void refreshRef.current(true);
        }
      }
    };
    window.addEventListener("popstate", restore);
    return () => {active = false;revision++;window.removeEventListener("popstate", restore);};
  }, [session.id, syncState, dropHistoryReader]);
  useEffect(() => {
    const id = pendingLocate.current;
    if (id && scrollToEntry(id)) pendingLocate.current = null;
  }, [scrollToEntry]);

  // Measuring a row above the viewport moves everything below it. While the reader is parked mid-history
  // that would drag the text they are reading, so the scroll position is corrected to absorb the change;
  // while they are at the end there is nothing to protect, and correcting would fight the follow below.
  useEffect(() => {
    virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item) => {
      if (pinnedRef.current) return false;
      const scroll = scrollRef.current;
      const container = scroll?.querySelector<HTMLElement>(".sv-virtual");
      if (!scroll || !container) return false;
      // A partially visible row may grow below the viewport's top without moving its own top.
      // Only fully preceding rows should move the viewport; include the history control's height.
      const viewportStart = scroll.getBoundingClientRect().top - container.getBoundingClientRect().top;
      return item.end <= viewportStart;
    };
    return () => {
      virtualizer.shouldAdjustScrollPositionOnItemSizeChange = undefined;
    };
  }, [virtualizer]);

  /** Open or close one folded run of tool calls. */
  const toggleRun = useCallback((id: string) => {
    setOpenRuns((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  /** Hide or show one turn's interim work. */
  const toggleTurn = useCallback((fold: TurnFold) => {
    setFoldOverrides(previous => new Map(previous).set(fold.id, !fold.collapsed));
  }, []);

  /** Hide or show the interim work of every turn, keeping the reader's place when parked mid-history. */
  const toggleAllTurns = () => {
    const next = !allTurnsCollapsed;
    const scroll = scrollRef.current;
    if (scroll && !pinnedRef.current) {
      const kept = new Set(foldAgentTurns(turnEntries, () => next, liveTurn).rows.map(entry => entry.id));
      const viewport = scroll.getBoundingClientRect();
      const anchor = Array.from(scroll.querySelectorAll<HTMLElement>(".sv-item[data-search-id]"))
        .find(element => kept.has(element.dataset.searchId!) && element.getBoundingClientRect().bottom > viewport.top);
      prependScroll.current = {
        height: scroll.scrollHeight, top: scroll.scrollTop,
        anchor: anchor ? { id: anchor.dataset.searchId!, offset: anchor.getBoundingClientRect().top - viewport.top } : undefined,
      };
    }
    setFoldAll(next);
    setFoldOverrides(new Map());
  };

  /** Put the view back at the end of the conversation and follow it again. */
  const toEnd = useCallback(() => {
    railJump.cancel();
    pinnedRef.current = true;
    setAway(false);
    if (snapshotRef.current?.protocolVersion === 2 && snapshotRef.current.hasNewer) {
      window.history.pushState(null, "", historyPageURL(session.id, "after"));
      tailSyncRequested.current = true;
      void refreshRef.current();
    }
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      scrollGeometry.current = { height: el.scrollHeight, viewport: el.clientHeight };
    }
  }, [railJump.cancel, session.id]);

  // Keep observers alive while the pane is visible. Draft/caret updates do not change the
  // transcript geometry; only viewport or row resizing and added/removed rows need a follow.
  useLayoutEffect(() => {
    if (hidden) return;
    const el = scrollRef.current;
    if (!el) return;
    let frame: number | undefined;
    const follow = () => {
      frame = undefined;
      const height = el.scrollHeight;
      const viewport = el.clientHeight;
      if (pinnedRef.current) setProgrammaticScrollTop(el, height);
      scrollGeometry.current = { height, viewport };
    };
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(follow);
    };
    // Coming back from display:none: put a parked reader back where they were, then give the virtualizer
    // the offset the scroller really has, which no scroll event may have reported.
    if (!pinnedRef.current && el.scrollTop !== readerTop.current) setProgrammaticScrollTop(el, readerTop.current);
    follow();
    syncVirtualOffset.current?.();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    observer?.observe(el);
    const observed = new Set<Element>();
    const syncChildren = () => {
      for (const child of observed) {
        if (child.parentElement !== el) {
          observer?.unobserve(child);
          observed.delete(child);
        }
      }
      for (const child of el.children) {
        if (!observed.has(child)) {
          observer?.observe(child);
          observed.add(child);
        }
      }
      schedule();
    };
    syncChildren();
    const mutations = new MutationObserver(syncChildren);
    mutations.observe(el, { childList: true });
    return () => {
      observer?.disconnect();
      mutations.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [hidden, session.id, setProgrammaticScrollTop]);

  // When collapsing steps or an initial 60-row tail leaves the conversation shorter than the viewport,
  // there is no scrollbar to trigger scroll-up loading; fill the viewport automatically instead of
  // stranding a single message between manual buttons.
  const autoFillPages = useRef(0);
  useEffect(() => { autoFillPages.current = 0; }, [session.id, shouldFold, liveTurn]);
  useEffect(() => {
    if (hidden || syncState !== "ready" || !hasMore || hasNewer || historyLoading || historyError) return;
    if (autoFillPages.current >= 4) return;
    const scroll = scrollRef.current;
    if (!scroll || scroll.clientHeight <= 0) return;
    if (scroll.scrollHeight > scroll.clientHeight + 40) return;
    autoFillPages.current += 1;
    void loadHistory(undefined, { unpin: false, ensureVisibleGrowth: true });
  }, [hidden, syncState, hasMore, hasNewer, historyLoading, historyError, rows, shouldFold, liveTurn]);

  // A session stays working between turns while its background tasks run. That hold is not a turn, so the
  // composer's stop control and queueing do not follow it.
  const heldForBackground =
    turnStartedAt === undefined && (extras.backgroundTasks ?? []).some((task) => !isTaskFinished(task));
  const askingWhileWorking = (status === "asking" || (status === "waiting" && agentState === "asking")) &&
    turnStartedAt !== undefined && permissions.length > 0 && permissions.every((request) => request.asyncQuestion);
  const busy = (status === "working" || askingWhileWorking) && !heldForBackground;
  const suggestedPrompt = promptSuggestionsEnabled && session.kind === "claude" &&
    !busy && !heldForBackground && !turnStartedAt && !draft && !attachments.length &&
    !queue.length && !permissions.length && !sending && !attachingCount && !clientCommandRunning &&
    !rewinding && !pendingRewind && !agentUnavailable && syncState === "ready" &&
    promptSuggestion && !/^[!/]/.test(promptSuggestion.trim()) ? promptSuggestion.trim() : "";
  // The feedback line must not resize the composer: it takes its height from the text box. Where the box has
  // none to give, the running-turn hint is dropped (the buttons' tooltips say the same) and a short action
  // message floats above the box instead.
  const feedbackHasRoom = mobile || composerHasFeedbackRoom(composerHeight, shortPane);
  const composerHint = busy && feedbackHasRoom;
  const composerFeedback = composerHint || !!actionFeedback;
  const composerInset = !mobile && feedbackHasRoom && composerFeedback ? COMPOSER_FEEDBACK_HEIGHT : 0;
  const composerStyle: React.CSSProperties | undefined = !mobile && composerHeight !== null
    ? { height: composerHeight - composerInset, minHeight: COMPOSER_MIN_HEIGHT, maxHeight: "70vh" }
    : undefined;
  const suggestionTitle = suggestedPrompt ? t("chat.promptSuggestionHint") : undefined;
  const composerPlaceholder = suggestedPrompt || (busy
    ? t("chat.placeholderBusy")
    : session.kind === "opencode"
      ? t("chat.placeholderOpencode")
      : session.kind === "antigravity"
        ? t("chat.antigravity.placeholder")
        : t("chat.placeholder"));
  const canRewind =
    !readOnly &&
    engineRunning &&
    !busy &&
    !rewinding &&
    !sending &&
    !clientCommandRunning &&
    queue.length === 0 &&
    permissions.length === 0;
  const rewindDisabledReason = !engineRunning
    ? t("chat.rewind.inactive")
    : !canRewind ? t("chat.command.rewindUnavailable") : undefined;
  // Some agents rewind only their latest message; every earlier one says so instead of offering a choice.
  const latestUserId = useMemo(() => {
    for (let index = rows.length - 1; index >= 0; index--) if (rows[index].kind === "user") return rows[index].id;
    return undefined;
  }, [rows]);
  const latestOnly = rewindsLatestByEditing(session.kind);
  const entryRewindReason = (id: string) =>
    latestOnly && id !== latestUserId ? t("chat.rewind.latestOnly") : rewindDisabledReason;
  const canSwitchToTerminal =
    !readOnly && !historyOnly && !mobile && !isShareSurface && hasTerminalInterface(session.kind);
  const switchToRef = useRef(switchTo);
  switchToRef.current = switchTo;
  const switchToTerminal = useCallback(() => switchToRef.current("tui"), []);
  // Show the terminal-view fallback guide only when a live Antigravity ACP server has finished its
  // handshake and confirmed it lacks per-turn fork support (`agy < 1.5.28`). While the process is
  // not running yet, show the standard inactive tooltip just like Claude and Codex.
  const antigravityLegacyNoRewind =
    session.kind === "antigravity" && engineRunning && imageSupport !== null && rewindScopes.length === 0;
  const rewindGuide = useMemo<RewindGuide | undefined>(() => {
    if (readOnly || !antigravityLegacyNoRewind) return undefined;
    return {
      title: t("chat.antigravity.rewindTitle"),
      tooltip: t("chat.antigravity.rewindHint"),
      description: t("chat.antigravity.rewindGuide"),
      ...(canSwitchToTerminal
        ? { actionLabel: t("chat.antigravity.switchToTerminal"), onAction: switchToTerminal }
        : {}),
    };
  }, [readOnly, antigravityLegacyNoRewind, t, canSwitchToTerminal, switchToTerminal]);
  const finishRewindRequest = useCallback((token: number) => {
    setRewindRequest((request) => request?.token === token ? null : request);
  }, []);

  const askRewind = useCallback((rowId: string, scope: ChatRewindScope, replacement?: MessageReplacement) => {
    if (!canRewind || !rewindScopes.includes(scope)) return;
    setError(null);
    const target=rows.find(row=>row.id===rowId);
    const historyGeneration=target ? chatHistoryGeneration(target) : undefined;
    if (scope === "conversation") {
      setPendingRewind({ rowId, scope, replacement, historyGeneration, loading: false });
      return;
    }
    setPendingRewind({ rowId, scope, historyGeneration, loading: true });
    void chatRewindPreview(session.id, rowId, historyGeneration)
      .then((preview) => setPendingRewind((current) => current?.rowId === rowId && current.scope === scope
        ? { rowId, scope, preview, historyGeneration: preview.historyGeneration ?? historyGeneration, loading: false } : current))
      .catch((err) => {
        setPendingRewind(null);
        setError(String(err));
      });
  }, [canRewind, rewindScopes, session.id, rows]);

  const rewindTarget = pendingRewind ? rows.find(row => row.id === pendingRewind.rowId) : undefined;

  const doRewind = async () => {
    const pending = pendingRewind;
    if (!pending || pending.loading || !canRewind || pending.preview?.canRewind === false) return;
    const target = rows.find(row => row.id === pending.rowId);
    if (!target || target.kind !== "user") return;
    if (pending.replacement !== undefined && submissionReceipts !== true) {
      setError(t("chat.submission.updateRequired"));
      return;
    }
    setRewinding(true);
    setError(null);
    try {
      // Resolve attachments before removing their snapshot from the conversation.
      const images = pending.scope !== "files"
        ? await Promise.all((pending.replacement?.images ?? target.images ?? []).map(image=>resolveChatImage(image,true))) : [];
      const restored = pending.replacement === undefined ? images.map(restoreAttachment) : [];
      const result = await chatRewind(session.id, pending.rowId, pending.scope, pending.historyGeneration);
      if (pending.scope !== "files") {
        setRows(current => {
          const index = current.findIndex(row => row.id === pending.rowId);
          return index < 0 ? current : current.slice(0, index);
        });
        if (pending.replacement === undefined && result.prefillText && !draft.trim()) {
          updateDraft(result.prefillText);
          setCaret(result.prefillText.length);
          placeCaret.current = result.prefillText.length;
        }
        if (restored.length > 0) {
          // Keep unsent attachments as well; a rewind must not silently discard either set of images.
          setAttachments(current => [...restored, ...current]);
        }
      }
      setPendingRewind(null);
      if (pending.replacement !== undefined) {
        const text = pending.replacement.text;
        const item = createSubmission(session.id, text, images.map(({ mimeType, data }) => ({ mimeType, data })), "queue", shouldTranslate(text));
        toEnd();
        const receipt = await deliverSubmission(session.id, item, undefined, () => translation.refresh(true));
        finishSubmission(item, receipt);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setRewinding(false);
    }
  };

  /** Start the agent; the backend restores this conversation's saved Codex settings. */
  const startAgent = async () => {
    try {
      await chatStart(session.id, model, effort || undefined, extras.fastMode === true);
    } catch (err) {
      if (isPreviousAgentError(err)) {
        useTermStore.getState().setRuntime(session.id, { alive: true });
      }
      throw err;
    }
  };

  /** Stop a running `!` command; its row reports the cancelled state through the event channel. */
  const cancelShell = useCallback((rowId: string) => {
    chatCancelShell(session.id, rowId).catch((err) => setError(String(err)));
  }, [session.id]);

  /** Hand a one-click install to the terminal view: it is the view with a shell to run the recipe in,
   *  and its own card completes the installation and detects the new executable path. */
  const installAgent = () => {
    useTermStore.getState().setRuntime(session.id, { agentAutoInstall: true });
    switchTo("tui");
  };

  /** Make sure the agent is running and has opened its native session. */
  const ensureStarted = async () => {
    if (engineRunning) return;
    const opened = new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error(t("chat.command.startTimeout"))), 30_000);
      sessionWaiters.current.push({
        resolve: () => {
          window.clearTimeout(timer);
          resolve();
        },
        reject: (error) => {
          window.clearTimeout(timer);
          reject(error);
        },
      });
    });
    // Observe the rejection before it is awaited: the process can exit while `startAgent` is still
    // pending, and a start that fails never reaches the await at all.
    opened.catch(() => {});
    await startAgent();
    await opened;
  };

  // A first message sent to an agent that opens its session on startup waits for that session instead of
  // entering the backend queue: the message then stays one row in the conversation, from the optimistic
  // bubble to the real one, rather than moving into the pending queue and back out. Agents that report
  // their session only after the first message use the ordinary startup, which would deadlock here.
  const startSubmissionAgent = opensSessionBeforeFirstMessage(session.kind) ? ensureStarted : startAgent;

  /**
   * Send what is typed, or decide what happens to it when the agent is busy.
   *
   * `queue` is the default because it is what someone typing a follow-up almost always means: the thought
   * lands now, the agent takes it when it comes up for air. `interrupt` is the deliberate other choice —
   * stop what you are doing and read this instead.
   */
  const finishSubmission = (item: import("./outbox").Submission, receipt: string | undefined) => {
    if (!receipt && !latestDraft.current && submissionsFor(session.id).find(value => value.id === item.id)?.error?.includes("translation:required")) updateDraft(item.text);
    void translation.refresh();
  };

  const shouldTranslate = (text: string) => !!translation.settings?.config.enabled && !!translation.value?.enabled
    && !!translation.value.preferences.outgoing && !!text.trim() && !text.trimStart().startsWith("/");

  const send = (behavior: SendBehavior = "queue") => {
    if (agentUnavailable || sending || attachingCount > 0 || shellSubmission.current?.pending || syncState !== "ready") return;
    const text = draft.trim();
    // A picture on its own is a message: dropping a screenshot in and pressing send says enough.
    if (rewinding || pendingRewind) return;
    if (!text && attachments.length === 0) return;
    if (attachments.length > MAX_IMAGES) {
      setAttachNote(t("chat.attach.tooMany", MAX_IMAGES));
      return;
    }
    // `!` runs the rest in the session's shell, as the terminal UI does: never a prompt, so it takes no
    // send behavior and no images. The row it produces comes back through the event channel; the agent
    // is told the result when the command ends, so it is started first like for any message.
    const shell = parseShellSubmission(text);
    if (shell) {
      if (attachments.length > 0) {
        setAttachNote(t("chat.shell.noImages"));
        return;
      }
      if (!shell.command) {
        setAttachNote(t("chat.shell.emptyCommand"));
        return;
      }
      setError(null);
      setDismissed(null);
      setAttachNote(null);
      toEnd();
      const submission = shellSubmissionFor(session.id, shell.command);
      if (submission.pending) return;
      submission.pending = true;
      shellSubmission.current = submission;
      invalidatePromptSuggestion();
      setSending(true);
      const submittedDraft = draft;
      void (async () => {
        try {
          await chatRunShell(session.id, shell.command, submission.id);
          // The typed line leaves the composer only once the command was accepted; a refusal or a
          // failed start keeps it there for a retry, like the outbox keeps a failed message.
          setDraft((current) => current === submittedDraft ? "" : current);
          acknowledgeShellSubmission(submission);
          shellSubmission.current = null;
        } catch (err) {
          const key = shellErrorKey(err);
          setError(key ? t(key) : String(err));
        } finally {
          submission.pending = false;
          setSending(false);
        }
      })();
      return;
    }
    // Claude `/resume` opens a searchable picker of earlier Claude conversations in this working directory (#105).
    const claudeResumeCommand =
      session.kind === "claude" && behavior !== "steer" && attachments.length === 0
        ? /^\/resume(?:\s+([\s\S]*))?$/.exec(text)
        : null;
    if (claudeResumeCommand) {
      setError(null);
      updateDraft("");
      setCaret(0);
      setDismissed(null);
      setResumePicker({ initialQuery: (claudeResumeCommand[1] ?? "").trim() });
      return;
    }

    // Claude `/rename <name>` and `/color <color>` update the displayed session tab directly (#229).
    const claudeTabCommand =
      session.kind === "claude" && behavior !== "steer" && attachments.length === 0
        ? /^\/(rename|color)(?:\s+([\s\S]*))?$/.exec(text)
        : null;
    if (claudeTabCommand) {
      const [, cmdName, rawArg] = claudeTabCommand;
      const arg = (rawArg ?? "").trim();
      if (cmdName === "rename") {
        if (!arg) {
          setError(t("chat.command.renameEmpty"));
          return;
        }
        setError(null);
        updateDraft("");
        setCaret(0);
        setDismissed(null);
        void renameNode("session", session.id, arg)
          .then(() => useTermStore.getState().loadTree())
          .catch((err) => setError(String(err)));
        return;
      }
      const VALID_COLORS = new Set(["red", "blue", "green", "yellow", "purple", "orange", "pink", "cyan"]);
      const lower = arg.toLowerCase();
      const clearing = !lower || lower === "default" || lower === "reset" || lower === "none" || lower === "clear";
      if (!clearing && !VALID_COLORS.has(lower)) {
        setError(t("chat.command.colorInvalid"));
        return;
      }
      setError(null);
      updateDraft("");
      setCaret(0);
      setDismissed(null);
      void setSessionTabColor(session.id, clearing ? null : lower)
        .then(() => useTermStore.getState().loadTree())
        .catch((err) => setError(String(err)));
      return;
    }

    // Paseo treats these as client commands: they change the surrounding session UI and must never be
    // forwarded to Claude or Codex as user prose. Arguments or attachments deliberately opt out.
    const localCommand =
      behavior !== "steer" && attachments.length === 0 && /^\/(clear|new|rewind)$/.exec(text)?.[1];
    // These agents answer compact (and, for Codex, review) through requests of their own rather than as
    // user prose. They need the process started, and for Codex its native thread open, first.
    const chatCommand =
      behavior !== "steer" && attachments.length === 0
        ? /^\/(compact|review)(?:\s+([\s\S]*))?$/.exec(text)
        : null;
    const commandSupported =
      chatCommand?.[1] === "compact"
        ? session.kind === "codex" || session.kind === "pi" || session.kind === "omp" || session.kind === "zcode"
        : session.kind === "codex";
    if (chatCommand && commandSupported) {
      const [, name, args] = chatCommand;
      invalidatePromptSuggestion();
      setError(null);
      updateDraft("");
      setCaret(0);
      setDismissed(null);
      toEnd();
      void (async () => {
        try {
          await ensureStarted();
          if (name === "compact") await chatCompact(session.id, args?.trim() || undefined);
          else await chatReview(session.id, args ?? "");
        } catch (err) {
          setError(String(err));
        }
      })();
      return;
    }
    if (localCommand === "rewind") {
      if (antigravityLegacyNoRewind) {
        setError(null);
        updateDraft("");
        setCaret(0);
        setDismissed(null);
        setRewindGuideOpen(true);
        return;
      }
      const latestUser = [...rows].reverse().find((row) => row.kind === "user");
      if (!canRewind || !latestUser) {
        setError(t("chat.command.rewindUnavailable"));
        return;
      }
      setError(null);
      updateDraft("");
      setCaret(0);
      setDismissed(null);
      rewindRequestToken.current += 1;
      // Keep the requested message in view when opening its menu triggers another layout.
      // Mounted messages need the same pause in tail following as virtualized messages.
      pinnedRef.current = false;
      setRewindRequest({ rowId: latestUser.id, token: rewindRequestToken.current });
      const displayIndex = display.findIndex(
        (entry) => entry.kind === "row" && entry.row.id === latestUser.id,
      );
      if (displayIndex >= 0 && displayIndex < virtualRows.length) {
        virtualizer.scrollToIndex(displayIndex, { align: "center" });
      }
      return;
    }
    if (localCommand === "clear" || localCommand === "new") {
      if (clientCommandRunning) return;
      const previousDraft = draft;
      invalidatePromptSuggestion();
      setClientCommandRunning(true);
      setError(null);
      updateDraft("");
      setCaret(0);
      setDismissed(null);
      void useTermStore
        .getState()
        .clearChatSession(session.id, model, effort || undefined)
        .catch((err) => {
          setError(String(err));
          updateDraft(previousDraft);
          setCaret(previousDraft.length);
          placeCaret.current = previousDraft.length;
        })
        .finally(() => setClientCommandRunning(false));
      return;
    }
    if (submissionReceipts !== true) {
      if (submissionReceipts === false) setError(t("chat.submission.updateRequired"));
      return;
    }
    const images = attachments.map(({ mimeType, data }) => ({ mimeType, data }));
    const translate = shouldTranslate(text);
    const existing = submissionsFor(session.id).find(item => item.text === text && item.behavior === behavior && JSON.stringify(item.images) === JSON.stringify(images) && !["sent", "queued"].includes(item.status));
    const item = existing ?? createSubmission(session.id, text, images, behavior, translate);
    invalidatePromptSuggestion();
    setSending(true);
    setError(null);
    updateDraft("");
    setCaret(0);
    setDismissed(null);
    setAttachments([]);
    setAttachNote(null);
    toEnd();
    void deliverSubmission(session.id, item, engineRunning ? undefined : startSubmissionAgent, () => translation.refresh(true))
      .then(receipt => finishSubmission(item, receipt))
      .finally(() => setSending(false));
  };

  /**
   * Take pasted or dropped images into the composer, saying what could not be taken.
   *
   * Files that do not fit are left out rather than failing the whole paste, and the note explains which —
   * a screenshot silently disappearing is worse than one that says why it did.
   */
  const addFiles = (files: File[]) => {
    if (!acceptsChatImages(session.kind) || imageSupport === false) {
      setAttachNote(
        imageSupport === false
          ? t("chat.attach.modelTextOnly")
          : t("chat.textOnly", assistantLabel(session.kind)),
      );
      return;
    }
    if (!files.length) return;
    const epoch = attachEpoch.current;
    const count = files.length;
    setAttachingCount((n) => n + count);
    attachQueue.current = attachQueue.current.then(async () => {
      if (epoch !== attachEpoch.current) return;
      const base = attachmentsRef.current;
      const maxMb = useTermStore.getState().chatImageMaxMb;
      const { attachments: next, rejected } = await attachImages(base, files, { maxBytes: maxMb * 1024 * 1024 });
      if (epoch !== attachEpoch.current) return;
      const added = next.slice(base.length);
      const latest = attachmentsRef.current;
      const slots = Math.max(0, MAX_IMAGES - latest.length);
      if (added.length > slots) rejected.push({ reason: "tooMany" });
      if (slots > 0 && added.length > 0) {
        setAttachments([...latest, ...added.slice(0, slots)]);
      }
      setAttachNote(attachmentRejectionNote(rejected, maxMb, t));
    }).catch(() => {}).finally(() => {
      if (epoch === attachEpoch.current) {
        setAttachingCount((n) => Math.max(0, n - count));
      }
    });
  };

  /** Put dropped or pasted file paths into the draft at the caret, spaced off from the text around them. */
  const insertDroppedPaths = (paths: string[]) => {
    const current = latestDraft.current;
    const { from: start, to: end } = inputSelection();
    const { value, caret: at } = formatSpacedChatPaths(current, start, end, paths);
    updateDraft(value);
    setCaret(at);
    placeCaret.current = at;
    focusInput();
  };

  /** Put files or folders dragged from an internal file tree into the draft as `@` mentions. */
  const insertDroppedMentions = (entries: DraggedFileEntry[], absolute: boolean) => {
    const current = latestDraft.current;
    const { from: start, to: end } = inputSelection();
    const { value, caret: at } = formatSpacedChatMentions(current, start, end, entries, { cwd, absolute });
    updateDraft(value);
    setCaret(at);
    placeCaret.current = at;
    if (paneId) onActivate(paneId, session.id);
    focusInput();
  };

  /** Quote a selected Markdown passage from the conversation into the composer and focus the input. */
  const quoteSelection = (markdown: string) => {
    if (readOnly) return;
    const next = appendQuotedDraft(latestDraft.current, markdown);
    if (next === latestDraft.current) return;
    updateDraft(next);
    setCaret(next.length);
    placeCaret.current = next.length;
    focusInput();
  };

  /**
   * A drop from the OS file manager. Images become attachments where the agent takes them; every other file
   * and folder, and images for agents that only read text, go into the draft as paths. The paths must be
   * requested inside the drop handler because the drop's data is gone once it returns.
   */
  const onComposerDrop = (transfer: DataTransfer) => {
    const allImages = imagesFromDrop(transfer);
    const onlyImages = allImages.length === transfer.files.length;
    const accepts = acceptsChatImages(session.kind) && imageSupport !== false;
    // addFiles also explains the refusal to agents that only read text.
    if (allImages.length && (accepts || (onlyImages && env.isBrowser))) void addFiles(allImages);
    if (onlyImages && (accepts || env.isBrowser)) return;
    // Remote windows and browsers upload dropped non-image files (or images for text-only agents)
    // to `$TMPDIR/vlx-uploads/` on the server and insert their remote paths into the composer.
    if (env.isBrowser) {
      const imageSet = accepts ? new Set(allImages) : new Set<File>();
      const filesToUpload = Array.from(transfer.files).filter((f) => !imageSet.has(f));
      if (!filesToUpload.length) return;
      void Promise.all(filesToUpload.map((f) => uploadTempFile(f)))
        .then((paths) => {
          if (paths.length) insertDroppedPaths(paths);
        })
        .catch(() => {
          setAttachNote(t("drop.browserFilesHint"));
        });
      return;
    }
    void platform.dialog
      .droppedPaths(transfer)
      .then((dropped) => {
        const paths = pathsExcept(dropped.map((d) => d.path), accepts ? allImages : []);
        if (paths.length) insertDroppedPaths(paths);
      })
      .catch(() => {});
  };

  const dropAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
    setAttachNote(null);
  };

  /**
   * Files and images from a paste, matching `onComposerDrop`: OS file-clipboard entries insert paths for
   * non-image files (and for text-only agents) instead of falling through to Finder's synthesized file icon.
   */
  const onPaste = (e: Pick<ClipboardEvent, "clipboardData" | "preventDefault">) => {
    if (!e.clipboardData) return;
    const captured = capturePasteData(e.clipboardData);
    const local = isLocalDesktop();
    if (!captured.hasFileSignal && (captured.text || !env.isTauri)) return;
    if (!local && !captured.images.length && !captured.hasNonImageFiles) return;
    e.preventDefault();
    void (async () => {
      const accepts = acceptsChatImages(session.kind) && imageSupport !== false;
      const resolved = await resolveClipboardFiles(captured.images, { loadMissingImages: accepts }).catch(() => null);
      if (resolved) {
        if (resolved.imageFiles.length && accepts) addFiles(resolved.imageFiles);
        const paths = accepts ? resolved.otherPaths : resolved.allPaths;
        if (paths.length) insertDroppedPaths(paths);
        return;
      }
      if (captured.images.length > 0) {
        addFiles(captured.images);
        return;
      }
      if (!local && captured.hasNonImageFiles) {
        setAttachNote(t("paste.browserFilesHint"));
        return;
      }
      if (!env.isTauri || captured.text) return;
      const file = await imageFromNativeClipboard().catch(() => null);
      if (file) addFiles([file]);
    })();
  };

  /**
   * Handle files selected via the mobile attachment picker: images go into `addFiles` for
   * multimodal agents (Antigravity, Claude, Codex, OpenCode, etc.), while non-image files
   * (or images for text-only agents) upload to `$TMPDIR/vlx-uploads/` and insert `@path` references.
   */
  const onMobileFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const picked = Array.from(fileList);
    const accepts = acceptsChatImages(session.kind) && imageSupport !== false;
    const imageFiles = accepts ? picked.filter((f) => f.type.startsWith("image/")) : [];
    const imageSet = new Set(imageFiles);
    const otherFiles = picked.filter((f) => !imageSet.has(f));
    if (imageFiles.length > 0) void addFiles(imageFiles);
    if (otherFiles.length > 0) {
      void Promise.all(otherFiles.map((f) => uploadTempFile(f)))
        .then((paths) => {
          if (paths.length) insertDroppedPaths(paths);
        })
        .catch(() => {
          setAttachNote(t("drop.browserFilesHint"));
        });
    }
  };

  // The composer also takes images and file paths; every other field in the pane (queue edits, questions, search) is text/paths only.
  const composerAcceptsImages = acceptsChatImages(session.kind) && imageSupport !== false;
  const composerMenu = useTextFieldMenu({
    onImage: (file) => void addFiles([file]),
    onPaths: insertDroppedPaths,
    acceptsImages: composerAcceptsImages,
    onCopyFailed: setError,
    customField: target => markdownRef.current?.contentDOM.contains(target) ? markdownTextField(markdownRef.current) : null,
  });
  const paneFieldMenu = useTextFieldMenu({ onCopyFailed: setError });

  const steerQueued = async (id: string) => {
    if (steeringQueueRef.current) return;
    steeringQueueRef.current = true;
    setSteeringQueue(true);
    setError(null);
    try {
      await chatQueueSteer(session.id, id);
      setQueue((items) => items.filter((item) => item.id !== id));
    } catch (err) {
      setError(String(err));
      void refreshRef.current();
    } finally {
      steeringQueueRef.current = false;
      setSteeringQueue(false);
    }
  };

  const removeQueued = (id: string) => {
    if (readingQueued===id) {editingRead.current?.abort();setReadingQueued(null);}
    if (editing?.id === id) setEditing(null);
    // Drop it here as well as on the backend: the event confirming it costs a round trip, and the row has
    // to stop looking clickable the moment it is dismissed.
    setQueue((prev) => prev.filter((item) => item.id !== id));
    void chatQueueRemove(session.id, id).catch((err) => { setError(String(err)); void refreshRef.current(); });
  };

  const commitEdit = () => {
    if (!editing) return;
    const { id, text } = editing;
    setEditing(null);
    const current = queueRef.current.find(item => item.id === id);
    if (!current || current.shellCommand !== undefined) return;
    const trimmed = text.trim();
    // Emptying a queued message is how it is thrown away.
    if (!trimmed) {
      removeQueued(id);
      return;
    }
    void chatQueueUpdate(session.id, id, trimmed).catch((err) => { setError(String(err)); void refreshRef.current(); });
  };

  const editQueued=async (item:QueuedMessage)=>{
    if (!item.textDeferred) {setEditing({id:item.id,text:item.text});return;}
    editingRead.current?.abort();const controller=new AbortController();editingRead.current=controller;setReadingQueued(item.id);
    try {
      const text=await readCompleteQueuedText(session.id,item,controller.signal);
      if (controller.signal.aborted) return;
      const current=queueRef.current.find(current=>current.id===item.id);
      if (!current || current.textRevision!==item.textRevision || current.shellCommand!==undefined) return;
      setEditing({id:item.id,text});
    } catch (cause) {if (!controller.signal.aborted) setError(String(cause));}
    finally {if (editingRead.current===controller) {editingRead.current=null;setReadingQueued(null);}}
  };

  const applyMode = async (next: Mode) => {
    await chatSetMode(session.id, next);
    setMode(next);
  };
  const pickMode = (next: Mode, keep: boolean) => {
    keepRestartPermission.current = false;
    void applyMode(next).then(async () => {
      if (keep) await savePermissionDefault(session.kind, next);
    }).catch((err) => {
      if (session.kind === "claude" && next === "bypassPermissions" && permissionRestart.handleError(err)) {
        keepRestartPermission.current = keep;
        setError(null);
      } else setError(String(err));
    });
  };

  const pickCollaborationMode = (next: CollaborationMode) => {
    setCollaborationMode(next);
    return chatSetCollaborationMode(session.id, next).catch((err) => setError(String(err)));
  };

  const answer = (request: ChatPermission, reply: PermissionAnswer) => {
    return (async () => {
      try {
        // The mode goes first: approving a plan is what ends plan mode, and the agent has to be out of it
        // before the tool it was asking about runs. It is also how a mode the answer adopts reaches the
        // chip and the stored session setting, which the protocol's own `updatedPermissions` never sees.
        // An agent without the mode, such as Grok, leaves plan mode on its own side when the plan is
        // approved, so a mode the permission catalogue does not expose is not applied.
        const modes = permissionCatalog?.catalog?.modes;
        if (reply.mode && (!modes || modes.includes(reply.mode))) await applyMode(reply.mode);
        await chatPermission(session.id, request.id, reply.allow, {
          updatedInput: reply.updatedInput,
          message: reply.message,
          updatedPermissions: reply.updatedPermissions,
          questionAnswers: reply.questionAnswers,
          sendOriginal: reply.sendOriginal,
        });
        setPermissions((prev) => prev.filter((p) => p.id !== request.id));
      } catch (err) {
        if (reply.questionAnswers) throw err;
        setError(String(err));
      }
    })();
  };

  const answerDelegated = (
    item: DelegatedChatPermission,
    request: ChatPermission,
    reply: PermissionAnswer,
  ) => {
    return (async () => {
      try {
        if (reply.mode) {
          await chatSetMode(item.sessionId, reply.mode);
        }
        await chatPermission(item.sessionId, request.id, reply.allow, {
          updatedInput: reply.updatedInput,
          message: reply.message,
          updatedPermissions: reply.updatedPermissions,
          questionAnswers: reply.questionAnswers,
          sendOriginal: reply.sendOriginal,
        });
        setDelegatedPermissions((prev) =>
          prev.filter(
            (d) => !(d.sessionId === item.sessionId && d.request.id === request.id),
          ),
        );
      } catch (err) {
        if (reply.questionAnswers) throw err;
        setError(String(err));
      }
    })();
  };

  const pickModel = (value: string, keep: boolean) => {
    const next = value || undefined;
    void (async () => {
      // A rejected choice must neither replace the confirmed model nor become a saved default.
      await chatSetModel(session.id, next);
      setModel(next);
      // Each model has its own remembered effort, and its own ladder: carry over what was picked for this
      // one, and drop a level the new model does not offer rather than leaving it showing something the
      // agent would refuse.
      const st = useTermStore.getState();
      const entry =
        st.chatEffortByModel[effortKey(session.kind, value)] ??
        (session.kind === "claude" ? st.chatEffortByModel[value] : "") ??
        "";
      const ladder = catalogue.find((m) => m.id === value)?.effortLevels ?? (EFFORTS as readonly string[]);
      const carried: EffortChoice = isEffort(entry) && levelsOf(ladder, session.kind).includes(entry) ? entry : "";
      if (carried !== effort || (session.kind === "antigravity" && carried !== "")) {
        await chatSetEffort(session.id, carried || undefined);
        setEffort(carried);
      }
      // What a new conversation starts with is the pair, never the model alone: a model remembered without
      // its level would open on someone else's level.
      if (keep) rememberPair(value, carried);
    })().catch((err) => setError(String(err)));
  };

  const pickEffort = (next: EffortChoice, keep: boolean) => {
    // An empty choice is the agent's own `auto`: it drops the override rather than naming a level, which
    // is also why nothing is remembered for it and no `--effort` reaches the next launch.
    void chatSetEffort(session.id, next || undefined).then(() => {
      setEffort(next);
      if (keep) rememberPair(model ?? "", next);
    }).catch((err) => setError(String(err)));
  };

  /** Switch fast mode: on the running agent now, and as the default for the next conversation. */
  const pickFastMode = (enabled: boolean) => {
    void (async () => {
      if (engineRunning) await chatSetFastMode(session.id, enabled);
      setExtras((prev) => ({ ...prev, fastMode: enabled }));
      useTermStore.getState().setChatFastMode(session.kind, enabled);
    })().catch((err) => setError(String(err)));
  };
  // The switch is offered only where the catalogue says it does something: for the selected model, or
  // for any model while the agent's own default is selected.
  const fastModeOffered =
    (session.kind === "claude" || session.kind === "cursor") &&
    (model ? catalogue.some((m) => m.id === model && m.supportsFastMode) : catalogue.some((m) => m.supportsFastMode));

  /** Attach or detach Claude in Chrome for this conversation; ticking the box also makes it the default. */
  const chromeDefault = useTermStore((s) => s.chatChromeDefault);
  const pickChrome = (value: "on" | "off", keep: boolean) => {
    const enabled = value === "on";
    void (async () => {
      if (enabled !== chrome) {
        await chatSetChrome(session.id, enabled);
        setChrome(enabled);
      }
      if (keep) useTermStore.getState().setChatChromeDefault(enabled);
    })().catch((err) => setError(String(err)));
  };
  const chromeOptions: ChipOption<"on" | "off">[] = [
    { value: "on", label: t("chat.chrome.on") },
    { value: "off", label: t("chat.chrome.off") },
  ];

  /** Save this conversation's choice before reflecting it in the controls. */
  const pickServiceTier = (value: string) => {
    void chatSetServiceTier(session.id, value || undefined)
      .then(() => setServiceTier(value))
      .catch((err) => setError(String(err)));
  };
  const pickPersonality = (value: string) => {
    void chatSetPersonality(session.id, value || undefined)
      .then(() => setPersonality(value))
      .catch((err) => setError(String(err)));
  };
  // Offered only where the catalogue says the model has a faster tier, or honours a personality.
  const codexModel = session.kind === "codex" ? catalogue.find((m) => m.id === model) : undefined;
  const serviceTierOptions: ChipOption<string>[] =
    codexModel?.serviceTiers?.length
      ? [
          { value: CODEX_STANDARD_TIER, label: t("chat.serviceTier.default") },
          ...codexModel.serviceTiers.map((tier) => ({
            value: tier.id,
            label: tier.label,
            hint: tier.description || undefined,
          })),
        ]
      : [];
  const personalityOffered = codexModel?.supportsPersonality === true;
  const personalityOptions: ChipOption<string>[] = [
    { value: "", label: t("chat.personality.default") },
    ...CODEX_PERSONALITIES.map((value) => ({
      value,
      label: t(`chat.personality.${value}` as "chat.personality.none"),
    })),
  ];

  /** Save the pair a new conversation should open on: a model, and the level chosen for that model. */
  const rememberPair = (modelId: string, level: string) => {
    const st = useTermStore.getState();
    st.setChatModel(session.kind, modelId);
    st.setChatEffort(effortKey(session.kind, modelId), level);
  };

  // Only the directory the caret is writing into gets read, and only while a mention is being written.
  const mentionAt = useMemo(() => findFileMention(draft, caret), [draft, caret]);
  const files = useMentionFiles(cwd, mentionAt ? mentionDir(mentionAt.query) : null);

  const inlineSlash = supportsChatEngine(session.kind);
  const wantsCatalogue = findCommandMention(draft, caret, inlineSlash) !== null;
  useEffect(() => {
    if (!wantsCatalogue || hidden || !supportsChatEngine(session.kind)) return;
    let disposed = false;
    setCatalogueLoading(true);
    void chatCommands(session.id).then((catalogue) => {
      if (!Array.isArray(catalogue)) throw new Error("The server returned an invalid command catalogue");
      if (!disposed) {
        setCommands(catalogue);
        setCatalogueError(null);
      }
    }).catch((err) => {
      if (!disposed) {
        setCommands([]);
        setCatalogueError(String(err));
      }
    }).finally(() => { if (!disposed) setCatalogueLoading(false); });
    return () => { disposed = true; };
  }, [wantsCatalogue, hidden, session.id, session.kind, engineRunning]);

  const completionCommands = useMemo<ChatCommand[]>(() => {
    const local: ChatCommand[] = [
      { name: "clear", description: t("chat.command.clearDescription") },
    ];
    if (session.kind === "claude") {
      local.push(
        {
          name: "resume",
          description: t("chat.command.resumeDescription"),
        },
        {
          name: "rename",
          description: t("chat.command.renameDescription"),
          argumentHint: t("chat.command.renameHint"),
        },
        {
          name: "color",
          description: t("chat.command.colorDescription"),
          argumentHint: t("chat.command.colorHint"),
        },
      );
    }
    if (session.kind === "antigravity") {
      local.push({
        name: "rewind",
        description: antigravityLegacyNoRewind
          ? t("chat.antigravity.rewindCommandDescription")
          : t("chat.command.rewindDescription"),
      });
    }
    // What Codex's own interface offers as commands and this pane asks for through requests of its own.
    if (session.kind === "codex") {
      local.push(
        { name: "compact", description: t("chat.command.compactDescription") },
        {
          name: "review",
          description: t("chat.command.reviewDescription"),
          argumentHint: t("chat.command.reviewHint"),
        },
      );
    }
    // Pi, OMP and ZCode expose compaction as a protocol command of their own.
    if (session.kind === "pi" || session.kind === "omp" || session.kind === "zcode") {
      local.push({ name: "compact", description: t("chat.command.compactDescription") });
    }
    // What OpenCode's own interface answers without a turn, handled by the backend when sent.
    if (session.kind === "opencode") {
      local.push(
        { name: "compact", description: t("chat.command.compactDescription") },
        { name: "undo", description: t("chat.command.undoDescription") },
        { name: "redo", description: t("chat.command.redoDescription") },
        { name: "share", description: t("chat.command.shareDescription") },
        { name: "unshare", description: t("chat.command.unshareDescription") },
      );
    }
    const localNames = new Set(local.map((command) => command.name).concat("new"));
    return [...local, ...commands.filter((command) => command.invocation || !localNames.has(command.name))];
  }, [antigravityLegacyNoRewind, commands, session.kind, t]);

  const completion = useMemo(
    () =>
      draft === dismissed
        ? null
        : buildSuggestions({ draft, caret, commands: completionCommands, configKeys, files, inlineSlash }),
    [draft, caret, completionCommands, configKeys, files, inlineSlash, dismissed],
  );
  // The suggestion Tab and Enter take. Arrow keys move it; a new list starts again from its first entry.
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const completionList = useRef<HTMLDivElement>(null);
  const completionPointer = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { setActiveSuggestion(0); }, [completion]);
  useEffect(() => {
    completionList.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [activeSuggestion, completion]);
  const chosenSuggestion = completion?.[Math.min(activeSuggestion, completion.length - 1)];

  const complete = (suggestion: Suggestion) => {
    const at = suggestion.caret ?? suggestion.insert.length;
    updateDraft(suggestion.insert);
    setCaret(at);
    placeCaret.current = at;
    focusInput();
  };

  // The chosen text reaches the composer on the next render; then move the caret.
  useEffect(() => {
    const at = placeCaret.current;
    if (at === null) return;
    placeCaret.current = null;
    selectInput(at);
  }, [draft, selectInput]);

  /** Follow the caret through arrow keys, clicks, and selections, which do not change the draft. */
  const syncCaret = (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    setCaret(el.selectionStart ?? el.value.length);
  };

  // Written out rather than taken from the shortcut registry: this combo belongs to the textarea, not to
  // a rebindable global action, so there is no binding to read.
  const interruptCombo = IS_MAC && !IS_PLAIN_BROWSER ? "\u2318\u21A9" : "Ctrl+Enter";
  const steerCombo = IS_MAC ? "\u2325\u21A9" : "Alt+Enter";
  /** What a keypress in the composer asks for: interrupt with the primary modifier, steer with Alt.
   *  With no turn running there is nothing to steer or interrupt, so the modifiers fall back to a
   *  normal send instead of an error. */
  const behaviorOf = (e: Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey">): SendBehavior =>
    !busy ? "queue" : e.metaKey || e.ctrlKey ? "interrupt" : e.altKey && supportsSteering(session.kind) ? "steer" : "queue";

  const composerKeyDown = (e: KeyboardEvent | React.KeyboardEvent) => {
    // Candidate navigation and confirmation belong to the input method, including WebKit’s trailing keydown.
    if (isImeComposing(e)) return;
    if (e.key === "Tab" && suggestedPrompt && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      updateDraft(suggestedPrompt);
      setCaret(suggestedPrompt.length);
      placeCaret.current = suggestedPrompt.length;
      return;
    }
    // macOS has no native Undo menu accelerator: explicitly invoke WebKit's textarea history.
    // CodeMirror handles these chords itself through its history keymap.
    if (IS_MAC && inputRef.current && !markdownRef.current &&
        e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "z" &&
        !clientCommandRunning) {
      e.preventDefault();
      e.stopPropagation();
      document.execCommand(e.shiftKey ? "redo" : "undo");
      return;
    }
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") &&
        !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // An open list takes the arrows; input history waits until it is closed.
      if (completion && chosenSuggestion) {
        e.preventDefault();
        e.stopPropagation();
        const at = completion.indexOf(chosenSuggestion);
        const step = e.key === "ArrowUp" ? -1 : 1;
        setActiveSuggestion((at + step + completion.length) % completion.length);
        return;
      }
      const input = inputRef.current;
      const { from, to } = inputSelection();
      // Let the browser move through explicit and visually wrapped lines before recalling history.
      const atBoundary = e.key === "ArrowUp"
        ? from === 0 : to === draft.length;
      if (from === to &&
          (atBoundary || (input ? composerFitsOnOneLine(input) : !!markdownRef.current && markdownRef.current.contentHeight <= markdownRef.current.defaultLineHeight + 1)) && recallInput(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    if (e.key === "Escape" && (completion || (wantsCatalogue && catalogueLoading))) {
      // Dismiss the list rather than letting Escape reach the pane, where it means something else.
      e.preventDefault();
      e.stopPropagation();
      setDismissed(draft);
      return;
    }
    if (e.key === "Tab" && chosenSuggestion) {
      e.preventDefault();
      complete(chosenSuggestion);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      // Exact client commands execute on the first Enter. Otherwise completion would add
      // its cosmetic trailing space and make `/clear` or `/rewind` need two submissions.
      if (attachments.length === 0 && /^\/(?:clear|new|rewind|compact|review|undo|redo|share|unshare)\s*$/.test(draft)) {
        send(behaviorOf(e));
      } else if (wantsCatalogue && catalogueLoading && draft !== dismissed) {
        return;
      } else if (chosenSuggestion) complete(chosenSuggestion);
      // Holding the modifier says "not later, now": the running turn is stopped and this
      // message goes first. Alt says "and also this": it joins the running turn. Plain
      // Enter queues, which is the safe default.
      else send(behaviorOf(e));
    }
  };

  const label = assistantLabel(session.kind);
  // The agent's own mark, drawn in the margin beside each of its answers.
  const kindIcon = useMemo(() => kindIconEl(session.kind, 12), [session.kind]);

  // The default names no model, so it carries the settings mark; every model row carries the agent's own
  // mark in its brand colour, the same mark the chip shows.
  const modelOptions = modelChipOptions(t, session.kind, catalogue, t("chat.followModelDefault", label));
  // The chip reads the selected model's own name, but a model set outside this menu — inherited from the
  // session's launch arguments, or reported by the agent — may not be in the list, so fall back to the id.
  const selected = catalogue.find((m) => m.id === model);
  const modelLabel = selected?.label ?? model ?? t("chat.followModelDefault", label);
  // Offering a level the selected model rejects would let someone set it and see it silently ignored, so
  // the list narrows to the ladder reported for that model.
  const allowed = levelsOf(
    selected
      ? selected.effortLevels
      : session.kind === "antigravity" && catalogue.length > 0
        ? [...new Set(catalogue.flatMap((m) => m.effortLevels))]
        : (EFFORTS as readonly string[]),
    session.kind,
  );
  const defaultEffort = isEffort(rememberedDefaultEffort) && allowed.includes(rememberedDefaultEffort)
    ? rememberedDefaultEffort : "";
  // The mark counts from the full ladder, not from the filtered list: a model that stops at high should
  // still show high at its stable place, not as the top of its own short scale. Auto gets an empty bar
  // because it names no level, and ultracode a full one because it runs at the top of the ladder.
  const effortLabel = (value: string) => effortChipLabel(t, value);

  const effortOptions: ChipOption<EffortChoice>[] = effortChipOptions(
    t,
    allowed,
    false,
    session.kind === "claude" || allowed.includes(THINKING_OFF) || allowed.includes(THINKING_NONE),
  );
  // The permission chip shows the mode that was chosen; whether that choice is already the running
  // mode is carried by the chip's mark and by the menu's row notes. Only Codex defers the change to
  // the next turn, so the two facts differ during that window and nothing else has to say so in words.
  const permissionValue = permissionState?.value;
  const permissionPending = permissionValue?.activation === "nextTurn" || permissionValue?.activation === "restart";
  const pendingMode = permissionPending ? permissionValue?.pending : null;
  const appliedMode = permissionValue?.running ? permissionValue?.current : null;
  const modeLabel = isMode(mode) ? t(modeLabelKeyFor(session.kind, mode)) : mode;
  const modeOptions: ChipOption<string>[] = (permissionCatalog?.catalog?.modes ?? []).map((value) => ({
    value,
    label: t(modeLabelKeyFor(session.kind, value)),
    // The effective row is noted only while it differs from the target being waited on; on its own,
    // "Applied" says nothing the chip has not already said.
    tag: pendingMode && value === pendingMode
      ? t(permissionValue?.activation === "restart" ? "permission.restart" : "chat.modeNextTurn")
      : pendingMode && appliedMode === value && appliedMode !== pendingMode
        ? t("permission.applied")
        : undefined,
  }));
  // Pi runs every tool without asking, so it exposes no permission control and nothing to report about
  // one. A caption for a setting this agent does not have reads as a fact about it that is not true.
  const hasPermissionControl = supportsPermissionToggle(session.kind);
  const collaborationModeOptions: ChipOption<CollaborationMode>[] = collaborationModes.map(
    (preset) => ({
      value: preset.mode,
      label: collaborationLabel(session.kind, preset, preset.mode, t),
      hint:
        session.kind === "codex" && (preset.mode === "default" || preset.mode === "plan")
          ? t(`chat.collaborationMode.${preset.mode}Hint` as "chat.collaborationMode.defaultHint")
          : preset.description,
    }),
  );
  const selectedCollaboration = collaborationModes.find((preset) => preset.mode === collaborationMode);

  // A send that failed because the agent executable is missing becomes an actionable notice rather than
  // a raw spawn error. Only the newest failure gets the notice so repeated sends do not stack cards, and
  // closing it keeps it closed until the next failure.
  const agentMissingItem = [...pendingSubmissions]
    .reverse()
    .find((item) => item.status === "failed" && isAgentNotInstalledError(item.error));
  const agentMissingKey =
    agentMissingItem?.id ?? (isAgentNotInstalledError(error) ? "session-error" : null);
  const showAgentNotice = agentMissing || agentOutdated || (agentMissingKey !== null && agentNoticeDismissed !== agentMissingKey);
  const isEmptyConversation = rows.length === 0 && pendingSubmissions.length === 0 && !hasMore && !hasNewer;
  /** An agent without a terminal interface installs from the notice itself; the send that found it missing
   *  then goes again, which starts the agent. */
  const afterInPlaceInstall = () => {
    setError(null);
    refreshReadiness();
    const item = agentMissingItem;
    if (!item || readOnly) return;
    void retrySubmission(session.id, item, !engineRunning ? startSubmissionAgent : undefined, () => translation.refresh(true))
      .then(receipt => finishSubmission(item, receipt));
  };

  const stopPreviousAndStart = async () => {
    await chatStopPrevious(session.id);
    await startSubmissionAgent();
  };

  const submissionFeedback = (id: string) => {
    const item = pendingSubmissions.find(value => value.id === id);
    if (!item) return null;
    return <div className="sv-submission-status" role="status">
      <span className={item.status === "translating" ? "translation-progress" : undefined}>{item.status === "translating" && <StatusDot status="working" size={6} />}{item.status === "translating" ? t("translation.translating") : item.status === "translationFailed" ? t("translation.failed") : item.status === "canceled" ? t("translation.canceled") : t(`chat.submission.${item.status}`)}</span>
      {item.translation && ["translating", "translationFailed", "canceled"].includes(item.status) && <TranslationTime timing={translation.value?.pending.find(value => value.id === id) ?? item} serverTime={translation.value?.serverTime} running={item.status === "translating"} compact />}
      {!readOnly && translation.settings?.config.enabled && item.status === "translating" && <button className="vlx-btn" onClick={() => void cancelSubmissionTranslation(session.id, item).catch(err => setError(translationError(err, t)))}>{t("translation.cancel")}</button>}
      {!readOnly && translation.settings?.config.enabled && (item.status === "translationFailed" || item.status === "canceled") && <>
        <button className="vlx-btn" disabled={!translation.value?.enabled} onClick={() => void retrySubmission(session.id, item, !engineRunning ? startSubmissionAgent : undefined, () => translation.refresh(true)).then(receipt => finishSubmission(item, receipt))}>{t("translation.retry")}</button>
        <button className="vlx-btn" onClick={() => void sendOriginalSubmission(session.id, item, !engineRunning ? startSubmissionAgent : undefined).then(receipt => finishSubmission(item, receipt)).catch(err => setError(translationError(err, t)))}>{t("translation.sendOriginal")}</button>
      </>}
      {!readOnly && (item.status === "failed" || item.status === "unknown") && <button className="vlx-btn" disabled={submissionReceipts !== true} onClick={() => void retrySubmission(session.id, item, item.status === "failed" && !engineRunning ? startSubmissionAgent : undefined, () => translation.refresh(true)).then(receipt => finishSubmission(item, receipt))}>
        {t(item.status === "unknown" ? "chat.submission.check" : "common.retry")}
      </button>}
      {!readOnly && !isShareSurface && !engineRunning && item.status === "failed" && isPreviousAgentError(item.error) && (
        <button className="vlx-btn" disabled={submissionReceipts !== true}
          onClick={() => void retrySubmission(session.id, item, stopPreviousAndStart, () => translation.refresh(true))
            .then(receipt => finishSubmission(item, receipt))}>
          {t("chat.submission.stopPreviousAndRetry")}
        </button>
      )}
      {item.error && item.status !== "canceled" && !isAgentNotInstalledError(item.error) && <ErrorRow message={item.translation ? translationError(item.error, t) : formatSubmissionError(item.error)} />}
    </div>;
  };

  // Every chip that exists for this session, in the toolbar's traditional order. The toolbar applies the
  // user's inline preference on top and never renders a chip the pane did not offer.
  const composerChips: ComposerChip[] = [];
  if (translation.settings?.config.enabled && translation.value?.enabled) composerChips.push({ id: "translation", node: <TranslationComposerControl /> });
  composerChips.push({ id: "model", node: (
    <ControlChip
      glyph={kindIconEl(session.kind, 15)}
      label={modelLabel}
      title={t("chat.modelTooltip")}
      value={model ?? ""}
      options={modelsFailed || catalogue.length === 0 ? [] : modelOptions}
      defaultValue={defaultModel || undefined}
      defaultLabel={t("chat.savedModelDefault")}
      footer={<>
        {(modelsLoading || modelsFailed || catalogue.length === 0) && <div className="sv-model-catalog-status">
          <div role="status">{t(modelsLoading ? "common.loading" : modelsFailed ? "chat.modelsLoadFailed" : "chat.modelsEmpty")}</div>
          {!modelsLoading && <button type="button" className="sv-model-catalog-refresh" onClick={retryModels}>{t("common.retry")}</button>}
        </div>}
        {session.kind === "claude" && extras.listModelsUnsupported && <div className="sv-model-cli-outdated" role="note">{t("chat.modelsCliOutdated")}</div>}
      </>}
      advancedFooter={session.kind === "claude" ? <ModelCatalogStatus onChanged={() => setCatalogueVersion(v => v + 1)} /> : undefined}
      onPick={pickModel}
      keepLabel={modelsFailed || catalogue.length === 0 ? undefined : t("chat.keepChoice")}
      onKeepCurrent={() => rememberPair(model ?? "", effort)}
      menuWidth={400}
      filterPlaceholder={t("chat.filterPlaceholder")}
    />
  ) });
  composerChips.push({ id: "effort", node: (
    <ControlChip
      glyph={<Icons.cpu size={16} />}
      label={effort ? effortLabel(effort) : t("chat.effortDefault")}
      title={t("chat.effortTooltip")}
      value={effort}
      options={effortOptions}
      defaultValue={defaultEffort}
      onPick={pickEffort}
      // A level belongs to a model, so the box says which one it would become the default for.
      keepLabel={selected ? t("chat.keepChoiceFor", selected.label) : t("chat.keepChoice")}
      onKeepCurrent={(value) => rememberPair(model ?? "", value)}
      menuWidth={320}
    />
  ) });
  if (session.kind !== "antigravity" && collaborationModeOptions.length > 0) composerChips.push({ id: "collaboration", node: (
    <ControlChip
      glyph={session.kind === "opencode" ? <Icons.bot size={16} /> : <Icons.compass size={16} />}
      label={collaborationLabel(session.kind, selectedCollaboration, collaborationMode, t)}
      title={t(session.kind === "opencode" ? "chat.agentTooltip" : "chat.collaborationModeTooltip")}
      value={collaborationMode}
      options={collaborationModeOptions}
      onPick={pickCollaborationMode}
      menuWidth={340}
    />
  ) });
  if (hasPermissionControl) composerChips.push({ id: "permission", node: (
    <div className="sv-permission-control">
      <ControlChip
        glyph={permissionPending
          ? <Icons.clock size={16} style={{ color: "var(--accent)" }} />
          : <Icons.lock size={16} />}
        label={modeLabel}
        title={permissionValue?.activation === "nextTurn"
          ? `${t("chat.modeTooltip")} · ${t("chat.modePendingHint", currentPermissionLabel(permissionValue), modeLabel)}`
          : permissionValue?.activation === "restart"
            ? `${t("chat.modeTooltip")} · ${t("permission.restart")}`
            : permissionValue?.activation === "applied"
              ? `${t("chat.modeTooltip")} · ${t("permission.applied")}`
              : t("chat.modeTooltip")}
        value={mode}
        options={modeOptions}
        disabled={!permissionCatalog?.catalog}
        defaultValue={defaultMode}
        onPick={(next, keep) => { if (isMode(next)) pickMode(next, keep); }}
        keepLabel={t("chat.keepChoice")}
        // Ticking the box on the mode already in use saves it as is; no second pick is needed.
        onKeepCurrent={(value) => {
          if (isMode(value)) void savePermissionDefault(session.kind, value).catch((err) => setError(String(err)));
        }}
        menuWidth={320}
      />
    </div>
  ) });
  if (fastModeOffered) composerChips.push({ id: "fastMode", node: (
    <FastModeChip enabled={extras.fastMode === true} onToggle={pickFastMode} />
  ) });
  if (serviceTierOptions.length > 1) composerChips.push({ id: "serviceTier", node: (
    <ControlChip
      glyph={<Icons.clock size={16} />}
      label={serviceTierOptions.find((o) => o.value === serviceTier)?.label ?? t("chat.serviceTier.default")}
      title={t("chat.serviceTierTooltip")}
      value={serviceTier || CODEX_STANDARD_TIER}
      options={serviceTierOptions}
      onPick={pickServiceTier}
      menuWidth={300}
    />
  ) });
  if (personalityOffered) composerChips.push({ id: "personality", node: (
    <ControlChip
      glyph={<Icons.bot size={16} />}
      label={
        personality
          ? t(`chat.personality.${personality}` as "chat.personality.none")
          : t("chat.personality.default")
      }
      title={t("chat.personalityTooltip")}
      value={personality}
      options={personalityOptions}
      onPick={pickPersonality}
      menuWidth={280}
    />
  ) });
  // A chip the user turned on is offered whenever it exists for this agent kind. Between turns the agent
  // process is away, so MCP and Tasks are disabled rather than dropped: a chip that comes and goes with
  // the process cannot be found by someone who just switched it on.
  if (session.kind === "claude" || session.kind === "codex") composerChips.push({ id: "mcp", node: (
    <McpChip sessionId={session.id} codex={session.kind === "codex"} disabled={!engineRunning} />
  ) });
  if (session.kind === "claude") composerChips.push({ id: "chrome", node: (
    <ControlChip
      glyph={<Icons.globe size={16} style={chrome ? { color: "var(--accent)" } : undefined} />}
      label={t("chat.chrome.label")}
      title={chrome ? t("chat.chrome.tooltipOn") : t("chat.chrome.tooltipOff")}
      value={chrome ? "on" : "off"}
      options={chromeOptions}
      defaultValue={chromeDefault ? "on" : "off"}
      defaultLabel={t("chat.savedModelDefault")}
      onPick={pickChrome}
      keepLabel={t("chat.keepChoice")}
      onKeepCurrent={(value) => useTermStore.getState().setChatChromeDefault(value === "on")}
      menuWidth={300}
    />
  ) });
  const backgroundTasks = extras.backgroundTasks ?? [];
  const supportsTasksChip =
    session.kind === "claude" ||
    session.kind === "opencode" ||
    session.kind === "deepseek" ||
    session.kind === "antigravity" ||
    session.kind === "grok";
  const tasksChip = supportsTasksChip ? (
    <TasksChip
      sessionId={session.id}
      tasks={backgroundTasks}
      busy={busy}
      disabled={!engineRunning}
      onStop={(taskId) => void chatStopTask(session.id, taskId).catch((err) => setError(String(err)))}
      onOpen={(task) => openTaskTab(session.id, task)}
      onBackgroundAll={session.kind === "antigravity" || session.kind === "grok" ? undefined : () => void chatBackgroundTasks(session.id).catch((err) => setError(String(err)))}
    />
  ) : null;
  if (tasksChip) composerChips.push({ id: "tasks", node: tasksChip });
  // DeepSeek's credentials belong to the conversation that uses them; the chip keeps the endpoint and
  // key one click away from the message box rather than in the app's Settings.
  if (session.kind === "deepseek") composerChips.push({ id: "deepseekApi", node: <DeepSeekApiChip /> });
  // The account menu disables itself while a sign-in is unresolved; the inline panel handles that flow.
  const authProvider = session.kind === "claude"
    ? "Claude"
    : session.kind === "codex"
      ? "Codex"
      : session.kind === "zcode"
        ? "ZCode"
        : session.kind === "antigravity"
          ? "Antigravity"
          : null;
  // A check at open finds a missing sign-in before any process exists to report it. A sign-in under way wins.
  const authState: ChatAuthState | undefined = signInMissing && !needsAttention(extras.auth)
    ? { status: session.kind === "zcode" ? "required" : "signedOut" }
    : extras.auth;
  if (authProvider) composerChips.push({ id: "account", node: (
    <AgentAccountMenu provider={authProvider} sessionId={session.id} state={authState} busy={turnStartedAt !== undefined} />
  ) });
  if (session.kind === "codex") composerChips.push({ id: "codexCredits", node: <CodexResetCredits /> });
  if (!mobile) composerChips.push({ id: "markdown", node: (
    <button type="button" className="sv-chip sv-markdown-button"
      aria-label={t("chat.composerMarkdown")} title={t("chat.composerMarkdown")}
      aria-pressed={markdownMode} onClick={toggleMarkdownMode}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
        <path d={siMarkdown.path} />
      </svg>
    </button>
  ) });

  // What is typed decides the button, not what the agent is doing: with text in the box the action is
  // always "send" — queued while a turn runs — and only an empty box during a turn turns it into the
  // stop button. Mobile keeps it beside the input, outside the collapsible options.
  const sendButton = busy && !clientCommandRunning && !draft.trim() && attachments.length === 0 ? (
    <button
      className="sv-send sv-stop"
      onClick={stop}
      title={t("chat.interruptTooltip")}
    >
      <span className="sv-stop-square" />
    </button>
  ) : (
    <button
      className="sv-send"
      disabled={agentUnavailable || sending || clientCommandRunning || syncState !== "ready" || (!draft.trim() && attachments.length === 0)}
      onPointerDown={mobile ? (event) => event.preventDefault() : undefined}
      onClick={() => send()}
      title={
        busy
          ? `${t("chat.queueTooltip", interruptCombo)}${supportsSteering(session.kind) ? ` · ${t("chat.steerTooltip", steerCombo)}` : ""}`
          : t("session.send")
      }
    >
      <Icons.arrowRight size={mobile ? 20 : 14} />
    </button>
  );

  return (
    <PopoverHiddenBoundary hidden={hidden}><TranslationProvider state={translation}><SessionLinkDirectory.Provider value={cwd}><MessageQuoteContext.Provider value={readOnly ? null : quoteSelection}>
    <div
      className="term-mount"
      ref={attachChatInputGuard}
      onContextMenu={paneFieldMenu.onContextMenu}
      onMouseDown={() => {
        if (paneId) onActivate(paneId, session.id);
      }}
      // Escape stops the running turn, the way it does in the agent's own terminal interface. The two
      // places that give Escape a local meaning — the completion list and a queued message being
      // rewritten — stop the event before it reaches here. An open control menu is the one thing this
      // cannot see from a React handler, because the menu closes itself on a document listener that runs
      // after this one, so look for its rows: while a menu is open, Escape belongs to the menu.
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !busy) return;
        if ([...e.currentTarget.querySelectorAll("[role=option], .sv-popover")].some(menu => !menu.closest("[hidden]"))) return;
        e.preventDefault();
        stop();
      }}
      style={{
        position: "absolute",
        ...area,
        display: hidden ? "none" : "block",
        padding: paneStyle === "card" ? "calc(var(--pane-gap) / 2)" : 0,
      }}
    >
      {composerMenu.textFieldMenu}
      {paneFieldMenu.textFieldMenu}
      <div
        className={"pane" + (focused ? " focus" : "")}
        style={{ width: "100%", height: "100%", contain: "layout" }}
      >
        <div className="pane-head">
          <span style={{ color: "var(--text-secondary)", display: "grid", flex: "none" }}>
            {kindIconEl(session.kind, 13)}
          </span>
          <span className="pt">{session.name}</span>
          {!mobile && <AgentVersionBadge session={session} hidden={hidden} />}
          <span className="pane-tools">
            <button title={t("term.searchMenu")} onClick={() => useTermStore.getState().openSearch()}>
              <Icons.search size={16} />
            </button>
            <button
              title={t(allTurnsCollapsed ? "chat.turnFold.showAll" : "chat.turnFold.hideAll")}
              aria-label={t(allTurnsCollapsed ? "chat.turnFold.showAll" : "chat.turnFold.hideAll")}
              aria-pressed={allTurnsCollapsed}
              disabled={folded.turns.length === 0}
              onClick={toggleAllTurns}
            >
              {allTurnsCollapsed ? <Icons.expand size={16} /> : <Icons.collapse size={16} />}
            </button>
            {/* The same control the terminal view carries, in the same place, pointing the other way. An agent
                without a terminal interface has no other view to point to. */}
            {hasTerminalInterface(session.kind) && <ConversationViewHint enabled={!readOnly && !mobile && !isShareSurface && focused && !hidden} onSwitch={() => switchTo("tui")} />}
            <PaneFontButton mode="chat" />
            <button title={labelWithCombo(t("term.splitRight"), "splitRight", shortcutOverrides)} onClick={() => paneId && onSplit(paneId, session.id, "horizontal")}>
              <Icons.splitV size={16} />
            </button>
            <button title={labelWithCombo(t("term.splitDown"), "splitDown", shortcutOverrides)} onClick={() => paneId && onSplit(paneId, session.id, "vertical")}>
              <Icons.splitH size={16} />
            </button>
            <button
              title={t("term.closePane")}
              disabled={!multi}
              onClick={() => multi && paneId && onClose(paneId, session.id)}
            >
              <Icons.close size={16} />
            </button>
          </span>
        </div>

        <ArtifactHostContext.Provider value={artifactHost}>
        <div ref={dockRowRef} style={{ display: "flex", flex: 1, minHeight: 0, minWidth: 0 }}>
        <div ref={paneRef} className={"sv" + (shortPane && !mobile ? " sv-short" : "")} style={{ position: "relative", flex: 1, minHeight: 0, minWidth: 0 }}>
          {searchOpen && focused && !hidden && (protocolVersion === 2
            ? <HistorySearch key={session.id} sessionId={session.id} scrollRef={scrollRef} onLocate={locateHistorySearch} onClose={closeSearch} />
            : <ChatSearch key={session.id} entries={turnEntries} scrollRef={scrollRef} onLocate={locateSearch} onClose={closeSearch}
              onQueryChange={setHistorySearchQuery} loadingHistory={Boolean(historySearchQuery && hasMore && !historyError)} historyError={historyError} onRetryHistory={() => void loadHistory()} />)}
          <div className="sv-scroll-wrap">
            <div
              className="sv-scroll"
              ref={scrollRef}
              onWheel={railJump.cancel}
              onTouchStart={railJump.cancel}
              onPointerDown={railJump.cancel}
              onKeyDown={event => { if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) railJump.cancel(); }}
              onScroll={(e) => {
                const el = e.currentTarget;
                // An event that arrives after the pane was hidden reads a scroller with no layout: offset,
                // height and viewport are all 0, which would look like a reader at the end.
                if (el.clientHeight === 0) return;
                const programmatic = programmaticScroll.current;
                programmaticScroll.current = false;
                const prevTop = readerTop.current;
                readerTop.current = el.scrollTop;
                // Browser anchoring and viewport resizing also emit scroll events. A layout
                // change must not turn off following before the resize observer catches up.
                const geometry = scrollGeometry.current;
                if (pinnedRef.current && (geometry.height !== el.scrollHeight || geometry.viewport !== el.clientHeight)) {
                  setProgrammaticScrollTop(el, el.scrollHeight);
                  scrollGeometry.current = { height: el.scrollHeight, viewport: el.clientHeight };
                  return;
                }
                const below = el.scrollHeight - el.scrollTop - el.clientHeight;
                const scrollable = el.scrollHeight > el.clientHeight + 1;
                if (!programmatic && scrollable) {
                  if (el.scrollTop < 80 && el.scrollTop <= prevTop && !historyError) {
                    void loadHistory(undefined, { unpin: true, ensureVisibleGrowth: true });
                  }
                  if (below < 80 && el.scrollTop >= prevTop && hasNewer && !historyError) {
                    void loadNewerHistory({ ensureVisibleGrowth: true });
                  }
                }
                const pinned = !hasNewer && below <= PIN_SLACK;
                pinnedRef.current = pinned;
                setAway((prev) => (prev === !pinned ? prev : !pinned));
              }}
            >
              {syncState !== "ready" && (
                <ConversationSyncStatus
                  state={syncState}
                  phase={syncPhase}
                  elapsedSec={syncElapsedSec}
                  retryInSec={syncRetryInSec}
                  onRetry={() => void refreshRef.current()}
                />
              )}
              {hasMore && <div className="sv-history" aria-busy={historyLoading}>
                {protocolVersion === 2 ? <a className="sv-history-more" href={historyPageURL(session.id, "before", rows[0]?.id)} aria-disabled={historyLoading || syncState !== "ready"} onClick={event => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();if (historyLoading || syncState !== "ready") return;
                  const url = event.currentTarget.href;
                  void loadHistory(undefined, { unpin: true, ensureVisibleGrowth: true }).then(page => {if (page?.protocolVersion === 2) window.history.pushState(null, "", url);});
                }}>
                  {t(historyLoading ? "common.loading" : historyError ? "common.retry" : "chat.sync.history")}
                </a> : <button className="sv-history-more" disabled={historyLoading || syncState !== "ready"} onClick={() => void loadHistory(undefined, { unpin: true, ensureVisibleGrowth: true })}>
                  {t(historyLoading ? "common.loading" : historyError ? "common.retry" : "chat.sync.history")}
                </button>}
                {historyError && <div className="sv-history-error" role="alert">{formatSubmissionError(historyError)}</div>}
              </div>}
              {historyCoverage === "partial" && (
                <HistoryIndexingProgress
                  indexedBytes={historyProgress?.indexedBytes}
                  sourceBytes={historyProgress?.sourceBytes}
                  knownRows={historyProgress?.knownRows}
                />
              )}
              {historyError && !hasMore && <div className="sv-sync-state" role="alert">{formatSubmissionError(historyError)}</div>}
              {/* An empty conversation is what a new session opens on, so it gets the middle of the view:
                  the agent's own mark, drawn large enough to say which agent this is, and one line. */}
              {syncState === "ready" && historyCoverage !== "partial" && historyCoverage !== "error" && rows.length === 0 && pendingSubmissions.length === 0 && !busy && (
                <div className="sv-blank">
                  <span className="sv-blank-icon">{kindIconEl(session.kind, 40)}</span>
                  <div className="sv-blank-line">{t("chat.empty")}</div>
                </div>
              )}
              {/* The older part of a long conversation. Only the rows near the viewport are drawn; the
                  container is as tall as all of them would be, so the scrollbar tells the truth. */}
              {virtualRows.length > 0 && (
                <div className="sv-virtual" style={{ height: virtualizer.getTotalSize() }}>
                  {virtualizer.getVirtualItems().map((item) => {
                    const entry = virtualRows[item.index];
                    if (!entry) return null;
                    return (
                      <div
                        key={item.key}
                        className={"sv-item sv-item-virtual" + (searchOpen && focused && searchTarget === entry.id ? " sv-search-match" : "")}
                        data-search-id={entry.id}
                        data-message-id={entry.id}
                        data-index={item.index}
                        ref={virtualizer.measureElement}
                        style={{ transform: `translateY(${item.start}px)` }}
                      >
                        <Entry
                          entry={entry}
                          hideMemoryCitation={session.kind === "codex"}
                          label={label}
                          icon={kindIcon}
                          cwd={cwd}
                          openRuns={openRuns}
                          onToggleRun={toggleRun}
                          onToggleFold={toggleTurn}
                          onRewind={!readOnly && rows.some(row => row.id === entry.id) ? askRewind : undefined}
                          rewindDisabledReason={entryRewindReason(entry.id)}
                          rewindScopes={rewindScopes}
                          rewindGuide={!readOnly && rows.some(row => row.id === entry.id) ? rewindGuide : undefined}
                          rewindRequest={rewindRequest}
                          onRewindRequestHandled={finishRewindRequest}
                          onCancelShell={readOnly ? undefined : cancelShell}
                          feedback={submissionFeedback(entry.id)}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
              {mountedRows.map((entry) => (
                <div key={entry.id} data-search-id={entry.id} data-message-id={entry.id} className={"sv-item" + (searchOpen && focused && searchTarget === entry.id ? " sv-search-match" : "")}>
                  <Entry
                    entry={entry}
                    hideMemoryCitation={session.kind === "codex"}
                    label={label}
                    icon={kindIcon}
                    cwd={cwd}
                    openRuns={openRuns}
                    onToggleRun={toggleRun}
                    onToggleFold={toggleTurn}
                    onRewind={!readOnly && rows.some(row => row.id === entry.id) ? askRewind : undefined}
                    rewindDisabledReason={entryRewindReason(entry.id)}
                    rewindScopes={rewindScopes}
                    rewindGuide={!readOnly && rows.some(row => row.id === entry.id) ? rewindGuide : undefined}
                    rewindRequest={rewindRequest}
                    onRewindRequestHandled={finishRewindRequest}
                    onCancelShell={readOnly ? undefined : cancelShell}
                    feedback={submissionFeedback(entry.id)}
                  />
                </div>
              ))}
              {hasNewer && <div className="sv-history" aria-busy={historyLoading}>
                <a className="sv-history-more" href={historyPageURL(session.id, "after", rows.at(-1)?.id)} aria-disabled={historyLoading || syncState !== "ready"} onClick={event => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();if (historyLoading || syncState !== "ready") return;
                  const url = event.currentTarget.href;
                  void loadNewerHistory({ ensureVisibleGrowth: true }).then(page => {if (page) window.history.pushState(null, "", url);});
                }}>
                  {t(historyLoading ? "common.loading" : "chat.history.newer")}
                </a>
              </div>}
              {turnStartedAt !== undefined && <WorkingRow startedAt={turnStartedAt} />}
              {extras.apiRetry && <RetryLine retry={extras.apiRetry} />}
              {/* Empty conversations show a centered Install Hero while keeping the disabled composer
                  anchored below; conversations with history stay compact inline in the message column. */}
              {showAgentNotice && !readOnly && (
                isEmptyConversation ? (
                  <div className="sv-agent-hero-wrap">
                    <AgentMissingNotice
                      key={agentMissingKey ?? (agentOutdated ? "outdated" : "not-installed")}
                      session={session}
                      variant="hero"
                      outdated={agentOutdated}
                      installedVersion={readiness?.installedVersion ?? null}
                      minimumVersion={readiness?.minimumVersion ?? null}
                      onOpenTerminal={hasTerminalInterface(session.kind) ? installAgent : undefined}
                      onInstalled={afterInPlaceInstall}
                      onDismiss={agentMissing || agentOutdated ? undefined : () => setAgentNoticeDismissed(agentMissingKey)}
                    />
                  </div>
                ) : (
                  <div className="sv-item">
                    <AgentMissingNotice
                      key={agentMissingKey ?? (agentOutdated ? "outdated" : "not-installed")}
                      session={session}
                      variant="strip"
                      outdated={agentOutdated}
                      installedVersion={readiness?.installedVersion ?? null}
                      minimumVersion={readiness?.minimumVersion ?? null}
                      onOpenTerminal={hasTerminalInterface(session.kind) ? installAgent : undefined}
                      onInstalled={afterInPlaceInstall}
                      onDismiss={agentMissing || agentOutdated ? undefined : () => setAgentNoticeDismissed(agentMissingKey)}
                    />
                  </div>
                )
              )}
              {/* Wrapped like every other row: a bare child of the scroller would lose the centered column,
                  because the row's own left indent replaces the auto margins that center it. */}
              {error && !isAgentNotInstalledError(error) && <div className="sv-item"><ErrorRow message={error} /></div>}
              {catalogueError && <div className="sv-item"><ErrorRow message={catalogueError} /></div>}
              {authProvider && !readOnly && <AgentAuth provider={authProvider} sessionId={session.id} state={authState} busy={turnStartedAt !== undefined} />}
              {!authProvider && signInMissing && !readOnly && <div className="sv-item"><ErrorRow message={mapBackendError(`agent_sign_in_required:${session.kind}`)} /></div>}
            </div>
            <UserMessageRail key={session.id} items={railItems} order={messageOrder} scrollRef={scrollRef} enabled={syncState === "ready" && !hidden && !(searchOpen && focused)}
              pendingId={railJump.pendingId} error={railJump.error} onCancel={railJump.cancel} onSelect={id => {
                pinnedRef.current = false;
                setAway(true);
                closeSearch();
                railJump.select(id);
              }} />
            {away && (
              <button className="sv-to-end" onClick={toEnd} title={t("chat.backToEnd")}>
                <Icons.chevD size={16} />
              </button>
            )}
          </div>

          {/* Both notices stand between the conversation and the composer, on the same centred column as
              both, the way the permission lane does. */}
          {((autoContinue && !readOnly) || notice) && (
            <div className="sv-notices">
              {autoContinue && !readOnly && (
                <AutoContinueBar
                  waiting={autoContinue}
                  onCancel={() => void chatAutoContinueCancel(session.id).then(() => setAutoContinue(null), (err) => setError(String(err)))}
                />
              )}
              {notice && (
                <NotificationBar text={notice.text} priority={notice.priority} onClose={() => setNotice(null)} />
              )}
            </div>
          )}
          {!readOnly && (permissions.length > 0 || delegatedPermissions.length > 0) && (
            <div className="sv-permissions">
              {permissions.map((request) => (
                <PermissionCard key={request.id} request={request} cwd={cwd} onAnswer={answer} />
              ))}
              {delegatedPermissions.map((item) => (
                <DelegatedPermissionCard
                  key={`${item.sessionId}:${item.request.id}`}
                  item={item}
                  onOpenSession={(sid) => openRelatedSession(sid)}
                  onAnswer={(req, reply) => answerDelegated(item, req, reply)}
                />
              ))}
            </div>
          )}
          {/* App actions the agent asked for with vapp wait here for the user, like permission requests. */}
          {!hidden && !readOnly && !isShareSurface && <AssistRequests sessionId={session.id} className="sv-permissions" />}

          {pendingRewind ? (
            <div className="sv-rewind-confirm-wrap">
              <div className="sv-rewind-confirm">
                <div className="sv-rewind-confirm-head">
                  <Icons.restart size={15} />
                  <strong>
                    {t(`chat.rewind.confirm.${pendingRewind.scope}` as "chat.rewind.confirm.conversation")}
                  </strong>
                </div>
                {rewindTarget?.kind === "user" ? <blockquote className="sv-rewind-target">
                  {rewindTarget.at ? <time>{new Date(rewindTarget.at).toLocaleString()}</time> : null}
                  <div>{rewindTarget.text}</div>
                  {rewindTarget.images?.map((image, index) => <ChatImageView key={index} image={image} className="sv-msg-image" alt="" />)}
                </blockquote> : null}
                {pendingRewind.replacement !== undefined ? <>
                  <p>{t("chat.rewind.editWarning")}</p>
                  <strong>{t("chat.rewind.editSend")}</strong>
                  <blockquote className="sv-rewind-target">
                    <div>{pendingRewind.replacement.text}</div>
                    {pendingRewind.replacement.images.length > 0 ? <div className="sv-msg-images">
                      {pendingRewind.replacement.images.map((image, index) => <ChatImageView key={index} image={image} className="sv-msg-image" alt="" />)}
                    </div> : null}
                  </blockquote>
                </> : null}
                <div className="sv-rewind-confirm-detail">
                  {pendingRewind.loading
                    ? t("chat.rewind.previewing")
                    : pendingRewind.preview?.canRewind === false
                      ? pendingRewind.preview.error || t("chat.rewind.unavailable")
                      : latestOnly && pendingRewind.scope !== "files" && pendingRewind.replacement === undefined
                        ? t("chat.rewind.appliesOnSend")
                      : pendingRewind.scope === "conversation" || !pendingRewind.preview?.filesChanged
                        ? t("chat.rewind.warning")
                        : t(
                            "chat.rewind.fileSummary",
                            pendingRewind.preview.filesChanged.length,
                            pendingRewind.preview.insertions ?? 0,
                            pendingRewind.preview.deletions ?? 0,
                          )}
                </div>
                {pendingRewind.preview?.filesChanged?.length ? (
                  <pre className="sv-rewind-files">{pendingRewind.preview.filesChanged.join("\n")}</pre>
                ) : null}
                <div className="sv-rewind-actions">
                  <button className="sv-deny" disabled={rewinding} onClick={() => setPendingRewind(null)}>
                    {t("chat.rewind.cancel")}
                  </button>
                  <button
                    className="sv-rewind-apply"
                    disabled={pendingRewind.loading || !canRewind || pendingRewind.preview?.canRewind === false}
                    onClick={doRewind}
                  >
                    {rewinding ? t("chat.rewind.applying") : t(pendingRewind.replacement !== undefined ? "chat.rewind.editConfirm" : "chat.rewind.apply")}
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {rewindGuideOpen && !readOnly && session.kind === "antigravity" ? (
            <div className="sv-rewind-confirm-wrap">
              <div className="sv-rewind-guide-card sv-popover" role="region" aria-label={t("chat.antigravity.rewindTitle")}>
                <div className="sv-rewind-confirm-head">
                  <Icons.restart size={15} />
                  <strong>{t("chat.antigravity.rewindTitle")}</strong>
                </div>
                <div className="sv-rewind-confirm-detail">
                  {t("chat.antigravity.rewindGuide")}
                </div>
                <div className="sv-rewind-actions">
                  <button type="button" className="sv-deny" onClick={() => setRewindGuideOpen(false)}>
                    {t("common.close")}
                  </button>
                  {canSwitchToTerminal ? (
                    <button
                      type="button"
                      className="sv-allow sv-rewind-guide-btn"
                      onClick={() => {
                        setRewindGuideOpen(false);
                        switchToTerminal();
                      }}
                    >
                      <Icons.terminal size={15} />
                      <span>{t("chat.antigravity.switchToTerminal")}</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}

          {/* The whole composer is the drop target, not just the text box: aiming at a one-line input to
              attach a picture is a needlessly small target. */}
          {!readOnly && isOrchestratedExecutor && !executorInputUnlocked ? (
            <div
              className="sv-executor-lock-bar"
              role="region"
              aria-label={t("chat.orchestratedExecutorNotice")}
            >
              <div className="sv-executor-lock-inner">
                <div className="sv-executor-lock-text">
                  <Icons.planExecute size={15} />
                  <span>{t("chat.orchestratedExecutorNotice")}</span>
                </div>
                <div className="sv-executor-lock-actions">
                  {engineRunning && backgroundTasks.length > 0 && tasksChip}
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => setExecutorInputUnlocked(true)}
                  >
                    {t("chat.unlockExecutorInput")}
                  </button>
                  {resolvedPlannerId && (
                    <button
                      type="button"
                      className="vlx-btn vlx-btn-primary"
                      onClick={() => openRelatedSession(resolvedPlannerId)}
                    >
                      {t("chat.goToPlanningSession")}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : !readOnly && <div
            className={`sv-composer${composerDropOver ? " drop-target" : ""}`}
            ref={composerOptions.ref}
            data-options-expanded={mobile ? composerOptions.expanded : undefined}
            data-has-draft={draft.length > 0 ? "true" : undefined}
            onDragOver={(e) => {
              if (clientCommandRunning) return;
              const internal = hasDraggedFiles(e.dataTransfer);
              const external = Boolean(e.dataTransfer?.types?.includes("Files"));
              if (!internal && !external) return;
              e.preventDefault();
              if (internal) e.dataTransfer.dropEffect = "copy";
              setComposerDropOver(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setComposerDropOver(false);
            }}
            onDrop={(e) => {
              setComposerDropOver(false);
              if (clientCommandRunning) return;
              const entries = e.dataTransfer ? draggedFileEntries(e.dataTransfer) : [];
              if (entries.length) {
                e.preventDefault();
                insertDroppedMentions(entries, e.altKey);
                return;
              }
              if (!e.dataTransfer?.files?.length) return;
              e.preventDefault();
              onComposerDrop(e.dataTransfer);
            }}
          >
            {isOrchestratedExecutor && executorInputUnlocked && (
              <div className="sv-executor-unlock-banner">
                <span>{t("chat.orchestratedExecutorUnlockedHint")}</span>
                <div className="sv-executor-lock-actions">
                  <button
                    type="button"
                    className="vlx-btn"
                    onClick={() => setExecutorInputUnlocked(false)}
                  >
                    {t("chat.lockExecutorInput")}
                  </button>
                  {resolvedPlannerId && (
                    <button
                      type="button"
                      className="vlx-btn vlx-btn-primary"
                      onClick={() => openRelatedSession(resolvedPlannerId)}
                    >
                      {t("chat.backToPlanningSession")}
                    </button>
                  )}
                </div>
              </div>
            )}
            {(completion || (wantsCatalogue && catalogueLoading && draft !== dismissed)) && (
              <div className="sv-complete" ref={completionList} role="listbox">
                {wantsCatalogue && catalogueLoading && draft !== dismissed && <div className="sv-complete-item" role="status">{t("common.loading")}</div>}
                {completion?.map((c) => (
                  <button key={c.id} role="option" aria-selected={c === chosenSuggestion}
                    className={`sv-complete-item${c === chosenSuggestion ? " on" : ""}`}
                    onMouseMove={(e) => {
                      // Scrolling the highlight into view moves rows under a resting pointer; only a real move counts.
                      const last = completionPointer.current;
                      completionPointer.current = { x: e.clientX, y: e.clientY };
                      if (last && last.x === e.clientX && last.y === e.clientY) return;
                      setActiveSuggestion(completion.indexOf(c));
                    }}
                    onClick={() => complete(c)}>
                    <span className="sv-complete-name">{c.label}</span>
                    {c.hint ? <span className="sv-complete-hint">{c.hint}</span> : null}
                    {c.desc ? <span className="sv-complete-desc">{c.desc}</span> : null}
                  </button>
                ))}
              </div>
            )}
            {queue.length > 0 && (
              <div className="sv-queue">
                <div className="sv-queue-header">
                  <span>{t("chat.queue.pending")}</span>
                  <span className="sv-queue-count">({queue.length})</span>
                </div>
                <div className="sv-queue-list" role="region" aria-label={t("chat.queue.pending")} tabIndex={0}>
                  {queue.map((item) => (
                    <div key={item.id} className="sv-queue-item">
                      <div className="sv-queue-content">
                        {item.origin && <MessageSender origin={item.origin} />}
                        <div className="sv-queue-message">
                          {editing?.id === item.id && item.shellCommand === undefined ? (
                            <textarea
                              className="sv-queue-edit"
                              autoFocus
                              rows={1}
                              value={editing.text}
                              onChange={(e) => setEditing({ id: item.id, text: e.target.value })}
                              onBlur={commitEdit}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                                  e.preventDefault();
                                  commitEdit();
                                }
                                if (e.key === "Escape") {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setEditing(null);
                                }
                              }}
                            />
                          ) : (
                            // A shell command waiting for the turn to end is shown as what was typed, not as
                            // the tagged context message it carries; the text itself is not for editing.
                            <QueuedMessageText
                              text={queuedShellCommand(item) ?? item.text}
                              origin={item.origin}
                              disabled={steeringQueue || readingQueued!==null || queuedShellCommand(item) !== null}
                              onEdit={() => void editQueued(item)}
                              loadPart={item.textDeferred ? async (sequence,signal)=>{
                                signal.throwIfAborted();const piece=await chatQueueRead(session.id,item,sequence);signal.throwIfAborted();return piece;
                              }:undefined}
                            />
                          )}
                        </div>
                      </div>
                      {item.images && item.images.length > 0 && (
                        <span className="sv-queue-images">
                          {item.images.map((image, i) => (
                            <ChatImageView
                              key={"attachmentId" in image ? image.attachmentId : i}
                              image={image}
                              className="sv-queue-thumb"
                              alt=""
                            />
                          ))}
                        </span>
                      )}
                      {supportsSteering(session.kind) && <button
                        className="sv-queue-steer"
                        disabled={!busy || stopping.current || steeringQueue || editing !== null}
                        onClick={() => void steerQueued(item.id)}
                      >
                        {t("chat.steer")}
                      </button>}
                      <button
                        className="sv-queue-drop"
                        disabled={steeringQueue}
                        title={t("chat.queue.remove")}
                        aria-label={t("chat.queue.remove")}
                        onClick={() => removeQueued(item.id)}
                      >
                        <Icons.close size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {attachNote && <div className="sv-attach-note">{attachNote}</div>}
            {(attachments.length > 0 || attachingCount > 0) && (
              <div className="sv-attach" aria-busy={attachingCount > 0 || undefined}>
                {attachments.map((image) => (
                  <div key={image.id} className="sv-attach-item" title={image.name}>
                    <ChatImageView image={image} className="sv-attach-thumb" alt={image.name} />
                    <button
                      className="sv-attach-drop"
                      disabled={sending}
                      title={t("chat.attach.remove")}
                      onClick={() => dropAttachment(image.id)}
                    >
                      <Icons.close size={12} />
                    </button>
                  </div>
                ))}
                {attachingCount > 0 && Array.from({ length: Math.min(attachingCount, MAX_IMAGES) }, (_, i) => (
                  <div
                    key={`pending-${i}`}
                    className="sv-attach-pending"
                    role="status"
                    aria-label={t("common.loading")}
                  />
                ))}
              </div>
            )}
            <div className="sv-box">
              {/* The top edge resizes the text box; a double-click returns it to the default height. */}
              {!mobile && <div
                className="sv-box-resize"
                title={t("splitter.dragToResize")}
                onMouseDown={(e) => startComposerResize(e, markdownRef.current?.dom.parentElement ?? inputRef.current, composerInset)}
                onDoubleClick={() => setComposerHeight(null)}
              />}
              {markdownMode ? <MarkdownComposer
                editorRef={markdownRef}
                label={t("chat.composerMarkdown")}
                value={draft}
                caret={caret}
                disabled={clientCommandRunning}
                style={composerStyle}
                placeholderText={composerPlaceholder}
                title={suggestionTitle}
                onChange={(text, at) => { updateDraft(text); setCaret(at); }}
                onCaret={setCaret}
                onKeyDown={composerKeyDown}
                onPaste={onPaste}
                onContextMenu={composerMenu.onContextMenu}
              /> : <textarea
                ref={inputRef}
                onPaste={onPaste}
                onContextMenu={composerMenu.onContextMenu}
                disabled={clientCommandRunning}
                value={draft}
                rows={1}
                style={composerStyle}
                placeholder={composerPlaceholder}
                title={suggestionTitle}
                data-natural-text={mobile ? "true" : undefined}
                autoCorrect={mobile ? "on" : undefined}
                autoCapitalize={mobile ? "sentences" : undefined}
                spellCheck={mobile ? true : undefined}
                onChange={(e) => {
                  updateDraft(e.target.value);
                  setCaret(e.target.selectionStart ?? e.target.value.length);
                }}
                onKeyUp={syncCaret}
                onClick={syncCaret}
                onSelect={syncCaret}
                onKeyDown={composerKeyDown}
              />}
              {mobile && <div className="sv-quick-actions">
                <button
                  type="button"
                  className="sv-options-toggle sv-attach-btn"
                  disabled={clientCommandRunning || sending}
                  aria-label={t("mobile.attachMedia")}
                  title={t("mobile.attachMedia")}
                  onClick={() => mobileAttachRef.current?.click()}
                >
                  <Icons.image size={18} />
                </button>
                <input
                  ref={mobileAttachRef}
                  type="file"
                  accept={composerAcceptsImages ? "image/*,*/*" : "*/*"}
                  multiple
                  hidden
                  onChange={(e) => {
                    onMobileFilesSelected(e.target.files);
                    e.target.value = "";
                  }}
                />
                <ComposerOptionsButton expanded={composerOptions.expanded} onToggle={composerOptions.toggle} />
                {sendButton}
              </div>}
              {/* Model, effort, collaboration style, and permission mode sit under the input, where they belong to the message
                  about to be sent rather than to the pane. */}
              {syncInterrupted && syncState !== "ready" && (
                <div className="sv-sync-notice" role="status" aria-live="polite">
                  <span>{t(syncState === "loading" ? "chat.sync.loading" : "chat.sync.failed")}</span>
                  {syncState === "failed" && <button className="vlx-btn" onClick={() => void refreshRef.current()}>{t("common.retry")}</button>}
                </div>
              )}
              {composerFeedback && (
                <div className={"sv-action-feedback" + (feedbackHasRoom ? "" : " sv-action-feedback-float")} role="status" aria-live="polite">
                  {actionFeedback && <span>{actionFeedback}</span>}
                  {composerHint && <span>{t("chat.interruptTooltip")}{supportsSteering(session.kind) && <> · {t("chat.steerTooltip", steerCombo)}</>}</span>}
                </div>
              )}
              <ComposerToolbar mobile={mobile} chips={composerChips} inline={["translation", ...composerInlineChips, "deepseekApi"]}
                actions={<>
                  <UsageMeter extras={extras} />
                  {busy && supportsSteering(session.kind) && (
                    <button
                      className="sv-steer"
                      disabled={sending || clientCommandRunning || syncState !== "ready" || (!draft.trim() && attachments.length === 0)}
                      onClick={() => send("steer")}
                      title={t("chat.steerTooltip", steerCombo)}
                    >
                      {t("chat.steer")}
                    </button>
                  )}
                  {!mobile && sendButton}
                </>}
                status={hasPermissionControl ? <>
                  {permissionCatalog?.error && <span role="alert">{permissionCatalog.error}</span>}
                  {/* A next-turn choice is carried by the chip's mark and the menu row notes; the states
                      that need a word of their own, like a restart, stay in this line. */}
                  {permissionValue?.activation !== "nextTurn" && (
                    <PermissionStateDetails state={permissionState?.value} error={permissionState?.error} />
                  )}
                </> : null}
              />
            </div>
          </div>}
        </div>
        {dockPath && artifactHost.openBeside && (
          <>
            <Splitter
              onDragStart={() => { liveDockWidth.current = clampDockWidth(dockWidth); }}
              onDrag={(dx) => previewDockWidth(clampDockWidth(liveDockWidth.current - dx))}
              onDragEnd={() => {
                const width = liveDockWidth.current;
                setDockWidth(width);
                try { localStorage.setItem(DOCK_WIDTH_KEY, String(width)); } catch { /* Keep it for this session. */ }
              }}
            />
            {isArtifactPath(dockPath)
              ? <ArtifactDock path={dockPath} onClose={() => setDockPath(null)} style={{ width: "var(--dock-w)", maxWidth: "70%" }} />
              : <DockDocView key={dockPath} path={dockPath} reloadKey={dockOpenCount} onClose={() => setDockPath(null)}
                  style={{ width: "var(--dock-w)", maxWidth: "70%" }} />}
          </>
        )}
        </div>
        </ArtifactHostContext.Provider>
      </div>
      {engineConfirm}
      {permissionRestart.dialog}
      {resumePicker && (
        <ResumePickerModal
          sessionId={session.id}
          initialQuery={resumePicker.initialQuery}
          onClose={() => setResumePicker(null)}
          onSelect={async (picked) => {
            await chatResumeConversation(session.id, picked.agentSessionId);
            void useTermStore.getState().loadTree();
            snapshotRef.current = undefined;
            liveVersions.current.rows = 0;
            liveVersions.current.queue = 0;
            liveVersions.current.epoch = 0;
            await refreshRef.current(true);
          }}
        />
      )}
    </div>
    </MessageQuoteContext.Provider></SessionLinkDirectory.Provider></TranslationProvider></PopoverHiddenBoundary>
  );
}

/** How a queued shell-mode context message reads in the queue: the command as it was typed. */
function queuedShellCommand(item: QueuedMessage): string | null {
  return item.shellCommand === undefined ? null : `! ${item.shellCommand}`;
}

