import { safeError } from "../../ipc/diagnosticSafety";
//! Modal settings page replacing the narrow title-bar SettingsPopover. Category navigation appears
//! on the left and content on the right; backdrop clicks or Escape close it. Settings persist through
//! the store, with applyVisual writing `data-*` attributes to documentElement. The General category
//! also includes the UI locale selector, persisted as vlx-lang (see src/i18n).

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Backdrop } from "../../components/Backdrop";
import { Button } from "../../components/ui/button";
import { Card } from "../../components/ui/card";
import { CompletionModeField } from "./CompletionModeField";
import { NetworkProxyField } from "./NetworkProxyField";
import { ServerRegionField } from "./ServerRegionField";
import { FontSelect, useFontCatalog } from "./FontSelect";
import Select, { type SelectOption } from "../../components/Select";
import { DARK_THEMES, LIGHT_THEMES } from "../../themes";

/** Classic first, then a mode's named themes by their own names, which are not translated. */
function themeOptions<T extends string>(themes: Record<string, { label: string }>, classic: string): SelectOption<T>[] {
  return [
    { value: "classic" as T, label: classic },
    ...Object.entries(themes).map(([value, theme], index) => ({
      value: value as T,
      label: theme.label,
      separatorBefore: index === 0,
    })),
  ];
}
import {
  detectSystemLocale,
  getLangChoice,
  LOCALE_NAMES,
  LOCALES,
  setLang,
  useT,
  type LangChoice,
} from "../../i18n";
import {
  downloadFullGitbash,
  gitbashStatus,
  spawnSkillsInstalled,
  listShells,
  type GitbashStatus,
  type ShellOption,
} from "../../ipc/commands";
import {
  onGitbashDownload,
  onGitbashDownloadDone,
  onGitbashDownloadError,
} from "../../ipc/events";
import { pushSetting } from "../../ipc/settingsSync";
import { installVelaSkills } from "../../ipc/velaSkills";
import { env, platform } from "../../platform";
import type { VelaCommandStatus } from "../../platform/types";
import {
  CHAT_IMAGE_MAX_MB_CHOICES,
  COMPOSER_CHIP_IDS,
  INPUT_LATENCY_THRESHOLDS,
  type ChatImageMaxMb,
  type ComposerChipId,
} from "../../store/settings";
import { useTermStore, type TermRenderer } from "../../store/termStore";
import {
  ACCENT_NAMES,
  DEFAULT_CHAT_TRACKING,
  DEFAULT_CONVERSATION_FONT_SIZE,
  DEFAULT_MONO_FONT_NAME,
  DEFAULT_TERMINAL_FONT_SIZE,
  DEFAULT_TERMINAL_LINE_HEIGHT,
  DEFAULT_UI_FONT_NAME,
  DEFAULT_UI_FONT_SIZE,
  MAX_CHAT_TRACKING,
  MIN_CHAT_TRACKING,
  SETTINGS_TABS,
} from "../../theme";
import type {
  AccentName,
  DarkStyle,
  LightStyle,
  Density,
  DividerStyle,
  NavLayout,
  PaneStyle,
  SettingsTab,
} from "../../theme";
import { Field, Seg, SectionTitle } from "./settingsParts";
import {
  AgentsPanel,
  ReferenceContextPanel,
  GiteaIntegrationPanel,
  SHOW_GITEA_INTEGRATION,
  ShortcutsPanel,
} from "./settingsPanels";
import { PluginsPanel } from "./PluginsPanel";
import { PLUGINS_ENABLED } from "../../plugins/host";
import {
  CleanImagesField,
  ImagePasteModeField,
  NotificationField,
} from "./settingsBehaviorFields";
import { TranslationSettingsSection } from "../../translation/SettingsSection";
import { followTranslationLink, navigateTranslation, translationUrl, useTranslationRoute } from "../../translation/navigation";
import { openOnboardingWizard } from "../Onboarding/navigation";

/** Accent swatch previews matched to each color scheme's rendered palette. */
const ACCENT_SWATCH: Record<"dark" | "light", Record<AccentName, { bg: string; fg: string }>> = {
  dark: {
    green: { bg: "#10b981", fg: "#052e1c" },
    blue: { bg: "oklch(0.7 0.15 250)", fg: "#ffffff" },
    amber: { bg: "#f59e0b", fg: "#1c1304" },
    violet: { bg: "#8b5cf6", fg: "#ffffff" },
  },
  light: {
    green: { bg: "#059669", fg: "#ffffff" },
    blue: { bg: "oklch(0.7 0.15 250)", fg: "#ffffff" },
    amber: { bg: "#d97706", fg: "#ffffff" },
    violet: { bg: "#7c3aed", fg: "#ffffff" },
  },
};

const ACCENT_LABEL_KEY = {
  green: "settings.accentGreen",
  blue: "settings.accentBlue",
  amber: "settings.accentAmber",
  violet: "settings.accentViolet",
} as const;

/** Choices for the background-tab limit dropdown. */
const MAX_LIVE_TABS_CHOICES = [8, 16, 32, 64, 128, 256, 512];

/** Language picker. Writing the choice through to the backend as well keeps other shells in sync. */
function LangSelect() {
  const t = useT();
  const choice = getLangChoice();
  const systemLangName = LOCALE_NAMES[detectSystemLocale()];

  const options: SelectOption<LangChoice>[] = [
    { value: "auto", label: t("settings.fontAutoWithValue", systemLangName) },
    ...LOCALES.map((loc) => ({ value: loc as LangChoice, label: LOCALE_NAMES[loc] })),
  ];

  return (
    <Select
      value={choice}
      onChange={(v) => {
        setLang(v);
        pushSetting("vlx-lang", v); // Also persist in the backend for cross-shell sharing.
      }}
      options={options}
      size="sm"
      width={220}
      menuWidth={232}
      align="right"
      ariaLabel={t("settings.language")}
    />
  );
}

/** Default-shell picker listing the system default plus detected shells. The row hides itself when
 * detection turns up nothing. New terminals without an explicit choice use this value; tree and
 * edit-form entry points may still override it per launch. On Windows minimal builds, also surfaces
 * the one-click full Git Bash upgrade right below the default shell picker. */
