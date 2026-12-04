//! Full-screen 4-step first-run onboarding wizard (Open Design Option 1a):
//! 1. Welcome & Theme (defaults to Dark + Emerald Green when unset; mode, mini-window theme cards, dual-mode accents)
//! 2. Typography (UI, terminal, and conversation fonts & sizes)
//! 3. Import Agent Projects (auto-discovery across native AI agent histories + manual folder picker)
//! 4. Ready & Launchpad (installed AI agents overview + one-click resume / new session / enter workspace)

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FolderPlus,
  Globe,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
} from "lucide-react";
import Icons from "../../components/Icons";
import Select, { type SelectOption } from "../../components/Select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAgentRuntimeCatalog } from "../../hooks/useAgentRuntime";
import { useSuspendNativeViews } from "../../hooks/nativeViewSuspend";
import {
  dateLocale,
  detectSystemLocale,
  getLangChoice,
  LOCALE_NAMES,
  LOCALES,
  setLang,
  useT,
  type LangChoice,
} from "../../i18n";
import { mapBackendError } from "../../ipc/backendError";
import { markOnboardingCompleted } from "../../ipc/onboarding";
import { pushSetting } from "../../ipc/settingsSync";
import {
  discoverAgentProjects,
  importAgentProjects,
  type BatchProjectImportResult,
  type DiscoveredAgentProject,
  type HistoricalSession,
} from "../../ipc/tree";
import { useTermStore } from "../../store/termStore";
import {
  ACCENT_NAMES,
  DEFAULT_CONVERSATION_FONT_SIZE,
  DEFAULT_MONO_FONT_NAME,
  DEFAULT_TERMINAL_FONT_SIZE,
  DEFAULT_UI_FONT_NAME,
  DEFAULT_UI_FONT_SIZE,
  resolveTheme,
  type AccentName,
  type DarkStyle,
  type LightStyle,
  type Theme,
} from "../../theme";
import { DARK_THEMES, LIGHT_THEMES, type ThemeDef } from "../../themes";
import { isVirtualProject, type Session, type SessionKind } from "../../types";
import { openNewSession } from "../NewSession/navigation";
import { kindLabel } from "../sessionMenuShared";
import { kindIconEl } from "../sessionViewers/sessionMeta";
import { FontSelect, useFontCatalog } from "../TitleBar/FontSelect";
import {
  closeOnboardingRoute,
  navigateOnboarding,
  ONBOARDING_STEPS,
  type OnboardingStep,
} from "./navigation";
import { WorkbenchPreview, type PreviewProjectItem } from "./WorkbenchPreview";
import "./onboarding.css";

const SESSION_LIMIT_OPTIONS = ["10", "5", "all"] as const;
type SessionLimitChoice = (typeof SESSION_LIMIT_OPTIONS)[number];

function sessionKey(s: Pick<HistoricalSession, "kind" | "agentSessionId">): string {
  return `${s.kind}:${s.agentSessionId}`;
}

function projectSessions(proj: DiscoveredAgentProject): HistoricalSession[] {
  return proj.sessions ?? proj.recentSessions ?? [];
}

function buildDefaultSessionsByDir(
  projects: DiscoveredAgentProject[],
  agents: Set<SessionKind>,
  limitChoice: SessionLimitChoice,
): Record<string, Set<string>> {
  const limit = limitChoice === "all" ? Number.POSITIVE_INFINITY : Number(limitChoice);
  const next: Record<string, Set<string>> = {};
  for (const proj of projects) {
    const picked = projectSessions(proj)
      .filter((s) => !s.imported && agents.has(s.kind))
      .slice(0, limit)
      .map(sessionKey);
    next[proj.directory] = new Set(picked);
  }
  return next;
}

/** Featured first-class agent ordering for Step 4's installed agents summary. */
const AGENT_DISPLAY_ORDER: SessionKind[] = [
  "antigravity",
  "claude",
  "codex",
  "opencode",
  "cursor",
  "copilot",
  "kiro",
  "deepseek",
  "pi",
  "omp",
  "zcode",
  "cline",
  "kimi",
  "grok",
  "crush",
  "zoo",
];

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
} as const satisfies Record<AccentName, string>;

interface ThemeSwatchCard {
  id: string;
  label: string;
  bg: string;
  sidebar: string;
  surface: string;
  border: string;
  fg: string;
  dots: [string, string, string];
}

function buildDarkSwatches(classicLabel: string): ThemeSwatchCard[] {
  return [
    {
      id: "classic",
      label: classicLabel,
      bg: "#18181b",
      sidebar: "#1f2026",
      surface: "#31323b",
      border: "#3f3f46",
      fg: "#e4e4e7",
      dots: ["#10b981", "#60a5fa", "#f59e0b"],
    },
    ...(Object.entries(DARK_THEMES) as [string, ThemeDef][]).map(([id, def]) => ({
      id,
      label: def.label,
      bg: def.terminal.background,
      sidebar: def.chrome?.["--bg-1"] ?? def.terminal.black,
      surface: def.chrome?.["--bg-2"] ?? def.terminal.selectionBackground,
      border: def.chrome?.["--border-strong"] ?? def.terminal.brightBlack,
      fg: def.terminal.foreground,
      dots: [def.terminal.brightGreen, def.terminal.brightBlue, def.terminal.brightYellow] as [
        string,
        string,
        string,
      ],
    })),
  ];
}

function buildLightSwatches(classicLabel: string): ThemeSwatchCard[] {
  return [
    {
      id: "classic",
      label: classicLabel,
      bg: "#ffffff",
      sidebar: "#f8fafc",
      surface: "#e4e4e7",
      border: "#d4d4d8",
      fg: "#18181b",
      dots: ["#059669", "#2563eb", "#d97706"],
    },
    ...(Object.entries(LIGHT_THEMES) as [string, ThemeDef][]).map(([id, def]) => ({
      id,
      label: def.label,
      bg: def.terminal.background,
      sidebar: def.terminal.selectionInactiveBackground,
      surface: def.terminal.selectionBackground,
      border: def.terminal.selectionBackground,
      fg: def.terminal.foreground,
      dots: [def.terminal.green, def.terminal.blue, def.terminal.yellow] as [string, string, string],
    })),
  ];
}

