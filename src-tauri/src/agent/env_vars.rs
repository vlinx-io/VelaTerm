//! User-defined environment variables per agent kind and per session (#82).
//!
//! Enables routing individual sessions through local AI gateways (OmniRoute, LiteLLM, corporate
//! proxies) without modifying the global shell profile:
//! - Kind defaults live in `app_settings["vlx-settings"]` under `agentDefaults.<kind>.env`.
//! - Per-session overrides live in `sessions.env_json` (JSON object `{ "KEY": "VALUE" }`).
//!
//! Empty values (`""`) explicitly unset (`env_remove`) an inherited shell variable such as
//! `OPENAI_API_KEY`. A protected deny list prevents user values from overriding critical host/runtime
//! variables (`VLX_*`, `PATH`, `TERM`, `HOME`, `LD_*`, `DYLD_*`, etc.).
//!
//! Applied identically to BOTH PTY launches (`pty/manager.rs`) and chat-engine launches
//! (`agent/chat/engine.rs`), covering all agents including first-class ACP agents like Antigravity.

use serde_json::Value;
use std::collections::BTreeMap;

use crate::host::AppCtx;
use crate::models::SessionKind;

/// Placeholder returned to remote clients for non-empty env values so secrets never cross the wire.
pub const MASKED_SENTINEL: &str = "••••••••";

/// Protected variable names that user env maps may neither set nor unset.
const PROTECTED_EXACT: &[&str] = &[
    "PATH",
    "TERM",
    "HOME",
    "USER",
    "USERNAME",
    "SHELL",
    "LANG",
    "LC_ALL",
    "LD_PRELOAD",
    "LD_LIBRARY_PATH",
    "TMPDIR",
    "TEMP",
    "TMP",
    "COMSPEC",
    "SYSTEMROOT",
];

/// Whether `key` is reserved for VelaTerm or the OS runtime and must not be user-overridden.
pub fn is_protected_key(key: &str) -> bool {
    let upper = key.trim().to_ascii_uppercase();
    if upper.starts_with("VLX_") || upper.starts_with("DYLD_") {
        return true;
    }
    PROTECTED_EXACT.iter().any(|&p| p == upper)
}

/// Validate a POSIX-style environment variable identifier (`[A-Za-z_][A-Za-z0-9_]*`).
pub fn is_valid_key(key: &str) -> bool {
    let mut chars = key.chars();
    let Some(first) = chars.next() else { return false };
    if !(first.is_ascii_alphabetic() || first == '_') {
        return false;
    }
    chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// Parse and strictly validate a JSON object string into a sorted env map.
pub fn parse_env_map(raw: &str) -> Result<BTreeMap<String, String>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(BTreeMap::new());
    }
    let val: Value =
        serde_json::from_str(trimmed).map_err(|_| "Environment variables must be a JSON object".to_string())?;
    parse_env_value(&val)
}

/// Parse and strictly validate a JSON `Value` object into a sorted env map.
pub fn parse_env_value(val: &Value) -> Result<BTreeMap<String, String>, String> {
    let obj = val
        .as_object()
        .ok_or_else(|| "Environment variables must be a JSON object".to_string())?;
    let mut out = BTreeMap::new();
    for (raw_k, raw_v) in obj {
        let k = raw_k.trim();
        if !is_valid_key(k) {
            return Err(format!("Invalid environment variable name: {k}"));
        }
        if is_protected_key(k) {
            return Err(format!("Protected environment variable cannot be overridden: {k}"));
        }
        let v = raw_v
            .as_str()
            .ok_or_else(|| format!("Environment variable value for {k} must be a string"))?;
        if v.contains('\0') || v.contains('\n') || v.contains('\r') {
            return Err(format!("Environment variable value for {k} cannot contain newlines or NUL"));
        }
        out.insert(k.to_string(), v.to_string());
    }
    Ok(out)
}

