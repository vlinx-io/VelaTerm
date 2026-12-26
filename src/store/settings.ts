//! Application-settings persistence through localStorage and cross-shell synchronization, plus related
//! types. Extracted from termStore because settings I/O and defaults are self-contained. This lets
//! SettingsModal and the store share types while reducing the size of the main store.

import { parseDefaultViewSection, type DefaultViewSection } from "../layout/LeftSidebar/systemCollections";
import { sanitizeRailLayout, type RailLayoutEntry } from "../layout/LeftSidebar/railLayout";
import { sanitizeDarkStyle, sanitizeLightStyle } from "../themes";
import { pushSetting } from "../ipc/settingsSync";
import { DEFAULT_CONVERSATION_FONT_SIZE, DEFAULT_TERMINAL_FONT_SIZE, DEFAULT_TERMINAL_LINE_HEIGHT, SETTINGS_TABS, normalizeFontFamily, normalizeLetterSpacing, normalizeTextSize, normalizeTextLineHeight, sanitizeAccentName } from "../theme";
import type {
  AccentChoice,
  AccentName,
  DarkStyle,
  LightStyle,
  Density,
  DividerStyle,
  InspectorTab,
  NavLayout,
  PaneStyle,
  SettingsTab,
  VisualSettings,
} from "../theme";
import { hasTerminalInterface, type SessionEngine, type SessionKind } from "../types";

/** User-configurable background keep-alive tab limit, defaulting to 32. */
export const DEFAULT_MAX_LIVE_TABS = 32;

/** Persistence key for notification sound, enabled by default and storing only "0" for off. */
export const SOUND_KEY = "vlx-sound";
export const loadSoundEnabled = (): boolean => localStorage.getItem(SOUND_KEY) !== "0";

/** Persistence key for system notifications, enabled by default and storing only "0" for off.
 * Disabling suppresses OS popups but retains sidebar unread dots, Dock badges, and status-bar counts. */
export const NOTIFY_KEY = "vlx-notify";
export const loadNotifyEnabled = (): boolean => localStorage.getItem(NOTIFY_KEY) !== "0";

/** Persistence key for automatic pasted-image cleanup, enabled by default. Its matching backend
 * app_settings key is shared across shells and gates startup/exit cleanup in `pasted_image_cleanup_enabled`. */
export const CLEAN_IMAGES_KEY = "vlx-clean-images";
export const loadCleanPastedImages = (): boolean => localStorage.getItem(CLEAN_IMAGES_KEY) !== "0";

/** Persistence key for session recording, disabled by default and storing only "1" for on. The
 * matching backend key is shared across shells and gates PTY output recording to `recordings/<id>.log`.
 * Plain terminal sessions are never recorded because replay offers no value. */
export const RECORD_SESSIONS_KEY = "vlx-record-sessions";
export const loadRecordSessions = (): boolean => localStorage.getItem(RECORD_SESSIONS_KEY) === "1";

/** Defaults for one agent type, applied when a new session has no explicit value. A structured object
 * allows additional per-agent defaults without adding more flat maps. */
export interface AgentDefaultConfig {
  /** Default launch arguments such as "--model opus"; empty or missing means no arguments. */
  args?: string;
  /** Backend-persisted permission choice for new sessions; `"skip"` is the legacy bypass spelling. */
  permissionMode?: string;
  /** Absolute executable path; empty uses command-name lookup through PATH. This is global per type and
   * read from app_settings at spawn time by `agent_bin_path`, so changes affect subsequent launches.
   * AgentInstallCard fills it after locating a successful one-click installation, or with a path the
   * user enters in the card's path field. */
  path?: string;
  /** View a new session of this agent opens in. Missing uses the agent's built-in default
   * (`defaultEngineFor`): conversation for Claude/Codex/Antigravity, terminal for other agents. */
  engine?: SessionEngine;
  /** Whether this agent appears in the sidebar "+" new-session menu. Missing or true means shown;
   * false hides it from quick shortcuts and the agent submenu while leaving existing sessions intact. */
  showInMenu?: boolean;
  /** Default environment variables applied to sessions of this agent kind (empty value unsets). */
  env?: Record<string, string>;
}

/** Normalize a user-provided env map for persistence: trims keys, drops invalid/protected entries,
 * and keeps empty-string values (which mean `env_remove`). Returns undefined when empty. */
