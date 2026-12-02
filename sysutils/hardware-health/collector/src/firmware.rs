use jiff::{Timestamp, civil::Date, tz::TimeZone};
use scraper::{Html, Selector};
use serde::Serialize;

use crate::{
    collect::Snapshot,
    config::{FirmwareCatalog, Settings},
    domain::{Availability, SourceError},
    identity::{self, FirmwareIdentity},
    platform::{Environment, Sources, Tool},
};

pub const CATALOG: &str = "https://kb.protectli.com/kb/bios-versions-for-the-vault/";
const DECISO_CATALOG: &str = "https://docs.opnsense.org/hardware/bios.html";
pub const CWWK_SUPPORT: &str = "https://cwwk.com/pages/contact";
pub const CWWK_DOWNLOADS: &str = "https://www.cwwkipc.com/technical-downloads/";
const fn request(url: &'static str) -> [&'static str; 16] {
    [
        "-q",
        "--fail",
        "--silent",
        "--show-error",
        "--proto",
        "=https",
        "--tlsv1.2",
        "--connect-timeout",
        "4",
        "--max-time",
        "8",
        "--max-filesize",
        "2097152",
        "--noproxy",
        "*",
        url,
    ]
}
pub const CATALOG_ARGS: &[&str] = &request(CATALOG);
pub const DECISO_ARGS: &[&str] = &request(DECISO_CATALOG);

impl FirmwareCatalog {
    fn label(self) -> &'static str {
        match self {
            Self::Auto => "Auto-detect",
            Self::Protectli => "Protectli AMI",
            Self::Dec4200 => "Deciso DEC4200",
            Self::Dec800 => "Deciso DEC800 / DEC3800 / DEC4000",
            Self::Dec700 => "Deciso DEC700 / DEC2700",
            Self::Dec600 => "Deciso DEC600 / DEC2600 2.5GbE (A8 v2 only)",
        }
    }

    fn section(self) -> Option<&'static str> {
        match self {
            Self::Dec4200 => Some("dec4200-series"),
            Self::Dec800 => Some("dec800-dec3800-dec4000-series"),
            Self::Dec700 => Some("dec700-and-dec2700-series"),
            Self::Dec600 => Some("dec600-and-dec2600-2-5gbe-series"),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    NotChecked,
    IdentityRequired,
    ManualReview,
    Unsupported,
    Current,
    UpdateAvailable,
    Failed,
}

#[derive(Debug, Serialize)]
pub struct Vendor {
    pub name: &'static str,
    pub website: &'static str,
    pub support: &'static str,
    pub firmware: &'static str,
}

#[derive(Debug, Serialize)]
pub struct Release {
    pub version: String,
    pub bios_date: String,
    pub released_at: String,
    pub notes: String,
    pub source: &'static str,
}

#[derive(Debug, Serialize)]
pub struct Check {
    pub status: Status,
    pub environment: Environment,
    pub checked_at: Option<Timestamp>,
    pub identity: FirmwareIdentity,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub inventory_status: Option<Availability>,
    #[serde(skip_serializing_if = "Option::is_none")]
    observation: Option<FirmwareObservation>,
    pub vendor: Option<Vendor>,
    pub latest: Option<Release>,
    pub message: String,
    pub recommended_catalog: Option<&'static str>,
    pub selected_catalog: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub support_vendors: Option<Vec<Vendor>>,
    pub errors: Vec<SourceError>,
}

#[derive(Debug, Serialize)]
struct FirmwareObservation {
    inventory_at: Timestamp,
    boot_method: Option<String>,
    booted_at: Option<Timestamp>,
}

pub fn vendor(identity: &FirmwareIdentity) -> Option<Vendor> {
    if identity.conflicting_fields {
        return None;
    }
    // The system OEM owns the firmware path, not AMI/Insyde/Phoenix or an OEM's board supplier.
    let name = identity
        .system_manufacturer
        .as_deref()
        .or(identity.board_manufacturer.as_deref())?;
    vendor_by_name(name)
}

fn vendor_by_name(name: &str) -> Option<Vendor> {
    let name = name.to_ascii_lowercase();
    let (name, website, support, firmware) = if name == "cwwk" {
        ("CWWK", "https://cwwk.com/", CWWK_SUPPORT, CWWK_DOWNLOADS)
    } else if name == "protectli" {
        (
            "Protectli",
            "https://protectli.com/",
            "https://kb.protectli.com/",
            CATALOG,
        )
    } else if is_deciso(&name) {
        (
            "Deciso",
            "https://www.deciso.com/",
            "https://docs.opnsense.org/",
            DECISO_CATALOG,
        )
    } else if name.starts_with("dell ") || name == "dell" {
        (
            "Dell",
            "https://www.dell.com/",
            "https://www.dell.com/support/home/",
            "https://www.dell.com/support/home/?app=drivers",
        )
    } else if name == "lenovo" {
        (
            "Lenovo",
            "https://www.lenovo.com/",
            "https://support.lenovo.com/",
            "https://support.lenovo.com/solutions/ht003029",
        )
    } else if name.starts_with("supermicro") {
        (
            "Supermicro",
            "https://www.supermicro.com/",
            "https://www.supermicro.com/en/support",
            "https://www.supermicro.com/en/support/resources/downloadcenter",
        )
    } else if name.starts_with("asustek") || name == "asus" {
        (
            "ASUS",
            "https://www.asus.com/",
            "https://www.asus.com/support/",
            "https://www.asus.com/support/download-center/",
        )
    } else if name.starts_with("asrock") {
        (
            "ASRock",
            "https://www.asrock.com/",
            "https://www.asrock.com/support/",
            "https://www.asrock.com/support/index.asp?cat=BIOS",
        )
    } else if name.starts_with("gigabyte") {
        (
            "GIGABYTE",
            "https://www.gigabyte.com/",
            "https://www.gigabyte.com/Support",
            "https://www.gigabyte.com/Support/Consumer/Download",
        )
    } else if matches!(name.as_str(), "hp" | "hewlett-packard") {
        (
            "HP",
            "https://www.hp.com/",
            "https://support.hp.com/",
            "https://support.hp.com/drivers",
        )
    } else if name == "hewlett packard enterprise" || name == "hpe" {
        (
            "HPE",
            "https://www.hpe.com/",
            "https://support.hpe.com/",
            "https://support.hpe.com/connect/s/softwaredrivers",
        )
    } else {
        return None;
    };
    Some(Vendor {
        name,
        website,
        support,
        firmware,
    })
}

