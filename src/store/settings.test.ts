//! Coverage for the per-agent default view: the built-in fallback, the saved per-agent choice, and the
//! migration from the retired app-wide setting. Every chat-capable agent shares the conversation fallback;
//! saved per-agent choices can still override it.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { COMPOSER_CHIP_IDS, DEFAULT_COMPOSER_INLINE_CHIPS, SETTINGS_KEY, defaultEngineFor, loadSettings, sanitizeComposerInlineChips, saveSettings } from "./settings";
import { useTermStore } from "./termStore";

it("defaults to plain text and persists the shared Markdown setting", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const previous = useTermStore.getState().markdownComposer;
  const saved = localStorage.getItem(SETTINGS_KEY);
  try {
    localStorage.removeItem(SETTINGS_KEY);
    expect(loadSettings().markdownComposer).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ markdownComposer: "true" }));
    expect(loadSettings().markdownComposer).toBe(false);
    useTermStore.getState().setMarkdownComposer(true);
    expect(loadSettings().markdownComposer).toBe(true);
    useTermStore.setState({ markdownComposer: false });
    useTermStore.getState().hydrateSettingsFromCache();
    expect(useTermStore.getState().markdownComposer).toBe(true);
    useTermStore.getState().setMarkdownComposer(false);
    expect(loadSettings().markdownComposer).toBe(false);
  } finally {
    vi.unstubAllGlobals();
    useTermStore.setState({ markdownComposer: previous });
    if (saved === null) localStorage.removeItem(SETTINGS_KEY);
    else localStorage.setItem(SETTINGS_KEY, saved);
  }
});

describe("dark palette preference", () => {
  beforeEach(() => localStorage.clear());

  it.each([undefined, null, "unknown"])("opens old or invalid preference %s with classic dark", (darkStyle) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ darkStyle, density: "compact" }));
    expect(loadSettings().darkStyle).toBe("classic");
    expect(loadSettings().density).toBe("compact");
  });

  it.each(["soft", "cool", "crisp", "classic"])("normalizes the saved %s preference to classic dark", (darkStyle) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ darkStyle }));
    expect(loadSettings().darkStyle).toBe("classic");
  });

  it("selects classic dark and retains it across light mode and hydration", () => {
    const { theme, darkStyle } = useTermStore.getState();
    try {
      useTermStore.getState().setDarkTheme("classic");
      expect(useTermStore.getState().theme).toBe("dark");
      expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).darkStyle).toBe("classic");
      useTermStore.getState().setTheme("light");
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)!);
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...saved, darkStyle: "crisp" }));
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState().theme).toBe("light");
      expect(useTermStore.getState().darkStyle).toBe("classic");
      expect(document.documentElement.dataset.darkStyle).toBe("classic");
    } finally {
      useTermStore.setState({ theme, darkStyle });
    }
  });

  it("keeps this window's inspector tab when another client's settings are hydrated", () => {
    const { inspectorTab } = useTermStore.getState();
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    try {
      useTermStore.setState({ inspectorTab: "git" });
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadSettings(), inspectorTab: "files" }));
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState().inspectorTab).toBe("git");
    } finally {
      useTermStore.setState({ inspectorTab });
      vi.unstubAllGlobals();
    }
  });
});

describe("interface font migration", () => {
  beforeEach(() => localStorage.clear());

  it("drops the retired monospace interface face saved before the current font settings", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ uiFontFamily: "JetBrains Mono" }));
    expect(loadSettings().uiFontFamily).toBeNull();
  });

  it("keeps an interface font chosen with the current settings", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ uiFontFamily: "Georgia", uiMonoFontFamily: null }));
    expect(loadSettings().uiFontFamily).toBe("Georgia");
  });
});

