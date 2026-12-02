use std::collections::{BTreeMap, BTreeSet};

use jiff::{
    SignedDuration, Timestamp,
    civil::DateTime,
    tz::{AmbiguousOffset, TimeZone},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    config::{Settings, interface_parts},
    domain::*,
    platform::{
        BEEP_LOG, Environment, FAN_SYSCTLS, ROUTES_IPV4, ROUTES_IPV6, ReadError, SYSTEM_IDENTITY,
        SYSTEM_LOG, Sources, THERMAL_NODES, Tool,
    },
};

#[derive(Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Snapshot {
    pub meta: Value,
    pub summary: Summary,
    #[serde(flatten)]
    pub metrics: Metrics,
    pub sfp: Vec<BTreeMap<String, String>>,
    pub board: Vec<Identity>,
    pub firmware_identity: crate::identity::FirmwareIdentity,
    pub events: Vec<Event>,
    pub timeline: Vec<Sample>,
    pub errors: Vec<SourceError>,
    pub sources: BTreeMap<String, Availability>,
    pub platform: crate::providers::Platform,
    pub device_profile: crate::device_profile::DeviceProfile,
    pub pci: Vec<crate::providers::PciDevice>,
    pub drives: Vec<crate::providers::Drive>,
    pub pools: Vec<crate::providers::Pool>,
    pub durations_ms: BTreeMap<String, u64>,
    pub capabilities: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub microcode: Option<Value>,
}

impl Snapshot {
    pub fn new(now: Timestamp, settings: Option<&Settings>) -> Self {
        let mut meta = json!({
            "generated_at": now, "schema_version": 2, "read_only": true,
            "environment": Environment::Unknown
        });
        if let Some(s) = settings {
            meta["limits"] = json!({"max_csv": s.max_csv, "max_json": s.max_json});
            meta["sampling"] = json!({
                "enabled": s.enabled, "interval_seconds": s.interval, "retention_days": s.retention,
                "interfaces": s.interfaces,
            });
        }
        Self {
            meta,
            ..Self::default()
        }
    }
    pub fn issue(&mut self, source: &str, code: Availability, message: impl Into<String>) {
        self.sources.insert(source.into(), code);
        self.errors.push(SourceError {
            source: source.into(),
            code,
            message: message.into(),
            severity: match code {
                Availability::CollectorFailed => Severity::Error,
                Availability::CommandNotInstalled | Availability::PermissionDenied => {
                    Severity::Warning
                }
                _ => Severity::Info,
            },
        });
    }

    pub(crate) fn observed<T>(&mut self, source: &str, result: Result<T, ReadError>) -> Option<T> {
        match result {
            Ok(value) => {
                self.sources.insert(source.into(), Availability::Present);
                Some(value)
            }
            Err(error) => {
                let code = match error {
                    ReadError::MissingCommand => Availability::CommandNotInstalled,
                    ReadError::NotExposed => Availability::NotExposed,
                    ReadError::Unavailable => Availability::Unavailable,
                    ReadError::PermissionDenied => Availability::PermissionDenied,
                    _ => Availability::CollectorFailed,
                };
                self.issue(source, code, error.to_string());
                None
            }
        }
    }

    pub(crate) fn record_environment(&mut self, output: &str) -> Environment {
        let environment = Environment::from_sysctl(output);
        if environment == Environment::Unknown {
            self.issue(
                "virtualization",
                Availability::NotExposed,
                "Virtualization status is missing or unrecognized",
            );
        } else {
            self.sources
                .insert("virtualization".into(), Availability::Present);
        }
        self.meta["environment"] = json!(environment);
        environment
    }

    pub(crate) fn collect_environment(&mut self, native: &impl Sources) -> Environment {
        if let Some(output) = self.observed(
            "virtualization",
            native.command(Tool::Sysctl, SYSTEM_IDENTITY),
        ) {
            self.platform.model = output
                .lines()
                .find_map(|line| line.strip_prefix("hw.model: "))
                .and_then(crate::providers::label);
            self.record_environment(&output)
        } else {
            self.meta["environment"] = json!(Environment::Unknown);
            Environment::Unknown
        }
    }
}

fn celsius(value: &str) -> Option<f64> {
    value
        .trim()
        .strip_suffix('C')?
        .parse::<f64>()
        .ok()
        .filter(|v| v.is_finite())
}

pub(crate) fn default_route_interfaces(output: &str) -> BTreeSet<String> {
    output
        .lines()
        .filter_map(|line| {
            let fields = line.split_whitespace().collect::<Vec<_>>();
            if fields.first() != Some(&"default") {
                return None;
            }
            let interface = *fields.get(3)?;
            (!interface.is_empty()
                && interface.len() <= 32
                && interface.bytes().all(|byte| {
                    byte.is_ascii_alphanumeric() || matches!(byte, b'_' | b'-' | b'.' | b':')
                }))
            .then(|| interface.to_owned())
        })
        .take(32)
        .collect()
}

