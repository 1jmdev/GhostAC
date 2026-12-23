//! Archived game logs: gaps in the rollover sequence, foreign compression, and mod history.

use std::{
    collections::{BTreeMap, BTreeSet, HashSet},
    fs::{self, File},
    io::Read,
    ops::Range,
    path::{Path, PathBuf},
};

use rayon::prelude::*;

use crate::{
    finding::{Evidence, Finding, Severity, sample},
    logs::{
        format::{self, BUILTIN_MODS},
        signatures,
    },
    module::Module,
};

const ARCHIVE_SUFFIX: &str = ".log.gz";
const DATE_LENGTH: usize = 10;
const GZIP_HEADER_LENGTH: usize = 10;
const GZIP_FLAGS: usize = 3;
const GZIP_MODIFICATION_TIME: Range<usize> = 4..8;
const HISTORY_LIMIT: usize = 20;

/// Inspects the archived logs in `logs` against the mod identifiers installed now.
pub fn inspect(logs: &Path, installed: &HashSet<String>) -> Vec<Finding> {
    let Ok(entries) = fs::read_dir(logs) else {
        return Vec::new();
    };
    let mut archives: Vec<PathBuf> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.to_string_lossy().ends_with(ARCHIVE_SUFFIX))
        .collect();
    archives.sort_unstable();
    let evidence = |detail: String| Evidence::File {
        path: logs.to_path_buf(),
        timestamp: None,
        detail: Some(detail),
    };
    let mut findings = Vec::new();

    let gaps = gaps(&archives);
    if !gaps.is_empty() {
        findings.push(
            Finding::new(
                Module::Logs,
                Severity::Medium,
                format!(
                    "{} archived game logs are missing from the sequence",
                    gaps.len()
                ),
            )
            .with_evidence(evidence(sample(gaps.iter()))),
        );
    }

    let foreign: Vec<String> = archives
        .par_iter()
        .filter(|path| !written_by_java(path))
        .map(|path| name(path))
        .collect();
    if !foreign.is_empty() {
        findings.push(
            Finding::new(
                Module::Logs,
                Severity::Medium,
                format!(
                    "{} archived game logs were recompressed outside the game",
                    foreign.len()
                ),
            )
            .with_evidence(evidence(format!(
                "Their gzip header differs from the one Java writes: {}",
                sample(foreign.iter())
            ))),
        );
    }

    let removed: BTreeSet<String> = archives
        .par_iter()
        .rev()
        .take(HISTORY_LIMIT)
        .filter_map(|path| format::mod_list(&signatures::read(path)?))
        .flat_map_iter(|list| list.top_level)
        .map(|(identifier, _)| identifier)
        .filter(|identifier| {
            !BUILTIN_MODS.contains(&identifier.as_str()) && !installed.contains(identifier)
        })
        .collect();
    if !removed.is_empty() {
        findings.push(
            Finding::new(
                Module::Logs,
                Severity::Informational,
                format!(
                    "{} mods loaded in earlier sessions are no longer installed",
                    removed.len()
                ),
            )
            .with_evidence(Evidence::Matches {
                labels: removed.into_iter().collect(),
            }),
        );
    }
    findings
}

/// Archive names absent between two existing indices of the same day, such as `-3` when `-2`
/// and `-4` exist. log4j renumbers on rollover, so its own pruning never leaves such holes.
fn gaps(archives: &[PathBuf]) -> Vec<String> {
    let mut days: BTreeMap<String, BTreeSet<u32>> = BTreeMap::new();
    for path in archives {
        let name = name(path);
        let Some((date, index)) = name
            .strip_suffix(ARCHIVE_SUFFIX)
            .and_then(|stem| stem.rsplit_once('-'))
            .filter(|(date, _)| date.len() == DATE_LENGTH)
        else {
            continue;
        };
        if let Ok(index) = index.parse() {
            days.entry(date.to_owned()).or_default().insert(index);
        }
    }
    days.into_iter()
        .flat_map(|(date, indices)| {
            let first = indices.first().copied().unwrap_or_default();
            let last = indices.last().copied().unwrap_or_default();
            (first..last)
                .filter(move |index| !indices.contains(index))
                .map(move |index| format!("{date}-{index}{ARCHIVE_SUFFIX}"))
        })
        .collect()
}

/// Java's `GZIPOutputStream` writes no optional fields and a zero modification time, unlike
/// the `gzip` tool or scripting languages.
fn written_by_java(path: &Path) -> bool {
    let mut header = [0u8; GZIP_HEADER_LENGTH];
    File::open(path)
        .and_then(|mut file| file.read_exact(&mut header))
        .map_or(true, |_| {
            header[GZIP_FLAGS] == 0 && header[GZIP_MODIFICATION_TIME].iter().all(|byte| *byte == 0)
        })
}

fn name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}
