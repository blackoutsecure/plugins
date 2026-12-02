use std::{
    cell::Cell,
    os::unix::fs::{OpenOptionsExt, PermissionsExt, symlink},
    path::Path,
    process::{Command, Output},
};

use anyhow::{Context, Result};
use jiff::{SignedDuration, Timestamp};
use rusqlite::Connection;
use serde_json::{Value, json};

use crate::{
    FeedConsumer::{Dashboard, Local, ReportingHealth},
    collect::{Collection, collect, summarize},
    config::Settings,
    domain::{Availability, Event, Health, Metrics, Sample, Severity, counter_deltas},
    feed,
    history::History,
    platform::{
        BEEP_LOG, Environment, FAN_SYSCTLS, HARDWARE_CONTEXT, INVENTORY_NODES, NETWORK_STATS,
        NVME_FAULT, ROUTES_IPV4, ROUTES_IPV6, ReadError, SYSLOG_IDENT, SYSTEM_IDENTITY, SYSTEM_LOG,
        Sources, THERMAL_NODES, Tool, ZFS_STATUS,
    },
    report, sample, summarize_events_and_metrics,
};

const REPORT: &str = "[general]\nlogs=1\nsmartctl=1\nsmart_ata=1\ndmidecode=1\n";

fn tempdir() -> Result<tempfile::TempDir> {
    let directory = tempfile::tempdir()?;
    std::fs::set_permissions(directory.path(), std::fs::Permissions::from_mode(0o700))?;
    Ok(directory)
}

fn private_db(path: &Path) -> Result<Connection> {
    if !path.exists() {
        std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(path)?;
    }
    Ok(Connection::open(path)?)
}

fn time() -> Result<Timestamp> {
    Ok("2026-03-04T12:00:00Z".parse()?)
}

#[test]
fn syslog_time_uses_published_offsets_and_safe_local_times() -> Result<()> {
    use crate::collect::timestamp_with_zone;
    use jiff::tz::TimeZone;

    let zone = TimeZone::posix("EST5EDT,M3.2.0/2,M11.1.0/2")?;
    let now = "2026-11-01T08:00:00Z".parse()?;
    let parse = |line| timestamp_with_zone(line, now, || zone.clone());
    assert_eq!(
        parse("<5>1 2026-11-01T01:30:00.123-0500 test"),
        Some("2026-11-01T06:30:00.123Z".parse()?)
    );
    assert_eq!(
        parse("Nov 1 01:30:00 test"),
        Some("2026-11-01T05:30:00Z".parse()?)
    );
    assert_eq!(
        parse("Mar 8 02:30:00 test"),
        None,
        "spring gap is not an instant"
    );
    let jan = "2026-01-01T08:00:00Z".parse()?;
    assert_eq!(
        timestamp_with_zone("Dec 31 22:30:00 test", jan, || zone.clone()),
        Some("2026-01-01T03:30:00Z".parse()?)
    );
    Ok(())
}

struct Appliance {
    partial: bool,
}

impl Sources for Appliance {
    fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
        assert!(
            tool.allows(args),
            "unauthorized fixture command: {tool:?} {args:?}"
        );
        let text = match (tool, args) {
            (Tool::Kenv, _) if self.partial => return Err(ReadError::NotExposed),
            (Tool::Kenv, ["-q", "-N"]) => {
                return Ok(crate::identity::NATIVE_FIELDS
                    .iter()
                    .map(|field| field.0)
                    .collect::<Vec<_>>()
                    .join("\n"));
            }
            (Tool::Kenv, ["-q", "smbios.system.maker"]) => "ACME",
            (Tool::Kenv, _) => "Example",
            (Tool::Efivar, _) if self.partial => return Err(ReadError::PermissionDenied),
            (Tool::Efivar, _) => "%00\n",
            (Tool::Sysctl, SYSTEM_IDENTITY) => "hw.model: Example CPU\nkern.vm_guest: none",
            (Tool::Sysctl, INVENTORY_NODES) => {
                "hw.model: Example CPU\nhw.machine: amd64\nhw.machine_arch: amd64\n\
                hw.physmem: 8589934592\nkern.ostype: FreeBSD\nkern.osrelease: 15.1-RELEASE\n\
                kern.vm_guest: none\nsecurity.jail.jailed: 0\nmachdep.bootmethod: UEFI"
            }
            (Tool::OPNsenseVersion, ["-v"]) => "26.7",
            (Tool::Pciconf, ["-lv"]) => {
                "ix0@pci0:3:0:0: class=0x020000 card=0x00008086 chip=0x125c8086 rev=0x00 hdr=0x00\n    vendor     = 'Intel Corporation'\n    device     = 'Ethernet Controller X710 for 10GbE SFP+'\n    class      = network\n"
            }
            (Tool::Geom, ["disk", "list"]) => {
                "Geom name: ada0\n   Mediasize: 480000000000\n   descr: Example SSD\n   ident: PRIVATE-DRIVE"
            }
            (Tool::Zpool, ZFS_STATUS) => {
                r#"{"pools":{"test":{"state":"ONLINE","error_count":0,"vdevs":{"test":{"read_errors":0}}}}}"#
            }
            (Tool::Netstat, NETWORK_STATS) => {
                r#"{"statistics":{"interface":[{"name":"ix0","network":"<Link#1>","received-errors":200,"send-errors":100,"received-packets":10000}]}}"#
            }
            (Tool::Netstat, ROUTES_IPV4) => {
                "Routing tables\nInternet:\nDestination Gateway Flags Netif Expire\ndefault gateway UGS ix0\n"
            }
            (Tool::Netstat, ROUTES_IPV6) => {
                "Routing tables\nInternet6:\nDestination Gateway Flags Netif Expire\n"
            }
            (Tool::Smart, [.., "/dev/ada0"]) if self.partial => {
                return Err(ReadError::PermissionDenied);
            }
            (Tool::Smart, [.., "/dev/ada0"]) => {
                r#"{"smartctl":{"exit_status":0},"smart_status":{"passed":true},"temperature":{"current":35},"serial_number":"PRIVATE-ATA"}"#
            }
            (Tool::Pkg, _) => "",
            (Tool::X86info, _) => return Err(ReadError::MissingCommand),
            (Tool::Sysctl, THERMAL_NODES) if self.partial => return Err(ReadError::Timeout),
            (Tool::Sysctl, FAN_SYSCTLS) if self.partial => return Err(ReadError::Timeout),
            (Tool::Sysctl, FAN_SYSCTLS) => {
                "dev.ncthwm.0.CPUFAN: 1850 RPM\n\
                 dev.ncthwm.0.SYSFAN: 1700\n\
                 dev.ncthwm.0.SYSFAN_PWM: 72\n\
                 dev.ncthwm.0.AUXFAN0: PRIVATE"
            }
            (Tool::Sysctl, THERMAL_NODES) => {
                "dev.cpu.0.temperature: 80.0C\ndev.cpu.1.temperature: 66.0C\n\
                dev.cpu.0.coretemp.tjmax: 105.0C\ndev.cpu.0.coretemp.delta: 25.0C\n\
                hw.acpi.thermal.tz0.temperature: 45.0C\nhw.acpi.thermal.tz0._CRT: 99.0C\n\
                dev.amdtemp.0.core0.sensor0: 62.0C\ndev.pchtherm.0.temperature: 65.0C"
            }
            (Tool::Sysctl, HARDWARE_CONTEXT) if self.partial => {
                "kern.boottime: invalid\nhw.ncpu: 4"
            }
            (Tool::Sysctl, HARDWARE_CONTEXT) => {
                "kern.boottime: { sec = 1700000000, usec = 100 }\nhw.ncpu: 4"
            }
            (Tool::Sysctl, ["-i", "dev.ix.0.mac_stats"]) => {
                "dev.ix.0.mac_stats.local_faults: 9\n\
                dev.ix.0.mac_stats.remote_faults: 3\ndev.ix.0.mac_stats.crc_errs: 4"
            }
            (Tool::Ifconfig, ["-l"]) => "lo0 ix0",
            (Tool::Ifconfig, ["ix0"]) => " status: active\n media: Ethernet 10Gbase-SR",
            (Tool::Ifconfig, ["-m", "-v", "ix0"]) => {
                " status: active\n media: Ethernet 10Gbase-SR\n\
                vendor: ACME PN: OPN-001 SN: PRIVATE-SFP DATE: 20260101\n plugged: SFP+\n\
                module temperature: 42.5 C\n module voltage: 3.31 V\n\
                laser rx power: -4.25 dBm\n laser tx power: -2.10 dBm\n\
                laser bias current: 7.50 mA"
            }
            (Tool::Nvme, ["logpage", "-r", "-p", "2", "/dev/nvme0"]) if self.partial => {
                return Err(ReadError::Exit);
            }
            (Tool::Nvme, ["logpage", "-r", "-p", "2", "/dev/nvme0"]) => {
                "Critical Warning State: 0x02\n Temperature: 1\nTemperature: 320 K, 46.85 C, 116.33 F\n\
                Temperature Sensor 1: 321 K, 47.85 C, 118.13 F"
            }
            (Tool::Smart, ["-j", "-i", "/dev/nvme0"]) => {
                r#"{"model_name":"Example NVMe","firmware_version":"10","serial_number":"PRIVATE-NVME"}"#
            }
            (Tool::Dmi, _) if self.partial => return Err(ReadError::MissingCommand),
            (Tool::Dmi, _) => {
                "System Information\n\tManufacturer: ACME\n\tSerial Number: PRIVATE-DMI"
            }
            (Tool::Dmesg, ["-a"]) => "watchdog alarm PRIVATE-LOG",
            (Tool::Clog, [SYSTEM_LOG]) => "2026-03-04T11:59:58Z kernel link down PRIVATE-LOG",
            _ => panic!("missing fixture for {tool:?} {args:?}"),
        };
        Ok(text.into())
    }

    fn devices(&self) -> Result<Vec<String>, ReadError> {
        Ok(vec!["/dev/nvme0".into()])
    }

    fn tail(&self, path: &str) -> Result<String, ReadError> {
        match path {
            SYSTEM_LOG if self.partial => Ok("\0CLOG".into()),
            SYSTEM_LOG => Ok("<5>1 2026-03-04T11:59:58Z firewall kernel - - - ix0 link state changed to DOWN PRIVATE-LOG".into()),
            BEEP_LOG if self.partial => Err(ReadError::NotExposed),
            BEEP_LOG => Ok("2026-03-04 11:59:59+00:00 beep PRIVATE-LOG".into()),
            _ => Err(ReadError::Disallowed),
        }
    }
}

