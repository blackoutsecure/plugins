use std::{
    collections::BTreeMap,
    fs::File,
    io::{self, Read},
    path::Path,
};

use thiserror::Error;

#[derive(Debug, Error)]
pub enum ConfigError {
    #[error("could not read generated settings")]
    Io(#[from] io::Error),
    #[error("invalid setting: {0}")]
    Invalid(&'static str),
}

#[derive(Debug)]
pub struct Settings {
    pub enabled: bool,
    pub device_profile: DeviceProfileSelection,
    pub interval: u32,
    pub retention: u32,
    pub interfaces: Vec<String>,
    pub cpu_warn: u32,
    pub cpu_critical: u32,
    pub nvme_warn: u32,
    pub nvme_critical: u32,
    pub flap_warn: u32,
    pub flap_critical: u32,
    pub smartctl: bool,
    pub smart_ata: bool,
    pub dmidecode: bool,
    pub fan_rpm: bool,
    pub logs: bool,
    pub syslog_nvme: bool,
    pub max_csv: u32,
    pub max_json: u32,
    pub share_metrics: bool,
    pub dashboard_feed: bool,
    pub local_feed: bool,
    pub rrd_feed: bool,
    pub firmware_catalog: FirmwareCatalog,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FirmwareCatalog {
    Auto,
    Protectli,
    Dec4200,
    Dec800,
    Dec700,
    Dec600,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum DeviceProfileSelection {
    #[default]
    Auto,
    CwwkAdlnSfpN100,
    CwwkNSeries6Port,
}

impl DeviceProfileSelection {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::CwwkAdlnSfpN100 => "cwwk_adln_sfp_n100",
            Self::CwwkNSeries6Port => "cwwk_nseries_6port",
        }
    }
}

pub fn interface_parts(name: &str) -> Option<(&str, &str)> {
    [
        "ix", "igc", "igb", "em", "ixl", "ice", "re", "bge", "ena", "vtnet", "vmx", "xn", "hn",
    ]
    .into_iter()
    .find_map(|driver| {
        let unit = name.strip_prefix(driver)?;
        (!unit.is_empty() && unit.len() <= 10 && unit.bytes().all(|c| c.is_ascii_digit()))
            .then_some((driver, unit))
    })
}

impl Settings {
    pub fn load(path: &Path) -> Result<Self, ConfigError> {
        if path
            .symlink_metadata()
            .is_ok_and(|metadata| !metadata.is_file())
        {
            return Err(ConfigError::Invalid("settings path"));
        }
        match File::open(path) {
            Ok(file) => {
                let mut text = String::new();
                file.take(8193).read_to_string(&mut text)?;
                Self::parse(&text)
            }
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                Self::parse("[general]\nenabled=0")
            }
            Err(error) => Err(error.into()),
        }
    }

    pub fn parse(text: &str) -> Result<Self, ConfigError> {
        if text.len() > 8192 {
            return Err(ConfigError::Invalid("file size"));
        }
        const KEYS: &[&str] = &[
            "enabled",
            "device_profile",
            "interval",
            "retention",
            "interfaces",
            "cpu_warn",
            "cpu_critical",
            "nvme_warn",
            "nvme_critical",
            "flap_warn",
            "flap_critical",
            "smartctl",
            "smart_ata",
            "dmidecode",
            "fan_rpm",
            "logs",
            "syslog_nvme",
            "max_csv",
            "max_json",
            "share_metrics",
            "dashboard_feed",
            "local_feed",
            "rrd_feed",
            "firmware_online",
            "firmware_catalog",
        ];
        let mut values = BTreeMap::new();
        let mut general = false;
        for line in text
            .lines()
            .map(str::trim)
            .filter(|line| !line.is_empty() && !line.starts_with(['#', ';']))
        {
            if line == "[general]" && !general {
                general = true;
                continue;
            }
            let (key, value) = line.split_once('=').ok_or(ConfigError::Invalid("format"))?;
            let key = key.trim();
            if !general || !KEYS.contains(&key) || values.insert(key, value.trim()).is_some() {
                return Err(ConfigError::Invalid("section or duplicate key"));
            }
        }
        let flag = |key, default| match values.get(key).copied() {
            Some("1") => Ok(true),
            Some("0") => Ok(false),
            None => Ok(default),
            _ => Err(ConfigError::Invalid(key)),
        };
        // Accept the retired setting in previously generated configurations.
        flag("firmware_online", false)?;
        let number = |key, default, min, max| match values.get(key) {
            Some(value) => value
                .parse::<u32>()
                .ok()
                .filter(|n| (min..=max).contains(n))
                .ok_or(ConfigError::Invalid(key)),
            None => Ok(default),
        };
        let interfaces: Vec<_> = values
            .get("interfaces")
            .into_iter()
            .flat_map(|value| {
                value
                    .split(',')
                    .map(str::trim)
                    .filter(|name| !name.is_empty())
                    .map(str::to_owned)
            })
            .collect();
        if interfaces.len() > 128
            || interfaces
                .iter()
                .any(|name| interface_parts(name).is_none())
        {
            return Err(ConfigError::Invalid("interfaces"));
        }
        let settings = Self {
            enabled: flag("enabled", true)?,
            device_profile: match values.get("device_profile").copied() {
                None | Some("auto") => DeviceProfileSelection::Auto,
                Some("cwwk_adln_sfp_n100") => DeviceProfileSelection::CwwkAdlnSfpN100,
                Some("cwwk_nseries_6port") => DeviceProfileSelection::CwwkNSeries6Port,
                _ => return Err(ConfigError::Invalid("device_profile")),
            },
            interval: number("interval", 60, 15, 3600)?,
            retention: number("retention", 7, 1, 365)?,
            interfaces,
            cpu_warn: number("cpu_warn", 80, 0, 150)?,
            cpu_critical: number("cpu_critical", 95, 0, 150)?,
            nvme_warn: number("nvme_warn", 70, 0, 150)?,
            nvme_critical: number("nvme_critical", 85, 0, 150)?,
            flap_warn: number("flap_warn", 3, 1, 10000)?,
            flap_critical: number("flap_critical", 6, 1, 10000)?,
            smartctl: flag("smartctl", false)?,
            smart_ata: flag("smart_ata", false)?,
            dmidecode: flag("dmidecode", false)?,
            fan_rpm: flag("fan_rpm", true)?,
            logs: flag("logs", true)?,
            syslog_nvme: flag("syslog_nvme", true)?,
            max_csv: number("max_csv", 5000, 1, 100000)?,
            max_json: number("max_json", 10000, 1, 100000)?,
            share_metrics: flag("share_metrics", true)?,
            dashboard_feed: flag("dashboard_feed", true)?,
            local_feed: flag("local_feed", false)?,
            rrd_feed: flag("rrd_feed", true)?,
            firmware_catalog: match values.get("firmware_catalog").copied() {
                None | Some("auto") => FirmwareCatalog::Auto,
                Some("protectli") => FirmwareCatalog::Protectli,
                Some("dec4200") => FirmwareCatalog::Dec4200,
                Some("dec800") => FirmwareCatalog::Dec800,
                Some("dec700") => FirmwareCatalog::Dec700,
                Some("dec600") => FirmwareCatalog::Dec600,
                _ => return Err(ConfigError::Invalid("firmware_catalog")),
            },
        };
        if settings.cpu_warn >= settings.cpu_critical
            || settings.nvme_warn >= settings.nvme_critical
            || settings.flap_warn >= settings.flap_critical
        {
            return Err(ConfigError::Invalid(
                "warning threshold must be lower than critical",
            ));
        }
        Ok(settings)
    }
}