pub(crate) fn parse_fans(output: &str) -> Vec<Fan> {
    let mut fans = BTreeMap::new();
    for line in output.lines() {
        let Some((name, value)) = line.split_once(':') else {
            continue;
        };
        let fan = name.rsplit('.').next().unwrap_or(name).to_ascii_lowercase();
        if !matches!(
            fan.as_str(),
            "cpufan" | "sysfan" | "auxfan0" | "auxfan1" | "auxfan2"
        ) || name.len() > 160
        {
            continue;
        }
        let Some(rpm) = value
            .split_whitespace()
            .next()
            .and_then(|value| value.parse::<u64>().ok())
            .filter(|rpm| *rpm <= 200_000)
        else {
            continue;
        };
        fans.entry(name.to_owned()).or_insert(Fan {
            name: name.to_owned(),
            rpm,
            activity: if rpm > 0 { "active" } else { "stopped_or_idle" }.into(),
        });
        if fans.len() > 32 {
            return fans.into_values().collect();
        }
    }
    fans.into_values().collect()
}

pub const FAULTS: [&str; 4] = ["local_faults", "remote_faults", "crc_errs", "rx_errs"];

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Collection {
    Snapshot,
    Sample,
}

pub fn collect(
    s: &Settings,
    native: &impl Sources,
    now: Timestamp,
    collection: Collection,
) -> Snapshot {
    let include_identity = collection == Collection::Snapshot;
    let read_smart_identity = include_identity && s.smartctl;
    let mut out = Snapshot::new(now, Some(s));
    let started = std::time::Instant::now();
    if let Some(output) = out.observed("sysctl", native.command(Tool::Sysctl, THERMAL_NODES)) {
        for (name, value) in output.lines().filter_map(|line| line.split_once(": ")) {
            let temperature = celsius(value);
            if let Some(rest) = name.strip_prefix("dev.cpu.") {
                let Some((unit, field)) = rest.split_once('.') else {
                    continue;
                };
                if unit.len() > 8 || unit.is_empty() || !unit.bytes().all(|c| c.is_ascii_digit()) {
                    continue;
                }
                if field == "temperature"
                    && let Some(temperature_c) = temperature
                    && out.metrics.cpu.cores.len() < 128
                {
                    out.metrics.cpu.cores.push(Temperature {
                        name: name.into(),
                        temperature_c,
                    });
                } else if field == "freq"
                    && out.metrics.cpu.frequencies_mhz.len() < 128
                    && let Ok(mhz) = value.trim().parse::<u32>()
                    && (1..=20_000).contains(&mhz)
                {
                    out.metrics.cpu.frequencies_mhz.insert(unit.into(), mhz);
                } else if field == "coretemp.tjmax"
                    && let Some(temperature_c) = temperature
                    && (70.0..=110.0).contains(&temperature_c)
                {
                    out.metrics
                        .cpu
                        .temperature_limits_c
                        .insert(unit.into(), temperature_c);
                } else if field == "coretemp.delta"
                    && let Some(temperature_c) = temperature
                    && (-20.0..=110.0).contains(&temperature_c)
                {
                    out.metrics
                        .cpu
                        .temperature_headroom_c
                        .insert(unit.into(), temperature_c);
                }
            } else if let Some(field) = name.strip_prefix("hw.acpi.thermal.tz0.") {
                if [
                    "temperature",
                    "active",
                    "passive_cooling",
                    "thermal_flags",
                    "_CRT",
                    "_HOT",
                    "_PSV",
                    "_ACx",
                ]
                .contains(&field)
                {
                    out.metrics.acpi.insert(
                        field.into(),
                        temperature.map_or_else(|| json!(value), |v| json!(v)),
                    );
                }
            } else if out.metrics.thermal.len() < 128
                && let Some(temperature_c) = temperature.filter(|_| {
                    !name.split('.').any(|p| {
                        p.starts_with('_')
                            || matches!(
                                p,
                                "tjmax" | "ctt" | "p0" | "p1" | "p2" | "t0" | "t1" | "t2"
                            )
                    })
                })
            {
                out.metrics.thermal.push(Temperature {
                    name: name.into(),
                    temperature_c,
                });
            }
        }
        for (source, available) in [
            ("cpu_temperature", !out.metrics.cpu.cores.is_empty()),
            (
                "acpi",
                out.metrics
                    .acpi
                    .get("temperature")
                    .is_some_and(Value::is_number),
            ),
            ("platform_thermal", !out.metrics.thermal.is_empty()),
        ] {
            if available {
                out.sources.insert(source.into(), Availability::Present);
            } else {
                out.issue(
                    source,
                    Availability::NotExposed,
                    "Temperature is not exposed on this platform",
                );
            }
        }
    }

    if !s.fan_rpm {
        out.issue(
            "fan_rpm",
            Availability::Disabled,
            "FreeBSD fan tachometer reads are disabled",
        );
    } else if let Some(output) = out.observed("fan_rpm", native.command(Tool::Sysctl, FAN_SYSCTLS))
    {
        let fans = parse_fans(&output);
        if fans.is_empty() {
            out.issue(
                "fan_rpm",
                Availability::NotExposed,
                "No FreeBSD fan RPM sensor is exposed",
            );
        } else if fans.len() > 32 {
            out.issue(
                "fan_rpm",
                Availability::CollectorFailed,
                "Fan observation limit reached",
            );
        } else {
            out.metrics.fans = fans;
        }
    }

    crate::resources::collect_context(&mut out, native);

    let mut defaults = BTreeSet::new();
    for (source, args) in [("routing", ROUTES_IPV4), ("routing_ipv6", ROUTES_IPV6)] {
        if let Some(output) = out.observed(source, native.command(Tool::Netstat, args)) {
            defaults.extend(default_route_interfaces(&output));
        }
    }
    out.metrics.resources.default_route_interfaces = defaults.into_iter().collect();

    if let Some(names) = out.observed("ifconfig", native.command(Tool::Ifconfig, &["-l"])) {
        let ports: Vec<_> = names
            .split_ascii_whitespace()
            .collect::<BTreeSet<_>>()
            .into_iter()
            .filter(|name| {
                interface_parts(name).is_some()
                    && (s.interfaces.is_empty() || s.interfaces.iter().any(|n| n == name))
            })
            .collect();
        let mut generic = if ports.is_empty() {
            BTreeMap::new()
        } else {
            crate::providers::link_counters(&mut out, native)
        };
        if ports.len() > crate::providers::DEVICE_LIMIT {
            out.issue(
                "nic",
                Availability::CollectorFailed,
                "Interface observation limit reached",
            );
        }
        let mut parsed = false;
        for name in ports.iter().copied().take(crate::providers::DEVICE_LIMIT) {
            let Some((driver, unit)) = interface_parts(name) else {
                continue;
            };
            let source = format!("ifconfig:{name}");
            let args: &[&str] = if include_identity {
                &["-m", "-v", name]
            } else {
                &[name]
            };
            let Some(output) = out.observed(&source, native.command(Tool::Ifconfig, args)) else {
                continue;
            };
            parsed = true;
            let mut nic = Nic {
                name: name.into(),
                status: "unknown".into(),
                media: None,
                counters: BTreeMap::new(),
                fault_deltas: BTreeMap::new(),
            };
            for (key, value) in output
                .lines()
                .filter_map(|line| line.trim().split_once(':'))
            {
                match key {
                    "status" => nic.status = value.trim().into(),
                    "media" => nic.media = crate::providers::label(value),
                    _ => {}
                }
            }
            let node = format!("dev.{driver}.{unit}.mac_stats");
            let source = format!("nic_counters:{name}");
            if matches!(driver, "ix" | "igc")
                && let Some(counters) =
                    out.observed(&source, native.command(Tool::Sysctl, &["-i", &node]))
            {
                for (key, value) in counters.lines().filter_map(|line| line.split_once(": ")) {
                    if let Some(counter) = key
                        .strip_prefix(&node)
                        .and_then(|suffix| suffix.strip_prefix('.'))
                        && let Ok(value) = value.trim().parse()
                    {
                        let counter = if driver == "igc" && counter == "recv_errs" {
                            "rx_errs"
                        } else {
                            counter
                        };
                        if !FAULTS.contains(&counter) {
                            continue;
                        }
                        nic.counters.entry(counter.into()).or_insert(value);
                    }
                }
                if nic.counters.is_empty() {
                    out.issue(
                        &source,
                        Availability::NotExposed,
                        "Driver fault counters are not exposed",
                    );
                }
            }
            if let Some(mut counters) = generic.remove(name) {
                if !nic.counters.is_empty() {
                    counters.remove("input_errors");
                    counters.remove("output_errors");
                }
                nic.counters.extend(counters);
            }
            out.metrics.nic.push(nic);
            if include_identity {
                let module = sfp(&output, name);
                if module.len() > 1 {
                    out.sfp.push(module);
                }
            }
        }
        if ports.is_empty() {
            out.issue(
                "nic",
                Availability::NotExposed,
                "No selected interface is exposed by a supported driver",
            );
        } else if !parsed {
            out.issue(
                "nic",
                Availability::CollectorFailed,
                "Selected interface readings failed",
            );
        }
        if !out.sfp.is_empty() {
            out.sources.insert("sfp".into(), Availability::Present);
        } else if include_identity && parsed {
            out.issue(
                "sfp",
                Availability::NotExposed,
                "SFP identity is not exposed by ifconfig",
            );
        }
    }

    if let Some(devices) = out.observed("nvme", native.devices()) {
        if devices.is_empty() {
            out.issue(
                "nvme",
                Availability::NotExposed,
                "No NVMe controller is exposed",
            );
            if read_smart_identity {
                out.issue(
                    "smartctl",
                    Availability::NotExposed,
                    "No NVMe controller is exposed",
                );
            }
        }
        if devices.len() > crate::providers::DEVICE_LIMIT {
            out.issue(
                "nvme",
                Availability::CollectorFailed,
                "NVMe observation limit reached",
            );
        }
        for device in devices.into_iter().take(crate::providers::DEVICE_LIMIT) {
            let name = device.trim_start_matches("/dev/");
            let source = format!("nvme:{name}");
            let mut disk = Disk {
                device: device.clone(),
                temperature_c: None,
                critical_warning: None,
                sensors: BTreeMap::new(),
                smart_passed: None,
                health_counters: BTreeMap::new(),
            };
            let mut read = false;
            if let Some(log) = out.observed(
                &source,
                native.command(Tool::Nvme, &["logpage", "-r", "-p", "2", &device]),
            ) {
                read = true;
                parse_nvme(&log, &mut disk);
                if disk.temperature_c.is_none() || disk.critical_warning.is_none() {
                    out.issue(
                        &source,
                        Availability::NotExposed,
                        "NVMe temperature or warning field is missing",
                    );
                }
            }
            if read_smart_identity {
                let source = format!("smartctl:{name}");
                if let Some(text) =
                    out.observed(&source, native.command(Tool::Smart, &["-j", "-i", &device]))
                {
                    match serde_json::from_str::<Value>(&text) {
                        Ok(data) => {
                            let before = out.board.len();
                            for (key, field) in [
                                ("model_name", "Model"),
                                ("firmware_version", "Firmware version"),
                            ] {
                                if let Some(value) = data
                                    .get(key)
                                    .and_then(Value::as_str)
                                    .and_then(crate::providers::label)
                                {
                                    out.board.push(Identity {
                                        section: format!("NVMe {name}"),
                                        field: field.into(),
                                        value,
                                    });
                                }
                            }
                            if out.board.len() == before {
                                out.issue(
                                    &source,
                                    Availability::NotExposed,
                                    "SMART device identity is not exposed",
                                );
                            }
                        }
                        Err(_) => {
                            out.issue(&source, Availability::CollectorFailed, "Invalid SMART JSON")
                        }
                    }
                }
            }
            if read {
                out.metrics.nvme.push(disk);
            }
        }
    }
    let boot_log = (include_identity || s.logs).then(|| native.command(Tool::Dmesg, &["-a"]));
    if include_identity {
        if !s.smartctl {
            out.issue(
                "smartctl",
                Availability::Disabled,
                "SMART reads are disabled",
            );
        }
        crate::identity::collect(&mut out, s, native);
        let environment = crate::providers::platform(&mut out, native);
        crate::identity::collect_efi(&mut out, native);
        let microcode = crate::microcode::collect(
            native,
            out.platform.model.as_deref(),
            environment,
            boot_log.as_ref().and_then(|result| result.as_deref().ok()),
        );
        match serde_json::to_value(microcode) {
            Ok(report) => out.microcode = Some(report),
            Err(error) => out.issue(
                "microcode",
                Availability::CollectorFailed,
                error.to_string(),
            ),
        }
        crate::providers::pci(&mut out, native);
        crate::providers::storage(&mut out, s, native);
        out.device_profile = crate::device_profile::resolve(
            s.device_profile,
            &out.firmware_identity,
            &out.platform,
            &out.metrics.nic,
            &out.pci,
        );
    }
    crate::providers::zfs(&mut out, native);
    if s.logs {
        let system = match native.tail(SYSTEM_LOG) {
            Ok(text) if text.contains('\0') => native.command(Tool::Clog, &[SYSTEM_LOG]),
            result => result,
        };
        for (source, result, limit) in boot_log
            .into_iter()
            .map(|boot| ("dmesg", boot, 2000))
            .chain([
                ("system_log", system, 2000),
                ("beep", native.tail(BEEP_LOG), 200),
            ])
        {
            if let Some(text) = out.observed(source, result) {
                out.events.extend(
                    text.lines()
                        .rev()
                        .filter_map(|line| parse_event(source, line, now))
                        .take(limit),
                );
            }
        }
    } else {
        out.issue("logs", Availability::Disabled, "Log parsing is disabled");
    }
    out.durations_ms
        .insert("collection".into(), started.elapsed().as_millis() as u64);
    out
}