#[test]
fn complete_native_snapshot_is_normalized_and_redacted() -> Result<()> {
    let s = Settings::parse(REPORT)?;
    let now = time()?;
    let mut result = collect(&s, &Appliance { partial: false }, now, Collection::Snapshot);
    summarize_events_and_metrics(&mut result, &s, now);
    assert!(result.errors.is_empty());
    assert_eq!(result.meta["environment"], "physical");
    assert_eq!(result.summary.status, Health::Critical);
    assert_eq!(result.summary.cpu.status, Health::Attention);
    assert_eq!(result.summary.cpu.avg_c, Some(73.0));
    assert_eq!(result.summary.link_events_last_hour, Some(1));
    assert_eq!(result.metrics.acpi["temperature"], 45.0);
    assert_eq!(result.metrics.thermal.len(), 2);
    assert_eq!(result.metrics.nvme[0].sensors["1"], 47.85);
    assert_eq!(result.metrics.nvme[0].temperature_c, Some(46.85));
    assert_eq!(result.metrics.nvme[0].critical_warning, Some(2));
    assert_eq!(result.metrics.cpu.temperature_limits_c["0"], 105.0);
    assert_eq!(result.metrics.cpu.temperature_headroom_c["0"], 25.0);
    assert_eq!(result.metrics.fans.len(), 2);
    assert_eq!(result.metrics.fans[0].rpm, 1850);
    assert_eq!(result.metrics.fans[0].activity, "active");
    assert_eq!(result.summary.fan.status, Health::Ok);
    assert_eq!(result.metrics.nic[0].counters["local_faults"], 9);
    assert_eq!(result.metrics.nic[0].counters["input_frames"], 10_000);
    assert!(!result.metrics.nic[0].counters.contains_key("input_errors"));
    assert_eq!(result.drives[0].smart_passed, Some(true));
    assert_eq!(
        result.platform.physical_memory_bytes,
        Some(8 * 1024_u64.pow(3))
    );
    assert_eq!(result.platform.architecture.as_deref(), Some("amd64"));
    assert_eq!(result.platform.operating_system.as_deref(), Some("FreeBSD"));
    assert_eq!(result.platform.boot_method.as_deref(), Some("UEFI"));
    assert_eq!(result.pci[0].vendor_id.as_deref(), Some("8086"));
    assert_eq!(result.pci[0].device_id.as_deref(), Some("125c"));
    assert_eq!(
        result.pci[0].device.as_deref(),
        Some("Ethernet Controller X710 for 10GbE SFP+")
    );
    assert_eq!(result.device_profile.match_status, "not_detected");
    let resources = &result.metrics.resources;
    assert_eq!(resources.logical_cpus, Some(4));
    assert_eq!(resources.boot_epoch, Some(1_700_000_000));
    assert_eq!(resources.default_route_interfaces, vec!["ix0".to_string()]);
    assert_eq!(result.sfp[0]["serial_number"], "[redacted]");
    assert_eq!(result.sfp[0]["vendor"], "ACME");
    assert_eq!(result.sfp[0]["part_number"], "OPN-001");
    assert_eq!(result.sfp[0]["date_code"], "20260101");
    assert_eq!(result.sfp[0]["temperature_c"], "42.50");
    assert_eq!(result.sfp[0]["voltage_v"], "3.31");
    assert_eq!(result.sfp[0]["receive_power_dbm"], "-4.25");
    assert_eq!(result.sfp[0]["transmit_power_dbm"], "-2.10");
    assert_eq!(result.sfp[0]["transmit_bias_ma"], "7.50");
    assert!(
        result
            .events
            .iter()
            .any(|e| e.kind == "beep" && e.timestamp.is_some())
    );
    assert!(!serde_json::to_string(&result)?.contains("PRIVATE-"));
    Ok(())
}

