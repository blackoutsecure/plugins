# CWWK N-series 10GbE firewall reference

This note records the source-backed capabilities and the remaining identity
uncertainty for the exact configuration being evaluated. It deliberately omits
order, payment, address, and other customer data.

## Test configuration

The appliance was physically confirmed by the owner as:

- Intel N150 reported by the live FreeBSD CPU model;
- 4 x Intel I226-V 2.5GbE;
- 2 x SFP+ 10GbE;
- 32 GB DDR5;
- 1 TB SSD;
- compact chassis with the factory turbo fan installed.

The shared [CWWK technical-support Drive folder](https://drive.google.com/drive/folders/1mXD66LiTYzdEqDXu2x8rDTRT0v_-z8vJ)
is for the **S1/S2/S6/S8 CW-ADLN-SFP+ family**. Its manual identifies two
Intel I226-V ports and two Intel 82599ES SFP+ ports. Its BIOS files are named
`2L+2SFP_4L`, meaning two copper LAN plus two SFP+ ports: four external LAN
ports total.

That folder is **not** the right source for this appliance. Live hardware
inventory confirmed the six-port layout as four Intel I226-V 8086:125c
controllers plus two Intel 82599ES 8086:10fb controllers, exposed as
`igc0` through `igc3` and `ix0` through `ix1`. The system did not expose a
manufacturer or product DMI string, so the motherboard revision and BIOS family
remain unverified.

Nearest vendor matches:

- S6-N100: 2 x I226-V and 2 x Intel 82599ES SFP+.
- F13/S3 N100: 4 x I226-V plus an Intel 82599ES PCIe card with 2 x SFP+.
- CW-U2 rackmount family: 4 x I226-V plus optional 2 x SFP+ expansion.
- The Drive's S1/S2/S6/S8 board: 2 x I226-V plus 2 x SFP+, **not this unit**.

Those facts make exact `pciconf` controller IDs, the live interface mapping,
the physical port count, and the physical board revision decisive; a folder
title or purchase description alone must not select a BIOS.

## Shared Drive inventory and applicability

| Item | What it is | Applicability |
| --- | --- | --- |
| `20241126-BIOS File-(2L+2SFP_4L) (N100-I3-N305-N150-N355).iso` | 18.7 MB firmware ISO dated in its filename 2024-11-26 | Only for the 2 x I226-V + 2 x SFP+ S1/S2/S6/S8 family after the updater model screen matches. |
| `20250612-BIOS File-(2L+2SFP_4L) (N100-I3-N305-N150-N355).iso` | 19.4 MB firmware ISO dated in its filename 2025-06-12 | Newer by filename and upload timing, but no visible changelog or checksum makes it automatically correct. |
| `Copy of BIOS Update Guide Manual.pdf` | Nine-page Ventoy/UEFI update walkthrough | Correct process reference for the 2+2 family; the author says another board was used for the images and requires on-screen model verification. |
| `Copy of BIOS Update Notes.txt` | Two-item safety note | Says to unplug the NVMe SSD before updating and to follow the video for the bootable USB. |
| `Copy of How to create a bootable USB Stick to flash the BIOS.mkv` | 74.2 MB video | Demonstrates update-media preparation; not an appliance driver. |
| `Copy of Update the BIOS process.mp4` | 22.3 MB video | Demonstrates the flash sequence; not proof that the ISO suits the purchased board. |
| Root SFP+ BIOS User Manual | Eleven-page `CW-ADLN-SFP+` manual, release V1.1 | Strongest identity source: 2 x I226-V, 2 x 82599ES, 2 fan headers, pinouts, and BIOS keys. |
| Driver folder | Chipset, Ethernet, Graphics, ME and Realtek audio archives plus an I226-V Windows Server video | Windows/Windows Server support files, not OPNsense/FreeBSD drivers. |

`Intel_Ethernet.zip` contains `Wired_driver_28.2.1_x64` and a README. The
`_x64` Windows archive is not a FreeBSD/OPNsense package.

## Verified and constrained hardware facts

| Area | Evidence and supported interpretation |
| --- | --- |
| CPU | FreeBSD reports Intel N150. Use the live CPU model rather than assuming an N100 variant. |
| CPU thermal | FreeBSD `coretemp` can expose `dev.cpu.N.temperature`, `dev.cpu.N.coretemp.tjmax`, and `dev.cpu.N.coretemp.delta`. The live Tjmax sysctl is authoritative. |
| Fan installed/activity | The owner confirmed the factory fan is physically installed. FreeBSD has a native read-only `ncthwm(4)` provider for Nuvoton NCT6779/NCT6796D-E `CPUFAN`, `SYSFAN` and `AUXFAN*` RPM sysctls. It may or may not attach to this board. Zero RPM is ambiguous; no RPM MIB means not exposed, not absent. |
| 2.5GbE | Intel I226-V uses FreeBSD `igc`. The listing's four-port claim is independently safe to observe, but Hardware Health does not infer health merely from the expected count. |
| 10GbE SFP+ | Live `pciconf` confirmed two Intel 82599ES 8086:10fb controllers bound as `ix0` and `ix1`, matching the physical two-port SFP+ topology. |
| Expansion chassis | The matching 4+2 manual describes a physical PCIe x8 slot with x4 signal for the 82599ES card and a 5.18 x 6.1 x 2.36 inch chassis. |
| SFP diagnostics | `ifconfig -v` can expose module identity plus module temperature, voltage, receive/transmit power and bias current where the driver/module provides them. The plugin never guesses an SFP temperature limit. |
| Storage | The ordered 1 TB drive can be NVMe or another GEOM device depending on the final build. Native NVMe and optional ATA SMART with standby checking are supported; drive-reported warnings take priority. |
| Cooling | The verified 4+2 product-class manual describes **dual-heat-pipe turbo-fan active cooling**, not passive fanless operation. The owner confirmed that the fan was factory-installed. Keep it installed; a missing or failed fan is not an expected state. |
| Power | The 2+2 manual specifies 12 V DC with a 5.5 x 2.5 mm connector. Its PWR-OUT header exposes GND and 12 V; never infer current capacity from voltage alone. |
| Expansion | The 2+2 manual specifies one DDR5-4800 SO-DIMM, 1.1 V, up to 48 GB; one M.2 2280 PCIe x1 NVMe slot; one SATA 3.0 port; two COM headers; M.2 Key-E; GPIO; PWR-OUT; and SATA power. |

## Normal operating conditions

Hardware Health reads the live `coretemp.tjmax` value and treats a temperature
at the limit, or a `coretemp.delta` at or below zero, as critical. It does not
hard-code an N100 limit into an N150 profile. The default 80 °C warning and
95 °C critical values are conservative administrator policy; selecting the
profile does not change them.

The Drive's 2+2 manual states **0–60 °C operating** and **-40–80 °C
non-operating** at 5–95% non-condensing humidity. The 4+2 active-cooling
manual/product family is separate and was not shown in that Drive folder, so
do not apply the 2+2 ambient range to this chassis. Hardware Health has no
ambient sensor and does not turn any vendor range into an automatic alert.

Use unobstructed passive-airflow clearance, avoid heat-trapping cabinets, and
trend CPU and drive temperature under the actual firewall load. Treat a rising
trend, repeated throttling, NVMe warnings, or SFP/link errors as separate
evidence; do not assume CPU load or one reading proves a fault.

### Fan decision for the confirmed 4+2 unit

**Keep the factory fan.** The matching 4+2 expansion product family is actively
cooled, and the owner confirmed the unit came with the fan. The 82599ES card is
a powered PCIe expansion device and needs airflow in addition to the CPU
cooler. A fanless SFP+ module alone is not the same as a fanless 82599ES
system.

At the next maintenance window, verify that the fan spins at boot and remains
clear of dust. During sustained two-SFP traffic, investigate if CPU Tjmax
headroom falls below about 10 °C, the CPU repeatedly reaches the configured
95 °C critical threshold, SFP DOM values approach the module's own limit, or
link/counter errors rise. Do not add a second fan blindly; first preserve the
intended airflow path across the CPU assembly and 82599ES card.

Hardware Health shows three distinct fan outcomes:

1. **Active:** a native FreeBSD fan/RPM sysctl reports a positive RPM.
2. **0 RPM:** the driver reports a stopped or temperature-controlled idle fan;
   wiring, BIOS policy, and physical motion still need confirmation.
3. **Not exposed:** no FreeBSD tachometer MIB is available. This matches CWWK
   boards whose fan header is visible to BIOS/EC but is not exposed by a native
   driver; it is not evidence that the installed fan is missing.

CWWK's official replacement is the
[Block Chassis cooling-fan product](https://cwwk.com/products/cpu-cooling-fan-compatible-with-block-chassis-mini-pc-firewall),
whose compatibility text lists **S3** among the supported block-chassis
products and N100 among the supported CPUs. The store offers `Fan only` and
`Fan + heatsink`; its visible product page does not state a nominal RPM, RPM
range, current draw, or exact fan dimensions. The replacement listing therefore
cannot be used to infer the running RPM of your installed fan.

Hardware Health instead reads the live RPM tachometer from FreeBSD when a board
`ncthwm(4)` driver exposes one. If the CWWK EC/Super-I/O fan header remains visible only to
BIOS and not to FreeBSD, the plugin reports `not_exposed`; use the BIOS fan page
or a visual/tachometer check rather than guessing an RPM.

Order it only if the installed fan fails, and confirm the chassis
label and whether you need `Fan only` or `Fan + heatsink`; preserve the
existing CPU heatsink and 4-pin 12 V wiring.
Do not connect a 5 V or three-wire fan to the header without verified
compatibility.

## Native FreeBSD and OPNsense observation

The profile is read-only and uses these native providers:

| Need | Source |
| --- | --- |
| CPU temperature, Tjmax and headroom | `sysctl dev.cpu.N.temperature dev.cpu.N.coretemp` |
| Fan tachometers | Exact read-only `sysctl -i dev.ncthwm.{0..3}`; no module load or fan control |
| CPU model and architecture | `sysctl hw.model hw.machine_arch` |
| PCI controllers and driver binding | `pciconf -lv` during initial device verification |
| I226-V status/counters | `ifconfig` and `dev.igc.N.mac_stats` where exposed |
| 82599ES status/counters | `ifconfig` and `dev.ix.N.mac_stats` where exposed |
| SFP identity/DOM | `ifconfig -m -v` with bounded numeric parsing and serial redaction |
| NVMe health/temperature | `nvmecontrol logpage -r -p 2` |
| Local package/CPU microcode | `pkg query` and included `x86info` where the running revision is exposed; no module loading |
| SMBIOS/BIOS identity | native `kenv smbios.*`, optionally `dmidecode` |

The NICs do not expose a reliable onboard temperature through the supported
FreeBSD `igc` or `ix` paths. SFP module values, when available, are measurements
only. A missing SFP value, fan value, board sensor, or TPM value is not a
failure.

FreeBSD `ix` has an `hw.ix.unsupported_sfp` loader tunable for unsupported
modules. Hardware Health never changes it. Enabling that tunable can alter the
driver's allowlist without proving module compatibility; diagnose the exact SFP
vendor/part, optical budget, and link/counter evidence first.

## BIOS, drivers, and downloads

CWWK identifies its firmware as AMI/UEFI and publishes a bootable-media BIOS
update workflow rather than a versioned catalog. The shared guide explicitly
says its screenshots use another motherboard because the author's exact
purchased model was not available, even though the procedure is claimed to be
common. Community DMI examples show
BIOS version `5.27`, but the version appears across different boards and dates;
it is not a safe firmware selector.

Community DMI examples, not authoritative data for this purchased board, show:

| Community example | System identity | BIOS example |
| --- | --- | --- |
| CW-AD4L-N V1 | maker `CWWK`, product `CW-AD4L-N V1` | AMI `5.27`, date `04/04/2023` |
| CW-ADLN-6L | maker `CWWK`, product `CW-ADLN-6L` | AMI `5.27`, date `08/23/2023` |

Those examples come from the public
[CWWK DMI collection](https://github.com/bsdhw/DMI/tree/4b999a3c33eb3348af14bcd29298e58d126a3588/Desktop/CWWK).
They prove that `CWWK` is only a weak manufacturer hint and that BIOS `5.27`
is not a model identifier. A live, redacted DMI read is required for this unit.

- [CWWK product page](https://cwwk.net/products/cwwk-12th-generation-n-series-8-core-new-member-affordable-version-n305-n200-n100-fanless-low-power-consumption-micro-mini-industrial-control-host-soft-routing?variant=44602367181032)
- [CWWK quick-start/manual page 161](https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/161)
- [CWWK hardware page 411](https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/411)
- [CWWK BIOS update guidance](https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/191)
- [CWWK N100/SFP+ BIOS candidate page 325](https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/325)
- [CWWK driver catalog](https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/176)
- [CWWK S1/S2/S6/S8 shared support folder](https://drive.google.com/drive/folders/1mXD66LiTYzdEqDXu2x8rDTRT0v_-z8vJ)
- [CWWK S3 4 x I226-V + 2 x 82599ES SFP+ product page](https://cwwk.com/products/cwwk-mini-pc-router-micro-firewall-appliance-2-x-10gbe-sfp-core-i5-1240p-opnsense-hardware-4-x-i226v-2-5gbe-lan-ports-console-com-router-os-ddr5-16gb-ram-512gb-nvme-ssd-copy)
- [CWWK block-chassis cooling fan](https://cwwk.com/products/cpu-cooling-fan-compatible-with-block-chassis-mini-pc-firewall)
- [CWWK OPNsense notes](https://doc.x86pi.cn/#/docs/fs/VXCQuW3XQSosL8RRJL2ixp/196)
- [Intel N100 specifications (2+2 reference)](https://www.intel.com/content/www/us/en/products/sku/231803/intel-processor-n100-6m-cache-up-to-3-40-ghz/specifications.html)
- [Intel I226-V specifications](https://www.intel.com/content/www/us/en/products/sku/210599/intel-ethernet-controller-i226v/specifications.html)
- [FreeBSD `igc(4)`](https://man.freebsd.org/cgi/man.cgi?query=igc&sektion=4&manpath=FreeBSD+15.0-RELEASE+and+Ports)
- [FreeBSD `ix(4)`](https://man.freebsd.org/cgi/man.cgi?query=ix&sektion=4&manpath=FreeBSD+15.0-RELEASE+and+Ports)
- [FreeBSD `coretemp(4)`](https://man.freebsd.org/cgi/man.cgi?query=coretemp&sektion=4&manpath=FreeBSD+15.0-RELEASE+and+Ports)

CWWK's shared driver archive is for Windows/Windows Server. OPNsense uses the native
FreeBSD `igc` and `ix` drivers and must not receive those Windows packages.
The two shared BIOS ISO filenames are explicitly `2L+2SFP_4L`; neither is
evidence for a 4L+2SFP board. Hardware Health does not download, stage,
checksum, compare, or flash them.

Before any administrator-controlled firmware work:

1. Read the physical board revision label and chassis SKU.
2. Save configuration and image the appliance.
3. Record DMI identity, `pciconf -lv`, the installed BIOS version/date and
   the physical count of RJ45 and SFP+ ports.
4. Obtain written, model-specific CWWK confirmation.
5. If authorized for the matching 2+2 board, unplug the NVMe SSD, prepare a
   Ventoy USB, match the updater's displayed motherboard model, keep stable
   power, do not interrupt either restart, and verify the BIOS version.

## Read-only first-boot checks

```sh
kenv | grep '^smbios'
pciconf -lv
sysctl dev.cpu.0.temperature dev.cpu.0.coretemp
ifconfig -l
ifconfig -v ix0
ifconfig -v igc0
nvmecontrol logpage -r -p 2 /dev/nvme0
dmesg | grep -i microcode
```

Run them only under the appliance administrator's normal authorization. Review
and redact serials, UUIDs, MAC addresses, and private configuration before
sharing output.
