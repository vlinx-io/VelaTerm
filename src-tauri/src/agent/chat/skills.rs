//! Provider-owned completion catalogues and native skill invocation.

use std::borrow::Cow;
use std::collections::HashSet;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::mpsc;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use super::pi_protocol::{self, PiVariant};
use super::{codex_protocol, protocol};
use crate::models::SessionKind;

/// Maximum entries inspected per skill root so an accidentally large folder never stalls completion.
const MAX_SKILL_ENTRIES_PER_ROOT: usize = 256;
/// Maximum bytes read from the head of a `SKILL.md` file while extracting YAML frontmatter.
const MAX_SKILL_HEADER_BYTES: u64 = 65_536;

pub fn list_request(id: &str, cwd: Option<&str>) -> Value {
    codex_protocol::request(id, "skills/list", json!({
        "cwds": cwd.into_iter().collect::<Vec<_>>(), "forceReload": true
    }))
}

/// Skills from plugins installed on the ChatGPT account arrive a few seconds after the app-server starts,
/// and Codex sends no `skills/changed` when they do: a list asked for at startup holds only the local ones.
/// The answer to this request marks the account's plugins as synced, so the list is asked for again then.
pub fn plugin_sync_request(id: &str) -> Value {
    codex_protocol::request(id, "plugin/reconcile", json!({"reason": "skill catalogue"}))
}

pub fn codex_commands(result: &Value) -> Result<Vec<Value>, String> {
    let groups = result.get("data").and_then(Value::as_array)
        .ok_or("Codex returned an invalid skill catalogue")?;
    let mut commands = Vec::new();
    let mut names = HashSet::new();
    for group in groups {
        if group.get("errors").and_then(Value::as_array).is_some_and(|errors| !errors.is_empty()) {
            return Err("Codex could not load all skills. Check the skill files and reopen the completion menu.".into());
        }
        let skills = group.get("skills").and_then(Value::as_array)
            .ok_or("Codex returned an invalid skill catalogue")?;
        for skill in skills {
            if skill.get("enabled").and_then(Value::as_bool) == Some(false) { continue; }
            let name = skill.get("name").and_then(Value::as_str).filter(|s| !s.is_empty())
                .ok_or("Codex returned a skill without a name")?;
            let path = skill.get("path").and_then(Value::as_str).filter(|s| !s.is_empty())
                .ok_or("Codex returned a skill without a path")?;
            if !names.insert(name) { continue; }
            commands.push(json!({
                "name": name,
                // A plugin skill's interface often carries `shortDescription: null`.
                "description": skill.pointer("/interface/shortDescription").and_then(Value::as_str)
                    .or_else(|| skill.get("description").and_then(Value::as_str)).unwrap_or(""),
                "invocation": "$", "skillPath": path
            }));
        }
    }
    Ok(commands)
}

pub fn claude_commands(response: &Value) -> Result<Vec<Value>, String> {
    let commands = response.get("commands").and_then(Value::as_array)
        .ok_or("Claude returned an invalid command catalogue")?;
    Ok(commands.iter().filter(|c| c.get("name").and_then(Value::as_str).is_some()).cloned()
        .map(|mut c| { c["invocation"] = json!("/"); c }).collect())
}

/// Normalize only a leading, known alias. Ordinary text and unknown names stay untouched.
pub fn needs_alias_lookup(kind: SessionKind, text: &str) -> bool {
    let text = text.trim_start();
    match kind {
        SessionKind::Claude => text.starts_with('$'),
        SessionKind::Codex => text.strip_prefix('/').is_some_and(|rest| {
            !is_local_command(rest.split_whitespace().next().unwrap_or(""))
        }),
        _ => false,
    }
}

fn is_local_command(name: &str) -> bool {
    matches!(name, "clear" | "new" | "rewind" | "compact" | "review")
}