#[test]
fn correlation_log_distinguishes_samples_from_events() -> Result<()> {
    struct CorrelationAppliance;
    impl Sources for CorrelationAppliance {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            if matches!(tool, Tool::Dmesg) {
                Ok("[92] >>> Invoking start script 'beep'\n\
                    2026-11-25T10:02:00-0500 beep detected"
                    .into())
            } else {
                Appliance { partial: false }.command(tool, args)
            }
        }

        fn devices(&self) -> Result<Vec<String>, ReadError> {
            Appliance { partial: false }.devices()
        }

        fn tail(&self, path: &str) -> Result<String, ReadError> {
            if path == BEEP_LOG {
                let mut lines = vec![
                    "2026-11-25T10:00:00-0500 beep detected".to_string(),
                    "2026-11-25T10:01:00-0500 watchdog alarm".to_string(),
                ];
                lines.extend((0..201).map(|_| {
                    "2026-11-25T11:07:00-0500 cpu=39.0C,40.0C acpi=27.9C \
                     nvme=332 K, 58.85 C ix0_status=active ix0_local=10"
                        .to_string()
                }));
                Ok(lines.join("\n"))
            } else {
                Appliance { partial: false }.tail(path)
            }
        }
    }

    let settings = Settings::parse(REPORT)?;
    let now = "2026-11-25T16:09:00Z".parse()?;
    let result = collect(&settings, &CorrelationAppliance, now, Collection::Snapshot);
    let events: Vec<_> = result
        .events
        .iter()
        .filter(|event| event.source == "beep")
        .collect();
    assert_eq!(events.len(), 2);
    assert_eq!(events[0].kind, "watchdog");
    assert_eq!(events[1].kind, "beep");
    assert_eq!(events[1].timestamp, Some("2026-11-25T15:00:00Z".parse()?));
    let dmesg_beeps: Vec<_> = result
        .events
        .iter()
        .filter(|event| event.source == "dmesg" && event.kind == "beep")
        .collect();
    assert_eq!(dmesg_beeps.len(), 1);
    assert_eq!(dmesg_beeps[0].message, "Redacted event: beep");
    Ok(())
}

#[test]
fn failures_remain_independent_with_logs_and_smart_identity() -> Result<()> {
    let s = Settings::parse(REPORT)?;
    let now = time()?;
    let mut result = collect(&s, &Appliance { partial: true }, now, Collection::Snapshot);
    summarize(&mut result, &s, now);
    assert_eq!(result.sources["sysctl"], Availability::CollectorFailed);
    assert_eq!(result.sources["nvme:nvme0"], Availability::CollectorFailed);
    assert_eq!(
        result.sources["dmidecode"],
        Availability::CommandNotInstalled
    );
    assert_eq!(result.sources["beep"], Availability::NotExposed);
    assert_eq!(result.sources["system_log"], Availability::Present);
    assert!(result.metrics.nvme.is_empty());
    assert!(
        result
            .board
            .iter()
            .any(|row| row.field == "Model" && row.value == "Example NVMe")
    );
    assert!(result.metrics.cpu.cores.is_empty());
    assert_eq!(result.metrics.nic.len(), 1);
    assert_eq!(result.sources["boot_time"], Availability::CollectorFailed);
    assert!(result.metrics.resources.boot_epoch.is_none());
    assert_eq!(result.metrics.resources.logical_cpus, Some(4));
    Ok(())
}

#[test]
fn sampler_reads_metrics_and_events_without_querying_identity() -> Result<()> {
    struct MetricsOnly;
    impl Sources for MetricsOnly {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            assert!(!matches!(tool, Tool::Kenv | Tool::Dmi | Tool::Smart));
            assert_ne!(
                args, SYSTEM_IDENTITY,
                "sampling does not repeat environment discovery"
            );
            assert_ne!(args, INVENTORY_NODES);
            assert!(!matches!(tool, Tool::Pkg | Tool::X86info));
            assert!(!args.contains(&"-v"));
            Appliance { partial: false }.command(tool, args)
        }

        fn devices(&self) -> Result<Vec<String>, ReadError> {
            Appliance { partial: false }.devices()
        }

        fn tail(&self, path: &str) -> Result<String, ReadError> {
            Appliance { partial: false }.tail(path)
        }
    }

    let result = collect(
        &Settings::parse(REPORT)?,
        &MetricsOnly,
        time()?,
        Collection::Sample,
    );
    assert!(result.board.is_empty() && result.sfp.is_empty());
    assert_eq!(result.metrics.nic[0].status, "active");
    assert_eq!(result.metrics.nvme[0].critical_warning, Some(2));
    assert!(!result.events.is_empty());
    Ok(())
}

#[test]
fn snapshots_distinguish_host_vm_jail_and_unknown_environment() -> Result<()> {
    struct Probe {
        output: Option<&'static str>,
    }

    impl Sources for Probe {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            if tool == Tool::Sysctl && [INVENTORY_NODES, SYSTEM_IDENTITY].contains(&args) {
                return self.output.map(str::to_owned).ok_or(ReadError::Timeout);
            }
            Appliance { partial: false }.command(tool, args)
        }

        fn devices(&self) -> Result<Vec<String>, ReadError> {
            Appliance { partial: false }.devices()
        }

        fn tail(&self, path: &str) -> Result<String, ReadError> {
            Appliance { partial: false }.tail(path)
        }
    }

    let settings = Settings::parse(REPORT)?;
    let now = time()?;
    let snapshot = |output| collect(&settings, &Probe { output }, now, Collection::Snapshot);
    let guest = snapshot(Some("hw.model: Guest CPU\nkern.vm_guest: generic"));
    assert_eq!(guest.meta["environment"], "virtual");
    assert_eq!(guest.sources["virtualization"], Availability::Present);
    assert_eq!(guest.metrics.cpu.cores.len(), 2);

    let jail = snapshot(Some(
        "hw.model: Host CPU\nkern.vm_guest: none\nsecurity.jail.jailed: 1",
    ));
    assert_eq!(jail.meta["environment"], "container");
    assert_eq!(jail.sources["virtualization"], Availability::Present);

    let unknown = snapshot(Some("hw.model: CPU\nkern.vm_guest: unknown"));
    assert_eq!(unknown.meta["environment"], "unknown");
    assert_eq!(unknown.sources["virtualization"], Availability::NotExposed);

    let failed = snapshot(None);
    assert_eq!(failed.meta["environment"], "unknown");
    assert_eq!(
        failed.sources["virtualization"],
        Availability::CollectorFailed
    );
    assert_eq!(failed.metrics.cpu.cores.len(), 2);

    assert_eq!(
        Environment::from_sysctl("kern.vm_guest: none"),
        Environment::Physical
    );
    assert_eq!(
        Environment::from_sysctl("kern.vm_guest: none\nsecurity.jail.jailed: 1"),
        Environment::Container
    );
    for guest in [
        "generic",
        "xen",
        "hv",
        "vmware",
        "kvm",
        "bhyve",
        "vbox",
        "parallels",
        "nvmm",
    ] {
        assert_eq!(
            Environment::from_sysctl(&format!("kern.vm_guest: {guest}")),
            Environment::Virtual
        );
    }
    assert_eq!(
        Environment::from_sysctl("hw.model: CPU"),
        Environment::Unknown
    );
    assert_eq!(
        Environment::from_sysctl("kern.vm_guest: "),
        Environment::Unknown
    );
    assert_eq!(
        Environment::from_sysctl("kern.vm_guest: unrecognized"),
        Environment::Unknown
    );
    Ok(())
}

