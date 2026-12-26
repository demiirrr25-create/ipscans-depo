//! IPScans Sentinel — Autonomous Cybersecurity, Main Modem Gateway Controller,
//! Dahua/Hikvision/ONVIF Camera Defense & Ollama Cyber Agent (`ipscans-cyber-agent:latest`).

use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use crate::json::{extract_json_bool, extract_json_string, extract_json_u64, json_str};
use crate::network::{
    discover_gateway_context, lookup_mac_vendor, probe_dahua_dvrip_37777, probe_host_ports,
    probe_rtsp_security, GatewayContext,
};
use crate::win32::{app_data_dir, run_hidden_command};

#[derive(Debug, Clone)]
pub struct QuarantineEntry {
    pub ip: String,
    pub mac: String,
    pub vendor: String,
    pub status: String, // "QUARANTINED" | "REMEDIATED_AND_RESTORED"
    pub reason: String,
    pub timestamp_sec: u64,
    pub firewall_rule_in: String,
    pub firewall_rule_out: String,
    pub modem_upnp_purged: bool,
}

impl QuarantineEntry {
    pub fn to_json(&self) -> String {
        format!(
            "{{\"ip\":{},\"mac\":{},\"vendor\":{},\"status\":{},\"reason\":{},\"timestampSec\":{},\"firewallRuleIn\":{},\"firewallRuleOut\":{},\"modemUpnpPurged\":{}}}",
            json_str(&self.ip),
            json_str(&self.mac),
            json_str(&self.vendor),
            json_str(&self.status),
            json_str(&self.reason),
            self.timestamp_sec,
            json_str(&self.firewall_rule_in),
            json_str(&self.firewall_rule_out),
            self.modem_upnp_purged
        )
    }
}

fn now_unix_sec() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

/// Checks installed Ollama models on `127.0.0.1:11434/api/tags`.
pub fn check_ollama_status() -> (bool, Vec<String>, bool) {
    let addr: SocketAddr = "127.0.0.1:11434".parse().unwrap();
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(350)) else {
        return (false, Vec::new(), false);
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(800)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(500)));
    let req = "GET /api/tags HTTP/1.1\r\nHost: 127.0.0.1:11434\r\nConnection: close\r\n\r\n";
    if stream.write_all(req.as_bytes()).is_err() {
        return (false, Vec::new(), false);
    }
    let mut buf = Vec::new();
    let _ = stream.read_to_end(&mut buf);
    let text = String::from_utf8_lossy(&buf);
    if !text
        .lines()
        .next()
        .is_some_and(|line| line.split_whitespace().nth(1) == Some("200"))
    {
        return (false, Vec::new(), false);
    }
    let mut models = Vec::new();
    let mut search_idx = 0;
    while let Some(rel) = text[search_idx..].find("\"name\":\"") {
        let start = search_idx + rel + 8;
        if let Some(end) = text[start..].find('"') {
            let name = text[start..start + end].to_string();
            if !models.contains(&name) {
                models.push(name);
            }
            search_idx = start + end + 1;
        } else {
            break;
        }
    }
    let has_cyber_agent = models.iter().any(|m| m.starts_with("ipscans-cyber-agent"));
    (true, models, has_cyber_agent)
}

