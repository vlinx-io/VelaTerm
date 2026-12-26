//! Filesystem browser for the right-hand Files tab, listing directories and previewing real content from the current
//! session cwd. Directory traversal is lazy, one level at a time.

use std::cmp::Ordering;
use std::collections::{HashMap, HashSet, VecDeque};
use std::io::Read;
use std::path::PathBuf;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

/// One direct child of a directory.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirEntryInfo {
    pub name: String,
    pub is_dir: bool,
    /// Whether the name begins with `.`, hidden by default but toggleable like a system file browser. `.git` is
    /// skipped entirely by the backend and never returned.
    pub is_hidden: bool,
    /// Git change badge (M/A/U/D/R/!) for a file or a directory's changed descendants.
    pub git_badge: Option<String>,
}

/// One node in a recursive file-name filter result, including ancestor directories required to render the tree.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchFileEntry {
    /// Path relative to the searched root using `/` separators.
    pub path: String,
    pub is_dir: bool,
    pub is_hidden: bool,
    pub git_badge: Option<String>,
}

/// Bounded recursive search result for the right-hand Files filter.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchFilesResult {
    pub entries: Vec<SearchFileEntry>,
    pub truncated: bool,
}

const SEARCH_MAX_MATCHES: usize = 500;
const SEARCH_MAX_DIRS: usize = 10_000;
const SEARCH_TIMEOUT: Duration = Duration::from_millis(2000);

/// Dependency, VCS, and cache folders whose contents are never traversed during recursive file filtering.
/// Matching directory names themselves are still reported so users can locate the folder itself.
const SEARCH_SKIPPED_DIRS: &[&str] = &[
    "node_modules", ".hg", ".svn", ".vlx-worktrees",
    "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache",
    ".next", ".nuxt", ".turbo", ".parcel-cache", ".cache",
    ".venv", "venv", ".gradle", ".tox", ".cargo",
];

/// Build-output and vendor folders scanned only after all primary source directories finish.
const SEARCH_DEFERRED_DIRS: &[&str] = &[
    "target", "dist", "build", "out", "vendor", "coverage",
];

fn entry_is_hidden(name: &str, ent: &std::fs::DirEntry) -> bool {
    name.starts_with('.') || has_hidden_attribute(ent)
}

fn entry_kind(ent: &std::fs::DirEntry) -> (bool, bool) {
    match ent.file_type() {
        // DirEntry::file_type does not follow symlinks. Path::is_dir lets directory links remain expandable and
        // selectable while file links and broken links remain non-directories.
        Ok(ft) if ft.is_symlink() => (ent.path().is_dir(), true),
        Ok(ft) => (ft.is_dir(), false),
        Err(_) => (ent.path().is_dir(), false),
    }
}

/// Strip a single leading `/` before a Windows drive letter (`/F:/dev/...` or `/F:\dev\...` -> `F:/dev/...`).
///
/// File URIs, web-style paths, and some agent tool links produce `/F:/...`, which fails Windows
/// file APIs with `os error 123` (invalid filename/volume syntax) if passed verbatim.
#[cfg(any(windows, test))]
pub fn normalize_windows_drive_path(path: &str) -> &str {
    let bytes = path.as_bytes();
    if bytes.len() >= 4
        && bytes[0] == b'/'
        && bytes[1].is_ascii_alphabetic()
        && bytes[2] == b':'
        && (bytes[3] == b'/' || bytes[3] == b'\\')
    {
        &path[1..]
    } else {
        path
    }
}

/// Normalize caller-supplied filesystem paths on Windows while leaving Unix paths untouched.
pub(crate) fn resolve_fs_path(path: &str) -> &str {
    #[cfg(windows)]
    {
        normalize_windows_drive_path(path)
    }
    #[cfg(not(windows))]
    {
        path
    }
}

/// Lists direct children with directories (including symlinks to directories) first, then case-insensitive names,
/// skipping `.git`. Dotfiles are returned with `is_hidden`. Changed files and directories receive Git badges; non-repositories
/// produce none.
pub fn list_dir(path: &str) -> Result<Vec<DirEntryInfo>, String> {
    let path = resolve_fs_path(path);
    let badges = git_badges_under(path)?;

    let mut entries: Vec<DirEntryInfo> = Vec::new();
    let rd = std::fs::read_dir(path).map_err(|e| format!("Failed to read directory: {e}"))?;
    for ent in rd.flatten() {
        let name = ent.file_name().to_string_lossy().to_string();
        if name == ".git" {
            continue;
        }
        let is_hidden = entry_is_hidden(&name, &ent);
        let (is_dir, _) = entry_kind(&ent);
        let git_badge = badges.get(&name).cloned();
        entries.push(DirEntryInfo {
            name,
            is_dir,
            is_hidden,
            git_badge,
        });
    }

    entries.sort_by(|a, b| match (a.is_dir, b.is_dir) {
        (true, false) => Ordering::Less,
        (false, true) => Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });
    Ok(entries)
}

fn matches_search_query(name: &str, rel_path: &str, query: &str, is_path_query: bool) -> bool {
    if is_path_query {
        let rel_lower = rel_path.to_lowercase();
        if rel_lower.contains(query) {
            return true;
        }
        query.starts_with('/') && format!("/{rel_lower}").contains(query)
    } else {
        name.to_lowercase().contains(query)
    }
}

/// Recursively finds files and folders below `path` matching `query`, including ancestor directories needed to render
/// the matching paths as a tree. Skips `.git`, avoids following symlinked directories, skips dependency/cache folders,
/// and enforces match, directory, and wall-clock bounds so large workspaces stay responsive.
pub fn search_files(path: &str, query: &str, include_hidden: bool) -> Result<SearchFilesResult, String> {
    let path = resolve_fs_path(path);
    search_files_with_limits(path, query, include_hidden, SEARCH_MAX_MATCHES, SEARCH_MAX_DIRS, SEARCH_TIMEOUT)
}

fn search_files_with_limits(
    path: &str,
    query: &str,
    include_hidden: bool,
    max_matches: usize,
    max_dirs: usize,
    timeout: Duration,
) -> Result<SearchFilesResult, String> {
    // Verify the searched root itself is readable before any early return, matching `list_dir`.
    let root_rd = std::fs::read_dir(path).map_err(|e| format!("Failed to read directory: {e}"))?;
    let normalized = query.trim().replace('\\', "/").to_lowercase();
    if normalized.is_empty() || normalized.chars().all(|c| c == '/') {
        return Ok(SearchFilesResult { entries: Vec::new(), truncated: false });
    }
    let is_path_query = normalized.contains('/');
    let badges = git_badges_under(path)?;

    let started = Instant::now();
    let mut primary_queue: VecDeque<(PathBuf, String, Option<std::fs::ReadDir>)> =
        VecDeque::from([(PathBuf::from(path), String::new(), Some(root_rd))]);
    let mut deferred_queue: VecDeque<(PathBuf, String)> = VecDeque::new();
    let mut dir_hidden: HashMap<String, bool> = HashMap::new();
    let mut matches: Vec<SearchFileEntry> = Vec::new();
    let mut visited_dirs = 0usize;
    let mut hit_match_cap = false;

    while visited_dirs < max_dirs && started.elapsed() < timeout && !hit_match_cap {
        let (dir_path, rel_dir, preopened) = if let Some(item) = primary_queue.pop_front() {
            item
        } else if let Some((deferred_path, deferred_rel)) = deferred_queue.pop_front() {
            (deferred_path, deferred_rel, None)
        } else {
            break;
        };
        visited_dirs += 1;
        let rd = match preopened {
            Some(rd) => rd,
            None => match std::fs::read_dir(&dir_path) {
                Ok(rd) => rd,
                Err(_) => continue,
            },
        };

        let mut children: Vec<(String, bool, bool, bool, PathBuf)> = Vec::new();
        for ent in rd.flatten() {
            let name = ent.file_name().to_string_lossy().to_string();
            if name == ".git" {
                continue;
            }
            let is_hidden = entry_is_hidden(&name, &ent);
            if !include_hidden && is_hidden {
                continue;
            }
            let (is_dir, is_symlink) = entry_kind(&ent);
            children.push((name, is_dir, is_symlink, is_hidden, ent.path()));
        }
        children.sort_by(|a, b| match (a.1, b.1) {
            (true, false) => Ordering::Less,
            (false, true) => Ordering::Greater,
            _ => a.0.to_lowercase().cmp(&b.0.to_lowercase()),
        });

        for (name, is_dir, is_symlink, is_hidden, child_path) in children {
            let rel = if rel_dir.is_empty() {
                name.clone()
            } else {
                format!("{rel_dir}/{name}")
            };
            if matches_search_query(&name, &rel, &normalized, is_path_query) {
                if matches.len() >= max_matches {
                    hit_match_cap = true;
                    break;
                }
                matches.push(SearchFileEntry {
                    path: rel.clone(),
                    is_dir,
                    is_hidden,
                    git_badge: badges.get(&rel).cloned(),
                });
            }
            if is_dir && !is_symlink {
                let is_cached_dir = child_path.join("CACHEDIR.TAG").symlink_metadata().is_ok();
                if SEARCH_SKIPPED_DIRS.contains(&name.as_str()) || is_cached_dir {
                    continue;
                }
                dir_hidden.insert(rel.clone(), is_hidden);
                if SEARCH_DEFERRED_DIRS.contains(&name.as_str()) {
                    deferred_queue.push_back((child_path, rel));
                } else {
                    primary_queue.push_back((child_path, rel, None));
                }
            }
        }
    }

    let truncated = hit_match_cap || !primary_queue.is_empty() || !deferred_queue.is_empty();
    let mut entries = Vec::with_capacity(matches.len());
    let mut seen = HashSet::new();
    for m in matches {
        let mut cursor = 0usize;
        while let Some(slash) = m.path[cursor..].find('/') {
            let end = cursor + slash;
            let ancestor = &m.path[..end];
            if seen.insert(ancestor.to_string()) {
                entries.push(SearchFileEntry {
                    path: ancestor.to_string(),
                    is_dir: true,
                    is_hidden: *dir_hidden.get(ancestor).unwrap_or(&false),
                    git_badge: badges.get(ancestor).cloned(),
                });
            }
            cursor = end + 1;
        }
        if seen.insert(m.path.clone()) {
            entries.push(m);
        }
    }

    Ok(SearchFilesResult { entries, truncated })
}

fn badge_priority(badge: &str) -> u8 {
    match badge { "!" => 6, "M" => 5, "D" => 4, "R" => 3, "A" => 2, _ => 1 }
}

fn set_badge(map: &mut HashMap<String, String>, key: String, mark: &str) {
    let previous = map.entry(key).or_insert_with(|| mark.to_string());
    if badge_priority(mark) > badge_priority(previous) {
        *previous = mark.to_string();
    }
}

