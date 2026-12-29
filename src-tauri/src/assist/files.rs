//! File manager and document tabs. Changes to files open the file manager's own dialogs, which run
//! the operation only after the user submits them there.

use std::path::Path;
use serde_json::{json, Value};
use super::{one_of, path, text, AppCtx, CallOrigin, Check, Domain, Result};

pub(super) const DOMAIN: Domain = Domain {
    id: "files",
    guide: GUIDE,
    context,
    check: Check::Each(validate),
    backend: &[],
    run,
};

const GUIDE: &str = "The file manager and document tabs. Paths are absolute or start with ~/.
Actions:
- {\"kind\":\"openFolder\",\"path\":\"...\"}
- {\"kind\":\"openFile\",\"path\":\"...\"} opens a file in a document tab.
- {\"kind\":\"search\",\"path\":\"folder to search in\",\"query\":\"...\",\"scope\":\"names|contents\"}
- {\"kind\":\"newFile\",\"parent\":\"folder\"} and {\"kind\":\"newFolder\",\"parent\":\"folder\"} open the name form.
- {\"kind\":\"rename\",\"path\":\"...\"} opens the rename form.
- {\"kind\":\"trash\",\"paths\":[\"...\"]} asks to move the items to the trash; all paths must share one folder.
- {\"kind\":\"reveal\",\"path\":\"...\"} shows the item in the system file manager.";

const SCOPES: &[&str] = &["names", "contents"];
const MAX_SELECTION: usize = 100;

fn explorer_enabled(app: &AppCtx) -> bool {
    app.plugins().list().iter().any(|p| p.id == "explorer" && p.enabled)
}

fn context(app: &AppCtx, _origin: CallOrigin) -> Result<Value> {
    Ok(json!({
        "available": explorer_enabled(app),
        "home": crate::host::home_dir().map(|p| p.to_string_lossy().into_owned()),
    }))
}

fn parent(path: &str) -> String {
    Path::new(path).parent().map(|p| p.to_string_lossy().into_owned()).unwrap_or_else(|| path.to_string())
}

fn validate(app: &AppCtx, raw: &Value, _context: &Value, origin: CallOrigin) -> std::result::Result<Value, &'static str> {
    let existing = |key: &str| -> std::result::Result<String, &'static str> {
        let p = path(app, &raw[key], origin)?.ok_or("invalidPath")?;
        if Path::new(&p).exists() { Ok(p) } else { Err("notFound") }
    };
    let folder = |key: &str| existing(key).and_then(|p| if Path::new(&p).is_dir() { Ok(p) } else { Err("notFolder") });
    let require_explorer = || -> std::result::Result<(), &'static str> {
        if explorer_enabled(app) { Ok(()) } else { Err("pluginDisabled") }
    };
    match raw["kind"].as_str().unwrap_or_default() {
        "openFolder" => { require_explorer()?; Ok(json!({"path": folder("path")?})) }
        "openFile" => {
            let file = existing("path")?;
            if Path::new(&file).is_dir() { return Err("notFile"); }
            Ok(json!({"path": file, "folder": parent(&file)}))
        }
        "search" => { require_explorer()?; Ok(json!({"path": folder("path")?, "query": text(&raw["query"], 500)?.ok_or("invalid")?, "scope": one_of(&raw["scope"], SCOPES, Some("names"))?})) }
        "newFile" | "newFolder" => { require_explorer()?; Ok(json!({"path": folder("parent")?})) }
        "rename" => { require_explorer()?; let p = existing("path")?; Ok(json!({"path": p, "folder": parent(&p)})) }
        "reveal" => { let p = existing("path")?; Ok(json!({"path": p, "folder": parent(&p)})) }
        "trash" => {
            require_explorer()?;
            let items = raw["paths"].as_array().filter(|p| !p.is_empty() && p.len() <= MAX_SELECTION).ok_or("invalid")?;
            let mut paths = Vec::new();
            for item in items {
                let p = path(app, item, origin)?.ok_or("invalidPath")?;
                if !Path::new(&p).exists() { return Err("notFound"); }
                paths.push(p);
            }
            let folder = parent(&paths[0]);
            if paths.iter().any(|p| parent(p) != folder) { return Err("invalid"); }
            Ok(json!({"paths": paths, "folder": folder}))
        }
        _ => Err("unsupported"),
    }
}

fn run(_app: &AppCtx, _action: &Value, _args: &Value, _origin: CallOrigin) -> Result<Value> { Err("File actions run in the file manager".into()) }

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn gates_explorer_actions_when_plugin_is_unavailable_while_keeping_open_file_and_reveal() {
        let dir = std::env::temp_dir().join(format!("vlx-assist-files-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(dir.join("folder")).unwrap();
        let file = dir.join("folder/note.txt");
        std::fs::write(&file, "hi").unwrap();
        let db = crate::db::Db::open(&dir.join("test.db")).unwrap();
        let app = AppCtx::Headless(std::sync::Arc::new(crate::host::HeadlessHost::new(dir.clone(), db)));
        let ctx = context(&app, CallOrigin::Local).unwrap();
        assert_eq!(ctx["available"], false);
        assert_eq!(
            validate(&app, &json!({"kind": "openFolder", "path": dir.join("folder")}), &ctx, CallOrigin::Local),
            Err("pluginDisabled"),
        );
        assert!(validate(&app, &json!({"kind": "openFile", "path": &file}), &ctx, CallOrigin::Local).is_ok());
        assert!(validate(&app, &json!({"kind": "reveal", "path": &file}), &ctx, CallOrigin::Local).is_ok());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