/// Lenient parser used when reading persisted settings at spawn time: skips invalid/protected entries.
fn parse_env_value_lenient(val: &Value) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    let Some(obj) = val.as_object() else { return out };
    for (raw_k, raw_v) in obj {
        let k = raw_k.trim();
        if !is_valid_key(k) || is_protected_key(k) {
            continue;
        }
        let Some(v) = raw_v.as_str() else { continue };
        if v.contains('\0') || v.contains('\n') || v.contains('\r') {
            continue;
        }
        out.insert(k.to_string(), v.to_string());
    }
    out
}

/// Serialize a map to canonical JSON, or `None` when empty.
pub fn serialize_env_map(map: &BTreeMap<String, String>) -> Option<String> {
    if map.is_empty() {
        None
    } else {
        serde_json::to_string(map).ok()
    }
}

/// Validate an optional raw `env_json` payload and return canonical JSON (or `None` when empty).
pub fn validate_env_json(raw: Option<&str>) -> Result<Option<String>, String> {
    let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let map = parse_env_map(s)?;
    Ok(serialize_env_map(&map))
}

/// Merge per-kind defaults with per-session overrides (session wins per key).
pub fn merge_env_layers(
    kind_defaults: &BTreeMap<String, String>,
    session_overrides: &BTreeMap<String, String>,
) -> BTreeMap<String, String> {
    let mut merged = BTreeMap::new();
    for (k, v) in kind_defaults {
        if is_valid_key(k) && !is_protected_key(k) {
            merged.insert(k.clone(), v.clone());
        }
    }
    for (k, v) in session_overrides {
        if is_valid_key(k) && !is_protected_key(k) {
            merged.insert(k.clone(), v.clone());
        }
    }
    merged
}

/// Resolve effective user-defined env vars for a session at spawn time.
/// Order: `agentDefaults.<kind>.env` (from `vlx-settings`), overlaid by `sessions.env_json`.
pub fn resolve_for_session(app: &AppCtx, session_id: &str, kind: SessionKind) -> BTreeMap<String, String> {
    let kind_defaults = super::executable::load_settings_value(app)
        .ok()
        .and_then(|root| root.get("agentDefaults").and_then(|a| a.get(kind.as_str())).and_then(|c| c.get("env")).cloned())
        .map(|v| parse_env_value_lenient(&v))
        .unwrap_or_default();

    let session_overrides = app
        .db()
        .conn
        .lock()
        .ok()
        .and_then(|conn| crate::db::repo::get_session_env_json(&conn, session_id).ok().flatten())
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
        .map(|v| parse_env_value_lenient(&v))
        .unwrap_or_default();

    merge_env_layers(&kind_defaults, &session_overrides)
}

/// Apply resolved user env vars onto a `std::process::Command` (chat engine launches).
/// Non-empty values are set via `cmd.env`; empty values remove inherited variables via `cmd.env_remove`.
pub fn apply_to_std_command(cmd: &mut std::process::Command, resolved: &BTreeMap<String, String>) {
    for (k, v) in resolved {
        if !is_valid_key(k) || is_protected_key(k) {
            continue;
        }
        if v.is_empty() {
            cmd.env_remove(k);
        } else {
            cmd.env(k, v);
        }
    }
}

/// Apply resolved user env vars onto a `portable_pty::CommandBuilder` (PTY terminal launches).
/// Non-empty values are set via `cmd.env`; empty values remove inherited variables via `cmd.env_remove`.
pub fn apply_to_pty_command(cmd: &mut portable_pty::CommandBuilder, resolved: &BTreeMap<String, String>) {
    for (k, v) in resolved {
        if !is_valid_key(k) || is_protected_key(k) {
            continue;
        }
        if v.is_empty() {
            cmd.env_remove(k);
        } else {
            cmd.env(k, v);
        }
    }
}

/// Mask non-empty env values in a session's `env_json` before sending to a remote client.
/// Empty strings (`""`, meaning unset) remain `""` so remote UI can still show unset keys.
pub fn mask_env_json(raw: Option<&str>) -> Option<String> {
    let raw = raw?;
    let val: Value = serde_json::from_str(raw).ok()?;
    let obj = val.as_object()?;
    let mut masked = serde_json::Map::new();
    for (k, v) in obj {
        let s = v.as_str().unwrap_or("");
        masked.insert(
            k.clone(),
            Value::String(if s.is_empty() { String::new() } else { MASKED_SENTINEL.to_string() }),
        );
    }
    serde_json::to_string(&Value::Object(masked)).ok()
}

