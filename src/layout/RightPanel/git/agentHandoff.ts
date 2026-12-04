//! Spawning a dedicated sibling agent session for a Git task (resolving conflicts, fixing a failed
//! Git command, writing a commit message, or explaining a commit), so the active conversation keeps
//! its own context clean and Git actions also work from plain terminals or project views.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { genId } from "../../../genId";
import { createAgentSession, launchOptions, type AgentSessionContext, type LaunchOption } from "../../../ipc/launch";
import { setCollapsed } from "../../../ipc/tree";
import { isMobileView } from "../../../mobile/detect";
import { navigateMobileSession } from "../../../mobile/sessionNavigation";
import { useTermStore } from "../../../store/termStore";
import { projectRoot, type AgentKind, type Group, type Project, type Session, type SessionKind } from "../../../types";
import { recentAgentChoices } from "../../NewAgentSession/choices";
import { kindLabel } from "../../sessionMenuShared";

const EMPTY_SESSIONS: Session[] = [];
const EMPTY_PROJECTS: Project[] = [];
const EMPTY_GROUPS: Group[] = [];

export interface AgentHandoff {
  /** Display name of the agent that will run the new session, for button labels. */
  label: string;
  /** True while a new session is being created. */
  busy: boolean;
  /** Create and open a new sibling agent session with the given task prompt and optional title. */
  send: (text: string, title?: string) => Promise<void>;
}

export interface AgentHandoffTarget {
  session?: Session;
  projectId?: string | null;
  groupId?: string | null;
  cwd?: string | null;
}

const isAgentKind = (kind: SessionKind): kind is AgentKind => kind !== "terminal" && kind !== "browser";

const trimSep = (value: string) => value.replace(/[\\/]+$/, "");

/** Find the deepest project whose root contains `cwd`. */
function matchProjectByPath(projects: Project[], cwd: string | null | undefined): Project | undefined {
  if (!cwd) return undefined;
  const target = trimSep(cwd);
  let best: Project | undefined;
  let bestLen = -1;
  for (const project of projects) {
    const root = projectRoot(project);
    if (!root) continue;
    const normalized = trimSep(root);
    const same = target === normalized;
    const nested = target.startsWith(`${normalized}/`) || target.startsWith(`${normalized}\\`);
    if ((same || nested) && normalized.length > bestLen) {
      best = project;
      bestLen = normalized.length;
    }
  }
  return best;
}

function pickFallbackAgent(options: LaunchOption[]): { kind: AgentKind; label: string } | null {
  const candidates = options.filter(
    (option): option is LaunchOption & { id: AgentKind } => option.id !== "terminal" && option.acceptsTask,
  );
  if (candidates.length === 0) return null;
  const installed = candidates.filter((option) => option.installed !== false);
  const pool = installed.length > 0 ? installed : candidates;
  const recent = recentAgentChoices();
  for (const id of recent) {
    if (!id.startsWith("kind:")) continue;
    const kind = id.slice("kind:".length);
    const match = pool.find((option) => option.id === kind);
    if (match) return { kind: match.id, label: match.label };
  }
  return { kind: pool[0].id, label: pool[0].label };
}

/**
 * Resolve the agent handoff for the Git panel.
 *
 * - Prefers the active session's agent when viewing an agent session.
 * - Falls back to the most recently used (or first installed) task-capable agent when viewing a
 *   plain terminal, browser tab, or project/group scope.
 * - Always creates a new sibling session instead of injecting messages into the active session.
 */