function ShellSelect() {
  const t = useT();
  const defaultShell = useTermStore((s) => s.defaultShell);
  const setDefaultShell = useTermStore((s) => s.setDefaultShell);
  const [shells, setShells] = useState<ShellOption[]>([]);
  const [gitbash, setGitbash] = useState<GitbashStatus | null>(null);
  const [downloadingGitbash, setDownloadingGitbash] = useState(false);
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      listShells()
        .then((s) => alive && setShells(s))
        .catch(() => {});
      gitbashStatus()
        .then((s) => alive && setGitbash(s))
        .catch(() => {});
    };
    refresh();
    const subs = [
      onGitbashDownload(() => {
        if (alive) setDownloadingGitbash(true);
      }),
      onGitbashDownloadDone(() => {
        if (!alive) return;
        setDownloadingGitbash(false);
        refresh();
      }),
      onGitbashDownloadError(() => {
        if (alive) setDownloadingGitbash(false);
      }),
    ];
    return () => {
      alive = false;
      subs.forEach((s) => void s.then((fn) => fn()));
    };
  }, []);

  if (!shells.length) return null;

  const systemDefault = shells.find((s) => s.isDefault);
  const options = [
    {
      value: "",
      label: systemDefault
        ? t("tree.shellSystemDefaultWithName", systemDefault.label)
        : t("tree.shellSystemDefault"),
    },
    ...shells.map((s) => ({ value: s.path, label: s.label })),
  ];

  const showGitbashUpgrade = !!gitbash?.available && !gitbash.fullInstalled;

  return (
    <>
      <Field label={t("settings.defaultShell")}>
        <Select
          value={defaultShell}
          onChange={setDefaultShell}
          options={options}
          size="sm"
          width={220}
          menuWidth={232}
          align="right"
          ariaLabel={t("settings.defaultShell")}
        />
      </Field>
      {showGitbashUpgrade && (
        <Field label={t("gitbash.title")} hint={t("settings.gitbashMinimalHint")}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={downloadingGitbash}
            onClick={() => {
              setDownloadingGitbash(true);
              void downloadFullGitbash().catch(() => setDownloadingGitbash(false));
            }}
          >
            {t("tree.downloadFullGitbash")}
          </Button>
        </Field>
      )}
    </>
  );
}

/** Target compressed byte budget for images sent in conversation view. */
function ChatImagesSection() {
  const t = useT();
  const chatImageMaxMb = useTermStore((s) => s.chatImageMaxMb);
  const setChatImageMaxMb = useTermStore((s) => s.setChatImageMaxMb);
  return (
    <div style={{ marginTop: 20 }}>
      <SectionTitle>{t("settings.chatImages")}</SectionTitle>
      <p style={{ color: "var(--text-dim)", fontSize: "var(--ui-fs-sm)", lineHeight: 1.5, margin: "0 0 12px" }}>
        {t("settings.chatImageMaxMbHint")}
      </p>
      <Field label={t("settings.chatImageMaxMb")}>
        <Seg<string>
          value={String(chatImageMaxMb)}
          options={CHAT_IMAGE_MAX_MB_CHOICES.map((mb) => [
            String(mb),
            t("settings.chatImageSizeMb", mb),
          ] as [string, string])}
          onChange={(v) => setChatImageMaxMb(Number(v) as ChatImageMaxMb)}
        />
      </Field>
    </div>
  );
}

function PromptSuggestionsField() {
  const t = useT();
  const enabled = useTermStore((s) => s.chatPromptSuggestions);
  const setEnabled = useTermStore((s) => s.setChatPromptSuggestions);
  return (
    <Field label={t("settings.chatPromptSuggestions")} hint={t("settings.chatPromptSuggestionsHint")}>
      <Seg<string>
        value={enabled ? "on" : "off"}
        options={[["on", t("common.on")], ["off", t("common.off")]]}
        onChange={(v) => setEnabled(v === "on")}
      />
    </Field>
  );
}

/** Editor mode and independently configurable toolbar chips. Enabled chips appear in toolbar order. */
function ComposerSettingsSection() {
  const t = useT();
  const markdown = useTermStore((s) => s.markdownComposer);
  const setMarkdown = useTermStore((s) => s.setMarkdownComposer);
  const inline = useTermStore((s) => s.composerInlineChips);
  const setInline = useTermStore((s) => s.setComposerInlineChips);
  const rows: ComposerChipId[] = [...inline, ...COMPOSER_CHIP_IDS.filter((id) => !inline.includes(id))];
  const move = (id: ComposerChipId, delta: -1 | 1) => {
    const from = inline.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= inline.length) return;
    const next = [...inline];
    next.splice(from, 1);
    next.splice(to, 0, id);
    setInline(next);
  };
  return (
    <div style={{ marginTop: 20 }}>
      <Field label={t("settings.markdownComposer")}>
        <Seg<"on" | "off">
          value={markdown ? "on" : "off"}
          options={[["on", t("common.on")], ["off", t("common.off")]]}
          onChange={(value) => setMarkdown(value === "on")}
        />
      </Field>
      <PromptSuggestionsField />
      <SectionTitle>{t("settings.composerChips")}</SectionTitle>
      <p style={{ color: "var(--text-dim)", fontSize: "var(--ui-fs-sm)", lineHeight: 1.5, margin: "0 0 12px" }}>
        {t("settings.composerChipsHint")}
      </p>
      {rows.map((id) => {
        const name = t(`settings.composerChip.${id}`);
        const at = inline.indexOf(id);
        const on = at >= 0;
        return (
          <Field key={id} label={name}>
            <div className="flex items-center gap-1.5">
              <Button type="button" variant="outline" size="icon-sm" disabled={!on || at === 0} aria-label={t("settings.composerChipUp", name)}
                onClick={() => move(id, -1)}>↑</Button>
              <Button type="button" variant="outline" size="icon-sm" disabled={!on || at === inline.length - 1} aria-label={t("settings.composerChipDown", name)}
                onClick={() => move(id, 1)}>↓</Button>
              <Seg<"on" | "off">
                value={on ? "on" : "off"}
                options={[
                  ["on", t("common.on")],
                  ["off", t("common.off")],
                ]}
                onChange={(v) => setInline(v === "on" ? [...inline, id] : inline.filter((other) => other !== id))}
              />
            </div>
          </Field>
        );
      })}
    </div>
  );
}