describe("terminal renderer migration", () => {
  beforeEach(() => localStorage.clear());

  it.each(["canvas", "invalid", null])("opens legacy renderer %s with DOM", (termRenderer) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ termRenderer, gpuRender: true, termFontSize: 18 }));
    const settings = loadSettings();
    expect(settings.termRenderer).toBe("dom");
    expect(settings.termFontSize).toBe(18);
  });

  it.each(["dom", "webgl"])("preserves a supported %s preference", (termRenderer) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ termRenderer, gpuRender: false }));
    expect(loadSettings().termRenderer).toBe(termRenderer);
  });

  it.each([true, false])("preserves the older GPU preference %s when no renderer was saved", (gpuRender) => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ gpuRender }));
    expect(loadSettings().termRenderer).toBe(gpuRender ? "webgl" : "dom");
  });
});

describe("defaultEngineFor", () => {
  beforeEach(() => localStorage.clear());

  it("uses each agent's built-in default view", () => {
    expect(defaultEngineFor("claude", {})).toBe("chat");
    expect(defaultEngineFor("codex", {})).toBe("chat");
    expect(defaultEngineFor("opencode", {})).toBe("tui");
    expect(defaultEngineFor("pi", {})).toBe("tui");
    expect(defaultEngineFor("omp", {})).toBe("tui");
    expect(defaultEngineFor("antigravity", {})).toBe("chat");
  });

  it("prefers the saved per-agent choice over the built-in default", () => {
    expect(defaultEngineFor("omp", { omp: { engine: "chat" } })).toBe("chat");
    expect(defaultEngineFor("pi", { pi: { engine: "chat" } })).toBe("chat");
  });

  it("always opens DeepSeek in the conversation view, which is the only view it has", () => {
    expect(defaultEngineFor("deepseek", {})).toBe("chat");
    expect(defaultEngineFor("deepseek", { deepseek: { engine: "tui" } })).toBe("chat");
  });
});

describe("planExecutePrefs sanitization", () => {
  beforeEach(() => localStorage.clear());

  it("keeps only well-formed role choices", () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ planExecutePrefs: { plan: { agent: "codex", model: 7, effort: "high" }, exec: "nonsense" } }),
    );
    expect(loadSettings().planExecutePrefs).toEqual({ plan: { agent: "codex", effort: "high" }, exec: {}, review: {} });
  });

  it("defaults to empty roles when nothing was saved", () => {
    expect(loadSettings().planExecutePrefs).toEqual({ plan: {}, exec: {}, review: {} });
  });
});

describe("memoryPrefs sanitization", () => {
  beforeEach(() => localStorage.clear());

  it("keeps only a well-formed agent, model and effort choice", () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ memoryPrefs: { agent: "codex", model: 7, effort: "high" } }),
    );
    expect(loadSettings().memoryPrefs).toEqual({ agent: "codex", effort: "high" });
  });

  it("defaults to an empty choice when nothing was saved", () => {
    expect(loadSettings().memoryPrefs).toEqual({});
  });
});

describe("sessionTitlePrefs sanitization", () => {
  beforeEach(() => localStorage.clear());

  it("keeps well-formed per-agent model and effort choices", () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ sessionTitlePrefs: { claude: { model: "opus", effort: 3 }, codex: "gpt-5", grok: { effort: "" } } }),
    );
    expect(loadSettings().sessionTitlePrefs).toEqual({ claude: { model: "opus" }, grok: { effort: "" } });
  });

  it("defaults to no remembered choices", () => {
    expect(loadSettings().sessionTitlePrefs).toEqual({});
  });

  it("keeps a string remembered agent and ignores a malformed one", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sessionTitleAgent: "codex" }));
    expect(loadSettings().sessionTitleAgent).toBe("codex");
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sessionTitleAgent: 7 }));
    expect(loadSettings().sessionTitleAgent).toBe("");
  });
});

describe("reference summary settings", () => {
  beforeEach(() => localStorage.clear());

  it("keeps pre-summary disabled by default", () => {
    expect(loadSettings().referSummary).toEqual({
      enabled: false,
      agent: "claude",
      model: "",
      effort: "",
    });
  });

  it("sanitizes the one global Agent, model, and effort selection", () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ referSummary: { enabled: true, agent: "codex", model: 7, effort: "high" } }),
    );
    expect(loadSettings().referSummary).toEqual({
      enabled: true,
      agent: "codex",
      model: "",
      effort: "high",
    });
  });
});

