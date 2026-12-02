# Data inventory and privacy

Collection is local and makes no outbound request. A BIOS/UEFI catalog check
runs on request without a separate enable switch. The official catalog sees the
firewall's public IP, but receives no hardware identifiers. Native syslog
forwarding is controlled by OPNsense. Existing saved catalog enable settings
are retained for compatibility but no longer prevent a requested check.

| Data | Boundary and persistence |
| --- | --- |
| Platform/runtime | CPU model, architecture, logical count, memory bytes, OS/OPNsense release, hypervisor, jail state, boot method, and boot time. Latest private cache, JSON export, and local numeric context. |
| Board/BIOS | Manufacturer, product/model, revision/date, SKU/family, board and embedded-controller firmware, UEFI capability, and sanitized CPU/DMI fields. Serial, asset tag, UUID, and raw DMI are omitted. |
| Manual board reference | Optional administrator-entered manufacturer, model, and revision are stored in the OPNsense configuration and shown separately as unverified. Do not enter serial numbers or secrets. These values are not included in collector snapshots, exports, metrics feeds, or catalog requests. |
| Thermal | Kernel node names, Celsius values, CPU frequency, ACPI zone fields, and selected trip points. Missing readings remain missing. |
| Fan tachometers | Locally exposed `fan`/RPM sysctl name, unsigned RPM value and active/0-RPM interpretation. PWM/control/state fields and all non-fan sysctl output are discarded. No speed changes. |
| Storage | Validated device names, transport, bounded model/size, ATA SMART status/counters, NVMe warning and health counters, temperatures, and ZFS state. No WWN, serial, PCI path, or raw SMART output. |
| Network/SFP | Validated interface names, status/media, bounded counters/deltas, SFP vendor/part/date/capability, and driver-reported DOM readings where available (temperature, voltage, optical power, and bias current). Serial is `[redacted]`; no MAC or IP addresses. |
| Routing context | Current default-route interface names, OPNsense interface assignment keys and descriptions, gateway names and failover tiers. Display labels prefer the configured description and fall back to the assignment key. Gateway addresses, monitor destinations, loss/latency, and failover decisions are not copied; native Gateway Status and its logs remain authoritative. |
| PCI network identity | Supported interface name, PCI location, vendor/device IDs, and sanitized controller descriptions from `pciconf -lv`. No raw device dump or serial. |
| Events | Timestamp, source, kind, severity, and allowlisted normalized keywords. Raw log lines never enter history or exports. |
| Diagnostics | Sample age, duration, provider state, bounded reason, inventory fingerprint, threshold provenance, and environment. |

Firmware identity uses the saved hardware sample. After changing collection
settings, it may be unavailable until the next sample; use **Reload saved
readings** to retry. An unavailable sample is not evidence that identity fields
are absent or that collection succeeded.

Under **Settings > Display**, **Auto-refresh page** controls whether the open
Hardware Health page reloads its saved snapshot while visible and when
returning to the browser tab. **Page refresh interval (seconds)** accepts
15 to 3600 seconds and defaults to 30. Saving applies the preference to the
current page; it persists across visits. Turning it off disables both timed
and return-to-tab refresh; reloading the page or choosing **Reload saved
readings** still works.

Page refresh is independent of the sampler interval. It does not start a
hardware collection or save form edits. Background refresh keeps an inspected
history timestamp selected; an inspection following the latest sample
continues to follow new samples. Hidden pages pause polling.

Dashboard, CLI, and RRD feeds share only allowlisted NVMe metrics and `ix`/`igc`
counters. Identity, temperatures outside the shared NVMe values, log text, and
history are excluded. No feed is forwarded automatically.

Storage inventory lists disk and NVMe controller records separately; a matching
model or device name alone does not establish a disk-to-controller relationship.
The controller's device-warning status does not represent every health or
temperature condition, and its displayed counters are cumulative.
ZFS inventory distinguishes reported vdev error counts from pool data errors
and shows scan state only when the native source reports it.

The display unit applies to temperature readings, findings, and device-profile
temperature descriptions in the interface; JSON and CSV temperature data remain
in Celsius. Thresholds are
stored in whole degrees Celsius, so Fahrenheit edits are rounded to the nearest
whole Celsius degree.

Exports are local files and can still disclose operational inventory. Review
them before transmission. There is no upload, import, cloud credential, or
diagnostic archive service.
