//! Persistent data models serialized as camelCase to match frontend TypeScript.

use serde::{Deserialize, Serialize};

/// Session type, which determines launch behavior.
/// - `Terminal`: a plain login shell and the backward-compatible default.
/// - Agent types are launched by VelaTerm with official hooks, notify handlers, plugins, or extensions
///   injected to obtain authoritative lifecycle state. OpenCode uses local plugin events; Copilot uses
///   command hooks under `~/.copilot/hooks/`; Cursor merges hooks into `~/.cursor/hooks.json`; Cline uses
///   scripts under `<data_dir>/cline/hooks/` through `CLINE_HOOKS_DIR` without user-config changes; Pi
///   loads a TypeScript extension through `-e <absolute path>` and supports native `--fork`; OMP loads its own
///   extension the same way and additionally reports an asking state; Antigravity
///   merges command hooks into global Gemini hooks and resumes with `--conversation=<id>`; Kiro clones the
///   user's default agent into a shadow config at `~/.kiro/agents/vlx-term.json`, merges its hooks in, and
///   launches with `--agent vlx-term`; Crush uses a
///   shadow configuration under `<data_dir>/crush/crush.json` through `CRUSH_GLOBAL_CONFIG`. Crush exposes
///   only PreToolUse, so the frontend detects idle state from the screen and resumes with `--session <id>`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SessionKind {
    #[default]
    Terminal,
    Claude,
    Codex,
    Opencode,
    Copilot,
    Cursor,
    /// Google Antigravity CLI (`agy`), ordered before Cline to match the menu.
    Antigravity,
    Cline,
    Pi,
    /// OMP (oh-my-pi, `omp`), a fork of Pi. It loads a TypeScript extension through `-e <absolute path>`,
    /// resumes with `--resume <id>`, forks with `--fork <id>`, and unlike Pi does prompt for tool approval,
    /// which `--yolo` bypasses.
    Omp,
    /// Moonshot AI Kimi Code CLI (`kimi`), using the CLI default model, with official lifecycle hooks.
    Kimi,
    /// Kiro CLI (`kiro-cli chat`), driven by lifecycle hooks in a shadow agent config and resumed with
    /// `--resume-id <id>`. It exposes no permission-request hook, so it has no asking state.
    Kiro,
    /// xAI Grok Build CLI (`grok`), using the CLI default model unless the caller overrides it.
    Grok,
    /// Zoo Code headless CLI, currently executable as `roo`, using screen/activity state fallbacks.
    Zoo,
    /// Factory Droid (`droid`). One binary serves both views: the terminal runs the TUI and the conversation
    /// view runs `droid exec --output-format acp`. Status comes from Droid's lifecycle hooks, injected per
    /// launch through `--settings`.
    Droid,
    /// Sourcegraph Amp (`amp`). The terminal runs `amp`; the conversation view speaks ACP through the
    /// separate `amp-acp` adapter (npm `amp-acp`), which the agent module resolves as its own executable.
    Amp,
    /// Z.ai ZCode (`zcode`). Its agent ships inside the ZCode desktop release rather than as a terminal CLI
    /// users can install, so it runs only in the conversation view, driven by `zcode app-server --stdio`.
    Zcode,
    /// charmbracelet/crush (`crush`), with only a PreToolUse hook injected through shadow configuration.
    Crush,
    /// DeepSeek, driven through OpenCode's local server and shown with its session view. It remains a
    /// separate kind for its icon, settings and model catalogue, and keeps the conversation view only.
    Deepseek,
    /// Built-in browser page with no PTY or agent. Opening creates a center-pane tab at `browser_url`.
    /// Its name and latest URL are persisted, and it is available only on desktop clients.
    Browser,
}

impl SessionKind {
    /// Verified protocol drivers accepted by the conversation engine.
    pub fn supports_chat(self) -> bool {
        matches!(self, Self::Claude | Self::Codex | Self::Opencode | Self::Pi | Self::Omp | Self::Antigravity | Self::Zcode | Self::Deepseek)
            || self.uses_acp()
    }