/// Merge an incoming `env_json` from a remote client with the stored value, preserving existing
/// secrets whenever the incoming value equals `MASKED_SENTINEL`.
pub fn merge_remote_env_json(
    existing: Option<&str>,
    incoming: Option<&str>,
) -> Result<Option<String>, String> {
    let Some(inc_raw) = incoming.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    let mut inc_map = parse_env_map(inc_raw)?;
    let existing_map = existing
        .and_then(|s| serde_json::from_str::<Value>(s).ok())
        .map(|v| parse_env_value_lenient(&v))
        .unwrap_or_default();
    for (k, v) in inc_map.iter_mut() {
        if v == MASKED_SENTINEL {
            if let Some(orig) = existing_map.get(k) {
                *v = orig.clone();
            } else {
                // Unknown masked placeholder cannot be resolved; reject instead of storing bullets.
                return Err(format!("Cannot save masked placeholder for new variable: {k}"));
            }
        }
    }
    Ok(serialize_env_map(&inc_map))
}

/// Mask non-empty values inside `agentDefaults.<kind>.env` in a `vlx-settings` JSON string
/// before returning `get_app_settings` to a remote client.
pub fn mask_vlx_settings_env(raw: &str) -> String {
    let Ok(mut root) = serde_json::from_str::<Value>(raw) else {
        return raw.to_string();
    };
    let Some(defaults) = root.get_mut("agentDefaults").and_then(Value::as_object_mut) else {
        return raw.to_string();
    };
    let mut changed = false;
    for cfg in defaults.values_mut() {
        let Some(env_obj) = cfg.get_mut("env").and_then(Value::as_object_mut) else { continue };
        for v in env_obj.values_mut() {
            if v.as_str().is_some_and(|s| !s.is_empty()) {
                *v = Value::String(MASKED_SENTINEL.to_string());
                changed = true;
            }
        }
    }
    if changed {
        serde_json::to_string(&root).unwrap_or_else(|_| raw.to_string())
    } else {
        raw.to_string()
    }
}

