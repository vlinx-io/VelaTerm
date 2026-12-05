//! Model selectors and their reasoning levels for a launch draft, before a child session exists.

use crate::{db::repo, host::AppCtx, models::SessionKind};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Context {
    pub parent_session_id: Option<String>,
    pub cwd: Option<String>,
    #[serde(default)]
    pub exec_path: Option<String>,
    #[serde(default)]
    pub inherit_args: bool,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Model {
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub effort_levels: Vec<String>,
    /// What the model is for, from the native catalogue; the launch menus show it as the conversation
    /// composer does. Empty for catalogues that only list identifiers.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub description: String,
    /// A 1M-context variant, listed after the others.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub large_context: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub models: Vec<Model>,
    /// Native levels offered before the user chooses a specific model.
    pub effort_levels: Vec<String>,
}

/// Which part of a launch choice the catalogue cannot accept.
#[derive(Debug, PartialEq, Eq)]
pub enum ChoiceError {
    Model,
    Effort,
}

/// Check a model and effort the way the shared launch fields offer them.
///
/// A model outside the catalogue is accepted, as it is when starting a session: the catalogue can lag
/// behind what the installed CLI supports, and the CLI rejects a name it does not know. Effort is held to
/// the listed levels whenever the catalogue can say which apply: the chosen model's levels, or the agent's
/// own levels when no model is chosen. Only for a model the catalogue does not know is effort left to a
/// format check. Empty strings mean "use the CLI's configuration".
pub fn check_choice(catalog: &Catalog, model: &str, effort: &str) -> Result<(), ChoiceError> {
    let (model, effort) = (model.trim(), effort.trim());
    if model.len() > 256 || model.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return Err(ChoiceError::Model);
    }
    if effort.is_empty() {
        return Ok(());
    }
    let listed = |levels: &[String]| levels.iter().any(|level| level == effort);
    let allowed = match catalog.models.iter().find(|m| !model.is_empty() && m.id == model) {
        Some(known) => listed(&known.effort_levels),
        None if model.is_empty() => listed(&catalog.effort_levels),
        None => {
            let mut chars = effort.chars();
            effort.len() <= 32
                && chars.next().is_some_and(|c| c.is_ascii_lowercase())
                && chars.all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_' || c == '-')
        }
    };
    if allowed { Ok(()) } else { Err(ChoiceError::Effort) }
}