#[test]
fn inventory_and_microcode_share_native_reads() -> Result<()> {
    #[derive(Default)]
    struct Probe {
        inventory: Cell<u32>,
        fallback: Cell<u32>,
        boot_log: Cell<u32>,
        fail_inventory: bool,
    }

    impl Sources for Probe {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            match (tool, args) {
                (Tool::Sysctl, INVENTORY_NODES) => {
                    self.inventory.set(self.inventory.get() + 1);
                    if self.fail_inventory {
                        Err(ReadError::Timeout)
                    } else {
                        Ok("hw.model: Intel Example\nkern.vm_guest: none".into())
                    }
                }
                (Tool::Sysctl, SYSTEM_IDENTITY) => {
                    self.fallback.set(self.fallback.get() + 1);
                    Ok("hw.model: Intel Example\nkern.vm_guest: none".into())
                }
                (Tool::Dmesg, ["-a"]) => {
                    self.boot_log.set(self.boot_log.get() + 1);
                    Ok("Origin=\"GenuineIntel\" Id=0x1\nwatchdog alarm".into())
                }
                _ => Appliance { partial: false }.command(tool, args),
            }
        }

        fn devices(&self) -> Result<Vec<String>, ReadError> {
            Appliance { partial: false }.devices()
        }

        fn tail(&self, path: &str) -> Result<String, ReadError> {
            Appliance { partial: false }.tail(path)
        }
    }

    let settings = Settings::parse(REPORT)?;
    for fail_inventory in [false, true] {
        let probe = Probe {
            fail_inventory,
            ..Default::default()
        };
        let snapshot = crate::collect_cached(&settings, &probe, time()?, None);
        assert_eq!(probe.inventory.get(), 1);
        assert_eq!(probe.fallback.get(), u32::from(fail_inventory));
        assert_eq!(probe.boot_log.get(), 1);
        assert!(snapshot.events.iter().any(|event| event.source == "dmesg"));
        let microcode = snapshot.microcode.context("missing microcode report")?;
        assert_eq!(microcode["model"], "Intel Example");
        assert_eq!(microcode["vendor"], "Intel");
        assert_eq!(microcode["environment"], snapshot.meta["environment"]);
        assert_eq!(
            snapshot.sources["platform"],
            if fail_inventory {
                Availability::CollectorFailed
            } else {
                Availability::Present
            }
        );
    }
    Ok(())
}

#[test]
fn invalid_config_and_non_read_operations_are_rejected() -> Result<()> {
    let s = Settings::parse("")?;
    assert!(s.enabled && s.fan_rpm && s.share_metrics && s.dashboard_feed && !s.local_feed);
    let fans = crate::collect::parse_fans(
        "dev.ncthwm.0.CPUFAN: 1200 RPM\n\
         dev.ncthwm.0.SYSFAN: 0\n\
         dev.ncthwm.0.AUXFAN0: 5000\n\
         dev.ncthwm.0.AUXFAN1_PWM: 50\n\
         dev.ncthwm.0.AUXFAN2: invalid\n\
         hw.sensors.chip.fan_tach: 5000",
    );
    assert_eq!(fans.len(), 3);
    let cpu = fans
        .iter()
        .find(|fan| fan.name.ends_with(".CPUFAN"))
        .context("missing CPU fan")?;
    assert_eq!(cpu.rpm, 1200);
    assert_eq!(cpu.activity, "active");
    let system = fans
        .iter()
        .find(|fan| fan.name.ends_with(".SYSFAN"))
        .context("missing system fan")?;
    assert_eq!(system.rpm, 0);
    assert_eq!(system.activity, "stopped_or_idle");
    assert_eq!(
        Settings::parse("[general]\ninterfaces=vtnet0,ix0")?.interfaces,
        ["vtnet0", "ix0"]
    );
    assert_eq!(
        Settings::parse("[general]\ndevice_profile=cwwk_nseries_6port")?.device_profile,
        crate::config::DeviceProfileSelection::CwwkNSeries6Port
    );
    assert_eq!(
        Settings::parse("[general]\ndevice_profile=cwwk_adln_sfp_n100")?.device_profile,
        crate::config::DeviceProfileSelection::CwwkAdlnSfpN100
    );
    for bad in [
        "cpu_warn=95",
        "nvme_critical=69",
        "flap_warn=0",
        "nvme_warn=151",
        "interval=14",
        "interfaces=ix0,-a",
        "dashboard_feed=true",
        "share_metrics=true",
        "logs=0\nlogs=1",
        "unknown_setting=1",
        "device_profile=unknown-device",
        "fan_rpm=automatic",
    ] {
        assert!(Settings::parse(&format!("[general]\n{bad}")).is_err());
    }
    for (tool, args) in [
        (Tool::Sysctl, &["-i", "dev.ix.0=1"][..]),
        (Tool::Sysctl, &["-a"][..]),
        (Tool::Sysctl, &["-i", "kern.cp_time=1"]),
        (
            Tool::Sysctl,
            &["-i", "kern.cp_time", "kern.boottime", "hw.ncpu"],
        ),
        (Tool::Sysctl, &["-i", "vm.stats.vm.v_page_count"]),
        (Tool::Ifconfig, &["ix0", "down"]),
        (Tool::Nvme, &["logpage", "-p", "2", "/dev/nvme0"]),
        (Tool::Dmesg, &["-c"]),
        (Tool::Smart, &["-s", "on", "/dev/nvme0"]),
        (Tool::Smart, &["-j", "-a", "/dev/nvme0"]),
        (Tool::Dmi, &["--dump-bin", "/tmp/file"]),
        (Tool::Dmi, &["-t", "0,1,2,3,4,11"]),
        (Tool::Pciconf, &["-lv", "slot"]),
        (
            Tool::Dmi,
            &["-t", "bios,system,baseboard,chassis,processor"],
        ),
    ] {
        assert!(!tool.allows(args), "{tool:?} {args:?}");
    }
    Ok(())
}

#[test]
fn history_prunes_and_redacts_new_writes() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("samples.sqlite");
    let history = History::new(&path);
    let now = time()?;
    let s = Settings::parse("[general]\nretention=1\nmax_json=2\nlogs=1")?;
    let _lock = history
        .try_lock()?
        .context("sampler is unexpectedly locked")?;
    assert!(history.try_lock()?.is_none());
    history.store(
        &s,
        &Sample {
            timestamp: now - SignedDuration::from_hours(48),
            metrics: Metrics::default(),
        },
        &[],
    )?;
    let event = Event {
        source: "beep".into(),
        timestamp: Some(now - SignedDuration::from_secs(1)),
        kind: "beep".into(),
        severity: Severity::Info,
        message: "beep PRIVATE-LOG".into(),
    };
    for timestamp in [now, now + SignedDuration::from_secs(15)] {
        history.store(
            &s,
            &Sample {
                timestamp,
                metrics: Metrics::default(),
            },
            std::slice::from_ref(&event),
        )?;
    }
    let later = now + SignedDuration::from_mins(1);
    let samples = history.samples(&s, later, s.max_json)?;
    assert_eq!(samples[0].timestamp, now);
    assert_eq!(samples[1].timestamp, now + SignedDuration::from_secs(15));
    let events = history.events(&s, later)?;
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].message, "Redacted event: beep");
    assert!(
        history
            .events(&Settings::parse("[general]\nlogs=0")?, later)?
            .is_empty()
    );
    let remaining: i32 =
        Connection::open(&path)?.query_row("SELECT count(*) FROM samples", [], |row| row.get(0))?;
    assert_eq!(remaining, 2);
    Ok(())
}