/// Resolve root-relative porcelain paths against `path`, keyed by `/`-separated relative paths
/// including every ancestor directory. The backend owns badge precedence; clients only display these decorations.
fn git_badges_under(path: &str) -> Result<HashMap<String, String>, String> {
    let mut map = HashMap::new();
    let out = crate::host::command("git")
        .args(["--no-optional-locks", "-C", path, "rev-parse", "--show-toplevel"])
        .output();
    let out = match out {
        Ok(o) if o.status.success() => o,
        _ => return Ok(map),
    };
    let root = std::fs::canonicalize(String::from_utf8_lossy(&out.stdout).trim_end_matches(['\n', '\r']))
        .map_err(|e| format!("Failed to resolve Git root: {e}"))?;
    let directory = std::fs::canonicalize(path).map_err(|e| format!("Failed to resolve directory: {e}"))?;
    let rel_parts = |relative: &str| -> Option<Vec<String>> {
        let trimmed = relative.trim_end_matches('/');
        if trimmed.is_empty() {
            return None;
        }
        let absolute = root.join(trimmed);
        let local = absolute.strip_prefix(&directory).ok()?;
        let parts: Vec<String> = local
            .components()
            .filter_map(|c| match c {
                std::path::Component::Normal(s) => Some(s.to_string_lossy().into_owned()),
                _ => None,
            })
            .collect();
        (!parts.is_empty()).then_some(parts)
    };
    for entry in crate::git::path_status(path, true)? {
        let badge = crate::git::status_badge(&entry.xy);
        let destination = rel_parts(&entry.path);
        let source = entry.original_path.as_deref()
            .filter(|_| entry.xy.contains('R'))
            .and_then(&rel_parts);
        if let Some(ref dest) = destination {
            let mut prefix = String::new();
            for part in dest {
                if !prefix.is_empty() { prefix.push('/'); }
                prefix.push_str(part);
                set_badge(&mut map, prefix.clone(), badge);
            }
        }
        if let Some(ref src) = source {
            // Only source ancestors below the lowest common directory with destination carry "D";
            // a rename inside one directory keeps "R" on that shared parent.
            let common = destination.as_ref()
                .map(|dest| src.iter().zip(dest.iter()).take_while(|(a, b)| a == b).count())
                .unwrap_or(0);
            let mut prefix = String::new();
            for (idx, part) in src[..src.len().saturating_sub(1)].iter().enumerate() {
                if !prefix.is_empty() { prefix.push('/'); }
                prefix.push_str(part);
                if idx >= common {
                    set_badge(&mut map, prefix.clone(), "D");
                }
            }
        }
    }
    Ok(map)
}

#[cfg(test)]
mod git_badge_tests {
    use super::*;

    struct Repository(std::path::PathBuf);
    impl Drop for Repository {
        fn drop(&mut self) { let _ = std::fs::remove_dir_all(&self.0); }
    }
    fn git(path: &std::path::Path, args: &[&str]) {
        let result = crate::host::command("git").arg("-C").arg(path).args(args).output().unwrap();
        assert!(result.status.success(), "Git command failed: {:?}", args);
    }

    /// Nested paths, Unicode, literal arrows, renames, and untracked descendants get real badges.
    #[test]
    fn nested_file_and_directory_decorations() {
        let repo = Repository(std::env::temp_dir().join(format!("vlx-files-badges-{}", uuid::Uuid::new_v4())));
        let root = &repo.0;
        let src = root.join("src");
        std::fs::create_dir_all(&src).unwrap();
        git(root, &["init"]);
        git(root, &["config", "user.name", "Test"]);
        git(root, &["config", "user.email", "test@example.test"]);
        std::fs::write(src.join("文件 -> note.txt"), "original\n").unwrap();
        std::fs::write(src.join("old.txt"), "rename\n").unwrap();
        git(root, &["add", "."]);
        git(root, &["commit", "-m", "Initial"]);
        std::fs::write(src.join("文件 -> note.txt"), "changed\n").unwrap();
        git(root, &["mv", "src/old.txt", "src/new.txt"]);
        std::fs::create_dir_all(src.join("untracked")).unwrap();
        std::fs::write(src.join("untracked/deep.txt"), "new\n").unwrap();
        let top = list_dir(&root.to_string_lossy()).unwrap();
        assert_eq!(top.iter().find(|e| e.name == "src").unwrap().git_badge.as_deref(), Some("M"));
        let entries = list_dir(&src.to_string_lossy()).unwrap();
        let badge = |name: &str| entries.iter().find(|e| e.name == name).unwrap().git_badge.as_deref();
        assert_eq!(badge("文件 -> note.txt"), Some("M"));
        assert_eq!(badge("new.txt"), Some("R"));
        assert_eq!(badge("untracked"), Some("U"));
        let nested = list_dir(&src.join("untracked").to_string_lossy()).unwrap();
        assert_eq!(nested[0].git_badge.as_deref(), Some("U"));
        let changes = crate::git::changed_files(&src.to_string_lossy()).unwrap();
        assert!(changes.iter().any(|f| f.path == "src/文件 -> note.txt"));
        git(root, &["restore", "src/文件 -> note.txt"]);
        let clean = list_dir(&src.to_string_lossy()).unwrap();
        assert_eq!(clean.iter().find(|e| e.name == "文件 -> note.txt").unwrap().git_badge, None);
        let renamed = list_dir(&root.to_string_lossy()).unwrap();
        assert_eq!(renamed.iter().find(|e| e.name == "src").unwrap().git_badge.as_deref(), Some("R"));
        std::fs::create_dir_all(root.join("destination")).unwrap();
        git(root, &["mv", "src/new.txt", "destination/new.txt"]);
        let moved = list_dir(&root.to_string_lossy()).unwrap();
        assert_eq!(moved.iter().find(|e| e.name == "src").unwrap().git_badge.as_deref(), Some("D"));
        assert_eq!(moved.iter().find(|e| e.name == "destination").unwrap().git_badge.as_deref(), Some("R"));
    }

    #[test]
    fn search_files_includes_nested_matches_ancestors_and_git_badges() {
        let repo = Repository(std::env::temp_dir().join(format!("vlx-files-search-badges-{}", uuid::Uuid::new_v4())));
        let root = &repo.0;
        let nested = root.join("src/nested/deep");
        std::fs::create_dir_all(&nested).unwrap();
        std::fs::write(nested.join("target_item.rs"), "fn a() {}\n").unwrap();
        std::fs::write(root.join("src/other.rs"), "fn b() {}\n").unwrap();
        git(root, &["init"]);
        git(root, &["config", "user.name", "Test"]);
        git(root, &["config", "user.email", "test@example.test"]);
        git(root, &["add", "."]);
        git(root, &["commit", "-m", "Initial"]);
        std::fs::write(nested.join("target_item.rs"), "fn a() { let x = 1; }\n").unwrap();

        let res = search_files(&root.to_string_lossy(), "target_item", false).unwrap();
        assert!(!res.truncated);
        let paths: Vec<&str> = res.entries.iter().map(|e| e.path.as_str()).collect();
        assert_eq!(
            paths,
            vec!["src", "src/nested", "src/nested/deep", "src/nested/deep/target_item.rs"]
        );
        for entry in &res.entries {
            assert_eq!(entry.git_badge.as_deref(), Some("M"), "missing M badge on {}", entry.path);
        }
    }
}

/// File preview loaded when a file is selected in the right pane.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FilePreview {
    /// Text content, empty for binary files.
    pub content: String,
    /// Whether content exceeded the read limit and was truncated.
    pub truncated: bool,
    /// Whether the file is binary and should not display content.
    pub binary: bool,
}

/// Reads up to 64 KB for preview; NUL-containing files are treated as binary and not displayed.
pub fn read_preview(path: &str) -> Result<FilePreview, String> {
    let path = resolve_fs_path(path);
    const MAX: usize = 64 * 1024;
    let f = std::fs::File::open(path).map_err(|e| format!("Failed to open file: {e}"))?;
    let mut bytes = Vec::new();
    f.take((MAX as u64) + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("Failed to read file: {e}"))?;
    let truncated = bytes.len() > MAX;
    bytes.truncate(MAX);
    let binary = bytes.contains(&0);
    if binary {
        return Ok(FilePreview {
            content: String::new(),
            truncated,
            binary: true,
        });
    }
    Ok(FilePreview {
        content: String::from_utf8_lossy(&bytes).to_string(),
        truncated,
        binary: false,
    })
}

// Directory-tree create, rename/move, and delete operations for Files controls.

/// Creates an empty file at an absolute path, erroring if it exists and never overwriting.
pub fn create_file(path: &str) -> Result<(), String> {
    let path = resolve_fs_path(path);
    use std::io::ErrorKind;
    // create_new(true) guarantees failure rather than overwrite when the file exists.
    match std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
    {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == ErrorKind::AlreadyExists => {
            Err("A file or folder with this name already exists".to_string())
        }
        Err(e) => Err(format!("Failed to create file: {e}")),
    }
}

/// Windows marks entries such as `AppData` and `NTUSER.DAT` hidden by attribute rather than by a leading dot.
#[cfg(windows)]
fn has_hidden_attribute(ent: &std::fs::DirEntry) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
    ent.metadata().map(|m| m.file_attributes() & FILE_ATTRIBUTE_HIDDEN != 0).unwrap_or(false)
}

#[cfg(not(windows))]
fn has_hidden_attribute(_ent: &std::fs::DirEntry) -> bool {
    false
}

/// File-system roots offered by the server folder picker, with the host OS so the client can choose path
/// syntax and labels: mounted drive roots such as `C:\` on Windows, `/` everywhere else.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsRoots {
    pub os: &'static str,
    pub host_name: Option<String>,
    pub home: Option<String>,
    pub roots: Vec<String>,
}

pub fn list_roots() -> FsRoots {
    #[cfg(windows)]
    let roots = (b'A'..=b'Z')
        .map(|letter| format!("{}:\\", letter as char))
        .filter(|root| std::path::Path::new(root).is_dir())
        .collect();
    #[cfg(not(windows))]
    let roots = vec!["/".to_string()];
    FsRoots {
        os: std::env::consts::OS,
        host_name: sysinfo::System::host_name(),
        home: crate::host::home_dir().map(|p| p.to_string_lossy().to_string()),
        roots,
    }
}

/// Validate a single child name on the executing host; UI checks never replace this rule.
pub fn validate_child_name(name: &str) -> Result<(), String> {
    if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\')
        || name.chars().any(|c| c == '\0' || c.is_control()) {
        return Err("Enter a single file or folder name without path separators".to_string());
    }
    #[cfg(windows)]
    {
        let stem = name.split('.').next().unwrap_or(name).to_ascii_uppercase();
        let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
            || (stem.len() == 4 && (stem.starts_with("COM") || stem.starts_with("LPT"))
                && matches!(stem.as_bytes()[3], b'1'..=b'9'));
        if reserved || name.ends_with('.') || name.ends_with(' ')
            || name.chars().any(|c| matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*')) {
            return Err("This name is not valid on Windows".to_string());
        }
    }
    Ok(())
}

/// Read-only preview for project forms and Save As. Paths and default names come from this host.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DestinationPreview {
    pub parent: String,
    pub name: String,
    pub path: String,
    pub problem: Option<&'static str>,
    pub field: Option<&'static str>,
    pub existing_kind: Option<&'static str>,
}

pub fn preview_destination(parent: &str, name: Option<&str>, repository: Option<&str>) -> DestinationPreview {
    let name = name.map(str::trim).map(str::to_string)
        .unwrap_or_else(|| repository.and_then(crate::git::derive_clone_dir_name).unwrap_or_default());
    let input = parent.trim();
    let expanded = if input == "~" || input.starts_with("~/") || input.starts_with("~\\") {
        crate::host::home_dir().map(|home| if input == "~" { home } else { home.join(&input[2..]) })
            .unwrap_or_else(|| std::path::PathBuf::from(input))
    } else {
        std::path::PathBuf::from(input)
    };
    let mut result = DestinationPreview {
        parent: expanded.to_string_lossy().to_string(), name,
        path: String::new(), problem: None, field: None, existing_kind: None,
    };
    let fail = |result: &mut DestinationPreview, problem, field| {
        result.problem = Some(problem);
        result.field = Some(field);
    };
    if input.is_empty() {
        fail(&mut result, "emptyParent", "location");
        return result;
    }
    if !expanded.is_absolute() {
        fail(&mut result, "notAbsolute", "location");
        return result;
    }
    if result.name.is_empty() {
        fail(&mut result, "emptyName", "name");
        return result;
    }
    if validate_child_name(&result.name).is_err() {
        fail(&mut result, "invalidName", "name");
        return result;
    }
    // Canonicalization resolves `..` and symlinks before displaying the exact path that will be submitted.
    let canonical = match std::fs::canonicalize(&expanded) {
        Ok(path) if path.is_dir() && std::fs::read_dir(&path).is_ok() => path,
        _ => {
            fail(&mut result, "missingParent", "location");
            return result;
        }
    };
    let display = canonical.to_string_lossy().to_string();
    #[cfg(windows)]
    let display = display.strip_prefix("\\\\?\\UNC\\").map(|p| format!("\\\\{p}"))
        .or_else(|| display.strip_prefix("\\\\?\\").map(str::to_string)).unwrap_or(display);
    result.parent = display;
    let target = std::path::Path::new(&result.parent).join(&result.name);
    result.path = target.to_string_lossy().to_string();
    match std::fs::symlink_metadata(&target) {
        Ok(_) => result.existing_kind = Some(if target.is_dir() { "directory" } else { "file" }),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => {},
        Err(_) => fail(&mut result, "unavailable", "location"),
    }
    result
}