fn find_ascii_case(text: &str, needle: &[u8]) -> Option<usize> {
    text.as_bytes()
        .windows(needle.len())
        .position(|window| window.eq_ignore_ascii_case(needle))
}

fn combined_sfp_fields(line: &str) -> Option<[&str; 4]> {
    let line = line.trim();
    let labels: [&[u8]; 4] = [b"vendor:", b"pn:", b"sn:", b"date:"];
    let vendor = find_ascii_case(line, labels[0])?;
    if vendor != 0 {
        return None;
    }
    let part =
        find_ascii_case(&line[vendor + labels[0].len()..], labels[1])? + vendor + labels[0].len();
    let serial =
        find_ascii_case(&line[part + labels[1].len()..], labels[2])? + part + labels[1].len();
    let date =
        find_ascii_case(&line[serial + labels[2].len()..], labels[3])? + serial + labels[2].len();
    Some([
        line[vendor + labels[0].len()..part].trim(),
        line[part + labels[1].len()..serial].trim(),
        line[serial + labels[2].len()..date].trim(),
        line[date + labels[3].len()..].trim(),
    ])
}

fn sfp_measurement(value: &str, minimum: f64, maximum: f64) -> Option<String> {
    value
        .split_whitespace()
        .next()
        .and_then(|value| value.parse::<f64>().ok())
        .filter(|number| number.is_finite() && *number >= minimum && *number <= maximum)
        .map(|number| format!("{number:.2}"))
}

