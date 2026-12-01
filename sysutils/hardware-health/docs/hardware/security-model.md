# Security model

OPNsense owns authentication and CSRF. Separate ACLs protect:

- **Reporting** grants the hardware page and the four cache-backed status
  endpoints. Snapshot and overview include basic CPU identity and runtime, but
  not the full microcode report or its running revision.
- **Firmware diagnostics** grants the identity and full microcode endpoints
  and the explicit online catalog POST.
- **Settings** grants model access, installed package inventory, and
  administrator apply/sample actions.

The three existing grant IDs remain unchanged. API permissions list specific
actions, not entire controller subtrees; an added action needs its own ACL
entry before existing scoped roles can use it.

The plugin never calls `/api/core/firmware/*`. Native linked pages enforce their
own permissions. Every mutation route is POST-only and respects OPNsense
read-only sessions.

The collector uses fixed local paths, exact command allowlists, absolute
executables, cleared child environments, locale `C`, deadlines, byte limits, and
one sampler lock. No user-supplied command or arbitrary device path reaches a
subprocess. Only allowlisted interface and numeric model fields are persisted.

HTML labels are inserted as text. CSV protects spreadsheet formulas. Release
notes are rendered as text. SQLite directories and files must be private,
single-link regular files; symlinks and unsafe owners are rejected.

Serials, UUIDs, raw DMI, hardware addresses, raw logs, and arbitrary HTML are
not exported. Catalog destinations receive no hardware fields. Local storage,
exports, and native log forwarding remain under the appliance administrator's
control.

This plugin does not synchronize operational samples in HA. It may participate
only in administrator-managed OPNsense configuration transfer; history, RRD,
logs, and exports stay local.