/// Creates one directory level at an absolute path; errors if it exists or its parent is missing.
pub fn create_dir(path: &str) -> Result<(), String> {
    let path = resolve_fs_path(path);
    use std::io::ErrorKind;
    match std::fs::create_dir(path) {
        Ok(_) => Ok(()),
        Err(e) if e.kind() == ErrorKind::AlreadyExists => {
            Err("A file or folder with this name already exists".to_string())
        }
        Err(e) => Err(format!("Failed to create folder: {e}")),
    }
}

/// Renames/moves a file or directory. Explicitly reject an existing destination because Unix `std::fs::rename`
/// would silently overwrite a same-named file.
pub fn rename_path(from: &str, to: &str) -> Result<(), String> {
    let from = resolve_fs_path(from);
    let to = resolve_fs_path(to);
    if std::path::Path::new(to).exists() {
        return Err("A file or folder with this name already exists".to_string());
    }
    std::fs::rename(from, to).map_err(|e| format!("Failed to rename: {e}"))
}

/// Deletes a file or recursively deletes a directory. symlink_metadata ensures links themselves are removed without
/// following and deleting target directory contents.
pub fn delete_path(path: &str) -> Result<(), String> {
    let path = resolve_fs_path(path);
    let meta = std::fs::symlink_metadata(path).map_err(|e| format!("Failed to read path: {e}"))?;
    if meta.is_dir() {
        std::fs::remove_dir_all(path).map_err(|e| format!("Failed to delete folder: {e}"))
    } else {
        std::fs::remove_file(path).map_err(|e| format!("Failed to delete file: {e}"))
    }
}

/// Copies files and folders dropped from the OS file manager into `dir`, returning the paths created.
///
/// Nothing is ever overwritten: a name already taken in `dir` gets a ` (2)`, ` (3)`… suffix before its
/// extension, the way file managers keep both. A source that already sits directly in `dir` is skipped, since
/// dragging a file back onto its own folder is almost always a slip rather than a request for a duplicate.
/// Copying stops at the first failure; whatever was copied before it stays and is listed in the error.
pub fn copy_into_dir(sources: &[String], dir: &str) -> Result<Vec<String>, String> {
    use std::path::Path;
    let dir_path = Path::new(dir);
    if !dir_path.is_dir() {
        return Err("The destination folder does not exist".to_string());
    }
    let dir_real = dir_path.canonicalize().map_err(|e| format!("Failed to read destination folder: {e}"))?;
    let mut created = Vec::new();
    for source in sources {
        let src = Path::new(source);
        let result = (|| {
            let meta = std::fs::symlink_metadata(src).map_err(|e| format!("Failed to read {source}: {e}"))?;
            let name = src.file_name().ok_or_else(|| format!("Cannot copy {source}"))?;
            let src_real = src.canonicalize().unwrap_or_else(|_| src.to_path_buf());
            if src_real.parent() == Some(dir_real.as_path()) {
                return Ok(None);
            }
            if meta.is_dir() && dir_real.starts_with(&src_real) {
                return Err("Cannot copy a folder into itself".to_string());
            }
            let dest = unique_destination(dir_path, name);
            copy_entry(src, &dest, &meta).map_err(|e| format!("Failed to copy {source}: {e}"))?;
            Ok(Some(dest.to_string_lossy().into_owned()))
        })();
        match result {
            Ok(Some(dest)) => created.push(dest),
            Ok(None) => {}
            Err(e) if created.is_empty() => return Err(e),
            Err(e) => return Err(format!("{e} (copied before the failure: {})", created.join(", "))),
        }
    }
    Ok(created)
}

/// First free path for `name` in `dir`: the name itself, then `stem (2).ext`, `stem (3).ext`, and so on.
fn unique_destination(dir: &std::path::Path, name: &std::ffi::OsStr) -> std::path::PathBuf {
    let first = dir.join(name);
    if std::fs::symlink_metadata(&first).is_err() {
        return first;
    }
    let as_path = std::path::Path::new(name);
    let stem = as_path.file_stem().unwrap_or(name).to_string_lossy();
    let ext = as_path.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    (2u32..)
        .map(|n| dir.join(format!("{stem} ({n}){ext}")))
        .find(|p| std::fs::symlink_metadata(p).is_err())
        .expect("an unused name exists")
}

/// Copies one file, folder (recursively), or symlink to a destination that must not exist yet.
fn copy_entry(src: &std::path::Path, dest: &std::path::Path, meta: &std::fs::Metadata) -> std::io::Result<()> {
    if meta.file_type().is_symlink() {
        // Recreate the link itself on Unix; Windows needs privileges for that, so copy what it points to.
        #[cfg(unix)]
        return std::os::unix::fs::symlink(std::fs::read_link(src)?, dest);
        #[cfg(not(unix))]
        {
            let target = std::fs::metadata(src)?;
            return copy_entry_followed(src, dest, &target);
        }
    }
    copy_entry_followed(src, dest, meta)
}

fn copy_entry_followed(src: &std::path::Path, dest: &std::path::Path, meta: &std::fs::Metadata) -> std::io::Result<()> {
    if meta.is_dir() {
        std::fs::create_dir(dest)?;
        for entry in std::fs::read_dir(src)? {
            let entry = entry?;
            copy_entry(&entry.path(), &dest.join(entry.file_name()), &entry.metadata()?)?;
        }
        return Ok(());
    }
    // create_new refuses an existing destination, so a file that appeared since the name was chosen survives.
    let mut out = std::fs::OpenOptions::new().write(true).create_new(true).open(dest)?;
    std::io::copy(&mut std::fs::File::open(src)?, &mut out)?;
    std::fs::set_permissions(dest, meta.permissions())
}

