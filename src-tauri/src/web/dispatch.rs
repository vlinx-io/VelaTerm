//! Dispatch browser and Electron WebSocket `invoke(cmd, args)` calls to the same logic as Tauri commands.
//!
//! Stateful, side-effecting, and event-emitting commands are orchestrated in `command_core`; this module
//! only extracts arguments, calls core, and returns. `commands.rs` shares that logic. Pure stateless
//! commands such as `git::*` and `files::*` call their underlying modules directly.
//!
//! PTY startup is special because it registers a WebSocket output subscriber, so `ws.rs` handles it.

use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde_json::Value;

use crate::command_core as core;
use crate::files;
use crate::git;
use crate::host::AppCtx;
use crate::models::{NodeKind, SessionKind};

/// Trust classification of a dispatch call's origin, independent of the `source` connection ID.
///
/// The threat-model boundary is "who can reach this transport": the Tauri desktop (`desktop_call`) and
/// any client of a `LoopbackHttp` instance (the Electron sidecar; reaching loopback implies local shell
/// access, which the threat model already trusts) are `Local`. Clients of the network-exposed
/// `LanTls`/`LanHttp` instances are `Remote`, even though they are fully authenticated: a paired device
/// gets a shell, but not the management plane that could rotate the pairing token, revoke other devices,
/// or read/rewrite the persisted remote-access credentials.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum CallOrigin {
    /// Local desktop IPC (`desktop_call`) or same-machine loopback sidecar (`LoopbackHttp`).
    Local,
    /// Authenticated workspace owner over a remote transport: either a host-approved full-access
    /// account device (`ShareTunnel` upgraded via `full_access`) or an owner connected to a
    /// standalone headless `vela-server`. Permitted to manage workspace plugins and API keys
    /// (write-only), while host-level management commands, stored-key reads, `remoteAccess.*`
    /// settings, local file clipboard, and `data_dir` path ACLs stay locked to `Local`.
    RemoteAdmin,
    /// Standard remote client (paired LAN browser on a desktop host or restricted share visitor).
    Remote,
}

impl CallOrigin {
    /// Map a serving mode to the base trust origin of its WebSocket clients. String-matching on
    /// the `ws-N` source ID cannot work here because Electron loopback and remote browsers both
    /// connect over WS.
    pub fn for_serve_mode(mode: super::ServeMode) -> Self {
        match mode {
            super::ServeMode::LoopbackHttp => CallOrigin::Local,
            super::ServeMode::LanTls | super::ServeMode::LanHttp => CallOrigin::Remote,
            // The share tunnel surface is loopback, but reaching it is not local shell access: the relay
            // authorized the visitor, so it gets the remote (non-management) command surface.
            super::ServeMode::ShareTunnel => CallOrigin::Remote,
        }
    }

    /// Resolve the effective trust origin for an authenticated WebSocket connection:
    /// - `LoopbackHttp` is always `Local`.
    /// - A `ShareTunnel` connection upgraded via an owner-approved `full_access` proof becomes `RemoteAdmin`.
    /// - A `LanTls`/`LanHttp` connection to a standalone headless `vela-server` becomes `RemoteAdmin`.
    pub fn for_ws_connection(
        mode: super::ServeMode,
        full_access_approved: bool,
        is_headless_server: bool,
    ) -> Self {
        match mode {
            super::ServeMode::LoopbackHttp => CallOrigin::Local,
            super::ServeMode::ShareTunnel => {
                if full_access_approved {
                    CallOrigin::RemoteAdmin
                } else {
                    CallOrigin::Remote
                }
            }
            super::ServeMode::LanTls | super::ServeMode::LanHttp => {
                if is_headless_server {
                    CallOrigin::RemoteAdmin
                } else {
                    CallOrigin::Remote
                }
            }
        }
    }

    /// True for any non-local caller (`RemoteAdmin` or `Remote`).
    pub fn is_remote(self) -> bool {
        self != CallOrigin::Local
    }

    /// True when the caller may manage workspace-level plugins and write-only provider credentials.
    pub fn can_manage_workspace_config(self) -> bool {
        matches!(self, CallOrigin::Local | CallOrigin::RemoteAdmin)
    }
}

/// Management-plane commands gated to local origins: they control the remote-access service itself
/// (start/stop/restart with a new password, pairing-token rotation, device revocation) or leak host
/// topology (ports, URLs, fingerprint, interfaces). No remote UI calls them — the remote-access panel
/// and its status polling are desktop/Electron-only — so gating is regression-free by construction.
const MANAGEMENT_CMDS: &[&str] = &[
    "wsl_options",
    "web_server_start",
    "web_server_stop",
    "web_server_status",
    "web_pairing_create",
    "web_devices_list",
    "web_device_revoke",
    "network_interfaces_list",
    // Mirror mode is host-side service configuration (the checkbox lives in the desktop remote-access
    // panel), so a paired device may follow the shared layout but never switch the feature for everyone.
    "mirror_set_enabled",
    // Where the service listens decides who can reach it at all; a paired device must never widen it.
    "web_server_set_listen",
];

/// Local-only file clipboard commands: remote clients operate on a remote host filesystem and must
/// not read or mutate the desktop operator's local OS clipboard.
const LOCAL_CLIPBOARD_CMDS: &[&str] = &[
    "clipboard_file_state",
    "clipboard_write_files",
    "clipboard_read_files",
    "clipboard_clear_files",
];

/// Commands that read or write stored secrets and are therefore gated to local origins — the class
/// behind the protected-settings ACL, swept across every dispatch arm:
/// - `gitea_set_config` writes the Gitea token (keyring, or the plaintext `gitea.token` app-settings
///   fallback that `is_protected_setting` hides from remote clients — this arm bypassed that ACL).
/// - `deepseek_set_config` writes the DeepSeek API key with the same keychain/plaintext policy; its
///   `deepseek_get_status` is not gated because it returns only whether a key exists.
/// - `url_host_password` returns a remembered remote-window password from the keyring in plaintext.
/// - `url_host_record` writes such a password into the keyring.
/// - `ssh_host_forget` / `url_host_forget` DELETE remembered passwords from the keyring — a secret-store
///   mutation (remote wipe of stored credentials), even though they never return a secret.
/// Reviewed but deliberately NOT gated: `gitea_get_status` returns only `has_token`/`configured`
/// booleans, never the token; `gitea_probe` uses a caller-supplied token, not a stored one;
/// `land_gitea_pr` uses the stored token internally without returning it; `ssh_hosts_list` /
/// `url_hosts_list` return host metadata with a `has_password` flag, never the secret itself.
/// No remote UI calls the gated commands (the URL-host flows are desktop GUI-only), so gating is
/// regression-free by construction.
/// Subset of `SECRET_CMDS` that configure workspace features (plugins and write-only provider keys,
/// never returning plaintext secrets) and are therefore permitted for `CallOrigin::RemoteAdmin`.
const WORKSPACE_CONFIG_CMDS: &[&str] = &[
    "translation_save",
    "translation_service_save",
    "translation_service_delete",
    "deepseek_set_config",
    "gitea_set_config",
    "plugin_install_archive",
    "plugin_link_dev",
    "plugin_set_enabled",
    "plugin_reload",
    "plugin_uninstall",
];

const SECRET_CMDS: &[&str] = &[
    "translation_save",
    "translation_service_save",
    "translation_service_key",
    "translation_service_delete",
    "deepseek_set_config",
    "gitea_set_config",
    "url_host_password",
    "url_host_record",
    "ssh_host_forget",
    "url_host_forget",
    "plugin_install_archive",
    "plugin_link_dev",
    "plugin_set_enabled",
    "plugin_reload",
    "plugin_uninstall",
];

/// Whether an app-settings key is security-relevant and therefore hidden from and unwritable by remote
/// clients: the `remoteAccess.*` namespace carries the Argon2id password verifier (an offline-bruteforce
/// target) and the autostart port/enabled keys the next restart trusts; `gitea.token` is a plaintext
/// credential fallback when no keyring is available; `colab.secret.*` retains protection for legacy keys.
fn is_protected_setting(key: &str) -> bool {
    key.starts_with("remoteAccess.")
        || key.starts_with("server.")
        || key == "gitea.token"
        || key == crate::agent::deepseek_config::KEY_API_KEY_FALLBACK
        || key.starts_with("colab.secret.")
}

/// Deny remote clients direct file access inside the app data directory, which holds the secret files
/// behind the remote-access trust model: the SQLite database (Argon2id PHC verifier, plaintext settings
/// fallbacks), `vlx-web-access.json` (pairing token), `vlx-e2ee-key.b64`, and the TLS key. This is a
/// narrow deny-list, not file-API sandboxing: every path outside the data directory stays allowed so
/// legitimate remote features (doc editor, file viewer) keep working; local origins are unrestricted.
///
/// Accepted limits (reviewed, deliberate — not oversights):
/// - Hard links are invisible to path resolution: a hard link to a secret created OUTSIDE the data
///   dir before this check would pass the prefix comparison. Creating one requires local filesystem
///   access the remote client does not have through this API (rename into the data dir is gated).
/// - The resolve-then-operate sequence has an inherent check-then-use window: a path component can
///   be swapped for a symlink between the check and the file operation. Closing either gap would
///   need openat-style descriptor-anchored traversal, which std::fs does not expose; the threat
///   model (a paired remote device already trusted with a shell) accepts both.
pub(crate) fn guard_remote_path(app: &AppCtx, origin: CallOrigin, path: &str) -> Result<(), String> {
    if !origin.is_remote() {
        return Ok(());
    }
    let data_dir = app.data_dir()?;
    // The data dir exists whenever a server instance runs; canonicalizing both sides makes the prefix
    // comparison immune to symlinked temp roots (`/tmp` vs `/private/tmp` on macOS).
    let data_dir = data_dir.canonicalize().unwrap_or(data_dir);
    match resolve_for_acl(std::path::Path::new(crate::files::resolve_fs_path(path))) {
        // Path::starts_with compares whole components, so `/data-dir-evil` never matches `/data-dir`.
        Some(resolved) if !resolved.starts_with(&data_dir) => Ok(()),
        // Inside the data dir, or unresolvable (nonexistent parent — the file operation itself would
        // fail anyway): deny by default.
        _ => Err(format!("remote_path_forbidden:{path}")),
    }
}

/// Resolve a path for the ACL check, symlink- and traversal-safe, without requiring the target to
/// exist: an existing target is fully canonicalized; a not-yet-existing target canonicalizes its
/// existing parent directory (which resolves any `..` and symlinks in the directory part) and
/// re-appends the final component; a dangling symlink's target is resolved recursively so a write
/// through it is attributed to its real, canonicalized destination (chains of dangling links
/// included — a raw target path would compare against the canonicalized data dir and fail open on
/// systems with symlinked path components such as macOS `/var` → `/private/var`). Returns None when
/// nothing can be resolved (nonexistent parent, or a symlink chain deeper than the cap) — the caller
/// fails closed on None.
fn resolve_for_acl(path: &std::path::Path) -> Option<std::path::PathBuf> {
    // 8 mirrors typical kernel symlink-resolution limits; deeper chains are denied, never allowed.
    resolve_for_acl_depth(path, 8)
}

fn resolve_for_acl_depth(path: &std::path::Path, depth: u8) -> Option<std::path::PathBuf> {
    if depth == 0 {
        return None;
    }
    if let Ok(resolved) = path.canonicalize() {
        return Some(resolved);
    }
    let parent = path.parent()?;
    let name = path.file_name()?;
    let base = parent.canonicalize().ok()?;
    if let Ok(target) = std::fs::read_link(path) {
        // Dangling symlink: resolve its target relative to the canonicalized parent, then resolve
        // the (by definition nonexistent) target itself recursively — that canonicalizes its parent
        // and re-appends the final component, keeping both sides of the prefix comparison canonical.
        let target = if target.is_absolute() {
            target
        } else {
            base.join(target)
        };
        return resolve_for_acl_depth(&target, depth - 1);
    }
    Some(base.join(name))
}

/// Dispatch one command and return a JSON value ready for frontend serialization.
///
/// `source` identifies the originating WebSocket connection for PTY resize-owner arbitration. Desktop
/// commands always use desktop, and input no longer participates in arbitration. `origin` classifies the
/// caller's trust (see [`CallOrigin`]) and gates the management plane and protected settings keys.
pub fn dispatch(
    app: &AppCtx,
    cmd: &str,
    args: &Value,
    source: &str,
    origin: CallOrigin,
) -> Result<Value, String> {
    // Keystrokes, resize and diagnostics must not generate one log event per frame.
    if matches!(cmd, "pty_write" | "pty_resize" | "diagnostic_event" | "diagnostic_health") {
        return dispatch_inner(app, cmd, args, source, origin);
    }
    let inherited=crate::diagnostics::current_context().0;
    let _context = crate::diagnostics::Context::enter(Some(&inherited));
    let mut span = crate::diagnostics::Span::new("rpc", serde_json::json!({"command":cmd,"clientId":source,"sessionId":args.get("sessionId").or_else(||args.get("id"))}));
    let result = dispatch_inner(app, cmd, args, source, origin);
    if let Err(error)=&result { crate::diagnostics::record("WARN","rpc_failure",serde_json::json!({"command":cmd,"errorCode":crate::diagnostics::error_code(error),"errorReason":crate::diagnostics::error_reason(error)})); }
    span.finish(&result);
    result
}