/// Queries the local Ollama `ipscans-cyber-agent:latest` model (or `gemma3:4b`) over raw HTTP/1.1.
pub fn query_ollama_cyber_agent(incident_text: &str) -> (String, String, String, Vec<String>) {
    let addr: SocketAddr = "127.0.0.1:11434".parse().unwrap();
    if let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(400)) {
        let _ = stream.set_read_timeout(Some(Duration::from_millis(4500)));
        let _ = stream.set_write_timeout(Some(Duration::from_millis(1000)));
        let payload = format!(
            "{{\"model\":\"ipscans-cyber-agent:latest\",\"stream\":false,\"format\":\"json\",\"options\":{{\"temperature\":0.1,\"num_predict\":320}},\"messages\":[{{\"role\":\"user\",\"content\":{}}}]}}",
            json_str(incident_text)
        );
        let http_req = format!(
            "POST /api/chat HTTP/1.1\r\nHost: 127.0.0.1:11434\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            payload.len(),
            payload
        );
        if stream.write_all(http_req.as_bytes()).is_ok() {
            let mut resp_bytes = Vec::new();
            let _ = stream.read_to_end(&mut resp_bytes);
            let resp_str = String::from_utf8_lossy(&resp_bytes);
            if let Some(body_idx) = resp_str.find("\r\n\r\n") {
                let body = &resp_str[body_idx + 4..];
                if let Some(content) = extract_json_string(body, "content") {
                    let summary_tr =
                        extract_json_string(&content, "summary_tr").unwrap_or_else(|| {
                            "Model yapılandırılmış bir Türkçe özet döndürmedi.".to_string()
                        });
                    let threat = extract_json_string(&content, "threat_level")
                        .unwrap_or_else(|| "BELİRLENMEDİ".to_string());
                    let intent = extract_json_string(&content, "detected_intent")
                        .unwrap_or_else(|| "CAMERA_INTRUSION_RESPONSE".to_string());
                    return (threat, intent, summary_tr, Vec::new());
                }
            }
        }
    }

    (
        "BELİRLENMEDİ".into(),
        "LOCAL_INSPECTION".into(),
        "Yerel model yanıt vermedi. Ağ gözlemlerini inceleyin.".into(),
        Vec::new(),
    )
}

pub fn valid_target(ip: &str, ctx: &GatewayContext) -> bool {
    ip.parse::<Ipv4Addr>().is_ok_and(|addr| {
        !addr.is_unspecified()
            && !addr.is_loopback()
            && !addr.is_multicast()
            && !addr.is_broadcast()
            && addr.octets()[0] != 0
            && addr.octets()[0] < 224
            && ip != ctx.local_ip
            && ip != ctx.gateway_ip
    })
}

pub fn purge_modem_upnp_port_mappings(gateway: &str, target: &str) -> (bool, Vec<String>) {
    match (gateway.parse(), target.parse()) {
        (Ok(gateway), Ok(target)) if gateway != target => {
            crate::gateway::remove_camera_mappings(gateway, target)
        }
        _ => (
            false,
            vec!["Geçerli modem ve kamera IP adresleri gerekli.".into()],
        ),
    }
}

