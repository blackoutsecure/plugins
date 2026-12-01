use std::{
    fs::{DirBuilder, File, OpenOptions, TryLockError},
    io,
    os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt},
    path::Path,
};

use jiff::Timestamp;
use rusqlite::{Connection, OpenFlags, OptionalExtension, TransactionBehavior, params};
use thiserror::Error;

use crate::{
    collect::Snapshot,
    config::Settings,
    domain::{Event, Metrics, Sample, redact_event},
};

const CACHE_BYTES: usize = 256 * 1024;
const REPORT_BYTES: usize = 4 * 1024 * 1024;

#[derive(Debug, Error)]
pub enum HistoryError {
    #[error("could not access sampler storage")]
    Io(#[from] io::Error),
    #[error("could not query or update sample history")]
    Database(#[from] rusqlite::Error),
    #[error("invalid stored metric or event data")]
    Json(#[from] serde_json::Error),
    #[error("invalid stored timestamp")]
    Timestamp,
    #[error("sampler storage path, permission or ownership is unsafe")]
    UnsafePath,
    #[error("cache exceeds the per-snapshot storage budget")]
    Oversized,
}

pub struct History<'a> {
    path: &'a Path,
}

impl<'a> History<'a> {
    pub fn new(path: &'a Path) -> Self {
        Self { path }
    }

    fn directory(&self) -> Result<&Path, HistoryError> {
        self.path
            .parent()
            .ok_or_else(|| io::Error::other("missing parent").into())
    }

    fn resolved_path(&self) -> Result<std::path::PathBuf, HistoryError> {
        let filename = self.path.file_name().ok_or(HistoryError::UnsafePath)?;
        Ok(self.directory()?.canonicalize()?.join(filename))
    }

    fn safe_directory(&self) -> Result<bool, HistoryError> {
        let directory = self.directory()?;
        let owner = match directory.symlink_metadata() {
            Ok(info)
                if info.is_dir()
                    && info.mode() & 0o077 == 0
                    && (self.path != Path::new(crate::DATABASE) || info.uid() == 0) =>
            {
                info.uid()
            }
            Ok(_) => return Err(HistoryError::UnsafePath),
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(false),
            Err(error) => return Err(error.into()),
        };
        for path in [self.path.to_path_buf(), directory.join("sampler.lock")] {
            match path.symlink_metadata() {
                Ok(info)
                    if info.is_file()
                        && info.uid() == owner
                        && info.mode() & 0o077 == 0
                        && info.nlink() == 1 => {}
                Ok(_) => return Err(HistoryError::UnsafePath),
                Err(error) if error.kind() == io::ErrorKind::NotFound => (),
                Err(error) => return Err(error.into()),
            }
        }
        Ok(true)
    }

    pub fn try_lock(&self) -> Result<Option<File>, HistoryError> {
        let directory = self.directory()?;
        if !self.safe_directory()? {
            DirBuilder::new()
                .recursive(true)
                .mode(0o700)
                .create(directory)?;
            self.safe_directory()?;
        }
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .open(directory.join("sampler.lock"))?;
        match file.try_lock() {
            Ok(()) => Ok(Some(file)),
            Err(TryLockError::WouldBlock) => Ok(None),
            Err(TryLockError::Error(error)) => Err(error.into()),
        }
    }

    fn reader(&self) -> Result<Option<Connection>, HistoryError> {
        if !self.safe_directory()? || !self.path.try_exists()? {
            return Ok(None);
        }
        Ok(Some(Connection::open_with_flags(
            self.resolved_path()?,
            OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NOFOLLOW,
        )?))
    }

    pub fn cached(&self, now: Timestamp) -> Result<Option<(Timestamp, Snapshot)>, HistoryError> {
        let Some(db) = self.reader()? else {
            return Ok(None);
        };
        if !table_exists(&db, "snapshot_cache")? {
            return Ok(None);
        };
        let row = db
            .query_row(
                "SELECT epoch, payload FROM snapshot_cache WHERE id = 1 AND epoch <= ?",
                [epoch(now)],
                |row| Ok((row.get::<_, f64>(0)?, row.get::<_, String>(1)?)),
            )
            .optional()?;
        row.map(|(stamp, payload)| {
            if payload.len() > CACHE_BYTES {
                return Err(HistoryError::Oversized);
            }
            Ok((decode_timestamp(stamp)?, serde_json::from_str(&payload)?))
        })
        .transpose()
    }

    pub fn latest(&self, now: Timestamp) -> Result<Option<Sample>, HistoryError> {
        let Some(db) = self.reader()? else {
            return Ok(None);
        };
        let row: Option<(f64, String)> = db
            .query_row(
                "SELECT epoch, payload FROM samples WHERE epoch <= ? ORDER BY epoch DESC LIMIT 1",
                [epoch(now)],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;
        row.map(decode).transpose()
    }

    pub fn latest_timestamp(&self, now: Timestamp) -> Result<Option<Timestamp>, HistoryError> {
        let Some(db) = self.reader()? else {
            return Ok(None);
        };
        let stamp = db.query_row(
            "SELECT max(epoch) FROM samples WHERE epoch <= ?",
            [epoch(now)],
            |row| row.get::<_, Option<f64>>(0),
        )?;
        stamp.map(decode_timestamp).transpose()
    }

    #[cfg(test)]
    pub fn samples(
        &self,
        settings: &Settings,
        now: Timestamp,
        limit: u32,
    ) -> Result<Vec<Sample>, HistoryError> {
        Ok(self.bounded_samples(settings, now, limit)?.0)
    }

    pub fn bounded_samples(
        &self,
        settings: &Settings,
        now: Timestamp,
        limit: u32,
    ) -> Result<(Vec<Sample>, bool), HistoryError> {
        let Some(db) = self.reader()? else {
            return Ok((Vec::new(), false));
        };
        let mut query = db.prepare("SELECT epoch, payload FROM samples WHERE epoch BETWEEN ? AND ? ORDER BY epoch DESC LIMIT ?")?;
        let rows = query.query_map(params![cutoff(settings, now), epoch(now), limit], |row| {
            Ok((row.get::<_, f64>(0)?, row.get::<_, String>(1)?))
        })?;
        let mut bytes = 0;
        let mut limited = false;
        let mut samples = Vec::new();
        for row in rows {
            let (stamp, data) = row?;
            bytes += data.len();
            if bytes > REPORT_BYTES {
                limited = true;
                break;
            }
            samples.push(decode((stamp, data))?);
        }
        samples.reverse();
        Ok((samples, limited))
    }

    pub fn events(&self, settings: &Settings, now: Timestamp) -> Result<Vec<Event>, HistoryError> {
        let Some(db) = self.reader()? else {
            return Ok(Vec::new());
        };
        if !table_exists(&db, "events")? {
            return Ok(Vec::new());
        }
        let mut query = db.prepare("SELECT timestamp, source, kind, severity, message FROM events WHERE epoch BETWEEN ? AND ? AND (? OR source = 'inventory') ORDER BY epoch DESC LIMIT ?")?;
        let rows = query.query_map(params![cutoff(settings, now), epoch(now), settings.logs, settings.max_json.min(4000)],
            |row| Ok(serde_json::json!({"timestamp": row.get::<_, String>(0)?, "source": row.get::<_, String>(1)?,
                "kind": row.get::<_, String>(2)?, "severity": row.get::<_, String>(3)?, "message": row.get::<_, String>(4)?})))?;
        rows.map(|row| Ok(serde_json::from_value(row?)?)).collect()
    }

    #[cfg(test)]
    pub fn store(
        &self,
        settings: &Settings,
        sample: &Sample,
        events: &[Event],
    ) -> Result<(), HistoryError> {
        self.store_with_cache(settings, sample, events, None)
    }

    pub fn store_with_cache(
        &self,
        settings: &Settings,
        sample: &Sample,
        events: &[Event],
        cache: Option<&Snapshot>,
    ) -> Result<(), HistoryError> {
        if !self.safe_directory()? {
            return Err(HistoryError::UnsafePath);
        }
        let payload = cache.map(serde_json::to_string).transpose()?;
        if payload
            .as_ref()
            .is_some_and(|payload| payload.len() > CACHE_BYTES)
        {
            return Err(HistoryError::Oversized);
        }
        OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(false)
            .mode(0o600)
            .open(self.path)?;
        let mut db = Connection::open_with_flags(
            self.resolved_path()?,
            OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NOFOLLOW,
        )?;
        // Bound growth without deleting a retained history that predates this budget.
        let page_size = db.query_row("PRAGMA page_size", [], |row| row.get::<_, u32>(0))?;
        if page_size == 0 {
            return Err(HistoryError::UnsafePath);
        }
        db.pragma_update(None, "max_page_count", (256 * 1024 * 1024) / page_size)?;
        db.busy_timeout(std::time::Duration::from_secs(2))?;
        db.execute_batch("CREATE TABLE IF NOT EXISTS samples (epoch REAL PRIMARY KEY, payload TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS events (epoch REAL NOT NULL, timestamp TEXT NOT NULL, source TEXT NOT NULL,
                kind TEXT NOT NULL, severity TEXT NOT NULL, message TEXT NOT NULL, UNIQUE(timestamp, source, kind, message));
            CREATE INDEX IF NOT EXISTS events_epoch ON events(epoch);
            CREATE TABLE IF NOT EXISTS snapshot_cache (id INTEGER PRIMARY KEY CHECK (id = 1), epoch REAL NOT NULL, payload TEXT NOT NULL);")?;
        let tx = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let cutoff = cutoff(settings, sample.timestamp);
        tx.execute("DELETE FROM samples WHERE epoch < ?", [cutoff])?;
        tx.execute("DELETE FROM events WHERE epoch < ?", [cutoff])?;
        tx.execute(
            "INSERT INTO samples VALUES (?, ?)",
            params![
                epoch(sample.timestamp),
                serde_json::to_string(&sample.metrics)?
            ],
        )?;
        if let Some(payload) = payload {
            tx.execute("INSERT INTO snapshot_cache VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET epoch=excluded.epoch, payload=excluded.payload",
                params![epoch(sample.timestamp), payload])?;
        }
        {
            // Equivalent RFC3339 strings can use +00:00 instead of Z for the same instant.
            let mut insert = tx.prepare_cached(
                "INSERT INTO events SELECT ?1, ?2, ?3, ?4, ?5, ?6
                 WHERE NOT EXISTS (
                    SELECT 1 FROM events WHERE epoch=?1 AND source=?3 AND kind=?4 AND message=?6
                 ) ON CONFLICT(timestamp, source, kind, message) DO NOTHING",
            )?;
            for event in events {
                if let Some(time) = event
                    .timestamp
                    .filter(|t| *t <= sample.timestamp && epoch(*t) >= cutoff)
                {
                    let severity = match event.severity {
                        crate::domain::Severity::Info => "info",
                        crate::domain::Severity::Warning => "warning",
                        crate::domain::Severity::Error => "error",
                    };
                    insert.execute(params![
                        epoch(time),
                        time.to_string(),
                        event.source,
                        event.kind,
                        severity,
                        redact_event(&event.message)
                    ])?;
                }
            }
        }
        tx.commit()?;
        Ok(())
    }
}

fn table_exists(db: &Connection, name: &str) -> Result<bool, HistoryError> {
    Ok(db
        .query_row(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
            [name],
            |_| Ok(()),
        )
        .optional()?
        .is_some())
}

fn cutoff(settings: &Settings, now: Timestamp) -> f64 {
    epoch(now) - f64::from(settings.retention) * 86_400.0
}

fn epoch(timestamp: Timestamp) -> f64 {
    timestamp.as_microsecond() as f64 / 1_000_000.0
}

fn decode((stamp, data): (f64, String)) -> Result<Sample, HistoryError> {
    Ok(Sample {
        timestamp: decode_timestamp(stamp)?,
        metrics: serde_json::from_str::<Metrics>(&data)?,
    })
}

fn decode_timestamp(stamp: f64) -> Result<Timestamp, HistoryError> {
    if !stamp.is_finite() || stamp.abs() >= i64::MAX as f64 / 1_000_000.0 {
        return Err(HistoryError::Timestamp);
    }
    Timestamp::from_microsecond((stamp * 1_000_000.0).round() as i64)
        .map_err(|_| HistoryError::Timestamp)
}
