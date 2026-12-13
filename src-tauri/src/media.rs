//! Media and PDF playback grants: serve a single local video, audio, or PDF file with HTTP byte-range support.
//!
//! Video, audio, and PDF elements cannot carry WebSocket credentials or open `file://` URLs directly,
//! and loading a large recording into JavaScript memory does not scale. Instead, a tab asks for a
//! short-lived grant bound to one canonical file, and the browser's native `<video>`, `<audio>`, or
//! PDF `<iframe>` fetches `/api/media/<grant>/<name>` (or `vlxmedia://localhost/<grant>/<name>` in Tauri).
//!
//! Both entrances honour `Range` requests (`206 Partial Content`) so seeking works immediately and
//! WKWebView / AVFoundation can probe `bytes=0-1` before streaming.

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, UNIX_EPOCH};

use serde::Serialize;

/// Path prefix of the web-server entrance.
pub const HTTP_PREFIX: &str = "/api/media/";

/// How long a grant survives without renewal. Active tabs renew every minute so paused media stays
/// playable while the tab remains open, and closed tabs expire automatically.
const LEASE: Duration = Duration::from_secs(180);

/// Hard cap on simultaneously active grants to prevent unbounded memory growth.
const MAX_GRANTS: usize = 1024;

/// Maximum bytes read per custom URI scheme response (`vlxmedia://`).
///
/// Tauri's custom URI scheme responder sends a buffered `Vec<u8>`, so open-ended requests such as
/// `Range: bytes=0-` on a multi-gigabyte video are clamped to one chunk; the media player uses
/// `Content-Range` to request subsequent chunks as playback advances.
const MAX_SCHEME_CHUNK: u64 = 4 * 1024 * 1024;

/// Maximum whole-file size served on an unranged custom-scheme GET for audio/video before falling
/// back to a partial first chunk.
const MAX_UNRANGED_SCHEME_BYTES: u64 = 16 * 1024 * 1024;

/// Maximum whole-file size served on an unranged custom-scheme GET for inline PDF viewers, which
/// expect a `200 OK` document body rather than a partial chunk on initial iframe navigation.
const MAX_PDF_SCHEME_BYTES: u64 = 100 * 1024 * 1024;

struct Grant {
    /// Canonical path to the single authorized media file.
    file: PathBuf,
    /// Original basename used to verify request paths after percent-decoding.
    raw_name: String,
    mime: &'static str,
    renewed: Instant,
}

fn grants() -> &'static Mutex<HashMap<String, Grant>> {
    static GRANTS: OnceLock<Mutex<HashMap<String, Grant>>> = OnceLock::new();
    GRANTS.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Metadata returned when a media grant is issued.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaGrantInfo {
    pub grant_id: String,
    /// Percent-encoded filename appended to the playback URL.
    pub name: String,
    pub mime: &'static str,
    pub size: u64,
    pub mtime_ms: u64,
}

/// Resolved target for an active media grant.
#[derive(Debug, Clone)]
pub struct ResolvedMedia {
    pub file: PathBuf,
    pub mime: &'static str,
}

/// Inclusive byte range resolved against a known file size.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ByteRange {
    pub start: u64,
    pub end: u64,
}

/// Buffered HTTP-shaped response used by the Tauri custom URI scheme entrance.
pub struct ServedMedia {
    pub status: u16,
    pub headers: Vec<(&'static str, String)>,
    pub body: Vec<u8>,
}

impl ServedMedia {
    fn not_found() -> Self {
        Self {
            status: 404,
            headers: vec![("Content-Type", "text/plain; charset=utf-8".into())],
            body: b"Not found".to_vec(),
        }
    }

