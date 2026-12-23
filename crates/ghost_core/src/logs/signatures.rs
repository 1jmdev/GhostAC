//! Client signatures in game logs and crash reports, excluding chat lines.

use std::{
    fs::{self, File},
    io::Read,
    path::{Path, PathBuf},
    time::{Duration, SystemTime},
};

use flate2::read::GzDecoder;
use rayon::prelude::*;

use crate::{
    finding::{Evidence, Finding, Severity},
    module::Module,
    signatures::{Signatures, Subject, Tally, excerpt},
    system,
};

const LOG_LIMIT: usize = 20;
const CHAT_MARKER: &str = "[CHAT]";
const LOG_DIRECTORIES: [&str; 2] = ["logs", "crash-reports"];
const LOG_EXTENSIONS: [&str; 3] = ["log", "gz", "txt"];
const COMPRESSED_EXTENSION: &str = "gz";
/// Older logs often come from long-abandoned profiles and say nothing about the player now.
const LOG_MAX_AGE: Duration = Duration::from_secs(14 * 24 * 60 * 60);

/// Scans the most recent logs, written within [`LOG_MAX_AGE`], and crash reports of `game_directory` for client signatures.
pub fn inspect(signatures: &Signatures, game_directory: &Path) -> Vec<Finding> {
    let mut logs: Vec<(SystemTime, PathBuf)> = LOG_DIRECTORIES
        .iter()
        .filter_map(|directory| fs::read_dir(game_directory.join(directory)).ok())
        .flatten()
        .flatten()
        .filter(|entry| {
            entry
                .path()
                .extension()
                .is_some_and(|extension| LOG_EXTENSIONS.iter().any(|known| extension == *known))
        })
        .filter_map(|entry| Some((entry.metadata().ok()?.modified().ok()?, entry.path())))
        .filter(|(modified, _)| modified.elapsed().is_ok_and(|age| age <= LOG_MAX_AGE))
        .collect();
    logs.sort_unstable_by(|left, right| right.0.cmp(&left.0));

    logs.into_par_iter()
        .take(LOG_LIMIT)
        .flat_map_iter(|(modified, path)| {
            let Some(text) = read(&path) else {
                return Vec::new();
            };
            let name = path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned();
            scan(signatures, text.lines(), &path, &format!("game log {name}"))
                .into_iter()
                .map(|finding| finding.with_timestamp(system::unix_seconds(modified)))
                .collect()
        })
        .collect()
}

/// Client signature findings for the non-chat `lines` of the log at `path`.
pub fn scan<'a>(
    signatures: &Signatures,
    lines: impl Iterator<Item = &'a str>,
    path: &Path,
    target: &str,
) -> Vec<Finding> {
    let mut tally = Tally::new();
    for line in lines.filter(|line| !line.contains(CHAT_MARKER)) {
        signatures.clients.scan(line.as_bytes(), |hit| {
            if matches!(hit.subject, Subject::Client(_)) {
                tally.record(&hit, || Evidence::File {
                    path: path.to_path_buf(),
                    timestamp: None,
                    detail: Some(excerpt(line.as_bytes(), hit.start, hit.end)),
                });
            }
        });
    }
    tally.findings(&signatures.database, Module::Logs, target, Severity::High)
}

/// Reads a plain or gzip-compressed log as lossy UTF-8.
pub fn read(path: &Path) -> Option<String> {
    let mut bytes = Vec::new();
    if path
        .extension()
        .is_some_and(|extension| extension == COMPRESSED_EXTENSION)
    {
        GzDecoder::new(File::open(path).ok()?)
            .read_to_end(&mut bytes)
            .ok()?;
    } else {
        bytes = fs::read(path).ok()?;
    }
    Some(String::from_utf8_lossy(&bytes).into_owned())
}
