use std::collections::{BTreeMap, BTreeSet};
use std::time::Instant;

use jiff::Timestamp;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    collect::Snapshot,
    config::{Settings, interface_parts},
    domain::{Availability, Health},
    platform::{
        Environment, INVENTORY_NODES, NETWORK_STATS, ReadError, SMART_ATA, Sources, Tool,
        ZFS_STATUS,
    },
};

pub const DEVICE_LIMIT: usize = 32;
const SMART_LIMIT: usize = 8;

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Platform {
    pub model: Option<String>,
    pub architecture: Option<String>,
    pub operating_system: Option<String>,
    pub physical_memory_bytes: Option<u64>,
    pub freebsd_release: Option<String>,
    pub opnsense_release: Option<String>,
    pub hypervisor: Option<String>,
    pub isolation: Option<String>,
    pub boot_method: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Drive {
    pub name: String,
    pub transport: String,
    pub model: Option<String>,
    pub capacity_bytes: Option<u64>,
    pub temperature_c: Option<f64>,
    pub smart_passed: Option<bool>,
    pub health: Health,
    pub counters: BTreeMap<String, u64>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Pool {
    pub name: String,
    pub state: String,
    pub health: Health,
    pub data_errors: Option<u64>,
    pub read_errors: Option<u64>,
    pub write_errors: Option<u64>,
    pub checksum_errors: Option<u64>,
    pub scan_state: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct PciDevice {
    pub interface: String,
    pub location: String,
    pub vendor_id: Option<String>,
    pub device_id: Option<String>,
    pub vendor: Option<String>,
    pub device: Option<String>,
}

pub fn label(value: &str) -> Option<String> {
    let value = value.trim();
    (!value.is_empty() && value.len() <= 160 && !value.chars().any(char::is_control))
        .then(|| value.to_owned())
}

fn timed<T>(
    out: &mut Snapshot,
    source: &str,
    run: impl FnOnce() -> Result<T, ReadError>,
) -> Option<T> {
    let start = Instant::now();
    let result = run();
    out.durations_ms
        .insert(source.into(), start.elapsed().as_millis() as u64);
    out.observed(source, result)
}

pub fn platform(out: &mut Snapshot, native: &impl Sources) -> Environment {
    let environment = if let Some(text) = timed(out, "platform", || {
        native.command(Tool::Sysctl, INVENTORY_NODES)
    }) {
        let fields: BTreeMap<_, _> = text
            .lines()
            .filter_map(|line| line.split_once(": "))
            .collect();
        let field = |key| fields.get(key).and_then(|value| label(value));
        out.platform = Platform {
            model: field("hw.model"),
            architecture: field("hw.machine_arch").or_else(|| field("hw.machine")),
            operating_system: field("kern.ostype"),
            physical_memory_bytes: fields
                .get("hw.physmem")
                .and_then(|n| n.trim().parse::<u64>().ok().filter(|&n| n > 0)),
            freebsd_release: field("kern.osrelease"),
            hypervisor: field("hw.hv_vendor").or_else(|| {
                field("kern.vm_guest").filter(|name| !name.eq_ignore_ascii_case("none"))
            }),
            opnsense_release: None,
            isolation: fields
                .get("security.jail.jailed")
                .filter(|value| value.trim() == "1")
                .map(|_| "FreeBSD jail".into()),
            boot_method: field("machdep.bootmethod"),
        };
        if out.platform.physical_memory_bytes.is_some() {
            out.sources
                .insert("memory_inventory".into(), Availability::Present);
        }
        if out.platform.boot_method.is_some() {
            out.sources
                .insert("boot_mode".into(), Availability::Present);
        } else {
            out.issue(
                "boot_mode",
                Availability::NotExposed,
                "The native boot method is not exposed on this architecture",
            );
        }
        out.record_environment(&text)
    } else {
        out.collect_environment(native)
    };
    out.platform.opnsense_release = timed(out, "opnsense_version", || {
        native
            .command(Tool::OPNsenseVersion, &["-v"])
            .and_then(|value| label(&value).ok_or(ReadError::InvalidOutput))
    });
    environment
}

fn disk_transport(name: &str) -> Option<&'static str> {
    [
        ("ada", "ata"),
        ("da", "scsi_or_usb"),
        ("nda", "nvme"),
        ("nvd", "nvme"),
        ("vtbd", "virtual"),
        ("xbd", "virtual"),
        ("mfid", "raid"),
        ("mmcsd", "mmc"),
    ]
    .into_iter()
    .find_map(|(prefix, transport)| {
        let n = name.strip_prefix(prefix)?;
        (!n.is_empty() && n.len() <= 8 && n.bytes().all(|b| b.is_ascii_digit()))
            .then_some(transport)
    })
}

fn disk_inventory(text: &str) -> Result<Vec<Drive>, ReadError> {
    let mut recognized = false;
    let mut drives = BTreeMap::<String, Drive>::new();
    let mut current = None;
    for line in text.lines().map(str::trim) {
        if let Some(name) = line.strip_prefix("Geom name: ") {
            recognized = true;
            current = disk_transport(name).map(|transport| {
                drives.entry(name.into()).or_insert(Drive {
                    name: name.into(),
                    transport: transport.into(),
                    model: None,
                    capacity_bytes: None,
                    temperature_c: None,
                    smart_passed: None,
                    health: Health::Unknown,
                    counters: BTreeMap::new(),
                });
                name
            });
            if drives.len() > DEVICE_LIMIT {
                return Err(ReadError::OutputLimit);
            }
            continue;
        }
        if let Some(drive) = current.and_then(|name| drives.get_mut(name))
            && let Some((key, value)) = line.split_once(':')
        {
            match key {
                "Mediasize" if drive.capacity_bytes.is_none() => {
                    drive.capacity_bytes = value
                        .split_ascii_whitespace()
                        .next()
                        .and_then(|value| value.parse::<u64>().ok().filter(|&size| size > 0));
                }
                "descr" if drive.model.is_none() => drive.model = label(value),
                _ => {}
            }
        }
    }
    if !recognized && !text.trim().is_empty() {
        return Err(ReadError::InvalidOutput);
    }
    Ok(drives.into_values().collect())
}

pub fn storage(out: &mut Snapshot, s: &Settings, native: &impl Sources) {
    if let Some(drives) = timed(out, "geom_disk", || {
        disk_inventory(&native.command(Tool::Geom, &["disk", "list"])?)
    }) {
        out.drives = drives;
        if out.drives.is_empty() {
            out.issue(
                "geom_disk",
                Availability::NotExposed,
                "No supported GEOM disk is exposed",
            );
        }
    }
    if !s.smart_ata {
        out.issue(
            "smart_ata",
            Availability::Disabled,
            "Optional ATA SMART checks are disabled",
        );
        return;
    }
    let mut drives = std::mem::take(&mut out.drives);
    let ata = drives.iter_mut().filter(|drive| drive.transport == "ata");
    let mut attempted = 0;
    let mut success = 0;
    for drive in ata.take(SMART_LIMIT) {
        attempted += 1;
        let path = format!("/dev/{}", drive.name);
        let args: Vec<_> = SMART_ATA.iter().copied().chain([path.as_str()]).collect();
        let source = format!("smart_ata:{}", drive.name);
        let result = timed(out, &source, || {
            ata_health(&native.command(Tool::Smart, &args)?, drive)
        });
        success += usize::from(result.is_some());
        if out.sources.get(&source) == Some(&Availability::CommandNotInstalled) {
            break;
        }
    }
    let first_error = out
        .errors
        .iter()
        .find(|e| e.source.starts_with("smart_ata:"))
        .cloned();
    if success > 0 {
        out.sources
            .insert("smart_ata".into(), Availability::Present);
    } else if attempted == 0 {
        out.issue(
            "smart_ata",
            Availability::NotExposed,
            "No supported native ATA disk was detected",
        );
    } else if let Some(error) = first_error {
        out.sources.insert("smart_ata".into(), error.code);
    }
    out.drives = drives;
}

pub fn pci(out: &mut Snapshot, native: &impl Sources) {
    if let Some(devices) = timed(out, "pciconf", || {
        pci_network(&native.command(Tool::Pciconf, &["-lv"])?)
    }) {
        out.pci = devices;
        if out.pci.is_empty() {
            out.issue(
                "pciconf",
                Availability::NotExposed,
                "No supported network controller is exposed by pciconf",
            );
        }
    }
}

fn pci_network(text: &str) -> Result<Vec<PciDevice>, ReadError> {
    let mut result = Vec::new();
    let mut current: Option<PciDevice> = None;
    let finish = |result: &mut Vec<PciDevice>, current: &mut Option<PciDevice>| {
        if let Some(device) = current.take() {
            if result.len() >= DEVICE_LIMIT {
                return Err(ReadError::OutputLimit);
            }
            result.push(device);
        }
        Ok(())
    };
    let hex = |value: &str, prefix: &str| {
        value
            .strip_prefix(prefix)
            .filter(|value| value.len() == 4 && value.bytes().all(|byte| byte.is_ascii_hexdigit()))
            .map(str::to_ascii_lowercase)
    };
    for line in text.lines() {
        if !line.starts_with(char::is_whitespace) {
            finish(&mut result, &mut current)?;
            let Some((interface, rest)) = line.split_once("@pci") else {
                continue;
            };
            if interface_parts(interface).is_none() {
                continue;
            }
            let location = rest
                .split_whitespace()
                .next()
                .unwrap_or(rest)
                .trim_end_matches(':');
            let class = rest
                .split_ascii_whitespace()
                .find_map(|token| token.strip_prefix("class=0x"))
                .unwrap_or("");
            if !class.starts_with("02") {
                continue;
            }
            let mut device = PciDevice {
                interface: interface.into(),
                location: format!("pci{location}").trim_end_matches(':').into(),
                ..Default::default()
            };
            for token in rest.split_ascii_whitespace() {
                if let Some(value) = token.strip_prefix("vendor=0x") {
                    device.vendor_id = hex(value, "");
                } else if let Some(value) = token.strip_prefix("device=0x") {
                    device.device_id = hex(value, "");
                } else if let Some(value) = token.strip_prefix("chip=0x") {
                    let (device_id, vendor_id) = value.split_at(value.len().min(4));
                    if vendor_id.len() == 4 {
                        device.device_id = hex(device_id, "");
                        device.vendor_id = hex(vendor_id, "");
                    }
                }
            }
            if device.location.len() > 80 {
                continue;
            }
            current = Some(device);
            continue;
        }
        let Some((key, value)) = line.trim().split_once('=') else {
            continue;
        };
        let Some(device) = current.as_mut() else {
            continue;
        };
        let value = value.trim().trim_matches('\'');
        match key.trim() {
            "vendor" => device.vendor = label(value),
            "device" => device.device = label(value),
            _ => {}
        }
    }
    finish(&mut result, &mut current)?;
    Ok(result)
}

fn ata_health(text: &str, drive: &mut Drive) -> Result<(), ReadError> {
    let data: Value = serde_json::from_str(text).map_err(|_| ReadError::InvalidOutput)?;
    let status = data
        .pointer("/smartctl/exit_status")
        .and_then(Value::as_u64)
        .filter(|&value| value <= 255)
        .ok_or(ReadError::InvalidOutput)?;
    let messages = data
        .pointer("/smartctl/messages")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|line| line.get("string").and_then(Value::as_str));
    let mut asleep = data
        .get("power_mode")
        .and_then(Value::as_str)
        .is_some_and(|mode| matches!(mode, "STANDBY" | "SLEEP"));
    let mut denied = false;
    for message in messages {
        let message = message.to_ascii_lowercase();
        asleep |= message.contains("standby mode") || message.contains("sleep mode");
        denied |=
            message.contains("permission denied") || message.contains("operation not permitted");
    }

    if asleep {
        return Err(ReadError::Unavailable);
    }
    if denied {
        return Err(ReadError::PermissionDenied);
    }
    if status & 0b11 != 0 {
        return Err(ReadError::Exit);
    }
    drive.smart_passed = data
        .pointer("/smart_status/passed")
        .and_then(Value::as_bool);
    if status & 8 != 0 {
        drive.smart_passed = Some(false);
    }
    drive.temperature_c = data
        .pointer("/temperature/current")
        .and_then(Value::as_f64)
        .filter(|v| (-100.0..=250.0).contains(v));
    if drive.model.is_none() {
        drive.model = data
            .get("model_name")
            .and_then(Value::as_str)
            .and_then(label);
    }
    for entry in data
        .pointer("/ata_smart_attributes/table")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        let Some(key) = (match entry.get("id").and_then(Value::as_u64) {
            Some(5) => Some("reallocated_sectors"),
            Some(197) => Some("pending_sectors"),
            Some(198) => Some("uncorrectable_sectors"),
            Some(199) => Some("interface_crc_errors"),
            _ => None,
        }) else {
            continue;
        };
        if let Some(count) = entry
            .pointer("/raw/value")
            .and_then(Value::as_u64)
            .filter(|&value| value <= u64::from(u32::MAX))
        {
            drive.counters.insert(key.into(), count);
        }
    }
    drive.health = if drive.smart_passed == Some(false) {
        Health::Critical
    } else if ["pending_sectors", "uncorrectable_sectors"]
        .iter()
        .any(|key| drive.counters.get(*key).is_some_and(|&count| count > 0))
    {
        Health::Warning
    } else if drive
        .counters
        .get("reallocated_sectors")
        .is_some_and(|&count| count > 0)
    {
        Health::Attention
    } else if drive.smart_passed == Some(true) && status & 0b100 == 0 {
        Health::Ok
    } else {
        Health::Unknown
    };
    if drive.smart_passed.is_none() && drive.temperature_c.is_none() && drive.counters.is_empty() {
        return Err(ReadError::NotExposed);
    }
    Ok(())
}

