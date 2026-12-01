# Capability status

Health and availability are separate. The API reports `supported`,
`unavailable`, `dependency_missing`, `permission_denied`, `disabled`,
`unsupported`, `degraded`, or `unknown`. An unsupported reading does not
establish health.

| Capability | Current boundary |
| --- | --- |
| Runtime context | `kern.vm_guest` and `security.jail.jailed` distinguish direct, VM, jail/container, and unknown contexts. No hypervisor signature is not proof of bare metal. |
| Platform | CPU model, architecture, OS/release, OPNsense release, memory bytes, hypervisor, jail state, and `machdep.bootmethod` where exposed. |
| Thermal | Per-core temperatures, FreeBSD coretemp Tjmax/headroom, supported PCH/AMD nodes, and ACPI Zone 0 and trip points. No multi-zone ACPI claim. |
| Fans | FreeBSD `ncthwm(4)` read-only `dev.ncthwm.*` RPM sysctls, when a supported Nuvoton NCT6779/NCT6796D-E driver is already attached. Positive RPM proves reported activity; 0 RPM is ambiguous, and no MIB does not prove physical absence. No fan control or driver loading. |
| NVMe | Detected controller Health/SMART page 0x02 with `-r`, temperatures, warning mask, and selected counters. No self-tests or writes. |
| ATA | GEOM inventory plus opt-in `adaN` SMART with smartctl standby checking. The check depends on the disk reporting its power mode. No USB, SAS, bridge guessing, or self-tests. |
| ZFS | Native pool state and reported root error counters. No per-vdev control or repair. |
| Network | Status/media for the configured driver allowlist. Four `ix` MAC counters, `igc` receive/CRC counters, and generic netstat counters where exposed. Virtual NICs describe the guest. |
| Routing | Kernel IPv4/IPv6 default-route interfaces and native OPNsense assignments and failover tiers. Does not report policy-routed traffic, probe quality, or gateway failover decisions. |
| PCI network identity | Native `pciconf -lv` model for supported network-controller interfaces, including PCI location and vendor/device IDs. It is identity, not a health test. |
| SFP | Bounded ifconfig identity and, where the driver reports DOM, temperature, voltage, Rx/Tx optical power, and transmit bias current. Serial values are redacted; missing readings do not establish optical health. |
| Firmware identity | Allowlisted native SMBIOS/`kenv` fields plus optional DMI types 0–4. Optional manual manufacturer/model/revision references are labeled unverified and kept separate from detected identity. Serial, UUID, and asset tags are not exported. |
| Device profiles | Exact supported Intel N-series PCI/interface layouts; the two-Ethernet-plus-two-SFP+ N100 profile also requires matching CWWK identity. A topology match does not establish board revision or BIOS compatibility. |
| Catalogs | Manual, separately authorized Deciso and Protectli metadata checks; known detected or manually entered vendors receive fixed support links. A CWWK topology match can suggest links but cannot determine update availability. No firmware download or flash. |
| CPU microcode | Matching Intel/AMD package inventory and optional running revisions through `x86info` where exposed. VMs and jails defer to the host. No loading or applying firmware. |
| Events/ECC | Bounded keyword classification from local logs. A quiet log is not proof that ECC is disabled or healthy. |
| UPS, IPMI/BMC, board power, DIMM health, PCIe error counters | No direct adapter in this build. No module loading, I²C scans, device writes, daemon, or upload. |

Verification is separate from implementation. See
[compatibility](compatibility.md).
