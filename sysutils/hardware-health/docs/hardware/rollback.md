# Rollback

Keep a verified same-identity package, hashes and private config/history
backup before replacement. Reinstall that package in place:

```sh
pkg add -f /path/to/verified-os-hardware-health.pkg
configctl webgui restart
```

Confirm `/ui/hardwarehealth`, the saved settings, SQLite integrity and one
cron job before accepting rollback. Settings and history are not package-owned
files, and removal does not erase them. The database sample/event schema is
stable; releases must handle added JSON fields and cache tables safely.
Do not install a differently named release over this package or rely on
compatibility routes or data migration hooks.

Manual motherboard references live in the OPNsense configuration rather than
the collector settings file. Older packages do not display those references;
keep a configuration backup before changing versions.

The manual web GUI restart briefly interrupts web sessions, not firewall
or network services. The package never performs it automatically.
If restoring data becomes necessary, suspend only the sampler through Settings
or during planned maintenance and restore a verified consistent backup.