describe("legacy defaultSessionEngine migration", () => {
  beforeEach(() => localStorage.clear());

  it("folds the retired app-wide choice into Claude, Codex and OpenCode", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultSessionEngine: "tui" }));
    const s = loadSettings();
    expect(s.agentDefaults.claude?.engine).toBe("tui");
    expect(s.agentDefaults.codex?.engine).toBe("tui");
    expect(s.agentDefaults.opencode?.engine).toBe("tui");
    // Pi and OMP were never covered by the app-wide setting, so their built-in defaults still apply.
    expect(s.agentDefaults.pi?.engine).toBeUndefined();
    expect(defaultEngineFor("pi", s.agentDefaults)).toBe("tui");
    expect(defaultEngineFor("omp", s.agentDefaults)).toBe("tui");
  });

  it("keeps an explicit per-agent choice while migrating the rest", () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        defaultSessionEngine: "tui",
        agentDefaults: { claude: { engine: "chat", args: "--model opus" } },
      }),
    );
    const s = loadSettings();
    expect(s.agentDefaults.claude).toEqual({ engine: "chat", args: "--model opus" });
    expect(s.agentDefaults.codex?.engine).toBe("tui");
  });

  it("does not leak migrated values into the built-in defaults", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultSessionEngine: "tui" }));
    loadSettings();
    localStorage.clear();
    expect(loadSettings().agentDefaults).toEqual({});
  });
});

describe("composer inline chips", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to the four chips that used to sit beside the message, plus Tasks", () => {
    expect(loadSettings().composerInlineChips).toEqual(["model", "effort", "collaboration", "permission", "tasks"]);
    expect(DEFAULT_COMPOSER_INLINE_CHIPS).toEqual(["model", "effort", "collaboration", "permission", "tasks"]);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ termFontSize: 18 }));
    expect(loadSettings().composerInlineChips).toEqual(DEFAULT_COMPOSER_INLINE_CHIPS);
  });

  it("keeps the saved order, drops unknown ids and duplicates, and accepts an empty list", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ composerInlineChips: ["account", "bogus", "model", "account", 7], composerInlineChipsRevision: 1 }));
    expect(loadSettings().composerInlineChips).toEqual(["account", "model"]);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ composerInlineChips: [], composerInlineChipsRevision: 1 }));
    expect(loadSettings().composerInlineChips).toEqual([]);
    expect(sanitizeComposerInlineChips("model")).toEqual(DEFAULT_COMPOSER_INLINE_CHIPS);
    expect(sanitizeComposerInlineChips(null)).toEqual(DEFAULT_COMPOSER_INLINE_CHIPS);
    expect(sanitizeComposerInlineChips([...COMPOSER_CHIP_IDS])).toEqual([...COMPOSER_CHIP_IDS]);
  });

  it("adds Tasks once to a list saved before it became a default inline chip", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ composerInlineChips: ["model", "effort", "collaboration", "permission"] }));
    expect(loadSettings().composerInlineChips).toEqual(["model", "effort", "collaboration", "permission", "tasks"]);
    expect(loadSettings().composerInlineChipsRevision).toBe(1);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ composerInlineChips: ["tasks", "model"] }));
    expect(loadSettings().composerInlineChips).toEqual(["tasks", "model"]);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ composerInlineChips: ["model"], composerInlineChipsRevision: 1 }));
    expect(loadSettings().composerInlineChips).toEqual(["model"]);
  });

  it("round-trips through the store setter and the cache hydration", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    useTermStore.getState().setComposerInlineChips(["permission", "model", "mcp"]);
    expect(loadSettings().composerInlineChips).toEqual(["permission", "model", "mcp"]);
    useTermStore.setState({ composerInlineChips: [] });
    useTermStore.getState().hydrateSettingsFromCache();
    expect(useTermStore.getState().composerInlineChips).toEqual(["permission", "model", "mcp"]);
  });
});