pub fn zfs(out: &mut Snapshot, native: &impl Sources) {
    if let Some(pools) = timed(out, "zfs", || {
        zfs_pools(&native.command(Tool::Zpool, ZFS_STATUS)?)
    }) {
        out.pools = pools;
    }
}

fn zfs_pools(text: &str) -> Result<Vec<Pool>, ReadError> {
    if text.trim() == "no pools available" {
        return Err(ReadError::NotExposed);
    }
    let payload: Value = serde_json::from_str(text).map_err(|_| ReadError::InvalidOutput)?;
    let pools = payload
        .get("pools")
        .and_then(Value::as_object)
        .ok_or(ReadError::InvalidOutput)?;
    if pools.is_empty() {
        return Err(ReadError::NotExposed);
    }
    if pools.len() > DEVICE_LIMIT {
        return Err(ReadError::OutputLimit);
    }
    pools
        .iter()
        .map(|(name, pool)| {
            if name.len() > 63
                || !name
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b"_.-".contains(&b))
            {
                return Err(ReadError::InvalidOutput);
            }
            let state = pool
                .get("state")
                .and_then(Value::as_str)
                .ok_or(ReadError::InvalidOutput)?;
            let root = pool
                .pointer("/vdevs")
                .and_then(Value::as_object)
                .and_then(|v| v.values().next());
            let count = |key| root.and_then(|v| v.get(key)).and_then(Value::as_u64);
            let data_errors = pool.get("error_count").and_then(Value::as_u64);
            let health = match state {
                "FAULTED" | "UNAVAIL" | "SUSPENDED" => Health::Critical,
                "DEGRADED" | "OFFLINE" | "REMOVED" => Health::Warning,
                "ONLINE" if data_errors.is_some_and(|n| n > 0) => Health::Warning,
                "ONLINE" => Health::Ok,
                _ => Health::Unknown,
            };
            Ok(Pool {
                name: name.clone(),
                state: label(state).ok_or(ReadError::InvalidOutput)?,
                health,
                data_errors,
                read_errors: count("read_errors"),
                write_errors: count("write_errors"),
                checksum_errors: count("checksum_errors"),
                scan_state: pool
                    .pointer("/scan_stats/state")
                    .and_then(Value::as_str)
                    .and_then(label),
            })
        })
        .collect()
}

