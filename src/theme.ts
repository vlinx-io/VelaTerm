//! Appearance (color scheme + Vlinx design tokens), switched through data-* attributes on documentElement.
//! - ThemeMode has three states: system follows the OS, plus explicit dark and light. system resolves to the
//!   current effective scheme.
//! - Vlinx visual tokens cover accent, density, paneStyle, dividerStyle, and navLayout, written as
//!   data-accent|density|pane|divider|nav.
//! xterm colors stay synchronized with the resolved scheme through the registry.

import type { ITheme } from "@xterm/xterm";
import { invoke, isTauri } from "./ipc/transport";
import { setXtermTheme } from "./terminal/registry";
import { accentTokens, chromeTokens, namedTheme, type DarkStyle, type LightStyle, type ThemeDef } from "./themes";

/** User-selected color-scheme mode; this is the persisted value. */
export type ThemeMode = "system" | "dark" | "light";
/** Effective scheme used for rendering; system resolves to one of these values. */
export type ResolvedTheme = "dark" | "light";
/** Legacy store name, equivalent to ThemeMode. */
export type Theme = ThemeMode;
export type { DarkStyle, LightStyle } from "./themes";

/** Accent color: 'auto' follows the scheme (dark→green, light→blue); other choices are fixed. */
export type AccentName = "green" | "blue" | "amber" | "violet";
export type AccentChoice = AccentName | "auto";
export const ACCENT_NAMES: readonly AccentName[] = ["green", "blue", "amber", "violet"];
export function sanitizeAccentName(value: unknown, fallback: AccentName): AccentName {
  return typeof value === "string" && (ACCENT_NAMES as readonly string[]).includes(value)
    ? (value as AccentName)
    : fallback;
}
/** Interface density. */
export type Density = "compact" | "regular" | "comfy";
/** Pane style: flush for seamless iTerm2-style panes, or card for rounded cards. */
export type PaneStyle = "flush" | "card";
/** Divider style: subtle is hairline-thin; visible is prominent. */
export type DividerStyle = "subtle" | "visible";
/** Sidebar layout: tree is standard; compact hides group icons and uses shorter rows. */
export type NavLayout = "tree" | "compact";
/** Active tab in the right-side Inspector. */
export type InspectorTab = "files" | "info" | "git" | "ports";
/** Settings dialog sections. Persisted so reopening Settings returns to the section last viewed. */
export const SETTINGS_TABS = [
  "appearance",
  "terminal",
  "conversation",
  "behavior",
  "advanced",
  "agents",
  "plugins",
  "shortcuts",
  "general",
] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** Vlinx visual settings: design tokens beyond the color scheme. */

export interface VisualSettings {
  /** Theme used in dark mode: "classic" or a named dark theme. */
  darkStyle: DarkStyle;
  /** Theme used in light mode: "classic" or a named light theme. */
  lightStyle: LightStyle;
  /** Accent color applied when rendering dark mode. */
  darkAccent?: AccentName;
  /** Accent color applied when rendering light mode. */
  lightAccent?: AccentName;
  /** Legacy shared accent choice kept for backward compatibility and Assist commands. */
  accent: AccentChoice;
  density: Density;
  paneStyle: PaneStyle;
  dividerStyle: DividerStyle;
  navLayout: NavLayout;
  /** UI font size in pixels. null follows density without an inline --ui-fs; a value overrides the density size inline. */
  uiFontSize: number | null;
  /** Interface face for menus, labels and lists; null keeps the stylesheet's --font-ui stack. */
  uiFontFamily: string | null;
  /** Monospace face for code, paths and diffs outside the terminal; null keeps --font-mono. */
  uiMonoFontFamily: string | null;
  chatFontFamily: string | null;
  /** Code blocks and tool output in conversations; null follows the interface monospace font. */
  chatCodeFontFamily: string | null;
  /** Conversation font size in pixels; null follows the active display-size preset. */
  chatFontSize: number | null;
  chatLineHeight: number;
  /** Conversation letter spacing in pixels; null picks the spacing tuned for the active face. */
  chatLetterSpacing: number | null;
}