describe("default sidebar view preference", () => {
  beforeEach(() => localStorage.clear());

  it("opens Projects when nothing was chosen and keeps any saved activity-bar view", () => {
    expect(loadSettings().defaultSidebarSection).toBeNull();
    for (const section of ["tasks", "archive", "knowledge", "plugin:explorer", "plugin:colab", "plugin:rebased"] as const) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultSidebarSection: section }));
      expect(loadSettings().defaultSidebarSection).toBe(section);
    }
  });

  it.each([["agents"], ["mobile"], ["git"], ["unknown"], [7], [null]])(
    "rejects %s because it is not a launchable activity-bar view",
    (candidate) => {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ defaultSidebarSection: candidate }));
      expect(loadSettings().defaultSidebarSection).toBeNull();
    },
  );

  it("round-trips through the store setter", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    try {
      useTermStore.getState().setDefaultSidebarSection("chat");
      expect(loadSettings().defaultSidebarSection).toBe("chat");
      useTermStore.getState().setDefaultSidebarSection("plugin:rebased");
      expect(loadSettings().defaultSidebarSection).toBe("plugin:rebased");
      useTermStore.getState().setDefaultSidebarSection(null);
      expect(loadSettings().defaultSidebarSection).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("sidebar rail layout preference", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to null, sanitizes malformed entries, and round-trips through store hydration", () => {
    expect(loadSettings().sidebarRailLayout).toBeNull();
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ sidebarRailLayout: ["---", "plugin:rebased", "---", "---", "plugin:explorer", "plugin:rebased", "invalid", "---"] }),
    );
    expect(loadSettings().sidebarRailLayout).toEqual(["plugin:rebased", "---", "plugin:explorer"]);

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    try {
      useTermStore.getState().setSidebarRailLayout(["plugin:explorer", "---", "plugin:rebased"]);
      expect(loadSettings().sidebarRailLayout).toEqual(["plugin:explorer", "---", "plugin:rebased"]);
      useTermStore.setState({ sidebarRailLayout: null });
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState().sidebarRailLayout).toEqual(["plugin:explorer", "---", "plugin:rebased"]);
      useTermStore.getState().setSidebarRailLayout(null);
      expect(loadSettings().sidebarRailLayout).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Antigravity other-scope disclosure preference", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to false, sanitizes malformed values, and round-trips through store hydration", () => {
    expect(loadSettings().usageAntigravityShowOther).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ usageAntigravityShowOther: "yes" }));
    expect(loadSettings().usageAntigravityShowOther).toBe(false);

    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const prev = useTermStore.getState().usageAntigravityShowOther;
    try {
      useTermStore.getState().setUsageAntigravityShowOther(true);
      expect(loadSettings().usageAntigravityShowOther).toBe(true);
      useTermStore.setState({ usageAntigravityShowOther: false });
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState().usageAntigravityShowOther).toBe(true);
    } finally {
      useTermStore.setState({ usageAntigravityShowOther: prev });
      vi.unstubAllGlobals();
    }
  });
});

describe("settings dialog section", () => {
  beforeEach(() => localStorage.clear());

  it("opens on appearance with nothing stored", () => {
    expect(loadSettings().settingsTab).toBe("appearance");
  });

  it("falls back to appearance for settings saved before the field existed", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ accent: "blue", inspectorTab: "git" }));
    const s = loadSettings();
    expect(s.settingsTab).toBe("appearance");
    expect(s.accent).toBe("blue");
  });

  it("falls back to appearance for a section that no longer exists", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ settingsTab: "weather" }));
    expect(loadSettings().settingsTab).toBe("appearance");
  });

  it("round-trips the chosen section", () => {
    saveSettings({ ...loadSettings(), settingsTab: "behavior" });
    expect(loadSettings().settingsTab).toBe("behavior");
  });
});

