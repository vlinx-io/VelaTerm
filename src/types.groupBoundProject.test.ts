//! Which directory project a group or session works in when it is filed under a collection.

import { describe, expect, it } from "vitest";
import {
  type Group, type Project, groupBoundProject, groupBoundRoot, sessionRoot, workspaceProject, worktreeRepoRoot,
} from "./types";

const project = (id: string, rootPath: string): Project => ({
  id, name: id, rootPath, sortOrder: 0, collapsed: false, createdAt: 0,
});

const group = (id: string, parentGroupId: string | null, boundProjectId: string | null = null): Group => ({
  id, projectId: "collection", parentGroupId, name: id, sortOrder: 0, collapsed: false, createdAt: 0, boundProjectId,
});

describe("groupBoundProject", () => {
  const projects = [project("site", "/work/site"), project("app", "/work/app"), project("collection", "")];
  const groups = [
    group("outer", null, "site"),
    group("nested", "outer"),
    group("own", "outer", "app"),
    group("toCollection", "outer", "collection"),
    group("toMissing", "outer", "gone"),
    group("plain", null),
  ];

  it("returns the group's own binding", () => {
    expect(groupBoundProject(groups, projects, "outer")?.id).toBe("site");
    expect(groupBoundRoot(groups, projects, "outer")).toBe("/work/site");
  });

  it("inherits the nearest ancestor's binding", () => {
    expect(groupBoundProject(groups, projects, "nested")?.id).toBe("site");
  });

  it("lets a nested binding override its ancestor", () => {
    expect(groupBoundProject(groups, projects, "own")?.id).toBe("app");
  });

  it("skips bindings to collections and removed projects", () => {
    expect(groupBoundProject(groups, projects, "toCollection")?.id).toBe("site");
    expect(groupBoundProject(groups, projects, "toMissing")?.id).toBe("site");
  });

  it("returns null without a binding or a group", () => {
    expect(groupBoundProject(groups, projects, "plain")).toBeNull();
    expect(groupBoundRoot(groups, projects, null)).toBeNull();
  });
});

describe("workspaceProject and sessionRoot", () => {
  const projects = [project("site", "/work/site"), project("app", "/work/app"), project("collection", "")];
  const groups = [group("bound", null, "site"), group("loose", null)];

  it("keeps a directory project as the workspace of everything filed under it", () => {
    expect(workspaceProject(projects, groups, "app", "bound")?.id).toBe("app");
    expect(sessionRoot(projects, groups, { projectId: "app", groupId: null })).toBe("/work/app");
  });

  it("uses the group's bound project under a collection", () => {
    expect(workspaceProject(projects, groups, "collection", "bound")?.id).toBe("site");
    expect(sessionRoot(projects, groups, { projectId: "collection", groupId: "bound" })).toBe("/work/site");
  });

  it("falls back to the collection itself without a binding", () => {
    expect(workspaceProject(projects, groups, "collection", "loose")?.id).toBe("collection");
    expect(sessionRoot(projects, groups, { projectId: "collection", groupId: "loose" })).toBeNull();
    expect(sessionRoot(projects, groups, null)).toBeNull();
  });
});

describe("worktreeRepoRoot", () => {
  const projects = [project("site", "/work/site"), project("app", "/work/app"), project("collection", "")];
  const groups = [
    { ...group("checkout", null, "app"), worktreePath: "/work/site/.vlx-worktrees/feature" },
    group("nested", "checkout"),
    group("bound", null, "app"),
  ];

  it("prefers the group's worktree over the project it is bound to", () => {
    expect(worktreeRepoRoot(projects, groups, { projectId: "collection", groupId: "nested" }))
      .toBe("/work/site/.vlx-worktrees/feature");
  });

  it("prefers the parent session's directory, then falls back to the session root", () => {
    expect(worktreeRepoRoot(projects, groups, { projectId: "collection", groupId: "nested", parentCwd: "/own" }))
      .toBe("/own");
    expect(worktreeRepoRoot(projects, groups, { projectId: "collection", groupId: "bound" })).toBe("/work/app");
    expect(worktreeRepoRoot(projects, groups, { projectId: "collection", groupId: null })).toBeNull();
  });
});