export function sanitizeEnvMap(env?: Record<string, string>): Record<string, string> | undefined {
  if (!env || typeof env !== "object") return undefined;
  const out: Record<string, string> = {};
  for (const [rawK, rawV] of Object.entries(env)) {
    const k = rawK.trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) continue;
    const upper = k.toUpperCase();
    if (
      upper.startsWith("VLX_") ||
      upper.startsWith("DYLD_") ||
      ["PATH", "TERM", "HOME", "USER", "USERNAME", "SHELL", "LANG", "LC_ALL", "LD_PRELOAD", "LD_LIBRARY_PATH", "TMPDIR", "TEMP", "TMP", "COMSPEC", "SYSTEMROOT"].includes(upper)
    ) {
      continue;
    }
    if (typeof rawV !== "string") continue;
    out[k] = rawV.replace(/[\r\n\0]/g, "");
  }
  return Object.keys(out).length ? out : undefined;
}

/** Whether an agent kind is shown in the sidebar "+" new-session menu (true by default). */
export function isAgentShownInMenu(
  kind: string,
  agentDefaults: Record<string, AgentDefaultConfig>,
): boolean {
  return agentDefaults[kind]?.showInMenu !== false;
}

/** View a newly created session of this agent opens in: its saved per-agent choice, then its built-in
 * default. Callers only use this for kinds the chat engine can drive. */
export function defaultEngineFor(
  kind: SessionKind,
  agentDefaults: Record<string, AgentDefaultConfig>,
): SessionEngine {
  if (!hasTerminalInterface(kind)) return "chat";
  return agentDefaults[kind]?.engine ?? (kind === "claude" || kind === "codex" || kind === "antigravity" ? "chat" : "tui");
}

/** The permission a session launches with: its own choice, or the agent kind's global default when it has
 * none. Mirrors the backend's `permission_catalog::effective`, so displays match what actually runs. */
export function effectivePermissionMode(
  session: { kind: SessionKind; permissionMode?: string | null },
  agentDefaults: Record<string, AgentDefaultConfig>,
): string | null {
  return session.permissionMode?.trim() || agentDefaults[session.kind]?.permissionMode?.trim() || null;
}

/** Terminal renderer: DOM is the stable default; WebGL accelerates rendering but can exhaust GPU contexts. */
export type TermRenderer = "dom" | "webgl";

/** Last launch choices for one role of the planning workflow, restored the next time its dialog opens. */
export interface PlanExecuteRolePrefs {
  agent?: SessionKind;
  model?: string;
  effort?: string;
}

/** Last agent, model and reasoning effort chosen for knowledge-base compilation, restored the next time
 * its dialog opens. */
export interface MemoryPrefs {
  agent?: SessionKind;
  model?: string;
  effort?: string;
}

/** Last model and reasoning effort chosen in the AI rename dialog, per agent. An agent without an entry
 * falls back to the session's own model and effort. */
export type SessionTitlePrefs = Partial<Record<SessionKind, { model?: string; effort?: string }>>;

/** One global pre-summary choice for session references. Agent capabilities and CLI argument mapping
 * remain backend-owned; the client persists only the user's selection. */
export interface ReferSummaryConfig {
  /** Off preserves the original `vrefer --ask` full-transcript behavior. */
  enabled: boolean;
  agent: SessionKind;
  /** Empty values use the selected agent's own defaults. */
  model: string;
  effort: string;
}

/** Image paste mode, configurable only on local desktop clients; browser/remote always upload.
 * `upload` stores a temporary file and writes its visible path to the terminal. `agent` sends Ctrl+V
 * to Claude or Codex so the agent reads the system clipboard and displays its attachment placeholder. */
export type ImagePasteMode = "upload" | "agent";

