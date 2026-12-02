#!/usr/bin/env python3
"""Exercise the package in a disposable FreeBSD root."""

import hashlib
import json
import pathlib
import sqlite3
import subprocess
import sys
import tempfile

PACKAGE = "os-hardware-health"


def run(args, expected=True):
    result = subprocess.run(args, capture_output=True, text=True, timeout=40)
    if (result.returncode == 0) != expected:
        raise RuntimeError(f"{args}: {result.stdout}\n{result.stderr}")
    return result.stdout.strip()


def pkg(root, *args, expected=True):
    if not root.is_dir() or root.is_symlink() or root.parent.parent != pathlib.Path("/var/tmp"):
        raise ValueError("pkg must run inside a private disposable root under /var/tmp")
    return run(
        ["/usr/sbin/pkg", "-r", str(root), "-o", "REPO_AUTOUPDATE=false", *args],
        expected,
    )


def manifest(path):
    data = json.loads(run(["/usr/bin/tar", "-xOf", str(path), "+MANIFEST"]))
    assert data["name"] == PACKAGE
    assert data["abi"] == "FreeBSD:15:amd64"
    assert data["maintainer"] == "N/A"
    assert data["licenselogic"] == "single"
    assert data["licenses"] == ["BSD2CLAUSE"]
    assert set(data["deps"]) == {"sqlite3", "smartmontools", "dmidecode", "curl", "x86info"}
    files = {pathlib.PurePosixPath(f.lstrip("/")) for f in data["files"]}
    license_dir = pathlib.PurePosixPath("usr/local/share/licenses") / PACKAGE
    assert len([f for f in files if "cron.d" in f.parts]) == 1
    assert all(f.parts[:2] == ("usr", "local") and ".." not in f.parts for f in files)
    checksums = {
        file: hashlib.sha256(
            subprocess.check_output(
                ["/usr/bin/tar", "-xOf", str(path), "/" + str(file)], timeout=40
            )
        ).hexdigest()
        for file in files
    }
    source = pathlib.Path(__file__).resolve().parents[1]
    for name in ("LICENSE", "NOTICE", "ATTRIBUTION.md"):
        expected = hashlib.sha256((source / name).read_bytes()).hexdigest()
        assert checksums.get(license_dir / name) == expected, name
    return checksums


def seed_state(root):
    state = root / "var/db/hardware-health"
    state.mkdir(mode=0o700, parents=True)
    conf = root / "usr/local/etc/hardware-health.conf"
    config = root / "conf/config.xml"
    config.parent.mkdir()
    conf.parent.mkdir(exist_ok=True, parents=True)
    conf.write_text("[general]\nenabled=0\ninterval=90\nlogs=0\ninterfaces=ix0\n")
    config.write_text("<opnsense><OPNsense><hardwarehealth/></OPNsense></opnsense>")
    database = state / "samples.sqlite"
    with sqlite3.connect(database) as db:
        db.execute("CREATE TABLE samples(epoch REAL PRIMARY KEY, payload TEXT NOT NULL)")
        db.execute(
            "INSERT INTO samples VALUES (1700000000, ?)",
            ('{"cpu":{"cores":[]},"acpi":{},"nvme":[],"nic":[]}',),
        )
    database.chmod(0o600)
    return {
        path: hashlib.sha256(path.read_bytes()).hexdigest()
        for path in (conf, config, database)
    }


def preserved(state):
    for path, checksum in state.items():
        assert hashlib.sha256(path.read_bytes()).hexdigest() == checksum, path


def identity(root, files):
    assert pkg(root, "query", "%n:%o", PACKAGE) == f"{PACKAGE}:opnsense/{PACKAGE}"
    for file, checksum in files.items():
        assert hashlib.sha256((root / file).read_bytes()).hexdigest() == checksum, file


def main():
    if sys.platform != "freebsd15" or len(sys.argv) != 2:
        raise SystemExit("Usage on FreeBSD 15: test_package.py candidate.pkg")
    candidate = pathlib.Path(sys.argv[1]).resolve(strict=True)
    files = manifest(candidate)
    with tempfile.TemporaryDirectory(
        prefix="hardware-health-lifecycle.", dir="/var/tmp"
    ) as directory:
        root = pathlib.Path(directory) / "root"
        root.mkdir(mode=0o700)
        pkg(root, "add", "-M", str(candidate))
        identity(root, files)
        state = seed_state(root)
        pkg(root, "delete", "-y", PACKAGE)
        assert not any((root / file).exists() for file in files)
        preserved(state)

        pkg(root, "add", "-M", str(candidate))
        identity(root, files)
        preserved(state)
        pkg(root, "add", "-Mf", str(candidate))
        identity(root, files)
        preserved(state)
    print("Fresh install, same-name reinstall, force reinstall and removal preserved state.")


if __name__ == "__main__":
    main()
