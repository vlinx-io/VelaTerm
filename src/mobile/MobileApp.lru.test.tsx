import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { Session } from "../types";

const pageProps = vi.hoisted(
  () => new Map<string, { hidden?: boolean; onBack: () => void; onProcessExit?: () => void }>(),
);
const mountCounts = vi.hoisted(() => new Map<string, number>());

vi.mock("../i18n", () => ({ t: (key: string) => key, useT: () => (key: string) => key }));
vi.mock("../ipc/shareBase", () => ({ isShareSurface: false, shareBasePath: "" }));
vi.mock("../ipc/transport", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../ipc/transport")>()),
  isTauri: false,
}));
vi.mock("../ipc/wsClient", () => ({ wsClient: { onConnState: () => () => {} } }));
vi.mock("../ipc/events", () => ({
  onPresetsChanged: () => Promise.resolve(() => {}),
  onSessionState: () => Promise.resolve(() => {}),
  onTreeChanged: () => Promise.resolve(() => {}),
  onViewRequest: () => Promise.resolve(() => {}),
}));
vi.mock("../ipc/spawnRecovery", () => ({ startSpawnRecovery: () => () => {} }));
vi.mock("../hooks/useNotifications", () => ({ useNotifications: () => {} }));
vi.mock("../store/settingsWatch", () => ({
  refreshSettingsFromBackend: () => Promise.resolve(),
  startSettingsWatch: () => () => {},
}));
vi.mock("../theme", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../theme")>()),
  watchSystemTheme: () => () => {},
}));
vi.mock("../plugins/host", () => ({
  initPluginHost: () => {},
  usePlugins: () => [],
  translatePluginKey: (_id: string, key: string) => key,
}));
vi.mock("../plugins/navigation", () => ({
  clearPluginSearchParams: () => {},
  readPluginRoute: () => null,
  usePluginLocation: () => "",
}));
vi.mock("../plugins/PluginViews", () => ({ PluginCenterRoute: () => null }));
vi.mock("../components/SplitTaskConfirmModal", () => ({ SplitTaskConfirmModal: () => null }));
vi.mock("../components/BindPlanExecuteModal", () => ({ BindPlanExecuteModal: () => null }));
vi.mock("../components/OrchestrationInfoModal", () => ({ OrchestrationInfoModal: () => null }));
vi.mock("../components/SpawnConfirmModal", () => ({ SpawnConfirmModal: () => null }));
vi.mock("../layout/Assist/AssistRequests", () => ({ AssistRequestListener: () => null }));
vi.mock("../remote/ConnectionBanner", () => ({ ConnectionBanner: () => null }));
vi.mock("./pushSubscription", () => ({ bindMobilePush: () => Promise.resolve() }));
vi.mock("./nativeNotifications", () => ({ mobileNotifications: () => null }));
vi.mock("./useMobileTree", () => ({
  useMobileTree: () => ({ loading: false, error: null, refresh: () => Promise.resolve() }),
}));
vi.mock("./SessionListPage", () => ({
  SessionListPage: () => <div data-testid="session-list" />,
}));
vi.mock("./TerminalPage", async () => {
  const React = await import("react");
  return {
    TerminalPage: (props: {
      session: Session;
      hidden?: boolean;
      onBack: () => void;
      onProcessExit?: () => void;
    }) => {
      pageProps.set(props.session.id, {
        hidden: props.hidden,
        onBack: props.onBack,
        onProcessExit: props.onProcessExit,
      });
      React.useEffect(() => {
        mountCounts.set(props.session.id, (mountCounts.get(props.session.id) ?? 0) + 1);
      }, [props.session.id]);
      return (
        <div
          data-testid={`term-page-${props.session.id}`}
          data-hidden={props.hidden ? "true" : "false"}
        />
      );
    },
  };
});

import { useTermStore } from "../store/termStore";
import MobileApp, {
  MAX_KEPT_TERMINAL_SESSIONS,
  pruneTerminalLru,
  touchTerminalLru,
} from "./MobileApp";
import { navigateMobileSession } from "./sessionNavigation";