/// Apply only this computer's firewall rules for a specific remote IPv4.
/// Includes transactional rollback if the outbound rule fails after the inbound rule succeeds.
pub fn quarantine_device_now(
    target_ip: &str,
    target_mac: &str,
    gateway_ip: &str,
    reason: &str,
) -> (QuarantineEntry, Vec<String>) {
    let mut logs = Vec::new();
    let t0 = Instant::now();

    let rule_in = format!("IPScans_Sentinel_Quarantine_IN_{}", target_ip);
    let rule_out = format!("IPScans_Sentinel_Quarantine_OUT_{}", target_ip);

    #[cfg(windows)]
    let success = {
        let (code_in, _, _) = run_hidden_command(
            "netsh",
            &[
                "advfirewall",
                "firewall",
                "add",
                "rule",
                &format!("name={}", rule_in),
                "dir=in",
                "action=block",
                &format!("remoteip={}", target_ip),
                "enable=yes",
            ],
        );
        let (code_out, _, _) = run_hidden_command(
            "netsh",
            &[
                "advfirewall",
                "firewall",
                "add",
                "rule",
                &format!("name={}", rule_out),
                "dir=out",
                "action=block",
                &format!("remoteip={}", target_ip),
                "enable=yes",
            ],
        );

        if code_in == 0 && code_out != 0 {
            let _ = run_hidden_command(
                "netsh",
                &[
                    "advfirewall",
                    "firewall",
                    "delete",
                    "rule",
                    &format!("name={}", rule_in),
                ],
            );
            logs.push(format!(
                "Giden kural başarısız olduğu için gelen kural ({}) otomatik geri alındı.",
                rule_in
            ));
        }

        let verified = if code_in == 0 && code_out == 0 {
            let (v_in, _, _) = run_hidden_command(
                "netsh",
                &[
                    "advfirewall",
                    "firewall",
                    "show",
                    "rule",
                    &format!("name={}", rule_in),
                ],
            );
            let (v_out, _, _) = run_hidden_command(
                "netsh",
                &[
                    "advfirewall",
                    "firewall",
                    "show",
                    "rule",
                    &format!("name={}", rule_out),
                ],
            );
            v_in == 0 && v_out == 0
        } else {
            false
        };

        logs.push(format!(
            "Yerel Windows güvenlik duvarı · gelen kod {code_in}, giden kod {code_out}, doğrulama {verified}, {} ms.",
            t0.elapsed().as_millis()
        ));
        code_in == 0 && code_out == 0 && verified
    };

    #[cfg(unix)]
    let success = {
        if !crate::win32::is_running_as_admin() {
            logs.push("Linux güvenlik duvarı kuralları için root yetkisi (sudo / pkexec) gereklidir.".into());
            false
        } else {
            // Try iptables first (widely available on Linux), then ufw, then nft
            let (c_in, _, e_in) = run_hidden_command(
                "iptables",
                &["-I", "INPUT", "-s", target_ip, "-j", "DROP"],
            );
            if c_in == 0 {
                let (c_out, _, e_out) = run_hidden_command(
                    "iptables",
                    &["-I", "OUTPUT", "-d", target_ip, "-j", "DROP"],
                );
                if c_out != 0 {
                    let _ = run_hidden_command(
                        "iptables",
                        &["-D", "INPUT", "-s", target_ip, "-j", "DROP"],
                    );
                    logs.push(format!(
                        "Linux iptables giden kural başarısız ({e_out}); gelen kural otomatik geri alındı."
                    ));
                    false
                } else {
                    logs.push(format!(
                        "Linux iptables güvenlik duvarı · INPUT/OUTPUT DROP aktif ({} ms).",
                        t0.elapsed().as_millis()
                    ));
                    true
                }
            } else {
                // Fallback to ufw
                let (u_in, _, u_err_in) = run_hidden_command("ufw", &["deny", "from", target_ip]);
                let (u_out, _, u_err_out) =
                    run_hidden_command("ufw", &["deny", "out", "to", target_ip]);
                if u_in == 0 && u_out == 0 {
                    logs.push(format!(
                        "Linux UFW güvenlik duvarı · gelen/giden engelleme aktif ({} ms).",
                        t0.elapsed().as_millis()
                    ));
                    true
                } else {
                    logs.push(format!(
                        "Linux güvenlik duvarı kuralı uygulanamadı · iptables=({c_in}: {e_in}), ufw=({u_in}/{u_out}: {u_err_in} {u_err_out})."
                    ));
                    false
                }
            }
        }
    };

    let _ = gateway_ip;
    let entry = QuarantineEntry {
        ip: target_ip.to_string(),
        mac: target_mac.to_string(),
        vendor: lookup_mac_vendor(target_mac).to_string(),
        status: if success { "QUARANTINED" } else { "FAILED" }.to_string(),
        reason: reason.to_string(),
        timestamp_sec: now_unix_sec(),
        firewall_rule_in: rule_in,
        firewall_rule_out: rule_out,
        modem_upnp_purged: false,
    };

    save_quarantine_entry(&entry);
    (entry, logs)
}

/// Isolated / Virtualized Firewall Rule Engine for deterministic VM & non-elevated transactional testing.
#[derive(Clone, Debug, Default)]
pub struct VirtualFirewallEngine {
    pub active_rules: std::collections::BTreeMap<String, (String, String)>, // rule_name -> (dir, remoteip)
    pub fail_outbound_once: bool,
}

