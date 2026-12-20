//! New Session tab: pick where and how an agent session runs, type its first task, and start it. Every
//! choice is resolved again by the backend at creation; this view only offers what the backend reports.
//!
//! A session type switch (task, project, chat) and a setup card (project, agent, model, effort, permission) sit
//! above a chat-style composer. Only project sessions pick a project; task and chat sessions are created in the
//! fixed Tasks and Chat collections, so the tab's location alone says which type it is.
//!
//! Images pasted into the task go with it: a conversation receives them with its first message, and a
//! terminal session gets uploaded copies whose paths are added to its first task, as a terminal paste does.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { AgentPermissionSelect } from "../../components/AgentPermissionSelect";
import Icons from "../../components/Icons";
import { LaunchField, ModelEffortFields, buildEffortChips, useLaunchModels } from "../../components/LaunchFields";
import Select from "../../components/Select";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { PopoverHiddenBoundary } from "../../components/ui/popover";
import { useTaskImages } from "../../components/useTaskImages";
import { genId } from "../../genId";
import { useGitBranchInfo } from "../../hooks/useGitBranch";
import { useT } from "../../i18n";
import {
  createAgentSession, prepareAgentSession, type AgentSessionContext, type LaunchOption,
} from "../../ipc/launch";
import { uploadImage } from "../../ipc/transport";
import { setCollapsed } from "../../ipc/tree";
import { defaultEngineFor } from "../../store/settings";
import { extOf } from "../../terminal/imageInput";
import { useTermStore, type NewSessionTab } from "../../store/termStore";
import {
  hasTerminalInterface, isVirtualProject, supportsChatEngine, supportsPermissionToggle, worktreeRepoRoot,
  type AgentPreset, type SessionEngine, type SessionKind,
} from "../../types";
import { dataUrl, type Attachment } from "../CenterPane/session/attachments";
import { PresetIcon } from "../agentPresetIcon";
import { agentChoices, recentAgentChoices, recentProjectId, rememberAgentChoice, rememberProject, type AgentChoice } from "../NewAgentSession/choices";
import { kindIconEl } from "../sessionViewers/sessionMeta";
import { Seg } from "../TitleBar/settingsParts";
import {
  allowsDirectSessions, isSystemCollection, SESSION_TYPE_COLLECTION, sessionTypeOf, SystemCollectionIcon, systemLabel, type SessionType,
  type SystemSection,
} from "../LeftSidebar/systemCollections";
import { worktreeName as worktreeBasename } from "../LeftSidebar/worktreeNodes";
import "./new-session.css";

interface Prepared { key: string; options: LaunchOption[]; presets: AgentPreset[]; locationNames: string[] }

const SESSION_TYPES: { type: SessionType; section: SystemSection; label: "newSession.typeTask" | "newSession.typeProject" | "newSession.typeChat";
  hint: "newSession.typeTaskHint" | "newSession.typeProjectHint" | "newSession.typeChatHint" }[] = [
  { type: "project", section: "projects", label: "newSession.typeProject", hint: "newSession.typeProjectHint" },
  { type: "task", section: "tasks", label: "newSession.typeTask", hint: "newSession.typeTaskHint" },
  { type: "chat", section: "chat", label: "newSession.typeChat", hint: "newSession.typeChatHint" },
];

/** Upload pasted images for a terminal agent and add their paths to its first task, as a terminal paste does. */
async function withImagePaths(task: string, images: Attachment[], kind: SessionKind): Promise<string> {
  const lines = task ? [task] : [];
  for (const image of images) {
    const bytes = Uint8Array.from(atob(image.data), (c) => c.charCodeAt(0));
    const path = await uploadImage(bytes, extOf(new File([], image.name, { type: image.mimeType })));
    // Codex turns a lone image path into a collapsed attachment, so the path keeps a visible prefix.
    lines.push(kind === "codex" ? `image_path: ${path}` : path);
  }
  return lines.join("\n");
}

