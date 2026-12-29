//! Git workbench. Every action opens the workbench's own view or dialog, which performs the operation
//! only after the user submits it there, with the workbench's usual previews and checks.

use std::path::Path;
use serde_json::{json, Value};
use super::{call, one_of, path, text, AppCtx, CallOrigin, Check, Domain, Result};

pub(super) const DOMAIN: Domain = Domain {
    id: "git",
    guide: GUIDE,
    context,
    check: Check::Each(validate),
    backend: &[],
    run,
};

const GUIDE: &str = "Git repositories in the built-in Git workbench. \"path\" is the repository folder: one of the listed repositories, or another absolute path the user names.
Actions (each opens the workbench, where the user reviews and submits the operation):
- {\"kind\":\"openRepository\",\"path\":\"...\",\"view\":\"commit|log|stash|worktrees|operations|settings\",\"query\":\"text to search the history for\",\"ref\":\"branch or commit for the history\"}
- {\"kind\":\"fileHistory\",\"path\":\"...\",\"file\":\"path relative to the repository\"}
- {\"kind\":\"commit\",\"path\":\"...\"} opens the changes and commit message box.
- {\"kind\":\"checkout\",\"path\":\"...\",\"branch\":\"...\"}
- {\"kind\":\"createBranch\",\"path\":\"...\",\"from\":\"branch, tag or commit; default HEAD\"}
- {\"kind\":\"merge\",\"path\":\"...\",\"branch\":\"branch to merge\",\"into\":\"target branch, default current\"}
- {\"kind\":\"pull\",\"path\":\"...\",\"mode\":\"ff-only|rebase|merge\"}
- {\"kind\":\"push\",\"path\":\"...\"}
- {\"kind\":\"stash\",\"path\":\"...\"}";

const VIEWS: &[&str] = &["commit", "log", "stash", "worktrees", "operations", "settings"];
const PULL_MODES: &[&str] = &["ff-only", "rebase", "merge"];

/// Branch name from HEAD, following a worktree's `gitdir:` pointer; `None` for a detached HEAD.
fn branch(root: &Path) -> Option<String> {
    let dot = root.join(".git");
    let dir = if dot.is_file() {
        let pointer = std::fs::read_to_string(&dot).ok()?;
        let target = pointer.trim().strip_prefix("gitdir:")?.trim().to_string();
        let target = Path::new(&target);
        if target.is_absolute() { target.to_path_buf() } else { root.join(target) }
    } else { dot };
    let head = std::fs::read_to_string(dir.join("HEAD")).ok()?;
    head.trim().strip_prefix("ref: refs/heads/").map(str::to_string)
}

fn rebased_enabled(app: &AppCtx) -> bool {
    app.plugins().list().iter().any(|p| p.id == "rebased" && p.enabled)
}

fn context(app: &AppCtx, origin: CallOrigin) -> Result<Value> {
    if !rebased_enabled(app) {
        return Ok(json!({"available": false, "repositories": []}));
    }
    let tree = call(app, "list_tree", json!({}), origin)?;
    let repositories = tree["projects"].as_array().into_iter().flatten().filter_map(|p| {
        let root = p["rootPath"].as_str().filter(|r| !r.is_empty())?;
        Path::new(root).join(".git").exists().then(|| json!({"path": root, "project": p["name"], "branch": branch(Path::new(root))}))
    }).collect::<Vec<_>>();
    Ok(json!({"available": true, "repositories": repositories}))
}

fn validate(app: &AppCtx, raw: &Value, _context: &Value, origin: CallOrigin) -> std::result::Result<Value, &'static str> {
    if !rebased_enabled(app) { return Err("pluginDisabled"); }
    let repo = path(app, &raw["path"], origin)?.ok_or("invalidPath")?;
    if !Path::new(&repo).join(".git").exists() { return Err("notRepository"); }
    let reference = |key: &str| text(&raw[key], 255);
    let mut action = json!({"path": repo});
    match raw["kind"].as_str().unwrap_or_default() {
        "openRepository" => {
            action["view"] = json!(one_of(&raw["view"], VIEWS, Some("commit"))?);
            action["query"] = json!(text(&raw["query"], 500)?); action["ref"] = json!(reference("ref")?);
        }
        "fileHistory" => {
            let file = text(&raw["file"], 2000)?.ok_or("invalid")?;
            if Path::new(&file).is_absolute() || file.split(['/', '\\']).any(|part| part == "..") { return Err("invalidPath"); }
            action["file"] = json!(file);
        }
        "commit" | "push" | "stash" => {}
        "checkout" => action["branch"] = json!(reference("branch")?.ok_or("invalid")?),
        "createBranch" => action["from"] = json!(reference("from")?.unwrap_or_else(|| "HEAD".into())),
        "merge" => { action["branch"] = json!(reference("branch")?.ok_or("invalid")?); action["into"] = json!(reference("into")?); }
        "pull" => action["mode"] = json!(one_of(&raw["mode"], PULL_MODES, Some("ff-only"))?),
        _ => return Err("unsupported"),
    }
    Ok(action)
}

fn run(_app: &AppCtx, _action: &Value, _args: &Value, _origin: CallOrigin) -> Result<Value> { Err("Git actions run in the workbench".into()) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_git_actions_when_rebased_plugin_is_unavailable() {
        let dir = std::env::temp_dir().join(format!("vlx-assist-git-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join("repo/.git")).unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(dir.clone(), db)));
        let ctx = context(&app, CallOrigin::Local).unwrap();
        assert_eq!(ctx["available"], false);
        assert_eq!(ctx["repositories"], json!([]));
        let res = validate(
            &app,
            &json!({"kind": "commit", "path": dir.join("repo")}),
            &ctx,
            CallOrigin::Local,
        );
        assert_eq!(res, Err("pluginDisabled"));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