    fn range_not_satisfiable(size: u64) -> Self {
        Self {
            status: 416,
            headers: vec![
                ("Content-Type", "text/plain; charset=utf-8".into()),
                ("Accept-Ranges", "bytes".into()),
                ("Content-Range", format!("bytes */{size}")),
                ("Cache-Control", "no-store".into()),
                ("Access-Control-Allow-Origin", "*".into()),
            ],
            body: b"Range not satisfiable".to_vec(),
        }
    }
}

/// Mint a media playback grant for the regular file at `path`.
pub fn issue(path: &str, deny: Option<PathBuf>) -> Result<MediaGrantInfo, String> {
    let file = Path::new(path)
        .canonicalize()
        .map_err(|_| "This media file is no longer available.".to_string())?;
    let meta = fs::metadata(&file).map_err(|_| "This media file is no longer available.".to_string())?;
    if !meta.is_file() {
        return Err("This media file is no longer available.".into());
    }
    if let Some(deny) = &deny {
        if file.starts_with(deny) {
            return Err(format!("remote_path_forbidden:{path}"));
        }
    }
    let raw_name = file
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("This file name is not supported.")?
        .to_string();
    let mime = mime_for(&file).ok_or("This media format is not supported.")?;
    let name = encode_segment(&raw_name);
    let size = meta.len();
    let mtime_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    let id = uuid::Uuid::new_v4().simple().to_string();
    let mut map = grants().lock().map_err(|_| "Media playback is unavailable.")?;
    map.retain(|_, g| g.renewed.elapsed() < LEASE);
    if map.len() >= MAX_GRANTS {
        return Err("Too many open media files.".into());
    }
    map.insert(
        id.clone(),
        Grant { file, raw_name, mime, renewed: Instant::now() },
    );
    Ok(MediaGrantInfo { grant_id: id, name, mime, size, mtime_ms })
}

/// Extend a grant's lease; returns false when the grant has already lapsed.
pub fn renew(id: &str) -> bool {
    let Ok(mut map) = grants().lock() else { return false };
    map.retain(|_, g| g.renewed.elapsed() < LEASE);
    match map.get_mut(id) {
        Some(g) => {
            g.renewed = Instant::now();
            true
        }
        None => false,
    }
}

/// Immediately invalidate a grant when its tab closes or reloads.
pub fn revoke(id: &str) {
    if let Ok(mut map) = grants().lock() {
        map.remove(id);
    }
}

/// Resolve `<grant>/<name>` (or `<grant>`) to the authorized file and MIME type.
pub fn resolve(rest: &str) -> Option<ResolvedMedia> {
    let (id, name_part) = match rest.split_once('/') {
        Some((id, name)) => (id, Some(name)),
        None => (rest, None),
    };
    if id.is_empty() {
        return None;
    }
    let mut map = grants().lock().ok()?;
    map.retain(|_, g| g.renewed.elapsed() < LEASE);
    let grant = map.get_mut(id)?;
    // Reject extra path segments or mismatched names so a grant can only address its own file.
    if let Some(name) = name_part {
        if !name.is_empty() {
            if name.contains('/') || decode_segment(name).as_deref() != Some(grant.raw_name.as_str()) {
                return None;
            }
        }
    }
    // Keep active playback alive even when a long session outlasts the timer jitter.
    grant.renewed = Instant::now();
    Some(ResolvedMedia { file: grant.file.clone(), mime: grant.mime })
}

/// Parse a single HTTP `Range: bytes=...` header value against `size`.
///
/// Returns `Ok(None)` when no range header is present or when the request is not a single byte
/// range (fall back to full content), and `Err(())` when the range is syntactically invalid or
/// unsatisfiable for `size`.
#[allow(clippy::result_unit_err)]
pub fn parse_range(raw: Option<&str>, size: u64) -> Result<Option<ByteRange>, ()> {
    let Some(raw) = raw else {
        return Ok(None);
    };
    let Some(spec) = raw.trim().strip_prefix("bytes=") else {
        return Ok(None);
    };
    if spec.contains(',') {
        return Ok(None);
    }
    let (from, to) = spec.split_once('-').ok_or(())?;
    let (start, end) = match (from.trim(), to.trim()) {
        ("", suffix) => {
            let n: u64 = suffix.parse().map_err(|_| ())?;
            if n == 0 {
                return Err(());
            }
            (size.saturating_sub(n), size.saturating_sub(1))
        }
        (start, "") => (start.parse().map_err(|_| ())?, size.saturating_sub(1)),
        (start, end) => (
            start.parse().map_err(|_| ())?,
            end.parse::<u64>().map_err(|_| ())?.min(size.saturating_sub(1)),
        ),
    };
    if size == 0 || start > end || start >= size {
        return Err(());
    }
    Ok(Some(ByteRange { start, end }))
}

/// Answer a custom URI scheme request (`vlxmedia://localhost/<grant>/<name>`).
pub fn serve_scheme(rest: &str, head_only: bool, range_header: Option<&str>) -> ServedMedia {
    let Some(target) = resolve(rest) else {
        return ServedMedia::not_found();
    };
    let mut file = match File::open(&target.file) {
        Ok(f) => f,
        Err(_) => return ServedMedia::not_found(),
    };
    let meta = match file.metadata() {
        Ok(m) if m.is_file() => m,
        _ => return ServedMedia::not_found(),
    };
    let size = meta.len();

    let parsed = match parse_range(range_header, size) {
        Ok(r) => r,
        Err(()) => return ServedMedia::range_not_satisfiable(size),
    };

    if head_only {
        return ServedMedia {
            status: 200,
            headers: base_headers(target.mime, size, None),
            body: Vec::new(),
        };
    }

    let unranged_limit = if target.mime == "application/pdf" {
        MAX_PDF_SCHEME_BYTES
    } else {
        MAX_UNRANGED_SCHEME_BYTES
    };
    let (status, start, end) = match parsed {
        Some(r) => {
            let clamped_end = r.end.min(r.start.saturating_add(MAX_SCHEME_CHUNK - 1));
            (206u16, r.start, clamped_end)
        }
        None if size == 0 => {
            return ServedMedia {
                status: 200,
                headers: base_headers(target.mime, 0, None),
                body: Vec::new(),
            };
        }
        None if size <= unranged_limit => (200u16, 0, size - 1),
        None => (206u16, 0, (MAX_SCHEME_CHUNK - 1).min(size - 1)),
    };

    let len = (end - start + 1) as usize;
    if start > 0 && file.seek(SeekFrom::Start(start)).is_err() {
        return ServedMedia::not_found();
    }
    let mut body = vec![0u8; len];
    let mut filled = 0;
    while filled < len {
        match file.read(&mut body[filled..]) {
            Ok(0) => break,
            Ok(n) => filled += n,
            Err(_) => return ServedMedia::not_found(),
        }
    }
    body.truncate(filled);
    let actual_len = body.len() as u64;
    let content_range = if status == 206 {
        if actual_len == 0 {
            return ServedMedia::range_not_satisfiable(size);
        }
        Some(format!("bytes {start}-{}/{size}", start + actual_len - 1))
    } else {
        None
    };

    ServedMedia {
        status,
        headers: base_headers(target.mime, actual_len, content_range),
        body,
    }
}

fn base_headers(mime: &'static str, content_length: u64, content_range: Option<String>) -> Vec<(&'static str, String)> {
    let mut headers = vec![
        ("Content-Type", mime.to_string()),
        ("Content-Disposition", "inline".into()),
        ("Accept-Ranges", "bytes".into()),
        ("Content-Length", content_length.to_string()),
        ("Cache-Control", "no-store".into()),
        ("X-Content-Type-Options", "nosniff".into()),
        ("Referrer-Policy", "no-referrer".into()),
        ("Access-Control-Allow-Origin", "*".into()),
    ];
    if let Some(range) = content_range {
        headers.push(("Content-Range", range));
    }
    headers
}

/// Map supported video, audio, and PDF extensions to inline playback/viewer MIME types.
pub fn mime_for(file: &Path) -> Option<&'static str> {
    let ext = file.extension().and_then(|e| e.to_str())?.to_ascii_lowercase();
    match ext.as_str() {
        "mp4" | "m4v" => Some("video/mp4"),
        "webm" => Some("video/webm"),
        "mov" => Some("video/quicktime"),
        "ogv" => Some("video/ogg"),
        "3gp" => Some("video/3gpp"),
        "mkv" => Some("video/x-matroska"),
        "mp3" => Some("audio/mpeg"),
        "wav" => Some("audio/wav"),
        "m4a" => Some("audio/mp4"),
        "aac" => Some("audio/aac"),
        "ogg" | "oga" => Some("audio/ogg"),
        "flac" => Some("audio/flac"),
        "opus" => Some("audio/opus"),
        "weba" => Some("audio/webm"),
        "aif" | "aiff" => Some("audio/aiff"),
        "caf" => Some("audio/x-caf"),
        "pdf" => Some("application/pdf"),
        _ => None,
    }
}

