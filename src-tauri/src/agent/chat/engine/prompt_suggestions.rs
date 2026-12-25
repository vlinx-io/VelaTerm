//! Native predictions are ephemeral composer state, never conversation rows.
use super::*;
use std::sync::OnceLock;

#[derive(Default)]
pub(super) struct Suggestion {
    eligible: bool,
    pub(super) text: Option<String>,
}

impl Suggestion {
    pub(super) fn after_turn(eligible: bool) -> Self {
        Self { eligible, ..Self::default() }
    }

    fn accept(&mut self, text: &str) -> bool {
        if !self.eligible {
            return false;
        }
        self.eligible = false;
        self.text = Some(text.trim())
            .filter(|s| !s.is_empty() && !s.starts_with(['!', '/']))
            .map(str::to_owned);
        self.text.is_some()
    }
}

pub(super) fn enabled(app: &AppCtx) -> bool {
    let conn = app.db().conn.lock().unwrap();
    crate::db::repo::get_app_settings(&conn).ok()
        .and_then(|settings| settings.get("vlx-settings").cloned())
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
        .and_then(|settings| settings["chatPromptSuggestions"].as_bool())
        .unwrap_or(true)
}

/// Older Claude installations may not recognize the flag. Cache the bounded capability probe by
/// executable and version rather than passing an unknown option to a working conversation.
pub(super) fn claude_supports(bin: &str) -> bool {
    static CACHE: OnceLock<Mutex<HashMap<(String, String), bool>>> = OnceLock::new();
    let Some(version) = crate::agent::version::installed(bin) else { return false };
    let key = (bin.to_owned(), version);
    let cache = CACHE.get_or_init(Default::default);
    if let Some(value) = cache.lock().unwrap().get(&key).copied() { return value; }
    let supported = matches!(
        crate::agent::health::run_probe(bin, "--help", Duration::from_secs(3)),
        crate::agent::health::Outcome::Exited { success: true, stdout }
            if stdout.contains("--prompt-suggestions")
    );
    let mut cache = cache.lock().unwrap();
    if cache.len() >= 128 { cache.clear(); }
    cache.insert(key, supported);
    supported
}

pub(super) fn receive(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, text: &str) {
    if !enabled(app) { return; }
    let mut turn = proc.turn.lock().unwrap();
    if turn.running || !turn.waiting.is_empty() || !turn.suggestion.accept(text) { return; }
    emit(app, session_id, json!({"type":"promptSuggestion","text":turn.suggestion.text}));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_expected_idle_turn_can_offer_a_prediction() {
        let mut suggestion = Suggestion::after_turn(true);
        assert!(suggestion.accept(" Continue. "));
        assert_eq!(suggestion.text.as_deref(), Some("Continue."));
        assert!(!suggestion.accept("Duplicate"));
        assert!(!Suggestion::default().accept("Stale"));
    }

    #[test]
    fn predictions_cannot_invoke_local_commands() {
        for text in ["", "   ", "!echo hello", "/clear"] {
            assert!(!Suggestion::after_turn(true).accept(text));
        }
    }
}