impl VirtualFirewallEngine {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn exec_netsh(&mut self, args: &[&str]) -> (i32, String, String) {
        if args.len() < 4 || args[0] != "advfirewall" || args[1] != "firewall" {
            return (1, String::new(), "Invalid netsh syntax".into());
        }
        let op = args[2];
        let sub = args[3];
        if sub != "rule" {
            return (1, String::new(), "Expected rule".into());
        }
        let mut name = String::new();
        let mut dir = String::new();
        let mut remoteip = String::new();
        for &a in &args[4..] {
            if let Some(v) = a.strip_prefix("name=") {
                name = v.to_string();
            } else if let Some(v) = a.strip_prefix("dir=") {
                dir = v.to_string();
            } else if let Some(v) = a.strip_prefix("remoteip=") {
                remoteip = v.to_string();
            }
        }
        match op {
            "add" => {
                if dir == "out" && self.fail_outbound_once {
                    self.fail_outbound_once = false;
                    return (1, String::new(), "Simulated OUT rule failure".into());
                }
                self.active_rules.insert(name, (dir, remoteip));
                (0, "Ok.".into(), String::new())
            }
            "delete" => {
                if self.active_rules.remove(&name).is_some() {
                    (0, "Deleted 1 rule(s).".into(), String::new())
                } else {
                    (1, String::new(), "No rules match the specified criteria.".into())
                }
            }
            "show" => {
                if let Some((d, ip)) = self.active_rules.get(&name) {
                    (
                        0,
                        format!("Rule Name: {}\nDirection: {}\nRemoteIP: {}", name, d, ip),
                        String::new(),
                    )
                } else {
                    (1, String::new(), "No rules match".into())
                }
            }
            _ => (1, String::new(), "Unsupported op".into()),
        }
    }
}

/// Executes target-specific firewall rule addition + verification + transactional rollback using a pluggable runner.
pub fn quarantine_ip_with_runner<F>(
    target_ip: &str,
    ctx: &GatewayContext,
    mut runner: F,
) -> Result<Vec<String>, String>
where
    F: FnMut(&[&str]) -> (i32, String, String),
{
    if !valid_target(target_ip, ctx) {
        return Err(format!("Hedef IPv4 ({}) güvenlik politikası tarafından reddedildi (loopback, yerel IP veya ağ geçidi engellenemez).", target_ip));
    }
    let rule_in = format!("IPScans_Sentinel_Quarantine_IN_{}", target_ip);
    let rule_out = format!("IPScans_Sentinel_Quarantine_OUT_{}", target_ip);
    let mut logs = Vec::new();

    let (c_in, _, e_in) = runner(&[
        "advfirewall",
        "firewall",
        "add",
        "rule",
        &format!("name={}", rule_in),
        "dir=in",
        "action=block",
        &format!("remoteip={}", target_ip),
        "enable=yes",
    ]);
    if c_in != 0 {
        return Err(format!("Gelen kural eklenemedi: {}", e_in));
    }
    logs.push(format!("ADD {} -> OK", rule_in));

    let (c_out, _, e_out) = runner(&[
        "advfirewall",
        "firewall",
        "add",
        "rule",
        &format!("name={}", rule_out),
        "dir=out",
        "action=block",
        &format!("remoteip={}", target_ip),
        "enable=yes",
    ]);
    if c_out != 0 {
        let _ = runner(&[
            "advfirewall",
            "firewall",
            "delete",
            "rule",
            &format!("name={}", rule_in),
        ]);
        return Err(format!(
            "Giden kural başarısız oldu ({}); gelen kural ({}) otomatik geri alındı.",
            e_out, rule_in
        ));
    }
    logs.push(format!("ADD {} -> OK", rule_out));

    let (v_in, _, _) = runner(&[
        "advfirewall",
        "firewall",
        "show",
        "rule",
        &format!("name={}", rule_in),
    ]);
    let (v_out, _, _) = runner(&[
        "advfirewall",
        "firewall",
        "show",
        "rule",
        &format!("name={}", rule_out),
    ]);
    if v_in != 0 || v_out != 0 {
        return Err("Güvenlik duvarı kural doğrulaması (show rule) başarısız.".into());
    }
    logs.push(format!("VERIFY {} & {} -> ACTIVE", rule_in, rule_out));
    Ok(logs)
}

/// Rolls back target-specific firewall rules and verifies their removal (`show rule != 0`).
pub fn unquarantine_ip_with_runner<F>(
    target_ip: &str,
    mut runner: F,
) -> Result<Vec<String>, String>
where
    F: FnMut(&[&str]) -> (i32, String, String),
{
    let rule_in = format!("IPScans_Sentinel_Quarantine_IN_{}", target_ip);
    let rule_out = format!("IPScans_Sentinel_Quarantine_OUT_{}", target_ip);
    let mut logs = Vec::new();

    for rule in [&rule_in, &rule_out] {
        let (c_del, _, e_del) = runner(&[
            "advfirewall",
            "firewall",
            "delete",
            "rule",
            &format!("name={}", rule),
        ]);
        if c_del != 0 {
            return Err(format!("Kural silinemedi ({}): {}", rule, e_del));
        }
        let (c_show, _, _) = runner(&[
            "advfirewall",
            "firewall",
            "show",
            "rule",
            &format!("name={}", rule),
        ]);
        if c_show == 0 {
            return Err(format!("Kural silindikten sonra hâlâ aktif görünüyor: {}", rule));
        }
        logs.push(format!("ROLLBACK {} -> REMOVED_VERIFIED", rule));
    }
    Ok(logs)
}