fn support_vendors() -> Result<Vec<Vendor>, &'static str> {
    [
        "CWWK",
        "Protectli",
        "Deciso",
        "Dell",
        "Lenovo",
        "Supermicro",
        "ASUS",
        "ASRock",
        "GIGABYTE",
        "HP",
        "HPE",
    ]
    .into_iter()
    .map(|name| vendor_by_name(name).ok_or("A manufacturer support reference is missing."))
    .collect()
}

fn is_deciso(name: &str) -> bool {
    matches!(
        normalized(name).as_str(),
        "deciso" | "deciso b.v." | "deciso b.v"
    )
}

fn deciso_family(model: &str) -> Option<FirmwareCatalog> {
    match normalized(model).as_str() {
        "dec4200" | "dec4240" | "dec4280" => Some(FirmwareCatalog::Dec4200),
        "dec800" | "dec840" | "dec850" | "dec3800" | "dec3840" | "dec3842" | "dec3850"
        | "dec3852" | "dec3860" | "dec3862" | "dec4000" | "dec4020" | "dec4040" => {
            Some(FirmwareCatalog::Dec800)
        }
        "dec700" | "dec740" | "dec750" | "dec2700" | "dec2750" | "dec2752" | "dec2770" => {
            Some(FirmwareCatalog::Dec700)
        }
        // The DEC600/DEC2600 model alone cannot distinguish older 1GbE hardware.
        _ => None,
    }
}

fn protectli_model(identity: &FirmwareIdentity) -> Option<&str> {
    let board = identity
        .board_manufacturer
        .as_deref()
        .filter(|maker| maker.eq_ignore_ascii_case("protectli"))
        .and(identity.board_product.as_deref());
    identity
        .system_product
        .as_deref()
        .or(board)
        .filter(|model| {
            (1..=32).contains(&model.len()) && model.bytes().all(|c| c.is_ascii_alphanumeric())
        })
}

fn detect_catalog(vendor: Option<&Vendor>, identity: &FirmwareIdentity) -> Option<FirmwareCatalog> {
    match vendor?.name {
        "Protectli" => {
            let model = protectli_model(identity)?;
            let ami = identity
                .bios_vendor
                .as_deref()
                .is_some_and(|v| normalized(v).starts_with("american megatrends"));
            let board_conflicts = identity.board_manufacturer.as_deref().is_some_and(|v| {
                v.eq_ignore_ascii_case("protectli")
                    && identity
                        .board_product
                        .as_deref()
                        .is_some_and(|v| !v.eq_ignore_ascii_case(model))
            });
            (ami && !board_conflicts).then_some(FirmwareCatalog::Protectli)
        }
        "Deciso" => {
            let system = identity
                .system_manufacturer
                .as_deref()
                .filter(|maker| is_deciso(maker))
                .and(identity.system_product.as_deref());
            let board = identity
                .board_manufacturer
                .as_deref()
                .filter(|maker| is_deciso(maker))
                .and(identity.board_product.as_deref())
                .and_then(deciso_family);
            match system {
                Some(model) => {
                    deciso_family(model).filter(|&family| board.is_none_or(|b| b == family))
                }
                None => board,
            }
        }
        _ => None,
    }
}

pub fn run(settings: &Settings, native: &impl Sources, online: bool, now: Timestamp) -> Check {
    let mut snapshot = Snapshot::new(now, Some(settings));
    let environment = snapshot.collect_environment(native);
    identity::collect(&mut snapshot, settings, native);
    check(
        settings,
        native,
        snapshot.firmware_identity,
        environment,
        snapshot.errors,
        online,
        now,
    )
}

pub fn cached(
    settings: &Settings,
    native: &impl Sources,
    snapshot: Snapshot,
    now: Timestamp,
) -> Check {
    let inventory_status = snapshot.sources.get("sampler").copied();
    let environment =
        serde_json::from_value(snapshot.meta["environment"].clone()).unwrap_or_default();
    let errors = snapshot
        .errors
        .into_iter()
        .filter(|error| {
            matches!(
                error.source.as_str(),
                "smbios"
                    | "dmidecode"
                    | "virtualization"
                    | "sampler"
                    | "inventory"
                    | "boot_mode"
                    | "boot_time"
                    | "efi_secure_boot"
                    | "efi_setup_mode"
            )
        })
        .collect();
    let mut result = check(
        settings,
        native,
        snapshot.firmware_identity,
        environment,
        errors,
        false,
        now,
    );
    result.inventory_status = inventory_status;
    if let Some(status) = inventory_status.filter(|status| *status != Availability::Present) {
        result.status = Status::Failed;
        result.message = match status {
            Availability::Disabled => "Hardware sampling is disabled. Enable sampling to read saved firmware identity.",
            Availability::Unavailable | Availability::NotExposed =>
                "Waiting for a hardware sample using the current settings. Reload saved readings after the next sample.",
            _ => "The saved hardware sample is unavailable. Check collection diagnostics and reload saved readings.",
        }.into();
    }
    match support_vendors() {
        Ok(vendors) => result.support_vendors = Some(vendors),
        Err(message) => result.errors.push(SourceError {
            source: "firmware_support".into(),
            code: Availability::CollectorFailed,
            severity: crate::domain::Severity::Warning,
            message: message.into(),
        }),
    }
    result.observation = snapshot.meta["inventory_at"]
        .as_str()
        .and_then(|value| value.parse::<Timestamp>().ok())
        .filter(|&inventory_at| inventory_at <= now)
        .map(|inventory_at| FirmwareObservation {
            inventory_at,
            boot_method: snapshot.platform.boot_method,
            // A reboot after the inventory read does not belong on its timeline.
            booted_at: snapshot
                .metrics
                .resources
                .boot_epoch
                .and_then(|epoch| Timestamp::from_second(epoch).ok())
                .filter(|&booted_at| booted_at <= inventory_at),
        });
    result
}