const agentGlyph = (choice: AgentChoice | undefined, size: number) =>
  choice?.preset ? <PresetIcon preset={choice.preset} size={size} /> : kindIconEl(choice?.kind ?? "claude", size);

/** Split an agent launch argument string into shell tokens using single/double quote and backslash rules. */
function splitArgs(text?: string | null): string[] {
  if (!text?.trim()) return [];
  const out: string[] = [];
  let cur = "";
  let inToken = false;
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote === "'") {
      if (ch === "'") quote = null;
      else cur += ch;
      inToken = true;
      continue;
    }
    if (quote === '"') {
      if (ch === '"') quote = null;
      else if (ch === "\\" && i + 1 < text.length) cur += text[++i];
      else cur += ch;
      inToken = true;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      inToken = true;
    } else if (ch === "\\" && i + 1 < text.length) {
      cur += text[++i];
      inToken = true;
    } else if (/\s/.test(ch)) {
      if (inToken) { out.push(cur); cur = ""; inToken = false; }
    } else {
      cur += ch;
      inToken = true;
    }
  }
  if (inToken) out.push(cur);
  return out;
}

/** Mirror backend `session_settings::from_args` so New Session prefills what preset/default args set. */
function selectionFromArgs(kind: SessionKind, text?: string | null): { model: string; effort: string } {
  const args = splitArgs(text);
  let model = "";
  let effort = "";
  const clean = (v?: string) => {
    const t = v?.trim() ?? "";
    return t && !t.startsWith("-") ? t : "";
  };
  for (let i = 0; i < args.length; ) {
    const eq = args[i].indexOf("=");
    const flag = eq >= 0 ? args[i].slice(0, eq) : args[i];
    const inline = eq >= 0 ? args[i].slice(eq + 1) : undefined;
    const value = inline !== undefined ? inline : args[i + 1];
    let known = false;
    if (flag === "--model" || flag === "-m") {
      model = clean(value);
      known = true;
    } else if (flag === "--effort" && (kind === "claude" || kind === "antigravity")) {
      const next = clean(value);
      effort = next && next !== "auto" ? next : "";
      known = true;
    } else if (flag === "--variant" && (kind === "opencode" || kind === "deepseek")) {
      const next = clean(value);
      effort = next && next !== "default" ? next : "";
      known = true;
    } else if (flag === "--thinking" && (kind === "pi" || kind === "omp")) {
      effort = clean(value);
      known = true;
    } else if ((flag === "-c" || flag === "--config") && kind === "codex" && value) {
      const sep = value.indexOf("=");
      if (sep >= 0) {
        const k = value.slice(0, sep).trim();
        let v = value.slice(sep + 1).trim();
        if (k === "model" || k === "model_reasoning_effort") {
          try {
            const parsed = JSON.parse(v);
            if (typeof parsed === "string") v = parsed;
          } catch {
            if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) v = v.slice(1, -1);
          }
          const next = clean(v);
          if (k === "model") model = next;
          else effort = next;
        }
      }
      known = true;
    }
    i += known && inline === undefined ? 2 : 1;
  }
  return { model, effort };
}

function effortKey(kind: SessionKind, model: string): string {
  return `${kind}:${model}`;
}

