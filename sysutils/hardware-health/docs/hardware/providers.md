# Provider contracts and dependencies

`collector/src/providers.rs` owns stable capability IDs and provider
descriptions. Each result records the contract version, capability, observed
health, age, duration, and bounded reason. The implementation must be added to
the registry before UI code depends on it.

| Provider | Native source and boundary |
| --- | --- |
| Platform/runtime | Exact `sysctl -i` inventory nodes, `kern.vm_guest`, `security.jail.jailed`, `hw.hv_vendor`, `machdep.bootmethod`, and `opnsense-version -v`. |
| PCI/network identity | Fixed `pciconf -lv` inventory limited to supported network-controller names. Vendor/device IDs and sanitized labels are retained; no serials or arbitrary devices are queried. |
| Thermal | `dev.cpu`, PCH/AMD nodes, and `hw.acpi.thermal.tz0`. Native Health owns CPU utilization. |
| Fan tachometers | Exact read-only `sysctl -i dev.ncthwm.{0..3}` subtree reads from FreeBSD `ncthwm(4)`. Native `CPUFAN`, `SYSFAN`, and `AUXFAN*` RPM values are normalized; the plugin never installs/loads the driver or writes registers. |
| Identity | Allowlisted `kenv smbios.*` values. Serial/UUID fields are never requested; DMI types 0–4 are optional and serialized only after filtering. |
| Storage | `geom disk list`, opt-in ATA smartctl with standby checking, native `nvmecontrol logpage -r -p 2`, and `zpool status -j --json-int`. `smartctl` can continue to read if ATA power-mode detection is unsupported. |
| Network | `ifconfig -l` and exact named interfaces, one libxo netstat pass, plus only verified `ix`/`igc` MAC statistic nodes. |
| Routing context | Exact IPv4/IPv6 `netstat -rn -f` reads retain only default-route interface names. OPNsense's `Gateways` and `GatewayGroups` models add assignment and failover-tier context; the plugin does not copy gateway addresses, monitor targets, loss/latency, or failover decisions. |
| Events | Bounded kernel/system tail and an optional local beep-correlation file. Raw text is immediately normalized. |
| Firmware catalog | Fixed official HTTPS GETs through curl, POST-only from the authorized controller, with response and redirect restrictions. |

The required package is `sqlite3`. `curl`, `smartmontools`, `dmidecode`, and
`x86info` are command-detected optional tools. `os-smart`, `os-dmidecode`, and
the official CPU microcode plugins may provide those commands, but their
mutation actions are not provider APIs for this plugin.

No generic provider SDK is vendored. No `bos-*` package is added until a release
and a second consumer justify it.

ACPI Zone 0 is the firmware-defined
`hw.acpi.thermal.tz0.temperature` value. It is stored separately from
`dev.cpu.N.temperature`, may update slowly or remain constant, and is not a
substitute for processor core temperature. A flat ACPI trace is therefore not
evidence of a stale sampler when other saved readings and the sample timestamp
continue to advance.

## Why Rust is still used for fan RPM

FreeBSD owns discovery and tachometer reads. `ncthwm(4)` is an in-tree driver
that exposes five read-only RPM sysctls for supported Nuvoton Super-I/O chips.
OPNsense owns the UI and package lifecycle. Rust does not implement a fan
driver: it sends one exact native `sysctl -i` query, bounds and normalizes the
five known values, separates `present`, `not_exposed`, `disabled`, and failures,
and writes the result with the rest of the private snapshot.

That is the existing collector's normalization/storage responsibility; moving
it to a daemon, a custom Rust Super-I/O reader, or raw port I/O would duplicate
FreeBSD and violate the plugin's read-only boundary. A third-party fan
monitor/controller is not a required dependency today. `bsdhwmon` and similar
tools probe vendor-specific Super-I/O families, and CWWK's exact controller has
not been verified. Third-party tools that control fan registers are unsuitable:
they perform hardware writes. If a future verified board needs one, it must be
an optional, separately installed read-only provider with a proven command
contract and license—not a hidden crate or package dependency.

FreeBSD and OPNsense source contain `ncthwm`, but the OPNsense 26.7 GENERIC
configuration does not list it as an in-kernel device. Runtime availability of
an attachable module is unverified and Hardware Health never loads it. Until the
driver is present and attached, the exact source result is `not_exposed`.
