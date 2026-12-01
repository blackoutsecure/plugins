# Hardware Health for OPNsense

Hardware Health reports the physical condition of an OPNsense appliance:
temperatures, cooling, storage health, network link faults, and hardware and
firmware identity. It adds **Reporting → Hardware** (`/ui/hardwarehealth`)
and the **Hardware Vitals** dashboard widget.

`os-hardware-health` **0.3.0 is a release candidate** maintained in
`sysutils/hardware-health` in this OPNsense plugins repository. The
[upstream proposal](https://github.com/opnsense/plugins/issues/5991) targets
`sysutils/hardware-health` in `opnsense/plugins`. The source and package files
live in [blackoutsecure/plugins](https://github.com/blackoutsecure/plugins/tree/master/sysutils/hardware-health).
Hardware Health is not in the official catalog. The first-party candidate is licensed under the
[BSD 2-Clause License](LICENSE).

[Install](#build-install-and-remove) · [Dependencies](#dependencies) ·
[Troubleshooting](docs/hardware/troubleshooting.md) · [Changelog](CHANGELOG.md)

## Using Reporting → Hardware

| Tab | What it shows |
| --- | --- |
| **Overview** | Prioritized hardware findings, next actions, and recent temperature and fault trends. |
| **History** | CPU, ACPI, NVMe, link errors, and default routes with a shared cursor and event markers. Missing samples and counter resets leave gaps, not zeros. |
| **Devices & Inventory** | Network carrier and route roles, drives and pools, platform identity, cooling, and searchable collection evidence. |
| **BIOS & UEFI** | Reported firmware, boot method, UEFI capability, cached dates, running CPU microcode, and a copyable detection report. |
| **Settings** | Sampling, thresholds, readers, manual firmware checks, dependency versions, and JSON/CSV exports for the selected history window. |

**Reporting → Hardware** is the single entry for this plugin. Use native
**Reporting → Health** for performance and traffic, **Disk / Swap** for
capacity, and **Gateway Status** for reachability and failover. If installed,
**Reporting → Speedtest** runs WAN benchmarks; it does not report hardware
health and is not required by this plugin. Manage packages and updates in
**System → Firmware**.

## Hardware capabilities

The collector uses FreeBSD's reported CPU and auxiliary temperatures, fans,
NVMe health, disks and ZFS pools, network and SFP data, and SMBIOS identity
where exposed. It correlates redacted local events. Missing or failed evidence
is not a healthy reading. ACPI Zone 0 can stay flat across fresh samples while
CPU core temperatures change; check **Last updated** before diagnosing a
stalled sampler. A rising CRC count warrants a link inspection, not a
conclusion about Internet reachability.

See [capabilities](docs/hardware/capabilities.md),
[health rules](docs/hardware/health-model.md), and
[native providers](docs/hardware/providers.md) for what each reading means.

### Compatibility

The [compatibility record](docs/hardware/compatibility.md) documents the
FreeBSD 15.1 amd64 build target and observations on OPNsense 26.7.10. Coverage
depends on the appliance and drivers. A direct OS context means no supported
hypervisor was detected, not proof of bare metal. Do not treat guest or jail
readings as physical host evidence.

## Firmware and microcode

**Settings → About** separates the reported CPU, applicable Intel or AMD
plugin, installed version, and running revision. The other vendor's package can
be installed but not applicable. VMs and jails use the host's microcode. Reloading
saved evidence does not install packages or run an update check.

**BIOS & UEFI** shows local identity, actual boot mode, and reported UEFI
capability separately. A release date is not an install date. Opt in under
**Settings** before using **Check BIOS/UEFI catalog**, which reads official
metadata for supported Protectli AMI and Deciso families. It does not send
hardware identifiers, download images, or replace local evidence. See
[firmware troubleshooting](docs/hardware/troubleshooting.md).

## Settings and defaults

Fresh installations sample every minute and retain seven days of local history.
Celsius is the default display unit; switching to Fahrenheit converts the four
temperature inputs while keeping stored thresholds in whole Celsius degrees.
Default warning/critical thresholds are CPU 80/95 °C and NVMe 70/85 °C.
Selecting monitored interfaces limits collection, not interface assignments.

Native fan RPM, local log correlation, NVMe transition logs, and supplemental
dashboard and Health feeds are enabled by default. Extended SMART/DMI reads,
online catalog checks, and the local CLI feed are opt-in. Existing choices are
preserved. See [retention and feeds](docs/hardware/rrd-and-retention.md) and
[syslog events](docs/hardware/syslog-events.md).

## Dependencies

**`sqlite3` is the only required add-on package.** The packaged collector
links the FreeBSD SQLite library. Rust and Python are not needed on the firewall
to run the package; Rust and `pkgconf` are used on the matching build host.

| Optional tool or package | When it is useful |
| --- | --- |
| `curl` | Only for a manually authorized official BIOS/UEFI catalog check. |
| `smartmontools` (`smartctl`, also available with `os-smart`) | NVMe model/firmware and optional native ATA SMART. Native NVMe health does not depend on it. |
| `dmidecode` (also available with `os-dmidecode`) | Extended SMBIOS board, chassis, processor, BIOS, and UEFI capability details. |
| `x86info`, optionally from the matching `os-cpu-microcode-intel` or `os-cpu-microcode-amd` plugin | Read a running microcode revision on supported physical hardware where FreeBSD exposes it. The separate microcode plugins can apply updates at boot; Hardware Health does not. |

**Settings → About** shows local versions and command availability. Manage
packages in native OPNsense; changing a setting never installs or removes one.
Leave ATA SMART off unless needed: a read can wake a sleeping disk if its
power mode is unavailable.

## Build, install, and remove

Build for the target ABI off the firewall. From this directory on a matching
FreeBSD build host, follow the [install guide](docs/hardware/install.md):

```sh
cargo build --workspace --locked --release
make PLUGIN_DEVEL= package
```

Verify the package ABI and hash and back up configuration and history before
installing:

```sh
pkg add /path/to/os-hardware-health-0.3.0.pkg
```

Open **Reporting → Hardware** after the first sample or add **Hardware Vitals**
from the dashboard widget picker. For a verified same-identity replacement,
use `pkg add -f`, not a delete-first upgrade. Neither install nor removal
restarts services automatically. `pkg delete os-hardware-health` preserves
settings, history, and native logs/RRD. Follow the
[upgrade](docs/hardware/upgrade.md) and [rollback](docs/hardware/rollback.md)
guides for cache refresh and differently named predecessors.

## Architecture, data, and privacy

Native PHP/Volt, ACLs, configd, cron, widgets, syslog, and RRD provide the
OPNsense integration. A Rust collector reads allowlisted FreeBSD sources and
writes bounded local SQLite history. The UI reads the cache. Hardware Health
does not change networking, run disk tests, load drivers, or apply firmware
or microcode.

There are no automatic uploads. Exports omit serials, network addresses, raw
logs, and raw DMI, but can include operational inventory. Review them before
sharing. See [architecture](docs/hardware/architecture.md),
[data collection](docs/hardware/data-collection.md), and
[permissions and privacy](docs/hardware/security-model.md).

## Development and validation

The [collector](collector/) and [OPNsense integration](src/opnsense/) are
separate. Use the pinned Rust toolchain and lockfile. Follow the
[testing and release gates](docs/hardware/testing.md) for source checks,
dependency licenses, native packaging, and booted appliance verification.
See [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md).

The package ships the [BSD-2-Clause license](LICENSE),
[notice](NOTICE), and [asset attribution](ATTRIBUTION.md). This aligns the
first-party code with the
[OPNsense contribution guidelines](https://github.com/opnsense/plugins/blob/master/CONTRIBUTING.md);
it does not change dependency licenses or prior release terms.