pub fn list(app: &AppCtx, kind: SessionKind, context: &Context) -> Result<Catalog, String> {
    let (parent, root, settings) = {
        let conn = app.db().conn.lock().unwrap();
        let parent = context
            .parent_session_id
            .as_deref()
            .filter(|id| !id.is_empty())
            .map(|id| {
                repo::get_session(&conn, id)?
                    .ok_or_else(|| "The parent session no longer exists".to_string())
            })
            .transpose()?;
        let root = parent
            .as_ref()
            .map(|p| repo::get_project_root(&conn, &p.project_id))
            .transpose()?
            .flatten();
        let settings = repo::get_app_settings(&conn)?
            .remove("vlx-settings")
            .and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .unwrap_or_default();
        (parent, root, settings)
    };
    let same_agent = parent.as_ref().filter(|p| p.kind == kind);
    let exec_override = context
        .exec_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| same_agent.and_then(|p| p.agent_path.as_deref()));
    let bin = super::executable::resolve_cached(app, kind, exec_override)
        .unwrap_or_else(|| super::executable::command_name(kind).to_string());
    let cwd = context
        .cwd
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .or_else(|| parent.as_ref().and_then(|p| p.cwd.as_deref()))
        .or(root.as_deref());
    let args = if context.inherit_args {
        same_agent
            .and_then(|p| p.agent_args.as_deref())
            .filter(|s| !s.trim().is_empty())
            .or_else(|| settings["agentDefaults"][kind.as_str()]["args"].as_str())
    } else {
        None
    };
    let extra = super::inject::split_extra_args(Some(
        &super::session_settings::without_selection_args(kind, args),
    ));
    let value = match kind {
        SessionKind::Claude => serde_json::to_value(super::claude_models::list_for_bin(&bin)),
        SessionKind::Codex => {
            serde_json::to_value(super::codex_models::list_in_dir(&bin, &extra, cwd)?)
        }
        SessionKind::Opencode | SessionKind::Deepseek => {
            // A stable scope reuses the backend's reserved port. Serialize discovery so simultaneous
            // clients do not treat another lookup's listener as a port conflict.
            static LOOKUP: std::sync::Mutex<()> = std::sync::Mutex::new(());
            let _guard = LOOKUP.lock().unwrap();
            let scope = format!(
                "launch-{:x}",
                Sha256::digest(format!("{bin}\0{}", cwd.unwrap_or("")))
            );
            let provider = (kind == SessionKind::Deepseek).then_some(super::chat::deepseek_models::PROVIDER);
            let models = match super::opencode_models::list_provider(app, &scope, &bin, cwd, None, provider) {
                Ok(models) if !models.is_empty() => models,
                // A missing or unconfigured OpenCode cannot answer yet; show the two DeepSeek routes so
                // the dialog still names the conversation's model while the install card is shown.
                Ok(_) if kind == SessionKind::Deepseek => super::chat::deepseek_models::shipped(),
                Err(_) if kind == SessionKind::Deepseek => super::chat::deepseek_models::shipped(),
                Ok(models) => models,
                Err(error) => return Err(error),
            };
            serde_json::to_value(models)
        }
        SessionKind::Pi | SessionKind::Omp => {
            serde_json::to_value(super::pi_models::list_for_launch(kind, &bin, cwd, &extra)?)
        }
        SessionKind::Antigravity => {
            serde_json::to_value(super::antigravity_models::list(app, &bin)?)
        }
        SessionKind::Zcode => {
            let dir = crate::host::spawn_dir(cwd)
                .ok_or("ZCode needs a working directory to list its models")?;
            serde_json::to_value(super::zcode::list_models(&bin, &dir)?)
        }
        SessionKind::Droid => {
            // Droid lists its own models, display names included; a custom model's id alone says little.
            let text = super::model_catalog::run_list_command("droid", &bin)?;
            let models = super::model_catalog::parse_droid_help(&text)
                .into_iter()
                .map(|(id, label)| Model {
                    id,
                    label,
                    effort_levels: Vec::new(),
                    description: String::new(),
                    large_context: false,
                })
                .collect();
            return Ok(Catalog { models, effort_levels: Vec::new() });
        }
        _ => {
            let levels = super::launch_options::catalog()
                .into_iter()
                .find(|s| s.id == kind)
                .map(|s| {
                    s.effort_levels
                        .into_iter()
                        .map(str::to_owned)
                        .collect::<Vec<_>>()
                })
                .unwrap_or_default();
            let models = if kind == SessionKind::Kimi {
                super::model_catalog::list_models(app, kind.as_str())?
            } else {
                super::model_catalog::list_models_at(kind.as_str(), &bin)?
            };
            let models = models
                .into_iter()
                .map(|id| Model {
                    label: id.clone(),
                    id,
                    effort_levels: levels.clone(),
                    description: String::new(),
                    large_context: false,
                })
                .collect();
            return Ok(Catalog {
                models,
                effort_levels: levels,
            });
        }
    }
    .map_err(|e| format!("Failed to serialize launch models: {e}"))?;
    let models: Vec<Model> =
        serde_json::from_value(value).map_err(|e| format!("Invalid model catalogue: {e}"))?;
    let mut effort_levels = Vec::new();
    for model in &models {
        for level in &model.effort_levels {
            if !effort_levels.contains(level) {
                effort_levels.push(level.clone());
            }
        }
    }
    Ok(Catalog {
        models,
        effort_levels,
    })
}