    /// Agents whose conversation view runs over ACP (see `agent::chat::acp_protocol` in the app crate).
    ///
    /// Antigravity's print-mode `stream-json` driver only accepts text blocks, so the conversation view
    /// uses `agy acp` instead: it carries images, interactive approvals, modes and `session/load`.
    pub fn uses_acp(self) -> bool {
        matches!(
            self,
            Self::Antigravity | Self::Copilot | Self::Cursor | Self::Cline | Self::Kimi | Self::Grok | Self::Droid | Self::Amp
        )
    }

    /// Agents the chat engine drives through OpenCode's local server. DeepSeek is a separate session kind
    /// with its own icon and model catalogue, but it speaks exactly the same protocol as OpenCode.
    pub fn uses_opencode(self) -> bool {
        matches!(self, Self::Opencode | Self::Deepseek)
    }

    /// Whether the agent has a terminal interface the PTY engine can run. DeepSeek keeps the conversation
    /// view only even though OpenCode can run in a terminal, and ZCode's agent is reached through the
    /// desktop release it ships in, so VelaTerm drives only its protocol server.
    pub fn has_terminal_interface(self) -> bool {
        !matches!(self, Self::Deepseek | Self::Zcode)
    }

    /// Whether a new session of this kind, driven by `engine`, seeds its own VelaTerm session UUID as the
    /// agent session id before its first launch. The terminal engine for Zoo and Grok accepts a
    /// caller-provided `--session-id`, so seeding there keeps parallel sessions in one directory from
    /// attaching to each other's most recent conversation. The chat engine (ACP) gets its id from
    /// `session/new` and cannot choose it, so seeding there would only make the first launch try to
    /// reopen a conversation that was never created.
    pub fn accepts_caller_session_id(self, engine: &str) -> bool {
        matches!(self, Self::Zoo | Self::Grok) && engine != "chat"
    }

    /// Lowercase string used for persistence.
    pub fn as_str(self) -> &'static str {
        match self {
            SessionKind::Terminal => "terminal",
            SessionKind::Claude => "claude",
            SessionKind::Codex => "codex",
            SessionKind::Opencode => "opencode",
            SessionKind::Copilot => "copilot",
            SessionKind::Cursor => "cursor",
            SessionKind::Antigravity => "antigravity",
            SessionKind::Cline => "cline",
            SessionKind::Pi => "pi",
            SessionKind::Omp => "omp",
            SessionKind::Kimi => "kimi",
            SessionKind::Kiro => "kiro",
            SessionKind::Grok => "grok",
            SessionKind::Droid => "droid",
            SessionKind::Zoo => "zoo",
            SessionKind::Amp => "amp",
            SessionKind::Zcode => "zcode",
            SessionKind::Crush => "crush",
            SessionKind::Deepseek => "deepseek",
            SessionKind::Browser => "browser",
        }
    }

    /// Restore from a database string, falling back to Terminal for forward compatibility.
    pub fn from_db(s: &str) -> Self {
        match s {
            "claude" => SessionKind::Claude,
            "codex" => SessionKind::Codex,
            "opencode" => SessionKind::Opencode,
            "copilot" => SessionKind::Copilot,
            "cursor" => SessionKind::Cursor,
            "antigravity" => SessionKind::Antigravity,
            "cline" => SessionKind::Cline,
            "pi" => SessionKind::Pi,
            "omp" => SessionKind::Omp,
            "kimi" => SessionKind::Kimi,
            "kiro" => SessionKind::Kiro,
            "grok" => SessionKind::Grok,
            "droid" => SessionKind::Droid,
            "zoo" => SessionKind::Zoo,
            "amp" => SessionKind::Amp,
            "zcode" => SessionKind::Zcode,
            "crush" => SessionKind::Crush,
            "deepseek" => SessionKind::Deepseek,
            "browser" => SessionKind::Browser,
            _ => SessionKind::Terminal,
        }
    }
}

