//! Fixed sidebar collections. Projects, Tasks and Chat are collection rows the backend creates with well-known
//! IDs (`db/system_collections.rs`); Agents and Terminals exist only here and list what is running right now.
//! None of them can be renamed, deleted or moved, and each carries its own icon color. The activity bar also offers
//! Knowledge and Archived Sessions, which are not collections: a pane showing one lists the knowledge bases or the
//! archived sessions instead of the session tree.

import type { ReactNode } from "react";
import Icons from "../../components/Icons";
import { MemoryIcon } from "../Memory/MemoryIcon";
import type { t as translate } from "../../i18n";
import { effectiveStatus, matchesAgentState, type Project, type Session, type SessionRuntime } from "../../types";

export const SYSTEM_PROJECTS = "vlx-system-projects";
export const SYSTEM_TASKS = "vlx-system-tasks";
export const SYSTEM_CHAT = "vlx-system-chat";
export const LIVE_AGENTS = "vlx-live-agents";
export const LIVE_TERMINALS = "vlx-live-terminals";

export type SystemSection = "projects" | "agents" | "terminals" | "tasks" | "chat";
export type LiveSection = "agents" | "terminals";

const SECTION_BY_ID: Record<string, SystemSection> = {
  [SYSTEM_PROJECTS]: "projects",
  [LIVE_AGENTS]: "agents",
  [LIVE_TERMINALS]: "terminals",
  [SYSTEM_TASKS]: "tasks",
  [SYSTEM_CHAT]: "chat",
};
const ORDER: SystemSection[] = ["projects", "agents", "terminals", "tasks", "chat"];
/** Built-in activity bar sections (Agents sits inside Terminals, below the terminal list). */
export type BuiltinRailSection = Exclude<SystemSection, "agents"> | "schedules" | "archive" | "knowledge";
/** Dynamic activity bar section owned by an enabled plugin (`plugin:<id>`). */
export type PluginRailSection = `plugin:${string}`;
/** A section the activity bar switches to. */
export type RailSection = BuiltinRailSection | PluginRailSection;
/** Anything the sidebar can name and draw an icon for. */
export type SidebarSection = SystemSection | "schedules" | "archive" | "knowledge" | PluginRailSection;
/** Built-in sections in activity bar order. */
export const RAIL_SECTIONS: BuiltinRailSection[] = [
  ...ORDER.filter((section): section is Exclude<SystemSection, "agents"> => section !== "agents"),
  "schedules",
  "archive",
  "knowledge",
];

export const isPluginRailSection = (section: unknown): section is PluginRailSection =>
  typeof section === "string" && section.startsWith("plugin:") && section.length > "plugin:".length;
export function supportsTimeline(section: RailSection, shared: boolean, childMode = "sessions") {
  return !shared && childMode === "sessions" &&
    (section === "projects" || section === "tasks" || section === "chat");
}

export const pluginIdFromSection = (section: unknown): string | null =>
  isPluginRailSection(section) ? section.slice("plugin:".length) : null;
export const pluginRailSection = (pluginId: string): PluginRailSection => `plugin:${pluginId}`;

/** A view the activity bar can open by default on a fresh launch. Any built-in view or enabled
 * rail plugin can be chosen; Mobile App and non-rail sections stay excluded. */
export type DefaultViewSection = RailSection;
export const isDefaultViewSection = (section: string): section is DefaultViewSection =>
  parseRailSection(section) !== undefined;
export const DEFAULT_VIEW_SECTIONS: BuiltinRailSection[] = [...RAIL_SECTIONS];
/** Validate a stored default view; anything else means no default was chosen. */
export const parseDefaultViewSection = (candidate: unknown): DefaultViewSection | undefined =>
  parseRailSection(candidate);

/** Sidebar pane-group section to seed synchronously at startup for a chosen default view.
 * Plugins load asynchronously, so plugin defaults seed Projects first. */
export const landingRailSection = (
  section: DefaultViewSection | null,
  _shareSurface = false,
): RailSection => {
  if (!section || isPluginRailSection(section)) return "projects";
  return section;
};

/** Sections whose contents start expanded. A pane showing one ignores the collapse state shared with Projects, so
 * only what the user collapses in that pane stays collapsed. */
export const sectionStartsExpanded = (section: RailSection): boolean =>
  section === "terminals" || section === "tasks" || section === "chat";

/** Validate a stored or mirrored section name; anything else means no section was given. */
export const parseRailSection = (candidate: unknown): RailSection | undefined =>
  RAIL_SECTIONS.find((section) => section === candidate) ??
  (isPluginRailSection(candidate) ? candidate : undefined);

/** The stored collection behind a section; Terminals, Archive and Knowledge have none. */
export const sectionCollection = (section: RailSection): string | null =>
  section === "projects" ? SYSTEM_PROJECTS : section === "tasks" ? SYSTEM_TASKS : section === "chat" ? SYSTEM_CHAT : null;

export const systemSection = (id: string | null | undefined): SystemSection | null =>
  (id && SECTION_BY_ID[id]) || null;
/** A fixed collection stored in the database. */
export const isSystemCollection = (id: string | null | undefined) =>
  id === SYSTEM_PROJECTS || id === SYSTEM_TASKS || id === SYSTEM_CHAT;