/** Persisted Vlinx appearance settings for accent, density, splits, separators, navigation, and Inspector. */
export const SETTINGS_KEY = "vlx-settings";
export interface PersistedSettings {
  darkStyle: DarkStyle;
  lightStyle: LightStyle;
  darkAccent: AccentName;
  lightAccent: AccentName;
  accent: AccentChoice;
  density: Density;
  paneStyle: PaneStyle;
  dividerStyle: DividerStyle;
  navLayout: NavLayout;
  inspectorTab: InspectorTab;
  /** Settings dialog section to reopen on, remembered from the last one viewed. */
  settingsTab: SettingsTab;
  /** Single-tab mode reuses the current tab and keeps the previous tree alive in the background. */
  singleTabMode: boolean;
  /** Terminal renderer. DOM is stable; WebGL can hit context limits with many terminals. */
  termRenderer: TermRenderer;
  /** Advanced full redraw on tab return, off by default. Enable only to mitigate GPU artifacts or
   * blank frames; normal tab switching redraws only after a size change. */
  redrawOnReveal: boolean;
  /** Foreground-priority output scheduling, enabled by default. Foreground output writes immediately,
   * while background output is batched to prevent busy agents from degrading focused typing. */
  outputScheduler: boolean;
  /** Records composer keystrokes whose text appears later than `inputLatencyThresholdMs` in the
   * diagnostic log. Off by default; only timings and a key category are written, never the text. */
  inputLatencyLog: boolean;
  /** Delay in milliseconds from keypress to the painted frame above which a keystroke is recorded. */
  inputLatencyThresholdMs: number;
  /** Whether active sidebar status filters automatically include sessions that newly match. Existing
   * members remain stable until the filter itself changes. */
  dynamicStatusFilter: boolean;
  /** User-configurable background keep-alive tab limit, defaulting to 32. */
  maxLiveTabs: number;
  /** Default terminal shell; empty uses the system default. */
  defaultShell: string;
  /** UI font size in pixels; null follows density without an inline `--ui-fs`. */
  uiFontSize: number | null;
  /** Interface font family; null uses the bundled Inter stack. */
  uiFontFamily: string | null;
  /** Monospace font for code, paths and diffs outside the terminal; null uses the default stack. */
  uiMonoFontFamily: string | null;
  /** Primary terminal monospace font; null uses the default stack. */
  termFontFamily: string | null;
  /** Terminal font size in pixels, defaulting to 13. */
  termFontSize: number;
  /** Line-height multiplier, independent of conversation typography. */
  termLineHeight: number;
  leftOptionAsMeta: boolean;
  rightOptionAsMeta: boolean;
  /** Conversation typography is saved independently of terminal preferences. */
  chatFontFamily: string | null;
  /** Conversation code and tool-output font; null follows uiMonoFontFamily. */
  chatCodeFontFamily: string | null;
  chatFontSize: number | null;
  chatLineHeight: number;
  /** Conversation letter spacing in pixels; null is automatic. */
  chatLetterSpacing: number | null;
  /** Enable live Markdown editing in desktop chat composers. */
  markdownComposer: boolean;
  /** Maximum size in MB that pasted or dropped conversation images are compressed down to before sending. */
  chatImageMaxMb: ChatImageMaxMb;
  chatPromptSuggestions: boolean;
  /** Global shortcut overrides from action ID to chord; missing entries use shortcutRegistry defaults. */
  shortcutOverrides: Record<string, string>;
  /** Defaults by agent type, serving as global templates for new local-agent sessions. Explicit
   * per-session agentArgs and permissionMode values take precedence. */
  agentDefaults: Record<string, AgentDefaultConfig>;
  /** Whether to confirm derived sessions before launch. Enabled lets users review/edit vspawn prompts;
   * disabled immediately creates and starts the session. */
  spawnConfirm: boolean;
  /** Whether Auto Create PR opens a preview confirmation dialog before creating the pull/merge request.
   * Enabled by default; disabling submits AI-drafted PR details directly without a dialog. */
  prConfirmBeforeCreate: boolean;
  /** Default state of the quit dialog's "save workspace" checkbox, remembered from the last exit.
   * Checked by default: losing the layout costs more than an unwanted snapshot. */
  saveWorkspaceOnQuit: boolean;
  /** Whether the backend keeps the account-usage snapshot fresh on its own. Off leaves the Info panel
   * showing the last reading until someone presses its refresh button. */
  usageAutoRefresh: boolean;
  /** How often the backend refreshes that snapshot, in seconds. One poller serves every session and
   * client, so this is the real query rate against Claude, Codex, and Grok. */
  usageRefreshSec: number;
  /** Whether a Claude or Codex conversation stopped by a five-hour or weekly usage limit continues on its own
   * once the limit resets. The backend scheduler reads this key from the shared settings block. */
  autoContinueAtUsageLimit: boolean;
  /** Whether VelaTerm silently updates its own managed agent runtimes in the background when used. */
  autoUpdateManagedAgents: boolean;
  /** Whether the Antigravity quota section in the Info panel expands non-Gemini buckets (such as
   * `claude/gpt`). Hidden by default so only Gemini quotas appear until the user clicks to show them. */
  usageAntigravityShowOther: boolean;
  /** Image paste mode: upload writes a file path, while agent lets the agent read the clipboard and show
   * `[Image #x]`. Configurable only on local desktop clients; browser and remote clients always upload. */
  imagePasteMode: ImagePasteMode;
  /** Model a conversation starts on, remembered from the last one picked. Empty means the agent's own default. */
  chatModel: string;
  /** Model remembered independently for each chat-capable agent. */
  chatModelByKind: Record<string, string>;
  /** Thinking effort per model, remembered from the last one picked for that model.
   *
   * Kept per model rather than as one value because the models do not offer the same ladder: a level that
   * is valid on one is rejected by another, and a single remembered value would be silently dropped every
   * time it did not apply. */
  chatEffortByModel: Record<string, string>;
  /** Whether a new Claude conversation opens with fast mode on, per agent protocol. */
  chatFastModeByKind: Record<string, boolean>;
  /** Whether a Claude conversation that never chose otherwise has Claude in Chrome attached. The backend
   * reads this key from `vlx-settings` whenever it starts a Claude process for such a conversation. */
  chatChromeDefault: boolean;
  collapseAgentSteps: boolean;
  /** Last agent, model and reasoning effort chosen for each planning/execution role, so a repeated
   * workflow opens on the setup that was used last time rather than on the parent session's. */
  planExecutePrefs: { plan: PlanExecuteRolePrefs; exec: PlanExecuteRolePrefs; review?: PlanExecuteRolePrefs };
  /** Last agent, model and reasoning effort chosen when organizing a session into the knowledge base,
   * so the next dialog opens on the setup that was used last time. */
  memoryPrefs: MemoryPrefs;
  /** Last model and reasoning effort chosen for each agent in the AI rename dialog. */
  sessionTitlePrefs: SessionTitlePrefs;
  /** Last agent explicitly chosen in the AI rename dialog. Empty falls back to the session's own
   * agent, which is the default before the user ever picks one there. */
  sessionTitleAgent: SessionKind | "";
  /** Optional pre-summary used by `vrefer --ask`; there is one choice for every caller and target. */
  referSummary: ReferSummaryConfig;
  /** Whether the Info panel's Resources section shows the whole-machine group. Off hides those rows and
   * stops sampling the machine, leaving only this session's own CPU and memory. */
  showSystemResources: boolean;
  /** Whether the Info panel's This turn section shows the turn's changed files instead of its statistics.
   * The choice sticks across turns and sessions until the user switches back. */
  turnFilesView: boolean;
  /** Info panel sections the user collapsed, as a sparse map of section id to `true`. A missing id means
   * the section is open, so the map stays empty until someone collapses something. */
  infoCollapsed: Record<string, boolean>;
  /** Composer chips shown inline under the message input, in display order. Chips missing from the list
   * are off: they stay reachable in the settings and move into the More row whenever it appears. */
  composerInlineChips: ComposerChipId[];
  /** The revision of the default inline set that the saved list has been brought up to. A list saved
   * before a revision gains that revision's chips once; removing them again in the settings sticks. */
  composerInlineChipsRevision: number;
  /** Sidebar section a fresh launch opens on, chosen from the activity bar. `null` opens Projects. */
  defaultSidebarSection: DefaultViewSection | null;
  /** Custom activity-bar order and user-placed dividers (`"---"`). `null` uses the built-in layout. */
  sidebarRailLayout: RailLayoutEntry[] | null;
  /** Whether the Mobile App space icon is shown in the left activity bar. Enabled by default. */
  showMobileRail: boolean;
  /** Sidebar order: on keeps the most recently active projects and sessions at the top, off renders the
   * manual order. Off by default; the manual order is never changed by the mode. */
  sortByActivity: boolean;
  newSessionsAtTop: boolean;
  limitSidebarSessions: boolean;
  /** Whether hidden files and directories (dotfiles and OS-hidden entries) are shown in the project tree's file mode. Off by default. */
  showHiddenProjectFiles: boolean;
  /** Hide the purple Viewed indicator dot and the bottom status bar Viewed count when inactive. Off by default. */
  quietViewedIndicator: boolean;
  /** Default checked state of the delete dialog option that also removes native Codex/Claude/Antigravity conversations. Off by default. */
  deleteNativeAgentSession: boolean;
}