fn dispatch_inner(app: &AppCtx, cmd: &str, args: &Value, source: &str, origin: CallOrigin) -> Result<Value, String> {
    if cmd == "mobile_notification_preview" {
        return to_value(crate::mobile_push::notification_preview(app, &req_str(args, "sessionId")?)?);
    }
    if cmd == "mobile_push_bind" {
        return crate::mobile_push::bind(app, None, args);
    }
    if cmd == "diagnostic_health" {
        return if origin == CallOrigin::Local { Ok(crate::diagnostics::health()) } else { Err("remote_cmd_forbidden:diagnostic_health".into()) };
    }
    if cmd == "diagnostic_event" {
        return crate::diagnostics::client_event(source, args);
    }
    if cmd.starts_with("public_account_") || cmd.starts_with("public_share_") || cmd == "public_remote_options" {
        if origin != CallOrigin::Local { return Err(format!("remote_cmd_forbidden:{cmd}")); }
        return super::public_relay::dispatch(app, cmd, args);
    }
    // Gate the management plane and secret-bearing commands before any argument parsing: remote paired
    // devices are trusted with a shell (threat model), but not with rotating/revoking the credentials
    // that admit other devices, nor with reading stored secrets. `RemoteAdmin` (approved full-access
    // owner devices and standalone headless `vela-server` owners) may run workspace-level configuration
    // commands (`WORKSPACE_CONFIG_CMDS`), while host management, local clipboard, and secret-read
    // commands remain strictly local.
    if origin.is_remote() {
        let forbidden = MANAGEMENT_CMDS.contains(&cmd)
            || LOCAL_CLIPBOARD_CMDS.contains(&cmd)
            || (SECRET_CMDS.contains(&cmd)
                && !(origin.can_manage_workspace_config() && WORKSPACE_CONFIG_CMDS.contains(&cmd)));
        if forbidden {
            return Err(format!("remote_cmd_forbidden:{cmd}"));
        }
    }
    if cmd.starts_with("security_") {
        return crate::security::dispatch(app, cmd, args);
    }
    if cmd.starts_with("scheduler_") {
        return crate::scheduler::dispatch(app, cmd, args);
    }
    if cmd.starts_with("plugin_") {
        return crate::plugins::dispatch(app, origin, cmd, args);
    }
    if cmd.starts_with("assist_") {
        return crate::assist::dispatch(app, cmd, args, origin);
    }
    if cmd.starts_with("translation_") {
        return crate::agent::translation::dispatch(
            app,
            cmd,
            args,
            origin.can_manage_workspace_config(),
        );
    }
    if cmd.starts_with("memory_") {
        return crate::memory::dispatch(app, cmd, args);
    }
    if cmd.starts_with("kb_") {
        crate::kb::guard_paths(app,cmd,args,|path|guard_remote_path(app,origin,path))?;
        return crate::kb::dispatch(app,cmd,args);
    }
    if cmd.starts_with("knowledge_") {
        crate::knowledge::guard_paths(app,cmd,args,|path|guard_remote_path(app,origin,path))?;
        return crate::knowledge::dispatch(app, cmd, args);
    }
    if cmd.starts_with("artifact_") {
        return artifact_dispatch(app, cmd, args, origin);
    }
    if cmd.starts_with("media_") {
        return media_dispatch(app, cmd, args, origin);
    }
    match cmd {
        // Browser clients render on another device: never return the server's installed fonts.
        "bundled_font_catalog" => to_value(crate::fonts::bundled_font_catalog()),
        "record_split_trace" => {
            let entry = serde_json::from_value(
                args.get("entry").cloned().ok_or("missing_split_trace_entry")?,
            ).map_err(|_| "invalid_split_trace_entry")?;
            to_value(crate::split_trace::record(app, source, entry)?)
        }
        // ── PTY control (`pty_spawn` is handled in ws.rs) ──
        "terminal_completion_config" => {
            let settings = core::get_app_settings(app)?;
            Ok(serde_json::json!({
                "mode": settings.get(crate::pty::completion::MODE_KEY),
                "tabBehavior": settings.get(crate::pty::completion::TAB_BEHAVIOR_KEY),
                "available": crate::pty::completion::AVAILABLE,
                "modes": ["auto", "tab", "off"], "debounceMs": crate::pty::completion::DEBOUNCE_MS,
            }))
        }
        "pty_completion" => {
            to_value(app.pty().completion(
                &req_str(args, "sessionId")?, &req_str(args, "action")?, source,
                args.get("revision").and_then(Value::as_u64),
                args.get("index").and_then(Value::as_u64).and_then(|v| usize::try_from(v).ok()),
                args.get("apply").and_then(Value::as_bool).unwrap_or(false),
            )?)
        }
        "pty_write" => {
            // Input does not participate in resize-owner arbitration and needs no source identifier.
            // `remote` comes from the client: serve mode cannot tell an SSH window from the local Electron shell.
            let remote = args.get("remote").and_then(Value::as_bool).unwrap_or(false);
            app.pty()
                .write(&req_str(args, "sessionId")?, &req_str(args, "data")?, remote)?;
            Ok(Value::Null)
        }
        "pty_resize" => {
            // takeover explicitly claims ownership through Fit This Window; normal resize is arbitrated.
            app.pty().resize(
                app,
                &req_str(args, "sessionId")?,
                req_u16(args, "cols")?,
                req_u16(args, "rows")?,
                source,
                args.get("takeover")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
            )?;
            Ok(Value::Null)
        }
        // `source` comes from the connection, never from the arguments, so the requester's own echo filter
        // cannot be spoofed. `reason` separates a restart (other clients keep their pane and wait for the
        // new process) from a close (they close it).
        "pty_kill" => {
            app.pty().kill(
                &req_str(args, "sessionId")?,
                source,
                crate::pty::session::KillReason::parse(
                    args.get("reason").and_then(Value::as_str),
                ),
            )?;
            Ok(Value::Null)
        }
        "pty_redraw" => {
            // Force a full-screen TUI redraw by pulsing SIGWINCH without changing size or ownership.
            app.pty().nudge_redraw(&req_str(args, "sessionId")?);
            Ok(Value::Null)
        }
        "get_session_cwd" => to_value(app.pty().cwd(&req_str(args, "sessionId")?)),
        "list_shells" => {
            let data_dir = app.data_dir().ok();
            to_value(crate::pty::manager::available_shells(data_dir.as_deref()))
        }
        "wsl_options" => to_value(crate::wsl_remote::options(app)?),
        // Git Bash status was previously desktop-only, causing every browser/remote mount probe to return
        // Unknown command. Register it here: query actual status on Windows and report unavailable elsewhere.
        "gitbash_status" => {
            // Do not reuse commands::GitbashStatus because the commands module is GUI-gated and absent
            // from no-default-features server builds. Construct the matching camelCase response directly.
            #[cfg(windows)]
            {
                let dd = app.data_dir().ok();
                let available = dd
                    .as_deref()
                    .map(|d| crate::agent::gitbash::default_bash(d).is_some())
                    .unwrap_or(false);
                let full_installed = dd
                    .as_deref()
                    .map(crate::agent::gitbash::full_installed)
                    .unwrap_or(false);
                Ok(serde_json::json!({ "available": available, "fullInstalled": full_installed }))
            }
            #[cfg(not(windows))]
            {
                Ok(serde_json::json!({ "available": false, "fullInstalled": false }))
            }
        }
        "agent_install_recipe" => to_value(crate::agent::install::install_recipe(&req_str(
            args, "agent",
        )?)),
        "agent_version" => to_value(crate::agent::version::for_session(app,
            &req_str(args, "sessionId")?, args.get("checkUpdates").and_then(Value::as_bool).unwrap_or(false),
        )?),
        // Both resolve the session's executable; start spawns the self-update and returns at once.
        "agent_update_status" => to_value(crate::agent::update::status(app, &req_str(args, "sessionId")?)?),
        "agent_update_start" => to_value(crate::agent::update::start(app, &req_str(args, "sessionId")?)?),
        // Installation-path discovery performs filesystem I/O and an npm-prefix subprocess. Dispatch
        // already runs in desktop_call's blocking pool or a WebSocket worker, never the main thread.
        "agent_locate_bin" => {
            let agent = req_str(args, "agent")?;
            let located = crate::agent::install::locate_working_bin(&agent).or_else(|| {
                let kind = SessionKind::from_db(&agent);
                app.data_dir().ok().and_then(|d| crate::agent::managed::executable_path(&d, kind))
            });
            to_value(located)
        }
        // One-click install: the typed command leaves a marker in the data directory once it returns, and
        // completion polling checks for it before trusting a located binary. Both are small filesystem calls.
        "agent_install_begin" => to_value(crate::agent::install::begin_install(
            &app.data_dir()?, &req_str(args, "agent")?,
        )),
        "agent_install_finished" => to_value(crate::agent::install::install_finished(
            &app.data_dir()?, &req_str(args, "token")?,
        )),
        // Blocking installer entry point retained for existing callers; managed-capable agents now take the
        // checksum-verified direct download path automatically.
        "agent_install_run" => {
            let agent = req_str(args, "agent")?;
            crate::agent::managed::install_blocking(app, SessionKind::from_db(&agent))?;
            Ok(Value::Null)
        }
        "agent_runtime_status" => to_value(crate::agent::managed::status(
            app,
            &req_str(args, "agent")?,
            args.get("probeVersion").and_then(Value::as_bool).unwrap_or(false),
        )?),
        "agent_runtime_catalog" => to_value(crate::agent::managed::catalog(app)?),
        "agent_runtime_refresh" => to_value(crate::agent::managed::refresh(app)?),
        "agent_runtime_install" => to_value(crate::agent::managed::start_install(
            app,
            &req_str(args, "agent")?,
        )?),
        "agent_runtime_cancel" => to_value(crate::agent::managed::cancel(
            app,
            &req_str(args, "agent")?,
            &req_str(args, "operationId")?,
        )?),
        "agent_runtime_remove" => to_value(crate::agent::managed::remove(
            app,
            &req_str(args, "agent")?,
        )?),
        // Model enumeration spawns the agent CLI and waits for it, so it belongs on the same blocking
        // path as agent_locate_bin rather than on the main thread.
        "session_permission_state" => to_value(crate::agent::permission_state::read(app, &req_str(args, "sessionId")?)?),
        "agent_permission_catalog" => to_value(crate::agent::permission_catalog::catalog(
            &req_str(args, "agent")?, args.get("stored").and_then(Value::as_str),
        )?),
        "agent_set_default_permission" => crate::agent::permission_catalog::set_default(
            app, &req_str(args, "agent")?, &req_str(args, "mode")?,
        ),
        "plan_execute_prepare" => crate::agent::plan_execute::menu::prepare(app, &serde_json::from_value(args.get("context").cloned().unwrap_or_default()).map_err(|e|format!("Invalid creation location: {e}"))?),
        "plan_execute_bind_prepare" => {
            let session_ids: Vec<String> = serde_json::from_value(args.get("sessionIds").cloned().unwrap_or_default())
                .map_err(|e| format!("Invalid session selection: {e}"))?;
            let mode = opt_str(args, "mode");
            crate::agent::plan_execute::bind::prepare(app, &session_ids, mode.as_deref())
        }
        "plan_execute_bind" => {
            let request: crate::agent::plan_execute::bind::BindRequest = serde_json::from_value(args.get("request").cloned().unwrap_or_default())
                .map_err(|e| format!("Invalid binding request: {e}"))?;
            crate::agent::plan_execute::bind::apply(app, &request)
        }
        "plan_execute_info" => crate::agent::plan_execute::query::info(app, &req_str(args, "sessionId")?),
        "plan_execute_create" => {
            let request: crate::agent::plan_execute::menu::Request = serde_json::from_value(args.get("request").cloned().unwrap_or_default()).map_err(|e|format!("Invalid workflow request: {e}"))?;
            if let Some(cwd) = request.cwd.as_deref().filter(|s|!s.is_empty()) { guard_remote_path(app, origin, cwd)?; }
            crate::agent::plan_execute::menu::start(app, &request)
        }
        "plan_execute_start" => to_value(crate::agent::plan_execute::start(app, &serde_json::from_value(args.get("request").cloned().unwrap_or_default()).map_err(|e| format!("Invalid workflow request: {e}"))?)?),
        "plan_execute_defaults" => crate::agent::plan_execute::defaults(app, &req_str(args,"parentSessionId")?, &serde_json::from_value(args.get("config").cloned().unwrap_or_default()).map_err(|e|e.to_string())?),
        "plan_execute_split_pending" => crate::agent::plan_execute::split::pending(app),
        "plan_execute_split_read" => crate::agent::plan_execute::split::read(app, &req_str(args,"runId")?),
        "plan_execute_split_confirm" => crate::agent::plan_execute::split::confirm(app, &serde_json::from_value(args.get("request").cloned().unwrap_or_default()).map_err(|e|format!("Invalid task confirmation: {e}"))?),
        "plan_execute_split_cancel" => crate::agent::plan_execute::split::cancel(app, &req_str(args,"runId")?, &req_str(args,"proposalId")?),
        "launch_options" => to_value(crate::agent::launch_options::catalog_for_app(app)),
        "launch_models" => to_value(crate::agent::launch_models::list(app,
            SessionKind::from_db(&req_str(args, "kind")?),
            &serde_json::from_value(args.get("context").cloned().unwrap_or_else(|| serde_json::json!({})))
                .map_err(|e| format!("Invalid launch context: {e}"))?)?),
        "launch_selection" => to_value(crate::agent::launch_options::selection(
            serde_json::from_value(args.get("kind").cloned().unwrap_or_default()).map_err(|e| format!("Invalid agent kind: {e}"))?,
            opt_str(args, "args").as_deref(),
        )),
        "apply_launch_args" => to_value(crate::agent::launch_options::apply(
            serde_json::from_value(args.get("kind").cloned().unwrap_or_default()).map_err(|e| format!("Invalid agent kind: {e}"))?,
            opt_str(args, "args").as_deref(),
            opt_str(args, "model").as_deref(),
            opt_str(args, "effort").as_deref(),
        )?),
        "agent_list_models" => to_value(crate::agent::model_catalog::list_models(app, &req_str(
            args, "agent",
        )?)?),

        // ── Tree management orchestrated by command_core ──
        "list_tree" => {
            let mut tree = core::list_tree(app)?;
            if origin.is_remote() {
                for s in &mut tree.sessions {
                    s.env_json = crate::agent::env_vars::mask_env_json(s.env_json.as_deref());
                }
            }
            to_value(tree)
        }
        "import_project" => {
            let root_path = req_str(args, "rootPath")?;
            let collection_id = opt_str(args, "collectionId");
            to_value(if collection_id.is_some() {
                core::import_project_into_collection(app, &root_path, collection_id.as_deref())?
            } else { core::import_project(app, &root_path)? })
        }
        // Collections take a name, an optional parent, and an optional bound working directory.
        "create_virtual_project" => {
            let working_dir = opt_str(args, "workingDir");
            if let Some(dir) = working_dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                guard_remote_path(app, origin, dir)?;
            }
            to_value(core::create_virtual_project_with_dir(
                app,
                &req_str(args, "name")?,
                opt_str(args, "collectionId").as_deref(),
                working_dir.as_deref(),
            )?)
        }
        "clone_project" => {
            // New clients supply operationId for progress filtering and cancellation; generate one for old clients.
            let operation_id =
                opt_str(args, "operationId").unwrap_or_else(|| uuid::Uuid::new_v4().to_string());
            // Cloning creates a directory tree at a caller-chosen location; planting files inside
            // the data dir is the same class as rename_path's `to` direction, so gate the target.
            // folderName needs no separate gate: git.rs rejects separators in it and joins it under
            // this gated parentDir, so the composed target cannot escape the checked prefix.
            let parent_dir = req_str(args, "parentDir")?;
            guard_remote_path(app, origin, &parent_dir)?;
            to_value(core::clone_project(
                app,
                &req_str(args, "url")?,
                &parent_dir,
                opt_str(args, "folderName").as_deref(),
                opt_str(args, "branch").as_deref(),
                &operation_id,
                source,
            )?)
        }
        "cancel_clone_project" => {
            to_value(git::cancel_clone(&req_str(args, "operationId")?, source)?)
        }
        "create_group" => to_value(core::create_group(
            app,
            &req_str(args, "projectId")?,
            opt_str(args, "parentGroupId").as_deref(),
            &req_str(args, "name")?,
            opt_str(args, "worktreePath").as_deref(),
            opt_str(args, "worktreeBaseRef").as_deref(),
        )?),
        "list_agent_presets" => to_value(core::list_agent_presets(app)?),
        // Agent presets carry `execPath`, which names a program rather than reading a file. It is gated
        // by the same reasoning as create_session's `agentPath`: a paired device already holds a shell.
        "create_agent_preset" => to_value(core::create_agent_preset(
            app,
            &req_str(args, "name")?,
            req_kind::<SessionKind>(args, "baseKind")?,
            opt_str(args, "execPath").as_deref(),
            opt_str(args, "agentArgs").as_deref(),
            opt_str(args, "permissionMode").as_deref(),
            opt_str(args, "icon").as_deref(),
        )?),
        "update_agent_preset" => to_value(core::update_agent_preset(
            app,
            &req_str(args, "id")?,
            &req_str(args, "name")?,
            opt_str(args, "execPath").as_deref(),
            opt_str(args, "agentArgs").as_deref(),
            opt_str(args, "permissionMode").as_deref(),
            opt_str(args, "icon").as_deref(),
        )?),
        "delete_agent_preset" => to_value(core::delete_agent_preset(app, &req_str(args, "id")?)?),
        "reorder_agent_presets" => {
            to_value(core::reorder_agent_presets(app, &req_str_vec(args, "ids")?)?)
        }
        "discover_agent_sessions" => to_value(crate::agent::history::discover(app, &req_str(args, "projectId")?)?),
        "import_agent_sessions" => {
            let selected = serde_json::from_value(args.get("sessions").cloned().ok_or("Missing sessions")?)
                .map_err(|e| format!("Invalid sessions: {e}"))?;
            to_value(crate::agent::history::import(app, &req_str(args, "projectId")?, selected)?)
        }
        "discover_agent_projects" => to_value(crate::agent::history::discover_projects(app)?),
        "import_agent_projects" => {
            let items = serde_json::from_value(args.get("projects").cloned().ok_or("Missing projects")?)
                .map_err(|e| format!("Invalid projects: {e}"))?;
            to_value(crate::agent::history::import_projects(app, items)?)
        }
        "create_session" => {
            let env_json = crate::agent::env_vars::validate_env_json(opt_str(args, "envJson").as_deref())?;
            let mut created = core::create_session(
                app,
                &req_str(args, "projectId")?,
                opt_str(args, "groupId").as_deref(),
                &req_str(args, "name")?,
                req_kind::<SessionKind>(args, "kind")?,
                opt_str(args, "shell").as_deref(),
                opt_str(args, "cwd").as_deref(),
                opt_str(args, "initCmd").as_deref(),
                opt_str(args, "parentSessionId").as_deref(),
                opt_str(args, "worktreePath").as_deref(),
                opt_str(args, "agentArgs").as_deref(),
                opt_str(args, "permissionMode").as_deref(),
                opt_str(args, "agentSessionId").as_deref(),
                opt_str(args, "worktreeBaseRef").as_deref(),
                opt_str(args, "agentPresetId").as_deref(),
                opt_str(args, "agentPath").as_deref(),
                opt_str(args, "engine").as_deref(),
            )?;
            if env_json.is_some() {
                let conn = app.db().conn.lock().unwrap();
                crate::db::repo::set_session_env_json(&conn, &created.id, env_json.as_deref())?;
                created.env_json = env_json;
            }
            if origin.is_remote() {
                created.env_json = crate::agent::env_vars::mask_env_json(created.env_json.as_deref());
            }
            to_value(created)
        }
        "persist_session" => to_value(core::persist_session(
            app,
            &req_str(args, "id")?,
            &req_str(args, "projectId")?,
            opt_str(args, "groupId").as_deref(),
            &req_str(args, "name")?,
            req_kind::<SessionKind>(args, "kind")?,
            opt_str(args, "shell").as_deref(),
            opt_str(args, "cwd").as_deref(),
            opt_str(args, "initCmd").as_deref(),
            opt_str(args, "parentSessionId").as_deref(),
        )?),
        "fork_session" => to_value(core::fork_session(app, &req_str(args, "sessionId")?)?),
        "update_session" => {
            let sid = req_str(args, "id")?;
            let next_env = if args.get("envJson").is_some() {
                let incoming = opt_str(args, "envJson");
                let resolved = if origin.is_remote() {
                    let existing = {
                        let conn = app.db().conn.lock().unwrap();
                        crate::db::repo::get_session_env_json(&conn, &sid)?
                    };
                    crate::agent::env_vars::merge_remote_env_json(existing.as_deref(), incoming.as_deref())?
                } else {
                    crate::agent::env_vars::validate_env_json(incoming.as_deref())?
                };
                Some(resolved)
            } else {
                None
            };
            core::update_session(
                app,
                &sid,
                &req_str(args, "name")?,
                opt_str(args, "shell").as_deref(),
                opt_str(args, "cwd").as_deref(),
                opt_str(args, "initCmd").as_deref(),
                opt_str(args, "agentArgs").as_deref(),
                opt_str(args, "permissionMode").as_deref(),
            )?;
            if let Some(env_opt) = next_env {
                let conn = app.db().conn.lock().unwrap();
                crate::db::repo::set_session_env_json(&conn, &sid, env_opt.as_deref())?;
                drop(conn);
                app.emit("tree://changed", ());
            }
            Ok(Value::Null)
        }
        "session_title_options" => {
            if let Some(ids) = args.get("sessionIds").and_then(Value::as_array) {
                let list: Vec<String> = ids.iter().filter_map(Value::as_str).map(str::to_string).collect();
                to_value(crate::agent::session_title::options_many(app, &list)?)
            } else {
                to_value(crate::agent::session_title::options(app, &req_str(args, "sessionId")?)?)
            }
        }
        "rename_session_with_agent" => to_value(crate::agent::session_title::rename(app, &req_str(args, "sessionId")?,
            opt_str(args, "agent").map(|kind| serde_json::from_value::<SessionKind>(Value::String(kind))
                .map_err(|e| e.to_string())).transpose()?, opt_str(args, "model").as_deref(), opt_str(args, "effort").as_deref(),
            opt_str(args, "operationId").as_deref(), source)?),
        "cancel_session_title" => to_value(crate::agent::session_title::cancel(app, &req_str(args, "sessionId")?,
            &req_str(args, "operationId")?, source)?),
        "rename_node" => {
            core::rename_node(
                app,
                req_kind::<NodeKind>(args, "kind")?,
                &req_str(args, "id")?,
                &req_str(args, "name")?,
            )?;
            Ok(Value::Null)
        }
        // Set or clear the sidebar emoji marker. An absent/empty mark clears it.
        "set_node_mark" => {
            core::set_node_mark(
                app,
                req_kind::<NodeKind>(args, "kind")?,
                &req_str(args, "id")?,
                opt_str(args, "mark").as_deref(),
            )?;
            Ok(Value::Null)
        }
        // Mute or unmute a session so it never enters Pending or raises notifications.
        "set_session_muted" => {
            core::set_session_muted(app, &req_str(args, "sessionId")?, req_bool(args, "muted")?)?;
            Ok(Value::Null)
        }
        "set_session_tab_color" => {
            let sid = req_str(args, "sessionId")?;
            let raw = opt_str(args, "color").unwrap_or_default();
            let normalized = crate::agent::server::normalize_tab_color(&raw)?;
            {
                let conn = app.db().conn.lock().unwrap();
                crate::db::repo::set_session_tab_color(&conn, &sid, normalized.as_deref())?;
            }
            app.emit(crate::host::TREE_CHANGED, ());
            Ok(Value::Null)
        }
        "sync_claude_session_meta" => {
            let sid = req_str(args, "sessionId")?;
            to_value(crate::agent::server::sync_claude_meta_from_disk(app, &sid))
        }
        // Record session activity for the sidebar's activity order. Returns whether the timestamp was written
        // (false while a burst is being coalesced); the core broadcasts tree://changed only on a real write.
        "touch_session_activity" => to_value(core::touch_session_activity(app, &req_str(args, "id")?)?),
        // Binds an existing group to a worktree. Sessions already inside keep their own working directory;
        // only sessions created later inherit it.
        "set_group_worktree" => {
            core::set_group_worktree(
                app,
                &req_str(args, "id")?,
                opt_str(args, "worktreePath").as_deref(),
                opt_str(args, "worktreeBaseRef").as_deref(),
            )?;
            Ok(Value::Null)
        }
        // Binds a group to a directory project; sessions without a cwd receive its root while explicit cwds stay intact.
        "set_group_project" => {
            core::set_group_project(app, &req_str(args, "id")?, opt_str(args, "projectId").as_deref())?;
            Ok(Value::Null)
        }
        "clear_node_worktree" => {
            core::clear_node_worktree(
                app,
                req_kind::<NodeKind>(args, "kind")?,
                &req_str(args, "id")?,
            )?;
            Ok(Value::Null)
        }
        "delete_node" => {
            let delete_native = args
                .get("deleteNative")
                .and_then(Value::as_bool)
                .unwrap_or(false);
            core::delete_node_with_options(
                app,
                req_kind::<NodeKind>(args, "kind")?,
                &req_str(args, "id")?,
                delete_native,
            )?;
            Ok(Value::Null)
        }
        "move_node" => {
            core::move_node(
                app,
                req_kind::<NodeKind>(args, "kind")?,
                &req_str(args, "id")?,
                opt_str(args, "targetProjectId").as_deref(),
                opt_str(args, "targetGroupId").as_deref(),
                opt_str(args, "targetParentSessionId").as_deref(),
                req_i64(args, "sortOrder")?,
            )?;
            Ok(Value::Null)
        }
        "set_collapsed" => {
            core::set_collapsed(
                app,
                req_kind::<NodeKind>(args, "kind")?,
                &req_str(args, "id")?,
                req_bool(args, "collapsed")?,
            )?;
            Ok(Value::Null)
        }
        "set_project_collection" => {
            core::set_project_collection(app, &req_str(args, "projectId")?, opt_str(args, "collectionId").as_deref())?;
            Ok(Value::Null)
        }
        "set_collection_working_dir" => {
            let working_dir = opt_str(args, "workingDir");
            if let Some(dir) = working_dir.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                guard_remote_path(app, origin, dir)?;
            }
            to_value(core::set_collection_working_dir(
                app,
                &req_str(args, "projectId")?,
                working_dir.as_deref(),
            )?)
        }
        "convert_group_to_collection" => {
            to_value(core::convert_group_to_collection(
                app,
                &req_str(args, "groupId")?,
                opt_str(args, "name").as_deref(),
            )?)
        }
        "add_extra_root" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(core::add_extra_root(
                app,
                req_kind::<NodeKind>(args, "kind")?,
                &req_str(args, "id")?,
                &path,
            )?)
        }
        "remove_extra_root" => to_value(core::remove_extra_root(
            app,
            req_kind::<NodeKind>(args, "kind")?,
            &req_str(args, "id")?,
            &req_str(args, "path")?,
        )?),
        "set_session_archived" => {
            core::set_session_archived(app, &req_str(args, "id")?, req_bool(args, "archived")?)?;
            Ok(Value::Null)
        }
        "archive_group" => {
            core::archive_group(app, &req_str(args, "id")?)?;
            Ok(Value::Null)
        }
        "archive_collection" => {
            core::archive_collection(app, &req_str(args, "id")?)?;
            Ok(Value::Null)
        }
        "list_archived_sessions" => to_value(core::list_archived_sessions(app)?),
        // Persist a browser node's latest URL. Electron renders with main-process WebContentsView, but
        // persistence belongs in the sidecar, so Electron and remote clients dispatch here without a
        // tree://changed broadcast. Tauri uses the matching commands.rs entry into the same core logic.
        "set_browser_url" => {
            core::set_browser_url(app, &req_str(args, "id")?, &req_str(args, "url")?)?;
            Ok(Value::Null)
        }
        // Cross-shell application preferences: Electron reads and writes shared app_settings via sidecar.
        // Remote clients receive the map without security-relevant keys (password verifier, autostart
        // config, plaintext token fallback); local desktop/Electron callers keep the full map.
        "get_app_settings" => {
            let mut settings = core::get_app_settings(app)?;
            if origin.is_remote() {
                settings.retain(|k, _| !is_protected_setting(k));
                if let Some(vlx) = settings.get_mut("vlx-settings") {
                    *vlx = crate::agent::env_vars::mask_vlx_settings_env(vlx);
                }
            }
            to_value(settings)
        }
        // Remote and Electron clients compare backend CARGO_PKG_VERSION with __APP_VERSION__ at startup
        // and report frontend/backend build drift. This shares Tauri's app_version source.
        "app_version" => to_value(env!("CARGO_PKG_VERSION")),
        // Anonymous per-installation identifier sent as a header with desktop update checks, so the
        // update server can count installations rather than IP addresses. Created on first call.
        "install_id" => to_value(core::install_id(app)?),
        "set_app_settings" => {
            let mut entries = args
                .get("entries")
                .and_then(|v| {
                    serde_json::from_value::<std::collections::HashMap<String, String>>(v.clone())
                        .ok()
                })
                .unwrap_or_default();
            // Reject the whole batch instead of silently dropping protected keys: a silent drop would
            // fake success while the write never happened, hiding the ACL from legitimate tooling.
            if origin.is_remote() {
                if let Some(key) = entries.keys().find(|k| is_protected_setting(k)) {
                    return Err(format!("remote_setting_forbidden:{key}"));
                }
                if let Some(incoming_vlx) = entries.get_mut("vlx-settings") {
                    let existing_vlx = core::get_app_settings(app)
                        .ok()
                        .and_then(|m| m.get("vlx-settings").cloned());
                    *incoming_vlx = crate::agent::env_vars::restore_masked_vlx_settings_env(
                        existing_vlx.as_deref(),
                        incoming_vlx,
                    );
                }
            }
            core::set_app_settings(app, entries)?;
            Ok(Value::Null)
        }
        // Clean Now removes temporary pasted images from vlx-uploads and returns removed/freedBytes.
        // Dispatch keeps desktop_call and remote/Electron behavior aligned; cleanup needs no AppCtx.
        "clean_pasted_images" => Ok(core::clean_pasted_images()),
        // Global session-content search is available remotely. Conversation hits can navigate on all
        // clients, while recording hits show snippets and desktop alone can seek replay.
        "search_session_content" => to_value(core::search_session_content(
            app,
            &req_str(args, "query")?,
            opt_str(args, "scope").as_deref(),
            opt_str(args, "projectId").as_deref(),
        )?),
        "search_content_start"=>crate::search::jobs::start(app,&req_str(args,"query")?,
            crate::search::SearchScope::from_arg(opt_str(args,"scope").as_deref().unwrap_or("live")),opt_str(args,"sessionId").as_deref(),opt_str(args,"projectId").as_deref()),
        "search_content_page"=>crate::search::jobs::page_window(app,&req_str(args,"jobId")?,args.get("cursor").and_then(Value::as_u64),args.get("before").and_then(Value::as_u64),
            args.get("limit").and_then(Value::as_u64),false),
        "search_content_cancel"=>{crate::search::jobs::cancel(app,&req_str(args,"jobId")?)?;Ok(Value::Null)},

        // ── Info panel, files, and Git ──
        // Both gate the caller's cwd and the resolved repository root. The draft runs a headless agent
        // on the staged diff; session changes read agent recordings but return only repository paths.
        "git_draft_message" => {
            let cwd = req_str(args, "cwd")?;
            let caller = args.get("caller").and_then(Value::as_str).filter(|s| !s.is_empty()).map(crate::models::SessionKind::from_db);
            guard_remote_path(app, origin, &cwd)?;
            crate::git::assist::draft_message(app, &cwd, caller, |path| guard_remote_path(app, origin, path))
        }
        "git_draft_pull_request" => {
            let cwd = req_str(args, "cwd")?;
            let base = args.get("base").and_then(Value::as_str);
            let caller = args.get("caller").and_then(Value::as_str).filter(|s| !s.is_empty()).map(crate::models::SessionKind::from_db);
            guard_remote_path(app, origin, &cwd)?;
            crate::git::assist::draft_pull_request(app, &cwd, base, caller, |path| guard_remote_path(app, origin, path))
        }
        "git_session_changes" => {
            let cwd = req_str(args, "cwd")?;
            guard_remote_path(app, origin, &cwd)?;
            crate::git::assist::session_changes(app, &cwd, |path| guard_remote_path(app, origin, path))
        }
        "get_git_status" => to_value(git::status(&req_str(args, "path")?)),
        "get_git_branch_info" => to_value(git::branch_info(&req_str(args, "path")?)),
        "git_changed_files" => to_value(git::changed_file_list(&req_str(args, "cwd")?)?),
        // Offered when the change list is cut off: one folder name derived from git status.
        "git_ignore_suggestion" => to_value(git::ignore_suggestion(&req_str(args, "cwd")?)?),
        "git_ignore_folder" => {
            // Appends to the repository's .gitignore directly rather than through git, so gate the
            // file actually written, like the files::* write arms.
            let cwd = req_str(args, "cwd")?;
            guard_remote_path(app, origin, &git::ignore_file_path(&cwd).to_string_lossy())?;
            to_value(git::ignore_folder(&cwd, &req_str(args, "folder")?)?)
        }
        // Git panel on a folder that is not a repository: offer the repositories found below it.
        "git_discover_repos" => to_value(git::discover_repos(&req_str(args, "path")?)),
        "git_file_diff" => {
            // file_diff reads worktree content at repo_top(cwd).join(path):
            // an absolute `path` replaces the base entirely and repo_top falls back to `cwd` outside
            // a repository, so the effective target is caller-chosen file content — gate the path
            // actually read, exactly like the files::* content arms.
            let cwd = req_str(args, "cwd")?;
            let path = req_str(args, "path")?;
            let side = opt_str(args, "side").unwrap_or_else(|| "all".into());
            if origin.is_remote() {
                // Compute the effective worktree path ONCE, gate it, and hand the SAME value through
                // to the read: checked path and used path cannot diverge, and the repo_top git
                // subprocess runs once instead of twice.
                let target = git::file_diff_worktree_path(&cwd, &path);
                guard_remote_path(app, origin, &target.to_string_lossy())?;
                to_value(git::panel::file_diff_at(&cwd, &path, &side, &target)?)
            } else {
                // Local calls use the same effective path without the remote ACL.
                to_value(git::panel::file_diff_at(&cwd, &path, &side, &git::file_diff_worktree_path(&cwd, &path))?)
            }
        }
        "git_recent_commits" => to_value(git::recent_commits(&req_str(args, "cwd")?, 5)),
        // Git panel history: a page of commits, one commit's files, and one file's diff inside it.
        "git_commit_count" => to_value(git::commit_count(&req_str(args, "cwd")?)),
        "git_log_page" => to_value(git::log_page_at(
            &req_str(args, "cwd")?,
            opt_u64(args, "limit").unwrap_or(30) as usize,
            opt_u64(args, "offset").unwrap_or(0) as usize,
            opt_str(args, "head").as_deref(),
        )?),
        "git_commit_files" => to_value(git::commit_files(
            &req_str(args, "cwd")?,
            &req_str(args, "hash")?,
        )?),
        "git_commit_file_diff" => {
            // Unlike git_file_diff this never touches the worktree: both sides come out of the
            // object database through `git show`, so a path here can only name repository content
            // and the data-dir ACL has nothing to gate.
            to_value(git::commit_file_diff(
                &req_str(args, "cwd")?,
                &req_str(args, "hash")?,
                &req_str(args, "path")?,
            )?)
        }
        // Git panel mutations. Each is git-mediated and refused outside a repository; `paths` are
        // repository-relative and validated in git.rs before any command runs.
        "git_stage" => {
            git::stage(&req_str(args, "cwd")?, &req_str_vec(args, "paths")?)?;
            Ok(Value::Null)
        }
        "git_unstage" => {
            git::unstage(&req_str(args, "cwd")?, &req_str_vec(args, "paths")?)?;
            Ok(Value::Null)
        }
        "git_discard" => {
            git::discard(&req_str(args, "cwd")?, &req_str_vec(args, "paths")?)?;
            Ok(Value::Null)
        }
        "git_commit" => to_value(git::commit_at(
            &req_str(args, "cwd")?,
            &req_str(args, "message")?,
            args.get("amend").and_then(Value::as_bool).unwrap_or(false),
            opt_str(args, "expectHead").as_deref(),
        )?),
        // Remote synchronization and stopped-operation control. All run through git in the
        // repository; network commands are headless with a timeout (git/remote.rs).
        "git_fetch" => {
            git::remote::fetch(&req_str(args, "cwd")?)?;
            Ok(Value::Null)
        }
        "git_pull" => {
            let mode = git::remote::PullMode::parse(&opt_str(args, "mode").unwrap_or_else(|| "ff-only".into()))?;
            git::remote::pull(&req_str(args, "cwd")?, mode)?;
            Ok(Value::Null)
        }
        "git_push" => {
            git::remote::push(
                &req_str(args, "cwd")?,
                args.get("force").and_then(Value::as_bool).unwrap_or(false),
            )?;
            Ok(Value::Null)
        }
        // Branch comparison: files committed since HEAD split from a base, and their diffs. Both
        // sides come out of the object database; `from`/`to` are validated commit hashes.
        "git_branch_compare" => to_value(git::compare::compare(
            &req_str(args, "cwd")?,
            opt_str(args, "base").as_deref(),
        )?),
        "git_range_files" => to_value(git::compare::range_files(
            &req_str(args, "cwd")?,
            &req_str(args, "from")?,
            &req_str(args, "to")?,
        )?),
        "git_range_file_diff" => to_value(git::compare::range_file_diff(
            &req_str(args, "cwd")?,
            &req_str(args, "from")?,
            &req_str(args, "to")?,
            &req_str(args, "path")?,
        )?),
        // Change-notification leases; events arrive as `fs://changed`. The Git panel watches its
        // repository's top level, the Files tab the directory it shows.
        "git_watch" => to_value(crate::fs_watch::watch(app, &git::top_level(&req_str(args, "cwd")?)?)?),
        "fs_watch" => to_value(crate::fs_watch::watch(app, &req_str(args, "path")?)?),
        "git_abort_operation" => {
            git::remote::abort_operation(&req_str(args, "cwd")?)?;
            Ok(Value::Null)
        }
        "git_continue_operation" => {
            git::remote::continue_operation(&req_str(args, "cwd")?)?;
            Ok(Value::Null)
        }
        "agent_context_info" => {
            to_value(core::agent_context_info(app, &req_str(args, "sessionId")?)?)
        }
        "agent_turn_stats" => to_value(core::agent_turn_stats(app, &req_str(args, "sessionId")?)?),
        "droid_session_usage" => to_value(core::droid_session_usage(app, &req_str(args, "sessionId")?)?),
        // Account-level quotas: one stored copy per machine, refreshed by the background poller in
        // `usage_store`. Clients read it here and never query a provider themselves.
        "codex_reset_credit_consume" => to_value(crate::agent::usage_store::consume_codex_reset(
            app, &req_str(args, "idempotencyKey")?,
        )?),
        "usage_snapshot" => to_value(crate::agent::usage_store::snapshot(app)),
        // Manual refresh from the panel's ↻ button. `provider` narrows the work to one source;
        // omitting it refreshes every provider whose account is present on this machine.
        "usage_refresh" => {
            let provider = opt_str(args, "provider")
                .as_deref()
                .and_then(crate::agent::usage_store::Provider::parse);
            let force = args.get("force").and_then(Value::as_bool).unwrap_or(false);
            to_value(crate::agent::usage_store::refresh(app, provider, force))
        }
        "read_agent_transcript" => {
            let sid=req_str(args,"sessionId")?;
            let mut value=to_value(core::read_agent_transcript(app,&sid)?)?;
            crate::agent::tell::decorate(app,&sid,&mut value);
            Ok(value)
        },
        // Session view rows: the same recording as read_agent_transcript, parsed with reasoning and tool
        // calls kept. Takes a session id, never a path, so the remote path ACL has nothing to gate.
        "read_agent_chat" => {
            let sid=req_str(args,"sessionId")?;
            let mut value=to_value(core::read_agent_chat(app,&sid)?)?;
            crate::agent::tell::decorate(app,&sid,&mut value);
            Ok(value)
        },
        // Chat engine: an agent driven as a protocol peer. Every arm takes a session id and never a path,
        // so a remote client can drive a conversation without reaching the filesystem through these calls.
        "chat_clear" => to_value(core::chat_clear(app, &req_str(args, "sessionId")?)?),
        "chat_start" => {
            let (model, effort) = (opt_str(args, "model"), opt_str(args, "effort"));
            to_value(core::chat_start(
                app,
                &req_str(args, "sessionId")?,
                model.as_deref(),
                effort.as_deref(),
                args.get("fastMode").and_then(Value::as_bool).unwrap_or(false),
            )?)
        }
        "chat_set_fast_mode" => to_value(core::chat_set_fast_mode(
            app,
            &req_str(args, "sessionId")?,
            args.get("enabled").and_then(Value::as_bool).unwrap_or(false),
        )?),
        "chat_set_chrome" => to_value(core::chat_set_chrome(
            app,
            &req_str(args, "sessionId")?,
            args.get("enabled").and_then(Value::as_bool).unwrap_or(false),
        )?),
        "chat_set_service_tier" => {
            let tier = opt_str(args, "tier");
            to_value(core::chat_set_service_tier(app, &req_str(args, "sessionId")?, tier.as_deref())?)
        }
        "chat_set_personality" => {
            let personality = opt_str(args, "personality");
            to_value(core::chat_set_personality(
                app,
                &req_str(args, "sessionId")?,
                personality.as_deref(),
            )?)
        }
        "chat_agent_readiness" => to_value(core::chat_agent_readiness(app, &req_str(args, "sessionId")?)?),
        "chat_auth_start" => to_value(core::chat_auth_start(app, &req_str(args, "sessionId")?, args.get("provider").and_then(Value::as_str))?),
        "chat_auth_logout" => to_value(core::chat_auth_logout(app, &req_str(args, "sessionId")?)?),
        "chat_auth_submit" => to_value(core::chat_auth_submit(app, &req_str(args, "sessionId")?, &req_str(args, "code")?)?),
        "chat_auth_cancel" => to_value(core::chat_auth_cancel(app, &req_str(args, "sessionId")?)?),
        "chat_compact" => to_value(core::chat_compact(
            app,
            &req_str(args, "sessionId")?,
            opt_str(args, "instructions").as_deref(),
        )?),
        "chat_review" => to_value(core::chat_review(
            app,
            &req_str(args, "sessionId")?,
            &opt_str(args, "args").unwrap_or_default(),
        )?),
        "chat_mcp_status" => core::chat_mcp_status(app, &req_str(args, "sessionId")?),
        "chat_mcp_toggle" => core::chat_mcp_toggle(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "server")?,
            args.get("enabled").and_then(Value::as_bool).unwrap_or(false),
        ),
        "chat_mcp_reconnect" => core::chat_mcp_reconnect(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "server")?,
        ),
        "chat_stop_task" => to_value(core::chat_stop_task(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "taskId")?,
        )?),
        "chat_task_output" => to_value(core::chat_task_output(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "taskId")?,
        )?),
        "chat_subagent_rows" => {
            let sid=req_str(args,"sessionId")?;
            if args.get("protocolVersion").and_then(Value::as_u64)==Some(2) {
                let (branch,path)=crate::agent::history_store::children::task(app,&sid,&req_str(args,"taskId")?)?;
                let mut page=branch.page(opt_str(args,"before").as_deref(),opt_str(args,"after").as_deref(),opt_str(args,"anchor").as_deref())?;
                page["readJobId"]=serde_json::json!(branch.store.subscribe(&sid,&branch.sources,opt_str(args,"readJobId").as_deref())?);
                page["childPath"]=serde_json::json!(path);
                if serde_json::to_vec(&page).map_err(|e|e.to_string())?.len()>crate::agent::history_store::limits::PAGE_BYTES {return Err("History task page exceeds its wire byte budget".into());}
                return Ok(page);
            }
            to_value(core::chat_subagent_rows(app,&sid,&req_str(args,"taskId")?)?)
        },
        "chat_background_tasks" => to_value(core::chat_background_tasks(app, &req_str(args, "sessionId")?)?),
        "chat_send" => {
            crate::agent::translation::guard_original(app, &req_str(args, "sessionId")?, args)?;
            let behavior = opt_str(args, "behavior");
            // Attachments arrive as the same objects the timeline hands back, so a malformed one is a
            // programming error rather than something to guess at: reject the call instead of silently
            // sending a message without the picture it was about.
            let images = match args.get("images").filter(|v| !v.is_null()) {
                Some(v) => serde_json::from_value(v.clone())
                    .map_err(|e| format!("Bad image attachment: {e}"))?,
                None => Vec::new(),
            };
            to_value(core::chat_send(
                app,
                &req_str(args, "sessionId")?,
                &req_str(args, "text")?,
                images,
                behavior.as_deref(),
                opt_str(args, "messageId").as_deref(),
            )?)
        }
        "chat_run_shell" => to_value(core::chat_run_shell(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "command")?,
            &req_str(args, "messageId")?,
        )?),
        "chat_cancel_shell" => to_value(core::chat_cancel_shell(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "messageId")?,
        )?),
        "chat_queue_steer" => to_value(core::chat_queue_steer(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "id")?,
        )?),
        "chat_queue_read" => app.chat().queue_read(&req_str(args,"sessionId")?,&req_str(args,"id")?,
            opt_str(args,"expectedRevision").as_deref(),args.get("sequence").and_then(Value::as_u64).unwrap_or(0)),
        "chat_queue_remove" => to_value(core::chat_queue_remove(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "id")?,
        )?),
        "chat_queue_update" => to_value(core::chat_queue_update(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "id")?,
            &req_str(args, "text")?,
        )?),
        "chat_interrupt" => to_value(core::chat_interrupt(app, &req_str(args, "sessionId")?)?),
        "chat_auto_continue_cancel" => to_value(core::chat_auto_continue_cancel(app, &req_str(args, "sessionId")?)?),
        "chat_permission" => {
            if let Some(answers)=args.get("questionAnswers").filter(|v|!v.is_null()) {
                if args["allow"]!=true {return Err("translation:structure".into());}
                return to_value(crate::agent::translation::answer_question(app,&req_str(args,"sessionId")?,
                    &req_str(args,"requestId")?,answers,args["sendOriginal"]==true)?);
            }
            let message = opt_str(args, "message");
            // Absent means "run what was proposed"; a form the user filled in arrives here instead.
            let updated_input = args.get("updatedInput").filter(|v| !v.is_null()).cloned();
            // One of the question's own suggestions, handed back to say "and stop asking me about this".
            let updated_permissions = args.get("updatedPermissions").filter(|v| !v.is_null()).cloned();
            to_value(core::chat_permission(
                app,
                &req_str(args, "sessionId")?,
                &req_str(args, "requestId")?,
                args.get("allow").and_then(Value::as_bool).unwrap_or(false),
                updated_input,
                message.as_deref(),
                updated_permissions,
            )?)
        }
        "chat_restart_permission_mode" => to_value(app.chat().restart_claude_bypass(
            app,
            &req_str(args, "sessionId")?,
            args.get("pid").and_then(Value::as_u64).and_then(|pid| u32::try_from(pid).ok())
                .ok_or("A valid process id is required")?,
        )?),
        "chat_set_mode" => to_value(core::chat_set_mode(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "mode")?,
        )?),
        "chat_set_collaboration_mode" => to_value(core::chat_set_collaboration_mode(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "mode")?,
        )?),
        "chat_set_model" => {
            let model = opt_str(args, "model");
            to_value(core::chat_set_model(
                app,
                &req_str(args, "sessionId")?,
                model.as_deref(),
            )?)
        }
        "chat_set_effort" => {
            let effort = opt_str(args, "effort");
            to_value(core::chat_set_effort(
                app,
                &req_str(args, "sessionId")?,
                effort.as_deref(),
            )?)
        }
        // The catalogue belongs to an agent installation, but the session selects both its kind and any
        // custom executable/configuration used to query it.
        "model_catalog_status" => to_value(crate::agent::remote_model_catalog::status()),
        "model_catalog_refresh" => to_value(crate::agent::remote_model_catalog::refresh(app)),
        "chat_models" => core::chat_models(app, &req_str(args, "sessionId")?),
        "chat_commands" => to_value(core::chat_commands(app, &req_str(args, "sessionId")?)?),
        "chat_capabilities" => Ok(serde_json::json!({"historyProtocol":2,
            "pageRows":crate::agent::history_store::limits::PAGE_ROWS,
            "pageBytes":crate::agent::history_store::limits::PAGE_BYTES,
            "detailBytes":crate::agent::history_store::limits::DETAIL_BYTES})),
        "chat_snapshot" => {
            let window = args.get("window").filter(|value| !value.is_null()).map(|value| serde_json::from_value::<crate::agent::chat::engine::ChatWindow>(value.clone())).transpose().map_err(|e| e.to_string())?;
            let sid = req_str(args,"sessionId")?;
            if window.as_ref().is_some_and(|w|w.control_only) {
                let mut value=to_value(core::chat_snapshot_control(app,&sid,window.as_ref())?)?;
                crate::agent::tell::decorate(app,&sid,&mut value);
                if serde_json::to_vec(&value).map_err(|e|e.to_string())?.len()>crate::agent::history_store::limits::PAGE_BYTES {
                    return Err("Chat control snapshot exceeds its wire byte budget".into());
                }
                return Ok(value);
            }
            let prefer=args.get("preferBounded").and_then(Value::as_bool)==Some(true);
            let history_only=args.get("historyOnly").and_then(Value::as_bool)==Some(true);
            let located=args.get("messageIndex").is_some() || args.get("recordOffset").is_some();
            let child_path=crate::agent::history_store::children::path(args)?;
            let child_empty=child_path.is_empty();
            if !history_only && !located && child_empty {
                if let Some(live)=app.chat().paged_history(&sid) {
                    // Earlier rows are history pages in front of this process's timeline. The timeline part
                    // is a whole window rather than a delta, so the merged rows replace the client's copy.
                    let mut live_window=window.clone().unwrap_or_default();live_window.since=None;live_window.from=None;
                    let mut value=to_value(core::chat_snapshot_control(app,&sid,Some(&live_window))?)?;
                    app.chat().decorate_runtime_snapshot(&sid,&mut value);
                    crate::agent::history_store::live_view::merge(app,&sid,args,&mut value,&live);
                    crate::agent::tell::decorate(app,&sid,&mut value);
                    return Ok(value);
                }
            }
            let has_pid=!history_only && child_empty
                && app.chat().snapshot_window(&sid,Some(&crate::agent::chat::engine::ChatWindow {control_only:true,..Default::default()})).pid.is_some();
            let idle_bounded=if prefer {
                let kind=crate::db::repo::get_session_kind(&app.db().conn.lock().unwrap(),&sid)?;
                // A Grok conversation view draws its native stream through the ACP mapper, which keeps tool
                // cards; the paged reader serves its read-only history views.
                (matches!(kind,Some(SessionKind::Codex|SessionKind::Claude|SessionKind::Pi|SessionKind::Omp|SessionKind::Antigravity|SessionKind::Opencode|SessionKind::Deepseek|SessionKind::Kiro))
                    || kind==Some(SessionKind::Grok) && history_only)
                    && !has_pid
            } else {false};
            let finish_runtime=|mut value:Value| -> Result<Value,String> {
                app.chat().decorate_runtime_snapshot(&sid,&mut value);
                crate::agent::tell::decorate(app,&sid,&mut value);
                if serde_json::to_vec(&value).map_err(|e|e.to_string())?.len()>crate::agent::history_store::limits::PAGE_BYTES {
                    return Err("detail_requires_paging: this conversation requires the bounded snapshot contract".into());
                }
                Ok(value)
            };
            // A running process without `paged_history` keeps its entire timeline in memory under v1.
            // Clients that opened while idle may still pass `protocolVersion: 2` and a stale `historyGeneration`
            // alongside live row ids such as `acp-*`, so never route them through `history_store`.
            if (args.get("protocolVersion").and_then(Value::as_u64)==Some(2) && !has_pid) || idle_bounded {
                let mut value=to_value(core::chat_snapshot_control(app,&sid,Some(window.as_ref().unwrap_or(&Default::default())))?)?;
                if value.get("pid").is_some() && !history_only && child_empty {
                    return finish_runtime(value);
                }
                match crate::agent::history_store::children::prepare(app,&sid,&child_path) {
                    Ok(branch)=>{
                        if args.get("historyGeneration").and_then(Value::as_str).is_some_and(|g|g!=branch.generation) {
                            return Err("cursor_expired: history generation changed".into());
                        }
                        let index=args.get("messageIndex").and_then(Value::as_u64);
                        let offset=args.get("recordOffset").and_then(Value::as_u64);
                        let mut page=if index.is_some() || offset.is_some() {
                            let mut status=branch.page(None,None,None)?;
                            if status["indexing"]==true {
                                let mut location=serde_json::Map::new();
                                if let Some(index)=index {location.insert("messageIndex".into(),serde_json::json!(index));}
                                if let Some(offset)=offset {location.insert("recordOffset".into(),serde_json::json!(offset));}
                                status["pendingLocation"]=Value::Object(location);status["rows"]=serde_json::json!([]);status["positions"]=serde_json::json!({});status
                            } else {
                                // A search hit read from the recording locates its record directly; the message
                                // number is the fallback for hits indexed without an offset.
                                let mut row=match offset {Some(offset)=>branch.row_at_record(offset)?,None=>None};
                                if row.is_none() {
                                    let Some(index)=index else {return Err("cursor_expired: transcript message is outside the current branch".into());};
                                    if status["coverage"]=="error" {return Err("index_incomplete: cannot confirm this message number".into());}
                                    let prose=crate::agent::history_store::prose::Prose::new(branch.clone(),&std::sync::atomic::AtomicBool::new(false))?;
                                    row=prose.row_id(index)?;
                                }
                                let row=row.ok_or("cursor_expired: transcript message is outside the current branch")?;
                                let mut page=branch.page(None,None,Some(&row))?;page["locatedRowId"]=serde_json::json!(row);page
                            }
                        } else {branch.page(window.as_ref().and_then(|w|w.before.as_deref()),opt_str(args,"after").as_deref(),opt_str(args,"anchor").as_deref())?};
                        let read_job=branch.store.subscribe(&sid,&branch.sources,opt_str(args,"readJobId").as_deref())?;
                        page["readJobId"]=serde_json::json!(read_job);
                        value.as_object_mut().unwrap().extend(page.as_object().unwrap().clone());
                        if history_only || !child_empty {
                            for key in ["pid","startedAt","turnStartedAt","auth","delegatedPermissions"] {value.as_object_mut().unwrap().remove(key);}
                            value["permissions"]=serde_json::json!([]);value["queue"]=serde_json::json!([]);value["running"]=serde_json::json!(false);
                        }
                    }
                    Err(error)=>{
                        value["protocolVersion"]=serde_json::json!(2);
                        value["coverage"]=serde_json::json!("error");
                        value["historyError"]=serde_json::json!(error);
                    }
                }
                crate::agent::tell::decorate(app,&sid,&mut value);
                if serde_json::to_vec(&value).map_err(|e|e.to_string())?.len()>crate::agent::history_store::limits::PAGE_BYTES {
                    return Err("Chat snapshot exceeds its wire byte budget".into());
                }
                return Ok(value);
            }
            finish_runtime(to_value(core::chat_snapshot_window(app, &sid, window.as_ref())?)?)
        }
        "chat_row" => {
            let sid=req_str(args,"sessionId")?;
            if args.get("protocolVersion").and_then(Value::as_u64)==Some(2) {
                let branch=crate::agent::history_store::children::prepare(app,&sid,&crate::agent::history_store::children::path(args)?)?;
                if args.get("historyGeneration").and_then(Value::as_str).is_some_and(|g|g!=branch.generation) {
                    return Err("cursor_expired: history generation changed".into());
                }
                return branch.manifest_page(&req_str(args,"rowId")?,opt_str(args,"cursor").as_deref());
            }
            let mut value=core::chat_row(app,&sid,&req_str(args,"rowId")?,args.get("epoch").and_then(Value::as_u64))?;
            crate::agent::tell::decorate(app,&sid,&mut value);
            if serde_json::to_vec(&value).map_err(|e|e.to_string())?.len()>crate::agent::history_store::limits::PAGE_BYTES {
                return Err("detail_requires_paging: this tool requires the manifest and detail contract".into());
            }
            Ok(value)
        },
        "chat_detail_read" => {
            let sid=req_str(args,"sessionId")?;
            crate::agent::history_store::children::prepare(app,&sid,&crate::agent::history_store::children::path(args)?)?.detail_page(&req_str(args,"detailRef")?,
                opt_str(args,"expectedRevision").as_deref(),opt_str(args,"cursor").as_deref())
        }
        "chat_detail_download" => {
            let sid=req_str(args,"sessionId")?;
            let branch=crate::agent::history_store::children::prepare(app,&sid,&crate::agent::history_store::children::path(args)?)?;
            to_value(crate::web::download::issue_detail(branch,&req_str(args,"detailRef")?,opt_str(args,"expectedRevision").as_deref())?)
        }
        "chat_detail_save" => {
            let destination=req_str(args,"destPath")?;
            guard_remote_path(app,origin,&destination)?;
            let branch=crate::agent::history_store::children::prepare(app,&req_str(args,"sessionId")?,&crate::agent::history_store::children::path(args)?)?;
            let reference=req_str(args,"detailRef")?;let revision=opt_str(args,"expectedRevision");
            branch.detail_facts(&reference,revision.as_deref())?;
            let destination=std::path::Path::new(&destination);
            let parent=destination.parent().ok_or("History detail destination has no parent directory")?;
            let temporary=parent.join(format!(".vlx-detail-{}.tmp",uuid::Uuid::new_v4()));
            guard_remote_path(app,origin,&temporary.to_string_lossy())?;
            let result=(|| {
                let mut options=std::fs::OpenOptions::new();options.create_new(true).write(true);
                #[cfg(unix)] {use std::os::unix::fs::OpenOptionsExt;options.mode(0o600);}
                let mut file=options.open(&temporary).map_err(|_|"History detail destination cannot be opened")?;
                if crate::agent::history_store::attachments::is_attachment(&branch,&reference)? {
                    crate::agent::history_store::attachments::write(&branch,&reference,revision.as_deref(),&mut file,&std::sync::atomic::AtomicBool::new(false))?;
                } else {branch.write_detail(&reference,revision.as_deref(),&mut file,&std::sync::atomic::AtomicBool::new(false))?;}
                file.sync_all().map_err(|_|"History detail file could not be persisted")?;drop(file);
                std::fs::rename(&temporary,destination).map_err(|_|"History detail file could not be placed at its destination")?;
                Ok(Value::Null)
            })();
            if result.is_err() {let _=std::fs::remove_file(&temporary);}
            result
        }
        "chat_locate" => {
            let sid=req_str(args,"sessionId")?;
            let branch=crate::agent::history_store::children::prepare(app,&sid,&crate::agent::history_store::children::path(args)?)?;
            if let Some(reference)=opt_str(args,"detailRef") {
                return branch.locate_detail(&req_str(args,"rowId")?,&reference,args.get("chunkSequence").and_then(Value::as_u64).unwrap_or(0));
            }
            branch.page(None,None,Some(&req_str(args,"rowId")?))
        }
        "chat_search" => crate::agent::history_store::search::read(app,&req_str(args,"sessionId")?,
            &req_str(args,"query")?,opt_str(args,"cursor").as_deref()),
        "chat_read_cancel" => {
            let session=req_str(args,"sessionId")?;let job=req_str(args,"jobId")?;
            if job.starts_with("export:") {crate::agent::history_store::exports::cancel(&session,&job)?;}
            else if job.starts_with("index:") {crate::agent::history_store::store::cancel_reader(&session,&job)?;}
            else {crate::agent::history_store::search::cancel(&session,&job)?;}
            Ok(Value::Null)
        }
        "chat_export_start" => {
            let destination=opt_str(args,"destPath");
            if let Some(path)=destination.as_deref() {guard_remote_path(app,origin,path)?;}
            crate::agent::history_store::exports::start(app,&req_str(args,"sessionId")?,destination.as_deref(),opt_str(args,"exportedAt").as_deref())
        }
        "chat_export_status" => crate::agent::history_store::exports::status(&req_str(args,"sessionId")?,&req_str(args,"jobId")?),
        "chat_attachment" => {
            let attachment=req_str(args,"attachmentId")?;
            let purpose=args["purpose"].as_str().unwrap_or("original");
            if let Some(reference)=attachment.strip_prefix("history:") {
                let branch=crate::agent::history_store::children::prepare(app,&req_str(args,"sessionId")?,&crate::agent::history_store::children::path(args)?)?;
                if args.get("historyGeneration").and_then(Value::as_str).is_some_and(|generation|generation!=branch.generation) {return Err("source_changed: image history generation changed".into());}
                let image=crate::agent::history_store::attachments::resolve(&branch,reference,opt_str(args,"expectedRevision").as_deref(),purpose!="preview")?;
                if purpose=="view" {to_value(crate::agent::history_store::attachments::resolve_owned(image,purpose)?)} else {to_value(image)}
            } else {
                let sid=req_str(args,"sessionId")?;
                to_value(crate::agent::history_store::attachments::resolve_runtime(purpose,||core::chat_attachment(app,&sid,&attachment))?)
            }
        },
        "chat_rewind_candidates" => crate::agent::history_store::rewind::prepare(app,&req_str(args,"sessionId")?,opt_str(args,"cursor").as_deref()),
        "chat_rewind_preview" => to_value(core::chat_rewind_preview(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "rowId")?,
            opt_str(args,"historyGeneration").as_deref(),
        )?),
        "chat_rewind" => to_value(core::chat_rewind(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "rowId")?,
            &req_str(args, "scope")?,
            opt_str(args,"historyGeneration").as_deref(),
        )?),
        "chat_attach" => to_value(core::chat_attach(app, &req_str(args, "sessionId")?)?),
        "chat_detach" => to_value(core::chat_detach(app, &req_str(args, "sessionId")?)?),
        "chat_stop" => to_value(core::chat_stop(app, &req_str(args, "sessionId")?)?),
        "chat_stop_previous" => to_value(app.chat().stop_previous_process(app, &req_str(args, "sessionId")?)?),
        "chat_list_resumable" => to_value(crate::agent::history::list_claude_resumable(
            app,
            &req_str(args, "sessionId")?,
        )?),
        "chat_resume_conversation" => {
            crate::agent::history::resume_claude_conversation(
                app,
                &req_str(args, "sessionId")?,
                &req_str(args, "agentSessionId")?,
            )?;
            Ok(Value::Null)
        }

        "set_session_engine" => to_value(core::set_session_engine(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "engine")?,
        )?),
        // Export complete session context as Markdown. Browsers omit destPath and download returned
        // content locally; core returns None after writing to disk or Some(content) for transfer.
        "export_session_context" => {
            // destPath is a caller-chosen write target on disk; same write class as write_text_file.
            let dest = opt_str(args, "destPath");
            if let Some(dest) = dest.as_deref() {
                guard_remote_path(app, origin, dest)?;
            }
            to_value(core::export_session_context(
                app,
                &req_str(args, "sessionId")?,
                dest.as_deref(),
                opt_str(args, "exportedAt").as_deref(),
            )?)
        }
        // Every remote-dispatchable arm that returns file CONTENT or MUTATES the filesystem at a
        // caller-chosen path carries `guard_remote_path` (the data-dir ACL). This is no longer a
        // hand-maintained claim: `remote_path_acl_has_no_ungated_path_arm` below mechanically
        // enumerates every dispatch arm extracting a path-like argument and fails on any arm that is
        // neither gated nor listed as a justified exception. Deliberately NOT gated:
        // - `list_dir` / `search_files` / `stat_file`: metadata only (names, sizes, mtimes) — no content, no mutation.
        // - `git_discover_repos`: metadata only — the paths of repositories below a directory.
        // - `get_git_status` / `git_changed_files` / `git_recent_commits` / `git_branch_list` /
        //   `git_merge_*` / `create_worktree` / `list_worktrees` / `commit_worktree` /
        //   `delete_branch`: repo-scoped through git itself — they return derived metadata
        //   (statuses, name lists, commit info, merge summaries), never raw bytes of a caller-named
        //   file, and their mutations go through git, which refuses the non-repo data dir.
        //   `git_file_diff` is the exception — it reads a caller-chosen file raw from the
        //   filesystem, independent of repo status — and is therefore gated above.
        // - `save_pasted_image`: writes only into a temp directory it picks itself — no caller path.
        "list_dir" => to_value(files::list_dir(&req_str(args, "path")?)?),
        "search_files" => to_value(files::search_files(
            &req_str(args, "path")?,
            &req_str(args, "query")?,
            args.get("includeHidden").and_then(Value::as_bool).unwrap_or(false),
        )?),
        // Drive letters or `/` plus the OS name; no paths below the roots.
        "list_roots" => to_value(files::list_roots()),
        "preview_destination" => {
            let parent = req_str(args, "parentDir")?;
            guard_remote_path(app, origin, &parent)?;
            to_value(files::preview_destination(&parent, opt_str(args, "name").as_deref(), opt_str(args, "repository").as_deref()))
        }
        "read_file_preview" => {
            // Returns up to 64 KB of file content — the pairing token, E2EE key, and TLS key are all
            // NUL-free text and would round-trip through this arm in full.
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::read_preview(&path)?)
        }
        "create_file" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::create_file(&path)?)
        }
        "create_dir" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::create_dir(&path)?)
        }
        "rename_path" => {
            // Both ends are gated: renaming a secret OUT of the data dir is a two-step exfiltration
            // (move, then read outside), renaming INTO it plants files next to the secrets.
            let from = req_str(args, "from")?;
            let to = req_str(args, "to")?;
            guard_remote_path(app, origin, &from)?;
            guard_remote_path(app, origin, &to)?;
            to_value(files::rename_path(&from, &to)?)
        }
        "delete_path" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::delete_path(&path)?)
        }
        "copy_into_dir" => {
            // Both ends are gated like rename_path: copying a secret out is exfiltration, copying in plants files.
            let dir = req_str(args, "dir")?;
            let sources = req_str_vec(args, "sources")?;
            guard_remote_path(app, origin, &dir)?;
            for source in &sources {
                guard_remote_path(app, origin, source)?;
            }
            to_value(files::copy_into_dir(&sources, &dir)?)
        }
        "paste_files_check" => {
            // Both ends are gated like copy_into_dir: inspecting sources or destination inside the data dir is denied.
            let dir = req_str(args, "dir")?;
            let sources = req_str_vec(args, "sources")?;
            let mode: files::PasteMode = req_kind(args, "mode")?;
            guard_remote_path(app, origin, &dir)?;
            for source in &sources {
                guard_remote_path(app, origin, source)?;
            }
            to_value(files::check_paste_into_dir(&sources, &dir, mode)?)
        }
        "paste_files" => {
            let dir = req_str(args, "dir")?;
            let sources = req_str_vec(args, "sources")?;
            let mode: files::PasteMode = req_kind(args, "mode")?;
            let resolutions: std::collections::HashMap<String, files::ConflictResolution> =
                match args.get("resolutions") {
                    Some(v) if !v.is_null() => serde_json::from_value(v.clone())
                        .map_err(|e| format!("Invalid conflict resolutions: {e}"))?,
                    _ => std::collections::HashMap::new(),
                };
            guard_remote_path(app, origin, &dir)?;
            for source in &sources {
                guard_remote_path(app, origin, source)?;
            }
            to_value(files::paste_into_dir(&sources, &dir, mode, &resolutions)?)
        }
        "clipboard_file_state" => to_value(crate::file_clipboard::status()),
        "clipboard_write_files" => {
            let paths = req_str_vec(args, "paths")?;
            for path in &paths {
                guard_remote_path(app, origin, path)?;
            }
            let mode: crate::file_clipboard::FileClipboardMode = req_kind(args, "mode")?;
            to_value(crate::file_clipboard::write_files(&paths, mode)?)
        }
        "clipboard_read_files" => to_value(crate::file_clipboard::read_files()?),
        "clipboard_clear_files" => {
            crate::file_clipboard::clear_if_sequence(opt_u64(args, "expectedSequence"))?;
            Ok(Value::Null)
        }
        // The generic full-content read/write arms are the ones that could hand a remote client the
        // secret files in the data directory (DB with the PHC verifier, pairing/E2EE/TLS keys), so they
        // carry the data-dir ACL; all other paths behave exactly as before.
        "read_text_file" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::read_text_file(&path)?)
        }
        "write_text_file" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::write_text_file(
                &path,
                &req_str(args, "content")?,
                opt_u64(args, "expectedMtimeMs"),
            )?)
        }
        // Binary writes such as PDF export arrive as a numeric array and deserialize to Vec<u8>. Same
        // write class as write_text_file, so it carries the same remote data-dir ACL.
        "write_bytes_file" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            files::write_bytes(&path, &req_kind::<Vec<u8>>(args, "data")?)?;
            Ok(Value::Null)
        }
        // Chunked upload counterpart of `read_file_base64`: a whole file cannot cross the WebSocket
        // frame limit, so remote clients push it one sequential chunk at a time. Same write class as
        // write_bytes_file, so it carries the same remote data-dir ACL.
        "write_file_chunk" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::write_file_chunk(
                &path,
                req_u64(args, "offset")?,
                &b64_bytes(args, "bytesB64")?,
            )?)
        }
        // Browser/remote image paste sends base64 bytes and an extension, saves to a temporary directory,
        // and returns the absolute path for the terminal. Authenticated WebSocket transport, E2EE under
        // pairing, replaces the old cookie-only `/api/upload` path. Base64 is smaller than number[] and
        // shares `files::save_pasted_image` with the identically named desktop command.
        "save_pasted_image" => to_value(files::save_pasted_image(
            &b64_bytes(args, "bytesB64")?,
            &req_str(args, "ext")?,
        )?),
        // Document-editor images persist beside the document under assets/, returning a relative Markdown
        // path. Electron, browser, and remote windows use this authenticated and optionally encrypted call.
        "save_doc_image" => {
            // Writes into `<docPath parent>/assets/` — a caller-chosen location, same write class.
            // Gate BOTH the document path and the EFFECTIVE assets directory it writes into: with a
            // docPath just outside the data dir, an `assets` entry symlinked into it would pass the
            // docPath check alone while the actual write lands inside the data dir (check/use split).
            let doc_path = req_str(args, "docPath")?;
            guard_remote_path(app, origin, &doc_path)?;
            let assets = files::doc_assets_dir(&doc_path)?;
            guard_remote_path(app, origin, &assets.to_string_lossy())?;
            to_value(files::save_doc_image(
                &doc_path,
                &b64_bytes(args, "bytesB64")?,
                &req_str(args, "ext")?,
            )?)
        }
        // Mints the short-lived URL the browser's own downloader fetches. The ACL applies here, at issue
        // time, because that is where the caller's origin is known: by the time the URL is fetched there is
        // no session behind it, only a ticket that can read the one file it was minted for.
        "create_download_ticket" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            let resolved = crate::files::resolve_fs_path(&path);
            let meta = std::fs::metadata(&resolved)
                .map_err(|e| format!("Failed to read file metadata: {e}"))?;
            if meta.is_dir() {
                let deny = if origin.is_remote() {
                    app.data_dir().ok().map(|d| d.canonicalize().unwrap_or(d))
                } else {
                    None
                };
                to_value(crate::web::download::issue_directory(&resolved, deny))
            } else {
                // Refuse non-regular files up front rather than minting a ticket that will 404.
                files::stat_file(&path)?;
                to_value(crate::web::download::issue(&path))
            }
        }
        // Recording playback for WebSocket clients: desktop Tauri streams the file over a binary Channel,
        // which a socket cannot carry, so authenticated full-workspace clients (Electron, SSH, WSL,
        // paired URL, and full-access account Remote) fetch it through a short-lived read-only ticket.
        // Restricted public-share guests are routed through `ShareScope::dispatch` and never reach here.
        "recording_download_ticket" => {
            let session_id = req_str(args, "sessionId")?;
            if session_id.is_empty()
                || !session_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
            {
                return Err("Invalid session ID.".into());
            }
            let path = app.data_dir()?.join("recordings").join(format!("{session_id}.log"));
            if !path.is_file() {
                return Ok(Value::Null);
            }
            to_value(crate::web::download::issue(&path.to_string_lossy()))
        }
        "upload_temp_dir" => to_value(files::upload_temp_dir()?),
        "stat_file" => to_value(files::stat_file(&req_str(args, "path")?)?),
        "read_file_base64" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(files::read_file_base64(
                &path,
                req_u64(args, "offset")?,
                req_u64(args, "maxLen")?,
            )?)
        }
        "process_stats" => {
            let pid = args
                .get("pid")
                .and_then(|v| v.as_u64())
                .ok_or("Missing pid")? as u32;
            to_value(crate::procstat::subtree_stats(pid))
        }
        "system_stats" => to_value(crate::procstat::system_stats()),
        "create_worktree" => to_value(git::worktree_add(
            &req_str(args, "repoRoot")?,
            &req_str(args, "name")?,
        )?),
        "list_worktrees" => to_value(git::worktree_list(&req_str(args, "repoRoot")?)?),
        // Render a model and effort choice into that agent's own command-line spelling. The frontend
        // asks rather than reproducing the table, which differs per agent and would drift if copied.
        "compose_agent_args" => to_value(crate::agent::inject::compose_agent_args(
            crate::models::SessionKind::from_db(&req_str(args, "kind")?),
            opt_str(args, "model").as_deref(),
            opt_str(args, "effort").as_deref(),
            opt_str(args, "extraArgs").as_deref(),
        )),
        "worktrees_in_subtree" => to_value(core::worktrees_in_subtree(
            app,
            &req_str(args, "sessionId")?,
        )?),
        "remove_worktree" => {
            // Deletes a directory tree at a caller-chosen path; gated like the other mutating arms.
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            git::worktree_remove(&path, req_bool(args, "force")?)?;
            Ok(Value::Null)
        }
        "commit_worktree" => {
            git::commit_all(&req_str(args, "wtPath")?, &req_str(args, "message")?)?;
            Ok(Value::Null)
        }
        "delete_branch" => {
            git::branch_delete(&req_str(args, "repo")?, &req_str(args, "branch")?)?;
            Ok(Value::Null)
        }
        "git_branch_list" => to_value(git::branch_list(&req_str(args, "cwd")?)?),
        "git_checkout_branch" => {
            git::branch_checkout(
                &req_str(args, "cwd")?,
                &req_str(args, "branch")?,
                args.get("create").and_then(Value::as_bool).unwrap_or(false),
                opt_str(args, "startPoint").as_deref(),
            )?;
            Ok(Value::Null)
        }
        "git_merge_preview" => to_value(git::merge_branches_preview(
            &req_str(args, "cwd")?,
            &req_str(args, "source")?,
            &req_str(args, "target")?,
        )?),
        "git_merge_apply" => to_value(git::merge_branches_apply(
            &req_str(args, "cwd")?,
            &req_str(args, "source")?,
            &req_str(args, "target")?,
            opt_str(args, "commitMessage").as_deref(),
        )?),
        // DeepSeek's own endpoint and key. Status returns only whether a key is stored; the save is gated
        // to local origins because it writes that key to the keychain or its plaintext fallback. The
        // reply also says whether this client may edit, so a remote settings page disables the form
        // instead of letting it fail at save time.
        "deepseek_get_status" => {
            let mut status = to_value(core::deepseek_get_status(app))?;
            status["editable"] = Value::Bool(origin.can_manage_workspace_config());
            Ok(status)
        }
        "deepseek_set_config" => {
            let mut status = to_value(core::deepseek_set_config(
                app,
                args.get("baseUrl").and_then(Value::as_str).unwrap_or_default(),
                args.get("apiKey").and_then(Value::as_str).unwrap_or_default(),
                args.get("clearKey").and_then(Value::as_bool).unwrap_or(false),
            )?)?;
            status["editable"] = Value::Bool(origin.can_manage_workspace_config());
            Ok(status)
        }
        "gitea_get_status" => to_value(core::gitea_get_status(app)),
        "gitea_set_config" => to_value(core::gitea_set_config(
            app,
            &req_str(args, "baseUrl")?,
            &req_str(args, "token")?,
        )?),
        "gitea_probe" => to_value(core::gitea_probe(
            &req_str(args, "baseUrl")?,
            &req_str(args, "token")?,
        )),
        // Git panel pull/merge requests through GitHub (`gh`), GitLab (`glab`), or Gitea.
        "git_pr_provider" => to_value(core::git_pr_provider(app, &req_str(args, "cwd")?)),
        "git_pr_status" => to_value(core::git_pr_status(app, &req_str(args, "cwd")?)?),
        "git_open_pull_request" => to_value(core::git_open_pull_request(
            app,
            &req_str(args, "cwd")?,
            &req_str(args, "base")?,
            &req_str(args, "title")?,
            &req_str(args, "body")?,
            args.get("draft").and_then(Value::as_bool).unwrap_or(false),
        )?),
        "land_gitea_pr" => to_value(core::land_gitea_pr(
            app,
            &req_str(args, "sessionId")?,
            &req_str(args, "title")?,
            &req_str(args, "body")?,
        )?),
        // SSH/URL host history, client connection preparation, and remembered passwords. Shared between
        // Tauri desktop (`gui`) and Electron's local loopback sidecar (`sidecar`), strictly gated to
        // `CallOrigin::Local` so remote UIs can never initiate nested SSH/URL connections.
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "ssh_hosts_list" => to_value(core::ssh_hosts_list(app)?),
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "ssh_host_forget" => {
            core::ssh_host_forget(app, &req_str(args, "target")?)?;
            Ok(Value::Null)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "ssh_probe_host" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:ssh_probe_host".into());
            }
            to_value(crate::ssh_remote::probe_host_key(&req_str(args, "host")?)?)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "ssh_trust_host" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:ssh_trust_host".into());
            }
            crate::ssh_remote::trust_host(
                &req_str(args, "host")?,
                args.get("wasChanged").and_then(Value::as_bool).unwrap_or(false),
            )?;
            Ok(Value::Null)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "ssh_connect_prepare" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:ssh_connect_prepare".into());
            }
            core::ssh_connect_prepare(
                app,
                &req_str(args, "host")?,
                opt_str(args, "password").as_deref(),
                args.get("remember").and_then(Value::as_bool).unwrap_or(false),
                args.get("sharedDb").and_then(Value::as_bool).unwrap_or(false),
                args.get("mirror").and_then(Value::as_bool).unwrap_or(false),
                opt_str(args, "connectId").as_deref(),
            )
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "ssh_disconnect" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:ssh_disconnect".into());
            }
            crate::ssh_remote::disconnect(
                &req_str(args, "host")?,
                &req_str(args, "session")?,
                args.get("killRemote").and_then(Value::as_bool).unwrap_or(false),
            );
            Ok(Value::Null)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "connect_cancel" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:connect_cancel".into());
            }
            crate::connect_cancel::cancel(&req_str(args, "connectId")?);
            Ok(Value::Null)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "probe_remote_fingerprint" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:probe_remote_fingerprint".into());
            }
            core::probe_remote_fingerprint(app, &req_str(args, "pairingUrl")?)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "url_trust_fingerprint" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:url_trust_fingerprint".into());
            }
            core::url_trust_fingerprint(app, &req_str(args, "pairingUrl")?, &req_str(args, "fingerprint")?)?;
            Ok(Value::Null)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "url_tunnel_ensure" => {
            if origin != CallOrigin::Local {
                return Err("remote_cmd_forbidden:url_tunnel_ensure".into());
            }
            core::url_tunnel_ensure(&req_str(args, "pairingUrl")?)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "url_hosts_list" => to_value(core::url_hosts_list(app)?),
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "url_host_password" => to_value(core::url_host_password(app, &req_str(args, "url")?)),
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "url_host_record" => {
            core::url_host_record(
                app,
                &req_str(args, "url")?,
                opt_str(args, "password").as_deref(),
                args.get("remember")
                    .and_then(Value::as_bool)
                    .unwrap_or(false),
            )?;
            Ok(Value::Null)
        }
        #[cfg(any(feature = "gui", feature = "sidecar"))]
        "url_host_forget" => {
            core::url_host_forget(app, &req_str(args, "url")?)?;
            Ok(Value::Null)
        }
        // Start browser directory selection at the server machine's home directory.
        "home_dir" => to_value(crate::host::home_dir().map(|h| h.to_string_lossy().to_string())),
        "codex_notify_snippet" => {
            let exe = std::env::current_exe()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_else(|_| "velaterm".to_string());
            to_value(crate::agent::inject::codex_config_snippet(&exe))
        }

        // ── LAN remote-access service, orchestrated in command_core through ctx.remote_web() ──
        // Electron controls the sidecar's secondary LAN instance through WebSocket. It remains independent
        // from the persistent plaintext loopback instance required by the renderer.
        "web_server_start" => to_value(core::web_server_start(
            app,
            &req_str(args, "password")?,
            opt_u16(args, "port"),
            args.get("lanHttp")
                .and_then(Value::as_bool)
                .unwrap_or(false),
        )?),
        "web_server_stop" => {
            core::web_server_stop(app)?;
            Ok(Value::Null)
        }
        "web_server_status" => to_value(core::web_server_status(app)),
        // Listen-address change; restarts a running instance with its stored verifier (no password needed).
        // `pairingHost` absent or null keeps the stored pairing address, an empty string clears it.
        "web_server_set_listen" => to_value(core::web_server_set_listen(
            app,
            &req_str(args, "bind")?,
            opt_str(args, "pairingHost").as_deref(),
        )?),
        // UI mirror: every client publishes its layout here and follows what the others publish. `source`
        // comes from the transport, never from the arguments, so the echo filter cannot be spoofed.
        "mirror_get" => Ok(core::mirror_get(app)),
        "mirror_push" => Ok(core::mirror_push(
            app,
            source,
            args.get("state").cloned().unwrap_or(Value::Null),
        )),
        "mirror_set_enabled" => {
            core::mirror_set_enabled(app, req_bool(args, "enabled")?)?;
            Ok(Value::Null)
        }
        // Authoritative session facts. Every client asks for the whole set once it connects, then follows
        // the `session://state` broadcast; a client that never opened a session still learns about it.
        "session_states" => to_value(core::session_states(app)?),
        // A session's `vrun` commands: the end of one's log for the viewer, and stopping one. Both read
        // or signal on disk, so they stay on this path rather than the main thread.
        "run_log_tail" => crate::agent::runs::log_tail(app, &req_str(args, "label")?),
        "run_stop" => {
            crate::agent::runs::stop(app, &req_str(args, "label")?)?;
            Ok(Value::Null)
        }
        // A client reports that someone has now looked at this session: it was on screen, in a focused
        // window, for long enough to count as read. The backend clears the marker for **every** client,
        // which is the whole point — reading a reply in the browser must clear the dot on the desktop.
        "session_mark_read" => {
            let session_id = req_str(args, "sessionId")?;
            let receipt = args.get("codexReadReceipt").filter(|value| !value.is_null())
                .map(|value| serde_json::from_value::<crate::session_state::CodexReadReceipt>(value.clone()))
                .transpose().map_err(|error| error.to_string())?;
            crate::session_state::set_unread(app, &session_id, false);
            if let Some(receipt) = receipt {
                app.chat().mark_codex_read(app, &session_id, &receipt);
            }
            Ok(Value::Null)
        }
        // The reporting counterpart: a client saw something worth a look that the backend cannot see for
        // itself. Screen detection needs this until it reports through `session_report_screen` and the
        // backend raises the marker from its own arbitration instead.
        "session_mark_unread" => {
            crate::session_state::set_unread(app, &req_str(args, "sessionId")?, true);
            Ok(Value::Null)
        }
        // The user marked this session Pending from the session menu. The marker is flagged as manual so
        // other clients show it without popping a system notification for something nobody new produced.
        "session_mark_pending" => {
            crate::session_state::mark_pending(app, &req_str(args, "sessionId")?);
            Ok(Value::Null)
        }
        // A client reports what it sees on the rendered terminal grid, which the backend cannot read for
        // itself. `source` comes from the connection, and only the session's size owner is accepted: it
        // is the one client rendering at the PTY's real dimensions, so only its reading describes the
        // session rather than a scaled copy of it. The backend arbitrates and broadcasts the conclusion.
        "session_report_screen" => {
            let session_id = req_str(args, "sessionId")?;
            let screen: crate::session_state::ScreenReport = args
                .get("screen")
                .and_then(|v| serde_json::from_value(v.clone()).ok())
                .ok_or("session_report_screen requires a screen report")?;
            let owner = app.pty().size_owner(&session_id);
            crate::session_state::report_screen(app, &session_id, source, owner.as_deref(), screen)?;
            Ok(Value::Null)
        }
        // Ctrl+C or a bare Esc ends a turn that emits no completion event of its own. Any client may
        // report it: unlike a screen reading, it is a keystroke the user actually sent to the session.
        "session_report_interrupt" => {
            crate::session_state::report_interrupt(app, &req_str(args, "sessionId")?);
            Ok(Value::Null)
        }
        // Stateless interface enumeration for the panel's IP selector; the module is called directly
        // because no AppCtx is involved, and desktop_call routes the desktop shell through here too.
        "network_interfaces_list" => to_value(crate::web::network_interfaces_list()),
        // Pairing management mirrors the Tauri commands so the Electron/browser remote-access panel
        // works over WebSocket exactly like the desktop panel does over Tauri IPC.
        "web_pairing_create" => to_value(core::web_pairing_create(
            app,
            opt_str(args, "address"),
            args.get("rotate").and_then(Value::as_bool).unwrap_or(false),
        )?),
        "web_devices_list" => to_value(core::web_devices_list(app)),
        "web_device_revoke" => Ok(Value::Bool(core::web_device_revoke(
            app,
            &req_str(args, "deviceId")?,
        )?)),

        "spawn_skills_installed" => Ok(Value::Bool(crate::agent::spawn_cli::skills_installed())),
        "install_spawn_skills" => {
            crate::agent::spawn_cli::install_skills()
                .map_err(|e| format!("Failed to install spawn skills: {e}"))?;
            if let Ok(data_dir) = app.data_dir() {
                app.plugins().sync_artifacts_for(&data_dir);
            }
            Ok(Value::Null)
        }
        "uninstall_spawn_skills" => {
            crate::agent::spawn_cli::uninstall_skills()
                .map_err(|e| format!("Failed to uninstall spawn skills: {e}"))?;
            if let Ok(data_dir) = app.data_dir() {
                crate::plugins::cli_skills::remove_all_plugin_skills(&data_dir);
            }
            Ok(Value::Null)
        }

        "spawn_prepare" => to_value(crate::agent::spawn_requests::prepare(app, &req_str(args, "requestId")?, opt_str(args, "kind").as_deref())?),
        "spawn_requests" => to_value(crate::agent::spawn_requests::list(app)?),
        "spawn_request" => to_value(crate::agent::spawn_requests::read(app, &req_str(args, "requestId")?)?),
        "spawn_retry" => to_value(crate::agent::spawn_requests::resume(app, &req_str(args, "requestId")?)?),
        "resolve_spawn" => to_value(core::resolve_spawn(app, source, &req_str(args, "requestId")?,
            req_bool(args, "confirmed")?, args.get("request").filter(|v| !v.is_null()).map(|v| serde_json::from_value(v.clone()).map_err(|e| e.to_string())).transpose()?)?),
        "agent_session_prepare" => to_value(crate::agent::spawn_requests::prepare_agent_session(app,
            &serde_json::from_value(args.get("context").cloned().unwrap_or(Value::Null)).map_err(|e| e.to_string())?)?),
        "agent_session_create" => to_value(crate::agent::spawn_requests::create_agent_session(app,
            &serde_json::from_value(args.get("request").cloned().unwrap_or(Value::Null)).map_err(|e| e.to_string())?)?),

        other => Err(format!("Unknown command: {other}")),
    }
}