/// Restore any `MASKED_SENTINEL` values inside `agentDefaults.<kind>.env` in an incoming remote
/// `vlx-settings` write using the previously stored `vlx-settings`, so saving unrelated remote
/// settings never overwrites local API keys with bullets.
pub fn restore_masked_vlx_settings_env(existing_raw: Option<&str>, incoming_raw: &str) -> String {
    let Ok(mut incoming) = serde_json::from_str::<Value>(incoming_raw) else {
        return incoming_raw.to_string();
    };
    let existing = existing_raw.and_then(|s| serde_json::from_str::<Value>(s).ok());
    let Some(defaults) = incoming.get_mut("agentDefaults").and_then(Value::as_object_mut) else {
        return incoming_raw.to_string();
    };
    let mut changed = false;
    for (kind, cfg) in defaults.iter_mut() {
        let Some(env_obj) = cfg.get_mut("env").and_then(Value::as_object_mut) else { continue };
        let orig_env = existing
            .as_ref()
            .and_then(|e| e.get("agentDefaults"))
            .and_then(|d| d.get(kind))
            .and_then(|c| c.get("env"))
            .and_then(Value::as_object);
        let mut to_remove = Vec::new();
        for (k, v) in env_obj.iter_mut() {
            if v.as_str() == Some(MASKED_SENTINEL) {
                if let Some(orig) = orig_env.and_then(|m| m.get(k)) {
                    *v = orig.clone();
                } else {
                    to_remove.push(k.clone());
                }
                changed = true;
            }
        }
        for k in to_remove {
            env_obj.remove(&k);
        }
    }
    if changed {
        serde_json::to_string(&incoming).unwrap_or_else(|_| incoming_raw.to_string())
    } else {
        incoming_raw.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_keys_values_and_protected_deny_list() {
        let ok = parse_env_map(r#"{"ANTHROPIC_BASE_URL":"http://localhost:20128","OPENAI_API_KEY":""}"#).unwrap();
        assert_eq!(ok.get("ANTHROPIC_BASE_URL").map(String::as_str), Some("http://localhost:20128"));
        assert_eq!(ok.get("OPENAI_API_KEY").map(String::as_str), Some(""));

        for bad_key in ["VLX_TOKEN", "vlx_session_id", "PATH", "TERM", "DYLD_INSERT_LIBRARIES", "1BAD", "A-B"] {
            let raw = serde_json::json!({ bad_key: "x" }).to_string();
            assert!(parse_env_map(&raw).is_err(), "expected {bad_key} to be rejected");
        }
        assert!(parse_env_map(r#"{"FOO":"line1\nline2"}"#).is_err());
    }

    #[test]
    fn merges_kind_defaults_and_session_overrides_with_unset() {
        let defaults = BTreeMap::from([
            ("ANTHROPIC_BASE_URL".into(), "http://localhost:20128".into()),
            ("ANTHROPIC_AUTH_TOKEN".into(), "kind-tok".into()),
            ("OPENAI_API_KEY".into(), "inherited".into()),
        ]);
        let session = BTreeMap::from([
            ("ANTHROPIC_AUTH_TOKEN".into(), "sess-tok".into()),
            ("OPENAI_API_KEY".into(), String::new()),
        ]);
        let merged = merge_env_layers(&defaults, &session);
        assert_eq!(merged.get("ANTHROPIC_BASE_URL").map(String::as_str), Some("http://localhost:20128"));
        assert_eq!(merged.get("ANTHROPIC_AUTH_TOKEN").map(String::as_str), Some("sess-tok"));
        assert_eq!(merged.get("OPENAI_API_KEY").map(String::as_str), Some(""));
    }

    #[test]
    fn masks_and_restores_remote_secrets_round_trip() {
        let raw = r#"{"ANTHROPIC_AUTH_TOKEN":"secret-123","OPENAI_API_KEY":""}"#;
        let masked = mask_env_json(Some(raw)).unwrap();
        let masked_val: Value = serde_json::from_str(&masked).unwrap();
        assert_eq!(masked_val["ANTHROPIC_AUTH_TOKEN"], MASKED_SENTINEL);
        assert_eq!(masked_val["OPENAI_API_KEY"], "");

        // Remote client submits back the masked token plus a new URL: secret is preserved.
        let incoming = serde_json::json!({
            "ANTHROPIC_AUTH_TOKEN": MASKED_SENTINEL,
            "ANTHROPIC_BASE_URL": "http://localhost:20128",
            "OPENAI_API_KEY": ""
        })
        .to_string();
        let merged = merge_remote_env_json(Some(raw), Some(&incoming)).unwrap().unwrap();
        let merged_val: Value = serde_json::from_str(&merged).unwrap();
        assert_eq!(merged_val["ANTHROPIC_AUTH_TOKEN"], "secret-123");
        assert_eq!(merged_val["ANTHROPIC_BASE_URL"], "http://localhost:20128");
        assert_eq!(merged_val["OPENAI_API_KEY"], "");

        // vlx-settings round-trip for agentDefaults.*.env
        let settings = r#"{"theme":"dark","agentDefaults":{"claude":{"env":{"ANTHROPIC_AUTH_TOKEN":"sk-secret","OPENAI_API_KEY":""}}}}"#;
        let remote_settings = mask_vlx_settings_env(settings);
        assert!(!remote_settings.contains("sk-secret"));
        assert!(remote_settings.contains(MASKED_SENTINEL));
        let restored = restore_masked_vlx_settings_env(Some(settings), &remote_settings);
        let restored_val: Value = serde_json::from_str(&restored).unwrap();
        assert_eq!(restored_val["agentDefaults"]["claude"]["env"]["ANTHROPIC_AUTH_TOKEN"], "sk-secret");
        assert_eq!(restored_val["agentDefaults"]["claude"]["env"]["OPENAI_API_KEY"], "");
    }
}