fn sfp(text: &str, name: &str) -> BTreeMap<String, String> {
    let mut result = BTreeMap::from([("interface".into(), name.into())]);
    for line in text.lines().map(str::trim) {
        if let Some(fields) = combined_sfp_fields(line) {
            for (key, value) in ["vendor", "part_number", "serial_number", "date_code"]
                .into_iter()
                .zip(fields)
            {
                if key == "serial_number" {
                    result.insert(key.into(), "[redacted]".into());
                } else if let Some(value) = crate::providers::label(value) {
                    result.insert(key.into(), value);
                }
            }
        } else if let Some((key, value)) = line.split_once(':') {
            let key = key.trim().to_ascii_lowercase();
            let field = match key.strip_prefix("sfp ").unwrap_or(&key) {
                "vendor" | "vendor name" => "vendor",
                "pn" | "part number" => "part_number",
                "sn" | "serial number" => "serial_number",
                "date" | "date code" => "date_code",
                "plugged" | "capability" => "capability",
                "compliance" => "compliance",
                "connector" => "connector",
                "module temperature" | "temperature" => "temperature_c",
                "module voltage" | "voltage" => "voltage_v",
                "laser rx power" | "receive power" | "rx power" => "receive_power_dbm",
                "laser tx power" | "transmit power" | "tx power" => "transmit_power_dbm",
                "laser bias current" | "transmit bias current" | "tx bias" => "transmit_bias_ma",
                _ => continue,
            };
            if field == "serial_number" {
                result.insert(field.into(), "[redacted]".into());
            } else if let Some((minimum, maximum)) = match field {
                "temperature_c" => Some((-50.0, 200.0)),
                "voltage_v" => Some((0.0, 10.0)),
                "receive_power_dbm" | "transmit_power_dbm" => Some((-100.0, 50.0)),
                "transmit_bias_ma" => Some((0.0, 1000.0)),
                _ => None,
            } {
                if let Some(value) = sfp_measurement(value, minimum, maximum) {
                    result.insert(field.into(), value);
                }
            } else if ![
                b"sn:".as_slice(),
                b"serial:".as_slice(),
                b"serial number:".as_slice(),
            ]
            .iter()
            .any(|label| find_ascii_case(value, label).is_some())
                && let Some(value) = crate::providers::label(value)
            {
                result.insert(field.into(), value);
            }
        }
    }
    result
}

