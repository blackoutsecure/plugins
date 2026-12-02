use super::*;
use anyhow::{Context, Result};

#[test]
fn thermal_capability_uses_the_available_sources_diagnostic() -> Result<()> {
    let now: Timestamp = "2026-12-02T15:00:00Z".parse()?;
    let mut snapshot = Snapshot::new(now, None);
    snapshot.issue(
        "platform_thermal",
        Availability::NotExposed,
        "Temperature is not exposed on this platform",
    );
    snapshot
        .sources
        .insert("acpi".into(), Availability::Present);
    let rows = capabilities(&snapshot, Some(now), now);
    let thermal = rows
        .as_array()
        .context("missing capability array")?
        .iter()
        .find(|row| row["id"] == "thermal")
        .context("missing thermal capability")?;
    assert_eq!(thermal["capability"], "supported");
    assert!(thermal["reason"].is_null());
    assert_eq!(
        snapshot.sources["platform_thermal"],
        Availability::NotExposed
    );

    snapshot
        .sources
        .insert("acpi".into(), Availability::NotExposed);
    let rows = capabilities(&snapshot, Some(now), now);
    let thermal = rows
        .as_array()
        .context("missing capability array")?
        .iter()
        .find(|row| row["id"] == "thermal")
        .context("missing thermal capability")?;
    assert_eq!(thermal["capability"], "unsupported");
    assert_eq!(
        thermal["reason"],
        "Temperature is not exposed on this platform"
    );
    Ok(())
}

#[test]
fn pci_inventory_is_bounded_to_supported_network_controllers() -> Result<()> {
    let devices = pci_network(concat!(
        "igc0@pci0:2:0:0: class=0x020000 card=0x8086125c chip=0x125c8086 rev=0x04 hdr=0x00\n",
        "    vendor = 'Intel Corporation'\n",
        "    device = 'Ethernet Controller I226-V'\n",
        "ix0@pci0:3:0:0: class=0x020000 card=0x808610fb chip=0x10fb8086 rev=0x01 hdr=0x00\n",
        "    vendor = 'Intel Corporation'\n",
        "    device = '82599ES 10-Gigabit SFI/SFP+ Network Connection'\n",
        "hostb0@pci0:0:0:0: class=0x060000 card=0x80864610 chip=0x46108086 rev=0x00 hdr=0x00"
    ))?;
    assert_eq!(devices.len(), 2);
    assert_eq!(devices[0].interface, "igc0");
    assert_eq!(devices[0].vendor_id.as_deref(), Some("8086"));
    assert_eq!(devices[0].device_id.as_deref(), Some("125c"));
    assert_eq!(
        devices[1].device.as_deref(),
        Some("82599ES 10-Gigabit SFI/SFP+ Network Connection")
    );
    let tabbed = pci_network(
        "ix1@pci0:1:0:1:\tclass=0x020000 rev=0x01 hdr=0x00 vendor=0x8086 device=0x10fb subvendor=0xffff subdevice=0xffff\n    vendor     = 'Intel Corporation'\n    device     = '82599ES 10-Gigabit SFI/SFP+ Network Connection'\n    class      = network",
    )?;
    assert_eq!(tabbed[0].location, "pci0:1:0:1");
    assert_eq!(tabbed[0].device_id.as_deref(), Some("10fb"));
    Ok(())
}

#[test]
fn ata_health_result_never_publishes_serials_or_treats_sleep_as_healthy() -> Result<()> {
    let mut drives = disk_inventory(
        "Geom name: ada0\nMediasize: 1000\nident: PRIVATE-SERIAL\ndescr: SSD <sample>\n\
         Geom name: ada1\nMediasize: 13910\ndescr: HDD\nGeom name: vtbd0\nMediasize: 100",
    )?;
    let ssd = drives.first_mut().context("missing ATA SSD")?;
    ata_health(
        r#"{"smartctl":{"exit_status":0},"smart_status":{"passed":true},"temperature":{"current":40},"serial_number":"PRIVATE-SSD"}"#,
        ssd,
    )?;
    assert_eq!(ssd.health, Health::Ok);
    assert!(!serde_json::to_string(ssd)?.contains("PRIVATE"));
    let hdd = drives.get_mut(1).context("missing ATA HDD")?;
    ata_health(
        r#"{"smartctl":{"exit_status":8},"smart_status":{"passed":false},"ata_smart_attributes":{"table":[{"id":197,"raw":{"value":3}}]}}"#,
        hdd,
    )?;
    assert_eq!(hdd.health, Health::Critical);
    assert_eq!(hdd.counters.get("pending_sectors"), Some(&3));
    let sleep = r#"{"smartctl":{"exit_status":0,"messages":[{"string":"Device is in STANDBY mode, exit(0)"}]}}"#;
    assert!(matches!(
        ata_health(sleep, hdd),
        Err(ReadError::Unavailable)
    ));
    let denied =
        r#"{"smartctl":{"exit_status":2,"messages":[{"string":"Permission denied: PRIVATE"}]}}"#;
    assert!(matches!(
        ata_health(denied, hdd),
        Err(ReadError::PermissionDenied)
    ));
    assert!(matches!(
        ata_health("not JSON", hdd),
        Err(ReadError::InvalidOutput)
    ));
    assert_eq!(drives[2].health, Health::Unknown);
    Ok(())
}

#[test]
fn zfs_state_uses_reported_health_not_the_absence_of_errors() -> Result<()> {
    let pools = zfs_pools(
        r#"{"pools":{
      "alpha":{"state":"FAULTED","pool_guid":123,"vdevs":{"alpha":{"read_errors":8}}},
      "beta":{"state":"DEGRADED","error_count":3,"vdevs":{"beta":{"checksum_errors":6}}},
      "gamma":{"state":"ONLINE","error_count":0},
      "future":{"state":"UNRECOGNIZED"}
    }}"#,
    )?;
    let by_name = |name: &str| {
        pools
            .iter()
            .find(|pool| pool.name == name)
            .map(|pool| pool.health)
    };
    assert_eq!(by_name("alpha"), Some(Health::Critical));
    assert_eq!(by_name("beta"), Some(Health::Warning));
    assert_eq!(by_name("gamma"), Some(Health::Ok));
    assert_eq!(by_name("future"), Some(Health::Unknown));
    assert!(!serde_json::to_string(&pools)?.contains("pool_guid"));
    assert!(matches!(
        zfs_pools(r#"{"pools":{}}"#),
        Err(ReadError::NotExposed)
    ));
    Ok(())
}
