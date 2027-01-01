//! Persistent plugin registry, archive installation (`.zip` / `.vlxplugin`), and dev-mode directory links.

use super::manifest::{is_valid_plugin_id, PluginManifest};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::{Component, Path, PathBuf};

/// Origin of a registered plugin on disk.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PluginSource {
    /// Copied into `<data_dir>/plugins/installed/<id>/` from a user-supplied archive.
    Installed,
    /// Linked directly to a local developer directory (never deleted on uninstall).
    Dev,
    /// Built-in plugin shipped with VelaTerm (always enabled, updated with the app, cannot be disabled or uninstalled).
    Bundled,
}

/// One persisted entry in `<data_dir>/plugins/registry.json`.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginRecord {
    pub id: String,
    pub source: PluginSource,
    pub path: String,
    pub enabled: bool,
    pub installed_at: i64,
    /// SHA-256 of the bundled `.vlxplugin` archive that last installed/upgraded this record.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bundled_sha256: Option<String>,
}

/// Persisted registry file stored under `<data_dir>/plugins/registry.json`.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PluginRegistryFile {
    pub schema_version: u32,
    pub plugins: BTreeMap<String, PluginRecord>,
}

pub fn plugins_root_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("plugins")
}

pub fn installed_plugins_dir(data_dir: &Path) -> PathBuf {
    plugins_root_dir(data_dir).join("installed")
}

pub fn plugin_data_dir(data_dir: &Path, plugin_id: &str) -> PathBuf {
    data_dir.join("plugins-data").join(plugin_id)
}

fn registry_path(data_dir: &Path) -> PathBuf {
    plugins_root_dir(data_dir).join("registry.json")
}

fn now_unix() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub fn load_registry(data_dir: &Path) -> Result<PluginRegistryFile, String> {
    let path = registry_path(data_dir);
    if !path.exists() {
        return Ok(PluginRegistryFile {
            schema_version: 1,
            plugins: BTreeMap::new(),
        });
    }
    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("Failed reading plugin registry {}: {e}", path.display()))?;
    let reg: PluginRegistryFile = serde_json::from_str(&raw)
        .map_err(|e| format!("Invalid plugin registry {}: {e}", path.display()))?;
    Ok(reg)
}

pub fn save_registry(data_dir: &Path, reg: &PluginRegistryFile) -> Result<(), String> {
    let root = plugins_root_dir(data_dir);
    fs::create_dir_all(&root)
        .map_err(|e| format!("Failed creating plugin directory {}: {e}", root.display()))?;
    let path = registry_path(data_dir);
    let tmp = root.join(format!("registry.json.tmp.{}", uuid::Uuid::new_v4().simple()));
    let body = serde_json::to_string_pretty(reg).map_err(|e| e.to_string())?;
    fs::write(&tmp, body).map_err(|e| format!("Failed writing plugin registry: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Failed committing plugin registry: {e}"))?;
    Ok(())
}

