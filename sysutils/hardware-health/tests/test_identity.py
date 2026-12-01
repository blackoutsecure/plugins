#!/usr/bin/env python3
"""Reject removed technical and display identities in every source path/file."""

from pathlib import Path
import subprocess

# Numeric spellings keep the forbidden identifiers out of the source tree itself.
REMOVED = tuple(bytes(value).lower() for value in (
    (104, 119, 111, 98, 115, 101, 114, 118, 97, 98, 105, 108, 105, 116, 121),
    (104, 119, 45, 111, 98, 115, 101, 114, 118, 97, 98, 105, 108, 105, 116, 121),
    (104, 119, 111, 98, 115),
    (104, 97, 114, 100, 119, 97, 114, 101, 32, 111, 98, 115, 101, 114, 118, 97, 98, 105, 108, 105, 116, 121),
))


def verify_group_upgrade_fixture(root):
    fixture = (root / "tests/booted_upgrade.py").read_text()
    required = (
        "'/opnsense/system/user/priv | /opnsense/system/group/priv'",
        "'hh_group_reporter'=>'',",
        "$user->uid = (string)$fixtureUid++",
        "'Upgrade fixture UIDs are not numeric and unique'",
        "ctype_digit($groupUid)",
        "$group->member = $groupUid",
        "provision_group_reader(console, keys)",
        'username="hh_group_reporter"',
        "getUserPrivs('hh_group_reporter')",
        "'Group-only user unexpectedly has a direct privilege'",
    )
    missing = [value for value in required if value not in fixture]
    if missing:
        raise SystemExit("Strict group-upgrade fixture markers missing:\n" + "\n".join(missing))


def main():
    root = Path(__file__).resolve().parents[1]
    names = subprocess.check_output(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], cwd=root
    ).split(b"\0")
    matches = []
    for name in sorted(set(names) - {b""}):
        path = root / name.decode()
        if not path.exists():
            continue
        if any(token in name.lower() for token in REMOVED):
            matches.append(f"path: {name.decode()}")
        if path.is_file() and any(token in path.read_bytes().lower() for token in REMOVED):
            matches.append(f"content: {name.decode()}")
    if matches:
        raise SystemExit("Removed identity found:\n" + "\n".join(matches))
    verify_group_upgrade_fixture(root)
    print("Strict case-insensitive identity scan: zero matches in source paths and contents.")


if __name__ == "__main__":
    main()
