mod collect;
mod config;
mod device_profile;
mod domain;
mod firmware;
mod history;
mod identity;
mod logging;
mod microcode;
mod platform;
mod providers;
mod resources;
#[cfg(test)]
mod tests;

use std::{
    io,
    path::Path,
    thread,
    time::{Duration, Instant},
};

use anyhow::Result;
use clap::Parser;
use jiff::{SignedDuration, Timestamp};
use serde_json::{Value, json};

use crate::{
    collect::{Collection, Snapshot, collect, summarize_sample},
    config::Settings,
    domain::{Availability, Event, Sample, Severity, counter_deltas, redact_event},
    history::History,
    platform::{FreeBsd, Sources},
};

const SETTINGS: &str = "/usr/local/etc/hardware-health.conf";
const DATABASE: &str = "/var/db/hardware-health/samples.sqlite";
// Bump whenever cached inventory fields or their interpretation change.
const INVENTORY_CACHE_REVISION: u32 = 5;

#[derive(Parser)]
#[command(version, about, group(clap::ArgGroup::new("mode").args(["sample", "scheduled", "overview", "dashboard", "metrics", "reporting_health", "firmware_identity", "firmware_check", "microcode"])))]
struct Args {
    #[arg(long)]
    sample: bool,
    #[arg(long)]
    scheduled: bool,
    #[arg(long)]
    overview: bool,
    #[arg(long)]
    dashboard: bool,
    #[arg(long)]
    metrics: bool,
    #[arg(long)]
    reporting_health: bool,
    #[arg(long)]
    firmware_identity: bool,
    #[arg(long)]
    firmware_check: bool,
    #[arg(long)]
    microcode: bool,
}

fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .without_time()
        .with_ansi(false)
        .with_target(false)
        .with_writer(io::stderr)
        .init();
    let args = Args::parse();
    let path = Path::new(SETTINGS);
    let history = History::new(Path::new(DATABASE));
    if args.microcode || args.firmware_identity || args.firmware_check {
        match Settings::load(path) {
            Ok(settings) => {
                let now = Timestamp::now();
                if args.firmware_check {
                    if let Some(_lock) = history.try_lock()? {
                        output(&firmware::run(&settings, &FreeBsd::new(), true, now))?;
                    } else {
                        output(
                            &json!({"status":"failed","message":"Hardware sampling is in progress. Retry the manual check shortly."}),
                        )?;
                    }
                } else {
                    let cache = report(&settings, &history, now, false);
                    if args.microcode {
                        output(&cache.microcode.unwrap_or_else(||
                            json!({"status":"failed","message":"No current microcode inventory sample"})))?;
                    } else {
                        output(&firmware::cached(&settings, &FreeBsd::new(), cache, now))?;
                    }
                }
            }
            Err(error) => output(&json!({"status": "failed", "message": error.to_string()}))?,
        }
    } else if args.scheduled || args.sample {
        let result = sample(path, &history, args.scheduled, FreeBsd::new);
        if args.sample {
            output(&match &result {
                Ok(status) => json!({"status": status}),
                Err(error) => json!({"status": "failed", "error": error.to_string()}),
            })?;
        }
        result?;
    } else if args.dashboard || args.metrics || args.reporting_health {
        let consumer = if args.dashboard {
            FeedConsumer::Dashboard
        } else if args.reporting_health {
            FeedConsumer::ReportingHealth
        } else {
            FeedConsumer::Local
        };
        output(&match Settings::load(path) {
            Ok(settings) => feed(&settings, &history, consumer, Timestamp::now()),
            Err(error) => json!({"status": "collector_failed", "message": error.to_string()}),
        })?;
    } else {
        let now = Timestamp::now();
        let snapshot = match Settings::load(path) {
            Ok(settings) => report(&settings, &history, now, !args.overview),
            Err(error) => {
                let mut out = Snapshot::new(now, None);
                out.issue("settings", Availability::CollectorFailed, error.to_string());
                out
            }
        };
        output(&snapshot)?;
    }
    Ok(())
}

fn output(value: &impl serde::Serialize) -> Result<()> {
    use std::io::Write;
    let mut stream = io::stdout().lock();
    serde_json::to_writer(&mut stream, value)?;
    writeln!(stream)?;
    Ok(())
}

