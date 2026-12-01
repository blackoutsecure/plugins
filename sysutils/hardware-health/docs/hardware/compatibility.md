# Compatibility evidence

`0.3.0` is an unreleased candidate. Evidence applies only to the revision
and environment in which it was collected.

## Verified in the current worktree

- Rust format, Clippy, locked unit/fixture tests, and the fixed command policy.
- Node UI/export/settings fixtures.
- PHP route, ACL, model, RRD, controller, and lifecycle fixtures.
- Shell syntax and ShellCheck for package and launcher scripts.
- Jinja rendering, XML well-formedness, source/license policy, lock consistency,
  and secret scanning in the hosted workflow.

These are source-level and Linux/macOS-hosted checks. They do not prove runtime
behavior on FreeBSD or a packaged appliance.

## Native package and live provider evidence

The FreeBSD 15.1 amd64 package lifecycle check for submission revision
`5129149d2302568e5071dac2440c339a9a22197f` passed. Its package was installed
on OPNsense 26.7.10, and all source-owned installed files matched the imported
`sysutils/hardware-health` tree. The report, History, and inventory still require
live browser validation for the exact integrated build.

On 2026-11-26, read-only SSH checks on the target appliance confirmed the
`netstat -rn -f` default-route shape and the OPNsense 26.7.10 `Gateways` /
`GatewayGroups` model contracts used for assignment and failover-tier context.
They returned a physical default-route interface and a configured tier-2
backup, without exposing gateway addresses to Hardware Health.

## Remaining release and compatibility gates

- A matching package build, ABI linkage, manifest, and install for the exact
  revision being released.
- The booted OPNsense VM lifecycle harness.
- Coverage across a representative motherboard/BIOS/NIC/storage fleet.
- ATA standby behavior, SFP output variants, ZFS fault paths, ECC/MCA/PCIe,
  jail devfs restrictions, ARM/aarch64, and IoT hardware.
- Live OPNsense Health/RRD discovery on a target release.
- Live official catalog contracts.

The repository's VM harness must be run against a matching verified disk and
candidate package before any release status is claimed. Record OPNsense/FreeBSD,
architecture, compiler, dependency lock, binary/package hashes, and each failed
or skipped gate. A missing security, dependency, package, or native runtime gate
is a failed gate, not an assurance gap that can be ignored.