/// Extract a `.zip` / `.vlxplugin` archive safely and install or upgrade the plugin under `installed/<id>`.
/// `before_replace` runs once `manifest.json` is validated and before any existing `installed/<id>` directory
/// is removed, allowing the host to shut down a running sidecar executable first (required on Windows).
pub fn install_archive(
    data_dir: &Path,
    archive_path: &Path,
    before_replace: impl FnOnce(&str),
) -> Result<(PluginRecord, PluginManifest), String> {
    if !archive_path.is_file() {
        return Err(format!("Plugin archive not found: {}", archive_path.display()));
    }
    let staging = plugins_root_dir(data_dir)
        .join("staging")
        .join(uuid::Uuid::new_v4().simple().to_string());
    fs::create_dir_all(&staging)
        .map_err(|e| format!("Failed creating plugin staging directory: {e}"))?;

    let extract_res = extract_zip_safely(archive_path, &staging);
    if let Err(err) = extract_res {
        let _ = fs::remove_dir_all(&staging);
        return Err(err);
    }

    let plugin_src = match locate_plugin_root(&staging) {
        Ok(p) => p,
        Err(err) => {
            let _ = fs::remove_dir_all(&staging);
            return Err(err);
        }
    };
    let manifest = match PluginManifest::load_from_dir(&plugin_src) {
        Ok(m) => m,
        Err(err) => {
            let _ = fs::remove_dir_all(&staging);
            return Err(err);
        }
    };

    before_replace(&manifest.id);

    let installed_root = installed_plugins_dir(data_dir);
    fs::create_dir_all(&installed_root)
        .map_err(|e| format!("Failed creating installed plugins dir: {e}"))?;
    let dest = installed_root.join(&manifest.id);
    if dest.exists() {
        fs::remove_dir_all(&dest)
            .map_err(|e| format!("Failed replacing existing plugin {}: {e}", manifest.id))?;
    }
    // Move extracted plugin root into `installed/<id>`.
    if let Err(err) = fs::rename(&plugin_src, &dest) {
        let _ = fs::remove_dir_all(&staging);
        return Err(format!("Failed installing plugin {}: {err}", manifest.id));
    }
    let _ = fs::remove_dir_all(&staging);

    // Ensure Unix executable permission on resolved backend binary when present.
    #[cfg(unix)]
    ensure_backend_executable(&dest, &manifest);

    let mut reg = load_registry(data_dir)?;
    let prev_enabled = reg.plugins.get(&manifest.id).map(|r| r.enabled).unwrap_or(true);
    let record = PluginRecord {
        id: manifest.id.clone(),
        source: PluginSource::Installed,
        path: dest.to_string_lossy().into_owned(),
        enabled: prev_enabled,
        installed_at: now_unix(),
        bundled_sha256: None,
    };
    reg.schema_version = 1;
    reg.plugins.insert(manifest.id.clone(), record.clone());
    save_registry(data_dir, &reg)?;
    Ok((record, manifest))
}

/// Register a local plugin directory directly for development (zero copies, instant reload).
pub fn link_dev_dir(data_dir: &Path, dir_path: &Path) -> Result<(PluginRecord, PluginManifest), String> {
    link_dev_dir_with_options(data_dir, dir_path, None, true)
}

/// Register a local plugin directory directly for development with optional target ID verification
/// and an explicit gate for overriding a bundled built-in plugin.
pub fn link_dev_dir_with_options(
    data_dir: &Path,
    dir_path: &Path,
    expected_id: Option<&str>,
    allow_builtin_override: bool,
) -> Result<(PluginRecord, PluginManifest), String> {
    if !dir_path.is_dir() {
        return Err(format!("Plugin directory not found: {}", dir_path.display()));
    }
    let canonical = fs::canonicalize(dir_path).unwrap_or_else(|_| dir_path.to_path_buf());
    let manifest = PluginManifest::load_from_dir(&canonical)?;
    if let Some(expected) = expected_id {
        if manifest.id != expected {
            return Err(format!(
                "Selected directory contains plugin '{}' instead of '{}'.",
                manifest.id, expected
            ));
        }
    }
    let mut reg = load_registry(data_dir)?;
    if !allow_builtin_override
        && reg
            .plugins
            .get(&manifest.id)
            .is_some_and(|r| r.source == PluginSource::Bundled)
    {
        return Err(format!(
            "Built-in plugin '{}' cannot be linked from standard settings.",
            manifest.id
        ));
    }
    let record = PluginRecord {
        id: manifest.id.clone(),
        source: PluginSource::Dev,
        path: canonical.to_string_lossy().into_owned(),
        enabled: true,
        installed_at: now_unix(),
        bundled_sha256: None,
    };
    reg.schema_version = 1;
    reg.plugins.insert(manifest.id.clone(), record.clone());
    save_registry(data_dir, &reg)?;
    Ok((record, manifest))
}

