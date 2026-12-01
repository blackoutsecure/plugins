use serde::{Deserialize, Serialize};

use crate::{
    config::DeviceProfileSelection,
    domain::Nic,
    firmware::{CWWK_DOWNLOADS, CWWK_SUPPORT},
    identity::FirmwareIdentity,
    providers::{PciDevice, Platform},
};

const DRIVE: &str = "https://drive.google.com/drive/folders/1mXD66LiTYzdEqDXu2x8rDTRT0v_-z8vJ";
const CWWK_SFP_PRODUCT: &str =
    "https://www.cwwkipc.com/products/multi-port-mini-pc/10gb-firewall/s6-n100/";
const CWWK_S3_PRODUCT: &str = "https://cwwk.com/products/cwwk-mini-pc-router-micro-firewall-appliance-2-x-10gbe-sfp-core-i5-1240p-opnsense-hardware-4-x-i226v-2-5gbe-lan-ports-console-com-router-os-ddr5-16gb-ram-512gb-nvme-ssd-copy";
const CWWK_FAN: &str =
    "https://cwwk.com/products/cpu-cooling-fan-compatible-with-block-chassis-mini-pc-firewall";
const DOCUMENTATION_BIOS: &str = "https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/191";
const DOCUMENTATION_DRIVERS: &str = "https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/176";
const INTEL_N100: &str = "https://www.intel.com/content/www/us/en/products/sku/231803/intel-processor-n100-6m-cache-up-to-3-40-ghz/specifications.html";

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct DeviceLink {
    pub label: String,
    pub url: String,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct FanProfile {
    pub physical_fan: Option<bool>,
    pub physical_evidence: String,
    pub cooling_mode: String,
    pub tachometer_requirement: String,
    pub replacement_url: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct DeviceProfile {
    pub id: Option<String>,
    pub name: Option<String>,
    pub selection: String,
    pub match_status: String,
    pub confidence: Option<String>,
    pub facts: Vec<String>,
    pub operating_conditions: Vec<String>,
    pub links: Vec<DeviceLink>,
    pub notes: Vec<String>,
    pub fan: Option<FanProfile>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ProfileKind {
    AdlnSfp2Plus2,
    NSeries4Plus2,
}

fn normalized<'a>(values: impl IntoIterator<Item = Option<&'a str>>) -> Vec<String> {
    values
        .into_iter()
        .flatten()
        .map(|value| value.trim().to_ascii_lowercase())
        .filter(|value| !value.is_empty())
        .collect()
}

fn automatic_kind(
    identity: &FirmwareIdentity,
    platform: &Platform,
    nics: &[Nic],
    pci: &[PciDevice],
) -> Option<ProfileKind> {
    let identifiers = normalized([
        identity.system_manufacturer.as_deref(),
        identity.system_product.as_deref(),
        identity.board_manufacturer.as_deref(),
        identity.board_product.as_deref(),
    ]);
    let cpu = normalized([platform.model.as_deref()]);
    let cwwk = identifiers.iter().any(|value| value.contains("cwwk"));
    let nseries = cpu.iter().any(|value| {
        value.contains("intel")
            && value
                .split(|character: char| !character.is_ascii_alphanumeric())
                .any(|token| matches!(token, "n100" | "n150" | "n200" | "n300" | "n305" | "n355"))
    });
    if !nseries {
        return None;
    }
    let igc = nics
        .iter()
        .filter(|nic| {
            nic.name.strip_prefix("igc").is_some_and(|unit| {
                !unit.is_empty() && unit.bytes().all(|byte| byte.is_ascii_digit())
            })
        })
        .count();
    let ix = nics
        .iter()
        .filter(|nic| {
            nic.name.strip_prefix("ix").is_some_and(|unit| {
                !unit.is_empty() && unit.bytes().all(|byte| byte.is_ascii_digit())
            })
        })
        .count();
    let i226 = pci
        .iter()
        .filter(|device| {
            device.vendor_id.as_deref() == Some("8086")
                && device.device_id.as_deref() == Some("125c")
        })
        .count();
    let sfp = pci
        .iter()
        .filter(|device| {
            device.vendor_id.as_deref() == Some("8086")
                && device.device_id.as_deref() == Some("10fb")
        })
        .count();
    if igc == 4 && ix == 2 && i226 == 4 && sfp == 2 {
        Some(ProfileKind::NSeries4Plus2)
    } else if cwwk && igc == 2 && ix == 2 && i226 == 2 && sfp == 2 {
        Some(ProfileKind::AdlnSfp2Plus2)
    } else {
        None
    }
}

fn profile_header(
    selection: DeviceProfileSelection,
    automatic: bool,
) -> (String, String, Option<String>) {
    (
        selection.as_str().into(),
        if automatic {
            "detected"
        } else {
            "administrator_selected"
        }
        .into(),
        Some(
            if automatic {
                "local_nseries_pci_and_network_match"
            } else {
                "administrator_selected"
            }
            .into(),
        ),
    )
}

fn adln_sfp(selection: DeviceProfileSelection, automatic: bool) -> DeviceProfile {
    let (selection, match_status, confidence) = profile_header(selection, automatic);
    DeviceProfile {
        id: Some("cwwk_adln_sfp_n100".into()),
        name: Some("CWWK CW-ADLN-SFP+ / S1 S2 S6 S8 N100: 2 x I226-V + 2 x 82599ES SFP+".into()),
        selection,
        match_status,
        confidence,
        facts: vec![
            "Google Drive board manual identifies the CW-ADLN-SFP+ S1/S2/S6/S8 family and two Intel I226-V LAN ports plus two Intel 82599ES SFP+ ports.".into(),
            "Intel Alder Lake-N N100: 4 efficient cores / 4 threads, up to 3.4 GHz, 6 W base power and 105 C junction limit.".into(),
            "Board manual: one DDR5-4800 SO-DIMM up to 48 GB, one M.2 2280 PCIe x1 NVMe slot, one SATA 3.0 port, HDMI, USB, audio and COM headers.".into(),
            "Network controllers use native FreeBSD igc for I226-V and ix for 82599ES. SFP DOM values are shown when ifconfig exposes them.".into(),
            "Board manual lists two CPU-FAN headers. Pinout: FAN_CTL2, FAN_TAC2, +12S and GND; header presence does not prove a fan is fitted.".into(),
            "PCB dimensions are 120 mm x 120 mm; power input is 12 V DC with a 5.5 mm x 2.5 mm jack.".into(),
        ],
        operating_conditions: vec![
            "The S1/S2/S6/S8 board manual states 0 to 60 C operating temperature and -40 to 80 C non-operating temperature at 5 to 95 percent non-condensing humidity. The plugin has no ambient sensor and does not turn this into an automatic alert.".into(),
            "Use current CPU temperature together with FreeBSD coretemp Tjmax/headroom. The profile does not change the administrator's 80 C warning or 95 C critical thresholds.".into(),
            "The 82599ES and I226-V do not expose a reliable onboard NIC temperature through these FreeBSD paths. SFP module temperature and optics values are informational and module-specific.".into(),
            "If a PCIe 82599ES card is not thermally coupled to the passive enclosure, confirm stable CPU/SFP temperatures and link counters under sustained traffic before relying on fanless operation.".into(),
        ],
        links: vec![
            DeviceLink {
                label: "CWWK S1/S2/S6/S8 shared support files".into(),
                url: DRIVE.into(),
            },
            DeviceLink {
                label: "CWWK S6 N100 2+2 SFP product page".into(),
                url: CWWK_SFP_PRODUCT.into(),
            },
            DeviceLink {
                label: "CWWK BIOS update guidance".into(),
                url: DOCUMENTATION_BIOS.into(),
            },
            DeviceLink {
                label: "CWWK driver catalog".into(),
                url: DOCUMENTATION_DRIVERS.into(),
            },
            DeviceLink {
                label: "Intel N100 specifications".into(),
                url: INTEL_N100.into(),
            },
        ],
        fan: Some(FanProfile {
            physical_fan: None,
            physical_evidence: "The 2+2 SFP product page is fanless/passive; headers alone do not prove a fan is fitted.".into(),
            cooling_mode: "passive_vendor_variant".into(),
            tachometer_requirement: "A native FreeBSD fan/RPM sysctl is required before activity can be reported.".into(),
            replacement_url: None,
        }),
        notes: vec![
            "This Drive folder is for a 2 LAN + 2 SFP board (four external network ports total). It is not evidence for a 4 x I226-V + 2 x SFP six-port board.".into(),
            "BIOS folder contains 20241126 and 20250612 2L+2SFP_4L ISO names. The newer filename is not a model approval or changelog; verify the displayed BIOS model, board revision, and installed version before flashing.".into(),
            "CWWK's 174-byte BIOS note says to unplug the NVMe SSD and use a Ventoy USB. The guide additionally requires a model confirmation screen, stable power, and no power interruption.".into(),
            "Intel_Ethernet, Chipset, Graphics, ME and Realtek archives are Windows/Windows Server packages. OPNsense uses native FreeBSD drivers and must not install them.".into(),
            "Selecting this profile is informational only; it never installs software or firmware and never authorizes flashing.".into(),
        ],
    }
}

fn nseries_4_plus_2(
    selection: DeviceProfileSelection,
    automatic: bool,
    platform: &Platform,
) -> DeviceProfile {
    let (selection, match_status, confidence) = profile_header(selection, automatic);
    DeviceProfile {
        id: Some("cwwk_nseries_6port".into()),
        name: Some("CWWK N-series 4 x I226-V + 2 x 82599ES SFP+ expansion chassis (board revision unverified)".into()),
        selection,
        match_status,
        confidence,
        facts: vec![
            format!(
                "Detected CPU: {}. The CWWK S3/F13-class platform is an Intel Alder Lake-N system; use the live CPU model and FreeBSD Tjmax rather than an assumed N100 value.",
                platform.model.as_deref().unwrap_or("not reported")
            ),
            "The CWWK six-port reference has four RJ45 ports and two 10GbE SFP+ ports. Confirm the physical layout on this appliance.".into(),
            "The reference 4+2 product class describes a PCIe x8 slot with x4 signal and an actively cooled aluminum chassis; topology alone does not verify this chassis.".into(),
            "I226-V uses FreeBSD igc and 82599ES uses FreeBSD ix. Matching controller IDs and interfaces do not confirm the manufacturer, motherboard revision or BIOS family.".into(),
            "The reference 4+2 mini-PC manual specifies a dual-heat-pipe turbo-fan assembly; verify the cooling fitted to this appliance.".into(),
            "The selected memory and storage options are observed through native memory/GEOM inventory, not assumed from this profile.".into(),
        ],
        operating_conditions: vec![
            "Use live FreeBSD coretemp Tjmax/headroom for the detected CPU. The profile leaves administrator thresholds unchanged.".into(),
            "If the appliance uses active cooling, confirm CPU fan RPM in its BIOS and keep airflow paths clear across the 82599ES card and CPU assembly.".into(),
            "Hardware Health reads a fan only when FreeBSD exposes a tachometer/RPM sysctl. A missing RPM MIB does not establish whether a physical fan is present.".into(),
            "Do not use the 2+2 CW-ADLN-SFP+ manual's 0 to 60 C range or 2x CPU-FAN pinout unless the physical board label identifies that board. The exact six-port board revision still needs confirmation.".into(),
        ],
        links: vec![
            DeviceLink {
                label: "CWWK S3 4+2 reference chassis (model unverified)".into(),
                url: CWWK_S3_PRODUCT.into(),
            },
            DeviceLink {
                label: "CWWK support".into(),
                url: CWWK_SUPPORT.into(),
            },
            DeviceLink {
                label: "CWWK downloads (verify the exact board)".into(),
                url: CWWK_DOWNLOADS.into(),
            },
            DeviceLink {
                label: "Official CWWK block-chassis fan".into(),
                url: CWWK_FAN.into(),
            },
        ],
        fan: Some(FanProfile {
            physical_fan: None,
            physical_evidence: "The reference chassis uses active cooling; this profile does not establish whether a fan is installed.".into(),
            cooling_mode: "reference_active_cooling".into(),
            tachometer_requirement: "Measured activity requires an attached FreeBSD ncthwm(4) driver and native dev.ncthwm.* RPM sysctl; otherwise the provider is not_exposed.".into(),
            replacement_url: Some(CWWK_FAN.into()),
        }),
        notes: vec![
            "The shared Drive BIOS files and manual explicitly target 2 x I226-V + 2 x SFP+. Do not use them for this six-port description without written, board-specific confirmation.".into(),
            "Auto-detection requires a recognized Intel N-series CPU, four I226-V PCI devices (8086:125c), two 82599ES PCI devices (8086:10fb), and four igc plus two ix interfaces. That confirms the running controller topology, not the manufacturer, motherboard revision or BIOS family.".into(),
            "Verify the physical port layout and board label before considering any download, and never flash from this profile.".into(),
            "CWWK lists a replacement fan for S3 block-chassis products; verify the actual chassis, bracket, connector pitch and fan size before ordering.".into(),
        ],
    }
}

pub fn resolve(
    selection: DeviceProfileSelection,
    identity: &FirmwareIdentity,
    platform: &Platform,
    nics: &[Nic],
    pci: &[PciDevice],
) -> DeviceProfile {
    let detected = automatic_kind(identity, platform, nics, pci);
    match selection {
        DeviceProfileSelection::Auto => match detected {
            Some(ProfileKind::AdlnSfp2Plus2) => adln_sfp(selection, true),
            Some(ProfileKind::NSeries4Plus2) => nseries_4_plus_2(selection, true, platform),
            None => DeviceProfile {
                selection: "auto".into(),
                match_status: "not_detected".into(),
                notes: vec![
                    "No verified CWWK N-series profile matched the live PCI controller and network-interface topology. Confirm the physical ports and board label before selecting one.".into(),
                ],
                ..Default::default()
            },
        },
        DeviceProfileSelection::CwwkAdlnSfpN100 => adln_sfp(selection, false),
        DeviceProfileSelection::CwwkNSeries6Port => nseries_4_plus_2(selection, false, platform),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn nic(name: &str) -> Nic {
        Nic {
            name: name.into(),
            status: "active".into(),
            media: None,
            counters: Default::default(),
            fault_deltas: Default::default(),
        }
    }

    fn identity() -> FirmwareIdentity {
        FirmwareIdentity {
            system_manufacturer: Some("CWWK".into()),
            system_product: Some("CW-ADLN-SFP+".into()),
            ..Default::default()
        }
    }

    fn platform() -> Platform {
        Platform {
            model: Some("Intel(R) N100".into()),
            ..Default::default()
        }
    }

    fn pci(interface: &str, device_id: &str) -> PciDevice {
        PciDevice {
            interface: interface.into(),
            vendor_id: Some("8086".into()),
            device_id: Some(device_id.into()),
            ..Default::default()
        }
    }

    #[test]
    fn verified_drive_family_and_unresolved_purchase_are_separate() {
        let two_plus_two = ["igc0", "igc1", "ix0", "ix1"].map(nic);
        let two_plus_two_pci = [
            pci("igc0", "125c"),
            pci("igc1", "125c"),
            pci("ix0", "10fb"),
            pci("ix1", "10fb"),
        ];
        let verified = resolve(
            DeviceProfileSelection::Auto,
            &identity(),
            &platform(),
            &two_plus_two,
            &two_plus_two_pci,
        );
        assert_eq!(verified.id.as_deref(), Some("cwwk_adln_sfp_n100"));
        assert_eq!(verified.match_status, "detected");

        let six_port = ["igc0", "igc1", "igc2", "igc3", "ix0", "ix1"].map(nic);
        let six_port_pci = [
            pci("igc0", "125c"),
            pci("igc1", "125c"),
            pci("igc2", "125c"),
            pci("igc3", "125c"),
            pci("ix0", "10fb"),
            pci("ix1", "10fb"),
        ];
        let n150 = Platform {
            model: Some("Intel(R) N150".into()),
            ..Default::default()
        };
        let purchase = resolve(
            DeviceProfileSelection::Auto,
            &FirmwareIdentity::default(),
            &n150,
            &six_port,
            &six_port_pci,
        );
        assert_eq!(purchase.id.as_deref(), Some("cwwk_nseries_6port"));
        assert_eq!(
            purchase.fan.as_ref().and_then(|fan| fan.physical_fan),
            None,
            "matching network topology does not establish a physical fan"
        );
        assert!(
            purchase
                .facts
                .iter()
                .all(|fact| !fact.to_ascii_lowercase().contains("owner confirmed"))
        );
        assert!(purchase.links.iter().any(|link| link.url == CWWK_SUPPORT));
        assert!(purchase.links.iter().any(|link| link.url == CWWK_DOWNLOADS));
        assert!(
            purchase
                .notes
                .iter()
                .any(|note| note.contains("Do not use"))
        );

        let absent = resolve(
            DeviceProfileSelection::Auto,
            &FirmwareIdentity::default(),
            &Platform::default(),
            &[],
            &[],
        );
        assert!(absent.id.is_none());
        assert_eq!(absent.match_status, "not_detected");
    }

    #[test]
    fn manual_selection_is_explicit_about_profile_scope() {
        let verified = resolve(
            DeviceProfileSelection::CwwkAdlnSfpN100,
            &FirmwareIdentity::default(),
            &Platform::default(),
            &[],
            &[],
        );
        assert_eq!(verified.selection, "cwwk_adln_sfp_n100");
        assert_eq!(verified.match_status, "administrator_selected");
        assert!(verified.facts.iter().any(|fact| fact.contains("82599ES")));

        let unresolved = resolve(
            DeviceProfileSelection::CwwkNSeries6Port,
            &FirmwareIdentity::default(),
            &Platform::default(),
            &[],
            &[],
        );
        assert_eq!(unresolved.selection, "cwwk_nseries_6port");
        assert_eq!(unresolved.match_status, "administrator_selected");
    }

    #[test]
    fn auto_detection_requires_exact_network_pci_topology() {
        let six_port = ["igc0", "igc1", "igc2", "igc3", "ix0", "ix1"].map(nic);
        let mut devices = vec![
            pci("igc0", "125c"),
            pci("igc1", "125c"),
            pci("igc2", "125c"),
            pci("ix0", "10fb"),
            pci("ix1", "10fb"),
        ];
        let platform = Platform {
            model: Some("Intel(R) N150".into()),
            ..Default::default()
        };
        let incomplete = resolve(
            DeviceProfileSelection::Auto,
            &FirmwareIdentity::default(),
            &platform,
            &six_port,
            &devices,
        );
        assert_eq!(incomplete.match_status, "not_detected");

        devices.push(pci("igc3", "125c"));
        devices.push(pci("igc4", "125c"));
        let excess = resolve(
            DeviceProfileSelection::Auto,
            &FirmwareIdentity::default(),
            &platform,
            &["igc0", "igc1", "igc2", "igc3", "igc4", "ix0", "ix1"].map(nic),
            &devices,
        );
        assert_eq!(excess.match_status, "not_detected");
    }
}