/// Percent-encode a filename segment for URL paths.
fn encode_segment(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

/// Percent-decode a single filename segment; rejects slashes, backslashes, NUL, and invalid UTF-8.
fn decode_segment(seg: &str) -> Option<String> {
    let bytes = seg.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = std::str::from_utf8(bytes.get(i + 1..i + 3)?).ok()?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    let s = String::from_utf8(out).ok()?;
    if s.contains('\0') || s.contains('/') || s.contains('\\') || s == "." || s == ".." {
        return None;
    }
    Some(s)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(tag: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("vlx_media_{tag}_{}", uuid::Uuid::new_v4().simple()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn header<'a>(served: &'a ServedMedia, name: &str) -> Option<&'a str> {
        served.headers.iter().find(|(k, _)| k.eq_ignore_ascii_case(name)).map(|(_, v)| v.as_str())
    }

    #[test]
    fn issue_resolve_renew_and_revoke_lifecycle() {
        let dir = temp_dir("lifecycle");
        let clip = dir.join("明犀閱讀 clip.mp4");
        fs::write(&clip, b"0123456789abcdef").unwrap();

        let info = issue(clip.to_str().unwrap(), None).unwrap();
        assert_eq!(info.mime, "video/mp4");
        assert_eq!(info.size, 16);
        assert!(info.name.ends_with("%20clip.mp4"));
        assert!(renew(&info.grant_id));

        let path = format!("{}/{}", info.grant_id, info.name);
        let resolved = resolve(&path).unwrap();
        assert_eq!(resolved.mime, "video/mp4");

        // Browsers may normalize percent-encoding hex digits to lowercase.
        let lower_path = format!("{}/{}", info.grant_id, info.name.to_ascii_lowercase());
        assert!(resolve(&lower_path).is_some());

        // Another filename or traversal under the same grant must be rejected.
        assert!(resolve(&format!("{}/other.mp4", info.grant_id)).is_none());
        assert!(resolve(&format!("{}/../secret.mp4", info.grant_id)).is_none());
        assert!(resolve(&format!("{}/sub/{}", info.grant_id, info.name)).is_none());

        revoke(&info.grant_id);
        assert!(!renew(&info.grant_id));
        assert!(resolve(&path).is_none());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn issue_rejects_denied_directory_and_unsupported_extensions() {
        let dir = temp_dir("acl");
        let deny = dir.join("data");
        fs::create_dir_all(&deny).unwrap();
        let forbidden = deny.join("secret.mp4");
        fs::write(&forbidden, b"abc").unwrap();

        let err = issue(forbidden.to_str().unwrap(), Some(deny.canonicalize().unwrap())).unwrap_err();
        assert!(err.starts_with("remote_path_forbidden:"));

        let text = dir.join("notes.txt");
        fs::write(&text, b"hello").unwrap();
        assert!(issue(text.to_str().unwrap(), None).is_err());
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn parse_range_handles_standard_and_invalid_ranges() {
        assert_eq!(parse_range(None, 100), Ok(None));
        assert_eq!(parse_range(Some("bytes=0-1"), 100), Ok(Some(ByteRange { start: 0, end: 1 })));
        assert_eq!(parse_range(Some("bytes=10-"), 100), Ok(Some(ByteRange { start: 10, end: 99 })));
        assert_eq!(parse_range(Some("bytes=-25"), 100), Ok(Some(ByteRange { start: 75, end: 99 })));
        assert_eq!(parse_range(Some("bytes=50-500"), 100), Ok(Some(ByteRange { start: 50, end: 99 })));
        assert_eq!(parse_range(Some("bytes=0-1, 2-3"), 100), Ok(None));
        assert_eq!(parse_range(Some("bytes=100-"), 100), Err(()));
        assert_eq!(parse_range(Some("bytes=20-10"), 100), Err(()));
        assert_eq!(parse_range(Some("bytes=-0"), 100), Err(()));
        assert_eq!(parse_range(Some("bytes=0-0"), 0), Err(()));
    }

    #[test]
    fn serve_scheme_supports_probe_seek_head_full_and_416() {
        let dir = temp_dir("scheme");
        let clip = dir.join("sample.mp4");
        let data: Vec<u8> = (0u8..=99).collect();
        fs::write(&clip, &data).unwrap();

        let info = issue(clip.to_str().unwrap(), None).unwrap();
        let rest = format!("{}/{}", info.grant_id, info.name);

        // WKWebView / AVFoundation initial 2-byte probe.
        let probe = serve_scheme(&rest, false, Some("bytes=0-1"));
        assert_eq!(probe.status, 206);
        assert_eq!(probe.body, vec![0, 1]);
        assert_eq!(header(&probe, "Content-Type"), Some("video/mp4"));
        assert_eq!(header(&probe, "Accept-Ranges"), Some("bytes"));
        assert_eq!(header(&probe, "Content-Range"), Some("bytes 0-1/100"));
        assert_eq!(header(&probe, "Content-Length"), Some("2"));

        // Seek to middle.
        let mid = serve_scheme(&rest, false, Some("bytes=40-49"));
        assert_eq!(mid.status, 206);
        assert_eq!(mid.body, (40u8..=49).collect::<Vec<_>>());
        assert_eq!(header(&mid, "Content-Range"), Some("bytes 40-49/100"));

        // HEAD returns metadata without body.
        let head = serve_scheme(&rest, true, None);
        assert_eq!(head.status, 200);
        assert!(head.body.is_empty());
        assert_eq!(header(&head, "Content-Length"), Some("100"));
        assert_eq!(header(&head, "Accept-Ranges"), Some("bytes"));

        // Full GET for small files.
        let full = serve_scheme(&rest, false, None);
        assert_eq!(full.status, 200);
        assert_eq!(full.body, data);
        assert_eq!(header(&full, "Content-Range"), None);

        // Unsatisfiable range -> 416 with total size.
        let bad = serve_scheme(&rest, false, Some("bytes=200-300"));
        assert_eq!(bad.status, 416);
        assert_eq!(header(&bad, "Content-Range"), Some("bytes */100"));

        revoke(&info.grant_id);
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn mime_mapping_covers_video_audio_and_pdf_extensions() {
        assert_eq!(mime_for(Path::new("a.MP4")), Some("video/mp4"));
        assert_eq!(mime_for(Path::new("a.m4v")), Some("video/mp4"));
        assert_eq!(mime_for(Path::new("a.webm")), Some("video/webm"));
        assert_eq!(mime_for(Path::new("a.mov")), Some("video/quicktime"));
        assert_eq!(mime_for(Path::new("a.3gp")), Some("video/3gpp"));
        assert_eq!(mime_for(Path::new("a.mkv")), Some("video/x-matroska"));
        assert_eq!(mime_for(Path::new("a.mp3")), Some("audio/mpeg"));
        assert_eq!(mime_for(Path::new("a.wav")), Some("audio/wav"));
        assert_eq!(mime_for(Path::new("a.m4a")), Some("audio/mp4"));
        assert_eq!(mime_for(Path::new("a.flac")), Some("audio/flac"));
        assert_eq!(mime_for(Path::new("a.aiff")), Some("audio/aiff"));
        assert_eq!(mime_for(Path::new("a.caf")), Some("audio/x-caf"));
        assert_eq!(mime_for(Path::new("a.PDF")), Some("application/pdf"));
        assert_eq!(mime_for(Path::new("a.docx")), None);
    }

    #[test]
    fn serve_scheme_serves_pdf_inline() {
        let dir = temp_dir("pdf");
        let pdf = dir.join("report.pdf");
        fs::write(&pdf, b"%PDF-1.7\n").unwrap();

        let info = issue(pdf.to_str().unwrap(), None).unwrap();
        assert_eq!(info.mime, "application/pdf");
        let rest = format!("{}/{}", info.grant_id, info.name);
        let served = serve_scheme(&rest, false, None);
        assert_eq!(served.status, 200);
        assert_eq!(header(&served, "Content-Type"), Some("application/pdf"));
        assert_eq!(header(&served, "Content-Disposition"), Some("inline"));
        assert_eq!(served.body, b"%PDF-1.7\n");

        revoke(&info.grant_id);
        let _ = fs::remove_dir_all(&dir);
    }
}