/// Artifact previews (see artifact.rs): grants for the sandboxed iframe, lease renewal and version snapshots.
fn artifact_dispatch(app: &AppCtx, cmd: &str, args: &Value, origin: CallOrigin) -> Result<Value, String> {
    // A remote caller may preview a folder that happens to contain the data directory; the grant then
    // refuses every file under it, matching the ACL guard_remote_path applies to the entry page.
    let deny = || -> Option<std::path::PathBuf> {
        if !origin.is_remote() {
            return None;
        }
        app.data_dir().ok().map(|d| d.canonicalize().unwrap_or(d))
    };
    let version = |key: &str| -> Result<Option<u32>, String> {
        opt_u64(args, key).map(|v| u32::try_from(v).map_err(|_| "Invalid version.".to_string())).transpose()
    };
    match cmd {
        "artifact_grant" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            let base = req_str(args, "base")?;
            let data_dir = app.data_dir().ok();
            let opts = crate::artifact::IssueOptions {
                base: &base,
                net: args.get("net").and_then(Value::as_bool).unwrap_or(false),
                version: version("version")?,
                data_dir: data_dir.as_deref(),
                deny: deny(),
            };
            to_value(crate::artifact::issue(&path, opts)?)
        }
        "artifact_renew" => to_value(crate::artifact::renew(&req_str(args, "grantId")?)),
        "artifact_revoke" => {
            crate::artifact::revoke(&req_str(args, "grantId")?);
            Ok(Value::Null)
        }
        "artifact_versions" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(crate::artifact::versions(&app.data_dir()?, &path)?)
        }
        "artifact_snapshot" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(crate::artifact::snapshot(&app.data_dir()?, &path)?)
        }
        "artifact_restore" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            let version = version("version")?.ok_or("Invalid version.")?;
            crate::artifact::restore(&app.data_dir()?, &path, version)?;
            Ok(Value::Null)
        }
        other => Err(format!("Unknown command: {other}")),
    }
}

