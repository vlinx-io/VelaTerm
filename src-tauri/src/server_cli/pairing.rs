//! Browser remote-access pairing and device management from the CLI
//! (`vela-server pairing show|rotate|devices|revoke`).
//!
//! When the daemon's external Web listener (`ctx.remote_web()`) is running, operations are dispatched live
//! over the authenticated loopback control channel so token rotation and device revocation take effect in
//! memory immediately. When the Web listener is stopped, operations read and persist directly against the
//! shared `vlx-web-access.json` and `ServerKeys` store on disk.

use std::path::Path;
use std::time::Duration;

use base64::Engine;
use serde_json::{json, Value};

use crate::command_core as core;
use crate::server_region::Region;
use crate::web::{access_store, e2ee};

use super::config;
use super::daemon::{self, DaemonProbe};
use super::output::{format_utc, print_json, OutputMode};
use super::qr;

pub fn show(
    data_dir: &Path,
    region_override: Option<Region>,
    address: Option<&str>,
    show_qr: bool,
    out: OutputMode,
) -> Result<(), String> {
    show_or_rotate(data_dir, region_override, address, false, show_qr, out)
}

pub fn rotate(
    data_dir: &Path,
    region_override: Option<Region>,
    address: Option<&str>,
    show_qr: bool,
    out: OutputMode,
) -> Result<(), String> {
    show_or_rotate(data_dir, region_override, address, true, show_qr, out)
}

fn show_or_rotate(
    data_dir: &Path,
    region_override: Option<Region>,
    address: Option<&str>,
    rotate: bool,
    show_qr: bool,
    out: OutputMode,
) -> Result<(), String> {
    let action = if rotate { "rotate" } else { "show" };
    if let DaemonProbe::Running { descriptor, .. } = daemon::probe_daemon(data_dir) {
        let mut req = json!({ "action": action });
        if let Some(addr) = address {
            req["address"] = json!(addr);
        }
        match daemon::control_request(
            &descriptor,
            "POST",
            "/api/daemon/pairing",
            Some(&req),
            Duration::from_secs(5),
        ) {
            Ok(live) => {
                return render_pairing_result(&live, rotate, show_qr, out);
            }
            Err(e) if e == "web_not_running" => {
                // Fall through to offline persisted pairing computation below.
            }
            Err(e) => return Err(e),
        }
    }

    // Offline / stopped Web listener path: operate directly on `vlx-web-access.json` + `ServerKeys`.
    let ctx = config::open_headless_ctx(data_dir, region_override)?;
    let settings = core::get_app_settings(&ctx)?;
    let port = config::effective_web_port(&settings);
    let listen = core::remote_listen_config(&ctx, None)
        .map_err(|e| crate::describe_listen_error_for_cli(&e))?;
    let hosts = crate::web::advertised_lan_hosts(&listen);
    let chosen_host = address
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .or_else(|| hosts.first().cloned())
        .unwrap_or_else(|| "127.0.0.1".to_string());

    let keys = e2ee::ServerKeys::load_or_create(data_dir)?;
    let token = if rotate {
        let fresh = format!(
            "{}{}",
            uuid::Uuid::new_v4().simple(),
            uuid::Uuid::new_v4().simple()
        );
        access_store::save(
            data_dir,
            &access_store::PersistedAccess {
                pairing_token: fresh.clone(),
                blocked_devices: Vec::new(),
                devices: Vec::new(),
            },
        )?;
        fresh
    } else {
        match access_store::load(data_dir) {
            Some(p) => p.pairing_token,
            None => {
                let fresh = format!(
                    "{}{}",
                    uuid::Uuid::new_v4().simple(),
                    uuid::Uuid::new_v4().simple()
                );
                access_store::save(
                    data_dir,
                    &access_store::PersistedAccess {
                        pairing_token: fresh.clone(),
                        blocked_devices: Vec::new(),
                        devices: Vec::new(),
                    },
                )?;
                fresh
            }
        }
    };

    let offer = json!({
        "t": token,
        "k": keys.public_key_b64(),
    });
    let code = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(offer.to_string());
    let url = format!("https://{chosen_host}:{port}/#pair={code}");
    let cert_fp = std::fs::read(data_dir.join("tls").join("cert.pem"))
        .ok()
        .and_then(|pem| crate::web::tls::fingerprint_sha256(&pem));
    let urls: Vec<String> = if hosts.is_empty() {
        vec![format!("https://localhost:{port}")]
    } else {
        hosts.iter().map(|h| format!("https://{h}:{port}")).collect()
    };

    let payload = json!({
        "running": false,
        "url": url,
        "deviceToken": token,
        "urls": urls,
        "fingerprint": cert_fp,
    });
    render_pairing_result(&payload, rotate, show_qr, out)
}

