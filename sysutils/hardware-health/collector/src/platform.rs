use std::{
    fs::{self, File},
    io::{self, Read, Seek, SeekFrom},
    path::Path,
    process::{Child, Command, Stdio},
    sync::mpsc::{self, RecvTimeoutError},
    thread,
    time::{Duration, Instant},
};

use crate::config::interface_parts;
use serde::Serialize;
use thiserror::Error;

const OUTPUT_LIMIT: usize = 8 * 1024 * 1024;
const TAIL_LIMIT: u64 = 1024 * 1024;
pub const THERMAL_NODES: &[&str] = &[
    "-i",
    "dev.cpu",
    "hw.acpi.thermal.tz0",
    "dev.amdtemp",
    "dev.pchtherm",
    "hw.temperature",
];
pub const SYSTEM_LOG: &str = "/var/log/system/latest.log";
pub const BEEP_LOG: &str = "/var/log/beep-correlation.log";
pub const NVME_FAULT: &str = "severity=critical collector=nvme code=critical_warning_set";
pub const NVME_RECOVERY: &str = "severity=notice collector=nvme code=critical_warning_cleared";
pub const SYSTEM_IDENTITY: &[&str] = &["-i", "hw.model", "kern.vm_guest", "security.jail.jailed"];
pub const FAN_SYSCTLS: &[&str] = &[
    "-i",
    "dev.ncthwm.0",
    "dev.ncthwm.1",
    "dev.ncthwm.2",
    "dev.ncthwm.3",
];
pub const HARDWARE_CONTEXT: &[&str] = &["-i", "kern.boottime", "hw.ncpu"];
pub const INVENTORY_NODES: &[&str] = &[
    "-i",
    "hw.model",
    "hw.machine",
    "hw.machine_arch",
    "hw.physmem",
    "kern.ostype",
    "kern.osrelease",
    "kern.vm_guest",
    "security.jail.jailed",
    "hw.hv_vendor",
    "machdep.bootmethod",
];
pub const NETWORK_STATS: &[&str] = &["--libxo", "json", "-ibdnW"];
pub const ROUTES_IPV4: &[&str] = &["-rn", "-f", "inet"];
pub const ROUTES_IPV6: &[&str] = &["-rn", "-f", "inet6"];
pub const ZFS_STATUS: &[&str] = &["status", "-j", "--json-int"];
pub const SMART_ATA: &[&str] = &["-j", "-d", "ata", "-n", "standby,0", "-H", "-A", "-i"];
pub const SYSLOG_IDENT: &str = "hardware-health";
// SMBIOS types: BIOS, system, baseboard, chassis, processor.
pub const DMI_ARGS: &[&str] = &["-t", "0,1,2,3,4"];

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, serde::Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Environment {
    Physical,
    Virtual,
    Container,
    #[default]
    Unknown,
}