/** Whether a project or collection accepts new direct top-level sessions without a group.
 * Folder projects, Tasks, Chat and plugin-owned collections do; Projects and user collections
 * hold projects, sub-collections and groups only. */
export const allowsDirectSessions = (
  project: Pick<Project, "id" | "rootPath"> | null | undefined,
): boolean =>
  !!project &&
  (project.rootPath.trim().length > 0 ||
    project.id === SYSTEM_TASKS ||
    project.id === SYSTEM_CHAT ||
    project.id.startsWith("vlx-system-plugin-"));
export const systemOrder = (id: string) => {
  const section = systemSection(id);
  return section ? ORDER.indexOf(section) : ORDER.length;
};

const LABEL_KEYS = {
  projects: "systemCollection.projects",
  agents: "systemCollection.agents",
  terminals: "systemCollection.terminals",
  tasks: "systemCollection.tasks",
  chat: "systemCollection.chat",
  schedules: "scheduler.title",
  archive: "memory.collections",
  knowledge: "memory.title",
} as const;
const HINT_KEYS = {
  projects: "systemCollection.projectsHint",
  agents: "systemCollection.agentsHint",
  terminals: "systemCollection.terminalsHint",
  tasks: "systemCollection.tasksHint",
  chat: "systemCollection.chatHint",
} as const;

export const systemLabel = (t: typeof translate, section: SidebarSection) =>
  isPluginRailSection(section) ? pluginIdFromSection(section) ?? section : t(LABEL_KEYS[section]);
export const systemHint = (t: typeof translate, section: SystemSection) => t(HINT_KEYS[section]);

/** Display name of a project row: fixed collections use the interface language, others their own name. */
export function projectDisplayName(t: typeof translate, project: Pick<Project, "id" | "name">) {
  const section = systemSection(project.id);
  return section ? systemLabel(t, section) : project.name;
}

export function SystemCollectionIcon({ section, size = 15 }: { section: SidebarSection; size?: number }): ReactNode {
  const icon = section === "projects" ? <Icons.project size={size} />
    : section === "agents" ? <Icons.bot size={size} />
    : section === "terminals" ? <Icons.terminal size={size} />
    : section === "tasks" ? <Icons.tasks size={size} />
    : section === "schedules" ? <Icons.clock size={size} />
    : section === "archive" ? <Icons.archive size={size} />
    : section === "knowledge" ? <MemoryIcon size={size} />
    : isPluginRailSection(section) ? <Icons.puzzle size={size} />
    : <Icons.chat size={size} />;
  return <span className={`sys-collection-ic is-${isPluginRailSection(section) ? "plugin" : section}`}>{icon}</span>;
}

/** Session type chosen in the New Session tab. Only project sessions belong to a project; task and chat
 * sessions are created in their fixed collections. */
export type SessionType = "task" | "project" | "chat";
export const SESSION_TYPE_COLLECTION: Record<Exclude<SessionType, "project">, string> = {
  task: SYSTEM_TASKS,
  chat: SYSTEM_CHAT,
};
export const sessionTypeOf = (projectId: string | null | undefined): SessionType =>
  projectId === SYSTEM_TASKS ? "task" : projectId === SYSTEM_CHAT ? "chat" : "project";

/** Terminals whose process is running, including drafts that live only in center tabs. */
export function liveTerminalIds(sessions: Session[], drafts: Record<string, Session>, runtimes: Record<string, SessionRuntime>) {
  const running = (s: Session) => s.kind === "terminal" && !s.archivedAt && runtimes[s.id]?.status === "running";
  return [...sessions.filter(running), ...Object.values(drafts).filter(running)].map((s) => s.id);
}

/** Terminals with an agent started inside them. The row goes away when the agent exits. */
export function liveAgentIds(terminalIds: string[], runtimes: Record<string, SessionRuntime>) {
  return terminalIds.filter((id) => !!runtimes[id]?.agent);
}

export interface RailPendingCounts {
  projects: number;
  terminals: number;
  tasks: number;
  chat: number;
}

/** Pending (`asking` or unread) session counts for each session section in the activity bar. */
export function pendingCountsBySection(
  sessions: Session[],
  drafts: Record<string, Session>,
  runtimes: Record<string, SessionRuntime>,
  notifications: Record<string, unknown>,
): RailPendingCounts {
  let projects = 0;
  let tasks = 0;
  let chat = 0;
  for (const s of sessions) {
    if (s.archivedAt) continue;
    const rt = runtimes[s.id];
    if (!matchesAgentState("asking", effectiveStatus(rt), s.id in notifications, rt?.workflowWait)) continue;
    const type = sessionTypeOf(s.projectId);
    if (type === "task") tasks++;
    else if (type === "chat") chat++;
    else projects++;
  }
  let terminals = 0;
  const seenTerminals = new Set<string>();
  for (const id of liveTerminalIds(sessions, drafts, runtimes)) {
    if (seenTerminals.has(id)) continue;
    seenTerminals.add(id);
    const rt = runtimes[id];
    if (matchesAgentState("asking", effectiveStatus(rt), id in notifications, rt?.workflowWait)) {
      terminals++;
    }
  }
  return { projects, terminals, tasks, chat };
}
