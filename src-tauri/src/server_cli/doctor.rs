//! Environment diagnostics (`vela-server doctor [--json]`).
//!
//! Inspects `vela-server` release status, data directory permissions and free disk space, SQLite integrity,
//! daemon and Web port/TLS readiness, VelaTerm account relay reachability, OS service manager availability,
//! and installed AI agent runtimes — giving first-class coverage to Antigravity (`agy` and
//! `~/.gemini/config/hooks.json`) alongside Claude, Codex, OpenCode, Pi, OMP, Copilot, Cursor, Cline, Kimi,
//! Kiro, Grok, ZCode, and Crush.

use std::net::{Ipv4Addr, TcpListener};
use std::path::Path;
use std::time::Duration;

use serde::Serialize;

use crate::command_core as core;
use crate::server_region::{self, Region};
use crate::web::{public_relay, BindChoice};

use super::config;
use super::daemon::{self, DaemonProbe};
use super::output::{format_bytes, print_json, OutputMode};
use super::service;
use super::update;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DoctorCheck {
    pub id: &'static str,
    pub label: &'static str,
    /// `"ok"`, `"warn"`, or `"error"`.
    pub status: &'static str,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentDoctorEntry {
    pub agent: String,
    pub label: String,
    pub available: bool,
    pub source: Option<&'static str>,
    pub executable_path: Option<String>,
    pub installed_version: Option<String>,
    pub minimum_version: Option<&'static str>,
    pub outdated: bool,
    pub broken: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hooks: Option<crate::agent::antigravity::HooksInspection>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DoctorSummary {
    pub ok: usize,
    pub warnings: usize,
    pub errors: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DoctorReport {
    pub summary: DoctorSummary,
    pub checks: Vec<DoctorCheck>,
    pub agents: Vec<AgentDoctorEntry>,
    pub antigravity_hooks: crate::agent::antigravity::HooksInspection,
}

/// Ordered list of first-class and supported agent kinds checked by `vela-server doctor`.
const DOCTOR_AGENT_ORDER: [&str; 14] = [
    "antigravity",
    "claude",
    "codex",
    "opencode",
    "pi",
    "omp",
    "copilot",
    "cursor",
    "cline",
    "kimi",
    "kiro",
    "grok",
    "zcode",
    "crush",
];

pub fn run(data_dir: &Path, region_override: Option<Region>, out: OutputMode) -> Result<(), String> {
    let report = collect(data_dir, region_override)?;
    if out.json {
        return print_json(&report);
    }

    println!("vela-server doctor");
    println!();
    for check in &report.checks {
        let icon = match check.status {
            "ok" => "✓",
            "warn" => "!",
            _ => "✗",
        };
        println!("  {icon} {:<20} {}", check.label, check.detail);
    }

    println!();
    println!("AI Agent Runtimes:");
    for agent in &report.agents {
        let icon = if agent.broken || agent.outdated {
            "!"
        } else if agent.available {
            "✓"
        } else {
            "-"
        };
        let status_text = if agent.broken {
            "broken executable".to_string()
        } else if !agent.available {
            "not installed".to_string()
        } else {
            let ver = agent
                .installed_version
                .as_deref()
                .unwrap_or("version unknown");
            let src = agent.source.unwrap_or("detected");
            let mut s = format!("{ver} ({src}");
            if let Some(ref p) = agent.executable_path {
                s.push_str(&format!(", {p}"));
            }
            s.push(')');
            if agent.outdated {
                if let Some(min) = agent.minimum_version {
                    s.push_str(&format!(" — below minimum {min}"));
                }
            }
            s
        };
        println!("  {icon} {:<16} {status_text}", agent.label);
        if let Some(ref hooks) = agent.hooks {
            let h_icon = if hooks.status == "invalid_json" { "!" } else { "·" };
            println!("    {h_icon} Antigravity hooks: {}", hooks.detail);
        }
    }

    println!();
    println!(
        "Summary: {} passed, {} warning(s), {} error(s).",
        report.summary.ok, report.summary.warnings, report.summary.errors
    );
    if report.summary.errors > 0 {
        return Err("one or more critical health checks failed.".into());
    }
    Ok(())
}

pub fn collect(data_dir: &Path, region_override: Option<Region>) -> Result<DoctorReport, String> {
    let mut checks: Vec<DoctorCheck> = Vec::new();

    // 1. Data directory writability & free disk space.
    let dir_res = std::fs::create_dir_all(data_dir).and_then(|_| {
        let probe_file = data_dir.join(".doctor-write-probe");
        crate::web::write_owner_only(&probe_file, b"ok")?;
        std::fs::remove_file(&probe_file)
    });
    let free_bytes = crate::agent::managed::available_disk_space(data_dir);
    match dir_res {
        Ok(()) => {
            let space_note = free_bytes
                .map(|b| format!(", {} free", format_bytes(b)))
                .unwrap_or_default();
            let low_disk = free_bytes.is_some_and(|b| b < 256 * 1024 * 1024);
            checks.push(DoctorCheck {
                id: "data_dir",
                label: "Data directory",
                status: if low_disk { "warn" } else { "ok" },
                detail: format!(
                    "{} (writable{}{})",
                    data_dir.display(),
                    space_note,
                    if low_disk { " — below 256 MiB recommended minimum" } else { "" }
                ),
            });
        }
        Err(e) => {
            checks.push(DoctorCheck {
                id: "data_dir",
                label: "Data directory",
                status: "error",
                detail: format!("{} is not writable: {e}", data_dir.display()),
            });
        }
    }

    // 2. Open SQLite and run `PRAGMA quick_check`.
    let ctx = config::open_headless_ctx(data_dir, region_override)?;
    let sqlite_check: Result<String, String> = {
        let conn = ctx.db().conn.lock().unwrap();
        conn.query_row("PRAGMA quick_check;", [], |row| row.get::<_, String>(0))
            .map_err(|e| e.to_string())
    };
    match sqlite_check {
        Ok(ref ans) if ans.eq_ignore_ascii_case("ok") => checks.push(DoctorCheck {
            id: "sqlite",
            label: "SQLite database",
            status: "ok",
            detail: format!("{} (integrity ok)", data_dir.join("vlx-term.db").display()),
        }),
        Ok(ans) => checks.push(DoctorCheck {
            id: "sqlite",
            label: "SQLite database",
            status: "error",
            detail: format!("integrity check reported: {ans}"),
        }),
        Err(e) => checks.push(DoctorCheck {
            id: "sqlite",
            label: "SQLite database",
            status: "error",
            detail: format!("integrity query failed: {e}"),
        }),
    }

    // 3. Version & release mirror check.
    let region_str = match server_region::current() {
        Region::Global => "global",
        Region::China => "cn",
    };
    match update::fetch_latest_version_fast(Duration::from_secs(3)) {
        Some(latest) => {
            let has_newer = update::is_newer(&latest, crate::VERSION);
            let upgrade_hint = match update::current_npm_package() {
                Some(pkg) => update::npm_upgrade_command(&pkg, None),
                None => "vela-server update".to_string(),
            };
            checks.push(DoctorCheck {
                id: "version",
                label: "vela-server version",
                status: if has_newer { "warn" } else { "ok" },
                detail: if has_newer {
                    format!(
                        "{} ({}, region: {region_str}) — update {latest} available (`{upgrade_hint}`)",
                        crate::VERSION,
                        crate::GIT_COMMIT
                    )
                } else {
                    format!(
                        "{} ({}, region: {region_str}, up to date)",
                        crate::VERSION,
                        crate::GIT_COMMIT
                    )
                },
            });
        }
        None => checks.push(DoctorCheck {
            id: "version",
            label: "vela-server version",
            status: "ok",
            detail: format!(
                "{} ({}, region: {region_str}; release mirror unreachable or offline)",
                crate::VERSION,
                crate::GIT_COMMIT
            ),
        }),
    }

    // 4. Daemon status & Web port / TLS readiness.
    let settings = core::get_app_settings(&ctx)?;
    let configured_mode = config::effective_mode(&ctx, &settings);
    let configured_port = config::effective_web_port(&settings);
    let probe = daemon::probe_daemon(data_dir);
    let mut web_running_on_port = false;
    match &probe {
        DaemonProbe::Running { descriptor, health } => {
            web_running_on_port = health["web"]["running"] == true
                && health["web"]["port"].as_u64() == Some(configured_port as u64);
            checks.push(DoctorCheck {
                id: "daemon",
                label: "Daemon process",
                status: "ok",
                detail: format!(
                    "running (PID {}, mode {})",
                    descriptor.pid,
                    health["mode"].as_str().unwrap_or(&descriptor.mode)
                ),
            });
        }
        DaemonProbe::Stale { descriptor, .. } => {
            checks.push(DoctorCheck {
                id: "daemon",
                label: "Daemon process",
                status: "warn",
                detail: format!(
                    "stale descriptor for PID {} (run `vela-server start` or `vela-server stop --force`)",
                    descriptor.pid
                ),
            });
        }
        DaemonProbe::Stopped => {
            checks.push(DoctorCheck {
                id: "daemon",
                label: "Daemon process",
                status: "ok",
                detail: format!("stopped (configured mode: {})", configured_mode.as_str()),
            });
        }
    }

    let listen = core::remote_listen_config(&ctx, None).ok();
    let bind_ip = match listen.as_ref().map(|l| &l.bind) {
        Some(BindChoice::Loopback) => Ipv4Addr::LOCALHOST,
        Some(BindChoice::Address(ip)) => *ip,
        _ => Ipv4Addr::LOCALHOST,
    };
    let port_ok = web_running_on_port || TcpListener::bind((bind_ip, configured_port)).is_ok();
    let cert_fp = std::fs::read(data_dir.join("tls").join("cert.pem"))
        .ok()
        .and_then(|pem| crate::web::tls::fingerprint_sha256(&pem));
    let has_pw = settings
        .get(core::REMOTE_PASSWORD_HASH_KEY)
        .is_some_and(|h| !h.trim().is_empty());

    let mut web_detail = if web_running_on_port {
        format!("port {configured_port} active")
    } else if port_ok {
        format!("port {configured_port} available")
    } else {
        format!("port {configured_port} is already in use by another process")
    };
    web_detail.push_str(if has_pw {
        ", password configured"
    } else {
        ", password not set"
    });
    if let Some(ref fp) = cert_fp {
        web_detail.push_str(&format!(", TLS cert {}", &fp[..fp.len().min(23)]));
    }
    let web_warn = (!port_ok && configured_mode.includes_web())
        || (!has_pw && configured_mode.includes_web());
    checks.push(DoctorCheck {
        id: "web_network",
        label: "Web & TLS",
        status: if !port_ok && configured_mode.includes_web() {
            "error"
        } else if web_warn {
            "warn"
        } else {
            "ok"
        },
        detail: web_detail,
    });

    // 5. Account service reachability (`https://velaterm.com`).
    let account = public_relay::link_status_fast(&ctx, Duration::from_secs(3))?;
    match account {
        Some(a) if a["linked"] == true && a["offline"] != true => {
            let who = a["account"]["displayName"].as_str().unwrap_or("linked");
            checks.push(DoctorCheck {
                id: "account_relay",
                label: "Account relay",
                status: "ok",
                detail: format!("linked to {who} on https://velaterm.com"),
            });
        }
        Some(a) if a["offline"] == true => {
            checks.push(DoctorCheck {
                id: "account_relay",
                label: "Account relay",
                status: "warn",
                detail: "credentials saved locally, but https://velaterm.com is currently unreachable"
                    .to_string(),
            });
        }
        Some(_) => {
            checks.push(DoctorCheck {
                id: "account_relay",
                label: "Account relay",
                status: "warn",
                detail: "device was signed out on velaterm.com (re-link with `vela-server link`)"
                    .to_string(),
            });
        }
        None => {
            let reachable = ureq::AgentBuilder::new()
                .timeout(Duration::from_secs(3))
                .build()
                .head("https://velaterm.com")
                .call()
                .is_ok();
            checks.push(DoctorCheck {
                id: "account_relay",
                label: "Account relay",
                status: if reachable || !configured_mode.includes_relay() {
                    "ok"
                } else {
                    "warn"
                },
                detail: if reachable {
                    "not linked yet (https://velaterm.com reachable)".to_string()
                } else {
                    "not linked (https://velaterm.com unreachable right now)".to_string()
                },
            });
        }
    }

    // 6. OS background service manager.
    let svc = service::inspect(data_dir);
    checks.push(DoctorCheck {
        id: "service_manager",
        label: "Service manager",
        status: if svc.available { "ok" } else { "warn" },
        detail: format!(
            "{} ({}, {})",
            svc.manager,
            if svc.available { "available" } else { "unavailable" },
            if svc.installed {
                if svc.active {
                    "service active"
                } else {
                    "service installed, inactive"
                }
            } else {
                "service not installed"
            }
        ),
    });

    // 7. Installed AI agents & minimum conversation protocol versions (first-class Antigravity!).
    let agy_hooks = crate::agent::antigravity::inspect_hooks();
    if agy_hooks.status == "invalid_json" {
        checks.push(DoctorCheck {
            id: "antigravity_hooks",
            label: "Antigravity hooks",
            status: "warn",
            detail: agy_hooks.detail.clone(),
        });
    }

    let mut agents_out: Vec<AgentDoctorEntry> = Vec::new();
    for agent_id in DOCTOR_AGENT_ORDER {
        if let Ok(Some(st)) = crate::agent::managed::status(&ctx, agent_id, true) {
            let hooks = if agent_id == "antigravity" {
                Some(agy_hooks.clone())
            } else {
                None
            };
            agents_out.push(AgentDoctorEntry {
                agent: st.agent,
                label: st.label,
                available: st.available,
                source: st.source,
                executable_path: st.executable_path,
                installed_version: st.installed_version,
                minimum_version: st.minimum_version,
                outdated: st.outdated,
                broken: st.broken,
                hooks,
            });
        }
    }

    let installed_count = agents_out.iter().filter(|a| a.available && !a.broken).count();
    let outdated_count = agents_out.iter().filter(|a| a.outdated || a.broken).count();
    checks.push(DoctorCheck {
        id: "agents",
        label: "AI agents",
        status: if outdated_count > 0 { "warn" } else { "ok" },
        detail: format!(
            "{installed_count}/{} detected{}",
            agents_out.len(),
            if outdated_count > 0 {
                format!(" ({outdated_count} need upgrade or repair)")
            } else {
                String::new()
            }
        ),
    });

    let summary = DoctorSummary {
        ok: checks.iter().filter(|c| c.status == "ok").count(),
        warnings: checks.iter().filter(|c| c.status == "warn").count(),
        errors: checks.iter().filter(|c| c.status == "error").count(),
    };

    Ok(DoctorReport {
        summary,
        checks,
        agents: agents_out,
        antigravity_hooks: agy_hooks,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn doctor_includes_antigravity_as_first_class_agent_and_verifies_sqlite() {
        let dir = std::env::temp_dir().join(format!(
            "vlx-doctor-{}-{}",
            std::process::id(),
            uuid::Uuid::new_v4().simple()
        ));
        let report = collect(&dir, None).expect("doctor should collect report cleanly");
        assert_eq!(report.summary.errors, 0);
        assert!(report.checks.iter().any(|c| c.id == "sqlite" && c.status == "ok"));
        assert_eq!(
            report.agents.first().map(|a| a.agent.as_str()),
            Some("antigravity"),
            "Antigravity must be inspected as a first-class agent"
        );
        assert!(report.agents[0].hooks.is_some());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
