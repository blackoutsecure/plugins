use serde::{Deserialize, Serialize};

use crate::{
    collect::Snapshot,
    config::Settings,
    domain::{Availability, Identity},
    platform::{DMI_ARGS, Sources, Tool},
};

pub const NATIVE_FIELDS: &[(&str, &str, &str)] = &[
    ("smbios.bios.vendor", "BIOS Information", "Vendor"),
    ("smbios.bios.version", "BIOS Information", "Version"),
    ("smbios.bios.reldate", "BIOS Information", "Release Date"),
    ("smbios.bios.revision", "BIOS Information", "BIOS Revision"),
    ("smbios.system.maker", "System Information", "Manufacturer"),
    (
        "smbios.system.product",
        "System Information",
        "Product Name",
    ),
    ("smbios.system.version", "System Information", "Version"),
    ("smbios.system.sku", "System Information", "SKU Number"),
    ("smbios.system.family", "System Information", "Family"),
    (
        "smbios.planar.maker",
        "Base Board Information",
        "Manufacturer",
    ),
    (
        "smbios.planar.product",
        "Base Board Information",
        "Product Name",
    ),
    ("smbios.planar.version", "Base Board Information", "Version"),
];

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
pub struct FirmwareIdentity {
    pub conflicting_fields: bool,
    pub system_manufacturer: Option<String>,
    pub system_product: Option<String>,
    pub system_version: Option<String>,
    pub system_sku: Option<String>,
    pub system_family: Option<String>,
    pub board_manufacturer: Option<String>,
    pub board_product: Option<String>,
    pub board_revision: Option<String>,
    pub bios_vendor: Option<String>,
    pub bios_version: Option<String>,
    pub bios_date: Option<String>,
    pub bios_revision: Option<String>,
    pub firmware_revision: Option<String>,
    pub uefi_supported: Option<bool>,
}

fn useful(value: &str) -> Option<String> {
    let value = value.trim();
    if value.is_empty()
        || value.len() > 256
        || value.chars().any(char::is_control)
        || matches!(
            value.to_ascii_lowercase().as_str(),
            "unknown"
                | "none"
                | "not specified"
                | "not applicable"
                | "to be filled by o.e.m."
                | "to be filled by o.e.m"
                | "default string"
                | "system product name"
                | "system manufacturer"
        )
    {
        None
    } else {
        Some(value.into())
    }
}

impl FirmwareIdentity {
    pub fn from_rows(rows: &[Identity]) -> Self {
        let keys = [
            ("System Information", "Manufacturer"),
            ("System Information", "Product Name"),
            ("Base Board Information", "Manufacturer"),
            ("Base Board Information", "Product Name"),
            ("BIOS Information", "Vendor"),
            ("BIOS Information", "Version"),
            ("BIOS Information", "Release Date"),
        ];
        let conflicting_fields = keys.iter().any(|&(section, field)| {
            let values: std::collections::BTreeSet<_> = rows
                .iter()
                .filter(|row| row.section == section && row.field == field)
                .filter_map(|row| useful(&row.value))
                .map(|v| v.to_ascii_lowercase())
                .collect();
            values.len() > 1
        });
        let field = |section, field| {
            let mut values = rows
                .iter()
                .filter(|row| row.section == section && row.field == field)
                .filter_map(|row| useful(&row.value));
            let first = values.next()?;
            values
                .all(|value| value.eq_ignore_ascii_case(&first))
                .then_some(first)
        };
        Self {
            conflicting_fields,
            system_manufacturer: field("System Information", "Manufacturer"),
            system_product: field("System Information", "Product Name"),
            system_version: field("System Information", "Version"),
            system_sku: field("System Information", "SKU Number"),
            system_family: field("System Information", "Family"),
            board_manufacturer: field("Base Board Information", "Manufacturer"),
            board_product: field("Base Board Information", "Product Name"),
            board_revision: field("Base Board Information", "Version"),
            bios_vendor: field("BIOS Information", "Vendor"),
            bios_version: field("BIOS Information", "Version"),
            bios_date: field("BIOS Information", "Release Date"),
            bios_revision: field("BIOS Information", "BIOS Revision"),
            firmware_revision: field("BIOS Information", "Firmware Revision"),
            uefi_supported: field("BIOS Information", "UEFI supported").and_then(|v| {
                match v.as_str() {
                    "Yes" => Some(true),
                    "No" => Some(false),
                    _ => None,
                }
            }),
        }
    }
}