/// Toggle a registered plugin's enabled state in `registry.json`.
pub fn set_enabled(data_dir: &Path, plugin_id: &str, enabled: bool) -> Result<PluginRecord, String> {
    if !is_valid_plugin_id(plugin_id) {
        return Err(format!("Invalid plugin id: '{plugin_id}'"));
    }
    let mut reg = load_registry(data_dir)?;
    let rec = reg
        .plugins
        .get_mut(plugin_id)
        .ok_or_else(|| format!("Plugin '{plugin_id}' is not installed."))?;
    if rec.source == PluginSource::Bundled && !enabled {
        return Err(format!("Built-in plugin '{plugin_id}' cannot be disabled."));
    }
    rec.enabled = enabled;
    let updated = rec.clone();
    save_registry(data_dir, &reg)?;
    Ok(updated)
}

/// Remove a plugin from `registry.json`, delete its installed bundle (never a Dev link), and optionally purge its data.
pub fn uninstall(data_dir: &Path, plugin_id: &str, remove_data: bool) -> Result<PluginRecord, String> {
    if !is_valid_plugin_id(plugin_id) {
        return Err(format!("Invalid plugin id: '{plugin_id}'"));
    }
    let mut reg = load_registry(data_dir)?;
    if reg
        .plugins
        .get(plugin_id)
        .is_some_and(|r| r.source == PluginSource::Bundled)
    {
        return Err(format!("Built-in plugin '{plugin_id}' cannot be uninstalled."));
    }
    let removed = reg
        .plugins
        .remove(plugin_id)
        .ok_or_else(|| format!("Plugin '{plugin_id}' is not installed."))?;
    save_registry(data_dir, &reg)?;

    if removed.source == PluginSource::Installed {
        let installed = installed_plugins_dir(data_dir).join(plugin_id);
        if installed.exists() {
            let _ = fs::remove_dir_all(&installed);
        }
    }
    if remove_data {
        let pdata = plugin_data_dir(data_dir, plugin_id);
        if pdata.exists() {
            let _ = fs::remove_dir_all(&pdata);
        }
    }
    Ok(removed)
}

/// Scan a bundled-plugins directory and map each bundled plugin ID to its `.vlxplugin` archive path.
pub fn list_bundled_archives(bundled_dir: &Path) -> BTreeMap<String, PathBuf> {
    let mut map = BTreeMap::new();
    let Ok(entries) = fs::read_dir(bundled_dir) else {
        return map;
    };
    let mut archives: Vec<PathBuf> = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.is_file()
                && path
                    .extension()
                    .and_then(|ext| ext.to_str())
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("vlxplugin"))
        })
        .collect();
    archives.sort();
    for archive_path in archives {
        if let Ok(plugin_id) = peek_archive_plugin_id(&archive_path) {
            map.insert(plugin_id, archive_path);
        }
    }
    map
}

/// Restore a single built-in plugin from its bundled `.vlxplugin` archive, replacing any Dev link
/// while preserving the plugin's user data directory.
pub fn restore_bundled_plugin(
    data_dir: &Path,
    bundled_dir: &Path,
    plugin_id: &str,
    before_replace: impl FnOnce(&str),
) -> Result<(PluginRecord, PluginManifest), String> {
    if !is_valid_plugin_id(plugin_id) {
        return Err(format!("Invalid plugin id: '{plugin_id}'"));
    }
    let archives = list_bundled_archives(bundled_dir);
    let archive_path = archives
        .get(plugin_id)
        .ok_or_else(|| format!("Bundled archive for plugin '{plugin_id}' was not found."))?;
    let archive_sha = compute_file_sha256(archive_path)?;
    let (mut record, manifest) = install_archive(data_dir, archive_path, before_replace)?;
    let mut updated_reg = load_registry(data_dir)?;
    record.source = PluginSource::Bundled;
    record.enabled = true;
    record.bundled_sha256 = Some(archive_sha);
    updated_reg.plugins.insert(record.id.clone(), record.clone());
    save_registry(data_dir, &updated_reg)?;
    Ok((record, manifest))
}