fn check(
    settings: &Settings,
    native: &impl Sources,
    identity: FirmwareIdentity,
    environment: Environment,
    errors: Vec<SourceError>,
    online: bool,
    now: Timestamp,
) -> Check {
    let vendor = vendor(&identity);
    let identity_catalog = detect_catalog(vendor.as_ref(), &identity);
    let detected = (environment == Environment::Physical)
        .then_some(identity_catalog)
        .flatten();
    let selected = match settings.firmware_catalog {
        FirmwareCatalog::Auto => detected,
        source => Some(source),
    };
    let mut out = Check { status: Status::NotChecked, environment, checked_at: None, identity, inventory_status: None, observation: None, vendor, latest: None,
        message: "No online check has run. Only official catalog metadata is read; firmware is never downloaded or installed.".into(),
        recommended_catalog: detected.map(FirmwareCatalog::label),
        selected_catalog: selected.unwrap_or(FirmwareCatalog::Auto).label(), support_vendors: None,
        errors };
    if !online {
        if environment == Environment::Container {
            out.message = "This collector runs in a FreeBSD jail. SMBIOS and device identity can be inherited from the host; verify the host before using catalog guidance.".into();
        } else if environment == Environment::Virtual {
            out.message = "This is a virtual machine. Guest-reported firmware identity does not verify the physical host's BIOS; consult the host.".into();
        } else if environment == Environment::Unknown {
            out.message = "Virtualization status is unavailable. Verify whether this is a physical system before using its identity to select host firmware.".into();
        }
        return out;
    }
    out.checked_at = Some(now);
    if detected.is_none() && selected.is_none() && environment != Environment::Physical {
        out.status = Status::ManualReview;
        out.message = if environment == Environment::Container {
            "Jail-visible identity can be inherited from the host. Verify the host's hardware or select an official catalog for manual review."
        } else if environment == Environment::Virtual {
            "Guest-reported identity cannot verify the host's BIOS. Check the virtualization host or select an official catalog for manual review."
        } else {
            "Virtualization status is unavailable. Verify the system before using an identity-based firmware recommendation, or select an official catalog for manual review."
        }.into();
        return out;
    }
    let manual_deciso_preview =
        environment != Environment::Physical && settings.firmware_catalog.section().is_some();
    if out.identity.conflicting_fields && !manual_deciso_preview {
        out.status = Status::ManualReview;
        out.message = "Native SMBIOS and DMI report conflicting identity fields. Verify the OEM, board and installed firmware before choosing an update source.".into();
        return out;
    }
    if detected.is_some_and(|source| selected != Some(source)) {
        out.status = Status::ManualReview;
        out.message = "The selected catalog does not match the detected hardware. Choose Auto-detect or select the matching family in Settings.".into();
        return out;
    }
    if let Some(source) = selected.filter(|source| source.section().is_some()) {
        let result = native
            .command(Tool::FirmwareCatalog, DECISO_ARGS)
            .map_err(read_error)
            .and_then(|html| {
                deciso_release(&html, source, TimeZone::UTC.to_datetime(now).date())
                    .map_err(|message| (Availability::CollectorFailed, message.into()))
            });
        match result {
            Ok(release) => {
                out.status = Status::ManualReview;
                out.message = if environment == Environment::Container {
                    "Catalog information only. Jail-visible identity can be inherited from the host and does not establish the host appliance's BIOS."
                } else if environment == Environment::Virtual {
                    "Catalog information only. Guest-reported identity cannot verify the physical host's hardware or BIOS."
                } else if environment == Environment::Unknown {
                    "Catalog information only. Virtualization status is unavailable; verify the physical hardware before using this release."
                } else if source == FirmwareCatalog::Dec600 {
                    "Catalog information only. Verify that the appliance is the 2.5GbE variant with an A8 version 2 board; older 1GbE units are not supported."
                } else if detected != Some(source) {
                    "Catalog information only. The selected family could not be verified from local hardware identity."
                } else if out.identity.bios_version.is_none() {
                    "Catalog information only. The installed BIOS version was not available for comparison."
                } else if out.identity.bios_version.as_deref().is_some_and(|version| version.eq_ignore_ascii_case(&release.version)) {
                    out.status = Status::Current;
                    "The reported BIOS version matches the official catalog. This is not a hardware compatibility guarantee."
                } else {
                    "The catalog lists a different version. It does not establish whether the installed BIOS is older; verify the version and model with Deciso."
                }.into();
                if source == FirmwareCatalog::Dec600 && environment != Environment::Physical {
                    out.message.push_str(" Verify the 2.5GbE variant and A8 version 2 board; older 1GbE units are not supported.");
                }
                out.latest = Some(release);
            }
            Err((code, message)) => catalog_failure(&mut out, code, message),
        }
        return out;
    }
    let Some(vendor) = out.vendor.as_ref() else {
        out.status = Status::Unsupported;
        out.message = "No verified official catalog adapter for this OEM. Do not select firmware by BIOS chip vendor alone.".into();
        return out;
    };
    if vendor.name != "Protectli" {
        out.status = Status::Unsupported;
        out.message = if vendor.name == "Deciso" {
            "No supported Deciso family was verified. Select a catalog in Settings for manual review; confirm the exact model and board revision with Deciso."
        } else {
            "Official support links identified. Automated version matching is not supported for this OEM; use the exact model, SKU and board revision for manual review."
        }.into();
        return out;
    }
    let Some(model) = protectli_model(&out.identity) else {
        out.status = Status::IdentityRequired;
        out.message = "An exact system or motherboard model is required. Generic or ambiguous SMBIOS identity cannot be checked.".into();
        return out;
    };
    let Some(version) = out.identity.bios_version.as_deref() else {
        out.status = Status::IdentityRequired;
        out.message = "The installed BIOS version is missing or conflicting. Enable extended DMI reads if native SMBIOS does not expose it.".into();
        return out;
    };
    if identity_catalog != Some(FirmwareCatalog::Protectli) {
        out.status = Status::ManualReview;
        out.message = "Only unambiguous Protectli AMI firmware is matched by this adapter. coreboot, OEM variants and conflicting board models require manual review.".into();
        return out;
    }
    let html = match native.command(Tool::FirmwareCatalog, CATALOG_ARGS) {
        Ok(html) => html,
        Err(error) => {
            let (code, message) = read_error(error);
            catalog_failure(&mut out, code, message);
            return out;
        }
    };
    match catalog(
        &html,
        model,
        version,
        out.identity.bios_date.as_deref(),
        TimeZone::UTC.to_datetime(now).date(),
    ) {
        Ok((status, latest)) => {
            out.status = if environment == Environment::Physical {
                status
            } else {
                Status::ManualReview
            };
            out.latest = latest;
            out.message = if environment == Environment::Container {
                "Catalog information only. Jail-visible identity can be inherited from the host; verify the host hardware and BIOS."
            } else if environment == Environment::Virtual {
                "Catalog information only. Guest-reported identity cannot verify the physical host's hardware or BIOS."
            } else if environment == Environment::Unknown {
                "Catalog information only. Virtualization status is unavailable; verify the physical hardware before using this release."
            } else { match status {
                Status::Current => "Installed version matches the latest version listed in the official catalog. This is not a hardware compatibility guarantee.",
                Status::UpdateAvailable => "A newer BIOS/UEFI release is listed in the official catalog. Review the release notes and verify the exact hardware revision with the manufacturer.",
                _ => "The catalog could not establish a safe version comparison for this exact model and installed version. Manual review is required; this does not mean you are up to date.",
            }}.into();
        }
        Err(message) => {
            catalog_failure(&mut out, Availability::CollectorFailed, message.into());
        }
    }
    out
}