#[test]
fn equivalent_rfc3339_spellings_deduplicate_same_event_in_history() -> Result<()> {
    let directory = tempdir()?;
    let path = directory.path().join("samples.sqlite");
    let history = History::new(&path);
    let _lock = history
        .try_lock()?
        .context("sampler is unexpectedly locked")?;
    let settings = Settings::parse("[general]\nlogs=1")?;
    let now = time()?;
    let when = now - SignedDuration::from_secs(1);
    {
        let db = private_db(&path)?;
        db.execute_batch("CREATE TABLE events (epoch REAL NOT NULL, timestamp TEXT NOT NULL, source TEXT NOT NULL,
            kind TEXT NOT NULL, severity TEXT NOT NULL, message TEXT NOT NULL, UNIQUE(timestamp, source, kind, message));")?;
        db.execute(
            "INSERT INTO events VALUES (?, ?, 'beep', 'beep', 'info', 'Redacted event: beep')",
            (when.as_second(), "2026-03-04T11:59:59+00:00"),
        )?;
    }
    history.store(
        &settings,
        &Sample {
            timestamp: now,
            metrics: Metrics::default(),
        },
        &[Event {
            timestamp: Some(when),
            source: "beep".into(),
            kind: "beep".into(),
            severity: Severity::Info,
            message: "beep PRIVATE-LOG".into(),
        }],
    )?;
    let events = history.events(&settings, now)?;
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].timestamp, Some(when));
    Ok(())
}

#[test]
fn sampler_schedule_uses_timestamps_without_decoding_metrics() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("samples.sqlite");
    let history = History::new(&path);
    let now = time()?;
    assert!(history.latest_timestamp(now)?.is_none());
    let db = private_db(&path)?;
    db.execute_batch("CREATE TABLE samples (epoch REAL PRIMARY KEY, payload TEXT NOT NULL)")?;
    for offset in [-60, 60] {
        db.execute(
            "INSERT INTO samples VALUES (?, ?)",
            (now.as_second() + offset, "invalid"),
        )?;
    }
    assert_eq!(
        history.latest_timestamp(now)?,
        Some(now - SignedDuration::from_mins(1))
    );
    assert!(history.latest(now).is_err());
    Ok(())
}

#[test]
fn scheduled_sampler_waits_when_the_next_sample_is_nearly_due() -> Result<()> {
    let wait_margin = SignedDuration::from_secs(5);
    for interval in [60, 65] {
        let dir = tempdir()?;
        let config = dir.path().join("settings.conf");
        std::fs::write(
            &config,
            format!("[general]\nenabled=1\ninterval={interval}\n"),
        )?;
        let settings = Settings::load(&config)?;
        let path = dir.path().join("samples.sqlite");
        let history = History::new(&path);
        let previous = Timestamp::now() - SignedDuration::from_secs(interval) + wait_margin;
        history.store(
            &settings,
            &Sample {
                timestamp: previous,
                metrics: Metrics::default(),
            },
            &[],
        )?;
        assert!(Timestamp::now() < previous + SignedDuration::from_secs(interval));
        let native = || Appliance { partial: false };
        assert_eq!(sample(&config, &history, false, native)?, "not_due");
        assert_eq!(sample(&config, &history, true, native)?, "stored");
        let samples = history.samples(&settings, Timestamp::now(), settings.max_json)?;
        assert_eq!(samples.len(), 2);
        assert_eq!(samples[1].metrics.nvme[0].critical_warning, Some(2));
        assert!(
            samples[1].timestamp.duration_since(samples[0].timestamp)
                >= SignedDuration::from_secs(interval) - SignedDuration::from_millis(1)
        );
    }
    Ok(())
}

#[test]
fn cold_spare_ports_are_neutral_but_monitored_disconnects_and_thermal_trips_are_flagged()
-> Result<()> {
    let now = time()?;
    let settings = Settings::parse("")?;
    let mut snapshot = collect(
        &settings,
        &Appliance { partial: false },
        now,
        Collection::Snapshot,
    );
    snapshot.metrics.nic[0].status = "no carrier".into();
    summarize(&mut snapshot, &settings, now);
    assert_eq!(snapshot.summary.nic.status, Health::Unknown);
    let settings = Settings::parse("[general]\ninterfaces=ix0")?;
    let mut snapshot = collect(
        &settings,
        &Appliance { partial: false },
        now,
        Collection::Snapshot,
    );
    snapshot.metrics.nic[0].status = "no carrier".into();
    snapshot
        .metrics
        .acpi
        .insert("temperature".into(), json!(99.0));
    summarize(&mut snapshot, &settings, now);
    assert_eq!(snapshot.summary.nic.status, Health::Warning);
    assert_eq!(snapshot.summary.acpi.status, Health::Critical);
    Ok(())
}

#[test]
fn metrics_sharing_gates_each_feed_and_preserves_consumer_choices() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("private/samples.sqlite");
    let history = History::new(&path);
    let now = time()?;
    let dashboard = Settings::parse("[general]\nenabled=1")?;
    let local =
        Settings::parse("[general]\nenabled=1\ndashboard_feed=0\nlocal_feed=1\nrrd_feed=0")?;
    let reporting = Settings::parse("[general]\ndashboard_feed=0\nrrd_feed=1")?;
    assert_eq!(
        feed(&dashboard, &history, Dashboard, now),
        json!({"status":"not_exposed"})
    );
    assert!(!path.try_exists()?);
    let _lock = history
        .try_lock()?
        .context("sampler is unexpectedly locked")?;
    let mut full = collect(
        &Settings::parse(REPORT)?,
        &Appliance { partial: false },
        now,
        Collection::Snapshot,
    )
    .metrics;
    full.nic[0].counters.insert("non_allowlisted".into(), 5);
    full.nvme[0].sensors.insert("unexpected_label".into(), 20.0);
    history.store(
        &local,
        &Sample {
            timestamp: now,
            metrics: full,
        },
        &[],
    )?;
    assert_eq!(
        std::fs::metadata(&path)?.permissions().mode() & 0o777,
        0o600
    );
    assert_eq!(
        std::fs::metadata(path.parent().context("missing history parent")?)?
            .permissions()
            .mode()
            & 0o777,
        0o700
    );
    assert_eq!(feed(&local, &history, Dashboard, now)["status"], "disabled");
    assert_eq!(feed(&dashboard, &history, Local, now)["status"], "disabled");
    assert_eq!(
        feed(&local, &history, ReportingHealth, now)["status"],
        "disabled"
    );
    assert_eq!(feed(&reporting, &history, Local, now)["status"], "disabled");
    let stopped =
        Settings::parse("[general]\nenabled=1\nshare_metrics=0\nlocal_feed=1\nrrd_feed=1")?;
    for consumer in [Dashboard, Local, ReportingHealth] {
        assert_eq!(
            feed(&stopped, &history, consumer, now),
            json!({"status":"disabled"})
        );
    }
    assert_eq!(
        history.latest(now)?.map(|sample| sample.timestamp),
        Some(now)
    );
    assert_eq!(
        feed(
            &Settings::parse("[general]\nenabled=0\nlocal_feed=1")?,
            &history,
            Local,
            now
        )["status"],
        "disabled"
    );
    let data = feed(&local, &history, Local, now);
    assert_eq!(data, feed(&dashboard, &history, Dashboard, now));
    assert_eq!(data, feed(&reporting, &history, ReportingHealth, now));
    assert_eq!(data["nvme"][0]["temperature_c"], 46.85);
    assert_eq!(data["nvme"][0]["sensors_c"], json!({"1": 47.85}));
    assert_eq!(
        feed(
            &Settings::parse("[general]\nenabled=0")?,
            &history,
            Dashboard,
            now
        ),
        json!({"status":"disabled"})
    );
    assert_eq!(data["nic"][0]["link_up"], true);
    assert_eq!(data["nic"][0]["counters"]["non_allowlisted"], Value::Null);
    for private in [
        "cpu",
        "acpi",
        "thermal",
        "resources",
        "sources",
        "events",
        "board",
        "sfp",
        "timeline",
    ] {
        assert!(data.get(private).is_none());
    }
    assert_eq!(
        feed(
            &local,
            &history,
            Local,
            now + SignedDuration::from_secs(181)
        ),
        json!({"status":"stale"})
    );
    assert_eq!(
        feed(
            &reporting,
            &history,
            ReportingHealth,
            now + SignedDuration::from_secs(60)
        ),
        json!({"status":"stale"}),
        "native one-minute graphs must not write stale samples as current"
    );
    Ok(())
}