/// Synchronize built-in `.vlxplugin` archives shipped with VelaTerm (e.g. slim `vlx-audit`)
/// into the user's installed plugins directory on startup:
/// - Fresh install or upgrade: extracts and keeps the plugin enabled as `PluginSource::Bundled`
///   whenever the bundled archive SHA-256 changes or the installed copy is missing.
/// - Developer link (`PluginSource::Dev`): never overwritten so local development works seamlessly.
pub fn sync_bundled_plugins(
    data_dir: &Path,
    bundled_dir: &Path,
    before_replace: impl Fn(&str),
) -> Result<Vec<String>, String> {
    if !bundled_dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut archives: Vec<PathBuf> = fs::read_dir(bundled_dir)
        .map_err(|e| format!("Failed reading bundled plugins dir {}: {e}", bundled_dir.display()))?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.is_file()
                && path
                    .extension()
                    .and_then(|ext| ext.to_str())
                    .is_some_and(|ext| ext.eq_ignore_ascii_case("vlxplugin"))
        })
        .collect();
    archives.sort();

    let mut synced = Vec::new();
    for archive_path in archives {
        let archive_sha = compute_file_sha256(&archive_path)?;
        let plugin_id = peek_archive_plugin_id(&archive_path)?;

        let reg = load_registry(data_dir)?;
        if let Some(existing) = reg.plugins.get(&plugin_id) {
            if existing.source == PluginSource::Dev {
                continue;
            }
            if existing.source == PluginSource::Bundled
                && existing.enabled
                && existing.bundled_sha256.as_deref() == Some(archive_sha.as_str())
                && Path::new(&existing.path).join("manifest.json").is_file()
            {
                continue;
            }
        }

        let (mut record, _manifest) = install_archive(data_dir, &archive_path, |id| before_replace(id))?;
        let mut updated_reg = load_registry(data_dir)?;
        record.source = PluginSource::Bundled;
        record.enabled = true;
        record.bundled_sha256 = Some(archive_sha);
        updated_reg.plugins.insert(record.id.clone(), record.clone());
        save_registry(data_dir, &updated_reg)?;
        synced.push(record.id);
    }
    Ok(synced)
}

/// Demote persisted `PluginSource::Bundled` records whose archive is no longer shipped with the
/// application back to `PluginSource::Installed`, so users can freely disable or uninstall them.
pub fn reconcile_removed_bundled_plugins(
    data_dir: &Path,
    bundled_archives: &BTreeMap<String, PathBuf>,
) -> Result<Vec<String>, String> {
    let mut reg = load_registry(data_dir)?;
    let mut demoted = Vec::new();
    for (id, rec) in reg.plugins.iter_mut() {
        if rec.source == PluginSource::Bundled && !bundled_archives.contains_key(id) {
            rec.source = PluginSource::Installed;
            rec.bundled_sha256 = None;
            demoted.push(id.clone());
        }
    }
    if !demoted.is_empty() {
        save_registry(data_dir, &reg)?;
    }
    Ok(demoted)
}

fn compute_file_sha256(path: &Path) -> Result<String, String> {
    let mut file = File::open(path)
        .map_err(|e| format!("Failed opening bundled plugin {}: {e}", path.display()))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

fn peek_archive_plugin_id(archive_path: &Path) -> Result<String, String> {
    let file = File::open(archive_path)
        .map_err(|e| format!("Failed opening archive {}: {e}", archive_path.display()))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|e| format!("Invalid zip plugin archive {}: {e}", archive_path.display()))?;
    for idx in 0..archive.len() {
        let entry = archive.by_index(idx).map_err(|e| e.to_string())?;
        let Some(enclosed) = entry.enclosed_name().map(PathBuf::from) else {
            continue;
        };
        let depth = enclosed.components().count();
        let is_manifest = enclosed
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|n| n == "manifest.json");
        if is_manifest && depth <= 2 {
            let mut raw = String::new();
            entry
                .take(128 * 1024)
                .read_to_string(&mut raw)
                .map_err(|e| format!("Failed reading manifest.json from archive: {e}"))?;
            let parsed: serde_json::Value = serde_json::from_str(&raw)
                .map_err(|e| format!("Invalid manifest.json in archive: {e}"))?;
            let id = parsed
                .get("id")
                .and_then(serde_json::Value::as_str)
                .map(str::trim)
                .filter(|s| is_valid_plugin_id(s))
                .ok_or_else(|| "Missing or invalid plugin id in bundled manifest.json".to_string())?;
            return Ok(id.to_string());
        }
    }
    Err(format!(
        "Bundled plugin archive missing manifest.json: {}",
        archive_path.display()
    ))
}

