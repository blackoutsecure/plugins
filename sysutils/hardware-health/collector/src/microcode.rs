use serde::Serialize;

use crate::platform::{Environment, ReadError, Sources, Tool};

const PACKAGES: &[&str] = &["query", "-a", "%n\t%v"];
const X86INFO: &[&str] = &["-a"];

#[derive(Serialize)]
pub struct Report {
    model: Option<String>,
    vendor: Option<&'static str>,
    vendor_source: &'static str,
    environment: Environment,
    recommendation: String,
    plugin: Package,
    data_package: Package,
    reader: Package,
    revisions: Vec<String>,
    revision_status: &'static str,
}

#[derive(Serialize)]
struct Package {
    name: Option<&'static str>,
    version: Option<String>,
    status: &'static str,
}

fn package(name: Option<&'static str>, inventory: &Result<String, ReadError>) -> Package {
    let Some(name) = name else {
        return Package {
            name,
            version: None,
            status: "not_applicable",
        };
    };
    match inventory {
        Ok(text) => {
            let version = text
                .lines()
                .filter_map(|line| line.split_once('\t'))
                .find_map(|(key, value)| {
                    (key == name && !value.is_empty()).then(|| value.to_owned())
                });
            let status = if version.is_some() {
                "installed"
            } else {
                "not_installed"
            };
            Package {
                name: Some(name),
                version,
                status,
            }
        }
        Err(_) => Package {
            name: Some(name),
            version: None,
            status: "collector_failed",
        },
    }
}

fn model_vendor(model: &str) -> Option<&'static str> {
    let mut words = model.split_ascii_whitespace();
    let first = words.next()?;
    let brand = if first.as_bytes().first().is_some_and(u8::is_ascii_digit)
        && words.next() == Some("Gen")
    {
        words.next()?
    } else {
        first
    };
    match brand {
        "Intel" | "Intel(R)" | "GenuineIntel" => Some("Intel"),
        "AMD" | "AMD(R)" | "AuthenticAMD" => Some("AMD"),
        _ => None,
    }
}