fn sample<S: Sources>(
    path: &Path,
    history: &History<'_>,
    scheduled: bool,
    native: impl Fn() -> S,
) -> Result<&'static str> {
    if !Settings::load(path)?.enabled {
        return Ok("disabled");
    }
    let Some(_lock) = history.try_lock()? else {
        return Ok("busy");
    };
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        let s = Settings::load(path)?;
        if !s.enabled {
            return Ok("disabled");
        }
        let now = Timestamp::now();
        let due_in = history
            .latest_timestamp(now)?
            .map(|timestamp| {
                let interval = SignedDuration::from_secs(s.interval.into());
                Duration::try_from(interval.saturating_sub(now.duration_since(timestamp)))
                    .unwrap_or_default()
            })
            .unwrap_or_default();
        let status = if due_in.is_zero() {
            let native = native();
            let previous = match history.cached(now) {
                Ok(previous) => previous,
                Err(
                    history::HistoryError::Json(_)
                    | history::HistoryError::Timestamp
                    | history::HistoryError::Oversized,
                ) => {
                    tracing::warn!(
                        code = "invalid_snapshot_cache",
                        "rebuilding hardware snapshot"
                    );
                    None
                }
                Err(error) => return Err(error.into()),
            };
            let mut out =
                collect_cached(&s, &native, now, previous.as_ref().map(|(_, value)| value));
            let comparable = previous.as_ref().filter(|(time, snapshot)| {
                *time <= now
                    && now.duration_since(*time)
                        <= SignedDuration::from_secs(i64::from(s.interval * 2))
                    && snapshot.metrics.resources.boot_epoch.is_some()
                    && snapshot.metrics.resources.boot_epoch == out.metrics.resources.boot_epoch
                    && snapshot.meta["reading_scope"] == out.meta["reading_scope"]
            });
            if let Some((_, prior)) = comparable {
                counter_deltas(&mut out.metrics, &prior.metrics);
            }
            summarize_sample(
                &mut out,
                &s,
                now,
                comparable.map(|(_, prior)| (&prior.metrics, &prior.summary)),
            );
            let notice = logging::plan_state_notice(
                previous.as_ref().map(|(_, prior)| prior),
                &mut out,
                now,
                scheduled,
            );
            let events = std::mem::take(&mut out.events);
            let reading = Sample {
                timestamp: now,
                metrics: out.metrics.clone(),
            };
            history.store_with_cache(&s, &reading, &events, Some(&out))?;
            if scheduled {
                logging::provider_changes(previous.as_ref().map(|(_, snapshot)| snapshot), &out);
                if let Some((from, to)) = notice {
                    tracing::info!(code = "hardware_state_changed", state_from = ?from, state_to = ?to);
                }
                if s.syslog_nvme
                    && let Some((_, prior)) = comparable
                {
                    logging::syslog_nvme(&prior.metrics, &reading.metrics, &native);
                }
            }
            "stored"
        } else {
            "not_due"
        };
        let wait = if due_in.is_zero() {
            Duration::from_secs(u64::from(s.interval)).saturating_sub(
                Duration::try_from(Timestamp::now().duration_since(now)).unwrap_or_default(),
            )
        } else {
            due_in
        };
        // Cron can start just before the next sample is due.
        if !scheduled || (s.interval >= 60 && due_in.is_zero()) || Instant::now() + wait >= deadline
        {
            return Ok(status);
        }
        thread::sleep(wait);
    }
}

fn fresh(s: &Settings, timestamp: Timestamp, now: Timestamp) -> bool {
    timestamp <= now
        && now.duration_since(timestamp)
            <= SignedDuration::from_secs(i64::from((s.interval * 2).max(180)))
}

