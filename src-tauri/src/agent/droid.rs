//! Factory Droid status bridge.
//!
//! Droid's lifecycle hooks are shell commands (no HTTP hooks), and it accepts a settings file for one launch only
//! through `--settings <file>`. VelaTerm writes that file under its own data directory and passes it on the terminal
//! launch, so `~/.factory/settings.json` is never touched. The file holds no port, token, or session id: each hook
//! runs a static forwarder that reads the `VLX_*` variables the managed process inherited and no-ops without them. On
//! Unix the forwarder is a small script; Windows has no `sh`, so it calls VelaTerm's native `--agent-hook droid`
//! bridge instead.
//!
//! The forwarder must print nothing: for `SessionStart` and `UserPromptSubmit`, Droid adds a hook's plain stdout to
//! the model's context.
//!
//! Droid runs a Task subagent as its own session and sends that session's `SessionStart`, tool events and `Stop`
//! through the same hooks. The server filters those out (see `DroidScopes` in `server.rs`) so only the main
//! conversation drives the status dot and the stored session id.

use std::path::{Path, PathBuf};

const HOOK_SCRIPT: &str = r#"#!/bin/sh
# VelaTerm Droid status bridge. Active only in Droid sessions launched by VelaTerm.
[ -n "$VLX_SPAWN_URL" ] && [ -n "$VLX_SESSION_ID" ] && [ -n "$VLX_TOKEN" ] || exit 0
event="$1"
curl -s -m 3 -X POST -H "Content-Type: application/json" --data-binary @- \
  "$VLX_SPAWN_URL/hook/$VLX_SESSION_ID?t=$VLX_TOKEN&e=$event" >/dev/null 2>&1
exit 0
"#;

/// Droid event, optional matcher, VelaTerm event. A subagent finishing keeps the main session working, so
/// `SubagentStop` reports `droid_working`.
const RULES: &[(&str, Option<&str>, &str)] = &[
    ("SessionStart", None, "droid_boot"),
    ("UserPromptSubmit", None, "droid_working"),
    ("PreToolUse", Some("*"), "droid_working"),
    ("PostToolUse", Some("*"), "droid_working"),
    ("SubagentStop", None, "droid_working"),
    ("Stop", None, "droid_waiting"),
    // Droid asks for approval or input through `Notification`; the user pressing Esc sends `idle_prompt` and no
    // `Stop`, so it corrects the state to waiting without a notification.
    ("Notification", Some("permission_prompt|elicitation_dialog"), "droid_asking"),
    ("Notification", Some("idle_prompt"), "droid_idle"),
];

/// The events a hook invocation may carry, for the native bridge's allow-list.
pub const EVENTS: &[&str] = &["droid_boot", "droid_working", "droid_waiting", "droid_asking", "droid_idle"];

fn droid_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("droid")
}

/// One hook command: the forwarder script on Unix, VelaTerm's executable on Windows.
fn hook_command(target: &Path, event: &str) -> String {
    if cfg!(windows) {
        // Droid runs hooks through `cmd.exe` on Windows; the bridge quotes for every shell Droid might choose.
        let args = format!("--agent-hook droid {event}");
        super::hook_bridge::command(target, super::hook_bridge::Shell::Any, &args)
    } else {
        // POSIX single quoting keeps a path with spaces, `$`, backticks or quotes from being re-evaluated.
        let path = target.to_string_lossy().replace('\'', "'\\''");
        format!("sh '{path}' {event}")
    }
}