// Files-panel clipboard paste (copy / move with conflict inspection and cross-volume fallback).

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PasteMode {
    Copy,
    Move,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ConflictResolution {
    Replace,
    Skip,
    KeepBoth,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum PasteItemStatus {
    Ready,
    Conflict,
    KeepBoth,
    SkipSelf,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PasteCheckItem {
    pub source: String,
    pub name: String,
    pub is_dir: bool,
    pub status: PasteItemStatus,
    pub existing_is_dir: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PasteResult {
    pub created: Vec<String>,
    pub replaced: Vec<String>,
    pub skipped: Vec<String>,
}

struct PreparedSource {
    raw: String,
    path: std::path::PathBuf,
    meta: std::fs::Metadata,
    name: std::ffi::OsString,
    real: std::path::PathBuf,
    same_parent: bool,
    is_dir: bool,
}

fn is_cross_device(err: &std::io::Error) -> bool {
    if err.kind() == std::io::ErrorKind::CrossesDevices {
        return true;
    }
    #[cfg(windows)]
    if err.raw_os_error() == Some(17) {
        return true;
    }
    #[cfg(unix)]
    if err.raw_os_error() == Some(libc::EXDEV) {
        return true;
    }
    false
}

fn prepare_paste_sources(
    sources: &[String],
    dir_real: &std::path::Path,
    mode: PasteMode,
) -> Result<Vec<PreparedSource>, String> {
    use std::path::Path;
    let mut items = Vec::with_capacity(sources.len());
    let mut seen = std::collections::HashSet::new();
    for source in sources {
        let src = Path::new(source);
        let meta = std::fs::symlink_metadata(src)
            .map_err(|e| format!("Failed to read {source}: {e}"))?;
        let name = src
            .file_name()
            .ok_or_else(|| format!("Cannot paste {source}"))?
            .to_os_string();
        let real = src.canonicalize().unwrap_or_else(|_| src.to_path_buf());
        if !seen.insert(real.clone()) {
            continue;
        }
        let is_symlink = meta.file_type().is_symlink();
        let effective_is_dir = meta.is_dir() || (is_symlink && src.is_dir());
        let checks_containment = meta.is_dir() || (cfg!(not(unix)) && effective_is_dir);
        if checks_containment && dir_real.starts_with(&real) {
            return Err(match mode {
                PasteMode::Copy => "Cannot copy a folder into itself".to_string(),
                PasteMode::Move => "Cannot move a folder into itself".to_string(),
            });
        }
        let parent_real = src.parent().and_then(|p| p.canonicalize().ok());
        let same_parent = parent_real.as_deref() == Some(dir_real);
        items.push(PreparedSource {
            raw: source.clone(),
            path: src.to_path_buf(),
            meta,
            name,
            real,
            same_parent,
            is_dir: effective_is_dir,
        });
    }
    // Drop entries whose strict ancestor folder is also in the selection so folders are not duplicated.
    let selected_dirs: Vec<std::path::PathBuf> = items
        .iter()
        .filter(|item| item.is_dir)
        .map(|item| item.real.clone())
        .collect();
    items.retain(|item| {
        !selected_dirs
            .iter()
            .any(|dir| dir != &item.real && item.real.starts_with(dir))
    });
    Ok(items)
}

fn unique_destination_for(
    dir: &std::path::Path,
    name: &std::ffi::OsStr,
    is_dir: bool,
) -> std::path::PathBuf {
    let first = dir.join(name);
    if std::fs::symlink_metadata(&first).is_err() {
        return first;
    }
    if is_dir {
        let base = name.to_string_lossy();
        return (2u32..)
            .map(|n| dir.join(format!("{base} ({n})")))
            .find(|p| std::fs::symlink_metadata(p).is_err())
            .expect("an unused name exists");
    }
    unique_destination(dir, name)
}

fn unique_temp_sibling(dir: &std::path::Path, prefix: &str) -> std::path::PathBuf {
    loop {
        let candidate = dir.join(format!("{prefix}-{}", uuid::Uuid::new_v4()));
        if std::fs::symlink_metadata(&candidate).is_err() {
            return candidate;
        }
    }
}

fn remove_entry_raw(path: &std::path::Path) -> std::io::Result<()> {
    let meta = match std::fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e),
    };
    if meta.file_type().is_symlink() {
        #[cfg(windows)]
        if path.is_dir() {
            return std::fs::remove_dir(path).or_else(|_| std::fs::remove_file(path));
        }
        return std::fs::remove_file(path);
    }
    if meta.is_dir() {
        std::fs::remove_dir_all(path)
    } else {
        std::fs::remove_file(path)
    }
}

/// Moves `src` to `dest`, falling back to staging copy + source removal when crossing volumes.
fn move_entry_with<F>(
    src: &std::path::Path,
    dest: &std::path::Path,
    meta: &std::fs::Metadata,
    mut rename_fn: F,
) -> Result<(), String>
where
    F: FnMut(&std::path::Path, &std::path::Path) -> std::io::Result<()>,
{
    match rename_fn(src, dest) {
        Ok(()) => Ok(()),
        Err(e) if is_cross_device(&e) => {
            let parent = dest
                .parent()
                .ok_or_else(|| "Destination has no parent folder".to_string())?;
            let staging = unique_temp_sibling(parent, ".vlx-move");
            if let Err(copy_err) = copy_entry(src, &staging, meta) {
                let _ = remove_entry_raw(&staging);
                return Err(format!("Failed to copy across drives: {copy_err}"));
            }
            if let Err(rename_err) = std::fs::rename(&staging, dest) {
                let _ = remove_entry_raw(&staging);
                return Err(format!("Failed to place moved item: {rename_err}"));
            }
            remove_entry_raw(src)
                .map_err(|del_err| format!("Moved item, but failed to remove source: {del_err}"))
        }
        Err(e) => Err(format!("Failed to move: {e}")),
    }
}

fn move_entry(src: &std::path::Path, dest: &std::path::Path, meta: &std::fs::Metadata) -> Result<(), String> {
    move_entry_with(src, dest, meta, |from, to| std::fs::rename(from, to))
}

fn replace_entry(
    src: &std::path::Path,
    src_real: &std::path::Path,
    dest: &std::path::Path,
    dir_path: &std::path::Path,
    meta: &std::fs::Metadata,
    mode: PasteMode,
) -> Result<(), String> {
    let dest_real = dest.canonicalize().unwrap_or_else(|_| dest.to_path_buf());
    if src_real == dest_real || src_real.starts_with(&dest_real) || dest_real.starts_with(src_real) {
        return Err("Cannot replace an item with itself or a related folder".to_string());
    }
    let staging = unique_temp_sibling(dir_path, ".vlx-paste-new");
    let mut moved_src_to_staging = false;
    match mode {
        PasteMode::Copy => {
            if let Err(e) = copy_entry(src, &staging, meta) {
                let _ = remove_entry_raw(&staging);
                return Err(format!("Failed to copy replacement: {e}"));
            }
        }
        PasteMode::Move => match std::fs::rename(src, &staging) {
            Ok(()) => moved_src_to_staging = true,
            Err(e) if is_cross_device(&e) => {
                if let Err(copy_err) = copy_entry(src, &staging, meta) {
                    let _ = remove_entry_raw(&staging);
                    return Err(format!("Failed to copy replacement across drives: {copy_err}"));
                }
            }
            Err(e) => return Err(format!("Failed to move replacement: {e}")),
        },
    }

    let backup = unique_temp_sibling(dir_path, ".vlx-paste-old");
    if let Err(e) = std::fs::rename(dest, &backup) {
        if moved_src_to_staging {
            let _ = std::fs::rename(&staging, src);
        } else {
            let _ = remove_entry_raw(&staging);
        }
        return Err(format!("Failed to replace existing item: {e}"));
    }
    if let Err(e) = std::fs::rename(&staging, dest) {
        let _ = std::fs::rename(&backup, dest);
        if moved_src_to_staging {
            let _ = std::fs::rename(&staging, src);
        } else {
            let _ = remove_entry_raw(&staging);
        }
        return Err(format!("Failed to place replacement: {e}"));
    }

    let _ = remove_entry_raw(&backup);
    if mode == PasteMode::Move && !moved_src_to_staging {
        remove_entry_raw(src)
            .map_err(|e| format!("Replaced destination, but failed to remove source: {e}"))?;
    }
    Ok(())
}

/// Inspects sources and destination before pasting so conflicts can be resolved upfront.
pub fn check_paste_into_dir(
    sources: &[String],
    dir: &str,
    mode: PasteMode,
) -> Result<Vec<PasteCheckItem>, String> {
    use std::io::ErrorKind;
    use std::path::Path;
    let dir_path = Path::new(dir);
    if !dir_path.is_dir() {
        return Err("The destination folder does not exist".to_string());
    }
    let dir_real = dir_path
        .canonicalize()
        .map_err(|e| format!("Failed to read destination folder: {e}"))?;
    let items = prepare_paste_sources(sources, &dir_real, mode)?;
    let mut plan = Vec::with_capacity(items.len());
    for item in items {
        let name_str = item.name.to_string_lossy().into_owned();
        if item.same_parent {
            let status = match mode {
                PasteMode::Move => PasteItemStatus::SkipSelf,
                PasteMode::Copy => PasteItemStatus::KeepBoth,
            };
            plan.push(PasteCheckItem {
                source: item.raw,
                name: name_str,
                is_dir: item.is_dir,
                status,
                existing_is_dir: None,
            });
            continue;
        }
        let dest = dir_path.join(&item.name);
        match std::fs::symlink_metadata(&dest) {
            Ok(existing_meta) => {
                let existing_is_dir = existing_meta.is_dir()
                    || (existing_meta.file_type().is_symlink() && dest.is_dir());
                plan.push(PasteCheckItem {
                    source: item.raw,
                    name: name_str,
                    is_dir: item.is_dir,
                    status: PasteItemStatus::Conflict,
                    existing_is_dir: Some(existing_is_dir),
                });
            }
            Err(e) if e.kind() == ErrorKind::NotFound => {
                plan.push(PasteCheckItem {
                    source: item.raw,
                    name: name_str,
                    is_dir: item.is_dir,
                    status: PasteItemStatus::Ready,
                    existing_is_dir: None,
                });
            }
            Err(e) => {
                return Err(format!("Failed to inspect destination {name_str}: {e}"));
            }
        }
    }
    Ok(plan)
}

/// Executes copy or move paste into `dir` using per-source conflict resolutions.
pub fn paste_into_dir(
    sources: &[String],
    dir: &str,
    mode: PasteMode,
    resolutions: &HashMap<String, ConflictResolution>,
) -> Result<PasteResult, String> {
    use std::io::ErrorKind;
    use std::path::Path;
    let dir_path = Path::new(dir);
    if !dir_path.is_dir() {
        return Err("The destination folder does not exist".to_string());
    }
    let dir_real = dir_path
        .canonicalize()
        .map_err(|e| format!("Failed to read destination folder: {e}"))?;
    let items = prepare_paste_sources(sources, &dir_real, mode)?;
    let mut created = Vec::new();
    let mut replaced = Vec::new();
    let mut skipped = Vec::new();

    for item in items {
        if item.same_parent {
            if mode == PasteMode::Move {
                skipped.push(item.raw);
                continue;
            }
            let dest = unique_destination_for(dir_path, &item.name, item.is_dir);
            copy_entry(&item.path, &dest, &item.meta)
                .map_err(|e| format!("Failed to copy {}: {e}", item.raw))?;
            created.push(dest.to_string_lossy().into_owned());
            continue;
        }

        let dest = dir_path.join(&item.name);
        match std::fs::symlink_metadata(&dest) {
            Ok(_) => {
                let resolution = resolutions.get(&item.raw).copied().ok_or_else(|| {
                    format!(
                        "A file or folder named \"{}\" already exists",
                        item.name.to_string_lossy()
                    )
                })?;
                match resolution {
                    ConflictResolution::Skip => {
                        skipped.push(item.raw);
                    }
                    ConflictResolution::KeepBoth => {
                        let unique = unique_destination_for(dir_path, &item.name, item.is_dir);
                        match mode {
                            PasteMode::Copy => copy_entry(&item.path, &unique, &item.meta)
                                .map_err(|e| format!("Failed to copy {}: {e}", item.raw))?,
                            PasteMode::Move => move_entry(&item.path, &unique, &item.meta)?,
                        }
                        created.push(unique.to_string_lossy().into_owned());
                    }
                    ConflictResolution::Replace => {
                        replace_entry(&item.path, &item.real, &dest, dir_path, &item.meta, mode)?;
                        replaced.push(dest.to_string_lossy().into_owned());
                    }
                }
            }
            Err(e) if e.kind() == ErrorKind::NotFound => {
                match mode {
                    PasteMode::Copy => copy_entry(&item.path, &dest, &item.meta)
                        .map_err(|e| format!("Failed to copy {}: {e}", item.raw))?,
                    PasteMode::Move => move_entry(&item.path, &dest, &item.meta)?,
                }
                created.push(dest.to_string_lossy().into_owned());
            }
            Err(e) => {
                return Err(format!("Failed to inspect destination: {e}"));
            }
        }
    }

    Ok(PasteResult {
        created,
        replaced,
        skipped,
    })
}

// Document editor read/write/stat.

/// Full editor-read limit. Larger files load only the first `EDIT_MAX` bytes as read-only to protect memory/UI.
const EDIT_MAX: u64 = 10 * 1024 * 1024;

/// Editor-read result with content, disk mtime, truncation, and real size. mtime is the optimistic-lock baseline.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TextFile {
    pub content: String,
    pub mtime_ms: u64,
    /// File exceeded `EDIT_MAX`; only a valid UTF-8 prefix was read. Frontend switches to read-only with a truncation
    /// notice and forbids saving so incomplete content cannot overwrite the remainder.
    pub truncated: bool,
    /// Real disk size used by the frontend's displayed-prefix/total notice.
    pub full_size: u64,
}

/// Write result. `conflict=true` means mtime differed and nothing was written; success returns a new baseline mtime
/// so the local save does not trigger an external-change banner.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteOutcome {
    pub conflict: bool,
    pub mtime_ms: u64,
}

/// Lightweight mtime/size stat for frontend external-change polling.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStat {
    pub mtime_ms: u64,
    pub size: u64,
}

/// Gets file mtime in Unix milliseconds.
fn mtime_ms_of(meta: &std::fs::Metadata) -> Result<u64, String> {
    let t = meta
        .modified()
        .map_err(|e| format!("Failed to read file time: {e}"))?;
    let d = t
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| format!("Invalid file time: {e}"))?;
    Ok(d.as_millis() as u64)
}

/// Reads a text document for editing, unlike the 64 KB `read_preview`.
///
/// - Up to 10 MB: read fully and allow editing.
/// - Above 10 MB: read a valid UTF-8 prefix, mark truncated, and open read-only rather than refusing all viewing.
/// - Require strict UTF-8 to prevent lossy round-trip corruption. A cut multibyte character at the truncation edge
///   may be dropped, but invalid bytes within content error.
/// - NUL bytes classify the file as binary and reject editing.
pub fn read_text_file(path: &str) -> Result<TextFile, String> {
    let path = resolve_fs_path(path);
    let meta = std::fs::metadata(path).map_err(|e| format!("Failed to read file metadata: {e}"))?;
    if !meta.is_file() {
        return Err("Not a regular file".to_string());
    }
    let full_size = meta.len();
    let truncated = full_size > EDIT_MAX;

    // Read only EDIT_MAX bytes for oversized read-only files; otherwise read the complete file.
    let bytes = if truncated {
        let mut buf = Vec::new();
        let f = std::fs::File::open(path).map_err(|e| format!("Failed to open file: {e}"))?;
        f.take(EDIT_MAX)
            .read_to_end(&mut buf)
            .map_err(|e| format!("Failed to read file: {e}"))?;
        buf
    } else {
        std::fs::read(path).map_err(|e| format!("Failed to read file: {e}"))?
    };

    if bytes.contains(&0) {
        return Err("Binary file; cannot edit as text".to_string());
    }

    let content = match std::str::from_utf8(&bytes) {
        Ok(s) => s.to_string(),
        // If truncation cuts a final multibyte character, accept the valid prefix. Other UTF-8 errors are real corruption.
        Err(e) if truncated && e.error_len().is_none() => {
            std::str::from_utf8(&bytes[..e.valid_up_to()])
                .map_err(|_| {
                    "File is not UTF-8 encoded; refusing to edit to avoid corruption".to_string()
                })?
                .to_string()
        }
        Err(_) => {
            return Err(
                "File is not UTF-8 encoded; refusing to edit to avoid corruption".to_string(),
            )
        }
    };
    // Read mtime after content to minimize the race window; optimistic locking still protects save.
    let meta = std::fs::metadata(path).map_err(|e| format!("Failed to read file metadata: {e}"))?;
    Ok(TextFile {
        content,
        mtime_ms: mtime_ms_of(&meta)?,
        truncated,
        full_size,
    })
}

