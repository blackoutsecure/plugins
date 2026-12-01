use jiff::Timestamp;

use crate::{
    collect::Snapshot,
    domain::{Availability, Health, Metrics},
    platform::{NVME_FAULT, NVME_RECOVERY, SYSLOG_IDENT, Sources, Tool},
};

pub fn provider_changes(previous: Option<&Snapshot>, current: &Snapshot) {
    for (source, state) in &current.sources {
        let old = previous.and_then(|snapshot| snapshot.sources.get(source));
        let failure = |value| {
            matches!(
                value,
                Availability::CollectorFailed | Availability::PermissionDenied
            )
        };
        if old == Some(state) {
            continue;
        }
        if failure(*state) {
            tracing::warn!(code = "provider_failed", collector = source, capability = ?state);
        } else if *state == Availability::Present && old.copied().is_some_and(failure) {
            tracing::info!(code = "provider_recovered", collector = source);
        }
    }
    if current.meta["inventory_fingerprint"].is_string()
        && let Some(previous) = previous
        && previous.meta["inventory_baseline"].is_string()
        && previous.meta["inventory_baseline"] != current.meta["inventory_fingerprint"]
    {
        tracing::info!(code = "hardware_inventory_changed");
    }
}

pub fn plan_state_notice(
    previous: Option<&Snapshot>,
    current: &mut Snapshot,
    now: Timestamp,
    scheduled: bool,
) -> Option<(Health, Health)> {
    let previous = previous?;
    current.meta["state_notice_times"] = serde_json::Value::Object(
        previous.meta["state_notice_times"]
            .as_object()
            .cloned()
            .unwrap_or_default(),
    );
    let from = previous.summary.status;
    let to = current.summary.status;
    if !scheduled
        || from == to
        || to == Health::Unknown
        || !(from >= Health::Warning || to >= Health::Warning)
    {
        return None;
    }
    let key = match to {
        Health::Ok => "healthy",
        Health::Attention => "attention",
        Health::Warning => "warning",
        Health::Critical => "critical",
        Health::Unknown => return None,
    };
    let stamp = now.as_second();
    if current.meta["state_notice_times"][key]
        .as_i64()
        .is_some_and(|last| last <= stamp && stamp.saturating_sub(last) < 300)
    {
        return None;
    }
    current.meta["state_notice_times"][key] = stamp.into();
    Some((from, to))
}

pub fn nvme_warning_changes<'a>(
    previous: &Metrics,
    current: &'a Metrics,
) -> impl Iterator<Item = (&'a str, bool)> {
    current.nvme.iter().filter_map(move |disk| {
        if previous.resources.boot_epoch.is_none()
            || previous.resources.boot_epoch != current.resources.boot_epoch
        {
            return None;
        }
        let prior = previous.nvme.iter().find(|old| old.device == disk.device)?;
        let was_fault = prior.critical_warning? != 0;
        let is_fault = disk.critical_warning? != 0;
        (was_fault != is_fault).then_some((disk.device.as_str(), is_fault))
    })
}

pub fn syslog_nvme(previous: &Metrics, current: &Metrics, native: &impl Sources) {
    for (device, is_fault) in nvme_warning_changes(previous, current) {
        let (priority, state) = if is_fault {
            ("daemon.err", NVME_FAULT)
        } else {
            ("daemon.notice", NVME_RECOVERY)
        };
        let message = format!("{state} device={device}");
        if let Err(error) = native.command(
            Tool::Logger,
            &["-p", priority, "-t", SYSLOG_IDENT, "--", &message],
        ) {
            tracing::warn!(reason = %error, "could not send NVMe state change to syslog");
        }
    }
}