function FontSizeStepper({
  value,
  onChange,
  min,
  max,
  defaultValue,
  auto,
  autoVar = "--ui-fs",
  stepSize = 0.5,
  unit = "px",
  label,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  defaultValue: number;
  /** When true, null follows the automatic default and displays the resolved value alongside the auto label. */
  auto?: boolean;
  /** CSS variable on documentElement holding the value currently in effect while the setting is automatic. */
  autoVar?: string;
  stepSize?: number;
  unit?: string;
  label?: string;
}) {
  const t = useT();
  const resolveAuto = () => {
    if (!auto) return defaultValue;
    const computed = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(autoVar));
    return Number.isFinite(computed) ? computed : defaultValue;
  };
  const effectiveDefault = resolveAuto();
  const display = `${value ?? effectiveDefault}${unit}`;
  const step = (d: number) => {
    // Stepping out of automatic starts from what is on screen rather than jumping to the fallback.
    const base = value ?? resolveAuto();
    onChange(Math.max(min, Math.min(max, Math.round((base + d * stepSize) * 10) / 10)));
  };
  // Automatic values reset to null; terminal size resets to its explicit default.
  const reset = () => onChange(auto ? null : defaultValue);
  return (
    <div role={label ? "group" : undefined} aria-label={label} className="flex items-center gap-1">
      <Button type="button" variant="outline" size="icon-sm" onClick={() => step(-1)} title={t("settings.fontSmaller")}>
        −
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={reset}
        title={t("settings.fontReset")}
        className="min-w-[60px] whitespace-nowrap tabular-nums"
      >
        {display}
      </Button>
      <Button type="button" variant="outline" size="icon-sm" onClick={() => step(1)} title={t("settings.fontLarger")}>
        +
      </Button>
    </div>
  );
}

/** Code shown in the previews. It is program text, identical in every language. */
const PREVIEW_CODE = "const total = items.reduce((sum, x) => sum + x, 0); // 0O 1lI";

/** Live sample of the interface or conversation typography. It reads the same CSS variables as the real
 * views, so every change above shows here at once without a separate code path. */
function TypographyPreview({ variant }: { variant: "ui" | "chat" }) {
  const t = useT();
  const caption = (
    <div className="mb-1.5 font-[family-name:var(--font-ui)] text-ui-xs text-muted-foreground">
      {t("settings.fontPreview")}
    </div>
  );
  if (variant === "ui") {
    return (
      <Card role="group" aria-label={t("settings.fontPreview")} className="mt-3 overflow-hidden bg-background px-3 py-2.5">
        {caption}
        <div style={{ fontFamily: "var(--font-ui)", fontSize: "var(--ui-fs)", lineHeight: 1.5 }}>
          {t("settings.fontPreviewText")}
        </div>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: "var(--ui-fs-sm)", lineHeight: 1.5, color: "var(--text-dim)", whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>
          {PREVIEW_CODE}
        </div>
      </Card>
    );
  }
  return (
    <Card role="group" aria-label={t("settings.fontPreview")} className="mt-3 overflow-hidden px-3 py-2.5" style={{ background: "var(--bg-term)" }}>
      {caption}
      <div style={{ fontFamily: "var(--chat-font)", fontSize: "var(--chat-fs)", lineHeight: "var(--chat-line-height)", letterSpacing: "var(--chat-tracking)" }}>
        {t("settings.fontPreviewChat")}
      </div>
      <pre className="mt-2 rounded-md bg-muted px-2 py-1.5 whitespace-pre-wrap break-words" style={{ fontFamily: "var(--chat-code-font)", fontSize: "var(--ui-fs-sm)", lineHeight: "var(--chat-line-height)" }}>
        {PREVIEW_CODE}
      </pre>
    </Card>
  );
}

/** Restores one group of font settings at once. */
function FontResetRow({ onReset }: { onReset: () => void }) {
  const t = useT();
  return (
    <div className="mt-2.5 flex justify-end">
      <Button type="button" variant="outline" size="sm" onClick={onReset}>
        {t("settings.fontResetGroup")}
      </Button>
    </div>
  );
}

/** Accent-color swatch picker for an individual color scheme (dark or light). */
function AccentPicker({
  mode,
  value,
  onChange,
}: {
  mode: "dark" | "light";
  value: AccentName;
  onChange: (a: AccentName) => void;
}) {
  const t = useT();
  const swatches = ACCENT_SWATCH[mode];
  return (
    <div className="flex items-center gap-2">
      {ACCENT_NAMES.map((a) => {
        const on = value === a;
        const label = t(ACCENT_LABEL_KEY[a]);
        const swatch = swatches[a];
        return (
          <button
            key={a}
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={on}
            onClick={() => onChange(a)}
            style={{ background: swatch.bg, color: swatch.fg }}
            className={cn(
              "grid size-[22px] cursor-pointer place-items-center rounded-[5px] border border-black/10 transition-[transform,box-shadow] outline-none hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:border-white/15",
              on && "ring-2 ring-foreground/80 ring-offset-2 ring-offset-background",
            )}
          >
            {on ? <Check className="size-3" strokeWidth={2.75} /> : null}
          </button>
        );
      })}
    </div>
  );
}


type Cat = SettingsTab | "translation";

const CATS = new Set<Cat>([
  "general",
  "appearance",
  "terminal",
  "conversation",
  "translation",
  "behavior",
  "advanced",
  "agents",
  ...(PLUGINS_ENABLED ? (["plugins"] as const) : []),
  "shortcuts",
]);

