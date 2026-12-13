//! Vlinx-style right panel with Files, Info, and Git tabs following the current session directory.
//! Current implementation:
//! - Files tree/preview, session basics, and Git branch/ahead/behind values use real data.
//! - Info resource/turn details and per-file Git changes retain design placeholders until their
//!   backend IPC is available; their DOM structure already matches the design.

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import Icons from "../../components/Icons";
import { useT } from "../../i18n";
import { getSessionCwd } from "../../ipc/commands";
import { useTermStore } from "../../store/termStore";
import { isVirtualProject, projectRoot, resolveProjectPath, workspaceProject, worktreeGroup, type Group, type Project, type Session } from "../../types";
import { isSystemCollection } from "../LeftSidebar/systemCollections";
import { FilesTab } from "./FilesTab";
import { GitTab } from "./git/GitTab";
import { InfoTab } from "./InfoTab";
import { KV, Section } from "./parts";
import { memoryNavigate, useMemoryLocation } from "../Memory/navigation";
import { pluginRouteHidesRightPanel, useLoadedPlugin } from "../../plugins/host";
import { readPluginRoute, usePluginLocation } from "../../plugins/navigation";
import { PluginRightPanelHost } from "../../plugins/PluginViews";
import { isShareSurface } from "../../ipc/shareBase";
import { portsSupported } from "../../remote/ports/portsClient";
import { PortsTab } from "../../remote/ports/PortsTab";
import type { InspectorTab } from "../../theme";
// Brings the Markdown editor with it, so it loads only when a knowledge page first asks for it.
const MemoryInfo = lazy(() => import("../Memory/MemoryInfo").then((module) => ({ default: module.MemoryInfo })));

const INSPECTOR_TABS = [
  { id: "files" as const, label: "Files", Icon: Icons.file },
  { id: "info" as const, label: "Info", Icon: Icons.info },
  { id: "git" as const, label: "Git", Icon: Icons.git },
  ...(portsSupported ? [{ id: "ports" as const, label: "", Icon: Icons.connect }] : []),
];

const isInspectorTab = (tab: string): tab is InspectorTab =>
  INSPECTOR_TABS.some((entry) => entry.id === tab);


/* ===================== Info: real basics and placeholder resources ===================== */



/** Show project/group basics when the selection is not a session; Files and Git use cwd directly. For a group under a
 *  collection, `project` is the project the group is bound to. */
function ScopeInfo({ project, group, path }: { project: Project; group?: Group; path: string | null }) {
  return (
    <Section id="scope" title={group ? "Group" : "Project"} className="scope-section">
      {group && <KV k="group" v={group.name} />}
      <KV k="project" v={project.name} />
      {/* Unbound collections have no directory, so the path row is omitted rather than shown empty. */}
      {path && <KV k="path" v={path} accent />}
    </Section>
  );
}


/* ===================== Container ===================== */