/// The settings document that registers every rule against `target`, and, when a model was chosen for this launch,
/// makes it the session's model. Droid's terminal has no model flag, but `sessionDefaultSettings.model` in a
/// `--settings` file starts the session on it (verified against Droid 1.24.0: the TUI opened on the named model
/// instead of the user's default).
fn settings_json(target: &Path, model: Option<&str>) -> String {
    let mut hooks = serde_json::Map::new();
    for (source, matcher, event) in RULES {
        let mut group = serde_json::Map::new();
        if let Some(matcher) = matcher {
            group.insert("matcher".into(), serde_json::json!(matcher));
        }
        group.insert(
            "hooks".into(),
            serde_json::json!([{ "type": "command", "command": hook_command(target, event), "timeout": 5 }]),
        );
        hooks
            .entry(source.to_string())
            .or_insert_with(|| serde_json::json!([]))
            .as_array_mut()
            .expect("hook groups are an array")
            .push(serde_json::Value::Object(group));
    }
    let mut doc = serde_json::json!({ "hooks": hooks });
    if let Some(model) = model {
        doc["sessionDefaultSettings"] = serde_json::json!({ "model": model });
    }
    serde_json::to_string_pretty(&doc).expect("hook settings serialize")
}

/// The settings file name for a launch: one shared file without a model, and one per distinct model with it, so
/// sessions on the same model share a file and nothing accumulates per session.
fn settings_file_name(model: Option<&str>) -> String {
    match model {
        None => "settings.json".to_string(),
        Some(model) => {
            // FNV-1a: stable across runs and builds, which a file name that is reused later must be.
            let hash = model.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |h, b| (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3));
            format!("settings-{hash:016x}.json")
        }
    }
}

fn write_if_changed(path: &Path, content: &str) -> std::io::Result<()> {
    if std::fs::read_to_string(path).ok().as_deref() == Some(content) {
        return Ok(());
    }
    std::fs::write(path, content)
}

