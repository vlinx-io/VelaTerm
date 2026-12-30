//! Keep the physical path for cache identity. Every record offset, fork cutoff
//! and search hit refers to the decoded JSONL stream.
use std::fs::File;
use std::io::{self, Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

const MAX_BYTES: u64 = 512 * 1024 * 1024;

pub(crate) fn is_archive(path: &Path) -> bool {
    path.file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.ends_with(".jsonl.zst"))
}

/// Codex can restore the writable sibling before removing its archive.
pub(crate) fn current(path: &Path) -> bool {
    path.is_file() && !(is_archive(path) && path.with_extension("").is_file())
}

pub(crate) fn preferred(path: PathBuf) -> Option<PathBuf> {
    if is_archive(&path) {
        let plain = path.with_extension("");
        if plain.is_file() {
            return Some(plain);
        }
    }
    path.is_file().then_some(path)
}

pub(crate) fn decoder(file: File) -> io::Result<impl Read> {
    let mut stream = zstd::Decoder::new(file)?;
    stream.window_log_max(27)?;
    Ok(stream)
}

pub(crate) fn open(path: &Path, offset: u64) -> io::Result<Box<dyn Read>> {
    let mut file = File::open(path)?;
    if !is_archive(path) {
        if offset != 0 {
            file.seek(SeekFrom::Start(offset))?;
        }
        return Ok(Box::new(file));
    }
    let mut stream = decoder(file)?;
    if offset != 0 && io::copy(&mut stream.by_ref().take(offset), &mut io::sink())? != offset {
        return Err(io::Error::new(
            io::ErrorKind::UnexpectedEof,
            "Invalid Codex rollout offset",
        ));
    }
    Ok(Box::new(stream))
}

pub(crate) fn logical_size(path: &Path) -> io::Result<u64> {
    if !is_archive(path) {
        return Ok(path.metadata()?.len());
    }
    io::copy(&mut open(path, 0)?, &mut io::sink())
}

pub(crate) fn fingerprint(path: &Path) -> io::Result<String> {
    let meta = path.metadata()?;
    Ok(format!(
        "{}:{}:{:?}",
        crate::agent::history_store::source::identity(&meta),
        meta.len(),
        meta.modified()?
    ))
}

pub(crate) fn snapshot(path: &Path, expected: &str) -> Result<Vec<u8>, String> {
    let mut bytes = Vec::new();
    open(path, 0)
        .and_then(|stream| stream.take(MAX_BYTES + 1).read_to_end(&mut bytes))
        .map_err(|e| format!("unsupported_record: cannot decode Codex rollout: {e}"))?;
    if bytes.len() as u64 > MAX_BYTES {
        return Err("unsupported_record: decoded Codex rollout exceeds 512 MiB".into());
    }
    if fingerprint(path).as_deref().ok() != Some(expected) {
        return Err("source_changed: Codex rollout changed while decoding".into());
    }
    Ok(bytes)
}