pub fn native_text<'a>(text: &'a str, commands: &[Value]) -> Cow<'a, str> {
    let trimmed = text.trim_start();
    let Some(prefix) = trimmed.chars().next().filter(|c| matches!(c, '/' | '$')) else {
        return Cow::Borrowed(text);
    };
    let name = trimmed[1..].split_whitespace().next().unwrap_or("");
    // These belong to the surrounding conversation UI. `$` still reaches a same-named skill.
    if prefix == '/' && is_local_command(name) {
        return Cow::Borrowed(text);
    }
    let native = commands.iter().find(|c| c["name"].as_str() == Some(name))
        .and_then(|c| c["invocation"].as_str());
    match native {
        Some(native @ ("/" | "$")) if !trimmed.starts_with(native) => {
            let start = text.len() - trimmed.len();
            Cow::Owned(format!("{}{}{}", &text[..start], native, &trimmed[1..]))
        }
        _ => Cow::Borrowed(text),
    }
}

/// Attach resolved paths from the backend catalogue to both new turns and steering requests.
pub fn with_inputs(mut request: Value, text: &str, commands: &[Value]) -> Value {
    if let Some(input) = request.pointer_mut("/params/input").and_then(Value::as_array_mut) {
        for command in commands {
            let (Some(name), Some(path)) = (command["name"].as_str(), command["skillPath"].as_str()) else { continue; };
            let marker = format!("${name}");
            let mentioned = text.match_indices(&marker).any(|(at, _)| {
                (at == 0 || text[..at].chars().next_back().is_some_and(char::is_whitespace))
                    && text[at + marker.len()..].chars().next().is_none_or(|c|
                        !c.is_alphanumeric() && !matches!(c, '_' | '-' | ':' | '.' | '/'))
            });
            if mentioned { input.push(json!({"type":"skill", "name":name, "path":path})); }
        }
    }
    request
}

/// Merge fallback local skills behind provider-reported commands without duplicating names.
pub fn merge_commands(primary: Vec<Value>, fallback: Vec<Value>) -> Vec<Value> {
    if fallback.is_empty() {
        return primary;
    }
    let mut seen: HashSet<String> = HashSet::new();
    let mut out = Vec::with_capacity(primary.len() + fallback.len());
    for cmd in primary {
        if let Some(name) = cmd.get("name").and_then(Value::as_str).filter(|s| !s.is_empty()) {
            seen.insert(name.to_string());
            if let Some(stripped) = name.strip_prefix("skill:") {
                seen.insert(stripped.to_string());
            }
        }
        out.push(cmd);
    }
    for cmd in fallback {
        let Some(name) = cmd.get("name").and_then(Value::as_str).filter(|s| !s.is_empty()) else {
            continue;
        };
        let bare = name.strip_prefix("skill:").unwrap_or(name);
        if seen.contains(name) || seen.contains(bare) {
            continue;
        }
        seen.insert(name.to_string());
        seen.insert(bare.to_string());
        out.push(cmd);
    }
    out
}

