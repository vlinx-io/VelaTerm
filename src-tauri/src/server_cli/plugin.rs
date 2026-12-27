//! `vela-server plugin` subcommand: list, install (local archive or HTTP/HTTPS URL), link dev
//! directory, enable, disable, and uninstall external VelaTerm plugins from headless servers or
//! container builds.

use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde_json::json;

use crate::server_region::Region;

use super::args::PluginAction;
use super::config;
use super::output::{print_json, OutputMode};

/// Maximum downloaded archive size (256 MiB) to guard against unbounded responses.
const MAX_DOWNLOAD_BYTES: u64 = 256 * 1024 * 1024;

pub fn run(
    data_dir: &Path,
    region_override: Option<Region>,
    action: PluginAction,
    out: OutputMode,
) -> Result<(), String> {
    let ctx = config::open_headless_ctx(data_dir, region_override)?;
    // Load installed plugin metadata without spawning long-lived sidecar processes.
    ctx.plugins().load_metadata_only(&ctx);

    match action {
        PluginAction::List => {
            let list = ctx.plugins().list();
            if out.json {
                return print_json(&json!({ "plugins": list }));
            }
            if list.is_empty() {
                out.say("No plugins installed.");
                return Ok(());
            }
            for p in &list {
                let state = if p.enabled { "enabled" } else { "disabled" };
                let source = match p.source {
                    crate::plugins::registry::PluginSource::Installed => "installed",
                    crate::plugins::registry::PluginSource::Dev => "dev",
                    crate::plugins::registry::PluginSource::Bundled => "builtin",
                };
                out.say(&format!(
                    "{}\t{}\t{}\t{}\t{}",
                    p.id, p.version, state, source, p.name
                ));
            }
            Ok(())
        }
        PluginAction::Install { source } => {
            let (archive_path, temp_guard) = resolve_archive_source(&source)?;
            let summary = ctx.plugins().install_archive(&ctx, &archive_path)?;
            drop(temp_guard);
            if out.json {
                return print_json(&json!({ "ok": true, "plugin": summary }));
            }
            out.say(&format!(
                "Installed plugin {} ({}) v{}.",
                summary.name, summary.id, summary.version
            ));
            out.say("Restart the running daemon with `vela-server restart` if it was already serving.");
            Ok(())
        }
        PluginAction::Link { path } => {
            let summary = ctx.plugins().link_dev(&ctx, Path::new(&path))?;
            if out.json {
                return print_json(&json!({ "ok": true, "plugin": summary }));
            }
            out.say(&format!(
                "Linked local plugin {} ({}) v{} from {}.",
                summary.name, summary.id, summary.version, summary.path
            ));
            Ok(())
        }
        PluginAction::Enable { id } => {
            let summary = ctx.plugins().set_enabled(&ctx, &id, true)?;
            if out.json {
                return print_json(&json!({ "ok": true, "plugin": summary }));
            }
            out.say(&format!("Enabled plugin {} ({}).", summary.name, summary.id));
            Ok(())
        }
        PluginAction::Disable { id } => {
            let summary = ctx.plugins().set_enabled(&ctx, &id, false)?;
            if out.json {
                return print_json(&json!({ "ok": true, "plugin": summary }));
            }
            out.say(&format!("Disabled plugin {} ({}).", summary.name, summary.id));
            Ok(())
        }
        PluginAction::Uninstall { id, remove_data } => {
            ctx.plugins().uninstall(&ctx, &id, remove_data)?;
            if out.json {
                return print_json(&json!({ "ok": true, "id": id, "removeData": remove_data }));
            }
            out.say(&format!("Uninstalled plugin {id}."));
            Ok(())
        }
    }
}

struct TempFileGuard(Option<PathBuf>);

impl Drop for TempFileGuard {
    fn drop(&mut self) {
        if let Some(p) = self.0.take() {
            let _ = std::fs::remove_file(p);
        }
    }
}

fn resolve_archive_source(source: &str) -> Result<(PathBuf, TempFileGuard), String> {
    let trimmed = source.trim();
    if trimmed.starts_with("https://") || trimmed.starts_with("http://") {
        let resp = crate::net_proxy::ureq_builder_for(trimmed)
            .timeout_connect(Duration::from_secs(15))
            .timeout_read(Duration::from_secs(120))
            .build()
            .get(trimmed)
            .call()
            .map_err(|e| format!("Failed to download plugin archive: {e}"))?;
        let tmp = std::env::temp_dir().join(format!(
            "vela-plugin-download-{}.vlxplugin",
            uuid::Uuid::new_v4().simple()
        ));
        let mut reader = resp.into_reader().take(MAX_DOWNLOAD_BYTES + 1);
        let mut file = std::fs::File::create(&tmp)
            .map_err(|e| format!("Failed to create temporary archive file: {e}"))?;
        let copied = std::io::copy(&mut reader, &mut file)
            .map_err(|e| format!("Failed to save downloaded plugin archive: {e}"))?;
        if copied > MAX_DOWNLOAD_BYTES {
            let _ = std::fs::remove_file(&tmp);
            return Err("Plugin archive exceeds maximum allowed size (256 MiB).".into());
        }
        Ok((tmp.clone(), TempFileGuard(Some(tmp))))
    } else {
        let path = PathBuf::from(trimmed);
        if !path.is_file() {
            return Err(format!("Plugin archive not found: {}", path.display()));
        }
        Ok((path, TempFileGuard(None)))
    }
}
