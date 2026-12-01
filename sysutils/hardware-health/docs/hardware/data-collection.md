# Data inventory and privacy

Default collection is local and makes no outbound request. A manual BIOS/UEFI
catalog request is independently authorized and opt-in. Native syslog forwarding
is controlled by OPNsense.

| Data | Boundary and persistence |
| --- | --- |
| Platform/runtime | CPU model, architecture, logical count, memory bytes, OS/OPNsense release, hypervisor, jail state, boot method, and boot time. Latest private cache, JSON export, and local numeric context. |
| Board/BIOS | Manufacturer, product/model, revision/date, SKU/family, board and embedded-controller firmware, UEFI capability, and sanitized CPU/DMI fields. Serial, asset tag, UUID, and raw DMI are omitted. |
| Manual board reference | Optional administrator-entered manufacturer, model, and revision are stored in the OPNsense configuration and shown separately as unverified. Do not enter serial numbers or secrets. These values are not included in collector snapshots, exports, metrics feeds, or catalog requests. |
| Thermal | Kernel node names, Celsius values, CPU frequency, ACPI zone fields, and selected trip points. Missing readings remain missing. |
| Fan tachometers | Locally exposed `fan`/RPM sysctl name, unsigned RPM value and active/0-RPM interpretation. PWM/control/state fields and all non-fan sysctl output are discarded. No speed changes. |
| Storage | Validated device names, transport, bounded model/size, ATA SMART status/counters, NVMe warning and health counters, temperatures, and ZFS state. No WWN, serial, PCI path, or raw SMART output. |
| Network/SFP | Validated interface names, status/media, bounded counters/deltas, SFP vendor/part/date/capability, and driver-reported DOM readings where available (temperature, voltage, optical power, and bias current). Serial is `[redacted]`; no MAC or IP addresses. |
| Routing context | Current default-route interface names, OPNsense interface assignment keys, gateway names and failover tiers. Gateway addresses, monitor destinations, loss/latency, and failover decisions are not copied; native Gateway Status and its logs remain authoritative. |
| PCI network identity | Supported interface name, PCI location, vendor/device IDs, and sanitized controller descriptions from `pciconf -lv`. No raw device dump or serial. |
| Events | Timestamp, source, kind, severity, and allowlisted normalized keywords. Raw log lines never enter history or exports. |
| Diagnostics | Sample age, duration, provider state, bounded reason, inventory fingerprint, threshold provenance, and environment. |

Dashboard, CLI, and RRD feeds share only allowlisted NVMe metrics and `ix`/`igc`
counters. Identity, temperatures outside the shared NVMe values, log text, and
history are excluded. No feed is forwarded automatically.

Exports are local files and can still disclose operational inventory. Review
them before transmission. There is no upload, import, cloud credential, or
diagnostic archive service.
