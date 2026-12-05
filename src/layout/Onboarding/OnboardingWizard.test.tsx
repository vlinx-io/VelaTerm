// @vitest-environment jsdom
//! Unit tests for the first-run onboarding wizard: URL routing on Tauri origins, first-run vs
//! existing-user gating, theme/typography live updates, batch agent project import, and Ready launchpad.

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isOnboardingCompleted,
  ONBOARDING_COMPLETED_KEY,
  resetOnboardingRunCacheForTests,
} from "../../ipc/onboarding";
import { useTermStore } from "../../store/termStore";
import { OnboardingWizard } from "./OnboardingWizard";
import { onboardingUrl, readOnboardingRoute } from "./navigation";
import { useOnboardingGate } from "./useOnboardingGate";

const discoverMock = vi.fn();
const importProjectsMock = vi.fn();
const openNewSessionMock = vi.fn();
const catalogMock = vi.fn();

vi.mock("../../ipc/tree", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../ipc/tree")>()),
  discoverAgentProjects: (...args: unknown[]) => discoverMock(...args),
  importAgentProjects: (...args: unknown[]) => importProjectsMock(...args),
}));

vi.mock("../NewSession/navigation", () => ({
  openNewSession: (...args: unknown[]) => openNewSessionMock(...args),
}));

vi.mock("../../hooks/useAgentRuntime", () => ({
  useAgentRuntimeCatalog: () => catalogMock(),
}));

vi.mock("../../hooks/nativeViewSuspend", () => ({
  useSuspendNativeViews: () => {},
}));

vi.mock("../../ipc/settingsSync", () => ({
  pushSetting: vi.fn(),
  flushNow: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../store/settingsWatch", () => ({
  isInitialSettingsPending: () => false,
  subscribeInitialSettingsPending: () => () => {},
}));

vi.mock("../../platform", () => ({
  env: { isElectron: false, isTauri: true, isMac: true, hasNativeHost: true },
  platform: {
    fonts: {
      catalog: vi.fn().mockResolvedValue({
        families: ["Inter", "JetBrains Mono", "Fira Code"],
        systemFontsAvailable: true,
      }),
    },
  },
}));

function GateProbe() {
  const gate = useOnboardingGate();
  return <div data-testid="gate">{`${gate.open}:${gate.explicit}:${gate.step}`}</div>;
}

describe("Onboarding navigation URLs", () => {
  const originalLocation = window.location;

  afterEach(() => {
    Object.defineProperty(window, "location", { value: originalLocation, configurable: true });
    window.history.replaceState(null, "", "/");
  });

  it("clears onboarding query parameters cleanly on tauri://localhost without returning empty string", () => {
    Object.defineProperty(window, "location", {
      value: new URL("tauri://localhost?onboarding=1&onboardingStep=projects"),
      configurable: true,
    });
    expect(readOnboardingRoute(window.location.search)).toEqual({ open: true, step: "projects" });
    expect(onboardingUrl(false)).toBe("tauri://localhost");
    expect(onboardingUrl(true, "ready")).toBe("tauri://localhost?onboarding=1&onboardingStep=ready");
    expect(onboardingUrl(true, "appearance")).toBe("tauri://localhost?onboarding=1");
  });
});

describe("useOnboardingGate", () => {
  beforeEach(() => {
    localStorage.clear();
    resetOnboardingRunCacheForTests();
    window.history.replaceState(null, "", "/");
    useTermStore.setState({
      treeLoaded: true,
      projects: [],
      sessions: [],
    });
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    resetOnboardingRunCacheForTests();
    window.history.replaceState(null, "", "/");
  });

  it("auto-opens on a fresh empty workspace", () => {
    render(<GateProbe />);
    expect(screen.getByTestId("gate").textContent).toBe("true:false:appearance");
  });

  it("silently marks existing users completed without opening the wizard", async () => {
    useTermStore.setState({
      treeLoaded: true,
      projects: [
        {
          id: "p1",
          name: "existing-repo",
          rootPath: "/Users/dev/existing-repo",
          color: "#10b981",
          sortOrder: 0,
          collapsed: false,
          createdAt: 1,
        },
      ],
      sessions: [],
    });
    render(<GateProbe />);
    expect(screen.getByTestId("gate").textContent).toBe("false:false:appearance");
    await waitFor(() => {
      expect(isOnboardingCompleted()).toBe(true);
      expect(localStorage.getItem(ONBOARDING_COMPLETED_KEY)).toBe("1");
    });
  });

  it("reopens on demand through ?onboarding=1 even when already completed", () => {
    localStorage.setItem(ONBOARDING_COMPLETED_KEY, "1");
    window.history.replaceState(null, "", "/?onboarding=1&onboardingStep=typography");
    render(<GateProbe />);
    expect(screen.getByTestId("gate").textContent).toBe("true:true:typography");
  });
});