pub fn collect(
    native: &impl Sources,
    model: Option<&str>,
    environment: Environment,
    boot_log: Option<&str>,
) -> Report {
    let (mut intel, mut amd) = (false, false);
    for line in boot_log.into_iter().flat_map(str::lines) {
        if line.contains("Id=") {
            intel |= line.contains("Origin=\"GenuineIntel\"");
            amd |= line.contains("Origin=\"AuthenticAMD\"");
            if intel && amd {
                break;
            }
        }
    }
    let (vendor, vendor_source) = match (intel, amd, model.and_then(model_vendor)) {
        (true, true, _) | (true, false, Some("AMD")) | (false, true, Some("Intel")) => {
            (None, "conflicting")
        }
        (true, false, _) => (Some("Intel"), "boot_identity"),
        (false, true, _) => (Some("AMD"), "boot_identity"),
        (false, false, Some(vendor)) => (Some(vendor), "processor_model"),
        _ => (None, "unknown"),
    };

    let (plugin_name, data_name) = match vendor {
        Some("Intel") => (Some("os-cpu-microcode-intel"), Some("cpu-microcode-intel")),
        Some("AMD") => (Some("os-cpu-microcode-amd"), Some("cpu-microcode-amd")),
        _ => (None, None),
    };
    let inventory = native.command(Tool::Pkg, PACKAGES);
    let plugin = package(plugin_name, &inventory);
    let data_package = package(data_name, &inventory);
    let reader = package(Some("x86info"), &inventory);
    let recommendation = match (environment, vendor, plugin.status) {
        (Environment::Virtual, _, _) => "Physical CPU microcode is managed by the virtualization host; check its vendor guidance.".into(),
        (Environment::Container, _, _) => "This collector runs in a FreeBSD jail. CPU microcode is managed by the host, so inspect the host and do not install a CPU microcode plugin in the jail.".into(),
        (Environment::Unknown, _, _) => "Hardware virtualization status is unavailable; verify the host before choosing a plugin.".into(),
        (Environment::Physical, None, _) => "CPU manufacturer is not verified; choose a plugin only after confirming the CPU vendor.".into(),
        (Environment::Physical, Some(_), "not_installed") => format!("Consider the official {} plugin.", plugin_name.unwrap_or("")),
        (Environment::Physical, Some(_), "installed") if data_package.status == "not_installed" => "The microcode data package is missing; inspect the official plugin in System → Firmware.".into(),
        (Environment::Physical, Some(_), "installed") if data_package.status == "collector_failed" => "The plugin is installed, but its data package status is unavailable; inspect System → Firmware.".into(),
        (Environment::Physical, Some(_), "installed") => "The matching CPU microcode plugin and data package are installed.".into(),
        _ => "Package status is unavailable; inspect System → Firmware before deciding.".into(),
    };
    let (revisions, revision_status) =
        if matches!(environment, Environment::Virtual | Environment::Container) {
            (Vec::new(), "host_managed")
        } else if reader.status == "installed" {
            match native.command(Tool::X86info, X86INFO) {
                Ok(text) => {
                    let mut revisions: Vec<String> = text
                        .lines()
                        .filter_map(|line| {
                            let (key, value) = line.trim().split_once(':')?;
                            if !key.eq_ignore_ascii_case("Microcode version")
                                && !key.eq_ignore_ascii_case("Microcode patch level")
                            {
                                return None;
                            }
                            let value = value.trim();
                            let hex = value.strip_prefix("0x")?;
                            (!hex.is_empty()
                                && hex.len() <= 16
                                && hex.bytes().all(|c| c.is_ascii_hexdigit()))
                            .then(|| value.to_ascii_lowercase())
                        })
                        .collect();
                    revisions.sort();
                    revisions.dedup();
                    let status = if revisions.is_empty() {
                        "not_exposed"
                    } else {
                        "present"
                    };
                    (revisions, status)
                }
                Err(ReadError::MissingCommand) => (Vec::new(), "reader_unavailable"),
                Err(ReadError::NotExposed) => (Vec::new(), "not_exposed"),
                Err(_) => (Vec::new(), "collector_failed"),
            }
        } else if reader.status == "not_installed" {
            (Vec::new(), "reader_not_installed")
        } else {
            (Vec::new(), "collector_failed")
        };
    Report {
        model: model.map(str::to_owned),
        vendor,
        vendor_source,
        environment,
        recommendation,
        plugin,
        data_package,
        reader,
        revisions,
        revision_status,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fixture {
        model: Option<&'static str>,
        environment: Environment,
        boot: Option<&'static str>,
        packages: Option<&'static str>,
        info: Option<&'static str>,
    }

    impl Fixture {
        fn report(&self) -> Report {
            collect(self, self.model, self.environment, self.boot)
        }
    }

    impl Sources for Fixture {
        fn command(&self, tool: Tool, args: &[&str]) -> Result<String, ReadError> {
            assert!(tool.allows(args));
            match tool {
                Tool::Pkg => self.packages.map(str::to_owned).ok_or(ReadError::Exit),
                Tool::X86info => self
                    .info
                    .map(str::to_owned)
                    .ok_or(ReadError::MissingCommand),
                _ => panic!("unexpected command"),
            }
        }
        fn devices(&self) -> Result<Vec<String>, ReadError> {
            panic!("no device scan")
        }
        fn tail(&self, _: &str) -> Result<String, ReadError> {
            panic!("no log access")
        }
    }

    #[test]
    fn physical_vendor_and_installed_revisions_are_reported_separately() {
        let report = Fixture {
            model: Some("AMD Example"),
            environment: Environment::Physical,
            boot: Some("Origin=\"AuthenticAMD\" Id=0x1"),
            packages: Some("os-cpu-microcode-amd\t1.1\ncpu-microcode-amd\t20251202\nx86info\t1.31"),
            info: Some("Microcode patch level: 0x800126f\nMicrocode patch level: 0x800126f"),
        }
        .report();
        assert_eq!(report.vendor, Some("AMD"));
        assert_eq!(report.vendor_source, "boot_identity");
        assert_eq!(report.plugin.version.as_deref(), Some("1.1"));
        assert_eq!(report.data_package.version.as_deref(), Some("20251202"));
        assert_eq!(report.revisions, ["0x800126f"]);
        assert_eq!(report.revision_status, "present");
    }

    #[test]
    fn processor_model_identifies_the_vendor_when_boot_identity_is_missing() {
        for (model, vendor, plugin) in [
            ("Intel(R) N150", "Intel", "os-cpu-microcode-intel"),
            (
                "12th Gen Intel(R) Core(TM) i5-1235U",
                "Intel",
                "os-cpu-microcode-intel",
            ),
            ("AMD Ryzen 5 5600G", "AMD", "os-cpu-microcode-amd"),
        ] {
            let report = Fixture {
                model: Some(model),
                environment: Environment::Physical,
                boot: None,
                packages: Some(""),
                info: None,
            }
            .report();
            assert_eq!(report.vendor, Some(vendor));
            assert_eq!(report.vendor_source, "processor_model");
            assert_eq!(report.plugin.name, Some(plugin));
        }
    }

    #[test]
    fn conflicting_cpu_identity_does_not_select_an_installed_plugin() {
        let report = Fixture {
            model: Some("AMD Ryzen 5"),
            environment: Environment::Physical,
            boot: Some("Origin=\"GenuineIntel\" Id=0x1"),
            packages: Some("os-cpu-microcode-intel\t1.1"),
            info: None,
        }
        .report();
        assert_eq!(report.vendor, None);
        assert_eq!(report.vendor_source, "conflicting");
        assert_eq!(report.plugin.name, None);
        assert!(!report.recommendation.contains("Consider"));
    }

    #[test]
    fn guest_unknown_and_unavailable_sources_do_not_claim_updates() {
        let guest = Fixture {
            model: Some("Intel Example"),
            environment: Environment::Virtual,
            boot: Some("Origin=\"GenuineIntel\" Id=0x1"),
            packages: Some(""),
            info: Some(""),
        }
        .report();
        assert_eq!(guest.environment, Environment::Virtual);
        assert_eq!(guest.revision_status, "host_managed");
        assert!(!guest.recommendation.contains("Consider"));
        let jail = Fixture {
            model: Some("Intel Example"),
            environment: Environment::Container,
            boot: Some("Origin=\"GenuineIntel\" Id=0x1"),
            packages: Some(""),
            info: Some(""),
        }
        .report();
        assert_eq!(jail.environment, Environment::Container);
        assert_eq!(jail.revision_status, "host_managed");
        assert!(jail.recommendation.contains("FreeBSD jail"));
        let unknown = Fixture {
            model: Some("Unknown CPU"),
            environment: Environment::Unknown,
            boot: None,
            packages: None,
            info: Some(""),
        }
        .report();
        assert_eq!(unknown.environment, Environment::Unknown);
        assert_eq!(unknown.vendor, None);
        assert!(!unknown.recommendation.contains("Consider"));
        assert_eq!(unknown.reader.status, "collector_failed");
        let missing = Fixture {
            model: None,
            environment: Environment::Physical,
            boot: Some("Origin=\"GenuineIntel\" Id=0x1"),
            packages: Some(""),
            info: Some(""),
        }
        .report();
        assert!(missing.recommendation.contains("os-cpu-microcode-intel"));
        assert_eq!(missing.revision_status, "reader_not_installed");
        assert!(!Tool::Pkg.allows(&["install", "x86info"]));
        assert!(!Tool::X86info.allows(&["-w"]));
    }

    #[test]
    fn installed_reader_with_missing_command_is_not_reported_as_unexposed() {
        let report = Fixture {
            model: None,
            environment: Environment::Physical,
            boot: Some("Origin=\"GenuineIntel\" Id=0x1"),
            packages: Some("x86info\t1.31"),
            info: None,
        }
        .report();
        assert_eq!(report.reader.status, "installed");
        assert_eq!(report.revision_status, "reader_unavailable");
    }
}
