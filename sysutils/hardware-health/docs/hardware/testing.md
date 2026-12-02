# Testing and release gates

Source checks:

```sh
cargo fmt --all -- --check
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo test --workspace --locked
python3 tests/test_identity.py
python3 -m compileall -q tests
node tests/test_ui.js
node tests/test_settings.js
for file in tests/*.php; do php "$file"; done
sh -n ./+POST_INSTALL ./+POST_DEINSTALL src/opnsense/scripts/hardware-health/collect.sh
shellcheck ./+POST_INSTALL ./+POST_DEINSTALL src/opnsense/scripts/hardware-health/collect.sh
python3 -m venv .venv
.venv/bin/pip install 'Jinja2>=3.1,<4'
.venv/bin/python tests/test_template.py
```

The fixture suite covers runtime classification, partial provider failures,
redaction, native thermal/NVMe/GEOM/SMART/ZFS formats, bounded counters and
events, cache locking and permissions, schema contracts, settings, routes,
scoped ACLs, RRD normalization, and on-demand firmware checks.

Generate release evidence separately:

```sh
cargo deny check licenses sources
cargo audit --file Cargo.lock --deny warnings
cargo cyclonedx --manifest-path collector/Cargo.toml --format json \
  --describe binaries --target x86_64-unknown-freebsd --spec-version 1.6
```

On a matching FreeBSD 15 appliance, run:

```sh
python3 tests/test_package.py /path/to/os-hardware-health.pkg
```

The package test uses a private disposable root to inspect fresh install,
reinstall, file ownership, deletion, and state preservation.

Build a candidate from this plugin directory on a matching FreeBSD host:

```sh
cargo build --workspace --locked --release
make PLUGIN_DEVEL= package
```

Record the plugins framework commit, plugin source revision, binary hash,
manifest, and package hash with the result.

The macOS boot harness requires a separately verified OPNsense disk and candidate
package:

```sh
python3 tests/booted_vm.py /path/to/verified-nano.img \
  /path/to/os-hardware-health.pkg
```

It boots a temporary overlay, mounts local package media, provisions temporary
API keys, pins the guest TLS certificate, validates native ACLs, and checks the
one-minute RRD integration. Outbound VM connectivity is disabled and no live
appliance disk is used.

The exact-predecessor upgrade gate is separately invoked when a verified
installed package is available:

```sh
python3 tests/booted_vm.py /path/to/verified-nano.img \
  /path/to/os-hardware-health.pkg \
  --predecessor /path/to/exact-installed-predecessor.pkg
```

That three-boot fixture externally prepares the canonical model, dashboard,
privilege, generated settings, SQLite/history, and RRD identities before
replacing package-owned files. It verifies removed routes/actions stay removed,
group-only privileges remain inherited rather than copied to users, and existing
RRD files keep their inode. Runtime package hooks do not perform migration.

Record every skipped or failed gate. Hosted tests cannot certify a native
FreeBSD ABI, appliance lifecycle, physical sensors, jail devfs, or catalog
network behavior.
