//! Claude Code keeps its account-specific picker separately from the public context-window
//! catalogue. Use it only to fill gaps before a live session can report its own choices.
use super::ClaudeModel;
use serde_json::Value;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

fn read(path: &Path) -> Option<Value> {
    use std::io::Read;
    let file = std::fs::File::open(path).ok()?;
    let metadata = file.metadata().ok()?;
    const LIMIT: u64 = 4 * 1024 * 1024;
    if !metadata.is_file() || metadata.len() > LIMIT {
        return None;
    }
    let mut bytes = Vec::new();
    file.take(LIMIT + 1).read_to_end(&mut bytes).ok()?;
    serde_json::from_slice(&bytes).ok()
}

pub(super) fn cached() -> Option<Vec<ClaudeModel>> {
    let home = super::config_dir()?;
    let profile = if std::env::var_os("CLAUDE_CONFIG_DIR").is_some() {
        home.join(".claude.json")
    } else {
        crate::host::home_dir()?.join(".claude.json")
    };
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .ok()?
        .as_millis() as u64;
    load(&profile, &home.join("cache/model-catalog"), now)
}

fn load(profile: &Path, dir: &Path, now: u64) -> Option<Vec<ClaudeModel>> {
    let account = read(profile)?;
    let org = account
        .pointer("/oauthAccount/organizationUuid")?
        .as_str()?;
    if org.is_empty() {
        return None;
    }
    // Never guess between profiles, including two account caches for the same organization.
    let mut files = std::fs::read_dir(dir).ok()?.flatten().filter(|entry| {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        name.strip_prefix(org)
            .is_some_and(|s| s.starts_with('-') && s.ends_with("-cc.json"))
    });
    let path = files.next()?.path();
    if files.next().is_some() {
        return None;
    }
    let doc = read(&path)?;
    if doc["staleAt"].as_u64()? <= now || doc["catalog"]["surface"] != "cc" {
        return None;
    }
    let rows = doc.pointer("/catalog/config/models")?.as_array()?;
    Some(rows.iter().filter_map(model).collect())
}

fn model(row: &Value) -> Option<ClaudeModel> {
    let id = row["id"].as_str()?;
    if !matches!(row["section"].as_str()?, "main" | "overflow")
        || row.get("disabled").is_some_and(|v| v != false)
        || !id.starts_with("claude-")
        || id.len() > 200
        || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
    {
        return None;
    }
    let runtime = &row["runtime"];
    Some(ClaudeModel {
        id: id.into(),
        label: row["name"]
            .as_str()
            .filter(|s| !s.trim().is_empty())?
            .into(),
        description: row["description"].as_str().unwrap_or_default().into(),
        effort_levels: runtime["effort_levels"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(|v| v.as_str().map(String::from))
            .collect(),
        context_window: runtime["max_input_tokens"].as_u64().filter(|&n| n > 0),
        curated: false,
        large_context: false,
        supports_fast_mode: false,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;

    #[test]
    fn only_a_fresh_unambiguous_picker_for_the_active_organization_counts() {
        let dir = std::env::temp_dir().join(format!("vlx-picker-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&dir).unwrap();
        let profile = dir.join("profile.json");
        fs::write(&profile, br#"{"oauthAccount":{"organizationUuid":"org"}}"#).unwrap();
        let data = json!({"staleAt": 100, "catalog":{"surface":"cc", "config":{"models":[
            {"id":"claude-future","name":"Future","section":"main",
             "runtime":{"effort_levels":["high"],"max_input_tokens":1000000}},
            {"id":"claude-blocked","name":"Blocked","section":"main","disabled":true},
            {"id":"claude-old","name":"Old","section":"deprecated"},
            {"id":"--bad","name":"Invalid","section":"main"}
        ]}}})
        .to_string();
        fs::write(dir.join("other-123-cc.json"), &data).unwrap();
        fs::write(dir.join("org-123-ccd.json"), &data).unwrap();
        assert!(load(&profile, &dir, 99).is_none());
        let path = dir.join("org-123-cc.json");
        fs::write(&path, "broken").unwrap();
        assert!(load(&profile, &dir, 99).is_none());
        fs::write(&path, &data).unwrap();
        assert!(load(&profile, &dir, 100).is_none());
        let rows = load(&profile, &dir, 99).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].id, "claude-future");
        assert_eq!(rows[0].effort_levels, ["high"]);
        assert_eq!(rows[0].context_window, Some(1_000_000));
        fs::write(dir.join("org-456-cc.json"), &data).unwrap();
        assert!(load(&profile, &dir, 99).is_none());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    #[ignore = "requires a fresh local Claude Code picker"]
    fn real_picker_smoke() {
        let rows = cached().expect("local Claude picker");
        let models = super::super::list_for_bin("claude");
        for row in rows {
            eprintln!("{}: {}", row.id, row.label);
            assert!(models
                .iter()
                .any(|m| super::super::same_model(&m.id, &row.id)));
        }
    }
}
