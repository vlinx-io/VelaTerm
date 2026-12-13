import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  groupProjectDialogUrl,
  lockGroupNavigation,
  navigateGroupProject,
  navigateNewGroup,
  newGroupDialogUrl,
  readGroupDraft,
  readNewGroupRoute,
  useNewGroupRoute,
  writeGroupDraft,
  writeGroupProjectDraft,
} from "./groupNavigation";

beforeEach(() => {
  lockGroupNavigation(false);
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it("opens a child-group form with a link and restores its parent and draft without a mutation", () => {
  window.history.replaceState(null, "", newGroupDialogUrl("collection", "parent"));
  writeGroupDraft("Research");
  const { result, unmount } = renderHook(() => useNewGroupRoute(true));
  expect(result.current).toEqual({ projectId: "collection", parentGroupId: "parent" });
  expect(readGroupDraft()).toBe("Research");
  const href = window.location.href;
  act(() => navigateNewGroup(null));
  expect(result.current).toBeNull();
  expect(window.location.search).toBe("");
  act(() => {
    window.history.replaceState(null, "", href);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(result.current).toEqual({ projectId: "collection", parentGroupId: "parent" });
  expect(readGroupDraft()).toBe("Research");
  unmount();
});

it("keeps the running form's parent and name until completion allows closing", () => {
  navigateNewGroup("collection", "parent");
  writeGroupDraft("Research");
  const { result, unmount } = renderHook(() => useNewGroupRoute(true));
  lockGroupNavigation(true);
  act(() => {
    window.history.replaceState(null, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(result.current).toEqual({ projectId: "collection", parentGroupId: "parent" });
  expect(readGroupDraft()).toBe("Research");
  act(() => navigateNewGroup(null));
  expect(readNewGroupRoute()).not.toBeNull();
  lockGroupNavigation(false);
  act(() => navigateNewGroup(null));
  expect(result.current).toBeNull();
  unmount();
});

it("renders a URL-backed group form only in the sidebar hook owner", () => {
  navigateNewGroup("collection");
  const { result, unmount } = renderHook(() => useNewGroupRoute(false));
  expect(result.current).toBeNull();
  unmount();
});

it.each(["tauri://localhost", "tauri://localhost/", "http://localhost:23147/"])(
  "clears group dialog params to full origin URL %s",
  (base) => {
    vi.stubGlobal("window", {
      location: { href: `${base}?groupDialog=project&groupId=g1&groupProject=p1` },
    });
    expect(groupProjectDialogUrl(null)).toBe(base);
    expect(newGroupDialogUrl(null)).toBe(base);
  },
);

it("passes full url.href strings to history APIs on tauri://localhost", () => {
  const pushState = vi.fn();
  const replaceState = vi.fn();
  const dispatchEvent = vi.fn();
  vi.stubGlobal("window", {
    location: {
      href: "tauri://localhost?groupDialog=project&groupId=g1",
      search: "?groupDialog=project&groupId=g1",
    },
    history: { pushState, replaceState },
    dispatchEvent,
  });

  writeGroupProjectDraft("proj-1");
  expect(replaceState).toHaveBeenCalledWith(
    null,
    "",
    "tauri://localhost?groupDialog=project&groupId=g1&groupProject=proj-1",
  );

  navigateGroupProject(null);
  expect(pushState).toHaveBeenCalledWith(null, "", "tauri://localhost");
  expect(dispatchEvent).toHaveBeenCalled();
});