fn read_error(error: crate::platform::ReadError) -> (Availability, String) {
    let code = if matches!(error, crate::platform::ReadError::MissingCommand) {
        Availability::CommandNotInstalled
    } else {
        Availability::CollectorFailed
    };
    (code, format!("Official catalog could not be read: {error}"))
}

fn catalog_failure(out: &mut Check, code: Availability, message: String) {
    out.status = Status::Failed;
    out.errors.push(SourceError {
        source: "firmware_catalog".into(),
        code,
        severity: crate::domain::Severity::Warning,
        message: message.clone(),
    });
    out.message = message;
}

fn deciso_release(
    html: &str,
    source: FirmwareCatalog,
    today: Date,
) -> Result<Release, &'static str> {
    let section_id = source.section().ok_or("Invalid Deciso family")?;
    if html.len() > 2 * 1024 * 1024 {
        return Err("Official catalog exceeds the size limit");
    }
    let select = |value| Selector::parse(value).map_err(|_| "Invalid catalog parser");
    let section_pattern = format!("#{section_id}");
    let section_selector = select(&section_pattern)?;
    let document = Html::parse_document(html);
    let mut sections = document.select(&section_selector);
    let section = sections
        .next()
        .ok_or("Official Deciso family section is missing")?;
    if sections.next().is_some() {
        return Err("Official Deciso family section is ambiguous");
    }
    let headers = select("table thead th[colspan='2']")?;
    let notes = select("table tbody td[colspan='2']")?;
    let mut releases = section.select(&headers);
    let header = releases
        .next()
        .ok_or("Official Deciso release heading is missing")?;
    let mut notes_cells = section.select(&notes);
    let notes_cell = notes_cells
        .next()
        .ok_or("Official Deciso release notes are missing")?;
    if releases.next().is_some() || notes_cells.next().is_some() {
        return Err("Official Deciso release layout is ambiguous");
    }
    let heading = header.text().collect::<Vec<_>>().join(" ");
    let tokens: Vec<_> = heading.split_whitespace().collect();
    let [month_year, "Version", version] = tokens.as_slice() else {
        return Err("Official Deciso release heading changed");
    };
    let month = Date::strptime("%d-%m-%Y", format!("01-{month_year}"))
        .map_err(|_| "Official Deciso release month is invalid")?;
    if month > today
        || version.len() > 128
        || !version
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || b".-".contains(&c))
    {
        return Err("Official Deciso release metadata is invalid");
    }
    let paragraphs = select("p")?;
    let notes = notes_cell
        .select(&paragraphs)
        .map(|p| p.text().collect::<String>())
        .collect::<Vec<_>>()
        .join("\n");
    if notes.trim().is_empty() || notes.len() > 8192 {
        return Err("Official Deciso release notes are invalid");
    }
    Ok(Release {
        version: (*version).into(),
        bios_date: String::new(),
        released_at: month.strftime("%Y-%m").to_string(),
        notes,
        source: DECISO_CATALOG,
    })
}

fn normalized(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_ascii_lowercase()
}