impl Environment {
    pub fn from_sysctl(output: &str) -> Self {
        let value = |key| {
            output.lines().find_map(|line| {
                let (name, value) = line.split_once(':')?;
                (name.trim() == key).then(|| value.trim())
            })
        };
        if value("security.jail.jailed") == Some("1") {
            return Self::Container;
        }
        match value("kern.vm_guest") {
            Some(value) if value.eq_ignore_ascii_case("none") => Self::Physical,
            Some(value)
                if [
                    "generic",
                    "xen",
                    "hv",
                    "vmware",
                    "kvm",
                    "bhyve",
                    "vbox",
                    "parallels",
                    "nvmm",
                ]
                .iter()
                .any(|guest| value.eq_ignore_ascii_case(guest)) =>
            {
                Self::Virtual
            }
            _ => Self::Unknown,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Tool {
    Kenv,
    Efivar,
    FirmwareCatalog,
    Pkg,
    X86info,
    Sysctl,
    Ifconfig,
    Nvme,
    Dmi,
    Smart,
    Dmesg,
    Clog,
    Logger,
    Geom,
    Zpool,
    Netstat,
    OPNsenseVersion,
    Pciconf,
}

impl Tool {
    pub fn allows(self, args: &[&str]) -> bool {
        let nvme_device = |path: &str| path.strip_prefix("/dev/nvme").is_some_and(valid_unit);
        match (self, args) {
            (Self::Kenv, ["-q", "-N"]) => true,
            (Self::Kenv, ["-q", key]) => crate::identity::NATIVE_FIELDS
                .iter()
                .any(|(name, _, _)| name == key),
            (Self::Efivar, ["-p", "-A", "-N", "-n", key]) => crate::identity::EFI_VARIABLES
                .iter()
                .any(|(_, name, _)| name == key),
            (Self::FirmwareCatalog, args) => {
                args == crate::firmware::CATALOG_ARGS || args == crate::firmware::DECISO_ARGS
            }
            (Self::Sysctl, args)
                if [
                    THERMAL_NODES,
                    SYSTEM_IDENTITY,
                    HARDWARE_CONTEXT,
                    INVENTORY_NODES,
                    FAN_SYSCTLS,
                ]
                .contains(&args) =>
            {
                true
            }
            (Self::Dmi, args) if args == DMI_ARGS => true,
            (Self::Geom, ["disk", "list"]) | (Self::OPNsenseVersion, ["-v"]) => true,
            (Self::Pciconf, ["-lv"]) => true,
            (Self::Zpool, args) => args == ZFS_STATUS,
            (Self::Netstat, args) => [NETWORK_STATS, ROUTES_IPV4, ROUTES_IPV6].contains(&args),
            (Self::Pkg, ["query", "-a", "%n\t%v"]) => true,
            (Self::X86info, ["-a"]) => true,
            (Self::Sysctl, ["-i", node]) => node
                .strip_prefix("dev.")
                .and_then(|n| n.strip_suffix(".mac_stats"))
                .and_then(|n| n.split_once('.'))
                .is_some_and(|(driver, unit)| matches!(driver, "ix" | "igc") && valid_unit(unit)),
            (Self::Ifconfig, ["-l"]) => true,
            (Self::Ifconfig, [name] | ["-m", "-v", name]) => interface_parts(name).is_some(),
            (Self::Nvme, ["logpage", "-r", "-p", "2", device])
            | (Self::Smart, ["-j", "-i", device]) => nvme_device(device),
            (Self::Smart, [fixed @ .., device]) if fixed == SMART_ATA => {
                device.strip_prefix("/dev/ada").is_some_and(valid_unit)
            }
            (Self::Dmesg, ["-a"]) | (Self::Clog, [SYSTEM_LOG]) => true,
            (Self::Logger, ["-p", priority, "-t", SYSLOG_IDENT, "--", message]) => message
                .split_once(" device=")
                .is_some_and(|(state, device)| {
                    nvme_device(device)
                        && matches!(
                            (*priority, state),
                            ("daemon.err", NVME_FAULT) | ("daemon.notice", NVME_RECOVERY)
                        )
                }),
            _ => false,
        }
    }

    fn paths(self) -> &'static [&'static str] {
        match self {
            Self::Kenv => &["/bin/kenv"],
            Self::Efivar => &["/usr/sbin/efivar"],
            Self::FirmwareCatalog => &["/usr/local/bin/curl", "/usr/bin/curl"],
            Self::Pkg => &["/usr/sbin/pkg"],
            Self::X86info => &["/usr/local/bin/x86info", "/usr/local/sbin/x86info"],
            Self::Sysctl => &["/sbin/sysctl", "/usr/sbin/sysctl"],
            Self::Ifconfig => &["/sbin/ifconfig"],
            Self::Nvme => &["/sbin/nvmecontrol", "/usr/sbin/nvmecontrol"],
            Self::Dmi => &["/usr/local/sbin/dmidecode"],
            Self::Smart => &["/usr/local/sbin/smartctl"],
            Self::Dmesg => &["/sbin/dmesg"],
            Self::Clog => &[
                "/usr/local/sbin/clog",
                "/usr/local/bin/clog",
                "/usr/sbin/clog",
            ],
            Self::Logger => &["/usr/bin/logger"],
            Self::Geom => &["/sbin/geom"],
            Self::Zpool => &["/sbin/zpool"],
            Self::Netstat => &["/usr/bin/netstat"],
            Self::OPNsenseVersion => &["/usr/local/sbin/opnsense-version"],
            Self::Pciconf => &["/usr/sbin/pciconf"],
        }
    }
}

#[derive(Debug, Error)]
pub enum ReadError {
    #[error("command not installed")]
    MissingCommand,
    #[error("source is not exposed")]
    NotExposed,
    #[error("command exceeded its collection deadline")]
    Timeout,
    #[error("command returned an unsuccessful status")]
    Exit,
    #[error("command output exceeded the limit")]
    OutputLimit,
    #[error("command returned unrecognized telemetry")]
    InvalidOutput,
    #[error("permission denied by the local provider")]
    PermissionDenied,
    #[error("device is asleep or not ready; no wake-up attempted")]
    Unavailable,
    #[error("request is not an allowed read-only operation")]
    Disallowed,
    #[error("could not read source")]
    Io(#[from] io::Error),
}

pub trait Sources {
    fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError>;
    fn devices(&self) -> Result<Vec<String>, ReadError>;
    fn tail(&self, path: &str) -> Result<String, ReadError>;
}

pub struct FreeBsd {
    deadline: Instant,
}

impl FreeBsd {
    pub fn new() -> Self {
        Self {
            deadline: Instant::now() + Duration::from_secs(55),
        }
    }
}

fn reap_after_abort(mut child: Child) {
    if let Err(error) = child.kill()
        && error.kind() != io::ErrorKind::InvalidInput
    {
        tracing::warn!("could not terminate a telemetry read");
    }
    // A blocked kernel operation must not hold the collector past its deadline.
    if thread::Builder::new()
        .spawn(move || {
            if child.wait().is_err() {
                tracing::warn!("could not reap a telemetry process");
            }
        })
        .is_err()
    {
        tracing::warn!("could not start telemetry process reaper");
    }
}

fn read_command(
    mut command: Command,
    deadline: Instant,
    limit: usize,
    accept_health_status: bool,
) -> Result<String, ReadError> {
    let mut child = command
        .env_clear()
        .env("LC_ALL", "C")
        .env(
            "PATH",
            "/sbin:/bin:/usr/sbin:/usr/bin:/usr/local/sbin:/usr/local/bin",
        )
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|error| {
            if error.kind() == io::ErrorKind::PermissionDenied {
                ReadError::PermissionDenied
            } else {
                error.into()
            }
        })?;
    let Some(pipe) = child.stdout.take() else {
        reap_after_abort(child);
        return Err(io::Error::other("stdout pipe not available").into());
    };
    let (sender, reader) = mpsc::sync_channel(1);
    if let Err(error) = thread::Builder::new().spawn(move || {
        let mut bytes = Vec::new();
        let result = pipe
            .take((limit + 1) as u64)
            .read_to_end(&mut bytes)
            .map(|_| bytes);
        let _ = sender.send(result);
    }) {
        reap_after_abort(child);
        return Err(error.into());
    }
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => {
                thread::sleep(
                    Duration::from_millis(10)
                        .min(deadline.saturating_duration_since(Instant::now())),
                );
            }
            result => {
                reap_after_abort(child);
                return Err(result.err().map_or(ReadError::Timeout, ReadError::Io));
            }
        }
    };
    let bytes = reader
        .recv_timeout(deadline.saturating_duration_since(Instant::now()))
        .map_err(|error| match error {
            RecvTimeoutError::Timeout => ReadError::Timeout,
            RecvTimeoutError::Disconnected => io::Error::other("stdout reader terminated").into(),
        })??;
    if bytes.len() > limit {
        return Err(ReadError::OutputLimit);
    }
    if !status.success() && !(accept_health_status && status.code().is_some()) {
        return Err(ReadError::Exit);
    }
    String::from_utf8(bytes).map_err(|_| ReadError::InvalidOutput)
}