describe("independent dark and light accent preferences", () => {
  beforeEach(() => localStorage.clear());

  it("defaults dark mode to green and light mode to blue", () => {
    const s = loadSettings();
    expect(s.darkAccent).toBe("green");
    expect(s.lightAccent).toBe("blue");
  });

  it("migrates a legacy fixed accent to both modes while keeping auto as green/blue", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ accent: "amber" }));
    expect(loadSettings()).toMatchObject({ darkAccent: "amber", lightAccent: "amber" });

    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ accent: "auto" }));
    expect(loadSettings()).toMatchObject({ darkAccent: "green", lightAccent: "blue" });
  });

  it("sanitizes invalid accent values independently per mode", () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ darkAccent: "nope", lightAccent: "violet" }));
    expect(loadSettings()).toMatchObject({ darkAccent: "green", lightAccent: "violet" });
  });

  it("applies darkAccent and lightAccent independently when toggling themes", () => {
    const prev = useTermStore.getState();
    try {
      useTermStore.getState().setDarkAccent("green");
      useTermStore.getState().setLightAccent("violet");

      useTermStore.getState().setTheme("dark");
      expect(document.documentElement.dataset.accent).toBe("green");

      useTermStore.getState().setTheme("light");
      expect(document.documentElement.dataset.accent).toBe("violet");

      // Changing darkAccent while in light mode must not alter the active light accent.
      useTermStore.getState().setDarkAccent("amber");
      expect(document.documentElement.dataset.accent).toBe("violet");

      useTermStore.getState().setTheme("dark");
      expect(document.documentElement.dataset.accent).toBe("amber");
    } finally {
      useTermStore.setState({
        theme: prev.theme,
        darkAccent: prev.darkAccent,
        lightAccent: prev.lightAccent,
        accent: prev.accent,
      });
    }
  });
});

it("keeps agent steps expanded by default and persists the preference", () => {
  expect(loadSettings().collapseAgentSteps).toBe(false);
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  const prev = useTermStore.getState().collapseAgentSteps;
  try {
    useTermStore.getState().setCollapseAgentSteps(true);
    expect(loadSettings().collapseAgentSteps).toBe(true);
    useTermStore.setState({ collapseAgentSteps: false });
    useTermStore.getState().hydrateSettingsFromCache();
    expect(useTermStore.getState().collapseAgentSteps).toBe(true);
  } finally {
    useTermStore.setState({ collapseAgentSteps: prev });
    vi.unstubAllGlobals();
  }
});

it("persists per-agent showInMenu=false and clears it when re-enabled (#239)", () => {
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  const prev = useTermStore.getState().agentDefaults;
  try {
    useTermStore.getState().setAgentDefault("antigravity", { showInMenu: false });
    expect(useTermStore.getState().agentDefaults.antigravity?.showInMenu).toBe(false);
    expect(loadSettings().agentDefaults.antigravity?.showInMenu).toBe(false);

    useTermStore.getState().setAgentDefault("antigravity", { showInMenu: undefined });
    expect(useTermStore.getState().agentDefaults.antigravity).toBeUndefined();
    expect(loadSettings().agentDefaults.antigravity).toBeUndefined();
  } finally {
    useTermStore.setState({ agentDefaults: prev });
    vi.unstubAllGlobals();
  }
});

describe("conversation image size limit preference", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to 2 MB, keeps valid choices, and normalizes unknown values", () => {
    expect(loadSettings().chatImageMaxMb).toBe(2);
    for (const mb of [1, 2, 4] as const) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ chatImageMaxMb: mb }));
      expect(loadSettings().chatImageMaxMb).toBe(mb);
    }
    for (const bad of [0, 3, 5, "2", null]) {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ chatImageMaxMb: bad }));
      expect(loadSettings().chatImageMaxMb).toBe(2);
    }
  });

  it("round-trips through the store setter and cache hydration", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const prev = useTermStore.getState().chatImageMaxMb;
    try {
      useTermStore.getState().setChatImageMaxMb(4);
      expect(loadSettings().chatImageMaxMb).toBe(4);
      useTermStore.setState({ chatImageMaxMb: 1 });
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState().chatImageMaxMb).toBe(4);
    } finally {
      useTermStore.setState({ chatImageMaxMb: prev });
      vi.unstubAllGlobals();
    }
  });
});