fn parse_nvme(text: &str, disk: &mut Disk) {
    for (key, value) in text.lines().filter_map(|line| line.trim().split_once(':')) {
        let key = key.trim().to_ascii_lowercase();
        let mut words = value.split_whitespace();
        let Some(value) = words.next() else { continue };
        if matches!(key.as_str(), "critical warning" | "critical warning state") {
            let value = value.trim_end_matches(',');
            disk.critical_warning = if let Some(hex) = value
                .strip_prefix("0x")
                .or_else(|| value.strip_prefix("0X"))
            {
                u8::from_str_radix(hex, 16).ok()
            } else {
                value.parse().ok()
            };
        } else if let Some(field) = match key.as_str() {
            "available spare" => Some("available_spare_percent"),
            "available spare threshold" => Some("spare_threshold_percent"),
            "percentage used" => Some("percentage_used"),
            "media errors" | "media and data integrity errors" => Some("media_errors"),
            "unsafe shutdowns" => Some("unsafe_shutdowns"),
            "power on hours" => Some("power_on_hours"),
            "data units read" => Some("data_units_read"),
            "data units written" => Some("data_units_written"),
            _ => None,
        } {
            if let Ok(number) = value.trim_end_matches('%').replace(',', "").parse::<u64>() {
                disk.health_counters.insert(field.into(), number);
            }
        } else if words
            .next()
            .is_some_and(|unit| unit.trim_end_matches(',').eq_ignore_ascii_case("K"))
            && let Ok(kelvin) = value.parse::<u16>()
            && kelvin > 0
        {
            let temp = (f64::from(kelvin) * 100.0 - 27315.0) / 100.0;
            if key == "temperature" {
                disk.temperature_c = Some(temp);
            }
            if let Some(sensor) = key.strip_prefix("temperature sensor ")
                && matches!(sensor, "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8")
            {
                disk.sensors.insert(sensor.into(), temp);
            }
        }
    }
}