/// A reusable agent launch configuration.
///
/// A preset is display and launch data only. `base_kind` names the built-in agent it behaves like, so hook
/// injection, resume and status detection keep working off [`SessionKind`] unchanged; the preset supplies
/// the label, icon, executable and defaults on top. That separation is what lets several drop-in
/// replacements of one CLI run side by side, which a single per-kind executable path cannot express.
///
/// Creating a session from a preset copies these launch values onto the session row, so editing or
/// deleting a preset never changes how an existing session starts.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentPreset {
    pub id: String,
    /// User-chosen label shown in the new-session menu and on the session itself.
    pub name: String,
    /// Built-in agent whose behavior this preset reuses. Currently always `Claude`.
    pub base_kind: SessionKind,
    /// Absolute executable path. None or empty falls back to the per-kind default, then to `PATH`.
    pub exec_path: Option<String>,
    /// Launch arguments copied onto sessions created from this preset.
    pub agent_args: Option<String>,
    /// Permission mode copied onto sessions created from this preset.
    pub permission_mode: Option<String>,
    /// Optional icon as a base64 data URL, capped at [`AGENT_PRESET_ICON_MAX_BYTES`]. A path would be
    /// unreadable to browser and remote clients, while an inline value reaches them through tree sync.
    /// None renders the base kind's built-in icon.
    pub icon: Option<String>,
    pub sort_order: i64,
    pub created_at: i64,
}