#[test]
fn nvme_syslog_transitions_require_comparable_known_readings() -> Result<()> {
    use crate::logging::nvme_warning_changes;
    let now = time()?;
    let settings = Settings::parse("")?;
    let mut prior = collect(
        &settings,
        &Appliance { partial: false },
        now,
        Collection::Sample,
    )
    .metrics;
    let mut current = prior.clone();
    prior.nvme[0].critical_warning = Some(0);
    let changes = |before: &Metrics, after: &Metrics| {
        nvme_warning_changes(before, after)
            .map(|(device, fault)| (device.to_owned(), fault))
            .collect::<Vec<_>>()
    };
    assert_eq!(changes(&prior, &current), [("/dev/nvme0".into(), true)]);
    assert_eq!(changes(&current, &prior), [("/dev/nvme0".into(), false)]);
    assert!(
        changes(&current, &current).is_empty(),
        "unchanged faults are never re-logged"
    );
    current.nvme[0].critical_warning = None;
    assert!(
        changes(&current, &prior).is_empty(),
        "a missing read is not a recovery"
    );
    current.nvme[0].critical_warning = Some(2);
    current.resources.boot_epoch = Some(1);
    assert!(
        changes(&prior, &current).is_empty(),
        "a reboot can renumber disks"
    );
    assert!(Tool::Logger.allows(&[
        "-p",
        "daemon.err",
        "-t",
        SYSLOG_IDENT,
        "--",
        &format!("{NVME_FAULT} device=/dev/nvme0")
    ]));
    assert!(!Tool::Logger.allows(&[
        "-p",
        "daemon.err",
        "-t",
        SYSLOG_IDENT,
        "--",
        "invalid message"
    ]));
    Ok(())
}

#[test]
fn disabled_sampler_does_not_create_state_and_busy_sampler_does_not_write() -> Result<()> {
    let dir = tempdir()?;
    let config = dir.path().join("settings.conf");
    let directory = dir.path().join("private");
    let path = directory.join("samples.sqlite");
    let history = History::new(&path);
    let native = || Appliance { partial: false };
    assert_eq!(sample(&config, &history, true, native)?, "disabled");
    assert!(!directory.try_exists()?);
    std::fs::write(&config, "[general]\nenabled=0\n")?;
    assert_eq!(sample(&config, &history, true, native)?, "disabled");
    assert!(!directory.try_exists()?);
    std::fs::write(&config, "[general]\nenabled=1\n")?;
    let _lock = history
        .try_lock()?
        .context("sampler is unexpectedly locked")?;
    assert_eq!(sample(&config, &history, false, native)?, "busy");
    assert!(!path.try_exists()?);
    Ok(())
}

#[test]
fn sampler_defaults_on_but_saved_opt_out_is_preserved() -> Result<()> {
    let dir = tempdir()?;
    let config = dir.path().join("settings.conf");
    let defaults = Settings::parse("")?;
    assert!(defaults.enabled);
    assert_eq!(defaults.interval, 60);
    assert_eq!(defaults.retention, 7);
    assert!(defaults.logs && defaults.syslog_nvme && defaults.rrd_feed);
    assert!(!defaults.smartctl && !defaults.dmidecode && !defaults.local_feed);
    assert!(
        !Settings::load(&config)?.enabled,
        "missing generated settings must fail closed"
    );
    std::fs::write(&config, "[general]\n")?;
    assert!(Settings::load(&config)?.enabled);
    std::fs::write(&config, "[general]\nenabled=0\n")?;
    assert!(!Settings::load(&config)?.enabled);
    Ok(())
}

#[test]
fn counter_resets_do_not_underflow() -> Result<()> {
    let s = Settings::parse(REPORT)?;
    let now = time()?;
    let mut current = collect(&s, &Appliance { partial: false }, now, Collection::Sample).metrics;
    let mut previous = current.clone();
    previous.nic[0].counters.insert("local_faults".into(), 20);
    previous.nic[0].counters.insert("remote_faults".into(), 1);
    counter_deltas(&mut current, &previous);
    let delta = &current.nic[0].fault_deltas;
    assert!(!delta.contains_key("local_faults"));
    assert_eq!(delta.get("remote_faults"), Some(&2));
    Ok(())
}

#[test]
fn default_route_reads_retain_only_interface_names() -> Result<()> {
    let output = "Routing tables\n\
        Destination Gateway Flags Netif Expire\n\
        default ignored-next-hop UGS ix0\n\
        default ignored-next-hop UGS invalid/name\n";
    let interfaces = crate::collect::default_route_interfaces(output);
    assert_eq!(
        interfaces.into_iter().collect::<Vec<_>>(),
        vec!["ix0".to_string()]
    );
    Ok(())
}

#[test]
fn nic_fault_recovery_requires_two_clean_samples() -> Result<()> {
    let s = Settings::parse(REPORT)?;
    let now = time()?;
    let native = Appliance { partial: false };

    let mut fault = collect(&s, &native, now, Collection::Sample);
    fault.metrics.nic[0]
        .fault_deltas
        .insert("crc_errs".into(), 2);
    summarize(&mut fault, &s, now);
    assert_eq!(fault.summary.nic.status, Health::Warning);

    let mut confirming = collect(&s, &native, now, Collection::Sample);
    confirming.metrics.nic[0]
        .fault_deltas
        .insert("crc_errs".into(), 0);
    crate::collect::summarize_sample(
        &mut confirming,
        &s,
        now,
        Some((&fault.metrics, &fault.summary)),
    );
    assert_eq!(confirming.summary.nic.status, Health::Warning);
    assert!(
        confirming
            .summary
            .findings
            .iter()
            .any(|finding| finding.contains("second clean sample"))
    );

    let mut recovered = collect(&s, &native, now, Collection::Sample);
    recovered.metrics.nic[0]
        .fault_deltas
        .insert("crc_errs".into(), 0);
    crate::collect::summarize_sample(
        &mut recovered,
        &s,
        now,
        Some((&confirming.metrics, &confirming.summary)),
    );
    assert_eq!(recovered.summary.nic.status, Health::Ok);
    Ok(())
}

