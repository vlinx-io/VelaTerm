//! What a Droid conversation has used, read from the session file Droid keeps next to its transcript.
//!
//! Every Droid session writes `~/.factory/sessions/<folder>/<session id>.settings.json`, which holds the running
//! token and credit totals for that conversation. The terminal view and the conversation view both produce it, so
//! one local read serves both: no process is started, nothing goes over the network, and no account credential is
//! involved.
//!
//! Credits are Factory's own unit ("Factory Standard Credits"). Factory publishes no conversion to dollars, so none
//! is made here. A conversation on a custom (bring-your-own-key) model records `0` credits while its tokens are
//! still counted, which is why both figures are reported.

use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::Value;

/// One conversation's totals. `inclusive` figures count the Task subagents the conversation started.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DroidUsage {
    pub credits: u64,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub cache_read_tokens: u64,
    pub cache_write_tokens: u64,
    pub thinking_tokens: u64,
}

impl DroidUsage {
    /// Every token the conversation sent or received, cache reads and writes included. Thinking tokens are part of
    /// the output count, so they are not added again.
    pub fn total_tokens(&self) -> u64 {
        self.input_tokens + self.output_tokens + self.cache_read_tokens + self.cache_write_tokens
    }
}

fn count(object: &Value, key: &str) -> u64 {
    object.get(key).and_then(Value::as_f64).filter(|n| n.is_finite() && *n >= 0.0).map_or(0, |n| n.round() as u64)
}

fn usage_of(object: &Value) -> DroidUsage {
    DroidUsage {
        credits: count(object, "factoryCredits"),
        input_tokens: count(object, "inputTokens"),
        output_tokens: count(object, "outputTokens"),
        cache_read_tokens: count(object, "cacheReadTokens"),
        cache_write_tokens: count(object, "cacheCreationTokens"),
        thinking_tokens: count(object, "thinkingTokens"),
    }
}

/// Parse a session settings document. The inclusive totals (subagents counted) are preferred; a file from a Droid
/// that predates them falls back to the conversation's own totals. `None` when neither is present.
pub fn parse(text: &str) -> Option<DroidUsage> {
    let doc: Value = serde_json::from_str(text).ok()?;
    let totals = doc
        .get("inclusiveTokenUsage")
        .filter(|v| v.is_object())
        .or_else(|| doc.get("tokenUsage").filter(|v| v.is_object()))?;
    Some(usage_of(totals))
}

/// Droid's sessions root: `~/.factory/sessions`.
fn sessions_root() -> Option<PathBuf> {
    crate::host::home_dir().map(|home| home.join(".factory").join("sessions"))
}

/// A session id as Droid writes it: letters, digits and dashes, so it can name a file without leaving its folder.
fn is_session_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 80 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// The settings file for `id` in whichever project folder holds it.
fn find_in(root: &Path, id: &str) -> Option<PathBuf> {
    if !is_session_id(id) {
        return None;
    }
    std::fs::read_dir(root)
        .ok()?
        .flatten()
        .map(|folder| folder.path().join(format!("{id}.settings.json")))
        .find(|path| path.is_file())
}

fn read_in(root: &Path, id: &str) -> Option<DroidUsage> {
    parse(&std::fs::read_to_string(find_in(root, id)?).ok()?)
}

/// The usage of the Droid conversation `id`, or `None` while Droid has not written its session file yet.
pub fn read(id: &str) -> Option<DroidUsage> {
    read_in(&sessions_root()?, id)
}

/// The model recorded in the Droid session settings file for `id`, if present.
pub fn session_model(id: &str) -> Option<String> {
    session_model_in(&sessions_root()?, id)
}

fn session_model_in(root: &Path, id: &str) -> Option<String> {
    let doc: Value = serde_json::from_str(&std::fs::read_to_string(find_in(root, id)?).ok()?).ok()?;
    doc.get("model")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|m| !m.is_empty())
        .map(str::to_string)
}

#[cfg(test)]
mod tests {
    use super::*;

    // Shape and field names captured from Droid 1.24.0 (values from a Factory-billed Opus 5.5 conversation).
    const SESSION: &str = r#"{
        "model": "claude-opus-5-5",
        "tokenUsage": {"inputTokens": 524, "outputTokens": 110, "cacheCreationTokens": 26667,
                       "cacheReadTokens": 16454, "thinkingTokens": 0, "factoryCredits": 75458},
        "inclusiveTokenUsage": {"inputTokens": 600, "outputTokens": 130, "cacheCreationTokens": 27000,
                       "cacheReadTokens": 17000, "thinkingTokens": 12, "factoryCredits": 80000},
        "lastCallTokenUsage": {"inputTokens": 5210, "outputTokens": 4, "cacheReadTokens": 16454}
    }"#;

    #[test]
    fn inclusive_totals_win_so_subagent_spend_is_counted() {
        let usage = parse(SESSION).unwrap();
        assert_eq!(usage.credits, 80_000);
        assert_eq!(usage.total_tokens(), 600 + 130 + 27_000 + 17_000);
        assert_eq!(usage.thinking_tokens, 12);
    }

    #[test]
    fn an_older_file_falls_back_to_the_conversations_own_totals() {
        let usage = parse(r#"{"tokenUsage":{"inputTokens":9642,"outputTokens":3,"cacheReadTokens":128,"factoryCredits":0}}"#).unwrap();
        assert_eq!((usage.credits, usage.input_tokens, usage.cache_write_tokens), (0, 9_642, 0));
        assert_eq!(usage.total_tokens(), 9_773);
    }

    #[test]
    fn missing_or_malformed_totals_are_no_usage_rather_than_zeros() {
        assert!(parse("{}").is_none());
        assert!(parse("not json").is_none());
        assert!(parse(r#"{"tokenUsage":"nope"}"#).is_none());
        // Negative or non-numeric counters never become huge numbers.
        let usage = parse(r#"{"tokenUsage":{"inputTokens":-5,"outputTokens":"x","factoryCredits":1.6}}"#).unwrap();
        assert_eq!((usage.input_tokens, usage.output_tokens, usage.credits), (0, 0, 2));
    }

    #[test]
    fn the_file_is_found_by_session_id_in_any_project_folder() {
        let root = std::env::temp_dir().join(format!("vlx-droid-usage-{}", uuid::Uuid::new_v4()));
        let folder = root.join("-some-project");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::create_dir_all(root.join("-other-project")).unwrap();
        std::fs::write(folder.join("abc-123.settings.json"), SESSION).unwrap();
        assert_eq!(read_in(&root, "abc-123").unwrap().credits, 80_000);
        assert_eq!(session_model_in(&root, "abc-123").as_deref(), Some("claude-opus-5-5"));
        assert!(read_in(&root, "missing").is_none());
        assert!(session_model_in(&root, "missing").is_none());
        // An id that tries to leave the folder is never looked up.
        assert!(read_in(&root, "../abc-123").is_none());
        assert!(read_in(&root, "a/b").is_none());
        assert!(read_in(&root, "").is_none());
        let _ = std::fs::remove_dir_all(&root);
    }
}
