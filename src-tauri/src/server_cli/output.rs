//! Shared CLI output helpers, JSON formatting, humanizers, and terminal prompts for `vela-server`.

use std::io::{IsTerminal, Write};

/// Global output mode flags shared across `vela-server` subcommands.
#[derive(Debug, Clone, Copy, Default)]
pub struct OutputMode {
    pub json: bool,
    pub quiet: bool,
    pub verbose: bool,
}

impl OutputMode {
    /// Emit a human-facing line when neither `--json` nor `--quiet` is active.
    pub fn say(self, msg: &str) {
        if !self.json && !self.quiet {
            let mut out = std::io::stdout().lock();
            let _ = writeln!(out, "{msg}");
        }
    }

    /// Emit verbose diagnostic output on stderr when `--verbose` is active.
    pub fn detail(self, msg: &str) {
        if self.verbose && !self.quiet {
            eprintln!("  [debug] {msg}");
        }
    }
}

/// Serialize `value` as pretty-printed JSON to stdout, ignoring `BrokenPipe` when piped to `head`/`grep -q`.
pub fn print_json<T: serde::Serialize>(value: &T) -> Result<(), String> {
    let mut text = serde_json::to_string_pretty(value)
        .map_err(|e| format!("failed to format JSON output: {e}"))?;
    text.push('\n');
    let mut out = std::io::stdout().lock();
    if let Err(e) = out.write_all(text.as_bytes()).and_then(|_| out.flush()) {
        if e.kind() != std::io::ErrorKind::BrokenPipe {
            return Err(format!("failed to write JSON output: {e}"));
        }
    }
    Ok(())
}

/// Format a Unix timestamp in seconds as `YYYY-MM-DD HH:MM UTC`.
pub fn format_utc(secs: u64) -> String {
    if secs == 0 {
        return "-".to_string();
    }
    time::OffsetDateTime::from_unix_timestamp(secs as i64)
        .map(|t| {
            format!(
                "{:04}-{:02}-{:02} {:02}:{:02} UTC",
                t.year(),
                t.month() as u8,
                t.day(),
                t.hour(),
                t.minute()
            )
        })
        .unwrap_or_else(|_| "-".to_string())
}

/// Current Unix timestamp in seconds.
pub fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Format an elapsed duration in seconds into a concise human string (`45s`, `12m 04s`, `3h 18m`, `2d 5h`).
pub fn format_duration(secs: u64) -> String {
    if secs < 60 {
        return format!("{secs}s");
    }
    let mins = secs / 60;
    let rem_s = secs % 60;
    if mins < 60 {
        return format!("{mins}m {rem_s:02}s");
    }
    let hours = mins / 60;
    let rem_m = mins % 60;
    if hours < 24 {
        return format!("{hours}h {rem_m:02}m");
    }
    let days = hours / 24;
    let rem_h = hours % 24;
    format!("{days}d {rem_h}h")
}

/// Format a byte count into human binary units (`KiB`, `MiB`, `GiB`).
pub fn format_bytes(bytes: u64) -> String {
    const KIB: f64 = 1024.0;
    const MIB: f64 = KIB * 1024.0;
    const GIB: f64 = MIB * 1024.0;
    let b = bytes as f64;
    if b >= GIB {
        format!("{:.1} GiB", b / GIB)
    } else if b >= MIB {
        format!("{:.1} MiB", b / MIB)
    } else if b >= KIB {
        format!("{:.1} KiB", b / KIB)
    } else {
        format!("{bytes} B")
    }
}

/// Prompt for a single line on an interactive terminal, returning `default` when input is empty.
pub fn prompt_line(label: &str, default: Option<&str>) -> Result<String, String> {
    if !std::io::stdin().is_terminal() {
        return Err("interactive input requires a terminal.".into());
    }
    match default {
        Some(def) if !def.is_empty() => print!("{label} [{def}]: "),
        _ => print!("{label}: "),
    }
    std::io::stdout()
        .flush()
        .map_err(|_| "cannot write prompt to terminal.".to_string())?;
    let mut buf = String::new();
    std::io::stdin()
        .read_line(&mut buf)
        .map_err(|_| "cannot read input from terminal.".to_string())?;
    let trimmed = buf.trim();
    if trimmed.is_empty() {
        Ok(default.unwrap_or("").to_string())
    } else {
        Ok(trimmed.to_string())
    }
}