describe("OnboardingWizard flow", () => {
  const loadTreeMock = vi.fn().mockResolvedValue(undefined);
  const openSessionMock = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    resetOnboardingRunCacheForTests();
    window.history.replaceState(null, "", "/");
    document.documentElement.dataset.density = "regular";
    document.documentElement.style.removeProperty("--ui-fs");
    document.documentElement.style.removeProperty("--chat-fs");
    discoverMock.mockReset();
    importProjectsMock.mockReset();
    openNewSessionMock.mockReset();
    loadTreeMock.mockClear();
    openSessionMock.mockClear();

    catalogMock.mockReturnValue({
      items: [
        { agent: "antigravity", source: "external", available: true, method: "direct" },
        { agent: "claude", source: "external", available: true, method: "direct" },
        { agent: "codex", source: "managed", available: true, method: "direct" },
      ],
      loading: false,
      refresh: vi.fn(),
      refreshEnvironment: vi.fn(),
    });

    discoverMock.mockResolvedValue({
      projects: [
        {
          directory: "/Users/dev/demo-web",
          name: "demo-web",
          agents: ["claude", "codex"],
          sessionCount: 3,
          importableSessionCount: 3,
          lastUpdatedAt: Date.now(),
          imported: false,
          existingProjectId: null,
          recentSessions: [
            {
              kind: "claude",
              agentSessionId: "c-100",
              title: "Refactor login flow",
              cwd: "/Users/dev/demo-web",
              updatedAt: Date.now(),
              imported: false,
            },
            {
              kind: "codex",
              agentSessionId: "x-200",
              title: "Fix CI cache",
              cwd: "/Users/dev/demo-web",
              updatedAt: Date.now() - 10_000,
              imported: false,
            },
            {
              kind: "claude",
              agentSessionId: "c-101",
              title: "Add dark mode",
              cwd: "/Users/dev/demo-web",
              updatedAt: Date.now() - 20_000,
              imported: false,
            },
          ],
          sessions: [
            {
              kind: "claude",
              agentSessionId: "c-100",
              title: "Refactor login flow",
              cwd: "/Users/dev/demo-web",
              updatedAt: Date.now(),
              imported: false,
            },
            {
              kind: "codex",
              agentSessionId: "x-200",
              title: "Fix CI cache",
              cwd: "/Users/dev/demo-web",
              updatedAt: Date.now() - 10_000,
              imported: false,
            },
            {
              kind: "claude",
              agentSessionId: "c-101",
              title: "Add dark mode",
              cwd: "/Users/dev/demo-web",
              updatedAt: Date.now() - 20_000,
              imported: false,
            },
          ],
        },
      ],
      warnings: [],
    });

    importProjectsMock.mockResolvedValue({
      projects: [
        {
          project: {
            id: "proj-1",
            name: "demo-web",
            rootPath: "/Users/dev/demo-web",
            color: "#10b981",
            sortOrder: 0,
            collapsed: false,
            createdAt: 1,
          },
          importedSessions: [
            {
              id: "sess-1",
              projectId: "proj-1",
              name: "Refactor login flow",
              kind: "claude",
              sortOrder: 0,
              createdAt: 1,
              engine: "chat",
            },
          ],
        },
      ],
      totalProjects: 1,
      totalSessions: 1,
      warnings: [],
    });

    useTermStore.setState({
      theme: "dark",
      darkStyle: "classic",
      lightStyle: "classic",
      darkAccent: "green",
      lightAccent: "blue",
      density: "regular",
      projects: [],
      sessions: [],
      loadTree: loadTreeMock,
      openSession: openSessionMock,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("walks through Theme -> Typography -> Import Agent Projects -> Ready with Antigravity/Claude/Codex and resumes latest session", async () => {
    render(<OnboardingWizard explicitRoute={false} routeStep="appearance" />);

    // Step 1: Select Tokyo Night theme and advance to Typography.
    fireEvent.click(screen.getByRole("radio", { name: "Tokyo Night" }));
    expect(useTermStore.getState().darkStyle).toBe("tokyo-night");
    fireEvent.click(screen.getByRole("button", { name: /Next: Typography/i }));

    // Step 2: Tune interface size and advance to Import Projects (no 3-tier display size cards).
    expect(screen.queryByRole("radiogroup", { name: "Density" })).toBeNull();
    expect(within(screen.getByRole("group", { name: "Interface size" })).getByText("13px")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Next: Import Projects/i }));

    // Step 3: Discovered project is pre-selected; filter by agent and pick sessions via multi-select dropdowns.
    await waitFor(() => {
      expect(screen.getAllByText("demo-web").length).toBeGreaterThanOrEqual(2);
    });
    expect(screen.getByRole("button", { name: /Import 1 project · 3 sessions/i })).toBeTruthy();

    // Open the AI agent multi-select dropdown and uncheck Codex.
    const agentFilterTrigger = screen.getByRole("combobox", { name: "Filter by AI agent" });
    fireEvent.click(agentFilterTrigger);
    fireEvent.click(screen.getByRole("option", { name: /Codex/i }));
    fireEvent.keyDown(agentFilterTrigger, { key: "Escape" });
    expect(screen.getByRole("button", { name: /Import 1 project · 2 sessions/i })).toBeTruthy();

    // Open the project's sessions multi-select dropdown: Codex session is filtered out; uncheck "Add dark mode".
    const sessionsTrigger = screen.getByRole("combobox", {
      name: /demo-web · Conversations to import per project/i,
    });
    fireEvent.click(sessionsTrigger);
    expect(screen.queryByRole("option", { name: /Fix CI cache/i })).toBeNull();
    expect(screen.getByRole("option", { name: /Refactor login flow/i })).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: /Add dark mode/i }));
    fireEvent.keyDown(sessionsTrigger, { key: "Escape" });

    const importBtn = screen.getByRole("button", { name: /Import 1 project · 1 session/i });
    await act(async () => {
      fireEvent.click(importBtn);
    });

    expect(importProjectsMock).toHaveBeenCalledWith([
      {
        directory: "/Users/dev/demo-web",
        importSessions: true,
        selectedSessions: [{ kind: "claude", agentSessionId: "c-100" }],
      },
    ]);
    expect(loadTreeMock).toHaveBeenCalled();

    // Step 4: Ready screen shows Antigravity, Claude, and Codex plus the instant-resume action.
    await waitFor(() => {
      expect(screen.getByText("Your workspace is ready")).toBeTruthy();
    });
    expect(screen.getByText("Antigravity")).toBeTruthy();
    expect(screen.getByText("Claude")).toBeTruthy();
    expect(screen.getByText("Codex")).toBeTruthy();
    expect(screen.getByText("demo-web · Refactor login flow")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Resume latest imported conversation/i }));
    expect(isOnboardingCompleted()).toBe(true);
    expect(openSessionMock).toHaveBeenCalledWith("sess-1");
  });

  it("omits 3-tier display size cards, shows default font sizes, and restores defaults cleanly", async () => {
    useTermStore.setState({
      density: "regular",
      uiFontSize: null,
      termFontSize: 13,
      chatFontSize: null,
    });
    render(<OnboardingWizard explicitRoute={false} routeStep="typography" />);
    await waitFor(() => {
      expect(discoverMock).toHaveBeenCalled();
    });

    expect(screen.queryByRole("radiogroup", { name: "Density" })).toBeNull();
    expect(screen.queryByTestId("onb-preview-display-size")).toBeNull();
    expect(within(screen.getByRole("group", { name: "Interface size" })).getByText("13px")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Terminal size" })).getByText("13px")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Conversation font size" })).getByText("13.5px")).toBeTruthy();

    // Manually override UI, terminal, and conversation font sizes, then restore defaults.
    act(() => {
      useTermStore.getState().setUiFontSize(15);
      useTermStore.getState().setTermFontSize(16);
      useTermStore.getState().setChatFontSize(20);
    });
    expect(useTermStore.getState().uiFontSize).toBe(15);
    expect(useTermStore.getState().termFontSize).toBe(16);
    expect(useTermStore.getState().chatFontSize).toBe(20);
    fireEvent.click(screen.getByRole("button", { name: /Restore default fonts/i }));
    expect(useTermStore.getState().uiFontSize).toBeNull();
    expect(useTermStore.getState().termFontSize).toBe(13);
    expect(useTermStore.getState().chatFontSize).toBeNull();
  });
});