pub fn link_counters(
    out: &mut Snapshot,
    native: &impl Sources,
) -> BTreeMap<String, BTreeMap<String, u64>> {
    timed(out, "link_counters", || {
        let value = native.command(Tool::Netstat, NETWORK_STATS)?;
        let value: Value = serde_json::from_str(&value).map_err(|_| ReadError::InvalidOutput)?;
        let rows = value
            .pointer("/statistics/interface")
            .and_then(Value::as_array)
            .ok_or(ReadError::InvalidOutput)?;
        let mut ports = BTreeMap::new();
        for row in rows {
            let Some(name) = row
                .get("name")
                .and_then(Value::as_str)
                .filter(|name| interface_parts(name).is_some())
            else {
                continue;
            };
            if !row
                .get("network")
                .and_then(Value::as_str)
                .is_some_and(|value| value.starts_with("<Link#"))
            {
                continue;
            }
            ports.entry(name.to_owned()).or_insert_with(|| {
                [
                    ("received-errors", "input_errors"),
                    ("send-errors", "output_errors"),
                    ("received-packets", "input_frames"),
                ]
                .into_iter()
                .filter_map(|(from, to)| {
                    row.get(from)
                        .and_then(Value::as_u64)
                        .map(|n| (to.into(), n))
                })
                .collect()
            });
            if ports.len() > DEVICE_LIMIT {
                return Err(ReadError::OutputLimit);
            }
        }
        if ports.is_empty() {
            return Err(ReadError::NotExposed);
        }
        Ok(ports)
    })
    .unwrap_or_default()
}