fn parse_event(source: &str, line: &str, now: Timestamp) -> Option<Event> {
    let lower = line.to_ascii_lowercase();
    let words: BTreeSet<_> = lower
        .split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
        .collect();
    if words.contains("invoking")
        && words.contains("start")
        && words.contains("script")
        && words.contains("beep")
    {
        return None;
    }
    let kind = if words.contains("ecc")
        && (words.contains("uncorrected") || words.contains("uncorrectable"))
    {
        "ecc_uncorrected"
    } else if words.contains("ecc") && words.contains("corrected") {
        "ecc_corrected"
    } else if words.contains("pcie") && (words.contains("aer") || words.contains("fault")) {
        "pcie_fault"
    } else if words.contains("mca") && (words.contains("error") || words.contains("exception")) {
        "machine_check"
    } else if words.contains("throttling") || words.contains("throttled") {
        "throttling"
    } else if words.contains("nvme") && (words.contains("timeout") || words.contains("reset")) {
        "storage_fault"
    } else if words.contains("zfs") && (words.contains("faulted") || words.contains("degraded")) {
        "zfs_fault"
    } else if words.contains("fan") && words.contains("failed")
        || words.contains("psu") && words.contains("failed")
    {
        "power_or_cooling_fault"
    } else if words.contains("beep") {
        "beep"
    } else if words.contains("thermal") || words.contains("temperature") {
        "thermal"
    } else if words.contains("watchdog") {
        "watchdog"
    } else if words.contains("alarm") {
        "alarm"
    } else if words.contains("link") {
        "link"
    } else {
        return None;
    };
    Some(Event {
        timestamp: timestamp(line, now),
        source: source.into(),
        kind: kind.into(),
        severity: if kind == "ecc_uncorrected" {
            Severity::Error
        } else if !matches!(kind, "beep" | "link") {
            Severity::Warning
        } else {
            Severity::Info
        },
        message: redact_event(line),
    })
}

fn timestamp(line: &str, now: Timestamp) -> Option<Timestamp> {
    timestamp_with_zone(line, now, TimeZone::system)
}

pub(crate) fn timestamp_with_zone(
    line: &str,
    now: Timestamp,
    zone: impl Fn() -> TimeZone,
) -> Option<Timestamp> {
    let line = line.trim_start();
    let parse_iso = |value: &str| {
        value
            .parse::<Timestamp>()
            .or_else(|_| Timestamp::strptime("%Y-%m-%dT%H:%M:%S%.f%z", value))
            .ok()
    };
    for line in [
        line,
        line.split_once(' ')
            .filter(|(p, _)| p.starts_with('<'))
            .map_or("", |(_, tail)| tail),
    ] {
        let tokens: Vec<_> = line.split_whitespace().take(3).collect();
        if let Some(first) = tokens.first() {
            if let Some(value) = parse_iso(first) {
                return Some(value);
            }
            if let Some(time) = tokens.get(1)
                && let Some(value) = parse_iso(&format!("{first}T{time}"))
            {
                return Some(value);
            }
        }
        if tokens.len() != 3 {
            continue;
        }
        let zone = zone();
        let year = zone.to_datetime(now).year();
        for year in [year, year - 1] {
            let Ok(value) =
                DateTime::strptime("%Y %b %d %H:%M:%S", format!("{year} {}", tokens.join(" ")))
            else {
                continue;
            };
            let candidate = zone.to_ambiguous_timestamp(value);
            if matches!(candidate.offset(), AmbiguousOffset::Gap { .. }) {
                return None;
            }
            if let Ok(value) = candidate.earlier()
                && value.duration_since(now) <= SignedDuration::from_hours(24)
            {
                return Some(value);
            }
        }
    }
    None
}

#[cfg(test)]
pub fn summarize(out: &mut Snapshot, s: &Settings, now: Timestamp) {
    summarize_sample(out, s, now, None);
}

fn confirmed_temperature(
    summary: &mut TemperatureHealth,
    previous_temp: Option<f64>,
    previous_health: &TemperatureHealth,
    warn: u32,
    critical: u32,
) {
    let Some(current) = summary.max_c else { return };
    let stable = previous_health.status;
    let fresh = summary.status;
    let limit = |state| {
        if state == Health::Critical {
            f64::from(critical)
        } else {
            f64::from(warn)
        }
    };
    if fresh < stable && stable >= Health::Warning && current >= limit(stable) - 3.0 {
        summary.status = stable;
    } else if fresh >= Health::Warning
        && fresh > stable
        && !previous_temp.is_some_and(|value| value >= limit(fresh))
    {
        summary.status = if stable == Health::Warning {
            stable
        } else {
            Health::Attention
        };
    }
}