/// Remove only firewall rules created by this application for this address.
pub fn restore_device_access(target_ip: &str) -> (bool, Vec<String>) {
    let mut logs = Vec::new();
    let mut entry = load_quarantine_ledger_raw()
        .into_iter()
        .find(|e| e.ip == target_ip);

    #[cfg(windows)]
    let ok = {
        let mut all_ok = true;
        for direction in ["IN", "OUT"] {
            let name = format!("name=IPScans_Sentinel_Quarantine_{direction}_{target_ip}");
            let (code, out, err) = run_hidden_command(
                "netsh",
                &["advfirewall", "firewall", "delete", "rule", &name],
            );
            logs.push(format!("{direction} · {code} {out} {err}"));
            all_ok &= code == 0;
        }
        all_ok
    };

    #[cfg(unix)]
    let ok = {
        if !crate::win32::is_running_as_admin() {
            logs.push("Linux güvenlik duvarı kurallarını kaldırmak için root yetkisi gereklidir.".into());
            false
        } else {
            let (c_in, o_in, e_in) = run_hidden_command(
                "iptables",
                &["-D", "INPUT", "-s", target_ip, "-j", "DROP"],
            );
            let (c_out, o_out, e_out) = run_hidden_command(
                "iptables",
                &["-D", "OUTPUT", "-d", target_ip, "-j", "DROP"],
            );
            logs.push(format!("iptables IN · {c_in} {o_in} {e_in}"));
            logs.push(format!("iptables OUT · {c_out} {o_out} {e_out}"));
            if c_in == 0 && c_out == 0 {
                true
            } else {
                let (u_in, _, u_ei) =
                    run_hidden_command("ufw", &["delete", "deny", "from", target_ip]);
                let (u_out, _, u_eo) =
                    run_hidden_command("ufw", &["delete", "deny", "out", "to", target_ip]);
                logs.push(format!("ufw · {u_in}/{u_out} {u_ei} {u_eo}"));
                u_in == 0 && u_out == 0
            }
        }
    };

    if let Some(item) = entry.as_mut() {
        item.status = if ok { "RESTORED" } else { "FAILED" }.into();
        item.timestamp_sec = now_unix_sec();
        save_quarantine_entry(item);
    }
    (ok, logs)
}

pub fn save_quarantine_entry(entry: &QuarantineEntry) {
    let dir = app_data_dir("sentinel");
    let path = dir.join("quarantine_ledger.json");
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _guard = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut entries = load_quarantine_ledger_raw();
    entries.retain(|e| e.ip != entry.ip);
    entries.insert(0, entry.clone());
    let items: Vec<String> = entries.iter().map(|e| e.to_json()).collect();
    let json = format!("[{}]", items.join(","));
    let staged = dir.join(format!("ledger-{}.tmp", std::process::id()));
    if std::fs::write(&staged, json).is_ok() {
        let _ = std::fs::rename(staged, path);
    }
}

pub fn load_quarantine_ledger_raw() -> Vec<QuarantineEntry> {
    let dir = app_data_dir("sentinel");
    let path = dir.join("quarantine_ledger.json");
    let Ok(content) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    let mut list = Vec::new();
    for chunk in content.split("},{") {
        let obj = if chunk.starts_with('{') {
            chunk.to_string()
        } else {
            format!(
                "{{{}}}",
                chunk.trim_matches(|c| c == '[' || c == ']' || c == '{' || c == '}')
            )
        };
        if let Some(ip) = extract_json_string(&obj, "ip") {
            list.push(QuarantineEntry {
                ip,
                mac: extract_json_string(&obj, "mac").unwrap_or_default(),
                vendor: extract_json_string(&obj, "vendor").unwrap_or_default(),
                status: extract_json_string(&obj, "status").unwrap_or_default(),
                reason: extract_json_string(&obj, "reason").unwrap_or_default(),
                timestamp_sec: extract_json_u64(&obj, "timestampSec").unwrap_or(0),
                firewall_rule_in: extract_json_string(&obj, "firewallRuleIn").unwrap_or_default(),
                firewall_rule_out: extract_json_string(&obj, "firewallRuleOut").unwrap_or_default(),
                modem_upnp_purged: extract_json_bool(&obj, "modemUpnpPurged").unwrap_or(false),
            });
        }
    }
    list
}

