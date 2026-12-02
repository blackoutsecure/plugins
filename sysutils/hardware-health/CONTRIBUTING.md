# Contributing

Use this repository's local rules and the OPNsense contribution conventions.
Search issues and pull requests before starting, keep changes narrow, add a
focused test, and report only checks that actually ran.

Run the commands in [testing](docs/hardware/testing.md). Native OPNsense,
FreeBSD, package, and hardware behavior must be identified separately from the
hosted Linux/macOS fixtures.

Preserve these boundaries:

- OPNsense owns authentication, ACLs, settings, configd, RRD, logs, and updates.
- FreeBSD owns hardware discovery and commands.
- Hardware Health is read-only; do not add firmware writes, module loading,
  package installation, disk tests, or automatic remediation.
- Missing, disabled, unsupported, permission-denied, and failed sources remain
  distinct. None may be rendered as success-shaped data.
- Catalog network access is fixed-destination, on-demand, POST-only, and free
  of hardware identifiers.
- Do not add a dependency without checking its license, need, transitive cost,
  OPNsense/FreeBSD availability, and runtime boundary.

Contributions are licensed under the repository's
[BSD-2-Clause license](LICENSE). Do not include secrets, serial numbers,
configuration backups, raw logs, or personal data.

## Official OPNsense submission

Discuss the scope of the proposed `sysutils/hardware-health` plugin in
[opnsense/plugins#5991](https://github.com/opnsense/plugins/issues/5991)
before opening a code PR. The official plugin collection is the target for
this integration; changes to built-in Reporting Health or Gateway Status
are outside the proposal.

The source is maintained in
[blackoutsecure/plugins](https://github.com/blackoutsecure/plugins/tree/master/sysutils/hardware-health).
Changes belong under `sysutils/hardware-health` against upstream `master`.
Do not add package binaries, generated targets, or appliance data.

Follow the [upstream contribution guidelines](https://github.com/opnsense/plugins/blob/master/CONTRIBUTING.md).
A focused source PR needs public, redistributable source, BSD-2-Clause
licensing for submitted plugin code, and a confirmed maintainer. A separate
FreeBSD source port for the collector is an option for upstream discussion;
do not include a precompiled collector or `.pkg` in the PR. The first-party
candidate is BSD-2-Clause. Use the upstream PR template to disclose any AI
assistance (tool, model, and extent) and report the native release gates that
ran.
