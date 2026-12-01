use std::collections::{BTreeMap, BTreeSet};

use jiff::Timestamp;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Health {
    #[default]
    Unknown,
    Ok,
    Attention,
    Warning,
    Critical,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Availability {
    Present,
    Disabled,
    NotExposed,
    Unavailable,
    CommandNotInstalled,
    PermissionDenied,
    CollectorFailed,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    Info,
    Warning,
    Error,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SourceError {
    pub source: String,
    pub code: Availability,
    pub message: String,
    pub severity: Severity,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Temperature {
    pub name: String,
    pub temperature_c: f64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Fan {
    pub name: String,
    pub rpm: u64,
    pub activity: String,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Cpu {
    pub cores: Vec<Temperature>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub frequencies_mhz: BTreeMap<String, u32>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub temperature_limits_c: BTreeMap<String, f64>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub temperature_headroom_c: BTreeMap<String, f64>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Disk {
    pub device: String,
    pub temperature_c: Option<f64>,
    pub critical_warning: Option<u8>,
    #[serde(default)]
    pub sensors: BTreeMap<String, f64>,
    #[serde(default)]
    pub smart_passed: Option<bool>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub health_counters: BTreeMap<String, u64>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Nic {
    pub name: String,
    pub status: String,
    pub media: Option<String>,
    pub counters: BTreeMap<String, u64>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub fault_deltas: BTreeMap<String, u64>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Resources {
    pub boot_epoch: Option<i64>,
    pub logical_cpus: Option<u32>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub default_route_interfaces: Vec<String>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct Metrics {
    pub cpu: Cpu,
    pub acpi: BTreeMap<String, Value>,
    #[serde(default)]
    pub thermal: Vec<Temperature>,
    #[serde(default)]
    pub fans: Vec<Fan>,
    pub nvme: Vec<Disk>,
    pub nic: Vec<Nic>,
    #[serde(default)]
    pub resources: Resources,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct Sample {
    pub timestamp: Timestamp,
    #[serde(flatten)]
    pub metrics: Metrics,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Identity {
    pub section: String,
    pub field: String,
    pub value: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Event {
    pub timestamp: Option<Timestamp>,
    pub source: String,
    pub kind: String,
    pub severity: Severity,
    pub message: String,
}

#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Summary {
    pub status: Health,
    pub cpu: TemperatureHealth,
    pub nvme: TemperatureHealth,
    pub acpi: SourceHealth,
    pub nic: SourceHealth,
    pub storage: SourceHealth,
    pub fan: SourceHealth,
    pub memory: SourceHealth,
    pub findings: Vec<String>,
    pub link_events_last_hour: Option<usize>,
}

#[derive(Debug, Default, Deserialize, Serialize)]
pub struct SourceHealth {
    pub status: Health,
}

#[derive(Debug, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct TemperatureHealth {
    pub status: Health,
    pub min_c: Option<f64>,
    pub avg_c: Option<f64>,
    pub max_c: Option<f64>,
    pub threshold_source: Option<String>,
}

impl TemperatureHealth {
    pub fn from_values(values: impl IntoIterator<Item = f64>, warn: u32, critical: u32) -> Self {
        let mut result = Self::default();
        let mut sum = 0.0;
        let mut count = 0_u32;
        for value in values.into_iter().filter(|v| v.is_finite()) {
            result.min_c = Some(result.min_c.map_or(value, |m| m.min(value)));
            result.max_c = Some(result.max_c.map_or(value, |m| m.max(value)));
            sum += value;
            count += 1;
        }
        if let Some(max) = result.max_c {
            result.avg_c = Some(sum / f64::from(count));
            result.status = threshold(max, warn, critical);
        }
        result
    }
}

pub fn threshold(value: f64, warn: u32, critical: u32) -> Health {
    if value >= f64::from(critical) {
        Health::Critical
    } else if value >= f64::from(warn) {
        Health::Warning
    } else {
        Health::Ok
    }
}

pub fn redact_event(text: &str) -> String {
    const WORDS: &[&str] = &[
        "link",
        "up",
        "down",
        "flap",
        "thermal",
        "temperature",
        "watchdog",
        "alarm",
        "beep",
        "throttling",
        "throttled",
        "corrected",
        "uncorrected",
        "uncorrectable",
        "ecc",
        "mca",
        "aer",
        "pcie",
        "nvme",
        "io",
        "timeout",
        "reset",
        "zfs",
        "degraded",
        "faulted",
        "fan",
        "psu",
        "failed",
        "driver",
        "detached",
        "inventory",
        "changed",
    ];
    let mut seen = BTreeSet::new();
    let keywords = text
        .split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
        .map(str::to_ascii_lowercase)
        .filter(|word| WORDS.contains(&word.as_str()) && seen.insert(word.clone()))
        .collect::<Vec<_>>();
    if keywords.is_empty() {
        "Redacted event: event".into()
    } else {
        format!("Redacted event: {}", keywords.join(", "))
    }
}

pub fn counter_deltas(current: &mut Metrics, previous: &Metrics) {
    if let (Some(now), Some(before)) = (current.resources.boot_epoch, previous.resources.boot_epoch)
        && now != before
    {
        return;
    }
    for nic in &mut current.nic {
        if let Some(old) = previous.nic.iter().find(|old| old.name == nic.name) {
            nic.fault_deltas = nic
                .counters
                .iter()
                .filter_map(|(key, value)| {
                    value
                        .checked_sub(*old.counters.get(key)?)
                        .map(|delta| (key.clone(), delta))
                })
                .collect();
        }
    }
}