pub fn collect(out: &mut Snapshot, settings: &Settings, native: &impl Sources) {
    if let Some(names) = out.observed("smbios", native.command(Tool::Kenv, &["-q", "-N"])) {
        let names: std::collections::BTreeSet<_> = names.lines().collect();
        let mut native_present = false;
        let mut native_failed = false;
        for &(key, section, field) in NATIVE_FIELDS {
            if !names.contains(key) {
                continue;
            }
            match native.command(Tool::Kenv, &["-q", key]) {
                Ok(text) => {
                    if let Some(value) = useful(text.trim().trim_matches('"')) {
                        native_present = true;
                        out.board.push(Identity {
                            section: section.into(),
                            field: field.into(),
                            value,
                        });
                    }
                }
                Err(error) => {
                    if !native_failed {
                        out.observed::<String>("smbios", Err(error));
                        native_failed = true;
                    }
                }
            }
        }
        if !native_present && !native_failed {
            out.issue(
                "smbios",
                Availability::NotExposed,
                "Native SMBIOS identity is not exposed",
            );
        }
    }
    if !settings.dmidecode {
        out.issue(
            "dmidecode",
            Availability::Disabled,
            "Extended DMI identity reads are disabled",
        );
    } else if let Some(text) = out.observed("dmidecode", native.command(Tool::Dmi, DMI_ARGS)) {
        let mut section = "";
        let mut rows = Vec::new();
        for line in text.lines() {
            if !line.starts_with(char::is_whitespace) && !line.trim().is_empty() {
                section = match line {
                    "BIOS Information" | "Platform Firmware Information" => "BIOS Information",
                    "System Information"
                    | "Base Board Information"
                    | "Chassis Information"
                    | "Processor Information" => line,
                    _ => "",
                };
            }
            if section == "BIOS Information" && line.trim() == "UEFI is supported" {
                rows.push(Identity {
                    section: section.into(),
                    field: "UEFI supported".into(),
                    value: "Yes".into(),
                });
            }
            let Some((field, value)) = line.trim().split_once(": ") else {
                continue;
            };
            let field = match (section, field) {
                ("BIOS Information", "Platform Firmware Revision") => "BIOS Revision",
                ("BIOS Information", "Embedded Controller Firmware Revision") => {
                    "Firmware Revision"
                }
                _ => field,
            };
            if !section.is_empty()
                && [
                    "Vendor",
                    "Version",
                    "Release Date",
                    "Manufacturer",
                    "Product Name",
                    "Serial Number",
                    "Family",
                    "Type",
                    "Asset Tag",
                    "SKU Number",
                    "BIOS Revision",
                    "Firmware Revision",
                    "Socket Designation",
                    "Signature",
                    "External Clock",
                    "Max Speed",
                    "Current Speed",
                    "Core Count",
                    "Thread Count",
                ]
                .contains(&field)
                && let Some(value) = useful(value)
            {
                let value = if matches!(field, "Serial Number" | "Asset Tag") {
                    "[redacted]".into()
                } else {
                    value
                };
                rows.push(Identity {
                    section: section.into(),
                    field: field.into(),
                    value,
                });
            }
        }
        if rows.is_empty() {
            out.issue(
                "dmidecode",
                Availability::NotExposed,
                "No supported DMI identity fields are exposed",
            );
        }
        for row in rows {
            // Preserve conflicting native/DMI values; matching will refuse ambiguous fields.
            if !out.board.iter().any(|old| {
                old.section == row.section && old.field == row.field && old.value == row.value
            }) {
                out.board.push(row);
            }
        }
    }
    out.firmware_identity = FirmwareIdentity::from_rows(&out.board);
}

#[cfg(test)]
mod tests {
    use anyhow::Result;
    use jiff::Timestamp;

    use super::*;
    use crate::platform::ReadError;

    struct DmiOnly {
        modern: bool,
    }

    struct PartialNative {
        fail_read: bool,
    }