function formatShortDate(ms: number): string {
  if (!ms || ms <= 0) return "";
  try {
    return new Intl.DateTimeFormat(dateLocale(), {
      month: "short",
      day: "numeric",
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

function StepSizeControl({
  value,
  defaultValue,
  min,
  max,
  stepSize,
  auto,
  autoVar = "--ui-fs",
  label,
  onChange,
}: {
  value: number | null;
  defaultValue: number;
  min: number;
  max: number;
  stepSize: number;
  auto?: boolean;
  autoVar?: string;
  label: string;
  onChange: (next: number | null) => void;
}) {
  const t = useT();
  const resolveAuto = () => {
    if (!auto) return defaultValue;
    const computed = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(autoVar));
    return Number.isFinite(computed) ? computed : defaultValue;
  };
  const effectiveDefault = resolveAuto();
  const display = `${value ?? effectiveDefault}px`;
  const step = (delta: number) => {
    const base = value ?? resolveAuto();
    onChange(Math.max(min, Math.min(max, Math.round((base + delta * stepSize) * 10) / 10)));
  };
  return (
    <div role="group" aria-label={label} className="onb-stepper-ctrl">
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => step(-1)}
        title={t("settings.fontSmaller")}
        aria-label={t("settings.fontSmaller")}
      >
        −
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => onChange(auto ? null : defaultValue)}
        title={t("settings.fontReset")}
        className="onb-stepper-val"
      >
        {display}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        onClick={() => step(1)}
        title={t("settings.fontLarger")}
        aria-label={t("settings.fontLarger")}
      >
        +
      </Button>
    </div>
  );
}

export function OnboardingWizard({
  explicitRoute,
  routeStep,
}: {
  explicitRoute: boolean;
  routeStep: OnboardingStep;
}) {
  // Suspend native browser child WebViews while the full-screen wizard is open.
  useSuspendNativeViews(true);

  const t = useT();
  const [localStep, setLocalStep] = useState<OnboardingStep>(routeStep);
  const step: OnboardingStep = explicitRoute ? routeStep : localStep;
  const stepIndex = ONBOARDING_STEPS.indexOf(step);

  const goToStep = useCallback(
    (next: OnboardingStep) => {
      setLocalStep(next);
      if (explicitRoute) navigateOnboarding(true, next);
    },
    [explicitRoute],
  );

  // Store state & actions.
  const theme = useTermStore((s) => s.theme);
  const setTheme = useTermStore((s) => s.setTheme);
  const darkStyle = useTermStore((s) => s.darkStyle);
  const setDarkStyle = useTermStore((s) => s.setDarkStyle);
  const lightStyle = useTermStore((s) => s.lightStyle);
  const setLightStyle = useTermStore((s) => s.setLightStyle);
  const darkAccent = useTermStore((s) => s.darkAccent);
  const setDarkAccent = useTermStore((s) => s.setDarkAccent);
  const lightAccent = useTermStore((s) => s.lightAccent);
  const setLightAccent = useTermStore((s) => s.setLightAccent);
  const density = useTermStore((s) => s.density);
  const uiFontFamily = useTermStore((s) => s.uiFontFamily);
  const setUiFontFamily = useTermStore((s) => s.setUiFontFamily);
  const setUiMonoFontFamily = useTermStore((s) => s.setUiMonoFontFamily);
  const uiFontSize = useTermStore((s) => s.uiFontSize);
  const setUiFontSize = useTermStore((s) => s.setUiFontSize);
  const termFontFamily = useTermStore((s) => s.termFontFamily);
  const setTermFontFamily = useTermStore((s) => s.setTermFontFamily);
  const termFontSize = useTermStore((s) => s.termFontSize);
  const setTermFontSize = useTermStore((s) => s.setTermFontSize);
  const chatFontSize = useTermStore((s) => s.chatFontSize);
  const setChatFontSize = useTermStore((s) => s.setChatFontSize);
  const resetUiTypography = useTermStore((s) => s.resetUiTypography);
  const projects = useTermStore((s) => s.projects);
  const importProject = useTermStore((s) => s.importProject);
  const loadTree = useTermStore((s) => s.loadTree);
  const openSession = useTermStore((s) => s.openSession);

  const resolvedMode = resolveTheme(theme);
  const fonts = useFontCatalog();
  const { items: runtimeItems, loading: runtimeLoading } = useAgentRuntimeCatalog(false);

  // Language switcher.
  const [langChoice, setLangChoice] = useState<LangChoice>(() => getLangChoice());
  const systemLangName = LOCALE_NAMES[detectSystemLocale()];
  const langOptions: SelectOption<LangChoice>[] = useMemo(
    () => [
      { value: "auto", label: t("settings.fontAutoWithValue", systemLangName) },
      ...LOCALES.map((loc) => ({ value: loc as LangChoice, label: LOCALE_NAMES[loc] })),
    ],
    [systemLangName, t],
  );

  // Step 3: Native agent project discovery state (prefetched on mount for zero wait).
  const [discovered, setDiscovered] = useState<DiscoveredAgentProject[]>([]);
  const [discoverLoading, setDiscoverLoading] = useState(true);
  const [discoverError, setDiscoverError] = useState("");
  const [selectedAgents, setSelectedAgents] = useState<Set<SessionKind>>(() => new Set());
  const [selectedDirs, setSelectedDirs] = useState<Set<string>>(() => new Set());
  const [selectedSessionsByDir, setSelectedSessionsByDir] = useState<Record<string, Set<string>>>({});
  const [selectionInitialized, setSelectionInitialized] = useState(false);
  const [projectQuery, setProjectQuery] = useState("");
  const [includeSessions, setIncludeSessions] = useState(true);
  const [sessionLimit, setSessionLimit] = useState<SessionLimitChoice>("10");
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [importSummary, setImportSummary] = useState<BatchProjectImportResult | null>(null);
  const [manualAddedCount, setManualAddedCount] = useState(0);

  const scanProjects = useCallback(async (resetSelection = false) => {
    setDiscoverLoading(true);
    setDiscoverError("");
    try {
      const result = await discoverAgentProjects();
      setDiscovered(result.projects);
      const allKinds = new Set<SessionKind>();
      for (const proj of result.projects) {
        for (const kind of proj.agents) allKinds.add(kind);
        for (const s of projectSessions(proj)) allKinds.add(s.kind);
      }
      if (resetSelection || !selectionInitialized) {
        setSelectedAgents(allKinds);
        // Pre-select up to 5 most recently active non-imported projects so the user can import in 1 click.
        const initialProjects = result.projects
          .filter((p) => !p.imported)
          .slice(0, 5);
        setSelectedDirs(new Set(initialProjects.map((p) => p.directory)));
        setSelectedSessionsByDir(buildDefaultSessionsByDir(result.projects, allKinds, sessionLimit));
        setSelectionInitialized(true);
      }
    } catch (e) {
      setDiscoverError(mapBackendError(e instanceof Error ? e.message : String(e)));
    } finally {
      setDiscoverLoading(false);
    }
  }, [selectionInitialized, sessionLimit]);

  useEffect(() => {
    void scanProjects(false);
    // Run initial discovery once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const discoveredAgents = useMemo(() => {
    const counts = new Map<SessionKind, { projectCount: number; sessionCount: number }>();
    for (const proj of discovered) {
      const seenInProj = new Set<SessionKind>();
      for (const s of projectSessions(proj)) {
        const entry = counts.get(s.kind) ?? { projectCount: 0, sessionCount: 0 };
        entry.sessionCount += 1;
        if (!seenInProj.has(s.kind)) {
          entry.projectCount += 1;
          seenInProj.add(s.kind);
        }
        counts.set(s.kind, entry);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => {
        const idxA = AGENT_DISPLAY_ORDER.indexOf(a[0]);
        const idxB = AGENT_DISPLAY_ORDER.indexOf(b[0]);
        if (idxA !== idxB) return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
        return b[1].sessionCount - a[1].sessionCount;
      })
      .map(([kind, meta]) => ({ kind, ...meta }));
  }, [discovered]);

  const allAgentsSelected =
    discoveredAgents.length > 0 && discoveredAgents.every((a) => selectedAgents.has(a.kind));

  const agentFilterOptions: SelectOption<SessionKind>[] = useMemo(
    () =>
      discoveredAgents.map((item) => ({
        value: item.kind,
        label: kindLabel(item.kind),
        icon: kindIconEl(item.kind, 14),
        hint: String(item.sessionCount),
      })),
    [discoveredAgents],
  );

  const selectedAgentList = useMemo(
    () => discoveredAgents.filter((a) => selectedAgents.has(a.kind)).map((a) => a.kind),
    [discoveredAgents, selectedAgents],
  );

  const agentFilterSummary = allAgentsSelected
    ? `${t("onboarding.agentFilterAll")} (${discoveredAgents.length})`
    : selectedAgents.size === 0
      ? `0 / ${discoveredAgents.length}`
      : undefined;

  const applyAgentSelection = useCallback(
    (nextAgents: Set<SessionKind>) => {
      setSelectedAgents(nextAgents);
      setSelectedSessionsByDir(buildDefaultSessionsByDir(discovered, nextAgents, sessionLimit));
    },
    [discovered, sessionLimit],
  );

  const handleSessionLimitChange = (nextLimit: SessionLimitChoice) => {
    setSessionLimit(nextLimit);
    setSelectedSessionsByDir(buildDefaultSessionsByDir(discovered, selectedAgents, nextLimit));
  };

  const matchingSessionsOf = useCallback(
    (proj: DiscoveredAgentProject): HistoricalSession[] =>
      projectSessions(proj).filter((s) => selectedAgents.has(s.kind)),
    [selectedAgents],
  );

  const visibleProjects = useMemo(() => {
    const q = projectQuery.trim().toLocaleLowerCase();
    return discovered.filter((p) => {
      const matching = matchingSessionsOf(p);
      if (discoveredAgents.length > 0 && matching.length === 0) return false;
      if (!q) return true;
      return (
        p.name.toLocaleLowerCase().includes(q) ||
        p.directory.toLocaleLowerCase().includes(q) ||
        matching.some(
          (s) =>
            kindLabel(s.kind).toLocaleLowerCase().includes(q) ||
            s.title.toLocaleLowerCase().includes(q),
        )
      );
    });
  }, [discovered, discoveredAgents.length, matchingSessionsOf, projectQuery]);

  const isProjectSelectable = useCallback(
    (p: DiscoveredAgentProject): boolean =>
      !p.imported || (includeSessions && matchingSessionsOf(p).some((s) => !s.imported)),
    [includeSessions, matchingSessionsOf],
  );

  const selectableVisible = useMemo(
    () => visibleProjects.filter((p) => isProjectSelectable(p)),
    [isProjectSelectable, visibleProjects],
  );
  const allVisibleSelected =
    selectableVisible.length > 0 && selectableVisible.every((p) => selectedDirs.has(p.directory));
  const someVisibleSelected =
    !allVisibleSelected && selectableVisible.some((p) => selectedDirs.has(p.directory));

  const selectedProjectsList = useMemo(
    () =>
      discovered.filter((p) => {
        if (!selectedDirs.has(p.directory)) return false;
        if (discoveredAgents.length > 0 && matchingSessionsOf(p).length === 0) return false;
        return isProjectSelectable(p);
      }),
    [discovered, discoveredAgents.length, isProjectSelectable, matchingSessionsOf, selectedDirs],
  );

  const selectedSessionsForProject = useCallback(
    (proj: DiscoveredAgentProject): HistoricalSession[] => {
      if (!includeSessions) return [];
      const chosen = selectedSessionsByDir[proj.directory];
      if (!chosen || chosen.size === 0) return [];
      return matchingSessionsOf(proj).filter((s) => !s.imported && chosen.has(sessionKey(s)));
    },
    [includeSessions, matchingSessionsOf, selectedSessionsByDir],
  );

  const totalSelectedSessionsCount = useMemo(
    () => selectedProjectsList.reduce((sum, proj) => sum + selectedSessionsForProject(proj).length, 0),
    [selectedProjectsList, selectedSessionsForProject],
  );

  const installedAgents = useMemo(() => {
    const installedSet = new Set<string>();
    for (const item of runtimeItems) {
      if (item.source) installedSet.add(item.agent);
    }
    return AGENT_DISPLAY_ORDER.filter((kind) => installedSet.has(kind));
  }, [runtimeItems]);

  const previewProjects: PreviewProjectItem[] = useMemo(() => {
    if (importSummary && importSummary.projects.length > 0) {
      return importSummary.projects.map((item) => ({
        name: item.project.name,
        agents: item.importedSessions.length > 0 ? [item.importedSessions[0].kind] : installedAgents.slice(0, 1),
        sessionCount: item.importedSessions.length,
        sessions: item.importedSessions.slice(0, 2).map((s) => ({ title: s.name, kind: s.kind })),
      }));
    }
    if (selectedProjectsList.length > 0) {
      return selectedProjectsList.map((p) => {
        const picked = selectedSessionsForProject(p);
        const matching = matchingSessionsOf(p);
        const previewList = picked.length > 0 ? picked : matching;
        return {
          name: p.name,
          agents: [...new Set(matching.map((s) => s.kind))],
          sessionCount: includeSessions ? picked.length : matching.length,
          sessions: previewList.slice(0, 2).map((s) => ({ title: s.title, kind: s.kind })),
        };
      });
    }
    const existingReal = projects.filter((p) => !isVirtualProject(p));
    if (existingReal.length > 0) {
      return existingReal.slice(0, 4).map((p) => ({
        name: p.name,
        agents: installedAgents.slice(0, 2),
        sessionCount: 0,
      }));
    }
    return [];
  }, [
    importSummary,
    includeSessions,
    installedAgents,
    matchingSessionsOf,
    projects,
    selectedProjectsList,
    selectedSessionsForProject,
  ]);

  const darkSwatches = useMemo(() => buildDarkSwatches(t("settings.themeClassic")), [t]);
  const lightSwatches = useMemo(() => buildLightSwatches(t("settings.themeClassic")), [t]);
  const activeSwatches = resolvedMode === "dark" ? darkSwatches : lightSwatches;
  const activeThemeId = resolvedMode === "dark" ? darkStyle : lightStyle;
  const activeAccent = resolvedMode === "dark" ? darkAccent : lightAccent;

  const sessionLimitOptions: SelectOption<SessionLimitChoice>[] = useMemo(
    () => [
      { value: "10", label: t("onboarding.sessionsRecent10") },
      { value: "5", label: t("onboarding.sessionsRecent5") },
      { value: "all", label: t("onboarding.sessionsAll") },
    ],
    [t],
  );

  const finishWizard = useCallback(() => {
    markOnboardingCompleted();
    if (explicitRoute) closeOnboardingRoute();
  }, [explicitRoute]);

  const handleImportAndContinue = async () => {
    if (importing) return;
    if (selectedProjectsList.length === 0) {
      goToStep("ready");
      return;
    }
    setImporting(true);
    setImportError("");
    try {
      const res = await importAgentProjects(
        selectedProjectsList.map((p) => {
          const picked = selectedSessionsForProject(p);
          return {
            directory: p.directory,
            importSessions: includeSessions && picked.length > 0,
            ...(includeSessions && picked.length > 0
              ? {
                  selectedSessions: picked.map(({ kind, agentSessionId }) => ({
                    kind,
                    agentSessionId,
                  })),
                }
              : {}),
          };
        }),
      );
      setImportSummary(res);
      await loadTree();
      const refreshed = await discoverAgentProjects().catch(() => null);
      if (refreshed) {
        setDiscovered(refreshed.projects);
        setSelectedDirs(new Set());
        setSelectedSessionsByDir(buildDefaultSessionsByDir(refreshed.projects, selectedAgents, sessionLimit));
      }
      goToStep("ready");
    } catch (e) {
      setImportError(mapBackendError(e instanceof Error ? e.message : String(e)));
    } finally {
      setImporting(false);
    }
  };

  const handleAddLocalFolder = async () => {
    const beforeCount = useTermStore.getState().projects.filter((p) => !isVirtualProject(p)).length;
    await importProject();
    const afterCount = useTermStore.getState().projects.filter((p) => !isVirtualProject(p)).length;
    if (afterCount > beforeCount) {
      setManualAddedCount((n) => n + (afterCount - beforeCount));
      void scanProjects(false);
    }
  };

  const latestImportedSession: { session: Session; projectName: string } | null = useMemo(() => {
    if (!importSummary) return null;
    for (const item of importSummary.projects) {
      if (item.importedSessions.length > 0) {
        return { session: item.importedSessions[0], projectName: item.project.name };
      }
    }
    return null;
  }, [importSummary]);

  const primaryProjectId = useMemo(() => {
    if (importSummary && importSummary.projects.length > 0) {
      return importSummary.projects[0].project.id;
    }
    const existingReal = projects.find((p) => !isVirtualProject(p));
    return existingReal?.id ?? "";
  }, [importSummary, projects]);

  const handleResumeLatest = () => {
    if (!latestImportedSession) return;
    finishWizard();
    openSession(latestImportedSession.session.id);
  };

  const handleStartNewSession = () => {
    finishWizard();
    openNewSession({ projectId: primaryProjectId });
  };

  const handleResetTypography = () => {
    resetUiTypography();
    setTermFontFamily(null);
    setTermFontSize(DEFAULT_TERMINAL_FONT_SIZE);
    setChatFontSize(null);
  };

  const stepLabels: Record<OnboardingStep, string> = {
    appearance: t("onboarding.stepTheme"),
    typography: t("onboarding.stepTypography"),
    projects: t("onboarding.stepProjects"),
    ready: t("onboarding.stepReady"),
  };

  const totalImportedProjects = (importSummary?.totalProjects ?? 0) + manualAddedCount;
  const totalImportedSessions = importSummary?.totalSessions ?? 0;

  return (
    <section
      className="onb-root"
      aria-label={t("onboarding.ariaLabel")}
      data-testid="onboarding-wizard"
    >
      <div className="onb-canvas">
        {/* Clean single top utility bar: 4-step progress pills + language picker + skip */}
        <header className="onb-header">
          <nav className="onb-stepper" aria-label={t("onboarding.stepsAria")}>
            {ONBOARDING_STEPS.map((id, idx) => {
              const isActive = id === step;
              const isDone = idx < stepIndex;
              return (
                <button
                  key={id}
                  type="button"
                  className={`onb-step-pill${isActive ? " is-active" : ""}${isDone ? " is-done" : ""}`}
                  aria-current={isActive ? "step" : undefined}
                  onClick={() => goToStep(id)}
                >
                  <span className="onb-step-num" aria-hidden="true">
                    {isDone ? <Check size={13} strokeWidth={2.5} /> : idx + 1}
                  </span>
                  <span>{stepLabels[id]}</span>
                </button>
              );
            })}
          </nav>

          <div className="onb-header-end">
            <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <Globe size={16} style={{ color: "var(--text-dim)" }} aria-hidden="true" />
              <Select<LangChoice>
                value={langChoice}
                onChange={(next) => {
                  setLangChoice(next);
                  setLang(next);
                  pushSetting("vlx-lang", next);
                }}
                options={langOptions}
                width={176}
                menuWidth={228}
                align="right"
                ariaLabel={t("settings.language")}
              />
            </div>
            <Button type="button" variant="ghost" onClick={finishWizard}>
              {t("onboarding.skip")}
            </Button>
          </div>
        </header>

        {/* Centered elevated studio shell: left controls + right ambient live preview */}
        <div className="onb-studio-shell">
          <div className="onb-left">
            <div className="onb-left-scroll">
              <div className="onb-step-body">
                {step === "appearance" && (
                  <>
                    <div className="onb-hero">
                      <span className="onb-kicker">
                        <Sparkles size={14} aria-hidden="true" />
                        <span>
                          {t("onboarding.stepProgress", {
                            current: stepIndex + 1,
                            total: ONBOARDING_STEPS.length,
                          })}
                        </span>
                      </span>
                      <h1 className="onb-title">{t("onboarding.themeTitle")}</h1>
                      <p className="onb-subtitle">{t("onboarding.themeSubtitle")}</p>
                    </div>

                    {/* Color mode — Dark first to match the dark-by-default first-run experience */}
                    <div className="onb-section">
                      <div className="onb-section-head">
                        <span className="onb-section-title">{t("onboarding.colorMode")}</span>
                      </div>
                      <div className="onb-mode-grid" role="radiogroup" aria-label={t("onboarding.colorMode")}>
                        {(
                          [
                            { id: "dark", label: t("onboarding.modeDark"), Icon: Moon },
                            { id: "light", label: t("onboarding.modeLight"), Icon: Sun },
                            { id: "system", label: t("onboarding.modeSystem"), Icon: Monitor },
                          ] as { id: Theme; label: string; Icon: typeof Sun }[]
                        ).map(({ id, label, Icon }) => {
                          const selected = theme === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              className={`onb-choice-card${selected ? " is-selected" : ""}`}
                              onClick={() => setTheme(id)}
                            >
                              <Icon size={17} />
                              <span>{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Mini-window theme visual swatches */}
                    <div className="onb-section">
                      <div className="onb-section-head">
                        <span className="onb-section-title">
                          {resolvedMode === "dark"
                            ? t("settings.darkTheme")
                            : t("settings.lightTheme")}
                        </span>
                      </div>
                      <div
                        className={`onb-theme-grid${activeSwatches.length > 3 ? " is-many" : ""}`}
                        role="radiogroup"
                        aria-label={t("onboarding.themePalette")}
                      >
                        {activeSwatches.map((swatch) => {
                          const selected = activeThemeId === swatch.id;
                          return (
                            <button
                              key={swatch.id}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              className={`onb-theme-card${selected ? " is-selected" : ""}`}
                              onClick={() => {
                                if (resolvedMode === "dark") setDarkStyle(swatch.id as DarkStyle);
                                else setLightStyle(swatch.id as LightStyle);
                              }}
                            >
                              <div
                                className="onb-theme-swatch"
                                style={{
                                  background: swatch.bg,
                                  borderColor: swatch.border,
                                  color: swatch.fg,
                                }}
                                aria-hidden="true"
                              >
                                <div
                                  className="onb-theme-swatch-side"
                                  style={{ background: swatch.sidebar }}
                                >
                                  <div
                                    className="onb-theme-swatch-line"
                                    style={{ background: swatch.fg, width: "74%", opacity: 0.7 }}
                                  />
                                  <div
                                    className="onb-theme-swatch-line"
                                    style={{ background: swatch.surface, width: "90%" }}
                                  />
                                  <div
                                    className="onb-theme-swatch-line"
                                    style={{ background: swatch.surface, width: "62%" }}
                                  />
                                </div>
                                <div className="onb-theme-swatch-main">
                                  <div className="onb-theme-swatch-bars">
                                    <div
                                      className="onb-theme-swatch-line"
                                      style={{ background: swatch.fg, width: "68%", opacity: 0.85 }}
                                    />
                                    <div
                                      className="onb-theme-swatch-line"
                                      style={{ background: swatch.surface, width: "92%" }}
                                    />
                                  </div>
                                  <div className="onb-theme-swatch-dots">
                                    {swatch.dots.map((dot, idx) => (
                                      <span key={idx} style={{ background: dot }} />
                                    ))}
                                  </div>
                                </div>
                              </div>
                              <div className="onb-theme-card-foot">
                                <span className="onb-theme-card-name">{swatch.label}</span>
                                {selected && (
                                  <Check size={15} strokeWidth={2.5} style={{ color: "var(--accent)", flex: "none" }} />
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Dual-mode independent accent color */}
                    <div className="onb-section">
                      <div className="onb-section-head">
                        <span className="onb-section-title">
                          {resolvedMode === "dark"
                            ? t("settings.darkAccent")
                            : t("settings.lightAccent")}
                        </span>
                      </div>
                      <div className="onb-accent-row" role="radiogroup" aria-label={t("onboarding.accentColor")}>
                        {ACCENT_NAMES.map((name) => {
                          const selected = activeAccent === name;
                          const sw = ACCENT_SWATCH[resolvedMode][name];
                          return (
                            <button
                              key={name}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              className={`onb-accent-chip${selected ? " is-selected" : ""}`}
                              onClick={() => {
                                if (resolvedMode === "dark") setDarkAccent(name);
                                else setLightAccent(name);
                              }}
                            >
                              <span
                                className="onb-accent-dot"
                                style={{ background: sw.bg, color: sw.fg }}
                                aria-hidden="true"
                              >
                                {selected && <Check size={11} strokeWidth={3} />}
                              </span>
                              <span>{t(ACCENT_LABEL_KEY[name])}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {step === "typography" && (
                  <>
                    <div className="onb-hero">
                      <span className="onb-kicker">
                        <Sparkles size={14} aria-hidden="true" />
                        <span>
                          {t("onboarding.stepProgress", {
                            current: stepIndex + 1,
                            total: ONBOARDING_STEPS.length,
                          })}
                        </span>
                      </span>
                      <h1 className="onb-title">{t("onboarding.typographyTitle")}</h1>
                      <p className="onb-subtitle">{t("onboarding.typographySubtitle")}</p>
                    </div>

                    {/* Fonts & sizes */}
                    <div className="onb-section">
                      <div className="onb-section-head">
                        <span className="onb-section-title">{t("onboarding.fontsHeading")}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={handleResetTypography}
                        >
                          <RotateCcw size={15} />
                          {t("settings.fontResetGroup")}
                        </Button>
                      </div>

                      <div className="onb-card">
                        <div className="onb-field-row">
                          <div className="onb-field-meta">
                            <span className="onb-field-label">{t("settings.uiFont")}</span>
                            <span className="onb-field-hint">{t("onboarding.uiFontHint")}</span>
                          </div>
                          <FontSelect
                            fonts={fonts}
                            value={uiFontFamily}
                            onChange={setUiFontFamily}
                            label={t("settings.uiFont")}
                            defaultFont={DEFAULT_UI_FONT_NAME}
                          />
                        </div>

                        <div className="onb-field-row">
                          <div className="onb-field-meta">
                            <span className="onb-field-label">{t("onboarding.monoFont")}</span>
                            <span className="onb-field-hint">{t("onboarding.monoFontHint")}</span>
                          </div>
                          <FontSelect
                            fonts={fonts}
                            value={termFontFamily}
                            onChange={(next) => {
                              setTermFontFamily(next);
                              setUiMonoFontFamily(next);
                            }}
                            label={t("onboarding.monoFont")}
                            defaultFont={DEFAULT_MONO_FONT_NAME}
                          />
                        </div>

                        <div className="onb-field-row">
                          <div className="onb-field-meta">
                            <span className="onb-field-label">{t("settings.uiFontSize")}</span>
                          </div>
                          <StepSizeControl
                            value={uiFontSize}
                            defaultValue={DEFAULT_UI_FONT_SIZE[density]}
                            min={10}
                            max={20}
                            stepSize={0.5}
                            auto
                            label={t("settings.uiFontSize")}
                            onChange={setUiFontSize}
                          />
                        </div>

                        <div className="onb-field-row">
                          <div className="onb-field-meta">
                            <span className="onb-field-label">{t("settings.termFontSize")}</span>
                          </div>
                          <StepSizeControl
                            value={termFontSize}
                            defaultValue={DEFAULT_TERMINAL_FONT_SIZE}
                            min={10}
                            max={24}
                            stepSize={1}
                            label={t("settings.termFontSize")}
                            onChange={(v) => setTermFontSize(v ?? DEFAULT_TERMINAL_FONT_SIZE)}
                          />
                        </div>

                        <div className="onb-field-row">
                          <div className="onb-field-meta">
                            <span className="onb-field-label">{t("settings.chatFontSize")}</span>
                          </div>
                          <StepSizeControl
                            value={chatFontSize}
                            defaultValue={DEFAULT_CONVERSATION_FONT_SIZE}
                            min={10}
                            max={24}
                            stepSize={0.5}
                            auto
                            autoVar="--chat-fs"
                            label={t("settings.chatFontSize")}
                            onChange={setChatFontSize}
                          />
                        </div>
                      </div>

                      <p className="onb-section-hint">{t("onboarding.typographyFootnote")}</p>
                    </div>
                  </>
                )}

                {step === "projects" && (
                  <>
                    <div className="onb-hero">
                      <span className="onb-kicker">
                        <Sparkles size={14} aria-hidden="true" />
                        <span>
                          {t("onboarding.stepProgress", {
                            current: stepIndex + 1,
                            total: ONBOARDING_STEPS.length,
                          })}
                        </span>
                      </span>
                      <h1 className="onb-title">{t("onboarding.projectsTitle")}</h1>
                      <p className="onb-subtitle">{t("onboarding.projectsSubtitle")}</p>
                    </div>

                    {/* Unified compact import options card: agent filter + session import scope */}
                    <div className="onb-import-options-card">
                      {discoveredAgents.length > 0 && (
                        <div className="onb-import-option-row">
                          <div className="onb-field-meta">
                            <span className="onb-field-label">{t("onboarding.agentFilterLabel")}</span>
                          </div>
                          <Select<SessionKind>
                            multiple
                            value={selectedAgentList}
                            onChange={(next) => applyAgentSelection(new Set(next))}
                            options={agentFilterOptions}
                            summary={agentFilterSummary}
                            selectAllLabel={t("onboarding.selectAllSessions")}
                            clearLabel={t("onboarding.clearSessions")}
                            width={200}
                            align="right"
                            disabled={importing}
                            ariaLabel={t("onboarding.agentFilterLabel")}
                          />
                        </div>
                      )}

                      <div className="onb-import-option-row">
                        <label className="onb-session-option-left" htmlFor="onb-import-sessions-switch">
                          <Switch
                            id="onb-import-sessions-switch"
                            checked={includeSessions}
                            onCheckedChange={setIncludeSessions}
                            disabled={importing}
                          />
                          <div className="onb-field-meta">
                            <span className="onb-field-label">{t("onboarding.importSessionsToggle")}</span>
                            <span className="onb-field-hint">{t("onboarding.importSessionsHint")}</span>
                          </div>
                        </label>
                        {includeSessions && (
                          <Select<SessionLimitChoice>
                            value={sessionLimit}
                            onChange={handleSessionLimitChange}
                            options={sessionLimitOptions}
                            width={200}
                            align="right"
                            disabled={importing}
                            ariaLabel={t("onboarding.sessionsScopeAria")}
                          />
                        )}
                      </div>
                    </div>

                    {/* Toolbar */}
                    <div className="onb-projects-toolbar">
                      <div className="onb-projects-controls">
                        <label
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 9,
                            fontSize: "var(--ui-fs-sm)",
                            color: "var(--text-mid)",
                            cursor: selectableVisible.length > 0 ? "pointer" : "default",
                          }}
                        >
                          <Checkbox
                            checked={someVisibleSelected ? "indeterminate" : allVisibleSelected}
                            disabled={discoverLoading || importing || selectableVisible.length === 0}
                            onCheckedChange={() => {
                              setSelectedDirs((prev) => {
                                const next = new Set(prev);
                                for (const proj of selectableVisible) {
                                  if (allVisibleSelected) next.delete(proj.directory);
                                  else next.add(proj.directory);
                                }
                                return next;
                              });
                            }}
                          />
                          <span>
                            {t("onboarding.discoveredCount", { count: visibleProjects.length })}
                          </span>
                        </label>

                        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={discoverLoading || importing}
                            onClick={() => void scanProjects(false)}
                          >
                            <RefreshCw size={15} />
                            {t("common.refresh")}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            disabled={importing}
                            onClick={() => void handleAddLocalFolder()}
                          >
                            <FolderPlus size={15} />
                            {t("onboarding.addLocalFolder")}
                          </Button>
                        </div>
                      </div>

                      {discovered.length > 4 && (
                        <div className="onb-projects-search">
                          <span className="onb-projects-search-icon" aria-hidden="true">
                            <Icons.search size={16} />
                          </span>
                          <Input
                            className="pl-9"
                            value={projectQuery}
                            onChange={(e) => setProjectQuery(e.target.value)}
                            placeholder={t("onboarding.searchProjects")}
                            aria-label={t("onboarding.searchProjects")}
                            disabled={importing}
                          />
                        </div>
                      )}
                    </div>

                    {discoverError && (
                      <div className="onb-banner is-error" role="alert">
                        {discoverError}
                      </div>
                    )}
                    {importError && (
                      <div className="onb-banner is-error" role="alert">
                        {importError}
                      </div>
                    )}

                    {discoverLoading ? (
                      <div className="onb-empty-box" role="status">
                        <span>{t("onboarding.scanningProjects")}</span>
                      </div>
                    ) : visibleProjects.length === 0 ? (
                      <div className="onb-empty-box">
                        <Icons.folder size={26} />
                        <span>
                          {discoveredAgents.length > 0 && selectedAgents.size === 0
                            ? t("onboarding.noAgentsSelected")
                            : projectQuery.trim()
                              ? t("onboarding.noMatchingProjects")
                              : t("onboarding.noDiscoveredProjects")}
                        </span>
                        <div className="onb-empty-actions">
                          {discoveredAgents.length > 0 && selectedAgents.size === 0 && (
                            <Button
                              type="button"
                              onClick={() =>
                                applyAgentSelection(new Set(discoveredAgents.map((a) => a.kind)))
                              }
                            >
                              {t("onboarding.selectAllSessions")}
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => void handleAddLocalFolder()}
                          >
                            <FolderPlus size={15} />
                            {t("onboarding.addLocalFolder")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="onb-project-list">
                        {visibleProjects.map((proj) => {
                          const matching = matchingSessionsOf(proj);
                          const importableMatching = matching.filter((s) => !s.imported);
                          const selectable = isProjectSelectable(proj);
                          const checked = selectable && selectedDirs.has(proj.directory);
                          const pickedSessions = selectedSessionsForProject(proj);
                          const matchingKinds = [...new Set(matching.map((s) => s.kind))];
                          const latestTitle = (pickedSessions[0] ?? matching[0])?.title ?? "";
                          const toggleProject = () => {
                            if (!selectable || importing) return;
                            setSelectedDirs((prev) => {
                              const next = new Set(prev);
                              if (next.has(proj.directory)) next.delete(proj.directory);
                              else next.add(proj.directory);
                              return next;
                            });
                          };
                          const sessionOptions: SelectOption<string>[] = matching.map((s) => ({
                            value: sessionKey(s),
                            label: s.title,
                            icon: kindIconEl(s.kind, 14),
                            hint: !s.imported && s.updatedAt > 0 ? formatShortDate(s.updatedAt) : undefined,
                            tag: s.imported ? t("onboarding.alreadyImported") : undefined,
                            disabled: s.imported,
                          }));
                          const importedKeys = matching.filter((s) => s.imported).map(sessionKey);
                          const sessionSelectValue = checked
                            ? [...pickedSessions.map(sessionKey), ...importedKeys]
                            : importedKeys;
                          const handleSessionsChange = (nextKeys: string[]) => {
                            const importableSet = new Set(importableMatching.map(sessionKey));
                            const nextImportable = nextKeys.filter((k) => importableSet.has(k));
                            setSelectedSessionsByDir((prev) => ({
                              ...prev,
                              [proj.directory]: new Set(nextImportable),
                            }));
                            if (nextImportable.length > 0 && selectable) {
                              setSelectedDirs((dirs) => {
                                if (dirs.has(proj.directory)) return dirs;
                                const nextDirs = new Set(dirs);
                                nextDirs.add(proj.directory);
                                return nextDirs;
                              });
                            }
                          };

                          return (
                            <div
                              key={proj.directory}
                              className={`onb-project-card${checked ? " is-selected" : ""}${!selectable ? " is-imported" : ""}`}
                            >
                              <div className="onb-project-row">
                                <Checkbox
                                  checked={!selectable || checked}
                                  disabled={!selectable || importing}
                                  aria-label={proj.name}
                                  onCheckedChange={toggleProject}
                                />
                                <div className="onb-project-main">
                                  <div className="onb-project-head">
                                    <button
                                      type="button"
                                      className="onb-project-name-btn"
                                      title={proj.name}
                                      onClick={toggleProject}
                                      disabled={!selectable || importing}
                                    >
                                      {proj.name}
                                    </button>
                                    {!selectable ? (
                                      <Badge variant="secondary">{t("onboarding.alreadyImported")}</Badge>
                                    ) : (
                                      proj.lastUpdatedAt > 0 && (
                                        <span className="onb-project-time">
                                          {formatShortDate(proj.lastUpdatedAt)}
                                        </span>
                                      )
                                    )}
                                  </div>
                                  <div className="onb-project-path" title={proj.directory}>
                                    {proj.directory}
                                  </div>
                                  <div className="onb-project-meta">
                                    <div className="onb-project-agents">
                                      {matchingKinds.map((kind) => (
                                        <span key={kind} className="onb-agent-chip">
                                          {kindIconEl(kind, 14)}
                                          <span>{kindLabel(kind)}</span>
                                        </span>
                                      ))}
                                    </div>
                                    {matching.length > 0 && (
                                      <Select<string>
                                        multiple
                                        size="sm"
                                        value={sessionSelectValue}
                                        onChange={handleSessionsChange}
                                        options={sessionOptions}
                                        summary={
                                          includeSessions
                                            ? t("onboarding.sessionsSelectedBadge", {
                                                selected: checked ? pickedSessions.length : 0,
                                                total: matching.length,
                                              })
                                            : t("onboarding.projectSessionsBadge", {
                                                count: matching.length,
                                              })
                                        }
                                        selectAllLabel={t("onboarding.selectAllSessions")}
                                        clearLabel={t("onboarding.clearSessions")}
                                        searchable={matching.length > 6}
                                        searchPlaceholder={t("chat.filterPlaceholder")}
                                        noMatchLabel={t("tree.noMatch")}
                                        width={168}
                                        menuWidth={340}
                                        align="right"
                                        disabled={!includeSessions || importing}
                                        ariaLabel={`${proj.name} · ${t("onboarding.sessionsScopeAria")}`}
                                      />
                                    )}
                                  </div>
                                  {latestTitle && (
                                    <div className="onb-project-latest" title={latestTitle}>
                                      {t("onboarding.latestSessionPreview", latestTitle)}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <p className="onb-section-hint">{t("onboarding.discoveryBoundaryNote")}</p>
                  </>
                )}

                {step === "ready" && (
                  <>
                    <div className="onb-hero">
                      <span className="onb-kicker">
                        <Sparkles size={14} aria-hidden="true" />
                        <span>
                          {t("onboarding.stepProgress", {
                            current: stepIndex + 1,
                            total: ONBOARDING_STEPS.length,
                          })}
                        </span>
                      </span>
                      <h1 className="onb-title">{t("onboarding.readyTitle")}</h1>
                      <p className="onb-subtitle">{t("onboarding.readySubtitle")}</p>
                    </div>

                    {totalImportedProjects > 0 && (
                      <div className="onb-banner is-success" role="status">
                        <Check size={18} style={{ color: "var(--green)", flex: "none", marginTop: 2 }} />
                        <span>
                          {totalImportedSessions > 0
                            ? t("onboarding.importSummaryWithSessions", {
                                projects: totalImportedProjects,
                                sessions: totalImportedSessions,
                              })
                            : t("onboarding.importSummaryProjectsOnly", {
                                projects: totalImportedProjects,
                              })}
                        </span>
                      </div>
                    )}

                    {/* Installed agents summary (Antigravity, Claude, Codex first-class) */}
                    <div className="onb-section">
                      <div className="onb-section-head">
                        <span className="onb-section-title">{t("onboarding.detectedAgentsTitle")}</span>
                        {!runtimeLoading && (
                          <Badge variant="secondary">
                            {t("onboarding.detectedAgentsCount", { count: installedAgents.length })}
                          </Badge>
                        )}
                      </div>
                      <div className="onb-card">
                        {runtimeLoading ? (
                          <span className="onb-section-hint">{t("common.loading")}</span>
                        ) : installedAgents.length > 0 ? (
                          <div className="onb-agents-wrap">
                            {installedAgents.map((kind) => (
                              <span key={kind} className="onb-installed-agent">
                                <span className="onb-mini-status working" aria-hidden="true" />
                                {kindIconEl(kind, 16)}
                                <span>{kindLabel(kind)}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="onb-section-hint">{t("onboarding.noAgentsDetected")}</span>
                        )}
                        <span className="onb-field-hint">{t("onboarding.agentsInstallHint")}</span>
                      </div>
                    </div>

                    {/* Immediate Launchpad */}
                    <div className="onb-section">
                      <div className="onb-section-head">
                        <span className="onb-section-title">{t("onboarding.launchpadTitle")}</span>
                      </div>
                      <div className="onb-launchpad">
                        {latestImportedSession && (
                          <button
                            type="button"
                            className="onb-launch-card is-primary"
                            onClick={handleResumeLatest}
                          >
                            <div className="onb-launch-card-left">
                              <span className="onb-launch-icon" aria-hidden="true">
                                {kindIconEl(latestImportedSession.session.kind, 20)}
                              </span>
                              <div className="onb-launch-text">
                                <span className="onb-launch-title">
                                  {t("onboarding.actionResumeLatest")}
                                </span>
                                <span className="onb-launch-desc">
                                  {latestImportedSession.projectName} · {latestImportedSession.session.name}
                                </span>
                              </div>
                            </div>
                            <ArrowRight size={18} style={{ color: "var(--accent)", flex: "none" }} />
                          </button>
                        )}

                        <button
                          type="button"
                          className={`onb-launch-card${!latestImportedSession ? " is-primary" : ""}`}
                          onClick={handleStartNewSession}
                        >
                          <div className="onb-launch-card-left">
                            <span className="onb-launch-icon" aria-hidden="true">
                              <Sparkles size={19} />
                            </span>
                            <div className="onb-launch-text">
                              <span className="onb-launch-title">
                                {t("onboarding.actionNewSession")}
                              </span>
                              <span className="onb-launch-desc">
                                {t("onboarding.actionNewSessionDesc")}
                              </span>
                            </div>
                          </div>
                          <ArrowRight size={18} style={{ color: "var(--text-dim)", flex: "none" }} />
                        </button>

                        <button
                          type="button"
                          className="onb-launch-card"
                          onClick={finishWizard}
                        >
                          <div className="onb-launch-card-left">
                            <span className="onb-launch-icon" aria-hidden="true">
                              <Icons.terminal size={19} />
                            </span>
                            <div className="onb-launch-text">
                              <span className="onb-launch-title">
                                {t("onboarding.actionEnterWorkspace")}
                              </span>
                              <span className="onb-launch-desc">
                                {t("onboarding.actionEnterWorkspaceDesc")}
                              </span>
                            </div>
                          </div>
                          <ArrowRight size={18} style={{ color: "var(--text-dim)", flex: "none" }} />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Anchored footer navigation right inside the studio card */}
            <footer className="onb-footer">
              <div className="onb-footer-left">
                {stepIndex > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="onb-secondary-btn"
                    disabled={importing}
                    onClick={() => goToStep(ONBOARDING_STEPS[stepIndex - 1])}
                  >
                    <ArrowLeft size={16} />
                    {t("onboarding.back")}
                  </Button>
                ) : (
                  <span className="onb-step-counter">
                    {t("onboarding.stepProgress", {
                      current: stepIndex + 1,
                      total: ONBOARDING_STEPS.length,
                    })}
                  </span>
                )}
              </div>

              <div className="onb-footer-right">
                {step === "appearance" && (
                  <Button
                    type="button"
                    className="onb-cta-btn"
                    onClick={() => goToStep("typography")}
                  >
                    {t("onboarding.nextTypography")}
                    <ArrowRight size={16} />
                  </Button>
                )}
                {step === "typography" && (
                  <Button
                    type="button"
                    className="onb-cta-btn"
                    onClick={() => goToStep("projects")}
                  >
                    {t("onboarding.nextProjects")}
                    <ArrowRight size={16} />
                  </Button>
                )}
                {step === "projects" && (
                  <Button
                    type="button"
                    className="onb-cta-btn"
                    disabled={importing}
                    onClick={() => void handleImportAndContinue()}
                  >
                    {importing
                      ? t("onboarding.importing")
                      : selectedProjectsList.length > 0
                        ? includeSessions && totalSelectedSessionsCount > 0
                          ? t("onboarding.importProjectsAndSessions", {
                              projects: selectedProjectsList.length,
                              sessions: totalSelectedSessionsCount,
                            })
                          : t("onboarding.importAndContinue", { count: selectedProjectsList.length })
                        : t("onboarding.continueWithoutImport")}
                    {!importing && <ArrowRight size={16} />}
                  </Button>
                )}
                {step === "ready" && (
                  <Button
                    type="button"
                    className="onb-cta-btn"
                    onClick={finishWizard}
                  >
                    {t("onboarding.finish")}
                  </Button>
                )}
              </div>
            </footer>
          </div>

          {/* Right ambient showcase stage with live miniature workbench preview */}
          <aside className="onb-right">
            <WorkbenchPreview
              step={step}
              selectedProjects={previewProjects}
              installedAgents={installedAgents}
            />
          </aside>
        </div>
      </div>
    </section>
  );
}