/// Upper bound on a preset icon, applied when writing. Icons are downscaled to 64x64 before encoding, so
/// this is generous for a PNG of that size while keeping the row small enough to sync cheaply.
pub const AGENT_PRESET_ICON_MAX_BYTES: usize = 64 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub root_path: String,
    pub color: Option<String>,
    pub sort_order: i64,
    pub collapsed: bool,
    /// Optional emoji marker shown before the name in the sidebar; see [`Session::mark`].
    pub mark: Option<String>,
    /// Collection containing this project; None keeps it at the top level.
    #[serde(default)]
    pub collection_id: Option<String>,
    /// Optional working directory bound to a collection. Sessions created inside it start here, and
    /// child collections without one walk up `collection_id` to the nearest ancestor that has one.
    /// Always None for folder projects (which use `root_path`) and fixed system collections.
    #[serde(default)]
    pub working_dir: Option<String>,
    /// Additional root directories attached to this project for multi-root file browsing.
    #[serde(default)]
    pub extra_roots: Vec<String>,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Group {
    pub id: String,
    pub project_id: String,
    /// None indicates a top-level group under the project root.
    pub parent_group_id: Option<String>,
    pub name: String,
    pub sort_order: i64,
    pub collapsed: bool,
    pub created_at: i64,
    /// Git worktree associated with this group. The sidebar displays its tag and new sessions in the group
    /// copy it as their default worktree.
    pub worktree_path: Option<String>,
    /// Full baseline branch ref recorded when creating the worktree, inherited by sessions as their landing
    /// target. Empty for selected existing worktrees and older databases.
    pub worktree_base_ref: Option<String>,
    /// Optional emoji marker shown before the name in the sidebar; see [`Session::mark`].
    pub mark: Option<String>,
    /// Directory project this group works in when it differs from where the group sits in the tree, so a
    /// group filed under a collection or another project still starts its sessions in this project's root.
    /// Nested groups inherit it; see [`Tree::bound_project`].
    #[serde(default)]
    pub bound_project_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    pub project_id: String,
    /// None indicates placement directly under the project root.
    pub group_id: Option<String>,
    pub name: String,
    /// Session type whose string value matches [`SessionKind::as_str`].
    pub kind: SessionKind,
    pub shell: Option<String>,
    pub cwd: Option<String>,
    pub env_json: Option<String>,
    pub init_cmd: Option<String>,
    /// User-defined agent launch arguments such as `--model opus`. Local agent sessions split and append
    /// them after built-in flags and before the initial prompt. Persisted across launches/resumes and
    /// trusted at the same level as user-provided init_cmd shell input.
    pub agent_args: Option<String>,
    /// Per-agent-session permission mode: None/`default` uses staged approval and `skip` bypasses all
    /// confirmations. At launch, `inject::permission_flag` maps this to agent-specific flags such as
    /// Claude `--dangerously-skip-permissions`, Codex
    /// `--dangerously-bypass-approvals-and-sandbox`、copilot `--allow-all-tools`、cursor
    /// `--force`; OMP `--yolo`; OpenCode/Pi have no flag, while Cline injects `--auto-approve true/false` in both modes.
    /// Persisted independently of `agent_args`.
    pub permission_mode: Option<String>,
    /// Codex collaboration style (`default` or `plan`), stored separately from filesystem permissions.
    /// Other agents and older sessions leave it empty, which means Default.
    pub collaboration_mode: Option<String>,
    /// Agent preset this session was created from, used only to show its name and icon. The preset's
    /// launch values are copied onto this row at creation, so editing or deleting the preset never
    /// changes how an existing session starts and a dangling ID is harmless.
    pub agent_preset_id: Option<String>,
    /// Executable for this session's agent, overriding the per-kind default in app_settings. This is what
    /// lets several drop-in replacements of the same CLI run side by side. Empty or None falls back to
    /// that default, and then to a PATH lookup.
    pub agent_path: Option<String>,
    pub hotkey: Option<String>,
    /// How this agent session is driven: `tui` runs the agent's own terminal interface in a PTY, `chat`
    /// runs it as a protocol peer with no PTY at all. Both write the same recording, so one conversation
    /// can move between them. Non-agent sessions ignore this and are always `tui`.
    pub engine: String,
    /// Last recorded native agent session ID, or None before a resumable conversation exists. Reopening
    /// passes it unchanged to Claude `--resume`, Codex `resume`, or the corresponding agent mechanism.
    pub agent_session_id: Option<String>,
    /// A native conversation the current engine cannot resume, kept so its recording stays readable.
    ///
    /// DeepSeek conversations recorded by the retired DeepSeek Harness keep their dsh id here when the
    /// first OpenCode conversation replaces it. The history view shows both recordings in order.
    #[serde(default)]
    pub legacy_agent_session_id: Option<String>,
    /// Parent session ID. None means top-level; a child belongs through this field rather than `group_id`.
    pub parent_session_id: Option<String>,
    /// Collapsed state for expanding or hiding child sessions in the sidebar.
    pub collapsed: bool,
    /// Associated Git worktree directory, used to offer cleanup when deleting the session.
    pub worktree_path: Option<String>,
    /// Full baseline branch ref recorded when creating the worktree. Landing or opening a pull request
    /// targets this independently of session hierarchy. Only independent worktrees have a value; older
    /// records fall back to the primary worktree's current branch.
    pub worktree_base_ref: Option<String>,
    /// Archive timestamp in seconds. Archived sessions are reversibly hidden and available read-only.
    pub archived_at: Option<i64>,
    /// Last recorded activity in milliseconds since the epoch (agent state change or user input),
    /// None when never active. Written through `touch_session_activity` at most once per second and read
    /// back with the tree snapshot so the sidebar's optional activity order is right after a restart.
    pub last_active_at: Option<i64>,
    /// Last URL for browser nodes, empty for other types. The frontend debounces navigation updates through
    /// `set_browser_url` and reloads this value next time.
    pub browser_url: Option<String>,
    /// Optional user-chosen emoji marker, such as `🔥`, displayed before the node name in the sidebar and
    /// usable as a sidebar filter. The stored value is the emoji itself rather than an enumerated code, so
    /// markers written by a newer build survive round-trips here. None or empty means unmarked.
    pub mark: Option<String>,
    /// Additional root directories attached to this session when it lives in a collection rather than a folder project.
    #[serde(default)]
    pub extra_roots: Vec<String>,
    /// Optional tab accent color (e.g. from Claude `/color`: red, blue, green, yellow, purple, orange, pink, cyan).
    #[serde(default)]
    pub tab_color: Option<String>,
    /// Whether this session is muted and must never enter the Pending state (no unread marker, notification,
    /// Pending badge, or Pending filter match).
    #[serde(default)]
    pub muted: bool,
    /// Primary orchestration workflow role when this session participates in any `plan_execute_runs`
    /// workflow (`planner`, `reviewer`, `executor`, or `owner`). Populated by `list_tree`; absent
    /// for ordinary sessions.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub orchestration_role: Option<String>,
    pub sort_order: i64,
    pub created_at: i64,
}

