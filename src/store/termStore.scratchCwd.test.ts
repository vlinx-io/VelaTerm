//! A scratch terminal opened for an explicit target starts in that target's directory, not the inspected group's.
import { expect, it } from "vitest";
import { useTermStore } from "./termStore";
import type { Group, Project } from "../types";

const project = (id: string, rootPath: string): Project => ({ id, name: id, rootPath, sortOrder: 0, collapsed: false, createdAt: 0 });

it("uses the explicitly targeted project's root while a group bound elsewhere is inspected", async () => {
  const bound: Group = { id: "g", projectId: "col", name: "g", sortOrder: 0, collapsed: false, createdAt: 0, boundProjectId: "a" };
  useTermStore.setState({
    projects: [project("col", ""), project("a", "/repo/a"), project("b", "/repo/b")],
    groups: [bound],
    sessions: [],
    ephemeralSessions: {},
    activeSessionId: null,
    inspectTarget: { kind: "group", id: "g" },
  });
  await useTermStore.getState().newScratchTab({ target: { projectId: "b" } });
  const { activeSessionId, ephemeralSessions } = useTermStore.getState();
  expect(ephemeralSessions[activeSessionId!]).toMatchObject({ projectId: "b", groupId: null, cwd: "/repo/b" });
});
