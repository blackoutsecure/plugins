#!/usr/bin/env python3
"""Verify package, maintainer, licensing, and canonical identity metadata."""

from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]


makefile = (ROOT / "Makefile").read_text()
cargo = (ROOT / "Cargo.toml").read_text()
manifest = (ROOT / "collector/Cargo.toml").read_text()

assert re.search(r"^PLUGIN_NAME=\s+hardware-health$", makefile, re.MULTILINE)
assert re.search(r"^PLUGIN_VERSION=\s+0\.3\.0$", makefile, re.MULTILINE)
assert re.search(
    r"^PLUGIN_MAINTAINER=\s+N/A$", makefile, re.MULTILINE
)
assert re.search(
    r"^PLUGIN_WWW=\s+https://github\.com/blackoutsecure/plugins/tree/master/sysutils/hardware-health$",
    makefile,
    re.MULTILINE,
)
assert re.search(r"^PLUGIN_LICENSE=\s+BSD2CLAUSE$", makefile, re.MULTILINE)
assert re.search(r"^PLUGIN_TIER=\s+4$", makefile, re.MULTILINE)
dependencies = re.search(r"^PLUGIN_DEPENDS=\s+(.+)$", makefile, re.MULTILINE)
assert dependencies and set(dependencies.group(1).split()) == {"sqlite3", "smartmontools", "dmidecode", "curl", "x86info"}

assert re.search(r'^version = "0\.3\.0"$', cargo, re.MULTILINE)
assert 'authors = ["Hardware Health contributors"]' in cargo
assert 'license = "BSD-2-Clause"' in cargo
assert (
    'repository = "https://github.com/blackoutsecure/plugins"' in cargo
)
assert re.search(r"^publish\.workspace = true$", manifest, re.MULTILINE)
assert not re.search(r'^regex\s*=', manifest, re.MULTILINE)

required = [
    "LICENSE",
    "NOTICE",
    "ATTRIBUTION.md",
    "MAINTAINERS.md",
    "CONTRIBUTING.md",
    "docs/hardware/cwwk-nseries.md",
    "src/opnsense/mvc/app/models/OPNsense/HardwareHealth/HardwareHealth.xml",
    "src/opnsense/mvc/app/views/OPNsense/HardwareHealth/index.volt",
]
for relative in required:
    assert (ROOT / relative).is_file(), relative

for text in ("Bl" + "ackOut Secure", "black" + "outsecure.app", "@black" + "outsecure"):
    assert not any(
        text.casefold() in path.read_text(errors="ignore").casefold()
        for path in ROOT.rglob("*")
        if path.is_file()
        and ".git" not in path.parts
        and "target" not in path.parts
    ), text

print("Package metadata, maintainer, license, and canonical identity checks passed.")
