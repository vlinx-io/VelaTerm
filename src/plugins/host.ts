//! Runtime frontend plugin loader, reactive registry, i18n dictionary bridge, and event dispatcher.

import { useContext, useMemo, useSyncExternalStore } from "react";
import { getLocale, t as hostTranslate, useI18nRevision, type Locale } from "../i18n";
import {
  listenPluginEvent,
  listenPluginsChanged,
  pluginInvoke,
  pluginList,
  pluginReadAsset,
  type PluginEventEnvelope,
  type PluginSummary,
} from "../ipc/plugins";
import { invoke as hostInvoke } from "../ipc/transport";
import { copyText as hostCopyText, loadFileBlob as hostLoadFileBlob, readFilePreview as hostReadFilePreview } from "../ipc/info";
import { isShareSurface } from "../ipc/shareBase";
import {
  cancelTransfer as hostCancelTransfer,
  getTransfers as hostGetTransfers,
  startDownload as hostStartDownload,
  startUpload as hostStartUpload,
  subscribeTransfers as hostSubscribeTransfers,
} from "../ipc/transfer";
import { registerDiagnosticCommands } from "../ipc/diagnosticSafety";
import { env, platform } from "../platform";
import { makePluginTabId, useTermStore } from "../store/termStore";
import { isVirtualProject, projectRoot, worktreeGroup } from "../types";
import {
  clearPluginSearchParams,
  extractPluginHrefState,
  pluginNavigate,
  pluginUrl,
  readPluginRoute,
  recordPluginParamKeys,
  usePluginLocation,
} from "./navigation";
import { registerPluginTranslator, syncEnabledPlugins } from "./enabledRegistry";
import type {
  PluginTranslateFn,
  VlxPluginHost,
  VlxPluginModule,
  VlxPluginOpenTabOptions,
  VlxPluginRegistration,
  VlxPluginRunningSession,
  VlxPluginTabContext,
  VlxPluginTabDescriptor,
  VlxPluginTabPatch,
} from "./sdk";
import { getPluginUiKit, initPluginSharedGlobals } from "./shared";
import { PluginSurfaceContext, type PluginSurfaceContextValue } from "./surfaceContext";

export { PluginSurfaceContext, type PluginSurfaceContextValue };

export interface LoadedPluginRuntime {
  pluginId: string;
  revision: number;
  registration: VlxPluginRegistration | null;
  locales: Partial<Record<Locale, Record<string, string>>>;
  loading: boolean;
  loadError: string | null;
  blobUrl: string | null;
  styleEl: HTMLStyleElement | null;
}

export interface HostedPluginTab {
  pluginId: string;
  tab: VlxPluginTabDescriptor;
}

interface HostSnapshot {
  plugins: PluginSummary[];
  loaded: Record<string, LoadedPluginRuntime>;
  badges: Record<string, number>;
  tabs: Record<string, VlxPluginTabDescriptor[]>;
  flatTabs: HostedPluginTab[];
  version: number;
}

let plugins: PluginSummary[] = [];
let loaded: Record<string, LoadedPluginRuntime> = {};
let badges: Record<string, number> = {};
let tabs: Record<string, VlxPluginTabDescriptor[]> = {};
let flatTabs: HostedPluginTab[] = [];
let version = 0;
let snapshot: HostSnapshot = { plugins, loaded, badges, tabs, flatTabs, version };
const listeners = new Set<() => void>();
const tabListeners = new Set<() => void>();
const eventSubs = new Map<string, Set<(payload: unknown) => void>>();
const localeFetchInFlight = new Set<string>();
const reloadingPlugins = new Set<string>();
let started = false;

function rebuildFlatTabs(): HostedPluginTab[] {
  const out: HostedPluginTab[] = [];
  for (const [pid, list] of Object.entries(tabs)) {
    for (const tab of list) out.push({ pluginId: pid, tab });
  }
  return out;
}

function emitStore(tabsChanged = false): void {
  version += 1;
  if (tabsChanged) flatTabs = rebuildFlatTabs();
  snapshot = { plugins, loaded, badges, tabs, flatTabs, version };
  for (const cb of listeners) cb();
  if (tabsChanged) {
    for (const cb of tabListeners) cb();
  }
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): HostSnapshot {
  return snapshot;
}

