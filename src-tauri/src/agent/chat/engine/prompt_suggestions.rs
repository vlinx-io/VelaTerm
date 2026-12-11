//! Native predictions are ephemeral composer state, never conversation rows.
use super::*;
use std::sync::OnceLock;

#[derive(Default)]
pub(super) struct Suggestion {
    eligible: bool,
    source: Option<String>,
    pub(super) text: Option<String>,
}

impl Suggestion {
    pub(super) fn after_turn(eligible: bool) -> Self {
        Self { eligible, ..Self::default() }
    }

    fn accept(&mut self, source: Option<&str>, text: Option<&str>) -> bool {
        if !self.eligible || self.source.as_deref() != source {
            return false;
        }
        self.eligible = false;
        self.text = text.map(str::trim)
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

pub(super) fn request_codex(app: &AppCtx, proc: &Arc<ChatProcess>, source: &str) {
    if !enabled(app) || !proc.alive.load(Ordering::Relaxed) { return; }
    let Some(thread) = proc.agent_session_id.lock().unwrap().clone() else { return };
    let mut turn = proc.turn.lock().unwrap();
    if turn.prediction_unsupported || turn.running || !turn.waiting.is_empty() || !turn.suggestion.eligible { return; }
    turn.suggestion.source = Some(source.to_owned());
    let id = proc.request_id("prompt_prediction");
    let request = codex_protocol::request(&id, "thread/prediction/request",
        json!({"threadId":thread,"sourceTurnId":source}));
    if proc.write(&request).is_err() {
        proc.pending.lock().unwrap().remove(&id);
        turn.suggestion = Suggestion::default();
    }
}

pub(super) fn receive(app: &AppCtx, session_id: &str, proc: &Arc<ChatProcess>, source: Option<&str>, text: Option<&str>) {
    if !enabled(app) { return; }
    let mut turn = proc.turn.lock().unwrap();
    if turn.running || !turn.waiting.is_empty() || !turn.suggestion.accept(source, text) { return; }
    emit(app, session_id, json!({"type":"promptSuggestion","text":turn.suggestion.text}));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_expected_idle_turn_can_offer_a_prediction() {
        let mut suggestion = Suggestion::after_turn(true);
        suggestion.source = Some("new".into());
        assert!(!suggestion.accept(Some("old"), Some("Old")));
        assert!(suggestion.accept(Some("new"), Some(" Continue. ")));
        assert_eq!(suggestion.text.as_deref(), Some("Continue."));
        assert!(!suggestion.accept(Some("new"), Some("Duplicate")));
        assert!(!Suggestion::default().accept(None, Some("Stale")));
    }

    #[test]
    fn predictions_cannot_invoke_local_commands() {
        for text in ["", "   ", "!echo hello", "/clear"] {
            assert!(!Suggestion::after_turn(true).accept(None, Some(text)));
        }
    }
}
