# Syslog and event metadata

The syslog ident is `hardware-health`. In the native General log, filter by that
ident. No log daemon or forwarding rule is installed.

Scheduled runs emit `provider_failed`, `provider_recovered`,
`hardware_state_changed` and `hardware_inventory_changed` when applicable.
Repeated unchanged statuses are not logged. Overall state messages have a
five-minute cooldown per destination state. Applying plugin settings emits
`settings_applied` without setting values. NVMe logging is enabled on new
installations and preserves saved opt-outs. When sampling is on, it adds
`critical_warning_set` (`daemon.err`) and `critical_warning_cleared`
(`daemon.notice`) for a validated `/dev/nvmeN` between comparable observations.
Missing readings do not count as recovery. No device model, serial,
credential, MAC, or raw syslog line is emitted.

Default-enabled log correlation stores original approximate timestamp and source,
type/severity and allowlisted keywords; use native log views to inspect the
original. Untimed records are not retained in history. The inventory event
does not depend on opting into log parsing. Syslog is the canonical output:
Monit alert routing is not automatically configured.