export function NewSessionView({ tab, hidden }: { tab: NewSessionTab; hidden: boolean }) {
  const t = useT();
  const id = useId();
  const prompt = useRef<HTMLTextAreaElement>(null);
  const attempt = useRef<{ key: string; requestId: string } | null>(null);
  const projects = useTermStore((s) => s.projects);
  const groups = useTermStore((s) => s.groups);
  const sessions = useTermStore((s) => s.sessions);
  const agentDefaults = useTermStore((s) => s.agentDefaults);
  const chatModel = useTermStore((s) => s.chatModel);
  const chatModelByKind = useTermStore((s) => s.chatModelByKind);
  const chatEffortByModel = useTermStore((s) => s.chatEffortByModel);
  const project = projects.find((p) => p.id === tab.projectId);
  const sessionType = sessionTypeOf(tab.projectId);
  // Fixed collections are not projects to pick; Tasks and Chat are reached through the type switch.
  // User collections hold projects and groups only, so the location picker lists folder projects only;
  // when opened from a group or legacy parent session inside a collection, that collection stays shown as the current location.
  const pickable = useMemo(
    () => projects.filter((p) => !isSystemCollection(p.id) && !isVirtualProject(p)),
    [projects],
  );
  // A backend without the fixed collections can only create project sessions.
  const typeAvailable = (type: SessionType) =>
    type === "project" || projects.some((p) => p.id === SESSION_TYPE_COLLECTION[type]);
  const group = tab.groupId ? groups.find((g) => g.id === tab.groupId && g.projectId === tab.projectId) : null;
  const parent = tab.parentSessionId
    ? sessions.find((s) => s.id === tab.parentSessionId && !s.archivedAt && s.projectId === tab.projectId) : null;
  const locationOptions = useMemo(
    () =>
      project && isVirtualProject(project) && !isSystemCollection(project.id) && (group || parent)
        ? [...pickable, project]
        : pickable,
    [pickable, project, group, parent],
  );
  const validTarget =
    !!project &&
    (!tab.groupId || !!group) &&
    (!tab.parentSessionId || !!parent) &&
    (allowsDirectSessions(project) || !!group || !!parent);
  const context = useMemo<AgentSessionContext>(() => ({
    projectId: tab.projectId || null, groupId: tab.groupId, activeSessionId: tab.parentSessionId,
    placement: tab.parentSessionId ? "child" : "sibling",
  }), [tab.projectId, tab.groupId, tab.parentSessionId]);
  const contextKey = JSON.stringify(context);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [choiceId, setChoiceId] = useState("");
  const [engine, setEngine] = useState<SessionEngine | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [effort, setEffort] = useState<string | null>(null);
  const [permission, setPermission] = useState<string | null>(null);
  const [worktree, setWorktree] = useState(false);
  const [worktreeName, setWorktreeName] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The tab owns its pasted images; changing the project or agent keeps them.
  const imageScope = useMemo(() => ({ tab: tab.id }), [tab.id]);
  const images = useTaskImages(imageScope);

  // Agents are listed per location, so a tab opened without one starts in the last project used, or the
  // first project, instead of leaving the agent chip empty until a project is picked.
  // The last location used may be Tasks or Chat, which reopens that session type.
  useEffect(() => {
    if (!projects.length) return;
    const disallowCollectionRoot = !!project && !allowsDirectSessions(project) && !tab.groupId && !tab.parentSessionId;
    if (tab.projectId && !disallowCollectionRoot) return;
    const recent = recentProjectId();
    // With no project at all the tab stays empty: it offers project entry points and the other types.
    const fallback = (!disallowCollectionRoot
      ? projects.find((p) => p.id === recent && sessionTypeOf(p.id) !== "project")
      : undefined)
      ?? pickable.find((p) => p.id === recent) ?? pickable[0];
    if (fallback) useTermStore.getState().retargetNewSessionTab(tab.id, { projectId: fallback.id });
    else if (disallowCollectionRoot) useTermStore.getState().retargetNewSessionTab(tab.id, { projectId: "" });
  }, [tab.id, tab.projectId, tab.groupId, tab.parentSessionId, project, projects, pickable]);

  const pendingPrepare = useRef<{ key: string; promise: Promise<boolean> } | null>(null);
  useEffect(() => {
    let alive = true;
    setLoadError(false);
    if (!validTarget) {
      pendingPrepare.current = null;
      return;
    }
    // Keep the previous options/presets mounted while refreshing for the new location so switching
    // between Project, Task, and Chat does not collapse the setup card or flash controls disabled.
    const promise = prepareAgentSession(context).then((result) => {
      if (alive) setPrepared({ key: contextKey, options: result.options, presets: result.presets, locationNames: result.locationNames });
      return true;
    }).catch(() => {
      if (alive) setLoadError(true);
      return false;
    });
    pendingPrepare.current = { key: contextKey, promise };
    return () => { alive = false; };
  }, [context, contextKey, validTarget, revision]);
  useEffect(() => {
    if (!hidden) prompt.current?.focus();
  }, [hidden]);

  const hasOptions = !!prepared && validTarget && !loadError;
  const ready = hasOptions && prepared.key === contextKey;
  // A chat session opens in the conversation view, so agents without one are not offered for it.
  const choices = useMemo<AgentChoice[]>(() => prepared
    ? agentChoices(prepared.options, prepared.presets, recentAgentChoices())
      .filter((c) => sessionType !== "chat" || supportsChatEngine(c.kind))
    : [], [prepared, sessionType]);
  const choice = choices.find((c) => c.id === choiceId) ?? choices[0];
  const spec = choice ? prepared?.options.find((o) => o.id === choice.kind) : undefined;
  const kind = choice?.kind;
  const canChat = !!kind && supportsChatEngine(kind);
  const canTui = !!kind && hasTerminalInterface(kind);
  // An agent with only one view always opens in it; the switch shows the other one disabled.
  const view: SessionEngine = sessionType === "chat" ? "chat"
    : !canChat ? "tui" : !canTui ? "chat" : engine ?? defaultEngineFor(kind, agentDefaults);
  // The folder the session starts in, resolved as the backend places it: an explicit worktree first, then the
  // parent's, else the worktree of the group or its nearest ancestor, else the project's. Under a collection it
  // is the folder of the project the group is bound to, else the collection's bound directory.
  const explicitWorktree = tab.worktreePath?.trim() || null;
  const cwd = explicitWorktree ?? (project
    ? worktreeRepoRoot(projects, groups, { projectId: project.id, groupId: group?.id ?? null, parentCwd: parent?.cwd })
    : null);
  // Task and chat sessions have no project folder, so there is nothing to branch a worktree from.
  // Tabs targeting an existing worktree already run inside it rather than branching another.
  const worktreeAllowed = sessionType === "project" && !!cwd && !explicitWorktree;
  const git = useGitBranchInfo(cwd, !hidden);
  const fallbackLocationNames = [project?.name, group?.name, parent?.name].filter((name): name is string => Boolean(name));
  const baseLocationNames = ready ? prepared.locationNames : fallbackLocationNames;
  const location = (explicitWorktree ? [...baseLocationNames, worktreeBasename(explicitWorktree)] : baseLocationNames).join(" / ");
  const execPath = choice?.preset?.execPath || null;
  const models = useLaunchModels(spec?.id, { cwd, ...(execPath ? { execPath } : {}) });
  const catalog = models.catalog;
  const modelsFailed = Boolean(models.current?.error);

  const argsText = choice?.preset?.agentArgs ?? (kind ? agentDefaults[kind]?.args : undefined);
  const argsSelection = useMemo(
    () => (kind ? selectionFromArgs(kind, argsText) : { model: "", effort: "" }),
    [kind, argsText],
  );
  const rememberedModel = kind ? (chatModelByKind[kind] ?? (kind === "claude" ? chatModel : "")) : "";
  const defaultModel = argsSelection.model || rememberedModel;
  const modelValue = model !== null ? model : defaultModel;

  const rememberedEffortFor = useCallback((targetModel: string) => (
    kind
      ? (chatEffortByModel[effortKey(kind, targetModel)] ?? (kind === "claude" ? chatEffortByModel[targetModel] : "") ?? "")
      : ""
  ), [kind, chatEffortByModel]);

  const validEffortsFor = useCallback((targetModel: string) => {
    if (!kind || !spec) return new Set<string>();
    const chips = buildEffortChips(t, kind, spec, catalog, modelsFailed, targetModel, true);
    return new Set(chips.map((o) => o.value));
  }, [kind, spec, catalog, modelsFailed, t]);

  const resolveEffortForModel = useCallback((targetModel: string) => {
    const valid = validEffortsFor(targetModel);
    const candidate = rememberedEffortFor(targetModel)
      || (targetModel === argsSelection.model ? argsSelection.effort : "");
    return candidate && valid.has(candidate) ? candidate : "";
  }, [validEffortsFor, rememberedEffortFor, argsSelection.model, argsSelection.effort]);

  const validEffortValues = useMemo(() => validEffortsFor(modelValue), [validEffortsFor, modelValue]);

  const rawEffort = effort !== null
    ? effort
    : model === null
      ? (argsSelection.effort || rememberedEffortFor(modelValue))
      : resolveEffortForModel(modelValue);
  const effortValue = rawEffort && validEffortValues.has(rawEffort) ? rawEffort : "";

  const savedDefaultTag = t("chat.savedModelDefault");

  const rememberPair = (modelId: string, level: string) => {
    if (!kind) return;
    const st = useTermStore.getState();
    st.setChatModel(kind, modelId);
    st.setChatEffort(effortKey(kind, modelId), level);
  };

  const pickAgent = (next: string) => {
    if (next === choice?.id) return;
    // Model, effort, permission and view belong to one agent; another agent starts from its own defaults.
    setChoiceId(next); setEngine(null); setModel(null); setEffort(null); setPermission(null); setError("");
  };
  // After a create, import or clone started here, the project it produced is selected in this tab: import
  // and create reveal the project (also when the folder was already a project), clone only adds it to the
  // list. Cancelling the dialog does neither, so the tab keeps its project until the next such action.
  const stopWatching = useRef<(() => void) | null>(null);
  useEffect(() => () => stopWatching.current?.(), []);
  const addProject = (run: () => void) => {
    stopWatching.current?.();
    const known = new Set(useTermStore.getState().projects.map((p) => p.id));
    const unsubscribe = useTermStore.subscribe((state, before) => {
      const revealed = state.revealProjectId && state.revealProjectId !== before.revealProjectId ? state.revealProjectId : null;
      const added = revealed ?? state.projects.find((p) => !known.has(p.id))?.id;
      if (!added || !state.projects.some((p) => p.id === added)) return;
      unsubscribe(); stopWatching.current = null;
      setError(""); setWorktree(false);
      useTermStore.getState().retargetNewSessionTab(tab.id, { projectId: added });
    });
    stopWatching.current = unsubscribe;
    run();
  };
  const retarget = (projectId: string) => {
    if (busy || projectId === tab.projectId) return;
    setError(""); setWorktree(false);
    useTermStore.getState().retargetNewSessionTab(tab.id, { projectId });
  };
  // Switching to a project session returns to the last project used, else the first one.
  const pickType = (type: SessionType) => {
    if (busy || type === sessionType || !typeAvailable(type)) return;
    if (type !== "project") { retarget(SESSION_TYPE_COLLECTION[type]); return; }
    const recent = recentProjectId();
    const next = pickable.find((p) => p.id === recent) ?? pickable[0];
    if (next) retarget(next.id);
    else { setError(""); setWorktree(false); useTermStore.getState().retargetNewSessionTab(tab.id, { projectId: "" }); }
  };

  const start = async () => {
    if (!choice || !hasOptions || busy || images.busy) return;
    if (!ready) {
      const pending = pendingPrepare.current;
      if (!pending || pending.key !== contextKey) return;
      setBusy(true);
      const ok = await pending.promise;
      if (!ok || pendingPrepare.current !== pending) {
        setBusy(false);
        return;
      }
    }
    const task = text.trim();
    const pictures = images.attachments.map(({ mimeType, data }) => ({ mimeType, data }));
    const request = {
      context,
      ...(choice.preset ? { presetId: choice.preset.id } : { kind: choice.kind }),
      ...(canChat && canTui && sessionType !== "chat" ? { engine: view } : {}),
      ...(model !== null ? { model: modelValue.trim() } : {}),
      ...(model !== null || effort !== null ? { effort: effortValue.trim() } : {}),
      ...(permission ? { permissionMode: permission } : {}),
      ...(explicitWorktree ? { worktreePath: explicitWorktree } : {}),
      ...(worktree && worktreeAllowed ? { worktree: true, ...(worktreeName.trim() ? { worktreeName: worktreeName.trim() } : {}) } : {}),
      ...(task ? { prompt: task } : {}),
      // A terminal session receives its images as file paths in the first task instead.
      ...(view === "chat" && pictures.length ? { images: pictures } : {}),
    };
    // Retrying the same submission reuses its request ID, so a reply lost after success cannot create twice.
    const key = JSON.stringify(request);
    if (attempt.current?.key !== key) attempt.current = { key, requestId: genId() };
    setBusy(true); setError("");
    let launchPrompt = task;
    if (view !== "chat" && images.attachments.length) {
      try { launchPrompt = await withImagePaths(task, images.attachments, choice.kind); }
      catch {
        setError(t("term.imgUploadFailed", images.attachments.length, ""));
        setBusy(false);
        return;
      }
    }
    try {
      const session = await createAgentSession({ requestId: attempt.current.requestId, ...request });
      const store = useTermStore.getState();
      useTermStore.setState((state) => ({
        sessions: state.sessions.some((s) => s.id === session.id) ? state.sessions : [...state.sessions, session],
        runtimes: { ...state.runtimes, [session.id]: state.runtimes[session.id] ?? { status: "idle" } },
        // A terminal session receives its first task as a launch argument when its process starts.
        ...(launchPrompt && session.engine !== "chat" ? { pendingPrompts: { ...state.pendingPrompts, [session.id]: launchPrompt } } : {}),
      }));
      rememberAgentChoice(choice.id);
      if (allowsDirectSessions(useTermStore.getState().projects.find((p) => p.id === session.projectId))) {
        rememberProject(session.projectId);
      }
      store.openSession(session.id);
      useTermStore.getState().closeTab(tab.id);
      // The sidebar switches to the section the session was created in and scrolls to its row.
      useTermStore.getState().revealSession(session.id);
      void setCollapsed(session.parentSessionId ? "session" : session.groupId ? "group" : "project",
        session.parentSessionId ?? session.groupId ?? session.projectId, false)
        .catch(() => {}).then(() => useTermStore.getState().loadTree());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setBusy(false);
    }
  };

  const targetLabel = !validTarget ? ""
    : sessionType === "task" ? t("agentPicker.targetProject", systemLabel(t, "tasks"))
    : sessionType === "chat" ? t("agentPicker.targetProject", systemLabel(t, "chat"))
    : parent ? t("agentPicker.targetChild", parent.name, location) : t("agentPicker.targetProject", location);
  const disabled = busy || !hasOptions;
  // Until the user picks one, the field shows the mode the backend will apply: the preset's, else the
  // agent's default from Settings.
  const permissionValue = permission ?? choice?.preset?.permissionMode ?? (kind ? agentDefaults[kind]?.permissionMode : null) ?? null;

  return (
    <PopoverHiddenBoundary hidden={hidden}>
    <div className="nsv" style={hidden ? { display: "none" } : undefined}>
      <div className="nsv-main">
        <header className="nsv-hero">
          <span className="nsv-hero-icon" aria-hidden="true">{agentGlyph(choice, 34)}</span>
          <h1 id={`${id}-title`}>{t("newSession.heading")}</h1>
          <p className="nsv-target" aria-hidden={!targetLabel || undefined}>{targetLabel || "\u00a0"}</p>
        </header>

        <div className="nsv-types" role="radiogroup" aria-label={t("newSession.typeLabel")}>
          {SESSION_TYPES.map((option) => {
            const active = option.type === sessionType;
            return (
              <button key={option.type} type="button" role="radio" aria-checked={active}
                className={"nsv-type" + (active ? " is-active" : "")}
                disabled={busy || !typeAvailable(option.type)} onClick={() => pickType(option.type)}>
                <span className="nsv-type-head">
                  <SystemCollectionIcon section={option.section} size={14} />
                  <span className="nsv-type-name">{t(option.label)}</span>
                </span>
                <span className="nsv-type-hint">{t(option.hint)}</span>
              </button>
            );
          })}
        </div>

        {sessionType === "project" && !locationOptions.length ? (
          <div className="nsv-card nsv-empty">
            <p>{t("agentPicker.noProject")}</p>
            <Button type="button" variant="outline" onClick={() => void useTermStore.getState().importProject()}>
              {t("tree.openProject")}
            </Button>
          </div>
        ) : (
          <section className="nsv-card" aria-labelledby={`${id}-title`}>
            <div className="nsv-grid">
              {sessionType === "project" && <div className="nsv-location"><LaunchField label={t("newSession.location")}>
                <Select value={project?.id ?? ""} width="100%" menuPortal disabled={busy}
                  ariaLabel={t("newSession.location")} placeholder={t("agentPicker.selectProject")}
                  searchable searchPlaceholder={t("newSession.locationSearch")} noMatchLabel={t("tree.noMatch")}
                  options={locationOptions.map((p) => isVirtualProject(p)
                    ? { value: p.id, label: p.name, icon: <Icons.collection size={15} />, hint: t("newSession.collectionOption") }
                    : { value: p.id, label: p.name, icon: <Icons.folder size={15} /> })}
                  onChange={retarget}
                  actions={[
                    { id: "create", label: t("tree.createProject"), icon: <Icons.projectPlus size={15} />,
                      onSelect: () => addProject(() => useTermStore.getState().setCreateProjectModalOpen(true)) },
                    { id: "import", label: t("tree.importProject"), icon: <Icons.projectOpen size={15} />,
                      onSelect: () => addProject(() => void useTermStore.getState().importProject()) },
                    { id: "clone", label: t("tree.cloneProject"), icon: <Icons.projectClone size={15} />,
                      onSelect: () => addProject(() => useTermStore.getState().setCloneModalOpen(true)) },
                  ]} />
              </LaunchField></div>}
              <LaunchField label={t("orch.agentLabel")}>
                <Select value={choice?.id ?? ""} width="100%" menuPortal disabled={disabled || !choices.length}
                  ariaLabel={t("orch.agentLabel")}
                  placeholder={validTarget && !loadError ? t("common.loading") : "—"}
                  options={choices.map((c) => ({
                    value: c.id, label: c.label, icon: agentGlyph(c, 14),
                    // Most agents have both views; the few with one say which, so the view switch is no surprise.
                    hint: [
                      !c.preset && c.installed === false ? t("agentInstall.notInstalledBadge") : "",
                      c.recent ? t("agentPicker.recent") : "",
                      !supportsChatEngine(c.kind) ? t("newSession.terminalOnly") : !hasTerminalInterface(c.kind) ? t("newSession.conversationOnly") : "",
                    ]
                      .filter(Boolean).join(" · ") || undefined,
                  }))}
                  onChange={pickAgent} />
              </LaunchField>
              {spec && kind && (
                <ModelEffortFields
                  key={choice?.id ?? ""}
                  spec={spec}
                  models={models}
                  model={modelValue}
                  effort={effortValue}
                  disabled={disabled}
                  conversationEfforts
                  defaultModel={rememberedModel}
                  defaultEffortForModel={rememberedEffortFor}
                  resolveEffortForModel={resolveEffortForModel}
                  onKeep={rememberPair}
                  onChange={() => {}}
                  onModelCommit={(nextModel) => {
                    setModel(nextModel);
                    setEffort(resolveEffortForModel(nextModel));
                  }}
                  onEffortCommit={(nextEffort) => setEffort(nextEffort)}
                />
              )}
              {kind && supportsPermissionToggle(kind) && <LaunchField label={t("info.permission")}>
                <AgentPermissionSelect
                  key={choice?.id}
                  kind={kind}
                  width="100%"
                  disabled={disabled}
                  value={permissionValue}
                  defaultMode={agentDefaults[kind]?.permissionMode ?? "default"}
                  defaultLabel={savedDefaultTag}
                  keepLabel={t("chat.keepChoice")}
                  onChange={(mode) => setPermission(mode)}
                />
              </LaunchField>}
            </div>
            {loadError && (
              <Alert variant="destructive" className="nsv-notice items-center justify-between py-2">
                <span>{t("agentPicker.loadFailed")}</span>
                <Button type="button" variant="outline" size="sm" onClick={() => setRevision((r) => r + 1)}>{t("common.retry")}</Button>
              </Alert>
            )}
            {project && !validTarget && <p className="nsv-notice" role="status">{t("agentPicker.invalidTarget")}</p>}
          </section>
        )}
      </div>

      <form className="nsv-composer-wrap" onSubmit={(event) => { event.preventDefault(); void start(); }}>
        <div className={"nsv-composer" + (disabled ? " is-disabled" : "")}>
          <textarea ref={prompt} className="nsv-prompt" rows={3} value={text} disabled={busy}
            aria-label={t("newSession.taskLabel")} placeholder={t("newSession.placeholder")}
            onPaste={busy ? undefined : images.onPaste}
            onChange={(event) => { setText(event.target.value); setError(""); }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Enter" && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
                event.preventDefault(); void start();
              }
            }} />
          {images.attachments.length > 0 && <div className="launch-images nsv-images">
            {images.attachments.map((image) => <div className="launch-image" key={image.id} title={image.name}>
              <img src={dataUrl(image)} alt={image.name} />
              <button type="button" className="launch-image-remove" title={t("chat.attach.remove")}
                aria-label={t("chat.attach.remove")} disabled={busy || images.busy} onClick={() => images.remove(image.id)}>
                <Icons.close size={14} />
              </button>
            </div>)}
          </div>}
          <div className="nsv-composer-bar">
            <span className="nsv-hint">{t("newSession.enterHint")}</span>
            <Button type="submit" variant="default" size="sm" className="nsv-start" disabled={disabled || !choice || images.busy}>
              {t(busy ? "newSession.starting" : "newSession.start")}
              {!busy && <Icons.arrowUp size={15} aria-hidden="true" />}
            </Button>
          </div>
        </div>
        <div className="nsv-toolbar">
          {kind && sessionType !== "chat" && <span className="nsv-view" role="group" aria-label={t("newSession.viewLabel")}
            title={!canChat ? t("newSession.noConversationView") : !canTui ? t("newSession.noTerminalView") : undefined}>
            <Seg<SessionEngine> value={view} onChange={(next) => { if (!busy) setEngine(next); }}
              disabledOptions={[...(canChat ? [] : ["chat" as const]), ...(canTui ? [] : ["tui" as const])]}
              options={[["chat", t("tree.engineChat")], ["tui", t("tree.engineTui")]]} />
          </span>}
          {worktreeAllowed && <label className={"nsv-check" + (git.isRepo ? "" : " is-disabled")}
            title={git.isRepo ? t("newSession.worktreeHint") : t("newSession.worktreeNotRepo")}>
            <Checkbox checked={worktree && git.isRepo} disabled={busy || !git.isRepo}
              onCheckedChange={(next) => setWorktree(next === true)} />
            <Icons.branch size={15} aria-hidden="true" />
            <span>{t("spawn.worktreeLabel")}</span>
          </label>}
          {/* A disabled checkbox alone looks broken, so the reason is on screen, not only in the tooltip. */}
          {worktreeAllowed && cwd && !git.isRepo && <span className="nsv-check-note">{t("newSession.worktreeNotRepo")}</span>}
          {worktreeAllowed && worktree && git.isRepo && <Input className="nsv-worktree-name" type="text" value={worktreeName} disabled={busy}
            spellCheck={false} autoComplete="off" maxLength={80}
            aria-label={t("newSession.worktreeName")} placeholder={t("newSession.worktreeName")}
            title={t("newSession.worktreeNameHint")}
            onChange={(event) => setWorktreeName(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (event.key === "Enter") { event.preventDefault(); void start(); }
            }} />}
        </div>
        {images.busy && <p className="nsv-hint" role="status">{t("common.loading")}</p>}
        {images.note && <p className="nsv-error" role="alert">{images.note}</p>}
        {error && <p className="nsv-error" role="alert">{error}</p>}
      </form>
    </div>
    </PopoverHiddenBoundary>
  );
}