/** Every composer chip the toolbar can show, in the order the toolbar used before the list became
 * configurable. Availability per agent and engine state is decided by the pane, not here. */
export const COMPOSER_CHIP_IDS = [
  "model",
  "effort",
  "collaboration",
  "permission",
  "fastMode",
  "serviceTier",
  "personality",
  "mcp",
  "chrome",
  "tasks",
  "account",
  "codexCredits",
  "markdown",
] as const;
export type ComposerChipId = (typeof COMPOSER_CHIP_IDS)[number];
/** Delay thresholds offered for input latency logging, in milliseconds. */
export const INPUT_LATENCY_THRESHOLDS = [20, 50, 100, 200, 500] as const;
export const DEFAULT_INPUT_LATENCY_THRESHOLD_MS = 50;

/** Keeps a stored threshold within the offered choices, falling back to the default. */
export function normalizeInputLatencyThreshold(value: unknown): number {
  return (INPUT_LATENCY_THRESHOLDS as readonly number[]).includes(value as number)
    ? (value as number) : DEFAULT_INPUT_LATENCY_THRESHOLD_MS;
}

/** Maximum attachment size choices for compressed conversation images, in megabytes. */
export const CHAT_IMAGE_MAX_MB_CHOICES = [1, 2, 4] as const;
export type ChatImageMaxMb = (typeof CHAT_IMAGE_MAX_MB_CHOICES)[number];
export const DEFAULT_CHAT_IMAGE_MAX_MB: ChatImageMaxMb = 2;

