//! User port forwarding for SSH remote windows: remote port detection, per-session forward registry, and
//! the `vlx://ports-request` handler. The remote window cannot invoke local commands, so every request
//! is answered with a full `ssh://ports-state` snapshot instead of a reply.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::{Mutex, MutexGuard, OnceLock};

use crate::ssh_remote::{RemoteShell, RemoteSystem, SshTransport};

/// Most user forwards one SSH session may hold.
pub const MAX_FORWARDS: usize = 20;

// Stable codes the frontend maps to localized text (`mapBackendError`); detail follows the first colon and may be empty.
const ERR_INVALID_PORT: &str = "ports_invalid_port";
const ERR_MISSING_PORT: &str = "ports_missing_port:";
const ERR_UNKNOWN_ACTION: &str = "ports_unknown_action";
const ERR_LIMIT: &str = "ports_limit";
const ERR_NOT_FORWARDED: &str = "ports_not_forwarded";

fn limit_error() -> String {
    format!("{ERR_LIMIT}:{MAX_FORWARDS}")
}

/// `/proc/net/tcp{,6}` local addresses for 127.0.0.1, 0.0.0.0, ::1 and ::. The kernel prints each 32-bit
/// word in host byte order, so 127.0.0.1 reads `0100007F` on the little-endian hosts vela-server ships for.
const LOOPBACK_OR_ANY: [&str; 4] = [
    "0100007F",
    "00000000",
    "00000000000000000000000001000000",
    "00000000000000000000000000000000",
];

/// Ports in LISTEN state (`0A`) on loopback or any address, sorted and deduplicated across IPv4/IPv6,
/// skipping sockets whose inode is in `exclude_inodes`.
pub fn parse_listening_ports(raw: &str, exclude_inodes: &HashSet<u64>) -> Vec<u16> {
    let mut ports: Vec<u16> = parse_listening_sockets(raw)
        .into_iter()
        .filter(|(_, inode)| !exclude_inodes.contains(inode))
        .map(|(port, _)| port)
        .collect();
    ports.sort_unstable();
    ports.dedup();
    ports
}

/// `(port, socket inode)` for every LISTEN row on loopback or any address.
fn parse_listening_sockets(raw: &str) -> Vec<(u16, u64)> {
    raw.lines()
        .filter_map(|line| {
            let mut cols = line.split_whitespace();
            cols.next()?;
            let local = cols.next()?;
            cols.next()?;
            if cols.next()? != "0A" {
                return None;
            }
            let (addr, port) = local.split_once(':')?;
            if !LOOPBACK_OR_ANY.contains(&addr) {
                return None;
            }
            // After the state: tx:rx, tr:tm, retrnsmt, uid, timeout, inode.
            let inode = cols.nth(5)?.parse().ok()?;
            Some((u16::from_str_radix(port, 16).ok()?, inode))
        })
        .collect()
}

/// Inodes of the sockets in an `ls -l /proc/<pid>/fd` listing (`... 7 -> socket:[12345]`); pipes, files and
/// anon inodes are ignored.
pub fn parse_socket_inodes(listing: &str) -> HashSet<u64> {
    listing
        .lines()
        .filter_map(|line| {
            let (_, target) = line.split_once(" -> socket:[")?;
            target.trim_end().strip_suffix(']')?.parse().ok()
        })
        .collect()
}

/// Ports worth offering: unprivileged, not the vela-server tunnel target, not already forwarded.
pub fn filter_detected(listening: &[u16], service_rport: Option<u16>, forwarded: &[u16]) -> Vec<u16> {
    listening
        .iter()
        .copied()
        .filter(|p| *p >= 1024 && Some(*p) != service_rport && !forwarded.contains(p))
        .collect()
}

/// Raw `vlx://ports-request` payload. `rport` is wide so out-of-range numbers reach validation instead of
/// failing deserialization silently.
#[derive(Debug, serde::Deserialize)]
pub struct PortsRequest {
    pub session: String,
    pub action: String,
    pub rport: Option<i64>,
}

#[derive(Debug, PartialEq, Eq, Clone, Copy)]
pub enum PortsAction {
    List,
    Forward(u16),
    Unforward(u16),
    Open(u16),
}