/// Media playback grants (see media.rs): short-lived per-file credentials for `<video>` and `<audio>`.
fn media_dispatch(app: &AppCtx, cmd: &str, args: &Value, origin: CallOrigin) -> Result<Value, String> {
    let deny = || -> Option<std::path::PathBuf> {
        if !origin.is_remote() {
            return None;
        }
        app.data_dir().ok().map(|d| d.canonicalize().unwrap_or(d))
    };
    match cmd {
        "media_grant" => {
            let path = req_str(args, "path")?;
            guard_remote_path(app, origin, &path)?;
            to_value(crate::media::issue(&path, deny())?)
        }
        "media_renew" => to_value(crate::media::renew(&req_str(args, "grantId")?)),
        "media_revoke" => {
            crate::media::revoke(&req_str(args, "grantId")?);
            Ok(Value::Null)
        }
        other => Err(format!("Unknown command: {other}")),
    }
}

// ─────────────────────────── Argument extraction helpers ───────────────────────────

fn to_value<T: serde::Serialize>(v: T) -> Result<Value, String> {
    serde_json::to_value(v).map_err(|e| format!("Failed to serialize result: {e}"))
}

fn req_str(args: &Value, key: &str) -> Result<String, String> {
    args.get(key)
        .and_then(Value::as_str)
        .map(str::to_string)
        .ok_or_else(|| format!("Missing string parameter {key}"))
}