/** Display names for the bundled default interface and monospace faces. */
export const DEFAULT_UI_FONT_NAME = "Inter";
export const DEFAULT_MONO_FONT_NAME = "JetBrains Mono";

/** Interface font size in pixels for each density preset, matching --ui-fs in vlinx.css. */
export const DEFAULT_UI_FONT_SIZE: Record<Density, number> = {
  compact: 12.5,
  regular: 13,
  comfy: 13.5,
};

/** Initial typography; terminal and conversation preferences are saved independently of density. */
export const DEFAULT_TERMINAL_FONT_SIZE = 13;
export const DEFAULT_CONVERSATION_FONT_SIZE = 13.5;
export const DEFAULT_TERMINAL_LINE_HEIGHT = 1.2;

export function normalizeTextSize(value: number, defaultValue = DEFAULT_TERMINAL_FONT_SIZE): number {
  return Number.isFinite(value) ? Math.max(10, Math.min(24, Math.round(value * 2) / 2)) : defaultValue;
}

/** Letter spacing used when the conversation shows the bundled Inter face, which reads cramped at small sizes. */
export const DEFAULT_CHAT_TRACKING = 0.2;
export const MIN_CHAT_TRACKING = -1;
export const MAX_CHAT_TRACKING = 2;

/** Clamp a saved letter spacing to the supported range in 0.1 px steps; anything unusable means automatic. */
export function normalizeLetterSpacing(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.max(MIN_CHAT_TRACKING, Math.min(MAX_CHAT_TRACKING, Math.round(value * 10) / 10));
}