/** A category from the URL, or null for a missing or retired one so no blank page can be opened. */
function categoryOf(value: string | null): Cat | null {
  return value !== null && CATS.has(value as Cat) ? (value as Cat) : null;
}

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const fonts = useFontCatalog();
  const t = useT();
  const darkAccent = useTermStore((s) => s.darkAccent);
  const setDarkAccent = useTermStore((s) => s.setDarkAccent);
  const lightAccent = useTermStore((s) => s.lightAccent);
  const setLightAccent = useTermStore((s) => s.setLightAccent);
  const density = useTermStore((s) => s.density);
  const paneStyle = useTermStore((s) => s.paneStyle);
  const dividerStyle = useTermStore((s) => s.dividerStyle);
  const darkStyle = useTermStore((s) => s.darkStyle);
  const setDarkStyle = useTermStore((s) => s.setDarkStyle);
  const lightStyle = useTermStore((s) => s.lightStyle);
  const setLightStyle = useTermStore((s) => s.setLightStyle);
  const navLayout = useTermStore((s) => s.navLayout);
  const showMobileRail = useTermStore((s) => s.showMobileRail);
  const quietViewedIndicator = useTermStore((s) => s.quietViewedIndicator);
  const deleteNativeAgentSession = useTermStore((s) => s.deleteNativeAgentSession);
  const setDensity = useTermStore((s) => s.setDensity);
  const setPaneStyle = useTermStore((s) => s.setPaneStyle);
  const setDividerStyle = useTermStore((s) => s.setDividerStyle);
  const setNavLayout = useTermStore((s) => s.setNavLayout);
  const setShowMobileRail = useTermStore((s) => s.setShowMobileRail);
  const setQuietViewedIndicator = useTermStore((s) => s.setQuietViewedIndicator);
  const setDeleteNativeAgentSession = useTermStore((s) => s.setDeleteNativeAgentSession);
  const singleTabMode = useTermStore((s) => s.singleTabMode);
  const setSingleTabMode = useTermStore((s) => s.setSingleTabMode);
  const spawnConfirm = useTermStore((s) => s.spawnConfirm);
  const setSpawnConfirm = useTermStore((s) => s.setSpawnConfirm);
  const prConfirmBeforeCreate = useTermStore((s) => s.prConfirmBeforeCreate);
  const setPrConfirmBeforeCreate = useTermStore((s) => s.setPrConfirmBeforeCreate);
  const termRenderer = useTermStore((s) => s.termRenderer);
  const setTermRenderer = useTermStore((s) => s.setTermRenderer);
  const redrawOnReveal = useTermStore((s) => s.redrawOnReveal);
  const setRedrawOnReveal = useTermStore((s) => s.setRedrawOnReveal);
  const outputScheduler = useTermStore((s) => s.outputScheduler);
  const setOutputScheduler = useTermStore((s) => s.setOutputScheduler);
  const inputLatencyLog = useTermStore((s) => s.inputLatencyLog);
  const setInputLatencyLog = useTermStore((s) => s.setInputLatencyLog);
  const inputLatencyThresholdMs = useTermStore((s) => s.inputLatencyThresholdMs);
  const setInputLatencyThresholdMs = useTermStore((s) => s.setInputLatencyThresholdMs);
  const dynamicStatusFilter = useTermStore((s) => s.dynamicStatusFilter);
  const setDynamicStatusFilter = useTermStore((s) => s.setDynamicStatusFilter);
  const sortByActivity = useTermStore((s) => s.sortByActivity);
  const setSortByActivity = useTermStore((s) => s.setSortByActivity);
  const recordSessions = useTermStore((s) => s.recordSessions);
  const setRecordSessions = useTermStore((s) => s.setRecordSessions);
  const maxLiveTabs = useTermStore((s) => s.maxLiveTabs);
  const setMaxLiveTabs = useTermStore((s) => s.setMaxLiveTabs);
  const usageAutoRefresh = useTermStore((s) => s.usageAutoRefresh);
  const setUsageAutoRefresh = useTermStore((s) => s.setUsageAutoRefresh);
  const usageRefreshSec = useTermStore((s) => s.usageRefreshSec);
  const setUsageRefreshSec = useTermStore((s) => s.setUsageRefreshSec);
  const autoContinueAtUsageLimit = useTermStore((s) => s.autoContinueAtUsageLimit);
  const setAutoContinueAtUsageLimit = useTermStore((s) => s.setAutoContinueAtUsageLimit);
  const soundEnabled = useTermStore((s) => s.soundEnabled);
  const toggleSound = useTermStore((s) => s.toggleSound);
  const uiFontSize = useTermStore((s) => s.uiFontSize);
  const uiFontFamily = useTermStore((s) => s.uiFontFamily);
  const uiMonoFontFamily = useTermStore((s) => s.uiMonoFontFamily);
  const chatCodeFontFamily = useTermStore((s) => s.chatCodeFontFamily);
  const chatLetterSpacing = useTermStore((s) => s.chatLetterSpacing);
  const setUiFontFamily = useTermStore((s) => s.setUiFontFamily);
  const setUiMonoFontFamily = useTermStore((s) => s.setUiMonoFontFamily);
  const resetUiTypography = useTermStore((s) => s.resetUiTypography);
  const setChatCodeFontFamily = useTermStore((s) => s.setChatCodeFontFamily);
  const setChatLetterSpacing = useTermStore((s) => s.setChatLetterSpacing);
  const resetChatTypography = useTermStore((s) => s.resetChatTypography);
  const termFontFamily = useTermStore((s) => s.termFontFamily);
  const termFontSize = useTermStore((s) => s.termFontSize);
  const termLineHeight = useTermStore((s) => s.termLineHeight);
  const leftOptionAsMeta = useTermStore((s) => s.leftOptionAsMeta);
  const rightOptionAsMeta = useTermStore((s) => s.rightOptionAsMeta);
  const setOptionAsMeta = useTermStore((s) => s.setOptionAsMeta);
  const chatFontFamily = useTermStore((s) => s.chatFontFamily);
  const collapseAgentSteps = useTermStore((s) => s.collapseAgentSteps);
  const setCollapseAgentSteps = useTermStore((s) => s.setCollapseAgentSteps);
  const chatFontSize = useTermStore((s) => s.chatFontSize);
  const chatLineHeight = useTermStore((s) => s.chatLineHeight);
  const setUiFontSize = useTermStore((s) => s.setUiFontSize);
  const setTermFontFamily = useTermStore((s) => s.setTermFontFamily);
  const setTermFontSize = useTermStore((s) => s.setTermFontSize);
  const setTermLineHeight = useTermStore((s) => s.setTermLineHeight);
  const setChatFontFamily = useTermStore((s) => s.setChatFontFamily);
  const setChatFontSize = useTermStore((s) => s.setChatFontSize);
  const setChatLineHeight = useTermStore((s) => s.setChatLineHeight);

  const route = useTranslationRoute();
  const legacyTranslation = route.get("settings") === "conversation" && route.get("settingsSection") === "translation";
  const requestedCategory = legacyTranslation ? "translation" : categoryOf(route.get("settings"));
  const showTranslation = route.get("settingsTranslation") === "1" || requestedCategory === "translation";
  const showBuiltinPluginDev = route.get("settingsPlugins") === "1";
  const showPlugins = PLUGINS_ENABLED;
  // The section lives in local state so switching panels does not go through settings persistence; the
  // store only seeds it on open and records each change, so Settings reopens where it was left.
  // Translation is not recorded because it is listed only when the route asks for it.
  const savedTab = useTermStore((s) => s.settingsTab);
  const setSettingsTab = useTermStore((s) => s.setSettingsTab);
  const initialCat: Cat = requestedCategory ?? (CATS.has(savedTab) && (savedTab !== "plugins" || showPlugins) ? savedTab : "appearance");
  const [cat, setCatLocal] = useState<Cat>(initialCat);
  const setCat = (v: Cat) => {
    setCatLocal(v);
    if ((SETTINGS_TABS as readonly string[]).includes(v)) setSettingsTab(v as SettingsTab);
  };
  useEffect(() => { if (requestedCategory) setCat(requestedCategory as Cat); }, [requestedCategory]);
  useEffect(() => { if (legacyTranslation) navigateTranslation(translationUrl({ settings: "translation", settingsSection: null }), true); }, [legacyTranslation]);
  const [skillOn, setSkillOn] = useState<boolean | null>(null);
  const [cliStatus, setCliStatus] = useState<VelaCommandStatus | null>(null);
  const [cliBusy, setCliBusy] = useState(false);
  const [cliError, setCliError] = useState<string | null>(null);
  useEffect(() => {
    spawnSkillsInstalled().then(setSkillOn);
    if (!env.isDev && env.isMac && (env.isTauri || env.isElectron)) {
      platform.velaCommand.status().then(setCliStatus).catch((e) => setCliError(String(e)));
    }
  }, []);

  const cats: { key: Cat; label: string }[] = [
    { key: "general", label: t("settings.catGeneral") },
    { key: "appearance", label: t("settings.appearance") },
    { key: "terminal", label: t("settings.catTerminal") },
    { key: "conversation", label: t("settings.chatTypography") },
    { key: "translation", label: t("translation.title") },
    { key: "behavior", label: t("settings.catBehavior") },
    { key: "advanced", label: t("settings.catAdvanced") },
    { key: "agents", label: t("settings.catAgents") },
    ...(PLUGINS_ENABLED ? [{ key: "plugins" as const, label: t("settings.catPlugins") }] : []),
    { key: "shortcuts", label: t("settings.catShortcuts") },
  ];

  return (
    <Backdrop onClose={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
        className="flex h-[min(620px,88vh)] w-[min(800px,92vw)] flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-[var(--sh-shadow-md)] outline-none"
      >
        {/* Header */}
        <div className="flex flex-none items-center justify-between border-b border-border px-4 py-3">
          <span className="text-ui-lg font-semibold tracking-tight text-foreground">
            {t("settings.title")}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onClose}
            title={t("common.close")}
            aria-label={t("common.close")}
          >
            <X className="size-4" />
          </Button>
        </div>

        {/* Main area: category navigation and content. */}
        <div className="settings-modal-body flex min-h-0 flex-1">
          <div className="settings-modal-nav flex w-[188px] flex-none flex-col gap-0.5 overflow-y-auto border-r border-border bg-[var(--bg-1)] p-2">
            {cats.filter(c => (c.key !== "translation" || showTranslation) && (c.key !== "plugins" || showPlugins)).map((c) => {
              const on = c.key === cat;
              return (
                <a
                  key={c.key}
                  href={translationUrl({ settings: c.key, settingsSection: null, settingsTranslation: showTranslation ? "1" : null, settingsPlugins: showBuiltinPluginDev ? "1" : null, translationService: null })}
                  onClick={(event) => { followTranslationLink(event); if (event.defaultPrevented) setCat(c.key); }}
                  className={cn(
                    "relative flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-ui no-underline transition-colors",
                    on
                      ? "bg-[var(--accent-soft)] font-semibold text-foreground before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[2px] before:rounded-none before:bg-[var(--accent)]"
                      : "font-medium text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {c.label}
                </a>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto px-5 pb-6 pt-3.5">
            {cat === "appearance" && (
              <>
                <SectionTitle>{t("settings.appearance")}</SectionTitle>
                <Field label={t("settings.lightTheme")}>
                  <Select<LightStyle>
                    value={lightStyle}
                    onChange={setLightStyle}
                    options={themeOptions(LIGHT_THEMES, t("settings.themeClassic"))}
                    size="sm"
                    width={180}
                    menuWidth={196}
                    align="right"
                  />
                </Field>
                <Field label={t("settings.lightAccent")}>
                  <AccentPicker mode="light" value={lightAccent} onChange={setLightAccent} />
                </Field>
                <Field label={t("settings.darkTheme")}>
                  <Select<DarkStyle>
                    value={darkStyle}
                    onChange={setDarkStyle}
                    options={themeOptions(DARK_THEMES, t("settings.themeClassic"))}
                    size="sm"
                    width={180}
                    menuWidth={196}
                    align="right"
                  />
                </Field>
                <Field label={t("settings.darkAccent")}>
                  <AccentPicker mode="dark" value={darkAccent} onChange={setDarkAccent} />
                </Field>
                <Field label={t("settings.density")}>
                  <Seg<Density>
                    value={density}
                    options={[
                      ["compact", t("settings.densityCompact")],
                      ["regular", t("settings.densityRegular")],
                      ["comfy", t("settings.densityComfy")],
                    ]}
                    onChange={setDensity}
                  />
                </Field>
                <Field label={t("settings.pane")}>
                  <Seg<PaneStyle>
                    value={paneStyle}
                    options={[
                      ["flush", t("settings.paneFlush")],
                      ["card", t("settings.paneCard")],
                    ]}
                    onChange={setPaneStyle}
                  />
                </Field>
                <Field label={t("settings.divider")}>
                  <Seg<DividerStyle>
                    value={dividerStyle}
                    options={[
                      ["subtle", t("settings.dividerSubtle")],
                      ["visible", t("settings.dividerVisible")],
                    ]}
                    onChange={setDividerStyle}
                  />
                </Field>
                <Field label={t("settings.nav")}>
                  <Seg<NavLayout>
                    value={navLayout}
                    options={[
                      ["tree", t("settings.navTree")],
                      ["compact", t("settings.navCompact")],
                    ]}
                    onChange={setNavLayout}
                  />
                </Field>
                <Field label={t("settings.showMobileRail")} hint={t("settings.showMobileRailHint")}>
                  <Seg<"on" | "off">
                    value={showMobileRail ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => setShowMobileRail(v === "on")}
                  />
                </Field>
                <Field label={t("settings.quietViewedIndicator")} hint={t("settings.quietViewedIndicatorHint")}>
                  <Seg<"on" | "off">
                    value={quietViewedIndicator ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => setQuietViewedIndicator(v === "on")}
                  />
                </Field>
                <div style={{ marginTop: 20 }}>
                  <SectionTitle>{t("settings.uiTypography")}</SectionTitle>
                  <p style={{ color: "var(--text-dim)", fontSize: "var(--ui-fs-sm)", lineHeight: 1.5, margin: "0 0 12px" }}>
                    {t("settings.uiTypographyHint")}
                  </p>
                  <Field label={t("settings.uiFont")}>
                    <FontSelect
                      fonts={fonts}
                      value={uiFontFamily}
                      onChange={setUiFontFamily}
                      label={t("settings.uiFont")}
                      defaultFont={DEFAULT_UI_FONT_NAME}
                    />
                  </Field>
                  <Field label={t("settings.uiMonoFont")}>
                    <FontSelect
                      fonts={fonts}
                      value={uiMonoFontFamily}
                      onChange={setUiMonoFontFamily}
                      label={t("settings.uiMonoFont")}
                      defaultFont={DEFAULT_MONO_FONT_NAME}
                    />
                  </Field>
                  <Field label={t("settings.uiFontSize")}>
                    <FontSizeStepper
                      value={uiFontSize}
                      label={t("settings.uiFontSize")}
                      onChange={setUiFontSize}
                      min={10}
                      max={20}
                      defaultValue={DEFAULT_UI_FONT_SIZE[density]}
                      auto
                    />
                  </Field>
                  <TypographyPreview variant="ui" />
                  <FontResetRow onReset={resetUiTypography} />
                </div>
              </>
            )}

            {cat === "terminal" && (
              <>
                <SectionTitle>{t("settings.catTerminal")}</SectionTitle>
                <ImagePasteModeField />
                <CompletionModeField />
                {env.isMac && (["left", "right"] as const).map((side) => {
                  const label = t(side === "left" ? "settings.leftOptionKey" : "settings.rightOptionKey");
                  const enabled = side === "left" ? leftOptionAsMeta : rightOptionAsMeta;
                  return (
                    <Field key={side} label={label}>
                      <div role="group" aria-label={label}>
                        <Seg
                          value={enabled ? "escape" : "normal"}
                          options={[["normal", t("settings.optionKeyNormal")], ["escape", "+Esc"]]}
                          onChange={(mode) => setOptionAsMeta(side, mode === "escape")}
                        />
                      </div>
                    </Field>
                  );
                })}
                {env.isMac && (
                  <p style={{ fontSize: "var(--ui-fs-xs)", color: "var(--text-dim)", margin: "6px 0 12px" }}>
                    {t("settings.optionKeyHint")}
                  </p>
                )}
                <ShellSelect />
                <Field label={t("settings.termFont")}>
                  <FontSelect
                    fonts={fonts}
                    value={termFontFamily}
                    onChange={setTermFontFamily}
                    label={t("settings.termFont")}
                    defaultFont={DEFAULT_MONO_FONT_NAME}
                  />
                </Field>
                <Field label={t("settings.termFontSize")}>
                  <FontSizeStepper
                    value={termFontSize}
                    label={t("settings.termFontSize")}
                    onChange={(v) => setTermFontSize(v ?? DEFAULT_TERMINAL_FONT_SIZE)}
                    min={10}
                    max={24}
                    defaultValue={DEFAULT_TERMINAL_FONT_SIZE}
                  />
                </Field>
                <Field label={t("settings.termLineHeight")}>
                  <FontSizeStepper value={termLineHeight} label={t("settings.termLineHeight")}
                    onChange={(v) => setTermLineHeight(v ?? DEFAULT_TERMINAL_LINE_HEIGHT)}
                    min={1} max={2} defaultValue={DEFAULT_TERMINAL_LINE_HEIGHT} stepSize={0.1} unit="×" />
                </Field>
              </>
            )}

            {cat === "translation" && <TranslationSettingsSection />}

            {cat === "conversation" && (
              <>
                <SectionTitle>{t("settings.chatTypography")}</SectionTitle>
                <p style={{ color: "var(--text-dim)", fontSize: "var(--ui-fs-sm)", lineHeight: 1.5, margin: "0 0 12px" }}>
                  {t("settings.chatTypographyHint")}
                </p>
                <Field label={t("settings.chatFont")}>
                  <FontSelect
                    fonts={fonts}
                    value={chatFontFamily}
                    onChange={setChatFontFamily}
                    label={t("settings.chatFont")}
                    defaultFont={uiFontFamily ?? DEFAULT_UI_FONT_NAME}
                  />
                </Field>
                <Field label={t("settings.chatCodeFont")}>
                  <FontSelect
                    fonts={fonts}
                    value={chatCodeFontFamily}
                    onChange={setChatCodeFontFamily}
                    label={t("settings.chatCodeFont")}
                    defaultFont={uiMonoFontFamily ?? DEFAULT_MONO_FONT_NAME}
                  />
                </Field>
                <Field label={t("settings.chatFontSize")}>
                  <FontSizeStepper
                    value={chatFontSize}
                    label={t("settings.chatFontSize")}
                    onChange={setChatFontSize}
                    min={10}
                    max={24}
                    defaultValue={DEFAULT_CONVERSATION_FONT_SIZE}
                    auto
                  />
                </Field>
                <Field label={t("settings.chatLineHeight")}>
                  <FontSizeStepper value={chatLineHeight} label={t("settings.chatLineHeight")}
                    onChange={(v) => setChatLineHeight(v ?? DEFAULT_TERMINAL_LINE_HEIGHT)}
                    min={1} max={2} defaultValue={DEFAULT_TERMINAL_LINE_HEIGHT} stepSize={0.1} unit="×" />
                </Field>
                <Field label={t("settings.chatLetterSpacing")}>
                  <FontSizeStepper
                    value={chatLetterSpacing}
                    label={t("settings.chatLetterSpacing")}
                    onChange={setChatLetterSpacing}
                    auto
                    autoVar="--chat-tracking"
                    min={MIN_CHAT_TRACKING}
                    max={MAX_CHAT_TRACKING}
                    defaultValue={chatFontFamily || uiFontFamily ? 0 : DEFAULT_CHAT_TRACKING}
                    stepSize={0.1}
                  />
                </Field>
                <TypographyPreview variant="chat" />
                <FontResetRow onReset={resetChatTypography} />
                <Field label={t("settings.collapseAgentSteps")}>
                  <Seg<"on" | "off">
                    value={collapseAgentSteps ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => setCollapseAgentSteps(v === "on")}
                  />
                </Field>
                <ChatImagesSection />
                <ComposerSettingsSection />
              </>
            )}

            {cat === "advanced" && (
              <>
                <SectionTitle>{t("settings.catAdvanced")}</SectionTitle>
                <Field label={t("settings.renderer")}>
                  <Seg<TermRenderer>
                    value={termRenderer}
                    options={[
                      ["dom", "DOM"],
                      ["webgl", "WebGL"],
                    ]}
                    onChange={setTermRenderer}
                  />
                </Field>
                <Field label={t("settings.redrawOnReveal")}>
                  <Seg<"on" | "off">
                    value={redrawOnReveal ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => setRedrawOnReveal(v === "on")}
                  />
                </Field>
                <Field label={t("settings.outputScheduler")}>
                  <Seg<"on" | "off">
                    value={outputScheduler ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => setOutputScheduler(v === "on")}
                  />
                </Field>
                <Field label={t("settings.recordSessions")}>
                  <Seg<"on" | "off">
                    value={recordSessions ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => setRecordSessions(v === "on")}
                  />
                </Field>
                <div
                  style={{
                    marginTop: 8,
                    fontSize: "var(--ui-fs-xs)",
                    lineHeight: 1.5,
                    color: "var(--text-dim)",
                  }}
                >
                  {t("settings.recordSessionsHint")}
                </div>
                <Field label={t("settings.inputLatencyLog")}>
                  <Seg<"on" | "off">
                    value={inputLatencyLog ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => setInputLatencyLog(v === "on")}
                  />
                </Field>
                {inputLatencyLog && (
                  <Field label={t("settings.inputLatencyThreshold")}>
                    <Seg<string>
                      value={String(inputLatencyThresholdMs)}
                      options={INPUT_LATENCY_THRESHOLDS.map((ms) => [String(ms), `${ms} ms`] as [string, string])}
                      onChange={(v) => setInputLatencyThresholdMs(Number(v))}
                    />
                  </Field>
                )}
                <div
                  style={{
                    marginTop: 8,
                    fontSize: "var(--ui-fs-xs)",
                    lineHeight: 1.5,
                    color: "var(--text-dim)",
                  }}
                >
                  {t("settings.inputLatencyLogHint")}
                </div>
              </>
            )}

            {cat === "behavior" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div>
                  <SectionTitle>{t("settings.catBehavior")}</SectionTitle>
                  <Field label={t("settings.tabs")} hint={t("settings.tabsHint")}>
                    <Seg<"single" | "multi">
                      value={singleTabMode ? "single" : "multi"}
                      options={[
                        ["single", t("settings.tabSingle")],
                        ["multi", t("settings.tabMulti")],
                      ]}
                      onChange={(v) => setSingleTabMode(v === "single")}
                    />
                  </Field>
                  <Field label={t("settings.dynamicStatusFilter")} hint={t("settings.dynamicStatusFilterHint")}>
                    <Seg<"on" | "off">
                      value={dynamicStatusFilter ? "on" : "off"}
                      options={[
                        ["on", t("common.on")],
                        ["off", t("common.off")],
                      ]}
                      onChange={(v) => setDynamicStatusFilter(v === "on")}
                    />
                  </Field>
                  <Field label={t("tree.sortByActivity")} hint={t("tree.sortByActivityHint")}>
                    <Seg<"on" | "off">
                      value={sortByActivity ? "on" : "off"}
                      options={[
                        ["on", t("common.on")],
                        ["off", t("common.off")],
                      ]}
                      onChange={(v) => setSortByActivity(v === "on")}
                    />
                  </Field>
                  {singleTabMode && (
                    <Field label={t("settings.maxLiveTabs")} hint={t("settings.maxLiveTabsHint")}>
                      <Seg<string>
                        value={String(maxLiveTabs)}
                        options={MAX_LIVE_TABS_CHOICES.map((n) => [String(n), String(n)] as [string, string])}
                        onChange={(v) => setMaxLiveTabs(Number(v))}
                      />
                    </Field>
                  )}
                  <Field label={t("settings.spawnConfirm")} hint={t("settings.spawnConfirmHint")}>
                    <Seg<"on" | "off">
                      value={spawnConfirm ? "on" : "off"}
                      options={[
                        ["on", t("common.on")],
                        ["off", t("common.off")],
                      ]}
                      onChange={(v) => setSpawnConfirm(v === "on")}
                    />
                  </Field>
                  <Field label={t("settings.prConfirmBeforeCreate")} hint={t("settings.prConfirmBeforeCreateHint")}>
                    <Seg<"on" | "off">
                      value={prConfirmBeforeCreate ? "on" : "off"}
                      options={[
                        ["on", t("common.on")],
                        ["off", t("common.off")],
                      ]}
                      onChange={(v) => setPrConfirmBeforeCreate(v === "on")}
                    />
                  </Field>
                  <Field label={t("settings.deleteNativeAgentSession")} hint={t("settings.deleteNativeAgentSessionHint")}>
                    <Seg<"on" | "off">
                      value={deleteNativeAgentSession ? "on" : "off"}
                      options={[
                        ["on", t("common.on")],
                        ["off", t("common.off")],
                      ]}
                      onChange={(v) => setDeleteNativeAgentSession(v === "on")}
                    />
                  </Field>
                  <Field label={t("settings.usageAuto")}>
                    <Seg<"on" | "off">
                      value={usageAutoRefresh ? "on" : "off"}
                      options={[
                        ["on", t("common.on")],
                        ["off", t("common.off")],
                      ]}
                      onChange={(v) => setUsageAutoRefresh(v === "on")}
                    />
                  </Field>
                  {usageAutoRefresh && (
                    <Field label={t("settings.usageRefresh")}>
                      <Seg<string>
                        value={String(usageRefreshSec)}
                        options={[
                          ["30", "30s"],
                          ["60", "1m"],
                          ["120", "2m"],
                          ["300", "5m"],
                        ]}
                        onChange={(v) => setUsageRefreshSec(Number(v))}
                      />
                    </Field>
                  )}
                  <Field label={t("settings.autoContinue")}>
                    <Seg<"on" | "off">
                      value={autoContinueAtUsageLimit ? "on" : "off"}
                      options={[
                        ["on", t("common.on")],
                        ["off", t("common.off")],
                      ]}
                      onChange={(v) => setAutoContinueAtUsageLimit(v === "on")}
                    />
                  </Field>
                  <div
                    style={{
                      marginTop: 4,
                      marginBottom: 8,
                      fontSize: "var(--ui-fs-xs)",
                      lineHeight: 1.5,
                      color: "var(--text-dim)",
                    }}
                  >
                    {t("settings.autoContinueHint")}
                  </div>
                  <CleanImagesField />
                </div>
                <ReferenceContextPanel />
              </div>
            )}

            {cat === "agents" && <AgentsPanel />}

            {showPlugins && cat === "plugins" && (
              <PluginsPanel allowBuiltinDevLink={showBuiltinPluginDev} />
            )}

            {cat === "shortcuts" && <ShortcutsPanel />}

            {cat === "general" && (
              <>
                <SectionTitle>{t("settings.catGeneral")}</SectionTitle>
                <Field label={t("settings.language")}>
                  <LangSelect />
                </Field>
                <Field label={t("settings.setupWizard")} hint={t("settings.setupWizardHint")}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onClose();
                      openOnboardingWizard("appearance");
                    }}
                  >
                    {t("settings.setupWizardOpen")}
                  </Button>
                </Field>
                <ServerRegionField />
                <NetworkProxyField />
                <Field label={t("settings.sound")}>
                  <Seg<"on" | "off">
                    value={soundEnabled ? "on" : "off"}
                    options={[
                      ["on", t("common.on")],
                      ["off", t("common.off")],
                    ]}
                    onChange={(v) => {
                      if ((v === "on") !== soundEnabled) toggleSound();
                    }}
                  />
                </Field>
                <NotificationField />
                {!env.isDev && env.isMac && (env.isTauri || env.isElectron) && (
                  <Field label={t("settings.cliLabel")}>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-end",
                        gap: 6,
                      }}
                    >
                      <Button
                        type="button"
                        variant={cliStatus?.installed ? "outline" : "default"}
                        size="sm"
                        disabled={cliBusy || cliStatus === null}
                        onClick={async () => {
                          setCliBusy(true);
                          setCliError(null);
                          try {
                            const next = cliStatus?.installed
                              ? await platform.velaCommand.uninstall()
                              : await platform.velaCommand.install();
                            setCliStatus(next);
                          } catch (e) {
                            setCliError(String(e));
                            try {
                              setCliStatus(await platform.velaCommand.status());
                            } catch {
                              // Preserve the original state and first error.
                            }
                          } finally {
                            setCliBusy(false);
                          }
                        }}
                      >
                        {cliStatus?.installed
                          ? t("settings.cliUninstall")
                          : t("settings.cliInstall")}
                      </Button>
                      <span
                        style={{
                          maxWidth: 430,
                          color: cliError || cliStatus?.conflict ? "#e5484d" : "var(--text-dim)",
                          fontSize: "var(--ui-fs-xs)",
                          lineHeight: 1.45,
                          textAlign: "right",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {cliError
                          ? cliError
                          : cliStatus?.installed && cliStatus.path
                            ? t("settings.cliInstalledAt", cliStatus.path)
                            : cliStatus?.conflict
                              ? t("settings.cliConflict", cliStatus.conflict)
                              : t("settings.cliHint")}
                      </span>
                    </div>
                  </Field>
                )}
                {skillOn !== null && (
                  <Field label={t("settings.skillLabel")}>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-end",
                        gap: 6,
                      }}
                    >
                      <Button
                        type="button"
                        variant={skillOn ? "outline" : "default"}
                        size="sm"
                        onClick={async () => {
                          try {
                            await installVelaSkills();
                            setSkillOn(true);
                          } catch (e) {
                            console.error("vlx skill failed:", safeError(e));
                          }
                        }}
                      >
                        {skillOn ? t("settings.skillInstalled") : t("settings.skillInstall")}
                      </Button>
                      <span
                        style={{
                          maxWidth: 430,
                          color: "var(--text-dim)",
                          fontSize: "var(--ui-fs-xs)",
                          lineHeight: 1.45,
                          textAlign: "right",
                        }}
                      >
                        {t("settings.skillInvokeHint")}
                      </span>
                    </div>
                  </Field>
                )}
                {SHOW_GITEA_INTEGRATION && (
                  <>
                    <div style={{ height: 18 }} />
                    <GiteaIntegrationPanel />
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </Backdrop>
  );
}