/// Read-only incident review. Explicit operator actions control firewall and modem changes.
pub fn execute_autonomous_incident_pipeline(
    incident_prompt: &str,
    explicit_target_ip: Option<&str>,
    auto_restore: bool,
) -> String {
    let total_t0 = Instant::now();
    let Some(ip) = explicit_target_ip.filter(|s| !s.trim().is_empty()) else {
        return r#"{"ok":false,"error":"Hedef IPv4 adresini belirtin."}"#.into();
    };
    let ctx = discover_gateway_context();
    if !valid_target(ip, &ctx) {
        return r#"{"ok":false,"error":"Geçersiz hedef."}"#.into();
    }
    let (level, intent, summary, _) = query_ollama_cyber_agent(incident_prompt);
    let (ports, _) = probe_host_ports(ip, &[80, 443, 554, 8000, 8554, 8899, 37777], 120);
    let (_, dvr) = probe_dahua_dvrip_37777(ip);
    let (_, rtsp) = probe_rtsp_security(ip);
    // Inspection never changes hardware configuration. The operator chooses a remediation action separately.
    let _ = auto_restore;
    let ports = ports
        .iter()
        .map(u16::to_string)
        .collect::<Vec<_>>()
        .join(",");
    format!(
        r#"{{"ok":true,"target":{},"intent":{},"threatLevel":{},"summary":{},"openPorts":[{}],"dvripProbe":{},"rtspProbe":{},"totalDurationMs":{}}}"#,
        json_str(ip),
        json_str(&intent),
        json_str(&level),
        json_str(&summary),
        ports,
        json_str(&dvr),
        json_str(&rtsp),
        total_t0.elapsed().as_millis()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sentinel_target_firewall_add_verify_and_transactional_rollback() {
        let ctx = GatewayContext {
            local_ip: "192.168.0.17".into(),
            subnet_prefix: "192.168.0".into(),
            scan_cidr: "192.168.0.0/24".into(),
            gateway_ip: "192.168.0.1".into(),
            gateway_mac: "54:A7:03:AA:BB:CC".into(),
            interface_index: "12".into(),
            dns_servers: vec!["1.1.1.1".into()],
        };

        // 1. Rejects loopback, local_ip, and gateway_ip
        let mut fw = VirtualFirewallEngine::new();
        assert!(quarantine_ip_with_runner("127.0.0.1", &ctx, |a| fw.exec_netsh(a)).is_err());
        assert!(quarantine_ip_with_runner("192.168.0.17", &ctx, |a| fw.exec_netsh(a)).is_err());
        assert!(quarantine_ip_with_runner("192.168.0.1", &ctx, |a| fw.exec_netsh(a)).is_err());

        // 2. Partial failure (OUT fails after IN succeeds) automatically rolls back IN
        fw.fail_outbound_once = true;
        let err = quarantine_ip_with_runner("192.168.0.212", &ctx, |a| fw.exec_netsh(a));
        assert!(err.is_err());
        assert!(fw.active_rules.is_empty());

        // 3. Full quarantine add + show rule verification + full rollback
        let add_logs =
            quarantine_ip_with_runner("192.168.0.212", &ctx, |a| fw.exec_netsh(a)).unwrap();
        assert_eq!(add_logs.len(), 3);
        assert_eq!(fw.active_rules.len(), 2);

        let del_logs = unquarantine_ip_with_runner("192.168.0.212", |a| fw.exec_netsh(a)).unwrap();
        assert_eq!(del_logs.len(), 2);
        assert!(fw.active_rules.is_empty());
    }
}