#[test]
fn snapshot_cache_is_atomic_scoped_and_explicit_when_stale() -> Result<()> {
    let root = tempdir()?;
    let path = root.path().join("samples.sqlite");
    let history = History::new(&path);
    let _lock = history.try_lock()?.context("fixture lock missing")?;
    let s = Settings::parse(&format!("{REPORT}interfaces=ix0,igc3\n"))?;
    let now = time()?;
    let native = Appliance { partial: false };
    let mut cached = crate::collect_cached(&s, &native, now, None);
    summarize(&mut cached, &s, now);
    let reading = Sample {
        timestamp: now,
        metrics: cached.metrics.clone(),
    };
    history.store_with_cache(&s, &reading, &[], Some(&cached))?;
    let latest = report(&s, &history, now, false);
    assert!(latest.timeline.is_empty() && !latest.drives.is_empty());
    assert_eq!(latest.sources["sampler"], Availability::Present);
    let firmware = crate::firmware::cached(&s, &native, report(&s, &history, now, false), now);
    assert_eq!(firmware.inventory_status, Some(Availability::Present));
    assert_eq!(firmware.status, crate::firmware::Status::NotChecked);
    let changed = Settings::parse(&format!("{REPORT}interfaces=ix0\n"))?;
    let pending = report(&changed, &history, now, false);
    let firmware = crate::firmware::cached(&changed, &native, pending, now);
    assert_eq!(firmware.inventory_status, Some(Availability::Unavailable));
    assert_eq!(firmware.status, crate::firmware::Status::Failed);
    assert!(firmware.message.contains("Waiting for a hardware sample"));
    assert_eq!(
        latest.meta["sampling"]["interfaces"],
        json!(["ix0", "igc3"])
    );
    assert!(latest.capabilities.as_array().is_some_and(|rows| {
        rows.iter()
            .any(|value| value["id"] == "ecc" && value["health"] == "unknown")
            && rows
                .iter()
                .any(|value| value["id"] == "routing" && value["capability"] == "supported")
    }));
    assert!(
        report(&s, &history, now + SignedDuration::from_secs(181), false)
            .metrics
            .cpu
            .cores
            .is_empty()
    );
    assert!(
        report(&Settings::parse("")?, &history, now, false)
            .drives
            .is_empty()
    );
    let later = now + SignedDuration::from_secs(60);
    let next = Sample {
        timestamp: later,
        metrics: cached.metrics.clone(),
    };
    cached.meta["oversized"] = json!("x".repeat(300 * 1024));
    assert!(
        history
            .store_with_cache(&s, &next, &[], Some(&cached))
            .is_err()
    );
    assert_eq!(history.latest_timestamp(later)?, Some(now));
    assert_eq!(history.cached(later)?.map(|(time, _)| time), Some(now));
    Ok(())
}

#[test]
fn inventory_cache_revision_forces_recollection_after_collector_updates() -> Result<()> {
    let s = Settings::parse(REPORT)?;
    let now = time()?;
    let native = Appliance { partial: false };
    let mut stale = crate::collect_cached(&s, &native, now, None);
    stale.device_profile.id = Some("stale-profile".into());
    stale
        .meta
        .get_mut("inventory_scope")
        .and_then(Value::as_object_mut)
        .context("missing inventory scope")?
        .remove("revision");

    let refreshed = crate::collect_cached(
        &s,
        &native,
        now + SignedDuration::from_secs(1),
        Some(&stale),
    );
    assert_ne!(
        refreshed.device_profile.id.as_deref(),
        Some("stale-profile")
    );
    assert!(
        refreshed.meta["inventory_scope"]["revision"]
            .as_u64()
            .is_some_and(|revision| revision >= 2)
    );
    Ok(())
}

#[test]
fn thermal_confirmation_hysteresis_and_explicit_device_failures() -> Result<()> {
    let s = Settings::parse(REPORT)?;
    let now = time()?;
    let native = Appliance { partial: false };
    let mut first = collect(&s, &native, now, Collection::Sample);
    summarize(&mut first, &s, now);
    assert_eq!(first.summary.cpu.status, Health::Attention);
    assert_eq!(first.summary.nvme.status, Health::Critical);
    assert_eq!(
        first.summary.nvme.threshold_source.as_deref(),
        Some("device_reported")
    );
    let mut second = collect(&s, &native, now, Collection::Sample);
    crate::collect::summarize_sample(&mut second, &s, now, Some((&first.metrics, &first.summary)));
    assert_eq!(second.summary.cpu.status, Health::Warning);
    let mut third = collect(&s, &native, now, Collection::Sample);
    third.metrics.cpu.cores[0].temperature_c = 78.0;
    crate::collect::summarize_sample(
        &mut third,
        &s,
        now,
        Some((&second.metrics, &second.summary)),
    );
    assert_eq!(third.summary.cpu.status, Health::Warning);
    assert!(
        third
            .summary
            .findings
            .iter()
            .any(|finding| finding.contains("CPU temperature"))
    );
    let mut at_limit = collect(&s, &native, now, Collection::Sample);
    at_limit.metrics.cpu.cores[0].temperature_c = 105.0;
    at_limit
        .metrics
        .cpu
        .temperature_headroom_c
        .insert("0".into(), 0.0);
    summarize(&mut at_limit, &s, now);
    assert_eq!(at_limit.summary.cpu.status, Health::Critical);
    assert_eq!(
        at_limit.summary.cpu.threshold_source.as_deref(),
        Some("device_reported")
    );
    let mut recovery = collect(&s, &native, now, Collection::Sample);
    recovery.metrics.cpu.cores[0].temperature_c = 76.0;
    crate::collect::summarize_sample(
        &mut recovery,
        &s,
        now,
        Some((&third.metrics, &third.summary)),
    );
    assert_eq!(recovery.summary.cpu.status, Health::Ok);
    let mut idle_fan = collect(&s, &native, now, Collection::Sample);
    for fan in &mut idle_fan.metrics.fans {
        fan.rpm = 0;
        fan.activity = "stopped_or_idle".into();
    }
    summarize(&mut idle_fan, &s, now);
    assert_eq!(idle_fan.summary.fan.status, Health::Unknown);
    idle_fan.metrics.cpu.cores[0].temperature_c = 82.0;
    crate::collect::summarize_sample(
        &mut idle_fan,
        &s,
        now,
        Some((&first.metrics, &first.summary)),
    );
    assert_eq!(idle_fan.summary.fan.status, Health::Warning);
    Ok(())
}