export function useAgentHandoff(target: AgentHandoffTarget): AgentHandoff | null {
  const { session, projectId: explicitProjectId, groupId: explicitGroupId, cwd } = target;
  const sessions = useTermStore((s) => s.sessions) ?? EMPTY_SESSIONS;
  const projects = useTermStore((s) => s.projects) ?? EMPTY_PROJECTS;
  const groups = useTermStore((s) => s.groups) ?? EMPTY_GROUPS;
  const [fallback, setFallback] = useState<{ kind: AgentKind; label: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const pendingRef = useRef(false);

  const persisted = useMemo(
    () => (session ? sessions.find((item) => item.id === session.id && !item.archivedAt) : undefined),
    [session, sessions],
  );

  const projectId = useMemo(() => {
    if (persisted) return persisted.projectId;
    if (explicitProjectId && projects.some((p) => p.id === explicitProjectId)) return explicitProjectId;
    if (session?.projectId && projects.some((p) => p.id === session.projectId)) return session.projectId;
    return matchProjectByPath(projects, cwd)?.id ?? null;
  }, [persisted, explicitProjectId, session?.projectId, projects, cwd]);

  const groupId = useMemo(() => {
    if (persisted) return persisted.groupId ?? null;
    if (!projectId || !explicitGroupId) return null;
    return groups.some((g) => g.id === explicitGroupId && g.projectId === projectId) ? explicitGroupId : null;
  }, [persisted, projectId, explicitGroupId, groups]);

  const directKind = session && isAgentKind(session.kind) ? session.kind : null;
  const directPresetId = directKind ? session?.agentPresetId ?? null : null;

  useEffect(() => {
    if (directKind || !projectId) {
      setFallback(null);
      return;
    }
    let alive = true;
    launchOptions()
      .then((options) => {
        if (alive) setFallback(pickFallbackAgent(options));
      })
      .catch(() => {
        if (alive) setFallback(null);
      });
    return () => {
      alive = false;
    };
  }, [directKind, projectId]);

  const selected = useMemo(() => {
    if (!projectId) return null;
    if (directKind) {
      return { kind: directKind, presetId: directPresetId, label: kindLabel(directKind) };
    }
    if (fallback) {
      return { kind: fallback.kind, presetId: null, label: fallback.label };
    }
    return null;
  }, [projectId, directKind, directPresetId, fallback]);

  const send = useCallback(
    async (text: string, title?: string) => {
      if (!selected || !projectId || pendingRef.current) return;
      pendingRef.current = true;
      setBusy(true);
      const context: AgentSessionContext = {
        projectId,
        groupId,
        activeSessionId: persisted?.id ?? null,
        placement: "sibling",
      };
      const cleanCwd = cwd?.trim() || undefined;
      const cleanName = title?.trim() || undefined;
      const base = {
        context,
        ...(cleanCwd ? { cwd: cleanCwd } : {}),
        ...(cleanName ? { name: cleanName } : {}),
        prompt: text,
      };
      try {
        let created: Session;
        if (selected.presetId) {
          try {
            created = await createAgentSession({ requestId: genId(), presetId: selected.presetId, ...base });
          } catch (error) {
            // Fall back to the underlying kind if the preset used by the original session was deleted.
            if (!/preset/i.test(String(error))) throw error;
            created = await createAgentSession({ requestId: genId(), kind: selected.kind, ...base });
          }
        } else {
          created = await createAgentSession({ requestId: genId(), kind: selected.kind, ...base });
        }
        useTermStore.setState((state) => ({
          sessions: state.sessions.some((item) => item.id === created.id) ? state.sessions : [...state.sessions, created],
          runtimes: { ...state.runtimes, [created.id]: state.runtimes[created.id] ?? { status: "idle" } },
          ...(text.trim() && created.engine !== "chat"
            ? { pendingPrompts: { ...state.pendingPrompts, [created.id]: text } }
            : {}),
        }));
        const store = useTermStore.getState();
        if (isMobileView()) {
          store.clearNotification?.(created.id);
          navigateMobileSession(created.id);
        } else {
          store.openSession(created.id);
          store.revealSession?.(created.id);
        }
        void setCollapsed(
          created.parentSessionId ? "session" : created.groupId ? "group" : "project",
          created.parentSessionId ?? created.groupId ?? created.projectId,
          false,
        )
          .catch(() => {})
          .then(() => useTermStore.getState().loadTree?.());
      } finally {
        pendingRef.current = false;
        setBusy(false);
      }
    },
    [selected, projectId, groupId, persisted?.id, cwd],
  );

  return useMemo(
    () => (selected ? { label: selected.label, busy, send } : null),
    [selected, busy, send],
  );
}