fn catalog(
    html: &str,
    model: &str,
    installed: &str,
    installed_date: Option<&str>,
    today: Date,
) -> Result<(Status, Option<Release>), &'static str> {
    if html.len() > 2 * 1024 * 1024 {
        return Err("Official catalog exceeds the size limit");
    }
    let document = Html::parse_document(html);
    let selector = |value| Selector::parse(value).map_err(|_| "Invalid catalog parser");
    let tables = selector("table")?;
    let heads = selector("thead th")?;
    let rows = selector("tbody tr")?;
    let cells = selector("td")?;
    let mut latest = Vec::new();
    let mut previous = Vec::new();
    let mut current_tables = 0;
    let mut previous_tables = 0;
    for table in document.select(&tables) {
        let headings: Vec<_> = table
            .select(&heads)
            .map(|h| normalized(&h.text().collect::<String>()))
            .collect();
        let current = headings
            == [
                "model",
                "download link",
                "bios id",
                "notes",
                "bios date",
                "release date",
                "sha 256 hash (.bin file)",
            ];
        let historic = headings == ["model", "bios id", "notes", "release date"];
        current_tables += usize::from(current);
        previous_tables += usize::from(historic);
        if !current && !historic {
            continue;
        }
        for row in table.select(&rows) {
            let values: Vec<_> = row
                .select(&cells)
                .map(|cell| {
                    cell.text()
                        .collect::<Vec<_>>()
                        .join(" ")
                        .split_whitespace()
                        .collect::<Vec<_>>()
                        .join(" ")
                })
                .collect();
            if values.len() != headings.len() {
                return Err("Official catalog table layout changed");
            }
            if normalized(&values[0]) != normalized(model) {
                continue;
            }
            if current {
                latest.push(values);
            } else {
                previous.push(values);
            }
        }
    }
    if current_tables != 1 || previous_tables != 1 {
        return Err("Official catalog tables are missing or ambiguous");
    }
    if latest.len() != 1 {
        return Ok((Status::ManualReview, None));
    }
    let row = &latest[0];
    if row[2].is_empty() || row[2].len() > 128 || row[3].len() > 8192 {
        return Err("Official release metadata is invalid");
    }
    let date = |text: &str| Date::strptime("%B %d, %Y", text).ok();
    let Some(released_at) = date(&row[5]).filter(|date| *date <= today) else {
        return Ok((Status::ManualReview, None));
    };
    let release = Release {
        version: row[2].clone(),
        bios_date: row[4].clone(),
        released_at: released_at.to_string(),
        notes: format!(
            "{}\n\nManufacturer catalog notes for {} only. Other model, board revision, NIC and firmware-family restrictions may apply. Read the official source page before making any change. This plugin provides no download or installation action.",
            row[3], row[0]
        ),
        source: CATALOG,
    };
    let bios_date = |text| {
        Date::strptime("%m/%d/%Y", text)
            .ok()
            .or_else(|| Date::strptime("%Y-%m-%d", text).ok())
    };
    let current_bios_date = installed_date.and_then(bios_date);
    let latest_bios_date = bios_date(&row[4]);
    if normalized(&row[1]).contains("hardware revision")
        || current_bios_date.is_none()
        || latest_bios_date.is_none()
        || latest_bios_date.is_some_and(|date| date > released_at)
        || current_bios_date > latest_bios_date
    {
        return Ok((Status::ManualReview, Some(release)));
    }
    let status = if normalized(installed) == normalized(&release.version) {
        if current_bios_date == latest_bios_date {
            Status::Current
        } else {
            Status::ManualReview
        }
    } else {
        let matched: Vec<_> = previous
            .iter()
            .filter(|row| normalized(&row[1]) == normalized(installed))
            .collect();
        if !matched.is_empty()
            && matched
                .iter()
                .all(|row| date(&row[3]).is_some_and(|date| date < released_at))
        {
            Status::UpdateAvailable
        } else {
            Status::ManualReview
        }
    };
    Ok((status, Some(release)))
}

#[cfg(test)]
mod tests {
    use std::cell::Cell;

    use anyhow::{Context, Result};

    use super::*;
    use crate::platform::{FreeBsd, ReadError};

    // Minimal structural fixture, not a copied vendor page.
    const HTML: &str = r#"<table><thead><tr>
        <th>Model</th><th>Download Link</th><th>BIOS ID</th><th>Notes</th>
        <th>BIOS Date</th><th>Release Date</th><th>SHA 256 Hash (.bin file)</th>
        </tr></thead><tbody><tr>
        <td><a href="https://protectli.com/product/fw4b">FW4B</a></td>
        <td><a href="https://invalid.example/never-download.zip">image</a></td>
        <td>TEST020</td><td>Security fix &amp; compatibility improvements</td>
        <td>09/09/2024</td><td>October 03, 2024</td><td>unused</td>
        </tr></tbody></table>
        <table><thead><tr><th>Model</th><th>BIOS ID</th><th>Notes</th><th>Release Date</th></tr></thead>
        <tbody><tr><td>FW4B</td><td>TEST011</td><td>Old release</td><td>August 31, 2021</td></tr></tbody></table>"#;

    fn now() -> Result<Timestamp> {
        Ok("2026-03-04T12:00:00Z".parse()?)
    }

    fn catalog(
        html: &str,
        model: &str,
        installed: &str,
        installed_date: Option<&str>,
        today: Date,
    ) -> Result<(Status, Option<Release>)> {
        super::catalog(html, model, installed, installed_date, today).map_err(anyhow::Error::msg)
    }

    struct Fixture {
        requests: Cell<u32>,
        coreboot: bool,
        fail: bool,
        environment: &'static str,
    }

    fn deciso_html(source: FirmwareCatalog, version: &str) -> String {
        format!(
            r#"<section id="{}"><table><thead><tr><th colspan="2"><p><strong>01-2026</strong> Version {version}</p></th></tr></thead>
            <tbody><tr><td><a href="https://invalid.example/never-download.zip">Archive</a></td><td>checksum</td></tr>
            <tr><td colspan="2"><ul><li><p>Example release note</p></li></ul></td></tr></tbody></table></section>"#,
            source.section().unwrap_or_default()
        )
    }