pub fn inventory_fingerprint(out: &Snapshot) -> Option<String> {
    if out.sources.get("geom_disk") != Some(&Availability::Present)
        || out.sources.get("ifconfig") != Some(&Availability::Present)
        || out.errors.iter().any(|error| {
            error.source.starts_with("ifconfig:")
                || matches!(error.source.as_str(), "nic" | "sfp")
                    && error.code == Availability::CollectorFailed
        })
    {
        return None;
    }
    let mut records = BTreeSet::new();
    for drive in &out.drives {
        records.insert(format!(
            "disk:{}:{}:{}",
            drive.name,
            drive.capacity_bytes.unwrap_or(0),
            drive.model.as_deref().unwrap_or("")
        ));
    }
    for port in &out.metrics.nic {
        records.insert(format!("port:{}", port.name));
    }
    if out.sources.get("pciconf") == Some(&Availability::Present) {
        for device in &out.pci {
            records.insert(format!(
                "pci:{}:{}:{}",
                device.interface,
                device.vendor_id.as_deref().unwrap_or(""),
                device.device_id.as_deref().unwrap_or("")
            ));
        }
    }
    for module in &out.sfp {
        if let Some(interface) = module.get("interface") {
            records.insert(format!(
                "sfp:{interface}:{}:{}",
                module.get("vendor").map_or("", String::as_str),
                module.get("part_number").map_or("", String::as_str)
            ));
        }
    }
    // FNV-1a is a change detector, not an identity secret or authentication token.
    let hash = records
        .iter()
        .flat_map(|record| record.bytes().chain([0]))
        .fold(0xcbf29ce484222325_u64, |hash, byte| {
            (hash ^ u64::from(byte)).wrapping_mul(0x100000001b3)
        });
    Some(format!("fnv1a64:{hash:016x}"))
}