#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;

    fn fixture() -> AppCtx {
        let dir = std::env::temp_dir().join(format!("vlx-launch-models-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(
            dir.clone(),
            db,
        )));
        let mut defaults = serde_json::Map::new();
        for kind in ["claude", "codex", "opencode", "deepseek", "pi", "omp"] {
            let path = dir.join(format!("{kind}.py"));
            std::fs::write(&path, include_str!("testdata/launch_catalog.py")).unwrap();
            std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o700)).unwrap();
            defaults.insert(kind.into(), serde_json::json!({"path":path,"args":"--model inherited --thinking high --fixture-config retained"}));
        }
        repo::set_app_settings(
            &app.db().conn.lock().unwrap(),
            &std::collections::HashMap::from([(
                "vlx-settings".into(),
                serde_json::json!({"agentDefaults":defaults}).to_string(),
            )]),
        )
        .unwrap();
        app
    }

    #[test]
    fn launch_catalogues_preserve_native_efforts_provider_selectors_and_directory() {
        let app = fixture();
        let dir = app.data_dir().unwrap();
        let context = Context {
            cwd: Some(dir.to_string_lossy().into()),
            ..Default::default()
        };
        let codex = list(&app, SessionKind::Codex, &context).unwrap();
        assert_eq!(codex.models[0].id, "gpt-5.6-sol");
        assert_eq!(
            codex.models[0].effort_levels,
            ["low", "medium", "high", "xhigh", "max", "ultra"]
        );
        assert_eq!(codex.models[1].effort_levels, ["low"]);
        let claude = list(&app, SessionKind::Claude, &context).unwrap();
        assert!(claude.models.iter().any(|m| !m.effort_levels.is_empty()));
        for kind in [SessionKind::Pi, SessionKind::Omp] {
            let result = list(&app, kind, &context).unwrap();
            assert_eq!(
                result
                    .models
                    .iter()
                    .map(|m| m.id.as_str())
                    .collect::<Vec<_>>(),
                ["provider-a/shared", "provider-b/shared"]
            );
            assert!(result.models[0].effort_levels.contains(
                &if kind == SessionKind::Pi {
                    "xhigh"
                } else {
                    "max"
                }
                .to_string()
            ));
            assert_eq!(result.models[1].effort_levels, ["off"]);
            let inherited = Context {
                inherit_args: true,
                cwd: context.cwd.clone(),
                ..Default::default()
            };
            list(&app, kind, &inherited).unwrap();
        }
        for _ in 0..2 {
            let opencode = list(&app, SessionKind::Opencode, &context).unwrap();
            assert_eq!(opencode.models.len(), 4);
            assert_eq!(opencode.models[0].id, "fixture/deep");
            assert_eq!(opencode.models[0].effort_levels, ["low", "high", "custom"]);
            assert!(opencode.models[1].effort_levels.is_empty());
        }
        // DeepSeek uses OpenCode's catalogue but keeps only the official provider.
        let deepseek = list(&app, SessionKind::Deepseek, &context).unwrap();
        assert_eq!(deepseek.models.len(), 2);
        assert_eq!(deepseek.models[0].id, "deepseek/deepseek-flash");
        assert_eq!(deepseek.models[0].label, "DeepSeek V4.1 Flash");
        assert_eq!(deepseek.models[0].effort_levels, ["low", "high", "max"]);
        assert_eq!(deepseek.models[1].id, "deepseek/deepseek-v4-pro");
        assert_eq!(deepseek.models[1].label, "DeepSeek V4 Pro");
        let calls: Vec<Value> = std::fs::read_to_string(dir.join("calls.jsonl"))
            .unwrap()
            .lines()
            .map(|line| serde_json::from_str(line).unwrap())
            .collect();
        let codex_call = calls.iter().find(|row| row["kind"] == "codex").unwrap();
        assert_eq!(
            std::path::Path::new(codex_call["cwd"].as_str().unwrap())
                .canonicalize()
                .unwrap(),
            dir.canonicalize().unwrap()
        );
        for kind in ["pi", "omp"] {
            let rows: Vec<_> = calls.iter().filter(|row| row["kind"] == kind).collect();
            assert_eq!(rows.len(), 2);
            assert!(rows
                .iter()
                .all(|row| std::path::Path::new(row["cwd"].as_str().unwrap())
                    .canonicalize()
                    .unwrap()
                    == dir.canonicalize().unwrap()));
            assert!(!rows[0]["args"].to_string().contains("fixture-config"));
            assert!(rows[1]["args"].to_string().contains("fixture-config"));
            assert!(!rows[1]["args"].to_string().contains("inherited"));
        }
        let ports: Vec<_> = calls
            .iter()
            .filter(|row| row["kind"] == "opencode")
            .map(|row| {
                let args = row["args"].as_array().unwrap();
                args[args.iter().position(|arg| arg == "--port").unwrap() + 1]
                    .as_str()
                    .unwrap()
                    .parse::<u16>()
                    .unwrap()
            })
            .collect();
        assert_eq!(ports.len(), 2);
        assert_eq!(ports[0], ports[1]);
        assert!((10000..=49151).contains(&ports[0]));
        drop(app);
        std::fs::remove_dir_all(dir).unwrap();
    }
}

#[cfg(test)]
mod choice_tests {
    use super::*;

    #[test]
    fn choice_accepts_uncatalogued_models_and_checks_effort_against_the_catalogue() {
        let catalog = Catalog {
            models: vec![Model { id: "listed".into(), label: "Listed".into(), effort_levels: vec!["low".into(), "high".into()], description: String::new(), large_context: false }],
            effort_levels: vec!["low".into(), "medium".into()],
        };
        assert_eq!(check_choice(&catalog, "", ""), Ok(()));
        assert_eq!(check_choice(&catalog, "listed", "high"), Ok(()));
        assert_eq!(check_choice(&catalog, "listed", "max"), Err(ChoiceError::Effort));
        // The catalogue can lag behind the CLI, so a model it does not list is still accepted.
        assert_eq!(check_choice(&catalog, "newer-model", ""), Ok(()));
        assert_eq!(check_choice(&catalog, "newer-model", "xhigh"), Ok(()));
        assert_eq!(check_choice(&catalog, "newer-model", "High Effort"), Err(ChoiceError::Effort));
        // Without a model, effort is held to the levels the agent offers before one is chosen.
        assert_eq!(check_choice(&catalog, "", "medium"), Ok(()));
        assert_eq!(check_choice(&catalog, "", "high"), Err(ChoiceError::Effort));
        assert_eq!(check_choice(&catalog, "two words", ""), Err(ChoiceError::Model));
        assert_eq!(check_choice(&catalog, "bad\nmodel", ""), Err(ChoiceError::Model));
    }
}
