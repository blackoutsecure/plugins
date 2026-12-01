# Architecture

Hardware Health is one OPNsense plugin with one canonical identity:

| Surface | Identifier |
| --- | --- |
| Package | `os-hardware-health` |
| MVC and view namespace | `OPNsense\HardwareHealth` |
| Public route | `/ui/hardwarehealth`, `/api/hardwarehealth` |
| Config model | `//OPNsense/hardwarehealth` |
| configd group | `hardware-health` |
| Generated INI | `/usr/local/etc/hardware-health.conf` |
| Private history | `/var/db/hardware-health/samples.sqlite` |
| Collector | `/usr/local/libexec/hardware-health` |
| Schedule | `/usr/local/etc/cron.d/hardware-health` |
| Widget | `HardwareHealth` / Hardware Vitals |

OPNsense owns navigation, Volt/PHP, model validation, ACLs, configd, cron,
dashboard widgets, native RRD, logs, and package/update UX. The plugin adds
no core patch, web server, authentication system, or service restart loop.
The plugin contributes one menu entry under Reporting, without modifying
native Health or depending on the separate Speedtest plugin.

FreeBSD owns local hardware discovery. The collector calls allowlisted,
fixed-argument tools and reads only native `/dev`, kernel, log, and configuration
sources. It does not accept user-supplied command fragments or device paths.

The Rust binary is a synchronous normalizer and state writer. It emits typed
partial failures, compares counters within safe windows, enforces redaction and
output limits, and writes bounded history with one process lock. Report requests read the
cache. A full inventory shares one platform read across runtime classification
and CPU microcode reporting, and reads the boot log once for CPU identity and
enabled event correlation. A failed platform read can still use the narrower
runtime probe. Hardware sampling runs on schedule or by administrator request,
and the separately authorized firmware catalog check refreshes identity for
comparison.

The optional RRD adapter drops into OPNsense's native Health provider discovery.
That extension point was verified against OPNsense 26.7.10 but is not a
documented third-party API. Fresh installs enable the supplemental feed;
saved opt-outs are preserved. Updates require native Health graphing, the
sampler, and metrics sharing. The plugin never changes the native scheduler.

## Responsibility split

Hardware Health remains a physical-condition surface. It owns current device
state, temperatures, SMART/NVMe evidence, fault counters, ZFS health, firmware
identity, active-versus-standby link context, and redacted event correlation.
OPNsense System Health remains the performance and capacity history surface for
CPU utilization, memory, traffic, packet volume, firewall state, gateway quality,
and other long-lived RRD series. Disk and Swap Dashboard widgets remain the
source for filesystem usage.

The modules should stay separate. Hardware Health may publish narrowly scoped
RRD feeds into native Health and deep-link to native graphs, but it must not
reimplement CPU utilization, memory pressure, gateway loss/latency, or capacity
engines. Merging the modules would combine unrelated lifecycle, retention,
permission, and diagnostic responsibilities.
The capability summary reads the same collector cache as Overview without
loading display settings or enriching the response with native routing data.

No vendor-private crate or package channel is consumed. Shared Rust contracts
should be adopted only after a second consumer and an immutable, licensed
release exist.