/// Write the forwarder and the per-launch settings file; returns the settings path for `--settings`. `exe` is
/// VelaTerm's own executable, used only by the Windows bridge. `model` starts a new conversation on that model.
pub fn install(data_dir: &Path, exe: &Path, model: Option<&str>) -> std::io::Result<PathBuf> {
    let dir = droid_dir(data_dir);
    std::fs::create_dir_all(&dir)?;
    let script = dir.join("hook.sh");
    let target = if cfg!(windows) {
        let _ = std::fs::remove_file(&script);
        exe.to_path_buf()
    } else {
        write_if_changed(&script, HOOK_SCRIPT)?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let mut permissions = std::fs::metadata(&script)?.permissions();
            permissions.set_mode(0o755);
            std::fs::set_permissions(&script, permissions)?;
        }
        script
    };
    let model = model.map(str::trim).filter(|m| !m.is_empty());
    let settings = dir.join(settings_file_name(model));
    write_if_changed(&settings, &settings_json(&target, model))?;
    Ok(settings)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn commands(doc: &serde_json::Value, event: &str) -> Vec<(Option<String>, String)> {
        doc["hooks"][event]
            .as_array()
            .unwrap()
            .iter()
            .map(|group| {
                (
                    group.get("matcher").and_then(|m| m.as_str()).map(str::to_string),
                    group["hooks"][0]["command"].as_str().unwrap().to_string(),
                )
            })
            .collect()
    }

    #[cfg(unix)]
    #[test]
    fn settings_register_every_status_event_against_the_forwarder() {
        let doc: serde_json::Value = serde_json::from_str(&settings_json(Path::new("/data/droid/hook.sh"), None)).unwrap();
        assert_eq!(commands(&doc, "SessionStart"), [(None, "sh '/data/droid/hook.sh' droid_boot".to_string())]);
        assert_eq!(commands(&doc, "UserPromptSubmit")[0].1, "sh '/data/droid/hook.sh' droid_working");
        assert_eq!(commands(&doc, "PreToolUse")[0].0.as_deref(), Some("*"));
        assert_eq!(commands(&doc, "PostToolUse")[0].1, "sh '/data/droid/hook.sh' droid_working");
        assert_eq!(commands(&doc, "Stop")[0].1, "sh '/data/droid/hook.sh' droid_waiting");
        // A subagent finishing must not end the main turn's working state.
        assert_eq!(commands(&doc, "SubagentStop")[0].1, "sh '/data/droid/hook.sh' droid_working");
        // Approval and Esc are two matchers on the same event.
        let notification = commands(&doc, "Notification");
        assert_eq!(notification.len(), 2);
        assert_eq!(notification[0], (Some("permission_prompt|elicitation_dialog".into()), "sh '/data/droid/hook.sh' droid_asking".into()));
        assert_eq!(notification[1], (Some("idle_prompt".into()), "sh '/data/droid/hook.sh' droid_idle".into()));
        // Nothing else is registered, and every command carries a timeout.
        assert_eq!(doc["hooks"].as_object().unwrap().len(), 7);
        assert!(!settings_json(Path::new("/x"), None).contains("token"));
    }

    #[cfg(unix)]
    #[test]
    fn a_path_with_quotes_stays_one_shell_word() {
        let doc: serde_json::Value = serde_json::from_str(&settings_json(Path::new("/my data/it's/hook.sh"), None)).unwrap();
        assert_eq!(commands(&doc, "Stop")[0].1, "sh '/my data/it'\\''s/hook.sh' droid_waiting");
    }

    #[test]
    fn every_rule_event_is_one_the_bridge_accepts() {
        for (_, _, event) in RULES {
            assert!(EVENTS.contains(event), "{event}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn install_writes_an_executable_forwarder_and_is_idempotent() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("vlx-droid-install-{}", uuid::Uuid::new_v4()));
        let settings = install(&dir, Path::new("/exe"), None).unwrap();
        assert_eq!(settings, dir.join("droid").join("settings.json"));
        let script = dir.join("droid").join("hook.sh");
        assert_eq!(std::fs::metadata(&script).unwrap().permissions().mode() & 0o111, 0o111);
        assert!(std::fs::read_to_string(&script).unwrap().contains("VLX_SPAWN_URL"));
        let first = std::fs::metadata(&settings).unwrap().modified().unwrap();
        install(&dir, Path::new("/exe"), None).unwrap();
        assert_eq!(std::fs::metadata(&settings).unwrap().modified().unwrap(), first, "unchanged content is not rewritten");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn a_chosen_model_becomes_the_sessions_default_without_touching_the_hooks() {
        let target = Path::new("/data/droid/hook.sh");
        let plain: serde_json::Value = serde_json::from_str(&settings_json(target, None)).unwrap();
        assert!(plain.get("sessionDefaultSettings").is_none(), "no model chosen: Droid keeps the user's default");
        let chosen: serde_json::Value = serde_json::from_str(&settings_json(target, Some("claude-opus-5-5"))).unwrap();
        assert_eq!(chosen["sessionDefaultSettings"]["model"], "claude-opus-5-5");
        assert_eq!(chosen["hooks"], plain["hooks"]);
        // A custom model's id is carried verbatim, colons and slashes included.
        let custom: serde_json::Value = serde_json::from_str(&settings_json(target, Some("custom:a/b-0"))).unwrap();
        assert_eq!(custom["sessionDefaultSettings"]["model"], "custom:a/b-0");
    }

    #[test]
    fn settings_files_are_shared_per_model_and_never_collide() {
        assert_eq!(settings_file_name(None), "settings.json");
        let a = settings_file_name(Some("claude-opus-5-5"));
        assert_eq!(a, settings_file_name(Some("claude-opus-5-5")), "stable for the same model");
        assert_ne!(a, settings_file_name(Some("claude-opus-5")));
        assert!(a.starts_with("settings-") && a.ends_with(".json") && !a.contains('/'));
    }

    #[cfg(unix)]
    #[test]
    fn install_with_a_model_writes_its_own_file_and_leaves_the_plain_one_alone() {
        let dir = std::env::temp_dir().join(format!("vlx-droid-model-{}", uuid::Uuid::new_v4()));
        let plain = install(&dir, Path::new("/exe"), None).unwrap();
        let with_model = install(&dir, Path::new("/exe"), Some(" claude-opus-5-5 ")).unwrap();
        assert_ne!(plain, with_model);
        assert!(std::fs::read_to_string(&with_model).unwrap().contains("\"model\": \"claude-opus-5-5\""));
        assert!(!std::fs::read_to_string(&plain).unwrap().contains("sessionDefaultSettings"));
        // A blank choice is no choice.
        assert_eq!(install(&dir, Path::new("/exe"), Some("  ")).unwrap(), plain);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