#[test]
fn state_notices_deduplicate_flaps_without_suppressing_a_new_critical_state() -> Result<()> {
    use crate::collect::Snapshot;
    use crate::logging::plan_state_notice;
    let now = time()?;
    let mut healthy = Snapshot::new(now, None);
    healthy.summary.status = Health::Ok;
    let mut warning = Snapshot::new(now, None);
    warning.summary.status = Health::Warning;
    assert_eq!(
        plan_state_notice(Some(&healthy), &mut warning, now, true),
        Some((Health::Ok, Health::Warning))
    );
    assert_eq!(
        plan_state_notice(
            Some(&warning),
            &mut healthy,
            now + SignedDuration::from_secs(60),
            true
        ),
        Some((Health::Warning, Health::Ok))
    );
    assert_eq!(
        plan_state_notice(
            Some(&healthy),
            &mut warning,
            now + SignedDuration::from_secs(120),
            true
        ),
        None
    );
    warning.summary.status = Health::Critical;
    assert_eq!(
        plan_state_notice(
            Some(&healthy),
            &mut warning,
            now + SignedDuration::from_secs(120),
            true
        ),
        Some((Health::Ok, Health::Critical))
    );
    assert_eq!(
        plan_state_notice(
            Some(&warning),
            &mut healthy,
            now + SignedDuration::from_secs(360),
            true
        ),
        Some((Health::Critical, Health::Ok))
    );
    Ok(())
}

#[test]
fn unreadable_storage_returns_feed_failure_not_empty_success() -> Result<()> {
    let dir = tempdir()?;
    let path = dir.path().join("broken");
    std::fs::write(&path, "not a database")?;
    let s = Settings::parse("[general]\nenabled=1\nlocal_feed=1")?;
    assert_eq!(
        feed(&s, &History::new(&path), Local, time()?)["status"],
        "collector_failed"
    );
    Ok(())
}

#[test]
fn arbitrary_files_cannot_be_read_through_the_native_adapter() {
    use crate::platform::FreeBsd;
    let adapter = FreeBsd::new();
    assert!(matches!(
        adapter.tail("/etc/passwd"),
        Err(ReadError::Disallowed)
    ));
    assert!(matches!(
        adapter.command(Tool::Sysctl, &["-i", "dev.ix.0=1"]),
        Err(ReadError::Disallowed)
    ));
}

#[test]
fn package_owns_one_schedule_and_installation_does_not_restart_services() {
    let cron = include_str!("../../src/etc/cron.d/hardware-health");
    let entries: Vec<_> = cron
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .collect();
    assert_eq!(
        entries,
        ["* * * * * root /usr/local/opnsense/scripts/hardware-health/collect.sh --scheduled"]
    );
    let hook = include_str!("../../+POST_INSTALL");
    assert!(hook.contains("template reload OPNsense/HardwareHealth"));
    assert!(hook.contains("run configctl webgui restart"));
    assert!(
        !hook
            .lines()
            .filter(|line| !line.trim_start().starts_with("printf "))
            .any(|line| line.contains("restart"))
    );
}

#[test]
fn offline_package_root_does_not_initialize_the_host() -> Result<()> {
    let root = tempdir()?;
    let result = Command::new("/bin/sh")
        .arg(concat!(env!("CARGO_MANIFEST_DIR"), "/../+POST_INSTALL"))
        .env("PKG_ROOTDIR", root.path())
        .output()?;
    assert!(result.status.success());
    assert!(std::fs::read_dir(root.path())?.next().is_none());
    assert!(String::from_utf8_lossy(&result.stderr).contains("generate settings after boot"));
    Ok(())
}

fn uninstall_command(root: &Path) -> Command {
    let mut command = Command::new("/bin/sh");
    command
        .arg(concat!(env!("CARGO_MANIFEST_DIR"), "/../+POST_DEINSTALL"))
        .env("PKG_ROOTDIR", root)
        .env_remove("PKG_UPGRADE");
    command
}

fn uninstall(root: &Path) -> Result<Output> {
    Ok(uninstall_command(root).output()?)
}

fn uninstall_fixture(root: &Path) -> Result<()> {
    let config_dir = root.join("usr/local/etc");
    let history_dir = root.join("var/db/hardware-health");
    std::fs::create_dir_all(&config_dir)?;
    std::fs::create_dir_all(&history_dir)?;
    std::fs::set_permissions(&history_dir, std::fs::Permissions::from_mode(0o700))?;
    std::fs::write(config_dir.join("hardware-health.conf"), "enabled=1")?;
    for name in [
        "samples.sqlite",
        "samples.sqlite-journal",
        "samples.sqlite-wal",
        "samples.sqlite-shm",
        "sampler.lock",
    ] {
        let path = history_dir.join(name);
        std::fs::write(&path, "private")?;
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600))?;
    }
    Ok(())
}

#[test]
fn uninstall_and_upgrade_preserve_plugin_state() -> Result<()> {
    let root = tempdir()?;
    uninstall_fixture(root.path())?;
    let other = root.path().join("var/db/unrelated");
    std::fs::write(&other, "keep")?;
    let output = uninstall_command(root.path())
        .env("PKG_UPGRADE", "true")
        .output()?;
    assert!(output.status.success());
    assert!(
        root.path()
            .join("var/db/hardware-health/samples.sqlite")
            .exists()
    );
    assert!(
        root.path()
            .join("usr/local/etc/hardware-health.conf")
            .exists()
    );

    let output = uninstall(root.path())?;
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    assert_eq!(
        std::fs::read(root.path().join("var/db/hardware-health/samples.sqlite"))?,
        b"private"
    );
    assert_eq!(
        std::fs::read_to_string(root.path().join("usr/local/etc/hardware-health.conf"))?,
        "enabled=1"
    );
    assert_eq!(std::fs::read_to_string(other)?, "keep");
    assert!(uninstall(root.path())?.status.success());
    Ok(())
}

#[test]
fn runtime_rejects_symlinked_history_and_locks_without_following_them() -> Result<()> {
    let other_root = tempdir()?;
    let outside = tempdir()?;
    std::fs::create_dir_all(other_root.path().join("var/db"))?;
    std::fs::write(outside.path().join("samples.sqlite"), "keep")?;
    symlink(
        outside.path(),
        other_root.path().join("var/db/hardware-health"),
    )?;
    let linked = other_root
        .path()
        .join("var/db/hardware-health/samples.sqlite");
    assert!(History::new(&linked).latest(time()?).is_err());
    assert!(uninstall(other_root.path())?.status.success());
    assert_eq!(
        std::fs::read_to_string(outside.path().join("samples.sqlite"))?,
        "keep"
    );

    let lock_root = tempdir()?;
    uninstall_fixture(lock_root.path())?;
    let lock_dir = lock_root.path().join("var/db/hardware-health");
    let outside_file = outside.path().join("other-lock");
    std::fs::write(&outside_file, "keep")?;
    std::fs::remove_file(lock_dir.join("sampler.lock"))?;
    symlink(&outside_file, lock_dir.join("sampler.lock"))?;
    let samples = lock_dir.join("samples.sqlite");
    assert!(History::new(&samples).try_lock().is_err());
    assert!(uninstall(lock_root.path())?.status.success());
    assert!(lock_dir.join("samples.sqlite").exists());
    assert_eq!(std::fs::read_to_string(outside_file)?, "keep");
    Ok(())
}

#[test]
fn uninstall_leaves_in_flight_sampler_state_intact() -> Result<()> {
    let root = tempdir()?;
    uninstall_fixture(root.path())?;
    let path = root.path().join("var/db/hardware-health/samples.sqlite");
    let history = History::new(&path);
    let lock = history
        .try_lock()?
        .context("sampler is unexpectedly locked")?;
    assert!(uninstall(root.path())?.status.success());
    assert!(path.exists());
    drop(lock);
    assert!(path.exists());
    Ok(())
}
