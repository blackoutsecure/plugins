# Install a candidate

This candidate is not distributed through the official OPNsense plugin
catalog. Build from `sysutils/hardware-health` in this plugins checkout on an
independent FreeBSD/OPNsense host matching the target ABI. The build host needs
the pinned Rust toolchain from
`rust-toolchain.toml`, `pkgconf`, and the target `sqlite3`, `smartmontools`,
and `dmidecode` packages so their versions can be recorded in the manifest.
`curl` is optional and only needed when exercising the separately authorized
catalog provider. Run from this plugin directory:

```sh
cargo build --workspace --locked --release
make PLUGIN_DEVEL= package
```

Inspect the package manifest, maintainer, dependencies, ABI, owned files, hook
contents, binary linkage, and hashes. Run the [release gates](testing.md) before
installing.
For a replacement of an existing differently identified installation, complete
the external [upgrade prerequisites](upgrade.md) before the package step.

```sh
pkg add /path/to/os-hardware-health-0.3.0.pkg
```

Back up OPNsense configuration and stop the sampler before copying or restoring
its private SQLite database. The package installs one cron entry and does not
restart configd, the web GUI, or network services.

Repository installs resolve `sqlite3`, `smartmontools`, and `dmidecode` as
dependencies. For a local `pkg add`, install these dependencies first or put
their matching package archives alongside the candidate; `pkg add` searches
that directory for missing dependencies. SMART and extended DMI collection
remain separately controlled by Settings. This does not install or load
hardware-specific kernel drivers.

A clean normal-root install generates
`/usr/local/etc/hardware-health.conf` when it is absent. If generation fails,
retry only after reviewing the reported error:

```sh
configctl template reload OPNsense/HardwareHealth
```

An in-place replacement of PHP/Volt may require an explicitly approved web GUI
restart:

```sh
configctl webgui restart
```

This interrupts web sessions only; it is never run by the package hook.

The canonical page is `/ui/hardwarehealth`. Its first sample is normally written
by cron. On a maintenance window, administrators may validate a cached report:

```sh
configctl hardware-health snapshot
configctl hardware-health sample
configctl hardware-health firmware_identity
/usr/local/libexec/hardware-health --metrics
```

Ordinary removal preserves administrator configuration and diagnostic history.
The package-owned binary, UI, model, template, action, widget, and single
cron file are removed. Native ACL/menu caches are invalidated, while OPNsense-
owned configuration, syslog retention, RRD files and private history are not
purged automatically.