/// Writes a text file with optimistic mtime locking.
///
/// When a provided expected mtime differs, do **not write** and return conflict. Frontend may confirm and retry with None.
pub fn write_text_file(
    path: &str,
    content: &str,
    expected_mtime_ms: Option<u64>,
) -> Result<WriteOutcome, String> {
    let path = resolve_fs_path(path);
    if let Some(expected) = expected_mtime_ms {
        let meta =
            std::fs::metadata(path).map_err(|e| format!("Failed to read file metadata: {e}"))?;
        let current = mtime_ms_of(&meta)?;
        if current != expected {
            return Ok(WriteOutcome {
                conflict: true,
                mtime_ms: current,
            });
        }
    }
    std::fs::write(path, content).map_err(|e| format!("Failed to write file: {e}"))?;
    let meta = std::fs::metadata(path).map_err(|e| format!("Failed to read file metadata: {e}"))?;
    Ok(WriteOutcome {
        conflict: false,
        mtime_ms: mtime_ms_of(&meta)?,
    })
}

/// Overwrites a path with arbitrary bytes for PDF and similar output, without mtime conflict detection. Shared by
/// native Tauri and Web/Electron transports.
pub fn write_bytes(path: &str, data: &[u8]) -> Result<(), String> {
    let path = resolve_fs_path(path);
    std::fs::write(path, data).map_err(|e| format!("Failed to write file: {e}"))
}

/// Appends one chunk of an upload, creating and truncating the file at offset 0.
///
/// Counterpart of `read_file_base64`: whole-file writes cannot cross the WebSocket frame limit, so an upload
/// walks the file sequentially and each call carries the offset it believes it is at. That offset must equal
/// the file's current length — a mismatch means a stale retry or a concurrent writer raced us, and silently
/// seeking would splice two different uploads into one corrupt file. Returns the new length so the caller can
/// verify its own progress accounting.
///
/// Callers upload into a temporary sibling and rename on completion, so an interrupted transfer never leaves a
/// truncated file at the destination path.
pub fn write_file_chunk(path: &str, offset: u64, data: &[u8]) -> Result<u64, String> {
    let path = resolve_fs_path(path);
    use std::io::{Seek, SeekFrom, Write};

    if data.len() as u64 > CHUNK_MAX {
        return Err(format!(
            "Chunk too large ({} bytes, limit {CHUNK_MAX})",
            data.len()
        ));
    }
    let mut f = if offset == 0 {
        // A restarted upload reuses the same temporary path, so the first chunk must discard any leftovers.
        std::fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .open(path)
            .map_err(|e| format!("Failed to create file: {e}"))?
    } else {
        let f = std::fs::OpenOptions::new()
            .write(true)
            .open(path)
            .map_err(|e| format!("Failed to open file: {e}"))?;
        let len = f
            .metadata()
            .map_err(|e| format!("Failed to read file metadata: {e}"))?
            .len();
        if len != offset {
            return Err(format!("Upload offset mismatch (file is {len}, chunk is {offset})"));
        }
        f
    };
    f.seek(SeekFrom::Start(offset))
        .map_err(|e| format!("Failed to seek file: {e}"))?;
    f.write_all(data)
        .map_err(|e| format!("Failed to write file: {e}"))?;
    Ok(offset + data.len() as u64)
}

/// Lightweight stat used by the frontend's two-second external-change poll.
pub fn stat_file(path: &str) -> Result<FileStat, String> {
    let path = resolve_fs_path(path);
    let meta = std::fs::metadata(path).map_err(|e| format!("Failed to read file metadata: {e}"))?;
    if !meta.is_file() {
        return Err("Not a regular file".to_string());
    }
    Ok(FileStat {
        mtime_ms: mtime_ms_of(&meta)?,
        size: meta.len(),
    })
}

// Chunked binary reading and writing for the image viewer and for file transfer.

/// Per-call byte ceiling for chunked binary reads and writes.
///
/// This bounds a single WebSocket message: base64 inflates payloads by a third and tokio-tungstenite defaults
/// to a 16 MiB frame, so one call must stay well under it.
const CHUNK_MAX: u64 = 8 * 1024 * 1024;

/// Whole-file ceiling for `read_file_base64`, whose caller holds the result in memory as one Blob.
///
/// Uploads are not bounded by it (they are written chunk by chunk with no whole-file read) and neither are
/// downloads, which stream over `/api/download` instead of passing through this function.
const BLOB_MAX: u64 = 50 * 1024 * 1024;

/// One `read_file_base64` chunk with base64 bytes, total size, and current mtime.
///
/// Each byte range is encoded independently, so frontend atob assembly does not require three-byte-aligned offsets.
/// Every chunk carries total size for progress and mtime for cross-chunk consistency; changed mtime triggers reread.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileChunk {
    pub base64: String,
    pub size: u64,
    pub mtime_ms: u64,
}

/// Reads `[offset, offset+max_len)` and base64-encodes it for chunked image loading.
///
/// Requires a regular file no larger than `BLOB_MAX`, with no extension restriction for future binary
/// previews. The ceiling exists because the only caller assembles the whole file in memory as one Blob;
/// downloads do not come through here at all, they stream over `/api/download`. An out-of-range offset returns
/// an empty chunk; the frontend stops after collecting `size` bytes.
pub fn read_file_base64(path: &str, offset: u64, max_len: u64) -> Result<FileChunk, String> {
    let path = resolve_fs_path(path);
    use std::io::{Seek, SeekFrom};

    let meta = std::fs::metadata(path).map_err(|e| format!("Failed to read file metadata: {e}"))?;
    if !meta.is_file() {
        return Err("Not a regular file".to_string());
    }
    let size = meta.len();
    if size > BLOB_MAX {
        return Err(format!(
            "File too large ({:.1}MB, limit 50MB)",
            size as f64 / 1024.0 / 1024.0
        ));
    }
    let mtime_ms = mtime_ms_of(&meta)?;

    let mut bytes = Vec::new();
    if offset < size {
        let mut f = std::fs::File::open(path).map_err(|e| format!("Failed to open file: {e}"))?;
        f.seek(SeekFrom::Start(offset))
            .map_err(|e| format!("Failed to seek file: {e}"))?;
        f.take(max_len.min(CHUNK_MAX))
            .read_to_end(&mut bytes)
            .map_err(|e| format!("Failed to read file: {e}"))?;
    }
    Ok(FileChunk {
        base64: crate::agent::inject::base64_encode(&bytes),
        size,
        mtime_ms,
    })
}

/// Ensure and return the shared temporary upload directory (`temp_dir()/vlx-uploads`).
pub fn upload_temp_dir() -> Result<String, String> {
    let dir = std::env::temp_dir().join("vlx-uploads");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create upload directory: {e}"))?;
    Ok(dir.to_string_lossy().to_string())
}

/// Saves a pasted/dropped image to a local temporary directory and returns its absolute path.
///
/// Browser/desktop uploads clipboard images to the server, writes the resulting path into the terminal, and lets
/// agents such as Claude read it.
///
/// Uses `temp_dir()/vlx-uploads/` for a space-free shell-safe path, random collision-free names, and system cleanup.
pub fn save_pasted_image(bytes: &[u8], ext: &str) -> Result<String, String> {
    let safe_ext = sanitize_ext(ext);
    let dir = std::env::temp_dir().join("vlx-uploads");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create upload directory: {e}"))?;
    let name = format!("{}.{}", uuid::Uuid::new_v4(), safe_ext);
    let path = dir.join(name);
    std::fs::write(&path, bytes).map_err(|e| format!("Failed to write image: {e}"))?;
    // Register for process-exit cleanup rather than relying solely on system temp cleanup.
    if let Ok(mut reg) = pasted_image_registry().lock() {
        reg.push(path.clone());
    }
    Ok(path.to_string_lossy().to_string())
}

/// Temporary images created by this process. Clean them on desktop/headless exit so Windows temp storage does not
/// grow indefinitely. Track **only this process's files** so concurrent instances never delete one another's images.
fn pasted_image_registry() -> &'static std::sync::Mutex<Vec<std::path::PathBuf>> {
    static REG: std::sync::OnceLock<std::sync::Mutex<Vec<std::path::PathBuf>>> =
        std::sync::OnceLock::new();
    REG.get_or_init(|| std::sync::Mutex::new(Vec::new()))
}

/// Deletes this process's pasted images at exit and returns the successful count. Ignore missing/busy files and clear registration.
pub fn cleanup_pasted_images() -> usize {
    let paths = match pasted_image_registry().lock() {
        Ok(mut reg) => std::mem::take(&mut *reg),
        Err(_) => return 0,
    };
    remove_all(&paths)
}

/// Deletes provided files individually, counting successes and ignoring missing/busy failures; extracted for testing.
fn remove_all(paths: &[std::path::PathBuf]) -> usize {
    paths
        .iter()
        .filter(|p| std::fs::remove_file(p).is_ok())
        .count()
}

/// Removes stale `vlx-uploads` images older than `max_age` at startup, recovering files left by crashes or forced
/// termination. Age filtering preserves images recently created by another instance. Missing directories and individual
/// deletion failures are harmless.
pub fn sweep_stale_pasted_images(max_age: std::time::Duration) -> usize {
    sweep_stale_in(&std::env::temp_dir().join("vlx-uploads"), max_age)
}

/// Deletes files under `dir` older than `max_age`; parameterized for isolated testing.
fn sweep_stale_in(dir: &std::path::Path, max_age: std::time::Duration) -> usize {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return 0;
    };
    let now = std::time::SystemTime::now();
    let mut removed = 0;
    for entry in entries.flatten() {
        let stale = entry
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| now.duration_since(t).ok())
            .is_some_and(|age| age > max_age);
        if stale && std::fs::remove_file(entry.path()).is_ok() {
            removed += 1;
        }
    }
    removed
}

/// Immediately clears **all** pasted temporary images for the settings action and returns `(count, freed bytes)`.
/// Unlike automatic cleanup, this explicit action ignores process ownership and age, clears registration, and never
/// touches document images stored in sibling `assets/` directories.
pub fn purge_pasted_images() -> (usize, u64) {
    if let Ok(mut reg) = pasted_image_registry().lock() {
        reg.clear();
    }
    let dir = std::env::temp_dir().join("vlx-uploads");
    let Ok(entries) = std::fs::read_dir(&dir) else {
        return (0, 0);
    };
    let mut removed = 0;
    let mut freed = 0u64;
    for entry in entries.flatten() {
        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        if entry.path().is_file() && std::fs::remove_file(entry.path()).is_ok() {
            removed += 1;
            freed += size;
        }
    }
    (removed, freed)
}

/// Sanitizes extensions to short alphanumeric text, falling back to png to prevent path injection.
fn sanitize_ext(ext: &str) -> String {
    let safe: String = ext
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(5)
        .collect::<String>()
        .to_ascii_lowercase();
    if safe.is_empty() {
        "png".to_string()
    } else {
        safe
    }
}