/** Trim a saved font family; blank or non-string values mean the default face. */
export function normalizeFontFamily(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

export function normalizeTextLineHeight(value: number): number {
  return Number.isFinite(value) ? Math.max(1, Math.min(2, Math.round(value * 10) / 10)) : DEFAULT_TERMINAL_LINE_HEIGHT;
}

/**
 * Default monospace stack, kept in sync with --font-mono on :root in vlinx.css.
 * Add "VlxSymbols" before monospace because programming fonts commonly lack newer symbols such as the U+23F5 ⏵
 * media triangle. The embedded subset font (see styles/fonts.css) works offline without a system installation and
 * avoids missing-glyph boxes □. Keep system "Symbola" afterward as an additional optional fallback.
 */
const CJK_FALLBACK =
  '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC"';

/**
 * Monospace fonts that ship with the OS, tried before the CJK fallback.
 * Menlo and SF Mono cover macOS; "Cascadia Mono" and Consolas cover Windows, where neither exists. Cascadia Mono
 * carries braille U+2800-28FF, which the bundled JetBrains Mono webfont omits. Without a monospace fallback such
 * code points fall through to "Microsoft YaHei", a proportional font whose full-width glyphs overflow the fixed
 * xterm cell and smear box art into stripes.
 *
 * Box drawing U+2500-257F and block elements U+2580-259F are no longer left to these fallbacks: styles/fonts.css
 * serves them from JetBrains Mono itself. A fallback with a narrower advance (Consolas is 0.55 em against
 * JetBrains Mono's 0.6 em) leaves a letter-spacing seam after every block cell in xterm's DOM renderer.
 */
const SYS_MONO_FALLBACK = 'ui-monospace, "SF Mono", Menlo, "Cascadia Mono", Consolas';

export const DEFAULT_MONO_STACK =
  `"JetBrains Mono", ${SYS_MONO_FALLBACK}, "VlxSymbols", "Symbola", ${CJK_FALLBACK}, monospace`;

/**
 * Build a font-family string with fallbacks from a primary font name:
 * - empty → default stack (JetBrains Mono and others);
 * - contains a comma → return the user-supplied complete fallback chain unchanged;
 * - ordinary name → quote names containing spaces and append generic monospace fallbacks so a missing font never
 *   falls through to serif.
 */
export function fontStack(family: string | null | undefined): string {
  const f = family?.trim();
  if (!f) return DEFAULT_MONO_STACK;
  if (f.includes(",")) return f;
  const alreadyQuoted = (f.startsWith('"') && f.endsWith('"')) || (f.startsWith("'") && f.endsWith("'"));
  const quoted = alreadyQuoted ? f : /\s/.test(f) ? JSON.stringify(f) : f;
  return `${quoted}, ${SYS_MONO_FALLBACK}, "VlxSymbols", "Symbola", ${CJK_FALLBACK}, monospace`;
}

/** Proportional fallbacks after a chosen interface face, matching --font-ui in vlinx.css minus Inter. */
const UI_FALLBACK =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif, "Apple Color Emoji", "Segoe UI Emoji"';

/**
 * Build the interface font-family string. Same rules as fontStack, but a single name falls back to proportional
 * system and CJK faces, so an interface font without Chinese glyphs never drops to a monospace or bitmap face.
 * Returns null for the default so callers can remove the override and keep the stylesheet value.
 */
export function uiFontStack(family: string | null | undefined): string | null {
  const f = family?.trim();
  if (!f) return null;
  if (f.includes(",")) return f;
  const alreadyQuoted = (f.startsWith('"') && f.endsWith('"')) || (f.startsWith("'") && f.endsWith("'"));
  const quoted = alreadyQuoted ? f : /\s/.test(f) ? JSON.stringify(f) : f;
  return `${quoted}, ${UI_FALLBACK}`;
}

/** Match xterm's measured font height and device-pixel rounding, rather than CSS's em-based multiplier. */
function conversationLineHeight(family: string, size: number, multiplier: number): number {
  let height = 0;
  if (typeof OffscreenCanvas !== "undefined") {
    const ctx = new OffscreenCanvas(1, 1).getContext("2d");
    if (ctx) {
      ctx.font = `${size}px ${family}`;
      const metrics = ctx.measureText("W");
      height = metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
    }
  }
  if (!(height > 0)) {
    const probe = document.createElement("span");
    probe.textContent = "W";
    probe.style.cssText = "position:absolute;visibility:hidden;white-space:pre;line-height:normal;font-kerning:none";
    probe.style.fontFamily = family;
    probe.style.fontSize = `${size}px`;
    document.documentElement.append(probe);
    height = probe.offsetHeight || size;
    probe.remove();
  }
  const dpr = window.devicePixelRatio || 1;
  return Math.floor(Math.ceil(height * dpr) * multiplier) / dpr;
}

let chatTypography: { family: string; size: number; multiplier: number } | undefined;
let chatResizeListenerInstalled = false;
function refreshConversationLineHeight() {
  if (!chatTypography) return;
  const { family, size, multiplier } = chatTypography;
  document.documentElement.style.setProperty("--chat-line-height", `${conversationLineHeight(family, size, multiplier)}px`);
}

export function applyConversationTypography(s: VisualSettings) {
  // Line height is measured from this stack. Without a chosen font the text uses Inter from the stylesheet, while
  // the measurement stays on the monospace default so text and code keep one line rhythm.
  const customStack = uiFontStack(s.chatFontFamily);
  const measureFamily = customStack ?? DEFAULT_MONO_STACK;
  const size = s.chatFontSize == null ? DEFAULT_CONVERSATION_FONT_SIZE : normalizeTextSize(s.chatFontSize, DEFAULT_CONVERSATION_FONT_SIZE);
  const next = { family: measureFamily, size, multiplier: normalizeTextLineHeight(s.chatLineHeight) };
  chatTypography = next;
  const root = document.documentElement.style;
  const customText = !!customStack;
  if (customStack) root.setProperty("--chat-font", customStack);
  else root.removeProperty("--chat-font");
  // Without a chosen code face, --chat-code-font follows --font-mono, which the interface monospace setting drives.
  if (s.chatCodeFontFamily?.trim()) root.setProperty("--chat-code-font", fontStack(s.chatCodeFontFamily));
  else root.removeProperty("--chat-code-font");
  // Automatic spacing is tuned for Inter. The default text face follows the interface font, so a chosen
  // interface or conversation face keeps its own spacing.
  const tracking = normalizeLetterSpacing(s.chatLetterSpacing);
  if (tracking != null) root.setProperty("--chat-tracking", `${tracking}px`);
  else if (customText || s.uiFontFamily?.trim()) root.setProperty("--chat-tracking", "0px");
  else root.removeProperty("--chat-tracking");
  root.setProperty("--chat-fs", `${size}px`);
  refreshConversationLineHeight();
  // A bundled webfont may finish loading after initial appearance settings have been applied.
  document.fonts?.load(`${size}px ${measureFamily}`, "W").then(() => {
    if (chatTypography === next) refreshConversationLineHeight();
  }).catch(() => {});
  if (!chatResizeListenerInstalled) {
    window.addEventListener("resize", refreshConversationLineHeight);
    chatResizeListenerInstalled = true;
  }
}

export const XTERM_THEME: Record<ResolvedTheme, ITheme> = {
  // Match the background to Vlinx --bg-term and the foreground to --text so xterm blends with the shell.
  // Define separate 16-color ANSI palettes for light and dark schemes. Agents such as Claude render explicit
  // ANSI reds, greens, yellows, and grays; switching the entire palette avoids the washed-out contrast caused by
  // retaining a dark palette on a light background when only foreground/background change. Hues match project
  // design tokens (red~22, green~158, yellow~90, cyan~215, magenta~320), with brighter/lighter saturation on dark
  // backgrounds and darker values on light backgrounds for contrast.
  // selectionBackground must be explicit: xterm defaults to 30%-opaque white, which is invisible on a light
  // background and appears as if selection is broken. selectionInactiveBackground colors selections in unfocused
  // split panes; cursorAccent is the inverse text color inside a block cursor.
  dark: {
    background: "oklch(0.175 0.006 260)", foreground: "#e9eaeb", cursor: "#e9eaeb",
    cursorAccent: "#212327",
    selectionBackground: "#3a4f6e", selectionInactiveBackground: "#323c4e",
    black: "#9c9ea2", red: "#f0726b", green: "#4fc08d", yellow: "#e3c46a",
    blue: "#6aa0f7", magenta: "#d98fd0", cyan: "#5ec8d8", white: "#c9ccd1",
    brightBlack: "#bbbec2", brightRed: "#ff8a82", brightGreen: "#62d6a0",
    brightYellow: "#f2d585", brightBlue: "#86b4ff", brightMagenta: "#eaa6e0",
    brightCyan: "#79dcea", brightWhite: "#f3f4f5",
  },
  light: {
    // Keep pure #ffffff in lockstep with vlinx.css --bg-term (light).
    background: "#ffffff", foreground: "#3c3e42", cursor: "#3c3e42",
    cursorAccent: "#ffffff",
    selectionBackground: "#b8d2f5", selectionInactiveBackground: "#d8e2ef",
    black: "#2a2d33", red: "#c4332b", green: "#1f8a5f", yellow: "#9a7a16",
    blue: "#2f6bd6", magenta: "#a843a0", cyan: "#1f8390", white: "#b7bbc1",
    brightBlack: "#5a5f68", brightRed: "#d84840", brightGreen: "#2aa06f",
    brightYellow: "#b08f25", brightBlue: "#3f7ce6", brightMagenta: "#b955b0",
    brightCyan: "#2f96a3", brightWhite: "#1c1e22",
  },
};

/** Themes last applied for each mode. Module state so every terminal mount and the chrome read the same ones. */
let activeDarkStyle: DarkStyle = "classic";
let activeLightStyle: LightStyle = "classic";

/** The named theme painting a resolved mode, or null when that mode uses the classic look. */
function activeTheme(resolved: ResolvedTheme): ThemeDef | null {
  return namedTheme(resolved, resolved === "dark" ? activeDarkStyle : activeLightStyle);
}

/** Use the same palette for live terminals, newly mounted panes, and recording playback. */
export function xtermTheme(mode: ThemeMode): ITheme {
  const resolved = resolveTheme(mode);
  return activeTheme(resolved)?.terminal ?? XTERM_THEME[resolved];
}

/** Inline custom properties written by the last applyThemeChrome, so switching back to classic removes them. */
let appliedChromeProps: string[] = [];

/**
 * Paint the chrome for the resolved mode. A named theme writes its tokens and its accent preset inline on
 * documentElement, which outranks the `[data-theme]` and `[data-accent]` blocks; classic removes them again.
 * `data-dark-style` / `data-light-style` name the active themes for component styles that pin classic colors.
 */
function applyThemeChrome(resolved: ResolvedTheme) {
  const root = document.documentElement;
  root.dataset.darkStyle = activeDarkStyle;
  root.dataset.lightStyle = activeLightStyle;
  for (const prop of appliedChromeProps) root.style.removeProperty(prop);
  appliedChromeProps = [];
  const theme = activeTheme(resolved);
  if (!theme) return;
  const hue = (root.dataset.accent as AccentName | undefined) ?? effectiveAccent("auto", resolved);
  const tokens = { ...chromeTokens(theme), ...accentTokens(theme, hue) };
  for (const [prop, value] of Object.entries(tokens)) {
    root.style.setProperty(prop, value);
    appliedChromeProps.push(prop);
  }
}

const STORAGE_KEY = "vlx-theme";
const SYSTEM_QUERY = "(prefers-color-scheme: dark)";

/** Return the operating system's current light/dark scheme. */
export function getSystemTheme(): ResolvedTheme {
  return window.matchMedia(SYSTEM_QUERY).matches ? "dark" : "light";
}

/** Resolve a mode to the effective rendering scheme. */
export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === "system" ? getSystemTheme() : mode;
}