/// Read a required array-of-strings argument, rejecting a non-array or any non-string element.
fn req_str_vec(args: &Value, key: &str) -> Result<Vec<String>, String> {
    let arr = args
        .get(key)
        .and_then(Value::as_array)
        .ok_or_else(|| format!("Missing array parameter {key}"))?;
    arr.iter()
        .map(|v| {
            v.as_str()
                .map(str::to_string)
                .ok_or_else(|| format!("Parameter {key} must contain only strings"))
        })
        .collect()
}

/// Decode a base64 string argument to bytes. WebSocket binary payloads such as images use base64,
/// which is roughly three times smaller than number arrays, and are restored here.
fn b64_bytes(args: &Value, key: &str) -> Result<Vec<u8>, String> {
    B64.decode(req_str(args, key)?.trim())
        .map_err(|e| format!("Invalid base64 for parameter {key}: {e}"))
}

/// Optional string: missing and null both become None.
fn opt_str(args: &Value, key: &str) -> Option<String> {
    match args.get(key) {
        Some(Value::String(s)) => Some(s.clone()),
        _ => None,
    }
}

/// Optional unsigned integer: missing and null both become None.
fn opt_u64(args: &Value, key: &str) -> Option<u64> {
    args.get(key).and_then(Value::as_u64)
}

/// Optional u16: missing, null, and out-of-range values become None so ports may use backend defaults.
fn opt_u16(args: &Value, key: &str) -> Option<u16> {
    args.get(key)
        .and_then(Value::as_u64)
        .and_then(|v| u16::try_from(v).ok())
}

fn req_u64(args: &Value, key: &str) -> Result<u64, String> {
    args.get(key)
        .and_then(Value::as_u64)
        .ok_or_else(|| format!("Missing numeric parameter {key}"))
}

fn req_u16(args: &Value, key: &str) -> Result<u16, String> {
    args.get(key)
        .and_then(Value::as_u64)
        .and_then(|v| u16::try_from(v).ok())
        .ok_or_else(|| format!("Missing numeric parameter {key}"))
}

fn req_i64(args: &Value, key: &str) -> Result<i64, String> {
    args.get(key)
        .and_then(Value::as_i64)
        .ok_or_else(|| format!("Missing numeric parameter {key}"))
}

fn req_bool(args: &Value, key: &str) -> Result<bool, String> {
    args.get(key)
        .and_then(Value::as_bool)
        .ok_or_else(|| format!("Missing boolean parameter {key}"))
}

/// Deserialize an enum argument such as SessionKind or NodeKind using its serde rename rules.
fn req_kind<T: serde::de::DeserializeOwned>(args: &Value, key: &str) -> Result<T, String> {
    let v = args.get(key).cloned().unwrap_or(Value::Null);
    serde_json::from_value(v).map_err(|e| format!("Invalid value for parameter {key}: {e}"))
}

#[cfg(test)]
mod tests {
    use super::{dispatch, CallOrigin, MANAGEMENT_CMDS, SECRET_CMDS};
    use crate::host::{AppCtx, HeadlessHost};
    use crate::pty::manager::DESKTOP_SOURCE;
    use serde_json::{json, Value};
    use std::sync::Arc;

    /// Side-effect-free headless context with an isolated temporary database; the remote-access
    /// WebServer is constructed but not started, matching the panel's initial state.
    fn test_ctx() -> AppCtx {
        let data_dir =
            std::env::temp_dir().join(format!("vlx-dispatch-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&data_dir).expect("failed to create the temporary directory");
        let db = crate::db::Db::open(&data_dir.join("test.db"))
            .expect("failed to open the test database");
        AppCtx::Headless(Arc::new(HeadlessHost::new(data_dir, db)))
    }

    #[test]
    fn public_remote_options_reaches_host_scope_catalog() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        let (project, conversation) = {
            let conn = app.db().conn.lock().unwrap();
            let project = crate::db::repo::create_virtual_project(&conn, "Shared project").unwrap();
            let group = crate::db::repo::create_group(&conn, &project.id, None, "Shared group").unwrap();
            let conversation = crate::db::repo::create_session(
                &conn, &project.id, Some(&group.id), "AI conversation", crate::models::SessionKind::Codex,
                None, None, None, None, None,
            ).unwrap();
            crate::db::repo::create_session(
                &conn, &project.id, Some(&group.id), "Private terminal", crate::models::SessionKind::Terminal,
                None, None, None, None, None,
            ).unwrap();
            (project, conversation)
        };
        let result = dispatch(&app, "public_remote_options", &json!({}), DESKTOP_SOURCE, CallOrigin::Local).unwrap();
        assert_eq!(result["options"]["scopes"], json!(["machine", "project", "session"]));
        assert_eq!(result["projects"], json!([{"id":project.id,"name":project.name}]));
        let sessions = result["sessions"].as_array().unwrap();
        assert_eq!(sessions.len(), 1);
        assert_eq!(sessions[0]["id"], conversation.id);
        assert_eq!(sessions[0]["projectName"], "Shared project");
        drop(app);
        std::fs::remove_dir_all(data_dir).unwrap();
    }

    #[test]
    fn public_remote_options_rejects_remote_management_access() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        assert_eq!(dispatch(&app, "public_remote_options", &json!({}), "ws-1", CallOrigin::Remote).unwrap_err(),
            "remote_cmd_forbidden:public_remote_options");
        drop(app);
        std::fs::remove_dir_all(data_dir).unwrap();
    }

