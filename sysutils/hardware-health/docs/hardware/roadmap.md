# Verification roadmap

Prioritize evidence before breadth:

1. Build and install `0.3.0` on the matching FreeBSD/OPNsense ABI and rerun the
   booted-VM harness.
2. Verify physical NVMe, ATA standby, `ix`/`igc`, ZFS fault, SMBIOS/DMI, firmware,
   and boot-method variants.
3. Exercise a jail with default devfs so unsupported device state and host-derived
   identity are reported without false failures.
4. Verify ARM/IoT only on actual supported OPNsense/FreeBSD images; do not infer
   support from generic Rust or source portability.
5. Add provider adapters only after a stable read-only interface and target
   fixtures exist.

Potential candidates are IPMI FRU/SEL, board sensors, UPS via a mature local API,
more ZFS detail, verified SFP DOM, and bounded PCI inventory. Automatic module
loading, hardware controls, disk tests, firmware flashing, autonomous repair,
and external AI remediation are outside the roadmap.

Optional shared Rust extraction should start with evidence types and test
utilities, not a broad runtime. A shared Dioxus or application platform is not
used because OPNsense already owns the frontend.