pub fn summarize_sample(
    out: &mut Snapshot,
    s: &Settings,
    now: Timestamp,
    prior: Option<(&Metrics, &Summary)>,
) {
    let m = &out.metrics;
    let summary = &mut out.summary;
    summary.cpu = TemperatureHealth::from_values(
        m.cpu.cores.iter().map(|t| t.temperature_c),
        s.cpu_warn,
        s.cpu_critical,
    );
    summary.nvme = TemperatureHealth::from_values(
        m.nvme.iter().filter_map(|d| d.temperature_c),
        s.nvme_warn,
        s.nvme_critical,
    );
    for (label, reading, warn, critical, defaults) in [
        (
            "CPU",
            &mut summary.cpu,
            s.cpu_warn,
            s.cpu_critical,
            (80, 95),
        ),
        (
            "NVMe",
            &mut summary.nvme,
            s.nvme_warn,
            s.nvme_critical,
            (70, 85),
        ),
    ] {
        if reading.max_c.is_some() {
            reading.threshold_source = Some(
                if (warn, critical) == defaults {
                    "device_class_default"
                } else {
                    "administrator"
                }
                .into(),
            );
        }
        let unknown = TemperatureHealth::default();
        let (previous_temp, old_state) = prior.map_or((None, &unknown), |(metrics, old)| {
            if label == "CPU" {
                (
                    metrics
                        .cpu
                        .cores
                        .iter()
                        .map(|reading| reading.temperature_c)
                        .reduce(f64::max),
                    &old.cpu,
                )
            } else {
                (
                    metrics
                        .nvme
                        .iter()
                        .filter_map(|disk| disk.temperature_c)
                        .reduce(f64::max),
                    &old.nvme,
                )
            }
        });
        if old_state.threshold_source.as_deref() != Some("device_reported") {
            confirmed_temperature(reading, previous_temp, old_state, warn, critical);
        }
        if let Some(max) = reading.max_c
            && reading.status >= Health::Attention
        {
            let detail = match reading.status {
                Health::Critical => "critical threshold is active",
                Health::Warning => "warning threshold is active",
                _ => "awaiting a second comparable sample",
            };
            summary.findings.push(format!("{label} temperature {max:.1} C: {detail} (warning {warn} C, critical {critical} C)."));
        }
    }
    if let Some(limit) = m
        .cpu
        .temperature_limits_c
        .values()
        .copied()
        .filter(|value| value.is_finite())
        .reduce(f64::min)
    {
        let at_limit = m
            .cpu
            .temperature_headroom_c
            .values()
            .any(|value| value.is_finite() && *value <= 0.0)
            || summary
                .cpu
                .max_c
                .is_some_and(|temperature| temperature >= limit);
        if at_limit {
            summary.cpu.status = Health::Critical;
            summary.cpu.threshold_source = Some("device_reported".into());
            summary.findings.push(format!(
                "CPU temperature reached the FreeBSD-reported Tjmax limit of {limit:.1} C."
            ));
        }
    }
    for disk in &m.nvme {
        if disk.critical_warning.is_some_and(|warning| warning != 0) {
            summary.nvme.status = Health::Critical;
            summary.nvme.threshold_source = Some("device_reported".into());
            summary
                .findings
                .push(format!("{} reports an NVMe critical warning.", disk.device));
        }
        if let Some(spare) = disk.health_counters.get("available_spare_percent")
            && let Some(limit) = disk.health_counters.get("spare_threshold_percent")
            && spare < limit
        {
            summary.nvme.status = Health::Critical;
            summary.nvme.threshold_source = Some("device_reported".into());
            summary.findings.push(format!(
                "{} reports {spare}% spare capacity, below the device limit of {limit}%.",
                disk.device
            ));
        }
        if let Some((previous, _)) = prior
            && let Some(old) = previous.nvme.iter().find(|old| old.device == disk.device)
            && let Some(delta) = disk
                .health_counters
                .get("media_errors")
                .zip(old.health_counters.get("media_errors"))
                .and_then(|(current, old)| current.checked_sub(*old))
                .filter(|delta| *delta > 0)
        {
            summary.nvme.status = summary.nvme.status.max(Health::Warning);
            summary.findings.push(format!(
                "{} reported {delta} new NVMe media errors in the latest sample interval.",
                disk.device
            ));
        }
        if disk.smart_passed == Some(false) {
            summary.nvme.status = Health::Critical;
            summary.findings.push(format!(
                "{} reports a failed SMART health check.",
                disk.device
            ));
        }
    }
    if summary.nvme.status == Health::Ok
        && m.nvme
            .iter()
            .any(|d| d.critical_warning.is_none() && d.smart_passed.is_none())
    {
        summary.nvme.status = Health::Unknown;
    }
    if let Some(current) = m.acpi.get("temperature").and_then(Value::as_f64) {
        let reached = |field| {
            m.acpi
                .get(field)
                .and_then(Value::as_f64)
                .is_some_and(|trip| trip > 0.0 && current >= trip)
        };
        summary.acpi.status = if reached("_CRT") {
            Health::Critical
        } else if reached("_HOT") || reached("_PSV") {
            Health::Warning
        } else if ["_CRT", "_HOT", "_PSV"].iter().any(|key| {
            m.acpi
                .get(*key)
                .and_then(Value::as_f64)
                .is_some_and(|trip| trip > 0.0)
        }) {
            Health::Ok
        } else {
            Health::Unknown
        };
        if summary.acpi.status >= Health::Warning {
            summary
                .findings
                .push("ACPI temperature reached a thermal trip point.".into());
        }
    }
    for port in &m.nic {
        let is_fault_counter =
            |key: &str| FAULTS.contains(&key) || matches!(key, "input_errors" | "output_errors");
        if port.status == "no carrier" && s.interfaces.contains(&port.name) {
            summary.nic.status = Health::Warning;
            summary.findings.push(format!(
                "{} is selected for monitoring and has no carrier.",
                port.name
            ));
        }
        for (key, delta) in &port.fault_deltas {
            if !is_fault_counter(key) {
                continue;
            }
            if *delta == 0 {
                summary.nic.status = summary.nic.status.max(Health::Ok);
                continue;
            }
            summary.nic.status = summary.nic.status.max(Health::Warning);
            let rate = if key == "crc_errs" {
                port.fault_deltas
                    .get("input_frames")
                    .filter(|&&frames| frames > 0)
                    .map_or_else(String::new, |frames| {
                        format!(
                            " ({:.0} per million received frames)",
                            *delta as f64 * 1_000_000.0 / *frames as f64
                        )
                    })
            } else {
                String::new()
            };
            summary.findings.push(format!(
                "{}: {key} increased by {delta}{rate} in the latest sample interval.",
                port.name
            ));
        }
        let has_current_fault = port
            .fault_deltas
            .iter()
            .any(|(key, delta)| is_fault_counter(key) && *delta > 0);
        let confirming_recovery = !has_current_fault
            && prior
                .and_then(|(metrics, _)| metrics.nic.iter().find(|old| old.name == port.name))
                .is_some_and(|previous| {
                    previous.fault_deltas.iter().any(|(key, delta)| {
                        *delta > 0
                            && is_fault_counter(key)
                            && port.fault_deltas.get(key) == Some(&0)
                    })
                });
        if confirming_recovery {
            summary.nic.status = summary.nic.status.max(Health::Warning);
            summary.findings.push(format!(
                "{}: no new comparable fault counters were observed after the previous interval; awaiting a second clean sample.",
                port.name
            ));
        }
    }
    for drive in &out.drives {
        summary.storage.status = summary.storage.status.max(drive.health);
        if drive.health >= Health::Attention {
            let reason = match drive.health {
                Health::Critical => "SMART reports a failing health status",
                Health::Warning => "SMART reports pending or uncorrectable sectors",
                _ => "SMART reports reallocated sectors",
            };
            summary.findings.push(format!("{}: {reason}.", drive.name));
        }
    }
    for pool in &out.pools {
        summary.storage.status = summary.storage.status.max(pool.health);
        if pool.health >= Health::Warning {
            summary.findings.push(format!(
                "ZFS pool {} reports {} state ({} data errors).",
                pool.name,
                pool.state,
                pool.data_errors
                    .map_or_else(|| "unknown number of".into(), |n| n.to_string())
            ));
        }
    }
    if !m.fans.is_empty() {
        let active = m.fans.iter().filter(|fan| fan.rpm > 0).count();
        let inactive = m.fans.len() - active;
        summary.fan.status = if inactive == 0 {
            Health::Ok
        } else if active > 0 {
            Health::Attention
        } else if summary.cpu.status >= Health::Warning {
            Health::Warning
        } else {
            Health::Unknown
        };
        if inactive > 0 {
            summary.findings.push(format!(
                "{inactive} fan tachometer{} reported 0 RPM. The fan can be stopped at idle, disconnected, or stalled; verify the physical fan and temperature trend.",
                if inactive == 1 { "" } else { "s" }
            ));
        }
        if active > 0 {
            summary.findings.push(format!(
                "{active} FreeBSD fan tachometer{} reported active RPM.",
                if active == 1 { "" } else { "s" }
            ));
        }
    }
    if s.logs {
        for (kind, state) in [
            ("ecc_corrected", Health::Attention),
            ("ecc_uncorrected", Health::Critical),
        ] {
            let events = out
                .events
                .iter()
                .filter(|event| {
                    event.kind == kind
                        && event.timestamp.is_some_and(|stamp| {
                            stamp <= now
                                && now.duration_since(stamp) <= SignedDuration::from_hours(1)
                        })
                })
                .filter_map(|event| event.timestamp)
                .collect::<BTreeSet<_>>()
                .len();
            if events > 0 {
                out.sources.insert("ecc".into(), Availability::Present);
                summary.memory.status = summary.memory.status.max(state);
                summary.findings.push(format!(
                    "{events} {} ECC event(s) were logged in the last hour.",
                    if kind == "ecc_uncorrected" {
                        "uncorrected"
                    } else {
                        "corrected"
                    }
                ));
            }
        }
        let count = out
            .events
            .iter()
            .filter_map(|event| {
                let stamp = event.timestamp.filter(|t| {
                    *t <= now && now.duration_since(*t) <= SignedDuration::from_hours(1)
                })?;
                let redacted = redact_event(&event.message);
                let words = redacted.strip_prefix("Redacted event: ")?;
                (event.kind == "link"
                    && words
                        .split(", ")
                        .any(|word| matches!(word, "up" | "down" | "flap")))
                .then_some((stamp, redacted))
            })
            .collect::<BTreeSet<_>>()
            .len();
        summary.link_events_last_hour = Some(count);
        let state = threshold(count as f64, s.flap_warn, s.flap_critical);
        if state >= Health::Warning {
            summary.nic.status = summary.nic.status.max(state);
            summary.findings.push(format!(
                "{count} link state changes were logged in the last hour."
            ));
        }
    }
    summary.status = [
        summary.cpu.status,
        summary.acpi.status,
        summary.nvme.status,
        summary.nic.status,
        summary.storage.status,
        summary.fan.status,
        summary.memory.status,
    ]
    .into_iter()
    .max()
    .unwrap_or_default();
}