impl Sources for FreeBsd {
    fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
        if !tool.allows(args) {
            return Err(ReadError::Disallowed);
        }
        let deadline = self.deadline.min(Instant::now() + Duration::from_secs(10));
        if Instant::now() >= deadline {
            return Err(ReadError::Timeout);
        }
        let executable = tool
            .paths()
            .iter()
            .find(|p| Path::new(p).is_file())
            .ok_or(ReadError::MissingCommand)?;
        let mut command = Command::new(executable);
        command.args(args);
        read_command(
            command,
            deadline,
            OUTPUT_LIMIT,
            tool == Tool::Smart && args.starts_with(SMART_ATA),
        )
    }

    fn devices(&self) -> Result<Vec<String>, ReadError> {
        let mut devices = Vec::new();
        for entry in fs::read_dir("/dev")? {
            let entry = entry?;
            if let Some(name) = entry.file_name().to_str()
                && let Some(unit) = name.strip_prefix("nvme")
                && valid_unit(unit)
            {
                devices.push(format!("/dev/{name}"));
            }
        }
        devices.sort_unstable();
        Ok(devices)
    }

    fn tail(&self, path: &str) -> Result<String, ReadError> {
        if !matches!(path, SYSTEM_LOG | BEEP_LOG) {
            return Err(ReadError::Disallowed);
        }
        let metadata = fs::metadata(path).map_err(|error| {
            if error.kind() == io::ErrorKind::NotFound {
                ReadError::NotExposed
            } else {
                error.into()
            }
        })?;
        if !metadata.is_file() {
            return Err(io::Error::other("expected regular log file").into());
        }
        let mut file = File::open(path)?;
        let metadata = file.metadata()?;
        let offset = metadata.len().saturating_sub(TAIL_LIMIT);
        file.seek(SeekFrom::Start(offset))?;
        let mut bytes = Vec::new();
        file.take(TAIL_LIMIT).read_to_end(&mut bytes)?;
        let bytes = if offset > 0 {
            bytes.split_once_at_newline()
        } else {
            &bytes
        };
        Ok(String::from_utf8_lossy(bytes).into_owned())
    }
}