/** Keeps a stored conversation image size limit within the offered choices, falling back to the default. */
export function normalizeChatImageMaxMb(value: unknown): ChatImageMaxMb {
  return (CHAT_IMAGE_MAX_MB_CHOICES as readonly number[]).includes(value as number)
    ? (value as ChatImageMaxMb) : DEFAULT_CHAT_IMAGE_MAX_MB;
}

/** The chips that sat beside the message before the list became configurable, plus Tasks. */
export const DEFAULT_COMPOSER_INLINE_CHIPS: ComposerChipId[] = ["model", "effort", "collaboration", "permission", "tasks"];
/** Revision 1 made Tasks an inline chip by default. */
export const COMPOSER_INLINE_CHIPS_REVISION = 1;

export const SETTINGS_DEFAULTS: PersistedSettings = {
  darkStyle: "classic",
  lightStyle: "classic",
  darkAccent: "green",
  lightAccent: "blue",
  accent: "auto",
  density: "regular",
  paneStyle: "flush",
  dividerStyle: "subtle",
  navLayout: "tree",
  inspectorTab: "info",
  settingsTab: "appearance",
  singleTabMode: true,
  termRenderer: "dom",
  redrawOnReveal: false,
  outputScheduler: true,
  inputLatencyLog: false,
  inputLatencyThresholdMs: DEFAULT_INPUT_LATENCY_THRESHOLD_MS,
  dynamicStatusFilter: true,
  maxLiveTabs: DEFAULT_MAX_LIVE_TABS,
  defaultShell: "",
  uiFontSize: null,
  uiFontFamily: null,
  uiMonoFontFamily: null,
  termFontFamily: null,
  termFontSize: DEFAULT_TERMINAL_FONT_SIZE,
  termLineHeight: DEFAULT_TERMINAL_LINE_HEIGHT,
  leftOptionAsMeta: false,
  rightOptionAsMeta: false,
  chatFontFamily: null,
  chatCodeFontFamily: null,
  chatFontSize: null,
  chatLineHeight: DEFAULT_TERMINAL_LINE_HEIGHT,
  chatLetterSpacing: null,
  markdownComposer: false,
  chatImageMaxMb: DEFAULT_CHAT_IMAGE_MAX_MB,
  chatPromptSuggestions: true,
  shortcutOverrides: {},
  agentDefaults: {},
  spawnConfirm: true,
  prConfirmBeforeCreate: true,
  saveWorkspaceOnQuit: true,
  usageAutoRefresh: true,
  usageRefreshSec: 300,
  autoContinueAtUsageLimit: true,
  autoUpdateManagedAgents: true,
  usageAntigravityShowOther: false,
  imagePasteMode: "upload",
  chatModel: "",
  chatModelByKind: {},
  chatEffortByModel: {},
  chatFastModeByKind: {},
  chatChromeDefault: false,
  collapseAgentSteps: false,
  planExecutePrefs: { plan: {}, exec: {}, review: {} },
  memoryPrefs: {},
  sessionTitlePrefs: {},
  sessionTitleAgent: "",
  referSummary: { enabled: false, agent: "claude", model: "", effort: "" },
  showSystemResources: true,
  turnFilesView: false,
  infoCollapsed: {},
  composerInlineChips: DEFAULT_COMPOSER_INLINE_CHIPS,
  composerInlineChipsRevision: COMPOSER_INLINE_CHIPS_REVISION,
  defaultSidebarSection: null,
  sidebarRailLayout: null,
  showMobileRail: true,
  sortByActivity: false,
  newSessionsAtTop: false,
  limitSidebarSessions: false,
  showHiddenProjectFiles: false,
  quietViewedIndicator: false,
  deleteNativeAgentSession: false,
};