export function loadTheme(): ThemeMode {
  const v = localStorage.getItem(STORAGE_KEY);
  return v === "dark" || v === "light" || v === "system" ? v : "dark";
}

/** Resolve the 'auto' accent from the current scheme: dark→green, light→blue. */
export function effectiveAccent(
  accent: AccentChoice,
  resolved: ResolvedTheme,
): AccentName {
  if (accent === "auto") return resolved === "dark" ? "green" : "blue";
  return accent;
}

/** Resolve the active accent from independent dark/light preferences, falling back to the legacy accent choice. */
export function resolveVisualAccent(
  s: Pick<VisualSettings, "accent" | "darkAccent" | "lightAccent">,
  resolved: ResolvedTheme,
): AccentName {
  const perMode = resolved === "dark" ? s.darkAccent : s.lightAccent;
  if (perMode) return perMode;
  return effectiveAccent(s.accent, resolved);
}

/**
 * Match the native window chrome to the scheme. The app keeps the system title bar, and Windows paints it
 * light until DWM is told otherwise, so a dark UI carries a white strip above it. macOS paints the strip its
 * title bar occupies with the window's web background, so the same choice arrives there as the window frame
 * color. The mode goes
 * over as-is rather than the resolved scheme: `system` hands control back to the OS, which is what that mode
 * means, and pinning a value there would freeze the title bar the next time the OS scheme changed. The
 * resolved scheme rides along for macOS, which paints its strip by color and needs to know which one the page
 * shows under `system`; the window cannot tell it reliably. Linux ignores this, where the window theme is an
 * app-wide override rather than title-bar tinting.
 *
 * Only the desktop shell calls this. Remote/SSH windows are native windows too, but they run in browser
 * transport and cannot reach native commands; the backend applies the same value to every window it owns and
 * builds later ones with it, so they follow without asking.
 */
