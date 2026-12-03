# Hardware Health for OPNsense

Hardware Health adds a read-only hardware overview to OPNsense. It helps
operators spot thermal, cooling, storage, network, firmware, and microcode
evidence in one place without replacing OPNsense's native health, gateway, or
firmware tools.

Open it at **Reporting > Hardware** (`/ui/hardwarehealth`) or add the
**Hardware Vitals** dashboard widget.

Status icons use a green check for normal or available, a yellow caution
triangle for warnings, and a red X for critical failures. A gray symbol means
unknown, disabled, or not applicable; it is not a healthy reading. Hover for
details.

> Hardware Health 0.3.0 is a release candidate and is not yet in the official
> OPNsense plugin catalog. It is licensed under the
> [BSD 2-Clause License](LICENSE).

## Interface

These screenshots were captured from a running OPNsense installation after
reinstalling 0.3.0. Readings are real; host, network and device identifiers
and timestamps have been hidden. Available readings vary by hardware.

### Overview

![Hardware Health overview](docs/hardware/screenshots/overview.png)

Prioritized findings and recent CPU and cooling trends.

### History

![Hardware Health temperature history](docs/hardware/screenshots/history.png)

Explore saved temperature readings over a selected time range.

### Devices and inventory

![Hardware Health inventory](docs/hardware/screenshots/inventory.png)

Network carrier and route roles alongside NVMe and ZFS health. Device and
network identifiers are redacted.

### Motherboard and firmware

![Motherboard support and firmware evidence](docs/hardware/screenshots/firmware.png)

Reported firmware, unverified board references, and manufacturer support links.
Supported catalogs can be checked on demand without a separate enable switch.

### Settings and diagnostics

![Hardware Health settings](docs/hardware/screenshots/settings.png)

Control local sampling, retention, display units, and optional readers.
Changes save and apply automatically. Text edits are debounced and pending
changes are saved in order, without replacing newer edits. Invalid values are
not applied; failures stay visible with **Retry saving settings**. Leaving the
page with pending or failed changes prompts a browser warning.

**Restore factory defaults** in Settings resets and immediately applies every
Hardware Health setting using the defaults shipped with the installed package.
A confirmation is required; unsaved edits and manual firmware references are
discarded. This does not reset OPNsense, remove packages, or delete saved
readings or existing graphs. Normal retention cleanup continues, including the
default seven-day sample retention after a reset. An administrator with Hardware
settings permission is required; read-only sessions cannot reset settings.

## What it can do

| Area | Capability |
| --- | --- |
| Overview | Show current CPU, ACPI, NVMe, fan, carrier, counter, route, and storage evidence with explicit warning/critical states. |
| History | Retain bounded local samples, events, and trends. Missing readings and reset counters leave gaps instead of being reported as healthy zeroes. |
| Network | Correlate carrier and error counters with assigned interfaces, the active default route, and configured backup paths. Inventory includes local, rule-based observations; cumulative counters are not treated as new errors. Gateway loss and latency remain in native Gateway Status. |
| Storage | Report native NVMe temperature and warning state plus disk/ZFS inventory. Optional SMART readers can add more detail; no disk tests are started. |
| Cooling | Report exposed CPU, auxiliary, ACPI, and fan evidence. Unsupported or permission-limited sources remain marked unavailable. |
| Firmware | Show reported BIOS and motherboard identity, clearly labeled manual board references, manufacturer support links, and on-demand checks for supported BIOS catalogs. |
| Microcode | Distinguish the reported CPU vendor, applicable Intel/AMD plugin, installed package, and running revision. It does not install or apply microcode. |
| Integration | Reuse OPNsense ACLs, MVC, configd, cron, dashboard widgets, syslog, and supplemental Health RRD feeds. |
| Export | Export bounded JSON or filtered CSV for the selected history window. |

## What it does not do

Hardware Health is read-only. It does **not**:

- change networking or firewall rules;
- load drivers, run disk tests, or modify devices;
- install packages, install firmware, or apply microcode;
- reboot the appliance or automatically remediate failures;
- upload telemetry or hardware identifiers.

There are no automatic uploads. Exports omit serials, network addresses, raw
logs, and raw DMI data. Review exported operational inventory before sharing.
Manual motherboard references are unverified and are not used to select or
compare firmware. A matching device profile does not establish a board model,
revision, manufacturer, or BIOS compatibility. CWWK update availability
requires confirmation with the manufacturer.

## Requirements

- OPNsense on a matching FreeBSD `amd64` appliance or supported guest.
- The package depends on `sqlite3`, `smartmontools`, `dmidecode`, `curl`, and `x86info`.
  Repository installs resolve them automatically; local package installation
  requires them installed or their package archives alongside the candidate.
- Rust and Python are build dependencies only; neither is needed to run the
  package on the firewall.

Included readers remain optional to enable in Settings:

| Tool | Adds |
| --- | --- |
| `smartmontools` | NVMe identity and optional native ATA SMART detail |
| `dmidecode` | Extended system, board, processor, and BIOS identity |

Other included readers:

| Tool | Adds |
| --- | --- |
| `x86info` | Running microcode revision where FreeBSD exposes it |
| `curl` | On-demand check of fixed official firmware metadata endpoints |

The separate `os-smart` and `os-dmidecode` plugins are not required.

BIOS evidence includes native SMBIOS version/entry-point format and, when
extended DMI reading is enabled, reported ROM/runtime sizes and firmware
capability flags. FreeBSD's base-system `efivar(8)` reads only the `SecureBoot`
and `SetupMode` booleans after a confirmed UEFI boot. Unreadable state remains
unknown; no keys, boot entries, EFI variables, or firmware are changed.
An exact saved-inventory timestamp distinguishes these readings from a live
scan. Changing readers can temporarily require a new sample. Detection diagnostics
label that state as waiting, not missing hardware identity. With automatic page
refresh enabled, an open BIOS view reloads its evidence when a new inventory
arrives or sampling recovers; with refresh disabled, use **Reload saved readings**.
Generic firmware placeholders such as `Default string` are not usable system or
motherboard identities and remain **Not reported**.

Fan RPM requires an attached FreeBSD `ncthwm(4)` driver for a supported
controller and exposed RPM sysctls. About shows the module file and running
kernel release separately from actual readings. Missing readings do not prove
that a fan is absent; the plugin does not load drivers.

Package installation, removal, build prerequisites, upgrade behavior, and
rollback guidance are in the [install guide](docs/hardware/install.md).

## Install a verified package

Build on an independent FreeBSD/OPNsense host matching the firewall ABI, verify
the package hash and manifest, and back up the configuration and history before
installing:

```sh
pkg add /path/to/os-hardware-health-0.3.0.pkg
```

For a verified same-name replacement:

```sh
pkg add -f /path/to/os-hardware-health-0.3.0.pkg
```

Package installation and removal preserve the settings and private diagnostic
history. The package does not restart the WebGUI or firewall services. Follow
the [upgrade guide](docs/hardware/upgrade.md) when migrating differently named
state.

## Compatibility and support

Version 0.3.0 was validated on OPNsense 26.7.10 / FreeBSD 15.1 `amd64`. Coverage
still depends on the hardware, drivers, permissions, and data exposed by
FreeBSD. Guest or jail identity is never presented as physical-host evidence.

- [Capabilities and limitations](docs/hardware/capabilities.md)
- [Troubleshooting](docs/hardware/troubleshooting.md)
- [Data collection and privacy](docs/hardware/data-collection.md)
- [Testing and release gates](docs/hardware/testing.md)
- [Security policy](SECURITY.md)
- [Changelog](CHANGELOG.md)

For development, the Rust collector lives in [`collector/`](collector/) and the
OPNsense integration lives in [`src/opnsense/`](src/opnsense/). See
[CONTRIBUTING.md](CONTRIBUTING.md) for submission requirements.