/// Saves a markdown image into a sibling **`assets/` directory** and returns `assets/<uuid>.png` for insertion.
///
/// Unlike temporary agent images, document assets persist and move with the document through Git/sharing, using a
/// relative path like Typora.
///
/// `doc_path` must be absolute. Unsaved drafts fall back to temporary storage in the frontend. Markdown references
/// always use forward slashes across platforms.
pub fn save_doc_image(doc_path: &str, bytes: &[u8], ext: &str) -> Result<String, String> {
    let safe_ext = sanitize_ext(ext);
    let assets = doc_assets_dir(doc_path)?;
    std::fs::create_dir_all(&assets).map_err(|e| format!("failed to create assets dir: {e}"))?;
    let name = format!("{}.{}", uuid::Uuid::new_v4(), safe_ext);
    std::fs::write(assets.join(&name), bytes).map_err(|e| format!("failed to write image: {e}"))?;
    Ok(format!("assets/{name}"))
}

/// The effective directory [`save_doc_image`] writes into: `<docPath parent>/assets`. Exposed so
/// callers that enforce access control (the remote data-dir ACL in web dispatch) can gate the path
/// actually written, not just the document path itself.
pub fn doc_assets_dir(doc_path: &str) -> Result<std::path::PathBuf, String> {
    let doc_path = resolve_fs_path(doc_path);
    let parent = std::path::Path::new(doc_path)
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .ok_or_else(|| {
            "document path has no parent directory, cannot locate assets dir".to_string()
        })?;
    Ok(parent.join("assets"))
}

#[cfg(test)]
mod tests {
    use super::save_pasted_image;
    use super::{read_file_base64, read_text_file, stat_file, write_text_file};