fn valid_unit(unit: &str) -> bool {
    !unit.is_empty() && unit.len() <= 10 && unit.bytes().all(|c| c.is_ascii_digit())
}

trait LogTail {
    fn split_once_at_newline(&self) -> &[u8];
}

impl LogTail for [u8] {
    fn split_once_at_newline(&self) -> &[u8] {
        self.iter()
            .position(|byte| *byte == b'\n')
            .map_or(&[], |index| &self[index + 1..])
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn subprocess_deadline_does_not_wait_for_an_inherited_pipe() {
        let mut fixture = Command::new("/bin/sh");
        fixture.args(["-c", "/bin/sleep 2 & exit 0"]);
        let start = Instant::now();
        assert!(matches!(
            read_command(fixture, start + Duration::from_millis(120), 32, false),
            Err(ReadError::Timeout)
        ));
        assert!(start.elapsed() < Duration::from_secs(1));
    }

    #[test]
    fn subprocess_distinguishes_oversized_invalid_and_unsuccessful_reads() {
        let run = |program, args: &[&str], limit| {
            let mut fixture = Command::new(program);
            fixture.args(args);
            read_command(
                fixture,
                Instant::now() + Duration::from_secs(3),
                limit,
                false,
            )
        };
        assert!(matches!(
            run("/usr/bin/printf", &["%s", "abcdef"], 4),
            Err(ReadError::OutputLimit)
        ));
        assert!(matches!(
            run("/usr/bin/printf", &["%b", "\\377"], 8),
            Err(ReadError::InvalidOutput)
        ));
        assert!(matches!(
            run("/bin/sh", &["-c", "exit 1"], 8),
            Err(ReadError::Exit)
        ));
    }
}
