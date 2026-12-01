# Troubleshooting

- **Waiting for a sample:** confirm **Enable sampler**, one package-owned cron
  entry, a generated INI, and a successful sampling timestamp. Native System
  Logs filtered by `hardware-health` include bounded failure codes.
- **Settings/action not registered:** fresh install and new configd actions
  require the next planned reboot or explicitly approved configd restart.
  Do not restart networking or force a package delete.
- **No thermal/SMART data:** open **Devices & Inventory → Collection diagnostics
  → Data-source health**. A VM may expose no thermal nodes. ATA SMART is off
  by default; enable it only for supported native ATA disks. A reported standby
  state skips the SMART read, but unsupported power-mode checks can allow a
  read to wake the disk. A missing or disabled reader is not proof of health.
  **Inventory tables** has searchable device IDs and raw counters.
- **ACPI temperature remains unchanged:** the plugin reports the firmware-defined
  `hw.acpi.thermal.tz0.temperature` separately from CPU core temperature.
  Firmware may update that zone slowly or not at all; compare the CPU core
  trend and the **Last updated** timestamp. Advancing sample times show that
  the collector is running even when this ACPI value is steady.
- **No RRD series:** enable native Reporting Health and the plugin's separate
  RRD feed. This does not affect Hardware History. Data older than a minute
  or unsupported devices create no updates.
- **Warning on a standby uplink:** compare the interface's routing context.
  A configured tier-2 gateway can carry monitor probes without serving a
  kernel default route. Increasing CRC errors are a reason to check the cable,
  transceiver or peer port, not proof of an Internet outage or a particular
  failed component. The Overview mini chart follows one counter on one
  interface; **Link error history** opens that interface if it has saved data.
  Missing carrier or counter data is not a clean result. Redacted link events
  do not identify a port. Use **Gateway Status** for loss and latency and
  **Gateway logs** for failover transitions.
- **Unplugged spare ports:** Overview counts assigned, routed, or explicitly
  selected ports with collection evidence. Unassigned spares stay listed in
  **Devices & Inventory → Network** under **Unassigned ports without carrier**.
  Without assignment context, Overview labels the fallback count as reported
  ports rather than inferring which ones are in use.
- **Temperature units and alert thresholds:** the four CPU and NVMe thresholds
  switch units with their labels. Settings store whole Celsius degrees; values
  entered in either unit are rounded to the closest representable threshold.
  The link-flap limits are counts and do not change.
- **History unavailable:** inspect regular, root-owned configuration and
  private database paths and check SQLite integrity read-only. Back up before
  repairing or replacing anything. Never use world-writable permissions.