function eventKey(pluginId: string, eventName: string): string {
  return `${pluginId}\0${eventName}`;
}

function dispatchPluginEvent(env: PluginEventEnvelope): void {
  const subs = eventSubs.get(eventKey(env.pluginId, env.event));
  if (!subs) return;
  for (const cb of subs) {
    try {
      cb(env.payload);
    } catch (err) {
      console.error(`[plugin:${env.pluginId}] event handler failed:`, err);
    }
  }
}

function parsePluralBranches(body: string): Record<string, string> {
  const branches: Record<string, string> = {};
  let i = 0;
  const len = body.length;
  while (i < len) {
    while (i < len && /\s/.test(body[i])) i++;
    if (i >= len) break;
    const selStart = i;
    while (i < len && !/[\s{]/.test(body[i])) i++;
    const selector = body.slice(selStart, i);
    while (i < len && /\s/.test(body[i])) i++;
    if (!selector || body[i] !== "{") break;
    i++;
    let depth = 1;
    const textStart = i;
    while (i < len && depth > 0) {
      if (body[i] === "{") depth++;
      else if (body[i] === "}") depth--;
      i++;
    }
    if (depth === 0) {
      branches[selector] = body.slice(textStart, i - 1);
    }
  }
  return branches;
}

/** Interpolate `{0}`, `{0:lower[:locale]}`, and `{0, plural, ...}` placeholders inside plugin JSON translation strings. */
export function formatTemplate(template: string, args: Array<string | number>): string {
  if (args.length === 0 || !template.includes("{")) return template;
  let out = "";
  let i = 0;
  const len = template.length;
  while (i < len) {
    const open = template.indexOf("{", i);
    if (open === -1) {
      out += template.slice(i);
      break;
    }
    out += template.slice(i, open);
    let depth = 1;
    let j = open + 1;
    while (j < len && depth > 0) {
      if (template[j] === "{") depth++;
      else if (template[j] === "}") depth--;
      j++;
    }
    if (depth !== 0) {
      out += template.slice(open);
      break;
    }
    const expr = template.slice(open + 1, j - 1);
    const pluralMatch = /^(\d+)\s*,\s*plural\s*,([\s\S]+)$/.exec(expr);
    if (pluralMatch) {
      const idx = Number(pluralMatch[1]);
      if (idx >= 0 && idx < args.length) {
        const n = Number(args[idx]);
        const branches = parsePluralBranches(pluralMatch[2]);
        let chosen: string | undefined;
        if (Number.isFinite(n) && Object.prototype.hasOwnProperty.call(branches, `=${n}`)) {
          chosen = branches[`=${n}`];
        } else if (Number.isFinite(n) && ("few" in branches || "many" in branches)) {
          const abs = Math.abs(Math.trunc(n));
          const d = abs % 10;
          const h = abs % 100;
          if (d === 1 && h !== 11 && "one" in branches) chosen = branches.one;
          else if (d >= 2 && d <= 4 && (h < 12 || h > 14) && "few" in branches) chosen = branches.few;
          else chosen = branches.many ?? branches.other;
        } else if (n === 1 && "one" in branches) {
          chosen = branches.one;
        } else {
          chosen = branches.other ?? branches.one;
        }
        out += chosen !== undefined ? formatTemplate(chosen, args) : template.slice(open, j);
      } else {
        out += template.slice(open, j);
      }
    } else {
      const simpleMatch = /^(\d+)(?::lower(?::([a-zA-Z-]+))?)?$/.exec(expr);
      if (simpleMatch) {
        const idx = Number(simpleMatch[1]);
        if (idx >= 0 && idx < args.length) {
          const val = String(args[idx]);
          if (expr.includes(":lower") && val.length > 0) {
            const loc = simpleMatch[2];
            out += (loc ? val.charAt(0).toLocaleLowerCase(loc) : val.charAt(0).toLowerCase()) + val.slice(1);
          } else {
            out += val;
          }
        } else {
          out += template.slice(open, j);
        }
      } else {
        out += template.slice(open, j);
      }
    }
    i = j;
  }
  return out;
}

async function ensurePluginLocale(summary: PluginSummary, locale: Locale): Promise<void> {
  const localesDir = summary.ui?.localesDir;
  if (!localesDir) return;
  const rt = loaded[summary.id];
  if (!rt || rt.locales[locale]) return;
  const inflightKey = `${summary.id}:${summary.revision}:${locale}`;
  if (localeFetchInFlight.has(inflightKey)) return;
  localeFetchInFlight.add(inflightKey);
  try {
    const asset = await pluginReadAsset(summary.id, `${localesDir}/${locale}.json`);
    const dict = JSON.parse(asset.content) as Record<string, string>;
    const current = loaded[summary.id];
    if (current && current.revision === summary.revision) {
      loaded = {
        ...loaded,
        [summary.id]: {
          ...current,
          locales: { ...current.locales, [locale]: dict },
        },
      };
      emitStore();
    }
  } catch {
    // Missing optional locale falls back to English.
  } finally {
    localeFetchInFlight.delete(inflightKey);
  }
}

/** Synchronously translate a plugin key using the active interface language, falling back to English. */
export function translatePluginKey(
  pluginId: string,
  key: string,
  ...args: Array<string | number>
): string {
  const locale = getLocale();
  const rt = loaded[pluginId];
  const summary = plugins.find((p) => p.id === pluginId);
  if (summary && rt && locale !== "en" && !rt.locales[locale]) {
    void ensurePluginLocale(summary, locale);
  }
  const raw = rt?.locales[locale]?.[key] ?? rt?.locales.en?.[key] ?? key;
  return formatTemplate(raw, args);
}

const ALLOWED_HOST_COMMANDS = new Set([
  "git_draft_message",
  "git_draft_pull_request",
  "git_session_changes",
  "git_branch_list",
  "git_merge_preview",
  "git_merge_apply",
  "git_stage",
  "git_discard",
  "get_session_cwd",
  "list_dir",
  "list_roots",
  "copy_text",
  "reveal_path",
]);

function makePluginHost(pluginId: string): VlxPluginHost {
  const selectProject = (rootPath: string) => {
    const st = useTermStore.getState();
    const match = st.projects.find((p) => !isVirtualProject(p) && projectRoot(p) === rootPath);
    if (match) {
      st.selectSingle({ id: match.id, kind: "project" });
      st.setInspectTarget({ id: match.id, kind: "project" });
    }
    const href = pluginUrl(pluginId, undefined, { git: rootPath });
    if (href !== window.location.href) pluginNavigate(href);
  };
  const importProject = () => {
    void useTermStore.getState().importProject();
  };
  const createProject = () => {
    useTermStore.getState().setCreateProjectModalOpen(true);
  };
  const cloneProject = () => {
    useTermStore.getState().setCloneModalOpen(true);
  };

  return {
    pluginId,
    invoke: <T = unknown>(command: string, args: Record<string, unknown> = {}) =>
      pluginInvoke<T>(pluginId, command, args),
    callHost: <T = unknown>(command: string, args: Record<string, unknown> = {}) => {
      if (!ALLOWED_HOST_COMMANDS.has(command)) {
        return Promise.reject(new Error(`Host command '${command}' is not permitted for plugins.`));
      }
      return hostInvoke<T>(command, args);
    },
    listen: <T = unknown>(eventName: string, handler: (payload: T) => void) => {
      const key = eventKey(pluginId, eventName);
      let set = eventSubs.get(key);
      if (!set) {
        set = new Set();
        eventSubs.set(key, set);
      }
      const wrapped = handler as (payload: unknown) => void;
      set.add(wrapped);
      return () => {
        const s = eventSubs.get(key);
        if (!s) return;
        s.delete(wrapped);
        if (s.size === 0) eventSubs.delete(key);
      };
    },
    openTerminal: ({ shell, cwd, name, title }) => {
      void useTermStore.getState().newScratchTab({ shell, cwd, name: name ?? title });
    },
    openSession: (sessionId: string) => {
      clearPluginSearchParams();
      void useTermStore.getState().openSession(sessionId);
    },
    openDoc: (absPath: string) => {
      clearPluginSearchParams();
      useTermStore.getState().openDocTab(absPath);
    },
    openPath: (absPath: string) => platform.opener.openPath(absPath),
    pickDirectory: (opts) => platform.dialog.pickDirectory(opts),
    copyText: (text: string) => hostCopyText(text),
    readFilePreview: (absPath: string) => hostReadFilePreview(absPath),
    loadFileBlob: (absPath: string, isCancelled?: () => boolean) =>
      hostLoadFileBlob(absPath, undefined, isCancelled),
    openRightPanel: () => {
      const st = useTermStore.getState();
      if (st.rightCollapsed) st.toggleRight();
    },
    setTabs: (nextTabs: VlxPluginTabDescriptor[]) => {
      if (nextTabs.length === 0) {
        if (pluginId in tabs) {
          const copy = { ...tabs };
          delete copy[pluginId];
          tabs = copy;
          emitStore(true);
        }
        if (!reloadingPlugins.has(pluginId)) {
          useTermStore.getState().syncManagedPluginTabs(pluginId, [], false);
        }
        return;
      }
      tabs = { ...tabs, [pluginId]: nextTabs };
      emitStore(true);
      const routeActive = readPluginRoute(window.location.search)?.pluginId === pluginId;
      const syncItems = nextTabs.map((desc) => {
        const parsed = extractPluginHrefState(desc.href);
        return {
          subKey: desc.id,
          label: desc.label,
          tooltip: desc.tooltip,
          active: desc.active,
          href: desc.href,
          route: parsed.route,
          params: parsed.params,
          icon: desc.icon,
          dirty: desc.dirty,
          onActivate: desc.onActivate,
          onClose: desc.onClose,
          contextMenu: desc.contextMenu,
        };
      });
      useTermStore.getState().syncManagedPluginTabs(pluginId, syncItems, routeActive);
    },
    openTab: (opts: VlxPluginOpenTabOptions = {}) => {
      const subKey = opts.subKey || "main";
      const route = opts.route || "overview";
      const params = opts.params ?? {};
      recordPluginParamKeys(Object.keys(params));
      const shouldActivate = opts.activate !== false;
      const id = useTermStore.getState().upsertPluginTab({
        pluginId,
        subKey,
        managed: false,
        route,
        params,
        label: opts.label,
        tooltip: opts.tooltip,
        icon: opts.icon,
        dirty: opts.dirty,
        contextMenu: opts.contextMenu,
        activate: shouldActivate,
      });
      if (shouldActivate) {
        const href = pluginUrl(pluginId, route, params);
        if (href !== window.location.href) pluginNavigate(href);
      }
      return id;
    },
    updateTab: (subKey: string, patch: VlxPluginTabPatch) => {
      if (patch.params) recordPluginParamKeys(Object.keys(patch.params));
      useTermStore.getState().updatePluginTab(pluginId, subKey, patch);
    },
    closeTab: (subKey = "main") => {
      useTermStore.getState().closeTab(makePluginTabId(pluginId, subKey));
    },
    useTabContext: (): VlxPluginTabContext | null => {
      const surface = useContext(PluginSurfaceContext);
      if (!surface || surface.pluginId !== pluginId) return null;
      return {
        tabId: surface.tabId,
        subKey: surface.subKey,
        route: surface.route,
        params: surface.params,
        active: surface.active,
      };
    },
    useRunningSessions: (): VlxPluginRunningSession[] => {
      const sessions = useTermStore((s) => s.sessions);
      const runtimes = useTermStore((s) => s.runtimes);
      return useMemo(() => {
        const seen = new Set<string>();
        const out: VlxPluginRunningSession[] = [];
        for (const session of sessions) {
          const runtime = runtimes[session.id];
          const cwd = session.worktreePath || session.cwd || "";
          if (runtime?.status !== "running" || !cwd || seen.has(cwd)) continue;
          seen.add(cwd);
          out.push({
            id: session.id,
            name: session.name,
            kind: session.kind,
            cwd,
            working: runtime.agentState === "working",
          });
          if (out.length >= 8) break;
        }
        return out;
      }, [sessions, runtimes]);
    },
    setBadgeCount: (count: number) => {
      const normalized = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
      if ((badges[pluginId] ?? 0) === normalized) return;
      badges = { ...badges, [pluginId]: normalized };
      emitStore();
    },
    openExternal: (url) => platform.opener.openExternal(url),
    navigate: (subRoute) => {
      pluginNavigate(subRoute ? pluginUrl(pluginId, subRoute) : pluginUrl(null));
    },
    buildUrl: (params, subRoute) => pluginUrl(pluginId, subRoute, params),
    navigateParams: (params, replace = false) => {
      const href = pluginUrl(pluginId, undefined, params);
      if (href !== window.location.href) pluginNavigate(href, replace);
    },
    useRoute: () => {
      const surface = useContext(PluginSurfaceContext);
      const loc = usePluginLocation();
      if (surface && surface.pluginId === pluginId) return surface.route;
      const active = readPluginRoute(loc);
      return active && active.pluginId === pluginId ? active.route : null;
    },
    useLocationSearch: () => {
      const surface = useContext(PluginSurfaceContext);
      const loc = usePluginLocation();
      return surface && surface.pluginId === pluginId ? surface.search : loc;
    },
    useWorkspaceProjects: () => {
      const rawProjects = useTermStore((s) => s.projects);
      const selectedCwd = useTermStore((s) => {
        const target = s.inspectTarget;
        if (target?.kind === "project") {
          return projectRoot(s.projects.find((item) => item.id === target.id)) || "";
        }
        if (target?.kind === "group") {
          const group = s.groups.find((item) => item.id === target.id);
          return (
            (group ? worktreeGroup(s.groups, group.id)?.worktreePath : null) ||
            projectRoot(s.projects.find((item) => item.id === group?.projectId)) ||
            ""
          );
        }
        const sessionId = target?.kind === "session" ? target.id : s.activeSessionId;
        const session = sessionId ? s.sessions.find((item) => item.id === sessionId) ?? s.ephemeralSessions[sessionId] : undefined;
        if (session) {
          return (
            session.worktreePath ||
            session.cwd ||
            projectRoot(s.projects.find((item) => item.id === session.projectId)) ||
            ""
          );
        }
        return s.projects.map((p) => projectRoot(p)).find(Boolean) || "";
      });
      const projectsList = useMemo(
        () =>
          rawProjects
            .filter((p) => !isVirtualProject(p) && Boolean(projectRoot(p)))
            .map((p) => ({
              id: p.id,
              name: p.name,
              rootPath: p.rootPath,
              collectionId: p.collectionId ?? null,
            })),
        [rawProjects],
      );
      return useMemo(
        () => ({
          projects: projectsList,
          activeProjectRoot: selectedCwd,
          selectProject,
          importProject,
          createProject,
          cloneProject,
        }),
        [projectsList, selectedCwd],
      );
    },
    useT: (): PluginTranslateFn => {
      // Subscribe only to host i18n revisions and this plugin's dictionary map (not tab/badge churn).
      const i18nRev = useI18nRevision();
      const pluginLocales = useSyncExternalStore(
        subscribe,
        () => loaded[pluginId]?.locales,
        () => loaded[pluginId]?.locales,
      );
      return useMemo(
        () => (key, ...args) => translatePluginKey(pluginId, key, ...args),
        [i18nRev, pluginLocales],
      );
    },
    useHostT: (): PluginTranslateFn => {
      const i18nRev = useI18nRevision();
      return useMemo(
        () => (key, ...args) =>
          (hostTranslate as unknown as (k: string, ...a: Array<string | number>) => string)(key, ...args),
        [i18nRev],
      );
    },
    t: (key, ...args) => translatePluginKey(pluginId, key, ...args),
    hostT: (key, ...args) =>
      (hostTranslate as unknown as (k: string, ...a: Array<string | number>) => string)(key, ...args),
    getLocale,
    transfers: {
      getTransfers: hostGetTransfers,
      subscribeTransfers: hostSubscribeTransfers,
      startUpload: hostStartUpload,
      startDownload: hostStartDownload,
      cancelTransfer: hostCancelTransfer,
    },
    env: {
      isMac: env.isMac,
      isBrowser: env.isBrowser,
      isRemoteWindow: env.isRemoteWindow,
      hasNativeHost: env.hasNativeHost,
      isShareSurface,
      droppedPaths: (transfer: DataTransfer) => platform.dialog.droppedPaths(transfer),
    },
    ui: getPluginUiKit(),
  };
}

function unloadPlugin(pluginId: string, clearRoute = true): void {
  const prev = loaded[pluginId];
  if (!prev) return;
  if (!clearRoute) reloadingPlugins.add(pluginId);
  try {
    prev.registration?.dispose?.();
  } catch (err) {
    console.error(`[plugin:${pluginId}] dispose failed:`, err);
  } finally {
    if (!clearRoute) reloadingPlugins.delete(pluginId);
  }
  if (prev.blobUrl) URL.revokeObjectURL(blobUrlSafe(prev.blobUrl));
  if (prev.styleEl) prev.styleEl.remove();
  const next = { ...loaded };
  delete next[pluginId];
  loaded = next;
  if (pluginId in tabs) {
    const nextTabs = { ...tabs };
    delete nextTabs[pluginId];
    tabs = nextTabs;
    flatTabs = rebuildFlatTabs();
    for (const cb of tabListeners) cb();
  }
  if (clearRoute) {
    useTermStore.getState().closePluginTabsByPlugin(pluginId);
    clearPluginSearchParams(pluginId);
  }
}

function blobUrlSafe(url: string): string {
  return url;
}

async function loadPluginUi(summary: PluginSummary): Promise<void> {
  const ui = summary.ui;
  if (!ui) return;

  initPluginSharedGlobals();

  if (ui.diagnosticRedactedCommands.length > 0) {
    registerDiagnosticCommands(ui.diagnosticRedactedCommands);
  }

  const prev = loaded[summary.id];
  if (prev) {
    if (prev.revision === summary.revision && (prev.registration || prev.loading)) {
      return;
    }
    // Keep the active ?plugin=<id> route intact during hot-reload or overwrite upgrade so the
    // currently open plugin screen remounts seamlessly in place.
    unloadPlugin(summary.id, false);
  }

  loaded = {
    ...loaded,
    [summary.id]: {
      pluginId: summary.id,
      revision: summary.revision,
      registration: null,
      locales: {},
      loading: true,
      loadError: null,
      blobUrl: null,
      styleEl: null,
    },
  };
  emitStore();

  let blobUrl: string | null = null;
  let styleEl: HTMLStyleElement | null = null;
  try {
    const locales: Partial<Record<Locale, Record<string, string>>> = {};
    if (ui.localesDir) {
      try {
        const enAsset = await pluginReadAsset(summary.id, `${ui.localesDir}/en.json`);
        locales.en = JSON.parse(enAsset.content) as Record<string, string>;
      } catch {
        // Optional English dictionary.
      }
      const activeLocale = getLocale();
      if (activeLocale !== "en") {
        try {
          const locAsset = await pluginReadAsset(summary.id, `${ui.localesDir}/${activeLocale}.json`);
          locales[activeLocale] = JSON.parse(locAsset.content) as Record<string, string>;
        } catch {
          // Fallback to English.
        }
      }
    }

    if (ui.style && typeof document !== "undefined") {
      const cssAsset = await pluginReadAsset(summary.id, ui.style);
      styleEl = document.createElement("style");
      styleEl.dataset.vlxPlugin = summary.id;
      styleEl.dataset.vlxPluginRev = String(summary.revision);
      styleEl.textContent = cssAsset.content;
      document.head.appendChild(styleEl);
    }

    const entryAsset = await pluginReadAsset(summary.id, ui.entry);
    const blob = new Blob([entryAsset.content], { type: "text/javascript" });
    blobUrl = URL.createObjectURL(blob);
    const mod = (await import(/* @vite-ignore */ blobUrl)) as VlxPluginModule;
    if (typeof mod?.activate !== "function") {
      throw new Error("Plugin entry module must export an activate(host) function.");
    }

    // Store locales before activate so initial render reads translated strings immediately.
    loaded = {
      ...loaded,
      [summary.id]: {
        pluginId: summary.id,
        revision: summary.revision,
        registration: null,
        locales,
        loading: true,
        loadError: null,
        blobUrl,
        styleEl,
      },
    };
    const registration = await mod.activate(makePluginHost(summary.id));

    // Abort if a newer revision replaced this load while awaiting activate().
    if (loaded[summary.id]?.revision !== summary.revision) {
      registration.dispose?.();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      if (styleEl) styleEl.remove();
      return;
    }

    loaded = {
      ...loaded,
      [summary.id]: {
        pluginId: summary.id,
        revision: summary.revision,
        registration,
        locales,
        loading: false,
        loadError: null,
        blobUrl,
        styleEl,
      },
    };
    emitStore();
  } catch (err) {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    if (styleEl) styleEl.remove();
    const message = err instanceof Error ? err.message : String(err);
    loaded = {
      ...loaded,
      [summary.id]: {
        pluginId: summary.id,
        revision: summary.revision,
        registration: null,
        locales: {},
        loading: false,
        loadError: message,
        blobUrl: null,
        styleEl: null,
      },
    };
    emitStore();
  }
}

/** Visibility and runtime switch for the dynamic plugin host. */
export const PLUGINS_ENABLED = true;

export async function refreshPlugins(): Promise<void> {
  if (!PLUGINS_ENABLED) return;
  try {
    const next = await pluginList();
    plugins = next;
    syncEnabledPlugins(next.filter((p) => p.enabled).map((p) => p.id));
    registerPluginTranslator(translatePluginKey);
    const enabledIds = new Set(next.filter((p) => p.enabled && p.ui).map((p) => p.id));
    for (const id of Object.keys(loaded)) {
      if (!enabledIds.has(id)) {
        unloadPlugin(id);
      }
    }
    emitStore();
    await Promise.all(
      next.filter((p) => p.enabled && p.ui).map((p) => loadPluginUi(p)),
    );
  } catch {
    // Backend without plugin support or transient reconnect; keep current state.
  }
}

/** Boot the frontend plugin host once during application startup. */
export function initPluginHost(): void {
  if (!PLUGINS_ENABLED || started) return;
  started = true;
  initPluginSharedGlobals();
  void refreshPlugins();
  void listenPluginsChanged(() => {
    void refreshPlugins();
  });
  void listenPluginEvent((ev) => {
    dispatchPluginEvent(ev);
  });
}

export function usePlugins(): PluginSummary[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).plugins;
}