    impl Sources for Fixture {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            assert!(tool.allows(args));
            match (tool, args) {
                (Tool::Sysctl, crate::platform::SYSTEM_IDENTITY) => {
                    Ok(format!("hw.model: Example CPU\nkern.vm_guest: {}", self.environment))
                }
                (Tool::Kenv, ["-q", "-N"]) => Ok(
                    "smbios.system.maker\nsmbios.planar.maker\nsmbios.system.product\n\
                     smbios.planar.product\nsmbios.bios.vendor\nsmbios.bios.version\nsmbios.bios.reldate"
                        .into(),
                ),
                (Tool::Kenv, ["-q", key]) => match *key {
                    "smbios.system.maker" | "smbios.planar.maker" => Ok("Protectli".into()),
                    "smbios.system.product" | "smbios.planar.product" => Ok("FW4B".into()),
                    "smbios.bios.vendor" => Ok(if self.coreboot {
                        "coreboot"
                    } else {
                        "American Megatrends Inc."
                    }
                    .into()),
                    "smbios.bios.version" => Ok("TEST011".into()),
                    "smbios.bios.reldate" => Ok("08/01/2021".into()),
                    _ => Err(ReadError::NotExposed),
                },
                (Tool::FirmwareCatalog, args) => {
                    self.requests.set(self.requests.get() + 1);
                    if self.fail {
                        Err(ReadError::Timeout)
                    } else if args == DECISO_ARGS {
                        Ok(deciso_html(FirmwareCatalog::Dec700, "TEST020")
                            + &deciso_html(FirmwareCatalog::Dec600, "2"))
                    } else {
                        Ok(HTML.into())
                    }
                }
                _ => panic!("unexpected source read: {tool:?}"),
            }
        }
        fn devices(&self) -> Result<Vec<String>, ReadError> {
            panic!("no storage scan during firmware check");
        }
        fn tail(&self, _: &str) -> Result<String, ReadError> {
            panic!("no log reads during firmware check");
        }
    }

    #[test]
    fn cached_firmware_reports_only_boot_evidence_at_the_inventory_read() -> Result<()> {
        let settings = Settings::parse("[general]\nfirmware_online=1\n")?;
        let native = Fixture {
            requests: Cell::new(0),
            coreboot: false,
            fail: false,
            environment: "none",
        };
        let now = now()?;
        let inventory_at = Timestamp::from_second(now.as_second() - 60)?;
        for (boot, expected) in [
            (now.as_second() - 3600, true),
            (now.as_second() - 30, false),
        ] {
            let mut snapshot = Snapshot::new(now, Some(&settings));
            snapshot.meta["inventory_at"] = serde_json::json!(inventory_at);
            snapshot.platform.boot_method = Some("UEFI".into());
            snapshot.metrics.resources.boot_epoch = Some(boot);
            let result = cached(&settings, &native, snapshot, now);
            let observation = result
                .observation
                .as_ref()
                .context("expected cached firmware evidence")?;
            assert_eq!(observation.inventory_at, inventory_at);
            assert_eq!(observation.boot_method.as_deref(), Some("UEFI"));
            assert_eq!(observation.booted_at.is_some(), expected);
            let cwwk = result
                .support_vendors
                .as_ref()
                .and_then(|vendors| vendors.iter().find(|vendor| vendor.name == "CWWK"))
                .context("missing CWWK support reference")?;
            assert_eq!(cwwk.support, CWWK_SUPPORT);
            assert_eq!(cwwk.firmware, CWWK_DOWNLOADS);
        }
        let disabled = Settings::parse("[general]\nfirmware_online=0\n")?;
        let result = cached(&disabled, &native, Snapshot::new(now, Some(&disabled)), now);
        assert!(
            result
                .support_vendors
                .as_ref()
                .is_some_and(|vendors| vendors.iter().any(|vendor| vendor.name == "CWWK")),
            "local manufacturer links do not depend on online checks"
        );
        assert_eq!(
            native.requests.get(),
            0,
            "cached evidence must not query a catalog"
        );
        Ok(())
    }

    #[test]
    fn cached_firmware_reports_missing_sample_without_claiming_detection() -> Result<()> {
        let settings = Settings::parse("")?;
        let native = Fixture {
            requests: Cell::new(0),
            coreboot: false,
            fail: false,
            environment: "none",
        };
        let now = now()?;
        for (availability, message) in [
            (Availability::Unavailable, "Waiting for a hardware sample"),
            (Availability::NotExposed, "Waiting for a hardware sample"),
            (Availability::Disabled, "sampling is disabled"),
            (Availability::CollectorFailed, "sample is unavailable"),
        ] {
            let mut snapshot = Snapshot::new(now, Some(&settings));
            snapshot.sources.insert("sampler".into(), availability);
            let result = cached(&settings, &native, snapshot, now);
            assert_eq!(result.status, Status::Failed);
            assert_eq!(result.inventory_status, Some(availability));
            assert!(result.message.contains(message));
            assert!(result.observation.is_none());
            assert!(result.recommended_catalog.is_none());
        }
        assert_eq!(native.requests.get(), 0);
        Ok(())
    }

    #[test]
    fn deciso_catalog_sections_are_isolated_and_require_recognized_markup() -> Result<()> {
        let families = [
            (FirmwareCatalog::Dec4200, "1.0.1"),
            (FirmwareCatalog::Dec800, "2.0.2"),
            (FirmwareCatalog::Dec700, "3.0-A10.3"),
            (FirmwareCatalog::Dec600, "4"),
        ];
        let html: String = families
            .iter()
            .map(|&(family, version)| deciso_html(family, version))
            .collect();
        let today = TimeZone::UTC.to_datetime(now()?).date();
        for (family, version) in families {
            let result = deciso_release(&html, family, today).map_err(anyhow::Error::msg)?;
            assert_eq!(result.version, version);
            assert_eq!(result.released_at, "2026-01");
            assert!(!serde_json::to_string(&result)?.contains("never-download"));
            assert!(deciso_release(&html.repeat(2), family, today).is_err());
            assert!(deciso_release(&html.replace("Version", "Release"), family, today).is_err());
        }
        Ok(())
    }

    #[test]
    fn automatic_and_manual_catalog_choices_respect_hardware() -> Result<()> {
        let native = Fixture {
            requests: Cell::new(0),
            coreboot: false,
            fail: false,
            environment: "none",
        };
        let identity = |model: &str, version: &str| FirmwareIdentity {
            system_manufacturer: Some("Deciso B.V.".into()),
            system_product: Some(model.into()),
            bios_version: Some(version.into()),
            ..Default::default()
        };
        let check_with = |config, hardware, online| -> Result<Check> {
            Ok(check(
                &Settings::parse(config)?,
                &native,
                hardware,
                Environment::Physical,
                vec![],
                online,
                now()?,
            ))
        };
        let result = check_with("", identity("DEC2750", "TEST020"), false)?;
        assert_eq!(
            result.recommended_catalog,
            Some(FirmwareCatalog::Dec700.label())
        );
        assert_eq!(result.selected_catalog, FirmwareCatalog::Dec700.label());
        assert_eq!(result.status, Status::NotChecked);
        assert_eq!(
            check_with(
                "[general]\nfirmware_catalog=dec4200\nfirmware_online=1",
                identity("DEC2750", "TEST020"),
                true
            )?
            .status,
            Status::ManualReview
        );
        assert_eq!(
            check_with(
                "[general]\nfirmware_online=1",
                identity("DEC2600", "2"),
                true
            )?
            .status,
            Status::Unsupported
        );
        assert_eq!(
            check_with(
                "[general]\nfirmware_online=1",
                identity("DEC27500", "TEST020"),
                true
            )?
            .status,
            Status::Unsupported
        );
        assert_eq!(native.requests.get(), 0);
        assert_eq!(
            check_with(
                "[general]\nfirmware_online=1",
                identity("DEC2750", "TEST020"),
                true
            )?
            .status,
            Status::Current
        );
        let different = check_with(
            "[general]\nfirmware_online=1",
            identity("DEC2750", "TEST999"),
            true,
        )?;
        assert_eq!(different.status, Status::ManualReview);
        assert!(different.latest.is_some());
        let restricted = check_with(
            "[general]\nfirmware_catalog=dec600\nfirmware_online=1",
            identity("DEC2600", "2"),
            true,
        )?;
        assert_eq!(restricted.status, Status::ManualReview);
        assert!(restricted.message.contains("older 1GbE units"));
        assert!(restricted.recommended_catalog.is_none() && restricted.latest.is_some());
        assert_eq!(native.requests.get(), 3);
        assert!(Settings::parse("[general]\nfirmware_catalog=https://example.org").is_err());
        Ok(())
    }

    #[test]
    fn catalog_request_requires_action_not_legacy_setting() -> Result<()> {
        let native = Fixture {
            requests: Cell::new(0),
            coreboot: false,
            fail: false,
            environment: "none",
        };
        assert!(Settings::parse("[general]\nfirmware_system_check=1").is_err());
        let enabled = Settings::parse("[general]\nfirmware_online=1")?;
        assert_eq!(
            run(&enabled, &native, false, now()?).status,
            Status::NotChecked
        );
        assert_eq!(native.requests.get(), 0);
        for config in [
            "",
            "[general]\nfirmware_online=0",
            "[general]\nfirmware_online=1",
        ] {
            let check = run(&Settings::parse(config)?, &native, true, now()?);
            assert_eq!(check.status, Status::UpdateAvailable);
            let json = serde_json::to_string(&check)?;
            assert!(!json.contains("never-download"));
            assert!(!json.contains("check_opnsense"));
            assert!(
                check
                    .latest
                    .context("missing release")?
                    .notes
                    .contains("Security fix & compatibility")
            );
        }
        assert_eq!(native.requests.get(), 3);
        Ok(())
    }

    #[test]
    fn family_and_catalog_errors_never_claim_up_to_date() -> Result<()> {
        let enabled = Settings::parse("[general]\nfirmware_online=1\n")?;
        let mut native = Fixture {
            requests: Cell::new(0),
            coreboot: true,
            fail: false,
            environment: "none",
        };
        assert_eq!(
            run(&enabled, &native, true, now()?).status,
            Status::ManualReview
        );
        assert_eq!(native.requests.get(), 0);
        native.coreboot = false;
        native.fail = true;
        let failed = run(&enabled, &native, true, now()?);
        assert_eq!(failed.status, Status::Failed);
        assert!(failed.latest.is_none());
        assert!(failed.errors.iter().any(|e| e.source == "firmware_catalog"));
        Ok(())
    }

    #[test]
    fn guest_identity_never_verifies_host_firmware_but_manual_catalogs_remain_available()
    -> Result<()> {
        let mut native = Fixture {
            requests: Cell::new(0),
            coreboot: false,
            fail: false,
            environment: "generic",
        };
        let automatic = Settings::parse("[general]\nfirmware_online=1")?;
        let identity = run(&automatic, &native, false, now()?);
        assert_eq!(identity.environment, Environment::Virtual);
        assert!(identity.recommended_catalog.is_none());
        let result = run(&automatic, &native, true, now()?);
        assert_eq!(result.status, Status::ManualReview);
        assert!(result.message.contains("Guest-reported identity"));
        assert_eq!(native.requests.get(), 0);
        let jailed = check(
            &automatic,
            &native,
            FirmwareIdentity::default(),
            Environment::Container,
            vec![],
            false,
            now()?,
        );
        assert_eq!(jailed.status, Status::NotChecked);
        assert!(jailed.message.contains("FreeBSD jail"));

        let manual = Settings::parse("[general]\nfirmware_catalog=protectli\nfirmware_online=1")?;
        let result = run(&manual, &native, true, now()?);
        assert_eq!(result.status, Status::ManualReview);
        assert!(result.latest.is_some());
        assert!(result.message.contains("physical host"));
        assert_eq!(native.requests.get(), 1);

        let manual_deciso =
            Settings::parse("[general]\nfirmware_catalog=dec700\nfirmware_online=1")?;
        let result = run(&manual_deciso, &native, true, now()?);
        assert_eq!(result.status, Status::ManualReview);
        assert!(result.latest.is_some());
        assert!(result.message.contains("physical host"));
        assert_eq!(native.requests.get(), 2);
        let conflict = check(
            &manual_deciso,
            &native,
            FirmwareIdentity {
                conflicting_fields: true,
                ..Default::default()
            },
            Environment::Virtual,
            vec![],
            true,
            now()?,
        );
        assert_eq!(conflict.status, Status::ManualReview);
        assert!(conflict.latest.is_some());
        assert_eq!(native.requests.get(), 3);

        native.environment = "unknown";
        let unknown = run(&automatic, &native, true, now()?);
        assert_eq!(unknown.environment, Environment::Unknown);
        assert_eq!(unknown.status, Status::ManualReview);
        assert!(unknown.recommended_catalog.is_none());
        assert_eq!(native.requests.get(), 3);
        let unknown_manual = run(&manual_deciso, &native, true, now()?);
        assert_eq!(unknown_manual.status, Status::ManualReview);
        assert!(unknown_manual.latest.is_some());
        assert!(unknown_manual.message.contains("Virtualization status"));
        assert_eq!(native.requests.get(), 4);
        let restricted = run(
            &Settings::parse("[general]\nfirmware_catalog=dec600\nfirmware_online=1")?,
            &native,
            true,
            now()?,
        );
        assert_eq!(restricted.status, Status::ManualReview);
        assert!(restricted.message.contains("Virtualization status"));
        assert!(restricted.message.contains("older 1GbE units"));
        assert_eq!(native.requests.get(), 5);
        Ok(())
    }

    #[test]
    fn version_date_and_exact_model_must_match_known_catalog_entries() -> Result<()> {
        let today = TimeZone::UTC.to_datetime(now()?).date();
        let compare = |model, version, date| catalog(HTML, model, version, date, today);
        assert_eq!(
            compare("FW4B", "TEST020", Some("09/09/2024"))?.0,
            Status::Current
        );
        assert_eq!(
            compare("FW4B", "TEST011", Some("08/01/2021"))?.0,
            Status::UpdateAvailable
        );
        for (model, version, date) in [
            ("FW4B", "TEST009", Some("08/01/2020")), // Unknown version, not an ordered number.
            ("FW4B", "TEST099", Some("08/01/2025")), // Newer/custom firmware.
            ("FW4B", "TEST020", Some("08/01/2024")), // Same version, different build.
            ("FW4B", "TEST020", None),
            ("FW4B-r2", "TEST011", Some("08/01/2021")),
            ("FW4", "TEST011", Some("08/01/2021")),
        ] {
            assert_eq!(compare(model, version, date)?.0, Status::ManualReview);
        }
        Ok(())
    }

    #[test]
    fn changed_duplicate_or_revision_dependent_catalogs_fail_closed() -> Result<()> {
        let today = TimeZone::UTC.to_datetime(now()?).date();
        assert!(
            catalog(
                "<html>sign in</html>",
                "FW4B",
                "TEST020",
                Some("09/09/2024"),
                today
            )
            .is_err()
        );
        assert!(
            catalog(
                &HTML.repeat(2),
                "FW4B",
                "TEST020",
                Some("09/09/2024"),
                today
            )
            .is_err()
        );
        let revised = HTML.replace(">image<", ">Use a vendor tool due to hardware revisions<");
        assert_eq!(
            catalog(&revised, "FW4B", "TEST020", Some("09/09/2024"), today)?.0,
            Status::ManualReview
        );
        let renamed = HTML.replace(">BIOS ID<", ">BIOS release<");
        assert!(catalog(&renamed, "FW4B", "TEST020", Some("09/09/2024"), today).is_err());
        Ok(())
    }

    #[test]
    fn system_oem_takes_precedence_over_board_or_bios_supplier() {
        let mut identity = FirmwareIdentity {
            system_manufacturer: Some("Dell Inc.".into()),
            board_manufacturer: Some("ASUSTeK COMPUTER INC.".into()),
            bios_vendor: Some("American Megatrends".into()),
            ..Default::default()
        };
        assert_eq!(vendor(&identity).map(|v| v.name), Some("Dell"));
        identity.system_manufacturer = Some("CWWK".into());
        assert_eq!(vendor(&identity).map(|v| v.name), Some("CWWK"));
        identity.system_manufacturer = Some("Unverified OEM".into());
        assert!(vendor(&identity).is_none());
        identity.system_manufacturer = None;
        identity.conflicting_fields = true;
        assert!(vendor(&identity).is_none());
    }

    #[test]
    fn only_a_fixed_https_metadata_request_is_allowed() {
        assert!(Tool::FirmwareCatalog.allows(CATALOG_ARGS));
        assert!(Tool::FirmwareCatalog.allows(DECISO_ARGS));
        assert!(!Tool::FirmwareCatalog.allows(&["https://kb.protectli.com/firmware.zip"]));
        assert!(!Tool::FirmwareCatalog.allows(&["--insecure", CATALOG]));
        assert!(!Tool::Kenv.allows(&["smbios.bios.version=modified"]));
        assert!(!CATALOG_ARGS.contains(&"--location"));
        assert!(!DECISO_ARGS.contains(&"--location"));
    }

    #[test]
    #[ignore = "Contacts the fixed official Deciso metadata page; run explicitly"]
    fn official_deciso_catalog_contract() -> Result<()> {
        let html = FreeBsd::new().command(Tool::FirmwareCatalog, DECISO_ARGS)?;
        for family in [
            FirmwareCatalog::Dec4200,
            FirmwareCatalog::Dec800,
            FirmwareCatalog::Dec700,
            FirmwareCatalog::Dec600,
        ] {
            let release = deciso_release(
                &html,
                family,
                TimeZone::UTC.to_datetime(Timestamp::now()).date(),
            )
            .map_err(anyhow::Error::msg)?;
            assert!(!release.notes.is_empty());
        }
        Ok(())
    }

    #[test]
    #[ignore = "Contacts the fixed official Protectli metadata page; run explicitly"]
    fn official_catalog_contract() -> Result<()> {
        let html = FreeBsd::new().command(Tool::FirmwareCatalog, CATALOG_ARGS)?;
        let (_, latest) = catalog(
            &html,
            "FW4B",
            "",
            None,
            TimeZone::UTC.to_datetime(Timestamp::now()).date(),
        )?;
        let latest = latest.context("official FW4B release was not found")?;
        assert!(!latest.notes.is_empty());
        assert_eq!(
            catalog(
                &html,
                "FW4B",
                &latest.version,
                Some(&latest.bios_date),
                TimeZone::UTC.to_datetime(Timestamp::now()).date()
            )?
            .0,
            Status::Current
        );
        Ok(())
    }
}