    /// Builds a uniquely named temporary test path without creating the file.
    fn tmp_path(tag: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!(
            "vlx-files-test-{}-{}-{}",
            tag,
            std::process::id(),
            uuid::Uuid::new_v4()
        ))
    }

    #[cfg(unix)]
    #[test]
    fn list_dir_follows_symlinks_when_classifying_directories() {
        use std::os::unix::fs::symlink;

        let base = tmp_path("list-symlinks");
        let target_dir = base.join("target-dir");
        let target_file = base.join("target-file");
        std::fs::create_dir_all(&target_dir).unwrap();
        std::fs::write(&target_file, "x").unwrap();
        symlink(&target_dir, base.join("link-dir")).unwrap();
        symlink(&target_file, base.join("link-file")).unwrap();
        symlink(base.join("missing"), base.join("broken-link")).unwrap();

        let entries = super::list_dir(&base.to_string_lossy()).expect("the test directory should be listable");
        let is_dir = |name: &str| {
            entries
                .iter()
                .find(|entry| entry.name == name)
                .unwrap_or_else(|| panic!("missing entry: {name}"))
                .is_dir
        };

        assert!(is_dir("link-dir"), "a symlink to a directory should be reported as a directory");
        assert!(!is_dir("link-file"), "a symlink to a file should still be reported as a file");
        assert!(!is_dir("broken-link"), "a broken symlink should not be reported as a directory");

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn read_write_round_trip() {
        let path = tmp_path("roundtrip");
        let p = path.to_string_lossy();
        std::fs::write(&path, "# Heading\nbody αβ\n").unwrap();

        let read = read_text_file(&p).expect("reading should succeed");
        assert_eq!(read.content, "# Heading\nbody αβ\n");
        assert!(read.mtime_ms > 0);

        // The correct baseline writes successfully and returns a new mtime.
        let out = write_text_file(&p, "edited content", Some(read.mtime_ms)).expect("writing should succeed");
        assert!(!out.conflict);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "edited content");
        let read2 = read_text_file(&p).unwrap();
        assert_eq!(
            read2.mtime_ms, out.mtime_ms,
            "the mtime returned by the write is the new baseline on disk"
        );
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn read_text_file_rejects_non_utf8_and_binary() {
        // Invalid UTF-8 errors rather than allowing a lossy, corrupting round trip.
        let path = tmp_path("nonutf8");
        std::fs::write(&path, [0xFFu8, 0xFE, 0x41]).unwrap();
        let err = read_text_file(&path.to_string_lossy()).unwrap_err();
        assert!(err.contains("UTF-8"), "got: {err}");
        let _ = std::fs::remove_file(&path);

        // NUL classifies the file as binary and rejects editing.
        let path = tmp_path("binary");
        std::fs::write(&path, b"abc\0def").unwrap();
        let err = read_text_file(&path.to_string_lossy()).unwrap_err();
        assert!(err.contains("Binary"), "got: {err}");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn read_text_file_truncates_oversize() {
        let path = tmp_path("oversize");
        let p = path.to_string_lossy().to_string();
        // Oversized ASCII becomes truncated read-only content, not an error or binary classification.
        let big = vec![b'a'; (super::EDIT_MAX + 1024) as usize];
        std::fs::write(&path, &big).unwrap();
        let f = read_text_file(&p).expect("exceeding the limit should truncate rather than error");
        assert!(f.truncated, "it should be marked as truncated");
        assert_eq!(f.full_size, super::EDIT_MAX + 1024, "the real file size should be returned");
        assert_eq!(
            f.content.len() as u64,
            super::EDIT_MAX,
            "the content should be cut exactly at the limit"
        );
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn read_text_file_truncates_at_utf8_boundary() {
        let path = tmp_path("oversize-utf8");
        let p = path.to_string_lossy().to_string();
        // Fill with a three-byte character so EDIT_MAX lands inside one and verify truncation backs up to a valid boundary.
        let ni = "你"; // 0xE4 0xBD 0xA0
        let count = (super::EDIT_MAX / 3 + 16) as usize;
        let big = ni.repeat(count);
        std::fs::write(&path, big.as_bytes()).unwrap();
        let f = read_text_file(&p).expect("exceeding the limit should truncate");
        assert!(f.truncated, "it should be marked as truncated");
        // Content must remain valid UTF-8, with complete characters and a byte count within the limit.
        assert_eq!(
            f.content.len() % 3,
            0,
            "it should truncate on a valid UTF-8 boundary, keeping a whole number of characters"
        );
        assert!(f.content.len() as u64 <= super::EDIT_MAX, "it must not exceed the limit");
        assert!(
            f.content.chars().all(|c| c == '你'),
            "every character in the content should be complete"
        );
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn write_text_file_detects_mtime_conflict() {
        let path = tmp_path("conflict");
        let p = path.to_string_lossy().to_string();
        std::fs::write(&path, "original content").unwrap();
        let base = read_text_file(&p).unwrap().mtime_ms;

        // Simulate an external change by rewriting and moving mtime two seconds to avoid same-millisecond ambiguity.
        let earlier = std::time::SystemTime::now() - std::time::Duration::from_secs(2);
        let f = std::fs::OpenOptions::new().write(true).open(&path).unwrap();
        f.set_modified(earlier).unwrap();
        drop(f);

        let out = write_text_file(&p, "my edit", Some(base)).expect("it should report a conflict rather than error");
        assert!(out.conflict, "a mismatched mtime counts as a conflict");
        assert_eq!(
            std::fs::read_to_string(&path).unwrap(),
            "original content",
            "nothing may be written while there is a conflict"
        );

        // No baseline represents confirmed overwrite and forces the write.
        let out = write_text_file(&p, "forced overwrite", None).unwrap();
        assert!(!out.conflict);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "forced overwrite");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn stat_file_matches_read_mtime() {
        let path = tmp_path("stat");
        let p = path.to_string_lossy();
        std::fs::write(&path, "hello").unwrap();
        let read = read_text_file(&p).unwrap();
        let stat = stat_file(&p).unwrap();
        assert_eq!(stat.mtime_ms, read.mtime_ms);
        assert_eq!(stat.size, 5);
        // Directories error.
        assert!(stat_file(&std::env::temp_dir().to_string_lossy()).is_err());
        let _ = std::fs::remove_file(&path);
    }

    /// Standard padded base64 decoder for verifying independent chunk round trips.
    fn base64_decode(s: &str) -> Vec<u8> {
        const T: &str = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut out = Vec::new();
        let chars: Vec<u8> = s.bytes().filter(|&b| b != b'=').collect();
        for quad in chars.chunks(4) {
            let vals: Vec<u32> = quad
                .iter()
                .map(|&b| T.find(b as char).expect("invalid base64 character") as u32)
                .collect();
            let mut n = 0u32;
            for (i, v) in vals.iter().enumerate() {
                n |= v << (18 - 6 * i);
            }
            out.push((n >> 16) as u8);
            if vals.len() > 2 {
                out.push((n >> 8) as u8);
            }
            if vals.len() > 3 {
                out.push(n as u8);
            }
        }
        out
    }

    #[test]
    fn read_file_base64_chunks_reassemble() {
        // Use nontrivial 5000-byte content and a deliberately non-multiple-of-three chunk size to prove independent encoding.
        let data: Vec<u8> = (0..5000u32).map(|i| (i * 7 % 251) as u8).collect();
        let path = tmp_path("chunks");
        let p = path.to_string_lossy().to_string();
        std::fs::write(&path, &data).unwrap();
        let expect_mtime = stat_file(&p).unwrap().mtime_ms;

        let mut got = Vec::new();
        let mut offset = 0u64;
        let chunk_len = 2048u64;
        loop {
            let c = read_file_base64(&p, offset, chunk_len).expect("reading should succeed");
            assert_eq!(c.size, 5000, "every chunk should carry the total file size");
            assert_eq!(c.mtime_ms, expect_mtime, "every chunk should carry the current mtime");
            let bytes = base64_decode(&c.base64);
            assert!(bytes.len() as u64 <= chunk_len);
            got.extend_from_slice(&bytes);
            offset += bytes.len() as u64;
            if offset >= c.size {
                break;
            }
        }
        assert_eq!(got, data, "decoding the chunks and joining them should reproduce the original bytes");
        // The final 904-byte chunk is returned normally below max_len.
        let last = read_file_base64(&p, 4096, chunk_len).unwrap();
        assert_eq!(base64_decode(&last.base64).len(), 904);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn read_file_base64_out_of_range_returns_empty() {
        let path = tmp_path("oob");
        let p = path.to_string_lossy();
        std::fs::write(&path, b"hello").unwrap();
        // An offset at or beyond size returns an empty chunk while preserving size/mtime.
        let c = read_file_base64(&p, 5, 1024).unwrap();
        assert_eq!(c.base64, "");
        assert_eq!(c.size, 5);
        assert!(c.mtime_ms > 0);
        let c = read_file_base64(&p, 99999, 1024).unwrap();
        assert_eq!(c.base64, "");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn read_file_base64_rejects_oversize_and_dir() {
        // The viewer assembles the whole file in memory, so anything past the ceiling is refused. Sparse
        // set_len keeps the test cheap.
        let path = tmp_path("bin-oversize");
        let f = std::fs::File::create(&path).unwrap();
        f.set_len(super::BLOB_MAX + 1).unwrap();
        drop(f);
        let err = read_file_base64(&path.to_string_lossy(), 0, 1024).unwrap_err();
        assert!(err.contains("too large"), "got: {err}");
        let _ = std::fs::remove_file(&path);

        // A single call never returns more than the per-message ceiling, whatever length is asked for.
        let path = tmp_path("bin-chunkcap");
        let f = std::fs::File::create(&path).unwrap();
        f.set_len(super::CHUNK_MAX + 1024).unwrap();
        drop(f);
        let c = read_file_base64(&path.to_string_lossy(), 0, u64::MAX).unwrap();
        assert_eq!(c.size, super::CHUNK_MAX + 1024, "total size is reported in full");
        assert_eq!(c.base64.len() as u64, super::CHUNK_MAX.div_ceil(3) * 4);
        let _ = std::fs::remove_file(&path);

        // Reject directories.
        let err = read_file_base64(&std::env::temp_dir().to_string_lossy(), 0, 1024).unwrap_err();
        assert!(err.contains("Not a regular file"), "got: {err}");
        // Missing paths error.
        assert!(read_file_base64(&tmp_path("missing").to_string_lossy(), 0, 1).is_err());
    }

    #[test]
    fn write_file_chunk_appends_sequentially_and_rejects_gaps() {
        use super::write_file_chunk;

        let path = tmp_path("upload-chunks");
        let p = path.to_string_lossy().to_string();

        // Sequential chunks assemble the original bytes, each call returning the new length.
        assert_eq!(write_file_chunk(&p, 0, b"hello ").unwrap(), 6);
        assert_eq!(write_file_chunk(&p, 6, b"world").unwrap(), 11);
        assert_eq!(std::fs::read(&path).unwrap(), b"hello world");

        // An offset that does not match the current length is refused rather than seeking past a hole or
        // overwriting the middle of another upload.
        let err = write_file_chunk(&p, 99, b"x").unwrap_err();
        assert!(err.contains("offset mismatch"), "got: {err}");
        let err = write_file_chunk(&p, 3, b"x").unwrap_err();
        assert!(err.contains("offset mismatch"), "got: {err}");
        assert_eq!(std::fs::read(&path).unwrap(), b"hello world", "a refused chunk writes nothing");

        // Offset 0 truncates, so a restarted upload never inherits the previous attempt's tail.
        assert_eq!(write_file_chunk(&p, 0, b"new").unwrap(), 3);
        assert_eq!(std::fs::read(&path).unwrap(), b"new");

        // Chunks larger than the per-call ceiling are refused before any IO.
        let err = write_file_chunk(&p, 0, &vec![0u8; (super::CHUNK_MAX + 1) as usize]).unwrap_err();
        assert!(err.contains("Chunk too large"), "got: {err}");

        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn create_file_creates_and_rejects_existing() {
        use super::create_file;
        let dir = std::env::temp_dir().join(format!("vlx-create-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&dir).unwrap();
        let p = dir.join("a.txt");
        let ps = p.to_string_lossy().to_string();
        // First creation succeeds with an empty file.
        create_file(&ps).expect("creation should succeed");
        assert!(p.is_file());
        assert_eq!(std::fs::read_to_string(&p).unwrap(), "");
        // Recreating the same name errors without overwriting existing content.
        std::fs::write(&p, "keep").unwrap();
        let err = create_file(&ps).unwrap_err();
        assert!(err.contains("already exists"), "got: {err}");
        assert_eq!(std::fs::read_to_string(&p).unwrap(), "keep", "an existing name must not be overwritten");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn copy_into_dir_keeps_both_copies_folders_and_skips_own_folder() {
        use super::copy_into_dir;
        let base = std::env::temp_dir().join(format!("vlx-copy-into-{}", uuid::Uuid::new_v4()));
        let src = base.join("src");
        let dest = base.join("dest");
        std::fs::create_dir_all(src.join("folder/inner")).unwrap();
        std::fs::create_dir_all(&dest).unwrap();
        std::fs::write(src.join("a.txt"), "new").unwrap();
        std::fs::write(src.join("folder/inner/b.txt"), "deep").unwrap();
        std::fs::write(dest.join("a.txt"), "old").unwrap();
        std::fs::write(dest.join("here.txt"), "here").unwrap();
        let s = |p: std::path::PathBuf| p.to_string_lossy().to_string();

        let created = copy_into_dir(
            &[s(src.join("a.txt")), s(src.join("folder")), s(dest.join("here.txt"))],
            &s(dest.clone()),
        )
        .expect("copy should succeed");
        // A taken name gets a suffix and the existing file is untouched.
        assert_eq!(std::fs::read_to_string(dest.join("a.txt")).unwrap(), "old");
        assert_eq!(std::fs::read_to_string(dest.join("a (2).txt")).unwrap(), "new");
        // Folders copy recursively.
        assert_eq!(std::fs::read_to_string(dest.join("folder/inner/b.txt")).unwrap(), "deep");
        // A file already in the destination folder is skipped, not duplicated.
        assert!(!dest.join("here (2).txt").exists());
        assert_eq!(created.len(), 2, "got: {created:?}");

        // A folder cannot be copied into its own subtree.
        let err = copy_into_dir(&[s(src.clone())], &s(src.join("folder"))).unwrap_err();
        assert!(err.contains("into itself"), "got: {err}");
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn paste_into_dir_handles_same_parent_copy_vs_move_and_dedups_ancestors() {
        use super::{check_paste_into_dir, paste_into_dir, PasteItemStatus, PasteMode};
        use std::collections::HashMap;

        let base = std::env::temp_dir().join(format!("vlx-paste-same-{}", uuid::Uuid::new_v4()));
        let src = base.join("src");
        let dest = base.join("dest");
        std::fs::create_dir_all(src.join("folder")).unwrap();
        std::fs::create_dir_all(&dest).unwrap();
        std::fs::write(src.join("note.txt"), "hello").unwrap();
        std::fs::write(src.join("folder/inner.txt"), "nested").unwrap();
        let s = |p: std::path::PathBuf| p.to_string_lossy().to_string();

        // Copy inside the same folder keeps both without raising a conflict.
        let plan = check_paste_into_dir(&[s(src.join("note.txt"))], &s(src.clone()), PasteMode::Copy).unwrap();
        assert_eq!(plan.len(), 1);
        assert_eq!(plan[0].status, PasteItemStatus::KeepBoth);
        let out = paste_into_dir(&[s(src.join("note.txt"))], &s(src.clone()), PasteMode::Copy, &HashMap::new()).unwrap();
        assert_eq!(out.created.len(), 1);
        assert_eq!(std::fs::read_to_string(src.join("note (2).txt")).unwrap(), "hello");

        // Moving into the same folder is a no-op.
        let move_plan = check_paste_into_dir(&[s(src.join("note.txt"))], &s(src.clone()), PasteMode::Move).unwrap();
        assert_eq!(move_plan[0].status, PasteItemStatus::SkipSelf);
        let move_out = paste_into_dir(&[s(src.join("note.txt"))], &s(src.clone()), PasteMode::Move, &HashMap::new()).unwrap();
        assert!(move_out.created.is_empty());
        assert_eq!(move_out.skipped.len(), 1);
        assert!(src.join("note.txt").exists());

        // Passing both a folder and its descendant copies the folder once without duplicating the child at root.
        let dedup = paste_into_dir(
            &[s(src.join("folder")), s(src.join("folder/inner.txt"))],
            &s(dest.clone()),
            PasteMode::Copy,
            &HashMap::new(),
        )
        .unwrap();
        assert_eq!(dedup.created.len(), 1);
        assert!(dest.join("folder/inner.txt").exists());
        assert!(!dest.join("inner.txt").exists());

        // Reject copying or moving a folder into itself or a descendant.
        let err = check_paste_into_dir(&[s(src.clone())], &s(src.join("folder")), PasteMode::Move).unwrap_err();
        assert!(err.contains("into itself"), "got: {err}");

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn paste_into_dir_resolves_conflicts_with_replace_skip_and_keep_both() {
        use super::{check_paste_into_dir, paste_into_dir, ConflictResolution, PasteItemStatus, PasteMode};
        use std::collections::HashMap;

        let base = std::env::temp_dir().join(format!("vlx-paste-conflict-{}", uuid::Uuid::new_v4()));
        let src = base.join("src");
        let dest = base.join("dest");
        std::fs::create_dir_all(src.join("dir_r")).unwrap();
        std::fs::create_dir_all(dest.join("dir_r")).unwrap();
        std::fs::write(src.join("rep.txt"), "new-rep").unwrap();
        std::fs::write(dest.join("rep.txt"), "old-rep").unwrap();
        std::fs::write(src.join("skip.txt"), "new-skip").unwrap();
        std::fs::write(dest.join("skip.txt"), "old-skip").unwrap();
        std::fs::write(src.join("both.txt"), "new-both").unwrap();
        std::fs::write(dest.join("both.txt"), "old-both").unwrap();
        std::fs::write(src.join("dir_r/fresh.txt"), "fresh").unwrap();
        std::fs::write(dest.join("dir_r/stale.txt"), "stale").unwrap();
        let s = |p: std::path::PathBuf| p.to_string_lossy().to_string();

        let sources = vec![
            s(src.join("rep.txt")),
            s(src.join("skip.txt")),
            s(src.join("both.txt")),
            s(src.join("dir_r")),
        ];
        let plan = check_paste_into_dir(&sources, &s(dest.clone()), PasteMode::Move).unwrap();
        assert!(plan.iter().all(|item| item.status == PasteItemStatus::Conflict));

        let mut resolutions = HashMap::new();
        resolutions.insert(s(src.join("rep.txt")), ConflictResolution::Replace);
        resolutions.insert(s(src.join("skip.txt")), ConflictResolution::Skip);
        resolutions.insert(s(src.join("both.txt")), ConflictResolution::KeepBoth);
        resolutions.insert(s(src.join("dir_r")), ConflictResolution::Replace);

        let result = paste_into_dir(&sources, &s(dest.clone()), PasteMode::Move, &resolutions).unwrap();
        assert_eq!(result.replaced.len(), 2);
        assert_eq!(result.skipped.len(), 1);
        assert_eq!(result.created.len(), 1);

        // Replaced file & folder removed old contents and consumed sources.
        assert_eq!(std::fs::read_to_string(dest.join("rep.txt")).unwrap(), "new-rep");
        assert!(!src.join("rep.txt").exists());
        assert!(dest.join("dir_r/fresh.txt").exists());
        assert!(!dest.join("dir_r/stale.txt").exists());
        assert!(!src.join("dir_r").exists());

        // Skipped item left both destination and source intact.
        assert_eq!(std::fs::read_to_string(dest.join("skip.txt")).unwrap(), "old-skip");
        assert_eq!(std::fs::read_to_string(src.join("skip.txt")).unwrap(), "new-skip");

        // Keep Both created a numbered copy and consumed source.
        assert_eq!(std::fs::read_to_string(dest.join("both.txt")).unwrap(), "old-both");
        assert_eq!(std::fs::read_to_string(dest.join("both (2).txt")).unwrap(), "new-both");
        assert!(!src.join("both.txt").exists());

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn move_entry_falls_back_to_copy_and_delete_on_cross_device_error() {
        use super::move_entry_with;

        let base = std::env::temp_dir().join(format!("vlx-cross-dev-{}", uuid::Uuid::new_v4()));
        let src_dir = base.join("src_dir");
        let dest_dir = base.join("dest_dir");
        std::fs::create_dir_all(src_dir.join("nested")).unwrap();
        std::fs::create_dir_all(&dest_dir).unwrap();
        std::fs::write(src_dir.join("nested/data.txt"), "cross-volume").unwrap();
        let dest_target = dest_dir.join("moved_dir");
        let meta = std::fs::symlink_metadata(&src_dir).unwrap();

        move_entry_with(&src_dir, &dest_target, &meta, |_from, _to| {
            Err(std::io::Error::from(std::io::ErrorKind::CrossesDevices))
        })
        .expect("cross-device fallback should copy and delete");

        assert!(!src_dir.exists(), "source should be deleted after cross-device copy");
        assert_eq!(std::fs::read_to_string(dest_target.join("nested/data.txt")).unwrap(), "cross-volume");

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn create_dir_creates_and_rejects_existing() {
        use super::create_dir;
        let base = std::env::temp_dir().join(format!("vlx-mkdir-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&base).unwrap();
        let sub = base.join("sub");
        let subs = sub.to_string_lossy().to_string();
        create_dir(&subs).expect("creation should succeed");
        assert!(sub.is_dir());
        let err = create_dir(&subs).unwrap_err();
        assert!(err.contains("already exists"), "got: {err}");
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn rename_path_moves_and_rejects_existing_dest() {
        use super::rename_path;
        let base = std::env::temp_dir().join(format!("vlx-rename-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&base).unwrap();
        let a = base.join("a.txt");
        let b = base.join("b.txt");
        std::fs::write(&a, "hello").unwrap();
        // Rename succeeds and carries content.
        rename_path(&a.to_string_lossy(), &b.to_string_lossy()).expect("renaming should succeed");
        assert!(!a.exists() && b.is_file());
        assert_eq!(std::fs::read_to_string(&b).unwrap(), "hello");
        // An existing destination errors without overwrite.
        let c = base.join("c.txt");
        std::fs::write(&c, "ccc").unwrap();
        let err = rename_path(&b.to_string_lossy(), &c.to_string_lossy()).unwrap_err();
        assert!(err.contains("already exists"), "got: {err}");
        assert_eq!(
            std::fs::read_to_string(&c).unwrap(),
            "ccc",
            "the destination must not be overwritten"
        );
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn delete_path_removes_file_and_dir() {
        use super::delete_path;
        let base = std::env::temp_dir().join(format!("vlx-del-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir(&base).unwrap();
        // Delete a file.
        let f = base.join("f.txt");
        std::fs::write(&f, "x").unwrap();
        delete_path(&f.to_string_lossy()).expect("the file should be deleted");
        assert!(!f.exists());
        // Recursively delete a nonempty directory.
        let d = base.join("d");
        std::fs::create_dir(&d).unwrap();
        std::fs::write(d.join("inner.txt"), "y").unwrap();
        delete_path(&d.to_string_lossy()).expect("the directory should be deleted recursively");
        assert!(!d.exists());
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn save_pasted_image_writes_file_with_clean_path() {
        let data = b"\x89PNG\r\n\x1a\n test bytes";
        let path = save_pasted_image(data, "PNG").expect("saving should succeed");
        // Path has no spaces that a shell would split when inserted into the terminal.
        assert!(!path.contains(' '), "the upload path should contain no spaces: {path}");
        // File exists on disk with identical content.
        let got = std::fs::read(&path).expect("should be readable again");
        assert_eq!(got, data);
        // Extension is sanitized to lowercase.
        assert!(path.ends_with(".png"), "the extension should be normalised to lowercase png: {path}");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn save_pasted_image_rejects_bad_ext() {
        // Invalid extensions containing separators/dots fall back to png to prevent injection.
        let path = save_pasted_image(b"x", "../evil").expect("saving should succeed");
        assert!(path.ends_with(".evil") || path.ends_with(".png"));
        assert!(!path.contains(".."), ".. should not survive: {path}");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn save_pasted_image_registers_path_for_cleanup() {
        use super::pasted_image_registry;
        // Saved paths enter this process's exit-cleanup registry.
        let path = save_pasted_image(b"reg", "png").expect("saving should succeed");
        let registered = pasted_image_registry()
            .lock()
            .unwrap()
            .iter()
            .any(|p| p.to_string_lossy() == path);
        assert!(registered, "a pasted image written to disk should be registered for cleanup: {path}");
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn remove_all_deletes_existing_ignores_missing() {
        use super::remove_all;
        let a = tmp_path("rm-a");
        let b = tmp_path("rm-b");
        std::fs::write(&a, "x").unwrap();
        std::fs::write(&b, "y").unwrap();
        let missing = tmp_path("rm-missing"); // Never created.
                                              // Delete two real files and one missing path; count two and ignore the missing one.
        let removed = remove_all(&[a.clone(), b.clone(), missing]);
        assert_eq!(removed, 2);
        assert!(!a.exists() && !b.exists());
    }

    #[test]
    fn sweep_stale_in_removes_only_old_files() {
        use super::sweep_stale_in;
        let dir = std::env::temp_dir().join(format!("vlx-sweep-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let old = dir.join("old.png");
        let fresh = dir.join("fresh.png");
        std::fs::write(&old, "old").unwrap();
        std::fs::write(&fresh, "fresh").unwrap();
        // Move old's mtime back two hours while fresh remains newly written.
        let two_hours_ago = std::time::SystemTime::now() - std::time::Duration::from_secs(2 * 3600);
        std::fs::OpenOptions::new()
            .write(true)
            .open(&old)
            .unwrap()
            .set_modified(two_hours_ago)
            .unwrap();

        // A one-hour threshold removes only old and preserves fresh.
        let removed = sweep_stale_in(&dir, std::time::Duration::from_secs(3600));
        assert_eq!(removed, 1, "exactly one stale file should be removed");
        assert!(!old.exists(), "the stale file should be gone");
        assert!(fresh.exists(), "the fresh file should remain");

        // A missing directory returns zero without error.
        std::fs::remove_dir_all(&dir).unwrap();
        assert_eq!(sweep_stale_in(&dir, std::time::Duration::from_secs(0)), 0);
    }

    #[test]
    fn save_doc_image_writes_to_sibling_assets_dir() {
        use super::save_doc_image;
        let base = std::env::temp_dir().join(format!("vlx-docimg-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&base).unwrap();
        let doc = base.join("note.md");
        std::fs::write(&doc, "# hi").unwrap();
        let data = b"\x89PNG\r\n\x1a\n test bytes";

        let rel = save_doc_image(&doc.to_string_lossy(), data, "PNG").expect("saving should succeed");
        // Return an assets/-prefixed relative path with forward slashes and lowercase extension.
        assert!(rel.starts_with("assets/"), "it should be a relative path under assets/: {rel}");
        assert!(rel.ends_with(".png"), "the extension should be normalised to lowercase png: {rel}");
        assert!(!rel.contains(".."), "it should contain no ..: {rel}");
        // Persist identical content in the document's sibling assets directory.
        let got = std::fs::read(base.join(&rel)).expect("should be readable again");
        assert_eq!(got, data);

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn search_files_recurses_skips_noise_and_respects_hidden_and_path_queries() {
        let base = tmp_path("search-recurse");
        std::fs::create_dir_all(base.join("src/components")).unwrap();
        std::fs::create_dir_all(base.join(".git/objects")).unwrap();
        std::fs::create_dir_all(base.join(".hidden_dir/sub")).unwrap();
        std::fs::create_dir_all(base.join("node_modules/pkg")).unwrap();
        std::fs::create_dir_all(base.join("cached_out/sub")).unwrap();
        std::fs::create_dir_all(base.join("dist")).unwrap();
        std::fs::write(base.join("src/components/Button.tsx"), "").unwrap();
        std::fs::write(base.join("src/other.ts"), "").unwrap();
        std::fs::write(base.join(".git/objects/Button.git"), "").unwrap();
        std::fs::write(base.join(".hidden_dir/sub/Button.hidden"), "").unwrap();
        std::fs::write(base.join("node_modules/pkg/Button.js"), "").unwrap();
        std::fs::write(base.join("cached_out/CACHEDIR.TAG"), "").unwrap();
        std::fs::write(base.join("cached_out/sub/Button.cache"), "").unwrap();
        std::fs::write(base.join("dist/Button.bundle.js"), "").unwrap();

        let root_str = base.to_string_lossy().to_string();

        // Hidden directories and dependency/cache directories are skipped; deferred `dist` still resolves.
        let res = super::search_files(&root_str, "button", false).unwrap();
        let paths: Vec<&str> = res.entries.iter().map(|e| e.path.as_str()).collect();
        assert!(paths.contains(&"src/components/Button.tsx"));
        assert!(paths.contains(&"src/components"));
        assert!(paths.contains(&"src"));
        assert!(paths.contains(&"dist/Button.bundle.js"));
        assert!(!paths.iter().any(|p| p.contains(".git")));
        assert!(!paths.iter().any(|p| p.contains(".hidden_dir")));
        assert!(!paths.iter().any(|p| p.contains("node_modules")));
        assert!(!paths.iter().any(|p| p.contains("cached_out")));

        // Enabling include_hidden surfaces hidden matches with accurate ancestor is_hidden metadata.
        let res_hidden = super::search_files(&root_str, "button", true).unwrap();
        let hidden_dir = res_hidden.entries.iter().find(|e| e.path == ".hidden_dir").unwrap();
        assert!(hidden_dir.is_hidden);
        assert!(res_hidden.entries.iter().any(|e| e.path == ".hidden_dir/sub/Button.hidden"));
        assert!(!res_hidden.entries.iter().any(|e| e.path.contains(".git")));

        // Searching for a skipped directory's own name still reports that directory itself.
        let nm = super::search_files(&root_str, "node_modules", false).unwrap();
        assert_eq!(nm.entries.len(), 1);
        assert_eq!(nm.entries[0].path, "node_modules");
        assert!(nm.entries[0].is_dir);

        // Name-only query "src" matches the directory `src`, not unrelated children inside it.
        let src_only = super::search_files(&root_str, "src", false).unwrap();
        assert_eq!(src_only.entries.iter().map(|e| e.path.as_str()).collect::<Vec<_>>(), vec!["src"]);

        // Path query containing `/` matches across nested path segments.
        let path_match = super::search_files(&root_str, "components/button", false).unwrap();
        assert_eq!(
            path_match.entries.iter().map(|e| e.path.as_str()).collect::<Vec<_>>(),
            vec!["src", "src/components", "src/components/Button.tsx"]
        );

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn search_files_prioritizes_primary_dirs_and_reports_truncation() {
        let base = tmp_path("search-limits");
        std::fs::create_dir_all(base.join("dist")).unwrap();
        std::fs::create_dir_all(base.join("src")).unwrap();
        for i in 0..5 {
            std::fs::write(base.join(format!("dist/item_{i}.ts")), "").unwrap();
        }
        std::fs::write(base.join("src/item_primary.ts"), "").unwrap();

        let res = super::search_files_with_limits(
            &base.to_string_lossy(),
            "item",
            false,
            3,
            100,
            std::time::Duration::from_secs(5),
        )
        .unwrap();
        assert!(res.truncated);
        // `dist` comes alphabetically before `src`, yet primary `src` is searched before deferred `dist`.
        assert!(res.entries.iter().any(|e| e.path == "src/item_primary.ts"));

        let _ = std::fs::remove_dir_all(&base);
    }

    #[cfg(unix)]
    #[test]
    fn search_files_does_not_loop_on_symlink_cycles() {
        use std::os::unix::fs::symlink;

        let base = tmp_path("search-symlink-loop");
        std::fs::create_dir_all(base.join("sub")).unwrap();
        std::fs::write(base.join("sub/target.txt"), "").unwrap();
        symlink(&base, base.join("sub/loop_back")).unwrap();

        let res = super::search_files(&base.to_string_lossy(), "loop_back", false).unwrap();
        assert!(!res.truncated);
        let link = res.entries.iter().find(|e| e.path == "sub/loop_back").unwrap();
        assert!(link.is_dir);

        let res2 = super::search_files(&base.to_string_lossy(), "target", false).unwrap();
        assert!(!res2.truncated);
        assert!(res2.entries.iter().any(|e| e.path == "sub/target.txt"));

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn normalize_windows_drive_path_strips_leading_slash_only_for_drive_paths() {
        assert_eq!(
            super::normalize_windows_drive_path("/F:/dev/三国完全版/AGENTS.md"),
            "F:/dev/三国完全版/AGENTS.md"
        );
        assert_eq!(
            super::normalize_windows_drive_path("/c:\\Users\\demo\\a.txt"),
            "c:\\Users\\demo\\a.txt"
        );
        assert_eq!(super::normalize_windows_drive_path("F:/dev/AGENTS.md"), "F:/dev/AGENTS.md");
        assert_eq!(super::normalize_windows_drive_path("/tmp/AGENTS.md"), "/tmp/AGENTS.md");
        assert_eq!(super::normalize_windows_drive_path("/F:"), "/F:");
        assert_eq!(super::normalize_windows_drive_path("//server/share/a.md"), "//server/share/a.md");
    }
}