export function useLoadedPlugin(pluginId: string | null): LoadedPluginRuntime | null {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return pluginId ? snap.loaded[pluginId] ?? null : null;
}

export function useRailPlugins(): PluginSummary[] {
  const list = usePlugins();
  return list.filter((p) => p.enabled && Boolean(p.ui?.rail));
}

export function isProjectsSidebarMode(mode?: string | null): boolean {
  return mode === "projects" || mode === "project-files";
}

export function pluginSidebarMode(section: unknown): "custom" | "projects" | "project-files" | null {
  if (typeof section !== "string" || !section.startsWith("plugin:")) return null;
  const id = section.slice("plugin:".length);
  const p = plugins.find((x) => x.id === id && x.enabled);
  return p?.ui?.rail?.sidebarMode ?? null;
}

export function isProjectsPluginSection(section: unknown): string | null {
  if (typeof section !== "string" || !section.startsWith("plugin:")) return null;
  const id = section.slice("plugin:".length);
  const p = plugins.find((x) => x.id === id && x.enabled);
  return isProjectsSidebarMode(p?.ui?.rail?.sidebarMode) ? id : null;
}

export function usePluginBadgeCount(pluginId: string): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).badges[pluginId] ?? 0;
}

export function isPluginEnabled(pluginId: string): boolean {
  return plugins.some((p) => p.id === pluginId && p.enabled);
}

export function getPluginTabs(): HostedPluginTab[] {
  return flatTabs;
}

export function subscribePluginTabs(cb: () => void): () => void {
  tabListeners.add(cb);
  return () => {
    tabListeners.delete(cb);
  };
}

export function usePluginTabs(): HostedPluginTab[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot).flatTabs;
}

export function pluginHasManagedTabs(pluginId: string): boolean {
  return (tabs[pluginId]?.length ?? 0) > 0;
}

export function pluginRouteHidesRightPanel(search: string): boolean {
  const active = readPluginRoute(search);
  if (!active) return false;
  const p = plugins.find((x) => x.id === active.pluginId && x.enabled);
  return Boolean(p?.ui?.centerPage?.hidesRightPanel);
}
