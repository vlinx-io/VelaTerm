import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  MobileSessionLink,
  mobileSessionUrl,
  navigateMobileSession,
  openMobileSessionFromHost,
  seedDirectMobileSessionHistory,
  stepBackMobileSession,
  useMobileSessionNavigation,
} from "./sessionNavigation";

function Location() {
  const { sessionId, view, panel } = useMobileSessionNavigation();
  return <output>{`${sessionId ?? "list"}:${view}:${panel ?? "none"}`}</output>;
}
afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
});

describe("mobile session URLs", () => {
  it("restores a direct history URL without a preceding navigation", () => {
    history.replaceState(null, "", "/?view=mobile&session=kiro-1&sessionView=history");
    render(<Location />);
    expect(screen.getByText("kiro-1:history:none")).toBeTruthy();
  });

  it("preserves the connection path and unrelated query/hash while encoding session identity", () => {
    history.replaceState(null, "", "/share/project?view=mobile&filter=active#anchor");
    expect(mobileSessionUrl("id +&", "history")).toBe(
      `${location.origin}/share/project?view=mobile&filter=active&session=id+%2B%26&sessionView=history#anchor`,
    );
  });

  it("provides actual terminal/history link targets and updates the mounted view", () => {
    render(
      <>
        <Location />
        <MobileSessionLink sessionId="kiro-1" view="history">
          History
        </MobileSessionLink>
      </>,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe(`${location.origin}/?session=kiro-1&sessionView=history`);
    fireEvent.click(link);
    expect(screen.getByText("kiro-1:history:none")).toBeTruthy();
    act(() => navigateMobileSession("kiro-1"));
    expect(screen.getByText("kiro-1:terminal:none")).toBeTruthy();
    expect(location.search).toBe("?session=kiro-1");
  });

  it("restores history and terminal modes through browser back and forward", async () => {
    history.replaceState(null, "", "/?session=kiro-1");
    render(<Location />);
    act(() => navigateMobileSession("kiro-1", "history"));
    act(() => history.back());
    await waitFor(() => expect(screen.getByText("kiro-1:terminal:none")).toBeTruthy());
    act(() => history.forward());
    await waitFor(() => expect(screen.getByText("kiro-1:history:none")).toBeTruthy());
  });

  it("drops the old view and inspector panel when navigating to another session or the list", () => {
    history.replaceState(null, "", "/?session=old&sessionView=history&mobilePanel=git&view=mobile");
    act(() => navigateMobileSession("new"));
    expect(location.search).toBe("?session=new&view=mobile");
    act(() => navigateMobileSession(null));
    expect(location.search).toBe("?view=mobile");
  });

  it("does not add duplicate history entries when reopening the current view", () => {
    history.replaceState(null, "", "/?session=kiro-1&sessionView=history");
    const length = history.length;
    act(() => navigateMobileSession("kiro-1", "history"));
    expect(history.length).toBe(length);
  });

  it("seeds the session list underneath a direct notification URL so Back pops to the list", async () => {
    history.replaceState(null, "", "/?view=mobile&session=notif-1");
    seedDirectMobileSessionHistory();
    render(<Location />);
    expect(screen.getByText("notif-1:terminal:none")).toBeTruthy();

    act(() => {
      expect(stepBackMobileSession()).toBe(true);
    });
    await waitFor(() => expect(screen.getByText("list:terminal:none")).toBeTruthy());
    expect(location.search).toBe("?view=mobile");
  });

  it("switches sessions in place via openMobileSessionFromHost while keeping a single Back step to list", async () => {
    history.replaceState(null, "", "/?view=mobile");
    seedDirectMobileSessionHistory();
    render(<Location />);
    expect(screen.getByText("list:terminal:none")).toBeTruthy();

    act(() => {
      expect(openMobileSessionFromHost("s-first")).toBe(true);
    });
    expect(screen.getByText("s-first:terminal:none")).toBeTruthy();

    act(() => {
      expect(openMobileSessionFromHost("s-second")).toBe(true);
    });
    expect(screen.getByText("s-second:terminal:none")).toBeTruthy();

    act(() => {
      expect(stepBackMobileSession()).toBe(true);
    });
    await waitFor(() => expect(screen.getByText("list:terminal:none")).toBeTruthy());
  });

  it("unwinds inspector panel before leaving the active session", async () => {
    history.replaceState(null, "", "/?view=mobile");
    seedDirectMobileSessionHistory();
    render(<Location />);
    act(() => navigateMobileSession("s1"));
    act(() => navigateMobileSession("s1", "terminal", false, "git"));
    expect(screen.getByText("s1:terminal:git")).toBeTruthy();

    act(() => {
      expect(stepBackMobileSession()).toBe(true);
    });
    await waitFor(() => expect(screen.getByText("s1:terminal:none")).toBeTruthy());

    act(() => {
      expect(stepBackMobileSession()).toBe(true);
    });
    await waitFor(() => expect(screen.getByText("list:terminal:none")).toBeTruthy());
  });

  it("clears open newAgent picker, menus, and subview stack when opening a notification session in place", async () => {
    history.replaceState(null, "", "/?view=mobile");
    seedDirectMobileSessionHistory();
    render(<Location />);
    act(() => navigateMobileSession("s-old"));
    act(() => navigateMobileSession("s-old", "terminal", false, "git"));
    // Simulate a stray newAgent query param and open menu alongside the panel.
    const dirty = new URL(window.location.href);
    dirty.searchParams.set("newAgent", "req-1");
    dirty.searchParams.set("agentProject", "p1");
    history.replaceState(history.state, "", dirty.href);
    const details = document.createElement("details");
    details.className = "m-menu";
    details.setAttribute("open", "");
    document.body.appendChild(details);

    act(() => {
      expect(openMobileSessionFromHost("s-notif")).toBe(true);
    });
    expect(details.hasAttribute("open")).toBe(false);
    expect(screen.getByText("s-notif:terminal:none")).toBeTruthy();
    expect(new URLSearchParams(location.search).has("newAgent")).toBe(false);

    // Single Back step must go directly to the session list, never back to s-old.
    act(() => {
      expect(stepBackMobileSession()).toBe(true);
    });
    await waitFor(() => expect(screen.getByText("list:terminal:none")).toBeTruthy());
    details.remove();
  });

  it("replaces inspector tabs via MobileSessionLink replace prop so one Back closes the sheet", async () => {
    history.replaceState(null, "", "/?view=mobile");
    seedDirectMobileSessionHistory();
    render(
      <>
        <Location />
        <MobileSessionLink sessionId="s1" panel="files" replace={true}>
          Files
        </MobileSessionLink>
      </>,
    );
    act(() => navigateMobileSession("s1"));
    act(() => navigateMobileSession("s1", "terminal", false, "git"));
    fireEvent.click(screen.getByRole("link", { name: "Files" }));
    expect(screen.getByText("s1:terminal:files")).toBeTruthy();

    act(() => {
      expect(stepBackMobileSession()).toBe(true);
    });
    await waitFor(() => expect(screen.getByText("s1:terminal:none")).toBeTruthy());
  });

  it("returns full tauri://localhost URL without trailing slash when clearing query routes", () => {
    const originalLocation = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: new URL("tauri://localhost?session=s1&sessionView=history&mobilePanel=files"),
    });
    try {
      expect(mobileSessionUrl(null)).toBe("tauri://localhost");
      expect(mobileSessionUrl("agy-1", "terminal", "git")).toBe("tauri://localhost?session=agy-1&mobilePanel=git");
    } finally {
      Object.defineProperty(window, "location", {
        configurable: true,
        value: originalLocation,
      });
    }
  });
});