/** Keeps only known chip ids, once each and in the saved order. A missing or malformed value falls back
 * to the default set; an explicit empty list is a valid choice (no inline chips). */
export function sanitizeComposerInlineChips(value: unknown): ComposerChipId[] {
  if (!Array.isArray(value)) return [...DEFAULT_COMPOSER_INLINE_CHIPS];
  const known = new Set<string>(COMPOSER_CHIP_IDS);
  const result: ComposerChipId[] = [];
  for (const id of value) {
    if (typeof id === "string" && known.has(id) && !result.includes(id as ComposerChipId)) result.push(id as ComposerChipId);
  }
  return result;
}

/** Drops anything a corrupted or older payload may hold, keeping only the three launch choices. */
function sanitizeLaunchChoice(input: unknown): MemoryPrefs {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const source = input as Record<string, unknown>;
  const result: MemoryPrefs = {};
  if (typeof source.agent === "string" && source.agent) result.agent = source.agent as SessionKind;
  if (typeof source.model === "string") result.model = source.model;
  if (typeof source.effort === "string") result.effort = source.effort;
  return result;
}

function sanitizeSessionTitlePrefs(value: unknown): SessionTitlePrefs {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: SessionTitlePrefs = {};
  for (const [agent, choice] of Object.entries(value as Record<string, unknown>)) {
    if (!agent || !choice || typeof choice !== "object" || Array.isArray(choice)) continue;
    const { model, effort } = choice as Record<string, unknown>;
    const entry: { model?: string; effort?: string } = {};
    if (typeof model === "string") entry.model = model;
    if (typeof effort === "string") entry.effort = effort;
    result[agent as SessionKind] = entry;
  }
  return result;
}

function sanitizePlanExecutePrefs(value: unknown): { plan: PlanExecuteRolePrefs; exec: PlanExecuteRolePrefs; review?: PlanExecuteRolePrefs } {
  const map = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return { plan: sanitizeLaunchChoice(map.plan), exec: sanitizeLaunchChoice(map.exec), review: sanitizeLaunchChoice(map.review) };
}

function sanitizeReferSummary(value: unknown): ReferSummaryConfig {
  const source = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  return {
    enabled: source.enabled === true,
    agent: typeof source.agent === "string" && source.agent
      ? source.agent as SessionKind
      : SETTINGS_DEFAULTS.referSummary.agent,
    model: typeof source.model === "string" ? source.model : "",
    effort: typeof source.effort === "string" ? source.effort : "",
  };
}