    #[test]
    fn collection_membership_round_trips_through_dispatch() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        let local = |cmd: &str, args: Value| dispatch(&app, cmd, &args, DESKTOP_SOURCE, CallOrigin::Local);
        let collection = local("create_virtual_project", json!({"name": "Work"})).unwrap();
        let member = local("create_virtual_project", json!({"name": "Member"})).unwrap();
        local("set_project_collection", json!({"projectId": member["id"], "collectionId": collection["id"]})).unwrap();
        let tree = local("list_tree", json!({})).unwrap();
        let project = tree["projects"].as_array().unwrap().iter().find(|p| p["id"] == member["id"]).unwrap();
        assert_eq!(project["collectionId"], collection["id"]);
        assert!(tree.get("folders").is_none());
        assert!(local("set_project_collection", json!({"projectId": member["id"], "collectionId": "missing"})).is_err());
        local("delete_node", json!({"kind": "project", "id": collection["id"]})).unwrap();
        let tree = local("list_tree", json!({})).unwrap();
        assert_eq!(tree["projects"].as_array().unwrap().len(), 1);
        assert!(tree["projects"][0]["collectionId"].is_null());
        drop(app);
        std::fs::remove_dir_all(data_dir).unwrap();
    }

    #[test]
    fn collection_creation_and_import_assign_membership_atomically() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        let local = |cmd: &str, args: Value| dispatch(&app, cmd, &args, DESKTOP_SOURCE, CallOrigin::Local);
        let parent = local("create_virtual_project", json!({"name": "Work"})).unwrap();
        let child = local("create_virtual_project", json!({"name": "Research", "collectionId": parent["id"]})).unwrap();
        assert_eq!(child["collectionId"], parent["id"]);
        let root = data_dir.join("imported-project");
        std::fs::create_dir_all(&root).unwrap();
        let project = local("import_project", json!({"rootPath": root, "collectionId": child["id"]})).unwrap();
        assert_eq!(project["collectionId"], child["id"]);
        let reused = local("import_project", json!({"rootPath": root, "collectionId": parent["id"]})).unwrap();
        assert_eq!(reused["id"], project["id"]);
        assert_eq!(reused["collectionId"], parent["id"]);
        let reopened = local("import_project", json!({"rootPath": root})).unwrap();
        assert_eq!(reopened["collectionId"], parent["id"]);
        assert!(local("create_virtual_project", json!({"name": "Rejected", "collectionId": "missing"})).is_err());
        assert!(local("create_virtual_project", json!({"name": "Rejected", "collectionId": project["id"]})).is_err());
        let rejected_root = data_dir.join("rejected-project");
        std::fs::create_dir_all(&rejected_root).unwrap();
        assert!(local("import_project", json!({"rootPath": rejected_root, "collectionId": "missing"})).is_err());
        assert!(local("import_project", json!({"rootPath": root, "collectionId": "missing"})).is_err());
        let tree = local("list_tree", json!({})).unwrap();
        assert_eq!(tree["projects"].as_array().unwrap().len(), 3);
        assert_eq!(tree["projects"].as_array().unwrap().iter().find(|p| p["id"] == project["id"]).unwrap()["collectionId"], parent["id"]);
        drop(app);
        std::fs::remove_dir_all(data_dir).unwrap();
    }

    #[test]
    fn collection_working_dir_dispatch_and_remote_acl() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        let workspace = std::env::temp_dir().join(format!("vlx-disp-col-{}", uuid::Uuid::new_v4()));
        let parent_dir = workspace.join("parent");
        let child_dir = workspace.join("child");
        std::fs::create_dir_all(&parent_dir).unwrap();
        std::fs::create_dir_all(&child_dir).unwrap();
        let local = |cmd: &str, args: Value| dispatch(&app, cmd, &args, DESKTOP_SOURCE, CallOrigin::Local);
        let remote = |cmd: &str, args: Value| dispatch(&app, cmd, &args, "ws-1", CallOrigin::Remote);

        let parent = local("create_virtual_project", json!({"name": "Course", "workingDir": parent_dir})).unwrap();
        let expected_parent = crate::db::repo::normalize_windows_verbatim_path(
            parent_dir.canonicalize().unwrap().to_string_lossy().into_owned(),
        );
        assert_eq!(parent["workingDir"], expected_parent);

        let child = local("create_virtual_project", json!({"name": "App", "collectionId": parent["id"]})).unwrap();
        assert!(child["workingDir"].is_null());

        // Direct sessions in a user collection root are refused; sessions belong inside a group.
        assert!(local("create_session", json!({"projectId": child["id"], "name": "Direct", "kind": "antigravity"})).is_err());
        let child_group = local("create_group", json!({"projectId": child["id"], "name": "Tasks"})).unwrap();
        let session = local("create_session", json!({"projectId": child["id"], "groupId": child_group["id"], "name": "Agy 1", "kind": "antigravity"})).unwrap();
        assert_eq!(session["cwd"], expected_parent);

        let updated = local("set_collection_working_dir", json!({"projectId": child["id"], "workingDir": child_dir})).unwrap();
        let expected_child = crate::db::repo::normalize_windows_verbatim_path(
            child_dir.canonicalize().unwrap().to_string_lossy().into_owned(),
        );
        assert_eq!(updated, expected_child);

        let cleared = local("set_collection_working_dir", json!({"projectId": child["id"], "workingDir": null})).unwrap();
        assert!(cleared.is_null());

        // Remote callers must be blocked from pointing a collection at the app data dir.
        let inside = data_dir.join("secret-dir");
        std::fs::create_dir_all(&inside).unwrap();
        assert!(remote("create_virtual_project", json!({"name": "Bad", "workingDir": inside})).is_err());
        assert!(remote("set_collection_working_dir", json!({"projectId": child["id"], "workingDir": inside})).is_err());
        assert!(remote("add_extra_root", json!({"kind": "project", "id": child["id"], "path": inside})).is_err());
        let added = local("add_extra_root", json!({"kind": "session", "id": session["id"], "path": child_dir})).unwrap();
        assert_eq!(added, json!([expected_child]));
        let removed = local("remove_extra_root", json!({"kind": "session", "id": session["id"], "path": expected_child})).unwrap();
        assert_eq!(removed, json!([]));

        let group = local("create_group", json!({"projectId": parent["id"], "name": "Research Folder"})).unwrap();
        let gs = local("create_session", json!({"projectId": parent["id"], "groupId": group["id"], "name": "S1", "kind": "antigravity"})).unwrap();
        let converted = local("convert_group_to_collection", json!({"groupId": group["id"]})).unwrap();
        assert_eq!(converted["name"], "Research Folder");
        assert_eq!(converted["collectionId"], parent["id"]);
        let tree = local("list_tree", json!({})).unwrap();
        let moved_gs = tree["sessions"].as_array().unwrap().iter().find(|s| s["id"] == gs["id"]).unwrap();
        assert_eq!(moved_gs["projectId"], converted["id"]);
        assert!(moved_gs["groupId"].is_null());

        drop(app);
        let _ = std::fs::remove_dir_all(&workspace);
        let _ = std::fs::remove_dir_all(data_dir);
    }

    #[test]
    fn history_capability_probe_needs_no_session_or_source() {
        let app=test_ctx();let data_dir=app.data_dir().unwrap();
        let capability=dispatch(&app,"chat_capabilities",&json!({}),DESKTOP_SOURCE,CallOrigin::Local).unwrap();
        assert_eq!(capability["historyProtocol"],2);
        assert_eq!(capability["pageBytes"],crate::agent::history_store::limits::PAGE_BYTES);
        assert!(!data_dir.join("chat-index").exists());assert!(!data_dir.join("chat-spool").exists());
        drop(app);std::fs::remove_dir_all(data_dir).unwrap();
    }

    #[test]
    fn chat_mcp_commands_reach_the_agent_manager() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        for cmd in ["chat_mcp_status", "chat_mcp_toggle", "chat_mcp_reconnect"] {
            // Missing parameters must fail validation rather than fall through as an unknown command.
            let error = dispatch(&app, cmd, &json!({}), DESKTOP_SOURCE, CallOrigin::Local).unwrap_err();
            assert_eq!(error, "Missing string parameter sessionId", "{cmd}");
            let error = dispatch(
                &app, cmd,
                &json!({ "sessionId": "mcp-probe", "server": "local-tools", "enabled": false }),
                DESKTOP_SOURCE, CallOrigin::Local,
            ).unwrap_err();
            assert_eq!(error, "This session has no running agent", "{cmd}");
        }
        drop(app);
        std::fs::remove_dir_all(data_dir).unwrap();
    }

    /// Regression for the Electron/browser pairing panel: the three pairing commands must be routed
    /// by WebSocket dispatch instead of falling through to "Unknown command" (they were Tauri-only).
    #[test]
    fn pairing_commands_are_dispatched() {
        let app = test_ctx();

        // Stopped server: pairing creation fails with the WebServer's own error, proving the call
        // reached core rather than the unknown-command fallback.
        let err = dispatch(
            &app,
            "web_pairing_create",
            &json!({ "address": null, "rotate": false }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .unwrap_err();
        assert_eq!(err, "Web server not started");

        // The arm tolerates omitted keys (address defaults to None, rotate to false); a bare WS
        // client sending an empty args object must reach core the same way.
        let err = dispatch(&app, "web_pairing_create", &json!({}), DESKTOP_SOURCE, CallOrigin::Local).unwrap_err();
        assert_eq!(err, "Web server not started");

        // Device listing returns an empty list while stopped, like the Tauri command does.
        let devices = dispatch(&app, "web_devices_list", &json!({}), DESKTOP_SOURCE, CallOrigin::Local).unwrap();
        assert_eq!(devices, json!([]));

        // Revocation returns false while stopped; the camelCase key matches webServer.ts.
        let revoked = dispatch(
            &app,
            "web_device_revoke",
            &json!({ "deviceId": "dev-a" }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .unwrap();
        assert_eq!(revoked, Value::Bool(false));
    }

    /// Success path on a running loopback server (the Electron mode this ticket targets): pairing
    /// creation over WebSocket dispatch returns a real pairing URL, and rotate issues a new token.
    #[test]
    fn pairing_create_works_on_running_loopback_server() {
        let app = test_ctx();

        // Find a free loopback port and start the real server there in plaintext mode. The probed
        // port can be stolen between drop and the server's own preflight bind while other tests
        // bind ports in parallel, so retry with a fresh ephemeral port instead of flaking.
        let mut port = 0;
        let mut started = Err("never attempted".to_string());
        for _ in 0..5 {
            port = std::net::TcpListener::bind(("127.0.0.1", 0))
                .expect("failed to bind an ephemeral port")
                .local_addr()
                .expect("failed to read the ephemeral port")
                .port();
            started = app.remote_web().start(
                app.clone(),
                crate::web::StartAuth::Password("test-pw".into()),
                Some(port),
                crate::web::ServeMode::LoopbackHttp,
            );
            if started.is_ok() {
                break;
            }
        }
        started.expect("failed to start the loopback web server after retries");

        let first = dispatch(
            &app,
            "web_pairing_create",
            &json!({ "address": "127.0.0.1", "rotate": false }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("pairing creation failed on a running server");
        let url = first["url"].as_str().expect("url missing from PairingInfo");
        assert!(
            url.starts_with(&format!("http://127.0.0.1:{port}/#pair=")),
            "unexpected pairing URL: {url}"
        );
        let first_token = first["deviceToken"]
            .as_str()
            .expect("deviceToken missing from PairingInfo");
        assert!(!first_token.is_empty(), "device token must not be empty");

        // Rotation must invalidate the previous shared token by issuing a different one.
        let rotated = dispatch(
            &app,
            "web_pairing_create",
            &json!({ "address": "127.0.0.1", "rotate": true }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("pairing rotation failed on a running server");
        let rotated_token = rotated["deviceToken"]
            .as_str()
            .expect("deviceToken missing after rotation");
        assert_ne!(rotated_token, first_token, "rotate must issue a new token");

        // Stop the server so the test leaves no background thread behind.
        app.remote_web().stop();
    }

    /// The IP-selector command is routed by dispatch (covering both transports via desktop_call) and
    /// returns an array of {name, ip, vpn} objects. Content is machine-dependent, so only the shape
    /// and the machine-independent ordering contract are asserted; an empty list is valid.
    #[test]
    fn network_interfaces_list_is_dispatched_with_shape() {
        let app = test_ctx();
        let result = dispatch(&app, "network_interfaces_list", &json!({}), DESKTOP_SOURCE, CallOrigin::Local)
            .expect("network_interfaces_list must be routed, not an unknown command");
        let list = result.as_array().expect("expected a JSON array");
        // Ordering contract of iface_candidates: broadcast-capable LAN interfaces come first, so once
        // a vpn=true entry has appeared, no vpn=false entry may follow.
        let mut seen_vpn = false;
        for entry in list {
            assert!(entry["name"].is_string(), "name must be a string: {entry}");
            assert!(entry["ip"].is_string(), "ip must be a string: {entry}");
            let vpn = entry["vpn"]
                .as_bool()
                .unwrap_or_else(|| panic!("vpn must be a boolean: {entry}"));
            assert!(
                !(seen_vpn && !vpn),
                "LAN entries must precede VPN entries, but {entry} follows a VPN entry"
            );
            seen_vpn = seen_vpn || vpn;
        }
    }

    /// Documents the contract the IP selector builds on: the pairing link host is exactly the address
    /// argument, verbatim, even for a CGNAT (Tailscale) address the server is not bound to. The server
    /// runs on loopback only; the address is a pure URL string, no network access to 100.x occurs.
    #[test]
    fn pairing_create_uses_selected_cgnat_address_as_host() {
        let app = test_ctx();

        // Same retry pattern as above: the probed ephemeral port can be stolen before the server binds.
        let mut port = 0;
        let mut started = Err("never attempted".to_string());
        for _ in 0..5 {
            port = std::net::TcpListener::bind(("127.0.0.1", 0))
                .expect("failed to bind an ephemeral port")
                .local_addr()
                .expect("failed to read the ephemeral port")
                .port();
            started = app.remote_web().start(
                app.clone(),
                crate::web::StartAuth::Password("test-pw".into()),
                Some(port),
                crate::web::ServeMode::LoopbackHttp,
            );
            if started.is_ok() {
                break;
            }
        }
        started.expect("failed to start the loopback web server after retries");

        let info = dispatch(
            &app,
            "web_pairing_create",
            &json!({ "address": "100.100.5.5", "rotate": false }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("pairing creation failed on a running server");
        let url = info["url"].as_str().expect("url missing from PairingInfo");
        assert!(
            url.starts_with(&format!("http://100.100.5.5:{port}/#pair=")),
            "pairing URL must carry the selected address as host: {url}"
        );

        // Stop the server so the test leaves no background thread behind.
        app.remote_web().stop();
    }

    /// The deviceId argument is required; a missing key must fail argument extraction, not panic.
    #[test]
    fn device_revoke_requires_device_id() {
        let app = test_ctx();
        let err = dispatch(&app, "web_device_revoke", &json!({}), DESKTOP_SOURCE, CallOrigin::Local).unwrap_err();
        assert_eq!(err, "Missing string parameter deviceId");
    }

    /// Every management-plane command is rejected for remote origins before any argument parsing or core
    /// work — even with valid arguments — while the same calls keep working for local origins (see the
    /// pairing tests above, which all run with CallOrigin::Local and cover the desktop_call path).
    #[test]
    fn management_commands_are_gated_for_remote_origin() {
        let app = test_ctx();
        // Valid-looking args per command prove the gate fires before extraction, not on missing params.
        let args = json!({
            "password": "pw", "deviceId": "dev-a", "address": "127.0.0.1", "rotate": true,
            "bind": "all"
        });
        // Pin the gated set literally: iterating over the production constant alone would stay green if a
        // command were removed from MANAGEMENT_CMDS, silently un-gating it. The acceptance criterion names
        // these commands, so shrinking the set must fail HERE first.
        const EXPECTED_GATED: &[&str] = &[
            "wsl_options",
            "web_server_start",
            "web_server_stop",
            "web_server_status",
            "web_pairing_create",
            "web_devices_list",
            "web_device_revoke",
            "network_interfaces_list",
            // Added with mirror mode: the switch belongs to the host running the service, not to the
            // devices connecting to it.
            "mirror_set_enabled",
            // Added with the listen-address setting: who can reach the service is the host's decision.
            "web_server_set_listen",
        ];
        assert_eq!(
            MANAGEMENT_CMDS, EXPECTED_GATED,
            "MANAGEMENT_CMDS changed: removing a command un-gates it for remote clients — update this \
             pinned list only together with a deliberate security review"
        );
        for cmd in EXPECTED_GATED {
            let err = dispatch(&app, cmd, &args, "ws-1", CallOrigin::Remote).unwrap_err();
            assert_eq!(
                err,
                format!("remote_cmd_forbidden:{cmd}"),
                "{cmd} must be gated for remote origins"
            );
        }
    }

    /// Secret-bearing commands (the class behind the settings ACL) are rejected for remote origins
    /// before any argument parsing, while local origins keep them working. The set is pinned literally
    /// for the same reason as EXPECTED_GATED above: shrinking SECRET_CMDS must fail here first.
    #[test]
    fn secret_commands_are_gated_for_remote_origin() {
        let app = test_ctx();
        const EXPECTED_SECRET: &[&str] = &[
            "translation_save",
            "translation_service_save",
            "translation_service_key",
            "translation_service_delete",
            "deepseek_set_config",
            "gitea_set_config",
            "url_host_password",
            "url_host_record",
            "ssh_host_forget",
            "url_host_forget",
            "plugin_install_archive",
            "plugin_link_dev",
            "plugin_set_enabled",
            "plugin_reload",
            "plugin_uninstall",
        ];
        assert_eq!(
            SECRET_CMDS, EXPECTED_SECRET,
            "SECRET_CMDS changed: removing a command lets remote clients read or write stored secrets — \
             update this pinned list only together with a deliberate security review"
        );
        let args = json!({
            "baseUrl": "http://gitea.local", "token": "secret", "url": "http://h:1",
            "remember": false, "target": "user@host"
        });
        for cmd in EXPECTED_SECRET {
            let err = dispatch(&app, cmd, &args, "ws-1", CallOrigin::Remote).unwrap_err();
            assert_eq!(
                err,
                format!("remote_cmd_forbidden:{cmd}"),
                "{cmd} must be gated for remote origins"
            );
        }
    }

    /// The DeepSeek settings page reads both values to render its form, but only a local client may
    /// write them. Reporting that in the reply keeps a remote page from offering a save that will fail.
    #[test]
    fn deepseek_settings_report_whether_this_client_may_edit() {
        let app = test_ctx();
        let local = dispatch(
            &app,
            "deepseek_get_status",
            &json!({}),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .unwrap();
        assert_eq!(local["editable"], json!(true));
        let remote = dispatch(
            &app,
            "deepseek_get_status",
            &json!({}),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap();
        assert_eq!(remote["editable"], json!(false));
    }

    /// The local lane keeps working for every newly gated secret command: gitea_set_config reaches core
    /// (an empty token skips keyring writes and only persists the base URL — tests must not touch the
    /// real keyring), and the GUI-only URL-host commands reach core as well.
    #[test]
    fn secret_commands_keep_working_for_local_origin() {
        let app = test_ctx();
        let status = dispatch(
            &app,
            "gitea_set_config",
            &json!({ "baseUrl": "http://gitea.local", "token": "" }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("local gitea_set_config must reach core");
        assert_eq!(status["hasToken"], json!(false));

        #[cfg(feature = "gui")]
        {
            // No password is stored for this URL, so core returns None (Null) — but the call reaches core.
            let pw = dispatch(
                &app,
                "url_host_password",
                &json!({ "url": "http://127.0.0.1:9999/#pair=x" }),
                DESKTOP_SOURCE,
                CallOrigin::Local,
            )
            .expect("local url_host_password must reach core");
            assert_eq!(pw, Value::Null);

            // remember=false records the host without touching stored passwords beyond a no-op delete.
            dispatch(
                &app,
                "url_host_record",
                &json!({ "url": "http://127.0.0.1:9999/#pair=x", "remember": false }),
                DESKTOP_SOURCE,
                CallOrigin::Local,
            )
            .expect("local url_host_record must reach core");

            // The forget commands stay usable locally: deleting an unknown host is a no-op delete in
            // the keyring plus a DB row delete, so the calls reach core without side effects.
            dispatch(
                &app,
                "ssh_host_forget",
                &json!({ "target": "nobody@nowhere.example" }),
                DESKTOP_SOURCE,
                CallOrigin::Local,
            )
            .expect("local ssh_host_forget must reach core");
            dispatch(
                &app,
                "url_host_forget",
                &json!({ "url": "http://127.0.0.1:9999/#pair=x" }),
                DESKTOP_SOURCE,
                CallOrigin::Local,
            )
            .expect("local url_host_forget must reach core");
        }
    }

    /// FIX for the named residual risk: remote clients must not read or write files inside the data
    /// directory (DB with PHC verifier, vlx-web-access.json, vlx-e2ee-key.b64, TLS key) through the
    /// generic file arms — while paths outside the data dir stay fully usable remotely (doc editor,
    /// file viewer) and local origins stay unrestricted even inside the data dir.
    #[test]
    fn remote_file_access_to_data_dir_is_denied() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        let secret = data_dir.join("vlx-web-access.json");
        std::fs::write(&secret, b"{\"pairing_token\":\"top-secret\"}").unwrap();
        let secret_str = secret.to_string_lossy().to_string();

        // Remote read of a data-dir file is denied with the stable code, for both read arms.
        for cmd in ["read_text_file", "read_file_base64"] {
            let err = dispatch(
                &app,
                cmd,
                &json!({ "path": secret_str, "offset": 0, "maxLen": 64 }),
                "ws-1",
                CallOrigin::Remote,
            )
            .unwrap_err();
            assert_eq!(err, format!("remote_path_forbidden:{secret_str}"), "{cmd} must deny data-dir reads");
        }

        // Remote writes into the data dir are denied — including a not-yet-existing target (the parent
        // directory resolves) and the binary write arm.
        let new_target = data_dir.join("planted.txt");
        let new_target_str = new_target.to_string_lossy().to_string();
        let err = dispatch(
            &app,
            "write_text_file",
            &json!({ "path": new_target_str, "content": "x" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert_eq!(err, format!("remote_path_forbidden:{new_target_str}"));
        let err = dispatch(
            &app,
            "write_bytes_file",
            &json!({ "path": secret_str, "data": [1, 2, 3] }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert_eq!(err, format!("remote_path_forbidden:{secret_str}"));
        assert!(!new_target.exists(), "a denied write must not create the file");

        // Traversal into the data dir is resolved before the check: a path that leaves and re-enters
        // through `..` is still denied.
        let dodged = format!(
            "{}/../{}/vlx-web-access.json",
            data_dir.to_string_lossy(),
            data_dir.file_name().unwrap().to_string_lossy()
        );
        let err = dispatch(
            &app,
            "read_text_file",
            &json!({ "path": dodged }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert_eq!(err, format!("remote_path_forbidden:{dodged}"));

        // A symlink outside the data dir pointing into it is resolved and denied (unix only).
        #[cfg(unix)]
        {
            let outside = std::env::temp_dir().join(format!("vlx-acl-link-{}", uuid::Uuid::new_v4()));
            std::os::unix::fs::symlink(&secret, &outside).unwrap();
            let outside_str = outside.to_string_lossy().to_string();
            let err = dispatch(
                &app,
                "read_text_file",
                &json!({ "path": outside_str }),
                "ws-1",
                CallOrigin::Remote,
            )
            .unwrap_err();
            assert_eq!(err, format!("remote_path_forbidden:{outside_str}"));
            let _ = std::fs::remove_file(&outside);
        }

        // A normal path outside the data dir stays readable and writable for remote clients.
        let project = std::env::temp_dir().join(format!("vlx-acl-proj-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&project).unwrap();
        let doc = project.join("notes.md");
        std::fs::write(&doc, b"hello remote").unwrap();
        let doc_str = doc.to_string_lossy().to_string();
        let read = dispatch(
            &app,
            "read_text_file",
            &json!({ "path": doc_str }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("remote read outside the data dir must keep working");
        assert_eq!(read["content"], json!("hello remote"));
        dispatch(
            &app,
            "write_text_file",
            &json!({ "path": doc_str, "content": "edited remotely" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("remote write outside the data dir must keep working");
        assert_eq!(std::fs::read_to_string(&doc).unwrap(), "edited remotely");

        // Local origins (desktop and Electron loopback) stay unrestricted inside the data dir.
        let read = dispatch(
            &app,
            "read_text_file",
            &json!({ "path": secret_str }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("local read of data-dir files must stay allowed");
        assert_eq!(read["content"], json!("{\"pairing_token\":\"top-secret\"}"));

        let _ = std::fs::remove_dir_all(&project);
    }

    /// Hardening for the two `resolve_for_acl` branches the main ACL test does not reach:
    /// (1) the `read_link` branch — a dangling symlink outside the data dir pointing at a
    /// not-yet-existing target inside it must be attributed to its real target and denied, otherwise
    /// a remote client plants the link and writes the secret file through it; (2) the deny-by-default
    /// branch — a path whose parent does not exist resolves to None and is denied for remote origins
    /// even though it lies outside the data dir (the file operation would fail anyway; failing closed
    /// costs no legitimate feature).
    #[test]
    fn remote_path_acl_resolves_dangling_symlinks_and_denies_unresolvable_paths() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();

        #[cfg(unix)]
        {
            // Dangling symlink: target inside the data dir does NOT exist, so canonicalize() fails on
            // both the link and the target — only the read_link branch can catch this.
            let target = data_dir.join("planted-via-dangling-link.json");
            assert!(!target.exists());
            let link = std::env::temp_dir().join(format!("vlx-acl-dangling-{}", uuid::Uuid::new_v4()));
            std::os::unix::fs::symlink(&target, &link).unwrap();
            let link_str = link.to_string_lossy().to_string();
            let err = dispatch(
                &app,
                "write_text_file",
                &json!({ "path": link_str, "content": "planted" }),
                "ws-1",
                CallOrigin::Remote,
            )
            .unwrap_err();
            assert_eq!(
                err,
                format!("remote_path_forbidden:{link_str}"),
                "a dangling symlink into the data dir must be denied for remote writes"
            );
            assert!(!target.exists(), "the denied write must not create the target");
            let _ = std::fs::remove_file(&link);
        }

        // Deny-by-default: nonexistent parent directory → resolve_for_acl returns None → denied for
        // remote even outside the data dir.
        let unresolvable = std::env::temp_dir()
            .join(format!("vlx-acl-missing-parent-{}", uuid::Uuid::new_v4()))
            .join("file.txt");
        let unresolvable_str = unresolvable.to_string_lossy().to_string();
        let err = dispatch(
            &app,
            "write_text_file",
            &json!({ "path": unresolvable_str, "content": "x" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert_eq!(
            err,
            format!("remote_path_forbidden:{unresolvable_str}"),
            "an unresolvable path (missing parent) must fail closed for remote origins"
        );

        // Chain of dangling symlinks (link → link → data-dir target): read_link only unwraps one
        // level, so only the recursive resolution attributes the write to the data dir.
        #[cfg(unix)]
        {
            let target = data_dir.join("planted-via-chain.json");
            assert!(!target.exists());
            let inner = std::env::temp_dir().join(format!("vlx-acl-chain-b-{}", uuid::Uuid::new_v4()));
            let outer = std::env::temp_dir().join(format!("vlx-acl-chain-a-{}", uuid::Uuid::new_v4()));
            std::os::unix::fs::symlink(&target, &inner).unwrap();
            std::os::unix::fs::symlink(&inner, &outer).unwrap();
            let outer_str = outer.to_string_lossy().to_string();
            let err = dispatch(
                &app,
                "write_text_file",
                &json!({ "path": outer_str, "content": "planted" }),
                "ws-1",
                CallOrigin::Remote,
            )
            .unwrap_err();
            assert_eq!(
                err,
                format!("remote_path_forbidden:{outer_str}"),
                "a chain of dangling symlinks into the data dir must be denied"
            );
            assert!(!target.exists(), "the denied write must not create the target");
            let _ = std::fs::remove_file(&outer);
            let _ = std::fs::remove_file(&inner);
        }
    }

    /// Class regression for the FIX-5 sweep: EVERY remote-dispatchable arm that returns file content
    /// or mutates the filesystem at a caller-chosen path is denied inside the data dir, keeps working
    /// on normal paths remotely, and stays unrestricted for local origins. `list_dir`/`stat_file`
    /// stay ungated by design (metadata only) — asserted here so a future content-returning change
    /// to them shows up as a conscious decision, not an accident.
    #[test]
    fn remote_data_dir_acl_covers_all_content_and_mutation_arms() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        let secret = data_dir.join("vlx-web-access.json");
        std::fs::write(&secret, b"{\"pairing_token\":\"top-secret\"}").unwrap();
        let secret_str = secret.to_string_lossy().to_string();
        let dd = data_dir.to_string_lossy().to_string();

        // (cmd, args) pairs that must be denied for Remote with the stable code on the offending path.
        let denied: Vec<(&str, Value, String)> = vec![
            ("read_file_preview", json!({ "path": secret_str }), secret_str.clone()),
            ("create_file", json!({ "path": format!("{dd}/planted.txt") }), format!("{dd}/planted.txt")),
            ("create_dir", json!({ "path": format!("{dd}/planted-dir") }), format!("{dd}/planted-dir")),
            // Exfil direction: move the secret out of the data dir, then read it outside.
            ("rename_path", json!({ "from": secret_str, "to": format!("{}/exfil.json", std::env::temp_dir().to_string_lossy()) }), secret_str.clone()),
            // Planting direction: move a file into the data dir (`from` is outside and passes; the
            // guard on `to` denies).
            ("rename_path", json!({ "from": format!("{}/nonexistent-src.txt", std::env::temp_dir().to_string_lossy()), "to": format!("{dd}/planted.txt") }), format!("{dd}/planted.txt")),
            ("delete_path", json!({ "path": secret_str }), secret_str.clone()),
            // Copy is gated on both ends, like rename: into the data dir, and a secret out of it.
            ("copy_into_dir", json!({ "dir": dd.clone(), "sources": [] }), dd.clone()),
            ("copy_into_dir", json!({ "dir": std::env::temp_dir().to_string_lossy(), "sources": [secret_str.clone()] }), secret_str.clone()),
            ("paste_files_check", json!({ "dir": dd.clone(), "sources": [], "mode": "copy" }), dd.clone()),
            ("paste_files_check", json!({ "dir": std::env::temp_dir().to_string_lossy(), "sources": [secret_str.clone()], "mode": "move" }), secret_str.clone()),
            ("paste_files", json!({ "dir": dd.clone(), "sources": [], "mode": "copy" }), dd.clone()),
            ("paste_files", json!({ "dir": std::env::temp_dir().to_string_lossy(), "sources": [secret_str.clone()], "mode": "move" }), secret_str.clone()),
            ("save_doc_image", json!({ "docPath": format!("{dd}/doc.md"), "bytesB64": "aGk=", "ext": "png" }), format!("{dd}/doc.md")),
            // Planting direction through clone: a remote client must not clone a fresh repository
            // into the data dir; the gate fires on parentDir before any git/network work starts.
            ("clone_project", json!({ "url": "https://example.invalid/repo.git", "parentDir": dd.clone() }), dd.clone()),
            ("remove_worktree", json!({ "path": dd.clone(), "force": true }), dd.clone()),
            ("export_session_context", json!({ "sessionId": "no-such-session", "destPath": format!("{dd}/export.md") }), format!("{dd}/export.md")),
            // git_file_diff reads the worktree side with a raw fs::read of repo_top(cwd).join(path):
            // an absolute path replaces the base and repo_top falls back to cwd outside a repo, so
            // {cwd:"/", path:<secret>} would return the secret in `modified` without the gate.
            ("git_file_diff", json!({ "cwd": "/", "path": secret_str }), secret_str.clone()),
        ];
        for (cmd, args, path) in &denied {
            let err = dispatch(&app, cmd, args, "ws-1", CallOrigin::Remote).unwrap_err();
            assert_eq!(
                err,
                format!("remote_path_forbidden:{path}"),
                "{cmd} must deny remote access inside the data dir"
            );
        }
        assert!(secret.exists(), "the secret must survive the denied mutations");
        assert!(!data_dir.join("planted.txt").exists());
        assert!(!data_dir.join("planted-dir").exists());

        // Deliberate pinning of the metadata-only exceptions: list_dir and stat_file stay usable
        // remotely even INSIDE the data dir — they return names/sizes/mtimes, never content. If one
        // of them ever starts returning content, gate it and update this assertion consciously.
        dispatch(&app, "list_dir", &json!({ "path": dd.clone() }), "ws-1", CallOrigin::Remote)
            .expect("list_dir must stay ungated for remote origins (metadata only)");
        dispatch(
            &app,
            "search_files",
            &json!({ "path": dd.clone(), "query": "vlx-web-access", "includeHidden": false }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("search_files must stay ungated for remote origins (metadata only)");
        dispatch(&app, "stat_file", &json!({ "path": secret_str }), "ws-1", CallOrigin::Remote)
            .expect("stat_file must stay ungated for remote origins (metadata only)");

        // Outside the data dir the same arms keep working remotely (doc editor / file viewer).
        let project = std::env::temp_dir().join(format!("vlx-acl-arms-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&project).unwrap();
        let doc = project.join("notes.md");
        std::fs::write(&doc, b"hello").unwrap();
        let doc_str = doc.to_string_lossy().to_string();
        let preview = dispatch(
            &app,
            "read_file_preview",
            &json!({ "path": doc_str }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("remote preview outside the data dir must keep working");
        assert_eq!(preview["content"], json!("hello"));
        let renamed = project.join("renamed.md");
        dispatch(
            &app,
            "rename_path",
            &json!({ "from": doc_str, "to": renamed.to_string_lossy() }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("remote rename outside the data dir must keep working");
        assert!(renamed.exists());

        // Local origin stays unrestricted inside the data dir (desktop and Electron loopback).
        let preview = dispatch(
            &app,
            "read_file_preview",
            &json!({ "path": secret_str }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("local preview of data-dir files must stay allowed");
        assert_eq!(preview["content"], json!("{\"pairing_token\":\"top-secret\"}"));

        let _ = std::fs::remove_dir_all(&project);
    }

    /// FIX-5 regression for the git lane: git_file_diff is gated on the effective worktree path it
    /// reads (repo_top(cwd).join(path)), so a remote client cannot pull data-dir secrets through the
    /// diff viewer — while diffs on normal paths keep working remotely and local origins stay
    /// unrestricted even inside the data dir.
    #[test]
    fn git_file_diff_is_gated_on_its_effective_path() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();
        let secret = data_dir.join("vlx-web-access.json");
        std::fs::write(&secret, b"{\"pairing_token\":\"top-secret\"}").unwrap();
        let secret_str = secret.to_string_lossy().to_string();

        // Remote + absolute secret path (Path::join replaces the base; "/" is not a repository, so
        // repo_top falls back to cwd): denied with the stable code on the effective target.
        let err = dispatch(
            &app,
            "git_file_diff",
            &json!({ "cwd": "/", "path": secret_str }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert_eq!(err, format!("remote_path_forbidden:{secret_str}"));

        // Remote + relative path with cwd inside the data dir (the repo_top fallback lane): denied.
        let err = dispatch(
            &app,
            "git_file_diff",
            &json!({ "cwd": data_dir.to_string_lossy(), "path": "vlx-web-access.json" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert!(
            err.starts_with("remote_path_forbidden:"),
            "relative data-dir diff must be denied, got: {err}"
        );

        // Remote + normal project path stays usable (the ChangesModal diff viewer): outside a repo
        // file_diff still returns the worktree side, which is exactly the behavior to preserve.
        let project = std::env::temp_dir().join(format!("vlx-acl-diff-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&project).unwrap();
        std::fs::write(project.join("notes.md"), b"hello diff").unwrap();
        let diff = dispatch(
            &app,
            "git_file_diff",
            &json!({ "cwd": project.to_string_lossy(), "path": "notes.md" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("remote git_file_diff outside the data dir must keep working");
        assert_eq!(diff["modified"], json!("hello diff"));

        // Local origin stays unrestricted inside the data dir.
        let diff = dispatch(
            &app,
            "git_file_diff",
            &json!({ "cwd": data_dir.to_string_lossy(), "path": "vlx-web-access.json" }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("local git_file_diff inside the data dir must stay allowed");
        assert_eq!(diff["modified"], json!("{\"pairing_token\":\"top-secret\"}"));

        let _ = std::fs::remove_dir_all(&project);
    }

    /// Shell mode reaches the core through the same arm from the desktop (`Local`) and from a paired
    /// remote client (`Remote`): the answer comes from the core, never from a path ACL or an unknown
    /// command. The session's agent points at a binary that does not exist, so the start the core
    /// performs first fails with the core's own stable code instead of launching a real agent.
    #[test]
    #[cfg(unix)] // Windows hosts refuse shell mode; see `shell_mode_is_refused_on_windows_hosts`.
    fn shell_mode_arms_reach_the_core_from_both_origins() {
        let app = test_ctx();
        if let AppCtx::Headless(host) = &app {
            host.set_hooks(crate::agent::server::HookServer { port: 0, token: "fixture".into() });
        }
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute(
                "INSERT INTO sessions(id,project_id,name,kind,engine,permission_mode,agent_path,created_at) VALUES ('s','p','Claude','claude','chat','default','/nonexistent/vlx-test-agent',0)",
                [],
            ).unwrap();
        }
        for origin in [CallOrigin::Local, CallOrigin::Remote] {
            let err = dispatch(
                &app,
                "chat_run_shell",
                &json!({ "sessionId": "s", "command": "echo x", "messageId": "sh-1" }),
                if origin == CallOrigin::Local { DESKTOP_SOURCE } else { "ws-1" },
                origin,
            )
            .unwrap_err();
            assert!(err.starts_with("agent_not_installed:"), "{origin:?}: {err}");
            let err = dispatch(
                &app,
                "chat_cancel_shell",
                &json!({ "sessionId": "s", "messageId": "sh-1" }),
                if origin == CallOrigin::Local { DESKTOP_SOURCE } else { "ws-1" },
                origin,
            )
            .unwrap_err();
            assert_eq!(err, "chat_shell_not_found", "{origin:?}");
        }
        let err = dispatch(&app, "chat_run_shell", &json!({ "sessionId": "s", "command": "  ", "messageId": "sh-1" }), DESKTOP_SOURCE, CallOrigin::Local).unwrap_err();
        assert_eq!(err, "chat_shell_empty");
    }

    /// The activity arm reaches the core from the desktop (`Local`) and from a paired remote client
    /// (`Remote`) alike: the first call writes (`true`), an immediate second call is coalesced (`false`),
    /// and a call without an id fails on argument extraction.
    #[test]
    fn touch_session_activity_arm_reaches_the_core_from_both_origins() {
        let app = test_ctx();
        {
            let conn = app.db().conn.lock().unwrap();
            conn.execute("INSERT INTO projects(id,name,root_path,created_at) VALUES ('p','test','/tmp',0)", []).unwrap();
            conn.execute(
                "INSERT INTO sessions(id,project_id,name,kind,created_at) VALUES ('s-local','p','A','terminal',0), ('s-remote','p','B','terminal',0)",
                [],
            ).unwrap();
        }
        for (origin, id) in [(CallOrigin::Local, "s-local"), (CallOrigin::Remote, "s-remote")] {
            let source = if origin == CallOrigin::Local { DESKTOP_SOURCE } else { "ws-1" };
            let first = dispatch(&app, "touch_session_activity", &json!({ "id": id }), source, origin).unwrap();
            assert_eq!(first, Value::Bool(true), "{origin:?}: first touch writes");
            let second = dispatch(&app, "touch_session_activity", &json!({ "id": id }), source, origin).unwrap();
            assert_eq!(second, Value::Bool(false), "{origin:?}: a burst is coalesced");
            let stamp: Option<i64> = app
                .db()
                .conn
                .lock()
                .unwrap()
                .query_row("SELECT last_active_at FROM sessions WHERE id = ?1", [id], |r| r.get(0))
                .unwrap();
            assert!(stamp.is_some(), "{origin:?}: the stamp is persisted");
        }
        let err = dispatch(&app, "touch_session_activity", &json!({}), DESKTOP_SOURCE, CallOrigin::Local).unwrap_err();
        assert_eq!(err, "Missing string parameter id");
        if let Ok(dir) = app.data_dir() {
            let _ = std::fs::remove_dir_all(dir);
        }
    }

    /// Windows hosts refuse shell mode from every origin with the stable code the composer translates.
    #[test]
    #[cfg(windows)]
    fn shell_mode_is_refused_on_windows_hosts() {
        let app = test_ctx();
        for origin in [CallOrigin::Local, CallOrigin::Remote] {
            let err = dispatch(
                &app,
                "chat_run_shell",
                &json!({ "sessionId": "s", "command": "echo x", "messageId": "sh-1" }),
                if origin == CallOrigin::Local { DESKTOP_SOURCE } else { "ws-1" },
                origin,
            )
            .unwrap_err();
            assert_eq!(err, crate::agent::chat::shell::UNSUPPORTED, "{origin:?}");
        }
    }

    /// Argument keys that carry a caller-chosen filesystem path anywhere in this dispatch match.
    /// The trailing `)` distinguishes e.g. `args, "to")` from `args, "token")`.
    const PATH_KEYS: &[&str] = &[
        "args, \"path\")",
        "args, \"cwd\")",
        "args, \"from\")",
        "args, \"to\")",
        "args, \"destPath\")",
        "args, \"docPath\")",
        // The Git panel's batch arms take repository-relative paths under this key.
        "args, \"paths\")",
        "args, \"dir\")",
        "args, \"sources\")",
        "args, \"repoRoot\")",
        "args, \"wtPath\")",
        "args, \"repo\")",
        "args, \"parentDir\")",
        "args, \"worktreePath\")",
        "args, \"rootPath\")",
        "args, \"workingDir\")",
        // folderName is a path *component*: clone_project joins it under the (gated) parentDir and
        // rejects separators, so the gate on parentDir covers the composed target — but the key is
        // tracked here so a future arm consuming folderName without such a gate turns red.
        "args, \"folderName\")",
        // agentPath names the executable a session's PTY runs. Tracked so a future arm taking it
        // without a gate turns red; create_session itself is justified below.
        "args, \"agentPath\")",
        // execPath is the preset-level counterpart of agentPath, same reasoning.
        "args, \"execPath\")",
    ];
    /// Deliberately ungated path-taking arms, each with its standing justification (mirrors the
    /// sweep comment at the file arms): metadata-only, or repo-scoped through git itself — never
    /// raw bytes of a caller-named file, mutations refused by git on the non-repo data dir.
    const UNGATED_JUSTIFIED: &[&str] = &[
        "list_dir",        // metadata only (names, sizes, mtimes)
        "search_files",    // metadata only (relative paths and Git badges)
        "stat_file",       // metadata only
        "get_git_status",  // derived repo status, no file content
        "get_git_branch_info", // branch/worktree metadata only, no file content
        "git_changed_files",
        "git_ignore_suggestion", // one folder name derived from git status, no file content
        "git_discover_repos", // directory names and paths only, no file content
        "git_recent_commits",
        "git_branch_list",
        "git_checkout_branch", // git-mediated mutation, refused outside a repository
        "git_merge_preview", // diff_stat summary, no raw file bytes
        "git_merge_apply",   // git-mediated mutation, refused outside a repository
        // Git panel arms. History reads come out of the object database (`git log`, `diff-tree`,
        // `git show <hash>:<path>`), never from a caller-named file on disk, so repository content
        // is all they can return. The mutations run through git with a `--` separator after
        // git.rs rejects absolute paths and `..` components, and git itself refuses a pathspec
        // outside the repository — the one raw filesystem write, deleting an untracked entry,
        // re-resolves the repository root and requires the target's real parent to sit under it.
        "git_commit_count",
        "git_log_page",
        "git_commit_files",
        "git_commit_file_diff",
        "git_stage",
        "git_unstage",
        "git_discard",
        "git_commit",
        // Remote sync and stopped-operation control: git-mediated, refused outside a repository,
        // and they name no file at all.
        "git_fetch",
        "git_pull",
        "git_push",
        "git_abort_operation",
        "git_continue_operation",
        "git_watch", // returns the repository root; events carry no file content
        "fs_watch",  // metadata only: changed directory paths below a directory, like list_dir
        "remove_extra_root", // database-only detach: removes a saved path string without touching the filesystem (must work for deleted directories)
        // Object-database reads like the history arms above; never a caller-named file on disk.
        "git_branch_compare",
        "git_range_files",
        "git_range_file_diff",
        // Pull requests read `origin` and push through git; they name no file.
        "git_pr_provider",
        "git_pr_status",
        "git_open_pull_request",
        "create_worktree",   // git-mediated, refused outside a repository
        "list_worktrees",
        "commit_worktree",   // git-mediated mutation, refused outside a repository
        "delete_branch",
        // Session-tree metadata arms: `cwd`/`worktreePath` only choose where a PTY spawns and
        // `agentPath` which program it spawns; the arms read and write no file content, and a
        // remote paired device already holds a full shell through `pty_spawn` by the threat model,
        // so naming a directory or a binary for it grants nothing further.
        "create_group",
        "set_group_worktree",
        "create_session",
        "persist_session",
        "update_session",
        // Preset arms store `execPath` as the program a future session will run; they open no file.
        "create_agent_preset",
        "update_agent_preset",
        // Pure DB insert: rootPath is stored as the project root and never read or written on disk
        // by this arm; the sessions it enables later run through the shell trust above.
        "import_project",
    ];

    /// The command names of one arm-start line, or None when the line is no arm start.
    fn arm_names(line: &str) -> Option<Vec<String>> {
        let t = line.trim_start();
        if !t.starts_with('"') {
            return None;
        }
        let (patterns, _) = t.split_once("=>")?;
        let mut names = Vec::new();
        for part in patterns.split('|') {
            let name = part.trim().strip_prefix('"')?.strip_suffix('"')?;
            if name.is_empty()
                || !name
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
            {
                return None;
            }
            names.push(name.to_string());
        }
        Some(names)
    }

    /// Non-comment lines that LOOK like a match arm (start with `"` and contain `=>`) but are not
    /// recognized by [`arm_names`] — e.g. a future guard arm (`"cmd" if cond =>`) or a pattern
    /// wrapped across lines. Such a line would silently fold its body into the predecessor arm,
    /// exactly the parser-blindness class removed for multi-pattern arms; the chokepoint asserts
    /// this list is empty so any new arm shape fails LOUD instead of hiding a coverage gap.
    fn unrecognized_arm_like_lines(src: &str) -> Vec<String> {
        src.lines()
            .map(str::trim_start)
            .filter(|t| !t.starts_with("//"))
            .filter(|t| t.starts_with('"') && t.contains("=>") && arm_names(t).is_none())
            .map(str::to_string)
            .collect()
    }

    /// Parse `match` arms out of dispatch source text into (pattern names, body) pairs. An arm
    /// starts at a line whose trimmed form is `"name" => ...` or the multi-pattern
    /// `"a" | "b" => ...`; everything up to the next such line belongs to its body, attributed to
    /// EVERY name of the pattern. Comment lines are skipped so prose mentioning
    /// guard_remote_path can never satisfy the check.
    fn parse_dispatch_arms(src: &str) -> Vec<(Vec<String>, String)> {
        let mut arms: Vec<(Vec<String>, String)> = Vec::new();
        for line in src.lines() {
            let t = line.trim_start();
            if t.starts_with("//") {
                continue;
            }
            if let Some(names) = arm_names(line) {
                arms.push((names, String::new()));
            }
            if let Some((_, body)) = arms.last_mut() {
                body.push_str(line);
                body.push('\n');
            }
        }
        arms
    }

    /// Negative test of the arm parser itself: a multi-pattern arm (`"a" | "b" =>`) must open a NEW
    /// arm attributed to both names — the old parser missed it and silently folded such a body into
    /// the predecessor arm, letting an ungated multi-pattern arm inherit the predecessor's gate.
    /// Commented-out arms must stay invisible.
    #[test]
    fn dispatch_arm_parser_recognizes_multi_pattern_arms() {
        let src = r#"
        match cmd {
            "single" => {
                let path = req_str(args, "path")?;
                guard_remote_path(app, origin, &path)?;
            }
            "multi_a" | "multi_b" => {
                let path = req_str(args, "path")?;
            }
            // "commented_out" => req_str(args, "path")?,
            other => Err(()),
        }
        "#;
        let arms = parse_dispatch_arms(src);
        let names: Vec<&Vec<String>> = arms.iter().map(|(n, _)| n).collect();
        assert_eq!(names, vec![&vec!["single".to_string()], &vec![
            "multi_a".to_string(),
            "multi_b".to_string()
        ]]);
        // The multi-pattern body belongs to its own arm, NOT to the predecessor: it extracts a path
        // and carries no gate, while `single` keeps its gate.
        assert!(arms[0].1.contains("guard_remote_path"));
        assert!(arms[1].1.contains("args, \"path\")"));
        assert!(
            !arms[1].1.contains("guard_remote_path"),
            "the multi-pattern arm must not inherit the predecessor's gate"
        );

        // Pin the chosen behavior for arm shapes the parser does NOT understand (e.g. a future
        // guard arm): they are not silently folded away — the unrecognized-line scan reports them,
        // and the chokepoint turns red until the parser is extended.
        let guarded = r#"
        match cmd {
            "plain" => Ok(()),
            "guarded" if cond => {
                let path = req_str(args, "path")?;
            }
            other => Err(()),
        }
        "#;
        let unrecognized = unrecognized_arm_like_lines(guarded);
        assert_eq!(
            unrecognized,
            vec![r#""guarded" if cond => {"#.to_string()],
            "a guard arm must be surfaced as unrecognized, never silently folded"
        );
        assert!(unrecognized_arm_like_lines(src).is_empty());
    }

    /// FIX for the save_doc_image check/use divergence: the arm gates the EFFECTIVE write target
    /// `<docPath parent>/assets`, not only docPath — an `assets` entry symlinked into the data dir
    /// beside an innocent-looking document would otherwise route the write into the data dir. Normal
    /// documents keep working remotely, and local origins stay unrestricted.
    #[test]
    fn save_doc_image_gates_the_effective_assets_path() {
        let app = test_ctx();
        let data_dir = app.data_dir().unwrap();

        let project = std::env::temp_dir().join(format!("vlx-acl-docimg-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&project).unwrap();
        let doc = project.join("note.md");
        std::fs::write(&doc, b"# hi").unwrap();
        let doc_str = doc.to_string_lossy().to_string();

        // Normal remote save outside the data dir keeps working (doc editor image paste).
        let rel = dispatch(
            &app,
            "save_doc_image",
            &json!({ "docPath": doc_str, "bytesB64": "aGk=", "ext": "png" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("remote doc-image save outside the data dir must keep working");
        assert!(rel.as_str().unwrap().starts_with("assets/"));

        // Attack shape (unix): replace the assets dir with a symlink into the data dir. The docPath
        // gate alone passes (the document lies outside), but the effective-assets gate denies.
        #[cfg(unix)]
        {
            let assets = project.join("assets");
            std::fs::remove_dir_all(&assets).unwrap();
            let inside = data_dir.join("planted-assets");
            std::os::unix::fs::symlink(&inside, &assets).unwrap();
            let err = dispatch(
                &app,
                "save_doc_image",
                &json!({ "docPath": doc_str, "bytesB64": "aGk=", "ext": "png" }),
                "ws-1",
                CallOrigin::Remote,
            )
            .unwrap_err();
            assert_eq!(
                err,
                format!("remote_path_forbidden:{}", assets.to_string_lossy()),
                "the effective assets path must be gated, not just docPath"
            );
            assert!(!inside.exists(), "the denied write must not create the directory");

            // Local origins stay unrestricted even through the symlinked assets dir. Pre-create the
            // link target: create_dir_all cannot materialize a directory through a dangling symlink,
            // and this assertion is about the ACL, not filesystem creation semantics.
            std::fs::create_dir_all(&inside).unwrap();
            dispatch(
                &app,
                "save_doc_image",
                &json!({ "docPath": doc_str, "bytesB64": "aGk=", "ext": "png" }),
                DESKTOP_SOURCE,
                CallOrigin::Local,
            )
            .expect("local save through the symlinked assets dir must stay allowed");
        }

        let _ = std::fs::remove_dir_all(&project);
    }

    /// Structural chokepoint for the FIX-5 class (the sweep completeness was claimed twice by prose
    /// and twice wrong: read_file_preview in round 0, git_file_diff in round 1). This test parses the
    /// REAL dispatch source: every match arm that extracts a caller-chosen path-like argument must
    /// either call `guard_remote_path` in its own body or be listed here as a justified exception.
    /// Adding a new path-taking arm without a gate — or gating an arm the exception list still
    /// claims is ungated — fails this test, so completeness is enforced mechanically, not asserted
    /// in comments. Limits: it covers arms in THIS file keyed by the known path-argument names below;
    /// a path smuggled through a differently named argument or a command dispatched outside this
    /// match (pty_spawn in ws.rs) is out of its reach and stays on the reviewer.
    #[test]
    fn remote_path_acl_has_no_ungated_path_arm() {
        const SRC: &str = include_str!("dispatch.rs");
        // Only the production half of the file: everything before the test module.
        let prod = SRC.split("#[cfg(test)]").next().unwrap();

        // Fail loud on any arm-shaped line the parser cannot attribute (guard arms, wrapped
        // patterns): its body would silently inherit the predecessor's gate status otherwise.
        let unrecognized = unrecognized_arm_like_lines(prod);
        assert!(
            unrecognized.is_empty(),
            "dispatch contains arm-like lines the ACL parser does not recognize — extend the \
             parser (arm_names) before relying on this chokepoint: {unrecognized:?}"
        );

        let arms = parse_dispatch_arms(prod);
        assert!(
            arms.len() > 50,
            "the arm parser no longer sees the dispatch match (found {} arms) — fix the parser, \
             do not delete this chokepoint",
            arms.len()
        );

        for (names, body) in &arms {
            if !PATH_KEYS.iter().any(|k| body.contains(k)) {
                continue;
            }
            let gated = body.contains("guard_remote_path");
            // Every pattern of a (possibly multi-pattern) arm must individually be justified when
            // the shared body is ungated; a gated body may not keep stale exception entries.
            for name in names {
                let excepted = UNGATED_JUSTIFIED.contains(&name.as_str());
                assert!(
                    gated || excepted,
                    "dispatch arm `{name}` extracts a caller-chosen path but neither calls \
                     guard_remote_path nor is a justified exception — gate it or add it to \
                     UNGATED_JUSTIFIED with a reviewed reason"
                );
                assert!(
                    !(gated && excepted),
                    "dispatch arm `{name}` is gated but still listed in UNGATED_JUSTIFIED — remove \
                     the stale exception so the list stays accurate"
                );
            }
        }
        // Every exception must still exist as a path-taking arm, so the list cannot rot.
        for name in UNGATED_JUSTIFIED {
            let arm = arms.iter().find(|(names, _)| names.iter().any(|n| n == name));
            let takes_path = arm
                .map(|(_, body)| PATH_KEYS.iter().any(|k| body.contains(k)))
                .unwrap_or(false);
            assert!(
                takes_path,
                "UNGATED_JUSTIFIED entry `{name}` is not a path-taking dispatch arm (anymore) — \
                 remove or fix the entry"
            );
        }
    }

    /// The serve-mode → origin mapping: Electron's loopback sidecar stays Local (reaching 127.0.0.1
    /// implies local shell access), while both network-exposed modes are Remote. Together with the
    /// gating/ACL tests this covers the Electron-loopback lane compositionally.
    #[test]
    fn call_origin_for_serve_mode() {
        use crate::web::ServeMode;
        assert_eq!(CallOrigin::for_serve_mode(ServeMode::LoopbackHttp), CallOrigin::Local);
        assert_eq!(CallOrigin::for_serve_mode(ServeMode::LanTls), CallOrigin::Remote);
        assert_eq!(CallOrigin::for_serve_mode(ServeMode::LanHttp), CallOrigin::Remote);
    }

    /// Mirror mode: a remote client follows and publishes the shared layout, but only a local one may
    /// switch the feature on or off — the checkbox is host-side service configuration.
    #[test]
    fn mirror_commands_gate_only_the_switch() {
        let app = test_ctx();
        // The layout hub is a process-wide singleton; hold the shared test lock for the whole body.
        let _hub = crate::web::mirror::test_guard();

        let pushed = dispatch(
            &app,
            "mirror_push",
            &json!({ "state": { "v": 1, "center": { "openTabs": ["A"] } } }),
            "ws-7",
            CallOrigin::Remote,
        )
        .expect("a remote client must be able to publish its layout");
        // The publisher is stamped from the connection, never from the arguments, so the echo filter on
        // the receiving side cannot be spoofed by a caller claiming to be someone else.
        assert_eq!(pushed["source"], "ws-7");
        assert_eq!(pushed["rev"], 1);

        let got = dispatch(&app, "mirror_get", &json!({}), "ws-7", CallOrigin::Remote)
            .expect("a remote client must be able to read the shared layout");
        assert_eq!(got["state"]["center"]["openTabs"][0], "A");
        assert_eq!(got["enabled"], true, "mirror mode is on unless the host turned it off");

        let denied = dispatch(
            &app,
            "mirror_set_enabled",
            &json!({ "enabled": false }),
            "ws-7",
            CallOrigin::Remote,
        )
        .expect_err("switching mirror mode is management-plane, not available to remote clients");
        assert!(denied.starts_with("remote_cmd_forbidden"), "unexpected error: {denied}");

        dispatch(
            &app,
            "mirror_set_enabled",
            &json!({ "enabled": false }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("the host may switch it");
        let after = dispatch(&app, "mirror_get", &json!({}), DESKTOP_SOURCE, CallOrigin::Local).unwrap();
        assert_eq!(after["enabled"], false);
        // Switching off drops the published layout, so switching back on starts from whoever publishes
        // first rather than restoring an arrangement from hours ago. The revision keeps counting, or a
        // client that stayed connected would dismiss every later push as a stale frame.
        assert_eq!(after["state"], serde_json::Value::Null);
        assert_eq!(after["rev"], 1);
    }

    /// get_app_settings hides the security-relevant keys (remoteAccess.* verifier/autostart config and
    /// the plaintext gitea.token fallback) from remote clients while local callers keep the full map.
    #[test]
    fn get_app_settings_filters_protected_keys_for_remote() {
        let app = test_ctx();
        crate::command_core::set_app_settings(
            &app,
            std::collections::HashMap::from([
                ("remoteAccess.passwordHash".to_string(), "$argon2id$fake".to_string()),
                ("remoteAccess.port".to_string(), "9123".to_string()),
                ("remoteAccess.bind".to_string(), "100.100.83.2".to_string()),
                ("remoteAccess.pairingHost".to_string(), "vela.example.ts.net".to_string()),
                ("gitea.token".to_string(), "secret-token".to_string()),
                ("vlx-theme".to_string(), "dark".to_string()),
            ]),
        )
        .unwrap();

        let remote = dispatch(&app, "get_app_settings", &json!({}), "ws-1", CallOrigin::Remote)
            .expect("remote settings read must succeed, just filtered");
        assert_eq!(remote["vlx-theme"], "dark");
        assert!(remote.get("remoteAccess.passwordHash").is_none());
        assert!(remote.get("remoteAccess.port").is_none());
        assert!(remote.get("remoteAccess.bind").is_none());
        assert!(remote.get("remoteAccess.pairingHost").is_none());
        assert!(remote.get("gitea.token").is_none());

        let local = dispatch(&app, "get_app_settings", &json!({}), DESKTOP_SOURCE, CallOrigin::Local)
            .expect("local settings read must stay unfiltered");
        assert_eq!(local["remoteAccess.passwordHash"], "$argon2id$fake");
        assert_eq!(local["gitea.token"], "secret-token");
        assert_eq!(local["remoteAccess.bind"], "100.100.83.2");
        assert_eq!(local["remoteAccess.pairingHost"], "vela.example.ts.net");
        assert_eq!(local["vlx-theme"], "dark");
    }

    /// set_app_settings rejects a remote batch containing any protected key — and the database stays
    /// untouched, including the unprotected keys of the same batch — while plain remote writes and local
    /// writes of protected keys keep working.
    #[test]
    fn set_app_settings_rejects_protected_keys_for_remote() {
        let app = test_ctx();

        // A remote batch mixing a protected key is rejected as a whole.
        let err = dispatch(
            &app,
            "set_app_settings",
            &json!({ "entries": { "remoteAccess.port": "1", "vlx-theme": "dark" } }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert_eq!(err, "remote_setting_forbidden:remoteAccess.port");
        let settings = crate::command_core::get_app_settings(&app).unwrap();
        assert!(settings.get("remoteAccess.port").is_none(), "rejected write must not persist");
        assert!(settings.get("vlx-theme").is_none(), "a rejected batch must persist nothing");

        // gitea.token is protected by exact key.
        let err = dispatch(
            &app,
            "set_app_settings",
            &json!({ "entries": { "gitea.token": "x" } }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap_err();
        assert_eq!(err, "remote_setting_forbidden:gitea.token");

        // The listen-address keys are protected like the verifier: a remote client can neither widen
        // the listener nor redirect pairing links.
        for key in ["remoteAccess.bind", "remoteAccess.pairingHost"] {
            let err = dispatch(
                &app,
                "set_app_settings",
                &json!({ "entries": { key: "all" } }),
                "ws-1",
                CallOrigin::Remote,
            )
            .unwrap_err();
            assert_eq!(err, format!("remote_setting_forbidden:{key}"));
            let settings = crate::command_core::get_app_settings(&app).unwrap();
            assert!(settings.get(key).is_none(), "rejected write of {key} must not persist");
        }

        // Unprotected remote writes still work.
        dispatch(
            &app,
            "set_app_settings",
            &json!({ "entries": { "vlx-theme": "light" } }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("remote write of unprotected keys must succeed");
        // Local callers may write protected keys (the desktop panel persists the remote-access config).
        dispatch(
            &app,
            "set_app_settings",
            &json!({ "entries": { "remoteAccess.port": "9123" } }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("local write of protected keys must succeed");
        let settings = crate::command_core::get_app_settings(&app).unwrap();
        assert_eq!(settings.get("vlx-theme").map(String::as_str), Some("light"));
        assert_eq!(settings.get("remoteAccess.port").map(String::as_str), Some("9123"));
    }

    /// web_server_set_listen is wired for local origins: a stopped service persists a valid choice
    /// canonically, and an invalid one fails with its code and changes nothing. No socket is bound.
    #[test]
    fn web_server_set_listen_is_dispatched() {
        let app = test_ctx();
        let status = dispatch(
            &app,
            "web_server_set_listen",
            &json!({ "bind": "LOOPBACK", "pairingHost": "vela.example.ts.net" }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .expect("a valid listen change on a stopped service must succeed");
        assert_eq!(status["running"], false);
        assert_eq!(status["savedBind"], "loopback");
        assert_eq!(status["savedPairingHost"], "vela.example.ts.net");

        let err = dispatch(
            &app,
            "web_server_set_listen",
            &json!({ "bind": "host.example" }),
            DESKTOP_SOURCE,
            CallOrigin::Local,
        )
        .unwrap_err();
        assert_eq!(err, "remote_bind_invalid:host.example");
        let err = dispatch(&app, "web_server_set_listen", &json!({}), DESKTOP_SOURCE, CallOrigin::Local)
            .unwrap_err();
        assert_eq!(err, "Missing string parameter bind");
        let settings = crate::command_core::get_app_settings(&app).unwrap();
        assert_eq!(settings.get("remoteAccess.bind").map(String::as_str), Some("loopback"));
    }

    #[test]
    fn file_clipboard_commands_require_local_origin() {
        let app = test_ctx();
        for cmd in [
            "clipboard_file_state",
            "clipboard_write_files",
            "clipboard_read_files",
            "clipboard_clear_files",
        ] {
            let err = dispatch(&app, cmd, &json!({}), "ws-1", CallOrigin::Remote).unwrap_err();
            assert_eq!(err, format!("remote_cmd_forbidden:{cmd}"));
        }
    }

    #[test]
    fn recording_download_ticket_allows_authenticated_remote_clients() {
        let app = test_ctx();
        let rec_dir = app.data_dir().unwrap().join("recordings");
        std::fs::create_dir_all(&rec_dir).unwrap();
        std::fs::write(rec_dir.join("sess-remote-1.log"), b"hello recording").unwrap();

        let ticket = dispatch(
            &app,
            "recording_download_ticket",
            &json!({ "sessionId": "sess-remote-1" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .expect("authenticated remote client must receive recording download ticket");
        assert!(ticket.as_str().unwrap_or("").contains("/api/download?token="));

        let missing = dispatch(
            &app,
            "recording_download_ticket",
            &json!({ "sessionId": "nonexistent-session" }),
            "ws-1",
            CallOrigin::Remote,
        )
        .unwrap();
        assert!(missing.is_null());

        let invalid = dispatch(
            &app,
            "recording_download_ticket",
            &json!({ "sessionId": "../escape" }),
            "ws-1",
            CallOrigin::Remote,
        );
        assert!(invalid.is_err());
    }

    #[test]
    fn remote_admin_unlocks_workspace_config_while_blocking_host_management_and_secret_reads() {
        let app = test_ctx();

        // RemoteAdmin sees editable=true on plugin & deepseek capabilities, while Remote stays read-only.
        let admin_caps = dispatch(&app, "plugin_capabilities", &json!({}), "ws-1", CallOrigin::RemoteAdmin).unwrap();
        assert_eq!(admin_caps["editable"], true);
        let guest_caps = dispatch(&app, "plugin_capabilities", &json!({}), "ws-1", CallOrigin::Remote).unwrap();
        assert_eq!(guest_caps["editable"], false);

        let ds_admin = dispatch(&app, "deepseek_get_status", &json!({}), "ws-1", CallOrigin::RemoteAdmin).unwrap();
        assert_eq!(ds_admin["editable"], true);
        let ds_remote = dispatch(&app, "deepseek_get_status", &json!({}), "ws-1", CallOrigin::Remote).unwrap();
        assert_eq!(ds_remote["editable"], false);

        // Workspace config writes pass the ACL gate for RemoteAdmin (only failing on missing args/plugin).
        for cmd in [
            "plugin_install_archive",
            "plugin_set_enabled",
            "deepseek_set_config",
            "gitea_set_config",
            "translation_save",
        ] {
            let res = dispatch(&app, cmd, &json!({}), "ws-1", CallOrigin::RemoteAdmin);
            if let Err(ref e) = res {
                assert_ne!(e, &format!("remote_cmd_forbidden:{cmd}"), "{cmd} should pass RemoteAdmin gate");
            }
            let err_remote = dispatch(&app, cmd, &json!({}), "ws-1", CallOrigin::Remote).unwrap_err();
            assert_eq!(err_remote, format!("remote_cmd_forbidden:{cmd}"));
        }

        // Host management, secret reads, and local clipboard stay blocked even for RemoteAdmin.
        for cmd in [
            "web_server_set_listen",
            "web_pairing_create",
            "mirror_set_enabled",
            "translation_service_key",
            "url_host_password",
            "clipboard_read_files",
        ] {
            let err = dispatch(&app, cmd, &json!({}), "ws-1", CallOrigin::RemoteAdmin).unwrap_err();
            assert_eq!(err, format!("remote_cmd_forbidden:{cmd}"));
        }

        // Protected settings & data_dir path ACL still apply to RemoteAdmin.
        let err = dispatch(
            &app,
            "set_app_settings",
            &json!({ "entries": { "remoteAccess.bind": "all" } }),
            "ws-1",
            CallOrigin::RemoteAdmin,
        )
        .unwrap_err();
        assert_eq!(err, "remote_setting_forbidden:remoteAccess.bind");

        // for_ws_connection maps full-access ShareTunnel and headless LanTls/LanHttp to RemoteAdmin.
        use super::super::ServeMode;
        assert_eq!(CallOrigin::for_ws_connection(ServeMode::LoopbackHttp, false, false), CallOrigin::Local);
        assert_eq!(CallOrigin::for_ws_connection(ServeMode::ShareTunnel, true, false), CallOrigin::RemoteAdmin);
        assert_eq!(CallOrigin::for_ws_connection(ServeMode::ShareTunnel, false, false), CallOrigin::Remote);
        assert_eq!(CallOrigin::for_ws_connection(ServeMode::LanTls, false, true), CallOrigin::RemoteAdmin);
        assert_eq!(CallOrigin::for_ws_connection(ServeMode::LanTls, false, false), CallOrigin::Remote);
    }

    #[cfg(any(feature = "gui", feature = "sidecar"))]
    #[test]
    fn sidecar_ssh_and_url_connection_commands_require_local_origin() {
        let app = test_ctx();
        for cmd in [
            "ssh_probe_host",
            "ssh_trust_host",
            "ssh_connect_prepare",
            "ssh_disconnect",
            "connect_cancel",
            "probe_remote_fingerprint",
            "url_trust_fingerprint",
            "url_tunnel_ensure",
            "public_account_remote_prepare",
            "public_account_remote_proxy_stop",
        ] {
            for origin in [CallOrigin::Remote, CallOrigin::RemoteAdmin] {
                let err = dispatch(&app, cmd, &json!({}), "ws-1", origin).unwrap_err();
                assert_eq!(err, format!("remote_cmd_forbidden:{cmd}"), "{cmd} must reject {origin:?}");
            }
        }
        let stopped = dispatch(
            &app,
            "public_account_remote_proxy_stop",
            &json!({ "proxyId": "nonexistent" }),
            "desktop",
            CallOrigin::Local,
        )
        .unwrap();
        assert_eq!(stopped["stopped"], false);
    }
}