function parseCssColorToHex(value: string): string | null {
  const trimmed = value.trim();
  if (/^#([0-9a-f]{6})$/i.test(trimmed)) return trimmed;
  const match = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) return null;
  const hex = [match[1], match[2], match[3]]
    .map((n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0"))
    .join("");
  return `#${hex}`;
}

function syncNativeChrome(mode: ThemeMode, resolved: ResolvedTheme) {
  if (isTauri) {
    void invoke("set_native_theme", { mode, dark: resolved === "dark" }).catch(() => {
      /* Chrome tinting is cosmetic; an older backend without the command must not break theming. */
    });
  }
  const winOverlay = (window as unknown as {
    vlxNative?: { windowControls?: { setTitlebarOverlayTheme?: (opts: { dark: boolean; color?: string }) => Promise<void> } };
  }).vlxNative?.windowControls?.setTitlebarOverlayTheme;
  if (winOverlay) {
    // Read the live computed header background (falls back to default dark/light hex) so Electron Windows
    // titleBarOverlay stays flush with both classic and named themes.
    const titlebarEl = typeof document !== "undefined" ? document.querySelector(".titlebar") : null;
    const computedBg = titlebarEl
      ? getComputedStyle(titlebarEl).backgroundColor
      : typeof document !== "undefined"
        ? getComputedStyle(document.documentElement).getPropertyValue("--bg-2")
        : "";
    const color =
      parseCssColorToHex(computedBg) ??
      (resolved === "dark" ? "#23262b" : "#ffffff");
    void winOverlay({ dark: resolved === "dark", color }).catch(() => {});
  }
}

/** Apply a scheme: resolve it, write data-theme and color-scheme, persist the mode, and synchronize xterm colors. */
export function applyTheme(mode: ThemeMode, darkStyle: DarkStyle = "classic", lightStyle: LightStyle = "classic") {
  const resolved = resolveTheme(mode);
  activeDarkStyle = darkStyle;
  activeLightStyle = lightStyle;
  document.documentElement.dataset.theme = resolved;
  applyThemeChrome(resolved);
  // color-scheme drives how the user agent renders native in-page controls: checkboxes, radios, selects,
  // scrollbars, and form fields. index.html only seeds it from prefers-color-scheme, so without this line it
  // keeps following the OS for the window's lifetime and an explicit dark theme still draws light checkboxes
  // on a light-mode system. 'system' mode stays live because the media-query watcher re-runs applyTheme.
  document.documentElement.style.colorScheme = resolved;
  localStorage.setItem(STORAGE_KEY, mode);
  setXtermTheme(xtermTheme(mode));
  syncNativeChrome(mode, resolved);
}

/**
 * Apply Vlinx visual tokens beyond the color scheme to documentElement data-* attributes. Call after applyTheme
 * because the 'auto' accent relies on data-theme to resolve the effective scheme.
 */
export function applyVisual(s: VisualSettings) {
  const root = document.documentElement;
  const resolved = (root.dataset.theme as ResolvedTheme) || resolveTheme("system");
  activeDarkStyle = s.darkStyle;
  activeLightStyle = s.lightStyle;
  root.dataset.accent = resolveVisualAccent(s, resolved);
  // The accent picks which of the theme's hues the accent tokens take, so repaint after it is known.
  applyThemeChrome(resolved);
  setXtermTheme(xtermTheme(resolved));
  root.dataset.density = s.density;
  root.dataset.pane = s.paneStyle;
  root.dataset.divider = s.dividerStyle;
  root.dataset.nav = s.navLayout;

  // Write the UI font size inline on documentElement so it supersedes the --ui-fs tier selected by density, while
  // density still controls line height and spacing. An empty value removes the override.
  if (s.uiFontSize != null) root.style.setProperty("--ui-fs", `${s.uiFontSize}px`);
  else root.style.removeProperty("--ui-fs");
  // Overriding the two base stacks inline also moves everything derived from them on :root (--font-prose,
  // the default --chat-font and --chat-code-font). The terminal keeps its own font setting.
  const uiStack = uiFontStack(s.uiFontFamily);
  if (uiStack) root.style.setProperty("--font-ui", uiStack);
  else root.style.removeProperty("--font-ui");
  if (s.uiMonoFontFamily?.trim()) root.style.setProperty("--font-mono", fontStack(s.uiMonoFontFamily));
  else root.style.removeProperty("--font-mono");
  applyConversationTypography(s);
}

/** Listen for operating-system scheme changes and return an unsubscribe function. */
export function watchSystemTheme(cb: () => void): () => void {
  const mql = window.matchMedia(SYSTEM_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}