    impl Sources for PartialNative {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            assert!(tool.allows(args));
            match (tool, args) {
                (Tool::Kenv, ["-q", "-N"]) => Ok(
                    "smbios.bios.vendor\nsmbios.bios.revision\nsmbios.system.maker\nPRIVATE_NAME"
                        .into(),
                ),
                (Tool::Kenv, ["-q", "smbios.bios.vendor"]) if self.fail_read => {
                    Err(ReadError::Exit)
                }
                (Tool::Kenv, ["-q", "smbios.bios.vendor"]) => Ok("Example BIOS".into()),
                (Tool::Kenv, ["-q", "smbios.bios.revision"]) => Ok("5.27".into()),
                (Tool::Kenv, ["-q", "smbios.system.maker"]) => Ok("Example OEM".into()),
                _ => panic!("missing fields must not be queried"),
            }
        }
        fn devices(&self) -> Result<Vec<String>, ReadError> {
            panic!("no storage scan");
        }
        fn tail(&self, _: &str) -> Result<String, ReadError> {
            panic!("no log reads");
        }
    }

    impl Sources for DmiOnly {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            assert!(tool.allows(args));
            match (tool, args) {
                (Tool::Kenv, ["-q", "-N"]) => Ok(String::new()),
                (Tool::Dmi, ["-t", "0,1,2,3,4"]) => {
                    let fixture = "BIOS Information\n\tVendor: American Megatrends Inc.\n\tVersion: TEST011\n\
                    \tRelease Date: 08/01/2021\n\tBIOS Revision: 5.19\n\tFirmware Revision: 1.2\n\
                    \tCharacteristics:\n\t\tUEFI is supported\n\
                    System Information\n\tManufacturer: Protectli\n\tProduct Name: FW4B\n\
                    \tVersion: 1.0\n\tSKU Number: SKU-4\n\tFamily: Vault\n\tSerial Number: PRIVATE-SERIAL\n\tUUID: PRIVATE-UUID\n\
                    Base Board Information\n\tManufacturer: Protectli\n\tProduct Name: FW4B\n\tVersion: 2.0\n\
                    Processor Information\n\tVersion: Example CPU\n\tCore Count: 4";
                    Ok(if self.modern {
                        fixture
                            .replace("BIOS Information", "Platform Firmware Information")
                            .replace("\tBIOS Revision:", "\tPlatform Firmware Revision:")
                            .replace(
                                "\tFirmware Revision:",
                                "\tEmbedded Controller Firmware Revision:",
                            )
                    } else {
                        fixture.into()
                    })
                }
                _ => panic!("identity must not query unrelated sources"),
            }
        }
        fn devices(&self) -> Result<Vec<String>, ReadError> {
            panic!("no storage scan");
        }
        fn tail(&self, _: &str) -> Result<String, ReadError> {
            panic!("no log reads");
        }
    }

    #[test]
    fn extended_dmi_preserves_revision_sku_and_capability_without_sensitive_ids() -> Result<()> {
        let s = Settings::parse("[general]\ndmidecode=1")?;
        for modern in [false, true] {
            let mut snapshot = Snapshot::new(Timestamp::now(), Some(&s));
            collect(&mut snapshot, &s, &DmiOnly { modern });
            let id = &snapshot.firmware_identity;
            assert_eq!(id.system_product.as_deref(), Some("FW4B"));
            assert_eq!(id.system_sku.as_deref(), Some("SKU-4"));
            assert_eq!(id.system_version.as_deref(), Some("1.0"));
            assert_eq!(id.board_revision.as_deref(), Some("2.0"));
            assert_eq!(
                id.bios_version.as_deref(),
                Some("TEST011"),
                "modern={modern}"
            );
            assert_eq!(id.bios_date.as_deref(), Some("08/01/2021"));
            assert_eq!(id.bios_revision.as_deref(), Some("5.19"));
            assert_eq!(id.firmware_revision.as_deref(), Some("1.2"));
            assert_eq!(id.uefi_supported, Some(true));
            assert!(!serde_json::to_string(&snapshot)?.contains("PRIVATE-"));
        }
        Ok(())
    }

    #[test]
    fn missing_native_fields_do_not_mask_available_identity_or_actual_failures() -> Result<()> {
        let settings = Settings::parse("")?;
        for fail_read in [false, true] {
            let mut snapshot = Snapshot::new(Timestamp::now(), Some(&settings));
            collect(&mut snapshot, &settings, &PartialNative { fail_read });
            assert_eq!(
                snapshot.firmware_identity.system_manufacturer.as_deref(),
                Some("Example OEM")
            );
            assert_eq!(
                snapshot.firmware_identity.bios_revision.as_deref(),
                Some("5.27")
            );
            assert_eq!(
                snapshot.sources["smbios"],
                if fail_read {
                    Availability::CollectorFailed
                } else {
                    Availability::Present
                }
            );
            assert_eq!(
                snapshot.errors.iter().any(|issue| issue.source == "smbios"),
                fail_read
            );
            assert!(!serde_json::to_string(&snapshot)?.contains("PRIVATE_NAME"));
        }
        Ok(())
    }

    #[test]
    fn conflicting_or_placeholder_identity_is_not_silently_matched() {
        let rows = vec![
            Identity {
                section: "System Information".into(),
                field: "Manufacturer".into(),
                value: "To Be Filled By O.E.M.".into(),
            },
            Identity {
                section: "System Information".into(),
                field: "Product Name".into(),
                value: "Default string".into(),
            },
            Identity {
                section: "Base Board Information".into(),
                field: "Product Name".into(),
                value: "FW4B".into(),
            },
            Identity {
                section: "Base Board Information".into(),
                field: "Product Name".into(),
                value: "FW4B-r2".into(),
            },
            Identity {
                section: "BIOS Information".into(),
                field: "Version".into(),
                value: "v1\r\nbad".into(),
            },
        ];
        let id = FirmwareIdentity::from_rows(&rows);
        assert!(id.system_manufacturer.is_none());
        assert!(id.system_product.is_none());
        assert!(id.board_product.is_none());
        assert!(id.bios_version.is_none());
        assert!(id.conflicting_fields);
    }
}