fn render_pairing_result(
    payload: &Value,
    rotated: bool,
    show_qr: bool,
    out: OutputMode,
) -> Result<(), String> {
    if out.json {
        return print_json(payload);
    }
    let url = payload["url"].as_str().unwrap_or("-");
    let running = payload["running"].as_bool().unwrap_or(false);
    if rotated {
        out.say("Rotated browser pairing token (all previous pairing links and paired devices were cleared).");
    }
    out.say(&format!("Pairing URL:  {url}"));
    if let Some(fp) = payload["fingerprint"].as_str() {
        out.say(&format!("TLS SHA-256:  {fp}"));
    }
    if !running {
        out.say("Note:         Web listener is not currently running (`vela-server start --mode web`).");
    }
    if show_qr {
        let art = qr::render_utf8(url)?;
        out.say(&format!("\n{art}"));
    }
    Ok(())
}

pub fn devices(data_dir: &Path, out: OutputMode) -> Result<(), String> {
    let mut live_list: Option<Vec<crate::web::DeviceEntry>> = None;
    if let DaemonProbe::Running { descriptor, .. } = daemon::probe_daemon(data_dir) {
        if let Ok(val) = daemon::control_request(
            &descriptor,
            "POST",
            "/api/daemon/pairing",
            Some(&json!({ "action": "devices" })),
            Duration::from_secs(5),
        ) {
            live_list = serde_json::from_value(val).ok();
        }
    }
    let list = live_list.unwrap_or_else(|| {
        access_store::load(data_dir)
            .map(|p| p.devices)
            .unwrap_or_default()
    });

    if out.json {
        return print_json(&list);
    }
    if list.is_empty() {
        out.say("No paired browser devices.");
        return Ok(());
    }
    println!("Paired browser devices:");
    for d in &list {
        println!(
            "  {:<36}  {:<20}  last seen {}",
            d.device_id,
            d.name,
            format_utc(d.last_seen_at)
        );
    }
    Ok(())
}

pub fn revoke(data_dir: &Path, device_id: &str, out: OutputMode) -> Result<(), String> {
    let id = device_id.trim();
    if id.is_empty() {
        return Err("device ID cannot be empty".into());
    }
    if let DaemonProbe::Running { descriptor, .. } = daemon::probe_daemon(data_dir) {
        match daemon::control_request(
            &descriptor,
            "POST",
            "/api/daemon/pairing",
            Some(&json!({ "action": "revoke", "deviceId": id })),
            Duration::from_secs(5),
        ) {
            Ok(res) => {
                if out.json {
                    return print_json(&res);
                }
                out.say(&format!(
                    "Revoked browser device `{id}` (active sessions disconnect within one heartbeat)."
                ));
                return Ok(());
            }
            Err(e) if e == "web_not_running" => {}
            Err(e) => return Err(e),
        }
    }

    std::fs::create_dir_all(data_dir)
        .map_err(|e| format!("cannot create data directory {}: {e}", data_dir.display()))?;
    let mut persisted = access_store::load(data_dir).unwrap_or_else(|| access_store::PersistedAccess {
        pairing_token: format!(
            "{}{}",
            uuid::Uuid::new_v4().simple(),
            uuid::Uuid::new_v4().simple()
        ),
        blocked_devices: Vec::new(),
        devices: Vec::new(),
    });
    let before = persisted.devices.len();
    persisted.devices.retain(|d| d.device_id != id);
    if !persisted.blocked_devices.iter().any(|b| b == id) {
        persisted.blocked_devices.push(id.to_string());
    }
    let was_registered = persisted.devices.len() < before;
    access_store::save(data_dir, &persisted)?;

    if out.json {
        return print_json(&json!({
            "ok": true,
            "deviceId": id,
            "wasRegistered": was_registered,
        }));
    }
    out.say(&format!("Revoked browser device `{id}`."));
    Ok(())
}
