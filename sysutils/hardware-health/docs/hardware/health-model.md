# Health model

The UI shows Healthy, Attention, Warning, Critical, and Unknown. Unsupported
is a capability reason rather than a severity. The overall state is the
highest active severity among available observations; Healthy describes the
measurements observed, not all possible hardware. No numeric health score.

Use device alarms or limits first (NVMe warning/spare, SMART status), then
firmware limits (ACPI trips), then verified profiles when available. No
unverified vendor profile is shipped. Per-class CPU/NVMe temperature
thresholds are the fallback, optionally configured by an administrator.
Results label `device_reported`, `device_class_default`, or `administrator`
when applicable. CPU/NVMe threshold escalation needs consecutive same-boot
samples; a first excursion is Attention. A 3 °C band prevents rapid clearing:
an active state clears or de-escalates only below its recovery point.
Explicit device failures bypass confirmation.

Counter alerts require increasing counters over a recent, comparable window.
NIC CRC errors can include a per-million-frame rate when both deltas are
known. Counter decreases and reboot boundaries are not growth. An NVMe
media-error increase and explicit ZFS/SMART faults carry a reason. ECC
observations are attributed to logged events, not a claim that ECC is enabled
or that a particular component caused an error.