pub fn parse_action(req: &PortsRequest) -> Result<PortsAction, String> {
    let port = || match req.rport {
        Some(p) if (1..=65535).contains(&p) => Ok(p as u16),
        Some(p) => Err(format!("{ERR_INVALID_PORT}:{p}")),
        None => Err(ERR_MISSING_PORT.to_string()),
    };
    match req.action.as_str() {
        "list" => Ok(PortsAction::List),
        "forward" => port().map(PortsAction::Forward),
        "unforward" => port().map(PortsAction::Unforward),
        "open" => port().map(PortsAction::Open),
        other => Err(format!("{ERR_UNKNOWN_ACTION}:{other}")),
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ForwardSource {
    Manual,
    Detected,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct Forward {
    pub rport: u16,
    pub lport: u16,
    pub source: ForwardSource,
}

/// Full `ssh://ports-state` payload; the last snapshot a window receives wins.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PortsSnapshot {
    pub session: String,
    pub detected: Vec<u16>,
    pub forwards: Vec<Forward>,
    pub detection_available: bool,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub port_processes: BTreeMap<u16, String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// One SSH session's user forwards plus the last detection result.
#[derive(Default)]
pub struct ForwardRegistry {
    service_rport: Option<u16>,
    service_pid: Option<u32>,
    forwards: BTreeMap<u16, Forward>,
    listening: Vec<u16>,
    port_processes: BTreeMap<u16, String>,
    detection_available: bool,
    detecting: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub enum InsertOutcome {
    Inserted,
    Duplicate,
    Full,
}

impl ForwardRegistry {
    pub fn lport_of(&self, rport: u16) -> Option<u16> {
        self.forwards.get(&rport).map(|f| f.lport)
    }

    pub fn check_capacity(&self) -> Result<(), String> {
        if self.forwards.len() >= MAX_FORWARDS {
            return Err(limit_error());
        }
        Ok(())
    }

    pub fn source_for(&self, rport: u16) -> ForwardSource {
        if self.detected().contains(&rport) {
            ForwardSource::Detected
        } else {
            ForwardSource::Manual
        }
    }

    /// Returns false, keeping the existing entry, when the remote port is already forwarded.
    pub fn insert(&mut self, forward: Forward) -> bool {
        if self.forwards.contains_key(&forward.rport) {
            return false;
        }
        self.forwards.insert(forward.rport, forward);
        true
    }

    /// Atomic check-and-insert for a forward opened after the pre-open capacity check, which a concurrent
    /// request may have outdated.
    pub fn insert_within_cap(&mut self, forward: Forward) -> InsertOutcome {
        if self.forwards.contains_key(&forward.rport) {
            return InsertOutcome::Duplicate;
        }
        if self.check_capacity().is_err() {
            return InsertOutcome::Full;
        }
        self.insert(forward);
        InsertOutcome::Inserted
    }

    pub fn remove(&mut self, rport: u16) -> Option<Forward> {
        self.forwards.remove(&rport)
    }

    /// `None` means detection failed or is unsupported on the remote host.
    pub fn set_listening(&mut self, listening: Option<Vec<u16>>) {
        self.detection_available = listening.is_some();
        self.listening = listening.unwrap_or_default();
        if !self.detection_available {
            self.port_processes.clear();
        }
    }

    pub fn set_listening_with_processes(
        &mut self,
        result: Option<(Vec<u16>, BTreeMap<u16, String>)>,
    ) {
        match result {
            Some((ports, procs)) => {
                self.detection_available = true;
                self.listening = ports;
                self.port_processes = procs;
            }
            None => {
                self.detection_available = false;
                self.listening.clear();
                self.port_processes.clear();
            }
        }
    }

    fn detected(&self) -> Vec<u16> {
        let forwarded: Vec<u16> = self.forwards.keys().copied().collect();
        filter_detected(&self.listening, self.service_rport, &forwarded)
    }

    pub fn snapshot(&self, session: &str, error: Option<String>) -> PortsSnapshot {
        let detected = self.detected();
        let mut port_processes = BTreeMap::new();
        for &p in detected.iter().chain(self.forwards.keys()) {
            if let Some(name) = self.port_processes.get(&p) {
                port_processes.insert(p, name.clone());
            }
        }
        PortsSnapshot {
            session: session.to_string(),
            detected,
            forwards: self.forwards.values().cloned().collect(),
            detection_available: self.detection_available,
            port_processes,
            error,
        }
    }
}

static REGISTRIES: OnceLock<Mutex<HashMap<String, ForwardRegistry>>> = OnceLock::new();

/// Registry data is plain, so a poisoned lock is safe to recover and keeps disconnect cleanup working.
fn registries() -> MutexGuard<'static, HashMap<String, ForwardRegistry>> {
    REGISTRIES
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

fn with_registry<R>(session: &str, f: impl FnOnce(&mut ForwardRegistry) -> R) -> R {
    f(registries().entry(session.to_string()).or_default())
}

/// Record the remote port the vela-server tunnel targets, and its PID when known, so detection never
/// offers vela-server's own listeners.
pub fn set_service_port(session: &str, rport: u16, pid: Option<u32>) {
    with_registry(session, |r| {
        r.service_rport = Some(rport);
        r.service_pid = pid;
    });
}

/// Drop a session's registry and return the local ports of its forwards so the caller can close them.
pub fn forget_session(session: &str) -> Vec<u16> {
    registries()
        .remove(session)
        .map(|r| r.forwards.values().map(|f| f.lport).collect())
        .unwrap_or_default()
}

/// Snapshot a session's desired user forwards without clearing the registry, so tunnel rebuilds can
/// recreate them across retries.
pub fn snapshot_forwards(session: &str) -> Vec<Forward> {
    registries()
        .get(session)
        .map(|r| r.forwards.values().cloned().collect())
        .unwrap_or_default()
}

/// Restore user forwards after a tunnel rebuild using `open_forward(rport, preferred_lport)`.
/// Prefers each forward's original local port, updates the registry with the live forwards, and
/// returns the refreshed `PortsSnapshot` for broadcasting to remote windows.
pub fn restore_forwards<F>(session: &str, desired: &[Forward], mut open_forward: F) -> PortsSnapshot
where
    F: FnMut(u16, Option<u16>) -> Result<u16, String>,
{
    let mut restored = Vec::with_capacity(desired.len());
    let mut first_err: Option<String> = None;
    for fwd in desired {
        match open_forward(fwd.rport, Some(fwd.lport)) {
            Ok(lport) => restored.push(Forward {
                rport: fwd.rport,
                lport,
                source: fwd.source,
            }),
            Err(e) => {
                crate::diagnostic_warn!(
                    "[ssh-ports] failed to restore forward {} -> {} for {}: {}",
                    fwd.rport,
                    fwd.lport,
                    session,
                    e
                );
                if first_err.is_none() {
                    first_err = Some(e);
                }
            }
        }
    }
    with_registry(session, |r| {
        r.forwards.clear();
        for f in restored {
            r.forwards.insert(f.rport, f);
        }
        r.snapshot(session, first_err)
    })
}

/// `2>/dev/null; true` keeps hosts without IPv6 (no tcp6 file) from failing the whole command; output
/// without the `local_address` header (macOS, PowerShell) means detection is unavailable.
const PROC_NET_CMD: &str = "cat /proc/net/tcp /proc/net/tcp6 2>/dev/null; echo ---vela-procs---; ss -ltnp 2>/dev/null; true";

const FD_MARKER: &str = "---vela-fds---";
const PROCS_MARKER: &str = "---vela-procs---";

/// With a known service PID the same exec also lists that process's fds, so its own listeners (e.g. the
/// hook server on a random port) can be told apart from the user's.
fn proc_net_cmd(service_pid: Option<u32>) -> String {
    match service_pid {
        Some(pid) => format!(
            "cat /proc/net/tcp /proc/net/tcp6 2>/dev/null; echo {FD_MARKER}; ls -l /proc/{pid}/fd 2>/dev/null; echo {PROCS_MARKER}; ss -ltnp 2>/dev/null; true"
        ),
        None => PROC_NET_CMD.to_string(),
    }
}

/// Extract `port -> process` mappings from Linux `ss -ltnp` output, skipping `exclude_pid`.
pub fn parse_linux_ss_processes(raw: &str, exclude_pid: Option<u32>) -> BTreeMap<u16, String> {
    let mut map = BTreeMap::new();
    for line in raw.lines() {
        if !line.contains("LISTEN") || !line.contains("users:(") {
            continue;
        }
        let cols: Vec<&str> = line.split_whitespace().collect();
        // `ss -ltnp`: State Recv-Q Send-Q Local_Address:Port Peer_Address:Port Process
        if cols.len() < 6 {
            continue;
        }
        let local = cols[3];
        let Some((raw_addr, port_str)) = local.rsplit_once(':') else {
            continue;
        };
        let addr = raw_addr.trim_start_matches('[').trim_end_matches(']');
        if addr != "*" && !is_loopback_or_any_ip(addr) {
            continue;
        }
        let Ok(port) = port_str.parse::<u16>() else {
            continue;
        };
        let proc_col = cols[5..].join(" ");
        if let Some(pid_start) = proc_col.find("pid=") {
            let pid_digits: String = proc_col[pid_start + 4..]
                .chars()
                .take_while(|c| c.is_ascii_digit())
                .collect();
            if let Ok(pid) = pid_digits.parse::<u32>() {
                if exclude_pid == Some(pid) {
                    continue;
                }
            }
        }
        if let Some(q1) = proc_col.find('"') {
            if let Some(q2) = proc_col[q1 + 1..].find('"') {
                let name = proc_col[q1 + 1..q1 + 1 + q2].trim();
                if !name.is_empty() {
                    map.entry(port).or_insert_with(|| name.to_string());
                }
            }
        }
    }
    map
}

/// Exact PID, not its descendants: remote terminals and the user's dev servers are children of vela-server
/// and must stay visible. An empty or unreadable fd listing excludes nothing.
fn parse_detection(out: &str) -> Vec<u16> {
    let (before_procs, _) = out.split_once(PROCS_MARKER).unwrap_or((out, ""));
    let (tcp, fds) = before_procs.split_once(FD_MARKER).unwrap_or((before_procs, ""));
    parse_listening_ports(tcp, &parse_socket_inodes(fds))
}

fn parse_detection_with_processes(out: &str, service_pid: Option<u32>) -> (Vec<u16>, BTreeMap<u16, String>) {
    let (before_procs, procs_section) = out.split_once(PROCS_MARKER).unwrap_or((out, ""));
    let (tcp, fds) = before_procs.split_once(FD_MARKER).unwrap_or((before_procs, ""));
    let ports = parse_listening_ports(tcp, &parse_socket_inodes(fds));
    let procs = parse_linux_ss_processes(procs_section, service_pid);
    (ports, procs)
}

const MACOS_LSOF_MARKER: &str = "---vela-macos-lsof---";

/// Prefer `/usr/sbin/netstat -anv -p tcp` (fast, lists all TCP listeners with PIDs) and fall back to
/// `/usr/sbin/lsof` when netstat returns empty (e.g. restricted environments). Wrapped in `/bin/sh -c`
/// with only double quotes inside so it works regardless of whether the remote login shell is zsh, bash,
/// sh, fish, or csh/tcsh.
const MACOS_DETECT_CMD: &str = "/bin/sh -c 'out=$(/usr/sbin/netstat -anv -p tcp 2>/dev/null || true); \
case \"$out\" in *Proto*\"Local Address\"*) printf \"%s\\n\" \"$out\" ;; *) \
if [ -x /usr/sbin/lsof ]; then printf \"%s\\n\" \"---vela-macos-lsof---\"; \
/usr/sbin/lsof -nP -iTCP -sTCP:LISTEN -F pcn 2>/dev/null || true; fi ;; esac'";

const WIN_PORTS_MARKER: &str = "---vela-win-ports---";
const WIN_NETSTAT_MARKER: &str = "---vela-win-netstat---";
const WIN_PID_MARKER: &str = "---vela-win-pid---";

/// Pure ASCII PowerShell script (required by `ps_stdin`). Prefers `Get-NetTCPConnection`, which is
/// locale-independent across all Windows languages, and falls back to `netstat.exe -ano` if the
/// NetTCPIP cmdlet is unavailable or fails.
const WIN_PS_DETECT_CMD: &str = "\
$ErrorActionPreference='Stop'; $ok=$false; \
if(Get-Command Get-NetTCPConnection -ErrorAction SilentlyContinue){\
try{$rows=Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue; \
Write-Output '---vela-win-ports---'; \
if($rows){foreach($r in $rows){$pn='';try{$pn=(Get-Process -Id $r.OwningProcess -ErrorAction SilentlyContinue).ProcessName}catch{};Write-Output \"$($r.LocalAddress)|$($r.LocalPort)|$($r.OwningProcess)|$pn\"}}; \
$ok=$true}catch{}}; \
if(-not $ok){$o=& \"$env:SystemRoot\\System32\\netstat.exe\" -ano; \
if($LASTEXITCODE -eq 0){Write-Output '---vela-win-netstat---'; $o}}";

/// Cygwin/MSYS Windows remotes run a POSIX shell without Linux `/proc/net/tcp`, so invoke Windows's own
/// `netstat.exe -ano`. When `service_pid` is known, also read `/proc/<pid>/winpid` because `$!` in Cygwin
/// is a Cygwin PID while `netstat.exe` reports Win32 PIDs.
fn win_posix_detect_cmd(service_pid: Option<u32>) -> String {
    let locate = "ns=$(command -v netstat.exe 2>/dev/null || true); \
                  if [ -z \"$ns\" ] && command -v cygpath >/dev/null 2>&1; then \
                    ns=\"$(cygpath -u \"${SYSTEMROOT:-C:\\Windows}\")/System32/netstat.exe\"; \
                  fi; ";
    match service_pid {
        Some(pid) => format!(
            "{locate}if [ -n \"$ns\" ] && out=$(\"$ns\" -ano 2>/dev/null); then \
             wp=$(cat /proc/{pid}/winpid 2>/dev/null || true); \
             printf '%s\\n%s\\n%s\\n%s\\n' '{WIN_NETSTAT_MARKER}' \"$out\" '{WIN_PID_MARKER}' \"$wp\"; fi"
        ),
        None => format!(
            "{locate}if [ -n \"$ns\" ] && out=$(\"$ns\" -ano 2>/dev/null); then \
             printf '%s\\n%s\\n' '{WIN_NETSTAT_MARKER}' \"$out\"; fi"
        ),
    }
}

fn is_loopback_or_any_ip(addr: &str) -> bool {
    matches!(addr, "127.0.0.1" | "0.0.0.0" | "::1" | "::" | "::ffff:127.0.0.1")
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum MacosPidCol {
    /// Modern macOS (Sonoma+): `process:pid` appears after `skip` numeric columns following `(state)`.
    ProcessColonPid(usize),
    /// Older macOS (Big Sur/Monterey/Ventura): numeric `pid` sits at `idx` tokens after `(state)`.
    PidIndex(usize),
    /// Header did not expose a PID column; keep all listening sockets.
    None,
}

fn macos_pid_column(header: &str) -> MacosPidCol {
    let Some((_, after_state)) = header.split_once("(state)") else {
        return MacosPidCol::None;
    };
    let cols: Vec<&str> = after_state.split_whitespace().collect();
    if let Some(i) = cols.iter().position(|c| *c == "process:pid") {
        MacosPidCol::ProcessColonPid(i)
    } else if let Some(i) = cols.iter().position(|c| *c == "pid") {
        MacosPidCol::PidIndex(i)
    } else {
        MacosPidCol::None
    }
}

/// Parse macOS `netstat -anv -p tcp` output into sorted, deduplicated listening TCP ports on loopback
/// or wildcard addresses, optionally skipping sockets owned by `exclude_pid`.
///
/// Returns `None` when the output lacks the `netstat` header, which signals that detection failed.
pub fn parse_macos_netstat(raw: &str, exclude_pid: Option<u32>) -> Option<Vec<u16>> {
    parse_macos_netstat_with_processes(raw, exclude_pid).map(|(ports, _)| ports)
}

pub fn parse_macos_netstat_with_processes(
    raw: &str,
    exclude_pid: Option<u32>,
) -> Option<(Vec<u16>, BTreeMap<u16, String>)> {
    let header = raw
        .lines()
        .find(|l| l.contains("Proto") && l.contains("Local Address") && l.contains("(state)"))?;
    let pid_col = macos_pid_column(header);

    let mut ports: Vec<u16> = Vec::new();
    let mut procs: BTreeMap<u16, String> = BTreeMap::new();
    for line in raw.lines() {
        let mut cols = line.split_whitespace();
        let Some(proto) = cols.next() else { continue };
        if !proto.starts_with("tcp") {
            continue;
        }
        let Some(_recv_q) = cols.next() else { continue };
        let Some(_send_q) = cols.next() else { continue };
        let Some(local) = cols.next() else { continue };
        let Some(_foreign) = cols.next() else { continue };
        let Some(state) = cols.next() else { continue };
        if state != "LISTEN" {
            continue;
        }
        let Some((addr, port_str)) = local.rsplit_once('.') else { continue };
        if addr != "*" && !is_loopback_or_any_ip(addr) {
            continue;
        }
        let Ok(port) = port_str.parse::<u16>() else { continue };
        let (row_pid, proc_name) = match pid_col {
            MacosPidCol::ProcessColonPid(skip) => {
                let mut name_parts: Vec<&str> = Vec::new();
                let mut found_pid = None;
                for tok in cols.skip(skip) {
                    if let Some((prefix, pid_s)) = tok.rsplit_once(':') {
                        if let Ok(p) = pid_s.parse::<u32>() {
                            if !prefix.is_empty() {
                                name_parts.push(prefix);
                            }
                            found_pid = Some(p);
                            break;
                        }
                    }
                    name_parts.push(tok);
                }
                let name = if found_pid.is_some() && !name_parts.is_empty() {
                    Some(name_parts.join(" "))
                } else {
                    None
                };
                (found_pid, name)
            }
            MacosPidCol::PidIndex(idx) => {
                (cols.nth(idx).and_then(|tok| tok.parse::<u32>().ok()), None)
            }
            MacosPidCol::None => (None, None),
        };
        if exclude_pid.is_some() && row_pid == exclude_pid {
            continue;
        }
        ports.push(port);
        if let Some(name) = proc_name {
            procs.entry(port).or_insert(name);
        }
    }
    ports.sort_unstable();
    ports.dedup();
    Some((ports, procs))
}

/// Parse macOS `lsof -nP -iTCP -sTCP:LISTEN -F pcn` (or `-F pn`) output preceded by `MACOS_LSOF_MARKER`.
pub fn parse_macos_lsof(raw: &str, exclude_pid: Option<u32>) -> Option<Vec<u16>> {
    parse_macos_lsof_with_processes(raw, exclude_pid).map(|(ports, _)| ports)
}

pub fn parse_macos_lsof_with_processes(
    raw: &str,
    exclude_pid: Option<u32>,
) -> Option<(Vec<u16>, BTreeMap<u16, String>)> {
    let (_, body) = raw.split_once(MACOS_LSOF_MARKER)?;
    let mut current_pid: Option<u32> = None;
    let mut current_cmd: Option<String> = None;
    let mut ports: Vec<u16> = Vec::new();
    let mut procs: BTreeMap<u16, String> = BTreeMap::new();
    for line in body.lines() {
        let line = line.trim();
        if let Some(pid_str) = line.strip_prefix('p') {
            current_pid = pid_str.parse::<u32>().ok();
            current_cmd = None;
            continue;
        }
        if let Some(cmd_str) = line.strip_prefix('c') {
            let trimmed = cmd_str.trim();
            if !trimmed.is_empty() {
                current_cmd = Some(trimmed.to_string());
            }
            continue;
        }
        let Some(name) = line.strip_prefix('n') else {
            continue;
        };
        if name.contains("->") {
            continue;
        }
        let Some((raw_addr, port_str)) = name.rsplit_once(':') else {
            continue;
        };
        let addr = raw_addr.trim_start_matches('[').trim_end_matches(']');
        if addr != "*" && !is_loopback_or_any_ip(addr) {
            continue;
        }
        if exclude_pid.is_some() && current_pid == exclude_pid {
            continue;
        }
        if let Ok(port) = port_str.parse::<u16>() {
            ports.push(port);
            if let Some(ref cmd) = current_cmd {
                procs.entry(port).or_insert_with(|| cmd.clone());
            }
        }
    }
    ports.sort_unstable();
    ports.dedup();
    Some((ports, procs))
}

#[cfg(test)]
fn parse_macos_detection(raw: &str, exclude_pid: Option<u32>) -> Option<Vec<u16>> {
    parse_macos_detection_with_processes(raw, exclude_pid).map(|(ports, _)| ports)
}

fn parse_macos_detection_with_processes(
    raw: &str,
    exclude_pid: Option<u32>,
) -> Option<(Vec<u16>, BTreeMap<u16, String>)> {
    if raw.contains(MACOS_LSOF_MARKER) {
        parse_macos_lsof_with_processes(raw, exclude_pid)
    } else {
        parse_macos_netstat_with_processes(raw, exclude_pid)
    }
}

/// Parse `Get-NetTCPConnection` rows (`LocalAddress|LocalPort|OwningProcess[|ProcessName]`) preceded by
/// `WIN_PORTS_MARKER`, keeping only loopback or wildcard addresses and excluding `exclude_pid`.
pub fn parse_windows_ports(raw: &str, exclude_pid: Option<u32>) -> Option<Vec<u16>> {
    parse_windows_ports_with_processes(raw, exclude_pid).map(|(ports, _)| ports)
}

pub fn parse_windows_ports_with_processes(
    raw: &str,
    exclude_pid: Option<u32>,
) -> Option<(Vec<u16>, BTreeMap<u16, String>)> {
    let (_, body) = raw.split_once(WIN_PORTS_MARKER)?;
    let mut ports: Vec<u16> = Vec::new();
    let mut procs: BTreeMap<u16, String> = BTreeMap::new();
    for line in body.lines() {
        let mut parts = line.trim().split('|');
        let Some(addr) = parts.next().map(str::trim) else { continue };
        let Some(port) = parts.next().and_then(|s| s.trim().parse::<u16>().ok()) else { continue };
        let Some(pid) = parts.next().and_then(|s| s.trim().parse::<u32>().ok()) else { continue };
        let proc_name = parts.next().map(str::trim).filter(|s| !s.is_empty());
        if !is_loopback_or_any_ip(addr) {
            continue;
        }
        if exclude_pid == Some(pid) {
            continue;
        }
        ports.push(port);
        if let Some(name) = proc_name {
            procs.entry(port).or_insert_with(|| name.to_string());
        }
    }
    ports.sort_unstable();
    ports.dedup();
    Some((ports, procs))
}

/// Parse Windows `netstat.exe -ano` output preceded by `WIN_NETSTAT_MARKER`.
///
/// Works across all Windows locales: some locales translate `LISTENING` (e.g. German `ABHÖREN`),
/// while listening TCP rows always carry a zero foreign endpoint (`0.0.0.0:0` or `[::]:0`) and are
/// never `BOUND` (which only appears with `-q`). When `WIN_PID_MARKER` is present (Cygwin/MSYS),
/// the Win32 PID after that marker replaces `exclude_pid`.
pub fn parse_windows_netstat(raw: &str, exclude_pid: Option<u32>) -> Option<Vec<u16>> {
    let (_, rest) = raw.split_once(WIN_NETSTAT_MARKER)?;
    let (body, eff_exclude_pid) = match rest.split_once(WIN_PID_MARKER) {
        Some((netstat_out, winpid)) => (netstat_out, winpid.trim().parse::<u32>().ok()),
        None => (rest, exclude_pid),
    };
    let mut ports: Vec<u16> = body
        .lines()
        .filter_map(|line| {
            let mut cols = line.split_whitespace();
            let proto = cols.next()?;
            if !proto.eq_ignore_ascii_case("TCP") {
                return None;
            }
            let local = cols.next()?;
            let foreign = cols.next()?;
            let state = cols.next()?;
            let pid: u32 = cols.next()?.parse().ok()?;
            let listening = state.eq_ignore_ascii_case("LISTENING")
                || (!state.eq_ignore_ascii_case("BOUND")
                    && matches!(foreign, "0.0.0.0:0" | "[::]:0" | "*:*"));
            if !listening {
                return None;
            }
            let (raw_addr, port_str) = local.rsplit_once(':')?;
            let addr = raw_addr.trim_start_matches('[').trim_end_matches(']');
            if !is_loopback_or_any_ip(addr) {
                return None;
            }
            if eff_exclude_pid == Some(pid) {
                return None;
            }
            port_str.parse::<u16>().ok()
        })
        .collect();
    ports.sort_unstable();
    ports.dedup();
    Some(ports)
}

fn parse_windows_detection_with_processes(
    raw: &str,
    exclude_pid: Option<u32>,
) -> Option<(Vec<u16>, BTreeMap<u16, String>)> {
    if raw.contains(WIN_PORTS_MARKER) {
        parse_windows_ports_with_processes(raw, exclude_pid)
    } else if raw.contains(WIN_NETSTAT_MARKER) {
        parse_windows_netstat(raw, exclude_pid).map(|ports| (ports, BTreeMap::new()))
    } else {
        None
    }
}

fn detect_listening_ports(
    t: &dyn SshTransport,
    sys: &RemoteSystem,
    service_pid: Option<u32>,
) -> Option<(Vec<u16>, BTreeMap<u16, String>)> {
    match (sys.os.as_str(), sys.shell) {
        ("linux", RemoteShell::Posix) => match t.exec(&proc_net_cmd(service_pid)) {
            Ok(out) if out.contains("local_address") => Some(parse_detection_with_processes(&out, service_pid)),
            _ => None,
        },
        ("macos", RemoteShell::Posix) => t
            .exec(MACOS_DETECT_CMD)
            .ok()
            .and_then(|out| parse_macos_detection_with_processes(&out, service_pid)),
        ("windows", RemoteShell::Powershell) => crate::ssh_remote::shell_exec(t, sys, WIN_PS_DETECT_CMD)
            .ok()
            .and_then(|out| parse_windows_detection_with_processes(&out, service_pid)),
        ("windows", RemoteShell::Posix) => t
            .exec(&win_posix_detect_cmd(service_pid))
            .ok()
            .and_then(|out| parse_windows_detection_with_processes(&out, service_pid)),
        _ => None,
    }
}

pub struct PortsOutcome {
    pub snapshot: PortsSnapshot,
    /// Local port of a forward to open in the browser, set only for an `open` of an existing forward.
    pub open_lport: Option<u16>,
}

/// Run one request and return the snapshot to emit. Unknown sessions return None: the window is closing
/// or the request did not come from a live SSH window. Blocks on SSH I/O; never holds the registry lock
/// across it.
pub fn handle(req: PortsRequest) -> Option<PortsOutcome> {
    let t = crate::ssh_remote::transport(&req.session)?;
    let session = req.session.as_str();
    let mut open_lport = None;
    let error = match parse_action(&req) {
        Err(e) => Some(e),
        Ok(PortsAction::List) => {
            refresh_detection(session, t.as_ref());
            None
        }
        Ok(PortsAction::Forward(rport)) => match forward(session, t.as_ref(), rport, &|| {
            crate::ssh_remote::transport(session).is_some()
        }) {
            Ok(true) => None,
            Ok(false) => return None,
            Err(e) => Some(e),
        },
        Ok(PortsAction::Unforward(rport)) => unforward(session, t.as_ref(), rport).err(),
        Ok(PortsAction::Open(rport)) => match open_port(session, rport) {
            Ok(lport) => {
                open_lport = Some(lport);
                None
            }
            Err(e) => Some(e),
        },
    };
    crate::ssh_remote::transport(session)?;
    let snapshot = with_registry(session, |r| r.snapshot(session, error));
    Some(PortsOutcome { snapshot, open_lport })
}

/// The frontend polls every few seconds; a slow host must not stack concurrent detections.
fn refresh_detection(session: &str, t: &dyn SshTransport) {
    let sys = crate::ssh_remote::session_sys(session);
    refresh_detection_for(session, t, &sys);
}

fn refresh_detection_for(session: &str, t: &dyn SshTransport, sys: &RemoteSystem) {
    let (busy, pid) = with_registry(session, |r| (std::mem::replace(&mut r.detecting, true), r.service_pid));
    if busy {
        return;
    }
    struct ClearDetecting<'a>(&'a str);
    impl Drop for ClearDetecting<'_> {
        fn drop(&mut self) {
            with_registry(self.0, |r| r.detecting = false);
        }
    }
    let _clear = ClearDetecting(session);
    let listening = detect_listening_ports(t, sys, pid);
    with_registry(session, |r| r.set_listening_with_processes(listening));
}

fn unforward(session: &str, t: &dyn SshTransport, rport: u16) -> Result<(), String> {
    match with_registry(session, |r| r.remove(rport)) {
        Some(f) => t.close_forward(f.lport),
        None => Ok(()),
    }
}

fn open_port(session: &str, rport: u16) -> Result<u16, String> {
    with_registry(session, |r| r.lport_of(rport)).ok_or_else(|| format!("{ERR_NOT_FORWARDED}:{rport}"))
}

/// `Ok(false)` means `alive` reported the session gone while the tunnel was opening; the tunnel is closed again.
fn forward(session: &str, t: &dyn SshTransport, rport: u16, alive: &dyn Fn() -> bool) -> Result<bool, String> {
    let source = with_registry(session, |r| {
        if r.lport_of(rport).is_some() {
            return Ok(None);
        }
        r.check_capacity().map(|_| Some(r.source_for(rport)))
    })?;
    let Some(source) = source else { return Ok(true) };
    let lport = t.open_user_forward(rport, Some(rport))?;
    if !alive() {
        let _ = t.close_forward(lport);
        return Ok(false);
    }
    match with_registry(session, |r| r.insert_within_cap(Forward { rport, lport, source })) {
        InsertOutcome::Inserted => Ok(true),
        InsertOutcome::Duplicate => {
            let _ = t.close_forward(lport);
            Ok(true)
        }
        InsertOutcome::Full => {
            let _ = t.close_forward(lport);
            Err(limit_error())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TCP4: &str = "  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0100007F:0BB8 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 1 1 0000000000000000 100 0 0 10 0
   1: 00000000:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 2 1 0000000000000000 100 0 0 10 0
   2: 0100007F:0BB8 0100007F:D431 01 00000000:00000000 00:00000000 00000000  1000        0 3 1 0000000000000000 20 4 30 10 -1
   3: 0F02000A:1F91 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 4 1 0000000000000000 100 0 0 10 0
   4: 00000000:0016 00000000:0000 0A 00000000:00000000 00:00000000 00000000     0        0 5 1 0000000000000000 100 0 0 10 0";

    const TCP6: &str = "  sl  local_address                         remote_address                        st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 00000000000000000000000001000000:0BB8 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 6 1 0000000000000000 100 0 0 10 0
   1: 00000000000000000000000000000000:13C2 00000000000000000000000000000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 7 1 0000000000000000 100 0 0 10 0";

    #[test]
    fn parses_listening_ports_on_loopback_and_any_and_dedupes_families() {
        let raw = format!("{TCP4}\n{TCP6}");
        // 3000 (127.0.0.1 and ::1), 8080 (0.0.0.0), 5058 (::), 22 (0.0.0.0). 8081 is bound to 10.0.2.15
        // and the 3000 row in state 01 is an established connection.
        assert_eq!(parse_listening_ports(&raw, &HashSet::new()), vec![22, 3000, 5058, 8080]);
    }

    #[test]
    fn parse_ignores_output_that_is_not_proc_net_tcp() {
        assert!(parse_listening_ports("", &HashSet::new()).is_empty());
        assert!(parse_listening_ports("cat : Cannot find path '/proc/net/tcp'", &HashSet::new()).is_empty());
    }

    #[test]
    fn parses_port_and_inode_from_tcp_and_tcp6_rows() {
        let raw = format!("{TCP4}\n{TCP6}");
        let mut sockets = parse_listening_sockets(&raw);
        sockets.sort_unstable();
        assert_eq!(sockets, vec![(22, 5), (3000, 1), (3000, 6), (5058, 7), (8080, 2)]);
    }

    #[test]
    fn parses_socket_inodes_and_ignores_other_fd_kinds() {
        let listing = "total 0
lr-x------ 1 u u 64 Oct  6 12:00 0 -> /dev/null
lrwx------ 1 u u 64 Oct  6 12:00 3 -> socket:[34933]
lrwx------ 1 u u 64 Oct  6 12:00 4 -> socket:[34934]
l-wx------ 1 u u 64 Oct  6 12:00 5 -> pipe:[999]
lrwx------ 1 u u 64 Oct  6 12:00 6 -> anon_inode:[eventpoll]
lr-x------ 1 u u 64 Oct  6 12:00 7 -> /home/u/socket:[1]";
        assert_eq!(parse_socket_inodes(listing), HashSet::from([34933, 34934]));
        assert!(parse_socket_inodes("").is_empty());
        assert!(parse_socket_inodes("ls: cannot access '/proc/9/fd': No such file or directory").is_empty());
    }

    #[test]
    fn detection_drops_service_pid_sockets_and_keeps_other_owners() {
        // Inode 2 is the service's hook server (8080 here), inode 1 a user's dev server on 3000.
        let out = format!("{TCP4}\n{TCP6}\n{FD_MARKER}\nlrwx------ 1 u u 64 Oct  6 12:00 3 -> socket:[2]\n");
        assert_eq!(parse_detection(&out), vec![22, 3000, 5058]);
    }

    #[test]
    fn detection_without_fd_section_or_listing_filters_nothing() {
        let raw = format!("{TCP4}\n{TCP6}");
        assert_eq!(parse_detection(&raw), vec![22, 3000, 5058, 8080]);
        assert_eq!(parse_detection(&format!("{raw}\n{FD_MARKER}\n")), vec![22, 3000, 5058, 8080]);
    }

    #[test]
    fn detection_command_includes_the_pid_only_when_known() {
        assert_eq!(proc_net_cmd(None), PROC_NET_CMD);
        let cmd = proc_net_cmd(Some(4242));
        assert!(cmd.contains("ls -l /proc/4242/fd") && cmd.contains(FD_MARKER));
        assert!(!PROC_NET_CMD.contains("/fd"));
    }

    #[test]
    fn filter_drops_privileged_service_and_forwarded_ports() {
        let listening = [22, 3000, 5058, 8080, 41234];
        assert_eq!(filter_detected(&listening, Some(41234), &[8080]), vec![3000, 5058]);
        assert_eq!(filter_detected(&listening, None, &[]), vec![3000, 5058, 8080, 41234]);
    }

    fn req(action: &str, rport: Option<i64>) -> PortsRequest {
        PortsRequest { session: "s".into(), action: action.into(), rport }
    }

    #[test]
    fn parse_action_validates_actions_and_ports() {
        assert_eq!(parse_action(&req("list", None)), Ok(PortsAction::List));
        assert_eq!(parse_action(&req("forward", Some(3000))), Ok(PortsAction::Forward(3000)));
        assert_eq!(parse_action(&req("unforward", Some(1))), Ok(PortsAction::Unforward(1)));
        assert_eq!(parse_action(&req("open", Some(65535))), Ok(PortsAction::Open(65535)));
        assert_eq!(parse_action(&req("forward", None)), Err("ports_missing_port:".into()));
        assert_eq!(parse_action(&req("forward", Some(0))), Err("ports_invalid_port:0".into()));
        assert_eq!(parse_action(&req("forward", Some(70000))), Err("ports_invalid_port:70000".into()));
        assert_eq!(parse_action(&req("forward", Some(-1))), Err("ports_invalid_port:-1".into()));
        assert_eq!(parse_action(&req("delete", Some(3000))), Err("ports_unknown_action:delete".into()));
    }

    #[test]
    fn request_payload_deserializes_with_and_without_port() {
        let r: PortsRequest =
            serde_json::from_str(r#"{"session":"abc","action":"forward","rport":3000}"#).unwrap();
        assert_eq!((r.session.as_str(), r.action.as_str(), r.rport), ("abc", "forward", Some(3000)));
        let r: PortsRequest = serde_json::from_str(r#"{"session":"abc","action":"list"}"#).unwrap();
        assert_eq!(r.rport, None);
    }

    fn fwd(rport: u16, lport: u16, source: ForwardSource) -> Forward {
        Forward { rport, lport, source }
    }

    #[test]
    fn registry_adds_removes_and_refuses_duplicates() {
        let mut reg = ForwardRegistry::default();
        assert!(reg.insert(fwd(3000, 3000, ForwardSource::Detected)));
        assert!(!reg.insert(fwd(3000, 3001, ForwardSource::Manual)));
        assert_eq!(reg.lport_of(3000), Some(3000));
        assert_eq!(reg.remove(3000), Some(fwd(3000, 3000, ForwardSource::Detected)));
        assert_eq!(reg.remove(3000), None);
        assert_eq!(reg.lport_of(3000), None);
    }

    #[test]
    fn registry_caps_forwards_per_session() {
        let mut reg = ForwardRegistry::default();
        for p in 0..MAX_FORWARDS as u16 {
            assert!(reg.check_capacity().is_ok());
            reg.insert(fwd(5000 + p, 5000 + p, ForwardSource::Manual));
        }
        assert!(reg.check_capacity().unwrap_err().contains("20"));
    }

    #[test]
    fn snapshot_filters_detected_and_reports_forwards() {
        let mut reg = ForwardRegistry::default();
        reg.service_rport = Some(41234);
        reg.set_listening(Some(vec![22, 3000, 8080, 41234]));
        assert_eq!(reg.source_for(3000), ForwardSource::Detected);
        assert_eq!(reg.source_for(9999), ForwardSource::Manual);
        reg.insert(fwd(8080, 18080, ForwardSource::Detected));
        let snap = reg.snapshot("s1", Some("boom".into()));
        assert_eq!(snap.detected, vec![3000]);
        assert_eq!(snap.forwards, vec![fwd(8080, 18080, ForwardSource::Detected)]);
        assert!(snap.detection_available);
        assert_eq!(snap.error.as_deref(), Some("boom"));
    }

    #[test]
    fn failed_detection_marks_unavailable_and_clears_ports() {
        let mut reg = ForwardRegistry::default();
        reg.set_listening(Some(vec![3000]));
        reg.set_listening(None);
        let snap = reg.snapshot("s1", None);
        assert!(!snap.detection_available);
        assert!(snap.detected.is_empty());
    }

    #[test]
    fn snapshot_serializes_to_the_wire_shape() {
        let mut reg = ForwardRegistry::default();
        reg.set_listening(Some(vec![3000]));
        reg.insert(fwd(5432, 15432, ForwardSource::Manual));
        let json = serde_json::to_value(reg.snapshot("s1", None)).unwrap();
        assert_eq!(
            json,
            serde_json::json!({
                "session": "s1",
                "detected": [3000],
                "forwards": [{ "rport": 5432, "lport": 15432, "source": "manual" }],
                "detectionAvailable": true
            })
        );
    }

    #[test]
    fn forget_session_returns_its_local_ports_and_keeps_other_sessions() {
        set_service_port("forget-a", 41000, Some(77));
        with_registry("forget-a", |r| {
            r.insert(fwd(3000, 3000, ForwardSource::Manual));
            r.insert(fwd(8080, 18080, ForwardSource::Detected));
        });
        with_registry("forget-b", |r| r.insert(fwd(5000, 5000, ForwardSource::Manual)));
        let mut freed = forget_session("forget-a");
        freed.sort_unstable();
        assert_eq!(freed, vec![3000, 18080]);
        assert!(forget_session("forget-a").is_empty());
        assert_eq!(with_registry("forget-b", |r| r.lport_of(5000)), Some(5000));
        forget_session("forget-b");
    }

    #[test]
    fn requests_for_unknown_sessions_are_ignored() {
        let session = "ports-unknown-session";
        let out = handle(PortsRequest { session: session.into(), action: "forward".into(), rport: Some(3000) });
        assert!(out.is_none());
        assert!(!registries().contains_key(session));
    }

    type Hook = Box<dyn Fn() + Send + Sync>;

    #[derive(Default)]
    struct FakeTransport {
        exec_out: Mutex<Option<Result<String, String>>>,
        exec_calls: Mutex<u32>,
        exec_cmds: Mutex<Vec<String>>,
        exec_inputs: Mutex<Vec<String>>,
        on_exec: Mutex<Option<Hook>>,
        open_result: Mutex<Option<Result<u16, String>>>,
        open_calls: Mutex<Vec<(u16, Option<u16>)>>,
        on_open: Mutex<Option<Hook>>,
        close_result: Mutex<Option<Result<(), String>>>,
        closed: Mutex<Vec<u16>>,
    }

    impl SshTransport for FakeTransport {
        fn exec(&self, cmd: &str) -> Result<String, String> {
            self.exec_cmds.lock().unwrap().push(cmd.to_string());
            *self.exec_calls.lock().unwrap() += 1;
            if let Some(h) = self.on_exec.lock().unwrap().as_ref() {
                h();
            }
            self.exec_out.lock().unwrap().clone().unwrap_or(Err("no exec result".into()))
        }
        fn exec_input(&self, cmd: &str, input: &str) -> Result<String, String> {
            self.exec_cmds.lock().unwrap().push(cmd.to_string());
            self.exec_inputs.lock().unwrap().push(input.to_string());
            *self.exec_calls.lock().unwrap() += 1;
            if let Some(h) = self.on_exec.lock().unwrap().as_ref() {
                h();
            }
            self.exec_out.lock().unwrap().clone().unwrap_or(Err("no exec result".into()))
        }
        fn upload(&self, _l: &std::path::Path, _r: &str, _p: crate::ssh_remote::Progress) -> Result<(), String> {
            unreachable!()
        }
        fn open_forward(&self, _rport: u16) -> Result<u16, String> {
            unreachable!()
        }
        fn open_user_forward(&self, rport: u16, preferred_lport: Option<u16>) -> Result<u16, String> {
            self.open_calls.lock().unwrap().push((rport, preferred_lport));
            if let Some(h) = self.on_open.lock().unwrap().as_ref() {
                h();
            }
            self.open_result.lock().unwrap().clone().unwrap_or(Ok(rport))
        }
        fn close_forward(&self, lport: u16) -> Result<(), String> {
            self.closed.lock().unwrap().push(lport);
            self.close_result.lock().unwrap().clone().unwrap_or(Ok(()))
        }
        fn close(&self) {}
        fn session(&self) -> &str {
            "fake"
        }
    }

    fn snap(session: &str) -> PortsSnapshot {
        with_registry(session, |r| r.snapshot(session, None))
    }

    fn fill_registry(session: &str) {
        with_registry(session, |r| {
            for p in 0..MAX_FORWARDS as u16 {
                r.insert(fwd(3000 + p, 3000 + p, ForwardSource::Manual));
            }
        });
    }

    const LIVE: &dyn Fn() -> bool = &|| true;

    const PROC_OK: &str = "  sl  local_address rem_address   st\n   0: 0100007F:1F90 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 2 1 0\n";

    #[test]
    fn refresh_detection_resets_guard_after_ok_and_err() {
        let s = "ports-detect-reset";
        let t = FakeTransport::default();
        *t.exec_out.lock().unwrap() = Some(Ok(PROC_OK.into()));
        refresh_detection(s, &t);
        let sn = snap(s);
        assert!(sn.detection_available);
        assert_eq!(sn.detected, vec![8080]);
        assert!(!with_registry(s, |r| r.detecting));

        *t.exec_out.lock().unwrap() = Some(Err("boom".into()));
        refresh_detection(s, &t);
        let sn = snap(s);
        assert!(!sn.detection_available);
        assert!(sn.detected.is_empty());
        assert!(!with_registry(s, |r| r.detecting));

        refresh_detection(s, &t);
        assert_eq!(*t.exec_calls.lock().unwrap(), 3);
        forget_session(s);
    }

    #[test]
    fn refresh_detection_uses_the_recorded_service_pid() {
        let s = "ports-detect-pid";
        let fds = "lrwx------ 1 u u 64 Oct  6 12:00 3 -> socket:[2]\n";
        let t = FakeTransport::default();
        *t.exec_out.lock().unwrap() = Some(Ok(PROC_OK.into()));
        refresh_detection(s, &t);
        assert_eq!(t.exec_cmds.lock().unwrap()[0], PROC_NET_CMD);
        assert_eq!(snap(s).detected, vec![8080]);

        set_service_port(s, 41000, Some(321));
        *t.exec_out.lock().unwrap() = Some(Ok(format!("{PROC_OK}{FD_MARKER}\n{fds}")));
        refresh_detection(s, &t);
        assert!(t.exec_cmds.lock().unwrap()[1].contains("/proc/321/fd"));
        assert!(snap(s).detected.is_empty());
        forget_session(s);
    }

    #[test]
    fn refresh_detection_clears_guard_when_exec_panics() {
        let s = "ports-detect-panic";
        let t = FakeTransport::default();
        *t.exec_out.lock().unwrap() = Some(Ok(PROC_OK.into()));
        *t.on_exec.lock().unwrap() = Some(Box::new(|| panic!("exec exploded")));
        let panicked = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| refresh_detection(s, &t)));
        assert!(panicked.is_err());
        assert!(!with_registry(s, |r| r.detecting));

        t.on_exec.clear_poison();
        *t.on_exec.lock().unwrap() = None;
        refresh_detection(s, &t);
        assert_eq!(*t.exec_calls.lock().unwrap(), 2);
        forget_session(s);
    }

    #[test]
    fn refresh_detection_without_header_marks_unavailable() {
        let s = "ports-detect-noheader";
        let t = FakeTransport::default();
        *t.exec_out.lock().unwrap() = Some(Ok("Get-NetTCPConnection: not found".into()));
        refresh_detection(s, &t);
        assert!(!snap(s).detection_available);
        forget_session(s);
    }

    #[test]
    fn refresh_detection_skips_exec_while_one_is_in_flight() {
        let s = "ports-detect-guard";
        let t = FakeTransport::default();
        *t.exec_out.lock().unwrap() = Some(Ok(PROC_OK.into()));
        let inner = std::sync::Arc::new(FakeTransport::default());
        let inner_hook = inner.clone();
        *t.on_exec.lock().unwrap() = Some(Box::new(move || refresh_detection(s, inner_hook.as_ref())));
        refresh_detection(s, &t);
        assert_eq!(*t.exec_calls.lock().unwrap(), 1);
        assert_eq!(*inner.exec_calls.lock().unwrap(), 0);
        assert!(snap(s).detection_available);
        forget_session(s);
    }

    #[test]
    fn forward_new_port_opens_once_and_inserts() {
        let s = "ports-fwd-new";
        let t = FakeTransport::default();
        assert_eq!(forward(s, &t, 3000, LIVE), Ok(true));
        assert_eq!(*t.open_calls.lock().unwrap(), vec![(3000, Some(3000))]);
        assert_eq!(snap(s).forwards, vec![fwd(3000, 3000, ForwardSource::Manual)]);
        forget_session(s);
    }

    #[test]
    fn forward_marks_detected_source() {
        let s = "ports-fwd-detected";
        with_registry(s, |r| r.set_listening(Some(vec![8080])));
        let t = FakeTransport::default();
        assert_eq!(forward(s, &t, 8080, LIVE), Ok(true));
        assert_eq!(snap(s).forwards[0].source, ForwardSource::Detected);
        forget_session(s);
    }

    #[test]
    fn forward_already_forwarded_is_idempotent() {
        let s = "ports-fwd-idem";
        let t = FakeTransport::default();
        assert_eq!(forward(s, &t, 3000, LIVE), Ok(true));
        assert_eq!(forward(s, &t, 3000, LIVE), Ok(true));
        assert_eq!(t.open_calls.lock().unwrap().len(), 1);
        assert!(t.closed.lock().unwrap().is_empty());
        assert_eq!(snap(s).forwards.len(), 1);
        forget_session(s);
    }

    #[test]
    fn forward_duplicate_after_open_closes_new_tunnel_and_keeps_first() {
        let s = "ports-fwd-dup-race";
        let t = FakeTransport::default();
        *t.open_result.lock().unwrap() = Some(Ok(4001));
        *t.on_open.lock().unwrap() = Some(Box::new(move || {
            with_registry(s, |r| r.insert(fwd(3000, 3000, ForwardSource::Manual)));
        }));
        *t.close_result.lock().unwrap() = Some(Err("close failed".into()));
        assert_eq!(forward(s, &t, 3000, LIVE), Ok(true));
        assert_eq!(*t.closed.lock().unwrap(), vec![4001]);
        assert_eq!(snap(s).forwards, vec![fwd(3000, 3000, ForwardSource::Manual)]);
        forget_session(s);
    }

    #[test]
    fn forward_full_after_open_closes_tunnel_and_reports_cap() {
        let s = "ports-fwd-full-race";
        let t = FakeTransport::default();
        *t.open_result.lock().unwrap() = Some(Ok(9001));
        *t.on_open.lock().unwrap() = Some(Box::new(move || fill_registry(s)));
        *t.close_result.lock().unwrap() = Some(Err("close failed".into()));
        let err = forward(s, &t, 9000, LIVE).unwrap_err();
        assert_eq!(err, "ports_limit:20");
        assert_eq!(*t.closed.lock().unwrap(), vec![9001]);
        let sn = snap(s);
        assert_eq!(sn.forwards.len(), MAX_FORWARDS);
        assert!(sn.forwards.iter().all(|f| f.rport != 9000));
        forget_session(s);
    }

    #[test]
    fn forward_at_cap_does_not_open() {
        let s = "ports-fwd-cap-pre";
        fill_registry(s);
        let t = FakeTransport::default();
        assert!(forward(s, &t, 9000, LIVE).is_err());
        assert!(t.open_calls.lock().unwrap().is_empty());
        forget_session(s);
    }

    #[test]
    fn forward_open_error_leaves_registry_unchanged() {
        let s = "ports-fwd-open-err";
        let t = FakeTransport::default();
        *t.open_result.lock().unwrap() = Some(Err("refused".into()));
        assert_eq!(forward(s, &t, 3000, LIVE), Err("refused".into()));
        assert!(snap(s).forwards.is_empty());
        assert!(t.closed.lock().unwrap().is_empty());
        forget_session(s);
    }

    #[test]
    fn forward_closes_tunnel_when_session_disconnected_meanwhile() {
        let s = "ports-fwd-gone";
        let t = FakeTransport::default();
        *t.open_result.lock().unwrap() = Some(Ok(3000));
        assert_eq!(forward(s, &t, 3000, &|| false), Ok(false));
        assert_eq!(*t.closed.lock().unwrap(), vec![3000]);
        assert!(snap(s).forwards.is_empty());
        forget_session(s);
    }

    #[test]
    fn unforward_removes_and_closes_local_port() {
        let s = "ports-unfwd";
        let t = FakeTransport::default();
        with_registry(s, |r| r.insert(fwd(3000, 4000, ForwardSource::Manual)));
        assert_eq!(unforward(s, &t, 3000), Ok(()));
        assert_eq!(*t.closed.lock().unwrap(), vec![4000]);
        assert!(snap(s).forwards.is_empty());
        forget_session(s);
    }

    #[test]
    fn unforward_unknown_port_is_a_noop() {
        let s = "ports-unfwd-none";
        let t = FakeTransport::default();
        assert_eq!(unforward(s, &t, 3000), Ok(()));
        assert!(t.closed.lock().unwrap().is_empty());
        forget_session(s);
    }

    #[test]
    fn unforward_reports_close_error_but_still_removes() {
        let s = "ports-unfwd-err";
        let t = FakeTransport::default();
        *t.close_result.lock().unwrap() = Some(Err("close failed".into()));
        with_registry(s, |r| r.insert(fwd(3000, 3000, ForwardSource::Manual)));
        assert_eq!(unforward(s, &t, 3000), Err("close failed".into()));
        assert!(snap(s).forwards.is_empty());
        forget_session(s);
    }

    #[test]
    fn open_port_returns_lport_or_not_forwarded_error() {
        let s = "ports-open";
        with_registry(s, |r| r.insert(fwd(3000, 4000, ForwardSource::Manual)));
        assert_eq!(open_port(s, 3000), Ok(4000));
        assert_eq!(open_port(s, 3001), Err("ports_not_forwarded:3001".into()));
        forget_session(s);
    }

    fn manual(rport: u16) -> Forward {
        fwd(rport, rport, ForwardSource::Manual)
    }

    #[test]
    fn insert_within_cap_keeps_first_duplicate() {
        let mut r = ForwardRegistry::default();
        assert_eq!(r.insert_within_cap(manual(3000)), InsertOutcome::Inserted);
        assert_eq!(r.insert_within_cap(Forward { lport: 4000, ..manual(3000) }), InsertOutcome::Duplicate);
        assert_eq!(r.lport_of(3000), Some(3000));
    }

    #[test]
    fn insert_within_cap_rejects_past_the_limit() {
        let mut r = ForwardRegistry::default();
        for p in 0..MAX_FORWARDS as u16 {
            assert_eq!(r.insert_within_cap(manual(3000 + p)), InsertOutcome::Inserted);
        }
        assert_eq!(r.insert_within_cap(manual(9000)), InsertOutcome::Full);
        assert_eq!(r.insert_within_cap(manual(3000)), InsertOutcome::Duplicate);
        assert!(r.lport_of(9000).is_none());
    }

    fn remote_sys(os: &str, shell: RemoteShell) -> RemoteSystem {
        RemoteSystem {
            os: os.to_string(),
            arch: "x86_64".to_string(),
            raw: String::new(),
            shell,
        }
    }

    const MACOS_NETSTAT_MODERN: &str = "\
Active Internet connections (including servers)
Proto Recv-Q Send-Q  Local Address          Foreign Address        (state)          rxbytes      txbytes  rhiwat  shiwat          process:pid    state  options
tcp4       0      0  127.0.0.1.3000         *.*                    LISTEN                 0            0  131072  131072             node:1001   00100 00000006
tcp6       0      0  ::1.3000               *.*                    LISTEN                 0            0  131072  131072             node:1001   00100 00000006
tcp46      0      0  *.8080                 *.*                    LISTEN                 0            0  131072  131072             java:2002   00000 00000006
tcp6       0      0  ::1.32222              *.*                    LISTEN                 0            0  131072  131072  OrbStack Helper:40928  00100 00000006
tcp4       0      0  127.0.0.1.41000        *.*                    LISTEN                 0            0  131072  131072      vela-server:7777   00100 00000006
tcp4       0      0  127.0.0.1.41001        *.*                    LISTEN                 0            0  131072  131072      vela-server:7777   00100 00000006
tcp4       0      0  10.10.10.33.9000       *.*                    LISTEN                 0            0  131072  131072              app:3003   00100 00000006
tcp4       0      0  127.0.0.1.5432         127.0.0.1.59735        ESTABLISHED          760          510  408192  146988         postgres:990    00102 0000000c
tcp6       0      0  *.22                   *.*                    LISTEN                 0            0  131072  131072          launchd:1      00180 00000006";

    const MACOS_NETSTAT_LEGACY: &str = "\
Active Internet connections (including servers)
Proto Recv-Q Send-Q  Local Address          Foreign Address        (state)     rhiwat shiwat    pid   epid  state    options
tcp4       0      0  127.0.0.1.3000         *.*                    LISTEN      131072 131072   1234      0  00100 00000006
tcp6       0      0  ::.8080                *.*                    LISTEN      131072 131072   5678      0  00100 00000006
tcp4       0      0  127.0.0.1.41001        *.*                    LISTEN      131072 131072   7777      0  00100 00000006";

    #[test]
    fn macos_netstat_parses_modern_and_excludes_service_pid() {
        assert_eq!(
            parse_macos_netstat(MACOS_NETSTAT_MODERN, None),
            Some(vec![22, 3000, 8080, 32222, 41000, 41001])
        );
        assert_eq!(
            parse_macos_netstat(MACOS_NETSTAT_MODERN, Some(7777)),
            Some(vec![22, 3000, 8080, 32222])
        );
        // Multi-word process name with space before `:pid` is matched accurately.
        assert_eq!(
            parse_macos_netstat(MACOS_NETSTAT_MODERN, Some(40928)),
            Some(vec![22, 3000, 8080, 41000, 41001])
        );
    }

    #[test]
    fn macos_netstat_parses_legacy_pid_column() {
        assert_eq!(
            parse_macos_netstat(MACOS_NETSTAT_LEGACY, Some(7777)),
            Some(vec![3000, 8080])
        );
    }

    #[test]
    fn macos_netstat_handles_empty_and_missing_header() {
        let header_only = "Active Internet connections (including servers)\nProto Recv-Q Send-Q Local Address Foreign Address (state) rxbytes txbytes rhiwat shiwat process:pid\n";
        assert_eq!(parse_macos_netstat(header_only, None), Some(vec![]));
        assert_eq!(parse_macos_netstat("netstat: not found", None), None);
    }

    #[test]
    fn macos_lsof_parses_loopback_wildcard_and_excludes_service_pid() {
        let raw = format!(
            "{MACOS_LSOF_MARKER}\n\
             p1001\nf6\nn127.0.0.1:3000\nf7\nn[::1]:3000\n\
             p2002\nf8\nn*:8080\n\
             p3003\nf9\nn10.10.10.33:9000\nf10\nn127.0.0.1:5432->127.0.0.1:59735\n\
             p7777\nf11\nn127.0.0.1:41000\nf12\nn127.0.0.1:41001\n"
        );
        assert_eq!(parse_macos_lsof(&raw, Some(7777)), Some(vec![3000, 8080]));
        assert_eq!(parse_macos_lsof(MACOS_LSOF_MARKER, None), Some(vec![]));
        assert_eq!(parse_macos_lsof("lsof: not found", None), None);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn macos_detect_cmd_parses_live_host_output() {
        let out = std::process::Command::new("/bin/sh")
            .args(["-c", MACOS_DETECT_CMD])
            .output()
            .expect("macOS detection command should run");
        assert!(out.status.success());
        let text = String::from_utf8_lossy(&out.stdout);
        let stderr = String::from_utf8_lossy(&out.stderr);
        assert!(
            parse_macos_detection(&text, None).is_some(),
            "unexpected macOS detection output: stdout={text:?}, stderr={stderr:?}"
        );
    }

    #[test]
    fn windows_powershell_script_is_pure_ascii() {
        assert!(WIN_PS_DETECT_CMD.is_ascii());
    }

    #[test]
    fn windows_ports_parses_loopback_wildcard_and_excludes_pid() {
        let raw = format!(
            "{WIN_PORTS_MARKER}\r\n\
             0.0.0.0|135|1144\r\n\
             127.0.0.1|3000|4520\r\n\
             ::1|3000|4520\r\n\
             ::|8080|9012\r\n\
             10.10.10.183|139|4\r\n\
             127.0.0.1|41001|7777\r\n"
        );
        assert_eq!(parse_windows_ports(&raw, Some(7777)), Some(vec![135, 3000, 8080]));
        assert_eq!(parse_windows_ports(WIN_PORTS_MARKER, None), Some(vec![]));
        assert_eq!(parse_windows_ports("unexpected error", None), None);
    }

    #[test]
    fn windows_netstat_parses_english_chinese_and_german_locales() {
        let raw = format!(
            "{WIN_NETSTAT_MARKER}\r\n\
             \u{6D3B}\u{52A8}\u{8FDE}\u{63A5}\r\n\
             \r\n\
               \u{534F}\u{8BAE}  \u{672C}\u{5730}\u{5730}\u{5740}          \u{5916}\u{90E8}\u{5730}\u{5740}        \u{72B6}\u{6001}           PID\r\n\
               TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1144\r\n\
               TCP    127.0.0.1:3000         0.0.0.0:0              LISTENING       4520\r\n\
               TCP    [::1]:3000             [::]:0                 ABH\u{00D6}REN         4520\r\n\
               TCP    [::]:8080              [::]:0                 ABH\u{00D6}REN         9012\r\n\
               TCP    10.10.10.183:9000      0.0.0.0:0              LISTENING       3003\r\n\
               TCP    127.0.0.1:5432         127.0.0.1:51234        ESTABLISHED     2222\r\n\
               TCP    127.0.0.1:6000         0.0.0.0:0              BOUND           3333\r\n\
               TCP    127.0.0.1:41001        0.0.0.0:0              LISTENING       7777\r\n\
               UDP    0.0.0.0:5353           *:*                                    1234\r\n"
        );
        assert_eq!(parse_windows_netstat(&raw, Some(7777)), Some(vec![135, 3000, 8080]));
    }

    #[test]
    fn windows_netstat_uses_cygwin_winpid_marker_when_present() {
        let base = format!(
            "{WIN_NETSTAT_MARKER}\n\
               TCP    127.0.0.1:3000         0.0.0.0:0              LISTENING       42\n\
               TCP    127.0.0.1:41001        0.0.0.0:0              LISTENING       8888\n"
        );
        // Cygwin PID 42 maps to Win32 PID 8888: exclude 8888, NOT unrelated Win32 PID 42.
        let with_winpid = format!("{base}{WIN_PID_MARKER}\n8888\n");
        assert_eq!(parse_windows_netstat(&with_winpid, Some(42)), Some(vec![3000]));

        // If /proc/<pid>/winpid was unreadable (empty), do not exclude unrelated Win32 PID 42.
        let empty_winpid = format!("{base}{WIN_PID_MARKER}\n\n");
        assert_eq!(parse_windows_netstat(&empty_winpid, Some(42)), Some(vec![3000, 41001]));
    }

    #[test]
    fn refresh_detection_dispatches_macos_windows_ps_and_windows_posix() {
        // macOS
        let s_mac = "ports-detect-macos";
        set_service_port(s_mac, 41000, Some(7777));
        let t_mac = FakeTransport::default();
        *t_mac.exec_out.lock().unwrap() = Some(Ok(MACOS_NETSTAT_MODERN.into()));
        refresh_detection_for(s_mac, &t_mac, &remote_sys("macos", RemoteShell::Posix));
        assert_eq!(t_mac.exec_cmds.lock().unwrap()[0], MACOS_DETECT_CMD);
        let sn = snap(s_mac);
        assert!(sn.detection_available);
        assert_eq!(sn.detected, vec![3000, 8080, 32222]);

        // macOS lsof fallback
        *t_mac.exec_out.lock().unwrap() = Some(Ok(format!(
            "{MACOS_LSOF_MARKER}\np1001\nf6\nn127.0.0.1:5173\np7777\nf7\nn127.0.0.1:41001\n"
        )));
        refresh_detection_for(s_mac, &t_mac, &remote_sys("macos", RemoteShell::Posix));
        let sn = snap(s_mac);
        assert!(sn.detection_available);
        assert_eq!(sn.detected, vec![5173]);
        forget_session(s_mac);

        // Windows PowerShell (Get-NetTCPConnection)
        let s_win_ps = "ports-detect-win-ps";
        set_service_port(s_win_ps, 41000, Some(7777));
        let t_ps = FakeTransport::default();
        *t_ps.exec_out.lock().unwrap() = Some(Ok(format!(
            "{WIN_PORTS_MARKER}\n127.0.0.1|3000|4520\n127.0.0.1|41000|7777\n127.0.0.1|41001|7777\n"
        )));
        refresh_detection_for(s_win_ps, &t_ps, &remote_sys("windows", RemoteShell::Powershell));
        assert!(t_ps.exec_cmds.lock().unwrap()[0].starts_with("powershell "));
        assert!(t_ps.exec_inputs.lock().unwrap()[0].contains("Get-NetTCPConnection"));
        let sn = snap(s_win_ps);
        assert!(sn.detection_available);
        assert_eq!(sn.detected, vec![3000]);

        // Windows PowerShell fallback to netstat.exe
        *t_ps.exec_out.lock().unwrap() = Some(Ok(format!(
            "{WIN_NETSTAT_MARKER}\n  TCP    127.0.0.1:5173         0.0.0.0:0              LISTENING       4520\n"
        )));
        refresh_detection_for(s_win_ps, &t_ps, &remote_sys("windows", RemoteShell::Powershell));
        let sn = snap(s_win_ps);
        assert!(sn.detection_available);
        assert_eq!(sn.detected, vec![5173]);
        forget_session(s_win_ps);

        // Windows POSIX (Cygwin/MSYS)
        let s_win_cyg = "ports-detect-win-cyg";
        set_service_port(s_win_cyg, 41000, Some(42));
        let t_cyg = FakeTransport::default();
        *t_cyg.exec_out.lock().unwrap() = Some(Ok(format!(
            "{WIN_NETSTAT_MARKER}\n\
               TCP    127.0.0.1:3000         0.0.0.0:0              LISTENING       42\n\
               TCP    127.0.0.1:41001        0.0.0.0:0              LISTENING       8888\n\
             {WIN_PID_MARKER}\n8888\n"
        )));
        refresh_detection_for(s_win_cyg, &t_cyg, &remote_sys("windows", RemoteShell::Posix));
        assert!(t_cyg.exec_cmds.lock().unwrap()[0].contains("/proc/42/winpid"));
        let sn = snap(s_win_cyg);
        assert!(sn.detection_available);
        assert_eq!(sn.detected, vec![3000]);
        forget_session(s_win_cyg);

        // Unsupported OS marks detection unavailable without running commands
        let s_other = "ports-detect-other";
        let t_other = FakeTransport::default();
        refresh_detection_for(s_other, &t_other, &remote_sys("freebsd", RemoteShell::Posix));
        assert_eq!(*t_other.exec_calls.lock().unwrap(), 0);
        assert!(!snap(s_other).detection_available);
        forget_session(s_other);
    }

    #[test]
    fn restore_forwards_preserves_preferred_lport_and_updates_snapshot() {
        let s = "ports-restore-test";
        set_service_port(s, 41000, None);
        with_registry(s, |r| {
            r.insert(fwd(3000, 3000, ForwardSource::Detected));
            r.insert(fwd(5432, 15432, ForwardSource::Manual));
            r.insert(fwd(8080, 8080, ForwardSource::Manual));
        });
        let desired = snapshot_forwards(s);
        assert_eq!(desired.len(), 3);

        // Simulate 3000 keeping its port, 5432 reassigned because 15432 was taken, and 8080 failing.
        let mut seen = Vec::new();
        let snap = restore_forwards(s, &desired, |rport, pref| {
            seen.push((rport, pref));
            match rport {
                3000 => Ok(pref.unwrap()),
                5432 => Ok(25432),
                _ => Err("bind failed".into()),
            }
        });
        assert_eq!(seen, vec![(3000, Some(3000)), (5432, Some(15432)), (8080, Some(8080))]);
        assert_eq!(
            snap.forwards,
            vec![
                fwd(3000, 3000, ForwardSource::Detected),
                fwd(5432, 25432, ForwardSource::Manual),
            ]
        );
        assert_eq!(snap.error.as_deref(), Some("bind failed"));
        // Snapshot in registry matches the restored set.
        assert_eq!(snapshot_forwards(s), snap.forwards);
        forget_session(s);
    }

    #[test]
    fn extracts_process_names_for_linux_macos_and_windows_ports() {
        let ss_out = "\
State   Recv-Q  Send-Q   Local Address:Port    Peer Address:Port   Process
LISTEN  0       511          127.0.0.1:18733        0.0.0.0:*      users:((\"node\",pid=2222,fd=20))
LISTEN  0       128            0.0.0.0:18734        0.0.0.0:*      users:((\"python3\",pid=3333,fd=5))
LISTEN  0       128          127.0.0.1:41000        0.0.0.0:*      users:((\"vela-server\",pid=9999,fd=9))
";
        let linux_procs = parse_linux_ss_processes(ss_out, Some(9999));
        assert_eq!(linux_procs.get(&18733).map(String::as_str), Some("node"));
        assert_eq!(linux_procs.get(&18734).map(String::as_str), Some("python3"));
        assert!(!linux_procs.contains_key(&41000));

        let mac_lsof = format!(
            "{MACOS_LSOF_MARKER}\np1234\ncvite\nn127.0.0.1:18733\np9999\ncvela-server\nn127.0.0.1:41000\n"
        );
        let (mac_ports, mac_procs) = parse_macos_lsof_with_processes(&mac_lsof, Some(9999)).unwrap();
        assert_eq!(mac_ports, vec![18733]);
        assert_eq!(mac_procs.get(&18733).map(String::as_str), Some("vite"));

        let win_out = format!(
            "{WIN_PORTS_MARKER}\n127.0.0.1|18733|4520|node\n127.0.0.1|41000|7777|vela-server\n"
        );
        let (win_ports, win_procs) = parse_windows_ports_with_processes(&win_out, Some(7777)).unwrap();
        assert_eq!(win_ports, vec![18733]);
        assert_eq!(win_procs.get(&18733).map(String::as_str), Some("node"));
    }
}
