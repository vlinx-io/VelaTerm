//! Codex stores inactive rollouts as Zstandard streams. Fork offsets, search and
//! history paging address the original JSONL bytes, so they need a seekable view.
use std::collections::VecDeque;
use std::fs::File;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::SystemTime;
use tempfile::TempPath;

const MAX_BYTES: u64 = 2 * 1024 * 1024 * 1024;
static CACHE: Mutex<VecDeque<Entry>> = Mutex::new(VecDeque::new());

#[derive(PartialEq)]
struct Key {
    path: PathBuf,
    identity: String,
    modified: SystemTime,
    length: u64,
}

impl Key {
    fn new(path: &Path, file: &File) -> io::Result<Self> {
        let meta = file.metadata()?;
        Ok(Self {
            path: path.into(),
            identity: crate::agent::history_store::source::identity(&meta),
            modified: meta.modified()?,
            length: meta.len(),
        })
    }
}

struct Entry {
    key: Key,
    view: TempPath,
    bytes: u64,
}

pub(crate) fn clear() {
    CACHE.lock().unwrap_or_else(|e| e.into_inner()).clear();
}

pub(crate) fn compressed(path: &Path) -> bool {
    path.file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.ends_with(".jsonl.zst"))
}

pub(crate) fn decoder(file: File) -> io::Result<impl Read> {
    let mut stream = zstd::Decoder::new(file)?;
    stream.window_log_max(27)?;
    Ok(stream)
}

fn cached(cache: &mut VecDeque<Entry>, key: &Key) -> Option<PathBuf> {
    let index = cache.iter().position(|entry| &entry.key == key)?;
    let entry = cache.remove(index)?;
    if entry.view.metadata().ok()?.len() != entry.bytes {
        return None;
    }
    let path = entry.view.to_path_buf();
    cache.push_back(entry);
    Some(path)
}

pub(super) fn seekable(path: &Path) -> io::Result<PathBuf> {
    let file = File::open(path)?;
    let key = Key::new(path, &file)?;
    if let Some(hit) = cached(&mut CACHE.lock().unwrap_or_else(|e| e.into_inner()), &key) {
        return Ok(hit);
    }
    // Never create a competing .jsonl in CODEX_HOME. Publish only a complete
    // stream and keep the original timestamp for consumers sorting by activity.
    let mut temp = tempfile::Builder::new()
        .prefix("vlx-rollout-")
        .suffix(".jsonl")
        .tempfile()?;
    let bytes = io::copy(&mut decoder(file)?.take(MAX_BYTES + 1), &mut temp)?;
    if bytes > MAX_BYTES || bytes == 0 {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Invalid Codex rollout size",
        ));
    }
    if key != Key::new(path, &File::open(path)?)? {
        return Err(io::Error::other(
            "Codex rollout changed during decompression",
        ));
    }
    temp.as_file().set_modified(key.modified)?;
    let mut cache = CACHE.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(hit) = cached(&mut cache, &key) {
        return Ok(hit);
    }
    let mut total = bytes + cache.iter().map(|entry| entry.bytes).sum::<u64>();
    while cache.len() >= 256 || total > MAX_BYTES {
        if let Some(old) = cache.pop_front() {
            total -= old.bytes;
        }
    }
    let result = temp.path().to_owned();
    cache.push_back(Entry {
        key,
        view: temp.into_temp_path(),
        bytes,
    });
    Ok(result)
}

#[cfg(test)]
pub(super) fn forget_test_sources(root: &Path) {
    CACHE
        .lock()
        .unwrap()
        .retain(|entry| !entry.key.path.starts_with(root));
}