fn locate_plugin_root(staging: &Path) -> Result<PathBuf, String> {
    if staging.join("manifest.json").is_file() {
        return Ok(staging.to_path_buf());
    }
    let mut subdirs = Vec::new();
    for entry in fs::read_dir(staging).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if name == "__MACOSX" || name.starts_with('.') {
            continue;
        }
        if entry.path().is_dir() {
            subdirs.push(entry.path());
        }
    }
    if subdirs.len() == 1 && subdirs[0].join("manifest.json").is_file() {
        return Ok(subdirs.remove(0));
    }
    Err("Plugin archive must contain manifest.json at its root (or inside a single top-level directory).".to_string())
}

fn extract_zip_safely(archive_path: &Path, dest_dir: &Path) -> Result<(), String> {
    const MAX_ENTRIES: usize = 2048;
    const MAX_TOTAL_BYTES: u64 = 256 * 1024 * 1024;

    let file = File::open(archive_path)
        .map_err(|e| format!("Failed opening archive {}: {e}", archive_path.display()))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|e| format!("Invalid zip plugin archive: {e}"))?;
    if archive.len() > MAX_ENTRIES {
        return Err("Plugin archive contains too many entries.".to_string());
    }
    let mut total_written: u64 = 0;

    for idx in 0..archive.len() {
        let mut entry = archive.by_index(idx).map_err(|e| e.to_string())?;
        let Some(enclosed) = entry.enclosed_name().map(PathBuf::from) else {
            return Err(format!("Unsafe path in plugin archive: {}", entry.name()));
        };
        if enclosed.components().any(|c| matches!(c, Component::ParentDir | Component::RootDir | Component::Prefix(_))) {
            return Err(format!("Unsafe path in plugin archive: {}", entry.name()));
        }
        let out_path = dest_dir.join(&enclosed);
        if entry.is_dir() {
            fs::create_dir_all(&out_path).map_err(|e| e.to_string())?;
            continue;
        }
        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut out_file = File::create(&out_path).map_err(|e| e.to_string())?;
        let copied = io::copy(&mut entry, &mut out_file).map_err(|e| e.to_string())?;
        total_written = total_written.saturating_add(copied);
        if total_written > MAX_TOTAL_BYTES {
            return Err("Plugin archive exceeds maximum unpacked size (256 MB).".to_string());
        }
        #[cfg(unix)]
        if let Some(mode) = entry.unix_mode() {
            use std::os::unix::fs::PermissionsExt;
            let perm = mode & 0o777;
            if perm != 0 {
                let _ = fs::set_permissions(&out_path, fs::Permissions::from_mode(perm));
            }
        }
    }
    Ok(())
}

#[cfg(unix)]
fn ensure_backend_executable(root: &Path, manifest: &PluginManifest) {
    use std::os::unix::fs::PermissionsExt;
    if let Some(backend) = &manifest.backend {
        if let Some(rel) = backend.entry.resolve_current() {
            let path = root.join(rel);
            if path.is_file() {
                if let Ok(meta) = fs::metadata(&path) {
                    let mode = meta.permissions().mode();
                    if mode & 0o111 == 0 {
                        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(mode | 0o755));
                    }
                }
            }
        }
    }
}
