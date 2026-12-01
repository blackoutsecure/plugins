# Upgrade prerequisites

This release has one clean identity and no compatibility routes, namespace
aliases, package conflicts, fallbacks or automatic identity/data migration.
Before installing on an appliance with differently named plugin settings,
an administrator must externally migrate and verify its configuration,
saved dashboard widget placement, privilege grants, generated settings,
SQLite history and RRD files. That work is not performed by this package.
Use a private OPNsense config backup and SQLite backup, not a raw database
copy during writes.

The target identities are `OPNsense\HardwareHealth`, XML subtree
`//OPNsense/hardwarehealth`, widget ID/type `hardwarehealth` and module `HardwareHealth.js`,
`page-reporting-hardware-health` plus its firmware/settings grants, and
configd `hardware-health`. Runtime settings are
`/usr/local/etc/hardware-health.conf`; history is
`/var/db/hardware-health/samples.sqlite`. Native supplemental RRD files use
`hardware-health-…-hardware.rrd`. The sample/event schema is unchanged.
Remove obsolete package-owned files and their empty identity-specific
directories separately before installation: compare the installed package's
owned paths with the candidate archive's manifest, retain shared paths, and
remove only obsolete owned files. Same-version `pkg add -f` does not remove
those obsolete files; skipping this step leaves the previous binary/controllers
installed. Do not remove generated settings or history as package payload.
Do not allow overlapping schedules or collectors. Stop the previous cron
entry and wait for the active sampler to finish before moving the generated
INI and entire history directory. Preserve XML node attributes/children,
translate only dashboard widget IDs/types/layout keys and the three privilege
IDs using the union XPath
`/opnsense/system/user/priv | /opnsense/system/group/priv`,
and rename supplemental RRD files without recreating them. Each `<priv>`
may contain comma-separated tokens or occur repeatedly. Map trimmed tokens
individually while preserving token order and unrelated privileges. Preserve
group membership through the user's numeric UID; do not replace it with a
username or move inherited grants from a group onto its users. Verify direct
and group privilege nodes contain no old token and that group-only users have
the new grant only through their groups.
Externally remove compiled/model caches belonging to the previous identity; leave
unrelated model caches alone. Verify hashes, row/cache contents and inodes
before and after package replacement. The actual-predecessor fixture in
`testing.md` exercises this procedure on a disposable guest.

For a verified same-identity package, use an in-place replacement:

```sh
pkg add -f /path/to/os-hardware-health-0.3.0.pkg
```

Never use the framework's delete-first upgrade target. Existing settings and
history are preserved. Normal-root installs invalidate only native ACL/menu
caches after successful settings initialization. Cache failures are explicit;
model caches, sessions and saved data are not cleared. Offline roots defer
initialization until boot.

New configd registrations need a planned reboot or separately approved
configd restart. After replacing Volt/PHP templates, run
`configctl webgui restart` and reload the browser. Hardware report scripts use
content-based cache keys so the reload can pick up changes even when the
package version stays the same. The restart refreshes only the web GUI and
briefly interrupts web sessions. Package scripts do not restart services or
alter firewall/network configuration.