export function RightPanel() {
  const t = useT();
  const width = useTermStore((s) => s.rightWidth);
  const inspectorTab = useTermStore((s) => s.inspectorTab);
  const setInspectorTab = useTermStore((s) => s.setInspectorTab);
  const search=useMemoryLocation();
  const initialInspectorTab = useRef(inspectorTab);
  useEffect(()=>{const tab=new URLSearchParams(search).get("inspector") ?? initialInspectorTab.current;if(isInspectorTab(tab)&&useTermStore.getState().inspectorTab!==tab)setInspectorTab(tab);},[search,setInspectorTab]);
  // Settings and mirror sync can switch the tab without touching the URL. A stale inspector param would
  // make that tab's link equal to the current URL, so clicking it could never switch back. A missing param
  // is written too: otherwise the next unrelated navigation falls back to the initial tab above.
  const previousInspectorTab = useRef(inspectorTab);
  useEffect(()=>{if(previousInspectorTab.current===inspectorTab)return;previousInspectorTab.current=inspectorTab;const url=new URL(window.location.href);if(url.searchParams.get("inspector")!==inspectorTab){url.searchParams.set("inspector",inspectorTab);memoryNavigate(url.href,true,true);}},[inspectorTab]);
  const tabUrl=(tab:string)=>{const url=new URL(window.location.href);url.searchParams.set("inspector",tab);return url.href;};
  // Switching only the inspector leaves the center page mounted, so an unsaved-draft guard has nothing to protect.
  const onlyInspectorChanges=(href:string)=>{const next=new URL(href),current=new URL(window.location.href);next.searchParams.delete("inspector");current.searchParams.delete("inspector");return next.href===current.href;};
  const sessions = useTermStore((s) => s.sessions);
  const ephemeralSessions = useTermStore((s) => s.ephemeralSessions);
  const groups = useTermStore((s) => s.groups);
  const projects = useTermStore((s) => s.projects);
  const inspectTarget = useTermStore((s) => s.inspectTarget);
  const activeSessionId = useTermStore((s) => s.activeSessionId);
  const pluginSearch = usePluginLocation();
  const activePlugin = readPluginRoute(pluginSearch);
  const activePluginRuntime = useLoadedPlugin(activePlugin?.pluginId ?? null);
  const activeGitCwd =
    activePlugin && !pluginRouteHidesRightPanel(pluginSearch)
      ? new URLSearchParams(pluginSearch).get("git") || null
      : null;
  const activeGitProject = activeGitCwd
    ? projects.find((p) => projectRoot(p) === activeGitCwd)
    : undefined;

  // inspectTarget only overrides inspection for projects/groups. Any active-session change clears it
  // through termStore's activeSessionId subscription, even while this panel is unmounted, so no local
  // cleanup effect is needed.

  // Remember the last valid inspection target. Document/browser tabs clear activeSessionId, so this
  // fallback prevents Files, Info, and Git from going blank.
  const lastTargetRef = useRef<{ id: string; kind: string } | null>(null);

  // Resolve the session, owning project, and group by target type. Groups and projects use the project root.
  const resolve = (t: { id: string; kind: string } | null) => {
    let session: Session | undefined;
    let project: Project | undefined;
    let group: Group | undefined;
    if (t?.kind === "session") {
      session = sessions.find((s) => s.id === t.id) ?? ephemeralSessions[t.id];
      project = session ? projects.find((p) => p.id === session!.projectId) : undefined;
    } else if (t?.kind === "group") {
      group = groups.find((g) => g.id === t.id);
      project = group ? projects.find((p) => p.id === group!.projectId) : undefined;
    } else if (t?.kind === "project") {
      project = projects.find((p) => p.id === t.id);
    }
    return { session, project, group };
  };

  // Prefer the repository currently open in Git Workbench; otherwise use a valid project/group override or active session.
  const gitTarget = activeGitProject ? { id: activeGitProject.id, kind: "project" } : null;
  const activeTarget = activeSessionId ? { id: activeSessionId, kind: "session" } : null;
  let resolvedFrom: { id: string; kind: string } | null = gitTarget ?? inspectTarget;
  let { session, project, group } = resolve(resolvedFrom);
  if (!session && !project) {
    resolvedFrom = activeTarget;
    ({ session, project, group } = resolve(activeTarget));
  }
  // Document/browser tabs have no active session. Re-resolve the last valid target so the panel keeps
  // showing the recent workspace; deleted nodes naturally resolve to nothing. Store only valid results.
  if (session || project) {
    lastTargetRef.current = resolvedFrom;
  } else if (!activeGitCwd) {
    ({ session, project, group } = resolve(lastTargetRef.current));
  }
  const [missingCwd, setMissingCwd] = useState<string | null>(null);
  useEffect(() => {
    setMissingCwd(null);
  }, [session?.id]);

  // A session or group filed under a collection works in the project its group is bound to.
  const scopeProject = project
    ? (workspaceProject(projects, groups, project.id, group?.id ?? session?.groupId) ?? project)
    : undefined;
  const projectPath = projectRoot(scopeProject) ?? (session ? null : resolveProjectPath(projects, project));
  const groupWorktree = group ? worktreeGroup(groups, group.id)?.worktreePath : null;
  const rawCwd = activeGitCwd || session?.worktreePath || session?.cwd || groupWorktree || projectPath || null;
  const cwd =
    rawCwd && rawCwd === missingCwd && projectPath && projectPath !== rawCwd
      ? projectPath
      : rawCwd;
  const canFallbackToProject = !!cwd && !!projectPath && cwd !== projectPath;
  const handleMissingRoot = (missingPath: string) => {
    setMissingCwd(missingPath);
    if (!session) return;
    const sessionId = session.id;
    const st = useTermStore.getState();
    if (st.ephemeralSessions[sessionId]?.cwd === missingPath) {
      // Repair an ephemeral split/scratch terminal whose captured startup cwd no longer exists so
      // CenterPane branch chips and subsequent focus changes stop referencing the missing path.
      const running = st.runtimes[sessionId]?.status === "running" && session.engine !== "chat";
      useTermStore.setState((state) => {
        const cur = state.ephemeralSessions[sessionId];
        if (!cur || cur.cwd !== missingPath) return {};
        return {
          ephemeralSessions: {
            ...state.ephemeralSessions,
            [sessionId]: { ...cur, cwd: null },
          },
        };
      });
      if (running) {
        void getSessionCwd(sessionId)
          .then((live) => {
            if (!live || live === missingPath) return;
            useTermStore.setState((state) => {
              const cur = state.ephemeralSessions[sessionId];
              if (!cur || cur.cwd !== null) return {};
              return {
                ephemeralSessions: {
                  ...state.ephemeralSessions,
                  [sessionId]: { ...cur, cwd: live === projectPath ? null : live },
                },
              };
            });
          })
          .catch(() => {});
      }
    }
  };

  // When an active plugin provides its own RightPanel component (e.g. File Manager inspector), mount it here.
  if (activePlugin && activePluginRuntime?.registration?.RightPanel && !isShareSurface) {
    return (
      <aside className="col col-right" style={{ width, borderLeft: "none" }}>
        <PluginRightPanelHost pluginId={activePlugin.pluginId} />
      </aside>
    );
  }

  // A stored or mirrored "ports" selection has no panel outside SSH remote windows.
  const activeTab: InspectorTab = isInspectorTab(inspectorTab) ? inspectorTab : "info";
  // An open knowledge entry or archived session takes over the Info tab while its page is showing.
  const memoryRoute = new URLSearchParams(search).get("memory") ?? "";
  const memoryInfoRoute = /^(entry|history|collection)\//.test(memoryRoute) ? memoryRoute : "";

  const folderProject = project && !isVirtualProject(project) ? project : null;
  const persistedSession = session && !ephemeralSessions[session.id] ? session : null;
  const userCollection = project && isVirtualProject(project) && !isSystemCollection(project.id) ? project : null;
  const extraRootsTarget: { kind: "project" | "session"; id: string } | null = isShareSurface
    ? null
    : folderProject
      ? { kind: "project", id: folderProject.id }
      : persistedSession
        ? { kind: "session", id: persistedSession.id }
        : userCollection && !!cwd
          ? { kind: "project", id: userCollection.id }
          : null;
  const extraRoots = isShareSurface
    ? []
    : folderProject
      ? (folderProject.extraRoots ?? [])
      : persistedSession
        ? (persistedSession.extraRoots ?? [])
        : userCollection
          ? (userCollection.extraRoots ?? [])
          : [];
  const handleAddExtraRoot = extraRootsTarget
    ? (path: string) => useTermStore.getState().addExtraRoot(extraRootsTarget.kind, extraRootsTarget.id, path)
    : undefined;
  const handleRemoveExtraRoot = extraRootsTarget
    ? (path: string) => useTermStore.getState().removeExtraRoot(extraRootsTarget.kind, extraRootsTarget.id, path)
    : undefined;

  return (
    <aside className="col col-right" style={{ width, borderLeft: "none" }}>
      <nav className="insp-tabs">
        {INSPECTOR_TABS.map(({ id, label, Icon }) => (
          <a
            href={tabUrl(id)}
            title={id === "ports" ? t("ports.title") : label}
            aria-label={id === "ports" ? t("ports.title") : label}
            aria-current={activeTab === id ? "page" : undefined}
            key={id}
            className={"insp-tab" + (activeTab === id ? " on" : "")}
            onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();const href=tabUrl(id);memoryNavigate(href,false,onlyInspectorChanges(href));}}
          >
            <Icon size={15} />
          </a>
        ))}
      </nav>
      <div className="insp-body" style={{ display: "flex", flexDirection: "column" }}>
        {activeTab === "files" && (
          <FilesTab
            rootPath={cwd}
            rootName={project?.name ?? null}
            extraRoots={extraRoots}
            onAddExtraRoot={handleAddExtraRoot}
            onRemoveExtraRoot={handleRemoveExtraRoot}
            onMissingRoot={canFallbackToProject ? handleMissingRoot : undefined}
          />
        )}
        {activeTab === "info" &&
          (memoryInfoRoute ? (
            <Suspense fallback={null}><MemoryInfo route={memoryInfoRoute} /></Suspense>
          ) : session ? (
            <InfoTab key={session.id} session={session} cwd={cwd} />
          ) : project ? (
            <ScopeInfo project={scopeProject ?? project} group={group} path={projectPath} />
          ) : (
            <div className="insp-section" style={{ color: "var(--text-faint)" }}>
              {t("panel.noSession")}
            </div>
          ))}
        {activeTab === "git" && (
          <GitTab
            path={cwd}
            session={session}
            projectId={project?.id ?? null}
            groupId={group?.id ?? null}
          />
        )}
        {activeTab === "ports" && <PortsTab />}
      </div>
    </aside>
  );
}