const makeSession = (id: string, kind: Session["kind"], engine: Session["engine"] = "tui") =>
  ({ id, name: id, kind, engine, projectId: "p1" }) as Session;

const origHref = window.location.href;
const origWidth = window.innerWidth;

beforeEach(() => {
  pageProps.clear();
  mountCounts.clear();
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: 390 });
  window.history.replaceState(null, "", "/?view=mobile");
  useTermStore.setState({
    projects: [],
    sessions: [
      makeSession("s-agy", "antigravity", "tui"),
      makeSession("s-claude", "claude", "tui"),
      makeSession("s-codex", "codex", "tui"),
      makeSession("s-chat", "claude", "chat"),
    ],
    treeLoaded: true,
    loadTree: vi.fn().mockResolvedValue(undefined),
    loadAgentPresets: vi.fn().mockResolvedValue(undefined),
    applyAppearance: vi.fn(),
    clearNotification: vi.fn(),
    setMobileActiveSession: vi.fn(),
    syncSessionStates: vi.fn().mockResolvedValue(undefined),
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  window.history.replaceState(null, "", origHref);
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: origWidth,
  });
});

describe("mobile terminal LRU keep-alive pool", () => {
  it("caps recency list at 2 and prunes deleted or chat sessions", () => {
    expect(MAX_KEPT_TERMINAL_SESSIONS).toBe(2);
    let ids = touchTerminalLru([], "a");
    ids = touchTerminalLru(ids, "b");
    expect(ids).toEqual(["b", "a"]);
    ids = touchTerminalLru(ids, "c");
    expect(ids).toEqual(["c", "b"]);
    ids = touchTerminalLru(ids, "b");
    expect(ids).toEqual(["b", "c"]);

    const remaining = pruneTerminalLru(ids, [
      makeSession("b", "antigravity", "tui"),
      makeSession("c", "codex", "chat"),
    ]);
    expect(remaining).toEqual(["b"]);
  });

  it("keeps at most 2 terminal sessions mounted, hides background sessions, and evicts silently on background exit", () => {
    render(<MobileApp />);
    expect(screen.getByTestId("session-list")).toBeTruthy();

    // Open first terminal session (Antigravity).
    act(() => navigateMobileSession("s-agy"));
    expect(screen.getByTestId("term-page-s-agy").getAttribute("data-hidden")).toBe("false");
    expect(mountCounts.get("s-agy")).toBe(1);

    // Return to session list: Antigravity stays mounted in background without remounting.
    act(() => navigateMobileSession(null));
    expect(screen.getByTestId("session-list")).toBeTruthy();
    expect(screen.getByTestId("term-page-s-agy").getAttribute("data-hidden")).toBe("true");
    expect(mountCounts.get("s-agy")).toBe(1);

    // Open second terminal session (Claude): both Antigravity (hidden) and Claude (visible) stay mounted.
    act(() => navigateMobileSession("s-claude"));
    expect(screen.getByTestId("term-page-s-claude").getAttribute("data-hidden")).toBe("false");
    expect(screen.getByTestId("term-page-s-agy").getAttribute("data-hidden")).toBe("true");

    // Open third terminal session (Codex): oldest (Antigravity) is evicted; pool size stays 2.
    act(() => navigateMobileSession("s-codex"));
    expect(screen.getByTestId("term-page-s-codex").getAttribute("data-hidden")).toBe("false");
    expect(screen.getByTestId("term-page-s-claude").getAttribute("data-hidden")).toBe("true");
    expect(screen.queryByTestId("term-page-s-agy")).toBeNull();

    // Background Claude process exits: silently evicted while Codex stays active in foreground.
    act(() => {
      pageProps.get("s-claude")?.onProcessExit?.();
    });
    expect(screen.queryByTestId("term-page-s-claude")).toBeNull();
    expect(screen.getByTestId("term-page-s-codex").getAttribute("data-hidden")).toBe("false");
    expect(new URLSearchParams(window.location.search).get("session")).toBe("s-codex");
  });
});
