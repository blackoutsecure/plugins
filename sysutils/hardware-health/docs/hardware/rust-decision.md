# Rust decision

Keep a narrowly scoped Rust collector at the normalization and transactional
state boundary. Native OPNsense owns PHP/Volt, settings, ACLs, configd, cron,
syslog, RRD, and update UX. Native FreeBSD commands and drivers own observation.

Rust is justified for typed partial results, bounded parsing, counter comparison,
redaction, time handling, and private SQLite transactions. Shell remains limited
to a fixed configd/cron launcher and package lifecycle hooks.

The workspace uses Edition 2024, resolver 3, Rust 1.99.1, `Cargo.lock`, no
application `unsafe`, and denied unwrap/expect lints. The direct dependency set
is documented in the [README](../../README.md). No Tokio, Axum, ORM, web server,
provider SDK, or JavaScript framework is added.

PHP/Volt remains the standard OPNsense integration plane for MVC, config,
validation, ACLs, configd, syslog, RRD registration, widgets, and update UX.
Rust is limited to the collector boundary where subprocess deadlines, bounded
parsing, typed partial results, counter comparison, redaction, and transactional
SQLite are materially safer than shell or request-time PHP. A language rewrite
would be considered only if upstream maintainers require it after reviewing that
boundary; duplicate PHP and Rust collectors are not supported.

Do not add vendor-private or unpublished crates until a published, immutable,
licensed release and a second consumer exist. Shared extraction should begin
with contracts or test utilities, not a runtime or UI platform.

Build for the matching FreeBSD ABI away from the firewall. Cross compilation is
not native validation; record the target, compiler, lock, binary, package, and
signature evidence separately.
