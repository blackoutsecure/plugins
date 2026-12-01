use std::collections::BTreeMap;

use crate::{
    collect::Snapshot,
    platform::{HARDWARE_CONTEXT, ReadError, Sources, Tool},
};

pub fn collect_context(out: &mut Snapshot, native: &impl Sources) {
    if let Some(output) = out.observed(
        "hardware_context",
        native.command(Tool::Sysctl, HARDWARE_CONTEXT),
    ) {
        let fields: BTreeMap<_, _> = output
            .lines()
            .filter_map(|line| line.split_once(':'))
            .map(|(key, value)| (key, value.trim()))
            .collect();
        let boot = fields
            .get("kern.boottime")
            .ok_or(ReadError::NotExposed)
            .and_then(|value| boot_epoch(value).ok_or(ReadError::InvalidOutput));
        out.metrics.resources.boot_epoch = out.observed("boot_time", boot);
        out.metrics.resources.logical_cpus = fields
            .get("hw.ncpu")
            .and_then(|value| value.parse().ok())
            .filter(|count| *count > 0);
    }
}

fn boot_epoch(text: &str) -> Option<i64> {
    let (seconds, _) = text.split_once(',')?;
    let (name, value) = seconds.strip_prefix('{')?.split_once('=')?;
    if name.trim() != "sec" {
        return None;
    }
    value.trim().parse::<i64>().ok().filter(|epoch| *epoch > 0)
}