const CONTRACTS: &[(&str, &str, &str, &str)] = &[
    ("platform", "FreeBSD kernel inventory", "platform", "slow"),
    (
        "runtime_context",
        "FreeBSD VM and jail identity",
        "virtualization",
        "slow",
    ),
    ("boot_mode", "FreeBSD boot method", "boot_mode", "slow"),
    (
        "secure_boot",
        "FreeBSD read-only EFI SecureBoot variable",
        "efi_secure_boot",
        "slow",
    ),
    (
        "efi_setup_mode",
        "FreeBSD read-only EFI SetupMode variable",
        "efi_setup_mode",
        "slow",
    ),
    (
        "cpu",
        "FreeBSD CPU thermal sysctls",
        "cpu_temperature",
        "fast",
    ),
    (
        "thermal",
        "ACPI and kernel thermal sysctls",
        "platform_thermal",
        "fast",
    ),
    (
        "memory",
        "FreeBSD physical memory inventory",
        "memory_inventory",
        "slow",
    ),
    (
        "fan_rpm",
        "FreeBSD hardware-monitor fan tachometers",
        "fan_rpm",
        "fast",
    ),
    ("ecc", "ECC/MCA driver", "ecc", "none"),
    ("drives", "FreeBSD GEOM", "geom_disk", "slow"),
    ("nvme", "FreeBSD nvmecontrol", "nvme", "fast"),
    (
        "smart_ata",
        "smartmontools (standby-safe ATA mode)",
        "smart_ata",
        "slow",
    ),
    ("zfs", "OpenZFS", "zfs", "fast"),
    (
        "network",
        "FreeBSD ifconfig/netstat; ix/igc driver counters",
        "ifconfig",
        "fast",
    ),
    (
        "routing",
        "FreeBSD active default-route interfaces",
        "routing",
        "fast",
    ),
    (
        "pci_network",
        "FreeBSD pciconf network controller identity",
        "pciconf",
        "slow",
    ),
    (
        "transceivers",
        "FreeBSD ifconfig SFP identity",
        "sfp",
        "slow",
    ),
    ("firmware", "FreeBSD SMBIOS", "smbios", "slow"),
    ("dmidecode", "Optional dmidecode", "dmidecode", "slow"),
    (
        "hardware_events",
        "FreeBSD/OPNsense local logs",
        "system_log",
        "fast",
    ),
    ("fans", "Other fan sensor drivers", "", "none"),
    ("power", "Board power sensor driver", "", "none"),
    ("ipmi", "Local IPMI/BMC", "", "none"),
    ("ups", "NUT/UPS", "", "none"),
    ("pcie", "PCIe error counters", "", "none"),
];