export function loadSettings(): PersistedSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...SETTINGS_DEFAULTS };
    // Older versions stored boolean gpuRender and an app-wide defaultSessionEngine outside the current
    // shape; declare both solely for migration.
    const parsed = JSON.parse(raw) as Partial<PersistedSettings> & {
      gpuRender?: boolean;
      defaultSessionEngine?: SessionEngine;
    };
    const merged = { ...SETTINGS_DEFAULTS, ...parsed };
    // Retired comparison styles, unknown themes and missing preferences use the classic palettes.
    merged.darkStyle = sanitizeDarkStyle(parsed.darkStyle);
    merged.lightStyle = sanitizeLightStyle(parsed.lightStyle);
    const legacyFixedAccent: AccentName | null =
      parsed.accent === "green" || parsed.accent === "blue" || parsed.accent === "amber" || parsed.accent === "violet"
        ? parsed.accent
        : null;
    merged.darkAccent =
      "darkAccent" in parsed
        ? sanitizeAccentName(parsed.darkAccent, "green")
        : (legacyFixedAccent ?? "green");
    merged.lightAccent =
      "lightAccent" in parsed
        ? sanitizeAccentName(parsed.lightAccent, "blue")
        : (legacyFixedAccent ?? "blue");
    // Before v0.3.0, uiFontFamily held the retired monospace interface face, and v0.3.0 fixed the interface to Inter.
    // Saves without uiMonoFontFamily predate the current interface font settings, so a leftover value there would
    // turn the whole interface monospace. Drop it to keep the Inter default.
    if (!("uiMonoFontFamily" in parsed)) merged.uiFontFamily = null;
    merged.chatFontFamily = normalizeFontFamily(merged.chatFontFamily);
    merged.chatCodeFontFamily = normalizeFontFamily(merged.chatCodeFontFamily);
    merged.uiFontFamily = normalizeFontFamily(merged.uiFontFamily);
    merged.uiMonoFontFamily = normalizeFontFamily(merged.uiMonoFontFamily);
    merged.chatLetterSpacing = normalizeLetterSpacing(merged.chatLetterSpacing);
    merged.chatFontSize =
      merged.chatFontSize == null ? null : normalizeTextSize(merged.chatFontSize, DEFAULT_CONVERSATION_FONT_SIZE);
    merged.chatLineHeight = normalizeTextLineHeight(merged.chatLineHeight);
    merged.markdownComposer = parsed.markdownComposer === true;
    merged.collapseAgentSteps = parsed.collapseAgentSteps === true;
    merged.chatImageMaxMb = normalizeChatImageMaxMb(parsed.chatImageMaxMb);
    merged.chatPromptSuggestions = parsed.chatPromptSuggestions !== false;
    merged.termLineHeight = normalizeTextLineHeight(merged.termLineHeight);
    merged.leftOptionAsMeta = merged.leftOptionAsMeta === true;
    merged.rightOptionAsMeta = merged.rightOptionAsMeta === true;
    // A section that no longer exists would open Settings on an empty panel.
    if (!SETTINGS_TABS.includes(merged.settingsTab)) merged.settingsTab = "appearance";
    if (
      !parsed.chatModelByKind ||
      typeof parsed.chatModelByKind !== "object" ||
      Array.isArray(parsed.chatModelByKind)
    ) {
      merged.chatModelByKind = typeof parsed.chatModel === "string" ? { claude: parsed.chatModel } : {};
    }
    // Collapsed sections are a sparse map keyed by section id; drop anything that is not an explicit
    // `true` so a corrupted payload cannot hide sections the user never closed.
    merged.infoCollapsed =
      parsed.infoCollapsed && typeof parsed.infoCollapsed === "object" && !Array.isArray(parsed.infoCollapsed)
        ? Object.fromEntries(Object.entries(parsed.infoCollapsed).filter(([, closed]) => closed === true))
        : {};
    merged.turnFilesView = merged.turnFilesView === true;
    merged.usageAntigravityShowOther = merged.usageAntigravityShowOther === true;
    merged.autoUpdateManagedAgents = parsed.autoUpdateManagedAgents !== false;
    // The right panel's knowledge tab was removed; a saved value for it, or any unknown value, opens Info.
    if (!["files", "info", "git", "ports"].includes(merged.inspectorTab)) merged.inspectorTab = "info";
    merged.planExecutePrefs = sanitizePlanExecutePrefs(parsed.planExecutePrefs);
    merged.memoryPrefs = sanitizeLaunchChoice(parsed.memoryPrefs);
    merged.sessionTitlePrefs = sanitizeSessionTitlePrefs(parsed.sessionTitlePrefs);
    // The remembered agent is re-validated against the agents a dialog actually offers, so a stale or
    // corrupted kind is harmless here and simply falls back to the session's own agent.
    merged.sessionTitleAgent = typeof parsed.sessionTitleAgent === "string" ? parsed.sessionTitleAgent as SessionKind : "";
    merged.referSummary = sanitizeReferSummary(parsed.referSummary);
    merged.composerInlineChips = sanitizeComposerInlineChips(parsed.composerInlineChips);
    merged.inputLatencyLog = merged.inputLatencyLog === true;
    merged.inputLatencyThresholdMs = normalizeInputLatencyThreshold(merged.inputLatencyThresholdMs);
    // A list saved before revision 1 gains Tasks at the end. The bumped revision is written with the next
    // save, so switching Tasks off again afterwards is kept.
    const inlineRevision = typeof parsed.composerInlineChipsRevision === "number" ? parsed.composerInlineChipsRevision : 0;
    if (inlineRevision < 1 && !merged.composerInlineChips.includes("tasks")) {
      merged.composerInlineChips = [...merged.composerInlineChips, "tasks"];
    }
    merged.composerInlineChipsRevision = COMPOSER_INLINE_CHIPS_REVISION;
    // An unknown or corrupted section name simply means no default was chosen, which opens Projects.
    merged.defaultSidebarSection = parseDefaultViewSection(parsed.defaultSidebarSection) ?? null;
    merged.sidebarRailLayout = sanitizeRailLayout(parsed.sidebarRailLayout);
    merged.showMobileRail = parsed.showMobileRail !== false;
    // Only an explicit boolean true switches the activity order on; anything else keeps the manual order.
    merged.sortByActivity = parsed.sortByActivity === true;
    merged.newSessionsAtTop = parsed.newSessionsAtTop === true;
    merged.limitSidebarSessions = parsed.limitSidebarSessions === true;
    merged.showHiddenProjectFiles = parsed.showHiddenProjectFiles === true;
    merged.quietViewedIndicator = parsed.quietViewedIndicator === true;
    merged.deleteNativeAgentSession = parsed.deleteNativeAgentSession === true;
    merged.prConfirmBeforeCreate = parsed.prConfirmBeforeCreate !== false;
    // Migrate boolean gpuRender to termRenderer only when the new key is absent, preserving WebGL for
    // existing users. Future saves write only the new structure and naturally discard the old field.
    if (parsed.termRenderer === undefined && typeof parsed.gpuRender === "boolean") {
      merged.termRenderer = parsed.gpuRender ? "webgl" : "dom";
    }
    // xterm 6 removed the Canvas addon. Migrate legacy or invalid values to the stable DOM renderer;
    // the next settings save persists this choice, including settings received from older clients.
    if (merged.termRenderer !== "dom" && merged.termRenderer !== "webgl") {
      merged.termRenderer = "dom";
    }
    // The view choice used to be a single app-wide setting covering Claude, Codex and OpenCode, while Pi
    // and OMP were outside its scope. Fold a saved choice into those three agents; other agents use their
    // built-in defaults. Clone first so the module-level defaults are never mutated.
    merged.agentDefaults =
      merged.agentDefaults && typeof merged.agentDefaults === "object" && !Array.isArray(merged.agentDefaults)
        ? { ...merged.agentDefaults }
        : {};
    if (parsed.defaultSessionEngine === "chat" || parsed.defaultSessionEngine === "tui") {
      for (const kind of ["claude", "codex", "opencode"] as const) {
        if (merged.agentDefaults[kind]?.engine === undefined) {
          merged.agentDefaults[kind] = { ...merged.agentDefaults[kind], engine: parsed.defaultSessionEngine };
        }
      }
    }
    return merged;
  } catch {
    return { ...SETTINGS_DEFAULTS };
  }
}
export function saveSettings(s: PersistedSettings) {
  try {
    const json = JSON.stringify(s);
    localStorage.setItem(SETTINGS_KEY, json);
    // Mirror to the backend for cross-shell sharing, but only after reconciliation avoids startup races.
    pushSetting(SETTINGS_KEY, json);
  } catch {
    /* Ignore unavailable localStorage. */
  }
}
export const visualOf = (s: PersistedSettings): VisualSettings => ({
  darkStyle: s.darkStyle,
  lightStyle: s.lightStyle,
  darkAccent: s.darkAccent,
  lightAccent: s.lightAccent,
  accent: s.accent,
  density: s.density,
  paneStyle: s.paneStyle,
  dividerStyle: s.dividerStyle,
  navLayout: s.navLayout,
  uiFontSize: s.uiFontSize,
  uiFontFamily: s.uiFontFamily,
  uiMonoFontFamily: s.uiMonoFontFamily,
  chatFontFamily: s.chatFontFamily,
  chatCodeFontFamily: s.chatCodeFontFamily,
  chatFontSize: s.chatFontSize,
  chatLineHeight: s.chatLineHeight,
  chatLetterSpacing: s.chatLetterSpacing,
});