describe("sortByActivity", () => {
  beforeEach(() => localStorage.clear());

  it("is off by default and only an explicit boolean true switches it on", () => {
    expect(loadSettings().sortByActivity).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sortByActivity: "true" }));
    expect(loadSettings().sortByActivity).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sortByActivity: 1 }));
    expect(loadSettings().sortByActivity).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sortByActivity: true }));
    expect(loadSettings().sortByActivity).toBe(true);
  });

  it("round-trips through the store setter and the cache hydration", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    try {
      useTermStore.getState().setSortByActivity(true);
      // Proves the field is part of the explicit persist list, not just of the state.
      expect(loadSettings().sortByActivity).toBe(true);
      useTermStore.setState({ sortByActivity: false });
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState().sortByActivity).toBe(true);
      useTermStore.getState().setSortByActivity(false);
      expect(loadSettings().sortByActivity).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("showHiddenProjectFiles", () => {
  beforeEach(() => localStorage.clear());

  it("is off by default and only an explicit boolean true switches it on", () => {
    expect(loadSettings().showHiddenProjectFiles).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ showHiddenProjectFiles: "true" }));
    expect(loadSettings().showHiddenProjectFiles).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ showHiddenProjectFiles: 1 }));
    expect(loadSettings().showHiddenProjectFiles).toBe(false);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ showHiddenProjectFiles: true }));
    expect(loadSettings().showHiddenProjectFiles).toBe(true);
  });

  it("round-trips through the store setter and the cache hydration", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    try {
      useTermStore.getState().setShowHiddenProjectFiles(true);
      expect(loadSettings().showHiddenProjectFiles).toBe(true);
      useTermStore.setState({ showHiddenProjectFiles: false });
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState().showHiddenProjectFiles).toBe(true);
      useTermStore.getState().setShowHiddenProjectFiles(false);
      expect(loadSettings().showHiddenProjectFiles).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("macOS Option key preferences", () => {
  beforeEach(() => localStorage.clear());

  it("defaults both keys to Normal and accepts only explicit boolean true", () => {
    expect(loadSettings()).toMatchObject({ leftOptionAsMeta: false, rightOptionAsMeta: false });
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ leftOptionAsMeta: "true", rightOptionAsMeta: 1 }));
    expect(loadSettings()).toMatchObject({ leftOptionAsMeta: false, rightOptionAsMeta: false });
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ leftOptionAsMeta: true, rightOptionAsMeta: false }));
    expect(loadSettings()).toMatchObject({ leftOptionAsMeta: true, rightOptionAsMeta: false });
  });

  it("round-trips each side independently through store setter and cache hydration", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const prev = {
      leftOptionAsMeta: useTermStore.getState().leftOptionAsMeta,
      rightOptionAsMeta: useTermStore.getState().rightOptionAsMeta,
    };
    try {
      useTermStore.getState().setOptionAsMeta("left", true);
      expect(loadSettings()).toMatchObject({ leftOptionAsMeta: true, rightOptionAsMeta: false });
      useTermStore.getState().setOptionAsMeta("right", true);
      expect(loadSettings()).toMatchObject({ leftOptionAsMeta: true, rightOptionAsMeta: true });
      useTermStore.setState({ leftOptionAsMeta: false, rightOptionAsMeta: false });
      useTermStore.getState().hydrateSettingsFromCache();
      expect(useTermStore.getState()).toMatchObject({ leftOptionAsMeta: true, rightOptionAsMeta: true });
    } finally {
      useTermStore.setState(prev);
      vi.unstubAllGlobals();
    }
  });
});