fn report(s: &Settings, history: &History<'_>, now: Timestamp, include_history: bool) -> Snapshot {
    let mut out = Snapshot::new(now, Some(s));
    let (sampled_at, availability) = if !s.enabled {
        (None, Availability::Disabled)
    } else {
        match history.cached(now) {
            Ok(Some((time, cached)))
                if fresh(s, time, now) && cached.meta["reading_scope"] == reading_scope(s) =>
            {
                let current_settings = out.meta;
                out = cached;
                for key in ["generated_at", "limits", "sampling"] {
                    out.meta[key] = current_settings[key].clone();
                }
                (Some(time), Availability::Present)
            }
            Ok(Some((time, _))) if fresh(s, time, now) => {
                out.issue(
                    "sampler",
                    Availability::Unavailable,
                    "Waiting for a sample using the applied settings",
                );
                (None, Availability::Unavailable)
            }
            Ok(Some((time, _))) => {
                out.issue(
                    "sampler",
                    Availability::CollectorFailed,
                    "The latest snapshot is stale; see System Logs",
                );
                (Some(time), Availability::CollectorFailed)
            }
            Ok(None) => {
                out.issue(
                    "sampler",
                    Availability::NotExposed,
                    "Waiting for the first hardware sample",
                );
                (None, Availability::NotExposed)
            }
            Err(error) => {
                out.issue("sampler", Availability::CollectorFailed, error.to_string());
                (None, Availability::CollectorFailed)
            }
        }
    };
    out.sources.insert("sampler".into(), availability);
    out.meta["sampled_at"] = json!(sampled_at);
    out.capabilities = providers::capabilities(
        &out,
        (availability == Availability::Present)
            .then_some(sampled_at)
            .flatten(),
        now,
    );
    if let Some(meta) = out.meta.as_object_mut() {
        meta.remove("inventory_scope");
        meta.remove("inventory_baseline");
        meta.remove("reading_scope");
        meta.remove("state_notice_times");
    }
    if !include_history {
        return out;
    }
    match history.bounded_samples(s, now, s.max_json) {
        Ok((samples, limited)) => {
            out.timeline = samples;
            out.meta["history_truncated"] = json!(limited);
        }
        Err(error) => out.issue("history", Availability::CollectorFailed, error.to_string()),
    }
    match history.events(s, now) {
        Ok(events) => {
            out.events = events
                .into_iter()
                .map(|mut event| {
                    event.message = redact_event(&event.message);
                    event
                })
                .collect()
        }
        Err(error) => out.issue(
            "event_history",
            Availability::CollectorFailed,
            error.to_string(),
        ),
    }
    out.timeline
        .drain(..out.timeline.len().saturating_sub(s.max_json as usize));
    out
}

fn inventory_scope(s: &Settings) -> Value {
    json!({
        "revision": INVENTORY_CACHE_REVISION,
        "dmidecode": s.dmidecode,
        "smartctl": s.smartctl,
        "smart_ata": s.smart_ata,
        "interfaces": s.interfaces,
        "device_profile": s.device_profile.as_str()
    })
}

fn reading_scope(s: &Settings) -> Value {
    json!([
        inventory_scope(s),
        s.logs,
        s.fan_rpm,
        s.interval,
        s.cpu_warn,
        s.cpu_critical,
        s.nvme_warn,
        s.nvme_critical,
        s.flap_warn,
        s.flap_critical
    ])
}

fn inventory_source(name: &str) -> bool {
    matches!(
        name.split(':').next().unwrap_or(name),
        "sfp"
            | "smbios"
            | "dmidecode"
            | "smartctl"
            | "smart_ata"
            | "geom_disk"
            | "platform"
            | "memory_inventory"
            | "opnsense_version"
            | "pciconf"
            | "virtualization"
            | "boot_mode"
            | "efi_secure_boot"
            | "efi_setup_mode"
    )
}

fn collect_cached(
    s: &Settings,
    native: &impl Sources,
    now: Timestamp,
    previous: Option<&Snapshot>,
) -> Snapshot {
    let scope = inventory_scope(s);
    let matching = previous.filter(|old| old.meta["inventory_scope"] == scope);
    let cadence = if s.smart_ata {
        SignedDuration::from_mins(5)
    } else {
        SignedDuration::from_hours(6)
    };
    let kept = matching.filter(|old| {
        let age = old.meta["inventory_at"]
            .as_str()
            .and_then(|stamp| stamp.parse::<Timestamp>().ok());
        age.is_some_and(|stamp| stamp <= now && now.duration_since(stamp) < cadence)
    });
    let mode = if kept.is_some() {
        Collection::Sample
    } else {
        Collection::Snapshot
    };
    let mut out = collect(s, native, now, mode);
    out.meta["inventory_scope"] = scope;
    out.meta["reading_scope"] = reading_scope(s);
    if let Some(old) = matching {
        out.meta["inventory_baseline"] = old.meta["inventory_baseline"].clone();
    }
    if let Some(old) = kept {
        out.meta["environment"] = old.meta["environment"].clone();
        for key in ["inventory_at", "inventory_fingerprint"] {
            out.meta[key] = old.meta[key].clone();
        }
        out.platform = old.platform.clone();
        out.pci = old.pci.clone();
        out.device_profile = old.device_profile.clone();
        out.board = old.board.clone();
        out.sfp = old.sfp.clone();
        out.firmware_identity = old.firmware_identity.clone();
        out.drives = old.drives.clone();
        out.microcode = old.microcode.clone();
        out.sources.extend(
            old.sources
                .iter()
                .filter(|(key, _)| inventory_source(key))
                .map(|(key, value)| (key.clone(), *value)),
        );
        out.errors.extend(
            old.errors
                .iter()
                .filter(|error| inventory_source(&error.source))
                .cloned(),
        );
        out.durations_ms.extend(
            old.durations_ms
                .iter()
                .filter(|(key, _)| inventory_source(key))
                .map(|(key, value)| (key.clone(), *value)),
        );
    } else {
        out.meta["inventory_at"] = json!(now);
        if let Some(fingerprint) = providers::inventory_fingerprint(&out) {
            if out.meta["inventory_baseline"]
                .as_str()
                .is_some_and(|prior| prior != fingerprint)
            {
                out.events.push(Event {
                    timestamp: Some(now),
                    source: "inventory".into(),
                    kind: "hardware_changed".into(),
                    severity: Severity::Info,
                    message: "Redacted event: inventory, changed".into(),
                });
            }
            out.meta["inventory_fingerprint"] = json!(fingerprint);
            out.meta["inventory_baseline"] = json!(fingerprint);
        }
    }
    out
}