/// Complete tree snapshot returned for frontend hierarchy assembly.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Tree {
    pub projects: Vec<Project>,
    pub groups: Vec<Group>,
    pub sessions: Vec<Session>,
}

impl Tree {
    /// Group whose worktree applies at `group_id`: that group or its nearest ancestor with a binding. A nested
    /// group does not copy its parent's binding, so anything that starts work inside a group resolves it here.
    pub fn worktree_group(&self, group_id: Option<&str>) -> Option<&Group> {
        let mut seen = std::collections::HashSet::new();
        let mut current = group_id;
        while let Some(id) = current {
            if !seen.insert(id) {
                return None;
            }
            let group = self.groups.iter().find(|g| g.id == id)?;
            if group.worktree_path.as_deref().is_some_and(|p| !p.is_empty()) {
                return Some(group);
            }
            current = group.parent_group_id.as_deref();
        }
        None
    }

    /// Effective working directory for a project or collection: a folder project's `root_path`, or
    /// for a collection, its own `working_dir` walking up `collection_id` to the nearest ancestor
    /// collection that has one. Returns `None` when neither the collection nor any ancestor binds a path.
    pub fn effective_project_dir(&self, project_id: &str) -> Option<String> {
        let project = self.projects.iter().find(|p| p.id == project_id)?;
        let root = project.root_path.trim();
        if !root.is_empty() {
            return Some(root.to_string());
        }
        let mut seen = std::collections::HashSet::new();
        let mut current = Some(project);
        while let Some(col) = current {
            if !seen.insert(col.id.as_str()) {
                return None;
            }
            if let Some(dir) = col.working_dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                return Some(dir.to_string());
            }
            current = col
                .collection_id
                .as_deref()
                .and_then(|pid| self.projects.iter().find(|p| p.id == pid));
        }
        None
    }

    /// Project that work filed at `project_id`/`group_id` belongs to: that project when it has a directory, else
    /// the project bound on the group or its nearest ancestor, else `project_id` itself.
    pub fn workspace_project<'a>(&'a self, project_id: &'a str, group_id: Option<&str>) -> &'a str {
        if self.projects.iter().any(|p| p.id == project_id && !p.root_path.trim().is_empty()) {
            return project_id;
        }
        self.bound_project(group_id).map_or(project_id, |p| p.id.as_str())
    }

    /// Directory project bound on `group_id` or its nearest ancestor group. A binding whose project was
    /// removed or has no directory is skipped, so the next ancestor's binding (or none) applies instead.
    pub fn bound_project(&self, group_id: Option<&str>) -> Option<&Project> {
        let mut seen = std::collections::HashSet::new();
        let mut current = group_id;
        while let Some(id) = current {
            if !seen.insert(id) {
                return None;
            }
            let group = self.groups.iter().find(|g| g.id == id)?;
            let bound = group.bound_project_id.as_deref().and_then(|pid| {
                self.projects.iter().find(|p| p.id == pid && !p.root_path.trim().is_empty())
            });
            if bound.is_some() {
                return bound;
            }
            current = group.parent_group_id.as_deref();
        }
        None
    }
}

/// Node kind used by rename, delete, and move to select the target table.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum NodeKind {
    Project,
    Group,
    Session,
}