pub fn capabilities(out: &Snapshot, sampled_at: Option<Timestamp>, now: Timestamp) -> Value {
    let inventory_at = out
        .meta
        .get("inventory_at")
        .and_then(Value::as_str)
        .and_then(|value| value.parse::<Timestamp>().ok());
    Value::Array(CONTRACTS.iter().map(|&(id, provider, source, cadence)| {
        let source = if id == "thermal"
            && out.sources.get(source) != Some(&Availability::Present)
            && out.sources.get("acpi") == Some(&Availability::Present)
        {
            "acpi"
        } else {
            source
        };
        let mut state = out.sources.get(source).copied();
        if id == "routing" && out.sources.get("routing_ipv6") == Some(&Availability::Present)
        {
            state = Some(Availability::Present);
        } else if id == "network" {
            state = out.sources.get("nic").copied().or(state);
        } else if id == "hardware_events" {
            state = out.sources.get("logs").copied().or(state);
        }
        let availability = match state {
            Some(Availability::Present) => "supported",
            Some(Availability::Disabled) => "disabled",
            Some(Availability::NotExposed) => "unsupported",
            Some(Availability::CommandNotInstalled) => "dependency_missing",
            Some(Availability::PermissionDenied) => "permission_denied",
            Some(Availability::Unavailable) => "unavailable",
            Some(Availability::CollectorFailed) => "degraded",
            None if source.is_empty() => "unsupported",
            None => "unknown",
        };
        let timestamp = match cadence { "fast" => sampled_at, "slow" => inventory_at, _ => None };
        let reason = out.errors.iter().find(|error| error.source == source).map(|error| error.message.as_str())
            .or_else(|| match availability {
                "unsupported" if source.is_empty() => Some("No verified read-only adapter is implemented"),
                "unknown" if id == "ecc" => Some("No verified ECC telemetry source; error-free status cannot be inferred"),
                "unknown" => Some("No usable sample from this provider"),
                _ => None,
            });
        let health = match id {
            "cpu" => out.summary.cpu.status, "thermal" => out.summary.acpi.status,
            "nvme" => out.summary.nvme.status, "network" => out.summary.nic.status,
            "zfs" => out.pools.iter().map(|pool| pool.health).max().unwrap_or_default(),
            "smart_ata" => out.drives.iter().map(|drive| drive.health).max().unwrap_or_default(),
            "ecc" => out.summary.memory.status,
            "fan_rpm" => out.summary.fan.status,
            _ => Health::Unknown,
        };
        serde_json::json!({
            "id": id, "provider": provider, "version": 1, "cadence": cadence, "capability": availability,
            "health": health, "collected_at": timestamp,
            "age_seconds": timestamp.map(|t| now.duration_since(t).as_secs().max(0)),
            "duration_ms": out.durations_ms.get(source), "reason": reason
        })
    }).collect())
}

#[cfg(test)]
#[path = "providers_tests.rs"]
mod tests;