#[cfg(test)]
fn summarize_events_and_metrics(out: &mut Snapshot, s: &Settings, now: Timestamp) {
    if let Some(last) = out
        .timeline
        .last()
        .filter(|sample| fresh(s, sample.timestamp, now))
    {
        counter_deltas(&mut out.metrics, &last.metrics);
    }
    let mut seen = std::collections::BTreeSet::new();
    out.events.retain(|event| {
        seen.insert((
            event.timestamp,
            event.source.clone(),
            event.kind.clone(),
            event.message.clone(),
        ))
    });
    out.events
        .sort_by_key(|event| std::cmp::Reverse(event.timestamp));
    collect::summarize(out, s, now);
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum FeedConsumer {
    Dashboard,
    Local,
    ReportingHealth,
}

fn feed(s: &Settings, history: &History<'_>, consumer: FeedConsumer, now: Timestamp) -> Value {
    let allowed = match consumer {
        FeedConsumer::Dashboard => s.dashboard_feed,
        FeedConsumer::Local => s.local_feed,
        FeedConsumer::ReportingHealth => s.rrd_feed,
    };
    if !(s.share_metrics && s.enabled && allowed) {
        return json!({"status": "disabled"});
    }
    let sample = match history.latest(now) {
        Ok(Some(sample))
            if fresh(s, sample.timestamp, now)
                && (consumer != FeedConsumer::ReportingHealth
                    || now.duration_since(sample.timestamp) < SignedDuration::from_mins(1)) =>
        {
            sample
        }
        Ok(Some(_)) => return json!({"status": "stale"}),
        Ok(None) => return json!({"status": "not_exposed"}),
        Err(error) => return json!({"status": "collector_failed", "message": error.to_string()}),
    };
    let nvme: Vec<_> = sample
        .metrics
        .nvme
        .iter()
        .map(|d| {
            let sensors_c: std::collections::BTreeMap<_, _> = (1..=8)
                .filter_map(|id| {
                    let key = id.to_string();
                    d.sensors.get(&key).map(|value| (id, value))
                })
                .collect();
            json!({"device": d.device,
        "temperature_c": d.temperature_c, "critical_warning": d.critical_warning,
        "sensors_c": sensors_c})
        })
        .collect();
    let nic: Vec<_> = sample
        .metrics
        .nic
        .iter()
        .filter(|n| {
            (s.interfaces.is_empty() || s.interfaces.contains(&n.name))
                && config::interface_parts(&n.name)
                    .is_some_and(|(driver, _)| matches!(driver, "ix" | "igc"))
        })
        .map(|n| {
            let counters: std::collections::BTreeMap<_, _> = collect::FAULTS
                .iter()
                .filter_map(|&key| n.counters.get(key).map(|value| (key, value)))
                .collect();
            json!({"name": n.name, "link_up": match n.status.as_str() {
            "active" => Some(true), "no carrier" => Some(false), _ => None,
        }, "counters": counters})
        })
        .collect();
    if nvme.is_empty() && nic.is_empty() {
        return json!({"status": "not_exposed", "sampled_at": sample.timestamp});
    }
    json!({"status": "present", "schema_version": 2, "sampled_at": sample.timestamp, "nvme": nvme, "nic": nic})
}