/// Ordered project and user skill directories scanned for `<skill>/SKILL.md` definitions.
pub fn skill_roots(kind: SessionKind, cwd: Option<&Path>, home: Option<&Path>) -> Vec<PathBuf> {
    let mut roots = Vec::new();
    let mut push = |base: &Path, rel: &str| {
        roots.push(base.join(rel));
    };
    if let Some(cwd) = cwd {
        match kind {
            SessionKind::Antigravity => {
                push(cwd, ".gemini/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Claude | SessionKind::Zcode => {
                push(cwd, ".claude/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Cursor => {
                push(cwd, ".cursor/skills");
                push(cwd, ".claude/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Copilot => {
                push(cwd, ".github/skills");
                push(cwd, ".claude/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Opencode | SessionKind::Deepseek => {
                push(cwd, ".opencode/skills");
                push(cwd, ".claude/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Codex => {
                push(cwd, ".codex/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Kimi => {
                push(cwd, ".kimi/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Grok => {
                push(cwd, ".grok/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Droid => {
                push(cwd, ".factory/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Amp => {
                push(cwd, ".agents/skills");
            }
            SessionKind::Cline => {
                push(cwd, ".cline/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Pi => {
                push(cwd, ".pi/skills");
                push(cwd, ".agents/skills");
            }
            SessionKind::Omp => {
                push(cwd, ".omp/skills");
                push(cwd, ".agents/skills");
            }
            _ => {}
        }
    }
    if let Some(home) = home {
        match kind {
            SessionKind::Antigravity => {
                push(home, ".gemini/antigravity-cli/skills");
                push(home, ".gemini/skills");
                push(home, ".agents/skills");
                push(home, ".gemini/antigravity-cli/builtin/skills");
            }
            SessionKind::Claude | SessionKind::Zcode => {
                push(home, ".claude/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Cursor => {
                push(home, ".cursor/skills");
                push(home, ".claude/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Copilot => {
                push(home, ".copilot/skills");
                push(home, ".claude/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Opencode | SessionKind::Deepseek => {
                push(home, ".config/opencode/skills");
                push(home, ".claude/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Codex => {
                push(home, ".codex/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Kimi => {
                push(home, ".kimi/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Grok => {
                push(home, ".grok/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Droid => {
                push(home, ".factory/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Amp => {
                push(home, ".config/amp/skills");
                push(home, ".config/agents/skills");
            }
            SessionKind::Cline => {
                push(home, ".cline/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Pi => {
                push(home, ".pi/agent/skills");
                push(home, ".agents/skills");
            }
            SessionKind::Omp => {
                push(home, ".omp/agent/skills");
                push(home, ".agents/skills");
            }
            _ => {}
        }
    }
    roots
}

/// Discover local `SKILL.md` definitions for `kind` across its project and user skill directories.
pub fn discover_local_skills(kind: SessionKind, cwd: Option<&str>) -> Vec<Value> {
    if !kind.supports_chat() {
        return Vec::new();
    }
    let cwd_path = cwd.map(str::trim).filter(|c| !c.is_empty()).map(PathBuf::from);
    let home_path = crate::host::home_dir();
    let roots = skill_roots(kind, cwd_path.as_deref(), home_path.as_deref());
    discover_local_skills_in_roots(kind, &roots)
}

/// Discover local `SKILL.md` definitions inside an explicit ordered list of skill root directories.
pub fn discover_local_skills_in_roots(kind: SessionKind, roots: &[PathBuf]) -> Vec<Value> {
    let invocation = if kind == SessionKind::Codex { "$" } else { "/" };
    let pi_prefix = matches!(kind, SessionKind::Pi | SessionKind::Omp);
    let mut seen_names: HashSet<String> = HashSet::new();
    let mut seen_roots: HashSet<PathBuf> = HashSet::new();
    let mut seen_files: HashSet<PathBuf> = HashSet::new();
    let mut out = Vec::new();

    for root in roots {
        let canonical_root = std::fs::canonicalize(root).unwrap_or_else(|_| root.clone());
        if !seen_roots.insert(canonical_root) {
            continue;
        }
        let Ok(entries) = std::fs::read_dir(root) else { continue };
        let mut dirs: Vec<PathBuf> = Vec::new();
        // Bound raw directory inspection so a huge unrelated folder cannot stall completion.
        for entry in entries.take(MAX_SKILL_ENTRIES_PER_ROOT * 4).flatten() {
            let name = entry.file_name();
            let Some(name_str) = name.to_str() else { continue };
            if name_str.starts_with('.') {
                continue;
            }
            let path = entry.path();
            if path.is_dir() {
                dirs.push(path);
                if dirs.len() >= MAX_SKILL_ENTRIES_PER_ROOT {
                    break;
                }
            }
        }
        dirs.sort_by(|a, b| {
            let a_name = a.file_name().and_then(|s| s.to_str()).unwrap_or("");
            let b_name = b.file_name().and_then(|s| s.to_str()).unwrap_or("");
            a_name
                .to_ascii_lowercase()
                .cmp(&b_name.to_ascii_lowercase())
                .then_with(|| a_name.cmp(b_name))
                .then_with(|| a.cmp(b))
        });
        for dir in dirs {
            let Some(folder_name) = dir.file_name().and_then(|s| s.to_str()).filter(|s| !s.is_empty()) else {
                continue;
            };
            let skill_md = dir.join("SKILL.md");
            if !skill_md.is_file() {
                continue;
            }
            let canonical = std::fs::canonicalize(&skill_md).unwrap_or_else(|_| skill_md.clone());
            if !seen_files.insert(canonical) {
                continue;
            }
            let Ok(file) = std::fs::File::open(&skill_md) else { continue };
            let mut header = String::new();
            if file.take(MAX_SKILL_HEADER_BYTES).read_to_string(&mut header).is_err() {
                continue;
            }
            let (parsed_name, parsed_desc, enabled) = parse_skill_frontmatter(&header);
            let raw_name = parsed_name
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .unwrap_or(folder_name);
            let final_name = if pi_prefix && !raw_name.starts_with("skill:") {
                format!("skill:{raw_name}")
            } else {
                raw_name.to_string()
            };
            if !seen_names.insert(final_name.clone()) {
                continue;
            }
            if !enabled {
                // Higher-priority disabled definitions mask lower-priority skills of the same name.
                continue;
            }
            out.push(json!({
                "name": final_name,
                "description": parsed_desc.unwrap_or_default(),
                "invocation": invocation,
                "skillPath": skill_md.to_string_lossy(),
            }));
        }
    }
    out
}

/// Extract `(name, description, enabled)` from optional YAML frontmatter at the top of `SKILL.md`.
fn parse_skill_frontmatter(text: &str) -> (Option<String>, Option<String>, bool) {
    let trimmed = text.trim_start_matches('\u{feff}');
    let mut lines = trimmed.lines();
    if lines.next().map(str::trim) != Some("---") {
        return (None, None, true);
    }
    let mut fm_lines = Vec::new();
    let mut closed = false;
    for line in lines {
        let t = line.trim();
        if t == "---" || t == "..." {
            closed = true;
            break;
        }
        fm_lines.push(line);
    }
    if !closed {
        return (None, None, true);
    }

    let mut name: Option<String> = None;
    let mut description: Option<String> = None;
    let mut enabled = true;
    let mut idx = 0;
    while idx < fm_lines.len() {
        let line = fm_lines[idx];
        let is_top_key = !line.starts_with(' ') && !line.starts_with('\t');
        if !is_top_key {
            idx += 1;
            continue;
        }
        let Some((key, raw_val)) = line.split_once(':') else {
            idx += 1;
            continue;
        };
        let key = key.trim();
        let val = raw_val.trim();
        match key {
            "name" => {
                let unquoted = unquote_yaml_scalar(val);
                if !unquoted.is_empty() {
                    name = Some(unquoted);
                }
            }
            "enabled" => {
                if val.eq_ignore_ascii_case("false") {
                    enabled = false;
                }
            }
            "description" => {
                if matches!(val, ">" | ">-" | ">+" | "|" | "|-" | "|+") {
                    let fold_newlines = val.starts_with('>');
                    let mut block = Vec::new();
                    idx += 1;
                    while idx < fm_lines.len() {
                        let next = fm_lines[idx];
                        if !next.trim().is_empty() && !next.starts_with(' ') && !next.starts_with('\t') {
                            break;
                        }
                        block.push(next.trim());
                        idx += 1;
                    }
                    let joined = if fold_newlines {
                        block.into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" ")
                    } else {
                        block.join("\n").trim().to_string()
                    };
                    if !joined.is_empty() {
                        description = Some(joined);
                    }
                    continue;
                }
                let unquoted = unquote_yaml_scalar(val);
                if !unquoted.is_empty() {
                    description = Some(unquoted);
                }
            }
            _ => {}
        }
        idx += 1;
    }
    (name, description, enabled)
}

fn unquote_yaml_scalar(val: &str) -> String {
    let val = val.trim();
    if val.len() >= 2 {
        if (val.starts_with('"') && val.ends_with('"')) || (val.starts_with('\'') && val.ends_with('\'')) {
            return val[1..val.len() - 1].replace("\\\"", "\"").replace("''", "'");
        }
    }
    val.to_string()
}

/// A catalogue probe opens no conversation and sends no model turn. This also serves an empty composer.
pub fn lookup(kind: SessionKind, bin: &str, cwd: Option<&str>, args: &[String]) -> Result<Vec<Value>, String> {
    let local_skills = discover_local_skills(kind, cwd);
    let mut command = crate::host::command(bin);
    crate::agent::executable::prepare_command(&mut command, bin);
    match kind {
        SessionKind::Codex => { command.arg("app-server").args(crate::agent::codex_models::app_server_args(args)); }
        SessionKind::Claude => {
            // The probe sends no turn and runs no tool, so its permission mode is moot; `default` is stated
            // only because a launch never leaves it to the CLI's settings.
            command.args(protocol::launch_args(None, false, None, None, "default")).args(args);
        }
        // No session is resumed and no prompt is sent, so the probe leaves no conversation behind.
        SessionKind::Pi | SessionKind::Omp => {
            let variant = PiVariant::of(kind).unwrap_or(PiVariant::Pi);
            command.args(pi_protocol::launch_args(variant, None, false, None, false)).args(args);
        }
        _ => return Ok(local_skills),
    }
    if let Some(cwd) = cwd { command.current_dir(cwd); }
    for key in crate::pty::manager::AGENT_HARNESS_MARKERS { command.env_remove(key); }
    command.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
    let mut child = command.spawn().map_err(|e| format!("Failed to read the skill catalogue: {e}"))?;
    let result = (|| {
        let mut stdin = child.stdin.take().ok_or("Skill probe has no input stream")?;
        let stdout = child.stdout.take().ok_or("Skill probe has no output stream")?;
        let (tx, rx) = mpsc::channel();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                if tx.send(line).is_err() { break; }
            }
        });
        let opening = match kind {
            SessionKind::Codex => vec![codex_protocol::initialize("skills_init")],
            SessionKind::Claude => vec![protocol::control_request("skills_init", protocol::initialize())],
            _ => {
                let variant = PiVariant::of(kind).unwrap_or(PiVariant::Pi);
                let mut opening = Vec::new();
                if variant == PiVariant::Omp { opening.push(pi_protocol::negotiate("skills_negotiate")); }
                opening.push(pi_protocol::get_commands("skills_init", variant));
                opening
            }
        };
        for request in opening {
            writeln!(stdin, "{request}").and_then(|_| stdin.flush()).map_err(|e| e.to_string())?;
        }
        let deadline = Instant::now() + Duration::from_secs(20);
        // Account plugins can take a slow network's time to sync; past this the local skills are offered.
        let sync_deadline = Instant::now() + Duration::from_secs(10);
        // The list Codex gives before account plugins sync, kept in case the sync does not finish.
        let mut local = None;
        let send = |stdin: &mut std::process::ChildStdin, req: Value| {
            writeln!(stdin, "{req}").and_then(|_| stdin.flush()).map_err(|e| e.to_string())
        };
        loop {
            let until = if local.is_some() { sync_deadline.min(deadline) } else { deadline };
            let line = match rx.recv_timeout(until.saturating_duration_since(Instant::now())) {
                Ok(line) => line,
                Err(_) => return local.unwrap_or_else(||
                    Err("The agent did not return its skill catalogue. Reopen the completion menu to retry.".into())),
            };
            let Ok(value) = serde_json::from_str::<Value>(&line) else { continue; };
            if matches!(kind, SessionKind::Pi | SessionKind::Omp) {
                if value["type"] == "response" && value["id"] == "skills_init" {
                    if value["success"] != true {
                        return Err("The agent could not read its command catalogue. Reopen the completion menu to retry.".into());
                    }
                    let commands = value.pointer("/data/commands").and_then(Value::as_array)
                        .ok_or("The agent returned an invalid command catalogue")?;
                    return Ok(pi_protocol::to_chat_commands(commands));
                }
            } else if kind == SessionKind::Claude {
                if value.pointer("/response/request_id").and_then(Value::as_str) == Some("skills_init") {
                    return claude_commands(&value["response"]["response"]);
                }
            } else if let Some(id) = value["id"].as_str() {
                match id {
                    // A failed sync, as under an API key, leaves the local list as the whole catalogue.
                    "skills_sync" => send(&mut stdin, list_request("skills_list_synced", cwd))?,
                    _ if value.get("error").is_some() => {
                        return Err("Codex could not read its skill catalogue. Reopen the completion menu to retry.".into());
                    }
                    "skills_init" => {
                        for req in [codex_protocol::initialized(), list_request("skills_list", cwd),
                            plugin_sync_request("skills_sync")] {
                            send(&mut stdin, req)?;
                        }
                    }
                    "skills_list" => local = Some(codex_commands(&value["result"])),
                    "skills_list_synced" => return codex_commands(&value["result"]),
                    _ => {}
                }
            }
        }
    })();
    let _ = child.kill();
    let _ = child.wait();
    result.map(|commands| merge_commands(commands, local_skills))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn catalogue() -> Vec<Value> {
        codex_commands(&json!({"data":[{"skills":[
            {"name":"vspawn","description":"Spawn a session","path":"/skills/vspawn/SKILL.md","enabled":true},
            {"name":"compact","path":"/skills/compact/SKILL.md","enabled":true},
            {"name":"plugin:review","description":"Review a change","interface":{"shortDescription":null},
                "path":"/skills/review/SKILL.md","enabled":true},
            {"name":"disabled","path":"/skills/disabled/SKILL.md","enabled":false}
        ],"errors":[]}]})).unwrap()
    }

    #[test]
    fn catalogue_uses_provider_paths_and_excludes_disabled_skills() {
        let commands = catalogue();
        assert_eq!(commands.len(), 3);
        assert_eq!(commands[0]["invocation"], "$");
        assert_eq!(commands[0]["skillPath"], "/skills/vspawn/SKILL.md");
        assert_eq!(commands[2]["description"], "Review a change");
        assert!(codex_commands(&json!({})).is_err());
        assert!(codex_commands(&json!({"data":[{"skills":[],"errors":[{"message":"invalid file"}]}]})).is_err());
        assert!(codex_commands(&json!({"data":[{"skills":[],"errors":[]}]})).unwrap().is_empty());
    }

    #[test]
    fn aliases_preserve_arguments_and_leave_commands_and_prose_alone() {
        let commands = catalogue();
        assert_eq!(native_text("/vspawn --cwd '/a b' task", &commands), "$vspawn --cwd '/a b' task");
        assert_eq!(native_text("$vspawn task", &commands), "$vspawn task");
        for text in ["/compact", "/review changes", "/unknown task", "explain /vspawn", "$disabled task"] {
            assert_eq!(native_text(text, &commands), text);
        }
        let claude = claude_commands(&json!({"commands":[{"name":"vspawn","argumentHint":"task"}]})).unwrap();
        assert_eq!(native_text("$vspawn task", &claude), "/vspawn task");
        assert_eq!(native_text("/vspawn task", &claude), "/vspawn task");
        assert_eq!(native_text("explain $vspawn", &claude), "explain $vspawn");
        assert!(needs_alias_lookup(SessionKind::Claude, "$vspawn task"));
        assert!(needs_alias_lookup(SessionKind::Codex, "/vspawn task"));
        assert!(!needs_alias_lookup(SessionKind::Codex, "$vspawn task"));
        assert!(!needs_alias_lookup(SessionKind::Codex, "/compact"));
        assert!(!needs_alias_lookup(SessionKind::Opencode, "$vspawn task"));
    }

    #[test]
    fn turn_and_steer_include_exact_skills_once_without_losing_other_input() {
        for method in ["turn/start", "turn/steer"] {
            let text = "$vspawn task $vspawn and $plugin:review";
            let request = json!({"method":method,"params":{"input":[
                {"type":"text","text":text},{"type":"image","url":"data:image/png;base64,AAAA"}
            ]}});
            let sent = with_inputs(request, text, &catalogue());
            assert_eq!(sent["params"]["input"].as_array().unwrap().len(), 4);
            assert_eq!(sent["params"]["input"][1]["type"], "image");
            assert_eq!(sent["params"]["input"][2], json!({"type":"skill","name":"vspawn","path":"/skills/vspawn/SKILL.md"}));
            assert_eq!(sent["params"]["input"][3]["name"], "plugin:review");
        }
        let sent = with_inputs(json!({"params":{"input":[]}}), "cost$vspawn $vspawn-tree $vspawn/path $disabled", &catalogue());
        assert!(sent["params"]["input"].as_array().unwrap().is_empty());
    }

    #[test]
    fn local_skill_discovery_reads_frontmatter_and_merges_without_duplicates() {
        let dir = std::env::temp_dir().join(format!("vlx-skills-test-{}", uuid::Uuid::new_v4()));
        let proj_agy = dir.join("proj/.gemini/skills/deploy-check");
        let shared = dir.join("home/.agents/skills/vapp");
        let disabled = dir.join("home/.agents/skills/retired");
        std::fs::create_dir_all(&proj_agy).unwrap();
        std::fs::create_dir_all(&shared).unwrap();
        std::fs::create_dir_all(&disabled).unwrap();
        std::fs::write(
            proj_agy.join("SKILL.md"),
            "---\nname: deploy-check\ndescription: >\n  Verify deployment\n  readiness.\n---\n# Body\n",
        ).unwrap();
        std::fs::write(
            shared.join("SKILL.md"),
            "---\nname: \"vapp\"\ndescription: \"Operate VelaTerm\"\n---\n",
        ).unwrap();
        std::fs::write(
            disabled.join("SKILL.md"),
            "---\nname: retired\nenabled: false\ndescription: Hidden\n---\n",
        ).unwrap();

        let roots = skill_roots(
            SessionKind::Antigravity,
            Some(&dir.join("proj")),
            Some(&dir.join("home")),
        );
        let discovered = discover_local_skills_in_roots(SessionKind::Antigravity, &roots);
        assert_eq!(discovered.len(), 2);
        assert_eq!(discovered[0]["name"], "deploy-check");
        assert_eq!(discovered[0]["description"], "Verify deployment readiness.");
        assert_eq!(discovered[0]["invocation"], "/");
        assert_eq!(discovered[1]["name"], "vapp");

        let pi_discovered = discover_local_skills_in_roots(SessionKind::Pi, &[dir.join("home/.agents/skills")]);
        assert_eq!(pi_discovered[0]["name"], "skill:vapp");

        let merged = merge_commands(
            vec![json!({"name": "vapp", "description": "Live vapp", "invocation": "/"})],
            discovered,
        );
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0]["description"], "Live vapp");
        assert_eq!(merged[1]["name"], "deploy-check");

        // Project-level overrides win over user-level skills, and project-level `enabled: false` masks user skills.
        let proj_override = dir.join("proj/.agents/skills/vapp");
        let proj_mask = dir.join("proj/.gemini/skills/masked");
        let user_masked = dir.join("home/.agents/skills/masked");
        std::fs::create_dir_all(&proj_override).unwrap();
        std::fs::create_dir_all(&proj_mask).unwrap();
        std::fs::create_dir_all(&user_masked).unwrap();
        std::fs::write(proj_override.join("SKILL.md"), "---\nname: vapp\ndescription: Project vapp\n---\n").unwrap();
        std::fs::write(proj_mask.join("SKILL.md"), "---\nname: masked\nenabled: false\n---\n").unwrap();
        std::fs::write(user_masked.join("SKILL.md"), "---\nname: masked\ndescription: User masked\n---\n").unwrap();
        #[cfg(unix)]
        {
            let target = dir.join("external-linked-skill");
            std::fs::create_dir_all(&target).unwrap();
            std::fs::write(target.join("SKILL.md"), "---\nname: linked\ndescription: Symlinked skill\n---\n").unwrap();
            std::os::unix::fs::symlink(&target, dir.join("home/.agents/skills/linked")).unwrap();
            std::os::unix::fs::symlink(dir.join("missing-target"), dir.join("home/.agents/skills/broken")).unwrap();
            // Self-referential symlink cycle must not hang or fail discovery.
            let cycle_path = dir.join("home/.agents/skills/cycle-self");
            std::os::unix::fs::symlink(&cycle_path, &cycle_path).unwrap();
            // Mixed-case directories sort deterministically in case-insensitive order.
            let beta = dir.join("home/.agents/skills/BetaSkill");
            let alpha = dir.join("home/.agents/skills/alpha-skill");
            std::fs::create_dir_all(&beta).unwrap();
            std::fs::create_dir_all(&alpha).unwrap();
            std::fs::write(beta.join("SKILL.md"), "---\nname: BetaSkill\ndescription: Beta\n---\n").unwrap();
            std::fs::write(alpha.join("SKILL.md"), "---\nname: alpha-skill\ndescription: Alpha\n---\n").unwrap();
        }
        let updated = discover_local_skills_in_roots(SessionKind::Antigravity, &roots);
        assert!(updated.iter().all(|c| c["name"] != "masked"));
        assert_eq!(
            updated.iter().find(|c| c["name"] == "vapp").unwrap()["description"],
            "Project vapp"
        );
        #[cfg(unix)]
        {
            assert_eq!(
                updated.iter().find(|c| c["name"] == "linked").unwrap()["description"],
                "Symlinked skill"
            );
            let alpha_pos = updated.iter().position(|c| c["name"] == "alpha-skill").unwrap();
            let beta_pos = updated.iter().position(|c| c["name"] == "BetaSkill").unwrap();
            assert!(alpha_pos < beta_pos, "case-insensitive ordering places alpha-skill before BetaSkill");
        }

        let _ = std::fs::remove_dir_all(&dir);
    }
}