/// Prompt for a yes/no confirmation on an interactive terminal.
pub fn prompt_yes_no(label: &str, default_yes: bool) -> Result<bool, String> {
    if !std::io::stdin().is_terminal() {
        return Err("confirmation requires an interactive terminal (or pass `--yes`).".into());
    }
    let suffix = if default_yes { "[Y/n]" } else { "[y/N]" };
    print!("{label} {suffix}: ");
    std::io::stdout()
        .flush()
        .map_err(|_| "cannot write prompt to terminal.".to_string())?;
    let mut buf = String::new();
    std::io::stdin()
        .read_line(&mut buf)
        .map_err(|_| "cannot read confirmation from terminal.".to_string())?;
    let trimmed = buf.trim().to_ascii_lowercase();
    match trimmed.as_str() {
        "" => Ok(default_yes),
        "y" | "yes" => Ok(true),
        "n" | "no" => Ok(false),
        _ => Ok(false),
    }
}

/// Read a password from the terminal with echo disabled.
pub fn prompt_hidden_password(label: &str) -> Result<String, String> {
    if !std::io::stdin().is_terminal() {
        return Err(
            "cannot prompt for a password without a terminal; pass `--stdin` or `--password-file`."
                .into(),
        );
    }
    print!("{label}: ");
    std::io::stdout()
        .flush()
        .map_err(|_| "cannot write password prompt to terminal.".to_string())?;

    let line = read_line_no_echo()?;
    println!();
    let trimmed = line.trim_end_matches(['\r', '\n']);
    if trimmed.trim().is_empty() {
        return Err("password cannot be empty.".into());
    }
    Ok(trimmed.to_string())
}

#[cfg(unix)]
fn read_line_no_echo() -> Result<String, String> {
    use std::os::fd::AsRawFd;
    let fd = std::io::stdin().as_raw_fd();
    let mut orig: libc::termios = unsafe { std::mem::zeroed() };
    let has_tty = unsafe { libc::tcgetattr(fd, &mut orig) } == 0;

    struct EchoRestore {
        fd: i32,
        orig: libc::termios,
        active: bool,
    }
    impl Drop for EchoRestore {
        fn drop(&mut self) {
            if self.active {
                unsafe {
                    let _ = libc::tcsetattr(self.fd, libc::TCSANOW, &self.orig);
                }
            }
        }
    }

    let _guard = if has_tty {
        let mut muted = orig;
        muted.c_lflag &= !libc::ECHO;
        let applied = unsafe { libc::tcsetattr(fd, libc::TCSANOW, &muted) } == 0;
        EchoRestore {
            fd,
            orig,
            active: applied,
        }
    } else {
        EchoRestore {
            fd,
            orig,
            active: false,
        }
    };

    let mut line = String::new();
    std::io::stdin()
        .read_line(&mut line)
        .map_err(|_| "cannot read password from terminal.".to_string())?;
    Ok(line)
}

#[cfg(windows)]
fn read_line_no_echo() -> Result<String, String> {
    const STD_INPUT_HANDLE: u32 = (-10i32) as u32;
    const ENABLE_ECHO_INPUT: u32 = 0x0004;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetStdHandle(n_std_handle: u32) -> isize;
        fn GetConsoleMode(h_console_handle: isize, lp_mode: *mut u32) -> i32;
        fn SetConsoleMode(h_console_handle: isize, dw_mode: u32) -> i32;
    }

    struct EchoRestore {
        handle: isize,
        orig_mode: u32,
        active: bool,
    }
    impl Drop for EchoRestore {
        fn drop(&mut self) {
            if self.active {
                unsafe {
                    let _ = SetConsoleMode(self.handle, self.orig_mode);
                }
            }
        }
    }

    let handle = unsafe { GetStdHandle(STD_INPUT_HANDLE) };
    let mut orig_mode: u32 = 0;
    let has_mode = handle != 0 && handle != -1 && unsafe { GetConsoleMode(handle, &mut orig_mode) } != 0;
    let _guard = if has_mode {
        let applied = unsafe { SetConsoleMode(handle, orig_mode & !ENABLE_ECHO_INPUT) } != 0;
        EchoRestore {
            handle,
            orig_mode,
            active: applied,
        }
    } else {
        EchoRestore {
            handle,
            orig_mode: 0,
            active: false,
        }
    };

    let mut line = String::new();
    std::io::stdin()
        .read_line(&mut line)
        .map_err(|_| "cannot read password from terminal.".to_string())?;
    Ok(line)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_durations_and_bytes_cleanly() {
        assert_eq!(format_duration(9), "9s");
        assert_eq!(format_duration(125), "2m 05s");
        assert_eq!(format_duration(3661), "1h 01m");
        assert_eq!(format_duration(90_000), "1d 1h");
        assert_eq!(format_bytes(512), "512 B");
        assert_eq!(format_bytes(2048), "2.0 KiB");
        assert_eq!(format_bytes(5 * 1024 * 1024), "5.0 MiB");
    }
}
