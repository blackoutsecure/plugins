# Changelog

## 0.3.0 — unreleased

- Replaced the dual plugin namespace with one canonical
  `OPNsense\HardwareHealth`, `hardwarehealth`, `hardware-health` surface across
  MVC, settings, configd, cron, storage, RRD, widgets, assets, and tests.
- Added explicit direct-host, VM, FreeBSD-jail/container, and unknown runtime
  classification. Added architecture, operating-system, isolation, hypervisor,
  and native boot-method reporting without treating guest or jail identity as
  physical-host truth.
- Kept firmware and OPNsense update operations behind their native owners.
  Official catalog checks run on request without a separate enable switch.
- Added common VM guest interface families for status-only observation while
  retaining precise `ix`/`igc` driver-fault boundaries.
- Removed direct regex and no-longer-collected performance fields from the Rust
  dependency and sample surfaces.
- Raised the snapshot/feed schema to 2 and made the generated settings parser
  reject unknown fields.
- Added vendor-neutral package metadata, native OPNsense iconography, and
  upstream contribution guidance without a sponsor or personal maintainer.
- Added a conservative CWWK N100 firewall profile, native PCI network identity,
  FreeBSD coretemp Tjmax/headroom, and bounded SFP DOM readings. Exact board and
  firmware selection remain explicit evidence gates.
- Clarified that ACPI Zone 0 is a separate firmware-defined source and labels
  unchanged saved readings without treating a flat trace as a stale sampler.
- Kept a NIC fault warning through one clean confirmation interval instead of
  reporting healthy immediately after a newly observed counter increase.
- Added active-default-route and OPNsense failover-tier context to NIC findings,
  with a focused interface fault trend and a default-route history chart. Gateway
  loss, latency and failover decisions stay in native Gateway Status.
- Simplified Hardware Overview with a prioritized diagnosis, recent trends, and
  direct links to detailed evidence. Assigned or explicitly selected ports are
  distinguished from unused spares; missing carrier and counter data is not
  reported as healthy.
- Organized Devices & Inventory by component, with carrier and routing roles
  side by side, a device-reported NVMe spare gauge, and searchable technical
  tables that expand only when needed.
- Refined the Latest findings panel so its keyboard-accessible scrollbar
  appears only when findings overflow.
- Simplified hardware and source status indicators to accessible green checks,
  yellow caution triangles, and red critical X marks, while keeping unknown and
  disabled data distinct.
- Added manufacturer support links and optional administrator-provided board
  references, without treating topology matches or manual entries as verified
  hardware identity or firmware compatibility.
- Converted CPU and NVMe threshold inputs and labels with the temperature
  unit selector while retaining whole Celsius values in saved settings.
- Added a Settings About section with installed versions, dependency status,
  and the source repository. Installation and removal remain native
  OPNsense actions.
- Improved form, link, alert, and status contrast in the native themes. History
  charts match their legends and redraw when OPNsense Auto changes theme.
- Organized BIOS & UEFI around reported firmware, cached boot/date evidence,
  field coverage, and a separate microcode package table. Catalog results no
  longer replace the offline identity or diagnostics.
- Separated CPU microcode plugin applicability, installed versions, and the
  running revision in Settings. Identify Intel and AMD from local CPU evidence
  and show why optional readers may help or why evidence is unavailable.
- Reused native platform and boot-log reads. History filters no longer rebuild
  hardware inventory rows, and package tests verify the bundled license notices.
- Limited API grants to named actions and kept full microcode evidence in the
  firmware diagnostics endpoints without changing the existing grant IDs.
- Enabled the native OPNsense integration defaults for bounded log correlation,
  NVMe state syslog, and supplemental Health RRD while preserving saved opt-outs.
- Reworked package and booted-VM checks around the canonical package lifecycle.

This version is a clean-break candidate. No aliases or stored-state conversion
are provided.
